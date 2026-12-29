// 全部一次性音效：gen(rng, 变体号) → Float32Array。lv 是配平后的响度(dB)，数值越大越响。
// 音乐性的提示音统一落在 F 大调 / D 小调五声音阶里，和任何一首背景曲同时响都不打架。
import {
  buf, SR, perc, hump, line, slide, ring, hiss, tone, voice, filt, peak, drive, fade, room, mtof, dc, level, trim,
} from './dsp.js';
import { INST, nearest, rawSample } from './synth.js';
import { pitch } from './music.js';
import { makeRng } from '../core/util.js';
import { sfx as chaseSfx } from '../heist/chase/stageSound.js';
import { sfx as kitSfx } from './sfxKit.js';
import { sfx as streetSfx } from './sfxStreet.js';
import { sfx as specialSfx } from './sfxSpecial.js';
import { sfx as storySfx } from './sfxStory.js';
import { sfx as relicSfx } from './sfxRelic.js';
import { sfx as bumpSfx } from './sfxBump.js';

export const SFX = {};
/** n 变体数 / gap 同名最小间隔 / poly 同名最大同时数 / room 混响档 0~2 / jit 音高随机 / duck [压低到, 秒] / seq 变体按顺序轮换 */
const def = (name, lv, gen, o) => { SFX[name] = { lv, gen, n: 1, gap: 0.04, poly: 4, room: 0, jit: 0, ...o }; };

// ---------- 可复用的材质零件 ----------
/** 用配乐乐器演奏一个音，叠进 out */
function play(out, inst, note, t, dur, g = 1) {
  const m = typeof note === 'string' ? pitch(note) : note, k = nearest(inst, m), rate = 2 ** ((m - k) / 12), src = rawSample(inst, k);
  const n = Math.min(Math.floor((src.length - 2) / rate), Math.ceil((dur + INST[inst].rel * 5) * SR)), i0 = Math.round(t * SR), off = dur * SR, rk = Math.exp(-1 / (INST[inst].rel * SR));
  let e = g * 6;
  for (let i = 0; i < n && i0 + i < out.length; i++) { const x = i * rate, j = x | 0; if (i > off) e *= rk; out[i0 + i] += (src[j] + (src[j + 1] - src[j]) * (x - j)) * e; }
}
const chordOf = (out, inst, notes, t, dur, g = 1) => notes.split(' ').forEach((n, i) => play(out, inst, n, t + i * 0.006, dur, g / 1.8));
/** 一枚硬币的清脆碰响 */
const coin = (x, t, r, g) => { const f = 2500 + r() * 2300; ring(x, t, [[f, 0.5, 0.07 + r() * 0.1], [f * 1.48, 0.35, 0.06], [f * 2.11, 0.16, 0.04]], g, 0.0004); };
const coins = (x, t, n, spread, g, r) => { for (let i = 0; i < n; i++) { const k = r(); coin(x, t + spread * k * k, r, g * (0.35 + r() * 0.65) * (1 - k * 0.7)); } };
/** 碎玻璃 */
const shards = (x, t, n, spread, g, r) => { for (let i = 0; i < n; i++) { const k = r() ** 1.8, f = 1700 + r() ** 1.5 * 5200; ring(x, t + spread * k, [[f, 0.5, 0.05 + r() * 0.13], [f * (1.3 + r() * 0.5), 0.3, 0.05], [f * 2.3, 0.1, 0.03]], g * (0.3 + r() * 0.7) * (1 - k * 0.75), 0.0003); } };
/** 闷响：低频下坠 + 中频"磕"声（手机小喇叭靠它才听得见） + 噪声 */
const thud = (x, t, r, { f = 90, d = 0.18, g = 0.8, nz = 0.5, nf = 420 } = {}) => {
  tone(x, t, d * 1.2, { f: slide(f * 1.9, f, 0.018), env: perc(0.0015, d), g: g * 0.8 });
  ring(x, t, [[f * 2.9, 0.42, d * 0.45], [f * 4.7, 0.24, d * 0.3], [f * 7.6, 0.13, d * 0.18]], g, 0.0008);
  hiss(x, t, d * 0.8, { f: nf * 2.1, q: 0.5, type: 'lp', env: perc(0.0012, d * 0.55), g: nz * 1.3, rng: r });
};
/** 纸张 */
const paper = (x, t, d, r, { f = 3900, g = 0.7, up = 1.25 } = {}) => {
  hiss(x, t, d, { f: (s) => f * (1 + (up - 1) * (s / d)), q: 0.75, env: line([0, 0], [0.004, 1], [d * 0.3, 0.55], [d * 0.55, 0.65], [d, 0]), g, rng: r, rough: 0.75, grain: 0.0014 });
  hiss(x, t, d * 0.7, { f: f * 0.38, q: 0.8, env: perc(0.003, d * 0.8), g: g * 0.5, rng: r, rough: 0.5 });
};
/** 粘滑摩擦（吱呀）：一串脉冲激发共鸣 */
const creak = (x, t, d, r, { rate = () => 80, modes, g = 0.5, env = hump(0.04, d - 0.12, 0.08) }) => {
  for (let s = 0; s < d;) { const k = env(s); ring(x, t + s, modes, g * k * (0.6 + r() * 0.6), 0.0006); s += (1 / rate(s)) * (0.85 + r() * 0.3); }
};
const whooshy = (x, t, d, r, f0, f1, f2, g, q = 1.1) => hiss(x, t, d, { f: line([0, f0], [d * 0.45, f1], [d, f2]), q, env: hump(d * 0.42, 0.01, d * 0.55), g, rng: r });
/** 金条：矩形棒的弯曲模态 1 : 2.756 : 5.404，低频"沉"、高频"脆" */
const goldBar = (x, t, r, f, g = 1) => {
  ring(x, t, [[f, 0.55, 0.42], [f * 1.006, 0.32, 0.36], [f * 2.756, 0.27, 0.2], [f * 5.404, 0.07, 0.07], [f * 0.413, 0.5, 0.09], [f * 0.247, 0.55, 0.07]], g, 0.0004);
  hiss(x, t, 0.012, { f: 3000, q: 0.7, env: perc(0.0004, 0.008), g: g * 0.35, rng: r });
};
const metal = (x, t, r, f, n, d, g, atk = 0.0005) => { const p = []; for (let i = 0; i < n; i++) p.push([f * (1 + i * 0.61 + r() * 0.5), 0.6 / (1 + i * 0.45), d * (0.45 + r() * 0.6) / (1 + i * 0.12)]); ring(x, t, p, g, atk); };
const bell = (x, t, f, g, d = 0.8) => ring(x, t, [[f, 0.7, d], [f * 1.004, 0.35, d * 0.85], [f * 2.76, 0.22, d * 0.35], [f * 5.4, 0.05, d * 0.12]], g, 0.0005);
/** 橡胶尖啸 */
const squeal = (x, t, d, r, f, g, env) => {
  let w = 0; const wob = () => (w += (r() * 2 - 1) * 14 - w * 0.05);
  tone(x, t, d, { f: (s) => f(s) + wob(), wave: 'saw', env, g: g * 0.35 });
  tone(x, t, d, { f: (s) => f(s) * 1.51 + wob(), wave: 'saw', env, g: g * 0.16 });
  hiss(x, t, d, { f, q: 3.2, env, g: g * 0.8, rng: r });
};

