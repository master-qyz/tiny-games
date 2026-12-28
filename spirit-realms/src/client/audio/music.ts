/** 生成式编曲器：把 themes.ts 的曲谱按段落流动铺成多声部，提前约半秒调度到 WebAudio 时间线；战斗强度实时推起鼓组与固定音型。 */
import { Rng, clamp, smooth } from '../../shared/math';
import { Tracks } from './tracks';
import type { Graph } from './graph';
import { mixIn } from './dsp';
import { WINDS, blow, drumBuf, isDrum, pad, takeBuf, toneBuf, toneKey, want } from './synth';
import { THEME, chords, parse, scaleOf, type Note, type Theme } from './themes';

type Chord = ReturnType<typeof chords>[number];
type Sec = 'intro' | 'a' | 'a2' | 'b' | 'b2' | 'dev' | 'rest';
/** 乐器舒适音区与混音电平 */
const RANGE: Record<string, [number, number, number]> = {
  flute: [71, 94, 0.15], xiao: [62, 85, 0.115], xun: [54, 76, 0.075], erhu: [61, 86, 0.17], suona: [64, 86, 0.12], horn: [52, 76, 0.17],
  zheng: [52, 91, 0.3], pipa: [55, 86, 0.42], ruan: [45, 74, 0.3], qin: [40, 69, 0.4], pizz: [45, 79, 0.3], celesta: [70, 101, 0.21], box: [70, 101, 0.22], glass: [68, 98, 0.19], qing: [72, 98, 0.13], zhong: [55, 84, 0.2], gongbell: [38, 57, 0.24], bowl: [48, 74, 0.2], metal: [48, 80, 0.12],
};
const DRUM: Record<string, number> = { taiko: 0.5, tom: 0.32, tang: 0.2, dum: 0.36, tak: 0.13, shaker: 0.075, tick: 0.09, clap: 0.12, cym: 0.12, heart: 0.75, log: 0.13, metal: 0.08, luo: 0.3 };
const NEXT: Record<Sec, [Sec, number][]> = { intro: [['a', 1]], a: [['a2', 4], ['b', 4], ['dev', 2]], a2: [['b', 7], ['dev', 3]], b: [['rest', 5], ['dev', 3], ['a', 2]], dev: [['b2', 6], ['a2', 4]], b2: [['rest', 7], ['a', 3]], rest: [['a', 4], ['b', 3], ['dev', 3]] };
const NEXT_DRIVE: Record<Sec, [Sec, number][]> = { intro: [['a', 1]], a: [['b', 5], ['a2', 5]], a2: [['b', 7], ['dev', 3]], b: [['dev', 5], ['a', 5]], dev: [['b2', 1]], b2: [['rest', 4], ['a', 6]], rest: [['a', 5], ['b', 5]] };
const CELLS: Record<number, [number, number][][]> = { 8: [[[0, 3], [3, 1], [4, 4]], [[0, 2], [2, 2], [4, 1], [5, 3]], [[1, 1], [2, 2], [4, 4]], [[0, 6]], [[2, 1], [3, 1], [4, 1], [5, 3]], [[4, 2], [6, 2]]], 6: [[[0, 3], [3, 3]], [[0, 2], [2, 1], [3, 3]], [[0, 5]], [[1, 1], [2, 1], [3, 3]], [[3, 1], [4, 1], [5, 1]]] };
const LAYERS: Record<string, [gain: number, pan: number, rev: number]> = { lead: [1, 0.06, 0.26], alt: [0.92, -0.26, 0.32], arpL: [1.05, -0.42, 0.2], arpR: [1.05, 0.42, 0.2], pad: [1, 0, 0.3], bass: [0.9, 0, 0.05], bell: [1.15, 0.3, 0.42], perc: [0.95, -0.12, 0.11], war: [0.72, 0.06, 0.12], ost: [0.8, 0.24, 0.11] };
type Layer = 'lead' | 'alt' | 'arpL' | 'arpR' | 'pad' | 'bass' | 'bell' | 'perc' | 'war' | 'ost';
/** 节点事件(吹管/铺底) */
interface Ev { t: number; f: (t: number) => void }
/** 采样事件：m<0 为鼓(变体 -1-m)，由 bake 混成整段 */
interface Hit { t: number; k: string; m: number; v: number; rate: number; off?: number; bend?: [number, number] }
/** 采样声部的分段时间线：w=段长，k=首段缩放(各声部错开混音时刻) */
interface Lane { l: Layer; w: number; k: number; t: number; q: Hit[] }
const hitKey = (h: Hit) => h.m < 0 ? `d:${h.k}:${-1 - h.m}` : toneKey(h.k, h.m);
interface Job { l: Layer; t: number; n: Hit[] }

