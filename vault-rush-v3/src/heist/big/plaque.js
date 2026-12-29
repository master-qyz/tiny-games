// 大活四 · 铜铭牌（中央商业银行）：两米长的铜牌子，银行把它反着钉在猫嘴前头的底板上。教：不动就看不见
// 四颗螺丝，每颗按住一阵。拧的时候吱吱响，巡逻听见了会过来看：停手站着别动，他就当你是摆设。拧下来的不会再装回去。
// 第四颗下来，牌子翻了个身，老街当年刻的字朝上：这只猫是老街公有的。举过头顶扛着走，停下来就把牌子往地上一立、人缩到后面：正面来的只看得见一块牌子，会走近了念，念完挠挠头走开。
// 念的时候你动一下就露馅。铃响以后它是块盾：正面扑来的撞牌上，撞几下就瘪了。数在 tune/story.js 的 BIG.plaque
import * as THREE from 'three';
import { L } from '../../i18n.js';
import { clamp, damp, dampAngle, easeOutBack, h, wrapAngle } from '../../core/util.js';
import { cachedMesh, box, cyl, soft } from '../../art/kit.js';
import { catPart, PART_FORM } from '../../art/goldcat.js';
import { geoOf, into } from '../../art/gpt/index.js';
import { moved } from '../../art/retint.js';
import { moveAgent } from '../guards.js';
import { BigJob } from './base.js';
import './big.css';

/** 底板：z 立在离墙多远，y 牌子中心多高，back 往门那边仰几弧度，r 占地多粗；gap 牌子贴在底板前头多少 */
export const RACK = { z: 1.5, y: 0.72, back: 0.1, r: 0.5, gap: 0.075 };
const PI = Math.PI, HW = 0.86, HH = 0.33, HALF = 0.45, LONG = 1, LICK = 0.75, DOCK = 2.4, SMALL = 0.6; // 螺丝离中心横竖多远；半块牌子多高、多长；舌头尖伸出底板多远；离车尾几米能直接装；在嘴里先缩成多大
const OVER = 1.98, FRONT = 0.44, SHIELD = 0.55, SEE = 7, KNOW = 4.5, BORED = 12, COME = 1.5, PEER = 2.4, PUZZLED = 0.9, ICE = 0.25; // 举过头顶多高；立着、当盾的时候在身前多远；几米内看得见牌子会过来念；追着你、离这么近看着你蹲下的不上当；念过一遍，几秒内懒得再过来看；听见拧螺丝来看的，停在人跟前多远、要凑到多近才看得清、头几秒光顾着纳闷、手停下多久就当你是摆设
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), POSE = { action: 'none', lean: 0 };
const quat = (out, x, y, z = 0) => out.setFromEuler(_e.set(x, y, z, 'YXZ')), ease = (k) => k * k * (3 - 2 * k);

// ---------------------------------------------------------------- 底板、螺丝：有定稿（gpt/plaque_rack、vase_kit 的 screw）用定稿，没有画初稿
/** 钉牌子的底板：2.2 宽 0.5 深 1.3 高，原点在脚底正中，牌子贴在 +Z 那一面 */
export function rackGeo(k) {
  const g = geoOf('plaque_rack'); if (g) return void into(k, null, { geo: moved(g, (v) => { v.z = v.z > 0 ? v.z - 0.216 : v.z * 0.303 - 0.216; }) }); // 定稿的绒面太靠前，牌子会埋到它后头：往后挪到初稿那一面，后撑脚收短，占地不变
  k.at({ y: 0.02, rx: -RACK.back }, (q) => { q.add(soft(2.16, 1.04, 0.09, 0.04, 2), '#7a2c22', 'satin', { y: RACK.y, z: -0.02 }); q.add(box(2.24, 0.07, 0.12, 0.02), '#d9973a', 'brass', { y: RACK.y + 0.53, z: -0.02 }); q.add(box(2.24, 0.07, 0.12, 0.02), '#d9973a', 'brass', { y: RACK.y - 0.53, z: -0.02 }); for (const a of [1, -1]) for (const b of [1, -1]) q.add(cyl(0.05, 0.05, 0.03, 10), '#4a2016', 'satin', { x: a * HW, y: RACK.y + b * HH, z: 0.03, rx: PI / 2, ao: 0 }); });
  for (const s of [1, -1]) { k.add(box(0.12, 0.1, 0.62, 0.03), '#d9973a', 'brass', { x: s * 0.78, y: 0.05 }); k.add(box(0.09, 0.62, 0.09, 0.02), '#4a2016', 'satin', { x: s * 0.78, y: 0.36, z: -0.16, rx: 0.3 }); }
}
/** 掉在地上的一颗螺丝：0.14 长，躺着，沿 X */
export function screwGeo(k) { if (into(k, 'vase_kit', { node: 'screw', y: -0.055 })) return; k.add(cyl(0.055, 0.045, 0.03, 10), '#f0c46c', 'gold', { x: -0.05, rz: PI / 2, ao: 0 }); k.add(cyl(0.022, 0.012, 0.11, 8), '#d9973a', 'brass', { x: 0.02, rz: PI / 2, ao: 0 }); }

