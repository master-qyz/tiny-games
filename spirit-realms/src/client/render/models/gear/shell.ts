/**
 * 专属灵甲：整套甲由少量大切面拼成，只画光，不画实物。做好的登记在 shells.ts，没做的灵兽先用 ghost.ts 的过渡画法。
 * 造型：一件甲分若干「甲片」，每片由多边形面组成；每个面从中心扇形剖开，顶点带着「离棱线多远」，着色器据此画出干净的亮棱，不另加线条几何。
 * 画法：先淡淡画一遍被挡住的棱，再只写深度，最后画表面；里外层不会叠成一团，玩家自己的衣甲在里面照样看得清。
 * 线条：外沿总是亮的；折棱缺省按夹角自动出线。piece 写 clean:true 就只剩外沿与 crease() 描过的线；panel() 把几个面并成一整块平板(中间不出线、同一个朝向)。
 * 金色：f 的 gold、v 的 g、glyph 的 gold 给面着金(0 绿 1 金 2 白金)；边的亮度写成负数，或 crease 第三参给 true，那条线就是金的。
 * 坐标：脚底 y=0，面朝 +z，角色左侧 = +x，双臂垂直下垂(与 Skel('f') 绑定姿势一致)；少年身材由骨头位置自动带过去。
 */
import * as THREE from 'three';
import { Skel } from '../human/rig';
import { env } from '../props/core';
import { BEAM_GOLD, HDR_GLSL, beamColor, beamMat, beamMesh } from '../../glow';
import { runeUniform, type RuneMap } from './shell-rune';
import { T, type MatU } from './mat';

export type P3 = [number, number, number];
/** 甲片：out=显现前往外飘开的方向(米)，at=第几个显现 0..1，set=属于哪一组(甲/遁/…)，tail=第几条尾(从 1 起) */
export interface PieceOpt { bone: string | ((p: P3) => [string, number][]); out?: P3; at?: number; set?: string; tail?: number; root?: P3; /** 贴身的甲片调透：0=照常 1=中间几乎不着色，衣服颜色才不会脏 */ thin?: number; /** 越近尖端越亮 0..1 */ tip?: number; /** 折棱不自动出线，只留外沿和 crease() 描过的 */ clean?: boolean; /** 抬臂过半时整片再往 out 方向让开几米：叠着的肩甲各转各的，不让开会互相穿 */ lift?: number }
interface Face { v: number[]; e: number; a: number; w?: number[]; k?: number; /** 金色 0..2 */ g?: number; /** 属于哪一整块平板 */ p?: number; /** 流光的流速，见 flow */ fl?: number }
type UV = [number, number];
interface Piece extends PieceOpt { uv?: UV[]; id: string; v: P3[]; s: number[]; g: number[]; f: Face[]; /** 描过的线：边 → 亮度，负数是金线 */ c: Map<string, number> }
/** 一套里最多几片、最多几条会甩的尾 */
export const MAX_PIECE = 48, MAX_TAIL = 12;
/** 柔光面按夜里的宽度建，白天收到这么宽 */
export const DAY = .655;
/** 肩甲专用的两根骨头：跟着上臂抬落，但不跟上臂自转(持剑时手臂内旋近一百度，跟着转肩甲会拧成一团)。由 ShellInst 挂在胸骨下每帧算 */
export const PADS = ['padL', 'padR'];

