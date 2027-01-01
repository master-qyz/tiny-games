// 房间牌：把一晚的发牌算成确切的货单。纯函数，不碰 three / DOM；同一个种子永远发出同一副。
// 规矩：一间房一张牌；镇店货不连着两晚同一间、它那间从不上锁；坏牌有上限；不管怎么发，全场都凑成地图的 total；平面和零碎另用自己的随机数。
// 牌面、牌堆、每种牌放什么在 data/rooms.js；房间和点位在 data/maps/*.js。没有 spots 的图（四处特殊地点、零号金库）不发牌，货照地图写的，只按车位和今晚肥瘦改件数。
import { sheet } from './layout.js';
import { MAPS } from '../data/maps/index.js';
import { UNIT, BOXES, CART, CARDS, PILE, BAD, N, FIX, SLACK, FIT, FILL, BIG, TOP, NIGHT, FIRST, DRESS, DRESS_WALL, ICON, ICONS_MAX } from '../data/rooms.js';
import { ECO, SPECIAL } from '../data/tune.js';
import { LOOT, faceValue } from '../data/loot.js';
import { MAXN, stock } from '../data/special.js';
import { dealNooks } from './nooks.js';

export function makeRng(seed) {
  let s = seed >>> 0 || 1; const r = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.pick = (a) => a[Math.floor(r() * a.length)]; r.shuffle = (a) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }; return r;
}
/** 这家能出哪几种货单：'plain' 永远有。今晚卡实际出哪几种再听 data/deals.js 的 OK */
export const nightsOf = (place) => ['plain', ...Object.keys(NIGHT).filter((k) => FILL[place]?.F[NIGHT[k]])];

/**
 * 发一副。o: { id 地点, map, seed, night = 'plain', lastJack 上一晚镇店货在哪间, badOk 已经教过的坏牌 'EWM', locks 今晚锁几间,
 *      must 今晚一定要发到的那张坏牌 'W'|'E'|'M'（头一回教它的那晚；货单夜两间都满仓时放不下就算了）,
 *      fakes 今晚有假画（珠宝行二档起）：保证至少两幅真画，再按两真一假挂上假的,
 *      relic 今晚的老物件 id | null, fixed 固定的一副（信用社第一单）, jackOff 不放镇店货（大活用）, jackAt 镇店货指定在哪间（信用社第二单 'B'） }
 * 返回 { seed, night, jack, locks:[房号], relicRoom, rooms:[{ id, card, theme, loot, props, hints, trap, key, nap, budget, sum }], left 没装下的钱, sum }
 */
