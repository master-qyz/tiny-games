// 结算：一单打完，钱、地点、老物件、主线、工地、统计一次落账，再把要演的推进 street.show，摘要写进 street.snap。
// 先全部落账再演：演到一半关网页，下次只差演出，不差结果。只碰传进来的存档，存盘和发事件由 State 管。
//
// street.show 每条的样子（老街演完一条叫 street.shown 删一条）：
//   { k:'shop', id, from, to } { k:'plaza', id, at } { k:'relic', id } { k:'set', id:'band'|'rich'|'float'|'boat' } { k:'box' } { k:'part', id } { k:'fake' }
//   { k:'gift', id } { k:'chapter', ch } { k:'tier', place, tier } { k:'special', id } { k:'lamp', id }   —— 最后这五种只在头版、路牌上提一下
import { L } from '../i18n.js';
import { LOOT } from '../data/loot.js';
import { SHOPS, RELICS, SETS } from '../data/street.js';
import { placeOf, placeNo, isPlace } from '../data/places.js';
import { BIGJOBS } from '../data/bigjobs.js';
import { BOUNTIES } from '../data/deals.js';
import { lampOk } from '../data/lamps.js';
import { ready } from '../data/ready.js';
import { CHAIN, ECO, FINALE, LAMP, LOSS, TAL } from '../data/tune.js';
import { ITEMS } from '../data/kit.js';
import { bigOf } from './kit.js';
import { repairLevel, tabs } from './progress.js';
import { createRun } from './run.js';
import { canBuy, cheapSite, newly, openingPay, photoPay } from './eco.js';
import { luckOf } from './guess.js';
import { addXp, gain } from './level.js';
import { landed, sets, shopLv } from './progress.js';
import { closeNight } from './relics.js';
import { afterNight, blocked } from './story.js';
import { onBankJob, onSet, onSpecialEnd } from './special.js';
import { finish } from './night.js';
import { count } from './skills.js';
import { decor } from './stats.js';
import { done as chainDone } from './chain.js';
import { canWrite, forget, writeWar } from './war.js';

/** 按夜晚的牌打的单：退出、重来认同一副牌的就是这三种 */
const DECK = ['bank', 'special', 'big'], say = (h) => (Array.isArray(h) ? L(...h) : h || null), goods = (run) => run.cargo.filter((c) => !c.free);
/** 出门：写 out。开机时它还在，就说明上一单中途关了网页 */
export function depart(save, run, now = Date.now()) { const { take, ...card } = run.night; save.out = { no: run.no, card: { ...card, take }, chain: run.chainN > 0, at: now, ...(run.warOf?.had && { had: run.warOf.had }) /* 战书：出发前看过哪些讲解，中途关了网页照它抹回去 */ }; }
/** 不走结算的结局（零号金库三幕、战书）自己清掉“出门了”的记号，别的什么都不动 */
export const closeOut = (save) => { save.out = null; };
// 小票先列出发时的整批货，再列路损。收藏、卖价加成和带回件数只看幸存的。
const manifest = run => run.spilled?.length ? goods(run).concat(run.spilled) : goods(run);
/** 车上这些一共值多少：每件之和，再过整车加成（run.whole 是 tally 钩子写好的 { mul, bonus, lines }）。撤离掉货也按它算 */
export const grossOf = (run) => { const w = run.whole; return Math.round(manifest(run).reduce((a, c) => a + c.value, 0) * (w?.mul ?? 1) + (w?.bonus ?? 0)); };
/** 空车：一件值钱的都没有，也没绑着老物件、大活那件。小活本来就不搬货，不算 */
export const isEmpty = (run) => !goods(run).length && !run.bigHome && run.relic?.state !== 'van' && !run.plan.mini;
/** 这一单成没成。小活二、三只有银行那一段，做没做成听插件写的 run.miniOk */
const won = (run) => !run.quit && !run.busted && (run.plan.mini === 'mini2' || run.plan.mini === 'mini3' ? run.miniOk ?? run.how === 'door' : run.escaped);
const kindOf = (run) => { const p = run.plan; return p.big ? 'big' : p.mini ? 'mini' : p.lamp ? 'lamp' : p.act ? 'finale' : run.chainN ? 'chain' : run.place.kind; };

