/**
 * 触屏试玩：手机 844×390 横屏与 390×844 竖屏、平板 1180×820，多点触控，模拟刘海与底部横条，把移动到种田全走一遍。
 *   node tests/e2e/touch.mjs               手机横竖、平板各一遍（软件渲染约 12 分钟）
 *   node tests/e2e/touch.mjs 竖             只跑竖屏（横 / 竖 / 板）；也可写章节名里的字，如「横 营造」
 * 材料、等级与灵兽用调试命令备好，操作全是手指。每个按键点下去之前都会确认没被别的东西挡住。截图在 E2E_OUT，环境变量见 lib.mjs。
 */
import { dist, launch, serve, sleep } from './lib.mjs';
import { ease, takeFx } from './net-lib.mjs';
import { NOTCH, phone } from './phone.mjs';

const args = process.argv.slice(2), SIDES = ['横', '竖', '板'], sides = args.filter(a => SIDES.includes(a)), only = args.filter(a => !SIDES.includes(a)), ok = (v, why) => { if (!v) throw new Error(why); return v; };
const chapters = [], chapter = (name, fn) => chapters.push([name, fn]); let inset = NOTCH.land; export const setInset = v => { inset = v; };
/** 本屏里够不着、压着刘海或小于指尖的东西；面板里允许的零碎由 skip 排除 */
const fits = async (g, min = 34, skip = /$^/) => { const l = (await g.audit(min, inset)).filter(t => !skip.test(t)); ok(!l.length, l.slice(0, 6).join('；')); };
const st = g => g.ev(() => { const a = window.__app, h = a.ctl.hud, m = a.store.ents.get(a.store.you); return { anim: m?.anim, build: h.build.value, focus: h.focus.value?.acts.map(x => x.label), label: h.focus.value?.label, sel: a.store.hotSel.value, lo: a.store.presets.value[a.store.profile.value?.preset ?? 0] ?? {}, blds: [...a.store.ents.values()].filter(e => e.v.k === 'bld').length }; });
const until = async (f, why, ms = 8000) => { const t = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) throw new Error('等不到：' + why); await sleep(120); } };
const dock = async (g, n) => {
  await g.tap(`.dock button[aria-label="${n}"]`, undefined, { still: true, after: 450 });
}, shut = async g => { await g.tap('[aria-label="关闭"], .f-x', undefined, { ms: 2500 }); ok(!(await g.me()).panel, '面板没关上'); };
/** 选中快捷栏里的物品 */
const wield = async (g, id) => { const m = await g.me(), i = m.hot.indexOf(id); ok(i >= 0, `${id} 不在快捷栏`); if (m.sel !== i) await g.hotSlot(i); ok((await g.me()).sel === i, '没选中 ' + id); }, stow = async g => { const m = await g.me(); if (m.sel >= 0) await g.hotSlot(m.sel); };

