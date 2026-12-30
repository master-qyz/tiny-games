/**
 * 骑乘与变身：真实键鼠走一遍，再在有延迟与抖动的联机里骑一程。
 *   node tests/e2e/ride.mjs [单机|联机]      E2E_DIST / E2E_OUT 见 lib.mjs
 * 升级、给灵兽、摆位置用调试命令；上下马、跑跳滑翔掠水、出招砍树、变身都是真的按键。
 */
import { connect, createServer } from 'node:net';
import { dist, launch, open, serve, sleep } from './lib.mjs';
import { bot, gameServer, host, newPage, ok } from './net-lib.mjs';
import { Rover } from './rover.mjs';

const until = async (f, why, ms = 8000) => { const t = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) throw new Error('等不到：' + why); await sleep(60); } };
const GAITS = { 奔: 'leafox', 跃: 'mossbun', 浮: 'cloudsheep', 飞: 'galehawk', 游: 'bubblefin', 重: 'pebblehog' };
const st = g => g.ev(() => { const a = window.__app, s = a.store, b = a.ctl.body, t = s.info.terrain, m = s.me, v = s.vit.value; return { x: m.x, y: m.y, z: m.z, h: t.height(m.x, m.z), water: t.water, v: b.speed, up: !b.grounded, swim: !!b.swimming, curbed: !!b.curbed, ride: a.ctl.hud.ride.value, mine: s.ents.get(s.you)?.v.ride, st: v.st, ult: v.ult, left: v.ultLeft, thrown: v.thrown, anim: b.anim, bad: window.__bad ?? 0 }; });
const put = (g, m) => g.ev(m => { const a = window.__app; for (const [slot, sp] of Object.entries(m)) a.send({ c: 'loadout', slot, uid: a.store.beasts.value.find(b => b.sp === sp)?.uid ?? null }); }, m);
/** 盯着服务器把人拉回来的次数，与每帧的最高时速、离地 */
const watch = g => g.ev(() => { const w = window, a = w.__app; if (w.__peak) return; w.__bad = 0; w.__peak = { v: 0, up: 0 }; a.store.on('move', m => { if (m.why === 'correct') w.__bad++; }); const f = () => { const m = a.store.me, t = a.store.info?.terrain, b = a.ctl.body; if (b && t) { w.__peak.v = Math.max(w.__peak.v, b.speed); w.__peak.up = Math.max(w.__peak.up, m.y - Math.max(t.height(m.x, m.z), t.water ?? -1e9)); } requestAnimationFrame(f); }; f(); });
const peak = g => g.ev(() => { const p = window.__peak; window.__peak = { v: 0, up: 0 }; return p; });
/** 就近一条笔直好跑的路：起伏小、没有东西挡着；wet=一条朝开阔水面去的 */
const lane = (g, len, wet) => g.ev(([len, wet]) => {
  const a = window.__app, t = a.store.info.terrain, m = a.store.me, W = t.water ?? -1e9, land = (x, z) => { const h = t.height(x, z); return h > t.void && h > W + 0.3; };
  for (let i = 0; i < 6000; i++) { const q = i * 2.4, d = Math.sqrt(i) * 3, x = m.x + Math.sin(q) * d, z = m.z + Math.cos(q) * d; if (!land(x, z)) continue; for (let k = 0; k < 12; k++) { const r = k * Math.PI / 6, ux = Math.sin(r), uz = Math.cos(r); let good = true, was = t.height(x, z);
    for (let s = 1; s <= len && good; s++) { const X = x + ux * s, Z = z + uz * s, h = t.height(X, Z); good = wet ? s < 6 ? land(X, Z) || h > W - 6 && h > t.void : h > t.void && h < W - 1.8 : land(X, Z) && Math.abs(h - was) < 0.3; was = h; }
    if (good && !wet) for (const e of a.store.ents.values()) { if (!['node', 'bld', 'npc', 'chest', 'beast'].includes(e.v.k)) continue; const s = (e.x - x) * ux + (e.z - z) * uz; if (s > -2 && s < len + 2 && Math.abs((e.x - x) * uz - (e.z - z) * ux) < 2) { good = false; break; } }
    if (good) return { x, z, ux, uz }; } }
}, [len, wet]);
const stand = async (g, l) => { await g.cheat(`tp ${l.x} ${l.z}`); await sleep(900); await g.grab(); await g.face(l.x + l.ux * 40, l.z + l.uz * 40); };
const mount = async (g, on = true) => { if ((await st(g)).ride.on !== on) await g.key('KeyH'); await until(async () => { const s = await st(g); return s.ride.on === on && !!s.mine === on; }, on ? '骑上' : '下来', 4000); if (on) await sleep(600); };
const dash = async (g, ms) => { await peak(g); await g.down('KeyW'); await g.down('ShiftLeft'); await sleep(ms); await g.up(); return peak(g); };

