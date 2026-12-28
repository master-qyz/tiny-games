/**
 * 全屏与防放大：真实浏览器里走一遍。用法：node tests/e2e/full.mjs [电脑] [安卓] [苹果] [放大]（缺省全跑，互相独立、并行）
 * 无头浏览器没有地址栏，能核对的是全屏状态、按键去向与点按结果；iPhone / iPad 用伪装的浏览器标识核对说明与进度携带。
 */
import { mkdirSync } from 'node:fs';
import { dist, launch, open, OUT, serve, sleep } from './lib.mjs';
mkdirSync(OUT, { recursive: true }); const pick = process.argv.slice(2), srv = await serve(dist()), b = await launch(), ok = (c, why) => { if (!c) throw new Error(why); }, runs = [];
const fs = g => g.ev(() => !!document.fullscreenElement), panel = g => g.ev(() => window.__app.ui.current), part = (n, o, f) => { if (!pick.length || pick.includes(n)) runs.push((async () => { const g = await open(b, srv.url, { name: n, ...o }); try { await f(g); } catch (e) { g.steps.push([n, false, e.message]); g.say('中断', n, e.message.slice(0, 200)); await g.shot('中断').catch(() => {}); } return g; })()); };
const toFs = (g, on, why) => g.until(on => !!document.fullscreenElement === on, on, 4000, why);

