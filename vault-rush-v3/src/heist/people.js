// 银行里的人：柜员、职员、来办事的客人，还有那颗红色报警钮。
// 破门前各忙各的；门一炸开每人按自己的节奏反应（跳起、举手、扔东西、抱头跑开），离报警钮最近的柜员冲过去拍下去；
// 之后蹲在地图给的角落里发抖、探头，玩家跑过或保安闯进来会吓一缩。没有碰撞，不参与任何玩法。
// 特殊地点：地图可以一个人都没有（people 是空的）、没有报警钮（alarm 不写）；地点卡片的 people 决定请谁来、说什么：{ guest:[客人种类…], teller, clerk, fear:[…], glad:[…] }，写几样换几样。
// 地图里带 out:[cx,cz] 的人受惊以后跑到院子里站着看热闹，不蹲。
import * as THREE from 'three';
import { clamp, dampAngle, wrapAngle, makeRng, easeOutBack } from '../core/util.js';
import { createCharacter } from '../art/characters.js';
import { reach } from '../art/reach.js';
import { B } from '../art/characterKit.js';
import { SKIN } from '../data/tune/skin.js';
import { neighbour } from '../art/neighbours.js';
import { CIV_POSE as P, newspaper, handbag, purse } from '../art/characterCivs.js';
import { box, cyl, sphere, taper, soft, cachedGeo, cachedMesh } from '../art/kit.js';
import { toyInst, textTex, fitText, texMat, canvasTex } from '../art/materials.js';
import { toyTier } from '../art/toyShader.js';
import { L, tr } from '../i18n.js';

/** 每家银行的客人是谁（按 people 里 guest 的顺序取）。地点卡片写了 people.guest 的用它的 */
const GUEST = [['granny', 'courier', 'reader'], ['courier', 'granny', 'reader'], ['lady', 'reader', 'tourist'], ['reader', 'courier', 'granny'], ['tourist', 'lady', 'granny'], ['reader', 'lady', 'courier']];
const CAP = [4, 5, 6, 7], FACE = { S: 0, E: Math.PI / 2, N: Math.PI, W: -Math.PI / 2 };
const FEAR = [L('别踩我！', "Don't step on me!"), L('我什么都没看见', "I didn't see a thing"), L('拿了快走吧……', 'Take it and go...'), L('吓死我了！', 'You scared me!'), L('别看我，我是盆栽', "Don't look at me. I'm a potted plant")], GLAD = [L('保安来啦！', "Guards are here!"), L('在那边！', 'Over there!')];
const _o = { x: 0, z: 0 }, _a = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

/** 拍按钮时整个人跳起来压上去：u 离拍下还有几秒 → 离地高度 */
const leap = (u) => (u > 0.44 ? 0 : u > 0.1 ? 0.56 * Math.sin(((0.44 - u) / 0.34) * Math.PI * 0.5) : u > 0 ? 0.36 + 0.2 * (u / 0.1) : 0.36 * clamp(1 + (u + 0.45) * 5, 0, 1));

// 报纸的外边往里折，手提包的提梁低于报纸。东西留在身上这一层，两只手抬多高就跟多高，撒手后沿用原来的抛物线。
export function civilianItem(ch) {
  const kind = ch.kind;
  const it = kind === 'reader' ? ['ppl_news', newspaper, [0, 0.98, 0.5], [-0.35, Math.PI, 0]] : kind === 'granny' || kind === 'lady' ? [...(kind === 'lady' && neighbour(kind) ? ['ppl_purse', purse] : ['ppl_bag', handbag]), [0, 0.55, 0.36], [0, 0, 0]] : null;
  if (it) { const m = cachedMesh(it[0], it[1]); if (kind === 'granny' && neighbour(kind)) m.castShadow = false; m.position.set(...it[2]); m.rotation.set(...it[3], 'YXZ'); ch.body.add(m); const grip = ch.skin && neighbour(kind) && SKIN.who[kind]?.grip, arm = grip && [...grip.slice(0,3), 0];
    return { m, grip, pose: grip && { L: arm, R: arm, lean: grip[3], headX: kind === 'reader' ? P.read.headX : 0 }, pos: it[2], rot: it[3], flat: kind === 'reader', on: true, vx: 0, vy: 0, vz: 0, w: 0, y: 0 }; }
  return null;
}
const _left = new THREE.Vector3(), _right = new THREE.Vector3();
export function gripItem(ch, it, writing = false) {
  const b = ch.mesh.skeleton.bones, m = it.m, grip = it.grip;
  b[B.handL].getWorldPosition(_left); b[B.handR].getWorldPosition(_right);
  ch.body.worldToLocal(_left); ch.body.worldToLocal(_right);
  _a.set(0, grip[4], grip[5]).applyQuaternion(m.quaternion);
  m.position.lerpVectors(_left, _right, writing ? 0 : .5).sub(_a);
  if (writing) m.position.x -= grip[6];
}

