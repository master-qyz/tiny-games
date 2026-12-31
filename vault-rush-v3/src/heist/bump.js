// 撞上东西的反应：人压扁再弹回来、往后仰、闭眼睁眼；被撞的那件自己晃、亮一下、掉点东西；按材质出声、震一下。顶着不动就撑着墙蹬脚，碰着的地方亮着。
// 只有玩家自己（和他推着的车）撞上碰撞盒才有，保安、伙计、路人、扔出去的货都不触发。一样都不减速：该扣的速度 player.js 照旧扣，这里只多给不少给——
//   拐角帮着让过去（grid.round）、差一点的缝侧身挤（slim）、围栏直接撞倒（ropes.js）。
// 晃和亮走着色器（art/nudge.js），不多一次绘制；冲击环、掉出来的罐子各一批，撞的那一下才画。玩家每帧叫：tick → charge / touch / shove → look → pose。数字在 tune/body.js 的 BUMP*。
import * as THREE from 'three';
import './bump.css';
import { BUMP, SPILL, BUMPMAT, BUMPED, BUMPCUT, BUMPTRIM } from '../data/tune.js';
import { L } from '../i18n.js';
import { clamp, damp, makeRng, smooth } from '../core/util.js';
import { haptics } from '../core/haptics.js';
import { SFX_NAMES } from '../audio/sfx.js';
import { nudge, nudgeOff } from '../art/nudge.js';
import { Sprites, SP } from '../art/fx.js';
import { cachedGeo, cyl } from '../art/kit.js';
import { toyInst } from '../art/materials.js';
import { B } from '../art/characterKit.js';
import { canSpill, impact, spill } from './spill.js';
import { Flinch } from './breakin/flinch.js';
import { Ropes } from './ropes.js';

const _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), OUT = { x: 0, z: 0, d: 0 }, HAS = new Set(SFX_NAMES), BIG = new Set(['stack', 'sack', 'art', 'relic', 'big']);
const OLD = { wood: 'bump', iron: 'clank', glass: 'glass', cloth: 'bump', stone: 'bump', plant: 'bump', rope: 'clank', can: 'clank', gold: 'gold', push: 'bump' }; // sfxBump.js 还没登记的时候先用老声音顶着
const WORD = { wood: L('咚', 'Thunk'), iron: L('哐', 'Clang'), glass: L('嘭', 'Bonk'), cloth: L('噗', 'Poof'), stone: L('砰', 'Wham'), plant: L('沙沙', 'Rustle'), load: L('哐当', 'Clunk') };
// 胳膊：[抬起, 外撇, 弯肘, 摆臂]
const BRACE = { L: [1.5, 0.1, 0.3, 0], R: [1.5, 0.1, 0.3, 0], lean: 0.08, headX: -0.2 }, SPLAT = { L: [2.0, 1.15, 0.5, 0], R: [2.0, 1.15, 0.5, 0], lean: -0.1, headX: -0.35 };
const REEL = { L: [0.9, 1.3, 0.35, 0], R: [0.5, 1.5, 0.3, 0], lean: -0.3, headX: -0.3, headZ: 0.12 }, SHOVE = { L: [1.55, 0.06, 0.12, 0], R: [1.55, 0.06, 0.12, 0], lean: 0.12, headX: 0.12, crouch: 0.05 }, TRIP = { L: [2.2, 0.7, 0.3, 0], R: [1.7, 1.0, 0.3, 0], lean: 0.45, headX: -0.4 };
const canGeo = () => cachedGeo('bump_can', (k) => { k.add(cyl(0.5, 0.5, 1, 12, 0.06), '#ffffff', 'gloss', { ao: 0 }); k.add(cyl(0.44, 0.44, 1.03, 12, 0.02), '#e8eef0', 'metal', { ao: 0 }); });
const CANS = ['#e8321c', '#1f8a82', '#ffb81f'].map((c) => new THREE.Color(c)), PENS = ['#1c3f8a', '#e8321c', '#ffc42e'].map((c) => new THREE.Color(c)), LEAVES = ['#3f8f55', '#5fae62', '#2f7346'], PAPERS = ['#fff6e0', '#fdeccb'];
const hump = (x, a = 0.3) => (x <= 0 || x >= 1 ? 0 : x < a ? Math.sin((x / a) * 1.5708) : 1 - smooth((x - a) / (1 - a)));

