// 安全屋布景总装：把空壳（garageRoom）、家具（garageProps）、老街的软木板、奖杯柜拼到一起，再统一烤光。
// 房间：x -9.5..9.5，z -7..7，正面（+Z）敞开；墙是单面的，从外面看是透明的。
import * as THREE from 'three';
import { Kit, box, cyl, lathe, quad, torus } from '../art/kit.js';
import { toyMat, mat, textTex, fitText, DISPLAY } from '../art/materials.js';
import { SHOPS, SHOP_IDS } from '../data/street.js';
import { L } from '../i18n.js';
import { Baker, litMat } from './bake.js';
import { ROOM, C, SUNBEAM, buildRoom, pendant } from './garageRoom.js';
import { bench, lounge, jukebox, planTable, mugProps, vaultCorner, safe, clutter, gooseneck } from './garageProps.js';
import { planTex, rugTex } from './garagePrints.js';
import { glow, bx, facing } from './surfaces.js';

export { ROOM };
/** 各角落的位置，供镜头与角色走位使用 */
export const SPOT = {
  board: [-1.3, 3.15, -6.9], bench: [-8.6, 1.1, -1.9], mug: [-6.9, 0, -6.1], lounge: [-6.6, 0, 3.4], cabinet: [7.4, 0, -6.55], pile: [7.0, 0, 2.7], van: [2.4, 0, 1.7], plan: [0.75, 0, -2.75],
};
const BRASS = '#d9a03c', HALF = Math.PI / 2;

