// 大活三 · 会亮的左眼（珠宝交易行）：盘子里九只一样的琥珀眼睛，只有一只是真的。教：黑里看东西
// 走廊北墙上有把电闸，按住拉下来全黑一阵：假的光稳不住、一闪一闪各闪各的；真的那只光稳、会眨眼、瞳孔跟着你走。拿错碎成一把玻璃糖（能卖），扣安静时间，第三次拿错直接响铃。
// 不关灯硬猜也行；带了放大镜，亮着灯真的那只头上也有光圈。拿着它照亮前面一片，被扑第一下它瞪眼闪白光。响铃以后电闸还能再拉一次。数在 tune/story.js 的 BIG.eye
import * as THREE from 'three';
import { L } from '../../i18n.js';
import { BIG_SPOTS } from '../../data/spots.js';
import { clamp, damp, dampAngle, easeOutBack, h, wrapAngle } from '../../core/util.js';
import { cachedMesh, cyl, box, soft, sphere, torus } from '../../art/kit.js';
import { catPart, PART_FORM } from '../../art/goldcat.js';
import { geoOf, into } from '../../art/gpt/index.js';
import { tint } from '../../art/retint.js';
import { CATDOOR } from '../../art/catdoor.js';
import { Fan } from '../hazards.js';
import { TAP } from '../interact.js';
import { Dark } from '../mods/night/blackout.js';
import { BigJob } from './base.js';
import './big.css';

/** 托盘：w 边长、t 厚、gap 眼睛之间隔多远、y 眼珠中心多高、z 盘子中心离墙多远；knife 电闸挂多高、支点在板上多高、往外多少 */
export const TRAY = { w: 1.42, t: 0.09, gap: 0.46, y: 0.3, z: 1.78 }, KNIFE = { y: 1.02, pivot: [0.3, 0.11], up: 0, half: 0.35, down: 1.5 };
const PI = Math.PI, HOLD = 0.62, UP = 0.92, DOCK = 2.4, SMALL = 0.7, FACE = -0.62; // 抱着时在身前多远、多高；离车尾几米能直接装；盘子在嘴里先缩成多大；放着的时候眼睛往上仰多少
const _a = new THREE.Vector3(), _b = new THREE.Vector3();

// ---------------------------------------------------------------- 模型初稿：尺寸、原点、会动的节点已定，样子等 GPT 的（接口写在 progress/4G.md）
/** 九格托盘。原点在底面正中，边长 TRAY.w；每格一只浅窝，窝心就是眼睛的 x z */
export function trayGeo(k) {
  const { w, t, gap } = TRAY; k.add(soft(w, t, w, 0.04, 2), '#d9973a', 'brass', { y: t / 2 }); k.add(box(w - 0.12, 0.02, w - 0.12, 0.008), '#7d1626', 'velvet', { y: t, ao: 0 });
  for (let i = 0; i < 9; i++) k.add(torus(0.17, 0.022, 6, 18), '#f0c46c', 'gold', { x: ((i % 3) - 1) * gap, y: t + 0.012, z: (((i / 3) | 0) - 1) * gap, rx: PI / 2, ao: 0 });
}
/** 电闸底板（jobs.json bigjob_smalls 的 N_knife）：0.5 宽 0.2 深 0.8 高，背贴墙，原点在脚底正中 */
const COPPER = [['#4c4745', '#2f3436', 'satin'], ['#de8e35', '#e6a24a', 'brass'], ['#e43c21', '#e0342a', 'gloss']];
export function knifeGeo(k) {
  const g = geoOf('bigjob_smalls', 'knife'); if (g) return void into(k, null, { geo: tint(g, COPPER), z: 0.1 });
  k.add(box(0.5, 0.8, 0.07, 0.03), '#2f3436', 'satin', { y: 0.4, z: 0.035 }); for (const s of [1, -1]) { k.add(box(0.07, 0.09, 0.12, 0.015), '#d9973a', 'brass', { x: s * 0.13, y: 0.3, z: 0.1 }); k.add(box(0.03, 0.14, 0.09, 0.01), '#f0c46c', 'brass', { x: s * 0.13 - 0.028, y: 0.66, z: 0.1 }); k.add(box(0.03, 0.14, 0.09, 0.01), '#f0c46c', 'brass', { x: s * 0.13 + 0.028, y: 0.66, z: 0.1 }); }
  for (const x of [-0.2, 0.2]) for (const y of [0.05, 0.75]) k.add(cyl(0.02, 0.02, 0.02, 8), '#f0c46c', 'brass', { x, y, z: 0.075, rx: PI / 2, ao: 0 });
}
/** 电闸的刀和把手（N_blade）：支点在原点，往上伸；绕 X 轴转，往下拉是正的 */
export function bladeGeo(k) {
  const g = geoOf('bigjob_smalls', 'blade'); if (g) return void into(k, null, { geo: tint(g, COPPER), z: 0.1 });
  for (const s of [1, -1]) k.add(box(0.026, 0.42, 0.06, 0.008), '#e79a4a', 'brass', { x: s * 0.13, y: 0.2 }); k.add(box(0.32, 0.05, 0.07, 0.015), '#3a2a22', 'satin', { y: 0.4 }); k.add(cyl(0.034, 0.03, 0.2, 10), '#d8322a', 'gloss', { y: 0.5, ao: 0 }); k.add(sphere(0.05, 12, 8), '#e8443a', 'gloss', { y: 0.61, ao: 0 });
}
/** 玻璃糖：碎眼睛变的一小把，原点在脚底正中，约 0.5 米见方 */
export function candyGeo(k) {
  const C = ['#ffb428', '#ff8a1e', '#ffd36a', '#f26a1a', '#ffe2a0']; for (let i = 0; i < 9; i++) { const a = i * 2.4, r = i ? 0.09 + (i % 3) * 0.05 : 0, y = i < 6 ? 0.065 : 0.17, q = i < 6 ? r : r * 0.5; k.add(sphere(0.065 + (i % 2) * 0.012, 8, 6), C[i % 5], [0.12, 0, 0.35], { x: Math.cos(a) * q, y, z: Math.sin(a) * q, sy: 0.82, ao: 0 }); }
}

