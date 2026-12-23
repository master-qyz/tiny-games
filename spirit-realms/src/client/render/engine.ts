/** 渲染引擎：画质分级、动态分辨率、辉光后期、镜头震动、全屏染色、上下文丢失恢复。 */
import * as THREE from 'three';
import { EXPOSURE } from './world/shading';
import type { Ctx, Engine } from '../contract';

export type Quality = 'low' | 'mid' | 'high';
const PR: Record<Quality, number> = { low: 1, mid: 1.5, high: 2 };
const TRI = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); return g; };
const VS = 'varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4( position.xy, 0., 1. ); }';
const pass = (fs: string, uniforms: Record<string, THREE.IUniform>, o: THREE.ShaderMaterialParameters = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...o });

/** 辉光后期：HDR 场景 → 5 级降采样 → 逐级上采样 → 合成并做色调映射 */
class Post {
  rt: THREE.WebGLRenderTarget; private mips: THREE.WebGLRenderTarget[] = []; private quad = new THREE.Mesh(TRI()); private scene = new THREE.Scene(); private cam = new THREE.Camera();
  private src = { value: null as THREE.Texture | null }; private px = { value: new THREE.Vector2() };
  private down = pass(`varying vec2 vUv; uniform sampler2D src; uniform vec2 px; uniform float first;
    vec3 s(vec2 o){ vec3 c = min( texture2D( src, vUv + o * px ).rgb, vec3( 12. ) ); if( first > .5 ){ float l = max( c.r, max( c.g, c.b ) ); c *= smoothstep( .95, 1.9, l ); } return c; }
    void main(){ gl_FragColor = vec4( s( vec2( 0. ) ) * .25 + ( s( vec2( -1., -1. ) ) + s( vec2( 1., -1. ) ) + s( vec2( -1., 1. ) ) + s( vec2( 1., 1. ) ) ) * .1875, 1. ); }`, { src: this.src, px: this.px, first: { value: 0 } });
  private up = pass(`varying vec2 vUv; uniform sampler2D src; uniform vec2 px; void main(){ vec3 c = texture2D( src, vUv ).rgb * .25; for( int i = 0; i < 4; i++ ){ float a = float( i ) * 1.5708; vec2 d = vec2( cos( a ), sin( a ) ); c += texture2D( src, vUv + d * px * 1.2 ).rgb * .125 + texture2D( src, vUv + vec2( d.x - d.y, d.x + d.y ) * px ).rgb * .0625; } gl_FragColor = vec4( c * .85, 1. ); }`, { src: this.src, px: this.px }, { blending: THREE.AdditiveBlending, transparent: true });
  private mix = pass(`varying vec2 vUv; uniform sampler2D src, bloom; void main(){ vec3 c = texture2D( src, vUv ).rgb + texture2D( bloom, vUv ).rgb * .34; vec2 q = vUv - .5; c *= 1. - dot( q, q ) * .22; gl_FragColor = vec4( c, 1. );
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`, { src: this.src, bloom: { value: null } }, { toneMapped: true });
  constructor(w: number, h: number) {
    const o = { type: THREE.HalfFloatType, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false } as const;
    this.rt = new THREE.WebGLRenderTarget(w, h, { ...o, samples: 4 }); let a = w, b = h; for (let i = 0; i < 5; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.mips.push(new THREE.WebGLRenderTarget(a, b, { ...o, depthBuffer: false })); }
    this.quad.frustumCulled = false; this.scene.add(this.quad); this.scene.matrixWorldAutoUpdate = false;
  }
  size(w: number, h: number) { this.rt.setSize(w, h); for (const m of this.mips) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); m.setSize(w, h); } }
  private blit(r: THREE.WebGLRenderer, m: THREE.ShaderMaterial, from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget | null) { this.src.value = from.texture; this.px.value.set(1 / from.width, 1 / from.height); this.quad.material = m; r.setRenderTarget(to); r.render(this.scene, this.cam); }
  render(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.Camera) {
    r.setRenderTarget(this.rt); r.clear(); r.render(scene, cam); const M = this.mips;
    for (let i = 0; i < M.length; i++) { this.down.uniforms.first.value = i ? 0 : 1; this.blit(r, this.down, i ? M[i - 1] : this.rt, M[i]); }
    for (let i = M.length - 1; i > 0; i--) this.blit(r, this.up, M[i], M[i - 1]);
    this.mix.uniforms.bloom.value = M[0].texture; this.blit(r, this.mix, this.rt, null);
  }
  dispose() { this.rt.dispose(); this.mips.forEach(m => m.dispose()); this.quad.geometry.dispose(); this.down.dispose(); this.up.dispose(); this.mix.dispose(); }
}

