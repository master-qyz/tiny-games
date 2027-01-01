// 主线编排：今晚教什么、放什么、第几档、有哪几张卡、大活到没到、进没进下一章。纯函数，次序表在 data/chapters.js，数字在 tune/story.js。
// 规矩按“见过”往下走，不按“赢过”：失手也算教过，下一单教下一条；中途退出、空车走不算。大活例外，没到手就一直在。
// save.story.seen 的键：规矩用 plan.beat 原样（'cover' 'corner.tier2' 'savings.bank'）；自由夜 '地点.free1'；小新鲜 'ev.rain'；第一次能用的道具 'new.wok'。值是第几单
import { L } from '../i18n.js';
import { banks, placeOf, placeNo } from '../data/places.js';
import { CHAPTERS, TREATS, QUOTA, TIER_RULES, BEATS, AGAIN, fits } from '../data/chapters.js';
import { BIGJOBS } from '../data/bigjobs.js';
import { MINIS, MINI_IDS, GATES, GATE_IDS } from '../data/finale.js';
import { LAMPS, LAMP_IDS } from '../data/lamps.js';
import { OK, EVENTS, BOUNTIES, NOT_AT, NOT_WITH } from '../data/deals.js';
import { RELICS, RELIC_IDS } from '../data/street.js';
import { SPECIALS } from '../data/special.js';
import { ready } from '../data/ready.js';
import { KIT, LAMP, STORY } from '../data/tune.js';
import { build, makeRng, nightsOf } from './deal.js';
import { colors, owned } from './kit.js';
import { shopLv, sites, delivery } from './progress.js';
import { ready as mastered, learn } from './skills.js';
export { script } from './storyScript.js';

const ONCE = ['cover', 'alarm', 'relic', 'kick', 'cut', 'locks', 'fakecat'], RULES = ONCE.slice(0, 6); // 全游戏只教一次的；其中一直生效的
const HOME = Object.fromEntries(CHAPTERS.flatMap((c) => c.beats.filter((b) => ONCE.includes(b)).map((b) => [b, c])));           // 哪一章、哪家教
const chNo = (save) => Math.min(Math.max(save.story.ch | 0, 1), 7), chap = (save) => CHAPTERS[chNo(save) - 1], bigOf = (ch) => Object.keys(BIGJOBS).find((id) => BIGJOBS[id].ch === ch) || null;
const live = (place, b) => ready('beat', `${place}.${b}`), opened = (id) => placeOf(id).chapter === 1 || ready('place', id);
const dice = (save, salt) => makeRng((save.seed ^ Math.imul(save.night.no * 16 + salt + 1, 0x9e3779b1)) >>> 0);
const key = (place, b) => (ONCE.includes(b) ? b : `${place}.${b}`);

// ---------- 走到哪一步 ----------
/** 这家最高能到第几档：没做好的档位当不存在 */
const tierCap = (place) => (!live(place, 'tier2') ? 1 : live(place, 'tier3') ? 3 : 2);
/** 这一章的步子（不含大活）：[{ b, key }]。没做好的跳过；自由夜按第几个记名 */
function steps(ch) {
  const c = CHAPTERS[ch - 1]; if (!opened(c.place)) return []; let free = 0;
  return c.beats.filter((b) => b !== 'big').map((b) => ({ b, key: b === 'free' ? `${c.place}.free${++free}` : key(c.place, b) }))
    .filter(({ b }) => b === 'bank' || b === 'free' || (b === 'tier3' ? tierCap(c.place) === 3 : live(c.place, b) && (b !== 'fakecat' || ready('big', 'fakecat'))));
}
// 找失物这一步只认到家。押后面的课，失手不跳号。旧存档里到过家的不重找。
// 已经有两家新店的章，第三档留给回来接老单。大活只带玩家学过的那一档。
const later = (p) => ['corner','jewel','central'].includes(p);
const left = (save) => { const ch = chNo(save); return ch > 6 ? [] : steps(ch).filter(({ b }) => !(b === 'tier3' && later(chap(save).place))).filter(({ b,key }) => RELICS[b] ? !save.relics.home[b] && ready('relic',b) : !save.story.seen[key]); };
const repairs = (save) => save.story.ch === 1 ? ['noodle','tea'].filter((id) => !shopLv(save,id)).length : 0;
const debut = (d) => d.street.loan && !d.story.seen['new.' + d.street.loan];
/** 存档是调试拼出来的（上一章的大活没拿到，人却在这一章；或者一单没打就站在别家银行里）：当全教过，不排课 */
const staged = (save, place) => (save.story.ch > 1 && !save.story.got[bigOf(Math.min(save.story.ch, 7) - 1)]) || (!save.stat.runs && place !== 'corner');
/** 去过的小新鲜一共几样。手艺学会了就算 */
const shown = (save) => TREATS.filter(({ id }) => save.story.seen[id] || (id.startsWith('skill.') && save.skill.has.includes(id.slice(6)))).length;
/** 今晚第一次能用的道具、伙计 */
const fresh = (save) => { const o = owned(save); return [...o.items, ...o.crew].filter((id) => id !== 'rabbit' && !save.story.seen['new.' + id]); };