export default class BigEye extends BigJob {
  static part = 'eye'; static icon = 'gem'; static push = false;
  constructor(S) { super(S); this.dark = new Dark(S, { lose: this.T.blind }); this.real = Math.floor(S.rng() * this.T.n); this.seed = S.rng() * 9; }
  make() {
    const S = this.S, T = this.T, B = this, q = this.spot;
    /** st：tongue 顺着舌头出来 | tray 在盘子里 | held 抱着 | set 放在地上 | home */
    this.st = 'tongue'; this.sT = 0; this.wrong = 0; this.at = new THREE.Vector3(); this.from = new THREE.Vector3(); this.liftT = 0; this.yaw = 0; this.sel = -1; this.deep = 0; this.lane = -1; this.gx = this.gy = 0; this.wide = 0; this.busyT = 0; this.t2 = 0;
    this.tray = new THREE.Group(); this.tray.name = 'big:tray'; this.tray.rotation.y = q.yaw; this.tray.visible = false; this.tray.add(cachedMesh('bigeye:tray', trayGeo)); S.scene.add(this.tray); S.warm.push(this.tray); S.rf.hide.push(this.tray);
    this.eyes = Array.from({ length: T.n }, (_, i) => { const o = catPart('eye'), real = i === this.real, e = { i, o, real, gone: false, u: ((i % 3) - 1) * TRAY.gap, v: (((i / 3) | 0) - 1) * TRAY.gap, up: 0, ph: ((i * 0.618 + this.seed) % 1) * 6.28, w: 1.5 + ((i * 0.37 + this.seed) % 1) * 1.7, k: 1 }; o.mesh.castShadow = real; o.root.scale.setScalar(0.86); o.root.rotation.order = 'YXZ'; if (real) this.box.add(o.root); else this.tray.add(o.root); return e; });
    this.eye = this.eyes[this.real]; if (S.run.kit.has.loupe) { this.halo = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.018, 6, 28), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 1.5, 0.7) })); this.halo.rotation.x = PI / 2; this.box.add(this.halo); }
    this.c = { x: 0, z: 0, r: TRAY.w / 2 + 0.03, h: 0.5, on: false, tag: 'heavy' }; S.grid.circles.push(this.c);
    this.pick = S.interact.add({
      x: 0, z: 0, y: 1.35, r: 1.05, pri: 0.5, kind: 'big', ic: 'bag', mode: 'hold', near: (x, z) => B._near(x, z), ready: (t) => B._ready(t), down: (t) => { t.prog = 0; },
      up: (t, held) => { t.prog = 0; if (t.mode === 'dual' && held < TAP) B._next(); },
      hold: (t, dt, held = 0) => { const two = t.mode === 'dual', set = B.st === 'set'; if ((two && held < TAP) || B.busyT > 0) return; t.prog = (t.prog || 0) + (dt * S.mult.get('act')) / (set ? 0.25 : two ? T.take - TAP : T.take); S.player.act('grab', 0.1); if (t.prog < 1) return; t.prog = 0; if (set) B._lift(); else B._take(B.sel); },
    });
    this.fan = new Fan(S.scene, { range: T.cone, half: 0.5, color: '#ffc45a', opacity: 0.2 }); this.fan.mesh.visible = false; this.fan.mesh.name = 'big:beam'; S.warm.push(this.fan.mesh); this.dark.build(); this._knife(); const w = cachedMesh('bigeye:candy', candyGeo); w.visible = false; w.userData.solo = true; this.warmAt(w); this.shade = w.customDepthMaterial; S.scene.add(w); S.warm.push(w);
  }
  hud() {
    this.chip = h('span.hh-chip.eyes', { hidden: true }, ...Array.from({ length: this.T.wrong.max }, () => h('i')), h('b')); this.chip.title = L('还能拿错几次', 'Wrong picks left'); this.S.hud.slot('mid').append(this.chip); this.clock = this.S.hud.chip({ icon: 'ev_blackout', at: 'mid' }); this.clock.on(false);
  }
  _open() { super._open(); this.tray.visible = true; }
  out() { this.st = 'tongue'; this.sT = 0; }
  /** 该去哪：盘子出来了、灯还亮着、没带放大镜，先指电闸 */
  goal() { if (this.phase === 'out' && this.kn && !this.dark.on && !this.halo && !this.rung && this.wrong < 2) return { x: this.kn.x, z: this.kn.z, y: 2.3, ic: 'ev_blackout' }; return super.goal(); }

  // ---------------------------------------------------------------- 电闸
  _knife() {
    const S = this.S, G = S.grid, s = BIG_SPOTS[S.run.place.id]?.knife; if (!s) return; const [u, cz, face] = s, cx = S.level.map.mirrored ? G.W - 1 - u : u, back = { S: 'N', N: 'S', E: 'W', W: 'E' }[face], w = G.wallNear(Math.round(cx), Math.round(cz), back); if (!w) return;
    const x = G.X(w.dx ? Math.round(cx) : cx) + w.dx * w.off, z = G.Z(w.dz ? Math.round(cz) : cz) + w.dz * w.off, B = this, g = new THREE.Group(), b = cachedMesh('bigeye:blade', bladeGeo); b.position.set(0, KNIFE.pivot[0], KNIFE.pivot[1]); b.rotation.x = KNIFE.up; g.add(cachedMesh('bigeye:knife', knifeGeo), b); g.position.set(x, KNIFE.y, z); g.rotation.y = w.yaw; g.name = 'big:knife'; S.scene.add(g);
    /** a 刀的角度，n 响铃以后还能拉几次 */
    this.kn = { x: x - w.dx * 0.55, z: z - w.dz * 0.55, yaw: Math.atan2(w.dx, w.dz), b, a: KNIFE.up, to: KNIFE.up, n: 1, pop: false };
    this.pull = S.interact.add({
      x: this.kn.x, z: this.kn.z, y: 2.5, r: 1.25, pri: 0.3, kind: 'lever', ic: 'ev_blackout', mode: 'hold',
      ready: (t) => { t.val = 0; t.busy = false; t.sub = ''; if (B.dark.on) return 0; t.verb = L('拉下电闸', 'Pull the breaker'); t.touch = L('拉闸', 'Pull'); if (S.alarm && B.kn.n < 1) { t.verb = L('电闸烧断了', 'The breaker is burnt out'); return 2; } t.sub = S.alarm ? L('再黑一次，他们就看不见你', 'One more blackout. They lose you') : L(`全黑 ${B.T.dark} 秒`, `Dark for ${B.T.dark}s`); return 1; },
      down: (t) => { t.prog = 0; }, up: (t) => { t.prog = 0; if (!B.dark.on) B.kn.to = KNIFE.up; },
      hold: (t, dt) => { t.prog = (t.prog || 0) + (dt * S.mult.get('act')) / B.T.knife; S.player.act('grab', 0.1); B.kn.to = KNIFE.up + (KNIFE.down - KNIFE.up) * 0.55 * Math.min(1, t.prog); if (t.prog >= 1) B._pull(); },
    });
  }
  _pull() {
    const S = this.S, K = this.kn; if (this.dark.on) return; if (S.alarm) K.n--; K.to = KNIFE.down; K.pop = false; this.dark.fall(this.T.dark); S.audio.play('knifedown'); S.engine.shake(0.3); S.hitStop(0.05); S.fx.emit('spark', _a.set(K.x, KNIFE.y + 0.5, K.z), 14, { speed: 2.6, up: 1.4 });
    S.ui.toast(S.alarm ? L('全黑了，离远一点他们就找不着你', 'Lights out. Keep your distance and they lose you') : this.phase === 'out' ? L('光稳的、会眨眼、看着你走的，才是真的', 'The real one glows steady, blinks, and watches you') : L('全黑了，激光和摄像头都停了', 'Lights out. Lasers and cameras are dead'), 'gold', 3400); S.bus.emit('night:event', { id: 'knife', on: true });
  }
  _knifeT(dt) {
    const K = this.kn, D = this.dark, S = this.S; if (!K) return; K.a = damp(K.a, K.to, 22, dt); K.b.rotation.x = K.a; const n = D.on ? Math.ceil(D.left) : 0; if (this.kN !== n) { const was = this.kN; this.kN = n; this.clock.on(n > 0); if (n > 0) { this.clock.set(n); if (n <= 3) S.audio.play('tick', { vol: 0.5 }); } if (was && !n) S.bus.emit('night:event', { id: 'knife', on: false }); }
    if (D.on && !K.pop && D.left < this.T.dark / 2) { K.pop = true; K.to = KNIFE.half; S.audio.play('knifehalf'); S.fx.emit('spark', _a.set(K.x, KNIFE.y + 0.5, K.z), 6, { speed: 1.6, up: 1 }); } if (!D.on && K.pop) { K.pop = false; K.to = KNIFE.up; } // 一半的时候自己弹回来一截
  }

  // ---------------------------------------------------------------- 挑哪一只
  /** 人在盘子的哪一侧：u 是盘子的横向，v 朝着离开门的方向 */
  _local(x, z) { const q = this.spot, c = this.tray.position, dx = x - c.x, dz = z - c.z; return { u: dx * q.dz - dz * q.dx, v: dx * q.dx + dz * q.dz }; }
  _near(x, z) { if (this.st === 'set') return Math.hypot(x - this.pos.x, z - this.pos.z) - 0.2; const p = this._local(x, z), w = TRAY.w / 2; return Math.hypot(Math.max(0, Math.abs(p.u) - w), Math.max(0, Math.abs(p.v) - w)); }
  /** 站在哪一列，这一列里从近到远还剩哪几只。左右挪一步换一列，点一下换后面一只 */
  _row() {
    const P = this.S.player.pos, p = this._local(P.x, P.z), byU = Math.abs(p.v) >= Math.abs(p.u), lat = byU ? 'u' : 'v', dep = byU ? 'v' : 'u', s = Math.sign(p[dep]) || 1; let l = clamp(Math.round(p[lat] / TRAY.gap), -1, 1); const of = (n) => this.eyes.filter((e) => !e.gone && Math.round(e[lat] / TRAY.gap) === n);
    if (!of(l).length) l = [0, 1, -1].filter((n) => of(n).length).sort((a, b) => Math.abs(a - p[lat]) - Math.abs(b - p[lat]))[0] ?? 0; const key = (byU ? 10 : 20) + l + s * 100; if (key !== this.lane) { this.lane = key; this.deep = 0; } return of(l).sort((a, b) => (b[dep] - a[dep]) * s);
  }
  _next() { this.deep++; this.S.audio.play('hover', { vol: 0.8 }); }
  _ready(t) {
    const S = this.S, H = S.player.held; t.val = 0; t.busy = false; t.sub = ''; t.ic = 'gem';
    if (this.phase === 'rest' && this.st === 'set') { t.x = this.pos.x; t.z = this.pos.z; t.verb = L('抱起左眼', 'Pick up the Eye'); t.touch = L('抱起', 'Hug'); if (H) { t.busy = true; t.sub = L('先把手空出来', 'Empty your hands first'); return 2; } return 1; }
    if (this.phase !== 'out' || this.st !== 'tray') return 0; const row = this._row(), e = row[this.deep % row.length]; if (!e) return 0; this.sel = e.i; this._cup(e, _a); t.x = _a.x; t.z = _a.z; t.verb = L('拿这一只', 'Take this one'); t.touch = L('拿起', 'Take');
    if (H) { t.busy = true; t.sub = L('先把手空出来', 'Empty your hands first'); return 2; } if (row.length > 1) { t.mode = 'dual'; t.tap = L('换后面一只', 'Next one back'); }
    t.sub = this.dark.on ? L('光稳、会眨眼的才是真的', 'The real one is steady and blinks') : this.halo ? L('放大镜：带光圈的是真的', 'Loupe: the one with a halo is real') : L('亮着灯都一个样，去拉电闸', 'They all look alike. Go pull the breaker'); return 1;
  }
  /** 第 e 只在场景里的位置 */
  _cup(e, out) { const q = this.spot, c = this.tray.position, s = this.tray.scale.x; return out.set(c.x + (e.u * q.dz + e.v * q.dx) * s, c.y + (TRAY.y + e.up * 0.12) * s, c.z + (-e.u * q.dx + e.v * q.dz) * s); }
  _take(i) {
    const S = this.S, P = S.player, e = this.eyes[i]; if (!e || e.gone || P.held) return; this.busyT = 0.35; S.interact.reset(); if (!e.real) return this._smash(e);
    e.up = 0; this._cup(e, this.at); this.pos.set(this.at.x, 0, this.at.z); S.audio.play('eyetake'); S.audio.play('eyelight'); S.fx.emit('star', this.at, 22, { speed: 3, up: 3 }); S.floatP(L('就是它！', "That's the one!"), 'gold', 1.35); this._lift();
  }
  /** 拿错：碎成一把玻璃糖。还安静着扣钟，响了铃就让下一波来得早一点 */
  _smash(e) {
    const S = this.S, T = this.T.wrong, n = ++this.wrong; this._cup(e, _a); e.gone = true; e.o.root.visible = false; S.audio.play('eyesmash'); S.engine.shake(0.25); S.fx.emit('glass', _a, 22, { speed: 3.4, up: 3 }); S.fx.emit('spark', _a, 8, { speed: 2, up: 2 }); this.chip.children[Math.min(n, T.max) - 1].classList.add('x'); S.hud.kick(this.chip, 'no');
    const it = S.take.lay('cash', { kind: 'candy', how: 'cat', x: _a.x, z: _a.z }), P = S.player.pos, m = cachedMesh('bigeye:candy', candyGeo); it.name = L('玻璃糖', 'Glass Candy'); m.customDepthMaterial = this.shade; S.items.root.add(m); const l = Math.hypot(P.x - _a.x, P.z - _a.z) || 1; S.carry._drop(it, 'dump', _a.x, 0.45, _a.z, ((P.x - _a.x) / l) * 2.6, 3.2, ((P.z - _a.z) / l) * 2.6, { h: { type: 'cash', mesh: m }, hold: 0.7, ghost: 0.5 });
    if (S.alarm) S.noise(T.t, L('拿错了', 'Wrong one'), this.pos, 'misc'); else S.hurry(T.t, L('拿错了', 'Wrong one'), this.pos); if (n >= T.max && !this.rung) { S.floatP(L('它生气了！', 'Now it is angry!'), 'bad', 1.25); this.bell('wrong'); }
  }

  // ---------------------------------------------------------------- 抱着、放下
  _lift() { const S = this.S; if (S.player.held) return; S.cancelBusy(); if (this.st === 'set') S.audio.play('eyetake'); this.st = 'held'; this.from.copy(this.at); this.liftT = 1; this.hands({ pose: 'two', heft: Math.max(0, (S.player.st.moveSpeed / this.T.v - 1) / 0.0105) }); if (!this.rung) this.bell('took'); }
  move(dt, mx, mz) { return this.stroll(dt, mx, mz, this.T.v, 0.48); }
  act() { if (this.tail() < DOCK) { this.home(); return; } this.S.audio.play('deny', { vol: 0.5 }); this.S.floatP(L('抱稳了，送上车', 'Hold tight. Get it to the van'), 'info', 0.9); }
  keys() { return { action: this.tail() < DOCK ? [L('装上车', 'Load It'), 'tab_van'] : [L('抱稳', 'Hold on'), 'gem', true], throw: [L('放下', 'Drop'), 'toss'] }; }
  hint() { return L('{throw} 放下', '{throw} Drop'); }
  lay(how) {
    const S = this.S, P = S.player.pos, y = S.player.yaw; this.st = 'set'; this.from.copy(this.at); this.liftT = 1; _a.set(P.x + Math.sin(y) * 0.75, 0, P.z + Math.cos(y) * 0.75); if (!S.grid.los(P.x, P.z, _a.x, _a.z, 0.25)) _a.set(P.x, 0, P.z); S.grid.resolve(_a, 0.34, { self: this.c }); this.pos.copy(_a); S.audio.play('eyetake', { vol: how === 'put' ? 0.6 : 0.9, rate: 0.8 });
  }
  /** 第一下：瞪大眼睛闪白光，身边的保安全捂住眼 */
  hit(g) {
    if (!this.shield) return false; this.shield = 0; const S = this.S, P = S.player, T = this.T; this.wide = 1; S.hud.white(); S.audio.play('eyeflash'); S.engine.shake(0.35); S.hitStop(0.08); S.fx.emit('star', this.at, 26, { speed: 5, up: 2 }); S.light.burst(P.pos.x, P.pos.z, 1, 2.4, 3, 1.4, '#fff2c8', 0.8);
    if (!(g.stun > 0)) S.guards.down(g, T.glare, 'flash'); S.guards.stunArea(P.pos.x, P.pos.z, 1.6, T.glare, 'flash'); P.inv = Math.max(P.inv, 1.4); S.floatP(L('瞪回去！', 'Glare!'), 'good', 1.3); return true;
  }

  // ---------------------------------------------------------------- 每帧
  update(dt) { this.dark.update(dt); super.update(dt); if (this.spot) { this._knifeT(dt); this._look(dt); this._beam(); } }
  tick(dt) {
    const S = this.S, P = S.player; this.busyT = Math.max(0, this.busyT - dt); this.liftT = Math.max(0, this.liftT - dt * 4.5); const u = this.liftT * this.liftT;
    if (this.st === 'tongue') { const k = Math.min(1, (this.sT += dt / 0.65)); this._slide(k * k * (3 - 2 * k)); if (k >= 1) { this.st = 'tray'; this.c.x = this.tray.position.x; this.c.z = this.tray.position.z; this.c.on = true; S.refreshPaths(); S.audio.play('bellset', { vol: 0.5, rate: 1.3 }); S.puff(this.tray.position, 6); this.chip.hidden = false; } }
    else if (this.st === 'held') { const up = clamp(-Math.cos(P.yaw) * 1.5, 0, 1); _b.set(P.pos.x + Math.sin(P.yaw) * HOLD, UP + up * 0.4 + Math.sin(S.t * 11) * 0.02 * Math.min(1, P.speed / 2), P.pos.z + Math.cos(P.yaw) * HOLD); this.at.lerpVectors(_b, this.from, u); this.at.y += Math.sin(this.liftT * PI) * 0.25; this.pos.set(this.at.x, 0, this.at.z); this.yaw = dampAngle(this.yaw, P.yaw, 16, dt); }
    else if (this.st === 'set') { _b.set(this.pos.x, 0.27, this.pos.z); this.at.lerpVectors(_b, this.from, u); this.at.y += Math.sin(this.liftT * PI) * 0.2; this.yaw = dampAngle(this.yaw, 0, 8, dt); }
    if (this.st === 'held' || this.st === 'set') this.box.position.copy(this.at); if (this.st !== 'tray' && !this.chip.hidden && this.st !== 'tongue') this.chip.hidden = true;
  }
  /** 盘子顺着舌头滑出来，越往外撑得越大 */
  _slide(k) { const q = this.spot; this.door.along(0.2 + 0.8 * k, _b); const z = CATDOOR.tip[1] + (TRAY.z - CATDOOR.tip[1]) * k, s = SMALL + (1 - SMALL) * easeOutBack(k); this.tray.position.set(q.x + q.dx * z, k >= 1 ? 0.05 : _b.y, q.z + q.dz * z); this.tray.scale.setScalar(s); this.pos.set(this.tray.position.x, 0, this.tray.position.z); }
  pose() { this._slide(0); this._look(0); }
  /** 九只眼睛各自的光和眼神。亮着灯：全都一样，稳稳地看着镜头。黑着：假的闪，真的稳、眨眼、盯着你 */
  _look(dt) {
    if (this.phase === 'home' || (dt && this.phase === 'wait')) return; const S = this.S, P = S.player.pos, k = this.dark.k, tray = this.st === 'tongue' || this.st === 'tray', out = this.phase === 'out'; this.t2 += dt; this.wide = Math.max(0, this.wide - dt / 0.7);
    for (const e of this.eyes) {
      if (e.gone) continue; const r = e.o.root; e.up = damp(e.up, out && this.st === 'tray' && e.i === this.sel && S.interact.cur === this.pick ? 1 : 0, 16, dt);
      if (!e.real) { r.position.set(e.u, TRAY.y + e.up * 0.12, e.v); r.rotation.set(FACE, wrapAngle(-this.spot.yaw), 0); const f = 0.42 + 0.34 * Math.sin(S.t * e.w * 2.1 + e.ph) + 0.24 * Math.sin(S.t * e.w * 5.3 + e.ph * 2.7); e.k = 0.95 + (Math.max(0.06, f) * 1.15 - 0.95) * k; e.o.light('eye', e.k); continue; }
      if (tray) { this._cup(e, this.box.position); r.position.set(0, 0, 0); r.scale.setScalar(0.86 * this.tray.scale.x); r.rotation.set(FACE, 0, 0); if (this.halo) this.halo.position.y = 0.4 + Math.sin(S.t * 3) * 0.02; } else { r.scale.setScalar(1 + this.wide * 0.35); r.rotation.set(this.st === 'held' ? -0.12 : FACE * 0.6, this.yaw, 0); if (this.halo) this.halo.visible = false; }
      const see = tray ? k : 1, b = this.box.position, dx = P.x - b.x, dz = P.z - b.z, l = Math.hypot(dx, dz) || 1, look = tray || this.st === 'set'; this.gx = damp(this.gx, look ? clamp((dx / l) * 0.75, -0.75, 0.75) * see : 0, 10, dt); this.gy = damp(this.gy, look ? clamp((-dz / l) * 0.5 + 0.1, -0.35, 0.55) * see : 0, 10, dt); e.o.look(this.gx, this.gy);
      const shut = see > 0.5 && !this.wide && this.t2 % 2.3 < 0.13; if (shut !== this.shut) { this.shut = shut; e.o.blink(shut); } e.k = 0.95 + k * 0.45 + this.wide * 2.2 + (tray ? 0 : 0.2); e.o.light('eye', e.k);
    }
  }
  /** 抱着的时候照亮前面一片，黑里最显眼 */
  _beam() { const F = this.fan, on = this.st === 'held' && this.phase === 'move'; if (F.mesh.visible !== on) F.mesh.visible = on; if (!on) return; F.mat.opacity = 0.16 + this.dark.k * 0.34 + this.wide * 0.3; F.update(this.S.grid, this.at.x, this.at.z, this.yaw, 0.05); }
  drive(g, dt, d) { return this.dark.drive(g, dt, d); }
  vision(r, who) { return this.dark.vision(r, who); }
  home() { if (this.phase === 'home') return; this.st = 'home'; this.fan.mesh.visible = false; if (this.halo) this.halo.visible = false; this.eye.o.blink(false); super.home(); if (this.chip) this.chip.hidden = true; }
  roof() { const R = PART_FORM.eye.roof, o = this.eye.o; o.root.position.set(0, R.y, 0); o.root.rotation.set(0, R.ry, 0); o.root.scale.setScalar(1); o.look(0, 0); o.light('eye', 1.1); }
  dispose() { super.dispose(); this.dark.dispose(); for (const e of this.eyes || []) e.o.dispose(); this.chip?.remove(); }
}
