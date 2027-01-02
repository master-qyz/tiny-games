// 礁石、礁柱、内湾的浅底与珊瑚礁。整片合成三张网格（内湾一圈礁石、湾底与珊瑚、外头的柱子），看不见的那张不画。最低画质另有一套减过面的：形状、颜色、位置都一样。
// 碰撞是圆柱：水线处的粗细与规则里的 r 对得上，离水 0.3~2 米那一截收得像线轴，绳子贴着它绕。
import * as THREE from 'three';
import { TAU, clamp, lerp, smooth } from '../src/core/math';
import { Rng } from '../src/core/rng';
import type { Stage } from '../src/game/stage';
import type { Reef, Rock, SeaState } from './api';
import { BAY, at, uv } from './map';
import { seg } from './sim';
import { PART, Pen, SINK, SWAY, hex, mixc, noise3, paint, type C3, type V3 } from './set-pen';

// 分层砂岩：从脚到顶四种色，再加夹在中间的浅、深两种薄层。每根柱子挑一套
const SANDS: C3[][] = [['#D9604A', '#F0845A', '#FFA968', '#FFC988', '#FFDDA0', '#B8455C'], ['#C9506E', '#E8706E', '#FF9A7A', '#FFC59A', '#FFD2A8', '#9A4A80'], ['#E2703C', '#F7954A', '#FFB95C', '#FFD98A', '#FFE7A6', '#C74E4E']].map((a) => a.map(hex));
const GRASS = ['#9BE03C', '#5CCB4A', '#34B56A', '#C8EB4A'].map(hex), LEAF = ['#2FB457', '#4CC94A', '#19A06E', '#8ED63A'].map(hex), BLOOM = ['#FF4F93', '#FFD23F', '#FF7A3D', '#FFFFFF', '#B96BFF'].map(hex), CORAL = ['#FF5C8A', '#FF8A3D', '#FFC93C', '#A866FF', '#2FD0C0', '#FFE3B8', '#FF4B4B', '#9BE04A'].map(hex);
const DEEP: C3 = hex('#1C5A6E'), ALGAE: C3 = hex('#2E7F5E');

