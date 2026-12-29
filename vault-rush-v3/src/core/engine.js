// 渲染引擎：渲染器、画质分级、动态分辨率、镜头震动、环境反射。后期在 post.js，地面倒影在 reflect.js
import * as THREE from 'three';
import { Post, LOOK } from './post.js';
import { makeEnv, remakeEnvs } from './envs.js';
import { dropShadow, leanShadow } from './shadow.js';
import { onRebake, rebakeAll } from './rebake.js';
import { prefs } from './prefs.js';

// pr 像素比上限；mp 总像素上限（百万，触屏设备 / 电脑），大屏平板全开会吃光显存和填充率；map 阴影贴图；msaa 抗锯齿；ao 采样数；bloom 级数；rays 光束；dof 景深；reflect 倒影分辨率倍数；slim 场景缓冲用省一半的格式；lean 合成时不锐化
const Q = {
  low:   { slim: 1, lean: 1, pr: 1,   mp: [1.2, 2.2], shadow: false, map: 0,    msaa: 4, ao: 0,  bloom: 0, rays: 0, dof: 0, reflect: 0 },
  mid:   { slim: 1, pr: 1.5, mp: [1.8, 3.2], shadow: true,  map: 1024, msaa: 4, ao: 0,  bloom: 4, rays: 0, dof: 0, reflect: 0 },
  high:  { pr: 2,   mp: [2.8, 4.6], shadow: true,  map: 2048, msaa: 4, ao: 9,  bloom: 5, rays: 1, dof: 1, reflect: 0.4 },
  ultra: { pr: 2.5, mp: [4.5, 8.3], shadow: true,  map: 4096, msaa: 4, ao: 18, bloom: 6, rays: 1, dof: 1, reflect: 0.75 },
};
export const TIERS = ['low', 'mid', 'high', 'ultra'];
const SCALES = [1, 0.85, 0.7]; // 自动档掉帧时先降内部分辨率，再降画质档
const TOP = 2; // 自动档最高用到 high，极致只给手动选
/** 平板和手机：自动档最高只到 mid。一直用 high 跑，几分钟就烫得被系统降速，越玩越卡。带键盘触控板的 iPad 会自称鼠标、自称 Mac，要另外认 */
const handheld = () => !!globalThis.matchMedia?.('(pointer: coarse)').matches || (navigator.maxTouchPoints > 1 && /Mac|iP(ad|hone)/.test(navigator.platform || ''));
const PACE = { slow: 19, fit: 13, room: 11 }; // 黑幕里试画，单位毫秒：比 slow 慢就降，降到估出来不超过 fit；估出来不到 room 才往上升
/** 一级大约要画多久（最高一级 = 1）：画质档的固定开销 × 像素多少。只用来估“降到哪一级才够快”，一步到位，不一级一级地试 */
const COST = [.22, .42, 1], costOf = (l) => COST[Math.min(TOP, Math.floor(l / 3))] * (.25 + .75 * SCALES[2 - (l % 3)] ** 2);

