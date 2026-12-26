// 八方港口。版式：右侧栈桥作引导线，左后方主楼立在黄金分割处，山作远景；全景镜头从海上斜望。
import * as THREE from 'three';
import type { EnvState } from '../../../core/types';
import { Rng } from '../../../core/rng';
import type { FrameInfo } from '../../engine';
import type { HarborView } from '../../api';
import type { HarborPad, IslandCtx, Part } from '../api';
import { L, mix3, mul3, type C3, type V3 } from './geo';
import { anchor, at, banner, barrel, basket, bollard, canopy, clutter, coil, crate, fence, fishRack, fishy, house, jar, kit, lampPost, lantern, lanternString, laundry, netRack, path, pier, quay, raft, rail, roof, sail, sampan, skirt, spire, stairs, stoneLamp, table, veg, well, woodpile, type Kit } from './kit';
import { assemble, orient, type Built } from './assemble';
import { getLib } from './mat';
import { STYLES } from './styles';
import { homeHarbor } from './home';

/** 港口图纸的产物：全部局部坐标 */
export interface Plan { berth: V3; cam: V3; look: V3; spots: [x: number, z: number, fx: number, fz: number, y?: number][] }
export const PIER_X = 3;

// ───────────── 主楼 ─────────────
/** 侗寨鼓楼：层层密檐收分的木塔 */
export function drumTower(K: Kit, tiers: number) {
  const { g, S } = K, st = { ...S.roof, lift: 0.42, thick: 0.12 }; g.pen(S.base.c, S.base.l, { z: S.moss }); g.at(0, 0, 0, 0, () => g.lathe([[5.2, -0.6], [5.1, 0.55], [5.1, 0.55], [0, 0.55]], 8)); g.pen(S.post, L.WOOD); for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * 6.283; g.tube([[Math.sin(a) * 3.7, 0.5, Math.cos(a) * 3.7], [Math.sin(a) * 3.4, 4.6, Math.cos(a) * 3.4]], [0.2, 0.17], 7); if (i % 2) lantern(K, Math.sin(a) * 4.0, 3.9, Math.cos(a) * 4.0, 0.9); }
  g.pen([0.2, 0.12, 0.07], L.PLANK, { glow: 26 }); g.at(0, 0.55, 0, 0, () => g.lathe([[1.7, 0], [1.6, 4]], 8)); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; g.pen(S.trim, L.WOOD); if (i) g.at(Math.sin(a) * 3.3, 0.55, Math.cos(a) * 3.3, a, () => { g.beam([-1.3, 0.8, 0], [1.3, 0.8, 0], 0.08); g.beam([-1.3, 0.4, 0], [1.3, 0.4, 0], 0.06); }); }
  let y = 4.4; for (let t = 0; t < tiers; t++) { const k = t / (tiers - 1), R = 5.3 * (1 - k) + 2.0 * k, r = R * 0.58; if (t < tiers - 1) { g.at(0, y, 0, 0, () => spire(g, R, 0.95, 8, st, { inner: r, fin: false, res: 3 })); g.pen(S.wall.c, L.PLANK); g.at(0, y + 0.85, 0, 0.3927, () => g.lathe([[r * 1.0, 0], [r * 0.99, 0.7]], 8)); y += 1.32; } else { g.pen(S.win, L.LATTICE, { glow: 40 }); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283, q = 1.22; g.at(Math.sin(a) * q, y, Math.cos(a) * q, a, () => g.poly([[-0.5, 0, 0], [0.5, 0, 0], [0.5, 1.25, 0], [-0.5, 1.25, 0]], { uv: [0, 0, 1, 0, 1, 1, 0, 1] })); } g.at(0, y + 1.2, 0, 0, () => spire(g, 2.35, 1.9, 8, st, { res: 4 })); } }
}
/** 火山镇的大熔炉：石锥炉身、炉口红光、铁水槽 */
function furnace(K: Kit) {
  const { g, S, R } = K; g.pen(S.base.c, L.STONE, { jit: 0.05 }); g.lathe([[4.6, -0.6], [4.4, 1.2], [4.4, 1.2], [3.9, 1.3], [3.2, 4.6], [2.3, 8.2], [1.75, 11], [1.95, 11.2], [1.95, 11.8], [1.3, 11.8], [1.2, 9]], 14, { wob: 0.015 }); g.pen([0.16, 0.07, 0.04], L.METAL); for (const [r, y] of [[3.66, 2.6], [2.86, 6], [2.02, 9.4]] as const) g.lathe([[r, y], [r + 0.08, y + 0.05], [r + 0.02, y + 0.42]], 14);
  g.at(0, 0, 3.55, 0, () => { g.pen(S.base.c, L.STONE); for (const s of [1, -1]) g.box(s * 1.35, 0, 0.3, 0.75, 2.4, 1.7); g.box(0, 2.3, 0.3, 3.5, 0.75, 1.7, 63); g.pen([0.9, 0.24, 0.04], L.ROCK2, { glow: 160 }); g.poly([[-1, 0.3, 0.35], [1, 0.3, 0.35], [1, 2.3, 0.2], [-1, 2.3, 0.2]]); g.pen([0.06, 0.055, 0.055], L.METAL); for (let i = -3; i < 4; i++) g.box(i * 0.28, 0.3, 0.5, 0.05, 2, 0.05); }); g.lamp(0, 1.5, 5, [1, 0.32, 0.06], 5, 17, 2.4); g.lamp(0, 12.4, 0, [1, 0.3, 0.05], 2.4, 9, 1.8); g.smoke(0, 11.8, 0, 2.3, [0.16, 0.14, 0.14]);
  g.pen([0.9, 0.3, 0.05], L.ROCK2, { glow: 170 }); g.box(0, 0.12, 5.6, 0.34, 0.1, 3.2); g.pen(S.base.c, L.STONE); for (const s of [1, -1]) g.box(s * 0.36, -0.1, 5.6, 0.32, 0.42, 3.4); for (let i = 0; i < 5; i++) { g.pen([0.055, 0.05, 0.05], L.METAL); g.box(2.6 + (i % 3) * 0.7, 0.1 + Math.floor(i / 3) * 0.3, 5.4, 0.6, 0.26, 1.5); } woodpile(K, -4.6, 5, 0.5, 5); at(K, -3.4, 0, 0.8, 0.4, () => { g.pen(S.post, L.WOOD); stairs(K, 0, 5.2, 0, 1, 5.2); }); void R;
}
/** 帆墓：倒扣的船壳当屋顶，桅杆还立着 */
function hullHall(K: Kit) {
  const { g, S, R } = K; at(K, 0, 0, 0, 0.12, () => {
    g.pen(S.base.c, S.base.l, { z: 0.4 }); g.box(0, -0.6, 0, 14.6, 1.0, 7.4); at(K, 0, 0.4, 3.0, 0, () => wall(K, 13, 2.8, 'v_wDw_v')); at(K, 0, 0.4, -3.0, Math.PI, () => wall(K, 13, 2.8, '_v_v_'));
    const Ln = 17.5, B = 4.5, hw = (t: number) => B * Math.sin(Math.PI * (0.06 + 0.86 * t)) ** 0.6, H = 4.3, sh = (t: number) => (Math.abs(t - 0.5) * 2) ** 2.6 * 1.2; const f = (off: number) => (u: number, v: number): V3 => { const a = (v - 0.5) * Math.PI, w = hw(u) - off; return [(u - 0.5) * Ln, 3.0 + sh(u) * 0.4 + Math.cos(a) ** 0.62 * (H - off + sh(u) * -0.9), Math.sin(a) * w]; };
    g.pen([0.17, 0.13, 0.088], L.PLANK, { z: 0.55, jit: 0.05 }); g.grid(16, 12, f(0), { su: Ln, sv: 14, flip: true }); g.pen([0.07, 0.055, 0.04], L.PLANK, { jit: 0 }); g.grid(10, 8, f(0.22), { su: Ln, sv: 14 }); g.pen([0.11, 0.085, 0.06], L.WOOD, { z: 0.3 }); { let p: V3 | null = null; for (let i = 0; i <= 12; i++) { const q = f(-0.12)(i / 12, 0.5); if (p) g.beam(p, q, 0.4, 0.42, false); p = q; } } for (let k = 0; k < 8; k++) { let p: V3 | null = null; const u = 0.1 + k * 0.115; for (let i = 0; i <= 8; i++) { const q = f(-0.05)(u, i / 8); if (p) g.beam(p, q, 0.16, 0.14, false); p = q; } }
    for (const [x, h, r] of [[-3.6, 15, 0.05], [3.2, 19, -0.04]] as const) { g.pen(S.post, L.WOOD); g.tube([[x, 0, -3.8], [x + r * h, h, -3.8]], [0.26, 0.12], 7, { cap: true }); g.beam([x - 2.8 + r * h * 0.8, h * 0.8, -3.8], [x + 2.8 + r * h * 0.8, h * 0.83, -3.8], 0.13); at(K, x + r * h * 0.6, h * 0.42, -3.7, Math.PI / 2 + 0.2, () => sail(K.k, g, 0, 0, 0, 4.4, h * 0.37, R.pick(S.cloth), 0.8)); g.rope([x + r * h, h, -3.8], [x - 7, 3.5, 0], 0.5, 0.05); g.rope([x + r * h, h, -3.8], [x + 7, 3.2, -1], 0.5, 0.05); g.pen(S.plank, L.PLANK); g.at(x + r * h * 0.93, h * 0.92, -3.8, 0, () => g.lathe([[0.42, 0], [0.62, 0.75], [0.62, 0.75], [0.55, 0.72], [0.36, 0.05]], 8)); lantern(K, x + r * h * 0.93, h * 0.92 - 0.1, -3.2, 1.1); }
    lantern(K, -1.3, 2.9, 4.3, 1.1); lantern(K, 1.3, 2.9, 4.3, 1.1); g.smoke(5.2, 7, -0.5, 0.9); g.pen([0.09, 0.085, 0.08], L.METAL); g.tube([[5.2, 5.4, -0.5], [5.2, 6.8, -0.5]], [0.22, 0.22], 7); fishy(g, 0, 4.0, 4.55, 1.7, [0.36, 0.25, 0.07], Math.PI / 2);
  });
}
const wall = (K: Kit, w: number, h: number, code: string) => { const b = w / code.length; [...code].forEach((c, i) => at(K, -w / 2 + (i + 0.5) * b, 0, 0, 0, () => { K.g.pen(K.S.post, L.WOOD); K.g.box(-b / 2, 0, 0, 0.2, h, 0.2, 51); wallBay(K, b, h, c); })); K.g.box(w / 2, 0, 0, 0.2, h, 0.2, 51); };
const wallBay = (K: Kit, b: number, h: number, c: string) => house.length && bay(K, b, h, c);
function bay(K: Kit, b: number, h: number, c: string) { const { g, S } = K; g.pen(S.wall.c, S.wall.l, { z: S.moss * 0.5 }); const W = (x0: number, x1: number, y0: number, y1: number) => g.sheet([x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0], 1.3); const X = b / 2 - 0.1; if (c === 'D') { W(-X, X, h * 0.82, h); g.pen([0.34, 0.2, 0.09], L.PLANK, { glow: 44 }); g.poly([[-X, 0, -0.9], [X, 0, -0.9], [X, h * 0.82, -0.9], [-X, h * 0.82, -0.9]]); } else if (c === '_') W(-X, X, 0, h); else { const q = c === 'w' ? X : 0.45; W(-X, X, 0, h * 0.4); W(-X, X, h * 0.78, h); if (q < X) { W(-X, -q, h * 0.4, h * 0.78); W(q, X, h * 0.4, h * 0.78); } g.pen(S.win, L.LATTICE, { glow: 40 }); g.poly([[-q, h * 0.4, -0.04], [q, h * 0.4, -0.04], [q, h * 0.78, -0.04], [-q, h * 0.78, -0.04]], { uv: [0, 0, q > 0.7 ? 2 : 1, 0, q > 0.7 ? 2 : 1, 1, 0, 1] }); g.pen(S.trim, L.WOOD); g.box(0, h * 0.37, 0.05, q * 2 + 0.2, 0.1, 0.14, 63); } }
/** 雷泽：石堡，铜引雷杆 */
export function rod(K: Kit, x: number, y: number, z: number, h: number) { const { g } = K; g.pen([0.19, 0.12, 0.05], L.METAL); g.tube([[x, y, z], [x, y + h, z]], [0.1, 0.045], 6, { cap: true }); for (const t of [0.72, 0.84]) { const q: V3[] = []; for (let i = 0; i <= 10; i++) { const a = (i / 10) * 6.283; q.push([x + Math.cos(a) * 0.5 * (1.7 - t), y + h * t, z + Math.sin(a) * 0.5 * (1.7 - t)]); } g.tube(q, q.map(() => 0.035), 4); } for (let i = 0; i < 3; i++) { const a = i * 2.09; g.beam([x, y + h - 0.5, z], [x + Math.cos(a) * 0.4, y + h + 0.45, z + Math.sin(a) * 0.4], 0.035); } g.pen([0.32, 0.5, 0.75], L.PLAIN, { glow: 145 }); g.rock(x, y + h + 0.12, z, 0.12, 0.2, 0.12, { d: 0, cuts: 0, rough: 0 }); }
function stormHall(K: Kit) { const { g, S } = K; house(K, { w: 12, d: 7, h: 3.1, front: '_v_D_v_', base: 1.3, chim: true, lamps: 2 }); g.pen(S.base.c, L.STONE, { z: 0.4 }); for (const s of [1, -1]) for (const z of [1, -1]) g.at(s * 6.7, -0.6, z * 3.9, 0, () => g.lathe([[1.6, 0], [1.15, 5.2], [1.15, 5.2], [1.3, 5.3], [1.3, 5.9], [1.3, 5.9], [0, 6.1]], 9)); for (const s of [1, -1]) rod(K, s * 6.7, 5.4, 3.9, 7.5); g.rope([-6.7, 12.4, 3.9], [6.7, 12.4, 3.9], 1.6, 0.05, [0.18, 0.11, 0.05], 12); g.rope([6.7, 12.4, 3.9], [16, 0.2, 14], 1, 0.05, [0.18, 0.11, 0.05]); }
/** 琉璃：三重檐彩楼 */
function glassTower(K: Kit) { const { g, S } = K; g.pen(S.base.c, S.base.l, { z: 0.1 }); g.box(0, -0.6, 0, 15, 2.0, 12.5); g.box(0, 1.4, 0, 13, 0.35, 10.6); at(K, 0, 1.75, 0, 0, () => { house(K, { w: 10, d: 7.6, h: 3.1, floors: 3, front: 'wwDww', back: 'wwwww', side: 'www', base: 0, skirt: true, gallery: 1, steps: false }); }); stairs(K, 0, 1.45, 6.25, 4, 1.45, true); rail(K, 14.4, 12, 1.4, 0.8, 'front'); const cs: C3[] = [[1, 0.3, 0.12], [0.15, 0.75, 1], [1, 0.62, 0.15], [0.75, 0.25, 1], [0.2, 1, 0.6]]; for (let i = 0; i < 6; i++) { const x = -5.8 + i * 2.32; lantern(K, x, 5.0, 5.4, 1.15, cs[i % 5], mul3(cs[i % 5]!, 0.55)); lantern(K, x * 0.86, 8.7, 4.7, 0.95, cs[(i + 2) % 5], mul3(cs[(i + 2) % 5]!, 0.55)); } }
/** 暖屋：雪顶长屋，鲸骨门 */
function longhouse(K: Kit) { const { g } = K; house(K, { w: 13, d: 7.4, h: 2.7, front: '_wvDvw_', back: '_v___v_', side: 'v_v', base: 0.7, porch: 1.8, chim: true, lamps: 3, roof: { pitch: 1.05, snow: 0.5 } }); g.pen([0.5, 0.47, 0.4], L.ROCK2, { jit: 0.05 }); for (const s of [1, -1]) { const p: V3[] = []; for (let i = 0; i <= 10; i++) { const t = i / 10; p.push([s * 2.9 * Math.cos(t * 1.5) ** 0.7, -0.4 + 6.2 * Math.sin(t * 1.57), 9.5]); } g.tube(p, p.map((_, i) => 0.3 * (1 - i / 13)), 7, { cap: true }); } lantern(K, 0, 5.4, 9.5, 1.5); }
/** 天上的开敞台榭 */
function skyPavilion(K: Kit) { const { g, S } = K; g.pen(S.base.c, S.base.l); g.at(0, 0, 0, 0, () => g.lathe([[8.2, -1], [8, 0.9], [8, 0.9], [6.9, 0.9], [6.9, 0.9], [6.7, 1.8], [6.7, 1.8], [0, 1.8]], 24)); for (let i = 0; i < 24; i++) { const a = ((i + 0.5) / 24) * 6.283; if (Math.abs(Math.sin(a)) < 0.27 && Math.cos(a) > 0) continue; g.pen(S.base.c, L.ROCK2); g.box(Math.sin(a) * 6.45, 1.8, Math.cos(a) * 6.45, 0.2, 0.95, 0.2); const b = ((i + 1.5) / 24) * 6.283; g.beam([Math.sin(a) * 6.45, 2.5, Math.cos(a) * 6.45], [Math.sin(b) * 6.45, 2.5, Math.cos(b) * 6.45], 0.1, 0.14, false); } stairs(K, 0, 1.8, 6.5, 3, 1.8, true); at(K, 0, 1.8, 0, 0, () => { for (let i = 0; i < 6; i++) { const a = ((i + 0.5) / 6) * 6.283; g.pen(S.post, L.WOOD); g.tube([[Math.sin(a) * 3.6, 0, Math.cos(a) * 3.6], [Math.sin(a) * 3.6, 4, Math.cos(a) * 3.6]], [0.21, 0.19], 8); g.pen(S.base.c, L.ROCK2); g.cyl(Math.sin(a) * 3.6, 0, Math.cos(a) * 3.6, 0.36, 0.28, 0.3, 8); lantern(K, Math.sin(a) * 3.9, 3.5, Math.cos(a) * 3.9, 0.95); } g.at(0, 3.9, 0, 0, () => spire(g, 5.5, 1.5, 6, S.roof, { inner: 2.6, fin: false, res: 6 })); g.pen(S.win, L.LATTICE, { glow: 30 }); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; g.at(Math.sin(a) * 2.25, 5.2, Math.cos(a) * 2.25, a, () => g.poly([[-1.25, 0, 0], [1.25, 0, 0], [1.25, 1.1, 0], [-1.25, 1.1, 0]], { uv: [0, 0, 2, 0, 2, 1, 0, 1] })); } g.at(0, 6.2, 0, 0, () => spire(g, 3.9, 3.2, 6, S.roof, { res: 6 })); table(K, 0, 0, 0.55, 3); }); }
/** 热带长棚：大草顶、敞厅 */
function longHut(K: Kit) { const { g, S, R } = K, w = 10, d = 6.5; g.pen(S.plank, L.PLANK, { jit: 0.2 }); for (let i = 0; i < 24; i++) g.box(-w / 2 - 0.6 + ((w + 1.2) * (i + 0.5)) / 24, 0.85, 0.4, (w + 1.2) / 24 - 0.03, 0.1, d + 1.8, 63); g.pen(S.post, L.BARK); for (let i = 0; i < 5; i++) for (const z of [-d / 2, 0, d / 2]) { const x = -w / 2 + (w * i) / 4; if (z === 0 && i !== 0 && i !== 4) continue; g.tube([[x, -1, z], [x + R.range(-0.08, 0.08), z ? 3.4 : 6, z]], [0.17, 0.13], 7); } g.beam([-w / 2, 3.4, d / 2], [w / 2, 3.4, d / 2], 0.16); g.beam([-w / 2, 3.4, -d / 2], [w / 2, 3.4, -d / 2], 0.16); at(K, 0, 0.95, -d / 2 + 0.1, 0, () => { g.pen(S.wall.c, S.wall.l); g.sheet([-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, 2.4, 0], [-w / 2, 2.4, 0], 1.2); }); g.at(0, 3.45, 0, 0, () => roof(g, w, d, { ...S.roof, over: 1.35, pitch: 1.05 }, { res: 10 })); stairs(K, 0, 0.95, d / 2 + 1.35, 2.2, 0.95); for (const x of [-3, 0, 3]) lantern(K, x, 3.3, d / 2 + 0.6, 1.1); table(K, -2.4, 0.6, 0.6, 4, 0.95); jar(K, 3.4, 0.95, -1.8, 0.9); jar(K, 4.1, 0.95, -1.4, 0.7); basket(K, 2.6, 0.95, 1.8, 1.1, [0.5, 0.3, 0.05]); g.pen([0.55, 0.42, 0.34], L.PLAIN); g.at(0, 4.7, d / 2 + 1.0, 0, () => { g.rotX(1.2); g.lathe([[0, 0], [0.5, 0.12], [0.75, 0.5], [0.5, 0.95], [0.16, 1.25], [0, 1.35]], 9); }); }

