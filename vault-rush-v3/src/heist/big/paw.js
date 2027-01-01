// 大活六 · 右爪（联邦黄金储备库）：一米三高的金猫爪立在小板车上，拿根绳子拖着走。教：拖着大东西走，它还帮倒忙
// 一上路就响铃。它自己每隔几秒招一下手：先抬起来，掌心亮，地上亮一圈；再往回一勾，圈里的保安被勾过来趴下，散在地上的金条、钱袋归了板车，值班室的门也给勾开。抛键把它转个方向。
// 头一个扑上来的它一巴掌拍飞；后来的扒住板车，走回车边按一下全推下去。到车尾按住动作键绞上去。拖着走归 tow.js，数在 tune/story.js 的 BIG.paw
import * as THREE from 'three';
import { L } from '../../i18n.js';
import { FINALE } from '../../data/tune/story.js';
import { clamp, damp, dampAngle, easeOutBack, h, money } from '../../core/util.js';
import { catPart, beckon, PART_FORM } from '../../art/goldcat.js';
import { BigJob } from './base.js';
import { Tow } from './tow.js';
import './big.css';

const PI = Math.PI, DECK = 0.26, WALK = 3, DOCK = 2, SWEEP = 0.85, TURN = 0.4, OUT = 1.5, LAND = 2.05; // 板车面多高；绳子没绷直时人走多快；离车尾几米能绞；招一下从抬手到收回；转身要几秒；圈的圆心在车外多远；下地停在离门脸多远
const DOWN = new Set(['stun', 'gone', 'cling']), LOOTY = new Set(['gold', 'coin', 'cash', 'jewel', 'trophy']); // 勾不着的保安；吸得走的货
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), SEAT = [[-0.27, -0.36], [0.27, -0.36], [-0.3, 0.02], [0.3, 0.02], [-0.27, 0.36], [0.27, 0.36]];

export default class BigPaw extends BigJob {
  static part = 'paw'; static icon = 'winch'; static push = true; static own = true;
  make() {
    const S = this.S, B = this, q = this.spot;
    /** st：tongue 顺着舌头出来 | cart 在板车上（拖着、停着都是） | home */
    this.st = 'tongue'; this.sT = 0; this.wait = this.T.every * 0.7; this.beck = -1; this.did = false; this.face = 0; this.faceTo = 0; this.kT = 0; this.rock = 0; this.slapT = -1; this.riders = []; this.run0 = null; this.gold = 0; this.warned = {}; this.n = { hook: 0, loot: 0, slap: 0, cling: 0, shake: 0, nap: 0, scale: 0 };
    this.cart = catPart('paw', { cart: true }); this.cart.show(['cart']); this.paw = catPart('paw'); this.paw.root.position.y = DECK; this.box.add(this.cart.root, this.paw.root);
    this.tow = new Tow(S, { mesh: this.box, r: this.T.r, v: this.T.v, cling: this.T.cling, free: WALK, at: { x: q.x + q.dx * (0.45 + LAND), z: q.z + q.dz * (0.45 + LAND), yaw: q.yaw } }); this.tow.c.on = false; if (S.run.stats.jackSpeed > 1) this.tow.boost(FINALE.act2.jack, 'jack'); // 买过地牛的，板车底下多垫一副好轮子
    const g = new THREE.RingGeometry(this.T.reach - 0.14, this.T.reach, 40).rotateX(-PI / 2), f = new THREE.CircleGeometry(this.T.reach - 0.14, 40).rotateX(-PI / 2), m = (o) => new THREE.MeshBasicMaterial({ color: '#ffc845', transparent: true, opacity: o, depthWrite: false }); this.ring = new THREE.Mesh(g, m(0.9)); this.fill = new THREE.Mesh(f, m(0.2)); this.halo = new THREE.Group(); this.halo.add(this.ring, this.fill); this.halo.visible = false; this.halo.position.y = 0.05; S.scene.add(this.halo); S.warm.push(this.halo); S.rf.hide.push(this.halo);
    this.pick = S.interact.add({ x: 0, z: 0, y: 1.7, r: 1.5, pri: 0.5, kind: 'big', ic: 'winch', mode: 'tap', near: (x, z) => Math.max(0, Math.hypot(x - B.tow.x, z - B.tow.z) - B.T.r), ready: (t) => B._ready(t), down: () => B._take() });
  }
  hud() { this.chip = h('span.hh-chip.pips', { hidden: true }, h('b')); this.chip.title = L('板车上的货', 'Loot on the cart'); this.S.hud.slot('mid').append(this.chip); }
  out() { this.st = 'tongue'; this.sT = 0; }
  _ready(t) {
    if (this.st !== 'cart' || (this.phase !== 'out' && this.phase !== 'rest')) return 0; t.x = this.tow.x; t.z = this.tow.z; t.val = 0; t.busy = false; const g = this.tow.grips.length;
    if (g) { t.ic = 'push'; t.verb = L('把他们推下去', 'Shove them off'); t.touch = L('推开', 'Shove'); t.sub = L(`扒着 ${g} 个，车就慢`, `${g} hanging on. It drags`); return 1; }
    t.ic = 'winch'; t.verb = L('抓起绳子', 'Grab the rope'); t.touch = L('拉绳', 'Pull'); t.sub = this.rung ? '' : L('一拖就响铃，先想好路', 'Pulling it rings the bell. Plan your way'); if (!this.S.player.held) return 1; t.busy = true; t.sub = L('先把手空出来', 'Empty your hands first'); return 2;
  }
  _take() {
    const S = this.S; if (this.tow.grips.length) { this._shove(); return; } if (S.player.held) return; S.cancelBusy(); this.tow.grab(); this.shut = S.input.btn('throw').down; this.act0 = true; this.hands({ pose: 'pull', heft: 0 }); this.run0 ??= this.tow.run;
    if (!this.warned.rope) { this.warned.rope = true; S.ui.toast(L('慢慢拖。它招手的时候，圈里的人和金子都归它', 'Pull it slow. When it waves, the ring grabs guards and gold'), 'gold', 3600); }
  }