chapter('按键布局', async g => { await sleep(6500); await fits(g, 34); await g.shot('布局'); });
chapter('摇杆、跳、闪、视角', async g => {
  const a = await g.me(); await g.stick(0, 1); await sleep(700); const w = (await st(g)).anim; await g.stick(0, 1.4); await sleep(900); const r = (await st(g)).anim; ok(w === 'walk' || w === 'run', '推摇杆没走：' + w); ok(r === 'run' || r === 'sprint', '推到底没跑：' + r);
  await g.swipe(-90, 0); const b = await g.me(); ok(Math.abs(b.yaw - a.yaw) > 0.2, '边走边拖，视角没转'); await g.tap('.tb.jump', undefined, { still: true, after: 0 }); await until(async () => (await st(g)).anim === 'jump' || (await st(g)).anim === 'fall', '跳起'); await sleep(700); await g.tap('.tb.dodge', undefined, { still: true, after: 0 }); await until(async () => (await st(g)).anim === 'dodge', '闪避'); await g.unstick(); const off = await g.ev(() => new Promise(done => { const m = window.__app.store.me, t0 = performance.now(); let x = m.x, z = m.z, n = 0; const f = () => { const d = Math.hypot(m.x - x, m.z - z); x = m.x; z = m.z; n = d < 0.01 ? n + 1 : 0; if (n > 4 || performance.now() - t0 > 4000) done(Math.round(performance.now() - t0)); else requestAnimationFrame(f); }; requestAnimationFrame(f); })); ok(off < 2500, `松手 ${off} 毫秒还没停住`);
  const d = await g.me(); const v = g.p.viewportSize(), z0 = await g.ev(() => window.__app.input?.rig?.dist ?? 0); await g.press(3, v.width * 0.55, v.height * 0.4); await g.press(4, v.width * 0.75, v.height * 0.4); await g.drag(4, v.width * 0.95, v.height * 0.4, 5); await g.lay(); await sleep(200); return `走 ${Math.hypot(d.x - a.x, d.z - a.z).toFixed(0)} 米，松手 ${off} 毫秒停稳`;
});
chapter('与人交谈', async g => {
  const [n] = await g.near({ k: 'npc' }); await g.walk(n.x, n.z, { r: 2.3, ms: 30000 }); await g.face(n.x, n.z); await until(async () => (await st(g)).focus?.[0] === '交谈', '交谈按钮'); await g.shot('交互'); await fits(g, 34); await g.tap('.prompt.tap button', undefined, { still: true }); await until(async () => (await g.me()).panel === 'dialog', '对话界面'); await sleep(900); await g.shot('对话'); await fits(g, 32);
  for (let i = 0; i < 10 && (await g.me()).panel === 'dialog'; i++) { const l = g.p.locator('.layer button'), n = await l.count(); if (n) await g.tap('.layer button', undefined, { nth: n - 1 }); else { const v = g.p.viewportSize(); await g.tapAt(v.width / 2, v.height * 0.8); await sleep(300); } } await g.ev(() => window.__app.ui.close()); });