async function solo(b, url) {
  const g = await open(b, url, { name: 'ride', cls: Rover }); await g.begin('骑手').catch(async e => { if (!await g.ready(150000)) throw e; await g.hook(); });   /* 机器忙时进世界慢，多等一会儿 */ await watch(g); await g.cheat('god', 'lv 20', 'time 11', 'weather clear', 'kill 60', 'kit', ...Object.values(GAITS).map(s => `beast ${s} 20`), 'beast dewmoth 20'); const D = await until(() => lane(g, 26), '找一条跑道');
  await g.step('没有坐骑：按 H 说清楚', async () => { await g.grab(); await put(g, { core: null }); await until(async () => /灵阵/.test((await st(g)).ride.why), '原因', 4000); await g.key('KeyH'); await g.sawToast('还没有坐骑', 3000); ok(!(await st(g)).ride.on, '居然骑上了'); return (await st(g)).ride.why; });
  let foot = 0; await g.step('徒步疾跑', async () => { await stand(g, D); foot = (await dash(g, 1500)).v; ok(foot > 5, '没跑起来 ' + foot); return foot.toFixed(1) + ' 米/秒'; });
  for (const [name, sp] of Object.entries(GAITS)) await g.step(`${name} · ${sp}`, async () => {
    await mount(g, false); await until(async () => { await put(g, { core: sp }); await sleep(400); return g.ev(sp => { const s = window.__app.store, u = s.presets.value[s.profile.value.preset].core; return s.beasts.value.find(b => b.uid === u)?.sp === sp; }, sp); }, '换坐骑', 15000);
    await stand(g, D); await mount(g); const a = await st(g), n0 = a.bad, r = await dash(g, 1500), k = r.v / foot; ok(k > 1.25 && k < 1.85, `快慢不对 ${k.toFixed(2)}`); ok((await st(g)).st >= a.st - 1, '骑着还掉体力');
    await sleep(300); const hang = (await st(g)).y - (await st(g)).h; ok('浮飞游'.includes(name) ? hang > 0.25 && hang < 0.8 : Math.abs(hang) < 0.25, `离地 ${hang.toFixed(2)}`); await g.key('Space', 700); const j = await peak(g); await sleep(900); if (name === '飞') await g.shot('骑飞兽'); const s = await st(g); ok(s.bad === n0, `被拉回 ${s.bad - n0} 次`); ok(s.ride.on, '自己掉下来了'); return `疾跑的 ${k.toFixed(2)} 倍，跳到 ${j.up.toFixed(1)} 米`;
  });
  await g.step('飞着掠过水面不沉，下来才落水', async () => {
    await mount(g, false); await put(g, { core: 'galehawk' }); await sleep(600); const l = ok(await lane(g, 30, true), '附近没有开阔水面'); await stand(g, l); await mount(g); const n0 = (await st(g)).bad; await g.down('KeyW'); let low = 9; const t0 = Date.now(); while (Date.now() - t0 < 2200) { const s = await st(g); ok(!s.swim, '沉下去了'); if (s.h < s.water - 1) low = Math.min(low, s.y - s.water); await sleep(60); } await g.up(); ok(low > 0.2 && low < 1, `离水面 ${low}`); await g.shot('掠水'); const s = await st(g); ok(s.bad === n0, `被拉回 ${s.bad - n0} 次`); ok(s.h < s.water, '没到水上'); await mount(g, false); await until(async () => (await st(g)).swim, '落水', 4000); return `离水面 ${low.toFixed(2)} 米`;
  });
  await g.step('骑着冲到岛缘：一样会停住', async () => {
    const r = ok(await g.ev(() => { const t = window.__app.store.info.terrain, m = window.__app.store.me, out = []; for (const s of t.shores) for (let i = 0; i < s.pts.length / 3; i += 2) { const n = s.pts.length, a = i * 3, b = (a + 3) % n, dx = s.pts[b] - s.pts[a], dz = s.pts[b + 1] - s.pts[a + 1], l = Math.hypot(dx, dz), ux = dz / l, uz = -dx / l; let good = l > 1, was = null; for (let q = 1; q <= 13 && good; q += 1) { const h = t.height(s.pts[a] - ux * q, s.pts[a + 1] - uz * q); good = h > t.void && h > (t.water ?? -1e9) + 0.3 && (was === null || Math.abs(h - was) < 0.4); was = h; } if (good && !(t.height(s.pts[a] + ux * 2, s.pts[a + 1] + uz * 2) > t.void)) { const x = s.pts[a] - ux * 11, z = s.pts[a + 1] - uz * 11; out.push({ x, z, ux, uz, d: Math.hypot(x - m.x, z - m.z) }); } } return out.sort((p, q) => p.d - q.d)[0]; }), '没有合适的岸');
    await stand(g, r); await mount(g); await g.down('KeyW'); await g.down('ShiftLeft'); await until(async () => (await st(g)).curbed, '在崖边收住', 5000); const s = await st(g); await g.up(); await sleep(500); const e = await st(g); await g.shot('崖边'); ok(s.h > -1e5 && e.ride.on && e.y > e.h - 1, '掉下去了'); return `${s.v.toFixed(1)} 米/秒收住`;
  });
  await g.step('骑着点一下左键：先下来，这一下照样打出去', async () => {
await mount(g, false); await stand(g, D); await g.cheat('spawn pebblehog 20 1'); const [e] = await until(async () => { const l = await g.near({ k: 'beast', sp: 'pebblehog', wild: true, alive: true, r: 25 }); return l.length && l; }, '野兽现身'); let note = '';
    for (let i = 0; i < 4; i++) { /* 野兽会踱步：对准了再点；没对准就重来，对准了却没打出去才算错 */ if ((await st(g)).ride.on) await mount(g, false); const [q] = await g.near({ id: e.id, r: 60 }); if (q.d > 2) await g.goto(e.id, { r: 1.9, ms: 8000 }); await mount(g); const [t] = await g.near({ id: e.id, r: 60 }); await g.face(t.x, t.z, t.y + 0.5); if (!await g.until(id => window.__app.ctl.hud.target.value === id, e.id, 1500)) continue; const [z] = await g.near({ id: e.id, r: 60 }), c0 = await g.score(e.id); if (z.d > 2.6) continue; await g.p.mouse.click(g.mx, g.my); await until(async () => !(await st(g)).ride.on, '下来', 1500); await until(async () => (await g.score(e.id)).mine > c0.mine, `隔 ${z.d.toFixed(1)} 米那一下打中`, 2500); note = `第 ${i + 1} 回对准，隔 ${z.d.toFixed(1)} 米`; break; } await g.cheat('kill 60'); ok(note, '四回都没对准'); return note;
  });
  await g.step('骑到树边按住左键：下来就砍', async () => { const [t] = await g.near({ k: 'node', def: ['tree_green'], alive: true, r: 160 }); ok(t, '附近没有树'); await g.cheat(`tp ${t.x + 1.7} ${t.z}`); await sleep(1200); await g.grab(); await mount(g); await g.face(t.x, t.z, t.y + 1); await g.hold(6000, async () => { const [q] = await g.near({ id: t.id, r: 20 }); return !q || q.hpp < t.hpp; }); const [q] = await g.near({ id: t.id, r: 20 }); ok(!q || q.hpp < t.hpp, '没砍着'); ok(!(await st(g)).ride.on, '还骑着'); return `树 ${t.hpp} → ${q?.hpp ?? 0}`; });
  await g.step('按 V 变身：四位转好、期间照常砍树、二十秒后收回', async () => {
    /* 刚打完架换阵有冷却，没换上的隔一会儿再放 */ await until(async () => { await put(g, { weapon: 'leafox', relic: 'dewmoth' }); await sleep(700); return g.ev(() => !!window.__app.store.loadout.value.compiled.ult); }, '两只就能变', 20000); await mount(g); await g.cheat('heal'); await until(async () => (await st(g)).ult >= 100, '真气满'); await g.key('KeyV'); const s = await until(async () => { const s = await st(g); return s.left > 0 && s; }, '变身', 3000); ok(s.left > 18 && s.left <= 20, '持续 ' + s.left); ok(!s.ride.on, '骑着变身没下来'); await g.until(() => !!window.__app.store.vit.value.ultOn?.style && !!document.querySelector('.core.art'), null, 3000, '下马后切换绝技键'); await sleep(500); await g.shot('变身');
    const [t] = await g.near({ k: 'node', def: ['tree_green'], alive: true, r: 160 }); if (t.d > 2.6) await g.go(t.x, t.z, { r: 2, ms: 7000 }); await g.face(t.x, t.z, t.y + 1); await g.hold(4000, async () => { const [q] = await g.near({ id: t.id, r: 20 }); return !q || q.hpp < t.hpp; }); const mid = await st(g), [q] = await g.near({ id: t.id, r: 20 }), hold = await g.ev(() => window.__app.store.ents.get(window.__app.store.you)?.v.hold); ok(mid.left > 0, '还没砍就收了'); ok(!q || q.hpp < t.hpp, '变身时砍不了树'); await until(async () => !((await st(g)).left > 0), '到时收回', 22000); return `手里 ${hold}`;
  });
  await g.step('秘境里骑不了', async () => { await put(g, { core: 'galehawk' }); await g.cheat('realm tomb 1'); await g.arrive('realm:'); await until(async () => /秘境/.test((await st(g)).ride.why), '原因', 6000); await g.grab(); await g.key('KeyH'); await sleep(700); ok(!(await st(g)).ride.on, '居然骑上了'); return (await st(g)).ride.why; });
  const bad = g.report(); await g.p.context().close(); return bad;
}

