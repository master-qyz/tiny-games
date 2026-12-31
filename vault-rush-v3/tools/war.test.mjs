// 战书：4000 封来回无错、抄错一定认得出、同一副牌、不给钱不算单数、最近五单关了网页还能写：node --test tools/war.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { SOON } from '../src/data/ready.js';
import { MAPS } from '../src/data/maps/index.js';
import { TREATS } from '../src/data/chapters.js';
import { MANIFESTS } from '../src/data/deals.js';
import { RELIC_IDS } from '../src/data/street.js';
import { CREW, ITEMS } from '../src/data/kit.js';
import { ECO, KIT, TAL, WAR } from '../src/data/tune.js';
import { makeRng, money } from '../src/core/util.js';
import { fairGear, par } from '../src/game/eco.js';
import { fresh } from '../src/game/fresh.js';
import { used } from '../src/game/kit.js';
import { ensure } from '../src/game/night.js';
import { createRun } from '../src/game/run.js';
import { closeOut, depart, grossOf, resumeOut, settle } from '../src/game/settle.js';
import { State } from '../src/game/state.js';
import { BAG, BANKS, CODE, EVS, JOBS, LISTS, MATES, canWrite, cashOf, endWar, judge, readWar, scoreOf, takeWar, warOpen, warRun, writeWar } from '../src/game/war.js';

const ITEM_IDS = Object.keys(ITEMS), CREW_IDS = Object.keys(CREW), LIVE = [...SOON]; SOON.clear(); // 测规矩，当全部内容都做好了；用真名单的那一条自己换回去
const PARTS = ['coin', 'bell', 'eye', 'plaque', 'whisker', 'paw'], clone = (o) => JSON.parse(JSON.stringify(o)), flat = (s) => s.replaceAll('-', ''), dash = (s) => s.match(/.{5}/g).join('-');
/** 往车上装几件、开走 */
function play(r, k, { bust = false, n = 6 + (k % 11) } = {}) {
  for (const it of r.hand.items.slice(k % 5, (k % 5) + n)) r.cargo.push({ type: it.type, name: it.type, value: it.value, n: it.n, slots: .5 });
  Object.assign(r, { used: 50 + ((k * 37) % 400) + .4, roadSecs: 70, alarmAt: 50, grabs: k % 5, how: bust ? 'busted' : 'door', busted: bust, escaped: !bust, jobOk: r.night.take ? k % 3 > 0 : null, bigHome: !!r.plan.big }); r.rooms.opened = 4; r.chase.cut = r.hand.cutOrder[k % 4 ? 0 : 1] ?? null; if (r.relic && k % 2) r.relic.state = 'van'; return r;
}
/** 一个人真打几十单：每单选卡、发牌、结算。fn(run, 存档, 第几单)；from 从第几章打起，前面几章当打过了 */
function career(seed, nights, fn, from = 1) {
  const d = fresh(0), rng = makeRng(seed); d.seed = seed; if (from > 1) { d.stat.runs = d.stat.wins = from * 9; d.story.ch = from; PARTS.slice(0, from - 1).forEach((k, i) => { d.story.got[k] = i * 9 + 9; }); for (const t of TREATS) if (t.ch < from) d.story.seen[t.id] = 3; for (const id of RELIC_IDS) if (rng.chance(.6)) d.relics.home[id] = 5; } d.kit.sets[0].name = '王小明的口袋';
  for (let i = 0; i < nights; i++) { const all = ensure(d), c = all[(i * 7 + seed) % all.length], set = d.kit.sets[0]; if (i % 4 === 0) { set.items = rng.shuffle([...ITEM_IDS]).slice(0, rng.int(0, KIT.big + KIT.small)); set.crew = rng.chance(.4) ? ['bear'] : []; d.street.shops.gallery = 1; } const r = play(createRun(d, c, { take: !!c.bounty && i % 2 === 0, force: d.street.loan ? null : { kit: true } }), i + seed); if (r.kit.loan) r.kitUse[r.kit.loan] = { n:1, value:0 }; settle(d, r); fn(r, d, i); } return d;
}
const RUNS = []; for (let s = 1; RUNS.length < 4000; s++) career(s * 7919, 40, (r) => { if (canWrite(r)) RUNS.push(r); }, 1 + (s % 6)); RUNS.length = 4000; const CODES = RUNS.map(writeWar);
const one = (i = 0) => readWar(CODES[i]).war;