// ---------- 今晚 ----------
/**
 * 今晚怎么打，出发前调一次，结果存进 run.plan，同一晚重进不变。o = { card 选中的那张, tier 硬指定第几档 }（调试、战书：当全教过）
 * 返回的每个字段：
 *   place tier 1|2|3        beat 今晚正式教的那条 | 'free' 本章银行没有新规矩的一晚 | null 老银行、特殊地点、大活
 *   treat 第一次出的小新鲜  on 教过、今晚生效的规矩全集（档位规矩也在里面）
 *   fixed 'first'|null      信用社第一单固定牌      locks 几扇锁门           cuts 断不断路   cutAt 指定断哪处
 *   badOk ''|'W'|'WE'|'WEM' 能出哪几种坏牌  must 一定要发到的那张坏牌 | null   jackOff 没有镇店货   jackAt 指定镇店货在哪间
 *   big 大活 id | 'fakecat'  ease 放宽几次  act 零号金库第几幕  mini 'mini1'… 小活  lamp 灯 id
 *   allow { lists, events, jobs } 卡上允许出的     say 开场那句 [中,英]     fat thin 特殊地点哪几间多、哪几间少
 *   time 直接指定安静几秒   guards 直接指定第一波几个   forbid 今晚带不了的道具 id
 */
