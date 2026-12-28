// 主线的自动试玩：第一单、大活、小活、终局、灯。剧本在 tools/story/ 里：文件 export default [{ id:'big-coin', bots:['big'], run(ctx) }]，run 里用 ctx 的那几样。
//   node tools/bot-story.mjs [剧本或文件名,…|all] [--seeds=3] [--from=1] [--lang=en] [--shots=目录] [--view=deck|ipadl|ip13] [--v]
//   写文件名（first coin …）跑那个文件里的全部；写剧本名（big-coin-hit）只跑那一个。特殊地点的剧本归 bot-special.mjs，这里不收
// 默认不渲染；要截图、数绘制次数的剧本写 draw:true，会另开一页带画面的。有一条断言没过退出码就是 1
import { existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { cli, isMain, launch, loadBots, ROOT, SCREENS } from './drive.mjs';

const DIR = join(ROOT, 'tools/story'), SPECIAL = new Set(['casino', 'mansion', 'mint', 'port']);
const START = async (o) => { await globalThis.__vr.debug.start(o); return true; };

/** 剧本用得上的东西 */
export function context(g, a) {
  const { page, errors } = g, notes = [];
  return {
    page, args: a, lang: a.lang || 'zh', seeds: Array.from({ length: +a.seeds || 3 }, (_, i) => i + (+a.from || 1)), notes, errors, step: g.step,
    /** 开一局大活那晚。o 同 __vr.debug.start；默认信用社、发到第三章该有的装备 */
    start: (o = {}) => page.evaluate(START, { place: 'corner', seed: 11, ...o }),
    /** 叫司机接着玩。fn 写成函数或字符串：每帧看一眼，返回真就停 */
    go: (o = {}, fn = null) => page.evaluate(({ o, f }) => globalThis.__bots.run({ skill: 'normal', leave: 'never', max: 60, ...o, ...(f && { until: (0, eval)(`(${f})`) }) }), { o, f: fn && String(fn) }),
    /** 在页面里做点事、读点东西：fn 拿到场景 S */
    look: (fn, arg) => page.evaluate(({ f, arg }) => (0, eval)(`(${f})`)(globalThis.__vr.cur, arg), { f: String(fn), arg }),
    /** 在这之前登记好要数的事件，之后 look((S) => __log) 读。每开一局要重新叫 */
    log: (names) => page.evaluate((l) => { const S = globalThis.__vr.cur, L = (globalThis.__log = []); for (const e of l) S.bus.on(e, (x) => L.push([e, +S.t.toFixed(2), typeof x === 'object' && x ? { id: x.id, why: x.why, cause: x.cause, how: x.how } : x])); }, names),
    ok(cond, msg) { notes.push(`${cond ? '过' : '没过'}  ${msg}`); return !!cond; }, say(msg) { notes.push('    ' + msg); },
    async shot(name) { if (a.shots) await g.shot(join(resolve(ROOT, a.shots), `${name}-${a.lang || 'zh'}${a.view ? '-' + a.view : ''}.png`)); },
  };
}

export async function stories(names) {
  const list = []; for (const f of readdirSync(DIR).filter((n) => n.endsWith('.mjs')).map((n) => n.slice(0, -4)).filter((n) => !SPECIAL.has(n)).sort()) if (existsSync(join(DIR, f + '.mjs'))) for (const s of (await import(join(DIR, f + '.mjs'))).default) list.push({ ...s, group: f });
  return list.filter((s) => names.some((n) => n === 'all' || n === s.id || n === s.group));
}

if (isMain(import.meta.url)) {
  const a = cli(), names = (a._[0] || 'all').split(','), list = await stories(names); if (!list.length) { console.log('没有这个剧本：' + names.join(',')); process.exit(2); }
  const view = SCREENS[a.view] || { w: 1280, h: 800 }, pages = {}; let bad = 0;
  const open = async (draw) => { const g = await launch({ params: `debug&fresh&q=${draw ? 'high' : 'low'}&noloop${draw ? '' : '&norender'}`, w: view.w, h: view.h, scale: draw ? view.scale || 1 : 1, touch: !!view.touch, lang: a.lang || 'zh' }); await loadBots(g.page, ['big', 'road']); return g; };
  try {
    for (const s of list) {
      const draw = !!(s.draw || a.shots), g = (pages[draw] ||= await open(draw)), c = context(g, a), n0 = g.errors.length, t0 = Date.now(); for (const b of s.bots || []) await loadBots(g.page, [b]); await g.page.evaluate(() => globalThis.__big.map());
      try { await s.run(c); } catch (e) { c.ok(false, '剧本中断：' + String(e.stack || e).slice(0, 500)); } const err = [...new Set(g.errors.slice(n0))]; if (err.length) c.ok(false, '页面报错：' + err.slice(0, 3).join(' | ').slice(0, 900));
      const fail = c.notes.filter((x) => x.startsWith('没过')); if (fail.length) bad++; console.log(`${fail.length ? '没过' : '过'}  ${s.id}  ${((Date.now() - t0) / 1000).toFixed(0)} 秒`); for (const x of a.v ? c.notes : fail) console.log('    ' + x);
    }
  } finally { for (const g of Object.values(pages)) await g.close(); }
  console.log(bad ? `\n没过 ${bad} 个剧本` : '\n全过'); process.exit(bad ? 1 : 0);
}
