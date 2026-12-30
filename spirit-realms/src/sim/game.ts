import { waitTime, preview } from './combat/ultimate';
import { uc } from './combat/state';
/** 一局游戏（一个存档 / 一个房间）：玩家、世界实例、命令分发、存档。运行于浏览器(Worker/主线程)或 Node。 */
import { cleanLook } from '../shared/avatar';
import type { CompiledLoadout, GameSave, LoadoutSlot, PlayerSave, WorldDef, WorldId } from '../shared/types';
import type { Cmd, SMsg, SelfSections, Vitals } from '../shared/protocol';
import { BAG_SIZE, DAY_LEN, DT, HOT_SIZE, MAX_PLAYERS, PLAYER, REACH } from '../shared/constants';
import { getWorld, mustWorld } from '../shared/data';
import { playerBase, xpToNext } from '../shared/formulas';
import { armId, garbOf } from '../shared/wear';
import { hashStr } from '../shared/math';
import { createTerrain, stepTerrain, type Terrain } from '../shared/terrain';
import { pushOut } from '../shared/physics';
import { Bus } from './events';
import type { Conn, PlayerEnt } from './ents';
import { games, svc } from './services';
import { formHint } from './combat/stance';
import { followHint } from './combat/follow';
import { tempGains } from './combat/status';
import { World, type System } from './world';
import { attachSystem, attachView, fighting } from './systems/attach';
import { SYSTEMS } from './systems';
import { interacts } from './registry';
import { validCmd } from './validate';
import { reseat, tenable } from './reseat';
import { salvage } from './systems/home/salvage';
import { repairSave } from './repair';

type Handler<C extends Cmd['c']> = (p: PlayerEnt, cmd: Extract<Cmd, { c: C }>, w: World) => void;
export interface GameOpts { attach?: boolean; solo: boolean; onSave?: (s: GameSave) => void; cheats?: boolean; log?: (s: string) => void;
  /** 宿主会不时调用 warm()：地形提前分帧生成，不在开门的那一刻卡住全房 */ warm?: boolean }

export const emptyCompiled = (): CompiledLoadout => ({ basic: { type: 'fist', element: 'wood', combo: [], atk: 0, procs: [] }, skills: {}, resonances: [], stats: {}, procs: [], flat: { hp: 0, atk: 0, def: 0, spi: 0 } });
export const newSave = (id: string, name: string, seed: number, difficulty: 1 | 2 | 3 = 2): GameSave => ({ v: 1, id, name, seed, created: 0, played: 0, day: 1, time: 0.3, tech: [], worlds: ['verdant'], offered: {}, bossKills: {}, players: {}, worldState: {}, rules: { pvp: false, difficulty } });
export const newPlayer = (pid: string, name: string, look: PlayerSave['look']): PlayerSave => ({
  pid, name, look: cleanLook(look), lv: 1, xp: 0, jade: 50, insight: 0, bag: Array(BAG_SIZE).fill(null), hot: Array(HOT_SIZE).fill(null), beasts: [], presets: [{}, {}, {}], preset: 0, quests: [], questsDone: [], codex: {}, reactions: [], resonances: [],
  hp: 1, hunger: 90, world: 'verdant', x: NaN, y: 0, z: 0, buffs: [], stats: {}, safe: 2, tutorial: 0, kit: {}, wear: { hand: armId('sword', 0), ...garbOf(0) }, arms: ['sword', null, null],
});

interface Job { def: WorldDef; seed: number; tier: number }
const jobKey = (def: WorldDef, seed: number, tier: number) => `${def.id}:${seed}:${tier}`;

