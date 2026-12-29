/**
 * 青叶狐 · 刃轮(变身时才现)：后腰一枚金色光核、一对弧形刃座，九片弧形刃尾悬在身后排成扇轮，几道细长流光绕着走。
 * 刃尾的外形逐点描自定稿原画的背面：像素坐标，中线 x=1117、脚底 y=972、一米 492 像素；画面左边是角色左侧(+x)。只描左半，右半镜像。
 * 根端截在肩甲外沿之外，肩背整片露着；中间那片从头后面渐隐出来；外侧的往身后掠，手臂后摆碰不到。
 */
import * as THREE from 'three';
import { lineOf, saber, type Cut, type V2 } from './shell-edge';
import { DAY, ShellBuilder, type P3, type ShellMove, type ShellPal, type TailMotion } from './shell';

/** 翠玉绿，金色只给铭文、光核、拼接口与刃尖 */
export const LEAFOX_PAL: ShellPal = { beam: '#16ffae', gold: '#ffbb50' };

type Px = number[];
/** out/inn=绿刃外缘、内缘(根→拼接口) cut=拼接口中点 tout/tinn=金尖外缘、内缘(拼接口→尖) tcut=金尖根线中点 gly=铭文 [沿刃起,止,横向起,止] */
interface Trace { out: Px; inn: Px; cut: Px; tout: Px; tinn: Px; tcut: Px; gly?: [number, number, number, number] }
const TR: Trace[] = [
  { out: [1110, 208, 1105.5, 192, 1103.5, 176, 1102, 160, 1099.5, 140, 1098, 118, 1098, 96, 1099.5, 76], inn: [1123, 208, 1128.5, 192, 1131.5, 176, 1133, 160, 1135, 138, 1135.5, 114, 1134, 86, 1130, 58], cut: [1113, 65], tout: [1099, 72, 1101, 58, 1105, 42, 1112, 25, 1122, 7, 1134, -7], tinn: [1130, 54, 1129.5, 45, 1128, 35, 1127.5, 22, 1129, 7, 1134, -7], tcut: [1113, 60], gly: [.664, .858, .25, .79] },
  { out: [1046, 295, 1020, 281, 1000, 265, 980, 243, 960, 216, 948, 190, 940, 173], inn: [1046, 295, 1036, 272, 1020, 243, 1000, 214, 985, 188, 975, 158, 968, 133], cut: [952, 149], tout: [938, 163, 938, 150, 942, 125, 949, 103, 960, 80, 975, 60, 990, 45, 1005, 33], tinn: [967.5, 127, 967, 118, 967.5, 100, 971, 82, 978, 65, 990, 47, 1005, 33], tcut: [949, 142], gly: [.50, .70, .15, .66] },
  { out: [1023, 326, 990, 320, 960, 312, 930, 302, 905, 285, 885, 266, 872, 252], inn: [1023, 326, 1004, 309, 980, 292, 950, 274, 925, 255, 905, 232, 888, 205], cut: [877, 228], tout: [868, 245, 861, 225, 858, 200, 861, 170, 868, 148, 880, 122, 892, 103, 905, 89], tinn: [886, 200, 880, 185, 876, 165, 877, 145, 884, 122, 893, 105, 905, 89], tcut: [872, 223], gly: [.46, .665, .15, .66] },
  { out: [1005, 360, 975, 365, 945, 367, 920, 365, 895, 358, 870, 348, 843, 336], inn: [1005, 360, 990, 352, 965, 343, 930, 335, 900, 322, 870, 305, 842, 285], cut: [838, 312], tout: [836, 331, 822, 315, 808, 285, 801, 255, 799, 225, 801, 200, 805, 182, 810, 170], tinn: [838, 281, 822, 262, 810, 240, 803, 218, 802, 200, 805, 183, 810, 170], tcut: [831, 306], gly: [.44, .645, .15, .66] },
  { out: [1006, 396, 980, 408, 955, 420, 935, 428, 915, 432, 893, 429], inn: [1006, 396, 980, 392, 960, 392, 937, 394, 915, 396, 895, 395, 867, 392], cut: [879, 413], tout: [887, 427, 866, 418, 846, 402, 830, 382, 820, 363, 815, 346, 813, 330], tinn: [863, 392, 848, 385, 834, 374, 823, 360, 816, 345, 813, 330], tcut: [872, 411] },
];
const CY = 512 / 492, CORE: P3 = [0, CY, -.178], K = .98 / 492, X = (x: number) => (1117 - x) * K, Y = (y: number) => CY + (460 - y) * K; // 比身体更靠近镜头，缩一点，从身后六米看正好和原画一样大
/** 按玩家镜头(身后六米、俯角 0.32)对位：扇轮离镜头近，俯看会往下沉，整体先抬高这么多；正中一片再抬，看着才从头后面升起来 */
const UP = .075, UP0 = .101;
/** 扇面像一只浅碗：离中线越远越往身后掠；相邻两片前后错开 */
const Z = (x: number, y: number) => -.206 - .175 * Math.pow(Math.abs(x) / .65, 1.5) - .05 * Math.max(0, y - 1.5), STEP = [.005, 0, .036, .002, .044];
const px = (p: Px): V2[] => Array.from({ length: p.length / 2 }, (_, i) => [X(p[i * 2]), Y(p[i * 2 + 1])]);
/** 根端截短多少米(刃尖不动)：根尖停在肩甲尖外面一点，像从肩后长出来 */
const TRIM = [0, .045, .075, .066, .078];
/** 拼接口沿刃往外挪多少米：绿刃占到全长一半 */
const PUSH = [0, .028, .028, .028, .038];
const cat = (a: V2[], c: V2[]): V2[] => [...a, ...c];
/** 整条缘(绿刃接金尖)按新的拼接口重新切成两段：绿刃从根端截掉 d 米再收回成尖根；金尖中段加宽两成多 */
function recut(T: Trace, d: number, p: number): { C: Cut; t0: number } {
  const side = (a: Px, c: Px) => { const A = px(a), B = px(c), L = lineOf(cat(A, B)), n = L.getLength(), j = lineOf(A).getLength(), k = j + Math.hypot(B[0][0] - A[A.length - 1][0], B[0][1] - A[A.length - 1][1]); return { at: (s: number) => L.getPointAt(Math.min(1, Math.max(0, s / n))), n, j: j + p, k: k + p, j0: j }; }, o = side(T.out, T.tout), i = side(T.inn, T.tinn), mid = (a: V2, c: V2): V2 => [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2], v = (x: THREE.Vector3): V2 => [x.x, x.y];
  const out: V2[] = [], inn: V2[] = [], tout: V2[] = [], tinn: V2[] = [], N = 10, t0 = d / o.j;
  for (let m = 0; m <= N; m++) { const u = m / N, t = t0 + (1 - t0) * u, a = o.at(o.j * t), c = i.at(i.j * t), k = Math.min(1, u / .46) ** .8, x = (a.x + c.x) / 2, y = (a.y + c.y) / 2; out.push([x + (a.x - x) * k, y + (a.y - y) * k]); inn.push([x + (c.x - x) * k, y + (c.y - y) * k]); }
  for (let m = 0; m <= N; m++) { const t = m / N, a = o.at(o.k + (o.n - o.k) * t), c = i.at(i.k + (i.n - i.k) * t), k = .16 * Math.sin(Math.PI * Math.min(1, .12 + t * .96)) * (1 - .4 * t); tout.push([a.x + (a.x - c.x) * k, a.y + (a.y - c.y) * k]); tinn.push([c.x + (c.x - a.x) * k * .5, c.y + (c.y - a.y) * k * .5]); }
  const m0 = mid(v(o.at(o.j0)), v(i.at(i.j0))), dv: V2 = [px(T.cut)[0][0] - m0[0], px(T.cut)[0][1] - m0[1]], m1 = mid(out[N], inn[N]), m2 = mid(tout[0], tinn[0]);
  return { C: { out, inn, tout, tinn, cut: [m1[0] + dv[0], m1[1] + dv[1]], tcut: [m2[0] + dv[0], m2[1] + dv[1]] }, t0 };
}

