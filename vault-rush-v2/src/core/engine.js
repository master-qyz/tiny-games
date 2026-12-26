// 渲染引擎：渲染器、画质分级、动态分辨率、镜头震动、环境反射。后期在 post.js，地面倒影在 reflect.js
import * as THREE from 'three';
import { Post, LOOK } from './post.js';
import { makeEnv } from './envs.js';

// pr 像素比上限；mp 总像素上限（百万，触屏设备 / 电脑），大屏平板全开会吃光显存和填充率；map 阴影贴图；msaa 抗锯齿；ao 采样数；bloom 级数；rays 光束；dof 景深；reflect 倒影分辨率倍数；slim 场景缓冲用省一半的格式；lean 合成时不锐化
const Q = {
  low:   { slim: 1, lean: 1, pr: 1,   mp: [1.2, 2.2], shadow: false, map: 0,    msaa: 4, ao: 0,  bloom: 0, rays: 0, dof: 0, reflect: 0 },
  mid:   { slim: 1, pr: 1.5, mp: [1.8, 3.2], shadow: true,  map: 1024, msaa: 4, ao: 0,  bloom: 4, rays: 0, dof: 0, reflect: 0 },
  high:  { pr: 2,   mp: [2.8, 4.6], shadow: true,  map: 2048, msaa: 4, ao: 9,  bloom: 5, rays: 1, dof: 1, reflect: 0.4 },
  ultra: { pr: 2.5, mp: [4.5, 8.3], shadow: true,  map: 4096, msaa: 4, ao: 18, bloom: 6, rays: 1, dof: 1, reflect: 0.75 },
};
export const TIERS = ['low', 'mid', 'high', 'ultra'];
const SCALES = [1, 0.85, 0.7]; // 自动档掉帧时先降内部分辨率，再降画质档

