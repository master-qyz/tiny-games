// 角色：一个角色一个蒙皮网格，透明镜片单独画，骨骼动画全部程序化。模型见 characterParts.js
import * as THREE from 'three';
import { NOOK_POSE } from '../data/tune/models.js';
import { extrude, starPts, cachedGeo } from './kit.js';
import { toySkin, toyMat } from './materials.js';
import { damp, clamp, smooth, wrapAngle } from '../core/util.js';
import { BONES, B, KINDS, buildCharacter, characterLOD } from './characterParts.js';
import { uniform, cast, hasSuit, skinned, suitFace, suitLens } from './characterCast.js';
import { jointsOf, restOf, rootArms, tuneOf } from './castSkin.js';
import { SUIT_POSE, HOLD, SHIELD_SWAY, SUIT_HEIGHT } from '../data/tune/suit.js';
import { expression, skinFace } from './characterFace.js';
import { FACE, CAT_FIT as FIT } from '../data/tune/face.js';
import { REST } from './characterKit.js';
import { SKIN } from '../data/tune/skin.js';
import { toyTier } from './toyShader.js';
import { buildHero, gearPlan, pivots } from './characterGear.js';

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
const _at = new THREE.Vector3();
const N = 13; // L0..3 R4..7 lean8 headX9 headZ10 crouch11 sit12
const T = new Float32Array(N);
const load = (p) => { for (let i = 0; i < 4; i++) { T[i] = p.L[i]; T[4 + i] = p.R[i]; } T[8] = p.lean || 0; T[9] = p.headX || 0; T[10] = p.headZ || 0; T[11] = p.crouch || 0; T[12] = p.sit || 0; };

// 投影用几何体末尾附带的粗替身（userData.shade = [起点, 数量]）：画阴影前后切一下绘制区间，不多一次绘制，也不影响剪影
const shadeOn = (r, o, c, sc, g) => { const s = g.userData.shade; if (s) { g.drawRange.start = s[0]; g.drawRange.count = s[1]; } }, shadeOff = (r, o, c, sc, g) => { const s = g.userData.shade; if (s) { g.drawRange.start = 0; g.drawRange.count = s[0]; } };

