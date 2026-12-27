// 竿就是一把电吉他：竿尾是小琴身（拾音器、旋钮、插孔），竿柄是带品丝的琴颈，前握处是琴头弦钮，再往前才是碳素竿梢。
// 弯曲按悬臂梁解：竿尖受弦拉力，抗弯刚度向竿尖递减，从竿尖往手把打靶积分，得到真正的弹性曲线。
import * as THREE from 'three';
import type { RGB } from '../../core/types';
import { hash } from '../../core/rng';
import { GM, K, Mesher, circ, curve, hex, mixc, mulc, paint, rect, xf, type Paint, type V3 } from './geo';
import { C, GL, MT, PL, PT, RB } from './kit';
import { cell } from './art';

/** 后手、轮座、前手离竿尾的距离 */
export const ROD = { rear: 0.37, reel: 0.6, front: 0.79 } as const;
type Shape = 'offset' | 'tele' | 'vee' | 'bolt' | 'star' | 'moon' | 'hollow' | 'rex' | 'fluke' | 'brick' | 'lap';
export interface RodStyle { L: number; r: (s: number) => number; shape: Shape; body: RGB; edge: RGB; guard: RGB; neck: RGB; inlay: RGB; blank: RGB; tip: RGB; metal: RGB; rough: number; sticker: string; glow?: RGB; bendy?: number; flake?: number; grad?: RGB }
const st = (shape: Shape, body: string, edge: string, guard: string, o: Partial<Omit<RodStyle, 'glow'>> & { neckHex?: string; blankHex?: string; tipHex?: string; glow?: string; gradHex?: string; b?: number } = {}): RodStyle => {
  const L = o.L ?? 3.4, a = 0.0175, b = o.b ?? 0.0042; return { L, r: (s) => (s < 1.02 ? 0.02 : b + (a - b) * Math.pow(Math.max(0, 1 - (s - 1.02) / (L - 1.02)), 1.1)), shape, body: hex(body), edge: hex(edge), guard: hex(guard), neck: hex(o.neckHex ?? '#E9B778', 0.85), inlay: o.inlay ?? C.foam, blank: hex(o.blankHex ?? body), tip: hex(o.tipHex ?? edge), metal: o.metal ?? C.chrome, rough: o.rough ?? 0.12, sticker: o.sticker ?? 'bolt', glow: o.glow ? hex(o.glow, 1) : undefined, bendy: o.bendy, flake: o.flake, grad: o.gradHex ? hex(o.gradHex) : undefined };
};
const GOLD: RGB = [0.8, 0.52, 0.16], STEEL: RGB = [0.6, 0.63, 0.68];
export const RODS: Record<string, RodStyle> = {
  bamboo: st('tele', '#E8B25A', '#FFF1D6', '#FF4D5E', { blankHex: '#FFB930', tipHex: '#FF4D5E', sticker: 'pine' }),
  oldwood: st('offset', '#C8641E', '#3A1C12', '#F2E2C0', { gradHex: '#F0B040', neckHex: '#A8713C', blankHex: '#8A3E1C', tipHex: '#F2E2C0', rough: 0.4, metal: [0.5, 0.42, 0.3], sticker: 'aid' }),
  iron: st('hollow', '#9FB0C2', '#12264A', '#FFC933', { metal: STEEL, blankHex: '#5E7086', tipHex: '#FFC933', bendy: 0.85, rough: 0.2, flake: 0.8, sticker: 'vinyl' }),
  ebony: st('hollow', '#FF6FB5', '#FFF1D6', '#FF3DA5', { metal: GOLD, neckHex: '#3A2030', blankHex: '#FF6FB5', tipHex: '#FFD84A', sticker: 'heart' }),
  coral: st('vee', '#FF4A1F', '#FFC21F', '#FFF1D6', { gradHex: '#FFB01F', neckHex: '#3A1C12', blankHex: '#FF4A1F', tipHex: '#FFC21F', sticker: 'bolt' }),
  bone: st('rex', '#F4F0E4', '#12264A', '#12D6C8', { neckHex: '#2A2238', blankHex: '#F4F0E4', tipHex: '#12D6C8', inlay: C.aqua, sticker: 'cat' }),
  thunder: st('bolt', '#D4FF3A', '#12264A', '#12264A', { neckHex: '#1B2550', blankHex: '#12264A', tipHex: '#D4FF3A', glow: '#D4FF3A', inlay: C.volt, sticker: 'bolt' }),
  moon: st('moon', '#CFC4FF', '#7C5CFF', '#F5FBFF', { neckHex: '#2A2150', blankHex: '#8C78FF', tipHex: '#F5FBFF', glow: '#C9B8FF', L: 3.55, flake: 0.6, sticker: 'star' }),
  ice: st('brick', '#7FE9FF', '#F5FBFF', '#1C9BFF', { neckHex: '#0E2A48', blankHex: '#57D8FF', tipHex: '#F5FBFF', glow: '#3FE0FF', rough: 0.05, sticker: 'wave' }),
  guqin: st('lap', '#12B8AE', '#FFC933', '#0E2240', { metal: GOLD, neckHex: '#0E2240', blankHex: '#12B8AE', tipHex: '#FFC933', L: 3.5, sticker: 'tape' }),
  jade: st('offset', '#6FE8B0', '#F5FBFF', '#F5FBFF', { blankHex: '#3CCB90', tipHex: '#F5FBFF', sticker: 'lemon' }),
  atlas: st('fluke', '#12264A', '#3FE0FF', '#1C9BFF', { neckHex: '#0A1830', blankHex: '#12306A', tipHex: '#3FE0FF', glow: '#3FC8FF', L: 3.7, sticker: 'wave' }),
  star: st('star', '#6B49FF', '#FF3DA5', '#FFC933', { neckHex: '#1C1440', blankHex: '#6B49FF', tipHex: '#FF3DA5', glow: '#FF8AD0', L: 3.6, flake: 1, sticker: 'star' }),
};
export interface ReelStyle { body: RGB; rim: RGB; spokes: number; r: number; knob: RGB; glow?: RGB; metal?: boolean }
const rl = (body: string, rim: string, knob: string, spokes: number, r = 0.095, o: { glow?: string; metal?: boolean } = {}): ReelStyle => ({ body: hex(body), rim: hex(rim), knob: hex(knob), spokes, r, glow: o.glow ? hex(o.glow, 1) : undefined, metal: o.metal });
export const REELS: Record<string, ReelStyle> = {
  bamboo: rl('#FFB930', '#FFF1D6', '#FF4D5E', 6), wood: rl('#12264A', '#FF4D5E', '#FFC933', 5), bronze: rl('#C8743A', '#FFC98A', '#12D6C8', 6, 0.095, { metal: true }), iron: rl('#8FA0B4', '#C8D4E0', '#FF7A1F', 5, 0.095, { metal: true }), gear: rl('#5E7086', '#FFC933', '#FF4D5E', 9, 0.1, { metal: true }),
  bone: rl('#F4F0E4', '#12D6C8', '#FF3DA5', 4), ebony: rl('#1B1428', '#FF3DA5', '#FFC933', 5), jade: rl('#3CCB90', '#F5FBFF', '#FFC933', 6), ice: rl('#57D8FF', '#F5FBFF', '#1C9BFF', 6, 0.095, { glow: '#3FE0FF' }), thunder: rl('#12264A', '#D4FF3A', '#D4FF3A', 3, 0.095, { glow: '#D4FF3A' }), moon: rl('#8C78FF', '#E6DEFF', '#F5FBFF', 4, 0.098, { glow: '#C9B8FF' }), atlas: rl('#12306A', '#3FE0FF', '#FFC933', 8, 0.102, { glow: '#3FC8FF' }), star: rl('#6B49FF', '#FF3DA5', '#FFC933', 5, 0.098, { glow: '#FF8AD0' }),
};
const KEYS: [RegExp, string][] = [[/qin|string|harp/, 'guqin'], [/thunder|bolt|volt|storm|shock/, 'thunder'], [/ice|frost|snow|cold|glass/, 'ice'], [/coral|reef|spice|sauce/, 'coral'], [/bone|whale|ivory|rib/, 'bone'], [/iron|steel|metal|bell/, 'iron'], [/gear|clock|cog/, 'gear'], [/copper|bronze|brass/, 'bronze'], [/moon|lunar/, 'moon'], [/star|cosmic/, 'star'], [/atlas|abyss|deep/, 'atlas'], [/jade|mint/, 'jade'], [/bamboo|camp/, 'bamboo'], [/wood/, 'oldwood'], [/ebony|piggy/, 'ebony']];
/** 未知 id 先按字面关键字归类，再按散列选一种，保证同一件装备永远长一个样 */
export function resolve<T>(id: string, t: Record<string, T>, alias: Record<string, string> = {}): T { const a = alias[id]; if (a && t[a]) return t[a]; if (t[id]) return t[id]; const l = id.toLowerCase(); for (const [r, k] of KEYS) if (r.test(l)) { const q = t[k] ? k : alias[k]; if (q && t[q]) return t[q]; } const ks = Object.keys(t); return t[ks[hash(id) % ks.length]]; }
const ROD_LOOK: Record<string, string> = { qin: 'guqin', gear: 'iron', bronze: 'ebony', wood: 'oldwood' }, REEL_LOOK: Record<string, string> = { copper: 'bronze', oldwood: 'wood', coral: 'bone', guqin: 'bronze', qin: 'bronze' };
/** 弦的本色（UI 五区色在搏鱼时盖过它），r 为基准半宽 */
export const LINES: Record<string, { c: RGB; r: number; glow?: RGB }> = {
  silk: { c: hex('#F5FBFF', 0.95), r: 0.0042 }, cotton: { c: hex('#FFE3B0', 0.95), r: 0.0046 }, hemp: { c: hex('#FFB930', 0.95), r: 0.005 }, copper: { c: hex('#FF8A4A', 0.95), r: 0.0042 }, dragon: { c: hex('#3CF0A0', 0.95), r: 0.0052, glow: [0.05, 0.5, 0.28] }, fire: { c: hex('#FF7A1F', 0.95), r: 0.0048, glow: [0.8, 0.2, 0.02] }, ice: { c: hex('#8CF0FF', 0.95), r: 0.0042, glow: [0.08, 0.42, 0.6] }, moon: { c: hex('#D8CCFF', 0.95), r: 0.0042, glow: [0.3, 0.22, 0.75] }, thunder: { c: hex('#D4FF3A', 0.95), r: 0.0046, glow: [0.4, 0.55, 0.05] }, star: { c: hex('#FF9AD8', 0.95), r: 0.0046, glow: [0.7, 0.12, 0.45] },
};
const LK: [RegExp, string][] = [[/ice|frost|cold/, 'ice'], [/thunder|volt|bolt/, 'thunder'], [/fire|lava|ember/, 'fire'], [/star|atlas/, 'star'], [/moon/, 'moon'], [/copper|brass|wire|iron|steel/, 'copper'], [/dragon|kelp|jade/, 'dragon'], [/hemp|rope/, 'hemp'], [/cotton|old/, 'cotton']];
export const lineLook = (id: string) => { if (LINES[id]) return LINES[id]; for (const [r, k] of LK) if (r.test(id.toLowerCase())) return LINES[k]; return LINES.silk; };

