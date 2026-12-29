// 第六关 配重：两吨的铁块，沿着地上两条轨道推到红踏板上，往北那道闸门才升。
//   带地牛：叉起来推，五秒。
//   棕熊：吃完最后一口面，走过来一头顶过去。
//   笨办法：空手一寸寸顶。按住动作一直推；松手它停在原地，不会退。
// 铁块只在轨道上走，推不偏、推不进死角；猫的板车挡在轨道上，会被它拱到一边。
import * as THREE from 'three';
import { FINALE } from '../../data/tune/story.js';
import { L } from '../../i18n.js';
import { clamp, damp, dampAngle, smooth } from '../../core/util.js';
import { box, cachedMesh } from '../../art/kit.js';
import { powerJack } from '../../art/kitWorld.js';
import { counterweight, weighPlate, ZERO } from '../../art/zeroSet.js';
import { Gate, gate } from './base.js';
import { hands, haulOf } from './friends.js';

const R = ZERO.block, SLOW = FINALE.slow.block, FAST = 1.84, HEAVE = 1.5, _v = new THREE.Vector3(), HO = [L('嘿——', 'Hnnng—'), L('哟——', '—ngh!'), L('两吨呢……', 'Two tons…'), L('还差一点点……', 'Almost…')]; // 地牛推多快（米/秒）；空手一口气顶几秒

export class Block extends Gate {
  build() {
    const { S, cfg } = this, up = S.level.root, a = this.pt(cfg.block), b = (this.to = this.pt(cfg.plate)); this.x0 = this.x = a.x; this.z = a.z; this.v = 0; this.w = counterweight(); this.w.root.position.set(a.x, 0, a.z); S.scene.add(this.w.root); this.w.root.traverse((m) => { m.userData.solo = true; });
    this.pl = weighPlate(0.95); this.pl.root.position.set(b.x, 0, b.z); up.add(this.pl.root); const len = a.x - b.x + 0.4, rail = cachedMesh('zero:rail', (k) => { k.both((q, s) => { q.add(box(1, 0.03, 0.1, 0), '#8a8680', 'metal', { y: 0.015, z: s * 0.62, ao: 0 }); }); k.add(box(1, 0.01, 1.1, 0), '#ffc23d', 'paint', { y: 0.006, ao: 0 }); }); rail.scale.x = len; rail.position.set((a.x + b.x) / 2 + 0.5, 0, a.z); up.add(rail);
    this.c = { x: a.x, z: a.z, r: R + 0.08, h: 1.2, on: true, tag: 'heavy', id: 'zblock' }; S.grid.circles.push(this.c); this.jack = powerJack(); this.jack.visible = false; this.jack.rotation.y = -Math.PI / 2; S.scene.add(this.jack); S.warm.push(this.jack); this.beat = 0; this.n = 0; this.prs = 0;
    this.tgt = S.interact.add({ x: a.x, z: a.z, y: 1.7, r: 1.7, kind: 'zblock', ic: 'push', mode: 'hold', near: (x, z) => Math.max(0, Math.hypot(x - this.x, z - this.z) - R - 0.2), ready: (t) => { if (!this.on || this.want) return 0; const j = this.way === 'kit'; t.x = this.x; t.verb = L('推铁块', 'Push the weight'); t.touch = L('推', 'Push'); t.sub = j ? L('地牛叉着，一推就走', 'The jack does the lifting') : L('按住一直推', 'Keep holding'); t.val = 0; t.prog = this.prog; t.ic = j ? 'jack' : 'push'; return this.mine || hands(S) ? 1 : 2; }, down: () => this._begin(), hold: () => {}, up: () => this._end() });
  }
  get prog() { return clamp((this.x0 - this.x) / (this.x0 - this.to.x), 0, 1); }
  hint() { return this.way === 'friend' ? L('走到棕熊跟前，他来顶铁块', 'Get to the bear. He can push it') : L('把铁块推到红踏板上，门就升', 'Push the weight onto the red plate'); }
  /** 先指铁块；推着的时候指踏板 */
  goal() { const j = haulOf(this.A).lead(1); if (j) return j; if (this.way === 'friend') { const p = this.pt(this.cfg.friend); return { x: p.x, z: p.z, y: 2.6 }; } return this.mine ? { x: this.to.x, z: this.to.z, y: 1.6, ic: 'down' } : { x: this.x + 1.2, z: this.z, y: 1.9, ic: this.way === 'kit' ? 'jack' : 'push' }; }

