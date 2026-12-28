// 地面上"讲清楚路"的那一层：柜台前的地毯与一米线、柜员脚下的胶垫、沙发底下的毯子、走廊的铜钉、金库里的黄漆货位与编号、安保门前的禁停区。
// 位置全部由摆放方案（plan.js）推出来：家具挪了地方，地面自己跟着变。都是贴地的薄片，并进 floor.js 的 inlay 网格；字单独一张小贴图。
import * as THREE from 'three';
import { extrude, rrect, ring } from '../art/kit.js';
import { FONT } from '../core/fonts.js';
import { tr } from '../i18n.js';
import { styleOf } from '../art/furnKit.js';
import { SPOT } from './plan.js';
import { CELL } from './grid.js';

const PI = Math.PI, YEL = '#ffbf2e', BR = '#d9a441', MATTE = [0.95, 0, 0], PAINT = [0.6, 0, 0], RUBBER = [0.85, 0, 0];
/** 各家的织物：[迎宾地毯, 地毯边, 休息区毯底, 毯边, 毯心菱形] */
const CLOTH = [
  ['#c9452c', '#ffe2ac', '#2a8078', '#f5e2b8', '#e8623f'], ['#176b72', '#f0b84a', '#e2ac50', '#fbf1d8', '#1f7f86'], ['#6a1a32', '#e6ae48', '#451526', '#e6ae48', '#a83a58'],
  ['#1f6f6b', '#f2b24a', '#c97a22', '#fff0d2', '#1f6f6b'], ['#8f2c20', '#e6b458', '#8a2c20', '#efc884', '#2c5a40'], ['#a8261a', '#ffc648', '#7c1a14', '#e8b04a', '#3a434c'],
];
const flat = (k, x0, z0, x1, z1, y, c, s) => { if (x1 - x0 < 0.01 || z1 - z0 < 0.01) return; const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); g.rotateX(-PI / 2); k.add(g, c, s, { x: (x0 + x1) / 2, y, z: (z0 + z1) / 2, ao: 0 }); };
/** 任意四边形，点按逆时针（从上往下看） */
const quadAt = (k, p, y, c, s) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p.flatMap(([x, z]) => [x, y, z]), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); k.add(g, c, s, { ao: 0 }); };
const diamond = (k, x, z, a, b, y, c, s) => quadAt(k, [[x - a, z], [x, z + b], [x + a, z], [x, z - b]], y, c, s);
const disc = (k, x, z, r, y, c, s, n = 40, sx = 1, sz = 1, ry = 0) => { const g = new THREE.CircleGeometry(r, n); g.rotateX(-PI / 2); k.add(g, c, s, { x, y, z, sx, sz, ry, ao: 0 }); };

/** 家具 / 货物自己的坐标（u 向右，v 向前）→ 世界矩形 */
const loc = (p, u0, u1, v0, v1) => { const c = Math.round(Math.cos(p.yaw)), s = Math.round(Math.sin(p.yaw)), a = [p.x + c * u0 + s * v0, p.z - s * u0 + c * v0], b = [p.x + c * u1 + s * v1, p.z - s * u1 + c * v1]; return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]; };
const hit = (a, x0, z0, x1, z1) => a.x0 < x1 && a.x1 > x0 && a.z0 < z1 && a.z1 > z0;
/** 毯子碰到墙就缩到墙根外 */
const clampWalls = (G, [x0, z0, x1, z1], m = 0.08) => { for (const w of G.walls) if (hit(w, x0, z0, x1, z1)) { const d = [w.x1 - x0, x1 - w.x0, w.z1 - z0, z1 - w.z0], i = d.indexOf(Math.min(...d)); if (i === 0) x0 = w.x1 + m; else if (i === 1) x1 = w.x0 - m; else if (i === 2) z0 = w.z1 + m; else z1 = w.z0 - m; } return [x0, z0, x1, z1]; };

