// 豪宅两位：身体、脸和下巴都在同一张网里。眼罩、兔子拖鞋、三头烛台各自跟着挂点走。
import * as THREE from 'three';
import { capsule, cachedGeo, cyl, deform, lathe, soft, sphere, torus, tube } from '../kit.js';
import { B, INK, CREAM, H } from '../characterKit.js';
import { createCharacter } from '../characters.js';
import { blank, restOf, skinParts } from '../castSkin.js';
import { toyMat } from '../materials.js';
import { neighbour, carriedGeo } from '../neighbours.js';
import { SKIN } from '../../data/tune/skin.js';
import * as FIN from './mansionCast.js';

const AU = '#ffc23a', SNOW = '#fdfaf2', C = SKIN.who.chairman, K = SKIN.who.butler;
// ---------------------------------------------------------------- 挂在骨头上的几件（普通网格，跟着合批走）
/** 绸眼罩，原点在脑门上：绕 x 转下来就盖住眼睛 */
export const maskGeo = () => neighbour('chairman') ? carriedGeo('chairman', 'nmask') : cachedGeo('mf_mask', (k) => { if (FIN.mask(k)) return; for (const s of [1, -1]) k.add(deform(soft(0.2, 0.115, 0.04, 0.02, 2), (p) => { p.z -= p.x * p.x * 1.6; }), '#6a2a86', 'satin', { x: 0.1 * s, z: 0.31, ry: 0.32 * s }); k.add(torus(0.315, 0.014, 4, 22), AU, 'satin', { rx: H, sy: 0.93 }); });
/** 兔子拖鞋，原点在脚底：长耳朵往后倒，红鼻头。飞出去也是它 */
export const slipperGeo = (side = 1) => neighbour('chairman') ? cachedGeo('mf_rabbit', () => {
  const { size, y, z } = C.shoe; return carriedGeo('chairman', 'nslipper').clone().scale(...size).translate(0, y, z);
}) : cachedGeo('mf_slipper' + side, (k) => {
  if (FIN.slipper(k, side)) return;
  k.add(soft(0.19, 0.05, 0.36, 0.024, 2), '#e8a6b4', 'rubber', { y: 0.025, z: 0.05 }); k.add(new THREE.SphereGeometry(0.115, 12, 8), SNOW, 'fur', { y: 0.075, z: 0.13, sy: 0.8, sz: 1.05 }); k.add(torus(0.075, 0.032, 6, 14), SNOW, 'fur', { y: 0.09, z: -0.02, rx: H, sy: 1.2 });
  for (const s of [1, -1]) { k.add(capsule(0.03, 0.15, 3, 7), SNOW, 'fur', { x: 0.05 * s, y: 0.2, z: 0.09, rx: -0.5, rz: -0.25 * s }); k.add(capsule(0.014, 0.11, 2, 6), '#ff9eac', 'velvet', { x: 0.052 * s, y: 0.205, z: 0.112, rx: -0.5, rz: -0.25 * s, ao: 0 }); k.add(sphere(0.016, 7, 5), INK, 'gloss', { x: 0.045 * s, y: 0.125, z: 0.225, ao: 0 }); } k.add(sphere(0.02, 7, 5), '#e8455a', 'gloss', { y: 0.09, z: 0.25, ao: 0 });
});
/** 三头烛台，原点在手心 */
export const candleGeo = () => neighbour('butler') ? cachedGeo('mf_wax', () => carriedGeo('butler').clone().translate(...K.candle)) : cachedGeo('mf_candle', (k) => {
  if (FIN.candle(k)) return;
  k.add(cyl(0.08, 0.1, 0.03, 12, 0.006), AU, 'gold', { y: -0.09 }); k.add(lathe([[0.024, -0.08], [0.018, 0.0], [0.03, 0.07], [0.016, 0.14], [0.022, 0.2]], 8, 0), AU, 'gold'); k.add(tube([[-0.16, 0.24, 0], [-0.12, 0.15, 0], [0, 0.17, 0], [0.12, 0.15, 0], [0.16, 0.24, 0]], 0.014, 12, 5), AU, 'gold');
  for (const [x, y] of [[-0.16, 0.25], [0, 0.22], [0.16, 0.25]]) { k.add(cyl(0.034, 0.024, 0.02, 8, 0), AU, 'gold', { x, y }); k.add(cyl(0.02, 0.02, 0.11, 7, 0), CREAM, 'satin', { x, y: y + 0.06 }); k.add(sphere(0.022, 6, 5), '#ffd070', 'glow', { x, y: y + 0.145, sy: 1.8, ao: 0 }); }
});