const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a: P3, b: P3, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], len = (a: P3) => Math.hypot(a[0], a[1], a[2]);
const nor = (a: P3): P3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const lerp3 = (a: P3, b: P3, t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** 边的名字：按位置认，叠在一起的两个顶点算同一个 */
const ekey = (a: P3, b: P3) => { const f = (p: P3) => p.map(x => Math.round(x * 2e4)).join(), x = f(a), y = f(b); return x < y ? x + '|' + y : y + '|' + x; };

export class ShellBuilder {
  pieces: Piece[] = []; private cur!: Piece; private flip = false; private pid = 0; private pn = 0; private fl = 0;
  piece(id: string, o: PieceOpt, f: () => void) {
    const go = (q: 1 | -1, tag: string) => {
      this.flip = q < 0; const B = o.bone, m = (n: string) => q < 0 ? n.replace(/L$/, 'R') : n;
      this.cur = { ...o, id: id + tag, bone: typeof B === 'string' ? m(B) : (p: P3) => B([p[0] * q, p[1], p[2]]).map(([n, w]) => [m(n), w] as [string, number]), out: o.out && [o.out[0] * q, o.out[1], o.out[2]], root: o.root && [o.root[0] * q, o.root[1], o.root[2]], v: [], s: [], g: [], f: [], c: new Map() };
      f(); this.pieces.push(this.cur); this.flip = false;
    };
    return { both: () => { go(1, 'L'); go(-1, 'R'); }, one: () => go(1, '') };
  }
  /** 加一个顶点；s=从根到尖的先后 0..1，显现时从小到大长出来；g=金色 0 绿 1 金 2 白金，-1=全透(从那里渐隐出来)，相邻顶点之间渐变 */
  v(p: P3, s = 0, g = 0): number { this.cur.v.push(this.flip ? [-p[0], p[1], p[2]] : p); this.cur.s.push(s); this.cur.g.push(g); return this.cur.v.length - 1; }
  /** 整片完成后按绑定姿势展开，镜像前的坐标让左右共用一份纹样 */
  mapUV(project: (p: P3, s: number, i: number) => UV) {
    const p = this.cur; p.uv = p.v.map(([x, y, z], i) => project([this.flip ? -x : x, y, z], p.s[i], i));
    // 翻面会换到另一条对角线，凹口附近甚至会多剖出一个中心点。左右从同一顶点起剖
    for (const f of p.f) if (!f.fl && f.v.length === 4) {
      const k = f.v.indexOf(Math.min(...f.v)); if (!k) continue;
      f.v = f.v.slice(k).concat(f.v.slice(0, k));
      if (f.w) f.w = f.w.slice(k).concat(f.w.slice(0, k));
    }
  }
  /** 加一个面(逆时针朝外，凸多边形，几边都行)；glow=本面自己发光多少，a=比别处更实(正)或更透(负)，w=各边亮度(缺省自动：外沿 1，折棱按角度；负数=金线)，gold=整面着金 */
  f(ids: number[], glow = 0, a = 0, w?: number[], gold?: number) { if (this.fl) w = [1, 0, 0, 0]; const n = ids.length, x = { e: glow, a, g: gold, p: this.pid || undefined, fl: this.fl || undefined }; this.cur.f.push(this.flip ? { ...x, v: [...ids].reverse(), w: w && Array.from({ length: n }, (_, i) => w[(2 * n - 2 - i) % n]) } : { ...x, v: ids, w }); }
  /** 里面加的面合成一整块平板：共用一个朝向，彼此之间不出线。弯的地方分成几块平板，折痕才干净 */
  panel(f: () => void) { const o = this.pid; this.pid = ++this.pn; f(); this.pid = o; }
  /** 沿一串顶点描一条设计好的线，盖过自动折棱；w=0 就是抹掉，gold=金线 */
  crease(ids: number[], w = 1, gold = false) { for (let i = 0; i + 1 < ids.length; i++) this.cur.c.set(ekey(this.cur.v[ids[i]], this.cur.v[ids[i + 1]]), gold ? -w : w); }
  /** 里面加的面画成流光：只见一段彗星样的光沿 s 从 0 跑到 1，speed=每秒跑几圈(小于 1)，phase=几十分之几圈的错开 */
  flow(speed: number, phase: number, f: () => void) { this.fl = Math.min(.95, speed) + Math.round(phase * 10); f(); this.fl = 0; }
  /** 里面加的面画成一缕光焰：顶点的 g 是离焰根多远 0..1，越远越淡，边上虚掉 */
  flame(f: () => void) { this.fl = -1; f(); this.fl = 0; }
  /** 里面加的面画成轮廓外的一圈柔光：每面四个点，前两个贴着轮廓，后两个在外(白天只亮到 DAY 那么宽，夜里亮满)；面的 glow 是额外加浓几倍。只画一遍表面时也有 */
  glow(f: () => void) { this.fl = -2; f(); this.fl = 0; }
  /** 一团圆的柔光，只占两个三角：flat 是铺在地上的一片(半径 r)，否则是朝着镜头的光团，画在这一点后面 push 米，前面有人就挡住 */
  orb(c: P3, r: number, o: { flat?: boolean; push?: number } = {}) { this.fl = o.flat ? -4 : -3; const k = o.flat ? r : 0; this.f([[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, z]) => this.v([c[0] + x * k, c[1], c[2] + z * k], o.flat ? r : 0)), r, o.push ?? 0); this.fl = 0; }
  /** 一张网格甲壳：rows 每行点数可不同(差 1 时自动收成三角)；rim=往里翻一道边，看得出厚度 */
  sheet(rows: P3[][], o: { rim?: number; inward?: (p: P3) => P3; glow?: (r: number, c: number) => number; /** 某格更实(正) */ solid?: (r: number, c: number) => number } = {}) {
    const n = rows.length, id = rows.map((r, i) => r.map(p => this.v(p, n > 1 ? i / (n - 1) : 0)));
    for (let i = 0; i + 1 < n; i++) this.zip(id[i], id[i + 1], o.glow && ((c: number) => o.glow!(i, c)), o.solid && ((c: number) => o.solid!(i, c)));
    if (o.rim) { // 沿外沿一圈往里翻
      const loop = [...id[0], ...id.slice(1, -1).map(r => r[r.length - 1]), ...[...id[n - 1]].reverse(), ...id.slice(1, -1).map(r => r[0]).reverse()], q = this.flip ? -1 : 1;
      const inn = loop.map(k => { const p = this.cur.v[k], p0: P3 = [p[0] * q, p[1], p[2]], d = o.inward ? o.inward(p0) : nor([-p0[0], 0, -p0[2]]); return this.v(add(p0, d, o.rim!), this.cur.s[k]); });
      for (let i = 0; i < loop.length; i++) { const j = (i + 1) % loop.length; if (loop[i] !== loop[j]) this.f([inn[i], inn[j], loop[j], loop[i]], .1, .1, this.cur.clean ? [.7, 0, 1, 0] : [1, .3, .5, .3]); }
    }
    return id;
  }
  /** 正面看去 (x,y) 处，当前甲片表面的 z；画胸口、额头的纹样用 */
  drape(x: number, y: number, back = false): number {
    let z = -9; const p = this.cur, q = this.flip ? -1 : 1, X = x * q, B = back ? -1 : 1;
    for (const f of p.f) { const n = f.v.length, c: P3 = [0, 0, 0]; for (const i of f.v) for (let k = 0; k < 3; k++) c[k] += p.v[i][k] / n;
      for (let k = 0; k < n; k++) { const a = p.v[f.v[k]], b = p.v[f.v[(k + 1) % n]], d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(d) < 1e-9) continue; const u = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / d, v = ((b[0] - a[0]) * (y - a[1]) - (X - a[0]) * (b[1] - a[1])) / d; if (u < -.02 || v < -.02 || u + v > 1.02) continue; z = Math.max(z, B * (a[2] + (b[2] - a[2]) * u + (c[2] - a[2]) * v)); } }
    return z < -8 ? NaN : z * B;
  }
  /** 贴在甲面上的发光笔画：poly 为正面投影 [x,y]，一笔一个面；glow 越大越亮，gold=1 用金色 */
  glyph(poly: [number, number][][], o: { lift?: number; glow?: number; back?: boolean; s?: number; gold?: number } = {}) {
    const z = poly.map(q => q.map(([x, y]) => this.drape(x, y, o.back)));   // 先量完再加面，笔画不会叠在笔画上
    poly.forEach((q, i) => { if (z[i].some(Number.isNaN)) throw new Error(this.cur.id + ' 纹样超出甲面 ' + JSON.stringify(q)); this.f(q.map(([x, y], k) => this.v([x, y, z[i][k] + (o.back ? -1 : 1) * (o.lift ?? .006)], o.s ?? .6)), o.glow ?? 1, 0, q.map(() => .9), o.gold); });
  }
  /** 两行点之间铺面：a 在下、b 在上，从左到右 */
  zip(a: number[], b: number[], glow?: (c: number) => number, solid?: (c: number) => number) {
    if (a.length === b.length) { for (let c = 0; c + 1 < a.length; c++) this.f([a[c], a[c + 1], b[c + 1], b[c]], glow?.(c) ?? 0, solid?.(c) ?? 0); return; }
    let i = 0, j = 0; const A = a.length - 1, B = b.length - 1; while (i < A || j < B) { if (j >= B || (i < A && (i + 1) / A <= (j + 1) / B + 1e-6)) { this.f([a[i], a[i + 1], b[j]], glow?.(i) ?? 0); i++; } else { this.f([a[i], b[j + 1], b[j]], glow?.(i) ?? 0); j++; } }
  }
  /** 一串截面圈放样；相邻两圈错开半格，铺成晶体样的三角大切面。圈里只有一个点=收成尖 */
  loft(rings: P3[][], o: { glow?: (i: number) => number; edge?: (i: number) => number | undefined; stagger?: boolean; s?: number[]; /** 折棱减淡 */ soft?: number } = {}) {
    const n = rings.length, id = rings.map((r, i) => r.map(p => this.v(p, o.s?.[i] ?? i / (n - 1)))), g = (i: number) => o.glow?.(i) ?? 0, f0 = this.cur.f.length;
    for (let i = 0; i + 1 < n; i++) {
      const a = id[i], b = id[i + 1], A = a.length, B = b.length, w = o.edge?.(i);
      if (A === 1) for (let k = 0; k < B; k++) this.f([a[0], b[(k + 1) % B], b[k]], g(i)); else if (B === 1) for (let k = 0; k < A; k++) this.f([a[k], a[(k + 1) % A], b[0]], g(i));
      else for (let k = 0; k < A; k++) { const k1 = (k + 1) % A; if (o.stagger === false) this.f([a[k], a[k1], b[k1], b[k]], g(i)); else if (i % 2) { this.f([a[k], b[k1], b[k]], g(i)); this.f([a[k], a[k1], b[k1]], g(i), 0, w === undefined ? undefined : [w, .3, .3]); } else { this.f([a[k], a[k1], b[k]], g(i), 0, w === undefined ? undefined : [w, .3, .3]); this.f([a[k1], b[k1], b[k]], g(i)); } }
    }
    if (o.soft !== undefined) for (const f of this.cur.f.slice(f0)) f.k = o.soft;
    return id;
  }
  /** 弯月形的晶体：沿曲线铺一条两头尖的扁片，外缘鼓、内缘凹，正中一道错落的脊。nrm=扁面朝向，w=各处半宽，t=厚与宽之比 */
  crescent(path: P3[], nrm: P3, w: number[], o: { t?: number; /** 哪几圈画一道横折(其余几乎不画，免得像叶脉) */ cross?: number[]; jag?: number; s0?: number } = {}) {
    const n = w.length, cv = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p)), false, 'centripetal'), c = new THREE.Vector3(), t = new THREE.Vector3(), N = nor(nrm);
    const ring = w.map((h, i) => { const s = i / (n - 1), S = (o.s0 ?? 0) + s * (1 - (o.s0 ?? 0)); cv.getPointAt(s, c); cv.getTangentAt(s, t); const C: P3 = [c.x, c.y, c.z]; if (h <= 0) return [this.v(C, S)]; const u = nor(cross(N, [t.x, t.y, t.z])), z = nor(cross([t.x, t.y, t.z], u)), j = Math.sin(i * 1.9 + .6) * (o.jag ?? .24) * h, k = h * (o.t ?? .34);
      return [add(C, u, h), add(add(C, u, j), z, k), add(C, u, -h), add(add(C, u, -j), z, -k)].map(p => this.v(p, S)); });
    const X = (i: number) => o.cross?.includes(i) ? .42 : 0;
    for (let i = 0; i + 1 < n; i++) { const a = ring[i], b = ring[i + 1]; for (let k = 0; k < 4; k++) { const l = (k + 1) % 4, e = [1, .5, 1, .5], x = X(i), y = X(i + 1); if (a.length > 1 && b.length > 1) this.f([a[l], a[k], b[k], b[l]], 0, 0, [x, e[k], y, e[l]]); else if (b.length === 1) this.f([a[l], a[k], b[0]], 0, 0, [x, e[k], e[l]]); else this.f([a[0], b[k], b[l]], 0, 0, [e[k], y, e[l]]); } }
  }
  /** bones 缺省为人体骨架；兵刃这类整体跟着一个挂点走的，给出自己的骨头名单 */
  build(bones?: string[], rune?: RuneMap): THREE.BufferGeometry {
    const bone = new Map((bones ?? [...new Skel('f').bones.map(b => b.name), ...PADS]).map((n, i) => [n, i])); let tn = 0; 
    // 平的四边形两个三角就够；翘的从中心剖成一圈，免得露出一道斜棱
    const tris = (p: Piece, f: Face) => { const n = f.v.length; if (n === 3) return 1; if (f.fl && n === 4) return 2; if (n > 4) return n; const [a, b, c, d] = f.v.map(i => p.v[i]), m = nor(cross(sub(c, a), sub(d, b))); return Math.abs(dot(sub(b, a), m)) < (p.clean ? .0025 : 6e-4) && dot(cross(sub(b, a), sub(c, a)), m) > 0 && dot(cross(sub(c, a), sub(d, a)), m) > 0 ? 2 : 4; };
    for (const p of this.pieces) for (const f of p.f) tn += tris(p, f);
    const N = tn * 3, uv = rune && new Float32Array(N * 2), pos = new Float32Array(N * 3), nm = new Float32Array(N * 3), fn = new Float32Array(N * 3), ae = new Float32Array(N * 4), as = new Float32Array(N * 4), ag = new Float32Array(N * 2), ap = new Float32Array(N * 4), at = new Float32Array(N * 4), si = new Uint8Array(N * 4), sw = new Float32Array(N * 4); let q = 0;
    this.pieces.forEach((p, pi) => {
      const raw = p.f.map(f => { const c: P3 = [0, 0, 0]; for (let i = 0; i < f.v.length; i++) { const a = p.v[f.v[i]], b = p.v[f.v[(i + 1) % f.v.length]], x = cross(a, b); c[0] += x[0]; c[1] += x[1]; c[2] += x[2]; } return c; }), pan = new Map<number, P3>(); p.f.forEach((f, i) => { if (f.p) pan.set(f.p, add(pan.get(f.p) ?? [0, 0, 0], raw[i])); });
      const N0 = p.f.map((f, i) => nor(f.p ? pan.get(f.p)! : raw[i])), vn: P3[] = p.v.map(() => [0, 0, 0]), ed = new Map<string, number[]>(), key = (a: number, b: number) => ekey(p.v[a], p.v[b]);
      p.f.forEach((f, i) => f.v.forEach((v, k) => { vn[v] = add(vn[v], N0[i]); const e = key(v, f.v[(k + 1) % f.v.length]); (ed.get(e) ?? ed.set(e, []).get(e)!).push(i); }));
      p.f.forEach((f, i) => {
        const n = f.v.length, P = f.v.map(v => p.v[v]), c: P3 = [0, 0, 0]; for (const a of P) for (let k = 0; k < 3; k++) c[k] += a[k] / n; let cs = 0; for (const v of f.v) cs += p.s[v] / n; const cn = nor(f.v.reduce((a, v) => add(a, nor(vn[v])), [0, 0, 0] as P3));
        // 每个顶点带着到各条边的距离(平面内是线性的，插值即准确)；一个三角只带四条：自己那条、左右两条，再挑最近的一条
        const E = f.v.map((a, k) => { const b = f.v[(k + 1) % n], adj = ed.get(key(a, b))!; let w = 1; if (adj.length > 1) w = p.clean || f.p && adj.every(j => p.f[j].p === f.p) ? 0 : Math.min(.8, Math.max(0, (.985 - dot(N0[adj[0]], N0[adj[1]])) * 1.5)); w *= f.k ?? 1; if (f.w) w = f.w[k] ?? w; w = p.c.get(key(a, b)) ?? w; return { A: p.v[a], g: nor(sub(p.v[b], p.v[a])), w }; });
        const far = (P: P3, k: number) => { const e = E[k]; if (!e) return 9; const c = sub(P, e.A), t = dot(c, e.g); return len(sub(c, [e.g[0] * t, e.g[1] * t, e.g[2] * t])); };
        const pick4 = (t: number) => { if (n < 5) return [0, 1, 2, 3]; const m: P3 = lerp3(lerp3(p.v[f.v[t]], p.v[f.v[(t + 1) % n]], .5), c, .4), near = [t, (t + n - 1) % n, (t + 1) % n], rest = E.map((e, k) => k).filter(k => !near.includes(k) && E[k].w).sort((x, y) => far(m, x) - far(m, y)); return [...near, rest[0] ?? 9]; };
        // 扇形剖分的新中心也用同一组重心权重，否则内框过四边形会打折
        const center = p.uv && f.v.reduce<UV>((a, v) => [a[0] + p.uv![v][0] / n, a[1] + p.uv![v][1] / n], [0, 0]);
        const put = (V: P3, S: number, nn: P3, G: number, es: number[], st?: UV) => {
          if (uv && st) uv.set(st, q * 2);
          pos.set(V, q * 3); nm.set(nn, q * 3); fn.set(N0[i], q * 3); ae.set(es.map(k => far(V, k)), q * 4); as.set(es.map(k => E[k]?.w ?? 0), q * 4); ag.set([f.g === undefined ? G : Math.max(G, f.g), f.fl ?? 0], q * 2); ap.set([...(p.out ?? [0, 0, 0]), pi], q * 4); at.set([(p.tail ?? 0) + (p.tip ?? 0) * .45, f.e, S, f.a - (p.thin ?? 0)], q * 4);
          const W = (typeof p.bone === 'string' ? [[p.bone, 1]] : p.bone(V)) as [string, number][]; let sum = 0; for (const x of W) sum += x[1]; W.slice(0, 4).forEach(([bn, bw], j) => { const o = bone.get(bn); if (o === undefined) throw new Error('bone ' + bn); si[q * 4 + j] = o; sw[q * 4 + j] = bw / sum; }); q++;
        };
        const k0 = f.fl ? f.w!.indexOf(1) : 0, vtx = (k: number, es: number[]) => { const v = f.v[k % n]; put(p.v[v], p.s[v], nor(vn[v]), p.g[v], es, p.uv?.[v]); if (f.fl) ae.set(f.fl < -2 ? [k % n === 0 || k % n === 3 ? -1 : 1, k % n < 2 ? 1 : -1, f.e, f.a] : [(k % n - k0 + n) % n < 2 ? 0 : 1, len(sub(p.v[f.v[k0]], p.v[f.v[(k0 + 3) % n]])), 0, 0], q * 4 - 4); }, tc = tris(p, f), gc = f.v.reduce((a, v) => a + p.g[v], 0) / n;
        if (tc < 3) for (let t = 0; t < tc; t++) for (const k of [0, t + 1, t + 2]) vtx(k, [0, 1, 2, 3]); else for (let k = 0; k < n; k++) { const es = pick4(k); vtx(k, es); vtx(k + 1, es); put(c, cs, cn, gc, es, center); }
      });
    });
    const g = new THREE.BufferGeometry(), A = (k: string, a: Float32Array | Uint8Array, n: number) => g.setAttribute(k, new THREE.BufferAttribute(a, n)); A('position', pos, 3); A('normal', nm, 3); A('aF', fn, 3); A('aE', ae, 4); A('aS', as, 4); A('aG', ag, 2); A('aP', ap, 4); A('aT', at, 4); A('skinIndex', si, 4); A('skinWeight', sw, 4);
    if (uv) { A('uv', uv, 2); g.userData.rune = rune; }
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2.2); g.userData.pieces = this.pieces.map(p => ({ id: p.id, at: p.at ?? 0, set: p.set ?? 'armor', tail: p.tail ?? 0, root: p.root ?? [0, 0, 0], lift: p.lift && p.out ? p.lift / len(p.out) : 0, far: p.out ? len(p.out) : 1 })); g.userData.aura = this.pieces.some(p => p.f.some(f => f.fl === -2)); return g;
  }
}

