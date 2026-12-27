// 命令行试渲：node dev/audio.cli.mjs <曲目id|场景|all> [--sec=36] [--part=v|c|d] [--stage=3] [--wav] [--story] [--check] [--stems]
// --stems 逐声部独奏，量各自比全奏低多少（带 * 的是主旋律）。--sfx [前缀] 逐个量音效。
// --check 只做谱面体检（避音、强拍和弦音比例、音域），不出声。--story 按一场钓鱼的剧情走：航行→抛竿→咬钩→三段→BREAK→起鱼。
import { mkdirSync, writeFileSync } from 'node:fs';
import { Offline, Buf } from './audio.offline';
import { analyse, loudness, spectrum } from './audio.measure';
import { REGIONS, REGION_LIST } from '../src/data/regions';
import { Bank } from '../src/audio/bank';
import { Core } from '../src/audio/core';
import { ALL_TRACKS, FX_SET, needs } from '../src/audio/music';
import { INST } from '../src/audio/dsp/specs';
import { compile, chordAt, type Part, type Track } from '../src/audio/score/build';
import { keyOf } from '../src/audio/theory';
(globalThis as { AudioBuffer?: unknown }).AudioBuffer = Buf;
const arg = process.argv.slice(2), flag = (k: string, d = '') => { const a = arg.find((x) => x.startsWith('--' + k)); return a ? a.split('=')[1] ?? '1' : d; }, ids = arg.filter((x) => !x.startsWith('--'));
const regionOf = (t: Track) => REGION_LIST.find((r) => t.id === r.id || t.id.endsWith('.' + r.id)) ?? REGIONS.sunny;
/** 真峰值：四倍过采样 */
function truePeak(x: Float32Array) { let m = 0; const S = [0.25, 0.5, 0.75].map((f) => Array.from({ length: 16 }, (_, k) => { const u = k - 7 - f; return (u === 0 ? 1 : Math.sin(Math.PI * u) / (Math.PI * u)) * (0.5 + 0.5 * Math.cos(Math.PI * u / 8.5)); })); for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]!); if (a > m) m = a; if (a > 0.6 && i > 8 && i < x.length - 9) for (const s of S) { let y = 0; for (let k = 0; k < 16; k++) y += x[i + k - 7]! * s[k]!; if (Math.abs(y) > m) m = Math.abs(y); } } return 20 * Math.log10(m + 1e-9); }
/** 五段能量占比（分贝，相对总能量）：<60 60-200 200-800 800-4k >4k */
function bands(x: Float32Array, sr: number) { const N = 4096, e = [0, 0, 0, 0, 0]; for (let at = 0; at + N < x.length; at += N * 2) { const S = spectrum(x, at, N); for (let k = 1; k < N / 2; k++) { const f = k * sr / N; e[f < 60 ? 0 : f < 200 ? 1 : f < 800 ? 2 : f < 4000 ? 3 : 4]! += S[k]! * S[k]!; } } const T = e.reduce((a, b) => a + b, 1e-12); return e.map((v) => (10 * Math.log10(v / T + 1e-9)).toFixed(0).padStart(4)).join(''); }
/** 起音密度：谱通量峰值，每秒个数 */
function onsets(x: Float32Array, sr: number) { const N = 1024; let p: Float32Array | null = null; const fl: number[] = []; for (let at = 0; at + N < x.length; at += 512) { const S = spectrum(x, at, N); let f = 0; if (p) for (let k = 2; k < N / 2; k++) f += Math.max(0, Math.sqrt(S[k]!) - Math.sqrt(p[k]!)); fl.push(f); p = S; } let n = 0; for (let i = 6; i < fl.length - 6; i++) { const w = fl.slice(i - 6, i + 7), m = w.reduce((a, b) => a + b) / 13; if (fl[i]! === Math.max(...w) && fl[i]! > m * 1.5 + 0.02) n++; } return n / (x.length / sr); }
function wav(path: string, L: Float32Array, R: Float32Array, sr: number) { const n = L.length, b = Buffer.alloc(44 + n * 4); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40); for (let i = 0; i < n; i++) { b.writeInt16LE(Math.max(-1, Math.min(1, L[i]!)) * 32767 | 0, 44 + i * 4); b.writeInt16LE(Math.max(-1, Math.min(1, R[i]!)) * 32767 | 0, 46 + i * 4); } writeFileSync(path, b); }
export function render(t: Track, o: { sec: number; part?: Part; stage?: 1 | 2 | 3; story?: boolean }) {
  const sr = 44100, off = new Offline(sr), r = regionOf(t), bank = new Bank(false); bank.fill(['ir@' + sr, ...needs(t), ...FX_SET, 'inst:saw', 'inst:b808', 'inst:mar', 'inst:plk']); const core = new Core(off as unknown as BaseAudioContext, bank, r); core.volumes({ master: 1, music: 1, sfx: 1, ambient: 1 }, 0); const scene = sceneOf(t, o.part ?? 'v'); core.scene(scene, 0.1); const M = core.music; const ev: [number, () => void][] = [];
  if (o.story) ev.push([0, () => { M.speed = 0.9; M.apply(0.1); }], [9, () => { M.speed = 0; M.apply(0.5); M.cast(true); }], [14, () => core.scene('fight')], [14.1, () => M.tension(0.55)], [21, () => M.set({ stage: 2 })], [27, () => M.set({ stage: 3 })], [31, () => M.tension(1.05)], [33, () => { M.tension(0.6); M.set({ broken: true }); }], [40, () => M.set({ broken: false })], [44, () => M.resolve(true)], [45, () => core.scene('sail')]);
  else { M.speed = 0.6; if (scene === 'lord' || scene === 'giant' || scene === 'atlas' || scene === 'crescendo') { if (o.part !== 'v') { M.cur!.intro = false; M.cur!.si = M.cur!.first(o.part ?? 'c'); M.apply(0.01); } } if (o.part === 'c') ev.push([0.05, () => M.set({ stage: o.stage ?? 3 })]); if (o.part === 'd' ) ev.push([1.5, () => M.set({ broken: true })]); }
  const out = off.render(o.sec, 0.05, (tm) => { while (ev.length && ev[0]![0] <= tm) ev.shift()![1](); core.pump(0.4); }); return { ...out, peakVoices: core.g.peakVoices };
}
const sceneOf = (t: Track, p: Part) => (t.id === 'title' || t.id === 'home' || t.id === 'harbor' || t.id === 'afterparty' || t.id === 'ending' ? t.id : t.id === 'freestyle' ? 'expedition' : t.id.startsWith('lord') ? 'lord' : t.id === 'titan.hush' ? 'atlas' : t.id === 'titan.skysea' ? 'crescendo' : t.id.startsWith('titan') ? 'giant' : p === 'v' ? 'sail' : 'fight') as Parameters<Core['scene']>[0];
/** 谱面体检：避音（高出和弦音半音的长音）、强拍落和弦音的比例、音域越界 */
export function check(t: Track, say = true) {
  const key = t.key ?? keyOf(regionOf(t).mode).tonic, bad: string[] = []; let strong = 0, hit = 0; compile(t, key).forEach((s, si) => { for (const e of s.ev) { const c = t.ch[e.c]!; if (!c.i || !e.m.length) continue; const R = INST[c.i].midis as number[]; for (const m of e.m) if (m < R[0]! - 9 || m > R[R.length - 1]! + 9) bad.push(`§${si} ${e.c} 音域 ${m}`); if (!['mel', 'hi', 'top'].includes(c.l) || e.m.length > 1) continue; const ch = chordAt(s.ch, e.t), tones = ch.t.slice(0, 4).map((x) => (((key + ch.root + x) % 12) + 12) % 12), p = ((e.m[0]! % 12) + 12) % 12, bar = Math.floor(e.t / 4) + 1; if (Math.abs(e.t % 2) < 0.01) { strong++; if (tones.includes(p) || ((key + ch.root + ch.t[4]) % 12 + 12) % 12 === p) hit++; } if (e.d >= 0.75 && !tones.includes(p) && tones.some((x) => (x + 1) % 12 === p)) bad.push(`§${si} ${e.c} 第${bar}小节 ${(e.t % 4) + 1}拍 避音 ${p} d=${e.d}`); } });
  const uniq = [...new Set(bad)]; if (say) console.log(t.id.padEnd(16), `强拍和弦音 ${(100 * hit / Math.max(1, strong)).toFixed(0)}%`, uniq.length ? '\n   ' + uniq.slice(0, 14).join('\n   ') : ''); return { ratio: hit / Math.max(1, strong), bad: uniq };
}
/** 逐个量音效：峰值与四百毫秒最响一段，缺采样也报 */
async function sfxs(only: string[]) {
  const { SFX_IDS } = await import('../src/audio/ids'), { recipeOf } = await import('../src/audio/sfx'), sr = 44100, rows: string[] = []; const bank = new Bank(false); bank.fill(['ir@' + sr]);
  for (const id of SFX_IDS) { if (only.length && !only.some((o) => id.startsWith(o))) continue; const rec = recipeOf(id) ?? []; bank.fill(rec.flatMap((r) => (r.s ? [r.s] : ['inst:' + r.i]))); const off = new Offline(sr), core = new Core(off as unknown as BaseAudioContext, bank, REGIONS.sunny); core.volumes({ master: 1, music: 1, sfx: 1, ambient: 1 }, 0); let done = false; const a = off.render(2.6, 0.05, () => { if (!done) { done = true; core.play(id); } }); let pk = 0, best = 0, e = 0; const w = Math.floor(sr * 0.2); for (let i = 0; i < a.L.length; i++) { const x = a.L[i]!, y = a.R[i]!; pk = Math.max(pk, Math.abs(x), Math.abs(y)); e += x * x + y * y; if (i >= w) { const p = a.L[i - w]!, q = a.R[i - w]!; e -= p * p + q * q; } if (e > best) best = e; } const miss = rec.filter((r) => r.s && !bank.one(r.s)).map((r) => r.s); rows.push(`${id.padEnd(26)} 峰 ${(20 * Math.log10(pk + 1e-9)).toFixed(1).padStart(6)}  响 ${(10 * Math.log10(best / w / 2 + 1e-9)).toFixed(1).padStart(6)}${miss.length ? '  缺 ' + miss.join() : ''}`); }
  console.log(rows.join('\n'));
}
export async function main() {
  if (flag('sfx')) { await sfxs(ids); return; }
  const list = ALL_TRACKS.filter((t) => ids.includes('all') || ids.includes(t.id));
  for (const t of list) {
    if (flag('check')) { check(t); continue; }
    if (flag('stems')) { const sec = Number(flag('sec', '11')), p = (flag('part') || (t.full ? 'v' : 'c')) as Part, all = Object.entries(t.ch), lu = () => { const a = render(t, { sec, part: p, stage: 3 }), c = Math.floor(2 * a.sr); return loudness({ L: a.L.subarray(c), R: a.R.subarray(c), sr: a.sr }).lufs; }, full = lu(), o: string[] = []; for (const [n, c] of all) { for (const [m, d] of all) if (m !== n) d.g -= 100; const v = lu(); for (const [m, d] of all) if (m !== n) d.g += 100; void c; o.push(`${n}${c.l === 'mel' ? '*' : ''} ${v < -60 ? '–' : (v - full).toFixed(0)}`); } console.log(`${t.id.padEnd(15)}${p} ${full.toFixed(1)}  ${o.join('  ')}`); continue; }
    const story = !!flag('story'), parts = story || t.full ? ['v'] : flag('part') ? [flag('part')] : ['v', 'c', 'd'];
    for (const p of parts as Part[]) { const t0 = Date.now(), a = render(t, { sec: Number(flag('sec', '24')), part: p, stage: Number(flag('stage', '3')) as 3, story }), s = analyse(a), cut = Math.floor(3 * a.sr), L = a.L.subarray(cut), R = a.R.subarray(cut), l = loudness({ L, R, sr: a.sr }); console.log(`${t.id.padEnd(15)}${p} ${l.lufs.toFixed(1)} LUFS 真峰 ${Math.max(truePeak(a.L), truePeak(a.R)).toFixed(1)} 削 ${s.clips} 谱${bands(L, a.sr)} 起音 ${onsets(L, a.sr).toFixed(1)}/s 宽 ${s.width.toFixed(2)} 静 ${(s.silent * 100).toFixed(0)}% 复音 ${a.peakVoices} (${((Date.now() - t0) / 1000).toFixed(0)}s)`); if (story || flag('env')) { const w = a.sr, o: string[] = []; for (let i = 0; i + w <= a.L.length; i += w) { let e = 0; for (let k = i; k < i + w; k++) e += a.L[k]! * a.L[k]! + a.R[k]! * a.R[k]!; o.push((10 * Math.log10(e / w / 2 + 1e-9)).toFixed(0)); } console.log('   逐秒 ' + o.join(' ')); } if (flag('wav')) { mkdirSync('.shots/audio', { recursive: true }); wav(`.shots/audio/${t.id}${story ? '.story' : parts.length > 1 ? '.' + p : ''}.wav`, a.L, a.R, a.sr); } }
  }
}
