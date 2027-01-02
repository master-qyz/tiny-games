// 音频总管：总线、限流、循环声、配乐、预热。所有素材程序合成，见 synth / sfx / loops / tracks。
//   音效 → 干声/两档混响 ┐
//   循环 → loopBus ──────┼→ sfxBus ┐
//   配乐 → 暂停低通 → 闪避 → musicBus ┴→ 压限 → 软削波 → 输出
import { PACE } from '../data/tune/quality.js';
import { makeRng, clamp } from '../core/util.js';
import { SFX, SFX_NAMES, BLOCKS, renderVariant } from './sfx.js';
import { LOOPS, LOOP_NAMES, LOOP_BLOCKS, LoopVoice, loopBuffers, loopReady, putLoop, dropLoop } from './loops.js';
import { Music, TRACK_NAMES, samplesOf, warm, isWarm } from './music.js';
import { toBuffer, track, sweep, VOICES, LAZY, putSample } from './synth.js';
import { SR } from './dsp.js';
import SynthWorker from './worker.js?worker&inline';

export { SFX_NAMES, LOOP_NAMES, TRACK_NAMES };
const ROOM = [0, 0.16, 0.42]; // 音效混响三档
const NEXT = { title: 'heist', heist: 'escape', escape: 'result' }; // 放着这首的时候，下一场景要用的那首；没写的是 heist
const PRE = { casino: 'tg_', mansion: 'ms_', mint: 'mt_', port: 'pt_' }; // 特殊地点自己的声音按这个前缀起名（E 稿 17 节）
const curve = (v) => clamp(v ?? 0, 0, 1) ** 1.6; // 滑杆 → 增益，听感更线性

/** 立体声板式混响脉冲：早期反射 + 逐渐变暗的扩散尾巴 */
function impulse(ctx, sec = 1.25) {
  const n = Math.round(sec * SR), b = ctx.createBuffer(2, n, SR), r = makeRng(4242);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c); let lp = 0;
    for (let i = 0; i < n; i++) { const t = i / SR; lp += (r() * 2 - 1 - lp) * (0.62 * Math.exp(-t * 2.4) + 0.07); d[i] = t < 0.011 ? 0 : lp * Math.exp((-6.2 * t) / sec) * Math.min(1, (t - 0.011) / 0.012); }
    for (const [ms, g] of [[13, 0.7], [19, -0.5], [29, 0.42], [37, 0.33], [47, -0.26]]) d[Math.round(((ms + c * 2.7) / 1000) * SR)] += g;
  }
  return b;
}
/** 软削波曲线：0.75 以下完全透明，之上平滑压到 0.98 */
function clipCurve() {
  const n = 2049, c = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1, a = Math.abs(x) * 2, y = a < 0.75 ? a : 0.75 + 0.23 * Math.tanh((a - 0.75) / 0.23); c[i] = Math.sign(x) * y; }
  return c;
}

/** 搭好整套总线。实时与离线渲染共用 */
export function buildGraph(ctx) {
  let nodes = 5; // 压限、软削波、混响和两只滤波器，另外数增益节点
  const G = (v = 1) => { nodes++; const g = ctx.createGain(); g.gain.value = v; return g; };
  const mix = G(0.9), comp = ctx.createDynamicsCompressor(), post = G(0.4), clip = ctx.createWaveShaper(), conv = ctx.createConvolver();
  comp.threshold.value = -12; comp.knee.value = 10; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.2;
  clip.curve = clipCurve();
  mix.connect(comp).connect(post).connect(clip).connect(ctx.destination); // 曲线输入量程 ±2，所以 post 里带了 0.5
  conv.buffer = impulse(ctx);
  const ret = G(0.9); conv.connect(ret).connect(mix);
  const sfx = G(), loops = G(), sfxSend = G(), music = G(), duck = G(), pause = G(), tone = ctx.createBiquadFilter(), musicSend = G(), air = ctx.createBiquadFilter();
  tone.type = 'lowpass'; tone.frequency.value = 18000; tone.Q.value = 0.3;
  air.type = 'highshelf'; air.frequency.value = 2800; air.gain.value = 3; // 配乐整体提一点空气感
  sfx.connect(mix); loops.connect(sfx); sfxSend.connect(conv);
  pause.connect(air).connect(tone).connect(duck).connect(music).connect(mix); musicSend.connect(conv);
  const dry = [G(), G(), G()]; // 三档混响入口
  dry.forEach((d, i) => { d.connect(sfx); if (ROOM[i]) { const s = G(ROOM[i]); d.connect(s).connect(sfxSend); } });
  const loopSend = G(); loopSend.connect(sfxSend);
  return { ctx, nodes, mix, comp, post, clip, conv, sfx, loops, loopSend, sfxSend, music, duck, pause, tone, musicSend, dry };
}