/** 技能、摆设、风声、通缉星让这一单多卖的钱，一样一行：[{ id, label, v }]。net 到手的货款，stars 失手了就没有 */
function perks(d, run, net, ok) {
  const st = run.stats, t = d.tal.apprais || 0, n = decor(d), row = (id, k, label) => ({ id, label, v: Math.round(net * k) });
  return [
    row('star', ok ? run.stars * st.starPay : 0, L(`通缉加价 ${run.stars} 星`, `Wanted bonus, ${run.stars} star${run.stars === 1 ? '' : 's'}`)), row('wind', ok ? run.wind?.pay || 0 : 0, L(`风声加价 ${run.wind?.lv} 级`, `Heat bonus, level ${run.wind?.lv}`)), 
    row('apprais', t * TAL.apprais.sell, L('火眼金睛', 'Keen Eye')), row('plaza', n * ECO.site, L(`街坊摆设加价 ×${n}`, `Street decor bonus ×${n}`)),
  ].filter((x) => x.v > 0);
}
/** 退出也算失手。确认框和小票按同一车货算没收金额，避免两处各自取整。 */
export function cargoPay(d, run, ok, quit = run.quit) {
  const gross = grossOf(run), lost = Math.min(gross, Math.round(run.lost)), same = run.plan.lamp || (!run.chainN && DECK.includes(run.night.kind));
  const kept = ok ? 1 : (run.stats.keep ?? LOSS.keep) * (quit && same ? LOSS.quit ** d.night.quits : 1), net = Math.round((gross - lost) * kept);
  return { gross, lost, kept, net };
}
/** 上一单里哪样顶到了上限，给建议条用：背包几乎趟趟装满、金条叠到顶、车塞满 */
function limits(run) { const bag = goods(run).reduce((a, c) => a + (LOOT[c.type]?.bag || 0) * (c.n || 1), 0), full = bag / (run.stats.bagCap || 1); return { bag: run.trips > 0 && full >= run.trips * .7, stack: run.bestStack >= run.stats.stackMax, van: !!run.vanFull }; }

