/**
 * 青叶狐 · 翠玉灵甲的甲身(刃轮在 shell-leafox-wheel.ts，兵器刃在 shell-leafox-blade.ts)。造型逐件照定稿原画量出来：
 * armor=甲：额甲、头侧一对警觉鳍(狐耳的神气，机甲尾翼的做法)、立领护颈、三层肩翼、带金色铭文的盾形胸甲、肩胛壳加三节脊甲、前臂主壳加肘后光鳍与腕环、腰甲、两层裙甲；step=遁：尖角护膝、前后两片小腿壳、侧翼、踝鳍、鞋底光圈。
 * 每件都是平整硬面的「甲板」：外沿一道亮线，往里收一圈是与外缘平行的分件线，中间只留设计过的折棱；往里翻一道边看得出厚度。前后错层处留 1.5~3 厘米空隙。
 * 尺寸按六套衣服实测的外沿来，坐标约定见 shell.ts。loose=少年身材(肩高、裤腿宽)。
 */
import * as THREE from 'three';
import { FOX_RUNE, tile, armorUV } from './shell-leafox-rune';
import { FIG } from '../human/rig';
import { DAY, ShellBuilder, type P3, type PieceOpt } from './shell';

const D = Math.PI / 180, HY = FIG.f.HEAD_Y, HK = FIG.f.HEAD_K, X0 = FIG.f.HIP[0], AX = FIG.f.SHOULDER[0];

const add = (a: P3, b: P3, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a: P3, b: P3) => add(a, b, -1), dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nor = (a: P3): P3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cut = (x: number) => Math.min(1, Math.max(0, x)), bend = (a: P3, n: P3) => nor(add(a, n, -dot(a, n)));

