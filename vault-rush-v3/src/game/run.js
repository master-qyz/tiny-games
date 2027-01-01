// 一单的数据包 run：出发那一刻全部定死，银行、撤离、插件、结算共用同一个对象。纯函数，不写存档。
// 次序写死：地点 → 第几章 → planNight → 底子 → 口袋 → 票面 → 特殊地点今晚什么样 → 老物件 → 发牌 → 插件名单 → 时间 → 起始星。
// 场景和插件只许往标着“记”的字段里写，或者写自己申请的字段。
import { placeOf, banks, BORROW } from '../data/places.js';
import { ITEMS, SCHOOLS } from '../data/kit.js';
import { EVENTS } from '../data/deals.js';
import { TIER_RULES } from '../data/chapters.js';
import { STORY } from '../data/tune.js';
import { fair, fairGear, notesOf, openingPay, par } from './eco.js';
import { fix, crewList, signs, schools, toolOf, kitName, shellOf, modList } from './kit.js';
import { canOver } from './slots.js';
import { stats } from './stats.js';
import { layoutOf } from './layout.js';
import { build } from './deal.js';
import { tonight } from './relics.js';
import { planNight, firstCard } from './story.js';
import { nightOf } from './special.js';
import { mend, tempKit } from './chain.js';
import { lesson } from './skills.js';
import { warBase } from './war.js';

const CARD = { id: '', place: 'corner', kind: 'bank', tier: 1, manifest: 'plain', seed: 1, hint: null, hits: false, bounty: null, pay: 0, shadow: null, badge: null, script: null, head: null };
/** 零号金库和小活用哪张地图；null = 不进银行，直接上路 */
const mapOf = (p, plan) => (plan.act ? [null, 'zero1', 'zero2', null][plan.act] : plan.mini ? { mini1: null, mini2: 'zero1', mini3: 'drill' }[plan.mini] ?? null : p.id);
/** force 里的章和底子：不动真存档，拿一份影子去算。战书整份换成标准底子，两边各升了多少都不算 */
const shadow = (d, f, p) => { if (f.war?.place) return warBase(f.war); const ch = f.ch ?? d.story.ch, g = f.gear; return { ...d, story: { ...d.story, ch }, gear: !g ? d.gear : g === 'fair' ? (f.ch ? fairGear(ch) : fair(p)) : { ...d.gear, ...g } }; };

/** 发牌之前的一切。createRun 和 previewHand 走同一段，保证“先翻开看”和真打的是同一副牌 */
function front(save, card0, { kit = null, chain = false, force = null } = {}) {
  const f = force || {}, card = { ...CARD, ...(card0 || firstCard(save)) }, place = placeOf(card.place), d = force ? shadow(save, f, place) : save, sc = card.script || {};
  const ch = d.story.ch, plan = { ...planNight(d, place.id, card.seed, { card, tier: f.tier }), ...sc.plan, ...f.plan }, tier = plan.tier;
  const base = fix(d, kit || d.kit.sets[d.kit.cur], { forbid: plan.forbid || [], force: !!f.kit }), temp = chain ? tempKit(d).filter((id) => !base.items.includes(id)) : [], bag = temp.length ? fix(d, { ...base, items: [...temp.slice().reverse(), ...base.items] }, { force:true, forbid:plan.forbid }) : base, learn = lesson(d, plan); if (learn) bag.skills = [...bag.skills, learn]; // 三选一新抽到的优先带上，原来的三套不动；今晚开场说“学会了”的那招，当晚就能用，存档等结算时写
  const st = stats(d, bag);
  const sp = place.kind === 'special' ? nightOf(place.id, d, card.seed, f.night || f.butler || f.first !== undefined ? { ...(f.night && { night: f.night }), ...(f.butler && { butler: true }), ...(f.first !== undefined && { first: f.first }) } : null) : null;
  if (sp) { plan.fat = sp.fat || []; plan.thin = sp.thin || []; plan.spot = sp.spot; } // spot：今晚镇店货摆哪
  const r = f.relic ? { night: 1, ...(typeof f.relic === 'string' ? { id: f.relic } : f.relic) } : f.relic === null ? null : tonight(d, place, plan, { chain }), map = mapOf(place, plan);
  const start = f.tier || f.war ? 0 : openingPay(d,place), notes = notesOf(ch, start);
  const request = [map, { notes, opening:start ? d.stat.runs + 1 : 0, layout: layoutOf(d, map, card.seed, plan, f), plan, seed: card.seed, night: card.manifest || 'plain', last: d.hand.last[place.id] ?? null, lastCut: d.hand.cut[place.id] ?? null, relic: r?.hint ? null : r?.id ?? null, tier, slots: st.vanSlots }];
  return { d, card, place, ch, tier, plan, bag, temp, st, sp, start, notes, relic: r && { ...r, state: 'hint' }, map, request };
}
/** 今晚这张卡发出来是什么牌：黑客翻牌、看委托做不做得到、战书用。opt 和 createRun 的一样 */
export const handRequest = (save, card, opt) => front(save, card, opt).request;
export const previewHand = (save, card, opt) => build(...handRequest(save, card, opt));

/**
 * card 为空 = 新档第一单。opt：
 *   take 接了委托（点灯那种卡自带的条件，不用接就算）    kit 指定口袋（不给 = 正在用的那套）    chain 连环劫的一站
 *   force 调试、机器人、战书用：{ ch, gear:'fair'|{ cargo:2 }, tier, plan:{ … }, kit:true 不问拥有没有, night butler first 特殊地点今晚, relic:'pot'|{ id, night }|null, war }
 */