chapter('采集', async g => {
  const l = await g.near({ k: 'node', def: ['tree_green', 'rock_wind', 'grass_tuft', 'bush_berry'], r: 80 }); const t = ok(l[0], '附近没有可采的'); await g.walk(t.x, t.z, { r: 2.1, ms: 40000 }); await g.face(t.x, t.z, t.y + 0.6); const n0 = Object.values((await g.me()).bag).reduce((a, b) => a + b, 0), hp = async () => (await g.near({ id: t.id }))[0]?.hpp ?? 0; await g.hold(9000, async () => await hp() < 0.6); ok(await hp() < 1, '按住攻击没采动'); await sleep(900); return `${t.def} ${n0} → ${Object.values((await g.me()).bag).reduce((a, b) => a + b, 0)}`;
});
chapter('松手即停', async g => {
  /* 按住「采集」把一丛采尽，提示按钮随之消失；这时才松手，再走到下一丛旁边，不许自己采起来 */
  /* 挥拳有范围，上一章采草可能顺带碰伤旁边的，只挑此刻完好的 */
  const all = (await g.near({ k: 'node', def: ['grass_tuft', 'bush_berry'], alive: true, r: 140 })).filter(e => e.hpp >= 1), hp = async id => (await g.near({ id, r: 200 }))[0]?.hpp ?? 0, by = async t => { await g.cheat(`tp ${t.x + 1.1} ${t.z}`); await sleep(1200); await g.face(t.x, t.z, t.y + 0.3); return until(async () => { const f = (await g.me()).focus; return f?.id === t.id && /采集/.test(f.acts[0] ?? ''); }, t.def + ' 的采集提示', 2500).catch(() => false); };
  /* 草丛可能挨着别的东西，轮着试 */ const next = async () => { while (all.length) { const t = all.shift(), seen = await by(t); if (await hp(t.id) < 1) throw new Error(`手指没碰屏幕，${t.def} 却自己采掉了`); if (seen) return t; } throw new Error('附近没有可采的草丛'); }, a = await next(); const r = await g.spot('.prompt.tap button', undefined, { still: true }); await g.press(3, r.x, r.y); await until(async () => !(await g.near({ id: a.id, alive: true })).length || await hp(a.id) <= 0, '采尽第一丛', 12000); await sleep(500); await g.lift(3); await sleep(200);
  const b = await next(); await sleep(2500); ok(await hp(b.id) >= 1, `没按就把第二丛采了（余 ${await hp(b.id)}）`); return `${a.def} 采尽后松手，走到 ${b.def} 旁 2.5 秒没动它`;
});
chapter('布阵', async g => {
  await g.cheat('lv 25', 'beast all 25', 'tech all', 'time 10', 'weather clear', 'give wood 200', 'give stone 200', 'give fiber 60', 'give talisman1 30', 'give berry 20'); await sleep(5000);
  await dock(g, '灵阵'); await until(async () => (await g.me()).panel === 'array', '灵阵界面'); await sleep(500); await g.shot('灵阵'); await fits(g, 30, /a-node|兵魂|灵纹|重叠/);
  for (const [slot, name] of [['weapon', '青叶狐'], ['wing', '岚隼'], ['armor', '石甲豚']]) { await g.tap(`.a-node[data-slot="${slot}"]`); await g.tap('.a-item', name); await sleep(200); if (slot === 'weapon') await g.shot('灵阵-预演'); await g.tap('.a-put button, .p-array.pc .a-acts .go', '放入'); await until(async () => (await st(g)).lo[slot], `${name} 入${slot}`); }
  await g.shot('灵阵-装好'); await shut(g); return JSON.stringify(Object.keys((await st(g)).lo));
});
chapter('普攻与幻技', async g => {
  await g.cheat('god', 'kill 60'); await sleep(600); await g.cheat('spawn pebblehog 20 2'); await until(async () => (await g.near({ k: 'beast', sp: 'pebblehog', wild: true, r: 25 })).length, '野兽现身'); const [f] = await g.near({ k: 'beast', sp: 'pebblehog', wild: true, r: 25 }); await g.face(f.x, f.z, f.y + 0.5); await takeFx(g);
  for (const k of ['weapon', 'wing', 'armor']) { const [e] = await g.near({ id: f.id }); if (e) await g.face(e.x, e.z, e.y + 0.5); await g.tap(`.pad .n-${k}`, undefined, { still: true, after: 700 }); } const c = await takeFx(g, { f: 'cast' }); for (const k of ['weapon', 'wing', 'armor']) ok(c.some(e => e.key === k), `幻技 ${k} 没放出来：${c.map(e => e.key)}`); await g.shot('战斗');
  for (let i = 0; i < 14; i++) { const [e] = await g.near({ k: 'beast', sp: 'pebblehog', wild: true, alive: true, r: 25 }); if (!e) break; if (e.d > 3) await g.walk(e.x, e.z, { r: 2.4, ms: 5000 }); await g.face(e.x, e.z, e.y + 0.5); await g.hold(1200, async () => !(await g.near({ id: e.id, alive: true })).length); } ok(!(await g.near({ k: 'beast', sp: 'pebblehog', wild: true, alive: true, r: 25 })).length, '普攻没打倒');
});
chapter('捕捉', async g => {
  await g.cheat('kill 60'); await sleep(400); const n0 = (await g.me()).beasts.length; await g.cheat('give talisman4 12'); await g.ev(() => window.__app.send({ c: 'hot', i: 1, item: 'talisman4' })); await sleep(400); await wield(g, 'talisman4'); await takeFx(g); /* 满血的野兽用凡符不易成，换上好符只为省时间 */ await g.cheat('spawn mossbun 1 1'); const [f] = await until(async () => { const l = await g.near({ k: 'beast', sp: 'mossbun', wild: true, r: 25 }); return l.length && l; }, '野兽现身'); let n = 0; const has = await g.count('talisman4');
  for (; n < 8 && (await g.me()).beasts.length === n0; n++) { const [e] = await g.near({ id: f.id, r: 60 }); if (!e) break; if (e.d > 8) await g.walk(e.x, e.z, { r: 6, ms: 8000 }); await g.face(e.x, e.z, e.y + 0.4, 0.05); if (!n) await g.shot('捕捉'); await g.tap('.tb.atk', undefined, { still: true }); await until(async () => (await g.me()).beasts.length > n0, '', 4200).catch(() => {}); } ok(await g.count('talisman4') < has, '契符没有投出去'); const th = (await takeFx(g, { f: 'capture' })).filter(e => e.stage === 'throw'); ok(th.length && th.every(e => e.id), `${th.length} 次投掷里有 ${th.filter(e => !e.id).length} 次没锁上目标`); ok(th.length <= n, `点了 ${n} 次却投出 ${th.length} 张`); ok((await g.me()).beasts.length > n0, `投了 ${n} 次没捉到`); await g.ev(() => window.__app.ui.current && window.__app.ui.close()); await stow(g); return `投符 ${n} 次`;
});
chapter('营造', async g => {
  await dock(g, '营造'); await until(async () => (await g.me()).panel === 'build', '营造界面'); await sleep(500); await fits(g, 30, /遮挡|农事|牧养|灵枢|界域|器用|工坊/); await g.tap('.p-build .cats button', '屋舍'); await g.tap('.p-build .bld', '木地基'); await sleep(300); await g.shot('营造面板'); await g.tap('.p-build .btn.pri', '动工'); await until(async () => (await st(g)).build, '进入放置');
  const find = async () => { for (let i = 0; i < 16; i++) { if ((await st(g)).build?.ok) return; if (i % 5 === 4) { await g.stick(0, 1); await sleep(700); await g.unstick(); } else await g.swipe(110, 0); await sleep(200); } throw new Error('找不到能落成的空地：' + (await st(g)).build?.why); }; await find(); await g.shot('放置'); await fits(g, 34);
  const n0 = (await st(g)).blds, r0 = await g.ev(() => window.__app.input?.build_?.rot); await g.tap('.tl-k', '旋转', { still: true }); await find(); await g.tap('.tl-k', '放置', { still: true, after: 500 }); await until(async () => (await st(g)).blds > n0, '木地基落成'); await g.tap('.tl-k', '拆除', { still: true }); ok((await st(g)).build?.def === 'demolish', '没切到拆除'); await g.tap('.tl-k', '营造', { still: true }); await g.tap('.tl-k', '退出', { still: true, after: 500 }); ok(!(await st(g)).build, '退不出营造'); const l = await g.near({ k: 'bld', def: 'foundation_wood', r: 20 }), cols = new Set(l.map(e => e.x + ',' + e.z)); ok(cols.size === l.length, '一次按下叠了好几层'); return `建筑 ${n0} → ${(await st(g)).blds}`;
});
chapter('种田', async g => {
  await g.cheat('give wood 40', 'give clay 40', 'give fiber 40', 'give seed_wheat 12', 'give can1 1'); await sleep(500); await dock(g, '营造'); await g.tap('.p-build .cats button', '农事'); await g.tap('.p-build .bld', '种植床'); await g.tap('.p-build .btn.pri', '动工'); await until(async () => (await st(g)).build, '进入放置');
  for (let i = 0; i < 20 && !(await st(g)).build?.ok; i++) { if (i % 5 === 4) { await g.stick(0, 1); await sleep(800); await g.unstick(); } else await g.swipe(110, 0); await sleep(200); } await g.tap('.tl-k', '放置', { still: true, after: 700 }); await g.tap('.tl-k', '退出', { still: true, after: 400 }); const plots = () => g.near({ k: 'plot', r: 14 }); const [p] = await until(async () => { const l = await plots(); return l.length && l; }, '种植床落成');
  /* 自动进快捷栏的种子只留一种：前几章割草、开怪已捡到别的种子时，得自己放 */ await g.ev(() => { const h = window.__app.store.hot.value; if (!h.includes('seed_wheat')) window.__app.send({ c: 'hot', i: h.findIndex(x => !x), item: 'seed_wheat' }); }); await until(async () => (await g.me()).hot.includes('seed_wheat'), '麦种进快捷栏');
  await wield(g, 'seed_wheat'); await g.walk(p.x, p.z, { r: 1.7, ms: 12000 }); const aim = async () => { for (let i = 0; i < 6; i++) { const [q] = await g.near({ id: p.id }); await g.face(q.x, q.z, q.y); if ((await st(g)).label) return; await g.stick(0, 0.5); await sleep(200); await g.unstick(); } }; await aim(); await g.shot('空畦'); await g.tap('.tb.atk', undefined, { still: true, after: 700 }); const sown = await until(async () => (await plots()).find(q => q.def), '种子种下'); await aim(); await sleep(300);
  const w0 = (await g.near({ id: sown.id }))[0].data?.w ?? 0; await wield(g, 'can1'); await g.face(sown.x, sown.z, sown.y); for (let i = 0; i < 4; i++) await g.tap('.tb.atk', undefined, { still: true, after: 700 }); const w1 = (await g.near({ id: sown.id }))[0].data?.w ?? 0; ok(w1 > w0, `浇了水，水分没变 ${w0} → ${w1}`); await g.shot('浇水');
  await g.cheat('skip 4000'); await sleep(900); await stow(g); await g.walk(sown.x, sown.z, { r: 2, ms: 6000 }); await g.face(sown.x, sown.z, sown.y); await until(async () => (await st(g)).focus?.[0] === '收割', '收割按钮', 5000); const n0 = await g.count('wheat'); await g.tap('.prompt.tap button', undefined, { still: true, after: 800 }); await until(async () => await g.count('wheat') > n0, '收到麦子'); return `水分 ${w0} → ${w1}，收麦 ${await g.count('wheat') - n0}`;
});
chapter('行囊', async g => {
  await dock(g, '行囊'); await until(async () => (await g.me()).panel === 'bag', '行囊'); await sleep(400); await fits(g, 34, /遮挡/); await g.tap('.p-bag .grid .slot, .p-bag .grid .cell', undefined, { nth: 0, after: 400 }); await g.shot('行囊'); await g.p.keyboard.press('Escape'); await sleep(300); if ((await g.me()).panel) await shut(g); });