  // ---------------------------------------------------------------- 拖着走
  move(dt, mx, mz) {
    const S = this.S, P = S.player, T = this.tow, w = T.prog > 0 && S.input.btn('action').down && !T.busy; this.stroll(dt, w ? 0 : mx, w ? 0 : mz, Math.max(WALK, T.top + 0.2), 0.42); this._track(dt);
    if (this.run0 !== null && T.run - this.run0 > 0.4) this.bell('tow'); if (T.taut && T.sp > 0.3) S.player.faceYaw = undefined; return Math.hypot(P.vx, P.vz);
  }
  _track(dt) { this.tow.pull(dt, this.S.player); this.pos.set(this.tow.x, 0, this.tow.z); }
  /** 动作键：扒着人就推，到车尾就按住绞，别的时候松绳 */
  act() { const T = this.tow; if (T.grips.length) { if (!this._shove()) this.S.floatP(L('走回车边推开他们', 'Go back and shove them off'), 'info', 1); return; } if (T.nearRear(DOCK)) return; this.drop('put'); }
  _shove() { const n = this.tow.shake(); this.n.shake += n; return n; }
  keys() {
    const T = this.tow, g = T.grips.length, turn = [L('转个方向', 'Turn It'), 'combo'];
    return { action: g ? [L('推开', 'Shove'), 'push'] : T.nearRear(DOCK) ? [L('按住·绞上车', 'Hold: winch'), 'winch', T.busy] : [L('松绳子', 'Let Go'), 'gloves'], throw: turn };
  }
  hint() { return L('{throw} 让爪子转个方向', '{throw} turns the paw around'); }
  lay() { this.tow.drop(); this.act0 = false; }
  /** 头一个扑上来的，一巴掌拍飞；后来的扒住板车 */
  hit(g) {
    if (this.st !== 'cart') return false; const S = this.S, P = S.player; if (this.shield) {
      this.shield = 0; this.n.slap++; this.slapT = 0; const T = this.tow, l = Math.hypot(g.x - T.x, g.z - T.z) || 1, dx = (g.x - T.x) / l, dz = (g.z - T.z) / l; this.face = this.faceTo = this._to(Math.atan2(dx, dz)); S.guards.down(g, this.T.slap, 'ram', dx * 8, dz * 8, 5); P.inv = Math.max(P.inv, 1.4); this.wait = Math.max(this.wait, 1.5); this.beck = -1;
      S.audio.play('pawslap'); S.engine.shake(0.55); S.hitStop(0.12); S.fx.emit('star', _a.set(g.x, 1.4, g.z), 22, { speed: 4.6, up: 4 }); S.ui.floatAt(_b.set(g.x, 2.5, g.z), S.camera, L('啪——！', 'SMACK!'), 'good', 1.7); return true;
    }
    if (!this.tow.cling(g)) return false; this.n.cling++; P.inv = Math.max(P.inv, 0.7); if (!this.warned.grip) { this.warned.grip = true; S.ui.toast(L('扒车的越多越慢：走回去按一下，全推开', 'They slow the cart. Go back and shove them all off'), 'red', 3000); } return true;
  }
  drive(g) { return this.tow ? this.tow.hang(g) : null; }
  /** 世界里的朝向 → 相对板车的朝向 */
  _to(yaw) { return yaw - this.tow.yaw; }

