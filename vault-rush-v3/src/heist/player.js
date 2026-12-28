// 玩家：移动（惯性 + 滑墙）、体力、负重、背包、被抓/挣脱、角色动画
import * as THREE from 'three';
import { LOOT } from '../data/compat.js';
import { clamp, damp, dampAngle, wrapAngle } from '../core/util.js';
import { createCharacter } from '../art/characters.js';
import { gearLevels } from '../data/stages.js';
import { TRIAL } from '../trial/flag.js';

const _p = new THREE.Vector3();
// 剪影只是一块平涂的影子：用几何体末尾附带的粗替身（和投影用的是同一份，见 art/characters.js），省下整个主角的面数
const coarse = (r, s, c, g) => { const q = g.userData.shade; if (q) { g.drawRange.start = q[0]; g.drawRange.count = q[1]; } }, fine = (r, s, c, g) => { const q = g.userData.shade; if (q) { g.drawRange.start = 0; g.drawRange.count = q[0]; } };
export const slotsOf = (t) => LOOT[t].slots || 1;

export class Player {
  constructor(S) {
    this.S = S; this.st = S.run.stats;
    this.ch = createCharacter({ kind: 'player', gear: gearLevels(S.state) }); S.scene.add(this.ch.root); // 基地里买的装备全穿在身上
    this.r = 0.4;
    this.pos = this.ch.root.position; this.pos.set(S.grid.start.x, 0, S.grid.start.z);
    this.vx = this.vz = 0; this.ax = this.az = 0; this.yaw = Math.PI; this.speed = 0; this.turn = 0;
    this.stamina = this.st.stamina; this.winded = false; this.running = false;
    this.bag = []; this.bagSlots = 0; this.held = null; this.busy = null;
    this.hearts = this.st.hearts; this.inv = 0; this.grab = null;
    this.lift = 0; this.action = 'none'; this.actionT = 0; this.scared = 0; this.stepT = 0; this.bagPop = 0; this.slow = 1;
    this._silhouette();
  }
  /** 被遮挡时显示的剪影：先画深度测试取反的一层，再画本体 */
  _silhouette() {
    const list = []; this.ch.root.traverse((o) => { if (o.isMesh) list.push(o); });
    const m = new THREE.MeshBasicMaterial({ color: '#ffd9a0', depthFunc: THREE.GreaterDepth, depthWrite: false, fog: false });
    for (const o of list) {
      if ([].concat(o.material)[0].transparent) continue;
      const c = o.isSkinnedMesh ? new THREE.SkinnedMesh(o.geometry, m) : new THREE.Mesh(o.geometry, m);
      if (o.isSkinnedMesh) c.bind(o.skeleton, o.bindMatrix);
      c.renderOrder = 1; c.castShadow = c.receiveShadow = false; c.frustumCulled = false; c.userData.sil = true; c.onBeforeRender = coarse; c.onAfterRender = fine; this.S.rf?.hide.push(c); // 剪影不进倒影
      o.renderOrder = 2; o.add(c);
    }
    this.silMat = m;
  }

  // ---------- 背包 ----------
  get bagCap() { return this.st.bagCap; }
  room(type) { return this.bagSlots + slotsOf(type) <= this.bagCap; }
  bagValue() { return this.bag.reduce((a, b) => a + this.S.level.val(b.type, b.q), 0); }
  /** 能否放入；swap=true 时允许挤掉更便宜的 */
  canStow(type, swap = true) {
    if (this.room(type)) return true; if (!swap) return false;
    let need = this.bagSlots + slotsOf(type) - this.bagCap, lose = 0; const v = this.S.level.val(type), d = v / slotsOf(type);
    for (const b of this.bag.slice().sort((a, c) => this.S.level.val(a.type) / slotsOf(a.type) - this.S.level.val(c.type) / slotsOf(c.type))) {
      if (this.S.level.val(b.type) / slotsOf(b.type) >= d) return false; need -= slotsOf(b.type); lose += this.S.level.val(b.type); if (need <= 0) return lose < v;
    }
    return false;
  }
  stow(item) {
    if (!this.canStow(item.type)) return false;
    let dropped = 0;
    while (!this.room(item.type)) {
      let k = 0, bd = 1e30; this.bag.forEach((b, i) => { const d = this.S.level.val(b.type) / slotsOf(b.type); if (d < bd) { bd = d; k = i; } });
      const [o] = this.bag.splice(k, 1); this.bagSlots -= slotsOf(o.type); dropped++;
      const a = Math.random() * 6.28; this.S.items.drop(o, this.pos.x, 0.9, this.pos.z, Math.cos(a) * 1.6, 2.4, Math.sin(a) * 1.6, { hold: 4 });
    }
    if (dropped) this.S.floatP('腾出背包', 'info', 0.7);
    this.bag.push(item); this.bagSlots += slotsOf(item.type); this.bagPop = 1;
    this.ch.setBag(this.bagSlots / this.bagCap);
    return true;
  }
  unstow(i) { const [b] = this.bag.splice(i, 1); this.bagSlots -= slotsOf(b.type); this.ch.setBag(this.bagSlots / this.bagCap); return b; }
  back(out) { return this.ch.anchors.back.getWorldPosition(out); }
  hands(out) { return this.ch.anchors.hands.getWorldPosition(out); }
  /** 怀抱点。背对镜头（往画面上方走）时举高并略往前送，让货从头顶上方露出来，不被身体挡住 */
  hug(out, k = 1) {
    this.hands(out); const a = clamp(-Math.cos(this.yaw) * 1.5, 0, 1) * k; if (!a) return out;
    out.y += 0.54 * a; out.x += Math.sin(this.yaw) * 0.12 * a; out.z += Math.cos(this.yaw) * 0.12 * a; return out;
  }

