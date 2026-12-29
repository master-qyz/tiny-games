// 吞金港六只箱子：答案唯一、线索是真话。跑法：node --test tools/port.test.mjs（N=200 少跑几晚）
import test from 'node:test';
import assert from 'node:assert/strict';
import { LISTS, CARGO, CLUES, clueText } from '../src/data/special.js';
import { LOOT } from '../src/data/loot.js';
import { CRANE } from '../src/data/tune/special.js';
import { makeRng } from '../src/game/deal.js';
import { make, solve, weight, holds, extraClue } from '../src/game/portPuzzle.js';

const N = +(process.env.N || 2000), box = (at) => Object.fromEntries(at.map((id, b) => [b + 1, weight(id)]));

test('舱单：八套、每套六样不重复、货都认得、开出来的货在货表里', () => {
  assert.equal(LISTS.length, 8); for (const l of LISTS) { assert.equal(new Set(l).size, 6); assert.ok(l.includes('gold')); for (const id of l) assert.ok(CARGO[id], id); }
  for (const c of Object.values(CARGO)) { assert.ok([1, 2, 3].includes(c.w)); assert.ok(c.name.every(Boolean)); assert.equal(c.name.length, 2); if (c.loot) assert.ok(LOOT[c.loot[0]] && c.loot[1] > 0); if (c.v < 1) assert.ok(c.gag?.every(Boolean), c.id + ' 要有一句笑话'); }
});
test('值钱的六样：每套舱单正好三样；名字里写几件就开出几件；一箱值多少彼此差不多，不值钱的差得远', () => {
  const rich = Object.values(CARGO).filter((c) => c.v > 1), ZH = { 一: 1, 两: 2, 三: 3, 四: 4, 十: 10 }, EN = { A: 1, Two: 2, Three: 3, Four: 4, Ten: 10 }; assert.deepEqual(rich.map((c) => c.id).sort(), Object.keys(CRANE.box).sort()); for (const l of LISTS) assert.equal(l.filter((id) => CARGO[id].v > 1).length, 3);
  for (const c of rich) { const [n, each] = CRANE.box[c.id], zh = /^([一两三四十])[根袋捆包幅]/.exec(c.name[0]), en = c.name[1].split(' ')[0]; assert.equal(c.loot[1], n); assert.equal(c.each, each); assert.ok(Math.abs(c.v - n * each) < 1e-9); if (zh) assert.equal(ZH[zh[1]], n, c.name[0]); else assert.equal(n, 1, c.name[0]); assert.equal(EN[en], n, c.name[1]); }
  const v = rich.map((c) => c.v); assert.ok(Math.max(...v) / Math.min(...v) < 1.25, v.join(' ')); assert.ok(Object.values(CARGO).every((c) => c.v > 1 || c.v <= 0.5));
});
for (const [i, list] of LISTS.entries()) test(`第 ${i + 1} 套 × ${N} 晚：六箱全敲加线索，答案唯一而且是对的`, () => {
  const rng = makeRng(1000 + i); let moved = 0;
  for (let k = 0; k < N; k++) {
    const n = k % 4 ? CRANE.clues.later : CRANE.clues.first, m = make(list, n, rng); moved += m.list.join() !== list.join(); assert.equal(m.clues.length, n); assert.deepEqual(m.at.slice().sort(), m.list.slice().sort());
    for (const c of m.clues) assert.ok(holds(c, m.at), '线索是假话'); assert.equal(new Set(m.clues.map((c) => JSON.stringify(c))).size, n, '线索重样');
    if (k % 20 === 0) { const s = solve(m.list, m.clues, box(m.at)); assert.deepEqual(s, [m.at]); const more = extraClue(m.list, m.at, m.clues, rng); assert.ok(holds(more, m.at)); assert.ok(solve(m.list, [...m.clues, more]).length <= solve(m.list, m.clues).length); }
    else if (k % 20 === 1) assert.ok(solve(m.list, m.clues, {}).some((a) => a.join() === m.at.join()));
  } assert.ok(moved < N * .06, `换了 ${moved} 次舱单`);
});
test('第一次去：第一套舱单，头一条直接说金条在哪一列', () => { const r = makeRng(5); for (let k = 0; k < 400; k++) { const m = make(LISTS[0], CRANE.clues.first, r, { first: true }); assert.deepEqual(m.list, LISTS[0]); const [c] = m.clues, col = m.at.indexOf('gold') % 3; assert.equal(c.x, 'gold'); assert.equal(c.k, ['left', 'mid', 'right'][col]); } });
test('抽不到就换舱单，不会死循环', () => {
  const hard = ['tub', 'anvil', 'lion', 'gold', 'cat', 'paper'], r = makeRng(9), shuffle = r.shuffle; let moved = 0, n = 0, most = 0; r.shuffle = (l) => { n++; return shuffle.call(r, l); }; for (let k = 0; k < 60; k++) { n = 0; const m = make(hard, 2, r); moved += m.list.join() !== hard.join(); assert.equal(solve(m.list, m.clues, box(m.at)).length, 1); most = Math.max(most, n); } // 四样一样沉，两条线索多半分不开
  assert.ok(moved > 5, `换了 ${moved} 次`); assert.ok(most < 1200, `最多的一次洗了 ${most} 回牌`); // 数次数，不看钟：机器忙的时候秒数不作准。现在最多 579 回，一套舱单抽满是 400
});
test('线索：十三种都会出，中英文字都有，货名填得进去', () => {
  const r = makeRng(3), kinds = new Set(); for (let k = 0; k < 1500; k++) for (const c of make(LISTS[k % 8], 3, r).clues) { kinds.add(c.k); const s = clueText(c); assert.ok(s && !/[{}]|undefined/.test(s), s); }
  assert.deepEqual([...kinds].sort(), Object.keys(CLUES).sort()); for (const c of Object.values(CLUES)) { assert.equal(c.length, 2); assert.ok(c.every(Boolean)); assert.equal(c[0].includes('{b}'), c[1].includes('{b}')); }
});
test('同种子同题', () => { for (let s = 1; s < 60; s++) assert.deepEqual(make(LISTS[s % 8], 2, makeRng(s)), make(LISTS[s % 8], 2, makeRng(s))); assert.deepEqual([3, 2, 1], ['gold', 'coin', 'wig'].map(weight)); });