  // ---------------------------------------------------------------- 招手
  /** 圈的圆心：掌心朝着的那边 */
  _spot(out) { const y = this.tow.yaw + this.faceTo; return out.set(this.tow.x + Math.sin(y) * OUT, 0, this.tow.z + Math.cos(y) * OUT); }
  /** 抛键：前后转个身。正抬着手也能转，圈跟着走 */
  _turn() { const S = this.S; this.faceTo = Math.abs(Math.cos(this.faceTo) - 1) < 0.5 ? PI : 0; S.audio.play('pawturn'); this.rock += 1.2; if (!this.warned.turn) { this.warned.turn = true; S.floatP(this.faceTo ? L('招后头的', 'Waving behind') : L('招前头的', 'Waving ahead'), 'info', 1); } }
  _wave(dt) {
    const S = this.S, T = this.T; if (this.beck < 0) { if ((this.wait -= dt) > 0) return; this.beck = 0; this.did = false; S.audio.play('pawtell'); if (!this.warned.wave) { this.warned.wave = true; S.floatP(L('它要招手了！', "It's about to wave!"), 'gold', 1.15); } }
    this.beck += dt; if (!this.did && this.beck >= T.tell) { this.did = true; this._hook(); } if (this.beck > T.tell + SWEEP) { this.beck = -1; this.wait = T.every - T.tell - SWEEP; }
  }
  /** 往回一勾：圈里有谁算谁 */
  _hook() {
    const S = this.S, T = this.T, K = this.tow; this._spot(_c); let n = 0; S.audio.play('pawgrab'); this.rock += 2.4; S.engine.shake(0.2); S.fx.emit('dust', _a.set(_c.x, 0.15, _c.z), 12, { speed: 2.4, up: 0.8 });
    for (const g of S.guards.list) { if (DOWN.has(g.state) || g.stun > 0 || Math.hypot(g.x - _c.x, g.z - _c.z) > T.reach) continue; if (g.state === 'sleep') { S.noise(2, '', g, 'paw'); this.n.nap++; continue; } const dx = K.x - g.x, dz = K.z - g.z, l = Math.hypot(dx, dz) || 1, v = Math.min(7, Math.max(0, l - 1.2) * 2.7); S.guards.down(g, T.down, 'ram', (dx / l) * v, (dz / l) * v, 2.4); n++; S.fx.emit('star', _a.set(g.x, 1.2, g.z), 9, { speed: 3, up: 3 }); S.ui.floatAt(_b.set(g.x, 2.3, g.z), S.camera, L('过来吧你！', 'Come here!'), 'good', 1.3); }
    if (n) { this.n.hook += n; S.hitStop(0.07); } let got = 0; for (const l of S.items.loose.slice()) { if (this.riders.length >= T.grab) break; if (!LOOTY.has(l.type) || l.y > 1 || l.gone || Math.hypot(l.x - _c.x, l.z - _c.z) > T.reach) continue; this._seat(l); got++; }
    if (got) { S.audio.play('gold'); S.ui.floatAt(_b.set(K.x, 2.2, K.z), S.camera, `+${money(this._worth(),true)}`, 'gold', 1.25); this._chipT(); S.hud.kick(this.chip, 'stamp'); }
    const R = S.api.rooms, d = R?.door?.(_c.x, _c.z, T.reach); if (d) { const id = this._room(R, d); if (id && !R.isOpen(id)) { R.open(id, 'paw'); S.noise(2, L('门被它招开了', 'It waved the door open'), _c, 'paw'); this.n.nap++; S.audio.play('pawturn', { rate: 0.7 }); S.ui.floatAt(_b.set(_c.x, 2.4, _c.z), S.camera, L('别招这扇！', 'Not that door!'), 'bad', 1.2); } }
  }
  /** 这扇门是哪间的 */
  _room(R, d) { return R.list.find((r) => r.doors?.includes(d))?.id ?? null; }
  /** 散货飞上板车，跟着走 */
  _seat(l) { const S = this.S, i = this.riders.length, r = { it: S.take.lock(l.item) || l.item, h: l.h, type: l.type, i, u: 0 }; S.items.remove(l, true); S.take.got(r.it); this.riders.push(r); this.n.loot++; S.items.launch(l.h, _a.set(l.x, l.y, l.z), (o) => this._at(r, o), { dur: 0.36 + i * 0.04, arc: 0.9, spin: 1, done: () => { r.u = 1; S.audio.play('pickup', { vol: 0.5, rate: 0.9 + i * 0.06 }); } }); }
  _at(r, o) { const [x, z] = SEAT[r.i % SEAT.length], y = this.tow.yaw, s = Math.sin(y), c = Math.cos(y); return o.set(this.tow.x + x * c + z * s, DECK + 0.08, this.tow.z - x * s + z * c); }
  _worth() { let v = 0; for (const r of this.riders) v += this.S.take.worth(r.it); return Math.round(v); }
  _chipT() { const n = this.riders.length; this.chip.hidden = !n; this.chip.lastChild.textContent = L(`车上 ${n} 件`, `${n} on the cart`); }