export class Engine {
  /** learned：上次自动档最后稳定在哪一档；onlearn(档位)：自动档变动时回报，由存档记住 */
  constructor(canvas, { quality = 'auto', learned = null, onlearn = null } = {}) {
    this.canvas = canvas; this.learned = learned; this.onlearn = onlearn;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); // 抗锯齿在离屏的 HDR 目标上做
    this.renderer.toneMapping = THREE.NoToneMapping; // 色调映射在合成时统一做
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.post = new Post(this.renderer);
    this.env = makeEnv(this.renderer, 'studio', {});
    this.trauma = 0;
    this.shakeScale = 1;
    this.shakeT = 0;
    this.bloom = { strength: 0.35, radius: 0.55, threshold: 1.05 }; // 场景可在 enter() 里调整
    this.look = { ...LOOK };
    /** 瞬时画面效果，每帧自动衰减：speed 速度模糊 0~1，chroma 边缘色散 0~1，flash 闪白 0~1，gray 褪色 0~1，vignette 额外暗角 0~1 */
    this.kick = this.post.kick; this.hold = { speed: 0, chroma: 0, flash: 0, gray: 0, vignette: 0 }; // hold：持续值，由场景每帧写
    this.onResize = new Set(); this.onQuality = new Set();
    this.calm = 0; this.scale = 1; this._fps = { t: 0, n: 0, bad: 0, good: 0 };
    this.setQuality(quality);
    addEventListener('resize', () => this.resize());
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
    this.resize();
  }

  /** 'auto' | 'low' | 'mid' | 'high' | 'ultra' */
  setQuality(q) {
    this.auto = q === 'auto';
    const coarse = (this.coarse = !!matchMedia?.('(pointer: coarse)').matches), big = Math.min(screen.width, screen.height) >= 700;
    this.quality = this.auto ? (TIERS.includes(this.learned) ? this.learned : coarse && !big ? 'mid' : 'high') : TIERS.includes(q) ? q : 'high';
    this.capped = !!this.learned; this.scale = 1; Object.assign(this._fps, { t: 0, n: 0, bad: 0, good: 0 });
    this._apply();
  }
  /** 0 低 … 3 极致 */
  get tier() { return TIERS.indexOf(this.quality); }
  _apply() {
    const c = (this.cfg = Q[this.quality]);
    this.renderer.shadowMap.enabled = c.shadow;
    this.shadowMapSize = c.map || 1024;
    this.post.setup(c);
    if (this.w) this.resize(true);
    this.scene?.traverse?.((o) => {
      if (o.isDirectionalLight && o.castShadow && o.shadow.mapSize.x !== this.shadowMapSize) { o.shadow.mapSize.setScalar(this.shadowMapSize); o.shadow.map?.dispose(); o.shadow.map = null; }
      if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true;
    });
    this.onQuality.forEach((f) => f(this.quality));
  }
  resize(force) {
    const p = this.canvas.parentElement, w = Math.max(1, p.clientWidth), h = Math.max(1, p.clientHeight);
    if (!force && w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    const pr = Math.min(devicePixelRatio || 1, this.cfg.pr, Math.sqrt((this.cfg.mp[this.coarse ? 0 : 1] * 1e6) / (w * h))) * this.scale; this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h, false);
    this.pw = this.canvas.width; this.ph = this.canvas.height; this.post.size(this.pw, this.ph);
    this.onResize.forEach((f) => f(w, h));
  }
  /** 竖屏时返回 >1，用于把相机拉远 */
  get portrait() { return Math.max(1, Math.min(1.7, (this.h / this.w) * 1.1)); }

  shake(a) { this.trauma = Math.min(1, this.trauma + a); }
  /** 换场景时设定画面基调；没写的项回到默认值，传 {} 即全部还原 */
  setLook(o = {}) { this.look = { ...LOOK, ...o, ao: o.ao === null ? null : { ...LOOK.ao, ...o.ao } }; for (const k in this.hold) this.hold[k] = this.kick[k] = 0; this.setHole(null); return this.look; }
  /** 屏幕上不吃特效的矩形（画中画）。像素 {x,y,w,h}（左上原点），null 取消 */
  setHole(r) { if (r) this.post.hole.set(r.x / this.w, 1 - (r.y + r.h) / this.h, (r.x + r.w) / this.w, 1 - r.y / this.h); else this.post.hole.set(0, 0, 0, 0); }
  /** 瞬时效果：pulse('flash', 0.5)。取当前值与新值中较大的，随后自动衰减 */
  pulse(k, v) { this.kick[k] = Math.max(this.kick[k], v); }

  render(scene, camera, dt = 0.016) {
    this.scene = scene;
    const asp = this.w / this.h;
    if (camera.aspect !== asp) { camera.aspect = asp; camera.updateProjectionMatrix(); }
    // 镜头震动：渲染前叠加，渲染后还原
    const px = camera.position.x, py = camera.position.y, pz = camera.position.z, rz = camera.rotation.z;
    if (this.trauma > 0.001) {
      this.shakeT += dt * 34;
      const s = this.trauma ** 2 * this.shakeScale, t = this.shakeT;
      camera.position.x += s * 0.55 * Math.sin(t * 1.1 + 1);
      camera.position.y += s * 0.45 * Math.sin(t * 1.37 + 4);
      camera.rotation.z += s * 0.04 * Math.sin(t * 0.9);
      this.trauma = Math.max(0, this.trauma - dt * 1.7);
    }
    const K = this.kick, d = Math.exp(-dt * 5.5), tr = this.trauma ** 2 * this.shakeScale;
    for (const k in K) K[k] = Math.max(this.hold[k], K[k] * d < 0.002 ? 0 : K[k] * d);
    const c0 = K.chroma; K.chroma = Math.max(c0, tr * 0.9);
    scene.userData.reflect?.render(scene, camera);
    this.post.render(scene, camera, this.look, this.bloom, dt, this.scale);
    K.chroma = c0;
    camera.position.set(px, py, pz); camera.rotation.z = rz;
    this._adapt(dt);
  }
  /**
   * 转场黑幕里把整个场景（含暂时隐藏的火焰、碎片、路障）的着色器先编译好，免得第一次出现时卡一下。
   * views：额外的离屏镜头 [[camera, renderTarget]]；最多等 1.5 秒，没编完就留给首帧
   */
  async warm(scene, camera, views = []) {
    const R = this.renderer, jobs = [], rf = scene.userData.reflect;
    this._promote();
    try {
      if (!this.post.warm) { this.post.compile(); }
      const list = [[camera, this.post.rt], ...views]; if (rf && this.cfg.reflect) { rf.render(new THREE.Scene(), camera); if (rf.rt) list.push([rf.cam, rf.rt]); }
      for (const [cam, rt] of list) { R.setRenderTarget(rt); jobs.push(R.compileAsync(scene, cam)); }
    } catch (e) { console.warn('着色器预编译失败', e); } finally { R.setRenderTarget(null); }
    await Promise.race([Promise.allSettled(jobs), new Promise((r) => setTimeout(r, 1500))]);
  }
  /** 自动档：上一段一直很流畅的触屏设备，趁转场黑幕升一档；升上去又掉下来就记住，不再试 */
  _promote() { const f = this._fps; if (this.auto && !this.capped && this.quality === 'mid' && this.scale === 1 && f.good >= 5) { this.quality = 'high'; f.good = 0; this._apply(); this.onlearn?.('high'); } f.t = f.n = f.bad = 0; this.calm = performance.now() + 4000; }
  _adapt(dt) {
    if (!this.auto || document.hidden || this.frozen) return;
    const f = this._fps;
    f.t += dt; f.n++;
    if (f.t > 2.5 || (f.t > 1.2 && f.n < 30)) { // 卡得厉害时不等满一个观察窗
      const fps = f.n / f.t;
      f.t = f.n = 0;
      if (fps < 47) f.bad++; else f.bad = 0;
      f.good = fps > 57 ? f.good + 1 : 0;
      if (f.bad < 2 && fps > 24) return; if (f.bad < 1 || performance.now() < this.calm) return;
      f.bad = 0; const i = TIERS.indexOf(this.quality), s = SCALES.indexOf(this.scale);
      if (s < SCALES.length - 1 && (fps > 30 || i === 0)) { this.scale = SCALES[s + 1]; this.resize(true); }
      else if (i > 0) { this.calm = performance.now() + 2500; this.quality = TIERS[i - 1]; this.scale = 1; this.capped = true; this._apply(); this.onlearn?.(this.quality); }
    }
  }
  /** 世界坐标 → 屏幕像素（相对画布），z>1 表示在相机背后 */
  project(v, camera, out = {}) {
    _v.copy(v).project(camera);
    out.x = (_v.x * 0.5 + 0.5) * this.w; out.y = (-_v.y * 0.5 + 0.5) * this.h; out.z = _v.z;
    return out;
  }
}
const _v = new THREE.Vector3();

