/** 粒子图集：8×8 格，全部用 Canvas 绘制。灰度 0.5=着色色 1=纯白高光 0=压暗，alpha=形状。 */
import * as THREE from 'three';
export const S = {
  glow: 0, dot: 1, star4: 2, smoke: 3, flame: 4, streak: 5, leaf: 6, petal: 7, snow: 8, shard: 9, drop: 10, bubble: 11, bolt: 12, feather: 13, chip: 14, dust: 15,
  ring: 16, plus: 17, note: 18, coin: 19, gear: 20, heart: 21, skull: 22, wisp: 23, runeA: 24, runeB: 25, runeC: 26, star5: 27, moon: 28, web: 29, fly: 30, blot: 31,
  bang: 32, zzz: 33, dizzy: 34, clock: 35, charm: 36, eye: 37, shield: 38, seal: 39, foot: 40, crackle: 41, spore: 42, flower: 43, seed: 44, arrowUp: 45, bat: 46, cross: 47,
  elFire: 48, elWater: 49, elIce: 50, elThunder: 51, elWind: 52, elWood: 53, elRock: 54, elShadow: 55, elLight: 56, ask: 57, smile: 58, angry: 59, sad: 60, check: 61, chest: 62, wave: 63,
} as const;
export type Spr = (typeof S)[keyof typeof S];
export const GRID = 8;
type C2 = CanvasRenderingContext2D;
const g = (v: number, a = 1) => { const n = Math.round(v * 255); return `rgba(${n},${n},${n},${a})`; }, TAU = Math.PI * 2;
const poly = (c: C2, p: number[], close = true) => { c.beginPath(); for (let i = 0; i < p.length; i += 2) c[i ? 'lineTo' : 'moveTo'](p[i], p[i + 1]); if (close) c.closePath(); };
const circ = (c: C2, x: number, y: number, r: number) => { c.beginPath(); c.arc(x, y, r, 0, TAU); };
const radial = (c: C2, r: number, st: [number, number, number][], x = 0, y = 0) => { const q = c.createRadialGradient(x, y, 0, x, y, r); for (const [t, v, a] of st) q.addColorStop(t, g(v, a)); c.fillStyle = q; circ(c, x, y, r); c.fill(); };
const star = (c: C2, n: number, R: number, r: number, rot = -Math.PI / 2) => { const p: number[] = []; for (let i = 0; i < n * 2; i++) { const a = rot + i / (n * 2) * TAU, q = i % 2 ? r : R; p.push(Math.cos(a) * q, Math.sin(a) * q); } poly(c, p); };
const line = (c: C2, w: number, v = 1, a = 1) => { c.lineWidth = w; c.lineCap = c.lineJoin = 'round'; c.strokeStyle = g(v, a); c.stroke(); };
const fill = (c: C2, v: number, a = 1) => { c.fillStyle = g(v, a); c.fill(); };
/** 图标：暗描边 + 着色填充 + 高光 */
const icon = (c: C2, path: () => void, v = 0.62) => { path(); c.lineWidth = 0.2; c.lineJoin = 'round'; c.strokeStyle = g(0.08, 0.9); c.stroke(); path(); fill(c, v); };
let seed = 7; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** 坐标系 -1..1，y 向下 */
const DRAW: ((c: C2) => void)[] = [];
const D = (i: Spr, f: (c: C2) => void) => { DRAW[i] = f; };
D(S.glow, c => radial(c, 1, [[0, 1, 1], [0.12, 0.85, 0.75], [0.35, 0.55, 0.3], [0.65, 0.5, 0.08], [1, 0.5, 0]]));
D(S.dot, c => radial(c, 0.9, [[0, 1, 1], [0.45, 0.8, 1], [0.75, 0.5, 0.75], [1, 0.5, 0]]));
D(S.star4, c => { radial(c, 0.5, [[0, 1, 0.9], [1, 0.5, 0]]); star(c, 4, 0.96, 0.1); fill(c, 1); c.save(); c.rotate(Math.PI / 4); star(c, 4, 0.5, 0.08); fill(c, 0.8, 0.8); c.restore(); });
const puff = (c: C2, n: number, spread: number, rad: number, a: number, lo: number, hi: number) => { for (let i = 0; i < n; i++) { const t = R() * TAU, r = Math.sqrt(R()) * spread, x = Math.cos(t) * r, y = Math.sin(t) * r, q = rad * (0.6 + R() * 0.6), v = lo + (hi - lo) * (0.5 - y * 0.5 + R() * 0.2); radial(c, q, [[0, Math.min(1, v), a], [0.6, Math.min(1, v), a * 0.55], [1, v, 0]], x, y); } };
D(S.smoke, c => { seed = 21; puff(c, 26, 0.5, 0.42, 0.34, 0.3, 0.72); });
D(S.dust, c => { seed = 5; puff(c, 30, 0.6, 0.26, 0.3, 0.35, 0.65); });
D(S.flame, c => { // 三舌焰：外焰纯色、中焰提亮、焰心近白，尖端渐隐
  const tongue = (k: number, l: number, a: number, dx = 0) => { c.save(); c.translate(dx, 0.9 * (1 - k)); c.scale(k, k); c.beginPath(); c.moveTo(0, 0.9); c.bezierCurveTo(-0.52, 0.9, -0.68, 0.5, -0.56, 0.1); c.bezierCurveTo(-0.5, -0.12, -0.42, -0.2, -0.44, -0.5); c.bezierCurveTo(-0.24, -0.34, -0.2, -0.16, -0.17, -0.06); c.bezierCurveTo(-0.16, -0.42, -0.02, -0.66, 0.1, -0.96); c.bezierCurveTo(0.12, -0.6, 0.34, -0.42, 0.33, -0.1); c.bezierCurveTo(0.42, -0.18, 0.44, -0.3, 0.44, -0.4); c.bezierCurveTo(0.62, -0.1, 0.7, 0.2, 0.6, 0.48); c.bezierCurveTo(0.52, 0.76, 0.34, 0.9, 0, 0.9); c.closePath(); const q = c.createLinearGradient(0, -0.95, 0, 0.9); q.addColorStop(0, g(l * 0.9, a * 0.15)); q.addColorStop(0.4, g(l, a * 0.9)); q.addColorStop(1, g(l, a)); c.fillStyle = q; c.fill(); c.restore(); };
  tongue(1, 0.46, 0.96); tongue(0.72, 0.62, 1, 0.02); tongue(0.44, 0.9, 1, 0.01); });