export class Bump {
  constructor(S, P) {
    this.S = S; this.P = P; this.rng = makeRng(4177); this.t = 0; this.r = null; this.since = 9; this.last = null; this.holdT = 0; this.holdK = 0; this.slim = 0; this.dizzy = 0; this.trip = 0; this.wordT = -9; this.sweat = 0; this.scan = 0; this.easing = 0;
    this.flinch = new Flinch(P); this.hits = 0; this.stuck = 0; this.tired = new Map(); this.cans = new Map(); // 撞了几下、顶着几秒（机器人看）；每样东西连着撞了几次；每台机器掉过几罐
    this.sh = [0, 1].map(() => ({ t: 9, ax: 0, az: 0, f: 20, d: 5, fl: 0 })); this.turn = 0; this.hot = { o: null, w: 0, f: 0 }; this.hint = { o: null, k: 0 };
    nudgeOff(); this._fit(); this.ropes = new Ropes(S);
    this.rings = new Sprites(8); this.ring = []; this.rings.mesh.renderOrder = 11; S.scene.add(this.rings.mesh); this.rings.mesh.geometry.addEventListener('dispose', nudgeOff); // 离场时场景整棵释放，顺手把晃和亮关掉，别带到下一处去
    const m = (this.bits = new THREE.InstancedMesh(canGeo(), toyInst, BUMP.bits)); m.name = 'bits'; m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true; m.visible = false; m.count = 0; for (let i = 0; i < BUMP.bits; i++) m.setColorAt(i, CANS[0]); this.bit = []; S.scene.add(m); S.warm?.push(m); S.rf?.hide.push(m, this.rings.mesh);
    const head = P.ch.mesh.skeleton.bones[B.head]; this.head = head; this.eyes = P.ch.mesh.skeleton.bones[B.eyes]; this.stars = head.children.find((o) => o.isMesh && !o.isSkinnedMesh) || null;
  }
  /** 碰撞盒收到和画出来的一样：圆的东西圆掉四角，画得小的那一面往里收 */
  _fit() {
    const G = this.S.grid; let cut = false;
    for (const p of this.S.level.plan?.props || []) { const t = BUMPTRIM[p.id], s = p.solid; if (!t || !s) continue; const fx = Math.round(Math.sin(p.yaw)), fz = Math.round(Math.cos(p.yaw)); for (const [x, z, d] of [[-fz, fx, t[0]], [fz, -fx, t[1]], [-fx, -fz, t[2]], [fx, fz, t[3]]]) if (d) { if (x > 0) s.x1 -= d; else if (x < 0) s.x0 += d; else if (z > 0) s.z1 -= d; else s.z0 += d; cut = true; } }
    for (const s of G.solids) { const c = s.tag === 'prop' && BUMPCUT[s.id]; if (c) s.c = Math.min(c, (s.x1 - s.x0) / 2 - 0.01, (s.z1 - s.z0) / 2 - 0.01); } if (cut) G.invalidate();
  }
  kind(o) { return BUMPED[o?.id] || BUMPED['#' + o?.tag] || BUMPED['#prop']; }
  /** 材质 → 声音。rope can gold push 是另外几样 */
  sound(mat, vol = 1, rate = 1) { const n = 'bp_' + mat; this.S.audio.play(HAS.has(n) ? n : OLD[mat], { vol, rate }); }