/** 标准主光：带阴影的平行光，跟随目标点。返回 {light, follow(x,z)} */
export function makeSun(engine, { color = '#fff2d8', intensity = 2.0, dir = [6, 14, 5], size = 16 } = {}) {
  const light = new THREE.DirectionalLight(color, intensity);
  light.castShadow = true;
  light.shadow.mapSize.setScalar(engine.shadowMapSize);
  Object.assign(light.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: 1, far: 60 });
  light.shadow.bias = -0.0006; light.shadow.normalBias = 0.03; light.shadow.radius = 3;
  const group = new THREE.Group();
  group.add(light, light.target);
  const follow = (x, z, y = 0) => { light.target.position.set(x, y, z); light.position.set(x + dir[0], y + dir[1], z + dir[2]); };
  follow(0, 0);
  return { group, light, follow };
}

/**
 * 统一灯光基调：环境反射(弱) + 半球光 + 主光。所有场景从这里起步再微调，保证不过曝。返回 makeSun 的结果 + hemi
 * reflect：{ key, top, mid, bottom, ground, sun, light, strips, k } 场景自己的环境反射（见 envs.js），不给就用通用影棚
 */
export function setupLight(scene, engine, { env = 0.32, hemi = 0.75, sky = '#fff4e0', ground = '#7a5a48', reflect = null, ...sunOpt } = {}) {
  engine.env = reflect ? makeEnv(engine.renderer, reflect.key, reflect) : makeEnv(engine.renderer, 'studio', {});
  scene.environment = engine.env;
  scene.environmentIntensity = env;
  engine.onEnv?.(engine.env);
  const hl = new THREE.HemisphereLight(sky, ground, hemi);
  const sun = makeSun(engine, sunOpt);
  scene.add(hl, sun.group);
  return { ...sun, hemi: hl };
}

/** 释放一棵场景树（几何体、材质、贴图）。带 userData.shared 的资源跳过 */
export function disposeTree(root) {
  root.traverse((o) => {
    if (o.geometry && !o.geometry.userData?.shared) o.geometry.dispose();
    if (o.material) for (const m of [].concat(o.material)) {
      if (m.userData?.shared) continue;
      for (const k in m) if (m[k]?.isTexture && !m[k].userData?.shared && m[k] !== root.environment) m[k].dispose();
      m.dispose();
    }
    if (o.isInstancedMesh) o.dispose();
  });
}
