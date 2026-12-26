// 海面网格：以相机为心的扇形极坐标网格，只铺视锥看得到的方位。半径指数增长，屏幕上三角形大小近似均匀，天然无接缝。
// 方位角与对数半径都按步长取整，镜头转动时顶点不滑动；位移按顶点间距选 mip，走动时也不抖。
import * as THREE from 'three';
import { TAU, clamp } from '../../core/math';

const WIDTHS = [TAU, TAU * 0.62, TAU * 0.42, TAU * 0.31, TAU * 0.235, TAU * 0.18];
export class SeaGrid {
  readonly geo = new THREE.BufferGeometry(); readonly u = { uGA: { value: new THREE.Vector4() }, uGB: { value: new THREE.Vector4() } };
  private lvl = 0; private v = new THREE.Vector3(); private f = new THREE.Vector3(); readonly n1: number;
  constructor(readonly nr: number, readonly na: number) {
    const p = new Float32Array((nr + 1) * (na + 1) * 3), idx = new Uint32Array(nr * na * 6); let q = 0;
    for (let i = 0; i <= nr; i++) for (let j = 0; j <= na; j++) { p[q++] = i; p[q++] = j; p[q++] = 0; }
    q = 0; const w = na + 1; for (let i = 0; i < nr; i++) for (let j = 0; j < na; j++) { const a = i * w + j, b = a + w; if (i === 0) { idx[q++] = a; idx[q++] = b + 1; idx[q++] = b; continue; } idx[q++] = a; idx[q++] = a + 1; idx[q++] = b; idx[q++] = a + 1; idx[q++] = b + 1; idx[q++] = b; }
    this.geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); this.geo.setIndex(new THREE.BufferAttribute(idx.slice(0, q), 1)); this.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9); this.n1 = Math.round(nr * 0.9);
  }
  /** surf 为相机处海面高度，amp 为浪的大致振幅；ox oz 把网格心挪到「位移后正好落在相机脚下」的那一点，否则大浪的水平位移会把整把扇子推离镜头，贴水时露出没有水面的窟窿 */
  update(cam: THREE.PerspectiveCamera, surf: number, amp: number, ox = 0, oz = 0) {
    const v = this.v, c = cam.matrixWorld, f = this.f.set(0, 0, -1).transformDirection(c), az = Math.atan2(f.z, f.x); let need = 0, dep = 0, full = false;
    for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { v.set(x, y, 0.5).applyMatrix4(cam.projectionMatrixInverse).transformDirection(c); const h = Math.hypot(v.x, v.z); if (h < 0.42) full = true; let d = Math.atan2(v.z, v.x) - az; d = Math.abs(((d + Math.PI * 3) % TAU) - Math.PI); need = Math.max(need, d); dep = Math.max(dep, Math.abs(v.y) / Math.max(h, 0.05)); }
    const h = Math.abs(cam.position.y - surf); need = full ? TAU : need * 2 + 0.16; if (h < amp + 1.5) need = Math.max(need, need + 0.12);
    let l = 0; while (l < WIDTHS.length - 1 && WIDTHS[l + 1]! >= need) l++; if (l > this.lvl && WIDTHS[l]! < need * 1.06) l--; this.lvl = l; // 迟滞，免得来回换档
    const wd = WIDTHS[l]!, da = wd / this.na, a0 = Math.round((az - wd / 2) / da) * da;
    const r0 = clamp((Math.max(0, h - amp * 1.1) / Math.max(dep, 0.02)) * 0.72, 0.22, 400), r1 = Math.max(1600, h * 16);
    const n1 = this.n1, g = Math.pow(r1 / r0, 1 / (n1 - 1)), q = Math.pow(1.02, Math.floor(Math.log(r0) / Math.log(1.02)));
    this.u.uGA.value.set(q, Math.log(g * Math.pow(r0 / q, 1 / (n1 - 1))), n1, Math.log(90000 / r1) / (this.nr - n1)); this.u.uGB.value.set(a0, da, ox, oz);
  }
  dispose() { this.geo.dispose(); }
}
/** 顶点着色器用：由 position.xy（环号、辐号）得到相对相机的水平偏移与顶点间距 */
export const GLSL_GRID = /* glsl */ `
uniform vec4 uGA, uGB;
vec2 gridPos(vec2 ij, out float sp) {
  float i = ij.x - 1.0, n1 = uGA.z - 1.0; float lr = log(uGA.x) + min(i, n1) * uGA.y + max(i - n1, 0.0) * uGA.w; float r = ij.x < 0.5 ? 0.0 : exp(lr), a = uGB.x + ij.y * uGB.y;
  sp = r * max(uGB.y, i < n1 ? uGA.y : uGA.w); return r * vec2(cos(a), sin(a)) + uGB.zw;
}`;
