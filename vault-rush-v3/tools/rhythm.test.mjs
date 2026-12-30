// 节奏：六个种子各打一局，任意连着三晚里至少一晚有新东西。怎么算“新”、怎么打在 tools/rhythm.mjs 头上。
//   node --test tools/rhythm.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { ECO } from '../src/data/tune.js';
import { SHOPS } from '../src/data/street.js';
import { SEEDS, WHO, live, rhythm } from './rhythm.mjs';

const where = (x) => x.log.slice(Math.max(0, x.at - x.gap - 1), x.at + 1).map((y) => `${y.no} ${y.place} ${y.nov.join('、') || '—'}`).join('；');
for (const who in WHO) test(`${who}：全放行以后，六个种子都没有连着三晚没新东西`, () => live(false, () => {
  for (const s of SEEDS) { const x = rhythm(s, { who: WHO[who] }); assert.ok(x.ended, `种子 ${s} 没到结局`); assert.ok(x.gap <= 2, `种子 ${s} 连着 ${x.gap} 晚没新东西：${where(x)}`); assert.deepEqual(x.crowded,[]); if (who === '普通') assert.ok(x.first >= 10 && x.first <= 12, `种子 ${s} 第一次大活在第 ${x.first} 单`); else assert.ok(x.first <= 12, `种子 ${s} 第一次大活拖到第 ${x.first} 单`); }
}));
test('换五十个种子，照推荐买的普通人一样合格；慢手也有八成多的局合格，最坏不超过六晚（开店降价以前是五十局里十三局不合格）', () => live(false, () => {
  const go = (who) => Array.from({ length: 50 }, (_, i) => rhythm(i + 100, { who: WHO[who] })), a = go('普通'), b = go('慢手'); assert.ok(a.filter((x) => x.gap > 2).length <= 1, `普通 ${a.filter((x) => x.gap > 2).length} 局`); assert.ok(b.filter((x) => x.gap > 2).length <= 8, `慢手 ${b.filter((x) => x.gap > 2).length} 局`); assert.ok(b.every((x) => x.gap <= 6), `慢手最坏 ${Math.max(...b.map((x) => x.gap))} 晚`);
}));
test('新一章的头两家店比上一章剩下的摆设便宜或差不多：先开店，再摆花', () => { assert.ok(ECO.cost.open <= ECO.cost.plaza); for (const id in SHOPS) if (SHOPS[id].open) assert.ok(SHOPS[id].price[0] < SHOPS[id].price[1], id); });
