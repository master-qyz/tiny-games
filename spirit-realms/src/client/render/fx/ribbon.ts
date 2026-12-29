/** 面向镜头的条带批次：弹道拖尾、光束、闪电、鞭影。每帧重建，单个 draw call。 */
import * as THREE from 'three';
import { FRAGF, LAYER, ORDER, OUTF, VERT, fxMat, type Col } from './gl';
import { G, opacity } from './clarity';
import { hash2 } from '../../../shared/math';
/** 条带纹理：soft 柔光 core 亮芯 streak 流纹 beam 能量束 crisp 锐边 dark 暗墨 vine 藤 */
export const RB = { soft: 0, core: 1, streak: 2, beam: 3, crisp: 4, dark: 5, vine: 6, rainbow: 7, water: 8 } as const;
const F = 12;
export class Ribbons {
  private d: Float32Array; private ix: Uint16Array; private buf: THREE.InterleavedBuffer; private geo = new THREE.BufferGeometry(); mesh: THREE.Mesh; private nv = 0; private ni = 0; cam = new THREE.Vector3();
  private P = new Float32Array(256 * 8); private n = 0; private st = 0; private add = 0; private uv0 = 0;
  constructor(private max = 9000) {
    this.d = new Float32Array(max * F); this.ix = new Uint16Array(max * 3);
    this.buf = new THREE.InterleavedBuffer(this.d, F); this.buf.setUsage(THREE.DynamicDrawUsage); const g = this.geo; g.setAttribute('position', new THREE.InterleavedBufferAttribute(this.buf, 3, 0)); g.setAttribute('aU', new THREE.InterleavedBufferAttribute(this.buf, 3, 3)); g.setAttribute('aC', new THREE.InterleavedBufferAttribute(this.buf, 4, 6)); g.setAttribute('aS', new THREE.InterleavedBufferAttribute(this.buf, 2, 10)); const i = new THREE.BufferAttribute(this.ix, 1); i.setUsage(THREE.DynamicDrawUsage); g.setIndex(i); g.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(g, fxMat(`${VERT}attribute vec3 aU;attribute vec4 aC;attribute vec2 aS;varying vec3 vU;varying vec4 vC;varying vec2 vS;void main(){vU=aU;vC=aC;vS=aS;vec4 mv=viewMatrix*vec4(position,1.);haze(-mv.z,-mv.z);gl_Position=projectionMatrix*mv;}`, `${FRAGF}varying vec3 vU;varying vec4 vC;varying vec2 vS;
void main(){int st=int(vS.x+.5);float add=vS.y,x=vU.x,y=vU.y,d=abs(y),T=uTime;vec3 c=vC.rgb;float a=vC.a;
 if(st==0)a*=pow(1.-d,1.8);
 else if(st==1){float k=smoothstep(.42,.12,d);c=mix(c,vec3(1.),k*.9);a*=pow(1.-d,1.6)*.75+k;}
 else if(st==2){float n=nz(vec2(x*.22-T*.9,y*.28+vU.z)).g;float f=n*1.15-d*.75-(1.-vC.a)*.35+.1;a*=smoothstep(0.,.35,f);c=mix(c,vec3(1.),smoothstep(.5,.95,f)*.65);}
 else if(st==3){float n=nz(vec2(x*.12-T*2.2,y*.35+vU.z)).g,n2=nz(vec2(x*.3-T*3.4,y*.6)).r;float k=smoothstep(.55,.18,d+(n2-.5)*.12);float e=pow(1.-d,1.5);c=mix(c,vec3(1.),k*.92);a*=e*(.45+.75*n)+k*.95;}
 else if(st==4){float k=smoothstep(.75,.5,d);c=mix(c,vec3(1.),smoothstep(.3,.0,d)*.8);a*=k*.75+smoothstep(.25,0.,d)*.4;}
 else if(st==5){float n=nz(vec2(x*.16-T*.5,y*.3+vU.z)).r;a*=smoothstep(.02,.3,1.-d-n*.45);c*=.4+n*.9;}
 else if(st==6){float l=.65+.45*sin(x*9.);c*=l*(.65+.6*(1.-d));a*=smoothstep(1.,.86,d);}
 else if(st==7){float h=y*.5+.5+nz(vec2(x*.1-T*.6,.3)).r*.12;vec3 r=.55+.45*cos(6.2832*(h*.85+vec3(0.,.33,.67)));c=mix(r,vec3(1.),smoothstep(.35,0.,d)*.35);a*=smoothstep(1.,.7,d)*.8;}
 else{float n=nz(vec2(x*.14-T*1.3,y*.3)).r;c=mix(c,vec3(1.),smoothstep(.58,.72,n)*.7+smoothstep(.75,.95,d)*.4);a*=smoothstep(1.,.85,d)*(.6+.4*n);}
 a=sat(a);if(a<.004)discard;${OUTF}}`)); this.mesh.frustumCulled = false; this.mesh.renderOrder = ORDER(30); this.mesh.name = LAYER.foe ? 'fx-foe-ribbons' : 'fx-ribbons';
  }
  begin(style: number, add: number, uv0 = 0) { this.n = 0; this.st = style; this.add = add; this.uv0 = uv0; }
  pt(x: number, y: number, z: number, w: number, r: number, g: number, b: number, a: number) { if (this.n >= 256) return; const o = this.n++ * 8, P = this.P; P[o] = x; P[o + 1] = y; P[o + 2] = z; P[o + 3] = w; P[o + 4] = r; P[o + 5] = g; P[o + 6] = b; P[o + 7] = a * opacity(G.cx); }
  /** 结束一条：nx.. 指定固定法线侧向（如贴墙/鞭），缺省朝镜头 */
  end(seed = 0) {
    const n = this.n, P = this.P, c = this.cam; if (n < 2 || this.nv + n * 2 > this.max) return; let L = this.uv0; const base = this.nv; let sx = 0, sy = 0, sz = 0;
    for (let i = 0; i < n; i++) {
      const o = i * 8, p = Math.max(0, i - 1) * 8, q = Math.min(n - 1, i + 1) * 8, tx = P[q] - P[p], ty = P[q + 1] - P[p + 1], tz = P[q + 2] - P[p + 2], vx = c.x - P[o], vy = c.y - P[o + 1], vz = c.z - P[o + 2]; let ax = ty * vz - tz * vy, ay = tz * vx - tx * vz, az = tx * vy - ty * vx; const l = Math.hypot(ax, ay, az); if (l > 1e-5) { ax /= l; ay /= l; az /= l; if (i && ax * sx + ay * sy + az * sz < -0.2) { ax = -ax; ay = -ay; az = -az; } sx = ax; sy = ay; sz = az; } else { ax = sx; ay = sy; az = sz; }
      if (i) L += Math.hypot(P[o] - P[o - 8], P[o + 1] - P[o - 7], P[o + 2] - P[o - 6]); const w = P[o + 3], D = this.d; for (let s = -1; s <= 1; s += 2) { const k = this.nv++ * F; D[k] = P[o] + ax * w * s; D[k + 1] = P[o + 1] + ay * w * s; D[k + 2] = P[o + 2] + az * w * s; D[k + 3] = L; D[k + 4] = s; D[k + 5] = seed; D[k + 6] = P[o + 4]; D[k + 7] = P[o + 5]; D[k + 8] = P[o + 6]; D[k + 9] = P[o + 7]; D[k + 10] = this.st; D[k + 11] = this.add; }
      if (i) { const a = base + i * 2 - 2, I = this.ix; let m = this.ni; I[m++] = a; I[m++] = a + 1; I[m++] = a + 2; I[m++] = a + 1; I[m++] = a + 3; I[m++] = a + 2; this.ni = m; }
    }
  }
  /** 直线束，两端可不同宽 */
  line(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, w0: number, w1: number, c: THREE.Color, a: number, style: number, add: number, seg = 1, a1 = a) { this.begin(style, add); for (let i = 0; i <= seg; i++) { const k = i / seg; this.pt(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, z0 + (z1 - z0) * k, w0 + (w1 - w0) * k, c.r, c.g, c.b, a + (a1 - a) * k); } this.end(); }
  /** 闪电折线：seed 变化即换形 */
  bolt(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, jit: number, w: number, c: Col, a: number, seed: number, forks = 1) {
    const L = Math.hypot(x1 - x0, y1 - y0, z1 - z0), n = Math.max(4, Math.min(22, Math.ceil(L / 0.55))), s = Math.floor(seed);
    for (let pass = 0; pass < 2; pass++) { const h = pass ? c.s : c.m; this.begin(pass ? 4 : 0, pass ? 0.7 : 0.9); for (let i = 0; i <= n; i++) { const k = i / n, e = Math.sin(Math.PI * Math.min(1, Math.max(0, k))) * jit, q = (d: number) => (hash2(i, s * 3 + d, 91) - 0.5) * 2 * e; this.pt(x0 + (x1 - x0) * k + q(0), y0 + (y1 - y0) * k + q(1) * 0.8, z0 + (z1 - z0) * k + q(2), pass ? w * 0.42 * (1 - k * 0.3) : w * 2.6, h.r, h.g, h.b, pass ? a : a * 0.6); } this.end(); }
    for (let f = 0; f < forks; f++) { const i = 1 + Math.floor(hash2(f, s, 17) * (n - 2)), k = i / n, e = Math.sin(Math.PI * k) * jit, q = (d: number) => (hash2(i, s * 3 + d, 91) - 0.5) * 2 * e, bx = x0 + (x1 - x0) * k + q(0), by = y0 + (y1 - y0) * k + q(1) * 0.8, bz = z0 + (z1 - z0) * k + q(2), R = Math.min(2.2, L * 0.22 + 0.3); this.begin(1, 0.85); let px = bx, py = by, pz = bz; for (let j = 0; j < 4; j++) { this.pt(px, py, pz, w * 0.7 * (1 - j / 4), c.s.r, c.s.g, c.s.b, a * 0.8); px += (hash2(j, s + f, 5) - 0.5) * R; py += (hash2(j, s + f, 6) - 0.55) * R; pz += (hash2(j, s + f, 7) - 0.5) * R; } this.end(); }
  }
  flush() { if (this.nv) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.nv * F); this.buf.needsUpdate = true; const i = this.geo.index!; i.clearUpdateRanges(); i.addUpdateRange(0, this.ni); i.needsUpdate = true; } this.geo.setDrawRange(0, this.ni); this.mesh.visible = this.ni > 0; this.nv = this.ni = 0; }
  dispose() { this.geo.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
/** 拖尾采样环：按时间保留最近 len 秒的位置 */
export class Trail {
  private p = new Float32Array(16 * 4); private n = 0; private t = 0;
  reset() { this.n = 0; }
  push(x: number, y: number, z: number, dt: number, len: number) {
    this.t += dt; const p = this.p; if (this.n && (p[0] - x) ** 2 + (p[1] - y) ** 2 + (p[2] - z) ** 2 < 0.02 && this.n > 1) { p[0] = x; p[1] = y; p[2] = z; p[3] = this.t; } else { p.copyWithin(4, 0, 60); p[0] = x; p[1] = y; p[2] = z; p[3] = this.t; if (this.n < 16) this.n++; }
    while (this.n > 1 && this.t - p[(this.n - 1) * 4 + 3] > len) this.n--;
  }
  draw(r: Ribbons, w: number, c: THREE.Color, a: number, style: number, add: number, len: number, seed = 0) { if (this.n < 2) return; r.begin(style, add); for (let i = 0; i < this.n; i++) { const o = i * 4, k = Math.min(1, (this.t - this.p[o + 3]) / len); r.pt(this.p[o], this.p[o + 1], this.p[o + 2], w * (1 - k * 0.85), c.r, c.g, c.b, a * (1 - k)); } r.end(seed); }
}
