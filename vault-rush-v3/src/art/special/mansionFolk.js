// 豪宅里的两个人：董事长（睡衣、睡帽、兔子拖鞋、推在脑门上的眼罩）和老管家（燕尾服、三头烛台）。头、上衣和手上脚上的东西有 GPT 定稿（mansionCast.js），没有的用这里的初稿。
//   骨架、走路、挥手都用全游戏那一套（art/characters.js），这里只换衣服和脸：先造一个平民，再把蒙皮几何换成自己拼的。
//   头和上衣挂骨骼 head / chest，眼罩、拖鞋、烛台是单独的网格（下面的 maskGeo slipperGeo candleGeo）。
import * as THREE from 'three';
import { Kit, box, capsule, cachedGeo, cyl, deform, detail, horn, lathe, soft, sphere, torus, tube } from '../kit.js';
import { Loft, Ball, skin, decal, ellipse, pad } from '../sculpt.js';
import { B, HY, INK, CREAM, REST, PI, H, wTorso, legs, arms, torsoSurf, collar, eyes, brush, humanHead } from '../characterKit.js';
import { createCharacter } from '../characters.js';
import { toyMat } from '../materials.js';
import { toyTier } from '../toyShader.js';
import { ingot } from './mansion.js';
import { neighbour, specialBody } from '../neighbours.js';
import { geoOf } from '../gpt/index.js';
import * as FIN from './mansionCast.js';

const hd = { bone: B.head }, h0 = { bone: B.head, ao: 0 }, T = { bone: wTorso }, T0 = { bone: wTorso, ao: 0 }, HP = { bone: B.hips };
const PJ = '#1f6b4c', PJ2 = '#f2d27a', FLESH = '#f2b596', SNOW = '#fdfaf2', COAT = '#23202b', AU = '#ffc23a', PALE = '#ecc7a6';