/** 结算一单 → sum。同一个 run 叫两次只算一次，第二次原样给回上次的 sum */
export function settle(save, run) {
  if (run.settled) return run.sum; if (run.plan.act || run.warOf) throw new Error('零号金库三幕和战书不结算，走 state.close');
  const d = save, { place, plan, no, ch, tier } = run, st = d.street, quit = run.quit, empty = !quit && !run.busted && (run.empty || isEmpty(run)), ok = !empty && won(run), lost0 = !ok && !empty, night = !!DECK.includes(run.night.kind) && !run.chainN, bank = place.kind === 'bank' && !plan.mini;
  const pages = tabs(d); run.settled = true; run.ok = ok; run.empty = empty; const from = st.show.length, load = goods(run), first = d.stat.runs === 0, last = st.snap, used = newly(d);

  // —— 1. 钱。失手留六成（狡兔三窟再多保几成）；同一副牌中途退出，每多退一次再打一次对折
  const groups = {}; for (const c of manifest(run)) { const g = (groups[c.type] ||= { type: c.type, name: c.name || LOOT[c.type]?.name || '', n: 0, value: 0 }); g.n += c.n || 1; g.value += c.value; }
  const { gross, lost, kept, net } = cargoPay(d,run,ok || empty), retained = net;
  const tricks = ok ? Math.min(Math.round(run.nearCash), Math.round(run.stuntCash || 0)) : 0, near = { n: run.nearMiss, v: ok ? Math.round(run.nearCash) - tricks : 0 }, stunt = { n: tricks ? run.stunts || 0 : 0, v: tricks }, B = BOUNTIES[run.night.bounty], job = { id: run.night.take ? run.night.bounty : null, ok: ok && run.night.take && !!run.jobOk, v: 0, text: run.night.take ? say(B?.name) || run.night.bounty : '' }; if (job.ok) job.v = run.night.pay;
  const extra = (run.whole?.lines || []).map(x => x.id === 'fine' ? { ...x, v:Math.round(x.v * net / (gross || 1)) } : x).filter((x) => x.v), over = (label, v, id = null) => v > 0 && extra.push({ id, label, v, over: true }); // over = 不在 gross 里、另外加的
  for (const x of perks(d, run, net, ok)) over(x.label, x.v, x.id);
  if (ok && run.chainN > 1) over(L(`连环劫第 ${run.chainN} 站`, `Heist Spree, Stop ${run.chainN}`), Math.round((CHAIN.bonus[run.chainN - 1] || 0) * run.par));
  if (ok && run.bigHome && BIGJOBS[plan.big] && !d.story.got[plan.big]) over(L('独家照片', 'Exclusive photo'), photoPay(BIGJOBS[plan.big].ch), 'photo');
  if (ok && plan.mini) over(L('街坊们凑的', 'From the Neighbors'), Math.round(FINALE.miniPay * run.par));
  const loan = run.kit.loan, returned = !quit && loan && (run.kitUse?.[loan]?.n > 0 || run.usedKit?.[loan]) ? ITEMS[loan].from[0] : null;
  const plus = () => net + near.v + stunt.v + job.v + extra.reduce((a, x) => a + (x.over ? x.v : 0), 0);
  const floor = first ? ECO.gift[ok ? 0 : 1] : !empty && !st.owe && openingPay(d,place) ? ECO.pocket : 0;
  if (floor && !quit) over(L('街坊们凑的红包', 'A little something from the neighbors'), Math.ceil(Math.max(0, floor - d.cash - plus()) / ECO.giftStep) * ECO.giftStep, 'gift');
  // 头一回还茶盘时，街坊把修两家店还差的钱凑齐。钱交给玩家，修不修仍由他选。
  if (ch === 1 && returned === 'tea' && !st.returned.tea) {
    const need = ['noodle','tea'].reduce((v,id) => v + (shopLv(d,id) || st.build.some((x) => x.id === id) ? 0 : SHOPS[id].price[0]),0);
    over(L('街坊凑的修理费','Neighbors’ repair fund'),need - d.cash - plus(),'gift');
  }
  const total = plus(), bill = [], cash = { before: d.cash, after: 0 }, owe = Math.min(st.owe, total); // 欠王婶的先从这一单里扣，扣不完下一单接着扣，钱不会变负
  if (owe) bill.push({ label:L('还王婶的欠款','Repayment to Auntie Wang'), v:-owe });
  d.cash += total - owe; d.earned += total; st.owe -= owe; const secs = Math.round(run.used + run.roadSecs), jack = ok && load.some((c) => c.type === 'trophy'), firstJack = jack && !d.places[place.id]?.jack; // 这家的镇店货头一回到手

  // —— 2. 地点、特殊地点的卡。牌的记忆（镇店货在哪间、断了哪处）只在换新牌时才记，不然同一副牌重发就变样了
  let best = false; const fresh = !quit && !empty;
  if (fresh && !plan.mini) { const p = (d.places[place.id] ||= { runs: 0, wins: 0, best: 0, jack: 0 }); p.runs++; if (ok) { p.wins++; best = p.best > 0 && total > p.best; p.best = Math.max(p.best, total); if (jack) p.jack++; } }
  if (fresh && bank && !plan.lamp) { if (run.hand.trophyRoom) d.hand.last[place.id] = run.hand.trophyRoom; if (run.chase.cut) d.hand.cut[place.id] = run.chase.cut; }
  const card0 = d.special.card; if (fresh && bank) onBankJob(d);
  if (!quit && place.kind === 'special') onSpecialEnd(d, place.id, ok, load.length);

  // —— 3. 老物件，凑齐一套就开一处特殊地点
  const had = sets(d), relic = closeNight(d, run, { ok, empty }); if (relic === 'home') { st.show.push({ k: 'relic', id: run.relic.id }); for (const id of sets(d)) if (!had.includes(id) && SETS[id]) { st.show.push({ k: 'set', id }); onSet(d, id); } }
  if (d.special.card && d.special.card !== card0) st.show.push({ k: 'special', id: d.special.card }); // 路牌上来了一张新的

  // —— 4. 主线、面馆、揭幕
  if (!quit) afterNight(d, run);
  // 借用只在确实用成后核销，失手也算。空手、退出不替玩家还东西。
  if (returned) { d.seen['got:' + loan] = 2; st.loan = null; st.returned[returned] = no; }
  if (relic === 'home') {
    const id = RELICS[run.relic.id].home;
    if (SHOPS[id] && shopLv(d,id) < repairLevel(id)) { st.loan = bigOf(id); st.show.push({ k:'opening', id }); }
  }
  if (!quit && first) { st.show.push({ k: 'box' }); if (d.look.gift === 1) { d.look.gift = 2; st.show.push({ k: 'gift', id: 'old' }); } }
  let folk = null; if (!quit) { // 就差修街、却连着几单没动工、手里的钱连最便宜的一处都修不起：街坊自己动手，不让人卡在这一章。修得起的留给玩家自己按下去（“下一步”会指到那张票根），一直不按才帮
    st.idle = returned || st.build.length || relic === 'home' ? 0 : st.idle + 1;
    // 先前借过却一直没修的铺子也算卡住，别等全章都走完才从第一家开始帮。
    const b = blocked(d), one = b?.street && !st.build.length ? cheapSite(d) : null, back = one?.startsWith('shop:') && st.returned[one.slice(5)], pending = back && shopLv(d,one.slice(5)) < repairLevel(one.slice(5)),
      at = one && ((pending && no - back >= ECO.help[1]) || (!b.beats && st.idle >= ECO.help[canBuy(d,one).ok ? 1 : 0])) ? one : null;
    if (at) { const [k, id] = at.split(':'); folk = at; st.idle = 0; st.build.push({ k, id, to: k === 'shop' ? shopLv(d, id) + 1 : 1, at: 0, on: no + 1 }); } // 说好下一单回来揭幕，就真的等下一单
  }
  landed(d, no);

  // —— 5. 统计
  const S = d.stat; if (quit) S.quits++; else { S.runs++; if (ok) S.wins++; else if (lost0) S.busts++; } S.secs += secs; S.bestStack = Math.max(S.bestStack, run.bestStack); S.hoops += run.hoops; S.boxes += run.boxes; S.near += run.nearMiss; S.jumps += run.jumped ? 1 : 0; S.trains += run.beatTrain ? 1 : 0; S.leaps += run.how === 'leap' ? 1 : 0; S.close += run.chase.close ? 1 : 0;
  if (ok) { for (const c of load) S.loot[c.type] = (S.loot[c.type] || 0) + (c.n || 1); S.art += run.perfectArt; S.jack += jack ? 1 : 0; S.bestHaul = Math.max(S.bestHaul, total); }
  if (fresh && !plan.mini) S.pay = [...S.pay, [ch, placeNo(place.id), tier, total, secs, ok ? luckOf(run, total - job.v - extra.reduce((a, x) => a + (x.id === 'gift' || x.id === 'photo' ? x.v : 0), 0)) : 0]].slice(-40); // 最后一格是手气，失手记 0（game/guess.js 估下一单用）

  if (!quit && !d.seen.finds && tabs(d).length === pages.length && (S.jack || Object.keys(d.relics.home).length) && !plan.hint && !plan.find && !plan.treat && !plan.big && !st.show.slice(from).some((x) => x.k === 'shop') && (!plan.beat || plan.beat === 'free') && !loan) d.seen.finds = no;
  // —— 6. 换新牌、手艺、连环劫、灯会、战书
  if (run.night || night) d.night.at = place.id; // 下回选单还停在这家
  if (quit && (night || plan.lamp)) d.night.quits++; if (fresh && night) { finish(d, { ok, card: run.night }); d.night.quits = 0; }
  if (!quit) count(d, run.moves); if (run.chainN) { if (fresh) finish(d, { ok, card: run.night }); chainDone(d, ok); }
  if (fresh && plan.lamp && !d.lamps[plan.lamp]) { const s = d.story, id = plan.lamp; if (ok && lampOk(id, run.tally, s.lampDim[id] || 0)) { d.lamps[id] = no; delete s.lampDim[id]; st.show.push({ k: 'lamp', id }); } else s.lampDim[id] = Math.min((s.lampDim[id] || 0) + 1, LAMP.dims); }
  const xp = quit ? null : addXp(d, gain(run)); if (!quit) st.bought = {};
  if (fresh && canWrite(run)) d.recent = [...d.recent, writeWar(run)].slice(-5);

  // —— 7. 摘要。小票、头版、街坊反应全读它，少一个字段不报错，只是少一条标题，所以 settle.test 逐个查
  const crew = Object.entries(run.crewN).sort((a, b) => b[1] - a[1]), K = run.kit, lines = Object.values(groups).sort((a, b) => b.value - a.value);
  const saved = load.filter(c => c.roof).length, dropped = run.spilled?.length || 0;
  const snap = st.snap = {
    no, place: place.id, ch, tier, kind: kindOf(run), lamp: plan.lamp || null, seed: run.seed, ok, busted: run.busted, quit, empty, secs, overT: run.overT, roadBust: lost0 && !quit && !run.busted,
    lines, bonus: extra, job, lost, net, gross, kept, retained, notes:run.notes, total, stars: run.stars, best, cash: { ...cash, after: d.cash }, rich: run.par ? +(gross / run.par).toFixed(3) : 0, // 比一般人多搬了几成。店和技能多赚的那份不算
    over:run.over, spilled:run.spilled.map(({type,n,value}) => ({type,n,value})), kitUse:run.kitUse, loan, road:K.road, tool2:K.tool2, tool3:K.tool3, lv:K.lv,
    returned, bill, xp, used, folk, full: limits(run), grabs: run.grabs, prev: last && !last.quit ? { pieces: last.pieces, total: last.total, lost: Math.round(last.lost || 0) } : null,
    ...(run.over && (saved || dropped) && { roof: { saved, dropped } }), pieces: load.length, left: run.left, vanFull: run.vanFull, trips: run.trips, boxes: run.boxes, perfectArt: run.perfectArt,
    carryMax: run.bestStack, fell: run.stackFell, swish: run.swish, sink: run.hoops, dodges: run.dodges, downs: run.downs, dive: run.how === 'leap', smashed: run.smashed, loud: run.loud, quietMax: run.quietMax,
    heavy: run.heavyN, crewItems: crew.reduce((a, c) => a + c[1], 0), crewTop: crew[0]?.[0] || null, jack: { got: jack, swapped: run.swapped, decoy: !!run.decoy },
    rolled: run.rolled, afterBell: run.afterBell, near: run.nearMiss, nearCash: near.v, stunts: stunt.n, stuntCash: stunt.v, firstJack, wrecks: run.wrecks, dent: run.armorLeft,
    event: run.night.hits && run.evOn !== false ? run.night.hint : null, /* 突发真发生过才算（插件写 evOn），铃早响了、没赶上的不登报 */ signs: K.road.length ? K.road : K.signs, kitName: K.name, seat: K.crew.find((c) => c.seat)?.id || null, stations: run.chainN,
    relic: relic === 'home' ? run.relic.id : null, heard: relic === 'heard' ? run.relic.id : null, part: ok && run.bigHome && plan.big !== 'fakecat' ? plan.big : null, ...(plan.mini && { mini: plan.mini, todo: run.tally?.todo || 0 }), /* 小活才有：哪一单、踩点还差几张 */ fake: ok && run.bigHome && plan.big === 'fakecat', head: say(run.night.head ?? BIGJOBS[plan.big]?.head ?? place.head),
  };
  d.out = null;
  return (run.sum = { ok, busted: run.busted, quit, empty, place: { id: place.id, name: place.name }, ch, tier, no, lines, extra, gross, lost, kept, retained, notes:run.notes, net, near, stunt, job, stars: run.stars, secs, total, owe, bill, xp, used, folk, cash: snap.cash, best, show: st.show.slice(from), snap });
}

/**
 * 开机时出门的记号还在：上一单中途关了网页。先调它，再进老街。返回 { kind, sum }，没有就是 null
 * 银行、特殊地点、大活：按两手空空退出算，牌给你留着，不罚钱。小活、零号金库、灯会、战书：只清记号，什么都不记
 * 连环劫还在：那一站算失手，到此为止。没有记号、连环劫还在 = 停在两站之间，由界面回到“不回家”那一页
 */
export function resumeOut(save) {
  const o = save.out; if (!o) return null; save.out = null; forget(save, o.had); const { kind = 'bank', place } = o.card;
  if (!isPlace(place) || !['bank', 'special', 'big', 'mini', 'zero', 'lamp', 'war'].includes(kind)) return { kind, sum: null }; // 坏数据：不记、不罚
  const p = placeOf(place); if (!DECK.includes(kind) || (p.kind === 'bank' && p.chapter > save.story.ch)) { if (o.chain) save.chain = null; return { kind, sum: null }; }
  const run = createRun(save, o.card, { take: !!o.card.take, chain: !!o.chain && !!save.chain }); run.quit = true; run.how = 'quit'; return { kind, sum: settle(save, run) };
}
