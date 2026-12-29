// 龙头（大树广场）：顶在头上走，身后拖一条两米长的尾巴。转身一快，尾巴就甩出去：两米内的展柜玻璃全碎，三级响。慢慢转就没事。
// 一群人围上来，原地猛转一圈，全扫倒；一秒以后又能甩。尾巴不和墙碰撞，过门的时候自己跟着弯。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { clamp, damp, wrapAngle } from '../../../core/util.js';
import { relicPartC, PART_AT_C, SHAPE_C, TAIL_LEN } from '../../../art/relicsC.js';
import { Relic } from './base.js';
import { packed } from './pack.js';

const _p = new THREE.Vector3(), _a = new THREE.Vector3(), RAD = Math.PI / 180, TIP = 1.2;
const HIGH = 1.42, OVER = -0.34, ROOT = { y: 0.5, z: -0.62 }, REACH = 0.35; // 顶着时离地多高、往后挪多少（正好罩在头顶上）；尾巴接在龙头后面哪儿；够得着的圈比尾巴再长一点
const LAG = 0.35, WHIP = 0.5, LIFT = [1.55, 1.05, 0.7, 0.45, 0.32, 0.3]; // 看最近几秒里转了多少；甩一下几秒；每节离地多高
const NEVER = new Set(['gone', 'sleep', 'nap', 'enter', 'stun']);

