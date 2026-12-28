// 音序器：把 tracks.js 的乐谱编译成逐格事件，按 AudioContext 时钟前瞻调度，画面掉帧不影响节拍。
import { makeRng, clamp, smooth } from '../core/util.js';
import { INST, DRUM, playNote, playDrum, warm, isWarm, nearest } from './synth.js';
import { TRACKS } from './tracks.js';

export const TRACK_NAMES = Object.keys(TRACKS);

// ---------- 乐理 ----------
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const pitch = (s) => { const m = /^([A-G])([#b]?)(-?\d)$/.exec(s); if (!m) throw new Error('音名错误 ' + s); return PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (+m[3] + 1) * 12; };
const QUAL = {
  '': [0, 4, 7], m: [0, 3, 7], mM7: [0, 3, 7, 11], m7: [0, 3, 7, 10], m9: [0, 3, 7, 10, 2], m6: [0, 3, 7, 9], maj7: [0, 4, 7, 11], maj9: [0, 4, 7, 11, 2], 6: [0, 4, 7, 9],
  7: [0, 4, 7, 10], 9: [0, 4, 7, 10, 2], 13: [0, 4, 9, 10, 2], '7b9': [0, 4, 7, 10, 1], '7#9': [0, 4, 7, 10, 3], m7b5: [0, 3, 6, 10], dim7: [0, 3, 6, 9],
};
export function chord(sym) {
  const m = /^([A-G][#b]?)(.*)$/.exec(sym), q = QUAL[m?.[2]];
  if (!q) throw new Error('和弦错误 ' + sym);
  const root = (PC[m[1][0]] + (m[1][1] === '#' ? 1 : m[1][1] === 'b' ? -1 : 0) + 12) % 12;
  return { root, tones: q.map((x) => (root + x) % 12), sym };
}
/** 紧密排列到 [lo, lo+12)：天然的平滑声部连接；五音和弦省略根音 */
export function voicing(c, lo, max = 4) {
  let t = c.tones;
  if (t.length > 4) t = t.slice(1);
  if (t.length > max) t = t.filter((_, i) => i !== (t.length === 4 && c.tones.length === 4 ? 2 : 1));
  return t.map((p) => lo + ((p - lo) % 12 + 12) % 12).sort((a, b) => a - b);
}

// ---------- 编译 ----------
const VEL = { X: 1, x: 0.78, o: 0.5, '-': 0.3 };
const ROUTED = new Set(['lead', 'solo', 'fill', 'high', 'pad', 'mel']);
const HOME = { // 鼓件 → 轨道（按顺序取第一个存在的）
  kick: ['drums'], snare: ['drums'], ghost: ['drums'], rim: ['drums'], tom: ['drums'], timp: ['drums', 'perc'], hat: ['hats'], ohat: ['hats'], foot: ['hats'], ride: ['hats'], crash: ['hats'],
  tap: ['brush'], swirl: ['brush'], snap: ['snap', 'perc'], conga: ['perc'], slap: ['perc'], tumba: ['perc'], bongo: ['perc'], cowbell: ['perc'], vibra: ['snap', 'perc'], shaker: ['tamb', 'hats'], tamb: ['tamb', 'hats'], crackle: ['noise'],
};
const bars = (s) => s.split('|').map((x) => x.trim());
/** 解析音符谱 → [{at, dur, notes|chord, art, vel}]，at/dur 以格计 */
export function parseLine(src, nBars, where = '') {
  const out = [], bs = bars(src);
  for (let b = 0; b < nBars; b++) {
    let at = b * 16;
    for (const tok of bs[b % bs.length].match(/\[[^\]]*\]\S*|\S+/g) || []) {
      const m = /^(\[[^\]]*\]|\*|[A-G][#b]?\d|r)(['!?~\\]*):(\d+)$/.exec(tok);
      if (!m) throw new Error(`${where} 第 ${b + 1} 小节无法解析 "${tok}"`);
      const dur = +m[3];
      if (m[1] !== 'r') {
        const a = m[2];
        out.push({
          at, dur, chord: m[1] === '*', notes: m[1] === '*' ? null : m[1][0] === '[' ? m[1].slice(1, -1).split(/\s+/).map(pitch) : [pitch(m[1])],
          art: a.includes("'") ? 'short' : a.includes('~') ? 'swell' : a.includes('\\') ? 'fall' : 'long', vel: a.includes('!') ? 1 : a.includes('?') ? 0.6 : 0.8,
        });
      }
      at += dur;
    }
    if (at !== (b + 1) * 16) throw new Error(`${where} 第 ${b + 1} 小节时值为 ${at - b * 16}，应为 16`);
  }
  return out;
}
function parseGrid(src, nBars, where) {
  const bs = bars(src).map((b) => b.replace(/\s+/g, '')), out = [];
  for (const b of bs) if (b.length !== 16) throw new Error(`${where} 鼓谱长度 ${b.length}: ${b}`);
  for (let i = 0; i < nBars * 16; i++) { const c = bs[(i >> 4) % bs.length][i & 15]; if (c !== '.') out.push([i, c]); }
  return out;
}
export function compile(name) {
  const T = TRACKS[name];
  if (T._c) return T._c;
  const secs = {};
  for (const [sn, S] of Object.entries(T.sections)) {
    const chBars = bars(S.ch), n = chBars.length, where = `${name}.${sn}`;
    const chords = chBars.map((b) => b.split(/\s+/).map(chord));
    const chordAt = (step) => { const b = chords[step >> 4]; return b[Math.floor(((step & 15) * b.length) / 16)]; };
    const steps = Array.from({ length: n * 16 }, () => []);
    for (const [vn, src] of Object.entries(S)) {
      if (vn === 'ch' || vn === 'kit') continue;
      if (vn === 'gtr') {
        for (const [i, c] of parseGrid(src, n, where + '.gtr')) steps[i].push({ v: 'gtr', strum: c, ch: chordAt(i) });
        continue;
      }
      let prev = null;
      for (const e of parseLine(src, n, `${where}.${vn}`)) {
        steps[e.at].push({ v: vn, dur: e.dur, notes: e.notes, ch: e.chord ? chordAt(e.at) : null, art: e.art, vel: e.vel, from: prev && prev.at + prev.dur === e.at ? prev.notes?.[0] : 0 });
        prev = e;
      }
    }
    for (const [dn, src] of Object.entries(S.kit || {})) {
      const strip = HOME[dn].find((s) => T.mix[s]);
      if (!strip) throw new Error(`${where} 没有轨道给 ${dn}`);
      for (const [i, c] of parseGrid(src, n, `${where}.${dn}`)) steps[i].push({ drum: dn, v: strip, vel: VEL[c] });
    }
    secs[sn] = { len: n * 16, steps, chordAt };
  }
  return (T._c = secs);
}

const BRASSY = new Set(['brass', 'horns']);
const instOf = (ch, mix, art, dur) => (BRASSY.has(ch) ? (art === 'short' ? 'stab' : art === 'swell' ? 'swell' : art === 'fall' ? 'fall' : dur <= 2 ? 'stab' : 'brass') : mix.inst || ch);
const optional = (T, v) => ROUTED.has(v) || T.opt?.includes(v);
/** 把声部名解析成 [轨道, 移调, 增益]；未启用返回 null。点名写法 '轨道:移调:增益'，后两项可省 */
function route(T, v, opt) {
  if (ROUTED.has(v)) { const r = opt?.[v]; if (!r) return null; const [ch, sh, g] = r.split(':'); return [ch, +sh || 0, +g || 1]; }
  if (optional(T, v) && !opt?.[v]) return null;
  return [v, 0, 1];
}

/** 列出一首曲子用到的全部采样（预热用），元素为 [乐器, 编号] */
export function samplesOf(name) {
  const T = TRACKS[name], C = compile(name), set = new Map();
  const add = (n, k) => set.set(n + ':' + k, [n, k]);
  const chains = Array.isArray(T.chain) ? [T.chain] : Object.values(T.chain);
  for (const chain of chains) for (const [sn, opt] of chain) for (const st of C[sn].steps) for (const e of st) {
    if (e.drum) { for (let i = 0; i < DRUM[e.drum].n; i++) add(e.drum, i); continue; }
    const r = route(T, e.v, opt); if (!r) continue;
    const mix = T.mix[r[0]], tr = (opt?.tr || 0) + r[1];
    if (e.strum) { for (let i = 0; i < 3; i++) add('chk', i); for (const m of voicing(e.ch, mix.lo, 3)) add('guitar', nearest('guitar', m + tr)); continue; }
    const inst = instOf(r[0], mix, e.art, e.dur); if (!INST[inst]) continue;
    for (const m of e.notes || voicing(e.ch, mix.lo)) add(inst, nearest(inst, m + tr));
  }
  return [...set.values()];
}

// ---------- 播放 ----------
class Strip {
  constructor(ctx, m, P) {
    this.on = m.on; this.v = m.v; this.lay = 1; this.target = -1; this.m = m;
    const g = (this.g = ctx.createGain()); g.gain.value = 0;
    this.nodes = [g];
    let tail = g; this.in = g;
    if (m.wah) { // 哇音踏板：整条总线共用一个扫频带通
      const w = (this.wah = ctx.createBiquadFilter()); w.type = 'bandpass'; w.Q.value = 2.6; w.frequency.value = m.wah[0];
      const dry = ctx.createGain(), inn = ctx.createGain(); dry.gain.value = 0.16;
      const mk = ctx.createGain(); mk.gain.value = 1.9;
      inn.connect(w).connect(mk).connect(g); inn.connect(dry).connect(g);
      this.in = inn; this.nodes.push(w, dry, inn, mk);
    }
    if (m.trem === 'amp') { // 颤音琴马达
      const t = ctx.createGain(), o = ctx.createOscillator(), d = ctx.createGain();
      t.gain.value = 0.82; d.gain.value = 0.18; o.frequency.value = 5.4; o.connect(d).connect(t.gain); o.start(P.t0);
      tail.connect(t); tail = t; this.nodes.push(t, d); this.lfo = o;
    }
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner(); p.pan.value = m.p || 0;
      if (m.trem === 'pan') { const o = ctx.createOscillator(), d = ctx.createGain(); d.gain.value = 0.35; o.frequency.value = 1.9; o.connect(d).connect(p.pan); o.start(P.t0); this.nodes.push(d); this.lfo = o; }
      tail.connect(p); tail = p; this.nodes.push(p);
    }
    tail.connect(P.out); this.tail = tail;
    if (m.s) { const s = ctx.createGain(); s.gain.value = m.s; tail.connect(s).connect(P.send); this.nodes.push(s); }
    if (m.d) { const s = ctx.createGain(); s.gain.value = m.d; tail.connect(s).connect(P.echo()); this.nodes.push(s); }
  }
  level(i) { const v = this.v * this.lay; if (!this.on) return v; const [a, b] = this.on; return v * smooth(clamp((i - a) / (b - a), 0, 1)); } // lay：这一轨所在的那一层开多大，见 Player.layers
  set(i, t, tc) {
    const v = this.level(i);
    if (Math.abs(v - this.target) < 0.004) return;
    if (this.target < 0) this.g.gain.setValueAtTime(v, 0); else this.g.gain.setTargetAtTime(v, t, tc);
    this.target = v;
  }
  dispose() { this.lfo?.stop(); this.lfo?.disconnect(); for (const n of this.nodes) n.disconnect(); }
}

/** 单曲播放器。可用于实时或 OfflineAudioContext（传入 ctx、干声输出、混响发送） */
export class Player {
  constructor(ctx, name, dry, wet, t0, intensity = 0.5) {
    this.ctx = ctx; this.name = name; this.T = TRACKS[name]; this.C = compile(name);
    this.t0 = t0; this.i = intensity; this.muted = false;
    this.out = ctx.createGain(); this.send = ctx.createGain();
    this.out.gain.value = this.send.gain.value = this.T.gain ?? 1;
    this.nodes = [this.out, this.send];
    let o = this.out;
    if (this.T.tone) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = this.T.tone; f.Q.value = 0.4; o.connect(f); o = f; this.nodes.push(f); }
    o.connect(dry); this.send.connect(wet);
    this.mode = this.T.mode ? this.T.mode(intensity, 'main') : 'main';
    this.bpm = this._bpm();
    this.strips = {};
    for (const k in this.T.mix) this.strips[k] = new Strip(ctx, this.T.mix[k], this);
    this.rng = makeRng(name.length * 977 + 5);
    this.idx = 0; this.step = 0; this.beatT = t0; this.next = t0; this.rr = 0; this.loops = 0;
    this._applyI(t0, 0);
  }
  /** 磁带回声，附点八分 */
  echo() {
    if (this._echo) return this._echo;
    const c = this.ctx, d = c.createDelay(1.2), fb = c.createGain(), lp = c.createBiquadFilter(), inp = c.createGain();
    d.delayTime.value = Math.min(1.1, (60 / this._bpm()) * 0.75); fb.gain.value = 0.3; lp.type = 'lowpass'; lp.frequency.value = 2300;
    inp.connect(d).connect(lp).connect(fb).connect(d); lp.connect(this.out);
    this.nodes.push(d, fb, lp, inp);
    return (this._echo = inp);
  }
  _bpm() { const b = this.T.bpm; return typeof b === 'function' ? b(this.i) : typeof b === 'object' ? b[this.mode] : b; }
  get chain() { const c = this.T.chain; return Array.isArray(c) ? c : c[this.mode]; }
  _applyI(t, tc = 0.45) { for (const k in this.strips) this.strips[k].set(this.i, t, tc); }
  setIntensity(i, t = this.ctx.currentTime) {
    i = clamp(i, 0, 1);
    if (Math.abs(i - this.i) < 0.004) return;
    this.i = i;
    this._applyI(t);
  }
  /** 一层一层开关：曲谱的 layers = [['gtr'], ['bass', 'perc'], …]，lv 每层 0~1，少给的当 0 */
  layers(lv, t = this.ctx.currentTime) { (this.T.layers || []).forEach((l, i) => { for (const k of l) if (this.strips[k]) this.strips[k].lay = clamp(lv[i] ?? 0, 0, 1); }); this._applyI(t, 0.8); }
  /** 把 until 之前的所有格子排进时间线；早于 now 的格子只推进不发声（主线程卡顿后不会一股脑补放） */
  tick(until, now) {
    while (this.next < until) {
      const s4 = this.step & 3;
      if (s4 === 0) {
        if (this.T.mode) {
          const m = this.T.mode(this.i, this.mode);
          if (m !== this.mode) { this.mode = m; this.idx = 0; this.step = 0; this._applyI(this.next, 0.05); }
        }
        this.bpm = this._bpm();
      }
      const beat = 60 / this.bpm, entry = this.chain[this.idx], sec = this.C[entry[0]];
      if (this.next >= now - 0.012 && !this.muted) this._play(sec.steps[this.step], entry[1], Math.max(this.next, now), beat / 4);
      // 前进一格
      const [unit, r] = this.T.swingBy?.[this.mode] || this.T.swing, k = (this.step + 1) & 3;
      if (k === 0) { this.beatT += beat; this.next = this.beatT; } else this.next = this.beatT + beat * (unit === 16 ? [0, r / 2, 0.5, 0.5 + r / 2][k] : [0, r / 2, r, (1 + r) / 2][k]);
      if (++this.step >= sec.len) { this.step = 0; if (++this.idx >= this.chain.length) { this.idx = Array.isArray(this.T.chain) ? this.T.loop : 0; this.loops++; } }
    }
  }
  _play(evs, opt, t, sixteenth) {
    const T = this.T, ctx = this.ctx, s = this.step;
    const g = this.strips.gtr;
    if (g?.wah && g.target > 0.01 && (s & 1) === 0) { // 脚踏板：正拍打开、反拍合上
      const [lo, hi] = g.m.wah;
      g.wah.frequency.setTargetAtTime((s & 3) === 0 ? hi * (0.8 + this.rng() * 0.3) : lo, t, (s & 3) === 0 ? 0.035 : 0.06);
    }
    for (const e of evs) {
      const jit = (this.rng() - 0.5) * 0.007, hum = 0.93 + this.rng() * 0.14;
      if (e.drum) {
        const st = this.strips[e.v]; if (st.target < 0.01) continue;
        playDrum(ctx, st.in, e.drum, t + jit * 0.4 + 0.004, e.vel * hum, this.rr++, e.drum === 'tom' ? 1.35 - (s & 15) * 0.045 : 0.985 + this.rng() * 0.03);
        continue;
      }
      const r = route(T, e.v, opt); if (!r) continue;
      const st = this.strips[r[0]], tr = (opt?.tr || 0) + r[1];
      if (!st || st.target < 0.01) continue;
      const tt = Math.max(ctx.currentTime, t + jit + 0.004 + (T.lag || 0));
      if (e.strum) {
        const c = e.strum;
        if (c === 'x' || c === '-') { playDrum(ctx, st.in, 'chk', tt, (c === 'x' ? 0.75 : 0.4) * hum, this.rr++); continue; }
        const vs = voicing(e.ch, st.m.lo, 3), hard = c === 'C';
        vs.forEach((m, i) => playNote(ctx, st.in, 'guitar', tt + i * 0.007, m + tr, sixteenth * (hard ? 1.5 : 0.85), (hard ? 0.72 : 0.5) * hum));
        continue;
      }
      const inst = instOf(r[0], st.m, e.art, e.dur);
      const gate = e.art === 'short' ? Math.min(0.55 * e.dur, 1.2) : e.art === 'fall' ? 99 : e.dur - (inst === 'whistle' ? 0.12 : 0.3);
      const notes = e.notes || voicing(e.ch, st.m.lo), n = notes.length;
      for (let i = 0; i < n; i++) playNote(ctx, st.in, inst, tt + (n > 1 ? i * 0.004 : 0), notes[i] + tr, sixteenth * gate, (e.vel * hum * r[2]) / (n > 1 ? n ** 0.6 : 1), e.from ? { from: e.from + tr } : undefined);
    }
  }
  fadeOut(t, sec) { for (const g of [this.out.gain, this.send.gain]) { g.setValueAtTime(this.T.gain ?? 1, t); g.linearRampToValueAtTime(0, t + sec); } this.deadAt = t + sec + 1.6; }
  dispose() { for (const k in this.strips) this.strips[k].dispose(); for (const n of this.nodes) n.disconnect(); }
}

const AHEAD = 0.5; // 前瞻秒数：主线程卡半秒也不断拍

/** 曲目管理：切曲交叉淡化、紧张度、预热 */
export class Music {
  constructor(ctx, dry, wet) { this.ctx = ctx; this.dry = dry; this.wet = wet; this.cur = null; this.old = []; this.muted = false; }
  play(name, i = 0.5) {
    if (this.cur?.name === name) { this.cur.setIntensity(i); return; }
    const t = this.ctx.currentTime;
    if (this.cur) { this.cur.fadeOut(t, 0.7); this.old.push(this.cur); this.cur = null; }
    if (!name || !TRACKS[name]) return;
    this.cur = new Player(this.ctx, name, this.dry, this.wet, t + (this.old.length ? 0.32 : 0.1), clamp(i, 0, 1));
    this.tick();
  }
  layers(name, lv) { if (this.cur?.name === name) this.cur.layers(lv); }
  tick() {
    const now = this.ctx.currentTime;
    if (this.cur) { this.cur.muted = this.muted; this.cur.tick(now + AHEAD, now); }
    while (this.old.length && now > this.old[0].deadAt) this.old.shift().dispose();
  }
}
export { warm, isWarm };
