// 自适应编曲：谱面按拍预排进时间线；段落（主歌、副歌、落点）在小节线上换，层随战况进出，滤波与失真跟着张力走。
import type { MusicScene } from './api';
import type { Graph, Voice } from './graph';
import type { InstId } from './dsp/specs';
import type { RegionDef, RegionId } from '../core/types';
import { keyOf, homeChord, type Chord, type Key } from './theory';
import { chordAt, compile, METER, type CSec, type Chan, type Layer, type MEv, type Part, type Track } from './score/build';
import { SONG } from './score/regions'; import { LORD } from './score/lords'; import { TITAN } from './score/titans'; import { AFTERPARTY, ENDING, FREESTYLE, HARBOR, HOME, TITLE } from './score/places';
import { TRIM } from './score/trim';
import { playNote } from './perform';
export interface FightMood { stage: 1 | 2 | 3; broken: boolean; combo: number; hp: number; hush: boolean; chain: number; red: boolean }
export const CALM: FightMood = { stage: 1, broken: false, combo: 0, hp: 1, hush: false, chain: 0, red: false };
const FIGHTS: MusicScene[] = ['fight', 'big', 'lord', 'giant', 'atlas', 'crescendo', 'expedition'];
/** 有登场引子的场面 */
const INTRO: MusicScene[] = ['lord', 'giant', 'atlas', 'crescendo'];
export const isFight = (s: MusicScene) => FIGHTS.includes(s);
/** 场景 → 曲目与主音。航行、搏鱼、大鱼是同一首歌的不同段落 */
export function trackOf(s: MusicScene, r: RegionId, k: Key): { t: Track; key: number } | null {
  const at = (t: Track | undefined) => (t ? { t, key: t.key ?? k.tonic } : null);
  switch (s) {
    case 'title': return at(TITLE); case 'home': return at(HOME); case 'ending': return at(ENDING); case 'atlas': return at(TITAN.hush); case 'crescendo': return at(TITAN.skysea); case 'harbor': return at(HARBOR); case 'expedition': return at(FREESTYLE); case 'afterparty': return at(AFTERPARTY);
    case 'sail': case 'fight': case 'big': return at(SONG[r]); case 'lord': return at(LORD[r] ?? SONG[r]); case 'giant': return at(TITAN[r] ?? SONG[r]); default: return null;
  }
}
export const ALL_TRACKS: Track[] = [TITLE, HOME, HARBOR, AFTERPARTY, FREESTYLE, ENDING, ...Object.values(SONG), ...Object.values(LORD), ...Object.values(TITAN)] as Track[];
/** 换段、收尾用到的公共转场 */
export const FX_SET = ['crash', 'revc', 'imp', 'fall', 'dive', 'tomL', 'tomH', 's909'];
/** 曲目要用的采样 */
export const needs = (t: Track) => [...new Set(Object.values(t.ch).map((c) => (c.i ? 'inst:' + c.i : c.s!)))];
export interface Ctx { part: Part; /** 抛竿与等口 */ cast: boolean; speed: number; night: number; big: boolean; /** 曲目不分场面 */ full: boolean }
/** 这一刻每一层该有多响 */
export function layerLevel(l: Layer, m: FightMood, x: Ctx): number {
  if (l === 'fx') return 1; if (x.full) return m.hush ? (l === 'base' || l === 'pad' ? 1 : 0.4) : 1;
  if (x.part === 'v') {
    if (x.cast) return l === 'base' ? 1.15 : l === 'pad' ? 1.4 : l === 'mel' ? 0.4 : 0;
    const go = Math.min(1, Math.max(0, (x.speed - 0.15) * 1.6)), dim = 1 - 0.35 * x.night;
    switch (l) { case 'base': case 'pad': return 1; case 'bass': return 0.9; case 'chd': return 0.85 * dim; case 'mel': return 0.9; case 'arp': return (0.25 + 0.75 * go) * dim; case 'hi': return 0.6 * go; case 'top': return 0; case 'dr0': return 0.45 + 0.4 * go; case 'dr1': return 0.4 + 0.4 * go; case 'dr2': return 0.6 * go; default: return 0; }
  }
  if (x.part === 'd') return l === 'mel' ? 1.05 : 1;
  const heat = m.combo >= 9 ? 2 : m.combo >= 4 ? 1 : 0, lv = m.stage + heat + (x.big ? 1 : 0), dr = m.hush ? 0.3 : 1;
  switch (l) {
    case 'base': case 'pad': return 1; case 'bass': return m.hush ? 0.7 : 1; case 'chd': return m.hush ? 0.4 : 1; case 'mel': return m.hush ? 0.35 : 1; case 'dr0': case 'dr1': return dr;
    case 'arp': return lv >= 2 ? dr : 0.45 * dr; case 'dr2': return lv >= 2 || m.red ? dr : 0; case 'hi': return lv >= 2 ? dr : 0; case 'dr3': return lv >= 3 || m.chain >= 3 ? dr : 0; case 'top': return lv >= 3 ? dr : 0; default: return 1;
  }
}
interface Ch { def: Chan; in: GainNode; flt: BiquadFilterNode | null; lv: number; vs: Voice[]; prev: number; prevEnd: number }
/** 全部曲子的基准音量（分贝），给音效与环境声留出余量 */
const BASE = -2;
/** 主歌层少，抬一点才不会一进副歌吓人一跳 */
const VERSE = 1.52;
/** 各层独奏量过之后的配平：旋律要唱在最前面，垫子别被鼓埋掉 */
const MIX: Partial<Record<Layer, number>> = { mel: 1.28, pad: 1.35, base: 1.25, top: 1.3, chd: 1.12 };
let CURVE: Float32Array | null = null;
class Deck {
  sec: CSec[]; si = 0; ei = 0; /** 本段第一拍的时刻 */ t0 = 0; /** 本段第一拍的累计拍数 */ pos0 = 0; readonly spb: number; started = false; asked = 0; /** 先放四小节引子再进副歌 */ intro = false; dead = Infinity; pend: { t: number; part: Part } | null = null; ch = new Map<string, Ch>(); nodes: AudioNode[] = [];
  g: GainNode; gate: GainNode; tn: GainNode; dr: GainNode; duck: GainNode; lp: BiquadFilterNode; dirt: GainNode; wv: GainNode; wd: GainNode;
  constructor(readonly tr: Track, readonly key: number, gr: Graph) {
    this.sec = compile(tr, key); this.spb = 60 / tr.bpm; const c = gr.ctx, G = () => { const n = c.createGain(); this.nodes.push(n); return n; }, trim = Math.pow(10, ((tr.g ?? 0) + (TRIM[tr.id] ?? 0) + BASE) / 20);
    this.g = G(); this.gate = G(); this.tn = G(); this.dr = G(); this.duck = G(); this.dirt = G(); this.wv = G(); this.wd = G(); this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.Q.value = 0.8; this.lp.frequency.value = 18000; const sh = c.createWaveShaper(), post = G(); this.nodes.push(this.lp, sh); this.dirt.gain.value = 0; post.gain.value = 0.35;
    if (!CURVE) { CURVE = new Float32Array(1025); for (let i = 0; i < 1025; i++) CURVE[i] = Math.tanh((i / 512 - 1) * 5); } sh.curve = CURVE as Float32Array<ArrayBuffer>;
    this.tn.connect(this.duck); this.duck.connect(this.lp); this.lp.connect(this.gate); this.lp.connect(this.dirt); this.dirt.connect(sh); sh.connect(post); post.connect(this.gate); this.dr.connect(this.gate); this.gate.connect(this.g); this.g.gain.value = 0; this.wv.gain.value = 0; this.wd.gain.value = 0; this.g.connect(gr.bus.music.in); this.wv.connect(gr.bus.music.wet); this.wd.connect(gr.bus.music.dl);
    for (const [n, d] of Object.entries(tr.ch)) {
      const i = c.createGain(); i.gain.value = 0; let last: AudioNode = i, flt: BiquadFilterNode | null = null; this.nodes.push(i); const auto = tr.form.some((s) => n + '~' in s.p);
      if (d.lp || auto) { flt = c.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = d.lp ?? 9000; flt.Q.value = auto ? 5 : 0.7; last.connect(flt); last = flt; this.nodes.push(flt); } if (d.pan) { const p = c.createStereoPanner(); p.pan.value = d.pan; last.connect(p); last = p; this.nodes.push(p); }
      last.connect(d.s || d.free ? this.dr : this.tn); if (d.w) { const s = G(); s.gain.value = d.w; last.connect(s); s.connect(this.wv); } if (d.d) { const s = G(); s.gain.value = d.d; last.connect(s); s.connect(this.wd); }
      this.ch.set(n, { def: d, in: i, flt, lv: -1, vs: [], prev: 0, prevEnd: -9 });
    } this.trim = trim;
  }
  readonly trim: number;
  fade(v: number, sec: number, t: number) { for (const g of [this.g, this.wv, this.wd]) g.gain.setTargetAtTime(v, t, Math.max(0.01, sec / 3)); }
  has(p: Part) { return this.sec.some((s) => s.part === p); }
  first(p: Part) { const i = this.sec.findIndex((s) => s.part === p); return i < 0 ? 0 : i; }
  get part(): Part { return this.sec[this.si]!.part; }
  chord(t: number): Chord { const s = this.sec[this.si]!, b = (t - this.t0) / this.spb; return chordAt(s.ch, Math.max(0, Math.min(s.beats - 0.01, b))); }
  dispose() { for (const n of this.nodes) n.disconnect(); }
}
/** 频段包络的环：0 底鼓 1 军鼓 2 高频 3 旋律 */
const RING = 96, TAUS = [0.13, 0.15, 0.06, 0.2], BAND: Record<string, 0 | 1 | 2> = { kick: 0, hb: 0, snr: 1, prc: 1, hat: 2, oh: 2, shk: 2, ride: 2, cr: 2 };
export class Music {
  cur: Deck | null = null; old: Deck[] = []; key: Key; region: RegionId; scene: MusicScene = 'silence'; mood: FightMood = { ...CALM }; speed = 0; night = 0; casting = false; private place = new Map<string, number>(); private fadeIn = 1; private ult = 0; /** 磁带停转后到这一刻才放开滤波 */ private thaw = 0; private T = 0.5; private Tat = 0; private rt = new Float64Array(RING); private rv = new Float32Array(RING); private rd = new Float32Array(RING); private rb = new Uint8Array(RING); private ri = 0; private bnd: [number, number, number, number] = [0, 0, 0, 0]; /** 供离线检查：排过的音 */ log: MEv[] | null = null;
  constructor(private gr: Graph, r: RegionDef) { this.key = keyOf(r.mode); this.region = r.id; }
  get fighting() { return isFight(this.scene); }
  private x(part: Part): Ctx { return { part, cast: this.casting, speed: this.speed, night: this.night, big: this.scene === 'big' || this.scene === 'atlas' || this.scene === 'crescendo', full: !!this.cur?.tr.full || (part === 'v' && this.fighting) }; }
  setRegion(r: RegionDef) { if (this.region === r.id) return; this.key = keyOf(r.mode); this.region = r.id; if (this.scene !== 'silence') { const s = this.scene; this.scene = 'silence'; this.play(s, 3); } }
  /** 场面想要哪一段 */
  private want(d = this.cur): Part { if (!d) return 'v'; const p: Part = !this.fighting ? 'v' : this.mood.broken || this.ult > this.gr.now ? 'd' : 'c'; return d.has(p) ? p : p === 'd' && d.has('c') ? 'c' : d.has('v') ? 'v' : 'c'; }
  /** 切场景。同一首歌只换段；换歌则等旧歌的小节线 */
  play(s: MusicScene, fade = 1.6) {
    const n = trackOf(s, this.region, this.key), was = this.scene, d = this.cur; this.scene = s; if (!this.fighting) { this.mood = { ...CALM }; this.ult = 0; this.tension(0.5); } if (this.fighting) this.casting = false;
    if (d && n && d.tr === n.t) { if (was !== s) { this.goTo(this.want(), this.fighting && !isFight(was)); this.apply(0.25); } return; }
    if (d) { if (!n || !d.started) this.retire(d, fade); this.old.push(d); this.cur = null; if (d.started) this.place.set(d.tr.id, (d.si + 1) % d.sec.length); }
    if (!n) return; this.gr.bank.want([...needs(n.t), ...FX_SET], true); const e = new Deck(n.t, n.key, this.gr); e.asked = this.gr.now; this.cur = e; this.fadeIn = fade;
    const p = this.want(e), i = this.place.get(n.t.id) ?? -1; e.si = i >= 0 && e.sec[i]?.part === p ? i : e.first(p); if (p === 'c' && INTRO.includes(s) && e.has('v')) { e.si = e.first('v'); e.intro = true; } this.apply(0.01);
  }
  private retire(d: Deck, fade: number, t = this.gr.now) { if (d.dead < Infinity) return; if (!d.started) { d.dead = t; return; } d.fade(0, fade, t); d.dead = t + fade * 1.8; }
  /** 在小节线上换段。fill 为进段前的填充 */
  private goTo(p: Part, fill = false) {
    const d = this.cur; if (!d) return; if (!d.started) { d.si = d.first(p); d.ei = 0; return; } if (d.pend ? d.pend.part === p : d.part === p) return; if (d.pend && d.part === p) { d.pend = null; return; }
    const w = d.spb * METER > 2.1 ? METER / 2 : METER, t = d.t0 + Math.ceil(((this.gr.now + Math.max(0.37, d.spb * 0.9)) - d.t0) / d.spb / w) * w * d.spb; d.pend = { t, part: p }; if (fill) this.fill(t, 1); else if (p === 'v') this.hit('fall', t, 0.4);
  }
  /** 斗志、连段等变化后调用 */
  set(m: Partial<FightMood>) {
    const a = this.mood, b = { ...a, ...m }; this.mood = b; const d = this.cur;
    if (b.broken !== a.broken && this.fighting && d?.started) { if (b.broken) this.drop(); else { this.goTo(this.want()); } }
    if (b.stage > a.stage && d?.started && !b.broken) { const t = this.line(1); this.fill(t, 0.8); this.apply(0.02, t); } else this.apply(b.broken ? 0.02 : 0.18);
  }
  cast(on: boolean) { if (this.casting === on || this.fighting) return; this.casting = on; this.apply(on ? 0.35 : 0.6); this.filter(on ? 0.5 : 0.25); }
  /** 张力 → 滤波与失真：松了闷下去，正区全亮，红区发脏 */
  tension(T: number) { const now = this.gr.now; if (Math.abs(T - this.T) < 0.03 || now - this.Tat < 0.05) return; this.T = T; this.Tat = now; this.filter(0.12); }
  private filter(tc: number) {
    const d = this.cur; if (!d || this.gr.now < this.thaw) return; const T = this.T, f = this.fighting && !d.tr.full, ss = (a: number, b: number) => { const x = Math.max(0, Math.min(1, (T - a) / (b - a))); return x * x * (3 - 2 * x); };
    const hz = f ? 650 * Math.pow(2, 4.8 * ss(0.02, 0.42)) : this.casting ? 950 : 18000 * Math.pow(2, -0.7 * this.night); this.gr.ramp(d.lp.frequency, Math.min(18000, hz), tc); this.gr.ramp(d.dirt.gain, f ? 0.85 * ss(0.78, 1.08) : 0, tc);
  }
  apply(tc = 0.3, at = this.gr.now) { const d = this.cur; if (!d) return; const x = this.x(d.pend?.part ?? d.part); for (const c of d.ch.values()) { const v = layerLevel(c.def.l, this.mood, x) * (x.part === 'v' && !x.full ? VERSE : 1) * (MIX[c.def.l] ?? 1); if (Math.abs(v - c.lv) < 0.01) continue; c.lv = v; c.in.gain.setTargetAtTime(v * Math.pow(10, c.def.g / 20) * d.trim, at, tc); } this.filter(Math.max(0.05, tc)); }
  /** 下一条 n 拍线 */
  private line(n: number) { const d = this.cur!; return d.t0 + Math.ceil((this.gr.now + 0.37 - d.t0) / d.spb / (n * METER)) * n * METER * d.spb; }
  /** 下一个网格时刻。div 为每拍几格；离得超过 max 秒则返回现在 */
  grid(div = 2, max = 0.12) { const d = this.cur, now = this.gr.now; if (!d?.started) return now; const s = d.spb / div, t = d.t0 + Math.ceil((now + 0.004 - d.t0) / s) * s; return t - now > max ? now : t; }
  private hit(id: string, t: number, v: number, o: { off?: number; to?: AudioNode; rate?: number; pr?: number } = {}) { const b = this.gr.bank.one(id), d = this.cur; if (!b || !d) return null; const x = this.gr.start(b, { t, v: v * Math.min(1, d.trim), to: o.to ?? d.dr, off: o.off, rate: o.rate, tag: 'fill', pr: o.pr ?? 5, wet: 0.12, wetTo: d.wv }); return x; }
  /** 填充：最后一拍军鼓滚起来，反向镲正好收在线上，落下一记镲 */
  private fill(t: number, v: number) {
    const d = this.cur!, now = this.gr.now, L = Math.min(1.5, t - now - 0.02), s = d.tr.ch.snr?.s ?? 's909'; this.hit('revc', t - L, 0.5 * v, { off: 1.6 - L });
    const n = d.spb > 0.55 ? 6 : 4; for (let i = 0; i < n; i++) { const q = t - (n - i) * d.spb / 4; if (q > now) this.hit(i % 3 === 2 ? 'tomH' : i === n - 1 ? 'tomL' : s, q, v * (0.22 + 0.3 * i / n)); } this.hit('crash', t, 0.42 * v); this.hit('imp', t, 0.4 * v);
  }
  /** 掐断已经排进去的音 */
  private cutFrom(d: Deck, t: number, tc = 0.012) { for (const c of d.ch.values()) { for (const v of c.vs) this.gr.kill(v, Math.max(this.gr.now, Math.min(t, v.t0 > t ? this.gr.now : t)), tc); c.vs = []; } d.duck.gain.cancelScheduledValues(t); d.duck.gain.setTargetAtTime(1, t, 0.01); for (const c of d.ch.values()) if (c.flt) c.flt.frequency.cancelScheduledValues(t); }
  /** 从 t 起由某段的第一拍重新数 */
  private restart(d: Deck, t: number, p: Part) { d.pos0 = Math.round(d.pos0 + (t - d.t0) / d.spb); d.t0 = t; d.si = d.first(p); d.ei = 0; d.pend = null; }
  /** BREAK 与绝技：当场全断，停半拍，再从落点第一拍全奏。返回落下的时刻 */
  drop(bars = 0): number {
    const d = this.cur, now = this.gr.now; if (!d?.started || !d.has('d')) return now; const t = d.t0 + Math.ceil((now + 0.45 * d.spb + 0.05 - d.t0) / d.spb) * d.spb; if (bars) this.ult = t + bars * METER * d.spb;
    if (d.part === 'd' && !d.pend) return now; this.cutFrom(d, now); this.restart(d, t, 'd'); this.apply(0.01); const g = d.wv.gain; g.setTargetAtTime(1, t, 0.02);
    const L = Math.min(1.5, t - now); this.hit('revc', now, 0.75, { off: 1.6 - L, pr: 8 }); const k = this.gr.bank.note('b808', 40); if (k) { const v = this.gr.start(k.b, { t: now, v: 0.8, rate: k.rate * 1.5, to: d.dr, tag: 'fill', pr: 8 }); v?.src.playbackRate.setTargetAtTime(k.rate * 0.55, now + 0.05, L * 0.6); if (v) this.gr.kill(v, t, 0.02); }
    this.hit('crash', t, 0.6, { pr: 8 }); this.hit('imp', t, 0.5, { pr: 8 }); return t;
  }
  /** 起鱼：一切停下，落在主和弦上，两小节后主歌才轻轻回来 */
  resolve(big = false): number {
    const d = this.cur, now = this.gr.now; if (!d?.started) return now; const t = this.grid(1, d.spb); this.cutFrom(d, t, 0.03); this.restart(d, t + 8 * d.spb, 'v'); this.mood = { ...CALM }; this.ult = 0; const home = homeChord(d.tr.scale), D = Math.min(4.2, 6.5 * d.spb), ids = [...new Set(Object.values(d.tr.ch).filter((c) => c.i && (c.l === 'chd' || c.l === 'pad' || c.l === 'top')).map((c) => c.i!))].slice(0, 3);
    ids.forEach((id, k) => { [0, 1, 2, 4].forEach((n, j) => { const m = d.key + 12 + home.t[n]! + (k === 2 ? 12 : 0) - (n === 2 ? 12 : 0); playNote(this.gr, id as InstId, m, { t: t + j * 0.018, d: D, v: (big ? 0.26 : 0.2) * (k ? 0.7 : 1), to: d.dr, wet: 0.35, rel: 1.4, tag: 'music', pr: 5 }); }); });
    const b = Object.values(d.tr.ch).find((c) => c.l === 'bass' && c.i); if (b?.i) playNote(this.gr, b.i, d.key - (d.key > 52 ? 24 : 12), { t, d: D * 0.8, v: 0.42, to: d.dr, rel: 0.8, tag: 'music', pr: 5 });
    this.hit('crash', t, big ? 0.6 : 0.4); this.hit(d.tr.ch.kick?.s ?? 'kHouse', t, 0.6); if (big) this.hit('imp', t, 0.55); this.mark(t, 0, 1, 0); this.mark(t, 2, 1, 0); this.mark(t, 3, 1, D * 0.6); return t;
  }
  /** 断线：磁带停转。正在响的全部一起掉速，隔一会儿再从主歌起 */
  tape() {
    const d = this.cur, now = this.gr.now; if (!d?.started) return; for (const c of d.ch.values()) { for (const v of c.vs) { if (v.dead) continue; if (v.t0 > now) { this.gr.kill(v, now); continue; } try { v.src.playbackRate.setTargetAtTime(0.04, now, 0.32); } catch { /* 有曲线的让它自己走完 */ } this.gr.kill(v, now + 0.75, 0.1); } c.vs = []; }
    d.duck.gain.cancelScheduledValues(now); this.gr.ramp(d.duck.gain, 1, 0.02); this.gr.ramp(d.lp.frequency, 260, 0.3); this.restart(d, now + 2.6, 'v'); this.mood = { ...CALM }; this.ult = 0; this.thaw = now + 2.3;
  }
  /** 落在拍上的和弦刺：step 越大转位越高 */
  stab(v: number, step = 0, t = this.grid(4, 0.2)) { const c = this.chordOf(t), base = this.root(t) + 12, up = Math.min(4, step); for (let k = 0; k < 4; k++) { const i = k + up, m = base + c.t[i % 5]! + (i >= 5 ? 12 : 0); playNote(this.gr, 'saw', m > 86 ? m - 12 : m, { t, d: 0.11, v: v * 0.3, wet: 0.35, dly: 0.3, pan: (k - 1.5) * 0.3, rel: 0.14, pr: 6 }); } this.mark(t, 3, 1, 0.1); return t; }
  chordOf(t = this.gr.now): Chord { const d = this.cur ?? null; return d?.started ? d.chord(t) : homeChord(this.key.scale); }
  /** 当前和弦根音，落在 50~61 */
  root(t = this.gr.now) { const d = this.cur, c = this.chordOf(t), k = (d?.started ? d.key : this.key.tonic) + c.root; return 50 + ((((k - 50) % 12) + 12) % 12); }
  /** 当前和弦的第 n 个音：0~4 为 1 3 5 7 9，再往上翻八度，可负 */
  tone(n: number, t = this.gr.now) { const o = Math.floor(n / 5); return this.root(t) + this.chordOf(t).t[n - o * 5]! + o * 12; }
  /** at：读哪一刻的拍位（扣掉输出延迟才是耳朵听见的） */
  beat(at = this.gr.now): { bpm: number; phase: number; bar: number; pos: number } | null { const d = this.cur; if (!d?.started) return null; const b = d.pos0 + (at - d.t0) / d.spb; return { bpm: d.tr.bpm, phase: b - Math.floor(b), bar: Math.floor(b / METER), pos: b }; }
  private mark(t: number, b: 0 | 1 | 2 | 3, v: number, d: number) { const i = this.ri = (this.ri + 1) % RING; this.rt[i] = t; this.rv[i] = v; this.rd[i] = d; this.rb[i] = b; }
  /** 四频段包络：直接读排好的音，不用分析器，零延迟又便宜 */
  bands(at = this.gr.now): [number, number, number, number] { const o = this.bnd; o[0] = o[1] = o[2] = o[3] = 0; for (let i = 0; i < RING; i++) { const a = at - this.rt[i]!; if (a < 0 || a > 6 || !this.rv[i]) continue; const b = this.rb[i]!, h = this.rd[i]!, v = this.rv[i]! * Math.min(1, a / 0.008) * Math.exp(-Math.max(0, a - h) / TAUS[b]!); if (v > o[b]!) o[b] = v; } for (let i = 0; i < 4; i++) o[i] = Math.min(1, o[i]!); return o; }
  pump(until: number) {
    const now = this.gr.now; for (let i = this.old.length - 1; i >= 0; i--) { const d = this.old[i]!; if (now > d.dead) { d.dispose(); this.old.splice(i, 1); } else if (d.started) this.run(d, Math.min(until, d.dead)); }
    const d = this.cur; if (!d) return;
    if (!d.started) { // 旧歌一直唱到新歌备齐，再在它的小节线上接过去
      if (!this.gr.bank.has(needs(d.tr)) && now - d.asked < 8) return; const o = this.old.find((x) => x.started && x.dead === Infinity); let t = now + 0.08; if (o) { t = o.t0 + Math.ceil((now + 0.12 - o.t0) / o.spb / METER) * METER * o.spb; for (const x of this.old) this.retire(x, Math.min(1.2, this.fadeIn), t); }
      d.started = true; d.t0 = t; d.fade(1, Math.min(this.fadeIn, o ? 0.3 : 9), Math.max(now, t - 0.02)); this.gr.echo(d.spb * 0.75); if (o && this.fighting) this.hit('crash', t, 0.5); if (d.intro) { d.intro = false; const at = t + 4 * METER * d.spb; d.pend = { t: at, part: 'c' }; }
    }
    if (this.thaw && now > this.thaw) { this.thaw = 0; this.filter(0.5); }
    if (this.ult && now > this.ult) { this.ult = 0; this.goTo(this.want()); } this.run(d, until);
  }
  private run(d: Deck, until: number) {
    for (let guard = 0; guard < 6000; guard++) {
      const s = d.sec[d.si]!, e = s.ev[d.ei], t = d.t0 + (e ? e.t : s.beats) * d.spb; if (d.pend && t >= d.pend.t - 1e-4) { if (d.pend.t >= until) return; const p = d.pend; this.restart(d, p.t, p.part); if (d === this.cur) this.apply(0.02, p.t); continue; }
      if (t >= until) return; if (e) { d.ei++; if (t > this.gr.now - 0.05) this.note(d, e, t); } else { d.pos0 += s.beats; d.t0 = t; d.ei = 0; const N = d.sec.length; let i = d.si; do i = (i + 1) % N; while (d.sec[i]!.part !== s.part); d.si = i; }
    }
  }
  private note(d: Deck, e: MEv, t: number) {
    const c = d.ch.get(e.c)!, tt = Math.max(this.gr.now, t); if (e.f) { c.flt?.frequency.setTargetAtTime(e.f, tt, 0.016); return; } if (c.lv < 0.02) return; this.log?.push({ ...e, t });
    const mel = c.def.l === 'mel', nm = e.c, lv = Math.min(1, c.lv); if (d === this.cur) { const b = nm in BAND ? BAND[nm]! : mel ? 3 : -1; if (b >= 0) this.mark(tt, b as 0, Math.min(1, e.v * (b === 2 ? 0.7 : 0.95)) * lv, mel ? e.d * d.spb * 0.7 : 0); }
    if (c.def.s) { const b = this.gr.bank.one(c.def.s); if (!b) return; const v = this.gr.start(b, { t: tt, v: e.v, to: c.in, tag: 'music', pr: nm === 'kick' ? 5 : nm === 'snr' ? 4 : 2, dur: b.loop ? e.d * d.spb + 40 : undefined, rel: 0.2 }); if (b.loop) for (const o of c.vs) this.gr.kill(o, tt, 0.1); c.vs = c.vs.filter((x) => !x.dead && x.t1 > tt); if (v) c.vs.push(v); if (nm === 'kick' && d.tr.sc && lv > 0.05) { const g = d.duck.gain; g.setTargetAtTime(1 - d.tr.sc * Math.min(1, e.v) * (0.4 + 0.6 * lv), tt, 0.006); g.setTargetAtTime(1, tt + 0.05, Math.min(0.14, d.spb * 0.24)); } return; }
    const inst = c.def.i as InstId, dur = e.d * d.spb, poly = c.def.poly ?? (mel || c.def.l === 'bass' ? 1 : c.def.l === 'arp' || c.def.l === 'hi' || c.def.l === 'top' ? 3 : 8); c.vs = c.vs.filter((x) => !x.dead && x.t1 > tt);
    if (e.sl && e.m.length === 1 && c.vs.length) { const p = c.vs[c.vs.length - 1]!, n = this.gr.bank.note(inst, c.prev), r = n ? n.rate * Math.pow(2, (e.m[0]! - c.prev) / 12) : 1; p.src.playbackRate.setTargetAtTime(r, tt, 0.045); c.prev = e.m[0]!; return; } // 滑音：不重新起音，把上一个音推过去
    while (c.vs.length + e.m.length > Math.max(poly, e.m.length)) this.gr.kill(c.vs.shift()!, tt, 0.02);
    const join = c.def.gl && e.m.length === 1 && c.prev && tt - c.prevEnd < 0.06 && Math.abs(c.prev - e.m[0]!) < 8; for (const m of e.m) { const x = playNote(this.gr, inst, m, { t: tt, d: Math.max(0.05, dur * (c.def.len ?? 0.96)), v: e.v / Math.sqrt(e.m.length), to: c.in, from: join ? c.prev : undefined, glide: c.def.gl, tag: 'music', pr: mel || c.def.l === 'bass' ? 4 : 3, att: c.def.att, rel: c.def.rel }); if (x) c.vs.push(x); }
    c.prev = e.m[0]!; c.prevEnd = tt + dur;
  }
  dispose() { for (const d of [...this.old, ...(this.cur ? [this.cur] : [])]) d.dispose(); this.old = []; this.cur = null; }
}
