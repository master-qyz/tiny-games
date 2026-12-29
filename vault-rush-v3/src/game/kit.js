// 口袋规则：有哪些、放不放得下、亮哪块招牌、改哪些数、装哪些插件。纯函数；改口袋的都返回新的一份，不动传进来的。
// 一套口袋 kit = { name, items:[道具], crew:[占格子的伙计], seat 副驾驶 }。副驾驶白带一位：不占格，也不算颜色。
// 要改存档只有最下面那三个（saveKit useKit nameKit），改完由宿主发 state 的 kit 事件并落盘。
import { L, plural } from '../i18n.js';
import { COLS, ITEMS, CREW, SCHOOLS, TEXT } from '../data/kit.js';
import { placeOf } from '../data/places.js';
import { SHOPS } from '../data/street.js';
import { SAY } from '../data/special.js';
import { ready } from '../data/ready.js';
import { KIT, MATE, ROAD } from '../data/tune.js';
import { shopLv } from './progress.js';
import { learned } from './skills.js';

const EMPTY = () => ({ name: '', items: [], crew: [], seat: 'rabbit' }), uniq = (a) => [...new Set(a)];
export const sizeOf = (id) => ITEMS[id]?.size ?? CREW[id]?.size ?? 0;

// ---------- 有什么 ----------
/** 店开到几级、特殊地点去成过没有，都现查，存档里不记“有哪些道具” */
const got = (save, id) => { const [from, lv] = (ITEMS[id] || CREW[id]).from; return id === 'rabbit' || (ready('kit', id) && (from in save.street.shops ? shopLv(save, from) : save.special.done[from] || 0) >= lv); };
export const owned = (save) => ({ items: Object.keys(ITEMS).filter((id) => got(save, id)), crew: Object.keys(CREW).filter((id) => got(save, id)) });
/** 口袋几格 3–6：储蓄银行、珠宝交易行开了各多一格，车库二级再多一格 */
export const cells = (save) => Math.min(KIT.max, KIT.cells[['savings', 'jewel'].filter((p) => placeOf(p).chapter <= save.story.ch).length] + (shopLv(save, 'garage') >= 2 ? KIT.more : 0));
/** 占了几格。副驾驶座上那位不占 */
export const used = (kit) => kit.items.reduce((a, id) => a + sizeOf(id), 0) + kit.crew.reduce((a, id) => a + sizeOf(id), 0);

// ---------- 放、拿 ----------
const banned = (a, b) => !!(ITEMS[a]?.ban?.includes(b) || ITEMS[b]?.ban?.includes(a));
/** 再放一件行不行。drop = 会被换出来的旧东西；why：full 格子不够 | key 一次只能带一件要按的 | ban 和旧的不能同带 | null。换得下来的 ok 还是 true，why 说明为什么换 */
export function canAdd(save, kit, id) {
  const no = (why) => ({ ok: false, drop: [], why }); if (!sizeOf(id) || kit.items.includes(id) || kit.crew.includes(id) || kit.seat === id) return no(null);
  const bans = kit.items.filter((x) => banned(x, id)), keys = ITEMS[id]?.key ? kit.items.filter((x) => ITEMS[x].key) : [], drop = uniq([...bans, ...keys]), left = drop.reduce((a, x) => a - sizeOf(x), used(kit));
  return left + sizeOf(id) > cells(save) ? { ...no('full'), drop } : { ok: true, drop, why: bans.length ? 'ban' : keys.length ? 'key' : null };
}
/** 放进去，该换出来的换出来；放不下就原样一份 */
export function put(kit, id, save) { const r = canAdd(save, kit, id), k = { ...kit, items: kit.items.slice(), crew: kit.crew.slice() }; if (!r.ok) return k; k.items = k.items.filter((x) => !r.drop.includes(x)); (id in CREW ? k.crew : k.items).push(id); return k; }
export const take = (kit, id) => ({ ...kit, items: kit.items.filter((x) => x !== id), crew: kit.crew.filter((x) => x !== id) });
/** 请谁坐副驾驶。本来在格子里的那位，和原来坐着的换个位置 */
export const seat = (kit, id) => (!(id in CREW) || kit.seat === id ? { ...kit, items: kit.items.slice(), crew: kit.crew.slice() } : { ...kit, items: kit.items.slice(), crew: kit.crew.map((x) => (x === id ? kit.seat : x)), seat: id });
/**
 * 归一化，进老街、出发前都叫一次：不认识的、没有的、今晚带不了的（forbid）、重复的、互斥和多出来的要按的丢掉；格子还不够就从最后一件往外丢（伙计排在道具后面）。
 * force = 不问拥有没有（机器人、战书）；cells = 指定几格。返回的那份多带一个 skills（会哪几招），modList 要用
 */
