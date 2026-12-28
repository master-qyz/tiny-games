// 金鱼缸（自助洗衣店）：抱着走。走几步就晃出一滩水，跑起来洒得更勤。你踩上去滑一小段，保安踩上去准摔。
// 水不算响声。水位往下掉，三条胖金鱼轮流蹦出来看看怎么回事；怎么洒都不会干。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { damp, clamp } from '../../../core/util.js';
import { relicPart, PART_AT, SHAPE_B } from '../../../art/relicsB.js';
import { puddlesOf } from '../../puddles.js';
import { Relic } from './base.js';
import { packed } from './pack.js';

const _p = new THREE.Vector3(), PI2 = Math.PI * 2, LOW = -0.13, WET = 0.08, HOP = 0.62, HOLD_Y = -0.2; // 水位最多掉多少；脚底湿的时候抓地力剩几成；鱼蹦一下几秒；抱着时往下挪多少，别挡住脸
const DRY = new Set(['gone', 'sleep', 'nap', 'enter', 'stun', 'pin']); // 这几种不会滑

export default class Fish extends Relic {
  constructor(S) { super(S); this.shape = SHAPE_B.fish; this.sound = ['rl_bubble', 2.4]; this.run = 0; this.level = 1; this.spilt = 0; this.pools = []; this.safe = new WeakMap(); this.n = 0; this.loose = 0; this.wet = null; this.tx = this.tz = 0; }
  dress() {
    this.mesh.geometry = relicPart('fish', 'body'); const at = PART_AT.fish; this.water = this.part(relicPart('fish', 'water')); this.water.position.set(...at.water); this.water.castShadow = false; this.puddles = puddlesOf(this.S);
    this.fish = ['fish1', 'fish2', 'fish3'].map((k, i) => { const m = this.part(relicPart('fish', k)); m.position.set(...at[k]); m.castShadow = false; return { m, y: at[k][1], a: i * 2, v: [0.8, -0.55, 1.1][i] * (i === 1 ? -1 : 1), hop: 0 }; }); this.next = 0;
  }
  /** 贴着地的水和抱在怀里的缸都不进地面倒影：倒影里看不出来，白多两次绘制 */
  hud() { super.hud(); this.pack = packed(this.S, this.body); this.S.rf?.hide.push(this.puddles.mesh, ...(this.pack?.mesh ? [this.pack.mesh] : [])); }
  worn(on) { this.body.position.y = on ? HOLD_Y : 0; }
  /** 上了车顶以后地上的水还在，保安照样会踩 */
  update(dt) { super.update(dt); if (!this.on) return; this.puddles.update(dt); this._swim(dt); if (this.S.phase === 'play') this._slips(dt); }
  tick(dt, held, sp) {
    const S = this.S, P = S.player; this.chip?.set(this.n ? L(`滑倒 ${this.n}`, `Slips ${this.n}`) : ''); this.level = Math.min(1, this.level + dt * 0.02); if (!held || this.calm || sp < 0.6) return;
    this.run += (sp * dt) / (P.running ? this.D.run : this.D.walk); if (this.run >= 1) { this.run = 0; this._spill1(); }
  }
  /** 晃出来一瓢，落在身后 */
  _spill1() {
    const S = this.S, P = S.player, D = this.D, p = P.pos, b = 0.6; let x = p.x - Math.sin(P.yaw) * b, z = p.z - Math.cos(P.yaw) * b; if (!S.grid.los(p.x, p.z, x, z, 0.1)) { x = p.x; z = p.z; }
    this.pools.push(this.puddles.add(x, z, D.pr, 'water', D.life)); this.wet = this.pools[this.pools.length - 1]; /* 刚洒的这滩在自己脚边，不算踩 */ this.level = Math.max(0, this.level - 0.12); this.squash = Math.max(this.squash, 0.6);
    const f = this.fish[this.next++ % 3]; f.hop = HOP; S.audio.play('rl_splash', { vol: P.running ? 0.9 : 0.6 }); S.fx.emit('water', _p.set(x, 1, z), 9, { speed: 1.3, up: 2 });
    if (++this.spilt === 2 && !S.state.d.seen['rl.fish']) { S.state.d.seen['rl.fish'] = S.run.no || 1; S.ui.floatAt(_p.set(x, 0.6, z), S.camera, L('引保安来踩！', 'Make the guards slip!'), 'gold', 1.35); } // 头一回：洒到第二滩，字就冒在那滩水上
  }
  /** 踩在哪一滩上 */
  _on(x, z) { for (let i = this.pools.length - 1; i >= 0; i--) { const q = this.pools[i]; if (q.t > 0.25 && q.t < q.life - 0.8 && (q.x - x) ** 2 + (q.z - z) ** 2 < (q.r * 0.9) ** 2) return q; } return null; }
  _slips(dt) {
    const S = this.S, D = this.D, P = S.player; for (let i = this.pools.length - 1; i >= 0; i--) if (this.pools[i].t >= this.pools[i].life) this.pools.splice(i, 1); this._slide(dt); if (!this.pools.length) return;
    for (const g of S.guards.list) {
      if (DRY.has(g.state) || g.kind === 'dog' || g.y > 0 || g.stun > 0 || g.pin > 0 || Math.hypot(g.vx, g.vz) < 0.5 || (this.safe.get(g) || 0) > S.t) continue; const q = this._on(g.x, g.z); if (!q) continue; this.safe.set(g, S.t + D.slip + D.again); // 站起来以后六秒里走稳了
      const calm = !S.alarm && !!g.way && g.state === 'patrol', l = Math.hypot(g.vx, g.vz) || 1; if (!S.guards.down(g, D.slip, 'slip', (g.vx / l) * 4.2, (g.vz / l) * 4.2, 3.2)) continue; g.calm = calm; this.n++; // 巡逻的摔一跤，爬起来接着巡，不赖你
      S.audio.play('rl_slip', { vol: clamp(1.25 - Math.hypot(g.x - P.pos.x, g.z - P.pos.z) / 16, 0.35, 1) }); S.fx.emit('water', _p.set(g.x, 0.2, g.z), 22, { speed: 2.6, up: 3.4 }); S.fx.emit('star', _p.set(g.x, 1.5, g.z), 8, { speed: 2.4, up: 2.6 }); S.engine.shake(0.2);
      S.ui.floatAt(_p.set(g.x, 2.4, g.z), S.camera, this.n > 1 ? L(`又滑一个！`, 'Another one!') : L('哧溜——', 'Whoops!'), 'good', 1.45); this.chip?.kick('pop'); S.bus.emit('relic:temper', { id: this.rid, saved: S.alarm, slip: this.n });
    }
  }
  /** 你自己踩上：往前出溜一截，半秒不太听使唤，不摔。只动抓地力，不跟溜冰鞋抢。先给一把速度，让它慢下来时正好滑够 glide 米（11 是 player.js 里平地起步的跟手快慢） */
  _slide(dt) {
    const S = this.S, P = S.player, D = this.D; if (this.loose > 0 && ((this.loose -= dt) <= 0 || P.grab)) { this.loose = 0; S.mult.clear('grip', 'fish'); }
    const q = P.held?.drive || P.grab || P.hidden ? null : this._on(P.pos.x, P.pos.z), fresh = q && q !== this.wet; this.wet = q || (this.wet && this.wet.t < 0.6 ? this.wet : null); if (!fresh || this.loose > 0 || P.speed < 1.2) return;
    const k = 11 * WET, v = Math.max(P.speed, (D.glide * k) / (1 - Math.exp(-k * D.loose))), l = Math.hypot(P.vx, P.vz) || 1; P.vx = (P.vx / l) * v; P.vz = (P.vz / l) * v; this.loose = D.loose; S.mult.set('grip', 'fish', WET); S.audio.play('rl_splash', { rate: 1.25, vol: 0.7 }); S.fx.emit('water', _p.set(P.pos.x, 0.15, P.pos.z), 8, { speed: 1.6, up: 1.8 }); S.floatP(L('哎哟喂', 'Whoa!'), 'info', 0.95);
  }
  /** 水面随着走路歪来歪去，鱼绕着缸游，洒一次蹦一条 */
  _swim(dt) {
    if (!this.box.visible) return; const S = this.S, P = S.player, on = this.held, t = S.t; this.tx = damp(this.tx, on ? clamp(P.speed * 0.045, 0, 0.26) : 0, 5, dt); this.tz = damp(this.tz, on ? clamp(P.turn * 0.03, -0.2, 0.2) : 0, 5, dt);
    this.water.rotation.set(-this.tx * 0.5 + Math.sin(t * 7) * this.tx * 0.6, 0, this.tz + Math.sin(t * 5.3) * this.tx * 0.4); this.water.position.y = PART_AT.fish.water[1] + LOW * (1 - this.level);
    for (const f of this.fish) { f.a = (f.a + f.v * dt * (f.hop > 0 ? 2.4 : 1 + this.tx * 4)) % PI2; if (f.hop > 0) f.hop -= dt; const u = clamp(1 - f.hop / HOP, 0, 1), up = f.hop > 0 ? Math.sin(u * Math.PI) : 0; f.m.position.y = f.y + up * 0.62 + Math.sin(t * 1.7 + f.a) * 0.02; f.m.rotation.set(0, f.a, 0); f.m.scale.setScalar(1 + up * 0.25); }
  }
  settle() { this.level = Math.max(this.level, 0.6); }
  dispose() { this.S.mult.clear('grip', 'fish'); this.pack?.dispose(); super.dispose(); }
}
