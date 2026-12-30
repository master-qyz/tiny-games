// 零号金库的规则：地图、八处关口三种过法、失手以后谁来、存档、道具页要的图标、演出要的声音：node --test tools/finale.test.mjs
// 画面里真走一遍的在 tools/story/act1.mjs（node tools/bot-story.mjs act1）
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { auditZero, ZERO } from './map/zero.mjs';
import { ACT_FAIL, GATES, GATE_IDS, SHOTS } from '../src/data/finale.js';
import { MAPS } from '../src/data/maps/zero.js';
import { CREW, ITEMS, TEXT } from '../src/data/kit.js';
import { FOLK } from '../src/data/folk.js';
import { SHOP_AT } from '../src/data/town.js';
import { FINALE } from '../src/data/tune.js';
import { SFX_NAMES } from '../src/audio/sfx.js';
import { LOOP_NAMES } from '../src/audio/loops.js';
import { HAPTIC } from '../src/audio/sfxStory.js';
import { ICONS } from '../src/ui/icons/zero.js';
import { fresh } from '../src/game/fresh.js';
import { State } from '../src/game/state.js';
import { createRun } from '../src/game/run.js';
import { fix } from '../src/game/kit.js';
import { actDone, gateState, planNight } from '../src/game/story.js';

const src = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8'), DIR = 'heist/finale/', files = readdirSync(new URL('../src/' + DIR, import.meta.url)).filter((f) => f.endsWith('.js'));
const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); } }; };
const late = (act = 1) => { const d = fresh(3); d.story.ch = 7; d.stat.runs = 58; d.story.finale.act = act; return d; }, card = () => ({ id: 'zero:zero', place: 'zero', kind: 'zero', tier: 1, manifest: 'plain', seed: 77 });
const ACT = (n) => GATE_IDS.filter((id) => GATES[id].act === n);

test('三张图：每一关的站位、走道、绕路都查过，没有一条不合格', () => { assert.deepEqual([...ZERO].sort(), ['drill', 'zero1', 'zero2']); for (const id of ZERO) { const { bad, lines } = auditZero(id); assert.deepEqual(bad, [], id); assert.ok(lines.length > 0, id); } });

test('八处关口：两幕各四处，次序写死，地图上都有，配的道具真有这件', () => {
  assert.deepEqual(ACT(1), ['plate', 'keys', 'queue', 'nap']); assert.deepEqual(ACT(2), ['three', 'block', 'twin', 'march']); assert.deepEqual(SHOTS, ACT(1));
  for (const n of [1, 2]) assert.deepEqual(MAPS['zero' + n].gates.map((g) => g.id), ACT(n)); for (const id of GATE_IDS) { const g = GATES[id]; for (const k of g.any) assert.ok(ITEMS[k] && TEXT[k], `${id} 的 ${k}`); assert.ok(g.slow <= 30, `${id} 笨办法要 ${g.slow} 秒`); for (const w of ['kit', 'friend', 'slow']) assert.ok(g.tip[w].every(Boolean), id + w); assert.ok(FOLK[g.shop === 'garage' ? 'bear' : SHOP_AT[g.shop].who], id + ' 没人来帮忙'); }
});

test('way() 三种：带对了 kit，店三级或卡住过 friend，都没有 slow；带对了排在街坊前面', () => {
  for (const id of GATE_IDS) {
    const d = late(), g = GATES[id], bare = { items: [], crew: [] }, way = (k = bare) => gateState(d, k)[id]; assert.equal(way(), 'slow', id);
    for (const k of g.any) { assert.equal(way({ items: [k], crew: g.crew ? ['bear'] : [] }), 'kit', `${id} ${k}`); if (g.crew) assert.equal(way({ items: [k], crew: [] }), 'slow', id + ' 还差一个伙计'); }
    d.street.shops[g.shop] = 2; assert.equal(way(), 'slow', id); d.street.shops[g.shop] = 3; assert.equal(way(), 'friend', id); assert.equal(way({ items: [g.any[0]], crew: g.crew ? ['bear'] : [] }), 'kit', id); d.street.shops[g.shop] = 0; assert.equal(way(), 'slow', id); d.story.finale.friends[id] = true; assert.equal(way(), 'friend', id);
  }
});