// ---------------------------------------------------------------- 灯
const W1 = '#ffcb94', HOT = '#ffe0b8';
/** 全部灯位。cone: [底半径, 长度, 亮度] 有的话画出光锥 */
const LAMPS = [
  { p: [-6.15, 3.55, 3.4], at: [-6.15, 3.41, 3.4], to: [-6.15, 0, 3.4], a: 1.02, soft: 0.5, c: W1, k: 40, cone: [2.5, 3.3, 0.09] },   // 休息角吊灯
  { p: [-8.55, 3.46, -3.05], to: [-8.95, 1.4, -3.05], a: 0.98, soft: 0.6, c: HOT, k: 12, cone: [1.05, 2.0, 0.09] }, { p: [-8.55, 3.46, -0.75], to: [-8.95, 1.4, -0.75], a: 0.98, soft: 0.6, c: HOT, k: 12, cone: [1.05, 2.0, 0.09] }, // 工具墙
  { p: [-3.5, 5.06, -6.1], to: [-3.5, 3.0, -6.75], a: 0.98, soft: 0.62, c: HOT, k: 15, cone: [1.15, 2.3, 0.077] }, { p: [-1.3, 5.06, -6.1], to: [-1.3, 3.0, -6.75], a: 0.98, soft: 0.62, c: HOT, k: 15, cone: [1.15, 2.3, 0.077] }, { p: [0.9, 5.06, -6.1], to: [0.9, 3.0, -6.75], a: 0.98, soft: 0.62, c: HOT, k: 15, cone: [1.15, 2.3, 0.077] }, // 照片板
  { p: [1.05, 4.45, 0.1], at: [1.05, 4.31, 0.1], to: [1.05, 0, 0.1], a: 0.95, soft: 0.5, c: W1, k: 44, cone: [2.4, 4.1, 0.068] }, { p: [3.9, 4.45, 2.9], at: [3.9, 4.31, 2.9], to: [3.9, 0, 2.9], a: 0.95, soft: 0.5, c: W1, k: 44, cone: [2.4, 4.1, 0.068] }, // 车位
  { p: [6.5, 4.75, -5.35], to: [6.7, 1.5, -6.6], a: 0.7, soft: 0.6, c: HOT, k: 20, cone: [1.2, 3.0, 0.045] }, { p: [8.3, 4.75, -5.35], to: [8.1, 1.5, -6.6], a: 0.7, soft: 0.6, c: HOT, k: 20, cone: [1.2, 3.0, 0.045] }, // 奖杯柜
  { p: [6.9, 3.95, 2.9], at: [6.9, 3.81, 2.9], to: [6.9, 0, 2.9], a: 0.86, soft: 0.5, c: W1, k: 40, cone: [2.1, 3.7, 0.081] },              // 钱堆
  { p: [-6.3, 4.6, -3.9], to: [-6.95, 1.5, -6.9], a: 0.62, soft: 0.45, c: HOT, k: 34, cone: [1.5, 3.4, 0.054] },     // 入案墙
  { p: [3.85, 3.6, -6.35], c: '#ff5a24', k: 4.2, far: 7 }, { p: [-8.3, 1.1, 0], c: '#ff9a50', k: 1.1, far: 4 }, { p: [-8.95, 1.7, 5.75], c: '#ffb25a', k: 2.6, far: 5 }, { p: [0.01, 1.2, -3.0], c: '#ffd08a', k: 0.7, far: 2.6 }, // 霓虹、点唱机、落地灯、作战桌台灯
  { p: [8.9, 0.12, 1.2], c: '#ff9440', k: 1.1, far: 4 }, { p: [8.9, 0.12, 2.6], c: '#ff9440', k: 1.1, far: 4 }, { p: [8.9, 0.12, 4.0], c: '#ff9440', k: 1.1, far: 4 }, // 卷帘门缝
  { p: [8.2, 0.95, 0.75], c: '#ffb440', k: 0.9, far: 3 },                                                             // 保险柜里的金光
];
const JUKE = [-8.98, 0.0]; // 点唱机：工具墙与沙发之间
/** 挡光的大件 */
const BOXES = [
  [-9.5, 0.86, -4.15, -8.42, 1.02, 0.35], [-9.4, 0, -4.1, -8.5, 0.85, -2.6], [-9.4, 0, -1.2, -8.5, 0.85, 0.32], // 工作台
  [-8.95, 0, 1.6, -7.85, 0.62, 5.0], [-8.95, 0.5, 1.6, -8.55, 1.25, 5.0], [-7.1, 0.42, 2.66, -5.6, 0.48, 4.14], [-6.45, 0, 0.7, -5.45, 0.8, 1.6], [-3.4, 0.6, -6.65, -2.6, 0.78, -6.15], // 沙发、茶几、单椅
  [5.5, 0, -7, 9.3, 3.8, -6.1], [-0.35, 0.7, -3.45, 1.85, 0.92, -2.05],       // 奖杯柜、作战桌
  [5.25, 0.02, 1.3, 8.75, 0.16, 4.1], [8.1, 0.1, -0.35, 9.4, 1.8, 0.95], [8.4, 0.82, 4.95, 9.2, 0.9, 6.25],          // 托盘、保险柜、点钞桌
  [1.35, 0.3, 0.1, 3.5, 2.1, 3.35], [0.5, 0.3, 1.9, 2.6, 2.1, 4.1], [2.4, 0.3, -0.5, 4.3, 2.1, 1.4],               // 面包车（斜停，用三段近似）
  [-8.5, 0, -6.75, -5.35, 0.12, -5.4], [-9.4, 0, JUKE[1] - 0.45, -8.7, 1.6, JUKE[1] + 0.45], [2.95, 0, -6.55, 4.75, 1.4, -5.65],
];
/** 油渍：[x, z, 半径, 深浅] */
const SPILLS = [[2.9, 0.9, 1.15, 0.8], [1.5, 3.1, 0.5, 0.7], [-7.4, -2.6, 0.6, 0.65], [-3.2, 0.5, 0.42, 0.55], [5.4, -4.2, 0.5, 0.5], [0.4, 5.9, 0.7, 0.5], [-6.0, -3.5, 0.36, 0.6]];

