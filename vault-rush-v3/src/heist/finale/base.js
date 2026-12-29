// 零号金库前两幕的底座：每幕一张图、一串关口、走到头一扇猫头大门。默认导出 FinaleAct 就是插件 finale/base（game/run.js 装的）。
// 关口一关一个文件，继承 Gate，文件末尾 gate('关口 id', 类) 登记；一幕里不算关口的事（拖猫、扒车的保安）写成同样形状的类，用 part(幕, 类) 登记。这个文件不 import 任何一关。
// 三种过法：kit 带对了道具 → friend 店主来帮忙 → slow 笨办法。每帧现算（炸药用光了就掉到下一种），A.way(id) 看眼下是哪种，gate.how 是真正怎么过的。
// 规矩：前一关没过，后一关的门是实心的；离不了场，只能往里走；失手不扣东西，run.stuck 记下卡在哪一关，下回那家店主来（game/story.js 的 actDone）；过了的那一幕不用重来。
import * as THREE from 'three';
import { FINALE } from '../../data/tune/story.js';
import { ACT_FAIL, GATES } from '../../data/finale.js';
import { SHOP_AT } from '../../data/town.js';
import { gateState } from '../../game/story.js';
import { L } from '../../i18n.js';
import { clamp, dampAngle, smooth } from '../../core/util.js';
import { Folk } from '../../street/people/folk.js';
import { paperCat } from '../../art/goldcat.js';
import { bigCatDoor, liftGate, sixLock, slideDoor, ZERO } from '../../art/zeroSet.js';

const _v = new THREE.Vector3(), CLS = {}, PARTS = {}, GOODS = ['cage', 'crates', 'counting', 'plinth', 'generator'];
/** 登记一关 / 登记一幕里的别的事。Cls(S, A, cfg)：A 是下面的 FinaleAct，cfg 是地图 gates 里那一条 */
export const gate = (id, Cls) => { CLS[id] = Cls; };
export const part = (act, Cls) => { (PARTS[act] ||= []).push(Cls); };
export const gateClass = (id) => CLS[id];

/** 一关。子类按需要写：build start update(dt) rest() help(u,dt,H) goal() 和 HOOKS 里的任何钩子（prompt tool press aim lock flying noise guard drive caught label…），底座转给它 */
export class Gate {
  constructor(S, A, cfg) { this.S = S; this.A = A; this.cfg = cfg; this.id = cfg.id; this.d = GATES[cfg.id]; this.done = false; this.how = null; this.t = 0; }
  /** 地图上的格坐标 → 世界坐标 */
  pt(c) { return { x: this.S.grid.X(c[0]), z: this.S.grid.Z(c[1]) }; }
  /** 轮到这一关了没有 */
  get on() { return this.A.gate === this; }
  get way() { return this.A.way(this.id); }
  /** 带对了、而且还用得上（用光了的写 false） */
  kitOk() { const k = this.S.run.kit, crew = (k.crew || []).filter((c) => !c?.seat).length; return this.d.any.some((id) => k.items.includes(id)) && crew >= (this.d.crew || 0); }
  /** 金箭头指哪：{ x, z, y } */
  goal() { const p = this.pt(this.cfg.at); return { x: p.x, z: p.z, y: 2 }; }
  /** 这一关过了。how：真正用的是哪种过法 */
  pass(how = this.way) { if (this.done) return; this.done = true; this.how = how; this.A.passed(this, how); }
  /** 只当布景（踩点那晚）：摆成已经过了的样子 */
  rest() { this.done = true; }
  /** 手里拿一件这一关的东西：mesh 归你摆（跟着 P.hands），onDrop(how) 离了手怎么办 */
  carry({ kind = 'zero', name, icon = 'gloves', pose = 'two', heft = 6, onDrop, ...more }) {
    const P = this.S.player, G = this, h = { kind, gate: this.id, name, icon, pose, heft, release: (how) => { if (P.held === h) P.held = null; onDrop?.call(G, how, h); }, scatter: () => h.release('grab'), ...more }; P.held = h; this.S.audio.play('pickup'); return h;
  }
  /** 手里是不是这一关的东西 */
  get mine() { const h = this.S.player.held; return h?.gate === this.id ? h : null; }
  say(x, y, z, text, kind = 'info', size = 1.3) { this.S.ui.floatAt(_v.set(x, y, z), this.S.camera, text, kind, size); }
}