// 基地里试新装备的小动作：(T 目标姿势, a 已过秒数) → [蹦起高度, 胸口扭转]。一个动作一秒半上下，自己收尾
const pulse = (a, t0, d) => { const p = (a - t0) / d; return p > 0 && p < 1 ? Math.sin(p * Math.PI) : 0; }, hold = (a, t1, r = 0.16) => smooth(clamp(a / r, 0, 1)) * (1 - smooth(clamp((a - t1) / 0.3, 0, 1)));
const mix = (T, i, v, k) => { T[i] += (v - T[i]) * k; }, armsTo = (T, k, L, R) => { for (let i = 0; i < 3; i++) { mix(T, i, L[i], k); mix(T, 4 + i, R[i], k); } T[3] *= 1 - k; T[7] *= 1 - k; };
const out = [0, 0], TRY = {
  hitch(T, a) { const h = hold(a, 1.1); armsTo(T, h, [0.75, 0.3, 2.1], [0.75, 0.3, 2.1]); const j = pulse(a, 0.24, 0.3) + pulse(a, 0.68, 0.3) * 0.8; T[11] += (pulse(a, 0.02, 0.26) + pulse(a, 0.5, 0.2)) * 0.1; T[8] += h * 0.12 - j * 0.14; out[0] = j * 0.13; out[1] = Math.sin(a * 9) * 0.1 * h; }, // 颠一颠背包
  fists(T, a) { const h = hold(a, 1.3), p = Math.sin(a * 15); armsTo(T, h, [1.15 + Math.max(0, p) * 0.45, 0.16, 1.75 - Math.max(0, p) * 1.6], [1.15 + Math.max(0, -p) * 0.45, 0.16, 1.75 - Math.max(0, -p) * 1.6]); T[8] += h * 0.12; T[11] += h * 0.05; out[0] = Math.abs(p) * 0.015 * h; out[1] = -p * 0.42 * h; }, // 组合拳
  flex(T, a) { const h = hold(a, 1.35), q = pulse(a, 0.5, 0.22) + pulse(a, 0.92, 0.22); armsTo(T, h, [1.35, 1.0, 1.6 + q * 0.5], [1.35, 1.0, 1.6 + q * 0.5]); T[8] -= h * 0.16; T[11] += q * 0.04; out[1] = Math.sin(a * 4.5) * 0.18 * h; }, // 亮肌肉
  proud(T, a) { const h = hold(a, 1.2); armsTo(T, h, [-0.25, 0.62, 1.35], [-0.25, 0.62, 1.35]); T[8] -= h * 0.17; T[9] -= h * 0.08; out[0] = pulse(a, 0.2, 0.24) * 0.05; out[1] = Math.sin(a * 5.2) * 0.34 * h; }, // 叉腰扭两下
  jump(T, a) { const u = pulse(a, 0.62, 0.62), c = pulse(a, 0.34, 0.3) + pulse(a, 1.2, 0.24); armsTo(T, u, [2.4, 0.6, 0.3], [2.4, 0.6, 0.3]); T[11] += c * 0.16; T[8] += c * 0.2; out[0] = u * 0.46 + (pulse(a, 0, 0.16) + pulse(a, 0.17, 0.16)) * 0.05; out[1] = 0; }, // 跺两下再高高跳起
  look(T, a) { const h = hold(a, 1.4); armsTo(T, h, [0.2, 0.35, 0.5], [1.9, 0.5, 1.85]); T[8] += h * 0.12; T[9] += h * 0.08; T[10] += Math.sin(a * 5) * 0.16 * h; out[0] = 0; out[1] = Math.sin(a * 5) * 0.4 * h; }, // 扶着目镜左右看
  zap(T, a) { const h = hold(a, 1.3), q = pulse(a, 0.45, 0.16) + pulse(a, 0.72, 0.16) + pulse(a, 0.99, 0.16); armsTo(T, h, [1.5 + q * 0.16, 0.02, 0.12 + q * 0.2], [0.7, 0.35, 1.2]); T[8] -= q * 0.1; out[0] = 0; out[1] = h * -0.3 - q * 0.1; }, // 抬腕射击
  reel(T, a) { const h = hold(a, 1.3); armsTo(T, h, [0.3, 0.3, 0.8], [0.35 + Math.sin(a * 13) * 0.45, 0.5, 1.0 + Math.cos(a * 13) * 0.45]); T[8] += h * 0.1; T[10] += h * 0.14; out[0] = Math.abs(Math.sin(a * 13)) * 0.012 * h; out[1] = h * 0.24; }, // 摇绞盘
  bore(T, a) { const h = hold(a, 1.3); armsTo(T, h, [2.0, 0.2, 1.9], [1.1, 0.0, 1.35]); T[8] += h * 0.34; T[11] += h * 0.07; out[0] = h * Math.sin(a * 60) * 0.008; out[1] = h * -0.12 + Math.sin(a * 47) * 0.02 * h; }, // 顶着钻机往前拱
  listen(T, a) { const h = hold(a, 1.3); armsTo(T, h, [-0.2, 0.55, 1.3], [2.0, 0.75, 2.05]); T[10] -= h * 0.2; T[8] += h * 0.05; out[0] = 0; out[1] = Math.sin(a * 3) * 0.2 * h; }, // 按着耳机听信号
};
// 装备带来的常驻姿势参数
const SPREAD = { none: 1, shoulder: 0.6, stack: 0.3, two: 0.3, push: 0.35, pull: 0.3 };

/** 眩晕星星圈 */
export const starGeo = () => cachedGeo('ch_stars', (k) => { for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; k.add(extrude(starPts(0.1, 0.045), 0.04, 0.012), i & 1 ? '#fff1c2' : '#ffc23d', 'glow', { x: Math.cos(a) * 0.36, z: Math.sin(a) * 0.36, ry: -a }); } });

/**
 * createCharacter({kind, color, seed, gear}) → { root, mesh, anchors, animate(dt,state), setBag(0..1), setGear(levels), kind, height }
 * kind: player | runner | muscle | smith | hacker | driver | guard | swat | civ
 * gear: 主角（player）的装备等级表 { backpack:3, gloves:1, … }（data/stages.js 的 gearLevels(state)），外形全由它决定；setGear 换装，剪影等共用几何体的子网格一起换
 * anchors: hands 怀抱位置（叠金条底部 / 抱画的底边，始终水平）、shoulder 扛袋（局部 +Y 指向身前，袋子横躺在右肩）、
 *          back 背后、head 头顶、light 保安手电灯头（+Z 为照射方向）
 * state: { speed, carry:'none|stack|shoulder|two|push|pull', action:'none|grab|pick|cut|smash|throw', stun, scared, lean,
 *          // 以下可选：action 还支持 'aim'(蓄力瞄准) 'kick' 'cheer' 'wave'，以及基地试装备用的 hitch fists flex proud jump look zap reel bore listen；sit:true 坐姿；turn 转身角速度(身体倾斜)；look 头部偏转(弧度) }
 */