  // ---------------------------------------------------------------- 玩家每帧来叫
  tick(dt) {
    this.t += dt; this.since += dt; const K = this.sh, U = nudge, G = BUMP.glow; let on = 0;
    for (let i = 0; i < 2; i++) {
      const q = K[i], k = U.uNudK.value[i]; q.t += dt; const e = Math.exp(-q.d * q.t); if (e < 0.02) { if (k.x || k.y || k.z) k.set(0, 0, 0, k.w); continue; } on = 1; const s = Math.cos(q.f * q.t) * e; k.x = q.ax * s; k.y = q.az * s; k.z = q.fl * Math.max(0, 1 - q.t * 4.5);
    }
    const H = this.hot, held = this.holdK > 0.3 && this.since < 0.2; H.w = held ? Math.max(G.hold * (0.85 + 0.15 * Math.sin(this.t * 9)), H.w - dt * G.fade) : Math.max(0, H.w - dt * G.fade); this._hint(dt);
    const b = U.uNudB.value[2], k = U.uNudK.value[2], h = U.uNudH.value; if (H.w > 0.01) { this._box(b, k, H.o); k.z = 0; h.set(H.x, 0.7, H.z, H.w); on = 1; if (held && !(H.o.r || H.o.tag === 'wall')) { const q = Math.sin(this.t * 41) * 0.012 * this.holdK; U.uNudB.value[0].copy(b); U.uNudK.value[0].set(-H.nx * q, -H.nz * q, U.uNudK.value[0].z, k.w); } } else if (this.hint.k > 0.01) { this._box(b, k, this.hint.o); k.z = this.hint.k * (0.8 + 0.2 * Math.sin(this.t * 5)); h.w = 0; on = 1; } else { h.w = 0; k.z = 0; }
    U.uNudOn.value = on; this.ropes.update(dt); this._rings(dt); this._bits(dt);
  }
  _box(b, k, o) { const e = 0.05; if (o.r) b.set(o.x - o.r - e, o.z - o.r - e, o.x + o.r + e, o.z + o.r + e); else b.set(o.x0 - e, o.z0 - e, o.x1 + e, o.z1 + e); k.w = clamp(o.h ?? 1.2, 0.3, 2.6); }
  /** 快碰到细东西了：那一件自己微微亮起来 */
  _hint(dt) {
    const T = BUMP.thin, P = this.P, h = this.hint; if ((this.scan -= dt) <= 0) {
      this.scan = 0.1; let best = null, bd = T.near; const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
      if (P.speed > 0.6) for (const s of this.S.grid.near(P.pos.x, P.pos.z)) { if (!s.on || s.tag === 'wall' || s.h < 0.3 || Math.min(s.x1 - s.x0, s.z1 - s.z0) > T.d) continue; const dx = clamp(P.pos.x, s.x0, s.x1) - P.pos.x, dz = clamp(P.pos.z, s.z0, s.z1) - P.pos.z, d = Math.hypot(dx, dz) - P.r; if (d < bd && (dx * fx + dz * fz) > 0.25 * (d + P.r)) { bd = d; best = s; } }
      h.to = best ? T.glow * (1 - 0.5 * clamp(bd / T.near, 0, 1)) : 0; if (best && best !== h.o) { h.o = best; h.k *= 0.4; }
    }
    h.k = damp(h.k, h.to || 0, 9, dt);
  }
  /** 走这一步之前：前面是围栏、又够快，就先把它撞倒，一点速度都不丢 */
  charge(x, z, vx, vz, R, min) { const r = this.ropes.charge(x, z, vx, vz, R, min); if (!r) return false; this._tumble(x, z, vx, vz); return true; }
  _tumble(x, z, vx, vz) {
    const S = this.S, v = Math.hypot(vx, vz) || 1; this.hits++; if (!this.P.running && !this.laden()) { this.sound('rope', 0.6); S.puff(this.P.pos, 3); return; } /* 走着蹭倒的，人不绊 */ this.trip = 0.5; this.sound('rope', 1); haptics.feel('knock', 0.9); S.engine.shake(0.16); S.puff(this.P.pos, 6); _v.set(x + (vx / v) * 0.5, 0.8, z + (vz / v) * 0.5); S.fx.emit('star', _v, 5, { speed: 3, up: 2.4 }); S.people?.flinch(x, z, 7); this._ring(_v.x, 0.75, _v.z, 1.5); this._word(this.ropes.word, 'rope', 1.05);
  }
  /**
   * 走完这一步：hit 这一帧有没有碰着，vn 正着撞上去的速度，v0 撞之前多快，(mx, mz) 摇杆，sp 本来该多快。
   * 顺手把拐角、窄缝这两样帮掉
   */
  touch(dt, hit, vn, v0, mx, mz, mag, sp) {
    const S = this.S, G = S.grid, P = this.P, E = BUMP.ease; this.easing = Math.max(0, this.easing - dt);
    if (!hit || !G.hitObj) { if (this.easing > 0 && mag > 0.3) { P.vx = (mx / mag) * sp * 0.9; P.vz = (mz / mag) * sp * 0.9; this.easing = 0; } /* 刚从拐角让出来：接着原来的劲往前走，不用从头起步 */ this.holdT = Math.max(0, this.holdT - dt * 5); this._grow(dt); this.holdK = damp(this.holdK, 0, 14, dt); return; }
    const o = G.hitObj, nx = G.nx, nz = G.nz, x = G.hitX, z = G.hitZ, fresh = this.since > BUMP.gap || (o !== this.last && vn > P.st.moveSpeed * 0.75); this.since = 0; this.last = o; const into = mag > 0.3 ? -(mx * nx + mz * nz) / mag : 0, rope = this.ropes.of(o);
    if (fresh) { const load = this.laden(); if (load ? vn > BUMP.load : P.running && vn > P.st.moveSpeed * BUMP.fast) this.knock(o, x, z, nx, nz, vn, v0); else if (load && vn > BUMP.jolt[0]) this.jolt(nx, nz, vn); } if (rope && into > 0.4 && this.ropes.lean(rope, dt, -nx, -nz, fresh ? vn : 0)) { this._tumble(P.pos.x, P.pos.z, -nx * 2, -nz * 2); return; }
    let help = false;
    if (into > 0.5 && !P.busy) {
      const dx = mx / mag, dz = mz / mag, R = (P.held?.kind === 'art' ? 0.6 : P.r) - this.slim;
      const edge = Math.max(Math.abs(nx), Math.abs(nz)) > 0.96;
      let side = edge && G.round(P.pos, R, dx, dz, nx, nz, o, E.reach, OUT);
      // 转过去紧接着就是窄缝：先侧身，再贴边让，不能等到正对缝口才收肩。
      if (!side && edge && P.held?.kind !== 'art' && R > E.min && G.round(P.pos, E.min, dx, dz, nx, nz, o, E.reach, OUT)) { this.slim = P.r - E.min; side = OUT; }
      if (side) { const d = Math.min(OUT.d, Math.min(sp, P.st.moveSpeed) * E.side * dt); P.pos.x += OUT.x * d; P.pos.z += OUT.z * d; help = true; this.easing = 0.12; }
      else if (P.held?.kind !== 'art' && this.slim < P.r - E.min && this.holdT < 0.6 && G.free(P.pos.x + dx * 0.34, P.pos.z + dz * 0.34, E.min - 0.005) && G.free(P.pos.x + dx * 0.68, P.pos.z + dz * 0.68, E.min - 0.005)) { this.slim = P.r - E.min; help = true; this.easing = 0.12; }
    }
    if (P.running && into > 0.5 && !help && !rope && P.speed < sp * 0.45) { this.holdT += dt; this.stuck += dt; } else this.holdT = Math.max(0, this.holdT - dt * 3);
    const k = this.holdT > BUMP.hold ? 1 : 0; if (k && this.holdK < 0.05) this.sound('push', 0.4); this.holdK = damp(this.holdK, k, k ? 9 : 14, dt);
    if (k) { const H = this.hot; H.o = o; H.x = x; H.z = z; H.nx = nx; H.nz = nz; this.hn = [nx, nz]; if ((this.sweat -= dt) <= 0) { this.sweat = 0.42; _v.set(P.pos.x + nx * 0.2, 1.5, P.pos.z + nz * 0.2); S.fx.emit('water', _v, 2, { speed: 1.4, up: 2.4, size: 0.1 }); _v.set(P.pos.x + nx * 0.5, 0.1, P.pos.z + nz * 0.5); S.fx.emit('dust', _v, 1, { speed: 0.6, up: 0.4, size: 0.18, vel: [nx * 1.2, 0, nz * 1.2] }); } }
    if (!help) this._grow(dt);
  }
  /** 侧过身的慢慢站回来：两边还夹着就先不站 */
  _grow(dt) { if (!this.slim) return; const P = this.P, r = P.r - Math.max(0, this.slim - dt * BUMP.ease.back); _v.set(P.pos.x, 0, P.pos.z); if (!this.S.grid.free(_v.x, _v.z, r - 0.004)) { this.S.grid.resolve(_v, r); if (!this.S.grid.free(_v.x, _v.z, r - 0.006)) return; } this.slim = Math.max(0, this.slim - dt * BUMP.ease.back); }