/** 刃尾一片。r=从中间数第几片(0 中 4 最外) q=左 1 右 -1 */
function blade(b: ShellBuilder, r: number, q: 1 | -1) {
  const T = TR[r], tail = r ? r * 2 + (q > 0 ? 0 : 1) : 1, nb = r ? 7 : 6, C = r ? recut(T, TRIM[r], PUSH[r]).C : { out: px(T.out), inn: px(T.inn), cut: px(T.cut)[0], tout: px(T.tout), tinn: px(T.tinn), tcut: px(T.tcut)[0] };
  const [ox, oy] = C.out[0], w = r === 4 ? -10 * Math.PI / 180 : 0, cs = Math.cos(w), sn = Math.sin(w), G = T.gly, [ex, ey] = r === 4 ? [.016, -.020] : [0, 0]; // 最下一片往下转 10 度、往外挪一点：和上面那片的金尖分开，根尖也离开肩甲与护臂的尖
  b.piece('tail' + tail, { bone: 'hips', set: 'grand', at: r * .2, tail, root: CORE, clean: true, out: [0, 0, .1] }, () => saber(b, (x0, y0, h) => { const x = ox + ex + (x0 - ox) * cs - (y0 - oy) * sn, y = oy + ey + (x0 - ox) * sn + (y0 - oy) * cs + (r ? UP : UP0); return [x * q, y, Z(x, y - UP) + h - STEP[r]]; }, C,
    { nb, nt: r ? 6 : 5, tilt: r ? -.46 : 0, hs: r ? undefined : [0, .7, .62, 0], us: r ? undefined : [0, .5, .8, 1], rune: G && [G[0] * nb, G[1] * nb, G[2], G[3]], notch: r === 4 ? [.462, .525, .41, .50] : undefined, lite: true, fade: !r, aura: [.036 / DAY, .034 / DAY], ext: .7 })).one();
}

