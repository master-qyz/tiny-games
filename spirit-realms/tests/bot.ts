/** 机器人玩家：只凭收到的消息认知世界（全部经 JSON 往返，等同联网客户端），只用正式命令行动。供联调测试使用 */
import type { boot, FakeConn } from './helpers';
import type { Aim, Cmd, EntView, FxEvent, SMsg, SelfSections, Vitals } from '../src/shared/protocol';
import type { ActiveSlot, LoadoutSlot, SkillKey } from '../src/shared/types';
import { getBuilding, getItem, getNode, getRecipe, mustItem, mustSpecies } from '../src/shared/data';
import { canPlace, envFromViews, snapBuilding } from '../src/shared/building';
import { groundAt, pushOut } from '../src/shared/physics';
import { PLAYER } from '../src/shared/constants';
import { hasTool, pickTool, toolOf } from '../src/shared/kit';

type Booted = ReturnType<typeof boot>;
type Open = Extract<SMsg, { m: 'open' }>;
export class Bot {
  ents = new Map<number, EntView>(); self = {} as SelfSections; vit!: Vitals; opens: Open[] = []; dialogs: Extract<SMsg, { m: 'dialog' }>[] = []; toasts: string[] = []; fx: FxEvent[] = []; ends: Extract<SMsg, { m: 'realmEnd' }>[] = []; world = ''; you = 0;
  /** 走不通而改用调试传送的次数、阵亡次数 */
  hops = 0; deaths = 0; home?: { x: number; z: number }; private seq = 0; private down = false;
  /** 最近打伤自己的野兽 */
  foe = 0; private busy = false;
  /** 已去捡过的掉落（被别人占用或够不着的不再反复去） */
  private left = new Set<number>();
  constructor(public b: Booted, public i = 0) { this.drain(); }
  get conn(): FakeConn { return this.b.conns[this.i]; }
  get p() { return this.b.game.players.get('p' + this.i)!; }
  get w() { return this.b.game.worldOf(this.p); }
  send(c: Cmd) { this.b.game.handle(this.conn, this.conn.dress(JSON.parse(JSON.stringify(c)) as Cmd)); }
  cheat(cmd: string) { this.send({ c: 'cheat', cmd }); }
  drain() {
    const l = JSON.parse(JSON.stringify(this.conn.msgs)) as SMsg[]; this.conn.clear();
    for (const m of l) switch (m.m) {
      case 'world': this.ents.clear(); this.world = m.worldId; this.you = m.you; break;
      case 'ents': for (const v of m.add ?? []) this.ents.set(v.id, v); for (const v of m.upd ?? []) { if (!this.ents.has(v.id)) throw new Error('更新了未知实体 ' + v.id); this.ents.set(v.id, v); } for (const id of m.del ?? []) this.ents.delete(id); break;
      case 'snap': this.vit = m.v; for (const [id, x, y, z, rot, , r] of m.u) { const v = this.ents.get(id); if (!v) throw new Error('快照含未知实体 ' + id); Object.assign(v, { x, y, z, rot, hp: r * (v.maxHp ?? 0) }); } break;
      case 'self': Object.assign(this.self, m.s); break; case 'open': this.opens.push(m); break; case 'dialog': this.dialogs.push(m); break; case 'toast': this.toasts.push(m.text); break; case 'fx': this.fx.push(...m.e); for (const e of m.e) if (e.f === 'dmg' && e.id === this.you && !e.heal && e.src && e.src !== this.you && this.ents.get(e.src)?.k === 'beast') this.foe = e.src; break; case 'realmEnd': this.ends.push(m); break;
    }
    const me = this.ents.get(this.you); if (me && this.p) { me.x = this.p.x; me.y = this.p.y; me.z = this.p.z; }   // 自身位置不在快照里，由本地预测维护
    if (this.fx.length > 4000) this.fx.splice(0, 2000); const d = this.p?.hp <= 0; if (d && !this.down) this.deaths++; this.down = d;
  }
  tick(n = 1) { for (let k = 0; k < n; k++) { this.b.game.tick(); this.drain(); } }
  wait(sec: number) { this.tick(Math.round(sec * 20)); }
  until(f: () => boolean, sec = 30): boolean { for (let k = 0; k < sec * 20; k++) { if (f()) return true; this.tick(); } return f(); }
  // ───── 认知 ─────
  bag() { return this.p.realm ? this.self.realm?.bag ?? [] : this.self.bag; }
  /** 工具不占格子，看随身的 kit */
  count(id: string) { return toolOf(id) ? +hasTool(this.self.profile.kit, id) : this.bag().reduce((n, s) => n + (s?.id === id ? s.n : 0), 0); }
  slot(id: string) { return this.bag().findIndex(s => s?.id === id); }
  dist(e: { x: number; z: number }) { return Math.hypot(e.x - this.p.x, e.z - this.p.z); }
  find(f: (v: EntView) => boolean, r = 170): EntView | undefined { let b: EntView | undefined, bd = r; for (const v of this.ents.values()) if (v.id !== this.you && this.dist(v) < bd && f(v)) { b = v; bd = this.dist(v); } return b; }
  bld(def: string) { return this.find(v => v.k === 'bld' && v.def === def); }
  quest(id: string): 'none' | 'active' | 'done' { return this.self.quests.done.includes(id) ? 'done' : this.self.quests.active.some(q => q.id === id) ? 'active' : 'none'; }
  beast(sp: string) { return this.self.beasts.find(b => b.sp === sp); }
  aim(t: { x: number; y: number; z: number; id?: number }): Aim { return { x: t.x, y: t.y + 0.5, z: t.z, rot: Math.atan2(t.x - this.p.x, t.z - this.p.z), pitch: 0, target: t.id }; }
  // ───── 行动 ─────
  /** 按客户端同样的碰撞与速度走过去；走不通（卡住数秒）则传送并计数 */
  walk(x: number, z: number, stop = 1.6, sec = 40, hop = true): void {
    let side = 0, last = Math.hypot(x - this.p.x, z - this.p.z), stuck = 0;
    for (let k = 0; k < sec * 20; k++) {
      const p = this.p, d = Math.hypot(x - p.x, z - p.z); if (d <= stop) return; if (p.hp <= 0) { this.rise(); if (this.dist({ x, z }) > 90) break; continue; }
      const w = this.w, base = Math.atan2(x - p.x, z - p.z), v = PLAYER.sprint * Math.max(0, 1 + (p.stats.mods.move ?? 0)) / 20; let nx = p.x, nz = p.z, ny = p.y, ok = false;
      for (const o of [side, 0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3]) {
        const a = base + o, s = Math.min(v, d), q = pushOut(w.cols, p.x + Math.sin(a) * s, p.z + Math.cos(a) * s, p.y, PLAYER.radius, PLAYER.height), g = Math.max(groundAt(w.terrain, w.cols, q.x, q.z, p.y + 0.1), w.terrain.water === null ? -1e9 : w.terrain.water - 1);
        if (Math.hypot(q.x - p.x, q.z - p.z) < v * 0.5 || Math.abs(g - p.y) > 0.9 || w.isVoid(q.x, q.z) || w.terrain.biome(q.x, q.z) === 'lava') continue; [nx, nz, ny] = [q.x, q.z, g]; ok = true; side = o; break;
      }
      if (ok) this.send({ c: 'move', x: nx, y: ny, z: nz, rot: Math.atan2(nx - p.x, nz - p.z), a: 'run', seq: ++this.seq }); this.tick();
      if (k % 20 === 19) { if (last - d < 1) { stuck++; side = [1.2, -1.2, 0][stuck % 3]; } else { stuck = 0; side = 0; } last = d; if (stuck > 5) break; }
    }
    if (hop) this.hop(x, z, stop);
  }
  /** 调试传送到目标旁 */
  hop(x: number, z: number, stop = 1.6) { this.hops++; const w = this.w; for (let k = 0; k < 24; k++) { const a = k * 2.4, r = stop * (0.6 + k * 0.03), px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r, y = w.ground(px, pz, w.terrain.height(px, pz) + 1.2); if (!w.isVoid(px, pz) && !pushOut(w.cols, px, pz, y, 0.45, 1.7).hit) { this.cheat(`tp ${px.toFixed(2)} ${pz.toFixed(2)}`); break; } } this.tick(2); }
  /** 倒地：放弃并在归处醒来 */
  rise() { if (this.p.hp > 0 && this.p.downed === undefined) return; this.wait(1); this.send({ c: 'respawn' }); this.until(() => this.p.hp > 0 && this.p.downed === undefined, 10); }
  interact(e: EntView, act?: string, arg?: string | number) { this.send({ c: 'interact', id: e.id, act, arg }); this.tick(2); }
  /** 附近没有目标时换个地方找 */
  roam(k: number) { const l = this.w.terrain.pois.filter(p => p.kind === 'npc' || p.kind === 'camp' || p.kind === 'ruin' || p.kind === 'chest' || p.kind === 'gate'), p = l[k % Math.max(1, l.length)]; if (p) this.walk(p.x, p.z, 8, 25, false); else this.wait(3); }
  /** 交互并取回打开的界面 */
  open(e: EntView, act?: string, arg?: string | number): Open | undefined { this.opens = []; this.interact(e, act, arg); return this.opens[this.opens.length - 1]; }
  /** 换阵；战斗中有换阵冷却，稍候重试 */
  equip(slot: LoadoutSlot, uid: string | null) { const ok = () => this.self.presets[this.self.profile.preset][slot] === (uid ?? undefined); for (let k = 0; k < 8 && !ok(); k++) { if (k) { this.defend(); this.wait(2); } this.send({ c: 'loadout', slot, uid }); this.wait(0.3); } return ok(); }
  /** 被野兽追打时先解决它 */
  defend() { const e = this.ents.get(this.foe); this.foe = 0; if (this.busy || !e || this.dist(e) > 14 || this.p.hp <= 0 || e.boss) return; this.busy = true; this.fight(e.id, { sec: 25, keys: ['weapon', 'wing'] }); this.busy = false; }
  cast(key: SkillKey, t: { x: number; y: number; z: number; id?: number }): boolean { const n = this.fx.length; this.until(() => !(this.vit.cd[key]?.[0]! > 0) && (key === 'ult' || this.vit.sp > 45), 60); this.send({ c: 'cast', key, aim: this.aim(t) }); this.wait(0.6); return this.fx.slice(Math.min(n, this.fx.length - 1)).some(f => f.f === 'cast' && f.src === this.you && f.key === key); }
  /** 拾取附近掉落 */
  loot(r = 12) { for (let k = 0; k < 14; k++) { const d = this.find(v => v.k === 'drop' && !this.left.has(v.id), r); if (!d) return; this.left.add(d.id); this.walk(d.x, d.z, 0.8, 6, false); this.wait(0.3); } }
  /** 采集到背包里至少有 n 个：有对应工具就挥工具，没有就徒手；skill=同时用这一位的幻技 */
  gather(item: string, n: number, skill?: ActiveSlot) {
    const skip = new Set<number>();
    for (let k = 0; k < 90 && this.count(item) < n; k++) {
      const dr = this.find(v => v.k === 'drop' && v.item === item && !this.left.has(v.id), 20); if (dr) { this.left.add(dr.id); this.walk(dr.x, dr.z, 0.8, 6, false); this.wait(0.2); continue; }
      const e = this.find(v => v.k === 'node' && v.hpp! > 0 && !skip.has(v.id) && !!getNode(v.def!)?.drops.some(d => d.item === item)); if (!e) throw new Error(`附近没有「${item}」`); skip.add(e.id); this.walk(e.x, e.z, getNode(e.def!)!.radius + 1.1);
      for (let q = 0; q < 160 && (this.ents.get(e.id)?.hpp ?? 0) > 0; q++) { if (this.p.hp <= 0) { this.rise(); break; } if (this.foe) { this.defend(); this.walk(e.x, e.z, getNode(e.def!)!.radius + 1.1); } if (skill && !(this.vit.cd[skill]?.[0]! > 0) && this.vit.sp > 50) this.send({ c: 'cast', key: skill, aim: this.aim(e) }); const t = pickTool(getNode(e.def!)!, this.self.profile.kit); this.send(t ? { c: 'tool', item: t, aim: this.aim(e) } : { c: 'interact', id: e.id }); this.tick(3); }
      this.wait(0.6); this.loot(6);
    }
    if (this.count(item) < n) throw new Error(`未能采到 ${item}×${n}（现有 ${this.count(item)}）`);
  }
  /** 制作；需要设施时走到旁边，排队、等待并领取 */
  craft(id: string, n: number, station?: string) {
    const r = getRecipe(id)!, had = this.count(r.out.id); if (!station) { this.send({ c: 'craft', recipe: id, n }); this.tick(3); if (this.count(r.out.id) < had + n * r.out.n) throw new Error(`手工制作失败 ${id}：${this.toasts.slice(-3).join('｜')}`); return; }
    let s = this.bld(station); if (!s && this.home) { this.walk(this.home.x, this.home.z, 6, 60); this.tick(10); s = this.bld(station); } if (!s) throw new Error('没有设施 ' + station); this.walk(s.x, s.z, 3.2); this.open(s); this.send({ c: 'craft', recipe: id, n, station: s.id }); this.tick(3);
    const ok = this.until(() => { if (this.p.hp <= 0) this.rise(); else if (this.foe) this.defend(); if (this.dist(s) > 4) this.walk(s.x, s.z, 3.2); const d = this.ents.get(s.id)?.data as { out?: unknown[] } | undefined; if (d?.out?.length) { this.send({ c: 'interact', id: s.id, act: 'collect' }); this.tick(2); this.loot(5); } return this.count(r.out.id) >= had + n * r.out.n; }, 30 + n * r.time * 3); if (!ok) throw new Error(`设施制作失败 ${id}@${station}：${this.toasts.slice(-3).join('｜')} ${JSON.stringify(this.ents.get(s.id)?.data)}`);
  }
  /** 在 (x,z) 周围找一处合法位置建造（用客户端同一套校验） */
  build(def: string, x: number, z: number): EntView {
    const d = getBuilding(def)!; if (Math.hypot(x - this.p.x, z - this.p.z) > 6) this.walk(x, z, 4);
    for (let k = 0; k < 160; k++) {
      const a = k * 2.4, r = 1.5 + Math.sqrt(k) * 0.7, env = envFromViews(this.w.terrain, this.ents.values(), false), px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r, pl = snapBuilding(d, px, this.w.terrain.height(px, pz), pz, 0, env); if (!canPlace(d, pl, env, this.p).ok) continue;
      const before = new Set(this.ents.keys()), t = this.toasts.length; this.send({ c: 'build', bld: def, x: pl.x, y: pl.y, z: pl.z, rot: pl.rot }); this.tick(3); for (const v of this.ents.values()) if (!before.has(v.id) && v.k === 'bld' && v.def === def) return v; if (this.toasts.length > t) throw new Error(`建造失败 ${def}：${this.toasts.slice(t).join('｜')}`);
    }
    throw new Error('找不到可建造的位置 ' + def);
  }
  /** 准备材料并建造 */
  afford(def: string) { return getBuilding(def)!.cost.every(c => this.count(c.id) >= c.n); }
  use(item: string, t: { x: number; y: number; z: number; id?: number }) { const s = this.slot(item); if (s < 0) throw new Error('背包没有 ' + mustItem(item).name); this.send({ c: 'useItem', slot: s, aim: this.aim(t) }); this.wait(0.3); }
  /** 歇到生命恢复到 k 以上，饿了就吃 */
  rest(k = 0.75) { this.defend(); this.rise(); this.eat(); this.until(() => this.p.hp >= this.p.stats.maxHp * k || this.p.hp <= 0 || !!this.foe, 60); if (this.foe) { this.defend(); this.rise(); this.until(() => this.p.hp >= this.p.stats.maxHp * k, 45); } }
  /** 看见罩住自己的预警就向侧面闪避 */
  private evade(id: number) {
    const e = this.ents.get(id); for (const f of this.fx.splice(0)) { if (f.f !== 'tele' || f.src === this.you || Math.hypot(f.x - this.p.x, f.z - this.p.z) > f.size + 1.5) continue; this.send({ c: 'dodge', rot: Math.atan2(this.p.x - f.x, this.p.z - f.z) + (f.kind === 'circle' ? 0 : 1.4) }); this.tick(4); return e; }
    return undefined;
  }
  eat() { if (this.vit.hunger < 45) { const s = this.bag().findIndex(i => i && getItem(i.id)?.use === 'eat'); if (s >= 0) { this.send({ c: 'useItem', slot: s, aim: this.aim(this.p) }); this.wait(0.3); } } }
  /** 打到目标死亡或 stopAt 生命比例以下；返回是否达成 */
  fight(id: number, o: { stopAt?: number; keys?: ActiveSlot[]; sec?: number } = {}): boolean {
    for (let k = 0; k < (o.sec ?? 90) * 6; k++) {
      const e = this.ents.get(id); if (this.p.hp <= 0) { this.rise(); return false; } if (!e || (e.hp ?? 0) <= 0 || (e.boss && e.faction === 'neutral')) return true; if (o.stopAt && e.hp! / e.maxHp! <= o.stopAt) return true;
      this.evade(id); if (this.p.hp < this.p.stats.maxHp * 0.45 && this.bag().some(i => i?.id.startsWith('potion_hp'))) this.send({ c: 'useItem', slot: this.bag().findIndex(i => i?.id.startsWith('potion_hp')), aim: this.aim(this.p) });
      const reach = 1.9 + (this.w.get(id)?.radius ?? 0.5); if (this.dist(e) > reach) { this.walk(e.x, e.z, reach - 0.3, 1, false); continue; }
      for (const key of o.keys ?? []) if (!(this.vit.cd[key]?.[0]! > 0) && this.vit.sp > 50) this.send({ c: 'cast', key, aim: this.aim(e) }); this.send({ c: 'attack', aim: this.aim(e) }); this.tick(3);
    }
    return false;
  }
  /** 契符用完了就回工作台补 */
  stock(n = 4) { this.gather('fiber', 24); this.gather('herb', 4); this.craft('paper', 4); this.craft('talisman1', n); }
  /** 猎捕：找到合适的野兽，打残后投符直至结契 */
  hunt(prefer: (sp: string) => boolean = () => true, talisman = 'talisman1', tries = 16): string {
    for (let k = 0; k < tries; k++) {
      if (this.count(talisman) < 1) this.stock();
      const wild = (v: EntView) => v.k === 'beast' && v.data?.mode === 'wild' && (v.hp ?? 0) > 0 && (v.lv ?? 9) <= this.p.lv + 3 && !v.name?.startsWith('精英'), e = this.find(v => wild(v) && prefer(v.sp!)) ?? (k > 1 ? this.find(wild) : undefined); if (!e) { this.roam(k); continue; } this.rest(); this.walk(e.x, e.z, 3); const n = this.self.beasts.length;
      const lone = this.p.save.beasts.length && this.self.loadout.compiled.skills.weapon; if (!this.fight(e.id, { stopAt: lone ? 0.55 : 0.4, sec: 40 })) continue;
      for (let q = 0; q < 10 && this.ents.has(e.id) && this.ents.get(e.id)!.hp! > 0 && this.self.beasts.length === n; q++) { const v = this.ents.get(e.id)!; if (this.dist(v) > 9) this.walk(v.x, v.z, 6, 5, false); if (this.count(talisman) < 1) break; this.use(talisman, v); this.until(() => this.self.beasts.length > n || !this.fx.slice(-60).some(f => f.f === 'capture' && f.id === e.id && f.stage !== 'fail'), 5); this.wait(0.5); }
      if (this.self.beasts.length > n) return this.self.beasts[this.self.beasts.length - 1].sp;
    }
    throw new Error('猎捕失败：' + this.toasts.slice(-4).join('｜'));
  }
}
/** 只挑好欺负的：同级以下、非精英，可限定掉落 */
export const prey = (bot: Bot, drop?: string) => bot.find(v => v.k === 'beast' && v.data?.mode === 'wild' && v.hp! > 0 && !v.name?.startsWith('精英') && v.lv! <= bot.p.lv && (!drop || mustSpecies(v.sp!).drops.some(d => d.item === drop && d.chance >= 0.4)));
export const roleOf = (sp: string) => mustSpecies(sp).signature;