export function fix(save, kit, { forbid = [], force = false, cells: n = cells(save) } = {}) {
  const k = kit || {}, has = owned(save), ok = (id, table, list) => id in table && !forbid.includes(id) && (force || list.includes(id)), out = { name: k.name || '', items: [], crew: [], seat: ok(k.seat, CREW, has.crew) ? k.seat : 'rabbit', skills: learned(save) };
  for (const id of uniq(k.items || [])) if (ok(id, ITEMS, has.items) && !out.items.some((x) => banned(x, id) || (ITEMS[id].key && ITEMS[x].key))) out.items.push(id);
  out.crew = uniq(k.crew || []).filter((id) => id !== out.seat && ok(id, CREW, has.crew));
  while (used(out) > n && (out.crew.length || out.items.length)) (out.crew.length ? out.crew : out.items).pop(); return out;
}

// ---------- 看得出什么 ----------
/** 每种颜色占了几格 { fly:3, crew:1 }。连环劫抽到的也算颜色 */
export function colors(kit) { const c = {}; for (const id of kit.items) { const k = ITEMS[id]?.col; if (k) c[k] = (c[k] || 0) + ITEMS[id].size; } if (kit.crew.length) c.crew = (c.crew || 0) + kit.crew.length; return c; }
/** 亮着的招牌颜色，按 COLS 的次序：同色满三格就亮 */
export const signs = (kit) => { const c = colors(kit); return COLS.filter((k) => (c[k] || 0) >= KIT.signAt); };
/** 道具键上那件，没有就是免费的闪光弹。连环劫抽到第二件要按的：键给新的，旧的只算颜色 */
export const toolOf = (kit) => kit.items.findLast((id) => ITEMS[id]?.key) || 'flash';
/** 今晚来的伙计：[{ id, seat 坐副驾驶的, lv 1–3 跟着那家店 }]。副驾驶排第一 */
export const crewList = (kit, save) => [kit.seat || 'rabbit', ...kit.crew].map((id, i) => ({ id, seat: !i, lv: Math.min(3, Math.max(1, shopLv(save, CREW[id].shop))) }));
/** 用哪种车壳：'van' | 'roadster'。造车的地方只看它 */
export const shellOf = (kit) => (kit.items.includes('roadster') ? 'roadster' : 'van');
/** 没起名的叫什么：亮了招牌叫“灌篮手一队”（两块都亮的取格数多的），没亮叫“杂牌军” */
export function autoName(kit) { const c = colors(kit), top = signs(kit).sort((a, b) => c[b] - c[a])[0]; return top ? L(`${SCHOOLS[top].name}一队`, SCHOOLS[top].name) : L('杂牌军', 'Ragtag Crew'); }
/** 第 i 套叫什么（不给 i = 现在用的那套）：写在车身、头版和口袋面板上 */
export const kitName = (save, i = save.kit.cur) => save.kit.sets[i]?.name || autoName(save.kit.sets[i] || EMPTY());

