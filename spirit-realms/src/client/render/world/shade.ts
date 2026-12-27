/**
 * 影图：把附近静态物件（树木、岩石、房舍、构件）沿阳光方向压到一张俯视小图上，记下遮挡与顶高，所有世界材质取一次样即得投影。
 * 低档没有阴影贴图，影子全靠它；中高档用它补上阴影贴图范围以外的远处。只在走远、日头偏移或物件增减时重画，平时没有任何绘制开销。
 */
import * as THREE from 'three';
import { BatchSet, type Prop } from '../models/props/batch';
import { LUX } from './shading';

/** 覆盖边长(米)、贴图边长；near=影图从多远起接手(米，低档从脚下起) */
const CFG = { low: { size: 116, px: 1024, near: [-2, -1] }, mid: { size: 200, px: 1024, near: [36, 46] }, high: { size: 230, px: 1536, near: [52, 64] } } as const;
const RANGE = 72, STEP = 7;
const VS = `uniform vec4 uP, uL; varying float vH;
void main(){ vec4 w = vec4( position + normal * .045, 1. ); // 灯杆、栅栏细得不足一个像素，略胀一圈才留得住影子
#ifdef USE_INSTANCING
  w = instanceMatrix * w;
#endif
  w = modelMatrix * w; float h = w.y - uL.z; vH = clamp( h / uL.w, .004, 1. ); gl_Position = vec4( ( w.xz - uL.xy * h - uP.xy ) * uP.z * 2., 1. - 2. * vH, 1. ); }`;
