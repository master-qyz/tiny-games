// 绘制开销与显存。
//   node tools/perf.mjs [--only=bank.central,road] [--q=high] [--w=640 --h=360] [--top=5]     逐个画面打一行；--top 列出画得最多的前几名
//   node tools/perf.mjs --check [--only=…]     对着 tools/budget.json 判红绿，有红退出码 1
//   node tools/perf.mjs --alloc [--only=…]     每个画面真跑 5 秒，列出每帧新建对象最多的地方
// 画面登记在 tools/scenes/*.js，取最糟的那一刻。次数、三角形、显存是准的（三角形含阴影、倒影、后视镜）；毫秒来自软件渲染，机器快慢不一，
// 所以拿线上 V2 的第一家银行当尺子：同一台机器先画它，再比倍数。V2 的成品只读，永远不变。
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { host, registry, openScene, cli, isMain, ROOT } from './drive.mjs';
const HOOK = readFileSync(new URL('./gl-hook.js', import.meta.url), 'utf8'), BUDGET = JSON.parse(readFileSync(new URL('./budget.json', import.meta.url), 'utf8')), V2 = resolve(ROOT, '../docs/vault-rush-v2/index.html');

/** 画 5 帧量数。before：进场以前编译了几个着色器 */
const shoot = ({ t0, top }) => {
  const V = __vr, enter = Math.round(performance.now() - t0); __frame(3); const l1 = __gl.link, f = __frame(5), out = { ...__memo(), ...f, enter, link: __gl.link - l1 }; if (!top) return out;
  const M = []; V.cur.scene.traverseVisible((o) => { if (!o.isMesh || !o.geometry) return; const G = o.geometry, n = ((G.drawRange.count < 1e9 ? G.drawRange.count : (G.index || G.attributes.position)?.count) || 0) / 3 * (o.isInstancedMesh ? o.count : 1); let p = o.name; for (let q = o.parent; q && !p; q = q.parent) p = q.name && `(${q.name})`; M.push([n, `${Math.round(n)} ${p || o.material?.name || o.type}${o.isInstancedMesh ? ' ×' + o.count : ''}`]); });
  out.mesh = M.sort((a, b) => b[0] - a[0]).slice(0, top).map((x) => x[1]); out.texs = [...__gl.texMap.values()].sort((a, b) => b.b - a.b).slice(0, top).map((m) => `${m.w}x${m.h} ${(m.b / 1048576).toFixed(1)}MB`); return out;
};
/** 尺子：线上 V2 第一家银行，高画质。没有成品时返回 null，毫秒就不判 */
export async function ruler(H, { q = 'high', w = 640, h = 360 } = {}) {
  if (!existsSync(V2)) return null; const g = await H.open({ url: 'file://' + V2, params: `debug&fresh&q=${q}&noloop&mode=hub`, w, h, init: HOOK });
  try { const t0 = await g.page.evaluate(() => performance.now()); await g.page.evaluate(async () => { const V = __vr; V.finishHeist = () => {}; await V.startHeist(0, { seed: 5, sec: 0 }); V.fast(4); }); return await g.page.evaluate(shoot, { t0, top: 0 }); } finally { await g.close(); }
}
/** 返回 [{ id, kind, …量到的, over:[超了哪几项] }] */
export async function perf(H, { only = '', q = 'high', w = 640, h = 360, top = 0, check = false, more = '', log = () => {} } = {}) {
  const base = check ? await ruler(H, { q, w, h }) : null, rows = []; if (base) log(`尺子（线上 V2 第一家银行） 绘制 ${base.calls} 三角 ${base.tris}k 一帧 ${base.min}ms 进场 ${base.enter}ms`);
  // 自己另搭一条街的画面（kind street）前后各换一个新网页：游戏里从来只有一条街，两条街的图集会算重；网页崩了也换新的接着量
  const open = () => H.open({ params: `debug&fresh&q=${q}&noloop&mode=free${more && '&' + more}`, w, h, init: HOOK }), errs = []; let g = await open(), was = ''; const renew = async () => { errs.push(...g.errors); await g.close().catch(() => {}); g = await open(); was = ''; };
  for (const s of await registry('scenes', only)) {
    const B = BUDGET[s.kind], over = []; let r; if (was && (s.kind === 'street' || was === 'street')) await renew(); was = s.kind;
    try { const t0 = await g.page.evaluate(() => performance.now()); await openScene(g.page, s); r = await g.page.evaluate(shoot, { t0, top: top || (check ? 5 : 0) }); } catch (e) { rows.push({ id: s.id, kind: s.kind, over: ['进不去'] }); log(`红  ${s.id}  进不去：${e.message.split('\n')[0].slice(0, 200)}`); await renew(); continue; }
    if (check && B) for (const k of ['calls', 'tris', 'texMB', 'link']) if (r[k] > B[k]) over.push(`${{ calls: '绘制', tris: '三角（千）', texMB: '显存', link: '进场后又编译' }[k]} ${r[k]} > ${B[k]}`);
    if (check && B && base) { const m = r.min / base.min, e = r.enter / base.enter; if (m > B.ms) over.push(`一帧是尺子的 ${m.toFixed(2)} 倍 > ${B.ms}`); if (e > B.enter) over.push(`进场是尺子的 ${e.toFixed(2)} 倍 > ${B.enter}`); }
    rows.push({ id: s.id, kind: s.kind, ...r, over }); log(`${check ? (over.length ? '红  ' : '绿  ') : ''}${s.id.padEnd(22)} 绘制 ${r.calls} 三角 ${r.tris}k 一帧 ${r.ms}/${r.min}ms${base ? ` ×${(r.min / base.min).toFixed(2)}` : ''} | 进场 ${r.enter}ms 又编译 ${r.link} | 程序 ${r.prog} 几何 ${r.geo} 贴图 ${r.tex} 显存 ${r.texMB}+${r.rbMB}MB${over.length ? '\n    超了：' + over.join('；') : ''}`);
    if (r.mesh && (top || over.some((x) => /绘制|三角/.test(x)))) log('    网格：' + r.mesh.join(' | ')); if (r.texs && (top || over.some((x) => /显存/.test(x)))) log('    贴图：' + r.texs.join(' | '));
  }
  errs.push(...g.errors); if (errs.length) { rows.push({ id: '页面报错', over: [...new Set(errs)].slice(0, 5) }); log('报错 ' + errs.slice(0, 3).join('\n')); } await g.close(); return rows;
}
/** 每帧新建的对象：真跑 5 秒，采样堆分配，按自己的文件归堆 */
export async function alloc(H, { only = '', q = 'low', secs = 5, log = () => {} } = {}) {
  const g = await H.open({ params: `debug&fresh&q=${q}&noloop&mode=free`, w: 640, h: 360 }), cdp = await g.ctx.newCDPSession(g.page), rows = []; await cdp.send('HeapProfiler.enable');
  for (const s of await registry('scenes', only)) {
    await openScene(g.page, s); await cdp.send('HeapProfiler.startSampling', { samplingInterval: 4096, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
    await g.page.evaluate((n) => { const V = __vr; for (let i = 0; i < n * 60; i++) { V.step(1 / 60); if (i % 6 === 0) V.engine.render(V.cur.scene, V.cur.camera, 1 / 60); } }, secs); // 画面每 6 帧画一次：软件渲染太慢，分配主要在逻辑里
    const { profile } = await cdp.send('HeapProfiler.stopSampling'), by = new Map(); (function go(n) { const u = n.callFrame, own = /\/src\//.test(u.url); if (n.selfSize && own) { const k = `${u.url.replace(/^.*\/src\//, 'src/').split('?')[0]}  ${u.functionName || '(无名)'}:${u.lineNumber + 1}`; by.set(k, (by.get(k) || 0) + n.selfSize); } n.children.forEach(go); })(profile.head);
    const list = [...by].map(([k, v]) => [k, v / 1024 / secs]).sort((a, b) => b[1] - a[1]).slice(0, 10), over = list.filter((x) => x[1] > BUDGET.alloc.kbPerSec).map((x) => `${x[0]} 每秒 ${x[1].toFixed(0)}KB`);
    rows.push({ id: s.id, list, over }); log(`${over.length ? '红' : '绿'}  ${s.id}\n    ${list.map((x) => `${x[1].toFixed(0).padStart(5)}KB/秒  ${x[0]}`).join('\n    ')}`);
  }
  await g.close(); return rows;
}
if (isMain(import.meta.url)) {
  const a = cli(), H = await host(), o = { only: a.only || '', log: console.log, more: a.more || '', ...(a.q && { q: a.q }) }; let rows = [];
  try { rows = a.alloc ? await alloc(H, o) : await perf(H, { ...o, w: +a.w || 640, h: +a.h || 360, top: +a.top || 0, check: !!a.check }); } finally { await H.close(); }
  const bad = rows.filter((r) => r.over.length); if (a.check || a.alloc) console.log(`${rows.length} 个画面，超了的 ${bad.length} 个`); process.exit(bad.length ? 1 : 0);
}