export function dealRooms(o) {
  const r = makeRng(o.seed); if (o.fixed) return price(o, o.fixed.rooms.map((f) => ({ ...f })), r, { locks: o.fixed.locks, relicRoom: o.fixed.relicRoom });
  const { map, id } = o, R = map.rooms, badOk = o.badOk ?? 'EWM', theme = NIGHT[o.night];
  const can = R.filter((q) => q.jack), elig = o.jackAt ? R.filter((q) => q.id === o.jackAt) : can.filter((q) => q.id !== o.lastJack), jack = o.jackOff ? null : r.pick(elig.length ? elig : can).id;
  // 一摞牌 → 去掉镇店货那张，没教过的坏牌换成普通牌，货单把两张普通牌换成那一夜的满仓牌（必出）
  const pile = [...PILE[id]].slice(1).map((c) => (CARDS[c].bad && !badOk.includes(c) ? 'N' : c)), rest = R.filter((q) => q.id !== jack), must = theme ? Array(Math.min(2, rest.length)).fill('F') : [];
  if (theme) for (let k = 0; k < 2; k++) pile.splice(pile.indexOf('N'), 1);
  const put = o.must && pile.includes(o.must) ? pile.splice(pile.indexOf(o.must), 1) : []; // 今晚头一回教的坏牌，一定发到
  let cards = null; for (let t = 0; t < 60 && !cards; t++) { const h = must.concat(put, r.shuffle(pile)).slice(0, rest.length); if (h.filter((c) => CARDS[c].bad).length <= BAD[id]) cards = h; }
  cards = r.shuffle(cards || must.concat(put, rest.map(() => 'N')).slice(0, rest.length));
  const themes = Object.keys(FILL[id].F).filter((k) => k !== 'big' || BIG.has(id)), used = [];
  const rooms = R.map((q) => { const card = q.id === jack ? 'J' : cards.pop(); let th = null; if (card === 'F') { th = must.length ? (must.pop(), theme) : r.pick(themes.filter((k) => !used.includes(k))); used.push(th); } return { id: q.id, card, theme: th }; });
  // 锁：镇店货那间从不锁；空房排在最后面，轮不到它（钥匙不能锁在自己屋里）。老物件一定在锁着的一间；没有锁的晚上随便一间不放镇店货的
  const free = rooms.filter((q) => q.card !== 'J' && q.card !== 'E').map((q) => q.id), spare = rooms.filter((q) => q.card === 'E').map((q) => q.id), locks = o.locks ? r.shuffle(free).concat(spare).slice(0, o.locks) : [];
  const relicRoom = !o.relic ? null : locks.length ? locks.find((q) => !spare.includes(q)) : r.pick(rooms.filter((q) => q.card !== 'J')).id;
  return price(o, rooms, r, { locks, relicRoom });
}

// 配货用固定的分值算完再换回票面。直接拿缩小后的价格分摊，同种子的两只架子可能互换一捆。
const weights = Object.fromEntries(Object.entries(ECO.stock).map(([k,v]) => [k, Math.round(v / ECO.FACE) * ECO.dealUnit]));
// 地图上的总额和覆盖单价都是配货分。展柜先还原包数，免得两包珠宝标出两个价。
const units = (map, table = UNIT) => map.unit ? { ...table, ...Object.fromEntries(Object.entries(map.unit).map(([k,v]) => [k, table === UNIT && k === 'case' ? Math.round(v * ECO.FACE / UNIT.case) * UNIT.case : v * (table === weights ? ECO.dealUnit : ECO.FACE)])) } : table;
/** 牌 → 钱 → 点位。先按区分钱，再一间间装；装不下的挪去别间 */
function price(o, rooms, r, { locks, relicRoom }) {
  const { map, id } = o, U = units(map,weights), face = units(map), S = map.share, T = map.total * ECO.dealUnit, F = FILL[id], def = Object.fromEntries(map.rooms.map((q) => [q.id, q])), share = (q) => def[q.id].w * CARDS[q.card].m;
  let spill = 0; for (const z of ['near', 'deep']) { const list = rooms.filter((q) => def[q.id].zone === z), sum = list.reduce((a, q) => a + share(q), 0); for (const q of list) q.budget = sum ? (S[z] * T * share(q)) / sum : 0; if (!sum) spill += S[z] * T; }
  if (spill) { const all = rooms.reduce((a, q) => a + share(q), 0); for (const q of rooms) q.budget += (spill * share(q)) / all; }
  let left = 0; for (const q of rooms) {
    const text = q.items || (q.card === 'F' ? F.F[q.theme] : q.card === 'E' ? '' : r.pick(F[q.card])); delete q.items;
    q.free = def[q.id].spots.map((s) => ({ k: s[0], s })); q.loot = []; left += fill(q, text ? text.split(' ') : [], relicRoom === q.id ? o.relic : null, id, U);
  }
  for (let pass = 0; pass < 2 && left > U.gold; pass++) for (const q of rooms.slice().sort((a, b) => b.budget - a.budget)) if (q.card !== 'E' && left > U.gold) left = top(q, left, id, U);
  if (o.fakes) forge(rooms, id, U);
  for (const q of rooms) {
    dress(q, def[q.id]); delete q.free; q.hints = hintsOf(q, relicRoom === q.id);
    q.trap = q.card === 'M'; q.nap = q.card === 'W'; q.key = q.card === 'E' && locks.length > 0; q.budget = Math.round(q.budget * ECO.FACE / ECO.dealUnit); q.sum = Math.round(q.loot.reduce((a, l) => a + worth(l, face), 0));
  }
  return { seed: o.seed, night: o.night || 'plain', jack: rooms.find((q) => q.card === 'J')?.id ?? null, locks: [...locks], relicRoom, rooms, left: left * ECO.FACE / ECO.dealUnit, sum: rooms.reduce((a, q) => a + q.sum, 0) };
}
/** 门口提示：金光、滴答、呼噜、红光、老物件的声音。值班房只有呼噜，不再另报滴答 */
function hintsOf(q, relic) { const has = (...k) => q.loot.some((l) => k.includes(l[0])); return [(q.card === 'J' || has('gold')) && 'gold', q.card === 'W' ? 'snore' : has('box', 'safe') && 'tick', q.card === 'M' && 'red', relic && 'relic'].filter(Boolean); }