export function planNight(save, place, seed, { card = null, tier } = {}) {
  const p = placeOf(place), kind = card?.kind || (p.kind === 'special' ? 'special' : p.kind === 'finale' ? 'zero' : 'bank'), sc = card?.script || {}, s = save.story, corner = p.id === 'corner', bank = p.kind === 'bank';
  const first = corner && save.stat.runs === 0 && kind === 'bank' && (card?.id ?? 'first') === 'first', all = tier != null || staged(save, p.id), big = kind === 'big' ? bigOf(p.chapter) : null;
  const quiet = delivery(save), mine = bank && kind === 'bank' && !all && s.ch <= 6 && p.id === chap(save).place, step = mine ? (quiet || save.street.loan && (s.ch > 1 && debut(save) || RELICS[left(save)[0]?.b]) ? { b:'free' } : left(save)[0] || { b:'free' }) : null,
    find = RELICS[step?.b] ? step.b : !quiet && !all && bank && kind === 'bank' && !save.street.loan && (!step || step.b === 'free') ? RELIC_IDS.find((id) => (RELICS[id].home === 'plaza' || s.ch > p.chapter) && RELICS[id].from === p.id && ready('relic',id) && !save.relics.home[id]) || null : null, hint = step?.b === 'relic' ? 'pot' : step?.b === 'call' ? 'parrot' : null,
    beat = !step ? null : find || ['free','wok','tray'].includes(step.b) ? 'free' : step.key, up = step?.b === 'tier2' ? 2 : step?.b === 'tier3' ? 3 : 1;
  const t = !bank ? 1 : tierOk(tier) ?? Math.max(up, tierOk(card?.tier) ?? (kind === 'big' ? later(p.id) && !s.seen[p.id + '.tier3'] ? 2 : tierCap(p.id) : mine ? Math.max(up, s.seen[p.id + '.tier3'] ? 3 : s.seen[p.id + '.tier2'] ? 2 : 1) : oldTier(save, p.id)));
  const knows = (id) => all || (live(HOME[id].place, id) && (!!s.seen[id] || beat === id || HOME[id].n < s.ch)), on = !bank ? [] : [...RULES.filter((id) => !(corner && (id === 'cut' || id === 'locks')) && knows(id)), ...TIER_RULES[p.id].slice(0, t - 1)];
  const haul = big || (beat === 'fakecat' ? beat : null), mini = kind === 'mini' ? (MINIS[sc.mini] ? sc.mini : 'mini1') : null, plan = {
    place: p.id, tier: t, beat, find, hint, practice: ['wok','tray'].includes(step?.b) ? step.b : null, treat: null, on, fixed: first ? 'first' : null, locks: on.includes('locks') ? 2 : 0, cuts: p.kind === 'special' || on.includes('cut'), cutAt: kind === 'special' && !save.special.done[p.id] ? 'front' : LAMPS[sc.lamp]?.cutAt || null,
    badOk: '', must: null, jackOff: first || !!big, jackAt: beat === 'alarm' ? 'B' : null, big: haul, ease: haul ? Math.min(s.ease[haul] || 0, STORY.easeMax) : 0,
    act: kind === 'zero' ? tierOk(sc.act) ?? Math.min(s.finale.act || 1, 3) : 0, mini, lamp: kind === 'lamp' ? sc.lamp || null : null, allow: { lists: ['plain'], events: [], jobs: [] },
    say: big ? (s.ease[big] ? AGAIN : BIGJOBS[big].say) : kind === 'mini' ? MINIS[mini].say : BEATS[beat] || null, fat: [], thin: [], time: first ? STORY.first.quiet : null, guards: first ? STORY.first.guards : null, forbid: kind === 'zero' || mini === 'mini1' ? ['roadster', 'trailer'] : [],
  };
  if (!bank || big || quiet) return plan; // 特殊地点、小活、零号金库没有牌；大活那晚没有坏牌、突发、委托
  // 坏牌、货单、突发、委托：出过的，加上今晚第一次的这一样
  const had = (pre) => TREATS.filter((x) => x.id.startsWith(pre) && ready('treat', x.id) && fits(x, p.id) && (all || s.seen[x.id])).map((x) => x.id.slice(pre.length)), canEv = (e) => !NOT_AT[e]?.includes(p.id) && !NOT_WITH[e]?.some((r) => on.includes(r));
  plan.badOk = had('bad.').join(''); plan.allow = { lists: all ? nightsOf(p.id) : [...new Set(['plain', ...had('list.') ])].filter((x) => x === 'plain' || okList(p.id, x)), events: had('ev.').filter(canEv), jobs: had('job.') };
  if (kind === 'bank' && later(p.id) && !all && s.ch > p.chapter && t === 3 && !s.seen[p.id + '.tier3']) { plan.beat = p.id + '.tier3'; plan.say = BEATS[plan.beat]; return plan; }
  if (kind !== 'bank' || all || first || s.ch === 1 || find || debut(save) || (beat && beat !== 'free') || (shown(save) >= QUOTA[Math.min(s.ch, 6) - 1] && fresh(save).length)) return plan;
  /** 这样今晚放不放得进来。坏牌要真的发得到才算，发不到就先放后面的 */
  const can = (x) => {
    const [pre, id] = x.id.split('.'); if (s.seen[x.id] || !ready('treat', x.id) || x.ch > s.ch || !fits(x, p.id) || (x.after && !on.includes(x.after))) return false;
    if (pre === 'list') return okList(p.id, id); if (pre === 'ev') return !!EVENTS[id] && canEv(id); if (pre === 'job') return !!BOUNTIES[id]; if (pre === 'skill') return mastered(save, id);
    return build(p.id, { plan: { ...plan, badOk: plan.badOk + id, must: id }, seed, night: card?.manifest || 'plain', last: save.hand.last[p.id] ?? null, tier: t }).rooms.some((r) => r.card === id);
  };
  const x = TREATS.find(can); if (!x) return plan; const [pre, id] = x.id.split('.'); plan.treat = x.id;
  if (pre === 'bad') { plan.badOk += id; plan.must = id; } else if (pre !== 'skill') plan.allow[{ list: 'lists', ev: 'events', job: 'jobs' }[pre]].push(id); return plan;
}
const tierOk = (t) => ([1, 2, 3].includes(t) ? t : null); // 存档里的卡可能是坏的
const okList = (place, m) => OK[place].includes(m) && nightsOf(place).includes(m);
/** 老银行今晚第几档：二、三档里抽，看是第几副牌，重进不变 */
const oldTier = (save, place) => later(place) && !save.story.seen[place + '.tier3'] ? (save.story.ch > placeOf(place).chapter && !delivery(save) && !debut(save) && !RELIC_IDS.some((id) => RELICS[id].from === place && !save.relics.home[id] && ready('relic',id)) ? tierCap(place) : 2) : debut(save) ? 2 : Math.min(tierCap(place), dice(save, 1 + placeOf(place).chapter)() < STORY.oldTier3 ? 3 : 2);

