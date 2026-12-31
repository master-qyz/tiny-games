// 猫头门和大活底座。默认导出的 CatGate 是平日那扇：闭着眼，敲一下眨一下。大活那晚由 big/<哪件>.js 顶替它：门会醒，那一件从嘴里出来。
// 一件大活 = 继承 BigJob，写 static part（data/bigjobs.js、tune BIG 里的键）、static push（推着滚的写 true；抱在怀里的写 false：能扑车、进装卸区自己上车）和下面这些：
//   make()              造那一件，放进 this.box（原点在地面）。build 时调，之后不许再新建材质
//   out()               舌头伸到底、那一件送到面前：放到哪、怎么拿
//   move(dt,mx,mz,run)  搬着的时候每帧怎么动，返回速度；held 要带的别的字段写在 hands()。抱着走的直接用 stroll()
//   hit(g)              保安扑中了人，返回真 = 它替人挡下来了
//   act()               搬着的时候按动作键干什么（抛键是离手，走 lay；写了 static own = true 的归它自己，在 tick 里读 S.input.btn('throw')）；keys() 触屏按钮上的 { action:[字, 图标], throw:[字, 图标] }，hint() 键盘上写在名字后面
//   lay(how)            离了手怎么放：put 按了抛键 | grab 被扑散 | hit 替人挡了 | bump 撞翻 | go 松手
//   tick(dt) pose() roof()  每帧自己的事、摆一次样子、摆成绑在车顶的样子
// 底座管的：开门、阶段、响铃（bell，只响一次）、装车（home）、给追逐和 HUD 看的 S.api.big、失手。阶段不存档：整单失手，那一件自己回猫头里，下次再来
//   wait 门还没开 → open 张嘴 → out 出来了还没拿到手 → move 搬着 ⇄ rest 放在地上 → home 上车了
import * as THREE from 'three';
import { BIG } from '../../data/tune/story.js';
import { CHASE } from '../../data/tune/chase.js';
import { BIGJOBS } from '../../data/bigjobs.js';
import { L } from '../../i18n.js';
import { keyedText } from '../../core/keys.js';
import { easeOutBack, damp, dampAngle, wrapAngle } from '../../core/util.js';
import { catDoor, CATDOOR } from '../../art/catdoor.js';

const PASS = new Set(['leap', 'door', 'kick', 'bar', 'lever', 'dog']); // 抱着那一件也照常能按的：扑车、踢门、砸闸、拉闸、甩狗
const FACE = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }, HALF = { '%': 0.55, '#': 0.35 }, KNOCK = 1.6, _v = new THREE.Vector3(); // 两种墙半厚；离门脸多近能敲
/** 今晚这家的猫头门在哪：x z 贴着墙面的那一点，fx fz 门脸，dx dz 朝哪 | null（特殊地点、还没标位置的图） */
export function spotOf(S) {
  const c = S.level.map.cat; if (!c) return null; const G = S.grid, [dx, dz] = FACE[c.face], t = HALF[G.at(c.at[0], c.at[1])] ?? HALF['#'], x = G.X(c.at[0]) + dx * t, z = G.Z(c.at[1]) + dz * t;
  return { x, z, dx, dz, yaw: Math.atan2(dx, dz), fx: x + dx * CATDOOR.d, fz: z + dz * CATDOOR.d };
}