test('失手：什么都不扣，卡住那一关的店主下回来；再失手换下一位；四位都来了就不再加', () => {
  for (const act of [1, 2]) for (const at of ACT(act)) {
    const d = late(act), keep = () => { const { finale, ...story } = d.story; void finale; return JSON.stringify([d.cash, d.gear, d.kit, d.relics, d.street, d.stat, d.night.no, d.night.quits, story]); }, was = keep(), n = act - 1;
    assert.equal(actDone(d, act, false, at), at); assert.equal(gateState(d, null)[at], 'friend'); assert.equal(d.story.finale.act, act, '还是这一幕'); assert.equal(d.story.finale.fails[n], 1); const all = [at]; for (let i = 0; i < 3; i++) all.push(actDone(d, act, false, at)); assert.deepEqual([...all].sort(), [...ACT(act)].sort()); assert.equal(actDone(d, act, false, at), null); assert.equal(d.story.finale.fails[n], 5); assert.equal(keep(), was, '失手扣了东西');
  }
  assert.equal(ACT_FAIL.length, 3);
});

test('每幕单独记：过一幕进一格，关网页回来还是这一幕，退出次数和失手数都不动', () => {
  const disk = mem(), a = new State(disk); a._swap(late(1)); for (const act of [1, 2, 3]) {
    const run = createRun(a.d, card()); assert.equal(run.plan.act, act); a.depart(run); assert.ok(a.d.out); const f0 = JSON.stringify(a.d.story.finale), q0 = [a.d.night.quits, a.d.stat.quits, a.d.stat.busts, a.d.cash];
    const b = new State(disk); b.load(); const r = b.resumeOut(); assert.deepEqual([r.kind, r.sum], ['zero', null]); assert.equal(b.d.out, null); assert.equal(JSON.stringify(b.d.story.finale), f0, `第 ${act} 幕关了网页`); assert.deepEqual([b.d.night.quits, b.d.stat.quits, b.d.stat.busts, b.d.cash], q0); assert.equal(createRun(b.d, card()).plan.act, act);
    a.load(); a.pull(); actDone(a.d, act, true); a.close(run); assert.equal(a.d.story.finale.act, act + 1); const c = new State(disk); c.load(); assert.equal(c.d.story.finale.act, act + 1, '过了就落盘'); assert.equal(c.d.out, null);
  }
});

test('三幕、借拖车那单带不了小跑车和拖斗，别的照带；存档里那一套不改', () => {
  const d = late(1); for (const k in d.street.shops) d.street.shops[k] = 3; d.special.done = { casino: 1, mansion: 1 }; d.kit.sets[0] = { name: '', items: ['trailer', 'mitts'], crew: [], seat: 'rabbit' }; const was = JSON.stringify(d.kit);
  for (const act of [1, 2, 3]) { d.story.finale.act = act; const p = planNight(d, 'zero', 5); assert.deepEqual(p.forbid, ['roadster', 'trailer']); const run = createRun(d, card()); assert.deepEqual(run.kit.items, ['mitts']); assert.ok(!run.mods.escape.includes('road/trailer')); }
  assert.deepEqual(fix(d, { items: ['roadster', 'strap', 'tray', 'skates'] }, { forbid: ['roadster', 'trailer'] }).items, ['tray', 'skates']); assert.equal(JSON.stringify(d.kit), was); void CREW;
});

test('道具页要的八个图标齐全；关口和拖猫用到的声音、数字都有', () => {
  assert.deepEqual(Object.keys(ICONS).sort(), GATE_IDS.map((id) => 'gate_' + id).sort());
  for (const f of files) { const t = src(DIR + f); for (const [, n] of t.matchAll(/\.play\('([a-zA-Z0-9_]+)'(?! \+)/g)) assert.ok(SFX_NAMES.includes(n), `${f} 用了没有的声音 ${n}`); for (const [, n] of t.matchAll(/\.loop\('([a-zA-Z0-9_]+)'/g)) assert.ok(LOOP_NAMES.includes(n), `${f} 用了没有的循环声 ${n}`); }
  for (let i = 1; i <= 6; i++) assert.ok(SFX_NAMES.includes('zpart' + i)); for (let i = 1; i <= 8; i++) assert.ok(SFX_NAMES.includes('homelamp' + i)); for (const n in HAPTIC) assert.ok(SFX_NAMES.includes(n), n + ' 只有震动没有声音');
  assert.deepEqual([FINALE.friend <= 4, FINALE.act2.every, FINALE.act2.max], [true, 16, 4]);
});
