// 主线编排：七章从头推到尾。用真抽卡、真开单、真结算推，“银行里发生了什么”是填的。跑法：node --test tools/story.test.mjs（N=100 少跑几局）
import test from 'node:test';
import assert from 'node:assert/strict';
import { AGAIN, BEATS, CHAPTERS, QUOTA, TREATS, TIER_RULES, fits } from '../src/data/chapters.js';
import { BIGJOBS } from '../src/data/bigjobs.js';
import { ACT_FAIL, GATES, GATE_IDS, MINIS, MINI_IDS, OUTRO, RECEIPT, SHOTS, ZERO_CARD } from '../src/data/finale.js';
import { MANIFESTS, EVENTS, BOUNTIES, NOT_AT, OK } from '../src/data/deals.js';
import { CREW, ITEMS } from '../src/data/kit.js';
import { LAMPS, LAMP_TEN } from '../src/data/lamps.js';
import { MAPS as BANKS } from '../src/data/maps/banks.js';
import { MAPS as FOUR } from '../src/data/maps/special.js';
import { MAPS, fillMap } from '../src/data/maps/index.js';
import { PLAZA_BUY, SHOP_IDS, RELICS } from '../src/data/street.js';
import { SKILLS } from '../src/data/skills.js';
import { SOON, ready } from '../src/data/ready.js';
import { STORY } from '../src/data/tune.js';
import { placeNo } from '../src/data/places.js';
import { makeRng, nightsOf } from '../src/game/deal.js';
import { fresh } from '../src/game/fresh.js';
import { crewList } from '../src/game/kit.js';
import { ensure } from '../src/game/night.js';
import { sites } from '../src/game/progress.js';
import { createRun } from '../src/game/run.js';
import { settle } from '../src/game/settle.js';
import { nightKind } from '../src/game/special.js';
import { playCard, script, shopping } from '../src/game/storyScript.js';
import { actDone, afterNight, bigReady, blocked, cameHome, chapterOf, firstCard, gateState, lampRun, lampsLeft, offer, planNight } from '../src/game/story.js';

SOON.clear(); for (const [id, m] of Object.entries({ ...BANKS, ...FOUR })) MAPS[id] = fillMap(id, m); // 测规矩：当全部内容都做好了，用新图
const N = +(process.env.N || 1000), RULES = ['cover', 'alarm', 'relic', 'kick', 'cut', 'locks', 'fakecat'], LAST = CHAPTERS[5], save = (seed = 5) => { const d = fresh(0); d.seed = seed; return d; };
/** 老街修到正好 n 处（快搬公司算一处） */
const town = (d, n) => { d.street.plaza = {}; for (const id of SHOP_IDS) if (id !== 'garage') d.street.shops[id] = 0; d.street.build = []; if (d.story.ch === 1) { d.street.shops.noodle = +(n >= 2); d.street.shops.tea = +(n >= 3); } for (const id of [...PLAZA_BUY, ...PLAZA_BUY]) if (sites(d) < n && !d.street.plaza[id]) d.street.plaza[id] = { at: 0, on: 1 }; for (const lv of [1, 2]) for (const id of SHOP_IDS) if (sites(d) < n && (d.street.shops[id] || 0) < lv) d.street.shops[id] = lv; assert.equal(sites(d), n); };
/** 走到第 ch 章开头：前面的规矩都见过，大活都拿到了 */
const at = (ch, seed = 5) => { const d = save(seed); d.stat.runs = 20; for (const c of CHAPTERS.slice(0, ch - 1)) { for (const b of c.beats) if (RELICS[b]) d.relics.home[b] = 1; let free = 0; for (const b of c.beats) if (b !== 'big') d.story.seen[RULES.includes(b) ? b : b === 'free' ? `${c.place}.free${++free}` : `${c.place}.${b}`] = 2; const id = Object.keys(BIGJOBS).find((k) => BIGJOBS[k].ch === c.n); if (id) d.story.got[id] = 3; } d.story.ch = ch; return d; };
const plan = (d, place, o) => planNight(d, place, 77, o), bank = (extra = {}) => ({ card: { kind: 'bank', ...extra } });