// ==================== 界面 ====================
def('click', -28, (r) => { const x = buf(0.075); ring(x, 0, [[1380, 0.5, 0.03], [2260, 0.26, 0.018], [560, 0.6, 0.04]], 1, 0.0005); hiss(x, 0, 0.008, { f: 2800, env: perc(0.0004, 0.006), g: 0.25, rng: r }); return x; }, { poly: 3 });
def('hover', -39, (r) => { const x = buf(0.04); ring(x, 0, [[1850, 0.5, 0.02], [2900, 0.2, 0.012]], 1, 0.0008); return x; }, { poly: 2, jit: 0.03, gap: 0.05 });
def('tab', -30, (r) => { const x = buf(0.12); paper(x, 0, 0.07, r, { f: 2700, g: 0.6 }); ring(x, 0.045, [[980, 0.5, 0.035], [1700, 0.3, 0.02]], 0.8); return x; }, { poly: 2 });
def('open', -28, (r) => { const x = buf(0.26); whooshy(x, 0, 0.17, r, 420, 1500, 2300, 0.8); thud(x, 0.12, r, { f: 150, d: 0.09, g: 0.5, nz: 0.2 }); ring(x, 0.12, [[1240, 0.3, 0.04]], 0.7); return x; }, { poly: 2 });
def('close', -30, (r) => { const x = buf(0.24); ring(x, 0, [[1100, 0.3, 0.035]], 0.7); whooshy(x, 0.01, 0.16, r, 2100, 1300, 380, 0.8); thud(x, 0.13, r, { f: 118, d: 0.08, g: 0.5, nz: 0.2 }); return x; }, { poly: 2 });
def('buy', -22, (r) => { // 咔—叮！
  const x = buf(0.85);
  metal(x, 0, r, 290, 5, 0.07, 0.7); hiss(x, 0, 0.03, { f: 1700, env: perc(0.0006, 0.022), g: 0.6, rng: r });
  metal(x, 0.055, r, 420, 4, 0.05, 0.5);
  bell(x, 0.075, 1396.9, 0.75, 0.7); bell(x, 0.155, 1760, 0.62, 0.62);
  coins(x, 0.18, 5, 0.22, 0.16, r);
  return fade(x, 0.0004, 0.2);
}, { room: 1, poly: 3, gap: 0.06 });
def('deny', -25, (r) => { const x = buf(0.36); for (const [t, f, g] of [[0, 156, 1], [0.115, 130.8, 0.85]]) { ring(x, t, [[f, 0.8, 0.13], [f * 2.02, 0.5, 0.08], [f * 3.9, 0.22, 0.05]], g, 0.0012); hiss(x, t, 0.03, { f: 620, env: perc(0.001, 0.025), g: 0.5 * g, rng: r }); } return x; }, { gap: 0.12, poly: 1 });
def('levelup', -19, (r) => {
  const x = buf(1.9);
  chordOf(x, 'stab', 'C4 F4 A4', 0, 0.07); chordOf(x, 'stab', 'C4 F4 A4', 0.13, 0.07); chordOf(x, 'brass', 'F4 A4 C5 F5', 0.26, 0.75, 1.15);
  ['F5', 'A5', 'C6', 'F6'].forEach((n, i) => play(x, 'vibes', n, 0.3 + i * 0.06, 0.9, 0.55));
  hiss(x, 0.26, 0.9, { f: 5200, q: 0.5, env: perc(0.002, 0.8), g: 0.35, rng: r }); play(x, 'bass', 'F2', 0.26, 0.6, 0.8);
  return fade(x, 0.001, 0.5);
}, { room: 1, poly: 1, gap: 0.3, duck: [0.4, 1.2] });
def('unlock', -20, (r) => {
  const x = buf(1.7);
  metal(x, 0, r, 360, 4, 0.06, 0.7); metal(x, 0.09, r, 240, 5, 0.12, 0.9); thud(x, 0.09, r, { f: 120, d: 0.1, g: 0.5, nz: 0.3 });
  ['F4', 'A4', 'C5', 'G5', 'C6'].forEach((n, i) => play(x, 'vibes', n, 0.2 + i * 0.075, 1, 0.6));
  chordOf(x, 'swell', 'F4 A4 C5', 0.2, 0.75, 0.5);
  return fade(x, 0.001, 0.5);
}, { room: 2, poly: 1, gap: 0.3, duck: [0.5, 1] });
def('achieve', -20, (r) => {
  const x = buf(1.7);
  [['C5', 0], ['F5', 0.09], ['A5', 0.18], ['C6', 0.27], ['F6', 0.36]].forEach(([n, t]) => { play(x, 'vibes', n, t, 1.1, 0.8); bell(x, t, mtof(pitch(n)) * 2, 0.05, 0.4); });
  chordOf(x, 'stab', 'A4 C5 F5', 0.36, 0.22, 0.7); chordOf(x, 'stab', 'A4 C5 F5', 0.56, 0.1, 0.5);
  hiss(x, 0.36, 0.4, { f: 6200, q: 0.7, env: perc(0.002, 0.3), g: 0.2, rng: r });
  return fade(x, 0.001, 0.5);
}, { room: 2, poly: 1, gap: 0.25, duck: [0.5, 1.1] });
def('count', -31, (r, v) => { const x = buf(0.05); hiss(x, 0, 0.026, { f: 2700 + v * 180, q: 0.8, env: perc(0.0008, 0.022), g: 0.8, rng: r, rough: 0.5, grain: 0.001 }); ring(x, 0.001, [[640 + v * 25, 0.4, 0.02], [1500, 0.2, 0.012]], 0.8); return x; }, { n: 4, gap: 0.022, poly: 5, jit: 0.02 });
def('total', -18, (r) => { // 老式收银机：拉杆—双铃—抽屉弹出—硬币
  const x = buf(1.6);
  for (let i = 0; i < 4; i++) metal(x, i * 0.028, r, 330 + i * 22, 4, 0.035, 0.45);
  metal(x, 0.125, r, 210, 6, 0.1, 1); thud(x, 0.125, r, { f: 105, d: 0.12, g: 0.6 });
  bell(x, 0.17, 1396.9, 0.95, 1.1); bell(x, 0.2, 1760, 0.8, 1); bell(x, 0.31, 1396.9, 0.55, 0.9);
  hiss(x, 0.27, 0.2, { f: line([0, 500], [0.2, 1100]), q: 0.8, env: hump(0.07, 0.05, 0.07), g: 0.55, rng: r, rough: 0.4 });
  metal(x, 0.46, r, 185, 6, 0.13, 0.8); coins(x, 0.47, 16, 0.5, 0.28, r);
  return fade(x, 0.0005, 0.4);
}, { room: 1, poly: 1, gap: 0.2, duck: [0.55, 0.8] });
def('bigwin', -16, (r) => {
  const x = buf(4.6);
  for (let i = 0; i < 9; i++) play(x, 'bass', 'D2', i * 0.09, 0.1, 0.18 + i * 0.05);
  chordOf(x, 'swell', 'D4 F4 A4 D5', 0, 0.8, 0.8);
  chordOf(x, 'brass', 'Bb3 D4 F4 Bb4', 0.85, 0.42, 1); chordOf(x, 'brass', 'C4 E4 G4 C5', 1.3, 0.42, 1); chordOf(x, 'brass', 'F4 A4 C5 F5', 1.75, 1.6, 1.25);
  chordOf(x, 'strings', 'F5 A5 C6 F6', 1.75, 2.1, 0.8);
  [['Bb1', 0.85], ['C2', 1.3], ['F2', 1.75]].forEach(([n, t]) => { play(x, 'bass', n, t, 0.8, 1); thud(x, t, r, { f: 72, d: 0.3, g: 0.4, nz: 0.25 }); });
  ['C5', 'F5', 'A5', 'C6', 'F6', 'A6'].forEach((n, i) => play(x, 'vibes', n, 1.8 + i * 0.07, 2, 0.5));
  hiss(x, 1.75, 2.2, { f: 4600, q: 0.5, env: perc(0.004, 1.8), g: 0.5, rng: r }); coins(x, 1.9, 22, 1.4, 0.12, r);
  return fade(x, 0.002, 1);
}, { room: 2, poly: 1, gap: 1, duck: [0.12, 3.6] });

