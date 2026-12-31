// 大活一 · 开市金币（信用社）：直径一米，立着。门一开它自己滚走了，这会儿还没人知道。推到车尾跟前感应器才响，保安这时候才往里冲。教：追着东西跑
// 贴着它推：摇杆朝哪它慢慢往哪拐，越快越难拐；慢下来会晃两圈躺平，撞墙太狠也躺平，按住扶起来。朝着保安滚 = 把他压成一张纸；从背后被扑 = 它替你挡第一下。数在 tune/story.js 的 BIG.coin
import * as THREE from 'three';
import { L } from '../../i18n.js';
import { clamp, damp, dampAngle, wrapAngle, easeOutBack } from '../../core/util.js';
import { catPart, PART_FORM } from '../../art/goldcat.js';
import { BigJob } from './base.js';

const PI = Math.PI, RAD = PI / 180, BACK = 0.94, FALL = 0.95, SELF = 3.2, DOCK = 2, GO = 1.2, LIE = 0.09, _v = new THREE.Vector3(), _p = { x: 0, y: 0, z: 0 }; // 人在它身后几米、躺平要几秒、自己滚出去多快、离车尾几米能上车、多快才滚得上去、躺着时圆心多高

export default class BigCoin extends BigJob {
  static part = 'coin'; static icon = 'gold';
  make() {
    this.coin = catPart('coin'); this.box.add(this.coin.root); this.coin.root.position.y = this.T.r; this.coin.root.rotation.order = 'YXZ'; this.coin.light('gold', 1.4);
    /** v 多快、yaw 往哪滚、roll 转了多少、lean 歪多少、st：tongue 舌头上 | roll 立着 | fall 正在倒 | flat 躺平 | up 正在扶 */
    this.v = 0; this.yaw = this.spot.yaw; this.roll = 0; this.lean = 0; this.st = 'tongue'; this.tipT = 0; this.fT = 0; this.spin = 0; this.side = 1; this.way = null; this.to = null; this.wait = false; this.gT = 0; this.bT = 0; this.slip = 0; this.paper = []; this.hum = 0;
    this.c = { x: 0, z: 0, r: this.T.r, h: 1, on: false, tag: 'heavy' }; this.S.grid.circles.push(this.c); const S = this.S, C = this;
    this.grip = S.interact.add({ x: 0, z: 0, y: 1.7, r: 1.45, pri: 0.5, kind: 'big', ic: 'gold', mode: 'tap', auto: true,
      ready: (t) => { if ((C.phase !== 'out' && C.phase !== 'rest') || C.st !== 'roll' || C.slip > 0) return 0; t.verb = L('扶住金币', 'Grab the coin'); t.touch = L('扶住', 'Grab'); t.sub = ''; t.val = 0; t.busy = !!S.player.held; if (t.busy) { t.sub = L('先把手空出来', 'Empty your hands first'); return 2; } return 1; }, down: () => this._grab() });
    this.raise = S.interact.add({ x: 0, z: 0, y: 1.1, r: 1.5, pri: 0.4, kind: 'big', ic: 'up', mode: 'hold', auto: true,
      ready: (t) => { if ((C.phase !== 'out' && C.phase !== 'rest') || C.st !== 'flat') return 0; t.verb = L('扶起来', 'Stand it up'); t.touch = L('扶起', 'Lift'); t.sub = ''; t.val = 0; t.busy = !!S.player.held; return t.busy ? 2 : 1; },
      down: (t) => { t.prog = 0; }, up: (t) => { t.prog = 0; }, hold: (t, dt) => { t.prog = (t.prog || 0) + (dt * S.mult.get('act')) / this.T.up; S.player.act('grab', 0.1); if (t.prog >= 1) { this.st = 'roll'; this.v = 0; this.tipT = 0; this.lean = 0; S.audio.play('coinup'); this._solid(false); this._grab(); } } });
  }
  /** 送到面前：顺着舌头滚下来，再沿着去车那边的路自己滚几米。不响铃：第一次推的人得先学会怎么拐 */
  out() { this.st = 'tongue'; this.sT = 0; this.S.audio.play('coinup'); }
  _tongue(dt) {
    const S = this.S, T = this.T, q = this.spot, u = Math.min(1, (this.sT += dt / 0.55)); this.door.along(0.2 + 0.8 * u * u, _v); this.pos.set(q.x + q.dx * _v.z, _v.y - 0.02, q.z + q.dz * _v.z); this.roll += dt * 5; if (u < 1) return;
    this.pos.y = 0; this.st = 'roll'; this.v = SELF; this.wait = true; this.slip = T.slip; const V = S.van.at; this.to = { x: V.x, z: V.rear + 1.4 }; this.way = S.grid.distField(this.to.x, this.to.z, this.T.r + 0.05); S.audio.play('coinbump'); S.engine.shake(0.2); S.hud.radio(L('快追！', 'After it!'), 2.4);
  }
  /** 自己滚的那一段：顺着去车尾的路拐 */
  _self(dt) {
    const W = this.way, T = this.T; this.slip -= dt; this.v = Math.max(0, this.v - (SELF * SELF) / (2 * T.roll) * dt); if (W && this.S.grid.steer(W, this.pos.x, this.pos.z, T.r, _p, this.to)) this.yaw = dampAngle(this.yaw, Math.atan2(_p.x - this.pos.x, _p.z - this.pos.z), 7, dt);
    if (this.v <= 0.02) { this.v = this.slip = 0; this.way = null; } // 停下来斜靠着，等人来
  }