// ---------------------------------------------------------------- 蒙皮的那一身
const BODY = {
  chairman(k) {
    const own = FIN.hasBoss(), PINK = own ? FIN.SKIN : FLESH; legs(k, { pants: PJ, surf: 'satin', shoeOpt: null, flare: 0.5, r: 0.1, hem: PJ2, bulk: 1.12 });
    k.both((q, s) => { const o = { bone: s > 0 ? B.footL : B.footR }; q.add(soft(0.12, 0.07, 0.22, 0.034, 2), PINK, 'vinyl', { x: 0.122 * s, y: 0.05, z: 0.04, ...o }); for (let i = 0; i < 3; i++) q.add(sphere(0.022, 6, 5), PINK, 'vinyl', { x: 0.122 * s + (i - 1) * 0.036, y: 0.04, z: 0.15, ...o }); }); // 光脚丫
    arms(k, { sleeve: PJ, surf: 'satin', glove: PINK, gloveSurf: 'vinyl', cuff: PJ2, r: 0.086, handSize: 0.95 });
    if (own) { FIN.neck(k, PINK, 0.1); collar(k, PJ2, { r: 0.13, t: 0.045, y: 1.05, surf: 'satin' }); return void FIN.boss(k); }
    const S = torsoSurf({ w: 0.52, d: 0.36, belly: 0.17, waist: 1.08, y0: 0.54 });
    skin(k, S, PJ, 'satin', { na: 26, nv: 13, ...T, zones: [{ a: [-0.022, 0.022], v: [0, 1], c: PJ2 }, { a: [-0.1, 0.1], v: [S.vy(0.7), S.vy(0.79)], c: PINK, s: 'vinyl' }] }); // 肚子把一颗扣子绷开了
    for (const y of [0.63, 0.86, 0.94]) k.add(decal(S, 0.05, S.vy(y), ellipse(0.02, 0.02, 10), { t: 0.01, h: 0.01 }), AU, 'gold', T0);
    k.both((q, s) => { for (const [a, y, w] of [[0.62, 0.74, 0.13], [0.72, 0.93, 0.1]]) { const p = S.at(a * s, S.vy(y), 0.004); ingot(q, w, { x: p.x, y: p.y - w * 0.2, z: p.z - w * 0.12, ry: a * s, bone: B.chest }, AU, 'satin'); } });
    collar(k, PJ2, { r: 0.13, t: 0.045, y: 1.05, surf: 'satin' });
    // 胖圆脸：没戴假牙，嘴瘪着；白眉毛立着，两撇翘胡子
    const M = humanHead(k, PINK, { jaw: -0.02, rx: 0.312, rosy: '#f08a72' }); eyes(k, M, { a: 0.33, el: 0.06, rx: 0.042, ry: 0.05, white: '#fffdf6', iris: '#3a2a22', pupil: 0.7 });
    brush(k, M, 0.36, 0.34, 0.16, 0.055, 0.26, SNOW, { surf: 'fur', t: 0.022 });
    for (const s of [1, -1]) k.add(horn([[0.01 * s, HY - 0.095, 0.3], [0.1 * s, HY - 0.125, 0.292], [0.18 * s, HY - 0.105, 0.25], [0.225 * s, HY - 0.03, 0.225]], 0.04, 0.008, 8, 6), SNOW, 'fur', h0);
    k.add(decal(M, 0, Ball.el(-0.56), ellipse(0.045, 0.012, 10), { t: 0.004 }), '#c9715c', 'satin', h0);
    // 红白条睡帽，帽尖耷拉到一边，绒球跟着弹簧骨头晃
    k.at({ y: HY + 0.1, rx: -0.14 }, () => {
      k.add(torus(0.275, 0.05, 7, 20), CREAM, 'fur', { rx: H, y: 0.04, sy: 0.96, ...hd }); const w = (x, y) => [[y > 0.2 ? B.ear : B.head, 1]];
      const C = new Loft([[0.04, 0.27, 0.265], [0.13, 0.262, 0.255], [0.22, 0.21, 0.2, 0.03, -0.02], [0.3, 0.15, 0.14, 0.1, -0.05], [0.35, 0.09, 0.085, 0.2, -0.08], [0.36, 0.045, 0.045, 0.28, -0.1], [0.361, 0.0005, 0.0005, 0.3, -0.1]]);
      skin(k, C, '#c8303c', 'knit', { na: 18, nv: 12, bone: w, zones: [0.09, 0.19, 0.29].map((y) => ({ v: [C.vy(y), C.vy(y + 0.045)], c: CREAM })) }); k.add(sphere(0.075, 10, 8), SNOW, 'fur', { x: 0.34, y: 0.33, z: -0.1, bone: B.ear });
    });
  },
  butler(k) {
    legs(k, { pants: '#2b2733', surf: 'cloth', flare: 0.02, r: 0.074, bulk: 0.86, shoeOpt: { col: '#17141c', sole: '#0e0c12', dress: true, trim: '#0e0c12' } });
    arms(k, { sleeve: COAT, surf: 'cloth', glove: SNOW, gloveSurf: 'fabric', cuff: SNOW, r: 0.064, handSize: 0.94 });
    const S = torsoSurf({ w: 0.38, d: 0.27, belly: 0, waist: 0.88, y0: 0.56 }), vN = S.vy(0.72);
    skin(k, S, SNOW, 'fabric', { na: 24, nv: 12, ...T }); skin(k, S, '#8c8794', 'cloth', { na: 24, nv: 8, v0: S.vy(0.58), v1: S.vy(0.86), h: 0.007, ...T, zones: [{ a: [-0.12, 0.12], v: [vN, 1], c: null }] }); // 灰马甲
    skin(k, S, COAT, 'cloth', { na: 26, nv: 12, v0: 0.02, v1: S.vy(1.045), h: 0.016, ...T, zones: [{ a: [-0.3, 0.3], v: [0, S.vy(0.8)], c: null }, { a: [-0.42, 0.42], v: [S.vy(0.8), S.vy(0.96)], c: null }, { a: [-0.24, 0.24], v: [S.vy(0.96), 1], c: null }] });
    for (const s of [1, -1]) { k.add(deform(box(0.17, 0.46, 0.03, 0.01), (p) => { p.x *= 0.62 + (p.y + 0.23) * 0.85; p.z -= (0.23 - p.y) * 0.16; }), COAT, 'cloth', { x: 0.09 * s, y: 0.42, z: -0.15, rx: -0.05, ...HP }); k.add(sphere(0.014, 6, 5), AU, 'gold', { x: 0.075 * s, y: 0.65, z: -0.165, ...HP }); k.add(sphere(0.013, 6, 5), AU, 'gold', { x: 0.09 * s, y: 0.74, z: 0.147, bone: B.chest }); } // 燕尾
    collar(k, SNOW, { r: 0.1, t: 0.032, y: 1.06 }); for (const s of [1, -1]) k.add(deform(soft(0.095, 0.075, 0.035, 0.015, 2), (p) => { p.y *= 0.55 + Math.abs(p.x * s + 0.047) * 6; }), '#17141c', 'satin', { x: 0.053 * s, y: 1.02, z: 0.135, rx: -0.2, ...T0 }); k.add(sphere(0.02, 8, 6), '#17141c', 'satin', { y: 1.02, z: 0.15, ...T0 });
    if (FIN.hasButler()) { FIN.neck(k, FIN.PALE, 0.07); return void FIN.butler(k); }
    // 长脸，眼皮耷拉，下巴抬着；头顶光光的，两边各一撮白毛
    const M = humanHead(k, PALE, { jaw: 0.2, rx: 0.252, rosy: '#dba48a' }); eyes(k, M, { a: 0.36, el: 0.06, rx: 0.042, ry: 0.05, white: '#fffdf6', iris: '#5a6470', pupil: 0.6, lid: '#caa084' });
    k.both((q, s) => { q.add(decal(M, 0.37 * s, Ball.el(0.15), pad(0.1, 0.05, 0.02), { t: 0.016, dome: 0.008, rot: 0.1 * s }), PALE, 'vinyl', { bone: B.eyes, ao: 0, k: 0.92 }); for (const [x, y, z, r] of [[0.255, 0.06, 0, 0.075], [0.285, 0.1, -0.05, 0.06], [0.25, 0.0, -0.09, 0.075]]) q.add(sphere(r, 8, 6), SNOW, 'fur', { x: x * s, y: HY + y, z, ...hd }); });
    brush(k, M, 0.38, 0.42, 0.13, 0.034, -0.12, SNOW, { surf: 'fur', t: 0.014 }); k.add(deform(capsule(0.032, 0.09, 3, 8), (p) => { p.z += (0.06 - p.y) * 0.12; }), PALE, 'vinyl', { y: HY - 0.03, z: 0.29, ...h0 }); k.add(decal(M, 0, Ball.el(-0.52), ellipse(0.05, 0.008, 10), { t: 0.003 }), '#a86a54', 'satin', h0);
  },
};
/** 手机上少几面，投影一律用粗的（和 characterParts.js 的三档同一个意思） */
const LOD = [{ e: 0.012, k: 0.7, lite: 2 }, { e: 0.007, k: 0.85, lite: 1 }, { e: 0, k: 1, lite: 0 }], built = new Map();
function bodyGeo(kind) {
  const q = toyTier.lod >= 1 ? 2 : toyTier.lod > 0.6 ? 1 : 0, id = kind + q;
  if (neighbour(kind)) return specialBody(kind, q); let g = built.get(id);
  if (!g) { const k = new Kit({ ao: 0.22 }); k.si = []; k.sw = []; Object.assign(detail, LOD[q]); try { BODY[kind](k); } finally { Object.assign(detail, { e: 0, k: 1, lite: 0 }); } built.set(id, (g = k.geometry())); } return g.clone();
}

