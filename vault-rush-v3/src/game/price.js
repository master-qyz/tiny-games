// 一件货卖多少钱：公式只此一处，别处谁写 value *= 谁返工（price.test 会扫插件目录）。数字全在 tune/kit.js 的 PRICE
//   装车价 = 四舍五入( 底价 × 完好度 × min(4.0, 拿起倍率 × 装车倍率) × 小跑车 )        整车 = 装车价之和 × 少而精
//   拿起倍率 = min(3.2, 时间 × 没来过 × 真品 × 砸 × 喝彩)，货第一次离开原位时锁进 item.k，之后掉地上、换手、扔出去都不变
//   装车倍率 = 1 + min(0.90, 投篮 + 连中 + 一口气 + 让一让 + 完好)，组内相加不相乘
import { L } from '../i18n.js';
import { KIT, PRICE } from '../data/tune.js';

/** 不吃加价的：镇店货、金虎币、老物件、小活带回的零件、金猫的东西 */
export const EXEMPT = new Set(['trophy', 'token', 'relic', 'part', 'cat']);
const stairs = (n, every) => Math.floor(Math.max(0, n || 0) / every);
/** 时间：钟没走完 1（怀表 .88）；走完了每多撑一会儿涨一格。over = 原来那口钟走完了几秒，没走完是 null——提前响铃不算 */
const hour = (f) => (f.over == null ? (f.ticker ? PRICE.tickPre : 1) : f.ticker ? Math.min(PRICE.tickCap, PRICE.tick0 + PRICE.tickStep * stairs(f.over, PRICE.tickEvery)) : Math.min(PRICE.greedCap, PRICE.greed0 + PRICE.greedStep * stairs(f.over, PRICE.greedEvery)));
/** 没来过：每安静满 10 秒涨一格，铃一响清零 */
const hush = (f) => (f.ghost && !f.belled ? 1 + Math.min(PRICE.ghostCap, PRICE.ghostStep * stairs(f.quiet, PRICE.ghostEvery)) : 1);
const top = (x, cap) => Math.min(x, cap);

/**
 * 拿起那一刻锁倍率，写进 item.k；已经锁过的直接返回。
 * f = { over 原来那口钟走完几秒 | null, ticker 带了怀表, quiet 安静了几秒, belled 响铃了, ghost 亮着“没来过”, loupe 带了放大镜, cheer 正在喝彩 }
 * 插件先往 item.m 写好 real（真品）smash（砸出来的）cheer fake（假画）。算到的时间、没来过两样记在 m.time m.quiet，explain 要看
 */
export function lockTake(item, f) {
  if (item.k) return item.k; const m = (item.m ||= {}); if (EXEMPT.has(item.type)) return (item.k = 1);
  if (m.fake) return (item.k = PRICE.fake); // 假画：什么加价都不给它算
  m.time = hour(f); m.quiet = hush(f); if (f.cheer) m.cheer = true; if (f.loupe && !m.real) m.rest = true;
  return (item.k = top(m.time * m.quiet * (m.real ? PRICE.real : m.rest ? PRICE.rest : 1) * (m.smash ? PRICE.smash : 1) * (m.cheer ? PRICE.cheer : 1), PRICE.takeCap));
}
/** 装车时加的几份，没有的是 0。m.chain = 连着投进的第几次（含这一次） */
const adds = (m) => ({ hoop: m.hoop ? PRICE.hoop * (m.board ? PRICE.bankShot : 1) : 0, chain: m.hoop && m.chain > 1 ? top(KIT.score.step * (m.chain - 1), KIT.score.max) : 0, breath: m.breath ? PRICE.breath : 0, through: m.through ? PRICE.through : 0, perfect: m.perfect ? PRICE.perfect : 0 });
/** 装车倍率。m = { hoop 投进的, board 打板, chain, breath 一口气, through 让一让, perfect 完好 } */
export function loadK(item, m) { if (EXEMPT.has(item.type) || item.m?.fake) return 1; let s = 0; const a = adds(m || {}); for (const k in a) s += a[k]; return 1 + top(s, PRICE.loadCap); }
/** 装上车的价钱（整数）。base 已含地点倍率和件数；van 只问是不是小跑车；镇店货“差一点”才上车的 m.close 多半成 */
export const itemValue = (base, item, m, van) => Math.round(base * (item.q ?? 1) * top((item.k || 1) * loadK(item, m), PRICE.itemCap) * (item.type === 'trophy' && (m?.close || item.m?.close) ? PRICE.close : 1) * (isRoadster(van) ? PRICE.roadster : 1));
const isRoadster = (van) => !!van && (van.shell === 'roadster' || !!van.roadster);

/** 车上算几件：少而精、“最多十二件”都按这个数。金虎币 8 枚一件，老物件和金猫的东西不算 */
export const pieces = (cargo) => cargo.reduce((a, c) => a + (c.free ? 0 : c.type === 'token' ? PRICE.token : 1), 0);
/** 少而精：亮着招牌，开走那一刻车上有货、不超过 24 件 */
export function few(run) { if (!run.kit.signs.includes('fine')) return false; const n = pieces(run.cargo); return n > 0 && n <= PRICE.fewMax; }
export const vanK = (run) => (few(run) ? PRICE.few : 1);

/** 这件货的价钱是怎么来的：[['喝彩', 1.25], ['投进车', '+25%'] …]，长按结算单那一行和调试看。拿起的几样是倍数，装车的几样是加成 */
export function explain(item, m) {
  const t = item.m || {}, out = [], x = (label, k) => k && k !== 1 && out.push([label, +k.toFixed(2)]), a = EXEMPT.has(item.type) || t.fake ? {} : adds(m || {}), plus = (label, v) => v && out.push([label, `+${Math.round(v * 100)}%`]);
  if (t.fake) x(L('假画', 'Fake painting'), PRICE.fake);
  else { x(t.time < 1 ? L('拿早了', 'Too early') : L('钟走完以后', 'After hours'), t.time); x(L('没来过', 'Never Here'), t.quiet); if (t.real) x(L('真品', 'Genuine'), PRICE.real); if (t.rest) x(L('不是真品', 'Not genuine'), PRICE.rest); if (t.smash) x(L('砸出来的', 'Smashed'), PRICE.smash); if (t.cheer) x(L('喝彩', 'Olé!'), PRICE.cheer); }
  plus(m?.board ? L('打板', 'Off the Wall') : L('投进车', 'Nice shot'), a.hoop); plus(L('连着投进', 'In a row'), a.chain); plus(L('一口气', 'One Trip'), a.breath); plus(L('让一让', 'Coming Through!'), a.through); plus(L('完好无损', 'Not a scratch'), a.perfect);
  if (item.type === 'trophy' && (m?.close || t.close)) x(L('差一点', 'So Close!'), PRICE.close); return out;
}
/** 钟旁那枚“现在拿 ×1.4”：只算 时间 × 没来过 × 喝彩。S 是银行场景（S.take.now() 给此刻的加价因素），也可以直接给那个因素对象 */
export function nowK(S) { const f = S?.take ? S.take.now() : S; return f ? top(hour(f) * hush(f) * (f.cheer ? PRICE.cheer : 1), PRICE.takeCap) : 1; }