/** 这一关谁来帮忙：那家店的店主；车库的店主就是你自己，请棕熊代劳 */
const keeper = (d) => (d.shop === 'garage' ? 'bear' : SHOP_AT[d.shop].who);
/** 来帮忙的店主。没有碰撞，保安不理他。help(u) 从头到尾 FINALE.friend 秒 */
export class Helper {
  constructor(A, g) {
    const S = (this.S = A.S), p = g.pt(g.cfg.friend); this.A = A; this.g = g; this.who = keeper(g.d); this.m = Folk.make(this.who); this.m.root.visible = false; S.scene.add(this.m.root); S.warm.push(this.m.root);
    this.x = this.x0 = p.x; this.z = this.z0 = p.z; this.y = 0; this.yaw = Math.PI; this.act = null; this.speed = 0; this.talk = 0; this.u = -1; this.used = false; this.callT = 0.6; this.show = false;
  }
  say(text, kind = 'gold', size = 1.5) { this.m.root.updateMatrixWorld(true); this.S.ui.floatAt(this.m.head(_v).setY(this.y + this.m.height + 0.55), this.S.camera, text, kind, size); this.talk = 1.8; }
  /** 走过去：一秒 v 米，到了返回真 */
  walk(x, z, dt, v = 3.4) { const dx = x - this.x, dz = z - this.z, l = Math.hypot(dx, dz); this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), 12, dt); if (l <= v * dt) { this.x = x; this.z = z; this.speed = 0; return true; } this.x += (dx / l) * v * dt; this.z += (dz / l) * v * dt; this.speed = v; return false; }
  /** 照进度走一串路点 [[x,z],…]，k 0–1 */
  go(pts, k, dt) {
    let len = 0; const seg = []; for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(l); len += l; } let s = clamp(k, 0, 1) * len, i = 0; while (i < seg.length - 1 && s > seg[i]) s -= seg[i++];
    const a = pts[i], b = pts[i + 1], u = seg[i] ? clamp(s / seg[i], 0, 1) : 1, x = a[0] + (b[0] - a[0]) * u, z = a[1] + (b[1] - a[1]) * u, d = Math.hypot(x - this.x, z - this.z); if (d > 1e-4) this.yaw = dampAngle(this.yaw, Math.atan2(x - this.x, z - this.z), 16, dt); this.speed = dt > 0 ? d / dt : 0; this.x = x; this.z = z;
  }
  update(dt) {
    const { S, g } = this, P = S.player.pos, want = !this.A.still && (this.used || (!g.done && g.way === 'friend')); if (want !== this.show) { this.show = want; this.m.root.visible = want; if (want && S.t > 0.5) { S.puff(_v.set(this.x, 0, this.z), 8); S.audio.play('rl_psst'); } } if (!want) return;
    const d = Math.hypot(P.x - this.x, P.z - this.z); this.speed = 0; this.talk = Math.max(0, this.talk - dt);
    if (this.u >= 0 && this.u < 1) { this.u = Math.min(1, this.u + dt / FINALE.friend); g.help(this.u, dt, this); if (this.u >= 1 && !g.done) g.pass('friend'); }
    else if (g.done) { this.act = 'cheer'; this.face(P, dt); if (!this.used && !this.late) { this.late = true; this.say(L('……行，年轻人', '…Alright, kid.'), 'info', 1.3); } }
    else { this.act = 'wave'; this.face(P, dt); if (S.phase === 'play' && g.on && d < 5.5) { this.u = 0; this.used = true; this.say(L(...g.d.help)); S.audio.play('rl_friend', { vol: 0.8 }); } else if (g.on && d < 14 && (this.callT -= dt) <= 0) { this.callT = 3.2; this.say(L('这边，这边！', 'Over here!'), 'info', 1.1); } }
    this.m.root.position.set(this.x, this.y, this.z); this.m.root.rotation.y = this.yaw; this.m.animate(dt, { speed: this.speed, act: this.speed ? null : this.act, talk: this.talk > 0.3 ? 0.8 : 0 });
  }
  face(p, dt) { this.yaw = dampAngle(this.yaw, Math.atan2(p.x - this.x, p.z - this.z), 10, dt); }
  dispose() { this.m.dispose(); }
}