// ---------------------------------------------------------------- 挂在骨头上的几件（普通网格，跟着合批走）
/** 绸眼罩，原点在脑门上：绕 x 转下来就盖住眼睛 */
export const maskGeo = () => neighbour('chairman') ? geoOf('folk_cast_chairman', 'nmask') : cachedGeo('mf_mask', (k) => { if (FIN.mask(k)) return; for (const s of [1, -1]) k.add(deform(soft(0.2, 0.115, 0.04, 0.02, 2), (p) => { p.z -= p.x * p.x * 1.6; }), '#6a2a86', 'satin', { x: 0.1 * s, z: 0.31, ry: 0.32 * s }); k.add(torus(0.315, 0.014, 4, 22), AU, 'satin', { rx: H, sy: 0.93 }); });
/** 兔子拖鞋，原点在脚底：长耳朵往后倒，红鼻头。飞出去也是它 */
export const slipperGeo = (side = 1) => neighbour('chairman') ? geoOf('folk_cast_chairman', 'nslipper') : cachedGeo('mf_slipper' + side, (k) => {
  if (FIN.slipper(k, side)) return;
  k.add(soft(0.19, 0.05, 0.36, 0.024, 2), '#e8a6b4', 'rubber', { y: 0.025, z: 0.05 }); k.add(new THREE.SphereGeometry(0.115, 12, 8), SNOW, 'fur', { y: 0.075, z: 0.13, sy: 0.8, sz: 1.05 }); k.add(torus(0.075, 0.032, 6, 14), SNOW, 'fur', { y: 0.09, z: -0.02, rx: H, sy: 1.2 });
  for (const s of [1, -1]) { k.add(capsule(0.03, 0.15, 3, 7), SNOW, 'fur', { x: 0.05 * s, y: 0.2, z: 0.09, rx: -0.5, rz: -0.25 * s }); k.add(capsule(0.014, 0.11, 2, 6), '#ff9eac', 'velvet', { x: 0.052 * s, y: 0.205, z: 0.112, rx: -0.5, rz: -0.25 * s, ao: 0 }); k.add(sphere(0.016, 7, 5), INK, 'gloss', { x: 0.045 * s, y: 0.125, z: 0.225, ao: 0 }); } k.add(sphere(0.02, 7, 5), '#e8455a', 'gloss', { y: 0.09, z: 0.25, ao: 0 });
});
/** 三头烛台，原点在手心 */
export const candleGeo = () => cachedGeo('mf_candle', (k) => {
  if (FIN.candle(k)) return;
  k.add(cyl(0.08, 0.1, 0.03, 12, 0.006), AU, 'gold', { y: -0.09 }); k.add(lathe([[0.024, -0.08], [0.018, 0.0], [0.03, 0.07], [0.016, 0.14], [0.022, 0.2]], 8, 0), AU, 'gold'); k.add(tube([[-0.16, 0.24, 0], [-0.12, 0.15, 0], [0, 0.17, 0], [0.12, 0.15, 0], [0.16, 0.24, 0]], 0.014, 12, 5), AU, 'gold');
  for (const [x, y] of [[-0.16, 0.25], [0, 0.22], [0.16, 0.25]]) { k.add(cyl(0.034, 0.024, 0.02, 8, 0), AU, 'gold', { x, y }); k.add(cyl(0.02, 0.02, 0.11, 7, 0), CREAM, 'satin', { x, y: y + 0.06 }); k.add(sphere(0.022, 6, 5), '#ffd070', 'glow', { x, y: y + 0.145, sy: 1.8, ao: 0 }); }
});
/** 睡着时一张一合的嘴 */
export const mouthGeo = () => neighbour('chairman') ? geoOf('folk_cast_chairman', 'nmouth') : cachedGeo('mf_mouth', (k) => { k.add(sphere(0.045, 10, 7), '#6a2418', 'satin', { sz: 0.35, ao: 0 }); k.add(sphere(0.026, 8, 5), '#e8705a', 'satin', { y: -0.018, z: 0.008, sz: 0.4, sy: 0.6, ao: 0 }); });

