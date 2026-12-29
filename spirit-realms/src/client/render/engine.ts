/** 渲染引擎：画质分级、动态分辨率、辉光后期、镜头震动、全屏染色、上下文丢失恢复。 */
import * as THREE from 'three';
import { clamp } from '../../shared/math';
import { GLOW, Glow } from './glow';
import { EXPOSURE, LUX, SEE, see } from './world/shading';
import type { Ctx, Engine } from '../contract';

export type Quality = 'low' | 'mid' | 'high';
/** 各档每 CSS 像素画几个点。手机屏密，流畅档也从 1.5 起步，免得发糊；带不动时由 AutoRes 往下降 */
const PR: Record<Quality, number> = { low: typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches ? 1.5 : 1, mid: 1.5, high: 2 };
const TRI = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); return g; };
const VS = 'varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4( position.xy, 0., 1. ); }';
const pass = (fs: string, uniforms: Record<string, THREE.IUniform>, o: THREE.ShaderMaterialParameters = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...o });

/** 辉光后期（仅高画质）：HDR 场景 → 5 级降采样 → 逐级上采样 → 合成（辉光、向阳光束、暗角）并做色调映射；不另加全屏 pass */
class Post {
  rt: THREE.WebGLRenderTarget; private mips: THREE.WebGLRenderTarget[] = []; private quad = new THREE.Mesh(TRI()); private scene = new THREE.Scene(); private cam = new THREE.Camera();
  private src = { value: null as THREE.Texture | null }; private px = { value: new THREE.Vector2() };
  private down = pass(`varying vec2 vUv; uniform sampler2D src; uniform vec2 px; uniform float first;
    vec3 s(vec2 o){ vec3 c = min( texture2D( src, vUv + o * px ).rgb, vec3( 12. ) ); if( first > .5 ){ float l = max( c.r, max( c.g, c.b ) ); c *= smoothstep( .95, 1.9, l ); } return c; }
    void main(){ gl_FragColor = vec4( s( vec2( 0. ) ) * .25 + ( s( vec2( -1., -1. ) ) + s( vec2( 1., -1. ) ) + s( vec2( -1., 1. ) ) + s( vec2( 1., 1. ) ) ) * .1875, 1. ); }`, { src: this.src, px: this.px, first: { value: 0 } });
  private up = pass(`varying vec2 vUv; uniform sampler2D src; uniform vec2 px; void main(){ vec3 c = texture2D( src, vUv ).rgb * .25; for( int i = 0; i < 4; i++ ){ float a = float( i ) * 1.5708; vec2 d = vec2( cos( a ), sin( a ) ); c += texture2D( src, vUv + d * px * 1.2 ).rgb * .125 + texture2D( src, vUv + vec2( d.x - d.y, d.x + d.y ) * px ).rgb * .0625; } gl_FragColor = vec4( c * .85, 1. ); }`, { src: this.src, px: this.px }, { blending: THREE.AdditiveBlending, transparent: true });
  private mix = pass(`varying vec2 vUv; uniform sampler2D src, bloom; uniform vec3 sun; uniform vec3 ray; void main(){ vec3 b = texture2D( bloom, vUv ).rgb, c = texture2D( src, vUv ).rgb + b * .4;
    if( sun.z > .01 ){ vec2 d = ( sun.xy - vUv ) / 12.; float j = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ), g = 0., w = 1.; vec2 p = vUv + d * j; for( int i = 0; i < 11; i++ ){ p += d; vec3 s = texture2D( bloom, p ).rgb; g += min( s.g, 2.5 ) * w; w *= .9; } c += ray * g * .055 * sun.z * smoothstep( 1.3, .1, length( ( sun.xy - vUv ) * vec2( 1.5, 1. ) ) ); }
    vec2 q = vUv - .5; float v = smoothstep( .12, .62, dot( q, q ) * ( 1. + .4 * step( q.y, 0. ) ) ); c *= mix( vec3( 1. ), vec3( .72, .79, .86 ), v ); gl_FragColor = vec4( c, 1. );
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`, { src: this.src, bloom: { value: null }, sun: { value: new THREE.Vector3() }, ray: LUX.srFogS }, { toneMapped: true }); private p = new THREE.Vector3();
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
    // 太阳在镜头前方时，把它在屏幕上的位置交给合成片段，沿途取辉光得到光束
    const L = LUX.srSun.value, s = this.mix.uniforms.sun.value as THREE.Vector3, p = this.p.set(L.x, L.y, L.z).transformDirection(cam.matrixWorldInverse), f = -p.z; if (f > 0.05) { p.multiplyScalar(100).applyMatrix4(cam.projectionMatrix); s.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5, clamp(f * 2 - 0.4, 0, 1) * clamp(L.w * 2, 0, 1)); } else s.z = 0;
    this.mix.uniforms.bloom.value = M[0].texture; this.blit(r, this.mix, this.rt, null);
  }
  dispose() { this.rt.dispose(); this.mips.forEach(m => m.dispose()); this.quad.geometry.dispose(); this.down.dispose(); this.up.dispose(); this.mix.dispose(); }
}