const anyOf = (kit, ids) => ids.split(' ').some((id) => kit.items.includes(id) || kit.crew.includes(id) || kit.seat === id);
const GUARD = 'uniform cape whistle dyna tramp';
/** ids 里一样都还没有时，去哪家店最快弄到：{ id 哪样, shop, lv 店要到几级, on 正在盖 } | null。只算这一章就能动工、东西也放出来了的店；特殊地点带回来的、要老物件才升得上去的不算 */
export function source(save, ids) {
  const own = owned(save), list = ids.split(' ').map((id) => { const [shop, lv] = (ITEMS[id] || CREW[id]).from, s = SHOPS[shop], now = s ? shopLv(save, shop) : 0; return s && lv <= 2 && lv > now && ready('kit', id) && ready('shop', shop) && [s.open, s.two][lv - 1] <= save.story.ch ? { id, shop, lv, on: save.street.build.some((b) => b.id === shop && b.to >= lv), cost: s.price.slice(now, lv).reduce((a, b) => a + b, 0) } : null; }).filter(Boolean);
  return ids.split(' ').some((id) => own.items.includes(id) || own.crew.includes(id)) ? null : list.sort((a, b) => b.on - a.on || a.cost - b.cost)[0] || null;
}
/** 缺什么，最多两句 [[中,英]…]，只说缺，不替玩家选。card = 选中的那张（接了委托要带 take:true），没选就不给 */
export function advice(save, kit, card = null) {
  const out = [], say = (zh, en) => out.push([zh, en]), has = (ids) => anyOf(kit, ids), job = card?.take ? card.bounty : null, list = card?.kind === 'bank' || !card?.kind ? card?.manifest : null, at = card ? placeOf(card.place) : null, see = at?.features || [];
  if (at?.id === 'reserve' && list && list !== 'big' && has('roadster')) say(`小跑车只剩约 ${Math.round(KIT.roadster.slots * 100)}% 车位，大件装不下。搬金子建议换回货车`, `The Roadster has about ${Math.round(KIT.roadster.slots * 100)}% cargo space and can't take big items. Try the van for gold.`);
  for (const id of kit.items) if (at?.idle?.includes(id)) say(`${TEXT[id].name}：${SAY.useless[0]}`, `${TEXT[id].name}: ${SAY.useless[1].toLowerCase()}`);
  if ((see.includes('camera') || see.includes('patrol')) && !has(GUARD)) { // 手里有才说没带；一样都没有就说去哪家店弄；哪儿都还弄不到就不提
    const own = owned(save), q = source(save, GUARD), s = q && SHOPS[q.shop].name, t = q && TEXT[q.id].name;
    if (GUARD.split(' ').some((id) => own.items.includes(id))) say('这家有人巡逻，你没带对付的东西', 'Guards walk this one. You packed nothing for them.');
    else if (q?.on) say(`这家有人巡逻。${s}快盖好了，会送你${t}`, `Guards walk this one. ${s} is almost done, and it comes with the ${t}.`); else if (q?.lv > 1) say(`这家有人巡逻。${s}升到 ${q.lv} 级，送你${t}对付他们`, `Guards walk this one. Get ${s} to level ${q.lv} for the ${t}.`);
    else if (q) say(`这家有人巡逻。修好${s}，送你${t}对付他们`, `Guards walk this one. Fix up ${s} for the ${t}.`);
  }
  if (has('whistle') && !has('rabbit bear raccoon')) say('带了哨子，没带能下车的伙计', 'You packed a whistle, and nobody to hear it.');
  if (list === 'box' && !has('hammer steth raccoon')) say('今晚全是箱子，只能一个个撬', 'It\'s box night, and all you\'ve got is lockpicks.');
  if (list === 'big' && has('roadster')) say('大件多，小跑车一样也放不下', 'Big stuff tonight, and the Roadster fits none of it.');
  else if (list === 'big' && !has('jack trailer twin')) say('大件多，你没带搬大件的家伙', 'Big stuff tonight, and nothing to move it with.');
  if (job === 'twotrips' && !has('tray trailer jack')) say('只跑两趟，一趟得多抱点', 'Two trips only. Better carry a lot.');
  if (job === 'silent' && has('hammer dyna')) say('说好不出大响，你带着这个？', 'A quiet job, with that?');
  if (job === 'encore' && !has('ticker cape hoodie whistle')) say('铃响还要再装一趟，保安不会等你', 'One more trip after the bell. The guards won\'t wait.');
  const n = cells(save) - used(kit), own = owned(save); if (n > 0 && [...own.items, ...own.crew].some((id) => { const r = canAdd(save, kit, id); return r.ok && !r.drop.length; })) say(`道具格还空着 ${n} 格`, `${plural(n, 'gadget slot')} still empty`); // 没有东西可放的时候不提
  return out.slice(0, 2);
}

