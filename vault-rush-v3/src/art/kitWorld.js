// 口袋道具里摆在场景里的那些：蹦床、铁锤、车顶喇叭、车顶记分牌、炸药、墙上的裂缝和炸开的洞、塔底托盘、捆货绳，
// 还有后四派的：万能地牛、拖斗、双头绞盘、沙袋、真品光圈、红布。
// 全是一张网格（顶点色），进得了全场合批；会动的部分单独一张，挂在 userData 上。正面朝 +Z，单位米。
import * as THREE from 'three';
import { SURF, box, cyl, ring, sphere, torus, tube, taper, extrude, lathe, cachedGeo, cachedMesh, detail } from './kit.js';
import { toyTier } from './toyShader.js';
import { toyMat } from './materials.js';
import { into, model } from './gpt/index.js';
import { drawn, gpt, polish } from './kitGpt.js';

const PI = Math.PI, INK = '#2a1d1a', CREAM = '#fff3d8', RED = '#ef4a2a', GOLD = '#ffc23a', TEAL = '#1f6f6b', STEEL = '#9db0b4', DARK = '#46565a', WOOD = '#a9683c', WOOD2 = '#8a4e2c', ORANGE = '#f2812a';
const lod = () => (toyTier.hi ? 2 : toyTier.lod < 0.6 ? 0 : 1);
const part = (key, build, o) => cachedMesh('kw_' + key + lod(), (k) => { const { e, lite } = detail, l = lod(); detail.e = [0.012, 0.006, 0.002][l]; detail.lite = l < 2 ? 1 : 0; try { build(k); } finally { detail.e = e; detail.lite = lite; } }, o);
const group = (...m) => { const g = new THREE.Group(); g.add(...m); return g; };

/** 蹦床 直径 1.9、高 0.36。userData.cloth 是那块布，压下去 = scale.y 0.2~1.6 */
export function trampoline() {
  const R = 0.95, H = 0.32;
  const frame = part('tramp', (k) => {
    if (gpt(k, 'tramp')) return;
    k.add(torus(R - 0.06, 0.055, 8, 28), RED, 'paint', { y: H, rx: PI / 2 });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2 + 0.26; k.add(cyl(0.032, 0.032, H, 8), STEEL, 'metal', { x: Math.cos(a) * (R - 0.06), y: H / 2, z: Math.sin(a) * (R - 0.06) }); k.add(cyl(0.055, 0.06, 0.03, 10), INK, 'rubber', { x: Math.cos(a) * (R - 0.06), y: 0.015, z: Math.sin(a) * (R - 0.06) }); }
    for (let i = 0; i < 16; i++) { const a = (i / 16) * PI * 2; k.add(box(0.12, 0.014, 0.02, 0), CREAM, 'satin', { x: Math.cos(a) * (R - 0.15), y: H - 0.005, z: Math.sin(a) * (R - 0.15), ry: -a, ao: 0 }); }
  });
  const cloth = part('trampcloth', (k) => { // 中间略凹，两圈色环
    if (gpt(k, 'trampcloth')) return;
    k.add(lathe([[0, -0.05], [0.42, -0.04], [0.8, 0], [0.8, 0.012], [0.42, -0.026], [0, -0.036]], 24, 0.004), '#2b7bb9', 'fabric', { ao: 0.2 });
    k.add(ring(0.62, 0.52, 0.006, 24, 0.001), CREAM, 'fabric', { y: -0.006, ao: 0 }); k.add(cyl(0.16, 0.16, 0.006, 16, 0.001), GOLD, 'fabric', { y: -0.028, ao: 0 });
  });
  cloth.position.y = H; const g = group(frame, cloth); g.userData.cloth = cloth; return g;
}

/** 铁锤 长 0.92。原点在握把末端，锤头在 +Y 那头、横着朝 ±X。userData.head = 锤头中心的高 */
export function hammerProp() {
  const m = part('hammer', (k) => {
    if (gpt(k, 'hammer')) return;
    k.add(cyl(0.024, 0.03, 0.8, 10), WOOD, 'wood', { y: 0.4 }); k.add(cyl(0.034, 0.034, 0.22, 10), RED, 'rubber', { y: 0.12 }); for (let i = 0; i < 4; i++) k.add(ring(0.038, 0.03, 0.014, 10, 0.003), INK, 'rubber', { y: 0.05 + i * 0.05, ao: 0 });
    k.add(box(0.2, 0.17, 0.17, 0.02), DARK, 'metal', { y: 0.83 }); k.both((q, s) => { q.add(cyl(0.085, 0.072, 0.075, 12, 0.012), STEEL, 'metal', { x: 0.135 * s, y: 0.83, rz: (PI / 2) * -s }); }); k.add(box(0.06, 0.02, 0.06, 0.004), GOLD, 'brass', { y: 0.92 });
  });
  const g = group(m); g.userData.head = 0.81; return g;
}

