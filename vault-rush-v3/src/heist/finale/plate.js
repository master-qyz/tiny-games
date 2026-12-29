// 第一关 踏板：七米宽的泡沫池，对岸一块大红踏板，压下去桥就搭过来。
//   带大手套：旁边一堆金砖，搬一块，按住抛键扔过去压住。空手也扔得出，只有五米，掉进泡沫里。砖拿不完。
//   王婶：把大铜锅抡过去，咣当扣在踏板上。
//   笨办法：自己趟过去，泡沫没到脖子，慢得很；连点动作键划两下能快一点。出来挂一身泡泡，几秒掉光。
import * as THREE from 'three';
import { FINALE } from '../../data/tune/story.js';
import { L } from '../../i18n.js';
import { keyed } from '../../core/keys.js';
import { clamp, smooth, wrapAngle } from '../../core/util.js';
import { relicGeo } from '../../art/relics.js';
import { toyMat } from '../../art/materials.js';
import { brickPile, foamBridge, foamPool, footPlate, goldBrick, suds, ZERO } from '../../art/zeroSet.js';
import { Gate, gate } from './base.js';

const K = FINALE.plate, _v = new THREE.Vector3(), _w = new THREE.Vector3(), DEEP = 0.62; // DEEP：人在池子里往下沉多少，泡沫正好没到脖子