/** 最低画质：圆周少几段、花草少一半。随机数照样抽，所以每根柱子还是那根柱子 */
let LITE = false; const N = (n: number, least = 4) => (LITE ? Math.max(least, Math.round(n * 0.62)) : n);
/** 画了又不要：退回到第 n 个点、第 k 个下标 */
const undo = (p: Pen, n: number, k: number) => { p.pos.length = p.nor.length = p.col.length = n * 3; p.uv.length = n * 2; p.mm.length = n * 4; p.idx.length = k; };
/** 减面时隔一个画一个 */
const every = (p: Pen, count: number, f: () => void) => { for (let q = 0; q < count; q++) { const n = p.n, k = p.idx.length; f(); if (LITE && q % 2) undo(p, n, k); } };
/** 半个球一样的小包：灌木、珊瑚头、石头都用它 */
function lump(p: Pen, x: number, y: number, z: number, rx: number, ry: number, rz: number, R: Rng, o: { rough?: number; seg?: number; rings?: number; full?: boolean } = {}) {
  const s = R.range(0, 90), n = N(o.rings ?? 5, 3), q = o.rough ?? 0.22, a0 = R.range(0, TAU); p.shell(x, z, n, N(o.seg ?? 9, 5), (j, a) => { const t = o.full ? lerp(-1.25, Math.PI / 2, j / (n - 1)) : lerp(-0.25, Math.PI / 2, j / (n - 1)), c = Math.cos(t), k = 1 + (noise3(Math.cos(a) * 1.6 + s, Math.sin(t) * 1.8, Math.sin(a) * 1.6) - 0.5) * 2 * q; return [Math.max(0.001, c * k) * Math.hypot(rx * Math.cos(a - a0), rz * Math.sin(a - a0)), y + Math.sin(t) * ry * k]; }, (j) => lerp(0.62, 1.08, j / (n - 1)));
}
function tuft(p: Pen, x: number, y: number, z: number, h: number, c: C3, R: Rng) { for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + R.next(), l = h * R.range(0.65, 1.1), w = 0.1, ox = Math.cos(a), oz = Math.sin(a), k = 0.42 * l; p.ink(c, PART.leaf, 0.15); p.m[2] = R.range(0, 255); p.poly([[x - oz * w, y, z + ox * w], [x + oz * w, y, z - ox * w], [x + ox * k, y + l, z + oz * k]], { two: true }); } }
function palm(p: Pen, x: number, y: number, z: number, H: number, R: Rng) {
  const a = R.range(0, TAU), b = R.range(0.5, 1.3), T = (t: number): V3 => [x + Math.cos(a) * b * t * t, y - 0.3 + (H + 0.3) * t, z + Math.sin(a) * b * t * t], N = 7, bark = [hex('#C98A5A'), hex('#8F5A3C')], ph = R.range(0, 255), top = T(1);
  p.ink(bark[0]!, PART.leaf); p.m[2] = ph; p.tube(Array.from({ length: N + 1 }, (_, i) => T(i / N)), Array.from({ length: N + 1 }, (_, i) => lerp(0.24, 0.13, i / N) * (i % 2 ? 1.12 : 0.9)), 6, { m: (i) => { p.c = bark[i % 2]!; p.m[1] = 60 * (i / N) ** 2; } });
  const n = 8; for (let i = 0; i < n; i++) { const q = (i / n) * TAU + R.range(-0.25, 0.25), L = R.range(1.7, 2.4), up = R.range(0.35, 0.95), dr = R.range(1.5, 2.2), c = R.pick(LEAF), tip = mixc(c, hex('#D9F25A'), 0.55), ox = Math.cos(q), oz = Math.sin(q); p.m[2] = ph + i * 9;
    p.ink(c, PART.leaf); p.m[2] = ph + i * 9; p.grid(2, LITE ? 4 : 7, (u, v) => { const w = 0.4 * Math.sin(Math.PI * Math.min(1, 0.12 + v * 0.88)) ** 0.7 * (Math.round(v * 7) % 2 ? 1.2 : 0.78) * (u - 0.5) * 2, r = L * v, h = up * v - dr * v * v * 0.62 - Math.abs(w) * 0.55; p.m[1] = 60 + 195 * v * v; p.c = mixc(c, tip, v); return [top[0] + ox * r - oz * w, top[1] + h, top[2] + oz * r + ox * w]; }, { two: true, m: (u, v) => { p.m[1] = 60 + 195 * v * v; p.c = mixc(c, tip, v * (u === 0.5 ? 1 : 0.7)); } }); }
  for (let i = 0; i < 3; i++) { const q = R.range(0, TAU); p.ink(R.pick([hex('#FFB03A'), hex('#8A5A34')]), PART.leaf); p.m[1] = 60; p.m[2] = ph; lump(p, top[0] + Math.cos(q) * 0.2, top[1] - 0.12, top[2] + Math.sin(q) * 0.2, 0.17, 0.19, 0.17, R, { seg: 6, rings: 4, rough: 0, full: true }); }
}
/** 一层砂岩。y0 y1 是 a 角上的下沿与上沿（岩层歪着、弯着），f 为半径；软层凹进去，硬层挑出来成一道檐 */
function layer(p: Pen, x: number, z: number, n: number, y0: (a: number) => number, y1: (a: number) => number, f: (a: number, y: number) => number, ox: (y: number) => number, oz: (y: number) => number, ao: (y: number) => number, hard: number, seam: (a: number) => number) {
  if (LITE) { p.shell(x, z, 3, n, (j, a) => { const b = y0(a), y = b + (y1(a) - b) * [0, 0.45, 1][j]!; return [f(a, y) * (1 + (j === 1 ? hard : 0) * seam(a)), y, ox(y), oz(y)]; }, (j) => ao(lerp(y0(0), y1(0), j / 2)) * (hard > 0 ? [0.6, 1, 1.15] : [0.84, 0.97, 0.9])[j]!); return; }
  const T = hard > 0 ? [0, 0.16, 0.8, 1] : [0, 0.3, 0.72, 1], K = hard > 0 ? [1, 1 + hard, 1 + hard * 0.92, 1] : [1, 1 + hard, 1 + hard * 0.8, 1], S = hard > 0 ? [0.5, 0.95, 1.05, 1.18] : [0.8, 0.95, 0.98, 0.86]; let y = 0; p.shell(x, z, 4, n, (j, a) => { const b = y0(a); y = b + (y1(a) - b) * T[j]!; return [f(a, y) * (1 + (K[j]! - 1) * seam(a)), y, ox(y), oz(y)]; }, (j) => ao(lerp(y0(0), y1(0), T[j]!)) * S[j]!);
}