/** 琴身轮廓：[离竿尾, 横向] 控制点，逆时针；sharp 的不过样条 */
const OUT: Record<Shape, { p: [number, number][]; sharp?: boolean }> = {
  tele: { p: [[-0.03, 0], [-0.02, 0.085], [0.05, 0.118], [0.12, 0.088], [0.18, 0.09], [0.24, 0.095], [0.262, 0.06], [0.215, 0.03], [0.225, 0], [0.24, -0.04], [0.225, -0.085], [0.17, -0.085], [0.11, -0.08], [0.05, -0.115], [-0.015, -0.085]] },
  offset: { p: [[-0.045, 0.02], [-0.035, 0.09], [0.03, 0.122], [0.1, 0.092], [0.16, 0.09], [0.22, 0.112], [0.272, 0.095], [0.25, 0.055], [0.21, 0.03], [0.22, 0], [0.245, -0.035], [0.3, -0.075], [0.275, -0.105], [0.21, -0.098], [0.15, -0.076], [0.09, -0.09], [0.03, -0.12], [-0.02, -0.085]] },
  hollow: { p: [[-0.05, 0], [-0.03, 0.095], [0.045, 0.138], [0.115, 0.1], [0.165, 0.098], [0.225, 0.105], [0.262, 0.07], [0.235, 0.03], [0.235, -0.03], [0.262, -0.07], [0.225, -0.105], [0.165, -0.098], [0.115, -0.1], [0.045, -0.138], [-0.03, -0.095]] },
  vee: { p: [[-0.085, 0.15], [0.0, 0.142], [0.2, 0.05], [0.27, 0.032], [0.27, -0.032], [0.2, -0.05], [0.0, -0.142], [-0.085, -0.15], [-0.07, -0.105], [0.04, -0.026], [0.055, 0], [0.04, 0.026], [-0.07, 0.105]], sharp: true },
  rex: { p: [[-0.07, 0.155], [0.02, 0.135], [0.07, 0.07], [0.15, 0.068], [0.27, 0.1], [0.3, 0.07], [0.24, 0.03], [0.24, -0.03], [0.2, -0.066], [0.1, -0.082], [0.02, -0.15], [-0.03, -0.135], [-0.055, -0.03], [-0.035, 0.03]], sharp: true },
  bolt: { p: [[-0.1, 0.04], [-0.01, 0.15], [0.05, 0.075], [0.09, 0.115], [0.27, 0.03], [0.27, -0.03], [0.16, -0.1], [0.12, -0.05], [0.055, -0.14], [0.01, -0.04], [-0.02, -0.07]], sharp: true },
  star: { p: Array.from({ length: 10 }, (_, i): [number, number] => { const a = (i / 10) * 6.2832, r = i % 2 ? 0.082 : 0.172; return [0.1 + Math.cos(a) * r, Math.sin(a) * r]; }), sharp: true },
  moon: { p: [[-0.07, 0.1], [-0.01, 0.135], [0.07, 0.145], [0.15, 0.12], [0.215, 0.065], [0.25, 0.03], [0.25, -0.03], [0.215, -0.065], [0.15, -0.12], [0.07, -0.145], [-0.01, -0.135], [-0.07, -0.1], [-0.01, -0.082], [0.035, -0.045], [0.05, 0], [0.035, 0.045], [-0.01, 0.082]] },
  brick: { p: [[-0.03, 0.062], [-0.018, 0.074], [0.2, 0.074], [0.24, 0.05], [0.24, -0.05], [0.2, -0.074], [-0.018, -0.074], [-0.03, -0.062]], sharp: true },
  fluke: { p: [[-0.11, 0.165], [-0.03, 0.15], [0.05, 0.085], [0.13, 0.05], [0.25, 0.036], [0.25, -0.036], [0.13, -0.05], [0.05, -0.085], [-0.03, -0.15], [-0.11, -0.165], [-0.06, -0.075], [-0.015, -0.012], [-0.015, 0.012], [-0.06, 0.075]] },
  lap: { p: [[-0.05, 0.05], [0.0, 0.078], [0.1, 0.066], [0.2, 0.074], [0.3, 0.05], [0.32, 0.03], [0.32, -0.03], [0.3, -0.05], [0.2, -0.074], [0.1, -0.066], [0.0, -0.078], [-0.05, -0.05]] },
};
/** 竿身几何：沿 -z 伸出，正面朝 +y，轮与弦在 -y 一侧 */
function rodMesh(id: string, o: RodStyle, line: RGB, det: number): { m: Mesher; guides: number[]; jack: V3 } {
  const m = new Mesher('axe' + id), T = 0.036, Y = 0.006, sh = OUT[o.shape], flat = (y: number, f: () => void) => m.with(xf(0, y, 0, -Math.PI / 2), f), n = (x: number) => Math.max(4, Math.round(x * det));
  const pts: [number, number][] = sh.sharp ? sh.p : curve([...sh.p, sh.p[0]].map(([s, x]): V3 => [x, 0, s]), n(sh.p.length * 3)).slice(0, -1).map((p): [number, number] => [p[2], p[0]]), xy = pts.map(([s, x]): [number, number] => [x, s]);
  // 琴身：漆面 + 一圈圆边；渐变色靠第二层稍小的面叠出 sunburst
  m.use(PT(o.grad ?? o.body, o.rough, o.flake ?? 0)); flat(Y, () => m.slab(xy, T)); m.use(PT(o.edge, 0.15)); const loop = [...pts, pts[0]].map(([s, x]): V3 => [x, Y, -s]), seg = sh.sharp ? loop.flatMap((p, i): V3[] => (i < loop.length - 1 ? [p, mid(p, loop[i + 1])] : [p])) : loop; m.sweep(seg, circ(1, 6), { closed: true, up: [0, 1, 0], scale: () => [0.0085, T * 0.52] });
  if (o.grad) { m.use(PT(o.body, o.rough)); m.sweep(seg.map((p): V3 => [p[0] * 0.93, Y + T * 0.5, (p[2] + 0.1) * 0.93 - 0.1]), rect(0.03, 0.004), { closed: true, up: [0, 1, 0] }); }
  const top = Y + T / 2; m.use(PL(o.guard, 0.25, 0.8)); if (o.shape !== 'lap' && o.shape !== 'brick') flat(top + 0.002, () => m.slab(curve([[0.052, 0.05, 0], [0.062, 0.12, 0], [0.036, 0.2, 0], [0.0, 0.225, 0], [-0.032, 0.2, 0], [-0.03, 0.12, 0], [-0.02, 0.055, 0], [0.02, 0.03, 0], [0.052, 0.05, 0]], n(18)).slice(0, -1).map((p): [number, number] => [p[0], p[1]]), 0.004));
  if (o.shape === 'hollow') { m.use(PL(C.ink, 0.6)); for (const s of [-1, 1]) m.tube(curve([[s * 0.075, top + 0.001, -0.0], [s * 0.088, top + 0.001, -0.04], [s * 0.07, top + 0.001, -0.075], [s * 0.084, top + 0.001, -0.11]], 8), 0.0055, 5); }
  if (o.glow) { m.use(GL(o.glow, 0.42, GM.LEAD)); m.sweep(seg.map((p): V3 => [p[0] * 1.03, Y - T * 0.12, (p[2] + 0.1) * 1.03 - 0.1]), rect(0.004, 0.009), { closed: true, up: [0, 1, 0] }); }
  // 双线圈拾音器、琴桥、旋钮、拨挡、插孔
  for (const [s, w] of [[0.095, 0.074], [0.175, 0.07]] as const) { m.use(PL(C.ink, 0.35, 0.8)); m.with(xf(0, top + 0.007, -s), () => m.rbox(w, 0.015, 0.032, 0.005)); m.use(MT(o.metal, 0.2)); for (let i = 0; i < 6; i++) for (const z of [-0.0075, 0.0075]) m.with(xf((i - 2.5) * 0.0105, top + 0.0145, -s + z), () => m.ball(0.0026, 0.0018, 0.0026, 5, 3)); }
  m.use(MT(o.metal, 0.22)); m.with(xf(0, top + 0.008, -0.04), () => m.rbox(0.08, 0.016, 0.02, 0.005)); m.use(PL(o.edge, 0.3, 1)); for (const [x, s] of [[0.062, 0.03], [0.074, 0.07]] as const) m.with(xf(x, top, -s), () => { m.lathe([[0.0145, 0], [0.013, 0.014], [0.0105, 0.017], [0, 0.0175]], 10); m.use(GL(C.foam, 0.35, GM.HAT)); m.with(xf(0, 0.018, -0.006), () => m.box(0.0028, 0.0018, 0.011)); m.use(PL(o.edge, 0.3, 1)); });
  m.use(MT(o.metal, 0.2)); m.pill([-0.05, top, -0.08], [-0.058, top + 0.028, -0.088], 0.0032, 5, 1); m.use(PL(C.coral, 0.3, 1)); m.with(xf(-0.058, top + 0.03, -0.088), () => m.ball(0.0062, 0.0062, 0.0062, 7, 5));
  const jack: V3 = [0.045, -0.004, 0.055 - (o.shape === 'vee' || o.shape === 'fluke' || o.shape === 'moon' ? 0.075 : 0.02)]; m.use(MT(o.metal, 0.2)); m.pill([jack[0], jack[1], jack[2] - 0.035], jack, 0.0095, 8, 1); m.use(PL(C.coral, 0.35, 0.6)); m.pill([jack[0], jack[1], jack[2] + 0.002], [jack[0], jack[1], jack[2] + 0.034], 0.0125, 8, 2);
  { const c = cell(o.sticker); m.use(paint(K.DECAL, o.grad ?? o.body, 0.25)); m.with(xf(-0.062, top + 0.0012, -0.045, -Math.PI / 2, 0, 0.3), () => m.grid(1, 1, (u, v) => [(u * 2 - 1) * 0.026, (v * 2 - 1) * 0.026, 0], { uv: (u, v) => [c[0] + (c[2] - c[0]) * u, c[1] + (c[3] - c[1]) * v] })); }
  // 琴颈：D 形截面，指板、品丝、圆点；两处握把缠带
  const N0 = 0.2, N1 = 1.02, nw = (s: number) => 0.033 - 0.008 * ((s - N0) / (N1 - N0)); m.use(PT(o.neck, 0.28)); m.sweep([[0, 0.004, -N0], [0, 0.004, -0.6], [0, 0.004, -N1]], [[-1, 0.62], [1, 0.62], [0.94, -0.1], [0.6, -0.78], [0, -1], [-0.6, -0.78], [-0.94, -0.1]], { up: [0, 1, 0], scale: (t) => [nw(N0 + t * (N1 - N0)), 0.0235] });
  m.use(PL(mixc(o.neck, C.ink, 0.8), 0.45, 0.3)); m.sweep([[0, 0.0215, -N0], [0, 0.0215, -0.6], [0, 0.0215, -N1]], rect(2, 0.007), { up: [0, 1, 0], scale: (t) => [nw(N0 + t * (N1 - N0)) * 0.98, 1] }); m.use(MT([0.8, 0.8, 0.76], 0.2)); const fr: number[] = []; for (let s = N1, i = 0; i < 17; i++) { const d = (s - 0.02) * 0.055; s -= d; if (s < N0 + 0.02) break; fr.push(s); m.with(xf(0, 0.0258, -s), () => m.box(nw(s) * 1.92, 0.0036, 0.0036)); }
  const gi = o.glow ?? o.inlay; m.use(o.glow ? GL(gi, 0.45, GM.HAT) : PL(gi, 0.2, 1)); for (const i of [2, 4, 6, 8, 11, 14]) if (fr[i]) { const s = (fr[i] + fr[i - 1]) / 2; for (const x of i === 11 ? [-0.011, 0.011] : [0]) m.with(xf(x, 0.0254, -s), () => m.lathe([[0.0062, 0], [0.0062, 0.0006], [0, 0.0007]], 8)); }
  // 六根发光的弦走在指板上
  m.use(GL(line, 0.16, GM.LEAD)); for (let i = 0; i < 4; i++) { const q = (i - 1.5) / 1.5; m.tube([[q * 0.026, top + 0.018, -0.04], [q * 0.024, 0.031, -N0 - 0.04], [q * 0.019, 0.0295, -N1]], 0.0013, 3, { caps: false }); }
  m.use(paint(K.ROPE, o.edge, 0.75)); for (const [a, b] of [[ROD.rear - 0.075, ROD.rear + 0.075], [ROD.front - 0.065, ROD.front + 0.075]] as const) m.sweep([[0, -0.001, -a], [0, -0.001, -(a + 0.008)], [0, -0.001, -(b - 0.008)], [0, -0.001, -b]], [[-1, 0.2], [1, 0.2], [0.9, -0.5], [0.5, -0.95], [-0.5, -0.95], [-0.9, -0.5]], { up: [0, 1, 0], scale: (t) => [nw((a + b) / 2) * 1.07, 0.0255 * (t < 0.03 || t > 0.97 ? 0.9 : 1)], uvs: [1.3, 0.11] });
  // 琴头：六枚弦钮左右排开，漆色同琴身，竿梢从中穿出
  const H0 = N1 - 0.005; m.use(PT(o.grad ?? o.body, o.rough, o.flake ?? 0)); flat(0.004, () => m.slab([[0.026, H0], [0.05, H0 + 0.04], [0.046, H0 + 0.15], [0.03, H0 + 0.185], [-0.03, H0 + 0.185], [-0.046, H0 + 0.15], [-0.05, H0 + 0.04], [-0.026, H0]], 0.02)); m.use(PT(o.edge, 0.15)); m.with(xf(0, 0.0145, -H0 - 0.004), () => m.box(0.05, 0.01, 0.009)); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const z = -(H0 + 0.05 + i * 0.042); m.use(MT(o.metal, 0.2)); m.tube([[s * 0.036, 0.004, z], [s * 0.066, 0.004, z]], 0.0036, 5); m.with(xf(s * 0.034, 0.012, z), () => m.lathe([[0.008, 0], [0.006, 0.012], [0, 0.013]], 8)); m.use(PL(i % 2 ? o.guard : o.edge, 0.25, 1)); m.with(xf(s * 0.072, 0.004, z), () => m.rbox(0.013, 0.017, 0.022, 0.005)); }
  // 竿梢：渐变碳素 + 每个导环处撞色缠线
  const B0 = N1 + 0.1, ss: number[] = []; for (let i = 0; i <= n(30); i++) ss.push(B0 + ((o.L - B0) * i) / n(30)); m.use(PT(o.blank, 0.1)); m.sweep(ss.map((s): V3 => [0, 0, -s]), circ(1, 8), { up: [0, 1, 0], scale: (t) => o.r(B0 + t * (o.L - B0)), col: (t) => mixc(o.blank, o.tip, Math.max(0, t - 0.45) / 0.55) });
  const guides = [1.36, 1.72, 2.06, 2.38, 2.67, 2.93, 3.16].map((s) => (s * o.L) / 3.35); guides.forEach((s, i) => { const r = o.r(s), g = 0.021 - i * 0.0019; m.use(o.glow && i % 2 === 0 ? GL(o.glow, 0.3, GM.LEAD) : PL(i % 2 ? o.guard : o.edge, 0.35, 0.8)); m.tube([[0, 0, -s + 0.03], [0, 0, -s - 0.03]], r + 0.0022, 8); m.use(MT(o.metal, 0.18)); m.tube(Array.from({ length: 13 }, (_, k): V3 => [Math.cos((k / 12) * 6.2832) * g, -r - g * 1.05 + Math.sin((k / 12) * 6.2832) * g, -s]), 0.0026, 5, { closed: true, up: [0, 0, 1] }); });
  m.use(MT(o.metal, 0.18)); m.tube(Array.from({ length: 11 }, (_, k): V3 => [Math.cos((k / 10) * 6.2832) * 0.008, -0.004 + Math.sin((k / 10) * 6.2832) * 0.008, -o.L]), 0.0022, 5, { closed: true, up: [0, 0, 1] }); m.use(GL(o.glow ?? o.tip, 0.4, GM.LEAD)); m.with(xf(0, 0.006, -o.L), () => m.ball(0.0085, 0.0085, 0.013, 7, 5));
  // 轮脚
  m.use(MT(o.metal, 0.25)); m.with(xf(0, -0.024, -ROD.reel), () => m.rbox(0.024, 0.012, 0.16, 0.004)); void RB; void mulc; m.bakeAO(0.012, 0.05); return { m, guides, jack };
}
const mid = (a: V3, b: V3): V3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
/** 轮：两片撞色辐轮夹着绕线的鼓，右侧摇柄。看着像一对小唱片 */
function reelMesh(id: string, s: ReelStyle, line: RGB): Mesher {
  const w = new Mesher('reel' + id), R = s.r, hw = 0.029, RM: Paint = s.metal ? MT(s.rim, 0.22) : PT(s.rim, 0.12), BD: Paint = s.metal ? MT(s.body, 0.28) : PT(s.body, 0.12), ax = (x: number, f: () => void) => w.with(xf(x, 0, 0, 0, 0, -Math.PI / 2), f);
  for (const x of [-hw, hw]) { w.use(RM); ax(x, () => w.lathe([[R * 0.84, -0.0055], [R, -0.004], [R * 1.02, 0], [R, 0.004], [R * 0.84, 0.0055], [R * 0.84, -0.0055]], 22)); w.use(BD); for (let i = 0; i < s.spokes; i++) w.with(xf(x, 0, 0, (i / s.spokes) * 6.2832), () => w.beam([0, 0, 0], [0, R * 0.88, 0], 0.006, 0.02, { up: [0, 0, 1] })); ax(x, () => w.lathe([[0, -0.007], [R * 0.34, -0.006], [R * 0.34, 0.006], [0, 0.007]], 14)); }
  w.use(paint(K.ROPE, line, 0.6)); ax(0, () => w.lathe([[R * 0.6, -hw + 0.004], [R * 0.68, -hw * 0.4], [R * 0.7, 0], [R * 0.68, hw * 0.4], [R * 0.6, hw - 0.004]], 18)); if (s.glow) { w.use(GL(s.glow, 0.4, GM.LEAD)); for (const x of [-1, 1]) ax(x * (hw + 0.0075), () => w.torus(R * 0.9, 0.0035, 24, 5)); }
  w.use(MT(C.chrome, 0.2)); w.spar([[-hw - 0.014, 0, 0], [hw + 0.034, 0, 0]], 0.0075, 7); w.beam([hw + 0.03, 0.02, 0], [hw + 0.03, -R * 0.82, 0], 0.008, 0.018, { up: [0, 0, 1] }); w.use(PL(s.knob, 0.25, 1)); ax(hw + 0.034, () => 0); w.with(xf(hw + 0.036, -R * 0.78, 0, 0, 0, -Math.PI / 2), () => w.lathe([[0.008, 0], [0.018, 0.012], [0.021, 0.032], [0.016, 0.05], [0, 0.054]], 12)); w.bakeAO(0.012, 0.05); return w;
}
const N = 28, _t = new THREE.Vector3(), _b = new THREE.Vector3(), _f = new THREE.Vector3(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _m = new THREE.Matrix4();
export class RodView {
  mesh: THREE.Mesh; reel: THREE.Mesh; style!: RodStyle; guides: number[] = []; spin = 0; reelR = 0.09; jackP: V3 = [0, 0, 0]; tris = 0; private key = '';
  /** 节点位置与随曲线转动的标架（世界坐标） */
  P = Array.from({ length: N + 1 }, () => new THREE.Vector3()); T = this.P.map(() => new THREE.Vector3()); R = this.P.map(() => new THREE.Vector3()); Up = this.P.map(() => new THREE.Vector3());
  private src!: { s: Float32Array; x: Float32Array; y: Float32Array; n: Float32Array }; private phi = new Float32Array(N + 1);
  constructor(mat: THREE.Material, parent: THREE.Object3D, private det = 1) {
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat); this.reel = new THREE.Mesh(new THREE.BufferGeometry(), mat);
    for (const o of [this.mesh, this.reel]) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.matrixAutoUpdate = false; o.userData.cast = 'near'; parent.add(o); }
    this.mesh.updateMatrixWorld = () => { this.mesh.matrixWorld.identity(); }; this.reel.updateMatrixWorld = () => { this.reel.matrixWorld.copy(this.reel.matrix); }; // 顶点直接写世界坐标
  }
  set(rod: string, reel: string, line: RGB) {
    const key = [rod, reel, ...line].join(); if (key === this.key) return; this.key = key; const o = (this.style = resolve(rod, RODS, ROD_LOOK)), rs = resolve(reel, REELS, REEL_LOOK); this.reelR = rs.r;
    const { m, guides, jack } = rodMesh(rod, o, line, this.det); this.guides = guides; this.jackP = jack; this.mesh.geometry.dispose(); const g = m.build(), p = g.getAttribute('position') as THREE.BufferAttribute, nn = g.getAttribute('normal') as THREE.BufferAttribute, c = p.count; this.src = { s: new Float32Array(c), x: new Float32Array(c), y: new Float32Array(c), n: new Float32Array(c * 3) };
    for (let i = 0; i < c; i++) { this.src.s[i] = -p.getZ(i); this.src.x[i] = p.getX(i); this.src.y[i] = p.getY(i); this.src.n.set([nn.getX(i), nn.getY(i), nn.getZ(i)], i * 3); }
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(c * 3), 3)); for (const k of ['position', 'normal']) (g.getAttribute(k) as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage); this.mesh.geometry = g; const w = reelMesh(reel, rs, line); this.reel.geometry.dispose(); this.reel.geometry = w.build(); this.tris = m.tris + w.tris;
  }
  /** base 竿尾、D 竿向、R 右向；f 拉力方向；F 拉力（无量纲）；wob 竿尖附加位移 */
  solve(base: THREE.Vector3, D: THREE.Vector3, R: THREE.Vector3, f: THREE.Vector3, F: number, wob: THREE.Vector3) {
    const L = this.style.L, ds = L / N, phi = this.phi, k = F * (this.style.bendy ?? 1), a0 = Math.acos(Math.max(-1, Math.min(1, D.dot(f)))); _b.crossVectors(D, f); if (_b.lengthSq() < 1e-7) _b.copy(R); _b.normalize();
    const shoot = (pt: number) => { let ph = pt, M = 0; phi[N] = ph; for (let i = N - 1; i >= 0; i--) { const s = (i + 0.5) * ds, x = Math.max(0, (s - 1.1) / (L - 1.1)), EI = s < 1.1 ? 12 : Math.pow(1 - 0.86 * x, 2.6) * 1.25; M += (k * Math.sin(ph) * ds) / L; ph += ((M / EI) * ds) / L; phi[i] = ph; } return ph; };
    if (k < 1e-4 || a0 < 1e-3) phi.fill(a0); else { let a = 0, b = a0; for (let i = 0; i < 16; i++) { const m = (a + b) / 2; if (shoot(m) < a0) a = m; else b = m; } const e = a0 - shoot((a + b) / 2); for (let i = 0; i <= N; i++) phi[i] += e; }
    _t.crossVectors(R, D); for (let i = 0; i <= N; i++) { _q.setFromAxisAngle(_b, a0 - phi[i]); this.T[i].copy(D).applyQuaternion(_q); this.R[i].copy(R).applyQuaternion(_q); this.Up[i].copy(_t).applyQuaternion(_q); if (!i) this.P[0].copy(base); else this.P[i].copy(this.P[i - 1]).addScaledVector(this.T[i - 1], ds * 0.5).addScaledVector(this.T[i], ds * 0.5); }
    for (let i = 0; i <= N; i++) { const s = Math.max(0, i / N - 0.32) / 0.68; this.P[i].addScaledVector(wob, Math.pow(s, 2.1)); }
    const g = this.mesh.geometry, pp = (g.getAttribute('position') as THREE.BufferAttribute).array as Float32Array, nn = (g.getAttribute('normal') as THREE.BufferAttribute).array as Float32Array, { s: S, x: X, y: Y, n: S3 } = this.src;
    for (let v = 0, o = 0; v < S.length; v++, o += 3) {
      const q = Math.min(N - 1e-4, Math.max(0, S[v] / ds)), i = q | 0, fr = q - i, e = S[v] - (i + fr) * ds, A = this.P[i], B = this.P[i + 1], Ra = this.R[i], Rb = this.R[i + 1], Ua = this.Up[i], Ub = this.Up[i + 1], Ta = this.T[i], rx = Ra.x + (Rb.x - Ra.x) * fr, ry = Ra.y + (Rb.y - Ra.y) * fr, rz = Ra.z + (Rb.z - Ra.z) * fr, ux = Ua.x + (Ub.x - Ua.x) * fr, uy = Ua.y + (Ub.y - Ua.y) * fr, uz = Ua.z + (Ub.z - Ua.z) * fr, x = X[v], y = Y[v], a = S3[o], b = S3[o + 1], c = -S3[o + 2];
      pp[o] = A.x + (B.x - A.x) * fr + rx * x + ux * y + Ta.x * e; pp[o + 1] = A.y + (B.y - A.y) * fr + ry * x + uy * y + Ta.y * e; pp[o + 2] = A.z + (B.z - A.z) * fr + rz * x + uz * y + Ta.z * e; nn[o] = rx * a + ux * b + Ta.x * c; nn[o + 1] = ry * a + uy * b + Ta.y * c; nn[o + 2] = rz * a + uz * b + Ta.z * c;
    }
    g.getAttribute('position').needsUpdate = true; g.getAttribute('normal').needsUpdate = true;
    this.at(ROD.reel, 0, -this.reelR - 0.03, _p); _m.makeBasis(this.R[4], this.Up[4], _f.copy(this.T[4]).negate()); this.reel.matrix.copy(_m).setPosition(_p).multiply(_m.makeRotationX(-this.spin)); this.reel.matrixWorld.copy(this.reel.matrix);
  }
  /** 竿上某点：s 离竿尾米数，x 右 y 上 */
  at(s: number, x: number, y: number, o: THREE.Vector3) { const q = Math.min(N - 1e-4, Math.max(0, (s / this.style.L) * N)), i = q | 0, f = q - i; o.lerpVectors(this.P[i], this.P[i + 1], f); if (s < 0) o.addScaledVector(this.T[0], s); return o.addScaledVector(this.R[i], x).addScaledVector(this.Up[i], y); }
  /** 插孔（线从这里出去）与它的朝外方向 */
  jack(o: THREE.Vector3, dir: THREE.Vector3) { const j = this.jackP; dir.copy(this.T[0]).negate(); return this.at(-j[2] - 0.03, j[0], j[1], o); }
  /** 摇柄握点（世界坐标） */
  crank(o: THREE.Vector3) { const r = this.reelR * 0.78, y0 = -this.reelR - 0.03; return this.at(ROD.reel - r * Math.sin(this.spin), 0.092, y0 - r * Math.cos(this.spin), o); }
  tip(o: THREE.Vector3) { return o.copy(this.P[N]); }
  dispose() { this.mesh.geometry.dispose(); this.reel.geometry.dispose(); }
}
