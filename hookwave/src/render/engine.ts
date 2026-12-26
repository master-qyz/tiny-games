// 渲染引擎：不透明 → 拷贝 → 水与特效 → 后期（HDR）→ 色调映射 → FXAA → 屏幕。
// 其余模块只通过 Engine 接口与 U 交互；内部实现可替换，接口不可破坏。
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { LAYER, MAX_LIGHTS, QUALITY, U, type Quality } from './shared';
import { VS_QUAD as FS, createFinal, type FinalPass } from './post/final';
import type { QualityLevel } from '../core/types';

export interface FrameInfo { t: number; dt: number; camera: THREE.PerspectiveCamera; frame: number }
export interface PostCtx { src: THREE.WebGLRenderTarget; dst: THREE.WebGLRenderTarget; depth: THREE.DepthTexture; quad: FullScreenQuad; frame: FrameInfo }
/** beat：0 不跟拍，1..4 跟 uBeat 的第几个频段；k 为总开关 0..1；prio 越大越优先（钓手身边的灯给 2） */
export interface LocalLight { x: number; y: number; z: number; r: number; col: [number, number, number]; k: number; beat?: 0 | 1 | 2 | 3 | 4; prio?: number }
export interface LightPool { readonly all: ReadonlySet<LocalLight>; add(l: Partial<LocalLight> & { x: number; y: number; z: number; r: number; col: [number, number, number] }): LocalLight; remove(l: LocalLight): void }
export interface Engine {
  renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; q: Quality;
  sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight;
  /** 全场仅有的两盏点光，常驻、平时 intensity=0。任何模块不得自行 new Light（会触发全场重编译），要照明就借这两盏或用自发光 */
  points: [THREE.PointLight, THREE.PointLight];
  /** 局部灯池：登记的灯不限量，每帧按亮度与距离挑最要紧的给着色器。改返回对象的字段即可移动、变色、熄灭 */
  lights: LightPool;
  /** 唯一时钟（秒），恒等于 U.uTime 与 FrameInfo.t；可写（开发页定格用） */
  time: number;
  /** 次序表见 ARCHITECTURE「一帧的次序」。order<0 在相机矩阵写入 U 之前（逻辑与镜头），≥0 在之后（FFT、环境贴图等 GPU 预计算） */
  addPre(order: number, f: (f: FrameInfo) => void): () => void;
  /** f 把结果写进 c.dst；若只读不写（例如只生成泛光贴图）返回 false，下一道继续用同一张 src，省一次全屏往返 */
  addPost(order: number, f: (c: PostCtx) => void | false, enabled?: () => boolean): () => void;
  /** 末道合成的参数：曝光、调色、泛光贴图、特写效果。由天空模块驱动 */
  final: FinalPass;
  /** 阴影关注点与半径 */
  setShadowFocus(x: number, y: number, z: number, r: number): void;
  setQuality(l: QualityLevel): void; /** 返回注销函数 */ onQuality(f: (q: Quality) => void): () => void;
  resize(w: number, h: number): void;
  /** 动态分辨率倍率 0.5..1 */
  renderScale: number;
  render(dt: number): void;
  dispose(): void;
}