/** 最粗的那一根（水线半径过三米三）：顶上挑得更宽、棕榈更大、缆绳和浮球也大一号，老远就认得出是它 */
const FAT = 3.3;
function stack(p: Pen, c: Rock, R: Rng, post: boolean) {
  const fat = post && c.r > FAT, { x, z, r } = c, h = c.h * (fat ? 1.16 : 1) /* 只是看着高一截，规则里还是海图上那个数：没东西碰得到那么高 */, seg = LITE ? 16 : post ? 26 : 30, pal = R.pick(SANDS), P = [R.range(0, TAU), R.range(0, TAU), R.range(0, TAU), R.range(0, 60)], la = R.range(0, TAU), ln = post ? R.range(0.06, 0.13) : 0.035, off = (y: number) => ln * Math.max(0, y - 2.8) ** 1.25, ox = (y: number) => Math.cos(la) * off(y), oz = (y: number) => Math.sin(la) * off(y);
  const lobe = (a: number, y: number, k: number) => 1 + k * (0.55 * Math.sin(2 * a + P[0]! + y * 0.12) + 0.4 * Math.sin(3 * a + P[1]! - y * 0.18) + 0.3 * Math.sin(5 * a + P[2]! + y * 0.3));
  // 水下的裙脚：贴着水面有一圈浅台，浪打上来就是一圈白沫；再往下融进深水
  const S = [[-12, 1.7], [-7, 1.5], [-4.2, 1.25], [-2.3, 0.95], [-1.1, 0.68], [-0.5, 0.46], [-0.22, 0.2], [0.1, 0]] as const; p.ink(DEEP, PART.rock); p.m[3] = 255; p.shell(x, z, S.length, seg, (j, a) => [(r + S[j]![1]!) * lobe(a, S[j]![0]!, lerp(0.012, 0.08, clamp(-S[j]![0]! / 5))), S[j]![0]!], (j) => lerp(0.6, 1, j / 7)); { const i0 = p.n - S.length * seg; for (let i = i0; i < p.n; i++) { const c2 = mixc(DEEP, mixc(pal[2]!, ALGAE, 0.35), smooth(-6, -0.6, p.pos[i * 3 + 1]!)), k = p.col[i * 3]! / DEEP[0]; for (let q = 0; q < 3; q++) p.col[i * 3 + q] = c2[q]! * k; } }
  // 半径随高度走：腰上接近正圆（绳子绕在那儿），往上像蘑菇一样挑出去再收一点
  const y0 = post ? 2.05 : 1.2, W = h - y0, k1 = R.range(0.9, 0.98), k2 = R.range(1.28, 1.5) * (fat ? 1.08 : 1), k3 = R.range(1.0, 1.18) * (fat ? 1.16 : 1), t2 = R.range(0.55, 0.72), b1 = R.range(0.98, 1.05), b2 = R.range(0.72, 0.88), at_ = (y: number) => clamp((y - y0) / W);
  const prof = (y: number) => { const t = at_(y); return post ? (t <= 0 ? 1 : t < 0.18 ? lerp(1, k1, smooth(0, 0.18, t)) : t < t2 ? lerp(k1, k2, smooth(0.18, t2, t)) : lerp(k2, k3, smooth(t2, 1, t))) : lerp(b1, b2, smooth(0.2, 1, t)); }, free = (y: number) => smooth(y0 - 0.3, y0 + 1.4, y);
  const rough = (a: number, y: number) => { const c1 = Math.cos(a), s1 = Math.sin(a); return (noise3(c1 * 1.7 + P[3]!, y * 0.42, s1 * 1.7) - 0.5) * 0.3 + (noise3(c1 * 4.3, y * 0.9 + P[3]!, s1 * 4.3) - 0.5) * 0.17; }, f = (a: number, y: number) => { const q = free(y); return r * prof(y) * lobe(a, y, lerp(0.01, 0.055, q)) * (1 + rough(a, y) * lerp(0.08, 1, q)); };
  const ao = (y: number) => (post ? lerp(0.7, 1, smooth(1.8, y0 + W * t2, y)) : lerp(0.86, 1, smooth(0.5, 3, y))), tilt = R.range(0.02, 0.07) * (post ? 1 : 0.7), ta = R.range(0, TAU), warp = (a: number, y: number) => { const q = free(y) * smooth(h + 0.1, h - 1.2, y); return y + q * (tilt * r * Math.cos(a - ta) + (noise3(Math.cos(a) * 1.3, y * 0.7 + P[3]!, Math.sin(a) * 1.3) - 0.5) * 0.5); };
  // 岩层：厚的软层夹着薄的硬层，颜色从脚下的赤陶往上亮成杏黄
  const cuts: { y: number; hard: number; c: C3 }[] = []; let y = 0.1; if (post) { cuts.push({ y: 0.1, hard: -0.01, c: pal[0]! }, { y: 0.74, hard: 0, c: pal[4]! }, { y: 1.32, hard: -0.01, c: pal[1]! }); y = 2.05; }
  for (let thin = R.chance(0.5); y < h - 0.25; thin = !thin) { const t = clamp((y - 0.1) / h), d = thin ? R.range(0.16, 0.42) : R.pick([0.5, 0.9, 1.5, 2.1]) * R.range(0.85, 1.15) * (post ? 0.85 : 1), g = t * 2.99, i = Math.min(2, Math.floor(g)); cuts.push({ y, hard: thin ? R.range(0.04, 0.085) : R.range(-0.045, -0.015), c: thin ? R.pick([pal[4]!, pal[4]!, pal[5]!]) : mixc(pal[i]!, pal[Math.min(3, i + 1)]!, clamp(g - i + R.range(-0.25, 0.25))) }); y += d; }
  cuts.forEach((q, i) => { const n = cuts[i + 1]?.y ?? h; p.ink(q.c, PART.rock, 0.06); const thin = q.hard > 0, sd = R.range(0, 50), seam = (a: number) => (thin ? smooth(0.36, 0.58, noise3(Math.cos(a) * 1.5 + sd, sd, Math.sin(a) * 1.5)) : 1), k0 = p.n; layer(p, x, z, seg, (a) => warp(a, q.y), (a) => warp(a, n), f, ox, oz, ao, q.hard, seam);
    if (thin) { const u = cuts[i - 1]?.c ?? q.c; for (let v = k0; v < p.n; v++) { const w = 1 - seam((((v - k0) % seg) / seg) * TAU); for (let m = 0; m < 3; m++) p.col[v * 3 + m]! *= lerp(1, u[m]! / q.c[m]!, w); } } }); // 薄层断断续续，才像石头，不像夹心蛋糕
  // 顶：草皮盖过边沿，往下垂一点
  const g = R.pick(GRASS), g2 = mixc(g, hex('#0E8F6A'), 0.45), rt = r * prof(h), X = x + ox(h), Z = z + oz(h), ds = [[1.0, -0.3], [1.06, -0.08], [0.98, 0.16], [0.7, 0.4], [0.36, 0.52], [0.001, 0.56]] as const, wob = (a: number) => f(a, h) / rt; p.ink(g, PART.leaf);
  p.shell(X, Z, ds.length, seg, (j, a) => [rt * ds[j]![0] * wob(a), h + ds[j]![1] - (j === 0 ? 0.55 * noise3(Math.cos(a) * 5 + P[1]!, 3, Math.sin(a) * 5) : 0) + (j > 1 ? (noise3(Math.cos(a) * 1.5 * j + P[2]!, 1, Math.sin(a) * 1.5) - 0.5) * 0.25 : 0)], (j) => [0.6, 0.95, 1.05, 1.1, 1.15, 1.15][j]!); { const i0 = p.n - ds.length * seg; for (let q = i0; q < p.n; q++) { const k = noise3(p.pos[q * 3]! * 0.7, 2, p.pos[q * 3 + 2]! * 0.7), c2 = mixc(g, g2, smooth(0.35, 0.7, k)); for (let w = 0; w < 3; w++) p.col[q * 3 + w]! *= c2[w]! / g[w]!; } }
  const spot = (m: number): [number, number] => { const a = R.range(0, TAU), q = Math.sqrt(R.next()) * rt * m; return [X + Math.cos(a) * q, Z + Math.sin(a) * q]; }, gy = h + 0.36;
  every(p, post ? 5 : 8, () => { const [a, b] = spot(0.86); tuft(p, a, gy - 0.15, b, R.range(0.5, 0.95), R.pick(GRASS), R); });
  for (let q = 0; q < (post ? 2 : 4); q++) { const [a, b] = spot(0.75), s = R.range(0.5, post ? 0.75 : 1.15) * (h < 4 ? 0.55 : 1); p.ink(R.chance(0.3) ? R.pick(BLOOM) : R.pick(LEAF), PART.leaf, 0.1); lump(p, a, gy, b, s, s * 0.8, s, R, { rough: 0.35, seg: 8, rings: 4 }); }
  every(p, post ? 4 : 6, () => { const [a, b] = spot(0.9); p.ink(R.pick(BLOOM), PART.leaf); lump(p, a, gy + 0.12, b, 0.17, 0.16, 0.17, R, { rough: 0, seg: 5, rings: 3 }); });
  const np = h < 4 ? 0 : post ? (r > 2.55 ? 2 : 1) : R.int(1, 2); for (let q = 0; q < np; q++) { const [a, b] = spot(0.45); palm(p, a, gy, b, R.range(2.6, post ? 3.8 : 4.6) * (q ? 0.75 : 1) * (fat ? 1.35 : 1), R); }
  if (post) moor(p, x, z, r * 0.97, 2.35, R, fat ? 1.5 : 1);
}
/** 腰上缠着一圈圈旧缆绳，挂一只彩色浮球：一看就知道绳子能绕上去 */
function moor(p: Pen, x: number, z: number, r: number, y: number, R: Rng, big = 1) {
  const n = LITE ? 14 : 22, turns = 3, a = hex('#FFF4DC'), b = R.pick([hex('#FF6B4A'), hex('#1FB8C9'), hex('#FF4F93')]), pts: V3[] = [], w = 0.125 * (big > 1 ? 1.35 : 1); for (let i = 0; i <= n * turns; i++) { const t = (i / n) * TAU, k = r + w * 0.75; pts.push([x + Math.cos(t) * k, y - 0.3 + (i / n) * (big > 1 ? 0.31 : 0.235), z + Math.sin(t) * k]); }
  p.ink(a, PART.still); p.tube(pts, pts.map(() => w), LITE ? 4 : 6, { m: (i) => { p.c = Math.floor(i / 2) % 2 ? a : b; } });
  // 浮球挂在朝镜头那一侧
  const q = -Math.PI / 2 + R.range(-0.5, 0.5), B = R.pick([['#FF3D7F', '#FFFFFF'], ['#FFC21F', '#FF6B2C'], ['#19C7D8', '#FFF2B0']]).map(hex), S = 0.46 * big, bx = x + Math.cos(q) * (r + S * 0.92), bz = z + Math.sin(q) * (r + S * 0.92), by = y + 0.02; p.ink(B[0]!, PART.still); p.shell(bx, bz, 9, 12, (j) => { const t = lerp(-Math.PI / 2, Math.PI / 2, j / 8); return [Math.max(0.001, Math.cos(t) * S), by + Math.sin(t) * S]; }, () => 1); { const i0 = p.n - 9 * 12; for (let i = i0; i < p.n; i++) if (Math.abs(p.pos[i * 3 + 1]! - by) < S * 0.42) for (let k = 0; k < 3; k++) p.col[i * 3 + k] = B[1]![k]!; }
  p.ink('#5B3A2A'); p.tube([[bx, by + S * 0.9, bz], [lerp(bx, x, 0.12), by + S + 0.2, lerp(bz, z, 0.12)], [lerp(bx, x, 0.22), by + S * 0.5, lerp(bz, z, 0.22)]], [0.07, 0.06, 0.06], 5);
  const q2 = q + 0.62, b2 = B[1]!; p.ink(b2); lump(p, x + Math.cos(q2) * (r + 0.32 * big), by - 0.02, z + Math.sin(q2) * (r + 0.32 * big), 0.27 * big, 0.27 * big, 0.27 * big, R, { rough: 0, seg: 9, rings: 7, full: true });
}
/** 两块礁石之间的碎石堆：一眼看出船挤不过去 */
function rubble(p: Pen, a: { x: number; z: number; r: number }, b: { x: number; z: number; r: number }, R: Rng, k = 1) {
  const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz), t0 = a.r / L, t1 = 1 - b.r / L, pal = R.pick(SANDS); for (let i = 0; i < 4; i++) { const t = lerp(t0, t1, i < 2 ? 0.5 : R.range(0.1, 0.9)), side = i === 0 ? 0.75 : i === 1 ? -0.8 : R.range(-1.9, 1.9), x = a.x + dx * t - (dz / L) * side, z = a.z + dz * t + (dx / L) * side, s = R.range(1.15, 1.75) * k; p.ink(R.pick(pal), PART.rock); lump(p, x, -0.6, z, s * 1.15, s * R.range(1.0, 1.55), s, R, { rough: 0.26, seg: 10, rings: 6, full: true }); if (i < 2 && R.chance(0.7)) tuft(p, x, -0.6 + s * 1.1, z, 0.55, R.pick(GRASS), R); }
}