  /** 推着车的那一帧前后：速度一下掉了、那头又真有东西，就是车头撞上了 */
  before() { const p = this.P.held?.p; if (!p) return null; const Q = (this._q0 ||= {}); Q.p = p; Q.vx = p.vx; Q.vz = p.vz; const h = this.P.held, v = Math.max(0.9, Math.hypot(p.vx, p.vz)), y = h.yaw || 0; if (h.v > 0.05) this.charge(p.x + p.vx * 0.03, p.z + p.vz * 0.03, Math.sin(y) * v, Math.cos(y) * v, p.r + 0.06, 0.45); return Q; } // 车贴着围栏起步也推得倒，不会卡死在绳子前
  shove(dt, Q, mag) {
    this.holdK = damp(this.holdK, 0, 14, dt); const p = Q?.p, P = this.P; if (!p || p.loaded || P.held?.p !== p) return; const dx = p.vx - Q.vx, dz = p.vz - Q.vz, d = Math.hypot(dx, dz); if (d < BUMP.cart) return;
    const G = this.S.grid, nx = dx / d, nz = dz / d; _v.set(p.x - nx * 0.12, 0, p.z - nz * 0.12); if (!G.resolve(_v, p.r + 0.04, { self: p.c }) || !G.hitObj) return; const fresh = this.since > 0.4; this.since = 0; if (fresh) this.knock(G.hitObj, G.hitX, G.hitZ, nx, nz, Math.max(d, 3), d, true);
    // 整只保险柜在地牛上，重撞只松开把手，货留在碰撞点，重新抓住就能推。
    const S = this.S, v = Math.hypot(Q.vx, Q.vz);
    if (fresh && p.type === 'safe' && canSpill(S.run.place) && !(S.carry.nextSpill > S.t) && v >= p.v * P.st.jackSpeed * SPILL.shove && -(nx * Q.vx + nz * Q.vz) >= v * SPILL.front) {
      S.heavy.letGo(); this.reach = SPILL.catch; S.carry.nextSpill = S.t + (S.api.coach ? SPILL.easyGap : SPILL.gap);
    }
  }