// ---------------------------------------------------------------- 奖杯柜
/** 奖杯柜：3x2 六格，丝绒衬底、黄铜包边、每格顶上一盏小灯。返回格子中心 */
function cabinet(k) {
  const [x, , z] = SPOT.cabinet, slots = [], W = 3.5, H = 3.1, WD = '#7a4526', WL = '#9a5d33';
  k.add(box(W + 0.3, H + 0.2, 0.08, 0.02), WD, 'wood', { x, y: 0.5 + H / 2, z: z - 0.36 }); k.add(box(W + 0.4, 0.42, 0.98, 0.03), WD, 'polished', { x, y: 0.21, z }); k.add(box(W + 0.5, 0.07, 1.06, 0.02), WL, 'polished', { x, y: 0.43, z }); for (let i = 0; i < 3; i++) k.add(box(W / 3 - 0.16, 0.24, 0.03, 0.012), WL, 'polished', { x: x + (i - 1) * (W / 3), y: 0.2, z: z + 0.5 });
  for (let i = 0; i <= 3; i++) { k.add(box(0.11, H, 0.74, 0.02), WL, 'polished', { x: x - W / 2 + (W * i) / 3, y: 0.45 + H / 2, z }); k.add(bx(0.03, H - 0.1, 0.02), BRASS, 'brass', { x: x - W / 2 + (W * i) / 3, y: 0.45 + H / 2, z: z + 0.378 }); }
  for (let i = 0; i <= 2; i++) { k.add(box(W + 0.12, 0.11, 0.78, 0.02), WL, 'polished', { x, y: 0.47 + (H * i) / 2, z }); k.add(bx(W, 0.028, 0.02), BRASS, 'brass', { x, y: 0.47 + (H * i) / 2, z: z + 0.398 }); }
  k.add(box(W + 0.5, 0.16, 0.98, 0.03), WD, 'polished', { x, y: 0.5 + H + 0.1, z }); k.add(box(W + 0.62, 0.08, 1.08, 0.02), WL, 'polished', { x, y: 0.5 + H + 0.22, z }); k.add(cyl(0.62, 0.62, 0.1, 40, 0.02), WD, 'polished', { x, y: 0.5 + H + 0.26, z: z + 0.38, rx: HALF, sz: 0.5 }); k.add(lathe([[0, 0], [0.22, 0], [0.22, 0.03], [0.17, 0.05], [0.13, 0.02], [0.05, 0.06], [0, 0.07]], 12, 0.006), BRASS, 'brass', { x, y: 0.5 + H + 0.42, z: z + 0.42, rx: HALF });
  for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) {
    const sx = x - W / 3 + (W * c) / 3, sy = 0.53 + (H * (1 - r)) / 2; slots.push(new THREE.Vector3(sx, sy, z)); const wd = W / 3 - 0.12, hh = H / 2 - 0.12;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) { const u = (i + 0.5) / 4 - 0.5, v = (j + 0.5) / 5, g = Math.exp(-((u * 2.4) ** 2)) * (0.25 + 0.75 * v); k.add(quad(wd / 4, hh / 5), '#1f7468', [0.9, 0, 0.1 + g * 0.5], { x: sx + u * wd, y: sy + (v * hh) - 0.0, z: z - 0.3, ao: 0 }); } // 丝绒背板被顶灯照亮
    k.add(bx(0.46, 0.035, 0.09), BRASS, 'brass', { x: sx, y: sy + hh - 0.03, z: z + 0.2 }); k.add(bx(0.4, 0.02, 0.05), '#ffe0a0', 'hot', { x: sx, y: sy + hh - 0.05, z: z + 0.2 });
    k.add(cyl(0.27, 0.3, 0.075, 28), '#8e2f45', 'velvet', { x: sx, y: sy + 0.038, z }); k.add(torus(0.285, 0.012, 6, 32), BRASS, 'brass', { x: sx, y: sy + 0.072, z, rx: HALF }); k.add(bx(0.34, 0.075, 0.012), BRASS, 'brass', { x: sx, y: sy + 0.02, z: z + 0.395 });
  }
  return slots;
}
const H1 = ROOM.h + 0.4;

