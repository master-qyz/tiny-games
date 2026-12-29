// 拖猫这一路：套绳子、拖着走、保安扒车和推开、街坊在后头帮着推、绞上平板拖车、躺平绑好。Haul 是第二幕和全街演习（drill.js）共用的那部分；GoldHaul 是第二幕自己的：铃、员工小门、保安怎么来怎么走、金猫招手。
// 绳子和板车怎么走归 big/tow.js，这里只管什么时候抓、什么时候松、什么算到了。
//   st：idle 还没认出哪只 → ready 认出来了，绳子还没套 → haul 套上了（拉着、停着都算）→ load 正往拖车上绞（松手停在那儿，不倒退）→ tied 躺平绑好，收场
// 规矩：三个保安里两个只认猫，跑来抱猫脚；另一个专抓人，抓过你一回以后也去抱猫。拉着绳子的时候他扑过来也只算抱猫。推开一回喘几秒，推开两回的不干了，自己走人。
import * as THREE from 'three';
import { FINALE } from '../../data/tune/story.js';
import { L } from '../../i18n.js';
import { clamp, damp, dampAngle, easeOutBack, h, smooth } from '../../core/util.js';
import { Folk } from '../../street/people/folk.js';
import { box, cachedMesh, tube } from '../../art/kit.js';
import { beckon } from '../../art/goldcat.js';
import { flatbed, notForSale, ZERO } from '../../art/zeroSet.js';
import { icon } from '../../ui/icons.js';
import { moveAgent } from '../guards.js';
import { Tow } from '../big/tow.js';
import { part } from './base.js';

/** 手感数。平衡归 tune/story.js 的 FINALE.act2，这里只补那边还没写的（需求单 6B-1） */
export const K = { tie: 0.8, walk: 3, near: 2.6, hugs: 3, tired: 2, reach: 3, tell: 0.7, down: 2.5, nag: 1.3, pant: 3.6, ...FINALE.haul, ...FINALE.act2 }; // 套绳子按几秒；绳子没绷直时人走多快；离坡脚几米能绞；每几个保安里有一个专抓人；推开几回就不干了；猫招手管多远、提前多久抬手、摔几秒；同一句话隔几秒再说；推开一回喘几秒
const PI = Math.PI, DECK = ZERO.bed[2], BED = ZERO.bed[1], RAMP = 1.17, SWEEP = 0.85, TIED = 3.6, STRAP = [[-1.35, 1.72, 0.8], [-0.62, 1.98, 1.02], [0.1, 2.2, 1.12], [0.72, 2.32, 1.16]]; // 尾板放下来伸出去多远；招手往回勾几秒；躺平到收场几秒；四道绑带：前后在哪、多高、半宽
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _o = { x: 0, z: 0 }, RUN = { action: 'none', lean: 0.18 }, PANT = { action: 'none', lean: 0.5 };

/** 一道绑带：从左边板沿翻过猫肚皮到右边板沿 */
const strap = (i) => { const [, y, w] = STRAP[i]; return cachedMesh('zero:strap' + i, (k) => { k.add(tube([[-1.18, DECK, 0], [-w, y * 0.72, 0], [-w * 0.55, y, 0], [0, y + 0.06, 0], [w * 0.55, y, 0], [w, y * 0.72, 0], [1.18, DECK, 0]], 0.05, 22, 6), i % 2 ? '#ffc23d' : '#d2362a', 'fabric', { ao: 0 }); k.add(box(0.2, 0.14, 0.16, 0.03), '#6e6a66', 'metal', { x: w * 0.55, y: y + 0.03, ao: 0 }); }); };
/** 员工小门：一米宽的铁门嵌在墙上，正面 +Z，门板绕左边开 */
export function staffDoor() {
  const root = new THREE.Group(), leaf = new THREE.Group(); root.name = 'staffdoor'; leaf.position.set(-0.5, 0, 0.06);
  const frame = cachedMesh('zero:staffframe', (k) => { k.both((q, s) => q.add(box(0.14, 2.1, 0.2, 0.03), '#d9a441', 'brass', { x: s * 0.58, y: 1.05 })); k.add(box(1.3, 0.16, 0.22, 0.03), '#d9a441', 'brass', { y: 2.14 }); k.add(box(1.04, 2.04, 0.02, 0), '#1c1512', 'matte', { y: 1.02, z: -0.06 }); });
  leaf.add(cachedMesh('zero:staffleaf', (k) => { k.add(box(1, 2, 0.08, 0.02), '#2f6f6a', 'paint', { x: 0.5, y: 1.01 }); k.add(box(0.42, 0.42, 0.1, 0.02), '#ffe3a0', 'glow', { x: 0.5, y: 1.5 }); k.add(box(0.8, 0.12, 0.1, 0.01), '#9fb0b8', 'metal', { x: 0.5, y: 0.2 }); k.add(box(0.08, 0.2, 0.16, 0.02), '#ffc23d', 'brass', { x: 0.88, y: 1.02 }); })); root.add(frame, leaf); return { root, leaf };
}
/** 猫脖子上那块“非卖品”，挂在铃铛外头，不然铃铛正好挡住中间那个字 */
export function neckSign(cat, y = 1.38, z = 1.8, s = 1.35) { const g = new THREE.Group(), w = notForSale(); w.scale.setScalar(s); g.add(w, cachedMesh('zero:signrope', (k) => { for (const q of [1, -1]) k.add(tube([[q * 0.4, 0.18, 0], [q * 0.5, 0.42, -0.3], [q * 0.56, 0.62, -0.95]], 0.022, 6, 5), '#c8302a', 'fabric', { ao: 0 }); })); g.position.set(0, y, z); g.rotation.x = -0.24; cat.root.add(g); return g; }
/** 这一幕里拖猫的那一份：四道关和机器人都从这儿找它 */
export const haulOf = (A) => A.parts.find((p) => p instanceof Haul);
/** 腾得出手吗：空着，或者拉着绳子（一动手绳子自己就松了） */
export const hands = (S) => !S.player.held || S.player.held.kind === 'tow';

