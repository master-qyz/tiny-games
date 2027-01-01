// 蹦床：道具键铺在脚前，走近再按收回。扔到上面的东西自己弹进车厢（算投篮，连中 +2）；弹不进去就照原来的方向再弹一截，镇店货往你面朝的方向弹。
// 保安踩上去飞出去、晕 2 秒，第四次漏气，这一趟就没了；伙计和你自己踩上只是蹦一下（抱着金塔会晃）；推车压上去颠一下，不漏气。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { KIT } from '../../../data/tune.js';
import { BTN } from '../../../data/kit.js';
import { trampoline } from '../../../art/kitWorld.js';
import { trampPack, wear } from '../../../art/kitHero.js';
import { wrapAngle } from '../../../core/util.js';
import { pace, link, nearby } from './pairs.js';
import { sink, bounceOff, lob } from './shot.js';

const K = KIT.tramp, TOP = 0.36, _v = new THREE.Vector3(), IN = 0.8;

export default class Tramp {
  static order = 430;
  constructor(S) { this.S = S; this.st = 'pack'; this.x = this.z = 0; this.t = 0; this.pops = 0; this.sq = 0; this.on = new Set(); this.hopT = 0; this.gasT = 0; this.n = { in: 0, on: 0, guards: 0 }; }
  build() { const S = this.S; S.api.kit.tramp = { tip:() => this._tip(), lure:p => this.st==='down' && nearby(S,p,this,KIT.pair.feed) ? this : null };
    this.o = trampoline(); this.o.visible = false; S.scene.add(this.o); S.warm.push(this.o); this.pack = wear(S.player.ch, 'bag', trampPack(), { y: 0.02, z: S.run.kit.has.tray ? -0.56 : -0.3 }); }

  // ---------------------------------------------------------------- 铺和收
  get near() { const p = this.S.player.pos; return Math.hypot(p.x - this.x, p.z - this.z) < K.pick; }
  tool() {
    const S = this.S, P = S.player; if (P.held?.drive || P.grab || P.busy || this.st === 'place' || this.st === 'dead') { S.audio.play('deny'); return false; }
    if (this.st === 'down') { if (!this.near) { S.audio.play('deny'); S.floatP(L('走近了才收得回', 'Get closer to pack it'), 'info', 0.85); return false; } this.st = 'pack'; this.on.clear(); this.o.visible = false; this.pack.visible = true; S.audio.play('pickup', { rate: 0.8 }); S.fx.emit('dust', _v.set(this.x, 0.1, this.z), 6, { speed: 1.5 }); P.act('grab', 0.25); return true; }
    this._spot(); this.st = 'place'; this.t = 0; this.o.visible = true; this.pack.visible = false; P.act('grab', K.place); S.audio.play('whoosh', { vol: 0.4, rate: 0.8 }); return true;
  }
  /** 面前 1.2 米；前面是墙就往近处收，别铺进墙里 */
  _spot() {
    const P = this.S.player, G = this.S.grid, sx = Math.sin(P.yaw), cz = Math.cos(P.yaw); let d = K.ahead; while (d > 0.3 && !G.los(P.pos.x, P.pos.z, P.pos.x + sx * (d + 0.4), P.pos.z + cz * (d + 0.4), 0.2)) d -= 0.15;
    _v.set(P.pos.x + sx * d, 0, P.pos.z + cz * d); G.resolve(_v, K.r); this.x = _v.x; this.z = _v.z; this.o.position.set(this.x, 0, this.z); this.o.rotation.y = P.yaw;
  }

  // ---------------------------------------------------------------- 弹东西
  /** 抛的时候也当靶子：铺好了、够得着、从这儿弹得进车厢，就套得上 */
  lock(x, z, yaw, range) {
    if (this.st !== 'down' || this.S.player.held?.kind === 'art') return null; const S = this.S, dx = this.x - x, dz = this.z - z, d = Math.hypot(dx, dz);
    return d > 1.2 && d < range && Math.abs(wrapAngle(Math.atan2(dx, dz) - yaw)) < 0.4 && S.grid.los(x, z, this.x, this.z, 0.12, { h: 1.2 }) && lob(S, this.x, TOP, this.z, K.reach) ? { x: this.x, y: TOP, z: this.z } : null;
  }
  _tip() {
    const S = this.S, P = S.player;
    if (this.st!=='down' || !nearby(S,P.pos,this,K.pick)) return false;
    const t = S.api.kit.tray;
    if (!t?.count()) return false;
    const list = t.take(t.count()), I = S.items, x = this.x, z = this.z, to = new THREE.Vector3(x,TOP,z), yaw = P.yaw;
    for (const [i,q] of list.entries()) {
      const a = yaw+q.j*KIT.pair.spread;
      I.place(q.h,q.x,q.y,q.z,q.angle);
      I.launch(q.h,_v.set(q.x,q.y,q.z),to,{dur:KIT.tray.tip,arc:KIT.tray.arc,delay:i*KIT.pair.bedGap,done:h=>{
        const l = I.drop(q.it,x,TOP,z,Math.sin(a),0,Math.cos(a),{h,thrown:true});
        l.by = q.it.by; l.from = Math.hypot(x-S.van.at.x,z-S.van.at.rear); l.tray = true; l.last = i===list.length-1;
        S.take.returning.add(q.it);
      }});
    }
    link(S,'trayBed',this); return true;
  }
  flying(l) {
    const S = this.S; if (l.bounce) { const q = S.van.enter(l); if (q) { if (l.it.type !== 'trophy' && !sink(S, l, [{ it: l.it, h: l.h }], q, { bounce: true })) bounceOff(S, l); if (l.it.type !== 'trophy') return true; } }
    if (this.st !== 'down' || l.vy >= 0 || l.y > TOP || l.y < -0.1 || Math.hypot(l.x - this.x, l.z - this.z) > K.r) return false; this._boing(1); this.n.on++; l.y = TOP; l.ghost = 0; l.wall = false;
    const prize = l.it.type === 'trophy', P = S.player, q = prize ? null : lob(S, l.x, l.y, l.z, K.reach); l.t = 0; l.rest = false;
    if (q) { l.vx = q.vx; l.vy = q.vy; l.vz = q.vz; l.aimed = true; l.bounce = true; l.left = l.tray ? 0 : 1; this.n.in++; return false; }
    const T = prize ? 1 : 0.8, m = prize ? K.prize : K.hop, d = Math.hypot(l.vx, l.vz) || 1, ux = prize ? Math.sin(P.yaw) : l.vx / d, uz = prize ? Math.cos(P.yaw) : l.vz / d; l.vx = (ux * m) / T; l.vz = (uz * m) / T; l.vy = (0.1 - TOP) / T + 8 * T; l.aimed = false; return false;
  }
  _boing(k, rate = 1) { this.sq = k; this.S.audio.play('boing', { rate: rate * (1 + this.S.rng() * 0.08), vol: 0.6 + k * 0.4 }); }

