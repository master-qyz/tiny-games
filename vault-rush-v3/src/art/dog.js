// 银行养的胖斗牛犬（规矩 tier/dog）。接口和小人一样 { root, anchors, animate(dt, st), dispose }，直接放进保安名单；垫子是另一件 bed，狗走了垫子还在。
// 形状有定稿就用 GPT 的 model('dog')（body 是垫子，其余是节点），没有就用下面 dogDraft 的初稿。两份节点名、挂点一样，动作只认节点。
// 都是玩具材质：开场就建好的话跟全场合批，不多花绘制。想让它干什么就改 dog.want 里的几个 0..1，动作自己慢慢过去。
import * as THREE from 'three';
import { cachedMesh, box, capsule, cyl, sphere, soft, torus, withDetail } from './kit.js';
import { into, model } from './gpt/index.js';
import { fine, moved, tint } from './retint.js';
import { split } from './soften.js';
import { clamp, damp } from '../core/util.js';

const TAN = '#c98a4e', DARK = '#8a5530', WHITE = '#fff3e2', INK = '#241815', PI2 = Math.PI / 2;
/** 节点原点，面朝 +Z。head 底下挂着 jaw earL earR */
export const PIVOT = { head: [0, 0.42, 0.32], jaw: [0, 0.34, 0.5], earL: [0.17, 0.6, 0.3], earR: [-0.17, 0.6, 0.3], belly: [0, 0.3, -0.1], legFL: [0.22, 0.28, 0.25], legFR: [-0.22, 0.28, 0.25], legBL: [0.22, 0.28, -0.35], legBR: [-0.22, 0.28, -0.35], tail: [0, 0.4, -0.55] };
const ON_HEAD = ['jaw', 'earL', 'earR'], BED = 0.1;