  // ---------------------------------------------------------------- 每帧
  tick(dt) {
    const S = this.S, K = this.tow, I = S.input; if (this.st === 'tongue') { const k = Math.min(1, (this.sT += dt / 1.05)); this._slide(k); if (k >= 1) { this.st = 'cart'; K.c.on = true; S.refreshPaths(); S.audio.play('towstuck', { rate: 1.2 }); S.engine.shake(0.25); S.puff(_a.set(K.x, 0, K.z), 8); } return; }
    if (this.phase !== 'move') this._track(dt); else {
      const t = I.btn('throw'); if (!t.down) this.shut = false; if (t.pressed && !this.shut) this._turn(); if (!I.btn('action').down) this.act0 = false;
      const hold = I.btn('action').down && !this.act0 && K.nearRear(DOCK), was = K.prog, k = K.winch(dt, hold, this.T.haul); if (hold && K.busy && (this.nag = (this.nag || 0) - dt) <= 0) { this.nag = 1.2; S.floatP(K.grips.length ? L('先把扒车的推下去', 'Shove them off first') : L('有人盯着，绞不动', 'Guards too close to winch'), 'bad', 1); } if (k > 0 && was === 0) S.floatP(L('按住别松！', 'Keep holding!'), 'gold', 1); if (k >= 1) { this.home(); return; }
    }
    this._wave(dt); this._scale(); this._feel(dt);
  }
  /** 三档的黄金地秤：它压上去就叫，多喊来一个保安。秤自己只认人和巨像，这里替它踩 */
  _scale() { const w = (this.sc ??= this.S.mods.list.find((m) => m.dials && m.racks) || false); if (!w || w.off) return; for (const p of w.list) { const on = this.tow.x > p.x0 && this.tow.x < p.x1 && this.tow.z > p.z0 && this.tow.z < p.z1; if (on && !p.paw && p.armed) { this.n.scale++; w._ring(p); } p.paw = on; } }
  /** 样子：手抬起、勾下、转身、拍人，圈和掌心的光 */
  _feel(dt) {
    const S = this.S, T = this.T, K = this.tow, tell = this.beck >= 0 && this.beck < T.tell ? this.beck / T.tell : 0, sw = this.beck >= T.tell ? (this.beck - T.tell) / SWEEP : -1; this.face = dampAngle(this.face, this.faceTo, 3 / TURN, dt); this.rock *= Math.exp(-5 * dt); this.rk = (this.rk || 0) + dt * 17;
    let u = tell ? -0.3 * Math.min(1, tell * 1.6) + Math.sin(tell * 26) * 0.03 * tell : sw >= 0 ? beckon(0.3 + 0.7 * Math.min(1, sw)) : 0, lean = tell ? -0.1 * tell : sw >= 0 ? 0.16 * Math.max(0, u) : 0; if (this.slapT >= 0) { this.slapT += dt / 0.55; const t = this.slapT; u = t < 0.25 ? 1.15 * (t / 0.25) : 1.15 * (1 - Math.min(1, (t - 0.25) / 0.75)); lean = u * 0.3; if (t >= 1) this.slapT = -1; }
    this.paw.curl(clamp(u, -0.3, 1.15)); this.paw.root.rotation.set(lean, this.face, Math.sin(this.rk) * 0.05 * this.rock); this.glow = damp(this.glow || 0, tell ? 1.4 + tell * 2.2 : sw >= 0 && sw < 0.4 ? 3.4 : 0.5, 12, dt); this.paw.light('paw', this.glow);
    const on = tell > 0 || (sw >= 0 && sw < 0.32); if (this.halo.visible !== on) this.halo.visible = on; if (on) { this._spot(_a); this.halo.position.x = _a.x; this.halo.position.z = _a.z; const k = sw >= 0 ? Math.max(0.12, 1 - sw * 2.6) : easeOutBack(Math.min(1, tell * 3)); this.halo.scale.setScalar(Math.max(0.05, k)); this.ring.material.opacity = 0.6 + 0.35 * Math.sin(S.t * 18); this.fill.material.opacity = 0.12 + 0.24 * (sw >= 0 ? 1 : tell); }
    for (const r of this.riders) if (r.u) { this._at(r, _a); S.items.place(r.h, _a.x, _a.y, _a.z, K.yaw + r.i, 0, 0, 0.85); }
  }
  /** 连板车一起从嘴里滑出来，下地颠一下 */
  _slide(k) {
    const q = this.spot, K = this.tow, u = Math.min(1, k / 0.62), v = Math.max(0, (k - 0.62) / 0.38), e = u * u * (3 - 2 * u); this.door.along(0.12 + 0.86 * e, _b); const s = 0.42 + 0.58 * easeOutBack(e), z = _b.z + (0.45 + LAND - _b.z) * v * (2 - v), y = Math.max(0.02, _b.y * (1 - v * v)); K.x = q.x + q.dx * z; K.z = q.z + q.dz * z; K.yaw = q.yaw; K.c.x = K.x; K.c.z = K.z; this.pos.set(K.x, 0, K.z);
    this.box.position.set(K.x, y, K.z); this.box.rotation.set(0.12 * (1 - v) * e, q.yaw, 0); this.box.scale.setScalar(k >= 1 ? 1 : s);
  }
  pose() { this._slide(0); }
  goal() { if (this.phase === 'move' && this.tow.grips.length) return { x: this.tow.x, z: this.tow.z, y: 1.8, ic: 'push' }; return super.goal(); }
  tail(x = this.tow?.x ?? this.pos.x, z = this.tow?.z ?? this.pos.z) { return super.tail(x, z); }
  home() {
    if (this.phase === 'home') return; const S = this.S, L0 = this.riders.splice(0); this.st = 'home'; this.halo.visible = false; this.beck = -1; this.tow.stow(); this.paw.curl(0); this.paw.light('paw', 1); this.paw.root.rotation.set(0, 0, 0); S.player.busy = S.player.busy?.lock ? S.player.busy : null; let v = 0, full = false;
    for (const r of L0) { this._at(r, _a); const q = S.van.load(r.it, { from: _a, h: r.h, dur: 0.4 + r.i * 0.06, arc: 1, spin: 1 }); if (q) v += q.net; else { full = true; S.items.drop(r.it, _a.x, 0.3, _a.z, 0, 1.4, 1.2, { h: r.h }); } } if (v) S.floatV(`+${money(Math.round(v),true)}`, 'gold', 1.3); if (full) S.refuse(); this.chip.hidden = true; super.home();
  }
  /** 板车留在地上，只有爪子绑上去 */
  roof() { const R = PART_FORM.paw.roof; this.cart.root.visible = false; this.box.scale.setScalar(1); this.paw.root.position.set(0, R.y, 0); this.paw.root.rotation.set(0, R.ry, 0); }
  leave() { super.leave(); this.tow?.stow(); this.halo.visible = false; }
  dispose() { super.dispose(); this.tow?.dispose(); this.cart?.dispose(); this.paw?.dispose(); this.chip?.remove(); if (this.halo) { this.halo.removeFromParent(); for (const o of [this.ring, this.fill]) { o.geometry.dispose(); o.material.dispose(); } } }
}
