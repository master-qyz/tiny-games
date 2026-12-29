// 第五关 三只金猫：一模一样的三只，各坐一辆板车，脖子上都挂着“非卖品”。真的只有一只，每晚换位置。
//   带放大镜：真的那只肚子底下漏出金光；凑过去照一眼，它往后一仰，露出小时候画在垫子底下的小猫。
//   梅姨：走过来，扇子一指。
//   笨办法：一只只敲三下。“咚”是空的，“嗡——”是真的。拍板拍错了，来一个保安，那只就不能再选。
// 认对了：那一只交给 friends.js，套上绳子才响铃。
import * as THREE from 'three';
import { FINALE } from '../../data/tune/story.js';
import { L } from '../../i18n.js';
import { clamp, smooth } from '../../core/util.js';
import { goldCat } from '../../art/goldcat.js';
import { dolly, ZERO } from '../../art/zeroSet.js';
import { Gate, gate } from './base.js';
import { disposeTree } from '../../core/engine.js';
import { haulOf, neckSign } from './friends.js';

const KNOCK = FINALE.slow.knock / 2, LOOK = 0.5, FLOP = 1.5, BACK = 0.95, _v = new THREE.Vector3(); // 敲满三下按几秒（另一半时间花在走过去）；照一眼几秒；仰倒到坐回来几秒；仰多少