/** 关口的门：没开是实心的。A.open(id) 打开；art 是 zeroSet 里那扇，set(0–1) 摆样子 */
class Door {
  constructor(A, d) {
    const S = (this.S = A.S), G = S.grid, w = d.n * 2; this.id = d.id; this.kind = d.kind; this.x = G.X(d.at[0] + (d.n - 1) / 2); this.z = G.Z(d.at[1]); this.w = w; this.u = 0; this.want = 0; this.sec = 0.8; const face = d.kind === 'cat' ? 0.55 : 0; this.fz = this.z + face;
    const a = (this.art = d.kind === 'keys' ? sixLock() : d.kind === 'cat' ? bigCatDoor() : d.kind === 'twin' ? slideDoor(w) : liftGate(w)); this.set = a.set || a.open; a.root.position.set(this.x, 0, this.fz); if (d.kind === 'keys') a.root.rotation.y = Math.PI; S.level.root.add(a.root); this.set(0);
    this.solid = d.kind === 'cat' ? G.solidBox(this.x - w / 2, this.fz - 0.02, this.x + w / 2, this.fz + 0.9, { tag: 'zdoor', id: d.id, h: 3 }) : G.solidBox(this.x - w / 2, this.z - 0.35, this.x + w / 2, this.z + 0.35, { tag: 'zdoor', id: d.id, h: 3 });
  }
  open(sec = 0.8, now = false) { if (this.want) return; this.want = 1; this.sec = sec; if (this.kind !== 'cat') { this.solid.on = false; this.S.refreshPaths(); } if (now) { this.u = 1; this.set(1); } }
  update(dt) { if (this.want && this.u < 1) { this.u = Math.min(1, this.u + dt / this.sec); this.set(smooth(this.u)); } }
  dispose() { this.art.dispose?.(); }
}

export default class FinaleAct {
  static order = 240;
  /** 只要布景、不要玩法（踩点那一单）：继承它写 static still = true。门都开着、桥搭着、栏杆在、人睡着，离场照旧走车门 */
  static still = false;
  constructor(S) {
    const map = (this.map = S.level.map), still = (this.still = this.constructor.still), act = (this.act = S.run.plan.act || 0), T = FINALE['act' + act]; this.S = S; this.i = 0; this.t = 0; this.endT = -1; this.log = []; this.nagT = 0; this.wait = 0; this.hush = !still && !!T && !T.quiet; // 没写 quiet 的幕（第二幕）：钟先不走，套上绳子那一刻自己 A.hush = false; S.ring(…)
    if (T && !still) { S.run.time = S.time = T.quiet ?? S.time; Object.assign(S.guards.plan, { first: T.guards ?? 1, every: T.every ?? T.wave, add: 1, max: T.max ?? 4, speed: T.speed ?? 1 }); }
    this.gates = (map.gates || []).filter((c) => GATES[c.id] && CLS[c.id]).map((c) => new CLS[c.id](S, this, c)); this.parts = still ? [] : (PARTS[act] || []).map((C) => new C(S, this)); this.all = [...this.gates, ...this.parts]; this.gate = still ? null : this.gates[0] || null; this.friends = {}; this.helpers = [];
    const A = this; if (!still) S.mods.provide('zero', { get act() { return A.act; }, get gate() { return A.gate?.id || null; }, get log() { return A.log; }, way: (id) => A.way(id), get left() { return A.gates.filter((g) => !g.done).length; } });
  }
  /** 眼下这一关怎么过：kit | friend | slow */
  way(id) { const g = this.gates.find((o) => o.id === id); return g?.kitOk() ? 'kit' : this.friends[id] ? 'friend' : 'slow'; }
  get cat() { return this.doors.find((d) => d.kind === 'cat'); }