// ==================== 金库 ====================
def('cash', -25, (r) => { const x = buf(0.17), d = 0.1 + r() * 0.025; paper(x, 0, d, r, { f: 3500 + r() * 700 }); tone(x, 0.012, 0.05, { f: slide(260, 170, 0.012), env: perc(0.002, 0.05), g: 0.22 }); return filt(x, 'lp', 9000, 0.6); }, { n: 5, gap: 0.034, poly: 5, jit: 0.02 });
def('gold', -21, (r, v) => { const x = buf(0.6), f = [1175, 1244, 1109, 1210][v]; goldBar(x, 0, r, f); goldBar(x, 0.017 + r() * 0.012, r, f * 1.09, 0.34); thud(x, 0, r, { f: 160, d: 0.07, g: 0.4, nz: 0.2 }); return fade(x, 0.0003, 0.1); }, { n: 4, gap: 0.045, poly: 5, room: 1, jit: 0.008 });
def('goldwobble', -27, (r) => { // 塔在晃：金属互相蹭 + 吱呀
  const x = buf(0.55);
  creak(x, 0, 0.36, r, { rate: line([0, 62], [0.2, 96], [0.36, 58]), modes: [[540, 0.5, 0.022], [905, 0.4, 0.016], [1510, 0.16, 0.01]], g: 0.5 });
  for (let i = 0; i < 4; i++) goldBar(x, 0.03 + i * 0.09 + r() * 0.04, r, 1250 + r() * 260, 0.16 + r() * 0.12);
  return fade(x, 0.001, 0.08);
}, { n: 3, gap: 0.28, poly: 2 });
def('goldfall', -16, (r) => {
  const x = buf(1.15); let t = 0;
  for (let i = 0; i < 6; i++) { const g = [1, 0.8, 0.9, 0.55, 0.6, 0.35][i]; goldBar(x, t, r, 1180 - i * 45 + r() * 120, g); thud(x, t, r, { f: 105 + r() * 30, d: 0.13, g: 0.75 * g, nz: 0.6 }); goldBar(x, t + 0.03 + r() * 0.02, r, 1500, g * 0.25); t += 0.055 + r() * 0.085; }
  return fade(drive(x, 1.2), 0.0004, 0.2);
}, { n: 2, gap: 0.15, poly: 2, room: 1, duck: [0.6, 0.4] });
def('sack', -22, (r) => { const x = buf(0.5); hiss(x, 0, 0.2, { f: 900, q: 0.6, env: hump(0.05, 0.02, 0.13), g: 0.7, rng: r, rough: 0.7, grain: 0.004 }); coins(x, 0.03, 12, 0.26, 0.3, r); thud(x, 0.13, r, { f: 98, d: 0.13, g: 0.6, nz: 0.35 }); return x; }, { n: 2, gap: 0.1, poly: 2 });
def('throw', -22, (r) => { const x = buf(0.5); whooshy(x, 0, 0.34, r, 320, 1150, 480, 1, 1.2); coins(x, 0.04, 6, 0.3, 0.12, r); return x; }, { n: 2, gap: 0.08, poly: 3, jit: 0.04 });
def('hoop', -18, (r) => { // 空心入网 + 小号欢呼
  const x = buf(1.5);
  hiss(x, 0, 0.17, { f: line([0, 2400], [0.17, 4600]), q: 0.8, env: hump(0.03, 0.04, 0.1), g: 0.6, rng: r, rough: 0.6 }); coins(x, 0.05, 14, 0.4, 0.28, r); thud(x, 0.06, r, { f: 110, d: 0.14, g: 0.6 });
  ['C5', 'F5', 'A5', 'C6'].forEach((n, i) => play(x, 'vibes', n, 0.1 + i * 0.055, 0.9, 0.6));
  chordOf(x, 'stab', 'F4 A4 C5', 0.12, 0.08, 0.9); chordOf(x, 'fall', 'A4 C5 F5', 0.3, 0.7, 0.9);
  return fade(x, 0.001, 0.4);
}, { room: 1, poly: 2, gap: 0.2, duck: [0.55, 0.8] });
def('land', -19, (r) => { const x = buf(0.6); thud(x, 0, r, { f: 78, d: 0.2, g: 1, nz: 0.7, nf: 520 }); coins(x, 0.004, 20, 0.3, 0.36, r); hiss(x, 0, 0.12, { f: 1000, env: perc(0.001, 0.09), g: 0.35, rng: r, rough: 0.5 }); return x; }, { n: 2, gap: 0.07, poly: 3 });
def('unload', -23, (r) => { const x = buf(0.3), f = 349.2; ring(x, 0, [[f, 0.9, 0.2], [f * 3.93, 0.28, 0.07], [f * 9.2, 0.06, 0.025], [f * 2, 0.12, 0.1]], 0.8, 0.0008); thud(x, 0, r, { f: 120, d: 0.06, g: 0.35, nz: 0.3 }); paper(x, 0, 0.05, r, { g: 0.18 }); return fade(x, 0.0004, 0.05); }, { n: 2, gap: 0.03, poly: 6 });
def('bagfull', -21, (r) => {
  const x = buf(0.75);
  for (let i = 0, t = 0; i < 26; i++, t += 0.0092 - i * 0.00012) ring(x, t, [[1500 + i * 55, 0.4, 0.012], [2600 + i * 70, 0.25, 0.008]], 0.5 + r() * 0.3, 0.0004);
  hiss(x, 0, 0.24, { f: line([0, 1300], [0.24, 3200]), q: 1.4, env: hump(0.03, 0.17, 0.04), g: 0.35, rng: r, rough: 0.6 });
  play(x, 'pizz', 'F4', 0.27, 0.12, 0.7); play(x, 'pizz', 'C4', 0.37, 0.3, 0.9); thud(x, 0.37, r, { f: 120, d: 0.09, g: 0.35, nz: 0.2 });
  return x;
}, { gap: 0.5, poly: 1 });
def('lockspin', -31, (r) => { const x = buf(0.24); for (let i = 0; i < 5; i++) ring(x, i * 0.04 + r() * 0.004, [[1900 + r() * 200, 0.5, 0.014], [3100, 0.25, 0.009], [760, 0.35, 0.018]], 0.6 + i * 0.09, 0.0004); return x; }, { n: 2, gap: 0.05, poly: 2 });
def('lockhit', -22, (r) => { const x = buf(0.42); metal(x, 0, r, 470, 5, 0.055, 0.9); ring(x, 0, [[205, 0.5, 0.05]], 1, 0.001); hiss(x, 0, 0.014, { f: 2400, env: perc(0.0004, 0.01), g: 0.4, rng: r }); bell(x, 0.008, 880, 0.42, 0.34); return fade(x, 0.0003, 0.08); }, { gap: 0.05, poly: 3, room: 1 });
def('lockfail', -22, (r) => { const x = buf(0.45); metal(x, 0, r, 175, 5, 0.09, 1); thud(x, 0, r, { f: 88, d: 0.12, g: 0.6 }); tone(x, 0.03, 0.34, { f: (t) => 205 - 90 * t + 34 * Math.sin(t * 148) * Math.exp(-t * 6), wave: 'tri', env: perc(0.004, 0.3), g: 0.4 }); ring(x, 0.07, [[610, 0.3, 0.05]], 0.6); return x; }, { gap: 0.1, poly: 2 });
def('lockopen', -19, (r) => {
  const x = buf(1.1);
  hiss(x, 0, 0.12, { f: line([0, 800], [0.12, 1500]), q: 1.2, env: hump(0.03, 0.05, 0.04), g: 0.6, rng: r, rough: 0.5 });
  metal(x, 0.11, r, 230, 7, 0.14, 1); thud(x, 0.11, r, { f: 92, d: 0.15, g: 0.8 });
  creak(x, 0.2, 0.2, r, { rate: line([0, 70], [0.2, 130]), modes: [[720, 0.4, 0.02], [1180, 0.25, 0.014]], g: 0.18 });
  play(x, 'vibes', 'A5', 0.17, 0.7, 0.6); play(x, 'vibes', 'D6', 0.25, 0.8, 0.6);
  return fade(x, 0.0005, 0.3);
}, { room: 1, poly: 2, gap: 0.1 });
def('rare', -18, (r) => {
  const x = buf(2.4);
  ['D5', 'F5', 'A5', 'C6', 'E6', 'A6'].forEach((n, i) => play(x, 'vibes', n, i * 0.065, 1.7, 0.75));
  for (let i = 0; i < 22; i++) ring(x, 0.12 + i * 0.033, [[2300 + i * 175 + r() * 90, 0.3, 0.3], [(2300 + i * 175) * 1.52, 0.12, 0.2]], 0.1 * (1 - i / 34), 0.001);
  chordOf(x, 'strings', 'F5 A5 C6', 0.05, 1.3, 0.55); chordOf(x, 'swell', 'F4 A4 C5 E5', 0, 0.7, 0.45);
  return fade(x, 0.001, 0.9);
}, { room: 2, poly: 1, gap: 0.3, duck: [0.35, 1.5] });
def('cut', -21, (r) => { const x = buf(0.6); tone(x, 0, 0.09, { f: line([0, 260], [0.05, 720], [0.09, 900]), env: hump(0.012, 0.01, 0.06), g: 0.8 }); hiss(x, 0, 0.05, { f: 900, env: perc(0.002, 0.04), g: 0.5, rng: r }); ring(x, 0.05, [[1310, 0.4, 0.4], [2790, 0.2, 0.28], [4450, 0.07, 0.15]], 0.6, 0.0008); return fade(x, 0.001, 0.1); }, { gap: 0.1, poly: 2, room: 1 });
def('smash', -14, (r) => {
  const x = buf(1.3);
  hiss(x, 0, 0.16, { f: 2600, q: 0.4, env: perc(0.0006, 0.13), g: 1.1, rng: r }); thud(x, 0, r, { f: 125, d: 0.14, g: 0.8, nz: 0.6 });
  shards(x, 0.002, 26, 0.16, 0.55, r); shards(x, 0.1, 34, 0.75, 0.4, r); hiss(x, 0.05, 0.55, { f: 5200, q: 0.7, env: perc(0.01, 0.5), g: 0.16, rng: r, rough: 0.85, grain: 0.005 });
  return fade(filt(drive(x, 1.3), 'lp', 8200, 0.6), 0.0004, 0.25);
}, { n: 2, room: 1, poly: 2, gap: 0.12, duck: [0.5, 0.5] });
def('glass', -26, (r) => { const x = buf(0.7); shards(x, 0, 11, 0.4, 0.6, r); return filt(x, 'lp', 7800, 0.6); }, { n: 3, gap: 0.06, poly: 3 });
def('laser', -21, (r) => { // 灼烧的"滋啦"，不用高频蜂鸣
  const x = buf(0.5);
  tone(x, 0, 0.3, { f: (t) => 1150 * Math.exp(-t * 6.5) + 190, wave: 'saw', env: perc(0.002, 0.26), g: 0.28 });
  hiss(x, 0, 0.42, { f: line([0, 2300], [0.42, 900]), q: 0.8, env: perc(0.002, 0.36), g: 0.9, rng: r, rough: 0.95, grain: 0.0035 });
  tone(x, 0, 0.36, { f: 98, wave: 'saw', env: perc(0.004, 0.32), g: 0.3 });
  return fade(filt(x, 'lp', 4300, 0.7), 0.0008, 0.06);
}, { n: 2, gap: 0.15, poly: 2 });
def('camera', -22, (r) => { // 快门两声 + 云台马达 + 警觉的两记低哨
  const x = buf(0.75);
  for (const t of [0, 0.055]) { metal(x, t, r, 780, 4, 0.03, 0.7); hiss(x, t, 0.022, { f: 2600, env: perc(0.0006, 0.018), g: 0.6, rng: r }); }
  tone(x, 0.1, 0.16, { f: line([0, 210], [0.08, 310], [0.16, 250]), wave: 'saw', env: hump(0.03, 0.08, 0.05), g: 0.07 });
  for (const [t, f] of [[0.17, 659], [0.31, 880]]) { tone(x, t, 0.12, { f, env: hump(0.008, 0.06, 0.05), g: 0.36 }); tone(x, t, 0.12, { f: f * 2, env: hump(0.008, 0.05, 0.05), g: 0.07 }); }
  return x;
}, { gap: 0.4, poly: 1, room: 1 });
def('drill', -21, (r) => { const x = buf(0.95); metal(x, 0, r, 300, 5, 0.07, 0.9); thud(x, 0, r, { f: 95, d: 0.1, g: 0.5 }); const f = (t) => 42 + 98 * (1 - Math.exp(-t / 0.2)); tone(x, 0.08, 0.84, { f, wave: 'saw', env: hump(0.12, 0.42, 0.3), g: 0.4 }); tone(x, 0.08, 0.84, { f: (t) => f(t) * 4.02, wave: 'sqr', env: hump(0.2, 0.34, 0.3), g: 0.1 }); hiss(x, 0.1, 0.8, { f: 1500, env: hump(0.3, 0.2, 0.3), g: 0.25, rng: r, rough: 0.5 }); return filt(x, 'lp', 3600, 0.7); }, { gap: 0.3, poly: 1 });
def('pickup', -27, (r, v) => { const x = buf(0.16); tone(x, 0, 0.09, { f: line([0, 350 + v * 20], [0.07, 640 + v * 30]), env: hump(0.006, 0.02, 0.06), g: 0.6 }); ring(x, 0.03, [[1318, 0.16, 0.08]], 0.8, 0.002); paper(x, 0, 0.05, r, { f: 3000, g: 0.3 }); return x; }, { n: 2, gap: 0.04, poly: 4, jit: 0.03 });
def('drop', -23, (r) => { const x = buf(0.26); thud(x, 0, r, { f: 108, d: 0.13, g: 0.8, nz: 0.6 }); hiss(x, 0.01, 0.09, { f: 1300, env: perc(0.002, 0.07), g: 0.25, rng: r, rough: 0.6 }); return x; }, { n: 2, gap: 0.06, poly: 3, jit: 0.04 });
def('bump', -21, (r) => { const x = buf(0.32); thud(x, 0, r, { f: 86, d: 0.13, g: 0.9, nz: 0.7, nf: 600 }); metal(x, 0.004, r, 250, 4, 0.07, 0.25); return x; }, { n: 3, gap: 0.14, poly: 2, jit: 0.04 });
def('kick', -16, (r) => { const x = buf(0.6); thud(x, 0, r, { f: 82, d: 0.16, g: 1, nz: 0.8, nf: 700 }); ring(x, 0.002, [[212, 0.6, 0.22], [437, 0.5, 0.26], [873, 0.32, 0.2], [1490, 0.17, 0.13], [2310, 0.08, 0.08]], 0.85, 0.0006); for (let i = 0; i < 4; i++) metal(x, 0.09 + i * 0.045 + r() * 0.02, r, 900, 3, 0.05, 0.12); return fade(drive(x, 1.4), 0.0004, 0.1); }, { gap: 0.12, poly: 2, room: 1 });
def('winchjam', -18, (r) => {
  const x = buf(0.95);
  creak(x, 0, 0.42, r, { rate: line([0, 190], [0.25, 105], [0.42, 48]), modes: [[430, 0.5, 0.03], [790, 0.45, 0.022], [1340, 0.24, 0.014], [2150, 0.08, 0.008]], g: 0.5 });
  metal(x, 0.42, r, 160, 7, 0.24, 1.1); thud(x, 0.42, r, { f: 74, d: 0.2, g: 1 }); metal(x, 0.56, r, 320, 4, 0.08, 0.3);
  return fade(drive(x, 1.2), 0.001, 0.2);
}, { gap: 0.4, poly: 1, room: 1 });
def('hook', -19, (r) => { const x = buf(0.9); ring(x, 0, [[655, 0.55, 0.3], [1122, 0.4, 0.26], [1874, 0.26, 0.18], [2960, 0.1, 0.1], [318, 0.4, 0.12]], 0.9, 0.0005); thud(x, 0, r, { f: 130, d: 0.08, g: 0.5 }); ring(x, 0.06, [[702, 0.4, 0.24], [1190, 0.3, 0.2]], 0.5); for (let i = 0; i < 7; i++) metal(x, 0.12 + i * 0.05 + r() * 0.02, r, 1150 + r() * 300, 3, 0.05, 0.17 * (1 - i / 9)); return fade(x, 0.0004, 0.15); }, { gap: 0.2, poly: 2, room: 1 });
def('flash', -12.5, (r) => {
  const x = buf(1.7);
  hiss(x, 0, 0.6, { f: line([0, 3800], [0.12, 1600], [0.6, 500]), q: 0.4, type: 'lp', env: perc(0.0006, 0.42), g: 1.5, rng: r }); tone(x, 0, 0.4, { f: slide(190, 46, 0.05), env: perc(0.001, 0.36), g: 1.1 });
  drive(x, 2.2);
  tone(x, 0.05, 1.6, { f: 2350, env: hump(0.12, 0.2, 1.25), g: 0.028 }); // 耳鸣，极轻
  return fade(x, 0.0004, 0.3);
}, { gap: 0.2, poly: 1, room: 2, duck: [0.12, 1.1] });
def('grabbed', -16, (r) => { const x = buf(0.9); hiss(x, 0, 0.13, { f: 1500, q: 0.6, env: hump(0.02, 0.03, 0.08), g: 0.8, rng: r, rough: 0.8, grain: 0.004 }); thud(x, 0.06, r, { f: 80, d: 0.17, g: 1 }); chordOf(x, 'stab', 'D3 G#3 C4 F4', 0.07, 0.32, 1.3); play(x, 'bass', 'D2', 0.07, 0.4, 0.8); return fade(x, 0.001, 0.2); }, { gap: 0.4, poly: 1, room: 1, duck: [0.4, 0.6] });
def('breakfree', -18, (r) => { const x = buf(1); whooshy(x, 0, 0.22, r, 500, 2100, 1100, 0.9); hiss(x, 0.13, 0.04, { f: 2300, env: perc(0.0006, 0.03), g: 0.9, rng: r }); thud(x, 0.13, r, { f: 130, d: 0.09, g: 0.6 }); ['A4', 'C5', 'D5'].forEach((n, i) => play(x, 'pizz', n, 0.15 + i * 0.06, 0.2, 0.7)); chordOf(x, 'stab', 'A4 D5 F5', 0.34, 0.14, 0.9); return fade(x, 0.001, 0.2); }, { gap: 0.4, poly: 1, room: 1 });
/** 保安喊话：共振峰合成的"站住！""嘿！""别跑！" */
def('guardshout', -18, (r, v) => {
  const k = [1, 1.12, 0.9, 1.05][v];
  const p = (hz) => hz * k;
  const S = [
    [[0.05, p(235), 420, 1700, 2600, 0, 1, 3000], [0.05, p(262), 700, 1500, 2500, 1, 0.12, 3000], [0.15, p(225), 860, 1380, 2500, 1, 0.05, 2500], [0.07, p(150), 380, 1500, 2400, 0.55, 0, 2500], [0.03, p(150), 350, 1300, 2400, 0, 0, 3000], [0.045, p(240), 360, 1500, 2500, 0, 1, 3100], [0.08, p(252), 400, 900, 2300, 1, 0.08, 2500], [0.2, p(150), 370, 720, 2250, 0.85, 0.03, 2500]],
    [[0.06, p(190), 520, 1700, 2500, 0.05, 0.9, 1500], [0.09, p(265), 620, 1750, 2550, 1, 0.12, 2000], [0.13, p(235), 480, 2000, 2700, 1, 0.04, 2500], [0.14, p(165), 330, 2200, 2900, 0.7, 0.02, 2500]],
    [[0.02, p(200), 300, 1800, 2500, 0.2, 0.6, 900], [0.07, p(230), 420, 2050, 2650, 1, 0.05, 2500], [0.09, p(265), 560, 1800, 2550, 1, 0.03, 2500], [0.035, p(200), 350, 1300, 2300, 0.05, 0.1, 1400], [0.03, p(240), 500, 1300, 2300, 0.1, 1, 1500], [0.13, p(272), 860, 1260, 2500, 1, 0.08, 2500], [0.17, p(168), 560, 900, 2350, 0.8, 0.03, 2500]],
    [[0.05, p(210), 520, 1700, 2500, 0.05, 0.9, 1500], [0.08, p(290), 640, 1750, 2550, 1, 0.14, 2000], [0.17, p(200), 340, 2200, 2900, 0.8, 0.03, 2500]],
  ][v];
  const x = voice(S, r);
  return fade(peak(filt(drive(x, 1.8), 'lp', 4600, 0.7), 1500, 1, 1.4), 0.002, 0.05);
}, { n: 4, gap: 0.5, poly: 2, room: 2, jit: 0.04 });
export const alarmBell = (x, t, d, r, g) => { // 电磁锤敲击的老式银行警铃
  for (let s = 0; s < d; s += 0.0415) ring(x, t + s, [[1245, 0.42, 0.22], [1262, 0.25, 0.2], [2140, 0.2, 0.12], [3170, 0.1, 0.07], [622, 0.18, 0.08]], g * (0.88 + r() * 0.24) * (s < 0.05 ? 1.1 : 1), 0.0006);
};
def('alarm', -16, (r) => { const x = buf(1.9); alarmBell(x, 0, 1.35, r, 0.5); return fade(filt(x, 'lp', 5200, 0.7), 0.001, 0.4); }, { gap: 0.8, poly: 1, room: 2, duck: [0.35, 1.2] });
def('doorbang', -12.5, (r) => {
  const x = buf(1.7);
  thud(x, 0, r, { f: 52, d: 0.5, g: 1.2, nz: 1, nf: 500 }); hiss(x, 0, 0.3, { f: 1300, q: 0.4, env: perc(0.0008, 0.2), g: 0.9, rng: r });
  metal(x, 0.002, r, 96, 11, 0.75, 1, 0.001); metal(x, 0.13, r, 140, 8, 0.4, 0.5); thud(x, 0.14, r, { f: 66, d: 0.25, g: 0.6 }); for (let i = 0; i < 7; i++) metal(x, 0.22 + r() * 0.5, r, 420 + r() * 500, 4, 0.09, 0.12);
  return fade(drive(x, 1.9), 0.0006, 0.5);
}, { gap: 0.3, poly: 1, room: 2, duck: [0.25, 1] });
def('tick', -25, (r, v) => { const x = buf(0.12), f = v ? 1180 : 1560; ring(x, 0, [[f, 0.6, 0.035], [f * 1.83, 0.3, 0.02], [f * 0.36, 0.5, 0.05]], 1, 0.0004); hiss(x, 0, 0.006, { f: 3200, env: perc(0.0003, 0.005), g: 0.3, rng: r }); return room(x, 0.3, 0.8); }, { n: 2, seq: 1, gap: 0.08, poly: 2 });
def('heartbeat', -18, (r) => { const x = buf(0.6); for (const [t, f, g] of [[0, 58, 1], [0.21, 68, 0.72]]) { tone(x, t, 0.22, { f: slide(f * 1.7, f, 0.02), env: perc(0.006, 0.19), g }); ring(x, t, [[f * 2.6, 0.5, 0.11], [f * 4.2, 0.3, 0.07]], g, 0.003); hiss(x, t, 0.05, { f: 420, type: 'lp', env: perc(0.003, 0.05), g: 0.6 * g, rng: r }); } return fade(filt(drive(x, 3.2), 'lp', 700, 0.7), 0.002, 0.05); }, { gap: 0.25, poly: 2 });
def('step', -35, (r) => { const x = buf(0.13); tone(x, 0, 0.05, { f: slide(170 + r() * 40, 88, 0.01), env: perc(0.0015, 0.045), g: 0.5 }); hiss(x, 0, 0.05, { f: 700 + r() * 250, q: 0.7, env: perc(0.0015, 0.04), g: 0.7, rng: r }); hiss(x, 0.035 + r() * 0.015, 0.05, { f: 2100 + r() * 500, q: 0.8, env: perc(0.004, 0.035), g: 0.18, rng: r }); return x; }, { n: 6, gap: 0.07, poly: 4, jit: 0.05 });
def('board', -18, (r) => { const x = buf(0.85); metal(x, 0, r, 520, 4, 0.05, 0.6); hiss(x, 0.05, 0.27, { f: line([0, 380], [0.27, 820]), q: 0.8, env: hump(0.08, 0.1, 0.09), g: 0.8, rng: r, rough: 0.5 }); thud(x, 0.32, r, { f: 74, d: 0.24, g: 1.1, nz: 0.8, nf: 650 }); metal(x, 0.32, r, 190, 6, 0.14, 0.7); metal(x, 0.38, r, 640, 3, 0.05, 0.25); return x; }, { gap: 0.3, poly: 1, room: 1 });
/** 引擎一声声爆燃，engineStart / jump 共用 */
const firing = (x, t, d, r, rate, g, modes) => { for (let s = 0, i = 0; s < d; i++) { const f = rate(s); ring(x, t + s, modes || [[84, 0.7, 0.05], [168, 0.5, 0.04], [310, 0.35, 0.03], [590, 0.2, 0.02], [1040, 0.08, 0.012]], g(s) * (0.8 + r() * 0.4) * (i % 4 === 0 ? 1.15 : 1), 0.0012); s += (1 / f) * (0.97 + r() * 0.06); } };
// ---------- 破门演出 ----------
/** 撞门：车尾的闷响 + 木框断裂 + 一大片玻璃 */
def('ram', -10.5, (r) => {
  const x = buf(2); thud(x, 0, r, { f: 52, d: 0.42, g: 1.1, nz: 1, nf: 520 }); thud(x, 0.055, r, { f: 88, d: 0.22, g: 0.7, nz: 0.8, nf: 900 }); hiss(x, 0, 0.5, { f: line([0, 2600], [0.5, 420]), q: 0.5, type: 'lp', env: perc(0.001, 0.42), g: 0.9, rng: r });
  for (let i = 0; i < 9; i++) { const t = 0.03 + r() * 0.3; ring(x, t, [[330 + r() * 240, 0.5, 0.05], [820 + r() * 500, 0.32, 0.03], [1500 + r() * 700, 0.16, 0.02]], 0.75 * (1 - t), 0.0005); hiss(x, t, 0.03, { f: 2100, q: 0.7, env: perc(0.0005, 0.02), g: 0.6, rng: r }); } // 木头裂开
  shards(x, 0.02, 34, 0.9, 0.42, r); for (const t of [0.62, 0.8, 1.02]) ring(x, t, [[410 + r() * 90, 0.4, 0.09], [1130, 0.22, 0.06], [2240, 0.1, 0.04]], 0.4 * (1.2 - t), 0.0006); return fade(drive(filt(x, 'lp', 7600, 0.6), 1.5), 0.0005, 0.35);
}, { gap: 0.5, poly: 1, room: 2, duck: [0.25, 1.1] });
/** 门板、门楣落地 */
def('clank', -20, (r, v) => { const x = buf(0.6); thud(x, 0, r, { f: 118 + v * 22, d: 0.12, g: 0.7, nz: 0.6, nf: 760 }); ring(x, 0.002, [[372 + v * 60, 0.42, 0.13], [905 + v * 80, 0.3, 0.1], [1710, 0.16, 0.07], [2630, 0.07, 0.05]], 0.7, 0.0006); ring(x, 0.13, [[395 + v * 55, 0.3, 0.08], [980, 0.2, 0.06]], 0.35, 0.0008); return fade(x, 0.0006, 0.1); }, { n: 3, gap: 0.04, poly: 4, room: 1, jit: 0.08 });
/** 满屋子人倒吸一口气，然后「啊！」 */
def('gasp', -18, (r, v) => {
  const x = buf(1.35); hiss(x, 0, 0.17, { f: line([0, 900], [0.15, 2300]), q: 0.8, env: hump(0.11, 0.02, 0.04), g: 0.8, rng: r });
  for (const [t, f, d, g] of [[0.12, 520, 0.5, 0.5], [0.16, 392, 0.62, 0.55], [0.21, 262, 0.5, 0.6], [0.27, 660, 0.34, 0.34], [0.34, 220, 0.4, 0.4]]) { // 五个人，高低不一的「啊——」
    const k = f * (0.95 + r() * 0.1) * (v ? 1.08 : 1), V = voice([[0.04, k * 0.8, 500, 1500, 2600, 0.1, 0.8, 1500], [0.08, k * 1.18, 820, 1350, 2700, 1, 0.16, 2200], [d * 0.55, k * 1.1, 880, 1320, 2700, 0.95, 0.1, 2200], [d * 0.45, k * 0.78, 640, 1150, 2500, 0.5, 0.1, 2000]], r), o = Math.round(t * SR); for (let i = 0; i < V.length && o + i < x.length; i++) x[o + i] += V[i] * g; }
  return fade(filt(x, 'lp', 4600, 0.6), 0.002, 0.25);
}, { n: 2, gap: 0.6, poly: 1, room: 2 });
/** 盖章：木柄橡皮章敲在垫板上 */
def('stamp', -25, (r) => { const x = buf(0.22); thud(x, 0, r, { f: 150, d: 0.06, g: 0.8, nz: 0.7, nf: 620 }); ring(x, 0.001, [[640, 0.4, 0.03], [1380, 0.2, 0.02]], 0.6, 0.0006); return fade(x, 0.0006, 0.06); }, { n: 3, gap: 0.08, poly: 2, room: 1, jit: 0.06 });
/** 倒车急刹：轮胎一声长啸，越来越近 */
def('screech', -17, (r) => { const x = buf(1.5); squeal(x, 0.02, 1.15, r, line([0, 700], [0.7, 980], [1.15, 1180]), 0.8, line([0, 0], [0.35, 0.35], [1.0, 1], [1.15, 0])); hiss(x, 0, 1.2, { f: line([0, 180], [1.1, 520]), q: 0.6, env: line([0, 0.1], [1.05, 1], [1.2, 0]), g: 0.7, rng: r, rough: 0.5, grain: 0.01 }); return fade(filt(x, 'lp', 3600, 0.7), 0.01, 0.1); }, { gap: 0.5, poly: 1, room: 1 });
/** 一巴掌拍在大按钮上：啪 + 塑料按到底 + 继电器「嗡」 */
def('slap', -14, (r) => { const x = buf(0.7); hiss(x, 0, 0.05, { f: 1700, q: 0.5, env: perc(0.0008, 0.035), g: 1.4, rng: r }); thud(x, 0.004, r, { f: 130, d: 0.1, g: 0.9, nz: 0.7, nf: 800 }); ring(x, 0.05, [[520, 0.5, 0.04], [1240, 0.3, 0.025]], 0.8, 0.0006); tone(x, 0.09, 0.42, { f: 196, wave: 'sqr', duty: 0.35, env: hump(0.006, 0.3, 0.1), g: 0.14 }); tone(x, 0.09, 0.42, { f: 294, wave: 'sqr', duty: 0.4, env: hump(0.006, 0.3, 0.1), g: 0.09 }); return fade(filt(x, 'lp', 5200, 0.6), 0.0006, 0.1); }, { gap: 0.3, poly: 1, room: 1 });
/** 对讲机：静噪开门、几个含混的音节、收尾一声「咔沙」 */
def('radio', -24, (r, v) => {
  const x = buf(1.15), sy = [[0.12, 176, 0.13], [0.27, 214, 0.1], [0.4, 188, 0.15], [0.6, 236, 0.1], [0.72, 170, 0.16]]; hiss(x, 0, 0.07, { f: 1900, q: 0.8, env: hump(0.002, 0.04, 0.02), g: 1, rng: r }); hiss(x, 0.05, 0.86, { f: 1500, q: 0.6, env: hump(0.01, 0.8, 0.03), g: 0.09, rng: r });
  for (const [t, f, d] of sy) { const f0 = f * (1 + (v - 1) * 0.08) * (0.94 + r() * 0.12); tone(x, t, d, { f: line([0, f0], [d, f0 * (0.86 + r() * 0.3)]), wave: 'saw', env: hump(0.015, d * 0.5, d * 0.35), g: 0.5 }); hiss(x, t, 0.03, { f: 2600, q: 0.8, env: perc(0.002, 0.02), g: 0.3, rng: r }); }
  const y = drive(filt(filt(x, 'hp', 480, 0.7), 'lp', 2500, 0.9), 2.2); hiss(y, 0.93, 0.13, { f: 1700, q: 0.7, env: hump(0.002, 0.07, 0.05), g: 0.75, rng: r }); return fade(y, 0.002, 0.03);
}, { n: 3, gap: 0.5, poly: 1, room: 0 });
def('engineStart', -16, (r) => {
  const x = buf(2);
  for (const t of [0.02, 0.2, 0.37]) { tone(x, t, 0.14, { f: line([0, 92], [0.14, 128]), wave: 'saw', env: hump(0.03, 0.05, 0.06), g: 0.4 }); hiss(x, t, 0.14, { f: 1500, env: hump(0.03, 0.05, 0.06), g: 0.4, rng: r, rough: 0.8, grain: 0.006 }); }
  firing(x, 0.52, 1.4, r, line([0, 28], [0.28, 118], [0.6, 66], [1.4, 38]), line([0, 0.6], [0.2, 1], [0.6, 0.6], [1.25, 0.4], [1.4, 0]));
  hiss(x, 0.52, 1.3, { f: line([0, 400], [0.28, 1300], [0.7, 500], [1.3, 350]), q: 0.6, env: line([0, 0], [0.15, 1], [0.6, 0.4], [1.3, 0]), g: 0.45, rng: r });
  return fade(filt(drive(x, 2), 'lp', 4200, 0.7), 0.002, 0.3);
}, { gap: 0.8, poly: 1 });
def('bust', -17, (r) => { // 手铐咔哒 + 弱音号"哇—哇—哇——"
  const x = buf(3.1);
  for (const t of [0, 0.17]) { for (let i = 0; i < 5; i++) metal(x, t + i * 0.016, r, 980, 3, 0.02, 0.4); metal(x, t + 0.09, r, 610, 5, 0.07, 0.8); }
  [['F4', 0.42, 0.3], ['E4', 0.78, 0.3], ['Eb4', 1.14, 0.3], ['D4', 1.5, 1.15]].forEach(([n, t, d], i) => { const m = pitch(n); play(x, 'mute', m + 5, t, d, 0.75); play(x, 'brass', m, t, d, 0.5); play(x, 'brass', m - 7 < 46 ? m - 3 : m - 7, t, d, 0.35); play(x, 'bass', m - 24, t, d, 0.75); });
  thud(x, 1.5, r, { f: 60, d: 0.4, g: 0.6 });
  return fade(x, 0.001, 0.6);
}, { gap: 1, poly: 1, room: 1, duck: [0.08, 2.6] });
def('stepdone', -23, (r) => { const x = buf(0.75); hiss(x, 0, 0.05, { f: 2600, env: hump(0.01, 0.01, 0.03), g: 0.3, rng: r, rough: 0.6 }); play(x, 'pizz', 'C5', 0.02, 0.2, 0.8); play(x, 'pizz', 'F5', 0.12, 0.4, 0.9); play(x, 'vibes', 'F5', 0.12, 0.4, 0.6); play(x, 'vibes', 'A5', 0.12, 0.4, 0.4); return fade(x, 0.001, 0.15); }, { gap: 0.15, poly: 2, room: 1 });

