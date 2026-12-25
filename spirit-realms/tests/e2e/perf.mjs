/**
 * 性能与稳定性：满配灵阵混战与 30 只怪同屏时每帧脚本耗时、连续切世界、三档画质切换、20 分钟等效挂机。
 *   node tests/e2e/perf.mjs [fight] [worlds] [quality] [idle]   缺省全跑
 * 每帧脚本耗时＝主循环里除渲染（engine.render）以外的全部；长卡按主线程每个任务的 CPU 时间算（浏览器追踪里的 tdur），不受别的进程抢占影响，但含提交渲染指令的开销。
 */
import { loadavg } from 'node:os';
import { sleep } from './lib.mjs';
import { start } from './rover.mjs';
import { team, WORLDS } from './worlds.mjs';

const FULL = { weapon: 'leafox', wing: 'galehawk', relic: 'voltel', armor: 'pebblehog', r1: 'cindercub', r2: 'frostowl', r3: 'inkoct', r4: 'windkoi', core: 'magmadon', f1: 'yetimp', f2: 'sandviper' };
/** 给主循环与各模块装计时器 */
export const meter = g => g.ev(() => {
  const a = window.__app, M = window.__meter = { on: false, frame: [], part: {}, msg: [], long: [] }, wrap = (o, k, n) => { const f = o[k]; o[k] = function (...x) { const t = performance.now(), r = f.apply(this, x); if (M.on) M.part[n] = (M.part[n] ?? 0) + performance.now() - t; return r; }; };
  wrap(a.ctl, 'update', '操控'); wrap(a.store, 'interpolate', '插值'); wrap(a.world, 'update', '世界'); wrap(a.ents, 'update', '实体'); wrap(a.fx, 'update', '特效'); wrap(a.audio, 'update', '声音'); wrap(a.engine, 'render', '渲染');
  const L = a.loop; a.loop = t => { const s = performance.now(), r0 = M.part['渲染'] ?? 0; L(t); if (M.on) M.frame.push(performance.now() - s - ((M.part['渲染'] ?? 0) - r0)); }; const R = a.store.recv.bind(a.store); a.store.recv = ms => { const s = performance.now(); R(ms); if (M.on) M.msg.push(performance.now() - s); };
  new PerformanceObserver(l => { if (M.on) for (const e of l.getEntries()) M.long.push(Math.round(e.duration)); }).observe({ entryTypes: ['longtask'] });
});
export const take = (g, on) => g.ev(on => { const M = window.__meter; if (on) { M.frame = []; M.part = {}; M.msg = []; M.long = []; M.on = true; return; } M.on = false; const s = [...M.frame].sort((a, b) => a - b), q = k => +(s[Math.min(s.length - 1, Math.floor(s.length * k))] ?? 0).toFixed(1), sum = l => l.reduce((a, b) => a + b, 0); return { 帧数: s.length, 平均: +(sum(s) / s.length).toFixed(2), 中位: q(0.5), p95: q(0.95), p99: q(0.99), 最大: q(1), 分项每帧: Object.fromEntries(Object.entries(M.part).map(([k, v]) => [k, +(v / s.length).toFixed(2)])), 收消息每帧: +(sum(M.msg) / s.length).toFixed(2), 收消息最大: +Math.max(0, ...M.msg).toFixed(1), 长任务: M.long }; }, on);
/** 追踪 act 期间主线程的每个任务，返回 CPU 时间超过 50 毫秒的（毫秒，由大到小）与其中最耗时的几项 */
export async function trace(g, act) {
  const b = g.ctx.browser(); await b.startTracing(g.p, { categories: ['toplevel', 'devtools.timeline', 'disabled-by-default-devtools.timeline', '__metadata'] }); await act(); const ev = JSON.parse((await b.stopTracing()).toString()).traceEvents, mains = new Set(ev.filter(e => e.name === 'thread_name' && e.args?.name === 'CrRendererMain').map(e => e.pid + ':' + e.tid)), by = new Map();
  for (const e of ev) { const k = e.pid + ':' + e.tid; if (mains.has(k) && e.ph === 'X' && e.tdur) (by.get(k) ?? by.set(k, []).get(k)).push(e); } const l = [...by.values()].sort((a, b) => b.reduce((s, e) => s + e.tdur, 0) - a.reduce((s, e) => s + e.tdur, 0))[0] ?? [], tasks = l.filter(e => /RunTask$/.test(e.name));
  return tasks.filter(t => t.tdur > 50000).sort((a, b) => b.tdur - a.tdur).map(t => { const sub = {}; for (const e of l) if (e !== t && !/RunTask$/.test(e.name) && e.ts >= t.ts && e.ts + e.dur <= t.ts + t.dur) { const n = e.name + (e.args?.data?.functionName ? ':' + e.args.data.functionName : ''); sub[n] = (sub[n] ?? 0) + e.tdur; } return { ms: Math.round(t.tdur / 1000), sub: Object.entries(sub).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([n, v]) => `${n} ${(v / 1000).toFixed(0)}`).join(' ') }; });
}
/** 回收后量一次驻留 */
export async function census(g) { const c = g.cdp ??= await g.ctx.newCDPSession(g.p); await c.send('HeapProfiler.collectGarbage'); await sleep(150); await c.send('HeapProfiler.collectGarbage'); const h = await c.send('Runtime.getHeapUsage'), p = await g.perf(), x = await g.ev(() => { const a = window.__app; let n = 0; a.engine.scene.traverse(() => n++); return { obj: n, dom: document.getElementsByTagName('*').length }; }); return { heap: +(h.usedSize / 1048576).toFixed(1), ...p, ...x }; }
/** 按住左键并轮流放技能 ms 毫秒 */
async function brawl(g, ms) { const keys = ['right', 'KeyE', 'KeyR', 'KeyQ', 'KeyZ', 'KeyV'], end = Date.now() + ms; await g.grab(); await g.p.mouse.down(); for (let k = 0; Date.now() < end; k++) { const c = keys[k % keys.length]; if (c === 'right') await g.p.mouse.click(g.mx, g.my, { button: 'right' }); else await g.key(c, 40); if (k % 3 === 0) await g.look(140, 0); if (k % 8 === 7) await g.cheat('heal'); await sleep(220); } await g.p.mouse.up(); }

