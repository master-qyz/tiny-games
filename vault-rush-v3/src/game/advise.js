// 买什么最值：看上一单真的卡在哪（street.snap），再看价钱。纯函数，不改存档。页面上的“推荐”角标和那句大白话都从这里来。
// 每样东西先有一个底分（谁都用得上的高一点），上一单撞上了哪条规矩就按那条的分和说法来；再除以价钱的影响，买得起的排前面。
import { L } from '../i18n.js';
import { GEAR_IDS } from '../data/gear.js';
import { TALENT_IDS } from '../data/talents.js';
import { PLAZA_BUY, SHOP_IDS } from '../data/street.js';
import { ADVISE as A } from '../data/tune.js';
import { canBuy, next } from './eco.js';

/** 没有特别的理由时说什么 */
const PLAIN = {
  backpack: L('一趟多拿一点，就少跑一趟', 'More per trip means fewer trips'), gloves: L('拿得快，安静时间就够多拿几样', 'Grab faster and the quiet minutes go further'), exo: L('叠得高、抱着也跑得动', 'Taller stacks, lighter steps'), shoes: L('来回都在跑，跑得快最划算', "You run all night. Faster feet pay off"),
  jammer: L('多几秒安静，多拿几样', 'A few more quiet seconds, a few more bags'), flash: L('被堵住的时候有后手', 'A way out when guards corner you'), vest: L('多一次脱身的机会', 'One more chance to slip away'),
  cargo: L('车大了才装得下更多', 'More room, more loot'), engine: L('装满货也甩得掉警车', 'Outrun the cops with a full van'), armor: L('撞几下也不掉货', 'Take a few hits and keep the loot'), tires: L('急弯不打滑', 'Holds the road in tight turns'), nitro: L('关键时候一脚甩开', 'One kick when it counts'),
  power: L('背包更大，扛重货不拖脚', 'Bigger bag, lighter load'), combo: L('连着扫会越来越快', 'Chained scoops speed up'), arm: L('钱袋可以扔更远', 'Throw sacks from farther away'), apprais: L('每一单都多赚', 'More money on every job'), calm: L('弄出响声也不急', 'Noise matters less'), stall: L('保安更慢、来得更晚', 'Slower guards, later backup'),
  luck: L('保管箱更好开', 'Deposit boxes open easier'), escape: L('跑得更久', 'Run longer'), drift: L('过弯更稳', 'Steadier corners'), near: L('贴着车过去就有钱', 'Close shaves pay cash'), outlaw: L('敢多待，就多赚', 'Stay longer, earn more'), insure: L('失手也不心疼', 'A bust hurts less'),
};
/** 上一单真的发生了什么 → { id: [几分, 一句话] } */
function facts(s, bought = {}) {
  const out = {}, hit = (id, w, why) => { if (!out[id] || out[id][0] < w) out[id] = [w, why]; }; if (!s || s.quit) return out; const n = s.left | 0, f = s.full || {}, dent = s.dent ?? 1;
  if (f.bag) { const why = L('你每趟都把背包装满了', 'You filled your bag on every trip'); hit('backpack', A.bag, why); hit('power', A.bag * .8, why); }
  if (f.van || s.vanFull) { const why = n ? L(`车塞满了，还有 ${n} 样没装上`, `The van was full with ${n} thing${n === 1 ? '' : 's'} left behind`) : L('上次车厢塞满了', 'The van was full last time'); hit('cargo', A.van, why); }
  else if (n > A.leftMin) { const why = L(`还有 ${n} 样没来得及搬`, `${n} things you never got to`); hit('gloves', A.slow, why); hit('shoes', A.slow * .8, why); hit('jammer', A.slow * .9, why); hit('combo', A.slow * .8, why); }
  if (f.stack) hit('exo', A.stack, L(`金条叠到 ${s.carryMax} 根就抱不下了`, `Your arms maxed out at ${s.carryMax} bars`)); else if (s.fell > 5) hit('exo', A.stack * .6, L('金条塌了好几回', 'Your gold tower kept falling'));
  if (s.grabs > 1 || s.busted) { const why = s.busted ? L('上次被保安按住了', 'Security got you last time') : L(`上次被保安抓住 ${s.grabs} 次`, `Guards grabbed you ${s.grabs} times`); hit('vest', A.grab + (s.busted ? 1 : 0), why); hit('flash', A.grab * .9, why); hit('stall', A.grab * .9, why); hit('escape', A.grab, why); }
  if (s.roadBust) { const why = L('上次车被撞报废了', 'Your van got wrecked last time'); hit('armor', bought['gear:armor'] >= 0 ? A.road : A.wreck, why); hit('engine', A.road, why); hit('tires', A.road * .8, why); hit('drift', A.road, why); hit('insure', A.road, why); }
  else if (dent < A.dentLow) { const why = L(`车况只剩 ${Math.round(dent * 100)}%`, `The van limped home at ${Math.round(dent * 100)}%`); hit('armor', dent < A.dentBad && !(bought['gear:armor'] >= 0) ? A.wreck : A.road, why); hit('tires', A.road * .7, why); hit('drift', A.road * .8, why); }
  if (s.lost > 0) hit('armor', A.road * .8, L('路上撞掉了一些货', 'You lost loot on the road')); if (s.stars > 2) hit('outlaw', A.star, L(`上次撑到 ${s.stars} 颗星`, `You reached ${s.stars} stars`)); if (!s.ok && !s.empty) hit('insure', A.star, L('失手了还能多留一些', 'Keep more when a job fails'));
  return out;
}
/**
 * 按值不值排好 → [{ key, why 一句大白话, gain 这一级多了什么, ok 现在就买得起, score }]，最值的在前；没钱买的排在买得起的后面，买满的、买不了的不出现
 * kind 只要哪几类：'gear' 'tal' 'shop' 'plaza'。不给就是全部
 */
export function advise(d, kind = null) {
  const F = facts(d.street.snap, d.street.bought), out = [], add = (key, w, why) => { const r = canBuy(d, key); if (!r.ok && r.why !== 'cash') return; const n = next(d, key), cost = n.unit === 'pt' ? 0 : r.cost, cheap = cost ? (A.ref[Math.min(d.story.ch, 6) - 1] / cost) ** A.price : A.point; out.push({ key, why, gain: n.gain, ok: r.ok, score: +(w * cheap).toFixed(3) }); };
  if (!kind || kind === 'gear') for (const id of GEAR_IDS) add('gear:' + id, F[id]?.[0] ?? A.base[id], F[id]?.[1] ?? PLAIN[id]);
  if (!kind || kind === 'tal') for (const id of TALENT_IDS) add('tal:' + id, F[id]?.[0] ?? A.base[id], F[id]?.[1] ?? PLAIN[id]);
  if (!kind || kind === 'shop') for (const id of SHOP_IDS) { const n = next(d, 'shop:' + id), g = n.gives?.[0]; add('shop:' + id, A.shop + (g ? A.gives : 0), n.lv ? L('翻新以后好处更大', 'Fix it up for a bigger bonus') : g ? L(`开张以后${g.crew ? '来个伙计' : '能拿到'}：${g.name}`, `Opens up: ${g.name}`) : L('开张以后一直有好处', 'A permanent bonus once it opens')); }
  if (!kind || kind === 'plaza') for (const id of PLAZA_BUY) add('plaza:' + id, A.plaza, L('老街热闹一点，每单多赚一点', 'A livelier street pays a little more'));
  return out.sort((a, b) => b.ok - a.ok || b.score - a.score);
}
