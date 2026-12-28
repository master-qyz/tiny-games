// 四处特殊地点的声音和赌场的曲子（纯计算，不开浏览器）：名字齐不齐、有没有爆音静音、响度落在登记的数上并且和现有同类声音差不过 3 dB、灯和 tg_spin 对不对得上拍
import test from 'node:test';
import assert from 'node:assert/strict';
import { SFX, BLOCKS, renderVariant } from '../src/audio/sfx.js';
import { LOOPS, LOOP_BLOCKS, renderLoop } from '../src/audio/loops.js';
import { TRACKS } from '../src/audio/tracks.js';
import { compile, samplesOf } from '../src/audio/music.js';
import { rawSample } from '../src/audio/synth.js';
import { SR, loudness, peakOf } from '../src/audio/dsp.js';
import { HAPTIC } from '../src/audio/sfxSpecial.js';
import { SPIN, TIGER, DOLL, CRANE } from '../src/data/tune/special.js';
import gulp from '../src/audio/tracks/gulp.js';

const dB = (v) => 20 * Math.log10(v), sec = (x) => x.length / SR;
/** 每个声音和现有的哪一个是同一档：响度差不过 3 dB */
const LIKE = {
  tg_open: 'catcreak', tg_bite: 'kick', tg_chew: 'bagfull', tg_spin: 'lockhit', tg_hit: 'hoop', tg_hold: 'lockhit', tg_spit: 'bigwin', tg_big: 'bigwin', tg_gulp: 'gasp', tg_no: 'deny', tg_lamp: 'click', tg_sleep: 'hollowcat', tg_beep: 'radio',
  ms_out: 'drop', ms_in: 'click', ms_turn: 'pickup', ms_unlock: 'lockopen', ms_layer: 'rare', ms_grunt: 'gasp', ms_wake: 'slap', ms_slipper: 'hit', ms_bird: 'drop', ms_clock: 'tick',
  mt_start: 'engineStart', mt_brick: 'cash', mt_shake: 'clank', mt_smoke: 'pffft', mt_shrill: 'screech', mt_jam: 'ck_slam', mt_lever: 'winchjam', pt_heavy: 'bust', pt_mid: 'bust', pt_light: 'bust', pt_hook: 'smash', pt_land: 'explode', pt_thunder: 'smash',
};
const LOOPLIKE = { tg_hall: 'cutting', mt_press: 'coinroll', mt_belt: 'cutting', pt_rain: 'wind', pt_crane: 'winch' };

