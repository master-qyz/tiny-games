// 零碎定稿。第一块是没动过的样子（有活动零件时是底座），其余各绕自己的原点动。两副都在进场时收进合批。
import * as THREE from 'three';
import { NOOK_FIT, NOOK_POSE as P } from '../data/tune/models.js';
import { model } from './gpt/index.js';
import { once, tint, unlit } from './retint.js';

// 靠墙、挨着家具的不能随意转，给同一晚第二件、第三件换块布或换种漆。两副共用一套配色。
const PAINT = {
  crab: ['#1f5e51', 'fabric', '#265c98', '#714084'], mouse: ['#d3301c', 'cloth', '#22698a', '#35824d'], lost: ['#c99a5e', 'matte', '#93b6ab', '#e08155'], frame: ['#1f6f6b', 'satin', '#883344', '#365893'],
  file: ['#17605c', 'satin', '#973329', '#2d5585'], ring: ['#24405a', 'wood', '#136450', '#753036'], jam: ['#4f7690', 'metal', '#457e68', '#915545'], vend: ['#4f7690', 'metal', '#39836b', '#9b4445'],
  pig: ['#f28c9a', 'gloss', '#ffb57b', '#ec76a2'], tip: ['#8fd0b4', 'gloss', '#9cc9e8', '#ffbe91'], tin: ['#d3301c', 'gloss', '#217367', '#304c94'], heap: ['#d3301c', 'gloss', '#194980', '#683446'],
  brief: ['#ad2029', 'leather', '#13554e', '#533580'], jbox: ['#1c5937', 'gloss', '#952348', '#394187'], pot: ['#c98641', 'wood', '#c8582d', '#3c957c'],
};
const EMPTY = { brief: 'open', pot: 'pit', pig: 'bits', donate: 'open', bin: 'tipped', tip: 'fallen', jam: 'out', jbox: 'open', crab: 'open', ring: 'fallen' };

function action(kind, n) {
  if (kind === 'mouse') return (k, t) => {
    const m = n.mouse, p = P.mouse; m.visible = k > 0; m.scale.setScalar(p.small + (1 - p.small) * k);
    m.position.set(Math.sin(t * p.speed) * p.shake * k, p.y + Math.abs(Math.sin(k * p.step)) * p.hop * (1 - k), p.z - p.run * (1 - k)); m.rotation.set(p.pitch * k, Math.sin(t * p.look) * p.turn * k, 0, 'YXZ');
  };
  if (kind === 'frame') return (k) => { const p = P.frame; n.portrait.position.set(p.x, p.y, p.z); n.portrait.rotation.y = p.ajar + k * p.swing; };
  if (kind === 'fish') return (k, t) => {
    const f = n.fish, p = P.fish, phase = t * p.speed, side = Math.max(-1, Math.min(1, Math.cos(phase) * p.turn));
    f.position.set(Math.sin(phase) * p.x * (1 - k), p.y + Math.sin(k * Math.PI) * p.hop + k * p.rise + Math.sin(t * p.bob) * p.swim, p.z - k * p.back);
    f.rotation.set(k * p.pitch, side * Math.PI / 2 * (1 - k) + Math.sin(t * p.look) * p.yaw * k, 0); f.scale.setScalar(p.size);
  };
  const b = n[EMPTY[kind] || 'empty'];
  return (k, t) => {
    n.body.visible = k < P.flip; b.visible = !n.body.visible;
    const w = Math.sin(k * Math.PI * 2) * (1 - k) * P.bounce; b.scale.set(1 + w, 1 - w, 1 + w);
    if (n.crab) { // 钳子在打包时单独分出来，跟着螃蟹跳上笼顶再左右挥
      const p = P.crab, c = n.crab; c.visible = b.visible; c.position.set(0, k * p.y + Math.sin(k * Math.PI) * p.jump, p.z); c.rotation.set(p.pitch * k, Math.sin(t * p.look) * p.turn, 0, 'YXZ');
      n.left.rotation.z = Math.sin(t * p.speed) * p.wave; n.right.rotation.z = Math.cos(t * p.speed) * p.wave;
    }
    if (n.cat) { const p = P.cat; n.cat.visible = b.visible; n.cat.position.y = p.y + Math.sin(k * Math.PI) * p.hop; n.cat.rotation.y = t * p.spin; }
  };
}

export function nookLook(kind, { host, skin, dark, variant = 0, yaw = 0 }) {
  const fit = NOOK_FIT[kind], m = fit && model('nk_' + kind, { cast: !host && kind !== 'frame' && kind !== 'ring' }); if (!m) return null;
  variant %= P.turn.length; const { root, nodes } = m, paint = PAINT[kind], pose = action(kind, nodes);
  for (const q of Object.values(nodes)) {
    // 豪宅的床头灯照不到盒子里面，换浅色猫毛，免得远看和红绒垫糊成一团。
    if (kind === 'jbox' && (!variant || q === nodes.cat)) q.geometry = once(root.name + q.name, q.geometry, (g) => tint(g, q === nodes.cat ? [['#8f8790', '#ffe3b8', 'fur']] : [[paint[0], '#2c925e', 'gloss']]));
    else if (variant && paint) q.geometry = once(root.name + q.name + variant, q.geometry, (g) => tint(g, [[paint[0], paint[variant + 1], paint[1]]]));
    if (dark && kind === 'jam') q.geometry = once(root.name + q.name + variant + 'dark', q.geometry, unlit);
  }
  // 同一个变换用在模型、货和开口上。壁炉边沿窄，长椅的木板比软垫矮。
  const [x, y, z, s = 1] = P.mount[host] || [0, 0, 0];
  root.position.set(x, host === 'bench' && skin < 2 ? P.woodSeat : y, z); root.scale.setScalar(host === 'fireplace' ? P.hearth : s); root.rotation.y = paint ? 0 : P.turn[variant];
  // 柜台能从两边摸，猪鼻子和小费罐的胡子朝镜头。壁炉边上没地方斜放。
  if (kind === 'pig' || kind === 'tip') root.rotation.y = -yaw + (kind === 'pig' && host === 'counter' ? P.pigTurn : 0);
  root.updateMatrix();
  const point = ([a, b, c]) => new THREE.Vector3(a, b, c).applyMatrix4(root.matrix);
  const slots = fit.slots.map((q) => { const { x, y, z } = point(q), [, , , yaw = 0, pitch = 0, size = 1] = q; return { x, y, z, yaw: yaw + root.rotation.y, pitch, s: size * root.scale.x }; });
  return { parts: [root], slots, hand: point(fit.hand), pose: (k, t = 0) => pose(Math.min(1, k), t) };
}