/** 光核与刃座 */
function core(b: ShellBuilder) {
  const [, cy, cz] = CORE, N = 14, at = (a: number, r: number, z: number, g: number, s = 0) => b.v([Math.sin(a) * r, cy + Math.cos(a) * r, cz + z], s, g), A = (i: number) => i / N * Math.PI * 2;
  b.piece('core', { bone: 'hips', set: 'grand', at: 0, clean: true, out: [0, 0, -.06] }, () => {
    const R = [[.0305, .004, 1.05], [.025, -.012, 1.2], [.013, -.021, 1.75]].map(([r, z, g]) => Array.from({ length: N }, (_, i) => at(A(i), r, z, g))), o = b.v([0, cy, cz - .024], 0, 2);
    for (let i = 0; i < N; i++) { const j = (i + 1) % N; for (const k of [0, 1]) b.f([R[k][i], R[k][j], R[k + 1][j], R[k + 1][i]].reverse(), 0, 0, [0, 0, 0, 0]); b.f([R[2][i], o, R[2][j]], 0, 0, [0, 0, 0]); }
    const r0 = Array.from({ length: N }, (_, i) => at(A(i), .033, 0, 1.2)), r1 = Array.from({ length: N }, (_, i) => at(A(i), .0385, -.002, 1.2)); for (let i = 0; i < N; i++) { const j = (i + 1) % N; b.f([r0[i], r0[j], r1[j], r1[i]], 0, 0, [.6, 0, 1, 0]); }
    b.glow(() => { const h = [.0385, .068 / DAY - .02].map(r => Array.from({ length: N }, (_, i) => at(A(i), r, -.002, 1))); for (let i = 0; i < N; i++) { const j = (i + 1) % N; b.f([h[0][i], h[0][j], h[1][j], h[1][i]], 0, 0, [0, 0, 0, 0]); } });
  }).one();
  // 一对弧形刃座：括住光核，九片刃都朝着它
  b.piece('seat', { bone: 'hips', set: 'grand', at: .1, clean: true, out: [.05, 0, -.05] }, () => {
    const n = 5, ring = Array.from({ length: n + 1 }, (_, i) => { const t = i / n, a = (28 + 128 * t) * Math.PI / 180, w = .010 * Math.sin(Math.PI * Math.min(1, .08 + t * .92)) + .0008, r = .062 + .010 * Math.sin(Math.PI * t), g = i < 1 || i > n - 1 ? .9 : 0; return [at(a, r - w, -.004, g, t), at(a, r + w * .1, -.015, g, t), at(a, r + w, -.004, g, t), at(a, r, .006, g, t)]; });
    for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const l = (k + 1) % 4; b.f([ring[i][k], ring[i + 1][k], ring[i + 1][l], ring[i][l]]); } b.f([...ring[0]]); b.f([...ring[n]].reverse()); for (const k of [0, 1, 2]) b.crease(ring.map(r => r[k]), k === 1 ? .3 : .7);
  }).both();
}

