// 楼房的表皮：招牌 + 窗内景的图集，以及带砖缝、木披叠板、瓦片、瓦楞铁等细节的材质。
// 普通零件的 uv.x 写成 4 + 层号（见 detail.js 的 D），着色器据此按物体坐标平铺细节；招牌和窗的 uv 落在 0~1，照常取图集。
import * as THREE from 'three';
import { ToyMaterial, textTex, fitText } from './materials.js';
import { toyTier } from './toyShader.js';
import { DETAIL_GLSL, TILE, detailTex } from './detail.js';
import { makeRng } from '../core/util.js';
import { EN, L } from '../i18n.js';

export const AW = 2048, AH = 1024, HW = 336, HH = 84, VW = 84, VH = 360, HY = 24, VY = 640;
const INKS = [['#dd3f20', '#ffe9b8'], ['#ffc23d', '#8a2413'], ['#1f7a74', '#fff0cc'], ['#fbeed0', '#d5391c'], ['#8a2f3c', '#ffd3a8'], ['#33303c', '#ffa24a'], ['#f08a2c', '#fff4d6'], ['#2f5a7a', '#ffe08a']];
/** 店招按语言换：英文横招牌缩字，竖招牌整串转九十度 */
export const HS = L(['老王面馆', '聚宝典当', '福记金店', '便民超市', '好运彩票', '老李修车', '街角咖啡', '通宵录像厅', '夜宵大排档', '海鲜酒家', '金鱼茶餐厅', '旧书店', '远洋仓储', '第三码头', '老张农机', '星光旅馆', '洗衣店', '钟表眼镜', '丰收粮仓', '开心游戏厅', '平安五金'],
  ['WANG NOODLES', 'PAWN SHOP', 'LUCKY GOLD', 'MINI MART', 'LOTTERY', 'LEE AUTO', 'CORNER CAFE', 'VIDEO CLUB', 'NIGHT GRILL', 'SEAFOOD', 'GOLDFISH DINER', 'OLD BOOKS', 'OCEAN STORAGE', 'PIER 3', 'FARM TOOLS', 'STAR MOTEL', 'LAUNDRY', 'CLOCKS & SPECS', 'GRAIN DEPOT', 'ARCADE', 'HARDWARE']);
