// 吸尘器剧本：跑过三处架子不停步、带喇叭、吸满装车、手里有东西不吸、地上的散钞、隔墙、喂老虎、头一回的提示。剧本写在 tools/bots/vacuum.js。
//   node tools/kit/vacuum.mjs [vac-run,vac-full|all] [--seed=7] [--lang=en] [--json]        退出码 0 = 全过
import { openGame } from '../bot-heist.mjs';

const arg = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('='))), want = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2].split(',') : ['all'];
const g = await openGame({ params: 'debug&fresh&q=low&noloop&norender', lang: arg.lang }); let bad = 0, skip = 0, n = 0;
try {
  const ids = await g.page.evaluate(async () => { await import('/tools/bots/vacuum.js'); return Object.keys(__vacBot.scripts); });
  for (const id of ids) {
    if (!want.includes('all') && !want.includes(id)) continue; n++; g.errors.length = 0;
    const r = await g.page.evaluate(([id, o]) => __vacBot.play(id, o), [id, { ...(arg.seed && { seed: +arg.seed }), ...(arg.place && { place: arg.place }) }]).catch((e) => ({ id, pass: false, bad: [String(e).slice(0, 400)] })), err = [...new Set(g.errors.map(String))].filter((e) => !/favicon/.test(e)); if (err.length) { r.pass = false; r.err = [r.err, ...err.slice(0, 3)].filter(Boolean).map((e) => e.slice(0, 300)); }
    if (r.skip) skip++; else if (!r.pass) bad++; const { pass, bad: b, ok, id: _, ...rest } = r; console.log(`${r.skip ? '跳过' : pass ? '过  ' : '没过'} ${id}${b?.length ? '  × ' + b.join('、') : ''}  ${JSON.stringify(rest).slice(0, arg.json ? 9999 : 460)}`); void ok; void _;
  }
} finally { await g.close(); }
console.log(`${n} 段：${n - bad - skip} 过，${bad} 没过，${skip} 跳过`); process.exit(bad ? 1 : 0);
