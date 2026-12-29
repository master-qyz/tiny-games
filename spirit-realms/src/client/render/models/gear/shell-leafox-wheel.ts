/** 青叶狐 · 九尾刃轮。左半扇在腰心的局部平面描线，沿深度错开，给摆臂留空。 */
import * as THREE from 'three';
import { FOX_RUNE, tile } from './shell-leafox-rune';
import { Edge, type Row } from './shell-edge';
import { DAY, ShellBuilder, type P3, type ShellMove, type ShellPal, type TailMotion } from './shell';

export const LEAFOX_PAL: ShellPal = { beam: '#16ffae', gold: '#ffbb50' };

const CY = 512 / 492, CORE: P3 = [0, CY, -.178], K = .00237;
const Z = (x: number, y: number) => -.206 - .145 * Math.pow(Math.abs(x) / .75, 1.5) - .05 * Math.max(0, y - 1.5);
const Y = (y: number) => CY + (458 - y) * K + .091;
const STEP = [.005, 0, .036, .002, .044];
// 每站 [离中线多远, 纵坐标, 全宽]。倒数第三站接金尖；内外两条金弧只在首尾合拢，孔里直接透景。
const PATH: P3[][] = [
  [[0, 219, 0], [0, 192, 39], [1, 138, 61], [3, 92, 58], [-3, 51, 37], [-33, 12, 0]],
  [[68, 289, 0], [100, 249, 31], [137, 191, 57], [148, 133, 51], [131, 87, 34], [87, 48, 0]],
  [[98, 324, 0], [157, 296, 30], [207, 252, 56], [227, 203, 49], [229, 167, 31], [208, 124, 0]],
  [[119, 364, 0], [172, 354, 30], [229, 333, 54], [277, 305, 54], [298, 266, 36], [285, 206, 0]],
  [[125, 396, 0], [174, 407, 28], [221, 416, 48], [263, 412, 40], [295, 392, 25], [311, 350, 0]],
];

function blade(b: ShellBuilder, r: number, q: 1 | -1) {
  const tail = r ? r * 2 + (q > 0 ? 0 : 1) : 1;
  b.piece('tail' + tail, { bone: 'hips', set: 'grand', at: r * .2, tail, root: CORE, clean: true, out: [0, 0, .1] }, () => {
    const path = new THREE.CatmullRomCurve3(PATH[r].map(p => new THREE.Vector3(...p)), false, 'catmullrom');
    const e = new Edge(b, (x, y, h) => [x * q, y, Z(x, y) + h - STEP[r]]);
    // 两道金弧共用刃身的横坐标。第 2、3 列在青段重合，岔开后中间不铺面。
    const rows: Row[] = [], across: number[] = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16, s = i <= 9 ? i * .64 / 9 : .64 + (i - 9) * .36 / 7;
      const p = path.getPoint(t), d = path.getTangent(t), l = Math.hypot(d.x, d.y);
      const gap = i > 9 && i < 16 ? Math.sin((i - 9) * Math.PI / 7) ** .6 : 0;
      const us = [0, .22, .58 - .21 * gap, .58 + .24 * gap, 1], w = p.z * K * .88;
      const pts = us.map((u): P3 => {
        const v = (u - .5) * w / l, h = Math.min(.014, w * .17) * Math.sin(u * Math.PI);
        return [p.x * K + v * d.y, Y(p.y) + v * d.x, -h + (r ? (u - .5) * w * .18 : 0)];
      });
      const ids: number[] = [];
      us.forEach((u, j) => {
        if (j && (!i || i === 16 || u === us[j - 1])) { ids.push(ids[j - 1]); return; }
        const id = e.put(pts[j], s, i >= 9 ? 1 : !r && i < 3 ? i / 3 - 1 : 0);
        ids.push(id); across[id] = !i || i === 16 ? .5 : u;
      });
      const prev = rows[i - 1];
      rows.push({ q: [pts], id: [ids], g: [], s });
      if (!prev) continue;
      for (const j of [0, 1, 3]) {
        const k = j + 1, a = prev.q[0], v = prev.id[0];
        e.face([a[j], a[k], pts[k], pts[j]], [v[j], v[k], ids[k], ids[j]], 0, 0, [0, k === 4 ? 1 : 0, 0, !j ? 1 : 0]);
      }
    }
    e.aura(rows, i => i < 8 ? 0 : i === 8 ? .32 : 1, .026 / DAY, .022 / DAY);
    b.mapUV((_, s, i) => tile(7, across[i] ?? .5, s));
  }).one();
}