// ---------- 打完 ----------
/** 小活、零号金库不走 night.finish，做完一样，今晚的卡要重抽，不然还是那几张旧的。第几副牌不变，老银行那张还是它 */
const redeal = (save) => { save.night.cards = null; };
/** 这样小新鲜今晚真的碰上了没有：卡上没写、牌里没发到的不算，下回再来 */
export const onCard = (c, id) => { const [pre, x] = id.split('.'); return pre === 'list' ? c.manifest === x : pre === 'ev' ? c.hint === x && !!c.hits : pre === 'job' ? c.bounty === x : true; };
const met = (run, id) => id.startsWith('bad.') ? !!run.hand?.rooms?.some((r) => r.card === id.slice(4)) : onCard(run.night || {}, id);
/** 结算时调一次：教过的记进 seen；大活到手就进下一章。→ { chapterDone, bigDone, opened:[地点 id], next:[中,英] } */
export function afterNight(save, run) {
  const s = save.story, out = { chapterDone: false, bigDone: false, opened: [], next: null }, p = run.plan, big = p.big, mark = (id) => { s.seen[id] ??= run.no; }; if (run.quit) return out;
  if (!run.empty) {
    if (run.kit?.loan) mark('new.' + run.kit.loan);
    if (p.practice && (run.kit?.items.includes(p.practice) || save.street.shops[p.practice === 'wok' ? 'noodle' : 'tea'])) mark('corner.' + p.practice);
    if (p.beat === 'free') { const n = left(save)[0]; if (n?.b === 'free') mark(n.key); } else if (p.beat && (p.beat !== 'fakecat' || (run.ok && run.bigHome))) mark(p.beat); // 那只假的没拖回来，下回还排这一晚
    if (p.treat && met(run, p.treat)) { mark(p.treat); if (p.treat.startsWith('skill.')) learn(save, p.treat.slice(6)); }
    if (run.place.kind === 'bank') for (const id of fresh(save)) mark('new.' + id);
  }
  if (p.mini) for (const id of run.tally?.shots || []) if (GATES[id] && !s.finale.shots.includes(id)) s.finale.shots.push(id); // 踩点拍到的都留着，没拍齐、被按住也留
  if (p.mini && run.ok) { // 小活：三单做齐，零号金库的卡就来了
    const f = s.finale; if (!f.minis.includes(p.mini)) f.minis.push(p.mini); if (!minisLeft(save).length) f.act = Math.max(f.act, 1); redeal(save);
  }
  if (big === 'fakecat' && run.ok) { if (run.bigHome) { delete s.ease[big]; save.street.show.push({ k: 'fake' }); } } else if (big && run.ok && run.bigHome) {
    const w = BIGJOBS[big]; s.got[big] = run.no; delete s.ease[big]; if (!s.staff.includes(w.staff)) s.staff.push(w.staff); save.street.show.push({ k: 'part', id: big }); out.bigDone = true;
    if (s.ch === w.ch) { s.ch++; save.street.show.push({ k: 'chapter', ch: s.ch }); out.chapterDone = true; out.opened.push(CHAPTERS[s.ch - 1].place); }
  } else if (big && !run.ok && !run.empty) s.ease[big] = Math.min((s.ease[big] || 0) + 1, STORY.easeMax); // 放弃（空车开走）不算失手；得手了但没带上那一件，也不算
  out.next = chapterOf(save).say; return out;
}
/**
 * 零号金库打完一幕（不走结算）：过了进下一幕；没过多记一次、多来一位街坊。stuck = 卡在哪一关（GATES 的 id），不给就按最慢的算
 * 来的是卡住那关的店主，不看他店几级；那关已经有人了，就给这一幕里最慢的下一关。→ 新来帮忙的是哪一关 | null（第三幕没有关口，多一发礼花，看 fails[2]）
 */