/** 连成片的地毯：几块矩形叠四层，边线自然拼成一整圈，丁字、拐角都不露馅 */
function carpet(k, L, main, edge, surf = MATTE) { const lay = (d, y, c) => { for (const [x0, z0, x1, z1] of L) flat(k, x0 - d, z0 - d, x1 + d, z1 + d, y, c, surf); }; lay(0.05, 0.005, edge); lay(0, 0.007, main); lay(-0.13, 0.009, edge); lay(-0.17, 0.011, main); }
/** 单块花毯：圆角、双边线、菱形毯心、两头流苏 */
function rug(k, [x0, z0, x1, z1], [, , main, edge, dia], tier) {
  const w = x1 - x0, d = z1 - z0; if (w < 1 || d < 1) return; const x = (x0 + x1) / 2, z = (z0 + z1) / 2, X = w >= d, sl = (ww, dd, y, c) => k.add(extrude(rrect(ww, dd, 0.1, 2), 0.006, 0), c, MATTE, { x, y, z, rx: -PI / 2, ao: 0 }); sl(w, d, 0.006, main); sl(w - 0.2, d - 0.2, 0.0085, edge); sl(w - 0.28, d - 0.28, 0.011, main); if (tier > 0) { sl(w - 0.42, d - 0.42, 0.0125, edge); sl(w - 0.46, d - 0.46, 0.014, main); }
  const L = X ? w : d, n = Math.max(1, Math.round((L - 0.9) / 0.95)), a = Math.min(0.42, (X ? d : w) * 0.24); for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 0.95, dx = X ? o : 0, dz = X ? 0 : o; diamond(k, x + dx, z + dz, a, a, 0.019, edge, MATTE); diamond(k, x + dx, z + dz, a * 0.82, a * 0.82, 0.021, dia, MATTE); if (tier > 0) diamond(k, x + dx, z + dz, a * 0.36, a * 0.36, 0.023, edge, MATTE); }
  if (tier > 1) for (const s of [-1, 1]) for (let u = 0.08; u < (X ? d : w) - 0.06; u += 0.085) { if (X) flat(k, x + s * (w / 2 + 0.035) - 0.045, z0 + u - 0.02, x + s * (w / 2 + 0.035) + 0.045, z0 + u + 0.02, 0.004, edge, MATTE); else flat(k, x0 + u - 0.02, z + s * (d / 2 + 0.035) - 0.045, x0 + u + 0.02, z + s * (d / 2 + 0.035) + 0.045, 0.004, edge, MATTE); }
}
/** 一双鞋印，脚尖朝 yaw 的反方向（对着家具站） */
const feet = (k, p, u, v, y, c) => { const cs = Math.round(Math.cos(p.yaw)), sn = Math.round(Math.sin(p.yaw)); for (const s of [-1, 1]) for (const [dv, r, l] of [[-0.07, 0.066, 1.45], [0.115, 0.05, 1.1]]) { const uu = u + s * 0.12, vv = v + dv; disc(k, p.x + cs * uu + sn * vv, p.z - sn * uu + cs * vv, r, y, c, PAINT, 10, sn ? l : 1, sn ? 1 : l); } };

const SEG = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcfgd'];
/** 模板喷漆数字：七段，段与段之间留缝，像真的镂空板喷出来的 */
function digits(k, n, x, z, h, y, c) { const s = String(n), w = h * 0.52, t = h * 0.17, g = h * 0.035; [...s].forEach((ch, i) => { const X = x + (i - (s.length - 1) / 2) * (w + t * 0.9), a = X - w / 2, b = X + w / 2, z0 = z - h / 2, z1 = z + h / 2, one = ch === '1' ? -w / 2 + t / 2 : 0; const R = { a: [a + t + g, z0, b - t - g, z0 + t], d: [a + t + g, z1 - t, b - t - g, z1], g: [a + t + g, z - t / 2, b - t - g, z + t / 2], f: [a, z0, a + t, z - g], b: [b - t, z0, b, z - g], e: [a, z + g, a + t, z1], c: [b - t, z + g, b, z1] }; for (const q of SEG[+ch]) { const [p0, q0, p1, q1] = R[q]; flat(k, p0 + one, q0, p1 + one, q1, y, c, PAINT); } }); }