// ---------- 表 ----------
test('表对得上：每条规矩有一句开场、小新鲜的名字都认得、每章放得完', () => {
  for (const c of CHAPTERS.slice(0, 6)) { let tiers = 0; for (const b of c.beats) { if (RELICS[b]) { assert.equal(RELICS[b].from,c.place); continue; } if (['tray','wok'].includes(b)) { assert.equal(ITEMS[b].size,2); continue; } if (b === 'free' || b === 'big') continue; const k = RULES.includes(b) ? b : `${c.place}.${b}`; assert.equal(BEATS[k]?.length, 2, k); assert.ok(BEATS[k].every(Boolean)); tiers += b.startsWith('tier'); } assert.equal(tiers,c.n === 1 ? 1 : 2); assert.equal(TIER_RULES[c.place].length, 2); assert.equal(c.beats.at(-1), 'big'); if (c.n !== 1) assert.ok(c.beats.indexOf('tier2') < c.beats.indexOf('tier3')); else assert.ok(!c.beats.includes('tier3')); }
  const all = CHAPTERS.slice(0, 6).flatMap((c) => c.beats.map((b) => (RULES.includes(b) ? b : `${c.place}.${b}`))); all.push('corner.tier3'); for (const k in BEATS) assert.ok(all.includes(k), `${k} 没人教`);
  assert.equal(new Set(TREATS.map((x) => x.id)).size, TREATS.length); assert.equal(TREATS.length, QUOTA.at(-1)); for (const [i, q] of QUOTA.entries()) assert.ok(TREATS.filter((x) => x.ch <= i + 1).length >= q, `第 ${i + 1} 章放不出 ${q} 样`);
  for (const x of TREATS) { const [pre, id] = x.id.split('.'); assert.ok({ bad: 'WEM'.includes(id), list: id in MANIFESTS, ev: id in EVENTS, job: id in BOUNTIES, skill: id in SKILLS }[pre], x.id); if (pre === 'ev') for (const p of NOT_AT[id] || []) assert.equal(fits(x, p), false, `${x.id} 不该在 ${p}`); if (pre === 'list') for (const p of x.at || []) assert.ok(OK[p].includes(id)); }
  for (const id in MANIFESTS) if (id !== 'plain') assert.ok(TREATS.some((x) => x.id === 'list.' + id), id); for (const id in EVENTS) assert.ok(TREATS.some((x) => x.id === 'ev.' + id), id); for (const id in BOUNTIES) assert.ok(TREATS.some((x) => x.id === 'job.' + id), id);
  for (const [id, w] of Object.entries(BIGJOBS)) { assert.equal(CHAPTERS[w.ch - 1].place, w.place, id); assert.ok(w.name.every(Boolean) && w.say.every(Boolean) && w.head.every(Boolean)); } assert.equal(AGAIN.length, 2);
});
test('零号金库的表：八关、三单小活、签收单，中英都有', () => {
  assert.equal(GATE_IDS.length, 8); assert.deepEqual(GATE_IDS.map((id) => GATES[id].act), [1, 1, 1, 1, 2, 2, 2, 2]); assert.deepEqual(new Set(GATE_IDS.map((id) => GATES[id].sect)).size, 8); assert.deepEqual(new Set(GATE_IDS.map((id) => GATES[id].shop)).size, 8); assert.equal(SHOTS.length, 4); assert.equal(MINI_IDS.length, 3);
  for (const id of GATE_IDS) { const g = GATES[id]; for (const k of g.any) assert.ok(ITEMS[k], k); assert.ok(SHOP_IDS.includes(g.shop)); for (const s of [g.name, g.help, g.tip.kit, g.tip.friend, g.tip.slow]) assert.ok(s.length === 2 && s.every(Boolean), id); }
  for (const id of MINI_IDS) for (const k of ['name', 'sub', 'say', 'done']) assert.ok(MINIS[id][k].every(Boolean)); assert.equal(ACT_FAIL.length, 3); assert.ok(OUTRO.every(Boolean) && ZERO_CARD.sub.every(Boolean) && ZERO_CARD.ban.every(Boolean)); for (const r of RECEIPT.rows) for (const c of r) assert.ok(c.length === 2 && c.every(Boolean));
});