export class Engine {
  /** learned：以前自动档稳定在哪一档（只当起点）；onlearn(档位)：在一档上稳定跑了一阵后回报，由存档记住 */
  constructor(canvas, { quality = 'auto', learned = null, onlearn = null } = {}) {
    this.canvas = canvas; this.learned = learned; this.onlearn = onlearn;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); // 抗锯齿在离屏的 HDR 目标上做
    this.renderer.toneMapping = THREE.NoToneMapping; // 色调映射在合成时统一做
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.post = new Post(this.renderer); gpu = this.renderer;
    this.env = makeEnv(this.renderer, 'studio', {});
    this.trauma = 0;
    this.shakeScale = 1;
    this.shakeT = 0;
    this.bloom = { strength: 0.35, radius: 0.55, threshold: 1.05 }; // 场景可在 enter() 里调整
    this.look = { ...LOOK };
    /** 瞬时画面效果，每帧自动衰减：speed 速度模糊 0~1，chroma 边缘色散 0~1，flash 闪白 0~1，gray 褪色 0~1，vignette 额外暗角 0~1 */
    this.kick = this.post.kick; this.hold = { speed: 0, chroma: 0, flash: 0, gray: 0, vignette: 0 }; // hold：持续值，由场景每帧写
    this.onResize = new Set(); this.onQuality = new Set();
    this.calm = 0; this.scale = 1; this._fps = { t: 0, n: 0, bad: 0, good: 0, sum: 0 };
    onRebake('env', (R) => { const swap = remakeEnvs(R), s = this.scene; if (s?.environment) s.environment = swap.get(s.environment) || s.environment; this.env = swap.get(this.env) || this.env; this.onEnv?.(this.env); });
    this.setQuality(quality);
    addEventListener('resize', () => this.resize());
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
    this.resize();
  }

  /** 'auto' | 'low' | 'mid' | 'high' | 'ultra'。fresh：玩家亲手选的，忘掉以前自动降档的结论，从头试 */
  setQuality(q, fresh = false) {
    this.auto = q === 'auto'; if (fresh) { this.learned = null; if (this.auto) this.onlearn?.(null); }
    this.coarse = handheld(); this.top = this.coarse ? 1 : TOP; if (this.learned && TIERS.indexOf(this.learned) > this.top) this.learned = null; // 以前在平板上记下的 high 作废
    this.quality = this.auto ? (TIERS.includes(this.learned) ? this.learned : TIERS[this.top]) : TIERS.includes(q) ? q : 'high';
    this.scale = 1; Object.assign(this._fps, { t: 0, n: 0, bad: 0, good: 0, sum: 0 });
    this.fails = {}; this.stood = {}; if (this.learned) for (const k of ['', 'heist', 'escape', 'street']) this.fails[k + (this.tier * 3 + 5)] = 1; this.fall = null; this.locked = false; // stood：每种场景（银行 / 路上 / 老街）上次站稳在哪一级 // fails：每一级掉下来过几次；fall：这一轮连续下降从哪儿开始；locked：系统把帧率锁在 30（省电模式）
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
    this.shadows();
    this.scene?.traverse?.((o) => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; });
    this.onQuality.forEach((f) => f(this.quality));
  }
  /** 按画质档备好（或放掉）场景里各盏灯的阴影贴图。聚光灯要跟档走的，标 userData.tiered */
  shadows(scene = this.scene) {
    scene?.traverse?.((o) => {
      if (!o.castShadow || !o.shadow) return; const n = o.isDirectionalLight || o.userData.tiered ? this.shadowMapSize : o.shadow.mapSize.x;
      if (this.cfg.shadow) leanShadow(o, this.renderer, n); else dropShadow(o);
    });
  }
  /** 显卡上下文丢失又恢复：把只存在于显存里的东西全部重画一遍 */
  restore(scene) { this.scene = scene; this.post.warm = false; rebakeAll(this.renderer); this._apply(); }
  resize(force) {
    const p = this.canvas.parentElement, w = Math.max(1, p.clientWidth), h = Math.max(1, p.clientHeight);
    if (!force && w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    const pr = Math.min(devicePixelRatio || 1, this.cfg.pr, Math.sqrt((this.cfg.mp[this.coarse ? 0 : 1] * 1e6) / (w * h))) * this.scale * (prefs.sharp || 1); this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h, false);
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
    const c0 = K.chroma; K.chroma = Math.max(c0, tr * 0.35);
    scene.userData.streetView?.(camera);
    scene.userData.reflect?.render(scene, camera);
    this.post.render(scene, camera, this.look, this.bloom, dt, this.scale);
    K.chroma = c0;
    camera.position.set(px, py, pz); camera.rotation.z = rz;
    this._adapt(dt);
  }
  /** 拍一张 w × h 像素的照片，返回普通的 2D canvas：头版、合影、存档缩略图用。画面效果照现在的来，不带镜头震动。等于多画一帧还要重建缓冲，别每帧叫 */
  shot(scene, camera, w = 800, h = 600) {
    const R = this.renderer, asp = camera.aspect, tr = this.trauma, auto = this.auto, out = Object.assign(document.createElement('canvas'), { width: w, height: h }); this.trauma = 0; this.auto = false;
    try { [this.w, this.h] = [w, h]; R.setPixelRatio(1); R.setSize(w, h, false); this.post.size(w, h); this.render(scene, camera, 0); out.getContext('2d').drawImage(this.canvas, 0, 0, w, h); } // 画完马上抄，不用留着画布的缓冲
    finally { this.trauma = tr; this.auto = auto; camera.aspect = asp; camera.updateProjectionMatrix(); this.resize(true); }
    return out;
  }
  /**
   * 转场黑幕里把整个场景（含暂时隐藏的火焰、碎片、路障）的着色器先编译好，免得第一次出现时卡一下。
   * views：额外的离屏镜头 [[camera, renderTarget]]；最多等 1.5 秒，没编完就留给首帧
   */
  async warm(scene, camera, views = []) {
    const R = this.renderer, jobs = [], rf = scene.userData.reflect; this.scene = scene; this.shadows();
    scene.userData.streetView?.(camera); // 趁黑幕先备好老街的投影索引和入批名单，开幕第一帧可以直接用。
    try {
      if (!this.post.warm) { this.post.compile(); }
      const list = [[camera, this.post.rt], ...views]; if (rf && this.cfg.reflect) { rf.render(new THREE.Scene(), camera); if (rf.rt) list.push([rf.cam, rf.rt]); }
      for (const [cam, rt] of list) { R.setRenderTarget(rt); jobs.push(R.compileAsync(scene, cam)); }
    } catch (e) { console.warn('着色器预编译失败', e); } finally { R.setRenderTarget(null); }
    await Promise.race([Promise.allSettled(jobs), new Promise((r) => setTimeout(r, 1500))]);
    this.calm = performance.now() + 4000; const f = this._fps; f.t = f.n = f.bad = 0;
  }
  /** 离场前调用：场景的材质一释放，three 会把没人用的着色器也删掉，下次进场又得整批重编。多记一次引用，让它们留着 */
  keepPrograms() { const P = this.renderer.info.programs || []; for (const p of P) if (!p.held && P.length < 300) { p.held = true; p.usedTimes++; } }
  // ---------- 自动画质 ----------
  // 级：画质档 × 3 + 分辨率档，数字越大画面越好
  get level() { return this.tier * 3 + (2 - SCALES.indexOf(this.scale)); }
  _level(l, calm = 2500) {
    const t = Math.floor(l / 3), was = this.quality; this.quality = TIERS[t]; this.scale = SCALES[2 - (l % 3)]; this.calm = performance.now() + calm; Object.assign(this._fps, { bad: 0, good: 0, sum: 0 });
    if (was !== this.quality) this._apply(); else this.resize(true);
  }
  /**
   * 转场时调用（新场景还没搭，模型会按新档建）。name 要去哪一种场景。
   * 银行、路上、老街轻重差得远，各记各的：以前只记一个数，前一段一流畅就升回最高，下一单进银行又从最高档卡起，越玩越像没清干净。
   * 去过的从上次站稳的那一级开始，没去过的照现在这一级；要不要再往上，由 trial 在黑幕里量过再说
   */
  rest(name = '') {
    const f = this._fps, l = this.level, K = this.stood, o = K[name]; if (this.kind) K[this.kind] = { l, lock: this.locked, ok: f.good >= 5 }; this.kind = name;
    if (this.auto && o) { this.locked = o.lock; this.fall = null; if (o.l !== l) this._level(o.l); }
    f.t = f.n = f.bad = f.good = 0;
  }
  /**
   * 黑幕里、预编译之后，拿真场景试画几帧，量这台机器到底要几毫秒（读一个像素逼显卡画完）。
   * 明显不够快就先降到够快的那一级再开幕；上次在这儿一路流畅、又量出有富余，才升一级。返回 true = 换了档，外面要再预编译一遍
   */
  trial(scene, camera) {
    if (!this.auto || this.locked || document.hidden) return false; const gl = this.renderer.getContext(), px = new Uint8Array(4), o = this.stood[this.kind], l = this.level;
    const one = () => { const t = performance.now(); this.render(scene, camera, 0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t; };
    let ms = one(); for (let i = 0; i < 5 && (i < 3 || ms > PACE.slow); i++) ms = Math.min(ms, one()); this.trialMs = ms; Object.assign(this._fps, { t: 0, n: 0, bad: 0, good: 0 }); // 头几帧要传贴图、显卡还没提速，取最快的一帧
    return this._judge(ms, l, o);
  }
  /** 量出来 ms 毫秒，该待在哪一级 */
  _judge(ms, l, o) {
    let to = l; if (ms > PACE.slow) { while (to > 0 && ms * (costOf(to) / costOf(l)) > PACE.fit) to--; }
    else if (!o || o.ok) { const up = l % 3 < 2 ? l - (l % 3) + 2 : l + 3; if (up <= (this.top ?? TOP) * 3 + 2 && !this.fails[this.kind + up] && ms * (costOf(up) / costOf(l)) < PACE.room) to = up; }
    if (to === l) return false; this.fall = null; this._level(to); return Math.floor(to / 3) !== Math.floor(l / 3);
  }
  _adapt(dt) {
    if (document.hidden || this.frozen) return;
    const f = this._fps; f.t += dt; f.n++;
    if (f.t < 1.2 || (f.t < 2.5 && f.n >= 30)) return; // 卡得厉害时不等满一个观察窗
    const fps = (f.n / f.t) * Math.max(1, 60 / (prefs.cap || 60)), bad = fps < 47, l = this.level; f.t = f.n = 0; this.fps = Math.round(fps); if (!this.auto || performance.now() < this.calm) return;
    f.good = fps > 57 ? f.good + 1 : 0; f.bad = bad ? f.bad + 1 : 0;
    if (this.locked) { if (fps > 40) this.locked = false; else if (fps > 26) return; }
    // 在一档上安稳跑了半分钟，才值得记进存档
    f.sum = bad && l ? 0 : f.sum + 1; if (f.sum === 12 && this.learned !== this.quality) { this.learned = this.quality; this.onlearn?.(this.quality); }
    if (!bad) { this.fall = null; return; } if (f.bad < 2 && fps > 24) return;
    const half = fps > 27 && fps < 33; if (!this.fall || (half && !this.fall.half)) this.fall = { from: l, half }; const F = this.fall; F.half &&= half;
    // 一路从 30 帧降下来，分辨率降了、画质档也降了，还是 30：不是显卡慢，是系统锁了帧率（省电模式）。画质还给玩家
    if (F.half && l < F.from && (F.from - l >= 3 || !l)) { this.fall = null; this.locked = true; if (this.coarse) { this._level(Math.min(3, F.from)); return; } this.fails = {}; this._level(F.from); return; } // 平板上分不清是锁帧还是真卡，还给高画质只会更烫：停在省的那一级
    if (!l) return; const s = l % 3; let to = half && s ? l - s : l - 1; // 卡在 30 帧上时一步降到最低分辨率，早点见分晓
    if (!half) while (to > 0 && costOf(to) > costOf(l) * (fps / 54)) to--; // 按比例估一估，直接降到够快的那一级
    for (let i = to + 1; i <= l; i++) { const k = (this.kind || '') + i; this.fails[k] = (this.fails[k] || 0) + 1; } this._level(to);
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

/** 自定义着色器每种源码留一份不释放：全放掉的话，three 下次会给同一段源码发新编号，keepPrograms 留着的程序就认不出来了 */
const stayed = new Set(); let gpu = null;
function stay(m) {
  if (!m.isShaderMaterial) return false; const k = m.vertexShader + m.fragmentShader; if (stayed.has(k)) return false; stayed.add(k);
  m.uniforms = Object.fromEntries(Object.entries(m.uniforms).map(([n, u]) => [n, u.value?.isTexture ? { value: null } : u])); const p = gpu?.properties.get(m); if (p?.uniforms) p.uniforms = m.uniforms; return true; // 只占着源码，不占贴图（渲染器自己记的那一份也得换，不然贴图还被它拽着）
}

/** 释放一棵场景树（几何体、材质、贴图）。带 userData.shared 的资源跳过 */
export function disposeTree(root) {
  root.traverse((o) => {
    if (o.geometry && !o.geometry.userData?.shared) o.geometry.dispose();
    if (o.material) for (const m of [].concat(o.material)) {
      if (m.userData?.shared) continue;
      for (const k in m) if (m[k]?.isTexture && !m[k].userData?.shared && m[k] !== root.environment) m[k].dispose();
      if (!stay(m)) m.dispose();
    }
    if (o.isInstancedMesh || o.isBatchedMesh) o.dispose();
  });
}
