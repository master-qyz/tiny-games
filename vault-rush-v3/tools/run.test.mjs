// 一单的数据包：同种子同结果、每家每档都建得出、字段齐、名单对：node --test tools/run.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { PLACES, banks, specials, placeOf } from '../src/data/places.js';
import { PERK, BODY, CHAIN, STORY } from '../src/data/tune.js';
import { GEAR, GEAR_IDS } from '../src/data/gear.js';
import { TALENT_IDS } from '../src/data/talents.js';
import { SHOP_IDS } from '../src/data/street.js';
import { TIER_RULES } from '../src/data/chapters.js';
import { EVENTS } from '../src/data/deals.js';
import { SCHOOLS } from '../src/data/kit.js';
import { fresh } from '../src/game/fresh.js';
import { SOON } from '../src/data/ready.js';
import { fair, fairGear, mult, par } from '../src/game/eco.js';
import { STAT_IDS, stats } from '../src/game/stats.js';
import { createRun, modIds, previewHand } from '../src/game/run.js';
import { fix } from '../src/game/kit.js';

const clone = (o) => JSON.parse(JSON.stringify(o)), save = (ch = 1, o = {}) => { const d = fresh(0); d.seed = 5; d.story.ch = ch; d.stat.runs = 3; d.gear = fairGear(ch); return Object.assign(d, o); };
const card = (place, o = {}) => ({ id: 'bank:' + place, place, kind: placeOf(place).kind === 'special' ? 'special' : placeOf(place).kind === 'finale' ? 'zero' : 'bank', tier: 1, manifest: 'plain', seed: 4242, hint: null, hits: false, bounty: null, pay: 0, shadow: null, badge: null, script: null, ...o });
/** 施工总图 1.3 的字段名单。场景和插件只许写这里有的 */
const FIELDS = `no seed place map rank skin route ch tier plan mult par night sp hand kit relic mods stats time quiet0 stars0
  over kitUse cargo spilled count seized overT alarmAt alarmBy stars grabs hearts boxes smashed hoops bestStack perfectArt trips loud afterBell moves rooms drills clear left used chase tally jobOk miniOk
  stackFell swish dodges downs heavyN crewN quietMax vanFull swapped decoy rolled whole stuck busted quit empty how
  chainN armor0 warOf bigHome keep settled ok sum lost nearMiss nearCash wrecks armorLeft jumped beatTrain escaped roadSecs`.split(/\s+/);