  // ---------------------------------------------------------------- 搭景
  build() {
    const S = this.S, G = S.grid, F = G.front; this.doors = (this.map.doors || []).map((d) => new Door(this, d)); this.low = {}; for (const l of this.map.low || []) this.low[l.id] = { ...l, x0: G.X(l.box[0]), z0: G.Z(l.box[1]), x1: G.X(l.box[2]), z1: G.Z(l.box[3]) };
    if (!this.still) for (const [id, how] of Object.entries(gateState(S.state.d, null))) this.friends[id] = how === 'friend';
    if (!S.level.entries.length && F) for (const s of [-1, 1]) S.level.entries.push({ x: F.x + s * 1.5, z: F.z - 1.2, s: 0, in: { x: F.x + s * 1.5, z: F.z + 1.6 }, leaf: [], lamp: { emissiveIntensity: 0 }, open: 0, want: 0 }); // 零号金库的图没有侧门：增援从正门进来
    for (const o of this.all) o.build?.(); for (const g of this.gates) if (this.friends[g.id] && !this.still) this.helpers.push(new Helper(this, g));
    if (this.still) { for (const d of this.doors) if (d.kind !== 'cat') d.open(0, true); for (const g of this.gates) g.rest?.(); } else { this._mark(); if (this.cat) this._catBuild(); if (this.map.spawn) { S.player.pos.set(G.X(this.map.spawn[0]), 0, G.Z(this.map.spawn[1])); S.cam.home(); } }
    S.refreshPaths();
  }
  /** 指路的金箭头：一上一下，走到跟前就收起来 */
  _mark() { const m = new THREE.MeshBasicMaterial({ color: '#ffc23d' }), c = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.6, 4), m); c.rotation.x = Math.PI; c.visible = false; c.userData.solo = true; this.mark = c; this.S.scene.add(c); this.S.warm.push(c); }
  hud() { if (this.still) return; const e = this.S.hud.e; for (const k of ['right', 'load']) if (e[k]) e[k].style.display = 'none'; } // 今晚不搬货：总价和车厢都不用看
  start() {
    const S = this.S, A = this; if (!this.still) { let own = null; Object.defineProperty(S.tut, 'goal', { configurable: true, get: () => own || A.goal(), set: (v) => { own = v; } }); const H = S.hud, edge = H._edge.bind(H); H._edge = (el, ...a) => { if (el === H.e.arrow) el.hidden = true; else edge(el, ...a); }; /* 手里抱着钥匙、金砖时别指面包车：这两幕只往前走 */ S.bus.emit('zero:act', { n: this.act }); this.card(); }
    for (const o of this.all) o.start?.();
  }
  /** 上面那张步骤卡：第几关、叫什么、眼下最快的过法一句话 */
  card() { const g = this.gate, S = this.S; this.said = g ? this.way(g.id) : 'cat'; if (g) S.hud.tut({ n: this.i + 1, total: this.gates.length, title: L(...g.d.name), text: g.hint?.() || L(...g.d.tip[this.said]) }); else if (this.cat) S.hud.tut({ n: this.gates.length, total: this.gates.length, title: L('猫头大门', 'The Big Cat Door'), text: L('走到门前，按住动作', 'Walk up to it and hold Use') }); else S.hud.tut(null); }
  goal() { if (this.S.phase !== 'play') return null; const q = this.gate ? this.gate.goal() : this.parts.reduce((a, p) => a || p.goal?.(), null) || this._catGoal(); return q ? { ic: 'gloves', y: 2, ...q } : null; }

  // ---------------------------------------------------------------- 关口
  /** 一关过了（Gate.pass 叫） */
  passed(g, how) {
    const S = this.S; this.log.push({ id: g.id, way: how, t: +(S.t - (S._t0 || 0)).toFixed(2) }); S.bus.emit('zero:gate', { id: g.id, way: how }); S.audio.play('stepdone'); S.hud.tut({}, true); if (g.mine) S.carry.release('put'); /* 手里还拿着这一关的东西：用不上了 */ if (this.gate !== g) return;
    while (this.gate?.done) this.gate = this.gates[++this.i] || null; this.wait = 0.8; if (!this.gate && this.cat) this._catCall();
  }
  door(id) { return this.doors.find((d) => d.id === id); }
  open(id, sec) { this.door(id)?.open(sec); }
  update(dt, raw) {
    const S = this.S; this.t += dt; if (S.phase === 'busted') return this._busted(); for (const d of this.doors) d.update(dt); for (const o of this.all) { o.t = (o.t || 0) + dt; o.update?.(dt, raw); } for (const h of this.helpers) h.update(dt); if (this.still) return;
    const hd = S.player.held ? '' : 'none'; if (hd !== this._hd) S.hud.e.stat.style.display = this._hd = hd; // 空着手的时候背包条是空的 0/64，今晚用不上，收起来；抱着钥匙、拉着绳子再出来
    if (this.wait > 0) { if ((this.wait -= dt) <= 0) this.card(); } else if (S.phase === 'play' && this.gate && this.way(this.gate.id) !== this.said) this.card();
    const g = S.phase === 'play' ? this.goal() : null, P = S.player.pos, far = g && Math.hypot(g.x - P.x, g.z - P.z); this.mark.visible = !!g && far > 1.4; if (this.mark.visible) { this.mark.position.set(g.x, (g.y || 2) + 0.55 + Math.abs(Math.sin(S.t * 4)) * 0.35, g.z); this.mark.rotation.y = S.t * 2.4; }
    if (this.nagT > 0) this.nagT -= dt; this._catUpdate(dt);
  }
  /** 车门：最后一票只往里走。走不了，也不亮 */
  prompt(t) { if (!this.still && t.kind === 'leave') t.rd = 0; for (const o of this.all) o.prompt?.(t); }
  /** 冲着金子按动作：今晚不搬 */
  press(t) {
    for (const o of this.all) if (o.press?.(t)) return true; if (t || this.still || this.nagT > 0 || this.S.player.held) return false;
    const P = this.S.player.pos, G = this.S.grid, q = this.map.props.find(([k, x, z]) => GOODS.includes(k) && Math.hypot(G.X(x) - P.x, G.Z(z) - P.z) < 2.4); if (!q) return false; this.nagT = 1.6; this.S.floatP(L('今晚不搬这个', 'Not tonight.'), 'info', 1.2); this.S.audio.play('deny'); return true;
  }

  clock(dt) { if (this.hush) return true; for (const o of this.all) if (o.clock?.(dt)) return true; return undefined; }

  // ---------------------------------------------------------------- 一幕的头尾
  /** 这一幕过了：再没有失手，也不记账。sec 秒后换幕（中间留给门的演出） */
  clear(sec = 1.6) { const S = this.S; if (S.phase !== 'play') return; this.endT = sec; S.cancelBusy(); S.player.held && S.carry.release('put'); S.phase = 'act'; S.player.vx = S.player.vz = 0; S.input.setLayout(null); S.hud.tut(null); this.ok = true; }
  leave(ok) { const r = this.S.run; if (this.still) return; if (!ok) r.stuck = this.gate?.id || null; r.zero = { act: this.act, ok, gates: this.log.slice() }; for (const o of this.all) o.leave?.(ok); }
  _busted() { if (this.told) return; this.told = true; const a = ACT_FAIL[clamp(this.act, 1, 3) - 1]; this.S.ui.banner(L('今晚先到这儿', "That's it for tonight"), L(...a), 'bad', 2600); }

  // ---------------------------------------------------------------- 猫头大门：六样真货一起亮
  _catBuild() {
    const S = this.S, [x, z] = this.map.goal, p = (this.at = { x: S.grid.X(x), z: S.grid.Z(z) }), c = (this.paper = paperCat(6)), D = this.cat; c.root.visible = false; c.root.scale.setScalar(0.8); S.scene.add(c.root); S.warm.push(c.root); this.prog = 0; this.lit = 0; this.pc = { x: 0, z: 0, u: -1 };
    this.tgt = S.interact.add({ x: p.x, z: p.z, y: 2.6, r: 2.1, pri: 1, kind: 'zgate', ic: 'star', mode: 'hold', near: (px, pz) => Math.hypot(Math.max(0, Math.abs(px - D.x) - 2.4), Math.max(0, pz - p.z)), ready: (t) => { if (this.gate) return 0; t.verb = L('把六样真货亮给它看', 'Show it the six real parts'); t.touch = L('亮出来', 'Show'); t.sub = ''; t.val = 0; t.prog = this.prog; return 1; }, hold: (t, dt) => this._catShow(t, dt), up: (t) => { if (this.endT < 0) { t.prog = this.prog = 0; this._light(0); } } });
  }
  _catGoal() { return this.cat && !this.gate ? { x: this.at.x, z: this.at.z, y: 2.2, ic: 'star' } : null; }
  /** 最后一关过了：纸箱猫自己踩着小板车滑进来 */
  _catCall() { const g = this.gates[this.gates.length - 1], p = g.pt(g.cfg.at); this.pc = { x: p.x, z: p.z, u: 0 }; this.paper.root.visible = true; this.S.audio.play('zroll'); }
  _catUpdate(dt) {
    if (!this.cat) return; const S = this.S, q = this.pc, c = this.paper; c.tick(dt); if (q.u >= 0 && q.u < 1) q.u = Math.min(1, q.u + dt / 1.7); const u = smooth(clamp(q.u, 0, 1)), z0 = this.at.z + 1.7; c.root.position.set(q.x + (this.at.x + 2.7 - q.x) * u, 0.05, z0); c.root.rotation.y = q.u < 1 ? Math.PI / 2 : Math.PI + 0.35;
    if (this.endT < 0) return; if ((this.endT -= dt) <= 0) { this.endT = 1e9; S._finalize(true, 'act'); S._end(); }
  }
  _light(k) { for (let i = 0; i < 6; i++) { const on = i < k ? 1 : 0; this.cat.art.light(i, on * 1.6); } const c = this.paper; c.light('gold', k * 0.16); c.light('eye', k > 2 ? 1 : 0.4); c.light('paw', k > 4 ? 0.9 : 0); this.lit = k; }
  _catShow(t, dt) {
    const S = this.S; t.prog = this.prog = Math.min(1, this.prog + (dt * S.mult.get('act')) / FINALE.show); S.player.act('grab', 0.1); const k = Math.min(6, Math.floor(this.prog * 6.4)); if (k > this.lit) { this._light(k); S.audio.play('zpart' + k); S.engine.shake(0.08); }
    if (this.prog < 1) return; this.clear(FINALE.jaw + 0.6); S.interact.remove(t); this.cat.open(FINALE.jaw); S.audio.play('zjaw'); S.engine.shake(0.6); S.fx.emit('dust', _v.set(this.cat.x, 0.4, this.cat.fz + 1.2), 26, { speed: 3.4, up: 2 }); S.fx.emit('star', _v.set(this.cat.x, 1.8, this.cat.fz + 1.2), 20, { speed: 4, up: 3 }); S.ui.banner(L('门张嘴了', 'It opens wide'), L('猫就在里面', 'The cat is in there'), 'gold', 1800);
  }
  dispose() { for (const h of this.helpers) h.dispose(); for (const o of this.all) o.dispose?.(); for (const d of this.doors || []) d.dispose(); this.paper?.dispose(); }
}
// 其余钩子原样转给每一关：first 类的谁先答应算谁的，call 类的都叫一遍，fold 类的传一圈
const P = FinaleAct.prototype;
for (const k of ['hold', 'aim', 'tool', 'lock', 'label', 'flying', 'dock', 'ring', 'drive', 'caught']) P[k] = function (a, b, c, d) { for (const o of this.all) { const r = typeof o[k] === 'function' && o[k](a, b, c, d); if (r) return r; } return undefined; };
for (const k of ['noise', 'alarm', 'guard', 'grabbed', 'freed', 'landed', 'dropped', 'lift', 'clockOut']) P[k] = function (a, b, c) { for (const o of this.all) o[k]?.(a, b, c); };
for (const k of ['vision', 'prefer']) P[k] = function (v, a) { for (const o of this.all) { const r = o[k]?.(v, a); if (r !== undefined) v = r; } return v; };
export { ZERO };