const TRI = 'varying vec2 vU; void main(){ vU = position.xy * .5 + .5; gl_Position = vec4( position.xy, 0., 1. ); }';
interface Slot { m: THREE.InstancedMesh; n: number }
export class Shade {
  private q: keyof typeof CFG = 'low'; private a: THREE.WebGLRenderTarget; private b: THREE.WebGLRenderTarget; private scene = new THREE.Scene(); private post = new THREE.Scene(); private cam = new THREE.Camera(); private quad: THREE.Mesh;
  private mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: VS, fragmentShader: 'varying float vH; void main(){ gl_FragColor = vec4( 1., vH, 0., 1. ); }', uniforms: { uP: LUX.srShadeP, uL: LUX.srShadeL }, toneMapped: false });
  private blur = new THREE.ShaderMaterial({ vertexShader: TRI, fragmentShader: 'varying vec2 vU; uniform sampler2D src; uniform vec2 px; vec4 q( float x, float y ){ return texture2D( src, vU + vec2( x, y ) * px ); } void main(){ gl_FragColor = q( 0., 0. ) * .16 + ( q( 1.2, 1.2 ) + q( -1.2, 1.2 ) + q( 1.2, -1.2 ) + q( -1.2, -1.2 ) ) * .12 + ( q( 2.7, 0. ) + q( -2.7, 0. ) + q( 0., 2.7 ) + q( 0., -2.7 ) ) * .06 + ( q( 2.4, 2.4 ) + q( -2.4, 2.4 ) + q( 2.4, -2.4 ) + q( -2.4, -2.4 ) ) * .03; }', uniforms: { src: { value: null }, px: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false, toneMapped: false });
  private slots = new Map<THREE.BufferGeometry, Slot>(); private flat: THREE.Mesh[] = []; private at = new THREE.Vector2(1e9, 0); private sig = -1; private shear = new THREE.Vector2(9, 9); private wait = 0; private look = 0; /** 重画次数与上次耗时，供调试 */ draws = 0; ms = 0; private old = new THREE.Color();
  constructor(private r: THREE.WebGLRenderer) {
    const o = { type: THREE.HalfFloatType, format: THREE.RGFormat, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false } as const, half = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float'), t = half ? o : { ...o, type: THREE.UnsignedByteType };
    this.a = new THREE.WebGLRenderTarget(4, 4, { ...t, samples: 4 }); this.b = new THREE.WebGLRenderTarget(4, 4, { ...t, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); this.quad = new THREE.Mesh(g, this.blur); this.quad.frustumCulled = false; this.post.add(this.quad);
    // 空三角：实例化与非实例化两个着色器都在墨幕后面编译好。要带法线(虽然用不上)：有无法线也算两种程序，不带的话，日后先画到谁就可能现编一个
    const e = new THREE.BufferGeometry(); e.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); e.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(9), 3)); const m0 = new THREE.Mesh(e, this.mat), m1 = new THREE.InstancedMesh(e, this.mat, 1); m0.frustumCulled = m1.frustumCulled = false; this.scene.add(m0, m1); this.scene.matrixWorldAutoUpdate = false;
  }
  quality(q: keyof typeof CFG) { this.q = q; const n = CFG[q].px; this.a.setSize(n, n); this.b.setSize(n, n); this.sig = -1; this.at.set(1e9, 0); }
  /** 场景里的物件集合（实体层、标题场景各有一个） */
  private *props(scene: THREE.Scene) { for (const o of scene.children) if (o.children.some(c => c.name === 'props')) yield* BatchSet.of(o).props; }
  /** groups=含静态网格的组（构件、标题布景）；sun=指向光源的方向；k=浓度 */
  update(dt: number, scene: THREE.Scene, groups: (THREE.Object3D | null | undefined)[], f: THREE.Vector3, sun: THREE.Vector3, k: number, now = false) {
    const C = CFG[this.q], P = LUX.srShadeP.value, L = LUX.srShadeL.value; LUX.srShadeN.value.set(C.near[0] / C.size, C.near[1] / C.size); P.w = this.draws ? k : 0; LUX.srShade.value = this.b.texture; if ((this.wait -= dt) > 0 && !now) return;
    const y = Math.max(0.28, sun.y), sx = sun.x / y, sz = sun.z / y, moved = Math.max(Math.abs(f.x - this.at.x), Math.abs(f.z - this.at.y)) > STEP || Math.hypot(sx - this.shear.x, sz - this.shear.y) > 0.014 || now; if ((this.look -= dt) > 0 && !moved) return; this.look = 0.5;
    if (moved) { this.shear.set(sx, sz); this.at.set(f.x, f.z); const tx = C.size / C.px; P.x = Math.round(f.x / tx) * tx; P.y = Math.round(f.z / tx) * tx; P.z = 1 / C.size; L.set(sx, sz, Math.round(f.y) - 14, RANGE); }
    let sig = 0, n = 0; for (const p of this.props(scene)) if (this.casts(p, C.size / 2)) { n++; sig = (sig + p.id * 31 + p.parts.length * 7 + Math.round(p.mw.elements[5] * 8) * 977) | 0; } sig = sig * 13 + n; for (const g of groups) if (g) for (const o of g.children) if (o.visible && o.castShadow) sig = (sig * 7 + o.id) | 0;
    if (!moved && sig === this.sig) return; this.sig = sig; this.wait = 0.35; const t0 = performance.now(); this.collect(scene, groups, C.size / 2); this.draw(C.px); P.w = k; this.draws++; this.ms = performance.now() - t0;
  }
  /** 会落进影图的物件。掉落物、光效之类本就不投影，不能算进 sig：混战里满地开掉落，每半秒就要白画一张影图 */
  private casts(p: Prop, R: number) { if (!p.root.visible || p.height < 0.35) return false; const P = LUX.srShadeP.value, L = LUX.srShadeL.value, e = p.mw.elements, h = e[13] - L.z, r = p.r + p.height * 1.5 + R; return Math.abs(e[12] - L.x * h - P.x) <= r && Math.abs(e[14] - L.y * h - P.y) <= r && p.parts.some(x => x.on && x.kit.layers(true).some(l => l.cast)); }
  private collect(scene: THREE.Scene, groups: (THREE.Object3D | null | undefined)[], R: number) {
    for (const s of this.slots.values()) s.n = 0; const P = LUX.srShadeP.value, lists = new Map<THREE.BufferGeometry, THREE.Matrix4[]>();
    for (const p of this.props(scene)) if (this.casts(p, R)) { for (const x of p.parts) if (x.on) for (const l of x.kit.layers(true)) if (l.cast) { let a = lists.get(l.geo); if (!a) lists.set(l.geo, a = []); a.push(M.clone().multiplyMatrices(p.mw, x.m)); } }
    for (const [g, l] of lists) { let s = this.slots.get(g); if (!s || s.m.instanceMatrix.count < l.length) { if (s) { this.scene.remove(s.m); s.m.dispose(); } const m = new THREE.InstancedMesh(g, this.mat, Math.ceil(l.length * 1.4) + 2); m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.scene.add(m); this.slots.set(g, s = { m, n: 0 }); } l.forEach((x, i) => s!.m.setMatrixAt(i, x)); s.n = l.length; s.m.instanceMatrix.needsUpdate = true; }
    for (const [g, s] of this.slots) { s.m.count = s.n; s.m.visible = s.n > 0; if (!s.n) { this.scene.remove(s.m); s.m.dispose(); this.slots.delete(g); } }
    let i = 0; for (const g of groups) if (g) for (const o of g.children) { const m = o as THREE.Mesh; if (!m.isMesh || !m.visible || !m.castShadow || (m as THREE.InstancedMesh).isInstancedMesh) continue; const b = m.geometry.boundingSphere ?? (m.geometry.computeBoundingSphere(), m.geometry.boundingSphere!); c3.copy(b.center).applyMatrix4(m.matrixWorld); if (Math.abs(c3.x - P.x) > R + b.radius * 2 || Math.abs(c3.z - P.y) > R + b.radius * 2) continue; let q = this.flat[i]; if (!q) { q = new THREE.Mesh(m.geometry, this.mat); q.frustumCulled = false; q.matrixAutoUpdate = false; this.flat.push(q); this.scene.add(q); } q.geometry = m.geometry; q.matrixWorld.copy(m.matrixWorld); q.visible = true; i++; }
    for (; i < this.flat.length; i++) this.flat[i].visible = false;
  }
  private draw(n: number) {
    const r = this.r, rt = r.getRenderTarget(), a = r.getClearAlpha(), sh = r.shadowMap.enabled; r.getClearColor(this.old); r.shadowMap.enabled = false; r.setClearColor(0, 0); const u = this.blur.uniforms;
    /* 四周留一圈空白，贴图夹边后图外自然无影 */ this.a.scissor.set(12, 12, n - 24, n - 24); this.a.scissorTest = true; r.setRenderTarget(this.a); r.render(this.scene, this.cam); u.src.value = this.a.texture; u.px.value.set(1 / n, 1 / n); r.setRenderTarget(this.b); r.render(this.post, this.cam);
    r.setRenderTarget(rt); r.setClearColor(this.old, a); r.shadowMap.enabled = sh;
  }
  /** 换世界：旧影作废 */
  reset() { this.draws = 0; this.sig = -1; this.at.set(1e9, 0); this.wait = 0; LUX.srShadeP.value.w = 0; for (const s of this.slots.values()) { this.scene.remove(s.m); s.m.dispose(); } this.slots.clear(); for (const m of this.flat) this.scene.remove(m); this.flat = []; }
}
const M = new THREE.Matrix4(), c3 = new THREE.Vector3();