  // ---------------------------------------------------------------- 扶住、推、松手、猛推
  _grab() {
    const S = this.S, P = S.player; if (this.st !== 'roll') return; if (this.v < 0.6) this.yaw = Math.atan2(this.pos.x - P.pos.x, this.pos.z - P.pos.z); this.way = null; this.wait = false; this.tipT = 0; this.gT = 1; this.gx = P.pos.x; this.gz = P.pos.z; this._solid(false); S.cancelBusy(); if (!this.told) { this.told = true; S.hud.radio(L('往车尾推，别停！停久了它会倒', 'Push it to the van. Keep it rolling or it tips!'), 3.6); } this.hands({ pose: 'push', heft: Math.max(12, (P.st.moveSpeed / (this.T.top * 0.88) - 1) / 0.0105) }); /* 重量按推着走的真实速度折算：追逐那边掐保安进门的时间，看的就是它 */ S.audio.play('pickup');
  }
  move(dt, mx, mz) {
    const S = this.S, P = S.player, T = this.T, m = Math.min(1, Math.hypot(mx, mz)), k = S.mult.get('move'), top = T.top * k;
    if (m > 0.15) {
      const to = Math.atan2(mx, mz), d = wrapAngle(to - this.yaw), max = ((T.turn * RAD) / (1 + this.v)) * dt, dot = Math.cos(d) * m; this.yaw += clamp(d, -max, max); const rub = this.v > 1.2 ? T.skid * Math.abs(Math.sin(d)) : 0; this.v = clamp(this.v + (T.acc * dot - rub) * dt, 0, Math.max(top, this.v)); /* 拐得急自己就慢下来，慢了才拐得动 */ if (this.v > top) this.v = Math.max(top, this.v - T.drag * dt); this.lean = damp(this.lean, clamp(d, -0.6, 0.6) * Math.min(1, this.v / 2) * 0.5, 6, dt); this.tipT = 0;
    } else { this.v = Math.max(0, this.v - T.drag * dt); this.lean = damp(this.lean, 0, 5, dt); this._totter(dt); if (!this.held) return 0; }
    if (!this._go(dt)) return 0; // 撞翻了：手上已经没有它
    let b = BACK; const sx = Math.sin(this.yaw), sz = Math.cos(this.yaw); while (b > 0.2 && !S.grid.los(this.pos.x, this.pos.z, this.pos.x - sx * b, this.pos.z - sz * b, 0.3)) b -= 0.18; // 背后是墙：贴紧一点，别被推到墙那头去
    _p.x = this.pos.x - sx * b; _p.z = this.pos.z - sz * b; this.gT = Math.max(0, this.gT - dt / 0.16); const g = this.gT * this.gT; P.vx = sx * this.v; P.vz = sz * this.v; P.pos.set(_p.x + (this.gx - _p.x) * g, 0, _p.z + (this.gz - _p.z) * g); P.yaw = dampAngle(P.yaw, this.yaw, 18, dt); P.stamina = Math.min(P.st.stamina, P.stamina + P.st.regen * dt * 0.6);
    return this.v;
  }
  act() {
    const S = this.S, P = S.player; if (this.tail() < DOCK + 0.4) { this.home(); return; }
    if (this.v > 0.5) { this.v += this.T.shove; P.act('throw', 0.25); S.audio.play('coinpush'); S.puff(P.pos, 3); } else S.audio.play('coinup', { vol: 0.5 }); this.drop('go');
  }
  hint() { return L('{action} 推一把 · {throw} 放倒', '{action} Shove · {throw} Lay flat'); }
  keys() { return { action: this.tail() < DOCK + 0.4 ? [L('推上车', 'Load It'), 'tab_van'] : this.v > 0.5 ? [L('猛推', 'Shove'), 'push'] : [L('松手', 'Let go'), 'gloves'], throw: [L('放倒', 'Lay Flat'), 'toss'] }; }
  lay(how) { if (how === 'go') return; this._topple(how === 'put' ? 0.45 : FALL); }