export class Haul {
  constructor(S, A) {
    Object.assign(this, { S, A, st: 'idle', t: 0, prog: 0, tie: 0, tow: null, cat: null, box: null, men: [], nagT: 0, far: 0, said: {}, n: { cling: 0, shake: 0, wave: 0, hook: 0, quit: 0, drop: 0 } });
    const H = this; A.card = function () { const c = H.card(); this.said = this.gate ? this.way(this.gate.id) : 'cat'; if (c) S.hud.tut(c); else Object.getPrototypeOf(this).card.call(this); }; // 套绳子、上车这两步不是关口，步骤卡归这里写
  }
  // —— 子类改：几道门、几步、说什么
  /** 从里到外要穿过的门洞 [{x,z}]；最后到坡脚 */
  get way() { return []; }
  card() { return null; }
  onTie() {} onHome() {} onShove() {}

  /** 猫坐上板车（build 里叫：以后不许再新建材质）。box 是猫和板车那一组 */
  seat({ cat, box: mesh, x, z, yaw = 0, v = K.v }) { const S = this.S; this.cat = cat; this.box = mesh; this.tow = new Tow(S, { mesh, r: ZERO.dolly, v, at: { x, z, yaw }, heavy: true, ring: { y: 0.24, z: ZERO.dolly + 0.16 }, cling: K.cling, free: K.walk }); }
  build() { this._bed(); this._target(); }
  /** 平板拖车停在车尾那儿，面包车往前挪出一截，尾板放下来 */
  _bed() {
    const S = this.S, V = S.grid.van, b = (this.bed = flatbed()), van = S.van.root; this.x = V.x; this.zr = V.rear - 0.1; this.zb = this.zr - BED / 2; b.root.position.set(V.x, 0, this.zb); b.root.rotation.y = PI; b.tail(1); S.scene.add(b.root); const off = V.rear - (this.zb - b.hitch.position.z); van.position.z -= off;
    S.grid.solidBox(V.x - 1.06, V.rear - off - 5, V.x + 1.06, V.rear - off, { tag: 'van', h: 2.3 }); this.wall = S.grid.solids.find((s) => s.tag === 'van'); this.dock = { x: V.x, z: this.zr + RAMP + 0.95 };
    this.lie = new THREE.Group(); b.root.add(this.lie); this.straps = STRAP.map(([z], i) => { const m = strap(i); m.position.z = z; m.visible = false; b.root.add(m); S.warm.push(m); return m; });
  }
  start() { this.hud(); }
  hud() {
    const S = this.S, t = h('b.num'), el = h('span.hh-chip', icon('winch'), t); let w = '', k = 0; S.clockTalk = false; S.hud.replaceClock(el, (dt) => { if ((k -= dt) > 0) return; k = 0.2; const s = this.chip(); if (s !== w) t.textContent = w = s; }); // 这一趟不看钟，看还剩多少路
  }
  chip() { return this.st === 'load' || this.st === 'tied' ? L('拖猫上车', 'Load It Up') : L(`离拖车 ${Math.ceil(this.left())} 米`, `${Math.ceil(this.left())} m to go`); }
  /** 猫离坡脚还有几米：照着门洞一段段量 */
  left() { const T = this.tow, W = this.way, i0 = this.room(T.z); let d = 0, a = T; for (let i = i0; i < W.length; i++) { d += Math.hypot(W[i].x - a.x, W[i].z - a.z); a = W[i]; } return d + Math.hypot(this.dock.x - a.x, this.dock.z - a.z); }
  /** 第几间（0 是最里面）：过了第几道门洞 */
  room(z) { const W = this.way; let i = 0; while (i < W.length && z < W[i].z) i++; return i; }

