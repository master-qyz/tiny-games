// 一次跑一整组检查：同时开 3 个，最后只打一张表。有一项没过退出码就是 1。每项的完整输出在 .shots/run/<名字>.txt。
//   node tools/run.mjs page          真页面：按钮、焦点、漏翻、乱码、性能、来回不漏、成品大小（约 12 分钟）
//   node tools/run.mjs bots          机器人：六家银行、撤离、追逐，以及 tools/bot-*.mjs 里后来加的每一个
//   node tools/run.mjs all           npm test ＋ 上面两组 ＋ 整局通关 ＋ 等待时间 ＋ 截图对照（上线前）
//   --only=btn,focus 只跑这几项；--par=2 同时几个；--dist=dist 成品在哪；--list 只看有哪些
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cli, isMain, ROOT } from './drive.mjs';
const T = join(ROOT, 'tools'), OUT = join(ROOT, '.shots/run'), LAST = join(OUT, 'last.json');

/** [名字, 参数…]。warn：只提醒，不算没过 */
function jobs(group, dist) {
  const has = (f) => existsSync(join(T, f)), page = [['btn', 'btn-scan.mjs'], ['focus', 'focus-scan.mjs'], ['zh', 'zh-live.mjs'], ['ui', 'ui-scan.mjs'], ['perf', 'perf.mjs', '--check'], ['leak', 'leak.mjs'], ['size', 'size.mjs', `--dist=${dist}`]];
  const bots = readdirSync(T).filter((f) => /^bot-.*\.mjs$/.test(f) && f !== 'bot-all.mjs').sort().map((f) => [f.slice(0, -4), f]), rest = [['load', 'load.mjs', `--dist=${dist}`], ['bot-all', 'bot-all.mjs'], ['ref', 'shots-ref.mjs']], test = [['test', '--test', ...readdirSync(T).filter((f) => f.endsWith('.test.mjs')).map((f) => join(T, f))]];
  return (group === 'page' ? page : group === 'bots' ? bots : [...test, ...page, ...bots, ...rest]).filter((j) => j[1] === '--test' || has(j[1]));
}
const one = (name, args) => new Promise((res) => {
  const t0 = performance.now(), p = spawn(process.execPath, args[0] === '--test' ? args : [join(T, args[0]), ...args.slice(1)], { cwd: ROOT }); let out = ''; p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
  const stop = setTimeout(() => { out += '\n超过 20 分钟，停掉了'; p.kill(); }, 12e5); p.on('close', (code) => { clearTimeout(stop); writeFileSync(join(OUT, name + '.txt'), out); res({ name, ok: code === 0, secs: (performance.now() - t0) / 1000, last: out.trim().split('\n').at(-1)?.slice(0, 90) || '' }); });
});
if (isMain(import.meta.url)) {
  const a = cli(), group = a._[0] || 'page'; if (!/^(page|bots|all)$/.test(group)) { console.log('用法：node tools/run.mjs page|bots|all [--only=btn,focus]'); process.exit(2); }
  const only = a.only ? a.only.split(',') : null, list = jobs(group, a.dist || 'dist').filter((j) => !only || only.some((o) => j[0] === o || j[0] === 'bot-' + o)); if (a.list) { console.log(list.map((j) => j.join(' ')).join('\n').slice(0, 4000)); process.exit(0); }
  mkdirSync(OUT, { recursive: true }); const old = existsSync(LAST) ? JSON.parse(readFileSync(LAST, 'utf8')) : {}, q = [...list], rows = [];
  await Promise.all(Array.from({ length: Math.min(+a.par || 3, q.length) }, async () => { while (q.length) { const [name, ...args] = q.shift(); const r = await one(name, args); rows.push(r); console.log(`${r.ok ? '过' : '没过'}  ${name}  ${r.secs.toFixed(0)} 秒`); } }));
  console.log('\n' + ['项目'.padEnd(12), '结果', '用时', '比上次', '最后一句'].join('\t')); for (const j of list) { const r = rows.find((x) => x.name === j[0]), d = old[r.name] ? r.secs / old[r.name] - 1 : null; console.log([r.name.padEnd(14), r.ok ? '过' : '没过', `${r.secs.toFixed(0)} 秒`, d === null ? '—' : `${d > 0 ? '+' : ''}${(d * 100).toFixed(0)}%`, r.last].join('\t')); }
  writeFileSync(LAST, JSON.stringify({ ...old, ...Object.fromEntries(rows.map((r) => [r.name, Math.round(r.secs)])) })); const bad = rows.filter((r) => !r.ok); console.log(bad.length ? `\n没过 ${bad.length} 项：${bad.map((r) => r.name).join('、')}　完整输出在 .shots/run/` : '\n全过'); process.exit(bad.length ? 1 : 0);
}