/** 车顶喇叭 0.42×0.36×0.55，底在 y = 0，喇叭口朝 +Z。userData.horn 会抖 */
export function roofHorn() {
  const base = part('hornbase', (k) => { if (gpt(k, 'hornbase')) return; k.add(box(0.3, 0.04, 0.3, 0.01), INK, 'satin', { y: 0.02 }); k.add(cyl(0.03, 0.04, 0.12, 8), STEEL, 'metal', { y: 0.09 }); });
  const horn = part('horn', (k) => {
    if (gpt(k, 'horn')) return;
    k.add(lathe([[0.045, -0.24], [0.055, -0.1], [0.085, 0.05], [0.19, 0.24], [0.21, 0.24], [0.2, 0.27], [0.07, 0.06], [0.03, -0.1], [0.02, -0.24]], 18, 0.004), ORANGE, 'paint', { rx: PI / 2, y: 0.01 });
    k.add(cyl(0.075, 0.085, 0.13, 12), INK, 'satin', { rx: PI / 2, z: -0.28 }); k.add(cyl(0.05, 0.05, 0.02, 10), GOLD, 'glow', { rx: PI / 2, z: 0.04, ao: 0 }); k.add(torus(0.205, 0.014, 6, 20), CREAM, 'paint', { z: 0.255 });
  });
  horn.position.y = 0.2; const g = group(base, horn); g.userData.horn = horn; return g;
}

/** 七段数字，一张薄片。n = 0~9 */
const SEG = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f], AT = [[0, 0.15, 0], [0.085, 0.075, 1], [0.085, -0.075, 1], [0, -0.15, 0], [-0.085, -0.075, 1], [-0.085, 0.075, 1], [0, 0, 0]];
export const scoreDigit = (n) => part('digit' + n, (k) => { if (!gpt(k, 'card')) k.add(box(0.3, 0.44, 0.03, 0.01), INK, 'satin'); AT.forEach(([x, y, v], i) => { if ((SEG[n] >> i) & 1) k.add(box(v ? 0.045 : 0.15, v ? 0.12 : 0.045, 0.014, 0), GOLD, 'lit', { x, y, z: 0.02, ao: 0 }); }); }).geometry;
/** 车顶记分牌 1.2×0.62×0.12，底在 y = 0，字朝 +Z。userData.cards = [十位, 个位]：set(n) 换数字，翻牌 = 转 rotation.x */
export function scoreboard() {
  const fine = drawn('score');
  const body = part('score', (k) => {
    if (gpt(k, 'score')) return;
    k.add(box(1.2, 0.56, 0.08, 0.02), TEAL, 'paint', { y: 0.34 }); k.add(box(1.24, 0.06, 0.12, 0.014), GOLD, 'brass', { y: 0.63 }); k.add(box(1.24, 0.05, 0.12, 0.014), GOLD, 'brass', { y: 0.075 }); k.both((q, s) => q.add(box(0.05, 0.1, 0.1, 0.01), INK, 'satin', { x: 0.45 * s, y: 0.03 }));
    k.at({ x: -0.4, y: 0.35, z: 0.045 }, (q) => { q.add(torus(0.1, 0.014, 6, 16), RED, 'paint'); q.add(sphere(0.05, 10, 8), ORANGE, 'rubber', { y: 0.02, z: 0.03, sz: 0.6 }); for (const x of [-0.06, 0, 0.06]) q.add(box(0.008, 0.13, 0.008, 0), CREAM, 'fabric', { x: x * 0.8, y: -0.09, rz: x * 2, ao: 0 }); });
  });
  const cards = [0, 1].map((i) => { const m = new THREE.Mesh(scoreDigit(0), body.material); m.castShadow = false; m.receiveShadow = true; m.position.set(...(fine ? [i ? 0.235 : -0.225, 0.34, 0.075] : [0.04 + i * 0.34, 0.35, 0.05])); return m; });
  const g = group(body, ...cards); g.userData.cards = cards; g.userData.set = (n) => { n = Math.min(99, n | 0); cards[0].geometry = scoreDigit((n / 10) | 0); cards[1].geometry = scoreDigit(n % 10); }; return g;
}