export interface PartOpt { tr?: number; fade?: number; seed?: number; night?: number; intensity?: number; at?: number }
export class Part {
  readonly out: GainNode; readonly wet: GainNode; private L = {} as Record<Layer, GainNode>; private R: Rng; private q: Ev[] = []; private lanes: Lane[] = []; private jobs: Job[] = [];
  private bars: { a: Note[][]; b: Note[][] }; private ch: { a: Chord[]; b: Chord[]; r: Chord[] }; private scale: number[]; private unit: number;
  private sec: Sec = 'intro'; private i = 0; private len = 4; private barT: number; private tr: number; private mod = 0; private prevPad: number[] = []; private lead = ''; private alt = ''; private arpI = ''; private arpP: string[] = []; private bassP = ''; private last = 0; private loops = 0; private solo = 0;
  private ok = false; private t0: number; night: number; I: number; dead = false; endAt = Infinity;
  constructor(readonly g: Graph, readonly th: Theme, o: PartOpt = {}) {
    const c = g.c, t0 = o.at ?? c.currentTime + 0.3; this.R = new Rng(o.seed ?? Math.floor(Math.random() * 1e9)); this.night = o.night ?? 0; this.I = o.intensity ?? 0; this.tr = o.tr ?? 0; this.barT = this.t0 = t0;
    this.unit = 60 / (th.bpm * (1 - 0.05 * this.night)) / th.bt; this.bars = { a: parse(th.a, th.u), b: parse(th.b, th.u) }; this.ch = { a: chords(th.ca), b: chords(th.cb), r: chords(th.cr ?? th.ca) }; this.scale = scaleOf(th);
    this.out = c.createGain(); this.wet = c.createGain(); this.out.connect(g.music); this.wet.connect(g.musicRev); const f = o.fade ?? 2; for (const [n, v] of [[this.out, th.g], [this.wet, th.rev * th.g]] as const) { n.gain.value = 0; n.gain.setTargetAtTime(v, Math.max(c.currentTime, t0 - 0.1), f * 0.22); }
    for (const [k, [v, p, r]] of Object.entries(LAYERS) as [Layer, [number, number, number]][]) {
      const n = c.createGain(), pn = c.createStereoPanner(), w = c.createGain(); n.gain.value = v; pn.pan.value = p; w.gain.value = r; let h: AudioNode = n;
      if (k === 'pad') h = this.padTone(n); h.connect(pn).connect(this.out); h.connect(w).connect(this.wet); this.L[k] = n;
    }
    (['lead', 'perc', 'arpL', 'war', 'bass', 'ost', 'arpR', 'bell', 'alt'] as Layer[]).forEach((l, i) => { const w = l === 'perc' || l === 'war' || l === 'ost' ? 1 : 2; this.lanes.push({ l, w, k: 1 - (i % 4) * 0.22, t: t0 - 0.05, q: [] }); });
    for (const k of ['war', 'ost'] as const) this.L[k].gain.value = this.warLevel(k); this.begin('intro');
  }
  /** 铺底音色：低通 + 慢速呼吸，合唱另加人声共振峰 */
  private padTone(n: GainNode): AudioNode {
    const c = this.g.c, p = this.th.pad, out = c.createGain(), lp = c.createBiquadFilter(), l = c.createOscillator(), lg = c.createGain(); lp.type = 'lowpass'; lp.frequency.value = p.f * (1 - 0.25 * this.night); lp.Q.value = 0.5; l.frequency.value = 0.07; lg.gain.value = p.f * 0.28; l.connect(lg).connect(lp.frequency); l.start(); this.stops.push(l); n.connect(lp).connect(out);
    if (p.formant) for (const [f, q, v] of [[620, 5, 0.9], [1080, 7, 0.6], [2500, 8, 0.22]] as const) { const b = c.createBiquadFilter(), z = c.createGain(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; z.gain.value = v; n.connect(b).connect(z).connect(out); } return out;
  }
  private stops: OscillatorNode[] = [];
  private warLevel(k: 'war' | 'ost') { return LAYERS[k][0] * (k === 'war' ? smooth(0.12, 0.6, this.I) : smooth(0.05, 0.35, this.I)); }
  intensity(v: number) { if (Math.abs(v - this.I) < 0.02) return; const up = v > this.I; this.I = v; const t = this.g.c.currentTime; for (const k of ['war', 'ost'] as const) { const p = this.L[k].gain; p.cancelScheduledValues(t); p.setTargetAtTime(this.warLevel(k), t, up ? 0.5 : 1.8); } }
  stop(fade: number) { if (this.dead) return; this.dead = true; const t = this.g.c.currentTime; this.endAt = t + fade * 1.6 + 0.5; for (const n of [this.out, this.wet]) { n.gain.cancelScheduledValues(t); n.gain.setTargetAtTime(0, t, fade / 3); } this.q = this.q.filter(e => e.t < t + fade); for (const n of this.lanes) n.q = n.q.filter(e => e.t < t + fade); }
  dispose() { for (const o of this.stops) o.stop(); this.out.disconnect(); this.wet.disconnect(); this.q = []; this.lanes = []; this.jobs = []; }
  pump(now: number, ahead: number) {
    if (this.dead) { this.flush(now, now + ahead); return; }
    const first = Math.min(this.q[0]?.t ?? Infinity, this.jobs[0]?.t ?? Infinity, ...this.lanes.map(l => l.t)); // 主线程卡顿后整体顺延，保持节奏完整
    if (first < now - 0.12) { const d = now + 0.1 - first; for (const e of this.q) e.t += d; for (const j of this.jobs) { j.t += d; for (const h of j.n) h.t += d; } for (const l of this.lanes) { l.t += d; for (const h of l.q) h.t += d; } this.barT += d; }
    let guard = 0; while (this.barT < now + ahead + 2.2 && guard++ < 64) this.bar();
    if (!this.ok) { let miss = 0; for (const a of this.lanes) for (const h of a.q) if (!want(hitKey(h))) miss++; if (miss && now < this.t0 + 1.6) return; this.ok = true; } // 开场等采样线程备好乐器，避免当场生成造成卡顿
    this.flush(now, now + ahead);
  }
  /** 到点的节点事件立即排程；采样声部按 1~2 秒一段收集，每拍最多混一段以摊平开销。到点还没备好的采样就空掉这一下：战鼓一响就在主线程现合成会让画面顿住 */
  private flush(now: number, until: number) {
    let n = 0; for (const e of this.q) { if (e.t >= until) break; n++; e.f(Math.max(e.t, this.g.c.currentTime)); } if (n) this.q.splice(0, n);
    for (const a of this.lanes) while (a.t < until) { const e = a.t + a.w * a.k, h = a.q.filter(x => x.t < e); if (h.length) { a.q = a.q.filter(x => x.t >= e); if (!((a.l === 'war' || a.l === 'ost') && this.warLevel(a.l) < 0.02)) this.jobs.push({ l: a.l, t: a.t, n: h }); } a.t = e; a.k = 1; }
    this.jobs.sort((a, b) => a.t - b.t); for (let k = 0; this.jobs.length && (!k || until - now > 2 || this.jobs[0].t < now + 0.18); k++) this.bake(this.jobs.shift()!);
  }
  private bake(j: Job) {
    const c = this.g.c, src: { b: AudioBuffer; h: Hit; rate: number }[] = []; let len = 0; for (const h of j.n) { if (!want(hitKey(h))) continue; const q = h.m < 0 ? { b: drumBuf(h.k, -1 - h.m), rate: 1 } : toneBuf(h.k, h.m), rate = q.rate * h.rate; src.push({ b: q.b, h, rate }); len = Math.max(len, Math.max(0, h.t - j.t) + Math.min(q.b.duration / rate + 0.05, h.off !== undefined ? h.off + 0.35 : Infinity)); }
    if (!src.length) return; const { b, d, free } = takeBuf(len); for (const { b: s, h, rate } of src) mixIn(d, h.t - j.t, s.getChannelData(0), h.v, rate, h.off, h.bend);
    const n = c.createBufferSource(), late = Math.max(0, c.currentTime - j.t); n.buffer = b; n.connect(this.L[j.l]); n.onended = () => { n.disconnect(); free(); }; n.start(j.t + late, late, Math.max(0.01, len - late));
  }
  private pick<T>(l: readonly T[]) { return this.R.pick(l); }

  // ───────── 段落 ─────────
  private begin(s: Sec) {
    const th = this.th, R = this.R; this.sec = s; this.i = 0; this.len = s === 'intro' ? (th.drive ? 2 : 4) : s === 'rest' && th.drive ? 4 : 8; if (s === 'a') this.loops++;
    if (s === 'a' || s === 'rest' || !this.lead) { this.lead = R.chance(0.35 + 0.35 * this.night) ? this.pick(th.lead) : th.lead[(this.loops) % th.lead.length]; const o = th.alt.filter(x => x !== this.lead); this.alt = this.pick(o.length ? o : th.alt); }
    if (s === 'a' && this.loops > 2 && !th.drive) this.mod = this.mod ? 0 : R.weighted([[0, 5], [-5, 3], [2, 2], [5, 1]], x => x[1])[0]; // 旋宫：隔轮转调再归位
    if (th.arp) { this.arpI = this.pick(th.arp.i); this.arpP = [this.pick(th.arp.p), this.pick(th.arp.p)]; } if (th.bass) this.bassP = this.pick(th.bass.p); this.solo = this.scale.length;
  }
  private next() { const l = (this.th.drive ? NEXT_DRIVE : NEXT)[this.sec]; this.begin(this.R.weighted(l, x => x[1])[0]); }
  private ev(t: number, f: (t: number) => void) { this.q.push({ t, f }); }
  private hit(l: Layer, h: Hit) { want(hitKey(h)); this.lanes.find(a => a.l === l)!.q.push(h); }
  private drum(l: Layer, k: string, vr: number, t: number, v: number, rate = 1) { this.hit(l, { t, k, m: -1 - vr, v, rate, off: this.th.bpm > 100 && (k === 'taiko' || k === 'tom') ? 0.3 : undefined }); }
  private base() { return this.th.key + this.tr + this.mod; }

  private bar() {
    const { th, R, unit: u } = this, t0 = this.barT, s = this.sec, i = this.i, pr = s === 'rest' ? this.ch.r : s === 'b' || s === 'b2' ? this.ch.b : this.ch.a, c = pr[i % 8], nx = pr[(i + 1) % 8], quiet = s === 'intro' || s === 'rest', big = s === 'b2' || s === 'b';
    const T = (x: number) => t0 + x * u + (th.swing && x % 2 === 1 ? th.swing * u : 0);
    this.pads(c, t0, th.u * u, big ? 1.1 : quiet ? 0.95 : 1); if (th.arp) this.arp(c, T, quiet ? (s === 'intro' ? 0.6 : 0.45) : 1);
    if (th.bass && !(s === 'intro' && i < 2)) this.bass(c, nx, T, quiet ? 0.7 : 1);
    if (th.bell && R.chance(th.bell.n * (i % 2 ? 0.45 : 1) * (1 + 0.4 * this.night))) { const m = this.fit(c.t[R.int(0, c.t.length - 1)] + this.base(), th.bell.i), at = i % 2 ? this.pick([0, th.bt, th.bt * 2]) : 0; this.tone('bell', th.bell.i, T(at), m, 2, 0.55 + R.next() * 0.35); if (R.chance(0.35)) this.tone('bell', th.bell.i, T(at + 1), this.fit(c.t[c.t.length - 1] + this.base(), th.bell.i), 2, 0.4); }
    const pk = (quiet && !th.drive ? 0 : s === 'a' && this.loops === 1 && !th.drive ? 0.7 : 1) * (1 - 0.45 * this.night); if (th.perc && pk > 0) this.drums(th.perc, 'perc', T, pk, i); this.drums(th.war, 'war', T, 1, i);
    if (th.ost) { const p = th.ost.p; for (let k = 0; k < p.length; k++) if (p[k] !== '.') this.tone('ost', th.ost.i, T(k / 2), this.ladder(c, parseInt(p[k], 36), this.fitBase(th.ost.i, -6)), 0.5, (k % 4 ? 0.62 : 0.95) * R.range(0.85, 1.05)); }
    if (s === 'a' || s === 'b') this.melody(this.bars[s][i], c, T, 'lead', this.lead, 1, i);
    else if (s === 'a2') { this.melody(this.bars.a[i], c, T, 'lead', this.alt, 0.95, i); this.answer(this.bars.a[i], c, T, this.lead); }
    else if (s === 'b2') { this.melody(this.bars.b[i], c, T, 'lead', this.lead, 1, i); if (i > 1) this.melody(this.bars.b[i], c, T, 'alt', this.alt, 0.62, i, 0); }
    else if (s === 'dev') this.develop(c, T, i); else if (s === 'rest') this.improv(c, T, i);
    if (s === 'intro' && i === this.len - 1 || i === this.len - 1 && !quiet) this.fill(T);
    if (th.drive && i === 0) { this.drum('perc', 'cym', 0, t0, 0.13); if (s === 'intro' || s === 'b2') this.drum('perc', 'luo', 0, t0, 0.3); }
    this.barT += th.u * u; if (++this.i >= this.len) this.next(); this.q.sort((a, b) => a.t - b.t);
  }

  // ───────── 声部 ─────────
  private fit(m: number, inst: string) { const [lo, hi] = RANGE[inst]; while (m < lo) m += 12; while (m > hi) m -= 12; return m; }
  private fitBase(inst: string, off = 0) { const lo = RANGE[inst][0] + 6 + off; let b = this.base(); while (b - 12 >= lo) b -= 12; while (b < lo) b += 12; return b; }
  /** 和弦音阶梯：从 base 附近最低的和弦音起第 i 级 */
  private ladder(c: Chord, i: number, base: number) { const pc = [...new Set(c.t.map(x => ((x % 12) + 12) % 12))].sort((a, b) => a - b), rp = ((c.t[0] % 12) + 12) % 12, r = pc.indexOf(rp), n = pc.length, k = ((r + i) % n + n) % n, o = Math.floor((r + i) / n); return base + pc[k] + o * 12 - (rp > 7 ? 12 : 0); }
  private tone(l: Layer, inst: string, t: number, m: number, d: number, v: number, o: { from?: number; off?: number; bend?: [number, number]; raw?: boolean } = {}) {
    const c = this.g.c, lv = RANGE[inst][2] * v; if (!o.raw) t += (this.R.next() - 0.5) * 0.014;
    if (inst in WINDS) { this.ev(t, x => blow(c, this.L[l], inst, x, m, d * this.unit * 0.96, lv, { from: o.from })); return; }
    this.hit(l, { t, k: inst, m, v: lv, rate: 1, off: o.off, bend: o.bend });
  }
  private pads(c: Chord, t: number, d: number, k: number) {
    const b = this.base(), lo = 50, tg = c.t.map(x => ((x + b) % 12 + 12) % 12), v: number[] = []; // 声部就近连接
    tg.forEach((pc, i) => { const p = this.prevPad[i] ?? 57 + i * 4; let m = lo + ((pc - lo) % 12 + 12) % 12; while (Math.abs(m + 12 - p) < Math.abs(m - p) && m + 12 < 74) m += 12; while (v.includes(m)) m += 12; v.push(m); }); v.sort((a, z) => a - z); this.prevPad = v; const w = this.th.pad.w, g = 0.022 * this.th.pad.v * k * (3 / Math.max(3, v.length)) ** 0.5;
    this.ev(t, x => pad(this.g.c, this.L.pad, w, x, d, v, g, this.th.drive ? 0.12 : 1.1));
  }
  private arp(c: Chord, T: (x: number) => number, dens: number) {
    const a = this.th.arp!, p = this.arpP[this.i % 4 === 3 ? 1 : 0], base = this.fitBase(this.arpI, a.lo ?? 0), R = this.R;
    for (let k = 0; k < p.length; k++) { if (p[k] === '.' || (k && R.next() > dens * 0.93)) continue; const n = parseInt(p[k], 36), m = this.fit(this.ladder(c, n, base), this.arpI), beat = k % (this.th.bt * 2) === 0; this.tone(n < 3 ? 'arpL' : 'arpR', this.arpI, T(k / 2), m, 1, (a.v ?? 0.8) * (beat ? 0.8 : 0.6) * R.range(0.82, 1.08)); }
  }
  private bass(c: Chord, nx: Chord, T: (x: number) => number, v: number) {
    const b = this.th.bass!, p = this.bassP; let r = c.r + this.base(); while (r > 50) r -= 12; while (r < 38) r += 12;
    for (let k = 0; k < p.length; k++) { let x = p[k]; if (x === '.') continue; if (v < 0.8 && k) continue; let m = x === 'f' ? r + ((c.t[0] + 7 - c.r) % 12 + 12) % 12 : x === 'o' ? r + 12 : r; if (k === p.length - 1 && this.R.chance(0.3)) { x = 'n'; m = r + (nx.r > c.r ? 2 : -2); if (!this.inScale(m)) m = r; } this.tone('bass', b.i, T(k), m, 2, (b.v ?? 1) * v * (k ? 0.78 : 1), { off: this.th.drive ? this.unit * 1.4 : undefined }); }
  }
  private inScale(m: number) { const p = ((m - this.base()) % 12 + 12) % 12; return this.scale.includes(p); }
  private drums(k: Record<string, string>, l: 'perc' | 'war', T: (x: number) => number, v: number, bar: number) {
    for (const [d, p] of Object.entries(k)) { const [id, pitch] = d.split(':'), lv = (DRUM[id] ?? 0.15) * v; for (let i = 0; i < p.length; i++) { const n = p.charCodeAt(i) - 48; if (n < 1 || n > 9 || (n < 5 && this.R.chance(0.12)) || (id === 'cym' && bar % 2)) continue; const vel = lv * (n / 9) ** 1.4 * this.R.range(0.86, 1.06), dr = isDrum(id), rate = 0.985 + this.R.next() * 0.03, m = +(pitch ?? 60), t = T(i / 2) + (this.R.next() - 0.5) * 0.008; if (dr) this.drum(l, id, i & 1, t, vel, rate); else this.hit(l, { t, k: id, m, v: vel, rate: 1 }); } }
  }
  /** 五声邻音：dir 级 */
  private step(m: number, dir: number) { let x = m, n = Math.abs(dir), g = 0; const s = Math.sign(dir); while (n && g++ < 40) { x += s; if (this.inScale(x)) n--; } return x; }
  /** 避免强拍小二度撞音 */
  private snap(m: number, c: Chord) { const b = this.base(), pc = c.t.map(x => ((x + b) % 12 + 12) % 12), p = ((m % 12) + 12) % 12; if (pc.includes(p) || !pc.some(q => (q - p + 12) % 12 === 1 || (p - q + 12) % 12 === 1)) return m; for (const d of [-1, 1, -2, 2]) if (pc.includes(((p + d) % 12 + 12) % 12)) return m + d; return m; }
  private shift(notes: Note[][], inst: string) { let s = 0, n = 0; for (const b of notes) for (const x of b) { s += x.m * x.n; n += x.n; } const [lo, hi] = RANGE[inst], ctr = (lo + hi) / 2 + (inst === 'zheng' || inst === 'pipa' ? 2 : 0), m = s / Math.max(1, n) + this.base(); return Math.round((ctr - m) / 12) * 12 + this.base(); }
  private melody(bar: Note[], _c: Chord, T: (x: number) => number, l: 'lead' | 'alt', inst: string, v: number, i: number, orn = 1) {
    const src = this.sec === 'b' || this.sec === 'b2' ? this.bars.b : this.bars.a, sh = this.shift(src, inst) ; bar.forEach((n, k) => this.sing(l, inst, T(n.u), n.m + sh, n.n, v * (n.u === 0 ? 1.05 : n.u % this.th.bt ? 0.88 : 0.96) * (i % 4 === 3 ? 0.93 : 1), orn, k === bar.length - 1));
  }
  /** 单音演奏：按乐器加花（倚音/滑音/轮指/八度/回音） */
  private sing(l: Layer, inst: string, t: number, m: number, n: number, v: number, orn = 1, end = false) {
    const R = this.R, th = this.th, u = this.unit, [lo, hi] = RANGE[inst], D = th.dens * orn; while (m > hi + 1) m -= 12; while (m < lo - 1) m += 12; const prev = this.last; this.last = m;
    if (inst in WINDS) {
      if (n >= 1 && R.chance(0.3 * D)) { const g = this.step(m, R.chance(0.7) ? 1 : -1); this.tone(l, inst, t - 0.02, g, 0.07 / u, v * 0.7, { raw: true }); this.tone(l, inst, t + 0.055, m, n - 0.07 / u, v, { from: g, raw: true }); }
      else if (n >= 5 && end && R.chance(0.4 * D)) { this.tone(l, inst, t, m, n - 1.5, v, { from: Math.abs(prev - m) < 6 && prev ? prev : undefined }); this.tone(l, inst, t + (n - 1.5) * u, this.step(m, 1), 0.5, v * 0.7); this.tone(l, inst, t + (n - 1) * u, m, 1, v * 0.75); }
      else this.tone(l, inst, t, m, n, v, { from: prev && Math.abs(prev - m) <= 5 && prev !== m && R.chance(0.42) ? prev : R.chance(0.12) ? m - 1 : undefined }); return;
    }
    if (inst === 'pipa' && n >= 3) { const d = u / (u > 0.32 ? 4 : 3), k = Math.floor((n - 0.6) * u / d); for (let j = 0; j < k; j++) this.tone(l, inst, t + j * d, m, 0.5, v * (j ? 0.42 + 0.34 * Math.sin(Math.PI * j / k) : 0.95)); return; } // 轮指
    if (inst === 'zheng' || inst === 'qin') { const sl = n >= 2 && R.chance(0.34 * D + 0.1); this.tone(l, inst, t, m, n, v, sl ? { bend: [m - this.step(m, -1) > 3 ? -2 : -(m - this.step(m, -1)), 0.055] } : {}); if (n >= 3 && R.chance(0.5)) this.tone(l, inst, t + 0.018, m - 12, n, v * 0.5); if (n >= 4 && R.chance(0.45 * D)) { this.tone(l, inst, t + (n - 2) * u, this.step(m, 2), 1, v * 0.45); this.tone(l, inst, t + (n - 1) * u, this.step(m, 1), 1, v * 0.42); } return; }
    this.tone(l, inst, t, m, n, v); if (n >= 3 && R.chance(0.4)) this.tone(l, inst, t + u, m + 12 > hi ? m : m + 12, 1, v * 0.36); if (n >= 2 && R.chance(0.25 * D)) this.tone(l, inst, t + (n - 1) * u, this.step(m, R.chance(0.5) ? 1 : -1), 1, v * 0.5);
  }
  /** 对答：旋律长音处由另一乐器填入和弦音小句 */
  private answer(bar: Note[], c: Chord, T: (x: number) => number, inst: string) { const n = bar[bar.length - 1]; if (!n || n.n < 3 || this.R.chance(0.2)) return; const k = Math.min(4, Math.floor(n.n) - 1), b = this.fitBase(inst, 8); let j = this.R.int(2, 4); for (let i = 0; i < k; i++) { this.sing('alt', inst, T(n.u + n.n - k + i), this.ladder(c, j, b), i === k - 1 ? 1.5 : 1, 0.62, 0.3); j += this.R.pick([-1, 1, 1]); } }
  /** 发展：取主/副题动机，沿五声级进模进，两件乐器轮流 */
  private develop(c: Chord, T: (x: number) => number, i: number) {
    const src = i < 4 ? this.bars.a : this.bars.b, bar = src[(i >> 1) * 2 % 4 + (i & 1)], inst = (i >> 1) & 1 ? this.alt : this.lead, l = (i >> 1) & 1 ? 'alt' : 'lead', sh = this.shift(src, inst), sq = [0, 1, -1, 2][(i >> 1) & 3];
    bar.forEach((n, k) => { let m = this.step(n.m + sh, sq); if (n.u % this.th.bt === 0 || n.n > 1) m = this.snap(m, c); this.sing(l, inst, T(n.u), m, n.n, l === 'alt' ? 1.1 : 0.95, 1, k === bar.length - 1); });
  }
  /** 留白：独奏乐器在和弦音附近即兴，疏而不断 */
  private improv(c: Chord, T: (x: number) => number, i: number) {
    const inst = this.th.solo ?? this.lead, R = this.R; if (R.chance(this.th.drive ? 0.1 : i % 4 === 3 ? 0.55 : 0.28)) return; const cell = R.pick(CELLS[this.th.u] ?? CELLS[8]), base = this.fitBase(inst, 4), top = RANGE[inst][1] - 2; let p = this.solo > 40 ? this.solo : this.ladder(c, 2, base);
    cell.forEach(([u, n], k) => { p = this.step(p, R.pick([-2, -1, -1, 1, 1, 2, 3])); if (p > top) p = this.step(p, -4); if (p < base) p = this.step(p, 4); if (!k || n > 2) { const l = this.ladder(c, 0, base); let best = l, bd = 99; for (let j = 0; j < 9; j++) { const q = this.ladder(c, j, base); if (Math.abs(q - p) < bd) { bd = Math.abs(q - p); best = q; } } p = best; } this.sing('lead', inst, T(u), p, n, 0.8, 1.2, k === cell.length - 1); }); this.solo = p;
  }
  /** 段落衔接：刮奏或鼓滚奏 */
  private fill(T: (x: number) => number) {
    const R = this.R, u = this.unit, th = this.th, end = T(th.u);
    if (th.drive) { for (let k = 0; k < 8; k++) { const v = 0.12 + k * 0.035; this.drum('perc', 'tom', k & 1, end - (8 - k) * u / 4 * (th.u === 8 ? 1 : 0.75), v, 1 + (k % 3) * 0.06); } return; }
    const z = [...th.lead, ...th.alt, ...(th.arp?.i ?? [])].includes('zheng'); if (!z || R.chance(0.35)) return; const up = R.chance(0.7), k = R.int(10, 15), d = Math.min(0.062, u * 1.7 / k); let m = this.fitBase('zheng') + (up ? 0 : 24); m = this.step(m, up ? 1 : -1);
    for (let j = 0; j < k; j++) { const x = m; if (x <= 92) this.tone('arpR', 'zheng', end - (k - j) * d, x, 1, 0.28 + 0.3 * j / k, { raw: true, off: 0.5 }); m = this.step(m, up ? 1 : -1); }
  }
}

/** 用音频时钟防抖。一次爆发留下的热度只能维持战斗，不能在脱战后触发切曲。 */
export class BattleCue {
  private since: number | null = null; private bossSince: number | null = null; private active = false;
  update(now: number, intensity: number, boss: boolean, fighting: boolean) {
    this.since = intensity > 0.72 ? this.since ?? now : null;
    this.bossSince = boss ? this.bossSince ?? now : null;
    if (intensity < 0.12) this.active = false;
    if (this.bossSince !== null && now - this.bossSince >= 3) { this.active = true; return 'boss'; }
    if (!boss && fighting && this.since !== null && now - this.since >= 3) this.active = true;
    return this.active ? 'battle' : null;
  }
}

/** 主题切换与调度时钟 */
export class Music {
  cur: Part | null = null; private seen = 0; private lag = 0; private old: Part[] = []; private want: string | null = null; night = 0; I = 0;
  private tracks: Tracks;
  constructor(readonly g: Graph) { this.tracks = new Tracks(g); }
  get id() { return this.want; }
  play(id: string | null, o: { tr?: number; fade?: number } = {}) {
    if (id === this.want) return; this.want = id;
    const f = o.fade ?? 2;
    this.tracks.play(id, f, ok => {
      if (this.cur) { this.cur.stop(f); this.old.push(this.cur); this.cur = null; }
      const th = !ok && id ? THEME.get(id) : undefined;
      if (th) this.cur = new Part(this.g, th, { tr: o.tr, fade: f, night: this.night, intensity: this.I, at: this.g.c.currentTime + 0.35 });
    });
  }
  intensity(v: number) { this.I = clamp(v, 0, 1); this.cur?.intensity(this.I); }
  /** 主线程繁忙(掉帧)时自动加长提前量 */
  tick(ahead = 0.6) { const now = this.g.c.currentTime; if (this.seen) this.lag = Math.max(now - this.seen, this.lag * 0.97); this.seen = now; ahead = clamp(this.lag * 1.6 + 0.35, ahead, 2.4); this.cur?.pump(now, ahead); for (const p of [...this.old]) { p.pump(now, ahead); if (now > p.endAt) { p.dispose(); this.old.splice(this.old.indexOf(p), 1); } } }
}