D(S.streak, c => { c.save(); c.scale(0.16, 1); radial(c, 0.97, [[0, 1, 1], [0.4, 0.8, 0.8], [1, 0.5, 0]]); c.restore(); });
D(S.leaf, c => { c.beginPath(); c.moveTo(0, -0.92); c.bezierCurveTo(0.62, -0.5, 0.6, 0.35, 0, 0.8); c.bezierCurveTo(-0.6, 0.35, -0.62, -0.5, 0, -0.92); fill(c, 0.5); c.save(); c.clip(); c.fillStyle = g(0.72); c.fillRect(-1, -1, 1, 2); c.restore(); poly(c, [0, -0.8, 0, 0.95], false); line(c, 0.07, 0.25); for (let i = 0; i < 3; i++) { poly(c, [-0.32, -0.35 + i * 0.32, 0, -0.1 + i * 0.32, 0.32, -0.35 + i * 0.32], false); line(c, 0.04, 0.32); } });
D(S.petal, c => { c.beginPath(); c.moveTo(0, 0.88); c.bezierCurveTo(-0.85, 0.2, -0.62, -0.85, -0.1, -0.72); c.lineTo(0, -0.5); c.lineTo(0.1, -0.72); c.bezierCurveTo(0.62, -0.85, 0.85, 0.2, 0, 0.88); const q = c.createLinearGradient(0, 0.9, 0, -0.8); q.addColorStop(0, g(0.42)); q.addColorStop(1, g(0.86)); c.fillStyle = q; c.fill(); });
D(S.snow, c => { for (let i = 0; i < 6; i++) { c.save(); c.rotate(i * TAU / 6); poly(c, [0, 0, 0, -0.86], false); line(c, 0.1, 1); poly(c, [-0.22, -0.72, 0, -0.5, 0.22, -0.72], false); line(c, 0.08, 0.9); c.restore(); } radial(c, 0.3, [[0, 1, 1], [1, 1, 0]]); });
D(S.shard, c => { poly(c, [0, -0.95, 0.38, -0.1, 0.12, 0.92, -0.3, 0.2]); fill(c, 0.6, 0.95); poly(c, [0, -0.95, 0.06, 0.05, 0.12, 0.92, -0.3, 0.2]); fill(c, 0.95); poly(c, [0.38, -0.1, 0.06, 0.05, 0.12, 0.92]); fill(c, 0.42); });
D(S.drop, c => { c.beginPath(); c.moveTo(0, -0.9); c.bezierCurveTo(0.15, -0.35, 0.55, 0, 0.55, 0.38); c.arc(0, 0.38, 0.55, 0, Math.PI); c.bezierCurveTo(-0.55, 0, -0.15, -0.35, 0, -0.9); fill(c, 0.55, 0.92); radial(c, 0.26, [[0, 1, 1], [1, 1, 0]], -0.18, 0.28); });
D(S.bubble, c => { radial(c, 0.9, [[0, 0.7, 0.04], [0.72, 0.7, 0.16], [0.9, 0.9, 0.8], [1, 0.6, 0]]); c.beginPath(); c.arc(-0.1, -0.1, 0.58, Math.PI, Math.PI * 1.5); line(c, 0.13, 1, 0.95); radial(c, 0.12, [[0, 1, 1], [1, 1, 0]], 0.38, 0.4); });
D(S.bolt, c => { const p = [0.12, -0.96, -0.36, 0.06, -0.02, 0.02, -0.22, 0.96, 0.42, -0.2, 0.06, -0.12, 0.36, -0.96]; poly(c, p); line(c, 0.2, 0.5, 0.5); poly(c, p); fill(c, 1); });
D(S.feather, c => { c.beginPath(); c.moveTo(0, -0.95); c.bezierCurveTo(0.42, -0.6, 0.4, 0.2, 0.06, 0.62); c.lineTo(-0.06, 0.62); c.bezierCurveTo(-0.4, 0.2, -0.42, -0.6, 0, -0.95); fill(c, 0.72); for (let i = 0; i < 6; i++) { poly(c, [0, -0.5 + i * 0.18, i % 2 ? 0.4 : -0.4, -0.72 + i * 0.18], false); line(c, 0.035, 0.38); } poly(c, [0, -0.85, 0, 0.95], false); line(c, 0.06, 1); });
D(S.chip, c => { poly(c, [-0.5, -0.5, 0.2, -0.75, 0.72, -0.1, 0.4, 0.62, -0.42, 0.56, -0.72, 0]); fill(c, 0.5); poly(c, [-0.5, -0.5, 0.2, -0.75, 0.1, -0.1, -0.72, 0]); fill(c, 0.8); poly(c, [0.1, -0.1, 0.72, -0.1, 0.4, 0.62]); fill(c, 0.32); });
D(S.ring, c => radial(c, 0.98, [[0, 0.5, 0], [0.74, 0.5, 0], [0.88, 1, 1], [1, 0.5, 0]]));
D(S.plus, c => { c.save(); poly(c, [0, -0.62, 0, 0.62], false); line(c, 0.5, 0.45, 0.55); poly(c, [-0.62, 0, 0.62, 0], false); line(c, 0.5, 0.45, 0.55); poly(c, [0, -0.6, 0, 0.6], false); line(c, 0.3, 1); poly(c, [-0.6, 0, 0.6, 0], false); line(c, 0.3, 1); c.restore(); });
D(S.note, c => { const p = () => { c.beginPath(); c.ellipse(-0.3, 0.55, 0.34, 0.25, -0.4, 0, TAU); }; p(); fill(c, 0.9); poly(c, [0, 0.5, 0, -0.8], false); line(c, 0.12, 0.9); c.beginPath(); c.moveTo(0, -0.8); c.bezierCurveTo(0.2, -0.4, 0.75, -0.45, 0.45, 0.15); c.bezierCurveTo(0.5, -0.2, 0.15, -0.25, 0, -0.35); fill(c, 0.75); });
D(S.coin, c => { circ(c, 0, 0, 0.86); fill(c, 0.42); circ(c, 0, 0, 0.74); fill(c, 0.7); circ(c, 0, 0, 0.58); line(c, 0.06, 0.4); c.fillStyle = g(0.12); c.fillRect(-0.2, -0.2, 0.4, 0.4); c.beginPath(); c.arc(0, 0, 0.72, Math.PI, Math.PI * 1.45); line(c, 0.1, 1); });
D(S.gear, c => { c.beginPath(); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, w = 0.16; for (const [q, r] of [[-w - 0.06, 0.66], [-w, 0.94], [w, 0.94], [w + 0.06, 0.66]]) c.lineTo(Math.cos(a + q) * r, Math.sin(a + q) * r); } c.closePath(); c.moveTo(0.28, 0); c.arc(0, 0, 0.28, 0, TAU, true); fill(c, 0.62); circ(c, 0, 0, 0.5); line(c, 0.08, 0.95); });
const heart = (c: C2, k = 1) => { c.beginPath(); c.moveTo(0, 0.78 * k); c.bezierCurveTo(-1.15 * k, 0, -0.72 * k, -0.95 * k, 0, -0.38 * k); c.bezierCurveTo(0.72 * k, -0.95 * k, 1.15 * k, 0, 0, 0.78 * k); };
D(S.heart, c => { heart(c, 0.98); fill(c, 0.55); radial(c, 0.28, [[0, 1, 0.9], [1, 1, 0]], -0.32, -0.28); });
D(S.skull, c => { c.beginPath(); c.arc(0, -0.15, 0.66, Math.PI * 0.86, Math.PI * 2.14); c.lineTo(0.38, 0.4); c.lineTo(0.34, 0.8); c.lineTo(-0.34, 0.8); c.lineTo(-0.38, 0.4); c.closePath(); fill(c, 0.85); for (const s of [-1, 1]) { c.beginPath(); c.ellipse(s * 0.27, -0.08, 0.19, 0.23, s * 0.25, 0, TAU); fill(c, 0.05); } poly(c, [0, 0.18, 0.1, 0.36, -0.1, 0.36]); fill(c, 0.05); for (let i = -1; i <= 1; i++) { poly(c, [i * 0.18, 0.56, i * 0.18, 0.8], false); line(c, 0.05, 0.05); } });
D(S.wisp, c => { const q = c.createLinearGradient(0, -1, 0, 0.8); q.addColorStop(0, g(0.5, 0)); q.addColorStop(0.55, g(0.6, 0.7)); q.addColorStop(1, g(0.9, 1)); c.fillStyle = q; c.beginPath(); c.moveTo(-0.2, -0.95); c.bezierCurveTo(0.4, -0.55, 0.62, 0, 0.5, 0.42); c.arc(0, 0.38, 0.5, 0, Math.PI); c.bezierCurveTo(-0.55, 0, 0.05, -0.35, -0.2, -0.95); c.fill(); for (const s of [-1, 1]) { c.beginPath(); c.ellipse(s * 0.18, 0.34, 0.08, 0.13, 0, 0, TAU); fill(c, 0.05, 0.9); } });
D(S.runeA, c => { poly(c, [0, -0.8, 0, 0.8, -0.5, 0.4, 0.5, 0.4], false); line(c, 0.13, 1); poly(c, [-0.5, -0.4, 0, -0.8, 0.5, -0.4], false); line(c, 0.13, 1); poly(c, [-0.4, 0, 0.4, 0], false); line(c, 0.13, 1); });
D(S.runeB, c => { for (const [y, w] of [[-0.62, 0], [-0.2, 1], [0.22, 0], [0.64, 1]] as [number, number][]) { if (w) { poly(c, [-0.6, y, -0.14, y], false); line(c, 0.15, 1); poly(c, [0.14, y, 0.6, y], false); line(c, 0.15, 1); } else { poly(c, [-0.6, y, 0.6, y], false); line(c, 0.15, 1); } } });
D(S.runeC, c => { poly(c, [-0.55, -0.7, 0.5, -0.7, -0.3, 0.05, 0.55, 0.05, -0.45, 0.8], false); line(c, 0.14, 1); circ(c, 0.45, 0.62, 0.1); fill(c, 1); });
D(S.star5, c => { star(c, 5, 0.94, 0.42); fill(c, 0.62); star(c, 5, 0.62, 0.28); fill(c, 1); });
D(S.moon, c => { c.beginPath(); c.arc(0, 0, 0.85, -Math.PI * 0.42, Math.PI * 0.92, false); c.arc(0.3 - 0.62, -0.32, 0.72, Math.PI * 0.72, -Math.PI * 0.26, true); c.closePath(); fill(c, 0.8); });
D(S.web, c => { for (let i = 0; i < 8; i++) { const a = i * TAU / 8; poly(c, [0, 0, Math.cos(a) * 0.92, Math.sin(a) * 0.92], false); line(c, 0.04, 1); } for (const r of [0.3, 0.58, 0.86]) { const p: number[] = []; for (let i = 0; i < 8; i++) p.push(Math.cos(i * TAU / 8) * r, Math.sin(i * TAU / 8) * r); poly(c, p); line(c, 0.04, 0.85); } });
D(S.fly, c => { for (const s of [-1, 1]) { c.save(); c.scale(s, 1); c.beginPath(); c.moveTo(0.04, 0); c.bezierCurveTo(0.3, -1, 1.05, -0.8, 0.82, -0.2); c.bezierCurveTo(0.7, 0.05, 0.3, 0.1, 0.04, 0.05); fill(c, 0.6); c.beginPath(); c.moveTo(0.04, 0.05); c.bezierCurveTo(0.75, 0.05, 0.7, 0.75, 0.38, 0.72); c.bezierCurveTo(0.2, 0.7, 0.08, 0.4, 0.04, 0.05); fill(c, 0.82); circ(c, 0.58, -0.4, 0.12); fill(c, 1); c.restore(); } poly(c, [0, -0.35, 0, 0.45], false); line(c, 0.1, 0.1); });
D(S.blot, c => { seed = 9; for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, r = 0.42 + R() * 0.22; circ(c, Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8, 0.12 + R() * 0.16); fill(c, 0.35, 0.95); } circ(c, 0, 0, 0.5); fill(c, 0.35, 0.95); radial(c, 0.2, [[0, 0.9, 0.7], [1, 0.9, 0]], -0.18, -0.2); });
D(S.bang, c => { icon(c, () => { poly(c, [-0.2, -0.86, 0.2, -0.86, 0.11, 0.26, -0.11, 0.26]); }, 0.75); icon(c, () => circ(c, 0, 0.62, 0.17), 0.75); });
D(S.zzz, c => { const z = (x: number, y: number, k: number) => { const p = [x - k, y - k, x + k, y - k, x - k, y + k, x + k, y + k]; poly(c, p, false); line(c, 0.26, 0.1, 0.8); poly(c, p, false); line(c, 0.14, 0.95); }; z(-0.1, 0.12, 0.44); });
D(S.dizzy, c => { c.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * TAU * 2.2, r = 0.08 + i / 40 * 0.78; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } line(c, 0.14, 1); });
D(S.clock, c => { circ(c, 0, 0, 0.84); line(c, 0.12, 0.9); for (let i = 0; i < 12; i++) { const a = i * TAU / 12, q = i % 3 ? 0.66 : 0.58; poly(c, [Math.cos(a) * q, Math.sin(a) * q, Math.cos(a) * 0.72, Math.sin(a) * 0.72], false); line(c, 0.07, 0.8); } poly(c, [0, 0, 0, -0.52], false); line(c, 0.1, 1); poly(c, [0, 0, 0.36, 0.18], false); line(c, 0.12, 1); });
D(S.charm, c => { c.fillStyle = g(0.85); c.fillRect(-0.42, -0.92, 0.84, 1.84); c.strokeStyle = g(0.45); c.lineWidth = 0.06; c.strokeRect(-0.34, -0.84, 0.68, 1.68); poly(c, [0, -0.7, 0, 0.7], false); line(c, 0.1, 0.15); poly(c, [-0.22, -0.45, 0.22, -0.45], false); line(c, 0.1, 0.15); circ(c, 0, 0, 0.2); line(c, 0.09, 0.15); poly(c, [-0.2, 0.42, 0.22, 0.62, -0.18, 0.72], false); line(c, 0.09, 0.15); });
D(S.eye, c => { const p = () => { c.beginPath(); c.moveTo(-0.92, 0); c.quadraticCurveTo(0, -0.95, 0.92, 0); c.quadraticCurveTo(0, 0.95, -0.92, 0); }; p(); line(c, 0.12, 1); p(); fill(c, 0.3, 0.5); circ(c, 0, 0, 0.36); fill(c, 0.75); circ(c, 0, 0, 0.15); fill(c, 0.05); circ(c, -0.12, -0.14, 0.09); fill(c, 1); });
D(S.shield, c => { icon(c, () => { c.beginPath(); c.moveTo(0, -0.82); c.quadraticCurveTo(0.35, -0.58, 0.68, -0.6); c.bezierCurveTo(0.72, 0.2, 0.4, 0.62, 0, 0.84); c.bezierCurveTo(-0.4, 0.62, -0.72, 0.2, -0.68, -0.6); c.quadraticCurveTo(-0.35, -0.58, 0, -0.82); }, 0.58); poly(c, [0, -0.5, 0, 0.5], false); line(c, 0.12, 1); poly(c, [-0.35, -0.08, 0.35, -0.08], false); line(c, 0.12, 1); });
D(S.seal, c => { circ(c, 0, 0, 0.78); line(c, 0.14, 0.9); poly(c, [-0.5, -0.5, 0.5, 0.5], false); line(c, 0.16, 0.9); circ(c, 0, 0, 0.36); line(c, 0.1, 0.7); });
D(S.foot, c => { for (const [x, y, r] of [[-0.3, 0.3, 0], [0.3, -0.3, 0]]) { c.save(); c.translate(x, y); c.rotate(r); c.beginPath(); c.ellipse(0, 0.12, 0.22, 0.34, 0, 0, TAU); fill(c, 0.7); for (let i = -1; i <= 1; i++) { circ(c, i * 0.17, -0.34, 0.09); fill(c, 0.7); } c.restore(); } });
D(S.crackle, c => { seed = 31; for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + R() * 0.6; let x = 0, y = 0; const p = [0, 0]; for (let j = 0; j < 4; j++) { const b = a + (R() - 0.5) * 1.7; x += Math.cos(b) * 0.24; y += Math.sin(b) * 0.24; p.push(x, y); } poly(c, p, false); line(c, 0.13, 0.5, 0.5); poly(c, p, false); line(c, 0.06, 1); } radial(c, 0.2, [[0, 1, 1], [1, 1, 0]]); });
D(S.spore, c => { radial(c, 0.95, [[0, 0.6, 0.3], [0.5, 0.5, 0.2], [1, 0.5, 0]]); circ(c, 0, 0, 0.34); fill(c, 0.8); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; poly(c, [Math.cos(a) * 0.34, Math.sin(a) * 0.34, Math.cos(a) * 0.62, Math.sin(a) * 0.62], false); line(c, 0.05, 0.9); } circ(c, -0.1, -0.1, 0.1); fill(c, 1); });
D(S.flower, c => { for (let i = 0; i < 5; i++) { c.save(); c.rotate(i * TAU / 5); c.beginPath(); c.ellipse(0, -0.5, 0.3, 0.42, 0, 0, TAU); const q = c.createLinearGradient(0, 0, 0, -0.9); q.addColorStop(0, g(0.45)); q.addColorStop(1, g(0.85)); c.fillStyle = q; c.fill(); c.restore(); } circ(c, 0, 0, 0.2); fill(c, 1); });
D(S.seed, c => { c.beginPath(); c.ellipse(0, 0.3, 0.26, 0.42, 0, 0, TAU); fill(c, 0.32); for (const s of [-1, 1]) { c.beginPath(); c.moveTo(0, -0.1); c.bezierCurveTo(s * 0.1, -0.7, s * 0.7, -0.9, s * 0.72, -0.55); c.bezierCurveTo(s * 0.6, -0.2, s * 0.2, -0.1, 0, -0.1); fill(c, 0.72); } });
D(S.arrowUp, c => { poly(c, [0, -0.85, 0.7, -0.05, 0.28, -0.05, 0.28, 0.85, -0.28, 0.85, -0.28, -0.05, -0.7, -0.05]); const q = c.createLinearGradient(0, -0.8, 0, 0.85); q.addColorStop(0, g(1)); q.addColorStop(1, g(0.5, 0)); c.fillStyle = q; c.fill(); });
D(S.bat, c => { for (const s of [-1, 1]) { poly(c, [0, -0.1, s * 0.35, -0.42, s * 0.95, -0.3, s * 0.78, 0.2, s * 0.5, 0, s * 0.32, 0.32, s * 0.12, 0.12, 0, 0.35]); fill(c, 0.35); poly(c, [s * 0.04, -0.1, s * 0.16, -0.42, s * 0.2, -0.1]); fill(c, 0.35); } circ(c, 0, 0, 0.17); fill(c, 0.35); for (const s of [-1, 1]) { circ(c, s * 0.07, -0.04, 0.045); fill(c, 1); } });
D(S.cross, c => { circ(c, 0, 0, 0.6); line(c, 0.1, 1); for (let i = 0; i < 4; i++) { c.save(); c.rotate(i * Math.PI / 2); poly(c, [0, -0.95, 0, -0.38], false); line(c, 0.11, 1); c.restore(); } circ(c, 0, 0, 0.1); fill(c, 1); });
// 元素小图标：暗底圆章 + 图形
const med = (i: Spr, f: (c: C2) => void) => D(i, c => { circ(c, 0, 0, 0.94); fill(c, 0.06, 0.82); circ(c, 0, 0, 0.84); line(c, 0.1, 0.55); c.save(); c.scale(0.62, 0.62); f(c); c.restore(); });
med(S.elFire, c => DRAW[S.flame](c)); med(S.elWater, c => DRAW[S.drop](c)); med(S.elIce, c => DRAW[S.snow](c)); med(S.elThunder, c => DRAW[S.bolt](c));
med(S.elWind, c => { c.beginPath(); c.moveTo(-0.9, -0.2); c.lineTo(0.3, -0.2); c.arc(0.3, -0.5, 0.3, Math.PI / 2, -Math.PI * 0.9, true); line(c, 0.2, 0.9); c.beginPath(); c.moveTo(-0.7, 0.2); c.lineTo(0.5, 0.2); c.arc(0.5, 0.52, 0.32, -Math.PI / 2, Math.PI * 0.8); line(c, 0.2, 0.9); });
med(S.elWood, c => DRAW[S.leaf](c)); med(S.elRock, c => { poly(c, [0, -0.85, 0.85, 0.7, -0.85, 0.7]); fill(c, 0.55); poly(c, [0, -0.85, 0.15, 0.1, -0.85, 0.7]); fill(c, 0.95); });
med(S.elShadow, c => { DRAW[S.moon](c); }); med(S.elLight, c => { circ(c, 0, 0, 0.42); fill(c, 1); for (let i = 0; i < 8; i++) { c.save(); c.rotate(i * TAU / 8); poly(c, [0, -0.62, 0, -0.95], false); line(c, 0.17, 0.85); c.restore(); } });
// 表情：圆脸
const face = (i: Spr, f: (c: C2) => void) => D(i, c => { circ(c, 0, 0, 0.88); fill(c, 0.08, 0.9); circ(c, 0, 0, 0.78); fill(c, 0.62); radial(c, 0.5, [[0, 1, 0.5], [1, 1, 0]], -0.25, -0.35); f(c); });
const eyes = (c: C2, y = -0.12) => { for (const s of [-1, 1]) { c.beginPath(); c.ellipse(s * 0.28, y, 0.09, 0.14, 0, 0, TAU); fill(c, 0.05); } };
D(S.ask, c => { c.beginPath(); c.arc(0, -0.42, 0.36, Math.PI, Math.PI * 2.35); c.quadraticCurveTo(0.02, 0.02, 0, 0.32); line(c, 0.36, 0.08, 0.9); line(c, 0.2, 0.9); icon(c, () => circ(c, 0, 0.72, 0.13), 0.9); });
face(S.smile, c => { eyes(c); c.beginPath(); c.arc(0, 0.08, 0.38, 0.15 * Math.PI, 0.85 * Math.PI); c.closePath(); fill(c, 0.05); });
face(S.angry, c => { eyes(c, 0); for (const s of [-1, 1]) { poly(c, [s * 0.5, -0.38, s * 0.14, -0.18], false); line(c, 0.1, 0.05); } c.beginPath(); c.arc(0, 0.56, 0.26, Math.PI * 1.15, Math.PI * 1.85); line(c, 0.1, 0.05); });
face(S.sad, c => { eyes(c); c.beginPath(); c.arc(0, 0.62, 0.28, Math.PI * 1.15, Math.PI * 1.85); line(c, 0.1, 0.05); c.beginPath(); c.ellipse(0.32, 0.22, 0.09, 0.16, 0, 0, TAU); fill(c, 1); });
D(S.check, c => { const p = [-0.6, 0.05, -0.15, 0.52, 0.68, -0.52]; poly(c, p, false); line(c, 0.46, 0.08, 0.9); poly(c, p, false); line(c, 0.27, 0.8); });
D(S.chest, c => { icon(c, () => { c.beginPath(); c.moveTo(-0.72, 0.62); c.lineTo(-0.72, -0.2); c.quadraticCurveTo(-0.72, -0.62, -0.3, -0.62); c.lineTo(0.3, -0.62); c.quadraticCurveTo(0.72, -0.62, 0.72, -0.2); c.lineTo(0.72, 0.62); c.closePath(); }, 0.55); poly(c, [-0.72, -0.1, 0.72, -0.1], false); line(c, 0.1, 0.15); c.fillStyle = g(1); c.fillRect(-0.14, -0.22, 0.28, 0.34); });
D(S.wave, c => { // 挥手
  icon(c, () => { c.beginPath(); c.moveTo(-0.34, 0.75); c.lineTo(0.3, 0.75); c.bezierCurveTo(0.6, 0.4, 0.62, 0.1, 0.62, -0.3); c.lineTo(0.42, -0.34); c.lineTo(0.36, 0); c.lineTo(0.32, -0.7); c.lineTo(0.1, -0.7); c.lineTo(0.06, -0.08); c.lineTo(-0.02, -0.82); c.lineTo(-0.24, -0.8); c.lineTo(-0.22, -0.04); c.lineTo(-0.36, -0.58); c.lineTo(-0.56, -0.5); c.lineTo(-0.42, 0.3); c.lineTo(-0.72, 0.08); c.lineTo(-0.84, 0.26); c.closePath(); }, 0.8); });