export function createRun(save, card0, opt = {}, ready = null) {
  const { d, card, place, ch, tier, plan, bag, temp, st, sp, start, notes, relic, map, request } = front(save, card0, opt), last = banks()[Math.min(ch, 6) - 1], chainN = opt.chain ? d.chain?.n || 2 : 0, dent = d.street.snap?.dent ?? 1;
  // 翻卡后换过口袋、章节或计划，就按最新的条件重新发。只有这一单能接走预发的货单。
  const hand = ready?.hand && ready.key === JSON.stringify(request) ? ready.hand : build(...request);
  const kit = { items: bag.items, crew: crewList(bag, d), signs: signs(bag), tool: toolOf(bag), tool2: toolOf(bag,1), tool3: toolOf(bag,2), road: schools(bag), loan: bag.items.includes(d.street.loan) ? d.street.loan : null,
    lv: Object.fromEntries(bag.items.map((id) => [id,opt.force?.lv?.[id] ?? (opt.force?.kit ? opt.kit?.lv?.[id] : null) ?? (d.street.shops[ITEMS[id].from[0]] || 1)])), name: kitName(d), shell: shellOf(bag), temp, has: Object.fromEntries(bag.items.map((id) => [id, true])) };
  const time = plan.time ?? place.time + st.timeBonus + (plan.ease || 0) * STORY.easeQuiet;
  const run = {
    no: save.stat.runs + 1, seed: card.seed, place, map, rank: place.kind === 'special' ? Math.min(Math.max(ch - 1, place.rank), 5) : place.rank, skin: place.skin, route: plan.mini === 'mini1' ? BORROW : place.route,
    ch, tier, plan, notes, par: plan.mini ? par(last, 1, ch) : start || par(place, tier, ch), night: { ...card, take: !!card.bounty && (!!opt.take || card.kind === 'lamp') }, sp, hand, kit, relic, mods: null, stats: st, time, quiet0: time, stars0: Math.min(5, place.stars),
    // —— 银行里记
    over: !opt.force?.war && canOver(ch, place, kit.items, card, plan, opt.force?.over), kitUse: {}, cargo: [], spilled: [], count: {}, seized: 0, overT: 0, alarmAt: null, alarmBy: null, stars: 0,
    grabs: 0, hearts: 0, boxes: 0, smashed: 0, hoops: 0, bestStack: 0, perfectArt: 0, trips: 0, loud: 0, afterBell: 0,
    moves: { scoop: 0, stack: 0, hoop: 0, box: 0, push: 0 },
    rooms: { opened: 0, by: {}, locks: 0, drilled: 0, keyUsed: 0, kicked: 0 }, drills: 1, clear: 0, left: 0, used: 0, tally: null, jobOk: null, miniOk: null,
    chase: { cut: null, spot: null, took: false, clock: false, bellAt: null, secs: null, takeSecs: null, loadSecs: null, home: false, q: null, shield: 0, flash: 0, grabs: 0, near: null, close: false, how: null, van: 0, treasure: 0 },
    stackFell: 0, swish: 0, dodges: 0, downs: 0, heavyN: 0, crewN: {}, quietMax: 0, vanFull: false, swapped: 0, decoy: 0, rolled: 0,
    whole: null, stuck: null, busted: false, quit: false, empty: false, how: null,
    // —— 路上记
    chainN, armor0: chainN > 1 ? mend(dent) : 1, warOf: opt.force?.war ?? card.script?.war ?? null, bigHome: false, keep: null, settled: false, ok: null, sum: null,
    lost: 0, nearMiss: 0, nearCash: 0, wrecks: 0, armorLeft: 1, jumped: false, beatTrain: false, escaped: false, roadSecs: 0,
  };
  run.mods = modIds(run, modList(bag)); return run;
}

/** 这一单要装哪些插件。list = 口袋给的 { heist, escape }。没写文件的由 modlist.js 处理：老物件退到 relic/any，别的跳过（调试时控制台提一句） */
export function modIds(run, list = { heist: [], escape: [] }) {
  const { plan, place, night, relic } = run, ev = night.hint && night.hits ? night.hint : null, road = [...new Set((run.kit.road || []).map((c) => 'road/' + SCHOOLS[c].sign))], h = ['skill/count', 'kit/flash', ...list.heist], e = [];
  if (plan.act || plan.mini) { // 零号金库、小活：不装探图、追逐、突发、委托
    if (plan.act === 3) e.push(...road, 'big/catpaw'); else if (plan.mini === 'mini1') e.push(...road, 'big/borrow');
    const own = plan.act === 1 || plan.act === 2 ? 'finale/base' : { mini2: 'finale/scout', mini3: 'finale/drill' }[plan.mini]; return { heist: own ? [...new Set([own, ...h])] : [], escape: e };
  }
  h.push('rooms', 'chase'); if (place.kind === 'bank' && !plan.big) h.push('big/base'); // 猫头门平时也在；大活那晚的插件自己带着门
  if (place.kind === 'special') h.push('place/' + place.id);
  else h.push(...plan.on.filter((id) => (TIER_RULES[place.id] || []).includes(id)).map((id) => 'tier/' + id));
  if (ev && EVENTS[ev]?.at === 'heist') h.push('night/' + ev); if (night.take) h.push('night/bounty');
  if (relic && !relic.hint) { h.push('relic/' + relic.id); e.push('road/relic'); } if (plan.big) h.push('big/' + plan.big); if (plan.fixed === 'first') h.push('coach/first'); if (plan.lamp) h.push('finale/tally');
  e.push(...list.escape); if (ev && EVENTS[ev]?.at === 'escape') e.push('night/' + ev); if (plan.big) e.push('big/onroof'); // 车顶一次只绑一件：老物件和大活不同晚
  return { heist: [...new Set(h)], escape: [...new Set(e)] };
}
