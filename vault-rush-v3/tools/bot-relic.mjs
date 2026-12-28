// 老物件逐件剧本：听见 → 找到 → 店主开门 → 拿起 → 绑上车顶，脾气触发一次、救命一次。剧本写在 tools/bots/chase.js 的 relicScripts 里。
//   node tools/bot-relic.mjs [--id=all|pot,parrot-lie|cannon-3] [--seed=5] [--seeds=1] [--place=…] [--lang=en] [--json]
//   --seeds=N：每段换 N 个种子各来一遍（房间、锁门、店主站的门都跟着变）
// 退出码 0 = 全过
import { openGame } from './bot-heist.mjs';

const arg = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('='))), want = (arg.id || 'all').split(','), g = await openGame({ params: 'debug&fresh&q=low&noloop&norender', lang: arg.lang }); let bad = 0, n = 0;
try {
  const ids = await g.page.evaluate(async () => { await import('/tools/bots/chase.js'); return __relicBot.names(); });
  for (const id of ids) for (let k = 0; k < (+arg.seeds || 1); k++) {
    if (!want.includes('all') && !want.some((w) => id === w || id.startsWith(w + '-'))) continue; n++; g.errors.length = 0; const seed = (+arg.seed || 5) + k * 17;
    const r = await g.page.evaluate(([id, o]) => __relicBot.playRelic(id, o), [id, { seed, ...(arg.place && { place: arg.place }) }]).catch((e) => ({ id, pass: false, bad: [String(e).slice(0, 400)] })), err = [...new Set(g.errors.map(String))].filter((e) => !/favicon/.test(e)); if (err.length) { r.pass = false; r.err = [r.err, ...err.slice(0, 3)].filter(Boolean).map((e) => e.slice(0, 400)); }
    if (!r.pass) bad++; const { pass, bad: b, ok, id: _i, ...rest } = r; void ok; void _i; if (!pass || !arg.quiet) console.log(`${pass ? '过  ' : '没过'} ${id} #${seed}${b?.length ? '  × ' + b.join('、') : ''}  ${JSON.stringify(rest).slice(0, arg.json ? 9999 : 460)}`);
  }
} finally { await g.close(); }
console.log(`${n} 段：${n - bad} 过，${bad} 没过`); process.exit(bad ? 1 : 0);
