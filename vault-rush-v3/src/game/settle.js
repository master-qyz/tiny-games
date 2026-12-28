// 结算：一单打完，钱、地点、老物件、主线、工地、统计一次落账，再把要演的推进 street.show，摘要写进 street.snap。
// 先全部落账再演：演到一半关网页，下次只差演出，不差结果。只碰传进来的存档，存盘和发事件由 State 管。
//
// street.show 每条的样子（老街演完一条叫 street.shown 删一条）：
//   { k:'shop', id, from, to } { k:'plaza', id, at } { k:'relic', id } { k:'set', id:'band'|'rich'|'float'|'boat' } { k:'box' } { k:'part', id } { k:'fake' }
//   { k:'gift', id } { k:'chapter', ch } { k:'tier', place, tier } { k:'special', id } { k:'lamp', id }   —— 最后这五种只在头版、路牌上提一下
import { L } from '../i18n.js';
import { LOOT } from '../data/loot.js';
import { SHOPS, SETS } from '../data/street.js';
import { placeOf, placeNo, isPlace } from '../data/places.js';
import { BIGJOBS } from '../data/bigjobs.js';
import { BOUNTIES } from '../data/deals.js';
import { lampOk } from '../data/lamps.js';
import { ready } from '../data/ready.js';
import { CHAIN, FINALE, LAMP, LOSS } from '../data/tune.js';
import { createRun } from './run.js';
import { landed, sets } from './progress.js';
import { closeNight } from './relics.js';
import { afterNight } from './story.js';
import { onBankJob, onSet, onSpecialEnd } from './special.js';
import { finish } from './night.js';
import { count } from './skills.js';
import { done as chainDone } from './chain.js';
import { canWrite, writeWar } from './war.js';

/** 按夜晚的牌打的单：退出、重来认同一副牌的就是这三种 */
const DECK = ['bank', 'special', 'big'], say = (h) => (Array.isArray(h) ? L(...h) : h || null), goods = (run) => run.cargo.filter((c) => !c.free);
/** 出门：写 out。开机时它还在，就说明上一单中途关了网页 */
export function depart(save, run, now = Date.now()) { const { take, ...card } = run.night; save.out = { no: run.no, card: { ...card, take }, chain: run.chainN > 0, at: now }; }
/** 不走结算的结局（零号金库三幕、战书）自己清掉“出门了”的记号，别的什么都不动 */
export const closeOut = (save) => { save.out = null; };
/** 车上这些一共值多少：每件之和，再过整车加成（run.whole 是 tally 钩子写好的 { mul, bonus, lines }）。撤离掉货也按它算 */
export const grossOf = (run) => { const w = run.whole; return Math.round(goods(run).reduce((a, c) => a + c.value, 0) * (w?.mul ?? 1) + (w?.bonus ?? 0)); };
/** 空车：一件值钱的都没有，也没绑着老物件、大活那件。小活本来就不搬货，不算 */
export const isEmpty = (run) => !goods(run).length && !run.bigHome && run.relic?.state !== 'van' && !run.plan.mini;
/** 这一单成没成。小活二、三只有银行那一段，做没做成听插件写的 run.miniOk */
const won = (run) => !run.quit && !run.busted && (run.plan.mini === 'mini2' || run.plan.mini === 'mini3' ? run.miniOk ?? run.how === 'door' : run.escaped);
const kindOf = (run) => { const p = run.plan; return p.big ? 'big' : p.mini ? 'mini' : p.lamp ? 'lamp' : p.act ? 'finale' : run.chainN ? 'chain' : run.place.kind; };

