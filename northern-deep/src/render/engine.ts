// 渲染引擎：不透明 → 拷贝 → 水与特效 → 后期（HDR）→ 色调映射 → FXAA → 屏幕。
// 其余模块只通过 Engine 接口与 U 交互；内部实现可替换，接口不可破坏。
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { LAYER, QUALITY, U, type Quality } from './shared';
import type { QualityLevel } from '../core/types';

export interface FrameInfo { t: number; dt: number; camera: THREE.PerspectiveCamera; frame: number }
export interface PostCtx { src: THREE.WebGLRenderTarget; dst: THREE.WebGLRenderTarget; depth: THREE.DepthTexture; quad: FullScreenQuad; frame: FrameInfo }
export interface Engine {
  renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; q: Quality;
  sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight;
  /** 全场仅有的两盏点光，常驻、平时 intensity=0。任何模块不得自行 new Light（会触发全场重编译），要照明就借这两盏或用自发光 */
  points: [THREE.PointLight, THREE.PointLight];
  /** 唯一时钟（秒），恒等于 U.uTime 与 FrameInfo.t；可写（开发页定格用） */
  time: number;
  /** 次序表见 ARCHITECTURE「一帧的次序」。order<0 在相机矩阵写入 U 之前（逻辑与镜头），≥0 在之后（FFT、环境贴图等 GPU 预计算） */
  addPre(order: number, f: (f: FrameInfo) => void): () => void;
  addPost(order: number, f: (c: PostCtx) => void, enabled?: () => boolean): () => void;
  /** 阴影关注点与半径 */
  setShadowFocus(x: number, y: number, z: number, r: number): void;
  setQuality(l: QualityLevel): void; onQuality(f: (q: Quality) => void): void;
  resize(w: number, h: number): void;
  /** 动态分辨率倍率 0.5..1 */
  renderScale: number;
  render(dt: number): void;
  dispose(): void;
}