const ear = (s) => (k) => { k.add(soft(0.13, 0.15, 0.05, 0.02), DARK, 'fur', { x: s * 0.035, y: 0.055, rz: -s * 0.35 }); k.add(soft(0.12, 0.09, 0.06, 0.02), DARK, 'fur', { x: s * 0.075, y: 0.1, z: 0.05, rx: 0.9, rz: -s * 0.5 }); };
const leg = (k) => { k.add(cyl(0.085, 0.105, 0.24, 9, 0.02), TAN, 'fur', { y: -0.1 }); k.add(sphere(0.105, 9, 7), WHITE, 'fur', { y: -0.215, z: 0.035, sy: 0.62, sz: 1.2 }); };
/** 每个节点一块初稿，原点就在节点上 */
export const DRAFT = {
  bed(k) { // 绿格子圆垫
    k.add(cyl(0.6, 0.64, BED, 24, 0.035), '#3f8f5a', 'fabric', { y: BED / 2 }); k.add(torus(0.58, 0.055, 7, 26), '#2c6b43', 'fabric', { y: BED * 0.75, rx: PI2 });
    for (const q of [-0.36, -0.12, 0.12, 0.36]) { const l = 2 * Math.sqrt(0.54 ** 2 - q * q); k.add(box(0.07, 0.012, l, 0), '#dfeecb', 'fabric', { x: q, y: BED, ao: 0 }); k.add(box(l, 0.012, 0.07, 0), '#9ccf8e', 'fabric', { z: q, y: BED + 0.002, ao: 0 }); }
  },
  belly(k) { // 沙袋一样的身子：背上一块深的，胸口白的，宽皮圈挂着保安徽章
    k.add(sphere(0.32, 16, 12), TAN, 'fur', { y: 0.11, z: 0.04, sx: 1.08, sy: 0.88, sz: 1.5 }); k.add(sphere(0.25, 12, 9), DARK, 'fur', { y: 0.225, z: -0.13, sx: 1.12, sy: 0.76, sz: 1.15 }); k.add(sphere(0.235, 12, 9), WHITE, 'fur', { y: 0.035, z: 0.3, sx: 1.06, sy: 0.92 });
    k.add(torus(0.215, 0.05, 8, 20), '#5a2c1c', 'leather', { y: 0.17, z: 0.36, rx: 0.42, sx: 1.08 }); for (const a of [-1.05, -0.55, 0.55, 1.05]) k.add(sphere(0.02, 6, 4), '#ffc23a', 'gold', { x: Math.sin(a) * 0.265, y: 0.17 - Math.cos(a) * 0.2, z: 0.36 + Math.cos(a) * 0.13, ao: 0 });
    k.add(cyl(0.075, 0.075, 0.025, 14, 0.006), '#ffc23a', 'gold', { y: -0.055, z: 0.51, rx: 1.15 });
  },
  head(k) { // 大脑袋，两腮坠着，眼皮耷拉
    k.add(sphere(0.235, 16, 12), TAN, 'fur', { y: 0.15, z: 0.06, sx: 1.12, sy: 0.94 }); k.add(sphere(0.1, 9, 7), WHITE, 'fur', { y: 0.27, z: 0.16, sx: 0.55, sz: 1.1 }); for (const s of [-1, 1]) { k.add(sphere(0.115, 11, 8), WHITE, 'fur', { x: s * 0.095, y: 0.035, z: 0.235, sy: 1.1 }); k.add(capsule(0.024, 0.12, 3, 7), DARK, 'fur', { x: s * 0.09, y: 0.262, z: 0.24, rz: PI2 - s * 0.3 }); }
    k.add(sphere(0.055, 10, 7), INK, 'gloss', { y: 0.115, z: 0.335, sx: 1.25, sy: 0.85 }); for (const s of [-1, 1]) k.add(capsule(0.014, 0.075, 3, 6), INK, 'matte', { x: s * 0.105, y: 0.185, z: 0.272, rz: PI2 - s * 0.2, ao: 0 });
  },
  eyes(k) { for (const s of [-1, 1]) { k.add(sphere(0.05, 10, 8), '#ffffff', 'gloss', { x: s * 0.105, y: 0.2, z: 0.242 }); k.add(sphere(0.03, 8, 6), INK, 'gloss', { x: s * 0.1, y: 0.2, z: 0.274 }); } }, // 醒着才露出来
  jaw(k) { k.add(soft(0.21, 0.075, 0.17, 0.03), WHITE, 'fur', { y: -0.02, z: 0.03 }); k.add(box(0.13, 0.02, 0.1, 0.005), '#d9596a', 'satin', { y: 0.018, z: 0.035, ao: 0 }); for (const s of [-1, 1]) k.add(cyl(0.017, 0.006, 0.05, 6, 0), '#ffffff', 'gloss', { x: s * 0.06, y: 0.035, z: 0.1, ao: 0 }); },
  earL: ear(1), earR: ear(-1), legFL: leg, legFR: leg, legBL: leg, legBR: leg,
  tail(k) { k.add(capsule(0.045, 0.09, 3, 8), DARK, 'fur', { y: 0.05, z: -0.035, rx: -0.7 }); },
};
/** 初稿拼成的狗：{ bed, nodes } */
function dogDraft() {
  const mesh = (n) => cachedMesh('dog_' + n, (k) => withDetail({ e: 0.0075, lite: 1 }, () => { DRAFT[n](k); })), nodes = {}; for (const n in PIVOT) { nodes[n] = mesh(n); const p = PIVOT[n], q = ON_HEAD.includes(n) ? PIVOT.head : [0, 0, 0]; nodes[n].position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]); }
  for (const n of ON_HEAD) nodes.head.add(nodes[n]); nodes.eyes = mesh('eyes'); nodes.head.add(nodes.eyes); return { bed: mesh('bed'), nodes };
}
/**
 * 定稿。图上的狗是趴在垫子上睡着画的，三处要改：body 里垫子归垫子，项圈和徽章归身子（跟着它跑）；腿短了一半，站起来肚子会拖地，往下拉长；
 * 眼睛画死成两道缝，醒着的时候安上一对圆眼睛；垫子正中被它压着没画，补上格子。缺节点就还用初稿
 */
