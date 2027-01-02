// 第四关 值班室：七个保安坐在折叠椅上睡得东倒西歪，要从中间那条道走过去。
//   穿猫爪鞋：垫着软垫直接走，没声音。
//   孙阿婆：一人盖一条毯子。盖过的随便你怎么走、怎么跑，都不醒。
//   笨办法：跟着呼噜走。呼噜响的时候脚下是绿圈，可以走；停了变红圈，站住别动。走错三次醒一个，追你几秒，追不上又回去睡。
import * as THREE from 'three';
import { SKIN } from '../../data/tune/skin.js';
import { FINALE } from '../../data/tune/story.js';
import { L } from '../../i18n.js';
import { clamp, dampAngle, smooth } from '../../core/util.js';
import { createCharacter } from '../../art/characters.js';
import { foldChair, napBlanket } from '../../art/zeroSet.js';
import { lean, moveAgent } from '../guards.js';
import { Gate, gate } from './base.js';

const K = FINALE.nap, C = FINALE.slow.nap, GO = new THREE.Color('#58f08a'), STOP = new THREE.Color('#ff4a3a'), _v = new THREE.Vector3(), POSE = { action: 'none', lean: 0 }, GRACE = 0.28, MOVE = 0.45; // GRACE：呼噜刚停那一下留给人收脚；MOVE：站住了还有这点惯性不算动

