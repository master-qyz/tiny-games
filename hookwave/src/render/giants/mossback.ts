// Mossback：背上是玩家停过船的那座岛——伞树、三角梅、Odile 的彩色小屋与灯；层理砂岩的蘑菇柱是背棘，环礁是壳沿。
// 远看是一座岛，掀起来才看见底下绿松石色的壳壁：四百米长的一排均衡器条，跟着拍子跳，水帘从上头挂下来；最后是那只眼睛。
import * as THREE from 'three';
import type { FightState } from '../../sim/fight/api';
import { bodyPoint, type P3 } from '../../sim/giants/kit';
import { FUYU, fuyuLane } from '../../sim/giants/mossback';
import { clamp } from '../../core/math';
import { hash2 } from '../../core/rng';
import type { CameraHint, GiantView, ViewDeps } from '../api';
import type { FrameInfo } from '../engine';
import { LAYER, U, setLayer } from '../shared';
import { Props, dropMesh } from './props';
import { Birds, Cam, Eyeball, Falls, fbm, flesh, Follow, Halos, makeWay, hide, Isle, mix, mixc, Mold, overBoat, pose, Puffs, ridge, sstep, Swells, v3, type Dab, type V3 } from './kit';

const LANE = FUYU.lane, TAU = Math.PI * 2, HX = FUYU.half, HZ = 214, ROCK: V3 = [0.5, 0.165, 0.085], PALE: V3 = [0.56, 0.4, 0.24], DEEP: V3 = [0.27, 0.05, 0.028], SAND: V3 = [0.55, 0.42, 0.3];
/** 壳与皮：绿松石底、柠檬黄与珊瑚色的块；层理砂岩一层一色，四到九米一层，层面微微起伏 */
const TEAL: V3 = [0.012, 0.2, 0.2], AQUA: V3 = [0.03, 0.42, 0.36], LIME: V3 = [0.5, 0.56, 0.06], HOT: V3 = [0.72, 0.1, 0.09];
const strata = (x: number, y: number, z: number): V3 => { const w = (y + 5 * (fbm(x * 0.022, 0.4, z * 0.022, 2, 31) - 0.5) + 60) / 6.4, i = Math.floor(w), f = w - i, pick = (k: number): V3 => { const r = hash2(k, 7, 3); return r < 0.42 ? ROCK : r < 0.74 ? PALE : r < 0.9 ? DEEP : HOT; }; return mixc(pick(i), pick(i + 1), sstep(0.86, 1, f)); };
/** 主山与几处山包：[x, z, 半径, 高]。坡要缓，林子才长得住；陡的都交给石峰 */
const HILLS: [number, number, number, number][] = [[34, 24, 96, 58], [26, -66, 62, 34], [38, 108, 64, 36], [-14, 74, 40, 24]];
interface Thorn { x: number; z: number; h: number; r: number; lean: number; sd: number; q: number }
const sup = (x: number, z: number, a: number, b: number, p = 2.5) => Math.pow(Math.pow(Math.abs(x) / a, p) + Math.pow(Math.abs(z) / b, p), 1 / p);
const laneD = (x: number, z: number) => { let m = 1e9; for (let i = 1; i < LANE.length; i++) { const [ax, az] = LANE[i - 1]!, dx = LANE[i]![0] - ax, dz = LANE[i]![1] - az, k = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)); m = Math.min(m, Math.hypot(x - ax - dx * k, z - az - dz * k)); } return m; };
/** 背面高度（局部米）。外圈是环礁，里面一圈水道，再里面是山 */
export function top(x: number, z: number): number {
  const e = sup(x, z, HX, HZ), n = fbm(x * 0.03, 1.7, z * 0.03, 3, 5) - 0.5, ei = sup(x - 20, z + 2, 104 + 26 * n, 170 + 30 * n, 2.3); let h = -7 + 3 * n;
  const rim = sstep(0.9, 0.96, e + n * 0.03) * (1 - sstep(0.995, 1.03, e)), gap = fbm(x * 0.045 + 9, 0, z * 0.045, 2, 8); h = Math.max(h, mix(-7, 1.2 + 14 * Math.max(0, gap - 0.42), rim));
  if (ei < 1.12) { let m = mix(-7, 3.4 + 3 * n, sstep(1.1, 0.88, ei)) + sstep(0.95, 0.55, ei) * 8, a = 0; for (const [px, pz, r, ph] of HILLS) { const d = Math.hypot(x - px, z - pz) / r + n * 0.35; if (d < 1) a = Math.max(a, ph * Math.pow(1 - d * d, 1.35)); } m += a * (0.8 + 0.4 * fbm(x * 0.05, 0, z * 0.05, 3, 21)); h = Math.max(h, m); }
  { const l = laneD(x, z); if (l < 34) h = Math.min(h, mix(-9, h, sstep(18, 34, l))); } // 水道里没有礁：看得见的石头才是要躲的
  { const d = Math.hypot(x + 76, z - 34); if (d < 36) h = mix(h, 2.2, sstep(36, 27, d)); } // 渔村台地
  return h;
}
/** 所有石峰：左舷四座大的、水道两侧的、环礁上的，和中脊一排——远看就是一条鱼的背棘 */
const THORNS: Thorn[] = (() => {
  const T: Thorn[] = FUYU.spines.map((s, i) => ({ x: s.x, z: s.z, h: s.h, r: s.r, lean: 0.1, sd: i * 3.7, q: 1 })); fuyuLane().forEach((o, i) => T.push({ x: o.x, z: o.z, h: o.h, r: o.r * 0.95, lean: 0.08, sd: i * 1.9 + 20, q: 0.6 }));
  for (let i = 0; i < 8; i++) { const u = i / 7, z = -168 + u * 344, k = Math.sin(Math.PI * (0.14 + 0.78 * u)), x = 34 + Math.sin(i * 2.4) * 9; T.push({ x, z, h: top(x, z) + 22 + 58 * k, r: 8 + 8 * k, lean: 0.2, sd: i * 5.3 + 50, q: 0.8 }); }
  for (let i = 0; i < 12; i++) { const a = -1.3 + i * 0.4 + (i > 6 ? 0.5 : 0), k0 = 0.965 / sup(Math.cos(a), Math.sin(a), HX, HZ), x = Math.cos(a) * k0, z = Math.sin(a) * k0; if (x > -60) T.push({ x, z, h: 24 + ((i * 7) % 5) * 9, r: 6 + (i % 3) * 1.8, lean: 0.1, sd: i + 90, q: 0.5 }); } return T;
})();
/** Odile 住的那根柱子（四根部位柱里第二高的），树不长到她屋顶上 */
const HOME = THORNS.slice(0, FUYU.spines.length).sort((a, b) => a.h - b.h)[Math.floor(FUYU.spines.length / 2)]!;
/** 柱顶中心（跟 thorn 的弯法一致） */
const tip = (t: Thorn): V3 => { const y0 = Math.min(-13, top(t.x, t.z) - 10); return [t.x + t.lean * t.r * 0.6 * Math.sin(t.sd + 2.4), t.h - 0.3, t.z + t.lean * (t.h - y0) * 0.6]; };
/** Odile 的家：柱顶一座粉墙青瓦（铁皮）的小屋，和一根晾着七床花被子的绳子。它四十年没下过潜，就是怕打湿这些被子 */
function odile(): Props {
  const P = new Props(), S = THORNS.slice(0, FUYU.spines.length).sort((a, b) => a.h - b.h), H = HOME, [x, y, z] = tip(H), k = Math.min(1.5, H.r / 11), at = (a: number, b: number, c: number): V3 => [x + a * k, y + b * k, z + c * k], sz = (a: number, b: number, c: number): V3 => [a * k, b * k, c * k], PINKW: V3 = [0.8, 0.22, 0.36], TIN: V3 = [0.03, 0.42, 0.46], CREAM: V3 = [0.78, 0.7, 0.5], WOOD: V3 = [0.4, 0.2, 0.08], LIT: V3 = [4.5, 2.7, 0.9];
  P.box(at(0, 0.5, 0), sz(17, 1, 15), { c: WOOD }); P.box(at(1, 4.6, 0), sz(9, 7.4, 10), { c: PINKW }); P.box(at(-6, 3, 1.5), sz(5.5, 4.4, 6.5), { c: [0.85, 0.55, 0.05] });
  for (const sd of [-1, 1]) P.box(at(1 + sd * 2.9, 10, 0), sz(7.4, 0.5, 11.6), { c: TIN }, [0, 0, -sd * 0.72]); P.put(new THREE.CylinderGeometry(4.9 * k, 4.9 * k, 9.8 * k, 3, 1).rotateX(Math.PI / 2).scale(0.98, 0.8, 1), { p: at(1, 9.0, 0) }, { c: PINKW }); P.box(at(-6, 5.6, 1.5), sz(6.4, 0.4, 7.4), { c: CREAM }, [0, 0, 0.14]);
  for (const q of [-2.6, 2.6]) { P.box(at(-3.55, 5, q), sz(0.25, 2.6, 2), { c: WOOD, glow: LIT }); P.box(at(-3.6, 3.5, q), sz(0.7, 0.35, 2.5), { c: CREAM }); } P.box(at(-8.8, 3.2, 1.5), sz(0.25, 2, 3), { c: WOOD, glow: LIT }); P.put(new THREE.CylinderGeometry(1.2 * k, 1.2 * k, 0.3 * k, 18).rotateZ(Math.PI / 2), { p: at(-3.6, 8.9, 0) }, { c: CREAM, glow: LIT });
  P.rod(at(4, 9, 3), at(4, 14, 3), 0.8 * k, { c: CREAM }); P.rod(at(2, 12, -3), at(2, 18, -3), 0.16 * k, { c: CREAM }); P.put(new THREE.SphereGeometry(1.8 * k, 16, 6, 0, TAU, 0, 1.1).rotateZ(1.1), { p: at(0.8, 15.5, -3) }, { c: CREAM }); P.ball(at(2, 18.2, -3), 0.35 * k, { c: CREAM, glow: [8, 0.6, 0.5], band: 1 });
  // 晾衣绳拉到隔壁那根柱子
  const N = S.filter((t) => t !== H).sort((a, b) => Math.abs(a.z - H.z) - Math.abs(b.z - H.z))[0]!, e = tip(N), a: V3 = at(-3, 9, 0), b: V3 = [e[0], e[1] + 7, e[2]], sag = Math.hypot(a[0] - b[0], a[2] - b[2]) * 0.07, Q: V3[] = [[0.85, 0.1, 0.3], [0.9, 0.62, 0.04], [0.03, 0.5, 0.58], [0.8, 0.78, 0.72], [0.5, 0.12, 0.7], [0.92, 0.3, 0.06], [0.2, 0.62, 0.12]]; P.rod([e[0], e[1] - 0.5, e[2]], b, 0.35 * k, { c: WOOD });
  let o: V3 = a; P.string(a, b, sag, 26, (p, i, dir) => { if (i) P.rod(o, p, 0.09 * k, { c: CREAM }, undefined, 5); o = p; const j = (i - 4) / 3; if (Number.isInteger(j) && j >= 0 && j < 7) { const c = Q[j]!, w = 5.2 * k, h = 6.4 * k; P.box([p[0], p[1] - h / 2 - 0.1, p[2]], [0.16 * k, h, w], { c }, [0, dir, 0.05 * Math.sin(i * 2)]); for (const u of [-1, 0, 1]) for (const v of [-1, 0, 1]) if ((u + v) % 2 === 0) P.box([p[0] + Math.sin(dir) * u * w * 0.3, p[1] - h / 2 - 0.1 + v * h * 0.3, p[2] + Math.cos(dir) * u * w * 0.3], [0.24 * k, h * 0.24, w * 0.24], { c: Q[(j + 3 + Math.abs(u) * 2) % 7]! }, [0, dir, 0.05 * Math.sin(i * 2)]); } });
  bulbs(P, at(-8, 6, -4), [b[0], b[1] - 2, b[2]], sag * 1.5, 22, 0.42 * k); return P;
}
const bulbs = (P: Props, a: V3, b: V3, sag: number, n: number, r: number) => P.string(a, b, sag, n, (p, i) => { P.ball(p, r, { c: [0.8, 0.8, 0.8], glow: ([[5, 1.1, 2.6], [5, 3.2, 0.8], [0.6, 3.8, 4.6]] as V3[])[i % 3]!, band: 1 + (i % 4) }, [1, 1, 1], 7); });
/** 给林子用的地面：石峰顶也算地，松树和藤都长得上去 */
const ground = (x: number, z: number) => { if (sup(x, z, HX, HZ) > 1.08) return -13; const clear = laneD(x, z) < 25; let h = clear || sup(x, z, HX, HZ) > 1.01 ? -13 : top(x, z); for (const t of THORNS) { if (t === HOME) continue; const dx = (x - t.x) / 0.82, dz = (z - t.z - t.lean * (t.h + 13) * 0.93) / 1.1, d = Math.hypot(dx, dz) / t.r; if (d < 0.8) h = Math.max(h, t.h * (0.985 - 0.09 * d * d)); } return h; };
/** 一根砂岩柱：层层叠着，腰细、顶平、往外挑，像叠歪的松饼 */
function thorn(m: Mold, t: Thorn) {
  const { x, z, r, lean, sd } = t, y0 = Math.min(-13, top(x, z) - 10), h = t.h - y0, nv = Math.round(16 + 20 * t.q), nu = Math.round(20 + 26 * t.q), big = 1.18 + 0.3 * hash2(sd * 10, 1, 4), w0 = 0.45 + 0.12 * hash2(sd * 10, 2, 4);
  m.grid(nu, nv, (u0, v, o) => { const u = u0 < 0.94 ? u0 / 0.94 : 1, a = v * TAU, yy = u * h, wy = yy + y0, ca = Math.cos(a), sa = Math.sin(a), foot = 0.42 * Math.exp(-Math.max(0, wy + 2) * 0.12), waist = 1 - 0.3 * Math.exp(-(((u - w0) / 0.2) ** 2)), cap = mix(1, big, sstep(0.72, 0.9, u)) * (1 - 0.1 * sstep(0.965, 1, u)), lid = u0 > 0.94 ? 1 - (u0 - 0.94) / 0.06 : 1, ly = Math.floor((wy + 60) / 6.4), st = 0.13 * (hash2(ly, Math.floor(sd * 7), 9) - 0.5), n = fbm(ca * 1.6 + sd, wy * 0.02, sa * 1.6, 3, 12) - 0.5, k = r * (waist * cap + foot + st + n * 0.5) * lid;
    o.set(x + ca * k * 0.86 + lean * r * 0.6 * Math.sin(sd + u * 2.4), wy + (u0 > 0.94 ? (1 - lid) * r * 0.05 : 0), z + sa * k * 1.08 + lean * h * u * u * 0.6); }, (p, u) => ({ c: u > 0.95 ? PALE : strata(p.x, p.y, p.z), plate: 0.1, moss: u > 0.93 ? 2.2 : 0.3, wet: 0.3 * (1 - sstep(0, 9, p.y)) } satisfies Dab), { wrap: true, flip: true });
}
function island(lv: number): THREE.BufferGeometry {
  const m = new Mold(), nu = Math.round(104 * lv), nv = Math.round(216 * lv), R = 0.72;
  m.grid(nu, nv, (s, v, o) => {
    const a = v * TAU, cx = Math.cos(a), cz = Math.sin(a), k0 = 1 / sup(cx, cz, HX, HZ); if (s <= R) { const e = Math.pow(s / R, 0.86), x = cx * k0 * e, z = cz * k0 * e; o.set(x, top(x, z), z); return; }
    const q = (s - R) / (1 - R), w = 1 + 0.025 * Math.sin(Math.min(q * 9, Math.PI)) - 0.14 * sstep(0.08, 0.3, q) + 0.06 * sstep(0.3, 0.6, q) - 0.5 * sstep(0.62, 1, q), y0 = 1.2 - 66 * Math.pow(q, 0.9), l = laneD(cx * k0, cz * k0), y = l < 34 ? Math.min(y0, mix(-9 - 20 * q, y0, sstep(18, 34, l))) : y0, n = fbm(cx * 5, y * 0.06, cz * 5, 3, 13) - 0.5; o.set(cx * k0 * w * (1 + n * 0.05), y, cz * k0 * w * (1 + n * 0.05));
  }, (p, s) => { const n = fbm(p.x * 0.05, p.y * 0.05, p.z * 0.05, 3, 4); if (s > R) { const q = (s - R) / (1 - R); return { c: mixc(mixc(strata(p.x, p.y, p.z), TEAL, sstep(0.03, 0.12, q)), AQUA, sstep(0.52, 0.72, n) * 0.8), plate: 0.8, moss: 0.4 * (1 - q), wet: 0.55, glow: sstep(0.1, 0.18, q) }; } const beach = sstep(4.2, 2.4, p.y) * sstep(-3, 1, p.y); return { c: mixc(mixc(strata(p.x, p.y, p.z), PALE, sstep(0.5, 0.75, n) * 0.4), SAND, beach * 0.9), plate: 0.25 * (1 - beach), moss: p.y > 3 ? 1.5 : 0.3, wet: sstep(2.5, 0.5, p.y) * 0.7 }; }, { wrap: true, flip: true });
  for (const t of THORNS) thorn(m, t); return m.build();
}
/** 鳍：从肩关节伸向 -x 的一整片厚革，前缘一排骨节 */
function fin(len: number, chord: number, sd: number): THREE.BufferGeometry {
  const m = new Mold(); m.grid(46, 40, (u, v, o) => { const a = v * TAU, c = Math.cos(a), s = Math.sin(a), w = chord * (0.62 + 0.55 * Math.sin(Math.min(1, u * 1.25) * Math.PI * 0.62)) * Math.pow(1 - Math.pow(u, 3.2), 0.55), th = mix(15, 2.2, Math.pow(u, 0.6)) * (1 + 0.35 * Math.max(0, -c)) * Math.pow(1 - Math.pow(u, 6), 0.5), kn = 1 + 0.12 * Math.max(0, Math.sin(u * 34)) * Math.max(0, -c - 0.4), n = fbm(u * 6, c * 2 + sd, s * 2, 3, 3) - 0.5; o.set(-u * len, s * th * kn * 0.5 + n * 2.4, c * w * 0.5 * kn + u * u * len * 0.34 + (c > 0 ? Math.sin(u * 40) * 1.2 * u : 0)); }, (p, u, v) => { const n = fbm(p.x * 0.06, sd, p.z * 0.06, 3, 9); const cell = sstep(0.5, 0.62, fbm(p.x * 0.045 + 7, sd, p.z * 0.045, 2, 19)); return { c: Math.sin(v * TAU) < -0.1 ? [0.62, 0.42, 0.2] : mixc(mixc(TEAL, AQUA, sstep(0.42, 0.72, n)), HOT, cell * 0.85), plate: 0.6, moss: 0, wet: 0.5, glow: Math.sin(v * TAU) < 0 ? 0 : 1 - cell }; }, { wrap: true, flip: true }); return m.build();
}
/** 头：钝吻、厚眉、一道长长的嘴缝。原点在颈根，-z 朝前 */
const NECK: V3 = [0, -8, -186], EYE_IN = 2.4, EYE_YAW = -0.22;
function head(): THREE.BufferGeometry {
  const m = new Mold(), W = (t: number) => 47 * Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, t - 0.3) / 0.7, 2.6)), 0.55) * (0.94 + 0.12 * Math.sin(t * 5)), Hh = (t: number) => mix(30, 25, t) * Math.pow(Math.max(0, 1 - Math.pow(t, 4.5)), 0.5);
  m.grid(76, 84, (u, v, o) => { const t = 1 - Math.pow(1 - u, 1.25), a = v * TAU, c = Math.cos(a), s = Math.sin(a), sg = (k: number, p: number) => Math.sign(k) * Math.pow(Math.abs(k), p), x = sg(c, 0.8) * W(t); let y = sg(s, 0.85) * Hh(t), z = -t * 122, n = ridge(x * 0.035, y * 0.05, z * 0.03, 4, 6) - 0.45; const by = Math.exp(-(((t - 0.72) / 0.13) ** 2)) * Math.exp(-(((s - 0.62) / 0.3) ** 2)), so = Math.exp(-(((t - 0.735) / 0.075) ** 2) - ((s - 0.22) / 0.2) ** 2), mo = Math.exp(-(((s + 0.28 + 0.12 * Math.sin(t * 6)) / 0.055) ** 2)) * sstep(0.35, 0.55, t); let k = 1 + 0.05 * n + 0.13 * by - 0.1 * so - 0.075 * mo; y += by * 4; o.set(x * k, y * k + 4 * t, z * (1 + 0.02 * n)); },
    (p, u, v) => { const s = Math.sin(v * TAU), n = fbm(p.x * 0.07, p.y * 0.07, p.z * 0.07, 3, 14), bel = sstep(-0.05, -0.5, s); const cell = sstep(0.52, 0.62, fbm(p.x * 0.05 + 3, p.y * 0.05, p.z * 0.05, 2, 23)); return { c: mixc(mixc(mixc(TEAL, AQUA, sstep(0.4, 0.7, n)), cell > 0 && s > 0.45 ? HOT : LIME, cell * 0.85 * (1 - bel)), [0.66, 0.46, 0.22], bel * 0.95), plate: 0.7, moss: 0.5 * sstep(0.35, 0.9, s), wet: 0.45, glow: (1 - bel) * (1 - cell) }; }, { wrap: true, flip: true });
  const R = (i: number, k: number) => fbm(i * 3.7, k * 9.1, 2, 1, 44); for (let i = 0; i < 26; i++) { const t = 0.25 + 0.62 * R(i, 1), a = 0.35 + 2.4 * R(i, 2), x = Math.cos(a) * W(t) * 0.98, y = Math.sin(a) * Hh(t) + 4 * t, r = 1.2 + 2.4 * R(i, 3); m.grid(5, 9, (u, v, o) => o.set(x + Math.cos(v * TAU) * r * (1 - u * 0.55), y - 1 + u * r * 1.2, -t * 122 + Math.sin(v * TAU) * r * (1 - u * 0.55)), () => ({ c: i % 3 ? [0.72, 0.16, 0.12] : [0.7, 0.5, 0.1], plate: 0.3, wet: 0.3, moss: 0 }), { wrap: true, flip: true }); }
  const e = FUYU.eye, E: V3 = [e.x + EYE_IN - NECK[0], e.y - NECK[1], e.z - NECK[2]], nx = -Math.cos(EYE_YAW), nz = Math.sin(EYE_YAW); // 一层压一层的眼皮，把眼球嵌进肉里
  for (const [k, off, w, top] of [[0.99, 0.36, 1.15, 1.5], [1.27, 0.2, 1.5, 1.1], [1.62, -0.06, 1.7, 0.9], [2, -0.36, 1.6, 0.6]] as const) m.tube(Array.from({ length: 27 }, (_, j) => { const a = (j / 24) * TAU, up = Math.sin(a), R = e.r * k * (1 + 0.05 * Math.sin(a * 5 + k * 9)), h = Math.cos(a) * R * 1.12, o = e.r * (off + 0.1 * Math.max(0, up)); return [E[0] + nx * o - nz * h, E[1] + up * R * 0.93, E[2] + nz * o + nx * h] as V3; }), (t) => { const up = Math.sin(t * (26 / 24) * TAU); return w * (1 + top * 0.55 * Math.max(0, up)) * (0.9 + 0.12 * Math.sin(t * 40 + k * 5)); }, 7, () => ({ c: k < 1.1 ? [0.62, 0.1, 0.16] : [0.02, 0.26, 0.25], plate: 0.4, moss: 0, wet: 0.5 }), 3);
  return m.build();
}
const P: P3 = { x: 0, y: 0, z: 0 };