interface PlateOpt {
  /** 收一圈分件线的宽度；0=不收 */ band?: number; /** 里圈比外圈鼓出多少 */ lift?: number; /** 分件线亮度 */ line?: number; /** 往里翻边的厚度 */ t?: number;
  /** 折棱：'A-B-C' → 亮度，负数是金线 */ fold?: Record<string, number>; /** 甲板朝外的参照：面都背向这一点 */ core?: P3; /** 左右对称的一整块，只写 +x 那半边 */ sym?: boolean;
  /** 显现时从哪长到哪 */ grow?: [P3, P3]; /** 更实(正)更透(负)，按面 */ a?: (face: string) => number; /** 轮廓外柔光多宽 */ aura?: number; /** 外沿亮度，垫在底下的小片压暗些 */ edge?: number; /** 个别几段外沿另给亮度，'A-B' → 亮度；很暗的不带柔光 */ rim?: Record<string, number>; /** 只给这几段描分件线，'A-B-C' → 亮度；写了它，别处就不描 */ seam?: Record<string, number>; /** 这几段外沿连同收进来的那一圈窄面着金，'A-B' → 金色 0..2 */ gild?: Record<string, number>;
}
/** 一块甲板：pts 是具名顶点，faces 每项是一块平面的边界(方向不拘，按 core 自动朝外)，fold 里写到的线才描出来 */
function plate(b: ShellBuilder, pts: Record<string, P3>, faces: string[], o: PlateOpt = {}) {
  const P: Record<string, P3> = { ...pts }, F = faces.map(f => ({ id: f, v: f.split(' ') })), mid = (n: string) => Math.abs(P[n][0]) < 1e-6 ? n : n + "'", band = o.band ?? .007, lift = o.lift ?? .003, T = o.t ?? .006, core = o.core ?? [0, 1.2, 0];
  if (o.sym) { for (const n of Object.keys(pts)) if (mid(n) !== n) P[n + "'"] = [-pts[n][0], pts[n][1], pts[n][2]]; for (const f of [...F]) F.push({ id: f.id, v: f.v.map(mid) }); }
  const raw = F.map(f => { let n: P3 = [0, 0, 0], c: P3 = [0, 0, 0]; f.v.forEach((a, i) => { n = add(n, cross(P[a], P[f.v[(i + 1) % f.v.length]])); c = add(c, P[a], 1 / f.v.length); }); if (dot(n, sub(c, core)) < 0) { f.v.reverse(); n = [-n[0], -n[1], -n[2]]; } return n; });
  const vn: Record<string, P3> = {}, next = new Map<string, string>(), seen = new Set<string>(); F.forEach((f, i) => f.v.forEach((a, k) => { vn[a] = add(vn[a] ?? [0, 0, 0], nor(raw[i])); seen.add(a + '|' + f.v[(k + 1) % f.v.length]); })); for (const n in vn) vn[n] = nor(vn[n]);
  for (const e of seen) { const [x, y] = e.split('|'); if (!seen.has(y + '|' + x)) next.set(x, y); }
  const loop: string[] = []; for (let a: string | undefined = [...next.keys()][0]; a && !loop.includes(a); a = next.get(a)) loop.push(a); if (loop.length !== next.size) throw new Error('甲板外沿不成一圈 ' + faces[0]);
  const g0 = o.grow?.[0] ?? [0, 1.1, 0], gd = o.grow ? sub(o.grow[1], g0) : [0, .4, 0] as P3, S = (p: P3) => cut(dot(sub(p, g0), gd) / dot(gd, gd)), V = (p: P3) => b.v(p, S(p)), M = loop.length, out: Record<string, number> = {}, inn: Record<string, number> = {}, back: number[] = [], far: number[] = [], au = (o.aura ?? .026) / DAY, pair = (r: Record<string, number> | undefined, a: string, c: string) => r?.[a + '-' + c] ?? r?.[c + '-' + a], dim = (a: string, c: string) => pair(o.rim, a, c);
  loop.forEach((a, i) => { // 外沿每个角按角平分线往里收，尖角收得深
    const p = P[a], n = vn[a], e1 = bend(sub(p, P[loop[(i + M - 1) % M]]), n), e2 = bend(sub(P[loop[(i + 1) % M]], p), n), m1 = cross(n, e1), m2 = cross(n, e2), k = band / Math.max(.18, 1 + dot(m1, m2)), m = add(m1, m2);
    out[a] = V(p); inn[a] = band ? V(add(add(p, m, k), n, lift)) : out[a]; if (au) far.push(V(add(p, m, -au / Math.max(.45, 1 + dot(m1, m2))))); if (T) back.push(V(add(add(p, n, -T), m, T * .25 / Math.max(.4, 1 + dot(m1, m2)))));
  });
  for (const a in P) if (vn[a] && !(a in out)) inn[a] = V(add(P[a], vn[a], lift));
  F.forEach(f => b.f(f.v.map(a => inn[a]), 0, o.a?.(f.id) ?? 0));
  loop.forEach((a, i) => { const c = loop[(i + 1) % M], j = (i + 1) % M, au = pair(o.gild, a, c); if (band) b.f([out[a], out[c], inn[c], inn[a]], au ? .3 : .06, .12, undefined, au); if (T) b.f([back[i], back[j], out[c], out[a]], .08, .1, [.12, 0, 1, 0]); });
  if (au) b.glow(() => loop.forEach((a, i) => { const j = (i + 1) % M; if ((dim(a, loop[j]) ?? 1) > .3) b.f([out[loop[j]], out[a], far[i], far[j]], 0, 0, [0, 0, 0, 0]); }));
  loop.forEach((a, i) => { const c = loop[(i + 1) % M]; b.crease([out[a], out[c]], dim(a, c) ?? o.edge ?? 1, !!pair(o.gild, a, c)); }); if (band && !o.seam) b.crease([...loop, loop[0]].map(a => inn[a]), o.line ?? .16); for (const [k, w] of Object.entries(o.seam ?? {})) b.crease(k.split('-').map(a => inn[a]), w);
  for (const [k, w] of Object.entries(o.fold ?? {})) { const q = k.split('-'); b.crease(q.map(a => inn[a]), Math.abs(w), w < 0); if (o.sym) b.crease(q.map(a => inn[mid(a)]), Math.abs(w), w < 0); }
}
/** 光鳍：几站截面连成的棱晶薄片，两头收尖。每站给中心、往前沿与后沿各多宽；nrm=扁面朝向，t=半厚，脊线偏在 ridge(0 后沿 1 前沿) */
function fin(b: ShellBuilder, st: [P3, number, number][], nrm: P3, t: number, o: { ridge?: number; s0?: number } = {}) {
  const N = nor(nrm), n = st.length, rg = o.ridge ?? .5, au = .022 / DAY, far: number[][] = [], ring = st.map(([c, f, r], i) => { const s = (o.s0 ?? 0) + (1 - (o.s0 ?? 0)) * i / (n - 1); const d = nor(sub(st[Math.min(n - 1, i + 1)][0], st[Math.max(0, i - 1)][0])), u = nor(cross(N, d)); far.push(f || r ? [b.v(add(c, u, f + au), s), b.v(add(c, u, -r - au), s)] : Array(2).fill(b.v(add(c, d, au * (i ? 1.6 : -1)), s))); if (!f && !r) return [b.v(c, s)]; const m = add(c, u, f * rg - r * (1 - rg)), h = t * Math.min(1, (f + r) / .03); return [add(c, u, f), add(m, N, h), add(c, u, -r), add(m, N, -h)].map(p => b.v(p, s)); });
  for (let i = 0; i + 1 < n; i++) { const a = ring[i], c = ring[i + 1], e = [1, .35, 1, .35]; for (let k = 0; k < 4; k++) { const l = (k + 1) % 4; if (a.length > 1 && c.length > 1) b.f([a[l], a[k], c[k], c[l]], 0, 0, [0, e[k], 0, e[l]]); else if (c.length === 1) b.f([a[l], a[k], c[0]], 0, 0, [0, e[k], e[l]]); else b.f([a[0], c[k], c[l]], 0, 0, [e[k], 0, e[l]]); } }
  b.glow(() => { for (let i = 0; i + 1 < n; i++) for (const k of [0, 1]) { const p = ring[i][k * 2] ?? ring[i][0], q = ring[i + 1][k * 2] ?? ring[i + 1][0]; b.f([p, q, far[i + 1][k], far[i][k]], 0, 0, [0, 0, 0, 0]); } });
}
/**
 * 头侧的警觉鳍：底宽顶尖的直角三角硬板，立起来读作竖着的狐耳，做法却是机甲尾翼。外缘一条长直线；内缘一条斜线到底，下段有一个浅浅的硬台阶(尾翼的切口)；
 * 面上只有一道折棱，把鳍分成一明一暗两面，暗面朝前嵌一片实心的金楔。鳍根斜着顺头形走，下面隔一条缝扣着斜切的安装座，缝里一道金箍；第二片短而窄，垫在外缘下段，只露一道斜边。
 * O=外缘的根 T=尖 I=内缘的根(定朝向与根宽)，t=折棱处半厚。以下各点写成 [沿外缘 0..1, 往内多远(米)]
 */