// ---------- 装一间 ----------
const worth = ([k, , , , o], U) => (o.fake ? 0 : U[k] || 0) * (FIX.has(k) ? 1 : o.n || 0);
const take = (q, kind) => { for (const c of FIT[kind]) { const i = q.free.findIndex((f) => f.k === c); if (i >= 0) return q.free.splice(i, 1)[0]; } return null; };
/** 往空点位上放一样，返回那条 loot（点位占满了返回 null）。at 记着它占的是哪个点位，退回来用 */
const at = new WeakMap(), put = (q, kind, o) => { const f = take(q, kind); if (!f) return null; const l = [kind, f.s[1], f.s[2], f.s[3], { ...f.s[4], ...o }]; at.set(l, f); q.loot.push(l); return l; };
const back = (q, l) => { q.loot.splice(q.loot.indexOf(l), 1); q.free.push(at.get(l)); };
/** 按牌装货。relic = 这间放的老物件 id | null。返回没装下的钱 */
function fill(q, items, relic, id, U) {
  if (relic) put(q, 'relic', { id: relic }); if (q.card === 'J') put(q, 'trophy'); if (q.card === 'E') return 0;
  let money = q.budget; const vary = [];
  for (const k of items) if (k === 'nap') put(q, 'nap'); else if (FIX.has(k)) { if ((U[k] <= money * SLACK || k === 'safe') && put(q, k)) money -= U[k]; } else vary.push(k);
  // 按件数的货：平分剩下的钱，到顶了的让给后面的；连最少的件数都凑不够就不摆，点位退回去
  const list = vary.map((k) => [k, put(q, k, { n: 1 })]).filter((v) => v[1]).sort((a, b) => N[a[0]][1] * U[a[0]] - N[b[0]][1] * U[b[0]]); let n = list.length;
  for (const [k, l] of list) { const c = Math.max(0, Math.min(N[k][1], Math.round(Math.max(0, money) / n-- / U[k]))); if (c < N[k][0]) back(q, l); else { l[4].n = c; money -= c * U[k]; } }
  return top(q, money, id, U);
}
/** 把多出来的钱塞进一间房：先把架子加满，再用空点位添一架。返回还剩多少 */
function top(q, money, id, U) {
  for (const l of q.loot) if (N[l[0]] && money >= U[l[0]]) { const add = Math.min(N[l[0]][1] - l[4].n, Math.floor(money / U[l[0]])); l[4].n += add; money -= add * U[l[0]]; }
  for (const k of TOP[id].split(' ')) while (money >= U[k] * (N[k]?.[0] || 1)) { const n = N[k] && Math.min(N[k][1], Math.floor(money / U[k])); if (!put(q, k, n && { n })) break; money -= U[k] * (n || 1); }
  return money;
}
/** 假画那晚：真画不够两幅就用等值的金条、钞票换（总钱数不变）；再多挂假的，一幅假的配两幅真的，至少一幅。假的不算进总值 */
function forge(rooms, id, U) {
  const open = rooms.filter((q) => q.card !== 'E'), arts = (q) => q.loot.filter((l) => l[0] === 'art').length, all = () => open.reduce((a, q) => a + arts(q), 0), wall = (q) => q.free.some((f) => FIT.art.includes(f.k)), swap = (q) => q.loot.find((l) => l[0] === 'cash' && !l[4].free) || q.loot.find((l) => l[0] === 'gold' && !l[4].free);
  let purse = 0;
  const hang = (o) => { // 挑一间挂：有空墙的先来；都满了就撤掉一架钞票（没有就撤金条），钱先记在 purse 里
    let q = open.filter(wall).sort((a, b) => arts(a) - arts(b))[0]; if (q) return put(q, 'art', o);
    q = open.filter((p) => swap(p) && p.loot.length > 2).sort((a, b) => arts(a) - arts(b))[0]; if (!q) return null;
    const l = swap(q); purse += worth(l, U); back(q, l); return put(q, 'art', o);
  };
  for (let t = 0; t < 4 && all() < 2 && hang(); t++) purse -= U.art;
  for (let n = Math.max(1, Math.floor(all() / 2)); n > 0 && hang({ fake: true }); n--);
  for (const l of open.flatMap((q) => q.loot).filter((l) => l[0] === 'gold').sort((a, b) => b[4].n - a[4].n)) while (purse < 0 && l[4].n > N.gold[0]) { l[4].n--; purse += U.gold; }
  for (const q of open) if (purse > U.cash) purse = top(q, purse, id, U);
}
/** 没轮上货的点位摆家具；空房靠墙的摆空架子。点位标了 bare 的不摆（窄屋子要留推车的路） */
function dress(q, def) { const D = DRESS[def.style || 'vault']; let w = 0; q.props = []; for (const { k, s } of q.free) if (D[k] && !s[4]?.bare && (k !== 'w' || w++ < DRESS_WALL)) q.props.push([q.card === 'E' && k === 'w' ? 'emptyshelf' : D[k], s[1], s[2], s[3]]); }