// ==================== 撤离 ====================
chaseSfx(def, { thud, metal, shards, creak, whooshy, play }); // 放在这里：排在“第一局用得到”的那一段里，进场后先合成好
def('crash', -13, (r) => {
  const x = buf(1.15);
  thud(x, 0, r, { f: 58, d: 0.28, g: 1.2, nz: 1, nf: 700 }); hiss(x, 0, 0.42, { f: line([0, 2100], [0.42, 1000]), q: 0.45, env: perc(0.0008, 0.36), g: 1.7, rng: r, rough: 0.6, grain: 0.004 });
  metal(x, 0.002, r, 170 + r() * 60, 10, 0.28, 0.9); metal(x, 0.06, r, 300 + r() * 90, 7, 0.18, 0.45); shards(x, 0.03, 16, 0.5, 0.22, r); for (let i = 0; i < 4; i++) metal(x, 0.25 + r() * 0.45, r, 520 + r() * 300, 3, 0.07, 0.14);
  return fade(filt(drive(x, 2), 'lp', 6500, 0.6), 0.0005, 0.25);
}, { n: 3, gap: 0.1, poly: 3, jit: 0.05, duck: [0.55, 0.45] });
def('hit', -17, (r) => { const x = buf(0.5); thud(x, 0, r, { f: 76, d: 0.17, g: 1, nz: 0.8, nf: 620 }); hiss(x, 0, 0.16, { f: 1500, q: 0.5, env: perc(0.0008, 0.13), g: 1.1, rng: r }); metal(x, 0.002, r, 260 + r() * 70, 7, 0.15, 0.75); return fade(drive(x, 1.5), 0.0005, 0.1); }, { n: 3, gap: 0.08, poly: 3, jit: 0.05 });
def('scrape', -21, (r) => { const x = buf(0.46); hiss(x, 0, 0.42, { f: line([0, 1500], [0.2, 2300], [0.42, 1300]), q: 1.1, env: hump(0.04, 0.2, 0.17), g: 0.7, rng: r, rough: 0.8, grain: 0.0045 }); creak(x, 0, 0.34, r, { rate: line([0, 130], [0.34, 85]), modes: [[480, 0.4, 0.03], [930, 0.35, 0.022], [1720, 0.18, 0.012]], g: 0.35 }); return fade(filt(x, 'lp', 5000, 0.7), 0.002, 0.06); }, { n: 3, gap: 0.14, poly: 2, jit: 0.05 });
def('nitro', -14, (r) => { const x = buf(1.3); thud(x, 0, r, { f: 54, d: 0.32, g: 1.1, nz: 0.6 }); hiss(x, 0, 1.2, { f: line([0, 260], [0.35, 1900], [1.2, 900]), q: 0.6, env: line([0, 0], [0.05, 0.8], [0.32, 1], [1.2, 0]), g: 1, rng: r, rough: 0.4, grain: 0.01 }); tone(x, 0, 0.9, { f: line([0, 85], [0.5, 210], [0.9, 240]), wave: 'saw', env: hump(0.12, 0.3, 0.45), g: 0.22 }); return fade(filt(drive(x, 1.6), 'lp', 5600, 0.6), 0.001, 0.2); }, { gap: 0.3, poly: 1, duck: [0.65, 0.5] });
def('nearmiss', -19, (r, v) => { const x = buf(0.62), d = 0.36; hiss(x, 0, d, { f: line([0, 700], [d * 0.42, 2300], [d, 520]), q: 1, env: hump(d * 0.4, 0.01, d * 0.55), g: 1, rng: r }); tone(x, 0, d, { f: line([0, 330], [d * 0.4, 318], [d * 0.62, 226], [d, 214]), wave: 'saw', env: hump(d * 0.4, 0.02, d * 0.5), g: 0.13 }); filt(x, 'lp', 5200); bell(x, d * 0.42, v ? 1396.9 : 1174.7, 0.16, 0.32); return fade(x, 0.002, 0.08); }, { n: 2, gap: 0.09, poly: 3, jit: 0.02 });
def('throwcash', -19, (r) => { const x = buf(0.95); whooshy(x, 0, 0.32, r, 420, 1300, 700, 0.8); for (let i = 0; i < 16; i++) paper(x, 0.05 + i * 0.045 + r() * 0.03, 0.05 + r() * 0.03, r, { f: 2700 + r() * 1700, g: 0.55 * (1 - i / 19) }); return fade(filt(x, 'lp', 8200, 0.6), 0.002, 0.1); }, { gap: 0.2, poly: 2 });
def('oil', -19, (r) => { const x = buf(0.95); for (let i = 0; i < 5; i++) { const f = 150 + r() * 70; tone(x, i * 0.1 + r() * 0.02, 0.1, { f: line([0, f], [0.08, f * 2.3]), env: hump(0.025, 0.01, 0.06), g: 0.65 }); } hiss(x, 0.4, 0.4, { f: line([0, 1600], [0.4, 380]), q: 0.6, env: perc(0.004, 0.34), g: 0.9, rng: r, rough: 0.7, grain: 0.007 }); thud(x, 0.4, r, { f: 90, d: 0.12, g: 0.5 }); return x; }, { gap: 0.3, poly: 1 });
def('spike', -15, (r) => { const x = buf(1.1); hiss(x, 0, 0.12, { f: 1500, q: 0.4, env: perc(0.0005, 0.08), g: 1.3, rng: r }); thud(x, 0, r, { f: 92, d: 0.15, g: 1 }); hiss(x, 0.03, 0.6, { f: line([0, 4200], [0.6, 1800]), q: 0.9, env: perc(0.01, 0.55), g: 0.4, rng: r }); for (let i = 0; i < 9; i++) thud(x, 0.18 + i * (0.075 + i * 0.004), r, { f: 78, d: 0.05, g: 0.45 * (1 - i / 11), nz: 0.7, nf: 800 }); return fade(drive(x, 1.4), 0.0005, 0.12); }, { gap: 0.2, poly: 2 });
def('explode', -11, (r) => {
  const x = buf(2.2);
  tone(x, 0, 1.1, { f: slide(150, 34, 0.09), env: perc(0.002, 1), g: 1.3 }); hiss(x, 0, 1.9, { f: line([0, 3200], [0.15, 900], [1.9, 160]), q: 0.4, type: 'lp', env: perc(0.001, 1.5), g: 2.6, rng: r, rough: 0.35, grain: 0.012 }); hiss(x, 0, 0.9, { f: line([0, 1500], [0.9, 420]), q: 0.5, env: perc(0.002, 0.8), g: 1.5, rng: r, rough: 0.5, grain: 0.02 });
  hiss(x, 0, 0.08, { f: 2200, q: 0.4, env: perc(0.0004, 0.05), g: 1.2, rng: r }); for (let i = 0; i < 12; i++) metal(x, 0.25 + r() * 1.1, r, 380 + r() * 900, 3, 0.08, 0.13 * r());
  return fade(drive(x, 2.4), 0.0005, 0.7);
}, { n: 2, gap: 0.12, poly: 2, room: 2, jit: 0.06, duck: [0.3, 0.9] });
def('siren', -20, (r) => { const x = buf(1.1), f = line([0, 480], [0.42, 1020], [0.62, 1040], [1.05, 520]); tone(x, 0, 1.05, { f, wave: 'saw', env: hump(0.06, 0.75, 0.22), g: 0.4 }); tone(x, 0, 1.05, { f, env: hump(0.06, 0.75, 0.22), g: 0.5 }); return filt(x, 'lp', 1700, 0.8); }, { gap: 0.6, poly: 1, room: 2 });
const reed = (x, t, d, f, g, env) => { tone(x, t, d, { f, wave: 'saw', env, g: g * 0.5 }); tone(x, t, d, { f: f * 1.004, wave: 'sqr', duty: 0.28, env, g: g * 0.28 }); };
def('horn', -19, (r, v) => { const x = buf(0.75), e = hump(0.014, [0.3, 0.14, 0.5][v], 0.07); for (const f of [[349.2, 440], [392, 466.2], [311.1, 392]][v]) { reed(x, 0, 0.7, f, 0.6, e); if (v === 1) reed(x, 0.24, 0.4, f, 0.6, e); } return fade(peak(filt(x, 'lp', 2500, 0.8), 1100, 1, 1.5), 0.001, 0.02); }, { n: 3, gap: 0.2, poly: 2, room: 1, jit: 0.06 });
def('jump', -17, (r) => { const x = buf(1); whooshy(x, 0, 0.75, r, 350, 1500, 2300, 0.8, 0.9); firing(x, 0, 0.75, r, line([0, 92], [0.4, 185], [0.75, 215]), line([0, 0.6], [0.3, 0.8], [0.75, 0])); return fade(filt(drive(x, 1.5), 'lp', 4600, 0.6), 0.003, 0.15); }, { gap: 0.4, poly: 1 });
def('landcar', -14, (r) => { const x = buf(0.9); thud(x, 0, r, { f: 54, d: 0.26, g: 1.1, nz: 1.3, nf: 720 }); metal(x, 0.004, r, 190, 9, 0.17, 1.1); squeal(x, 0.05, 0.26, r, line([0, 900], [0.26, 680]), 0.3, hump(0.03, 0.08, 0.14)); thud(x, 0.2, r, { f: 64, d: 0.16, g: 0.55 }); for (let i = 0; i < 6; i++) metal(x, 0.08 + r() * 0.4, r, 480 + r() * 400, 3, 0.05, 0.16); return fade(filt(drive(x, 1.9), 'lp', 5000, 0.6), 0.0006, 0.2); }, { gap: 0.2, poly: 2, room: 1, duck: [0.6, 0.35] });
def('trainhorn', -14, (r) => { // 五音汽笛：D F G Bb D
  const x = buf(2.4), e = hump(0.09, 1.5, 0.5);
  [293.7, 349.2, 392, 466.2, 587.3].forEach((f, i) => { const s = (t) => f * (1 - 0.03 * Math.exp(-t / 0.05) - (t > 1.6 ? (t - 1.6) * 0.05 : 0)) * (1 + (i - 2) * 0.0009); tone(x, i * 0.008, 2.1, { f: s, wave: 'saw', env: e, g: 0.3 }); });
  hiss(x, 0, 2.1, { f: 1700, q: 0.6, env: e, g: 0.1, rng: r });
  return fade(peak(filt(drive(x, 1.6), 'lp', 2600, 0.8), 820, 1, 1.6), 0.004, 0.3);
}, { gap: 1.2, poly: 1, room: 2, duck: [0.5, 1.6] });
def('bridge', -17, (r) => { // 吊桥：警铃、钢梁呻吟、齿轮咬合
  const x = buf(2.6);
  for (let i = 0; i < 5; i++) bell(x, i * 0.42, 932.3, 0.34, 0.5);
  creak(x, 0.1, 2.1, r, { rate: line([0, 26], [1, 44], [2.1, 30]), modes: [[118, 0.6, 0.09], [236, 0.5, 0.07], [415, 0.35, 0.05], [760, 0.16, 0.03]], g: 0.6, env: hump(0.3, 1.2, 0.6) });
  metal(x, 0.05, r, 120, 7, 0.3, 0.8); thud(x, 0.05, r, { f: 60, d: 0.3, g: 0.9 }); metal(x, 2.05, r, 105, 8, 0.4, 0.7); thud(x, 2.05, r, { f: 55, d: 0.3, g: 0.8 });
  return fade(drive(x, 1.3), 0.001, 0.4);
}, { gap: 1, poly: 1, room: 2 });
def('policespin', -17, (r) => { const x = buf(1.3); squeal(x, 0, 0.8, r, line([0, 1020], [0.3, 880], [0.8, 640]), 0.75, hump(0.04, 0.42, 0.34)); const f = line([0, 940], [1.1, 260]); tone(x, 0.1, 1.05, { f, wave: 'saw', env: hump(0.1, 0.45, 0.5), g: 0.12 }); tone(x, 0.1, 1.05, { f, env: hump(0.1, 0.45, 0.5), g: 0.22 }); return fade(filt(x, 'lp', 3300, 0.8), 0.002, 0.15); }, { n: 2, gap: 0.2, poly: 2, jit: 0.05 });
def('whoosh', -23, (r) => { const x = buf(0.45); whooshy(x, 0, 0.42, r, 260, 1500, 420, 1, 1); return x; }, { n: 3, gap: 0.07, poly: 3, jit: 0.07 });
def('win', -15, (r) => { // 主题动机的大调号角
  const x = buf(4.4), b = 0.13;
  [['C5', 0, 1], ['D5', 1, 1], ['F5', 2, 3.4], ['A5', 6, 1], ['G5', 7, 1], ['F5', 8, 1], ['A5', 9, 1], ['C6', 10, 10]].forEach(([n, s, d]) => play(x, d > 2 ? 'brass' : 'stab', n, s * b, d * b, 1));
  chordOf(x, 'stab', 'F4 A4 C5', 2 * b, 0.3, 1); chordOf(x, 'stab', 'Bb3 D4 G4', 6 * b, 0.2, 1); chordOf(x, 'stab', 'C4 E4 Bb4', 8 * b, 0.2, 1); chordOf(x, 'brass', 'F4 A4 C5 F5', 10 * b, 1.35, 1.2);
  [['F2', 2], ['G2', 6], ['C2', 8], ['F2', 10]].forEach(([n, s]) => { play(x, 'bass', n, s * b, 0.4, 1); thud(x, s * b, r, { f: 64, d: 0.22, g: 0.45, nz: 0.3 }); });
  chordOf(x, 'strings', 'A5 C6 F6', 10 * b, 1.7, 0.8); ['F5', 'A5', 'C6', 'F6', 'A6'].forEach((n, i) => play(x, 'vibes', n, 10 * b + 0.06 + i * 0.07, 1.6, 0.45));
  for (const s of [2, 10]) hiss(x, s * b, 1.6, { f: 4800, q: 0.5, env: perc(0.003, s === 2 ? 0.6 : 1.5), g: 0.4, rng: r }); coins(x, 1.5, 20, 1.2, 0.12, r);
  return fade(x, 0.001, 1);
}, { gap: 1.5, poly: 1, room: 2, duck: [0.08, 3.2] });
def('lose', -17, (r) => {
  const x = buf(3.6);
  [['D5', 0, 0.36], ['C5', 0.42, 0.36], ['Bb4', 0.84, 0.36], ['A4', 1.26, 1.5]].forEach(([n, t, d]) => play(x, 'mute', n, t, d, 0.95));
  [['D4 F4 A4', 0], ['C4 E4 G4', 0.42], ['Bb3 D4 F4', 0.84], ['C#4 E4 G4', 1.26]].forEach(([c, t], i) => chordOf(x, i === 3 ? 'swell' : 'brass', c, t, i === 3 ? 1.4 : 0.36, 0.6));
  [['D2', 0], ['C2', 0.42], ['Bb1', 0.84], ['A1', 1.26]].forEach(([n, t]) => play(x, 'bass', n, t, t > 1 ? 1.4 : 0.36, 0.9)); thud(x, 1.26, r, { f: 58, d: 0.5, g: 0.7 });
  play(x, 'pizz', 'D3', 2.95, 0.4, 0.9); play(x, 'bass', 'D2', 2.95, 0.4, 0.7);
  return fade(x, 0.002, 0.4);
}, { gap: 1.5, poly: 1, room: 2, duck: [0.08, 3] });