/** 全屏染色：edge=边缘脉冲(受击/治疗)，tone=整屏色调(秘境/头一回化形)，veil=换世界时盖住画面的墨幕 */
class Overlay {
  private m = pass(`varying vec2 vUv; uniform vec4 edge, tone; uniform float t, veil;
    void main(){ vec2 q = ( vUv - .5 ) * 2.; float d = dot( q * q, q * q ); float v = smoothstep( .18, 1.5, d + .06 * sin( q.x * 9. + t * 3. ) * sin( q.y * 7. - t * 2. ) );
      float a = edge.a * ( v * .92 + .06 ), b = tone.a * ( .55 + .45 * smoothstep( 0., 1.6, dot( q, q ) ) ); float o = a + b * ( 1. - a ); vec3 c = ( edge.rgb * a + tone.rgb * b * ( 1. - a ) ) / max( o, 1e-4 ); float k = veil * veil * ( 3. - 2. * veil ), n = k + o * ( 1. - k ); gl_FragColor = vec4( mix( c, vec3( .051, .122, .129 ) * ( 1. - .2 * smoothstep( .2, 1.6, dot( q, q ) ) ), k / max( n, 1e-4 ) ), n ); }`,
    { edge: { value: new THREE.Vector4(1, 1, 1, 0) }, tone: { value: new THREE.Vector4(1, 1, 1, 0) }, t: { value: 0 }, veil: { value: 1 } }, { transparent: true });
  private scene = new THREE.Scene(); private cam = new THREE.Camera(); private c = new THREE.Color(); private left = 0; private dur = 1; private amt = 0; private toneTo = 0; /** 墨幕当前值与目标 */ veil = 1; veilTo = 0;
  constructor() { const q = new THREE.Mesh(TRI(), this.m); q.frustumCulled = false; this.scene.add(q); }
  set(color: string | null, amount: number, dur?: number) {
    const u = this.m.uniforms; if (color === null) { this.toneTo = 0; if (dur === undefined) this.left = 0; return; } this.c.set(color).convertLinearToSRGB();
    if (dur !== undefined) { const e = u.edge.value as THREE.Vector4; e.set(this.c.r, this.c.g, this.c.b, e.w); this.left = this.dur = Math.max(0.05, dur); this.amt = Math.min(1, amount); }
    else { const v = u.tone.value as THREE.Vector4; v.set(this.c.r, this.c.g, this.c.b, v.w); this.toneTo = Math.min(0.8, amount); }
  }
  render(r: THREE.WebGLRenderer, dt: number, t: number) {
    const e = this.m.uniforms.edge.value as THREE.Vector4, v = this.m.uniforms.tone.value as THREE.Vector4; this.left = Math.max(0, this.left - dt); const k = this.left / this.dur; e.w = this.amt * k * k * (3 - 2 * k); v.w += (this.toneTo - v.w) * Math.min(1, dt * 4);
    this.veil += clamp(this.veilTo - this.veil, -dt / 0.55, dt / 0.22); this.m.uniforms.veil.value = this.veil;
    if (e.w < 0.004 && v.w < 0.004 && this.veil < 0.004) return; this.m.uniforms.t.value = t; const a = r.autoClear; r.autoClear = false; r.render(this.scene, this.cam); r.autoClear = a;
  }
}