export function createEngine(canvas: HTMLCanvasElement, level: QualityLevel = 'high'): Engine {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false });
  renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.autoClear = false; renderer.info.autoReset = false;
  renderer.shadowMap.type = THREE.PCFShadowMap; renderer.debug.checkShaderErrors = !import.meta.env?.PROD; /* 取编译日志会逼着驱动当场编完，正式版不取 */
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.1, 20000);
  camera.position.set(0, 6, 20);
  const sun = new THREE.DirectionalLight(0xffffff, 3), hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
  const points: [THREE.PointLight, THREE.PointLight] = [new THREE.PointLight(0xffffff, 0, 60, 1.8), new THREE.PointLight(0xffffff, 0, 60, 1.8)];
  for (const l of [sun, hemi, ...points]) l.layers.enableAll(); // three 收集灯光时按图层过滤，不开全层则水面与特效层全黑
  scene.add(sun, sun.target, hemi, ...points); scene.matrixWorldAutoUpdate = false;
  const pres: { o: number; f: (f: FrameInfo) => void }[] = [], posts: { o: number; f: (c: PostCtx) => void | false; on?: () => boolean }[] = [], qcbs: ((q: Quality) => void)[] = [];
  const quad = new FullScreenQuad();
  let q = QUALITY[level], W = 1, H = 1, scale = 1, frame = 0, t = 0; /** 尺寸变了只记账，下一帧画之前才真改：改画布大小会清空画布，画完再改就黑着上屏一帧 */ let stale = true;
  let rtA!: THREE.WebGLRenderTarget, rtB!: THREE.WebGLRenderTarget, p0!: THREE.WebGLRenderTarget, p1!: THREE.WebGLRenderTarget, ldr!: THREE.WebGLRenderTarget;
  const fxaa = new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.clone(FXAAShader.uniforms), vertexShader: FXAAShader.vertexShader, fragmentShader: FXAAShader.fragmentShader.replace('_SubpixelBlending = 1.0', '_SubpixelBlending = 0.45'), depthTest: false, depthWrite: false });
  const focus = { x: 0, y: 0, z: 0, r: 60 };
  const blit = new THREE.ShaderMaterial({ uniforms: { a: { value: null }, d: { value: null } }, vertexShader: FS, fragmentShader: 'varying vec2 vUv; uniform sampler2D a, d; void main(){ vec4 c = texture2D(a, vUv); if (!(c.r + c.g + c.b < 1e5)) c = vec4(0.0, 0.0, 0.0, 1.0); /* 一个坏像素会被泛光扩成一团 */ gl_FragColor = c; gl_FragDepth = texture2D(d, vUv).r; }', depthWrite: true, depthTest: false });
  const final = createFinal();
  const alloc = () => {
    stale = false; for (const r of [rtA, rtB, p0, p1, ldr]) r?.dispose();
    const pr = Math.min(globalThis.devicePixelRatio || 1, q.pixelRatio) * scale, w = Math.max(2, Math.round(W * pr)), h = Math.max(2, Math.round(H * pr));
    renderer.setPixelRatio(1); renderer.setSize(w, h, false);
    const o = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, colorSpace: THREE.LinearSRGBColorSpace, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter } as const;
    const dt = () => { const d = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); d.minFilter = d.magFilter = THREE.NearestFilter; return d; };
    rtA = new THREE.WebGLRenderTarget(w, h, { ...o, depthTexture: dt() });
    rtB = new THREE.WebGLRenderTarget(w, h, { ...o, depthTexture: dt() });
    p0 = new THREE.WebGLRenderTarget(w, h, { ...o, depthBuffer: false }); p1 = p0.clone();
    ldr = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, colorSpace: THREE.LinearSRGBColorSpace });
    fxaa.uniforms.resolution!.value.set(1 / w, 1 / h);
    U.uRes.value.set(w, h);
  };
  // 阴影稳定：半径按 1.25 倍分级、光向按 0.2° 分级、焦点按纹素取整，三者任一连续变化都会让阴影边爬行
  const sDir = new THREE.Vector3(0, 1, 0), sx = new THREE.Vector3(), sy = new THREE.Vector3(); let sR = 0;
  const placeSun = () => {
    const d = U.uSunDir.value; if (sDir.dot(d) < 0.999994) sDir.copy(d);
    const lv = Math.log(focus.r) / Math.log(1.25); if (!sR || focus.r > sR || focus.r < sR / 1.6) sR = 1.25 ** Math.ceil(lv);
    const texel = (2 * sR) / (q.shadow || 1024);
    sx.set(sDir.z, 0, -sDir.x); if (sx.lengthSq() < 1e-6) sx.set(1, 0, 0); sx.normalize(); sy.crossVectors(sDir, sx);
    const F = sun.target.position.set(focus.x, focus.y, focus.z), a = F.dot(sx), b = F.dot(sy);
    F.addScaledVector(sx, Math.round(a / texel) * texel - a).addScaledVector(sy, Math.round(b / texel) * texel - b);
    sun.position.copy(F).addScaledVector(sDir, sR * 3); sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
    const c = U.uSunCol.value; sun.color.setRGB(c.x, c.y, c.z); sun.intensity = 1;
    const sc = sun.shadow.camera; if (sc.right !== sR || sun.shadow.normalBias !== texel * 1.4) { sc.left = sc.bottom = -sR; sc.right = sc.top = sR; sc.near = 0.5; sc.far = sR * 5; sc.updateProjectionMatrix(); sun.shadow.normalBias = texel * 1.4; sun.shadow.bias = -0.35 * texel / (sR * 5); }
  };
  const applyQ = () => { renderer.shadowMap.enabled = q.shadow > 0; sun.castShadow = q.shadow > 0; if (q.shadow) { sun.shadow.mapSize.set(q.shadow, q.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; } sun.shadow.radius = 2.2; };
  applyQ();
  const lit = new Set<LocalLight>(), rank: { l: LocalLight; w: number }[] = [];
  const lights: LightPool = { all: lit, add(l) { const x: LocalLight = { k: 1, beat: 0, prio: 1, ...l }; lit.add(x); return x; }, remove(l) { lit.delete(l); } };
  const pickLights = () => {
    rank.length = 0; const c = U.uCam.value; for (const l of lit) { if (l.k <= 0) continue; const d = Math.hypot(l.x - c.x, l.y - c.y, l.z - c.z), w = ((l.prio ?? 1) * l.k * (l.col[0] + l.col[1] + l.col[2]) * l.r) / (l.r + Math.max(0, d - l.r)) ** 2; rank.push({ l, w }); }
    rank.sort((a, b) => b.w - a.w); const n = Math.min(MAX_LIGHTS, rank.length); U.uLightN.value = n; for (let i = 0; i < n; i++) { const l = rank[i]!.l; U.uLightPos.value[i]!.set(l.x, l.y, l.z, l.r); U.uLightCol.value[i]!.set(l.col[0] * l.k, l.col[1] * l.k, l.col[2] * l.k, l.beat ?? 0); }
  };
  const e: Engine = {
    lights, renderer, scene, camera, final, get q() { return q; }, sun, hemi, points, get time() { return t; }, set time(v) { t = v; },
    addPre(o, f) { const it = { o, f }; pres.push(it); pres.sort((a, b) => a.o - b.o); return () => { pres.splice(pres.indexOf(it), 1); }; },
    addPost(o, f, on) { const it = { o, f, on }; posts.push(it); posts.sort((a, b) => a.o - b.o); return () => { posts.splice(posts.indexOf(it), 1); }; },
    setShadowFocus(x, y, z, r) { Object.assign(focus, { x, y, z, r }); },
    setQuality(l) { q = QUALITY[l]; applyQ(); stale = true; for (const f of qcbs) f(q); },
    onQuality(f) { qcbs.push(f); return () => { const i = qcbs.indexOf(f); if (i >= 0) qcbs.splice(i, 1); }; },
    resize(w, h) { W = w; H = h; camera.aspect = w / h; camera.updateProjectionMatrix(); stale = true; },
    get renderScale() { return scale; }, set renderScale(v) { if (Math.abs(v - scale) > 0.02) { scale = v; stale = true; } },
    render(dt) {
      if (stale) alloc(); t += dt; frame++;
      const f: FrameInfo = { t, dt, camera, frame };
      renderer.info.reset(); U.uTime.value = t; U.uFrame.value = frame;
      for (const p of pres) if (p.o < 0) p.f(f);
      scene.updateMatrixWorld(); camera.updateMatrixWorld();
      U.uCam.value.setFromMatrixPosition(camera.matrixWorld); U.uNear.value = camera.near; U.uFar.value = camera.far;
      U.uProj.value.copy(camera.projectionMatrix); U.uInvProj.value.copy(camera.projectionMatrixInverse); U.uView.value.copy(camera.matrixWorldInverse); U.uInvView.value.copy(camera.matrixWorld);
      placeSun(); pickLights();
      hemi.color.setRGB(U.uSkyAmb.value.x, U.uSkyAmb.value.y, U.uSkyAmb.value.z); hemi.groundColor.setRGB(U.uGndAmb.value.x, U.uGndAmb.value.y, U.uGndAmb.value.z); hemi.intensity = scene.environment ? 0 : Math.PI; // uSkyAmb 是平均辐亮度，半球光要的是辐照度；有环境贴图时不再重复计算
      for (const p of pres) if (p.o >= 0) p.f(f);
      camera.layers.set(LAYER.WORLD); renderer.setRenderTarget(rtA); renderer.clear(); renderer.render(scene, camera);
      U.uSceneCol.value = rtA.texture; U.uSceneDepth.value = rtA.depthTexture;
      renderer.setRenderTarget(rtB); blit.uniforms.a!.value = rtA.texture; blit.uniforms.d!.value = rtA.depthTexture; blit.depthFunc = THREE.AlwaysDepth; blit.depthTest = true; quad.material = blit; quad.render(renderer);
      const bg = scene.background, sh = renderer.shadowMap.autoUpdate; scene.background = null; renderer.shadowMap.autoUpdate = false;
      camera.layers.set(LAYER.WATER); renderer.render(scene, camera); camera.layers.set(LAYER.FX); renderer.render(scene, camera);
      scene.background = bg; renderer.shadowMap.autoUpdate = sh; camera.layers.enableAll();
      let src = rtB, dst = p0;
      for (const p of posts) { if (p.on && !p.on()) continue; if (p.f({ src, dst, depth: rtB.depthTexture!, quad, frame: f }) === false) continue; src = dst; dst = src === p0 ? p1 : p0; }
      renderer.setRenderTarget(ldr); final.mat.uniforms.a!.value = src.texture; final.sync(U.uRes.value.x, U.uRes.value.y, frame); quad.material = final.mat; quad.render(renderer);
      renderer.setRenderTarget(null); fxaa.uniforms.tDiffuse!.value = ldr.texture; quad.material = fxaa; quad.render(renderer);
    },
    dispose() { for (const r of [rtA, rtB, p0, p1, ldr]) r?.dispose(); renderer.dispose(); },
  };
  return e;
}
