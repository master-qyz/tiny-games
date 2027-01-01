// 金库自动试玩机器人。只通过 __vr.input.bot 操作（移动/奔跑/动作/抛/道具），会寻路、按性价比选货、装车、按剩余时间撤离。
//
// 命令行：node tools/bot-heist.mjs [bank|all] [--skill=novice|good] [--leave=6] [--over=0] [--roof=1|0] [--gear=fair|max|none] [--tier=1] [--take=18] 还剩几秒去抱镇店货（新手早十秒） [--only=cash,gold] [--skip=trophy] [--kit=wok,hammer] [--runs=1] [--seed=5]
// 作为库：import { playHeist, BANKS } from './bot-heist.mjs'
import { launch } from './drive.mjs';
import { pathToFileURL } from 'node:url';

/** 六家银行，按解锁先后 */
export const BANKS = ['corner', 'savings', 'jewel', 'central', 'museum', 'reserve'];

/** 把搬货的机器人装进页面（要开发服务器）：page.evaluate(`(${install})()`)。司机本体在 tools/bots/bank.js */
export async function install() { await import('/tools/bots/bank.js'); }

/** launch 随机端口偶尔撞上浏览器禁用端口（6000/6665…），换一个再试 */
export async function openGame(o) { for (let i = 0; ; i++) try { return await launch(o); } catch (e) { if (i > 3 || !/UNSAFE_PORT/.test(e.message)) throw e; } }

/** 在已打开的页面里开一局并跑完。bank 可以给序号或地点 id；gear：'fair' 打这家该有的底子 | 'max' | 'none' | 'cargo:2,shoes:1'；ch 不给就是这家开张那一章 */
export async function playHeist(page, bank, { gear = 'fair', tier = 1, ch, kit, roof, skill = 'good', leave = 6, over = 0, only = null, skip = null, seed = 5, smash = false, first, plan, map } = {}) {
  if (!(await page.evaluate(() => !!globalThis.__botRun))) await page.evaluate(`(${install})()`); const place = typeof bank === 'number' ? BANKS[bank] : bank;
  return page.evaluate(async ({ start, o }) => { const g = start.gear; if (typeof g === 'string' && g !== 'fair') { const { GEAR } = await import('/src/data/gear.js'); start.gear = Object.fromEntries(g === 'max' ? Object.keys(GEAR).map((k) => [k, GEAR[k].max]) : g.split(',').map((q) => { const [k, n] = q.split(':'); return [k, +(n || 1)]; })); } await __vr.debug.start(start); return __botRun(o); }, { start: { place, tier, ch: ch ?? BANKS.indexOf(place) + 1, gear: gear === 'none' ? {} : gear, kit, seed, first, plan, map, over:roof }, o: { skill, leave, over, only, skip, smash } });
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const arg = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('='))), which = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'all';
  const touch = arg.level !== undefined, g = await openGame({ touch, params: 'debug&fresh&q=' + (touch ? 'auto' : 'low') + '&noloop&norender' });
  try {
    if (touch) await g.page.evaluate(l => {
      const e = __vr.engine; __vr.input.use('touch'); e.frozen = true; e.stood = {}; e.start = l; e.saved = { street:l, heist:l, escape:l }; e._level(l);
      if (!e.fastPath || e.level !== l) throw Error('没有切到触屏自动档');
    },+arg.level);
    const n = +arg.runs || 1, mid = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
    for (const b of which === 'all' ? BANKS : which.split(',').map((x) => (/^\d$/.test(x) ? BANKS[+x] : x))) {
      const all = []; for (let k = 0; k < n; k++) { const r = await playHeist(g.page, b, { kit:arg.kit, map:arg.map, roof: arg.roof === undefined ? undefined : !!+arg.roof, skill: arg.skill || 'good', leave: +(arg.leave ?? 6), over: +(arg.over ?? 0), take: +(arg.take ?? 18), only: arg.only?.split(',') || null, skip: arg.skip?.split(',') || null, seed: (+arg.seed || 5) + k * 17, gear: arg.gear || 'fair', tier: +arg.tier || 1, smash: !!arg.smash }); all.push(r); if (n < 4 || arg.v) console.log(JSON.stringify(r)); }
      if (n > 1) console.log(JSON.stringify({ bank: b, runs: n, ratio: mid(all.map((r) => r.ratio)), haul: mid(all.map((r) => r.haul)), trophy: all.filter((r) => r.trophy).length, load: mid(all.map((r) => r.load)), secs: mid(all.map((r) => r.secs)), ended: all.filter((r) => r.ended).length, busted: all.filter((r) => r.busted).length, stuck: Math.max(...all.map((r) => r.stuck)), idle: Math.max(...all.map((r) => r.idle)) }));
    }
  } finally { if (g.errors.length) console.log('错误：', [...new Set(g.errors)].slice(0, 6)); await g.close(); }
}