export class Plate extends Gate {
  build() {
    const { S, A, cfg } = this, up = S.level.root, b = (this.box = A.low.pool), put = (o, x, z, ry = 0) => { o.position.set(x, 0, z); o.rotation.y = ry; up.add(o); return o; }; this.brk = this.pt(cfg.bricks); this.at = this.pt(cfg.plate); this.zb = S.grid.Z(cfg.bridge[1]);
    this.pool = foamPool(); put(this.pool.root, (b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2); this.pl = footPlate(); put(this.pl.root, this.at.x, this.at.z); this.br = foamBridge(b.x1 - b.x0 + 0.3); put(this.br.root, b.x1 + 0.15, this.zb); this.u = 0; this.want = 0; this.prs = 0;
    put(brickPile(), this.brk.x, this.brk.z); S.grid.solidBox(this.brk.x - 0.75, this.brk.z - 0.48, this.brk.x + 0.75, this.brk.z + 0.48, { tag: 'prop', id: 'bricks', h: 0.85 });
    this.it = S.take.lay('part', { kind: 'brick', how: 'zero' }); this.it.q = undefined; this.meshes = Array.from({ length: 4 }, () => { const m = goldBrick(); m.visible = false; S.scene.add(m); S.warm.push(m); return m; }); this.n = 0;
    this.suds = suds(); this.suds.visible = false; S.scene.add(this.suds); S.warm.push(this.suds); this.wet = 0; this.pot = new THREE.Mesh(relicGeo('pot'), toyMat); this.pot.castShadow = true; this.pot.visible = false; S.scene.add(this.pot); S.warm.push(this.pot); this.boost = 0; this.tipT = 1.2;
    if (!A.still) this.tgt = S.interact.add({ x: this.brk.x, z: this.brk.z, y: 1.5, r: 1.8, kind: 'zbrick', ic: 'gold', mode: 'tap', ready: (t) => { if (this.done || this.mine) return 0; t.verb = L('搬一块金砖', 'Grab a gold brick'); t.touch = L('搬砖', 'Grab'); t.sub = this.kitOk() ? L('扔过去压住红踏板', 'Throw it onto the red plate') : L('空手扔不了那么远', 'Bare hands won\'t throw that far'); t.val = 0; return S.player.held ? 2 : 1; }, down: () => this._take() });
  }
  rest() { this.done = true; this.want = this.u = 1; this.br.set(1); this.pl.press(1); }
  hint() { return this.mine ? keyed(L('走到池边，按住 {throw} 瞄准红踏板，松手', 'At the edge, hold {throw} to aim at the red plate, then let go')) : this.way === 'friend' ? L('走到王婶跟前，她抡锅去压踏板', 'Get to Auntie Wang. She has a pot for that plate') : null; }
  goal() { const b = this.box, w = this.way; if (this.mine) return { x: b.x0 - 0.6, z: this.zb, y: 1.4 }; if (w === 'kit') return { x: this.brk.x, z: this.brk.z, y: 1.2, ic: 'gold' }; if (w === 'friend') { const p = this.pt(this.cfg.friend); return { x: p.x, z: p.z, y: 2.4 }; } return { x: this.at.x, z: this.at.z, y: 1 }; }

  // ---------------------------------------------------------------- 金砖
  _mesh() { const m = this.meshes[this.n++ % this.meshes.length]; m.visible = true; m.rotation.set(0, 0, 0); m.scale.setScalar(1); if (!m.parent) this.S.scene.add(m); return m; }
  _take() { const S = this.S, m = this._mesh(); S.player.act('grab', 0.25); this.carry({ kind: 'zbrick', name: L('大金砖', 'Gold brick'), icon: 'gold', pose: 'two', heft: 14, mesh: m, onDrop: () => this._gone(m) }); this.A.card(); }
  /** 离了手、掉了：化成一股金粉，那堆里还有的是 */
  _gone(m) { const S = this.S; if (m.visible) S.fx.emit('star', m.position, 6, { speed: 1.6, up: 1.2 }); m.visible = false; if (this.on && !this.done) this.A.card(); }
  aim(h) { if (!this.mine || h !== this.mine) return null; return { range: this.kitOk() ? K.far : K.near, r: 0.6, take: () => { const m = h.mesh; if (this.S.player.held === h) this.S.player.held = null; return { it: this.it, h: { type: 'part', mesh: m }, r: 0.6, stun: 2, n: 1 }; } }; }
  /** 瞄着踏板那一片就套住它 */
  lock(x, z, yaw, range) { if (!this.mine || this.done) return null; const dx = this.at.x - x, dz = this.at.z - z, d = Math.hypot(dx, dz); return d < range && Math.abs(wrapAngle(Math.atan2(dx, dz) - yaw)) < 0.5 ? { x: this.at.x, y: 0.25, z: this.at.z } : null; }
  flying(l) {
    if (l.it !== this.it) return false; const S = this.S, m = l.h.mesh, b = this.box, end = () => { S.items.remove(l, true); };
    if (l.vy < 0 && l.y < 0.42 && Math.hypot(l.x - this.at.x, l.z - this.at.z) < K.r + 0.15) { end(); m.position.set(clamp(l.x, this.at.x - 0.5, this.at.x + 0.5), 0.33, clamp(l.z, this.at.z - 0.5, this.at.z + 0.5)); m.rotation.set(0, l.yaw, 0); this.kept = m; this._press('kit'); return true; }
    if (l.vy < 0 && l.y < 0.5 && l.x > b.x0 && l.x < b.x1 && l.z > b.z0 && l.z < b.z1 && !(this.u >= 1 && this._deck(l.x, l.z))) { end(); m.visible = false; S.fx.emit('dust', _v.set(l.x, 0.6, l.z), 16, { speed: 2.4, up: 3 }); S.audio.play('zsplash'); this.say(l.x, 1.7, l.z, l.x > b.x1 - 2 ? L('差一点！', 'So close!') : L('咕噜……再扔近不了', 'Glub. Too short.'), 'info', 1.2); return true; }
    if (l.y <= 0.02 && l.t > 0.2) { end(); S.fx.emit('dust', _v.set(l.x, 0.2, l.z), 8); S.audio.play('land'); this._gone(m); return true; }
    return false;
  }

  // ---------------------------------------------------------------- 压住、搭桥
  _press(how) {
    if (this.want) return; const S = this.S; this.want = 1; S.audio.play('zplate'); S.engine.shake(0.45); S.hitStop(0.05); S.fx.emit('star', _v.set(this.at.x, 0.6, this.at.z), 14, { speed: 3.4, up: 3 }); this.say(this.at.x, 1.9, this.at.z, L('压住了！', 'Got it!'), 'gold', 1.6); S.audio.play('zbridge', { delay: 0.15 }); if (how) this.pass(how);
  }
  _deck(x, z) { return Math.abs(z - this.zb) < this.br.w / 2 && x > this.box.x0 - 0.2 && x < this.box.x1 + 0.3; }
  _in(x, z) { const b = this.box; return x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1; }
  /** 泡沫里连点动作键：划两下 */
  press(t) { if (!this.wading || t) return false; if (this.boost > K.puff * 0.45) return true; this.boost = K.puff; const S = this.S; S.audio.play('zpaddle', { rate: 0.9 + S.rng() * 0.3 }); S.fx.emit('dust', _v.set(S.player.pos.x, 0.7, S.player.pos.z), 5, { speed: 1.8, up: 2 }); S.player.act('throw', 0.2); return true; }
  update(dt) {
    const S = this.S, P = S.player, p = P.pos, h = this.mine; this.pool.bob(S.t); if (h) { P.hug(h.mesh.position, 0.6); h.mesh.position.y += 0.05; h.mesh.rotation.set(0, P.yaw, 0); const grip = h.mesh.userData.grip; if (grip) h.mesh.translateY(grip.y).translateZ(grip.z); } // 小金砖往掌心收，脱手后仍绕砖心转
    if (this.want && this.u < 1) { this.u = Math.min(1, this.u + dt / K.bridge); this.br.set(smooth(this.u)); if (this.u >= 1) { S.engine.shake(0.2); S.audio.play('land'); } } this.prs += ((this.want ? 1 : 0) - this.prs) * Math.min(1, dt * 16); this.pl.press(this.prs); if (this.A.still) { if (this._deck(p.x, p.z)) p.y = ZERO.deck + 0.05; return; }
    const deck = this.u > 0.6 && this._deck(p.x, p.z), wade = !deck && this._in(p.x, p.z) && S.phase === 'play'; if (deck) p.y = ZERO.deck + 0.05;
    if (wade) {
      this.boost = Math.max(0, this.boost - dt); const v = FINALE.slow.pool * (this.boost > 0 ? K.paddle : 1), full = P.st.moveSpeed * S.mult.get('move') * P.speedMult(); P.slow = Math.min(1, v / Math.max(0.1, full)); P.lockRun('zpool'); p.y = -DEEP + Math.sin(S.t * 3) * 0.03; this.wet = 1; if ((this.tipT -= dt) <= 0) { this.tipT = 7; S.floatP(L('连点动作键，划两下', 'Tap Use to paddle'), 'info', 1.1); }
    } else if (this.wading) { P.freeRun('zpool'); if (p.x > this.box.x1 - 0.1) { S.audio.play('zsplash', { vol: 0.6 }); S.floatP(L('一身泡泡……', 'Soapy…'), 'info', 1.1); } }
    this.wading = wade; S.audio.loop('bubbles', wade ? 0.8 : 0); this.suds.visible = this.wet > 0.02 && !wade; if (!wade && this.wet > 0) this.wet = Math.max(0, this.wet - dt / 3.2); if (this.suds.visible) { this.suds.position.set(p.x, p.y + 0.55, p.z); this.suds.rotation.y = P.yaw; this.suds.scale.setScalar(0.35 + this.wet * 0.75); }
    for (const g of S.guards.list) { const w = g.state !== 'gone' && this._in(g.x, g.z) && !(this.u > 0.6 && this._deck(g.x, g.z)); if (w && !g.zwet) { g.zwet = g.speed; g.speed *= K.wet; } else if (!w && g.zwet) { g.speed = g.zwet; g.zwet = 0; } } // 保安踩进泡沫也一样慢
    if (!this.want && Math.hypot(p.x - this.at.x, p.z - this.at.z) < this.pl.r) this._press(this.done ? null : 'slow'); if (!this.done && this.on && p.x > this.box.x1 + 0.4) this.pass(this.want ? 'kit' : 'slow');
  }
  /** 王婶：掂两下，抡出去，扣住 */
  help(u, dt, H) {
    const S = this.S, m = this.pot; H.face(this.at, dt); if (u < 0.42) { H.act = 'heave'; m.visible = true; const a = H.yaw; m.position.set(H.x + Math.sin(a) * 0.55, 1.15 + Math.sin(u * 40) * 0.12, H.z + Math.cos(a) * 0.55); m.rotation.set(0.5, a, 0); if (!this.wind) { this.wind = true; S.audio.play('hammerup'); } return; }
    H.act = u < 0.6 ? 'throw' : 'cheer'; if (!this.shot) { this.shot = m.position.clone(); S.audio.play('whoosh'); } const k = clamp((u - 0.42) / 0.3, 0, 1); if (k < 1) { _w.set(this.at.x, 0.34, this.at.z); m.position.lerpVectors(this.shot, _w, k); m.position.y += Math.sin(k * Math.PI) * 3.2; m.rotation.set(k * 12.6, 0, k * 3); return; }
    if (!this.want) { m.position.set(this.at.x, 0.34 + 0.55, this.at.z); m.rotation.set(Math.PI, 0, 0.06); S.audio.play('zpot'); this._press('friend'); }
  }
  leave() { this.S.audio.loop('bubbles', 0); this.S.player.freeRun('zpool'); }
  dispose() { this.S.audio.loop('bubbles', 0); }
}
gate('plate', Plate);
