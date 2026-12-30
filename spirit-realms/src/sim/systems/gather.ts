/** 采集：资源点生成/采掘/重生、元素机关、徒手采集、存档 */
import type { ItemStack, NodeDef, WorldFx } from '../../shared/types';
import type { CastCtx, NodeEnt, PlayerEnt, Unit } from '../ents';
import type { System, World } from '../world';
import { getItem, getNode, getReaction, nodesOf } from '../../shared/data';
import { beastTier, castGain, pickTool, soft, tierMul, tierNote, TIER_NAME, TOOL_INFO, toolItem, toolsFor } from '../../shared/kit';
import { hashStr } from '../../shared/math';
import { onInteract, onWorldHit } from '../registry';
import { svc } from '../services';
import { alive, bump, every, playerOf } from './progress/priv';
import { GROVE_SLOT, OUTER_SLOT, groveStamp, layout, outerStamp, wilds } from './progress/nodes';
import { clearMark } from '../combat/react';
import { drawDrop, produced } from './array';
import { swing } from './progress/use';

/** 槽位号：0~4999 全图撒点、5000~9999 出生区资源地（各自布置变化即作废），≥10000 由其他系统指定，20000~29999 未指定时按生成顺序自动分配，≥30000 扩岛新添的野外（同样自成一段） */
const GIVEN_SLOT = 10000, AUTO_SLOT = 20000, MAX_TEMP = 80, PARTIAL = 0.35;
interface GatherState { nodes: Map<number, NodeEnt>; gone: Set<NodeEnt>; auto: number; opened: Set<number>; pending: Map<number, number>; acc: WeakMap<NodeEnt, number>; temps: number; /** 落在玩家院子里而不再布置的资源地槽位 */ off: Set<number>; /** 老存档首次添上的几段，待与屋舍田地核对 */ graft: Set<Late> }
const gs = (w: World): GatherState => w.state.gather ??= { nodes: new Map(), gone: new Set(), auto: AUTO_SLOT, opened: new Set(), pending: new Map(), acc: new WeakMap(), temps: 0, off: new Set(), graft: new Set() } as GatherState;
/** 后来才添上的槽位段：g 出生区资源地，o 扩岛的野外。这些地方玩家可能早盖了房，院落里不长 */
type Late = 'g' | 'o';
const late = (slot: number): Late | undefined => slot >= OUTER_SLOT ? 'o' : slot >= GROVE_SLOT && slot < GIVEN_SLOT ? 'g' : undefined;
/** 灌溉量 0..1、催熟秒数 换算为「徒手一击=1」的统一单位 */
const UNIT: Partial<Record<keyof WorldFx, number>> = { water: 2, grow: 0.05 };
const NEED_NAME: Partial<Record<keyof WorldFx, string>> = { heat: '炽热', chill: '寒意', charge: '雷霆', gust: '疾风', light: '光明', water: '甘霖', grow: '生机', mine: '崩岩之力', reveal: '洞幽之眼', reap: '利刃', chop: '斧刃', till: '翻土' };
/** 反应特例：熔炼直接出锭，燎原把木头烧成炭 */
const smelt = (id: string) => id.endsWith('ore') && getItem(id.slice(0, -3) + 'bar') ? id.slice(0, -3) + 'bar' : id;
const char = (id: string) => id === 'wood' && getItem('coal') ? 'coal' : id;
/** 作用若来自元素反应，返回其元素对（按元素对识别，不依赖反应 id） */
const reactionOf = (ctx?: CastCtx) => ctx?.key === 'reaction' ? getReaction(ctx.skillId ?? '')?.pair.slice().sort().join('+') : undefined;

