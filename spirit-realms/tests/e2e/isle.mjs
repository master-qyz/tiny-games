/**
 * 浮岛：崖边刹车、坠入云海与醒来、传送石点亮与地图传送。电脑、手机横竖、平板各走一遍。
 *   node tests/e2e/isle.mjs [电脑|横|竖|板 …]      E2E_DIST / E2E_OUT 见 lib.mjs
 * 赶路用调试命令，走到崖边、点地图、站定传送都是真实键鼠或手指。
 */
import { dist, launch, open, serve, sleep } from './lib.mjs';
import { phone } from './phone.mjs';
import { Rover } from './rover.mjs';

const ok = (v, why) => { if (!v) throw new Error(why); return v; };
const until = async (f, why, ms = 8000) => { const t = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) throw new Error('等不到：' + why); await sleep(60); } };
/** 离岸 back 米、朝外一路平坦的一处岸边 */
const rim = (g, back) => g.ev(back => {
  const t = window.__app.store.info.terrain, land = (x, z) => t.height(x, z) > t.void, me = window.__app.store.me; const out = [];
  for (const s of t.shores) for (let i = 0; i < s.pts.length / 3; i++) { const m = s.pts.length, a = i * 3, b = (a + 3) % m, dx = s.pts[b] - s.pts[a], dz = s.pts[b + 1] - s.pts[a + 1], l = Math.hypot(dx, dz), ux = dz / l, uz = -dx / l, x = s.pts[a] - ux * back, z = s.pts[a + 1] - uz * back; let ok = l > 1; for (let q = -2; q <= back - 1 && ok; q += 0.5) ok = land(x + ux * q, z + uz * q) && t.slope(x + ux * q, z + uz * q) < 0.4 && (t.water === null || t.height(x + ux * q, z + uz * q) > t.water + 0.3) && !t.solids.some(o => Math.abs(o.x - x - ux * q) < o.hx + 1.5 && Math.abs(o.z - z - uz * q) < o.hz + 1.5); for (let q = 2; q < 9 && ok; q++) ok = !land(x + ux * (back + q), z + uz * (back + q)); if (ok) out.push({ x, z, ux, uz, d: Math.hypot(x - me.x, z - me.z) }); }
  return out.sort((a, b) => a.d - b.d)[0];
}, back);
const st = g => g.ev(() => { const a = window.__app, s = a.store, v = s.vit.value, t = s.info.terrain, m = s.me; return { x: m.x, y: m.y, z: m.z, fell: !!v?.fell, down: v?.downed, way: v?.way, hp: v?.hp, land: t.height(m.x, m.z) > t.void, lit: s.ways.value.lit, ui: a.ui.current }; });
const ways = g => g.ev(() => window.__app.store.info.terrain.pois.filter(p => p.kind === 'way').map(p => ({ id: p.id, x: p.x, z: p.z, name: p.data.name })));