export class People {
  constructor(S) {
    this.S = S; this.t = 0; this.list = []; this.air = []; this.say = 6; this.lit = false; this.heard = false; this.cast = { guest: GUEST[S.run.skin] || GUEST[0], teller: 'teller', clerk: 'clerk', fear: FEAR, glad: GLAD, ...S.run.place.people }; const map = S.level.map, G = S.grid, r = makeRng(S.run.skin * 31 + 7), cap = CAP[S.engine.tier];
    this.root = new THREE.Group(); this.root.name = 'people'; S.scene.add(this.root); if (map.alarm) this._post(map.alarm); else { this.at = new THREE.Vector3(G.front.x, 1, G.front.z); this.op = { x: G.front.x, z: G.front.z + 1 }; this.opYaw = this.yaw = 0; } // 没有报警钮的地方
    // 按报警钮的人：离得最近的柜员 / 职员；其余的人里客人和职员穿插着取，低档少几个
    const C = this.cast, src = (map.people || []).map((p) => ({ ...p, x: G.X(p.at[0]), z: G.Z(p.at[1]) })), D = (p) => Math.hypot(p.x - this.op.x, p.z - this.op.z), staff = src.filter((p) => p.role !== 'guest').sort((a, b) => D(a) - D(b)), guest = src.filter((p) => p.role === 'guest'), pick = [];
    while (pick.length < cap && (staff.length || guest.length)) { if (staff.length) pick.push(staff.shift()); if (guest.length && pick.length < cap) pick.push(guest.shift()); }
    const { lod } = toyTier, lean = S.engine.tier === 2 ? 0.74 : lod; let gi = 0; pick.forEach((p, i) => { toyTier.lod = i ? lean : lod; /* 高档只有按报警钮的那位给特写，用足面数 */ this._add(p, p.kind || (p.role === 'guest' ? C.guest[gi++ % C.guest.length] : p.role === 'teller' ? C.teller : C.clerk), i, r); }); toyTier.lod = lod; this.slapper = this.list[0]; if (this.slapper) { const p = this.slapper; p.toOp = this._path(p.x0, p.z0, this.op.x, this.op.z); p.toHide = this._path(this.op.x, this.op.z, p.hx, p.hz); }
    // 头顶的「！」：一个实例化网格，只在破门那一下出现
    const g = cachedGeo('ppl_mark', (k) => { k.add(taper(0.16, 0.44, 0.1, 0.27, 0.13, 0.03), '#ff4a26', 'gloss', { y: 0.4, ao: 0 }); k.add(sphere(0.095, 12, 9), '#ff4a26', 'gloss', { y: 0.06, ao: 0 }); k.add(taper(0.26, 0.56, 0.06, 0.39, 0.06, 0.02), '#fff3d8', 'satin', { y: 0.4, z: -0.05, ao: 0 }); k.add(cyl(0.145, 0.145, 0.06, 16, 0.01), '#fff3d8', 'satin', { y: 0.06, z: -0.05, rx: Math.PI / 2, ao: 0 }); });
    this.mark = new THREE.InstancedMesh(g, toyInst, Math.max(1, this.list.length)); this.mark.frustumCulled = false; this.mark.visible = false; this.root.add(this.mark);
  }
  _path(ax, az, bx, bz) { const p = this.S.grid.path(ax, az, bx, bz) || [{ x: ax, z: az }, { x: bx, z: bz }]; let L = 0; for (let i = 1; i < p.length; i++) L += p[i].l = Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z); p.L = L; return p; }
  _add(d, kind, i, r) {
    const S = this.S, G = S.grid, ch = createCharacter({ kind, outfit: this.list.filter((p) => p.kind === kind).length, local: S.engine.mobile, seed: i + S.run.skin * 3 }), [hcx, hcz] = d.out || d.hide, hx = G.X(hcx), hz = G.Z(hcz); this.root.add(ch.root);
    const p = { ch, kind, role: d.role, i, x: d.x, z: d.z, x0: d.x, z0: d.z, yaw: FACE[d.face], hx, hz, out: !!d.out, hyaw: d.out ? 0 : (r() - 0.5) * 1.3, st: 'calm', t: r() * 3, y: 0, vy: 0, del: 0, cd: 0, sp: 0, seg: 1, sd: 0, ph: r() * 6, own: { L: [0.9, 0.1, 0.8, 0], R: [0.9, 0.1, 0.8, 0], lean: 0.06, headX: 0.16 }, s: { speed: 0, pose: null, rate: 13, look: 0, scared: false, action: 'none' }, item: null };
    const room = ch.skin && SKIN.who[kind]?.hide;
    if (room && !p.out) { const at = { x: hx, z: hz }; G.resolve(at, room, { circles: false }); p.hx = at.x; p.hz = at.z; } // 给保温箱留出靠墙的空隙
    p.away = this._path(d.x, d.z, p.hx, p.hz);
    p.item = civilianItem(ch);
    if (p.item?.grip) { p.s.pose = p.item.pose; ch.animate(.1, { pose: p.s.pose, rate: Infinity }); gripItem(ch, p.item); }
    this.list.push(p); this._place(p);
  }
  _place(p) { const r = p.ch.root; r.position.set(p.x, p.y, p.z); r.rotation.y = p.yaw; }

  // ---------------------------------------------------------------- 报警钮：柜台上（或立柱上）的大红蘑菇头，旁边一盏小红灯
  _post(a) {
    const S = this.S, G = S.grid, [cx, cz, q] = a, x = G.X(cx), z = G.Z(cz), yaw = (q * Math.PI) / 2, on = S.level.plan.props.find((p) => p.h > 0.6 && p.h < 1.15 && Math.abs(p.x - x) < (Math.abs(Math.sin(p.yaw)) > 0.5 ? p.d : p.w) / 2 && Math.abs(p.z - z) < (Math.abs(Math.sin(p.yaw)) > 0.5 ? p.w : p.d) / 2), y = on ? on.h : 0.94;
    const g = (this.post = new THREE.Group()); g.position.set(x, 0, z); g.rotation.y = yaw; this.root.add(g); this.at = new THREE.Vector3(x, y + 0.2, z); this.yaw = yaw;
    const key = 'ppl_post' + (on ? 1 : 0), body = (m) => (k) => { // m：小红灯在按钮的哪一侧
      if (!on) { k.add(cyl(0.3, 0.34, 0.1, 20, 0.02), '#5a4038', 'satin', { y: 0.05 }); k.add(cyl(0.11, 0.15, 0.76, 16, 0.01), '#d9a441', 'brass', { y: 0.46 }); }
      k.add(soft(0.62, 0.14, 0.5, 0.05), '#ffc23d', 'gloss', { y: y + 0.07 }); for (let i = 0; i < 6; i++) k.add(box(0.05, 0.1, 0.505, 0.004), '#2f2420', 'satin', { x: -0.255 + i * 0.102, y: y + 0.065, rz: 0.5, ao: 0 }); k.add(soft(0.52, 0.05, 0.42, 0.02), '#fff3d8', 'gloss', { y: y + 0.155 });
      k.add(cyl(0.185, 0.2, 0.05, 24, 0.012), '#d9a441', 'brass', { x: -0.06 * m, y: y + 0.2 }); k.add(cyl(0.02, 0.02, 0.26, 8, 0), '#d9a441', 'brass', { x: 0.21 * m, y: y + 0.29, z: -0.12 }); k.add(cyl(0.085, 0.09, 0.05, 14, 0.01), '#5a4038', 'satin', { x: 0.21 * m, y: y + 0.42, z: -0.12 });
    }, b = cachedMesh(key, body(1)); g.add(b); this.parts = [b]; this.flip = () => { b.geometry = cachedGeo(key + 'm', body(-1)); for (const o of this.parts) o.position.x *= -1; };
    this.btn = cachedMesh('ppl_btn', (k) => { k.add(sphere(0.165, 20, 12), '#f0301a', 'gloss', { sy: 0.62, ao: 0 }); k.add(cyl(0.165, 0.165, 0.05, 20, 0.01), '#c41f0e', 'gloss', { y: -0.02 }); }); this.btn.position.set(-0.06, y + 0.265, 0); this.by = y + 0.265; g.add(this.btn);
    this.lampM = new THREE.MeshStandardMaterial({ color: '#8c1f12', emissive: '#ff2a12', emissiveIntensity: 0.1, roughness: 0.3 }); const L = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 10), this.lampM); L.position.set(0.21, y + 0.5, -0.12); L.scale.y = 1.15; g.add(L); this.parts.push(this.btn, L);
    // 按下之后地上一圈一圈的红光；俯视镜头里一眼就找得到是哪儿在响
    const t = canvasTex(64, 64, (c) => { const q2 = c.createRadialGradient(32, 32, 0, 32, 32, 32); c.fillStyle = '#000'; c.fillRect(0, 0, 64, 64); q2.addColorStop(0, '#fff'); q2.addColorStop(0.3, '#8c8c8c'); q2.addColorStop(1, '#000'); c.fillStyle = q2; c.fillRect(0, 0, 64, 64); });
    const pg = new THREE.PlaneGeometry(1, 1); pg.rotateX(-Math.PI / 2); this.glow = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ map: t, color: '#ff2a10', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); this.glow.position.y = y + 0.03; this.glow.scale.setScalar(4.2); this.glow.renderOrder = 5; this.glow.visible = false; g.add(this.glow); S.rf.hide.push(this.glow);
    if (!on) { const tm = texMat('ppl_lbl', () => textTex(192, 96, (c, W, H) => fitText(c, tr('报警', 'ALARM'), W / 2, H / 2 + 4, W * 0.92, 78, { color: '#c41f0e' })), { transparent: true, polygonOffset: true }), q2 = new THREE.Mesh(cachedGeo('ppl_lblq', () => new THREE.PlaneGeometry(0.3, 0.15)), tm); q2.position.set(-0.06, y + 0.183, 0.17); q2.rotation.x = -Math.PI / 2; g.add(q2); this.parts.push(q2); }
    // 拍按钮的人站哪：朝向那一侧，被家具顶开就让一让
    const o = (this.op = { x: x + Math.sin(yaw) * 0.62, z: z + Math.cos(yaw) * 0.62 }); G.resolve(o, 0.3, { circles: false }); this.opYaw = Math.atan2(x - o.x, z - o.z);
  }
  /** 小红灯立在按钮的镜头一侧时会正好盖住按钮：换到另一侧 */
  lampAway(c) { if (!this.parts) return; const s = Math.sin(this.yaw), k = Math.cos(this.yaw), dx = c.x - this.at.x, dz = c.z - this.at.z; if (dx * k - dz * s > 0.2 && this.parts[2].position.x > 0) this.flip(); }
  /** 警报按下 */
  press() { if (!this.glow) return; this.lit = true; this.pt = 0; this.glow.visible = true; }

  // ---------------------------------------------------------------- 演出
  /** 听见外面的动静：抬头往门口看 */
  hear() { this.heard = true; }
  /** 门外咚的一声、门没开：各忙各的人原地一哆嗦 */
  jolt() { this.heard = true; for (const p of this.list) if (p.st === 'calm') p.jt = 0.3 + (p.i % 3) * 0.05; }
  /**
   * 门炸开。slapIn / cutIn：几秒后报警钮要被拍下 / 镜头切到柜员
   * o（只有全套演出给）：busy 这位还在填单子，镜头切走以后才反应过来 · cover 这位抱过一盆绿植躲在后头抖 · tries [[第几秒, 往哪边 ±1]…] 手抖，先拍错几样，离按钮 side × reach 米
   */
  bang(slapIn, cutIn, fast = false, o = {}) {
    this.mt = 0; this.mark.visible = true; const f = this.S.grid.front, hits = [...(o.tries || []), [slapIn, 0]], first = hits[0][0]; this.hits = hits; this.reach = o.reach || 0; this.wrong = o.wrong; this.free = cutIn + 0.25;
    for (const p of this.list) {
      p.st = 'startle'; p.t = 0; p.del = 0.03 + p.i * 0.055; p.hold = (fast ? 0.35 : 0.72) + (p.i % 3) * 0.2; p.dyaw = Math.atan2(f.x - p.x, f.z - p.z); p.s.look = 0;
      if (p === this.slapper) { p.hold = Math.min(0.42, first * 0.3); p.hi = 0; p.run = p.toOp; p.goal = 'op'; p.spd = Math.max(2.6, p.toOp.L / Math.max(0.25, first - p.hold - p.del - 0.42)); } else { p.run = p.away; p.goal = 'hide'; p.spd = 3.6 + (p.i % 3) * 0.5; if (p.stay) p.hold = Math.max(p.hold, cutIn - p.del); }
      if (p === o.busy) { p.st = 'busy'; continue; } if (p === o.cover) p.cover = true; if (p.item) this._toss(p);
    }
    this.clock = 0; this.S.audio.play('gasp', { vol: 0.9 });
  }
  /** 手里的东西脱手：报纸往上飘，手提包往旁边掉 */
  _toss(p) { const o = p.item, m = o.m; if (!o.on) return; o.on = false; m.getWorldPosition(_a); this.root.attach(m); const s = p.i & 1 ? 1 : -1; o.vx = s * (o.flat ? 0.9 : 1.5); o.vz = o.flat ? 0.7 : 0.9; o.vy = o.flat ? 4.6 : 3.4; o.w = o.flat ? 7 : 9; o.t = 0; this.air.push(o); }
  _fly(dt) {
    for (let i = this.air.length - 1; i >= 0; i--) {
      const o = this.air[i], m = o.m, y1 = o.flat ? 0.03 : 0.16; o.t += dt; if (o.flat && o.vy < 0) { o.vy = Math.max(o.vy, -1.5); o.vx = Math.cos(o.t * 5) * 1.1; } o.vy -= (o.flat ? 9 : 14) * dt; m.position.x += o.vx * dt; m.position.y += o.vy * dt; m.position.z += o.vz * dt; m.rotation.x += o.w * dt * (o.flat ? Math.cos(o.t * 4) : 1); m.rotation.z += o.w * 0.4 * dt;
      if (m.position.y < y1 && o.vy < 0) { if (!o.flat && o.vy < -2.4) { o.vy *= -0.35; o.vx *= 0.5; o.vz *= 0.5; o.w *= 0.4; m.position.y = y1; this.S.audio.play('drop', { vol: 0.3 }); continue; } this._rest(o); this.air.splice(i, 1); }
    }
  }
  _rest(o) { const m = o.m; m.position.y = o.flat ? 0.03 : 0.13; if (o.flat) m.rotation.set(-Math.PI / 2, 0.5, 0, 'YXZ'); else m.rotation.set(0, 0.7, 1.35, 'YXZ'); }
  /** 直接到"之后"的样子：各就各位蹲好（跳过、调试） */
  settle() {
    for (const p of this.list) { p.cover = false; p.jt = 0; p.x = p.hx; p.z = p.hz; p.y = 0; p.yaw = p.hyaw; p.st = 'hide'; p.t = p.ph; p.s.look = 0; this._place(p); if (p.item?.on) { const o = p.item; p.x = p.x0; p.z = p.z0; this._place(p); p.ch.root.updateMatrixWorld(true); o.on = false; this.root.attach(o.m); p.x = p.hx; p.z = p.hz; this._place(p); this._rest(o); } }
    for (const o of this.air) this._rest(o); this.air.length = 0; this.mark.visible = false; if (!this.lit) this.press();
  }
  /** 安保冲进来：众人松一口气，欢呼一阵再蹲回去 */
  arrive() { for (const p of this.list) if (p.st !== 'hide' && p.st !== 'calm') { p.st = 'cheer'; p.t = 0; } else if (p.st === 'hide') { p.st = 'cheer'; p.t = -0.4 - p.i * 0.12; } const p = this.list[this.list.length - 1]; if (p) this.S.ui.floatAt(_a.set(p.x, 2, p.z), this.S.camera, this.cast.glad[this.S.run.skin % this.cast.glad.length], 'info', 0.7); }

  // ---------------------------------------------------------------- 每帧
  _walk(p, dt) {
    let left = p.spd * dt; const R = p.run; if (!R) return true; // 没赶上破门那场跑的人（演出跳过了），被挤开以后没有路线可走，就地蹲回去
    while (left > 0 && p.seg < R.length) { const q = R[p.seg], dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz); if (d > 1e-3) p.wyaw = Math.atan2(dx, dz); if (d <= left) { p.x = q.x; p.z = q.z; left -= d; p.seg++; } else { p.x += (dx / d) * left; p.z += (dz / d) * left; left = 0; } }
    p.yaw = dampAngle(p.yaw, p.wyaw ?? p.yaw, 16, dt); return p.seg >= R.length;
  }
  _calm(p, s) {
    const f = this.S.grid.front, k = p.own; s.speed = 0; if (p.jt > 0) { p.jt -= this.dt; const u = clamp(p.jt / 0.3, 0, 1); p.y = Math.max(0, 4 * 0.16 * u * (1 - u)); s.pose = p.item?.pose || P.startle; s.rate = 34; s.look = 0; return; } p.y = 0; s.rate = 13; s.scared = false; s.look = this.heard ? wrapAngle(Math.atan2(f.x - p.x, f.z - p.z) - p.yaw) : 0;
    if (p.item?.pose) s.pose = p.item.pose; else if (p.kind === 'reader') s.pose = P.read; else if (p.item) s.pose = P.bag; else if (p.role === 'teller') { // 啪、啪地盖章
      const u = (this.t * 1.35 + p.ph) % 1, a = u < 0.55 ? Math.sin((u / 0.55) * Math.PI) : 0; const arm = p.ch.skin ? k.L : k.R; arm[0] = 0.85 + a * 0.95; arm[2] = 0.75 + a * 0.6; s.pose = k; s.rate = 34; if (u < p.sd && this.S.phase === 'intro') { this.S.audio.play('stamp', { vol: 0.5 }); } p.sd = u;
    } else if (p.role === 'clerk') { k.L[0] = 1.1 + Math.sin(this.t * 6 + p.ph) * 0.12; k.R[0] = 1.1 - Math.sin(this.t * 6 + p.ph) * 0.12; s.pose = k; s.rate = 24; } else s.pose = null;
  }
  update(dt) {
    const S = this.S, A = S.player, play = S.phase !== 'intro'; this.t += dt; this.dt = dt; this.say -= dt; if (this.air.length) this._fly(dt); if (this.mark.visible) this._marks(dt); if (this.lit) this._lamp(dt); if (this.clock !== undefined) this.clock += dt;
    for (const p of this.list) {
      const s = p.s; p.t += dt; if (play && (Math.abs(p.x - S.cam.t.x) > 17 || Math.abs(p.z - S.cam.t.z) > 15) && p.st === 'hide') { p.ch.root.visible = false; continue; } p.ch.root.visible = !p.off; /* off：破门演出里贴着镜头的那几位先不画 */
      switch (p.st) {
        case 'calm': this._calm(p, s); break;
        case 'startle': { const u = p.t - p.del; const release = p.item?.grip && SKIN.who[p.kind]?.release; // 手先松开包，等提梁飞过肩膀再转身
          if (u < 0) { if (release) { s.pose = P.startle; s.rate = 30; } else s.rate = 13; break; } s.scared = true; s.look = 0; s.rate = 30; s.speed = 0; if (!release || u > release) p.yaw = dampAngle(p.yaw, p.dyaw, 14, dt); p.y = u < 0.36 ? 4 * 0.42 * (u / 0.36) * (1 - u / 0.36) : 0; s.pose = u < 0.3 ? P.startle : P.hands; if (u > (p.cover ? 0.5 : p.hold)) { p.st = p.cover ? 'cover' : 'run'; p.seg = 1; p.y = 0; } break; }
        case 'busy': { const u = this.clock; s.speed = 0; s.scared = false; s.look = 0; s.rate = 20; p.y = 0; const k = p.own; k.L[0] = 1.15; k.L[2] = 1.1; k.R[0] = u > 0.9 && u < 1.7 ? 2.7 : 1.25 + Math.sin(this.t * 23) * 0.09; k.R[2] = u > 0.9 && u < 1.7 ? 0.2 : 1.0 + Math.sin(this.t * 17) * 0.16; if (p.item?.grip) { const a = p.item.pose.L; k.L[0] = a[0]; k.L[1] = a[1]; k.L[2] = a[2]; } k.headX = 0.3; s.pose = k; if (u > this.free) { p.st = 'startle'; p.t = 0; p.del = 0; p.hold = 0.55; k.R[2] = 0.8; k.headX = 0.16; if (p.item) this._toss(p); S.audio.play('gasp', { vol: 0.5, rate: 1.3 }); } break; } // 一根手指：等一下，写完这栏
        case 'cover': { s.speed = 0; s.scared = true; s.look = 0; s.rate = 9; p.y = 0; s.pose = P.cower; p.yaw = dampAngle(p.yaw, p.dyaw, 14, dt); if (this.clock > this.free) { p.cover = false; p.st = 'run'; p.seg = 1; } break; }
        case 'run': p.y = 0; s.pose = P.flee; s.rate = 16; s.speed = p.spd; if (this._walk(p, dt)) { p.st = p.goal || 'hide'; p.t = 0; } break;
        case 'op': { s.speed = 0; p.yaw = dampAngle(p.yaw, this.opYaw, 18, dt); const H = this.hits; while (p.hi < H.length - 1 && this.clock > H[p.hi][0] + 0.17) p.hi++; const [at, side] = H[p.hi], u = at - this.clock, w = side * this.reach, k = 1 - Math.exp(-15 * dt); if (H.length > 1) { p.x += (this.op.x + Math.cos(this.yaw) * w - p.x) * k; p.z += (this.op.z - Math.sin(this.yaw) * w - p.z) * k; } s.pose = u > 0.03 || p.ch.skin && u < -.45 ? P.wind : P.slap; s.rate = u > 0.03 ? 22 : 60; p.y = leap(u); if (u < -0.75 && p.hi === H.length - 1) { p.st = 'run'; p.run = p.toHide; p.goal = 'hide'; p.seg = 1; p.spd = 3.4; } break; }
        case 'cheer': p.hop = 0; p.y = Math.max(0, p.y - dt * 2.4); if (p.t < 0) break; /* 正跳到一半安保就到了：先落地 */ s.pose = null; s.scared = false; s.action = 'cheer'; s.speed = 0; p.yaw = dampAngle(p.yaw, 0, 8, dt); if (p.t > 2.4) { s.action = 'none'; p.st = Math.hypot(p.x - p.hx, p.z - p.hz) < 0.9 ? 'hide' : 'run'; p.t = 0; } break;
        case 'hide': this._hide(p, s, dt, A); break;
        default:
      }
      s.press = p.ch.skin && p.st === 'op' && s.pose === P.slap;
      s.stamping = p.kind === 'teller' && p.st === 'calm' && s.pose === p.own;
      if (S.poseDt !== 0) p.ch.animate(S.poseDt ?? dt, s); this._place(p);
      if (p.st === 'run' && p.ch.skin && S.phase === 'intro' && S.show?.t < S.show?.T?.cut) {
        // 玻璃门倒在地上，跑过去时迈过门楣。整排门平着倒，踹下来的单扇门是斜的。
        const D = S.show, f = S.grid.front, h = SKIN.scene.sill;
        if (D.id === 'pull') p.ch.root.position.y += h.high * clamp(Math.min(f.z + h.end - p.z, f.w / 2 + h.edge - Math.abs(p.x - f.x)) / h.edge, 0, 1);
        if (D.id === 'kick') {
          const leaf = D.st.g, x = p.x - leaf.position.x, z = p.z - leaf.position.z, a = leaf.rotation.z, across = x * Math.cos(a) + z * Math.sin(a), along = z * Math.cos(a) - x * Math.sin(a);
          p.ch.root.position.y += h.leaf * clamp(Math.min(h.end - along, h.edge + along, S.door.lw / 2 + h.edge - Math.abs(across)) / h.edge, 0, 1);
        }
      }
      if (s.press && this.btn) {
        const [at, side] = this.hits[p.hi], h = SKIN.scene.press, k = clamp(1 - (at - this.clock) / h.time, 0, 1) * clamp(p.y / h.leap, 0, 1), c = Math.cos(this.yaw), d = Math.sin(this.yaw);
        const obj = side && this.wrong?.[p.hi], top = obj ? obj.m.position.y + h.wrong[obj.id] * obj.m.scale.y + h.palm : this.at.y + h.high;
        if (obj) p.ch.root.position.y += (top - this.at.y - h.high) * k;
        p.ch.root.position.x -= d * h.leap * k; p.ch.root.position.z -= c * h.leap * k;
        for (const sign of [-1, 1]) { const x = (obj ? obj.w : this.btn.position.x) + sign * h.side;
          reach(p.ch, sign < 0 ? 'L' : 'R', this.at.x + c*x + d*h.near, top, this.at.z - d*x + c*h.near, k); }
      }
      if (p.item?.on && p.item.grip) gripItem(p.ch, p.item, p.st === 'busy'); if (p.st === 'hide') p.ch.root.position.x += Math.sin(this.t * 43 + p.ph) * 0.011;
    }
  }
  /** 附近一声巨响（砸玻璃、货物落地、触发报警器）：蹲着的人各自一哆嗦，离得近的先跳 */
  flinch(x, z, r) { for (const p of this.list) { const d = Math.hypot(p.x - x, p.z - z); if (p.st === 'hide' && d < r && !(p.hop > 0) && p.cd < 2.6) { p.hop = 0.34 + d * 0.035; p.cd = Math.max(p.cd, 2.9); } } }
  /** 站在院子里看热闹：朝着门口，隔一阵蹦一下叫好 */
  _watch(p, s, dt) { const f = this.S.grid.front, c = (this.t + p.ph * 1.7) % 5.5; s.speed = 0; s.rate = 12; s.scared = false; s.look = 0; s.pose = null; p.yaw = dampAngle(p.yaw, Math.atan2(f.x - p.x, f.z - p.z), 6, dt); s.action = c < 1.1 ? 'cheer' : 'none'; p.y = 0; }
  /** 蹲着：抱头 → 偶尔探头看你 → 被吓到缩回去 */
  _hide(p, s, dt, A) {
    if (p.out) { this._watch(p, s, dt); return; }
    const S = this.S, dx = A.pos.x - p.x, dz = A.pos.z - p.z, d = Math.hypot(dx, dz), c = (this.t + p.ph * 1.7) % 6.5; s.speed = 0; s.rate = 9; s.scared = true; p.yaw = dampAngle(p.yaw, p.hyaw, 6, dt); p.cd -= dt;
    if (p.cd <= 0 && S.phase === 'play' && ((d < 2.1 && A.speed > 2.6) || S.guards.near(p.x, p.z, 1.9))) { p.cd = 3.2; p.hop = 0.34; if (this.say <= 0 && d < 2.4) { this.say = 16; S.ui.floatAt(_a.set(p.x, 1.7, p.z), S.camera, this.cast.fear[Math.floor(this.t * 7) % this.cast.fear.length], 'info', 0.62); } }
    // 玩家要站的地方正好蹲着人：往旁边挪开，走了再挪回来
    const k = d < 0.95 ? 0.95 - d : 0; if (k || p.x !== p.hx || p.z !== p.hz) { _o.x = p.hx; _o.z = p.hz; if (k) { const l = Math.max(d, 0.05); _o.x = p.x - (d > 0.05 ? dx / l : 1) * k; _o.z = p.z - (dz / l) * k; S.grid.resolve(_o, 0.24, { circles: false }); } const u = 1 - Math.exp(-(k ? 11 : 3) * dt); p.x += (_o.x - p.x) * u; p.z += (_o.z - p.z) * u; if (!k && Math.hypot(p.x - p.hx, p.z - p.hz) < 0.01) { p.x = p.hx; p.z = p.hz; } }
    if (p.hop > 0) { p.hop -= dt; p.y = Math.max(0, Math.sin((1 - p.hop / 0.34) * Math.PI) * 0.24); s.pose = P.startle; s.rate = 34; s.look = 0; } else { p.y = 0; const peek = c < 1.7 && p.cd < 1.4; s.pose = peek ? P.peek : P.cower; s.look = peek && d < 9 ? clamp(wrapAngle(Math.atan2(dx, dz) - p.yaw), -1, 1) : 0; }
  }
  _marks(dt) {
    this.mt += dt; const c = this.S.camera.position; let on = false;
    this.list.forEach((p, i) => { const u = this.mt - p.del, k = u < 0 ? 0 : u < 0.22 ? easeOutBack(u / 0.22) : u < 1.0 ? 1 : Math.max(0, 1 - (u - 1.0) / 0.14); if (u < 1.14) on = true; _m.compose(_a.set(p.x, p.y + 1.86 + Math.abs(Math.sin(u * 13)) * 0.06, p.z), _q.setFromAxisAngle(UP, Math.atan2(c.x - p.x, c.z - p.z)), _s.setScalar(Math.max(1e-4, k * clamp(Math.hypot(c.x - p.x, c.z - p.z) / 8, 0.42, 1.1)))); this.mark.setMatrixAt(i, _m); }); this.mark.instanceMatrix.needsUpdate = true; if (!on) this.mark.visible = false;
  }
  _lamp(dt) {
    this.pt += dt; const b = Math.max(0, Math.cos(this.pt * 7.2 - 0.5)), k = this.S.phase === 'intro' || this.S.alarm ? 1 : 0.45 + 0.55 * Math.exp(-Math.max(0, this.pt - 4) * 0.4); this.lampM.emissiveIntensity = 0.2 + b * 3.4 * k; this.glow.material.opacity = (0.12 + b * 0.5) * k; this.btn.position.y = this.by - 0.055 * Math.min(1, this.pt * 30) * (this.pt < 0.35 ? 1 : 0.62);
  }
}