/** 采集阶位：工具看工具阶，徒手 0，幻技看灵兽等级（Lv12/24 升阶），无主设施视为满足 */
function tierOf(p: PlayerEnt | null, src: Unit | null, ctx?: CastCtx): number {
  const id = ctx?.skillId; if (id?.startsWith('tool:')) return getItem(id.slice(5))?.tool?.tier ?? 1; if (id === 'hand') return 0;
  if (!src || !ctx) return 9; if (src.kind === 'beast' || !p) return beastTier(src.lv);
  const lo = p.save.presets[p.save.preset] ?? {}, b = ctx.species ? p.save.beasts.find(x => x.sp === ctx.species && Object.values(lo).includes(x.uid)) : undefined; return beastTier(b?.lv ?? p.lv);
}
const byKit = (ctx?: CastCtx) => ctx?.skillId === 'hand' || !!ctx?.skillId?.startsWith('tool:');
/** 玩家亲自放出的招（四位幻技、合体技、变身的开场一击），连同它们召出的东西；反应、随行灵兽、灵枢柱另算 */
const casting = (src: Unit | null, ctx?: CastCtx) => !!src && src.kind !== 'beast' && !ctx?.fac && ctx?.key !== 'reaction' && /\.\w+$/.test(ctx?.skillId ?? '');
/** 阶位系数。工具、徒手与玩家的招式：低一阶三成半，低两阶采不动；随行灵兽与反应照旧只减半。幻技另按阶位放大采集量；合体技本就一扫一大片，不再放大（放大了矿会先碎，轮不到熔炼出锭） */
function mulOf(p: PlayerEnt | null, src: Unit | null, d: NodeDef, ctx?: CastCtx): number {
  const have = tierOf(p, src, ctx), kit = byKit(ctx), own = casting(src, ctx), k = have >= d.tier ? 1 : kit || own ? tierMul(have, d.tier) : 0.5;
  if (p && k < 1 && every(p, k ? 'tier' : 'tough', k ? 20 : 2.5)) {
    const n = tierNote(d, have), t = toolsFor(d)[0], good = t && toolItem(t, d.tier).name;
    svc.toast(p, kit && n ? `「${d.name}」${n.text}` : `「${d.name}」过于坚韧：灵兽满 ${(d.tier - 1) * 12} 级${good ? `，或用${good}（${TIER_NAME[d.tier]}）` : ''}才顺手${k ? '' : '，眼下采不动'}`, k ? 'info' : 'bad');
  }
  return own && !ctx?.skillId?.endsWith('.combo') ? k * castGain(have) : k;
}
function drop(w: World, e: NodeEnt, p: PlayerEnt | null, id: string, n: number, ctx?: CastCtx) {
  if (!(n > 0) || !getItem(id)) return; const s: ItemStack = { id, n }; if (ctx?.sink) return ctx.sink(s);
  const a = p ? Math.atan2(p.x - e.x, p.z - e.z) + (w.rng.next() - 0.5) * 1.6 : w.rng.next() * Math.PI * 2, r = e.def.kind === 'fish' ? 0.4 : e.def.radius * e.scale + 0.5;
  const d = svc.spawnDrop(w, e.x + Math.sin(a) * r, e.y + 0.6, e.z + Math.cos(a) * r, s, ctx?.array?.owner ?? p?.pid);
  if (w.game.opts.attach) produced(w, e, id, ctx?.array, d);
  if (d && ctx?.array?.pull) drawDrop(w, d, ctx.array, ctx.array.pull);
}
function strike(w: World, src: Unit | null, e: NodeEnt, fx: WorldFx, ctx?: CastCtx): boolean {
  if (e.dead || e.hp <= 0) return false; const d = e.def, lock = d.kind === 'lock'; if (ctx?.idle && !lock) return false; let amt = 0; for (const k of d.need) amt += Math.max(0, fx[k] ?? 0) * (UNIT[k] ?? 1); if (!(amt > 0)) return false;
  const p = playerOf(w, src), m = p?.stats.mods ?? {}; amt *= Math.max(0.1, 1 + (m.harvest ?? 0));
  if (!lock) { amt *= mulOf(p, src, d, ctx); if (!(amt > 0)) return false; }
  const react = reactionOf(ctx), conv = react === 'fire+rock' ? smelt : react === 'fire+wood' && d.kind === 'tree' ? char : (id: string) => id, twice = d.bonus && ctx?.element === d.bonus ? 2 : 1;
  const st = gs(w), done = Math.min(amt, e.hp); e.hp -= amt; w.fx({ f: 'hitNode', id: e.id, el: ctx?.element }, e.x, e.z);
  if (!lock && d.hp > 3 && d.drops[0]) {   // 逐击零星产出（合计约为主产物的三分之一）
    const f = d.drops[0], acc = (st.acc.get(e) ?? 0) + done / d.hp * PARTIAL * (f.n[0] + f.n[1]) / 2 * twice, n = Math.floor(acc); st.acc.set(e, acc - n); drop(w, e, p, conv(f.item), n, ctx);
  }
  if (e.hp <= 1e-6) shatter(w, e, p, twice, conv, ctx); w.touch(e); return true;
}
/** 出生区长得快；同来的人越多越快（按人数的平方根），十人一起开局也轮得过来 */
const haste = (w: World, e: NodeEnt) => { if (!e.quick) return 1; let n = 0; for (const p of w.players.values()) if (Math.hypot(p.x - e.x, p.z - e.z) < 90) n++; return e.quick / Math.sqrt(Math.max(1, n)); };
function shatter(w: World, e: NodeEnt, p: PlayerEnt | null, mul: number, conv: (id: string) => string, ctx?: CastCtx) {
  const d = e.def, st = gs(w), luck = 1 + Math.max(0, p?.stats.mods.luck ?? 0); e.hp = 0;
  if (e.temp) e.dead = true; else { e.respawnAt = w.tier ? Infinity : w.time + d.respawn * haste(w, e) * w.rng.range(0.85, 1.15); st.gone.add(e); }
  for (const f of d.drops) if (w.rng.chance(f.chance >= 1 ? 1 : f.chance * luck)) drop(w, e, d.kind === 'lock' ? null : p, conv(f.item), w.rng.int(f.n[0], f.n[1]) * (d.kind === 'lock' ? 1 : mul), ctx);
  if (d.kind === 'lock') unlock(w, e, p); else if (p) svc.addXp(p, 3 + w.def.lv[0] * 0.6 + d.tier * 3);
  if (w.game.opts.attach) clearMark(w, e);
  w.game.bus.emit('nodeBroken', { w, p, e, def: d.id });
}
/** 元素机关：宝藏全房间共享；首次开启额外给在场所有人经验与悟性 */
function unlock(w: World, e: NodeEnt, p: PlayerEnt | null) {
  const st = gs(w), first = !st.opened.has(e.slot); st.opened.add(e.slot); w.fx({ f: 'magic', s: 'unlock', x: e.x, y: e.y + 1, z: e.z, el: e.def.bonus });
  for (const o of w.players.values()) if (alive(o) && (o === p || Math.hypot(o.x - e.x, o.z - e.z) < 60)) {
    bump(o, 'locks'); svc.addXp(o, (30 + w.def.lv[0] * 8) * (first ? 1 : 0.4)); if (first) svc.addInsight(o, 3 + e.def.tier);
    svc.toast(o, `「${e.def.name}」回应了你的灵力，宝藏现世！${first ? `悟性 +${3 + e.def.tier}` : ''}`, 'epic');
  }
}
/** 重生位置是否被占（建筑、地块、站在上面的玩家） */
function blocked(w: World, e: NodeEnt): boolean {
  let hit = false; const r = e.def.radius + 0.6;
  w.each(e.x, e.z, 5, o => { if (hit || o === e) return; if (o.kind === 'bld') { const h = Math.max(o.def.size[0], o.def.size[2]) / 2 + 0.3; hit = Math.abs(o.x - e.x) < h && Math.abs(o.z - e.z) < h && Math.abs(o.y - e.y) < 4; } else if (o.kind === 'plot') hit = Math.hypot(o.x - e.x, o.z - e.z) < 1.4; else if (o.kind === 'player') hit = Math.hypot(o.x - e.x, o.z - e.z) < r; });
  return hit;
}
/** 玩家的院落：屋舍、田地近旁，或三面以上围着墙栏。资源地不往里长 */
function yard(w: World, e: NodeEnt): boolean {
  let hit = false, sides = 0; const pad = e.def.radius + 1.6;
  w.eachStatic(e.x, e.z, 9, (o, d) => { if (hit) return; if (o.kind === 'plot') hit = d < pad + 0.7; else if (o.kind === 'bld' && !o.data.world) { const dx = o.x - e.x, dz = o.z - e.z, h = Math.max(o.def.size[0], o.def.size[2]) / 2 + pad; if (Math.abs(dx) < h && Math.abs(dz) < h) hit = true; else if (o.def.cat === 'struct') sides |= 1 << (Math.abs(dx) > Math.abs(dz) ? dx > 0 ? 0 : 1 : dz > 0 ? 2 : 3); } });
  return hit || [1, 2, 4, 8].filter(b => sides & b).length >= 3;
}
/** 老存档第一次有这一段：落在院里的作罢，压着人的先收起来，等人走开再长 */
function graft(w: World) {
  const st = gs(w), at = Object.values(w.game.save.players).filter(p => p.world === w.key && Number.isFinite(p.x));
  for (const [slot, e] of [...st.nodes]) { const k = late(slot); if (!k || !st.graft.has(k)) continue; if (yard(w, e)) forgo(w, e); else if (at.some(p => Math.hypot(p.x - e.x, p.z - e.z) < e.def.radius + 1)) deplete(w, e, 20); }
  st.graft.clear();
}
function forgo(w: World, e: NodeEnt) { const st = gs(w); st.off.add(e.slot); st.nodes.delete(e.slot); st.gone.delete(e); w.remove(e); }
const regrow = (w: World, e: NodeEnt) => { e.hp = e.def.hp; e.respawnAt = 0; gs(w).gone.delete(e); gs(w).acc.delete(e); w.touch(e); };
function deplete(w: World, e: NodeEnt, left: number) { e.hp = 0; e.respawnAt = w.time + left; gs(w).gone.add(e); w.touch(e); }
function spawnNode(w: World, id: string, x: number, z: number, o: { temp?: number; scale?: number; slot?: number } = {}): NodeEnt | null {
  const def = getNode(id), st = gs(w), temp = o.temp !== undefined; if (!def || !Number.isFinite(x + z) || w.isVoid(x, z) || (temp && st.temps >= MAX_TEMP)) return null;
  const slot = temp ? -1 : o.slot ?? st.auto++, fish = def.kind === 'fish' && w.terrain.water !== null; if (slot >= 0) { const old = st.nodes.get(slot); if (old) { st.gone.delete(old); w.remove(old); } }
  const scale = o.scale ?? 1, e = w.add<NodeEnt>({ kind: 'node', def, x, y: fish ? w.terrain.water! : temp ? w.ground(x, z, w.terrain.height(x, z) + 0.5) : w.terrain.height(x, z), z, rot: w.rng.next() * 6.28, radius: def.radius * scale, height: def.height * scale, hp: def.hp, scale, respawnAt: 0, slot, temp: temp || undefined });
  if (temp) { e.expire = w.time + Math.max(1, o.temp!); st.temps++; } else { st.nodes.set(slot, e); const left = st.pending.get(slot); if (left !== undefined) { st.pending.delete(slot); deplete(w, e, left); } }
  return e;
}
/** 让范围内已采尽的资源点恢复，近者优先；kinds 限定种类 */
function regrowNodes(w: World, x: number, z: number, r: number, n: number, kinds?: string[]): number {
  const l = [...gs(w).gone].filter(e => e.def.kind !== 'lock' && (!kinds || kinds.includes(e.def.kind)) && e.respawnAt < 1e8 && Math.hypot(e.x - x, e.z - z) <= r && !blocked(w, e)).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)).slice(0, Math.max(0, Math.floor(n)));
  for (const e of l) { regrow(w, e); w.fx({ f: 'magic', s: 'plant', x: e.x, y: e.y + 0.5, z: e.z }); } return l.length;
}
Object.assign(svc, { spawnNode, regrowNodes });
/** 最近一处采得到 item 的资源点：路程与等它长好的时间，取更费时的那样来比 */
function seek(w: World, p: PlayerEnt, item: string): { def: string; x: number; z: number; wait?: number } | undefined {
  const ids = new Set(w.tier ? [] : nodesOf(w.def, item)); if (!ids.size) return; let b: NodeEnt | undefined, c = Infinity, left = 0;
  for (const e of gs(w).nodes.values()) if (!e.dead && ids.has(e.def.id)) { const wait = e.hp > 0 ? 0 : Math.max(1, e.respawnAt - w.time), v = Math.max(Math.hypot(e.x - p.x, e.z - p.z) / 5, wait); if (v < c) { c = v; b = e; left = wait; } }
  return b && { def: b.def.id, x: Math.round(b.x * 10) / 10, z: Math.round(b.z * 10) / 10, ...(left ? { wait: Math.ceil(left) } : {}) };
}
onWorldHit('node', strike);
onInteract('node', (w, p, e: NodeEnt) => {
  if (!alive(p) || e.hp <= 0) return; const k = e.def.kind;
  const t = pickTool(e.def, p.save.kit); if (t) { swing(w, p, t, { x: e.x, y: e.y, z: e.z, rot: Math.atan2(e.x - p.x, e.z - p.z), pitch: 0, target: e.id }); return; }   // 有趁手的工具就用工具（荆棘、巨石一类机关也劈得开，只是慢）
  if (k === 'lock') { if (every(p, 'hint', 1)) svc.toast(p, `${e.def.name}：似乎在等待「${e.def.need.map(n => NEED_NAME[n] ?? n).join('」或「')}」`, 'info'); return; }
  const easy = soft(e.def); if (!every(p, 'pick', easy ? 0.35 : 0.5)) return; const need = toolsFor(e.def), first = need[0] && toolItem(need[0], 1);
  if (!easy && (k === 'herb' || k === 'bush')) return svc.toast(p, `徒手采不动「${e.def.name}」${first ? `，要用${first.name}一类的工具` : ''}`, 'bad'); if (!first) return svc.toast(p, '徒手无法采集', 'bad');
  if (!easy && every(p, 'bare', 30)) svc.toast(p, `徒手也行，就是慢：做一把${first.name}会快得多`, 'info');
  const fx: WorldFx = { [TOOL_INFO[need[0]].fx]: easy ? e.def.hp * 2 + 1 : 1 };
  p.rot = Math.atan2(e.x - p.x, e.z - p.z); p.anim = easy ? 'work' : 'attack'; p.animLock = 0.35; const ctx = svc.makeCtx(p, 'rock', { key: 'basic', skillId: 'hand' }); ctx.procs = []; strike(w, p, e, fx, ctx);
});