/**
 * 往 inlay 合并器 k 里铺标线。返回要写字的位置 [{ cell, x, z, w }]，交给 stencils()
 * plan 见 plan.js；tier 0 只留大块面
 */
export function layMarks(k, G, plan, id, tier) {
  const C = CLOTH[id], words = [], P = plan.props, floorAt = (x, z) => G.floorAt(x, z), of = (...n) => P.filter((p) => n.includes(p.id)), v = G.van;
  // ---- 柜台：同向首尾相接的归成一排，前面铺地毯、画一米线，后面垫胶垫
  const runs = []; for (const p of of('counter', 'glass')) { const c = Math.round(Math.cos(p.yaw)), s = Math.round(Math.sin(p.yaw)), u = p.x * c - p.z * s, q = p.x * s + p.z * c, r = runs.find((e) => e.c === c && e.s === s && Math.abs(e.q - q) < 0.1 && u - 1 < e.u1 + 0.3 && u + 1 > e.u0 - 0.3); if (r) { r.u0 = Math.min(r.u0, u - 1); r.u1 = Math.max(r.u1, u + 1); r.n++; } else runs.push({ c, s, q, u0: u - 1, u1: u + 1, n: 1, yaw: p.yaw }); }
  const red = [], mats = [], D = 1.15; for (const r of runs) {
    const mid = (r.u0 + r.u1) / 2, h = (r.u1 - r.u0) / 2, p = { yaw: r.yaw, x: mid * r.c + r.q * r.s, z: -mid * r.s + r.q * r.c }; Object.assign(r, p, { h });
    if (floorAt(...at(p, 0, 0.9)) === '.') red.push(clampWalls(G, loc(p, -h - 0.3, h + 0.3, 0.3, 0.35 + D), 0.5)); if (floorAt(...at(p, 0, -0.8)) === '.') mats.push(clampWalls(G, loc(p, -h + 0.12, h - 0.12, -1.18, -0.38), 0.1));
  }
  // ---- 正门到第一件家具：迎宾地毯，压在装车地贴下面
  const F = G.front, zs = Math.max(F.z + 0.45, v.rear + 2.62), hw = Math.min(F.w / 2 - 0.55, 1.35); let ze = zs + 16; for (const s of G.solids) if (s.x0 < F.x + hw && s.x1 > F.x - hw && s.z1 > zs) ze = Math.min(ze, s.z0 - (s.id === 'counter' || s.id === 'glass' ? 0 : 0.25)); for (let z = zs; z < ze; z += 0.5) if (floorAt(F.x, z) !== '.') { ze = z - 0.5; break; }
  if (ze - zs > 0.8) red.push([F.x - hw, zs, F.x + hw, ze]);
  carpet(k, red, C[0], C[1]); if (tier > 0) for (const [x0, z0, x1, z1] of red.slice(-1)) if (z1 - z0 > 4) for (let z = z0 + 0.7; z < z1 - 0.5; z += 1) diamond(k, F.x, z, 0.2, 0.3, 0.013, C[1], MATTE);
  for (const [x0, z0, x1, z1] of mats) { flat(k, x0 - 0.05, z0 - 0.05, x1 + 0.05, z1 + 0.05, 0.005, '#20282a', RUBBER); flat(k, x0, z0, x1, z1, 0.0075, '#3c4a4c', RUBBER); if (tier > 0) { const X = x1 - x0 > z1 - z0; for (let u = (X ? x0 : z0) + 0.12; u < (X ? x1 : z1) - 0.08; u += tier > 1 ? 0.16 : 0.32) X ? flat(k, u - 0.025, z0 + 0.07, u + 0.025, z1 - 0.07, 0.0095, '#526264', RUBBER) : flat(k, x0 + 0.07, u - 0.025, x1 - 0.07, u + 0.025, 0.0095, '#526264', RUBBER); } }
  for (const r of runs) { // 一米线与鞋印
    const vv = 0.35 + D + 0.17; if (r.n < 2 || floorAt(...at(r, 0, vv)) !== '.') continue; const E = G.map.emblem, clear = (u) => { const [x, z] = at(r, u, vv); return (!E || Math.hypot(x - G.X(E[0]), z - G.Z(E[1])) > E[2] + 0.75) && !G.solids.some((s) => hit(s, x - 0.6, z - 0.2, x + 0.6, z + 0.2)); };
    let uu = null; if (r.s === 0) for (let i = 0; i < r.h - 0.7 && uu === null; i += 0.25) for (const q of [-i, i]) if (uu === null && clear(q)) uu = q; const text = uu !== null, g = 0.62, m = text && at(r, uu, vv); for (const [a, b] of text ? [[-r.h, uu - g], [uu + g, r.h]] : [[-r.h, r.h]]) { const q = loc(r, a, b, vv - 0.05, vv + 0.05); if (!G.solids.some((s) => s.tag !== 'prop' && hit(s, ...q))) flat(k, ...q, 0.008, YEL, PAINT); }
    if (text) words.push({ cell: 0, x: m[0], z: m[1], w: 1.2 }); if (tier > 0) for (let i = 0; i < r.n; i++) feet(k, r, -r.h + 1 + i * 2, 0.82, 0.014, C[1]);
  }
  for (const p of of('atm', 'vending')) if (floorAt(...at(p, 0, 0.9)) === '.') feet(k, p, 0, p.d / 2 + 0.42, 0.008, YEL);
  // ---- 毯子：沙发一组、行长桌、会议桌；经理台是圆毯；办公桌后面一块椅垫
  const seat = of('sofa', 'armchair', 'tea'), used = new Set(); for (const a of seat) { if (used.has(a)) continue; const g = [a]; used.add(a); for (let i = 0; i < g.length; i++) for (const b of seat) if (!used.has(b) && Math.hypot(b.x - g[i].x, b.z - g[i].z) < 2.9) { used.add(b); g.push(b); } if (g.length < 2 && a.id !== 'sofa') continue; let R = [1e9, 1e9, -1e9, -1e9]; for (const p of g) { const q = loc(p, -p.w / 2 - 0.22, p.w / 2 + 0.22, -p.d / 2 + 0.25, p.d / 2 + (p.id === 'tea' ? 0.35 : g.length > 1 ? 0.6 : 0.95)); R = [Math.min(R[0], q[0]), Math.min(R[1], q[1]), Math.max(R[2], q[2]), Math.max(R[3], q[3])]; } rug(k, clampWalls(G, R, 0.5), C, tier); }
  for (const p of of('boss')) rug(k, clampWalls(G, loc(p, -1.55, 1.55, -1.35, 1.05), 0.5), C, tier); for (const p of of('meeting')) rug(k, clampWalls(G, loc(p, -1.75, 1.75, -1.15, 1.15), 0.5), C, tier);
  for (const p of of('kiosk')) if (floorAt(p.x, p.z) === '.') { disc(k, p.x, p.z, 1.62, 0.0125, C[1], MATTE); disc(k, p.x, p.z, 1.56, 0.0145, C[0], MATTE); disc(k, p.x, p.z, 1.42, 0.0165, C[1], MATTE); disc(k, p.x, p.z, 1.38, 0.0185, C[0], MATTE); }
  for (const p of of('workdesk')) if (floorAt(p.x, p.z) === '.') { const q = clampWalls(G, loc(p, -0.62, 0.62, -0.98, 0.1), 0.45); if (q[2] - q[0] > 0.5 && q[3] - q[1] > 0.5) k.add(extrude(rrect(q[2] - q[0], q[3] - q[1], 0.14, 3), 0.004, 0), '#8fa8a2', [0.3, 0, 0], { x: (q[0] + q[2]) / 2, y: 0.006, z: (q[1] + q[3]) / 2, rx: -PI / 2, ao: 0 }); }
  // ---- 展品外一圈"别靠太近"的细线
  for (const p of of('plinth', 'sculpture', 'armor')) { const a = p.w / 2 + 0.24, b = a + 0.045; if (floorAt(p.x, p.z) === ':') continue; for (const [x0, z0, x1, z1] of [[-b, -b, b, -a], [-b, a, b, b], [-b, -a, -a, a], [a, -a, b, a]]) if (!G.walls.some((w) => hit(w, p.x + x0, p.z + z0, p.x + x1, p.z + z1))) flat(k, p.x + x0, p.z + z0, p.x + x1, p.z + z1, 0.0065, '#fff0cf', PAINT); }
  corridors(k, G, C);
  vault(k, G, plan, words, tier);
  // ---- 安保门前的禁停区：保安从这里出来
  for (const m of G.marks.E || []) { const s = m.cx === 0 ? 1 : -1; words.push({ cell: 1, x: m.x + s * 1.72, z: m.z, w: 2, h: 1.72 }); }
  return words;
}
const at = (p, u, v) => { const c = Math.round(Math.cos(p.yaw)), s = Math.round(Math.sin(p.yaw)); return [p.x + c * u + s * v, p.z - s * u + c * v]; };

