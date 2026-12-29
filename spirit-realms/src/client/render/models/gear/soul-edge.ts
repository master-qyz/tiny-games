/**
 * 灵体刃：灵兽化作的那一段。形状随兵器种类(沿各自的中线铺开)，边缘走势随元素九种(斜齿、火舌、浪、羽、雷折、石阶、冰棱、直光、逆钩)，
 * 根部按灵兽特征岔出护刃片。全是有棱的光片：棱上自发光 1(画成亮线)，脊上 0(通透)，金色铭文另写 0.4。
 */
import { BufferGeometry, Float32BufferAttribute } from 'three';
import { TAU } from '../../../../shared/math';
import type { Element, WeaponType } from '../../../../shared/types';
import { col, cyl, sheet, tor, type Rig, type V3 } from './mesh';
import type { Pal } from './motif';
import { Spine, cloud, env, line, type Row, type TS } from './parts-kit';

const PI = Math.PI, INKGOLD = '#ffb21a', TIP = '#ffbd78', LINE = '#e8f4ff';
type Tooth = [number, number, number][];   // [一齿之内的位置, 刃侧宽, 背侧宽]
/** 每种元素：剑长上几个齿、一齿怎么走 */
const TEETH: Record<Element, [number, Tooth]> = {
  wood: [5, [[0, 0.8, 0.8], [0.93, 1.08, 1.08]]], fire: [4, [[0, 0.78, 1.06], [0.28, 1.04, 0.9], [0.55, 1.0, 0.72], [0.8, 0.74, 0.92]]], water: [3, [[0, 0.94, 0.56], [0.35, 1.02, 0.66], [0.72, 1.04, 0.98], [0.95, 0.98, 1.2]]],
  wind: [5, [[0, 0.88, 0.5], [0.9, 0.94, 1.32]]], thunder: [3, [[0, 1.2, 0.4], [0.5, 1.06, 0.46], [0.56, 0.44, 1.16], [0.97, 0.4, 1.1]]], rock: [4, [[0, 1.04, 1.0], [0.84, 1.04, 1.0], [0.87, 0.72, 0.72], [0.97, 0.72, 0.72]]],
  ice: [3, [[0, 0.62, 0.66], [0.42, 1.14, 0.84], [0.56, 0.96, 1.14]]], light: [2, [[0, 0.84, 0.84], [0.96, 0.8, 0.8]]], shadow: [4, [[0, 0.92, 1.36], [0.14, 0.95, 0.74], [0.9, 1.02, 0.66]]],
};
let P0!: Pal, el: Element = 'light', vary = 0;
/** 一片带棱的光：菱形截面，两条刃棱亮，中脊通透 */
function lume(b: Rig, S: Spine, rows: Row[], o: { halo?: number } = {}) {
  if (S.curl) rows = rows.flatMap((r, i) => { const n = rows[i + 1], k = n ? Math.ceil((n[0] - r[0]) / 0.16) : 1; return k < 2 ? [r] : Array.from({ length: k }, (_, j): Row => { const q = j / k; return [r[0] + (n[0] - r[0]) * q, r[1] + (n[1] - r[1]) * q, r[2] + (n[2] - r[2]) * q]; }); });
  const pos: number[] = [], gl: number[] = [], R = rows.map(([t, f, k]) => { const m = (f - k) / 2, h = S.H * Math.min(1, (f + k) * 1.4); return [S.p(t, f), S.p(t, m, h), S.p(t, -k), S.p(t, m, -h)] as V3[]; }), G = [1, 0, 1, 0], tri = (...v: [V3, number][]) => { for (const [p, g] of v) { pos.push(...p); gl.push(g); } };
  for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < 4; j++) { const n = (j + 1) % 4, A: [V3, number] = [R[i][j], G[j]], B: [V3, number] = [R[i][n], G[n]], C: [V3, number] = [R[i + 1][j], G[j]], D: [V3, number] = [R[i + 1][n], G[n]]; tri(A, C, B); tri(B, C, D); }
  // 与刃片同批的外晕，用负的棱亮度表示离边缘的距离；没分到发光画布时也在
  const w = o.halo ?? .042;
  for (let i = 1; i < rows.length; i++) for (const j of [0, 2]) {
    const out = (k: number) => { const [t, f, q] = rows[k]; return S.p(t, j ? -q - w / Math.abs(S.W * S.back) : f + w / Math.abs(S.W)); };
    const a = R[i - 1][j], c = R[i][j], u = out(i - 1), v = out(i);
    tri([a, -1], [c, -1], [u, -2]); tri([u, -2], [c, -1], [v, -2]);
  }
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); b.put(g, LINE, { soul: true, glow: i => gl[i] });
}
/** 按元素铺齿。w 放宽，shape 包络 */
const teeth = (n: number, shape: (t: number) => number, t0 = 0, t1 = 1): Row[] => { const [, T] = TEETH[el], r: Row[] = [], h = (t1 - t0) / n; for (let i = 0; i < n; i++) for (const [u, f, k] of T) { const t = t0 + (i + u) * h, e = shape(t); r.push([t, Math.max(0.02, f * e), Math.max(0.02, k * e)]); } r.push([t1, 0.012, 0.012]); return r; };
const count = (L: number) => Math.max(2, Math.round(TEETH[el][0] * L + vary));
/** 一枚岔出去的光片(角、翼、火舌、冰棱都是它) */
const shard = (b: Rig, S: Spine, t: number, s: number, l: number, turn: number, bend: number, w: number) => lume(b, S.twig(t, s, l, turn, bend, w, S.H * 0.75), el === 'fire' || el === 'water' ? [[0, 0.5, 0.5], [0.35, 1, 0.8], [0.72, 0.45, 0.5], [1, 0.01, 0.01]] : [[0, 0.62, 0.62], [0.3, 1, 0.9], [1, 0.01, 0.01]], { halo: .022 });
/** 铭文：一串方折回纹，金光 */
const rune = (b: Rig, S: Spine, t0: number, t1: number, n: number, w = 0.42, h = S.H * 1.25) => { const d = (t1 - t0) / n; for (let i = 0; i < n; i++) { const a = t0 + d * (i + 0.08), c = a + d * 0.84, m = (a + c) / 2, q = i % 2 ? -1 : 1, P: TS[] = [[a, -w * q], [c, -w * q], [c, w * q], [a + d * 0.2, w * q], [a + d * 0.2, -w * 0.15 * q], [m + d * 0.1, -w * 0.15 * q]]; line(b, S, P, Math.max(0.0032, Math.abs(S.W) * 0.05), INKGOLD, { h, taper: 0, soul: true, glow: 0.4 }); } };
/** 环状的光：绕 y 轴一圈圈连起来，rs=[y, r, 棱亮] */
function drum(b: Rig, rs: [number, number, number][], n: number, p: V3, r?: V3) {
  const pos: number[] = [], gl: number[] = [], at = (i: number, j: number): [V3, number] => { const a = (j + 0.5) / n * TAU, [y, q, g] = rs[i]; return [[Math.cos(a) * q, y, Math.sin(a) * q], g]; }, tri = (...v: [V3, number][]) => { for (const [q, g] of v) { pos.push(...q); gl.push(g); } };
  for (let i = 0; i < rs.length - 1; i++) for (let j = 0; j < n; j++) { const A = at(i, j), B = at(i, j + 1), C = at(i + 1, j), D = at(i + 1, j + 1); tri(A, C, B); tri(B, C, D); }
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); b.put(g, LINE, { p, r, soul: true, glow: i => gl[i] });
}
/** 护刃片：按灵兽的长相岔一对。r 尺寸，y0 所在中线位置 */
function flare(b: Rig, S: Spine, t: number, r: number) {
  const f = P0.f, one = S.curl ? [-1] : [1, -1]; for (const s of one) {
    if (f.horns && f.horns !== '0') { shard(b, S, t, s * 0.5, r * 3.0, s * 0.62, s * -0.7, r * 0.3); shard(b, S, t + r * 0.7 / S.L, s * 0.7, r * 1.5, s * 1.0, s * -0.5, r * 0.22); }
    else if (P0.f.wings || P0.sp.body.hover) { shard(b, S, t, s * 0.5, r * 2.6, s * 1.05, s * -0.75, r * 0.34); shard(b, S, t - r * 0.4 / S.L, s * 0.5, r * 1.8, s * 1.5, s * -0.8, r * 0.28); }
    else if (f.back === 'shell' || f.back === 'stone' || f.armor) shard(b, S, t, s * 0.45, r * 1.5, s * 1.25, s * -0.2, r * 0.62);
    else shard(b, S, t, s * 0.5, r * 2.1, s * 0.7, s * -0.25, r * 0.42);
  }
}