  // ---------------------------------------------------------------- 绳子
  _target() {
    const S = this.S, H = this; this.tgt = S.interact.add({ x: 0, z: 0, y: 2, r: 1.7, pri: 0.7, kind: 'zrope', ic: 'winch', near: (x, z) => H._near(x, z), ready: (t) => H._ready(t), down: (t) => { if (t.job === 'shove') H.shove(); else if (t.job === 'grab') H.grab(); }, hold: (t, dt) => { if (t.job === 'tie') H._tie(t, dt); else if (t.job === 'winch') H._winch(t, dt); }, up: (t) => { t.prog = H.st === 'ready' ? (H.tie = 0) : t.prog; H.S.audio.loop('winch', 0); H.reel = false; } });
  }
  /** 猫到坡脚了，能绞了：前头的关都过了，板车就在跟前 */
  get docked() { const T = this.tow; return this.st === 'load' || (this.st === 'haul' && !this.A.gate && Math.hypot(T.x - this.dock.x, T.z - this.dock.z) < K.near); }
  _near(x, z) { const T = this.tow; if (!T) return 99; const d = Math.max(0, Math.hypot(x - T.x, z - T.z) - T.r); return this.docked && !T.grips.length ? Math.min(d, Math.hypot(x - this.x, z - clamp(z, this.zb, this.dock.z + 1)) * 0.6) : d; }
  _ready(t) {
    const T = this.tow, P = this.S.player, g = T.grips.length; if (this.A.still || this.st === 'idle' || this.st === 'tied') return 0; t.x = T.x; t.z = T.z; t.val = 0; t.sub = ''; t.prog = 0; t.busy = false; t.mode = 'tap'; t.ic = 'winch';
    if (g) { t.job = 'shove'; t.ic = 'push'; t.verb = L('把他们推下去', 'Shove them off'); t.touch = L('推开', 'Shove'); t.sub = L(`扒着 ${g} 个，拖不快`, `${g} hanging on`); return 1; }
    if (this.docked) { t.job = 'winch'; t.mode = 'hold'; t.verb = L('绞上拖车', 'Winch it up'); t.touch = L('绞上车', 'Winch'); t.prog = this.prog; return P.held && !T.on ? 2 : 1; }
    if (T.on) return 0; if (this.st === 'ready') { t.job = 'tie'; t.mode = 'hold'; t.verb = L('套上绳子', 'Tie the rope'); t.touch = L('套上', 'Tie'); t.prog = this.tie; } else { t.job = 'grab'; t.verb = L('抓起绳子', 'Grab the rope'); t.touch = L('拉绳', 'Pull'); } return P.held ? 0 : 1;
  }
  _tie(t, dt) { const S = this.S; S.player.act('grab', 0.1); t.prog = this.tie = Math.min(1, this.tie + (dt * S.mult.get('act')) / K.tie); if (this.tie < 1) return; this.st = 'haul'; S.audio.play('zrope'); this.grab(); this.onTie(); this.A.card(); }
  grab() { const S = this.S, H = this, T = this.tow; if (T.on || S.player.held) return; S.cancelBusy(); T.grab(); S.player.held = T.held({ get name() { return H.name(); }, drive: (dt, mx, mz) => { T.free = Math.max(K.walk, T.top + 0.2); return T.walk(dt, mx, mz); } }); this.hold0 = true; }
  name() { return L('拖猫的绳子', 'The tow rope'); }
  /** 松手，猫停在原地 */
  let(quiet = false) { const T = this.tow; if (!T?.on) return; T.drop(); this.n.drop++; if (!quiet && !this.said.let) { this.said.let = true; this.S.floatP(L('猫停在这儿等你', 'The cat waits here'), 'info', 1); } }
  /** 推开扒车的。站远了提醒走回来 */
  shove() { const T = this.tow, k = T.shake(1.9); if (k) { this.n.shake += k; this.S.audio.play('zshove'); this.cat.kick(1.2); this.onShove(k); } else this.nag(L('走回车边再推', 'Walk back to the cart first')); return k; }
  nag(text, kind = 'info') { if (this.nagT > 0) return; this.nagT = K.nag; this.S.floatP(text, kind, 1.05); }

  // ---------------------------------------------------------------- 键
  /** 拉着绳子的时候：跟前有要按的就让它按（推铁块、搬椅子之前会先松手），没有就是推人，再没有就是松绳 */
  press(t) { const T = this.tow; if (!T?.on) return false; if (t && !t.dim) { if (t !== this.tgt) this.let(true); return false; } if (T.grips.length) { this.shove(); return true; } this.let(); return true; }
  label(n) { const T = this.tow; if (n !== 'action' || !T?.on) return null; const c = this.S.interact.cur; if (c && !c.dim) return null; return T.grips.length ? { text: L('推开', 'Shove'), ic: 'push' } : { text: L('松绳子', 'Let Go'), ic: 'gloves' }; }
  /** 车尾那一格今晚不收货，也不许扑上车先走 */
  dock() { return !this.A.still; }
  prompt(t) { if (t.kind === 'leap') t.rd = 0; }
  clock() { return true; }

  // ---------------------------------------------------------------- 保安扒车
  caught(g) { const T = this.tow; if (!T || !(T.on || this.st === 'load') || !this.cling(g)) return false; this.S.player.inv = Math.max(this.S.player.inv, 0.7); return true; }
  cling(g) { const T = this.tow; if (T.gone || !T.cling(g)) return false; g.rode = true; this.n.cling++; this.S.audio.play('zcling'); this.cat.kick(0.8); if (!this.said.cling) { this.said.cling = true; this.S.ui.toast(L('有人抱住猫脚，越拖越慢。走回车边推开', "They're hugging its feet. Walk back and shove them off"), 'red', 3400); } return true; }
  drive(g) { return g.state === 'cling' && this.tow ? this.tow.hang(g) : null; }

