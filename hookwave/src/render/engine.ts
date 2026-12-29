// 渲染引擎：阴影 → 不透明 → 拷贝 → 水与特效 → 后期（内部分辨率）→ TAA 上采样 → 细线 → 泛光 → 色调映射 → 锐化 → 屏幕。
// 内部分辨率 = 输出 × 画质的 upscale × 动态倍率；画布始终是输出尺寸。low 不做 TAA，末道 FXAA 顺带放大。
// 其余模块只通过 Engine 接口与 U 交互；内部实现可替换，接口不可破坏。
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { LAYER, QUALITY, U, type Quality } from './shared';
import { createFinal, type FinalPass } from './post/final';
import { createCsm } from './post/csm';
import { createTaa } from './post/taa';
import { blueNoise } from './post/blue';
import { createAo } from './post/ao';
import { createPlanar, type Planar } from './post/planar';
import type { QualityLevel } from '../core/types';

export interface FrameInfo { t: number; dt: number; camera: THREE.PerspectiveCamera; frame: number }
export interface PostCtx { src: THREE.WebGLRenderTarget; dst: THREE.WebGLRenderTarget; depth: THREE.DepthTexture; quad: FullScreenQuad; frame: FrameInfo }
/** col 是一米处的辐照（线性），路灯 8~20、船灯 5~12、招牌 10~30；beat：0 不跟拍，1..4 跟 uBeat 的第几个频段；k 为总开关 0..1；prio 越大越优先（钓手身边的灯给 2） */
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
  /** f 把结果写进 c.dst；若只读不写（例如只生成泛光贴图）返回 false，下一道继续用同一张 src，省一次全屏往返。order < 30 在上采样之前（内部分辨率，画面带抖动），≥ 30 在之后（输出分辨率；贴在镜头上的水珠必须在这边，否则会被当成世界里的东西拖出影子）；c.depth 始终是内部分辨率，按 uv 取即可 */
  addPost(order: number, f: (c: PostCtx) => void | false, enabled?: () => boolean): () => void;
  /** 末道合成的参数：曝光、调色、泛光贴图、特写效果。由天空模块驱动 */
  final: FinalPass;
  /** 阴影关注点与半径 */
  setShadowFocus(x: number, y: number, z: number, r: number): void;
  setQuality(l: QualityLevel): void; /** 返回注销函数 */ onQuality(f: (q: Quality) => void): () => void;
  resize(w: number, h: number): void;
  /** 动态分辨率倍率 0.5..1，乘在画质自带的 upscale 上，再落到固定几档；两次真正换档至少隔 60 帧 */
  renderScale: number;
  /** 平面反射（neon 与 hush 的海把 on 置 1，离开时置 0）。材质侧见 shared.ts 的 GLSL_PLANAR */ planar: Planar;
  /** 切镜头、瞬移、换海之后叫一声：时间历史清零、阴影各级立刻重画。镜头一帧跳出 5 米或转过 35° 会自动当作切镜头 */
  cut(): void;
  render(dt: number): void;
  dispose(): void;
}

/** 动态分辨率只有这几档：来回小步变会让整屏的锐度跟着呼吸 */
const STEPS = [0.5, 0.58, 0.67, 0.77, 1] as const, HOLD = 60;

