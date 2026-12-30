/**
 * 十人同房：一个真实页面 + 九个直连机器人，量客户端每帧脚本耗时、绘制次数、流量与服务器占用。
 *   node tests/e2e/net-ten.mjs
 * 依次量：独自一人、十人站着、十人边跑边混战。机器人带满十一位灵阵，轮流放幻技。环境变量见 lib.mjs，截图在 E2E_OUT。
 * 软件渲染的帧率没有参考价值，看「脚本」占主线程的比例（处理器时间，不受机器忙闲影响；帧数越多占比越高）与绘制次数、三角形数。
 */
import { readFileSync } from 'node:fs';
import { cpus, loadavg } from 'node:os';
import { dist, launch, sleep } from './lib.mjs';
import { bot, ease, gameServer, host, newPage, ok } from './net-lib.mjs';

const SETS = [['leafox', 'galehawk', 'voltel', 'pebblehog', 'cindercub', 'frostowl', 'inkoct', 'windkoi', 'magmadon', 'yetimp', 'sandviper'], ['cindercub', 'windkoi', 'frostowl', 'yetimp', 'leafox', 'voltel', 'galehawk', 'sandviper', 'magmadon', 'pebblehog', 'inkoct'], ['voltel', 'inkoct', 'windkoi', 'sandviper', 'galehawk', 'pebblehog', 'cindercub', 'leafox', 'magmadon', 'frostowl', 'yetimp']];
const SLOTS = ['weapon', 'wing', 'relic', 'armor', 'r1', 'r2', 'r3', 'r4', 'core', 'f1', 'f2'], cpu = pid => { const l = readFileSync(`/proc/${pid}/stat`, 'utf8').split(') ')[1].split(' '); return (+l[11] + +l[12]) * 10; };
const srv = await gameServer({ web: dist(), profile: true }), b = await launch(), g = await newPage(b, srv.url, '房主', { w: 960, h: 540 }), bots = [];
await g.step('开房', async () => { const code = g.code = await host(g, { name: '十人' }); await g.cheat('god', 'lv 40', 'beast all 40', 'time 10', 'weather clear'); return code; }, true);
await g.ev(() => {
  const a = window.__app, M = window.__m = { on: false, frame: [], msg: [], long: [], bytes: 0, r: 0 }, R = a.engine.render; a.engine.render = dt => { const t = performance.now(); R(dt); M.r += performance.now() - t; };
  const L = a.loop; a.loop = t => { const s = performance.now(); M.r = 0; L(t); if (M.on) {
    M.frame.push(performance.now() - s - M.r);
    if (M.group) M.min = Math.min(M.min, [...a.store.ents.values()].filter(e => e.v.k === 'player' && e.v.ultOn).length);
  } }; const V = a.store.recv.bind(a.store); a.store.recv = ms => { const s = performance.now(); V(ms); if (M.on) M.msg.push(performance.now() - s); };
  new PerformanceObserver(l => { if (M.on) for (const e of l.getEntries()) M.long.push(Math.round(e.duration)); }).observe({ entryTypes: ['longtask'] });
});
/** 主线程各项累计秒数，按线程实际占用的处理器时间计，机器忙不忙都一样 */
const cdp = await g.ctx.newCDPSession(g.p); await cdp.send('Performance.setTimeDomain', { timeDomain: 'threadTicks' }).catch(() => {}); await cdp.send('Performance.enable', { timeDomain: 'threadTicks' });
const main = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
/** 收到的字节：wire 是压缩后真正走网线的，raw 是解压后的 */
const traffic = () => [bots.reduce((n, x) => n + x.ws._socket.bytesRead, 0), bots.reduce((n, x) => n + x.bytes, 0)];
/** 量 ms 毫秒；期间不画画面（软件渲染会占满主线程，连收包都排队），量完再补一张截图 */
async function measure(name, ms, limit) {
  await ease(g, 1e9); await sleep(1500); const start = srv.log().length, c0 = cpu(srv.pid), n0 = traffic(), p0 = await main(); await g.ev(group => { const M = window.__m; M.group = group; M.min = 10; M.frame = []; M.msg = []; M.long = []; M.on = true; }, name === '十人同时变身'); const t0 = Date.now(); await sleep(ms); const dt = Date.now() - t0, p1 = await main(), pc = k => +((p1[k] - p0[k]) / dt * 1e5).toFixed(1), load = cpu(srv.pid) - c0, net = traffic().map((v, i) => ((v - n0[i]) / Math.max(1, bots.length) / dt).toFixed(1));
  const r = await g.ev(() => { const M = window.__m, a = window.__app, s = [...M.frame].sort((x, y) => x - y), q = k => +(s[Math.floor(s.length * k)] ?? 0).toFixed(1), i = a.engine.renderer.info; M.on = false; return { 同变最少: M.group ? M.min : undefined, 帧数: s.length, 每帧平均: +(s.reduce((x, y) => x + y, 0) / s.length).toFixed(2), 九五: q(0.95), 收包平均: +(M.msg.reduce((x, y) => x + y, 0) / Math.max(1, M.msg.length)).toFixed(2), 实体: a.store.ents.size, 延迟: a.store.ping.value }; });
  const ticks = [...srv.log().slice(start).matchAll(/ticks (\[[^\n]+\])/g)].flatMap(m => JSON.parse(m[1])).sort((a, b) => a - b);
  ok(ticks.length > 0, '服务器没有计时');
  Object.assign(r, { 模拟帧: ticks.length, 模拟平均: +(ticks.reduce((a, b) => a + b, 0) / ticks.length).toFixed(2), 模拟九五: +ticks[Math.floor(ticks.length * .95)].toFixed(2) });
  if (name === '十人同时变身') {
    ok(r.帧数 > 0 && r.同变最少 === 10, '采样期间有人退出变身');
    ok(bots.every(x => x.vit.ultOn), '采样结束有客人退出变身');
  }
  await g.shot(name); Object.assign(r, await g.ev(() => { const i = window.__app.engine.renderer.info.render; return { 绘制: i.calls, 三角形: i.triangles }; }), { 主线程占用: pc('TaskDuration') + '%', 脚本: pc('ScriptDuration') + '%', 样式布局: +(pc('RecalcStyleDuration') + pc('LayoutDuration')).toFixed(1) + '%', 服务器占核: (load / dt * 100).toFixed(0) + '%', 每人流量: bots.length ? `${net[0]} KB/s（解压后 ${net[1]}）` : '—' }); await ease(g, 1200);
  console.log(`  ${name}`, JSON.stringify(r)); const cpuMs = +((p1.ScriptDuration - p0.ScriptDuration) * 1000 / r.帧数).toFixed(2); ok(pc('ScriptDuration') < limit, `脚本占主线程 ${r.脚本}，超过 ${limit}%`); return `脚本占主线程 ${r.脚本}（每帧摊 ${cpuMs} 毫秒），绘制 ${r.绘制} 次，服务器 ${r.服务器占核}，每人 ${r.每人流量}`;
}
console.log(`${cpus().length} 核，系统负载 ${loadavg().map(x => x.toFixed(1))}`); await sleep(4000); await g.step('独自一人', () => measure('独自', 6000, 25));
await g.step('九人入房', async () => {
  const p = await g.me(); for (let i = 0; i < 9; i++) { const x = await bot(srv.url, g.code, '客' + (i + 1)); bots.push(x); await x.until(x => x.vit); x.cheat('lv 40', 'tech all', 'beast all 40', 'god'); } await sleep(1500);
  bots.forEach((x, i) => { SLOTS.forEach((s, k) => { const u = (x.self.beasts ?? []).find(q => q.sp === SETS[i % 3][k])?.uid; if (u) x.send({ c: 'loadout', slot: s, uid: u }); }); x.cheat(`tp ${p.x + Math.sin(i * 0.7) * 5} ${p.z + Math.cos(i * 0.7) * 5}`); }); await sleep(2500);
  const seen = await g.ev(() => [...window.__app.store.ents.values()].filter(e => e.v.k === 'player').map(e => [e.v.name, Object.keys(e.v.gear ?? {}).length])); ok(seen.length === 10, `只看到 ${seen.length} 人`); ok(seen.filter(s => s[1] >= 4).length >= 9, '有人的幻化没显示：' + JSON.stringify(seen)); return `${bots.length} 人`;
}, true);
await g.step('十人站着', () => measure('十人站着', 8000, 40));
await g.step('十人同时变身', async () => {
  await ease(g, 1e9);
  const p = await g.me();
  bots.forEach((x, i) => {
    const d = 4 + 2 * Math.floor(i / 3), u = (i % 3 - 1) * 2.1;
    x.cheat(`tp ${p.x + Math.sin(p.yaw) * d + Math.cos(p.yaw) * u} ${p.z + Math.cos(p.yaw) * d - Math.sin(p.yaw) * u}`);
  }); await sleep(500);
  await g.ev(() => {
    const a = window.__app;
    for (const [slot, sp] of Object.entries({ weapon: 'leafox', armor: 'skyqilin', wing: 'galehawk', relic: 'voltel' }))
      a.send({ c: 'loadout', slot, uid: a.store.beasts.value.find(b => b.sp === sp).uid });
  });
  await g.cheat('heal'); await g.until(() => !!window.__app.store.loadout.value.compiled.ult, null, 5000, '房主两主位');
  await g.grab();
  for (const x of bots) { x.cheat('heal'); x.send({ c: 'cast', key: 'ult', aim: x.aim(x) }); }
  await g.key('KeyV');
  const ten = () => g.ev(() => [...window.__app.store.ents.values()].filter(e => e.v.k === 'player' && e.v.ultOn).length);
  await g.until(() => [...window.__app.store.ents.values()].filter(e => e.v.k === 'player' && e.v.ultOn).length === 10, null, 8000, '十人都在变身');
  await g.cheat('spawn pebblehog 60 6');
  const t = setInterval(() => {
    for (const x of bots) {
      const u = [...x.ents.values()].find(e => e.sp === 'pebblehog' && e.hp > 0) ?? x, aim = x.aim(u, u.id);
      if (x.vit.ultOn?.seg >= 9) x.send({ c: 'cast', key: 'ult', aim });
      x.send({ c: 'attack', aim });
    }
  }, 380);
  try { const note = await measure('十人同时变身', 6000, 70); ok(await ten() === 10, '测量结束有人退出变身'); return note; }
  finally { clearInterval(t); }
});
await g.step('十人混战', async () => {
  await g.cheat('spawn sandviper 40 5', 'spawn yetimp 40 5', 'spawn cindercub 40 5'); let k = 0; const home = bots.map(x => [x.x, x.z]), keys = ['weapon', 'wing', 'relic', 'armor', 'combo', 'ult'];
  const t = setInterval(() => { k++; bots.forEach((x, i) => { const foe = [...x.ents.values()].filter(e => e.k === 'beast' && e.data?.mode === 'wild' && Math.hypot(e.x - x.x, e.z - x.z) < 18)[0] ?? { x: x.x + 3, y: x.y, z: x.z }; const a = k * 0.1 + i; x.move(home[i][0] + Math.sin(a) * 2, home[i][1] + Math.cos(a) * 2, 'run'); if (k % 5 === i % 5) x.send({ c: 'attack', aim: x.aim(foe, foe.id) }); if (k % 14 === i) x.send({ c: 'cast', key: keys[(k / 14 | 0) % 6], aim: x.aim(foe, foe.id) }); if (k % 40 === 0) x.cheat('heal'); }); if (k % 60 === 0) bots[0].cheat('spawn sandviper 40 6'); }, 100);
  try { await sleep(1500); return await measure('十人混战', 15000, 70); } finally { clearInterval(t); }
});
await g.step('全员仍在线', async () => { ok(bots.every(x => !x.closed), '有人掉线：' + bots.map(x => x.closed)); const n = await g.ev(() => window.__app.store.party.value.length); ok(n === 10, `队伍里 ${n} 人`); await g.panel('KeyP', 'party'); await g.shot('十人队伍'); await g.close(); });
await g.step('远处的人不占开销', async () => {
  const p = await g.me(), n0 = await g.ev(() => window.__app.store.ents.size); bots.forEach((x, i) => x.cheat(`tp ${p.x + Math.sin(i * 0.7) * 150} ${p.z + Math.cos(i * 0.7) * 150}`)); await g.until(() => [...window.__app.store.ents.values()].filter(e => e.v.k === 'player').length === 1, null, 8000, '走远的人从画面上消失'); const note = await measure('九人散开', 6000, 25), far = await g.ev(() => window.__app.store.party.value.length); ok(far === 10, '走远的人不在队伍名单里了'); return `实体 ${n0} → ${await g.ev(() => window.__app.store.ents.size)}，` + note;
});
await g.step('散场', async () => { bots.forEach(x => x.close()); await g.until(() => [...window.__app.store.ents.values()].filter(e => e.v.k === 'player').length === 1, null, 8000, '离开的人从画面上消失'); });
g.logs = g.logs.filter(x => !/KHR_parallel_shader_compile/.test(x)); process.exitCode = g.report() ? 1 : 0; const bad = srv.log().split('\n').filter(l => /\[(room|cmd|join|ws|未|存档)/.test(l)); if (bad.length) { console.log('服务器报错：\n  ' + bad.slice(0, 10).join('\n  ')); process.exitCode = 1; }
await b.close(); await srv.close();
