import { F } from './wheelFit.js';
import { ROUND } from '../data/tune/van.js';
// 货车改装件（二）：引擎、氮气、轮胎，加上黑金档的车底霓虹。写法同 vanMods.js：k 收车身零件，r 收车顶零件（可整体隐藏）。
import { Vector3 as V3 } from 'three';
import { taper, ring, hexa, torus, capsule, extrude, horn, rrect, withDetail, lathe as turn, cyl as drum } from './kit.js';
import { bead, studs, flip2, lodKey } from './carkit.js';
import { box, cyl, tube, lathe, sphere, FR, archLines } from './vanBody.js';
import { C, NEON } from './vanPaint.js';
import { STEEL, BLK, hexS } from './vanMods.js';

const PI = Math.PI, HPI = PI / 2, HOT = '#ff6a1c';

// ================================================================ 引擎
/** 烟囱口：[x, y, z] 们，喷火和冒烟都从这儿出 */
export const stackTips = (Q) => (Q.es < 3 ? [] : [1, -1].flatMap((s) => (Q.L.engine >= 7 ? [0.545, 0.7] : [0.62]).map((z) => [1.135 * s, Q.L.engine >= 6 ? 3.22 : 2.88, z - 0.13])));
export function modEngine(k, r, Q, S, RS) {
  const E = Q.L.engine, { es, Z0 } = Q; if (!es) return;
  // 镀铬排气：车尾两边各探出一根大喇叭口；2 级变成双联
  k.both((q, s) => { for (const [i, x] of (E >= 2 ? [0.58, 0.85] : [0.7]).entries()) { if (!lodKey()) q.add(cyl(0.05, 0.05, 0.6, 6, 0), C.chr, 'chrome', { x: x * s, y: 0.285, z: Z0 + 0.02, rx: HPI, ao: 0 }); else q.add(tube([[(x - 0.05) * s, 0.3, Z0 + 0.7], [x * s, 0.29, Z0 + 0.2], [x * s, 0.285, Z0 - 0.2]], 0.056, 6, 9), C.chr, 'chrome', { ao: 0 }); q.add(lathe([[0.062, -0.12], [0.08, 0], [0.12, 0.15], [0.135, 0.19], [0.115, 0.19], [0.066, 0.02], [0, 0]], 16, 0.004), C.chr, 'chrome', { x: x * s, y: 0.285, z: Z0 - 0.25, rx: -HPI, ao: 0 }); q.add(cyl(0.08, 0.08, 0.01, 12, 0), i ? '#1a1212' : '#3b1a10', 'matte', { x: x * s, y: 0.285, z: Z0 - 0.33, rx: HPI, ao: 0 }); } });
  if (es >= 2) scoop(r, Q, RS);
  if (es >= 3) stacks(k, Q);
  if (es >= 4) blower(k, Q);
  if (es >= 5) turbos(k, Q);
}
/** 驾驶室顶的大嘴进气斗：前高后低一滴水，黑口朝前、镀铬包边；4 级两侧再长一对鳃 */
function scoop(k, Q, RS) {
  const zf = 1.72, w = 0.4, o = RS.at(0, zf, new V3()).y - 0.03, y1 = o + 0.43, L = y1 - o;
  k.add(extrude([[-0.74, 2.3], [-0.74, 2.36], [-1.1, 2.53], [-1.42, y1 - 0.02], [-1.6, y1], [-1.72, y1 - 0.06], [-1.76, o + 0.04], [-1.72, o]], w * 2, 0.1), C.stripe, 'paint', { ry: HPI });
  k.at({ y: o + L * 0.47, z: zf + 0.035, rx: -0.1 }, (q) => { const m = rrect(w * 1.62, L * 0.72, 0.1, 4); q.add(extrude(m, 0.03, 0), BLK, 'matte', { ao: 0 }); q.add(tube(m.map(([x, y]) => [x, y, 0.012]), 0.03, 26, 7, true), C.chr, 'chrome', { ao: 0 }); for (const t of [-0.08, 0.0, 0.08]) q.add(box(w * 1.56, 0.022, 0.03, 0), C.chr, 'chrome', { y: t, z: 0.012, ao: 0 }); });
  k.add(box(0.05, 0.035, 0.6, 0.012), C.chr, 'chrome', { y: 2.55, z: 1.16, rx: -0.38, ao: 0 });
  if (Q.L.engine >= 4) k.both((q, s) => { q.add(hexS([[0.4, 2.24, 0.8], [0.7, 2.18, 0.8], [0.42, 2.34, 0.8], [0.62, 2.32, 0.8], [0.42, 2.16, 1.56], [0.78, 2.08, 1.56], [0.44, 2.52, 1.5], [0.74, 2.48, 1.5]], s, 0.03), C.stripe, 'paint'); q.add(box(0.27, 0.26, 0.02, 0.02), C.chr, 'chrome', { x: 0.6 * s, y: 2.31, z: 1.555, rz: -0.12 * s, ao: 0 }); q.add(box(0.22, 0.21, 0.024, 0.01), BLK, 'matte', { x: 0.6 * s, y: 2.31, z: 1.56, rz: -0.12 * s, ao: 0 }); for (const t of [-0.045, 0.045]) q.add(box(0.21, 0.02, 0.03, 0), C.chr, 'chrome', { x: 0.6 * s, y: 2.31 + t, z: 1.565, rz: -0.12 * s, ao: 0 }); });
}
/** 驾驶室后面的立式烟囱：带孔隔热罩、斜切口。5 级一边一根，6 级加高，7 级一边两根 */
function stacks(k, Q) {
  const E = Q.L.engine, top = E >= 6 ? 3.22 : 2.88, hot = E >= 10, zs = E >= 7 ? [0.545, 0.7] : [0.62], R = E >= 7 ? 0.062 : 0.076;
  k.both((q, s) => {
    for (const z of zs) {
      q.add(tube([[0.92 * s, 0.86, z], [1.1 * s, 0.88, z], [1.135 * s, 1.02, z], [1.135 * s, top - 0.34, z], [1.135 * s, top - 0.1, z - 0.02], [1.135 * s, top, z - 0.13]], R * 0.86, 14, 10), C.chr, 'chrome', { ao: 0 });
      q.add(ring(R * 1.12, R * 0.74, 0.05, 12, 0), C.chr, 'chrome', { x: 1.135 * s, y: top - 0.01, z: z - 0.125, rx: -0.85, ao: 0 }); q.add(cyl(R * 0.76, R * 0.76, 0.01, 10, 0), '#2a120c', 'matte', { x: 1.135 * s, y: top + 0.008, z: z - 0.14, rx: -0.85, ao: 0 });
      q.add(cyl(R * 1.26, R * 1.26, 0.72, 14, 0.012), hot ? C.gold : C.stripe === C.chr ? C.dk : C.steel, hot ? 'gold' : 'brushed', { x: 1.135 * s, y: 1.86, z, ao: 0 }); for (let i = 0; i < 5; i++) q.add(box(0.014, 0.075, R * 0.9, 0), BLK, 'matte', { x: (1.135 + R * 1.25) * s, y: 1.6 + i * 0.13, z, ao: 0 });
    }
    const w = zs.length > 1 ? 0.34 : 0.22; for (const y of [1.44, 2.2]) q.add(box(0.2, 0.045, w, 0.01), '#3a3335', 'metal', { x: 1.05 * s, y, z: 0.62, ao: 0 });
  });
}
/** 顶穿车头的机械增压：缸体、皮带轮、三片蝶阀大喇叭；9 级换成更高的双层金喇叭 */
function blower(k, Q) {
  const hi = Q.L.engine >= 9; k.at({ y: 1.1, z: 2.62 }, (q) => {
    q.add(box(0.74, 0.1, 0.5, 0.03), BLK, 'satin', { y: -0.05, z: -0.06 }); q.add(box(0.5, 0.26, 0.5, 0.05), C.steel, 'metal', { y: 0.12, z: -0.04 }); for (let i = 0; i < 5; i++) q.add(box(0.52, 0.018, 0.46, 0), '#e6ecec', 'metal', { y: 0.03 + i * 0.045, z: -0.04, ao: 0 });
    for (const [x, y, r] of [[0, 0.14, 0.12], [0.17, -0.08, 0.075], [-0.17, -0.08, 0.075]]) { q.add(cyl(r, r, 0.07, 16, 0.01), C.chr, 'chrome', { x, y, z: 0.26, rx: HPI, ao: 0 }); q.add(cyl(r * 0.5, r * 0.5, 0.09, 10, 0.01), C.stripe, 'gloss', { x, y, z: 0.265, rx: HPI, ao: 0 }); }
    q.add(tube([[0, 0.262, 0.262], [0.125, 0.14, 0.262], [0.245, -0.1, 0.262], [0.17, -0.158, 0.262], [-0.17, -0.158, 0.262], [-0.245, -0.1, 0.262], [-0.125, 0.14, 0.262]], 0.014, 22, 4, true), BLK, 'rubber', { sz: 1, ao: 0 });
    const y = hi ? 0.38 : 0.31; q.add(box(0.46, hi ? 0.14 : 0.06, 0.4, 0.02), hi ? C.gold : BLK, hi ? 'gold' : 'satin', { y: hi ? 0.31 : 0.27, z: -0.05, ao: 0 });
    q.add(hexa([[-0.24, y, -0.26], [0.24, y, -0.26], [-0.2, y + 0.16, -0.24], [0.2, y + 0.16, -0.24], [-0.29, y - 0.02, 0.17], [0.29, y - 0.02, 0.17], [-0.29, y + 0.24, 0.1], [0.29, y + 0.24, 0.1]], 0.03), C.stripe, 'paint', { ao: 0 }); q.add(box(0.5, 0.17, 0.02, 0), BLK, 'matte', { y: y + 0.105, z: 0.142, rx: -0.26, ao: 0 });
    for (const x of [-0.165, 0, 0.165]) q.add(cyl(0.07, 0.07, 0.016, 14, 0), C.gold, 'gold', { x, y: y + 0.105, z: 0.158, rx: HPI - 0.26, ao: 0 }); q.add(tube([[-0.285, y, 0.17], [-0.285, y + 0.225, 0.11], [0.285, y + 0.225, 0.11], [0.285, y, 0.17], [-0.285, y - 0.015, 0.172]], 0.018, 20, 5), C.chr, 'chrome', { ao: 0 });
  });
  // 两边各四根短排气，从鼻子两侧往后甩
  k.both((q, s) => { for (let i = 0; i < 3; i++) q.add(tube([[(0.3 + i * 0.05) * s, 1.12, 2.62 - i * 0.05], [(0.5 + i * 0.09) * s, 1.17 + i * 0.015, 2.62 - i * 0.09], [(0.62 + i * 0.11) * s, 1.12 + i * 0.02, 2.5 - i * 0.12]], 0.036, 8, 7), C.chr, 'chrome', { ao: 0 }); });
}
/** 双涡轮：一边一只大蜗壳挂在烟囱根上，压气口朝外发红；烟囱喷火（火焰在 van.js 里动） */
function turbos(k, Q) {
  k.both((q, s) => q.at({ x: 1.1 * s, y: 1.26, z: 0.66, s: 1.62 }, () => {
    q.add(torus(0.15, 0.075, 8, 20), C.steel, 'metal', { ry: HPI, ao: 0 }); q.add(horn([[0, 0.15, 0], [0, 0.16, -0.12], [0, 0.12, -0.27]], 0.07, 0.085, 4, 8), C.steel, 'metal', { ao: 0 });
    q.add(lathe([[0.09, 0.06], [0.13, 0.13], [0.15, 0.17], [0.13, 0.18], [0.085, 0.13]], 16, 0.006), C.gold, 'gold', { rz: -s * HPI, ao: 0 }); q.add(cyl(0.1, 0.1, 0.02, 14, 0), HOT, 'glow', { x: 0.115 * s, rz: HPI, ao: 0 }); for (let i = 0; i < 5; i++) q.add(box(0.03, 0.2, 0.028, 0), '#e6ecec', 'metal', { x: 0.13 * s, rx: (i * PI) / 5, ao: 0 }); q.add(sphere(0.035, 8, 6), C.gold, 'gold', { x: 0.15 * s, ao: 0 });
  }));
}

