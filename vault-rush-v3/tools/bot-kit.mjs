// 口袋道具逐件剧本：摆好位置、照人那样按键、最后对数。剧本写在 tools/bots/kit.js 的 scripts 里。
//   node tools/bot-kit.mjs [wok-shot,hammer-wall|tray|all] [--place=jewel] [--seed=7] [--lang=en] [--json]
// 退出码 0 = 全过。skip = 这件事要等别的包（锁门、盖板）才试得了，不算失败
import { openGame } from './bot-heist.mjs';

const arg = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('='))), want = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2].split(',') : ['all'];
const touch = arg.level !== undefined, g = await openGame({ touch, params: 'debug&fresh&q=' + (touch ? 'auto' : 'low') + '&noloop&norender', lang: arg.lang }); let bad = 0, skip = 0, n = 0;
try {
    if (touch) await g.page.evaluate(l => {
      const e = __vr.engine; __vr.input.use('touch'); e.frozen = true; e.stood = {}; e.start = l; e.saved = { street:l, heist:l, escape:l }; e._level(l);
      if (!e.fastPath || e.level !== l) throw Error('没有切到触屏自动档');
    },+arg.level);
  const ids = await g.page.evaluate(async () => { await import('/tools/bots/kit.js'); return Object.keys(__kitBot.scripts); });
  for (const id of ids) {
    if (!want.includes('all') && !want.some((w) => id === w || id.startsWith(w))) continue; n++; g.errors.length = 0;
    const r = await g.page.evaluate(([id, o]) => __kitBot.play(id, o), [id, { ...(arg.place && { place: arg.place }), ...(arg.seed && { seed: +arg.seed }) }]).catch((e) => ({ id, pass: false, bad: [String(e).slice(0, 400)] })), err = [...new Set(g.errors.map(String))].filter((e) => !/favicon/.test(e)); if (err.length) { r.pass = false; r.err = [r.err, ...err.slice(0, 3)].filter(Boolean).map((e) => e.slice(0, 300)); }
    if (r.skip) skip++; else if (!r.pass) bad++; const { pass, bad: b, ok, sign, has, ...rest } = r; delete rest.id; console.log(`${r.skip ? '跳过' : pass ? '过  ' : '没过'} ${id}${b?.length ? '  × ' + b.join('、') : ''}  ${JSON.stringify(rest).slice(0, arg.json ? 9999 : 420)}`); void ok; void sign; void has;
  }
} finally { await g.close(); }
console.log(`${n} 段：${n - bad - skip} 过，${bad} 没过，${skip} 跳过`); process.exit(bad ? 1 : 0);