  // ---------------------------------------------------------------- 撞的那一下
  /** 手里抱着怕碰的东西：两根以上的金条、钱袋、画、老物件 */
  laden() { const h = this.P.held; return BIG.has(h?.kind) && !(h.kind === 'stack' && h.bars.length < 2); }
  /** 抱着货慢慢碰上：人不弹开、不冒字，怀里的东西往前一冲。金塔歪过头照样会倒，画和老物件只晃 */
  jolt(nx, nz, vn) {
    const h = this.P.held; this.hits++; this.sound('gold', clamp(vn * 0.14, 0.12, 0.45)); haptics.feel('knock', 0.2);
    if (h.kind === 'stack') { const k = vn * BUMP.jolt[1] * (0.215 + 0.142 * h.bars.length) * this.P.st.sway; h.vx -= nx * k; h.vz -= nz * k; } else if (h.kind !== 'sack') this.S.carry.bump(vn, 0);
  }
  knock(o, x, z, nx, nz, vn, v0, cart = false) {
    const S = this.S, P = this.P, [mat, amp, drop] = this.kind(o), M = BUMPMAT[mat] || BUMPMAT.wood, h = P.held, load = cart || BIG.has(h?.kind) && !(h.kind === 'stack' && h.bars.length < 2), graze = !cart && vn < v0 * BUMP.graze && vn < P.st.moveSpeed * 0.8;
    const van = o.tag === 'van', lv = van ? 0 : load ? 2 : P.running && vn > P.st.moveSpeed * 0.95 && !BUMP.soft.includes(o.id) ? 1 : 0, C = BUMP.lv[lv], old = this.tired.get(o), n = old ? Math.max(0, old.n - (this.t - old.t) / BUMP.rest) : 0, k = BUMP.tired[Math.min(BUMP.tired.length - 1, Math.round(n))] * (graze ? 0.35 : clamp(vn / (lv === 1 ? 6 : 4), 0.65, van ? 0.65 : 1.15)); this.tired.set(o, { n: n + 1, t: this.t }); this.hits++;
    const y = Math.min(o.h ?? 1, 1.15) * 0.75; if (!this.r || this.r.t > 0.12 || C.flat * k > this.r.k * BUMP.lv[this.r.lv].flat) this.r = { lv, k, nx, nz, t: 0, graze };
    { const q = this.sh[(this.turn = 1 - this.turn)], a = amp * C.obj * k; this._box(nudge.uNudB.value[this.turn], nudge.uNudK.value[this.turn], o); q.t = 0; q.ax = -nx * a; q.az = -nz * a; q.f = M.f; q.d = M.d; q.fl = o.tag === 'wall' ? 0 : 0.55 * k * (lv ? 1 : 0.85); }
    const H = this.hot; H.o = o; H.x = x; H.z = z; H.nx = nx; H.nz = nz; H.w = BUMP.glow.hit * k * (lv ? 1.35 : 1);
    this.sound(mat, (lv ? 0.95 : 0.55) * clamp(k, 0.3, 1), 0.94 + this.rng() * 0.12); if (lv === 2 && !graze) this.sound('gold', 0.4 * k); haptics.feel('knock', [0.35, 0.9, 1][lv] * k);
    _v.set(P.pos.x, 0.1, P.pos.z); S.fx.emit('dust', _v, Math.ceil(C.dust * k), { speed: 1 + lv, up: 0.5, size: 0.2, spread: 0.3 }); if (graze) return;
    _v.set(x, y, z); if (C.star && k > 0.5) S.fx.emit('star', _v, Math.round(C.star * k), { speed: 2.8, up: 2.2, size: 0.26 }); this._ring(x + nx * 0.08, 0.85, z + nz * 0.08, C.ring * (0.6 + 0.4 * k)); S.engine.shake(C.shake * k); if (lv) S.people?.flinch(x, z, 5);
    const force = !canSpill(S.run.place) || van || o.id === 'rope' || cart ? 0 : impact(P, vn, v0, !!S.api.coach);
    if (canSpill(S.run.place) && (h?.kind === 'art' || h?.kind === 'relic')) S.carry.bump(vn, force);
    if (S.run.place.id === 'zero' && !cart && impact(P, vn, v0, false)) this.flinch.start(8);
    const lost = spill(S.carry, nx, nz, force);
    if (lv === 1 && k > 0.6) this.dizzy = 0.95; if (drop) this._drop(drop, o, x, z, nx, nz, k, lv); if (!lost && C.size && (lv ? k > 0.5 : k > BUMP.fresh && !van && !BUMP.soft.includes(o.id))) /* 货架、展柜、运钞车是冲着它们去的，走着碰上不冒字 */ this._word(lv === 2 && !cart && mat !== 'glass' ? WORD.load : WORD[mat], mat, C.size * (0.8 + 0.2 * k));
  }
  _word(w, mat, size) { const S = this.S, P = this.P; if (this.t - this.wordT < BUMP.word) return; this.wordT = this.t; const r = this.r, b = r ? BUMP.lv[r.lv].back : 0; _v.set(P.pos.x + (r?.nx || 0) * b, 2.85, P.pos.z + (r?.nz || 0) * b); S.ui.fx?.querySelector?.('.pow')?.remove(); S.ui.floatAt(_v, S.camera, w + '!', 'pow.p-' + mat, size); }
  /** 各样东西自己的反应 */
  _drop(what, o, x, z, nx, nz, k, lv) {
    const S = this.S, R = this.rng, top = Math.min(o.h ?? 1, 1.3), big = lv ? 1 : 0.45, n = (a) => Math.max(1, Math.round(a * big * k)), cx = o.r ? o.x : clamp(x, o.x0 + 0.2, Math.max(o.x0 + 0.2, o.x1 - 0.2)) - nx * 0.3, cz = o.r ? o.z : clamp(z, o.z0 + 0.2, Math.max(o.z0 + 0.2, o.z1 - 0.2)) - nz * 0.3; _v.set(cx, top, cz);
    if (what === 'leaf') { for (let i = 0; i < n(13); i++) S.fx.emit('confetti', _v, 1, { speed: 1.7, up: 2.2, spread: 0.4, size: 0.2, color: LEAVES[i % 3] }); }
    else if (what === 'paper') { for (let i = 0; i < n(7); i++) S.fx.emit('confetti', _v, 1, { speed: 1.6, up: 2.6, spread: 0.3, size: 0.24, color: PAPERS[i & 1] }); }
    else if (what === 'puff') { S.fx.emit('confetti', _v, n(8), { speed: 1.5, up: 1.6, spread: 0.4, size: 0.12, color: '#ffffff' }); S.fx.emit('dust', _v, n(6), { speed: 1.4, up: 0.9, size: 0.3 }); }
    else if (what === 'spark') S.fx.emit('spark', _v.set(x, 0.9, z), n(12), { speed: 3, up: 2.4 });
    else if (what === 'glint') S.fx.emit('star', _v, n(6), { speed: 1.2, up: 1.6, size: 0.16, color: '#ffffff', spread: 0.5 });
    else if (what === 'water') S.fx.emit('water', _v, n(16), { speed: 1.8, up: 3, spread: 0.2 });
    else if (what === 'pens') for (let i = 0; i < n(3.4); i++) this._bit(cx + (R() - 0.5) * 0.4, top + 0.12, cz, nx * (0.7 + R()) + (R() - 0.5), 2.4 + R() * 1.6 * k, nz * (0.7 + R()) + (R() - 0.5), 0.055, 0.32, PENS[i % 3]);
    else if (what === 'can') { const c = this.cans.get(o) || 0; if (c >= 3 && lv < 1) return; this.cans.set(o, c + 1); const a = o.x1 - o.x0 > o.z1 - o.z0; this._bit(x + nx * 0.14, 0.5, z + nz * 0.14, nx * (1.7 + R()) + (a ? R() - 0.5 : 0), 1.5, nz * (1.7 + R()) + (a ? 0 : R() - 0.5), 0.15, 0.27, CANS[c % 3], true); }
  }