  // ---------------------------------------------------------------- 街坊在后头推
  /** 多一位推车的。m 现成的人（刚帮完一关的店主），不给就造一个 */
  join(who, x, z, { m = null, k = K.friend, line = null } = {}) { const S = this.S; if (!m) { m = Folk.make(who); S.scene.add(m.root); } const q = { who, m, x, z, yaw: PI, i: this.men.length, on: false, k, sp: 0, talk: 0 }; this.men.push(q); if (line) this.speak(q, line); return q; }
  speak(q, text, kind = 'gold', size = 1.4) { q.m.root.updateMatrixWorld(true); this.S.ui.floatAt(q.m.head(_a).setY(q.m.height + 0.55), this.S.camera, text, kind, size); q.talk = 1.6; }
  _men(dt) {
    const S = this.S, T = this.tow, roll = T.sp > 0.25; for (const q of this.men) {
      if (q.hide) continue; const ride = this.st === 'load' || this.st === 'tied', a = T.yaw + PI + [0, 0.62, -0.62, 1.2, -1.2, 1.75, -1.75][q.i % 7], r = T.r + 0.52, tx = ride ? this.x + (q.i % 2 ? 1 : -1) * (1.9 + (q.i >> 1) * 0.5) : T.x + Math.sin(a) * r, tz = ride ? this.zr + 0.6 - (q.i >> 1) * 1.1 : T.z + Math.cos(a) * r, dx = tx - q.x, dz = tz - q.z, d = Math.hypot(dx, dz), v = Math.min(d / Math.max(dt, 1e-3), d > 1.2 ? 6 : Math.max(T.sp * 1.3, 2.4)); if (d > 0.02) { q.x += (dx / d) * v * dt; q.z += (dz / d) * v * dt; } q.sp = damp(q.sp, d > 0.05 ? v : 0, 12, dt);
      const at = d < 0.5; if (at !== q.on && !ride) { q.on = at; if (at) { T.boost(q.k, 'folk:' + q.who); if (!q.met) { q.met = true; S.audio.play('towgrip', { rate: 1.3 }); S.fx.emit('dust', _a.set(q.x, 0.2, q.z), 6, { speed: 1.6 }); } } } q.talk = Math.max(0, q.talk - dt);
      q.yaw = dampAngle(q.yaw, at || ride ? Math.atan2((ride ? this.x : T.x) - q.x, (ride ? this.zb : T.z) - q.z) : Math.atan2(dx, dz), 12, dt); q.m.root.position.set(q.x, 0, q.z); q.m.root.rotation.y = q.yaw; q.m.animate(dt, { speed: at && !roll ? 0 : q.sp, act: ride ? 'cheer' : at ? (roll ? 'shove' : 'idle') : null, talk: q.talk > 0.2 ? 0.8 : 0 });
    }
  }