interface Saved { h: number; /** 资源地、野外的布置指纹；老存档没有 */ g?: number; o?: number; gone: [number, number][]; open: number[]; off?: number[] }
const stamp = (w: World) => hashStr(w.seed + ':' + w.def.nodes.map(n => n.id + n.n).join());
export const gatherSystem: System = {
  id: 'gather',
  init(w) { const st = gs(w), l = layout(w); for (const s of [...l, ...wilds(w, l)]) { const e = w.add<NodeEnt>({ kind: 'node', def: s.def, x: s.x, y: s.y, z: s.z, rot: s.rot, radius: s.def.radius * s.scale, height: s.def.height * s.scale, hp: s.def.hp, scale: s.scale, respawnAt: 0, slot: s.slot, quick: s.quick }); st.nodes.set(s.slot, e); } },
  register(g) { g.on('seek', (p, c, w) => { if (every(p, 'seek', 0.4)) g.send(p, { m: 'seek', item: c.item, ...seek(w, p, c.item) }); }); },
  tick(w) {
    const st = gs(w); if (st.graft.size) graft(w); if (w.game.tickN % 20 !== 7) return; st.temps = 0;
    for (const e of w.ents.values()) if (e.kind === 'node' && e.temp && !e.dead) st.temps++;
    for (const e of st.gone) { if (e.dead) { st.gone.delete(e); continue; } if (w.time < e.respawnAt) continue; if (blocked(w, e) || (late(e.slot) && yard(w, e))) e.respawnAt = w.time + 20; else regrow(w, e); }
  },
  catchUp(w, sec) { for (const e of gs(w).gone) if (e.respawnAt < 1e8) e.respawnAt -= sec; },
  save(w): Saved { const st = gs(w); return { h: stamp(w), g: st.graft.has('g') ? undefined : groveStamp(w), o: st.graft.has('o') ? undefined : outerStamp(w), gone: [...st.gone].filter(e => !e.dead && !e.temp).map(e => [e.slot, Math.round(Math.min(1e9, Math.max(0, e.respawnAt - w.time)))]), open: [...st.opened], ...(st.off.size ? { off: [...st.off] } : {}) }; },
  /** 内容改动导致布置变化时，丢弃相应一段的旧记录（机关槽位由世界系统给定，仍然有效） */
  load(w, s: Saved) {
    const st = gs(w), same = s.h === stamp(w), ok = { g: s.g === groveStamp(w), o: s.o === outerStamp(w) }; for (const i of s.open) st.opened.add(i); for (const k of ['g', 'o'] as const) if (!ok[k]) st.graft.add(k);
    for (const i of s.off ?? []) { const k = late(i), e = st.nodes.get(i); if (e && k && ok[k]) forgo(w, e); }
    for (const [slot, left] of s.gone) { const k = late(slot); if (k ? !ok[k] : slot < GROVE_SLOT && !same) continue; const e = st.nodes.get(slot); if (e) deplete(w, e, left); else if (!st.off.has(slot)) st.pending.set(slot, left); }
  },
};
