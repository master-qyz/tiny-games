// 发牌：六家 × 2000 个种子 × 全部货单，逐副查规矩；外加第一单固定那副、看牌、断路次序、不发牌的图。跑：node --test tools/deal.test.mjs（约 8 秒）
// 摆得下、走得通不在这里查，在 maps.test.mjs。
import test from 'node:test';
import assert from 'node:assert/strict';
import { MAPS as BANKS } from '../src/data/maps/banks.js';
import { MAPS as SPECIAL } from '../src/data/maps/special.js';
import { MAPS as ZERO } from '../src/data/maps/zero.js';
import { fillMap } from '../src/data/maps/index.js';
import { build, compose, dealRooms, heardOf, makeRng, nightsOf, peekRooms, roomIcons } from '../src/game/deal.js';
import { BAD, CARDS, FIRST, FIT, FIX, ICONS_MAX, N, NIGHT, PILE, SAFE_DROPS, UNIT } from '../src/data/rooms.js';
import { MANIFESTS, OK } from '../src/data/deals.js';
import { MAXN } from '../src/data/special.js';
import { ECO, SPECIAL as TUNE } from '../src/data/tune.js';
import { BOX_DROPS, LOOT } from '../src/data/loot.js';

const SEEDS = 2000, IDS = Object.keys(BANKS), M = Object.fromEntries(Object.entries({ ...BANKS, ...SPECIAL, ...ZERO }).map(([k, m]) => [k, fillMap(k, m)])), deal = (id, o = {}) => build(id, { map: M[id], ...o });
const TEACH = ['', 'W', 'E', 'M', 'EW', 'EWM'], json = JSON.stringify, seedOf = (i) => (i * 104729 + 7) >>> 0;
/** 点位上放了什么：一个点位最多一样 */
const spotOf = (m, id, l) => m.rooms.find((r) => r.id === id).spots.find((s) => s[1] === l[1] && s[2] === l[2]);