function antenna(b: ShellBuilder, O: P3, T: P3, I: P3, t: number) {
  type K = [number, number]; const D3 = sub(T, O), d = nor(D3), L = Math.hypot(...D3), u = bend(sub(I, O), d), n0 = cross(d, u), N: P3 = n0[2] > 0 ? [-n0[0], -n0[1], -n0[2]] : n0, W = dot(sub(I, O), u), k0 = dot(sub(I, O), d) / L, P = (k: number, w: number, h = 0) => add(add(add(O, d, k * L), u, w), N, h), v = (p: P3, k: number, g = 0) => b.v(p, cut(.25 + k * .75), g), au = .022 / DAY;
  /** 一个面，自动朝外(背向 c) */ const face = (p: P3[], id: number[], c: P3, ...r: [number, number, number[]?, number?]) => { const n = p.reduce((a, q, i) => add(a, cross(q, p[(i + 1) % p.length])), [0, 0, 0] as P3); b.f(dot(n, sub(p[0], c)) < 0 ? [...id].reverse() : id, ...r); };
  /** 平板：前后两面，侧边封住，中心离鳍面 h */ const slab = (o: K[], h: number, half: number, side: boolean, ...r: [number, number, number[]?, number?]) => { const m = o.length, c = o.reduce((a, [k, w]) => add(a, P(k, w, h), 1 / m), [0, 0, 0] as P3), ps = [1, -1].map(sd => o.map(([k, w]) => P(k, w, h + sd * half))), ids = ps.map(q => q.map((x, i) => v(x, o[i][0]))); ps.forEach((q, i) => face(q, ids[i], c, ...r)); if (side) o.forEach((_, i) => { const j = (i + 1) % m; face([ps[0][i], ps[0][j], ps[1][j], ps[1][i]], [ids[0][i], ids[0][j], ids[1][j], ids[1][i]], c, ...r); }); return ids; };
  /** 轮廓外一圈柔光 */ const halo = (p: K[], g = 0, w = au) => b.glow(() => { const m = p.length, c = p.reduce((a, q) => [a[0] + q[0] * L / m, a[1] + q[1] / m], [0, 0]), nn = (i: number) => { const a = p[(i + m) % m], e = p[(i + 1 + m) % m], x = [(e[0] - a[0]) * L, e[1] - a[1]], l = Math.hypot(x[0], x[1]) || 1; let r = [x[1] / l, -x[0] / l]; if (r[0] * ((a[0] + e[0]) / 2 * L - c[0]) + r[1] * ((a[1] + e[1]) / 2 - c[1]) < 0) r = [-r[0], -r[1]]; return r; }; const far = p.map(([k, y], i) => { const a = nn(i - 1), e = nn(i), q = w / Math.max(.4, 1 + a[0] * e[0] + a[1] * e[1]); return v(P(k + (a[0] + e[0]) * q / L, y + (a[1] + e[1]) * q), k, g); }), on = p.map(([k, y]) => v(P(k, y), k, g)); for (let i = 0; i < m; i++) { const j = (i + 1) % m; b.f([on[i], on[j], far[j], far[i]], 0, 0, [0, 0, 0, 0]); } });
  /** 内缘斜线在 k 处多宽 */ const iw = (k: number) => W * (1 - k) / (1 - k0), kb = .30, B: K = [k0 * kb, W * kb], rim: K[] = [[0, 0], [1, 0], [.37, iw(.37) - .012], [.34, iw(.34)], [k0, W]], R = rim.map(([k, w]) => v(P(k, w), k)), q = rim.map(([k, w]) => P(k, w)), mid = P(.4, W * .3);
  // 主鳍：外侧窄面亮、内侧宽面暗
  for (const sd of [1, -1]) { const f = P(B[0], B[1], sd * t), id = v(f, B[0]); face([q[0], q[1], f], [R[0], R[1], id], mid, .62, .3); b.panel(() => { face([f, q[1], q[2]], [id, R[1], R[2]], mid, .05, .5); face([f, q[2], q[3], q[4]], [id, R[2], R[3], R[4]], mid, .05, .5); }); b.crease([id, R[1]], .9); b.crease([R[4], id, R[0]], .6); }
  b.crease([...R, R[0]], 1); halo(rim);
  // 暗面朝前嵌一片金楔：从根上窄窄升起，不描边。面高按折棱到内缘的斜坡算
  const wedge: K[] = [[k0 * .50 + .035, W * .48], [.62, iw(.62) * .50], [k0 * .80 + .035, W * .77]], gp = wedge.map(([k, w]) => P(k, w, -t * (iw(k) - w) / (iw(B[0]) - B[1]) - .0025)); face(gp, gp.map((x, i) => v(x, wedge[i][0])), mid, .45, 0, [0, 0, 0], 1.2);
  // 缝里的金箍与安装座：都顺着鳍根的斜线走
  const base = (a: number, w0: number, w1: number): K[] => [[k0 * w0 / W - a / L, w0], [k0 * w1 / W - a / L, w1]], G = [...base(.005, .004, W - .004), ...base(.012, .004, W - .004).reverse()]; slab(G, 0, t * .8, true, .5, 0, [0, 0, 0, 0], 1.5); halo(G, 1, .014 / DAY);
  const M = [...base(.017, -.003, W * .96), ...base(.034, W * .16, W * .74).reverse()], ms = slab(M, 0, t, true, .12, .4); for (const x of ms) b.crease([...x, x[0]], .8);
  // 第二片：垫在外缘下段，露一道斜边，上头收进主鳍后面
  const E: K[] = [[.0, -.015], [.52, .003], [.46, .008], [.0, .008]], e = slab(E, -t * 1.3, .0015, false, .02, .3); for (const x of e) b.crease([x[3], x[0], x[1]], .7);
  b.mapUV(p => tile(5, dot(sub(p, O), u) / W, dot(sub(p, O), d) / L));
}
type Q4 = [number, number][];
/** 金色笔画：一组首尾相接的四边形(正面投影，逆时针)，满宽着金。贴着当前甲面；aura=笔画外一圈金色柔光的宽度 */
function ink(b: ShellBuilder, quads: Q4[], o: { gold?: number; glow?: number; lift?: number; back?: boolean; aura?: number } = {}) {
  const sd = o.back ? -1 : 1, gold = o.gold ?? 1, k0 = (p: number[]) => p.map(x => x.toFixed(5)).join(), at = new Map<string, P3>(), seen = new Map<string, [P3, P3]>();
  for (const q of quads) for (const [x, y] of q) { const h = b.drape(x, y, o.back); if (Number.isNaN(h)) throw new Error('纹样超出甲面 ' + [x, y]); at.set(k0([x, y]), [x, y, h + sd * (o.lift ?? .006)]); }
  for (const q of quads) { const P = q.map(p => at.get(k0(p))!); b.f(P.map(p => b.v(p, .6)), o.glow ?? 1, 0, P.map(() => 0), gold); P.forEach((p, i) => { const r = P[(i + 1) % P.length], k = k0(r) + '|' + k0(p); if (!seen.delete(k)) seen.set(k0(p) + '|' + k0(r), [p, r]); }); }
  if (!o.aura) return; const nx = new Map<P3, P3>(), pv = new Map<P3, P3>(); for (const [p, r] of seen.values()) { nx.set(p, r); pv.set(r, p); }
  const dir = (p: P3, r: P3) => { const l = Math.hypot(r[0] - p[0], r[1] - p[1]) || 1; return [(r[1] - p[1]) / l, (p[0] - r[0]) / l]; }, far = new Map<P3, number>(); for (const [p, r] of nx) { const m = dir(pv.get(p)!, p), n = dir(p, r), k = o.aura / Math.max(.5, 1 + m[0] * n[0] + m[1] * n[1]); far.set(p, b.v([p[0] + (m[0] + n[0]) * k, p[1] + (m[1] + n[1]) * k, p[2] - sd * .003], .6)); }
  b.glow(() => { for (const [p, r] of nx) b.f([b.v(r, .6), b.v(p, .6), far.get(p)!, far.get(r)!], 0, 0, [0, 0, 0, 0], 1); });
}
/** 头骨在场上会整体缩小，写的时候按最终大小写，这里折回去 */
const H = (x: number, y: number, z: number): P3 => [x / HK, HY + (y - HY) / HK, -.012 + (z + .012) / HK];
const torso = (p: P3): [string, number][] => { const c = cut((p[1] - 1.04) / .11), h = cut((1.03 - p[1]) / .06); return [['chest', c], ['spine', (1 - c) * (1 - h)], ['hips', (1 - c) * h]].filter(x => (x[1] as number) > .001) as [string, number][]; };
/** 腰间一圈：主要跟胯，免得扭腰时撞上裙甲 */
const waist = (): [string, number][] => [['hips', .65], ['spine', .35]];
/** 裙甲越往下越跟着大腿走 */
const skirt = (k: number) => (p: P3): [string, number][] => { const w = cut((1.05 - p[1]) / .2) * k; return [['hips', 1 - w], ['legL', Math.max(.001, w)]]; };