const FS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
export function createEngine(canvas: HTMLCanvasElement, level: QualityLevel = 'high'): Engine {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false });
  renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.autoClear = false; renderer.info.autoReset = false;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.1, 20000);
  camera.position.set(0, 6, 20);
  const sun = new THREE.DirectionalLight(0xffffff, 3), hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
  const points: [THREE.PointLight, THREE.PointLight] = [new THREE.PointLight(0xffffff, 0, 60, 1.8), new THREE.PointLight(0xffffff, 0, 60, 1.8)];
  for (const l of [sun, hemi, ...points]) l.layers.enableAll(); // three 收集灯光时按图层过滤，不开全层则水面与特效层全黑
  scene.add(sun, sun.target, hemi, ...points); scene.matrixWorldAutoUpdate = false;
  const pres: { o: number; f: (f: FrameInfo) => void }[] = [], posts: { o: number; f: (c: PostCtx) => void; on?: () => boolean }[] = [], qcbs: ((q: Quality) => void)[] = [];
  const quad = new FullScreenQuad();
  let q = QUALITY[level], W = 1, H = 1, scale = 1, frame = 0, t = 0;
  let rtA!: THREE.WebGLRenderTarget, rtB!: THREE.WebGLRenderTarget, p0!: THREE.WebGLRenderTarget, p1!: THREE.WebGLRenderTarget, ldr!: THREE.WebGLRenderTarget;
  const fxaa = new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.clone(FXAAShader.uniforms), vertexShader: FXAAShader.vertexShader, fragmentShader: FXAAShader.fragmentShader, depthTest: false, depthWrite: false });
  const focus = { x: 0, y: 0, z: 0, r: 60 };
  const blit = new THREE.ShaderMaterial({ uniforms: { a: { value: null }, d: { value: null } }, vertexShader: FS, fragmentShader: 'varying vec2 vUv; uniform sampler2D a, d; void main(){ gl_FragColor = texture2D(a, vUv); gl_FragDepth = texture2D(d, vUv).r; }', depthWrite: true, depthTest: false });
  const final = new THREE.ShaderMaterial({
    uniforms: { a: { value: null } }, vertexShader: FS, depthTest: false, depthWrite: false,
    fragmentShader: `varying vec2 vUv; uniform sampler2D a;
    vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0); }
    void main(){ vec3 c = aces(texture2D(a, vUv).rgb); c = mix(c*12.92, 1.055*pow(c, vec3(1.0/2.4))-0.055, step(0.0031308, c)); gl_FragColor = vec4(c, 1.0); }`,
  });
  const alloc = () => {
    for (const r of [rtA, rtB, p0, p1, ldr]) r?.dispose();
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
  const applyQ = () => { renderer.shadowMap.enabled = q.shadow > 0; sun.castShadow = q.shadow > 0; if (q.shadow) { sun.shadow.mapSize.set(q.shadow, q.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; } sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.4; };
  applyQ();
  const e: Engine = {
    renderer, scene, camera, get q() { return q; }, sun, hemi, points, get time() { return t; }, set time(v) { t = v; },
    addPre(o, f) { const it = { o, f }; pres.push(it); pres.sort((a, b) => a.o - b.o); return () => { pres.splice(pres.indexOf(it), 1); }; },
    addPost(o, f, on) { const it = { o, f, on }; posts.push(it); posts.sort((a, b) => a.o - b.o); return () => { posts.splice(posts.indexOf(it), 1); }; },
    setShadowFocus(x, y, z, r) { Object.assign(focus, { x, y, z, r }); },
    setQuality(l) { q = QUALITY[l]; applyQ(); alloc(); for (const f of qcbs) f(q); },
    onQuality(f) { qcbs.push(f); },
    resize(w, h) { W = w; H = h; camera.aspect = w / h; camera.updateProjectionMatrix(); alloc(); },
    get renderScale() { return scale; }, set renderScale(v) { if (Math.abs(v - scale) > 0.02) { scale = v; alloc(); } },
    render(dt) {
      t += dt; frame++;
      const f: FrameInfo = { t, dt, camera, frame };
      renderer.info.reset(); U.uTime.value = t;
      for (const p of pres) if (p.o < 0) p.f(f);
      scene.updateMatrixWorld(); camera.updateMatrixWorld();
      U.uCam.value.setFromMatrixPosition(camera.matrixWorld); U.uNear.value = camera.near; U.uFar.value = camera.far;
      U.uProj.value.copy(camera.projectionMatrix); U.uInvProj.value.copy(camera.projectionMatrixInverse); U.uView.value.copy(camera.matrixWorldInverse); U.uInvView.value.copy(camera.matrixWorld);
      const sd = U.uSunDir.value; sun.target.position.set(focus.x, focus.y, focus.z); sun.position.copy(sun.target.position).addScaledVector(sd, focus.r * 4); sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
      sun.color.setRGB(U.uSunCol.value.x, U.uSunCol.value.y, U.uSunCol.value.z); sun.intensity = 1;
      const sc = sun.shadow.camera; if (sc.right !== focus.r) { sc.left = sc.bottom = -focus.r; sc.right = sc.top = focus.r; sc.near = 0.5; sc.far = focus.r * 8; sc.updateProjectionMatrix(); }
      hemi.color.setRGB(U.uSkyAmb.value.x, U.uSkyAmb.value.y, U.uSkyAmb.value.z); hemi.groundColor.setRGB(U.uGndAmb.value.x, U.uGndAmb.value.y, U.uGndAmb.value.z); hemi.intensity = scene.environment ? 0 : 1; // 有环境贴图时半球光会重复计算
      for (const p of pres) if (p.o >= 0) p.f(f);
      camera.layers.set(LAYER.WORLD); renderer.setRenderTarget(rtA); renderer.clear(); renderer.render(scene, camera);
      U.uSceneCol.value = rtA.texture; U.uSceneDepth.value = rtA.depthTexture;
      renderer.setRenderTarget(rtB); blit.uniforms.a!.value = rtA.texture; blit.uniforms.d!.value = rtA.depthTexture; blit.depthFunc = THREE.AlwaysDepth; blit.depthTest = true; quad.material = blit; quad.render(renderer);
      const bg = scene.background, sh = renderer.shadowMap.autoUpdate; scene.background = null; renderer.shadowMap.autoUpdate = false;
      camera.layers.set(LAYER.WATER); renderer.render(scene, camera); camera.layers.set(LAYER.FX); renderer.render(scene, camera);
      scene.background = bg; renderer.shadowMap.autoUpdate = sh; camera.layers.enableAll();
      let src = rtB, dst = p0;
      for (const p of posts) { if (p.on && !p.on()) continue; p.f({ src, dst, depth: rtB.depthTexture!, quad, frame: f }); src = dst; dst = src === p0 ? p1 : p0; }
      renderer.setRenderTarget(ldr); final.uniforms.a!.value = src.texture; quad.material = final; quad.render(renderer);
      renderer.setRenderTarget(null); fxaa.uniforms.tDiffuse!.value = ldr.texture; quad.material = fxaa; quad.render(renderer);
    },
    dispose() { for (const r of [rtA, rtB, p0, p1, ldr]) r?.dispose(); renderer.dispose(); },
  };
  return e;
}