chapter('更多菜单', async g => { await dock(g, '更多'); await until(async () => (await g.me()).panel === 'menu', '菜单'); await sleep(400); await fits(g, 34); await g.shot('菜单'); await g.tap('.layer button, .menu button', '舆图'); await until(async () => (await g.me()).panel === 'map', '舆图'); await sleep(600); await g.shot('舆图'); const v = g.p.viewportSize(); await g.press(3, v.width * 0.4, v.height * 0.5); await g.press(4, v.width * 0.6, v.height * 0.5); await g.drag(3, v.width * 0.25, v.height * 0.5, 4); await g.lay(); await g.close(); });
chapter('收起的都点得开', async g => {
  /* 指引平时是一枚小钮、任务是一行、聊天在「更多」里：都要能点开、能收回 */
  const n = sel => g.p.locator(sel).count(); await until(() => n('.coach-tab'), '指引自己收成小钮', 20000); await g.tap('.coach-tab', undefined, { still: true }); await until(() => n('.coach .x'), '指引全文'); await fits(g, 34); await g.tap('.coach .x', undefined, { still: true }); await until(() => n('.coach-tab'), '指引收成小钮');
  ok(await n('.track.line'), '任务平时不是一行'); await g.tap('.track .hd', undefined, { still: true }); await until(() => n('.track ul li'), '任务全部目标'); await fits(g, 34); await g.shot('任务全部'); await g.tap('.track .hd', undefined, { still: true }); await until(() => n('.track.line'), '任务收回一行'); await g.tap('.track .hd', undefined, { still: true }); await g.tap('.track .all', undefined, { still: true }); await until(async () => (await g.me()).panel === 'quests', '任务面板'); await g.close();
  await dock(g, '更多'); await g.tap('.menu button', '聊天'); await until(() => n('.chat.open input'), '聊天框'); await g.tap('.chat [aria-label="关闭"]', undefined, { still: true }); await until(async () => !await n('.chat.open'), '聊天收起'); ok(!(await g.me()).panel, '菜单又弹出来了');
});

