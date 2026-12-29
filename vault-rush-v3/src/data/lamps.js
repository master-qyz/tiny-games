// 灯会的灯：八派各一盏，在它最怕的那家银行点亮；赌场、豪宅各一盏；mint port 两盏等那两处开了才多出来（extra，不算进“10 盏全亮”）。
// 目标没做到，这一盏下次降一档，最多降两档（goal 的三个数）。做到了还要带着货逃回街上才算亮，那一步由 settle 管。
//
// 判定读 run.tally（heist/finale/tally.js 听事件数出来，开走那一刻定）。字段，没有就当 0 / 没做到：
//   hoops 投进车厢几袋   stack 没塌过、整塔装上车的最高几根   dodges 扑空几次（被红布引得摔一跤的也算）   leave 第几秒开走
//   pre3 响铃以前几声巨响   big3 一整晚几声巨响   seen 被看见几次   jack 镇店货上了车   swap 用沙袋换下来的
//   pcs 车上几件   rich 总价 ÷ par   bigs 装上车几件大件   side 其中从侧窗出去的几件   crewPcs 伙计搬上车几件
//   fed 喂过几只不同的老虎   tokens 车上几枚金虎币   nest5 套娃最里面那只上了车   asleep 主人没醒   butler 管家看见几次   stops 自己按停、没卡过的有几卷   crates 吊车吊的箱子有几只装上了车
import { L } from '../i18n.js';

/**
 * key 数哪一项；goal 三档目标；most = 不能超过（不写就是至少要到）；yes 还要做到哪几样；max 还有哪几样不能超过；solo 前两档从侧窗出去的不算
 * first / last 第一档、最后一档换一句说法；why 这家为什么最怕它；bounty cutAt night 那晚固定的委托、断哪里、哪种夜晚
 * school 要亮着哪一派的招牌才能出发（null 不限）；want 目标写给玩家看的字，{n} 换成今天的数
 */