/** 从整套里只取某几组甲片，另成一份几何(甲与遁分开显现) */
export function pick(geo: THREE.BufferGeometry, sets: string[]): THREE.BufferGeometry {
  const all = geo.userData.pieces as { set: string }[], keep = all.map((p, i) => sets.includes(p.set) ? i : -1).filter(i => i >= 0), to = new Map(keep.map((i, n) => [i, n])), ap = geo.attributes.aP.array as Float32Array, N = ap.length / 4, vs: number[] = [];
  for (let i = 0; i < N; i += 3) if (to.has(ap[i * 4 + 3])) vs.push(i, i + 1, i + 2);
  const g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(geo.attributes) as [string, THREE.BufferAttribute][]) { const n = a.itemSize, src = a.array, out = new (src.constructor as Float32ArrayConstructor)(vs.length * n); vs.forEach((v, i) => { for (let j = 0; j < n; j++) out[i * n + j] = src[v * n + j]; }); if (k === 'aP') for (let i = 0; i < vs.length; i++) out[i * 4 + 3] = to.get(out[i * 4 + 3])!; g.setAttribute(k, new THREE.BufferAttribute(out, n)); }
  g.boundingSphere = geo.boundingSphere!.clone(); g.userData.pieces = keep.map(i => all[i]); g.userData.aura = geo.userData.aura; g.userData.rune = geo.userData.rune; return g;
}

