// 滑轮鞋：走和跑都快三成半，松手滑六米，转弯肉一点、金塔更晃；反着推摇杆停得快一倍。撞墙太猛是一声小响。
// 镇店货在身上（手里、捆在塔顶、搁推车上）时轮子锁死：不加速也不滑。
import { L } from '../../../i18n.js';
import { KIT } from '../../../data/tune.js';
import { skate, wear } from '../../../art/kitHero.js';

const K = KIT.skates;

export default class Skates {
  static order = 430;
  constructor(S) { this.S = S; this.on = false; this.v = 0; this.cd = 0; this.slid = 0; this.last = 0; this.n = { bumps: 0 }; this.gl = { m: K.glide, brake: K.brake }; }
  build() {
    const S = this.S, ch = S.player.ch, me = this; wear(ch, 'footL', skate(1)); wear(ch, 'footR', skate(-1)); this._set(true);
    const base = ch.animate; ch.animate = function (dt, o) { return base.call(this, dt, me.slide && o ? { ...o, speed: Math.min(o.speed ?? 0, 0.25), lean: 0.2 } : o); }; // 滑着的时候脚不迈步，身子往前倾
  }
  _set(on) { const S = this.S; if (on === this.on) return; this.on = on; if (on) { S.mult.set('move', 'skates', K.speed); S.mult.set('sway', 'skates', K.sway); S.player.glide = this.gl; } else { S.mult.clear('move', 'skates'); S.mult.clear('sway', 'skates'); if (S.player.glide === this.gl) S.player.glide = null; } }
  /** 正松着手滑 */
  get slide() { return this.on && this.last > 0.6 && !this.push && !this.S.player.held?.drive && !this.S.player.grab; }
  update(dt) {
    const S = this.S, P = S.player; this._set(!S.api.chase?.carrying); this.cd -= dt; const m = S.input.move, mag = Math.hypot(m.x, m.y), v = Math.hypot(P.vx, P.vz), drive = !!P.held?.drive; this.push = mag > 0.05 && S.phase === 'play';
    this.gl.brake = mag > 0.3 && v > 1 && (P.vx * m.x - P.vz * m.y) / (v * mag) < -0.3 ? K.brake * 2 : K.brake; // 反方向推 = 刹车
    if (!drive && this.v - v > 2.4 && this.v > K.bump && this.cd <= 0) { this.cd = 0.6; this.n.bumps++; S.noise(1, L('撞墙', 'Bonk'), P.pos, 'slip'); S.audio.play('bump', { vol: 0.8 }); S.engine.shake(0.16); const h = P.held; if (h?.kind === 'stack') { const k = 1.1 / Math.max(1, this.v); h.vx += this.vx * k; h.vz += this.vz * k; } }
    const roll = this.on && !drive && v > 0.6 && S.phase === 'play'; S.audio.loop('skate', roll ? Math.min(1, v / 7) * (this.push ? 0.7 : 1) : 0, { rate: 0.6 + v * 0.1 });
    if (this.slide && v > 1.2) { this.slid += v * dt; if (Math.floor(this.slid / 0.7) !== Math.floor((this.slid - v * dt) / 0.7)) S.puff(P.pos, 1); } else { if (this.slid > 2 && !this.push) S.audio.play('scrape', { vol: 0.4, rate: 1.4 }); this.slid = 0; }
    this.v = v; this.vx = P.vx; this.vz = P.vz; this.last = v;
  }
  leave() { this.S.audio.loop('skate', 0); }
  dispose() { this.S.audio.loop('skate', 0); }
}