const sfxCache = new Map();
/** 取某音效的全部变体 AudioBuffer（首次使用时合成） */
export function sfxBuffer(name, v) {
  return sfxCache.get(name)?.[v] || putSfx(name, v, renderVariant(name, v));
}
function putSfx(name, v, x) {
  let a = sfxCache.get(name);
  if (!a) sfxCache.set(name, (a = []));
  return (a[v] = toBuffer(x));
}

/** 发出一个音效，返回 {src, g}。离线渲染也用它 */
export function emitSfx(B, name, v, at, vol, rate, pan) {
  const c = B.ctx, S = SFX[name], src = c.createBufferSource(), g = c.createGain();
  src.buffer = sfxBuffer(name, v); src.playbackRate.value = rate; g.gain.value = vol;
  let tail = src.connect(g), p = null;
  if (Math.abs(pan) > 0.02 && c.createStereoPanner) { p = c.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); tail = g.connect(p); }
  tail.connect(B.dry[S.room]);
  src.start(at);
  track(src, at + src.buffer.duration / rate, g, ...(p ? [p] : []));
  return { src, g };
}

export class AudioMan {
  constructor(settings = { music: 0.6, sfx: 0.9 }) {
    this.set = settings; this.rng = makeRng(4242);
    this.ctx = null; this.B = null; this.musicMan = null;
    /** 该响一声时叫一次 (名字, 音量)，冷却没到的不算，静音也照叫；onloop 循环声每次更新叫一次。震动跟着它们走，见 core/haptics.js 的 bind */
    this.onplay = this.onloop = null; this._mute = {}; // _mute：没声音可放的时候，各个名字上次该响是什么时候
    this._lim = {};             // 音效限流状态
    this._loops = new Map();    // 正在响的循环
    this._wantLoops = new Map(); // 未解锁时记住的循环
    this._wantMusic = null;
    this._paused = false; this._hidden = false; this._resumeAt = -1e9;
    this._q = []; this._w = null; this._playing = false;
    this._vm = this._vs = -1;
    this._fillQueue();
    // 解锁前就趁空闲合成常用素材；自动化测试环境里不抢 CPU
    if (typeof window !== 'undefined' && !navigator.webdriver) this._warmUp();
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => this._visible(!document.hidden));
  }

  // ---------- 解锁 ----------
  /** 首次手势后调用；可反复调用 */
  unlock() {
    const c = this.ctx;
    if (c) {
      if (c.state !== 'running' && c.state !== 'closed' && !this._hidden) { this._resumeAt = performance.now(); c.resume?.().catch(() => {}); }
      return;
    }
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC || this._dead) return;
    try {
      let ctx; try { ctx = new AC({ latencyHint: 'interactive', sampleRate: SR }); } catch { ctx = new AC(); }
      this.B = buildGraph(ctx); this.ctx = ctx;
      this.musicMan = new Music(ctx, this.B.pause, this.B.musicSend);
      // iOS：手势内播一个空采样才算真正解锁
      const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 32, SR); s.connect(ctx.destination); s.start();
      this._resumeAt = performance.now();
      ctx.resume?.().catch(() => {});
    } catch (e) { console.warn('音频初始化失败', e); this._dead = true; this.ctx = null; return; }
    this._applyVolumes(0.001);
    if (this._paused) this._applyDuck(0.001);
    setTimeout(() => { if (this._wantMusic) this.musicMan.play(...this._wantMusic); if (this._wantLayers) this.musicMan.layers(...this._wantLayers); }, 30); // 让出手势回调，按钮先响应
    for (const [n, [l, r]] of this._wantLoops) this.loop(n, l, { rate: r });
    this._wantLoops.clear();
    // 独立心跳驱动音序器：主循环掉帧、暂停、切场景都不断拍
    // 正常出帧时 update 已经把音符排到半秒后。定时器只在漏帧、停更时接班。
    this._timer = setInterval(() => {
      sweep(this.ctx);
      if (this._lastTick==null || this.ctx.currentTime-this._lastTick >= PACE.heartbeat/1000) this._pump();
    }, PACE.heartbeat);
    if (navigator.webdriver) this._warmUp();
  }
  // 只在取样时加总，含交叉淡化中尚未收掉的旧曲和延迟播放的声部
  get nodes() {
    if (!this.B) return 0; let n = this.B.nodes + VOICES.nodes;
    for (const p of [this.musicMan.cur, ...this.musicMan.old]) if (p) { n += p.nodes.length; for (const k in p.strips) { const s = p.strips[k]; n += s.nodes.length + !!s.lfo; } }
    return n;
  }
  get running() { return !!this.ctx && (this.ctx.state === 'running' || performance.now() - this._resumeAt < 500); }
  _visible(on) {
    this._hidden = !on;
    if (!this.ctx) return;
    if (on) { this._resumeAt = performance.now(); this.ctx.resume?.().catch(() => {}); } else this.ctx.suspend?.().catch(() => {});
  }

  // ---------- 音效 ----------
  play(name, { vol = 1, rate = 1, pan = 0, delay = 0 } = {}) {
    const S = SFX[name];
    if (!S) { if (!(this._unk ||= new Set()).has(name)) { this._unk.add(name); console.warn('未知音效', name); } return; }
    if (this._hidden || !(vol > 0)) return;
    if (!this.ctx || !this.running || !(this.set.sfx > 0)) { const t = performance.now() / 1000; if (t - (this._mute[name] ?? -9) >= S.gap) { this._mute[name] = t; this.onplay?.(name, vol); } return; }
    const now = this.ctx.currentTime, at = now + Math.max(0, delay), L = (this._lim[name] ||= { last: -9, live: [], v: -1 });
    if (Math.abs(at - L.last) < S.gap) return; // 同名最小间隔
    L.last = at;
    while (L.live.length >= S.poly) { const o = L.live.shift(); o.g.gain.setTargetAtTime(0, now, 0.012); o.src.stop(now + 0.08); } // 让位给最新的
    if (VOICES.live > 90 && S.lv < -20) return; // 极端拥挤时丢弃小声音
    L.v = S.n === 1 ? 0 : S.seq ? (L.v + 1) % S.n : (L.v + 1 + Math.floor(this.rng() * (S.n - 1))) % S.n;
    if (this._w && !sfxCache.get(name)?.[L.v]) { // 后台还没合成到这个变体：先用同名的其他变体；行动中宁可漏一声也不卡一下
      const alt = sfxCache.get(name)?.findIndex(Boolean) ?? -1;
      if (alt >= 0) L.v = alt; else if (this._playing) return;
    }
    const k = clamp(rate, 0.25, 4) * (1 + (this.rng() - 0.5) * 2 * S.jit);
    const o = emitSfx(this.B, name, L.v, at, Math.min(1.6, vol) / (1 + 0.14 * L.live.length), k, pan);
    o.end = at + o.src.buffer.duration / k;
    L.live.push(o); const finish = o.src.onended;
    o.src.onended = () => { finish(); const i = L.live.indexOf(o); if (i >= 0) L.live.splice(i, 1); }; // 不能等下一次放同名声音才松手
    this.onplay?.(name, vol);
    if (S.duck) { // 重要音效让配乐短暂让路
      const d = this.B.duck.gain, to = 1 - (1 - S.duck[0]) * Math.min(1, vol);
      d.cancelScheduledValues(at); d.setTargetAtTime(to, at, 0.025); d.setTargetAtTime(1, at + S.duck[1], 0.35);
    }
  }

  /** 正在响的（连同排着队还没响的）同名音效，sec 秒里收掉：鼓着腮帮子的长声、人提前走开了那种 */
  cut(name, sec = 0.1) {
    const L = this._lim[name]; if (!L || !this.ctx) return; const t = this.ctx.currentTime;
    for (const o of L.live.splice(0)) { o.g.gain.cancelScheduledValues(t); o.g.gain.setTargetAtTime(0, t, sec / 3); o.src.stop(t + sec * 2); }
  }

  // ---------- 循环声 ----------
  /** level 0~1；0 = 淡出停止。可每帧调用 */
  loop(name, level = 1, { rate = 1 } = {}) {
    if (!LOOPS[name]) { if (!(this._unk ||= new Set()).has(name)) { this._unk.add(name); console.warn('未知循环声', name); } return; }
    level = clamp(level || 0, 0, 1); if (level < 0.01) level = 0; this.onloop?.(name, level);
    if (!this.ctx) { if (level) this._wantLoops.set(name, [level, rate]); else this._wantLoops.delete(name); return; }
    let v = this._loops.get(name);
    if (!v) { if (!level || (this._w && this._playing && !loopReady(name))) return; this._loops.set(name, (v = new LoopVoice(this.ctx, name, this.B.loops, this.B.loopSend))); }
    v.set(level, rate, this.ctx.currentTime);
  }
  stopLoops() {
    this._wantLoops.clear();
    if (!this.ctx) return;
    for (const v of this._loops.values()) v.stop(this.ctx.currentTime);
    this._loops.clear();
  }

  // ---------- 配乐 ----------
  /** 切曲（交叉淡化）或更新紧张度；track 传 null 淡出。heist 在 intensity ≥ 0.92 时进入"警报"段落 */
  music(name, intensity = 0.5) {
    if (name && !TRACK_NAMES.includes(name)) { console.warn('未知曲目', name); return; }
    if (!this._wantMusic || this._wantMusic[0] !== name) { this._wantMusic = [name, intensity]; if (name) this._fillQueue(name); } else this._wantMusic[1] = intensity;
    this.musicMan?.play(name, intensity);
  }
  /** 同一首曲子一层一层单独开关：lv[i] 是第 i 层 0~1（曲谱里 layers 列出每层有哪几轨，没列进去的一直响）。没在放就先放起来，可以每帧叫 */
  layers(name, lv) { if (this._wantMusic?.[0] !== name) this.music(name, this._wantMusic?.[1]); this._wantLayers = [name, lv]; this.musicMan?.layers(name, lv); }
  /** 暂停时：配乐变小变闷，循环声静音 */
  duck(on) { this._paused = !!on; if (this.ctx) this._applyDuck(0.09); }
  _applyDuck(tc) {
    const t = this.ctx.currentTime, on = this._paused, B = this.B;
    B.pause.gain.setTargetAtTime(on ? 0.5 : 1, t, tc);
    B.tone.frequency.setTargetAtTime(on ? 620 : 18000, t, tc);
    B.loops.gain.setTargetAtTime(on ? 0 : 1, t, tc); B.loopSend.gain.setTargetAtTime(on ? 0 : 1, t, tc);
    B.musicSend.gain.setTargetAtTime(curve(this.set.music) * (on ? 0.2 : 1), t, tc);
  }

  // ---------- 音量 ----------
  /** 读取 settings.music / settings.sfx；存档导入后可传入新的 settings 对象 */
  setVolumes(settings) { if (settings) this.set = settings; if (this.ctx) this._applyVolumes(0.03); }
  _applyVolumes(tc) {
    const t = this.ctx.currentTime, m = curve(this.set.music), s = curve(this.set.sfx), B = this.B;
    this._vm = this.set.music; this._vs = this.set.sfx;
    B.music.gain.setTargetAtTime(m, t, tc); B.musicSend.gain.setTargetAtTime(m * (this._paused ? 0.2 : 1), t, tc);
    B.sfx.gain.setTargetAtTime(s, t, tc); B.sfxSend.gain.setTargetAtTime(s, t, tc);
    this.musicMan.muted = m === 0;
  }

  // ---------- 心跳 ----------
  update() {
    if (!this.ctx) return;
    if (this.set.music !== this._vm || this.set.sfx !== this._vs) this._applyVolumes(0.03);
    this._pump();
  }
  _pump() {
    if (!this.ctx || this._hidden || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime; if (t === this._lastTick) return; this._lastTick = t; this.musicMan.tick();
    for (const [n, v] of this._loops) if (v.zeroAt >= 0 && t - v.zeroAt > 0.8) { v.stop(t); this._loops.delete(n); }
  }

  // ---------- 预热：首次播放前把素材合成好 ----------
  // 首选后台线程合成，主线程只收波形。线程起不来（宿主禁用 Worker）时退回主线程，趁空闲做，行动进行中自动让路
  /** 行动进行中传 true，标题 / 基地 / 转场 / 暂停传 false */
  setBusy(on) {
    if(this._playing===!!on)return;
    this._playing=!!on;
    // 后台线程也服从行动中的清单，基地和结算的素材留到转场再接着做。
    if(this._w)this._w.postMessage(this._playing);
  }
  /** 合成顺序：标题 → 第一局金库 → 撤离 → 其余 */
  _fillQueue(first) {
    const q = [], sfx = (names) => { for (const n of names) for (let v = 0; v < SFX[n].n; v++) q.push(['s', n, v]); }, loops = (names) => { for (const n of names) q.push(['l', n]); };
    const mus = (n) => { for (const [i, k] of samplesOf(n)) q.push(['i', i, k]); };
    if (first) { mus(first); mus(NEXT[first] || 'heist'); this._cut(q); return; } // 插队：当前曲 + 下一场景的曲
    const at = SFX_NAMES.indexOf('cash'), esc = SFX_NAMES.indexOf('crash'), run = ['alarm', 'ck_bell', 'siren', 'skid', 'cartroll', 'cutting', 'drill', 'winch'];
    sfx(['click', 'hover', 'tab', 'open', 'close', 'whoosh', 'board']); mus('title');
    sfx(SFX_NAMES.slice(at, esc)); loops(run); mus('heist');
    sfx(SFX_NAMES.slice(esc).filter((n) => !BLOCKS.special.includes(n))); loops(LOOP_NAMES.filter((n) => !run.includes(n) && !LOOP_BLOCKS.special.includes(n))); mus('escape');
    const n = q.length; sfx(SFX_NAMES.slice(0, at)); mus('result'); mus('hub');
    for (let i = n; i < q.length; i++) q[i][3] = 1; // 基地与结算才用得到：主线程合成时不在行动中做
    this._q = q;
  }
  /** 插到最前面先合成。清单以前做完收工了，就再开一趟 */
  _cut(q) { const seen = new Set(); this._q = q.concat(this._q).filter((j) => { const k = j.slice(0, 3).join(); if (seen.has(k)) return false; seen.add(k); return true; }); this._trim(); if (this._w) this._w.postMessage(this._q); else if (this.ctx || !navigator.webdriver) this._warmUp(); }
  /** 今晚要去哪儿就先备好哪儿的声音：今晚页一出现那张卡就叫。id 是地点 id，或者 'street' */
  warmPlace(id) {
    // 开机不再合成所有特殊地点。回街先留着，下一单选了别处再放掉。正在淡出的声音由声源自己持有。
    if (id !== 'street' && this._place !== PRE[id]) {
      this._place = PRE[id]; this._q = this._q.filter(([, n]) => !this._stale(n));
      for (const n of BLOCKS.special) if (this._stale(n)) { sfxCache.delete(n); delete this._lim[n]; }
      for (const n of LOOP_BLOCKS.special) if (this._stale(n)) dropLoop(n);
    }
    const want = id === 'street' ? ['street'] : PRE[id] ? ['bump', 'special', 'chase'] : ['bump', 'chase', 'kit', 'story', 'relic'], mine = (n) => !PRE[id] || !/^[a-z]{2}_/.test(n) || n.startsWith('ck_') || n.startsWith('bp_') || n.startsWith(PRE[id]), q = [];
    for (const b of want) { for (const n of BLOCKS[b]) if (mine(n)) for (let v = 0; v < SFX[n].n; v++) q.push(['s', n, v]); for (const n of LOOP_BLOCKS[b] || []) if (mine(n)) q.push(['l', n]); }
    if (q.length) this._cut(q);
  }
  _stale(n) { return (BLOCKS.special.includes(n) || LOOP_BLOCKS.special.includes(n)) && !n.startsWith(this._place); }
  /** 剔除已备好的，返回剩余数。一项 = [种类, 名字, 序号, 行动中用不到?] */
  _trim() { this._q = this._q.filter(([k, a, b]) => !(k === 's' ? sfxCache.get(a)?.[b] : k === 'l' ? loopReady(a) : isWarm(a, b))); return this._q.length; }
  _warmUp() {
    if (this._warming || !this._trim()) return;
    this._warming = true;
    let w = null, dog = 0;
    const stop = () => { clearTimeout(dog); w?.terminate(); w = this._w = null; LAZY.on = false; };
    const fail = () => { if (this._w === w) { stop(); this._idle(); } };
    try {
      w = this._w = new SynthWorker(); LAZY.on = true;
      dog = setTimeout(fail, 6000); // 迟迟没有动静也按不可用处理
      w.onerror = (e) => { e.preventDefault?.(); fail(); };
      w.onmessage = ({ data }) => {
        clearTimeout(dog);
        if (!data) { if (!this._trim()) { stop(); this._warming = false; } return; } // 清单做完，线程收工
        const [k, a, b, x] = data; if (this._stale(a)) return;
        if (k === 's') { if (!sfxCache.get(a)?.[b]) putSfx(a, b, x); } else if (k === 'l') { if (!loopReady(a)) putLoop(a, x); } else if (!isWarm(a, b)) putSample(a, b, x);
      };
      if(this._playing)w.postMessage(true);
      w.postMessage(this._q);
    } catch { fail(); }
  }
  _warmOne() {
    if (!this._trim()) return false;
    const [k, a, b] = this._q.shift();
    if (k === 's') sfxBuffer(a, b); else if (k === 'l') loopBuffers(a); else warm(a, b);
    return true;
  }
  _idle() {
    const next = () => { if (globalThis.requestIdleCallback) requestIdleCallback(step, this._playing ? undefined : { timeout: 400 }); else setTimeout(step, this._playing ? 300 : 45); };
    const step = (dl) => {
      const play = this._playing, t0 = performance.now();
      if (play && dl && (dl.didTimeout || dl.timeRemaining() < 10)) return void setTimeout(next, 120); // 行动中：只用真正空闲的帧，每次一件
      if (play && this._trim() && this._q[0][3]) return void setTimeout(next, 1000);
      let more; do more = this._warmOne(); while (more && !play && dl && !dl.didTimeout && dl.timeRemaining() > 12 && performance.now() - t0 < 24);
      if (more) next(); else this._warming = false;
    };
    next();
  }
}