const FUR = [['#e58a2c', TAN, 'fur'], ['#f9d49e', WHITE, 'fur'], ['#d06e1e', '#a3602f', 'fur'], ['#df9616', '#ffc23a', 'gold'], ['#f1b02f', '#ffd977', 'gold'], ['#352016', INK, 'gloss']];
function dogFinal() {
  const m = model('dog'); if (!m || !Object.keys(PIVOT).every((n) => m.nodes[n])) return null; const S = split(m.nodes.body.geometry, (b) => (b[3] < 0.25 && b[1] - b[0] > 1 ? 'bed' : 'collar')), [bx, by, bz] = PIVOT.belly, nodes = {}; if (!S.has('bed')) return null; let H = split(m.nodes.head.geometry, (b) => (b[3] - b[2] < 0.05 && b[2] > 0.18 && Math.abs(b[0] + b[1]) > 0.3 ? 'lid' : 'head')); if (!H.has('lid')) H = null; // 两道闭着的眼缝单拿出来，睁眼就收掉
  for (const n in PIVOT) { const g = fine(moved(tint(n === 'head' && H ? H.get('head') : m.nodes[n].geometry, FUR), (p) => { if (n.startsWith('leg') && p.y < 0) p.y *= 1.85; }), 0.004, n.startsWith('leg') ? 175 : n.startsWith('ear') ? 85 : 50), at = m.nodes[n].position; nodes[n] = cachedMesh('dogf_' + n, (k) => { into(k, null, { geo: g }); if (n === 'belly' && S.has('collar')) into(k, null, { geo: tint(S.get('collar'), FUR), x: -bx, y: -by, z: -bz }); if (n === 'jaw') k.add(sphere(0.12, 10, 6), '#d9596a', 'satin', { y: 0.19, z: 0.06, sx: 1.1, sy: 0.3, ao: 0 }); }); nodes[n].position.copy(at); }
  for (const n of ON_HEAD) nodes.head.add(nodes[n]); if (H) { nodes.lids = cachedMesh('dogf_lids', (k) => { into(k, null, { geo: tint(H.get('lid'), FUR) }); }); nodes.head.add(nodes.lids); } nodes.eyes = cachedMesh('dogf_eyes', (k) => { for (const s of [-1, 1]) { k.add(sphere(0.066, 12, 9), '#ffffff', 'gloss', { x: s * 0.175, y: 0.245, z: 0.215 }); k.add(sphere(0.042, 9, 7), INK, 'gloss', { x: s * 0.172, y: 0.247, z: 0.258 }); } }); nodes.head.add(nodes.eyes);
  return { bed: cachedMesh('dogf_bed', (k) => { into(k, null, { geo: S.get('bed') }); for (const q of [-0.27, -0.09, 0.09, 0.27]) { const l = 2 * Math.sqrt(0.45 ** 2 - q * q); k.add(box(0.075, 0.004, l, 0), '#e1bc78', 'fabric', { x: q, y: 0.1425, ao: 0 }); k.add(box(l, 0.004, 0.075, 0), '#4f742f', 'fabric', { z: q, y: 0.1435, ao: 0 }); } }), nodes };
}