/** 光核与刃座 */
function core(b: ShellBuilder) {
  const [, cy, cz] = CORE, N = 14, at = (a: number, r: number, z: number, g: number, s = 0) => b.v([Math.sin(a) * r, cy + Math.cos(a) * r, cz + z], s, g), A = (i: number) => i / N * Math.PI * 2;
  b.piece('core', { bone: 'hips', set: 'grand', at: 0, clean: true, out: [0, 0, -.06] }, () => {
    const R = [[.0305, .004, 1.05], [.025, -.012, 1.2], [.013, -.021, 1.75]].map(([r, z, g]) => Array.from({ length: N }, (_, i) => at(A(i), r, z, g))), o = b.v([0, cy, cz - .024], 0, 2);
    for (let i = 0; i < N; i++) { const j = (i + 1) % N; for (const k of [0, 1]) b.f([R[k][i], R[k][j], R[k + 1][j], R[k + 1][i]].reverse(), 0, 0, [0, 0, 0, 0]); b.f([R[2][i], o, R[2][j]], 0, 0, [0, 0, 0]); }
    const r0 = Array.from({ length: N }, (_, i) => at(A(i), .033, 0, 1.2)), r1 = Array.from({ length: N }, (_, i) => at(A(i), .0385, -.002, 1.2)); for (let i = 0; i < N; i++) { const j = (i + 1) % N; b.f([r0[i], r0[j], r1[j], r1[i]], 0, 0, [.6, 0, 1, 0]); }
    const rim = [.046, .051].map(r => Array.from({ length: N }, (_, i) => at(A(i), r, -.016, 1)));
    for (let i = 0; i < N; i++) { const j = (i + 1) % N; b.f([rim[0][i], rim[0][j], rim[1][j], rim[1][i]], 1, 0, [0, 0, 0, 0]); }
    b.glow(() => { const h = [.0385, .068 / DAY - .02].map(r => Array.from({ length: N }, (_, i) => at(A(i), r, -.002, 1))); for (let i = 0; i < N; i++) { const j = (i + 1) % N; b.f([h[0][i], h[0][j], h[1][j], h[1][i]], 0, 0, [0, 0, 0, 0]); } });
    b.mapUV(([x, y]) => tile(15, Math.abs(x) / .052, .5 + (y - cy) / .104));
  }).one();
  // 一对弧形刃座：括住光核，九片刃都朝着它
  b.piece('seat', { bone: 'hips', set: 'grand', at: .1, clean: true, out: [.05, 0, -.05] }, () => {
    const n = 5, ring = Array.from({ length: n + 1 }, (_, i) => { const t = i / n, a = (28 + 128 * t) * Math.PI / 180, w = .010 * Math.sin(Math.PI * Math.min(1, .08 + t * .92)) + .0008, r = .062 + .010 * Math.sin(Math.PI * t), g = i < 1 || i > n - 1 ? .9 : 0; return [at(a, r - w, -.004, g, t), at(a, r + w * .1, -.015, g, t), at(a, r + w, -.004, g, t), at(a, r, .006, g, t)]; });
    for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const l = (k + 1) % 4; b.f([ring[i][k], ring[i + 1][k], ring[i + 1][l], ring[i][l]]); } b.f([...ring[0]]); b.f([...ring[n]].reverse()); for (const k of [0, 1, 2]) b.crease(ring.map(r => r[k]), k === 1 ? .3 : .7);
    b.mapUV(([x, y]) => tile(15, x / .08, .5 + (y - cy) / .16));
  }).both();
}

