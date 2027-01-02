// 音频入口：解锁、挂起与恢复、来电中断、静音开关、停摆自愈。发声的事都在 core.ts。
import type { EnvState, RegionDef } from '../core/types';
import { REGIONS } from '../data/regions';
import type { AudioApi, MusicScene } from './api';
import { Bank } from './bank';
import { Core, FIRST, REST, type Vols } from './core';
import { needs, trackOf } from './music';
import { keyOf } from './theory';
export { SFX, SFX_IDS, sfx, type SfxId } from './ids';
export { tensionNote } from './theory';
export { Core } from './core';
export type { AudioApi } from './api';
type Ctor = typeof AudioContext;
interface Session { type?: string }
/** 一秒无声的 WAV。旧版 iOS 上要有一个媒体元素在放，网页声音才不受静音开关管 */
function silentWav() { const n = 8000, b = new Uint8Array(44 + n), v = new DataView(b.buffer), s = (o: number, t: string) => [...t].forEach((c, i) => { b[o + i] = c.charCodeAt(0); }); s(0, 'RIFF'); v.setUint32(4, 36 + n, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); s(36, 'data'); v.setUint32(40, n, true); b.fill(128, 44); return URL.createObjectURL(new Blob([b], { type: 'audio/wav' })); }
const ZERO: readonly [number, number, number, number] = [0, 0, 0, 0];
class Engine implements AudioApi {
  private ctx: AudioContext | null = null; private core: Core | null = null; private bank: Bank; private want = true; private timer: ReturnType<typeof setInterval> | null = null; private el: HTMLAudioElement | null = null;
  private region: RegionDef = REGIONS.sunny; private sc: MusicScene = 'silence'; private vol: Vols = { master: 0.9, music: 0.8, sfx: 0.9, ambient: 0.8 }; private at = 0; private atReal = 0; private stuck = 0; private cut = false; private queued = false; private off: (() => void)[] = [];
  constructor(worker: boolean) {
    this.bank = new Bank(worker); this.bank.want(FIRST); this.load();
    const kick = () => this.kick(), vis = () => { if (document.hidden) this.pause(); else this.kick(); }, on = (t: EventTarget, k: string, f: () => void) => { t.addEventListener(k, f, { capture: true, passive: true }); this.off.push(() => t.removeEventListener(k, f, { capture: true })); };
    // 解锁过之后，任何一次触碰都顺手检查一遍：来电、闹钟、切后台回来都靠它
    for (const k of ['pointerdown', 'pointerup', 'touchend', 'keydown', 'focus', 'pageshow']) on(window, k, kick); on(document, 'visibilitychange', vis); on(window, 'pagehide', () => this.pause());
  }
  private load() { const t = trackOf(this.sc === 'silence' ? 'title' : this.sc, this.region.id, keyOf(this.region.mode)); if (t) this.bank.want(needs(t.t)); if (!this.queued) { this.queued = true; this.bank.want(REST); } }
  unlock() {
    this.want = true; if (!this.ctx) this.build(); this.session(); this.kick();
  }
  private session() { // 游戏自有音乐，希望静音拨片拨着也出声；玩家要静音，设置里有
    const s = (navigator as { audioSession?: Session }).audioSession; if (s) { try { if (s.type !== 'playback') s.type = 'playback'; } catch { /* 只读 */ } return; } if (this.el || !/iP(hone|ad|od)|Macintosh.*Mobile/.test(navigator.userAgent + (navigator.maxTouchPoints > 1 ? ' Mobile' : ''))) return;
    try { const a = this.el = document.createElement('audio'); a.setAttribute('playsinline', ''); a.setAttribute('x-webkit-airplay', 'deny'); a.loop = true; a.preload = 'auto'; a.src = silentWav(); void a.play().catch(() => { this.el = null; }); } catch { this.el = null; }
  }
  private build() {
    const C = window.AudioContext ?? (window as { webkitAudioContext?: Ctor }).webkitAudioContext; if (!C) return; let c: AudioContext; try { c = new C({ latencyHint: 'interactive' }); } catch { try { c = new C(); } catch { return; } }
    this.ctx = c; c.onstatechange = () => { const s = c.state as string; if (s === 'interrupted') this.cut = true; if (s === 'running') { this.cut = false; this.stuck = 0; this.at = c.currentTime; this.atReal = performance.now(); } else if (this.want && !document.hidden && s !== 'closed') void c.resume().catch(() => undefined); };
    const core = this.core = new Core(c, this.bank, this.region); core.volumes(this.vol, 0); core.amb.region(this.region); core.scene(this.sc, 1.2); this.at = 0; this.atReal = performance.now(); if (!this.timer) this.timer = setInterval(() => this.beatIt(), 80);
  }
  private kick() { const c = this.ctx; if (!c || !this.want || document.hidden) return; if ((c.state as string) === 'closed' || this.stuck >= 2) { this.rebuild(); return; } if (c.state !== 'running') void c.resume().catch(() => undefined); if (this.el?.paused) void this.el.play().catch(() => undefined); }
  /** 采样不属于 context，重建只要几毫秒 */
  private rebuild() { const o = this.ctx; this.core?.dispose(); this.core = null; this.ctx = null; this.stuck = 0; this.cut = false; if (o) { o.onstatechange = null; void o.close().catch(() => undefined); } this.build(); void (this.ctx as AudioContext | null)?.resume().catch(() => undefined); }
  private pause() { const c = this.ctx; if (c && c.state === 'running') void c.suspend().catch(() => undefined); this.el?.pause(); }
  private beatIt() {
    const c = this.ctx; if (!c || !this.core) return; if (c.state !== 'running') { this.atReal = performance.now(); return; } this.core.pump();
    // 有的系统中断后 state 说在跑、钟却不走：先悬停再起，还不行就等下一次触碰重建
    const r = performance.now(); if (c.currentTime !== this.at) { this.at = c.currentTime; this.atReal = r; this.stuck = 0; } else if (r - this.atReal > 1500 && !document.hidden) { this.atReal = r; this.stuck++; if (this.stuck === 1) void c.suspend().then(() => c.resume()).catch(() => undefined); }
  }
  get ready() { return !!this.core && this.ctx?.state === 'running' && this.bank.has(FIRST); }
  get latency() { const c = this.ctx; if (!c) return 0; const o = (c as { outputLatency?: number }).outputLatency; return (c.baseLatency || 0.006) + (o && Number.isFinite(o) ? o : 0.012) + 0.004; }
  setVolumes(v: Vols) { this.vol = { ...v }; this.core?.volumes(this.vol); }
  setRegion(r: RegionDef) { if (r.id === this.region.id) return; this.region = r; this.core?.setRegion(r); this.load(); }
  scene(s: MusicScene, fade?: number) { this.sc = s; this.core?.scene(s, fade); if (!this.core) this.load(); }
  ambient(env: EnvState, o: { speed: number; under: number; shore: number; wave: number }) { if (this.live()) this.core!.ambient(env, o); }
  line(on: boolean, o?: { note: number; tension: number; vib: number; pan: number; reel: number }) { if (this.live()) this.core!.setLine(on, o); }
  note(n: 0 | 1 | 2 | 3 | 4, v?: number) { if (this.live()) this.core!.note(n, v); }
  motif(...a: Parameters<AudioApi['motif']>) { if (this.live()) this.core!.motif(...a); }
  play(id: string, o?: { v?: number; pan?: number; rate?: number; delay?: number }) { if (this.live() && !this.core!.play(id, o) && import.meta.env?.DEV && this.core!.sfx.missing.length < 40) console.debug('unknown sfx: ' + id); }
  fight(...a: Parameters<AudioApi['fight']>) { if (this.live()) this.core!.fight(...a); }
  beat() { const c = this.core; return c ? c.music.beat(c.g.now - this.latency) : null; }
  private pulse: [number, number, number, number] = [0, 0, 0, 0]; private still = 0;
  bands(): readonly [number, number, number, number] {
    const c = this.core, on = this.live() && c!.music.cur?.started && this.vol.music * this.vol.master > 0.01, o = this.pulse, bpm = c?.music.cur?.tr.bpm ?? this.region.mode.bpm, x = (performance.now() / 6e4 * bpm) % 4, p = x % 1, s = 60 / bpm; let b: readonly number[] = ZERO; if (on) b = c!.music.bands(c!.g.now - this.latency);
    this.still += ((on ? 0 : 1) - this.still) * 0.04; const k = this.still; // 进出静音时慢慢换过去，画面不跳
    o[0] = Math.max(b[0]!, k * 0.4 * Math.exp(-p * s / 0.16)); o[1] = Math.max(b[1]!, k * (Math.floor(x) & 1 ? 0.3 * Math.exp(-p * s / 0.16) : 0)); o[2] = Math.max(b[2]!, k * 0.16 * Math.exp(-((p * 2) % 1) * s * 0.5 / 0.07)); o[3] = Math.max(b[3]!, k * (0.2 + 0.12 * Math.sin(x * Math.PI / 2))); return o;
  }
  calm(on: boolean) { if (this.live()) this.core!.music.cast(on); }
  private live() { return !!this.core && this.ctx!.state === 'running'; }
  suspend() { this.want = false; this.pause(); }
  resume() { this.want = true; this.kick(); }
  dispose() { for (const f of this.off) f(); if (this.timer) clearInterval(this.timer); this.core?.dispose(); void this.ctx?.close().catch(() => undefined); this.bank.dispose(); }
}
const none: AudioApi = { unlock() {}, ready: false, latency: 0, setVolumes() {}, setRegion() {}, scene() {}, ambient() {}, line() {}, note() {}, motif() {}, play() {}, fight() {}, suspend() {}, resume() {}, beat: () => null, bands: () => ZERO, calm() {} };
/** worker=false 时在主线程切片合成，仅供自检 */
export function createAudio(o: { worker?: boolean } = {}): AudioApi { if (typeof window === 'undefined' || typeof AudioBuffer === 'undefined') return none; try { return new Engine(o.worker !== false); } catch { return none; } }