/** 配色：beam 是光本身的颜色，光晕、棱线外裹的那层、面上越近边越浓的光、罩面的薄光都从它来；gold 给铭文、光核、拼接口与刃尖 */
export interface ShellPal { beam: string; gold?: string }
const GOLD = '#ffbb50';
interface U { crest?: string; lotus?: boolean; sigil?: boolean; uRune?: { value: THREE.Texture }; /** 光色；uE=外发光多强，0 不发 */ uBeam: { value: THREE.Color }; uE: { value: number }; /** 每片：x 显现几成 y 抬臂让开几成 z 刚合上时白闪几成 w 纹路扫光余量 */ uP: { value: THREE.Vector4[] }; /** 夜色 0..1 */ uN: { value: number }; /** x 掠射提亮打几折 y 脚下地光 z 光膜几成浓(悬在身外的淡一半) w 垫底几成实(只给图标) */ uK: { value: THREE.Vector4 }; uGold: { value: THREE.Color }; uFlash: MatU['uFlash']; uTint: MatU['uTint']; uFade: MatU['uFade']; /** x=总浓淡 y=棱线亮度 w=外扩 */ uG: { value: THREE.Vector4 }; /** 各尾：xyz 根部位置 w 多硬(0 软鞭 1 整片转) / x 俯仰 y 偏摆 z 滚转(扇面内) w 大小 */ uTR: { value: THREE.Vector4[] }; uTB: { value: THREE.Vector4[] }; /** 会动的那几片绕根部再转这么多(四元数)，把髋部的扭动抵消掉 */ uHip: { value: THREE.Vector4 } }
const VERT = /* glsl */`
#ifdef SH_RUNE
varying vec3 vRune;
#endif
attribute vec3 aF; attribute vec4 aE, aS, aP, aT; attribute vec2 aG; uniform vec4 uP[ ${MAX_PIECE} ]; uniform vec4 uG, uHip, uTR[ ${MAX_TAIL} ], uTB[ ${MAX_TAIL} ]; varying vec3 vN, vNf, vV, vO; varying vec4 vG, vE, vS, vQ;
vec3 shBend( vec3 p, vec4 b, float s ){ float a = b.x * s, c = b.y * s, d = b.z * s, x = cos( d ), y = sin( d ); p.xy = vec2( x * p.x - y * p.y, y * p.x + x * p.y ); x = cos( a ); y = sin( a ); p.yz = vec2( x * p.y - y * p.z, y * p.y + x * p.z ); x = cos( c ); y = sin( c ); p.xz = vec2( x * p.x + y * p.z, x * p.z - y * p.x ); return p; }
vec3 shHip( vec3 v ){ return v + 2. * cross( uHip.xyz, cross( uHip.xyz, v ) + uHip.w * v ); }
float shSoft( float w ){ return mix( pow( aT.z, 1.25 ), 1., w ); }
`;
/** 色号：光色 uBeam 是饱和的本色，掺白得到罩面的薄光与白热的芯；金光另有一套。面板不再有深底色，看见的全是光 */
const FRAG = /* glsl */`uniform vec3 uBeam, uGold;
#define gB ( uGold * vec3( 1.25, 1.12, .9 ) )
#define gM vec3( 1.42, .95, .36 )
#define gW vec3( 1.75, 1.46, .98 )
const vec3 uAmber = vec3( 1.1, .46, .03 ), bmGold = ${BEAM_GOLD}; uniform vec4 uG, uK, uFlash, uTint; uniform float uT, uN, uE, uFade; varying vec3 vN, vNf, vV, vO; /* 金几成、流光种类、白闪几成、刃尾序号 */ varying vec4 vG, vE, vS, vQ;
#ifdef SH_RUNE
uniform sampler2D uRune;
varying vec3 vRune;
float shSweep(){
  return 1. - smoothstep( .045, .28, abs( vQ.z + 1.56 * vRune.z - 1.28 ) );
}
// G 的中灰是原亮度，往下刻断口，往上加亮棱和本色晕。
vec4 shRune(){
  vec4 t = texture2D( uRune, vRune.xy );
  vec2 span = fwidth( vRune.xy ) * 512.;
  float px = max( span.x, span.y ), aa = clamp( .045 * px, .045, .48 );
  // 保留宽笔画的像素覆盖率，细笔画随 mip 自然退掉。跨格之前撤掉图集。
  float core = smoothstep( .5 - aa, .5 + aa, t.r );
  return mix( vec4( core, t.g, t.b, t.a ), vec4( 0., .5, 0., .75 ), smoothstep( 12., 24., px ) );
}
#endif
/** 叠加几分：1=盖住后面 0=纯加亮 */
float shOver = .86;
vec3 shW(){ return mix( uBeam, vec3( 1., 1., .9 ), .58 ) * 1.6; }
/** 不算实体的光：流速大于 0 是流光(彗星样的一段，头亮尾细，沿 s 跑)，-1 是刃尖那缕光焰，-2 是紧贴轮廓的柔光，-3 -4 是身后的光团与脚下的地光。vE.x 从第一条边到第三条边走 0..1(柔光是从轮廓到虚掉的外沿) */
vec4 shFlow( float k ){
  float u0 = abs( vE.x * 2. - 1. ), f = clamp( vG.x, 0., 1. ); shOver = mix( .7, .9, f );
  if ( vG.y < -2.5 ) { float r = 1. - min( 1., dot( vE.xy, vE.xy ) ), g = step( vG.y, -3.5 ), a = mix( pow( r, 1.4 ) * mix( .04, .16, uN ), r * r * mix( .16, .28, uN ) * uK.y, g ) * k * uG.y; shOver = mix( .12, .3, g ); return vec4( mix( uBeam, vec3( 1. ), .15 ) * 1.3, a ); }
  if ( vG.y < -1.5 ) { float o = max( 0., 1. - vE.x / mix( ${DAY}, 1., uN ) ), o2 = o * o, a = ( o2 * .42 + o2 * o2 * .4 ) * ( 1. + vQ.y ) * ( 1. - max( vG.x - 1., 0. ) * .6 ) * uG.x * uG.y * smoothstep( .35, 1., k * 1.45 - vQ.z * .5 ); return vec4( mix( mix( uBeam, gB, f ), mix( vec3( 1.3 ), gM, f ), o2 * .3 ) * 1.1, min( 1., a ) ); }
  if ( vG.y < 0. ) { float c = 1. - smoothstep( .0, 1., u0 ), w = .7 + .3 * sin( uT * 5.3 + f * 7. + vO.x * 9. ); shOver = .5; return vec4( mix( gB * 1.25, gW, c * c * ( 1. - f ) * ( 1. - f ) * .6 ), c * ( 1. - f ) * w * smoothstep( .7, 1., k ) * uG.x ); }
  float sp = fract( vG.y ), q = fract( vQ.z - uT * sp - floor( vG.y ) * .1 ), hd = smoothstep( 1., .965, q ), w = hd * pow( q, 2.2 ), fa = smoothstep( .0036, .0068, fwidth( vE.x ) * vE.y ), c = 1. - smoothstep( .1, 1., u0 / max( w, .16 ) ), en = smoothstep( 0., .1, vQ.z ) * smoothstep( 1., .88, vQ.z ) * min( 1., .4 / max( fwidth( vE.x ), 1e-5 ) ); shOver = .45;
  vec3 L = mix( uBeam, gB, clamp( f + smoothstep( .35, 0., w ) * .5, 0., 1. ) ); return vec4( mix( L, vec3( 1.5, 1.6, 1.3 ), .5 * w * w * c ), c * ( .28 * ( 1. - fa ) + .85 * w ) * en * k * uG.x );
}
/** 从根到尖长出来：棱线先到，面跟上 */
float shGrow( float k ){ return smoothstep( 0., .16, k * 1.45 - vQ.z * .85 ); }
vec4 shell( bool hid ){
  float k = vQ.x; if ( k < .003 ) discard;
  // 只在常规越肩视距淡出主件贴近准星的部分。空格的轮廓也要一起让开。
  #ifdef SH_SIGHT
  float aim = smoothstep( 4.8, 5.55, vV.z ) * ( 1. - smoothstep( .016, .037, length( vV.xy ) / max( .1, vV.z ) ) );
  #endif
  // 未点亮只留一根细线，连深度和外发光都让给后景。
  if ( vG.z < 0. ) {
    if ( hid || vG.y != 0. ) discard;
    vec4 d = ( 1. - smoothstep( vec4( .001 ), vec4( .003 ) + fwidth( vE ) * 1.28, vE ) ) * step( vec4( .75 ), abs( vS ) );
    #ifdef SH_SIGHT
    d *= 1. - aim;
    #endif
    return vec4( mix( uBeam, vec3( 1. ), .64 ), .63 * max( max( d.x, d.y ), max( d.z, d.w ) ) * shGrow( k ) );
  }
   if ( vG.y != 0. ) { if ( hid ) discard; return shFlow( k ); }
  float gd = clamp( vG.x, 0., 1. ), hot = clamp( vG.x - 1., 0., 1. ); vec4 sE = max( vE, 0. ), S = abs( vS ), gS = step( vS, vec4( -.001 ) ); /* 多重采样会插到边外去，距离不能是负的 */ vec3 V = normalize( vV ), N = normalize( vN ), F = normalize( vNf ); float bk = step( dot( F, V ), 0. ); if ( bk > .5 ) { N = -N; F = -F; }
  // 到四条边各自的距离：白热的芯、裹着它的浓光、从边缘往里渐淡的一层，都取最强的一条
  vec4 px = max( fwidth( vE ), vec4( 1e-5 ) ), w4 = exp( -sE / mix( .022, .026, step( .9, uK.z ) ) ) * S; float fz = max( px.x, px.y ), lod = min( 1., .0038 / fz ), far = smoothstep( .0036, .0068, fz ), tiny = smoothstep( .0098, .0145, fz );
  // 离远了一个像素比亮线还粗：里面的折棱、分件线减淡，只留外沿一道不到一个像素的线，远看才是通透的面而不是一团白线。背向镜头的那一面也不画里面的线
  // 手机上人只有百来像素高(tiny)：只剩各件的外轮廓，线宽不低于一个半像素、边上再虚掉一个像素，不出单像素的碎点
  S *= mix( vec4( 1. ), smoothstep( .45, .85, S ), max( far, bk ) ) * mix( vec4( 1. ), step( .9, S ), tiny ) * ( 1. - .65 * bk );
  #ifdef SH_RUNE
  vec4 rune = shRune();
  float rim = smoothstep( .08, .48, rune.g ) * ( .55 + .9 * rune.g );
  S *= rim * ( 1. + .21 * smoothstep( .8, 1., S ) );
  #endif
  vec4 hw = max( vec4( .0015 ), px * mix( mix( .5, .34, far ), .5, tiny ) ) * ( .3 + .7 * S ), ge = sE + 9. * ( 1. - step( .01, S ) );
  vec4 l4 = ( 1. - smoothstep( hw, hw + px * mix( mix( 1., .85, far ), 1.1, tiny ), sE ) ) * S * mix( 1., mix( .78, .48, step( .9, uK.z ) ), tiny ), h4 = exp( -sE / max( vec4( .010 ), px * .9 ) ) * S;
  float ln = max( max( l4.x, l4.y ), max( l4.z, l4.w ) ), lg = clamp( dot( l4 * gS, vec4( 1. ) ) / max( ln, .02 ), 0., 1. ), hl = max( max( h4.x, h4.y ), max( h4.z, h4.w ) ), wd = max( max( w4.x, w4.y ), max( w4.z, w4.w ) ), e = min( min( ge.x, ge.y ), min( ge.z, ge.w ) );
  float g1 = shGrow( k ), g2 = smoothstep( 0., .22, k * 1.55 - .5 - vQ.z * .5 ), fr = exp( -abs( k * 1.45 - vQ.z * .85 - .1 ) * 16. ) * ( 1. - smoothstep( .85, 1., k ) );
  float f = pow( 1. - clamp( dot( normalize( N + F ), V ), 0., 1. ), 2.2 ) * uK.x, sh = clamp( dot( F, normalize( vec3( -.35, .8, .5 ) ) ) * .5 + .5, 0., 1. ), fl = fract( vO.y * .8 + dot( vO.xz, vec2( .22 ) ) - uT * .32 ), sw = smoothstep( 0., .06, fl ) * ( 1. - smoothstep( .06, .4, fl ) );
  float em = min( vQ.y, 1. ), gly = step( .95, vQ.y ), thin = clamp( -vQ.w, 0., 1. ), sol = max( vQ.w, 0. ), gm = max( gd, lg ); vec3 B = mix( uBeam, gB, gd );
  // 光膜分两种。悬在身外的(刃尾、兵刃，uK.z 小于 1)：中间近乎全透，后面的山、云、草直接透过来。罩在衣服上的(uK.z 为 1)：先铺一层比白衣略暗的青绿把衣服压下去，甲面才成一整块、亮线才跳得出来，不能往上加亮。切面朝向不同深浅略有差别，折棱才看得出来
  float bd = step( .9, uK.z ), a = mix( ( .06 + .1 * sh * sh + .12 * f + .08 * sw ) * uK.z, ( .27 + .2 * ( 1. - sh ) + .1 * f + .22 * sol ) * ( 1. - .88 * thin ) * ( linOut() ? 1.25 : 1. ), bd ) + em * .3 * ( 1. - bd ); vec3 c = mix( mix( B, vec3( 1., 1., .85 ), .24 ), mix( B, vec3( 1. ), .1 ) * ( .24 + .16 * sh + .08 * sw + .5 * em ), bd ); float o = mix( .4, .97, bd );
  #ifndef SH_RUNE
  // 刃轮的回纹常叠着白云。只在字口下面收一小段青色，刃根和刃尖仍透景。
  if ( vG.w > .5 && vG.w < 7.5 ) { float q = 1. - smoothstep( .065, .17, abs( vQ.z - ( vG.w < 1.5 ? .48 : .36 ) ) ); c = mix( c, B * .67, q ); a = max( a, .29 * q ); o = mix( o, 1., q ); }
  #else
  a *= rune.a / .75;
  #endif
  // 越近边缘光越浓，浓处是饱和的本色
  float bw = clamp( pow( wd, 1.4 ) * .62 + hl * .75 * lod, 0., 1. ) * mix( .7, 1. - .6 * thin, bd ); c = mix( c, B * 1.12, bw / max( bw + a * .6, .001 ) ); a = a + bw * ( 1. - a ); o = mix( o, .85, min( 1., bw * 1.5 ) );
  // 金：1 是箍与拼接口的金光，往 2 走越来越白，刃尖就是这么亮起来的
  if ( gd > 0. ) { vec3 g1c = mix( gB * ( .85 + .3 * sh ), gM, smoothstep( .06, .32, hot ) ); g1c = mix( g1c, gW, smoothstep( .16, mix( .7, .5, far ), hot ) ); c = mix( c, g1c, gd ); a = mix( a, mix( mix( .5, .16, thin ), .94, smoothstep( 0., .25, hot ) ), gd ); vec4 am = exp( -sE / .006 ) * gS; float amb = max( max( am.x, am.y ), max( am.z, am.w ) ) * smoothstep( .05, .3, hot ); c = mix( c, uAmber, amb * .75 ); a = max( a, amb * .9 * gd ); o = mix( o, .92, gd ); }
  if ( gly > .5 ) { float gi = smoothstep( .0004, max( .0032, px.x * 1.2 ), e ); vec3 q = mix( uBeam, gB, gd ); c = mix( q * 1.05, mix( shW(), mix( gM, gW, .75 ), gd ), gi * .9 );   /* 铭文是近白的金芯，外圈的金晕由发光那层来 */ a = mix( .9, 1., gi ); o = .98; }
  if ( vQ.y > .85 && gly < .5 ) c = mix( uBeam * 1.2, vec3( 1. ), .3 ); // 脚下光环：不发白
  // 白热的芯
  a *= g2; float L = clamp( ln * g1 * uG.y * ( 1. - gly ) * mix( smoothstep( .35, .9, ln ) * .55, 1., lod ) + fr * .7, 0., 1. ) * ( 1. - smoothstep( .3, .8, hot ) * .7 ); c = mix( c, mix( shW(), gW, max( lg, gd ) ), L ); a = max( a, L * .97 ); o = mix( o, 1., L );
  #ifdef SH_RUNE
  float wave = smoothstep( .74, 1., cos( 6.28318 * ( vQ.z - uT * .16 ) ) ), sweep = shSweep();
  #if defined(SH_PEARL) && !defined(SH_SIGIL)
  // 钉帽和鼓面固定亮度，拍点只在背鼓上读。
  bool stud = vRune.x > .75 && vRune.y < .25;
  if ( stud || ( vO.y < .1 && vRune.x > .5 && vRune.y > .5 ) ) { wave = 0.; sweep = 0.; }
  #endif
  float light = max( 0., rune.g * 2. - 1. ) * .5, ink = max( rune.r, rune.b );
  float strength = max( light, ink * ( .9 + .1 * wave ) ) * g1 * ( 1. - bk * .55 ) * ( 1. - gly );
  #if defined(SH_CREST) && !defined(SH_SIGIL)
  // 日光下用一层深色压住亮边，避开原衣服上已有的白纹。
  float lip = ( 1. - smoothstep( .003, .008 + fz * .58, e ) ) * smoothstep( .24, .75, ln + hl );
  vec3 lacquer = uBeam * vec3( .47, .39, .58 );
  #ifdef SH_ENAMEL
  lacquer = uBeam * vec3( .29, .21, .33 );
  a = max( a, g2 * ( .28 + .21 * smoothstep( .45, .8, rune.a ) + .12 * hl ) );
  #ifdef SH_FORT
  lacquer = vec3( .28, .036, .009 );
  a = max( a, .4 * g2 );
  #endif
  #ifdef SH_WASH
  float tide = smoothstep( .51, .87, rune.a );
  lacquer = mix( vec3( .088, .009, .275 ), vec3( .018, .97, .74 ), tide );
  a = max( a, g2 * ( .53 + .22 * tide ) );
  #endif
  #ifdef SH_PEARL
  lacquer = mix( vec3( .36, .083, .8 ), vec3( 1., .36, .66 ), smoothstep( .46, .82, rune.a ) );
  a = max( a, .48 * g2 );
  if ( stud ) lacquer = vec3( .24, .046, .51 );
  #endif
  c = mix( c, lacquer, .87 * ( 1. - gd ) );
  #else
  c = mix( c, lacquer, .65 * ( 1. - gd ) );
  #endif
  c = mix( c, mix( shW(), gW, gd ), lip );
  a = max( a, g2 * ( .16 + .31 * hl + .65 * lip ) );
  #endif
  #ifdef SH_PETALS
  float pink = smoothstep( .32, .81, vQ.z ) * ( 1. - gd );
  c = mix( c, mix( vec3( 1.16, .19, .46 ), vec3( 1.65, 1.14, 1.43 ), L ), pink );
  a = max( a, pink * .73 * g2 );
  #endif
  vec3 tint = mix( uBeam, shW(), rune.r * ( .78 + .22 * wave ) );
  vec3 amber = vec3( 1.22, .43, .01 ), mark = mix( amber, gW, .24 * wave + .09 * rune.r );
  #ifdef SH_ENAMEL
  mark = mix( amber, vec3( 1.48, .96, .28 ), .35 + .56 * rune.r );
  #ifdef SH_PEARL
  if ( stud ) mark = mix( vec3( 1.43, 1.06, .41 ), vec3( 1.24, .34, .008 ), rune.b );
  #endif
  #endif
  c = mix( c, mix( tint, mark, smoothstep( .04, .68, rune.b ) ), strength );
  a = max( a, strength ); o = mix( o, .96, strength );
  #ifdef SH_SIGIL
  if ( vG.w < 9.5 || vG.w > 11.5 ) {
    float rim = 1. - smoothstep( .002, .005 + fz * .72, e );
    float line = max( rim, rune.r ), metal = max( gd, rune.b );
    c = mix( uBeam * vec3( .21, .28, .62 ), mix( amber, vec3( .72, .29, .026 ), rune.b ), metal );
    c = mix( c, mix( shW(), gW, gd ), max( line, hot ) );
    a = g1 * mix( .20 + .12 * hl, .98, max( line, metal ) ); o = 1.;
    #if defined(SH_FORT) || defined(SH_PEARL) || defined(SH_WASH)
    float field = ( 1. - line ) * ( 1. - metal );
    vec3 dye = uBeam * vec3( .39, .18, .47 );
    #ifdef SH_WASH
    dye = mix( vec3( .02, 1., .67 ), vec3( .088, .009, .275 ), smoothstep( .37, .81, vQ.z ) );
    #endif
    #ifdef SH_PEARL
    dye = vec3( .55, .18, .88 );
    #endif
    c = mix( c, dye, field );
    a = max( a, g1 * field * .49 );
    #ifdef SH_WASH
    a = max( a, g1 * field * .69 );
    #endif
    #endif
    #ifdef SH_LOTUS
    float lip = smoothstep( .006, .028 + fz, e ), blush = smoothstep( .54, .94, vQ.z );
    c = mix( c, vec3( 1.1, .08, .38 ), blush * .88 * ( 1. - rune.r ) );
    c = mix( mix( vec3( 1.5, .34, .46 ), gW, rim ), c, lip );
    a = max( a, g1 * ( .32 + blush * .31 + ( 1. - lip ) * .35 ) );
    #endif
    #ifdef SH_CREST
    #ifndef SH_LOTUS
    float hem = 1. - smoothstep( .006, .014 + fz * .5, e );
    c = mix( c, mix( uGold * vec3( 1.38, .87, .45 ), shW(), rim ), hem );
    a = max( a, g1 * hem * .94 );
    #endif
    c = mix( c, mix( vec3( 1.16, .37, .008 ), gW, rune.r * .52 ), rune.b );
    #endif
  } else { c = shW(); a = .82 * g1; }
  #else
  // 薄刃只有一层。轮廓与孔两侧留出饱和色，逆光时也能把白芯从背景分出来。
  if ( vG.w > .5 && vG.w < 9.5 ) {
    float gold = smoothstep( .54, .69, vQ.z ), edge = 1. - smoothstep( .002, .005 + fz * .72 + .003 * sweep, e );
    float stripe = max( rune.r * .94, edge ), fill = .19 + .12 * ( 1. - smoothstep( .03, .3, vQ.z ) ) + .15 * hl;
    vec3 jade = uBeam * vec3( .15, .36, .77 );
    c = mix( jade, amber, max( gold, rune.b ) );
    c = mix( c, mix( shW(), gW, gold ), stripe * ( .83 + .17 * wave ) );
    a = mix( mix( fill * rune.a / .75, .56, gold ), .98, max( stripe, rune.b ) ) * g1;
    o = .99;
  } else if ( vG.w > 9.5 ) {
    c = vG.w < 10.5 ? shW() : mix( amber, gW, wave * .48 );
    a = g1 * ( .96 + .04 * wave ); o = 1.;
    if ( vG.w < 10.5 ) {
      // 镜像换边序，横向用第 15 格的 U。远景留足一个像素，近景只亮中心。
      float x = ( vRune.x * 512. - 398. ) * .01, d = abs( 2. * x - 1. ), aa = clamp( fwidth( x ), .04, .65 );
      a *= 1. - smoothstep( .34 - .22 * aa, .34 + aa, d );
    }
  } else if ( gd > .9 && gly < .5 && hot < .25 ) {
    c = mix( amber, gW, .13 + .48 * L ); a = max( a, .95 * g1 );
  }
  #endif
  #ifdef SH_SIGIL
  // 第十二通道是整张鼓皮，铭文退到九钉之后，避免盖住发髻。
  if ( vG.w > 11.5 && ink > .01 ) a *= .43;
  #endif
  float trace = max( max( ln, gly ), max( ink, light ) );
  float pulse = min( 1., .25 * wave * trace + sweep * max( trace, .66 * hl + light ) ) * g1;
  c = mix( c, vec3( 1.6, 1.8, 1.36 ), pulse ); if ( vG.w < 9.5 ) a = max( a, pulse );
  #endif
  #if defined(SH_CREST) && defined(SH_SIGIL) && !defined(SH_BACKDROP)
  a *= smoothstep( .137, .23, length( vec2( vO.x, max( 0., vO.y - 1.55 ) ) ) );
  #endif
  // 被挡住的棱淡淡透出来；脚下光环(自发光 .85~.95)要透过草叶，画得重些
  if ( hid ) { float au = step( .85, vQ.y ) * ( 1. - gly ); a = max( smoothstep( .45, .9, ln ) * .22, au * .42 ) * g1 * uG.y; c = mix( B, vec3( 1. ), .3 ); o = .4; }
  // 刚扣上：边线与棱闪一下白，面上只浮起薄薄一层，甲面始终通透
  if ( ! hid && vG.z > 0. ) { float w = vG.z * vG.z, l = clamp( max( ln * 1.3, hl * .42 ), 0., 1. ) * w; c = mix( c, mix( uBeam, vec3( 1. ), .85 ) * 1.35, l ); a = max( a, l ); a += .035 * w * g2 * ( 1. - a ); o = mix( o, .95, l ); }
  #ifdef SH_SIGHT
  a *= 1. - aim;
  #endif
  shOver = o * mix( 1., .9, uN ); a = min( a * min( uG.x, 1. ), 1. ); c *= .8 + .2 * uG.y; if ( linOut() ) a = mix( pow( max( a, 0. ), 1.6 ), a, smoothstep( .3, .85, o ) );
  if ( uK.w > 0. && ! hid ) { c = mix( mix( B, vec3( 1. ), .1 ) * ( .12 + .26 * sh ), c, a ); a = mix( a, 1., uK.w ); shOver = 1.; } return vec4( c, a );   // 图标：垫一层底，小图贴在浅色卡片上才认得出形状
}
/** 光料：只管往外发多少光，a 里另记金光占多少(金的光晕收得窄，见 glow.ts)。棱线与近边处最亮，面上薄薄一层；一格画布一个像素一厘米半，线要够宽才不闪 */
vec4 beam(){
  float k = vQ.x; if ( k < .003 || vG.z < 0. || vG.y < -1.5 ) discard; float f = clamp( vG.x, 0., 1. ), hot = clamp( vG.x - 1., 0., 1. );
  if ( vG.y != 0. ) { vec4 q = shFlow( k ); float a = min( 1., q.a ) * ( vG.y > 0. ? .5 : .8 ); return vec4( mix( uBeam, bmGold, f ) * a, f * a ); }
  vec4 sE = max( vE, 0. ), S = abs( vS ), gS = step( vS, vec4( -.001 ) ), l4 = exp( -sE / .016 ) * S * S, w4 = exp( -sE / .05 ) * S; float ln = max( max( l4.x, l4.y ), max( l4.z, l4.w ) ), wd = max( max( w4.x, w4.y ), max( w4.z, w4.w ) ), lg = clamp( dot( l4 * gS, vec4( 1. ) ) / max( ln, .02 ), 0., 1. ), gly = step( .95, vQ.y );
  float g = max( f, lg * .7 * ( 1. - gly ) ), I = mix( .26, .12, f ) + .34 * wd + .62 * ln + .9 * gly + .75 * hot + .5 * min( vQ.y, .8 );
  #ifdef SH_RUNE
  vec4 rune = shRune();
  float glow = rune.g * 2. - 1., gold = rune.b * ( 1. - gly );
  I = I * ( 1. + min( glow, 0. ) * .66 ) + max( glow, 0. ) * .45 + .52 * rune.r + .56 * gold;
  g = max( g, gold );
  if ( vG.w > 9.5 && vG.w < 10.5 ) I *= .38;
  if ( vG.w > .5 && vG.w < 9.5 ) { I *= .54;
    #ifndef SH_SIGIL
    g = max( gold, smoothstep( .52, .69, vQ.z ) );
    #else
    g = f;
    #endif
   }
  I += .8 * shSweep() * max( max( rune.r, gold ), max( gly, ln ) );
  #endif
  vec3 light = uBeam;
  #if defined(SH_BACKDROP) || defined(SH_ROCK)
  I *= .42;
  #elif defined(SH_CREST)
  I *= .58;
  #endif
  #if defined(SH_PETALS) || (defined(SH_CREST) && defined(SH_LOTUS))
  light = mix( light, vec3( 1., .15, .43 ), smoothstep( .42, .9, vQ.z ) );
  #endif
  #ifdef SH_WASH
  #ifdef SH_SIGIL
  light = mix( vec3( .02, 1., .68 ), light, smoothstep( .37, .81, vQ.z ) );
  #else
  light = mix( light, vec3( .02, 1., .68 ), smoothstep( .51, .87, rune.a ) );
  #endif
  #endif
  return vec4( mix( light, bmGold, g ), g ) * min( 1.1, I + vG.z * .3 * ln ) * shGrow( k );
}
`;
const mat = (u: U, pass: 'halo' | 'hid' | 'depth' | 'front' | 'beam') => {
  const m = new THREE.MeshBasicMaterial({ transparent: true, side: pass === 'halo' ? THREE.FrontSide : THREE.DoubleSide, forceSinglePass: true, depthWrite: pass === 'depth', colorWrite: pass !== 'depth' }); m.premultipliedAlpha = true; if (pass === 'beam') beamMat(m);
  const enamel = u.crest === 'pebblehog' || u.crest === 'verdantstag' || u.crest === 'pearlclam' || u.crest === 'inkoct';
  const backdrop = u.sigil && enamel;
  const sight = (backdrop || u.sigil && u.crest === 'mossbun') && pass === 'front';
  const define = (backdrop ? '#define SH_BACKDROP\n' : '') + (u.uRune && (pass === 'front' || pass === 'beam') ? '#define SH_RUNE\n'
    + (u.sigil ? '#define SH_SIGIL\n' : '') + (u.crest ? '#define SH_CREST\n' : '')
    + (u.lotus ? '#define SH_LOTUS\n' : u.crest === 'mossbun' ? '#define SH_PETALS\n' : '')
    + (enamel && !u.sigil ? '#define SH_ENAMEL\n' : '')
    + (u.crest === 'verdantstag' ? '#define SH_FORT\n' : u.crest === 'pebblehog' ? '#define SH_ROCK\n' : '')
    + (u.crest === 'inkoct' ? '#define SH_WASH\n' : u.crest === 'pearlclam' ? '#define SH_PEARL\n' : '')
    + (sight ? '#define SH_SIGHT\n' : '') : '');
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u, { uT: T });
    s.vertexShader = define + VERT + s.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