export function createEngine(canvas: HTMLCanvasElement, level: QualityLevel = 'high'): Engine {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false }), gl = renderer.getContext() as WebGL2RenderingContext;
  renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.autoClear = false; renderer.info.autoReset = false;
  renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.enabled = false; /* 阴影自己管，见 post/csm.ts */ renderer.debug.checkShaderErrors = !import.meta.env?.PROD; /* 取编译日志会逼着驱动当场编完，正式版不取 */
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.1, 20000);
  camera.position.set(0, 6, 20);
  const sun = new THREE.DirectionalLight(0xffffff, 1), hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
  const points: [THREE.PointLight, THREE.PointLight] = [new THREE.PointLight(0xffffff, 0, 60, 1.8), new THREE.PointLight(0xffffff, 0, 60, 1.8)];
  for (const l of [sun, hemi, ...points]) l.layers.enableAll(); // three 收集灯光时按图层过滤，不开全层则水面与特效层全黑
  scene.add(sun, sun.target, hemi, ...points); scene.matrixWorldAutoUpdate = false;
  const pres: { o: number; f: (f: FrameInfo) => void }[] = [], posts: { o: number; f: (c: PostCtx) => void | false; on?: () => boolean }[] = [], qcbs: ((q: Quality) => void)[] = [];
  const quad = new FullScreenQuad(), final = createFinal(), csm = createCsm(renderer), taa = createTaa(renderer, !!QUALITY[level].lean), ao = createAo(renderer), planar = createPlanar(renderer), blue = (U.uBlue.value = blueNoise());
  let q = QUALITY[level], W = 1, H = 1, scale = 1, step = 0, held = 1e9, frame = 0, t = 0; /** 尺寸变了只记账，下一帧画之前才真改：改画布大小会清空画布，画完再改就黑着上屏一帧 */ let stale = true;
  /** a 不透明；b 加上水与特效；p 内部分辨率乒乓；o 输出分辨率乒乓（o[1] 有人写才建）；ldr 映射后 */
  let a!: THREE.WebGLRenderTarget, b!: THREE.WebGLRenderTarget, p: THREE.WebGLRenderTarget[] = [], o: THREE.WebGLRenderTarget[] = [], ldr!: THREE.WebGLRenderTarget; const out = new THREE.Vector2(1, 1), inn = new THREE.Vector2(1, 1);
  const focus = { x: 0, y: 0, z: 0, r: 60 };
  const hdr = (w: number, h: number, depth: boolean) => { const r = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, colorSpace: THREE.LinearSRGBColorSpace, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: depth }); if (depth) { const d = (r.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType)); d.minFilter = d.magFilter = THREE.NearestFilter; } return r; };
  const drop = () => { for (const r of [a, b, ldr, ...p, ...o]) if (r) { r.depthTexture?.dispose(); r.dispose(); } p = []; o = []; };
  const wantStep = () => { const f = q.upscale * scale; if (!q.taa) return Math.round(f * 20) / 20; let k = 0; STEPS.forEach((s, i) => { if (Math.abs(s - f) < Math.abs(STEPS[k]! - f)) k = i; }); return STEPS[k]!; };
  const alloc = () => {
    stale = false; const pr = Math.min(globalThis.devicePixelRatio || 1, q.pixelRatio), w = Math.max(2, Math.round(W * pr)), h = Math.max(2, Math.round(H * pr)); step = wantStep(); held = 0;
    const iw = Math.max(2, Math.round(w * step)), ih = Math.max(2, Math.round(h * step)); if (a && a.width === iw && a.height === ih && out.x === w && out.y === h && !!o.length === q.taa) return;
    drop(); out.set(w, h); inn.set(iw, ih); renderer.setPixelRatio(1); if (canvas.width !== w || canvas.height !== h) renderer.setSize(w, h, false);
    a = hdr(iw, ih, true); b = hdr(iw, ih, true); p = [hdr(iw, ih, false), hdr(iw, ih, false)]; if (q.taa) { o = [hdr(w, h, false)]; taa.resize(iw, ih, w, h); } else taa.free();
    const lw = q.taa ? w : iw, lh = q.taa ? h : ih; ldr = new THREE.WebGLRenderTarget(lw, lh, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, colorSpace: THREE.LinearSRGBColorSpace }); U.uRes.value.copy(inn);
  };
  /** 整张拷贝走 blitFramebuffer：在分块渲染的移动显卡上比全屏四边形省一次读写，深度也能原样过去 */
  const fbo = (r: THREE.WebGLRenderTarget) => { renderer.initRenderTarget(r); return (renderer.properties.get(r) as { __webglFramebuffer: WebGLFramebuffer }).__webglFramebuffer; };
  const blit = (from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget, depth: boolean) => {
    renderer.setRenderTarget(to); const st = renderer.state, x = fbo(from), y = fbo(to); st.bindFramebuffer(gl.READ_FRAMEBUFFER, x); st.bindFramebuffer(gl.DRAW_FRAMEBUFFER, y); st.setScissorTest(false);
    gl.blitFramebuffer(0, 0, from.width, from.height, 0, 0, to.width, to.height, gl.COLOR_BUFFER_BIT | (depth ? gl.DEPTH_BUFFER_BIT : 0), gl.NEAREST); st.bindFramebuffer(gl.FRAMEBUFFER, y);
  };
  const lit = new Set<LocalLight>(), pool: { l: LocalLight; w: number }[] = [], rank: { l: LocalLight; w: number }[] = [];
  const lights: LightPool = { all: lit, add(l) { const x: LocalLight = { k: 1, beat: 0, prio: 1, ...l }; lit.add(x); return x; }, remove(l) { lit.delete(l); } };
  const pickLights = () => {
    rank.length = 0; let m = 0; const c = U.uCam.value, bt = U.uBeat.value; for (const l of lit) { if (l.k <= 0) continue; const d = Math.hypot(l.x - c.x, l.y - c.y, l.z - c.z), e = (pool[m] ??= { l, w: 0 }); m++; e.l = l; e.w = ((l.prio ?? 1) * l.k * (l.col[0] + l.col[1] + l.col[2]) * l.r) / (l.r + Math.max(0, d - l.r)) ** 2; rank.push(e); }
    rank.sort((x, y) => y.w - x.w); const n = Math.min(q.lights, rank.length); U.uLightN.value = n;
    for (let i = 0; i < n; i++) {
      const l = rank[i]!.l, d = Math.hypot(l.x - c.x, l.y - c.y, l.z - c.z), f = Math.min(1, Math.max(0, (900 - d) / 300)), k = l.k * (l.beat ? 0.82 + 0.35 * bt.getComponent(l.beat - 1) : 1); // 跟拍在这里乘好：幅度 ≤35%，着色器不必再分支
      U.uLightPos.value[i]!.set(l.x, l.y, l.z, l.r); U.uLightCol.value[i]!.set(l.col[0] * k, l.col[1] * k, l.col[2] * k, f * f * (3 - 2 * f));
    }
  };
  const placeSun = () => { const c = U.uSunCol.value; sun.position.copy(U.uSunDir.value).multiplyScalar(100); sun.target.position.set(0, 0, 0); sun.updateMatrixWorld(); sun.target.updateMatrixWorld(); sun.color.setRGB(c.x, c.y, c.z); };
  const proj = new THREE.Matrix4(), projI = new THREE.Matrix4(), vp = new THREE.Matrix4(), eye0 = new THREE.Vector3(1e9, 0, 0), dir0 = new THREE.Vector3(), dir1 = new THREE.Vector3(); let fov0 = 0, flash0 = 0;
  csm.setQuality(q);
  const layer = (l: number) => { camera.layers.set(l); renderer.render(scene, camera); };
  const e: Engine = {
    planar, lights, renderer, scene, camera, final, get q() { return q; }, sun, hemi, points, get time() { return t; }, set time(v) { t = v; },
    addPre(o, f) { const it = { o, f }; pres.push(it); pres.sort((x, y) => x.o - y.o); return () => { const i = pres.indexOf(it); if (i >= 0) pres.splice(i, 1); }; },
    addPost(o, f, on) { const it = { o, f, on }; posts.push(it); posts.sort((x, y) => x.o - y.o); return () => { const i = posts.indexOf(it); if (i >= 0) posts.splice(i, 1); }; },
    setShadowFocus(x, y, z, r) { focus.x = x; focus.y = y; focus.z = z; focus.r = r; },
    setQuality(l) { q = QUALITY[l]; csm.setQuality(q); if (!q.ao) ao.free(); stale = true; taa.cut(); for (const f of [...qcbs]) f(q); },
    onQuality(f) { qcbs.push(f); return () => { const i = qcbs.indexOf(f); if (i >= 0) qcbs.splice(i, 1); }; },
    resize(w, h) { W = w; H = h; camera.aspect = w / h; camera.updateProjectionMatrix(); stale = true; },
    get renderScale() { return scale; }, set renderScale(v) { scale = v; },
    cut() { taa.cut(); csm.cut(); },
    render(dt) {
      held++; if (stale || (held > HOLD && wantStep() !== step)) alloc(); t += dt; frame++;
      const f: FrameInfo = { t, dt, camera, frame };
      renderer.info.reset(); U.uTime.value = t; U.uFrame.value = frame; U.uRes.value.copy(inn);
      for (const x of pres) if (x.o < 0) x.f(f);
      scene.updateMatrixWorld(); camera.updateMatrixWorld();
      const cam = U.uCam.value.setFromMatrixPosition(camera.matrixWorld), m = camera.matrixWorld.elements; dir1.set(m[8]!, m[9]!, m[10]!);
      if (cam.distanceToSquared(eye0) > 25 || dir1.dot(dir0) < 0.82 || Math.abs(camera.fov - fov0) > 12) e.cut(); else if (U.uFlash.value > flash0 + 0.3) taa.cut(); eye0.copy(cam); dir0.copy(dir1); fov0 = camera.fov; flash0 = U.uFlash.value;
      U.uNear.value = camera.near; U.uFar.value = camera.far; proj.copy(camera.projectionMatrix); projI.copy(camera.projectionMatrixInverse); vp.multiplyMatrices(proj, camera.matrixWorldInverse);
      U.uProj.value.copy(proj); U.uInvProj.value.copy(projI); U.uView.value.copy(camera.matrixWorldInverse); U.uInvView.value.copy(camera.matrixWorld);
      placeSun(); pickLights(); csm.update(scene, camera, focus, frame);
      hemi.color.setRGB(U.uSkyAmb.value.x, U.uSkyAmb.value.y, U.uSkyAmb.value.z); hemi.groundColor.setRGB(U.uGndAmb.value.x, U.uGndAmb.value.y, U.uGndAmb.value.z); hemi.intensity = scene.environment ? 0 : Math.PI; // uSkyAmb 是平均辐亮度，半球光要的是辐照度；有环境贴图时不再重复计算
      for (const x of pres) if (x.o >= 0) x.f(f);
      if (q.taa) { const j = taa.jitter(frame), pe = camera.projectionMatrix.elements; pe[8] = pe[8]! - (2 * j[0]) / inn.x; pe[9] = pe[9]! - (2 * j[1]) / inn.y; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); U.uProj.value.copy(camera.projectionMatrix); U.uInvProj.value.copy(camera.projectionMatrixInverse); }
      planar.run(quad, scene, camera, q, inn.x, inn.y, frame); U.uMask.value = q.taa ? 1 : 0; renderer.setRenderTarget(a); renderer.clear(); layer(LAYER.WORLD);
      U.uSceneCol.value = a.texture; U.uSceneDepth.value = a.depthTexture; blit(a, b, true); if (q.ao) { ao.run(quad, a, b); blit(b, a, false); } renderer.setRenderTarget(b); // 遮蔽后的颜色也写回 a：水里看到的海床要带着它
      const bg = scene.background; scene.background = null; layer(LAYER.WATER); layer(LAYER.FX); U.uMask.value = 0; camera.layers.enableAll();
      let src = b; const run = (late: boolean) => { for (const x of posts) { if (x.o >= 30 !== late || (x.on && !x.on())) continue; const set = late && q.taa ? o : p, dst = src === set[0] ? (set[1] ??= hdr(out.x, out.y, false)) : set[0]!; if (x.f({ src, dst, depth: b.depthTexture!, quad, frame: f }) === false) continue; src = dst; } };
      run(false); camera.projectionMatrix.copy(proj); camera.projectionMatrixInverse.copy(projI);
      if (q.taa) { const h = taa.resolve(quad, src.texture, b.texture, b.depthTexture!, vp, final.exposure * final.adapt, csm.hero); src = o[0]!; blit(h, src, false); U.uRes.value.copy(out); U.uSceneDepth.value = b.depthTexture; } else U.uSceneDepth.value = src === b ? a.depthTexture : b.depthTexture; // 正往 b 上画时不能同时采它的深度
      renderer.setRenderTarget(src); layer(LAYER.CRISP); camera.layers.enableAll(); scene.background = bg; U.uSceneDepth.value = a.depthTexture;
      run(true); renderer.setRenderTarget(ldr); final.mat.uniforms.a!.value = src.texture; final.sync(out.x, out.y, frame, dt); quad.material = final.mat; quad.render(renderer);
      taa.present(quad, ldr, q.taa); U.uRes.value.copy(inn);
    },
    dispose() { drop(); csm.dispose(); taa.dispose(); ao.dispose(); planar.dispose(); final.mat.dispose(); blue.dispose(); quad.dispose(); renderer.dispose(); },
  };
  return e;
}