  // ---------------------------------------------------------------- 上平板拖车
  /** 绞上去走的那条路：先拽到坡脚，上坡，再到板面正中。k 0–1 → 位置写进 out，返回翘多少 */
  _ride(k, out) {
    const f = this.from, D = this.dock, lip = this.zr - 0.55, end = this.zb + 0.4; if (k < 0.3) { const u = smooth(k / 0.3); out.set(f.x + (D.x - f.x) * u, 0, f.z + (D.z - f.z) * u); return 0; }
    if (k < 0.66) { const u = (k - 0.3) / 0.36; out.set(D.x, u * DECK, D.z + (lip - D.z) * u); return 0.3 * Math.sin(u * PI); } const u = (k - 0.66) / 0.34; out.set(D.x, DECK, lip + (end - lip) * u); return 0;
  }
  _winch(t, dt) {
    const S = this.S, T = this.tow; if (this.st === 'haul') { this.let(true); this.st = 'load'; this.from = { x: T.x, z: T.z, yaw: T.yaw }; S.floatP(L('按住别松', 'Keep holding'), 'gold', 1.05); this.A.card(); }
    S.player.act('reel', 0.12); this.reel = true; const was = this.prog; this.prog = Math.min(1, was + (dt * S.mult.get('act')) / K.haul); if (Math.floor(this.prog * 14) > Math.floor(was * 14)) S.audio.play('ratchet', { rate: 0.9 + this.prog * 0.4 }); S.audio.loop('winch', this.prog < 1 ? 0.8 : 0, { rate: 0.9 + this.prog * 0.5 }); this.bed.reel(this.prog * 26); t.prog = this.prog; if (this.prog >= 1) this._home();
  }
  /** 板车不归绳子管了：照进度摆在坡上 */
  _place(k) { const T = this.tow, rx = this._ride(k, _a); T.x = T.c.x = _a.x; T.z = T.c.z = _a.z; T.yaw = dampAngle(T.yaw, PI, 5, 1 / 60); this.box.position.copy(_a); this.box.rotation.set(rx, T.yaw, 0); }
  _pull(dt) { const T = this.tow, w = this.wall, on = w.on; if (this.st === 'load') w.on = false; T.pull(dt, this.S.player); w.on = on; if (this.st === 'load') this._place(this.prog); }
  /** 上来了：没有失手了。猫挪到拖车上慢慢躺平 */
  _home() {
    const S = this.S, T = this.tow, c = this.cat.root; this.st = 'tied'; this.t = 0; S.audio.loop('winch', 0); this._place(1); T.stow(); S.interact.remove(this.tgt); this.seatY = c.position.y; this.lie.add(c); c.position.set(0, 0, 0); this.lie.position.set(0, DECK + this.seatY, -0.4); this.A.clear(1e9); S.audio.play('towstuck', { rate: 1.1 }); S.engine.shake(0.3); this.onHome();
  }
  /** 躺平 0.9 秒 → 四道绑带 → 灯一齐亮，说一句 → 换幕 */
  _tied(dt) {
    const S = this.S, t = this.t, u = smooth(clamp(t / 0.9, 0, 1)), q = this.lay, y0 = DECK + this.seatY; this.lie.rotation.x = -(PI / 2 + 0.13) * u; this.lie.scale.setScalar(1 + (q.s - 1) * u); this.lie.position.set(0, y0 + (q.y - y0) * u + Math.sin(u * PI) * 0.5, -0.4 + (q.z + 0.4) * u); if (u > 0.6 && !this.said.lie) { this.said.lie = true; this.cat.blink?.(true); S.audio.play('towstuck', { rate: 0.8 }); S.engine.shake(0.35); S.fx.emit('dust', _a.set(this.x, 0.7, this.zb), 16, { speed: 2.6 }); }
    this._ride(1 - 0.72 * smooth(clamp((t - 0.35) / 0.9, 0, 1)), _a); if (t > 0.35) { this.box.position.copy(_a); this.box.position.z += 0.6 * clamp((t - 0.35) / 0.9, 0, 1); } // 板车自己滑回坡下
    for (let i = 0; i < 4; i++) { const k = clamp((t - 0.95 - i * 0.28) / 0.22, 0, 1), m = this.straps[i]; if (k > 0 && !m.visible) { m.visible = true; S.audio.play('zstrap', { rate: 0.94 + i * 0.05 }); } if (k > 0) m.scale.set(1, q.k * (1 + (1 - easeOutBack(k)) * 0.8), 1); }
    if (t > 2.15 && !this.said.on) { this.said.on = true; this.bed.tail(0); S.audio.play('catbell'); S.light.burst(this.x, this.zr + 2.6, 1, 9, 9, 1.1, '#ffd890', 2.2); S.fx.emit('star', _a.set(this.x, 2.4, this.zb), 26, { speed: 4.6, up: 4 }); S.fx.emit('confetti', _a.set(this.x, 2.6, this.zb), 30, { speed: 4, up: 4 }); S.ui.banner(L('坐稳了', 'Hold on tight.'), this.bye(), 'gold', 2200); this.cat.light('gold', 0.9); this.cat.light('paw', 1.2); }
    this._aside(dt); if (t > 2.15) this.cat.wave(clamp((t - 2.3) / 1.1, 0, 1)); if (t > TIED && !this.over) { this.over = true; S._finalize(true, 'act'); S._end(); }
  }
  /** 躺平的时候人从坡脚绕到拖车边上：先往旁边让，再往前走到猫跟前。镜头跟着人，整只猫就进画面了 */
  _aside(dt) {
    const S = this.S, P = S.player, p = P.pos, s = (this.sd ||= p.x < this.x ? -1 : 1), x = this.x + s * 2.35, z = this.zb + 0.4, out = Math.abs(p.x - this.x) > 1.6, dx = x - p.x, dz = out ? z - p.z : 0, d = Math.hypot(dx, dz), v = Math.min(5, d / Math.max(dt, 1e-3)); if (d > 0.04) { P.vx = (dx / d) * v; P.vz = (dz / d) * v; p.x += P.vx * dt; p.z += P.vz * dt; P.yaw = dampAngle(P.yaw, Math.atan2(dx, dz), 12, dt); } else { P.vx = P.vz = 0; P.yaw = dampAngle(P.yaw, Math.atan2(this.x - p.x, -0.6), 10, dt); }
  }
  bye() { return ''; }
  /** 躺下以后摆在哪（拖车自己的坐标）、缩到几成；k 绑带高矮。第三幕的金猫也是这么躺的（escape/mods/big/catpaw.js） */
  get lay() { return { y: 1.62, z: 1.05, s: 0.74, k: 1 }; }

  // ---------------------------------------------------------------- 每帧
  /** 金箭头：先套绳子；松着手就指猫；拖着就指下一个门洞，最后指坡脚 */
  goal() { const T = this.tow, W = this.way; if (!T || this.st === 'idle' || this.st === 'tied') return null; if (this.st === 'load' || this.st === 'ready' || !T.on || T.grips.length) return this._cart(); const i = this.room(T.z); return i < W.length ? { x: W[i].x, z: W[i].z, y: 1.8, ic: 'winch' } : { x: this.dock.x, z: this.dock.z, y: 2, ic: 'winch' }; }
  _cart() { const T = this.tow; return { x: T.x, z: T.z, y: 3.6, ic: T.grips.length ? 'push' : 'winch' }; }
  /** 第 n 间的关口问：先去哪？猫还没跟上来就先回去接它；人还隔着门就指门。都不是返回 null */
  lead(n) { const T = this.tow, W = this.way, p = this.room(this.S.player.pos.z); if (this.st === 'ready') return this._cart(); if (this.st === 'haul' && !T.on && this.room(T.z) < n) return this._cart(); return p < n && W[p] ? { x: W[p].x, z: W[p].z, y: 1.8, ic: 'winch' } : null; }
  update(dt) {
    const S = this.S, T = this.tow; if (!T) return; this.nagT = Math.max(0, this.nagT - dt); if (this.st === 'tied') this._tied(dt); else if (!T.on || this.st === 'load') this._pull(dt); S.audio.loop('towrope', T.on && T.taut ? clamp(T.sp / 2.4, 0, 1) * 0.8 : 0, { rate: 0.85 + T.sp * 0.12 }); this._men(dt); this.cat.tick(dt); if (T.sp > 0.6 && Math.abs(Math.sin(T.run * 3.1)) > 0.985) this.cat.kick(0.25);
  }
  leave() { const A = this.S.audio; for (const n of ['towrope', 'winch', 'towroll']) A.loop(n, 0); }
  dispose() { this.leave(); this.tow?.dispose(); this.cat?.dispose(); for (const q of this.men) q.m.dispose(); }
}