export class Three extends Gate {
  build() {
    const { S, A, cfg } = this, real = Math.min(2, Math.floor(S.rng() * 3)); this.cats = cfg.cats.map((c, i) => {
      const p = this.pt(c), box = new THREE.Group(), d = dolly(), cat = goldCat({ k: 0.6 }); box.position.set(p.x, 0, p.z); cat.root.position.y = d.cat.position.y; box.add(d.root, cat.root); S.scene.add(box); const sign = neckSign(cat), q = { i, ...p, box, cat, sign, y0: d.cat.position.y, real: i === real, k: 0, heard: false, out: false, c: null };
      if (!q.real) { q.c = { x: p.x, z: p.z, r: ZERO.dolly, h: 1.2, on: true, tag: 'prop', id: 'fakecat' + i }; S.grid.circles.push(q.c); }
      q.tgt = S.interact.add({ x: p.x, z: p.z, y: 2, r: 1.5, kind: 'zcat', ic: 'loupe', near: (x, z) => Math.max(0, Math.hypot(x - p.x, z - p.z) - ZERO.dolly), ready: (t) => this._ready(t, q), down: () => { if (q.heard && this.way !== 'kit') this._pick(q); }, hold: (t, dt) => this._hold(t, q, dt), up: () => { q.k = q.heard ? 1 : Math.floor(q.k * 3) / 3; } }); return q;
    });
    this.real = this.cats[real]; const g = new THREE.CircleGeometry(ZERO.dolly + 1.1, 36).rotateX(-Math.PI / 2); this.glow = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#ffd36b', transparent: true, opacity: 0.4, depthWrite: false })); this.glow.position.set(this.real.x, 0.03, this.real.z); this.glow.visible = false; S.scene.add(this.glow); S.warm.push(this.glow); S.rf.hide.push(this.glow);
    haulOf(A).seat({ cat: this.real.cat, box: this.real.box, x: this.real.x, z: this.real.z }); this.flop = -1;
  }
  hint() { return this.way === 'slow' && this.cats.some((q) => q.heard) ? L('“咚”是空的，“嗡”是真的', 'A thunk is hollow. A hum is the real one') : this.way === 'slow' ? L('只有一只是真金的，一只只敲', 'Only one is real gold. Knock on each') : this.way === 'friend' ? L('走到梅姨跟前，她认得哪只是真的', 'Get to Auntie Mei. She can tell') : null; }
  /** 笨办法只指还没敲过的，不替你说哪只是真的；三只都敲过了才指给你看 */
  goal() {
    if (this.way === 'friend') { const p = this.pt(this.cfg.friend); if (!(this.pointed > 0)) return { x: p.x, z: p.z, y: 2.4 }; } const P = this.S.player.pos, d = (q) => Math.hypot(q.x - P.x, q.z - P.z), q = this.way === 'slow' ? this.cats.filter((o) => !o.heard && !o.out).sort((a, b) => d(a) - d(b))[0] || this.real : this.real; if (this.way === 'slow' && this.real.heard) return { x: this.real.x, z: this.real.z, y: 3.7, ic: 'star' }; return { x: q.x, z: q.z, y: 3.7, ic: this.way === 'kit' ? 'loupe' : 'gloves' };
  }
  _ready(t, q) {
    if (!this.on || q.out || this.flop >= 0) return 0; const kit = this.way === 'kit'; t.val = 0; t.sub = ''; t.mode = kit || !q.heard ? 'hold' : 'tap'; t.ic = kit ? 'loupe' : q.heard ? 'star' : 'gloves'; t.prog = q.heard && !kit ? 0 : q.k; if (kit) { t.verb = L('照照肚子底下', 'Check under the belly'); t.touch = L('照一照', 'Look'); } else if (q.heard) { t.verb = L('就是它', 'This one'); t.touch = L('就它', 'This one'); t.sub = q.real ? L('嗡嗡——', 'Hmmm…') : L('咚', 'Thunk'); } else { t.verb = L('敲三下', 'Knock three times'); t.touch = L('敲', 'Knock'); } return this.S.player.held ? 2 : 1;
  }
  _hold(t, q, dt) {
    const S = this.S, kit = this.way === 'kit', was = q.k; if (q.heard && !kit) return; S.player.act(kit ? 'aim' : 'grab', 0.12); q.k = Math.min(1, q.k + (dt * S.mult.get('act')) / (kit ? LOOK : KNOCK)); t.prog = q.k;
    if (kit) { if (q.k < 1) return; if (q.real) this._found(); else { q.out = true; S.audio.play('deny'); this.say(q.x, 4, q.z, L('底下什么也没有', 'Nothing under there'), 'info'); } return; }
    if (Math.floor(q.k * 3 + 1e-6) > Math.floor(was * 3 + 1e-6)) { S.audio.play(q.real ? 'zsolid' : 'zhollow'); q.cat.kick(q.real ? 0.5 : 0.9); this.say(q.x, 3.9, q.z, q.real ? L('嗡嗡——', 'Hmmm…') : L('咚', 'Thunk'), q.real ? 'gold' : 'info', q.real ? 1.5 : 1.2); S.fx.emit('dust', _v.set(q.x, 1, q.z + 1), 3, { speed: 1 }); }
    if (q.k >= 1) { q.heard = true; q.cat.light('eye', q.real ? 1.2 : 0.3); this.A.card(); }
  }
  _pick(q) {
    const S = this.S; if (q.real) { S.audio.play('zreal'); this._star(); this.say(q.x, 4.1, q.z, L('就是它！', "That's the one!"), 'gold', 1.6); this.pass('slow'); return; }
    q.out = true; S.audio.play('zfake'); q.cat.kick(2.4); q.cat.light('eye', 0); S.engine.shake(0.25); this.say(q.x, 4, q.z, L('空心的！来人了', 'Hollow! Someone heard that'), 'bad', 1.4); S.guards.call(1, 'fakecat');
  }
  pass(how) { super.pass(how); const H = haulOf(this.A); if (H.st === 'idle') H.st = 'ready'; }
  _star() { const q = this.real; this.S.fx.emit('star', _v.set(q.x, 2.4, q.z + 1), 24, { speed: 4, up: 3.4 }); q.cat.light('eye', 1.3); }
  /** 放大镜照到了：仰倒，亮出画 */
  _found() { const S = this.S; this.flop = 0; S.audio.play('zreal'); S.audio.play('towstuck', { vol: 0.5, rate: 0.8 }); this.real.cat.light('doodle', 2.4); this._star(); this.say(this.real.x, 4.4, this.real.z, L('小时候画的那只！', 'Our old doodle!'), 'gold', 1.6); }
  update(dt) {
    const S = this.S; for (const q of this.cats) if (!q.real) { q.cat.tick(dt); q.box.position.x = q.x + (q.k > 0 && !q.heard && S.player.actionT > 0 ? Math.sin(S.t * 34) * 0.012 : 0); }
    const kit = this.on && this.way === 'kit' && this.flop < 0; this.glow.visible = kit || this.flop >= 0; if (this.glow.visible) this.glow.material.opacity = 0.32 + Math.sin(S.t * 4.6) * 0.14;
    if (this.flop >= 0) { this.flop += dt; const u = this.flop / FLOP, k = smooth(clamp(u < 0.72 ? u / 0.24 : (1 - u) / 0.28, 0, 1)), r = this.real.cat.root; r.rotation.x = -BACK * k; r.position.y = this.real.y0 + Math.sin(BACK * k) * 1.35; if (u >= 0.6 && !this.done) this.pass('kit'); if (u >= 1) { this.flop = -1; this.glow.visible = false; r.rotation.x = 0; r.position.y = this.real.y0; this.real.cat.light('doodle', 0.4); } }
  }
  /** 梅姨：端详三只，扇子一合，指 */
  help(u, dt, H) { const S = this.S, q = this.real; if (u < 0.45) { const o = this.cats[Math.min(2, Math.floor(u / 0.15))]; H.act = 'look'; H.face(o, dt); return; } H.act = 'point'; H.face(q, dt); if (!this.pointed) { this.pointed = 1; S.audio.play('whoosh', { vol: 0.5 }); S.audio.play('zreal'); this._star(); H.say(L('这只', 'This one.')); } }
  /** 牌子的贴图自己收：真猫先被摘下场景，整场清理就够不着它脖子上的牌子了 */
  dispose() { for (const q of this.cats || []) { disposeTree(q.sign); if (!q.real) q.cat.dispose(); } this.glow?.geometry.dispose(); this.glow?.material.dispose(); }
}
gate('three', Three);