  // ---------- 负重 ----------
  get load() {
    let w = 0; for (const b of this.bag) w += LOOT[b.type].weight; const h = this.held;
    if (h) w += h.kind === 'stack' ? h.bars.length * LOOT.gold.weight : h.kind === 'sack' ? h.h.length * LOOT.coin.weight : h.kind === 'art' ? LOOT[h.item.type].weight : 0;
    return w;
  }
  /** 手感重量：只管走得多慢，和占几格是两回事 */
  get heft() {
    let w = 0; for (const b of this.bag) w += LOOT[b.type].heft; const h = this.held;
    return h ? w + (h.kind === 'stack' ? h.bars.length * LOOT.gold.heft : h.kind === 'sack' ? h.h.length * LOOT.coin.heft : h.kind === 'art' ? LOOT[h.item.type].heft : 0) : w;
  }
  speedMult() {
    const h = this.held; let m = 1 / (1 + this.heft * 0.0105 * this.st.loadSlow);
    if (h) m *= h.kind === 'sack' ? (h.charge > 0 ? 0.32 : 0.8) : h.kind === 'art' ? 0.84 : h.kind === 'hook' ? 0.86 : h.kind === 'stack' ? 0.96 : 1;
    return m;
  }

  act(name, t = 0.25) { this.action = name; this.actionT = t; }

