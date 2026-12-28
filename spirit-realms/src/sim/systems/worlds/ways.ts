/**
 * 传送石：各界浮岛上几块（terrain.pois 的 way），走近自动点亮，全房间共享、随世界存档；脱战时从舆图点一块亮着的，站定引导片刻就到。
 * 实体借撤离点的样子：kind 'extract'、def 'way'，data.state 亮着是 open、未亮是 locked。
 */
import type { MiscEnt, PlayerEnt } from '../../ents';
import type { Game } from '../../game';
import type { World } from '../../world';
import { gameOf, svc } from '../../services';
import { alive, bump, every } from '../progress/priv';
import { place, support } from '../progress/move';
import { footing, landing } from './travel';

/** 走到这么近就点亮 / 引导几秒 / 引导时可挪动几步 / 停手多久算脱战 */
export const WAY = { near: 5, sec: 2, hold: 0.8, rest: 5 };
interface WayState { ents: Map<string, MiscEnt>; lit: Set<string>; /** 已给老房子老田让过地方 */ set?: true }
const st = (w: World): WayState => (w.state.ways ??= { ents: new Map(), lit: new Set() });
const nameOf = (e: MiscEnt) => String(e.data.name);
const tell = (w: World) => { for (const p of w.players.values()) w.game.dirty(p, 'ways'); };

export function raiseWays(w: World) {
  for (const p of w.terrain.pois) if (p.kind === 'way' && p.id) st(w).ents.set(p.id, w.add<MiscEnt>({ kind: 'extract', def: 'way', x: p.x, y: w.ground(p.x, p.z, w.terrain.height(p.x, p.z) + 1), z: p.z, rot: 0, radius: 1, height: 3, r: p.r, data: { id: p.id, name: String(p.data?.name ?? '传送石'), state: 'locked', note: '' } }));
  light(w, 'way0');   // 出生广场那块生来就亮
}
function light(w: World, id: string): MiscEnt | undefined { const s = st(w), e = s.ents.get(id); if (!e || s.lit.has(id)) return; s.lit.add(id); e.data.state = 'open'; w.touch(e); return e; }
export const saveWays = (w: World) => [...st(w).lit];
export function loadWays(w: World, l: unknown) { if (Array.isArray(l)) for (const k of l) if (typeof k === 'string') light(w, k); }