// ---------- 改什么数、装什么插件 ----------
/** 口袋改属性表：只改 tune/body.js 的 BODY 里有的名字。少而精的氮气、喝彩的擦车、车神都只在这里算一次，撤离插件不许再乘 */
export function applyKit(st, kit, save) {
  if (!kit) return st; const has = (id) => kit.items.includes(id), lit = signs(kit), wheels = crewList(kit, save).find((c) => c.id === 'driver');
  if (has('trailer')) { st.vanSlots *= KIT.trailer.slots; st.hitMult *= KIT.trailer.hurt; }
  if (has('roadster')) { st.vanSlots = Math.round(st.vanSlots * KIT.roadster.slots); st.topSpeed *= KIT.roadster.top; st.hitMult *= KIT.roadster.hurt; st.noBig = true; }
  if (has('mitts')) { st.throwRange = Math.max(st.throwRange, KIT.mitts.range); st.grabRate *= KIT.mitts.slow; st.stackRate *= KIT.mitts.slow; st.holdRate *= KIT.mitts.slow; }
  if (has('tray')) { st.stackMax = Math.round(st.stackMax * KIT.tray.stack); st.sway *= KIT.tray.sway; }
  if (has('steth')) st.lockPins = Math.max(1, st.lockPins - KIT.steth.pins);
  if (has('jack')) { st.jackSpeed *= KIT.jack.speed; st.bigOK = true; }
  if (has('paws')) st.canRun = false;
  if (wheels) { st.hitMult *= MATE.driver.hurt[wheels.lv - 1]; st.nearBonus *= MATE.driver.near[wheels.lv - 1]; }
  if (lit.includes('fine')) st.nitroCap += ROAD.few.cans; if (lit.includes('risk')) st.nearBonus *= ROAD.ole.near; return st;
}
/** 要装哪些插件：{ heist:['kit/mitts','sign/net','skill/slide'], escape:['road/net','road/trailer','road/driver'] }。kit 是 fix 归一化过的（会哪几招在 kit.skills 里） */
export function modList(kit) {
  const lit = signs(kit).map((c) => SCHOOLS[c].sign), road = [...lit]; if (kit.items.includes('trailer')) road.push('trailer'); if (anyOf(kit, 'driver')) road.push('driver');
  return { heist: [...kit.items.filter((id) => ITEMS[id]?.plug).map((id) => 'kit/' + id), ...lit.map((s) => 'sign/' + s), ...(kit.skills || []).map((s) => 'skill/' + s)], escape: road.map((s) => 'road/' + s) };
}

// ---------- 存回去 ----------
const wide = (ch) => (ch.codePointAt(0) >= 0x1100 ? 2 : 1), split = globalThis.Intl?.Segmenter ? (s) => [...new Intl.Segmenter().segment(s)].map((x) => x.segment) : (s) => [...s];
/** 起的名：去掉控制字符、换行、看不见的字，掐头去尾，按显示宽度截断（一个汉字算两格，中文最多 8 个字、英文 16 个字母） */
export function cleanName(s) { let w = 0, out = ''; for (const g of split(String(s ?? '').replace(/[\p{Cc}\p{Cs}\u200b\u200e\u200f\u2028-\u202e\u2060-\u206f\ufeff]+/gu, ' ').replace(/\s+/g, ' ').trim())) { w += wide(g); if (w > KIT.nameMax[1]) break; out += g; } return out.trim(); }
/** 存第 i 套（不给 i = 现在用的） */
export function saveKit(save, kit, i = save.kit.cur) { const { name = '', items, crew, seat: s } = kit; save.kit.sets[i] = { name, items: items.slice(), crew: crew.slice(), seat: s || 'rabbit' }; return save.kit.sets[i]; }
/** 换到第 i 套；没配过的从空口袋开始。返回那一套 */
export function useKit(save, i) { if (!(i >= 0 && i < KIT.sets)) return save.kit.sets[save.kit.cur]; save.kit.cur = i; return (save.kit.sets[i] ||= EMPTY()); }
export const nameKit = (save, name, i = save.kit.cur) => { (save.kit.sets[i] ||= EMPTY()).name = cleanName(name); return kitName(save, i); };
/** 道具、伙计、闪光弹叫什么 */
export const nameOf = (id) => TEXT[id]?.name || id;
