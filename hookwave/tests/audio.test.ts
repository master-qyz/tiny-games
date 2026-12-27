import { describe, expect, it, vi } from 'vitest';
vi.mock('../src/audio/render.worker?worker&inline', () => ({ default: class { constructor() { throw new Error('测试里没有 Worker'); } } }));
import { REGION_LIST, REGIONS } from '../src/data/regions';
import { SPECIES } from '../src/data/species';
import { FX_ELEM, FX_FORM } from '../src/data/ids';
import { TECH_INFO, type EnvState, type RegionId } from '../src/core/types';
import { STATUS, AILMENTS } from '../src/data/statuses';
import { createAudio } from '../src/audio';
import { SFX, SFX_IDS } from '../src/audio/ids';
import { recipeOf, recipeSamples, Sfx } from '../src/audio/sfx';
import { ALL_TRACKS, CALM, FX_SET, isFight, layerLevel, Music, needs, trackOf, type Ctx } from '../src/audio/music';
import { chordAt, compile, HEAD, METER, trackSeconds, type Layer } from '../src/audio/score/build';
import { DIA, homeChord, keyOf, parseChord, parseMelody, SCALES, degMidi, motifEvents } from '../src/audio/theory';
import { bedMix } from '../src/audio/ambient';
import { lean, lineMix } from '../src/audio/line';
import { GESTURE, TIMBRE } from '../src/audio/voice';
import { bend, TOUCH } from '../src/audio/perform';
import { guessGiant } from '../src/audio/fightmap';
import { INST, ONE, instIds, specOf, type InstId } from '../src/audio/dsp/specs';
import type { Gen, Sample } from '../src/audio/dsp/core';
import type { Bank } from '../src/audio/bank';
import { Graph } from '../src/audio/graph';
import type { MusicScene } from '../src/audio/api';
import { Buf, Offline } from '../dev/audio.offline';
import { plainEnv } from '../src/sim/fight/plain';
const drain = (g: Gen<Sample>): Sample => { for (;;) { const r = g.next(); if (r.done) return r.value; } };
const mod = (x: number) => ((x % 12) + 12) % 12;
const SCENES: MusicScene[] = ['title', 'sail', 'harbor', 'home', 'afterparty', 'fight', 'big', 'lord', 'giant', 'atlas', 'crescendo', 'expedition', 'ending'];
/** 自相关测基频，返回与目标差几音分 */
function cents(x: Float32Array, sr: number, midi: number, at: number, n = 9000): number {
  const f = 440 * Math.pow(2, (midi - 69) / 12), P = sr / f, a = Math.min(at, x.length - n - Math.ceil(P * 6)), K = Math.max(1, Math.min(5, Math.floor(1600 / P))); let best = -1e9, bl = 0; const cor = (l: number) => { let s = 0, e = 0; const j = Math.floor(l), t = l - j; for (let i = a; i < a + n; i++) { const y = x[i + j]! * (1 - t) + x[i + j + 1]! * t; s += x[i]! * y; e += y * y; } return s / Math.sqrt(e + 1e-12); };
  for (let l = P * K * 0.985; l <= P * K * 1.015; l += Math.max(0.05, P * K * 0.0003)) { const c = cor(l); if (c > best) { best = c; bl = l; } } return 1200 * Math.log2(P * K / bl);
}
/** 一台不出声的唱机：采样全是一小段静音，只看排了什么、什么时候排的 */
function deck(region: RegionId) {
  const off = new Offline(8000), b = { b: new Buf({ numberOfChannels: 1, length: 4000, sampleRate: 8000 }), midi: 60 }, bank = { has: () => true, want: () => undefined, one: () => b, note: () => ({ b, rate: 1 }) } as unknown as Bank, g = new Graph(off as unknown as BaseAudioContext, bank), m = new Music(g, REGIONS[region]); m.log = [];
  let at = 0; const go = (sec: number) => { off.render(sec, 0.05, () => m.pump(off.currentTime + 0.35)); at += sec; return at; }; return { m, g, off, go };
}
describe('曲谱', () => {
  it('每首都能编译，段落齐全，不是同一段来回抄', () => {
    for (const t of ALL_TRACKS) {
      const c = compile(t, 57); expect(c.length).toBe(t.form.length); for (const s of c) { expect(s.ev.length, t.id).toBeGreaterThan(8); for (const e of s.ev) expect(e.t, t.id).toBeLessThan(s.beats); }
      if (t.full) expect(trackSeconds(t), t.id).toBeGreaterThan(40); else { expect(trackSeconds(t, 'c'), t.id + ' 副歌').toBeGreaterThan(21); for (const p of ['v', 'c', 'd'] as const) expect(c.some((s) => s.part === p), `${t.id} 缺 ${p}`).toBe(true); }
      const sig = c.map((s) => JSON.stringify(s.ev.map((e) => [e.t, e.c, e.m]))); expect(new Set(sig).size, t.id).toBe(sig.length);
    }
  });
  it('每片海一首，速度与调式照海域的设定；每个场景都有曲子', () => {
    for (const r of REGION_LIST) {
      const k = keyOf(r.mode); for (const s of SCENES) expect(trackOf(s, r.id, k), `${r.id} ${s}`).not.toBeNull(); const { t, key } = trackOf('sail', r.id, k)!; expect(t.scale, r.id).toBe(r.mode.scale); expect(key % 12).toBe(r.mode.root % 12); expect([1, 2, 0.5].some((f) => Math.abs(t.bpm - r.mode.bpm * f) < 0.5), `${r.id} ${t.bpm}/${r.mode.bpm}`).toBe(true);
      expect(trackOf('fight', r.id, k)!.t, '航行与搏鱼是同一首歌').toBe(t); if (r.lord) expect(trackOf('lord', r.id, k)!.t.id).toBe('lord.' + r.id);
    }
    expect(trackOf('silence', 'sunny', keyOf(REGIONS.sunny.mode))).toBeNull(); expect(new Set(ALL_TRACKS.map((t) => t.id)).size).toBe(ALL_TRACKS.length); expect(new Set(REGION_LIST.map((r) => trackOf('sail', r.id, keyOf(r.mode))!.t.name)).size).toBe(REGION_LIST.length);
  });
  it('音都在调里：旋律、和弦、低音的离调音不到一成，长音不踩避音', () => {
    for (const t of ALL_TRACKS) {
      const key = t.key ?? 57, sc = DIA[t.scale].map((x) => mod(x + key)); let n = 0, out = 0, strong = 0, hit = 0;
      for (const s of compile(t, key)) for (const e of s.ev) { const c = t.ch[e.c]!; if (!c.i || !e.m.length) continue; for (const m of e.m) { n++; if (!sc.includes(mod(m))) out++; } if (c.l !== 'mel' || e.m.length > 1 || e.t % 2 > 0.01) continue; const ch = chordAt(s.ch, e.t); strong++; if (ch.t.some((x) => mod(key + ch.root + x) === mod(e.m[0]!))) hit++; }
      expect(out / n, t.id + ' 离调').toBeLessThan(0.1); if (strong) expect(hit / strong, t.id + ' 强拍落和弦音').toBeGreaterThan(0.7);
    }
  });
  it('Nana 的歌在标题、家、结局与两头鲸的曲子里都唱得出来', () => {
    const step = (a: number[]) => a.slice(1).map((x, i) => x - a[i]!).join(), MIN = [7, 3, 2, 0, -5], want = [HEAD, [...HEAD].reverse(), MIN, [...MIN].reverse()].map(step); // 小调的海里唱的是同一句的小调版
    for (const id of ['title', 'home', 'ending', 'titan.hush', 'titan.skysea', 'hush', 'skysea']) { const t = ALL_TRACKS.find((x) => x.id === id)!; let ok = false; for (const s of compile(t, 57)) for (const c of Object.keys(t.ch)) { const m = s.ev.filter((e) => e.c === c && e.m.length === 1).map((e) => e.m[0]!), d = step(m) + ','; if (want.some((w) => (',' + d).includes(',' + w + ','))) ok = true; } expect(ok, id).toBe(true); }
  });
  it('步进谱：时值、休止、八度、变音、走音；格数不对会报错', () => {
    const p = parseMelody("5-1'.b7-3~--#4......", METER, 'major'); expect(p.bars).toBe(1); expect(p.ev[0]).toMatchObject({ t: 0, d: 0.5, m: [7] }); expect(p.ev[1]!.m).toEqual([12]); expect(p.ev[2]!.m).toEqual([10]); expect(p.ev[3]!.sl).toBe(true); expect(p.ev[4]!.m).toEqual([6]); expect(() => parseMelody('5-', METER, 'major')).toThrow(); expect(parseChord('6', 'major')).toMatchObject({ root: 9, t: [0, 3, 7, 10, 14] }); expect(parseChord('1/3', 'major').bass).toBe(4);
  });
  it('层随段数与连段加上去，抛竿时鼓全撤', () => {
    const X = (o: Partial<Ctx> = {}): Ctx => ({ part: 'c', cast: false, speed: 0, night: 0, big: false, full: false, ...o }), L = (l: Layer, m = {}, x: Partial<Ctx> = {}) => layerLevel(l, { ...CALM, ...m }, X(x)), ALL: Layer[] = ['base', 'pad', 'bass', 'chd', 'mel', 'arp', 'hi', 'top', 'dr0', 'dr1', 'dr2', 'dr3'], on = (m = {}, x: Partial<Ctx> = {}) => ALL.filter((l) => L(l, m, x) > 0.5).length;
    expect(on({ stage: 2 })).toBeGreaterThan(on({ stage: 1 })); expect(on({ stage: 3 })).toBeGreaterThan(on({ stage: 2 })); expect(on({ stage: 3 })).toBe(ALL.length); expect(on({ stage: 1, combo: 9 })).toBe(on({ stage: 3 })); for (const l of ['dr0', 'dr1', 'dr2', 'dr3', 'bass'] as Layer[]) expect(L(l, {}, { part: 'v', cast: true, speed: 1 })).toBe(0); expect(L('pad', {}, { part: 'v', cast: true })).toBeGreaterThan(1); expect(L('dr0', {}, { part: 'v', speed: 1 })).toBeGreaterThan(L('dr0', {}, { part: 'v' })); expect(on({}, { part: 'd' })).toBe(ALL.length);
  });
});
describe('自适应编曲', () => {
  const bar = (m: Music) => METER * 60 / m.cur!.tr.bpm;
  it('航行进搏鱼：同一首歌，落在小节线上换段', () => {
    const { m, go } = deck('sunny'); m.play('sail'); go(3); const d = m.cur!, t0 = d.t0; expect(d.part).toBe('v'); m.play('fight'); expect(m.cur).toBe(d); const at = d.pend!.t, w = (at - t0) / bar(m); expect(Math.abs(w * 2 - Math.round(w * 2))).toBeLessThan(1e-6); go(bar(m) * 1.5); expect(d.part).toBe('c'); expect(d.t0).toBeCloseTo(at, 6);
  });
  it('整首换歌等旧歌的小节线', () => { const { m, go } = deck('neon'); m.play('sail'); go(2); const o = m.cur!; m.play('title'); go(bar({ cur: o } as unknown as Music) + 0.6); const n = m.cur!; expect(n).not.toBe(o); expect(n.started).toBe(true); const w = (n.t0 - o.t0) / (METER * o.spb); expect(Math.abs(w - Math.round(w))).toBeLessThan(1e-4); });
  it('BREAK：先空出至少半拍，再从落点第一拍全奏；醒来回副歌', () => {
    const { m, g, go } = deck('stacks'); m.play('fight'); go(4); const now = g.now, spb = m.cur!.spb; m.log = []; m.set({ broken: true }); const t = m.cur!.t0; expect(t - now).toBeGreaterThan(0.4 * spb); expect(t - now).toBeLessThan(1.6 * spb); expect(m.cur!.part).toBe('d'); go(2); expect(m.log!.filter((e) => e.t < t - 0.01).length).toBe(0); expect(m.log!.filter((e) => Math.abs(e.t - t) < 0.02).length).toBeGreaterThan(4); m.set({ broken: false }); go(bar(m) * 1.6); expect(m.cur!.part).toBe('c');
  });
  it('绝技的 Drop 唱满说好的小节数就回来', () => { const { m, go } = deck('voltage'); m.play('fight'); go(3); m.drop(2); go(bar(m) * 1.2); expect(m.cur!.part).toBe('d'); go(bar(m) * 3); expect(m.cur!.part).toBe('c'); });
  it('断线磁带停转、起鱼落主和弦，之后回到主歌', () => { for (const f of [(m: Music) => m.tape(), (m: Music) => m.resolve(true)]) { const { m, go } = deck('aurora'); m.play('fight'); go(4); m.log = []; f(m); go(1.4); expect(m.log!.length).toBe(0); m.play('sail'); go(6); expect(m.cur!.part).toBe('v'); expect(m.log!.length).toBeGreaterThan(5); } });
  it('五个动作是此刻和弦的 1 3 5 7 9，换和弦跟着换', () => {
    const { m, g, go } = deck('sunny'); expect([0, 1, 2, 3, 4].map((n) => mod(m.tone(n) - m.key.tonic))).toEqual(homeChord('major').t.map(mod)); m.play('sail'); go(1); const roots = new Set<number>(); for (let i = 0; i < 16; i++) { go(bar(m) / 2); const c = m.chordOf(), r = m.root(); roots.add(mod(r)); expect(r).toBeGreaterThanOrEqual(50); expect(r).toBeLessThan(62); for (let n = 0; n < 5; n++) expect(m.tone(n) - r).toBe(c.t[n]); expect(m.tone(5) - m.tone(0)).toBe(12); } expect(roots.size).toBeGreaterThan(2); expect(g.now).toBeGreaterThan(8);
  });
  it('拍钟连续向前，四个频段跟着鼓点起落', () => {
    const { m, g, go } = deck('voltage'); expect(m.beat()).toBeNull(); m.play('fight'); go(1); let p = -1; const lo = [9, 9, 9, 9], hi = [0, 0, 0, 0]; for (let i = 0; i < 300; i++) { go(1 / 30); const b = m.beat()!; expect(b.pos).toBeGreaterThan(p); expect(b.phase).toBeGreaterThanOrEqual(0); expect(b.phase).toBeLessThan(1); expect(b.bpm).toBe(m.cur!.tr.bpm); p = b.pos; m.bands(g.now).forEach((v, k) => { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); lo[k] = Math.min(lo[k]!, v); hi[k] = Math.max(hi[k]!, v); }); } for (let k = 0; k < 4; k++) { expect(hi[k]!, '频段 ' + k).toBeGreaterThan(0.5); if (k < 3) expect(lo[k]!).toBeLessThan(0.25); }
  });
  it('声部数有上限，各场景来回切不出错', () => { const { m, g, go } = deck('ember'); for (const s of [...SCENES, 'silence', 'sail'] as MusicScene[]) { m.play(s, 0.4); go(1.2); if (isFight(s)) { m.set({ stage: 3, combo: 9 }); m.tension(1.1); m.stab(1, 2); go(0.6); } } m.setRegion(REGIONS.hush); go(4); expect(g.peakVoices).toBeLessThanOrEqual(44); expect(m.region).toBe('hush'); expect(m.old.length).toBeLessThanOrEqual(2); });
});
describe('采样', () => {
  it('曲子与音效点名的采样都存在，旧乐器的名字一个不剩', () => {
    for (const t of ALL_TRACKS) for (const n of [...needs(t), ...FX_SET]) expect(n.startsWith('inst:') ? instIds(n.slice(5)).length > 0 : specOf(n) !== null, `${t.id} ${n}`).toBe(true); for (const s of recipeSamples(SFX_IDS)) expect(ONE[s], s).toBeTruthy();
    for (const id of SFX_IDS) for (const r of recipeOf(id) ?? []) if (r.i) { expect(INST[r.i], id).toBeTruthy(); expect(TOUCH[r.i]).toBeTruthy(); } for (const k of Object.keys(INST)) expect(TOUCH[k as InstId], k).toBeTruthy(); for (const x of ['luo', 'muyu', 'tang', 'taiko', 'pipa', 'xiao', 'huqin', 'bamboo', 'yang', 'ruan', 'guan', 'temple', 'qs', 'qo', 'qh', 'ban', 'zhu']) { expect(specOf(x), x).toBeNull(); expect(x in INST, x).toBe(false); }
  });
  it('乐器音准在 8 音分内', () => { for (const [k, m] of [['saw', 62], ['lead', 72], ['sqr', 67], ['brs', 53], ['vox', 63], ['whis', 70], ['sub', 38], ['sbas', 40], ['ebas', 40], ['pbas', 40], ['ep', 59], ['mar', 66], ['plk', 62], ['gtr', 57], ['pno', 59], ['org', 52]] as const) { const s = drain(specOf(`${k}:${INST[k].midis.reduce((a, b) => (Math.abs(b - m) < Math.abs(a - m) ? b : a))}`)!()), x = s.ch[0]!; expect(Math.abs(cents(x, s.sr, s.midi!, Math.floor(s.sr * 0.3))), `${k}:${s.midi}`).toBeLessThan(8); } }, 60000);
  it('没有坏数、不过载、有声音；循环首尾相接', () => {
    for (const id of ['kHouse', 'k909', 'kBig', 's909', 'clap', 'snap', 'hc', 'ride', 'crash', 'revc', 'imp', 'splash4', 'twang', 'airhorn', 'pick', 'cat', 'whale', 'thunderN', 'sea', 'rain', 'crowd', 'engine', 'lineSing', 'lineTear', 'saw:62', 'pad:48', 'vox:63', 'b808:33']) { const s = drain(specOf(id)!()); for (const c of s.ch) { let p = 0; for (let i = 0; i < c.length; i++) { const v = c[i]!; if (!Number.isFinite(v)) throw new Error(id + ' 有坏数'); p = Math.max(p, Math.abs(v)); } expect(p, id).toBeGreaterThan(0.05); expect(p, id).toBeLessThanOrEqual(1); if (s.loop) { const a = Math.round(s.loop[0] * s.sr), b = Math.round(s.loop[1] * s.sr); expect(Math.abs(c[a]! - (c[b] ?? c[b - 1]!)), id + ' 接缝').toBeLessThan(0.16); } } }
  }, 60000);
});
describe('音效清单', () => {
  const S = new Sfx({ now: 0 } as unknown as Graph, () => 60, () => 60);
  it('不少于 60 个，个个有配方', () => { expect(SFX_IDS.length).toBeGreaterThanOrEqual(60); for (const id of SFX_IDS) { expect(S.has(id), id).toBe(true); expect(SFX[id].length).toBeGreaterThan(0); } expect(S.has('没有这个')).toBe(false); });
  it('元素 × 形、状态、机关负面都能响', () => { for (const e of FX_ELEM) for (const f of FX_FORM) expect(S.has(`${e}.${f}`), `${e}.${f}`).toBe(true); for (const s of Object.keys(STATUS)) expect(S.has('status.' + s), s).toBe(true); for (const a of Object.keys(AILMENTS)) expect(S.has('ail.' + a), a).toBe(true); });
  it('Titan 模块随手写的名字也认得', () => { expect(guessGiant('roar')[0]).toBe('giant.roar'); expect(guessGiant('wingbeat')[0]).toBe('crescendo.wing'); expect(S.has(guessGiant('??')[0])).toBe(true); for (const w of ['iceSpit', 'phase2', 'left-eye', 'tail_slam', 'whirl', 'song']) expect(S.has(guessGiant(w)[0]), w).toBe(true); });
});
describe('鱼线与鱼的声音', () => {
  it('四层随张力交叠，处处有声', () => { for (let t = 0; t <= 1.4; t += 0.02) { const m = lineMix(t); expect(Math.max(...m)).toBeGreaterThan(0.3); for (const v of m) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); } } expect(lineMix(0.1)[0]).toBeGreaterThan(lineMix(0.1)[1]); expect(lineMix(0.6)[1]).toBeGreaterThan(lineMix(0.6)[0]); expect(lineMix(0.6)[2]).toBeLessThan(0.05); expect(lineMix(0.95)[2]).toBeGreaterThan(0.6); expect(lineMix(0.9)[3]).toBe(0); expect(lineMix(1.12)[3]).toBeCloseTo(1); });
  it('鱼线的音连续单调，停在五音附近', () => { for (const r of REGION_LIST) { const k = keyOf(r.mode); let p = lean(k, -12.01); for (let s = -12; s < 22; s += 0.05) { const v = lean(k, s); expect(v).toBeGreaterThanOrEqual(p - 1e-9); expect(v - p).toBeLessThan(0.16); p = v; } for (const s of SCALES[r.mode.scale]) expect(lean(k, s)).toBeCloseTo(s, 6); } });
  it('每种鱼的动机都能唱，都在调内，每种来势各不相同', () => {
    for (const s of SPECIES) { const k = keyOf(REGIONS[s.regions[0]!].mode), e = motifEvents(s.motif, k); expect(e.length, s.id).toBeGreaterThan(1); expect(TIMBRE[s.motif.timbre ?? 'pluck']).toBeTruthy(); const pcs = SCALES[k.scale]; for (const x of e) expect(pcs).toContain(((x.semi % 12) + 12) % 12); expect(e[e.length - 1]!.t + e[e.length - 1]!.d, s.id + ' 太长').toBeLessThan(13); }
    const g = Object.keys(TECH_INFO).map((t) => JSON.stringify(GESTURE[t as keyof typeof GESTURE])); expect(new Set(g).size).toBe(16);
  });
  it('滑入从该来的方向来，最后落在本音', () => { const f = bend('^', 1)!, v = bend('v', 1)!; expect(f(0)).toBeLessThan(-1.5); expect(v(0)).toBeGreaterThan(1.5); expect(Math.abs(f(0.5))).toBeLessThan(0.01); expect(bend('', 1)).toBeNull(); expect(bend('_', 1)!(1)).toBeLessThan(-5); });
  it('五音落在主音上方一个八度内', () => { for (const r of REGION_LIST) { const k = keyOf(r.mode); expect(k.tonic % 12).toBe(r.mode.root % 12); for (let n = 0; n < 5; n++) expect(degMidi(k, n) - k.tonic).toBe(SCALES[r.mode.scale][n]); } });
});
describe('环境与入口', () => {
  it('浪、风、雨、水下各归各位', () => { const e = (o: Partial<EnvState> = {}) => ({ ...plainEnv('sunny'), ...o }), o = { speed: 0, under: 0, shore: 0, wave: 0.4 }; expect(bedMix(e(), { ...o, wave: 3 }).sea).toBeGreaterThan(bedMix(e(), o).sea); expect(bedMix(e(), { ...o, shore: 1 }).shore).toBeGreaterThan(0.2); expect(bedMix(e(), o).shore).toBe(0); expect(bedMix(e({ rain: 1 }), o).rain).toBeGreaterThan(0.5); expect(bedMix(e({ wind: 24 }), o).wind).toBeGreaterThan(bedMix(e({ wind: 4 }), o).wind * 3); const u = bedMix(e({ wind: 20 }), { ...o, under: 1 }); expect(u.under).toBeGreaterThan(0.8); expect(u.wind).toBe(0); expect(bedMix(e(), o).under).toBe(0); expect(bedMix(e({ slot: 'night' }), { ...o, shore: 1 }).night).toBeGreaterThan(0.3); for (const r of REGION_LIST) for (const v of Object.values(bedMix({ ...plainEnv(r.id), rain: 1, wind: 30 }, { speed: 20, under: 0.5, shore: 1, wave: 5 }))) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1.25); } });
  it('港口有人声，船动了才有引擎，下水就远了', () => { const e = plainEnv('sunny'), o = { speed: 0, under: 0, shore: 1, wave: 0.4 }; expect(bedMix(e, o).crowd).toBe(0); expect(bedMix(e, o, 1).crowd).toBeGreaterThan(0.3); expect(bedMix(e, { ...o, under: 1 }, 1).crowd).toBeLessThan(0.1); expect(bedMix(e, o).engine).toBe(0); expect(bedMix(e, { ...o, speed: 12 }).engine).toBeGreaterThan(bedMix(e, { ...o, speed: 3 }).engine); expect(bedMix(e, { ...o, speed: 12, under: 1 }).engine).toBeLessThan(bedMix(e, { ...o, speed: 12 }).engine); });
  it('没有浏览器时安静地什么都不做', () => { const a = createAudio(); a.unlock(); a.scene('title'); a.play('ui.tap'); a.note(0); a.line(false); a.setRegion(REGIONS.voltage); a.suspend(); a.resume(); expect(a.ready).toBe(false); expect(a.latency).toBe(0); expect(a.beat?.()).toBeNull(); expect(a.bands?.()).toEqual([0, 0, 0, 0]); a.calm?.(true); });
});
