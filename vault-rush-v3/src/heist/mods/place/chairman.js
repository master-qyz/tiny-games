// 董事长：睡着打呼噜，错一次翻个身，错满三次坐起来——“谁？！”——按床头铃、趿上拖鞋追你，隔五秒单脚跳着甩一只拖鞋，两只甩完光脚追得更快。
//   sleep ─roll()─→ 翻身 1.2 秒 ─→ sleep　　sleep ─wake()─→ rise（1.4 秒坐起；天亮那种先伸懒腰 2 秒）─→ shoes（0.8 秒下床找拖鞋）─→ chase（保安那一套：追、扑、扑空）
//   chase ─6 米内、看得见、隔 5 秒─→ fling（单脚跳 0.5 秒，甩出去）─→ chase
// 只认主人不认伙计，不占追兵名额，不守门。这是工具文件，由 mansion.js 登记进保安名单，每帧经 drive 钩子叫过来。
import * as THREE from 'three';
import { SAY } from '../../../data/special.js';
import { DOLL } from '../../../data/tune.js';
import { clamp, dampAngle, smooth } from '../../../core/util.js';
import { SKIN } from '../../../data/tune/skin.js';
import { HIP, makeChairman } from '../../../art/special/mansionFolk.js';
import { lean } from '../../guards.js';
import { say, sound } from './kit.js';

const C = DOLL.boss, SAID = SAY.mansion, PI = Math.PI, H = PI / 2, _a = new THREE.Vector3(), POSE = { action: 'none', lean: 0 };
const { poses: ARMS, bed: BED, hop: HOP } = SKIN.who.chairman;

export class Chairman {
  /** bed { x, z, yaw }：床的位置；他头朝床头（bed.yaw 的 +Z 那头），脚朝套娃柜 */
  constructor(S, bed) {
    this.S = S; this.bed = bed; this.ch = lean(S, () => makeChairman(S.engine.mobile)); this.g = S.guards.spawn('chairman', bed.x, bed.z, { state: 'sleep', ch: this.ch, inCap: false, yaw: bed.yaw }); this.g.speed = C.speed;
    this.asleep = true; this.how = null; this.rollT = 0; this.side = 1; this.left = 2; this.cool = C.throwGap; this.shots = []; this.slowT = 0; this.breath = 0; this._lie(); this.ch.animate(1, { duty: 'sleep' }); // 黑幕里就躺好，别让胳膊从站姿慢慢收回来
  }
  get awake() { return !this.asleep; }
  /** 平躺：身子绕胯放平，头朝床头 */
  _lie() { const c = this.ch; c.rx = H; c.turn = PI; c.at.x = 0; c.at.y = BED.y; c.at.z = BED.z; for (const m of c.slip) m.visible = false; c.pose = ARMS.sleep; c.mask = 1; c.shut = true; }
  /** 哼一声翻个身，还睡着 */
  roll() { if (this.asleep) { this.rollT = C.roll; this.side = -this.side; } }
  /** 醒了。how：slip 错满三次　push 柜子被推走　dawn 天亮　bell 别处响了铃 */
  wake(how) {
    if (!this.asleep) return; const S = this.S, g = this.g; this.asleep = false; this.how = how; this.rollT = 0; g.state = 'rise'; g.t = 0; this.dur = C.wake + (how === 'dawn' ? C.stretch : 0); this.ch.shut = false; this.ch.mask = 0; this.ch.gape = 0;
    sound(S, 'ms_wake', { vol: 1 }); if (how !== 'dawn') this._cry(SAID.who, 1.5);
  }
  _cry(pair, size = 1.2) { const S = this.S, g = this.g; S.ui.floatAt(_a.set(g.x, 2.7, g.z), S.camera, say(pair), 'bad', size); }
  /** 下床站哪边：离你近的那一边，站不下就换另一边 */
  _side() {
    const S = this.S, b = this.bed, s = S.player.pos.x >= b.x ? 1 : -1; for (const k of [s, -s]) { _a.set(b.x + k * 1.78, 0, b.z - 0.5); S.grid.resolve(_a, 0.36, { skip: 'door' }); if (Math.abs(_a.x - b.x) > 1.5 && S.grid.floorAt(_a.x, _a.z) !== ' ') return { x: _a.x, z: _a.z }; } return { x: b.x + s * 1.8, z: b.z - 0.5 };
  }

