import * as THREE from 'three';
import { FRAGF, fxMat, VERT } from './gl';
import type { HumanExt } from '../models/human';

export type Pt = [number, number, number];
const N = 6144, F = 10;
const v = new THREE.Vector3(), w = new THREE.Vector3(), size = new THREE.Vector3();
const film = `varying vec4 ink;varying vec3 uvw;`;

/** 光膜、刃和辉光在同一条带上取样。用屏幕导数保住远处的白边，低档不依赖泛光。 */
export class FollowBatch {
  private data = new Float32Array(N * F);
  private buf = new THREE.InterleavedBuffer(this.data, F).setUsage(THREE.DynamicDrawUsage);
  private geo = new THREE.BufferGeometry();
  private mat = fxMat(`${VERT}${film}attribute vec4 tide;attribute vec3 band;
  void main(){vec4 p=viewMatrix*vec4(position,1.);haze(-p.z,-p.z);gl_Position=projectionMatrix*p;ink=tide;uvw=band;}`,
  `${FRAGF}${film}
  void main(){
    float x=abs(uvw.y),ray=step(.5,uvw.z),d=mix(abs(x-.69),x,ray);
    float aa=min(.22,fwidth(uvw.y)*.58),edge=1.-smoothstep(.018,.05+aa,d);
    float glow=exp2(-d*mix(10.,4.,ray)),inside=(1.-smoothstep(.65,.73,x))*(1.-ray);
    float silk=nz(vec2(uvw.x*.53-uTime*.92,uvw.y*1.6)).g;
    float a=ink.a*min(1.,inside*(.44+.28*silk)+glow*1.32+.43*edge);
    vec3 c=mix(ink.rgb*(.55+silk*.65),ink.rgb*1.35,glow);
    c=mix(c,vec3(1.),edge*.97);
    if(uvw.z>2.5){
      a=ink.a*(1.-smoothstep(.61,.72+aa,x));c=ink.rgb;glow=0.;
    }else if(uvw.z>1.5){
      float z=uvw.y+.69, l=clamp(1.-z*.72,0.,1.);
      float fringe=exp2(-abs(z)*5.4), r=1.-smoothstep(.064,.135+aa*.52,abs(z));
      float f=smoothstep(.0,.095,uvw.x)*smoothstep(.0,.095,1.-uvw.x);
      glow=fringe;
      a=ink.a*min(1.,fringe*1.3+step(0.,z)*pow(l,1.4)*(.46+.46*silk))*f;
      c=mix(ink.rgb*(.55+.8*l),vec3(1.),r);
    }
    a*=smoothstep(.65,2.5,1./gl_FragCoord.w)*(1.-vFog.x);
    a*=mix(1.,veil(gl_FragCoord.xy/uRes*2.-1.,1./gl_FragCoord.w),.68);
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
    gl_FragColor=vec4(gl_FragColor.rgb*a*(1.+.34*glow),a*(.94-.3*glow));
  }`);
  private mesh = new THREE.Mesh(this.geo, this.mat);
  private n = 0;
  private count = 0;
  private indices = new THREE.BufferAttribute(new Uint16Array(N * 3), 1).setUsage(THREE.DynamicDrawUsage);
  private images: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] = [];
  private used = 0;
  color = new THREE.Color(); alpha = 1;
  constructor(private root: THREE.Group, private cam: THREE.Vector3) {
    this.geo.setIndex(this.indices);
    for (const [key, n, offset] of [['position', 3, 0], ['tide', 4, 3], ['band', 3, 7]] as const)
      this.geo.setAttribute(key, new THREE.InterleavedBufferAttribute(this.buf, n, offset));
    this.mesh.name = 'fx-follow'; this.mesh.frustumCulled = this.mesh.visible = false;
    this.mesh.renderOrder = 38; root.add(this.mesh);
  }
  private grip?: Pt; private tip?: Pt;
  // 四段横向削角的光膜是锤头，前一笔是柄。踏击的四段膜沿地面横向展开，没有上下厚度。
  private hammer(pair: (u: number) => [Pt, Pt]) {
    const [a, b] = pair(.5), [l] = pair(0), [r] = pair(1);
    if (!this.grip || !this.tip || a[1] - b[1] < .5 || Math.abs(l[1] - r[1]) > .01) return false;
    const base = this.grip, dx = r[0] - l[0], dz = r[2] - l[2], span = Math.hypot(dx, dz);
    if (span < 2) return false;
    const x = dx / span, z = dz / span, cx = (a[0] + b[0]) * .5, cy = (a[1] + b[1]) * .5, cz = (a[2] + b[2]) * .5;
    if (Math.hypot(cx - this.tip[0], cy - this.tip[1], cz - this.tip[2]) > .001) return false;
    const side = Math.sign((cz - base[2]) * x - (cx - base[0]) * z), down = THREE.MathUtils.smoothstep(base[1] - cy, -3.2, .3);
    const at = (w: number, h: number, d: number): Pt => [cx + x * w - side * z * d, cy + h, cz + z * w + side * x * d];
    const k = .68 + .73 * down, head = (w: number, h: number, d = 0) => at(w * k, h * k + .46 * down, (d + .28 * h) * k);
    const edge = (u: number, s: number, d = 0) => head((u - .5) * 3.75, s * (.58 + .32 * Math.min(1, 6 * u, 6 * (1 - u))), d);
    this.strip(6, u => [edge(u, 1), edge(u, -1)], .95);
    for (const s of [-1, 1]) {
      this.strip(6, u => [edge(u, s), edge(u, s, .72)], .74);
      this.strip(1, u => [head(1.87 * s, u ? .58 : -.58), head(1.87 * s, u ? .58 : -.58, .72)], .76);
      this.line(head(s * 1.87, -.58), head(s * 1.87, .58), .095, .095);
      this.line(head(s * 1.31, -.9), head(s * 1.31, .9), .12, .12, 1, true);
      this.line(head(0, s * .62), head(.67, 0), .082, .07, 1, true);
      this.line(head(0, s * .62), head(-.67, 0), .082, .07, 1, true);
    }
    const f = THREE.MathUtils.smoothstep(base[1] - cy, -1.1, .15);
    if (f > 0) {
      // 从握柄沿出招方向劈开，主缝两边的碎光依次掀起。
      const ground = (w: number, d: number, h = 0): Pt => [base[0] + x * (w - .45) - side * z * d, base[1] - .69 + h, base[2] + z * (w - .45) + side * x * d];
      for (let i = 0; i < 8; i++) {
        const t = Math.min(1, f * 9 - i); if (t <= 0) break;
        const d = .28 + i * .77, s = i % 2 ? 1 : -1, w = .12 * s;
        const from = ground(w, d), to = ground(w * (1 - 2 * t), d + .77 * t);
        this.line(from, to, .61, .54, .95); this.line(from, to, .22, .16, 1, true);
        const lip = ground(s * (1 + i * .17) * t, d + .42 * t);
        this.line(from, lip, .33, .09, .96, true);
        this.line(lip, ground(s * (1.4 + i * .23) * t, d + 1.2 * t), .13, 0);
        this.strip(1, u => u ? [lip, lip] : [from, ground(w + s * .6, d + .23, t * (.54 + .14 * (i % 3)))], .93);
      }
    }
    return true;
  }
  strip(steps: number, pair: (u: number) => [Pt, Pt], a = 1, gold = false, ray: boolean | 2 | 3 = false) {
    if (this.n + 2 * (steps + 1) > N || a * this.alpha < .005) return;
    if (steps === 4 && !ray && this.hammer(pair)) return;
    this.grip = this.tip = undefined;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps, [l, r] = pair(u), j = this.n;
      if (i) {
        const b = this.indices.array;
        b[this.count++] = j - 2; b[this.count++] = j - 1; b[this.count++] = j;
        b[this.count++] = j; b[this.count++] = j - 1; b[this.count++] = j + 1;
      }
      for (let h = -1; h <= 1; h += 2) {
        const p = this.n++ * F, d = this.data, f = .5 + h * .72;
        for (let t = 0; t < 3; t++) d[p + t] = l[t] + f * (r[t] - l[t]);
        d[p + 3] = gold ? 1 : this.color.r; d[p + 4] = gold ? .49 : this.color.g; d[p + 5] = gold ? .026 : this.color.b;
        d[p + 6] = this.alpha * a; d[p + 7] = u; d[p + 8] = h; d[p + 9] = +ray;
      }
    }
  }
  line(l: Pt, r: Pt, width: number, end = width, a = 1, gold = false) {
    v.set(r[0] - l[0], r[1] - l[1], r[2] - l[2]).cross(w.fromArray(l).sub(this.cam)).normalize();
    this.strip(1, u => {
      const p = u ? r : l, k = u ? end : width, x = v.x * k, y = v.y * k, z = v.z * k;
      return [[p[0] - x, p[1] - y, p[2] - z], [p[0] + x, p[1] + y, p[2] + z]];
    }, a, gold, true);
    if (gold && end > width) { this.grip = l; this.tip = r; }
  }
  /** 器用随身模型的合并几何，残影共用人物的省面网格与骨架。两种都只借用，不释放原件。 */
  image(m: HumanExt, p: Pt, yaw: number, span: number, a: number, echo = false, tilt = 0) {
    const body = echo ? m.avatar : null, g = body ? body.lite : echo ? null : m.gear('relic')?.pieces[0]?.inst.bp.ghost;
    if (!g || this.used >= 4 || a * this.alpha < .005) return;
    let o = this.images[this.used];
    if (!o || (o instanceof THREE.SkinnedMesh) !== echo) {
      if (o) { o.removeFromParent(); o.material.dispose(); }
      const mat = fxMat(`varying float rim;varying vec2 pos;uniform vec3 shift;
        #include <skinning_pars_vertex>
        void main(){
          #include <beginnormal_vertex>
          #include <skinbase_vertex>
          #include <skinnormal_vertex>
          #include <begin_vertex>
          #include <skinning_vertex>
          pos=position.xy;rim=abs(normalize(normalMatrix*objectNormal).z);
          gl_Position=projectionMatrix*viewMatrix*(modelMatrix*vec4(transformed,1.)+vec4(shift,0.));
        }`, `varying float rim;varying vec2 pos;uniform vec4 hue;uniform bool owl,echo;
        void main(){float k=1.-smoothstep(.04,.52,rim);float a=hue.w*(.68+.32*k)*smoothstep(.75,2.5,1./gl_FragCoord.w);
          vec3 c=mix(hue.rgb*(.28+.58*rim),vec3(1.),k);
          if(echo){
            c=mix(vec3(.06,.022,.02)+hue.rgb*.08,hue.rgb,smoothstep(.07,.35,k));
            c=mix(c,vec3(1.),smoothstep(.39,.78,k));a=min(.95,hue.w*1.28);
          }
          if(owl){
            float d=length(pos)*12.;
            c=mix(c,vec3(1.),1.-smoothstep(.04,.1,abs(d-1.)));
            if(d<.94){
              c=hue.rgb*(.18+.58*d);
              if(length(pos*vec2(30.,20.))<1.)c=vec3(.005,.035,.12);
              if(length(pos-vec2(.026,.028))<.014)c=vec3(1.);
              a=hue.w;
            }
          }
          gl_FragColor=vec4(c,1.);
          #include <colorspace_fragment>
          gl_FragColor=vec4(gl_FragColor.rgb*a,a*.97);
        }`, { side: THREE.FrontSide }, { echo: { value: echo }, owl: { value: false }, hue: { value: new THREE.Vector4() }, shift: { value: new THREE.Vector3() } });
      o = this.images[this.used] = echo ? new THREE.SkinnedMesh(g, mat) : new THREE.Mesh(g, mat);
      o.name = 'fx-follow-image'; o.renderOrder = 39; o.frustumCulled = false; this.root.add(o);
    }
    this.used++; o.geometry = g; o.visible = true;
    const c = this.color, u = o.material.uniforms;
    u.owl.value = !echo && m.gear('relic')?.sp === 'frostowl';
    u.hue.value.set(c.r, c.g, c.b, this.alpha * a);
    if (body && o instanceof THREE.SkinnedMesh) {
      o.bind(body.main.skeleton, body.main.bindMatrix);
      u.shift.value.fromArray(p).sub(m.root.position);
    } else {
      if (!g.boundingBox) g.computeBoundingBox();
      const box = g.boundingBox!; box.getSize(size);
      o.rotation.set(tilt, yaw, 0, 'YXZ'); o.scale.setScalar(span / Math.max(.01, size.x, size.y));
      o.position.fromArray(p).sub(box.getCenter(v).multiply(o.scale).applyQuaternion(o.quaternion));
    }
  }
  flush() {
    this.mesh.visible = !!this.count; this.geo.setDrawRange(0, this.count);
    if (this.count) for (const [b, n] of [[this.buf, this.n * F], [this.indices, this.count]] as const) {
      b.clearUpdateRanges(); b.addUpdateRange(0, n); b.needsUpdate = true;
    }
    for (let i = this.used; i < this.images.length; i++) this.images[i].visible = false;
    this.grip = this.tip = undefined; this.used = this.n = this.count = 0;
  }
  clear() { this.used = this.n = this.count = 0; this.flush(); for (const o of this.images) { o.removeFromParent(); o.material.dispose(); } this.images.length = 0; }
  dispose() { this.clear(); this.geo.dispose(); this.mat.dispose(); this.mesh.removeFromParent(); }
}
