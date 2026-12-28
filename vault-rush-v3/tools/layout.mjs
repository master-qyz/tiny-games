// 地图体检：不开浏览器，几百毫秒查完六家银行。用法：node tools/layout.mjs [关卡,…] [--json=文件]
// 碰撞盒与摆放直接用 src/heist/plan.js（和游戏里同一段代码），所以这里走得通，玩家就走得通。有问题时退出码 1。
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** furn.js 会带进建模代码，模块加载时要摸一下 document：给个什么都接得住的假货 */
function stubDom() {
  const P = () => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : k === 'data' ? new Uint8ClampedArray(4) : typeof k === 'string' && /width|height|length|size/i.test(k) ? 1 : P()), set: () => true, apply: () => P(), construct: () => P() });
  globalThis.location ||= { search: '', hash: '', href: 'http://localhost/' }; // i18n.js 要看网址里的 ?lang=
  for (const k of ['document', 'window', 'navigator', 'localStorage', 'matchMedia', 'Image', 'FontFace']) if (!(k in globalThis)) Object.defineProperty(globalThis, k, { value: P(), configurable: true, writable: true });
}
const D2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** 点到盒子的距离，在盒内为负 */
const boxDist = (s, x, z) => { const dx = Math.max(s.x0 - x, x - s.x1), dz = Math.max(s.z0 - z, z - s.z1); return dx > 0 && dz > 0 ? Math.hypot(dx, dz) : Math.max(dx, dz); };
/** 从哪几面拿得到 */
const sides = (l) => [[Math.sin(l.yaw), Math.cos(l.yaw)], ...(['case', 'cart', 'trophy', 'tower', 'till', 'coins', 'sack', 'pallet', 'statue'].includes(l.kind) ? [[0, 1], [0, -1], [1, 0], [-1, 0]] : [])];
const name = { cash: '钞票架', gold: '金条架', till: '钱箱', cart: '运钞车', box: '保管箱', safe: '保险柜', case: '珠宝柜', art: '名画', coins: '钱袋堆', sack: '钱袋', pallet: '钞票垛', statue: '巨像', trophy: '镇馆之宝', tower: '金条塔' };