/** 内湾的浅底、珊瑚礁：水色全靠它。礁顶刚没在水面下，外缘往下落进真正的海床里 */
function lagoon(p: Pen, reefs: readonly Reef[], depth: (x: number, z: number) => number, R: Rng) {
  const step = 1.5, U0 = -128, U1 = -26, V0 = -4, V1 = 96, nu = Math.round((U1 - U0) / step), nv = Math.round((V1 - V0) / step), H: number[] = [], C: C3[] = [], X: number[] = [], Z: number[] = [], E: number[] = [];
  const sand = hex('#FFF1C9'), lime = hex('#8FE7B0'), sea = hex('#1FA98A'), pink = hex('#FF9CB8');
  /** 越过礁盘两头多远：背对镜头的那边坡面看不见，颜色先淡掉，才不会露出一道硬边 */ const A = reefs[0], B = reefs[reefs.length - 1], along = (x: number, z: number, x0: number, z0: number, x1: number, z1: number) => ((x - x1) * (x1 - x0) + (z - z1) * (z1 - z0)) / Math.hypot(x1 - x0, z1 - z0), past = (x: number, z: number) => !A || !B ? -9 /* 正式游戏没有浅礁，只剩一片亮底子 */ : Math.max(along(x, z, A.x1, A.z1, A.x0, A.z0), along(x, z, B.x0, B.z0, B.x1, B.z1));
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const { x, z } = at(U0 + i * step, V0 + j * step), q = uv(x, z), D = Math.hypot(q.u - BAY.u, q.v - BAY.v), n = noise3(x * 0.09, 5, z * 0.09), n2 = noise3(x * 0.3, 9, z * 0.3), dep = depth(x, z); let rd = 99; for (const r of reefs) rd = Math.min(rd, seg(x, z, r.x0, r.z0, r.x1, r.z1)[0]); if (rd > 3) rd += (n - 0.5) * 9 * smooth(3, 9, rd);
    const floor = lerp(-1.75 - n * 1.1, -dep - 1.5, smooth(30, 46, D)), top = -0.32 - n2 * 0.3, out = smooth(31, 36, D), mound = lerp(top, lerp(-3, -dep - 1.5, out), smooth(2.3, lerp(6.5, 17, out), rd)); H.push(Math.max(floor, mound)); E.push(255 * Math.max(smooth(5, 15, rd) * smooth(31, 37, D), smooth(33, 41, D) * smooth(4, 12, rd), smooth(-1, 6, past(x, z)) * smooth(31, 35, D))); X.push(x); Z.push(z);
    let c = mixc(sand, lime, lerp(0.35, 1, smooth(0.35, 0.65, n))); c = mixc(c, sea, smooth(0.62, 0.74, n2 * 0.6 + n * 0.4) * 0.8); if (rd < 6) c = mixc(c, mixc(sand, n2 > 0.55 ? pink : lime, 0.55), smooth(6, 2.5, rd)); C.push(c);
  }
  const W = nu + 1, h = (i: number, j: number) => H[clamp(j, 0, nv) * W + clamp(i, 0, nu)]!, i0 = p.n; p.ink(sand, PART.bed); p.m[3] = 255;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const k = j * W + i, du = (h(i + 1, j) - h(i - 1, j)) / (2 * step), dv = (h(i, j + 1) - h(i, j - 1)) / (2 * step), l = 1 / Math.hypot(du, 1, dv); p.c = C[k]!; p.m[2] = E[k]!; p.v(X[k]!, H[k]!, Z[k]!, du * l, l, -dv * l, 0, 0); } // u 是 -x，v 是 +z
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * W + i, q = [a, a + 1, a + W + 1, a + W]; if (q.every((k) => H[k]! < -depth(X[k]!, Z[k]!) - 0.2)) continue; p.quadI(i0 + a, i0 + a + 1, i0 + a + W + 1, i0 + a + W); }
  // 礁上的珊瑚头与露头的石头
  p.m[2] = 0;
  for (const r of reefs) { const L = Math.hypot(r.x1 - r.x0, r.z1 - r.z0), nx = -(r.z1 - r.z0) / L, nz = (r.x1 - r.x0) / L; for (let i = 0; i < 46; i++) { const t = R.next(), d = R.range(-3.6, 3.6), x = lerp(r.x0, r.x1, t) + nx * d, z = lerp(r.z0, r.z1, t) + nz * d, s = R.range(0.45, 1.05); p.ink(R.pick(CORAL), PART.bed, 0.1); lump(p, x, -0.62 - Math.max(0, Math.abs(d) - 2.2) * 0.55, z, s, s * R.range(0.35, 0.6), s * R.range(0.7, 1), R, { rough: 0.2, seg: 8, rings: 4 }); }
    for (let i = 0; i < 9; i++) { const t = (i + R.range(0.15, 0.85)) / 9, d = R.range(-2.2, 2.2), x = lerp(r.x0, r.x1, t) + nx * d, z = lerp(r.z0, r.z1, t) + nz * d, s = R.range(0.55, 1.05); p.ink(R.pick(R.pick(SANDS)), PART.bed); lump(p, x, -0.75, z, s * 1.2, 0.75 + R.range(0.22, 0.5), s, R, { rough: 0.24, seg: 9, rings: 5, full: true }); } }
  for (let i = 0; i < 70; i++) { const a = R.range(0, TAU), q = Math.sqrt(R.next()) * 27, w = at(BAY.u + Math.cos(a) * q, BAY.v + Math.sin(a) * q), s = R.range(0.4, 1.3), n = noise3(w.x * 0.09, 5, w.z * 0.09); p.ink(R.pick(CORAL), PART.bed, 0.12); lump(p, w.x, -1.85 - n * 1.1, w.z, s, s * R.range(0.4, 0.75), s, R, { rough: 0.24, seg: 8, rings: 4 }); }
}