export default class CatGate {
  static order = 240;
  constructor(S, awake = false) { this.S = S; this.spot = spotOf(S); this.awake = awake; this.kT = 0; this.door = null; }
  build() {
    const S = this.S, q = this.spot; if (!q) return; const d = (this.door = catDoor({ awake: this.awake })), w = CATDOOR.w / 2, a = [q.x, q.fx].sort((m, n) => m - n), b = [q.z, q.fz].sort((m, n) => m - n), t = 0.02;
    d.root.position.set(q.x, 0, q.z); d.root.rotation.y = q.yaw; S.level.root.add(d.root); S.areas?.own?.(d.root, q.fx + q.dx * 0.5, q.fz + q.dz * 0.5); d.eyes(1); S.warm.push(...this._warm()); if (!this.awake) d.eyes(0);
    q.dx ? S.grid.solidBox(a[0] - t, q.z - w, a[1], q.z + w, { tag: 'prop', id: 'catdoor', h: CATDOOR.h }) : S.grid.solidBox(q.x - w, b[0] - t, q.x + w, b[1], { tag: 'prop', id: 'catdoor', h: CATDOOR.h }); S.refreshPaths();
    this.gate = S.interact.add({ x: q.fx, z: q.fz, y: 2.9, r: KNOCK, pri: -0.4, kind: 'catdoor', ic: 'gloves', near: (x, z) => this._near(x, z), ...this._target() });
  }
  /** 藏着的几张网格，黑幕里先露一面 */
  _warm() { const l = []; this.door.root.traverse((o) => { if (o.isMesh && !o.visible) l.push(o); }); return l; }
  /** 离门脸多远：门脸是一条两米多宽的边，站在侧面、墙后面不算 */
  _near(x, z) { const q = this.spot, a = (x - q.fx) * q.dx + (z - q.fz) * q.dz, b = Math.abs((x - q.fx) * q.dz - (z - q.fz) * q.dx); return a < -0.2 ? 99 : Math.hypot(Math.max(0, a), Math.max(0, b - CATDOOR.w / 2 + 0.3)); }
  _target() { return { mode: 'tap', ready: (t) => { if (this.S.player.held) return 0; t.verb = L('敲一敲', 'Knock'); t.touch = L('敲', 'Knock'); t.sub = ''; t.val = 0; return this.kT > 0 ? 0 : 1; }, down: () => this._knock() }; }
  _knock() { const S = this.S, q = this.spot; if (this.kT > 0) return; this.kT = 1; S.player.act('grab', 0.2); S.audio.play('catknock'); S.ui.floatAt(_v.set(q.fx, 2.7, q.fz), S.camera, L('还不是时候', 'Not tonight'), 'info', 1); }
  update(dt) { if (this.kT > 0) { this.kT = Math.max(0, this.kT - dt / 0.8); this.door.blink(1 - this.kT); } }
  dispose() { this.door?.dispose(); }
}

export class BigJob extends CatGate {
  static part = ''; static icon = 'gold'; static push = true; static own = false;
  constructor(S) {
    super(S, true); const id = (this.which = this.constructor.part), B = this; this.d = BIGJOBS[id]; this.T = BIG[id]; this.phase = 'wait'; this.t = 0; this.rung = false; this.shield = 1;
    /** 那一件：不要钱、不占格。q 故意空着，HUD 就不会给它显示“完好几成” */
    this.item = S.take.lay('part', { kind: 'big', how: 'cat' }); this.item.part = id; this.item.q = undefined; this.pos = new THREE.Vector3(); this.box = new THREE.Group(); this.box.name = 'big:' + id; this.held = null;
    S.mods.provide('big', { id, item: this.item, get phase() { return B.phase; }, get carrying() { return B.phase === 'move'; }, get radius() { return (B.T.r || 0.4) + 0.05; }, get goal() { return B.goal(); }, onHit: (g) => B.hit(g) });
  }
  build() {
    super.build(); if (!this.spot) return; const S = this.S; this.make(); S.scene.add(this.box); const q = this.spot, tip = this.door.tip.position; this.pos.set(q.x + q.dx * tip.z, tip.y, q.z + q.dz * tip.z); this.box.position.copy(this.pos); this.box.rotation.y = q.yaw; this.box.visible = false; S.warm.push(this.box); this.pose(); this.warmAt(this.box);
    if (S.areas?.under?.(q.fx + q.dx * 0.5, q.fz + q.dz * 0.5)) this._peek();
  }
  /**
   * 黑幕里那一帧先摆到人跟前：离得远的东西不投影，投影那一份着色器就编不到，等门开了才编会顿一下。开门时 pose() 摆回去。
   * 投影材质一件一份：three 默认全场共用一份，带不带贴图看它前头画的是谁，次序一变又得另编
   */
  warmAt(o) { const s = this.S.grid.start; o.position.set(s.x, 0, s.z); o.traverse((m) => { if (m.isMesh && m.castShadow && !m.customDepthMaterial) (this.cast ||= []).push((m.customDepthMaterial = new THREE.MeshDepthMaterial())); }); }
  dispose() { super.dispose(); this.cast?.forEach((m) => m.dispose()); }
  /** 门在盖着的房间里：盖板上也透出两只亮眼睛，离得多远都知道在哪 */
  _peek() { const q = this.spot; let e = null; this.door.root.traverse((o) => { if (o.name === 'catdoor:eye') e = o; }); const m = (this.peek = new THREE.Mesh(e.geometry, e.material)); m.name = 'catdoor:peek'; m.userData.solo = true; m.rotation.set(-Math.PI / 2, q.yaw, 0, 'YXZ'); m.position.set(q.fx + q.dx * 0.4, 2.1, q.fz + q.dz * 0.4 + CATDOOR.eye[1]); this.S.scene.add(m); }
  /** 开场那句话；指路借教学那根金箭头：教学没在教的时候，它指的就是这一件（画面边上那枚带米数的指针照着它画） */
  start() {
    const p = this.S.run.plan, B = this; if (!this.spot) return; let own = null; Object.defineProperty(this.S.tut, 'goal', { configurable: true, get: () => own || B.goal(), set: (v) => { own = v; } });
    this.S.ui.toast(p.ease && p.say ? L(...p.say) : L('猫头门的眼睛亮了', 'The cat door is awake'), 'gold', 3000);
  }