export function actDone(save, act, ok, stuck = null) {
  const f = save.story.finale; if (ok) { f.act = act + 1; redeal(save); return null; } f.fails[act - 1]++;
  const way = gateState(save, save.kit.sets[save.kit.cur]), bare = (id) => way[id] === 'slow'; // 带对了道具、店主本来就会来的那几关，再请人也帮不上：先请还得用笨办法的
  const free = GATE_IDS.filter((id) => GATES[id].act === act && !f.friends[id]).sort((a, b) => bare(b) - bare(a) || GATES[b].slow - GATES[a].slow), who = free.includes(stuck) && (bare(stuck) || !bare(free[0])) ? stuck : free[0] || null; if (who) f.friends[who] = true; return who;
}
/** 金猫回到家、第四幕演完：结局。家里那段（street/show/homecoming.js）演完叫一次，叫两次也一样 */
export function cameHome(save) { const s = save.story; if (s.ended) return; s.home = Math.max(1, save.stat.runs); s.ended = true; s.ch = 8; redeal(save); }

// ---------- 今晚有哪几张卡 ----------
const minisLeft = (save) => MINI_IDS.filter((id) => live('zero', id) && !save.story.finale.minis.includes(id));
/** 老银行去哪家：不连着去同一家；多半专挑还有老物件没搬完的 */
function oldBank(save, list) {
  const r = dice(save, 0), last = save.street.snap?.place, pool = list.length > 1 ? list.filter((p) => p.id !== last) : list, rich = pool.filter((p) => RELIC_IDS.some((id) => RELICS[id].from === p.id && !save.relics.home[id] && ready('relic', id)));
  return r.pick(rich.length && r() < STORY.oldRelic ? rich : pool).id;
}
/** 上回的特殊地点歇业，沿着账本找最近的银行。小活和零号金库照旧。 */
export function backBank(d, cards) {
  const last = d.night.at || d.street.snap?.place;
  if (!Object.hasOwn(SPECIALS, last) || cards.some((c) => c.place === last || c.kind === 'mini' || c.kind === 'zero')) return null;
  const six = banks(); for (let i = d.stat.pay.length - 1; i >= 0; i--) { const b = six[d.stat.pay[i][1]]; if (b && b.chapter <= d.story.ch && opened(b.id)) return b.id; }
  return null;
}
/**
 * 今晚有哪几张卡（最多 3 张）：[{ place, kind:'new'|'old'|'special'|'big'|'mini'|'zero', tier, big?, script? }]。点灯那张由灯会自己拿 lampRun
 * 第一章只有信用社，货单出来以前就一张卡，不摆没得选的选择；大活就绪时占“新银行”那张；结局以后两张从六家里抽
 */