/** 炸药 0.3×0.34×0.2，底在 y = 0。userData.lamp 一闪一闪的小灯，userData.fuse 引信头的位置 */
export function dynamite() {
  const m = part('dyna', (k) => {
    if (gpt(k, 'dyna')) return;
    for (const x of [-0.095, 0, 0.095]) { k.add(cyl(0.046, 0.046, 0.28, 10), RED, 'paint', { x, y: 0.15, z: x ? 0 : 0.03 }); k.add(cyl(0.047, 0.047, 0.012, 10), CREAM, 'matte', { x, y: 0.292, z: x ? 0 : 0.03 }); }
    k.add(box(0.31, 0.035, 0.14, 0.01), INK, 'rubber', { y: 0.09, z: 0.008 }); k.add(box(0.31, 0.035, 0.14, 0.01), INK, 'rubber', { y: 0.21, z: 0.008 }); k.add(box(0.13, 0.12, 0.04, 0.01), CREAM, 'satin', { y: 0.15, z: 0.09 }); k.add(tube([[0, 0.29, 0.03], [0.02, 0.34, 0.02], [0.08, 0.35, 0]], 0.008, 6, 5), INK, 'fabric');
  });
  const lamp = part('dynalamp', (k) => k.add(sphere(0.024, 8, 6), '#ff5a2a', 'glow')); const fine = drawn('dyna'); lamp.position.set(...(fine ? [0, 0.205, 0.07] : [0, 0.17, 0.118])); lamp.castShadow = false;
  const g = group(m, lamp); g.userData.lamp = lamp; g.userData.fuse = fine ? [0.08, 0.34, -0.05] : [0.08, 0.35, 0]; return g;
}

/** 折线裂纹：一条主缝往两边分叉，薄薄贴在墙上 */
const CRACK = [[[-0.05, -0.5], [0.08, -0.28], [-0.07, -0.05], [0.1, 0.2], [0, 0.5]], [[-0.07, -0.05], [-0.35, 0.08], [-0.5, 0.3], [-0.76, 0.34]], [[0.08, -0.28], [0.36, -0.2], [0.5, -0.34], [0.78, -0.3]], [[0.1, 0.2], [0.34, 0.26], [0.46, 0.44]], [[-0.35, 0.08], [-0.48, -0.12], [-0.6, -0.2]]];
function cracks(k, w, col, surf, z) { for (const L of CRACK) for (let i = 1; i < L.length; i++) { const [x0, y0] = L[i - 1], [x1, y1] = L[i], l = Math.hypot(x1 - x0, y1 - y0), t = w * (1 - (i - 1) / L.length); k.add(box(l + t * 0.6, t, 0.012, 0), col, surf, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z, rz: Math.atan2(y1 - y0, x1 - x0), ao: 0 }); } }
/** 带着炸药时裂缝上亮起的暖光 1.6×1.0，中心在原点，贴着墙面朝 +Z（裂缝本身是 heist/draft.js 的 crack） */
export const crackGlow = () => part('crackglow', (k) => cracks(k, 0.1, '#ffb24a', 'warm', 0.003), { cast: false });
/** 炸开的洞的边：宽 2、墙厚 0.3，盖住两边的断口，中间是空的；原点在地面、墙的正中，顺着 X 开 */
export function holeRim({ h = 1.3, t = 0.34 } = {}) {
  return part('hole' + h.toFixed(2) + t.toFixed(2), (k) => k.both((q, s) => {
    for (let i = 0; i < 6; i++) { const y = (i + 0.5) * (h / 6), w = 0.16 + ((i * 7) % 5) * 0.035; q.add(taper(w, h / 6 + 0.01, t, w * 0.9, t * 0.96, 0.02), i % 2 ? '#c98a5e' : '#b5714a', 'matte', { x: (1.02 - w / 2 + 0.04) * s, y }); }
    q.add(box(0.12, 0.05, t + 0.02, 0.01), CREAM, 'matte', { x: 1.0 * s, y: h });
  }));
}
/** 洞口地上的碎砖 2.2×0.16×1.3 */
export const rubble = () => part('rubble', (k) => { for (let i = 0; i < 16; i++) { const a = i * 2.399, r = 0.25 + ((i * 37) % 11) * 0.075, s = 0.5 + ((i * 13) % 7) * 0.11; k.add(box(0.2 * s, 0.1 * s, 0.13 * s, 0.012), ['#c98a5e', '#b5714a', '#d8b48c'][i % 3], 'matte', { x: Math.cos(a) * r * 1.2, y: 0.045 * s, z: Math.sin(a) * r * 0.7, ry: a * 1.7, rx: ((i % 3) - 1) * 0.3 }); } });

