/** 世界解锁：条件进度、献祭、共鸣叩界、自动检测与全房间广播。解锁相关计数都存在 save.offered（全房间共享）：
 *  `<世界>:<物品>`=已献数量　`attune:<世界>`=已共鸣　`pass:<秘境>`=带出信物的最高阶位　`core:<物品>`=曾获得的界核 */
import type { CondView, GateData } from '../../../shared/protocol';
import type { Element, RealmId, UnlockCond, WorldDef, WorldId } from '../../../shared/types';
import type { PlayerEnt } from '../../ents';
import type { Game } from '../../game';
import { WORLDS, getItem, getSpecies, getWorld } from '../../../shared/data';
import { gameOf, svc } from '../../services';

/** 需要随身带出信物才算数的秘境 */
export const PASS: Partial<Record<RealmId, string>> = { tomb: 'netherpass' };
const off = (g: Game, k: string) => g.save.offered[k] ?? 0;
const setOff = (g: Game, k: string, v: number) => { g.save.offered[k] = v; for (const p of g.players.values()) g.dirty(p, 'progress'); };
/** 主世界定义（以注册表为准，测试可注入覆盖）；秘境或未知 id 返回 undefined */
export const mainWorld = (id: string): WorldDef | undefined => WORLDS.some(w => w.id === id) ? getWorld(id) : undefined;

/** 全房间收录的灵兽种类 */
export function codexCount(g: Game): number { const s = new Set<string>(); for (const k in g.save.players) for (const sp in g.save.players[k].codex) if (g.save.players[k].codex[sp].caught > 0) s.add(sp); return s.size; }
/** 全房间集齐的界核种类：曾获得过的都算，背包里的兜底 */
export function coreCount(g: Game): number {
  const all = new Set(WORLDS.map(w => w.core)), s = new Set<string>(); for (const k in g.save.offered) if (k.startsWith('core:') && g.save.offered[k] > 0 && all.has(k.slice(5))) s.add(k.slice(5));
  for (const k in g.save.players) for (const i of g.save.players[k].bag) if (i && all.has(i.id)) s.add(i.id); return s.size;
}
/** 当前灵阵（含随行）中各元素的上阵数，双元素灵兽两边都算 */
export function lineup(p: PlayerEnt): Partial<Record<Element, number>> {
  const o: Partial<Record<Element, number>> = {}, on = new Set(Object.values(p.save.presets[p.save.preset] ?? {}));
  for (const b of p.save.beasts) { const d = on.has(b.uid) ? getSpecies(b.sp) : undefined; if (d) for (const e of new Set([d.element, d.element2])) if (e) o[e] = (o[e] ?? 0) + 1; } return o;
}
export function condView(g: Game, id: string, c: UnlockCond, p?: PlayerEnt): CondView {
  const v = (cur: number, max = 1): CondView => ({ t: c.t, text: c.text, ok: cur >= max, cur: Math.min(cur, max), max });
  switch (c.t) {
    case 'boss': return v(g.save.bossKills[c.sp] ?? 0);
    case 'tech': return v(g.save.tech.includes(c.id) ? 1 : 0);
    case 'quest': return v(Object.values(g.save.players).some(s => s.questsDone.includes(c.id)) ? 1 : 0);
    case 'offer': { const items = c.items.map(i => ({ id: i.id, n: i.n, given: Math.min(i.n, off(g, `${id}:${i.id}`)), have: p ? svc.count(p, i.id) ?? 0 : 0 })); return { ...v(items.reduce((n, i) => n + i.given, 0), items.reduce((n, i) => n + i.n, 0)), items }; }
    case 'resonance': { const done = off(g, 'attune:' + id) > 0; return { ...v(done ? c.count : p ? lineup(p)[c.element] ?? 0 : 0, c.count), ok: done }; }
    case 'codex': return v(codexCount(g), c.n);
    case 'extract': return v(off(g, 'pass:' + c.realm) >= c.tier ? 1 : 0);
    case 'cores': return v(coreCount(g), c.n);
  }
}
export const met = (g: Game, d: WorldDef) => !d.unlock.length || d.unlock.some(l => l.length > 0 && l.every(c => condView(g, d.id, c).ok));
export function gateData(p: PlayerEnt, natural: boolean): GateData {
  const g = gameOf(p), n = (id: string) => [...g.players.values()].filter(o => o.conn && !o.realm && o.save.world === id).length;
  return { world: natural, worlds: WORLDS.map(({ id }) => { const d = mainWorld(id)!; return { id: d.id as WorldId, name: d.name, title: d.title, lv: d.lv, unlocked: g.save.worlds.includes(d.id as WorldId), here: p.save.world === d.id, players: n(d.id), groups: d.unlock.map(l => l.map(c => condView(g, d.id, c, p))) }; }) };
}

