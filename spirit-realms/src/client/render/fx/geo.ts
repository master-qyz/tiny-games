/** 特效造型几何构建器：顶点属性 aC=(固定色 rgb, 色位)，色位 0 主 1 亮 2 暗 3 白炽 4 固定色 5 固定色自发光；aW=振翅权重。合并为非索引平面着色几何。 */
import * as THREE from 'three';
type V3 = [number, number, number];
export type Tint = 0 | 1 | 2 | 3 | string;
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), col = new THREE.Color();
export class Geo {
  private P: number[] = []; private N: number[] = []; private C: number[] = []; private W: number[] = [];
  /** 加入一个基础几何；smooth 保留平滑法线 */
  add(g: THREE.BufferGeometry, t: Tint, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], s: V3 | number = 1, o: { smooth?: boolean; flap?: number; glow?: boolean } = {}): this {
    const S: V3 = typeof s === 'number' ? [s, s, s] : s; m4.compose(a.set(...p), q.setFromEuler(e.set(...r)), b.set(...S)); const h = g.index ? g.toNonIndexed() : g; if (h !== g) g.dispose(); h.applyMatrix4(m4); const P = h.getAttribute('position'), nm = h.getAttribute('normal'), flip = S[0] * S[1] * S[2] < 0; let w = 4, cr = 1, cg = 1, cb = 1; if (typeof t === 'string') { col.set(t); cr = col.r; cg = col.g; cb = col.b; w = o.glow ? 5 : 4; } else w = t;
    for (let i = 0; i < P.count; i += 3) {
      a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, flip ? i + 2 : i + 1); c.fromBufferAttribute(P, flip ? i + 1 : i + 2); n.copy(b).sub(a); const cc = c.clone().sub(a); n.cross(cc); if (n.lengthSq() < 1e-14) continue; n.normalize();
      for (const [v, k] of [[a, i], [b, flip ? i + 2 : i + 1], [c, flip ? i + 1 : i + 2]] as [THREE.Vector3, number][]) { this.P.push(v.x, v.y, v.z); if (o.smooth && nm) this.N.push(nm.getX(k), nm.getY(k), nm.getZ(k)); else this.N.push(n.x, n.y, n.z); this.C.push(cr, cg, cb, w); this.W.push((o.flap ?? 0) * Math.abs(v.x)); }
    }
    h.dispose(); return this;
  }
  /** 棱脊薄片：轮廓点(x,z) 向中心隆起 ±d，形成刀刃/叶片/宝石切面 */
  lens(pts: number[], d: number, t: Tint, t2: Tint = t, p?: V3, r?: V3, s?: V3 | number, o?: { flap?: number; glow?: boolean }, ctr?: [number, number]): this {
    let cx = 0, cz = 0; const k = pts.length / 2; for (let i = 0; i < k; i++) { cx += pts[i * 2]; cz += pts[i * 2 + 1]; } cx /= k; cz /= k; if (ctr) [cx, cz] = ctr; const f = (sg: number) => { const v: number[] = []; for (let i = 0; i < k; i++) { const j = (i + 1) % k; v.push(cx, sg * d, cz, pts[i * 2], 0, pts[i * 2 + 1], pts[j * 2], 0, pts[j * 2 + 1]); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); return g; };
    return this.add(f(1), t, p, r, s, o).add(f(-1), t2, p, r, s, o);
  }
  /** 弧形刃：半径 R，角度 a0..a1（0=+z），宽 w，两端收尖 */
  arc(R: number, a0: number, a1: number, w: number, d: number, t: Tint, edge: Tint = 1, seg = 12, p?: V3, r?: V3, s?: V3 | number): this {
    const mk = (part: 0 | 1) => { const v: number[] = []; for (let i = 0; i < seg; i++) { const f = (u: number) => { const an = a0 + (a1 - a0) * u, ww = w * Math.pow(Math.sin(Math.PI * Math.min(0.999, Math.max(0.001, u))), 0.7), ro = R, rm = R - ww * 0.35, ri = R - ww; return { o: [Math.sin(an) * ro, 0, Math.cos(an) * ro], m: [Math.sin(an) * rm, d * ww / w, Math.cos(an) * rm], l: [Math.sin(an) * rm, -d * ww / w, Math.cos(an) * rm], n: [Math.sin(an) * ri, 0, Math.cos(an) * ri] }; }; const A = f(i / seg), B = f((i + 1) / seg), quad = (x: number[], y: number[], z: number[], u: number[]) => v.push(...x, ...y, ...z, ...x, ...z, ...u); if (part) { quad(A.o, B.o, B.m, A.m); quad(A.o, A.l, B.l, B.o); } else { quad(A.m, B.m, B.n, A.n); quad(A.l, A.n, B.n, B.l); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); return g; };
    return this.add(mk(0), t, p, r, s).add(mk(1), edge, p, r, s);
  }
  /** 渐细弯管：沿点列扫掠 */
  tube(pts: V3[], r0: number, r1: number, t: Tint, sides = 6, seg = 10, p?: V3, r?: V3, s?: V3 | number): this {
    const cv = new THREE.CatmullRomCurve3(pts.map(v => new THREE.Vector3(...v))), g = new THREE.TubeGeometry(cv, seg, 1, sides, false), P = g.getAttribute('position'), v = new THREE.Vector3(); for (let i = 0; i <= seg; i++) { const o = cv.getPointAt(i / seg), k = r0 + (r1 - r0) * i / seg; for (let j = 0; j <= sides; j++) { const id = i * (sides + 1) + j; v.fromBufferAttribute(P, id).sub(o).multiplyScalar(k).add(o); P.setXYZ(id, v.x, v.y, v.z); } } g.computeVertexNormals(); return this.add(g, t, p, r, s, { smooth: true });
  }
  /** 噪声变形球（岩石、雪团） */
  blob(R: number, det: number, rough: number, seed: number, t: Tint, p?: V3, s?: V3 | number, smooth = false): this { const g = new THREE.IcosahedronGeometry(R, det), P = g.getAttribute('position'), v = new THREE.Vector3(); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const h = Math.sin(v.x * 7.3 / R + seed) * Math.sin(v.y * 5.1 / R + seed * 2.1) * Math.sin(v.z * 6.7 / R + seed * 0.7); v.multiplyScalar(1 + h * rough); P.setXYZ(i, v.x, v.y, v.z); } if (smooth) g.computeVertexNormals(); return this.add(g, t, p, [0, 0, 0], s, { smooth }); }
  build(): THREE.BufferGeometry { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(this.C, 4)); g.setAttribute('aW', new THREE.Float32BufferAttribute(this.W, 1)); return g; }
}
export const sph = (r: number, w = 10, h = 7) => new THREE.SphereGeometry(r, w, h), ico = (r: number, d = 0) => new THREE.IcosahedronGeometry(r, d), cyl = (a: number, b: number, h: number, s = 8, open = false) => new THREE.CylinderGeometry(a, b, h, s, 1, open), cone = (r: number, h: number, s = 6) => new THREE.ConeGeometry(r, h, s), box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z), tor = (R: number, r: number, s = 6, t = 24, arc = Math.PI * 2) => new THREE.TorusGeometry(R, r, s, t, arc), oct = (r: number) => new THREE.OctahedronGeometry(r, 0), dod = (r: number) => new THREE.DodecahedronGeometry(r, 0);