// ---------- 一整局 ----------
/** 挑一张卡打。返回这一单的 run；顺手查“每晚最多一条规矩加一样小新鲜” */
function step(d, r, { fail = 0, pick = null, quit = 0 } = {}) {
  const cards = ensure(d); assert.ok(cards.length >= 1 && cards.length <= 4, `${cards.length} 张卡` /* 上回去的那家老在，特殊地点开着的晚上会多一张 */); assert.equal(new Set(cards.map((c) => c.id)).size, cards.length); const card = pick ? pick(cards) : r.pick(cards), seen = { ...d.story.seen }, ch = d.story.ch, ready4 = bigReady(d);
  if (ch < 7) assert.equal(cards.some((c) => c.kind === 'big'), !!ready4, '大活卡和 bigReady 对不上'); if (ready4) assert.equal(blocked(d), null);
  if (r() < quit) { const p = createRun(d, card).plan, run = createRun(d, card); run.quit = true; const s0 = JSON.stringify(d.story); afterNight(d, run); assert.equal(JSON.stringify(d.story), s0, '中途退出什么都不算'); assert.deepEqual(createRun(d, card).plan, p, '重进还是同一晚'); }
  const run = playCard(d, card, { ok: r() >= fail, relic: r() < .6 }), p = run.plan, now = Object.keys(d.story.seen).filter((k) => !seen[k] && !k.startsWith('new.')), rules = now.filter((k) => RULES.includes(k) || k.includes('.tier') || (k.endsWith('.bank') && k !== 'skill.bank')), treats = now.filter((k) => TREATS.some((x) => x.id === k));
  assert.ok(rules.length <= 1, '一晚教了两条：' + rules); assert.ok(treats.length <= 1, '一晚放了两样：' + treats); assert.ok(!(rules.length && treats.length), '教规矩那晚又放小新鲜'); if (rules.length) assert.equal(rules[0], p.beat); for (const id of treats) { const x = TREATS.find((q) => q.id === id); assert.ok(fits(x, run.place.id), `${id} 不该在 ${run.place.id}`); assert.ok(ch >= x.ch, `${id} 太早`); }
  if (run.place.id === 'corner') { assert.equal(p.cuts, false, '信用社没有断路'); assert.equal(p.locks, 0, '信用社没有锁'); assert.ok(!p.on.includes('cut') && !p.on.includes('locks')); assert.equal(run.hand.locks.length, 0); }
  if (p.badOk.includes('E')) assert.equal(p.locks, 2, '没有锁的晚上不出备用钥匙'); if (run.place.kind === 'bank') { assert.ok(p.tier >= 1 && p.tier <= 3); for (const e of p.allow.events) assert.ok(!NOT_AT[e]?.includes(run.place.id)); for (const m of p.allow.lists) assert.ok(nightsOf(run.place.id).includes(m)); }
  return run;
}
test('一次不失手：七章从头推到尾，每章的规矩次序照表来，六次大活、三单小活、三幕都走到', () => {
  const d = save(), r = makeRng(1), order = [], big = []; let n = 0; while (!d.story.ended && n++ < 200) { const run = step(d, r, { pick: (c) => c[0] }); if (run.plan.beat && run.plan.beat !== 'free') order.push(run.plan.beat); if (run.plan.big && run.plan.big !== 'fakecat') big.push(run.plan.big); shopping(d); }
  assert.ok(d.story.ended, `${n} 单没到结局`); assert.ok(n <= 75, `${n} 单`); assert.deepEqual(order, CHAPTERS.slice(0, 6).flatMap((c) => c.beats.filter((b) => !RELICS[b] && !['free','big','tray','wok'].includes(b) && !(b === 'tier3' && [3,4].includes(c.n))).map((b) => (RULES.includes(b) ? b : `${c.place}.${b}`)))); assert.deepEqual(big, Object.keys(BIGJOBS)); assert.deepEqual(d.story.finale.minis, MINI_IDS); assert.equal(d.story.ch, 8); assert.equal(d.story.staff.length, 6);
});
test(`${N} 局随机走法：失手、退出、乱挑卡、乱花钱，都不会卡死`, () => {
  let worst = 0; for (let s = 1; s <= N; s++) { const r = makeRng(s * 101), d = save(s * 37), fail = r() * .5, style = r.pick(['even', 'van', 'street', 'cheap']); let n = 0; while (!d.story.ended && n < 600) { step(d, r, { fail, quit: .05 }); n++; if (r() < .8) shopping(d, style, 1 + Math.floor(r() * 6)); } assert.ok(d.story.ended, `第 ${s} 局 600 单还没到结局：第 ${d.story.ch} 章，街 ${sites(d)}，差 ${JSON.stringify(blocked(d))}`); worst = Math.max(worst, n); }
  assert.ok(worst < 600);
});
test('标准剧本：五十到六十五单，编号连着，每样都放过', () => { const s = script(); assert.ok(s.length >= 50 && s.length <= 65, `${s.length} 单`); assert.ok(s.every((x, i) => x.no === i + 1)); assert.deepEqual(s.slice(0, 4).map((x) => x.beat), ['cover','alarm','relic','free']); assert.deepEqual(s.map((x) => x.big).filter((x) => x && x !== 'fakecat'), Object.keys(BIGJOBS)); assert.deepEqual(s.slice(-3).map((x) => x.act), [1, 2, 3]); assert.ok(s.filter((x) => x.place === 'casino').length >= 1 && s.some((x) => x.place === 'mansion')); assert.deepEqual(script(), s); });