export class Game {
  save: GameSave; opts: GameOpts; bus = new Bus(); systems: System[] = SYSTEMS;
  worlds = new Map<string, World>(); players = new Map<string, PlayerEnt>();   // pid -> 实体
  private idc = 1; private handlers: Partial<Record<string, (p: PlayerEnt, c: any, w: World) => void>> = {};
  private out = new Map<Conn, SMsg[]>(); private byConn = new Map<string, PlayerEnt>();
  private saveIn = 60; private savedAt = -9; private saveAt = 0; tickN = 0; private fault: unknown;
  /** 自身分区构建器，可被系统覆盖/扩展 */
  sections: { [K in keyof SelfSections]: (p: PlayerEnt) => SelfSections[K] };

  constructor(save: GameSave, opts: GameOpts) {
    this.save = repairSave(save); this.opts = opts;
    this.sections = {
      profile: p => { const s = p.save; return { pid: s.pid, name: s.name, look: s.look, lv: s.lv, xp: s.xp, jade: s.jade, insight: s.insight, preset: s.preset, safe: s.safe, stats: s.stats, tutorial: s.tutorial, kit: s.kit ?? {}, wear: s.wear ?? {}, arms: s.arms }; },
      bag: p => p.save.bag, hot: p => p.save.hot, beasts: p => p.save.beasts, presets: p => p.save.presets,
      loadout: p => ({ compiled: p.compiled, slots: (['weapon', 'wing', 'relic', 'armor', 'r1', 'r2', 'r3', 'r4', 'core', 'f1', 'f2'] as LoadoutSlot[]).filter(s => svc.slotUnlocked(p, s)), stats: { maxHp: p.stats.maxHp, atk: p.stats.atk, def: p.stats.def, spi: p.stats.spi, mods: p.stats.mods } }),
      sheet: p => ({ stats: { maxHp: p.stats.maxHp, atk: p.stats.atk, def: p.stats.def, spi: p.stats.spi, mods: p.stats.mods }, temp: tempGains(p) }),
      quests: p => ({ active: p.save.quests, done: p.save.questsDone }),
      codex: p => ({ species: p.save.codex, reactions: p.save.reactions, resonances: p.save.resonances }),
      progress: () => ({ tech: this.save.tech, worlds: this.save.worlds, offered: this.save.offered, bossKills: this.save.bossKills }),
      ways: () => ({ world: '', lit: [] }),
      realm: p => p.realm?.hud ?? null,
    };
    this.on('interact', (p, c, w) => {
      const e = w.get(c.id); if (!e || e.dead || p.hp <= 0) return;
      if (Math.hypot(e.x - p.x, e.z - p.z) > REACH + e.radius + 2.5) return;
      (interacts.get(e.kind === 'bld' ? 'bld:' + e.def.func.t : e.kind) ?? interacts.get(e.kind))?.(w, p, e, c.act, c.arg);
    });
    if (opts.attach) this.systems = [...SYSTEMS, attachSystem];
    for (const s of this.systems) s.register?.(this);
  }
  nextId() { return this.idc++; }
  log(s: string) { this.opts.log?.(s); }
  /** 注册命令处理器（每种命令只允许一个处理者） */
  on<C extends Cmd['c']>(c: C, h: Handler<C>) { if (this.handlers[c]) throw new Error('命令重复注册: ' + c); this.handlers[c] = h as never; }
  /** 每条命令交给处理器之前先过一遍（骑着的先下来）；返回 true 就此作罢 */
  before?: (p: PlayerEnt, c: Cmd, w: World) => boolean | void;
  /** 标记自身分区需要重发 */
  dirty(p: PlayerEnt, ...k: (keyof SelfSections)[]) { for (const s of k) p.dirty.add(s); }
  send(p: PlayerEnt, m: SMsg) { if (!p.conn) return; let l = this.out.get(p.conn); if (!l) this.out.set(p.conn, l = []); l.push(m); }
  /** 给全体在线玩家 */
  all(m: SMsg) { for (const p of this.players.values()) this.send(p, m); }
  get online() { return [...this.players.values()].filter(p => p.conn).length; }