  // ---------------------------------------------------------------- 冲击环、掉出来的小东西
  _ring(x, y, z, size) { if (this.ring.length < 4) this.ring.push({ x, y, z, size, t: 0 }); }
  _rings(dt) {
    const A = this.ring, W = this.rings; if (!A.length) { if (W.mesh.visible) W.mesh.visible = false; return; } W.begin();
    for (let i = A.length - 1; i >= 0; i--) { const q = A[i]; q.t += dt; const u = q.t / 0.34; if (u >= 1) { A.splice(i, 1); continue; } W.push(SP.ring, q.x, q.y, q.z, q.size * (0.5 + 0.5 * u), 3.4, 2.7, 1.3, 1, u, 0); if (u < 0.35) W.push(SP.star, q.x, q.y, q.z, q.size * 0.42 * (1 - u), 2.4, 1.8, 0.8, 0.8, u, 0, 0, 0, 0, 0, 0.3); } W.end();
  }
  _bit(x, y, z, vx, vy, vz, r, h, col, roll = false) { const A = this.bit; if (A.length >= BUMP.bits) A.shift(); A.push({ x, y, z, vx, vy, vz, r, h, col, roll, t: 0, a: this.rng() * 6, b: 1.2, w: (this.rng() - 0.5) * 22, yaw: Math.atan2(vx, vz) }); }
  _bits(dt) {
    const A = this.bit, M = this.bits; if (!A.length) { if (M.visible) { M.visible = false; M.count = 0; } return; } let n = 0;
    for (let i = A.length - 1; i >= 0; i--) {
      const q = A[i]; q.t += dt; if (q.t > 2.6) { A.splice(i, 1); continue; } q.vy -= 14 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; const f = q.r;
      if (q.y < f) { q.y = f; if (q.vy < -1.6) { if (q.roll && q.vy < -2.4) this.sound('can', 0.5); q.vy *= -0.38; q.vx *= 0.75; q.vz *= 0.75; } else { q.vy = 0; const g = Math.exp(-(q.roll ? 0.9 : 5) * dt); q.vx *= g; q.vz *= g; } q.b = damp(q.b, 1.5708, 12, dt); q.w *= Math.exp(-9 * dt); q.a += q.roll ? (Math.hypot(q.vx, q.vz) / q.r) * dt : 0; } else q.b += q.w * dt * 0.6;
    }
    for (const q of A) { const k = Math.min(1, (2.6 - q.t) * 5); _q.setFromEuler(E3.set(q.a, q.yaw + 1.5708, q.b, 'YZX')); M.setMatrixAt(n, _m.compose(_v.set(q.x, q.y, q.z), _q, _s.set(q.r * 2 * k, q.h * k, q.r * 2 * k))); M.setColorAt(n, q.col); n++; }
    M.count = n; M.visible = n > 0; M.instanceMatrix.needsUpdate = true; M.instanceColor.needsUpdate = true;
  }