// ---------- 往下走 ----------
test('规矩失手也往下走；空车、中途退出不算；大活失手还在，第一波松一点', () => {
  const d = save(); playCard(d, firstCard(d), { ok: false }); assert.ok(d.story.seen.cover); assert.equal(plan(d, 'corner', bank()).beat, 'alarm'); const e = createRun(d, { place: 'corner', kind: 'bank' }); e.empty = true; e.ok = false; afterNight(d, e); assert.equal(plan(d, 'corner', bank()).beat, 'alarm');
  const b = at(2); delete b.story.got.coin; b.story.ch = 1; for (const x of ['cover', 'alarm', 'relic', 'kick', 'corner.tier2', 'corner.tier3']) b.story.seen[x] = 1; town(b, CHAPTERS[0].need); for (let i = 1; i <= 4; i++) { const c = ensure(b).find((x) => x.kind === 'big'); assert.ok(c, '大活卡不见了'); assert.deepEqual(createRun(b, c).plan.say, i > 1 ? AGAIN : BIGJOBS.coin.say); playCard(b, c, { ok: false }); assert.equal(b.story.ease.coin, Math.min(i, STORY.easeMax)); assert.equal(b.story.ch, 1); } assert.equal(plan(b, 'corner', { card: { kind: 'big' } }).ease, STORY.easeMax);
  const c = ensure(b).find((x) => x.kind === 'big'), run = createRun(b, c); run.quit = true; afterNight(b, run); assert.equal(b.story.ease.coin, STORY.easeMax); const out = (() => { const q = createRun(b, c); q.ok = q.bigHome = true; return afterNight(b, q); })(); assert.deepEqual([out.bigDone, out.chapterDone, out.opened], [true, true, ['savings']]); assert.equal(out.next.length, 2); assert.equal(b.story.ch, 2); assert.equal(b.story.ease.coin, undefined);
});
test('街不够时大活卡不出现，够了当晚就出现；规矩没出完也不出现', () => {
  for (const c of CHAPTERS.slice(0, 6)) { const d = at(c.n + 1); delete d.story.got[Object.keys(BIGJOBS)[c.n - 1]]; d.story.ch = c.n; town(d, c.need - 1); assert.equal(bigReady(d), null); assert.deepEqual(blocked(d), { street: 1, beats: 0, garage: 0 }); assert.ok(!offer(d).some((o) => o.kind === 'big')); assert.match(chapterOf(d).say[0], c.n === 1 ? /修好面馆和茶馆/ : /再修 1 处/);
    assert.equal(plan(d, c.place, bank()).beat, 'free', '等街的晚上照样能去'); town(d, c.need); const id = bigReady(d); assert.equal(BIGJOBS[id].ch, c.n); const o = offer(d); assert.equal(o[0].kind, 'big'); assert.equal(o[0].place, c.place); assert.ok(o.length >= 2, '还有一张平常的卡'); assert.equal(blocked(d), null); const last = [1,3,4].includes(c.n) ? c.place + '.tier2' : c.beats.includes('fakecat') ? 'fakecat' : `${c.place}.tier3`; delete d.story.seen[last]; assert.equal(bigReady(d), null); assert.equal(blocked(d).beats, 1); assert.match(chapterOf(d).say[0], /再跑 1 单/); }
});
test('第一单固定；第二单镇店货在最里面；第一章没有锁、断路、坏牌', () => {
  const d = save(), p = plan(d, 'corner', { card: firstCard(d) }); assert.equal(p.fixed, 'first'); assert.equal(p.jackOff, true); assert.deepEqual([p.time, p.guards], [STORY.first.quiet, STORY.first.guards]); assert.deepEqual(p.on, ['cover']); assert.equal(p.treat, null); assert.deepEqual(offer(d).map((o) => o.place), ['corner']); const c = firstCard(d); assert.ok(c.seed > 0 && c.seed < 2 ** 28);
  playCard(d, c); const q = plan(d, 'corner', bank()); assert.equal(q.fixed, null); assert.equal(q.beat, 'alarm'); assert.equal(q.jackAt, 'B'); assert.equal(q.jackOff, false); assert.equal(q.badOk, ''); assert.ok(!q.on.includes('relic')); assert.equal(createRun(d, { place: 'corner', kind: 'bank', seed: 9 }).hand.trophyRoom, 'B');
});
test('断路、锁从教它那晚起；去老银行一直有，信用社永远没有', () => {
  const d = at(2); const a = plan(d, 'savings', bank()); assert.equal(a.beat, 'savings.bank'); assert.deepEqual([a.cuts, a.locks], [false, 0]); d.story.seen['savings.bank'] = 21; d.relics.home.cannon = 1; assert.equal(plan(d,'savings',bank()).beat,'kick'); d.story.seen.kick = 21; const b = plan(d, 'savings', bank()); assert.equal(b.beat, 'cut'); assert.deepEqual([b.cuts, b.locks], [true, 0]); d.story.seen.cut = 22; assert.equal(plan(d,'savings',bank()).find,'chair'); d.relics.home.chair = 22; const c = plan(d, 'savings', bank()); assert.equal(c.beat, 'locks'); assert.deepEqual([c.cuts, c.locks], [true, 2]);
  for (let ch = 3; ch <= 7; ch++) { const e = at(ch); for (const p of CHAPTERS.slice(0, Math.min(ch, 6))) { const q = plan(e, p.place, bank()); assert.deepEqual([q.cuts, q.locks], p.place === 'corner' ? [false, 0] : [true, 2], `${ch} ${p.place}`); } }
});
test('档位：本章照教到哪算；老银行二三档各半，重进不变；规矩叠着来', () => {
  const d = at(3); const n = [0, 0, 0, 0]; for (let k = 0; k < 600; k++) { d.night.no = k; const t = plan(d, 'savings', bank()).tier; assert.equal(t, plan(d, 'savings', bank()).tier); n[t]++; } assert.equal(n[1], 0); assert.ok(Math.abs(n[3] / 600 - STORY.oldTier3) < .07, n.join()); assert.equal(plan(d, 'jewel', bank()).tier, 1);
  for (const c of CHAPTERS.slice(0, 6)) for (const [seen, t] of [['tier2', 2], ['tier3', 3]]) { const e = at(c.n); let free = 0; for (const b of c.beats) { if (b === seen) break; if (RELICS[b]) e.relics.home[b] = 1; e.story.seen[RULES.includes(b) ? b : b === 'free' ? `${c.place}.free${++free}` : `${c.place}.${b}`] = 9; } if (seen === 'tier3' && [1,3,4].includes(c.n)) { assert.equal(plan(e,c.place,bank()).tier,2); e.story.got[Object.keys(BIGJOBS)[c.n-1]] = 2; e.story.ch++; } const p = plan(e, c.place, bank()); assert.equal(p.beat, `${c.place}.${seen}`); assert.equal(p.tier, t); assert.deepEqual(p.on.filter((x) => TIER_RULES[c.place].includes(x)), TIER_RULES[c.place].slice(0, t - 1)); assert.deepEqual(p.say, BEATS[p.beat]); }
  assert.equal(plan(d, 'savings', bank({ tier: 2 })).tier, 2); assert.equal(planNight(d, 'savings', 1, { tier: 3 }).tier, 3); assert.equal(plan(d, 'savings', bank({ tier: 'x' })).tier > 0, true);
});
test('大活那晚：没有坏牌、镇店货、小新鲜；假金猫那晚照常有货', () => {
  for (const id in BIGJOBS) { const w = BIGJOBS[id], p = plan(at(w.ch), w.place, { card: { kind: 'big' } }); assert.equal(p.big, id); assert.equal(p.jackOff, true); assert.equal(p.badOk, ''); assert.equal(p.treat, null); assert.equal(p.beat, null); assert.deepEqual(p.allow, { lists: ['plain'], events: [], jobs: [] }); }
  const d = at(6); d.story.ch = 5; delete d.story.got.whisker; delete d.story.seen.fakecat; const p = plan(d, 'museum', bank()); assert.equal(p.beat, 'fakecat'); assert.equal(p.big, 'fakecat'); assert.equal(p.jackOff, false); const c = { id: 'x', place: 'museum', kind: 'bank', seed: 3, manifest: 'plain' }, no = createRun(d, c); no.cargo.push({ type: 'cash', n: 9, value: 9000 }); Object.assign(no, { escaped: true, how: 'door' }); assert.ok(!settle(d, no).show.some((x) => x.k === 'fake'), '没拖回来就不演'); assert.equal(d.story.seen.fakecat, undefined); assert.equal(plan(d, 'museum', bank()).beat, 'fakecat', '下回还排'); playCard(d, c, { ok: false }); assert.equal(plan(d, 'museum', bank()).ease, 1, '失手过就放宽'); const run = playCard(d, c); assert.ok(run.sum.show.some((x) => x.k === 'fake')); assert.equal(d.story.ease.fakecat, undefined); assert.equal(d.story.ch, 5); assert.ok(d.story.seen.fakecat);
});
test('小新鲜：卡上没写的不算见过；坏牌那晚一定发得到；手艺记得学会', () => {
  const d = at(2); for (const x of ['cover', 'alarm', 'relic', 'kick', 'corner.tier2', 'corner.tier3', 'bad.W']) d.story.seen[x] = 1; assert.equal(plan(d, 'corner', bank()).treat, 'list.payday'); playCard(d, { place: 'corner', kind: 'bank', seed: 4, manifest: 'plain' }); assert.ok(!d.story.seen['list.payday']); playCard(d, { place: 'corner', kind: 'bank', seed: 4, manifest: 'payday' }); assert.ok(d.story.seen['list.payday']); assert.ok(plan(d, 'corner', bank()).allow.lists.includes('payday'));
  d.skill.n.scoop = 1e6; assert.equal(plan(d, 'corner', bank()).treat, 'skill.slide'); playCard(d, { place: 'corner', kind: 'bank', seed: 4 }); assert.deepEqual(d.skill.has, ['slide']); assert.equal(plan(d, 'corner', bank()).treat, 'ev.rain'); const e = at(3); delete e.story.seen['bad.W']; e.story.seen['jewel.bank'] = 9; e.relics.home.fish = e.relics.home.wax = 10; e.story.seen['jewel.tier2'] = 11; e.story.seen['list.payday'] = 5; let hit = 0; for (let s = 1; s < 300; s++) { const c = { id: 'b', place: 'jewel', kind: 'bank', seed: s, manifest: 'plain' }, run = createRun(e, c); if (run.plan.treat === 'bad.W') { hit++; assert.ok(run.hand.rooms.some((q) => q.card === 'W'), `种子 ${s}`); } else assert.ok(!run.hand.rooms.some((q) => q.card === 'W')); } assert.ok(hit > 60);
});
test('今晚有新道具第一次能用，小新鲜又放够了，就让道具先出场', () => { const d = at(2); for (const x of TREATS.slice(0, QUOTA[1])) d.story.seen[x.id] = 1; d.street.shops.noodle = 1; assert.equal(plan(d, 'corner', bank()).treat, null); d.story.seen['new.wok'] = 1; const e = at(3); for (const x of TREATS.slice(0, QUOTA[1])) e.story.seen[x.id] = 1; e.street.shops.noodle = 1; assert.ok(plan(e, 'savings', bank()).treat, '没放够照放'); });