  // ---------------------------------------------------------------- 推
  _begin() { const S = this.S; if (this.mine || this.want) return; this.jk = this.way === 'kit'; this.jack.visible = this.jk; this.beat = 0; this.nb = 0.2; this.carry({ kind: 'zblock', name: L('铁块', 'The weight'), icon: 'push', pose: 'push', heft: 0, drive: (dt) => this._shove(dt), onDrop: () => this._off() }); S.audio.play('towgrip', { rate: 0.8 }); }
  _end() { if (this.mine) this.S.carry.release('put'); }
  _off() { this.v = 0; this.jack.visible = false; this.S.audio.loop('zscrape', 0); }
  /** 推着的每一步：人贴到铁块东边，一口气一口气地顶。返回走多快，脚步和姿势归底座 */
  _shove(dt) {
    const S = this.S, P = S.player, side = this.x + R + (this.jk ? 1.35 : 0.42), dx = side - P.pos.x, dz = this.z - P.pos.z, d = Math.hypot(dx, dz), m = Math.min(d, 6 * dt), full = this.jk ? FAST * Math.min(1.5, S.run.stats.jackSpeed || 1) : SLOW * (0.55 + 1.2 * Math.max(0, Math.sin((this.beat / HEAVE) * Math.PI * 2 - 0.6)) + 0.22 * Math.max(0, Math.sin((this.beat / HEAVE) * Math.PI * 2 + 2.5))); this.beat += dt;
    if (d > 1e-3) { P.pos.x += (dx / d) * m; P.pos.z += (dz / d) * m; } P.vx = P.vz = 0; P.yaw = dampAngle(P.yaw, d > 0.6 ? Math.atan2(dx, dz) : -Math.PI / 2, 14, dt); this.v = d > 0.4 ? 0 : damp(this.v, full, 9, dt); if (this.v > 0) this._slide(this.v * dt); if (d > 0.4) return 4;
    S.audio.loop('zscrape', clamp(this.v / 0.6, 0, 1) * 0.9, { rate: this.jk ? 1.15 : 0.9 }); if (!this.jk && this.beat > this.nb && !this.want) { this.nb = this.beat + HEAVE; this.say(P.pos.x, 2.4, P.pos.z, HO[this.n++ % HO.length], 'info', 1.15); S.fx.emit('water', _v.set(P.pos.x, 1.7, P.pos.z), 3, { speed: 1.6, up: 2 }); } return Math.max(0.5, this.v * 1.3);
  }
  /** 往西挪一点；板车在前面就把它拱到一边 */
  _slide(dx) {
    const S = this.S, T = haulOf(this.A).tow; this.x = Math.max(this.to.x, this.x - dx); this.c.x = this.x; if (T && !T.gone) { const ex = T.x - this.x, ez = T.z - this.z, d = Math.hypot(ex, ez), o = R + T.r + 0.1 - d; if (o > 0) { _v.set(T.x + (ex / (d || 1)) * o * 0.4, 0, T.z + (Math.abs(ez) > 0.3 ? Math.sign(ez) : 1) * (o + 0.02)); S.grid.resolve(_v, T.r, { self: T.c, skip: 'door' }); T.x = _v.x; T.z = _v.z; } }
    for (const g of S.guards.list) if (g.state !== 'gone' && Math.hypot(g.x - this.x + R, g.z - this.z) < 0.9 && !(g.stun > 0) && g.state !== 'cling') S.guards.down(g, 2, 'ram', -4, (g.z - this.z) * 4, 3); if (this.x <= this.to.x + 1e-4) this._land();
  }
  /** 压上踏板：闸门升 */
  _land() { if (this.want) return; const S = this.S; this.want = true; this._end(); S.audio.play('zblock'); S.engine.shake(0.6); S.hitStop(0.06); S.fx.emit('dust', _v.set(this.x, 0.3, this.z), 24, { speed: 3.4, up: 1.6 }); this.say(this.x, 2.3, this.z, L('压住了！', 'Got it!'), 'gold', 1.6); this.A.open('lift', 1); S.audio.play('zlift', { delay: 0.2 }); S.refreshPaths(); this.pass(this.how2 || (this.jk ? 'kit' : 'slow')); }
  update(dt) { const p = this.w.root.position; p.x = this.x; p.y = damp(p.y, this.jk && this.mine ? 0.12 : 0, 12, dt); this.jack.position.set(this.x + R + 0.2, 0, this.z); this.prs = damp(this.prs, this.want ? 1 : 0, 12, dt); this.pl.press(this.prs); }
  /** 棕熊：放下碗，两步助跑，一头顶到底 */
  help(u, dt, H) {
    const S = this.S, sx = this.x + R + 0.7; if (u < 0.3) { H.act = 'eatstand'; H.face(S.player.pos, dt); return; } if (u < 0.52) { H.act = null; H.walk(this.x0 + R + 0.9, this.z, dt, 4.6); return; } if (!this.roar) { this.roar = true; this.how2 = 'friend'; S.audio.play('towstuck'); S.engine.shake(0.35); H.say(L('走！', 'Move!')); } const k = smooth(clamp((u - 0.52) / 0.42, 0, 1)), x = this.x0 - (this.x0 - this.to.x) * k; if (x < this.x) this._slide(this.x - x); H.x = Math.max(this.to.x + R + 0.7, sx); H.z = this.z; H.speed = 2.6; H.yaw = -Math.PI / 2; H.act = 'shove'; S.audio.loop('zscrape', k < 1 ? 0.9 : 0, { rate: 1.2 });
  }
  leave() { this.S.audio.loop('zscrape', 0); }
  dispose() { this.S.audio.loop('zscrape', 0); }
}
gate('block', Block);