const hang = (bone, geo, x, y, z) => { const m = new THREE.Mesh(geo, toyMat); m.castShadow = true; m.position.set(x, y, z); bone.add(m); return m; };
/** 平民的骨架换上自己的一身。外面多套一层 tilt：躺下、坐起来、单脚跳都动它，保安那套照旧只管外层的位置和朝向 */
function dress(kind, scale) {
  const ch = createCharacter({ kind: 'civ' }), old = ch.mesh.geometry, g = bodyGeo(kind); ch.mesh.geometry = g; ch.mesh.traverse((o) => { if (o !== ch.mesh && o.geometry === old) o.geometry = g; }); g.addEventListener('dispose', () => ch.mesh.skeleton.dispose());
  ch.body.scale.set(...scale); const root = new THREE.Group(), tilt = new THREE.Group(); root.add(tilt); tilt.add(ch.root); root.name = kind; return { ch, root, tilt, bones: ch.mesh.skeleton.bones };
}

/** 他平躺在床上时鼻尖的高度 */
export const noseY = () => (FIN.hasBoss() ? FIN.HEAD.nose : 1.17);
/** 胯离地多高：躺着、坐着都绕它转 */
export const HIP = 0.57;
/**
 * 董事长。除了平常那套 { root, mesh, anchors, animate }，还有
 *   rx 身子放平几成（π/2 躺着，0 立着）· turn 自己绕身子的长轴转 · at {x,y,z} 胯在哪（相对 root）· pose 摆姿势 · hop 单脚跳
 *   mask 眼罩拉下来几成 · gape 嘴张多大 · slip[0|1] 两只拖鞋（藏起来就是光脚）
 */
