// 角色：一个角色 = 一个蒙皮网格（一次 draw call），骨骼动画全部程序化。模型见 characterParts.js
import * as THREE from 'three';
import { extrude, starPts, cachedGeo } from './kit.js';
import { toySkin, toyMat } from './materials.js';
import { damp, clamp, smooth, wrapAngle } from '../core/util.js';
import { BONES, B, KINDS, buildCharacter } from './characterParts.js';

// 手臂姿势：[肩前后, 肩外展, 肘, 摆臂幅度]，左右各一；角度为正 = 向前抬 / 向外 / 向上弯
const POSE = {
  none:     { L: [0.05, 0.14, 0.35, 1], R: [0.05, 0.14, 0.35, 1], lean: 0 },
  stack:    { L: [0.32, 0.0, 1.0, 0.05], R: [0.32, 0.0, 1.0, 0.05], lean: -0.13, headX: -0.1, headZ: 0.12 },
  shoulder: { L: [0.1, 0.35, 0.5, 0.9], R: [2.35, 0.34, 1.35, 0.05], lean: 0.06, headZ: 0.2 },
  two:      { L: [0.72, 0.36, 0.4, 0.04], R: [0.72, 0.36, 0.4, 0.04], lean: -0.12, headX: -0.12, headZ: 0.1 },
  push:     { L: [1.3, 0.02, 0.28, 0.06], R: [1.3, 0.02, 0.28, 0.06], lean: 0.42, headX: -0.3 },
  pull:     { L: [0.55, 0.05, 1.5, 0.1], R: [1.75, 0.02, 1.75, 0.05], lean: 0.44, headX: -0.3 },
  light:    { L: [0.05, 0.14, 0.4, 1], R: [0.75, 0.06, 0.62, 0.12], lean: 0 },      // 保安举手电
  shield:   { L: [0.85, 0.05, 0.85, 0.1], R: [0.35, 0.2, 0.9, 0.35], lean: 0.08 }, // 特警持盾
  scared:   { L: [2.55, 0.35, 1.95, 0], R: [2.55, 0.35, 1.95, 0], lean: 0.5, headX: 0.2, crouch: 0.26 },
  stun:     { L: [-0.1, 0.5, 0.25, 0.1], R: [-0.1, 0.5, 0.25, 0.1], lean: 0.05 },
  sit:      { L: [0.95, 0.02, 0.5, 0], R: [0.95, 0.02, 0.5, 0], lean: 0.02, sit: 1 },
  cheer:    { L: [2.9, 0.25, 0.25, 0], R: [2.9, 0.25, 0.25, 0], lean: -0.08 },
};
const N = 13; // L0..3 R4..7 lean8 headX9 headZ10 crouch11 sit12
const T = new Float32Array(N);
const load = (p) => { for (let i = 0; i < 4; i++) { T[i] = p.L[i]; T[4 + i] = p.R[i]; } T[8] = p.lean || 0; T[9] = p.headX || 0; T[10] = p.headZ || 0; T[11] = p.crouch || 0; T[12] = p.sit || 0; };

// 投影用几何体末尾附带的粗替身（userData.shade = [起点, 数量]）：画阴影前后切一下绘制区间，不多一次绘制，也不影响剪影
const shadeOn = (r, o, c, sc, g) => { const s = g.userData.shade; if (s) { g.drawRange.start = s[0]; g.drawRange.count = s[1]; } }, shadeOff = (r, o, c, sc, g) => { const s = g.userData.shade; if (s) { g.drawRange.start = 0; g.drawRange.count = s[0]; } };

/** 眩晕星星圈 */
const starGeo = () => cachedGeo('ch_stars', (k) => { for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; k.add(extrude(starPts(0.1, 0.045), 0.04, 0.012), i & 1 ? '#fff1c2' : '#ffc23d', 'glow', { x: Math.cos(a) * 0.36, z: Math.sin(a) * 0.36, ry: -a }); } });