// ================================================================ 第二幕
const FRONT = [10, 5], GATEWAY = [[15.5, 20], [3.5, 15], [9.5, 11], FRONT], LINGER = 5, HATCH = [{ at: [19.5, 22.6], n: [-1, 0] }, { at: [19.5, 18], n: [-1, 0] }, { at: [12.7, 11.5], n: [0, 1] }], DOWN = new Set(['stun', 'gone', 'cling', 'march', 'line', 'flee', 'quit', 'enter']);
const BYE = [['一个月才给多少啊', "They don't pay me enough"], ['我请个病假', "I'm calling in sick"], ['这猫谁爱看谁看', 'Watch your own cat']], PUSH = [['wang', '来，搭把手', "Here, I'll push"], ['sun', '慢点推，别闪了腰', 'Easy now. Mind your back'], ['chen', '推哪儿？', 'Push what?']];

export class GoldHaul extends Haul {
  constructor(S, A) { super(S, A); this.waveT = K.wave * 0.75; this.beck = -1; this.seq = 0; this.fT = 0; this.quits = []; this.W = null; }
  get way() { return (this.W ||= GATEWAY.map(([x, z]) => ({ x: this.S.grid.X(x), z: this.S.grid.Z(z) }))); }
  build() {
    super.build(); const S = this.S, G = S.grid, E = S.level.entries; this.front = E.splice(0); this.doors = HATCH.map(({ at, n }, i) => { const d = staffDoor(), x = G.X(at[0]) + (n[0] ? -n[0] * 1 : 0), z = G.Z(at[1]) + (n[1] ? -n[1] * 1 : 0); d.root.position.set(x + n[0] * 0.1, 0, z + n[1] * 0.1); d.root.rotation.y = Math.atan2(n[0], n[1]); S.scene.add(d.root); return { ...d, i, x: x + n[0] * 0.5, z: z + n[1] * 0.5, s: 0, in: { x: x + n[0] * 2.2, z: z + n[1] * 2.2 }, lamp: { emissiveIntensity: 0 }, open: 0, want: 0, shut: 0 }; }); for (const d of this.doors) d.leafs = d.leaf, d.leaf = []; E.push(this.doors[0]); // 每间一扇员工小门：猫在哪间，保安就从哪间的门出来；推拉门开了以后改走正门
    const g = new THREE.RingGeometry(K.reach - 0.16, K.reach, 40).rotateX(-PI / 2), f = new THREE.CircleGeometry(K.reach - 0.16, 40).rotateX(-PI / 2), m = (o) => new THREE.MeshBasicMaterial({ color: '#ffc845', transparent: true, opacity: o, depthWrite: false }); this.halo = new THREE.Group(); this.halo.add((this.rim = new THREE.Mesh(g, m(0.9))), (this.fill = new THREE.Mesh(f, m(0.2)))); this.halo.visible = false; this.halo.position.y = 0.05; S.scene.add(this.halo); S.warm.push(this.halo); S.rf.hide.push(this.halo);
    if (S.run.stats.jackSpeed > 1 || S.run.kit.items.includes('jack')) this.tow?.boost(K.jack, 'jack'); const n = clamp((S.state.d.story.finale.fails[1] || 0) - 1, 0, PUSH.length); this.extra = PUSH.slice(0, n).map(([who]) => { const o = Folk.make(who); o.root.visible = false; S.scene.add(o.root); S.warm.push(o.root); return o; }); this._crew(); // 失手两回以后，每多一回多一位来推车的
  }
  /** 伙计也在里头：平时他们等在车尾，今晚隔着好几道门，叫不进来 */
  _crew() { const S = this.S, G = S.grid, s = this.A.map.spawn; S.crew.list.forEach((w, k) => { if (w.guest) return; w.x = G.X(s[0]) + (k % 2) * 0.9; w.z = G.Z(s[1]) - 1.1 - (k >> 1) * 0.9; w.home = { x: w.x, z: w.z }; }); this.cT = 1; }
  _follow(dt) { if ((this.cT -= dt) > 0) return; this.cT = 1.1; const S = this.S, C = S.crew, P = S.player.pos, T = this.tow; C.list.forEach((w, k) => { if (w.guest || w.in || w.state !== 'idle' || w.zjob) return; const q = this.room(P.z) >= this.room(T.z) ? P : T, x = q.x - 1.8 - (k % 2) * 0.9, z = q.z + 1.6 + (k >> 1) * 0.9; if (Math.hypot(w.x - x, w.z - z) > 4.5 && S.grid.path(w.x, w.z, x, z)) { w.home.x = x; w.home.z = z; C._go(w, x, z, 'back'); } }); }