export function fuyuView(d: ViewDeps): GiantView {
  const { engine, ocean, sky } = d, lv = engine.q.level === 'low' ? 0.62 : engine.q.level === 'mid' ? 0.85 : 1, root = new THREE.Group(), body = new THREE.Group(), sw = new Swells(ocean), cam = new Cam(ocean), fo = new Follow(), back = makeWay(d, 'mossback_isle'); engine.scene.add(root); root.add(body);
  const rock = hide({ size: [52, 11, 2.2], bump: [0.7, 0.62, 0.5], ys: 2.2, moss: [0.06, 0.165, 0.018], neon: { kind: 'eq', a: [0.5, 4.2, 0.5], b: [5, 0.5, 2.6], size: 9, base: -58, amp: 52 } }), skin = hide({ size: [40, 9, 1.7], bump: [0.6, 0.8, 0.5], rough: 0.46, moss: [0.05, 0.14, 0.02], sheen: [0.1, 0.5, 0.45], neon: { kind: 'dots', a: [0.4, 3.6, 2.8], b: [4.2, 0.6, 2.4], size: 7 } });
  const mk = (g: THREE.BufferGeometry, m: THREE.Material, p: THREE.Object3D) => { const o = setLayer(new THREE.Mesh(g, m), LAYER.WORLD); o.castShadow = o.receiveShadow = engine.q.shadow > 0; p.add(o); return o; };
  const isleMesh = mk(island(lv), rock.mat, body); isleMesh.castShadow = false; const hd = new THREE.Group(); hd.position.set(...NECK); body.add(hd); mk(head(), skin.mat, hd); const fins = FUYU.fins.map((f, i) => { const g = new THREE.Group(); g.position.set(f.x, -9, f.z); g.rotation.order = 'ZYX'; g.add(mk(fin(i ? 84 : 112, i ? 40 : 52, i * 5), skin.mat, g)); body.add(g); return g; });
  const hut = odile().mesh({ side: THREE.DoubleSide }); hut.name = 'hut'; hut.userData.cast = 'far'; body.add(hut);
  const eye = new Eyeball(FUYU.eye.r, { iris: [0.95, 0.5, 0.04], rim: [0.1, 0.6, 0.5], lid: [0.02, 0.24, 0.23] }); eye.mesh.position.set(FUYU.eye.x + EYE_IN - NECK[0], FUYU.eye.y - NECK[1], FUYU.eye.z - NECK[2]); eye.mesh.rotation.y = EYE_YAW; hd.add(eye.mesh);
  const src: { p: V3; w: number; out: [number, number]; k?: number }[] = []; for (let i = 0; i < 30; i++) { const a = Math.PI * (0.62 + 0.86 * (i / 29)), c = Math.cos(a), s = Math.sin(a), k = 1.012 / sup(c, s, HX, HZ), l = Math.hypot(c / HX, s / HZ); src.push({ p: [c * k, 1.4, s * k], w: 9 + 13 * fbm(i * 1.7, 3, 1, 1, 6), out: [c / HX / l, s / HZ / l], k: 0.45 + 0.75 * fbm(i * 2.9, 1, 4, 1, 2) }); }
  const falls = new Falls(src), drips = new Falls(fins.length ? Array.from({ length: 9 }, (_, i) => ({ p: [-22 - i * 9, -1.5, 14 + i * i * 0.42] as V3, w: 9, out: [0, 1] as [number, number], k: 0.8 })) : []); body.add(falls.mesh); fins[0]!.add(drips.mesh); const brow = new Falls(Array.from({ length: 6 }, (_, i) => ({ p: [-40 + i * 1.6, 12, -56 - i * 9] as V3, w: 8, out: [-1, 0] as [number, number], k: 0.9 }))); hd.add(brow.mesh);
  const mist = new Puffs(src.filter((_, i) => i % 2 === 0).map((s) => ({ p: [s.p[0] * 1.03, 0, s.p[2] * 1.03] as V3, s: 34, up: 9, life: 8, grow: 1.1 })), { sea: true, soft: 0.55 }); body.add(mist.mesh); 
  const birds = new Birds(Math.round(170 * engine.q.fx + 40), 120, 46, 2.6, 0xff4a8c); root.add(birds.mesh); const lamp = new Halos(2); root.add(lamp.mesh);
  // 铁链与缠在石峰上的线
  const link = new THREE.TorusGeometry(0.9, 0.3, 6, 12).scale(1.55, 0.85, 1), NL = 60, chain = new THREE.InstancedMesh(link, new THREE.MeshStandardMaterial({ color: new THREE.Color(0.55, 0.32, 0.03), roughness: 0.6, metalness: 0.7 }), NL); setLayer(chain, LAYER.WORLD); chain.frustumCulled = false; body.add(chain);
  const coil = (() => { const m = new Mold(); m.tube(Array.from({ length: 37 }, (_, i) => { const a = (i / 12) * TAU; return [Math.cos(a), i / 36, Math.sin(a)] as V3; }), () => 0.022, 5, () => ({ c: [0.62, 0.55, 0.4], plate: 0 }), 3); const g = m.build(), o = setLayer(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, emissive: new THREE.Color(0.35, 0.26, 0.12) })), LAYER.WORLD); o.frustumCulled = false; body.add(o); return { o, n: g.index!.count }; })();
  let isle: Isle | null = null, last = 0, cut = -1, snapT = -1, dead = false, wob = 0; const A = v3(), B = v3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), one = v3(1, 1, 1);
  const W = (s: FightState, x: number, y: number, z: number, o: THREE.Vector3) => { bodyPoint(s.giant!.d, x, y, z, P); return o.set(P.x, P.y, P.z); };
  /** 换段的大镜头 */
  const shots = (s: FightState, ph: number) => {
    if (ph === 1) cam.play({ dur: 5.6, cut: true, fov: 46, f: (p, l, k) => { W(s, -470 + 60 * k, 46 - 16 * k, 150 - 90 * k, p); W(s, 20, 52, 4, l); } });
    if (ph === 2) cam.play({ dur: 6.2, cut: true, fov: 62, shake: 0.5, f: (p, l, k) => { W(s, -262 + 14 * k, 7, -40 - 40 * k, p); p.y = 5 + 3 * k; W(s, -120, 26 + 20 * k, -60 - 20 * k, l); } });
    if (ph === 3) cam.play({ dur: 6.8, cut: true, fov: 56, f: (p, l, k) => { const q = k * k * (3 - 2 * k); W(s, mix(-250, -150, q), mix(190, 24, q), mix(330, 262, q), p); W(s, mix(-20, -128, q), mix(20, 16, q), mix(-60, 90, q), l); } });
    if (ph === 4) cam.play({ dur: 6.4, cut: true, fov: 44, f: (p, l, k) => { W(s, -128 + 16 * k, 9 + 6 * k, -330 + 26 * k, p); W(s, -30, 10 + 14 * k, -266, l); } });
    if (ph === 5) { const a = v3(s.boat.x, 0, s.boat.z); cam.play({ dur: 99, cut: true, fov: 52, f: (p, l, _k, t) => { W(s, 0, 0, 0, l); const dx = l.x - a.x, dz = l.z - a.z, q = Math.hypot(dx, dz) || 1; p.set(a.x - (dx / q) * (40 + 14 * t) + (dz / q) * 26, 9 + 4.5 * t, a.z - (dz / q) * (40 + 14 * t) - (dx / q) * 26); l.y = 34; } }); }
  };
  const view: GiantView = {
    cam: cam.hint,
    update(f: FrameInfo, s: FightState) {
      const G = s.giant!; if (!G) return; const D = G.d, dt = Math.min(f.dt, 0.05), ph = G.phase, night = U.uNight.value; if (!isle) { isle = new Isle(d, D.byaw!, ground, { flora: { r: 176, h: 100, seed: 52, flora: 1 }, landmark: { r: 60, h: 100, seed: 52, landmark: 'bigtree' }, harbor: { r: 104, h: 60, seed: 52, harbor: { angle: Math.PI - 0.42, name: "ODILE'S", scale: 1 } } }); root.add(isle.group); }
      const lift = D.up ?? 0, st = ph === 3 ? (D.release! > 1 ? 5 : D.eye! > 0.02 ? 4 : 3) : ph; if (st !== last) { if (last || G.t < 6 || D.release! > 1) shots(s, st); last = st; if (ph >= 2 && snapT < 0) snapT = ph > 2 ? f.t - 99 : f.t; } void cut;
      wob += dt; pose(body, D); body.position.y += Math.sin(f.t * 0.55) * 0.35; body.updateMatrixWorld(true); isle.update(f, body, night);
      const up = fo.to('up', ph === 1 ? 0 : ph === 2 ? 0.35 + 0.65 * lift : D.release! > 1 ? 0.7 : 0.35 * Math.exp(-G.t * 0.02), 0.8, dt); falls.amt.value = up; rock.u.pour.value = skin.u.pour.value = fo.to('pour', ph === 1 ? 0 : ph === 2 ? 0.5 + 0.5 * lift : D.eye! > 0 ? 0.9 : 0.6, 0.6, dt); rock.u.wet.value = ph === 1 ? 0 : 0.15; mist.amt.value = fo.to('mist', ph === 1 ? 0.35 : 0.55 + 0.45 * up, 1, dt); mist.col.value.setScalar(mix(0.85, 0.25, night)); rock.u.neon.value = fo.to('neon', ph === 1 ? 0.6 : 1 + 0.7 * lift, 1.4, dt); skin.u.neon.value = 0.8 + 0.8 * clamp(D.fin ?? 0);
      // 头与眼
      const hk = fo.to('head', ph === 3 ? (D.head ?? 0) : 0, 1.6, dt), at = fo.to('at', ph === 3 && D.eye! > 0 ? 1 : 0, 0.7, dt); hd.rotation.x = mix(-0.3, 0.115, hk) + 0.012 * Math.sin(f.t * 0.5); hd.rotation.z = 0.05 * hk; hd.rotation.y = 0.1 * hk; brow.amt.value = hk * 0.8; eye.open.value = fo.to('open', ph === 3 ? clamp((D.eye ?? 0) * 1.3 - 0.25) * (D.dive! > 0.6 ? 0.6 : 1) * (Math.sin(f.t * 0.37) > 0.985 ? 0.1 : 1) : 0, 5, dt); eye.pupil.value = 0.3 + 0.05 * Math.sin(f.t * 0.3) + 0.1 * (1 - at); eye.gaze.value.set(0.25 * Math.sin(f.t * 0.23), -0.55 + 0.12 * Math.sin(f.t * 0.31)); eye.mesh.visible = hk > 0.05;
      // 鳍：平时贴在水下，掀岛时整片扬起来
      fins.forEach((g, i) => { const on = ph === 2 && G.parts[i ? 'fin2' : 'fin1']?.on, r = fo.to('fin' + i, on ? 0.02 + 0.5 * (D.fin ?? 0) : ph === 2 ? -0.1 : -0.42, 1.1, dt); g.position.y = fo.to('fy' + i, ph === 3 ? -34 : -9, 0.8, dt); g.rotation.z = -r + 0.03 * Math.sin(f.t * 0.8 + i); g.rotation.x = 0.1 * Math.sin(f.t * 0.5 + i); g.rotation.y = i ? -0.35 : 0.12; }); drips.amt.value = ph === 2 ? 0.9 * (D.fin ?? 0) : 0;
      // 链
      const tn = snapT < 0 ? 0 : f.t - snapT; chain.visible = tn < 3.5; if (chain.visible) { for (let i = 0; i < NL; i++) { const u = i / (NL - 1), x = -163 - u * 118, y = mix(15, -9, u) - Math.sin(u * Math.PI) * (3 - 2.4 * Math.min(1, G.t * 0.2)) - (tn > 0 ? tn * tn * 7 * (0.3 + u) : 0) + (tn > 0 ? Math.sin(u * 9 + tn * 8) * 3 * Math.min(1, tn) : 0.12 * Math.sin(f.t * 23 + i)), z = 116 + u * 14; M.compose(A.set(x, y, z), Q.setFromEuler(E.set(i % 2 ? Math.PI / 2 : 0, -0.12, 0.2 + (tn > 0 ? tn * u : 0))), one); chain.setMatrixAt(i, M); } chain.instanceMatrix.needsUpdate = true; }
      const sp = FUYU.spines[Object.keys(G.parts).findIndex((k) => G.parts[k]!.on)] ?? FUYU.spines[2]!, wr = fo.to('wrap', ph === 1 ? D.wrap! : 0, 2.5, dt); coil.o.visible = ph === 1 && wr > 0.05; if (coil.o.visible) { coil.o.position.set(sp.x, 2.5, sp.z + 0.6); coil.o.scale.set(sp.r * 1.12, 9, sp.r * 1.36); coil.o.geometry.setDrawRange(0, Math.floor((coil.n * clamp(wr / 3)) / 6) * 6); }
      // 鸟：头一段受惊全飞，之后绕着峰顶
      const sc = fo.to('scare', ph === 1 ? 0.75 * Math.exp(-Math.max(0, G.t - 5) * 0.12) : ph === 2 ? 0.35 : 0.2, 0.8, dt); W(s, 16, 92 + 60 * sc, 20, birds.at.value); birds.k.value.set(95, 34, sc, 2.8);
      // 眼睛里映着船上的灯
      W(s, FUYU.eye.x - 9, FUYU.eye.y + 15 * hk + 2, FUYU.eye.z - 6, A); const pl = engine.points[1]; if (at > 0.02) { pl.position.copy(A).lerp(B.set(s.boat.x, 7, s.boat.z), 0.35); pl.color.setRGB(1, 0.72, 0.4); pl.intensity = at * mix(60, 380, night); pl.distance = 60; pl.decay = 1.6; } else if (pl.distance === 60) pl.intensity = 0; lamp.set(0, 0, 0, 0, 0, 0, 0, 0);
      // 海：它往前挪，水从壳沿鼓起来；水道段整片背上的水是隆起的
      sw.begin(); const b = s.boat; if (ph === 1) { W(s, -205, 0, -150, A); sw.add('bulge', A.x, A.z, 46, 1.4 * clamp(G.t / 8)); } else if (ph === 2) { W(s, -150, 0, -60, A); sw.add('bulge', A.x, A.z, 120, 2.6 + 2.4 * lift); W(s, -190, 0, G.parts.fin1?.on ? -150 : 130, A); sw.add('ring', A.x, A.z, 9, 1.8 * lift, undefined, 40 + ((f.t * 9) % 40)); if (D.slam) { const k = sstep(0, 1, 1); W(s, -186, 0, -140, A); sw.add('bulge', A.x, A.z, 40, 5 * k); } } else { W(s, -110, 0, -20, A); sw.add('calm', b.x, b.z, 90, 0.45); if (D.eye! > 0) { W(s, -40, 0, -262, A); sw.add('bulge', A.x, A.z, 60, 3.5 * hk); } if (D.release! > 1) { W(s, 0, 0, 0, A); sw.add('ring', A.x, A.z, 30, 3.5, undefined, 150 + (D.release! - 1) * 60); } } sw.end();
      if (f.frame % 3 === 0) for (let i = 0; i < 3; i++) { const q = src[(f.frame * 7 + i * 11) % src.length]!; W(s, q.p[0] * 1.03, 0, q.p[2] * 1.03, A); ocean.foam(A.x, A.z, 5 + 6 * up, 0.12 + 0.5 * up); }
      if (up > 0.5 && f.frame % 9 === 0) { const q = src[(f.frame * 5) % src.length]!; W(s, q.p[0] * 1.02, 0, q.p[2] * 1.02, A); A.y = ocean.heightAt(A.x, A.z); d.fx.play('spray', A, { v: 0.5 }); }
      sky.focus.letterbox = Math.max(sky.focus.letterbox * 0.9, cam.playing ? 0.55 : 0);
      cam.update(f, s, (p, l) => {
        const sea = ocean.heightAt(b.x, b.z); if (ph === 1) { overBoat(s, sea, 50, 13, 9, { x: s.fish.x, y: 25, z: s.fish.z }, 38, p, l); return 58; } if (ph === 2) { overBoat(s, sea, 92, 17, 26, { x: s.fish.x, y: 30 + 8 * lift, z: s.fish.z }, 92, p, l); return 58; }
        if (D.eye! > 0) { overBoat(s, sea, 50, 7, -21, { x: s.fish.x, y: 17, z: s.fish.z }, 46, p, l); return 56; }
        // 水道里镜头跟着弯道走，不穿石头
        bodyPoint({ ...D, by: 0, broll: 0, bpitch: 0 }, 0, 0, 0, P); const c = Math.cos(D.byaw!), n = Math.sin(D.byaw!), lx = (b.x - D.bx!) * c - (b.z - D.bz!) * n, lz = (b.x - D.bx!) * n + (b.z - D.bz!) * c, on = (z: number) => { if (z > LANE[0]![1]) return LANE[0]![0]; for (let i = 1; i < LANE.length; i++) if (z >= LANE[i]![1]) { const a = LANE[i - 1]!, q = LANE[i]!, u = (z - q[1]) / (a[1] - q[1]); return mix(q[0], a[0], u); } return LANE[LANE.length - 1]![0]; };
        const zb = lz + 44, zf = lz - 52; W(s, mix(on(zb), lx, 0.35), 0, zb, p); p.y = sea + 15; W(s, on(zf), 0, zf, l); l.y = 13; return 62;
      });
    },
    dispose() { if (dead) return; dead = true; back(); sw.clear(); dropMesh(hut); isle?.dispose(); for (const x of [falls, drips, brow, mist, birds, lamp, eye]) x.dispose(); root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); }); rock.mat.dispose(); skin.mat.dispose(); (chain.material as THREE.Material).dispose(); (coil.o.material as THREE.Material).dispose(); root.removeFromParent(); if (engine.points[1].distance === 60) engine.points[1].intensity = 0; sky.focus.letterbox = 0; },
  };
  return view; void Q;
}
export type { CameraHint };