export async function audit(only) {
  stubDom();
  const [{ MAPS }, { Grid, STEP }, { planLevel, stockOf }, { FURN }, { LOOT, BOX_DROPS, BANKS }] = await Promise.all(['heist/maps.js', 'heist/grid.js', 'heist/plan.js', 'heist/furn.js', 'data/config.js'].map((f) => import(new URL('../src/' + f, import.meta.url))));
  const wsum = BOX_DROPS.reduce((a, d) => a + d[1], 0), BOX = BOX_DROPS.reduce((a, [t, w]) => a + LOOT[t].value * w, 0) / wsum, out = [];
  for (let b = 0; b < MAPS.length; b++) {
    if (only && !only.includes(b)) continue;
    const map = MAPS[b], G = new Grid(map), plan = planLevel(G, FURN), bad = [], note = [], F = map.claims || {}, van = { x: G.van.x, z: G.van.rear + 1.4 }, dock = (x, z) => x > G.front.x0 && x < G.front.x1 && z < G.front.z + 2.5; // 正门口 2.5m 要留给破门和装车
    for (const l of plan.loot) if (l.kind === 'pallet' || l.kind === 'statue') G.circles.push({ x: l.x, z: l.z, r: l.kind === 'pallet' ? 0.82 : 0.78, h: 2, on: true, tag: l.kind, it: l });
    const value = (l) => ({ cash: l.n * LOOT.cash.value, till: l.n * LOOT.cash.value, cart: l.n * LOOT.cash.value, gold: l.n * LOOT.gold.value, tower: 10 * LOOT.gold.value, coins: l.n * LOOT.coin.value, sack: LOOT.coin.value, box: 6 * BOX, safe: 3588, case: LOOT.jewel.value, art: LOOT.painting.value, pallet: LOOT.pallet.value, statue: LOOT.statue.value, trophy: LOOT.trophy.value * (map.trophyMul || 1) })[l.kind];
    const at = (l) => `${name[l.kind]}(${((l.x - G.ox) / 2 - 0.5).toFixed(1)},${((l.z - G.oz) / 2 - 0.5).toFixed(1)})`, cell = (x, z) => `(${((x - G.ox) / 2 - 0.5).toFixed(1)},${((z - G.oz) / 2 - 0.5).toFixed(1)})`;
    // —— 摆放：互相重叠、压进墙里、堵门、堵装卸区
    const S = G.solids.filter((s) => s.tag !== 'door' && s.tag !== 'van');
    for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) { const p = S[i], q = S[j]; if (p.tag === 'wall' && q.tag === 'wall') continue; const ox = Math.min(p.x1, q.x1) - Math.max(p.x0, q.x0), oz = Math.min(p.z1, q.z1) - Math.max(p.z0, q.z0); if (ox > 0.06 && oz > 0.06 && !(p.id === 'counter' && q.id === 'counter') && !(p.id === q.id && ox < 0.75 && oz < 0.75)) bad.push(`重叠 ${p.id || p.tag} ${cell((p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2)} × ${q.id || q.tag} ${cell((q.x0 + q.x1) / 2, (q.z0 + q.z1) / 2)} ${ox.toFixed(2)}×${oz.toFixed(2)}`); }
    for (const c of G.circles) for (const s of S) if (boxDist(s, c.x, c.z) < c.r - 0.02) bad.push(`${at(c.it)} 压着 ${s.id || s.tag}`);
    for (const s of S) if (s.tag === 'prop') { if (s.x1 > G.van.x - 2 && s.x0 < G.van.x + 2 && s.z0 < G.van.rear + 3.1) bad.push(`装卸区里有 ${s.id}`); if (s.x1 > G.front.x0 && s.x0 < G.front.x1 && Math.abs((s.z0 + s.z1) / 2 - G.front.z) < 1.5) bad.push(`正门口有 ${s.id}`); }
    // —— 可达：人 0.42，抱画 0.6，推垛 0.82，拖像 0.78（一路到车尾）；别的垛没搬走时也算障碍
    const reach = (l, r) => { const f = G.distField(van.x, van.z, r),  dep = l.kind === 'till' || l.kind === 'box' || l.kind === 'cash' ? 0.8 : 1.05; let d = Infinity; for (const [a, c] of sides(l)) { const x = l.x + a * dep, z = l.z + c * dep, n = G.node(f.nav, x, z); if (n < 0 || f[n] >= 1e9 || Math.hypot(G.nodeX(f.nav, n) - x, G.nodeZ(f.nav, n) - z) > 0.75) continue; d = Math.min(d, f[n] / 10); } return d; };
    const spots = plan.loot.map((l) => ({ l, v: value(l), d: Infinity }));
    for (const s of spots) {
      const { l } = s; if (l.kind === 'pallet' || l.kind === 'statue') continue; const r = l.kind === 'art' ? 0.6 : 0.42; s.d = reach(l, r); if (!isFinite(s.d)) bad.push(`${at(l)} 够不着（半径 ${r}）`);
    }
    for (const kind of ['pallet', 'statue']) { // 逐个往外搬：每一轮至少要有一件出得来
      const R = kind === 'pallet' ? 0.82 : 0.78; let left = G.circles.filter((c) => c.tag === kind);
      for (const g of G.solids) if (g.tag === 'gate') g.on = false;
      while (left.length) {
        const ok = left.filter((c) => { c.moving = true; G.invalidate(); const f = G.distField(van.x, van.z, R), n = G.node(f.nav, c.x, c.z), d = n < 0 || f[n] >= 1e9 || Math.hypot(G.nodeX(f.nav, n) - c.x, G.nodeZ(f.nav, n) - c.z) > 0.8 ? Infinity : f[n] / 10; c.moving = false; G.invalidate(); if (isFinite(d)) spots.find((s) => s.l === c.it).d = d; return isFinite(d); });
        if (!ok.length) { bad.push(...left.map((c) => `${at(c.it)} 搬不出去（半径 ${R}）`)); break; } for (const c of ok) c.on = false; left = left.filter((c) => !ok.includes(c));
      }
    }
    for (const c of G.circles) c.on = true; G.invalidate();
    // —— 空旷度：室内任意一点到最近的墙 / 家具 / 货物的距离，取最大
    const solids = G.solids.concat(plan.loot.filter((l) => l.kind === 'coins').map((l) => ({ x0: l.x - 0.7, x1: l.x + 0.7, z0: l.z - 0.7, z1: l.z + 0.7, h: 0.5, on: true, tag: 'prop' }))), clear = (x, z) => { let d = 9; for (const s of solids) d = Math.min(d, boxDist(s, x, z)); for (const c of G.circles) d = Math.min(d, Math.hypot(c.x - x, c.z - z) - c.r); return d; };
    let empty = { r: 0 }; const inside = (x, z) => '.:;'.includes(G.floorAt(x, z));
    for (let x = G.ox + 0.25; x < -G.ox; x += 0.25) for (let z = G.oz + 0.25; z < -G.oz; z += 0.25) { if (!inside(x, z) || dock(x, z)) continue; const d = clear(x, z); if (d > empty.r) empty = { r: d, x, z }; }
    if (empty.r > (F.empty || 2.8)) bad.push(`太空：${cell(empty.x, empty.z)} 周围 ${empty.r.toFixed(1)}m 什么都没有`);
    // —— 最窄处：到每个货点走"最宽的那条路"，路上最窄有多宽
    const n0 = G.nav(0.3), N = n0.NW * n0.NH, cl = new Float32Array(N), wide = new Float32Array(N).fill(0); for (let k = 0; k < N; k++) if (n0.free[k]) { let d = 9; const x = G.nodeX(n0, k), z = G.nodeZ(n0, k); for (const s of G.solids) if (s.on && s.tag !== 'gate') d = Math.min(d, boxDist(s, x, z)); cl[k] = d; }
    { const s = G.node(n0, van.x, van.z); wide[s] = 9; const q = [s]; for (const c of q) for (const m of [c - 1, c + 1, c - n0.NW, c + n0.NW]) { if (m < 0 || m >= N) continue; const w = Math.min(wide[c], cl[m]); if (w > wide[m] + 1e-3) { wide[m] = w; q.push(m); } } }
    let lane = { w: 9 }; for (const s of spots) { const l = s.l; let w = 0; for (let k = 0; k < N; k++) if (wide[k] * 2 > w && Math.hypot(G.nodeX(n0, k) - l.x, G.nodeZ(n0, k) - l.z) < 2.1 && sides(l).some(([a, c]) => G.los(G.nodeX(n0, k), G.nodeZ(n0, k), l.x + a * 1.05, l.z + c * 1.05, 0.1))) w = wide[k] * 2; s.w = w; if (w < lane.w) lane = { w, l }; } if (lane.w < 1.45) bad.push(`通道太窄：去 ${at(lane.l)} 最宽的路也只有 ${lane.w.toFixed(1)}m`);
    // —— 分散度：离得不到 3.5m 的货算一处
    const total = spots.reduce((a, s) => a + s.v, 0), rest = spots.slice().sort((p, q) => q.v - p.v), groups = []; while (rest.length) { const s = rest.shift(), g = [s]; for (let i = rest.length - 1; i >= 0; i--) if (D2(rest[i].l, s.l) < 3.5) g.push(rest.splice(i, 1)[0]); groups.push({ g, v: g.reduce((a, q) => a + q.v, 0) }); }
    groups.sort((p, q) => q.v - p.v); const jack = F.jackpot || 0.3; if (groups.length < 6) bad.push(`只有 ${groups.length} 处货`); if (groups[0].v / total > jack + 0.005) bad.push(`${at(groups[0].g[0].l)} 一带占了全场 ${(groups[0].v / total * 100).toFixed(0)}%`);
    // 同类柜子不肩并肩
    for (const k of ['cash', 'box', 'gold']) { const L = plan.loot.filter((l) => l.kind === k); for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) if (D2(L[i], L[j]) < 2.3 && !(F.pairs || []).includes(k)) bad.push(`${at(L[i])} 和 ${at(L[j])} 挨在一起`); }
    // —— 路线数：从正门到各间金库，中间隔着东西的不同走法
    const routes = {}; for (const [k, [cx, cz, want, r = 0.42]] of Object.entries(F.routes || {})) { const g = countRoutes(G, { x: G.front.x, z: G.front.z + 0.5 }, { x: G.X(cx), z: G.Z(cz) }, r); routes[k] = g; if (g.length < want) bad.push(`去${k}只有 ${g.length} 条路，想要 ${want} 条`); }
    // —— 机关与人物都在空地上
    const free = (x, z, r) => inside(x, z) && G.solids.every((s) => !s.on || s.tag === 'gate' || boxDist(s, x, z) >= r) && G.circles.every((c) => Math.hypot(c.x - x, c.z - z) >= c.r + r - 0.1), P = ([cx, cz]) => [G.X(cx), G.Z(cz)];
    map.patrol.forEach((w, i) => w.forEach((p) => { if (!free(...P(p), 0.42)) bad.push(`巡逻 ${i} 的路点 ${p} 不在空地上`); })); map.lasers.forEach((l, i) => { for (const [p, q] of [[l.a, l.b], [l.b, l.a]]) { const [x, z] = P(p), [u, v] = P(q), t = 0.9 / Math.hypot(u - x, v - z); if (!inside(x + (u - x) * t, z + (v - z) * t)) bad.push(`激光 ${i} 的端点 ${p} 不在室内`); } });
    map.cams.forEach((c, i) => { if (!inside(...P(c)) || !G.wallNear(Math.round(c[0]), Math.round(c[1]))) bad.push(`摄像头 ${i} 背后没有墙`); });
    for (const p of map.people || []) { if (!free(...P(p.at), 0.3)) bad.push(`${p.role} 站的位置 ${p.at} 被占`); if (!free(...P(p.hide), 0.3)) bad.push(`${p.role} 躲的位置 ${p.hide} 被占`); } const al = map.alarm; if (!al || !inside(...P(al))) bad.push('没有报警钮');
    // —— 镜头从南边斜看：高东西北面的货会被挡住
    for (const s of spots) { const l = s.l; if (l.kind === 'pallet' || l.kind === 'statue') continue; const y = { till: 1.1, cash: 0.8, box: 1, gold: 0.5, trophy: 1, case: 1 }[l.kind] || 0.4, px = l.x + Math.sin(l.yaw) * 0.3, pz = l.z + Math.cos(l.yaw) * 0.3; if (Math.cos(l.yaw) < -0.5 && ['cash', 'box', 'gold', 'art', 'safe'].includes(l.kind)) bad.push(`${at(l)} 背对镜头`); for (const q of G.solids) if (q.h < 9 && q.tag !== 'gate' && px > q.x0 - 0.1 && px < q.x1 + 0.1 && q.z0 > pz + 0.1 && (q.h - y) * 0.78 > q.z1 - pz) bad.push(`${at(l)} 被南边的 ${q.id || q.tag} 挡住`); }
    // —— 站在任何空地上，寻路都不会把人认到隔断另一头
    { const f = G.distField(van.x, van.z), tmp = { x: 0, z: 0 }; let worst = 0, wp = null, isle = 0, ip = ''; for (let x = G.ox + 0.3; x < -G.ox; x += 0.3) for (let z = G.oz + 0.3; z < -G.oz; z += 0.3) { if (!'.:;,'.includes(G.floorAt(x, z)) || G.at(G.CX(x), G.CZ(z)) === 'E') continue; tmp.x = x; tmp.z = z; if (G.resolve(tmp, 0.4, { circles: false }) > 0) continue; const k = G.node(f.nav, x, z), d = Math.hypot(G.nodeX(f.nav, k) - x, G.nodeZ(f.nav, k) - z); if (d > 0.35 && !G.los(x, z, G.nodeX(f.nav, k), G.nodeZ(f.nav, k), 0.05)) { worst = Math.max(worst, d); wp = cell(x, z); } if (f[k] >= 1e9 && G.solids.every((s) => s.tag !== 'gate')) { isle++; ip = cell(x, z); } } if (wp) bad.push(`寻路会认错边：${wp} 偏 ${worst.toFixed(1)}m`); if (isle > 3) bad.push(`有 ${isle} 个站得住却走不出去的点，如 ${ip}`); }
    const st = stockOf(map), fr = spots.filter((s) => isFinite(s.d)).sort((p, q) => p.d - q.d);
    out.push({ b, sign: map.sign, size: `${G.W}×${G.H}`, total: total * BANKS[b].mult, stock: st, empty, lane, groups, routes, bad, note, spots, G, plan, at, cell, near: fr[0], far: fr[fr.length - 1], van });
  }
  return out;
}