export { chapters, fits, st, until };
if (process.argv[1]?.endsWith('touch.mjs')) {
  const web = process.env.E2E_DIST ? await serve(dist()) : await serve(dist()), b = await launch(); let bad = 0;
  for (const side of sides.length ? sides : SIDES) {
    inset = { 横: NOTCH.land, 竖: NOTCH.tall, 板: { top: 0, left: 0, right: 0, bottom: 0 } }[side]; const g = await phone(b, web.url, { 横: { name: '横屏' }, 竖: { name: '竖屏', w: 390, h: 844 }, 板: { name: '平板', w: 1180, h: 820, notch: false } }[side]); await g.step(side + ' 标题', async () => { await sleep(1500); await fits(g, 36); await g.shot('标题'); await g.begin('手机'); await ease(g, 900); }, true);
    for (const [n, f] of chapters) if (!only.length || only.some(o => n.includes(o))) { await g.step(`${side} ${n}`, () => f(g)); await g.lay(); await g.ev(() => { const a = window.__app; if (a.ui.current) a.ui.close(); if (a.ctl.building) a.ctl.build(null); }); }
    g.logs = g.logs.filter(x => !/KHR_parallel_shader_compile/.test(x)); bad += g.report(); await g.ctx.close();
  }
  await b.close(); web.close(); process.exitCode = bad ? 1 : 0;
}