export function makeChairman() {
  const { ch, root, tilt, bones } = dress('chairman', [1.02, 1.0, 1.02]), ball = FIN.hasBoss() ? FIN.HEAD.ball : [0, 0.31, 0], lips = FIN.hasBoss() ? FIN.HEAD.mouth : [0, 0.31 - 0.165, 0.285], foot = (n, s) => hang(bones[n], slipperGeo(s), 0.007 * s, -REST[n][1] + 0.002, 0.01);
  const mask = hang(bones[B.head], maskGeo(), ...ball), mouth = hang(bones[B.head], mouthGeo(), ...lips), slip = [foot(B.footL, 1), foot(B.footR, -1)]; mouth.castShadow = false;
  if (neighbour('chairman')) for (const part of [mask, ...slip]) part.castShadow = false;
  const me = { ...ch, root, tilt, bones, slip, rx: 0, turn: 0, at: { x: 0, y: HIP, z: 0 }, pose: null, hop: 0, mask: 0, gape: 0, shut: false, height: 1.72,
    animate(dt, st) {
      ch.animate(dt, me.pose ? { ...st, pose: me.pose, sit: false } : st); tilt.position.set(me.at.x, me.at.y, me.at.z); tilt.rotation.x = me.rx; ch.root.rotation.y = me.turn; ch.root.position.y = -HIP + me.hop * Math.abs(Math.sin(st.t || 0)) * 0.14;
      mask.rotation.x = -0.52 + me.mask * 0.56; mouth.visible = me.gape > 0.02; mouth.scale.set(0.8 + me.gape * 0.3, Math.max(0.05, me.gape), 1); if (me.shut) bones[B.eyes].scale.y = 0.06;
      if (me.hop) { bones[B.thighR].rotation.x = -1.35 * me.hop; bones[B.shinR].rotation.x = 1.5 * me.hop; }
    } };
  me.animate(0.001, {}); return me;
}
/** 老管家。bow 鞠躬几成 · fear 吓得抱头蹲下 · candle 烛台（一直竖着拿） */
export function makeButler() {
  const { ch, root, tilt, bones } = dress('butler', [1, 1.07, 1]), candle = hang(bones[B.handL], neighbour('butler') ? geoOf('folk_cast_butler', 'nloose') : candleGeo(), 0, -0.05, 0.05), hold = { L: [1.0, 0.16, 1.25, 0], R: [0.1, 0.05, 0.25, 0.6], lean: -0.04, headX: -0.08 };
  if (neighbour('butler')) candle.castShadow = false;
  const me = { ...ch, root, tilt, bones, candle, bow: 0, fear: false, height: 1.82,
    animate(dt, st) {
      const own = !st.stun && !me.fear && (st.action || 'none') === 'none'; hold.lean = -0.04 + me.bow * 0.85; ch.animate(dt, own ? { ...st, pose: hold, rate: 8 } : me.fear ? { ...st, scared: true } : st);
      bones[B.handL].rotation.x = -(bones[B.armL].rotation.x + bones[B.foreL].rotation.x + bones[B.chest].rotation.x + bones[B.hips].rotation.x); // 蜡烛总是朝上
    } };
  me.animate(0.001, {}); return me;
}
