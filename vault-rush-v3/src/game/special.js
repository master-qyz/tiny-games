// 特殊地点去的机会，和今晚那里什么样。纯函数，票记在 save.special = { open, done, n, card, kept, spare?, last, seed }；card / kept 存地点 id。
// 一套老物件凑齐 → 开一处，下一单就能去；以后每打三单银行给一张卡，最多攒一张，不过期。中途退出什么都不算，由 settle 不叫这里来保证。
// seed 是手里这张卡的种子，28 位以内：高 26 位随机，低 2 位记“上次赌场是哪种夜”（0 = 没去成过），这样抽下一种夜晚只看种子，不用另存。
import { L } from '../i18n.js';
import { SPECIALS, ORDER, LISTS, HACK } from '../data/special.js';
import { SPECIAL, TIGER, PRESS, CRANE } from '../data/tune/special.js';
import { MAPS } from '../data/maps/index.js';
import { ready } from '../data/ready.js';
import { build, makeRng } from './deal.js';
import { sets } from './progress.js';
import { make, extraClue } from './portPuzzle.js';

const KINDS = ['gen', 'nor', 'tight'], can = (id) => !!SPECIALS[id]?.live && ready('place', id), done = (s, id) => s.done[id] || 0;
/** 换一颗种子。每次叫都不一样：看第几单、开了几处、一共去过几次 */
function reseed(save, code = save.special.seed & 3) { const s = save.special, n = (save.stat.runs * 64 + s.open.length * 8 + Object.values(s.done).reduce((a, b) => a + b, 0) + 1) >>> 0; s.seed = ((Math.floor(makeRng((save.seed ^ Math.imul(n, 0x9e3779b1)) >>> 0)() * 2 ** 26) || 1) << 2) | code; }
const give = (save, id) => { save.special.card = id; save.special.n = 0; reseed(save); };
/** 赌场今晚是哪种夜：第一次平常夜；以后不和上次重样 */
export function nightKind(seed) { const last = seed & 3; if (!last) return 'nor'; const pool = KINDS.filter((k) => k !== KINDS[last - 1]), all = pool.reduce((a, k) => a + TIGER.odds[k], 0); let r = makeRng(seed ^ 0x51ed27)() * all; return pool.find((k) => (r -= TIGER.odds[k]) < 0) || pool[0]; }

/** 一套凑齐：开一处、换上它的卡；手里那张先收进 kept。还没上线、还没做好的不开，等它好了由 onBankJob 补 */
export function onSet(save, setId) {
  const s = save.special, id = ORDER.find((k) => SPECIALS[k].set === setId); if (!id || !can(id) || s.open.includes(id)) return;
  // 还没用完又凑齐好几套，旧票按原来的优先级收好。恢复旧票不算又开了一处。
  const old = [s.card, s.kept, ...(s.spare || [])].filter((k) => k && k !== id); s.kept = old.find((k) => !done(s, k)) || old[0] || null;
  if (old.length > 1) s.spare = old.filter((k) => k !== s.kept);
  s.open.push(id); give(save, id); save.seen['invite:' + id] = 1; save.street.show.push({ k: 'invite', id });
}
/** 打完一单银行（成败都算，中途退出不算）：手里没有卡才数，满三单给一张 */
export function onBankJob(save) {
  const s = save.special; for (const k of sets(save)) { const id = ORDER.find((q) => SPECIALS[q].set === k); if (id && can(id) && !s.open.includes(id)) { onSet(save, k); return; } } // 早就凑齐、更新以后才开得出来的
  if (s.card || !s.open.some(can)) return; if (++s.n >= SPECIAL.every) give(save, pickPlace(save, makeRng((save.seed ^ Math.imul(save.stat.runs + 1, 0x85ebca6b)) >>> 0)));
}
/** 下一张卡给哪一处：开了一处就是它，多处时不连着去同一处 */
export const pickPlace = (save, rng) => { const s = save.special, open = s.open.filter(can), pool = open.length > 1 ? open.filter((id) => id !== s.last) : open; return pool.length ? rng.pick(pool) : null; };
/** 去完一处（中途退出不叫）。n = 车上几件，空手回来不算去成。第一次没去成，卡不收走；去成一次以后，成败都用掉这张。摆设由 progress.landed 看 done 摆出来 */
export function onSpecialEnd(save, id, ok, n) {
  const s = save.special, first = !done(s, id), went = ok && n > 0, mine = s.card === id && (save.out?.card?.kind ?? 'special') === 'special'; // 点灯那晚去的是固定的一晚，不用手里这张卡
  if (went) s.done[id] = done(s, id) + 1; s.last = id; if (!mine || (first && !went)) return;
  const code = id === 'casino' ? KINDS.indexOf(nightKind(s.seed)) + 1 : s.seed & 3, back = s.kept; s.card = null; s.kept = s.spare?.shift() || null; if (!s.spare?.length) delete s.spare; s.n = 0; reseed(save, code); if (back && can(back)) s.card = back; // 被新地点顶掉的那张，去完立刻还回来
}