/** 每个方向都拖 50~130 毫秒、忽快忽慢的线路（先后次序不乱） */
async function lagLink(port) {
  const s = createServer(a => { const c = connect(port, '127.0.0.1'); for (const [x, y] of [[a, c], [c, a]]) { let at = 0; const q = []; /* 到点就发队头那一段：两个定时器撞在同一毫秒也不会前后颠倒 */ x.on('data', d => { q.push(d); at = Math.max(at, Date.now() + 50 + Math.random() * 80); setTimeout(() => y.write(q.shift()), at - Date.now()); }); x.on('error', () => {}); x.on('close', () => setTimeout(() => y.destroy(), 200)); } });
  await new Promise(r => s.listen(0, '127.0.0.1', r)); return { url: `http://127.0.0.1:${s.address().port}/`, close: () => s.close() };
}
async function net(b) {
  const srv = await gameServer({ web: dist() }), link = await lagLink(srv.port), g = await newPage(b, link.url, '骑手'); let w; try {
    await g.step('开房，旁人进来', async () => { const code = await host(g, { name: '骑乘' }); await watch(g); await g.cheat('god', 'lv 20', 'time 11', 'weather clear', 'kill 60', 'beast galehawk 20 shiny', 'beast leafox 20'); await put(g, { core: 'galehawk', weapon: null }); w = await bot(srv.url, code, '看客'); await w.until(b => b.ents.size > 1); }, true);
    const me = () => g.ev(() => window.__app.store.you), saw = async () => w.ents.get(await me())?.ride; const D = await until(() => lane(g, 26), '找一条跑道');
    for (const sp of ['galehawk', 'leafox']) await g.step(`延迟抖动下骑 ${sp}：不被拉回，旁人看得见`, async () => {
      await mount(g, false); await until(async () => { await put(g, { core: sp }); await sleep(500); return g.ev(sp => { const s = window.__app.store, u = s.presets.value[s.profile.value.preset].core; return s.beasts.value.find(b => b.uid === u)?.sp === sp; }, sp); }, '换坐骑', 15000); await stand(g, D); w.cheat(`tp ${D.x + 3} ${D.z}`); await sleep(800); await mount(g); await until(async () => await saw() === sp, '旁人看到坐骑'); const n0 = (await st(g)).bad, t0 = Date.now(); let k = 0;
      while (Date.now() - t0 < 9000) { await g.down('KeyW'); await g.down('ShiftLeft'); await sleep(900); if (++k % 2) await g.key('Space', 500); await g.look(500, 0); } await g.up();
      // 腾空时松键仍有惯性。先确认本机收步，再给末包原来的传播时间。
      await until(async () => (await st(g)).v < .1, '松键后坐骑收步');
      await sleep(900); const s = await st(g), id = await me();
      // 飞九秒能出去一百一十多米，常在同步范围外：看客先跟过去，再核对两边位置
      w.cheat(`tp ${s.x + 3} ${s.z}`); const e = await until(async () => { const e = w.ents.get(id); return e && Math.hypot(w.x - s.x, w.z - s.z) < 12 && Math.hypot(e.x - s.x, e.z - s.z) < 1 && e; }, '旁人跟上后两边位置一致', 6000); ok(s.v < .1, '收步后又在移动'); ok(s.bad === n0, `被拉回 ${s.bad - n0} 次`); ok(Math.hypot(e.x - s.x, e.z - s.z) < 1, `两边位置不一致，相差 ${Math.hypot(e.x - s.x, e.z - s.z).toFixed(2)} 米`); await mount(g, false); await until(async () => !await saw(), '旁人看到下来'); return `骑了九秒，拉回 0 次${sp === 'galehawk' ? '，异色 ' + !!e.rideShiny : ''}`;
    });
    await g.step('一上一下连着按不会错乱', async () => { for (let i = 0; i < 7; i++) { await g.key('KeyH', 40); await sleep(120); } await sleep(1200); const s = await st(g); ok(s.ride.on === !!s.mine && !!await saw() === s.ride.on, `本地 ${s.ride.on} 服务器 ${s.mine} 旁人 ${await saw()}`); return s.ride.on ? '停在骑着' : '停在地上'; });
  } finally { w?.close(); link.close(); } const bad = g.report(); await g.p.context().close(); await srv.close(); return bad;
}
const want = process.argv.slice(2), b = await launch(); let bad = 0;
if (!want.length || want.includes('单机')) { const web = await serve(dist()); bad += await solo(b, web.url); web.close(); }
if (!want.length || want.includes('联机')) bad += await net(b);
await b.close(); process.exit(bad ? 1 : 0);