test('字段和总图一样多：一个不多一个不少，也没有 undefined', () => { const r = createRun(save(), card('corner')); assert.deepEqual(Object.keys(r).sort(), [...FIELDS].sort()); for (const k in r) assert.notEqual(r[k], undefined, k); for (const k of ['seed', 'night', 'rooms', 'items', 'trophyRoom', 'locks', 'relicRoom', 'cutOrder', 'total']) assert.ok(k in r.hand, 'hand.' + k); for (const k of ['items', 'crew', 'signs', 'tool', 'tool2', 'loan', 'road', 'lv', 'name', 'shell', 'has', 'temp']) assert.ok(k in r.kit, 'kit.' + k); });
test('同一张卡、同一个种子，两次逐字段一样；不动存档；换种子牌的种子也换', () => {
  for (const p of PLACES) for (const ch of [1, 4, 8]) { const d = save(ch), was = JSON.stringify(d), a = createRun(d, card(p.id)), b = createRun(d, card(p.id)); assert.deepEqual(clone(a), clone(b), p.id); assert.notEqual(a.cargo, b.cargo); assert.equal(JSON.stringify(d), was, p.id + ' 改了存档'); assert.equal(a.hand.seed, 4242); assert.equal(createRun(d, card(p.id, { seed: 9 })).hand.seed, 9); }
});
test('先翻开看和真打的是同一副牌', () => { for (const p of PLACES) for (const tier of [1, 2, 3]) { const d = save(6), c = card(p.id, { tier, manifest: 'gold' }); assert.deepEqual(clone(previewHand(d, c)), clone(createRun(d, c).hand), p.id); const o = { force: { ch: 3, gear: 'fair', tier } }; assert.deepEqual(clone(previewHand(d, c, o)), clone(createRun(d, c, o).hand)); } });
test('每家每档每章都建得出来，数字都是数', () => {
  const bad = (o, at) => { if (typeof o === 'number') assert.ok(Number.isFinite(o), at); else if (o && typeof o === 'object') for (const k in o) bad(o[k], `${at}.${k}`); };
  for (const p of PLACES) for (const tier of [1, 2, 3]) for (let ch = 1; ch <= 8; ch++) { const r = createRun(save(ch), card(p.id, { tier }), { force: { gear: 'fair', tier } }); bad(r, `${p.id}/${tier}/${ch}`); assert.equal(r.place, p); assert.equal(r.ch, ch); assert.ok(r.rank >= 0 && r.rank <= 5); assert.equal(r.route, p.route); assert.equal(r.stars0, Math.min(5, p.stars)); if (p.kind === 'bank') { assert.equal(r.tier, tier); assert.equal(r.mult, mult(p, tier, ch)); assert.equal(r.par, par(p, tier, ch)); } if (p.kind === 'special') { assert.ok(r.sp); assert.ok(r.rank >= p.rank); } else assert.equal(r.sp, null); assert.equal(r.time, r.quiet0); }
});
test('空卡 = 新档第一单', () => { const d = fresh(0); d.seed = 77; const r = createRun(d); assert.equal(r.no, 1); assert.equal(r.place.id, 'corner'); assert.equal(r.plan.fixed, 'first'); assert.equal(r.time, STORY.first.quiet); assert.equal(r.plan.guards, STORY.first.guards); assert.ok(r.seed > 0 && r.seed < 2 ** 28); assert.ok(r.mods.heist.includes('coach/first')); d.seed = -5; assert.ok(createRun(d).seed > 0); });
test('安静时间 = 地点 + 干扰器 + 大活放宽；剧本指定的说了算', () => { const d = save(3); d.gear.jammer = 2; const t = (plan) => createRun(d, card('savings'), { force: { plan } }).time, J = 100 + stats(d).timeBonus; assert.ok(J > 100); assert.equal(t({ time: null, ease: 0 }), J); assert.equal(t({ time: null, ease: 2 }), J + 2 * STORY.easeQuiet); assert.equal(t({ time: 110, ease: 2 }), 110); });
test('调试、战书的 force：指定章、底子、档、规矩、老物件，不动真存档', () => {
  const d = save(2), was = JSON.stringify(d), f = (force, place = 'savings') => createRun(d, card(place), { force });
  assert.equal(f({ ch: 5 }).ch, 5); assert.equal(f({ ch: 5 }).stats.hasWinch, true); assert.equal(f({ gear: { cargo: 14 } }).stats.vanSlots, 48); assert.equal(f({ gear: 'fair' }, 'reserve').stats.vanSlots, stats({ ...d, gear: fair('reserve') }).vanSlots); assert.equal(f({ tier: 3 }).tier, 3); assert.equal(f({ plan: { jackOff: true, cutAt: 'x' } }).plan.jackOff, true);
  assert.deepEqual(f({ relic: 'chair' }).relic, { night: 1, id: 'chair', state: 'hint' }); assert.deepEqual(f({ relic: { id: 'chair', night: 3 } }).relic, { night: 3, id: 'chair', state: 'hint' }); assert.equal(f({ relic: null }).relic, null); assert.equal(f({ war: 'w1' }).warOf, 'w1'); assert.equal(f({ night: 'boss', butler: true }, 'mansion').sp.night, 'boss'); assert.equal(JSON.stringify(d), was);
  const k = createRun(d, card('savings'), { kit: { items: ['hammer'], crew: [], seat: 'bear' }, force: { kit: true } }).kit; assert.deepEqual(k.items, ['hammer']); assert.equal(k.has.hammer, true); assert.equal(k.has.horn, undefined); assert.ok(k.crew.some((c) => c.id === 'bear' && c.seat));
  assert.deepEqual(fix(d, { items: ['hammer', 'wok', 'nope'], crew: [] }, { force: true, forbid: ['wok'] }).items, ['hammer']);
});
test('连环劫的一站：第几站、临时道具排在后面不占格、车只修好一部分', () => { const d = save(6); d.chain = { n: 3, temp: ['horn'], used: ['corner'], step: 'cards' }; d.street.snap = { dent: .5 }; const r = createRun(d, card('savings'), { chain: true }); assert.equal(r.chainN, 3); assert.deepEqual(r.kit.temp, ['horn']); assert.equal(r.kit.items.at(-1), 'horn'); assert.equal(r.kit.has.horn, true); assert.ok(Math.abs(r.armor0 - (.5 + .5 * CHAIN.repair)) < 1e-9); assert.equal(r.relic, null); assert.equal(createRun(d, card('savings')).armor0, 1); assert.equal(createRun(d, card('savings')).chainN, 0); });
test('插件名单：每一种晚上装什么', () => {
  const list = { heist: ['kit/wok', 'sign/net', 'skill/slide'], escape: ['road/trailer'] }, rule = TIER_RULES.savings?.[0], evH = Object.keys(EVENTS).find((k) => EVENTS[k].at === 'heist'), evE = Object.keys(EVENTS).find((k) => EVENTS[k].at === 'escape');
  const go = (plan, o = {}, place = 'savings') => { const r = createRun(save(6), card(place, o.card), { take: o.take, force: { relic: null, plan: { on: [], big: null, act: 0, mini: null, lamp: null, fixed: null, ...plan } } }); r.kit.road = o.road || []; if (o.relic) r.relic = { id: o.relic, night: 1, state: 'hint' }; const m = modIds(r, list); assert.equal(new Set(m.heist).size, m.heist.length); return m; };
  const base = ['skill/count', 'kit/flash', 'kit/wok', 'sign/net', 'skill/slide'], bare = [...base, 'rooms', 'chase'], full = [...bare, 'big/base']; // 猫头门：每家银行平时都有，大活那晚和特殊地点没有
  assert.deepEqual(go({}), { heist: full, escape: ['road/trailer'] }); assert.deepEqual(go({ cuts: false }, {}, 'corner').heist, full); if (rule) assert.deepEqual(go({ on: ['cover', rule] }).heist, [...full, 'tier/' + rule]); assert.deepEqual(go({}, { relic: 'pot' }), { heist: [...full, 'relic/pot'], escape: ['road/relic', 'road/trailer'] }); assert.deepEqual(go({ fixed: 'first' }).heist, [...full, 'coach/first']);
  assert.deepEqual(go({}, { card: { hint: evH, hits: true } }).heist, [...full, 'night/' + evH]); assert.deepEqual(go({}, { card: { hint: evH, hits: false } }).heist, full); assert.deepEqual(go({}, { card: { hint: evE, hits: true } }).escape, ['road/trailer', 'night/' + evE]); assert.deepEqual(go({}, { take: true, card: { bounty: 'silent', pay: 5 } }).heist, [...full, 'night/bounty']); assert.deepEqual(go({}, { take: false, card: { bounty: 'silent' } }).heist, full);
  assert.deepEqual(go({ big: 'bell' }), { heist: [...bare, 'big/bell'], escape: ['road/trailer', 'big/onroof'] }); assert.deepEqual(go({ big: 'fakecat' }).escape, ['road/trailer', 'big/onroof']); assert.deepEqual(go({ lamp: 'fly' }).heist, [...full, 'finale/tally']); for (const p of specials()) assert.deepEqual(go({ on: [rule || 'x'] }, {}, p.id).heist, [...bare, 'place/' + p.id]);
  for (const act of [1, 2]) assert.deepEqual(go({ act }, { road: ['fly'] }, 'zero'), { heist: ['finale/base', ...base], escape: [] }); assert.deepEqual(go({ act: 3 }, { road: ['fly'] }, 'zero'), { heist: [], escape: ['road/' + SCHOOLS.fly.sign, 'big/catpaw'] });
  assert.deepEqual(go({ mini: 'mini1' }, { road: ['fly'] }), { heist: [], escape: ['road/' + SCHOOLS.fly.sign, 'big/borrow'] }); assert.deepEqual(go({ mini: 'mini2' }).heist, ['finale/scout', ...base]); assert.deepEqual(go({ mini: 'mini3' }).heist, ['finale/drill', ...base]);
});
test('今晚开场说“学会了”的那招，当晚就装得上；存档等结算才写', () => {
  const soon = [...SOON]; SOON.clear(); const d = save(2), go = (n) => { d.skill.n.scoop = n; return createRun(d, card('savings')); };
  Object.assign(d.story.got, { coin: 1 }); Object.assign(d.relics.home,{ cannon:1,chair:1 }); for (const k of ['savings.bank', 'kick', 'cut', 'locks', 'savings.tier2', 'savings.tier3', 'bad.W', 'list.payday', 'new.wok']) d.story.seen[k] = 1;
  const a = go(0), b = go(400), was = JSON.stringify(d); for (const k of soon) SOON.add(k);
  assert.notEqual(a.plan.treat, 'skill.slide'); assert.ok(!a.mods.heist.includes('skill/slide')); assert.equal(b.plan.treat, 'skill.slide'); assert.ok(b.mods.heist.includes('skill/slide')); assert.equal(b.mods.heist.filter((id) => id === 'skill/slide').length, 1); assert.deepEqual(d.skill.has, []); assert.equal(JSON.stringify(d), was);
});
test('特殊地点今晚镇店货摆哪、哪间多哪间少，抄进 plan 发牌用', () => { for (const p of specials()) { const r = createRun(save(6), card(p.id)); assert.deepEqual([r.plan.spot, r.plan.fat, r.plan.thin], [r.sp.spot, r.sp.fat, r.sp.thin], p.id); } });
test('零号金库、小活用哪张图', () => { const m = (plan, place = 'zero') => createRun(save(7), card(place), { force: { plan } }).map; assert.deepEqual([m({ act: 1 }), m({ act: 2 }), m({ act: 3 })], ['zero1', 'zero2', null]); assert.deepEqual([m({ act: 0, mini: 'mini1' }), m({ act: 0, mini: 'mini2' }), m({ act: 0, mini: 'mini3' })], [null, 'zero1', 'drill']); assert.equal(m({ act: 0, mini: null }, 'corner'), 'corner'); });

