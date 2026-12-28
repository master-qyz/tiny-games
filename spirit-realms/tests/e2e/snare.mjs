/**
 * 一键收服：真打一只野兽打到残血，手指只点一下「收服」（键鼠则轻点 T），契符立刻飞出并结契，快捷栏选中的东西不变。
 *   node tests/e2e/snare.mjs            手机横屏、竖屏、电脑、联机（真服务器，手机横屏）各一遍
 *   node tests/e2e/snare.mjs 横         只跑一种（横 / 竖 / 键 / 联）
 * 野兽、契符与等级用调试命令备好；结契本就有成败，挣脱了就再点一次。截图在 E2E_OUT，环境变量见 lib.mjs。
 */
import { dist, launch, open, serve, sleep } from './lib.mjs';
import { ease, gameServer, host, takeFx } from './net-lib.mjs';
import { NOTCH, phone } from './phone.mjs';

const ok = (v, why) => { if (!v) throw new Error(why); return v; }, args = process.argv.slice(2);
const until = async (f, why, ms = 8000) => { const t = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) throw new Error('等不到：' + why); await sleep(60); } };
const view = g => g.ev(() => window.__app.ctl.hud.snare.value), hpr = async (g, id) => (await g.near({ id, r: 200 }))[0]?.hpr ?? 0;
/** 记下每次按下与每条投符命令的时刻，用来量「按下到出手」 */
const watch = g => g.ev(() => { const A = window.__app, f = A.send.bind(A); window.__cmd = []; A.send = c => { if (c.c === 'useItem') window.__cmd.push({ at: performance.now(), aim: c.aim, slot: c.slot, item: (A.store.realm.value?.bag ?? A.store.bag.value)[c.slot]?.id }); f(c); }; window.__press = 0; for (const [t, w] of [['pointerdown', e => e.target.closest?.('.snare')], ['keyup', e => e.code === 'KeyT']]) addEventListener(t, e => { if (w(e)) window.__press = e.timeStamp; }, true); });
const thrown = async g => { const l = await g.ev(() => window.__cmd.splice(0)); return l; };
/** 备好一只能打的野兽，返回它 */
async function foe(g, sp = 'leafox', lv = 4) {
  await g.cheat('kill 60'); await sleep(500); await g.cheat(`spawn ${sp} ${lv} 1`); const e = (await until(async () => { const l = await g.near({ k: 'beast', sp, wild: true, alive: true, r: 25 }); return l.length && l; }, '野兽现身'))[0]; await g.face(e.x, e.z, e.y + 0.4, 0.08); return e;
}
/** 走到跟前按住普攻，打到收服提示出现（且血量不高于 low）为止 */
async function beat(g, id, ms = 55000, low = 1) {
  const at = async () => { const q = await view(g); return q?.id === id && q.state === 'ready' && (await hpr(g, id)) <= low ? q : null; }, end = Date.now() + ms; while (Date.now() < end) {
    const v = await at(); if (v) return v; const [e] = await g.near({ id, r: 200 }); ok(e && e.hpr > 0, '没等提示出现就打死了'); if (e.d > 2.6) await g.walk(e.x, e.z, { r: 2.2, ms: 4000 }); await g.grab(); await g.face(e.x, e.z, e.y + 0.4, 0.15);
    await g.hold(1500, async () => await at() || (await hpr(g, id)) <= 0);
  } const m = await g.me(); throw new Error(`打了半天也没出现收服提示：血量 ${await hpr(g, id)}，提示 ${JSON.stringify(await view(g))}，手持 ${m.sel}，锁定鼠标 ${await g.ev(() => window.__app.ctl.hud.locked.value)}`);
}
async function play(g, tap, fits) {
  const T = g.touch; await g.cheat('god', 'lv 10', 'give talisman1 40', 'give pick1 1', 'give seed_radish 5', 'time 0.5'); await sleep(6000); await watch(g);
  await g.step('没在打架时不占地方', async () => { await foe(g); await sleep(700); const v = await view(g); ok(!v, `满血的野兽在跟前也弹了：${JSON.stringify(v)}`); if (T) ok(!await g.p.locator('.snare').count(), '收服键还在'); });
  await g.step('打残后一点即投、一次结契到底，快捷栏不动', async () => {
    const e = await foe(g), n0 = (await g.me()).beasts.length; const v = await beat(g, e.id); const at = await hpr(g, e.id); ok(at < 0.98 && (at <= 0.7 || v.odds >= 0.3), `血量 ${at}、成功率 ${v.odds} 就弹了`); await g.shot('可收服'); if (fits) await fits(g); await beat(g, e.id, 90000, 0.45);
    const sel = (await g.me()).sel, bag = await g.count('talisman1') + await g.count('talisman2'); let n = 0, ms = [], hits = 0; await takeFx(g); await thrown(g);
    for (; n < 9 && (await g.me()).beasts.length === n0; n++) {
      const v = await until(async () => { const q = await view(g); return q?.state === 'ready' && q.id === e.id && q; }, '又可以投', 9000), left = await g.count(v.item); await tap(g); const [c] = await until(async () => { const l = await thrown(g); return l.length && l; }, '投符命令', 1500); ok(c.item === v.item, `提示用 ${v.item}，投的是 ${c.item}`); ok(c.aim.target === e.id, '没有对准它'); ms.push(c.at - await g.ev(() => window.__press));
      await until(async () => { const l = await takeFx(g, { f: 'capture', stage: 'throw' }); return l.some(f => f.id === e.id); }, '契符飞出', 3000); await until(async () => await g.count(v.item) === left - 1, '扣掉一张', 2000); if (!n) { await until(async () => (await view(g))?.step >= 1, '摇动', 4000); await g.shot('结契中'); } await until(async () => { const l = await view(g); return !l || l.state === 'ready' || (await g.me()).beasts.length > n0; }, '揭晓', 6000); hits++;
    }
    const m = await g.me(); ok(m.beasts.length > n0, `投了 ${n} 次没结成`); ok(m.sel === sel, `快捷栏选中项变了 ${sel} → ${m.sel}`); ok(bag - await g.count('talisman1') - await g.count('talisman2') === n, '花掉的契符与次数对不上'); return `血量 ${(at * 100).toFixed(0)}% 时弹出（${v.item} ${(v.odds * 100).toFixed(0)}%），投 ${n} 次结成；按下到发出命令 ${ms.map(x => x.toFixed(0)).join('、')} 毫秒`;
  });
  await g.ev(() => window.__app.ui.current && window.__app.ui.close()); if (!T) await g.grab();
  await g.step('按着普攻也能投，连点只花一张，摇动时打不死', async () => {
    const e = await foe(g); await beat(g, e.id); const b0 = await g.count('talisman1') + await g.count('talisman2'), n0 = (await g.me()).beasts.length; await takeFx(g); await thrown(g); const spam = async () => { for (let i = 0; i < 4; i++) { await tap(g); await sleep(90); } };
    if (T) { const r = await g.spot('.tb.atk', undefined, { still: true }); await g.press(3, r.x, r.y); await sleep(150); await spam(); await sleep(1600); await g.lift(3); } else { await g.p.mouse.down(); await sleep(150); await spam(); await sleep(1600); await g.p.mouse.up(); }
    const l = await takeFx(g, { f: 'capture' }), cmds = await thrown(g), seq = l.map(f => f.stage + (f.id === e.id ? '' : `(${f.id})`)).join(' ') + `；命令 ${cmds.length} 条` + (cmds.every(c => c.aim.target === e.id) ? '' : '，有没锁定它的'); let fly = 0, n = 0; for (const f of l) if (f.stage === 'throw') { ok(!fly++, '上一张还没揭晓又投了一张：' + seq); n++; } else if (f.stage !== 'shake') fly = 0; ok(n, '没投出去'); ok(l.every(f => f.id === e.id), '有契符落空：' + seq); ok(l.some(f => f.stage === 'shake'), '没有进入摇动'); ok((await hpr(g, e.id)) > 0 || (await g.me()).beasts.length > n0, '被自己打死了'); const cost = b0 - await g.count('talisman1') - await g.count('talisman2'); ok(cost <= n, `投 ${n} 张却花了 ${cost} 张`); return `连点四下：${seq}`;
  });
  await sleep(2500); await g.ev(() => window.__app.ui.current && window.__app.ui.close()); if (!T) await g.grab();
  await g.step('手里选着种子也一样', async () => {
    const e = await foe(g); await beat(g, e.id); ok(!(await g.me()).hot.includes('pick1'), '镐还占着快捷栏'); await g.ev(() => { const h = window.__app.store.hot.value; if (!h.includes('seed_radish')) window.__app.send({ c: 'hot', i: 7, item: 'seed_radish' }); }); await sleep(400); const i = (await g.me()).hot.indexOf('seed_radish'); ok(i >= 0, '种子不在快捷栏'); if (T) await g.hotSlot(i); else await g.key(`Digit${i + 1}`); await sleep(300); ok((await g.me()).sel === i, '没选中种子'); await takeFx(g); const v = await until(async () => { const q = await view(g); return q?.state === 'ready' && q; }, '换了手持提示还在', 4000); if (fits) await fits(g); await g.shot('选着种子'); await tap(g); await until(async () => (await takeFx(g, { f: 'capture', stage: 'throw' })).some(f => f.id === v.id), '契符飞出', 3000); ok((await g.me()).sel === i, '快捷栏被切走了');
  });
  await sleep(3500); await g.ev(() => window.__app.ui.current && window.__app.ui.close()); if (!T) await g.grab();
  if (!T) await g.step('按住 T 仍是手动瞄准；满血的轻点 T 也能投', async () => {
    /* 上一步那只还裹在契符里时清场清不掉它，挣脱出来又是一只残血的 */ await until(async () => (await view(g))?.state !== 'busy', '上一张契符揭晓', 12000); await sleep(600); const e = await foe(g); await g.aimAt(e.id); ok(!await view(g), '满血也弹了提示'); await takeFx(g); await thrown(g); await g.down('KeyT'); await until(() => g.ev(() => window.__app.ctl.hud.mode.value === 'throw' && window.__app.ctl.hud.odds.value), '进入瞄准并显示成功率', 4000); ok(!(await thrown(g)).length, '没松手就投了'); await g.shot('按住瞄准'); await g.up('KeyT'); await until(async () => (await thrown(g)).length, '松手投出', 2000); ok(await g.ev(() => window.__app.ctl.hud.mode.value !== 'throw'), '松手后还在瞄准');
    /* 手动投出后要等服务端回音才算在途；不等它就轻点，会撞上「上一张还在摇」而不投。瞄准时它走开了，符也可能落空，那就不会有在途 */ await until(async () => (await view(g))?.state === 'busy', '契符在途', 3000).catch(() => {}); await until(async () => !(await view(g)), '揭晓', 12000); await sleep(1200); const f = await foe(g); await g.aimAt(f.id); await thrown(g); await tap(g); const [c] = await until(async () => { const l = await thrown(g); return l.length && l; }, '满血轻点投出', 2000); ok(c.aim.target === f.id, '没对准准星下的那只');
  });
  await sleep(3000); await g.ev(() => window.__app.ui.current && window.__app.ui.close()); if (!T) await g.grab();
  await g.step('没有契符：说明怎么得到，不乱投', async () => {
    const m = await g.me(); if (m.sel >= 0) { if (T) await g.hotSlot(m.sel); else await g.key(`Digit${m.sel + 1}`); } const e = await foe(g); await beat(g, e.id); await g.ev(() => { const a = window.__app, b = a.store.bag.value; b.forEach((s, i) => { if (s?.id.startsWith('talisman')) a.send({ c: 'inv', op: 'drop', a: i, n: s.n }); }); }); await sleep(200); await g.ev(() => window.__cmd.splice(0));
    await until(async () => !(await g.count('talisman1')) && !(await g.count('talisman2')), '丢空契符', 3000); await until(async () => (await view(g))?.state === 'none', '灰掉', 3000); await g.shot('没有契符'); await tap(g); await sleep(250); ok(/符纸 1、灵草 1/.test(await g.text('.toasts')), '没说明怎么得到：' + await g.text('.toasts')); ok(!(await thrown(g)).length, '没有契符还发了命令');
  });
  if (T) return; await g.step('秘境里用灵囊里的契符', async () => {
    await g.cheat('realm tomb 1'); await until(() => g.ev(() => !!window.__app.store.realm.value), '进入秘境', 20000); await sleep(3000); await g.grab(); await g.cheat('give talisman1 12'); await until(() => g.count('talisman1'), '灵囊里有契符', 4000);
    const e = await foe(g); await beat(g, e.id); const n = await g.count('talisman1'); await takeFx(g); await g.shot('秘境'); await tap(g); await until(async () => (await takeFx(g, { f: 'capture', stage: 'throw' })).some(f => f.id === e.id), '契符飞出', 3000); await until(async () => await g.count('talisman1') === n - 1, '灵囊里扣掉一张', 3000);
  });
}
const web = await serve(dist()), b = await launch(); let bad = 0; const done = async g => { g.logs = g.logs.filter(x => !/KHR_parallel_shader_compile/.test(x)); bad += g.report(); await g.ctx.close(); };
try {
  for (const [side, w, h] of [['横', 844, 390], ['竖', 390, 844], ['联', 844, 390]]) if (!args.length || args.includes(side)) {
    const srv = side === '联' ? await gameServer() : null, g = await phone(b, srv?.url ?? web.url, { name: '收服' + side, w, h }), inset = w > h ? NOTCH.land : NOTCH.tall; if (srv) await host(g, { name: '收服' }); else await g.begin('手机'); await ease(g, 900);
    await play(g, g => g.ev(() => { const r = document.querySelector('.snare')?.getBoundingClientRect(); return r && [r.x + r.width / 2, r.y + r.height / 2]; }).then(async p => { p ??= g.snareAt; /* 投出后键变成「结契中」小字：连点的人手指仍落在原处 */ ok(p, '收服键不见了'); g.snareAt = p; await g.tapAt(p[0], p[1], 50, 6); }), async g => { ok(await g.p.locator('.snare').count(), '收服键没出现'); const l = (await g.audit(34, inset)).filter(t => !/^小 主线/.test(t)); ok(!l.length, l.slice(0, 6).join('；')); }); await done(g); await srv?.close();
  }
  if (!args.length || args.includes('键')) { const g = await open(b, web.url, { name: '收服键鼠', w: 1280, h: 720 }); await g.begin('键鼠'); await ease(g, 900); await g.grab(); await play(g, g => g.key('KeyT', 40)); await done(g); }
} finally { await b.close(); web.close(); }
process.exitCode = bad ? 1 : 0;