/**
 * 动态分辨率：每 1.5 秒看一次帧率，持续低于 40 就降内部分辨率（最低 0.6 倍），流畅后逐级升回。
 * 降了两级帧率仍没起色，说明瓶颈不在填充率（主线程吃紧、或屏幕本身只刷 30 帧），恢复清晰度并停手一段时间，免得白白变糊。
 * 不来回抖：记住哪一级撑不住，一分钟内不再试，再试再败就加倍久(最长六分钟)；打斗中(busy)掉的不算撑不住，但一场架里要慢十倍才升，免得忽清忽糊，打完一步还原到开打前。
 */
export class AutoRes {
  scale = 1; private acc = 0; private n = 0; private good = 0; private peak = 0; private hold = 0; private lock = 15; private tries = 0; private from = 1; private base = 0;
  /** 撑不住的倍率、还要几轮才可再试、下次败了记几轮；since=升级后过了几轮；home=开打前的倍率 */
  private bad = 2; private ban = 0; private next = 40; private since = 99; private home = 0;
  /** 降分辨率救不了的慢(主线程吃紧、屏幕只刷 30 帧)：这时特效也不必白白减去 */
  get futile() { return this.hold > 0; }
  /** 载入、切后台时不计入 */
  skip() { this.acc = this.n = 0; }
  reset() { Object.assign(this, new AutoRes()); }
  /** dt 本帧间隔，busy=正打得热闹。返回 true 表示 scale 有变 */
  step(dt: number, busy = false): boolean {
    if (dt > 0.4) { this.skip(); return false; } this.acc += dt; this.n++; if (this.acc < 1.5) return false; const f = this.n / this.acc, s = this.scale; this.skip(); this.peak = Math.max(f, this.peak * 0.998); if (this.hold > 0) { this.hold--; return false; }
    if (!busy && this.ban > 0) this.ban--; if (++this.since === 8 && s > this.bad - 0.01) { this.bad = 2; this.next = Math.max(40, this.next / 2); }
    if (f < 40) {
      this.good = 0; if (!this.tries || f > this.base * 1.12) { this.tries = 0; this.from = s; this.base = f; }
      if (this.tries >= 2 || (this.tries && s <= 0.6)) { this.tries = 0; this.hold = this.lock = Math.min(240, this.lock * 2); this.scale = this.from; return s !== this.from; }
      if (s <= 0.6) return false; const slip = this.since < 8;
      if (busy) this.home = Math.max(this.home, s); else { this.home = 0; if (!this.tries) { this.bad = s; if (slip) this.next = Math.min(240, this.next * 2); this.ban = this.next; } }
      this.since = 99; this.tries++; this.scale = Math.max(0.6, +(s - (f < 33 && !slip ? 0.2 : 0.1)).toFixed(2)); return true;
    }
    this.tries = 0; if (s >= 1 || f <= Math.max(46, Math.min(56, this.peak * 0.94))) { this.good = 0; return false; }
    const up = !busy && this.home > s ? this.home : Math.min(1, +(s + 0.1).toFixed(2)); if (this.ban > 0 && up > this.bad - 0.01) { this.good = 0; return false; }
    if ((this.good += busy ? 0.1 : 1) < 3) return false; this.good = this.since = 0; if (!busy) this.home = 0; this.scale = up; return true;
  }
}

