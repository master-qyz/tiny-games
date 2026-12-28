// 追逐小试玩的声音离线自检：node --test tools/stage.test.mjs。追逐还没并进正式银行，开关是关着的，这里换成一份开着的，所以和 audio.test.mjs 分成两份
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
registerHooks({ load: (url, ctx, next) => (url.endsWith('/trial/flag.js') ? { format: 'module', source: 'export const TRIAL = true;', shortCircuit: true } : next(url, ctx)) });
const { SFX, SFX_NAMES, renderSfx } = await import('../src/audio/sfx.js'), { LOOP_NAMES, renderLoop } = await import('../src/audio/loops.js'), { peakOf } = await import('../src/audio/dsp.js'), { makeRng } = await import('../src/core/util.js');
const NAMES = ['ck_hush', 'ck_bell', 'ck_fall', 'ck_slam', 'ck_glass', 'ck_block', 'ck_leap', 'ck_close'];
const rms = (x, a = 0, b = x.length) => { let s = 0; for (let i = a; i < b; i++) s += x[i] * x[i]; return Math.sqrt(s / Math.max(1, b - a)); };

test('八个追逐音效都登记上了，波形健康', () => {
  assert.deepEqual(SFX_NAMES.filter((n) => n.startsWith('ck_')).sort(), [...NAMES].sort());
  for (const n of NAMES) for (let v = 0; v < SFX[n].n; v++) {
    const x = renderSfx(n, v, makeRng(v + 1)); let sum = 0; for (const s of x) { assert.ok(Number.isFinite(s), n + ' 出现 NaN'); sum += s; }
    const p = peakOf(x); assert.ok(p > 0.005 && p < 0.96, `${n} 峰值 ${p}`); assert.ok(Math.abs(sum / x.length) < 0.004, `${n} 直流 ${sum / x.length}`); assert.ok(Math.abs(x[x.length - 1]) < 0.01, n + ' 尾巴没收干净');
  }
});
test('响度层次：卷闸砸地最响，静半秒那一声最轻', () => {
  const loud = Object.fromEntries(NAMES.map((n) => { const x = renderSfx(n, 0, makeRng(3)); let m = 0; for (let i = 0; i + 2400 < x.length; i += 1200) m = Math.max(m, rms(x, i, i + 2400)); return [n, m]; }));
  for (const n of NAMES) if (n !== 'ck_slam') assert.ok(loud.ck_slam > loud[n], `ck_slam 应比 ${n} 响：${JSON.stringify(loud)}`);
  for (const n of ['ck_bell', 'ck_slam', 'ck_glass', 'ck_close']) assert.ok(loud.ck_hush < loud[n] * 0.7, `ck_hush 太响：${JSON.stringify(loud)}`);
});
test('电铃循环首尾相接，不刺耳', () => {
  assert.ok(LOOP_NAMES.includes('ck_bell'));
  for (const { data: x } of renderLoop('ck_bell')) {
    let dif = 0, hi = 0; for (let i = 1; i < x.length; i++) { const d = x[i] - x[i - 1]; dif += d * d; hi += x[i] * x[i]; }
    assert.ok(Math.abs(x[0] - x[x.length - 1]) < 0.05, '接缝会“哒”一声'); assert.ok(Math.sqrt(dif / hi) < 0.3, '高频太多');  // 相邻样本差与幅度之比：48k 下 0.3 约合平均频率 2.3k
  }
});
