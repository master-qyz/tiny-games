// 玩家：移动（惯性 + 滑墙）、体力、手感重量、背包、被抓/挣脱、角色动画
// 手里的东西 P.held = { kind, item?, … }。带 drive(dt, mx, mz, run) 的，移动整个交给它（推车、大活那几件）；
//   放下、散落先问它自己的 release(how)、scatter(g)；heft 是手感重量；pose 是角色动作（two shoulder push pull stack）
import * as THREE from 'three';
import { L } from '../i18n.js';
import { NOOK_POSE } from '../data/tune/models.js';
import { LOOT } from '../data/loot.js';
import { EPS } from '../game/slots.js';
import { clamp, damp, dampAngle, wrapAngle } from '../core/util.js';
import { createCharacter } from '../art/characters.js';
import { gearLevels } from '../data/stages.js';
import { bagOf } from './take.js';
import { canSpill } from './spill.js';
import { Bump } from './bump.js';

const _p = new THREE.Vector3();
// 剪影只是一块平涂的影子：用几何体末尾附带的粗替身（和投影用的是同一份，见 art/characters.js），省下整个主角的面数
const coarse = (r, s, c, g) => { const q = g.userData.shade; if (q) { g.drawRange.start = q[0]; g.drawRange.count = q[1]; } }, fine = (r, s, c, g) => { const q = g.userData.shade; if (q) { g.drawRange.start = 0; g.drawRange.count = q[0]; } };
const POSE = { stack: 'stack', sack: 'shoulder', art: 'two', relic: 'two', big: 'two', push: 'push', cart: 'push', hook: 'pull', tow: 'pull' };

