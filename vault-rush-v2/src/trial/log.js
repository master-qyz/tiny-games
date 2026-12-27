// 小试玩的账本：固定装备、下一单怎么断路、每单记什么、四条过关标准、复制出去的文字。
// 全是纯数据，不碰画面也不碰浏览器（tools/trial.test.mjs 直接在 node 里测）。存档的读法也在这里：只写自己的键。
import { money } from '../core/util.js';
import { INTEL } from '../data/config.js';

/** 小试玩自己的存档键 */
export const KEY = 'vault-rush-chase-v1';
const REAL = 'vault-rush-save-v2'; // 正式存档：只在第一次打开时读一眼音量、画质、震动，绝不写
/** 固定装备，和 tools/bot-heist.mjs 里打第二家银行的那一套相同 */
export const GEAR = { backpack: 3, gloves: 2, exo: 2, harness: 1, shoes: 1, jammer: 1, cargo: 2, flash: 1 };
/** 开打条件：安静时间（秒）、能挣脱几次、闪光弹几颗、失手保住几成。规则那边（chase.js 的 TUNE.play）也读这一份 */
export const PLAY = { time: 100, hearts: 3, flash: 1, insure: 0.6 };
/** 四种追法：断哪里-镇店货摆哪边。第一条最好懂，固定当第一单 */
export const WAYS = ['front-right', 'vault-right', 'front-left', 'vault-left'];
/** 十单为一轮；总结只看前十单，加玩的照记但不算进去（越打越熟，混在一起就看不出这个玩法本身好不好懂） */
export const TEN = 10;
/** 过关标准（店主定的） */
export const GOAL = { took: 7, secs: 6, from: 8, to: 18, bust: 2, tell: 1 };
export const CUT_NAME = { front: '正门', vault: '金库圆门' };
/** 可不答的评价。这个文件的顶层只许写字面量：有函数调用的话，开关关着时压缩器不敢删，正式版就不是逐字节相同了 */
export const RATES = { tell: '想讲给别人听', ok: '还行', dull: '没意思' };
const MAX = 60; // 最多留多少单，免得存档越滚越大：前十单永远留着，丢的是加玩的里面最老的

/** born：这本账什么时候开的头；rev：改过几回。两个标签页一起开着时，靠这两个数分出哪边新，见 sync */
export const freshBook = () => ({ v: 1, n: 0, runs: [], queue: [], last: null, born: 0, rev: 0 });
/** 清掉重来。born 一定比原来大，别的标签页里那本旧的就盖不回来 */
export const renew = (book) => Object.assign(book, freshBook(), { born: Math.max((book.born || 0) + 1, Date.now()) });
const bump = (book) => { book.rev = (book.rev || 0) + 1; };
/** 给这一单打评价；再点一下就是收回 */
export function rate(book, r, k) { r.rate = r.rate === k ? null : k; bump(book); }

// ---------------------------------------------------------------- 下一单怎么追
function shuffle(list, rng) { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
/** 下一单的安排。只看不拿：中途放弃的，重开还是同一种 */
export function nextPlan(book, rng = Math.random) {
  if (!book.queue.length) {
    if (!book.last) book.queue = [WAYS[0], ...shuffle(WAYS.slice(1), rng)];
    else { do book.queue = shuffle(WAYS, rng); while (book.queue[0] === book.last); } // 四种都轮完了再洗，接缝处也不许重样
  }
  const [cut, spot] = book.queue[0].split('-'); return { cut, spot };
}

// ---------------------------------------------------------------- 记一单
const num = (v, d = 1) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : null);
/** 一单的账。run.chase 由规则那边填；万一缺了就从车上的货推，页面不至于开天窗 */
export function entry(run, i) {
  const c = run.chase || {}, prize = run.cargo.find((x) => x.type === 'trophy'), van = Math.round(run.cargo.reduce((a, x) => a + x.value, 0)), busted = !!run.busted, empty = !busted && !run.cargo.length;
  return {
    i, at: Date.now(), plan: run.plan ? `${run.plan.cut}-${run.plan.spot}` : null, cut: c.cut ?? null, spot: c.spot ?? run.plan?.spot ?? null,
    how: busted ? 'busted' : empty ? 'empty' : c.how === 'leap' ? 'leap' : 'door', took: !!(c.took ?? prize), clock: !!c.clock,
    secs: num(c.secs), takeSecs: num(c.takeSecs), loadSecs: num(c.loadSecs), home: !!(c.home ?? prize), q: num(c.q ?? prize?.quality, 2), shield: c.shield ? 1 : 0, flash: c.flash || 0, grabs: c.grabs ?? run.grabs ?? 0,
    near: c.near < 50 ? num(c.near) : null, // 没人追过的时候规则那边记的是 99
    close: !!c.close, van, kept: busted ? Math.round(van * (run.stats?.insure ?? PLAY.insure)) : van, treasure: Math.round(c.treasure || prize?.value || 0), rate: null,
  };
}
/** 一单打完：记账，并把这一单的追法划掉 */
export function record(book, run) {
  if (run.logged) return book.runs.at(-1); run.logged = true;
  const r = entry(run, ++book.n); book.runs.push(r); if (book.runs.length > MAX) book.runs.splice(TEN, 1);
  nextPlan(book); book.last = book.queue.shift(); bump(book); return r;
}
export const firstTen = (book) => book.runs.filter((r) => r.i <= TEN);
export const extras = (book) => book.runs.filter((r) => r.i > TEN);
export const played = (book) => Math.min(TEN, book.n);