// ---------- 一晚 ----------
const COUNT = { cash: 'cash', till: 'cash', cart: 'cash', gold: 'gold', coins: 'coins', sack: 'coins' }, PACK = { box: () => BOXES, case: (U) => Math.round(U.case / LOOT.jewel.value) };
/** 一条 loot 折成一处货：n 几件、value 这一处一共值多少（一件的价 = value / n）。没写件数的按这家的 fill 算；镇店货、老物件、值班椅、假画不算钱 */
function item([type, cx, cz, yaw = 0, o = {}], room, map, notes) {
  const U = units(map), c = COUNT[type], n = c ? o.n ?? map.fill?.[type] ?? (type === 'cart' ? CART : 1) : PACK[type]?.(U) ?? 1, v = o.fake ? 0 : c ? U[c] * n : U[type] || 0;
  return { type, cx, cz, yaw, room, n, fake: !!o.fake, value: faceValue(v / n,notes) * n };
}
/** 断路先试哪一处：这家头一回断路先试正门；以后排在上次断过的后面，轮着来；plan.cutAt 指定了就把它放第一个。最后断不断得成由 chase 按真的路量 */
function cutOrder(map, plan, last) {
  if (plan.cuts === false) return []; const ids = (map.cuts || []).map((c) => c.id), k = ids.indexOf(last) + 1, list = ids.map((_, i) => ids[(k + i) % ids.length]), first = plan.cutAt || (last ? null : 'front');
  return ids.includes(first) ? [first, ...list.filter((c) => c !== first)] : list;
}
const dealt = (map) => !!map?.rooms?.some((r) => r.spots), sumOf = (items) => items.reduce((a, i) => a + i.value, 0);
/**
 * 一晚的牌，永远返回同一个形状。place 地图 id（null 或没有的图返回空牌）；plan = story.planNight 的结果；last / lastCut = save.hand 里记的上一晚；
 * relic 今晚的老物件 id | null；tier 第几档；slots 今晚车厢几格（特殊地点的货量跟着车位走）；map 直接给一张图（体检、调试用），不给就去总表里取
 * nooks = 今晚的零碎点位（game/nooks.js），不进 items、不算进 total；total = 全场底价，不含镇店货；dealt 的六家里它约等于 map.total × ECO.FACE × (1 − share.jack)
 */