/** 朱漆茶盘，薄金口、深红外壁。原点在盘心接货处，轮子和轴也在同一张网格里 */
export const towerTray = (wheels = false) => part('tea' + +wheels, (k) => {
  k.add(lathe([[0, -.11], [.44, -.11], [.53, -.085], [.59, -.02], [.6, .048], [.55, .05], [.51, .006], [0, .006]], 32, 0), '#bc1623', 'paint');
  k.add(torus(.578, .029, 6, 32), GOLD, 'gold', { y: .048, rx: PI / 2 }); k.add(ring(.51, .465, .012, 28, 0), '#ffa832', 'brass', { y: -.094 });
  k.add(cyl(.49, .49, .012, 32, 0), '#e62c25', 'paint', { y: .01 }); k.add(ring(.36, .345, .006, 24, 0), GOLD, 'gold', { y: .019 });
  if (wheels) for (const z of [-.25, .25]) { k.add(cyl(.035, .035, .76, 8), STEEL, 'metal', { y: -.116, z, rz: PI / 2 }); for (const x of [-.34, .34]) {
    k.add(cyl(.11, .11, .09, 12, 0), DARK, 'rubber', { x, y: -.126, z, rz: PI / 2 }); k.add(cyl(.06, .06, .105, 10, 0), GOLD, 'gold', { x, y: -.126, z, rz: PI / 2 });
  } }
});
/** 捆货绳：包住 1×1×1 单位盒的两道交叉绳，中心在原点；用的人按货的宽高深缩放。userData 无 */
export const bungeeCords = () => part('bungee', (k) => {
  const c = 0.515, w = 0.05; for (const [ry, col] of [[0, ORANGE], [PI / 2, '#ffd23f']]) k.at({ ry }, (q) => { q.add(box(w, 1.03, w * 0.7, 0), col, 'fabric', { z: c }); q.add(box(w, 1.03, w * 0.7, 0), col, 'fabric', { z: -c }); q.add(box(w, w * 0.7, 1.03, 0), col, 'fabric', { y: c }); q.add(box(w, w * 0.7, 1.03, 0), col, 'fabric', { y: -c }); });
  k.add(extrude([[-0.06, -0.04], [0.06, -0.04], [0.06, 0.04], [-0.06, 0.04]], 0.05, 0.01), STEEL, 'metal', { y: 0.1, z: 0.54 });
});

