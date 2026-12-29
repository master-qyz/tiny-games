// 小跑车的定稿（GPT 的 roadster）搬进 art/roadster.js 前的加工：一整块车身拆成漆壳、风挡、前杠、尾灯，换成老街那套红和铬，再报出座椅、方向盘、灯和排气管在哪儿。
// 车身自己带着挖空的后备箱和轮拱，装货地板还是 0.6 高，和初稿一样。没有模型文件时 shell() 返回 null，roadster.js 就画初稿。
import * as THREE from 'three';
import { into, model } from './gpt/index.js';
import { moved, only, ready, tint } from './retint.js';
import { split } from './soften.js';
import { box, cyl, tube } from './kit.js';

const CHR = '#f2f3ee', RED = '#e23a24', TAN = '#a9622f', WOOD = '#b57a45';
const TONE = [['#ce2215', RED, 'paint'], ['#d1a880', CHR, 'chrome'], ['#401701', '#5b2f20', 'leather'], ['#d36918', TAN, 'leather'], ['#4b7266', WOOD, 'wood'], ['#fcd687', '#fff3d0', 'warm'], ['#ad4809', WOOD, 'wood'], ['#50270e', '#262022', 'rubber']];
/** 定稿里各样东西的位置，和初稿的 RD 同名的直接顶掉 */
const TILT = 0.733, AT = { hinge: [0, 0.95, -1.05], steer: [0.373, 0.905, -0.108], tilt: TILT, seat: [0.36, 0.55, -0.5], rack: 1.2, rackZ: -1.48, exh: [0.46, 0.215, -2.05], lamp: [0.615, 0.74, 2.14], tail: [0.68, 0.71, -2.12], label: 0.93 };
export const spots = (RD) => (ready('roadster') ? { ...RD, ...AT } : RD);

const cut = (b) => { const w = b[1] - b[0], h = b[3]; return w > 1.7 && h > 1 ? 'shell' : b[2] > 1.02 && w > 1.3 ? 'glass' : h < 0.52 && b[2] > 0.15 && w > 1.6 ? (b[3] < 0.46 ? 'bumper' : 'rest') : b[2] > 0.5 && b[2] < 0.56 && w < 0.4 && h < 0.9 ? 'tail' : b[2] > 0.5 && b[2] < 0.56 && w < 0.5 && h > 1 ? 'head' : 'rest'; };
let S = null; // { 部件: 几何 }，都是共用的，用的时候并进 Kit 出新的
function parts() {
  if (S) return S; const m = model('roadster'), N = m.nodes, raw = N.body.geometry, B = split(raw, cut), g = (n) => tint(B.get(n), TONE), T = B.get('tail'), H = B.get('head'), red = (c, s) => s[1] < 0.5, c = Math.cos(-TILT), n = Math.sin(-TILT);
  S = {
    // 大灯后头那截图上也是铬的，看着像两只水桶：只留灯圈，后面改成车漆；尾灯的灯片单独拿出来，刹车时要变亮
    body: [g('shell'), g('rest'), tint(only(H, (q, s, p) => p[2] > 1.93), TONE), tint(only(H, (q, s, p) => p[2] <= 1.93), [['#d1a880', RED, 'paint'], ...TONE]), tint(only(T, (q, s) => s[1] > 0.5), TONE)],
    glass: tint(B.get('glass'), [['#4b7266', '#cfe6e2', 'glassy']]), bumper: g('bumper'), tail: only(T, red), trunk: tint(N.trunk.geometry, TONE), rack: tint(only(N.rack.geometry, (q, s) => s[1] > 0.5), TONE), strap: tint(only(N.rack.geometry, red), TONE),
    wheel: moved(tint(N.wheelFL.geometry, TONE), (p) => { p.y = (p.y - 0.026) * 0.908; p.z *= 0.932; p.x *= 0.92; }), // 轮子画成了椭圆，压圆，转起来才不颠
    steer: moved(tint(N.steer.geometry, TONE), (p) => { const y = p.y + 0.021, z = p.z + 0.313; p.x += 0.007; p.y = y * c - z * n; p.z = y * n + z * c; }), // 扶正，原点挪到盘心
  }; return S;
}
/** 车身最靠外的一层在 (y, z) 这儿有多宽：掉漆的疤贴着它长 */
export function sideAt(y, z) {
  const g = parts().body[0], P = g.attributes.position, I = g.index.array; let best = 0;
  for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [I[t], I[t + 1], I[t + 2]], ay = P.getY(a), az = P.getZ(a), by = P.getY(b) - ay, bz = P.getZ(b) - az, cy = P.getY(c) - ay, cz = P.getZ(c) - az, d = by * cz - cy * bz; if (Math.abs(d) < 1e-8) continue; const u = ((y - ay) * cz - cy * (z - az)) / d, v = (by * (z - az) - (y - ay) * bz) / d; if (u >= 0 && v >= 0 && u + v <= 1) best = Math.max(best, P.getX(a) + u * (P.getX(b) - P.getX(a)) + v * (P.getX(c) - P.getX(a))); }
  return best;
}
/** 顶掉初稿的那几件：往 roadsterGeo 的各个 Kit 里装。没有定稿返回 false */
export function shell(K, { cargo = 0 } = {}) {
  if (!ready('roadster')) return false; const P = parts(), put = (k, geo, o = {}) => into(k, null, { geo, ...o });
  for (const g of P.body) put(K.body, g); for (const n of ['glass', 'bumper', 'trunk', 'wheel', 'steer']) put(K[n], P[n]);
  const t = P.tail.clone(), C = t.attributes.color, S3 = t.attributes.pbr, q = new THREE.Color('#ff1404'); for (let i = 0; i < C.count; i++) { C.setXYZ(i, q.r, q.g, q.b); S3.setXYZ(i, 0.25, 0, 1); } put(K.tail, t);
  // 行李架不跟着后备箱盖走（上头还绑着箱子），四条腿撑在两边的翼子板上；堆了箱子就不画那两条空皮带
  put(K.cargo, P.rack, { y: 1, z: -1.5 }); if (!cargo) put(K.cargo, P.strap, { y: 1, z: -1.5 }); K.cargo.both((k, s) => { for (const [z, y] of [[-1.12, 1.0], [-1.8, 0.93]]) k.add(tube([[0.47 * s, 1.15, z], [0.6 * s, 1.14, z], [0.67 * s, y, z]], 0.02, 5, 6), CHR, 'chrome'); });
  K.body.both((k, s) => k.add(cyl(0.05, 0.05, 0.03, 12), '#2a1d1a', 'gloss', { x: 0.59 * s, y: 0.75, z: 2.094, rx: Math.PI / 2 })); // 大灯是一双睁大的眼：点上眼珠
  K.body.add(box(0.46, 0.05, 0.012, 0), '#fbeccb', 'fabric', { x: 0.915, y: 0.79, z: -1.42, ry: Math.PI / 2, rz: 0.12 }); return true; // 擦痕上贴的胶布
}