  // ---------------------------------------------------------------- 滚、晃、倒
  /** 往前滚一步。返回假 = 撞翻了 */
  _go(dt) {
    const S = this.S, T = this.T; let sx = Math.sin(this.yaw), sz = Math.cos(this.yaw); this.pos.x += sx * this.v * dt; this.pos.z += sz * this.v * dt; this.roll += (this.v * dt) / T.r; this.bT -= dt;
    if (S.grid.resolve(this.pos, T.r + 0.02, { self: this.c })) {
      const nx = S.grid.nx, nz = S.grid.nz, vn = this.v * (sx * nx + sz * nz); this.pos.y = 0;
      if (vn < 0) {
        const hard = -vn; if (hard > 0.8 && this.bT <= 0) { this.bT = 0.35; S.audio.play('coinbump', { vol: clamp(hard / 3, 0.3, 1) }); S.engine.shake(0.06 * hard); S.puff(this.pos, 3); } if (hard > T.tip.wall) { this.v *= 0.25; if (this.held) { S.hud.flash(); this.drop('bump'); } else this._topple(FALL); return false; }
        sx = sx * this.v - vn * nx; sz = sz * this.v - vn * nz; const v = Math.hypot(sx, sz); if (v > 0.05) this.yaw = Math.atan2(sx, sz); this.v = v * 0.97; // 顺着墙滑
      }
    }
    if (this.v > 1) for (const g of S.guards.list) if (g.stun <= 0 && g.y <= 0 && g.state !== 'gone') { const dx = g.x - this.pos.x, dz = g.z - this.pos.z, d = Math.hypot(dx, dz); if (d < T.r + 0.55 && dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw) > 0.25 * d) this._press(g); }
    if (this.tail() < DOCK && this.v > GO && Math.cos(this.yaw) < 0.3) { this.home(); return false; } // 车尾朝屏幕下面，往上滚的才上得去
    return true;
  }
  /** 慢得站不住了：晃，晃久了躺平 */
  _totter(dt) { const T = this.T.tip; if (this.wait || this.v >= T.v) { this.tipT = 0; return; } this.tipT += dt; const u = this.tipT / T.t; this.lean = Math.sin(this.S.t * 9) * 0.22 * u; if (u >= 1) { if (this.held) this.drop('tip'); else this._topple(FALL); } }
  _topple(sec) { if (this.st !== 'roll') return; this.st = 'fall'; this.fT = 0; this.fD = sec; this.v = 0; this.way = null; this.wait = false; this.side = this.lean < 0 ? -1 : 1; this.fl = this.lean; this.S.audio.play('coindrop'); }
  _solid(on) { if (this.c.on === on) return; this.c.x = this.pos.x; this.c.z = this.pos.z; this.c.on = on; this.S.refreshPaths(); }
  /** 压成一张纸：趴几秒，自己弹起来抖一抖 */
  _press(g) { const S = this.S; S.guards.down(g, this.T.flat, 'ram'); this.paper.push({ g, t: 0 }); S.audio.play('coinflat'); S.engine.shake(0.25); S.hitStop(0.05); S.ui.floatAt(_v.set(g.x, 1.8, g.z), S.camera, L('压扁了！', 'Flattened!'), 'good', 1.2); }
  _papers(dt) {
    for (let i = this.paper.length - 1; i >= 0; i--) {
      const q = this.paper[i], r = q.g.ch.root.scale; q.t += dt; if (q.g.stun > 0) { const u = Math.min(1, q.t / 0.09); r.set(1 + 0.35 * u, 1 - 0.93 * u, 1 + 0.35 * u); continue; }
      if (!q.up) { q.up = q.t; this.S.audio.play('coinpop'); } const u = Math.min(1, (q.t - q.up) / 0.35), k = easeOutBack(u); r.set(1.35 - 0.35 * k, 0.07 + 0.93 * k, 1.35 - 0.35 * k); if (u >= 1) { r.set(1, 1, 1); this.paper.splice(i, 1); }
    }
  }
  /** 扑中了人：正滚着、人又在它前面 → 压扁；从背后来的，它替人挡第一下，自己倒下 */
  hit(g) {
    const S = this.S, P = S.player, dx = g.x - this.pos.x, dz = g.z - this.pos.z; if (this.v > 1 && dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw) > 0) { this._press(g); return true; }
    if (!this.shield) return false; this.shield = 0; const J = this.T.jolt, l = Math.hypot(g.x - P.pos.x, g.z - P.pos.z) || 1; S.guards.down(g, J.sec + 0.8, 'free', ((g.x - P.pos.x) / l) * 5, ((g.z - P.pos.z) / l) * 5, 2.4); P.inv = Math.max(P.inv, 1.4);
    for (const o of S.guards.list) if (o !== g && !(o.stun > 0) && o.state !== 'gone' && Math.hypot(o.x - this.pos.x, o.z - this.pos.z) < J.r) S.guards.down(o, J.sec, 'free', 0, 0, 2); // 哐当一声，旁边的也震得坐下，留出扶起来的工夫
    S.hitStop(0.1); S.hud.flash(); this.drop('hit'); S.floatP(L('金币替你挡了一下', 'The coin took that one'), 'gold', 1.15); return true;
  }

  // ---------------------------------------------------------------- 每帧
  tick(dt) {
    const S = this.S; if (this.st === 'tongue') this._tongue(dt);
    else if (this.st === 'roll' && !this.held) { if (this.way) this._self(dt); else if (this.v > 0) this.v = Math.max(0, this.v - this.T.drag * dt); if (this.v > 0) this._go(dt); if (this.phase === 'home') return; if (this.st === 'roll') { this._totter(dt); if (this.wait && !this.v) this.lean = damp(this.lean, 0.26, 4, dt); this._solid(!this.v); } }
    else if (this.st === 'fall') { this.fT += dt; const u = Math.min(1, this.fT / this.fD); this.spin += dt * (this.fD > 0.6 ? (4 * PI) / this.fD : 0) * 0.5; this.lean = this.fl + (this.side * (PI / 2) - this.fl) * u * u; if (u >= 1) { this.st = 'flat'; this.yaw += this.spin; this.spin = 0; S.audio.play('land', { vol: 0.5 }); S.puff(this.pos, 5); this._solid(true); } }
    this._papers(dt); this.pose(); this._hum();
  }
  pose() {
    const r = this.T.r, c = this.coin.root, a = Math.abs(Math.sin(this.lean)); this.box.position.set(this.pos.x, this.pos.y, this.pos.z); this.box.rotation.set(0, 0, 0);
    c.position.y = r * Math.abs(Math.cos(this.lean)) + LIE * a; c.rotation.set(0, this.yaw + this.spin + PI / 2, 0); c.children[0].rotation.set(this.lean, 0, this.roll, 'XYZ'); // 正面朝侧边，绕自己的轴转
    this.grip.x = this.raise.x = this.pos.x; this.grip.z = this.raise.z = this.pos.z;
  }
  /** 滚动声：越快越响、越尖 */
  _hum() { const on = this.st === 'roll' && this.phase !== 'home' ? clamp(this.v / 3.6, 0, 1.2) : 0; if (Math.abs(on - this.hum) > 0.04 || (!on && this.hum)) { this.hum = on; this.S.audio.loop('coinroll', on * 0.9, { rate: 0.7 + on * 0.55 }); } }
  roof() { const R = PART_FORM.coin.roof, c = this.coin.root; this.S.audio.loop('coinroll', 0); this.hum = 0; for (const q of this.paper) q.g.ch.root.scale.set(1, 1, 1); this.paper.length = 0; this._solid(false); c.position.set(0, R.y, 0); c.rotation.set(0, R.ry, 0); c.children[0].rotation.set(0, 0, 0); this.box.rotation.set(0, 0, 0); }
  dispose() { super.dispose(); this.S.audio.loop('coinroll', 0); this.coin?.dispose(); }
}