// ---------------------------------------------------------------- 后四派。下面几件是初稿：尺寸、挂点、会动的节点照任务表（gpt/jobs.json 的 tool_jack tool_trailer tool_twin）定死了，样子等 GPT 的
const wheel = (k, r, w, o, col = INK) => k.at(o, (q) => { q.add(cyl(r, r, w, 14, r * 0.12), col, 'rubber', { rz: PI / 2 }); q.add(cyl(r * 0.5, r * 0.5, w + 0.02, 10), GOLD, 'paint', { rz: PI / 2 }); });
/** 万能地牛 0.95×1.25×1.7，叉子朝 +Z，原点在脚底正中。userData：fork 两根叉子（抬起 = position.y 到 .12）、handle 推把（往后压 = rotation.x）、wheels 后轮、lamp 电池上的绿灯。影子只有车架投，省几次绘制 */
export function powerJack() {
  const fine = drawn('jackwheels'), base = part('ejack', (k) => {
    if (gpt(k, 'jack')) return;
    k.add(box(0.8, 0.34, 0.34, 0.06), GOLD, 'paint', { y: 0.27, z: -0.52 }); k.add(box(0.5, 0.26, 0.24, 0.05), DARK, 'satin', { y: 0.55, z: -0.56 }); k.add(box(0.54, 0.05, 0.28, 0.02), CREAM, 'paint', { y: 0.7, z: -0.56 }); // 车架、电池盒
    k.both((q, s) => { q.add(box(0.07, 0.4, 0.07, 0.02), STEEL, 'metal', { x: 0.3 * s, y: 0.5, z: -0.4 }); q.add(cyl(0.06, 0.06, 0.12, 10), INK, 'rubber', { x: 0.27 * s, y: 0.06, z: 0.58, rz: PI / 2 }); });
  });
  const fork = part('ejackfork', (k) => gpt(k, 'jackfork') || k.both((q, s) => { q.add(taper(0.2, 0.05, 1.05, 0.17, 1.05, 0.015), GOLD, 'paint', { x: 0.27 * s, y: 0.1, z: 0.18 }); q.add(box(0.19, 0.052, 0.14, 0.01), RED, 'paint', { x: 0.27 * s, y: 0.101, z: 0.66 }); }));
  const handle = part('ejackbar', (k) => { if (gpt(k, 'jackbar')) return; k.add(box(0.07, 0.86, 0.07, 0.02), DARK, 'metal', { y: 0.42 }); k.add(torus(0.23, 0.032, 6, 14, PI), DARK, 'metal', { y: 0.86, rz: PI }); k.both((q, s) => q.add(cyl(0.042, 0.042, 0.16, 8), RED, 'fabric', { x: 0.23 * s, y: 0.9 })); });
  const wheels = part('ejackwheels', (k) => { if (gpt(k, 'jackwheels')) return; k.add(cyl(0.03, 0.03, 0.66, 8), STEEL, 'metal', { rz: PI / 2 }); k.both((q, s) => wheel(q, 0.13, 0.11, { x: 0.36 * s })); });
  const lamp = part('ejacklamp', (k) => k.both((q, s) => q.add(box(0.08, 0.06, 0.02, 0.004), '#7dff8a', 'glow', { x: 0.1 * s }))); lamp.castShadow = false;
  handle.position.set(0, 0.3, -0.6); handle.rotation.x = -0.2; wheels.position.set(...(fine ? [0, 0.22, -0.495] : [0, 0.13, -0.6])); lamp.position.set(...(fine ? [0, 0.5, -0.757] : [0, 0.56, -0.69])); for (const o of [fork, handle, wheels]) o.castShadow = false; const g = group(base, fork, handle, wheels, lamp); g.userData = { fork, handle, wheels, lamp, wheelR: fine ? 0.21 : 0.13, load: [0, 0.2, 0.35], grip: [0, 1.15, -0.8] }; return g;
}
/** 拖斗：厢 1.9×2.6，拖杆往 +Z 伸到 2.15，厢板中心在原点。userData：gate 后挡板（放下来 = rotation.x 0→−2.1）、wheels 两只轮子、cargo 斗里地板正中、size 可用空间、hitch 挂钩 */
export function trailerProp() {
  const X = 0.86, Z = 1.3, fine = drawn('trailer'), body = part('trailer', (k) => {
    if (gpt(k, 'trailer')) return;
    k.add(box(1.8, 0.09, 2.6, 0.02), WOOD2, 'wood', { y: 0.45 }); k.add(box(0.9, 0.12, 2.4, 0.02), DARK, 'metal', { y: 0.36 });
    k.both((q, s) => { for (let i = 0; i < 3; i++) q.add(box(0.05, 0.19, 2.5, 0.012), i === 1 && s > 0 ? '#d8b384' : i % 2 ? WOOD : '#c08a52', 'wood', { x: X * s, y: 0.6 + i * 0.2 }); q.add(box(0.09, 0.07, 2.62, 0.015), RED, 'paint', { x: X * s, y: 1.12 }); for (const z of [Z - 0.05, -Z + 0.05]) q.add(box(0.12, 0.66, 0.12, 0.02), RED, 'paint', { x: X * s, y: 0.8, z }); });
    for (let i = 0; i < 3; i++) k.add(box(1.7, 0.19, 0.05, 0.012), i % 2 ? WOOD : '#c08a52', 'wood', { y: 0.6 + i * 0.2, z: Z - 0.05 }); k.add(box(1.74, 0.07, 0.09, 0.015), RED, 'paint', { y: 1.12, z: Z - 0.05 });
    k.both((q, s) => { q.add(box(0.08, 0.08, 1.0, 0.02), DARK, 'metal', { x: 0.34 * s, y: 0.42, z: 1.68, ry: -0.36 * s }); q.add(torus(0.44, 0.05, 6, 14, PI), RED, 'paint', { x: 0.9 * s, y: 0.36, z: -0.15, ry: PI / 2 }); }); k.add(sphere(0.09, 10, 8), STEEL, 'metal', { y: 0.45, z: 2.1 });
    k.add(cyl(0.07, 0.07, 0.05, 12), '#ff3a1e', 'glow', { x: 0.8, y: 0.45, z: -Z - 0.03, rx: PI / 2 }); k.add(cyl(0.07, 0.07, 0.05, 12), '#ff9a2a', 'glow', { x: -0.8, y: 0.45, z: -Z - 0.03, rx: PI / 2 }); // 两只尾灯配不成对
  });
  const gate = part('trailergate', (k) => { if (gpt(k, 'gate')) return; for (let i = 0; i < 3; i++) k.add(box(1.62, 0.19, 0.05, 0.012), i % 2 ? '#c08a52' : WOOD, 'wood', { y: 0.12 + i * 0.2 }); k.both((q, s) => q.add(box(0.07, 0.62, 0.07, 0.015), RED, 'paint', { x: 0.6 * s, y: 0.31 })); });
  const wheels = part('trailerwheels', (k) => { if (gpt(k, 'trailerwheels')) return; k.add(cyl(0.04, 0.04, 1.7, 8), STEEL, 'metal', { rz: PI / 2 }); k.both((q, s) => wheel(q, 0.36, 0.2, { x: 0.92 * s })); });
  gate.position.set(0, 0.5, fine ? -Z - 0.05 : -Z - 0.02); wheels.position.set(...(fine ? [0, 0.32, -0.09] : [0, 0.36, -0.15])); const cargo = new THREE.Object3D(); cargo.position.set(0, 0.5, 0); gate.castShadow = wheels.castShadow = false; const g = group(body, gate, wheels, cargo); g.userData = { gate, wheels, cargo, size: { x: 1.62, y: 0.95, z: 2.4 }, hitch: [0, 0.45, 2.1] }; return g;
}
/** 双头绞盘 1.5×0.55×0.5，装在车尾门下，底在 y = 0，贴车那面朝 -Z。userData：drums [左, 右]（绕 x 转）、ends 两根缆绳从哪出来 */
export function twinDrums() {
  const frame = part('twinframe', (k) => { if (gpt(k, 'twin')) return; k.add(box(1.5, 0.07, 0.3, 0.02), DARK, 'metal', { y: 0.05, z: -0.05 }); for (const x of [-0.72, 0, 0.72]) k.add(box(x ? 0.05 : 0.2, 0.44, 0.26, 0.02), DARK, 'metal', { x, y: 0.27 }); k.add(cyl(0.1, 0.1, 0.24, 10), STEEL, 'metal', { y: 0.36, rx: PI / 2 }); k.add(cyl(0.05, 0.05, 0.06, 8), RED, 'paint', { y: 0.52 }); });
  const drums = [1, -1].map((s) => { const m = part('twindrum' + (drawn('drumL') ? s : ''), (k) => { if (gpt(k, s > 0 ? 'drumL' : 'drumR')) return; k.add(cyl(0.15, 0.15, 0.44, 12), STEEL, 'metal', { rz: PI / 2 }); for (let i = 0; i < 5; i++) k.add(torus(0.155, 0.036, 5, 14), '#8b9698', 'metal', { x: -0.14 + i * 0.07, ry: PI / 2 }); for (const x of [-0.23, 0.23]) k.add(cyl(0.24, 0.24, 0.05, 14), GOLD, 'paint', { x, rz: PI / 2 }); }); m.position.set(0.38 * s, 0.28, 0); return m; });
  const g = group(frame, ...drums); g.userData = { drums, ends: [[0.38, 0.28, 0.2], [-0.38, 0.28, 0.2]] }; return g;
}
/** 换货用的小沙袋 0.4×0.25×0.3，底在 y = 0 */
export const sandbag = () => part('sandbag', (k) => { if (gpt(k, 'sandbag')) return; k.add(sphere(0.17, 12, 8), '#d2b37c', 'fabric', { y: 0.11, sx: 1.12, sy: 0.66, sz: 0.86 }); k.add(torus(0.05, 0.018, 5, 10), RED, 'fabric', { y: 0.21, rx: PI / 2 }); k.add(taper(0.05, 0.07, 0.05, 0.13, 0.11, 0.01), '#dcc08d', 'fabric', { y: 0.245 }); });
/** 真品外面那圈慢慢转的金光：直径 1，躺在 XZ 平面上，三处各一个实例 */
export const loupeRing = () => part('louperi', (k) => { k.add(torus(0.5, 0.02, 5, 36), '#ffe08a', 'glow', { rx: PI / 2, ao: 0 }); for (let i = 0; i < 4; i++) k.add(box(0.07, 0.07, 0.07, 0.01), GOLD, 'glow', { x: Math.cos((i * PI) / 2) * 0.5, z: Math.sin((i * PI) / 2) * 0.5, ry: PI / 4 + (i * PI) / 2, rx: PI / 4, ao: 0 }); }, { cast: false });
/** 斗牛的红布 1.0×0.85：5×4 格的面片，正反两面都有，挂点在上边正中，垂在 -Y。顶点每帧由插件改，所以每次给一份新的，不进合批 */
export function capeCloth(nx = 5, ny = 4) {
  const pos = [], nor = [], col = [], pbr = [], idx = [], A = new THREE.Color(RED), Bc = new THREE.Color('#ffb52e'), W = nx + 1;
  for (const f of [1, -1]) for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const c = f > 0 ? A : Bc; pos.push((i / nx - 0.5) * 1.0, -(j / ny) * 0.85, f * 0.004); nor.push(0, 0, f); col.push(c.r, c.g, c.b); pbr.push(0.85, 0, 0); }
  for (const f of [0, 1]) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = f * W * (ny + 1) + j * W + i, b = a + 1, c = a + W, d = c + 1; f ? idx.push(a, b, d, a, d, c) : idx.push(a, d, b, a, c, d); }
  const g = new THREE.BufferGeometry(); for (const [n, a] of [['position', pos], ['normal', nor], ['color', col], ['pbr', pbr]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, 3)); g.setIndex(idx); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -0.4, 0), 1.2);
  const m = new THREE.Mesh(g, toyMat); m.castShadow = true; m.receiveShadow = true; m.userData.solo = true; m.name = 'cape'; m.userData.grid = [nx, ny]; return m;
}

