// 收益估算与下一步建议。纯逻辑，不依赖 DOM / three，经济测试也用它。
import { BANKS, SEC, LOOT, BOX_DROPS, UPGRADES, CREW, TALENTS, runnerCap } from '../data/config.js';
import { clamp } from '../core/util.js';
import { MAPS } from '../heist/maps.js';

const DIST = [13, 16, 19, 22, 25, 28];               // 各金库从货架到车尾的平均单程距离(米)，估算用
/** 每家金库实际摆了多少货，直接从关卡地图数出来，地图一改估算就跟着变 */
const STOCK = MAPS.map((m) => {
  const n = (c) => m.rows.reduce((a, r) => a + r.split(c).length - 1, 0), f = m.fill;
  return { cash: n('C') * f.C + n('c') * f.c, gold: n('G') * f.G, coin: n('B') * f.B + n('b'), box: n('D') * 6, jewel: n('J'), painting: n('A'), pallet: n('P'), statue: n('S') };
});
const SKILL = 0.7;                                   // 普通玩家相对理论搬运节奏的效率
/** 实战系数：越往后绕路、躲激光、甩巡逻越花时间。按机器人闭环试玩的「实得 / 理论」中位数再打八折（真人没那么快，悬赏和擦车奖金也不该算进来） */
const FIELD = [1.15, 1.05, 0.65, 0.8, 0.55, 0.45];

/** 各家撤离路线大致需要的防弹钢板等级，低于它翻车概率明显上升 */
const ARMOR = [0, 2, 3, 5, 7, 8];

/** 按当前装备估算一次行动的收益。返回 {mid, lo, hi, gross, kg} */
export function estimateHaul(state, bankId, sec = state.bank(bankId).sec, intelOn = true) {
  const st = state.stats(), bank = BANKS[bankId];
  const intel = intelOn ? state.intel(bankId).intel : {};
  const run = { bank, sec, stats: st, intel };
  const V = (t) => state.lootValue(t, run);
  const d = DIST[bankId], v = st.moveSpeed * 1.12;
  const time = Math.max(SEC.minTime, bank.time + sec * SEC.timePer + st.timeBonus + (intel.time || 0)) + 10;
  const slow = (kg) => 1 - clamp(kg * 0.0085 * st.loadSlow, 0, 0.5);
  const boxAvg = BOX_DROPS.reduce((a, [t, w]) => a + V(t) * w * (LOOT[t].value > 2000 ? 1 + st.luck : 1), 0) / 100;
  // 每种搬法：一趟搬多少件、多少钱、多少公斤、花几秒
  const trips = [];
  const has = (t) => bank.loot.includes(t);
  const add = (type, n, value, kg, secs, par = false) => trips.push({ type, n, value, kg, secs, rate: value / secs, par });
  if (has('cash')) { const n = st.bagCap; add('cash', n, n * V('cash'), n, d / v + d / (v * slow(n * 0.5)) + n / (st.grabRate * (1 + 0.35 * st.comboRate)) + 1.6); }
  if (has('gold')) { const n = st.stackMax; add('gold', n, n * V('gold'), n * 10, d / v + d / (v * slow(n * 10) * 0.9) + n / st.stackRate + 1.6 + n * 0.25 * st.sway); }
  if (has('coin')) { const n = st.sackMax; add('coin', n, n * V('coin') * (1 + st.hoopBonus * 0.5), n * LOOT.coin.weight, d / v + Math.max(1, d - st.throwRange) / (v * 0.62) + 2.2); }
  if (has('box')) { const n = 4; add('box', n, n * boxAvg, n, 2 * d / v + n * (st.lockPins * 1.6 / Math.sqrt(st.lockZone) + 2.4)); }
  if (has('jewel')) { const n = Math.min(4, Math.floor(st.bagCap / 2)); add('jewel', n, n * V('jewel'), n * 2, 2 * d / v + n * (st.cutTime + 2.2)); }
  if (has('painting')) add('painting', 1, V('painting') * (1 - 0.18 * st.fragile), 8, d / v + d / (v * 0.68) + 7);
  if (has('pallet') && st.hasJack) add('pallet', 1, V('pallet'), 90, d / v + d / (2.3 * st.jackSpeed) + 3);
  if (has('statue') && st.hasWinch) add('statue', 1, V('statue'), 260, d / (1.15 * st.winchSpeed) + 14, true);
  if (st.crew.runner && has('cash')) { const l = st.crew.runner, n = runnerCap(l); add('cash', n, n * V('cash'), n, (2 * d / 3.4 + 4) / (1 + (l >= 4) + (l >= 8)), true); }
  if (st.crew.muscle && has('gold')) { const l = st.crew.muscle, n = 1 + Math.floor(l / 2); add('gold', n, n * V('gold'), n * 10, (2 * d / 2.7 + 4) / (1 + (l >= 6)), true); }
  if (st.crew.smith && has('box')) add('box', 1, boxAvg, 1, 9 * 0.86 ** st.crew.smith + 8, true);
  trips.sort((a, b) => b.rate - a.rate);
  // 先把好拿的贵货拿完，再拿便宜的；队员与绞盘并行
  let left = time * SKILL;
  const stock = { ...STOCK[bankId] }, bags = [];
  for (const par of [true, false]) for (const t of trips) {
    if (t.par !== par) continue;
    const avail = par ? time * SKILL : left;
    const n = Math.min(stock[t.type] / t.n, avail / t.secs);
    if (n <= 0) continue;
    stock[t.type] -= n * t.n; if (!par) left -= n * t.secs;
    bags.push({ kg: n * t.kg, value: n * t.value });
  }
  // 车厢装不下时只留最值钱的
  bags.sort((a, b) => b.value / b.kg - a.value / a.kg);
  let kg = 0, gross = 0; const field = FIELD[bankId];
  for (const b of bags) { const k = Math.min(1, (st.vanCap - kg) / b.kg); if (k <= 0) break; kg += b.kg * k; gross += b.value * k; }
  gross *= field; kg *= field;
  const load = kg / st.vanCap;
  const stars = clamp(bank.stars + Math.floor(sec / SEC.starEvery) + (intel.stars || 0), 1, 5);
  // 撤离损失：越重越慢、星级越高损失越多，车况与操控能补回来
  const threat = 0.07 + 0.035 * stars + 0.02 * bankId;
  const lossRate = clamp(threat * (0.7 + load * st.loadPenalty * 2.5) * st.hitMult / (st.armorHP / 100) ** 0.6 / (st.handling * st.topSpeed) ** 0.8 / (0.9 + 0.1 * st.nitroCap), 0, 0.5);
  const mid = gross * (1 - lossRate) * (1 + stars * st.starBonus);
  return { mid, lo: mid * 0.65, hi: mid * 1.35, gross, kg, load, stars, time: time - 10 };
}