const hang = (bone, geo, x, y, z) => { const m = new THREE.Mesh(geo, toyMat); m.position.set(x, y, z); bone.add(m); return m; };
// 眼罩和兔耳还印在原网里。只在造人时收拾自己的副本，避免脱掉一双还有一双。原图、共享几何和投影区间不动。
function nightwear(ch, rest) {
  if (!ch.skin) return;
  const { position: p, color, uv } = ch.mesh.geometry.attributes, { hat, band, ankle, toe, cuff, narrow, heel, bare, hem } = C.trim, skin = new THREE.Color(bare), white = blank(1);
  let i = 0;
  for (const part of skinParts(ch.kind, 'game', undefined, true)) for (let j = 0; j < part.n; j++, i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), col = part.col, red = col[j * 3], green = col[j * 3 + 1], blue = col[j * 3 + 2];
    if (y > hat[0] && z > hat[1] && Math.abs(x) < hat[2] && blue > green) color.setXYZ(i, ...band);
    if (y >= ankle) continue;
    const k = Math.min(1, (ankle - y) / (ankle - toe)), mid = Math.sign(x) * (rest[B.footL][0] + C.shoe.x);
    p.setX(i, x + (mid - x) * k * (1 - narrow)); p.setZ(i, z * (1 - k * (1 - narrow)) + k * heel);
    if (part.id === 'shoes') { uv.setXY(i, ...white); color.setXYZ(i, skin.r, skin.g, skin.b); }
    else if (z > cuff && red > green) { p.setZ(i, cuff); color.setXYZ(i, ...hem); }
  }
}
/** 睡觉、起身绕胯转，保安那边仍然只管最外层的走位。 */
export const HIP = restOf('chairman')[B.hips][1];
export function makeChairman(local = false) {
  const ch = createCharacter({ kind: 'chairman', local }), bones = ch.mesh.skeleton.bones, root = new THREE.Group(), tilt = new THREE.Group(), rest = restOf(ch.kind);
  nightwear(ch, rest); ch.body.scale.setScalar(1); root.name = ch.kind; root.add(tilt); tilt.add(ch.root);
  const mask = hang(bones[B.head], maskGeo(), ...C.mask.at), nose = new THREE.Object3D(); mask.scale.set(...C.mask.size); nose.position.set(...C.bed.nose); bones[B.head].add(nose);
  const slip = [B.footL, B.footR].map((n, i) => { const s = i ? -1 : 1; return hang(bones[n], slipperGeo(s), s * C.shoe.x, -rest[n][1], 0); });
  const me = { ...ch, root, tilt, bones, nose, slip, rx: 0, turn: 0, at: { x: 0, y: HIP, z: 0 }, pose: null, hop: 0, kick: 1, mask: 0, gape: 0, breath: 0, shut: false, height: 1.72,
    animate(dt, st = {}) {
      const free = !st.stun && st.duty !== 'pin', sleep = free && me.shut;
      ch.animate(dt, free && me.pose ? { ...st, pose: me.pose, sit: false, face: sleep ? 'sleep' : st.duty === 'rise' ? 'roar' : st.face } : st);
      tilt.position.set(me.at.x, me.at.y, me.at.z); tilt.rotation.x = me.rx; ch.root.rotation.y = me.turn; ch.root.position.y = -HIP;
      mask.rotation.x = C.mask.up + me.mask * (C.mask.down - C.mask.up);
      bones[B.chest].scale.z = 1 + (sleep ? me.breath * C.bed.belly : 0);
      // 袖口向内转，让两只手搭到肚子上。胳膊的 y 转角每帧由通用动作清零。
      if (sleep) { bones[B.armL].rotation.y = -C.bed.fold; bones[B.armR].rotation.y = C.bed.fold; }
      if (free && (sleep || me.gape)) bones[B.jaw].rotation.x = Math.min(1, me.gape) * C.open;
      if (free && me.hop) {
        const k = me.kick, t = st.elapsed ?? st.t ?? 0; ch.root.position.y += me.hop * Math.abs(Math.sin(t)) * C.hop.lift;
        bones[k ? B.thighR : B.thighL].rotation.x = -C.hop.thigh * me.hop; bones[k ? B.shinR : B.shinL].rotation.x = C.hop.knee * me.hop;
      }
    } };
  me.animate(0); return me;
}
/** 礼宾时借用 sleep 站岗，眼睛要睁着。烛台绕手心转回来，鞠躬、转弯也不洒蜡。 */
export function makeButler(local = false) {
  const ch = createCharacter({ kind: 'butler', local }), bones = ch.mesh.skeleton.bones, hand = bones[B.handL], candle = hang(hand, candleGeo(), ...K.palm), hold = { ...K.hold, L: [...K.hold.L] };
  ch.body.scale.setScalar(1); ch.root.name = ch.kind;
  const me = { ...ch, bones, candle, bow: 0, fear: false, height: 1.82,
    animate(dt, st = {}) {
      const own = !st.stun && !st.sit && !st.scared && st.duty !== 'pin' && !st.pose && (st.action || 'none') === 'none';
      hold.lean = K.hold.lean + me.bow * K.bow; hold.L[1] = K.hold.L[1] + me.bow * K.reach;
      ch.animate(dt, own ? { ...st, duty: st.duty === 'sleep' ? null : st.duty, ...(me.fear ? { scared: true } : { pose: hold, rate: K.rate }) } : st);
      candle.quaternion.identity(); for (let p = hand; p !== ch.root; p = p.parent) candle.quaternion.premultiply(p.quaternion); candle.quaternion.invert();
    } };
  me.animate(0); return me;
}