/** 一副牌的全部规矩。不合就抛，带上是哪一副 */
function rules(id, h, o) {
  const m = M[id], bad = (s) => { throw new Error(`${id} ${o.night} 种子 ${o.seed} badOk=${o.badOk}：${s}`); }, room = Object.fromEntries(h.rooms.map((r) => [r.id, r])), cards = h.rooms.map((r) => r.card);
  if (h.rooms.length !== m.rooms.length || h.night !== o.night || h.seed !== o.seed) bad('样子不对');
  // 镇店货：正好一件，在能放的房间，不连着两晚同一间，那间不上锁
  if (cards.filter((c) => c === 'J').length !== 1 || room[h.trophyRoom].card !== 'J' || !m.rooms.find((r) => r.id === h.trophyRoom).jack) bad('镇店货房不对'); if (h.trophyRoom === o.last) bad('镇店货连着两晚同一间'); if (h.locks.includes(h.trophyRoom)) bad('镇店货那间锁着');
  if (h.items.filter((i) => i.type === 'trophy').map((i) => i.room).join() !== h.trophyRoom) bad('镇店货不在镇店货房');
  // 坏牌：不超上限，没教过的不出现；空房里没有货，有锁的晚上挂着钥匙，自己不上锁
  const evil = cards.filter((c) => CARDS[c].bad); if (evil.length > BAD[id]) bad('坏牌太多 ' + evil); for (const c of evil) if (!o.badOk.includes(c)) bad('出现了没教过的 ' + c);
  for (const r of h.rooms) { if (r.key !== (r.card === 'E' && h.locks.length > 0)) bad(r.id + ' 的钥匙不对'); if (r.nap !== (r.card === 'W') || r.trap !== (r.card === 'M')) bad(r.id + ' 屋里的人和机关不对'); if (r.card === 'E' && (r.loot.length || h.locks.includes(r.id))) bad(r.id + ' 空房有货或者锁着'); if (r.nap && !(r.loot.some((l) => l[0] === 'nap') && r.loot.some((l) => l[0] === 'safe'))) bad('值班房少了椅子或保险柜'); }
  // 货单：那一夜的满仓牌一定在，两间（信用社除了镇店货只剩一间）；多出来的满仓牌可以是别的
  const full = h.rooms.filter((r) => r.card === 'F').map((r) => r.theme); if (NIGHT[o.night] && full.filter((t) => t === NIGHT[o.night]).length < Math.min(2, m.rooms.length - 1)) bad('满仓牌是 ' + full);
  // 锁和老物件
  if (h.locks.length !== o.locks || new Set(h.locks).size !== h.locks.length) bad('锁了 ' + h.locks); const relics = h.items.filter((i) => i.type === 'relic');
  if (o.relic ? relics.length !== 1 || relics[0].room !== h.relicRoom || h.relicRoom === h.trophyRoom || room[h.relicRoom].loot.find((l) => l[0] === 'relic')[4].id !== o.relic : relics.length || h.relicRoom) bad('老物件不对'); if (o.relic && h.locks.length && !h.locks.includes(h.relicRoom)) bad('老物件没在锁着的一间');
  // 点位：放得对、不重叠、件数在范围里；推着走的只放门够宽的点
  for (const r of h.rooms) {
    const used = new Set(); for (const l of r.loot) {
      const s = spotOf(m, r.id, l), n = l[4]?.n; if (!s) bad(`${r.id} 的 ${l[0]} 不在点位上`); if (used.has(s)) bad(r.id + ' 一个点位放了两样'); used.add(s); if (!FIT[l[0]].includes(s[0])) bad(`${l[0]} 放在 ${s[0]} 点位`);
      if (['pallet', 'atm', 'statue'].includes(l[0]) && s[0] !== 'p') bad('大件放在窄地方'); if (N[l[0]] && !(n >= N[l[0]][0] && n <= N[l[0]][1])) bad(`${l[0]} 有 ${n} 件`);
    }
    for (const p of r.props) { const s = spotOf(m, r.id, p); if (!s || used.has(s)) bad(`${r.id} 的 ${p[0]} 和货抢地方`); used.add(s); }
    const has = (...k) => r.loot.some((l) => k.includes(l[0])), want = [(r.card === 'J' || has('gold')) && 'gold', r.card === 'W' ? 'snore' : has('box', 'safe') && 'tick', r.card === 'M' && 'red', has('relic') && 'relic'].filter(Boolean); if (r.hints.join() !== want.join()) bad(`${r.id} 门口提示 ${r.hints}，该是 ${want}`);
  }
  // 钱：逐件加得起来；全场在目标的 85%–106%（镇店货按留给它的那一份算）
  const sum = h.items.reduce((a, i) => a + i.value, 0), all = (sum + (m.total * ECO.FACE) * m.share.jack) / (m.total * ECO.FACE); if (sum !== h.total || h.items.some((i) => !(i.value >= 0) || !(i.n >= 1))) bad('总值对不上'); if (all < 0.85 || all > 1.06) bad(`全场是目标的 ${(all * 100).toFixed(1)}%`);
  if (h.items.length !== m.loot.length + h.rooms.reduce((a, r) => a + r.loot.length, 0)) bad('件数对不上'); return all;
}
for (const id of IDS) test(`${id}：${SEEDS} 个种子 × ${nightsOf(id).length} 种货单，每副都守规矩`, () => {
  const last = {}, zone = { hall: 0, near: 0, deep: 0 }, m = M[id]; let n = 0, lo = 9, hi = 0;
  for (let i = 0; i < SEEDS; i++) for (const night of nightsOf(id)) {
    const badOk = TEACH[i % 6], locks = id === 'corner' ? 0 : i % 3, relic = i % 4 ? 'pot' : null, o = { seed: seedOf(i), night, last: last[night] ?? null, relic, tier: 2, badOk, locks }, h = deal(id, { ...o, plan: { badOk, locks } }), all = rules(id, h, o);
    if (i % 8 === 0 && json(h) !== json(deal(id, { ...o, plan: { badOk, locks } }))) assert.fail(`${id} 种子 ${o.seed} 两次不一样`); last[night] = h.trophyRoom; lo = Math.min(lo, all); hi = Math.max(hi, all); n++;
    for (const v of h.items) if (v.type !== 'trophy') zone[v.room ? m.rooms.find((r) => r.id === v.room).zone : 'hall'] += v.value / (m.total * ECO.FACE);
  }
  // 大厅二成、近处三成半、深处两成七，剩下一成八是镇店货：平均数对得上，哪一副都可以偏（珠宝行大厅的展柜一只两包珠宝，多四个点）
  for (const k in zone) assert.ok(Math.abs(zone[k] / n - m.share[k]) < 0.045, `${k} 平均 ${(zone[k] / n).toFixed(3)}，该是 ${m.share[k]}`); assert.equal(+(m.share.hall + m.share.near + m.share.deep + m.share.jack).toFixed(3), 1); assert.ok(lo > 0.85 && hi < 1.06);
  assert.ok((zone.hall + zone.near + zone.deep) / n > 0.77, '不碰镇店货拿不到八成');
});
test('每家的货单都发得出来；一摞牌比房间多三张', () => { for (const id of IDS) { assert.equal(PILE[id].length, M[id].rooms.length + 3, id); for (const k of OK[id]) assert.ok(nightsOf(id).includes(k), `${id} 发不出 ${k}`); for (const k of nightsOf(id)) assert.ok(MANIFESTS[k], k); } });
test('发法够多：储蓄银行至少九十种；哪一家连着两晚都不会一样', () => {
  const ways = (id, locks, o = {}) => { const s = new Set(); for (let i = 0; i < SEEDS; i++) { const h = deal(id, { seed: seedOf(i), tier: 2, plan: { locks }, ...o }); s.add(h.rooms.map((r) => r.card).join('') + (locks ? h.locks.slice().sort() : '')); } return s.size; };
  assert.ok(ways('savings', 0) >= 90, '储蓄 ' + ways('savings', 0)); assert.ok(ways('savings', 2) >= 200, '算上锁 ' + ways('savings', 2)); for (const id of IDS.slice(2)) assert.ok(ways(id, 0) >= 90, id);
  const look = (h) => h.rooms.map((r) => r.card + r.loot.map((l) => l.slice(0, 3)).join()).join('|'); for (const id of IDS) { let last = null, was = ''; const ten = []; for (let i = 0; i < 400; i++) { const h = deal(id, { seed: seedOf(i), last, tier: 2 }), s = look(h); assert.notEqual(s, was, `${id} 第 ${i} 晚和昨晚一样`); last = h.trophyRoom; was = s; ten.push(s); } const all = new Set(ten); assert.ok(all.size >= (id === 'corner' ? 12 : 90), `${id} 四百晚只有 ${all.size} 种摆法`); }
});
test('假画那晚：真的至少两幅，假的至少一幅、一文不值，总值不变', () => {
  const id = 'jewel'; for (const night of nightsOf(id)) for (let i = 0; i < SEEDS; i++) {
    const h = deal(id, { seed: seedOf(i), night, tier: 2, relic: 'pot', plan: { locks: 2, on: ['fakeart'] } }), arts = h.items.filter((v) => v.type === 'art'), fake = arts.filter((v) => v.fake);
    assert.ok(arts.length - fake.length >= 2 && fake.length >= 1, `${id} ${night} 种子 ${h.seed}：真 ${arts.length - fake.length} 假 ${fake.length}`); assert.ok(fake.every((v) => v.value === 0)); const all = h.total / (M[id].total * ECO.FACE) + M[id].share.jack; assert.ok(all > 0.85 && all < 1.06, `${id} ${all}`);
  }
});
test('第一单永远是这一副：一号库三架金条，二号库两堆钱袋一架钞票', () => {
  for (const seed of [1, 5, 99]) {
    const h = deal('corner', { seed, plan: { fixed: 'first', locks: 2 } }), of = (id) => h.rooms.find((r) => r.id === id).loot.map((l) => [l[0], l[4].n]); assert.deepEqual(of('A'), [['gold', 5], ['gold', 5], ['gold', 5]]); assert.deepEqual(of('B'), [['coins', 2], ['coins', 3], ['cash', 23]]);
    assert.deepEqual([h.trophyRoom, h.locks, h.relicRoom, h.cutOrder], [null, [], null, []]); assert.deepEqual(h.rooms.map((r) => [r.card, r.theme, r.sum]), [['F', 'gold', 39000], ['F', 'coin', 29200]]); assert.ok(!h.items.some((i) => i.type === 'trophy'));
  }
  assert.ok(!('items' in FIRST.rooms[0]) && FIRST.rooms[1].items, '固定的那副被改掉了');
});
test('剧情能指定：镇店货在哪间、不放镇店货、没教过的坏牌换成普通货', () => {
  for (let i = 0; i < 200; i++) {
    assert.equal(deal('corner', { seed: seedOf(i), last: 'B', plan: { jackAt: 'B' } }).trophyRoom, 'B'); const h = deal('central', { seed: seedOf(i), tier: 3, relic: 'pot', plan: { jackOff: true, locks: 2 } }); assert.equal(h.trophyRoom, null); assert.ok(h.rooms.every((r) => r.card !== 'J') && !h.items.some((v) => v.type === 'trophy') && h.locks.includes(h.relicRoom));
    assert.ok(deal('reserve', { seed: seedOf(i) }).rooms.every((r) => !CARDS[r.card].bad), '一档没教过坏牌');
  }
  assert.equal(deal('savings', { night: 'art' }).night, 'plain', '这家没有画展夜，按平常夜发'); const o = { id: 'savings', map: M.savings, seed: 8 }; assert.deepEqual(dealRooms(o), dealRooms(o));
});
test('头一回教一张坏牌的那晚一定发得到它；不点名时一副牌都不变', () => {
  for (const id of IDS) for (const k of 'WEM') { if (!PILE[id].includes(k)) continue; let miss = 0; for (let i = 0; i < 80; i++) { const o = { seed: seedOf(i), map: M[id], tier: 1 }, h = build(id, { ...o, plan: { locks: 0, badOk: k, must: k } }); if (!h.rooms.some((r) => r.card === k)) miss++; assert.ok(h.rooms.filter((r) => CARDS[r.card].bad).length <= BAD[id]); assert.deepEqual(build(id, { ...o, plan: { locks: 0, badOk: k } }), build(id, { ...o, plan: { locks: 0, badOk: k, must: null } })); } assert.equal(miss, 0, `${id} ${k} 有 ${miss} 晚没发到`); }
});
test('断路先试哪一处：头一回正门，以后轮着来，点名的排第一，不断的给空', () => {
  const ids = M.savings.cuts.map((c) => c.id), go = (o, id = 'savings') => deal(id, { seed: 3, ...o }).cutOrder; assert.deepEqual(go({}), ids); assert.deepEqual(go({ lastCut: 'front' }), ['round', 'west', 'east', 'front']); assert.deepEqual(go({ lastCut: 'east' }), ids);
  assert.deepEqual(go({ lastCut: 'front', plan: { cutAt: 'west' } }), ['west', 'round', 'east', 'front']); assert.deepEqual(go({ plan: { cuts: false } }), []); assert.deepEqual(go({}, 'corner'), []); for (const id of IDS.slice(1)) assert.deepEqual(go({ lastCut: 'round' }, id).slice().sort(), M[id].cuts.map((c) => c.id).sort());
  assert.deepEqual(go({}, 'casino'), ['front', 'vault']); assert.deepEqual(go({ lastCut: 'front' }, 'casino'), ['vault', 'front']);
});
test('黑客先看两间：同一副永远是同两间，按房号排好，图标最多三个；假画照样算画', () => {
  for (const id of IDS) for (let i = 0; i < 50; i++) { const h = deal(id, { seed: seedOf(i), tier: 2 }), a = peekRooms(id, h, 2, { map: M[id] }); assert.deepEqual(a, peekRooms(id, h, 2, { map: M[id] })); assert.equal(a.length, 2); assert.ok(a[0].id < a[1].id); for (const r of a) { assert.equal(r.name.length, 2); assert.ok(r.icons.length <= ICONS_MAX && (r.empty ? !r.icons.length : r.icons.length)); const q = h.rooms.find((v) => v.id === r.id); if (q.card === 'J') assert.equal(r.icons[0], 'crown'); assert.equal(r.who, { W: 'guard', M: 'laser' }[q.card] ?? null); } }
  assert.deepEqual(roomIcons({ card: 'N', loot: [['art', 1, 1, 0, { fake: true }]] }).icons, ['art']); assert.deepEqual(roomIcons({ card: 'N', loot: [['relic', 1, 1, 0, { id: 'pot' }], ['gold', 1, 1, 0, { n: 9 }]] }).icons, ['relic', 'gold']);
});
test('翻开三间算听见一次；不够三间的地方全翻开就算', () => { const at = (id, n) => heardOf(id, n, { map: M[id] }); assert.deepEqual([at('corner', 1), at('corner', 2), at('savings', 2), at('savings', 3), at('zero1', 0), at('zero1', 9)], [false, true, false, true, false, false]); });
test('拼成老格式的图：货一件不少，家具带着，别的字段原样', () => {
  for (const id of IDS) { const h = deal(id, { seed: 12, tier: 2, relic: 'pot', plan: { locks: 2 } }), c = compose(M[id], h); assert.deepEqual(c.loot.map((l) => l[0]), h.items.map((i) => i.type)); assert.ok(c.props.length >= M[id].props.length + M[id].rooms.reduce((a, r) => a + r.rest.length, 0)); assert.equal(c.rows, M[id].rows); assert.ok(!M[id].loot.some((l) => l[0] === 'trophy')); }
  assert.equal(compose(null, null), null); assert.equal(compose(M.savings, null), M.savings);
});

