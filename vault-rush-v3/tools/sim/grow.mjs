// 成长推演：普通玩家从新档打到结局，每次回街能买几样、有没有连着几单什么都买不起、等级走多快、店和技能一共多赚几成。
// 加 --roof 时按同一手货的车顶增收估算。默认沿用给定货款，方便和旧账对比。
// 抽卡、开单、结算、经验、价格全是真规则，只有“银行里搬了多少”是填的（同 tools/pace.mjs 的三种人）。
// 改过 tune/eco.js 的 GROW、XP、SHOPUP、TAL 就跑一次。
// 用法：node tools/sim/grow.mjs [局数]      三种人各跑几局（默认 40）；不合格的列红字、退出码 1
//       LOG=1 SEED=3 node tools/sim/grow.mjs  普通玩家打一局，逐单看
//       --all                               后面几章当全做好了（不加就按现在开放到哪算）。合格线只在 --all 时看
import { pathToFileURL } from 'node:url';
import { GEAR, GEAR_IDS } from '../../src/data/gear.js';
import { SOON } from '../../src/data/ready.js';
import { PLAZA_BUY, SHOP_IDS } from '../../src/data/street.js';
import { ECO } from '../../src/data/tune.js';
import { makeRng } from '../../src/game/deal.js';
import { canBuy, price } from '../../src/game/eco.js';
import { fresh } from '../../src/game/fresh.js';
import { goal } from '../../src/game/goal.js';
import { levelOf } from '../../src/game/level.js';
import { ensure } from '../../src/game/night.js';
import { sites } from '../../src/game/progress.js';
import { novelty, playCard, shopping } from '../../src/game/storyScript.js';
import { CASES } from '../pace.mjs';