const _b = new THREE.Box3();
export function createDog() {
  const { bed, nodes: N } = dogFinal() || dogDraft(), root = new THREE.Group(), rig = new THREE.Group(), mouth = new THREE.Object3D(), z = new THREE.Object3D(); root.name = 'dog'; bed.name = 'dogbed'; bed.removeFromParent(); root.add(rig);
  for (const n in PIVOT) if (!ON_HEAD.includes(n)) rig.add(N[n]); N.legFL.geometry.computeBoundingBox(); _b.copy(N.legFL.geometry.boundingBox); const foot = N.legFL.position.y + _b.min.y; // 脚底有多高：定稿的狗是站在垫子上画的
  mouth.position.set(0, -0.06, 0.4); N.head.add(mouth); z.position.set(0, 0.33, 0.18); N.head.add(z); const at = {}; for (const n in PIVOT) at[n] = N[n].position.clone();
  /** sleep 趴平 · ear 耳朵竖起几成 · sit 坐下 · yawn 哈欠 · hang 咬着裤腿 · wag 摇尾巴 · mouth 叼着东西 */
  const want = { sleep: 0, ear: 0, sit: 0, yawn: 0, hang: 0, wag: 0, mouth: 0, bed: 0 }, k = { ...want, run: 0, stun: 0, bark: 0 }; let t = 0, step = 0;
  return {
    root, bed, want, kind: 'dog', height: 0.9, anchors: { head: N.head, hands: mouth, back: rig, shoulder: rig, light: N.head, z, mouth },
    /** 一上来就是这个姿势，不用慢慢过去 */
    snap() { Object.assign(k, want); },
    bark() { k.bark = 1; },
    animate(dt, { speed = 0, stun = false } = {}) {
      t += dt; for (const n in want) k[n] = damp(k[n], want[n], n === 'ear' ? 14 : 9, dt); k.run = damp(k.run, clamp(speed / 5, 0, 1), 12, dt); k.stun = damp(k.stun, stun ? 1 : 0, 10, dt); k.bark = Math.max(0, k.bark - dt * 4.5); step += speed * dt * 4.2;
      const a = Math.sin(step), low = Math.max(k.sleep, k.stun), breath = Math.sin(t * 2.1), hop = Math.abs(Math.sin(step * 0.5 + 0.7)) * 0.085 * k.run, bark = Math.sin(k.bark * Math.PI);
      rig.position.y = -foot + BED * k.bed - 0.2 * low + hop + bark * 0.05; rig.rotation.set(-0.34 * k.sit * (1 - low) - bark * 0.12 + 0.1 * Math.cos(step) * k.run, 0, k.stun * 1.35 + Math.sin(t * 31) * 0.05 * k.hang); // 坐着前高后低；晕了侧躺；咬着的时候整个身子左右拽
      const wob = Math.sin(step * 2) * 0.045 * k.run; N.belly.scale.set(1 + breath * 0.02 + 0.07 * low - wob, 1 + breath * (0.02 + 0.045 * k.sleep) + wob, 1); // 睡着一起一伏，跑起来全身的肉都在抖
      const gait = a * 0.95 * k.run, front = -1.38 * low, back = 1.3 * low - 0.95 * k.sit * (1 - low); N.legFL.rotation.x = gait + front + 0.34 * k.sit; N.legBR.rotation.x = gait * 0.9 + back; N.legFR.rotation.x = -gait + front + 0.34 * k.sit; N.legBL.rotation.x = -gait * 0.9 + back;
      N.legBL.position.y = N.legBR.position.y = at.legBL.y - 0.06 * k.sit; N.head.position.set(at.head.x, at.head.y - 0.1 * low + 0.05 * k.sit, at.head.z + 0.06 * low); N.head.rotation.set(0.24 * low - 0.55 * k.yawn + 0.3 * k.sit - 0.25 * k.hang - bark * 0.35 + breath * 0.02, Math.sin(t * 27) * 0.3 * k.hang, Math.sin(t * 1.3) * 0.12 * k.sit * (1 - low));
      N.jaw.rotation.x = 0.7 * k.yawn + 0.55 * bark + 0.12 * k.run + 0.28 * k.mouth + 0.1 * k.hang; const e = k.ear, flap = Math.sin(step + 0.8) * 0.3 * k.run; N.earL.rotation.set(0, 0, -0.75 + e * 1.0 + flap); N.earR.rotation.set(0, 0, 0.75 - e * 1.0 - flap); N.earL.scale.y = N.earR.scale.y = 0.7 + e * 0.75;
      N.tail.rotation.set(0, 0, Math.sin(t * 24) * 0.75 * k.wag); if (N.eyes) N.eyes.visible = k.sleep < 0.45 && k.yawn < 0.6 && k.stun < 0.5; if (N.lids) N.lids.visible = !N.eyes.visible;
    },
    dispose() { root.removeFromParent(); bed.removeFromParent(); },
  };
}