/** 全屏染色：edge=边缘脉冲(受击/治疗)，tone=整屏色调(秘境/真身) */
class Overlay {
  private m = pass(`varying vec2 vUv; uniform vec4 edge, tone; uniform float t;
    void main(){ vec2 q = ( vUv - .5 ) * 2.; float d = dot( q * q, q * q ); float v = smoothstep( .18, 1.5, d + .06 * sin( q.x * 9. + t * 3. ) * sin( q.y * 7. - t * 2. ) );
      float a = edge.a * ( v * .92 + .06 ), b = tone.a * ( .55 + .45 * smoothstep( 0., 1.6, dot( q, q ) ) ); float o = a + b * ( 1. - a ); gl_FragColor = vec4( ( edge.rgb * a + tone.rgb * b * ( 1. - a ) ) / max( o, 1e-4 ), o ); }`,
    { edge: { value: new THREE.Vector4() }, tone: { value: new THREE.Vector4() }, t: { value: 0 } }, { transparent: true });
  private scene = new THREE.Scene(); private cam = new THREE.Camera(); private c = new THREE.Color(); private left = 0; private dur = 1; private amt = 0; private toneTo = 0;
  constructor() { const q = new THREE.Mesh(TRI(), this.m); q.frustumCulled = false; this.scene.add(q); }
  set(color: string | null, amount: number, dur?: number) {
    const u = this.m.uniforms; if (color === null) { this.toneTo = 0; if (dur === undefined) this.left = 0; return; } this.c.set(color).convertLinearToSRGB();
    if (dur !== undefined) { const e = u.edge.value as THREE.Vector4; e.set(this.c.r, this.c.g, this.c.b, e.w); this.left = this.dur = Math.max(0.05, dur); this.amt = Math.min(1, amount); }
    else { const v = u.tone.value as THREE.Vector4; v.set(this.c.r, this.c.g, this.c.b, v.w); this.toneTo = Math.min(0.8, amount); }
  }
  render(r: THREE.WebGLRenderer, dt: number, t: number) {
    const e = this.m.uniforms.edge.value as THREE.Vector4, v = this.m.uniforms.tone.value as THREE.Vector4; this.left = Math.max(0, this.left - dt); const k = this.left / this.dur; e.w = this.amt * k * k * (3 - 2 * k); v.w += (this.toneTo - v.w) * Math.min(1, dt * 4);
    if (e.w < 0.004 && v.w < 0.004) return; this.m.uniforms.t.value = t; const a = r.autoClear; r.autoClear = false; r.render(this.scene, this.cam); r.autoClear = a;
  }
}

export function createEngine(c: Ctx, canvas: HTMLCanvasElement): Engine & { quality: Quality; autoRes: boolean; pixelScale: number } {
  let q: Quality = c.settings.quality.value, lost = false, scale = 1, post: Post | null = null, w = 1, h = 1;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: q !== 'low', powerPreference: 'high-performance', stencil: false });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = EXPOSURE; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.setClearColor('#0d1a1c'); renderer.info.autoReset = false;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(c.settings.fov.value, 1, 0.12, 1100), overlay = new Overlay(); camera.position.set(0, 20, 30); camera.lookAt(0, 0, 0);
  const hdr = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; c.ui?.toast?.('图形设备暂时离线，正在恢复画面…', 'bad'); });
  canvas.addEventListener('webglcontextrestored', () => { lost = false; e.resize(); c.ui?.toast?.('画面已恢复', 'good'); });
  // 动态分辨率：持续低于目标帧率时降低内部分辨率；失败过的档位会延长回升等待，避免来回抖动
  let acc = 0, frames = 0, good = 0, wait = 4; const adapt = (dt: number) => {
    if (!e.autoRes || document.hidden) return; acc += dt; frames++; if (acc < 1.5) return; const f = frames / acc; acc = frames = 0;
    if (f < 40 && scale > 0.6) { scale = Math.max(0.6, scale - (f < 25 ? 0.2 : 0.1)); good = 0; wait = Math.min(40, wait * 2); apply(); } else if (f > 56 && scale < 1) { if (++good >= wait) { good = 0; scale = Math.min(1, scale + 0.1); apply(); } } else good = 0;
  };
  const apply = () => { renderer.setPixelRatio(Math.min(devicePixelRatio || 1, PR[q]) * scale); renderer.setSize(w, h, false); if (post) { const s = renderer.getDrawingBufferSize(tmp2); post.size(s.x, s.y); } };
  const tmp2 = new THREE.Vector2(), p0 = new THREE.Vector3(), q0 = new THREE.Quaternion(), off = new THREE.Vector3(), roll = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1); let trauma = 0;
  const e = {
    renderer, scene, camera, time: { value: 0 }, get quality() { return q; }, get pixelScale() { return scale; }, autoRes: !navigator.webdriver,
    render(dt: number) {
      if (lost) return; adapt(dt); renderer.info.reset(); const t = e.time.value; trauma = Math.max(0, trauma - dt * 1.7); const s = c.settings.shake.value ? trauma * trauma : 0;
      if (s > 1e-4) { p0.copy(camera.position); q0.copy(camera.quaternion); off.set(Math.sin(t * 61) + Math.sin(t * 37.3), Math.sin(t * 53.7 + 1) + Math.sin(t * 41.1), 0).multiplyScalar(0.24 * s).applyQuaternion(camera.quaternion); camera.position.add(off); camera.quaternion.multiply(roll.setFromAxisAngle(Z, Math.sin(t * 47) * 0.035 * s)); }
      if (post) post.render(renderer, scene, camera); else { renderer.setRenderTarget(null); renderer.render(scene, camera); }
      if (s > 1e-4) { camera.position.copy(p0); camera.quaternion.copy(q0); } overlay.render(renderer, dt, t);
    },
    resize() { w = Math.max(1, canvas.clientWidth || innerWidth); h = Math.max(1, canvas.clientHeight || innerHeight); camera.aspect = w / h; camera.updateProjectionMatrix(); apply(); },
    setQuality(v: Quality) { q = v; renderer.shadowMap.enabled = q !== 'low'; const want = q === 'high' && hdr; if (want && !post) post = new Post(2, 2); else if (!want && post) { post.dispose(); post = null; renderer.setRenderTarget(null); } scale = 1; good = 0; wait = 4; e.resize(); },
    shake(power: number) { trauma = Math.min(1, trauma + Math.max(0, power) * 0.75); }, tint(color: string | null, amount: number, dur?: number) { overlay.set(color, amount, dur); },
  };
  c.settings.fov.subscribe(v => { camera.fov = v; camera.updateProjectionMatrix(); }); e.setQuality(q); return e;
}
