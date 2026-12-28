// 价钱公式：C 稿 4.3 那张表每一行、锁价、封顶、不吃加价的：node --test tools/price.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { KIT, PRICE } from '../src/data/tune.js';
import { EXEMPT, explain, few, itemValue, loadK, lockTake, nowK, pieces, vanK } from '../src/game/price.js';

const item = (m = {}, o = {}) => ({ type: 'cash', n: 1, q: 1, k: 0, m: { ...m }, ...o }), F = (o = {}) => ({ over: null, ticker: false, quiet: 0, belled: false, ghost: false, loupe: false, cheer: false, ...o });
const near = (a, b, at = '') => assert.ok(Math.abs(a - b) < .006, `${at} ${a} ≠ ${b}`), take = (f, m) => { const it = item(m); return lockTake(it, F(f)); };

test('4.3 那张表：每一派拿起、装车、一件总倍数', () => {
  const rows = [ // [名, 拿起的 f, 拿起的 m, 装车的 m, 拿起, 装车]
    ['飞 连投满', {}, {}, { hoop: true, chain: 6 }, 1, 1.55], ['飞 连投满加打板', {}, {}, { hoop: true, board: true, chain: 6 }, 1, 1.80],
    ['高 一口气', {}, {}, { breath: true }, 1, 1.60], ['高 钟后 30 秒一口气', { over: 30 }, {}, { breath: true }, 1.40, 1.60],
    ['响 砸出来', {}, { smash: true }, {}, .65, 1], ['响 钟后 30 秒带怀表砸出来', { over: 30, ticker: true }, { smash: true }, {}, 1.30, 1],
    ['险 钟后 30 秒带喝彩', { over: 30, ticker: true, cheer: true }, {}, {}, 2.50, 1], ['险 钟后 60 秒带喝彩（封顶）', { over: 60, ticker: true, cheer: true }, {}, {}, 3.20, 1],
    ['静 安静 50 秒', { ghost: true, quiet: 50 }, {}, {}, 1.30, 1], ['静 安静 100 秒完好的画', { ghost: true, quiet: 100 }, {}, { perfect: true }, 1.60, 1.10],
    ['精 真品画', { loupe: true }, { real: true }, { perfect: true }, 1.60, 1.10], ['精 其余', { loupe: true }, {}, {}, .92, 1],
    ['重 让一让', {}, {}, { through: true }, 1, 1.40], ['重 钟后 30 秒让一让', { over: 30 }, {}, { through: true }, 1.40, 1.40],
  ];
  for (const [name, f, m, load, a, b] of rows) { const it = item(m); near(lockTake(it, F(f)), a, name); near(loadK(it, load), b, name); near(itemValue(10000, it, load, null) / 10000, a * b, name); }
  const it = item({ real: true }); lockTake(it, F({ loupe: true })); near(itemValue(10000, it, { perfect: true }, { shell: 'roadster' }) * PRICE.few / 10000, 2.09, '精 真品 带车和件数'); const r = item(); lockTake(r, F({ loupe: true })); near(itemValue(10000, r, {}, { shell: 'roadster' }) * PRICE.few / 10000, 1.09, '精 其余 带车和件数');
});
test('时间：钟没走完是 1，怀表要少收；走完以后一格一格涨到顶', () => {
  assert.equal(take({}), 1); assert.equal(take({ belled: true }), 1, '提前响铃不算钟走完'); near(take({ ticker: true, belled: true }), .88); assert.deepEqual([0, 14, 15, 30, 60, 999].map((over) => +take({ over }).toFixed(2)), [1.2, 1.2, 1.3, 1.4, 1.6, 1.6]);
  assert.deepEqual([0, 9, 10, 30, 60, 999].map((over) => +take({ over, ticker: true }).toFixed(2)), [1.4, 1.4, 1.6, 2, 2.6, 2.6]);
});
test('没来过：每 10 秒涨 6%，最多六成；铃一响清零；没亮招牌不算', () => { assert.deepEqual([0, 9, 10, 55, 100, 500].map((quiet) => +take({ ghost: true, quiet }).toFixed(2)), [1, 1, 1.06, 1.3, 1.6, 1.6]); assert.equal(take({ ghost: true, quiet: 100, belled: true }), 1); assert.equal(take({ quiet: 100 }), 1); });
test('拿起那一刻锁死：再锁一次、换了时辰都不变', () => { const it = item(), k = lockTake(it, F({ over: 30 })); assert.equal(it.k, k); assert.equal(lockTake(it, F({ over: 90, ticker: true, cheer: true })), k); assert.equal(it.k, k); assert.equal(it.m.cheer, undefined); const v = itemValue(1000, it, {}, null); assert.equal(itemValue(1000, it, {}, null), v); });
test('投篮、连中、打板：组内相加；连中要投进才算，第六次满', () => { const k = (m) => +loadK(item(), m).toFixed(2); assert.deepEqual([1, 2, 3, 6, 9].map((chain) => k({ hoop: true, chain })), [1.25, 1.31, 1.37, 1.55, 1.55]); assert.equal(k({ chain: 6 }), 1); assert.equal(k({ hoop: true, board: true }), 1.5); assert.equal(k({ hoop: true, breath: true }), 1.85); assert.equal(k({ hoop: true, breath: true, through: true, perfect: true }), 1.9); assert.equal(k(null), 1); near(KIT.score.max, .3); });
test('穷举所有开关：一件不超过 4 倍，带上小跑车和少而精不超过 4.76', () => {
  let one = 0, all = 0; const B = [false, true];
  for (const over of [null, 0, 30, 60, 999]) for (const ticker of B) for (const quiet of [0, 50, 999]) for (const ghost of B) for (const cheer of B) for (const real of B) for (const smash of B) { const base = item({ real, smash }); lockTake(base, F({ over, ticker, quiet, ghost, cheer, loupe: real }));
    assert.ok(base.k > 0 && base.k <= PRICE.takeCap); for (const hoop of B) for (const board of B) for (const breath of B) for (const through of B) for (const perfect of B) { const m = { hoop, board, chain: 9, breath, through, perfect }, v = itemValue(1e6, base, m, null) / 1e6; one = Math.max(one, v); all = Math.max(all, (itemValue(1e6, base, m, { shell: 'roadster' }) / 1e6) * PRICE.few); } }
  assert.ok(one <= PRICE.itemCap, `单件 ${one}`); assert.ok(all <= 4.76, `总 ${all}`); assert.ok(all > 4.7, '封顶真的碰得到');
});
test('镇店货、金虎币、老物件不吃加价；镇店货只吃成色、差一点、小跑车', () => {
  assert.deepEqual([...EXEMPT].sort(), ['cat', 'part', 'relic', 'token', 'trophy']);
  for (const type of EXEMPT) { const it = item({ real: true, smash: true }, { type }); assert.equal(lockTake(it, F({ over: 99, ticker: true, cheer: true, ghost: true, quiet: 99, loupe: true })), 1, type); assert.equal(loadK(it, { hoop: true, board: true, breath: true, through: true, perfect: true, chain: 9 }), 1, type); assert.equal(itemValue(1000, it, { hoop: true, breath: true }, null), 1000, type); assert.equal(itemValue(1000, it, {}, { shell: 'roadster' }), 1080, type); }
  const t = item({}, { type: 'trophy', q: .8 }); lockTake(t, F()); assert.equal(itemValue(10000, t, {}, null), 8000); assert.equal(itemValue(10000, t, { close: true }, null), 8400); const c = item(); lockTake(c, F()); assert.equal(itemValue(1000, c, { close: true }, null), 1000, '别的货没有“差一点”');
});
test('假画只值一成的一半，什么加价都不给', () => { const it = item({ fake: true, real: true }, { type: 'painting' }); lockTake(it, F({ over: 60, ticker: true, cheer: true })); assert.equal(itemValue(9000, it, { hoop: true, breath: true, perfect: true }, null), 9000 * PRICE.fake); assert.deepEqual(explain(it, { perfect: true }).map((x) => x[1]), [PRICE.fake]); });
test('少而精：亮着招牌、车上不超过 24 件；金虎币八枚一件，老物件不算', () => {
  const run = (n, o = [], signs = ['fine']) => ({ kit: { signs }, cargo: [...Array(n)].map(() => ({ type: 'gold' })).concat(o) }); assert.equal(vanK(run(24)), PRICE.few); assert.equal(vanK(run(25)), 1); assert.equal(vanK(run(24, [], [])), 1); assert.equal(few(run(0)), false, '空车不算');
  assert.equal(pieces(run(1, [{ type: 'relic', free: true }, ...Array(8).fill({ type: 'token' })]).cargo), 2); assert.equal(few(run(23, Array(8).fill({ type: 'token' }))), true); assert.equal(few(run(23, Array(9).fill({ type: 'token' }))), false);
});
test('“现在拿”只算时间、没来过、喝彩，和真拿起来一致；没有场景是 1', () => { const f = F({ over: 30, ghost: true, quiet: 60, cheer: true }); assert.equal(nowK(f), take(f)); assert.equal(nowK({ take: { now: () => f } }), nowK(f)); assert.equal(nowK(null), 1); assert.equal(nowK(F({ loupe: true })), 1, '真品、其余要看是哪一件'); });
test('解释得清：倍数乘起来、加成加起来就是总倍数', () => { const it = item({ real: true, smash: true }), m = { hoop: true, board: true, chain: 3, perfect: true }; lockTake(it, F({ over: 15, ghost: true, quiet: 20, cheer: true, loupe: true })); const e = explain(it, m), mul = e.filter((x) => typeof x[1] === 'number').reduce((a, x) => a * x[1], 1), add = e.filter((x) => typeof x[1] === 'string').reduce((a, x) => a + parseInt(x[1], 10) / 100, 1); near(mul, it.k); near(add, loadK(it, m)); for (const [t] of e) assert.ok(t.length); assert.deepEqual(explain(item({}, { k: 1 }), {}), []); });
test('插件目录里没有人自己乘钱', () => {
  const ROOT = new URL('../src/', import.meta.url), walk = (d) => (existsSync(new URL(d, ROOT)) ? readdirSync(new URL(d, ROOT)).flatMap((f) => (statSync(new URL(d + f, ROOT)).isDirectory() ? walk(d + f + '/') : f.endsWith('.js') ? [d + f] : [])) : []), out = [];
  for (const f of ['heist/mods/', 'heist/rooms/', 'heist/big/', 'heist/finale/', 'escape/mods/'].flatMap(walk)) for (const m of readFileSync(new URL(f, ROOT), 'utf8').matchAll(/\b(?:it|item|c|cargo)\.(?:value|k|base)\s*\*=|\bvalue\s*\*=/g)) out.push(`${f} ${m[0]}`); assert.deepEqual(out, []);
});