vec3 shFn = aF; if ( aT.x > .5 ) { int j = int( aT.x - .5 ); float q = shSoft( uTR[ j ].w ); objectNormal = shHip( shBend( objectNormal, uTB[ j ], q ) ); shFn = shHip( shBend( shFn, uTB[ j ], q ) ); }`).replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
#ifdef SH_RUNE
vRune = vec3( uv, uP[ int( aP.w + .5 ) ].w );
#endif
int shI = int( aP.w + .5 ); float shK = uP[ shI ].x; vec3 shF = vec3( skinMatrix * vec4( shFn, 0. ) ).xyz;
if ( aT.x > .5 ) { int j = int( aT.x - .5 ); vec3 R = uTR[ j ].xyz; transformed = R + shHip( shBend( transformed - R, uTB[ j ], shSoft( uTR[ j ].w ) ) ) * mix( 1., uTB[ j ].w, mix( aT.z, 1., uTR[ j ].w ) ); }
transformed += aP.xyz * ( ( 1. - shK ) * ( 1. - shK ) + uG.w * 6. + uP[ shI ].y )${pass === 'halo' ? ' + normal * .07' : pass === 'beam' ? '; if ( aG.y == 0. ) transformed += normalize( objectNormal + 1e-4 ) * .004' : ''}; // 光料略鼓一点，侧着看的薄刃在小画布里也不断线； 外扩是整片往外飘，不沿法线撑：撑开会把棱撕成两道，纹样也陷进去
 vO = transformed;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
if ( aG.y < -2.5 ) { vec3 v = normalize( mvPosition.xyz ); if ( aG.y > -3.5 ) { mvPosition.xyz += v * aE.w; mvPosition.xy += aE.xy * aE.z * ( .5 + .5 * shK ); gl_Position = projectionMatrix * mvPosition; } else { vec4 q = projectionMatrix * vec4( mvPosition.xyz - v * .10, 1. ); gl_Position.z = q.z / q.w * gl_Position.w; } } // 光团朝着镜头、退到人后面；地光往镜头这边提一点，草叶挡不住
#ifdef SH_BACKDROP
// 后景法相借用衣帽和肩甲的深度遮挡，侧转时保留实际挂点的视差。
// 第十二格是鼓皮，侧前看也要让九枚计数钉压在鼓皮之前。
vec4 behind = projectionMatrix * vec4( mvPosition.xyz - vec3( 0., 0., aT.x > 11.5 ? .72 : .47 ), 1. );
gl_Position.z = behind.z / behind.w * gl_Position.w;
#endif
vN = transformedNormal; vNf = normalMatrix * shF; vV = -mvPosition.xyz; vE = aE; vS = aS; vG = vec4( aG, uP[ shI ].z, floor( aT.x ) ); vQ = vec4( shK, aT.y < .85 ? min( .84, aT.y + fract( aT.x ) * 1.9 * smoothstep( .4, 1., aT.z ) ) : aT.y, aT.z, aT.w );`);
    // 远处、没排上小画布的：法线外扩一圈，离轮廓越远越淡
    const halo = 'if ( vQ.x < .003 || vQ.y > .95 || vG.y != 0. ) discard; float hD = max( dot( normalize( vN ), normalize( vV ) ), 0. ); vec4 shC = vec4( mix( uBeam, gB, clamp( vG.x, 0., 1. ) ) * 1.05, smoothstep( 0., .75, hD ) * ( 1. - .85 * smoothstep( .6, 1., hD ) ) * .6 * min( 1., uG.x * uG.y ) * smoothstep( .3, 1., vQ.x ) ); shOver = mix( .85, .45, uN );';
    // 镜头贴近时点状镂空(与身体同一套)；隐身、分身照不透明度淡；受击闪白、冰冻染色也落到光上
    s.fragmentShader = define + HDR_GLSL + FRAG + s.fragmentShader.replace('#include <opaque_fragment>', `${pass === 'halo' ? halo : `${pass === 'depth' ? 'if ( vG.z < 0. || vG.y != 0. ) discard; ' : ''}vec4 shC = ${pass === 'beam' ? 'beam()' : `shell( ${pass === 'hid'} )`};`} ${pass === 'beam' ? 'shC *= mix( uE, min( uE, 1.1 ), clamp( shC.a / max( .001, max( shC.r, shC.g ) ), 0., 1. ) ) * uFade * diffuseColor.a * ( 1. - .55 * uFlash.a ) * ( 1. + min( vG.x, 0. ) );' : `${pass === 'depth' ? 'if ( uFade < .6 ) discard;' : 'shC.a *= uFade;'} shC.a *= 1. + min( vG.x, 0. ); if ( ${pass === 'depth' ? 'shC.a < .02' : 'shC.a < .004'} ) discard; shC.a *= diffuseColor.a;`}
if ( ! ( shC.r + shC.g + shC.b + shC.a + shOver < 1e4 ) ) discard; /* 尖角上法线为零会算出坏值，多重采样时留下黑点 */ shC.rgb = mix( shC.rgb, dot( shC.rgb, vec3( .3, .59, .11 ) ) * 1.4 * uTint.rgb, uTint.a ); shC.rgb = mix( shC.rgb, uFlash.rgb * ${pass === 'beam' ? 'shC.rgb' : '1.2'}, uFlash.a ); outgoingLight = shC.rgb; diffuseColor.a = shC.a;\n#include <opaque_fragment>`); if (pass !== 'beam') s.fragmentShader = s.fragmentShader.replace('#include <premultiplied_alpha_fragment>', '#include <premultiplied_alpha_fragment>\ngl_FragColor.a *= shOver;');
  };
  m.customProgramCacheKey = () => 'shell-' + pass + define; return m;
};