export const VS = L(['酒楼', '旅馆', '当铺', '桑拿', '烧烤', '药房', '麻将', '金行', '舞厅', '火锅', '照相', '茶馆'], ['BAR', 'HOTEL', 'PAWN', 'SAUNA', 'BBQ', 'PHARMACY', 'MAHJONG', 'GOLD', 'DANCE', 'HOT POT', 'PHOTO', 'TEA']);
/** 图集格子 [x, y, w, h]：WIN 亮窗 / 暗窗各 8 种，SHOP 橱窗 8 种，SHUT 卷帘门 2 种，POST 海报 8 种 */
export const CELL = {
  lit: (i) => [1024 + (i & 7) * 128, 0, 128, 160], dark: (i) => [1024 + (i & 7) * 128, 160, 128, 160],
  shop: (i) => [1024 + (i & 3) * 256, 320 + ((i >> 2) & 1) * 192, 256, 192], shut: (i) => [1024 + (i & 1) * 256, 704, 256, 192], post: (i) => [1536 + (i & 7) * 64, 704, 64, 96],
};
const SIL = '#5b3423';
/** 剪影人：头 + 肩 */
const person = (g, x, y, s, c = SIL) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, 9 * s, 0, 7); g.fill(); g.beginPath(); g.ellipse(x, y + 34 * s, 17 * s, 25 * s, 0, 0, 7); g.fill(); };
function windowCell(g, x, y, w, h, i, lit, r) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y);
  const q = lit ? g.createRadialGradient(w * 0.5, h * 0.26, 4, w * 0.5, h * 0.4, h * 0.95) : g.createLinearGradient(0, 0, w * 0.5, h);
  if (lit) { q.addColorStop(0, '#fffbe9'); q.addColorStop(0.5, '#ffe2ac'); q.addColorStop(1, '#c98a52'); } else { q.addColorStop(0, '#b9d3d2'); q.addColorStop(0.42, '#6f8f93'); q.addColorStop(1, '#3d565c'); }
  g.fillStyle = q; g.fillRect(0, 0, w, h);
  if (lit) { // 屋里：吊灯、书架、挂画、剪影
    if (i % 3 === 0) { g.fillStyle = '#9a6238'; for (let k = 0; k < 3; k++) g.fillRect(12, 70 + k * 26, 46, 5); g.fillStyle = '#b8763e'; for (let k = 0; k < 14; k++) g.fillRect(14 + (k % 7) * 6, 52 + Math.floor(k / 7) * 26 + r() * 4, 4, 16); }
    if (i % 3 === 1) { g.fillStyle = '#a86b3e'; g.fillRect(74, 34, 34, 26); g.fillStyle = '#ffeec4'; g.fillRect(78, 38, 26, 18); }
    g.fillStyle = '#fffdf0'; g.beginPath(); g.moveTo(w / 2 - 14, 34); g.lineTo(w / 2 + 14, 34); g.lineTo(w / 2 + 7, 20); g.lineTo(w / 2 - 7, 20); g.fill(); g.fillStyle = SIL; g.fillRect(w / 2 - 1, 0, 2, 20);
    if (i === 1) person(g, 48, 84, 1.25); if (i === 4) { person(g, 40, 88, 1.1); person(g, 84, 80, 1.25); } if (i === 6) { g.fillStyle = '#7a9a4a'; for (let k = 0; k < 9; k++) { g.beginPath(); g.ellipse(90 + Math.cos(k) * 14, 112 - (k % 4) * 9, 9, 5, k, 0, 7); g.fill(); } g.fillStyle = '#a84a2c'; g.fillRect(80, 126, 22, 22); }
    if (i === 3) { g.fillStyle = '#ffffff'; g.globalAlpha = 0.5; g.fillRect(64, 88, 40, 26); g.globalAlpha = 1; g.fillStyle = SIL; g.fillRect(60, 114, 48, 5); }
  } else { g.fillStyle = 'rgba(235,250,244,.32)'; g.beginPath(); g.moveTo(18, h); g.lineTo(74, 0); g.lineTo(98, 0); g.lineTo(42, h); g.fill(); }
  // 窗帘 / 百叶：亮窗透光，暗窗发灰
  const cur = lit ? ['#f0a45c', '#e07a4a', '#f3cf8c', '#d98a54'] : ['#c9c3b0', '#9aa39c', '#d8cba8', '#a8988a'], c = cur[i & 3];
  if (i % 4 !== 2) for (const s of [0, 1]) { const cw = [30, 22, 0, 44][i & 3]; for (let k = 0; k < cw; k += 6) { g.fillStyle = c; g.fillRect(s ? w - k - 6 : k, 0, 6, h); g.fillStyle = 'rgba(60,24,12,.28)'; g.fillRect(s ? w - k - 6 : k + 4, 0, 2, h); } }
  else { const n = i === 2 ? 11 : 6; for (let k = 0; k < n; k++) { g.fillStyle = c; g.fillRect(0, k * 9, w, 7); g.fillStyle = 'rgba(60,30,16,.35)'; g.fillRect(0, k * 9 + 7, w, 2); } }
  // 窗棂
  g.fillStyle = lit ? '#5a3524' : '#d9cfb6'; g.fillRect(w / 2 - 3, 0, 6, h); if (i & 1) g.fillRect(0, h * 0.36, w, 5); g.strokeStyle = lit ? 'rgba(70,34,20,.8)' : 'rgba(24,30,32,.8)'; g.lineWidth = 7; g.strokeRect(0, 0, w, h); g.restore();
}
/** 橱窗内景：暖灯下的货架、模特、烧腊、电视墙、酒瓶、洗衣机、书架、卡座 */
function shopCell(g, x, y, w, h, i, r) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y);
  const q = g.createLinearGradient(0, 0, 0, h), wall = ['#f3c480', '#f0b878', '#f7cf90', '#a9c7bd', '#e3a067', '#cfe0d2', '#e8b678', '#f2b374'][i]; q.addColorStop(0, '#fff3d4'); q.addColorStop(0.3, wall); q.addColorStop(1, '#8a5232'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.fillStyle = '#7a4a30'; g.beginPath(); g.moveTo(0, h); g.lineTo(30, h - 34); g.lineTo(w - 30, h - 34); g.lineTo(w, h); g.fill();
  const C = ['#d8452a', '#1f7f78', '#ffc23d', '#f6e6c4', '#a8542c', '#4f8a5a'], pick = () => C[Math.floor(r() * C.length)], shelf = (x0, x1, ys, hh) => { for (const y0 of ys) { g.fillStyle = '#6a3c26'; g.fillRect(x0, y0, x1 - x0, 5); for (let a = x0 + 4; a < x1 - 10;) { const b = 7 + r() * 12, c = hh * (0.5 + r() * 0.5); g.fillStyle = pick(); g.fillRect(a, y0 - c, b, c); g.fillStyle = 'rgba(255,240,200,.4)'; g.fillRect(a + 1, y0 - c + 2, 2, c - 4); a += b + 2; } } };
  if (i === 0) shelf(14, w - 14, [62, 104, 146], 30);
  if (i === 1) for (const [a, c] of [[56, '#c8412a'], [128, '#1f7a74'], [200, '#f6e6c4']]) { g.fillStyle = c; g.beginPath(); g.moveTo(a - 24, 60); g.lineTo(a + 24, 60); g.lineTo(a + 15, 96); g.lineTo(a + 30, 150); g.lineTo(a - 30, 150); g.lineTo(a - 15, 96); g.fill(); g.fillStyle = '#e8c49a'; g.beginPath(); g.ellipse(a, 42, 9, 12, 0, 0, 7); g.fill(); g.fillStyle = '#5a3524'; g.fillRect(a - 2, 150, 4, 26); }
  if (i === 2) { g.fillStyle = '#5a3524'; g.fillRect(0, 34, w, 4); for (let k = 0; k < 8; k++) { const a = 22 + k * 30; g.fillStyle = '#5a3524'; g.fillRect(a, 38, 2, 10); g.fillStyle = k & 1 ? '#b8421f' : '#d1702c'; g.beginPath(); g.ellipse(a + 1, 72, 9, 24, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(255,220,150,.5)'; g.fillRect(a - 3, 58, 2, 24); } g.fillStyle = '#e9dcc0'; g.fillRect(0, 128, w, 26); person(g, 186, 76, 1.3, '#f3e8d0'); g.fillStyle = '#fff'; g.fillRect(174, 54, 24, 12); }
  if (i === 3) for (let k = 0; k < 6; k++) { const a = 20 + (k % 3) * 76, b = 30 + Math.floor(k / 3) * 66; g.fillStyle = '#33272a'; g.fillRect(a, b, 64, 54); const z = g.createLinearGradient(a, b, a + 60, b + 50); z.addColorStop(0, '#bff0e2'); z.addColorStop(1, ['#3f9a92', '#e8a03c', '#d85a3a'][k % 3]); g.fillStyle = z; g.fillRect(a + 5, b + 5, 44, 42); }
  if (i === 4) { shelf(20, w - 20, [54, 90], 26); g.fillStyle = '#5a2f20'; g.fillRect(0, 128, w, 64); g.fillStyle = '#ffc878'; g.fillRect(0, 126, w, 4); person(g, 70, 84, 1.4); person(g, 164, 88, 1.3); }
  if (i === 5) for (let k = 0; k < 4; k++) { const a = 10 + k * 61; g.fillStyle = '#f4f1e2'; g.fillRect(a, 86, 54, 82); g.fillStyle = '#4b7a80'; g.beginPath(); g.arc(a + 27, 130, 19, 0, 7); g.fill(); g.strokeStyle = '#b8c4bc'; g.lineWidth = 5; g.stroke(); g.fillStyle = pick(); g.beginPath(); g.arc(a + 25, 136, 10, 0, 7); g.fill(); }
  if (i === 6) { shelf(8, 120, [48, 82, 116, 150], 26); shelf(150, w - 8, [48, 82, 116, 150], 26); person(g, 134, 82, 1.5); }
  if (i === 7) { for (const a of [62, 192]) { g.fillStyle = '#fff6da'; g.beginPath(); g.moveTo(a - 20, 58); g.lineTo(a + 20, 58); g.lineTo(a + 8, 40); g.lineTo(a - 8, 40); g.fill(); g.fillStyle = SIL; g.fillRect(a - 1, 0, 2, 40); person(g, a - 30, 96, 1.2); person(g, a + 32, 94, 1.2); g.fillStyle = '#c8412a'; g.fillRect(a - 58, 118, 22, 54); g.fillRect(a + 38, 118, 22, 54); g.fillStyle = '#f0dcb0'; g.fillRect(a - 26, 130, 54, 7); g.fillStyle = SIL; g.fillRect(a - 3, 137, 6, 40); } }
  for (let k = 0; k < 3; k++) { const a = 40 + k * 88, z = g.createRadialGradient(a, 8, 2, a, 8, 46); z.addColorStop(0, 'rgba(255,252,232,.95)'); z.addColorStop(1, 'rgba(255,240,200,0)'); g.fillStyle = z; g.fillRect(a - 46, 0, 92, 54); }
  g.fillStyle = 'rgba(255,255,240,.13)'; g.beginPath(); g.moveTo(30, h); g.lineTo(110, 0); g.lineTo(150, 0); g.lineTo(70, h); g.fill(); g.strokeStyle = 'rgba(48,24,18,.9)'; g.lineWidth = 6; g.strokeRect(0, 0, w, h); g.restore();
}
function drawAtlas(g) {
  const r = makeRng(5); g.fillStyle = '#fff'; g.fillRect(0, 0, AW, AH);
  const cell = (x, y, cw, ch, i, fn) => { const [a, b] = INKS[(i * 5 + (i >> 2)) % INKS.length]; g.fillStyle = a; g.fillRect(x, y, cw, ch); g.strokeStyle = b; g.lineWidth = 4; g.strokeRect(x + 7, y + 7, cw - 14, ch - 14); fn(b); };
  HS.forEach((t, i) => { const x = (i % 3) * HW, y = HY + Math.floor(i / 3) * HH; cell(x + 2, y + 2, HW - 4, HH - 4, i, (c) => fitText(g, t, x + HW / 2, y + HH / 2 + 3, HW - 44, 58, { color: c, stroke: c, sw: 1.5, spacing: 4 })); });
  VS.forEach((t, i) => { const x = i * VW, y = VY; cell(x + 2, y + 2, VW - 4, VH - 4, i + 3, (c) => { if (EN) { g.save(); g.translate(x + VW / 2, y + VH / 2); g.rotate(Math.PI / 2); fitText(g, t, 0, 3, VH - 40, 62, { color: c, stroke: c, sw: 1, spacing: 3 }); g.restore(); } else [...t].forEach((ch, j) => fitText(g, ch, x + VW / 2, y + VH * (j ? 0.72 : 0.28) + 3, VW - 20, 66, { color: c, stroke: c, sw: 2 })); }); });
  for (let i = 0; i < 8; i++) { windowCell(g, ...CELL.lit(i), i, true, r); windowCell(g, ...CELL.dark(i), i, false, r); shopCell(g, ...CELL.shop(i), i, r); }
  for (let i = 0; i < 2; i++) { const [x, y, w, h] = CELL.shut(i); g.fillStyle = i ? '#a9b0a4' : '#c98a54'; g.fillRect(x, y, w, h); for (let k = 0; k < h; k += 10) { g.fillStyle = 'rgba(30,20,20,.35)'; g.fillRect(x, y + k, w, 2); g.fillStyle = 'rgba(255,250,230,.22)'; g.fillRect(x, y + k + 3, w, 3); } g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); fitText(g, i ? L('出租', 'FOR RENT') : L('今日休息', 'CLOSED'), x + w / 2, y + h * 0.5, w * 0.7, 60, { color: i ? '#c8412a' : '#5a2a1c', stroke: i ? '#f6e6c4' : null, sw: 5 }); g.restore(); }
  for (let i = 0; i < 8; i++) { const [x, y, w, h] = CELL.post(i), [a, b] = INKS[(i * 3 + 1) % 8]; g.fillStyle = a; g.fillRect(x + 1, y + 1, w - 2, h - 2); g.fillStyle = b; if (i % 3 === 0) { g.beginPath(); g.arc(x + w / 2, y + 38, 18, 0, 7); g.fill(); } else if (i % 3 === 1) for (let k = 0; k < 4; k++) g.fillRect(x + 8, y + 10 + k * 13, w - 16, 7); else { g.beginPath(); g.moveTo(x + 8, y + 58); g.lineTo(x + w / 2, y + 12); g.lineTo(x + w - 8, y + 58); g.fill(); } fitText(g, L(['通缉', '招租', '寻猫', '演出', '大减价', '招工', '拳赛', '马戏团'], ['WANTED', 'TO LET', 'LOST CAT', 'LIVE', 'SALE', 'HIRING', 'BOXING', 'CIRCUS'])[i], x + w / 2, y + 80, w - 10, 24, { color: b }); }
}

/** 街景全局参数：uWash 夜里街面灯光往墙上洗的颜色，uCity = (湿润 0~1, 洗墙高度, 0, 0) */
const U = { tDet: { value: null }, uWash: { value: new THREE.Color(0, 0, 0) }, uCity: { value: new THREE.Vector4(0, 5, 0, 0) } };
let mode = 0, mat = null;
const TL = `const float TL[${TILE.length}] = float[${TILE.length}](${TILE.map((v) => v.toFixed(2)).join()});`;
class CityMaterial extends ToyMaterial {
  onBeforeCompile(sh) {
    super.onBeforeCompile(sh); Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCp, vCn;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vCp = position; vCn = normal;');
    const f = [['#include <common>', `#include <common>\nvarying vec3 vCp, vCn; uniform vec3 uWash; uniform vec4 uCity; float cLay = 0.; vec4 cDt = vec4(.5); vec2 cUv = vec2(0.);\n${mode ? DETAIL_GLSL + TL : ''}`],
      ['#include <map_fragment>', 'cLay = max(0., floor(vMapUv.x) - 4.); { vec4 q = texture2D(map, vMapUv); if (vMapUv.x < 1.5) diffuseColor *= q; }'],
      ['#include <alphamap_fragment>', `${mode ? `if (cLay > .5) { vec3 a = abs(vCn); cUv = (a.y > max(a.x, a.z) ? (a.x > a.z ? vCp.zx : vCp.xz) : a.x > a.z ? vCp.zy : vCp.xy) / TL[int(cLay)]; }
        { cDt = det(cUv, cLay); float b = det(cUv * TL[int(cLay)] / vec2(17., 11.), 8.).r; if (cLay > .5) diffuseColor.rgb *= cDt.r * 2. * mix(1., b * 2., .75) * mix(.72, 1., smoothstep(-.2, 2.2, vCp.y)); }` : ''} diffuseColor.rgb *= 1. - .26 * uCity.x;`],
      ['float metalnessFactor = tMetal;', 'float metalnessFactor = tMetal; roughnessFactor = clamp(roughnessFactor * cDt.a * 2. * (1. - .5 * uCity.x), .03, 1.);'],
      ['#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.indirectDiffuse += diffuseColor.rgb * uWash * exp(-vCp.y * vCp.y / (uCity.y * uCity.y)) * (.3 + .7 * max(0., vCn.z));']];
    if (toyTier.hi && mode) f.push(['#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n if (cLay > .5) normal = bumpBy(normal, -vViewPosition, cUv, (cDt.gb * 2. - 1.) * .8 * smoothstep(60., 10., length(vViewPosition)));']);
    let s = sh.fragmentShader; for (const [a, b] of f) { if (!s.includes(a)) console.warn('楼房材质：着色器里找不到', a); s = s.replace(a, b); } sh.fragmentShader = s;
  }
  customProgramCacheKey() { return super.customProgramCacheKey() + 'city' + mode; }
}
/** 中低档镜头远、分辨率低，图集边长减半，显存省四分之三 */
const atlas = () => { const k = look > 1 ? 1 : 0.5, t = textTex(AW * k, AH * k, (g) => { g.save(); g.scale(k, k); drawAtlas(g); g.restore(); }); t.userData.shared = true; t.userData.k = k; return t; };
/** 楼房材质，给 InstancedMesh / 合并网格用 */
export function cityMat() {
  if (!mat) { mat = new CityMaterial({ map: atlas() }); mat.userData.shared = true; }
  return mat;
}
let look = 2;
/** 最近一次 setCityLook 的画质档，楼模据此选精简版 */
export const cityTier = () => look;
/** 进场时设定：T 为 times.js 的一套光，tier 画质档 */
export function setCityLook(T, tier) {
  look = tier ?? 2;
  U.uWash.value.set(T.night ? '#ffbe80' : T.wet ? '#ffd09a' : '#000000').multiplyScalar(T.night ? 0.75 : 0.5); U.uCity.value.set(T.wet ? 1 : 0, T.night ? 5.2 : 4, 0, 0);
  if (mat && mat.map.userData.k !== (look > 1 ? 1 : 0.5)) { const old = mat.map; mat.map = atlas(); old.dispose(); }
  const m = tier ? (tier > 1 ? 2 : 1) : 0; if (m) U.tDet.value = detailTex(m > 1 ? 512 : 256); if (m !== mode) { mode = m; cityMat().needsUpdate = true; }
}
