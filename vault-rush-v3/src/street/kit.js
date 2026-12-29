// 老街的零件：窗、雨棚、卷帘门、盆栽、灯笼、桌凳、电线、脚手架……店和摆设都从这里拿，不许各写各的。c 是 chunk.js 的 Grp。
import * as THREE from 'three';
import { PROP_FIT } from '../data/tune/models.js';
import { CELL } from '../art/facade.js';
import { D as LY } from '../art/detail.js';
import { SURF, box, taper, soft, cyl, ring, sphere, lathe, extrude, rrect, starPts, tube, torus, capsule, deform, quad, hexa, arcPts } from '../art/kit.js';
import { makeRng } from '../core/util.js';
import { SHOP_AT, TORN } from '../data/town.js';
import { EN, L } from '../i18n.js';
import { text, vtext, lines } from './atlas.js';
import { geoOf, into } from '../art/gpt/index.js';
import { flipped } from '../art/kitGpt.js';
import { split } from '../art/soften.js';
import { without } from './bits.js';

export { THREE, CELL, LY, box, taper, soft, cyl, ring, sphere, lathe, extrude, rrect, starPts, tube, torus, capsule, deform, quad, hexa, arcPts, makeRng, text, vtext, lines, L, EN };
export const PI = Math.PI, H = PI / 2, INK = '#2f2430', CREAM = '#f8ead0', RED = '#df4628', GOLD = '#ffc23a', TEAL = '#1f7a74', STEEL = '#93a4a9', WOOD = '#8a5232', WOOD2 = '#b07a48', DWOOD = '#5a3222', LEAF = '#5f9a4c', LEAF2 = '#8fbf5a', STONE = '#cbbfa8', BAMBOO = '#d0a85a';
const NO = { cast: false, ao: 0 }, ball = (r, d = 0) => new THREE.IcosahedronGeometry(r, d);
/** 房子伸进去多深 */
export const DEEP = 5.6;