// ---------- 不发牌的图 ----------
test('特殊地点：货照地图摆，车厢大了件数跟着涨，肥的多瘦的少，不超过架子放得下的', () => {
  for (const id of Object.keys(SPECIAL)) {
    const m = M[id], lo = deal(id, { slots: TUNE.stock[0] }), hi = deal(id, { slots: TUNE.stock[1] }), base = m.loot.map((l) => l[4]?.n ?? m.fill[l[0]]); assert.deepEqual([lo.night, lo.trophyRoom, lo.locks, lo.relicRoom], ['plain', null, [], null]); assert.equal(lo.items.length, m.loot.length); assert.ok(lo.rooms.every((r) => r.card === null));
    lo.items.forEach((v, i) => { const l = m.loot[i]; assert.deepEqual([v.type, v.cx, v.cz], l.slice(0, 3)); if (MAXN[v.type]) { assert.equal(v.n, base[i], `${id} 二十格的时候件数照地图写的`); assert.equal(hi.items[i].n, Math.max(base[i], MAXN[v.type])); } else assert.equal(v.n, hi.items[i].n); }); assert.ok(hi.total > lo.total); assert.deepEqual(compose(m, hi).loot.map((l) => l[4]?.n ?? 0).filter(Boolean), hi.items.filter((v) => ['cash', 'till', 'cart', 'gold', 'coins', 'sack'].includes(v.type)).map((v) => v.n));
    const room = m.rooms.find((r) => lo.items.some((v) => v.room === r.id && v.type === 'cash')).id, one = (o) => deal(id, { slots: 20, plan: o }).rooms.find((r) => r.id === room).sum, was = one({}); assert.ok(one({ fat: [room] }) > was && one({ thin: room }) < was, `${id} 的 ${room} 肥瘦不对`); assert.equal(one({ fat: ['nowhere'] }), was); for (const v of deal(id, { slots: 48, plan: { fat: m.rooms.map((r) => r.id) } }).items) if (MAXN[v.type]) assert.ok(v.n <= Math.max(MAXN[v.type], m.fill[v.type]));
    const deep = m.rooms.find((r) => r.deep).id; for (const spot of m.spots) if (!m.doll) { const t = deal(id, { plan: { spot } }).items.find((v) => v.type === 'trophy'); assert.deepEqual([t.cx, t.cz, t.room], [...spot, deep]); }
  }
});
test('零号金库没有货；没有图的地方给一副空牌', () => {
  for (const id of Object.keys(ZERO)) { const h = deal(id); assert.deepEqual([h.items, h.rooms, h.total, h.cutOrder], [[], [], 0, []]); } const e = build(null, { seed: 7 }); assert.deepEqual(Object.keys(e).sort(), Object.keys(deal('savings')).sort()); assert.deepEqual([e.seed, e.items, e.rooms, e.trophyRoom], [7, [], [], null]); assert.deepEqual(build('nowhere', { map: undefined }).items, []);
});
test('单价跟着货表走', () => {
  const avg = (d) => d.reduce((a, [t, w]) => a + LOOT[t].value * w, 0) / d.reduce((a, v) => a + v[1], 0); assert.equal(UNIT.cash, LOOT.cash.value); assert.ok(Math.abs(UNIT.box - 6 * avg(BOX_DROPS)) < 1e-9 && Math.abs(UNIT.safe - avg(SAFE_DROPS)) < 1e-9); for (const k of FIX) assert.ok(UNIT[k] > 0, k); const r = makeRng(5), q = makeRng(5); assert.deepEqual([r(), r.pick([1, 2, 3]), r.shuffle([1, 2, 3, 4])], [q(), q.pick([1, 2, 3]), q.shuffle([1, 2, 3, 4])]);
});
test('配货分卡在半捆时，第四版街角银行的两架钞票仍按原顺序摆',()=>{
  const hand=build('corner',{seed:2,tier:3,slots:14});
  assert.deepEqual(hand.items.filter(x=>x.type==='cash').map(x=>x.n),[16,33,32]);
});