/** 结算一单 → sum。同一个 run 叫两次只算一次，第二次原样给回上次的 sum */
export function settle(save, run) {
  if (run.settled) return run.sum; if (run.plan.act || run.warOf) throw new Error('零号金库三幕和战书不结算，走 state.close');
  const d = save, { place, plan, no, ch, tier } = run, st = d.street, quit = run.quit, empty = !quit && !run.busted && (run.empty || isEmpty(run)), ok = !empty && won(run), lost0 = !ok && !empty, night = !!DECK.includes(run.night.kind) && !run.chainN, bank = place.kind === 'bank' && !plan.mini;
  run.settled = true; run.ok = ok; run.empty = empty; const from = st.show.length, load = goods(run), first = d.stat.runs === 0;

  // —— 1. 钱。失手留六成；同一副牌中途退出，每多退一次再打一次对折
  const groups = {}; for (const c of load) { const g = (groups[c.type] ||= { type: c.type, name: c.name || LOOT[c.type]?.name || '', n: 0, value: 0 }); g.n += c.n || 1; g.value += c.value; }
  const gross = grossOf(run), lost = Math.min(gross, Math.round(run.lost)), kept = ok || empty ? 1 : LOSS.keep * (quit && night ? LOSS.quit ** d.night.quits : 1), net = Math.round((gross - lost) * kept);
  const near = { n: run.nearMiss, v: ok ? Math.round(run.nearCash) : 0 }, B = BOUNTIES[run.night.bounty], job = { id: run.night.take ? run.night.bounty : null, ok: ok && run.night.take && !!run.jobOk, v: 0, text: run.night.take ? say(B?.name) || run.night.bounty : '' }; if (job.ok) job.v = run.night.pay;
  const extra = (run.whole?.lines || []).filter((x) => x.v), over = (label, v) => v > 0 && extra.push({ label, v, over: true }); // over = 不在 gross 里、另外加的
  if (ok && run.chainN > 1) over(L(`连环劫第 ${run.chainN} 站`, `Heist Spree, Stop ${run.chainN}`), Math.round((CHAIN.bonus[run.chainN - 1] || 0) * run.par));
  if (ok && plan.mini) over(L('街坊们凑的', 'From the Neighbors'), Math.round(FINALE.miniPay * run.par));
  const total = net + near.v + job.v + extra.reduce((a, x) => a + (x.over ? x.v : 0), 0), cash = { before: d.cash, after: 0 }, owe = Math.min(st.owe, total); // 欠王婶的先从这一单里扣，扣不完下一单接着扣，钱不会变负
  d.cash += total - owe; d.earned += total; st.owe -= owe; const secs = Math.round(run.used + run.roadSecs), jack = ok && load.some((c) => c.type === 'trophy');

  // —— 2. 地点、特殊地点的卡。牌的记忆（镇店货在哪间、断了哪处）只在换新牌时才记，不然同一副牌重发就变样了
  let best = false; const fresh = !quit && !empty;
  if (fresh && !plan.mini) { const p = (d.places[place.id] ||= { runs: 0, wins: 0, best: 0, jack: 0 }); p.runs++; if (ok) { p.wins++; best = p.best > 0 && total > p.best; p.best = Math.max(p.best, total); if (jack) p.jack++; } }
  if (fresh && bank && !plan.lamp) { if (run.hand.trophyRoom) d.hand.last[place.id] = run.hand.trophyRoom; if (run.chase.cut) d.hand.cut[place.id] = run.chase.cut; }
  if (fresh && bank) onBankJob(d);
  if (!quit && place.kind === 'special') onSpecialEnd(d, place.id, ok, load.length);

  // —— 3. 老物件，凑齐一套就开一处特殊地点
  const had = sets(d), relic = closeNight(d, run, { ok, empty }); if (relic === 'home') { st.show.push({ k: 'relic', id: run.relic.id }); for (const id of sets(d)) if (!had.includes(id) && SETS[id]) { st.show.push({ k: 'set', id }); onSet(d, id); } }

  // —— 4. 主线、面馆、揭幕
  if (!quit) afterNight(d, run);
  if (!quit && !st.shops.noodle && ready('shop', 'noodle')) { // 王婶的面馆：第一单回来当场开张，不走工地；付不起先赊着
    const cost = SHOPS.noodle.price[0]; if (d.cash >= cost) d.cash -= cost; else st.owe += cost; st.shops.noodle = 1; st.build = st.build.filter((b) => b.id !== 'noodle'); st.show.push({ k: 'shop', id: 'noodle', from: 0, to: 1 });
  }
  if (!quit && first) { st.show.push({ k: 'box' }); if (d.look.gift === 1) { d.look.gift = 2; st.show.push({ k: 'gift', id: 'old' }); } }
  landed(d, no);

  // —— 5. 统计
  const S = d.stat; if (quit) S.quits++; else { S.runs++; if (ok) S.wins++; else if (lost0) S.busts++; } S.secs += secs; S.bestStack = Math.max(S.bestStack, run.bestStack); S.hoops += run.hoops; S.boxes += run.boxes; S.near += run.nearMiss; S.jumps += run.jumped ? 1 : 0; S.trains += run.beatTrain ? 1 : 0; S.leaps += run.how === 'leap' ? 1 : 0; S.close += run.chase.close ? 1 : 0;
  if (ok) { for (const c of load) S.loot[c.type] = (S.loot[c.type] || 0) + (c.n || 1); S.art += run.perfectArt; S.jack += jack ? 1 : 0; S.bestHaul = Math.max(S.bestHaul, total); }
  if (fresh && !plan.mini) S.pay = [...S.pay, [ch, placeNo(place.id), tier, total, secs]].slice(-40);

  // —— 6. 换新牌、手艺、连环劫、灯会、战书
  if (quit && night) d.night.quits++; if (fresh && night) { finish(d, { ok, card: run.night }); d.night.quits = 0; }
  if (!quit) count(d, run.moves); if (run.chainN) { if (fresh) finish(d, { ok, card: run.night }); chainDone(d, ok); }
  if (fresh && plan.lamp) { const s = d.story, id = plan.lamp; if (ok && lampOk(id, run.tally, s.lampDim[id] || 0)) { d.lamps[id] = no; delete s.lampDim[id]; st.show.push({ k: 'lamp', id }); } else s.lampDim[id] = Math.min((s.lampDim[id] || 0) + 1, LAMP.dims); }
  if (fresh && canWrite(run)) d.recent = [...d.recent, writeWar(run)].slice(-5);

  // —— 7. 摘要。小票、头版、街坊反应全读它，少一个字段不报错，只是少一条标题，所以 settle.test 逐个查
  const crew = Object.entries(run.crewN).sort((a, b) => b[1] - a[1]), K = run.kit, lines = Object.values(groups).sort((a, b) => b.value - a.value);
  const snap = st.snap = {
    no, place: place.id, ch, tier, kind: kindOf(run), seed: run.seed, ok, busted: run.busted, quit, empty, secs, overT: run.overT, roadBust: lost0 && !quit && !run.busted,
    lines, bonus: extra, job, lost, net, gross, kept, total, stars: run.stars, best, cash: { ...cash, after: d.cash }, rich: run.par ? +(gross / run.par).toFixed(3) : 0,
    pieces: load.length, left: run.left, vanFull: run.vanFull, trips: run.trips, boxes: run.boxes, perfectArt: run.perfectArt,
    carryMax: run.bestStack, fell: run.stackFell, swish: run.swish, sink: run.hoops, dodges: run.dodges, downs: run.downs, dive: run.how === 'leap', smashed: run.smashed, loud: run.loud, quietMax: run.quietMax,
    heavy: run.heavyN, crewItems: crew.reduce((a, c) => a + c[1], 0), crewTop: crew[0]?.[0] || null, jack: { got: jack, swapped: run.swapped, decoy: !!run.decoy },
    rolled: run.rolled, afterBell: run.afterBell, near: run.nearMiss, nearCash: near.v, wrecks: run.wrecks, dent: run.armorLeft,
    event: run.night.hits ? run.night.hint : null, signs: K.signs, kitName: K.name, seat: K.crew.find((c) => c.seat)?.id || null, stations: run.chainN,
    relic: relic === 'home' ? run.relic.id : null, part: ok && run.bigHome && plan.big !== 'fakecat' ? plan.big : null, fake: ok && plan.big === 'fakecat', head: say(run.night.head ?? BIGJOBS[plan.big]?.head ?? place.head),
  };
  d.out = null;
  return (run.sum = { ok, busted: run.busted, quit, empty, place: { id: place.id, name: place.name }, ch, tier, no, lines, extra, gross, lost, kept, net, near, job, stars: run.stars, secs, total, owe, cash: snap.cash, best, show: st.show.slice(from), snap });
}

/**
 * 开机时出门的记号还在：上一单中途关了网页。先调它，再进老街。返回 { kind, sum }，没有就是 null
 * 银行、特殊地点、大活：按两手空空退出算，牌给你留着，不罚钱。小活、零号金库、灯会、战书：只清记号，什么都不记
 * 连环劫还在：那一站算失手，到此为止。没有记号、连环劫还在 = 停在两站之间，由界面回到“不回家”那一页
 */
export function resumeOut(save) {
  const o = save.out; if (!o) return null; save.out = null; const { kind = 'bank', place } = o.card;
  if (!isPlace(place) || !['bank', 'special', 'big', 'mini', 'zero', 'lamp', 'war'].includes(kind)) return { kind, sum: null }; // 坏数据：不记、不罚
  const p = placeOf(place); if (!DECK.includes(kind) || (p.kind === 'bank' && p.chapter > save.story.ch)) { if (o.chain) save.chain = null; return { kind, sum: null }; }
  const run = createRun(save, o.card, { take: !!o.card.take, chain: !!o.chain && !!save.chain }); run.quit = true; run.how = 'quit'; return { kind, sum: settle(save, run) };
}
