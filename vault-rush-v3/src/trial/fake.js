// 调试用的假账本（?debug&mode=result&fake=leap、?debug&mode=sum&fake=10）：规则还没接上时也能看页面。不进存档。
import { freshBook, record, nextPlan, TEN } from './log.js';

/** 一串像真打出来的单子：[结局, 拿没拿, 铃响到开走, 被抓, 到手, 完好, 替挡, 最近, 差一点, 车上值多少, 评价] */
const RUNS = [
  ['leap', 1, 12.4, 0, 1, 0.92, 0, 3.1, 0, 168400, 'ok'], ['door', 0, null, 0, 0, null, 0, 99, 0, 96200, null], ['busted', 1, null, 4, 0, null, 1, 0.4, 0, 72800, 'dull'], ['leap', 1, 14.9, 1, 1, 0.71, 1, 1.2, 1, 189300, 'tell'],
  ['leap', 1, 8.8, 0, 1, 0.97, 0, 4.4, 0, 143900, 'ok'], ['empty', 1, 21.3, 2, 0, null, 1, 0.8, 0, 0, null], ['leap', 1, 11.2, 0, 1, 0.76, 1, 2.2, 1, 201700, 'tell'], ['leap', 1, 16.5, 1, 1, 0.64, 1, 1.7, 0, 154200, 'ok'],
  ['door', 1, 17.8, 0, 1, 0.88, 0, 5.6, 0, 176500, 'ok'], ['leap', 1, 10.1, 0, 1, 0.95, 0, 2.4, 1, 212800, 'tell'], ['leap', 1, 9.4, 0, 1, 0.93, 0, 3.3, 0, 198100, 'ok'], ['leap', 0, 13.2, 1, 0, null, 0, 1.9, 0, 121000, 'ok'],
];
const PICK = { leap: 3, close: 6, door: 8, quiet: 1, bust: 2, busted: 2, empty: 5 };
function run(book, a) {
  const [how, took, secs, grabs, home, q, shield, near, close, van, rate] = a, plan = nextPlan(book), cargo = van ? [{ type: 'cash', value: van - (home ? 58000 : 0) }] : []; if (home) cargo.push({ type: 'trophy', value: 58000, quality: q });
  const r = record(book, { plan, cargo, grabs, busted: how === 'busted', stats: { insure: 0.6 }, chase: { ...plan, cut: took ? plan.cut : null, took: !!took, clock: false, secs, home: !!home, q, shield, grabs, near, close: !!close, how: how === 'empty' ? 'door' : how, treasure: home ? 58000 : 0 } }); r.rate = rate;
}
/** what：几单（1~12），或某种结局（leap close door quiet bust empty），此时最后一单就是它 */
export function fakeBook(what) {
  const book = freshBook(); if (PICK[what] !== undefined) { run(book, RUNS[0]); run(book, RUNS[PICK[what]]); book.runs.at(-1).rate = null; return book; }
  for (let i = 0; i < Math.min(RUNS.length, +what || 0); i++) run(book, RUNS[i]); if (+what === TEN) book.runs.at(-1).rate = 'tell'; return book;
}