// ---------- 卡 ----------
test('第一章先只给一张，后续新银行、交货和找物各自让路，赌场排在两店都开过以后', () => {
  const d = save(); for (let i = 0; i < 9; i++) { const c = ensure(d); assert.equal(c.length,1); assert.equal(c[0].manifest,'plain'); playCard(d,c[0]); }
  for (let ch = 2; ch <= 6; ch++) { const e = at(ch); assert.equal(offer(e).length,1); if (ch === 2) { e.special.card = 'casino'; assert.ok(!offer(e).some((x) => x.kind === 'special')); e.special.card = null; } Object.assign(e.story,at(ch+1).story); e.story.ch = ch; delete e.story.got[Object.keys(BIGJOBS)[ch-1]]; e.relics.home = at(ch+1).relics.home; for (let k = 0; k < 60; k++) { e.night.no = k; const o = offer(e); assert.equal(o.length, 2); assert.equal(o[0].place, CHAPTERS[ch - 1].place); assert.equal(o[0].kind, 'new'); assert.notEqual(o[1].place, o[0].place); assert.equal(o[1].kind, 'old'); } e.special.card = 'casino'; e.special.seed = 44; const o = offer(e); assert.equal(o.length, 3); assert.deepEqual([o[2].place, o[2].kind, o[2].seed], ['casino', 'special', 44]); assert.equal(ensure(e)[2].seed, 44); }
  const f = at(6); f.story.ch = 5; delete f.story.got.whisker; f.street.snap = { place: 'central' }; const seen = new Set(); for (let k = 0; k < 200; k++) { f.night.no = k; const o = offer(f)[1]; assert.notEqual(o.place, 'central'); seen.add(o.place); } assert.deepEqual([...seen].sort(), ['corner', 'jewel', 'savings']);
});
test('首访连着失手两晚，原卡隔一晚再来，地点和种子都不换', () => {
  const d = at(5); d.story.ch = 4; delete d.story.got.plaque; d.special.card = 'mansion'; d.special.seed = 44;
  const sp = () => offer(d).find(x => x.kind === 'special'), miss = [4,placeNo('mansion'),1,12000,80,0];
  d.stat.pay.push(miss); const a = sp(); assert.equal(a.seed,44); d.stat.pay.push(miss); assert.equal(sp(),undefined); assert.equal(d.special.card,'mansion');
  d.stat.pay.push([4,placeNo('central'),1,30000,95,1]); assert.deepEqual(sp(),a);
});
test('第七章：车库没到二级先给平常的卡；三单小活随便挑；做齐了才有零号金库', () => {
  const d = at(7); d.street.shops.garage = 1; assert.equal(blocked(d).garage, 1); assert.match(chapterOf(d).say[1], /Garage level 2/); assert.deepEqual(offer(d).map((o) => o.kind), ['new', 'old']); d.street.shops.garage = 2; assert.deepEqual(offer(d).map((o) => o.script?.mini), MINI_IDS);
  for (const id of ['mini3', 'mini1', 'mini2']) { const c = ensure(d).find((x) => x.script?.mini === id), run = playCard(d, c, { tally: { shots: SHOTS } }); assert.equal(run.plan.mini, id); assert.deepEqual(run.plan.say, MINIS[id].say); assert.ok(!ensure(d).some((x) => x.script?.mini === id)); } assert.deepEqual(d.story.finale.shots, SHOTS); assert.equal(d.story.finale.act, 1); assert.equal(blocked(d), null);
  for (const act of [1, 2, 3]) { const c = ensure(d)[0]; assert.equal(c.kind, 'zero'); const p = createRun(d, c).plan; assert.equal(p.act, act); assert.deepEqual(p.forbid, ['roadster', 'trailer']); assert.ok(ensure(d).some((x) => x.kind === 'bank')); playCard(d, c); } assert.equal(d.story.ended, true); assert.equal(d.story.ch, 8); assert.ok(d.story.home > 0); const h = d.story.home; cameHome(d); assert.equal(d.story.home, h);
});
test('零号金库失手：卡住那关的店主来，来过就换这一幕最慢的下一关；第三幕没有关口', () => {
  const d = at(7), f = d.story.finale; f.act = 1; assert.equal(actDone(d, 1, false, 'queue'), 'queue'); assert.equal(gateState(d, { items: [], crew: [] }).queue, 'friend'); assert.equal(actDone(d, 1, false, 'queue'), 'keys'); assert.equal(actDone(d, 1, false), 'nap'); assert.equal(actDone(d, 1, false), 'plate'); assert.equal(actDone(d, 1, false), null); assert.deepEqual(f.fails, [5, 0, 0]); assert.equal(f.act, 1); actDone(d, 1, true); assert.equal(f.act, 2); assert.equal(actDone(d, 2, false, 'march'), 'march'); assert.equal(actDone(d, 3, false), null); assert.equal(f.fails[2], 1); actDone(d, 3, true); assert.equal(f.act, 4);
});
test('八关怎么过：带对道具 > 店主在 > 笨办法；口袋和 run.kit 两种写法都认', () => {
  const d = at(7), all = GATE_IDS.flatMap((id) => GATES[id].any), s0 = gateState(d, { items: [], crew: [] }); assert.ok(GATE_IDS.every((id) => s0[id] === 'slow')); const no = gateState(d, { items: all, crew: [] }); assert.equal(no.twin, 'slow', '一个人按不了两个开关'); assert.ok(GATE_IDS.every((id) => id === 'twin' || no[id] === 'kit')); assert.equal(gateState(d, { items: all, crew: ['bear'] }).twin, 'kit'); assert.equal(gateState(d, { items: all, crew: crewList({ seat: 'rabbit', crew: [] }, d) }).twin, 'kit'); assert.equal(gateState(d, { items: all, crew: crewList({ seat: 'rabbit', crew: ['bear'] }, d) }).twin, 'kit');
  d.street.shops.tea = 3; const q = gateState(d, { items: ['wok'], crew: [] }); assert.deepEqual([q.plate, q.keys, q.queue], ['kit', 'friend', 'slow']); assert.ok(Object.keys(CREW).includes('bear')); assert.equal(gateState(d, null).keys, 'friend');
});
test('结局以后：两张卡从六家里抽，全是二三档；灯会十盏，点哪盏哪晚固定', () => {
  const d = at(8); d.story.got.paw = 9; assert.deepEqual(lampsLeft(d), []); cameHome(d); const seen = new Set(); for (let k = 0; k < 200; k++) { d.night.no = k; const o = offer(d); assert.equal(o.length, 2); assert.notEqual(o[0].place, o[1].place); for (const x of o) { seen.add(x.place); assert.ok(x.tier >= 2); } } assert.equal(seen.size, 6); assert.deepEqual(lampsLeft(d), LAMP_TEN);
  assert.equal(lampRun(d, 'casino'), null); assert.equal(lampRun(d, 'zz'), null); d.special.done = { casino: 1, mansion: 1 }; for (const id of LAMP_TEN) { const c = lampRun(d, id), l = LAMPS[id]; assert.deepEqual(lampRun(d, id), c); assert.ok(c.seed > 0 && c.seed < 2 ** 28); const run = createRun(d, c); assert.equal(run.plan.lamp, id); assert.equal(run.tier, l.tier); assert.equal(run.place.id, l.place); assert.equal(run.relic, null); if (l.manifest !== 'plain') assert.equal(run.hand.night, l.manifest, id); if (id === 'heavy') assert.equal(run.hand.cutOrder[0], 'front'); if (id === 'casino') { assert.equal(nightKind(c.seed), 'nor'); assert.equal(run.sp.night, 'nor'); } if (id === 'mansion') assert.equal(run.sp.butler, true); }
  d.lamps.fly = 70; assert.ok(!lampsLeft(d).includes('fly')); assert.match(chapterOf(d).say[1], /home/);
});
test('没做完的内容当不存在：不教、不放、不卡住，做好以后接着来', () => {
  const back = (keys, fn) => { for (const k of keys) SOON.add(k); try { fn(); } finally { for (const k of keys) SOON.delete(k); } };
  back(['beat:savings.kick','beat:corner.tier3'],() => { const d = save(); const got = []; for (let i = 0; i < 9; i++) { got.push(playCard(d,ensure(d)[0]).plan.beat); shopping(d); } assert.deepEqual(got,['cover','alarm','relic','free','free','corner.tier2','corner.call','free','free']); assert.equal(bigReady(d),'coin'); assert.ok(!plan(d,'corner',bank()).on.includes('kick')); });
  back(['beat:corner.tier2'], () => { const d = at(3); assert.equal(plan(d, 'corner', bank()).tier, 1, '二档没做好，三档也不出'); });
  back(['big:coin'], () => { const d = at(2); d.story.ch = 1; delete d.story.got.coin; town(d, 9); assert.equal(bigReady(d), null); assert.ok(chapterOf(d).say.every(Boolean)); assert.ok(offer(d).length); });
  back(['place:jewel'], () => { const d = at(3); assert.deepEqual(offer(d).map((o) => o.place), ['savings', 'corner']); assert.ok(ready('place', 'savings')); const c = chapterOf(d); assert.deepEqual([c.need, c.streetLeft, c.beatsLeft], [0, 0, 0]); assert.ok(!/图纸/.test(c.say[0]), '下一家没做好，别答应修够了就有图纸'); });
  back(TREATS.map((x) => 'treat:' + x.id), () => { const d = at(3); d.story.seen['jewel.bank'] = 5; const p = plan(d, 'jewel', bank()); assert.equal(p.treat, null); assert.equal(p.badOk, ''); assert.deepEqual(p.allow, { lists: ['plain'], events: [], jobs: [] }); });
});
test('调试拼出来的存档：当全教过，不排课；不改存档，同一晚重进一样', () => {
  const d = fresh(0); d.story.ch = 4; d.stat.runs = 3; const p = plan(d, 'central', { tier: 2 }); assert.equal(p.beat, null); assert.equal(p.locks, 2); assert.equal(p.tier, 2); assert.ok(p.cuts && p.on.includes('relic')); assert.equal(plan(d, 'central', bank()).beat, null);
  for (let ch = 1; ch <= 7; ch++) { const e = at(ch), s0 = JSON.stringify(e); for (const c of [...CHAPTERS.slice(0, 6).map((x) => x.place), 'casino', 'zero']) { const a = planNight(e, c, 5); assert.deepEqual(planNight(e, c, 5), a); assert.deepEqual(JSON.parse(JSON.stringify(a)), a); } offer(e); chapterOf(e); blocked(e); bigReady(e); gateState(e, null); assert.equal(JSON.stringify(e), s0); } assert.equal(LAST.place, 'reserve');
});