// ================================================================ 氮气
const NOS = '#1f86d6';
/** 喷口清单 [x, y, z, 粗细]：喷焰、光晕都读它 */
export function jets(Q) {
  const { ns, Z0 } = Q, N = Q.L.nitro, z = Z0 - 0.2;
  if (ns < 2) return [[0.3, 0.31, z], [-0.3, 0.31, z]]; const s = N >= 8 ? 1.6 : N >= 5 ? 1.42 : 1.25, o = [[0.31, 0.32, Z0 - 0.4, s], [-0.31, 0.32, Z0 - 0.4, s]];
  if (ns >= 4) o.push([podX(Q), Q.sh + 0.17, Z0 - 0.3, 1.55], [-podX(Q), Q.sh + 0.17, Z0 - 0.3, 1.55]); return o;
}
const podX = (Q) => (Q.truck ? 0.88 : 0.93);
export function modNitro(k, r, Q) {
  const N = Q.L.nitro, { ns, Z0 } = Q; if (!ns) return; const X = Q.truck ? 1.145 : 1.095, two = N >= 2, R = two ? 0.09 : 0.108, zs = two ? [Z0 + 0.15, Z0 + 0.345] : [Z0 + 0.23];
  // 蓝色大气罐竖在车尾两侧；2 级起一边两只
  k.both((q, s) => {
    for (const z of zs) q.at({ x: X * s, y: 1.62, z }, () => { q.add(capsule(R, 0.62 - R, 4, 14), NOS, 'gloss', { ao: 0 }); q.add(cyl(R + 0.004, R + 0.004, 0.12, 14, 0), '#fff3d8', 'gloss', { y: 0.04, ao: 0 }); q.add(cyl(R + 0.007, R + 0.007, 0.03, 14, 0), '#e8401f', 'gloss', { y: 0.04, ao: 0 }); q.add(cyl(0.03, 0.038, 0.07, 10, 0), C.gold, 'brass', { y: 0.34, ao: 0 }); q.add(torus(0.042, 0.012, 5, 12), '#e8401f', 'gloss', { y: 0.39, rx: HPI, ao: 0 }); });
    for (const y of [1.44, 1.8]) q.add(box(0.19, 0.036, two ? 0.42 : 0.26, 0.008), C.chr, 'chrome', { x: (X - 0.06) * s, y, z: Z0 + (two ? 0.247 : 0.23), ao: 0 });
    // 管子从罐底绕到尾部喷口
    if (N >= 3 && lodKey()) for (const [i, z] of zs.entries()) q.add(tube([[X * s, 1.36, z], [(X + 0.01) * s, 1.18, z - 0.01], [(X - 0.02) * s, 0.86 - i * 0.05, Z0 + 0.1], [(X - 0.08) * s, 0.7 - i * 0.05, Z0 + 0.02]], 0.018, 8, 6), N >= 7 ? C.gold : '#c9d3d4', N >= 7 ? 'gold' : 'brushed', { ao: 0 });
  });
  // 双喷口：尾杠底下两只大火箭喷管，4 级套上烤蓝的隔热圈
  if (ns >= 2) k.both((q, s) => q.at({ x: 0.31 * s, y: 0.32, z: Z0 - 0.02, rx: -HPI }, () => { const m = N >= 8 ? 1.2 : N >= 5 ? 1.1 : 1; q.add(lathe(lodKey() ? [[0.075, -0.3], [0.08, 0.02], [0.075, 0.1], [0.1 * m, 0.2], [0.138 * m, 0.38], [0.146 * m, 0.42], [0.128 * m, 0.42], [0.08, 0.2], [0, 0.17]] : [[0.078, -0.3], [0.078, 0.1], [0.146 * m, 0.42], [0.1, 0.24]], 18, 0.006), C.steel, 'metal', { ao: 0 }); q.add(cyl(0.095 * m, 0.095 * m, 0.014, 14, 0), '#2f9dff', 'lit', { y: 0.25, ao: 0 }); if (lodKey()) q.add(cyl(0.098, 0.098, 0.07, 16, 0.012), C.gold, 'gold', { y: 0.07, ao: 0 }); if (N >= 4) for (const [y, c, e] of [[0.23, '#3f6cff', 0], [0.29, '#8a4be0', 0.012], [0.35, '#ff7a2a', 0.026]]) q.add(ring(0.125 * m + e, 0.1 * m, 0.045, lodKey() ? 18 : 10, 0), c, 'gloss', { y, ao: 0 }); }));
  if (ns >= 3) fins(r, Q); if (ns >= 4) pods(r, Q);
}
/** 五十年代火箭车的大尾鳍，往外撇，鳍尖一颗红灯。6 级镶边，7 级鳍根加一道稳定翼 */
function fins(k, Q) {
  const { Z0 } = Q, N = Q.L.nitro, y = Q.sh + (Q.ns >= 4 ? 0.22 : -0.05), x = podX(Q), H = 0.6, prof = [[0.82, -0.02], [0.62, 0.05], [0.28, 0.2], [0.0, 0.46], [-0.26, H], [-0.3, H - 0.06], [-0.18, 0.24], [-0.16, -0.02]], out = 0.2;
  k.both((q, s) => q.at({ x: x * s, y, z: Z0 + 0.16, rz: -out * s }, () => {
    const pts = prof.map(([z, h]) => [-z, h]); q.add(extrude(pts, 0.07, 0.022), C.fin, 'paint', { ry: HPI, ao: 0 }); q.add(tube(prof.slice(0, 5).map(([z, h]) => [0, h + 0.008, z]), N >= 6 ? 0.045 : 0.018, 14, 6), N >= 6 ? C.gold : C.chr, N >= 6 ? 'gold' : 'chrome', { ao: 0 });
    q.add(capsule(0.036, 0.16, 4, 10), '#ff2410', 'lit', { y: H - 0.15, z: -0.245, rx: 0.42, ao: 0 }); q.add(box(0.08, 0.3, 0.02, 0.006), C.chr, 'chrome', { y: 0.13, z: -0.165, rx: 0.06, ao: 0 });
    if (N >= 7) q.add(hexS([[0.01, 0.1, -0.16], [0.29, 0.2, -0.26], [0.01, 0.145, -0.16], [0.29, 0.245, -0.26], [0.01, 0.1, 0.4], [0.29, 0.2, 0.0], [0.01, 0.145, 0.4], [0.29, 0.245, 0.0]], s, 0.012), '#fff3d8', 'paint', { ao: 0 });
  }));
}
/** 车顶两侧的推进舱：蓝白弹体、尖头、喇叭喷管 */
function pods(k, Q) {
  const { Z0 } = Q, x = podX(Q), y = Q.sh + 0.17; k.both((q, s) => {
    q.at({ x: x * s, y, z: Z0 + 0.5, rx: HPI }, () => { q.add(lathe([[0, 0.72], [0.07, 0.62], [0.135, 0.42], [0.155, 0.2], [0.155, -0.46], [0.125, -0.54]], 18, 0.004, { smooth: true }), '#fff3d8', 'gloss', { ao: 0.2 }); q.add(lathe([[0, 0.725], [0.072, 0.622], [0.12, 0.47]], 16, 0, { smooth: true }), C.stripe, 'gloss', { ao: 0, s: 1.02 }); for (const [yy, h, c] of [[-0.3, 0.14, NOS], [0.1, 0.06, NOS], [-0.42, 0.04, C.gold]]) q.add(cyl(0.16, 0.16, h, 18, 0), c, c === NOS ? 'gloss' : 'gold', { y: yy, ao: 0 });
      q.add(lathe([[0.09, -0.5], [0.11, -0.62], [0.165, -0.8], [0.15, -0.8], [0.1, -0.66], [0, -0.62]].reverse(), 16, 0.004), C.steel, 'metal', { ao: 0 }); q.add(cyl(0.11, 0.11, 0.012, 12, 0), '#2f9dff', 'lit', { y: -0.69, ao: 0 }); });
    for (const z of [Z0 + 0.3, Z0 + 0.72]) q.add(box(0.12, 0.16, 0.07, 0.012), '#3a3335', 'metal', { x: (x - 0.03) * s, y: Q.sh + 0.0, z, ao: 0 });
  });
}

