// 特殊地点送回老街的四样大摆设，各交一份能单独摆的模型：xxxProp() → { root, … }。每样不超过 6,000 面、4 次绘制。
// 街上摆在哪、谁围着玩、点了怎么样在 street/decor/<id>.js；那边直接用这里导出的几何函数拼进街区的合批里，不走 Prop。
import * as THREE from 'three';
import { L } from '../../i18n.js';
import { canvasTex, toyMat } from '../materials.js';
import { box, cachedGeo, cyl, sphere } from '../kit.js';
import { RIG, jawTurn, tigerParts } from '../tiger.js';
import { BED, bedGeo, quiltGeo } from './mansion.js';
import { PRESS_AT, pressInto } from './mint.js';

const mesh = (g) => { const m = new THREE.Mesh(g, toyMat); m.castShadow = m.receiveShadow = true; return m; };

/** 大床搬到街上：锯短了床脚往下坐 SINK，被子铺平压薄 FLAT，床面正好 TOP 高（data/cast.js 的 SEAT_H.bed，小孩站在上面蹦） */
export const BED_OUT = { sink: 0.18, flat: 0.32, top: 0.62 };
/** 床头贴着的寻物启事：他自己找床。w × h 米，g 是二维画布（单位米） */
export function notice(g, w, h, text) {
  g.fillStyle = '#fff6dc'; g.fillRect(0, 0, w, h); g.strokeStyle = '#c8301c'; g.lineWidth = w * 0.02; g.strokeRect(w * 0.03, h * 0.04, w * 0.94, h * 0.92); text(g, L('寻物启事', 'LOST'), w / 2, h * 0.2, w * 0.8, h * 0.22, '#c8301c');
  g.strokeStyle = '#7a4a2a'; g.lineWidth = w * 0.014; g.strokeRect(w * 0.32, h * 0.38, w * 0.36, h * 0.24); g.beginPath(); for (const s of [0.32, 0.68]) { g.moveTo(w * s, h * 0.32); g.lineTo(w * s, h * 0.7); } g.moveTo(w * 0.32, h * 0.47); g.lineTo(w * 0.68, h * 0.47); g.stroke();
  text(g, L('大床一张，人还没起', 'One bed. I was still in it.'), w / 2, h * 0.84, w * 0.86, h * 0.15, '#3a2318');
}
/** 董事长的大床。top：床面（小孩站上去蹦），被子压在它上面，缩放 top.scale.y 就是床面起伏 */
export function bedProp() {
  const root = new THREE.Group(), top = mesh(cachedGeo('ms_quilt', quiltGeo)); root.name = 'bedProp'; const frame = mesh(cachedGeo('ms_bed', bedGeo)); frame.position.y = -BED_OUT.sink; top.position.set(BED.quilt[0], BED.quilt[1] - BED_OUT.sink, BED.quilt[2]); top.scale.y = BED_OUT.flat; root.add(frame, top); return { root, top };
}

/**
 * 一只摆着不动的铁皮老虎，零件和赌场那八只同一份。retired：退休那只，嘴闭着。ride：小孩坐的地方；mouth(k) 嘴张到几成，burp() 一下张大
 * 街上那只（旧漆、鞍子、垫砖、摇起来）在 street/decor/tiger.js，拼进街区的合批里，不走这里。
 */
export function tigerProp({ retired = false } = {}) {
  const P = tigerParts(), root = new THREE.Group(), head = new THREE.Group(), jaw = new THREE.Group(), ride = new THREE.Object3D(), put = (g, up, at) => { if (!g) return null; const m = mesh(g); if (at) m.position.set(...at); up.add(m); return m; }; root.name = 'tigerProp';
  put(P.stand, root); put(P.arch, root); put(P.body, root); head.position.set(...RIG.head); head.rotation.x = RIG.pitch; put(P.head, head); put(retired ? P.shut : P.eyes, head); [1, -1].forEach((q, i) => { if (RIG.puff[0]) put(P.cheek[i], head, [q * RIG.cheek[0], RIG.cheek[1], RIG.cheek[2]]); });
  jaw.position.set(...RIG.jaw); put(P.jaw, jaw); head.add(jaw); ride.position.set(0, RIG.ride, -0.55); root.add(head, ride); const mouth = (k) => { jaw.rotation.x = jawTurn(k); }; mouth(retired ? 0 : 0.4); return { root, ride, head, mouth, burp: () => mouth(0.9) };
}