const two = (x) => Math.round(x * 100) / 100;
/** 印钞机的一卷纸：第几秒卡，三步预告各在第几秒 */
function roll(r) { const u = ([a, b]) => a + (b - a) * r(), jam = u(PRESS.jam); return { jam: two(jam), shake: two(jam - u(PRESS.lead.shake)), smoke: two(jam - u(PRESS.lead.smoke)), shrill: two(jam - u(PRESS.lead.shrill)) }; }
/** 几格车厢时，一块钞砖值多少底价（花票再乘 PRESS.junk） */
export const brickOf = (slots) => { const [lo, hi] = SPECIAL.stock, [a, b] = PRESS.price; return a + (b - a) * Math.min(1, Math.max(0, (slots - lo) / (hi - lo))); };
/** 肥房、瘦房：盖着的、不是最深那间里各挑一间 */
const rooms = (place, r) => { const a = r.shuffle((MAPS[place]?.rooms || []).filter((q) => !q.deep)); return a.length > 1 ? { fat: [a[0].id], thin: [a[1].id] } : { fat: [], thin: [] }; };
/**
 * 今晚那里什么样，出发时算一次放进 run.sp，全部由种子定，重进不变，能直接变成 JSON。force = { night, butler, first } 调试和点灯用
 * 共有：{ place, seed, first 第一次来, night 哪种夜, butler 管家巡不巡夜, fat / thin 哪间多哪间少, spot 镇店货摆哪 [cx, cz] }
 * 赌场 night = gen|nor|tight，八只老虎用 tigerOdds.setup(sp.night, sp.seed, sp.first)
 * 印钞厂 rolls 三卷纸各第几秒卡　吞金港 list 舱单、at 六箱各装什么、clues 牌子上的线索、more 黑客多打听到的那条
 */
export function nightOf(place, save, seed, force = null) {
  const first = force?.first ?? !done(save.special, place), r = makeRng(seed ^ 0x2f6b1d), spots = MAPS[place]?.spots || [], { fat, thin } = rooms(place, r), spot = spots.length ? (first ? spots[0] : r.pick(spots)).slice() : null;
  const sp = { place, seed, first, night: null, butler: false, fat, thin, spot };
  if (place === 'casino') sp.night = first ? 'nor' : nightKind(seed);
  if (place === 'mansion') sp.butler = !first; // 第一次他在餐厅伺候假富豪，只教听呼吸；以后端着烛台巡夜
  if (place === 'mint') sp.rolls = Array.from({ length: PRESS.rolls }, () => roll(r));
  if (place === 'port') { const m = make(first ? LISTS[0] : r.pick(LISTS), first ? CRANE.clues.first : CRANE.clues.later, r, { first }); Object.assign(sp, m, { more: extraClue(m.list, m.at, m.clues, r) }); }
  if (force?.night) sp.night = force.night; if (force?.butler != null) sp.butler = !!force.butler; return sp;
}

/** 今晚页第三张卡：{ id, name, sub, seen 去过几次 [中,英], icon, seed } | null */
export function specialCard(save) {
  const s = save.special, p = SPECIALS[s.card]; if (!p || !can(p.id)) return null; const n = done(s, p.id);
  return { id: p.id, name: p.name, sub: p.sub, seen: n ? [`去过 ${n} 次`, n === 1 ? 'Been once' : n === 2 ? 'Been twice' : `Been ${n} times`] : ['第一次去', 'First visit'], icon: p.id, seed: s.seed };
}
/** 除了镇店货，哪一间最值钱 */
function best(place, sp) { const sum = {}, R = MAPS[place]?.rooms || []; for (const i of build(place, { plan: sp, seed: sp.seed, slots: SPECIAL.stock[0] }).items) if (i.room && i.type !== 'trophy') sum[i.room] = (sum[i.room] || 0) + i.value; const top = R.slice().sort((a, b) => (sum[b.id] || 0) - (sum[a.id] || 0))[0]; return top ? L(...top.name) : ''; }
/** 黑客看了一眼：卡上那一句话。card = 今晚页那张特殊地点的卡（要有 place 和 seed） */
export function hackHint(card) {
  const { place, seed } = card, sp = () => nightOf(place, { special: { done: { [place]: 1 } } }, seed);
  if (place === 'casino') return L(...HACK[nightKind(seed)]); if (place === 'mansion') return L(...HACK.room).replace('{name}', best(place, sp()));
  if (place === 'mint') return L(...HACK[sp().rolls[0].jam < (PRESS.jam[0] + PRESS.jam[1]) / 2 + 1 ? 'early' : 'late']); return place === 'port' ? L(...HACK.clue) : '';
}