/** 倒进 GPT 的一块，顺手换色：每条规则 [认不认(r, g, b, 粗糙度), 换成什么颜色, 原色最亮的那个通道, 细节层]，明暗照原样留着。同一个雨棚、水箱靠它给每家店各自的颜色 */
export function tinted(c, id, o, ...rules) { const C = c.k.col, P = c.k.pbr, U = c.k.uv, a = C.length, R = rules.filter((q) => q[1]).map(([f, col, ref, d]) => [f, new THREE.Color(col), ref, d]); if (!into(c, id, o)) return false; for (let i = a; i < C.length; i += 3) { const r = C[i], g = C[i + 1], b = C[i + 2], q = R.find((e) => e[0](r, g, b, P[i])); if (!q) continue; if (q[3]) U[(i / 3) * 2] = 4.5 + q[3]; const k = Math.min(1.12, Math.max(r, g, b) / q[2]); C[i] = q[1].r * k; C[i + 1] = q[1].g * k; C[i + 2] = q[1].b * k; } return true; }
/** 倒进 GPT 的一块，其中几样挪个地方：按连在一起的整块认，who([x0, x1, y0, y1, z0, z1]) 说挪哪几块，move(顶点) 直接改。共享的原件不动 */
const BITS = new Map();
export function shifted(c, id, node, who, move) {
  const g = geoOf(id, node); if (!g) return false; const P = g.attributes.position, I = g.index.array, key = (A, i) => A.getX(i).toFixed(3) + ',' + A.getY(i).toFixed(3) + ',' + A.getZ(i).toFixed(3); let on = BITS.get(id + node);
  if (!on) {
    const up = new Map(), box = new Map(), top = (k) => { while (up.get(k) !== k) k = up.get(k); return k; }; on = new Set(); for (let i = 0; i < P.count; i++) { const k = key(P, i); up.set(k, k); } for (let t = 0; t < I.length; t += 3) for (const j of [1, 2]) up.set(top(key(P, I[t + j])), top(key(P, I[t])));
    for (const k of up.keys()) { const r = top(k), b = box.get(r) || [9, -9, 9, -9, 9, -9]; k.split(',').forEach((v, j) => { b[j * 2] = Math.min(b[j * 2], +v); b[j * 2 + 1] = Math.max(b[j * 2 + 1], +v); }); box.set(r, b); } for (const k of up.keys()) if (who(box.get(top(k)))) on.add(k); BITS.set(id + node, on);
  }
  const v = new THREE.Vector3(); return into({ k: c.k, M: c.M, add: (q, ...a) => { const A = q.attributes.position; for (let i = 0; i < A.count; i++) if (on.has(key(A, i))) { move(v.fromBufferAttribute(A, i)); A.setXYZ(i, v.x, v.y, v.z); } c.add(q, ...a); } }, id, { node, cast: false });
}
const RED_ = (r, g, b) => r > 0.12 && g < r * 0.2 && b < r * 0.2, CREAM_ = (r, g, b) => r > 0.25 && b > r * 0.25 && g > r * 0.55;
/** 窗：框 + 内景 + 窗台。kind：dark 黑着 lit 亮着 board 钉了木板 */
export function win(c, x, y, w, h, { kind = 'dark', i = null, frame = CREAM, sill = true, pot: fl = null, shutter: sh = null, z = 0 } = {}) {
  const r = c.r, n = i ?? r.int(0, 7), lit = kind === 'lit', old = c.lv === 0, sx = w / 0.78, sy = h / 0.92, at = { x, y: y - h / 2 - 0.23 * sy, z: z + 0.1, sx, sy, cast: false }, gpt = sill && tinted(c, 'street_window', at, [CREAM_, old ? '#b3aa98' : frame, 0.94]); if (!gpt) c.add(box(w + 0.2, h + 0.2, 0.14, 0), frame, 'satin', { x, y, z: z + 0.02, ...NO });
  c.cell(lit ? CELL.lit(n) : CELL.dark(n), w, h, lit ? r.pick(['#ffc878', '#ffb45c', '#ffdc9c', '#ffcf86']) : old ? '#7f8a8a' : '#9fbfbd', lit ? [0.5, 0, 0.62] : 'glassy', { x, y, z: z + 0.095 });
  if (kind === 'board') for (const [dy, a] of [[0.25, 0.12], [-0.22, -0.18]]) c.add(box(w + 0.35, 0.17, 0.04, 0), '#8f7355', 'satin', { x, y: y + dy * h, z: z + 0.13, rz: a, d: LY.wood, cast: false });
  if (sill && !gpt) c.add(box(w + 0.34, 0.09, 0.22, 0), frame, 'satin', { x, y: y - h / 2 - 0.1, z: z + 0.08, ...NO });
  if (sh) for (const s of [1, -1]) c.add(box(w * 0.42, h + 0.1, 0.05, 0.01), sh, 'satin', { x: x + s * (w / 2 + w * 0.21 + 0.08), y, z: z + 0.05, ...NO });
  if (fl && !(gpt && tinted(c, 'street_window', { ...at, z: z + 0.14, node: 'flowers' }, [RED_, fl, 0.84]))) flowerBox(c, x, y - h / 2 - 0.02, z + 0.24, w * 0.9, fl);
}
/** 二楼的窗亮不亮：荒着全黑，一级零星一两扇，二级起大半亮 */
export const lights = (c) => ((c.lv > 1 ? c.r.chance(0.86) : c.lv ? c.r.chance(0.3) : false) ? 'lit' : 'dark');
/** 窗台花箱 */
export function flowerBox(c, x, y, z, w, col = RED) { c.add(box(w, 0.2, 0.24, 0.02), '#9a5a38', 'satin', { x, y, z }); const n = Math.round(w / 0.2); for (let i = 0; i < n; i++) { const X = x - w / 2 + (w * (i + 0.5)) / n; c.add(ball(0.13), i & 1 ? LEAF : LEAF2, 'matte', { x: X, y: y + 0.15, z: z + 0.02, ry: i, d: 0, cast: false }); if (i % 2 === 0) c.add(ball(0.075), i % 4 ? '#ffd45e' : col, 'matte', { x: X, y: y + 0.25, z: z + 0.09, d: 0, cast: false }); } }
/** 盆栽。kind 0 团树 1 长叶 2 小花；dead 枯了 */
export function pot(c, x, z, { s = 1, kind = 0, col = '#c4623c', dead = false, y = 0 } = {}) {
  c.at({ x, y, z, s }, () => {
    c.add(lathe([[0, 0], [0.17, 0], [0.24, 0.36], [0.27, 0.36], [0.27, 0.44], [0.2, 0.44], [0.19, 0.38], [0, 0.38]], 10, 0), col, 'satin');
    if (dead) { for (let i = 0; i < 4; i++) c.add(tube([[0, 0.38, 0], [Math.cos(i * 1.6) * 0.1, 0.65, Math.sin(i * 1.6) * 0.1], [Math.cos(i * 1.6) * 0.26, 0.78, Math.sin(i * 1.6) * 0.26]], 0.016, 3, 4), '#8a7a5c', 'matte', { d: 0 }); return; }
    if (kind === 0) for (const [a, b, e, R] of [[0, 0.72, 0, 0.3], [0.14, 0.95, 0.05, 0.22], [-0.13, 0.9, -0.06, 0.21]]) c.add(ball(R, 1), R > 0.25 ? LEAF : LEAF2, 'matte', { x: a, y: b, z: e, d: 0 });
    else if (kind === 1) for (let i = 0; i < 9; i++) { const a = i * 2.4, l = 0.5 + (i % 3) * 0.16; c.add(deform(box(0.13, l, 0.02, 0), (v) => { const t = (v.y + l / 2) / l; v.x *= Math.sin(0.35 + t * 2.75); v.z += t * t * 0.3; }), i & 1 ? '#4f8f4a' : '#7ab356', 'satin', { x: Math.sin(a) * 0.07, z: Math.cos(a) * 0.07, y: 0.38 + l / 2, ry: a, order: 'YXZ', rx: 0.25, cast: false }); }
    else { c.add(ball(0.3, 1), LEAF, 'matte', { y: 0.68, sy: 0.8, d: 0 }); for (let i = 0; i < 8; i++) { const a = i * 2.4, u = 0.2 + (i % 3) * 0.05; c.add(ball(0.075), i % 3 ? '#ff8a5a' : '#ffd45e', 'matte', { x: Math.cos(a) * u, z: Math.sin(a) * u, y: 0.8 + (i % 2) * 0.08, d: 0 }); } } });
}
/** 花坛 */
export function planter(c, x, z, w, ry = 0, dead = false) {
  c.at({ x, z, ry }, () => {
    if (geoOf('decor_flowerbed')) { // 定稿只取那只石槽，颜色照这条街的浅石头走；槽里的灌木是锥子、背后一块空牌子，不要，花照旧这里种
      tinted(c, 'decor_flowerbed', { geo: without('decor_flowerbed', 'body', 'trough', (b) => b[3] > 0.41), sx: (w + 0.08) / 1.7, sy: 1.14, sz: 1.15, cast: false }, [(r, g, b_, q) => q > 0.7 && r > 0.3, dead ? '#8a8078' : '#d9b98c', 0.76, LY.stucco], [(r) => r > 0.3, dead ? '#9a9288' : CREAM, 0.94], [() => true, '#6a4a38', 0.087]); castBox(c, -w / 2, w / 2, 0.02, 0.4, -0.3, 0.3);
    } else { c.add(box(w, 0.4, 0.62, 0.04), dead ? '#8a8078' : '#d9b98c', 'matte', { y: 0.2, d: LY.stucco }); c.add(box(w + 0.08, 0.08, 0.7, 0.02), dead ? '#9a9288' : CREAM, 'satin', { y: 0.42, cast: false }); c.add(box(w - 0.12, 0.05, 0.5, 0), '#6a4a38', 'matte', { y: 0.45, d: 0, cast: false }); }
    const r = makeRng(Math.round(x * 31 + z * 17) + 900), n = Math.round(w / 0.3); for (let i = 0; i < n; i++) { const X = -w / 2 + 0.2 + ((w - 0.4) * i) / (n - 1); if (dead) { if (r() < 0.55) c.add(tube([[X, 0.45, 0], [X + 0.05, 0.62, 0.03], [X - 0.05 + r() * 0.1, 0.78, 0.1]], 0.014, 3, 4), '#8f7f5a', 'matte', { d: 0 }); continue; } c.add(ball(0.2 + r() * 0.07, 1), r() < 0.5 ? LEAF : '#4a8548', 'matte', { x: X, y: 0.57, z: (r() - 0.5) * 0.14, sy: 0.85, d: 0 }); for (let j = 0; j < 3; j++) c.add(ball(0.055), r.pick(['#ff7a5a', '#ffd45e', '#fff3d8', '#ff9ab0']), 'matte', { x: X + (r() - 0.5) * 0.3, y: 0.72 + r() * 0.06, z: 0.04 + r() * 0.14, d: 0 }); } });
}
/** 条纹雨棚：贴墙 z，伸出 d，下垂花边 */
export function awning(c, x, y, z, w, d, a, b = CREAM, { drop = 0.5, n = Math.max(3, Math.round(w / 0.42)), dirty = false } = {}) {
  const m = Math.max(1, Math.round(w / 2.3)), q = w / m; if (geoOf('street_awning')) for (let i = 0; i < m; i++) tinted(c, 'street_awning', { x: x - w / 2 + q * (i + 0.5), y, z, sx: q / 2.4, sy: (drop + 0.22) / 0.75, sz: d / 1.1, cast: false, k: dirty ? 0.72 : 1 }, [RED_, a, 0.8], [CREAM_, b, 0.95]);
  else { const e = w / n; for (let i = 0; i < n; i++) { const C = i & 1 ? b : a, X = x - w / 2 + e * i; c.add(hexa([[X, y - drop, z + d], [X + e, y - drop, z + d], [X, y - 0.05, z], [X + e, y - 0.05, z], [X, y - drop + 0.04, z + d], [X + e, y - drop + 0.04, z + d], [X, y, z], [X + e, y, z]], 0), C, 'cloth', { ...NO, k: dirty ? 0.72 : 1 }); c.add(extrude([[0, 0], [e, 0], [e, -0.13], [e * 0.75, -0.2], [e * 0.25, -0.2], [0, -0.13]], 0.02, 0), C, 'cloth', { x: X, y: y - drop + 0.03, z: z + d, ...NO, k: dirty ? 0.68 : 0.93 }); } }
  castHexa(c, [[x - w / 2, y - drop - 0.1, z + d], [x + w / 2, y - drop - 0.1, z + d], [x - w / 2, y - 0.05, z], [x + w / 2, y - 0.05, z], [x - w / 2, y - drop + 0.04, z + d], [x + w / 2, y - drop + 0.04, z + d], [x - w / 2, y, z], [x + w / 2, y, z]]);
  if (!geoOf('street_awning')) for (const s of [1, -1]) c.add(box(0.035, 0.035, Math.hypot(d, drop), 0), INK, 'satin', { x: x + s * (w / 2 - 0.02), y: y - drop / 2 - 0.09, z: z + d / 2, rx: Math.atan2(drop, d), ...NO });
}
/** 只加投影、不出画面的一块：一大片东西由很多小条拼成时，用它替整片投影 */
export function castHexa(c, pts) { const n = c.k.idx.length, sv = [c.k.pos, c.k.nor, c.k.col, c.k.pbr, c.k.uv].map((a) => a.length); c.add(hexa(pts, 0), INK, 'satin', { ao: 0, cast: true }); c.k.idx.length = n; [c.k.pos, c.k.nor, c.k.col, c.k.pbr, c.k.uv].forEach((a, i) => { a.length = sv[i]; }); }
/** 同上，直接给一只正放的盒子 */
export const castBox = (c, x0, x1, y0, y1, z0, z1) => castHexa(c, [[x0, y0, z1], [x1, y0, z1], [x0, y0, z0], [x1, y0, z0], [x0, y1, z1], [x1, y1, z1], [x0, y1, z0], [x1, y1, z0]]);
/** 把 fn 里加的东西做旧：褪色、蒙灰、灯灭掉。GPT 模型只有修好的样子，荒着的时候靠它，不另做一份 */
export function aged(c, fn, k = 0.62, dust = '#a39a8c') { const C = c.k.col, P = c.k.pbr, a = C.length, t = new THREE.Color(dust); fn(); for (let i = a; i < C.length; i += 3) { const l = 0.3 * C[i] + 0.55 * C[i + 1] + 0.15 * C[i + 2], q = 0.35 + l; for (const [j, v] of [t.r, t.g, t.b].entries()) C[i + j] = (C[i + j] + (v * q * 0.8 - C[i + j]) * k) * 0.88; if (P[i + 2] > 0) P[i + 2] = 0; if (P[i + 1] > 0.5) P[i] = Math.max(P[i], 0.6); } }
/** 定稿的帘子：一格一格真鼓出来，锈迹、红漆字照旧画好了贴在上头。模型自带的锈渣和那块空牌子不要；k 是每个顶点烤好的明暗 */
let SLAT = null; const SHADE = new THREE.Color();
function slats() {
  const g = without('street_shutter', 'curtain', 'slats', (b) => b[1] - b[0] < 1.6); if (!g || SLAT?.from === g) return g && SLAT; const { position: P, normal: N, color: C } = g.attributes, at = new Map(), idx = [...g.index.array].map((v) => at.get(v) ?? (at.set(v, at.size), at.size - 1)), src = [...at.keys()], q = new THREE.BufferGeometry(), pick = (A) => new THREE.Float32BufferAttribute(src.flatMap((v) => [A.getX(v), A.getY(v), A.getZ(v)]), 3);
  q.setAttribute('position', pick(P)); q.setAttribute('normal', pick(N)); q.setIndex(idx); return (SLAT = { from: g, geo: q, uv: src.map((v) => [P.getX(v) / 1.7 + 0.5, (-0.36 - P.getY(v)) / 1.84]), k: src.map((v) => (P.getY(v) < -2 ? 0.75 : 0.4 + 0.7 * Math.min(1, (0.3 * C.getX(v) + 0.6 * C.getY(v) + 0.1 * C.getZ(v)) / 0.36))) });
}
/** 卷帘门。mark：红漆大字；note：[字条上的话]；open 拉起来几成（0 关死） */
export function shutter(c, x, w, h, z, { col = '#9aa29a', mark = false, y = 0, note = null, open = 0, stripe = null } = {}) {
  const vis = h * (1 - open), own = geoOf('street_shutter'), S = own && vis > 1 ? slats() : null; let vi = 0; c.face(`shut${w}_${h}_${col}_${+mark}_${open}_${stripe || ''}${S ? 's' : ''}`, w, vis, (g) => {
    g.save(); g.translate(0, vis - h); g.fillStyle = col; g.fillRect(0, 0, w, h); if (stripe) { const n = 7; for (let i = 0; i < n; i += 2) { g.fillStyle = stripe; g.fillRect((w * i) / n, 0, w / n, h); } } if (!S) for (let k = 0; k < h; k += 0.11) { g.fillStyle = 'rgba(30,20,20,.34)'; g.fillRect(0, k, w, 0.022); g.fillStyle = 'rgba(255,250,235,.25)'; g.fillRect(0, k + 0.03, w, 0.03); }
    const r = makeRng(Math.round(w * 97 + h * 31 + mark * 7)); if (!stripe) { for (let i = 0; i < 14; i++) { g.fillStyle = `rgba(96,58,34,${0.08 + r() * 0.14})`; const X = r() * w, W = 0.04 + r() * 0.16; g.fillRect(X, h * (0.2 + r() * 0.5), W, h); } g.fillStyle = 'rgba(50,34,28,.3)'; g.fillRect(0, h - 0.22, w, 0.22); }
    if (mark) torn(g, w / 2, h * 0.5, Math.min(w * 0.86, 1.5)); g.restore();
  }, S ? { x, y: y + h + 0.02 + 0.36 * ((vis + 0.02) / 1.84), z, sx: w / 1.7, sy: (vis + 0.02) / 1.84, sz: 0.8, geo: S.geo, uv: ([a, t, b, d]) => S.uv.flatMap(([u, v]) => [a + (b - a) * u, t + (d - t) * v]) } : { x, y: y + h - vis / 2, z }, 0, 1, S ? () => SHADE.setScalar(S.k[vi++]) : '#fff');
  if (open) c.add(quad(w, h * open + 0.05), '#1e191c', 'matte', { x, y: y + (h * open) / 2, z: z - 0.02, ao: 0, d: 0 }); if (open && !S) c.add(box(w, 0.09, 0.07, 0), '#6a6660', 'satin', { x, y: y + h - vis, z: z + 0.02, ...NO });
  if (own) { // 卷筒、门轨、把手
    const part = (tag, drop) => ({ geo: without('street_shutter', 'body', tag, drop), cast: false, x, sx: (w + 0.12) / 2, sz: 0.8 }); into(c, 'street_shutter', { ...part('roll', (b) => b[2] < 2.1 || b[1] - b[0] < 1), y: y + h - 0.08 - 2.12 * 0.7, sy: 0.7, z: z + 0.01 }); into(c, 'street_shutter', { ...part('rail', (b) => b[2] > 2 || b[1] - b[0] < 1), y, sy: (h + 0.02) / 2.18, z }); if (S) into(c, 'street_shutter', { geo: without('street_shutter', 'curtain', 'grip', (b) => b[5] < 0.12), x, y: y + h - vis + 2.13 + 0.09 * (vis / 1.84), z, sz: 0.8, cast: false });
  } else { c.add(box(w + 0.12, 0.2, 0.2, 0.02), STEEL, 'satin', { x, y: y + h + 0.06, z: z + 0.03, cast: false }); for (const s of [1, -1]) c.add(box(0.08, h, 0.12, 0), STEEL, 'satin', { x: x + (s * w) / 2, y: y + h / 2, z, ...NO }); }
  if (note) c.face('note' + note, 0.72, 0.5, (g, W, q) => { g.fillStyle = '#f7edcf'; g.fillRect(0, 0, W, q); g.fillStyle = 'rgba(120,90,60,.16)'; for (let i = 1; i < 5; i++) g.fillRect(0.05, i * 0.1, W - 0.1, 0.008); const t = wrap(note, EN ? 15 : 5); lines(g, t, W / 2, q / 2, W - 0.1, t.length > 2 ? 0.115 : 0.15, '#4a3128', 1.15); }, { x: x + w * 0.2, y: y + h - vis + Math.min(vis * 0.3, 0.6), z: z + (S ? 0.06 : 0.03), rz: -0.07 }, 0, 2);
}
/** 红漆刷的“拆” */
function torn(g, x, y, R) {
  g.save(); g.translate(x, y); g.rotate(-0.04); g.strokeStyle = g.fillStyle = '#c92a1c'; g.lineCap = 'round'; if (EN) { g.lineWidth = 0.07; g.strokeRect(-R * 0.6, -R * 0.42, R * 1.2, R * 0.84); lines(g, TORN.split(' '), 0, 0.01, R * 1.08, R * 0.38, '#c92a1c', 0.95); } else { g.lineWidth = R * 0.075; g.beginPath(); g.arc(0, 0, R * 0.49, 0.3, 6.9); g.stroke(); text(g, TORN, 0.01, 0.02, R, R * 0.7, '#c92a1c'); }
  g.fillStyle = 'rgba(201,42,28,.8)'; for (const [a, l] of [[-0.3, 0.3], [0.12, 0.42], [0.34, 0.24]]) g.fillRect(a * R, R * 0.42, 0.022, l * R); g.restore(); // 往下流的漆
}
/** 一句话按宽折行：中文按字数，英文按词 */
export function wrap(s, n) { if (/[^\x00-\x7f]/.test(s)) { const o = []; for (let i = 0; i < s.length; i += n) o.push(s.slice(i, i + n)); if (o.length > 1 && o.at(-1).length === 1) { o[o.length - 2] += o.pop(); } return o; } const o = ['']; for (const w of s.split(' ')) { if ((o.at(-1) + ' ' + w).trim().length > n && o.at(-1)) o.push(w); else o[o.length - 1] = (o.at(-1) + ' ' + w).trim(); } return o; }
/** 横招牌：有厚度的板子 + 画面 */
export function board(c, key, w, h, draw, o, { e = 0, frame = INK, d = 0.16, k = 1.5 } = {}) { c.at(o, () => { c.add(box(w + 0.14, h + 0.14, d, 0.025), frame, 'satin', { ao: 0 }); c.face(key, w, h, draw, { z: d / 2 + 0.006 }, e, k); }); }
/** 招牌画法：底色、描边、大字；sub 小字；old 蒙灰剥落 */
export const poster = (bg, fg, t, { sub = '', edge = fg, size = 0.62, old = false, sp = 0.06 } = {}) => (g, w, h) => {
  g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = edge; g.lineWidth = 0.035; g.strokeRect(0.07, 0.07, w - 0.14, h - 0.14); const y = sub ? h * 0.42 : h * 0.52, sz = EN ? size * 0.94 : size; text(g, t, w / 2, y, w - 0.36, h * sz, fg, { stroke: fg, sw: EN ? 0 : 0.012, sp: EN ? 0.02 : sp }); if (sub) text(g, sub, w / 2, h * 0.82, w - 0.5, h * 0.17, fg, { sp: 0.05 });
  if (old) { const r = makeRng(t.length * 7 + Math.round(w * 10)); g.fillStyle = 'rgba(98,88,78,.42)'; g.fillRect(0, 0, w, h); for (let i = 0; i < 34; i++) { g.fillStyle = r() < 0.5 ? 'rgba(66,52,44,.3)' : 'rgba(150,142,126,.45)'; g.beginPath(); g.ellipse(r() * w, r() * h, 0.04 + r() * 0.25, 0.02 + r() * 0.09, r() * 3, 0, 7); g.fill(); } }
};
/** 店名招牌：字从 SHOP_AT 拿；荒着是同一块旧牌子蒙灰 */
export const nameBoard = (c, id, w, h, bg, fg, o, { frame = INK, size = 0.7, sp = 0.12 } = {}) => board(c, `sg_${id}${c.lv ? 1 : 0}`, w, h, c.lv ? poster(bg, fg, SHOP_AT[id].sign, { size, sp }) : poster(mute(bg), mute(fg, 0.75), SHOP_AT[id].sign, { size, sp, old: true }), c.lv ? { ...o, rz: 0 } : o, { e: c.se, frame: c.lv ? frame : mute(frame) });
/** 褪色 */
export function mute(col, k = 0.55) { const a = new THREE.Color(col), b = { h: 0, s: 0, l: 0 }; a.getHSL(b, THREE.SRGBColorSpace); return '#' + new THREE.Color().setHSL(b.h, b.s * (1 - k), b.l * 0.72 + 0.1, THREE.SRGBColorSpace).getHexString(); }