  chip() { return this.st === 'idle' ? L('嘘……先认猫', 'Shh… which cat?') : this.st === 'ready' ? L('套上绳子就响铃', 'The rope sets off the bell') : super.chip(); }
  card() { return this.st === 'ready' ? { n: 1, total: 4, title: L('套绳子', 'Rope It Up'), text: L('一拖就响铃，先想好路', 'Pulling it rings the bell. Plan your way') } : !this.A.gate && this.st !== 'idle' ? { n: 4, total: 4, title: L('拖猫上车', 'Load It Up'), text: L('拖到平板拖车后面，按住动作绞上去', 'Pull it behind the flatbed, then hold Use') } : null; }
  bye() { return L('下一站，回家', 'Next stop, home'); }
  onTie() {
    const S = this.S, A = this.A; A.hush = false; A.open('hall', 1); S.audio.play('zlift'); S.ring('big', { force: true }); this.cat.light('eye', 1.2); S.ui.banner(L('铃响了，拖着走！', "The bell's ringing. Pull!"), L('抱住猫脚的，走回去推开', 'Shove off anyone who hugs its feet'), 'bad', 2400);
    this.extra.forEach((m, i) => { const [who, zh, en] = PUSH[i]; m.root.visible = true; const q = this.join(who, this.tow.x - 1.6 + i * 1.6, this.tow.z + 2.6, { m }); S.puff(_a.set(q.x, 0, q.z), 8); this.speak(q, L(zh, en)); }); this.extra = [];
  }
  onHome() { this.halo.visible = false; this.cat.pose(0); for (const g of this.S.guards.list) if (!DOWN.has(g.state) || g.state === 'enter') { g.state = 'watch'; g.vx = g.vz = 0; } for (const g of this.S.guards.list) if (g.state !== 'gone' && Math.hypot(g.x - this.dock.x, g.z - this.dock.z) < 3.4) this.S.guards.down(g, 2.4, 'ram', (g.x < this.x ? -1 : 1) * 4, 6, 2.6); } // 追不上了，站在原地看着；挤在坡脚的那几个让拖车颠下来

  // ---------------------------------------------------------------- 保安
  /** 从哪儿进来：猫在里头三间，走那间的小门；推拉门一开，走正门 */
  _doors(dt) {
    const S = this.S, E = S.level.entries, i = this.A.gates.find((g) => g.id === 'twin')?.done ? -1 : Math.min(2, this.room(this.tow.z)); if (i !== this.di) { this.di = i; E.length = 0; if (i < 0) E.push(...this.front); else E.push(this.doors[i]); }
    for (const d of this.doors) { d.leafs.rotation.y = damp(d.leafs.rotation.y, d.want ? -1.75 : 0, d.want ? 16 : 6, dt); if (d.want && (d.shut += dt) > 1.3) { d.want = 0; d.shut = 0; } }
  }
  guard(g, what) {
    if (what === 'enter') { g.hug = this.seq++ % K.hugs !== K.hugs - 1; return; } if (what === 'down' && g.rode) { g.rode = false; g.falls = (g.falls || 0) + 1; }
    if (what === 'up' && g.falls >= K.tired && this.st !== 'tied') { g.state = 'quit'; g.t = 0; g.inCap = false; g.hug = false; this.n.quit++; const w = BYE[this.n.quit % BYE.length]; this.S.ui.floatAt(_a.set(g.x, 2.4, g.z), this.S.camera, L(...w), 'info', 1.15); } else if (what === 'up' && g.hug && g.falls && this.st !== 'tied') { g.state = 'pant'; g.t = 0; if (!this.said.pant) { this.said.pant = true; this.S.ui.floatAt(_a.set(g.x, 2.4, g.z), this.S.camera, L('让我喘口气……', 'Gimme a second…'), 'info', 1.1); } }
  }
  /** 被他抓过一回，以后他只去抱猫 */
  grabbed(g) { if (g) g.hug = true; }
  /** 离得最近的出口：不干了的往那儿走 */
  _exit(g) { const i = this.room(g.z), D = i > 2 || this.di < 0 ? this.front[0] : this.doors[i]; return D; }
  drive(g, dt) {
    if (g.state === 'cling') return this.tow.hang(g); const S = this.S; if (this.st === 'tied' && !(g.stun > 0) && g.state !== 'watch' && !DOWN.has(g.state)) g.state = 'watch'; if (g.state === 'watch') { g.vx = g.vz = 0; g.yaw = dampAngle(g.yaw, Math.atan2(this.x - g.x, this.zb - g.z), 6, dt); return RUN; }
    if (g.state === 'pant') { g.vx = g.vz = 0; PANT.lean = 0.5 + Math.sin(g.t * 7) * 0.07; if (g.t > K.pant) { g.state = 'chase'; g.t = 0; } return PANT; }
    if (g.state === 'quit') { const D = (g.out ||= this._exit(g)); if (Math.hypot(D.x - g.x, D.z - g.z) < 1 || g.t > 9) { g.state = 'gone'; this.quits.push(g); return RUN; } this._to(g, D, 2.6, dt, (D.f ||= {})); return RUN; }
    if (g.state !== 'chase' || !g.hug || g.lure || this.st !== 'haul' && this.st !== 'load') return null; const T = this.tow, l = Math.hypot(T.x - g.x, T.z - g.z); if (T.grips.length >= 3 && l < T.r + 2.2) { g.vx = damp(g.vx, 0, 10, dt); g.vz = damp(g.vz, 0, 10, dt); g.yaw = dampAngle(g.yaw, Math.atan2(T.x - g.x, T.z - g.z), 8, dt); return RUN; } /* 没位子了，在边上干着急 */ if (l < T.r + 0.75) { this.cling(g); return null; } this._to(g, T, S.guards.base * g.speed * S.mult.get('guardSpeed'), dt, this.fd ||= {}, true); return RUN;
  }
  /** 走到 q 那儿去；f 是这个目标共用的一张路，会动的目标隔一会儿重铺 */
  _to(g, q, v, dt, f, move = false) {
    const S = this.S, G = S.grid; if (!f.f || f.ver !== G.ver || (move && S.t > f.t)) { f.f = G.distField(q.x, q.z, 0.42, f.f, true); f.ver = G.ver; f.t = S.t + 0.35; } if ((g.think -= dt) <= 0) { g.think = 0.15; const o = G.los(g.x, g.z, q.x, q.z, 0.38) ? q : G.steer(f.f, g.x, g.z, 0.38, _o, null) ? _o : q; g.tx = o.x; g.tz = o.z; } moveAgent(S, g, g.tx, g.tz, v, dt); if (Math.hypot(g.x - g.tx, g.z - g.tz) < 0.3) g.think = 0;
  }
  _clean() { for (const g of this.quits.splice(0)) { const L0 = this.S.guards.list, i = L0.indexOf(g); if (i >= 0) L0.splice(i, 1); this.S.puff(_a.set(g.x, 0, g.z), 6); g.ch.root.removeFromParent(); g.ch.dispose?.(); } }

