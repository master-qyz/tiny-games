// 街道施工通知。响声照常扣钟，只把声源挪到喇叭。空地才给放置键，绝不截住开锁、拿货和上车。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { KIT } from '../../../data/tune.js';
import { HOW, TEXT } from '../../../data/kit.js';
import { roofHorn } from '../../../art/kitWorld.js';
import { Once } from './teach.js';

const K = KIT.horn, _a = new THREE.Vector3();
const SAY = [L('街道施工，请绕行！', 'Road works, folks!'), L('刚才是打雷！', 'That was thunder!'), L('大减价，最后一天！', 'Everything must go!')];

export default class Horn {
  static order = 410;
  constructor(S) { this.S = S; this.i = this.n = this.uses = this.end = this.cd = this.shake = 0; this.down = false; }
  build() {
    const S = this.S, v = S.grid.van; this.o = roofHorn(); this.o.visible = false; this.o.scale.setScalar(1.6); S.scene.add(this.o); S.warm.push(this.o);
    this.hint = { x: v.x, z: v.rear + 3, y: 1, ic: 'horn' };
    this.teach = new Once(S, { key: 'horn', ic: 'horn', title: TEXT.horn.name, text: HOW.horn, at: () => this.hint, ok: () => this.uses, say: TEXT.horn.does });
    this.label0 = { text: L('放喇叭', 'Set'), ic: 'horn' };
    this.set = { mode0: 'hold', mode: 'hold', kind: 'horn', ic: 'horn', verb: L('放下喇叭', 'Set the speaker'), touch: this.label0.text, sub: TEXT.horn.does, val: 0, r: 1, y: 2, prog: 0, ready: () => this.free() ? 1 : 0,
      hold: (t, dt, held) => { t.prog = Math.min(1, held / K.place); S.player.act('grab', .1); if (t.prog >= 1) { S.interact.got = true; this.plant(); } }, up: (t,held) => { if (held<K.place && !this.down) S.floatP(L('按住动作键放喇叭','Hold Use to set the speaker'),'info'); t.prog = 0; } };
    this.pick = S.interact.add({ x: 0, z: 0, r: K.pick, y: 1, mode: 'tap', kind: 'horn', ic: 'horn', touch: L('捡回','Get'), verb: L('捡回喇叭', 'Retrieve speaker'), sub: '', val: 0,
      ready: () => this.down && this.uses < K.uses && (!S.player.held || S.player.held.kind==='tray') && S.grid.los(this.pick.x, this.pick.z, S.player.pos.x, S.player.pos.z, 0) ? 1 : 0,
      down: () => { this.stop(); S.audio.play('pickup'); S.floatP(L('还能放一次', 'One more use'), 'good'); } });
  }
  free() { const S = this.S, P = S.player; return !this.down && this.uses < K.uses && (!P.held || P.held.kind==='tray') && !P.busy && !P.grab && !P.hidden && !S.van.inZone(P.pos.x, P.pos.z); }
  prefer(t) { const S = this.S; if (t || !this.free() || !S.input.btn('action').pressed) return t; this.set.x = S.player.pos.x; this.set.z = S.player.pos.z; return this.set; }
  label(k) { return k === 'action' && !this.S.interact.cur && this.free() ? this.label0 : null; }
  press(t) {
    if (t || this.free()) return false;
    this.S.floatP(this.uses>=K.uses ? L('喇叭用完了','Speaker spent') : this.down ? L('到喇叭旁边捡回','Step up to retrieve the speaker') : L('先腾手，再放喇叭','Free your paws to set the speaker'),'info'); return true;
  }
  plant() {
    const S = this.S, p = S.player.pos; this.pick.x = p.x; this.pick.z = p.z; this.o.position.set(p.x, 0, p.z); this.o.rotation.y = S.player.yaw; this.down = this.o.visible = true; this.uses++; this.end = S.t + K.live;
    S.audio.play('click'); S.floatP(L(`喇叭接班 ${K.live} 秒`, `On speaker for ${K.live}s`), 'good', 1);
  }
  stop() { this.down = this.o.visible = false; this.end = 0; if (this.call) this.call.end = this.S.t; this.call = null; }
  noise(n) {
    const S = this.S; if (!this.down || S.t >= this.end || n.mute || !n.lv) return;
    n.x = this.pick.x; n.z = this.pick.z; this.n++; this.shake = .5;
    this.call = { x: n.x, z: n.z, end: this.end, who: null, f: null, ft: 0 }; this.draw();
    if (S.t < this.cd) return; this.cd = S.t + K.cd; S.audio.play('megaphone'); S.ui.floatAt(_a.set(n.x, 1.6, n.z), S.camera, SAY[this.i++ % SAY.length], 'info', .9);
  }
  // 后进门和刚醒的也能听到上一声。钉住的、睡着的照旧。
  draw() { const G = this.S.guards; for (const g of G.list) if (g.lure !== this.call && g.stun <= 0 && !g.pin && g.state !== 'gone' && g.state !== 'sleep') G._led(g, this.call); }
  update(dt) {
    const S = this.S; this.teach.update(dt); if (!this.down) return;
    if (S.t >= this.end) { if (this.call || this.end) { this.end = 0; this.call = null; S.audio.play('deny', { vol: .4 }); S.ui.floatAt(_a.copy(this.o.position).setY(1.3), S.camera, this.uses < K.uses ? L('下班，等捡回', 'Off duty. Pick me up!') : L('收工！', 'Off duty!'), 'info'); if (this.uses >= K.uses) this.stop(); } return; }
    if (this.call) this.draw(); this.shake = Math.max(0, this.shake - dt); const q = this.o.userData.horn; q.rotation.z = Math.sin(S.t * 70) * .16 * this.shake; q.scale.setScalar(1 + this.shake * .35 + .05 * Math.sin(S.t * 7));
  }
  alarm() { this.teach.shut(); }
  leave() { this.teach.shut(); this.stop(); }
}