/** 空调外机、水管、天线、水箱 */
export function ac(c, x, y, z = 0) { if (into(c, 'street_roofkit', { node: 'ac', x, y: y - 0.29, z: z + 0.22, cast: false })) return; c.add(box(0.78, 0.52, 0.36, 0.03), '#d9cfba', 'satin', { x, y, z: z + 0.2 }); c.add(cyl(0.19, 0.19, 0.03, 12, 0), '#6a645c', 'satin', { x: x - 0.12, y, z: z + 0.39, rx: H, ...NO }); c.add(ring(0.21, 0.18, 0.04, 12, 0), '#efe6d2', 'satin', { x: x - 0.12, y, z: z + 0.4, rx: H, ...NO }); for (const s of [1, -1]) c.add(box(0.04, 0.04, 0.36, 0), INK, 'satin', { x: x + s * 0.28, y: y - 0.3, z: z + 0.18, ...NO }); }
export const pipe = (c, x, y0, y1, z = 0) => { c.add(cyl(0.055, 0.055, y1 - y0, 6, 0), '#8a8074', 'satin', { x, y: (y0 + y1) / 2, z: z + 0.09, ...NO }); for (let y = y0 + 0.5; y < y1; y += 1.4) c.add(box(0.17, 0.06, 0.1, 0), '#6a645c', 'satin', { x, y, z: z + 0.06, ...NO }); };
export function antenna(c, x, y, z, h = 1.6) { if (into(c, 'street_roofkit', { node: 'antenna', x, y, z, s: h / 1.6, ry: 0.5, cast: false })) return; c.add(cyl(0.035, 0.03, h, 5, 0), INK, 'satin', { x, y: y + h / 2, z, ...NO }); for (let i = 0; i < 4; i++) c.add(box(0.8 - i * 0.14, 0.03, 0.03, 0), INK, 'satin', { x, y: y + h * (0.62 + i * 0.11), z, ry: 0.5, ...NO }); }
export function tank(c, x, y, z, s = 1, col = '#a8643a', stripe = null) { if (tinted(c, 'street_roofkit', { node: 'tank', x, y, z, s: s * 1.22 }, [(r, g, b) => r > 0.2 && b < r * 0.12, col === '#a8643a' ? null : col, 0.72], [(r, g, b) => stripe && r < 0.2 && b >= g * 0.9 && b > r, stripe, 0.14])) return; c.at({ x, y, z, s }, () => { for (const a of [1, -1]) for (const b of [1, -1]) c.add(box(0.1, 0.8, 0.1, 0), INK, 'satin', { x: a * 0.42, y: 0.4, z: b * 0.42, cast: false }); c.add(cyl(0.72, 0.72, 1.1, 14, 0.03), col, 'satin', { y: 1.35, d: stripe ? 0 : LY.wood }); if (stripe) c.add(cyl(0.735, 0.735, 0.4, 14, 0), stripe, 'satin', { y: 1.35, ...NO }); c.add(cyl(0.82, 0.05, 0.5, 14, 0), INK, 'satin', { y: 2.15 }); for (const o of [1.05, 1.65]) c.add(cyl(0.745, 0.745, 0.06, 14, 0), STEEL, 'satin', { y: o, ...NO }); }); }
/** 灯笼。e 自发光 */
export function lantern(c, x, y, z, s = 1, { col = '#e8391f', e = 1.15 } = {}) {
  // 店面给的是灯肚的位置，定稿的原点在挂钩。只换灯纸的颜色和亮度。
  const start = c.k.pbr.length; if (tinted(c, 'street_lantern', { x, y: y + s * PROP_FIT.hook, z, s, cast: false }, [(r, g, b, q) => q === Math.fround(SURF.glow[0]) && g < r, col, 0.57])) { for (let i = start + 2; i < c.k.pbr.length; i += 3) if (c.k.pbr[i] > 0) c.k.pbr[i] = e; return; }
  c.at({ x, y, z, s }, () => { c.add(cyl(0.012, 0.012, 0.22, 4, 0), INK, 'satin', { y: 0.33, ...NO }); c.add(deform(sphere(0.26, 12, 7), (v) => { v.y *= 0.82; const a = Math.atan2(v.x, v.z), k = 1 - 0.035 * (0.5 + 0.5 * Math.cos(a * 12)); v.x *= k; v.z *= k; }), col, e ? [0.6, 0, e] : 'satin', { ao: 0 }); for (const q of [1, -1]) c.add(cyl(0.12, 0.12, 0.06, 8, 0), GOLD, 'satin', { y: q * 0.21, ...NO }); c.add(cyl(0.05, 0.02, 0.26, 5, 0), '#ffb93a', 'cloth', { y: -0.37, ...NO }); });
}
/** 门灯：墙上伸出的小罩灯 */
export const goose = (c, x, y, z = 0, on = c.lv > 0) => { c.add(tube([[0, 0, 0], [0, 0.22, 0.12], [0, 0.22, 0.42], [0, 0.1, 0.5]], 0.022, 6, 5), INK, 'satin', { x, y, z, ...NO }); c.add(cyl(0.16, 0.05, 0.14, 9, 0), INK, 'satin', { x, y: y + 0.06, z: z + 0.5, ...NO }); c.add(sphere(0.07, 7, 5), '#ffd890', on ? [0.6, 0, 2.6] : 'satin', { x, y: y - 0.02, z: z + 0.5, ...NO }); };
export const bulbs = (c, x0, x1, y, z, n, on = true) => { for (let i = 0; i < n; i++) c.add(sphere(0.055, 6, 4), i & 1 ? '#ffe2a0' : '#ffc860', on ? [0.6, 0, 2.2] : 'satin', { x: x0 + ((x1 - x0) * i) / (n - 1), y, z, ...NO }); };
/** 两点之间的软线，返回中间点 */
export function sag(a, b, d, n = 12) { const o = []; for (let i = 0; i <= n; i++) { const t = i / n; o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - d * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]); } return o; }
export const wire = (c, pts, r = 0.014, col = INK) => c.add(tube(pts, r, pts.length, 4), col, 'satin', NO);
/** 木箱、纸箱 */
export function crate(c, x, y, z, s = 0.6, ry = 0, col = '#b98452') { c.at({ x, y, z, ry }, () => { c.add(box(s, s, s, 0.015), col, 'satin', { y: s / 2, d: LY.wood }); for (const f of [0, 1, 2, 3]) c.at({ ry: f * H }, () => { for (const v of [0.08, 0.92]) c.add(box(s + 0.03, s * 0.14, 0.03, 0), '#96653a', 'satin', { y: s * v, z: s / 2 + 0.005, ...NO }); c.add(box(s * 0.12, s * 1.16, 0.025, 0), '#96653a', 'satin', { y: s / 2, z: s / 2 + 0.005, rz: 0.78, ...NO }); }); }); }
export function carton(c, x, y, z, w = 0.55, h = 0.42, d = 0.45, ry = 0, col = '#c99a62') { c.at({ x, y, z, ry }, () => { c.add(box(w, h, d, 0.01), col, 'matte', { y: h / 2, d: 0 }); c.add(box(w + 0.006, h + 0.006, 0.08, 0), '#e8d2a0', 'satin', { y: h / 2, ...NO }); }); }
/** 圆凳 / 桌子 / 一碗面 / 长椅 */
export function stool(c, x, z, col = RED, h = 0.44) { c.at({ x, z }, () => { if (tinted(c, 'street_table', { node: 'stool', sy: h / 0.46, sx: 0.92, sz: 0.92, cast: false }, [(r, g, b, q) => q < 0.4, col, 0.72], [() => true, '#a5683a', 0.68])) return castBox(c, -0.15, 0.15, h - 0.12, h - 0.01, -0.15, 0.15); c.add(cyl(0.17, 0.17, 0.06, 12, 0.015), col, 'satin', { y: h - 0.03, cast: true }); for (let i = 0; i < 4; i++) { const a = i * H + 0.78; c.add(cyl(0.02, 0.018, h - 0.05, 4, 0), DWOOD, 'satin', { x: Math.cos(a) * 0.13, z: Math.sin(a) * 0.13, y: (h - 0.05) / 2, rx: Math.sin(a) * 0.12, rz: -Math.cos(a) * 0.12, cast: false }); } }); }
export function table(c, x, z, { w = 0.9, h = 0.72, col = WOOD2, round = false, ry = 0, y = 0 } = {}) { c.at({ x, y, z, ry }, () => { if (!round && tinted(c, 'street_table', { node: 'table', sx: w / 0.8, sy: h / 0.66, sz: w / 0.8, cast: false }, [() => true, col, 0.7])) return castBox(c, -w / 2, w / 2, h - 0.09, h - 0.01, -w / 2, w / 2); if (round) { c.add(cyl(w / 2, w / 2, 0.06, 18, 0.015), col, 'satin', { y: h - 0.03, cast: true }); c.add(cyl(0.05, 0.05, h - 0.1, 8, 0), INK, 'satin', { y: h / 2 }); c.add(cyl(w * 0.28, w * 0.2, 0.05, 12, 0.01), INK, 'satin', { y: 0.03, cast: false }); } else { c.add(box(w, 0.07, w, 0.015), col, 'satin', { y: h - 0.035, d: LY.wood }); for (const a of [1, -1]) for (const b of [1, -1]) c.add(box(0.06, h - 0.06, 0.06, 0), DWOOD, 'satin', { x: a * w * 0.42, z: b * w * 0.42, y: (h - 0.06) / 2 }); } }); }
export function bowl(c, x, y, z, s = 1, col = '#f4f1e2') { if (tinted(c, 'table_bowl', { x, y, z, s, cast: false }, [(r, g, b, q) => q === Math.fround(SURF.gloss[0]) && CREAM_(r, g, b), col, 0.91])) return; c.at({ x, y, z, s }, () => { c.add(lathe([[0, 0], [0.06, 0], [0.07, 0.02], [0.13, 0.1], [0.115, 0.1], [0, 0.075]], 12, 0), col, 'gloss', NO); c.add(cyl(0.112, 0.112, 0.012, 12, 0), '#e8a84a', 'satin', { y: 0.085, ...NO }); c.add(sphere(0.035, 6, 4), '#f6e2a0', 'satin', { y: 0.095, x: 0.03, sy: 0.5, ...NO }); c.add(sphere(0.022, 5, 3), LEAF, 'matte', { y: 0.095, x: -0.04, z: 0.03, sy: 0.6, d: 0, ...NO }); }); }
export function bench(c, x, z, ry, col = WOOD2, old = false, w = 1.7) { c.at({ x, z, ry }, () => { if (geoOf('bench')) { const put = () => into(c, 'bench', { sx: w / 2, cast: false }); old ? aged(c, put) : put(); castBox(c, -w / 2, w / 2, 0.33, 0.44, -0.2, 0.32); return castBox(c, -w / 2, w / 2, 0.54, 0.9, -0.28, -0.18); } for (let i = 0; i < 3; i++) if (!(old && i === 1)) c.add(box(w, 0.05, 0.14, 0.01), col, 'satin', { y: 0.45, z: -0.14 + i * 0.16, d: LY.wood, cast: true }); for (let i = 0; i < 2; i++) c.add(box(w, 0.13, 0.04, 0.01), col, 'satin', { y: 0.68 + i * 0.18, z: -0.27 - i * 0.03, rx: -0.12, d: LY.wood, cast: true }); for (const s of [1, -1]) { c.add(box(0.07, 0.45, 0.46, 0.01), INK, 'satin', { x: s * (w / 2 - 0.15), y: 0.22 }); c.add(box(0.06, 0.55, 0.05, 0), INK, 'satin', { x: s * (w / 2 - 0.15), y: 0.68, z: -0.31, rx: -0.12, cast: false }); } }); }
/** 摆一圈：n 个 [x, z, 朝中心的角] */
export const around = (x, z, r, n = 4, a0 = 0) => Array.from({ length: n }, (_, i) => { const a = a0 + (i * PI * 2) / n; return [x + Math.sin(a) * r, z + Math.cos(a) * r, a + PI]; });
/** 垃圾袋、旧轮胎 */
export const bag = (c, x, z, s, col = '#3a3a40', ry = 0) => c.at({ x, z, s, ry }, () => { c.add(deform(sphere(0.36, 11, 8), (v) => { v.y = v.y * 0.85 + 0.28; if (v.y < 0) v.y = 0; const a = Math.atan2(v.x, v.z), k = 1 + 0.06 * Math.sin(a * 6 + v.y * 8); v.x *= k; v.z *= k; }), col, 'gloss'); c.add(cyl(0.07, 0.12, 0.14, 8, 0), col, 'gloss', { y: 0.62 }); });
export const tyre = (c, x, y, z, { rx = H, ry = 0, rz = 0 } = {}) => c.add(torus(0.32, 0.12, 7, 18), '#38353a', 'rubber', { x, y, z, rx, ry, rz });
/** 货筐 */
export function basket(c, x, z, ry, kind, h = 0.36) { c.at({ x, z, ry }, () => { c.add(box(0.72, h, 0.52, 0.02), '#c08a50', 'satin', { y: h / 2, d: LY.wood }); const col = { orange: ['#ff9a2a', '#ffb23d'], cabbage: ['#8fbf5a', '#6fa548'], egg: ['#f6e2c0', '#ecd0a0'], tool: ['#e8472a', '#2f8a80'] }[kind]; for (let i = 0; i < 15; i++) { const X = -0.26 + (i % 5) * 0.13, Z = -0.16 + Math.floor(i / 5) * 0.16; kind === 'tool' ? c.add(i & 1 ? cyl(0.045, 0.045, 0.3, 7, 0) : box(0.09, 0.26, 0.09, 0.01), col[i % 2], 'gloss', { x: X, y: h + 0.07, z: Z, rx: 0.3, rz: (i % 3) * 0.3 - 0.3, cast: false }) : c.add(sphere(kind === 'egg' ? 0.055 : 0.08, 6, 5), col[i % 2], 'satin', { x: X, y: h + 0.02 + (i % 3 === 1 ? 0.05 : 0), z: Z, d: 0, cast: false }); } }); }
/** 小木牌：两条腿一块板 */
export function placard(c, x, z, ry, key, txt, { w = 1.3, h = 0.62, y = 1.0, y0 = 0, bg = '#d9a868', fg = '#5a2a1a', tilt = 0, size = 0.62 } = {}) {
  c.at({ x, y: y0, z, ry, rz: tilt }, () => { for (const s of [1, -1]) c.add(box(0.06, y + h / 2, 0.05, 0), WOOD, 'satin', { x: s * w * 0.36, y: (y + h / 2) / 2, z: -0.03 }); c.add(box(w, h, 0.06, 0.012), bg, 'satin', { y, d: LY.wood }); c.face('pl_' + key, w - 0.06, h - 0.06, (g, W, H2) => { g.fillStyle = bg; g.fillRect(0, 0, W, H2); g.fillStyle = 'rgba(90,50,24,.16)'; for (let k = 0.1; k < H2; k += 0.13) g.fillRect(0, k, W, 0.012); const t = [].concat(txt); lines(g, t, W / 2, H2 / 2 + 0.01, W - 0.12, (H2 * size) / Math.max(1, t.length * 0.84), fg, 1.02, { stroke: fg, sw: EN ? 0 : 0.008 }); }, { y, z: 0.034 }, 0, 1.6); });
}

