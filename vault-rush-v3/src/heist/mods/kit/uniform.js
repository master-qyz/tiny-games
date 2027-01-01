// 管家制服：两手空着（背包可以满）摄像头和巡逻当你是自己人，擦肩而过还敬个礼。抱着、推着、拖着东西就照常；抱着东西被看见 = 穿帮 10 秒，领结崩飞，这 10 秒里放下也没用。
// 铃一响就没人信了。狗认气味，不吃这套。看多远走 vision 钩子，返回 0 就是看不见。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { KIT } from '../../../data/tune.js';
import { bowTie, butlerFront, coatTails, wear } from '../../../art/kitHero.js';

const K = KIT.uniform, _v = new THREE.Vector3(), AGAIN = 6;

export default class Uniform {
  static order = 430;
  constructor(S) { this.S = S; this.blown = 0; this.fly = 0; this.v = new THREE.Vector3(); this.hi = new Map(); this.n = { hello: 0, blown: 0 }; }
  build() {
    const S = this.S, ch = S.player.ch; wear(ch, 'chest', butlerFront(), { y: 0.27, z: 0.175, rx: -0.08 }); wear(ch, 'coat', coatTails()); this.tie = wear(ch, 'chest', bowTie(), { y: 0.25, z: 0.225 });
    this.loose = bowTie(); this.loose.visible = false; S.scene.add(this.loose); S.warm.push(this.loose); // 崩飞的那只，平时藏着
  }
  hud() { this.chip = this.S.hud.chip({ icon: 'uniform', at: 'tl', cls: '.sm' }); this.chip.set(''); }
  /** 眼下还骗得过人 */
  get fine() { const S = this.S; return !S.alarm && !(this.blown > 0) && (!S.player.held || S.player.held.kind==='tray' && S.player.held.empty); }
  vision(r, who) { return this.fine && who?.kind !== 'dog' ? 0 : undefined; }
  guard(g, what) { if (what === 'seen' && this.S.player.held) this._burst(g.x, g.z); }

  /** 穿帮 */
  _burst(x, z) {
    const S = this.S, P = S.player; if (this.blown > 0 || S.alarm) return; this.blown = K.blown; this.n.blown++; this.tie.visible = false; this.tie.getWorldPosition(this.loose.position); this.loose.visible = true; this.fly = 1.6; const a = Math.atan2(x - P.pos.x, z - P.pos.z); this.v.set(Math.sin(a) * 2.2, 4.4, Math.cos(a) * 2.2);
    S.ui.floatAt(_v.set(x, 2.4, z), S.camera, L('你不是管家！', "You're no butler!"), 'bad', 1.1); S.audio.play('boing', { vol: 0.6 });
  }
  update(dt) {
    const S = this.S, P = S.player; if (S.alarm && !this.off) { this.off = true; this.blown = 0; this.chip.on(false); }
    if (S.haz.seen && P.held && !S.alarm) { const c = S.haz.cams.find((q) => q.sees); this._burst(c?.x ?? P.pos.x, c?.z ?? P.pos.z); }
    if (this.blown > 0) { this.blown -= dt; if (!(this.blown > 0)) { this.blown = 0; this.tie.visible = true; S.floatP(L('又像个管家了', 'Butler again'), 'good', 0.85); } } const n = Math.ceil(this.blown); if (n !== this.shown) { this.shown = n; this.chip.set(n || ''); }
    if (this.fly > 0) { this.fly -= dt; const o = this.loose; this.v.y -= 12 * dt; o.position.addScaledVector(this.v, dt); if (o.position.y < 0.06) { o.position.y = 0.06; this.v.multiplyScalar(0.3); this.v.y = Math.abs(this.v.y); } o.rotation.x += 14 * dt * Math.min(1, this.fly); o.rotation.z += 9 * dt * Math.min(1, this.fly); if (this.fly <= 0) o.visible = false; }
    if (!this.fine || S.phase !== 'play') return; // 敬礼：停一下、转过来、清清嗓子
    for (const g of S.guards.list) if (g.state === 'patrol' && Math.hypot(g.x - P.pos.x, g.z - P.pos.z) < K.near && S.t - (this.hi.get(g) ?? -99) > AGAIN) { this.hi.set(g, S.t); g.wait = Math.max(g.wait || 0, 0.9); g.yaw = Math.atan2(P.pos.x - g.x, P.pos.z - g.z); this.n.hello++; S.audio.play('ahem'); S.ui.floatAt(_v.set(g.x, 2.3, g.z), S.camera, L('晚上好', 'Evening.'), 'info', 0.9); }
  }
}
