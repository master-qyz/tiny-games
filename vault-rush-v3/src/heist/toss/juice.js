// 扔的手感：蓄力压身子、出手一抻、飞出去拖一条金尾巴带两道风线、进车炸开；砸中保安的那一套：帽子飞了，抱着钱袋坐地上数星星。
// late() 由 items.js 在保安动完以后叫：骨头要在他自己的动作算完之后再掰。
import * as THREE from 'three';
import { L } from '../../i18n.js';
import { clamp, smooth } from '../../core/util.js';
import { B, HY } from '../../art/characterKit.js';
import { cachedGeo, sphere } from '../../art/kit.js';
import { toyMat } from '../../art/materials.js';
import { SKIN } from '../../data/tune/skin.js';
import { TOSS } from '../../data/tune/toss.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _m = new THREE.Matrix4(), _w = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler();
const TRACKS = 3, K = 16, STRIPS = [[0, 0.17, 1, 0.76, 0.24, 0.85], [0.3, 0.025, 1, 0.97, 0.86, 0.7], [-0.3, 0.025, 1, 0.97, 0.86, 0.7]]; // 每条尾巴三道：[离中线多远, 半宽, 红, 绿, 蓝, 浓淡]
const QUIPS = () => [L('帽子飞了！', 'Hat trick!'), L('抱住就不撒手', 'Finders, keepers'), L('接得真稳', 'Nice catch')], COUNT = () => [L('一颗星……', 'One star...'), L('两颗星……', 'Two stars...'), L('三颗……哎？', 'Three... huh?')];

/** 飞着的东西身后那条尾巴。三条共用一个几何体，一次画完 */
class Trails {
  constructor(S) {
    this.S = S; const n = TRACKS * STRIPS.length * K * 2, g = new THREE.BufferGeometry(), I = []; this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 4);
    for (let t = 0; t < TRACKS * STRIPS.length; t++) for (let i = 0; i < K - 1; i++) { const a = (t * K + i) * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage)); g.setIndex(I);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false })); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 4; S.scene.add(this.mesh); S.warm.push(this.mesh);
    this.list = Array.from({ length: TRACKS }, () => ({ l: null, n: 0, fade: 0, k: 1, p: Array.from({ length: K }, () => new THREE.Vector3()) })); this.i = 0;
  }
  add(l, k) { const q = this.list[(this.i = (this.i + 1) % TRACKS)]; q.l = l; q.n = 0; q.fade = 1; q.k = k; for (const p of q.p) p.set(l.x, l.y, l.z); }
  update(dt) {
    let any = false; const cam = this.S.camera.position; this.list.forEach((q, t) => {
      if (!(q.fade > 0)) return; any = true; const l = q.l, fly = l && !l.gone && !l.rest && !l.lap && l.y > 0.05;
      if (fly) { for (let i = K - 1; i > 0; i--) q.p[i].copy(q.p[i - 1]); q.p[0].set(l.x, l.y + 0.12, l.z); q.n = Math.min(K, q.n + 1); } else { q.l = null; q.fade = Math.max(0, q.fade - dt * 3.6); }
      STRIPS.forEach(([off, w, r, g, b, al], s) => {
        for (let i = 0; i < K; i++) {
          const p = q.p[i], a = q.p[Math.max(0, i - 1)], z = q.p[Math.min(K - 1, i + 1)], u = i / (K - 1), o = (t * STRIPS.length + s) * K * 2 + i * 2; _a.subVectors(a, z); _b.subVectors(cam, p); _c.crossVectors(_a, _b); const len = _c.length(); if (len > 1e-6) _c.multiplyScalar(1 / len); else _c.set(1, 0, 0);
          const half = w * (s ? 1 - u : (1 - u) ** 0.7) * q.k, c = off * (0.6 + 0.4 * u), al2 = al * (1 - u) ** (s ? 0.8 : 1.4) * q.fade * (i ? 1 : 0.5);
          for (let e = 0; e < 2; e++) { const j = (o + e) * 3, k = (o + e) * 4, m = c + (e ? half : -half); this.pos[j] = p.x + _c.x * m; this.pos[j + 1] = p.y + _c.y * m; this.pos[j + 2] = p.z + _c.z * m; this.col[k] = r; this.col[k + 1] = g; this.col[k + 2] = b; this.col[k + 3] = al2; }
        }
      });
    });
    if ((this.mesh.visible = any)) { const g = this.mesh.geometry; g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true; }
  }
}