// ---------------------------------------------------------------- 房子
/** 外壳；open > 0 时一楼是敞开的铺面，里面自己发光 */
export function shell(c, W, Ht, wall, lay, { open = 0, h1 = 3.0, inner = '#e9bf86', floor = '#9a6a48', depth = DEEP } = {}) {
  c.k.skin[wall] = lay; const e = c.lv > 1 ? 0.46 : 0.36; if (!open) return c.add(box(W, Ht, depth, 0.05), wall, 'matte', { y: Ht / 2, z: -depth / 2 });
  c.add(box(W, Ht - h1, depth, 0.04), wall, 'matte', { y: h1 + (Ht - h1) / 2, z: -depth / 2 }); c.add(box(W, h1, depth - open, 0), wall, 'matte', { y: h1 / 2, z: -open - (depth - open) / 2 });
  for (const s of [1, -1]) { c.add(box(0.24, h1, open, 0), wall, 'matte', { x: s * (W / 2 - 0.12), y: h1 / 2, z: -open / 2 }); c.add(quad(open, h1), inner, [0.8, 0, e * 0.7], { x: s * (W / 2 - 0.245), y: h1 / 2, z: -open / 2, ry: -s * H, ao: 0, k: 0.85 }); }
  c.add(quad(W - 0.48, h1), inner, [0.8, 0, e], { y: h1 / 2, z: -open + 0.01, ao: 0 }); c.add(quad(W - 0.48, open), '#fff0cf', [0.8, 0, e * 1.1], { y: h1 - 0.01, z: -open / 2, rx: H, ao: 0 }); c.add(quad(W - 0.48, open), floor, [0.7, 0, e * 0.25], { y: 0.03, z: -open / 2, rx: -H, ao: 0, d: LY.wood });
}
export const cornice = (c, W, y, col, h = 0.3) => { c.add(box(W + 0.14, h, 0.34, 0.04), col, 'satin', { y, z: 0.05 }); c.add(box(W + 0.26, 0.1, 0.5, 0), col, 'satin', { y: y + h / 2, z: 0.08, ao: 0 }); const n = Math.round(W / 0.5); for (let i = 0; i < n; i++) c.add(box(0.13, 0.17, 0.18, 0), col, 'satin', { x: -W / 2 + (W * (i + 0.5)) / n, y: y - h / 2 - 0.07, z: 0.1, k: 0.82, ...NO }); };
/** 平屋顶 + 女儿墙 */
export function flat(c, W, y, col, h = 0.55, dp = DEEP) { c.add(box(W - 0.3, 0.06, dp - 0.3, 0), c.lv ? '#9a8f84' : '#7f7a72', 'matte', { y: y + 0.02, z: -dp / 2, d: LY.concrete, cast: false }); for (const [x, z, w, d] of [[0, -0.1, W, 0.22], [0, -dp + 0.1, W, 0.22], [W / 2 - 0.1, -dp / 2, 0.22, dp], [-W / 2 + 0.1, -dp / 2, 0.22, dp]]) { c.add(box(w, h, d, 0.02), col, 'matte', { x, y: y + h / 2, z }); c.add(box(w + 0.08, 0.08, d + 0.1, 0), c.lv ? CREAM : '#a8a08e', 'satin', { x, y: y + h, z, ...NO }); } }
/** 翘角瓦顶：屋脊沿 X；每条瓦垄两段，前后各一排瓦当 */
export function tiled(c, W, y, h, col, dp = DEEP, eave = 0.75) {
  const half = dp / 2 + eave, LL = W + 0.5, m = 2; c.k.skin[col] = LY.roof; const at = (t) => [half * t, h * (1 - t) ** 1.45 + 0.05], S = [0, 0.42, 1];
  c.at({ y, z: -dp / 2 }, () => {
    const up = (x) => Math.max(0, Math.abs(x) / (LL / 2) - 0.62) ** 2 * 1.5, trim = c.lv ? CREAM : '#a59d8c'; c.add(extrude([[-dp / 2, 0], [dp / 2, 0], [0, h * 0.94]], W - 0.1, 0), c.lv ? '#f1e3c4' : '#a59b88', 'matte', { ry: H, cast: false });
    const n = Math.round(LL / 0.34); for (const s of [1, -1]) for (let i = 0; i < n; i++) { const xm = -LL / 2 + (LL * (i + 0.5)) / n; for (let j = 0; j < m; j++) { const [z0, y0] = at(S[j]), [z1, y1] = at(S[j + 1]), u = (z) => up(xm) * (z / half) ** 2, Y0 = y0 + u(z0), Y1 = y1 + u(z1), a = Math.atan2(Y1 - Y0, z1 - z0), l = Math.hypot(z1 - z0, Y1 - Y0) + 0.05; c.at({ x: xm, y: (Y0 + Y1) / 2, z: (s * (z0 + z1)) / 2, ry: s > 0 ? 0 : PI }, () => { c.add(box(LL / n + 0.01, 0.09, l, 0), col, 'satin', { rx: -a, ao: 0.4, cast: false }); c.add(cyl(0.07, 0.07, l, 5, 0), col, 'satin', { y: 0.06, rx: H - a, ao: 0, k: 1.18, cast: false }); if (j === m - 1) c.add(cyl(0.09, 0.09, 0.05, 7, 0), c.lv ? GOLD : '#8a7c58', 'satin', { y: 0.05 + (Math.sin(a) * l) / 2, z: l / 2 + 0.02, rx: H, ...NO }); }); } }
    for (const s of [1, -1]) castHexa(c, [[-LL / 2, 0, s > 0 ? half : -half], [LL / 2, 0, s > 0 ? half : -half], [-LL / 2, h, 0], [LL / 2, h, 0], [-LL / 2, 0.12, s > 0 ? half : -half], [LL / 2, 0.12, s > 0 ? half : -half], [-LL / 2, h + 0.1, 0], [LL / 2, h + 0.1, 0]]);
    c.add(box(LL * 0.86, 0.26, 0.24, 0.05), trim, 'satin', { y: h + 0.14 }); c.add(box(LL * 0.88, 0.09, 0.32, 0.02), col, 'satin', { y: h + 0.29, ...NO }); for (const s of [1, -1]) c.add(tube([[s * LL * 0.42, h + 0.16, 0], [s * LL * 0.49, h + 0.26, 0], [s * LL * 0.53, h + 0.55, 0], [s * LL * 0.5, h + 0.72, 0]], 0.085, 8, 6), trim, 'satin', { ao: 0 });
  });
}