/** 流光：细长的光带，沿轨道一段一段地跑。pts 为 [x, y, 离扇面多远(负=更靠镜头)] */
function stream(b: ShellBuilder, id: string, pts: P3[], w: number, speed: number, phase: number, gold: number, n = 15) {
  b.piece(id, { bone: 'hips', set: 'grand', at: .9, tail: 10, root: CORE }, () => {
    const c = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, Z(x, y - UP) + z)), false, 'centripetal'); let o: number[] | null = null;
    b.flow(speed, phase, () => { for (let i = 0; i <= n; i++) { const t = i / n, p = c.getPointAt(t), d = c.getTangentAt(t), l = Math.hypot(d.x, d.y) || 1, k = [1, -1].map(s => b.v([p.x - d.y / l * w * s, p.y + d.x / l * w * s, p.z], t, gold)); if (o) b.f([o[0], k[0], k[1], o[1]], 0, 0, [0, 0, 0, 0]); o = k; } });
  }).one();
}

/** 几颗金色光点：[x, y](原画像素)，分两拨慢慢漂 */
const SPARK: Px = [1241, 87, 1335, 118, 1398, 152, 1402, 244, 1378, 268, 1440, 400, 1030, 189, 987, 247, 958, 122, 918, 295, 890, 354, 936, 402];
function sparks(b: ShellBuilder) {
  for (const k of [0, 1]) b.piece('spark' + k, { bone: 'hips', set: 'grand', at: .8, tail: 11 + k, root: CORE, clean: true }, () => { for (let i = k; i < SPARK.length / 2; i += 2) { const x = X(SPARK[i * 2]) * 1.02, y = Y(SPARK[i * 2 + 1]) + UP, r = .0046 + .0014 * Math.sin(i * 2.7), z = Z(x, y - UP) - .03 - .05 * Math.abs(Math.sin(i * 1.9)), v = [[0, r * 1.35], [-r, 0], [0, -r * 1.35], [r, 0]].map(([a, c]) => b.v([x + a, y + c, z], .5, 1.07)); b.f(v, 0, 0, [0, 0, 0, 0]); } }).one();
}