// ---------------------------------------------------------------- 四条标准
/** 够数了是 ok，剩下的单数全中也不够就是 no，其余等着看 */
const reach = (n, need, left) => (n >= need ? 'ok' : n + left < need ? 'no' : 'wait');
/** 逐条判。state：'ok' 过 | 'no' 没过 | 'wait' 还没打够，说不准 */
export function judge(book) {
  const ten = firstTen(book), left = TEN - ten.length, took = ten.filter((r) => r.took), G = GOAL;
  const fits = (r, s) => r.how !== 'busted' && s !== null && s >= G.from && s <= G.to, good = took.filter((r) => fits(r, r.secs)).length, late = took.filter((r) => r.clock), bust = ten.filter((r) => r.how === 'busted').length, tell = ten.filter((r) => r.rate === 'tell').length;
  return [
    { id: 'took', name: '自己去拿镇店货', n: took.length, unit: '单', need: `至少 ${G.took} 单`, state: reach(took.length, G.took, left) },
    { id: 'secs', name: `拿了的，响铃到开走 ${G.from} 到 ${G.to} 秒`, n: good, unit: '单', need: `至少 ${G.secs} 单`, state: reach(good, G.secs, left),
      note: late.length ? `有 ${late.length} 单是钟先走完才去拿的。这几单从抱起算，${late.filter((r) => fits(r, r.takeSecs)).length} 单在 ${G.from} 到 ${G.to} 秒里` : '' }, // 标准是店主定的，照旧按铃响算；掺了搬货时间的几单另写一句，由他看着办
    { id: 'bust', name: '整单失手', n: bust, unit: '单', need: `最多 ${G.bust} 单`, state: bust > G.bust ? 'no' : bust + left <= G.bust ? 'ok' : 'wait' },
    { id: 'tell', name: '想讲给别人听', n: tell, unit: '次', need: `至少 ${G.tell} 次`, state: reach(tell, G.tell, left) },
  ];
}
/** 总评：done 打满十单没有；pass 过了几条；ok 四条全过 */
export function verdict(book) { const list = judge(book), pass = list.filter((x) => x.state === 'ok').length, done = book.n >= TEN; return { list, pass, done, ok: done && pass === list.length }; }

// ---------------------------------------------------------------- 说人话
export const HOW_NAME = { leap: '扑上车', door: '驾驶门开走', busted: '失手', empty: '空手走' };
export const secsText = (r) => (r.secs === null ? null : r.secs.toFixed(1));
/** 钟先走完、后来才去拿镇店货的：铃响到开走里掺着搬货的时间，另写一句抱起后用了几秒。四条标准仍按铃响到开走算 */
export const takeText = (r) => (r.clock && r.took && r.takeSecs > 0 ? `抱起后 ${r.takeSecs.toFixed(1)} 秒` : '');
/** 失手那一单，装上车的镇店货没全丢，但也只保住六成，不能写“到手” */
export const prizeText = (r) => (r.home ? r.how === 'busted' ? '在车上，保住六成' : `到手 ${Math.round((r.q ?? 1) * 100)}%` : r.took ? '丢了' : '没拿');
export const cutText = (r) => CUT_NAME[r.cut] || '没封路';
export const rateText = (r) => RATES[r.rate] || '';
const line = (r) => [
  `第 ${r.i} 单`, r.cut ? `封${CUT_NAME[r.cut]}` : '没封路', r.how === 'busted' ? '失手' : r.secs === null ? `没响铃，${HOW_NAME[r.how]}` : `${secsText(r)} 秒${HOW_NAME[r.how]}${takeText(r) ? `（钟先走完的，${takeText(r)}）` : ''}`,
  r.grabs ? `被抓 ${r.grabs} 次` : '没被抓', `镇店货${prizeText(r)}`, r.near === null ? null : `保安最近 ${r.near.toFixed(1)} 米`, r.kept ? `带走 ${money(r.kept)}` : '没带走钱', rateText(r) || '没评价',
].filter(Boolean).join('，');
/** 贴到聊天里就看得懂的纯文字。没打满十单不写四条标准：先看见标准，人就会冲着标准打。device：一句话的设备说明，可空 */
export function copyText(book, device = '') {
  const { list, pass, done } = verdict(book), mark = { ok: '过了', no: '没过', wait: '还没定' }, ten = firstTen(book), more = extras(book);
  return [
    `金库快搬 · 追逐小试玩，${done ? `十单打完，四条过了 ${pass} 条` : `打了 ${ten.length} / ${TEN} 单，还没打完`}`,
    ...(done ? list.map((x) => `【${mark[x.state]}】${x.name}：${x.n} ${x.unit}（标准：${x.need}）${x.note ? `。${x.note}` : ''}`) : []), '',
    ...(ten.length ? ten.map(line) : ['还没有打过']), ...(more.length ? ['', '加玩的，不算进上面四条：', ...more.map(line)] : []), ...(device ? ['', device] : []),
  ].join('\n');
}

