// 扫描基地每个标签、每家银行和设置页，找出印成文字的 null / undefined / [object …]
// 用法：node tools/ui-scan.mjs [已解锁几家银行 0~6]
import { launch } from './drive.mjs';
const [stage = '0'] = process.argv.slice(2);
const g = await launch({ params: 'debug&fresh&noloop&norender&q=low&mode=hub', w: 1000, h: 640 }); const p = g.page;
const r = await p.evaluate(async (stage) => {
  const bad = [], s = __vr.state, scan = (tag) => { const w = document.createTreeWalker(document.getElementById('ui'), NodeFilter.SHOW_TEXT); while (w.nextNode()) if (/\[object|\bnull\b|undefined|NaN|function|=>|Infinity/.test(w.currentNode.data)) bad.push(tag + ': ' + w.currentNode.data.slice(0, 80)); };
  for (let i = 0; i < +stage; i++) s.d.banks[i] = { unlocked: true, wins: 3, sec: 0, maxSec: 2, best: 5e4 }; if (+stage) { s.d.cash = 10 ** (3 + +stage * 1.3); s.d.stat.runs = 9; } s.touch(); await __vr.go('escape', { run: __vr.fakeRun(0) }); await __vr.go('hub', { mode: 'hub' });
  const tabs = document.querySelectorAll('.tab').length, open = [];
  for (let t = 0; t < tabs; t++) { document.querySelectorAll('.tab')[t].click(); __vr.fast(1.2); scan('标签' + t); if (t === 0) for (let i = 0; i < 6; i++) { document.querySelectorAll('.stamp')[i]?.click(); __vr.fast(0.4); open.push(document.querySelector('.go-btn span').textContent); scan('银行' + i); } }
  document.querySelector('.tb-gear:not(.tb-fs)')?.click(); await new Promise((r) => setTimeout(r, 300)); scan('设置'); const set = document.querySelector('.set-full')?.textContent;
  return { tabs, open, set, bad };
}, stage);
console.log('阶段', stage, JSON.stringify(r), g.errors); await g.close(); process.exit(r.bad.length || g.errors.length ? 1 : 0);