export default class BigPlaque extends BigJob {
  static part = 'plaque'; static icon = 'fragile'; static push = false; static own = true;
  make() {
    const S = this.S, T = this.T, B = this, q = this.spot;
    /** st：tongue 顺着舌头出来 | rack 钉在底板上 | fall 翻下来 | flat 躺在地上，字朝上 | held 扛着 | set 立在地上 | home */
    this.st = 'tongue'; this.sT = 0; this.left = T.screws; this.turn = 0; this.still = 0; this.busyT = 0; this.at = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.from = new THREE.Vector3(); this.q0 = new THREE.Quaternion(); this.liftT = 0;
    this.low = 0; this.guard = 0; this.hide = false; this.dents = 0; this.shut = false; this.readT = 0; this.face = 0; this.eyes = new Map(); this.seen = new Map(); this.heard = new Map(); this.told = {}; this.swing = 0; this.n = { read: 0, spot: 0, block: 0 };
    this.plate = catPart('plaque'); this.plate.root.rotation.order = 'YXZ'; this.box.add(this.plate.root); this.rack = new THREE.Group(); this.rack.name = 'big:rack'; this.rack.add(cachedMesh('bigplaque:rack', rackGeo)); this.rack.rotation.y = q.yaw; this.rack.visible = false; S.level.root.add(this.rack); // 挂在关卡底下的收进全场合批，不多花绘制
    this.bits = Array.from({ length: T.screws }, () => { const m = cachedMesh('bigplaque:screw', screwGeo); m.castShadow = false; m.visible = false; S.level.root.add(m); return { m, t: -1, x: 0, z: 0, vx: 0, vz: 0, y: 0, vy: 0 }; });
    this.c = { x: 0, z: 0, r: RACK.r, h: 1.2, on: false, tag: 'heavy' }; S.grid.circles.push(this.c);
    this.pick = S.interact.add({
      x: 0, z: 0, y: 1.9, r: 1.25, pri: 0.5, kind: 'big', ic: 'drill', mode: 'hold', near: (x, z) => B._near(x, z), ready: (t) => B._ready(t),
      down: (t) => { if (B.st !== 'rack') t.prog = 0; else B.tick0 = 0; }, up: (t) => { if (B.st !== 'rack') t.prog = 0; B.turning = false; },
      hold: (t, dt) => { if (B.busyT > 0) return; if (B.st === 'rack') B._unscrew(t, dt); else { t.prog = (t.prog || 0) + (dt * S.mult.get('act')) / 0.3; S.player.act('grab', 0.1); if (t.prog >= 1) { t.prog = 0; B._lift(); } } },
    });
  }
  hud() {
    this.chip = h('span.hh-chip.pips', { hidden: true }, ...Array.from({ length: this.T.block.n }, () => h('i')), h('b')); this.chip.title = L('牌子还能挡几下', 'Hits the plaque can still take'); this.S.hud.slot('mid').append(this.chip);
    this.card = h('div.big-deed', { hidden: true }, h('b', L('此猫为老街公有，不得买卖', 'THIS CAT BELONGS TO OLD STREET. NOT FOR SALE.')), h('small', L('真的那只，还锁在零号金库里', 'The real one is still locked in Vault Zero'))); this.S.hud.root.append(this.card);
  }
  start() { super.start(); const D = this.S.guards; if (D.list.some((g) => g.way)) return; const q = this.spot, a = { x: q.fx + q.dx * 2, z: q.fz + q.dz * 2 }, b = { x: q.fx + q.dx * 14, z: q.fz + q.dz * 14 }; D.spawn('guard', b.x, b.z, { state: 'patrol', way: [b, a] }); } // 这一单教的就是躲巡逻：万一今晚没有，补一个
  _open() { super._open(); this.rack.visible = true; }
  out() { this.st = 'tongue'; this.sT = 0; }

