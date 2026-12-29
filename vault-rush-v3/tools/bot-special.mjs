// 特殊地点的自动试玩：摆场面、叫司机、断言。剧本在 tools/story/ 里：文件 export default [{ id:'casino-feed', run(ctx) }]，run 里用 ctx 的那几样。
//   node tools/bot-special.mjs [casino|casino-feed,casino-all…] [--seeds=40] [--lang=en] [--shots=目录] [--view=deck|ipadl|ip13] [--v]
//   casino 全部赌场剧本；写剧本名只跑那几个
// 默认不渲染（norender），每个剧本新开一局；有一条断言没过退出码就是 1。
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { cli, isMain, launch, loadBots, ROOT, SCREENS } from './drive.mjs';

const PLAY = async ({ start, run }) => { await globalThis.__vr.debug.start(start); if (!run) return null; return globalThis.__bots.run(run); };

/** 剧本用得上的东西。每次 play 新开一局 */
export function context(g, a) {
  const { page, errors } = g, notes = [];
  return {
    page, args: a, lang: a.lang || 'zh', notes, errors,
    /** 开一局。run 不写就只进场不玩 */
    start: (start, run = null) => page.evaluate(PLAY, { start: { place: 'casino', ch: 6, gear: 'fair', tier: 1, seed: 5, ...start }, run }),
    /** 接着玩刚才那一局 */
    go: (run) => page.evaluate((r) => globalThis.__bots.run(r), run),
    /** 在页面里读一点东西：fn 拿到场景 S */
    look: (fn, arg) => page.evaluate(({ f, arg }) => (0, eval)(`(${f})`)(globalThis.__vr.cur, arg), { f: String(fn), arg }),
    ok(cond, msg) { notes.push(`${cond ? '过' : '没过'}  ${msg}`); if (!cond) this.bad = true; return !!cond; },
    async shot(name) { if (!a.shots) return; await g.shot(join(resolve(ROOT, a.shots), `${name}-${a.lang || 'zh'}${a.view ? '-' + a.view : ''}.png`)); },
  };
}

export async function stories(names) {
  const list = []; for (const f of ['casino', 'mansion', 'mint', 'port']) { const p = join(ROOT, 'tools/story', f + '.mjs'); if (existsSync(p)) for (const s of (await import(p)).default) list.push({ ...s, group: f }); }
  return list.filter((s) => names.some((n) => n === 'all' || n === s.id || n === s.group));
}

if (isMain(import.meta.url)) {
  const a = cli(), names = (a._[0] || 'casino').split(','), list = await stories(names); if (!list.length) { console.log('没有这个剧本：' + names.join(',')); process.exit(2); }
  const view = SCREENS[a.view] || { w: 1280, h: 800 }, render = !!a.shots; let bad = 0; const g = await launch({ params: `debug&fresh&q=${render ? 'high' : 'low'}&noloop${render ? '' : '&norender'}`, w: view.w, h: view.h, scale: render ? view.scale || 1 : 1, touch: !!view.touch, lang: a.lang || 'zh' });
  try {
    await loadBots(g.page, ['casino', 'mansion', 'mint', 'port']);
    for (const s of list) {
      const c = context(g, a), n0 = g.errors.length, t0 = Date.now(); try { await s.run(c); } catch (e) { c.ok(false, '剧本中断：' + String(e.stack || e).slice(0, 500)); } const err = [...new Set(g.errors.slice(n0))]; if (err.length) c.ok(false, '页面报错：' + err.slice(0, 3).join(' | ').slice(0, 900));
      const fail = c.notes.filter((x) => x.startsWith('没过')); if (fail.length) bad++; console.log(`${fail.length ? '没过' : '过'}  ${s.id}  ${((Date.now() - t0) / 1000).toFixed(0)} 秒`); for (const x of a.v ? c.notes : fail) console.log('    ' + x); if (s.sum) console.log('    ' + s.sum(c));
    }
  } finally { await g.close(); }
  console.log(bad ? `\n没过 ${bad} 个剧本` : '\n全过'); process.exit(bad ? 1 : 0);
}