/** 每个齿都从实物的外缘往外长，连锯齿谷底也留缝。巨剑的斜切尖两边都在中线同侧 */
function cover(b: Rig, S: Spine, profile: Row[], open: boolean, n: number, bow = false) {
  const teethAt = open ? teeth(n, () => 1) : [], times = new Set([...profile.map(r => r[0]), ...teethAt.map(r => r[0])]);
  const rows = [...times].sort((a, c) => a - c).map((t): Row => {
    const j = Math.max(1, profile.findIndex(p => p[0] >= t)), a = profile[j - 1], c = profile[j], k = (t - a[0]) / (c[0] - a[0]), tooth = teethAt.find(r => r[0] === t);
    const at = (i: 1 | 2) => a[i] + (c[i] - a[i]) * k + .009 / S.W + (open ? (tooth?.[i] ?? .68) * (bow ? i === 1 ? 1.22 : .09 : .51) : 0);
    return [t, at(1), at(2)];
  });
  const tip = profile[profile.length - 1], mid = (tip[1] - tip[2]) * .5;
  if (tip[2] < 0 && open) rows[rows.length - 1] = [1, .95, -.04];
  rows.push([open ? 1.107 : 1.016, mid + .005, -mid + .005]);
  const blade = S.wide(1); blade.H *= open ? 3.6 : 2.4; lume(b, blade, rows, { halo: open ? .052 : .015 });
}