  // ---------------------------------------------------------------- 拧螺丝
  /** 牌子上 (u 往右, v 往上) 那一点在场景里的位置 */
  _spot(u, v, out) { return out.set(u, v, 0).applyQuaternion(this.q).add(this.at); }
  /** 第 i 颗螺丝（和模型的次序一样：先拧的在后头） */
  _screw(i, out) { return this._spot([1, -1, -1, 1][i] * HW, [1, 1, -1, -1][i] * HH, out); }
  _near(x, z) {
    if (this.st === 'rack') { const q = this.spot; this._screw(this.left - 1, _a); const px = _a.x + q.dx * 0.45, pz = _a.z + q.dz * 0.45, out = (x - this.at.x) * q.dx + (z - this.at.z) * q.dz; return out < 0.1 ? 99 : Math.hypot(x - px, z - pz); }
    const lie = this.st === 'flat', w = lie ? 0.9 : 0.8, d = lie ? 0.35 : 0.1, dx = x - this.pos.x, dz = z - this.pos.z, s = Math.sin(this.yaw || 0), c = Math.cos(this.yaw || 0), u = dx * c - dz * s, v = dx * s + dz * c; return Math.hypot(Math.max(0, Math.abs(u) - w), Math.max(0, Math.abs(v) - d));
  }
  _ready(t) {
    const S = this.S, H = S.player.held; t.val = 0; t.busy = false; t.sub = ''; const full = () => { t.busy = true; t.sub = L('先把手空出来', 'Empty your hands first'); return 2; };
    if (this.phase === 'out' && this.st === 'rack') { this._screw(this.left - 1, _a); t.x = _a.x; t.z = _a.z; t.ic = 'drill'; t.verb = L(`拧下螺丝（还剩 ${this.left} 颗）`, `Undo a screw (${this.left} left)`); t.touch = L('拧下来', 'Unscrew'); t.sub = L('会响，有人来就停手别动', 'It squeaks. Freeze if someone comes'); t.prog = this.turn; return H ? full() : 1; }
    if (this.st === 'flat' || (this.phase === 'rest' && this.st === 'set')) { t.x = this.pos.x; t.z = this.pos.z; t.ic = 'up'; t.verb = L('扛起铜牌', 'Lift the plaque'); t.touch = L('扛起', 'Lift'); t.sub = this.rung ? L('正面能替你挡几下', 'It blocks hits from the front') : L('停下来，你就是块牌子', 'Stop walking and you are just a sign'); return H ? full() : 1; } return 0;
  }
  /** 一颗要拧一阵，中途松手也留着；每拧一把吱一声，几米内的巡逻听得见 */
  _unscrew(t, dt) {
    const S = this.S, T = this.T, k = (dt * S.mult.get('act')) / T.screw; this.turning = true; this.still = 0; this.turn += k; t.prog = this.turn; S.player.act('pick', 0.12); this._screw(this.left - 1, _a); S.player.faceYaw = Math.atan2(_a.x - S.player.pos.x, _a.z - S.player.pos.z);
    if ((this.tick0 -= dt) <= 0) { this.tick0 = 0.42; S.audio.play('screwturn', { rate: 0.92 + this.turn * 0.22 }); S.noise(0, '', _a, 'screw'); this._heard(_a.x, _a.z); }
    if (this.turn >= 1) this._undone(t);
  }
  _undone(t) {
    const S = this.S, n = this.T.screws - --this.left, P = S.player.pos, b = this.bits[n - 1]; this.turn = 0; t.prog = 0; this.turning = false; this.busyT = 0.25; this._screw(this.left, _a); this.plate.screws(this.left); S.audio.play('screwpop'); S.fx.emit('spark', _a, 7, { speed: 2, up: 1.6 }); S.floatP(`${n}/${this.T.screws}`, 'gold', 1.25);
    b.t = 0; b.x = _a.x; b.y = _a.y; b.z = _a.z; const l = Math.hypot(P.x - _a.x, P.z - _a.z) || 1; b.vx = ((P.x - _a.x) / l) * 1.5; b.vz = ((P.z - _a.z) / l) * 1.5; b.vy = 2.6; b.m.visible = true; if (!this.left) this._topple();
  }
  /** 几米内巡逻的过来看看，停在你跟前两步 */
  _heard(x, z) {
    const S = this.S, D = S.guards, R = this.T.hear; for (const g of D.list) { const d = Math.hypot(g.x - x, g.z - z); if (g.state !== 'patrol' || g.stun > 0 || d > R) continue; const l = d || 1; if (!g.lure) { this.heard.set(g, S.t); S.ui.floatAt(_b.set(g.x, 2.3, g.z), S.camera, '?', 'info', 1.7); S.audio.play('signhuh', { vol: 0.7 }); if (!this.told.come) { this.told.come = true; S.ui.toast(L('有人来看了：停手，站着别动', 'Someone heard that. Stop and hold still'), 'gold', 2600); } } const P = S.player.pos, px = g.x - P.x, pz = g.z - P.z, pl = Math.hypot(px, pz) || 1; D.attract(g, P.x + (px / pl) * COME, P.z + (pz / pl) * COME, 2.6); }
  }