export class Nap extends Gate {
  build() {
    const { S, A, cfg } = this, G = S.grid; this.x0 = G.X(cfg.line[0]); this.x1 = G.X(cfg.line[1]); this.sleepers = cfg.sleepers.map(([cx, cz, d], i) => {
      const x = G.X(cx), z = G.Z(cz), yaw = (d * Math.PI) / 2, ch = lean(S, () => createCharacter({ kind: 'guard', seed: 5 + (i % 4) })), q = { i, x, z, yaw, skin: ch.skin, g: null, roll: 0, up: 0, left: 0, quilt: null, qt: -1 }, raw = ch.animate.bind(ch), st = {}; const chair = foldChair(); chair.position.set(x, 0, z); chair.rotation.y = yaw; S.level.root.add(chair);
      ch.animate = (dt, s) => { if (q.g?.state !== 'sleep') return raw(dt, s); Object.assign(st, s); st.sit = true; st.lean = 0.16 + Math.sin(S.t * 2.1 + i) * 0.05; const r = raw(dt, st); ch.root.rotation.z = Math.sin(i * 2.3) * 0.12 + Math.sin(q.roll * 9) * 0.1 * q.roll; return r; }; // 坐着睡，一个个歪的方向不一样；翻身就晃两下
      q.g = S.guards.spawn('nap', x, z, { state: 'sleep', yaw, ch }); q.g.z0 = q; const b = (q.quilt = napBlanket(i)); b.position.set(x, 0, z); b.rotation.y = yaw; b.visible = false; S.scene.add(b); S.warm.push(b); G.circles.push((q.c = { x, z, r: 0.42, h: 1, on: true, tag: 'prop' })); return q;
    });
    const m = (this.halo = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.72, 40), new THREE.MeshBasicMaterial({ color: GO, transparent: true, opacity: 0.85, depthWrite: false }))); m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 3; m.userData.solo = true; S.scene.add(m); S.warm.push(m); this.cyc = 0; this.bad = 0; this.hit = 0; this.zz = 0; this.n = 0; this.woke = 0;
  }
  /** 呼噜响着：可以走 */
  get snoring() { return this.cyc < C.go; }
  /** 踩在中间那段路上 */
  get inside() { const p = this.S.player.pos; return p.x > this.x0 - 0.3 && p.x < this.x1 && p.z > this.S.grid.Z(19.4); }
  covered() { return this.sleepers.every((q) => q.qt >= 0); }
  hint() { return this.way === 'slow' ? L('呼噜响，走；呼噜停，站住', 'Snoring: go. Quiet: freeze') : this.way === 'friend' && !this.covered() ? L('走到孙阿婆跟前，她来盖毯子', 'Get to Granny Sun. She brought blankets') : null; }
  goal() { return { x: this.x1 + 0.8, z: this.S.grid.Z(21.9), y: 1.8 }; }
  update(dt) {
    const S = this.S, P = S.player, T = C.go + C.stop, was = this.snoring; this.cyc = (this.cyc + dt) % T; const near = Math.abs(P.pos.z - S.grid.Z(21.9)) < 9 && P.pos.x > this.x0 - 7 && !this.A.still, vol = near ? clamp(1.3 - Math.abs(P.pos.x - (this.x0 + this.x1) / 2) / 22, 0.25, 1) : 0;
    if (!was && this.snoring) { if (near) S.audio.play('zsnore', { vol, rate: 0.92 + S.rng() * 0.16 }); this.bad = 0; } else if (was && !this.snoring && near && this.on) S.audio.play('zhold', { vol: vol * 0.7 });
    if (near && this.snoring && (this.zz -= dt) <= 0) { this.zz = 0.42; const q = this.sleepers[this.n++ % 7], p = S.engine.project(_v.set(q.x, 1.8, q.z), S.camera, (this.pj ||= {})); if (q.g.state === 'sleep' && p.x > 0 && p.x < S.engine.w) this.say(q.x, 1.8, q.z, L('呼', 'Zzz'), 'info', 0.8); } // 画面外的不冒：竖着拿手机时会全挤到右边框上
    if (this.rung !== this.A.gates.some((g) => g.rung)) { this.rung = !this.rung; if (this.rung) for (const q of this.sleepers) q.roll = 1; if (near) S.audio.play('zturn'); }
    for (const q of this.sleepers) this._one(q, dt); if (this.A.still) return; const paws = S.run.kit.items.includes('paws'), warm = this.covered(), on = this.on && S.phase === 'play' && this.inside && !P.grab;
    if (on && !warm) { const full = P.st.moveSpeed * S.mult.get('move') * P.speedMult(); P.slow = Math.min(1, (paws ? K.paws : C.v) / Math.max(0.1, full)); P.lockRun('znap'); } else P.freeRun('znap'); this._grip(on && !warm);
    const show = on && !warm && !paws; this.halo.visible = show; if (show) { this.halo.position.set(P.pos.x, 0.06, P.pos.z); this.halo.material.color.copy(this.snoring ? GO : STOP); const u = this.snoring ? this.cyc / C.go : (this.cyc - C.go) / C.stop; this.halo.scale.setScalar(this.snoring ? 1.35 - u * 0.4 : 1 + Math.sin(S.t * 18) * 0.05); this._listen(dt, P); }
    if (this.on && P.pos.x > this.x1 && P.pos.z > S.grid.Z(19.4)) this.pass(warm ? 'friend' : paws ? 'kit' : 'slow'); if (this.done) this.halo.visible = false;
  }
  /** 穿着滑轮鞋也得站得住：在道里先不滑，出了道、盖上毯子再滑 */
  _grip(on) { const P = this.S.player; if (on) { if (P.glide) { this.gl = P.glide; P.glide = null; } } else if (this.gl) { P.glide ||= this.gl; this.gl = null; } }
  /** 呼噜停了还在动：一次停歇只算一次 */
  _listen(dt, P) {
    if (this.snoring || this.cyc < C.go + GRACE || this.bad || Math.hypot(P.vx, P.vz) < MOVE) return; this.bad = 1; this.hit++; const S = this.S, q = this._near(P.pos); q && (q.roll = 1); const left = C.slips - (this.hit % C.slips || C.slips);
    if (left > 0) { S.audio.play('rl_shh'); S.floatP(L(left === 2 ? '嘘！站住' : '再响一下就醒了', left === 2 ? 'Shh! Freeze' : 'One more and they wake'), 'bad', 1.3); S.engine.shake(0.08); return; } if (q) this._wake(q);
  }
  _near(p) { let b = null, bd = 1e9; for (const q of this.sleepers) { const d = Math.hypot(q.x - p.x, q.z - p.z); if (q.g.state === 'sleep' && q.qt < 0 && d < bd) { bd = d; b = q; } } return b; }
  _wake(q) { const S = this.S, g = q.g; this.woke++; q.left = K.chase; q.c.on = false; g.ch.root.rotation.z = 0; const P = S.player.pos, d = Math.hypot(P.x - q.x, P.z - q.z) || 1; g.x = q.x + ((P.x - q.x) / d) * 0.5; g.z = q.z + ((P.z - q.z) / d) * 0.5; S.guards._alert(g); this.say(q.x, 2.4, q.z, L('啊？谁！', 'Huh? Who?!'), 'bad', 1.7); }
  /** 盖着毯子、睡着、醒了、困了往回走 */
  _one(q, dt) {
    const S = this.S, g = q.g; q.roll = Math.max(0, q.roll - dt * 0.9); if (q.qt >= 0) { q.qt = Math.min(1, q.qt + dt / 0.35); const u = smooth(q.qt); q.quilt.visible = true; q.quilt.position.y = (1 - u) * 1.5; q.quilt.scale.set(0.5 + u * 0.5, 0.4 + u * 0.6 + Math.sin(S.t * 2.1 + q.i) * 0.015, 0.5 + u * 0.5); if (q.skin) { const [x,y,z] = SKIN.scene.quilt; q.quilt.scale.x *= x; q.quilt.scale.y *= y; q.quilt.scale.z *= z; } }
    if (g.state === 'sleep' || g.state === 'zback') return; if (q.left <= 0) q.left = K.chase; if (g.state === 'stun' || g.state === 'lunge' || g.state === 'windup' || S.player.grab?.guard === g) return; if ((q.left -= dt) <= 0) { g.state = 'zback'; g.t = 0; g.lure = null; q.left = 0; this.say(g.x, 2.3, g.z, L('哈啊……做梦呢', 'Yawn… just a dream'), 'info', 1.2); }
  }
  /** 追不上就回椅子上接着睡 */
  drive(g, dt) {
    if (g.state !== 'zback' || !g.z0) return null; const q = g.z0, d = Math.hypot(q.x - g.x, q.z - g.z), S = this.S; POSE.lean = 0.15; if (d > 1.1 && g.t < K.back * 2) { const f = (q.f = S.grid.distField(q.x, q.z + (q.yaw ? -1 : 1), 0.42, q.f)), o = S.grid.los(g.x, g.z, q.x, q.z, 0.2) ? q : S.grid.steer(f, g.x, g.z, 0.38, _v, q) ? _v : q; moveAgent(S, g, o.x, o.z, 2.6, dt); return POSE; }
    g.vx = g.vz = 0; g.x += (q.x - g.x) * Math.min(1, dt * 8); g.z += (q.z - g.z) * Math.min(1, dt * 8); g.yaw = dampAngle(g.yaw, q.yaw, 10, dt); if (d < 0.08 || g.t > K.back * 2 + 1) { g.x = q.x; g.z = q.z; g.yaw = q.yaw; g.state = 'sleep'; g.t = 0; q.c.on = true; } return POSE;
  }
  /** 孙阿婆：沿着中间那条道小步快走，走到谁跟前就抖一条毯子 */
  help(u, dt, H) {
    const S = this.S, z = S.grid.Z(21.9), xs = this.x0 - 1; H.go([[H.x0, H.z0], [xs, z], [this.x1 - 0.6, z]], u / 0.94, dt); for (const q of this.sleepers) if (q.qt < 0 && (H.x > q.x - 0.7 || u > 0.94)) { q.qt = 0; S.audio.play('clothpull', { rate: 1.1 + S.rng() * 0.2 }); if (q.g.state !== 'sleep') { q.left = 0.01; } }
  }
  leave() { this.S.player.freeRun('znap'); this._grip(false); }
}
gate('nap', Nap);
