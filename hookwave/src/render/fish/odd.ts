// 不走放样的六种身体：乌贼、章鱼、水母、蟹、龟、鹦鹉螺。返回「嘴」的位置（线系在那里）。
// 头足类与水母是「外套 / 伞顶」朝 -z（逃窜方向），腕足拖在后面，嘴在腕足根部。
import { clamp, lerp, smooth } from '../../core/math';
import { Rng } from '../../core/rng';
import { eyeball } from './body';
import { sheet } from './fins';
import { type Geo, MAT, TY, type V3, add, cross, mad, mix3, mul, norm, sub } from './geo';
import { curve, type Spec } from './spec';
const PI = Math.PI, TAU = PI * 2;
type Mouth = { s: number; p: V3 };
export function odd(g: Geo, S: Spec): Mouth | null {
  switch (S.plan) { case 'squid': return squid(g, S); case 'octo': return octo(g, S); case 'jelly': return jelly(g, S); case 'crab': return crab(g, S); case 'turtle': return turtle(g, S); case 'nautilus': return nautilus(g, S); default: return null; }
}
/** 绕 z 轴的回转体皮面，截面椭圆；rx ry cy 为半宽、半高、中心高 */
function sac(g: Geo, S: Spec, s0: number, s1: number, nr: number, na: number, f: (t: number) => { rx: number; ry: number; cy: number }, o: { mat?: number; px?: [number, number]; dk?: number; flex?: (t: number) => number; m1?: (phi: number) => number; key?: string; ease?: (t: number) => number } = {}): void {
  g.part(o.mat ?? MAT.skin, o.px?.[0] ?? 512, o.px?.[1] ?? 384, o.key); let q = 0, last = s0;
  g.grid(nr, na, (u, v, _i, j) => {
    const t = o.ease ? o.ease(u) : u, s = lerp(s0, s1, t), { rx, ry, cy } = f(t), a = v * TAU, r = (rx + ry) / 2; if (j === 0) { q += (s - last) / Math.max(0.03, TAU * r); last = s; }
    g.s = clamp(s); g.flex = o.flex?.(t) ?? 0; g.kx = s; const sd = v <= 0.5 ? v * 2 : v * 2 - 2; g.ky = sd * PI * r; g.m1 = o.m1 ? o.m1(Math.abs(sd)) : Math.abs(sd); g.m2 = 0.3; g.m3 = 1; g.du = (q * S.rows) / 8; g.dv = (v * S.rows) / 8; g.dk = o.dk ?? S.tile[2];
    g.vert(Math.sin(a) * rx, cy + Math.cos(a) * ry, s - 0.5, u, v);
  });
}
/** 腕足 / 触腕：锥管，内侧有吸盘 */
function arm(g: Geo, S: Spec, path: V3[], r: (t: number) => number, sides: number, ang: number, amp: number, ph: number, key: string, suck = 26): void {
  g.part(MAT.arm, 256, 64, key); const ax: V3 = [Math.sin(ang) * amp, Math.cos(ang) * amp, 0];
  g.tube(path, r, sides, (t, i) => { g.type = TY.tent; g.flex = t; g.ph = ph; g.bx = ax[0]; g.by = ax[1]; g.bz = ax[2]; g.bw = 0; g.s = clamp(path[i][2] + 0.5); g.m1 = 0.5; g.m2 = 0.5; g.m3 = suck; g.dk = 0.3 * S.tile[2]; g.du = t * 6; g.dv = 1; }, { up: [Math.sin(ang), Math.cos(ang), 0], cap: true });
}
/** 海天使：不是乌贼，是会飞的裸螺——圆头、两只小角、细颈、锥形的身子，一对翼由 extras 的 wings 给 */
function angel(g: Geo, S: Spec): Mouth {
  const D = S.detail, na = [8, 18, 36][D]!, prof = curve([[0, 0.05], [0.05, 0.34], [0.12, 0.5], [0.19, 0.46], [0.25, 0.3], [0.34, 0.5], [0.46, 0.66], [0.6, 0.56], [0.8, 0.26], [1, 0.02]]);
  sac(g, S, 0, 0.94, [8, 30, 60][D]!, na, (t) => ({ rx: (S.w / 2) * prof(t), ry: (S.h / 2) * prof(t), cy: 0 }), { px: [640, 320], ease: (t) => lerp(t * t, t, 0.7) });
  for (const sd of [1, -1]) { const path: V3[] = []; for (let i = 0; i <= 8; i++) { const t = i / 8; path.push([sd * (S.w * 0.13 + t * 0.03), S.h * 0.16 + t * 0.085, -0.44 - t * 0.035]); } g.part(MAT.horn, 24, 48, 'angelhorn'); g.tube(path, (t) => 0.019 * (1 - 0.75 * t) + 0.002, [4, 7, 12][D]!, () => { g.type = TY.body; g.s = 0.07; g.m1 = 0; g.de = 2; });
    const p: V3 = [sd * S.w * 0.2, S.h * 0.05, -0.415]; eyeball(g, D, p, norm([sd, 0.15, -0.45]), S.w * 0.062, sd, 0.085, { bulge: 0.5 }); }
  return { s: 0.01, p: [0, 0, -0.49] };
}
function squid(g: Geo, S: Spec): Mouth {
  if (S.id === 'seaangel') return angel(g, S);
  const D = S.detail, R = S.w / 2, H = S.h / 2, na = [8, 20, 40][D], prof = curve([[0, 0.02], [0.06, 0.24], [0.2, 0.62], [0.45, 0.94], [0.7, 1], [0.93, 0.92], [1, 0.97]]), m = 0.5;
  const f = (t: number) => { const k = prof(t) * Math.min(1, Math.sqrt(t * 14 + 0.002)); return { rx: R * k, ry: H * k, cy: 0 }; };
  sac(g, S, 0, m, [8, 26, 56][D], na, f, { px: [640, 420], ease: (t) => lerp(t * t, t, 0.6) });
  if (D) sac(g, S, m, m - 0.05, 3, na, (t) => ({ rx: R * lerp(0.97, 0.78, t), ry: H * lerp(0.97, 0.78, t), cy: 0 }), { px: [32, 128], m1: () => 0.95 }); // 外套口的翻边
  const hd = curve([[0, 0.7], [0.3, 0.82], [0.62, 0.86], [1, 0.62]]); sac(g, S, m - 0.03, 0.63, [3, 8, 16][D], na, (t) => ({ rx: R * hd(t), ry: H * hd(t) * 0.92, cy: 0 }), { px: [160, 256] });
  for (const sd of [1, -1]) { // 尾鳍：宽菱形肉鳍，一条波从前走到后
    sheet(g, { base: (u) => { const s = lerp(0.015, 0.27, u), k = f(s / m); return [sd * k.rx * 0.82, H * 0.12, s - 0.5]; }, dir: (_u, v) => norm([sd, 0.1 - v * 0.15, 0.12 + v * 0.1]), len: (u) => R * 1.75 * Math.pow(Math.sin(PI * clamp(0.07 + 0.86 * u)), 0.8), nu: [4, 12, 26][D], nv: [1, 4, 8][D], rays: 1, style: 2, mat: MAT.fin, amp: 0.016, key: 'sqfin' + sd, px: [220, 160], de: 1, flip: sd < 0 });
    const p: V3 = [sd * R * 0.8, H * 0.05, 0.56 - 0.5], e = norm([sd, 0.12, -0.05]); eyeball(g, D, p, e, S.w * 0.17 * clamp((S.look.eye ?? 1), 0.5, 2), sd, 0.56, { bulge: 0.5, pupil: 0, skin: (a, rho) => { const r = S.w * 0.17 * rho, q: V3 = [p[0] - sd * 0.006, p[1] + Math.cos(a) * r, p[2] + Math.sin(a) * r]; return { p: q, set: () => { g.kx = q[2] + 0.5; g.ky = q[1] * 3; g.m1 = 0.4; g.m2 = 0.3; g.m3 = 1; } }; } });
  }
  const n = [4, 8, 8][D], sides = [3, 6, 10][D], seg = [4, 10, 22][D], rng = new Rng(S.seed);
  for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * TAU, L = 0.32 + 0.05 * rng.next(), path: V3[] = []; for (let k = 0; k <= seg; k++) { const t = k / seg, r = R * (0.42 + 0.42 * Math.sin(t * PI * 0.8) - 0.15 * t); path.push([Math.sin(a) * r, Math.cos(a) * r * 0.9 - 0.01 * t, 0.115 + t * L]); } arm(g, S, path, (t) => 0.0165 * (R / 0.085) * Math.pow(1 - t, 0.8) + 0.0012, sides, a, 0.028, i * 1.7, 'arm'); }
  const far = S.ex.has('whiskers') ? 2.3 : 1; if (D) for (const sd of [1, -1]) { const path: V3[] = []; for (let k = 0; k <= seg; k++) { const t = k / seg; path.push([sd * (R * 0.45 + 0.03 * Math.sin(t * 5 + sd) * far), -H * 0.3 - 0.02 * t, 0.115 + t * 0.385 * far]); } arm(g, S, path, (t) => (0.0062 + 0.0125 * Math.exp(-(((t - 0.88) / 0.085) ** 2))) * (R / 0.085) * (t > 0.97 ? 0.5 : 1), sides, PI, 0.032, sd * 2.4, 'tentacle', 40); }
  return { s: 0.62, p: [0, 0, 0.16] };
}
function octo(g: Geo, S: Spec): Mouth {
  const D = S.detail, R = S.w / 2, H = S.h / 2, na = [8, 20, 38][D], pr = curve([[0, 0.1], [0.08, 0.5], [0.3, 0.96], [0.5, 1], [0.72, 0.72], [0.86, 0.66], [1, 0.7]]);
  const f = (t: number) => { const k = pr(t) * Math.min(1, Math.sqrt(t * 9 + 0.004)); return { rx: R * k * (t > 0.7 ? 1.02 : 0.95), ry: H * k, cy: lerp(H * 0.35, 0, smooth(0.2, 0.9, t)) }; };
  sac(g, S, 0, 0.42, [8, 24, 48][D], na, f, { px: [512, 448], ease: (t) => lerp(t * t, t, 0.6), flex: (t) => 0.6 * Math.sin(PI * clamp(t * 1.3)) });
  for (const sd of [1, -1]) { const p: V3 = [sd * R * 0.55, H * 0.62, 0.335 - 0.5], N = norm([sd * 0.8, 0.62, 0.05]), r = 0.021 * clamp(S.look.eye ?? 1, 0.5, 2) * (S.w / 0.26); eyeball(g, D, mad(p, N, r * 0.5), N, r, sd, 0.335, { bulge: 0.55, pupil: 2, skin: (a, rho) => { const q: V3 = [p[0] - N[0] * r * (rho - 0.9) * 1.1, p[1] + Math.cos(a) * r * rho - r * (rho - 0.9) * 0.8, p[2] + Math.sin(a) * r * rho]; return { p: q, set: () => { g.kx = q[2] + 0.5; g.ky = q[1] * 2; g.m1 = 0.28; g.m2 = 0.3; g.m3 = 1; } }; } }); }
  if (D) { g.part(MAT.skin, 64, 64); g.m1 = 0.6; g.m2 = 0.3; g.m3 = 1; g.tube([[R * 0.4, -H * 0.35, -0.2], [R * 0.62, -H * 0.5, -0.17], [R * 0.72, -H * 0.62, -0.125]], (t) => 0.021 - 0.008 * t, 10, (t) => { g.s = 0.34; g.dk = 0.5; g.kx = 0.3 + t * 0.05; }); }
  const sides = [4, 8, 12][D], seg = [5, 14, 30][D], n = 8, rng = new Rng(S.seed), z0 = -0.095, paths: V3[][] = [];
  for (let i = 0; i < n; i++) { // 腕根外撇、中段拖直、梢头卷起
    const a = ((i + 0.5) / n) * TAU, L = 0.56 + 0.05 * rng.next(), path: V3[] = [], cu = rng.range(1.5, 3.4) * (rng.chance(0.5) ? 1 : -1); let th = 0.95, x = R * 0.55, z = z0;
    for (let k = 0; k <= seg; k++) { const t = k / seg; path.push([Math.sin(a) * x, Math.cos(a) * x * 0.82 - 0.02 * t, z]); th = lerp(0.95, -0.12, smooth(0, 0.42, t)) + cu * Math.pow(Math.max(0, t - 0.62) / 0.38, 1.6) + 0.22 * Math.sin(t * 6 + i); x += (Math.sin(th) * L) / seg; z += (Math.cos(th) * L) / seg; }
    paths.push(path); arm(g, S, path, (t) => 0.036 * (S.w / 0.26) * Math.pow(1 - t, 0.85) * (1 - 0.1 * t) + 0.0016, sides, a, 0.034, i * 2.1, 'oarm' + (i % 2), 34);
  }
  if (D) for (let i = 0; i < n; i++) { const A = paths[i], B = paths[(i + 1) % n], m = Math.round(seg * 0.42), a = ((i + 1) / n) * TAU; g.part(MAT.skin, 96, 64, 'web'); // 腕间膜
    g.grid(m, D === 2 ? 6 : 3, (u, v, k) => { const p = mix3(A[k], B[k], v), sag = Math.sin(v * PI) * (0.18 + 0.75 * u) * 0.32, c: V3 = [0, 0, z0 + 0.02], q = mix3(p, mix3(c, p, 0.62), sag); g.type = TY.tent; g.flex = u * 0.42; g.ph = i * 2.1 + v * 2.1; g.bx = Math.sin(a) * 0.034; g.by = Math.cos(a) * 0.034; g.s = clamp(q[2] + 0.5); g.kx = 0.4 + u * 0.2; g.ky = v * 0.1 + i; g.m1 = 0.35 + 0.35 * u; g.m2 = 0.3; g.m3 = 1; g.dk = 0.5; g.du = u * 2; g.dv = v * 2; g.vert(q[0], q[1], q[2], u, v); }); }
  return { s: 0.44, p: [0, -0.02, -0.02] };
}
function jelly(g: Geo, S: Spec): Mouth {
  const D = S.detail, R = S.w / 2, ball = S.id === 'mirrorball', mow = S.id === 'manowar', H = ball ? S.w * 0.5 : mow ? S.h * 0.36 : S.h * 0.66, ax = mow ? 1.75 : 1, ay = mow ? 0.72 : 1, na = [10, 32, 64][D], lob = ball || mow ? 0 : 16, z0 = -0.5, rng = new Rng(S.seed);
  // 镜球是一只真的球；僧帽水母是横卧的气囊，顶上一道帆冠；其余是伞
  const bell = (u: number): [r: number, z: number] => { if (ball || mow) { const a = u * (ball ? 2.45 : 2.2); return [R * Math.sin(a), H * (1 - Math.cos(a))]; } const a = u * 1.72; return [R * Math.sin(Math.min(a, PI / 2)) * (a > PI / 2 ? 1 - 0.5 * (a - PI / 2) : 1), H * (1 - Math.cos(a)) * 0.92]; };
  const st = (u: number, v: number) => { g.type = TY.bell; g.flex = u; g.bw = 1; g.bx = 1; g.by = 0.012; g.ph = v * TAU * 3; g.kx = u; g.ky = v; };
  g.part(MAT.bell, 384, 512); g.m1 = lob; g.m2 = 1; g.de = ball ? 2 : 3;
  g.grid([5, 14, 26][D], na, (u, v) => { const [r, z] = bell(u), a = v * TAU, sc = 1 - 0.05 * smooth(0.8, 1, u) * (0.5 - 0.5 * Math.cos(a * lob)); st(u, v); g.s = clamp(z); g.dk = 0.12; g.du = u * 4; g.dv = v * 8; g.vert(Math.sin(a) * r * sc * ax, Math.cos(a) * r * sc * ay, z0 + z + 0.018 * smooth(0.8, 1, u) * Math.cos(a * lob), u, v); }); // 伞面
  if (D) { g.part(MAT.bell, 128, 256); g.m1 = lob; g.m2 = 0.55; g.de = 3; g.grid(D === 2 ? 12 : 6, na, (u, v) => { const [r, z] = bell(1 - u), a = v * TAU, k = lerp(0.98, 0.72, smooth(0, 1, u)); st(1 - u, v); g.s = clamp(z); g.vert(Math.sin(a) * r * k * ax, Math.cos(a) * r * k * ay, z0 + z * 0.96 + 0.05 * smooth(0, 1, u), u, v); });
    for (let i = 0; i < 4; i++) { const a = (i / 4 + 0.125) * TAU, path: V3[] = []; const ns = D === 2 ? 16 : 8; for (let k = 0; k <= ns; k++) { const b = (k / ns) * 4.6 - 2.3, r = R * 0.21; path.push([Math.sin(a) * R * 0.36 + Math.sin(a + b) * r, Math.cos(a) * R * 0.36 + Math.cos(a + b) * r, z0 + H * 0.42]); } g.part(MAT.bulb, 64, 24, 'gonad'); g.de = 1; g.tube(path, (t) => 0.011 * Math.sin(PI * clamp(t * 0.9 + 0.05)) + 0.001, D === 2 ? 6 : 4, (t) => { g.type = TY.bell; g.flex = 0.35; g.bw = 0.7; g.bx = 1; g.s = H * 0.42; g.kx = t; }); } }
  if (mow) sheet(g, { base: (u) => { const x = (u - 0.5) * 1.84, q = Math.sqrt(Math.max(0, 1 - x * x)); return [x * R * ax, 0, z0 + H * (1 - q) + 0.012]; }, dir: (u, v) => norm([(u - 0.5) * 0.5, 0.12 * Math.sin(u * 14) * v, -1]), len: (u) => H * 0.85 * Math.pow(Math.sin(PI * clamp(0.04 + 0.92 * u)), 0.6) * (0.93 + 0.07 * Math.sin(u * 46)), nu: [4, 16, 34][D]!, nv: [1, 3, 6][D]!, rays: 22, style: 0, type: TY.fin, s: 0.05, amp: 0.006, key: 'crest', px: [300, 120] });
  const seg = [4, 14, 30][D], end = z0 + H;
  for (let i = 0; i < (D ? 4 : 2); i++) { // 口腕：起皱的纱带
    const a = (i / 4) * TAU + 0.4, L = 0.98 - H * 0.55; g.part(MAT.fin, 128, 300, 'oral' + (i & 1)); g.m1 = 3; g.m2 = 3; g.m3 = i; g.de = 1;
    g.grid(seg, D ? 6 : 1, (t, v) => { const w = (0.055 + 0.03 * Math.sin(t * 9)) * (1 - t * 0.72) * (0.4 + 0.6 * smooth(0, 0.12, t)), x = (v - 0.5) * 2, fr = Math.sin(t * 34 + i * 2) * Math.abs(x) * 0.02 * (1 - t * 0.5), r = 0.022 + 0.035 * t; g.type = TY.tent; g.flex = t; g.ph = i * 1.6 + x * 0.35; g.bx = Math.cos(a) * 0.055; g.by = Math.sin(a) * 0.055; const z = z0 + H * 0.5 + t * L; g.s = clamp(z + 0.5); g.kx = v; g.ky = 0.12 + t * 0.5 + 0.35 * Math.abs(x) ** 4 * 0.9; g.vert(Math.sin(a) * r + Math.cos(a) * x * w + Math.sin(a) * fr, Math.cos(a) * r - Math.sin(a) * x * w + Math.cos(a) * fr, z, v, t); });
  }
  for (let i = 0, n = [6, 24, 48][D]; i < n; i++) { const a = ((i + 0.5 * rng.next()) / n) * TAU, [r, zb] = bell(1), L = lerp(0.4, 0.62, rng.next()) * (1.02 - H), path: V3[] = []; for (let k = 0; k <= seg; k++) { const t = k / seg; path.push([Math.sin(a) * r * ax * (0.98 - 0.12 * t), Math.cos(a) * r * ay * (0.98 - 0.12 * t), z0 + zb + t * L * 1.3]); } g.part(MAT.hair, 8, 96, 'jt'); g.m1 = 1; g.de = 1; g.line(path, (t) => 0.0021 * (1 - 0.6 * t), (t, k) => { g.flex = t; g.ph = a * 2 + rng.s % 7 * 0; g.bx = 0.04; g.by = 0.025; g.s = clamp(path[k][2] + 0.5); g.de = 1; g.mat = MAT.fin; g.m1 = 0; g.m2 = 0; }); }
  void end; return { s: 0.42, p: [0, 0, z0 + H * 1.1] };
}
function crab(g: Geo, S: Spec): Mouth {
  const D = S.detail, span = S.w, cw = span * 0.31, cl = 0.27 * clamp(span / 0.82, 0.7, 1.3), ch = S.h * 0.36, cz = 0.06, nu = [3, 13, 34][D], nv = [9, 26, 60][D];
  // 头胸甲：前缘带齿、两侧伸棘；K 取 xz 平面，纹样贴在背面
  const edge = (a: number) => { const fr = clamp(Math.cos(a)), sp = Math.pow(Math.max(0, Math.sin(a * 11)), 3) * fr * 0.055 + 0.13 * Math.exp(-((Math.abs(a) - 1.35) ** 2) / 0.006); return (1 + sp) * (1 - 0.13 * Math.exp(-((Math.abs(a) - 2.4) ** 2) / 0.5)); };
  for (const top of [1, -1]) { g.part(MAT.shell, 420, 420); g.grid(nu, nv, (u, v) => { const a = v * TAU - PI, r = Math.sin(u * PI * 0.5), e = 1 + (edge(a) - 1) * u ** 4, x = Math.sin(a) * cw * r * e, z = -Math.cos(a) * cl * r * e, y = Math.cos(u * PI * 0.5) * ch * (top > 0 ? 1 : -0.55) * (1 + (top > 0 ? 0.13 * Math.sin(Math.abs(x) * 34 + 0.8) * Math.cos(z * 24) * (1 - u) : 0)); g.s = 0.5; g.kx = z + 0.5; g.ky = x; g.m1 = 0; g.m2 = top > 0 ? u * 0.5 : 1 - u * 0.4; g.m3 = u ** 6; g.dk = top > 0 ? 0.7 : 0.4; g.du = z * 5; g.dv = x * 5; g.vert(x, y, z + cz, u, v); }, top < 0); }
  const limb = (pts: V3[], rs: number[], sd: number, ph: number, move: number, key: string, tipDark: boolean) => { // 关节处鼓一圈
    for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], r0 = rs[i], r1 = rs[i + 1], n = [1, 3, 5][D], path: V3[] = Array.from({ length: n + 1 }, (_, k) => mix3(a, b, k / n)); g.part(tipDark && i === pts.length - 2 ? MAT.horn : MAT.shell, 96, 48, key + i); const L0 = i / (pts.length - 1), L1 = (i + 1) / (pts.length - 1); g.tube(path, (t) => lerp(r0, r1, t) * (0.86 + 0.42 * Math.sin(PI * clamp(t * 0.9 + 0.1)) ** 0.7) * (t > 0.99 && i === pts.length - 2 ? 0.25 : 1), [3, 7, 10][D], (t) => { g.type = TY.leg; g.flex = move * lerp(L0, L1, t); g.ph = ph; g.bx = pts[0][0]; g.by = pts[0][1]; g.bz = pts[0][2]; g.s = 0.5; g.m1 = 0; g.m2 = 0.25 + 0.35 * t; g.m3 = t * 0.4; g.dk = 0.5; g.du = t * 2; g.dv = i; }, { cap: D > 0, flat: 0.8 }); g.bw = sd; }
  };
  for (const sd of [1, -1]) {
    for (let i = 0; i < 4; i++) { const a = lerp(0.18, -1.02, i / 3), d: V3 = [sd * Math.cos(a), 0, -Math.sin(a)], L = span * (0.5 - (i === 3 ? 0.05 : 0)) - cw * 0.55, p0: V3 = [sd * cw * 0.78 * Math.cos(a * 0.5), -ch * 0.15, cz + cl * 0.62 * -Math.sin(a) + 0.02], k = mad(add(p0, [0, ch * 1.35, 0]), d, L * 0.44), f = mad(add(p0, [0, ch * 0.4, 0]), d, L * 0.76), t = mad(add(p0, [0, -ch * 1.55, 0]), d, L); limb([p0, k, f, t], (S.id.endsWith('heavymetal') ? [0.04, 0.04, 0.03, 0.009] /* 驮着半座港口的腿，细了就像踩高跷 */ : [0.021, 0.02, 0.0145, 0.004]).map((x) => x * (cw / 0.25)), sd, i * 1.57 + (sd > 0 ? 0 : PI), 1, 'leg', true); }
    // 大螯：长节外伸，腕节回折，掌节鼓胀，两指相对有齿
    const big = sd > 0 ? 1.12 : 0.92, q = cw / 0.25, p0: V3 = [sd * cw * 0.72, -ch * 0.05, cz - cl * 0.55], p1: V3 = [sd * (cw + 0.075 * q), ch * 0.25, cz - cl * 0.95], p2: V3 = [sd * (cw + 0.055 * q), ch * 0.35, cz - cl * 1.28]; limb([p0, p1, p2], [0.024, 0.034, 0.036].map((x) => x * q * big), sd, 0.4 * sd, 0.18, 'cl', false);
    const c: V3 = [sd * cw * 0.92, ch * 0.3, cz - cl * 1.62], ax = norm(sub(c, p2)); g.part(MAT.shell, 160, 120, 'palm'); g.blob(c, [0.052 * q * big, 0.088 * q * big, 0.042 * q * big], [3, 10, 18][D], [5, 12, 24][D], { ax, warp: (n) => 1 + 0.12 * n[1], f: (u, v) => { g.type = TY.leg; g.flex = 0.18; g.ph = 0.4 * sd; g.bx = p0[0]; g.by = p0[1]; g.bz = p0[2]; g.s = 0.5; g.m2 = 0.3 + 0.2 * Math.sin(v * TAU); g.m3 = u; g.dk = 0.6; g.du = u * 2; g.dv = v * 3; } });
    const side = norm(cross(ax, [0, 1, 0])), e = mad(c, ax, 0.055 * q * big); for (const w of [1, -1]) { const b = mad(e, side, w * 0.024 * q), L = 0.115 * q * big, path: V3[] = []; const nk = D ? 6 : 1; for (let k = 0; k <= nk; k++) { const t = k / nk; path.push(add(mad(b, ax, t * L), mul(side, w * 0.022 * q * Math.sin(t * PI) - w * 0.012 * q * t))); } g.part(MAT.horn, 96, 48, 'finger'); g.m1 = 0; g.tube(path, (t) => (0.0215 * (1 - t) + 0.003) * q * big * (1 + 0.12 * Math.sin(t * 40)), [3, 7, 10][D], (t) => { g.type = TY.leg; g.flex = 0.18; g.ph = 0.4 * sd; g.bx = p0[0]; g.by = p0[1]; g.bz = p0[2]; g.s = 0.5; g.kx = t; }, { cap: true }); }
    const eb: V3 = [sd * cw * 0.26, ch * 0.42, cz - cl * 0.92], et: V3 = [sd * cw * 0.31, ch * 0.95, cz - cl * 1.07]; g.part(MAT.shell, 32, 32, 'stalk'); g.m2 = 0.4; g.s = 0.5; if (D) g.tube([eb, mix3(eb, et, 0.6), et], (t) => (0.011 + 0.004 * t) * q, [4, 6, 10][D], () => { g.s = 0.5; }); g.part(MAT.eye, 48, 48, 'ceye'); g.m2 = 3; g.blob(et, [0.0175 * q, 0.02 * q, 0.0175 * q], D ? 8 : 3, D ? 12 : 5, { f: (u, v) => { g.kx = 1 - u; g.ky = (v - 0.5) * 0.4; g.s = 0.5; } });
    if (D) { const at: V3 = [sd * cw * 0.14, ch * 0.3, cz - cl], path: V3[] = []; for (let k = 0; k <= 8; k++) { const t = k / 8; path.push([at[0] + sd * t * 0.09, at[1] + Math.sin(t * 2) * 0.07, at[2] - t * 0.1]); } g.part(MAT.hair, 8, 32, 'ant'); g.m1 = 1; g.line(path, (t) => 0.0026 * (1 - t * 0.7), (t) => { g.flex = t; g.bx = 0.02; g.by = 0.02; g.s = 0.5; }); }
  }
  return { s: 0.5, p: [0, 0, cz - cl] };
}
function turtle(g: Geo, S: Spec): Mouth {
  const D = S.detail, W = S.w * 0.4, H = S.h * 0.62, L = 0.37, cz = 0.045, nu = [6, 16, 34][D], nv = [12, 30, 64][D];
  const out = (a: number) => 1 - 0.16 * Math.exp(-((Math.abs(a) - PI) ** 2) / 0.5) * 0 + 0.05 * Math.cos(a) * Math.cos(a) - 0.1 * smooth(2.2, PI, Math.abs(a));
  for (const top of [1, -1]) { g.part(MAT.shell, top > 0 ? 460 : 260, top > 0 ? 460 : 260); g.grid(nu, nv, (u, v) => { const a = v * TAU - PI, r = Math.sin(u * PI * 0.5), taper = 1 - 0.22 * smooth(0.2, 1, -Math.cos(a) * r) * Math.abs(Math.sin(a)), x = Math.sin(a) * W * r * out(a) * taper, z = -Math.cos(a) * L * r * out(a), dome = Math.pow(Math.cos(u * PI * 0.5), 0.72), y = top > 0 ? H * 0.62 * dome * (1 + 0.05 * Math.exp(-((x / 0.02) ** 2))) + 0.012 * smooth(0.8, 0.97, u) * (1 - u) * 8 : -H * 0.24 * dome; g.s = 0.5; g.kx = x / W; g.ky = z / L; g.m1 = 1; g.m2 = top; g.dk = 0.25; g.du = x * 5; g.dv = z * 5; g.vert(x, y, z + cz, u, v); }, top < 0); }
  // 头颈：短吻带喙，缩在甲前
  const pr = curve([[0, 0.34], [0.08, 0.6], [0.28, 0.92], [0.45, 1], [0.62, 0.78], [0.8, 0.7], [1, 0.95]]), hr = 0.062 * (S.w / 0.62), hz = 0.27, cy = (t: number) => lerp(0.028, 0.005, t);
  sac(g, S, 0, hz, [7, 22, 44][D], [8, 18, 32][D], (t) => { const k = pr(t) * Math.min(1, Math.sqrt(t * 13 + 0.01)); return { rx: hr * k * 0.92, ry: hr * k, cy: cy(t) - 0.012 * Math.exp(-t * 16) }; }, { px: [300, 200], dk: 0.9, ease: (t) => lerp(t * t, t, 0.5) });
  if (D) { g.part(MAT.horn, 48, 32); g.m1 = 0; g.blob([0, cy(0) - 0.012, -0.482], [hr * 0.42, hr * 0.5, hr * 0.5], 7, 12, { f: () => { g.s = 0.02; g.kx = 0.25; } }); }
  for (const sd of [1, -1]) {
    const r = 0.0125 * clamp(S.look.eye ?? 1, 0.5, 2) * (S.w / 0.62), p: V3 = [sd * hr * 0.8, 0.045, -0.418], N = norm([sd, 0.28, -0.28]); eyeball(g, D, p, N, r, sd, 0.08, { bulge: 0.45, pupil: 0, skin: (a, rho) => { const q: V3 = [p[0] - sd * r * 0.5 * (rho - 0.9), p[1] + Math.cos(a) * r * rho, p[2] + Math.sin(a) * r * rho]; return { p: q, set: () => { g.kx = q[2] + 0.5; g.ky = q[1]; g.m1 = 0.35; g.m2 = 0.3; g.m3 = 1; } }; } });
    const flip = (p0: V3, e: V3, Z: number, rw: number, sw: number, key: string, amp: number) => sheet(g, { base: (u) => [p0[0], p0[1], p0[2] + (u - 0.45) * rw], dir: (u, v) => norm([e[0], e[1], e[2] + sw * v + 0.42 * u * (1 - v * 0.5)]), len: (u) => Z * (1 - 0.38 * u - 0.42 * u * u), nu: [3, 9, 18][D], nv: [2, 7, 14][D], rays: 0, style: 2, type: TY.pec, pivot: p0, s: 0.5, amp, thick: D ? 0.017 : 0, key: key + sd, px: [180, 260], flip: sd < 0 });
    flip([sd * W * 0.72, -0.012, cz - L * 0.68], norm([sd * 0.86, -0.12, 0.22]), 0.4 * (S.w / 0.62), 0.13, 0.95, 'ff', 0.012); flip([sd * W * 0.55, -0.02, cz + L * 0.78], norm([sd * 0.6, -0.08, 0.7]), 0.16, 0.09, 0.2, 'rf', 0.006);
  }
  g.part(MAT.skin, 32, 32); g.m1 = 0.4; g.m2 = 0.3; g.m3 = 1; g.tube([[0, -0.01, cz + L * 0.9], [0, -0.014, cz + L * 1.06], [0, -0.018, cz + L * 1.2]], (t) => 0.018 * (1 - t) + 0.002, D ? 8 : 4, () => { g.s = 0.5; g.kx = 0.9; });
  return { s: 0.03, p: [0, 0.01, -0.47] };
}
function nautilus(g: Geo, S: Spec): Mouth {
  const D = S.detail, R0 = S.h * 0.46, b = 0.172, wid = S.w * 0.5, cz = 0.11, cy = 0.03, nu = [15, 60, 130][D], nv = [7, 16, 28][D], TH = TAU * 1.9;
  // 对数螺线管：θ=0 是壳口，外圈盖住内圈
  g.part(MAT.shell, 700, 300); g.grid(nu, nv, (u, v) => {
    const th = u * TH, r = R0 * Math.exp(-b * th), rr = r * (1 - Math.exp(-b * TAU)) * 0.5 * 1.32, rc = r - rr * 0.94, a = v * TAU, od = Math.cos(a), sx = Math.sin(a), f = -0.62 + th, flare = 1 + 0.05 * Math.exp(-u * 60), px = sx * (r / R0) * wid * 0.92 * Math.pow(1 - 0.12 * od, 1) * flare, rad = rc + od * rr * flare * (od < 0 ? 0.8 : 1);
    g.s = 0.5; g.kx = u * 1.25; g.ky = 0.5 - 0.5 * od; g.m1 = 2; g.m2 = 0.72; g.dk = 0.25; g.du = u * 14; g.dv = v * 3; g.vert(px, cy + Math.sin(f) * rad, cz - Math.cos(f) * rad, u, v);
  });
  const f0 = -0.62, r1 = R0 * 0.62, o: V3 = [0, cy + Math.sin(f0) * r1, cz - Math.cos(f0) * r1], fwd = norm([0, -Math.cos(f0) * -0.35 - 0.12, -1]);
  // 壳口里的软体、头罩、眼、触手
  g.part(MAT.skin, 200, 200); g.blob(mad(o, fwd, 0.005), [wid * 0.78, R0 * 0.36, R0 * 0.36], [5, 12, 22][D], [8, 18, 32][D], { ax: fwd, f: (u, v) => { g.s = 0.5; g.kx = u * 0.3; g.ky = v * 0.4; g.m1 = 0.3 + 0.5 * u; g.m2 = 0.3; g.m3 = 1; g.dk = 0.6; g.du = u * 2; g.dv = v * 3; } });
  g.part(MAT.shell, 160, 160); g.blob(add(o, [0, R0 * 0.24, -R0 * 0.02]), [wid * 0.74, R0 * 0.2, R0 * 0.42], [4, 10, 18][D], [8, 16, 28][D], { ax: norm([0, 1, -0.25]), to: 0.6, f: (u, v) => { g.s = 0.5; g.kx = u; g.ky = v; g.m1 = 0; g.m2 = 0.35; g.dk = 0.8; g.du = u * 2; g.dv = v * 3; } });
  for (const sd of [1, -1]) { const p = add(o, [sd * wid * 0.72, R0 * 0.02, -R0 * 0.06]), N = norm([sd, 0.05, -0.2]); eyeball(g, D, p, N, 0.035 * clamp(S.look.eye ?? 1, 0.5, 1.8) * (S.h / 0.78), sd, 0.5, { bulge: 0.35, pupil: 3 }); }
  const n = [9, 30, 46][D], seg = [2, 8, 14][D], rng = new Rng(S.seed); for (let i = 0; i < n; i++) { const a = i * 2.4, q = Math.sqrt((i + 0.5) / n), bx = Math.sin(a) * q * wid * 0.62, by = Math.cos(a) * q * R0 * 0.27 - 0.01, L = lerp(0.14, 0.26, rng.next()) * (S.h / 0.78), dr = norm([bx * 2.4, by * 2.2 - 0.12, -1]), cu = rng.range(-0.7, 0.7), path: V3[] = []; for (let k = 0; k <= seg; k++) { const t = k / seg; path.push(add(mad(add(o, [bx, by, -R0 * 0.24]), dr, t * L), [bx * 0.5 * t * t, (cu - 0.5) * 0.09 * t * t, 0.05 * t * t])); } g.part(MAT.arm, 48, 16, 'nt'); g.tube(path, (t) => (0.0085 * (1 - t * 0.75) + 0.001) * (S.h / 0.78), [3, 5, 7][D], (t) => { g.type = TY.tent; g.flex = t; g.ph = a; g.bx = 0.016; g.by = 0.016; g.bz = 0; g.s = 0.5; g.m1 = 0; g.m2 = 0.5; g.m3 = 0; }, { cap: true }); }
  return { s: 0.5, p: mad(o, fwd, R0 * 0.4) };
}