/** 随身动作：速度(人物局部，米/秒)、转身角速度、腾空、放招冲击 */
export interface ShellMove { ult?: { style: string; t: number; n?: number }; vx: number; vy: number; vz: number; turn: number; air: number; hit: number }
/** 尾的动作：每帧把各尾的 x 俯仰 y 偏摆 z 滚转 w 大小 写进 out；on=这一组显现了几成。挂在几何的 userData.motion 上，返回一份带状态的。髋部的扭动已经另外抵消，不用管 */
export type TailMotion = (dt: number, m: ShellMove, out: THREE.Vector4[], on: number, seg: number) => void;
const Q0 = new THREE.Quaternion(), Q1 = new THREE.Quaternion(), ease = (x: number) => { x = Math.min(1, Math.max(0, x)); return 1 - (1 - x) ** 3; };
const staged: number[] = [];
/** 每片甲站姿时的平均高低(米)，算一次记在几何上 */
const pieceY = (g: THREE.BufferGeometry): number[] => g.userData.ys ??= (() => { const P = g.attributes.position.array, A = g.attributes.aP.array, n = (g.userData.pieces as unknown[]).length, y = new Array(n).fill(0), c = new Array(n).fill(0); for (let i = 0; i < A.length / 4; i++) { const k = A[i * 4 + 3]; y[k] += P[i * 3 + 1]; c[k]++; } return y.map((v, i) => v / Math.max(1, c[i])); })();
export class ShellInst {
  /** 受击闪白、染色、镜头贴近淡出：与身体同一个接口 */ readonly mu: MatU = { uGlow: { value: 1 }, uFlash: { value: new THREE.Vector4(1, 1, 1, 0) }, uTint: { value: new THREE.Vector4(1, 1, 1, 0) }, uDis: { value: 0 }, uEdge: { value: new THREE.Color() }, uFade: { value: 1 }, uFace: { value: null }, uFrame: { value: new THREE.Vector2() }, uRim: { value: 0 }, uHide: { value: 0 } };
  /** 没排上小画布(远、人多、别的渲染器)：用便宜的几何外晕 */ cheap = true; private beam?: THREE.Mesh; /** 自带紧贴轮廓那圈柔光的(刃轮、兵刃)，不必再画几何外晕 */ private aura = false;
  root = new THREE.Group(); u: U; meshes: THREE.SkinnedMesh[] = []; private sk: THREE.Skeleton; private want = new Map<string, number>(); private now = new Map<string, number>(); private ps: { id: string; at: number; set: string; tail: number; root: P3; lift: number; far: number }[]; /** 左右上臂与它们不带自转的替身 */ private arms: THREE.Bone[] = []; private pads: THREE.Bone[] = []; private air = 0; private sp = [0, 1, 2, 3].map(() => ({ a: 0, b: 0, va: 0, vb: 0 })); private motion?: TailMotion; private time: [number, number];
  /** 尾巴静止时的俯仰/偏摆/大小修正 */ pose: P3[] = [[0, 0, 1], [0, 0, 1], [0, 0, 1], [0, 0, 1]];
  constructor(geo: THREE.BufferGeometry, on: Skel | THREE.Bone, pal: ShellPal, order = 2, /** 穿在人身上：另备一份光料 */ worn = false) {
    this.ps = geo.userData.pieces;
    if (on instanceof THREE.Bone) this.sk = new THREE.Skeleton([on], [new THREE.Matrix4()]);
    else { const D = new Skel('f').defs, inv = D.map(b => b.m.clone().invert()); this.arms = ['armL', 'armR'].map(n => on.b(n)); this.pads = this.arms.map((a, i) => { const p = new THREE.Bone(); p.name = PADS[i]; p.position.copy(a.position); a.parent!.add(p); inv.push(inv[on.bones.indexOf(a)].clone()); return p; }); this.sk = new THREE.Skeleton([...on.bones, ...this.pads], inv); }
    if (this.ps.length > MAX_PIECE) throw new Error('甲片太多 ' + this.ps.length);
    const R = Array.from({ length: MAX_TAIL }, (_, i) => new THREE.Vector4(...(this.ps.find(p => p.tail === i + 1)?.root ?? [0, 0, 0]) as P3, geo.userData.stiff ?? 0)); this.aura = !!geo.userData.aura; this.motion = geo.userData.motion?.(); this.time = geo.userData.time ?? [.62, .42];
    this.u = { uP: { value: Array.from({ length: MAX_PIECE }, () => new THREE.Vector4(0, 0, 0, 0)) }, uN: env.night, uK: { value: new THREE.Vector4(geo.userData.rim ?? 1, 1, geo.userData.film ?? 1, 0) }, uBeam: { value: beamColor(geo.userData.crest ? pal.beam : geo.userData.color ?? pal.beam) }, uE: { value: 0 }, uGold: { value: new THREE.Color(pal.gold ?? GOLD) }, uFlash: this.mu.uFlash, uTint: this.mu.uTint, uFade: this.mu.uFade, uG: { value: new THREE.Vector4(1, 1, 1, 0) }, uTR: { value: R }, uTB: { value: R.map(() => new THREE.Vector4(0, 0, 0, 1)) }, uHip: { value: new THREE.Vector4(0, 0, 0, 1) } };
    if (geo.userData.rune) { this.u.uRune = runeUniform(geo.userData.rune); this.u.sigil = !!geo.userData.rune.paint; this.u.lotus = geo.userData.style === 'bloom'; this.u.crest = geo.userData.crest; }
    (['halo', 'hid', 'depth', 'front'] as const).forEach((p, i) => { const m = new THREE.SkinnedMesh(geo, mat(this.u, p)); m.bind(this.sk, new THREE.Matrix4()); m.renderOrder = order + i * .01; m.frustumCulled = false; m.name = 'shell-' + p; this.meshes.push(m); this.root.add(m); }); if (worn) { this.beam = beamMesh(this.meshes[3], mat(this.u, 'beam')); this.beam.visible = false; this.root.add(this.beam); }
    this.passes(2); this.root.visible = false;
  }
  /** 某一组显现(1)或散去(0)；snap=不演过程 */
  show(set: string, on: number, snap = false) { this.want.set(set, on); if (snap) this.now.set(set, on); }
  /** 直接给出整件显现到几成(人物身上由 human.ts 按招式控制) */
  set(k: number) { for (const p of this.ps) if (p.set !== 'grand') { this.want.set(p.set, k); this.now.set(p.set, k); } }
  /** 变身那套动作里由外面按时刻控制每片：f 收到这片的编号、组、站姿时的高低 y(米)、是从中间数第几片尾 r(不是尾为 -1)，返回显现几成；尾大于 1 是张过了头。null=交还平常的整组显隐(此时都已到位) */
  stage(f: ((p: { id: string; set: string; y: number; r: number }) => number) | null) { if (!f === !this.st) { this.st = f; return; } this.st = f; if (f) this.ys = pieceY(this.meshes[0].geometry); else for (const p of this.ps) { this.want.set(p.set, 1); this.now.set(p.set, 1); } }
  /** 整件一起白闪几成：兵器出招、凝成那一下，由外面给 */ pop = 0; private fl: number[] = []; private was: number[] = [];
  private st: ((p: { id: string; set: string; y: number; r: number }) => number) | null = null; private ys: number[] = [];
  /** 画几遍：0=只有表面(手机) 1=加上被挡住的棱 2=再加外晕(变身) */
  passes(n: number) {
    const halo = n > 1 && !this.aura;
    // 有灵纹的甲片在画布满员时把暗线那一遍让给几何外晕，每件仍最多画三遍。
    this.meshes[0].visible = halo; this.meshes[1].visible = n > 0 && !(halo && this.u.uRune && !this.u.sigil);
  }
  /** 常驻期间再放幻技没有显隐边沿，单独起一遍扫光。 */
  sweep() { if (this.u.uRune && this.root.visible) for (const v of this.u.uP.value) if (v.x > .82 && v.w < .9) v.w = 1; }
  /** 戴着帽子时，头侧的耳鳍沿自己的朝向往外让多少米 */ cap = 0;
  /** 某一组此刻显现了多少 */
  level(set: string) { return this.now.get(set) ?? 0; }
  update(dt: number, m: ShellMove = { vx: 0, vy: 0, vz: 0, turn: 0, air: 0, hit: 0 }) {
    let any = 0; for (const [s, w] of this.want) { let n = this.now.get(s) ?? 0; n = w > n ? Math.min(w, n + dt / this.time[0]) : Math.max(w, n - dt / this.time[1]); this.now.set(s, n); any = Math.max(any, n); }
    const raise = this.arms.map((a, i) => { const q = a.quaternion, p = this.pads[i], l = Math.hypot(q.y, q.w) || 1; p.position.copy(a.position); const an = Math.acos(Math.min(1, Math.max(-1, 1 - 2 * (q.x * q.x + q.z * q.z)))); p.quaternion.copy(q).multiply(Q1.set(0, -q.y / l, 0, q.w / l)).slerp(Q0, .55 * (1 - THREE.MathUtils.smoothstep(an, .4, 1.3))); return THREE.MathUtils.smoothstep(an, .32, .95); }); // 手臂只张开一点时肩甲少跟一半，尖才垂得下来
    if (this.st) any = 1; this.root.visible = any > .001;
    this.ps.forEach((p, i) => {
      const v = this.u.uP.value[i], n = this.now.get(p.set) ?? 0;
      let k = ease((n - p.at * .45) / .55), y = p.id.startsWith('fin') ? this.cap / p.far : p.lift ? p.lift * raise[p.id.endsWith('R') ? 1 : 0] : 0;
      if (this.st) {
        staged[i] = this.st({ id: p.id, set: p.set, y: this.ys[i], r: p.tail > 0 && p.tail < 10 ? p.tail >> 1 : -1 });
        k = Math.min(1, staged[i]);
        if (!p.tail) { y += (1 - k) * .5 / Math.max(.05, p.far); k = Math.min(1, k * 2.4); }
      }
      // 取显现进度的上升沿，刃尾弹过头再落稳只闪白，不重放扫光。
      const start = this.beam && this.u.uRune && this.was[i] !== undefined && v.x <= .82 && k > .82;
      v.set(k, y, 0, start ? 1 : Math.max(0, v.w - dt / .42));
    });
    // 每片合到位的那一刻白闪一下，零点二秒落稳；只在人身上(图标、单独陈列不闪)，一开始就在位的也不闪
    if (this.beam) this.ps.forEach((_, i) => { const v = this.u.uP.value[i], k = this.st ? staged[i] > 1.045 ? .5 : Math.min(1, staged[i]) : v.x, w = this.was[i] ?? k; this.was[i] = k; this.fl[i] = k > .82 && w <= .82 ? 1 : Math.max(0, (this.fl[i] ?? 0) - dt / .16); v.z = Math.max(this.pop, this.fl[i]); });
    this.air += ((m.air ? 0 : 1) - this.air) * Math.min(1, dt * 9); this.u.uK.value.y = this.air;
    if (this.motion) { if (any <= .001) return; this.motion(dt, m, this.u.uTB.value, any, this.seg); this.charge(dt, m); if (this.st) this.ps.forEach((p, i) => { const t = p.tail - 1, r = p.tail >> 1; if (t < 0 || t > 8) return; const b = this.u.uTB.value[t], e = staged[i]; b.z += (t === 0 ? 0 : t % 2 ? 1 : -1) * (1 - e) * r * .29; b.w *= .35 + .65 * e; });
      // 髋部走跑时左右扭，每帧照原样反转回去(不过弹簧，跟得上步频)；翻滚、俯冲这种大动作就跟着身体走
      const a = 2 * Math.acos(Math.min(1, Math.abs(this.sk.bones[1]?.quaternion.w ?? 1))), k = .95 * (1 - THREE.MathUtils.smoothstep(a, .55, 1)), q = this.sk.bones[1] ? Q1.copy(Q0).slerp(this.sk.bones[1].quaternion, k) : Q0; this.u.uHip.value.set(-q.x, -q.y, -q.z, q.w); return; }
    const t = T.value; this.sp.forEach((s, i) => { // 尾巴：弹簧跟随，跑起来往后拖，转身往外甩
      const side = i % 2 ? 1 : -1, ta = this.pose[i][0] - Math.max(-.2, Math.min(.75, m.vz * .085)) + Math.max(-.5, Math.min(.5, m.vy * .06)) + Math.sin(t * 1.5 + i * 1.7) * .07 - m.hit * .35, tb = this.pose[i][1] - m.turn * .16 - m.vx * .05 + Math.sin(t * 1.15 + i * 2.3) * .09 + side * m.hit * .3; const h = Math.min(dt, .034);
      s.va += ((ta - s.a) * 46 - s.va * 9) * h; s.vb += ((tb - s.b) * 40 - s.vb * 7.5) * h; s.a += s.va * h; s.b += s.vb * h; this.u.uTB.value[i].set(s.a, s.b, 0, this.pose[i][2]);
    });
  }
  private seg = 9; private pulse = 0;
  gauge(seg: number) {
    if (seg === this.seg) return;
    if (seg > this.seg) this.ps.forEach((p, i) => {
      if (p.tail > this.seg && p.tail <= seg) { this.fl[i] = 1; this.u.uP.value[i].w = 1; }
    });
    this.pulse = seg === 9 ? .38 : 0; this.seg = seg;
  }
  pins = 0;
  private charge(dt: number, m: ShellMove) {
    this.pulse = Math.max(0, this.pulse - dt);
    const pulse = Math.sin(Math.PI * this.pulse / .38);
    const t = m.ult?.t ?? 1, spin = m.ult?.style === 'mark', recall = m.ult?.style === 'recall';
    const cast = t < .62, lost = recall && cast ? Math.max(this.pins, m.ult?.n ?? 0) : this.pins;
    this.ps.forEach((p, i) => {
      if (!p.tail) return;
      const v = this.u.uP.value[i], b = this.u.uTB.value[p.tail - 1];
      if (p.id.startsWith('seat')) {
        const slot = Number(p.id.slice(4));
        if (slot <= 9 - lost) v.x = 0;
        if (slot > this.seg) v.z = -1;
        return;
      }
      if (p.tail <= 9 && p.tail > 9 - lost || cast && !spin && !recall && t > .075) v.x = 0;
      if (p.tail > this.seg && p.tail <= 9 && !(cast && spin)) v.z = -1;
      else if (p.tail > 9 && this.seg < 9 && !cast && p.tail !== 12) v.x = 0;
      else v.z = Math.max(v.z, pulse);
      b.w *= 1 + .095 * pulse;
      if (spin) b.z += 4 * Math.PI * THREE.MathUtils.smoothstep(t, 0, .56);
    });
  }
  /** 往外发多强的光：0 不发 */
  shine(e: number) { this.u.uE.value = e; if (this.beam) this.beam.visible = e > 0; }
  each(f: (u: MatU) => void) { f(this.mu); }
  dispose() { this.root.removeFromParent(); for (const p of this.pads) p.removeFromParent(); for (const m of this.meshes) (m.material as THREE.Material).dispose(); (this.beam?.material as THREE.Material | undefined)?.dispose(); this.sk.dispose(); }
}