// ---------------------------------------------------------------- 荒着 / 正在修
/** 哪几家门口堆杂物、靠左(-1)还是靠右(1)：隔一家一堆，家家都有就像盖章了 */
const JUNK = { 1: 1, 5: -1, 6: 1, 7: -1 };
/** 荒着的店门口：墙脚野草六丛、碎玻璃。挑出来的几家换成定稿的一堆杂物（掉下来的窗框、垃圾袋、旧纸箱、翻倒的花盆，自带碎玻璃） */
export function derelict(c, W, seed = 1) {
  const r = makeRng(seed * 17 + 5); for (let i = 0; i < 6; i++) { const X = -W / 2 + 0.2 + ((W - 0.4) * (i + r() * 0.8)) / 6; c.at({ x: X, z: 0.14 + r() * 0.12, ry: r() * 6 }, () => { for (let j = 0; j < 6; j++) { const a = j * 1.05, l = 0.2 + r() * 0.26; c.add(cyl(0.022, 0.002, l, 3, 0), r.pick(['#7f8f4e', '#97a05c', '#6c7a44']), 'matte', { x: Math.cos(a) * 0.07, z: Math.sin(a) * 0.07, y: l / 2, rx: Math.sin(a) * 0.45, rz: -Math.cos(a) * 0.45, d: 0, ...NO }); } }); }
  const s = JUNK[seed]; if (s && geoOf('street_derelict')) { const x = s * (W / 2 - 1.3), z = 0.52, g = geoOf('street_derelict'); into(c, null, { geo: s < 0 ? flipped(g) : g, x, z, cast: false }); for (const [a, b, h] of [[-0.95, -0.55, 0.45], [-0.5, 0.28, 0.6], [0.55, 0.95, 0.3]]) castBox(c, x + a * s, x + b * s, 0.02, h, z - 0.2, z + 0.12); return; }
  const gx = W * 0.22; for (let i = 0; i < 7; i++) { const s = 0.07 + r() * 0.1; c.add(extrude([[0, 0], [s, s * 0.3], [s * 0.4, s]], 0.012, 0), '#bfe0dc', 'glassy', { x: gx + (r() - 0.5) * 0.7, y: 0.02, z: 0.45 + r() * 0.5, rx: -H, rz: r() * 6, ...NO }); }
}
/** 竹脚手架：宽 w 高 h，立在店面前；half 只搭 x 正的那半边（升二级时店照开） */
export function scaffold(c, w, h, { half = false, z0 = 0.42, z1 = 1.05 } = {}) {
  const x0 = half ? w * 0.08 : -w / 2 + 0.05, x1 = w / 2 - 0.05, n = Math.max(2, Math.round((x1 - x0) / 1.5)), X = Array.from({ length: n + 1 }, (_, i) => x0 + ((x1 - x0) * i) / n), L2 = x1 - x0, cx = (x0 + x1) / 2, S = 'satin'; const r = makeRng(3);
  if (geoOf('street_scaffold')) { // 定稿：一格宽 2.36 高 3.9，照这面墙拉一拉拼起来。第一层的上板卡在 4.09 米：阿龙坐在那儿晃腿（data/cast.js 的 SEAT_H.scaffold）
    const a = Math.max(1, Math.round(L2 / 2.36)), low = 4.157, b = h - low > 1.6 ? 1 : 0, sx = L2 / a / 2.36, sz = (z1 - z0) / 0.74; for (let i = 0; i < a; i++) for (let j = 0; j <= b; j++) into(c, 'street_scaffold', { x: x0 + (L2 * (i + 0.5)) / a, y: j * low, z: (z0 + z1) / 2, sx: i & 1 ? sx : -sx, sy: (j ? h - low : b ? low : h) / 3.9, sz, cast: false });
    for (const x of X) for (const z of [z0, z1]) castBox(c, x - 0.05, x + 0.05, 0, h, z - 0.05, z + 0.05); return;
  }
  for (const x of X) for (const z of [z0, z1]) c.add(cyl(0.05, 0.045, h, 6, 0), BAMBOO, S, { x, y: h / 2, z, rz: (r() - 0.5) * 0.015 }); const Y = []; for (let y = 2.1; y < h; y += 1.9) Y.push(y);
  for (const y of Y) { for (const z of [z0, z1]) c.add(cyl(0.045, 0.045, L2 + 0.4, 6, 0), BAMBOO, S, { x: cx, y, z, rz: H + (r() - 0.5) * 0.02, k: 0.94 }); for (const x of X) { c.add(cyl(0.04, 0.04, z1 - z0 + 0.3, 5, 0), BAMBOO, S, { x, y: y - 0.05, z: (z0 + z1) / 2, rx: H, ...NO }); for (const z of [z0, z1]) c.add(cyl(0.07, 0.07, 0.09, 6, 0), '#8f4a2e', 'cloth', { x, y, z, ...NO }); } }
  for (const y of Y.slice(0, 3)) for (const z of [z0 + 0.14, z0 + 0.38]) c.add(box(L2 - 0.1, 0.05, 0.22, 0), '#b98a52', S, { x: cx, y: y + 0.06, z, d: LY.wood, ao: 0, cast: true });
  c.add(cyl(0.04, 0.04, Math.hypot(L2, h * 0.8), 5, 0), BAMBOO, S, { x: cx, y: h * 0.45, z: z1 - 0.1, rz: Math.atan2(L2, h * 0.8), ...NO });
}
const SITE = (g, q, v) => { g.fillStyle = '#ffc83a'; g.fillRect(0, 0, q, v); g.save(); g.beginPath(); g.rect(0, 0, q, 0.16); g.rect(0, v - 0.16, q, 0.16); g.clip(); g.fillStyle = '#3a2a28'; for (let i = -4; i < 14; i++) { g.beginPath(); g.moveTo(i * 0.2, 0); g.lineTo(i * 0.2 + 0.1, 0); g.lineTo(i * 0.2 - 0.2, v); g.lineTo(i * 0.2 - 0.3, v); g.fill(); } g.restore(); text(g, L('正在盖', 'Under way'), q / 2, v / 2 + 0.01, q - 0.2, L(0.44, 0.34), '#5a1f18'); };
/** 工地定稿是连成一块的：按外框拆成牌子、梯子、水泥、灰桶（牌子的两条腿不要，它挂在布上） */
let SITES = null; const site = () => (SITES ||= split(geoOf('street_worksite'), ([a, b, , t]) => (b - a > 1.3 ? 'sign' : a > 0.25 && t < 0.8 ? 'bags' : t > 0.9 && t < 0.98 && b - a < 0.2 ? null : b < -0.6 && t < 0.8 ? 'bucket' : b < -0.2 ? 'ladder' : null)));
/** 工地：脚手架 + 条纹防尘布盖上半截 + 门口两袋水泥一把梯子 + 工地牌。lad: false 不放梯子（车库那块地方立着布告栏） */
export function worksite(c, W, Ht, { half = false, lad = true } = {}) {
  const h = Math.min(Ht - 0.1, 7.4), x0 = half ? W * 0.08 : -W / 2, x1 = W / 2, w = x1 - x0, cx = (x0 + x1) / 2, y0 = half ? 3.3 : 3.0, n = Math.round(w / 0.45), z = 1.14; scaffold(c, W, h + 0.5, { half });
  if (geoOf('street_worksite')) { // 定稿：布几幅拼一排；牌子、梯子、水泥、灰桶拆开，照初稿那几个位置摆（整件一起摆会压住门口的桌椅）
    const m = Math.max(1, Math.round(w / 2.5)), e = w / m, S = site(), sy = (y0 + h) / 2 + 0.25, k = 1.1, put = (key, x, z, s, ox, oz, o) => into(c, null, { geo: S.get(key), x: x - ox * s, z: z - oz * s, s, cast: false, ...o });
    for (let i = 0; i < m; i++) tinted(c, 'street_worksite', { node: 'sheet', x: x0 + e * (i + 0.5), y: h + 0.15, z: z + 0.08 + 0.02 * (i & 1), sx: e / 2.46, sy: (h + 0.15 - y0) / 3.6, sz: 0.4, cast: false }, [(r, g) => g < r * 0.2, '#4f9fc0', 0.79], [(r, g) => g > r * 0.4, '#fff4dc', 0.96]);
    castHexa(c, [[x0, y0, z], [x1, y0, z], [x0, y0, z - 0.03], [x1, y0, z - 0.03], [x0, h + 0.15, z], [x1, h + 0.15, z], [x0, h + 0.15, z - 0.03], [x1, h + 0.15, z - 0.03]]);
    put('sign', cx, z + 0.17, k, 0.05, 0.35, { y: sy - 1.295 * k }); c.face('site2', 1.16 * k, 0.54 * k, (g, q, v) => { g.fillStyle = '#ffc83a'; g.fillRect(0, 0, q, v); text(g, L('正在盖', 'Under way'), q / 2, v / 2 + 0.01, q - 0.06, L(0.48, 0.36), '#5a1f18'); }, { x: cx, y: sy, z: z + 0.17 + 0.086 * k }, 0.18, 1.6);
    const lx = half ? x1 - 0.55 : -W / 2 + 0.75, bx = half ? x1 - 1.5 : W / 2 - 0.8; if (lad) { put('ladder', lx, 1.4, 1, -0.665 * 0.74, 0, { sx: 0.74 }); for (const s of [1, -1]) castHexa(c, [[-0.05, 0, 1.75], [0.05, 0, 1.75], [-0.05, 0, 1.68], [0.05, 0, 1.68], [-0.05, 3, 1.18], [0.05, 3, 1.18], [-0.05, 3, 1.11], [0.05, 3, 1.11]].map(([a, b, d]) => [lx + s * 0.23 + a, b, d])); }
    put('bags', bx, 1.35, 0.85, 0.72, 0); castBox(c, bx - 0.36, bx + 0.36, 0.05, 0.6, 1.08, 1.6); put('bucket', bx - 0.7, 1.5, 0.85, -0.91, 0.35); return;
  }
  for (let i = 0; i < n; i++) { const e = w / n, X = x0 + e * (i + 0.5), b = 0.05 * Math.sin(i * 1.7), t = y0 + 0.1 * Math.sin(i * 0.9) + 0.05; c.add(hexa([[X - e / 2, t, z + b], [X + e / 2, t + 0.02, z + 0.05 * Math.sin((i + 1) * 1.7)], [X - e / 2, t, z - 0.02 + b], [X + e / 2, t + 0.02, z - 0.02], [X - e / 2, h + 0.15, z + 0.02], [X + e / 2, h + 0.15, z + 0.02], [X - e / 2, h + 0.15, z], [X + e / 2, h + 0.15, z]], 0), i & 1 ? '#fff4dc' : '#4f9fc0', 'cloth', { ao: 0, cast: false }); }
  castHexa(c, [[x0, y0, z], [x1, y0, z], [x0, y0, z - 0.03], [x1, y0, z - 0.03], [x0, h + 0.15, z], [x1, h + 0.15, z], [x0, h + 0.15, z - 0.03], [x1, h + 0.15, z - 0.03]]);
  c.face('site', 1.5, 0.9, SITE, { x: cx, y: (y0 + h) / 2 + 0.25, z: z + 0.07 }, 0.18, 1.6); c.add(box(1.6, 1.0, 0.04, 0), '#8a5232', 'satin', { x: cx, y: (y0 + h) / 2 + 0.25, z: z + 0.045, ...NO });
  const lx = half ? x1 - 0.55 : -W / 2 + 0.75; c.at({ x: lx, z: 1.45, rx: -0.13 }, () => { for (const s of [1, -1]) c.add(box(0.06, 3.6, 0.05, 0), WOOD2, 'satin', { x: s * 0.24, y: 1.8, cast: true }); for (let i = 0; i < 10; i++) c.add(cyl(0.022, 0.022, 0.48, 5, 0), WOOD2, 'satin', { y: 0.3 + i * 0.34, rz: H, ...NO }); }); // 梯子
  const bx = half ? x1 - 1.5 : W / 2 - 0.8; for (const [a, b, q] of [[0, 0, 0.1], [0.1, 0.26, -0.2]]) c.add(soft(0.72, 0.26, 0.42, 0.1, 2), '#c9bfae', 'cloth', { x: bx + a, y: 0.13 + b, z: 1.35, ry: q }); c.add(box(0.4, 0.02, 0.3, 0), '#b8432c', 'satin', { x: bx + 0.1, y: 0.525, z: 1.35, ry: -0.2, ...NO });
  c.add(lathe([[0, 0], [0.14, 0], [0.18, 0.3], [0.165, 0.3], [0.12, 0.05]], 10, 0), '#e8573a', 'satin', { x: bx - 0.7, z: 1.5 }); c.add(cyl(0.15, 0.15, 0.02, 10, 0), '#efe6d6', 'satin', { x: bx - 0.7, y: 0.24, z: 1.5, ...NO }); // 灰桶
}
/** 老物件到家了、店还没修好：门口盖着蓝布 */
export function shrouded(c, x, z, ry, [w, h, d]) { c.at({ x, z, ry }, () => { c.add(deform(soft(w + 0.16, h + 0.1, d + 0.16, Math.min(w, h, d) * 0.34, 3), (v) => { const k = 1 + 0.07 * Math.max(0, 0.5 - v.y / h) * (1 + 0.6 * Math.sin(Math.atan2(v.z, v.x) * 7)); v.x *= k; v.z *= k; }), '#3f74b4', 'cloth', { y: h / 2 + 0.05 }); c.add(torus(1, 0.03, 5, 24), '#f0d9a0', 'cloth', { y: h * 0.42, rx: H, sx: w * 0.62, sy: d * 0.62, ...NO }); }); }
const CLOTH = ['#e8603f', '#fff6e2', '#4f9fb4', '#ffc23d', '#f6b09a', '#5fae6b', '#fff6e2', '#8a5a86'];
/** 晾衣绳：衣服、裤子、床单；hood 第几件换成红帽衫 */
export function hang(c, a, b, n, seed, { hood = -1, d = 0.16 } = {}) {
  const r = makeRng(seed), P = sag(a, b, d, 12); wire(c, P, 0.012, '#e8dcc0'); const dx = b[0] - a[0], dz = b[2] - a[2], ry = Math.atan2(-dz, dx);
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, y = a[1] + (b[1] - a[1]) * t - d * 4 * t * (1 - t), col = i === hood ? '#d8321c' : CLOTH[(i * 3 + seed) % 8], ty = i === hood ? 0 : (i + seed) % 4, sw = (r() - 0.5) * 0.24, S = { ao: 0, cast: ty === 1 }; c.at({ x: a[0] + dx * t, y, z: a[2] + dz * t, ry, rx: sw }, () => {
    if (ty === 0) { c.add(extrude([[-0.16, -0.62], [0.16, -0.62], [0.17, -0.2], [0.3, -0.26], [0.34, -0.12], [0.16, 0], [-0.16, 0], [-0.34, -0.12], [-0.3, -0.26], [-0.17, -0.2]], 0.045, 0), col, 'cloth', S); if (i === hood) c.add(sphere(0.12, 9, 6), col, 'cloth', { y: 0.02, z: 0.02, sz: 0.5, ...NO }); }
    else if (ty === 1) c.add(box(0.5, 0.74, 0.03, 0), col, 'cloth', { y: -0.38, ...S }); else if (ty === 2) c.add(extrude([[-0.17, 0], [0.17, 0], [0.19, -0.72], [0.04, -0.72], [0, -0.22], [-0.04, -0.72], [-0.19, -0.72]], 0.045, 0), col, 'cloth', S); else for (const s of [1, -1]) c.add(extrude([[0, 0], [0.09, 0], [0.09, -0.26], [0.2, -0.32], [0.18, -0.4], [0, -0.37]], 0.04, 0), col, 'cloth', { x: s * 0.13 - 0.04, ...S });
    for (const s of [1, -1]) c.add(box(0.025, 0.09, 0.03, 0), WOOD2, 'satin', { x: s * 0.12, y: 0.01, ...NO }); }); }
}