  // ---------------------------------------------------------------- 谁踩上来了
  /** 从外面踩进来的那一下才算 */
  _step(o, x, z, r = IN) { const inside = Math.hypot(x - this.x, z - this.z) < r, was = this.on.has(o); if (inside && !was) { this.on.add(o); return true; } if (!inside && was) this.on.delete(o); return false; }
  _feet() {
    const S = this.S, P = S.player, h = P.held; let t = 0;
    for (const g of S.guards.list) { if (g.state === 'gone' || g.stun > 0 || g.y > 0.3) continue; const dx = g.x - this.x, dz = g.z - this.z, d = Math.hypot(dx, dz) || 1; if (d > IN) continue; const sp = Math.hypot(g.vx || 0, g.vz || 0), ux = sp > 0.6 ? -g.vx / sp : dx / d, uz = sp > 0.6 ? -g.vz / sp : dz / d; const cape = g.state==='cape';
      if (S.guards.down(g, cape ? KIT.cape.stun : K.stun, 'tramp', ux * K.back * 1.9, uz * K.back * 1.9, cape ? KIT.pair.toss : 6.5)) { if (cape) link(S,'capeBed',this); t++; S.ui.floatAt(_v.set(g.x, 2.4, g.z), S.camera, L('弹飞！', 'Boing!'), 'good', 1.2); } }
    if (t) { this.n.guards += t; this.pops += t; this._boing(1.4, 0.8); S.fx.emit('star', _v.set(this.x, 0.8, this.z), 10, { speed: 3, up: 3 }); if (this.pops >= K.pops) return this._burst(); }
    if (h?.drive) { const p = h.p, x = p?.x ?? P.pos.x, z = p?.z ?? P.pos.z; if (this._step('cart', x, z, 1.1)) { this._boing(1.3, 0.7); S.engine.shake(0.3); if (p) { p.vx *= 0.35; p.vz *= 0.35; p.tilt = 0.25; } } }
    else if (this._step('me', P.pos.x, P.pos.z)) { this.hopT = 0.42; this._boing(0.8, 1.15); if (h?.kind === 'stack') { const a = S.rng() * 6.28; h.vx += Math.cos(a) * 1.3; h.vz += Math.sin(a) * 1.3; } }
    for (const w of S.api.crew?.list || []) if (this._step(w, w.x, w.z)) { S.api.crew.hop(w); this._boing(0.6, 1.3); }
  }
  _burst() { const S = this.S; this.st = 'dead'; this.gasT = 1.1; this.on.clear(); S.audio.play('pffft'); S.fx.emit('dust', _v.set(this.x, 0.3, this.z), 14, { speed: 2.5, up: 1.5 }); S.ui.floatAt(_v.set(this.x, 1.6, this.z), S.camera, L('蹦床漏气了', "It's gone flat"), 'bad', 1.1); }

  update(dt) {
    pace(this.S);
    const S = this.S, o = this.o; if (this.hopT > 0) { this.hopT = Math.max(0, this.hopT - dt); S.player.pos.y = S.player.grab ? 0 : Math.sin((this.hopT / 0.42) * Math.PI) * 0.55; }
    if (this.st === 'pack') return;
    if (this.st === 'place') { this.t += dt; const k = Math.min(1, this.t / K.place); o.scale.setScalar(0.25 + 0.75 * k); if (k >= 1) { this.st = 'down'; S.audio.play('land', { vol: 0.5, rate: 1.4 }); this._step('me', S.player.pos.x, S.player.pos.z); } return; }
    if (this.st === 'dead') { if (this.gasT <= 0) return; this.gasT -= dt; const k = Math.max(0, this.gasT / 1.1); o.scale.set(1, 0.12 + 0.88 * k, 1); if (this.gasT <= 0) { this.gasT = 0; } return; } // 瘪了的摊在地上，没用了
    this.sq = Math.max(0, this.sq - dt * 2.6); const c = o.userData.cloth; c.scale.y = 1 + Math.sin(this.sq * 14) * this.sq * 1.6 + this.sq * 0.8; c.position.y = 0.32 - Math.max(0, Math.sin(this.sq * 14)) * this.sq * 0.12; if (S.phase === 'play') this._feet();
  }
  label(k) {
    if (k !== 'tool') return null; const P = this.S.player; if (this.st === 'dead') return { text: BTN.tramp, ic: 'tramp', busy: true };
    return { text: this.st === 'pack' ? BTN.tramp : BTN.trampOff, ic: 'tramp', busy: !!P.held?.drive || (this.st === 'down' && !this.near) };
  }
}