  // ---------------------------------------------------------------- 翻下来，看背面
  _topple() { this.st = 'fall'; this.sT = 0; this.yaw0 = this.spot.yaw + PI; this.S.interact.reset(); this.S.audio.play('plaquecreak'); }
  _fallT(dt) {
    const S = this.S, q = this.spot, P = S.player.pos, k = Math.min(1, (this.sT += dt) / 0.62), a = k * k * (PI / 2); this._lie(a, wrapAngle(this.yaw0) * (1 - ease(k)));
    const out = (P.x - q.x) * q.dx + (P.z - q.z) * q.dz, side = Math.abs((P.x - q.x) * q.dz - (P.z - q.z) * q.dx), need = this._land() + Math.abs(q.dx) * LONG + Math.abs(q.dz) * HALF + 0.45; if (out < need && side < 1.4) { const m = Math.min(need - out, 5.5 * dt); P.x += q.dx * m; P.z += q.dz * m; S.grid.resolve(P, 0.4); } // 别砸着人：往后让一步
    if (k < 1) return; this.st = 'flat'; this.sT = 0; this.yaw = 0; this.pos.set(this.at.x, 0, this.at.z); S.audio.play('plaquedrop'); S.engine.shake(0.5); S.hitStop(0.08); S.noise(0, '', this.at, 'screw'); this._heard(this.at.x, this.at.z); S.fx.emit('dust', _a.set(this.at.x, 0.15, this.at.z), 20, { speed: 3.2, up: 0.8 }); this._read();
  }
  /** 倒下以后中心离墙几米：滑出舌头尖外头，刻的字一个都不挡 */
  _land() { const q = this.spot; return RACK.z + LICK + Math.abs(q.dx) * LONG + Math.abs(q.dz) * HALF; }
  /** 沿着底边往外倒了 a 弧度、转到 yaw */
  _lie(a, yaw) { const q = this.spot, u = a / (PI / 2), d = RACK.z + RACK.gap + Math.sin(a) * HALF + (this._land() - RACK.z - RACK.gap - HALF) * u * u; this.at.set(q.x + q.dx * d, 0.05 + Math.cos(a) * RACK.y, q.z + q.dz * d); quat(this.q, -a, yaw); }
  /** 刻的字朝上：镜头推近，念给你听。一动、一按就过 */
  _read() { this.readT = 1.5; this.card.hidden = false; this.S.hud.kick(this.card, 'rise'); this.S.mult.set('cam', 'deed', 0.52); this.S.audio.play('deedread'); }
  _readT(dt) {
    if (this.readT <= 0) return; const S = this.S, I = S.input, old = this.readT, skip = old < 1.1 && (I.btn('action').pressed || I.btn('throw').pressed || this.st === 'held'); this.readT = skip ? 0 : Math.max(0, old - dt); if (this.readT > 0) return;
    S.mult.clear('cam', 'deed'); this.cardT = skip ? 0.6 : 2.2; // 镜头先收，字多留一会儿
  }