// ---------------------------------------------------------------- 老式吸尘器
/**
 * 外婆那台红色圆筒吸尘器：宽 0.62、深 1、高 0.8，原点在脚底正中，正面朝 +Z。定稿放在 gpt/tool_vacuum.js（有就用），没有时画这份初稿。
 * 返回 { root, can 筒身（吸的时候放大一下）, nozzle 吸嘴（单独拿到手里，绕自己的原点转）, at:{ hose 软管口, rope 拴绳子, brick 吐砖口, nozzle 平时挂哪 } }，at 都是相对 root 的 [x, y, z]
 */
export function vacuumProp() {
  const nozzle = part('vacnozzle', (k) => { if (gpt(k, 'vacnozzle')) return; k.add(cyl(0.032, 0.036, 0.2, 10), INK, 'rubber', { rx: PI / 2, z: -0.04 }); k.add(taper(0.075, 0.14, 0.06, 0.26, 0.04, 0.01), '#dfe6e8', 'chrome', { z: 0.12, rx: PI / 2 }); k.add(box(0.27, 0.035, 0.03, 0.008), INK, 'rubber', { z: 0.2 }); });
  const m = model('tool_vacuum'); if (m?.nodes.can && drawn('vacnozzle')) { const S = (n) => m.sockets[n]?.position.toArray() || AT_VAC[n]; m.nodes.nozzle.removeFromParent(); polish(m); const { can, body } = m.nodes, raw = can.geometry, [, Y, Z] = can.position.toArray(), base = body?.geometry;
    can.geometry = cachedGeo('vaceyes', (k) => { into(k, null, { geo: raw, y: Y, z: Z }); if (base) into(k, null, { geo: base }); k.both((q, s) => q.add(cyl(0.023, 0.023, 0.014, 10, 0), INK, 'gloss', { x: 0.094 * s, y: Y + 0.158, z: Z + 0.447, rx: PI / 2 - 0.22, rz: -0.245 * s, ao: 0 })); }); // 两只旋钮点上黑眼珠，和初稿一样会盯人；底架并进筒身少画一次，原点挪到脚底，鼓起来时轮子不陷进地里
    can.position.set(0, 0, 0); body?.removeFromParent(); shade(m.root, can, nozzle); return { root: m.root, can, nozzle, at: { hose: S('hose'), rope: S('rope'), brick: S('brick'), nozzle: AT_VAC.nozzle } }; }
  const body = part('vacbody', (k) => { // 底架、三只轮子、屁股后面那只布尘袋
    k.add(box(0.34, 0.05, 0.5, 0.02), INK, 'satin', { y: 0.12, z: -0.02 }); k.add(cyl(0.075, 0.075, 0.06, 14), INK, 'rubber', { y: 0.075, z: 0.26, rz: PI / 2 }); k.add(cyl(0.03, 0.03, 0.07, 8), CREAM, 'paint', { y: 0.075, z: 0.26, rz: PI / 2 });
    k.both((q, s) => { q.add(cyl(0.13, 0.13, 0.06, 16), INK, 'rubber', { x: 0.27 * s, y: 0.13, z: -0.16, rz: PI / 2 }); q.add(cyl(0.06, 0.06, 0.07, 10), CREAM, 'paint', { x: 0.275 * s, y: 0.13, z: -0.16, rz: PI / 2 }); });
    k.add(sphere(0.19, 12, 9), '#8d8f92', 'fabric', { y: 0.38, z: -0.33, sx: 0.95, sy: 1.12, sz: 0.86 }); k.add(torus(0.135, 0.022, 6, 16), '#6f7174', 'fabric', { y: 0.36, z: -0.22 }); k.add(box(0.2, 0.11, 0.05, 0.012), INK, 'satin', { y: 0.27, z: -0.475 }); k.add(box(0.15, 0.06, 0.03, 0.006), '#1a1210', 'matte', { y: 0.27, z: -0.49, ao: 0 });
  });
  const can = part('vaccan', (k) => { // 红漆肚子，两道亮铬圈，两只旋钮像眼睛；原点在 (0, .3, -.1)
    k.add(lathe([[0, -0.27], [0.17, -0.25], [0.235, -0.16], [0.245, 0], [0.235, 0.24], [0.17, 0.36], [0, 0.38]], 20, 0.02), RED, 'paint', { rx: PI / 2, y: 0.09 });
    for (const z of [-0.13, 0.21]) k.add(torus(0.238, 0.018, 6, 22), '#dfe6e8', 'chrome', { y: 0.09, z }); k.both((q, s) => { q.add(cyl(0.05, 0.05, 0.035, 12), CREAM, 'gloss', { x: 0.095 * s, y: 0.17, z: 0.345, rx: PI / 2 - 0.35 }); q.add(cyl(0.02, 0.02, 0.012, 8), INK, 'gloss', { x: 0.09 * s, y: 0.175, z: 0.365, rx: PI / 2 - 0.35, ao: 0 }); });
    k.add(cyl(0.055, 0.065, 0.08, 12), '#dfe6e8', 'chrome', { y: 0.08, z: 0.39, rx: PI / 2 }); k.add(tube([[0, 0.32, -0.12], [0, 0.42, -0.06], [0, 0.42, 0.12], [0, 0.32, 0.18]], 0.022, 10, 6), INK, 'rubber'); k.add(cyl(0.03, 0.034, 0.03, 10), GOLD, 'gloss', { x: 0.13, y: 0.29, z: 0.04 });
  });
  can.position.set(0, 0.3, -0.1);
  const root = group(body, can); shade(root, can, nozzle); return { root, can, nozzle, at: AT_VAC };
}
/** 只有筒身投影子：底架、吸嘴那点影子看不出来，省两次绘制 */
const shade = (root, can, nozzle) => { for (const [o, on] of [[root, false], [nozzle, false], [can, true]]) o.traverse((q) => { if (q.isMesh) q.castShadow = on; }); };
const AT_VAC = { hose: [0, 0.4, 0.3], rope: [0, 0.15, 0.45], brick: [0, 0.27, -0.5], nozzle: [0, 0.6, 0.42] };

