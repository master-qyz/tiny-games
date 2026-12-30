// 三套行装共用一位副驾、两件大家伙和两件小零件的上限。借来的临时带上，不挤掉存档里的东西。
import { L } from '../i18n.js';
import { COLS, ITEMS, CREW, SCHOOLS, TEXT } from '../data/kit.js';
import { placeOf } from '../data/places.js';
import { SHOPS } from '../data/street.js';
import { SAY } from '../data/special.js';
import { ready } from '../data/ready.js';
import { KIT, MATE, ROAD } from '../data/tune.js';
import { again, shopLv } from './progress.js';
import { learned } from './skills.js';

const EMPTY = () => ({ name: '', items: [], crew: [], seat: 'rabbit' }), uniq = (a) => [...new Set(a)];
export const sizeOf = (id) => ITEMS[id]?.size ?? CREW[id]?.size ?? 0;

// ---------- 有什么 ----------
/** 店开到几级、特殊地点去成过没有，都现查，存档里不记“有哪些道具” */
const got = (save, id) => { const [from, lv] = (ITEMS[id] || CREW[id]).from; return id === 'rabbit' || (ready('kit', id) && (from in save.street.shops ? shopLv(save, from) : save.special.done[from] || 0) >= lv); };
export const owned = (save) => ({ items: Object.keys(ITEMS).filter((id) => got(save, id)), crew: Object.keys(CREW).filter((id) => got(save, id)) });
export const bigOf = (shop) => Object.keys(ITEMS).find((k) => ITEMS[k].from[0] === shop && ITEMS[k].size === 2);
export function borrow(d,id) {
  const item = bigOf(id); if (!item || !again(d,id)) return false;
  d.street.loan = item; d.night.cards = null; return true;
}
export const limit = (size) => size === 2 ? KIT.big : KIT.small;
export const cells = () => KIT.big + KIT.small;
export const used = (kit) => kit.items.length;
const banned = (a, b) => !!(ITEMS[a]?.ban?.includes(b) || ITEMS[b]?.ban?.includes(a));
const active = (id) => ITEMS[id]?.key;
const fits = (items, id) => items.filter((x) => sizeOf(x) === sizeOf(id)).length < limit(sizeOf(id)) && (!active(id) || items.filter(active).length < KIT.buttons);
export function canAdd(save, kit, id) {
  const no = (why) => ({ ok:false, drop:[], why }); if (!sizeOf(id) || kit.items.includes(id) || kit.seat === id) return no(null);
  if (CREW[id]) return { ok:true, drop:[kit.seat], why:'seat' };
  const drop = kit.items.filter((x) => banned(x,id)); if (drop.includes(save.street.loan)) return no('ban');
  if (!fits(kit.items.filter((x) => !drop.includes(x)),id)) return no('full');
  return { ok:true, drop, why: drop.length ? 'ban' : null };
}
export const seat = (kit,id) => ({ ...kit, items:kit.items.slice(), crew:[], seat:CREW[id] ? id : kit.seat });
export function put(kit,id,save) { const r = canAdd(save,kit,id); if (!r.ok) return seat(kit,kit.seat); if (CREW[id]) return seat(kit,id); return { ...kit, items:[...kit.items.filter((x) => !r.drop.includes(x)),id], crew:[] }; }
export const take = (kit,id) => ({ ...kit, items:kit.items.filter((x) => x !== id), crew:[], seat:kit.seat === id ? 'rabbit' : kit.seat });
/** 临时借来的优先腾位置，原有的仍排在前面，第一件的按键不会突然换掉。 */
export function fix(save, kit, { forbid = [], force = false } = {}) {
  const k = kit || {}, has = owned(save), ok = (id, list) => !forbid.includes(id) && (force || list.includes(id)), loan = !force && save.street.loan, items = loan && !forbid.includes(loan) ? [loan] : [];
  for (const id of uniq(k.items || [])) if (ITEMS[id] && ok(id,has.items) && !items.includes(id) && fits(items,id) && !items.some((x) => banned(x,id))) items.push(id);
  if (loan && items[0] === loan) items.push(items.shift());
  return { name:k.name || '', items, crew:[], seat:CREW[k.seat] && ok(k.seat,has.crew) ? k.seat : 'rabbit', skills:learned(save) };
}
/** 只有大家伙带来公路本事。旧字段 signs 留给战报和成就，银行不再挂招牌插件。 */
export const schools = (kit) => uniq(kit.items.filter((id) => ITEMS[id]?.size === 2).map((id) => ITEMS[id].col));
export const colors = (kit) => Object.fromEntries(schools(kit).map((id) => [id,1]));
export const signs = () => [];
export const toolOf = (kit,i = 0) => kit.items.filter(active)[i] || (i ? null : 'flash');
export function crewList(kit, save) { const id = kit.seat || 'rabbit'; return [{ id, seat:true, lv:Math.min(3, Math.max(1, shopLv(save,CREW[id].shop))) }]; }
/** 用哪种车壳：'van' | 'roadster'。造车的地方只看它 */
export const shellOf = (kit) => (kit.items.includes('roadster') ? 'roadster' : 'van');
export function autoName(kit) { const c = schools(kit)[0]; return c ? SCHOOLS[c].name : L('杂牌军','Ragtag Crew'); }
/** 第 i 套叫什么（不给 i = 现在用的那套）：写在车身、头版和口袋面板上 */
export const kitName = (save, i = save.kit.cur) => save.kit.sets[i]?.name || autoName(save.kit.sets[i] || EMPTY());