/** 不同走法：先取最短的一条，再把它中段一带封住找下一条；两条路之间圈着实物才算两条 */
export function countRoutes(G, a, b, r = 0.42) {
  const found = [], add = [];
  for (let i = 0; i < 6; i++) {
    G.invalidate(); const p = G.path(a.x, a.z, b.x, b.z, r); if (!p) break; let len = 0; for (let k = 1; k < p.length; k++) len += D2(p[k], p[k - 1]);
    if (len > 75) break; const pts = []; for (let k = 1; k < p.length; k++) { const L = D2(p[k], p[k - 1]); for (let t = 0; t < L; t += 0.4) pts.push({ x: p[k - 1].x + ((p[k].x - p[k - 1].x) * t) / L, z: p[k - 1].z + ((p[k].z - p[k - 1].z) * t) / L }); }
    if (found.every((q) => encloses(G, q.pts, pts))) found.push({ len: +len.toFixed(0), pts });
    let n = 0; for (const q of pts) if (D2(q, a) > 3 && D2(q, b) > 3) { add.push(G.solidBox(q.x - 0.5, q.z - 0.5, q.x + 0.5, q.z + 0.5, { tag: 'tmp' })); n++; } if (!n) break;
  }
  G.solids = G.solids.filter((s) => s.tag !== 'tmp'); for (const B of G.buckets) for (let i = B.length - 1; i >= 0; i--) if (B[i].tag === 'tmp') B.splice(i, 1); G.invalidate(); void add; return found;
}
function encloses(G, p, q) {
  const poly = p.concat(q.slice().reverse()), inn = (x, z) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const A = poly[i], B = poly[j]; if (A.z > z !== B.z > z && x < ((B.x - A.x) * (z - A.z)) / (B.z - A.z) + A.x) c = !c; } return c; };
  let area = 0; for (const s of G.solids) { if (s.tag === 'tmp' || !s.on) continue; for (let x = s.x0 + 0.1; x < s.x1; x += 0.25) for (let z = s.z0 + 0.05; z < s.z1; z += 0.25) if (inn(x, z)) area += 0.0625; } return area > 0.5;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const arg = process.argv.slice(2), only = arg.find((a) => !a.startsWith('--'))?.split(',').map(Number), json = arg.find((a) => a.startsWith('--json='))?.slice(7), t0 = performance.now(), R = await audit(only); let fail = 0;
  for (const r of R) {
    const T = r.groups.reduce((a, g) => a + g.v, 0); fail += r.bad.length;
    console.log(`\n${r.b} ${r.sign}  ${r.size} 格  总值 ${r.total.toExponential(2)}  ${Object.entries(r.stock).filter((e) => e[1]).map(([k, n]) => k + ' ' + n).join('  ')}`);
    console.log(`  最空 ${r.empty.r.toFixed(1)}m @${r.cell(r.empty.x, r.empty.z)}  最窄 ${r.lane.w.toFixed(1)}m（${r.at(r.lane.l)}）  最近 ${r.at(r.near.l)} ${r.near.d.toFixed(0)}m  最远 ${r.at(r.far.l)} ${r.far.d.toFixed(0)}m`);
    console.log(`  货分 ${r.groups.length} 处：` + r.groups.map((g) => `${r.at(g.g[0].l)}${g.g.length > 1 ? '等' + g.g.length + '件' : ''} ${(g.v / T * 100).toFixed(0)}% ${isFinite(g.g[0].d) ? g.g[0].d.toFixed(0) + 'm' : '—'}`).join('，'));
    for (const k in r.routes) console.log(`  去${k}：${r.routes[k].length} 条路，${r.routes[k].map((g) => g.len + 'm').join(' / ')}`);
    for (const m of r.bad) console.log('  ✗ ' + m);
  }
  if (json) writeFileSync(json, JSON.stringify(R.map((r) => ({ b: r.b, W: r.G.W, H: r.G.H, ox: r.G.ox, oz: r.G.oz, rows: r.G.rows, solids: r.G.solids, circles: r.G.circles.map(({ x, z, r: q, tag }) => ({ x, z, r: q, tag })), loot: r.plan.loot, floor: r.G.floor, routes: r.routes, map: { cams: r.G.map.cams, lasers: r.G.map.lasers, patrol: r.G.map.patrol, people: r.G.map.people, alarm: r.G.map.alarm, emblem: r.G.map.emblem } }))));
  console.log(`\n${fail ? fail + ' 处问题' : '全部通过'}，用时 ${Math.round(performance.now() - t0)}ms`); process.exit(fail ? 1 : 0);
}