const KEYS = [...GEAR_IDS.map((x) => 'gear:' + x), ...SHOP_IDS.map((x) => 'shop:' + x), ...PLAZA_BUY.map((x) => 'plaza:' + x)], PERKS = ['star', 'wind', 'grocer', 'gallery', 'apprais', 'plaza'], ALL = GEAR_IDS.reduce((a, id) => a + GEAR[id].max, 0);
/** 打一局 → 每单一行 { ch, ok, total, gross, k 店、技能、通缉加成让货款多几倍, afford 回来时买得起几样, n 买了几样, spent, cash 剩, lv 等级, gear 几级装备, street, goal } */
export function play(who = '普通', seed = 1, { style = 'even', max = 200 } = {}) {
  const c = CASES[who], r = makeRng(seed * 104729 + 7), d = fresh(0), rows = []; d.seed = Math.floor(r() * 2 ** 28) || 1;
  while (!d.story.ended && rows.length < max) {
    const card = ensure(d).slice().sort((a, b) => novelty(d, b) - novelty(d, a))[0], ch = d.story.ch, ok = r() >= (card.kind === 'big' ? c.key * .7 : card.kind === 'zero' ? c.fin * .6 : c.fail), before = d.cash, run = playCard(d, card, { roof: process.argv.includes('--roof'), ok, k: c.haul * (.8 + .4 * r()), relic: r() < c.carry, take: !!card.bounty && r() < .6 }), s = run.sum;
    const got = d.cash, afford = KEYS.filter((k) => canBuy(d, k).ok).length, g = goal(d).id, n = s ? shopping(d, style) : 0, left = KEYS.filter((k) => price(d, k) > 0 && ['cash', 'queue', 'here', null].includes(canBuy(d, k).why)).length;
    rows.push({ paid: !!s?.total, ch, place: card.place, ok, total: s?.total ?? 0, gross: s?.gross ?? 0, net: s?.net ?? 0, k: s?.net ? 1 + s.extra.reduce((a, x) => a + (PERKS.includes(x.id) ? x.v : 0), 0) / s.net : 0, afford, n, left, before, spent: got - d.cash, cash: d.cash, lv: levelOf(d.xp), gear: GEAR_IDS.reduce((a, id) => a + d.gear[id], 0), street: sites(d), goal: g });
  } return rows;
}
const mid = (a, p = .5) => a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))], avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
/** 最久连着几单：回来什么都买不起（东西还没买完的时候）。零号金库三幕和没做成的小活本来就不给钱，跳过 */
export const dry = (rows) => { let n = 0, best = 0; for (const x of rows) if (x.paid) { n = x.afford || !x.left ? 0 : n + 1; best = Math.max(best, n); } return best; };
/** 每章平均一次回来买几样、一单最多买掉这一章全部装备的几成 */
export function check(all) {
  const bad = [], drys = all.map(dry); if (mid(drys, .9) > 2) bad.push(`十局里有一局会连着 ${mid(drys, .9)} 单什么都买不起（线是 2）`);
  const first = all.map((R) => R[0].afford); if (Math.min(...first) < 2) bad.push(`第一单回来只买得起 ${Math.min(...first)} 样（线是 2）`);
  for (let ch = 1; ch <= 6; ch++) { const most = Math.max(...all.map((R) => { const X = R.filter((x) => x.ch === ch), sum = X.reduce((a, x) => a + x.spent, 0); return X.length > 3 && sum ? Math.max(...X.map((x) => x.spent)) / sum : 0; })); if (most > .6) bad.push(`第 ${ch} 章有一单买掉了全章花销的 ${(most * 100).toFixed(0)}%`); }
  return bad;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const full = process.argv.includes('--all'), N = +(process.argv.slice(2).find((a) => /^\d+$/.test(a)) || 40), max = full ? 200 : 20; if (full) SOON.clear(); let red = 0;
  if (process.env.LOG) { let ch = 0; for (const [i, x] of play('普通', +(process.env.SEED || 1), { max }).entries()) { if (x.ch !== ch) console.log(`—— 第 ${(ch = x.ch)} 章`); console.log(`${String(i + 1).padStart(3)} ${x.place.padEnd(8)}${x.ok ? '得手' : '失手'} 到手 ${String(x.total).padStart(7)}（×${x.k.toFixed(2)}） 买得起 ${String(x.afford).padStart(2)} 买了 ${String(x.n).padStart(2)} 剩 ${String(x.cash).padStart(7)}  ${x.lv} 级 装备 ${x.gear}/${ALL} 街 ${x.street}  → ${x.goal}`); } }
  else for (const who of Object.keys(CASES)) {
    const R = Array.from({ length: N }, (_, i) => play(who, i + 1, { max })), per = (f) => [1, 2, 3, 4, 5, 6, 7].map((ch) => avg(R.flatMap((G) => G.filter((x) => x.ch === ch)).map(f)));
    console.log(`== ${who}：${mid(R.map((G) => G.length))} 单，结束时 ${mid(R.map((G) => G.at(-1).lv))} 级，最久几单什么都买不起 中位 ${mid(R.map(dry))} 九成 ${mid(R.map(dry), .9)}`);
    console.log(`  每次回来买几样 ${per((x) => x.n).map((v) => v.toFixed(1)).join(' ')}   买得起几样 ${per((x) => x.afford).map((v) => v.toFixed(1)).join(' ')}`);
    console.log(`  比货款多赚     ${[1, 2, 3, 4, 5, 6].map((ch) => avg(R.flatMap((G) => G.filter((x) => x.ch === ch && x.ok && x.k)).map((x) => x.k)).toFixed(3)).join(' ')}   表上 grow ${ECO.grow.join(' ')}`);
    console.log(`  章末装备       ${[1, 2, 3, 4, 5, 6, 7].map((ch) => mid(R.map((G) => G.filter((x) => x.ch === ch).at(-1)?.gear ?? 0))).join(' ')} / ${ALL}   街 ${[1, 2, 3, 4, 5, 6, 7].map((ch) => mid(R.map((G) => G.filter((x) => x.ch === ch).at(-1)?.street ?? 0))).join(' ')}   章末等级 ${[1, 2, 3, 4, 5, 6, 7].map((ch) => mid(R.map((G) => G.filter((x) => x.ch === ch).at(-1)?.lv ?? 0))).join(' ')}   剩钱 ${[1, 2, 3, 4, 5, 6, 7].map((ch) => Math.round(mid(R.map((G) => G.filter((x) => x.ch === ch).at(-1)?.cash ?? 0)) / 1000) + 'k').join(' ')}`);
    if (full) for (const b of check(R)) { red++; console.log('  红：' + b); }
  }
  if (full) console.log(red ? `不合格 ${red} 处` : '合格'); process.exitCode = red ? 1 : 0;
}