export function offer(save) {
  const out = deal(save), at = backBank(save, out) || save.night.at, open = banks().some((p) => p.id === at && p.chapter <= Math.min(save.story.ch, 6) && opened(at));
  // 上回去的那家老在，接着去、换一家都由玩家定。交货夜只有一张卡，那晚照旧。排在最后，别的卡种子不变
  if (open && !delivery(save) && !out.some((o) => o.place === at)) out.push({ place: at, kind: 'old', tier: planNight(save, at, 1, { card: { kind: 'bank' } }).tier });
  return out;
}
function deal(save) {
  // 首访连着失手，留着原卡和种子，先插一晚主线。零号金库的小活不记在 pay 里。
  const last = save.stat.pay.slice(-STORY.repeat), rest = save.story.ch < 7 && save.special.card && !save.special.done[save.special.card] && last.length === STORY.repeat && last.every((x) => x[1] === placeNo(save.special.card));
  const s = save.story, open = banks().filter((p) => p.chapter <= Math.min(s.ch, 6) && opened(p.id)), now = open.at(-1), out = [], sp = save.special.card, extra = !rest && !debut(save) && (!save.special.done[sp] || !left(save).length || s.ch >= 7) && (sp !== 'casino' || save.special.done.casino || (save.relics.home.chair && save.relics.home.cannon && !save.street.loan)) && SPECIALS[sp]?.live && ready('place', sp) ? { place: sp, kind: 'special', tier: 1, seed: save.special.seed } : null;
  const card = (id, kind) => ({ place: id, kind, tier: planNight(save, id, 1, { card: { kind: 'bank' } }).tier });
  if (delivery(save)) return [card(now.id,'new')];
  if (s.ended || s.ch > 7) { const pool = dice(save, 0).shuffle(open.map((p) => p.id)), missing = RELIC_IDS.find((id) => !save.relics.home[id] && ready('relic',id) && pool.includes(RELICS[id].from)), a = missing ? RELICS[missing].from : pool[0], b = pool.find((p) => p !== a) || a; out.push(card(a, 'old')); if (b !== a) out.push(card(b, 'old')); return extra ? [...out, extra] : out; }
  if (s.ch === 7 && opened('zero') && !garageLeft(save)) {
    const m = minisLeft(save); for (const id of m) out.push({ place: 'zero', kind: 'mini', tier: 1, script: { mini: id } });
    if (!m.length && live('zero', 'act1')) out.push({ place: 'zero', kind: 'zero', tier: 1, script: { act: Math.min(Math.max(s.finale.act, 1), 3) } });
    if (out.length) { if (extra && out.length < 3) out.push(extra); if (out.length < 3) out.push(card(oldBank(save, open), 'old')); return out; }
  }
  const big = bigReady(save); if (big) out.push({ place: BIGJOBS[big].place, kind: 'big', tier: later(BIGJOBS[big].place) && !s.seen[BIGJOBS[big].place + '.tier3'] ? 2 : tierCap(BIGJOBS[big].place), big }); else out.push(card(now.id, 'new'));
  // 第一次借用、寻找失物和第一次去新银行的夜晚，别再同时推荐旧银行的新牌。
  const step = left(save)[0]?.b;
  if (open.length > 1) { if (!debut(save) && !RELICS[step] && !['bank','tier2','tier3','fakecat'].includes(step)) out.push(card(oldBank(save, open.slice(0, -1)), 'old')); } else if (big || s.ch > 1 && (save.stat.runs >= STORY.pickFrom || (s.ch > 1 ? nightsOf('corner').length > 1 : s.seen['list.payday'] || planNight(save, 'corner', 1, { card: { kind: 'bank' } }).treat === 'list.payday'))) out.push(card('corner', 'old')); // 只有一家银行：货单出过以后才摆两张
  return extra ? [...out, extra] : out;
}
/** 新档第一单那张固定的卡 */
export const firstCard = (save) => ({ id: 'first', place: 'corner', kind: 'bank', tier: 1, manifest: 'plain', seed: (save.seed >>> 0) % 2 ** 28 || 1, hint: null, hits: false, bounty: null, pay: 0, shadow: null, badge: null, script: null });

// ---------- 还差什么 ----------
/** 第七章：车库还差几级（二级才有拖车钩） */
const garageLeft = (save) => Math.max(0, (chap(save).garage || 0) - shopLv(save, 'garage'));
/** 大活能打了没有：哪一件 | null。本章规矩都出过，街也修够 */
export const bigReady = (save) => { const ch = chNo(save), id = bigOf(ch); return id && ready('big', id) && opened(BIGJOBS[id].place) && !save.story.got[id] && !repairs(save) && !delivery(save) && !debut(save) && !left(save).length && sites(save) >= CHAPTERS[ch - 1].need ? id : null; };
/** 还差什么才能打大活（第七章：才能去零号金库）：{ street 还差几处, beats 还差几单, garage 车库还差几级 } | null 什么都不差 */
export function blocked(save) {
  if (save.story.ended || save.story.ch > 7) return null; const ch = chNo(save), o = { street: Math.max(repairs(save), CHAPTERS[ch - 1].need - sites(save)), beats: ch === 7 ? minisLeft(save).length : left(save).length, garage: garageLeft(save) }; return o.street || o.beats || o.garage ? o : null;
}
const NUM = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'], many = (n, one) => `${NUM[n] || n} more ${one}${n === 1 ? '' : 's'}`;
/** 老街上那块进度：{ n, name:[中,英], need, streetLeft, beatsLeft, say:[中,英] } */
export function chapterOf(save) {
  const n = chNo(save), c = CHAPTERS[n - 1], b = blocked(save), out = { n, name: c.name, need: c.need, streetLeft: b?.street || 0, beatsLeft: b?.beats || 0 }, say = (zh, en) => ({ ...out, say: [zh, en] });
  if (save.story.ended || save.story.ch > 7) return say('金猫回家了，店都开着', 'The cat is home. The shops are open.');
  if (!opened(c.place)) return { ...say('下一家银行还在踩点，先把老街修起来', "Still casing the next bank. Fix up the street for now."), need: 0, streetLeft: 0, beatsLeft: 0 }; // 这一章的地方还没做好：别答应“修够了就有人带图纸来”
  if (b?.garage) return say('车库再升一级，才拖得动它', "Garage level 2 first. It's four tons.");
  if (n === 7) return b ? say(`还有 ${b.beats} 样要准备`, b.beats === 1 ? 'One thing left to get ready.' : `${NUM[b.beats]} things left to get ready.`) : say('都齐了，去接它回家', "All set. Let's bring the cat home.");
  if (n === 1 && b?.street) return say('修好面馆和茶馆，开大活','Repair the noodle shop and teahouse for the big job');
  if (b?.street) return say(`再修 ${b.street} 处，就有人带图纸来`, `${many(b.street, 'spot')} and somebody brings blueprints`);
  if (b?.beats) return say(`再跑 ${b.beats} 单，就有人带图纸来`, `${many(b.beats, 'job')} and somebody brings blueprints`);
  return bigReady(save) ? say('图纸来了，就在今晚的卡上', "The blueprints are here. Check tonight's cards.") : say('街上还能再修修', 'The street could use more work.');
}