export const LAMPS = {
  fly:     { id: 'fly',     name: L('灌篮灯', 'Slam Lamp'),      school: 'fly',   place: 'museum',  tier: 3, manifest: 'plain',  key: 'hoops',   goal: [10, 8, 6],
    want: ['投进车厢 {n} 袋', 'Toss {n} sacks into the van'], why: ['这里又深又弯', 'It is deep, and full of corners'] },
  high:    { id: 'high',    name: L('金塔灯', 'Tower Lamp'),     school: 'high',  place: 'savings', tier: 3, manifest: 'gold',   key: 'stack',   goal: [18, 15, 12],
    want: ['一塔 {n} 根，不塌，装上车', 'Load one tower of {n} bars. No spills'], why: ['门窄，还有狗', 'Narrow doors. And a dog'] },
  loud:    { id: 'loud',    name: L('礼花灯', 'Boom Lamp'),      school: 'loud',  place: 'jewel',   tier: 3, manifest: 'art',    key: 'pre3',    goal: [5, 4, 3], yes: ['jack'],
    want: ['响铃前弄出 {n} 声巨响，再带走镇店货', 'Make {n} big bangs before the bell, then take the Showpiece'], why: ['画展夜没有箱子可砸', 'No boxes to smash on Gallery Night'] },
  risk:    { id: 'risk',    name: L('红布灯', 'Olé Lamp'),       school: 'risk',  place: 'central', tier: 2, manifest: 'plain',  key: 'dodges',  goal: [3, 2, 1], max: { leave: 40 }, bounty: 'forty',
    want: ['让保安扑空 {n} 次，四十秒内开走', 'Make the guards miss {n}×, then drive off within forty seconds'], why: ['这一晚不许久留', 'No time to hang around'] },
  hush:    { id: 'hush',    name: L('悄悄灯', 'Hush Lamp'),      school: 'hush',  place: 'corner',  tier: 3, manifest: 'plain',  key: 'seen',    goal: [0, 1, 2], most: true, yes: ['jack', 'swap'], max: { big3: 0 },
    want: ['沙袋换走镇店货，不出巨响，最多被看见 {n} 次', 'Swap the Showpiece for a sandbag. No bangs. Seen {n}× at most'], first: ['沙袋换走镇店货，不出巨响，也别被看见', 'Swap the Showpiece for a sandbag. No bangs. Never seen'], why: ['这里又小又直，没处躲', 'Small and straight. Nowhere to hide'] },
  fine:    { id: 'fine',    name: L('鉴宝灯', 'Keen-Eye Lamp'),  school: 'fine',  place: 'central', tier: 3, manifest: 'big',    key: 'rich',    goal: [.3, .24, .18], max: { pcs: 12 }, // 要亮精派的招牌就得开小跑车，大件装不下：场上最值钱的十二件加起来也只有三成半
    want: ['最多十二件，值平常一单的 {n}', 'Twelve pieces at most, worth {n} of a usual job'], why: ['满地都是笨重的大件', 'Nothing here but big heavy things'], pct: true },
  heavy:   { id: 'heavy',   name: L('大块头灯', 'Big Load Lamp'), school: 'heavy', place: 'reserve', tier: 3, manifest: 'plain',  key: 'bigs',    goal: [3, 2, 2], solo: true, cutAt: 'front',
    want: ['装上 {n} 件大件逃回来，走侧窗的不算', 'Load {n} big items and get away. The side window does not count'], last: ['装上 {n} 件大件逃回来，走侧窗也行', 'Load {n} big items and get away. The side window is fine'], why: ['正门一定落闸', 'The front gate always drops'] },
  crew:    { id: 'crew',    name: L('一条心灯', 'Together Lamp'), school: 'crew',  place: 'corner',  tier: 2, manifest: 'payday', key: 'crewPcs', goal: [20, 16, 12],
    want: ['伙计们搬上车 {n} 件', 'Have the crew load {n} pieces'], why: ['地方小，伙计挤成一团', 'Tiny place. The crew keep bumping into each other'] },
  casino:  { id: 'casino',  name: L('老虎灯', 'Tiger Lamp'),     school: null,    place: 'casino',  tier: 1, manifest: 'plain',  key: 'fed',     goal: [8, 6, 4], yes: ['tokens'], night: 'nor',
    want: ['喂过 {n} 只老虎，带着金虎币走', 'Feed {n} tigers and leave with Tiger Coins'], why: ['八只都饿着', 'All eight are hungry'] },
  mansion: { id: 'mansion', name: L('起床灯', 'Good-Morning Lamp'), school: null, place: 'mansion', tier: 1, manifest: 'plain',  key: 'butler',  goal: [0, 1, 2], most: true, yes: ['nest5', 'asleep'],
    want: ['拿走最里面那只套娃，别吵醒他，最多被管家看见 {n} 次', "Take the last nesting safe. Don't wake him. Seen by the butler {n}× at most"], first: ['拿走最里面那只套娃，别吵醒他，也别让管家看见', "Take the last nesting safe. Don't wake him. Don't let the butler see you"], why: ['管家在巡夜', 'The butler is doing his rounds'] },
  mint:    { id: 'mint',    name: L('停机灯', 'Stop-the-Press Lamp'), school: null, place: 'mint',  tier: 1, manifest: 'plain',  key: 'stops',   goal: [3, 2, 1], extra: true,
    want: ['{n} 卷纸都在卡住以前按停', 'Rolls stopped before they jam: {n}'], why: ['越印越快', 'It only gets faster'] },
  port:    { id: 'port',    name: L('吊车灯', 'Crane Lamp'),     school: null,    place: 'port',    tier: 1, manifest: 'plain',  key: 'crates',  goal: [2, 1, 1], extra: true,
    want: ['用吊车装上 {n} 只箱子', 'Containers loaded by crane: {n}'], why: ['电只够吊三次', 'Power for three lifts'] },
};
export const LAMP_IDS = Object.keys(LAMPS);
/** 算进“10 盏全亮”的那十盏 */
export const LAMP_TEN = LAMP_IDS.filter((id) => !LAMPS[id].extra);

const step = (dim) => Math.min(Math.max(dim | 0, 0), 2);
/** 这一盏今天要几：dim = 降过几档 */
export const lampGoal = (id, dim = 0) => LAMPS[id]?.goal[step(dim)] ?? 0;
/** 目标写成一句话，数字已经填进去 */
export function lampText(id, dim = 0) { const l = LAMPS[id]; if (!l) return ''; const n = lampGoal(id, dim), k = step(dim); return L(...((k === 0 && l.first) || (k === 2 && l.last) || l.want)).replace('{n}', l.pct ? Math.round(n * 100) + '%' : n); }
/** 这盏灯今晚做到没有。tally = run.tally；dim = 目标已经降过几档（story.lampDim[id]，0–2） */
export function lampOk(id, tally, dim = 0) {
  const l = LAMPS[id]; if (!l || tally?.[l.key] == null) return false; const v = (k) => Number(tally[k]) || 0, n = lampGoal(id, dim), got = v(l.key) - (l.solo && step(dim) < 2 ? v('side') : 0);
  return (l.most ? got <= n : got >= n) && (l.yes || []).every((k) => v(k) > 0) && Object.entries(l.max || {}).every(([k, m]) => tally[k] != null && v(k) <= m);
}