/** 把估算数字取两位有效数字，避免显得过分精确 */
export function round2(n) { if (n < 100) return Math.round(n); const p = 10 ** (Math.floor(Math.log10(n)) - 1); return Math.round(n / p) * p; }

/** 临时把某项 +1 级后重新估算，返回收益增幅 */
function gainOf(state, cat, id, bankId, base) {
  const box = state.d[cat], old = box[id];
  box[id] = (old || 0) + 1; state._stats = null;
  const now = estimateHaul(state, bankId, state.bank(bankId).sec, false).mid;
  if (old === undefined) delete box[id]; else box[id] = old;
  state._stats = null;
  let g = now - base;
  // 估算模型照顾不到的价值：容错、节奏、保命
  const soft = { jammer: 0.02, flash: 0.015, vest: 0.012, armor: 0.012, tires: 0.008, nitro: 0.012, oil: 0.01, shoes: 0.01, harness: 0.012, engine: 0.01, drill: 0.012, hacker: 0.01, driver: 0.01 }[id] || 0;
  g += soft * base;
  // 车身太薄会整车报废，估算模型看不到：低于这家的常见车况时优先补
  if (id === 'armor') g += 0.06 * Math.max(0, ARMOR[bankId] - (old || 0)) * base;
  return g;
}

/** 当前最值得买的升级（能提升主力银行收益的性价比排序）。返回 [{cat,id,def,cost,gain,score,can}] */
export function rankUpgrades(state, { cats = ['up', 'crew'], bankId = state.topBank() } = {}) {
  const base = estimateHaul(state, bankId, state.bank(bankId).sec, false).mid;
  const defs = { up: UPGRADES, crew: CREW, talent: TALENTS };
  const out = [];
  for (const cat of cats) for (const def of defs[cat]) {
    if (state.isMax(cat, def.id) || !state.isListed(cat, def.id)) continue;
    const cost = state.cost(cat, def.id), gain = gainOf(state, cat, def.id, bankId, base);
    out.push({ cat, id: def.id, def, cost, gain, score: gain / cost, can: state.canBuy(cat, def.id) });
  }
  return out.sort((a, b) => b.score - a.score);
}

/** 下一家要攻下的银行；全部解锁则为 null */
export function nextBank(state) { const t = state.topBank(); return t + 1 < BANKS.length ? BANKS[t + 1] : null; }

/** 结算页 / 基地用的下一步建议。返回按重要度排列的 [{kind, text, tab, id?, frac?}] */
export function suggestions(state) {
  const d = state.d, out = [], nb = nextBank(state), top = state.topBank();
  if (nb && state.canUnlock(nb.id)) out.push({ kind: 'bank', text: `资金到位，可以对「${nb.name}」下手了`, tab: 'job', id: nb.id });
  const rank = rankUpgrades(state);
  const buy = rank.filter((x) => x.can);
  if (buy.length) out.push({ kind: 'buy', cat: buy[0].cat, id: buy[0].id, name: buy[0].def.name, cost: buy[0].cost, tab: buy[0].cat === 'crew' ? 'crew' : buy[0].def.tab, more: buy.length - 1 });
  if (d.points > 0 && state.affordable('talent')) out.push({ kind: 'talent', n: d.points, tab: 'skill' });
  if (nb && !state.canUnlock(nb.id)) out.push({ kind: 'save', bank: nb, need: Math.max(0, nb.unlock - d.cash), frac: clamp(d.cash / nb.unlock, 0, 1), wins: state.bank(top).wins, tab: 'job', id: nb.id });
  if (!buy.length && rank.length) { const c = rank.reduce((a, b) => (b.cost < a.cost ? b : a)); out.push({ kind: 'almost', name: c.def.name, need: c.cost - d.cash, tab: c.cat === 'crew' ? 'crew' : c.def.tab, id: c.id, cat: c.cat }); }
  if (!nb && state.prestigeInfo().open && state.prestigeInfo().gain > 0) out.push({ kind: 'legend', n: state.prestigeInfo().gain, tab: 'legend' });
  return out;
}
/** 还差这些钱大约要跑几趟（按最能赚的银行估） */
export function runsFor(state, need) {
  if (need <= 0) return 0;
  const inc = estimateHaul(state, state.topBank(), undefined, false).mid;
  return Math.max(1, Math.ceil(need / Math.max(1, inc)));
}