  // ---------------------------------------------------------------- 开门
  _target() {
    const B = this, S = this.S; return {
      mode: 'hold', ic: 'lock', pri: 0.2,
      ready: (t) => { if (B.phase !== 'wait') return 0; t.verb = L('插进猫尾巴钥匙', 'Use the cat-tail key'); t.touch = L('开门', 'Open'); t.val = 0; t.busy = !!S.player.held; t.sub = t.busy ? L('先把手空出来', 'Empty your hands first') : L('它一醒，铃就快了', 'Once it wakes, the bell is close'); return t.busy ? 2 : 1; },
      down: (t) => { t.prog = 0; this.purr = 0; }, up: (t) => { t.prog = 0; this.door.shake(0); },
      hold: (t, dt) => { t.prog = (t.prog || 0) + (dt * S.mult.get('act')) / BIG.open; S.player.act('grab', 0.1); const n = t.prog > 0.55 ? 2 : t.prog > 0.1 ? 1 : 0; if (n > this.purr) { this.purr = n; S.audio.play('catpurr', { rate: n > 1 ? 1.12 : 1 }); } this.door.shake(Math.min(1, t.prog * 1.4), S.t); if (t.prog >= 1) this._open(); },
    };
  }
  _open() { const S = this.S; S.interact.remove(this.gate); this.phase = 'open'; this.t = 0; this.pose(); this.box.visible = true; S.audio.play('catjaw'); S.engine.shake(0.35); S.fx.emit('dust', _v.set(this.spot.fx, 0.4, this.spot.fz), 14, { speed: 2.4, up: 1.4 }); S.bus.emit('big:open', { id: this.which }); }
  /** 张嘴：先抖一下，掀起来弹一弹，舌头再伸出来 */
  _jaw() {
    const u = Math.min(1, this.t / BIG.jaw), D = this.door, a = Math.min(1, u / 0.5), b = Math.max(0, (u - 0.4) / 0.6); D.open(easeOutBack(a)); if (b > 0 && !this._out) { this._out = true; this.S.audio.play('cattongue'); } D.tongue(b * b * (3 - 2 * b)); if (u < 1) return;
    this.phase = 'out'; this.t = 0; this.out(); this.S.bus.emit('big:out', { id: this.which }); this.S.ui.banner(L(...this.d.name), L(...this.d.say), 'gold', 2200);
  }

