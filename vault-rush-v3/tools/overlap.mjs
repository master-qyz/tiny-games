// 穿模测量：自动玩家跑撤离，逻辑每走一步就把路上所有车身、残骸、路障两两做一次有向盒相交，统计重叠了多久、多深、是谁和谁。
// 用法：node tools/overlap.mjs [地点=corner,savings,…（也认 0–5）] [seeds=3] [tier=mid] [stars=lo] [skill=normal] [--top=8] [--why] [--root=另一份工程的目录]
// --root 指向旧版本就能量改动前的数字。盒子按 8% 收小，擦边不算；同一对车连续相交算一次事件，超过 0.15 秒记为“赖着不走”；--why 附上最深那一刻两边的位置和速度
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const args = process.argv.slice(2), opt = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => [...a.slice(2).split('='), '']).map((a) => a.slice(0, 2))), [banks = '0,1,2,3,4,5', seeds = '3', tier = 'mid', stars = 'lo', skill = 'normal'] = args.filter((a) => !a.startsWith('--'));
const root = resolve(opt.root || resolve(dirname(fileURLToPath(import.meta.url)), '..')), ROADS = ['corner', 'savings', 'jewel', 'central', 'museum', 'reserve'], at = (f) => import(pathToFileURL(resolve(root, 'tools', f)).href);

