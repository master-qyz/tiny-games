// 就近交互：挑选目标、处理按住/点按、把提示内容交给 HUD
//
// 目标对象字段：x,z,y(气泡高度),r(触发半径),pri(优先级)
//   ready(t) → 0 不可用 | 1 可用 | 2 仅提示(灰)；同时填好 t.verb / t.sub / t.val / t.touch / t.mode
//   t.busy：手里占着别的东西（灰色提示只在停下或按键时出现）
//   near?(px,pz) 自定义距离；auto: 按住动作键走过去即可接上（连扫）
//   down(t) / hold(t,dt,held) / up(t,held)；prog 0..1 显示进度环
import { TRIAL } from '../trial/flag.js';

export class Interact {
  constructor(S) { this.S = S; this.list = []; this.cur = null; this.active = null; this.held = 0; this.got = false; }
  add(t) { t.pri ??= 0; t.r ??= 1.3; t.y ??= 1.8; t.mode ??= 'hold'; this.list.push(t); return t; }
  reset() { if (this.active) { this.active.up?.(this.active, 99); this.active = null; } this.cur = null; }
  dist(t, p) { return t.near ? t.near(p.x, p.z) : Math.hypot(t.x - p.x, t.z - p.z); }
  update(dt) {
    const S = this.S, P = S.player, b = S.input.btn('action');
    if (S.phase !== 'play' || P.grab || P.busy?.lock) { if (this.active && !P.busy?.lock) this.reset(); this.cur = null; return; }
    const p = P.pos, fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
    // 正在按住的目标优先保持
    if (this.active) {
      const a = this.active;
      if (!b.down) { // 松手太早、什么都没拿到：提醒要按住
        const early = a.mode === 'hold' && !this.got && (this.held < 0.3 || a.prog > 0); this.active = null; a.up?.(a, this.held); this.held = 0; if (early) S.hud?.nudgeHold();
      }
      else if (this.dist(a, p) > a.r * 1.3 || a.ready(a) !== 1) { this.active = null; a.up?.(a, 99); }
      else { this.held += dt; this.cur = a; a.hold?.(a, dt, this.held); return; }
    }
    let best = null, bs = 1e9;
    for (const t of this.list) {
      if (t.gone) continue;
      if (!t.near && (Math.abs(t.x - p.x) > t.r || Math.abs(t.z - p.z) > t.r)) continue;
      const d = this.dist(t, p); if (d > t.r) continue;
      const rd = t.ready(t); if (!rd) continue;
      const dx = t.x - p.x, dz = t.z - p.z, l = Math.hypot(dx, dz) || 1;
      const s = d - t.pri * 0.6 - ((dx * fx + dz * fz) / l) * 0.3 * Math.min(1, l) + (rd === 2 ? 2 : 0) - (t === this.cur ? 0.25 : 0);
      if (s < bs) { bs = s; best = t; best.dim = rd === 2; }
    }
    if (TRIAL) best = S.chase.prefer(best);
    this.cur = best;
    if (!best) return;
    if (b.pressed || (b.down && best.auto && !best.dim)) {
      if (best.dim) { if (b.pressed) { S.audio.play('deny'); best.denied?.(best); S.hud?.nudge(); } return; }
      this.active = best; this.held = 0; this.got = false; best.down?.(best); best.hold?.(best, 0, 0);
    }
  }
}