  // ---------------------------------------------------------------- 扛着走、装成牌子
  _lift() {
    const S = this.S; if (S.player.held) return; S.cancelBusy(); this.from.copy(this.at); this.q0.copy(this.q); this.liftT = 1; this.st = 'held'; this.hide = false; this.still = 0; this.low = 0; this.guard = 0; this.yaw = S.player.yaw; S.audio.play('plaqueup'); this.hands({ pose: 'stack', heft: 0 }); this.shut = S.input.btn('throw').down;
    if (!this.told.lift) { this.told.lift = true; S.ui.toast(L('停下来就立牌子，正面来的看不见你', 'Stop to stand the plaque up. From the front, no one sees you'), 'gold', 3200); }
  }
  move(dt, mx, mz) {
    const S = this.S, P = S.player, T = this.T, b = S.input.btn('throw'); if (!b.down) this.shut = false; const key = b.down && !this.shut, m = P.busy?.lock ? 0 : Math.min(1, Math.hypot(mx, mz)); this.still = m > 0.15 || P.busy?.lock ? 0 : this.still + dt;
    const want = key || (this.still >= T.still && !S.van.inZone(P.pos.x, P.pos.z)); if (want && !this.hide) this._crouch(); else if (!want && this.hide) this._stand();
    if (!this.hide) return this.stroll(dt, mx, mz, T.v, 0.44);
    if (!this.aimed) this._aim(); if (key && m > 0.3) { this.aimed = true; this.face = Math.atan2(mx, mz); this._stir(); } // 蹲着转个方向，也算动了
    this.stroll(dt, 0, 0, T.v, 0.44); P.yaw = dampAngle(P.yaw, this.face, 12, dt); return 0;
  }
  /** 蹲下：牌子立到地上，字朝着最近那个能看见你的 */
  _crouch() {
    const S = this.S, P = S.player; this.hide = true; this.face = P.yaw; this.aimed = false; this.eyes.clear(); for (const g of S.guards.list) if (!(g.stun > 0) && !['patrol', 'gone', 'sleep'].includes(g.state) && Math.hypot(g.x - P.pos.x, g.z - P.pos.z) < KNOW && S.grid.los(g.x, g.z, P.pos.x, P.pos.z, 0.05)) this.eyes.set(g, { st: 'know' });
    this._aim(); S.audio.play('plaqueset'); S.puff(P.pos, 4);
  }
  /** 字朝着离得最近、看得见你的那个。蹲下时谁也没看见，就等头一个露面的，只转这一回 */
  _aim() {
    const S = this.S, P = S.player.pos; let near = null, nd = 12; for (const g of S.guards.list) { if (g.stun > 0 || g.state === 'gone' || g.state === 'sleep') continue; const d = Math.hypot(g.x - P.x, g.z - P.z); if (d < nd && S.grid.los(g.x, g.z, P.x, P.z, 0.05)) { nd = d; near = g; } }
    if (near) { this.aimed = true; this.face = Math.atan2(near.x - P.x, near.z - P.z); }
  }
  _stand() { this._stir(); this.hide = false; this.eyes.clear(); this.S.audio.play('plaqueup', { vol: 0.5, rate: 1.15 }); }
  /** 有人正凑在跟前念，你动了 */
  _stir() {
    const S = this.S, P = S.player.pos; for (const [g, e] of this.eyes) if ((e.st === 'come' || e.st === 'read') && g.stun <= 0 && Math.hypot(g.x - P.x, g.z - P.z) < this.T.spot) { this.n.spot++; e.st = 'know'; g.blind = 0; g.lure = null; S.floatP(L('牌子动了！', 'The sign moved!'), 'bad', 1.25); if (g.state === 'patrol') S.guards.spot(g); this.bell('spotted'); }
  }
  /** 正面朝着他吗：(x, z) 在脸前头那 arc 度里 */
  _front(x, z, arc) { const P = this.S.player; return Math.abs(wrapAngle(Math.atan2(x - P.pos.x, z - P.pos.z) - P.yaw)) < (arc * PI) / 360; }
  /** 拧螺丝那会儿站着不动。闻声来的边走边找，离近了才看得清：给人留出停手的工夫 */
  get frozen() { return this.phase === 'out' && this.still >= ICE && Math.hypot(this.S.player.pos.x - this.at.x, this.S.player.pos.z - this.at.z) < 2.3; }
  vision(r, who) { if (this.frozen) return 0; if (this.phase === 'out' && this.st === 'rack' && who?.lure) return this.S.t < (this.heard.get(who) || 0) + PUZZLED ? 0 : Math.min(r, PEER); if (this.phase !== 'move' || !this.hide || this.low < 0.7) return undefined; return who === 'cam' || who?.kind === 'cam' || who?.x === undefined || this._front(who.x, who.z, 200) ? 0 : undefined; }
  /** 看见一块牌子的：走近、念背面的字、挠头、走开 */
  drive(g, dt) {
    if (!this.hide || this.phase !== 'move' || this.low < 0.7 || g.kind === 'dog') return null; const S = this.S, P = S.player; let e = this.eyes.get(g);
    if (!e) { if (this.seen.get(g) > S.t || (g.state !== 'patrol' && g.state !== 'chase') || g.lure?.who || Math.hypot(g.x - P.pos.x, g.z - P.pos.z) > SEE || !this._front(g.x, g.z, 200) || !S.grid.los(g.x, g.z, P.pos.x, P.pos.z, 0.05)) return null; this.eyes.set(g, (e = { st: 'come', t: 0 })); S.ui.floatAt(_b.set(g.x, 2.3, g.z), S.camera, '?', 'info', 1.7); S.audio.play('signhuh', { vol: 0.8 }); }
    if (e.st !== 'come' && e.st !== 'read') return null; g.see = 0; e.t += dt; const s = Math.sin(this.face), c = Math.cos(this.face), x = P.pos.x + s * 1.85, z = P.pos.z + c * 1.85, F = g.fan; POSE.action = 'none'; POSE.lean = 0;
    if (F) { F.range = S.vis(g); F.mesh.visible = F.range > 0.3; if (F.mesh.visible) F.update(S.grid, g.x, g.z, g.yaw); }
    if (e.st === 'come') { const d = moveAgent(S, g, x, z, S.guards.plan.patrol * 1.25, dt); if (d < 0.5 || (e.t > 3.5 && Math.hypot(g.x - P.pos.x, g.z - P.pos.z) < 3)) { e.st = 'read'; e.t = 0; this.n.read++; S.ui.floatAt(_b.set(g.x, 2.35, g.z), S.camera, L('此猫为老街……公有？', '"This cat belongs to..." what?'), 'info', 1.15); S.audio.play('signread'); } else if (e.t > 5) e.st = 'done'; return POSE; }
    g.vx = damp(g.vx, 0, 12, dt); g.vz = damp(g.vz, 0, 12, dt); g.yaw = dampAngle(g.yaw, Math.atan2(P.pos.x - g.x, P.pos.z - g.z), 10, dt); POSE.lean = e.t < this.T.read * 0.55 ? 0.3 : 0; POSE.action = e.t < this.T.read * 0.55 ? 'none' : 'listen'; // 先凑过去念，再抬手挠头
    if (e.t > this.T.read) { e.st = 'done'; this.seen.set(g, S.t + BORED); S.ui.floatAt(_b.set(g.x, 2.35, g.z), S.camera, L('摆件而已', 'Just a sign'), 'info', 1); this._away(g); } return POSE;
  }
  /** 念完走开：巡逻的接着走他那一圈，追人的去别处找 */
  _away(g) { const S = this.S; g.think = 0; if (g.state === 'patrol') { g.see = -1.2; g.wait = 0; return; } const E = S.level.entries.slice().sort((a, b) => Math.hypot(b.x - g.x, b.z - g.z) - Math.hypot(a.x - g.x, a.z - g.z))[0]; g.blind = 5; if (E) S.guards.attract(g, E.in.x, E.in.z, 5); }

