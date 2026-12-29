/**
 * 机械刃：刃轮的九片刃尾与灵兽化的兵器刃共用。先在平面里描外缘、内缘两条线，沿刃分段铺成有厚度的硬面：一道贯通的中折棱、内缘一条平行细线，
 * 斜切的拼接口里透暗金，尖端白金；刃面可以贴一枚方折回纹，轮廓外一圈柔光、尖上一缕光焰。
 */
import * as THREE from 'three';
import { ShellBuilder, type P3 } from './shell';

export type V2 = [number, number];
/** 平面里的一点加上离刃面的厚度 h → 空间 */
export type Lay = (x: number, y: number, h: number) => P3;
/** 刃身的一道横断面：q[面][条]=[x, y, h]，面 0 背 1 正；id 是对应的顶点；g 着金 s 长出来的先后 */
export interface Row { q: P3[][]; id: number[][]; g: number[]; s: number }
export interface RunOpt { /** 横向各条线在刃宽上的位置(0 外缘 1 内缘)与鼓起(占厚度) */ us: number[]; hs: number[]; /** 半厚(米) */ th: number; s: V2; gold?: (t: number, u: number) => number; /** 只取两缘上的这一段 */ t?: V2; /** 起、止两道断面中点(平面坐标)，做斜切或弧形的接口 */ mid?: [V2?, V2?]; /** 绕自身长轴斜一点(弧度的正切)：内缘朝背面抬 */ tilt?: number; /** 中折棱沿刃从哪斜到哪(横向位置) */ slope?: V2; /** 内缘上切一道斜槽：[槽口起, 槽口止, 槽底, 槽底到横向几成]，前三个以长度计 0..1 */ dent?: [number, number, number, number]; /** 背着玩家的那一面少铺一条，省三角 */ lite?: boolean; /** 沿刃 0..1 → 从根到尖的先后(缺省均匀) */ warp?: (k: number) => number }
/** 一枚方折回纹：a 沿刃朝尖，b 从外缘朝内缘；一笔回到自己里面，根侧留一条尾 */
const KEY: V2[] = [[0, -.08], [0, 1], [1, 1], [1, 0], [.34, 0], [.34, .62], [.72, .62]];
export const lineOf = (p: V2[]) => new THREE.CatmullRomCurve3(p.map(([x, y]) => new THREE.Vector3(x, y, 0)), false, 'centripetal');
const mix = (a: P3, b: P3, t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export class Edge {
  private det: number;
  constructor(private b: ShellBuilder, private at: Lay) { const o = at(0, 0, 0), e = [at(1e-3, 0, 0), at(0, 1e-3, 0), at(0, 0, 1e-3)].map(p => p.map((x, i) => x - o[i])); this.det = Math.sign((e[0][1] * e[1][2] - e[0][2] * e[1][1]) * e[2][0] + (e[0][2] * e[1][0] - e[0][0] * e[1][2]) * e[2][1] + (e[0][0] * e[1][1] - e[0][1] * e[1][0]) * e[2][2]) || 1; }
  put(p: P3, s: number, g = 0) { return this.b.v(this.at(...p), s, g); }
  /** 加一个面：side 0=朝背 1=朝正，转向自动定；重复的点自动收掉 */
  face(P: P3[], id: number[], side: number, glow = 0, w?: number[], gold?: number, a = 0) {
    const k = id.map((x, i) => x !== id[(i + 1) % id.length] ? i : -1).filter(i => i >= 0); if (k.length < 3) return; let n = 0; k.forEach((i, m) => { const u = P[i], v = P[k[(m + 1) % k.length]]; n += u[0] * v[1] - v[0] * u[1]; });
    const ids = k.map(i => id[i]), ws = w && k.map(i => w[i]), rev = n * (side ? 1 : -1) * this.det < 0; this.b.f(rev ? [...ids].reverse() : ids, glow, a, ws && (rev ? ws.map((_, i) => ws[(2 * ws.length - 2 - i) % ws.length]) : ws), gold);
  }
  /** 沿两缘铺 n 段 */
  run(A: THREE.Curve<THREE.Vector3>, B: THREE.Curve<THREE.Vector3>, n: number, o: RunOpt): Row[] {
    const [t0, t1] = o.t ?? [0, 1], L = o.us.length - 1, D = o.dent, ks = Array.from({ length: n + 1 }, (_, i) => i / n).filter(k => !D || Math.abs(k - (D[0] + D[1]) / 2) > .3 / n); if (D) { ks.push(D[0], (D[0] + D[1]) / 2, D[1]); ks.sort((a, b) => a - b); } n = ks.length - 1;
    const rows = ks.map((k0, i): Row => {
      const pit = D && k0 === (D[0] + D[1]) / 2, us = o.us.map((u, j) => o.slope && j === 1 ? o.slope[0] + (o.slope[1] - o.slope[0]) * k0 : pit && j > 1 ? D[3] - (L - j) * .012 : u);
      const t = t0 + (t1 - t0) * k0, a = A.getPointAt(t), c = B.getPointAt(t), w = a.distanceTo(c), s = o.s[0] + (o.s[1] - o.s[0]) * (o.warp?.(k0) ?? k0), h = Math.min(o.th, w * .16), tl = (o.tilt ?? 0) * w * .5, m = i === 0 ? o.mid?.[0] : i === n ? o.mid?.[1] : undefined, mx = m ? m[0] - (a.x + c.x) / 2 : 0, my = m ? m[1] - (a.y + c.y) / 2 : 0, g = us.map(u => o.gold?.(k0, u) ?? 0), b0 = pit ? A.getPointAt(D[2]) : a, b1 = pit ? B.getPointAt(D[2]) : c;
      const q = [-1, 1].map(sd => us.map((u, j): P3 => { const e = 4 * u * (1 - u), x = j > 1 ? b0 : a, y = j > 1 ? b1 : c; return [x.x + (y.x - x.x) * u + mx * e, x.y + (y.y - x.y) * u + my * e, tl * (1 - 2 * u) + sd * h * o.hs[j]]; }));
      if (w < 1e-4) { const k = this.put(q[0][0], s, g[0]); return { q, id: q.map(r => r.map(() => k)), g, s }; }
      const id0 = q[0].map((p, j) => this.put(p, s, g[j])); return { q, id: [id0, q[1].map((p, j) => o.hs[j] ? this.put(p, s, g[j]) : id0[j])], g, s };
    });
    for (let i = 0; i < n; i++) for (let j = 0; j < L; j++) for (const sd of [0, 1]) { const R = rows[i], N = rows[i + 1], lt = o.lite && sd && L > 2, k = lt && j === 1 ? L : j + 1; if (lt && j > 1) continue; this.face([R.q[sd][j], R.q[sd][k], N.q[sd][k], N.q[sd][j]], [R.id[sd][j], R.id[sd][k], N.id[sd][k], N.id[sd][j]], sd); }
    return rows;
  }
  /** 沿刃描线：第 j 条，两面都描；cross=第几道横断面 */
  long(R: Row[], j: number, w: number, gold = false) { for (const sd of [0, 1]) this.b.crease(R.map(r => r.id[sd][j]), w, gold); }
  cross(r: Row, w: number, gold = false) { for (const sd of [0, 1]) this.b.crease(r.id[sd], w, gold); }
  /** 拼接口：两道断面之间一片往里缩的暗金 */
  joint(a: Row, c: Row, s: number) {
    const cut = (r: Row, sd: number) => { const q = r.q[sd], L = q.length - 1, m = q[1]; return [mix(q[0], m, .03), m, mix(q[L], m, .03)].map((p): P3 => [p[0], p[1], p[2] * .7]); };
    for (const sd of [0, 1]) { const A = cut(a, sd), C = cut(c, sd), ia = A.map(p => this.put(p, s, 1)), ic = C.map(p => this.put(p, s, 1)); for (const j of [0, 1]) this.face([A[j], A[j + 1], C[j + 1], C[j]], [ia[j], ia[j + 1], ic[j + 1], ic[j]], sd, 0, [0, 0, 0, 0], 1, -1); }
  }
  /** 刃面上的一点：第 a 段(小数)、横向 u，往外抬 lift */
  on(R: Row[], us: number[], sd: number, a: number, u: number, lift = .0024): P3 { const f = Math.max(0, Math.min(R.length - 1.001, a)), i = Math.floor(f); let j = 0; while (j < us.length - 2 && u > us[j + 1]) j++; const v = (u - us[j]) / (us[j + 1] - us[j]), p = mix(mix(R[i].q[sd][j], R[i].q[sd][j + 1], v), mix(R[i + 1].q[sd][j], R[i + 1].q[sd][j + 1], v), f - i); return [p[0], p[1], p[2] + (sd ? lift : -lift)]; }
  /** 笔画：折线 pts=[a 沿刃 0..1, b 横向 0..1]，每段一个四边形，拐角对齐；box=[a0,a1,u0,u1] 占刃面哪一块(a 以段计)，wa wb=笔画粗细占这一块的几成。两面都有 */
  rune(R: Row[], us: number[], box: [number, number, number, number], o: { pts?: V2[]; wa?: number; wb?: number; gold?: number; /** 缺省跟着底下刃面，刃弯了字才贴得住 */ s?: number; /** 浮起多少(米) */ lift?: number} = {}) {
    const P = o.pts ?? KEY, wa = o.wa ?? .17, wb = o.wb ?? .24, [a0, a1, u0, u1] = box, dir = (i: number): V2 => P[i] && P[i + 1] ? [Math.sign(+(P[i + 1][0] - P[i][0]).toFixed(4)), Math.sign(+(P[i + 1][1] - P[i][1]).toFixed(4))] : [0, 0];
    const off = P.map((p, i) => { const u = dir(i - 1), v = dir(i); return [-1, 1].map((m): V2 => [a0 + (a1 - a0) * (p[0] - m * (u[1] + v[1]) * wa / 2), u0 + (u1 - u0) * (p[1] + m * (u[0] + v[0]) * wb / 2)]); });
    // 笔画跨过折棱就沿棱切开，两半各贴各的面
    const half = (Q: V2[], k: number, side: number) => Q.flatMap((p, i): V2[] => { const n = Q[(i + 1) % Q.length], x = (p[1] - k) * side, y = (n[1] - k) * side; return [...(x >= 0 ? [p] : []), ...(x * y < 0 ? [[p[0] + (n[0] - p[0]) * x / (x - y), k] as V2] : [])]; });
    for (let i = 0; i + 1 < P.length; i++) { let L: V2[][] = [[off[i][0], off[i + 1][0], off[i + 1][1], off[i][1]]]; for (const k of us.slice(1, -1)) L = L.flatMap(Q => Q.some(p => p[1] > k + 1e-3) && Q.some(p => p[1] < k - 1e-3) ? [half(Q, k, 1), half(Q, k, -1)] : [Q]);
      for (const Q of L) { const m = Q.reduce((x, p) => x + p[1], 0) / Q.length; for (const sd of [0, 1]) { const S = Q.map(p => this.on(R, us, sd, p[0], p[1] + (m - p[1]) * 1e-3, o.lift)), at = (a: number) => { const f = Math.max(0, Math.min(R.length - 1.001, a)), i = Math.floor(f); return R[i].s + (R[i + 1].s - R[i].s) * (f - i); }; this.face(S, S.map((p, i) => this.put(p, o.s ?? at(Q[i][0]))), sd, 1, Q.map(() => 0), o.gold ?? 1); } } }
  }
  /** 轮廓外一圈柔光；gd 给出每道断面偏金几成，w=光晕多宽(wg 是金的那段)，far=各断面再放宽几倍 */
  aura(R: Row[], gd: (i: number) => number, w = .036, wg = .048, far: (i: number) => number = () => 1) {
    const L = R[0].q[0].length - 1, wd = (r: Row) => r.s < .3 ? 1 : Math.hypot(r.q[0][0][0] - r.q[0][L][0], r.q[0][0][1] - r.q[0][L][1]), rim = [...R.map((r, i) => ({ p: r.q[0][0], s: r.s, g: gd(i), w: wd(r), k: far(i) })), ...R.map((r, i) => ({ p: r.q[0][L], s: r.s, g: gd(i), w: wd(r), k: far(i) })).reverse()].filter((x, i, a) => { const y = a[(i + a.length - 1) % a.length].p; return Math.hypot(x.p[0] - y[0], x.p[1] - y[1]) > 1e-4; }), n = rim.length; let ar = 0; rim.forEach((x, i) => { const y = rim[(i + 1) % n]; ar += x.p[0] * y.p[1] - y.p[0] * x.p[1]; });
    const v = rim.map((x, i) => { const p = rim[(i + n - 1) % n].p, c = rim[(i + 1) % n].p, u = (a: P3, b: P3): V2 => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; }, n1 = u(p, x.p), n2 = u(x.p, c), tip = n1[0] * n2[0] + n1[1] * n2[1] < -.2 /* 尖角：直接朝尖的方向送出去 */, sg = Math.sign(ar), nx = tip ? (n2[1] - n1[1]) * sg : n1[0] + n2[0], ny = tip ? (n1[0] - n2[0]) * sg : n1[1] + n2[1], l = Math.hypot(nx, ny) || 1, k = (w + (wg - w) * x.g) * x.k * Math.min(1.35, 2 / l) / l * Math.sign(ar) * (.3 + .7 * Math.min(1, x.w / .024)); const g = x.g < 1 ? x.g : 1 + .95 * (1 - Math.min(1, x.w / .03)); /* 刃尖越细柔光越淡，交给光焰接手 */ return [this.put(x.p, x.s, g), this.put([x.p[0] + nx * k, x.p[1] + ny * k, x.p[2]], x.s, g)]; });
    this.b.glow(() => { for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.b.f([v[i][0], v[j][0], v[j][1], v[i][1]], 0, 0, [0, 0, 0, 0]); } });
  }
  /** 尖上一缕光焰：从中线 t0 处起，顺着刃的弯势再甩出去 ext(占刃尖长) */
  wisp(A: THREE.Curve<THREE.Vector3>, B: THREE.Curve<THREE.Vector3>, o: { t0?: number; w?: number; ext?: number; h?: number; s?: number } = {}) {
    const at = (t: number) => t > .8 ? A.getPointAt(t) : A.getPointAt(t).lerp(B.getPointAt(t), .5), t0 = A.getTangentAt(.8), d = A.getTangentAt(1), tw = Math.atan2(t0.x * d.y - t0.y * d.x, t0.dot(d)), z = new THREE.Vector3(0, 0, 1), p = at(1), pts = [at(o.t0 ?? .62), at(.82), p.clone()], w0 = o.w ?? .013; d.multiplyScalar(A.getLength() * .13 * (o.ext ?? 1));
    for (let i = 0; i < 3; i++) { d.applyAxisAngle(z, tw * .45); p.add(d); pts.push(p.clone()); } let id: number[] | null = null; const N = pts.length - 1;
    this.b.flame(() => pts.forEach((v, i) => { const f = i / N, t = pts[Math.min(i + 1, N)].clone().sub(pts[Math.max(0, i - 1)]).normalize(), w = w0 * Math.sin(Math.min(1, f * 1.9 + .15) * Math.PI / 2) * (1 - f * .85), k = [1, -1].map(q => this.put([v.x - t.y * w * q, v.y + t.x * w * q, o.h ?? -.012], o.s ?? 1, Math.max(0, f * 1.35 - .35))); if (id) this.b.f([id[0], k[0], k[1], id[1]], 0, 0, [0, 0, 0, 0]); id = k; }));
  }
}
/** 刃身横向：外缘、中折棱、内缘细线、内缘 */
export const US = [0, .60, .84, 1], HS = [0, 1, .42, 0];
/** 一片完整的机械刃：绿刃 + 斜切拼接口 + 白金尖 */
export interface Cut { out: V2[]; inn: V2[]; cut: V2; tout: V2[]; tinn: V2[]; tcut: V2 }
export function saber(b: ShellBuilder, lay: Lay, T: Cut, o: { nb?: number; nt?: number; th?: number; tilt?: number; us?: number[]; hs?: number[]; rune?: [number, number, number, number]; /** 光晕宽 */ aura?: V2; /** 内缘切一道斜槽，见 RunOpt.dent */ notch?: [number, number, number, number]; /** 省三角：背着玩家的那面少铺一条 */ lite?: boolean; wisp?: boolean; /** 光焰甩出多长 */ ext?: number; /** 根端渐隐到全透 */ fade?: boolean; at?: V2 } = {}): Row[] {
  const E = new Edge(b, lay), nb = o.nb ?? 6, nt = o.nt ?? 5, us = o.us ?? US, hs = o.hs ?? HS, th = o.th ?? .0125, tilt = o.tilt, O = lineOf(T.out), I = lineOf(T.inn), A = lineOf(T.tout), B = lineOf(T.tinn), [s0, s1] = o.at ?? [0, 1], S = (x: number) => s0 + (s1 - s0) * x;
  const body = E.run(O, I, nb, { us, hs, th, tilt, dent: o.notch, lite: o.lite, s: [S(0), S(.64)], gold: t => t > .99 ? .05 : o.fade ? Math.min(0, t * 2.7 - 1) : 0, mid: [undefined, T.cut] }), tu = [0, .55, 1], tip = { us: tu, hs: [0, 1, 0], th: th * .8, tilt }, hoop = E.run(A, B, 1, { ...tip, s: [S(.66), S(.7)], gold: () => 1, t: [0, .1], mid: [T.tcut], slope: [.36, .38] }), nb1 = body.length - 1;
  // 金尖从箍口的浓金往尖上变白，外缘比内缘先白；中折棱从箍口斜着收到尖
  const fang = E.run(A, B, nt, { ...tip, s: [S(.7), S(1)], gold: (t, u) => Math.min(2, 1.16 + t * .98 + (.55 - u) * .13), t: [.1, 1], slope: [.38, .66] });
  E.joint(body[nb1], hoop[0], S(.65)); for (let j = 1; j < us.length - 1; j++) E.long(body, j, j === 1 ? .1 : .24); E.long(body, 0, 1); E.long(body, us.length - 1, 1); E.cross(body[nb1], .95); E.cross(hoop[0], .95); E.cross(fang[0], .9); E.long(fang.slice(0, nt), 1, .8); for (const R of [hoop, fang]) for (const j of [0, 2]) E.long(R, j, 1, R === fang && !j);
  if (o.rune) E.rune(body, us, o.rune);
  const a = o.aura ?? [.036, .032], D = o.notch, rim = D ? body.filter((_, i) => i < 1 || body[i].s - body[i - 1].s > 1e-4 && Math.abs((body[i].s - S(0)) / (S(.64) - S(0)) - (D[0] + D[1]) / 2) > 1e-6) : body, nr = rim.length - 1; E.aura([...rim, ...hoop, ...fang.slice(1)].map(r => ({ ...r, q: r.q.map(q => [q[0], q[1], q[q.length - 1]]) })), i => o.fade && i < 2 ? i * .54 - 1 : i < nr ? 0 : i === nr ? .2 : 1, ...a); if (o.wisp !== false) E.wisp(A, B, { s: S(1), ext: o.ext }); return body;
}