export function buildLeafox(loose = false, crest = true): THREE.BufferGeometry {
  const b = new ShellBuilder(), up = loose ? .02 : 0, wide = loose ? 1.05 : 1;
  /** 少年肩领高一截、胸围大一圈：骨头带不动的部分在这里补 */
  const B = (x: number, y: number, z: number): P3 => [x * wide, y + up * cut((y - 1.18) / .12), z * wide], piece = (id: string, o: PieceOpt, f: () => void) => b.piece(id, { clean: true, ...o }, () => {
    f(); if (id !== 'fin') b.mapUV(p => armorUV(id, p, loose, X0, AX));
  });
  const map = <T extends Record<string, P3>>(p: T, f: (x: number, y: number, z: number) => P3) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, f(...v)])) as T;

  // ── 头：V 形额甲、双髻前面一对警觉鳍 ──
  piece('brow', { bone: 'head', at: .5, out: [0, .06, .14] }, () => {
    plate(b, map({ N: [0, 1.632, .140], M: [0, 1.615, .156], B: [0, 1.592, .152], L: [.040, 1.621, .138], T: [.080, 1.660, .100] }, H), ['N M T', 'M B L T'], { sym: true, band: 0, t: .006, core: H(0, 1.62, 0), fold: { 'N-M-B': 1, 'M-T': .5 }, grow: [H(0, 1.6, .15), H(.08, 1.66, .15)] });
  }).one();
  if (crest) piece('fin', { bone: 'head', at: .55, out: [.08, .1, 0], tip: .95 }, () => { // 扣在髻的正前方，根顺着头形斜下去，面朝前偏外；从身后看，髻压在它前面。少年的刘海往上翘，整片抬高往前让
    const h = (x: number, y: number, z: number) => loose ? H(x - .004, y + .012, z + .004) : H(x, y, z);
    antenna(b, h(.152, 1.653, .000), h(.206, 1.870, -.026), h(.060, 1.716, .030), .011);
  }).both();

  // ── 护颈：前面敞口的立领，后颈一片梯形 ──
  piece('collar', { bone: () => [['chest', .75], ['neck', .25]], at: .2, out: [0, .08, 0] }, () => {
    plate(b, map({ T0: [0, 1.402, -.160], T1: [.062, 1.412, -.138], T2: [.092, 1.420, -.036], T3: [.080, 1.416, .056], T4: [.036, 1.388, .102], B4: [.022, 1.338, .142], B3: [.070, 1.356, .092], B2: [.086, 1.370, -.030], B1: [.056, 1.360, -.144], B0: [0, 1.338, -.164] }, B),
      ['T0 T1 B1 B0', 'T1 T2 B2 B1', 'T2 T3 B3 B2', 'T3 T4 B4 B3'], { sym: true, band: .006, core: B(0, 1.37, -.02), fold: { 'T1-B1': .4, 'T2-B2': .25, 'T3-B3': .4 }, grow: [[0, 1.33, 0], [0, 1.41, 0]] });
  }).one();

  // ── 肩：三层主次分明的机甲肩翼。主壳包住肩头，外端斜切成平口；下面伸出一片长直的翼片，窄一半，外端单侧斜切、收在主壳外；最里是贴着袖子的短护片，只露一条边。
  // 三层用同一套骨头权重(内端跟胸、外端跟臂)，抬手时一起转，层与层之间的空隙不变。写后半边的点，前半边自动对过去。
  // 少年骨架的肩本来就宽一截，外端反而往里、往下收一点，好和刃轮的根尖隔开；前后加厚 ──
  const shoulder = (id: string, at: number, lift: number, pts: Record<string, P3>, faces: string[], o: PlateOpt) => {
    const w = (x: number) => cut((x - .104) * 5) * .95, big = loose ? 1.09 : 1, at3 = (x: number, y: number, z: number): P3 => [x + (loose ? .006 - .018 * w(x) : 0), y + up * (.7 - 1.3 * w(x)), -.014 + (z + .014) * big], fr = (l: string) => l.replace(/[CE](?=\d)/g, m => m.toLowerCase());
    piece(id, { bone: q => { const k = w(q[0]); return [['chest', 1 - k], ['padL', Math.max(.001, k)]]; }, at, lift, thin: .42, out: [.10, .08, 0] }, () => {
      const p: Record<string, P3> = {}; for (const [k, [x, y, z]] of Object.entries(pts)) { p[k] = at3(x, y, z); if (/[CE]/.test(k) && !pts[k.toLowerCase()]) p[k.toLowerCase()] = at3(x, y, -.032 - z); }
      const twin = (r?: Record<string, number>) => r && Object.fromEntries(Object.entries(r).flatMap(([k, v]) => [[k, v], [fr(k), v]])); plate(b, p, [...faces, ...faces.filter(f => !/[ce]\d/.test(f)).map(fr)], { core: [.13, 1.24, -.015], ...o, fold: twin(o.fold), seam: twin(o.seam), rim: twin(o.rim), gild: twin(o.gild) });
      // 金钩悬在主壳上方，前后各一笔，末端从上沿挑起。
      if (id === 'pauldron1') for (const side of [-1, 1]) {
        let last: number[] = [];
        for (const [x, y, w] of [[.102, 1.386, .002], [.14, 1.376, .017], [.186, 1.361, .024], [.223, 1.358, .023], [.248, 1.372, .015], [.261, 1.397, .001]]) {
          const row = [-1, 1].map(k => b.v(at3(x + k * w * .24, y + k * w * .5, -.016 + side * .104), cut((x - .1) / .16), 1));
          if (last.length) b.f([last[0], row[0], row[1], last[1]], .28, 0, [1, 0, .52, 0]);
          last = row;
        }
      }
    }).both();
  };
  shoulder('pauldron1', .15, .010, { R0: [.104, 1.394, -.014], R1: [.150, 1.386, -.014], R2: [.243, 1.361, -.014], C0: [.114, 1.360, -.092], C1: [.168, 1.340, -.114], C2: [.255, 1.322, -.086], E0: [.137, 1.300, -.122], E1: [.188, 1.266, -.134], E2: [.273, 1.267, -.096] },
    ['R0 R1 C1 C0', 'R1 R2 C2 C1', 'C0 C1 E1 E0', 'C1 C2 E2 E1'], { band: .013, t: .008, seam: { 'E0-E1-E2-C2': .5 }, fold: { 'R0-R1-R2': 1, 'C0-C1-C2': .55 }, rim: { 'R0-C0': .5, 'C0-E0': .5 }, gild: { 'R1-R2': 1, 'R2-C2': 1.12 }, a: () => 0, grow: [[.10, 1.4, 0], [.25, 1.32, 0]] });
  shoulder('pauldron2', .22, .005, { C0: [.139, 1.288, -.107], C1: [.252, 1.228, -.064], E0: [.148, 1.238, -.116], E1: [.231, 1.186, -.077], e1: [.231, 1.194, .044] },
    ['C0 C1 E1 E0', 'C1 c1 e1 E1'], { band: .009, t: .006, edge: .86, seam: { 'E0-E1-C1': .32 }, rim: { 'C0-C1': .92, 'C1-c1': .9, 'C0-E0': .75 }, a: () => 0, grow: [[.13, 1.28, 0], [.28, 1.22, 0]] });
  shoulder('pauldron3', .29, 0, { C0: [.144, 1.226, -.091], C1: [.216, 1.182, -.078], E0: [.146, 1.186, -.108], E1: [.217, 1.142, -.081], c0: [.148, 1.240, .061], c1: [.216, 1.201, .044], e0: [.150, 1.218, .063], e1: [.217, 1.162, .05] },
    ['C0 C1 E1 E0', 'C1 c1 e1 E1'], { band: 0, t: .007, edge: .62, rim: { 'C0-C1': .7, 'C1-c1': .7, 'C0-E0': .7 }, a: () => 0, aura: .018, grow: [[.14, 1.24, 0], [.21, 1.18, 0]] });

  // 肩上一道搭条，把前胸与后背连起来
  piece('strap', { bone: 'chest', at: .08, out: [0, .1, 0] }, () => {
    plate(b, map({ A: [.062, 1.352, .112], B: [.098, 1.360, .098], C: [.104, 1.396, -.012], D: [.078, 1.410, -.012], E: [.096, 1.368, -.112], F: [.060, 1.372, -.130] }, B), ['A B C D', 'D C E F'], { core: [.06, 1.2, 0], band: 0, aura: 0, t: .005, edge: .3, fold: { 'C-D': .1 }, grow: [[.08, 1.38, .1], [.08, 1.38, -.12]] });
  }).both();

  // ── 胸：盾形主壳，领口一道分件线，正中光核往下一线到尖；金色铭文 ──
  piece('breast', { bone: torso, at: 0, out: [0, 0, .22] }, () => {
    plate(b, map({ N: [0, 1.338, .158], C: [.112, 1.376, .110], E: [.124, 1.332, .110], W: [.138, 1.286, .106], S: [.108, 1.196, .126], D: [0, 1.104, .168], G: [0, 1.310, .174], M: [0, 1.215, .184], Q: [.070, 1.341, .141], K: [.058, 1.210, .150] }, B),
      ['N G Q C', 'Q C E', 'G M W E Q', 'M D K', 'M K W', 'K S W', 'K D S'], { sym: true, t: .006, line: .1, fold: { 'G-Q-C': .68, 'G-M-D': -.9 }, a: () => .8, grow: [[0, 1.4, 0], [0, 1.1, 0]] });
    // 从原画量的正面投影：q(横, 纵) 以图上像素计，右半边
    const q = (x: number, y: number): [number, number] => { const p = B(x * .2215e-3, 1.715 - (720 + y / 2) / 2162, 0); return [p[0], p[1]]; }, L = (l: Q4[]) => [...l, ...l.map(p => [...p].reverse().map(([x, y]) => [-x, y]) as Q4)];
    ink(b, L([[q(35, 575), q(88, 482), q(150, 398)], [q(88, 482), q(265, 442), q(205, 326), q(150, 398)], [q(265, 442), q(400, 350), q(345, 270), q(205, 326)], [q(400, 350), q(462, 205), q(345, 270)]]), { lift: .008, aura: .014 });
    ink(b, L([[q(150, 424), q(262, 414), q(222, 346), q(172, 380)], [q(262, 414), q(368, 340), q(335, 292), q(222, 346)]]), { gold: 1.45, glow: .5, lift: .011 });
    ink(b, L([[q(546, 420), q(360, 602), q(338, 552)], [q(360, 602), q(210, 646), q(166, 594), q(338, 552)], [q(210, 646), q(0, 1030), q(0, 912), q(166, 594)]]), { lift: .009, aura: .012 });
    ink(b, [[q(0, 372), q(38, 304), q(0, 226), q(-38, 304)]], { gold: 2, glow: .9, lift: .012, aura: .016 });
  }).one();
  // 侧板：上沿塞在胸甲底下，绕过腰侧接到背甲边上，连成一片
  piece('flank', { bone: torso, at: .1, out: [.1, 0, .06] }, () => {
    plate(b, map({ A: [.046, 1.232, .150], B: [.108, 1.258, .106], C: [.126, 1.250, .046], I: [.124, 1.250, -.040], D: [.036, 1.156, .154], G: [.070, 1.150, .142], E: [.100, 1.154, .110], F: [.119, 1.160, .048], H: [.113, 1.166, -.040] }, B), ['A D G E B', 'B E F C', 'C F H I'], { band: .007, edge: .6, rim: { 'I-H': .12, 'F-H': .3, 'C-I': .3 }, a: () => -.2, grow: [[0, 1.26, 0], [0, 1.16, 0]] });
  }).both();

  // ── 背：肩胛主壳 + 三节收窄的脊甲，一节压一节；正中一道金线，两侧回纹 ──
  piece('back', { bone: torso, at: .04, out: [0, 0, -.22] }, () => {
    plate(b, map({ A: [0, 1.338, -.162], B: [.060, 1.366, -.147], C: [.096, 1.372, -.127], R: [.110, 1.350, -.127], E: [.124, 1.320, -.123], F: [.131, 1.290, -.118], G: [.122, 1.260, -.122], H: [.064, 1.232, -.135], J: [0, 1.204, -.142], P: [0, 1.316, -.165], Q: [.038, 1.331, -.156] }, B),
      ['A P Q B', 'B Q R C', 'P J H G F E R Q'], { sym: true, t: .006, fold: { 'P-Q-R': .7, 'Q-B': .2, 'P-J': -.8 }, a: f => f.startsWith('P') ? .85 : .6, grow: [[0, 1.4, 0], [0, 1.1, 0]] });
    const q = (x: number, y: number): [number, number] => { const p = B(x / 5150, 1.2935 - (y - 400) / 5400, 0); return [p[0], p[1]]; }, L = (l: Q4[]) => [...l, ...l.map(p => p.map(([x, y]) => [-x, y]) as Q4)];
    ink(b, L([[q(88, 285), q(125, 330), q(125, 740), q(74, 812)], [q(88, 285), q(488, 168), q(434, 238), q(125, 330)], [q(488, 168), q(438, 490), q(396, 446), q(434, 238)], [q(438, 490), q(240, 540), q(240, 490), q(396, 446)], [q(240, 560), q(288, 560), q(282, 646), q(236, 612)], [q(282, 646), q(160, 692), q(128, 658), q(236, 612)],
      [q(152, 384), q(198, 430), q(198, 572), q(152, 572)], [q(152, 384), q(358, 320), q(312, 390), q(198, 430)], [q(358, 320), q(342, 420), q(300, 428), q(312, 390)]]), { back: true, lift: .007, aura: .010 });
    ink(b, [[q(0, 372), q(28, 305), q(0, 222), q(-28, 305)]], { back: true, gold: 2, glow: .9, lift: .010 });
  }).one();
  /** 脊甲两节：外缘连成一条往腰收的直线，每节里再有一圈与下沿平行的分件线 */
  const ridge = (id: string, at: number, p: Record<string, P3>) => piece(id, { bone: torso, at, out: [0, 0, -.18] }, () => { plate(b, map(p, B), ['A P Y Q U', 'P J H G Q Y'], { sym: true, band: .006, t: .006, fold: { 'P-Y-Q': .66, 'P-J': .46 }, a: f => f.startsWith('A') ? .86 : .72, grow: [p.A, p.J] }); }).one();
  ridge('spine1', .12, { A: [0, 1.238, -.124], U: [.118, 1.266, -.104], Q: [.106, 1.226, -.105], G: [.098, 1.196, -.104], H: [.050, 1.171, -.116], J: [0, 1.146, -.125], P: [0, 1.172, -.126], Y: [.058, 1.198, -.117] });
  ridge('spine2', .18, { A: [0, 1.180, -.110], U: [.095, 1.206, -.090], Q: [.082, 1.166, -.091], G: [.070, 1.134, -.092], H: [.036, 1.108, -.104], J: [0, 1.082, -.113], P: [0, 1.110, -.112], Y: [.042, 1.135, -.103] });

  // ── 前臂：贴手臂往腕部收细的护臂，上口内侧两角挑尖，外侧直接长成一根往后外斜 25 度的长尖，和主壳是一整片；腕上一环。中间留出一截，镯子整个露在外面 ──
  const AZ = loose ? .004 : .008, fk = loose ? 1.2 : 1, L = (a: number, y: number, r: number): P3 => [AX - .001 + Math.sin(a * D) * r * fk, y, AZ + Math.cos(a * D) * r * fk * 1.1];
  // 长尖的上半截一半跟上臂：屈肘时往回贴，不会从身侧戳出去
  piece('bracer', { bone: q => { const w = cut((q[1] - 1.05) / .07) * .5; return [['foreL', 1 - w], ['armL', Math.max(.001, w)]]; }, at: .35, out: [.14, 0, 0] }, () => {
    const an = [-52, 4, 46, 88, 132, 176, 232], p: Record<string, P3> = {}; an.forEach((a, k) => { p['M' + k] = L(a, k % 6 ? .976 : .988, .056); p['W' + k] = L(a, [.934, .931, .927, .922, .927, .931, .934][k], .051); });
    Object.assign(p, { A0: L(-52, 1.054, .072), A1: L(4, .998, .066), C: L(88, 1.020, .0735), A5: L(176, 1.000, .066), A6: L(232, 1.058, .073), E: L(112, 1.106, .083) });
    const f = ['A0 M0 M1 A1', 'A1 M1 M2 M3 C', 'C M3 M4 M5 A5', 'A5 M5 M6 A6', 'A1 C E', 'C A5 E']; for (let k = 0; k < 6; k++) f.push(`M${k} W${k} W${k + 1} M${k + 1}`);
    plate(b, p, f, { core: [AX, .98, AZ], band: .006, a: f => f.endsWith('E') ? .1 : .3, fold: { 'E-C-M3-W3': .55, 'A1-M1-W1': .14, 'A5-M5-W5': .14 }, grow: [[AX, .92, 0], [AX, 1.12, 0]] });
    const n = 10, id = Array.from({ length: n }, (_, i) => { const a = 18 + i * 36; return [[.862, .031], [.863, .0375], [.881, .0375], [.882, .031]].map(([y, k]) => b.v([AX - .003 + Math.sin(a * D) * k * fk, y, .013 + Math.cos(a * D) * (k + .011) * fk], .1)); });
    for (let i = 0; i < n; i++) { const p = id[i], q = id[(i + 1) % n]; b.f([p[1], q[1], q[2], p[2]], .1, .1, [1, 0, 1, 0]); b.f([p[2], q[2], q[3], p[3]], .1, .1, [1, 0, .6, 0]); b.f([p[0], q[0], q[1], p[1]], .1, .1, [.6, 0, 1, 0]); }
  }).both();

  // ── 腰：前后各两片上翘的腰板、正中小盾扣、侧前菱扣 ──
  piece('belt', { bone: waist, at: .28, out: [0, 0, .1] }, () => {
    const core: P3 = [0, 1.08, 0], W = (p: Record<string, P3>) => map(p, B);
    plate(b, W({ A: [.022, 1.094, .166], B: [.078, 1.096, .152], T: [.134, 1.124, .096], C: [.142, 1.090, .092], E: [.130, 1.062, .098], F: [.078, 1.058, .152], G: [.022, 1.058, .166] }), ['A G F B', 'B F E C T'], { core, band: .005, t: .005, fold: { 'B-F': .25 }, grow: [[0, 1.08, 0], [.13, 1.08, 0]] });
    plate(b, W({ A: [.026, 1.096, -.132], B: [.070, 1.102, -.126], T: [.130, 1.128, -.088], C: [.128, 1.090, -.090], E: [.114, 1.060, -.096], F: [.026, 1.056, -.132], G: [.074, 1.080, -.128] }), ['A F G B', 'B G T', 'G F E', 'G E C T'], { core, band: .005, t: .005, fold: { 'T-G': .5, 'G-E': .25 }, grow: [[0, 1.08, 0], [.13, 1.08, 0]] });
    for (const [c, u, n] of [[[.106, 1.074, .136], [.6, 0, -.55], [.55, .1, .75]], [[.092, 1.082, -.129], [-.9, 0, -.3], [.3, 0, -.95]]] as [P3, P3, P3][]) { const U = nor(u), N = nor(n), at = (x: number, y: number, z: number) => b.v(add(add(add(B(...c), U, x), [0, 1, 0], y), N, z), .8), m = at(0, 0, .010), r = [at(.015, 0, 0), at(0, .019, 0), at(-.015, 0, 0), at(0, -.019, 0)]; for (let i = 0; i < 4; i++) b.f([r[i], r[(i + 1) % 4], m], .15, .2, [1, .45, .45]); }
  }).both();
  piece('sash', { bone: waist, at: .3, out: [0, 0, -.1] }, () => { plate(b, map({ A: [0, 1.050, -.134], B: [0, 1.022, -.142], C: [.090, 1.030, -.122], E: [.112, 1.052, -.098] }, B), ['A B C E'], { sym: true, core: [0, 1.04, 0], band: 0, t: .005, edge: .5, aura: .016, grow: [[0, 1.04, 0], [.11, 1.04, 0]] }); }).one();
  piece('buckle', { bone: waist, at: .34, out: [0, 0, .12] }, () => { plate(b, map({ A: [0, 1.098, .186], B: [.030, 1.106, .176], C: [.034, 1.080, .174], E: [0, 1.036, .180], M: [0, 1.076, .192] }, B), ['A M C B', 'M E C'], { sym: true, band: .005, t: .006, core: [0, 1.08, 0], fold: { 'A-M-E': .7, 'M-C': .2 }, grow: [[0, 1.1, 0], [0, 1.04, 0]] }); }).one();

  // ── 裙：每侧两层，裹住胯侧，尖朝斜后，让开垂着的手 ──
  const S = (x: number, y: number, z: number): P3 => [x * wide, y, z * wide];
  piece('skirt1', { bone: skirt(.7), at: .34, out: [.12, -.02, 0] }, () => {
    plate(b, map({ A0: [.098, 1.050, .156], A1: [.130, 1.048, .114], A2: [.146, 1.044, .016], A3: [.134, 1.048, -.100], A4: [.044, 1.050, -.146], B1: [.152, .996, .142], B2: [.172, .962, .022], T: [.243, .896, -.150], B4: [.108, .980, -.174] }, S), ['A0 B1 A1', 'A1 B1 B2 A2', 'A2 B2 T A3', 'A3 T B4 A4'], { core: [0, 1.02, 0], t: .006, fold: { 'A1-B1': .3, 'A2-B2': .3, 'A3-T': 1 }, a: () => -.8, grow: [[0, 1.06, 0], [.1, .93, 0]] });
  }).both();
  piece('skirt2', { bone: skirt(.7), at: .42, out: [.16, -.04, 0] }, () => {
    plate(b, map({ U0: [.106, 1.034, .134], U1: [.120, 1.032, .094], U2: [.122, 1.028, .012], U3: [.110, 1.032, -.080], U4: [.044, 1.034, -.112], V0: [.172, .858, .134], V1: [.184, .840, .048], W: [.265, .843, -.130], T: [.298, .576, -.150], V3: [.206, .733, -.172], V4: [.126, .781, -.160] }, S), ['U0 V0 V1 U1', 'U1 V1 U2', 'U2 V1 T W', 'U2 W U3', 'U3 W T V3', 'U3 V3 V4 U4'],
      { core: [0, .95, 0], band: .013, t: .005, line: .23, gild: { 'U4-V4': 1, 'V4-V3': 1, 'V3-T': 1.12 }, fold: { 'U1-V1': .45, 'U2-V1': .12, 'U2-W-T': 1, 'U3-W': .28, 'U3-V3': .35 }, a: () => -.9, grow: [[0, 1.05, 0], [.1, .7, 0]] });
  }).both();

  // ── 遁：尖角护膝 ──
  const k = loose ? .022 : 0, leg = (x: number, y: number, z: number): P3 => [X0 + (x < 0 ? Math.max(loose ? -.068 : -1, x - k * .4) : x + Math.sign(x) * k), y, z + Math.sign(z) * k], CL: P3 = [X0, .35, 0], /* 裤子是黑的，甲面几乎不着色，只留边线、膝口折线与外圈的光，不能罩成一截金属假肢 */ shin = { bone: 'shinL', set: 'step', thin: .95 };
  piece('knee', { ...shin, bone: () => [['shinL', .55], ['legL', .45]], at: .2, out: [.02, .02, .12] }, () => {
    plate(b, map({ N: [0, .508, .086], M: [0, .446, .108], O: [.083, .474, .044], S: [.086, .486, -.004], T: [.097, .606, .012], U: [.070, .536, .058], I: [-.075, .478, .044], J: [-.080, .538, .034], P: [.040, .512, .082], Q: [-.034, .512, .082] }, leg), ['N M O P', 'P O U', 'U O S T', 'N M I Q', 'Q I J'], { core: [X0, .47, -.02], band: .006, fold: { 'N-M': .9, 'P-O': .2, 'Q-I': .2, 'U-O': .4 }, grow: [[X0, .46, 0], [X0, .6, 0]] });
  }).both();
  // 小腿：前后各一片主壳，正中一道折棱，往踝收窄；外后侧夹一片窄翼
  piece('shin', { ...shin, at: 0, out: [.02, 0, .14] }, () => {
    plate(b, map({ A: [0, .466, .086], B: [.064, .450, .036], C: [.074, .404, .028], E: [.026, .196, .062], F: [0, .160, .077], G: [-.024, .196, .062], H: [-.070, .398, .028], J: [-.060, .446, .036], M: [0, .386, .102], K: [.036, .460, .070], L: [.044, .388, .079], V: [-.034, .458, .070], U: [-.041, .384, .079] }, leg), ['A M L K', 'K L C B', 'M F L', 'L F E C', 'A M U V', 'V U H J', 'M F U', 'U F G H'], { core: CL, band: .008, fold: { 'A-M-F': .7, 'K-L-F': .62, 'V-U-F': .54 }, grow: [[X0, .17, 0], [X0, .45, 0]] });
  }).both();
  piece('calf', { ...shin, at: .06, out: [.02, 0, -.14] }, () => { // 外角收低，让护膝那根尖独自挑高；内角往外挑，一高一矮
    plate(b, map({ A: [0, .430, -.102], B: [.082, .505, -.046], C: [.078, .398, -.034], E: [.025, .216, -.080], F: [0, .180, -.094], G: [-.023, .216, -.080], H: [-.072, .392, -.034], J: [-.070, .477, -.050], M: [0, .356, -.116], K: [.038, .446, -.084], L: [.045, .370, -.091], V: [-.034, .440, -.084], U: [-.042, .366, -.091] }, leg), ['A M L K', 'K L C B', 'M F L', 'L F E C', 'A M U V', 'V U H J', 'M F U', 'U F G H'], { core: CL, band: .008, fold: { 'A-M-F': .7, 'K-L-F': .62, 'V-U-F': .54 }, grow: [[X0, .17, 0], [X0, .5, 0]] });
  }).both();
  // 踝后一高一矮两片光鳍，根贴着鞋口
  piece('ankle', { bone: 'footL', set: 'step', at: .4, out: [.05, .05, -.06] }, () => {
    const q = loose ? .018 : 0; fin(b, [[[X0 + .034 + q, .150, -.088 - q * .4], 0, 0], [[X0 + .062 + q, .224, -.106 - q * .4], .024, .024], [[X0 + .096 + q, .326, -.130 - q * .4], 0, 0]], [0, .2, 1], .010, { ridge: .79 });
    fin(b, [[[X0 - .036, .146, -.090 - q], 0, 0], [[X0 - .051, .204, -.110 - q], .020, .021], [[X0 - .064, .280, -.134 - q], 0, 0]], [0, .2, 1], .009, { ridge: .6, s0: .2 });
  }).both();
  // 鞋底一道绿光：贴着鞋底外沿，外面一片绿晕往地上虚掉
  piece('sole', { bone: 'footL', set: 'step', at: 0 }, () => {
    const R = loose ? [.176, .182, .152, .114, .098, .093, .095, .100, .096, .088, .080, .068, .056, .050, .050, .060, .088, .142] : [.178, .156, .100, .068, .056, .053, .058, .073, .086, .088, .092, .094, .084, .073, .076, .096, .136, .172], n = R.length, g = Array.from({ length: n }, (_, i) => { const a = i * Math.PI * 2 / n, c = (r: number, y: number) => b.v([X0 + Math.sin(a) * r, y, -.010 + Math.cos(a) * r], i / n); return [c(R[i] - .001, .020), c(R[i] + .006, .010), c(R[i] + .006 + .056 / DAY, .006)]; }), toe = (i: number) => .85 + .6 * cut(Math.cos((i + .5) * Math.PI * 2 / n)); // 前掌处最亮
    for (let i = 0; i < n; i++) { const p = g[i], q = g[(i + 1) % n]; b.f([p[1], q[1], q[0], p[0]], .88, .2, [0, 0, 0, 0]); b.glow(() => b.f([q[1], p[1], p[2], q[2]], toe(i), 0, [0, 0, 0, 0])); }
  }).both();
  return b.build(undefined, FOX_RUNE);
}