  act() { if (this.tail() < DOCK) return this.home(); if (this.hide) { this.drop('put'); return; } this.S.audio.play('deny', { vol: 0.5 }); this.S.floatP(L('扛稳了，送上车', 'Keep it up. Get it to the van'), 'info', 0.9); }
  keys() { return { action: this.tail() < DOCK ? [L('装上车', 'Load It'), 'tab_van'] : this.hide ? [L('放下牌子', 'Leave It'), 'down'] : [L('扛稳', 'Hold On'), 'up', true], throw: [this.hide ? L('别动', 'Freeze') : L('按住·蹲下', 'Hold·Hide'), 'pause'] }; }
  hint() { return L('按住 {throw} 蹲下装牌子', 'Hold {throw} to hide'); }
  lay(how) { // 立在脚边；被扑散、撞开的时候平着摔出去
    const S = this.S, P = S.player.pos, y = S.player.yaw; this.st = 'set'; this.from.copy(this.at); this.q0.copy(this.q); this.liftT = 1; this.hide = false; this.eyes.clear(); this.yaw = y; _a.set(P.x + Math.sin(y) * 0.6, 0, P.z + Math.cos(y) * 0.6); if (!S.grid.los(P.x, P.z, _a.x, _a.z, 0.2)) _a.set(P.x, 0, P.z); S.grid.resolve(_a, 0.3, { self: this.c }); this.pos.copy(_a); S.player.ch.root.scale.y = 1; S.audio.play(how === 'put' ? 'plaqueset' : 'plaquedrop', { vol: how === 'put' ? 0.8 : 0.6 });
  }
  /** 扑过来的：从正面来，咣地撞在牌子上。撞够次数就挡不住了 */
  hit(g) {
    const S = this.S, P = S.player, K = this.T.block; if (this.st !== 'held' || !this._front(g.x, g.z, K.arc)) return false; if (this.dents >= K.n) return false; this.n.block++; this.plate.dent(++this.dents); this.guard = 1; this.swing = 1; this.eyes.delete(g);
    const l = Math.hypot(g.x - P.pos.x, g.z - P.pos.z) || 1, dx = (g.x - P.pos.x) / l, dz = (g.z - P.pos.z) / l; S.guards.down(g, K.stun, 'ram', dx * 5.5, dz * 5.5, 2.6); P.inv = Math.max(P.inv, 0.9); P.vx -= dx * 2.4; P.vz -= dz * 2.4; S.audio.play('plaqueclang', { rate: 1.06 - this.dents * 0.06 }); S.engine.shake(0.5); S.hitStop(0.1); S.fx.emit('spark', _a.set(P.pos.x + dx * 0.7, 1.05, P.pos.z + dz * 0.7), 16, { speed: 4.5, up: 2.4 }); S.fx.emit('star', _a, 10, { speed: 3, up: 3 });
    S.ui.floatAt(_b.set(g.x, 2.3, g.z), S.camera, L('咣！', 'CLANG!'), 'good', 1.5); this.chip.children[this.dents - 1].classList.add('x'); S.hud.kick(this.chip, 'no'); if (this.dents >= K.n) S.floatP(L('牌子瘪了，挡不住了', 'Too dented to block now'), 'bad', 1.15); return true;
  }