/** 老街的软木板：八家店八张照片，红线连着正中那只猫。没开的店是一扇灰卷帘门，画着“拆”；开了几级就亮几层。redraw(state) 刷新 */
function* streetBoard(flatTex, part) {
  const W = 1400, H = 660, bw = 6.7, bh = 3.16, [x, y] = SPOT.board; let st = null;
  const AT = [[150, 180], [420, 150], [980, 150], [1250, 180], [150, 480], [420, 510], [980, 510], [1250, 480]], WARM = ['#c8452b', '#1f6f6b', '#d9882c', '#4c7f9a', '#8e2f45', '#5c7a3a', '#7a4526', '#6a4a8a'];
  const tex = textTex(W, H, (g) => {
    if (!st) return; // 建场景时先空着，拿到存档再画
    g.fillStyle = '#c99a5f'; g.fillRect(0, 0, W, H); for (let i = 0; i < 1500; i++) { g.fillStyle = i % 3 ? 'rgba(122,76,44,.22)' : 'rgba(255,236,196,.25)'; g.fillRect((i * 7919) % W, (i * 104729) % H, 4, 3); }
    g.strokeStyle = '#d8321a'; g.lineWidth = 6; g.lineCap = 'round'; for (const [px, py] of AT) { g.beginPath(); g.moveTo(W / 2, H / 2 - 40); g.lineTo(px, py - 92); g.stroke(); }
    SHOP_IDS.forEach((id, i) => {
      const [px, py] = AT[i], lv = st.d.street.shops[id] || 0, c = WARM[i]; g.save(); g.translate(px, py); g.rotate([-.05, .04, -.03, .05, .04, -.05, .05, -.03][i]);
      g.fillStyle = 'rgba(42,29,26,.35)'; g.fillRect(-108, -100, 226, 216); g.fillStyle = '#fffaf0'; g.fillRect(-114, -108, 228, 216); g.fillStyle = lv ? '#ffd9a0' : '#8d9a98'; g.fillRect(-102, -96, 204, 148);
      const top = 40 - 32 * Math.max(1, lv); g.fillStyle = lv ? c : '#6d7a78'; g.fillRect(-74, top - 34, 148, 52 - top + 34); // 楼有几层看修到几级
      if (lv) { g.fillStyle = '#ffe9b0'; g.fillRect(-60, 14, 120, 38); for (let n = 1; n < lv; n++) for (const w of [-46, 0, 46]) g.fillRect(w - 14, 14 - n * 34, 28, 20); for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? '#fff6e0' : '#d8402c'; g.fillRect(-80 + k * 20, 0, 20, 14); } }
      else { g.fillStyle = '#58625f'; for (let k = 0; k < 6; k++) g.fillRect(-56, -4 + k * 9, 112, 5); g.strokeStyle = '#d8321a'; g.lineWidth = 6; g.beginPath(); g.arc(0, 18, 26, 0, 7); g.stroke(); fitText(g, L('拆', 'TEAR DOWN'), 0, 19, 40, 30, { color: '#d8321a' }); }
      fitText(g, SHOPS[id].name, 0, 80, 208, 28); g.restore();
    });
    // 正中：猫，底下一行字
    g.save(); g.translate(W / 2, H / 2); g.rotate(-.02); g.fillStyle = 'rgba(42,29,26,.35)'; g.fillRect(-142, -166, 296, 344); g.fillStyle = '#fffaf0'; g.fillRect(-150, -176, 300, 344); g.fillStyle = '#5a7f78'; g.fillRect(-134, -160, 268, 262);
    const gold = !!st.d.street.cat?.home; g.fillStyle = gold ? '#ffc23d' : 'rgba(255,240,210,.32)'; g.beginPath(); g.ellipse(0, 40, 74, 62, 0, 0, 7); g.fill(); g.beginPath(); g.arc(0, -46, 56, 0, 7); g.fill(); for (const k of [-1, 1]) { g.beginPath(); g.moveTo(k * 54, -58); g.lineTo(k * 46, -122); g.lineTo(k * 12, -98); g.fill(); } g.beginPath(); g.ellipse(74, -70, 20, 44, .3, 0, 7); g.fill();
    fitText(g, gold ? L('回来了！', 'HOME!') : L('猫呢？', "WHERE'S THE CAT?"), 0, 134, 250, 52, { color: '#b92f17' }); g.restore();
    for (const [px, py] of [...AT.map(([a, b]) => [a, b - 92]), [W / 2, H / 2 - 160]]) { g.fillStyle = 'rgba(42,29,26,.4)'; g.beginPath(); g.arc(px + 4, py + 5, 13, 0, 7); g.fill(); g.fillStyle = '#ef4a2a'; g.beginPath(); g.arc(px, py, 13, 0, 7); g.fill(); g.fillStyle = '#ffb3a0'; g.beginPath(); g.arc(px - 4, py - 4, 4, 0, 7); g.fill(); }
  });
  tex.anisotropy = 8; flatTex(new THREE.PlaneGeometry(bw, bh, 18, 9), tex, { x, y, z: -ROOM.z + 0.2 }, { roughness: 0.9 });
  yield; yield* part((k) => { const f = 0.17, z = -ROOM.z; k.add(box(bw + f * 2, bh + f * 2, 0.16, 0.03), C.woodD, 'wood', { x, y, z: z + 0.08 }); for (const s of [-1, 1]) { k.add(box(bw + f * 2, f, 0.24, 0.04), '#9a5d33', 'polished', { x, y: y + s * (bh / 2 + f / 2), z: z + 0.16 }); k.add(box(f, bh, 0.24, 0.04), '#9a5d33', 'polished', { x: x + s * (bw / 2 + f / 2), y, z: z + 0.16 }); for (const t of [-1, 1]) k.add(cyl(0.05, 0.05, 0.03, 12), BRASS, 'brass', { x: x + s * (bw / 2 + f / 2), y: y + t * (bh / 2 + f / 2), z: z + 0.29, rx: HALF }); } }, { cast: false });
  return { tex, redraw(s) { st = s; tex.redraw(); } };
}

