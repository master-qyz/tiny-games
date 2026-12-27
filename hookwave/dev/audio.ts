// 声音台：手动试听一切声音；同时给 tools/audiocheck.mjs 提供离线渲染与测量。
import { Core, SFX, SFX_IDS, createAudio, type AudioApi } from '../src/audio';
import { Bank } from '../src/audio/bank';
import { FIRST, REST } from '../src/audio/core';
import { ALL_TRACKS, needs, type FightMood } from '../src/audio/music';
import type { MusicScene } from '../src/audio/api';
import type { AmbOpt } from '../src/audio/ambient';
import { ONE, INST } from '../src/audio/dsp/specs';
import { REGIONS, REGION_LIST } from '../src/data/regions';
import { SPECIES, sp as spOf } from '../src/data/species';
import { FX_ELEM, FX_FORM } from '../src/data/ids';
import { Rng } from '../src/core/rng';
import type { EnvState, RegionId } from '../src/core/types';
import { bot, createFight, makeFish, noteOf, plainEnv, plainSetup } from '../src/sim/fight';
import { analyse, loudness, picture, type Stats } from './audio.measure';
const SR = 44100, G = globalThis as unknown as { __ready?: boolean; __fail?: string; __audio?: unknown };
let bank: Bank | null = null;
async function all() { if (bank) return bank; const b = bank = new Bank(true); await b.ready([...FIRST, ...REST, ...Object.keys(ONE), ...Object.keys(INST).map((k) => 'inst:' + k), 'ir@' + SR]); return b; }
const envOf = (r: RegionId, o: Partial<EnvState> = {}): EnvState => ({ ...plainEnv(r), wind: REGIONS[r].sea.wind, ...o });
interface Out { stats: Stats; img?: string; voices: number; extra?: Record<string, unknown> }
/** 分步离线渲染：每 step 秒停一次，像真游戏那样逐帧喂数据 */
async function run(sec: number, region: RegionId, init: (c: Core) => void, step: (c: Core, t: number) => void, dt = 1 / 30, title = '', img = true): Promise<Out & { buf: AudioBuffer }> {
  const b = await all(), ctx = new OfflineAudioContext(2, Math.ceil(sec * SR), SR), c = new Core(ctx, b, REGIONS[region]); c.volumes({ master: 1, music: 1, sfx: 1, ambient: 1 }, 0); await b.ready(['ir@' + SR]); await Promise.resolve(); init(c); c.pump(); step(c, 0);
  let n = 1; const next = (): void => { const t = n++ * dt; if (t >= sec - 0.01) return; void ctx.suspend(t).then(() => { step(c, t); c.pump(); next(); void ctx.resume(); }); }; next(); const buf = await ctx.startRendering(); const stats = analyse(buf); return { stats, img: img ? picture(buf, title) : undefined, voices: c.g.peakVoices, buf };
}
/** 曲目 id → 用哪个场景叫它出来。九海的歌缺省听副歌（搏鱼），mode 为 calm 时听主歌 */
const SCENE_OF = (id: string): [MusicScene, RegionId] => { const [a, r] = id.split('.'); if (a === 'lord') return ['lord', r as RegionId]; if (a === 'titan') return [r === 'hush' ? 'atlas' : r === 'skysea' ? 'crescendo' : 'giant', r as RegionId]; if (REGIONS[a as RegionId]) return ['fight', a as RegionId]; return [(a === 'freestyle' ? 'expedition' : a) as MusicScene, 'sunny']; };
const isFight = (id: string) => /^(lord|titan|freestyle)/.test(id) || !!REGIONS[id as RegionId];
const api = {
  tracks: () => ALL_TRACKS.map((t) => t.id), sfx: () => SFX_IDS as string[], regions: () => REGION_LIST.map((r) => r.id),
  /** plot：搏鱼曲 30 秒里走完三段斗志与一次破势；full：整首，斗志第三段 */
  async track(id: string, mode: 'plot' | 'full' | 'calm' = 'plot', sec = 30, img = true) {
    const [s0, r] = SCENE_OF(id), s = mode === 'calm' && s0 === 'fight' ? 'sail' : s0, t = ALL_TRACKS.find((x) => x.id === id)!, f = isFight(id); let last = ''; const mood = (t: number): Partial<FightMood> => (mode === 'full' ? { stage: 3, combo: 6 } : mode === 'calm' ? { stage: 1 } : t < sec * 0.32 ? { stage: 1 } : t < sec * 0.6 ? { stage: 2, combo: 4 } : t < sec * 0.87 ? { stage: 3, combo: 9 } : { stage: 3, combo: 9, broken: true });
    const o = await run(sec, r, (c) => { c.music.speed = 0.8; c.scene(s, 0.05); c.music.apply(0.01); if (f && mode === 'full') c.music.set({ stage: 3, combo: 6 }); }, (c, t) => { if (!f) return; const m = mood(t), k = JSON.stringify(m); if (k !== last) { last = k; c.music.set(m); } }, 0.1, `${t.name}（${id}）`, img); return { stats: o.stats, img: o.img, voices: o.voices };
  },
  /** 每个音效单独量：4 秒一格 */
  async sfxs(ids: string[], gap = 4.5) {
    const o = await run(ids.length * gap, 'sunny', () => undefined, (c, t) => { const i = Math.round(t / gap); if (Math.abs(t - i * gap) < 0.02 && ids[i]) c.play(ids[i]!); }, gap / 90, '', false), out: Record<string, { peak: number; loud: number; centroid: number; dur: number }> = {};
    ids.forEach((id, i) => { const a = Math.floor(i * gap * SR), n = Math.floor((gap - 0.03) * SR), L = o.buf.getChannelData(0).subarray(a, a + n), R = o.buf.getChannelData(1).subarray(a, a + n), s = analyse({ L, R, sr: SR }); let last = 0; for (let j = 0; j < n; j += 64) if (Math.abs(L[j]!) + Math.abs(R[j]!) > 0.004) last = j; out[id] = { peak: s.peak, loud: s.maxShort, centroid: s.centroid, dur: last / SR }; }); return { out, voices: o.voices };
  },
  /** 鱼线：张力从松到崩，再放线、收线 */
  async line() { const o = await run(24, 'sunny', () => undefined, (c, t) => { const T = t < 13 ? t / 10 : t < 16 ? 0.6 : 0.6 + 0.1 * Math.sin(t * 2); c.setLine(t < 23, { note: noteOf(T), tension: T, vib: t > 13 && t < 16 ? 0.8 : 0.1 + 0.2 * T * T, pan: 0, reel: t > 20 ? -4 : t > 16 ? 2.2 : 0 }); }, 1 / 30, '鱼线：张力 0→1.3，颤，收线，放线'); const seg: Record<string, unknown> = {}; for (const [n, a, b] of [['松 0.1~0.3', 1, 3], ['松 0.3~0.4', 3, 4], ['正 0.45~0.75', 4.5, 7.5], ['满 0.82~0.98', 8.2, 9.8], ['崩 1.05~1.3', 10.5, 13], ['颤', 13.2, 16], ['收', 16.5, 20], ['放', 20.5, 23]] as const) { const x = analyse({ L: o.buf.getChannelData(0).subarray(a * SR, b * SR), R: o.buf.getChannelData(1).subarray(a * SR, b * SR), sr: SR }); seg[n] = `${x.lufs.toFixed(1)}LUFS 峰${x.peak.toFixed(1)} 重心${x.centroid.toFixed(0)}`; } return { stats: o.stats, img: o.img, voices: o.voices, extra: seg }; },
  async amb(r: RegionId, e: Partial<EnvState>, a: AmbOpt, sec = 16) { const env = envOf(r, e), o = await run(sec, r, (c) => c.amb.region(REGIONS[r]), (c) => c.ambient(env, a), 0.05, `环境 ${r} ${JSON.stringify(e)} ${JSON.stringify(a)}`); return { stats: o.stats, img: o.img, voices: o.voices }; },
  /** 真打一场：模拟器 + 机器人 + 全部声音，最像玩家听到的 */
  async fight(sp: string, r: RegionId, sec = 45, seed = 7, scene: MusicScene = 'fight', gear?: number) {
    const S = spOf(sp), rng = new Rng(seed), fish = makeFish(S, rng, { region: r }), g = gear ?? fish.pow, sim = createFight(plainSetup(fish, g, seed, { region: r, env: plainEnv(r) })), think = bot(1, seed), env = envOf(r); let steps = 0; const count: Record<string, number> = {};
    const o = await run(sec, r, (c) => { c.amb.region(REGIONS[r]); c.scene(scene, 0.1); }, (c, t) => { const n = Math.round(t * 60); while (steps < n && !sim.state.outcome) { sim.step(think(sim.state, sim.ctx)); steps++; } for (const e of sim.drain()) { count[e.k] = (count[e.k] ?? 0) + 1; c.fight(e, sim.state); } const s = sim.state, l = s.line; c.setLine(!s.outcome && s.phase !== 'bite' && s.phase !== 'done', { note: l.note, tension: l.tension, vib: l.vib, pan: 0, reel: l.reelSpeed }); c.ambient(env, { speed: Math.abs(s.boat.speed), under: 0, shore: 0.1, wave: 0.4 }); }, 1 / 30, `实战：${S.name}（${r}）`); return { stats: o.stats, img: o.img, voices: o.voices, extra: { 事件: count, 结果: sim.state.outcome ?? '未完', 秒: sim.state.t.toFixed(1) } };
  },
  /** 压缩与限幅的补偿增益该是多少：小信号过一遍总线，量出进出比 */
  async makeup() { const b = await all(), out: Record<string, number> = {}; for (const [n, amp] of [['小信号', 0.004], ['-20dB', 0.1], ['0dB', 1], ['+6dB', 2]] as const) { const ctx = new OfflineAudioContext(1, SR * 3, SR), c = new Core(ctx, b, REGIONS.sunny); c.g.out.gain.value = 1; const os = ctx.createOscillator(), g = ctx.createGain(); os.frequency.value = 500; g.gain.value = amp; os.connect(g); g.connect(c.g.mix); os.start(); const r = (await ctx.startRendering()).getChannelData(0); let p = 0; for (let i = SR * 2; i < SR * 3; i++) p = Math.max(p, Math.abs(r[i]!)); out[n] = 20 * Math.log10(p / amp); } return out; },
  async fallback() { const b = new Bank(false), t0 = performance.now(), ids = [...FIRST, ...REST]; await b.ready(ids); const r = { 最长片毫秒: +b.worst.toFixed(1), 总秒: +((performance.now() - t0) / 1000).toFixed(1), MB: +(b.bytes / 1048576).toFixed(1) }; b.dispose(); return r; },
  async bytes() { const b = await all(); const by: Record<string, number> = {}; for (const [k, v] of b.m) { const g = k.split(':')[0]!; by[g] = (by[g] ?? 0) + v.b.length * v.b.numberOfChannels * 4 / 1048576; } return { total: b.bytes / 1048576, by: Object.fromEntries(Object.entries(by).sort((a, z) => z[1] - a[1]).slice(0, 24).map(([k, v]) => [k, +v.toFixed(2)])) }; },
  /** 实时 context 走一遍真实入口 */
  async live() { const a = createAudio(); a.unlock(); a.setRegion(REGIONS.stacks); a.scene('sail'); const t0 = performance.now(); while (!a.ready && performance.now() - t0 < 20000) await new Promise((r) => setTimeout(r, 50)); const ready = performance.now() - t0; a.play('ui.tap'); a.note(2); a.play('no.such'); a.line(true, { note: 0, tension: 0.5, vib: 0.2, pan: 0, reel: 1 }); await new Promise((r) => setTimeout(r, 1500)); const beat = a.beat?.() ?? null; a.suspend(); await new Promise((r) => setTimeout(r, 200)); const off = a.ready; a.resume(); await new Promise((r) => setTimeout(r, 300)); return { 就绪毫秒: Math.round(ready), latency: a.latency, beat, 挂起后ready: off, 恢复后ready: a.ready }; },
  names: () => SFX, loudness, pick: (r: RegionId) => (SPECIES.filter((s) => s.regions.includes(r) && s.tier >= 3 && s.tier <= 6)[1] ?? SPECIES[0]!).id,
};
G.__audio = api;
function ui() {
  const app = document.getElementById('app')!, a: AudioApi = createAudio(), el = (t: string, x: Partial<HTMLElement> & Record<string, unknown> = {}, ...c: (Node | string)[]) => { const e = document.createElement(t); Object.assign(e, x); e.append(...c); return e; }, btn = (n: string, f: (b: HTMLElement) => void) => { const b = el('button', { textContent: n }); b.onclick = () => { a.unlock(); f(b); }; return b; };
  const st = el('div', { id: 'stat' }), env = envOf('sunny'), o: AmbOpt = { speed: 0, under: 0, shore: 0.2, wave: 0.4 }; let L: { t: number; vib: number; reel: number; on: boolean } = { t: 0.5, vib: 0.2, reel: 0, on: false }, env_ = env, on = false; app.append(st); const bars = el('div', { id: 'bars' }, el('i'), el('i'), el('i'), el('i')); app.append(bars); let calm = false;
  const sec = (t: string, ...c: Node[]) => app.append(el('h2', { textContent: t }), el('div', {}, ...c)), sl = (n: string, lo: number, hi: number, v: number, f: (x: number) => void) => { const i = el('input', { type: 'range', min: String(lo), max: String(hi), step: '0.01', value: String(v) }) as HTMLInputElement; i.oninput = () => f(Number(i.value)); return el('label', {}, n + ' ', i); };
  sec('Sea', ...REGION_LIST.map((r) => btn(r.name, () => { a.setRegion(r); env_ = envOf(r.id, { slot: env_.slot, time: env_.time }); })));
  sec('Scene', ...(['title', 'home', 'harbor', 'afterparty', 'sail', 'fight', 'big', 'lord', 'giant', 'atlas', 'crescendo', 'expedition', 'ending', 'silence'] as MusicScene[]).map((s) => btn(s, () => a.scene(s))));
  const mood = (k: string, e: Record<string, unknown>) => btn(k, () => a.fight(e as never, FAKE as never)); const FAKE = { t: 0, phase: 'fight', viewYaw: 0, fish: { inst: { uid: 'x', tier: 3 }, sp: SPECIES[0]!, x: 3, y: -4, z: -20, stage: 1 as number }, boat: { x: 0, z: 0 }, line: { hp: 100, hpMax: 100, zone: 'sweet' }, combo: 0, chain: { n: 0 }, timeScale: 1, broken: undefined as unknown };
  sec('Fight', ...[1, 2, 3].map((n) => btn('Verse ' + n, () => { FAKE.fish.stage = n; a.fight({ k: 'stage', stage: n as 1 }, FAKE as never); })), btn('BREAK', () => { FAKE.broken = { t: 3, dur: 3 }; a.fight({ k: 'break' }, FAKE as never); }), btn('Recover', () => { FAKE.broken = undefined; a.fight({ k: 'breakEnd' }, FAKE as never); }), btn('PERFECT +1', () => { FAKE.combo++; a.fight({ k: 'counter', move: 'x' as never, tech: 'oppose', grade: 'perfect', combo: FAKE.combo }, FAKE as never); }), btn('Miss', () => { FAKE.combo = 0; a.fight({ k: 'counter', move: 'x' as never, tech: 'oppose', grade: 'miss', combo: 0 }, FAKE as never); }), mood('Song', { k: 'song', id: 'x', name: 'x' }), btn('Cast (calm)', (b) => { calm = !calm; b.classList.toggle('on', calm); a.calm?.(calm); }));
  sec('Tells', ...(['oppose', 'give', 'bow', 'hoist', 'pluck', 'pump', 'unwind', 'still', 'track', 'chase', 'breath', 'arc', 'steer', 'doubt'] as const).map((t) => mood(t, { k: 'tell', move: 'x', tech: t })));
  sec('Line', btn('On / off', (b) => { L.on = !L.on; b.classList.toggle('on', L.on); }), sl('Tension', 0, 1.35, L.t, (v) => { L.t = v; }), sl('Vibrato', 0, 1, L.vib, (v) => { L.vib = v; }), sl('Reel', -7, 5, 0, (v) => { L.reel = v; }), ...['1', '3', '5', '7', '9'].map((c, i) => btn('chord ' + c, () => a.note(i as 0))));
  sec('Ambient', btn('On / off', (b) => { on = !on; b.classList.toggle('on', on); }), sl('Speed', 0, 18, 0, (v) => { o.speed = v; }), sl('Shore', 0, 1, 0.2, (v) => { o.shore = v; }), sl('Swell', 0, 4, 0.4, (v) => { o.wave = v; }), sl('Under', 0, 1, 0, (v) => { o.under = v; }), sl('Wind', 0, 26, 5, (v) => { env_.wind = v; }), sl('Rain', 0, 1, 0, (v) => { env_.rain = v; }), sl('Thunder', 0, 1, 0, (v) => { env_.lightning = v; }), btn('Day / night', () => { env_.slot = env_.slot === 'night' ? 'day' : 'night'; }));
  sec('Riffs', ...SPECIES.map((s) => btn(s.name, () => a.motif(s.motif))));
  sec('SFX', ...SFX_IDS.map((id) => btn(id, () => a.play(id)))); sec('FX', ...FX_ELEM.flatMap((e) => FX_FORM.map((f) => btn(`${e}.${f}`, () => a.play(`${e}.${f}`)))));
  setInterval(() => { a.line(L.on, { note: noteOf(L.t), tension: L.t, vib: L.vib, pan: 0, reel: L.reel }); if (on) a.ambient(env_, o); const b = a.beat?.(); st.textContent = `${a.ready ? 'READY' : 'CLICK ANYTHING TO UNLOCK'}   latency ${((a.latency ?? 0) * 1000).toFixed(0)} ms   ${b ? `${b.bpm} BPM  bar ${b.bar + 1}.${Math.floor((b.pos ?? 0) % 4) + 1}` : ''}`; const q = a.bands?.(); if (q) q.forEach((v, i) => { (bars.children[i] as HTMLElement).style.transform = `scaleY(${0.03 + v})`; }); }, 16);
}
ui(); G.__ready = true;