  // ---------------------------------------------------------------- 金猫招手
  /** 圈边上有人扑过来了吗：八秒到了先端着，等有人凑近再拍，最多端 LINGER 秒 */
  _close() { const T = this.tow, x = T.x + Math.sin(T.yaw) * 1.6, z = T.z + Math.cos(T.yaw) * 1.6; return this.S.guards.list.some((g) => !DOWN.has(g.state) && !(g.stun > 0) && Math.hypot(g.x - x, g.z - z) < K.reach + 2.2); }
  _wave(dt) {
    const S = this.S, T = this.tow; if (this.st !== 'haul' && this.st !== 'load') { this.halo.visible = false; return; } if (this.beck < 0) { if ((this.waveT -= dt) > 0 || (this.waveT > -LINGER && !this._close())) return; this.beck = 0; this.did = false; S.audio.play('pawtell'); if (!this.said.wave) { this.said.wave = true; S.ui.toast(L('它抬手了：圈里的保安要摔跤', 'Its paw is up. Guards in the ring go down'), 'gold', 2600); } }
    this.beck += dt; const tell = Math.min(1, this.beck / K.tell), sw = this.beck > K.tell ? (this.beck - K.tell) / SWEEP : -1, s = Math.sin(T.yaw), c = Math.cos(T.yaw), x = T.x + s * 1.6, z = T.z + c * 1.6; this.cat.pose(sw < 0 ? -0.3 * tell + Math.sin(tell * 26) * 0.03 : beckon(0.3 + 0.7 * Math.min(1, sw))); this.cat.light('paw', sw < 0 ? 1 + tell * 2.4 : Math.max(0.5, 3 - sw * 3));
    const on = sw < 0.32; this.halo.visible = on; if (on) { this.halo.position.x = x; this.halo.position.z = z; this.halo.scale.setScalar(Math.max(0.05, sw >= 0 ? Math.max(0.12, 1 - sw * 2.6) : easeOutBack(Math.min(1, tell * 3)))); this.rim.material.opacity = 0.6 + 0.35 * Math.sin(S.t * 18); this.fill.material.opacity = 0.1 + 0.22 * (sw >= 0 ? 1 : tell); }
    if (!this.did && this.beck >= K.tell) { this.did = true; this.n.wave++; S.audio.play('zwave'); this.cat.kick(1.4); let n = 0; for (const g of S.guards.list) { if (DOWN.has(g.state) || g.stun > 0 || Math.hypot(g.x - x, g.z - z) > K.reach) continue; const l = Math.hypot(g.x - T.x, g.z - T.z) || 1; S.guards.down(g, K.down, 'ram', ((g.x - T.x) / l) * 5, ((g.z - T.z) / l) * 5, 3); n++; S.fx.emit('star', _b.set(g.x, 1.2, g.z), 8, { speed: 3, up: 3 }); S.ui.floatAt(_b.set(g.x, 2.3, g.z), S.camera, L('去！', 'Shoo!'), 'good', 1.3); } if (n) { this.n.hook += n; S.engine.shake(0.2); S.hitStop(0.05); } }
    if (sw >= 1) { this.beck = -1; this.waveT = K.wave - K.tell - SWEEP; this.cat.pose(0); this.cat.light('paw', 0.5); }
  }
  /** 帮完一关的店主：收工了就来推车（剪头的阿强留在那儿看住四个保安） */
  _recruit() { const A = this.A; if (this.st !== 'haul') return; for (let i = A.helpers.length - 1; i >= 0; i--) { const o = A.helpers[i]; if (!o.used || !o.g.done || o.u < 1 || o.g.d.act !== 2 || o.g.id === 'march') continue; A.helpers.splice(i, 1); this.join(o.who, o.x, o.z, { m: o.m, line: L('我也来推', "I'll push too") }); } }
  update(dt) { super.update(dt); if (!this.tow) return; this._doors(dt); this._wave(dt); this._recruit(); this._follow(dt); if (this.quits.length) this._clean(); }
  leave(ok) { super.leave(ok); this.S.run.haul = { ...this.n, far: Math.round(this.tow?.run || 0) }; }
  dispose() { super.dispose(); for (const m of this.extra || []) m.dispose(); for (const o of [this.rim, this.fill]) { o?.geometry.dispose(); o?.material.dispose(); } }
}
part(2, GoldHaul);
