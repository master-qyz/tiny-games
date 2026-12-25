// 渲染引擎：渲染器、画质分级、泛光、镜头震动、环境贴图
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

const Q = {
  low:  { pr: 1,    shadow: false, map: 0,    bloom: false },
  mid:  { pr: 1.5,  shadow: true,  map: 1024, bloom: false },
  high: { pr: 2,    shadow: true,  map: 2048, bloom: true },
};
const ORDER = ['low', 'mid', 'high'];

export class Engine {
  constructor(canvas, { quality = 'auto' } = {}) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.env = pm.fromScene(new RoomEnvironment(), 0.03).texture;
    pm.dispose();
    this.trauma = 0;
    this.shakeScale = 1;
    this.shakeT = 0;
    this.bloom = { strength: 0.35, radius: 0.55, threshold: 1.05 }; // 场景可在 enter() 里调整
    this.onResize = new Set();
    this._fps = { t: 0, n: 0 };
    this.setQuality(quality);
    addEventListener('resize', () => this.resize());
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
    this.resize();
  }

  /** 'auto' | 'low' | 'mid' | 'high' */
  setQuality(q) {
    this.auto = q === 'auto';
    const coarse = matchMedia?.('(pointer: coarse)').matches;
    this.quality = this.auto ? (coarse ? 'mid' : 'high') : q;
    this._apply();
  }
  _apply() {
    const c = (this.cfg = Q[this.quality]);
    this.renderer.shadowMap.enabled = c.shadow;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, c.pr));
    this.shadowMapSize = c.map || 1024;
    this.composer?.dispose?.();
    this.composer = null;
    if (this.w) this.resize(true);
    this.scene?.traverse?.((o) => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; });
  }
  resize(force) {
    const p = this.canvas.parentElement, w = Math.max(1, p.clientWidth), h = Math.max(1, p.clientHeight);
    if (!force && w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    this.renderer.setSize(w, h, false);
    this.composer?.setPixelRatio(this.renderer.getPixelRatio());
    this.composer?.setSize(w, h);
    this.onResize.forEach((f) => f(w, h));
  }
  /** 竖屏时返回 >1，用于把相机拉远 */
  get portrait() { return Math.max(1, Math.min(1.7, (this.h / this.w) * 1.1)); }

  shake(a) { this.trauma = Math.min(1, this.trauma + a); }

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
    if (this.cfg.bloom) {
      if (!this.composer) this._buildComposer(scene, camera);
      this._rp.scene = scene; this._rp.camera = camera;
      Object.assign(this._bp, this.bloom);
      this.composer.render(dt);
    } else this.renderer.render(scene, camera);
    camera.position.set(px, py, pz); camera.rotation.z = rz;
    this._adapt(dt);
  }
  /**
   * 转场黑幕里把整个场景（含暂时隐藏的火焰、碎片、路障）的着色器先编译好，免得第一次出现时卡一下。
   * views：额外的离屏镜头 [[camera, renderTarget]]；最多等 1.5 秒，没编完就留给首帧
   */
  async warm(scene, camera, views = []) {
    const R = this.renderer, jobs = [];
    if (this.cfg.bloom && !this.composer) this._buildComposer(scene, camera);
    try {
      for (const [cam, rt] of [[camera, this.cfg.bloom ? this.composer.readBuffer : null], ...views]) { R.setRenderTarget(rt); jobs.push(R.compileAsync(scene, cam)); }
    } catch (e) { console.warn('着色器预编译失败', e); } finally { R.setRenderTarget(null); }
    await Promise.race([Promise.allSettled(jobs), new Promise((r) => setTimeout(r, 1500))]);
  }
  _buildComposer(scene, camera) {
    const rt = new THREE.WebGLRenderTarget(this.w, this.h, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(this.w, this.h);
    this._rp = new RenderPass(scene, camera);
    this._bp = new UnrealBloomPass(new THREE.Vector2(this.w / 2, this.h / 2), this.bloom.strength, this.bloom.radius, this.bloom.threshold);
    this.composer.addPass(this._rp);
    this.composer.addPass(this._bp);
    this.composer.addPass(new OutputPass());
  }
  _adapt(dt) {
    if (!this.auto || document.hidden || this.frozen) return;
    const f = this._fps;
    f.t += dt; f.n++;
    if (f.t > 3) {
      const fps = f.n / f.t;
      f.t = f.n = 0;
      f.bad = fps < 38 ? (f.bad || 0) + 1 : 0;
      const i = ORDER.indexOf(this.quality);
      if (f.bad >= 2 && i > 0) { this.quality = ORDER[i - 1]; f.bad = 0; this._apply(); }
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

/** 统一灯光基调：环境贴图(弱) + 半球光 + 主光。所有场景从这里起步再微调，保证不过曝。返回 makeSun 的结果 + hemi */
export function setupLight(scene, engine, { env = 0.32, hemi = 0.75, sky = '#fff4e0', ground = '#7a5a48', ...sunOpt } = {}) {
  scene.environment = engine.env;
  scene.environmentIntensity = env;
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
