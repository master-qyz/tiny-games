import { describe, expect, it } from 'vitest';
import { REGION_LIST, REGIONS } from '../src/data/regions';
import { SPECIES } from '../src/data/species';
import { FX_ELEM, FX_FORM } from '../src/data/ids';
import { TECH_INFO, type EnvState } from '../src/core/types';
import { STATUS, AILMENTS } from '../src/data/statuses';
import { createAudio } from '../src/audio';
import { SFX, SFX_IDS } from '../src/audio/ids';
import { recipeOf, recipeSamples, Sfx } from '../src/audio/sfx';
import { ALL_TRACKS, CALM, layerLevel, needs, trackOf } from '../src/audio/music';
import { compile, trackSeconds, XIAN_A } from '../src/audio/score/build';
import { keyOf, parseScore, SCALES, degMidi, motifEvents } from '../src/audio/theory';
import { bedMix } from '../src/audio/ambient';
import { lean, lineMix } from '../src/audio/line';
import { GESTURE, TIMBRE } from '../src/audio/voice';
import { bend, TOUCH } from '../src/audio/perform';
import { guessGiant } from '../src/audio/fightmap';
import { INST, ONE, instIds, specOf } from '../src/audio/dsp/specs';
import type { Gen, Sample } from '../src/audio/dsp/core';
import type { MusicScene } from '../src/audio/api';
import type { Graph } from '../src/audio/graph';
import { plainEnv } from '../src/sim/fight/plain';
const drain = (g: Gen<Sample>): Sample => { for (;;) { const r = g.next(); if (r.done) return r.value; } };
/** 自相关测基频，返回与目标差几音分 */
function cents(x: Float32Array, sr: number, midi: number, at: number, n = 9000): number {
  const f = 440 * Math.pow(2, (midi - 69) / 12), P = sr / f, a = Math.min(at, x.length - n - Math.ceil(P * 6)), K = Math.max(1, Math.min(5, Math.floor(1600 / P))); let best = -1e9, bl = 0; const cor = (l: number) => { let s = 0, e = 0; const j = Math.floor(l), t = l - j; for (let i = a; i < a + n; i++) { const y = x[i + j]! * (1 - t) + x[i + j + 1]! * t; s += x[i]! * y; e += y * y; } return s / Math.sqrt(e + 1e-12); };
  for (let l = P * K * 0.985; l <= P * K * 1.015; l += Math.max(0.05, P * K * 0.0003)) { const c = cor(l); if (c > best) { best = c; bl = l; } } return 1200 * Math.log2(P * K / bl);
}
describe('曲谱', () => {
  it('每首都能编译、不短于 90 秒，旋律声部不全是同一段', () => {
    for (const t of ALL_TRACKS) {
      const c = compile(t, 60); expect(trackSeconds(t), t.id).toBeGreaterThanOrEqual(90); expect(c.length).toBe(t.form.length);
      const st = t.form.some((s) => s.st); if (st) for (const k of [1, 2, 3]) expect(trackSeconds(t, k), `${t.id} 第 ${k} 段`).toBeGreaterThanOrEqual(90);
      const sig = c.map((s) => JSON.stringify(s.ev.map((e) => [e.t, e.c, e.m]))); expect(new Set(sig).size, `${t.id} 段落原样重复太多`).toBeGreaterThanOrEqual(Math.ceil(sig.length * 0.7));
    }
  });
  it('每片海、每个场景都有曲子；航行与搏鱼同调', () => {
    const sc: MusicScene[] = ['title', 'sail', 'harbor', 'home', 'fight', 'big', 'lord', 'giant', 'atlas', 'crescendo', 'expedition', 'ending'];
    for (const r of REGION_LIST) { const k = keyOf(r.mode); for (const s of sc) expect(trackOf(s, r.id, k), `${r.id} ${s}`).not.toBeNull(); expect(trackOf('sail', r.id, k)!.do).toBe(trackOf('fight', r.id, k)!.do); if (r.lord) expect(trackOf('lord', r.id, k)!.t.id).toBe('lord.' + r.id); if (r.giant && !['hush', 'skysea'].includes(r.id)) expect(trackOf('giant', r.id, k)!.t.id).toBe('giant.' + r.id); }
    expect(trackOf('silence', 'sunny', keyOf(REGIONS.sunny.mode))).toBeNull(); expect(new Set(ALL_TRACKS.map((t) => t.id)).size).toBe(ALL_TRACKS.length);
  });
  it('航行、搏鱼曲的主旋律只用本海五声', () => {
    for (const r of REGION_LIST) for (const s of ['sail', 'fight'] as const) { const k = keyOf(r.mode), { t, do: d } = trackOf(s, r.id, k)!, pcs = new Set(SCALES[r.mode.scale].map((x) => (k.tonic + x) % 12)); let n = 0, out = 0; for (const c of compile(t, d)) for (const e of c.ev) if (t.ch[e.c]!.i && t.ch[e.c]!.layer === 'mel') for (const m of e.m) { n++; if (!pcs.has(((m % 12) + 12) % 12)) out++; } expect(n, t.id).toBeGreaterThan(12); expect(out / n, `${t.id} 调外音`).toBeLessThan(0.04); }
  });
  it('外婆的弦在标题、归岛、鲲、鹏、结局里都出现', () => {
    const head = parseScore(XIAN_A, 4).ev.slice(0, 5).map((e) => e.m[0]!), step = head.slice(1).map((x, i) => x - head[i]!).join();
    for (const id of ['title', 'home', 'atlas', 'crescendo', 'ending', 'giant.neon', 'sail.hush', 'fight.hush']) { const t = ALL_TRACKS.find((x) => x.id === id)!; let ok = false; for (const s of compile(t, 60)) for (const c of Object.keys(t.ch)) { const m = s.ev.filter((e) => e.c === c && t.ch[c]!.i).map((e) => e.m[0]!), d = m.slice(1).map((x, i) => x - m[i]!); for (let i = 0; i + 4 <= d.length; i++) if (d.slice(i, i + 4).join() === step) ok = true; } expect(ok, id).toBe(true); }
  });
  it('简谱解析：时值、和音、变音、走音', () => {
    const p = parseScore("5, 1_ 2_ [135]- | #4. 3_ 0 b7'^~", 4); expect(p.bars).toBe(2); expect(p.ev[0]).toMatchObject({ t: 0, d: 1, m: [-5] }); expect(p.ev[3]!.m).toEqual([0, 4, 7]); expect(p.ev[4]).toMatchObject({ t: 4, d: 1.5, m: [6] }); expect(p.ev[6]).toMatchObject({ t: 7, m: [22], orn: '^~' }); expect(() => parseScore('1 2 3', 4)).toThrow(/3 拍/); expect(() => parseScore('1 2 3 x', 4)).toThrow();
  });
  it('鼓随斗志与连段加层，破势撤鼓', () => {
    const o = { speed: 0, night: 0 }, L = (l: 'dr1' | 'dr2' | 'dr3' | 'hi' | 'top' | 'brk', m = {}) => layerLevel(l, { ...CALM, ...m }, true, o); expect(L('dr1')).toBe(1); expect(L('dr2')).toBe(0); expect(L('dr2', { stage: 2 })).toBe(1); expect(L('dr2', { combo: 5 })).toBe(1); expect(L('dr3', { stage: 3 })).toBe(1); expect(L('dr3', { stage: 2 })).toBe(0); expect(L('top', { stage: 3 })).toBe(1); for (const d of ['dr1', 'dr2', 'dr3'] as const) expect(L(d, { stage: 3, broken: true })).toBe(0); expect(L('brk')).toBe(0); expect(L('brk', { broken: true })).toBe(1);
  });
});
describe('采样', () => {
  it('曲子与音效点名的采样都存在', () => {
    for (const t of ALL_TRACKS) for (const n of needs(t)) expect(n.startsWith('inst:') ? instIds(n.slice(5)).length > 0 : specOf(n) !== null, `${t.id} ${n}`).toBe(true); for (const s of recipeSamples(SFX_IDS)) expect(ONE[s], s).toBeTruthy();
    for (const id of SFX_IDS) for (const r of recipeOf(id) ?? []) if (r.i) { expect(INST[r.i], id).toBeTruthy(); expect(TOUCH[r.i]).toBeTruthy(); }
  });
  it('拨弦与持续音音准在 6 音分内，循环接缝平顺', () => {
    for (const [k, m] of [['qo', 45], ['qs', 57], ['qs', 73], ['qh', 72], ['pipa', 60], ['yang', 65], ['ruan', 36], ['xiao', 70], ['huqin', 60], ['horn', 48], ['voice', 58]] as const) { const s = drain(specOf(`${k}:${INST[k].midis.reduce((a, b) => (Math.abs(b - m) < Math.abs(a - m) ? b : a))}`)!()), x = s.ch[0]!; expect(Math.abs(cents(x, s.sr, s.midi!, Math.floor(s.sr * 0.35))), `${k}:${s.midi}`).toBeLessThan(6); }
  }, 60000);
  it('没有坏数、不过载、有声音；循环首尾相接', () => {
    for (const id of ['taiko', 'luo', 'crash', 'splash4', 'snap', 'cat', 'whale', 'thunderN', 'sea', 'rain', 'lineSing', 'lineTear', 'bell:78', 'chime:61', 'pad:48']) { const s = drain(specOf(id)!()); for (const c of s.ch) { let p = 0; for (let i = 0; i < c.length; i++) { const v = c[i]!; if (!Number.isFinite(v)) throw new Error(id + ' 有坏数'); p = Math.max(p, Math.abs(v)); } expect(p, id).toBeGreaterThan(0.05); expect(p, id).toBeLessThanOrEqual(1); if (s.loop) { const a = Math.round(s.loop[0] * s.sr), b = Math.round(s.loop[1] * s.sr); expect(Math.abs(c[a]! - (c[b] ?? c[b - 1]!)), id + ' 接缝').toBeLessThan(0.14); } } }
  }, 60000);
});
describe('音效清单', () => {
  const g = { now: 0 } as unknown as Graph, S = new Sfx(g, keyOf(REGIONS.sunny.mode));
  it('不少于 60 个，个个有配方', () => { expect(SFX_IDS.length).toBeGreaterThanOrEqual(60); for (const id of SFX_IDS) { expect(S.has(id), id).toBe(true); expect(SFX[id].length).toBeGreaterThan(0); } expect(S.has('没有这个')).toBe(false); });
  it('十二元 × 十形、状态、机关负面都能响', () => { for (const e of FX_ELEM) for (const f of FX_FORM) expect(S.has(`${e}.${f}`), `${e}.${f}`).toBe(true); for (const s of Object.keys(STATUS)) expect(S.has('status.' + s), s).toBe(true); for (const a of Object.keys(AILMENTS)) expect(S.has('ail.' + a), a).toBe(true); });
  it('天物模块随手写的名字也认得', () => { expect(guessGiant('roar')[0]).toBe('giant.roar'); expect(guessGiant('wingbeat')[0]).toBe('crescendo.wing'); expect(S.has(guessGiant('??')[0])).toBe(true); for (const w of ['iceSpit', 'phase2', 'left-eye', 'tail_slam', 'whirl', 'song']) expect(S.has(guessGiant(w)[0]), w).toBe(true); });
});
describe('听弦', () => {
  it('四层随张力交叠，处处有声', () => { for (let t = 0; t <= 1.4; t += 0.02) { const m = lineMix(t); expect(Math.max(...m)).toBeGreaterThan(0.3); for (const v of m) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); } } expect(lineMix(0.1)[0]).toBeGreaterThan(lineMix(0.1)[1]); expect(lineMix(0.6)[1]).toBeGreaterThan(lineMix(0.6)[0]); expect(lineMix(0.6)[2]).toBeLessThan(0.05); expect(lineMix(0.95)[2]).toBeGreaterThan(0.6); expect(lineMix(0.9)[3]).toBe(0); expect(lineMix(1.12)[3]).toBeCloseTo(1); });
  it('弦音连续单调，停在五声附近', () => { for (const r of REGION_LIST) { const k = keyOf(r.mode); let p = lean(k, -12.01); for (let s = -12; s < 22; s += 0.05) { const v = lean(k, s); expect(v).toBeGreaterThanOrEqual(p - 1e-9); expect(v - p).toBeLessThan(0.16); p = v; } for (const s of SCALES[r.mode.scale]) expect(lean(k, s)).toBeCloseTo(s, 6); } });
  it('每种鱼的动机都能唱，都在调内，十六种来势各不相同', () => {
    for (const s of SPECIES) { const k = keyOf(REGIONS[s.regions[0]!].mode), e = motifEvents(s.motif, k); expect(e.length, s.id).toBeGreaterThan(1); expect(TIMBRE[s.motif.timbre ?? 'pluck']).toBeTruthy(); const pcs = SCALES[k.scale]; for (const x of e) expect(pcs).toContain(((x.semi % 12) + 12) % 12); expect(e[e.length - 1]!.t + e[e.length - 1]!.d, s.id + ' 太长').toBeLessThan(13); }
    const g = Object.keys(TECH_INFO).map((t) => JSON.stringify(GESTURE[t as keyof typeof GESTURE])); expect(new Set(g).size).toBe(16);
  });
  it('吟猱绰注从该来的方向来，最后落在本音', () => { const f = bend('^', 1, { plucked: true })!, v = bend('v', 1, { plucked: true })!; expect(f(0)).toBeLessThan(-1.5); expect(v(0)).toBeGreaterThan(1.5); expect(Math.abs(f(0.5))).toBeLessThan(0.01); expect(bend('', 1, { plucked: true })).toBeNull(); expect(bend('s', 1, { next: 3, plucked: true })!(1)).toBeCloseTo(3, 2); });
  it('五音落在主音上方一个八度内', () => { for (const r of REGION_LIST) { const k = keyOf(r.mode); expect(k.tonic % 12).toBe(r.mode.root % 12); for (let n = 0; n < 5; n++) expect(degMidi(k, n) - k.tonic).toBe(SCALES[r.mode.scale][n]); } });
});
describe('环境与入口', () => {
  it('浪、风、雨、水下各归各位', () => { const e = (o: Partial<EnvState> = {}) => ({ ...plainEnv('sunny'), ...o }), o = { speed: 0, under: 0, shore: 0, wave: 0.4 }; expect(bedMix(e(), { ...o, wave: 3 }).sea).toBeGreaterThan(bedMix(e(), o).sea); expect(bedMix(e(), { ...o, shore: 1 }).shore).toBeGreaterThan(0.2); expect(bedMix(e(), o).shore).toBe(0); expect(bedMix(e({ rain: 1 }), o).rain).toBeGreaterThan(0.5); expect(bedMix(e({ wind: 24 }), o).wind).toBeGreaterThan(bedMix(e({ wind: 4 }), o).wind * 3); const u = bedMix(e({ wind: 20 }), { ...o, under: 1 }); expect(u.under).toBeGreaterThan(0.8); expect(u.wind).toBe(0); expect(bedMix(e(), o).under).toBe(0); expect(bedMix(e({ slot: 'night' }), { ...o, shore: 1 }).night).toBeGreaterThan(0.3); for (const r of REGION_LIST) for (const v of Object.values(bedMix({ ...plainEnv(r.id), rain: 1, wind: 30 }, { speed: 20, under: 0.5, shore: 1, wave: 5 }))) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1.25); } });
  it('没有浏览器时安静地什么都不做', () => { const a = createAudio(); a.unlock(); a.scene('title'); a.play('ui.tap'); a.note(0); a.line(false); a.setRegion(REGIONS.voltage); a.suspend(); a.resume(); expect(a.ready).toBe(false); expect(a.latency).toBe(0); expect(a.beat?.()).toBeNull(); });
});