test('短码里的号对得上现在的内容：道具、伙计、货单、委托一个不漏，超过位数会当场发现', () => {
  assert.ok(BAG.includes('wok')); assert.deepEqual([...BAG].sort(), [...ITEM_IDS].sort()); assert.deepEqual([...MATES].sort(), [...CREW_IDS].sort()); assert.ok(BAG.length <= 22 && MATES.length <= 5); assert.deepEqual([...LISTS].sort(), Object.keys(MANIFESTS).sort()); assert.ok(LISTS.length * 24 <= 256);
  for (const p of BANKS) { assert.ok(MAPS[p].rooms.filter((r) => r.jack).length <= 3, p); assert.ok(MAPS[p].cuts.length <= 7, p); } assert.equal(EVS.length, 3); assert.equal(JOBS.length, 5); assert.equal(WAR.tal.length, 6); for (const n of WAR.tal) assert.ok(n <= Math.min(...Object.values(TAL).map((t) => t.max ?? 5)));
});
test('4000 封真打过的单子来回无错：25 个字，每一格都原样回来', () => {
  const seen = { place: new Set(), ch: new Set(), tier: new Set(), manifest: new Set(), ev: new Set(), job: new Set(), last: new Set(), cut: new Set(), bad: new Set(), seat: new Set() };
  RUNS.forEach((r, i) => {
    const code = CODES[i], got = readWar(code), w = got.war, K = r.kit; assert.match(code, /^([0-9A-HJKMNP-TV-Z]{5}-){4}[0-9A-HJKMNP-TV-Z]{5}$/); assert.equal(got.ok, true); assert.equal(got.old, false); assert.equal(w.code, code);
    assert.deepEqual([w.place, w.ch, w.tier, w.seed, w.manifest], [r.place.id, Math.min(6, r.ch), r.tier, r.seed, r.night.manifest]); assert.equal(w.job, r.night.take ? r.night.bounty : null); assert.equal(w.ev, r.night.hits && EVS.includes(r.night.hint) ? r.night.hint : null);
    assert.deepEqual([...w.kit.items].sort(), [...K.items].sort()); assert.deepEqual([...w.kit.crew].sort(), K.crew.filter((c) => !c.seat).map((c) => c.id).sort()); assert.equal(w.kit.seat, K.crew.find((c) => c.seat).id); assert.deepEqual(w.score, scoreOf(r)); assert.equal(w.std, false);
    assert.ok(Math.abs(cashOf(w) - grossOf(r)) * r.mult <= r.par / 1000, '红纸和车上同报票面，差值折现后不到千分之一把尺子'); for (const k in seen) seen[k].add(k === 'seat' ? w.kit.seat : w[k]);
  });
  assert.equal(seen.place.size, 6); assert.equal(seen.ch.size, 6); assert.equal(seen.tier.size, 3); assert.ok(seen.manifest.size >= 6, [...seen.manifest].join()); assert.equal(seen.ev.size, 4); assert.equal(seen.job.size, 6); assert.ok(seen.last.size >= 4); assert.ok(seen.cut.size >= 6); assert.ok(seen.bad.size >= 3); assert.ok(new Set(CODES).size > 3990);
});
test('错一个字、换相邻两个字，一处不漏全认得出', () => {
  let n = 0; for (let i = 0; i < 4000; i += 200) { const s = flat(CODES[i]); for (let p = 0; p < 25; p++) for (const c of CODE.abc) if (c !== s[p]) { n++; assert.equal(readWar(s.slice(0, p) + c + s.slice(p + 1)).err, 'sum'); } } assert.equal(n, 20 * 25 * 31);
  let m = 0; for (const code of CODES) { const s = flat(code); for (let p = 0; p < 24; p++) if (s[p] !== s[p + 1]) { m++; assert.equal(readWar(dash(s.slice(0, p) + s[p + 1] + s[p] + s.slice(p + 2))).err, 'sum'); } } assert.ok(m > 4000 * 15, `${m} 处`);
});
test('随手抄来的都认：小写、没横线、全角、O 和 0、I 和 L、整句话贴进来', () => {
  const at = CODES.findIndex((c) => c.includes('0') && c.includes('1')), code = CODES[at], ok = (t) => { const r = readWar(t); assert.equal(r.ok, true, t); assert.equal(r.war.code, code); };
  ok(flat(code)); ok(code.toLowerCase()); ok(code.replaceAll('-', ' ')); ok(code.replaceAll('-', ' - ')); ok(code.replaceAll('-', '–')); ok(code.replaceAll('0', 'O')); ok(code.replaceAll('0', 'o').replaceAll('1', 'l')); ok(code.replaceAll('1', 'I')); ok('  ' + code + '\n'); ok([...code].map((c) => (c === '-' ? c : String.fromCharCode(c.charCodeAt(0) + 0xfee0))).join(''));
  ok(`我在储蓄银行一单搬了 $48 万，用时 3 分 53 秒。你来：${code}`); ok(`I cleared $480K at City Savings in 3:53. Your turn: ${code}`); ok(`I cleared $480K at City Savings in 3:53. Your turn: ${code} haha good luck`); ok(`你来：${flat(code).toLowerCase()}。快点`);
});
test('整句话贴进来、里面的码抄错了：填出来的还是那一段码，不是前面半句话', () => {
  for (let i = 0; i < 400; i++) {
    const w = one(i * 10), s = flat(w.code), p = i % 25, m = money(cashOf(w)), at = (x) => [`我在街角信用社一单搬了 ${m}，用时 8 分 ${i % 60} 秒。你来：${x}`, `I cleared ${m} at Central Commercial Bank in 8:0${i % 10}. Your turn: ${x}`], got = (x, y, err) => { for (const t of at(x)) { const r = readWar(t); assert.deepEqual([r.err, r.got], [err, y], t); } };
    const typo = s.slice(0, p) + CODE.abc[(CODE.abc.indexOf(s[p]) + 1 + (i % 31)) % 32] + s.slice(p + 1), less = s.slice(0, p) + s.slice(p + 1), odd = s.slice(0, p) + 'U' + s.slice(p + 1); for (const t of at(w.code)) assert.equal(readWar(t).war?.code, w.code, t);
    got(dash(typo), typo, 'sum'); if (p) got(less.match(/.{1,5}/g).join('-'), less, 'len'); got(dash(odd), odd, 'char');
  }
});
test('认不出的时候说得清哪里不对', () => {
  const s = flat(CODES[3]); for (const t of ['', '   ', '你好', null, undefined]) assert.deepEqual([readWar(t).err, readWar(t).n], ['len', 0]); const few = readWar(s.slice(0, 22)); assert.deepEqual([few.err, few.n], ['len', 22]); const many = readWar(s + 'AB'); assert.deepEqual([many.err, many.n], ['len', 27]);
  const u = readWar(s.slice(0, 7) + 'U' + s.slice(8)); assert.deepEqual([u.err, u.bad], ['char', 'U']); for (const r of [few, u, readWar('0'.repeat(25)), readWar('Z'.repeat(25))]) { assert.equal(r.ok, false); assert.equal(r.war, null); }
  const rng = makeRng(5); let hit = 0; for (let i = 0; i < 20000; i++) if (readWar(Array.from({ length: 25 }, () => rng.pick([...CODE.abc])).join('')).ok) hit++; assert.ok(hit < 12, `乱敲的 2 万封里认成真的 ${hit} 封`);
});
test('旧版写的照样能打，新版写的请人更新，没开的地方说一声', () => {
  const r = RUNS[5], was = WAR.ver; try { WAR.ver = was + 1; const next = writeWar(r); const old = readWar(CODES[5]); assert.deepEqual([old.ok, old.old], [true, true]); assert.ok(createRun(fresh(0), ...Object.values(warRun(old.war, fresh(0)))).hand.items.length); WAR.ver = was; assert.deepEqual([readWar(next).ok, readWar(next).err], [false, 'new']); } finally { WAR.ver = was; }
  const far = CODES.find((c) => readWar(c).war.place === 'reserve'); SOON.add('place:reserve'); try { assert.equal(readWar(far).err, 'soon'); } finally { SOON.delete('place:reserve'); } assert.equal(readWar(far).ok, true);
});
test('真 run 来回一次：发牌逐件相同，条件、金额也相同，不管接的人玩到哪了', () => {
  const late = fresh(0); Object.assign(late, { cash: 9e6, xp: 1e6 }); late.story.ch = 8; late.story.ended = true; late.gear = fairGear(6, 1); for (const k in late.tal) late.tal[k] = 5; for (const k in late.street.shops) late.street.shops[k] = 3; late.hand = { last: { corner: 'B', savings: 'C', jewel: 'D' }, cut: { corner: 'x', savings: 'west', jewel: 'front' } }; late.stat.runs = 90; late.kit.sets[0] = { name: '我的', items: ['wok'], crew: [], seat: 'bear' };
  for (let i = 0; i < 4000; i += 5) {
    const r = RUNS[i], w = one(i), run = [fresh(0), late].map((d) => { const was = JSON.stringify(d), x = warRun(w, d), q = createRun(d, x.card, x.opt); assert.equal(JSON.stringify(d), was, '开局不写存档'); return q; });
    for (const q of run) { assert.deepEqual(q.hand, r.hand, CODES[i]); assert.equal(q.par, r.par); assert.equal(q.tier, r.tier); assert.equal(q.relic, null); assert.deepEqual([...q.kit.items].sort(), [...r.kit.items].sort()); assert.equal(q.plan.locks > 0, r.plan.locks > 0); assert.deepEqual(q.mods.heist.filter((m) => /^(tier|night)\//.test(m)), r.mods.heist.filter((m) => /^(tier|night)\//.test(m))); assert.equal(q.warOf.code, w.code); }
    assert.deepEqual(run[0].stats, run[1].stats, '两个人的底子一模一样'); assert.deepEqual(run[0].mods, run[1].mods); assert.equal(run[0].time, run[1].time); assert.deepEqual(run[0].kit, run[1].kit);
  }
});
test('底子按写战书那一章的普通人配；两件大家伙两件小零件的搭配不会被裁；也能用自己的口袋', () => {
  const at = RUNS.findIndex((r) => used({ items: r.kit.items, crew: r.kit.crew.filter((c) => !c.seat).map((c) => c.id) }) === KIT.big + KIT.small); assert.ok(at >= 0); const x = warRun(one(at), fresh(0)), q = createRun(fresh(0), x.card, x.opt); assert.deepEqual([...q.kit.items].sort(), [...RUNS[at].kit.items].sort()); assert.equal(used(one(at).kit), KIT.big + KIT.small);
  const a = CODES.findIndex((c) => readWar(c).war.ch === 2), b = CODES.findIndex((c) => readWar(c).war.ch === 6), st = (i) => { const y = warRun({ ...readWar(CODES[i]).war, kit: { items: [], crew: [], seat: 'rabbit' } }, fresh(0)); return createRun(fresh(0), y.card, y.opt).stats; }; assert.ok(st(b).vanSlots > st(a).vanSlots); assert.ok(st(b).moveSpeed > st(a).moveSpeed);
  const me = fresh(0); me.story.ch = 3; me.street.shops.noodle = 1; me.kit.sets[0] = { name: '老三样', items: ['wok'], crew: [], seat: 'rabbit' }; const y = warRun(one(at), me, true), o = createRun(me, y.card, y.opt); assert.deepEqual(o.hand, q.hand, '换口袋不换牌'); assert.deepEqual(o.kit.items, y.opt.force.war.use.items); assert.equal(o.warOf.own, true); assert.equal(o.kit.name, '老三样');
});
test('不给钱、不算单数、不推进度：打完只多一条记录，out 清掉；settle 不收这一单', () => {
  const d = career(77, 25, () => {}), w = one(9), x = warRun(w, d); takeWar(d, w, 1); const was = clone(d); delete was.wars;
  for (const o of [{}, { bust: true }, { n: 0 }]) { const r = createRun(d, x.card, x.opt); depart(d, r); assert.ok(d.out); d.seen['bk.' + w.place] ??= r.no; d.seen['kit.fake'] = r.no; play(r, 4, o); assert.throws(() => settle(d, r)); const e = endWar(d, r, 2); closeOut(d); assert.equal(d.out, null); assert.equal(e.war.code, w.code); assert.equal(d.wars.length, 1); const now = clone(d); delete now.wars; assert.deepEqual(now, { ...was, seen: { ...was.seen } }); }
  assert.ok(d.wars[0].mine.pts > 0, '留着最好的一次'); const best = clone(d.wars[0].mine), q = createRun(d, x.card, x.opt); depart(d, q); q.quit = true; play(q, 4); q.quit = true; assert.equal(endWar(d, q, 3), null, '中途退出不记'); closeOut(d); assert.deepEqual(d.wars[0].mine, best); assert.equal(d.stat.runs, was.stat.runs); assert.equal(d.cash, was.cash);
});
test('打到一半关了网页：开机只清记号，单数、钱、今晚的牌都不动；战书里头一回看的讲解也抹掉', () => {
  const d = career(78, 20, () => {}), x = warRun(one(11), d); ensure(d); const was = clone(d), r = createRun(d, x.card, x.opt); depart(d, r); for (const id of ['bk.' + r.place.id, 'm_fake', 'kit.fake']) d.seen[id] ??= r.no; /* 开场演出一放完就存盘 */ const e = clone(d), back = resumeOut(e); assert.deepEqual(back, { kind: 'war', sum: null }); assert.deepEqual(e, was);
});
test('关掉网页再开，最近五单还能写；大活、特殊地点、老物件、头几单、没得手的都不进', () => {
  const box = new Map(), store = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, String(v)), removeItem: (k) => box.delete(k) }, want = [], A = new State(store); let odd = 0; A.load();
  A.d = career(4242, 48, (r) => { const plain = r.night.kind === 'bank' && !r.relic && !r.plan.fixed && !r.plan.jackAt && (r.ch === 1 || r.plan.on.includes('kick')); assert.equal(canWrite(r), plain, `${r.night.kind} ${r.place.id}`); if (plain) want.push(writeWar(r)); else odd++; }); assert.ok(odd > 3); A.touch(); A.save();
  const B = new State(store); B.load(); assert.deepEqual(B.d.recent, want.slice(-5)); assert.equal(B.d.recent.length, 5); for (const c of B.d.recent) assert.equal(readWar(c).ok, true); const n = B.d.recent.length, r = play(createRun(B.d, null, { force: { relic: null, tier: 1 } }), 3, { bust: true }); settle(B.d, r); assert.equal(canWrite(r), false); assert.equal(B.d.recent.length, n);
});
test('短码里没有名字、没有任何个人信息：换名字、换钱、换存档种子，码一个字不变', () => {
  const a = fresh(0), b = fresh(12345); for (const d of [a, b]) { d.stat.runs = d.stat.wins = 9; d.story.ch = 2; d.story.seen = Object.fromEntries(['cover', 'alarm', 'relic', 'kick'].map((k) => [k, 1])); } Object.assign(b, { cash: 55555, born: 777, seed: 424242, xp: 900 }); a.kit.sets[0].name = '甲'; b.kit.sets[0].name = '张三 13800138000'; b.kit.sets[1] = { name: 'secret@mail', items: [], crew: [], seat: 'rabbit' }; b.look.hood = 'gold';
  const card = { place: 'corner', kind: 'bank', tier: 1, manifest: 'plain', seed: 20260801, hint: null, hits: false, bounty: null }, [p, q] = [a, b].map((d) => { const r = play(createRun(d, card, { force: { relic: null } }), 7); settle(d, r); return writeWar(r); }); assert.ok(p); assert.equal(p, q);
  const w = readWar(q).war, keys = (o) => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? keys(v) : [k])); assert.deepEqual(keys(w).sort(), ['bad', 'ch', 'code', 'crew', 'cut', 'ev', 'grabs', 'items', 'job', 'job', 'last', 'locks', 'manifest', 'must', 'place', 'pts', 'seat', 'secs', 'seed', 'std', 'tier'].sort()); assert.ok(!/张三|secret|138001/.test(JSON.stringify([w, warRun(w, b)])));
});
test('回信：打完把自己的成绩写回去，牌一个字不差；对方再打还是同一副', () => {
  for (let i = 0; i < 4000; i += 97) { const w = one(i), d = fresh(0), x = warRun(w, d), r = play(createRun(d, x.card, x.opt), i); r.ok = true; const e = endWar(d, r, 5), back = readWar(e.mine.code); assert.equal(back.ok, true, CODES[i]); assert.equal(back.war.std, true); assert.deepEqual(back.war.score, scoreOf(r)); const same = ({ code, score, std, ...o }) => { void code; void score; void std; return o; }; assert.deepEqual(same(back.war), same(w)); assert.equal(canWrite(r), false, '战书不进最近五单'); }
});
test('比成绩：钱多的赢，差不到百分之一看谁快，两样都一样算平手；被抓的一定输', () => {
  const S = (pts, secs = 100, grabs = 0) => ({ pts, secs, grabs }); assert.equal(judge(S(1200), S(1000)).win, 1); assert.equal(judge(S(900), S(1000)).win, -1); assert.equal(judge(S(1005, 90), S(1000, 100)).win, 1); assert.equal(judge(S(995, 90), S(1000, 100)).win, 1); assert.equal(judge(S(1005, 120), S(1000, 100)).win, -1); assert.equal(judge(S(1000), S(1000)).win, 0); assert.equal(judge(S(0, 10), S(1000)).win, -1); assert.equal(judge(S(0, 10), S(0, 99)).win, 0);
  assert.deepEqual(judge(S(1200, 80, 2), S(1000, 90, 0)).rows, [{ id: 'cash', mine: 1200, his: 1000, better: 1 }, { id: 'secs', mine: 80, his: 90, better: 1 }, { id: 'grabs', mine: 2, his: 0, better: -1 }]); assert.deepEqual(judge(S(0, 10), S(900, 200)).rows.map((r) => r.better), [-1, -1, 0], '被抓得快不算快'); for (const r of judge(S(1), S(1)).rows) assert.ok(Object.is(r.better, 0));
});
test('存着的战书最多 20 封，旧的先掉；同一封再接只挪位置，成绩留着', () => {
  const d = fresh(0); for (let i = 0; i < 25; i++) takeWar(d, one(i * 11), i); assert.equal(d.wars.length, WAR.keep); assert.equal(d.wars[0].code, CODES[55]); d.wars[2].mine = { pts: 5, secs: 90, grabs: 0 }; d.wars[4].mine = { pts: 'x' }; takeWar(d, readWar(d.wars[4].code).war, 98); assert.equal(d.wars.at(-1).mine, null, '坏数当没打过'); const c = d.wars[2].code; takeWar(d, readWar(c).war, 99); assert.equal(d.wars.length, WAR.keep); assert.deepEqual(d.wars.at(-1), { code: c, mine: { pts: 5, secs: 90, grabs: 0 }, at: 99 });
});
test('做成一次大活，布告栏上才有这张红纸；用真的“没做好”名单也能写能打', () => {
  const d = fresh(0); assert.equal(warOpen(d), false); d.story.got.coin = 9; assert.equal(warOpen(d), true); for (const k of LIVE) SOON.add(k); try { let n = 0; career(31, 50, (r) => { if (!canWrite(r)) return; const w = readWar(writeWar(r)); assert.ok(w.ok); const x = warRun(w.war, fresh(0)); assert.deepEqual(createRun(fresh(0), x.card, x.opt).hand, r.hand); n++; }); assert.ok(n > 20, `${n} 单`); } finally { SOON.clear(); }
  const w = one(2), x = warRun(w, d); assert.match(x.opt.force.plan.say[0], /看你的$/); assert.ok(x.opt.force.plan.say[1].includes(money(cashOf(w)))); assert.equal(x.card.pay, 0); assert.ok(par(w.place, w.tier, w.ch) > 0); assert.equal(ECO.ruler.length, 6);
});