export function createEngine(c: Ctx, canvas: HTMLCanvasElement): Engine & { quality: Quality; autoRes: boolean; pixelScale: number; veil(on: boolean, now?: boolean): void; readonly veiled: boolean; warm(): Promise<void> } {
  let q: Quality = c.settings.quality.value, lost = false, scale = 1, post: Post | null = null, w = 1, h = 1;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: q !== 'low', powerPreference: 'high-performance', stencil: false });
  renderer.toneMapping = THREE.CustomToneMapping; renderer.toneMappingExposure = EXPOSURE; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.setClearColor('#0d1a1c'); renderer.info.autoReset = false; renderer.debug.checkShaderErrors = import.meta.env.DEV;   /* 逐个查着色器报错要停下来等显卡，正式版不查 */
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(c.settings.fov.value, 1, 0.12, 2600), overlay = new Overlay(), glow = new Glow(); scene.add(glow.group); camera.position.set(0, 20, 30); camera.lookAt(0, 0, 0);
  const hdr = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; c.ui?.toast?.('图形设备暂时离线，正在恢复画面…', 'bad'); });
  canvas.addEventListener('webglcontextrestored', () => { lost = false; e.resize(); c.ui?.toast?.('画面已恢复', 'good'); });
  const auto = new AutoRes(); const adapt = (dt: number) => { if (!e.autoRes || document.hidden || overlay.veil > 0.01 || e.spare?.()) return auto.skip(); if (auto.step(dt, !!e.busy?.())) { scale = auto.scale; apply(); } };
  const apply = () => { renderer.setPixelRatio(Math.min(devicePixelRatio || 1, PR[q]) * scale); renderer.setSize(w, h, false); if (post) { const s = renderer.getDrawingBufferSize(tmp2); post.size(s.x, s.y); } };
  /**
   * 彩排：compile() 只管得到材质本身，影子的深度着色器、后期各道、贴图与几何的上传都要等真画一次才发生。
   * 于是把整个场景(连同留底组、镜头外的)照正式流程画一遍，只是剪裁到角上两个像素；随后立刻照常补画一帧，画面上看不出来。
   */
  const rehearse = () => {
    if (lost) return; const g = scene.getObjectByName('understudies'), cut: THREE.Object3D[] = [], r = renderer; scene.traverse(o => { if (o.frustumCulled) { o.frustumCulled = false; cut.push(o); } }); if (g) g.visible = true;
    r.getDrawingBufferSize(tmp2); const k = r.getPixelRatio(); r.setScissorTest(true); r.setScissor(0, 0, 2 / k, 2 / k); if (post) { post.rt.scissorTest = true; post.rt.scissor.set(0, 0, 2, 2); }
    try { glow.draw(r, scene, camera, true); if (post) post.render(r, scene, camera); else { r.setRenderTarget(null); r.render(scene, camera); } } catch (x) { console.warn('[engine] rehearse', x); }
    /* 贴图：藏着没画的(空的粒子批、还没开口的字幕)也先传上去 */ const up = (t: unknown) => { const x = t as THREE.Texture | null; if (x?.isTexture && x.version > 0 && x.image && !(x as { isRenderTargetTexture?: boolean }).isRenderTargetTexture) r.initTexture(x); }; const seen = new Set<THREE.Material>();
    scene.traverse(o => { const m = (o as THREE.Mesh).material; if (m) for (const x of Array.isArray(m) ? m : [m]) if (!seen.has(x)) { seen.add(x); const u = (r.properties.get(x) as { uniforms?: Record<string, THREE.IUniform> }).uniforms; for (const k in u) up(u[k]?.value); } });
    if (g) g.visible = false; for (const o of cut) o.frustumCulled = true; r.setScissorTest(false); if (post) { post.rt.scissorTest = false; post.rt.scissor.set(0, 0, post.rt.width, post.rt.height); } r.setRenderTarget(null); auto.skip(); e.render(0);
  };
  const tmp2 = new THREE.Vector2(), p0 = new THREE.Vector3(), q0 = new THREE.Quaternion(), off = new THREE.Vector3(), roll = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1); let trauma = 0;
  const e = {
    renderer, scene, camera, time: { value: 0 }, get quality() { return q; }, get pixelScale() { return scale; }, autoRes: !navigator.webdriver, /** 特效还有余量可减时返回 true：先减特效，减到底才降分辨率 */ spare: undefined as (() => boolean) | undefined, /** 场上正打得热闹 */ busy: undefined as (() => boolean) | undefined, get futile() { return auto.futile; },
    render(dt: number) {
      if (lost) return; adapt(dt); renderer.info.reset(); const t = e.time.value; trauma = Math.max(0, trauma - dt * 1.7); const s = c.settings.shake.value ? trauma * trauma : 0;
      if (s > 1e-4) { p0.copy(camera.position); q0.copy(camera.quaternion); off.set(Math.sin(t * 61) + Math.sin(t * 37.3), Math.sin(t * 53.7 + 1) + Math.sin(t * 41.1), 0).multiplyScalar(0.24 * s).applyQuaternion(camera.quaternion); camera.position.add(off); camera.quaternion.multiply(roll.setFromAxisAngle(Z, Math.sin(t * 47) * 0.035 * s)); }
      const dark = overlay.veil > 0.999 && overlay.veilTo; if (!dark) glow.draw(renderer, scene, camera); SEE.uSee.value.w = see.on ? 1 : 0;
      if (dark) { renderer.setRenderTarget(null); renderer.clear(); } else if (post) post.render(renderer, scene, camera); else { renderer.setRenderTarget(null); renderer.render(scene, camera); }
      if (s > 1e-4) { camera.position.copy(p0); camera.quaternion.copy(q0); } overlay.render(renderer, dt, t);
    },
    resize() { w = Math.max(1, canvas.clientWidth || innerWidth); h = Math.max(1, canvas.clientHeight || innerHeight); camera.aspect = w / h; camera.updateProjectionMatrix(); apply(); },
    setQuality(v: Quality) { q = v; renderer.shadowMap.enabled = q !== 'low'; const want = q === 'high' && hdr; if (want && !post) post = new Post(2, 2); else if (!want && post) { post.dispose(); post = null; renderer.setRenderTarget(null); } scale = 1; auto.reset(); e.resize(); },
    /** 换世界时的墨幕：盖住后不再绘制场景，装好、着色器编译完再揭开 */
    veil(on: boolean, now = false) { overlay.veilTo = on ? 1 : 0; if (now) overlay.veil = overlay.veilTo; }, get veiled() { return overlay.veil > 0.999; },
    /** 预编译当前场景的着色器（支持并行编译的显卡驱动上不占主线程，最多等 5 秒），再照真场景彩排一帧 */
    warm() { if (lost) return Promise.resolve(); renderer.setRenderTarget(post ? post.rt : null); const own: [THREE.Mesh, THREE.Material | THREE.Material[]][] = []; scene.traverse(o => { if (o.layers.mask === 1 << GLOW) { own.push([o as THREE.Mesh, (o as THREE.Mesh).material]); (o as unknown as { material?: unknown }).material = undefined; } }); /* 光料只在小画布里用，照主画面的条件编一份是白费 */ let p: Promise<unknown>; try { if (renderer.extensions.has('KHR_parallel_shader_compile')) p = renderer.compileAsync(scene, camera); else { renderer.compile(scene, camera); p = Promise.resolve(); } /* 没有并行编译扩展时两者等价，前者还会往控制台报一条警告 */ } catch (x) { console.warn('[engine] warm', x); p = Promise.resolve(); } for (const [m, x] of own) m.material = x; renderer.setRenderTarget(null); return Promise.race([p, new Promise(r => setTimeout(r, 5000))]).then(rehearse); },
    shake(power: number) { trauma = Math.min(1, trauma + Math.max(0, power) * 0.75); }, tint(color: string | null, amount: number, dur?: number) { overlay.set(color, amount, dur); },
  };
  c.settings.fov.subscribe(v => { camera.fov = v; camera.updateProjectionMatrix(); }); e.setQuality(q); return e;
}
