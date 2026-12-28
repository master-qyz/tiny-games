// 追逐小试玩的页面走查（开浏览器，不进 npm test）：开始页一屏看不看得全、回车会不会按错按钮、两个标签页会不会互相盖成绩、没打满十单有没有漏出标准。
// node tools/trial-pages.mjs [--shots=目录]　有一处不对就以 1 退出
process.env.VITE_TRIAL = 'chase';
import { mkdirSync } from 'node:fs';
const { launch } = await import('./drive.mjs'), OUT = process.argv.find((a) => a.startsWith('--shots='))?.slice(8); if (OUT) mkdirSync(OUT, { recursive: true });
let bad = 0; const ok = (c, t, x = '') => { console.log(c ? '  好' : '  !! 不对', t, x); if (!c) bad++; };
const g = await launch({ params: 'debug&fresh&q=low&norender', w: 1080, h: 810 }), { page, url } = g, ctx = page.context();
const boot = (p) => p.waitForFunction(() => globalThis.__vr?.cur && !__vr.switching && !document.getElementById('boot'));
const open = async (p, q) => { await p.goto(`${url}?q=low&norender${q}`); await boot(p); await p.waitForTimeout(300); };
/** 一本打了 n 单的账，直接放进手里那一份（真存档，不是假账本） */
const fill = (p, n) => p.evaluate(async (n) => { const { record } = await import('/src/trial/log.js'), s = __vr.state; for (let i = 0; i < n; i++) record(s.d.chase, { plan: { cut: 'front', spot: 'right' }, cargo: [{ type: 'cash', value: 9e4 }, { type: 'trophy', value: 5e4, quality: 0.9 }], grabs: 0, stats: { insure: 0.6 }, chase: { cut: 'front', spot: 'right', took: true, secs: 12, takeSecs: 12.5, home: true, q: 0.9, near: 2, how: 'leap' } }); s.save(); }, n);
const saved = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('vault-rush-chase-v1')).chase), now = (p) => p.evaluate(() => ({ name: __vr.name, mode: __vr.cur?.mode, stack: __vr.ui.stack.length, full: !!document.fullscreenElement }));
try {
  console.log('开始页：一屏看得全'); // 触屏的几格要用真触屏的浏览器环境：style.css 在 pointer: coarse 时字会大一号，拿鼠标环境量，1080×810 切掉半排操作说明也量不出来
  const tab = await (await g.browser.newContext({ hasTouch: true, viewport: { width: 1080, height: 810 } })).newPage(); await open(tab, '&debug&fresh');
  for (const [w, h, p] of [[1080, 735, tab], [1080, 810, tab], [1180, 735, page], [1180, 820, tab], [1194, 834, tab], [1366, 1024, tab], [1024, 690, tab], [1280, 720, page], [820, 1100, tab], [810, 1080, tab], [390, 664, tab]]) {
    await p.setViewportSize({ width: w, height: h }); await p.evaluate((t) => { __vr.input.touch = t; __vr.cur.open('start'); }, p === tab); await p.waitForTimeout(250);
    const r = await p.evaluate(() => { const i = document.querySelector('.tc-in'), k = document.querySelector('.tc-keys').getBoundingClientRect(), b = document.querySelector('.tc-go').getBoundingClientRect(); return { cut: i.scrollHeight - i.clientHeight, keys: k.bottom <= i.getBoundingClientRect().bottom, btn: b.bottom <= innerHeight }; });
    ok(r.cut <= 0 && r.keys && r.btn, `${w}×${h}${p === tab ? '' : ' 键盘'}`, r.cut > 0 ? `切掉 ${r.cut} 像素` : ''); if (OUT) await p.screenshot({ path: `${OUT}/start-${w}x${h}.png` });
  }
  await tab.context().close();
  await page.setViewportSize({ width: 1180, height: 735 });

  console.log('回车：点过别的按钮以后，仍然是主按钮'); await open(page, '&debug'); await fill(page, 3);
  const enter = async (what, wait = 700) => { await page.waitForTimeout(wait); await page.keyboard.press('Enter'); const go = await page.waitForFunction(() => __vr.name === 'heist' && !__vr.switching, null, { timeout: 20000 }).then(() => true, () => false), s = await now(page); ok(go, what, go ? '' : JSON.stringify(s)); if (go) await page.evaluate(() => __vr.go('hub', { mode: 'result' })); await page.waitForFunction(() => __vr.name === 'hub' && !__vr.switching); };
  const show = async (m) => { await page.evaluate((k) => __vr.cur.open(k), m); await page.waitForTimeout(200); };
  await show('result'); await page.click('.tc-rate[data-k=tell]'); await enter('点了评价'); ok((await saved(page)).runs.at(-1).rate === 'tell', '评价还在');
  await show('result'); await page.focus('.tc-rate[data-k=ok]'); await page.keyboard.press('Enter'); await page.waitForTimeout(100); ok((await saved(page)).runs.at(-1).rate === 'ok', '用 Tab 选到评价上，头一下回车是选它'); await enter('再一下回车就往下走'); ok((await saved(page)).runs.at(-1).rate === 'ok', '没有把评价收回');
  await show('result'); await page.click('.tc-round[aria-label=设置]'); await page.waitForTimeout(200); await page.keyboard.press('Escape'); await page.waitForTimeout(300); if ((await now(page)).stack) await page.click('.modal-btns button'); await enter('开关过设置');
  await show('start'); await page.click('[data-full]'); await page.waitForTimeout(400); const f0 = (await now(page)).full; if ((await now(page)).stack) await page.click('.modal-btns button'); await enter('点过全屏'); ok((await now(page)).full === f0, '没有退出全屏'); await show('start'); await enter('开始页刚出来就按', 250); await page.evaluate(() => document.fullscreenElement && document.exitFullscreen());

  console.log('成绩单：没打满不给看标准'); await show('sum'); const txt = () => page.evaluate(() => document.querySelector('.tc').innerText); ok(!/标准|过关|还没定/.test(await txt()), '打了 3 单');
  if (OUT) await page.screenshot({ path: `${OUT}/sum-3.png` }); await fill(page, 7); await show('sum'); ok(/四条标准/.test(await txt()), '打满十单'); await fill(page, 5); await page.setViewportSize({ width: 1080, height: 735 }); await show('sum'); ok(await page.evaluate(() => { const i = document.querySelector('.tc-in'); return i.scrollHeight <= i.clientHeight; }), '加玩五单也不用往下翻'); if (OUT) await page.screenshot({ path: `${OUT}/sum-15.png` });

  console.log('两个标签页'); const B = await ctx.newPage(); await open(B, ''); ok((await saved(B)).n === 15, '新页读到 15 单'); await fill(B, 2); ok((await saved(B)).n === 17, '新页又打了 2 单'); await page.waitForTimeout(600);
  await page.evaluate(() => __vr.state.save()); ok((await saved(page)).n === 17, '旧页存盘以后还是 17 单'); await page.bringToFront(); await page.waitForTimeout(600); ok(/17/.test(await page.evaluate(() => { __vr.cur.open('sum'); return String(__vr.cur.book.n); })), '旧页自己也换成了 17 单'); await B.close();
  ok(!g.errors.length, '控制台零报错', [...new Set(g.errors)].slice(0, 4).join('\n'));
} finally { await g.close(); }
console.log(bad ? `有 ${bad} 处不对` : '全部对'); process.exit(bad ? 1 : 0);