  // ---------------------------------------------------------------- 每帧
  update(dt) { super.update(dt); if (!this.spot) return; this._readT(dt); this._bits(dt); if (this.cardT > 0 && (this.cardT -= dt) <= 0) this.card.hidden = true; const on = this.rung && this.phase !== 'home' && this.phase !== 'out'; if (this.chip.hidden === on) this.chip.hidden = !on; }
  tick(dt) {
    const S = this.S, P = S.player; this.busyT = Math.max(0, this.busyT - dt); this.liftT = Math.max(0, this.liftT - dt * 4);
    if (this.st === 'tongue') { const k = Math.min(1, (this.sT += dt / 0.7)); this._slide(ease(k)); if (k >= 1) { this.st = 'rack'; this.c.x = this.rack.position.x; this.c.z = this.rack.position.z; this.c.on = true; S.refreshPaths(); S.audio.play('plaqueset'); S.puff(this.rack.position, 6); } }
    else if (this.st === 'fall') this._fallT(dt);
    if (this.phase === 'out') { this.still = this.turning || P.speed > 0.15 ? 0 : this.still + dt; if (this.frozen && !this.told.ice && S.guards.list.some((g) => g.lure && g.state === 'patrol')) { this.told.ice = true; S.floatP(L('我是摆设……', "I'm furniture..."), 'info', 1.1); } if (this.frozen) P.act('listen', 0.12); }
    if (this.c.on) this._free(dt);
    if (this.st === 'held') this._carry(dt); else if (this.st === 'set') this._setT();
    this._place();
  }
  /** 被推进底板后头的巡逻自己出不来，你又停着手不敢动：让他从底板上翻过去，别僵在那儿 */
  _free(dt) {
    for (const g of this.S.guards.list) {
      if (g.state !== 'patrol' || g.stun > 0) continue; const w = (g.wedge ||= { x: g.x, z: g.z, t: 0 });
      if (Math.hypot(g.x - this.c.x, g.z - this.c.z) > RACK.r + 1.1 || g.lure || g.wait > 0) { if (w.t > 0.8) g.ghost = false; w.t = 0; } else if (w.t <= 0.8 && Math.hypot(g.x - w.x, g.z - w.z) > 0.4) { w.x = g.x; w.z = g.z; w.t = 0; } else if ((w.t += dt) > 0.8) g.ghost = true;
    }
  }
  /** 扛着：举过头顶 / 立在身前 / 当盾，三种样子之间过渡 */
  _carry(dt) {
    const S = this.S, P = S.player, y = P.yaw, s = Math.sin(y), c = Math.cos(y); this.low = damp(this.low, this.hide ? 1 : 0, 15, dt); let on = 0; if (this.rung && !this.hide && this.dents < this.T.block.n) for (const g of S.guards.list) if (!(g.stun > 0) && g.state !== 'patrol' && g.state !== 'gone' && Math.hypot(g.x - P.pos.x, g.z - P.pos.z) < 3 && this._front(g.x, g.z, this.T.block.arc)) { on = 1; break; }
    this.swing = Math.max(0, this.swing - dt * 4); this.guard = damp(this.guard, on || this.swing > 0 ? 1 : 0, on ? 20 : 7, dt); const u = Math.max(this.low, this.guard), f = FRONT + (SHIELD - FRONT) * this.guard, bob = Math.sin(S.t * 11) * 0.025 * Math.min(1, P.speed / 2);
    const up = 0.47 * this.low + 0.95 * (1 - this.low); _a.set(P.pos.x + s * f * u, OVER * (1 - u) + up * u + bob, P.pos.z + c * f * u); quat(_q, -PI / 2, y - PI / 2).slerp(quat(_r, -0.07 + this.swing * 0.25, y), u); const k = this.liftT * this.liftT; this.at.lerpVectors(_a, this.from, k); this.at.y += Math.sin(this.liftT * PI) * 0.35; this.q.slerpQuaternions(_q, this.q0, k);
    this.pos.set(P.pos.x, 0, P.pos.z); this.yaw = y; P.ch.root.scale.y = 1 - 0.3 * this.low; if (this.hide) P.act('none', 0.05);
  }
  _setT() { const k = this.liftT * this.liftT; _a.set(this.pos.x, 0.46, this.pos.z); quat(_q, -0.12, this.yaw); this.at.lerpVectors(_a, this.from, k); this.at.y += Math.sin(this.liftT * PI) * 0.2; this.q.slerpQuaternions(_q, this.q0, k); }
  /** 顺着舌头滑出来，连底板一起，越往外越大 */
  _slide(k) {
    const q = this.spot; this.door.along(0.15 + 0.85 * k, _b); const z = 0.5 + (RACK.z - 0.5) * k, s = SMALL + (1 - SMALL) * easeOutBack(k), y = k >= 1 ? 0.04 : _b.y; this.rack.position.set(q.x + q.dx * z, y, q.z + q.dz * z); this.rack.scale.setScalar(s); this.size = s;
    const d = z + (RACK.gap - RACK.y * Math.sin(RACK.back)) * s; this.at.set(q.x + q.dx * d, y + RACK.y * s, q.z + q.dz * d); quat(this.q, RACK.back, q.yaw + PI); this.pos.set(this.rack.position.x, 0, this.rack.position.z);
  }
  pose() { this._slide(0); this._place(); }
  _place() { this.box.position.copy(this.at); this.box.quaternion.copy(this.q); this.box.scale.setScalar(this.st === 'tongue' ? this.size : 1); }
  /** 掉下来的螺丝：蹦两下，滚到脚边 */
  _bits(dt) {
    for (const b of this.bits) { if (b.t < 0) continue; b.t += dt; if (b.t > 7) { b.t = -1; b.m.visible = false; continue; } b.vy -= 14 * dt; b.y += b.vy * dt; if (b.y < 0.05) { b.y = 0.05; if (b.vy < -1.2) { this.S.audio.play('screwtink', { vol: Math.min(1, -b.vy / 4) }); b.vy *= -0.38; } else b.vy = 0; const f = Math.exp(-2.2 * dt); b.vx *= f; b.vz *= f; } b.x += b.vx * dt; b.z += b.vz * dt; b.m.position.set(b.x, b.y, b.z); const v = Math.hypot(b.vx, b.vz); b.m.rotation.set(b.m.rotation.x + v * dt * 16, Math.atan2(b.vx, b.vz) + PI / 2, 0, 'YXZ'); b.m.scale.setScalar(b.t > 6.4 ? Math.max(0.01, (7 - b.t) / 0.6) : 1); }
  }
  /** 现在该去哪：拧的时候指着那颗 */
  goal() { if (this.phase === 'out' && this.st === 'rack') { this._screw(this.left - 1, _a); return { x: _a.x, z: _a.z, y: 1.9, ic: 'drill' }; } return super.goal(); }
  home() { if (this.phase === 'home') return; this.S.player.ch.root.scale.y = 1; this.S.mult.clear('cam', 'deed'); this.st = 'home'; this.hide = false; this.eyes.clear(); super.home(); if (this.chip) this.chip.hidden = true; }
  roof() { const R = PART_FORM.plaque.roof, o = this.plate.root; this.box.quaternion.identity(); this.box.scale.setScalar(1); o.position.set(0, R.y, 0); o.rotation.set(R.rx, 0, R.rz); }
  leave() { super.leave(); this.S.player.ch.root.scale.y = 1; this.card.hidden = true; }
  dispose() { super.dispose(); this.plate?.dispose(); this.chip?.remove(); this.card?.remove(); }
}