export default class Dragon extends Relic {
  constructor(S) { super(S); this.shape = SHAPE_C.dragon; this.sound = ['rl_rattle', 3.2]; this.turned = 0; this.y0 = 0; this.cd = 0; this.whip = 0; this.dir = 1; this.n = 0; this.glass = 0; this.jawV = 0; this.fresh = true; }
  dress() {
    this.mesh.geometry = relicPartC('dragon', 'body'); const at = PART_AT_C.dragon; for (const k of ['jaw', 'whiskerL', 'whiskerR']) { this[k] = this.part(relicPartC('dragon', k)); this[k].position.set(...at[k]); }
    this.links = Array.from({ length: Math.max(2, Math.round(this.D.tail / TAIL_LEN)) }, () => { const m = this.part(relicPartC('dragon', 'tail')); return { m, x: 0, y: 0.3, z: 0 }; });
  }
  hud() { super.hud(); this.pack = packed(this.S, this.body); }
  worn(on) {
    const S = this.S, h = S.player.held; this.body.rotation.x = 0; this.body.position.set(0, on ? HIGH - this.box.position.y : 0, on ? OVER : 0); this.turned = 0; this.y0 = S.player.yaw; if (!on) return;
    if (h) h.pose = 'stack'; if (!S.state.d.seen['rl.dragon']) this.tipT = TIP;
  }
  tick(dt, held) {
    const S = this.S, P = S.player; if (held && this.tipT > 0 && (this.tipT -= dt) <= 0) { S.state.d.seen['rl.dragon'] = S.run.no || 1; S.floatP(L('猛转身，尾巴扫倒一圈', 'Turn fast to whip its tail'), 'info', 1.3); }
    const was = this.cd; this.cd = Math.max(0, was - dt); if (was > 0 && !this.cd && held) this.chip?.kick('pop'); this.whip = Math.max(0, this.whip - dt); this.chip?.set(!this.moved ? '' : this.cd > 0 ? L('收尾巴', 'Wait') : L('能甩尾', 'Ready'));
    if (held) {
      this.body.position.y = damp(this.body.position.y, HIGH - this.box.position.y + Math.abs(Math.sin(S.t * 7)) * 0.05 * Math.min(1, P.speed / 2), 20, dt); this.body.rotation.x = damp(this.body.rotation.x, Math.min(0.12, P.speed * 0.03), 6, dt);
      const d = wrapAngle(P.yaw - this.y0); this.y0 = P.yaw; this.turned = (this.turned + d) * Math.exp(-dt / LAG); if (!this.calm && !P.busy && this.cd <= 0 && Math.abs(this.turned) > this.D.turn * RAD * LAG) this._whip(Math.sign(this.turned)); // 转得慢，边转边忘，攒不到这么多
    }
    this._jaw(dt, held);
  }
  /** 动起来的那几样放在这儿：上了车顶、开场演出里也要摆好 */
  update(dt) { super.update(dt); if (this.box.visible && this.state !== 'roof') this._tail(dt); }
  /** 甩尾 */
  _whip(dir) {
    const S = this.S, D = this.D, P = S.player.pos, r = D.tail + REACH; this.cd = D.cd; this.whip = WHIP; this.dir = dir; this.turned = 0; this.jawV = 1; let n = 0, glass = 0; const chased = S.alarm; S.audio.play('rl_whip'); S.fx.emit('dust', _p.set(P.x, 0.2, P.z), 10, { speed: 4 });
    for (const g of S.guards.list) {
      if (NEVER.has(g.state) || g.stun > 0 || g.y > 0) continue; const dx = g.x - P.x, dz = g.z - P.z, l = Math.hypot(dx, dz) || 1; if (l > r || !S.grid.los(P.x, P.z, g.x, g.z, 0.02, { h: 1.6 })) continue;
      if (!S.guards.down(g, D.stun, 'tail', (dx / l) * 4.5 + (dz / l) * dir * 4, (dz / l) * 4.5 - (dx / l) * dir * 4, 3.6)) continue; n++; S.fx.emit('star', _p.set(g.x, 1.5, g.z), 10, { speed: 3, up: 3 });
    }
    for (const c of S.level.cases) if (!c.done && Math.hypot(c.x - P.x, c.z - P.z) < r + 0.2 && S.grid.los(P.x, P.z, c.x, c.z, 0.02, { h: 1.6 })) glass += S.crack.smashNear(c.x, c.z, 0.3, { how: 'tail' }) || 0; this.n += n; this.glass += glass;
    if (glass) { this.sayT = 0; this.say(D.sec, L('尾巴扫碎了玻璃！', 'The tail smashed the glass!'), 'glass'); S.engine.shake(0.5); }
    if (n) { S.engine.shake(0.55); S.hitStop(0.09); S.audio.play('rl_roar'); S.floatP(n > 1 ? L(`扫倒 ${n} 个！`, `Swept ${n}!`) : L('神龙摆尾！', 'Tail whip!'), 'gold', 1.6); }
    if (n || glass) S.bus.emit('relic:temper', { id: this.rid, saved: n > 0, chased, n, glass });
  }
  /** 尾巴：一节拖着一节，甩的时候整条伸直抡一圈。位置按世界坐标算，再换回龙头自己的坐标 */
  _tail(dt) {
    const B = this.body, box = this.box, yaw = box.rotation.y, s = Math.sin(yaw), c = Math.cos(yaw), up = this.held, k = this.whip > 0 ? 1 - this.whip / WHIP : 0; box.updateWorldMatrix(true, false); B.updateMatrix(); _a.set(0, ROOT.y, ROOT.z).applyMatrix4(B.matrix); const wx = box.position.x, wy = box.position.y, wz = box.position.z;
    let x = wx + _a.x * c + _a.z * s, y = wy + _a.y, z = wz - _a.x * s + _a.z * c, back = yaw + Math.PI;
    for (let i = 0; i < this.links.length; i++) {
      const q = this.links[i], top = up ? LIFT[i] ?? 0.3 : 0.24; let a = Math.atan2(q.x - x, q.z - z);
      if (this.fresh) a = back + (i + 1) * 0.5; else if (this.whip > 0) a = back - this.dir * (0.4 + k * Math.PI * 1.9 - i * 0.16); // 抡一圈：越往尾巴尖越落在后头
      else { const off = wrapAngle(a - back), most = i ? 0.95 : 1.15; if (Math.abs(off) > most) a = back + Math.sign(off) * most; } // 骨节只能弯这么多，别对折
      const lift = this.whip > 0 ? 0.75 + Math.sin(k * Math.PI) * 0.25 : top + (up ? Math.sin(this.S.t * 5 - i * 0.9) * 0.05 * Math.min(1, this.S.player.speed) : 0), ny = this.fresh ? lift : damp(q.y, lift, 9, dt), st = TAIL_LEN * (i ? 0.85 : 0.5), dy = clamp(ny - y, -st, st), flat = Math.sqrt(TAIL_LEN * TAIL_LEN - dy * dy); q.x = x + Math.sin(a) * flat; q.z = z + Math.cos(a) * flat; q.y = y + dy;
      _p.set((x - wx) * c - (z - wz) * s, y - wy, (x - wx) * s + (z - wz) * c); _a.copy(_p).sub(B.position); if (B.rotation.x) _a.applyAxisAngle(XX, -B.rotation.x); q.m.position.copy(_a); q.m.rotation.set(Math.atan2(q.y - y, flat) - B.rotation.x, wrapAngle(a + Math.PI - yaw), 0, 'YXZ'); q.m.scale.set(1 - i * 0.1, 1 - i * 0.1, 1); x = q.x; y = q.y; z = q.z; back = a; // 头一节别垂得太陡，不然和龙头后面的圆口接不上
    }
    this.fresh = false;
  }
  /** 下巴一张一合，弹簧须一颤一颤 */
  _jaw(dt, held) { const S = this.S, v = held ? Math.min(1, S.player.speed / 3) : 0.12; this.jawV = Math.max(0, this.jawV - dt * 1.6); this.jaw.rotation.x = 0.1 + Math.max(0, Math.sin(S.t * 6)) * 0.16 * v + this.jawV * 0.3; const w = Math.sin(S.t * 17) * 0.22 * v + this.jawV * Math.sin(S.t * 40) * 0.3; this.whiskerL.rotation.set(w, 0, w * 0.7); this.whiskerR.rotation.set(-w, 0, w * 0.7); }
  /** 上了车顶：尾巴顺着车顶往后捋直，搭在车尾 */
  settle() { this.whip = 0; this.jaw.rotation.x = 0.1; this.body.rotation.x = 0; this.links.forEach((q, i) => { q.m.position.set(0, i ? 0.24 : 0.42, ROOT.z - i * TAIL_LEN * 0.96); q.m.rotation.set(i ? 0 : -0.44, 0, 0); q.m.scale.set(1 - i * 0.1, 1 - i * 0.1, 1); }); } // 越往后越细，长短不变：也缩短的话节和节之间会断开十几厘米
  dispose() { this.pack?.dispose(); super.dispose(); }
}
const XX = new THREE.Vector3(1, 0, 0);