// ---------------------------------------------------------------- 帽子
const caps = new Map();
/** 保安那顶大檐帽是哪些顶点：帽子和头长在同一张皮上，按连在一起的一块一块认，整块都在帽檐以上的才是 */
function capOf(geo, hat) {
  const P = geo.attributes.position, I = geo.index, id = P.count + '|' + I.count + '|' + !!hat; let v = caps.get(id); if (v) return v; const up = new Int32Array(P.count).map((_, i) => i), top = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i < I.count; i += 3) { const a = top(I.getX(i)), b = top(I.getX(i + 1)), c = top(I.getX(i + 2)); up[b] = a; up[top(c)] = a; }
  const lo = new Float32Array(P.count).fill(9), hi = new Float32Array(P.count).fill(-9), sn = Math.sin(0.13), cs = Math.cos(0.13); // 帽子往后仰着戴（见 characterCops.js 的大檐帽）
  for (let i = 0; i < P.count; i++) { const y = P.getY(i) - HY - 0.172, z = P.getZ(i), u = hat ? P.getY(i) : (y * cs - z * sn) / 0.94, r = top(i); if (u < lo[r]) lo[r] = u; if (u > hi[r]) hi[r] = u; }
  v = []; for (let i = 0; i < P.count; i++) { const r = top(i); if (hat ? lo[r] >= hat.brim : lo[r] > -0.21 && hi[r] > -0.055) v.push(i); } caps.set(id, v); return v;
}

export class Juice {
  constructor(S, view) {
    this.S = S; this.view = view; this.trails = new Trails(S); this.outT = 0; this.on = false; this.laps = []; this.n = 0; this.shot = null;
    S.bus.on('hoop', (e) => this.hoop(e));
  }
  /** 蓄力：身子往后压，越满越低，满了微微发抖 */
  wind(k) { const P = this.S.player, s = P.ch.root.scale, q = TOSS.squash * smooth(clamp(k * 1.6, 0, 1)) + (k >= 1 ? Math.sin(this.S.t * 70) * 0.008 : 0); s.set(1 + q * 0.55, 1 - q, 1 + q * 0.55); this.on = true; P.act('aim', 0.06); }
  /** 不扔了：站直 */
  ease() { if (!this.on) return; this.on = false; if (!(this.outT > 0)) this.S.player.ch.root.scale.set(1, 1, 1); }
  /** 出手：往前一抻，脚下一股灰，挂上尾巴 */
  release(l, k) {
    const S = this.S, P = S.player; this.outT = 0.24; this.on = false; P.act('throw', 0.36); this.trails.add(l, 0.85 + k * 0.5); S.audio.play('throw', { rate: 1.2 - k * 0.25 }); if (k > 0.5) S.audio.play('whoosh', { vol: 0.55, rate: 1.15 });
    _a.set(P.pos.x - Math.sin(P.yaw) * 0.3, 0.1, P.pos.z - Math.cos(P.yaw) * 0.3); S.fx.emit('dust', _a, 5 + Math.round(k * 7), { speed: 1.6 + k * 1.6, up: 0.7 }); if (k > 0.7) S.engine.shake(0.1); const v = 1.2 + k * 1.6; P.vx -= Math.sin(P.yaw) * v; P.vz -= Math.cos(P.yaw) * v;
  }
  /** 进车了（扛着扔的、大手套那一包、蹦床弹进去的都来这里）：金币炸开，靶圈撑大，车身往下一坐 */
  hoop(e) {
    if (e.more) return; // 整包连弹只在最后一件震屏、顿帧，入账和计数仍逐件走
    const S = this.S, V = S.van.at, y = S.van.van.hoop.y, k = (e.clean ? 1.35 : 1) * (e.far ? 1.15 : 1); _b.set(V.x, y, V.rear + 0.3); this.view.burst(V.x, y, V.rear + 0.5, k); S.hitStop(TOSS.stop.hoop * (e.clean ? 1.3 : 1)); S.engine.shake(0.26 * k);
    S.fx.emit('coin', _b, Math.round(20 * k), { speed: 4.6, up: 5.4 }); S.fx.emit('confetti', _b, 16, { speed: 5, up: 5 }); S.fx.emit('star', _b, e.clean ? 14 : 6, { speed: 3.4, up: 3.4, size: 0.3 }); S.van.dipV += 0.9 * k; if (e.clean) S.audio.play('gold', { vol: 0.8 });
  }