// ---------- 属性表 ----------
/** 施工总图 1.4 的名单 */
const STATS = 'bagCap grabRate stackRate lockZone stackMax loadSlow moveSpeed staminaDrain timeBonus vanSlots topSpeed loadPenalty handling armorHP spikeProof nitroCap hearts sprint stamina regen throwRange lockPins cutTime drillTime sway fragile holdRate sackMax comboRate noise guardSpeed waveGap stun camOff hitMult nitroGain nearBonus jackSpeed winchSpeed hasJack hasWinch canRun noBig bigOK flashN crewRate xpRate keep sell art starPay'.split(' ');
test('属性表：名字和总图一致，装备、技能、店一级一级只往好里走，第五章送绞盘', () => {
  assert.deepEqual([...STAT_IDS].sort(), [...STATS].sort()); assert.deepEqual(stats(save(1, { gear: fresh().gear })), { ...BODY, ...PERK }); const LOW = new Set(['loadSlow', 'staminaDrain', 'loadPenalty', 'noise', 'guardSpeed', 'stun', 'lockPins']); const d = save(1, { gear: fresh().gear });
  const climb = (at, set, max) => { for (let lv = 0, a = stats(d); lv < max; lv++) { set(lv + 1); const b = stats(d); for (const k of STATS) assert.ok(LOW.has(k) ? b[k] <= a[k] : b[k] >= a[k], `${at} ${lv + 1} 级 ${k}`); a = b; } };
  for (const id of GEAR_IDS) climb(id, (n) => { d.gear[id] = n; }, GEAR[id].max); for (const id of TALENT_IDS) climb(id, (n) => { d.tal[id] = n; }, 5); for (const id of SHOP_IDS) climb(id, (n) => { d.street.shops[id] = n; }, 3);
  assert.equal(stats(save(4)).hasWinch, false); assert.equal(stats(save(5)).hasWinch, true); assert.deepEqual(Object.keys(createRun(save(6), card('corner')).stats).sort(), [...STATS].sort());
});
test('没有人读属性表上没有的名字', () => {
  const ROOT = new URL('../src/', import.meta.url), ok = new Set(STATS), walk = (d) => readdirSync(new URL(d, ROOT)).flatMap((f) => (statSync(new URL(d + f, ROOT)).isDirectory() ? walk(d + f + '/') : f.endsWith('.js') ? [d + f] : []));
  const src = Object.fromEntries(walk('').map((f) => [f, readFileSync(new URL(f, ROOT), 'utf8').replace(/^\s*(\/\/|\*).*$/gm, '')])), area = (f) => (f.includes('/') ? f.split('/')[0] : 'hub'), out = [];
  const old = new Set(Object.keys(src).filter((f) => /data\/(config|compat)\.js/.test(src[f])).map(area)); // 还在引第二版数字表的那几块没换完芯，先不查；换完自动开始查
  for (const f in src) { const plug = /^(heist\/(mods|rooms|chase|big|finale)\/|escape\/mods\/|game\/kit\.js$)/.test(f); if (!plug && old.has(area(f))) continue; for (const m of src[f].matchAll(plug ? /(?<![/\w])stats\.(\w+)/g : /\brun\.stats\.(\w+)/g)) if (!ok.has(m[1])) out.push(`${f} ${m[0]}`); }
  assert.deepEqual(out, []);
});