test('名单齐：四处一处不少，别人认的名字都在', () => {
  assert.deepEqual([...BLOCKS.special].sort(), Object.keys(LIKE).sort()); assert.deepEqual([...LOOP_BLOCKS.special].sort(), Object.keys(LOOPLIKE).sort());
  for (const n of 'tg_open tg_bite tg_chew tg_spin tg_hit tg_gulp tg_hold tg_spit tg_big tg_lamp tg_sleep tg_no'.split(' ')) assert.ok(SFX[n], n); // casino.js 点名要的
  for (const n in HAPTIC) { assert.ok(SFX[n], n + ' 有震动没声音'); const [a, b, ms] = HAPTIC[n]; assert.ok(a >= 0 && a <= 1 && b >= 0 && b <= 1 && ms > 0 && ms <= 420, n); }
});
test('一次性的：每个变体没有非数、不爆不哑、响度和登记的一样', () => {
  for (const n of BLOCKS.special) for (let v = 0; v < SFX[n].n; v++) {
    const x = renderVariant(n, v), p = peakOf(x); assert.ok(x.every(Number.isFinite), n + ' 非数'); assert.ok(p > 0.01 && p <= 0.931, `${n}${v} 峰值 ${dB(p).toFixed(1)} dB`);
    const l = loudness(x); assert.ok(l <= SFX[n].lv + 0.5 && l > SFX[n].lv - 3, `${n}${v} 响度 ${l.toFixed(1)}，登记的是 ${SFX[n].lv}`);
  }
});
test('和现有同类声音的响度差不过 3 dB', () => {
  for (const [n, q] of Object.entries(LIKE)) assert.ok(Math.abs(SFX[n].lv - SFX[q].lv) <= 3, `${n} ${SFX[n].lv} 对 ${q} ${SFX[q].lv}`);
  for (const [n, q] of Object.entries(LOOPLIKE)) assert.ok(Math.abs(LOOPS[n].lv - LOOPS[q].lv) <= 3, `${n} ${LOOPS[n].lv} 对 ${q} ${LOOPS[q].lv}`);
});
test('循环声接得上', () => { for (const n of LOOP_BLOCKS.special) for (const { data: x } of renderLoop(n)) { let d = 0; for (let i = 1; i < x.length; i++) d += (x[i] - x[i - 1]) ** 2; assert.ok(x.every(Number.isFinite) && peakOf(x) < 0.93); assert.ok(Math.abs(x[0] - x[x.length - 1]) < 5 * Math.sqrt(d / x.length) + 1e-4, n + ' 接缝有跳变'); } });
test('时长对得上玩法', () => {
  const T = (n) => sec(renderVariant(n, 0));
  assert.ok(T('tg_chew') >= TIGER.chew - 0.4 && T('tg_chew') / 0.92 <= TIGER.chew + 0.5, '嚼 ' + T('tg_chew')); // 再嚼那次放慢到 .92
  assert.ok(Math.abs(T('tg_hold') - TIGER.hold) < 0.3, '鼓腮 ' + T('tg_hold')); assert.ok(TIGER.spinAt + SPIN.at(-1) < TIGER.chew, '灯要在出结果以前停');
  assert.ok(T('ms_out') <= DOLL.out + 0.02 && T('ms_out') > DOLL.out - 0.3, '呼 ' + T('ms_out')); assert.ok(T('ms_in') <= DOLL.in + 0.02 && T('ms_in') > DOLL.in - 0.3, '吸 ' + T('ms_in')); assert.ok(Math.abs(T('ms_turn') - DOLL.turn) < 0.1, '拧 ' + T('ms_turn'));
  for (const n of ['pt_heavy', 'pt_mid', 'pt_light']) assert.ok(T(n) >= 0.95 && 0.85 < CRANE.knock, n); // 第三声在 .85 秒，敲完出结果以前听得到
});
test('tg_spin 的每一格落在 SPIN 上（画面的灯用的是同一张）', () => {
  assert.equal(SPIN.length, 18); assert.equal(SPIN[0], 0); assert.ok(Math.abs(SPIN.at(-1) - 2.347) < 0.01);
  const x = renderVariant('tg_spin', 0), e = (t, w) => { let s = 0; const a = Math.max(0, Math.round(t * SR)), b = Math.min(x.length, Math.round((t + w) * SR)); for (let i = a; i < b; i++) s += x[i] * x[i]; return s / Math.max(1, b - a); };
  for (const t of SPIN.slice(8)) assert.ok(e(t, 0.012) > e(t - 0.014, 0.012) * 2, `第 ${t} 秒没有起音`);
});
test('gulp：96 拍、D 小调、一拍一步的低音、每四小节一句主题头，用到的采样都健康', () => {
  TRACKS.gulp ??= gulp; const C = compile('gulp'), A = C.A, bar = 16; // node 里没有 glob，自己登记
  assert.equal(gulp.bpm, 96); assert.deepEqual(gulp.swing, [8, 0.63]); assert.equal(gulp.sections.A.ch, 'Dm9 | Dm9 | Gm9 | Gm9 | Bb7 | A7 | Dm9 | A7'); assert.equal(A.len, 8 * bar);
  for (const s of ['A', 'B']) for (let i = 0; i < C[s].len; i++) assert.equal(C[s].steps[i].some((e) => e.v === 'bass'), i % 4 === 0, `${s} 第 ${i} 格的低音`); // 每拍一音
  for (const b of [0, 4]) { const at = (k) => A.steps[b * bar + k].find((e) => e.v === 'pizz')?.notes?.[0]; assert.deepEqual([at(0), at(2), at(4)], [69, 72, 74], '主题头 A C D'); }
  for (let b = 0; b < 8; b++) for (let k = 0; k < bar; k++) if (A.steps[b * bar + k].some((e) => e.v === 'rhodes')) assert.ok(k === 4 || k === 12, '电钢琴只点二、四拍');
  assert.deepEqual(gulp.mix.brass.on[0], 0.5); assert.deepEqual(gulp.mix.hats.on[0], 0.8); assert.ok(!gulp.mix.brush.on, '刷子鼓从头就在');
  const all = samplesOf('gulp'); assert.ok(all.length > 20); for (const [n, k] of all) { const x = rawSample(n, k); assert.ok(x.every(Number.isFinite) && peakOf(x) < 0.97, `${n}:${k}`); }
});