// ───────────── 通用器物按文化取舍 ─────────────
function dressing(K: Kit, c: IslandCtx, pad: number, s: number) {
  const { g, S, R } = K, id = c.region.id, e = pad, zq = s > 1 ? pad + 5 : pad - 4;
  if (id !== 'shuangmen') { netRack(K, -e * 0.58, zq - 4, 0.12, 5.4); if (s > 1) netRack(K, e * 0.62, zq - 13, -0.4, 4.4); } fishRack(K, -e * 0.34, zq - 5, 0.3, 3.4); fishRack(K, -e * 0.24, zq - 7.4, 0.3, 3.0);
  clutter(K, PIER_X + 4.6, zq - 4.5, 7); clutter(K, PIER_X - 5, zq - 3.2, 5); clutter(K, e * 0.44, zq - 6, 5); coil(K, PIER_X - 2.6, s > 1 ? 0.1 : 0.02, zq - 2, 1); coil(K, PIER_X + 2.9, s > 1 ? 0.1 : 0.02, zq - 2.6, 0.85); anchor(K, PIER_X - 3.6, -0.1, zq - 2.4, 0.5, 0.9);
  if (s > 1) for (const x of [-18, -12.5, -7, 9.5, 15]) bollard(K, x, zq - 0.9, 0.1);
  const sea = -2.2, boat = (x: number, z: number, ry: number, l: number, o: Parameters<typeof sampan>[6]) => { sampan(K, x, sea + 0.02, z, ry, l, o); };
  if (id === 'qianyu') { raft(K, -9, sea, zq + 5.5, 1.2, 6.5); raft(K, -14.5, sea, zq + 7.5, 1.9, 6); raft(K, PIER_X - 3.4, sea, zq + 10, 0.1, 6); boat(-20, zq + 4, 0.9, 5.4, { arch: true }); }
  else if (id === 'chenzhou') { boat(-10, zq + 5, 1.35, 6, { mast: true, sail: S.cloth[0] }); boat(-16, zq + 8, 2.1, 4.6, {}); }
  else if (id === 'liuli') { boat(-9, zq + 5, 1.4, 6.5, { arch: true, eye: true, c: [0.16, 0.04, 0.05] }); boat(-17, zq + 7, 1.9, 5.4, { arch: true }); for (let i = 0; i < 26; i++) { const a = R.range(-0.9, 0.55), q = e + R.range(9, 40), x = Math.sin(a) * q, z = Math.cos(a) * q; if (Math.abs(x - PIER_X - 3) < 7) continue; const cc = R.pick<C3>([[1, 0.55, 0.16], [1, 0.4, 0.2], [0.3, 0.8, 1], [1, 0.45, 0.65]]); g.at(x, sea + 0.06, z, R.range(0, 6), () => { g.pen([0.4, 0.14, 0.2], L.CLOTH); g.lathe([[0.1, 0], [0.34, 0.03], [0.42, 0.14], [0.3, 0.06]], 6); g.pen(mul3(cc, 0.6), L.PLAIN, { glow: 34 }); g.lathe([[0.15, 0.04], [0.17, 0.2], [0.1, 0.34], [0, 0.35]], 6); }); g.lamp(x, sea + 0.3, z, cc, 0.5, 3, 0.55); } }
  else if (id === 'shuangmen') { boat(-10, zq + 5.5, 1.4, 6, { c: [0.3, 0.07, 0.05] }); at(K, -e * 0.55, 0.02, zq - 6, 0.5, () => { g.pen([0.2, 0.14, 0.09], L.WOOD); for (const q of [1, -1]) { g.tube([[q * 0.42, 0.55, -1.7], [q * 0.42, 0.1, -1.3], [q * 0.42, 0.06, 1.3]], [0.05, 0.05, 0.05], 5); for (const z of [-0.8, 0, 0.8]) g.box(q * 0.42, 0.06, z, 0.05, 0.36, 0.05); } for (let i = 0; i < 6; i++) g.box(0, 0.42, -1 + i * 0.42, 1.0, 0.04, 0.34, 63); crate(K, 0, 0.46, -0.3, 0.7); basket(K, 0, 0.46, 0.6, 0.9); }); for (let i = 0; i < 9; i++) { g.pen([0.4, 0.58, 0.68], L.ICE, { jit: 0.1 }); const k = i % 3; g.box(e * 0.55 + k * 0.95 + (i > 5 ? 0.4 : 0), Math.floor(i / 3) * 0.62, zq - 9, 0.92, 0.6, 0.8); } }
  else { boat(-9.5, zq + 5.2, 1.35, 5.6, { eye: true }); boat(-15.5, zq + 6.6, 1.95, 4.8, { c: [0.05, 0.13, 0.17] }); }
  if (s === 1 && id !== 'tianhai') sampan(K, -e * 0.42, 0.42, zq + 1.2, 0.55, 4.8, { cradle: false });
  banner(K, PIER_X - 2.7, 0, zq - 6.5, 6.8, S.cloth[0]!, { w: 0.7, l: 3.4, ry: Math.PI }); if (s > 1) { banner(K, 17, 0, zq - 3, 6, S.cloth[1]!, { w: 0.62, l: 2.9 }); banner(K, -20, 0, zq - 3, 7.4, S.cloth[3]!, { flag: true, w: 1.1, l: 2.6, ry: 0.4 }); }
}
type HV = { x: number; z: number; ry: number; w: number; d: number; f?: string; fl?: number; p?: number; ch?: boolean; al?: boolean; lamps?: number };
/** 村落版式。局部坐标，镜头在右前方海面 */
function town(K: Kit, c: IslandCtx, pad: number, s: number): void {
  const { S, R } = K, id = c.region.id, q = pad / 36;
  const A: HV[] = s > 1 ? [
    { x: -21, z: 21, ry: 0.32, w: 7.2, d: 5, f: 'vdv', p: 1.5, ch: true, lamps: 1 }, { x: -11.5, z: 25.5, ry: 0.1, w: 7, d: 4.8, f: 'oDo', p: 1.3, lamps: 2 }, { x: 14.5, z: 24, ry: -0.12, w: 8, d: 5, f: 'wDw', al: true, fl: 2, lamps: 2 }, { x: 24.5, z: 16.5, ry: -0.5, w: 6.6, d: 5, f: 'vd_', ch: true, p: 1.3, lamps: 1 },
    { x: -27.5, z: 7, ry: 0.55, w: 7, d: 5, f: 'vdv', al: true, lamps: 1 }, { x: 13.5, z: 7, ry: -0.05, w: 7.4, d: 5.2, f: 'vdw', ch: true, p: 1.4, lamps: 1 }, { x: 25.5, z: 2, ry: -0.65, w: 6.4, d: 4.8, f: '_dv', lamps: 1 }, { x: 14, z: -14, ry: -0.25, w: 7.6, d: 5.4, f: 'wdw', fl: 2, al: true, lamps: 2 }, { x: -23, z: -10, ry: 0.4, w: 6.8, d: 5, f: 'vdv', ch: true, lamps: 1 },
  ] : [
    { x: -13.5, z: 11, ry: 0.3, w: 6.6, d: 4.8, f: 'vdv', p: 1.3, ch: true, lamps: 1 }, { x: 13, z: 12, ry: -0.3, w: 6.8, d: 4.8, f: 'oDv', al: true, p: 1.3, lamps: 2 }, { x: 16.5, z: -3, ry: -0.7, w: 6, d: 4.6, f: '_dv', lamps: 1 }, { x: -18, z: -5, ry: 0.65, w: 6, d: 4.6, f: 'vd_', ch: true, lamps: 1 },
  ];
  const hero: V3 = s > 1 ? [-6, 0, -9] : [-2, 0, -8];
  A.forEach((h, i) => { if (Math.hypot(h.x, h.z) > pad - 2.5) { const k = (pad - 2.5) / Math.hypot(h.x, h.z); h.x *= k; h.z *= k; } at(K, h.x, 0, h.z, h.ry, () => house(K, { w: h.w, d: h.d, front: h.f, floors: h.fl && id !== 'leize' && id !== 'shuangmen' && id !== 'qingluo' ? h.fl : 1, porch: S.stilt ? h.p ?? 1.2 : h.p, chim: h.ch && id !== 'liuli' && id !== 'tianhai', lamps: h.lamps, wall: h.al ? S.wall2 : S.wall, stilt: S.stilt ? S.stilt * R.range(0.85, 1.1) : 0, skirt: h.fl ? true : false, roof: i % 3 === 1 ? { pitch: S.roof.pitch * 1.08 } : undefined })); });
  at(K, hero[0], 0, hero[2], s > 1 ? 0.12 : 0.05, () => { if (id === 'qianyu') { if (s > 1) drumTower(K, 7); else drumTower(K, 4); } else if (id === 'chijiao') { if (s > 1) furnace(K); else saltHouse(K); } else if (id === 'chenzhou') hullHall(K); else if (id === 'leize') stormHall(K); else if (id === 'liuli') { if (s > 1) glassTower(K); else at(K, 0, 0, 0, 0, () => skyPavilion(K), 0.85); } else if (id === 'shuangmen') longhouse(K); else if (id === 'tianhai') skyPavilion(K); else longHut(K); });
  const zq = s > 1 ? pad + 5 : pad - 4; if (id !== 'shuangmen') { path(K, [[PIER_X, 0, zq - 4], [PIER_X - 1.2, 0, 14 * q], [0, 0, 6 * q], [hero[0] + 1, 0, hero[2] + (s > 1 ? 7.5 : 6)]], 3); path(K, [[0, 0, 7 * q], [8 * q, 0, 3], [18 * q, 0, 9 * q], [22 * q, 0, 10 * q]], 1.9, 0.055); path(K, [[-0.6, 0, 9 * q], [-10 * q, 0, 14 * q], [-20 * q, 0, 13 * q]], 1.9, 0.055); }
  const lamps: [number, number, number][] = [[PIER_X - 2.4, 19 * q, 0], [1.8, 8 * q, Math.PI], [-9 * q, 12.4 * q, 0], [10 * q, 4.6, 0], [-3, 1.5 * q, 0], [18 * q, 11 * q, Math.PI]]; for (const [x, z, a] of lamps) lampPost(K, x, z, 2.9, 0, a);
  if (id === 'liuli') { const cs: C3[] = [[0.6, 0.12, 0.05], [0.08, 0.4, 0.6], [0.6, 0.36, 0.06], [0.42, 0.12, 0.55], [0.1, 0.5, 0.3]]; for (const [a, b] of [[[-11, 6.2, 27.6], [14, 6.4, 27]], [[-13, 5, 16], [12, 6, 10]], [[-20, 5.5, 10], [-9, 9, -3]], [[14, 7, -10], [2, 9, -4]]] as [V3, V3][]) lanternString(K, a, b, 9, 1.0, cs); }
  if (id === 'leize') { rod(K, 22 * q, 0, 25 * q, 13); rod(K, -30 * q, 0, 15 * q, 11); K.g.rope([22 * q, 11, 25 * q], [-6.6, 12.4, -5], 2, 0.05, [0.18, 0.11, 0.05]); }
  if (id !== 'shuangmen' && id !== 'liuli') laundry(K, [-16 * q, 2.5, 19 * q], [-12.5 * q, 2.6, 22.5 * q], [S.cloth[2]!, S.cloth[1]!, S.cloth[3]!, S.cloth[2]!]); else if (id === 'shuangmen') { woodpile(K, 8.5, 17, -0.2, 5); woodpile(K, -16, 12, 0.4, 4); }
  if (id === 'qingluo' || id === 'qianyu') veg(K, 21 * q, -12 * q, 0.2, 5, 6); if (s > 1) well(K, 6.6, 13.4); if (id === 'tianhai') { stoneLamp(K, PIER_X - 3, 0, 17); stoneLamp(K, PIER_X + 2, 0, 17); }
  if (id === 'chijiao' || id === 'qingluo') canopy(K, 7.4 * q, 17 * q, 3.4, 2.8, 2.7, S.cloth[0]!, 0.1, S.cloth[2]); if (id === 'chijiao' || id === 'qingluo') { basket(K, 6.6 * q, 0, 17.4 * q, 1, [0.5, 0.2, 0.05]); basket(K, 7.8 * q, 0, 17 * q, 1.1, [0.28, 0.32, 0.36]); }
  void R; void mix3; void barrel; void fence; void skirt; void spire;
}
/** 盐池渡：晒盐棚与盐垛 */
function saltHouse(K: Kit) { const { g, S } = K; house(K, { w: 9, d: 5.4, front: '_wDw_', h: 2.8, chim: true, lamps: 2 }); for (let i = 0; i < 4; i++) { g.pen([0.55, 0.53, 0.52], L.PLAIN, { jit: 0.05 }); g.rock(-7 + (i % 2) * 2.4, 0.35, 5 + Math.floor(i / 2) * 2.2, 1.15, 1.05, 1.1, { d: 1, cuts: 0, rough: 0.05, flat: 0.25, shape: (d) => [d[0] * (1 - d[1] * 0.55), d[1], d[2] * (1 - d[1] * 0.55)] }); } g.pen(S.base.c, L.STONE); for (let i = 0; i < 3; i++) { const x = 6.5, z = 3 + i * 3.1; for (const s of [1, -1]) { g.box(x + s * 1.9, -0.1, z, 0.22, 0.4, 2.8); g.box(x, -0.1, z + s * 1.4, 3.8, 0.4, 0.22); } K.f.pen([0.12, 0.2, 0.2], 0); K.f.poly([[x - 1.8, 0.16, z + 1.3], [x + 1.8, 0.16, z + 1.3], [x + 1.8, 0.16, z - 1.3], [x - 1.8, 0.16, z - 1.3]]); } }