  // ---------------------------------------------------------------- 拿在手里、放下
  /** 上手。more：子类自己要带的字段（pose heft …） */
  hands(more = {}) {
    const S = this.S, P = S.player, B = this; this.phase = 'move'; P.running = false;
    this.held = P.held = { kind: 'big', item: this.item, icon: this.constructor.icon, get name() { return B._name(); }, drive: (dt, mx, mz, run) => this.move(dt, mx, mz, run), release: (how) => (how === 'board' ? this.home() : how === 'put' && this.constructor.own && this._byKey() ? this._stay() : this.drop(how)), scatter: () => this.drop('grab'), ...more };
    if (this.rung) this._hunt();
  }
  /** 手里那一行字：名字，键盘和手柄上再写两个键干什么 */
  _name() { const n = L(...this.d.name); return this.S.input.touch ? n : `${n} · ${keyedText(this.hint())}`; }
  /** 是不是抛键叫放手的（抱着人开走、被人撞开也走 release，那些照放） */
  _byKey() { const b = this.S.input.btn('throw'); return this.S.phase === 'play' && (b.pressed || b.down || b.released); }
  /** 抛键归那一件自己管（static own）：东西留在手上。搬货那边放完手会把原来那份清掉，换一份一样的接着拿 */
  _stay() { this.held = this.S.player.held = Object.defineProperties({}, Object.getOwnPropertyDescriptors(this.held)); }
  /** 离手：how = put 自己放的 | grab 被扑散的 | go 松手让它走 */
  drop(how) { const P = this.S.player; if (P.held === this.held) P.held = null; this.held = null; if (this.phase === 'move') this.phase = 'rest'; this.lay(how); }
  /** 动作键：搬着的时候归那一件管，别的目标不抢 */
  press(t) { if (this.phase !== 'move' || t?.kind === 'catdoor' || (!this.constructor.push && t && !t.dim && PASS.has(t.kind))) return false; this.act(); return true; }
  label(n) { if (this.phase !== 'move' || n === 'tool') return null; const t = this.S.interact.cur, k = n === 'action' && !this.constructor.push && t && !t.dim && PASS.has(t.kind) ? null : this.keys()[n]; return k ? { text: k[0], ic: k[1], busy: k[2] } : null; }
  prompt(t) { if (t.kind !== 'leave' || this.phase === 'home' || !this.spot) return; if (this.phase === 'move') { t.rd = 2; t.sub = L('先把它送上车', 'Load it first'); t.val = 0; } else if (t.rd === 1) t.sub = L('那一件还没上车', "You don't have it yet"); }
  /** 那一件还掉在地上，人在车尾被追：照样扑得走，但先说清楚它没上车 */
  prefer(best) { if (best?.kind === 'leap' && this.phase !== 'home' && this.phase !== 'move') best.sub = L('那一件还没上车', "You don't have it yet"); return best; }
  /** 现在该去哪：没开门指门，掉在地上指它，搬着指车尾 */
  goal() { const v = this.S.van.at, q = this.spot, m = this.phase; return !q || m === 'home' || m === 'open' ? null : m === 'wait' ? { x: q.fx, z: q.fz, y: 2.6, ic: 'lock' } : m === 'move' ? { x: v.x, z: v.rear + 1.2, y: 1.6, ic: 'tab_van' } : { x: this.pos.x, z: this.pos.z, y: 1.6, ic: this.constructor.icon }; }

  /**
   * 抱着走：起停、滑墙、转身和平常一样，只是最快 v 米/秒、人加货一共 r 粗。撞墙叫 bump(多狠)。返回速度
   */
  stroll(dt, mx, mz, v, r) {
    const S = this.S, P = S.player, st = P.st, M = S.mult, m = P.busy?.lock ? 0 : Math.min(1, Math.hypot(mx, mz)), sp = v * M.get('move') * P.slow * m, k = (m ? 9 : 11) * M.get('grip'), ox = P.vx, oz = P.vz, l = Math.hypot(mx, mz) || 1;
    P.vx = damp(P.vx, (mx / l) * sp, k, dt); P.vz = damp(P.vz, (mz / l) * sp, k, dt); P.pos.x += P.vx * dt; P.pos.z += P.vz * dt; P.running = false; P.stamina = Math.min(st.stamina, P.stamina + st.regen * dt);
    if (S.grid.resolve(P.pos, r)) { const nx = S.grid.nx, nz = S.grid.nz, vn = P.vx * nx + P.vz * nz; if (vn < 0) { P.vx -= vn * nx; P.vz -= vn * nz; if (vn < -2) this.bump(-vn); } }
    P.pos.y = 0; const kk = 1 - Math.exp(-28 * dt); P.ax += ((P.vx - ox) / dt - P.ax) * kk; P.az += ((P.vz - oz) / dt - P.az) * kk; const y0 = P.yaw; if (P.busy?.yaw !== undefined) P.yaw = dampAngle(P.yaw, P.busy.yaw, 16, dt); else if (m > 0.05) P.yaw = dampAngle(P.yaw, Math.atan2(mx, mz), 11, dt);
    P.turn = damp(P.turn, wrapAngle(P.yaw - y0) / dt, 18, dt); return Math.hypot(P.vx, P.vz);
  }