// ================================================================ 轮胎
/** 宽轮眉：黑橡胶一圈翻出来盖住胎，3 级起；5 级压铆钉，6 级换成钢板 */
export function modTires(k, Q, S) {
  const T = Q.L.tires, { ts, AR } = Q; if (!ts) return; const W = ts > 1 ? 0.17 : 0.09, steel = ts >= 3, plated = Q.as >= 5;
  if (!plated) for (const s of [1, -1]) for (const a of archLines(S, Q, AR + (ts > 1 ? 0.03 : 0.016))) { const f = s > 0 ? a : flip2(a); k.add(bead(S, f, { w: ts > 1 ? 0.06 : 0.036, h: W, step: 0.12, n: 4 }), steel ? C.plate : ts > 1 ? C.rub : C.red, steel ? STEEL : ts > 1 ? 'rubber' : 'paint', { ao: 0 }); }
  if (!plated) for (const s of [1, -1]) for (const a of archLines(S, Q, AR + (ts > 1 ? 0.1 : 0.052))) { const f = s > 0 ? a : flip2(a); if (T >= 5) { if (!steel) k.add(bead(S, f, { w: 0.03, h: 0.05, step: 0.12, n: 4 }), C.hz, 'paint', { ao: 0 }); studs(k, S, f, 0.16, steel ? 0.024 : 0.034, C.rivet); } else if (ts === 1) k.add(bead(S, f, { w: 0.012, h: 0.045, n: 3 }), C.chr, 'chrome', { ao: 0 }); }
  // 抬高以后露出来的长行程弹簧
  if (ts >= 2) k.both((q, s) => { for (const z of [FR, ...Q.ax]) { q.add(cyl(0.045, 0.045, 0.36, 7, 0), C.chr, 'metal', { x: .46 * s, y: 0.48, z: z - 0.24, ao: 0 }); for (let i = 0; i < 4 && lodKey(); i++) q.add(cyl(0.085, 0.085, 0.035, 8, 0), C.stripe, 'gloss', { x: .46 * s, y: 0.36 + i * 0.08, z: z - 0.24, rx: 0.16, ao: 0 }); } });
  if (T >= 4) k.both((q, s) => { q.add(box(0.12, 0.05, 0.62, 0.012), BLK, 'rubber', { x: 1.06 * s, y: Q.as > 1 || Q.es > 2 ? 0.3 : 0.36, z: 0.42, ao: 0 }); });
}
/** 一只轮子，自己转自己的：只做朝外的一面。tier 对应 stage，T 为等级（细节） */
/** 轮子离镜头最近，又一直在转，棱角最显眼。车身省面归省面，圆要单独保住 */
export const vanWheel = (k, ...o) => withDetail({ e: ROUND.e[lodKey()] }, () => tyre(k, ...o));
function tyre(k, ts, T, s, rank) {
  const lk = lodKey(), seg = ROUND.van[lk], R = F.radius[ts], w = F.width[ts], h = w / 2, r = R * [0.64, 0.64, 0.58, 0.58][ts], Z = { rz: HPI, ao: 0 }, gold = rank === 4, CH = gold ? '#ffc647' : '#f2f3ee', cs = gold ? 'gold' : 'chrome', RUB = '#2b2627';
  k.add(turn([[r, -h + 0.04], [R - 0.06, -h], [R, -h + 0.06], [R, h - 0.06], [R - 0.06, h], [r + 0.01, h - 0.014]], seg, 0.006, { smooth: true }), RUB, 'rubber', Z);
  // 花纹块：越野胎两排大块，边上咬出来，侧面看是锯齿
  if (ts >= 2) { const n = lk ? 14 : 12; for (let i = 0; i < n; i++) for (const q of lk ? [1, -1] : [i & 1 ? 1 : -1]) { const a = ((i + (q > 0 ? 0 : 0.5)) / n) * PI * 2; k.add(box(w * (lk ? 0.5 : 0.62), lk ? 0.07 : 0.09, R * (lk ? 0.27 : 0.32), 0), '#1f1a1b', 'rubber', { x: q * (h - w * 0.19), y: Math.cos(a) * (R - (lk ? .04 : .052)), z: Math.sin(a) * (R - (lk ? .04 : .052)), rx: a, ao: 0 }); } }
  else if (ts) for (const x of [-0.07, 0.07]) k.add(drum(R + 0.0015, R + 0.0015, 0.018, seg, 0), '#161213', 'matte', { x, rz: HPI, ao: 0 });
  k.at({ x: s * h, rz: -s * HPI }, (q) => {
    if (ts < 2) q.add(turn([[R - 0.062, 0.003], [R - 0.08, 0.01], [r + (T >= 2 ? 0.05 : 0.022), 0.01], [r + 0.012, 0.002]], seg, 0), ts ? (T >= 2 ? '#ffc23a' : '#f6ead0') : '#f6ead0', 'satin', { ao: 0 }); // 白边 / 黄边胎
    q.add(turn([[r + 0.014, -0.014], [r - 0.006, 0.014], [r - 0.028, 0.006], [r - 0.04, -0.07]], seg, 0, { smooth: true }), ts === 3 ? C.plate : CH, ts === 3 ? STEEL : cs, { ao: 0 });
    if (ts < 2) { q.add(turn([[r - 0.038, -0.05], [r * 0.72, -0.03], [r * 0.5, -0.005], [0, -0.005]], seg, 0), C.rim, 'gloss', { ao: 0 }); q.add(turn([[r * 0.82, -0.034], [r * 0.72, -0.024], [r * 0.7, -0.028]], seg, 0), C.ring, 'gloss', { ao: 0 }); q.add(turn([[r * 0.5, -0.006], [r * 0.46, 0.03], [r * 0.3, 0.055], [0, 0.066]], Math.min(seg, 16), 0, { smooth: true }), CH, cs, { ao: 0 }); return; }
    if (ts === 2) { // 深盘六辐 + 锁圈
      q.add(drum(r - 0.036, r - 0.036, 0.02, seg, 0), '#241c1c', 'satin', { y: -0.07, ao: 0 }); for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2; q.add(taper(0.085, 0.06, r - 0.04, 0.06, r - 0.06, 0), C.ring, 'gloss', { x: Math.sin(a) * r * 0.5, y: -0.035, z: Math.cos(a) * r * 0.5, ry: a, ao: 0 }); }
      q.add(turn([[0.095, -0.04], [0.09, 0.02], [0.06, 0.05], [0, 0.056]], 12, 0, { smooth: true }), CH, cs, { ao: 0 }); if (T >= 4) q.add(turn([[r + 0.05, -0.004], [r + 0.045, 0.022], [r - 0.012, 0.03], [r - 0.03, 0.004]], seg, 0), T >= 5 ? '#ffc23a' : C.stripe, 'gloss', { ao: 0 }); if (T >= 4 && lk) for (let i = 0; i < 10; i++) { const a = (i / 10) * PI * 2; q.add(cyl(0.022, 0.022, 0.03, 6, 0), T >= 5 ? BLK : '#e6ecec', 'metal', { x: Math.sin(a) * (r + 0.016), y: 0.026, z: Math.cos(a) * (r + 0.016), ao: 0 }); } return;
    }
    // 装甲轮毂：整块锥形钢盘，螺栓一圈，中间一根尖刺
    q.add(turn([[r - 0.03, -0.01], [r * 0.86, 0.018], [r * 0.42, 0.045], [0, 0.045]], 8, 0.004), C.plate, STEEL, { ao: 0 }); q.add(turn([[0.1, 0.03], [0.095, 0.056], [0.045, 0.075], [0, 0.125]], 10, 0.004), C.hz, 'metal', { ao: 0 }); for (let i = 0; i < 6; i++) { const a = ((i + 0.5) / 6) * PI * 2; q.add(cyl(0.024, 0.018, 0.034, 6, 0), C.rivet, 'metal', { x: Math.sin(a) * r * 0.68, y: 0.042, z: Math.cos(a) * r * 0.68, ao: 0 }); }
  });
}
/** 黑金档的车底霓虹：两侧裙边、车尾各一根灯管（地上的光由 carlights 画） */
export function neon(k, Q) {
  const a = Q.ax[0] + Q.AR + 0.1, b = FR - Q.AR - 0.1; k.both((q, s) => { q.add(capsule(0.024, b - a - 0.05, 2, 8), NEON, 'glow', { x: 0.93 * s, y: 0.375, z: (a + b) / 2, rx: HPI, ao: 0 }); q.add(box(0.05, 0.04, b - a + 0.06, 0), BLK, 'matte', { x: 0.91 * s, y: 0.405, z: (a + b) / 2, ao: 0 }); });
  k.add(capsule(0.02, 0.36, 2, 8), NEON, 'glow', { y: 0.36, z: Q.Z0 - 0.06, rz: HPI, ao: 0 });
}
