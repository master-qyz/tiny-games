// 五招手艺：门槛、一单最多学一招、轮到了才学：node --test tools/skills.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { SKILLS, SKILL_IDS } from '../src/data/skills.js';
import { SKILL } from '../src/data/tune.js';
import { TREATS } from '../src/data/chapters.js';
import { fresh } from '../src/game/fresh.js';
import { fix, modList } from '../src/game/kit.js';
import { count, learn, learned, left, lesson, ready } from '../src/game/skills.js';

const NEED = { slide: ['scoop', 400], brick: ['stack', 120], bank: ['hoop', 40], spree: ['box', 40], ride: ['push', 12] };
test('五招、各记各的次数、门槛照稿子', () => { assert.deepEqual(SKILL_IDS, Object.keys(NEED)); for (const id in NEED) { assert.equal(SKILLS[id].move, NEED[id][0]); assert.equal(SKILL[id].need, NEED[id][1]); assert.ok(SKILLS[id].name && SKILLS[id].tip); } assert.deepEqual(Object.keys(fresh(0).skill.n).sort(), Object.values(NEED).map((x) => x[0]).sort()); });
test('差一次不行，够了才行，学过就不再提', () => { for (const id in NEED) { const [m, n] = NEED[id], d = fresh(0); count(d, { [m]: n - 1 }); assert.equal(ready(d, id), false); assert.deepEqual(left(d, id), { n: n - 1, need: n }); count(d, { [m]: 1 }); assert.equal(ready(d, id), true); for (const o of SKILL_IDS) if (o !== id) assert.equal(ready(d, o), false); learn(d, id); learn(d, id); assert.deepEqual(d.skill.has, [id]); assert.equal(ready(d, id), false); assert.equal(left(d, id).n, n); } });
test('一单最多学一招：五样都够了，也只教今晚轮到的那招；没轮到、次数不够都不教', () => {
  const d = fresh(0); count(d, { scoop: 9999, stack: 9999, hoop: 9999, box: 9999, push: 9999 }); assert.deepEqual(learned(d), [], '结算那一刻不会突然学会'); assert.equal(lesson(d, { treat: null }), null); assert.equal(lesson(d, { treat: 'ev.rain' }), null); assert.equal(lesson(d, null), null);
  let nights = 0; for (const id of ['brick', 'slide', 'ride', 'bank', 'spree']) { const got = lesson(d, { treat: 'skill.' + id }); assert.equal(got, id); learn(d, got); nights++; assert.equal(learned(d).length, nights); assert.equal(lesson(d, { treat: 'skill.' + id }), null, '教过不再教'); } assert.deepEqual(learned(d), SKILL_IDS, '按表里的次序'); assert.equal(lesson(fresh(0), { treat: 'skill.slide' }), null);
});
test('学会了就跟着口袋装进名单，不占格', () => { const d = fresh(0); learn(d, 'bank'); learn(d, 'slide'); assert.deepEqual(modList(fix(d, d.kit.sets[0])).heist, ['skill/slide', 'skill/bank']); });
test('坏数据：负数、缺项、不认识的招都不出事', () => { const d = fresh(0); count(d, { scoop: -5, box: 3 }); count(d, null); count(d, {}); assert.deepEqual(d.skill.n, { scoop: 0, stack: 0, hoop: 0, box: 3, push: 0 }); learn(d, 'fly'); d.skill.has.push('zzz'); assert.deepEqual(learned(d), []); assert.equal(ready(d, 'zzz'), false); assert.equal(ready(d, 'constructor'), false); assert.equal(lesson(d, { treat: 'skill.zzz' }), null); });
test('编排表里的五招和这里的名字一样', () => { if (!TREATS) return; const t = TREATS.map((x) => x.id).filter((x) => x.startsWith('skill.')); if (t.length) assert.deepEqual(t.map((x) => x.slice(6)).sort(), SKILL_IDS.slice().sort()); });