/**
 * createCharacter({kind, color, seed}) → { root, mesh, anchors, animate(dt,state), setBag(0..1), kind, height }
 * kind: player | runner | muscle | smith | guard | swat | civ
 * anchors: hands 怀抱位置（叠金条底部 / 抱画的底边，始终水平）、shoulder 扛袋（局部 +Y 指向身前，袋子横躺在右肩）、
 *          back 背后、head 头顶、light 保安手电灯头（+Z 为照射方向）
 * state: { speed, carry:'none|stack|shoulder|two|push|pull', action:'none|grab|pick|cut|smash|throw', stun, scared, lean,
 *          // 以下可选：action 还支持 'aim'(蓄力瞄准) 'kick' 'cheer' 'wave'；sit:true 坐姿；turn 转身角速度(身体倾斜)；look 头部偏转(弧度) }
 */
export function createCharacter({ kind = 'player', color, seed = 0 } = {}) {
  const K = KINDS[kind] || KINDS.civ;
  const geo = buildCharacter(kind, color, seed);
  const bones = BONES.map(([, , x, y, z]) => { const b = new THREE.Bone(); b.position.set(x, y, z); return b; });
  BONES.forEach(([, parent], i) => { if (parent >= 0) bones[parent].add(bones[i]); });
  // 不同体格：移动肩、胯关节
  bones[B.armL].position.x *= K.bulk; bones[B.armR].position.x *= K.bulk;
  const mesh = new THREE.SkinnedMesh(geo, toySkin);
  mesh.add(bones[0]);
  mesh.updateMatrixWorld(true);
  const skel = new THREE.Skeleton(bones);
  mesh.bind(skel, new THREE.Matrix4());
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.7);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.onBeforeShadow = shadeOn; mesh.onAfterShadow = shadeOff;
  geo.addEventListener('dispose', () => skel.dispose());
  const root = new THREE.Group(), body = new THREE.Group();
  body.scale.setScalar(K.scale); body.add(mesh); root.add(body);
  const anchor = (p, x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); p.add(o); return o; };
  const anchors = {
    hands: anchor(body, 0, 0.72, 0.37), back: anchor(bones[B.chest], 0, 0.12, -0.3),
    shoulder: anchor(bones[B.chest], -0.37 * K.bulk, 0.55, -0.4), head: anchor(bones[B.head], 0, 0.68, 0),
    light: anchor(bones[B.handR], 0, -0.06, 0.2),
  };
  anchors.shoulder.rotation.x = 1.42;
  const stars = new THREE.Mesh(starGeo(), toyMat); stars.visible = false; stars.position.y = 0.62; bones[B.head].add(stars);

  const cur = new Float32Array(N); load(POSE.none); cur.set(T);
  const v = { ph: seed * 1.7, t: seed * 3.1, sp: 0, act: 'none', at: 0, bag: 0, bagT: 0, bagV: 0, blink: 2 + (seed % 5), stunT: 0, handY: 0.72, handZ: 0.46, sway: 0, bell: 0, bellV: 0, turn: 0 };
  const base = kind === 'guard' ? 'light' : kind === 'swat' ? 'shield' : 'none';
  bones[B.bag].scale.setScalar(kind === 'player' ? 0.72 : 1);
  bones[B.bagTop].scale.setScalar(0.001);

  function animate(dt, st = {}) {
    dt = Math.min(dt, 0.1);
    const spd = st.speed || 0;
    v.t += dt; v.sp = damp(v.sp, Math.abs(spd), 12, dt);
    const w = clamp(v.sp / 2.2, 0, 1), run = smooth(clamp((v.sp - 3.4) / 2.6, 0, 1));
    v.ph += dt * Math.sign(spd || 1) * (v.sp < 0.05 ? 0 : (Math.PI * 2 * v.sp) / (0.85 + v.sp * 0.2));
    const act = st.action || 'none';
    if (act !== v.act) { v.act = act; v.at = 0; } else v.at += dt;

    // —— 目标姿势
    let pose = POSE[st.carry && st.carry !== 'none' ? st.carry : base] || POSE.none;
    if (st.sit) pose = POSE.sit;
    if (act === 'cheer') pose = POSE.cheer;
    if (st.scared) pose = POSE.scared;
    if (st.stun) pose = POSE.stun;
    load(pose);
    let rate = 13, footKick = 0, hopAdd = 0, chestY = 0;
    const t = v.t, at = v.at;
    if (!st.stun && !st.scared) {
      if (act === 'grab') { // 双手轮流往包里搂
        const s = Math.sin(t * 15), c = Math.sin(t * 15 + 0.7); rate = 30;
        T[0] = 1.25 + s * 0.55; T[2] = 0.55 - c * 0.4; T[4] = 1.25 - s * 0.55; T[6] = 0.55 + c * 0.4; T[1] = T[5] = -0.02; T[3] = T[7] = 0; T[8] += 0.24; chestY = s * 0.3; hopAdd = Math.abs(s) * 0.02;
      } else if (act === 'pick') { // 贴着锁眼拧
        T[0] = 1.12; T[1] = -0.18; T[2] = 0.85 + Math.sin(t * 9) * 0.07; T[4] = 1.2; T[5] = -0.14; T[6] = 0.75 + Math.sin(t * 13) * 0.12; T[3] = T[7] = 0; T[8] = 0.28; T[10] = 0.32 + Math.sin(t * 1.7) * 0.06; T[11] = 0.05;
      } else if (act === 'cut') { // 右手画圆切玻璃
        rate = 24; T[0] = 1.3; T[1] = 0.1; T[2] = 0.35; T[4] = 1.35 + Math.sin(t * 4.2) * 0.24; T[5] = 0.02 + Math.cos(t * 4.2) * 0.26; T[6] = 0.35; T[3] = T[7] = 0; T[8] = 0.16; chestY = Math.cos(t * 4.2) * 0.08;
      } else if (act === 'smash') { // 抡起来砸
        const p = (at / 0.42) % 1, k = p < 0.45 ? smooth(p / 0.45) : 1 - smooth(clamp((p - 0.45) / 0.18, 0, 1));
        rate = 40; T[4] = 0.7 + k * 2.3; T[5] = 0.05; T[6] = 0.2 + k * 0.9; T[7] = 0; T[0] = 0.5; T[2] = 0.7; T[8] = 0.32 - k * 0.5; chestY = -k * 0.35; hopAdd = k * 0.05;
      } else if (act === 'aim') { // 蓄力：身体后仰
        T[4] = 2.7; T[5] = 0.25; T[6] = 1.2; T[7] = 0; T[0] = 1.1; T[1] = 0.1; T[2] = 0.15; T[3] = 0; T[8] = -0.24; T[11] = 0.06; chestY = -0.45;
      } else if (act === 'throw' && at < 0.5) { // 甩出去
        const k = smooth(clamp(at / 0.16, 0, 1)); rate = 45;
        T[4] = 2.9 - k * 2.1; T[5] = 0.1; T[6] = 0.9 - k * 0.8; T[7] = 0; T[0] = 1.1 - k * 1.7; T[2] = 0.3; T[8] = -0.2 + k * 0.62; chestY = -0.4 + k * 0.95; hopAdd = Math.sin(clamp(at / 0.3, 0, 1) * Math.PI) * 0.1;
      } else if (act === 'kick') {
        const p = (at / 0.5) % 1; footKick = p < 0.35 ? -0.7 * smooth(p / 0.35) : p < 0.55 ? -0.7 + 2.3 * smooth((p - 0.35) / 0.2) : 1.6 * (1 - smooth((p - 0.55) / 0.45));
        T[8] = -footKick * 0.18; T[1] = T[5] = 0.6; T[3] = T[7] = 0; rate = 26;
      } else if (act === 'cheer') { hopAdd = Math.abs(Math.sin(t * 9)) * 0.14; T[0] += Math.sin(t * 9) * 0.25; T[4] -= Math.sin(t * 9) * 0.25; } else if (act === 'wave') { T[4] = 2.75; T[5] = 0.5 + Math.sin(t * 11) * 0.3; T[6] = 0.45; T[7] = 0; }
    }
    for (let i = 0; i < N; i++) cur[i] = damp(cur[i], T[i], rate, dt);

    // —— 步态
    const s = Math.sin(v.ph), c = Math.cos(v.ph), heavy = st.carry === 'push' || st.carry === 'pull' ? 1 : 0, idle = 1 - w;
    const A = w * (0.62 + run * 0.38 - heavy * 0.1), Kn = w * (0.75 + run * 0.85), sit = cur[12], cr = cur[11];
    const cth = Math.acos(clamp(1 - cr / 0.48, -1, 1)), thigh = cth + sit * 1.45, knee = cth * 2 + sit * 1.45; // 下蹲：大腿前抬、小腿后折
    const bL = bones[B.thighL], bR = bones[B.thighR], kL = bones[B.shinL], kR = bones[B.shinR];
    bL.rotation.x = -s * A - thigh; bR.rotation.x = s * A - thigh - footKick * (1 - w);
    kL.rotation.x = 0.06 * w + Kn * Math.max(0, c) ** 1.3 + knee; kR.rotation.x = 0.06 * w + Kn * Math.max(0, -c) ** 1.3 + knee + Math.max(0, -footKick);
    bL.rotation.z = 0.05 + cr * 0.6; bR.rotation.z = -bL.rotation.z;
    bones[B.footL].rotation.x = clamp(-(bL.rotation.x + kL.rotation.x) * 0.75, -0.7, 0.9) + Math.max(0, -s) * 0.35 * w;
    bones[B.footR].rotation.x = clamp(-(bR.rotation.x + kR.rotation.x) * 0.75, -0.7, 0.9) + Math.max(0, s) * 0.35 * w;
    const bob = w * (0.018 * Math.cos(v.ph * 2) + run * 0.055 * (0.5 + 0.5 * Math.cos(v.ph * 2 - 0.6))) - w * 0.012;
    const hips = bones[B.hips], chest = bones[B.chest], head = bones[B.head];
    const breath = Math.sin(t * 2.1) * 0.006 * idle;
    hips.position.y = 0.56 + bob - cr - (sit > 0.5 ? 0 : 0) + hopAdd;
    hips.position.x = s * 0.02 * w + Math.sin(t * 0.9) * 0.008 * idle;
    hips.rotation.y = -s * 0.16 * w; hips.rotation.z = c * 0.045 * w * (1 - run * 0.4);
    v.turn = damp(v.turn, clamp(st.turn || 0, -6, 6), 8, dt);
    const lean = cur[8] + (st.lean || 0) + w * 0.05 + run * 0.17 * (cur[8] > -0.05 ? 1 : 0.4);
    hips.rotation.x = lean * 0.35;
    chest.rotation.x = lean * 0.65 + Math.sin(v.ph * 2) * 0.02 * w;
    chest.rotation.y = s * 0.26 * w + chestY; chest.rotation.z = -hips.rotation.z * 1.4 + v.turn * 0.035;
    chest.scale.y = 1 + breath * 2;
    head.rotation.x = cur[9] - lean * 0.72 + Math.sin(v.ph * 2 + 0.8) * 0.025 * w;
    head.rotation.y = -chest.rotation.y * 0.8 + clamp(wrapAngle(st.look || 0), -1.1, 1.1) + Math.sin(t * 0.53) * 0.12 * idle * (act === 'none' && !st.carry ? 1 : 0.2);
    head.rotation.z = cur[10] - chest.rotation.z * 0.7 + Math.sin(t * 1.1) * 0.02 * idle;
    // 手臂
    const aL = bones[B.armL], aR = bones[B.armR], sw = 0.62 * w + run * 0.42;
    aL.rotation.set(-(cur[0] - s * sw * cur[3]), 0, cur[1] + breath * 3); aR.rotation.set(-(cur[4] + s * sw * cur[7]), 0, -cur[5] - breath * 3);
    bones[B.foreL].rotation.x = -(cur[2] + run * 0.95 * cur[3] + Math.max(0, -s) * 0.25 * w * cur[3]); bones[B.foreR].rotation.x = -(cur[6] + run * 0.95 * cur[7] + Math.max(0, s) * 0.25 * w * cur[7]);
    bones[B.handL].rotation.set(0, 0, 0);
    // 手电始终指向前方
    bones[B.handR].rotation.x = kind === 'guard' && !st.stun ? -aR.rotation.x - bones[B.foreR].rotation.x - lean : 0;
    // 耳朵/帽饰、背包的弹簧摆动
    const drive = bob * 14 + Math.sin(v.ph * 2) * 0.1 * w - v.bell * 1;
    v.bellV += (drive * 60 - v.bellV * 7) * dt; v.bell += v.bellV * dt; v.bell = clamp(v.bell, -0.5, 0.5);
    bones[B.ear].rotation.x = -v.bell * 0.5 - run * 0.28;
    const tl = bones[B.tail]; tl.rotation.set(-0.12 * w - run * 0.5 + v.bell * 0.35 + Math.sin(t * 1.3) * 0.05, Math.sin(t * 1.9) * 0.16 * idle - s * 0.3 * w, Math.sin(t * 2.6) * 0.07 * idle - v.turn * 0.06);
    v.bagV += ((v.bagT - v.bag) * 160 - v.bagV * 13) * dt; v.bag += v.bagV * dt;
    const f = clamp(v.bag, -0.05, 1.25), bag = bones[B.bag];
    if (kind === 'player') { bag.scale.set(0.74 + f * 0.42, 0.72 + f * 0.36, 0.66 + f * 0.66); bones[B.bagTop].scale.setScalar(Math.max(0.001, clamp((f - 0.12) * 2.2, 0, 1))); }
    bag.rotation.x = v.bell * 0.16 * (1 + f); bag.rotation.z = -s * 0.05 * w * (1 + f);
    // 眨眼
    v.blink -= dt; if (v.blink < -0.12) v.blink = 1.6 + ((v.t * 7.3) % 3.4);
    bones[B.eyes].scale.y = st.stun ? 0.25 : v.blink < 0 ? 0.12 : st.scared ? 1.3 : 1;
    // 整体倾斜、眩晕、发抖
    body.rotation.z = -v.turn * 0.03; body.position.x = 0;
    if (st.stun) { v.stunT += dt; hips.rotation.z += Math.sin(v.stunT * 5) * 0.12; chest.rotation.z += Math.sin(v.stunT * 5 + 0.8) * 0.14; head.rotation.z += Math.sin(v.stunT * 5 + 1.6) * 0.3; head.rotation.x += 0.22; stars.visible = true; stars.rotation.y = v.stunT * 5; stars.rotation.z = Math.sin(v.stunT * 3) * 0.16; const q = Math.min(1, v.stunT * 6); stars.scale.setScalar(q); } else { stars.visible = false; v.stunT = 0; }
    if (st.scared) body.position.x = Math.sin(t * 47) * 0.008;
    // 坐姿：把臀部降到座面，脚自然前伸
    if (sit > 0.01) hips.position.y -= sit * 0.02;
    // 怀抱锚点：保持水平，只跟随身体起伏
    const hy = st.carry === 'two' ? 0.5 : 0.72; v.handY = damp(v.handY, hy, 10, dt); v.handZ = damp(v.handZ, st.carry === 'two' ? 0.6 : 0.46, 10, dt);
    anchors.hands.position.set(hips.position.x, v.handY + bob * 0.8 - cr + hopAdd, v.handZ);
  }
  animate(0.001, {});
  return { root, body, mesh, anchors, animate, setBag(f) { v.bagT = clamp(f, 0, 1); }, kind, height: K.scale * 1.7 };
}
