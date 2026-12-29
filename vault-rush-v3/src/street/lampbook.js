// 灯会的账，只算不画：每盏灯现在点得了没有、差什么；十盏亮齐了那场演出放没放过；帽兜手上有哪几顶。
// 布告栏那一页（ui/lamps.js）、挂灯和灯会那晚的演出（show/hanglamp.js show/lanterns.js）、车库换帽兜（ui/hood.js）都读这里。
import { L, plural } from '../i18n.js';
import { SCHOOLS } from '../data/kit.js';
import { LAMPS, LAMP_TEN, lampGoal, lampText } from '../data/lamps.js';
import { placeOf } from '../data/places.js';
import { SETS } from '../data/street.js';
import { KIT } from '../data/tune.js';
import { colors, fix } from '../game/kit.js';
import { lampOrder, lampRun, lampsLeft } from '../game/story.js';

/** 布告栏上摆哪几盏：十盏总在；印钞厂、吞金港那两盏，去成过才多出来 */
export const shownLamps = (d) => { const left = lampsLeft(d); return lampOrder(d).filter((id) => !LAMPS[id].extra || d.lamps[id] || left.includes(id)); };
/** 十盏里亮了几盏 */
export const litCount = (d) => LAMP_TEN.filter((id) => d.lamps[id]).length;
/** 十盏都亮了、那场灯会还没放过。中途关了网页，下次回街还算没放过 */
export const festDue = (d) => !!d.story.ended && litCount(d) === LAMP_TEN.length && !d.seen['lamp:all'];

const num = (l, dim) => { const n = lampGoal(l.id, dim); return l.pct ? Math.round(n * 100) + '%' : n; };
/** 去不成的那两处怎么才去得成 */
function door(d, place) {
  const p = placeOf(place), set = SETS[p.set], home = set ? set.items.filter((r) => d.relics.home[r]).length : 0;
  return set && home < set.items.length ? L(`先把${set.name}那三件老物件找齐，${p.name}才去得成`, `Bring home all three pieces of ${set.name}. That opens ${p.name}`) : L(`先去${p.name}做成一单，再来点这盏`, `Finish one job at ${p.name} first, then come back for this lamp`);
}
/**
 * 一盏灯现在怎么样：
 * state 'lit' 亮了 | 'go' 能出发 | 'sign' 道具没带够 | 'shut' 那地方还没去成过；at 第几单点亮的；want 今天的目标；
 * eased 降过档的写明从几降到几；why 为什么难；place 去哪；school lack 要哪一派、还差几格；say 点不了的原因；card 出发用的那张卡
 */
export function lampCard(d, id) {
  const l = LAMPS[id], dim = Math.min(2, d.story.lampDim?.[id] | 0), p = placeOf(l.place), at = d.lamps[id] | 0, card = lampRun(d, id), kit = fix(d, d.kit.sets[d.kit.cur]), have = l.school ? colors(kit)[l.school] || 0 : 0, lack = l.school ? Math.max(0, KIT.signAt - have) : 0;
  const state = at ? 'lit' : !card ? 'shut' : lack ? 'sign' : 'go', sch = l.school ? SCHOOLS[l.school].name : '', was = num(l, 0), now = num(l, dim);
  return {
    id, state, at, dim, name: l.name, place: p, want: lampText(id, dim), why: L(...l.why), school: l.school, need: KIT.signAt, have, lack, card: state === 'go' || state === 'sign' ? card : null,
    eased: at || !dim ? '' : was === now ? L('上次没成，这回条件放宽了', "Didn't work last time, so the rules are looser now") : L(`上次没成，从 ${was} 改成了 ${now}`, `Didn't work last time, so it went from ${was} to ${now}`),
    say: state === 'sign' ? L(`还差 ${lack} 格${sch}的道具`, `Pack ${plural(lack, 'more slot')} of ${sch.replace(/^The /, '')} gadgets`) : state === 'shut' ? door(d, l.place) : '',
  };
}

// ---------------------------------------------------------------- 帽兜
export const HOOD = { red: { name: L('红帽兜', 'Red Hood'), hue: '#dc3a24' }, old: { name: L('旧帽兜', 'Old Hood'), hue: '#c07a5e' }, gold: { name: L('金色帽兜', 'Golden Hood'), hue: '#f6b41c' } };
/** 手上有哪几顶：红的人人有；玩过前两版的有一顶旧的；灯会放完了有金的 */
export const hoods = (d) => ['red', ...(d.look.gift === 2 ? ['old'] : []), ...(d.seen['lamp:all'] ? ['gold'] : [])];
/** 换一顶。没有那顶、本来就戴着 → false */
export function wear(d, id) { if (!hoods(d).includes(id) || d.look.hood === id) return false; d.look.hood = id; return true; }
/** 街上那只猫的整身等级表，带上帽兜的颜色（people/looks.js 的 dressPlayer 用） */
export const outfit = (d) => (d.look?.hood && d.look.hood !== 'red' ? { ...d.gear, hood: d.look.hood } : d.gear);