// ---------- 零号金库、灯会 ----------
/** 八处关口现在各怎么过：{ plate:'kit' 带对了 | 'friend' 店主来 | 'slow' 笨办法, … }。kit = 口袋或 run.kit，两种写法都认 */
export function gateState(save, kit) {
  const items = kit?.items || [], crew = kit?.seat || kit?.crew?.length ? 1 : 0, f = save.story.finale.friends || {};
  return Object.fromEntries(GATE_IDS.map((id) => { const g = GATES[id]; return [id, g.any.some((k) => items.includes(k)) && crew >= (g.crew || 0) ? 'kit' : f[id] || shopLv(save, g.shop) >= 3 ? 'friend' : 'slow']; }));
}
const reach = (save, id) => { const p = placeOf(LAMPS[id].place); return p.kind === 'special' ? !!SPECIALS[p.id].live && ready('place', p.id) && !!save.special.done[p.id] : opened(p.id); };
/** 灯会还有哪几盏没亮：[id]。结局以后才有；以后才开的两处，去成过才多出那一盏 */
export const lampsLeft = (save) => (!save.story.ended ? [] : LAMP_IDS.filter((id) => !save.lamps[id] && (!LAMPS[id].extra || reach(save, id))));
// 布告栏和“下一步”用同一张单子。按上手难度排，刚没点亮先换一家。入门灯放宽后再试一次，别的等新题试完再来。
export function lampOrder(d) {
  const own = owned(d), have = colors({ ...own, crew: own.crew.slice(1) }), last = d.street.snap?.place;
  const rank = (id, i) => { const l = LAMPS[id], dim = d.story.lampDim[id] || 0; return [!!l.extra, !!d.lamps[id], !reach(d, id), !!l.school && !have[l.school], l.place === last, i < LAMP.intro && dim === 1 ? 0 : dim]; };
  const list = LAMP.order.map((id, i) => ({ id, r: rank(id, i) }));
  return list.sort((a, b) => { for (let i = 0; i < a.r.length; i++) if (a.r[i] !== b.r[i]) return a.r[i] - b.r[i]; return 0; }).map((x) => x.id);
}
/** 点这盏灯那晚的固定卡（script:{ lamp:id }）。那地方还没去成过 → null */
export function lampRun(save, id) {
  const l = LAMPS[id]; if (!l || !reach(save, id)) return null; const seed = Math.floor(makeRng((save.seed ^ Math.imul(LAMP_IDS.indexOf(id) + 1, 0x85ebca6b)) >>> 0)() * 2 ** 26) * 4 + 4; // 低两位留 0：特殊地点把它读作“上次没去过”，赌场那晚就一定是平常夜
  return { ...firstCard(save), id: 'lamp:' + id, place: l.place, kind: 'lamp', tier: l.tier, manifest: l.manifest, seed: seed % 2 ** 28 || 4, bounty: l.bounty || null, script: { lamp: id } };
}