// ---------- 合同 ----------
/** 规则函数的门面，照施工总图 1.6。改名、删名先改总图，再改这里 */
const DOORS = {
  eco: 'price canBuy buy par mult scale fair fairGear newest round next newly cheapSite', level: 'levelOf need bar points spent gain addXp', advise: 'advise', goal: 'goal pageOf', progress: 'sites cat sets landed queue shopLv', relics: 'tonight closeNight', slots: 'plan', run: 'createRun previewHand modIds', settle: 'settle depart closeOut resumeOut grossOf isEmpty', stats: 'STAT_IDS BASE stats decor', fresh: 'SCHEMA fresh',
  save: 'KEY BAK parse read write replace backup readBak oldTimer toCode fromCode toFile fromFile', deal: 'build compose dealRooms nightsOf roomIcons peekRooms heardOf makeRng', kit: 'owned cells used canAdd put take seat signs toolOf crewList fix kitName advice applyKit modList shellOf',
  price: 'lockTake loadK itemValue vanK explain nowK few EXEMPT', night: 'draw ensure finish bountyPay feasible flips blank', skills: 'count learned ready learn', chain: 'canStart start offers pick cards done tempKit', story: 'planNight afterNight actDone offer firstCard bigReady blocked chapterOf gateState lampsLeft lampRun script',
  special: 'onSet onBankJob onSpecialEnd nightOf specialCard hackHint pickPlace', street: 'tier offers homecoming shown move', news: 'facts pickHeadline', war: 'writeWar readWar warRun judge canWrite', feats: 'feats', tigerOdds: '', portPuzzle: '',
};
test('规则函数一个不少，node 里都引得动', async () => { for (const f in DOORS) { const m = await import(`../src/game/${f}.js`); for (const k of DOORS[f].split(' ').filter(Boolean)) assert.ok(k in m, `game/${f}.js 少了 ${k}`); } });
// 老街的分发 street/town.js 一进门就画贴图，node 里引不了，归 street.test 管
test('登记处都在，node 里引得动', async () => { for (const f of ['heist/mods', 'heist/modlist', 'escape/mods', 'escape/modlist', 'heist/show/index', 'street/show/index', 'art/special/index', 'data/ready', 'data/maps/index', 'core/focus', 'core/prefs', 'ui/icons/base', ...['Kit', 'Street', 'Special', 'Story', 'Relic'].map((x) => 'audio/sfx' + x)]) assert.ok(Object.keys(await import(`../src/${f}.js`)).length, f); });