export function openWorld(g: Game, p: PlayerEnt | null, id: string) {
  const d = mainWorld(id); if (!d || g.save.worlds.includes(d.id as WorldId)) return; g.save.worlds.push(d.id as WorldId);
  for (const o of g.players.values()) { g.dirty(o, 'progress'); g.send(o, { m: 'discover', kind: 'world', id: d.id, name: d.name, desc: `新的世界已向你敞开——${d.title}` }); svc.toast(o, `星门震鸣：「${d.name}」已解锁${p && o !== p ? `（${p.name}）` : ''}`, 'epic'); }
  for (const w of g.worlds.values()) { if (w.tier || !w.players.size) continue; for (const e of w.ents.values()) if (e.kind === 'bld' && (e.def.func.t === 'gate' || e.def.func.t === 'altar')) w.fx({ f: 'magic', s: 'unlock', x: e.x, y: e.y + 2, z: e.z, el: 'light', n: 3 }); w.fx({ f: 'sfx', s: 'unlock' }); }
  g.all({ m: 'chat', from: '系统', text: `${p ? `${p.name} 开启了` : '众人开启了'}通往「${d.name}」的道路`, sys: true }); g.bus.emit('unlockWorld', { p, world: d.id as WorldId });
}
/** 逐界核对条件，满足即解锁 */
export function checkUnlocks(g: Game, by: PlayerEnt | null = null) { for (const { id } of WORLDS) if (!g.save.worlds.includes(id as WorldId)) { const d = mainWorld(id)!; if (met(g, d)) openWorld(g, by, id); } }

/** 献祭：把背包里还缺的份额一次交上，可分多次、多人共同完成 */
export function offer(p: PlayerEnt, id: string): boolean {
  const g = gameOf(p), d = mainWorld(id); if (!d) return false; if (g.save.worlds.includes(d.id as WorldId)) { svc.toast(p, `「${d.name}」早已开启`, 'info'); return false; }
  const need = d.unlock.flat().flatMap(c => c.t === 'offer' ? c.items : []); if (!need.length) { svc.toast(p, `「${d.name}」不受供奉，须另寻他法`, 'bad'); return false; }
  const got: string[] = []; let left = 0;
  for (const i of need) { const k = `${id}:${i.id}`, miss = i.n - off(g, k), n = Math.min(miss, svc.count(p, i.id)); if (n > 0 && svc.take(p, i.id, n)) { setOff(g, k, off(g, k) + n); got.push(`${getItem(i.id)?.name ?? i.id}×${n}`); } left += Math.max(0, i.n - off(g, k)); }
  if (!got.length) { svc.toast(p, left ? `供奉不足，还差：${need.filter(i => off(g, `${id}:${i.id}`) < i.n).map(i => `${getItem(i.id)?.name ?? i.id}×${i.n - off(g, `${id}:${i.id}`)}`).join('、')}` : '供奉已足，还需满足其他条件', left ? 'bad' : 'info'); return false; }
  svc.toast(p, `献上 ${got.join('、')}${left ? `，还差 ${left} 件` : ''}`, 'good'); checkUnlocks(g, p); return true;
}
/** 共鸣叩界：核对当前灵阵的元素 */
export function attune(p: PlayerEnt, id: string): boolean {
  const g = gameOf(p), d = mainWorld(id), c = d?.unlock.flat().find(c => c.t === 'resonance'); if (!d) return false; if (g.save.worlds.includes(d.id as WorldId)) { svc.toast(p, `「${d.name}」早已开启`, 'info'); return false; }
  if (c?.t !== 'resonance') { svc.toast(p, `祭坛对「${d.name}」没有回应`, 'bad'); return false; }
  const n = lineup(p)[c.element] ?? 0; if (n < c.count) { svc.toast(p, `共鸣太弱：${c.text}（当前 ${n}/${c.count}）`, 'bad'); return false; }
  setOff(g, 'attune:' + id, 1); checkUnlocks(g, p); return true;
}
/** 带出秘境信物 */
export function recordPass(g: Game, p: PlayerEnt, realm: RealmId, tier: number, items: readonly { id: string }[]) { const pass = PASS[realm]; if ((!pass || items.some(i => i.id === pass)) && tier > off(g, 'pass:' + realm)) setOff(g, 'pass:' + realm, tier); checkUnlocks(g, p); }
export const recordCore = (g: Game, p: PlayerEnt | null, item: string) => { if (item.startsWith('core_') && !off(g, 'core:' + item) && WORLDS.some(w => w.core === item)) { setOff(g, 'core:' + item, 1); checkUnlocks(g, p); } };
Object.assign(svc, { unlockWorld: (p: PlayerEnt | null, id: WorldId) => { if (p) openWorld(gameOf(p), p, id); } });