  // ---------------------------------------------------------------- 人的样子
  /** 给 animate 的几样：摆什么姿势、脚蹬多快 */
  look(dt, carry) {
    const r = this.r, P = this.P, X = (this._X ||= {}); X.pose = undefined; X.rate = undefined; X.speed = undefined; this.trip = Math.max(0, this.trip - dt); if (P.grab) { this.r = null; this.holdK = 0; return X; }
    const own = carry === 'none' && !P.busy && !(P.actionT > 0) && !(P.charge > 0);
    if (this.holdK > 0.25) { X.speed = 2.7; if (own) { X.pose = SHOVE; X.rate = 18; } }
    if (own) { if (this.trip > 0.12) { X.pose = TRIP; X.rate = 26; } if (r && !r.graze) { const x = r.t / BUMP.lv[r.lv].t; if (r.lv === 0 ? x < 0.5 : x < 0.8) { X.pose = r.lv === 0 ? BRACE : r.t < 0.1 ? SPLAT : REEL; X.rate = r.t < 0.1 ? 60 : 22; } } }
    if (this.reach > 0 && !P.grab) { this.reach -= dt; const u = 1 - this.reach / SPILL.catch; if (own && u > .24) { X.pose = u < .48 ? TRIP : u < .74 ? SHOVE : BRACE; X.rate = 26; } }
    return X;
  }
  /** animate 之后再叠上去：压扁弹回、后仰、蹦一下、眼睛、晃脑袋 */
  pose(dt) {
    const P = this.P, b = P.ch.body, r = this.r, cy = Math.cos(P.yaw), sy = Math.sin(P.yaw); let X = 1, Y = 1, Z = 1, ox = 0, oy = 0, oz = 0, rx = 0, rz = 0, eye = 0;
    if (r) {
      const C = BUMP.lv[r.lv], T = C.t, x = r.t / T; if (x >= 1) this.r = null; else {
        const lx = r.nx * cy - r.nz * sy, lz = r.nx * sy + r.nz * cy, q = Math.max(0, r.t - C.stop), s = C.flat * r.k * Math.exp(-5.5 * q) * Math.cos(16 * q), w = hump(x), t = C.lean * r.k * (w - 0.3 * Math.sin(Math.PI * clamp((x - 0.62) / 0.38, 0, 1))), back = C.back * r.k * w - 0.1 * Math.max(0, 1 - r.t / 0.06); if (r.graze) { rz -= t * lx * 1.4; rx += t * lz; } else {
          X = 1 - s * Math.abs(lx) + s * 0.5 * Math.abs(lz); Z = 1 - s * Math.abs(lz) + s * 0.5 * Math.abs(lx); Y = 1 + s * 0.55 - (r.lv === 2 ? 0.1 * w : 0); ox = lx * back; oz = lz * back; oy = C.hop * r.k * Math.sin(Math.PI * clamp(x / 0.5, 0, 1)); rx = t * lz; rz = -t * lx; if (r.lv === 2) rz += 0.13 * r.k * Math.sin(r.t * 12) * (1 - x);
          eye = r.t < C.eye ? 0.1 : 1.4; if (r.lv) this.head.rotation.z += Math.sin(r.t * 21) * 0.4 * r.k * Math.exp(-4 * r.t);
        }
        r.t += dt;
      }
    }
    if (this.holdK > 0.01 && this.hn) { const [nx, nz] = this.hn, k = this.holdK, lx = nx * cy - nz * sy, lz = nx * sy + nz * cy; ox += lx * 0.3 * k; oz += lz * 0.3 * k; rx -= lz * 0.34 * k; rz += lx * 0.34 * k; X += Math.sin(this.t * 30) * 0.008 * k; if (!eye) eye = 0.4; } // 人往后站半步、身子斜着顶上去，脚底打滑
    if (this.trip > 0) { const k = Math.sin(Math.PI * clamp(this.trip / 0.5, 0, 1)); rx += 0.26 * k; oy += 0.1 * k; eye = 1.4; }
    b.scale.set(X, Y, Z); b.position.x += ox; b.position.y = oy; b.position.z = oz; b.rotation.x = rx; b.rotation.z += rz; if (eye) this.eyes.scale.y = eye;
    if (this.dizzy > 0) { this.dizzy -= dt; if (this.stars && !P.grab) { this.stars.visible = this.dizzy < 0.85; this.stars.rotation.y += dt * 7; this.stars.scale.setScalar(clamp(this.dizzy * 6, 0, 1) * 1.15); } } else if (this.stars && !P.grab) this.stars.scale.setScalar(1);
  }
}
const E3 = new THREE.Euler();
