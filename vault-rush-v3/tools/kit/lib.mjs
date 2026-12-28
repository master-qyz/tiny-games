// 组合局：一派三件一起带，机器人整单打完，看收入。
//   node tools/kit/net.mjs [--place=savings,jewel,central] [--runs=5] [--kit=…] [--nobare] [--ch=6] [--v]        ch 不给就是这家开张那一章
// 打两遍同样的种子：先空口袋（bot-heist 那个熟手），再带上这一派。印两个数：
//   绝对 = 收入 ÷ par，设计稿的通过线是 .85～1.45；相对 = 带 ÷ 不带。判过没过看绝对；地图、par 还在调的时候空口袋自己就不在 1 上，对照着相对那个看
// 打法分两层：搬货、躲保安、回车还是 bot-heist；这里的 pilot 在它按键之后再改一手，把这一派的招用出来。超了改 src/data/tune/kit.js。
import { openGame, playHeist } from '../bot-heist.mjs';

/** 口袋几格也照那一章：储蓄 4 格刚好一派，珠宝以后 5 格再带一个伙计。信用社只有 3 格，摆不齐一派，不测 */
export const PLACES = ['savings', 'jewel', 'central'];
const mid = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1], inside = (k) => k >= 0.85 && k <= 1.45;

export async function combo(name, { kit, pilot, tally }) {
  const arg = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.length ? v.join('=') : true]; })), runs = +arg.runs || 5, places = arg.place ? arg.place.split(',') : PLACES;
  const g = await openGame({ params: 'debug&fresh&q=low&noloop&norender' }); let bad = 0;
  try {
    // 每一步先让 pilot 改按键，再往下走一帧
    await g.page.evaluate(([pilot, tally]) => { const V = __vr, step = V.step.bind(V), P = (0, eval)(`(${pilot})`), T = (0, eval)(`(${tally})`); let of = null, m = null; globalThis.__on = true; globalThis.__tally = () => T(V.cur, m || {}); V.step = (dt) => { const S = V.cur; if (S?.run && S.run !== of) { of = S.run; m = {}; } if (__on && V.input.bot && S?.phase === 'play' && S.player) P(S, V.input.bot, m, dt); return step(dt); }; }, [String(pilot), String(tally)]);
    const round = async (place, on, k) => {
      await g.page.evaluate((v) => { globalThis.__on = v; }, on); const all = [];
      for (let i = 0; i < runs; i++) { const seed = 5 + i * 17, r = await playHeist(g.page, place, { kit: k, seed, ch: +arg.ch || undefined }); r.use = on ? await g.page.evaluate(() => __tally()) : {}; r.kit = await g.page.evaluate(() => { const K = __vr.cur.run.kit; return [...K.items, ...K.crew.map((c) => c.id)].join('+'); }); all.push(r); if (arg.v) console.log(`   ${place} 种子 ${seed}  ${r.ratio}  车 ${r.load}%  ${r.secs}s  ${r.busted ? '被抓' : ''}  ${JSON.stringify(r.use)}`); }
      return all;
    };
    for (const place of places) {
      const b = arg.nobare ? null : mid((await round(place, false, '')).map((r) => r.ratio)), all = await round(place, true, arg.kit || kit), k = mid(all.map((r) => r.ratio)), rel = b ? +(k / b).toFixed(2) : null, ok = inside(k); if (!ok) bad++;
      const sum = {}; for (const r of all) for (const q in r.use) sum[q] = (sum[q] || 0) + r.use[q];
      console.log(`${ok ? '过  ' : '没过'} ${name} ${place}  绝对 ${k}${b ? `  空口袋 ${b}  相对 ${rel}` : ''}  ${all.map((r) => r.ratio).sort((x, y) => x - y).join(' ')}  车 ${mid(all.map((r) => r.load))}%  ${mid(all.map((r) => r.secs))} 秒  被抓 ${all.filter((r) => r.busted).length}/${runs}  带 ${all[0].kit}  平均 ${Object.entries(sum).map(([x, y]) => `${x} ${+(y / runs).toFixed(1)}`).join(' ')}`);
    }
    const err = [...new Set(g.errors.map(String))]; if (err.length) { bad++; console.log('报错', err.slice(0, 4).map((e) => e.slice(0, 300))); }
  } finally { await g.close(); }
  process.exit(bad ? 1 : 0);
}