const anyOf = (kit, ids) => ids.split(' ').some((id) => kit.items.includes(id) || kit.crew.includes(id) || kit.seat === id);
const GUARD = 'uniform cape whistle tramp';
/** ids 里一样都还没有时，去哪家店最快弄到：{ id 哪样, shop, lv 店要到几级, on 正在盖 } | null。只算这一章就能动工、东西也放出来了的店；特殊地点带回来的、要老物件才升得上去的不算 */
export function source(save, ids) {
  const own = owned(save), list = ids.split(' ').map((id) => { const [shop, lv] = (ITEMS[id] || CREW[id])?.from || [], s = SHOPS[shop], now = s ? shopLv(save, shop) : 0; return s && (now || save.relics.home[s.relic]) && lv <= 2 && lv > now && ready('kit', id) && ready('shop', shop) && [s.open, s.two][lv - 1] <= save.story.ch ? { id, shop, lv, on: save.street.build.some((b) => b.id === shop && b.to >= lv), cost: s.price.slice(now, lv).reduce((a, b) => a + b, 0) } : null; }).filter(Boolean);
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
  if (job === 'silent' && has('hammer')) say('说好不出大响，你带着这个？', 'A quiet job, with that?');
  if (job === 'encore' && !has('ticker cape hoodie whistle')) say('铃响还要再装一趟，保安不会等你', 'One more trip after the bell. The guards won\'t wait.');
  return out.slice(0, 2);
}

// ---------- 改什么数、装什么插件 ----------
/** 口袋改属性表：只改 tune/body.js 的 BODY 里有的名字。少而精的氮气、喝彩的擦车、车神都只在这里算一次，撤离插件不许再乘 */
export function applyKit(st, kit, save) {
  if (!kit) return st; const has = (id) => kit.items.includes(id), lit = schools(kit), wheels = crewList(kit, save).find((c) => c.id === 'driver');
  if (has('trailer')) { st.vanSlots *= KIT.trailer.slots; st.hitMult *= KIT.trailer.hurt; }
  if (has('roadster')) { st.vanSlots = Math.round(st.vanSlots * KIT.roadster.slots); st.topSpeed *= KIT.roadster.top; st.hitMult *= KIT.roadster.hurt; st.noBig = true; }
  if (has('steth')) st.lockPins = Math.max(1, st.lockPins - KIT.steth.pins);
  if (has('jack')) { st.jackSpeed *= KIT.jack.speed; st.bigOK = true; }
  if (has('paws')) st.canRun = false;
  if (wheels) { st.hitMult *= MATE.driver.hurt[wheels.lv - 1]; st.nearBonus *= MATE.driver.near[wheels.lv - 1]; }
  if (lit.includes('fine')) st.nitroCap += ROAD.few.cans; if (lit.includes('risk')) st.nearBonus *= ROAD.ole.near; return st;
}
/** 要装哪些插件：{ heist:['kit/wok','skill/slide'], escape:['road/net','road/trailer','road/driver'] }。kit 是 fix 归一化过的（会哪几招在 kit.skills 里） */
export function modList(kit) {
  const lit = schools(kit).map((c) => SCHOOLS[c].sign), road = [...lit]; if (kit.items.includes('trailer')) road.push('trailer'); if (anyOf(kit, 'driver')) road.push('driver');
  return { heist: [...kit.items.filter((id) => ITEMS[id]?.plug).map((id) => 'kit/' + id), ...(kit.skills || []).map((s) => 'skill/' + s)], escape: road.map((s) => 'road/' + s) };
}

// ---------- 存回去 ----------
const wide = (ch) => (ch.codePointAt(0) >= 0x1100 ? 2 : 1), split = globalThis.Intl?.Segmenter ? (s) => [...new Intl.Segmenter().segment(s)].map((x) => x.segment) : (s) => [...s];
/** 起的名：去掉控制字符、换行、看不见的字，掐头去尾，按显示宽度截断（一个汉字算两格，中文最多 8 个字、英文 16 个字母） */
export function cleanName(s) { let w = 0, out = ''; for (const g of split(String(s ?? '').replace(/[\p{Cc}\p{Cs}\u200b\u200e\u200f\u2028-\u202e\u2060-\u206f\ufeff]+/gu, ' ').replace(/\s+/g, ' ').trim())) { w += wide(g); if (w > KIT.nameMax[1]) break; out += g; } return out.trim(); }
/** 存第 i 套（不给 i = 现在用的） */
export function saveKit(save, kit, i = save.kit.cur) { const { name = '', items, crew, seat: s } = kit; save.kit.sets[i] = { name, items: items.filter((x) => x !== save.street.loan), crew: [], seat: s || 'rabbit' }; return save.kit.sets[i]; }
/** 换到第 i 套；没配过的从空口袋开始。返回那一套 */
export function useKit(save, i) { if (!(i >= 0 && i < KIT.sets)) return save.kit.sets[save.kit.cur]; save.kit.cur = i; return (save.kit.sets[i] ||= EMPTY()); }
export const nameKit = (save, name, i = save.kit.cur) => { (save.kit.sets[i] ||= EMPTY()).name = cleanName(name); return kitName(save, i); };
/** 道具、伙计、闪光弹叫什么 */
export const nameOf = (id) => TEXT[id]?.name || id;
