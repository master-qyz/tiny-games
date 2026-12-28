// 老发动机（兔子的车库）：推着走，最重最慢。每走一米二漏一滩油，留二十秒。
// 追兵踩上去准摔；可巡逻的踩到油会顺着油迹找过来，你自己推着别的东西再走这条路也打滑。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { clamp, damp } from '../../../core/util.js';
import { relicPartC, PART_AT_C, SHAPE_C } from '../../../art/relicsC.js';
import { puddlesOf } from '../../puddles.js';
import { Relic } from './base.js';

const _p = new THREE.Vector3(), PI2 = Math.PI * 2, TIP = 1.2, MOST = 32, AGAIN = 3.2; // 推起来几秒以后教那一句；地上最多留几滩；同一个人站起来以后几秒里走稳了
const PIPE = [-0.45, 0.92, -0.1], DRIP = [-0.2, 0.05], PUFF = 0.55; // 排气口；从哪儿往下滴；几秒吐一个烟圈
const DRY = new Set(['gone', 'sleep', 'nap', 'enter', 'stun', 'pin']);

export default class Engine extends Relic {
  constructor(S) { super(S); this.shape = SHAPE_C.engine; this.sound = ['rl_putt', 2.6]; this.run = 0; this.pools = []; this.safe = new WeakMap(); this.nosy = new WeakMap(); this.n = 0; this.w = 2; this.puffT = 0; this.greasy = false; }
  dress() { this.mesh.geometry = relicPartC('engine', 'body'); const m = (this.wheel = this.part(relicPartC('engine', 'flywheel'))); m.position.set(...PART_AT_C.engine.flywheel); this.puddles = puddlesOf(this.S); }
  /** 贴着地的油不进地面倒影：看不出来，白多一次绘制 */
  hud() { super.hud(); this.S.rf?.hide.push(this.puddles.mesh); }
  worn(on) { if (on && !this.S.state.d.seen['rl.engine']) this.tipT = TIP; }
  /** 上了车顶以后地上的油还在 */
  update(dt) { super.update(dt); if (!this.on) return; this.puddles.update(dt); if (this.S.phase === 'play') this._slips(); }
  tick(dt, held, sp) {
    const S = this.S, live = this.moved && !this.calm; if (held && this.tipT > 0 && (this.tipT -= dt) <= 0) { S.state.d.seen['rl.engine'] = S.run.no || 1; S.floatP(L('它漏油，追兵踩了准摔', 'It leaks oil. Chasers slip on it'), 'info', 1.3); }
    this.w = damp(this.w, live ? 7 + sp * 5 : 1.5, 2.5, dt); this.wheel.rotation.x = (this.wheel.rotation.x + this.w * dt) % PI2; this.chip?.set(this.n ? L(`滑倒 ${this.n}`, `Slips ${this.n}`) : '');
    if (!live) return; this.body.position.y = Math.abs(Math.sin(S.t * 26)) * 0.012; S.audio.loop('rl_motor', held ? 0.45 + 0.12 * Math.min(1, sp / 3) : clamp(0.5 - Math.hypot(S.player.pos.x - this.x, S.player.pos.z - this.z) * 0.045, 0, 0.4), { rate: 0.85 + sp * 0.11 });
    if ((this.puffT -= dt) <= 0) { this.puffT = PUFF / (1 + sp * 0.25); S.fx.emit('smoke', this._at(PIPE[0], PIPE[1], PIPE[2]), 1, { speed: 0.12, up: 0.9, size: 0.22, life: 0.8 }); }
    if (held && (this.run += sp * dt) >= this.D.every) { this.run = 0; this._leak(); }
  }
  /** 身上一点在世界里的位置 */
  _at(x, y, z) { const a = this.p ? this.p.yaw : 0, s = Math.sin(a), c = Math.cos(a); return _p.set(this.x + x * c + z * s, y, this.z - x * s + z * c); }
  _leak() {
    const S = this.S, D = this.D, q = this._at(DRIP[0], 0.1, DRIP[1]); if (this.pools.length >= MOST) { const o = this.pools.shift(); o.life = Math.min(o.life, o.t + 1.6); } // 全场的水洼有限，最老的先干
    this.pools.push(this.puddles.add(q.x, q.z, D.pr, 'oil', D.life)); S.audio.play('rl_drip', { vol: 0.5 });
  }
  /** 踩在哪一滩上 */
  _on(x, z) { for (let i = this.pools.length - 1; i >= 0; i--) { const q = this.pools[i]; if (q.t > 0.35 && q.t < q.life - 0.8 && (q.x - x) ** 2 + (q.z - z) ** 2 < (q.r * 0.95) ** 2) return q; } return null; }
  _slips() {
    const S = this.S, D = this.D, P = S.player; for (let i = this.pools.length - 1; i >= 0; i--) if (this.pools[i].t >= this.pools[i].life) this.pools.splice(i, 1);
    const h = P.held, grease = !!h?.p && h.p !== this.p && !!this._on(h.p.x, h.p.z); if (grease !== this.greasy) { this.greasy = grease; if (grease) { S.mult.set('grip', 'oil', D.grip); S.audio.play('rl_drip'); S.floatP(L('油！打滑了', 'Oil! Slippery'), 'bad', 0.95); } else S.mult.clear('grip', 'oil'); } // 推着别的大件走过自己漏的油
    if (!this.pools.length) return;
    for (const g of S.guards.list) {
      if (DRY.has(g.state) || g.kind === 'dog' || g.y > 0 || g.stun > 0 || g.pin > 0 || Math.hypot(g.vx, g.vz) < 0.5) continue; const cop = g.state === 'patrol'; if ((cop ? this.nosy.get(g) || 0 : this.safe.get(g) || 0) > S.t || !this._on(g.x, g.z)) continue;
      if (cop) { // 巡逻的不摔：低头一看，顺着油迹找过来
        this.nosy.set(g, S.t + D.trail + 4); if (g.lure || this.calm) continue; S.guards.lure({ who: this, sec: D.trail, filter: (q) => q === g }); S.audio.play('rl_huh'); S.ui.floatAt(_p.set(g.x, 2.4, g.z), S.camera, L('这油哪来的？', 'Whose oil is this?'), 'bad', 1.3); S.bus.emit('relic:temper', { id: this.rid, trail: true }); continue;
      }
      this.safe.set(g, S.t + D.slip + AGAIN); const l = Math.hypot(g.vx, g.vz) || 1; if (!S.guards.down(g, D.slip, 'slip', (g.vx / l) * 4.6, (g.vz / l) * 4.6, 3.2)) continue; this.n++;
      S.audio.play('rl_slip', { vol: clamp(1.25 - Math.hypot(g.x - P.pos.x, g.z - P.pos.z) / 16, 0.35, 1) }); S.fx.emit('dust', _p.set(g.x, 0.2, g.z), 8, { speed: 2.6 }); S.fx.emit('star', _p.set(g.x, 1.5, g.z), 8, { speed: 2.4, up: 2.6 }); S.engine.shake(0.2);
      S.ui.floatAt(_p.set(g.x, 2.4, g.z), S.camera, this.n > 1 ? L('又滑一个！', 'Another one!') : L('哧溜——', 'Whoops!'), 'good', 1.45); this.chip?.kick('pop'); S.bus.emit('relic:temper', { id: this.rid, saved: S.alarm, slip: this.n });
    }
  }
  _quiet() { this.S.audio.loop('rl_motor', 0); }
  /** 上了车顶：熄火，飞轮停住 */
  settle() { this._quiet(); this.body.position.y = 0; this.wheel.rotation.x = 0; for (const g of this.S.guards.list) if (g.lure?.who === this) g.lure = null; }
  dispose() { this.S.mult.clear('grip', 'oil'); super.dispose(); }
}