export class Player {
  constructor(S) {
    this.S = S; this.st = S.run.stats;
    this.ch = createCharacter({ kind: 'player', gear: gearLevels(S.state) }); S.scene.add(this.ch.root); // 基地里买的装备全穿在身上
    this.r = 0.4;
    this.pos = this.ch.root.position; this.pos.set(S.grid.start.x, 0, S.grid.start.z);
    this.vx = this.vz = 0; this.ax = this.az = 0; this.yaw = Math.PI; this.speed = 0; this.turn = 0;
    this.stamina = this.st.stamina; this.winded = false; this.running = false;
    this.bag = []; this.bagSlots = 0; this.bagHeft = 0; this.held = null; this.busy = null;
    /** 滑行 { m 松手还滑几米, brake 推着杆时抓地打几折 }，滑轮鞋、喷淋写它。no：谁不许我冲刺；charge：正在蓄力抛东西（0–1） */
    this.glide = null; this.no = new Set(); this.charge = 0;
    this.hearts = this.st.hearts; this.inv = 0; this.grab = null;
    this.lift = 0; this.action = 'none'; this.actionT = 0; this.scared = 0; this.stepT = 0; this.bagPop = 0; this.slow = 1;
    this._silhouette(); this.bump = new Bump(S, this); // 撞上东西的反应、围栏、拐角帮一把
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

  // ---------- 背包（格数和车位同一把尺子：一格 8 捆钞票） ----------
  get bagCap() { return this.st.bagCap; }
  /** 放得下吗（不挤别的）。it 可以是货，也可以只给种类 */
  room(it) { return this.bagSlots + bagOf(typeof it === 'string' ? this.S.take.sample(it) : it) <= this.bagCap + EPS; }
  bagValue() { let v = 0; for (const b of this.bag) v += this.S.take.worth(b); return v; }
  /** 每格值多少 */
  _dens(b) { return this.S.take.worth(b) / bagOf(b); }
  /** 能否放入；swap=true 时允许挤掉更便宜的 */
  canStow(it, swap = true) {
    if (typeof it === 'string') it = this.S.take.sample(it); const n = bagOf(it); if (!n) return false; if (this.room(it)) return true; if (!swap) return false;
    let need = this.bagSlots + n - this.bagCap, lose = 0; const v = this.S.take.worth(it), d = v / n;
    for (const b of this.bag.slice().sort((a, c) => this._dens(a) - this._dens(c))) {
      if (this._dens(b) >= d) return false; need -= bagOf(b); lose += this.S.take.worth(b); if (need <= EPS) return lose < v;
    }
    return false;
  }
  stow(item) {
    if (!this.canStow(item)) return false;
    let dropped = 0;
    while (!this.room(item)) {
      let k = 0, bd = 1e30; this.bag.forEach((b, i) => { const d = this._dens(b); if (d < bd) { bd = d; k = i; } });
      const o = this.unstow(k), a = this.S.rng() * 6.28; dropped++;
      this.S.items.drop(o, this.pos.x, 0.9, this.pos.z, Math.cos(a) * 1.6, 2.4, Math.sin(a) * 1.6, { hold: 4 });
    }
    if (dropped) this.S.floatP(L('腾出背包', 'Made room'), 'info', 0.7);
    this.bag.push(item); this.bagPop = 1; this._weigh(); return true;
  }
  unstow(i) { const [b] = this.bag.splice(i, 1); this._weigh(); return b; }
  /** 一次倒空，返回里面的货 */
  emptyBag() { const b = this.bag; this.bag = []; this._weigh(); return b; }
  _weigh() { let n = 0, w = 0; for (const b of this.bag) { n += bagOf(b); w += LOOT[b.type].heft; } this.bagSlots = n; this.bagHeft = w; this.ch.setBag(n / this.bagCap); }
  back(out) { return this.ch.anchors.back.getWorldPosition(out); }
  hands(out) { return this.ch.anchors.hands.getWorldPosition(out); }
  /** 怀抱点。背对镜头（往画面上方走）时举高并略往前送，让货从头顶上方露出来，不被身体挡住 */
  hug(out, k = 1) {
    this.hands(out); const a = clamp(-Math.cos(this.yaw) * 1.5, 0, 1) * k; if (!a) return out;
    out.y += 0.54 * a; out.x += Math.sin(this.yaw) * 0.12 * a; out.z += Math.cos(this.yaw) * 0.12 * a; return out;
  }

  // ---------- 重量与快慢 ----------
  /** 手感重量：只管走得多慢，和占几格是两回事 */
  heft() {
    const h = this.held; if (!h) return this.bagHeft;
    return this.bagHeft + (h.heft ?? (h.kind === 'stack' ? h.bars.length * LOOT.gold.heft : h.kind === 'sack' ? h.h.length * LOOT.coin.heft : h.item ? LOOT[h.item.type].heft : 0));
  }
  speedMult() {
    const h = this.held; let m = 1 / (1 + this.heft() * 0.0105 * this.st.loadSlow); if (this.charge > 0) m *= 0.4;
    if (h) m *= h.kind === 'sack' ? 0.8 : h.kind === 'art' ? 0.84 : h.kind === 'hook' ? 0.86 : h.kind === 'stack' ? 0.96 : 1;
    return m;
  }
  /** 不许冲刺 / 解除。src 是谁说的，各说各的 */
  lockRun(src) { this.no.add(src); }
  freeRun(src) { this.no.delete(src); }

  act(name, t = 0.25, grip) { this.action = name; this.actionT = t; this.grip = grip; }

  update(dt) {
    const S = this.S, inp = S.input, st = this.st; if (dt <= 0) return;
    this.inv = Math.max(0, this.inv - dt); this.bagPop = Math.max(0, this.bagPop - dt * 5); this.scared = Math.max(0, this.scared - dt);
    if (this.actionT > 0 && (this.actionT -= dt) <= 0) this.action = 'none';
    const B = this.bump; B.tick(dt);
    if (this.grab) return this._struggle(dt);
    let mx = 0, mz = 0; const ctl = S.phase === 'play';
    if (ctl) { mx = inp.move.x; mz = -inp.move.y; }
    if (this.busy?.air) { this._anim(dt); return; } // 在墙顶上飞：别按脚下的墙推人
    if (this.held?.drive) { const q = B.before(), v = this.held.drive(dt, mx, mz, ctl && inp.run && st.canRun && !this.no.size); B.shove(dt, q); if (typeof v === 'number') { this.speed = v; this._anim(dt); this._steps(dt); } return; } // 返回速度的，动作和脚步由这里管；推车自己全管
    if (this.busy?.lock) mx = mz = 0;
    const mag = Math.min(1, Math.hypot(mx, mz)), load = this.heft(), M = S.mult;
    // 体力
    // 触屏摇杆推到底等于奔跑：抱着画、镇店货、金塔时不触发，免得误伤
    const soft = this.no.size > 0 || !st.canRun || (inp.touch && inp.stick?.active && (this.held?.kind === 'art' || this.held?.kind === 'stack'));
    if (soft && inp.run && !this._softTold && mag > 0.9 && st.canRun) { this._softTold = true; S.floatP(L('抱稳了走', 'Easy does it'), 'info', 0.8); } // 不许跑的鞋由它自己的插件说
    const want = ctl && inp.run && !soft && mag > 0.3 && !this.winded && !(this.charge > 0) && !this.busy;
    this.running = want && this.stamina > 0;
    if (this.running) { this.stamina -= st.staminaDrain * (1 + load / 90) * dt; if (this.stamina <= 0) { this.stamina = 0; this.winded = true; } }
    else { this.stamina = Math.min(st.stamina, this.stamina + st.regen * (mag < 0.1 ? 1.3 : 1) * dt); if (this.stamina > st.stamina * 0.3) this.winded = false; }
    const sp = st.moveSpeed * M.get('move') * this.speedMult() * (this.running ? st.sprint : 1) * (this.winded ? 0.85 : 1) * this.slow * mag;
    const tx = mag ? (mx / mag) * sp : 0, tz = mag ? (mz / mag) * sp : 0, gl = this.glide;
    let k = (mag ? 11 / (1 + load * 0.008) : 13 / (1 + load * 0.006)) * M.get('grip'); // 重了起停都更拖沓；地滑时更拖
    if (gl) { if (mag) { this._gk = 0; k *= gl.brake ?? 1; } else k = this._gk ||= Math.max(0.35, this.speed / gl.m); } // 松手那一刻多快，就按“正好滑 m 米”去减速
    const ox = this.vx, oz = this.vz;
    this.vx = damp(this.vx, tx, k, dt); this.vz = damp(this.vz, tz, k, dt);
    const R = (this.held?.kind === 'art' ? 0.6 : this.r) - B.slim, v0 = Math.hypot(this.vx, this.vz); if (mag > 0.1) B.charge(this.pos.x + this.vx * dt, this.pos.z + this.vz * dt, this.vx, this.vz, R);
    this.pos.x += this.vx * dt; this.pos.z += this.vz * dt;
    const hit = S.grid.resolve(this.pos, R) > 0; let vn = 0;
    if (hit) {
      const nx = S.grid.nx, nz = S.grid.nz; vn = this.vx * nx + this.vz * nz;
      if (vn < 0) { this.held?.impact?.(S.grid.hitTag, -vn, nx, nz); this.vx -= vn * nx; this.vz -= vn * nz; if (vn < -2.6 && this.held?.kind === 'art' && !canSpill(S.run.place)) S.carry.bump(-vn); }
    }
    B.touch(dt, hit, -vn, v0, mx, mz, mag, sp);
    this.pos.y = 0;
    const kk = 1 - Math.exp(-28 * dt); this.ax += ((this.vx - ox) / dt - this.ax) * kk; this.az += ((this.vz - oz) / dt - this.az) * kk;
    this.speed = Math.hypot(this.vx, this.vz);
    // 朝向
    const y0 = this.yaw;
    if (this.busy?.yaw !== undefined) this.yaw = dampAngle(this.yaw, this.busy.yaw, 16, dt);
    else if (this.charge > 0 && this.aimYaw !== undefined) this.yaw = dampAngle(this.yaw, this.aimYaw, 18, dt);
    else if (mag > 0.05) this.yaw = dampAngle(this.yaw, Math.atan2(mx, mz), this.held?.kind === 'art' ? 8 : 15, dt);
    else if (this.faceYaw !== undefined) this.yaw = dampAngle(this.yaw, this.faceYaw, 10, dt);
    this.turn = damp(this.turn, wrapAngle(this.yaw - y0) / dt, 18, dt);
    this._anim(dt); this._steps(dt);
  }
  _steps(dt) {
    const S = this.S; this.stepT += this.speed * dt; const stride = this.running ? 1.5 : 1.15;
    if (this.stepT > stride) { this.stepT = 0; S.audio.play('step', { vol: this.running ? 0.55 : 0.3, rate: this.running ? 1.1 : 0.95 }); if (this.running) S.puff(this.pos, 1); S.carry.onStep?.(this.running); }
  }
  _anim(dt) {
    const h = this.held, carry = !h ? 'none' : h.pose || POSE[h.kind] || 'two';
    // 伸手或起脚只转模型。移动、投掷和下一次选目标仍用玩家自己的朝向。
    const g = this.actionT > 0 && !this.busy && !this.grab && this.grip, r = this.ch.root.rotation;
    r.y = g ? dampAngle(r.y, Math.atan2(g.x - this.pos.x, g.z - this.pos.z), NOOK_POSE.grip.turn, dt) : this.yaw;
    const X = this.bump.look(dt, carry), lean = clamp((this.ax * Math.sin(this.yaw) + this.az * Math.cos(this.yaw)) * 0.006, -0.16, 0.2);
    this.ch.animate(dt, { face: this.bump.flinch.face || this.busy?.face || this.airPose?.face || h?.face, grabbed: !!this.grab, bump: this.bump, scored: this.bagPop > 0, gaze: g ? Math.sin(Math.atan2(g.x - this.pos.x, g.z - this.pos.z) - r.y) : 0, reachY: g ? g.y : undefined, speed: X.speed ?? this.speed, pose: this.busy?.air ? this.busy.pose : X.pose || h?.posture, rate: X.rate, carry, action: this.actionT > 0 || this.busy ? (this.busy?.action || this.action) : 'none', stun: !!this.grab, scared: this.scared > 0 && !!this.busy, lean }); this.bump.pose(dt); this.bump.flinch.pose();
    const blink = this.inv > 0 && !this.grab && Math.sin(this.S.t * 34) > 0.2; this.ch.root.visible = !this.hidden && !blink;
    this.silMat.visible = !this.grab && !this.airPose && !this.busy?.air; // 被抱住、蜷在锅里时，贴身的东西也算“挡住”，米色人影会盖到前面来
  }

  // ---------- 被抓 ----------
  caught(guard) {
    const S = this.S; if (this.inv > 0 || this.grab || S.phase !== 'play') return false;
    if (S.mods.first('caught', guard)) return false; // 有东西替人挡了一下
    S.run.grabs++; S.cancelBusy(); S.mods.call('grabbed', guard); S.bus.emit('grabbed', guard); S.carry.scatter(guard);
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
      this.grab = null; this.inv = 2; this.freeT = S.t; S.audio.play('breakfree'); S.guards.shove(this.pos, 3.2, 1.6); S.engine.shake(0.35);
      S.floatP(L('挣脱！', 'Broke free!'), 'good', 1.2); S.fx.emit('dust', this.pos, 14, { speed: 4, up: 1.5 }); this.stamina = Math.max(this.stamina, this.st.stamina * 0.7); this.winded = false;
      S.mods.call('freed'); S.bus.emit('freed');
    }
  }
}
