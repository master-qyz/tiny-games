// 渲染引擎：渲染器、画质分级、动态分辨率、镜头震动、环境反射。后期在 post.js，地面倒影在 reflect.js
import * as THREE from 'three';
import { PadSafety, sample, compareLight, inspectPad } from './padSafety.js';
import { Flex, flexKey } from './flex.js';
import { streetAssets } from './padPass.js';
import { PadFrame } from './padFrame.js';
import { Post, LOOK } from './post.js';
import { makeEnv, remakeEnvs } from './envs.js';
import { dropShadow, leanShadow } from './shadow.js';
import { onRebake, rebakeAll } from './rebake.js';
import { gpuBytes } from './gpuBytes.js';
import { prefs, setPref } from './prefs.js';

import { QUALITY, TOUCH, PAD_MANUAL, PAD_LITE, PAD_RENDER, ENTRY, PACE as P } from '../data/tune/quality.js';
export const TIERS = ['low', 'mid', 'high', 'ultra'];
/** 平板和手机。接了键盘触控板的 iPad 会自称鼠标、自称 Mac，要另外认 */
const handheld = () => !!globalThis.matchMedia?.('(pointer: coarse)').matches || (navigator.maxTouchPoints > 1 && /Mac|iP(ad|hone)/.test(navigator.platform || ''));
// 嵌套的零毫秒定时器会被浏览器拉长。每次让出一个任务，旧版 Safari 用消息队列。
let port;
const pending = [];
export const breathe = () => new Promise(ok => {
  if (globalThis.scheduler?.postTask) { scheduler.postTask(ok); return; }
  if (!globalThis.MessageChannel) { setTimeout(ok, 0); return; }
  if (!port) {
    port = new MessageChannel();
    port.port1.onmessage = () => { pending.shift()(); if (!pending.length) port.port1.unref?.(); };
  }
  pending.push(ok); port.port1.ref?.(); port.port2.postMessage(0);
});

// 只在搭景、拆景的循环里用。到点才开一个新任务，别让每件家具都多等一次定时器。
export function sliceWork(engine) {
  let end = performance.now() + ENTRY.slice;
  return () => { if (engine.mobile && performance.now() >= end) return breathe().then(() => { end = performance.now() + ENTRY.slice; }); };
}

// 触屏试画：等 GPU 的时候让幕布照常动。围栏排在本帧的命令后面，不需要把像素拷回主存。
async function waitFrame(gl) {
  const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (!sync) return false;
  try {
    gl.flush(); const limit = performance.now() + P.timeout;
    while (!document.hidden && !gl.isContextLost()) {
      const v = gl.clientWaitSync(sync, 0, 0);
      if (v !== gl.TIMEOUT_EXPIRED) return v === gl.CONDITION_SATISFIED || v === gl.ALREADY_SIGNALED;
      if (performance.now() > limit) return true; // 已经慢到足以下调，不为一次测量无限等
      // 等显卡时别忙轮询，给浏览器留出交付围栏的机会。
      await new Promise(ok => setTimeout(ok, 0));
    }
    return true;
  } finally { gl.deleteSync(sync); }
}

export class Engine {
  /** learned：以前自动档稳定在哪一档（只当起点）；onlearn(档位)：在一档上稳定跑了一阵后回报，由存档记住 */
  constructor(canvas, { quality = 'auto', learned = null, onlearn = null } = {}) {
    this.safety = new PadSafety(); this.canvas = canvas; this.learned = learned; this.onlearn = onlearn;
    // r188 自己申请上下文时会把 alpha 固定为 true。触屏先拿不透明画布，深度留给低档直出，抗锯齿在离屏做。
    const attrs={alpha:false,depth:true,stencil:false,preserveDrawingBuffer:false,premultipliedAlpha:true,antialias:false,powerPreference:'high-performance'};
    const context=handheld()?canvas.getContext('webgl2',attrs):null;
    this.renderer = new THREE.WebGLRenderer({canvas,context,...attrs});
    this.renderer.toneMapping = THREE.NoToneMapping; // 色调映射在合成时统一做
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.memory = gpuBytes(this.renderer.getContext(), handheld());
    this.renderer.keepPrograms = ENTRY.programs; this.post = new Post(this.renderer);
    this.env = makeEnv(this.renderer, 'studio', {});
    this.trauma = 0;
    this.shakeScale = 1;
    this.shakeT = 0;
    this.bloom = { strength: 0.35, radius: 0.55, threshold: 1.05 }; // 场景可在 enter() 里调整
    this.look = { ...LOOK };
    /** 瞬时画面效果，每帧自动衰减：speed 速度模糊 0~1，chroma 边缘色散 0~1，flash 闪白 0~1，gray 褪色 0~1，vignette 额外暗角 0~1 */
    this.kick = this.post.kick; this.hold = { speed: 0, chroma: 0, flash: 0, gray: 0, vignette: 0, red: 0 }; // hold：持续值，由场景每帧写
    this.onResize = new Set(); this.onQuality = new Set();
    this.calm = 0; this.scale = 1; this._fps = {};
    onRebake('env', (R) => { const swap = remakeEnvs(R), s = this.scene; if (s?.environment) s.environment = swap.get(s.environment) || s.environment; this.env = swap.get(this.env) || this.env; this.onEnv?.(this.env); });
    this.setQuality(this.safety.force === '1' ? 'auto' : quality);
    addEventListener('resize', () => this.resize());
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
    this.resize();
  }

