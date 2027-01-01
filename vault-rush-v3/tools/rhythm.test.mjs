// 节奏：六个种子各打一局，任意连着三晚里至少一晚有新东西。怎么算“新”、怎么打在 tools/rhythm.mjs 头上。
//   node --test tools/rhythm.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { price } from '../src/game/eco.js';
import { fresh } from '../src/game/fresh.js';
import { PLAZA, SHOPS } from '../src/data/street.js';
import { SEEDS, WHO, live, rhythm } from './rhythm.mjs';

const where = (x) => x.log.slice(Math.max(0, x.at - x.gap - 1), x.at + 1).map((y) => `${y.no} ${y.place} ${y.nov.join('、') || '—'}`).join('；');
for (const who in WHO) test(`${who}：全放行以后，六个种子都没有连着三晚没新东西`, () => live(false, () => {
  for (const s of SEEDS) { const x = rhythm(s, { who: WHO[who] }); assert.ok(x.ended, `种子 ${s} 没到结局`); assert.ok(x.gap <= 2, `种子 ${s} 连着 ${x.gap} 晚没新东西：${where(x)}`); assert.deepEqual(x.crowded,[]); assert.ok(!x.log.some((y,i) => y.waiting && x.log[i-1]?.waiting), `种子 ${s} 连着两晚交货都只差修街`); if (who === '普通') assert.ok(x.first >= 10 && x.first <= 12, `种子 ${s} 第一次大活在第 ${x.first} 单`); else assert.ok(x.first <= 12, `种子 ${s} 第一次大活拖到第 ${x.first} 单`); }
}));
test('换五十个种子，照推荐买的普通人一样合格；慢手也有八成多的局合格，最坏不超过六晚（开店降价以前是五十局里十三局不合格）', () => live(false, () => {
  const go = (who) => Array.from({ length: 50 }, (_, i) => rhythm(i + 100, { who: WHO[who] })), a = go('普通'), b = go('慢手'); assert.ok(a.filter((x) => x.gap > 2).length <= 1, `普通 ${a.filter((x) => x.gap > 2).length} 局`); assert.ok(b.filter((x) => x.gap > 2).length <= 8, `慢手 ${b.filter((x) => x.gap > 2).length} 局`); assert.ok(b.every((x) => x.gap <= 6), `慢手最坏 ${Math.max(...b.map((x) => x.gap))} 晚`);
}));
test('小摆设比开店便宜，各店开门、二级、三级依次涨价，小活那章也一样', () => {
  const d = fresh(0);
  for (const id of ['lamp','chess','line','grill']) assert.ok(PLAZA[id].price < SHOPS.tea.price[0],id);
  for (const id of ['grocer','barber']) assert.ok(PLAZA.lantern.price < SHOPS[id].price[0],id);
  for (const id in SHOPS) {
    const s = SHOPS[id]; assert.ok(s.price[0] < s.price[1],id); d.street.shops[id] = 2;
    for (let ch = s.two; ch <= 8; ch++) { d.story.ch = ch; assert.ok(price(d,'shop:' + id) > s.price[1],`${id} 第 ${ch} 章`); }
  }
});