  // ---------------------------------------------------------------- 响铃、追逐
  /**
   * 只响一次。追逐（派人、断路、脚印）按“镇店货被拿起”的规矩来，从手碰到它那一刻算起：
   * 搬着的时候响的，当场就追；它自己跑出去响的，头一波保安先等着，扶住了再按离车多远掐着点进门。一直不去扶，等够 BIG.grace 秒他们照样来
   */
  bell(why) {
    if (this.rung) return; this.rung = true; const S = this.S, D = S.guards, C = S.api.chase, on = this.phase === 'move'; if (on) { C?.holdItem(true); this._hunt(); }
    S.ring('big', { force: true }); C?.holdItem(false); if (!on && D.wave === 0) { D.wave = 1; D.waveT = BIG.grace; } S.bus.emit('big:ring', { id: this.which, why });
  }
  /** 开始当镇店货来追，一单一次 */
  _hunt() { const C = this.S.api.chase; if (!C || this.hunted) return; this.hunted = true; C.take(this.item, { push: this.constructor.push, radius: (this.T.r || 0.4) + 0.05, onHit: (g) => this.hit(g) }); }
  /** 追逐那边会先问 onHit；没装追逐的时候自己来 */
  caught(g) { return !this.S.api.chase && this.phase === 'move' && this.hit(g); }

  // ---------------------------------------------------------------- 上车
  /** 离车尾那条边多远；人在车两侧不算 */
  tail(x = this.pos.x, z = this.pos.z) { const V = this.S.van.at, dz = z - V.rear; return dz < -0.4 ? 99 : Math.hypot(Math.max(0, Math.abs(x - V.x) - 0.9), Math.max(0, dz)); }
  /** 装上车：0 元、不占格，绑车顶。roof() 由子类把模型摆成绑着的样子 */
  home() {
    if (this.phase === 'home') return; const S = this.S, P = S.player; if (P.held === this.held) P.held = null; this.held = null; this.phase = 'home'; _v.copy(this.box.position); this.roof();
    S.van.load(this.item, { from: _v, h: { type: 'part', mesh: this.box }, dur: 0.75, spin: 0, landed: () => { this.box.position.set(0, 0, 0); this.box.rotation.set(0, 0, 0); S.van.mount(this.box); } }); /* 飞过去用的是场景里的坐标，绑上车顶要归零 */ S.run.bigHome = true; S.audio.play('bigload'); S.engine.shake(0.3); S.fx.emit('star', _v.setY(1.2), 26, { speed: 3.4, up: 3.4 }); S.floatV(L('非卖品', 'Not for sale'), 'gold', 1.25);
    S.ui.toast(L(`${this.d.name[0]}上车了，带回家才算数`, `${this.d.name[1]} is loaded. Now get it home.`), 'gold', 2800); S.bus.emit('big:home', { id: this.which });
  }
  /** 抱着的那种：进了装卸区先等一等，给人留出抱着扑进去的工夫，再自己上车 */
  _dockT(dt) { if (this.constructor.push || this.phase !== 'move') { this.dT = 0; return; } const P = this.S.player.pos; this.dT = this.S.van.inZone(P.x, P.z) ? (this.dT || 0) + dt : 0; if (this.dT > CHASE.linger) this.home(); }
  leave() { if (this.phase !== 'home') this.S.bus.emit('big:lost', { id: this.which }); }

  update(dt) {
    if (!this.spot) return; const D = this.door, S = this.S; this.t += dt; D.eyes(this.phase === 'wait' ? 1.1 + Math.sin(S.t * 2.1) * 0.25 : 1.4); if (this.peek) this.peek.visible = !!S.areas?.under?.(this.spot.fx + this.spot.dx * 0.5, this.spot.fz + this.spot.dz * 0.5);
    if (this.phase === 'open') this._jaw(); else if (this.phase !== 'wait' && this.phase !== 'home') { this.tick(dt); if (this.phase === 'move' && !this.rung && this.tail() < (this.T.gate ?? BIG.gate)) this.bell('gate'); this._dockT(dt); } // 一路没出声：过了大厅正门那道感应器也得响
  }
  tick() {} pose() {} bump() {} hint() { return L('{throw} 放下', '{throw} Drop'); } keys() { return { action: ['', this.constructor.icon], throw: [L('放下', 'Drop'), 'toss'] }; } roof() {} hit() { return false; } act() {}
}
