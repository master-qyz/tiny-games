/** 星门与祭坛：界面、往来、落点 */
import type { AltarData } from '../../../shared/protocol';
import type { BuildFunc, WorldId } from '../../../shared/types';
import type { BldEnt, PlayerEnt } from '../../ents';
import type { Game } from '../../game';
import type { World } from '../../world';
import { WORLDS } from '../../../shared/data';
import { pushOut } from '../../../shared/physics';
import { onInteract } from '../../registry';
import { gameOf, svc } from '../../services';
import { alive } from '../progress/priv';
import { place } from '../progress/move';
import { attune, gateData, lineup, mainWorld, offer } from './unlock';

export const GATE_R = 6;
/** r 米内（按建筑边缘计）最近的指定功能建筑 */
export function nearFunc(w: World, p: PlayerEnt, t: BuildFunc['t'], r = GATE_R): BldEnt | undefined {
  let b: BldEnt | undefined, bd = 1e9; w.each(p.x, p.z, r + 4, (e, d) => { if (e.kind === 'bld' && e.def.func.t === t && d < bd && d <= r + e.radius && Math.abs(e.y - p.y) < 9) { b = e; bd = d; } }); return b;
}
/** 可落脚：不在虚空/深水/陡坡，也不卡在构件里 */
export function footing(w: World, x: number, z: number): { x: number; z: number; y: number } | null {
  const t = w.terrain; if (Math.abs(x) > t.half - 3 || Math.abs(z) > t.half - 3 || w.isVoid(x, z) || t.slope(x, z) > 0.9 || t.biome(x, z) === 'lava') return null; const y = w.ground(x, z, t.height(x, z) + 1.2);
  if (t.water !== null && y < t.water - 1 || pushOut(w.cols, x, z, y, 0.45, 1.7).hit) return null; return { x, z, y };
}
/** 以 (x,z) 为心、朝 face 方向 r 米处开始找落脚点；i 用来错开多人 */
export function landing(w: World, x: number, z: number, face: number, r: number, i = 0): { x: number; z: number; y: number } {
  const spread = [0, 0.5, -0.5, 1, -1, 0.25, -0.25, 0.75, -0.75, 1.25][i % 10];
  for (let k = 0; k < 40; k++) { const a = face + spread + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.35, d = r + Math.floor(k / 9) * 1.1, f = footing(w, x + Math.sin(a) * d, z + Math.cos(a) * d); if (f) return f; }
  return { x, z, y: w.ground(x, z, w.terrain.height(x, z) + 1.2) };
}
/** 天然星门旁的落点 */
export function atGate(w: World, i = 0) {
  const s = w.terrain.pois.find(q => q.kind === 'spawn'), g = w.terrain.pois.find(q => q.kind === 'gate') ?? s; if (!g) return { x: 0, z: 0, y: w.ground(0, 0) };
  return landing(w, g.x, g.z, s && s !== g ? Math.atan2(s.x - g.x, s.z - g.z) : 0, 3.6, i);
}
const indexIn = (w: World) => w.players.size;
/** 送往主世界。未解锁或身在秘境则拒绝；缺省落在天然星门旁 */
export function travel(p: PlayerEnt, key: string, x?: number, z?: number) {
  const g = gameOf(p), d = mainWorld(key), bad = (t: string) => svc.toast(p, t, 'bad'); if (p.realm) return bad('秘境之中，唯有撤离点能带你离开');
  if (!d) return bad('星门的刻度上没有这个世界'); if (!g.save.worlds.includes(d.id as WorldId)) return bad(`「${d.name}」尚未解锁`);
  const from = g.worldOf(p), w = g.world(d.id), at = Number.isFinite(x) && Number.isFinite(z) ? { x: x!, z: z!, y: w.ground(x!, z!) } : atGate(w, indexIn(w));
  from.fx({ f: 'magic', s: 'portal', x: p.x, y: p.y + 1, z: p.z, el: 'light' }); if (from === w) place(w, p, at.x, at.z, at.y); else g.enter(p, w, at.x, at.z, at.y);
  w.fx({ f: 'magic', s: 'portal', x: p.x, y: p.y + 1, z: p.z, el: 'light' });
}
export function altarData(p: PlayerEnt, natural: boolean): AltarData {
  const g = gameOf(p), el = lineup(p); return { world: natural, elements: el, worlds: WORLDS.flatMap(({ id }) => { const d = mainWorld(id)!; return d.unlock.flat().flatMap(c => c.t === 'resonance' ? [{ id: d.id as WorldId, name: d.name, text: c.text, element: c.element, have: el[c.element] ?? 0, count: c.count, unlocked: g.save.worlds.includes(d.id as WorldId) }] : []); }) };
}
const openGate = (p: PlayerEnt, e: BldEnt) => gameOf(p).send(p, { m: 'open', ui: 'gate', id: e.id, data: gateData(p, !!e.data.world) });
const openAltar = (p: PlayerEnt, e: BldEnt) => gameOf(p).send(p, { m: 'open', ui: 'altar', id: e.id, data: altarData(p, !!e.data.world) });
onInteract('bld:gate', (_w, p, e: BldEnt) => { if (alive(p)) openGate(p, e); });
onInteract('bld:altar', (_w, p, e: BldEnt) => { if (alive(p)) openAltar(p, e); });

export function registerTravel(g: Game) {
  const far = (p: PlayerEnt, n: string) => svc.toast(p, `需要靠近${n}`, 'bad');
  g.on('travel', (p, c, w) => {
    if (!alive(p)) return; if (p.realm) return travel(p, c.world); if (!nearFunc(w, p, 'gate')) return far(p, '星门'); if (w.key === c.world) return svc.toast(p, '你已身在此界', 'info');
    if (w.time - p.lastHurt < 3) return svc.toast(p, '受击时灵息不稳，无法穿行星门', 'bad'); travel(p, c.world);
  });
  g.on('offer', (p, c, w) => { if (!alive(p) || p.realm) return; const e = nearFunc(w, p, 'gate'); if (!e) return far(p, '星门'); if (offer(p, c.world)) { w.fx({ f: 'magic', s: 'upgrade', x: e.x, y: e.y + 1.5, z: e.z, el: 'light' }); openGate(p, e); } });
  g.on('attune', (p, c, w) => { if (!alive(p) || p.realm) return; const e = nearFunc(w, p, 'altar'); if (!e) return far(p, '共鸣祭坛'); if (attune(p, c.world)) { w.fx({ f: 'magic', s: 'unlock', x: e.x, y: e.y + 1.5, z: e.z, el: 'wind', n: 3 }); openAltar(p, e); } });
}
Object.assign(svc, { travel });