// ---------------------------------------------------------------- 退休印钞机
/** 街上这台缩小几成、出纸口在哪（这一件的坐标）、一张纸多大 */
export const PRESS_OUT = { s: 0.72, out: [PRESS_AT.out[0] * 0.72, PRESS_AT.out[1] * 0.72 + 0.12, 0], steam: PRESS_AT.steam.map((v) => v * 0.72), sheet: [0.42, 0.56] };
const word = (g, s, x, y, max, h, col) => { g.save(); g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `900 100px "Noto Sans SC","PingFang SC",sans-serif`; const w = g.measureText(s).width || 1, k = Math.min(h / 100, max / w); g.translate(x, y); g.scale(k, k); g.fillText(s, 0, 4); g.restore(); };
/** 启事的底子：白纸、红大字、底下一句话 */
const bill = (head, foot, pic) => (g, w, h) => { g.fillStyle = '#fff7e2'; g.fillRect(0, 0, w, h); g.strokeStyle = '#d23a22'; g.lineWidth = w * 0.02; g.strokeRect(w * 0.04, h * 0.03, w * 0.92, h * 0.94); word(g, head, w / 2, h * 0.14, w * 0.8, h * 0.17, '#d23a22'); word(g, foot, w / 2, h * 0.89, w * 0.84, h * 0.1, '#3a2318'); g.save(); g.translate(w / 2, h * 0.53); g.scale(w / 100, w / 100); g.lineCap = g.lineJoin = 'round'; pic(g); g.restore(); };
/** 小孩涂的：黄纸、蜡笔、写得歪歪扭扭 */
const crayon = (foot, col, pic) => (g, w, h) => { g.fillStyle = col; g.fillRect(0, 0, w, h); g.save(); g.translate(w / 2, h * 0.45); g.scale(w / 100, w / 100); g.lineCap = g.lineJoin = 'round'; pic(g); g.restore(); g.save(); g.translate(w / 2, h * 0.89); g.rotate(-0.05); word(g, foot, 0, 0, w * 0.84, h * 0.12, '#2f4fa8'); g.restore(); };
const line = (g, col, lw, ...pts) => { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }, dot = (g, col, x, y, r, ry = r) => { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, r, ry, 0, 0, 7); g.fill(); };
const goose = (g) => { dot(g, '#9aa6b0', 4, 18, 27, 17); dot(g, '#ffffff', 4, 16, 25, 15); line(g, '#ffffff', 11, [-15, 10], [-18, -18]); dot(g, '#ffffff', -19, -22, 9); line(g, '#ff8a1f', 7, [-29, -21], [-37, -18]); dot(g, '#1e1a1c', -21, -24, 2.4); line(g, '#1e1a1c', 3, [-27, -31], [-18, -28]); line(g, '#ff8a1f', 4, [0, 32], [0, 41], [-7, 41]); line(g, '#ff8a1f', 4, [12, 32], [12, 41], [5, 41]); };
/** 六张轮着印：三张启事，三张小孩的画。每张 (g, 宽, 高)，g 是二维画布 */
export const SHEETS = [
  bill(L('寻人启事', 'MISSING'), L('会修路灯的，快回来', 'Can fix streetlamps. Come home'), (g) => { dot(g, '#3f6ea8', 0, 31, 28, 12); dot(g, '#efb98c', 0, 2, 22, 25); g.fillStyle = '#ffc21f'; g.beginPath(); g.arc(0, -6, 25, Math.PI, 0); g.fill(); line(g, '#ffc21f', 7, [-32, -6], [32, -6]); dot(g, '#1e1a1c', -8, 3, 2.6); dot(g, '#1e1a1c', 8, 3, 2.6); line(g, '#6a3d1c', 6, [-12, 14], [0, 10], [12, 14]); }),
  crayon(L('我们这条街', 'OUR STREET'), '#fff0b8', (g) => { dot(g, '#ffb21f', 32, -32, 11); for (let i = 0; i < 8; i++) { const a = i * 0.785; line(g, '#ffb21f', 3, [32 + Math.cos(a) * 15, -32 + Math.sin(a) * 15], [32 + Math.cos(a) * 21, -32 + Math.sin(a) * 21]); } line(g, '#d8452c', 6, [-38, 30], [-38, -8], [-20, -28], [-2, -8], [-2, 30], [-38, 30]); line(g, '#d8452c', 5, [-38, -8], [-2, -8]); line(g, '#2f7d4c', 5, [-24, 30], [-24, 10], [-13, 10], [-13, 30]); for (const [x, c] of [[12, '#2f4fa8'], [27, '#c2408c'], [40, '#2f7d4c']]) { dot(g, c, x, 4, 5); line(g, c, 4, [x, 9], [x, 22], [x - 5, 33]); line(g, c, 4, [x, 22], [x + 5, 33]); line(g, c, 4, [x - 7, 14], [x + 7, 14]); } }),
  bill(L('寻鹅启事', 'LOST GOOSE'), L('没丢，它自己不回家', "Not lost. It won't come home"), goose),
  crayon(L('长大我也开', 'WHEN I GROW UP'), '#dff0ff', (g) => { line(g, '#2f4fa8', 7, [-38, 20], [-38, -12], [10, -12], [10, 20], [-38, 20]); line(g, '#2f4fa8', 6, [10, -2], [26, -2], [34, 10], [34, 20], [10, 20]); dot(g, '#1e1a1c', -24, 24, 8); dot(g, '#1e1a1c', 22, 24, 8); for (const [x, y, r] of [[-44, -28, 0.3], [-30, -36, -0.2], [-12, -30, 0.4], [6, -38, 0.1]]) { g.save(); g.translate(x, y); g.rotate(r); g.fillStyle = '#5fbf6c'; g.fillRect(-7, -4, 14, 8); g.restore(); } line(g, '#d8452c', 5, [-24, 4], [-4, 4]); }),
  bill(L('失物招领', 'FOUND'), L('假牙一副，还在笑', 'False teeth. Still smiling'), (g) => { g.fillStyle = '#e8737c'; g.beginPath(); g.ellipse(0, 4, 33, 24, 0, 0, 7); g.fill(); g.fillStyle = '#5a1a22'; g.beginPath(); g.ellipse(0, 6, 25, 14, 0, 0, 7); g.fill(); g.fillStyle = '#fffdf4'; for (let i = -2; i <= 2; i++) { g.fillRect(i * 9 - 4, -7, 8, 10); g.fillRect(i * 9 - 4, 9, 8, 9); } }),
  crayon(L('老虎不给钱了', 'NO MORE PRIZES'), '#ffe3d2', (g) => { dot(g, '#ff8a1f', 0, 0, 31, 28); dot(g, '#ff8a1f', -22, -24, 10); dot(g, '#ff8a1f', 22, -24, 10); for (const s of [1, -1]) { line(g, '#1e1a1c', 5, [s * 29, -4], [s * 18, -2]); line(g, '#1e1a1c', 5, [s * 28, 8], [s * 18, 7]); dot(g, '#ffffff', s * 11, -5, 6); dot(g, '#1e1a1c', s * 11, -4, 3); } line(g, '#1e1a1c', 5, [0, -28], [0, -16]); dot(g, '#1e1a1c', 0, 6, 4); line(g, '#d8452c', 5, [-10, 19], [0, 14], [10, 19]); }),
];
/** 整台机器拼进一个合并器（Kit 或者街上的 Grp）：旧机器，烟囱里种了棵向日葵 */
export function pressBody(k) {
  k.at({ s: PRESS_OUT.s }, () => pressInto(k)); const [x, y, z] = PRESS_OUT.steam, put = (g, c, s, o) => k.add(g, c, s, { ...o, ao: 0, cast: false }); put(cyl(0.2, 0.2, 0.03, 12, 0), '#5a3a22', 'matte', { x, y: y - 0.05, z }); put(cyl(0.02, 0.024, 0.46, 6, 0), '#3f8a3a', 'satin', { x, y: y + 0.18, z, rz: -0.08 });
  for (const s of [1, -1]) put(sphere(0.09, 7, 5), '#4fa045', 'satin', { x: x + s * 0.09, y: y + 0.12 + s * 0.05, z, sx: 1.2, sy: 0.3, rz: s * 0.5 }); k.at({ x: x + 0.03, y: y + 0.44, z: z + 0.03, rx: 0.35 }, () => { for (let i = 0; i < 10; i++) { const a = i * 0.628; put(box(0.055, 0.13, 0.014, 0), '#ffc42a', 'satin', { x: Math.sin(a) * 0.125, y: Math.cos(a) * 0.125, rz: -a }); } put(sphere(0.085, 10, 6), '#6a3f1c', 'matte', { sz: 0.45 }); });
}
/** 退休印钞机。print(i) 出第 i 张（六张轮着），纸停在出纸口上方，正面朝 +Z；sheet 是那张纸，要飞要转自己动它 */
export function pressProp() {
  const root = new THREE.Group(), body = mesh(cachedGeo('deco_press', pressBody)), [w, h] = PRESS_OUT.sheet, g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv, base = [...uv.array]; root.name = 'pressProp'; root.add(body);
  const map = canvasTex(768, 512 * (h / w) | 0, (c, W, H) => { const a = W / 3, b = H / 2; SHEETS.forEach((draw, i) => { c.save(); c.translate((i % 3) * a, Math.floor(i / 3) * b); draw(c, a, b); c.restore(); }); }), sheet = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, roughness: 0.8, side: THREE.DoubleSide })); sheet.position.set(PRESS_OUT.out[0], PRESS_OUT.out[1] + h * 0.7, 0.1); sheet.visible = false; root.add(sheet);
  return { root, sheet, print(n) { const i = ((n % 6) + 6) % 6; for (let k = 0; k < 4; k++) uv.setXY(k, (base[k * 2] + (i % 3)) / 3, (base[k * 2 + 1] + 1 - Math.floor(i / 3)) / 2); uv.needsUpdate = true; sheet.visible = true; return i; } };
}