const FP = /* glsl */ `
uniform vec4 uSee[2]; uniform float uMelt;
float rh_(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float rn_(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(rh_(i), rh_(i + vec3(1, 0, 0)), f.x), mix(rh_(i + vec3(0, 1, 0)), rh_(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(rh_(i + vec3(0, 0, 1)), rh_(i + vec3(1, 0, 1)), f.x), mix(rh_(i + vec3(0, 1, 1)), rh_(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`;
const F = /* glsl */ `
if (vWp.y > 0.4 && max((1.0 - smoothstep(11.0, 18.0, distance(vWp, uCam) * uMelt)) * 0.94, (1.0 - smoothstep(16.0, 27.0, distance(vWp, uCam) * uMelt)) * 0.72 * smoothstep(1.6, 6.0, vWp.y)) > fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard; // 贴到镜头跟前的柱顶也透开，不糊住半个画面
if (vWp.y > 0.4) for (int i = 0; i < 2; i++) { vec4 s_ = uSee[i]; if (s_.w <= 0.0) continue; vec3 a_ = s_.xyz - uCam, b_ = vWp - uCam; float L_ = length(a_), t_ = dot(b_, a_) / L_; if (t_ > L_ - 1.2) continue; float d_ = length(b_ - a_ * (t_ / L_)) * L_ / max(t_, 1.0); // 挡在镜头与船、鱼之间的那一块透出来
  if ((1.0 - smoothstep(s_.w * 0.7, s_.w * 1.25, d_)) * 0.8 > fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard; }
int k_ = int(vPt.x + 0.5); if (k_ == ${PART.rock}) { float n_ = rn_(vWp * vec3(0.9, 1.4, 0.9)), g_ = rn_(vWp * vec3(1.7, 5.5, 1.7)), y_ = vWp.y + (n_ - 0.5) * 0.55; float v_ = rn_(vec3(vWp.x * 1.25, vWp.y * 0.42, vWp.z * 1.25)); diffuseColor.rgb *= (0.76 + 0.3 * g_ + 0.2 * n_) * mix(0.8, 1.0, smoothstep(0.03, 0.2, abs(v_ - 0.5) + 0.1 * g_)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.12, 0.86, 0.95), smoothstep(0.5, 0.8, v_));
  float al_ = 1.0 - smoothstep(0.22, 0.62, y_), wt_ = 1.0 - smoothstep(0.5, 1.1, y_); diffuseColor.rgb *= mix(1.0, 0.74, wt_); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.23, 0.12) * (0.6 + 0.9 * g_), al_ * 0.8 * smoothstep(-2.5, -0.2, vWp.y)); roughnessFactor = mix(roughnessFactor, 0.32, wt_);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.86, 0.74), smoothstep(0.62, 0.7, g_) * (1.0 - smoothstep(0.1, 0.32, abs(y_ - 0.72))) * 0.6); } // 藤壶
else if (k_ == ${PART.bed}) { diffuseColor.rgb *= 0.86 + 0.28 * rn_(vWp * 1.3);
  if (vWp.y < -0.05) { // 湾底隔着水看，用不着整套物理光照：太阳、焦散、天光、背光补色自己算完就走，内湾里这一层占大半个屏
    vec3 n_ = normalize((vec4(normalize(vNormal), 0.0) * viewMatrix).xyz); float v_ = sunVis(vWp, n_), c_ = max(dot(n_, uSunDir), 0.0), r_ = 1.0 - max(dot(n_, normalize(uCam - vWp)), 0.0);
    gl_FragColor = vec4(diffuseColor.rgb * (uSunCol * (c_ * v_ * caustics(vWp) * 0.31831) + uSkyAmb * (vec3(1.0, 0.98, 0.72) + (1.0 - v_ * c_) * mix(vec3(0.62, 0.4, 0.62), vec3(0.34, 0.36, 0.42), n_.y * 0.5 + 0.5))) + uSkyAmb * (r_ * r_ * r_ * 0.4 + 0.01), 1.0 - uMask); // 环境贴图朝天那半边没有平均天光那么蓝，这里照着调过
    ${SINK} return; } }`;