// ==================== 后来各块自己的声音 ====================
/** 块名 → 这一块登记了哪些名字：不进 DESIGN.md 的公共清单，测试、预热按它分 */
export const BLOCKS = { chase: Object.keys(SFX).filter((n) => n.startsWith('ck_')) };
{ // 排在最后：第一局用不到的后合成，要用之前 audio.warmPlace 会插队
  const K = { thud, metal, shards, creak, whooshy, coin, coins, paper, play, bell, goldBar, squeal };
  for (const [id, f] of Object.entries({ street: streetSfx, kit: kitSfx, story: storySfx, relic: relicSfx, special: specialSfx, bump: bumpSfx })) { const l = (BLOCKS[id] = []); f((n, ...a) => { if (SFX[n]) throw new Error('音效 ' + n + ' 登记了两次'); def(n, ...a); l.push(n); }, K); }
}
export const SFX_NAMES = Object.keys(SFX);

/** 合成游戏里实际使用的那个变体（随机种子固定），主线程与后台线程结果一致 */
export const renderVariant = (name, v) => renderSfx(name, v, makeRng(v * 7919 + name.length * 31 + name.charCodeAt(0)));
/** 合成一个变体：去直流、收尾、配平响度 */
export function renderSfx(name, v, rng) {
  const S = SFX[name], x = fade(trim(dc(S.gen(rng, v))), 0.0002, 0.006);
  return level(x, S.lv, 0.93);
}