const T = {
  async fight(g) {
    await g.cheat('time 10', 'lv 40', 'tech all', 'beast all 40', 'god'); await sleep(800); await team(g, FULL); await sleep(1500); const [p] = await g.pois('camp'); if (p) { await g.cheat(`tp ${p.x + 25} ${p.z}`); await sleep(2500); } await take(g, true); await sleep(5000); const idle = await take(g, false); g.say('站立不动', JSON.stringify(idle));
    await g.step('满配混战：平均每帧脚本 <6 毫秒，无 >50 毫秒长卡', async () => { await g.cheat('spawn sandviper 38 4', 'spawn cindercub 38 4'); await take(g, true); const long = await trace(g, () => brawl(g, 15000)), r = await take(g, false); delete r.长任务; g.say(JSON.stringify(r)); for (const t of long) g.say('长卡', t.ms, t.sub); if (r.平均 >= 6) throw new Error(`平均 ${r.平均}`); if (long.length) throw new Error(`长卡 ${long.map(t => t.ms)}`); return `平均 ${r.平均}，p95 ${r.p95}，最大 ${r.最大}（负载 ${loadavg()[0].toFixed(1)}）`; });
    await g.step('30 只怪同屏：平均每帧脚本 <6 毫秒，无 >50 毫秒长卡', async () => { for (const s of ['sandviper 60 12', 'yetimp 60 6', 'bonewolf 60 6', 'galehawk 60 6']) { await g.cheat('spawn ' + s); await sleep(400); } await sleep(1500); const n = (await g.near({ k: 'beast', alive: true, r: 45 })).length; await take(g, true); const long = await trace(g, () => brawl(g, 15000)), r = await take(g, false), m = (await g.near({ k: 'beast', alive: true, r: 45 })).length; delete r.长任务; g.say(JSON.stringify(r)); for (const t of long) g.say('长卡', t.ms, t.sub); await g.shot('horde'); if (n < 30) throw new Error(`只有 ${n} 只`); if (r.平均 >= 6) throw new Error(`平均 ${r.平均}`); if (long.length) throw new Error(`长卡 ${long.map(t => t.ms)}`); return `${n}→${m} 只，平均 ${r.平均}，p95 ${r.p95}，最大 ${r.最大}（负载 ${loadavg()[0].toFixed(1)}）`; });
    await g.cheat('kill 60', 'god');
  },
  async worlds(g) {
    const l = ['ember', 'frost', 'verdant'], rows = []; await g.cheat('worlds all', 'lv 60'); await g.draw(true);
    await g.step('连续切世界 10 次，驻留不涨', async () => { for (let k = 0; k < 13; k++) { const id = l[k % 3]; await take(g, true); await g.cheat('world ' + id); await g.arrive(id, 90000); await sleep(1500); const m = await take(g, false), c = await census(g); rows.push({ id, ...c }); g.say(id, JSON.stringify(c), '长任务', m.长任务.join(' ')); } const a = rows.filter(r => r.id === 'verdant'), x = a[0], y = a.at(-1), up = k => (y[k] - x[k]) / x[k]; const bad = ['heap', 'geo', 'tex', 'prog', 'ents', 'obj', 'dom'].filter(k => up(k) > (k === 'heap' ? 0.15 : 0.12)); if (bad.length) throw new Error(bad.map(k => `${k} ${x[k]}→${y[k]}`).join('，')); return `青岚首末：堆 ${x.heap}→${y.heap} MB，几何 ${x.geo}→${y.geo}，纹理 ${x.tex}→${y.tex}`; }); await g.draw(false);
  },
  async quality(g) {
    await g.draw(true); const seen = [];
    await g.step('设置里切三档画质，预热一轮后再切两轮，几何与纹理不涨', async () => { for (const n of ['流畅', '华美', '均衡', '流畅', '华美', '均衡', '流畅', '华美', '均衡']) { await g.key('Escape'); await g.until(() => window.__app.ui.current === 'menu', null, 5000, '菜单'); await g.p.locator('#ui').getByText('设置', { exact: true }).first().click(); await g.until(() => window.__app.ui.current === 'settings', null, 5000, '设置'); await g.p.locator('#ui .seg button', { hasText: new RegExp(`^${n}`) }).first().click(); await sleep(400); await g.close(); await g.frames(8); if (seen.length < 3) await g.shot('q-' + n); const c = await census(g); seen.push({ n, q: await g.ev(() => window.__app.settings.quality.value), ...c }); g.say(n, JSON.stringify(seen.at(-1))); } for (const n of ['流畅', '华美', '均衡']) { const [, a, b] = seen.filter(s => s.n === n);   /* 头一轮只作预热：各档的模型与着色器都是那时才第一次载入 */ if (a.q === seen.find(s => s.n !== n).q) throw new Error('画质没有切换'); if (b.geo > a.geo * 1.05 + 4 || b.tex > a.tex + 3) throw new Error(`${n}：几何 ${a.geo}→${b.geo}，纹理 ${a.tex}→${b.tex}`); } }); await g.draw(false);
  },
};
/** 挂机：停用 Worker 让模拟在主线程跑，再把时钟拨快 K 倍，几分钟走完 20 分钟 */
async function idle() {
  const K = 6, { g, close } = await start({ name: 'idle', w: 960, h: 540, quality: 'low', init: () => {} }); try {
    await g.p.addInitScript(K => { delete window.Worker; const now = performance.now.bind(performance), t0 = now(), raf = window.requestAnimationFrame.bind(window); performance.now = () => t0 + (now() - t0) * K; window.requestAnimationFrame = f => raf(() => f(performance.now())); }, K); await g.p.reload(); await g.until(() => window.__app, null, 30000, '启动'); g.logs.length = 0; await g.begin(); await g.cheat('lv 30', 'beast all 30', 'tech all', 'kit'); await sleep(500); await team(g, FULL); await g.cheat('god'); await sleep(8000);
    await g.step('20 分钟等效挂机，驻留不涨', async () => { const rows = [], end = Date.now() + 20 * 60000 / K, t0 = await g.ev(() => window.__app.store.day.value + window.__app.store.time.value); while (Date.now() < end) { const c = await census(g); rows.push(c); g.say(JSON.stringify({ ...c, day: await g.ev(() => +(window.__app.store.day.value + window.__app.store.time.value).toFixed(2)) })); await sleep(Math.min(20000, Math.max(500, end - Date.now()))); } const n = rows.length, avg = (k, a, b) => rows.slice(a, b).reduce((s, r) => s + r[k], 0) / (b - a), x = 1, m = Math.ceil(n / 3), bad = ['heap', 'geo', 'tex', 'ents', 'obj', 'dom'].filter(k => avg(k, n - m, n) > avg(k, x, x + m) * 1.2 + 5); if (bad.length) throw new Error(bad.map(k => `${k} ${avg(k, x, x + m).toFixed(0)}→${avg(k, n - m, n).toFixed(0)}`).join('，')); return `游戏内走过 ${(await g.ev(() => window.__app.store.day.value + window.__app.store.time.value) - t0).toFixed(2)} 天，堆 ${avg('heap', x, x + m).toFixed(0)}→${avg('heap', n - m, n).toFixed(0)} MB`; });
    g.logs = g.logs.filter(l => !/采样线程不可用|Worker 不可用/.test(l)); return g.report();   // 这一段故意停用了 Worker
  } finally { await close(); }
}
const want = process.argv.slice(2).length ? process.argv.slice(2) : ['fight', 'worlds', 'quality', 'idle']; let bad = 0;
if (want.some(w => T[w])) { const { g, close } = await start({ name: 'perf', quality: 'mid' }); try { await g.begin(); await meter(g); for (const w of want) if (T[w]) await T[w](g); bad += g.report(); } catch (e) { console.log('中断：', e); bad = 1; } finally { await close(); } }
if (want.includes('idle')) bad += await idle(); process.exitCode = bad ? 1 : 0;