  // ───── 地形预生成 ─────
  private made = new Map<string, Terrain>(); private jobs: Job[] = [];
  private worldJob(k: string): Job | undefined { const def = getWorld(k); return def && !this.worlds.has(k) ? { def, seed: hashStr(k + this.save.seed), tier: 0 } : undefined; }
  private work(j: Job, ms: number): boolean { const k = jobKey(j.def, j.seed, j.tier); if (this.made.has(k)) return true; const t = stepTerrain(j.def, j.seed, j.tier || undefined, ms); if (t) this.made.set(k, t); return !!t; }
  /** 预约一份秘境地形；不再需要时用 release 归还 */
  reserve(def: WorldDef, seed: number, tier: number) { if (this.opts.warm) this.jobs.push({ def, seed, tier }); }
  release(def: WorldDef, seed: number, tier: number) { const k = jobKey(def, seed, tier); this.made.delete(k); this.jobs = this.jobs.filter(j => jobKey(j.def, j.seed, j.tier) !== k); }
  /** 预约的地形是否已就绪（宿主不支持预生成时视为就绪，届时当场生成） */
  prepared(def: WorldDef, seed: number, tier: number) { return !this.opts.warm || this.made.has(jobKey(def, seed, tier)); }
  /** 取走备好的地形，没有则当场生成 */
  terrain(def: WorldDef, seed: number, tier: number): Terrain { const k = jobKey(def, seed, tier), t = this.made.get(k); this.made.delete(k); return t ?? createTerrain(def, seed, tier || undefined); }
  get urgent() { return this.jobs.length > 0; }
  /** 花约 ms 毫秒推进预生成：先做预约的秘境，再做已解锁而尚未打开的世界；没有活可干时返回 false */
  warm(ms: number): boolean {
    const j = this.jobs[0]; if (j) { if (this.work(j, ms)) this.jobs.shift(); return true; }
    for (const k of this.save.worlds) { const w = this.worldJob(k); if (w && !this.made.has(jobKey(w.def, w.seed, 0))) { this.work(w, ms); return true; } } return false;
  }
  /** 为即将加入的玩家备好其所在世界；返回 true 表示可以加入了 */
  warmFor(pid: string, ms: number): boolean { const j = this.worldJob(this.homeKey(pid)); return !j || this.work(j, ms); }
  private homeKey(pid: string): string { const k = this.save.players[pid]?.world; return k && this.save.worlds.includes(k as WorldId) ? k : 'verdant'; }

  // ───── 世界实例 ─────
  world(k: string): World {
    let w = this.worlds.get(k);
    if (!w) {
      w = new World(this, k, mustWorld(k), hashStr(k + this.save.seed)); this.worlds.set(k, w); reseat(w, this.save); this.boot(w); salvage(w);
      const off = this.save.worldState[`${k}:_left`] as number | undefined; if (off !== undefined) this.catchUp(w, this.save.played - off);
    }
    return w;
  }
  boot(w: World) { for (const s of this.systems) s.init?.(w); for (const s of this.systems) { const d = this.save.worldState[`${w.key}:${s.id}`]; if (d === undefined) continue; try { s.load?.(w, d); } catch (e) { console.error(`[存档] ${w.key}:${s.id} 有损坏，已载入可用部分`, e); } } }
  private catchUp(w: World, sec: number) { if (sec > 1) for (const s of this.systems) try { s.catchUp?.(w, Math.min(sec, 86400)); } catch (e) { console.error(`[离线推进] ${w.key}:${s.id}`, e); } }   // 出错也要让人进得来
  worldOf(p: PlayerEnt): World { for (const w of this.worlds.values()) if (w.players.has(p.id)) return w; throw new Error('玩家不在任何世界'); }
  /** 把玩家放进世界实例（世界/秘境系统调用；普通传送请用 svc.travel） */
  enter(p: PlayerEnt, w: World, x: number, z: number, y?: number) {
    for (const o of this.worlds.values()) if (o.players.has(p.id)) { this.bus.emit('leaveWorld', { p, w: o }); o.detach(p); p.dead = false; if (!o.players.size) o.leftAt = this.save.played; }
    if (!w.players.size && w.leftAt) { this.catchUp(w, this.save.played - w.leftAt); w.leftAt = 0; }
    p.x = x; p.z = z; p.y = y ?? w.ground(x, z); p.vx = p.vy = p.vz = 0; p.impulseUntil = w.time + 1; p.safePos = [p.x, p.y, p.z]; p.lastHurt = -99; p.lastCombat = -99; p.trail = [];
    w.ents.set(p.id, p); w.units.set(p.id, p); w.players.set(p.id, p); w.reindex(p); w.resetKnown(p);
    p.save.world = w.key; this.sendWorld(p, w); this.bus.emit('enterWorld', { p, w });
  }
  sendWorld(p: PlayerEnt, w: World) { this.send(p, { m: 'world', worldId: w.key, def: w.def.id, seed: w.seed, you: p.id, x: p.x, y: p.y, z: p.z, time: this.save.time, day: this.save.day, weather: w.weather, realm: w.tier ? { tier: w.tier, seed: w.seed } : undefined }); }
  closeWorld(w: World) { if (w.players.size) throw new Error('世界仍有玩家'); this.worlds.delete(w.key); }