// ---------------------------------------------------------------- 总装
/** 搭好全部静态布景（分步函数，见 surfaces.js 的 run）。engine 供地面倒影用；eyes：镜头会到的位置，永远背对它们的面不画 */
export function* buildSet(engine, eyes) {
  const hi = engine.tier >= 2, baker = new Baker({ soft: hi ? 4 : 3, skip: hi ? 2 : 3, lamps: LAMPS, boxes: BOXES, sun: SUNBEAM, amb: [0.05, 0.09, 0.095] });
  const lit = litMat(toyMat.clone()); lit.userData = {}; lit.poster = (map, o = {}) => litMat(new THREE.MeshStandardMaterial({ map, roughness: 0.75, ...o }));
  const slim = (q, keep = false) => { const all = q.index; q.setIndex(facing(q, eyes)); if (keep) q.userData.all = all; return q; };
  const g = new THREE.Group(), room = yield* buildRoom(engine, baker, lit, LAMPS.filter((l) => l.cone).map((l) => ({ p: l.at || l.p, to: l.to, c: l.c, r: l.cone[0], len: l.cone[1], k: l.cone[2] })), SPILLS, slim); g.add(room.group);
  const part = function* (fn, { cast = true } = {}) { const k = new Kit({ ao: 0.12 }); k.hi = hi; const r = fn(k); yield; const m = new THREE.Mesh(slim(yield* baker.geoSteps(k.geometry()), cast), lit); m.castShadow = false; if (cast) { const few = m.geometry.index; m.onBeforeShadow = () => { m.geometry.index = m.geometry.userData.all; }; m.onAfterShadow = () => { m.geometry.index = few; }; solid.push(m); } m.receiveShadow = true; g.add(m); fn.mesh = m; yield; return r; };
  // 影子已经烤进布景，中低画质就不再为家具重画一遍阴影；投影时临时换回完整的面（影子要靠背面）
  const solid = [], shade0 = () => { for (const m of solid) m.castShadow = engine.tier >= 2; }; engine.onQuality.add(shade0);
  const flatTex = (geo, tex, o, mt) => { const m = new THREE.Mesh(geo, lit.poster(tex, mt)); m.position.set(o.x, o.y, o.z); m.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ'); m.updateMatrix(); baker.geo(geo, m.matrix); m.receiveShadow = true; g.add(m); return m; };

  yield* part((k) => bench(k, SPOT.bench[2])); yield* part((k) => { lounge(k, SPOT.lounge[0], SPOT.lounge[2]); jukebox(k, ...JUKE, HALF); });
  yield* part((k) => { planTable(k, SPOT.plan[0], SPOT.plan[2], 0.22); mugProps(k, SPOT.mug[0], SPOT.mug[2]); });
  const trophySlots = yield* part((k) => cabinet(k)); yield* part((k) => { vaultCorner(k, SPOT.pile[0], SPOT.pile[2]); clutter(k); });
  const strong = (k) => { safe(k); pendant(k, 6.9, 3.97, 2.9, { r: 0.52 }); }; yield* part(strong);
  yield* part((k) => { // 灯具与车位漆线：不投影
    for (const [x, y, z] of [[-6.15, 3.55, 3.4], [1.05, 4.45, 0.1], [3.9, 4.45, 2.9]]) pendant(k, x, y + 0.02, z, { r: 0.52 }); for (const z of [-3.05, -0.75]) gooseneck(k, -9.5, 3.55, z, HALF, { reach: 0.95 }); for (const x of [-3.5, -1.3, 0.9]) gooseneck(k, x, 5.15, -7, 0, { reach: 0.9, c: C.ink });
    for (const x of [6.5, 8.3]) { k.add(cyl(0.02, 0.02, H1 - 4.95, 6), C.ink, 'satin', { x, y: (H1 + 4.95) / 2, z: -5.35 }); k.add(cyl(0.1, 0.13, 0.32, 16), C.ink, 'paint', { x, y: 4.85, z: -5.38, rx: 0.36 }); k.add(cyl(0.1, 0.1, 0.02, 14), '#ffe6b0', 'hot', { x, y: 4.7, z: -5.45, rx: 0.36 }); } k.add(cyl(0.02, 0.02, H1 - 4.8, 6), C.ink, 'satin', { x: -6.3, y: (H1 + 4.8) / 2, z: -3.9 }); k.add(cyl(0.12, 0.17, 0.4, 16), C.ink, 'paint', { x: -6.3, y: 4.72, z: -3.94, rx: 0.75, order: 'YXZ' }); k.add(cyl(0.14, 0.14, 0.02, 16), '#ffe6b0', 'hot', { x: -6.36, y: 4.58, z: -4.08, rx: 0.75 });
    k.at({ x: SPOT.van[0], z: SPOT.van[2], ry: -0.62 }, (q) => { for (const s of [-1, 1]) for (let i = 0; i < 8; i++) q.add(quad(0.11, 0.8), '#e8d8ae', 'matte', { rx: -HALF, x: s * 1.75, z: -2.8 + i * 0.8, y: 0.006, ao: 0 }); for (let i = 0; i < 5; i++) q.add(quad(0.7, 0.11), '#e8d8ae', 'matte', { rx: -HALF, x: -1.4 + i * 0.7, z: -3.2, y: 0.006, ao: 0 }); for (let i = 0; i < 9; i++) q.add(quad(0.12, 0.62), i % 2 ? C.gold : '#d8a22c', 'matte', { rx: -HALF, rz: 0.7, x: -1.4 + i * 0.35, z: 3.4, y: 0.006, ao: 0 }); });
  }, { cast: false });
  // 带图案的平面：地毯、蓝图、入案墙刻度、照片板
  const [lx, , lz] = SPOT.lounge; yield; flatTex(new THREE.PlaneGeometry(4.7, 4.7, 16, 16), rugTex(), { x: lx + 0.1, y: 0.012, z: lz, rx: -HALF }, { roughness: 1, transparent: true, alphaTest: 0.5 }); flatTex(new THREE.PlaneGeometry(1.25, 0.84, 4, 3), planTex(), { x: SPOT.plan[0] - 0.02, y: 0.911, z: SPOT.plan[2] + 0.06, rx: -HALF, ry: 0.28 });
  const chart = textTex(512, 512, (c, w, h) => { c.fillStyle = '#f3e4c0'; c.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { const y = h - 40 - i * 60, F = { font: '"Barlow Condensed",Arial', weight: 700 }; c.fillStyle = i % 2 ? '#2a1d1a' : '#ef4a2a'; c.fillRect(0, y - 2, w, i % 2 ? 4 : 7); for (let j = 1; j < 4; j++) { c.fillStyle = 'rgba(42,29,26,.5)'; c.fillRect(0, y - j * 15, 26, 2); c.fillRect(w - 26, y - j * 15, 26, 2); } fitText(c, String(100 + i * 15), 58, y - 22, 80, 34, F); fitText(c, String(100 + i * 15), w - 58, y - 22, 80, 34, F); } });
  const [mx] = SPOT.mug; flatTex(new THREE.PlaneGeometry(2.7, 2.7, 8, 8), chart, { x: mx, y: 1.78, z: -ROOM.z + 0.16 }); yield* part((k) => { k.add(box(2.98, 2.98, 0.12, 0.02), C.ink, 'satin', { x: mx, y: 1.78, z: -ROOM.z + 0.09 }); for (const s of [-1, 1]) { k.add(box(3.0, 0.07, 0.08, 0.015), BRASS, 'brass', { x: mx, y: 1.78 + s * 1.4, z: -ROOM.z + 0.16 }); k.add(box(0.07, 2.86, 0.08, 0.015), BRASS, 'brass', { x: mx + s * 1.4, y: 1.78, z: -ROOM.z + 0.16 }); } }, { cast: false });
  const board = yield* streetBoard(flatTex, part);
  // 灯泡光晕：只给镜头里常出现的几盏
  const halo = [[-6.15, 3.45, 3.4, 1.5], [1.05, 4.36, 0.1, 1.5], [3.9, 4.36, 2.9, 1.5], [6.9, 3.86, 2.9, 1.5], [-8.95, 1.85, 5.75, 2.0], [-8.75, 1.35, JUKE[1], 2.2, 0.2]].map(([x, y, z, s, b = 0.34]) => { const q = glow('#ffab55', s, b); q.position.set(x, y, z); g.add(q); return q; });
  room.rf.hide.push(...halo);
  shade0(); return { group: g, trophySlots, board, room, off: () => engine.onQuality.delete(shade0) };
}
/** 未获得的镇馆之宝用的剪影材质 */
export const shadowMat = () => mat('#0d3937', { rough: 1 });
