// 标准剧本：一次都不失手的那条路，每单去哪、教什么。给整局机器人和推演用，游戏里不读它。
// 用的全是真规则：真抽卡、真开一单、真结算、真花钱，只有“银行里发生了什么”是填的，所以编排、价格一改，剧本跟着变。
// playCard 和 shopping 也给 tools/pace.mjs、story.test 用
import { ECO } from '../data/tune.js';
import { GEAR_IDS, GEAR, ON_VAN } from '../data/gear.js';
import { advise } from './advise.js';
import { SHOP_IDS, PLAZA_BUY } from '../data/street.js';
import { fresh } from './fresh.js';
import { buy, canBuy, fairGear, price } from './eco.js';
import { ensure } from './night.js';
import { sites } from './progress.js';
import { roofGain } from './guess.js';
import { createRun } from './run.js';
import { settle } from './settle.js';
import { windOf } from '../escape/wind.js';
import { actDone, cameHome, planNight } from './story.js';

const MOVES = { scoop: 90, stack: 22, hoop: 6, box: 7, push: 2 }; // 普通玩家一单大约用几次，手艺靠它攒
/** 装备跟不跟得上：这一章该买的买了一半算 1，全买 1.2，一样没买 .8，前几章还欠着的再扣 */
export function strength(d) {
  const ch = Math.min(d.story.ch, 6), old = fairGear(ch, 0), all = fairGear(ch, 1); let a = 0, b = 0, owe = 0; for (const id of GEAR_IDS) { a += Math.max(0, d.gear[id] - old[id]); b += all[id] - old[id]; owe += Math.max(0, old[id] - d.gear[id]); }
  return Math.max(.6, .8 + .4 * (b ? Math.min(1, a / b) : 1) - .02 * owe);
}
/**
 * 打一单：真的开一单，把结果填上，真的结算。零号金库不结算，记 actDone，三幕都过就回家
 * o = { ok 得手, k 搬回来是平时的几成, roof 另估车顶的增收（默认按给定的货款结算）, relic 老物件装上车了, chain 连环劫的一站, take 接委托, tally 灯会的数 } → run（run.sum 是小票；零号金库没有）
 */
export function playCard(d, card, { ok = true, k = 1, relic = true, chain = false, take = false, tally = null, roof = false } = {}) {
  const run = createRun(d, card, { chain, take }), p = run.plan;
  if (p.act) { actDone(d, p.act, ok); if (d.story.finale.act > 3) cameHome(d); return run; }
  if (!p.mini) run.cargo.push({ type: 'cash', n: 60, value: Math.round(run.par / run.mult * k * strength(d) * (roof && run.over ? roofGain(run.place,run.ch) : 1)) });
  Object.assign(run, { escaped: ok, busted: !ok, how: ok ? 'door' : 'bust', miniOk: ok, jobOk: ok && take, bigHome: ok && !!p.big, alarmAt: 60, used: 90, roadSecs: 60, clear: .4, stars: p.act ? 0 : 2, moves: { ...MOVES }, tally }); if (!p.mini) run.wind = windOf(d, run.place.id); run.rooms.opened = Math.max(3, run.hand.rooms.length - 1); if (run.relic && relic && ok) run.relic.state = 'van';
  if (run.kit.loan) run.kitUse[run.kit.loan] = { n:1, value:0 }; // 模拟玩家当晚会试借来的东西
  settle(d, run); return run;
}
/** 用掉技能点：建议排第一的那样 */
function learn(d) { for (let a; (a = advise(d, 'tal').find((x) => x.ok)); ) buy(d, a.key); }
/** 回街花钱，花到买不起为止 → 买了几样（技能点顺手用掉，不算在里面）。style：even 哪边落后买哪边 | van 先买装备 | street 先修街 | cheap 哪样便宜买哪样 */
export function shopping(d, style = 'even', max = 99) {
  const gears = GEAR_IDS.filter((id) => d.stat.runs >= ECO.vanAt || !ON_VAN.includes(id)).map((id) => 'gear:' + id), town = [...SHOP_IDS.map((id) => 'shop:' + id), ...PLAZA_BUY.map((id) => 'plaza:' + id)], levels = GEAR_IDS.reduce((a, id) => a + GEAR[id].max, 0); let n = 0; learn(d);
  const cheapest = (keys) => keys.filter((k) => canBuy(d, k).ok).sort((a, b) => (a.startsWith('plaza') ? 1 : 0) - (b.startsWith('plaza') ? 1 : 0) || price(d, a) - price(d, b))[0], least = (keys) => keys.filter((k) => canBuy(d, k).ok).sort((a, b) => price(d, a) - price(d, b))[0];
  for (; n < max; n++) {
    const g = least(gears), t = cheapest(town), behind = GEAR_IDS.reduce((a, id) => a + d.gear[id], 0) / levels < sites(d) / 40 + .05; // 装备比街落后
    const pick = d.story.ch === 1 && t && style !== 'van' && style !== 'cheap' ? t : style === 'cheap' ? least([...gears, ...town]) : style === 'van' || (style === 'even' && behind && !(t && !d.street.build.length)) ? g || t : t || g; if (!pick) break; buy(d, pick);
  } return n;
}
/** 这张卡今晚有什么新的：大活、小活、零号金库 > 第一次去的特殊地点 > 新规矩 > 小新鲜 > 有老物件 > 什么都没有 */
export function novelty(d, card) {
  if (card.kind !== 'bank' && card.kind !== 'special') return 9; if (card.kind === 'special') return d.special.done[card.place] ? 4 : 8; const p = planNight(d, card.place, card.seed, { card }); return p.find || p.beat && p.beat !== 'free' ? 6 : (p.treat ? 3 : 0) + (card.shadow ? 2 : 0);
}
/** 不失手的一整局 → [{ no 第几单, ch, place, tier, beat, treat, big, mini, act }]。没做好的内容照样当不存在，所以要在 SOON 清空以后用 */
export function script() {
  const d = fresh(0), out = []; d.seed = 20260;
  while (!d.story.ended && out.length < 160) {
    const card = ensure(d).slice().sort((a, b) => novelty(d, b) - novelty(d, a))[0], ch = d.story.ch, run = playCard(d, card), p = run.plan; out.push({ no: out.length + 1, ch, place: card.place, tier: run.tier, beat: p.beat, treat: p.treat && d.story.seen[p.treat] === run.no ? p.treat : null, big: p.big, mini: p.mini, act: p.act }); shopping(d);
  } return out;
}