  // ---------------------------------------------------------------- 砸中保安
  /** pass：往车里投的路上顺带砸到的，袋子照样往前飞 */
  bonk(g, l, k, pass = false) {
    const S = this.S; S.hitStop(TOSS.stop.cop * (1 + k * 0.4)); S.engine.shake(0.3 + k * 0.2); this.view.burst(g.x, 1.3, g.z, 0.9 + k * 0.4); _b.set(g.x, 1.5, g.z); S.fx.emit('coin', _b, 14 + Math.round(k * 12), { speed: 3.6, up: 4.4 }); S.fx.emit('star', _b, 10, { speed: 3.6, up: 3.6, size: 0.32 });
    if ((g.kind !== 'guard' && g.kind !== 'swat') || !g.ch.mesh?.skeleton) return; const old = this.laps.find((q) => q.g === g); if (old) this._end(old);
    const q = { g, l: !pass && l.type === 'coin' && !l.h.mesh ? l : null, t: 0, said: 0, cap: g.kind === 'guard', x: 0, y: 0, z: 0, vx: l.vx * 0.16 + (S.rng() - 0.5), vy: 6.2 + k, vz: l.vz * 0.16 + (S.rng() - 0.5), spin: 0, down: false, from: new THREE.Vector3(l.x, l.y, l.z) }; this.laps.push(q);
    if (q.l) { l.lap = q; l.rest = true; l.thrown = false; l.hold = 0.5; l.vx = l.vy = l.vz = 0; S.mods.call('landed', l); } if (q.cap) this._loosen(g, q); const T = QUIPS(); S.ui.floatAt(_b.setY(3.1), S.camera, T[q.cap ? this.n++ % T.length : 2], 'gold', 1.5);
  }
  /** 把帽子那些顶点改挂到帽饰那根骨头上：骨头飞，帽子就飞。这位的几何体是他自己的一份，改了不影响别人 */
  _loosen(g, q) {
    // 几何副本共用原来的标记，别让下一位误以为已经拆过帽子。
    const geo = g.ch.mesh.geometry, hat = g.ch.skin && SKIN.who.guard.cap;
    if (!geo.userData.cap) { const A = geo.attributes.skinIndex, W = geo.attributes.skinWeight; for (const i of capOf(geo, hat)) { A.setXYZW(i, B.ear, 0, 0, 0); W.setXYZW(i, 1, 0, 0, 0); } A.needsUpdate = W.needsUpdate = true; geo.userData = { ...geo.userData, cap: 1 }; }
    // 新网在帽檐底下没有头顶。帽子飞走的这一下露出银发，帽子回来就收掉。
    if (hat) { const hair = cachedGeo('guard_hair', (k) => k.add(sphere(1, 12, 7), hat.hair, 'fur', hat)); q.hair = new THREE.Mesh(hair, toyMat); g.ch.mesh.skeleton.bones[B.head].add(q.hair); }
    g.ch.root.updateWorldMatrix(true, true); const e = g.ch.mesh.skeleton.bones[B.ear]; q.ear = e.position.clone(); _a.setFromMatrixPosition(e.matrixWorld); q.x = _a.x; q.y = _a.y + 0.1; q.z = _a.z;
  }
  _end(q) {
    q.hair?.removeFromParent(); const i = this.laps.indexOf(q); if (i >= 0) this.laps.splice(i, 1); const b = q.g.ch.mesh.skeleton?.bones, l = q.l; if (b && q.ear) { b[B.ear].position.copy(q.ear); b[B.ear].quaternion.identity(); b[B.ear].scale.setScalar(1); }
    if (l && !l.gone) { l.lap = null; l.rest = false; l.vy = 1.6; l.vx = Math.sin(q.g.yaw) * 0.9; l.vz = Math.cos(q.g.yaw) * 0.9; } // 他站起来，袋子滚到脚边
  }
  /** 坐在地上，两条腿伸直，胳膊搂着袋子；帽子自己飞，落地转两圈 */
  _sit(q, dt) {
    const S = this.S, g = q.g, b = g.ch.mesh.skeleton.bones, l = q.l; q.t += dt; const air = g.y > 0.12, k = air ? 0 : (q.k = Math.min(1, (q.k || 0) + dt * 7)), hug = l && !l.gone, lap = hug && g.ch.skin ? SKIN.who[g.kind]?.lap : null, sway = Math.sin(q.t * 3.4);
    if (k) {
      b[B.hips].position.y += (0.2 - b[B.hips].position.y) * k; for (const [t, s, f, z] of [[B.thighL, B.shinL, B.footL, 0.24], [B.thighR, B.shinR, B.footR, -0.24]]) { b[t].rotation.x += (-1.5 - b[t].rotation.x) * k; b[t].rotation.z += (z - b[t].rotation.z) * k; b[s].rotation.x += (0.1 - b[s].rotation.x) * k; b[f].rotation.x += (0.2 + sway * 0.12 - b[f].rotation.x) * k; }
      if (lap) { b[B.hips].rotation.z *= lap.sway; b[B.chest].rotation.z *= lap.sway; }
      b[B.chest].rotation.x += ((lap?.lean ?? 0.12) - b[B.chest].rotation.x) * k; if (hug) for (const [a, f, s] of [[B.armL, B.foreL, 1], [B.armR, B.foreR, -1]]) { b[a].rotation.x += (-(lap?.lift ?? 1.05) - b[a].rotation.x) * k; b[a].rotation.z += (s * (lap?.side ?? -0.05) - b[a].rotation.z) * k; b[f].rotation.x += (-(lap?.elbow ?? 0.85) - b[f].rotation.x) * k; }
      const st = b[B.head].children.find((o) => o.isMesh); if (st) st.scale.setScalar(1.35 * k);
    }
    if (hug) { // 袋子先往他怀里落，落稳了跟着他晃
      const u = Math.min(1, q.t / 0.3), e = smooth(u), fx = Math.sin(g.yaw), fz = Math.cos(g.yaw); _a.set(g.x + fx * TOSS.lap, g.y + 0.3, g.z + fz * TOSS.lap); l.x = q.from.x + (_a.x - q.from.x) * e; l.z = q.from.z + (_a.z - q.from.z) * e; l.y = q.from.y + (_a.y - q.from.y) * e + Math.sin(u * Math.PI) * 0.5;
      const reach = lap ? e * lap.front : 0; S.items.place(l.h, l.x + fx * reach, l.y + (lap ? e * lap.up : 0), l.z + fz * reach, g.yaw, u < 1 ? q.t * 9 : lap?.tilt ?? -0.25, sway * (lap?.roll ?? 0.12), lap ? 1 + e * (lap.size - 1) : 1);
    }
    if (!air && q.said < 3 && q.t > 0.75 + q.said * 0.7 && g.stun > 0.5) { S.ui.floatAt(_b.set(g.x, 1.9, g.z), S.camera, COUNT()[q.said], 'info', 0.9); q.said++; }
    if (q.cap) { // 帽子：场上自己的位置换算回头那根骨头底下
      if (!q.down) { q.vy -= 15 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.spin += dt * 13; if (q.y < 0.1) { q.y = 0.1; if (q.vy < -3) { q.vy *= -0.3; S.audio.play('land', { vol: 0.3, rate: 1.7 }); } else q.down = true; } } else q.spin += dt * Math.max(0, 3 - q.t) * 2;
      g.ch.root.updateWorldMatrix(true, true); const c = b[B.ear], h = b[B.head]; _s.setFromMatrixScale(h.matrixWorld); _e.set(q.down ? 0 : Math.sin(q.spin * 0.7) * 0.9, q.spin, 0); _w.compose(_d.set(q.x, q.y, q.z), _q.setFromEuler(_e), _s); _m.copy(h.matrixWorld).invert().multiply(_w).decompose(c.position, c.quaternion, c.scale);
    }
  }

  // ---------------------------------------------------------------- 每帧
  late(dt) {
    const S = this.S; if (this.outT > 0) { this.outT = Math.max(0, this.outT - dt); const u = this.outT / 0.24, w = Math.sin(u * Math.PI) * TOSS.stretch, s = S.player.ch.root.scale; if (u > 0) s.set(1 - w * 0.5, 1 + w, 1 - w * 0.5); else s.set(1, 1, 1); }
    for (let i = this.laps.length - 1; i >= 0; i--) { const q = this.laps[i]; if (!(q.g.stun > 0) || q.g.state !== 'stun') this._end(q); else this._sit(q, dt); }
    this.trails.update(dt); this.view.tick(dt);
  }
}