export const soulEdge = {
  begin(P: Pal) { P0 = P; el = P.sp.element; vary = [0, 1, 0, -1][P.id.length % 4]; },
  /** 把专属刃的折棱、金尖、铭文和外晕烘到通用光片的顶点，和贴刃光、光弦一起画 */
  special(b: Rig, src: BufferGeometry) {
    const { position, normal, aG, aS, aE, aT } = src.attributes, g = new BufferGeometry().setAttribute('position', position).setAttribute('normal', normal);
    const glow = (i: number) => {
      if (aG.getY(i) < 0) return -1 - aE.getX(i);
      if (aT.getY(i) > .95) return .55;
      let k = 0; for (let j = 0; j < 4; j++) if (aE.getComponent(i, j) < .0001) k = Math.max(k, Math.abs(aS.getComponent(i, j)));
      return k;
    };
    b.put(g, (_, _y, _z, i) => col(aT.getY(i) > .95 ? INKGOLD : aG.getX(i) > .8 ? TIP : LINE), { soul: true, glow });
  },
  blade(b: Rig, type: WeaponType, S: Spine, profile: Row[], open: boolean, coat: boolean) {
    const big = type === 'greatsword', sc = type === 'scythe', sp = type === 'spear', dg = type === 'dagger', r = sp ? .07 : big ? .11 : dg ? .036 : .066;
    cover(b, S, profile, open, count(sp || dg ? .6 : big ? 1.1 : 1)); if (!open || coat) return;
    flare(b, S, sp ? .1 : .05, r);
    if (el === 'fire') { shard(b, S, 0.42, -0.6, S.L * 0.3, -0.42, 0.5, S.W * 0.3); if (!dg) shard(b, S, 0.62, 0.6, S.L * 0.24, 0.4, -0.5, S.W * 0.26); }
    if (el === 'light' && !dg) for (const s of sc ? [-1] : [1, -1]) lume(b, S.twig(0.16, s * 1.38, S.L * 0.46, 0, sc ? 0.5 : 0, S.W * 0.13, S.H * 0.6), [[0, 0.02, 0.02], [0.2, 1, 1], [0.8, 1, 1], [1, 0.02, 0.02]]);
    if (el === 'ice') for (const s of sc ? [-1] : [1, -1]) shard(b, S, 0.3, s * 0.7, S.L * 0.22, s * 0.5, 0, S.W * 0.2);
    rune(b, S, sp ? 0.24 : 0.16, sp ? 0.56 : big ? 0.5 : 0.46, dg ? 1 : big ? 3 : 2, 0.34, S.H * 3.8);
  },
  drum(b: Rig, { y, r, l }: { y: number; r: number; l: number }, open: boolean) {
    const n = open && el === 'rock' ? 6 : 8, R = r * (open ? n === 6 ? 1.57 : 1.41 : 1.19), L = l * (open ? 1.31 : 1.09);
    drum(b, [[-L, .002, .06], [-L, R * .9, 1], [-L * .87, R, .2], [-L * .59, R, 1], [-L * .45, R * .84, .05], [L * .45, R * .84, .05], [L * .59, R, 1], [L * .87, R, .2], [L, R * .9, 1], [L, .002, .06]], n, [0, y, 0], [PI / 2, 0, 0]);
    if (!open) return;
    for (const a of [0, 1.15, -1.15]) b.at([0, y, 0], [0, 0, a], undefined, () => { const S = new Spine([[l * 0.55, r * 0.98], [-l * 0.2, r * 1.2], [-l * 0.95, r * (a ? 1.24 : 1.42)], [-l * (a ? 1.25 : 1.5), r * (a ? 1.12 : 1.75)]], r * (a ? 0.24 : 0.42), 0.014); lume(b, S, teeth(count(0.5), t => env(t, 0.4, 0.4, 0.8))); if (!a) rune(b, S, 0.2, 0.62, 2, 0.32); });
  },
  core(b: Rig, { y, r }: { y: number; r: number }, open: boolean) {
    const k = open ? 1.34 : 1.09, rim = cloud(r * k, .225 * k, 24);
    b.at([0, .755, 0], undefined, undefined, () => lume(b, new Spine([...rim, rim[0]], open ? .042 : .014, .041), Array.from({ length: 25 }, (_, i) => [i / 24, .9, .85]), { halo: open ? .04 : .016 }));
    if (!open) return;
    for (const s of [1, -1]) { const S = new Spine([[s * 0.03, y + 0.02], [s * 0.2, y + 0.14], [s * 0.225, y + 0.36], [s * 0.08, y + 0.6]], 0.07 * s, 0.013); lume(b, S, teeth(count(0.7), t => env(t, 0.4, 0.42, 0.8))); shard(b, S, 0.16, 0.6, 0.2, 0.9, -0.5, 0.035 * s); rune(b, S, 0.3, 0.62, 1, 0.36); }
    b.on('bob#g', () => b.put(tor(.096, .005, 4, 20), LINE, { soul: true, glow: .85, r: [.24, 0, 0] }));
  },
  limb(b: Rig, S: Spine, profile: Row[], open: boolean) {
    cover(b, S, profile, open, count(.8), true); if (!open) return;
    shard(b, S, .06, .8, .24, .85, -.6, .036); shard(b, S, .32, 1, .26, .73, -.65, .034); shard(b, S, .96, .22, .16, .35, .8, .026);
  },
  string(b: Rig, s: number) { b.put(cyl(.008, .008, .68, 6), LINE, { r: [s > 0 ? PI : 0, 0, 0], ph: 2, soul: true, glow: .77 }); },
  barrel(b: Rig, y: number, z: number, l: number, r: number, open: boolean) {
    if (open) { l *= 1.21; r *= 1.26; }
    drum(b, [[0, r, 1], [l * .25, r, .08], [l * .55, r, .08], [l * .85, r * 1.15, 1], [l, r * 1.15, .28], [l, r * .86, 1]], 10, [0, y, z], [PI / 2, 0, 0]); if (!open) return;
    for (const a of [0, 2.1, -2.1]) b.at([0, y, z], [0, 0, a], undefined, () => { const S = new Spine([[l * 0.7, r * 1.0], [l * 0.3, r * 1.25], [-l * 0.15, r * 1.75], [-l * 0.5, r * 2.0]], r * 0.55, 0.006 + r * 0.04); lume(b, S, teeth(2, t => env(t, 0.4, 0.4, 0.8))); });
  },
  fist(b: Rig, open: boolean) {
    const r = open ? .111 : .087;
    drum(b, [[-.045, r, .88], [.046, r, .05], [.09, r, 1], [.14, .03, .05]], 8, [0, .01, 0], [PI / 2, 0, 0]);
    if (open) for (const x of [-.045, 0, .045]) b.at([x, .02, 0], [0, x * 3, 0], undefined, () => lume(b, new Spine([[.08, .02], [.15, .045], [.25, 0]], .03, .009), teeth(2, t => env(t, .6, .35, .8))));
  },
  link(b: Rig, i: number, n: number, k: number, open: boolean) {
    const tip = i === n - 1, r = (open ? .048 : .029) * k;
    drum(b, [[-.055, r * .65, .7], [0, r, .1], [.055, r * .65, 1]], 6, [0, 0, 0]);
    if (tip) lume(b, new Spine([[0, .04], [0, open ? .32 : .22]], open ? .065 : .034, .024), open ? teeth(3, t => env(t)) : [[0, .3, .3], [.45, 1, 1], [1, .01, .01]], { halo: open ? .04 : .014 });
  },
  leaf(b: Rig, i: number, x: number, open: boolean) {
    b.at([x, 0, 0], undefined, undefined, () => {
      const S = new Spine([[0, .396], [0, open ? i % 2 ? .53 : .59 : .445]], .068, .023);
      lume(b, S, open ? teeth(2, t => env(t, .95, .27)) : [[0, .95, .95], [.8, 1, 1], [1, .06, .06]], { halo: open ? .026 : .008 });
    });
  },
  hoop(b: Rig, open: boolean) {
    const r = open ? .24 : .21, S = new Spine(Array.from({ length: 25 }, (_, i): TS => [Math.cos(i / 24 * TAU) * r, Math.sin(i / 24 * TAU) * r]), open ? .062 : .012, .018);
    const rows: Row[] = Array.from({ length: 37 }, (_, i) => [i / 36, open ? .65 : 1, .65]);
    if (open) for (const [t, f, q] of teeth(TEETH[el][0] + 3, () => 1)) rows[Math.round(36 * t)][1] = Math.max(f, q);
    rows[36][1] = rows[0][1]; lume(b, S, rows, { halo: open ? .034 : .013 });
  },
  canopy(b: Rig, R: number, open: boolean) {
    for (let i = 0; i < 8; i++) b.at([0, 0, 0], [0, i * TAU / 8, 0], undefined, () => {
      const g = sheet((u, v) => {
        const a = (u - .5) * TAU / 8, peak = Math.cos(a * 8), t = (open ? .26 : .89) + v * (open ? .94 + .105 * peak : .145 + .045 * peak), q = R * t;
        return [Math.sin(a) * q, .026 - .45 * R * t ** 1.7, Math.cos(a) * q];
      }, 4, 4);
      b.put(g, LINE, { soul: true, glow: j => j >= 20 ? 1 : j % 5 === 2 ? .77 : .04 });
    });
  },
  /** 琴：琴身两侧各生一片共鸣的光翼 */
  lute(b: Rig, open: boolean) {
    for (let i = 0; i < 4; i++) b.put(cyl(.004, .004, .86, 4), LINE, { p: [(i - 1.5) * .013, -.27, .094], r: [-.03, 0, 0], soul: true, glow: .72 });
    if (open) for (const s of [1, -1]) b.at([s * 0.14, -0.1, 0.0], [0, s * PI / 2, 0], undefined, () => { const S = new Spine([[0.02, -0.2], [0.12, -0.08], [0.17, 0.14], [0.08, 0.4]], 0.055, 0.01); lume(b, S, teeth(count(0.7), t => env(t, 0.4, 0.4, 0.8))); rune(b, S, 0.3, 0.6, 1, 0.36); }); },
};