/** 页面里安装：包一层 __vr.step，每步量一次 */
export function install({ shrink = 0.92 } = {}) {
  const G = globalThis.__vr, step = G.step.bind(G), ids = new WeakMap(); let next = 1; const idOf = (o) => ids.get(o) || (ids.set(o, next), next++);
  const M = (globalThis.__ov = { ev: new Map(), done: [], secs: {}, t: 0, tag: '' }), B = [];
  // 盒子：中心 + 三根轴（世界方向：X=−x，Y=上，Z=s）+ 半边长
  const box = (kind, ref, s, x, y, hw, hh, hl, yaw, q) => { const c = Math.cos(yaw), n = Math.sin(yaw); let R = [[c, 0, n], [0, 1, 0], [-n, 0, c]]; // 车头朝 (sin yaw 向右)
    if (q) { const { x: a, y: b, z: d, w } = q; R = [[1 - 2 * (b * b + d * d), 2 * (a * b + d * w), 2 * (a * d - b * w)], [2 * (a * b - d * w), 1 - 2 * (a * a + d * d), 2 * (b * d + a * w)], [2 * (a * d + b * w), 2 * (b * d - a * w), 1 - 2 * (a * a + b * b)]]; }
    const U = R[1]; B.push({ kind, ref, id: idOf(ref), C: [-x + U[0] * hh, y + U[1] * hh, s + U[2] * hh], R, H: [hw * shrink, hh * shrink, hl * shrink], r: Math.hypot(hw, hh, hl), s, x }); };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const depth = (a, b) => { const D = [b.C[0] - a.C[0], b.C[1] - a.C[1], b.C[2] - a.C[2]]; if (Math.hypot(...D) > a.r + b.r) return 0; let m = 1e9;
    const ax = [...a.R, ...b.R]; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) ax.push(cross(a.R[i], b.R[j]));
    for (const L of ax) { const l = Math.hypot(...L); if (l < 1e-4) continue; let r = 0; for (let i = 0; i < 3; i++) r += a.H[i] * Math.abs(dot(a.R[i], L)) + b.H[i] * Math.abs(dot(b.R[i], L)); const o = (r - Math.abs(dot(D, L))) / l; if (o <= 0) return 0; if (o < m) m = o; } return m; };
  G.step = (dt) => {
    step(dt); const c = G.cur; if (!c?.van || !c.track || c.finished) return; const van = c.van; B.length = 0;
    const near = (s) => s > van.s - 40 && s < van.s + 220;
    if (!van.tumble && c.loseKind !== 'water') box('面包车', van, van.s, van.x, van.h, van.hw, 1.1, van.hl, van.yaw);
    for (const a of c.traffic.list) if (near(a.s)) a.mode === 'wreck' ? box('残骸', a, a.s, a.x, a.y, a.t.hw, a.t.h / 2, a.t.hl, 0, a.q) : box(a.cross ? '横穿车' : '车流', a, a.s, a.x, a.y, a.t.hw, a.t.h / 2, a.t.hl, a.yaw);
    for (const p of c.police.list) if (near(p.s) && !p.wet) p.mode === 'wreck' ? box('残骸', p, p.s, p.x, p.y, p.hw, p.K.h / 2, p.hl, 0, p.q) : box(p.mode === 'parked' ? '停着的警车' : '警车', p, p.s, p.x, p.y, p.hw, p.K.h / 2, p.hl, p.yaw);
    for (const b of c.bodies.list) { const t = c.traffic.types.find((q) => q.pool === b.pool); if (t && near(b.s) && b.life - b.t > 0.2) box('残骸', b, b.s, b.x, b.y - b.lift * 0.6, t.hw, t.h / 2, t.hl, 0, b.q); }
    for (const o of c.obs.list) if (!o.def.pick && !o.dead && near(o.s) && o.y < 6 && !['spikes', 'cone'].includes(o.kind)) box(o.kind === 'ramp' ? '坡道' : '路障', o, o.s, o.x, o.y, o.hw, o.h / 2, o.hl, o.yaw);
    const f = c.fin; if (f.tr?.visible && f.front < 60) box('火车', f, f.sc, f.side * (f.front + f.L / 2), 0, 1.45, 1.8, f.L / 2, Math.PI / 2);
    B.sort((a, b) => a.C[2] - b.C[2]); M.t += dt; const seen = new Set();
    for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length && (B[j].C[2] - B[i].C[2] < 12 || B[j].kind === '火车' || B[i].kind === '火车'); j++) {
      const a = B[i], b = B[j], ks = [a.kind, b.kind]; if (ks.every((k) => k === '路障' || k === '坡道')) continue; // 静物之间另算
      if (ks.includes('坡道') && (ks.includes('面包车') || ks.includes('警车') || ks.includes('残骸'))) continue; // 坡道本来就是开上去的
      const d = depth(a, b); if (d < 0.02) continue; const key = Math.min(a.id, b.id) + ':' + Math.max(a.id, b.id), pair = ks.sort().join(' × '); seen.add(key);
      let e = M.ev.get(key); if (!e || e.pair !== pair) { if (e) M.done.push(e); M.ev.set(key, (e = { pair, secs: 0, deep: 0, tag: M.tag, t0: +c.t.toFixed(2) })); } e.secs += dt; if (d > e.deep) { e.deep = d; e.t = +c.t.toFixed(2); e.ds = +((a.s + b.s) / 2 - van.s).toFixed(1); e.over = c.over || ''; e.why = [a, b].map((o) => `${o.kind}{s${(o.s - van.s).toFixed(1)} x${o.x.toFixed(1)} v${(o.ref.VS ?? o.ref.v ?? 0).toFixed(0)},${(o.ref.vx || 0).toFixed(0)}${o.ref.hull ? ` 盒 s${(o.ref.hull.s - van.s).toFixed(1)} x${o.ref.hull.x.toFixed(1)} y${o.ref.hull.y0.toFixed(1)}~${o.ref.hull.y1.toFixed(1)} ${o.ref.hull.es.toFixed(1)}×${o.ref.hull.ex.toFixed(1)} 第${o.ref.idx} ${o.ref.gone ? '离场' : ''}` : ''}}`).join(' '); }
    }
    for (const [k, e] of M.ev) if (!seen.has(k)) { M.done.push(e); M.ev.delete(k); }
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { launch } = await at('drive.mjs'), { play } = await at('bot-escape.mjs'), t0 = Date.now();
  const g = await launch({ params: 'debug&fresh&q=low&noloop&norender', w: 320, h: 200 }), games = [];
  try {
    await g.page.evaluate(install);
    for (const b of banks.split(',').map((x) => (/^\d$/.test(x) ? +x : ROADS.indexOf(x))).filter((x) => x >= 0)) for (const star of stars.split(',')) for (let s = 1; s <= +seeds; s++) {
      if (Date.now() - t0 > (+process.env.LIMIT || 56) * 1000) { games.push('超时，后面的没跑'); break; }
      await g.page.evaluate(([tag]) => { const M = __ov; for (const e of M.ev.values()) M.done.push(e); M.ev.clear(); M.tag = tag; }, [`${ROADS[b]} 种子${s} ${star}`]);
      const r = await g.page.evaluate(play, { bank: b, tier, star, skill, seed: s }); games.push(`${ROADS[b]}/${s}${r.ok ? '逃脱' : r.why}`);
    }
  } catch (e) { console.log('异常', e.message.slice(0, 900)); }
  const { L, T } = await g.page.evaluate(() => { const M = __ov; for (const e of M.ev.values()) M.done.push(e); return { L: M.done, T: M.t }; }), by = {};
  for (const e of L) { const q = (by[e.pair] ||= { n: 0, secs: 0, long: 0, max: 0, deep: 0 }); q.n++; q.secs += e.secs; if (e.secs > 0.15) q.long++; q.max = Math.max(q.max, e.secs); q.deep = Math.max(q.deep, e.deep); }
  console.log(`${root}\n${games.join(' ')}\n共 ${T.toFixed(0)} 秒；重叠合计 ${L.reduce((a, e) => a + e.secs, 0).toFixed(1)} 秒，${L.length} 次，其中超过 0.15 秒的 ${L.filter((e) => e.secs > 0.15).length} 次`);
  for (const [k, q] of Object.entries(by).sort((a, b) => b[1].secs - a[1].secs)) console.log(`  ${k}：${q.secs.toFixed(2)} 秒 / ${q.n} 次，赖着不走 ${q.long} 次，最久 ${q.max.toFixed(2)} 秒，最深 ${q.deep.toFixed(2)} 米`);
  const top = +(opt.top ?? 8); if (top) { console.log('最该看的：'); for (const e of L.sort((a, b) => b.secs * b.deep - a.secs * a.deep).slice(0, top)) console.log(`  ${e.tag} t=${e.t0}~${(e.t0 + e.secs).toFixed(2)} 最深@${e.t} ${e.pair} ${e.secs.toFixed(2)}秒 ${e.deep.toFixed(2)}米 车前${e.ds}米 ${e.over}${opt.why !== undefined ? '\n    ' + e.why : ''}`); }
  if (g.errors.length) console.log('报错', g.errors.slice(0, 4)); await g.close();
}
