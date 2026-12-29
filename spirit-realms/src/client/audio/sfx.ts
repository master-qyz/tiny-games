/** 音效播放：配方经 OfflineAudioContext 渲染成缓冲(不占主线程)并做响度归一；播放时处理距离/声像/并发/节流。 */
import { Rng, clamp, hashStr } from '../../shared/math';
import { SR, measure } from './dsp';
import { Syn, gather, rehearse } from './synth';
import { resolve } from './recipes';
import type { Graph } from './graph';

const LOUD = 0.17;
export interface Shot { b: AudioBuffer; g: number; r: number; use: number; loud: number; peak: number }
/** 搭合成图要占主线程（慢机器上一个音几十毫秒）：一次只搭一个，之间让出主线程，开打时十来个新音效一齐来也不卡画面。现场要用的排在预备的前面 */
const jobs: { go: () => void; hot: boolean }[] = []; let turning = false;
const turn = () => { const j = jobs.shift(); if (!j) { turning = false; return; } j.go(); setTimeout(turn, 4); };
const myTurn = (hot: boolean) => new Promise<void>(go => { const i = hot ? jobs.findIndex(x => !x.hot) : -1; if (i < 0) jobs.push({ go, hot }); else jobs.splice(i, 0, { go, hot }); if (!turning) { turning = true; setTimeout(turn, 0); } });
export async function renderShot(key: string, variant = 0, hot = true): Promise<Shot | null> {
  const r = resolve(key); if (!r) return null; let c!: OfflineAudioContext;
  const build = () => { c = new OfflineAudioContext(1, Math.ceil(r.d * SR), SR); const pre = c.createGain(), hp = c.createBiquadFilter(), R = new Rng(hashStr(key) + variant * 7717); pre.gain.value = 0.5; hp.type = 'highpass'; hp.frequency.value = 28; pre.connect(hp).connect(c.destination); r.f(new Syn(c, pre, () => R.next())); };
  await myTurn(hot); const need = rehearse(build); if (need.length) { await gather(need); await myTurn(hot); build(); }
  const b = await c.startRendering(), d = b.getChannelData(0), n = d.length, f = Math.floor(Math.min(0.12, r.d * 0.2) * SR); for (let i = 0; i < f; i++) d[n - 1 - i] *= i / f;
  const m = measure(d); if (m.bad || m.peak < 1e-5) { console.warn('[audio] 音效渲染异常', key, m); if (m.bad) return null; }
  const g = Math.min(LOUD * r.v / Math.max(1e-5, m.loud), 0.9 * Math.min(1.05, 0.6 + r.v * 0.4) / Math.max(1e-5, m.peak)); return { b, g, r: r.r, use: 0, loud: m.loud * g, peak: m.peak * g };
}
export interface PlayOpt { x?: number; y?: number; z?: number; vol?: number; rate?: number; bus?: 'sfx' | 'ui' | 'amb'; pan?: number; dist?: number; prio?: number; gap?: number; max?: number; delay?: number; late?: number; /** 可被 stopTag 提前结束（光束/区域） */ tag?: number }
interface Voice { key: string; grp: string; end: number; vol: number; prio: number; s: AudioBufferSourceNode; g: GainNode; tag?: number }
/** 组 → [最小间隔秒, 同时上限] */
const LIMIT: Record<string, [number, number]> = { hit: [0.06, 3], crit: [0.08, 2], elhit: [0.07, 4], healtick: [0.12, 2], 'op:proj': [0.05, 4], 'op:projhit': [0.06, 4], 'op:melee': [0.07, 3], 'op:nova': [0.07, 4], 'op:beam': [0.1, 3], 'op:zone': [0.1, 3], reaction: [0.09, 3], step: [0.09, 4], shape: [0.07, 3], cry: [0.12, 4], swing: [0.08, 3], charge: [0.15, 2], warn: [0.25, 2], work: [0.6, 2], water: [0.12, 2], ui_hover: [0.045, 2], coins: [0.2, 2], thunder: [0.4, 2], revealmark: [0.15, 2], node: [0.05, 3], victory: [6, 1], defeat: [6, 1], level: [0.5, 2] };
const FAR: Record<string, number> = { roar: 3, thunder: 3, ult: 2.2, ultopen: 2, ultland: 2.4, victory: 3, realm_collapse: 9, realm_shrink: 9, blast: 1.7, rockfall: 1.5, reaction: 1.3, raider_alert: 1.6, amb: 2 };
const MAXV = 34, MAX_MB = 26;
export class Sfx {
  me = { x: 0, y: 0, z: 0 }; right = { x: 1, z: 0 };
  private cache = new Map<string, Shot | null>(); private pend = new Map<string, Promise<Shot | null>>(); private bytes = 0; private last = new Map<string, number>(); private vs: Voice[] = []; private q: string[] = []; private warming = false; private lastVar = new Map<string, number>(); private miss = new Set<string>();
  constructor(readonly g: Graph) {}
  get active() { return this.vs.length; } get cached() { return { n: this.cache.size, mb: this.bytes / 1048576 }; }
  shot(key: string, v: number, hot = true): Shot | null | Promise<Shot | null> {
    const id = key + '#' + v, h = this.cache.get(id); if (h !== undefined) { this.cache.delete(id); this.cache.set(id, h); return h; }
    let p = this.pend.get(id); if (!p) { p = renderShot(key, v, hot).catch(e => { console.warn('[audio]', key, e); return null; }).then(s => { this.pend.delete(id); this.cache.set(id, s); if (s) { this.bytes += s.b.length * 4; for (const [k, o] of this.cache) { if (this.bytes < MAX_MB * 1048576) break; if (o && o !== s) { this.cache.delete(k); this.bytes -= o.b.length * 4; } } } return s; }); this.pend.set(id, p); }
    return p;
  }
  /** 空闲时逐个预渲染 */
  warm(keys: string[]) { this.q.push(...keys); if (this.warming) return; this.warming = true; const step = async () => { const k = this.q.shift(); if (!k) { this.warming = false; return; } const n = resolve(k)?.n ?? 0; for (let i = 0; i < n; i++) await this.shot(k, i, false); setTimeout(step, 25); }; void step(); }
  play(key: string, o: PlayOpt = {}) {
    const rc = resolve(key); if (!rc) { if (!this.miss.has(key)) { this.miss.add(key); console.debug('[audio] 未定义音效', key); } return; }
    const c = this.g.c as AudioContext, now = c.currentTime, seg = key.split(':'), grp = seg[0] === 'op' ? seg[0] + ':' + seg[1] : seg[0], [gap, max] = LIMIT[grp] ?? [0.05, 3];
    let vol = o.vol ?? 1, pan = o.pan ?? 0, d = o.dist ?? 0;
    if (o.x !== undefined && o.z !== undefined) { const dx = o.x - this.me.x, dy = (o.y ?? this.me.y) - this.me.y, dz = o.z - this.me.z; d = Math.hypot(dx, dy, dz); pan = d > 0.5 ? clamp((dx * this.right.x + dz * this.right.z) / Math.max(3.5, d), -1, 1) * 0.8 : 0; }
    d /= FAR[grp.split('_')[0]] ?? FAR[grp] ?? 1; if (d > 62) return; if (d > 3) vol *= 1 / (1 + ((d - 3) / 11) ** 1.5) * clamp((62 - d) / 14, 0, 1); if (vol < 0.012) return;
    const lk = grp === 'op:melee' || grp === 'step' ? grp + (o.prio ?? 0) : key; if (now - (this.last.get(lk) ?? -9) < (o.gap ?? gap)) return;
    this.vs = this.vs.filter(v => v.end > now); let same = 0; for (const v of this.vs) if (v.grp === grp) same++;
    if (same >= (o.max ?? max)) { let w: Voice | null = null; for (const v of this.vs) if (v.grp === grp && (!w || v.vol < w.vol)) w = v; if (!w || w.vol > vol * 1.2) return; this.cut(w, now); }
    if (this.vs.length >= MAXV) { let w = this.vs[0]; for (const v of this.vs) if (v.prio + v.vol < w.prio + w.vol) w = v; if (w.prio + w.vol > (o.prio ?? 0) + vol) return; this.cut(w, now); }
    this.last.set(lk, now); if (this.last.size > 400) for (const [k, t] of this.last) if (now - t > 2) this.last.delete(k);
    const n = rc.n ?? 1; let vi = n > 1 ? Math.floor(Math.random() * n) : 0; if (n > 1 && vi === this.lastVar.get(key)) vi = (vi + 1) % n; this.lastVar.set(key, vi);
    const s = this.shot(key, vi); if (s instanceof Promise) void s.then(x => { const gone = c.currentTime - now, wait = o.delay ?? 0; if (x && gone < wait + (o.late ?? 0.4)) this.start(x, key, grp, vol, pan, d, wait ? { ...o, delay: Math.max(0, wait - gone) } : o); }); else if (s) this.start(s, key, grp, vol, pan, d, o);
  }
  private cut(v: Voice, t: number) { v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, 0.015); try { v.s.stop(t + 0.08); } catch { /* 已结束 */ } this.vs.splice(this.vs.indexOf(v), 1); }
  private start(s: Shot, key: string, grp: string, vol: number, pan: number, d: number, o: PlayOpt) {
    const c = this.g.c, t = c.currentTime + (o.delay ?? 0), n = c.createBufferSource(), g = c.createGain(), bus = this.g[o.bus ?? 'sfx'], rate = (o.rate ?? 1) * (o.bus === 'ui' ? 1 : 0.965 + Math.random() * 0.07); n.buffer = s.b; n.playbackRate.value = rate; g.gain.value = s.g * vol; let h: AudioNode = n;
    if (d > 16) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900 + 11000 * Math.exp(-(d - 16) / 15); f.Q.value = 0.3; h.connect(f); h = f; }
    h.connect(g); if (Math.abs(pan) > 0.02) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(bus); } else g.connect(bus);
    const wet = s.r * (1 + Math.min(1.2, d / 25)); if (wet > 0.02) { const w = c.createGain(); w.gain.value = wet; g.connect(w).connect(this.g.sfxRev); }
    n.start(t); this.vs.push({ key, grp, end: t + s.b.duration / rate, vol, prio: o.prio ?? 0, s: n, g, tag: o.tag }); n.onended = () => g.disconnect();
  }
  stopTag(id: number) { const t = this.g.c.currentTime; for (const v of this.vs) if (v.tag === id && v.end - t > 0.25) { v.g.gain.setTargetAtTime(0, t, 0.09); v.end = t + 0.5; } }
  stopAll() { const t = this.g.c.currentTime; for (const v of [...this.vs]) this.cut(v, t); }
}