  // ---------------------------------------------------------------- 保安那套每帧来问一次
  /** 返回姿势 = 这一帧我开；返回 null = 照保安的状态机走（追、扑、收势） */
  drive(g, dt, d) {
    const c = this.ch; POSE.action = 'none'; POSE.lean = 0; this.cool = Math.max(0, this.cool - dt);
    if (g.state === 'sleep') { g.vx = g.vz = 0; this._snore(dt); return POSE; }
    if (g.state === 'rise') return this._rise(g);
    if (g.state === 'shoes') return this._shoes(g);
    if (g.state === 'fling') return this._fling(g, dt);
    this._stand(); if (g.state === 'chase' && this._canFling(g, d)) { g.state = 'fling'; g.t = 0; g.vx = g.vz = 0; this.shot = false; return this._fling(g, dt); } return null;
  }
  _snore(dt) {
    const c = this.ch, b = this.breath; c.breath = b; c.gape = 0.35 + b * 0.75; this.rollT = Math.max(0, this.rollT - dt); const u = 1 - this.rollT / C.roll, k = this.rollT > 0 ? Math.sin(PI * smooth(u)) : 0; c.turn = PI + this.side * k * BED.roll; c.at.y = BED.y + k * BED.rise; c.gape *= 1 - k; c.mask = 1 - k * 0.15;
  }
  _rise(g) {
    const S = this.S, c = this.ch, dawn = this.how === 'dawn', a = smooth(clamp(g.t / 0.45, 0, 1)); c.rx = H * (1 - a); c.at.y = BED.y + a * (0.92 - BED.y); c.at.z = BED.z * (1 - a); c.turn = PI; c.mask = 0; c.pose = dawn && g.t < C.stretch ? ARMS.yawn : ARMS.sit; g.vx = g.vz = 0;
    if (dawn && g.t > C.stretch && !this.saw) { this.saw = true; this._cry(SAID.who, 1.5); }
    if (g.t > this.dur - 0.7 && !this.rang) { this.rang = true; S.fx.emit('spark', _a.set(this.bed.x + 2.4, 1.2, this.bed.z + 0.6), 6, { speed: 2, up: 2 }); S.audio.play('belljing', { vol: 0.8, rate: 1.5 }); } // 按床头铃
    if (g.t >= this.dur) { g.state = 'shoes'; g.t = 0; this.from = { x: g.x, z: g.z }; this.to = this._side(); g.yaw = this.bed.yaw + PI; c.turn = 0; for (const m of c.slip) m.visible = true; c.pose = ARMS.shoes; sound(S, 'ms_slipper', { vol: 0.8 }); } return POSE;
  }
  /** 蹦下床，两脚乱找拖鞋 */
  _shoes(g) {
    const c = this.ch, k = clamp(g.t / 0.45, 0, 1), e = smooth(k), p = this.S.player.pos; g.x = this.from.x + (this.to.x - this.from.x) * e; g.z = this.from.z + (this.to.z - this.from.z) * e; c.at.y = 0.92 + (HIP - 0.92) * e + Math.sin(PI * k) * 0.35; c.rx = 0;
    g.yaw = dampAngle(g.yaw, Math.atan2(p.x - g.x, p.z - g.z), 9, 1 / 60); g.vx = g.vz = 0; if (g.t >= C.slip) { this._stand(); g.state = 'chase'; g.t = 0; g.think = 0; g.left = 1e9; g.cool = 0.5; this.cool = 1.5; } return POSE;
  }
  _stand() { const c = this.ch; if (c.pose === null && !c.hop) return; c.pose = null; c.hop = 0; c.rx = 0; c.turn = 0; c.at.x = c.at.z = 0; c.at.y = HIP; }