export function build(place, { plan = {}, notes, opening = 0, seed = 1, night = 'plain', last = null, lastCut = null, relic = null, tier = 1, slots = 0, layout = null, map = layout ? sheet(layout, seed) : MAPS[place] } = {}) {
  if (!map) return { seed, night: 'plain', rooms: [], items: [], trophyRoom: null, locks: [], relicRoom: null, cutOrder: [], nooks: [], total: 0 };
  if (!dealt(map)) return still(place, map, { plan, seed, lastCut, slots, notes });
  if (!nightsOf(place).includes(night)) night = 'plain';
  const d = dealRooms({ id: place, map, seed, night, lastJack: last, badOk: plan.badOk ?? (tier > 1 ? 'EWM' : ''), locks: plan.locks ?? 0, fakes: !!plan.on?.includes('fakeart'), jackOff: !!plan.jackOff, jackAt: plan.jackAt || null, must: plan.must || null, relic, fixed: plan.fixed === 'first' ? FIRST : null });
  // 头几晚只到了一小批货，先摆大厅，再把剩下的分进金库。镇店货和锅照剧情来。
  const small = place === 'corner' && ECO.opening[opening - 1], left = { ...small };
  const stockUp = list => !small ? list : list.flatMap(l => {
    const k = COUNT[l[0]]; if (!k) return FIX.has(l[0]) ? [] : [l];
    const n = Math.min(left[k], item(l,null,map).n); left[k] -= n;
    return n ? [[l[0],l[1],l[2],l[3] ?? 0,{ ...l[4], n }]] : [];
  });
  const hall = stockUp(map.loot), items = hall.map(l => item(l,null,map,notes));
  for (const q of d.rooms) {
    q.loot = stockUp(q.loot); const batch = q.loot.map(l => item(l,q.id,map,notes)); items.push(...batch);
    q.sum = sumOf(batch); q.budget = small ? q.sum : faceValue(q.budget,notes); if (small) q.hints = hintsOf(q,d.relicRoom === q.id);
  }
  const hand = { seed, night, rooms: d.rooms, items, trophyRoom: d.jack, locks: d.locks, relicRoom: d.relicRoom, cutOrder: cutOrder(map, plan, lastCut), nooks: [], total: sumOf(items), ...(small && { hall }) }, first = plan.fixed === 'first';
  if (d.rooms.length === map.rooms.length && (!small || small.nooks)) hand.nooks = dealNooks(place, map, compose(map, hand), hand, makeRng(first ? 1 : seed ^ 0x3c6ef372), { calm: first });
  if (small) hand.nooks = hand.nooks.slice(0,small.nooks);
  if (layout) hand.layout = layout; return hand; // 发好再记图号，上面拼零碎时直接用手里的图，不用重摆大厅
}
const ids = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);
/** 不发牌的图：货照地图摆。件数先按车位涨（data/special.js 的 stock），再乘今晚肥瘦（plan.fat / thin 是房间 id）；plan.spot = [cx, cz] 是今晚镇店货摆哪 */
function still(place, map, { plan, seed, lastCut, slots, notes }) {
  const rooms = map.rooms || [], fat = ids(plan.fat), thin = ids(plan.thin), inside = (cx, cz) => rooms.find(({ r }) => cx > r[0] - 1 && cx < r[2] + 1 && cz > r[1] - 1 && cz < r[3] + 1)?.id ?? null;
  const items = map.loot.map((l) => {
    const m = l[0] === 'trophy' && plan.spot ? [l[0], plan.spot[0], plan.spot[1], ...l.slice(3)] : l, i = item(m, inside(m[1], m[2]), map, notes), most = MAXN[i.type]; if (!most) return i;
    const k = fat.includes(i.room) ? SPECIAL.fat : thin.includes(i.room) ? SPECIAL.thin : 1, one = i.value / i.n, n = Math.max(1, Math.min(Math.max(i.n, most), Math.round(stock(i.type, i.n, slots) * k))); return { ...i, n, value: Math.round(one * n) };
  });
  const hand = {
    seed, night: 'plain', items, trophyRoom: null, locks: [], relicRoom: null, cutOrder: cutOrder(map, plan, lastCut), nooks: [], total: sumOf(items),
    rooms: rooms.map((r) => { const own = items.filter((i) => i.room === r.id), q = { id: r.id, card: null, theme: null, loot: own.map((i) => [i.type, i.cx, i.cz, i.yaw, { n: i.n }]), props: [], hints: [], trap: false, key: false, nap: false, budget: 0, sum: sumOf(own) }; q.hints = r.hints || hintsOf(q, false); return q; }),
  };
  hand.nooks = dealNooks(place, map, compose(map, hand), hand, makeRng(seed ^ 0x3c6ef372)); return hand; // 零碎每晚都换；赌场在 tune 里没有那一行，永远是空的
}
/** 地图 + 今晚的牌 = 一张老格式的地图，Level / planLevel / 布局检查脚本都直接吃它。没用上牌的字段原样留着 */
export function compose(map, hand) {
  if (!map || !hand) return map;
  if (hand.layout) map = sheet(hand.layout, hand.seed);
  if (!dealt(map)) return { ...map, loot: map.loot.map((l, k) => { const i = hand.items[k]; return !i ? l : [l[0], i.cx, i.cz, l[3], COUNT[l[0]] ? { ...l[4], n: i.n } : l[4]]; }), nooks: hand.nooks || [] };
  return { ...map, loot: [...(hand.hall || map.loot), ...hand.rooms.flatMap((r) => r.loot)], props: [...map.props, ...map.rooms.flatMap((r, i) => [...(r.rest || []), ...hand.rooms[i].props])], nooks: hand.nooks || [] };
}