// ---------------------------------------------------------------- 存档与开单（state.js、main.js 在小试玩里走这几个）
const BANK = 1, METHODS = ['bag', 'stack', 'toss', 'pick', 'glass', 'fragile', 'push', 'winch'];
/** 把存档摆成小试玩的固定条件：一套装备，没有生意、天赋、帮手，讲解卡和引导都算看过 */
export function dress(d) {
  Object.assign(d, { cash: 0, up: { ...GEAR }, crew: {}, talent: {}, biz: {}, perk: {}, trophies: [], ach: [], intel: { [BANK]: { intel: 'none', job: 'ghost' } } });
  d.banks[BANK] = { unlocked: true, wins: 0, sec: 0, maxSec: 0, best: 0 };
  for (const m of METHODS) d.seen['m_' + m] = true; d.seen.heist = true;
  d.chase = goodBook(d.chase) || freshBook(); return d;
}
/** 认不出来的账本就当没有 */
function goodBook(b) { return b && b.v === 1 && Array.isArray(b.runs) && Array.isArray(b.queue) && b.queue.every((k) => WAYS.includes(k)) && b.n >= b.runs.length ? b : null; }
const RANGE = { music: [0, 1], sfx: [0, 1], shake: [0, 1.5] }, QUALITY = ['auto', 'low', 'mid', 'high', 'ultra'];
function takeSettings(to, from) {
  if (!from) return; for (const k in RANGE) if (from[k] >= RANGE[k][0] && from[k] <= RANGE[k][1]) to[k] = +from[k];
  if (QUALITY.includes(from.quality)) to.quality = from.quality; if (QUALITY.includes(from.tier)) to.tier = from.tier;
}
const parse = (txt) => { try { const o = typeof txt === 'string' ? JSON.parse(txt) : txt; return o && o.v === 1 ? o : null; } catch { return null; } };
/** 代替 State.load。没有自己的存档时，从正式存档抄一次设置就完 */
export function loadTrial(state, raw) {
  state.linked = true;
  const get = (k) => { try { return state.storage?.getItem(k); } catch { return null; } }, own = parse(raw ?? get(KEY));
  if (own && goodBook(own.chase)) { const d = state.d; takeSettings(d.settings, own.settings); Object.assign(d.seen, own.seen); d.chase = own.chase; d.last = own.last || d.last; dress(d); state.touch(); return true; }
  if (raw === undefined) { takeSettings(state.d.settings, parse(get(REAL))?.settings); state.save(); } // 立刻存下自己的一份，往后就不再看正式存档
  return false;
}
/** 另一个标签页可能已经往下打了：存盘、记账以前先看一眼存着的那本，比手里的新就换过来，免得旧页把新成绩盖掉。换了返回 true */
export function sync(state) {
  const a = state.d.chase; if (!state.linked || !a) return false; // 调试时带 fresh 打开的不读存档，也就不跟着走
  let own; try { own = parse(state.storage?.getItem(KEY)); } catch { return false; } const b = goodBook(own?.chase), born = (b?.born || 0) - (a.born || 0);
  if (!b || born < 0 || (!born && (b.rev || 0) <= (a.rev || 0))) return false; state.d.chase = b; return true;
}
/** 代替 State.createRun：固定条件 + 这一单的追法 */
export function trialRun(state, opt = {}) {
  const run = state.createRun(BANK, { seed: opt.seed, sec: 0, bare: true });
  run.stats = { ...run.stats, hearts: PLAY.hearts, flash: PLAY.flash, insure: PLAY.insure };
  return Object.assign(run, { intel: INTEL.find((x) => x.id === 'none'), time: PLAY.time, baseStars: run.bank.stars, trophyTaken: false, job: { id: 'none', test: () => false }, jobN: 0, jobText: '', jobReward: 0, plan: nextPlan(state.d.chase) });
}