  /** 'auto' | 'low' | 'mid' | 'high' | 'ultra'。fresh：玩家亲手选的，忘掉以前自动降档的结论，从头试 */
  setQuality(q, fresh = false) {
    if(fresh && this.coarse && (this.auto?'auto':this.quality)!==q){
      this.flex?.reset();if(prefs.flex)setPref('flex',null);
    }
    this.auto = q === 'auto'; if (fresh) { this.learned = null; if (this.auto) this.onlearn?.(null); }
    this.coarse = handheld() || this.auto && this.safety?.force === '1';
    const old = this.learned; this.saved = old?.device === (this.coarse ? 'touch3' : 'pc') ? { ...old.levels } : {};
    this.start = this.touchAuto ? P.start : P.top; this.ceiling = this.touchAuto ? P.touch.length - 1 : P.top;
    if (this.auto) this._pick(this.touchAuto || !TIERS.slice(0, -1).includes(old) ? this.start : TIERS.indexOf(old) * 3 + 2);
    else { this.quality = TIERS.includes(q) ? q : 'high'; this.scale = 1; }
    this.stood = {}; this.capped = this.half = false; this.resetPace();
    this._apply();
  }
  /** 0 低 … 3 极致 */
  get tier() { return TIERS.indexOf(this.quality); }
  _config() {
    if (!this.touchAuto) return this.fastPath ? PAD_MANUAL[this.quality] : this.coarse && this.safety?.reason && PAD_LITE[this.quality] || QUALITY[this.quality];
    const extra = P.detail[this._touch - 6];
    return extra ? {...TOUCH.mid,...extra} : TOUCH[this.quality];
  }
  _apply() {
    this.pad?.release();
    this.fastPath = this.coarse && (this.auto || !!PAD_MANUAL[this.quality]) && !this.safety.off;
    const c = this.cfg = this._config();
    if (c.flex) this.flex ||= new Flex();
    this.renderer.shadowMap.enabled = c.shadow;
    this.shadowMapSize = c.map || 1024;
    this.shadowAge = Infinity;
    if (this.fastPath) { this.pad ||= new PadFrame(this); this.safety.arm?.(); }
    if (this.pad) this.renderer.setOpaqueSort(this.fastPath ? this.pad.order : null);
    this.post.setup(this.fastPath || c === PAD_LITE[this.quality] ? c : QUALITY[this.quality], this.coarse, this.fastPath);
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
  restore(scene) { this.scene = scene; if (this.pad && !this.safety.off) this.pad.attach(); this.post.warm = false; rebakeAll(this.renderer); this._apply(); }
  resize(force) {
    const p = this.canvas.parentElement, w = Math.max(1, p.clientWidth), h = Math.max(1, p.clientHeight);
    if (!force && w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    const pr = Math.min(devicePixelRatio || 1, this.cfg.pr, Math.sqrt((this.cfg.mp[this.coarse ? 0 : 1] * 1e6) / (w * h))) * this.scale * (this.touchAuto ? Math.min(1,prefs.sharp || 1) : this.fastPath ? 1 : prefs.sharp || 1); this.renderer.setPixelRatio(this.touchAuto ? Math.min(pr, devicePixelRatio || 1) : pr); this.renderer.setSize(w, h, false);
    this.pw = this.canvas.width; this.ph = this.canvas.height; this.post.size(this.pw, this.ph);
    if(this.flexible && this.kind && !this.fixedView && this.flex.key!==flexKey(this))this.flex.enter(flexKey(this),this.family,!this.checking);
    this.onResize.forEach((f) => f(w, h));
  }
  /** 竖屏时返回 >1，用于把相机拉远 */
  get portrait() { return Math.max(1, Math.min(1.7, (this.h / this.w) * 1.1)); }

  shake(a) { this.trauma = Math.min(1, this.trauma + a); }
  /** 换场景时设定画面基调；没写的项回到默认值，传 {} 即全部还原 */
  setLook(o = {}) { this.look = { ...LOOK, ...o, ao: o.ao === null ? null : { ...LOOK.ao, ...o.ao } }; for (const k in this.hold) this.hold[k] = this.kick[k] = 0; this.warning = ''; this.setHole(null); return this.look; }
  /** 屏幕上不吃特效的矩形（画中画）。像素 {x,y,w,h}（左上原点），null 取消 */
  setHole(r) { if (r) this.post.hole.set(r.x / this.w, 1 - (r.y + r.h) / this.h, (r.x + r.w) / this.w, 1 - r.y / this.h); else this.post.hole.set(0, 0, 0, 0); }
  /** 瞬时效果：pulse('flash', 0.5)。取当前值与新值中较大的，随后自动衰减 */
  pulse(k, v) { this.kick[k] = Math.max(this.kick[k], v); }

  get flexible() { return !this.auto && this.fastPath && !!this.cfg.flex; }
  get pixels() { return this.post.vw * this.post.vh; }

  render(scene, camera, dt = 0.016, direct = false, full = false) {
    // 触屏在投影前按镜头范围裁小，老街也逐帧更新，不让大图隔帧出现。
    const sm=this.renderer.shadowMap,old=sm.autoUpdate;
    if(this.fastPath && sm.enabled)sm.autoUpdate=true;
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
    if (this.coarse) {
      const e = this.post.edge, w = P.warn[this.warning];
      if (w) e.fromArray(w); else e.set(0, 0, P.warn.hot[2], 0);
      if (e.y) {
        const a = PAD_RENDER.alarm; e.x = a.strength; e.y = a.floor + (1-a.floor) * (.5 - .5 * Math.cos(this.post.t * 2*Math.PI/a.beat));
      }
      if (K.red) { e.x = Math.max(e.x, K.red); e.z = P.warn.hot[2]; e.w = 0; e.y = 0; }
    }
    const draw = () => { if (direct) { this.renderer.setRenderTarget(null); this.renderer.render(scene, camera); if (this.fastPath) this.safety.stage(this.pad.gl,'main'); } else this.post.render(scene, camera, this.look, this.bloom, dt, this.scale, this.fastPath && this.safety); }; // direct：体检的“关后期”那一项
    if (!this.fastPath) draw();
    else {
      const t = this.post.t;
      try {
        if (this.flexible) this.post.view(full || direct ? 1 : this.flex.s);
        this.pad.reuse = this.flexible && !full && !direct && !this.fixedView && this.limit===P.cap && dt>0 && dt<=PAD_RENDER.reuse.gap;
        this.pad.begin(this.look, this.post.edge, camera);
        draw();
        const why = this.pad.fault || this.safety.error(this.pad.gl,'post');
        if (why && !this.pad.gl.isContextLost()) this._fallback(why);
      } catch (err) {
        console.warn(err);
        if (!this.pad.gl.isContextLost()) { if (this.pad.fault || this.safety.trip(err, this.kind)) this._fallback(this.pad.fault || 'draw'); else this._recover(); }
      }
      if (!this.fastPath) { this.post.t = t; if (this.cfg.reflect) scene.userData.reflect?.render(scene,camera); draw(); }
    }
    sm.autoUpdate = old; K.chroma = c0;
    camera.position.set(px, py, pz); camera.rotation.z = rz;
  }
  // 画到一半抛了错：把 three 和借来的东西都放回原位，这一帧不画（屏幕上还是上一帧），下一帧接着走新画法
  _recover() {
    const r = this.renderer, a = r.padAccess, p = this.pad; a?.reset?.(); if (a) a.casters = a.flat = null; if (p?.root) p.root.children.length = 0;
    if (p) { p.mat = p.pending = p.casting = p.shadow = null; p.resolve = false; } r.autoClear = true; r.setRenderTarget(null); r.resetState();
  }
  // 不换场景，不重走逻辑、计时和震屏。原材质一直留着，出错也能在浏览器交出这一帧前补画。
  _fallback(why) {
    const r = this.renderer;
    this.safety.stop(why); this.fastPath = false; this.pad.release(); this.pad.fault = this.pad.mat = null;
    r.setOpaqueSort(null); r.setRenderTarget(null); r.resetState(); r.autoClear = true;
    // 手选还要还原投影尺寸、倒影和画布上限。出错的这一帧也用原来的地面。
    if (!this.auto) { this._apply(); this.renderer.shadowMap.autoUpdate = true; return; }
    this.post.setup(QUALITY[this.quality], true); this.post.size(this.pw,this.ph);
    this.shadowAge = Infinity;
  }
  /** 体检对照：同一局、同一分辨率临时换回标准画法，再换回来。不记故障，不动画质级 */
  swap(fast) {
    if (!this.pad || this.safety.off || fast === this.fastPath) return;
    this.pad.release(); this.flex?.reset(); this.fastPath = fast; this.renderer.setOpaqueSort(fast ? this.pad.order : null);
    this.post.setup(fast ? this.cfg : QUALITY[this.quality], this.coarse, fast); this.post.size(this.pw, this.ph); this.shadowAge = Infinity;
  }
  // 黑幕内两次绘制之间不让逻辑、粒子和动画走一步。先试新程序，再用原材质和完整后期画同一镜头。
  _verify(scene, camera) {
    const r = this.renderer, gl = this.pad.gl, p = this.post, old = new Post(r);
    try {
      const at = performance.now(); inspectPad(this,'shadow',()=>this.render(scene,camera,0,false,true));
      if (!this.fastPath || gl.isContextLost()) return;
      const a = sample(gl);
      if (!this.level && !Number.isFinite(this.probeMs)) this.probeMs = performance.now() - at; // 已等到直出帧画完，最低档不用再读一次
      this.fastPath = false; this.pad.release(); r.setOpaqueSort(null);
      old.setup(QUALITY[this.quality],true); old.size(p.w,p.h); old.t = p.t;
      old.edge.copy(p.edge); old.hole.copy(p.hole); Object.assign(old.kick,p.kick);
      old.render(scene,camera,this.look,this.bloom,0,this.scale);
      const b = sample(gl);
      this.fastPath = true; r.setOpaqueSort(this.pad.order);
      const fault = compareLight(a,b) || this.safety.error(gl,'verify');
      if (fault && !gl.isContextLost()) this._fallback(fault);
      this.safety.arm?.();
    } catch (err) { this.safety.note('verify', err, this.kind); this._recover(); this._fallback('probe'); console.warn(err); }
    finally { old.free(); if (this.flexible) p.view(this.flex.s); }
  }
  /** 拍一张 w × h 像素的照片，返回普通的 2D canvas：头版、合影、存档缩略图用。画面效果照现在的来，不带镜头震动。等于多画一帧还要重建缓冲，别每帧叫 */
  shot(scene, camera, w = 800, h = 600) {
    const R = this.renderer, asp = camera.aspect, tr = this.trauma, out = Object.assign(document.createElement('canvas'), { width: w, height: h }); this.trauma = 0;
    try { [this.w, this.h] = [w, h]; R.setPixelRatio(1); R.setSize(w, h, false); this.post.size(w, h); this.render(scene, camera, 0, false, true); out.getContext('2d').drawImage(this.canvas, 0, 0, w, h); } // 画完马上抄，不用留着画布的缓冲
    finally { this.trauma = tr; camera.aspect = asp; camera.updateProjectionMatrix(); this.resize(true); if (this.flexible) this.post.view(this.flex.s); }
    return out;
  }
  /**
   * 转场黑幕里把整个场景（含暂时隐藏的火焰、碎片、路障）的着色器先编译好，免得第一次出现时卡一下。
   * views：额外的离屏镜头 [[camera, renderTarget]]；最多等 1.5 秒，没编完就留给首帧
   */
  async warm(scene, camera, views = [], curtain = false, preview = false) {
    const R = this.renderer, jobs = [], rf = scene.userData.reflect, fast = this.fastPath; this.scene = scene; this.shadows();
    const street=fast && this.kind==='street' && (curtain || preview);
    scene.userData.streetView?.(camera); // 趁黑幕先备好老街的投影索引和入批名单，开幕第一帧可以直接用。
    try {
      if (!this.post.warm) { this.post.compile(); this.post.warm = true; }
      const list = [[camera, this.post.rt], ...views]; if (rf && this.cfg.reflect) { rf.render(new THREE.Scene(), camera); if (rf.rt) list.push([rf.cam, rf.rt]); }
      for (const [cam, rt] of list) {
        // 同层的地板倒影和主镜头都画到线性离屏目标。不同层的后视镜、湿路只编入镜物件。
        if (!this.mobile && cam !== camera && cam.layers.mask === camera.layers.mask && rt && this.post.rt && !rt.isXRRenderTarget) continue;
        if (!this.mobile && cam === camera && !views.length) { R.setRenderTarget(rt); jobs.push(R.compileAsync(scene, cam)); continue; }
        // 第一次只供量帧用，先别编藏着的和后视镜。分批时从正式场景取灯光，不改变材质变体。
        if (preview && cam !== camera) continue;
        const all = [], sub = new THREE.Group(), seen = new Set();
        const add = o => {
          const m = o.material; if (!m || !o.layers.test(cam.layers)) return;
          if (!Array.isArray(m)) {
            const a = o.geometry?.attributes, k = [m.id, o.type, !!o.isInstancedMesh, !!o.isBatchedMesh, !!o.instanceColor, !!a?.normal, a?.color?.itemSize, !!a?.tangent, !!o.geometry?.morphAttributes?.position].join('/');
            if (seen.has(k)) return; seen.add(k);
          }
          all.push(o);
        };
        if (preview) scene.traverseVisible(add); else scene.traverse(add);
        const pack = this.mobile ? ENTRY.compile : all.length;
        for (let i = 0; i < all.length; i += pack) {
          const batch = all.slice(i, i + pack); sub.traverse = visit => batch.forEach(visit);
          R.setRenderTarget(rt); jobs.push(this.fastPath ? this.pad.compile(sub, cam, cam !== camera, scene) : R.compileAsync(sub, cam, scene));
          R.setRenderTarget(null); if (i + pack < all.length) await (street ? new Promise(requestAnimationFrame) : breathe());
        }
      }
    } catch (e) { if (this.fastPath) this._fallback('compile'); console.warn('着色器预编译失败', e); } finally { R.setRenderTarget(null); }
    let timer; const settled = await Promise.race([Promise.allSettled(jobs), new Promise((r) => { timer = setTimeout(r, P.timeout); })]); clearTimeout(timer);
    if (street && this.fastPath && this._uploaded!==scene && !R.getContext().isContextLost()) {
      await streetAssets(this,scene,camera);this._uploaded=scene;
    }
    if (this.fastPath && !R.getContext().isContextLost()) {
      // 车库的镜头进门时才摆好，预编时不能抢占画布。
      const why = settled?.some(p => p.status === 'rejected') ? 'compile' : this.safety.check(R);
      if (why) this._fallback(why); else if (curtain) this._verify(scene,camera);
    }
    if (fast && !this.fastPath) return this.warm(scene, camera, views, false, preview);
    this.calm = performance.now() + P.warm; this.resetPace();
  }
  // ---------- 自动画质 ----------
  // 数字越大画面越好。手机和平板的自动档有自己的分辨率表，不会影响手选档和电脑。
  get touchAuto() { return this.auto && this.coarse; }
  // 镜子、骨骼和公路合批也用触屏画法，只有自动档可以升降级。
  get mobile() { return this.touchAuto || this.fastPath; }
  get level() { return this.touchAuto ? this._touch : this.tier * 3 + P.scale.indexOf(this.scale); }
  get limit() { return Math.min(P.cap, prefs.cap || P.cap, this.auto && this.capped ? P.low : P.cap); }
  _pick(l) { this._touch = l; this.quality = TIERS[this.touchAuto ? Math.min(1, Math.floor(l / 3)) : Math.floor(l / 3)]; this.scale = this.touchAuto ? P.touch[l] : P.scale[l % 3]; }
  /** 体检量过有余量：以前没撑住的记录作废，重新往清晰里试 */
  headroom(ok) { if (!ok || !this.touchAuto) return; this.fails = {}; for (const k in this.saved) if (k.startsWith('top:')) delete this.saved[k]; }
  _level(l, calm = P.settle) {
    const was = this.quality, prev=this._touch; this._pick(l); this.calm = performance.now() + calm; this.resetPace();
    if (was !== this.quality) this._apply();
    else {
      // 两个清晰档只改缓冲尺寸，不重新选材质、编程序或重建后期。
      if (this.touchAuto && (l > 5 || prev > 5)) {
        this.cfg=this._config(); if (this.fastPath) this.post.cfg=this.cfg;
        this.shadowMapSize=this.cfg.map; this.shadows(); this.shadowAge=Infinity;
      }
      this.resize(true);
    }
  }
  resetPace() {
    this.flex?.resume(); this.lastCpu = null;
    if (!this.auto) this.cause = '';
    Object.assign(this._fps, { live: 0, frames: 0, slow: 0, t: 0, n: 0, bad: 0, good: 0, sum: 0, cpu: 0, dev: 0, clipped: 0, busy: 0, retry: 0, late: 0 });
    this.trend = { t: 0, n: 0, time: 0, cpu: 0 }; this.locked = false;
  }
  // 各场景分开记。存档只认本设备这套分级表，旧的触屏档第一次读时自动失效。
  rest(name = '',special = false) {
    if (this.kind) this.stood[this.kind] = { l: this.level, cap: this.capped, half: this.half };
    if (this.pad) { this.pad.keys.length = 0; this.pad.release(); }
    this.family=special?'special':name;
    if(this.flexible && this.pw && !this.fixedView)this.flex.enter(flexKey(this),this.family,!this.checking);
    else this.flex?.reset();
    this._uploaded=null;this.scene = null; this.kind = name; this.shadowAge = Infinity; this.resetPace(); this.probeMs = Infinity; this.cause = ''; this.blame = this.test = null; const o = this.stood[name];
    this.half = o?.half || false; this.capped = !this.touchAuto && !this.half && !!o?.cap;
    if (!this.auto) return;
    const saved = this.saved?.[name], l = Math.min(o?.l ?? (Number.isInteger(saved) && saved >= 0 ? saved : this.start ?? this.level), this.ceiling ?? P.top);
    if (l !== this.level) this._level(l);
  }
  // 黑幕里等 GPU 完成，桌面读一个像素，触屏自动档用围栏。每次试画后交还主线程，不把几帧挤在同一项任务里。画不动就降，触屏画得很轻松就往更清晰的几级升。
  async probe(scene, camera) {
    if(this.flexible && !this.fixedView && !document.hidden){
      const gl=this.renderer.getContext();
      if(this.flex.known && !this.flex.ready)return false;
      // 上一帧可能还在传贴图。先等队列清空，试画只计提交到围栏完成。没有围栏才读一个像素。
      const fence=await waitFrame(gl),px=fence?null:new Uint8Array(4);
      if(!fence)gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);
      await this.flex.start(async()=>{
        if(!this.flexible || document.hidden || gl.isContextLost())return;
        const t=performance.now();this.render(scene,camera,0);
        if(!fence)gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);
        if(this.flexible && (!fence || await waitFrame(gl)) && !document.hidden && !gl.isContextLost())return performance.now()-t;
      },this.limit);
      return false;
    }
    if (!this.auto || document.hidden) return false;
    const gl = this.renderer.getContext(), px = new Uint8Array(4); let ms = Infinity;
    for (let i = 0; i < P.probe; i++) {
      await breathe(); if (document.hidden || gl.isContextLost()) return false;
      const t = performance.now(); this.render(scene, camera, 0);
      if (!this.mobile || !await waitFrame(gl)) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      if (document.hidden || gl.isContextLost()) return false;
      ms = Math.min(ms, performance.now() - t); if (ms <= P.fast && !this.touchAuto) break;
      // 首次提交还要传贴图，慢时再量一次。两次都超过最低档的时间预算，就不用第三次。
      if (this.touchAuto && i && ms * P.work[0] > P.tough[1] * P.work[this.level]) break;
    }
    return this._judge(ms, this.level);
  }
  _judge(ms, l) {
    if (!l) this.probeMs = ms;
    if (this.touchAuto) {
      // 试画不含下一次输入和逻辑，留出余量。按直出、合成两条路径估价，黑幕里一次选到合适档。
      let to = l; this.tried = ms; if (ms > P.tough[0]) while (to && ms * P.work[to] > P.tough[1] * P.work[l]) to--;
      const top = Math.min(this.ceiling, this.saved?.['top:' + this.kind] ?? P.touch.length - 1);
      if (to === l && l >= P.start) while (to < top && ms * P.work[to + 1] <= P.lift * P.work[l]) to++;
      if (to === l) return false;
      const was = this.quality; this._level(to); return was !== this.quality;
    }
    if (ms <= P.slow || !l) return false;
    const cost = (i) => P.cost[Math.floor(i / 3)] * (.25 + .75 * P.scale[i % 3] ** 2);
    let to = l; while (to && ms * cost(to) > P.fit * cost(l)) to--;
    this._level(to); return Math.floor(to / 3) !== Math.floor(l / 3);
  }
  // 只比较同一段、同一级连续三个等长窗口。截掉单次长停顿，主线程在垂直同步掩盖掉帧前也能看出趋势。
  _hot(dt, cpu) {
    const h = this.trend; h.t += dt; h.n++; h.time += Math.min(dt * 1000, P.spike); h.cpu += Math.min(cpu, P.spike);
    if (h.t < P.period) return false;
    const ms = h.time / h.n, work = h.cpu / h.n, rising = (v, p, b, min) => v >= min && v >= b * P.heat && v >= p * P.rise && p >= b * P.rise;
    const hot = rising(ms, h.ms, h.prev, P.hotFrame) || rising(work, h.work, h.old, P.hotCpu);
    Object.assign(h, { prev: h.ms, old: h.work, ms, work, t: 0, n: 0, time: 0, cpu: 0 }); return hot;
  }
  _remember(l) {
    if (!this.kind || this.saved?.[this.kind] === l) return;
    (this.saved ||= {})[this.kind] = l; this.learned = { device: this.coarse ? 'touch3' : 'pc', levels: { ...this.saved } };
    this.onlearn?.(this.learned);
  }
  // 按实际交帧计数。暂停页也能看当前帧率，但停顿、换档和暂停不能拼成连续五秒。
  watchFrames(dt, playing, canOffer = true) {
    const f = this._fps;
    if (f.playing !== playing) { f.playing = playing; f.slow = f.live = f.frames = 0; }
    if (!(dt > 0)) return false;
    if (dt >= PAD_RENDER.slowSeconds) f.slow = f.live = f.frames = 0;
    f.live += dt; f.frames++;
    if (f.live + 1e-8 < P.badge && f.slow + f.live + 1e-8 < PAD_RENDER.slowSeconds) return false;
    const rate = f.frames / f.live;
    this.fps = Math.round(rate); this.onRate?.();
    f.slow = playing && !this.auto && !this.asked && rate + 1e-8 < P.floor ? f.slow + Math.min(f.live, P.badge * f.frames) : 0;
    f.frames = f.live = 0;
    if (!canOffer || this.asked || f.slow + 1e-8 < PAD_RENDER.slowSeconds) return false;
    this.asked = true; return true;
  }
  _adapt(dt, cpu = 0) {
    if (document.hidden || this.frozen || !(dt > 0)) return;
    if (this.flexible) { this.flex.step(dt,cpu,this.limit,false); this.cause=this.flex.cause; return; }
    const f = this._fps, l = this.level, idle = performance.now() < this.calm;
    if (this.auto && !idle && l && this._hot(dt, cpu)) {
      this.cause = 'heat'; this.ceiling = l - 1; this._level(l - 1); return;
    }
    const manual = prefs.cap && prefs.cap < P.cap;
    if (this.touchAuto && this.capped && !manual && !idle) {
      // 只在平稳时探一次。恢复后正常收集完整窗口，偶然一帧慢不会马上又关上。
      f.retry += dt;
      if (f.retry >= P.retry && dt <= P.spike / 1000 && cpu < P.retryBusy && f.busy <= f.n * P.busyRatio) {
        this.capped = this.locked = false; this.cause = ''; this.resetPace(); return;
      }
    }
    if (cpu >= P.busy) f.busy++; if (dt > P.late / this.limit) f.late++;
    f.t += dt; f.n++; f.cpu += cpu; f.dev = Math.max(f.dev, Math.abs(1000 * dt - 1000 / P.low)); f.clipped += Math.min(dt, P.spike / 1000);
    if (f.t < P.seconds) return;
    const fps = f.n / f.t, rate = f.n / f.clipped, work = f.cpu / f.n, late = f.late / f.n, steady = f.dev < P.jitter && Math.abs(fps - P.low) < P.lockGap, secs = f.t;
    const clear = work < P.retryBusy && f.busy <= f.n * P.busyRatio;
    f.t = f.n = f.cpu = f.dev = f.clipped = f.busy = f.late = 0;
    if (!this.auto || idle) return;
    if (this.touchAuto && !manual && (l || !this.capped && (late <= P.share || rate >= this.limit * P.drop / P.cap))) return this._tune(l, { late, rate, fps, work, steady, secs });
    const bad = rate < Math.min(this.limit * P.drop / P.cap, l ? P.drop : P.floor);
    if (!bad) {
      f.bad = 0;
      if (!this.capped) { this.locked = this.half = false; this.cause = ''; }
      if (!manual && (f.sum += secs) >= P.learn) this._remember(l);
      return;
    }
    f.sum = 0; this.cause = work >= P.busy ? 'cpu' : 'gpu';
    if (++f.bad < (rate >= P.mild ? P.patient : P.bad) && fps > P.panic) return; // 只差几帧就多看一会，免得一阵忙乱连降好几级
    // 光有整齐的 30 帧还不够。必须降过档、最低档也实测过、主线程很空。缺了任何一条都按真慢处理。
    const half = !manual && steady && work < P.idle;
    if (!l) {
      this.locked = !!(half && this.half && this.probeMs < P.fast && !this.capped);
      if (this.locked) this.cause = 'lock';
      else if (rate < P.floor && !manual && !this.capped) {
        if (!this.touchAuto || clear && f.bad >= P.bad) { this.capped = true; f.retry = 0; }
        else if (!clear) this.cause = 'cpu';
      }
      if (this.touchAuto && !manual && f.bad >= P.bad) this._remember(l);
      return;
    }
    this.half = half;
    this._level(Math.max(0, l - (rate < P.floor ? Math.max(1, l % 3) : 1)));
  }
  // 触屏自动档的一窗。先问“降清晰度管不管用”，管用才降；不管用就待在清晰的那级，把原因记成别的。
  _tune(l, s) {
    const f = this._fps, k = this.kind, t = this.test, ms = 1000 / s.fps, ok = s.late <= P.share || s.rate >= this.limit * P.drop / P.cap, F = (this.fails ||= {})[k];
    if (t) {
      this.test = null; const why = s.work >= P.busy ? 'cpu' : s.steady ? 'lock' : 'other';
      if (!ok && s.late > t.late * P.same && ms > t.ms * P.gain) { this.blame = k; this.cause = why; this.locked = why === 'lock'; const locked = this.locked; this._level(t.l); this.locked = locked; return; }
      this.cause = 'gpu'; return this._fail(t.l, ok ? t.l - (t.ms > 36 ? 2 : 1) : l - 1);
    }
    if (ok) {
      f.bad = 0; this.half = false; if (this.blame !== k) { this.locked = false; this.cause = ''; }
      if ((f.sum += s.secs) >= P.learn) this._remember(l);
      const top = Math.min(this.ceiling, this.saved?.['top:' + k] ?? P.touch.length - 1);
      if (s.late <= P.still && s.rate >= this.limit * P.even && s.work <= P.idle && l < top && this.fastPath) { if ((f.good += s.secs) >= P.climb * (F?.l === l + 1 ? 6 : 1)) this._level(l + 1); } else f.good = 0; // 刚没撑住的那级，多等一分钟再试
      return;
    }
    f.sum = f.good = 0; if (this.blame === k) return;
    this.cause = s.work >= P.busy ? 'cpu' : 'gpu';
    if (++f.bad < (s.rate >= P.mild ? P.patient : P.bad) && s.fps > P.panic) return;
    if (l > 4) { this.test = { l, late: s.late, ms }; return this._level(Math.max(3, l - P.dive), P.settle / 5); }
    this.half = s.steady && s.work < P.idle; this._fail(l, Math.max(0, l - (s.rate < P.floor ? Math.max(1, l % 3) : 1)));
  }
  // 第 l 级没撑住，退到 to。同一级两次都不行就记进存档，以后不再往那级升
  _fail(l, to) {
    const k = this.kind, F = this.fails[k], n = F?.l === l ? F.n + 1 : 1; this.fails[k] = { l, n };
    if (n > 1) { (this.saved ||= {})['top:' + k] = l - 1; this.saved[k] = null; this._remember(to); }
    this._level(to);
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
export function disposeTree(root, engine) {
  const release = (o) => {
    if (o.geometry && !o.geometry.userData?.shared) o.geometry.dispose();
    if (o.material) for (const m of [].concat(o.material)) {
      if (m.userData?.shared) continue;
      for (const k in m) if (m[k]?.isTexture && !m[k].userData?.shared && m[k] !== root.environment) m[k].dispose();
      m.dispose();
    }
    if (o.isInstancedMesh || o.isBatchedMesh) o.dispose();
  };
  if (!engine?.mobile) { root.traverse(release); return; }
  // 切场景才分段，局内拆单件仍然同步。先固定顺序，避免遍历一半有人移除子节点。
  return (async () => {
    const all = [], pause = sliceWork(engine); root.traverse(o => { if (o.geometry || o.material) all.push(o); });
    for (const o of all) { release(o); const wait = pause(); if (wait) await wait; }
  })();
}
