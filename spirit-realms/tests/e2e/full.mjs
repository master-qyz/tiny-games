/**
 * 全屏与防放大、角色界面：真实浏览器里走一遍。用法：node tests/e2e/full.mjs [电脑] [安卓] [苹果] [放大] [角色] [角色触屏]（缺省全跑，互相独立、并行）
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
  await g.begin('安卓'); await sleep(800); await g.shot('局内'); /* 下面几步拿快捷格当靶子点，换成八格 */ await g.ev(() => { window.__app.settings.quick.value = window.__app.settings.fan.value = false; }); await sleep(300);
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
  const p = g.p, c = await g.ctx.newCDPSession(p); await g.begin('放大'); await g.ev(() => { window.__app.settings.quick.value = window.__app.settings.fan.value = false; }); await sleep(600);
  await g.step('页面被放大时画面与点按都不走样，松手后着手还原', async () => {
    await g.ev(() => { document.querySelector('meta[name=viewport]').content = 'width=device-width, initial-scale=1'; }); await sleep(200); const cell = await p.locator('.hb').nth(1).boundingBox(); for (let i = 0; i < 20 && await g.ev(() => visualViewport.scale) < 1.5; i++) { await c.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1.8 }); await sleep(300); }   /* 改写的 viewport 生效前，放大会被忽略 */ await g.until(() => visualViewport.scale > 1.5 && document.getElementById('game').style.transform, null, 5000, '放大后的补偿').catch(() => {}); await sleep(100);
    const z = await g.ev(() => ({ s: visualViewport.scale, t: document.getElementById('game').style.transform, q: document.getElementById('game').getBoundingClientRect().width * visualViewport.scale })); ok(z.s > 1.5, '没放大成 ' + z.s); ok(z.t && Math.abs(z.q - 844) < 3, '没补偿 ' + JSON.stringify(z)); await g.shot('放大时');
    // 按画面上的位置点：调试协议的坐标会再乘放大倍数，先除掉
    const T = (type, x, y) => c.send('Input.dispatchTouchEvent', { type, touchPoints: [{ x: x / z.s, y: y / z.s, id: 1 }] }), tap = async (x, y) => { await T('touchStart', x, y); await sleep(50); await T('touchEnd', x, y); await sleep(250); };
    await g.ev(() => { window.__hit = null; document.querySelector('.tl').addEventListener('pointerdown', e => { window.__hit = [e.clientX, e.clientY]; }, { once: true }); window.__meta = []; new MutationObserver(() => window.__meta.push(document.querySelector('meta[name=viewport]').content)).observe(document.querySelector('meta[name=viewport]'), { attributes: true }); }); await tap(430, 120); const hit = await g.ev(() => window.__hit); ok(hit && Math.hypot(hit[0] - 430, hit[1] - 120) < 3, '坐标没换算 ' + hit);
    const sel = (await g.me()).sel; let hitCell = false;
    /* 上一下松手后页面会着手还原，恰好在还原途中点下去会落空：已经还原了就重新放大再点 */
    for (let n = 0; n < 5 && !hitCell; n++) {
      for (let i = 0; i < 12 && !await g.ev(() => visualViewport.scale > 1.5 && !!document.getElementById('game').style.transform); i++) { await g.ev(() => { document.querySelector('meta[name=viewport]').content = 'width=device-width, initial-scale=1'; }); await c.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1.8 }); await sleep(300); }
      await tap(cell.x + cell.width / 2, cell.y + cell.height / 2); hitCell = (await g.me()).sel !== sel; if (!hitCell) await sleep(700);
    }
    ok(hitCell, '放大时点不中快捷栏'); const w = await g.ev(() => window.__meta); ok(w.length >= 2 && /maximum-scale=1\.001/.test(w[0]) && w.some(x => /user-scalable=no/.test(x)), '松手后没有改写 viewport ' + JSON.stringify(w));
    await c.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 }); await g.until(() => visualViewport.scale < 1.02 && !document.getElementById('game').style.transform, null, 5000, '撤掉补偿').catch(() => {}); const e = await g.ev(() => [visualViewport.scale, document.getElementById('game').style.transform]); ok(e[0] < 1.02 && !e[1], '补偿没撤 ' + e);   // 无头浏览器被强制放大后不理会改写的 viewport，还原这一下只能代劳
    return `放大 ${z.s.toFixed(1)} 倍时照常可玩`;
  });
});
// ── 角色界面 ──
/** 借三维库自带的观测口收下页面里每一台渲染器，好核对关闭后资源有没有还回去 */
const watchGl = () => { const t = window.__THREE_DEVTOOLS__ = new EventTarget(); window.__gl = []; t.addEventListener('observe', e => { if (e.detail?.isWebGLRenderer) window.__gl.push(e.detail); }); };
const roleUp = g => g.until(() => window.__app.ui.current === 'role' && document.querySelector('.p-role .rl-man canvas') && document.querySelector('.rl-t b'), null, 15000, '角色界面');
/** 面板上六个大数与模拟层送来的数逐项对照；生命与血条同口径 */
const roleSame = async g => {
  const r = await g.ev(() => { const s = window.__app.store, st = s.sheet.value.stats, v = s.vit.value, ui = Object.fromEntries([...document.querySelectorAll('.rl-t')].map(e => [e.dataset.k, +e.querySelector('b').textContent])); return { ui, sim: { hp: v.maxHp, atk: Math.round(st.atk), def: Math.round(st.def), spi: Math.round(st.spi), sp: v.maxSp, stamina: v.maxSt } }; });
  for (const k in r.sim) ok(r.ui[k] === r.sim[k], `${k} 面板 ${r.ui[k]}，模拟层 ${r.sim[k]}`); return r.ui;
};
/** 逐项点开（缺省为眼前这一页全部），来源各条相加要正好等于标题上的总数。界面在微任务里更新，整页一口气点完，不必等画面 */
const roleSum = async (g, ...ks) => {
  const l = await g.ev(async ks => { const out = []; for (const k of ks.length ? ks : new Set([...document.querySelectorAll('.p-role [data-k]')].map(e => e.dataset.k))) { document.querySelector(`.p-role [data-k="${k}"]`).click(); for (let i = 0; i < 6; i++) await null; const num = t => /不足/.test(t) ? 0 : Math.round(parseFloat(t.replace('−', '-')) * 10); out.push({ k, name: document.querySelector('.rl-src h2').textContent, own: document.querySelector(`.p-role [data-k="${k}"] b`).textContent, all: num(document.querySelector('.rl-src header>b').textContent), l: [...document.querySelectorAll('.rl-src li>b')].map(e => num(e.firstChild.textContent)), n: [...document.querySelectorAll('.rl-src li>span')].map(e => e.innerText.replace(/\n+/g, ' ')) }); } return out; }, ks);
  for (const r of l) ok(r.l.reduce((a, b) => a + b, 0) === r.all && (r.own === '—' ? !r.l.length : Math.round(parseFloat(r.own.replace('−', '-')) * 10) === r.all), `${r.name} 写着 ${r.own}，总数 ${r.all / 10}，各条 ${r.l.map(x => x / 10).join(' ')}`); return l;
};
const ALL = 47;   // 属性键全数，见 types.ts 的 StatKey
part('角色', { w: 1280, h: 720, init: watchGl }, async g => {
  const p = g.p, gl = () => g.ev(() => { const r = window.__role; return { geo: r.info.memory.geometries, tex: r.info.memory.textures, frame: r.info.render.frame, on: r.domElement.isConnected }; }), click = k => p.locator(k).first().click();
  await g.begin('角色'); await g.cheat('god', 'lv 30', 'beast leafox 20', 'beast cindercub 26 shiny', 'beast pebblehog 22', 'beast galehawk 21', 'beast mossbun 18', 'give honeycake 1'); await sleep(400);
  const uid = sp => g.ev(sp => window.__app.store.beasts.value.find(b => b.sp === sp)?.uid, sp), put = async (slot, sp) => { const u = await uid(sp); await g.ev(([slot, uid]) => window.__app.send({ c: 'loadout', slot, uid }), [slot, u]); await g.until(([s, u]) => { const S = window.__app.store; return S.presets.value[S.profile.value.preset]?.[s] === u; }, [slot, u], 6000, sp + '上阵'); await sleep(400); };
  await put('weapon', 'leafox'); await put('armor', 'pebblehog'); await put('wing', 'galehawk'); await put('f1', 'mossbun');
  await g.step('点左上头像打开，I 键开关，功能按钮里也有', async () => {
    await click('.hud .face'); await roleUp(g); await g.ev(() => { window.__role = window.__gl.find(r => r.domElement.closest('.rl-man')); }); await g.key('Escape'); await g.until(() => !window.__app.ui.current, null, 5000, 'Esc 关闭');
    await g.key('KeyI'); await roleUp(g); await g.key('KeyI'); await g.until(() => !window.__app.ui.current, null, 5000, '再按 I 关闭'); await click('.dock button[aria-label="角色"]'); await roleUp(g);
  });
  let was; await g.step('六项主属性与模拟层一致', async () => { was = await roleSame(g); return JSON.stringify(was); });
  await g.step('每一项的来源相加都等于总数', async () => {
    const seen = new Set(); for (const t of ['装备', '战斗', '生存', '生活']) { await click(`.rl-tabs button:has-text("${t}")`); await sleep(150); if (await p.locator('.rl-more').count()) { await click('.rl-more'); await sleep(100); } for (const r of await roleSum(g)) seen.add(r.k); }
    const kinds = (await roleSum(g, 'atk'))[0].n; ok(kinds.some(t => t.includes('30 级')) && kinds.some(t => t.includes('青叶狐') && t.includes('兵位')), '攻击的来源里没有等级或兵位灵兽 ' + kinds.join('；')); ok(seen.size === ALL, `该有 ${ALL} 项，只见 ${seen.size} 项`); await g.shot('角色'); return seen.size + ' 项';
  });
  await g.step('料理进当前效果，捕捉率跟着涨，来源里写明是料理', async () => {
    const cap = () => g.ev(() => window.__app.store.sheet.value.stats.mods.capture ?? 0), a = await cap(); await g.ev(() => { const a = window.__app, i = a.store.bag.value.findIndex(x => x?.id === 'honeycake'); a.send({ c: 'useItem', slot: i, aim: { x: 0, y: 0, z: 0, rot: 0, pitch: 0 } }); }); await g.until(a => (window.__app.store.sheet.value.stats.mods.capture ?? 0) > a + 0.05, a, 6000, '吃下蜜糕'); await sleep(200);
    const [r] = await roleSum(g, 'capture'); ok(r.n.some(t => t.includes('料理')), '来源里没有料理 ' + r.n.join('；')); await click('.rl-tabs button:has-text("装备")'); await p.locator('.rl-fx', { hasText: '甜香引兽' }).waitFor({ timeout: 4000 });
  });
  await g.step('换一只兵位灵兽，数值与来源立刻跟着变', async () => {
    const dps = () => g.ev(() => document.querySelector('.rl-g[data-slot=weapon]').innerText), d0 = await dps(); await put('weapon', 'cindercub'); const now = await roleSame(g), [r] = await roleSum(g, 'atk'); ok(now.atk !== was.atk && now.hp !== was.hp, '攻击或生命没变'); ok(r.n.some(t => t.includes('烬尾狸') && t.includes('兵位')) && !r.n.some(t => t.includes('青叶狐')), '来源没换 ' + r.n.join('；')); ok(await dps() !== d0, '灵兽幻化的卡没换'); return `攻击 ${was.atk}→${now.atk}，生命 ${was.hp}→${now.hp}`;
  });
  await g.step('自己的装备五格：点一格从行囊里挑，写着前后差多少，能脱能换', async () => {
    const W = () => g.ev(() => window.__app.store.profile.value.wear), a = await W(); ok(await p.locator('.wr-five button').count() === 5, '不是五格'); await g.cheat('give arm_spear_1 1', 'give coat_2 1', 'give arm_sword_8 1'); await sleep(400); ok(await p.locator('.wr-five [data-wear=hand] em').count(), '有更好的兵器却没有红点');
    await click('.wr-five [data-wear=hand]'); await sleep(300); ok(/长枪/.test(await p.locator('.wr-cmp').innerText()) && await p.locator('.wr-row.off').count() === 1, '没默认停在能用的那把，或等级不够的没置灰'); const lo = await g.ev(() => JSON.stringify(window.__app.store.presets.value)), skill = await g.ev(() => window.__app.store.loadout.value.compiled.skills.weapon.name); await g.shot('换兵器'); await click('.it-pop .btn.pri'); await g.until(() => window.__app.store.profile.value.wear.hand === 'arm_spear_1' && window.__app.store.loadout.value.compiled.basic.type === 'spear', null, 5000, '换上长枪');
    ok(await g.ev(() => JSON.stringify(window.__app.store.presets.value)) === lo && await g.ev(() => window.__app.store.loadout.value.compiled.skills.weapon.name) === skill, '换兵器动了灵阵或幻技'); await roleSame(g); const [r] = await roleSum(g, 'atk'); ok(r.n.some(t => t.includes('赤铜长枪')), '来源里没有长枪 ' + r.n.join('；'));
    await click('.wr-five [data-wear=body]'); await click('.it-pop .btn.pri'); await g.until(() => window.__app.store.profile.value.wear.body === 'coat_2', null, 5000, '换上衣袍'); await click('.wr-five [data-wear=head]'); await click('.it-pop button:has-text("脱下")'); await g.until(() => !window.__app.store.profile.value.wear.head, null, 5000, '脱下帽冠'); await g.key('Escape'); await sleep(200); ok(await panel(g) === 'role', 'Esc 把整页也关了'); await roleSame(g);
    await click('.wr-plain'); await g.until(() => window.__app.store.profile.value.wear.plain, null, 4000, '照捏脸的来'); await click('.wr-plain'); await g.until(() => !window.__app.store.profile.value.wear.plain, null, 4000, '再点一下关掉'); return JSON.stringify([a, await W()]);
  });
  await g.step('立绘能看平时与变身两种样子', async () => { const at = v => g.until(v => [...document.querySelectorAll('.rl-form button')].find(b => b.textContent === v)?.getAttribute('aria-selected') === 'true', v, 15000, v); await click('.rl-form button:has-text("变身")'); await at('变身'); await sleep(900); await g.shot('立绘变身'); await click('.rl-form button:has-text("平时")'); await at('平时'); });
  await g.step('关闭后画布撤下、不再绘制，反复开关显存不涨', async () => {
    const seen = []; for (let i = 0; i < 4; i++) { if (await panel(g) !== 'role') { await g.ev(() => window.__app.ui.open('role')); await roleUp(g); } const f = (await gl()).frame; await g.until(f => window.__role.info.render.frame > f + 2, f, 15000, '立绘在画'); const on = await gl(); await g.ev(() => window.__app.ui.close()); await g.until(() => !document.querySelector('.p-role') && !window.__role.domElement.isConnected, null, 8000, '画布撤下'); await sleep(400); const a = await gl(); await sleep(500); const b = await gl(); ok(a.frame === b.frame, '关了还在画'); ok(b.geo < on.geo, `几何体没还 ${on.geo}→${b.geo}`); seen.push([b.geo, b.tex]); }
    ok(seen[3][0] <= seen[1][0] && seen[3][1] <= seen[1][1], '越开越多 ' + JSON.stringify(seen)); return '关闭后几何体、贴图 ' + JSON.stringify(seen);
  });
  await g.step('点灵兽幻化的卡跳到灵阵对应位置', async () => { await g.ev(() => window.__app.ui.open('role')); await roleUp(g); await click('.rl-g[data-slot=wing]'); await g.until(() => window.__app.ui.current === 'array', null, 5000, '灵阵'); await sleep(400); ok(await p.locator('.p-array', { hasText: '岚隼' }).count(), '灵阵没停在遁位'); await g.shot('跳到灵阵'); });
});
part('角色触屏', { w: 390, h: 844, touch: true }, async g => {
  const p = g.p; await g.begin('触屏'); await g.cheat('god', 'lv 12', 'beast leafox 12'); await g.ev(() => { const a = window.__app; a.send({ c: 'loadout', slot: 'weapon', uid: a.store.beasts.value[0].uid }); }); await sleep(600);
  await g.step('点头像打开，未开的位置写明条件，工具写未制作', async () => { await p.locator('.hud .face').tap(); await roleUp(g); await sleep(500); await roleSame(g); await p.locator('.rl-tabs button', { hasText: '生活' }).tap(); ok(await p.locator('.rl-kit .none').count() === 5, '工具不是五件未制作'); });
  await g.step('可点的东西都够大，字不溢出', async () => { for (const t of ['装备', '战斗', '生存', '生活']) { await p.locator('.rl-tabs button', { hasText: t }).tap(); await sleep(200); const bad = await g.ev(() => [...document.querySelectorAll('.p-role button')].map(e => { const b = e.getBoundingClientRect(); return [e.innerText.slice(0, 8) || e.getAttribute('aria-label'), Math.round(Math.min(b.width, b.height)), e.scrollWidth > e.clientWidth + 2]; }).filter(x => x[1] < 30 || x[2])); ok(!bad.length, t + ' ' + JSON.stringify(bad)); } });
  await g.step('点攻击从底下滑出来源，点空处收起，关闭回到游戏', async () => { await p.locator('.rl-t[data-k=atk]').tap(); await p.locator('.rl-src').waitFor({ timeout: 4000 }); await sleep(300); await g.shot('来源'); const [r] = await roleSum(g, 'atk'); ok(r.l.length >= 2, '来源太少'); await p.touchscreen.tap(195, 60); await sleep(300); ok(!await p.locator('.rl-src').count(), '没收起'); await p.locator('.p-role [aria-label^="关"]').first().tap(); await g.until(() => !window.__app.ui.current, null, 5000, '关闭'); });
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
