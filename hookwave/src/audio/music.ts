// 分层自适应音乐：曲谱按拍预排进时间线，层音量跟着斗志、连段、破势走，曲目切换交叠淡化。
import type { MusicScene } from './api';
import type { Graph, Voice } from './graph';
import type { InstId } from './dsp/specs';
import { hash2 } from '../core/rng';
import type { RegionDef, RegionId } from '../core/types';
import { keyOf, type Key } from './theory';
import { compile, type CSec, type Chan, type Layer, type MEv, type Track } from './score/build';
import { SAIL } from './score/sail'; import { FIGHT } from './score/fight'; import { BIG, GIANT, KUN, LORD, PENG } from './score/great'; import { ENDING, EXPEDITION, HARBOR, HOME, TITLE } from './score/home';
import { playNote } from './perform';
export interface FightMood { stage: 1 | 2 | 3; broken: boolean; combo: number; hp: number; hush: boolean; chain: number; red: boolean }
export const CALM: FightMood = { stage: 1, broken: false, combo: 0, hp: 1, hush: false, chain: 0, red: false };
/** 场景 → 曲目与首调。标题、归岛、结局、鲲固定在 D 宫，鹏在 G：同一个 D，换了身份 */
export function trackOf(s: MusicScene, r: RegionId, k: Key): { t: Track; do: number } | null {
  switch (s) {
    case 'title': return { t: TITLE, do: 62 }; case 'home': return { t: HOME, do: 62 }; case 'ending': return { t: ENDING, do: 62 }; case 'atlas': return { t: KUN, do: 62 }; case 'crescendo': return { t: PENG, do: 55 };
    case 'sail': return { t: SAIL[r]!, do: k.do }; case 'fight': return { t: FIGHT[r]!, do: k.do }; case 'harbor': return { t: HARBOR, do: k.do }; case 'expedition': return { t: EXPEDITION, do: k.do }; case 'big': return { t: BIG, do: k.do };
    case 'lord': return { t: LORD[r] ?? BIG, do: k.do }; case 'giant': return { t: GIANT[r] ?? (r === 'hush' ? KUN : r === 'skysea' ? PENG : BIG), do: k.do }; default: return null;
  }
}
export const ALL_TRACKS: Track[] = [TITLE, HOME, HARBOR, EXPEDITION, ENDING, ...Object.values(SAIL), ...Object.values(FIGHT), BIG, ...Object.values(LORD), ...Object.values(GIANT), KUN, PENG] as Track[];
/** 曲目要用的采样 */
export const needs = (t: Track) => [...new Set(Object.values(t.ch).map((c) => (c.i ? 'inst:' + c.i : c.s!)))];
/** 各曲整体增益：离线测响度后校齐（航行 -23、搏鱼 -19、大场面 -17 LUFS 左右） */
import { TRIM } from './score/trim';
/** 各场景里每一层的音量 */
export function layerLevel(l: Layer, m: FightMood, fight: boolean, o: { speed: number; night: number }): number {
  if (l === 'brk') return m.broken ? 1 : 0; if (l === 'go') return Math.min(1, Math.max(0, (o.speed - 0.25) * 2.2));
  if (!fight) return l === 'base' ? 1 - 0.3 * o.night : 1;
  const heat = m.combo >= 9 ? 2 : m.combo >= 4 ? 1 : 0, dr = m.broken ? 0 : m.hush ? 0.28 : 1;
  switch (l) {
    case 'base': return m.broken ? 0.45 : 1; case 'bass': return m.broken ? 0.55 : m.hush ? 0.7 : 1; case 'mel': return m.broken ? 1.1 : m.hush ? 0.35 : m.stage === 1 ? 0.88 : 1; case 'pad': return m.broken ? 1.5 : 1;
    case 'dr1': return dr; case 'dr2': return m.stage + heat >= 2 || m.red ? dr : 0; case 'dr3': return m.stage + heat >= 3 || m.chain >= 3 ? dr : 0;
    case 'hi': return m.stage + (heat ? 1 : 0) >= 2 ? (m.hush ? 0.3 : 1) : 0; case 'top': return m.stage >= 3 || (m.stage >= 2 && heat >= 2) ? (m.hush ? 0.4 : 1) : 0; default: return 1;
  }
}
interface Ch { def: Chan; in: GainNode; vs: Voice[]; prev: number; prevEnd: number }
class Deck {
  sec: CSec[]; si = 0; ei = 0; t0 = 0; spb: number; started = false; asked = 0; g: GainNode; w: GainNode; ch = new Map<string, Ch>(); lay = new Map<Layer, { a: GainNode; b: GainNode; v: number }>(); dead = Infinity; pauseTo = 0; cut: number | null = null; nodes: AudioNode[] = [];
  constructor(readonly tr: Track, doMidi: number, private gr: Graph) {
    this.sec = compile(tr, doMidi); this.spb = 60 / tr.bpm; const c = gr.ctx; this.g = c.createGain(); this.w = c.createGain(); this.g.gain.value = 0; this.w.gain.value = 0; this.g.connect(gr.bus.music.in); this.w.connect(gr.bus.music.wet); this.nodes.push(this.g, this.w); const trim = TRIM[tr.id] ?? 1;
    for (const [n, d] of Object.entries(tr.ch)) {
      let L = this.lay.get(d.layer); if (!L) { L = { a: c.createGain(), b: c.createGain(), v: 1 }; L.a.connect(this.g); L.b.connect(this.w); this.lay.set(d.layer, L); this.nodes.push(L.a, L.b); }
      const i = c.createGain(), p = c.createStereoPanner(), s = c.createGain(); i.gain.value = d.g * trim; p.pan.value = d.pan ?? 0; s.gain.value = d.wet ?? 0.2; i.connect(p); p.connect(L.a); p.connect(s); s.connect(L.b); this.nodes.push(i, p, s); this.ch.set(n, { def: d, in: i, vs: [], prev: 0, prevEnd: -9 });
    }
  }
  fade(v: number, sec: number, t: number) { for (const g of [this.g, this.w]) g.gain.setTargetAtTime(v, t, Math.max(0.01, sec / 3)); }
  dispose() { for (const n of this.nodes) n.disconnect(); }
}
export class Music {
  cur: Deck | null = null; old: Deck[] = []; key: Key; region: RegionId; scene: MusicScene = 'silence'; mood: FightMood = { ...CALM }; speed = 0; night = 0; private place = new Map<string, number>(); private fadeIn = 1; /** 供离线检查：排过的音 */ log: MEv[] | null = null;
  constructor(private gr: Graph, r: RegionDef) { this.key = keyOf(r.mode); this.region = r.id; }
  get fighting() { return ['fight', 'big', 'lord', 'giant', 'atlas', 'expedition'].includes(this.scene); }
  setRegion(r: RegionDef) { if (this.region === r.id) return; this.key = keyOf(r.mode); this.region = r.id; if (this.scene !== 'silence') { const s = this.scene; this.scene = 'silence'; this.play(s, 3); } }
  /** 切场景；同一首不重来 */
  play(s: MusicScene, fade = s === 'fight' || s === 'big' ? 0.7 : 2) {
    const n = trackOf(s, this.region, this.key), now = this.gr.now; if (this.cur && n && this.cur.tr === n.t && this.scene === s) return; this.scene = s; if (!this.fighting) this.mood = { ...CALM };
    if (this.cur) { const d = this.cur; if (d.started) { this.place.set(d.tr.id, (d.si + 1) % d.sec.length); d.fade(0, fade, now); d.dead = now + fade * 1.8; } else d.dead = now; this.old.push(d); this.cur = null; }
    if (!n) return; this.gr.bank.want(needs(n.t), true); const d = new Deck(n.t, n.do, this.gr); d.asked = now; this.cur = d; this.fadeIn = fade;
    if (['sail', 'home', 'harbor'].includes(s)) d.si = this.place.get(n.t.id) ?? 0; if (d.sec[0]!.st) d.si = Math.max(0, d.sec.findIndex((x) => x.st === this.mood.stage)); this.apply(0.01);
  }
  /** 斗志、连段等变化后调用 */
  set(m: Partial<FightMood>) { const a = { ...this.mood, ...m }, st = a.stage !== this.mood.stage; this.mood = a; this.apply(a.broken ? 0.05 : 0.18); if (st && this.cur?.started && this.cur.sec[0]!.st) { const d = this.cur, two = d.tr.meter * 2; d.cut = Math.max(two, Math.ceil(((this.gr.now + 0.35 - d.t0) / d.spb) / two) * two); } }
  apply(tc = 0.3) { const d = this.cur; if (!d) return; for (const [l, n] of d.lay) { const v = layerLevel(l, this.mood, this.fighting, this); if (Math.abs(v - n.v) < 0.01) continue; n.v = v; const t = v > 0.01 && tc > 0.1 && this.fighting ? this.grid(1, 2) : this.gr.now; n.a.gain.setTargetAtTime(v, t, tc); n.b.gain.setTargetAtTime(v, t, tc); } }
  /** 下一个网格时刻。div 为每拍几格；离得超过 max 秒则返回现在 */
  grid(div = 2, max = 0.12) { const d = this.cur, now = this.gr.now; if (!d || !d.started) return now; const s = d.spb / div, t = d.t0 + Math.ceil((now + 0.004 - d.t0) / s) * s; return t - now > max ? now : t; }
  beat(): { bpm: number; phase: number; bar: number } | null { const d = this.cur; if (!d?.started) return null; const b = (this.gr.now - d.t0) / d.spb; return { bpm: d.tr.bpm, phase: b - Math.floor(b), bar: Math.floor(b / d.tr.meter) }; }
  pump(until: number) {
    const now = this.gr.now; for (let i = this.old.length - 1; i >= 0; i--) { const d = this.old[i]!; if (now > d.dead) { d.dispose(); this.old.splice(i, 1); } else if (d.started) this.run(d, Math.min(until, d.dead)); }
    const d = this.cur; if (!d) return; if (!d.started) { if (!this.gr.bank.has(needs(d.tr)) && now - d.asked < 9) return; d.started = true; d.t0 = now + 0.08; d.fade(1, this.fadeIn, now); } this.run(d, until);
  }
  private run(d: Deck, until: number) {
    for (let guard = 0; guard < 4000; guard++) {
      const s = d.sec[d.si]!, end = d.cut !== null ? Math.min(d.cut, s.beats) : s.beats, e = s.ev[d.ei];
      if (e && e.t < end - 1e-6) { const t = d.t0 + e.t * d.spb; if (t >= until) return; d.ei++; if (t > this.gr.now - 0.05) this.note(d, e, t); }
      else { const te = d.t0 + end * d.spb; if (te >= until) return; d.t0 = te; d.ei = 0; d.cut = null; this.next(d); }
    }
  }
  private next(d: Deck) {
    const N = d.sec.length, st = this.mood.stage; let i = d.si + 1;
    if (d.sec[0]!.st) { const same = (k: number) => d.sec[k]?.st === st; if (i >= N || !same(i)) { i = d.sec.findIndex((x) => x.st === st); if (i < 0) i = 0; } } else if (i >= N) { i = 0; d.t0 += d.tr.rest ?? 0; }
    d.si = i;
  }
  private note(d: Deck, e: MEv, t: number) {
    const c = d.ch.get(e.c)!, L = d.lay.get(c.def.layer)!; if (L.v < 0.02) return; const bi = Math.round(e.t * 16) + d.si * 977, h = hash2(bi, e.c.length * 31 + e.c.charCodeAt(0)), h2 = hash2(bi, 7 + e.c.charCodeAt(0)), sus = !!c.def.i && !['qo', 'qs', 'qh', 'pipa', 'yang', 'ruan', 'bamboo', 'chime', 'bell'].includes(c.def.i), drum = !c.def.i;
    const tt = Math.max(this.gr.now, t + (h - 0.5) * (drum ? 0.004 : 0.012)), v = e.v * (0.93 + h2 * 0.13); this.log?.push({ ...e, t });
    if (drum) { const b = this.gr.bank.one(c.def.s!); if (b) this.gr.start(b, { t: tt, v, rate: 1 + (h - 0.5) * 0.03, to: c.in, tag: 'music', pr: e.v > 1 ? 4 : 2, dur: ['luo', 'crash', 'swell', 'taiko', 'heart'].includes(c.def.s!) ? undefined : 0.5, rel: 0.2 }); return; }
    const dur = e.d * d.spb, poly = Math.max(1, c.def.poly ?? 3), mel = c.def.layer === 'mel'; c.vs = c.vs.filter((x) => !x.dead && x.t1 > tt); while (c.vs.length + e.m.length > Math.max(poly, e.m.length)) { const k = c.vs.shift()!; this.gr.kill(k, tt, sus ? 0.07 : 0.05); }
    let orn = e.orn; if (mel && (c.def.i === 'qs' || c.def.i === 'qo') && !orn) { if (dur > 0.85) orn = h < 0.6 ? '~' : 'w'; else if (dur > 0.45 && c.prev && e.m[0]! - c.prev > 3 && h < 0.5) orn = '^'; else if (dur > 0.45 && c.prev && c.prev - e.m[0]! > 3 && h < 0.4) orn = 'v'; }
    for (const m of e.m) {
      const joined = sus && e.m.length === 1 && c.prev && tt - c.prevEnd < 0.12, gl = joined && mel ? Math.max(-2.5, Math.min(2.5, (c.prev - m) * 0.4)) : 0;
      const x = playNote(this.gr, c.def.i as InstId, m, { t: tt, d: Math.max(0.08, dur * (c.def.len ?? 1) * (sus && mel ? 0.96 : 1)), v: v / Math.sqrt(e.m.length), to: c.in, orn, from: gl, next: e.next, tag: 'music', pr: mel ? 4 : c.def.layer === 'bass' ? 4 : 3, att: c.def.att, rel: c.def.rel }); if (x) c.vs.push(x);
    }
    c.prev = e.m[0]!; c.prevEnd = tt + dur;
  }
  dispose() { for (const d of [...this.old, ...(this.cur ? [this.cur] : [])]) d.dispose(); this.old = []; this.cur = null; }
}