  // ---------------------------------------------------------------- 拖鞋
  _canFling(g, d) { const S = this.S, P = S.player.pos; return this.left > 0 && this.cool <= 0 && !g.lure && g.blind <= 0 && S.phase === 'play' && !S.player.grab && d < C.throwR && d > 1.9 && S.grid.los(g.x, g.z, P.x, P.z, 0.15, { h: 1.2 }); }
  _fling(g, dt) {
    const S = this.S, P = S.player, c = this.ch; c.pose = ARMS.fling; c.hop = 1; c.kick = this.shot ? this.left : this.left - 1; c.at.x = c.at.z = 0; c.at.y = HIP; g.vx = g.vz = 0; g.yaw = dampAngle(g.yaw, Math.atan2(P.pos.x - g.x, P.pos.z - g.z), 14, dt);
    if (!this.shot && g.t > 0.3) { this.shot = true; this._toss(g); } if (g.t >= 0.5) { this._stand(); g.state = 'chase'; g.t = 0; g.think = 0; this.cool = C.throwGap; g.cool = Math.max(g.cool, 0.3); } return POSE;
  }
  /** 甩一只：先甩右脚的。朝你要去的地方打一点点提前量，侧一步就躲得开 */
  _toss(g) {
    const S = this.S, P = S.player, i = this.left - 1; this.left = i; this.ch.slip[i].visible = false; if (!i) g.speed = C.speed * C.bare; const dx = P.pos.x + P.vx * 0.12 - g.x, dz = P.pos.z + P.vz * 0.12 - g.z, l = Math.hypot(dx, dz) || 1, m = this.spare[i];
    // 判定照旧从腰高出发。鞋沿用上一帧脚上的位置和朝向，甩出时接上原来的弧线。
    const x = g.x + (dx / l) * 0.4, z = g.z + (dz / l) * 0.4, y = 1.25, shoe = this.ch.slip[i];
    shoe.getWorldPosition(m.position); shoe.getWorldQuaternion(m.quaternion); const offset = m.position.clone().sub(_a.set(x, y, z)), turn = m.quaternion.clone();
    m.visible = true; this.shots.push({ m, x, z, y, offset, turn, age: 0, vx: (dx / l) * C.fly, vz: (dz / l) * C.fly, vy: 2.1, far: 0, spin: 0, hit: false }); sound(S, 'ms_slipper', {}); S.audio.play('whoosh', { vol: 0.6, rate: 1.2 });
  }
  /** 备着飞的两只（场景合批之前就得在场上） */
  stock(meshes) { this.spare = meshes; for (const m of meshes) m.visible = false; }
  update(dt) {
    const S = this.S, P = S.player; if (this.slowT > 0 && (this.slowT -= dt) <= 0) S.mult.clear('move', 'slipper');
    for (const q of this.shots) {
      if (q.rest) continue; q.vy -= 7.5 * dt; q.y += q.vy * dt; const nx = q.x + q.vx * dt, nz = q.z + q.vz * dt; q.far += Math.hypot(q.vx, q.vz) * dt; q.spin += dt * 13;
      if (!q.hit && S.grid.los(q.x, q.z, nx, nz, 0.05, { h: Math.max(0.3, q.y) })) { q.x = nx; q.z = nz; } else { q.vx *= -0.2; q.vz *= -0.2; }
      if (!q.hit && q.y < 1.7 && Math.hypot(P.pos.x - q.x, P.pos.z - q.z) < 0.55 && P.inv <= 0 && !P.hidden && S.phase === 'play') this._smack(q);
      if (q.y <= 0) { q.y = 0; q.rest = true; S.audio.play('land', { vol: 0.35, rate: 1.3 }); S.puff({ x: q.x, z: q.z }, 2); }
      q.m.position.set(q.x, q.y, q.z); q.m.rotation.set(q.rest ? 0 : q.spin, q.spin * 0.6, q.rest ? 0 : q.spin * 0.3);
      if ((q.age += dt) < HOP.release && !q.rest) { const k = 1 - smooth(q.age / HOP.release); q.m.position.addScaledVector(q.offset, k); q.m.quaternion.slerp(q.turn, k); }
    }
  }
  /** 拍在脸上：慢四成一秒。不掉货，不算被抓 */
  _smack(q) {
    const S = this.S, P = S.player; q.hit = true; q.vx *= -0.25; q.vz *= -0.25; q.vy = 2.4; this.slowT = C.slowT; S.mult.set('move', 'slipper', C.slow); this.hits = (this.hits || 0) + 1; S.audio.play('kick', { vol: 0.8, rate: 1.2 }); S.engine.shake(0.25); S.hitStop(0.05); S.fx.emit('star', _a.set(P.pos.x, 1.6, P.pos.z), 8, { speed: 2.5, up: 2.5 });
  }
  /** 离床 r 米内 */
  near(x, z, r) { return Math.hypot(x - this.bed.x, z - this.bed.z) < r; }
  dispose() { this.S.mult?.clear('move', 'slipper'); }
}