/** 走廊（一两格宽的大厅地面）中线上嵌一排铜边菱形，顺着走就到 */
function corridors(k, G, C) {
  const { W, H } = G, ok = (x, z) => x >= 0 && z >= 0 && x < W && z < H && G.floor[z * W + x] === '.', done = new Set(), len = (x, z, dx, dz) => { let n = 0; while (ok(x + dx * n, z + dz * n)) n++; return n; };
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) { if (!ok(x, z)) continue;
    for (const [dx, dz] of [[0, 1], [1, 0]]) { if (ok(x - dx, z - dz)) continue; const t = len(x, z, dx, dz); if (t > 2) continue; const ax = dz, az = dx, q = Math.floor((t - 1) / 2), L = len(x + dx * q, z + dz * q, ax, az) + len(x + dx * q, z + dz * q, -ax, -az) - 1; if (L < 6 || (ax ? x : z) % 1) continue; const px = G.X(x) + dx * (t - 1), pz = G.Z(z) + dz * (t - 1); if (done.has(px + ',' + pz) || G.solids.some((s) => hit(s, px - 0.3, pz - 0.3, px + 0.3, pz + 0.3))) continue; done.add(px + ',' + pz); diamond(k, px, pz, ax ? 0.3 : 0.17, ax ? 0.17 : 0.3, 0.0045, BR, 'gold'); diamond(k, px, pz, ax ? 0.23 : 0.125, ax ? 0.125 : 0.23, 0.0065, C[0], [0.25, 0, 0]); } }
}