  update(dt) {
    const S = this.S, inp = S.input, st = this.st; if (dt <= 0) return;
    this.inv = Math.max(0, this.inv - dt); this.bagPop = Math.max(0, this.bagPop - dt * 5); this.scared = Math.max(0, this.scared - dt);
    if (this.actionT > 0 && (this.actionT -= dt) <= 0) this.action = 'none';
    if (this.grab) return this._struggle(dt);
    let mx = 0, mz = 0; const ctl = S.phase === 'play';
    if (ctl) { mx = inp.move.x; mz = -inp.move.y; }
    if (this.held?.kind === 'pallet') { S.heavy.drive(dt, mx, mz, ctl && inp.run); return; }
    if (this.busy?.lock) mx = mz = 0;
    const mag = Math.min(1, Math.hypot(mx, mz)), load = this.load;
    // 体力
    // 触屏摇杆推到底等于奔跑：抱着名画/宝物/金塔时不触发，免得误伤
    const soft = TRIAL && S.chase.carrying ? true : inp.touch && inp.stick?.active && (this.held?.kind === 'art' || this.held?.kind === 'stack');
    if (soft && inp.run && !this._softTold && mag > 0.9) { this._softTold = true; S.floatP(TRIAL ? '抱稳了走' : '抱稳了走，先不跑', 'info', 0.8); }
    const want = ctl && inp.run && !soft && mag > 0.3 && !this.winded && !(this.held?.charge > 0) && !this.busy;
    this.running = want && this.stamina > 0;
    if (this.running) { this.stamina -= st.staminaDrain * (1 + load / 90) * dt; if (this.stamina <= 0) { this.stamina = 0; this.winded = true; } }
    else { this.stamina = Math.min(st.stamina, this.stamina + st.regen * (mag < 0.1 ? 1.3 : 1) * dt); if (this.stamina > st.stamina * 0.3) this.winded = false; }
    const sp = st.moveSpeed * this.speedMult() * (this.running ? st.sprint : 1) * (this.winded ? 0.85 : 1) * this.slow * mag;
    const tx = mag ? (mx / mag) * sp : 0, tz = mag ? (mz / mag) * sp : 0;
    const k = mag ? 11 / (1 + load * 0.008) : 13 / (1 + load * 0.006); // 重了起停都更拖沓
    const ox = this.vx, oz = this.vz;
    this.vx = damp(this.vx, tx, k, dt); this.vz = damp(this.vz, tz, k, dt);
    this.pos.x += this.vx * dt; this.pos.z += this.vz * dt;
    const R = this.held?.kind === 'art' ? 0.6 : this.r;
    if (S.grid.resolve(this.pos, R)) {
      const nx = S.grid.nx, nz = S.grid.nz, vn = this.vx * nx + this.vz * nz;
      if (vn < 0) { this.vx -= vn * nx; this.vz -= vn * nz; if (vn < -2.6) S.carry.bump(-vn, S.grid.hitTag); }
    }
    this.pos.y = 0;
    const kk = 1 - Math.exp(-28 * dt); this.ax += ((this.vx - ox) / dt - this.ax) * kk; this.az += ((this.vz - oz) / dt - this.az) * kk;
    this.speed = Math.hypot(this.vx, this.vz);
    // 朝向
    const y0 = this.yaw;
    if (this.busy?.yaw !== undefined) this.yaw = dampAngle(this.yaw, this.busy.yaw, 16, dt);
    else if (this.held?.charge > 0 && this.held.aimYaw !== undefined) this.yaw = dampAngle(this.yaw, this.held.aimYaw, 18, dt);
    else if (mag > 0.05) this.yaw = dampAngle(this.yaw, Math.atan2(mx, mz), this.held?.kind === 'art' ? 8 : 15, dt);
    else if (this.faceYaw !== undefined) this.yaw = dampAngle(this.yaw, this.faceYaw, 10, dt);
    this.turn = damp(this.turn, wrapAngle(this.yaw - y0) / dt, 18, dt);
    this._anim(dt);
    // 脚步
    this.stepT += this.speed * dt; const stride = this.running ? 1.5 : 1.15;
    if (this.stepT > stride) { this.stepT = 0; S.audio.play('step', { vol: this.running ? 0.55 : 0.3, rate: this.running ? 1.1 : 0.95 }); if (this.running) S.puff(this.pos, 1); S.carry.onStep?.(this.running); }
  }
  _anim(dt) {
    const h = this.held, carry = !h ? 'none' : { stack: 'stack', sack: 'shoulder', art: 'two', pallet: 'push', hook: 'pull' }[h.kind];
    this.ch.root.rotation.y = this.yaw;
    const lean = clamp((this.ax * Math.sin(this.yaw) + this.az * Math.cos(this.yaw)) * 0.006, -0.16, 0.2);
    this.ch.animate(dt, { speed: this.speed, carry, action: this.actionT > 0 || this.busy ? (this.busy?.action || this.action) : 'none', stun: !!this.grab, scared: this.scared > 0 && !!this.busy, lean });
    const blink = this.inv > 0 && !this.grab && Math.sin(this.S.t * 34) > 0.2; this.ch.root.visible = !this.hidden && !blink;
  }

  // ---------- 被抓 ----------
  caught(guard) {
    const S = this.S; if (this.inv > 0 || this.grab || S.phase !== 'play') return false;
    if (TRIAL && S.chase.block(guard)) return false; // 镇店货替人挡了一下
    S.run.grabs++; S.cancelBusy(); if (TRIAL) S.chase.spill(); S.carry.scatter(guard);
    S.audio.play('grabbed'); S.engine.shake(0.6); S.hitStop(0.12);
    if (this.hearts <= 0) { S.busted(guard); return true; }
    this.hearts--; this.grab = { t: 0, dur: 1.5 * this.st.stun, guard };
    this.vx = this.vz = 0; S.hud?.onGrab(this.hearts);
    return true;
  }
  _struggle(dt) {
    const g = this.grab, S = this.S; g.t += dt;
    if (S.input.btn('action').pressed || S.input.btn('throw').pressed) { g.t += 0.16; S.audio.play('kick', { vol: 0.4, rate: 1.2 }); g.wig = 1; }
    g.wig = Math.max(0, (g.wig || 0) - dt * 6);
    this.pos.x += Math.sin(S.t * 40) * 0.012; this.yaw += Math.sin(S.t * 26) * 0.05 * (1 + g.wig * 2);
    this.speed = 0; this._anim(dt);
    if (g.t >= g.dur) {
      this.grab = null; this.inv = 2; S.audio.play('breakfree'); S.guards.shove(this.pos, 3.2, 1.6); S.engine.shake(0.35);
      S.floatP('挣脱！', 'good', 1.2); S.fx.emit('dust', this.pos, 14, { speed: 4, up: 1.5 }); this.stamina = Math.max(this.stamina, this.st.stamina * 0.7); this.winded = false;
    }
  }
}
