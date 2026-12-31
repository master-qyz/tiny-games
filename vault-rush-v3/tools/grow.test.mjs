// 成长：等级、技能、建议、下一步：node --test tools/grow.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { GEAR, GEAR_IDS } from '../src/data/gear.js';
import { SHOP_IDS } from '../src/data/street.js';
import { BRANCHES, TALENTS, TALENT_IDS } from '../src/data/talents.js';
import { SOON } from '../src/data/ready.js';
import { stageOf, stageUp, gearLevels, vanLevels, vanNote, gearNote } from '../src/data/stages.js';
import { ECO, XP } from '../src/data/tune.js';
import { advise } from '../src/game/advise.js';
import { buy, canBuy } from '../src/game/eco.js';
import { fresh } from '../src/game/fresh.js';
import { goal, pageOf } from '../src/game/goal.js';
import { addXp, bar, levelOf, need, points } from '../src/game/level.js';
import { ensure } from '../src/game/night.js';
import { novelty, playCard, shopping } from '../src/game/storyScript.js';

const NOW = [...SOON], open = () => SOON.clear(), shut = () => { SOON.clear(); NOW.forEach((x) => SOON.add(x)); };
const PAGES = ['gear', 'van', 'skill', 'street', 'job', 'lamps'];

test('等级：越往后要得越多，经验条算得出整级和零头，满级不再涨', () => {
  for (let lv = 1; lv < XP.max; lv++) assert.ok(need(lv + 1) > need(lv)); let sum = 0; for (let lv = 1; lv < 12; lv++) { assert.equal(levelOf(sum), lv); assert.equal(bar(sum).have, 0); if (sum) assert.equal(levelOf(sum - 1), lv - 1); sum += need(lv); }
  assert.equal(bar(need(1) / 2).k, .5); const top = bar(1e9); assert.equal(top.lv, XP.max); assert.equal(top.k, 1); assert.equal(top.max, true); assert.equal(bar(undefined).lv, 1);
  const d = fresh(); assert.equal(points(d), 0); const x = addXp(d, need(1) + need(2) + 5); assert.deepEqual([x.lv0, x.lv1, x.ups, x.pts, x.bar1.have], [1, 3, 2, 2 * XP.points, 5]); assert.equal(points(d), 2 * XP.points);
});
test('技能：三支各四样，每样五级，一点一级', () => {
  assert.equal(BRANCHES.length, 3); assert.equal(TALENT_IDS.length, 12); for (const b of BRANCHES) assert.equal(TALENT_IDS.filter((id) => TALENTS[id].branch === b.id).length, 4, b.id); for (const id of TALENT_IDS) assert.equal(TALENTS[id].max, 5);
});
test('外形：等级表直接就是存档的级数，换样那几级和铭牌对得上', () => {
  const d = fresh(); for (const id of GEAR_IDS) { const g = GEAR[id]; for (let lv = 1; lv <= g.max; lv++) { d.gear[id] = lv; const i = g.at.indexOf(lv), all = { ...vanLevels({ d }), ...gearLevels({ d }) }; assert.equal(all[id], lv, id); assert.equal(stageUp(id, lv), i < 0 ? '' : g.look[i]); assert.equal(stageOf(id, lv), g.at.filter((n) => n <= lv).length); const say = g.group === 'van' ? vanNote(id, lv) : gearNote(id, lv); assert.ok(say, `${id} ${lv} 级铭牌没有字`); } }
});
test('建议：照上一单说话，最值的在前，买满的、买不了的不出现', () => {
  open(); try {
    const d = fresh(); d.stat.runs = ECO.skillAt; d.cash = 1500000; const S = { ok: true, left: 0, full: {}, dent: 1, grabs: 0, stars: 1, lost: 0, fell: 0 }, top = (snap, kind = 'gear') => { d.street.snap = snap && { ...S, ...snap }; return advise(d, kind); };
    assert.equal(top({ full: { van: true }, left: 6 })[0].key, 'gear:cargo'); assert.match(top({ full: { van: true }, left: 6 })[0].why, /6/); assert.equal(top({ full: { bag: true } })[0].key, 'gear:backpack'); assert.equal(top({ full: { stack: true }, carryMax: 8 })[0].key, 'gear:exo');
    assert.ok(top({ roadBust: true, ok: false }).findIndex((x) => x.key === 'gear:armor') < 2); assert.ok(top({ grabs: 3 }).slice(0, 5).some((x) => x.key === 'gear:vest')); assert.ok(top(null).length === GEAR_IDS.length); assert.ok(top(null).every((x) => x.why && x.gain && x.ok === canBuy(d, x.key).ok));
    d.gear.cargo = GEAR.cargo.max; assert.ok(!top({ full: { van: true } }).some((x) => x.key === 'gear:cargo')); assert.deepEqual(top({}, 'tal'), [], '没有点数就不提技能'); d.xp = 1e4; const t = top({ busted: true, ok: false, grabs: 4 }, 'tal'); assert.equal(t.length, 12); assert.equal(t[0].key, 'tal:escape');
    d.cash = GEAR.backpack.price[0]; const all = advise(d); assert.ok(all.findIndex((x) => !x.ok) > all.findLastIndex((x) => x.ok), '买得起的在前'); d.cash = 1e9; assert.ok(advise(d, 'shop').every((x) => SHOP_IDS.includes(x.key.slice(5))));
  } finally { shut(); }
});
/** 照剧本打 n 单，每次回来、买完都看一眼“下一步” */
function walk(n, spend) { const d = fresh(0), out = []; d.seed = 20260; const look = (when) => { const g = goal(d); out.push({ ...g, no: d.stat.runs, when, d: JSON.stringify(d) }); }; look('开局'); for (let i = 0; i < n && !d.story.ended; i++) { playCard(d, ensure(d).slice().sort((a, b) => novelty(d, b) - novelty(d, a))[0]); look('回来'); spend(d); look('买完'); } return out; }
for (const [name, on] of [['现在开放的内容', false], ['全部内容', true]]) test(`下一步（${name}）：从新档到结局每一刻都正好有一条，字、去处、进度都是好的，一直在换`, () => {
  if (on) open(); try {
    const W = walk(on ? 90 : 30, shopping), bad = []; for (const g of W) { const [kind, id] = String(g.go.key || '').split(':'); if (!g.id || !g.text || /undefined|NaN|null/.test(g.text + g.reward) || !PAGES.includes(g.go.page) || !(g.need > 0) || !(g.have >= 0 && g.have <= g.need) || !['n', 'cash'].includes(g.unit)) bad.push(`${g.no} ${g.when} ${g.id} ${g.text}`); if (id && ['gear', 'tal'].includes(kind)) { if (!['cash', 'point', null].includes(canBuy(JSON.parse(g.d), g.go.key).why)) bad.push(`${g.no} ${g.when} ${g.text}：买不了`); } }
    assert.deepEqual(bad, []); const ids = [...new Set(W.map((g) => g.id))]; for (const id of ['first', 'gear', 'shop', 'street', 'big', 'bank', ...(on ? ['prep', 'cat', 'lamps'] : [])]) assert.ok(ids.includes(id), '没出现过 ' + id); let same = 0, most = 0, last = ''; for (const g of W.filter((x) => x.when === '回来')) { const k = `${g.id}${g.text}${g.have}`; same = k === last ? same + 1 : 0; last = k; if (g.no < (on ? 45 : 14)) most = Math.max(most, same); } // 现在开放到第二章为止：后面只剩修街，推演的人又不攒钱，同一条会挂很久 assert.ok(most < 7, `同一条挂了 ${most + 1} 单`);
  } finally { shut(); }
});
test('下一步：第一单 → 第一件装备 → 技能点 → 第一家店，点“去看看”去对的页', () => {
  const d = fresh(0); d.seed = 3; assert.deepEqual([goal(d).id, goal(d).go.page], ['first', 'job']); playCard(d, ensure(d)[0]); const g = goal(d); assert.equal(g.id, 'gear'); assert.equal(g.go.page, pageOf(g.go.key)); assert.ok(buy(d, g.go.key).ok, '叫人买的一定买得起'); assert.equal(goal(d).id,'search'); playCard(d,ensure(d)[0]); assert.ok(buy(d,'gear:cargo').ok); playCard(d,ensure(d)[0]); const t = goal(d); assert.equal(t.id, 'skill'); assert.equal(t.go.page, 'skill'); assert.ok(buy(d, t.go.key).ok);
  playCard(d,ensure(d)[0]); assert.equal(d.street.loan,'wok'); playCard(d,ensure(d)[0]); const s = goal(d); assert.equal(s.id, 'shop'); assert.deepEqual([s.go.page, s.unit, s.need], ['street', 'cash', canBuy(d, s.go.key).cost]); d.cash = 1e6; assert.ok(buy(d, s.go.key).ok); assert.notEqual(goal(d).id, 'shop'); assert.equal(ECO.gift.length, 2);
});
test('看建议、看下一步都不改存档', () => { const d = fresh(0); d.cash = 1e5; const was = JSON.stringify(d); advise(d); goal(d); assert.equal(JSON.stringify(d), was); });