part('电脑', { w: 800, h: 480 }, async g => {
  const p = g.p; await p.locator('.title .fsb').waitFor(); await sleep(1500); await g.shot('标题');
  await g.step('标题按钮进出全屏', async () => { await p.locator('.fsb').click(); await toFs(g, true, '进全屏'); ok((await p.locator('.fsb').innerText()).includes('退出'), '按钮没变'); await p.locator('.fsb').click(); await toFs(g, false, '退全屏'); });
  await g.begin('电脑'); await g.grab();
  await g.step('局内 F11 进全屏，鼠标仍归镜头，菜单不弹', async () => { await g.key('F11'); await toFs(g, true, '进全屏'); await sleep(900); ok(!await panel(g), '弹出了 ' + await panel(g)); ok(await g.ev(() => window.__app.ctl.hud.locked.value), '鼠标锁定丢了'); });
  await g.step('全屏里短按 Esc 是开关菜单', async () => { await g.key('Escape'); await sleep(500); const a = await panel(g), f = await fs(g); ok(a === 'menu', '菜单没开 ' + a); await g.shot('全屏菜单'); await g.key('Escape'); await sleep(500); ok(!await panel(g), '菜单没关'); return f ? '仍在全屏' : '无头浏览器里 Esc 退了全屏'; });
  await g.step('被系统退出全屏会打开菜单（单机暂停）', async () => { if (!await fs(g)) { await g.key('F11'); await toFs(g, true, '进全屏'); } await sleep(900); await g.ev(() => document.exitFullscreen()); await toFs(g, false, '退'); await sleep(300); ok(await panel(g) === 'menu', '没开菜单'); });
  await g.step('菜单里点「全屏」', async () => { await p.locator('.menu .ln', { hasText: '全屏' }).click(); await toFs(g, true, '进全屏'); await p.locator('.menu .ln', { hasText: '退出全屏' }).click(); await toFs(g, false, '退'); ok(await panel(g) === 'menu', '菜单被顶掉'); });
  await g.step('Alt+Enter 可用且不弹聊天；设置里有开关', async () => { await p.locator('.menu .ln', { hasText: '设置' }).click(); await p.locator('.set .fbtn').click(); await toFs(g, true, '进全屏'); await g.shot('设置'); await p.keyboard.press('Alt+Enter'); await toFs(g, false, '退'); ok(await panel(g) === 'settings', '面板变了'); });
});
part('安卓', { w: 844, h: 390, touch: true }, async g => {
  const p = g.p; await g.step('标题按钮', async () => { await p.locator('.fsb').tap(); await toFs(g, true, '进'); await sleep(500); await p.locator('.fsb').tap(); await toFs(g, false, '退'); });
  await g.begin('安卓'); await sleep(800); await g.shot('局内');
  await g.step('小地图旁的按钮进全屏后收起', async () => { await p.locator('.h-tr .fs').tap(); await toFs(g, true, '进'); await sleep(400); ok(!await p.locator('.h-tr .fs').count(), '按钮还在'); ok(!await panel(g), '误开面板'); await g.shot('局内全屏'); });
  await g.step('小地图仍能点开舆图', async () => { await p.locator('.mini button').first().tap(); await g.until(() => window.__app.ui.current === 'map', null, 3000, '舆图'); await g.ev(() => window.__app.ui.close()); await sleep(500); });
  const c = await g.ctx.newCDPSession(p), T = (type, pts) => c.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) }), at = async s => { const r = await p.locator(s).boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  await g.step('左手推着摇杆，右手仍能点快捷栏与行囊', async () => {
    const h = await at('.hb >> nth=1'), bag = await at('.dock button[aria-label="行囊"]'), m0 = await g.me(); await T('touchStart', [[92, 288, 1]]); await T('touchMove', [[92, 240, 1]]); await g.until(([x, z]) => { const m = window.__app.store.me; return Math.hypot(m.x - x, m.z - z) > 0.8; }, [m0.x, m0.z], 8000, '摇杆带动角色');
    const was = m0.sel; await T('touchStart', [[92, 240, 1], [...h, 2]]); await sleep(60); await T('touchEnd', [[...h, 2]]);   /* touchEnd 里只列抬起的那根 */ await sleep(250); ok((await g.me()).sel !== was, '快捷栏没选中'); await T('touchStart', [[92, 240, 1], [...bag, 4]]); await sleep(60); await T('touchEnd', [[...bag, 4]]); await sleep(400); ok(await panel(g) === 'bag', '行囊没开'); await T('touchEnd', [[92, 240, 1]]); await g.ev(() => window.__app.ui.close()); await sleep(400);
  });
  await g.step('连点两下各算一次', async () => { const h = await at('.hb >> nth=0'), a = (await g.me()).sel; await p.touchscreen.tap(...h); const s1 = (await g.me()).sel; await sleep(90); await p.touchscreen.tap(...h); await sleep(200); const s2 = (await g.me()).sel; ok(s1 !== a && s2 !== s1, `选中 ${a}→${s1}→${s2}`); });
  await g.step('挨着的两格接着点，再回点一下也算数', async () => {
    /* 前两下离得近、隔得短，第二下由页面补发点击；半秒后真手指再点同一格，不能被当成重复的吞掉。机器忙时隔得不准，所以把页面的钟拨到恰好半秒后停住 */
    const l = await g.ev(async () => { const S = window.__app.store.hotSel; S.value = -1; await new Promise(r => setTimeout(r, 700)); const tap = i => { const e = document.querySelectorAll('.hb')[i], b = e.getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2, t = new Touch({ identifier: 1, target: e, clientX: x, clientY: y }), o = { bubbles: true, cancelable: true }, P = { ...o, pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y }; e.dispatchEvent(new PointerEvent('pointerdown', P)); e.dispatchEvent(new TouchEvent('touchstart', { ...o, touches: [t], changedTouches: [t] })); e.dispatchEvent(new PointerEvent('pointerup', P)); return e.dispatchEvent(new TouchEvent('touchend', { ...o, touches: [], changedTouches: [t] })); };
      const out = [tap(0), tap(1)], t0 = performance.now(); performance.now = () => t0 + 500; return { out, a: S.value }; });
    try { ok(l.out[0] && !l.out[1] && l.a === 1, '第二下没由页面补发 ' + JSON.stringify(l)); await sleep(300); await p.touchscreen.tap(...await at('.hb >> nth=1')); await sleep(600); ok((await g.me()).sel === -1, '回点的一下被吞掉，还选着 ' + (await g.me()).sel); } finally { await g.ev(() => { delete performance.now; }); }
  });
  await g.step('手势退出全屏会打开菜单', async () => { await g.ev(() => document.exitFullscreen()); await toFs(g, false, '退'); await sleep(400); ok(await panel(g) === 'menu', '没开菜单'); await g.shot('菜单'); });
});
part('放大', { w: 844, h: 390, touch: true }, async g => {
  const p = g.p, c = await g.ctx.newCDPSession(p); await g.begin('放大'); await sleep(600);
  await g.step('页面被放大时画面与点按都不走样，松手后着手还原', async () => {
    await g.ev(() => { document.querySelector('meta[name=viewport]').content = 'width=device-width, initial-scale=1'; }); await sleep(200); const cell = await p.locator('.hb').nth(1).boundingBox(); for (let i = 0; i < 20 && await g.ev(() => visualViewport.scale) < 1.5; i++) { await c.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1.8 }); await sleep(300); }   /* 改写的 viewport 生效前，放大会被忽略 */ await g.until(() => visualViewport.scale > 1.5 && document.getElementById('game').style.transform, null, 5000, '放大后的补偿').catch(() => {}); await sleep(100);
    const z = await g.ev(() => ({ s: visualViewport.scale, t: document.getElementById('game').style.transform, q: document.getElementById('game').getBoundingClientRect().width * visualViewport.scale })); ok(z.s > 1.5, '没放大成 ' + z.s); ok(z.t && Math.abs(z.q - 844) < 3, '没补偿 ' + JSON.stringify(z)); await g.shot('放大时');
    // 按画面上的位置点：调试协议的坐标会再乘放大倍数，先除掉
    const T = (type, x, y) => c.send('Input.dispatchTouchEvent', { type, touchPoints: [{ x: x / z.s, y: y / z.s, id: 1 }] }), tap = async (x, y) => { await T('touchStart', x, y); await sleep(50); await T('touchEnd', x, y); await sleep(250); };
    await g.ev(() => { window.__hit = null; document.querySelector('.tl').addEventListener('pointerdown', e => { window.__hit = [e.clientX, e.clientY]; }, { once: true }); window.__meta = []; new MutationObserver(() => window.__meta.push(document.querySelector('meta[name=viewport]').content)).observe(document.querySelector('meta[name=viewport]'), { attributes: true }); }); await tap(430, 120); const hit = await g.ev(() => window.__hit); ok(hit && Math.hypot(hit[0] - 430, hit[1] - 120) < 3, '坐标没换算 ' + hit);
    const sel = (await g.me()).sel; await tap(cell.x + cell.width / 2, cell.y + cell.height / 2); ok((await g.me()).sel !== sel, '放大时点不中快捷栏'); const w = await g.ev(() => window.__meta); ok(w.length >= 2 && /maximum-scale=1\.001/.test(w[0]) && /user-scalable=no/.test(w.at(-1)), '松手后没有改写 viewport ' + JSON.stringify(w));
    await c.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 }); await g.until(() => visualViewport.scale < 1.02 && !document.getElementById('game').style.transform, null, 5000, '撤掉补偿').catch(() => {}); const e = await g.ev(() => [visualViewport.scale, document.getElementById('game').style.transform]); ok(e[0] < 1.02 && !e[1], '补偿没撤 ' + e);   // 无头浏览器被强制放大后不理会改写的 viewport，还原这一下只能代劳
    return `放大 ${z.s.toFixed(1)} 倍时照常可玩`;
  });
});
if (!pick.length || pick.includes('苹果')) runs.push((async () => {
  const ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1', mk = home => b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, userAgent: ua, locale: 'zh-CN' }).then(async x => { if (home) await x.addInitScript(() => Object.defineProperty(navigator, 'standalone', { get: () => true })); return x; });
  const g = await open(b, srv.url, { ctx: await mk(false), touch: true, name: '苹果' }), p = g.p; let url = '', me;
  try {
    await g.begin('苹果'); await g.cheat('lv 7'); await sleep(400);
    await g.step('菜单里给出主屏幕说明，进度挂上网址', async () => { await g.ev(() => window.__app.ui.open('menu')); await p.locator('.menu .ln', { hasText: '怎么全屏' }).tap(); await p.locator('.fguide .steps').waitFor(); await g.until(() => location.hash.startsWith('#carry='), null, 8000, '网址带上进度'); await sleep(300); await g.shot('说明'); ok(!await fs(g), '不该进浏览器全屏'); url = p.url(); me = await g.ev(() => JSON.parse(localStorage.getItem('sr.id')).token); ok((await p.locator('link[rel=manifest]').getAttribute('href')).includes('home.'), '清单没换'); return `网址 ${url.length} 字`; }, true);
    const h = await open(b, url, { ctx: await mk(true), touch: true, name: '苹果桌面' }); g.logs.push(...h.logs);
    await g.step('从图标打开：没有全屏按钮，存档与身份都在', async () => { await h.p.locator('.title nav').waitFor(); await sleep(1300); await h.shot('标题'); ok(!h.p.url().includes('#'), '网址没清'); ok(!await h.p.locator('.fsb').count(), '还有全屏按钮'); ok(await h.ev(() => JSON.parse(localStorage.getItem('sr.id')).token) === me, '身份不对'); await h.p.getByText('继续').first().tap(); await h.ready(); const m = await h.me(); ok(m.lv === 7, '等级 ' + m.lv); await h.shot('局内'); });
    await g.step('再从图标打开，不会盖掉新进度', async () => { await h.cheat('lv 11'); await h.until(() => window.__app.store.profile.value.lv === 11, null, 5000, '升到 11 级'); const t = await h.ev(() => { const t = window.__app.store.savedAt.value; window.__app.send({ c: 'save' }); return t; }); await h.until(t => window.__app.store.savedAt.value !== t, t, 8000, '存档'); await sleep(500); await h.p.goto('about:blank'); await h.p.goto(url); await h.p.waitForFunction(() => window.__app); await h.p.locator('.title nav').waitFor(); await h.p.getByText('继续').first().tap(); await h.ready(); const m = await h.me(); ok(m.lv === 11, '被旧存档盖掉了 ' + m.lv); });
    const o = await open(b, url, { name: '旁人' }); await g.step('别人在普通浏览器里打开这个网址，不会顶用身份', async () => { ok(await o.ev(() => JSON.parse(localStorage.getItem('sr.id') ?? '{}').token) !== me, '身份泄给了别人'); ok(!o.p.url().includes('#'), '网址没清'); });
  } catch (e) { g.steps.push(['苹果', false, e.message]); await g.shot('中断').catch(() => {}); } return g;
})());
let bad = 0; for (const g of await Promise.all(runs)) { console.log('\n── ' + g.tag); bad += g.report(); } await b.close(); srv.close(); process.exit(bad ? 1 : 0);