const WALLED = new Set(['cash', 'gold', 'box', 'safe', 'generator', 'archive']), OPEN = new Set(['cart', 'coins', 'pallet', 'statue', 'trolley', 'crates', 'counting']);
/** 金库地面：每样东西一个黄漆货位，喷上编号；隔断脚下黄黑条；进门几道箭头；镇店货外面一圈金环 */
function vault(k, G, plan, words, tier) {
  const inV = (x, z) => G.floorAt(x, z) === ':', bar = (p, u0, u1, v0, v1, c = YEL) => { const q = loc(p, u0, u1, v0, v1), cx = (q[0] + q[2]) / 2, cz = (q[1] + q[3]) / 2; if (inV(cx, cz) && !G.walls.some((w) => hit(w, ...q))) flat(k, ...q, 0.005, c, PAINT); }; let no = 0;
  const items = [...plan.loot.map((l) => ({ ...l, id: l.kind, w: SPOT[l.kind]?.[0] ?? 1.6, d: SPOT[l.kind]?.[1] ?? 1.6 })), ...plan.props].filter((p) => inV(p.x, p.z)); items.sort((a, b) => Math.round(a.z / 3) - Math.round(b.z / 3) || a.x - b.x);
  for (const p of items) {
    const a = p.w / 2, b = p.d / 2, t = 0.07;
    if (WALLED.has(p.id)) { const f = b + 0.78; bar(p, -a - 0.1, a + 0.1, f - t, f); for (const s of [-1, 1]) bar(p, s * (a + 0.1) - t / 2, s * (a + 0.1) + t / 2, b - 0.1, f); const [x, z] = at(p, -a + 0.3, b + 0.42); if (tier > 0 && inV(x, z)) digits(k, ++no, x, z, 0.48, 0.006, YEL); }
    else if (OPEN.has(p.id)) { const A = a + 0.16, B = b + 0.16, l = 0.36; for (const s of [-1, 1]) for (const q of [-1, 1]) { bar(p, s > 0 ? A - l : -A, s > 0 ? A : -A + l, q * B - t / 2, q * B + t / 2); bar(p, s * A - t / 2, s * A + t / 2, q > 0 ? B - l : -B, q > 0 ? B : -B + l); } if (tier > 0 && (p.id === 'pallet' || p.id === 'statue')) { const x = p.x - A + 0.72, z = p.z + B; if (inV(x, z)) digits(k, ++no, x, z, 0.44, 0.006, YEL); } }
    else if (p.id === 'cage') { const n = tier ? 10 : 5, u = p.w / n, h = 0.17; flat(k, ...loc(p, -a, a, -h, h), 0.0045, '#2a2626', PAINT); for (let i = 0; i < n; i++) { const x = -a + i * u, q = [[x, h], [x + u * 0.5, h], [x + u, -h], [x + u * 0.5, -h]].map(([m, o]) => at(p, m, o)); quadAt(k, q, 0.0065, '#e8a824', PAINT); } }
    else if (p.id === 'trophy' || p.id === 'tower') { k.add(ring(1.3, 1.2, 0.006, 44, 0), '#f0b43c', 'gold', { x: p.x, y: 0.005, z: p.z, ao: 0 }); k.add(ring(1.12, 1.08, 0.006, 44, 0), '#f0b43c', 'gold', { x: p.x, y: 0.005, z: p.z, ao: 0 }); for (let i = 0; i < 4; i++) { const g = (i / 4) * PI * 2 + PI / 4, r0 = 1.4, r1 = 1.72, x = Math.sin(g), z = Math.cos(g); if (!inV(p.x + x * r1, p.z + z * r1)) continue; quadAt(k, [[p.x + x * r0, p.z + z * r0], [p.x + x * r1 + z * 0.2, p.z + z * r1 - x * 0.2], [p.x + x * (r1 - 0.09), p.z + z * (r1 - 0.09)], [p.x + x * r1 - z * 0.2, p.z + z * r1 + x * 0.2]], 0.0055, YEL, PAINT); } }
  }
  // 进门：'金库重地' + 两道箭头
  for (const c of ['O', 'X']) for (const m of G.marks[c] || []) { if (c === 'O' && G.at(m.cx - 1, m.cz) === 'O') continue; let e = m.cx; while (c === 'O' && G.at(e + 1, m.cz) === 'O') e++; const x = (m.x + G.X(e)) / 2, s = inV(m.x, m.z + CELL) ? 1 : -1, z = m.z + s * 1.35, free = (z0, z1, h) => !G.solids.some((q) => hit(q, x - h, Math.min(z0, z1), x + h, Math.max(z0, z1))) && inV(x, z1); if (c === 'O' && free(z - 0.3, z + 0.3, 1.1)) words.push({ cell: 2, x, z, w: 2.1 }); for (let i = 0; i < 2; i++) { const q = z + s * ((c === 'O' ? 0.62 : 0) + i * 0.42); if (!free(q - 0.2, q + 0.25, 0.6)) break; for (const d of [-1, 1]) { const A = [x, q + s * 0.2], B = [x, q + s * 0.05], D2 = [x + d * 0.5, q - s * 0.25], E = [x + d * 0.5, q - s * 0.1], L = [A, B, D2, E]; quadAt(k, d * s > 0 ? L : L.slice().reverse(), 0.006, YEL, PAINT); } } }
}