// 折角处沿角平分线挤出，两段共用横断面，转角不重叠。两侧只框住外围，不跨过头顶。
const FRAME: P3[][] = [
  [[161, 60, 0], [251, 115, 6], [248, 135, 6], [272, 138, 5], [313, 204, 0]],
  [[338, 248, 1], [356, 283, 7], [344, 333, 5], [328, 361, 0]],
  [[334, 392, 1], [273, 465, 6], [238, 465, 6], [238, 481, 5], [174, 498, 0]],
];
function frame(b: ShellBuilder) {
  b.piece('frame', { bone: 'hips', set: 'grand', at: .9, tail: 10, root: CORE, clean: true }, () => {
    const across: number[] = [];
    for (const line of FRAME) {
      const dir = (i: number) => new THREE.Vector2(line[i + 1][1] - line[i][1], line[i][0] - line[i + 1][0]).normalize();
      let prev: number[] = [];
      line.forEach(([x, y, w], i) => {
        const a = dir(Math.max(0, i - 1)), d = dir(Math.min(i, line.length - 2));
        const n = a.clone().add(d).multiplyScalar(Math.max(1, w) * 1.35 / (1 + a.dot(d)));
        const pair = [1, -1].map(k => b.v([(x + k * n.x) * K, Y(y + k * n.y), Z(x * K, Y(y))], i / (line.length - 1)));
        across[pair[0]] = 0; across[pair[1]] = 1;
        if (i) b.f([prev[0], prev[1], pair[1], pair[0]], 1, 0, [0, 0, 0, 0]);
        prev = pair;
      });
    }
    b.mapUV(([, y], _, i) => tile(15, across[i], y - 1));
  }).both();
  b.piece('gem', { bone: 'hips', set: 'grand', at: .8, tail: 11, root: CORE, clean: true }, () => {
    for (const [x, y] of [[67, 114], [184, 162], [258, 250], [221, 370]]) {
      const ring = (r: number) => [[0, -14], [9, 0], [0, 14], [-9, 0]].map(([dx, dy]) =>
        b.v([(x + dx * r) * K, Y(y + dy * r), Z(x * K, Y(y)) - .042], .5 + dy / 40, 1));
      const a = ring(1), c = ring(.47);
      for (let j = 0; j < 4; j++) { const k = (j + 1) % 4; b.f([a[j], a[k], c[k], c[j]], 1, 0, [0, 0, 0, 0]); }
    }
    b.mapUV(([x, y]) => tile(15, x, y - 1));
  }).both();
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
    const c = S[0].p; out[9].set(c[0] * .8, (S[1].p[1] + S[2].p[1]) * .5, 0, 1 + .016 * Math.sin(t * 1.5)); out[10].copy(out[9]); out[10].w = 1 + .012 * Math.sin(t * 1.8);
  };
};
/** 合拢时各片往中间收多少弧度 */
const FOLD = [0, .34, .62, .9, 1.12];

export function buildLeafoxWheel(): THREE.BufferGeometry {
  const b = new ShellBuilder();
  // 人后面一团柔光、脚下一圈地光：夜里浓、白天淡
  b.piece('orb', { bone: 'hips', set: 'grand', at: .3 }, () => b.orb([0, 1.36, -.02], .62, { push: .42 })).one(); b.piece('floor', { bone: 'root', set: 'grand', at: 0 }, () => b.orb([0, .02, 0], .56, { flat: true })).one();
  core(b); blade(b, 0, 1); for (let r = 1; r < 5; r++) for (const q of [1, -1] as const) blade(b, r, q);
  frame(b); const g = b.build(undefined, FOX_RUNE); Object.assign(g.userData, { motion, film: .45, stiff: .72, time: [.95, .45] }); return g;
}