/** 石头掺一半面片法线：凿出来的硬棱 */
const FACET = /* glsl */ `if (int(vPt.x + 0.5) == ${PART.rock}) { vec3 f_ = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); normal = normalize(mix(normal, dot(f_, normal) < 0.0 ? -f_ : f_, 0.5)); }`;

/** 水道口下沿的两块正挡在镜头与小船之间：只画两米多高，绳子照样绕得上 */
const LOW = new Set([11, 12]);
export class Rocks {
  readonly see = [new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(0, 0, 0, 0)]; /** 石头离镜头多近开始透开：1 是跟船的高镜头用的（十几米），船边、岸上那些低镜头本来就凑得近，给 3，五六米以内才透 */ readonly melt = { value: 1 }; private g = new THREE.Group(); private part: THREE.Mesh[] = []; private lite: boolean | null = null;
  constructor(st: Stage, private rocks: readonly Rock[], private reefs: readonly Reef[]) {
    const mat = paint({ caustics: true, react: 0, vert: SWAY, fragPars: FP, frag: F, normal: FACET, uniforms: { uSee: { value: this.see }, uMelt: this.melt } });
    for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.BufferGeometry(), mat); m.castShadow = i !== 1; /* 湾底全在水下，影子投不到哪儿去 */ m.receiveShadow = true; m.userData.cast = 'far'; m.matrixAutoUpdate = false; m.renderOrder = i === 1 ? 2 : 1; this.part.push(m); this.g.add(m); }
    const fit = () => { const l = st.engine.q.level === 'low'; if (l === this.lite) return; this.lite = l; this.build(l, st.depthAt).forEach((p, i) => { const m = this.part[i]!; m.geometry.dispose(); m.geometry = p.pack(); }); }; fit(); st.engine.onQuality(fit); st.engine.scene.add(this.g);
  }
  private k = 0;
  /** 每帧：礁柱挡住船或钩上的鱼时，那一块透出来 */
  look(s: SeaState, dt: number) { const [a, b] = this.see as [THREE.Vector4, THREE.Vector4], f = s.hooked; a.set(s.boat.x, s.boat.y + 1, s.boat.z, 3); this.k += ((f ? 1 : 0) - this.k) * (1 - Math.exp(-6 * dt)); if (f) b.set(f.x, Math.max(0, f.y) + 0.3, f.z, 0); b.w = this.k * 2.6; }
  /** 内湾一圈礁石、湾底、外头的柱子 */
  private build(lite: boolean, depth: (x: number, z: number) => number): Pen[] {
    LITE = lite; const R = new Rng(77), bay = new Pen(R.fork('a')), far = new Pen(R.fork('b')), bed = new Pen(1), ring: Rock[] = [], { rocks, reefs } = this; for (const c of rocks) { const post = c.r < 3.5 && c.tall, home = uv(c.x, c.z).u < -10; if (!post) ring.push(c); stack(home ? bay : far, LOW.has(rocks.indexOf(c)) ? { ...c, h: Math.min(c.h, 2.3) } : c, R.fork(Math.round(c.x * 7 + c.z)), post); }
    const cap = (x: number, z: number, r: number) => ({ x, z, r }); for (let i = 1; i < ring.length; i++) { const a = ring[i - 1]!, b = ring[i]!; if (Math.hypot(a.x - b.x, a.z - b.z) < a.r + b.r + 2.6) rubble(bay, a, b, R); }
    for (const r of reefs) for (const [x, z] of [[r.x0, r.z0], [r.x1, r.z1]] as const) { let best: Rock | null = null, bd = 9e9; for (const c of ring) { const d = Math.hypot(c.x - x, c.z - z) - c.r - r.r; if (d < bd) { bd = d; best = c; } } if (best && bd < 3) rubble(bay, best, cap(x, z, r.r * 0.6), R, 0.8); }
    lagoon(bed, reefs, depth, R); LITE = false; return [bay, bed, far];
  }
}