// ---------------------------------------------------------------- 字
/** 一米线、安保禁停、金库重地：一张 1024×512 的透明贴图，一次绘制 */
export function stencils(words, tier, an) {
  if (!words.length) return null; const N = tier > 1 ? 1024 : 512, S = N / 1024, cv = document.createElement('canvas'); cv.width = N; cv.height = N * 0.6; const g = cv.getContext('2d'); g.scale(S, S); g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#ffbf2e'; g.beginPath(); g.roundRect(24, 12, 352, 116, 30); g.fill(); g.fillStyle = '#3a2418'; g.font = `98px ${FONT.display}`; g.fillText(tr('一米线', 'WAIT HERE'), 200, 74, 320); g.fillStyle = '#ffbf2e'; g.font = `118px ${FONT.display}`; g.fillText(tr('金库重地', 'VAULT AREA'), 300, 220, 540);
  { const x = 620, w = 400, h = 344; g.save(); g.beginPath(); g.roundRect(x + 4, 4, w - 8, h - 8, 26); g.clip(); g.strokeStyle = 'rgba(226,58,32,.92)'; g.lineWidth = 17; for (let i = -h; i < w + h; i += 46) { g.beginPath(); g.moveTo(x + i, h); g.lineTo(x + i + h, 0); g.stroke(); } g.restore(); g.strokeStyle = '#e23a20'; g.lineWidth = 12; g.beginPath(); g.roundRect(x + 10, 10, w - 20, h - 20, 22); g.stroke(); g.fillStyle = '#e23a20'; g.beginPath(); g.roundRect(x + 52, 96, w - 104, 152, 20); g.fill(); g.fillStyle = '#fff3d6'; g.font = `74px ${FONT.display}`; g.fillText(tr('安保通道', 'GUARDS'), x + w / 2, 148, 270); g.font = `44px ${FONT.display}`; g.fillText(tr('闲人快闪', 'Move along'), x + w / 2, 212, 270); }
  const R = [[20, 8, 360, 124], [620, 0, 400, 344], [20, 146, 560, 148]], pos = [], uv = [], idx = [], H = 1024 * 0.6;
  for (const q of words) { const [a, b, w, h] = R[q.cell], hh = (q.h ?? (q.w * h) / w) / 2, ww = q.w / 2, n = pos.length / 3; pos.push(q.x - ww, 0, q.z - hh, q.x + ww, 0, q.z - hh, q.x - ww, 0, q.z + hh, q.x + ww, 0, q.z + hh); uv.push(a / 1024, 1 - b / H, (a + w) / 1024, 1 - b / H, a / 1024, 1 - (b + h) / H, (a + w) / 1024, 1 - (b + h) / H); idx.push(n, n + 2, n + 1, n + 2, n + 3, n + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); geo.setIndex(idx);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = an; const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: t, roughness: 0.62, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.position.y = 0.008; m.receiveShadow = true; m.name = 'stencil'; m.renderOrder = -1; return m;
}

/** 磨损：柜员来回走的地方、圆门口搬货拖出来的印子，画进痕迹贴图。X / Z：世界 → 像素 */
export function wear(g, ppm, G, plan, X, Z) {
  const spot = (x, z, rx, rz, c, a) => { g.save(); g.translate(X(x), Z(z)); g.scale(rx * ppm, rz * ppm); const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, `rgba(${c},${a})`); q.addColorStop(0.55, `rgba(${c},${a * 0.6})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.restore(); };
  for (const p of plan.props) if (p.id === 'counter' || p.id === 'glass') { const [x, z] = at(p, 0, -1.3), s = Math.abs(Math.sin(p.yaw)) > 0.5; spot(x, z, s ? 0.8 : 1.5, s ? 1.5 : 0.8, '96,58,40', 0.16); } else if (p.id === 'stand' || p.id === 'atm' || p.id === 'vending') { const [x, z] = at(p, 0, 0.8); spot(x, z, 0.9, 0.7, '96,58,40', 0.14); }
  g.save(); g.lineCap = 'round'; for (const m of G.marks.O || []) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { g.strokeStyle = `rgba(24,20,22,${0.1 + i * 0.03})`; g.lineWidth = 0.09 * ppm; g.beginPath(); g.moveTo(X(m.x + s * 0.4 + i * 0.13), Z(m.z - 2.2)); g.quadraticCurveTo(X(m.x + s * 0.35), Z(m.z + 1), X(m.x + s * (0.7 + i * 0.5)), Z(m.z + 3.4 + i * 0.4)); g.stroke(); } g.restore();
}