// ---------- 看牌 ----------
/** 一间房里有什么：最多三个图标，按总值排；镇店货、老物件一定占一格；假画照样算画。who 屋里有谁：值班的、激光 */
export function roomIcons(room) {
  const v = {}; for (const [k, , , , o = {}] of room.loot) if (ICON[k]) v[ICON[k]] = (v[ICON[k]] || 0) + (k === 'trophy' || k === 'relic' ? 1e9 : (UNIT[COUNT[k] || k] || 0) * (FIX.has(k) ? 1 : o.n || 1));
  return { icons: Object.keys(v).sort((a, b) => v[b] - v[a]).slice(0, ICONS_MAX), who: room.card === 'W' ? 'guard' : room.card === 'M' ? 'laser' : null, empty: room.card === 'E' };
}
/** 黑客出发前翻的那几间（今晚卡界面用，那时还没有场景）。同一张卡永远翻同样几间。hand 从 run.js 的 previewHand 来 */
export function peekRooms(place, hand, n = 2, { map = hand.layout ? sheet(hand.layout) : MAPS[place] } = {}) {
  return makeRng(hand.seed ^ 0x5bd1e995).shuffle(hand.rooms.map((q) => q.id)).slice(0, n).sort().map((id) => ({ id, name: map.rooms.find((q) => q.id === id).name, ...roomIcons(hand.rooms.find((q) => q.id === id)) }));
}
/** 翻开了几间算“听见一次”：三间；不够三间的地方全翻开就算（game/relics.js 问） */
export const heardOf = (place, opened, { map = MAPS[place] } = {}) => { const n = map?.rooms?.length || 0; return n > 0 && opened >= Math.min(3, n); };