  // ───── 连接 ─────
  join(conn: Conn, cmd: Extract<Cmd, { c: 'join' }>): PlayerEnt | null {
    let p = this.players.get(cmd.pid);
    if (p?.conn) { if (p.conn !== conn) { p.conn.close('账号在其他地方登录'); this.drop(p.conn); } p = this.players.get(cmd.pid); }
    if (!p && this.online >= MAX_PLAYERS) { conn.send([{ m: 'kick', why: `房间已满（最多 ${MAX_PLAYERS} 人）` }]); return null; }
    const s = this.save.players[cmd.pid] ??= newPlayer(cmd.pid, cmd.name, cmd.look); s.name = cmd.name.slice(0, 16) || '无名灵师';
    if (!p) { p = this.makePlayer(s); games.set(p, this); this.players.set(cmd.pid, p); }
    p.conn = conn; p.name = s.name; this.byConn.set(conn.id, p);
    this.send(p, { m: 'welcome', you: p.id, pid: s.pid, worldId: s.world, seed: this.save.seed, save: { name: this.save.name, id: this.save.id }, solo: this.opts.solo, tickRate: 20 });
    svc.recompile(p);
    const key = this.homeKey(cmd.pid), w = this.world(key);
    const was = Number.isFinite(s.x) && s.x !== null && key === s.world, back = was && tenable(w, s.x, s.z, s.y), sp = w.terrain.pois.find(q => q.kind === 'spawn'), k = w.players.size, r = k ? 1.5 + k * 0.12 : 0;   // 新人绕出生点错开站，不叠在同伴身上
    const at = back ? s : pushOut(w.cols, (sp?.x ?? 0) + Math.sin(k * 2.4) * r, (sp?.z ?? 0) + Math.cos(k * 2.4) * r, w.terrain.height(sp?.x ?? 0, sp?.z ?? 0), PLAYER.radius, PLAYER.height);
    this.enter(p, w, at.x, at.z, back && s.y ? Math.max(s.y, w.terrain.height(at.x, at.z)) : undefined);
    this.dirty(p, 'profile', 'bag', 'hot', 'beasts', 'presets', 'loadout', 'sheet', 'quests', 'codex', 'progress', 'realm');
    this.bus.emit('join', { p }); if (was && !back) svc.toast(p, '上次停下的地方如今站不住人了，已送你回出生点', 'info'); return p;
  }
  private makePlayer(s: PlayerSave): PlayerEnt {
    const b = playerBase(s.lv), st = { maxHp: b.hp, atk: b.atk, def: b.def, spi: b.spi, mods: {} };
    return { id: this.nextId(), kind: 'player', pid: s.pid, save: s, conn: null, x: 0, y: 0, z: 0, rot: 0, radius: PLAYER.radius, height: PLAYER.height, rev: 1, mrev: 1, name: s.name, lv: s.lv, faction: 'player', team: 'P', hp: Math.max(1, b.hp * (s.hp || 1)), base: { ...st, mods: {} }, stats: st, shield: 0, gauges: {}, statuses: [], buffs: [], anim: 'idle', animLock: 0, vx: 0, vy: 0, vz: 0, cds: {}, lastHurt: -99, lastCombat: -99, dmgBy: {}, sp: b.sp, stamina: 100, ult: 0, compiled: emptyCompiled(), ramp: {}, prism: 0, comboStep: 0, comboAt: 0, aim: { x: 0, y: 0, z: 0, rot: 0, pitch: 0 }, cmdMode: 'follow', lastSeq: 0, moveAnim: 'idle', airborne: 0, dirty: new Set(), impulseUntil: 0, safePos: [0, 0, 0] };
  }
  /** 断线 */
  drop(conn: Conn) {
    const p = this.byConn.get(conn.id); this.byConn.delete(conn.id); this.out.delete(conn); if (!p || p.conn !== conn) return;
    p.conn = null; this.bus.emit('leave', { p }); this.storePlayer(p);
    for (const w of this.worlds.values()) if (w.players.has(p.id)) { this.bus.emit('leaveWorld', { p, w }); w.remove(p); if (!w.players.size) w.leftAt = this.save.played; }
    this.players.delete(p.pid);
  }
  handle(conn: Conn, cmd: Cmd) {
    if (!validCmd(cmd)) { this.log('非法命令'); return; }
    if (cmd.c === 'join') {
      if (this.byConn.has(conn.id)) return;
      try { this.join(conn, cmd); } catch (e) { // 单个角色载入失败只请走本人，不牵连房间与进程
        console.error('[join]', e); conn.send([{ m: 'kick', why: '角色载入失败，存档可能已损坏' }]); try { this.drop(conn); } catch { this.byConn.delete(conn.id); this.players.delete(cmd.pid); }
      }
      return;
    }
    if (cmd.c === 'ping') { conn.send([{ m: 'pong', t: cmd.t }]); return; }
    const p = this.byConn.get(conn.id); if (!p) return;
    if (cmd.c === 'save') { const t = this.save.played; if (this.opts.solo || (t - this.savedAt >= 1 && t >= this.saveAt)) this.saveNow(); else this.saveIn = Math.min(this.saveIn, Math.max(0, this.saveAt - t)); return; }   // 联机时密集的存盘请求合并：紧跟着补存一次，此后每秒至多一次
    const h = this.handlers[cmd.c]; if (!h) { this.log('未处理命令 ' + cmd.c); return; }
    try { const w = this.worldOf(p); if (!this.before?.(p, cmd, w)) h(p, cmd, w); } catch (e) { console.error(`[cmd ${cmd.c}]`, e); }
  }
  // ───── 主循环 ─────
  tick() {
    this.tickN++; this.save.played += DT; this.save.time += DT / DAY_LEN;
    if (this.save.time >= 1) { this.save.time -= 1; this.save.day++; this.bus.emit('day', { day: this.save.day }); }
    for (const w of [...this.worlds.values()]) if (w.players.size) this.guard(() => w.tick(DT));
    for (const p of this.players.values()) if (p.dirty.size && p.conn) { const s: Record<string, unknown> = {}; for (const k of p.dirty) s[k] = this.sections[k as keyof SelfSections](p); p.dirty.clear(); this.send(p, { m: 'self', s: s as Partial<SelfSections> }); }
    for (const w of this.worlds.values()) if (w.players.size) this.guard(() => w.flush());
    for (const [c, l] of this.out) if (l.length) { c.send(l); this.out.set(c, []); }
    if ((this.saveIn -= DT) <= 0) { this.saveIn = 60; this.saveNow(); }
    if (this.fault !== undefined) { const e = this.fault; this.fault = undefined; throw e; }
  }
  /** 各系统互不牵连：一处出错时其余照常推进、消息照常下发，首个错误在本 tick 末尾抛给宿主记录 */
  guard(f: () => void) { try { f(); } catch (e) { this.fault ??= e; } }
  vitals(p: PlayerEnt): Vitals {
    const r = (v: number) => Math.round(v * 100) / 100, cd: Vitals['cd'] = {}; const w = this.worldOf(p), art = p.ultOn?.style && uc(p).art;
    const keys = art ? { ...art.floor, ...p.cds } : p.cds;
    for (const k in keys) {
      const left = art ? waitTime(w, p, k) : p.cds[k];
      if (left > 1e-6) cd[k as 'weapon'] = [r(left), r((p.compiled.skills as any)[k]?.cd ?? (k === 'combo' ? p.compiled.combo?.cd : 0) ?? 0)];
    }
    return { ...(p.attach && { attach: attachView(p.attach, fighting(w, p)) }), practice: w.practice, ultOn: preview(w, p), forms: formHint(w, p), follow: followHint(w, p), hp: Math.ceil(p.hp), maxHp: Math.ceil(p.stats.maxHp), sp: Math.floor(p.sp), maxSp: Math.round(playerBase(p.save.lv).sp * (1 + (p.stats.mods.sp ?? 0))), st: Math.floor(p.stamina), maxSt: Math.round(100 * (1 + (p.stats.mods.stamina ?? 0))), hunger: Math.round(p.save.hunger), temp: r((p as any).temp ?? 20), ult: Math.floor(p.ult), shield: Math.ceil(p.shield), way: p.way && { name: p.way.name, left: r(p.way.left), total: p.way.total }, rest: (p.anim === 'sleep' && !p.statuses.some(s => s.id === 'sleep')) || undefined, cd, buffs: [...p.statuses.map(s => [s.id, r(s.left), s.stack] as [string, number, number]), ...p.buffs.filter(b => b.left > 0).map(b => [b.name, r(b.left)] as [string, number]), ...p.save.buffs.map(b => [b.name, r(b.left)] as [string, number])], ultLeft: p.ultOn ? r(p.ultOn.left) : undefined, ultBase: p.ultOn?.base, ultAdded: p.ultOn && r(p.ultOn.added), downed: p.downed === undefined ? undefined : r(p.downed), fell: p.fell, thrown: (p.rideBan ?? 0) > this.save.played ? r(p.rideBan! - this.save.played) : undefined, speed: r(1 + (p.stats.mods.move ?? 0)), feather: p.statuses.some(s => s.id === 'feather') || undefined };
  }
  // ───── 存档 ─────
  storePlayer(p: PlayerEnt) { const s = p.save; s.hp = p.hp / p.stats.maxHp; if (!p.realm) { s.x = p.x; s.y = p.y; s.z = p.z; } }
  saveNow() {
    if (this.opts.attach) return;
    this.savedAt = this.save.played; this.saveAt = Math.max(this.saveAt, this.savedAt - 1) + 1;
    for (const p of this.players.values()) this.storePlayer(p);
    for (const w of this.worlds.values()) if (!w.tier) { for (const s of this.systems) try { const d = s.save?.(w); if (d !== undefined) this.save.worldState[`${w.key}:${s.id}`] = d; } catch (e) { console.error(`[存档] ${w.key}:${s.id} 写入失败，沿用上次内容`, e); } this.save.worldState[`${w.key}:_left`] = w.players.size ? this.save.played : w.leftAt || this.save.played; }
    this.opts.onSave?.(this.save);
  }
}
export { xpToNext };