async function play(g, side) {
  const hand = side !== '电脑', step = (n, f) => g.step(`${side} ${n}`, f), press = on => hand ? (on ? g.stick(0, 1.3) : g.unstick()) : on ? g.down('KeyW') : g.up('KeyW');
  const click = (sel, text) => hand ? g.tap(sel, text, { still: true }) : g.p.locator(sel).filter({ hasText: text ?? '' }).first().click({ timeout: 6000 });
  const map = async () => { if (hand) { if (await g.p.locator('.fan-key[aria-expanded=false]').count()) await g.tap('.fan-key', undefined, { still: true, after: 500 }); if (await g.p.locator('.dock button[aria-label="地图"]').count()) await g.tap('.dock button[aria-label="地图"]', undefined, { still: true }); else await g.tap('.mini', undefined, { still: true }); } else await g.key('KeyM'); await until(async () => (await st(g)).ui === 'map', '地图'); await sleep(2500); };
  await g.cheat('time 11', 'weather clear', 'kill 60'); const sp = await st(g);
  await step('大地图：没亮的是问号', async () => { await map(); await g.shot(side + '-地图-初'); if (hand && !await g.p.locator('.atlas aside').count()) await g.tap('[aria-label="地标列表"]', undefined, { still: true }); await sleep(400); await g.shot(side + '-地图-名单'); await g.close(); });
  await step('走到岛边会停住，再顶一会儿才迈出去', async () => {
    const r = ok(await rim(g, 5), '没有合适的岸'); await g.cheat('god', `tp ${r.x} ${r.z}`); await sleep(1500); await g.cheat('god'); await g.grab(); await g.face(r.x + r.ux * 30, r.z + r.uz * 30, undefined); await g.shot(side + '-岸边'); await press(true); let halt = 0; const t0 = Date.now(); await until(async () => { const s = await g.ev(() => ({ c: !!window.__app.ctl.body?.curbed, l: window.__app.store.info.terrain.height(window.__app.store.me.x, window.__app.store.me.z) > -30 })); if (s.c && !halt) { halt = Date.now(); if (!s.l) throw new Error('还没停就掉了'); } return halt; }, '在岸边停住', 9000); await press(false); await sleep(900); const s = await st(g); ok(s.land && !s.down, '松手后没站住'); await g.shot(side + '-停在岛边'); return `${((halt - t0) / 1000).toFixed(1)} 秒后停住`;
  });
  await step('一直往外走：坠入云海，死亡面板，醒在星门旁', async () => {
    await press(true); await until(async () => !(await st(g)).land, '迈出岛缘', 9000); await press(false); await sleep(500); await g.shot(side + '-下坠'); await until(async () => (await st(g)).fell, '判死', 6000); const said = await until(() => g.text('.sh-result'), '死亡面板', 3000); await sleep(350); await g.shot(side + '-坠入云海'); ok(said.includes('坠入云海'), '面板没写坠入云海：' + said);
    await until(async () => { const s = await st(g); return s.down === undefined && s.hp > 0; }, '醒来', 9000); await sleep(800); const s = await st(g); ok(s.land && Math.hypot(s.x - sp.x, s.z - sp.z) < 40, `醒在 ${s.x.toFixed(0)},${s.z.toFixed(0)}`); await g.shot(side + '-醒来');
  });
  const w = await ways(g), far = w[2];
  await step('走近传送石就亮', async () => { await g.cheat('god', 'time 11'); await g.cheat(`tp ${far.x + 11} ${far.z}`); await sleep(1500); ok(!(await st(g)).lit.includes(far.id), '远处就亮了'); await g.grab(); await g.face(far.x, far.z); await g.shot(side + '-传送石-暗'); await g.walk(far.x, far.z, { r: 3.6, run: false, ms: 15000 }); await until(async () => (await st(g)).lit.includes(far.id), '点亮'); await sleep(600); await g.shot(side + '-传送石-亮'); return far.name; });
  await step('对着石头开地图，点选广场，站定传送', async () => {
    if (hand) await until(async () => { await g.face(far.x, far.z); return g.p.locator('.tb.act, .tap button').filter({ hasText: '打开地图' }).count(); }, '交互键'); else { await g.grab(); await g.face(far.x, far.z); } if (hand) await g.tap('.tb.act, .tap button', '打开地图', { still: true }); else await g.key('KeyF');
    await until(async () => (await st(g)).ui === 'map', '地图'); await sleep(1800); if (hand && !await g.p.locator('.atlas aside').count()) await g.tap('[aria-label="地标列表"]', undefined, { still: true }); await click('.atlas aside .pl', w[0].name); await sleep(900); await g.shot(side + '-地图-选中'); await click('.atlas .foot button', '传送到'); await until(async () => (await st(g)).way, '引导', 4000); await sleep(500); await g.shot(side + '-引导'); await until(async () => { const s = await st(g); return !s.way && Math.hypot(s.x - w[0].x, s.z - w[0].z) < 8; }, '到达', 9000); await sleep(900); await g.shot(side + '-到达');
  });
  await step('地图上连点两下亮着的石头也能走', async () => {
    await map(); if (hand && !await g.p.locator('.atlas aside').count()) await g.tap('[aria-label="地标列表"]', undefined, { still: true }); await click('.atlas aside .pl', far.name); await sleep(700); const p = await g.ev(() => { const a = document.querySelector('.atlas aside'), o = a && innerWidth > 720 && innerHeight > 500 ? Math.min(510, Math.max(320, innerWidth * .26)) / 2 : 0; return [innerWidth / 2 + o, innerHeight / 2]; }); if (hand) await g.tapAt(...p); else await g.p.mouse.click(...p);
    await until(async () => (await st(g)).way, '引导', 4000); await until(async () => { const s = await st(g); return !s.way && Math.hypot(s.x - far.x, s.z - far.z) < 8; }, '到达', 9000);
  });
}
const want = process.argv.slice(2), web = await serve(dist()), b = await launch(); let bad = 0;
for (const side of ['电脑', '横', '竖', '板']) { if (want.length && !want.includes(side)) continue;
  const g = side === '电脑' ? await open(b, web.url, { name: 'isle', cls: Rover }) : await phone(b, web.url, { 横: { name: 'isle' }, 竖: { name: 'isle', w: 390, h: 844 }, 板: { name: 'isle', w: 1180, h: 820, notch: false } }[side]); /* 手机同样只在截图时画场景 */ if (side !== '电脑') { for (const k of ['draw', 'shot', 'frames']) g[k] = Rover.prototype[k]; await g.draw(false); } try { await sleep(1200); await g.begin('云游'); await sleep(1500); await play(g, side); } catch (e) { bad++; console.log('中断：', e); } g.logs = g.logs.filter(x => !/KHR_parallel_shader_compile/.test(x)); bad += g.report(); await g.ctx.close();
}
await b.close(); web.close(); process.exitCode = bad ? 1 : 0;