export function createCharacter({ kind = 'player', color, seed = 0, gear = null, local = false, outfit = 0 } = {}) {
  const K = KINDS[kind] || KINDS.civ;
  const hero = kind === 'player'; let plan = hero ? gearPlan(gear) : null, planKey = hero ? JSON.stringify(plan.L) : '';
  const lod = toyTier.lod, geo = hero ? buildHero(plan) : buildCharacter(kind, color, seed);
  // 新模型的关节按自己的身材放，别人都用公用的骨架。legs 是下蹲时折的那段腿长
  const skin = skinned(kind), rest = skin ? restOf(kind) : REST, legs = skin && !hero ? rest[B.thighL][1] - rest[B.footL][1] : 0.48, dip = Math.min(1, legs / 0.48); // 腿短的蹲得浅，膝盖折的角度才和别人一样
  const bones = (skin ? jointsOf(kind) : BONES.map((b) => b.slice(2, 5))).map(([x, y, z]) => { const b = new THREE.Bone(); b.position.set(x, y, z); return b; });
  BONES.forEach(([, parent], i) => { if (parent >= 0) bones[parent].add(bones[i]); });
  // 不同体格：移动肩、胯关节
  if (!skin) { bones[B.armL].position.x *= K.bulk; bones[B.armR].position.x *= K.bulk; }
  const suit = cast.on && hasSuit(kind), shield = suit && kind === 'swat', lift = suit && !shield && SUIT_POSE[kind], fit = cast.on && SUIT_POSE[kind], hold = cast.on && HOLD[kind];
  const own = skin ? tuneOf(kind) : null; // 新模型胳膊长短不同，拿东西的角度另有一份
  // 手电和印章借闲着的钻头骨。握点就是拳心，空出双手时收到掌内，手本身不缩。
  const prop = own?.wear?.light ? B.handR : own?.wear?.stamp ? B.handL : null;
  if (prop) { bones[prop].add(bones[B.bit]); bones[B.bit].position.set(0, 0, 0); }
  // 几何副本共用 userData，制服只穿在当前人物身上，不能写回缓存。
  const cloth = own?.single && outfit ? uniform(kind, outfit) : null;
  const seated = suit && SUIT_POSE[kind].seated * K.scale / SUIT_HEIGHT[kind];
  if (suit) bones[B.head].name = BONES[B.head][0];
  if (skin) rootArms(bones, kind, [[B.armL, B.shL1, B.shL2], [B.armR, B.shR1, B.shR2]]);
  const profile = suitFace(kind), lens = skin ? null : suitLens(kind, bones, characterLOD(lod)), face = skin ? skinFace(bones, kind, profile) : cast.on && (hero || kind === 'guard' || profile) ? expression(bones, hero, profile) : null;
  const mesh = new THREE.SkinnedMesh(geo, cloth || geo.userData.mat || toySkin); let far = geo, near = null, size = 0; // near：镜头凑到脸前用的那份，头细得多，第一次凑近才拼
  mesh.add(bones[0]);
  mesh.updateMatrixWorld(true);
  const skel = new THREE.Skeleton(bones);
  mesh.bind(skel, new THREE.Matrix4());
  if (local && !hero) {
    // 旁人隔帧摆姿势。把骨骼留在人物本地，走位仍由模型矩阵每帧带动，挂点照常算世界坐标。
    mesh.bindMode = THREE.DetachedBindMode;
    // 这份骨表父骨排在子骨前。本地蒙皮只用局部矩阵，世界矩阵算到最后一个挂点就够了。
    // 单独取耳尖、手的位置仍走 three 的 updateWorldMatrix，临时挂上去的道具也跟着刷新。
    bones[0].updateMatrixWorld = () => {
      for (let i = 0; i < bones.length; i++) {
        const b = bones[i]; b.updateMatrix();
        if (!b.children.length) continue;
        b.matrixWorld.multiplyMatrices(b.parent.matrixWorld,b.matrix); b.matrixWorldNeedsUpdate = false;
        for (let j = 0; j < b.children.length; j++) if (!b.children[j].isBone) b.children[j].updateMatrixWorld(true);
      }
    };
    const up = bones.map((b) => bones.indexOf(b.parent)); // 谁长在谁身上按真的来：垫在膝盖、手肘里的骨头不照骨表
    const pose = bones.map(() => new THREE.Matrix4()), last = bones.map(() => new THREE.Matrix4()), out = new THREE.Matrix4();
    skel.update = () => {
      // 被扔出的袋子打中时，插件也会直接改骨头，不能只盯着 animate。
      if (skel.boneTexture) {
        let i = 0; while (i < bones.length && last[i].equals(bones[i].matrix)) i++;
        if (i === bones.length) return;
      }
      for (let i = 0; i < bones.length; i++) {
        const parent = up[i], m = last[i].copy(bones[i].matrix);
        if (parent < 0) pose[i].copy(m); else pose[i].multiplyMatrices(pose[parent], m);
        out.multiplyMatrices(pose[i], skel.boneInverses[i]).toArray(skel.boneMatrices, i*16);
      }
      if (skel.boneTexture) skel.boneTexture.needsUpdate = true;
    };
  }
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.7);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.onBeforeShadow = shadeOn; mesh.onAfterShadow = shadeOff;
  const free = () => { skel.dispose(); for (const g of [far, near]) if (g && g !== mesh.geometry) { g.removeEventListener('dispose', free); g.dispose(); } }; geo.addEventListener('dispose', free);
  const wear = (g) => { const old = mesh.geometry; if (g === old) return; mesh.geometry = g; if (g.userData.mat) mesh.material = g.userData.mat; lens?.wear(g === near); mesh.traverse((o) => { if (o !== mesh && o.geometry === old) o.geometry = g; }); }; // 剪影等子网格共用同一份几何体，一起换
  const prime = () => { if (own?.single) return far; if (!near) { near = hero ? buildHero(plan, true) : buildCharacter(kind, color, seed, true, false, profile ? lod : toyTier.lod); near.addEventListener('dispose', free); } return near; }, closeUp = () => wear(prime());
  if (face) mesh.userData.prime = [kind, prime, () => far]; // 黑幕里先拼好，免得镜头推过去时顿一下
  if (lens) mesh.onAfterRender = (r, s, cam, g) => { if (g.userData.mirror && cam.userData.cullKey === 'reflect') g.setDrawRange(0, g.userData.shade[0]); };
  if (face) mesh.onBeforeRender = (r, s, cam, g) => {
    if (cam.userData.cullKey === 'reflect' && g?.userData.mirror) { g.setDrawRange(...g.userData.mirror); return; }
    if (!own?.single && cam.isPerspectiveCamera && !s?.userData?.warming) size = Math.max(size, FACE.tall * cam.projectionMatrix.elements[5] / (2 * Math.max(.1, _at.setFromMatrixPosition(bones[B.head].matrixWorld).applyMatrix4(cam.matrixWorldInverse).z * -1)));
  };
  const root = new THREE.Group(), body = new THREE.Group();
  if (local && !hero) {
    // 藏起来的人不跟场景整棵刷新。重新露面时连挂件一起更新，单独取世界坐标仍走原来的接口。
    const update = root.updateMatrixWorld;
    root.updateMatrixWorld = function (force) { if (this.visible) update.call(this, force); };
  }
  body.scale.setScalar(K.scale); body.add(mesh); root.add(body);
  const anchor = (p, x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); p.add(o); return o; };
  const anchors = {
    hands: anchor(body, 0, 0.72, 0.37), back: anchor(bones[B.chest], 0, 0.12, -0.3),
    shoulder: anchor(bones[B.chest], -0.37 * K.bulk, fit?.sackY ?? 0.55, lift?.sackZ ?? -0.4), head: anchor(bones[B.head], 0, 0.68, 0),
    light: anchor(bones[B.handR], 0, -0.06, 0.2),
  };
  if (own?.load) anchors.shoulder.position.set(...own.load);
  else anchors.shoulder.rotation.x = 1.42;
  const stars = new THREE.Mesh(starGeo(), toyMat); stars.visible = false; stars.position.y = 0.62; bones[B.head].add(stars);

  const cur = new Float32Array(N); load(POSE.none); cur.set(T);
  const v = { ph: seed * 1.7, t: seed * 3.1, sp: 0, act: 'none', at: 0, bag: 0, bagT: 0, bagV: 0, blink: 2 + (seed % 5), stunT: 0, handY: 0.72, handZ: 0.46, sway: 0, bell: 0, bellV: 0, turn: 0, bit: 0, gy: 0.5, talk: 0 };
  const base = kind === 'guard' ? 'light' : kind === 'swat' ? 'shield' : 'none';
  // 转轴随装备走：雷达在杆顶、钻头在肩上、钞票从包口冒出来
  const repivot = () => { for (const [b, p] of pivots(plan)) { const q = rest[BONES[b][1]]; bones[b].position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]); skel.boneInverses[b].makeTranslation(-p[0], -p[1], -p[2]); } anchors.shoulder.position.y = 0.55 + plan.sack; if (face) { anchors.shoulder.position.x = FIT.loadX; anchors.shoulder.position.z = FIT.loadZ; } };
  /** 换装：只重建变了的零件；fine：基地特写用，重装也不省面。返回 true 表示外形真的换了 */
  function setGear(levels, fine = false) {
    if (!hero) return false; const next = gearPlan(levels); next.fine = fine; const key = JSON.stringify(next.L); if (key === planKey) return false; plan = next; planKey = key;
    const old = [far, near]; far = buildHero(plan); far.addEventListener('dispose', free); near = null; if (face && fine) closeUp(); else wear(far);
    for (const g of old) if (g) { g.removeEventListener('dispose', free); g.dispose(); } repivot(); return true;
  }
  if (hero) repivot();
  bones[B.bagTop].scale.setScalar(0.001);

  function animate(dt, st = {}) {
    dt = Math.min(dt, 0.1);
    if (size) { const range = mesh.userData.faceRange || FACE; if (size > range.near) closeUp(); else if (size < range.away && !plan?.fine) wear(far); size = 0; }
    const spd = st.speed || 0;
    v.t += dt; v.sp = damp(v.sp, Math.abs(spd), 12, dt);
    // 地牛后轮就在脚尖前，推车时迈小碎步。步频仍按实际速度走。
    const liftPose = own?.single && !st.stun && !st.scared && !st.sit && !st.pose && (!st.action || st.action === 'none') && own[st.carry], hauling = liftPose || own?.load && st.carry === 'shoulder' && !st.stun;
    const gait = hauling ? Math.min(v.sp, SKIN.steps.step) : face && plan && st.carry === 'push' ? Math.min(v.sp, FIT.step) : v.sp;
    const w = clamp(gait / 2.2, 0, 1), run = smooth(clamp((gait - 3.4) / 2.6, 0, 1));
    v.ph += dt * Math.sign(spd || 1) * (v.sp < 0.05 ? 0 : (Math.PI * 2 * v.sp) / (0.85 + v.sp * 0.2));
    const act = st.action || 'none';
    if (act !== v.act) { v.act = act; v.at = 0; } else v.at += dt;

    // —— 目标姿势
    let pose = POSE[st.carry && st.carry !== 'none' ? st.carry : base] || POSE.none;
    // 猫老板推地牛时两手扶着横把两头，给帽子和胸前的闪光弹留地方。
    if (face && plan && pose === POSE.push) pose = FIT.push;
    if (st.sit) pose = POSE.sit;
    if (act === 'cheer') pose = POSE.cheer;
    if (st.scared) pose = POSE.scared;
    if (st.stun) pose = POSE.stun;
    if (st.pose) pose = st.pose; // 外部姿势（平民、破门演出）
    load(pose);
    if (prop && kind === 'guard' && pose === POSE.sit) { T.set(SKIN.scene.sit); T.set(SKIN.scene.sit, 4); }
    if (T[11] && own?.crouch) T[11] = Math.min(T[11], own.crouch);
    if (T[11] && own?.bend) T[8] = Math.min(T[8], own.bend); // 披肩、大衣挡着，蹲和弯腰都别太深
    if (own?.hug && (pose === POSE.scared || pose.cower)) { T[2] = T[6] = own.hug[0]; T[1] = T[5] = own.hug[1]; if (own.hug[2]) T[0] = T[4] = own.hug[2]; } // 新猫头大，抱头时手贴在兜帽外面
    let rate = st.rate || 13, footKick = 0, hopAdd = 0, chestY = 0;
    const t = v.t, at = v.at;
    if (!st.stun && !st.scared) {
      if (act === 'grab') { // 双手轮流往包里搂
        const s = Math.sin(t * 15), c = Math.sin(t * 15 + 0.7); rate = 30;
        T[0] = 1.25 + s * 0.55; T[2] = 0.55 - c * 0.4; T[4] = 1.25 - s * 0.55; T[6] = 0.55 + c * 0.4; T[1] = T[5] = -0.02; T[3] = T[7] = 0; T[8] += 0.24; chestY = s * 0.3; hopAdd = Math.abs(s) * 0.02;
        if (st.reachY != null) { const p = NOOK_POSE.grip, d = clamp(p.height - st.reachY, -1, 1); T[0] -= d * p.arm; T[4] -= d * p.arm; T[8] += d * p.lean; T[11] += Math.max(0, d) * p.squat; }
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
      } else if (act === 'cheer') { hopAdd = Math.abs(Math.sin(t * 9)) * 0.14; T[0] += Math.sin(t * 9) * 0.25; T[4] -= Math.sin(t * 9) * 0.25; } else if (TRY[act]) { TRY[act](T, at); hopAdd = out[0]; chestY = out[1]; rate = 26; } else if (act === 'wave') { T[4] = 2.75; T[5] = 0.5 + Math.sin(t * 11) * 0.3; T[6] = 0.45; T[7] = 0; }
    }
    // 扛袋时手掌从下方兜住袋底，拳套比空手厚。
    if (face && plan && pose === POSE.shoulder && act === 'none') { T[5] = plan.L.gloves ? FIT.elbow : FACE.spreadBag; T[4] += plan.L.gloves ? FIT.reach : FACE.sack; if (!plan.L.gloves) T[6] = FACE.bend; }
    if (hauling && pose === POSE.shoulder) { T.set(own.sack, 4); T[10] = SKIN.steps.roll; }
    else if (liftPose) { T[0] = T[4] = liftPose[0]; T[1] = T[5] = liftPose[1]; T[2] = T[6] = liftPose[2]; T[3] = T[7] = 0; T[8] = liftPose[3]; T[9] = SKIN.steps.nod; if (own.right?.[st.carry]) T.set(own.right[st.carry], 4); }
    else if (fit && pose === POSE.shoulder && act === 'none') { T.set(fit.sack, 4); T[10] = fit.sackTilt ?? T[10]; }
    else if (hold && act === 'none' && (pose === POSE.two || (fit && pose === POSE.stack))) { const a = pose === POSE.two ? own?.two || hold : own?.stack || fit.stack; T[0] = T[4] = a[0]; T[1] = T[5] = a[1]; T[2] = T[6] = a[2]; T[8] = a[3]; }
    if (plan && !TRY[act]) { const k = plan.wide * (st.sit || st.pose ? 0.4 : SPREAD[st.carry] ?? 1); T[1] += k; T[5] += st.carry === 'shoulder' ? k * 0.2 : k; } // 手套大、腰上挂满东西：胳膊往外撇
    for (let i = 0; i < N; i++) cur[i] = damp(cur[i], T[i], rate, dt);

    // —— 步态
    const s = Math.sin(v.ph), c = Math.cos(v.ph), heavy = st.carry === 'push' || st.carry === 'pull' ? 1 : 0, idle = 1 - w;
    const A = w * (0.62 + run * 0.38 - heavy * 0.1) * (own?.short ? SKIN.steps.stride : 1), Kn = w * (0.75 + run * 0.85) * (own?.short ? SKIN.steps.knee : 1), sit = cur[12], cr = own?.crouch ? cur[11] : cur[11] * dip;
    const cth = Math.acos(clamp(1 - cr / legs, -1, 1)), thigh = cth + sit * 1.45, knee = cth * 2 + sit * 1.45; // 下蹲：大腿前抬、小腿后折
    const bL = bones[B.thighL], bR = bones[B.thighR], kL = bones[B.shinL], kR = bones[B.shinR];
    bL.rotation.x = -s * A - thigh; bR.rotation.x = s * A - thigh - footKick * (1 - w);
    kL.rotation.x = 0.06 * w + Kn * Math.max(0, c) ** 1.3 + knee; kR.rotation.x = 0.06 * w + Kn * Math.max(0, -c) ** 1.3 + knee + Math.max(0, -footKick);
    bL.rotation.z = 0.05 + cr * 0.6; bR.rotation.z = -bL.rotation.z;
    const flat = own?.single ? cth : 0; // 低面角色的鞋是硬的，蹲下时脚掌放平，不然鞋尖扎进地里
    bones[B.footL].rotation.x = clamp(-(bL.rotation.x + kL.rotation.x - flat) * 0.75, -0.7, 0.9) - flat + Math.max(0, -s) * 0.35 * w;
    bones[B.footR].rotation.x = clamp(-(bR.rotation.x + kR.rotation.x - flat) * 0.75, -0.7, 0.9) - flat + Math.max(0, s) * 0.35 * w;
    const bob = w * (0.018 * Math.cos(v.ph * 2) + run * 0.055 * (0.5 + 0.5 * Math.cos(v.ph * 2 - 0.6))) - w * 0.012;
    const hips = bones[B.hips], chest = bones[B.chest], head = bones[B.head];
    const breath = Math.sin(t * 2.1) * 0.006 * idle;
    hips.position.y = rest[B.hips][1] + bob - cr + hopAdd;
    hips.position.x = s * 0.02 * w + Math.sin(t * 0.9) * 0.008 * idle;
    hips.rotation.y = -s * 0.16 * w; hips.rotation.z = c * 0.045 * w * (1 - run * 0.4);
    v.turn = damp(v.turn, clamp(st.turn || 0, -6, 6), 8, dt);
    const lean = cur[8] + (st.lean || 0) + (hauling ? 0 : w * 0.05 + run * 0.17 * (cur[8] > -0.05 ? 1 : 0.4));
    hips.rotation.x = lean * 0.35;
    if (flat) { const k = lean * 0.35 * Math.min(1, cr * 10); bones[B.footL].rotation.x -= k; bones[B.footR].rotation.x -= k; } // 弯腰时胯带着腿一起倾，脚再扳回来
    chest.rotation.x = lean * 0.65 + Math.sin(v.ph * 2) * 0.02 * w;
    chest.rotation.y = s * 0.26 * w + chestY; chest.rotation.z = -hips.rotation.z * 1.4 + v.turn * 0.035;
    if (hauling) { hips.rotation.y *= SKIN.steps.sway; chest.rotation.y *= SKIN.steps.sway; chest.rotation.z *= SKIN.steps.sway; hips.rotation.z *= SKIN.steps.sway; }
    chest.scale.y = 1 + breath * 2;
    head.rotation.x = cur[9] - lean * 0.72 + Math.sin(v.ph * 2 + 0.8) * 0.025 * w;
    head.rotation.y = -chest.rotation.y * 0.8 + clamp(wrapAngle(st.look || 0), -1.1, 1.1) + Math.sin(t * 0.53) * 0.12 * idle * (act === 'none' && !st.carry ? 1 : 0.2);
    head.rotation.z = cur[10] - chest.rotation.z * 0.7 + Math.sin(t * 1.1) * 0.02 * idle;
    // 手臂
    const aL = bones[B.armL], aR = bones[B.armR], sw = 0.62 * w + run * 0.42;
    aL.rotation.set(-(cur[0] - s * sw * cur[3]), 0, cur[1] + breath * 3); aR.rotation.set(-(cur[4] + s * sw * cur[7]), 0, -cur[5] - breath * 3);
    if (own?.single) {
      const reach = liftPose || st.press ? SKIN.steps.reach : 0;
      aL.position.z = rest[B.armL][2] - rest[B.chest][2] + reach; aR.position.z = rest[B.armR][2] - rest[B.chest][2] + reach;
    }
    // 手举过肩时让出帽沿和耳朵。扛袋要保留原来抓袋的角度。
    if (!liftPose && (face || lift) && st.carry !== 'shoulder') {
      const spread = own?.spread ?? (lift ? lift.spread : FACE.spread + (plan?.wide || 0) + (own?.root.out || 0));
      if (-aL.rotation.x > FACE.salute) aL.rotation.z = Math.max(aL.rotation.z, spread * smooth(clamp((-aL.rotation.x - FACE.salute) / FACE.lift, 0, 1)));
      if (-aR.rotation.x > FACE.salute) aR.rotation.z = Math.min(aR.rotation.z, -spread * smooth(clamp((-aR.rotation.x - FACE.salute) / FACE.lift, 0, 1)));
    }
    bones[B.foreL].rotation.x = -(cur[2] + run * 0.95 * cur[3] + Math.max(0, -s) * 0.25 * w * cur[3]); bones[B.foreR].rotation.x = -(cur[6] + run * 0.95 * cur[7] + Math.max(0, s) * 0.25 * w * cur[7]);
    bones[B.handL].rotation.set(shield && !st.stun ? -aL.rotation.x - bones[B.foreL].rotation.x - lean + v.bell * SHIELD_SWAY : 0, 0, 0);
    // 手电始终指向前方
    bones[B.handR].rotation.x = kind === 'guard' && !prop && !st.stun ? -aR.rotation.x - bones[B.foreR].rotation.x - lean : 0;
    if (prop) {
      const stamp = prop === B.handL, o = bones[B.bit], arm = stamp ? aL : aR;
      o.scale.setScalar((stamp ? !st.stamping : hauling || st.sit || st.pose || st.scared || st.stun) ? .001 : 1);
      o.rotation.x = -arm.rotation.x - bones[prop - 1].rotation.x - lean;
    }
    // 耳朵/帽饰、背包的弹簧摆动
    const drive = bob * 14 + Math.sin(v.ph * 2) * 0.1 * w - v.bell * 1;
    v.bellV += (drive * 60 - v.bellV * 7) * dt; v.bell += v.bellV * dt; v.bell = clamp(v.bell, -0.5, 0.5);
    bones[B.ear].rotation.x = -v.bell * 0.5 - run * 0.28;
    const tl = bones[B.tail]; tl.rotation.set(-0.12 * w - run * 0.5 + v.bell * 0.35 + Math.sin(t * 1.3) * 0.05, Math.sin(t * 1.9) * 0.16 * idle - s * 0.3 * w, Math.sin(t * 2.6) * 0.07 * idle - v.turn * 0.06);
    if (face && plan) {
      const f = FIT.wag;
      tl.rotation.x += w * f.walk + run * f.run; tl.rotation.y += w * (f.arc * s + (1 - s) * f.out); tl.rotation.z -= run * f.tilt;
      tl.scale.set(1 + run * f.wide, 1, 1 + run * f.long); tl.position.z = REST[B.tail][2] - w * f.trail; tl.position.y = REST[B.tail][1] - REST[B.hips][1] + Math.min(0, lean) * f.lower;
    }
    v.bagV += ((v.bagT - v.bag) * 160 - v.bagV * 13) * dt; v.bag += v.bagV * dt;
    const f = clamp(v.bag, -0.05, 1.25), bag = bones[B.bag];
    if (plan) {
      const F = plan.fill; bag.scale.set(F[0] + f * (F[1] - F[0]), F[2] + f * (F[3] - F[2]), F[4] + f * (F[5] - F[4])); bones[B.bagTop].scale.setScalar(Math.max(0.001, clamp((f - 0.12) * 2.2, 0, 1)));
      if (plan.dish) bones[B.dish].rotation.y = (t * 1.5) % (Math.PI * 2);
      if (plan.bit) { v.bit += dt * (act === 'bore' || act === 'cut' || act === 'pick' ? 26 : 1.2 + v.sp * 0.6); bones[B.bit].rotation.z = v.bit % (Math.PI * 2); }
      if (plan.gyro) { const g = bones[B.gyro], up = st.carry === 'stack'; v.gy = damp(v.gy, up ? 0 : st.carry === 'two' || st.carry === 'push' || st.carry === 'pull' ? 1.5 : 0.5, 9, dt); g.rotation.set(-hips.rotation.x + (up ? 0 : 0.1 + v.bell * 0.2), v.gy - hips.rotation.y, 0); }
      if (plan.coat) bones[B.coat].rotation.set(w * 0.14 + run * 0.62 + sit * 1.2 - v.bell * 0.7 + Math.max(0, lean) * 0.4, 0, Math.sin(t * 1.7) * 0.03 * idle - v.turn * 0.03 + s * 0.06 * w);
    }
    if (face && plan) bag.position.z = REST[B.bag][2] - (plan.L.backpack ? 0 : FIT.smallBag);
    bag.rotation.x = v.bell * (face && plan?.L.backpack ? FIT.sway : 0.16) * (1 + f); bag.rotation.z = -s * 0.05 * w * (1 + f);
    // 眨眼
    v.blink -= dt; if (v.blink < -0.12) v.blink = 1.6 + ((v.t * 7.3) % 3.4);
    if (!skin) bones[B.eyes].scale.y = st.stun ? 0.25 : v.blink < 0 ? 0.12 : st.scared ? 1.3 : 1;
    if (face) {
      v.talk = Math.max(0, v.talk - dt); face(dt, st, t, v.blink < 0, v.talk);
      bones[B.ear].rotation.x *= hero ? FACE.ear : profile?.ear ?? 0;
    }
    // 整体倾斜、眩晕、发抖
    if (seated) body.scale.setScalar(K.scale + (seated - K.scale) * sit);
    body.rotation.z = -v.turn * 0.03; body.position.x = 0;
    if (st.stun) { v.stunT += dt; hips.rotation.z += Math.sin(v.stunT * 5) * 0.12; chest.rotation.z += Math.sin(v.stunT * 5 + 0.8) * 0.14; head.rotation.z += Math.sin(v.stunT * 5 + 1.6) * 0.3; head.rotation.x += 0.22; stars.visible = true; stars.rotation.y = v.stunT * 5; stars.rotation.z = Math.sin(v.stunT * 3) * 0.16; const q = Math.min(1, v.stunT * 6); stars.scale.setScalar(q); } else { stars.visible = false; v.stunT = 0; }
    if (st.scared) body.position.x = Math.sin(t * 47) * 0.008;
    // 坐姿：把臀部降到座面，脚自然前伸
    if (sit > 0.01) { hips.position.y -= sit * (own?.sink ?? lift?.sink ?? 0.02); head.rotation.x += sit * (lift?.nod ?? 0); }
    // 怀抱锚点：保持水平，只跟随身体起伏
    const hy = liftPose?.[5] ?? (st.carry === 'two' ? 0.5 : 0.72); v.handY = damp(v.handY, hy, 10, dt); v.handZ = damp(v.handZ, liftPose?.[4] ?? (st.carry === 'two' ? (face && plan && !plan.L.gloves ? FACE.hold : own?.two?.[4] ?? hold?.[4] ?? 0.6) : st.carry === 'stack' ? hold?.[5] ?? 0.46 : 0.46), 10, dt);
    anchors.hands.position.set(hips.position.x, v.handY + bob * 0.8 - cr + hopAdd, v.handZ);
  }
  animate(0.001, {});
  return { root, body, mesh, lens: lens?.sheet, anchors, animate, closeUp, /** 带贴图的新角色：额头比旧的高，往脸上贴东西要看它 */ skin, setBag(f) { v.bagT = clamp(f, 0, 1); }, /** 冒一句话，嘴跟着动，话长就多动一会儿 */ speak(text) { v.talk = clamp(String(text).length * SKIN.talk.each, ...SKIN.talk.secs); }, setGear, get plan() { return plan; }, kind, height: K.scale * 1.7 };
}
/** 黑幕里每种角色先拼一份细头，一份一歇；同种的其余人真凑近了再拼 */
export async function primeFaces(scene, rest) {
  const all = new Map(); scene.traverse((o) => { const p = o.userData.prime; if (typeof p?.[1] === 'function' && !all.has(p[0])) all.set(p[0], p[1]); });
  for (const prime of all.values()) { await rest(); prime(); }
}