/** 旧图里的两块立在出生广场与营地边上，老存档可能早在那儿盖了房、开了田：石头让开，屋舍不动 */
function yieldTo(w: World) {
  const busy = (x: number, z: number) => { let hit = false; w.eachStatic(x, z, 6, (e, d) => { if (e.kind === 'bld' ? d < e.radius + 1.6 : e.kind === 'plot' ? d < 1.6 : e.kind === 'node' || e.kind === 'npc' ? d < e.radius + 1.2 : false) hit = true; }); return hit; };
  for (const e of st(w).ents.values()) if (busy(e.x, e.z)) for (let k = 6; k < 220; k++) { const a = k * 2.4, r = Math.sqrt(k) * 1.6, f = footing(w, e.x + Math.sin(a) * r, e.z + Math.cos(a) * r); if (!f || w.terrain.slope(f.x, f.z) > 0.35 || busy(f.x, f.z)) continue; Object.assign(e, f); w.reindex(e); w.touch(e); break; }
}
/** 走近点亮；推进引导 */
export function tickWays(w: World, dt: number) {
  const s = st(w); if (!s.set) { s.set = true; yieldTo(w); } if (w.game.tickN % 10 === 3 && s.lit.size < s.ents.size) for (const e of s.ents.values()) if (!s.lit.has(e.data.id)) for (const p of w.players.values()) if (alive(p) && Math.hypot(p.x - e.x, p.z - e.z) < WAY.near && Math.abs(p.y - e.y) < 6) {
    light(w, e.data.id); tell(w); bump(p, 'ways'); w.fx({ f: 'magic', s: 'unlock', x: e.x, y: e.y + 1, z: e.z, el: 'light', n: 3 }); w.fx({ f: 'sfx', s: 'extract_start', x: e.x, y: e.y, z: e.z });
    for (const o of w.players.values()) svc.toast(o, `${o === p ? '' : p.name}点亮了传送石「${nameOf(e)}」，打开地图就能传送过去`, 'epic'); break;
  }
  for (const p of w.players.values()) if (p.way) {
    const q = p.way, e = s.ents.get(q.id), stop = (t?: string) => { p.way = undefined; if (p.anim === 'work') p.anim = 'idle'; if (t) svc.toast(p, t, 'bad'); };
    if (!e || !alive(p)) { stop(); continue; } if (Math.max(p.lastHurt, p.lastCombat) > q.at) { stop('传送被打断了'); continue; } if (Math.hypot(p.x - q.x, p.z - q.z) > WAY.hold || p.y > support(w, p.x, p.z, p.y) + 1) { stop('走动了一下，传送中断'); continue; }
    if (p.animLock <= 0) p.anim = 'work'; if ((q.left -= dt) > 0) continue; stop(); const a = Math.atan2(p.x - e.x, p.z - e.z), at = landing(w, e.x, e.z, a, 2.6, p.id);
    w.fx({ f: 'magic', s: 'portal', x: p.x, y: p.y + 1, z: p.z, el: 'light' }); place(w, p, at.x, at.z, at.y); svc.refreshCompanions(p); w.fx({ f: 'magic', s: 'portal', x: p.x, y: p.y + 1, z: p.z, el: 'light' });
  }
}
/** 开始传往某块传送石 */
export function setOff(w: World, p: PlayerEnt, id: string) {
  const s = st(w), bad = (t: string) => svc.toast(p, t, 'bad'); if (!alive(p) || p.way?.id === id || !every(p, 'way', 0.3)) return; if (p.realm || w.tier) return bad('秘境之中，唯有撤离点能带你离开');
  const e = s.ents.get(id); if (!e || !s.lit.has(id)) return bad('这块传送石还没点亮，先走到它跟前'); if (w.time - Math.max(p.lastCombat, p.lastHurt) < WAY.rest) return bad('战斗中无法传送');
  if (Math.hypot(p.x - e.x, p.z - e.z) < 6) return svc.toast(p, `你就在「${nameOf(e)}」`, 'info'); if (w.isVoid(p.x, p.z) && w.ground(p.x, p.z, p.y) <= w.terrain.void! || p.y > support(w, p.x, p.z, p.y) + 0.6) return bad('先站稳了再传送');
  p.way = { id, name: nameOf(e), left: WAY.sec, total: WAY.sec, x: p.x, z: p.z, at: w.time }; w.fx({ f: 'magic', s: 'extract', x: p.x, y: p.y, z: p.z, el: 'light', n: WAY.sec }); w.fx({ f: 'sfx', s: 'extract_start', x: p.x, y: p.y, z: p.z });
}
/** 对着传送石按交互：打开地图挑去处 */
export const askWay = (w: World, p: PlayerEnt, e: MiscEnt) => { if (alive(p) && st(w).lit.has(e.data.id)) gameOf(p).send(p, { m: 'open', ui: 'map', id: e.id, data: { way: e.data.id } }); };

export function registerWays(g: Game) {
  g.sections.ways = p => { for (const w of g.worlds.values()) if (w.players.has(p.id)) return { world: w.key, lit: [...st(w).lit] }; return { world: '', lit: [] }; };
  g.bus.on('enterWorld', ({ p }) => { p.way = undefined; g.dirty(p, 'ways'); }); g.on('way', (p, c, w) => setOff(w, p, c.id));
  g.bus.on('cast', ({ p }) => { if (p.way) p.way.at = -1; });   // 出手就断
}