export function drawSprite(c: C2, i: number, x: number, y: number, size: number) { c.save(); c.translate(x + size / 2, y + size / 2); c.scale(size * 0.45, size * 0.45); c.beginPath(); DRAW[i]?.(c); c.restore(); }
export function atlasTex(cell = 128): THREE.CanvasTexture {
  const cv = document.createElement('canvas'); cv.width = cv.height = cell * GRID; const c = cv.getContext('2d')!; for (let i = 0; i < GRID * GRID; i++) drawSprite(c, i, (i % GRID) * cell, Math.floor(i / GRID) * cell, cell);
  const t = new THREE.CanvasTexture(cv); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 2; return t;
}
let trim: THREE.DataTexture | null = null;
/** 每格图案的外接八边形(8 个顶点 × 64 格，单位=格宽，原点在格心，y 向上)：公告板按它裁边，透明的四周不再参与填充。几乎看不见的外晕(alpha<0.03)也裁掉 */
export function trimTex(): THREE.DataTexture {
  if (trim) return trim; const P = 32, n = P * GRID, cv = document.createElement('canvas'); cv.width = cv.height = n; const c = cv.getContext('2d', { willReadFrequently: true })!; for (let i = 0; i < GRID * GRID; i++) drawSprite(c, i, (i % GRID) * P, Math.floor(i / GRID) * P, P);
  const px = c.getImageData(0, 0, n, n).data, out = new Float32Array(8 * GRID * GRID * 4);
  for (let k = 0; k < GRID * GRID; k++) out.set(hull8((x, y) => px[((Math.floor(k / GRID) * P + y) * n + (k % GRID) * P + x) * 4 + 3] > 7, P), k * 32);
  trim = new THREE.DataTexture(out, 8, GRID * GRID, THREE.RGBAFormat, THREE.FloatType); trim.minFilter = trim.magFilter = THREE.NearestFilter; trim.needsUpdate = true; return trim;
}
/** P×P 点阵中亮点的外接八边形：八个方向各取最远，相邻两条边求交。返回 8 个 (x, y, 0, 0) */
export function hull8(on: (x: number, y: number) => boolean, P: number): Float32Array {
  const o = new Float32Array(32), s = new Float32Array(8).fill(-1), D = [0, 1, 2, 3, 4, 5, 6, 7].map(i => [Math.cos(i * TAU / 8), Math.sin(i * TAU / 8)]); let any = false;
  for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) if (on(x, y)) { any = true; for (let i = 0; i < 8; i++) { const d = D[i][0] * ((x + 0.5) / P - 0.5) + D[i][1] * (0.5 - (y + 0.5) / P) + (Math.abs(D[i][0]) + Math.abs(D[i][1])) / P; if (d > s[i]) s[i] = d; } }
  if (!any) return o; for (let i = 0; i < 8; i++) { const a = D[i], j = (i + 1) % 8, b = D[j], w = a[0] * b[1] - a[1] * b[0]; o[i * 4] = Math.max(-0.5, Math.min(0.5, (s[i] * b[1] - s[j] * a[1]) / w)); o[i * 4 + 1] = Math.max(-0.5, Math.min(0.5, (a[0] * s[j] - b[0] * s[i]) / w)); } return o;
}