/** 九片刃各自的弹簧：跑动往后倒，转身外侧先甩，出手一收一放，静着慢慢呼吸；散去时向中间合拢。髋部的扭动另由 ShellInst 直接抵消，跑起来扇面才张得开、站得稳 */
const motion = (): TailMotion => {
  const S = Array.from({ length: 9 }, () => ({ p: [0, 0, 0], v: [0, 0, 0] })); let t = Math.random() * 9;
  return (dt: number, m: ShellMove, out: THREE.Vector4[], on: number) => {
    dt = Math.min(dt, .05); t += dt; const cl = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x)), run = cl(m.vz / 8, -.35, 1.1), turn = cl(m.turn, -7, 7), n = Math.ceil(dt / .017), h = dt / n;
    for (let i = 0; i < 9; i++) {
      const r = (i + 1) >> 1, q = i === 0 ? 0 : i % 2 ? 1 : -1, s = S[i], ph = t * 1.35 - r * .62, far = r / 4, K = 46 + r * 16, C = 7.6 + r * 1.1; // 越靠外弹簧越硬，先动、动得也多；正中那片只微微后仰，免得跑起来压住后脑
      const to = [-run * (.12 + .16 * Math.sqrt(far)) + cl(m.vy * .035, -.22, .22) + Math.sin(ph) * .022 - m.hit * .08, q * (Math.max(0, run) * (.05 + .10 * far) + m.hit * (.05 + .09 * far) + Math.sin(ph + .9) * .02) - turn * (.035 + .05 * far) - m.vx * .03, q * (run * .03 * r + m.hit * .115 * r - cl(-m.vy * .02, -.05, .12) * r * .35 + Math.sin(ph + .4) * .012 * r) - turn * .012 * r];
      for (let k = 0; k < n; k++) for (let j = 0; j < 3; j++) { s.v[j] += ((to[j] - s.p[j]) * K - s.v[j] * C) * h; s.p[j] += s.v[j] * h; }
      const e = cl((on - r * .11) / .5, 0, 1), o = 1 - (1 - e) ** 3, over = Math.sin(e * Math.PI) * .09 * r; out[i].set(s.p[0] * o, s.p[1] * o, s.p[2] * o + q * ((1 - o) * FOLD[r] - over * .35), .45 + .55 * o + Math.sin(ph) * .008);
    }
    const c = S[0].p; out[9].set(c[0] * .8, (S[1].p[1] + S[2].p[1]) * .5, 0, 1); for (const k of [0, 1]) { const w = t * (k ? .23 : .31) + k * 2; out[10 + k].set(c[0] + Math.sin(w * 1.7) * .03, Math.cos(w * 1.3) * .05, Math.sin(w) * (k ? -.09 : .09), 1 + Math.sin(w * 2.1) * .03); }
  };
};
/** 合拢时各片往中间收多少弧度 */
const FOLD = [0, .34, .62, .9, 1.12];

export function buildLeafoxWheel(): THREE.BufferGeometry {
  const b = new ShellBuilder();
  // 人后面一团柔光、脚下一圈地光：夜里浓、白天淡
  b.piece('orb', { bone: 'hips', set: 'grand', at: .3 }, () => b.orb([0, 1.36, -.02], .62, { push: .42 })).one(); b.piece('floor', { bone: 'root', set: 'grand', at: 0 }, () => b.orb([0, .02, 0], .56, { flat: true })).one();
  core(b); blade(b, 0, 1); for (let r = 1; r < 5; r++) for (const q of [1, -1] as const) blade(b, r, q);
  // 一道大弧串起各片的拼接口，两侧各两道绕着外侧刃尖的勾子
  const arc = (a0: number, a1: number, rx: number, ry: number, cy: number, z: (t: number) => number, n = 9): P3[] => Array.from({ length: n }, (_, i) => { const t = i / (n - 1), a = (a0 + (a1 - a0) * t) * Math.PI / 180; return [Math.sin(a) * rx, cy + Math.cos(a) * ry, z(t)]; });
  stream(b, 'arc', arc(-112, 112, .544, .534, 1.297 + UP, () => -.035, 11), .0068, .16, 0, .35, 30);
  const side = (id: string, p: Px, z: number[], w: number, speed: number, ph: number, gold: number) => { for (const q of [1, -1]) stream(b, id + (q > 0 ? 'L' : 'R'), z.map((d, i): P3 => [-q * X(p[i * 2]), Y(p[i * 2 + 1]) + UP, d]), w, speed, ph + (q > 0 ? .4 : 0), gold); };
  side('hook', [1262, 440, 1330, 453, 1400, 440, 1462, 396, 1493, 335, 1487, 270, 1452, 216, 1408, 196, 1376, 208], [-.03, .02, .05, .04, 0, -.05, -.08, -.07, -.04], .0112, .26, .1, .1); side('sweep', [1230, 414, 1288, 444, 1342, 470, 1378, 502, 1386, 540], [-.02, -.05, -.07, -.05, 0], .0095, .34, .5, .45);
  sparks(b); const g = b.build(); Object.assign(g.userData, { motion, film: .45, stiff: .72, time: [.95, .45] }); return g;
}