export type HarborPart = Part & { view: HarborView; /** 归岛建设等级变化后重建（仅归岛有反应） */ setFlags(flags: Record<string, number>): void };
export function buildHarbor(c: IslandCtx, pad: HarborPad, flags: Record<string, number> = {}): HarborPart {
  const lib = getLib(c.engine, c.region), home = c.def.kind === 'home', s = c.def.harbor?.scale ?? 1, org: V3 = [pad.x, pad.y, pad.z], root = new THREE.Group(), id = c.def.id; let built: Built | null = null, plan!: Plan, extra: Part[] = [], key = '';
  const level = (f: Record<string, number>) => Object.fromEntries(Object.entries(f).filter(([k]) => k.startsWith('home_'))) as Record<string, number>;
  const make = (f: Record<string, number>) => {
    built?.dispose(); for (const e of extra) e.dispose(); extra = []; const K = kit(STYLES[home ? 'home' : c.region.id], c.def.seed * 131 + 7); orient(K, pad.dir);
    if (home) { const r = homeHarbor(K, c, pad, f); plan = r.plan; built = assemble(c, lib, K, org, { cell: 0.55, smokes: r.smokes }); extra = r.extra ?? []; for (const e of extra) root.add(e.object); }
    else {
      const P = pad.pad, zE = P + 24; town(K, c, P, s); if (s > 1) quay(K, -23, 19, P - 7, P + 5, { steps: -4.5 }); pier(K, PIER_X, s > 1 ? P + 4.6 : P - 5, s > 1 ? 19.4 : 29, s > 1 ? 2.9 : 2.4, -0.35, { tee: s > 1 ? 9 : 0, lamps: 4, rope: false }); dressing(K, c, P, s);
      plan = { berth: [PIER_X + 6, 0, zE - 2], cam: s > 1 ? [27, 8.5, P + 45] : [23, 6.5, P + 40], look: s > 1 ? [-4, 5.2, 6] : [-2.5, 4.2, 4], spots: [[PIER_X - 1.5, P - 3, 0.3, 1], [-6, P - 8, 0.6, 0.8], [6.5, P * 0.5, 0.2, 1], [-3.5, P * 0.3, 0.5, 0.9], [11, P - 9, -0.1, 1], [PIER_X + 0.4, P + 14, 0.5, 0.7, -0.35]] };
      built = assemble(c, lib, K, org, { cell: s > 1 ? 0.6 : 0.5 });
    }
    root.add(built.group);
  };
  make(flags); key = JSON.stringify(level(flags));
  // 局部 → 世界
  const [dx, dz] = pad.dir, W = (x: number, y: number, z: number): [number, number, number] => [pad.x + dz * x + dx * z, pad.y + y, pad.z - dx * x + dz * z], yawOf = (fx: number, fz: number) => { const a = dz * fx + dx * fz, b = -dx * fx + dz * fz; return Math.atan2(-a, -b); };
  let bz = plan.berth[2]; for (let i = 0; i < 12; i++) { const p = W(plan.berth[0], 0, bz); if (c.heightAt(p[0], p[2]) < -2.6) break; bz += 1.5; }
  const b = W(plan.berth[0], 0, bz), view: HarborView = { id, name: c.def.harbor?.name ?? c.def.name, berth: { x: b[0], z: b[2], yaw: yawOf(0, 1) }, cam: { pos: W(...plan.cam), look: W(...plan.look) }, spots: plan.spots.map(([x, z, fx, fz, y]) => { const p = W(x, (y ?? 0) + 0.06, z); return { x: p[0], y: p[1], z: p[2], yaw: yawOf(fx, fz) }; }) };
  const px = W(PIER_X, 0, pad.pad + 14), cols = [0, 5, 9].map((k) => { const p = W(PIER_X, 0, pad.pad + 10 + k); return { x: p[0], z: p[2], r: 1.7 }; }); void px;
  return {
    object: root, view, colliders: cols,
    update(env: EnvState, f: FrameInfo) { for (const e of extra) e.update?.(env, f); },
    lod(d) { root.visible = d < 2600; for (const o of built!.group.children) if (o !== built!.solid) o.visible = d < 1100 || (o as THREE.Mesh).renderOrder === 5; },
    setFlags(f) { const k = JSON.stringify(level(f)); if (home && k !== key) { key = k; make(f); } },
    dispose() { root.removeFromParent(); built?.dispose(); for (const e of extra) e.dispose(); lib.release(); },
  };
}
export { Rng };