/** 真空砖：两捆压成一捆厚，外面一层塑料封边。0.34×0.1×0.18，底在 y = 0；给实例池用，一张网格 */
export const vacBrick = () => part('vacbrick', (k) => {
  k.add(box(0.34, 0.088, 0.18, 0.018), '#6cb878', 'gloss', { y: 0.048 }); for (const x of [-0.075, 0.075]) k.add(box(0.05, 0.094, 0.186, 0), '#fff1cf', 'gloss', { x, y: 0.048, ao: 0 });
  k.add(box(0.43, 0.01, 0.255, 0), '#dff4f0', 'glassy', { y: 0.05, ao: 0 }); for (const [x, z, r] of [[-0.13, 0.03, 0.5], [0, -0.02, -0.4], [0.13, 0.035, 0.7]]) k.add(box(0.075, 0.004, 0.012, 0), '#f6fffc', 'glassy', { x, z, y: 0.094, ry: r, ao: 0 });
});

/** 软管和绳子：每帧照两头重算的一张网格，不进合批。hose(a, d, 筒的朝向, 手的朝向, 鼓包走到哪 0~1、没有给 -1)，rope(a, b, 垂多少) */
export function vacuumLines() {
  const N = 14, R = 6, M = 5, Q = 4, nv = (N + 1) * R + (M + 1) * Q, pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), pbr = new Float32Array(nv * 3), idx = [], c = new THREE.Color();
  const skin = (from, rows, ring, tone, surf) => { for (let i = 0; i <= rows; i++) for (let j = 0; j < ring; j++) { const v = from + i * ring + j; c.set(tone(i)).toArray(col, v * 3); pbr.set(SURF[surf], v * 3); if (i < rows) { const a = v, b = from + i * ring + ((j + 1) % ring), d = a + ring, e = b + ring; idx.push(a, d, b, b, d, e); } } };
  skin(0, N, R, (i) => (i % 2 ? '#4a4340' : INK), 'rubber'); skin((N + 1) * R, M, Q, () => '#d9b36a', 'fabric');
  const g = new THREE.BufferGeometry(); for (const [n, a] of [['position', pos], ['normal', nor], ['color', col], ['pbr', pbr]]) g.setAttribute(n, new THREE.BufferAttribute(a, 3)); g.setIndex(idx); g.attributes.position.setUsage(THREE.DynamicDrawUsage); g.attributes.normal.setUsage(THREE.DynamicDrawUsage);
  const m = new THREE.Mesh(g, toyMat); m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true; m.userData.solo = true; m.name = 'vacline';
  const P = Array.from({ length: N + 1 }, () => new THREE.Vector3()), t = new THREE.Vector3(), s = new THREE.Vector3(), u = new THREE.Vector3(), b1 = new THREE.Vector3(), b2 = new THREE.Vector3();
  const wrap = (from, rows, ring, rad) => { for (let i = 0; i <= rows; i++) { t.copy(P[Math.min(rows, i + 1)]).sub(P[Math.max(0, i - 1)]).normalize(); s.set(-t.z, 0, t.x); if (s.lengthSq() < 1e-4) s.set(1, 0, 0); s.normalize(); u.crossVectors(s, t); const r = rad(i); for (let j = 0; j < ring; j++) { const a = (j / ring) * PI * 2, x = Math.cos(a), y = Math.sin(a), k = (from + i * ring + j) * 3; for (let q = 0; q < 3; q++) { const w = s.getComponent(q) * x + u.getComponent(q) * y; nor[k + q] = w; pos[k + q] = P[i].getComponent(q) + w * r; } } } g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true; };
  m.userData.hose = (a, d, ya, yd, lump) => { const l = Math.min(0.55, a.distanceTo(d) * 0.45); b1.set(a.x + Math.sin(ya) * l, a.y + 0.12, a.z + Math.cos(ya) * l); b2.set(d.x - Math.sin(yd) * l, d.y - 0.1, d.z - Math.cos(yd) * l); for (let i = 0; i <= N; i++) { const k = i / N, n = 1 - k; P[i].set(0, 0, 0).addScaledVector(a, n * n * n).addScaledVector(b1, 3 * n * n * k).addScaledVector(b2, 3 * n * k * k).addScaledVector(d, k * k * k); } wrap(0, N, R, (i) => 0.034 + (i % 2 ? 0.004 : 0) + (lump < 0 ? 0 : 0.034 * Math.max(0, 1 - Math.abs(i / N - (1 - lump)) * 5))); };
  m.userData.rope = (a, b, sag) => { for (let i = 0; i <= M; i++) { const k = i / M; P[i].lerpVectors(a, b, k); P[i].y -= Math.sin(k * PI) * sag; } wrap((N + 1) * R, M, Q, () => 0.014); };
  return m;
}
