// 不回家连环劫：得手以后不回老街，马上再去一家。每一站当场结算进钱包，后面失手不影响前面的。这里只管第几站、临时道具、去过哪。
// save.chain = null | { n 接下来要打（正在打）的第几站, temp:[三选一抽到的], used:[去过的地点], step:'pick' 该三选一 | 'cards' 该挑卡 }
// 一轮：main.home 结算完 → canStart 问“不回家” → start → offers 三选一 → pick → cards 两张卡 → 出发 → settle 叫 done。回家 = done(save, false)
import { ITEMS } from '../data/kit.js';
import { BIGJOBS } from '../data/bigjobs.js';
import { banks } from '../data/places.js';
import { ready } from '../data/ready.js';
import { CHAIN, KIT } from '../data/tune.js';
import { makeRng } from './deal.js';
import { colors, fix, owned } from './kit.js';
import { blank, fillCard, seedOf, variety } from './night.js';
import { planNight } from './story.js';

const PICK = 40, CARD = 20; // 从今晚那颗种子岔开的编号，免得和今晚卡撞
const OPEN = Object.keys(BIGJOBS)[parseInt(CHAIN.open.slice(3), 10) - 1]; // 'big4' = 第四次大活
/** 刚抢完的那家：settle 把上一单写在 street.snap 里 */
const last = (save) => save.street.snap?.place || null;
/** 能去的银行：开了张、打赢过、不是刚抢的那家、今晚也没轮到拖假金猫（有大件的一晚接不了下一站）。问不问“不回家”和抽卡用同一张单子，不会问了又没卡 */
const targets = (save) => banks().filter((p) => p.chapter <= save.story.ch && (p.chapter === 1 || ready('place', p.id)) && save.places[p.id]?.wins > 0 && p.id !== last(save) && !planNight(save, p.id, 1).big).map((p) => p.id);
export const open = (save) => !!save.story.got[OPEN];
/** 刚打完的这一单之后，能不能问“不回家”：第四次大活以后，得手的普通银行单；已经在连的，没到四站就还能连 */
export function canStart(save, run) {
  const p = run.plan; if (!open(save) || !run.ok || run.place.kind !== 'bank' || p.big || p.mini || p.lamp || p.act || run.warOf || !targets(save).length) return false;
  return run.chainN ? !!save.chain && save.chain.n <= CHAIN.max : !save.chain;
}
/** 说了“不回家”：n 就是接下来要打的第几站，从 2 起。已经在连的原样返回 */
export const start = (save) => (save.chain ||= { n: 2, temp: [], used: [last(save)].filter(Boolean), step: 'pick' });
/** 三选一抽到的，不占格 */
export const tempKit = (save) => save.chain?.temp.slice() || [];
/** 现在身上的一整包：自己的口袋 + 这一串抽到的 */
const bagOf = (save) => { const k = fix(save, save.kit.sets[save.kit.cur]); return { ...k, items: [...k.items, ...tempKit(save).filter((id) => !k.items.includes(id))] }; };
const three = (a) => { const out = []; for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) for (let k = j + 1; k < a.length; k++) out.push([a[i], a[j], a[k]]); return out; };
/**
 * 三选一 → [id, id, id]。已经带着的、这一串抽过的、和身上互斥的不出。
 * 三张颜色各不相同；至少一张还没拥有过（有的话）；至少一张放进去就能亮招牌，没有这样的就给一张同色的（有的话）
 */
export function offers(save, rng = makeRng(seedOf(save, PICK + (save.chain?.n || 0)))) {
  const bag = bagOf(save), c = colors(bag), own = owned(save).items, pool = Object.keys(ITEMS).filter((id) => ready('kit', id) && !bag.items.includes(id) && !bag.items.some((x) => ITEMS[x].ban?.includes(id) || ITEMS[id].ban?.includes(x)));
  const near = (id) => c[ITEMS[id].col] || 0, lights = (id) => near(id) < KIT.signAt && near(id) > 0 && near(id) + ITEMS[id].size >= KIT.signAt, fits = pool.some(lights) ? lights : near;
  const score = (t) => (t.some((id) => !own.includes(id)) ? 2 : 0) + (t.some(fits) ? 1 : 0); let best = -1, list = [];
  for (const t of three(pool)) if (new Set(t.map((id) => ITEMS[id].col || id)).size === 3) { const s = score(t); if (s > best) { best = s; list = []; } if (s === best) list.push(t); }
  return rng.shuffle(list.length ? rng.pick(list) : pool).slice(0, CHAIN.cards); // 凑不出三种颜色（道具还没做齐）就有几张给几张
}
/** 拿一张（id 为空 = 不要）：进临时口袋，轮到挑卡；刚抢完的那家记进去过的 */
export function pick(save, id) { const c = save.chain; if (!c) return; if (id && ITEMS[id] && !c.temp.includes(id)) c.temp.push(id); const p = last(save); if (p && !c.used.includes(p)) c.used.push(p); c.step = 'cards'; }
/** 下一站的两张卡：从打赢过的银行里抽，不含刚抢的那家，先出这一串没去过的。没有老物件；重开游戏还是这两张 */
export function cards(save) {
  const all = makeRng(seedOf(save, CARD)).shuffle(targets(save)), seen = save.chain?.used || [], n = save.chain?.n || 2;
  const deal = (place, taken) => { const c = blank({ id: 'chain:' + place, place, tier: undefined, seed: seedOf(save, CARD + (taken ? 2 : 1)), head: [`一晚第 ${n} 家，没回过家`, `STOP ${n}, STILL NOT HOME`] }); fillCard(save, c, { taken }); c.shadow = null; return c; };
  // 先看这串没去过的银行。新委托有时在一家凑不够货，换家真能做成的。两张都用原来的种子，第二张照旧避开第一张的货单与委托。
  const choices = all.map((place) => { const c = deal(place); return { c, seen: seen.includes(place), rank: variety(save, c) }; });
  choices.sort((a, b) => a.seen - b.seen || b.rank - a.rank);
  const [a, b] = choices; return b ? [a.c, deal(b.c.place, a.c)] : a ? [a.c] : [];
}
/** 一站打完：得手就往下数，到头或失手就散，临时道具清空。只有 settle 叫；点“回家”的也走这里（ok 给 false） */
export const done = (save, ok) => { const c = save.chain; if (c) { if (ok && c.n < CHAIN.max) { c.n++; c.step = 'pick'; } else save.chain = null; } };
/** 两站之间在路边修车：伤的补回几成。dent 是上一站到家时车还剩几成 → 下一站起步几成。run.js 里算 armor0 用同一条 */
export const mend = (dent = 1) => Math.min(1, dent + (1 - dent) * CHAIN.repair);
/** 这一串已经打完的 k 家各进了钱包多少，最早的在前。中途退出的、空车开走的那一家没记进 stat.pay，最后一格另给 */
export const tills = (save, k, quit = null) => { const p = save.stat.pay.map((r) => r[3]); return quit === null ? p.slice(-k) : [...(k > 1 ? p.slice(1 - k) : []), quit]; };
/** 点了“回老街”：散伙，临时道具清空。返回这一晚打成了几家 */
export const goHome = (save) => { const n = save.chain ? save.chain.n - 1 : 1; done(save, false); return n; };
