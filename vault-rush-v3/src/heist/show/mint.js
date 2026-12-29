// 吞金印钞厂的进场演出：花车自己开进去。它放着老歌、车顶钢琴自己在弹，保安招手让它停，它不停，把保安顶在车头上慢慢推进大厅。不撞门、没人按报警钮，安静时间从人能动那一刻算起。
//   全套（第一次，6.7 秒）：花车拐进院子 → 保安拦车、被顶着走 → 车真停住了，保安举手庆祝 → 花车按两声喇叭接着顶 → 穿过正门停在左边，保安滑下来坐在地上转圈 → 驾驶座是空的，你从车头的点唱机里冒出来 → 镜头顺着传送带推到机器红钮，红钮一亮 → 拉回，人能动
//   短的（以后，2 秒）：花车已经停在厅里，你从点唱机里跳下来。mode 为 null（调试）直接是演完的样子
// 花车是 art/rigs.js 的 makeRig('float')，停在地图写着 floatcar 的地方，一直响到铃响。所有位置和机位都由时间直接算；跳过和演完走同一个 _rest()，落在同一处。
import * as THREE from 'three';
import { clamp, lerp, smooth, easeInOut, easeOutBack, easeOutCubic, h } from '../../core/util.js';
import { makeRig } from '../../art/rigs.js';
import { PRESS_AT } from '../../art/special/mint.js';
import { L } from '../../i18n.js';
import { FURN, addFurn } from '../furn.js';
import { sound } from '../mods/place/kit.js';

addFurn({ floatcar: { ...FURN.floatcar, mod: 1 } }); // 关卡只给它放碰撞盒，车由这里摆

/** 时间表（秒）：bump 顶上保安，hold 停住让他高兴一下，go 接着顶，stop 停稳，van 运钞车进画面，park 停好，pop 你冒出来，pan 镜头顺着带子走，btn 到红钮，lit 红钮亮，back 往回拉，end 人能动，tail 横幅和黑边收完 */
const FULL = { bump: 1.1, hold: 1.7, go: 2.6, stop: 3.85, van: 3.75, park: 4.8, pop: 4.3, hop: 99, pan: 5.2, btn: 5.88, lit: 5.9, back: 6.26, end: 6.7, tail: 0.8 }, SHORT = { bump: -9, hold: -9, go: -9, stop: -9, van: -9, park: -9, pop: 0.06, hop: 0.72, pan: 99, btn: 99, lit: 1.5, back: 1.12, end: 2, tail: 0.6 };
const PI = Math.PI, DOWN = (52 * PI) / 180, NOSE = 2.62, HOP = 0.42, BOX = { z: 2, lo: 0.7, hi: 1.5 }, BARE = 0.75, WAVE = { L: [0.15, 0.08, 0.2, 0], R: [2.5, 0.15, 0.25, 0], lean: 0, headX: -0.08 }, HURRAY = { L: [2.9, 0.45, 0.25, 0], R: [2.9, 0.45, 0.25, 0], lean: -0.12, headX: -0.2 }, SHOVE = { L: [1.45, 0.12, 0.15, 0], R: [1.45, 0.12, 0.15, 0], lean: 0.34, headX: -0.2 };
const POSE = { action: 'none', lean: 0 }, _a = new THREE.Vector3(), _d = new THREE.Vector3(), _q = { speed: 0, pose: null, rate: 14, action: 'none', scared: false };

export default class MintShow {
  /** mode: 'full' | 'short' | null（调试：直接是演完的样子） */
  constructor(S, mode) {
    this.S = S; this.mode = mode; this.T = mode === 'short' ? SHORT : FULL; this.t = 0; this.raw = 0; this.done = {}; this.bell = 0; this.over = false; this.rt = 0; this.tail = 0; const f = (this.f = S.grid.front), v = S.grid.van, G = S.grid; this.M = S.mods.list.find((m) => m.id === 'place/mint') || null;
    const q = S.level.slots.floatcar?.[0] || { x: G.X(8.3), z: G.Z(6.6) }; this.at = { x: q.x, z: q.z }; const rig = (this.rig = makeRig('float')); S.scene.add(rig.root); if (!S.run.place.wet) S.rf.hide.push(rig.root); this.land = { x: q.x + 2.15, z: q.z + 0.9 }; G.resolve(this.land, S.player.r);
    // 花车走的线：街上拐进院子 → 对着正门 → 进厅里往左靠。车头 +X，停下来时车头朝里
    const y = f.z - 5.2, P = [[-14.5, y], [-8, y], [-2.6, y + 0.75], [-0.15, f.z - 1.7], [-0.35, f.z + 0.7], [-1.9, q.z - 2.6], [q.x, q.z - 0.7], [q.x, q.z]]; this.road = new THREE.CatmullRomCurve3(P.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'catmullrom', 0.5); this.len = this.road.getLength();
    if (!mode) { this.finish(true); return; }
    S.audio.warmPlace?.('street'); S.audio.warmPlace?.('mint'); S.ui.bannerEl.hidden = true; const H = S.player; H.hidden = true; H.silMat.visible = false; H.ch.root.visible = false; H.pos.set(this.land.x, 0, this.land.z); H.yaw = 0;
    this.men = S.guards.list.map((g) => [g, g.x, g.z, g.yaw, g.wi, g.wait]); if (mode === 'full') { S.door.close(); this._guard(); for (const w of S.crew.list) w.ch.root.visible = false; } else { S.door.open(1); this._hide(); }
    this._dom(); this._keys(); this.tap = false; this._tap = (e) => { if (!S.game.paused && !e.target.closest?.('button:not(.t-btn), .modal, input') && !e.repeat && !/^(Escape|KeyP|KeyF|Tab|F\d+|(Meta|Control|Alt|OS)(Left|Right)?)$/.test(e.code || '')) this.tap = true; };
    this._listen(true); S.hud.root.classList.add('show'); this._float(0, 0); if (mode === 'full') this._van(0, 0); this._shot(0);
  }
  _listen(on) { if (this._tap) for (const k of ['pointerdown', 'keydown']) (on ? addEventListener : removeEventListener)(k, this._tap, true); }

  // ---------------------------------------------------------------- 准备
  _dom() {
    const S = this.S, E = (this.e = {}); this.root = h('div.bk' + (this.mode === 'short' ? '.short' : ''), h('i.edge.t'), h('i.edge.b'), (E.skip = h('div.bk-skip', S.input.touch ? L('点一下跳过', 'Tap to skip') : L('按任意键跳过', 'Press any key to skip')))); S.ui.hud.append(this.root);
  }
  /** 巡逻的那位借来拦车：站在正门口招手，被顶着走，停车以后坐在地上转圈 */
  _guard() {
    const g = (this.g = this.S.guards.list.find((q) => q.state === 'patrol')); if (!g || !this.M) return; const ch = g.ch, raw = (this.anim = ch.animate); ch.animate = (dt, s) => raw.call(ch, dt, this.g && s && !s.stun ? { ...s, pose: this.t < this.T.bump ? WAVE : this.t > this.T.hold + 0.12 && this.t < this.T.go ? HURRAY : SHOVE, rate: 16 } : s); this._nose(this.T.bump); this.post = { x: _a.x, z: _a.z, yaw: Math.atan2(-_d.x, -_d.z) }; this.M.act = (q, dt) => (q === g ? this._stopper(g, dt) : null);
  }
  /** 花车停稳时保安坐着的地方：车头前面 */
  get sit() { return { x: this.at.x + 0.15, z: this.at.z + NOSE + 0.75 }; }
  /** 机位表：[秒, x, y, z, 画面要装下几米宽, 俯角]；最后一段接到平时的俯视 */
  _keys() {
    const T = this.T, a = this.at, f = this.f, B = this.M?.btn || { x: f.x, z: f.z + 20 }, bx = this.M?.belt.x ?? f.x, tall = this.S.engine.w < this.S.engine.h, n = tall ? 0.72 : 1; // 竖屏装不下整辆车的长，凑近一点
    this.keys = this.mode === 'short' ? [[0, a.x + 0.4, 1.8, a.z + 1.4, 9 * n, 0.72], [T.hop, a.x + 0.7, 1.6, a.z + 1.3, 8.4 * n, 0.74], [T.back, a.x + 1.2, 0.8, a.z + 0.8, 10 * n, 0.84]]
      : [[0, -6, 0.8, f.z - 4.4, 15 * n, 0.72], [0.9, -2.8, 0.9, f.z - 4.2, 13 * n, 0.74], [T.hold, -1.2, 1, f.z - 2.4, 11 * n, 0.72], [T.go, -1.1, 1, f.z - 2.3, 10 * n, 0.7], [T.stop, a.x + 0.9, 1, a.z + 1.2, 12 * n, 0.74], [T.pop, a.x + 0.3, 1.8, a.z + 1.5, 8.6 * n, 0.66], [T.pan, a.x + 0.3, 2, a.z + 1.6, 7.6 * n, 0.68], [T.pan + 0.18, bx - 0.5, 0.3, a.z + 5.5, 12 * n, 0.86], [T.btn, B.x + 1.6, 0.9, B.z + 0.4, 11 * n, 0.84], [T.back, B.x + 1.4, 0.9, B.z + 0.5, 10.4 * n, 0.84]];
  }
  /** 演完以后众人在哪：各自躲进角落，手里的东西搁在脚边 */
  _hide() {
    const P = this.S.people; for (const p of P.list) { if (p.item?.on) this._drop(p); p.x = p.hx; p.z = p.hz; p.y = 0; p.st = 'hide'; p.yaw = p.hyaw; p.t = p.ph; p.s.look = 0; p.s.speed = 0; P._place(p); } P.heard = true; P.mark.visible = false; for (const o of P.air) P._rest(o); P.air.length = 0;
  }
  _drop(p) { const P = this.S.people, o = p.item; o.on = false; P.root.attach(o.m); o.m.position.set(p.x0 + 0.5, 0, p.z0 + 0.35); P._rest(o); }

  // ---------------------------------------------------------------- 镜头
  _shot(t) {
    const S = this.S, cam = S.cam, E = S.engine, asp = E.w / E.h, K = this.keys, n = K.length, fit = (w) => clamp(Math.max(w / (0.65 * asp), w * 0.72), 7, 38); cam.lens(36);
    let i = 0; while (i < n && K[i][0] <= t) i++; const a = K[Math.max(0, i - 1)], end = i >= n, b = end ? null : K[i], B = cam.base(), z1 = end ? this.land.z + cam._bias() : 0, to = end ? [this.T.end, this.land.x, 0.6, z1, 0, DOWN] : b; // 人这会儿可能还在琴上，往他落脚的地方拉
    const u = easeInOut(clamp((t - a[0]) / Math.max(1e-3, to[0] - a[0]), 0, 1)), x = lerp(a[1], to[1], u), y = lerp(a[2], to[2], u), z = lerp(a[3], to[3], u); cam.d = lerp(fit(a[4]), end ? B : fit(b[4]), u); cam.t.set(x, 0, z); cam._put(x, y, z, cam.d, lerp(a[5], to[5], u));
  }

  // ---------------------------------------------------------------- 车和人随时间的位置
  /** 花车走到线上几成：先轻快地开过来，碰上保安以后慢慢顶 */
  _along(t) { const T = this.T; if (t >= T.stop) return 1; const k = t / T.bump, K = 0.4; if (t < T.bump) return K * (0.62 * k + 0.38 * easeOutCubic(k)); const rest = K + 0.1; return t < T.go ? lerp(K, rest, smooth(clamp((t - T.bump) / (T.hold - T.bump), 0, 1))) : lerp(rest, 1, smooth((t - T.go) / (T.stop - T.go))); }
  /** 车头在哪（_a），朝哪（_d） */
  _nose(t) { const s = this._along(t); this.road.getPointAt(s, _a); this.road.getTangentAt(s, _d); _d.y = 0; _d.normalize(); if (s > 0.9) { _d.x *= 1 - (s - 0.9) * 10; _d.normalize(); } _a.addScaledVector(_d, NOSE + 0.32); return s; }
  _float(t, dt) {
    const R = this.rig, r = R.root, full = this.mode === 'full'; if (!full || t >= this.T.stop) { this._parked(t - this.T.stop); return; } const s = this._nose(t); _a.addScaledVector(_d, -(NOSE + 0.32)); r.position.x = _a.x; r.position.z = _a.z; r.rotation.y = Math.atan2(-_d.z, _d.x); R.roll(s * this.len); R.anim(this.rt, true);
    if (dt && (this.puffT = (this.puffT || 0) - dt) <= 0) { this.puffT = 0.12; const q = R.spec.smoke; this.S.fx.emit('smoke', _a.set(q[0], q[1], q[2]).applyMatrix4(r.matrixWorld), 1, { speed: 0.4, up: 0.9, size: 0.36, color: '#f0ece4' }); }
  }
  /** 停好：点一下头再稳住 */
  _parked(u) { const r = this.rig.root; r.position.x = this.at.x; r.position.z = this.at.z; r.rotation.set(0, -PI / 2, u < 1.2 && u >= 0 ? -0.035 * Math.exp(-u * 5) * Math.cos(u * 17) : 0); this.rig.anim(this.rt, true); }
  _stopper(g, dt) {
    const T = this.T, t = Math.min(this.t, T.stop); if (this.over || !this.anim || this.t >= T.stop) return null; if (t < T.bump) { g.x = this.post.x; g.z = this.post.z; g.yaw = this.post.yaw; g.vx = g.vz = 0; POSE.lean = 0; } else { const x0 = g.x, z0 = g.z, joy = t > T.hold + 0.12 && t < T.go; this._nose(t); g.x = _a.x; g.z = _a.z; g.yaw = joy ? 0.2 : Math.atan2(-_d.x, -_d.z); g.vx = dt ? clamp((g.x - x0) / dt, -2, 2) : 0; g.vz = dt ? clamp((g.z - z0) / dt, -2, 2) : 0; POSE.lean = 0.25; } g.see = 0; POSE.action = 'none'; return POSE;
  }
  /** 你的运钞车：从右边拐进来，倒着慢慢停好，然后开后门 */
  _van(t, dt) {
    const S = this.S, T = this.T, v = S.grid.van, r = S.van.root, q = 1 - easeOutCubic(clamp((t - T.van) / (T.park - T.van), 0, 1)), x = v.x + 7.5 * q * q, z = v.rear + S.van.van.rear - 8.5 * q, d = this.vx === undefined ? 0 : Math.hypot(x - this.vx, z - this.vz); this.vx = x; this.vz = z;
    r.visible = t >= T.van; r.position.x = x; r.position.z = z; r.rotation.y = Math.atan2(15 * q, -8.5); if (r.rotation.y < 0) r.rotation.y += PI * 2; S.van.speed = dt ? -d / dt : 0; const u = t - T.park; S.van.pitch = u > 0 ? 0.03 * Math.exp(-u * 6) * Math.cos(u * 15) : 0; const k = clamp((u - 0.05) / 0.28, 0, 1); S.van.door = easeOutBack(k); S.van.van.doors.open(clamp(S.van.door, 0, 1.12));
  }
  /** 你：从车头的点唱机里冒出来，举着胳膊；短的那一版接着跳下来 */
  _hero(t, dt) {
    const S = this.S, T = this.T, P = S.player, c = P.ch.root, at = this.at, up = easeOutBack(clamp((t - T.pop) / 0.26, 0, 1)), on = t >= T.pop && t < T.pan + 0.2; c.visible = on || t >= T.back; P.pos.set(this.land.x, 0, this.land.z); if (!c.visible) return; let x = at.x, z = at.z + BOX.z, y = lerp(BOX.lo, BOX.hi, up), u = 0; // 点唱机在车头那一截
    if (t >= T.hop) { u = clamp((t - T.hop) / HOP, 0, 1); x = lerp(x, this.land.x, u); z = lerp(z, this.land.z, u); y = lerp(BOX.hi, 0, u * u) + Math.sin(u * PI) * 0.7; } else if (t >= T.back) { x = this.land.x; z = this.land.z; y = 0; } P.pos.set(x, y, z); /* 人的位置就是模型的位置，同一个 */ c.rotation.y = u >= 1 || t >= T.back ? 0 : t >= T.hop ? 1 : 0.25 * Math.sin((t - T.pop) * 5);
    _q.action = t < T.hop && t < T.back ? 'cheer' : 'none'; P.ch.animate(dt, _q); if (this._once('hop', u >= 1 && T.hop < 9)) { S.audio.play('land', { vol: 0.6 }); S.fx.emit('dust', _a.set(x, 0.1, z), 8, { speed: 1.5, up: 0.7, size: 0.3 }); }
  }
  _crew(t, dt) {
    const S = this.S, T = this.T, v = S.grid.van; if (this.mode !== 'full') return; S.crew.list.forEach((w, i) => { const a = T.park + 0.2 + i * 0.12, u = clamp((t - a) / 0.8, 0, 1); if (t < a) return; const H = w.home, x = lerp(v.x + (i & 1 ? 0.4 : -0.4), H.x, u), z = lerp(v.rear + 0.4, H.z, u), sp = u < 1 && dt ? Math.hypot(x - w.x, z - w.z) / dt : 0; w.ch.root.visible = true; w.x = x; w.z = z; w.ch.root.position.set(x, 0.7 * (1 - smooth(clamp(u * 2.4, 0, 1))), z); w.yaw = u < 1 ? Math.atan2(H.x - v.x, H.z - v.rear) : 0.4; w.ch.root.rotation.y = w.yaw; w.ch.animate(dt, { speed: Math.min(5, sp), action: 'none', pose: null, carry: 'none' }); });
  }
  /** 厂里的人看着花车进来，愣一下，各自躲开 */
  _runs(t) {
    const T = this.T; for (const p of this.S.people.list) { const w = T.stop - 0.35 + p.i * 0.07; if (t < w || p.st === 'run' || p.st === 'hide') continue; if (p.item?.on) this._drop(p); p.run = p.away; p.st = 'run'; p.goal = 'hide'; p.seg = 1; p.y = 0; p.s.look = 0; p.spd = Math.max(2.4, p.run.L / Math.max(0.4, T.end - 0.1 - w)); }
  }
  /** 演的时候别的保安站在原地张望，不走路线 */
  _hold() { for (const [g, x, z, yaw, wi, wait] of this.men) { if (g === this.g || g.stun > 0) continue; g.x = x; g.z = z; g.yaw = yaw; g.wi = wi; g.vx = g.vz = 0; g.see = 0; g.wait = this.over ? wait : g.way ? 0.5 : wait; } }

  // ---------------------------------------------------------------- 时间点
  _once(k, on) { if (!on || this.done[k]) return false; return (this.done[k] = true); }
  _cues(t) {
    const S = this.S, T = this.T, A = S.audio, a = this.at, full = this.mode === 'full';
    if (full) {
      if (this._once('riff', t >= 0.1)) A.play('rl_riff', { vol: 0.8 }); if (this._once('horn1', t >= T.bump - 0.42)) A.play('guardshout', { vol: 0.8 }); if (this._once('horn', t >= T.bump - 0.05)) { A.play('horn', { vol: 0.8, rate: 1.25 }); A.play('horn', { vol: 0.8, rate: 1.25, delay: 0.26 }); }
      if (this._once('bump', t >= T.bump)) { A.play('bump', { vol: 0.8 }); S.engine.shake(0.15); this._nose(T.bump); S.ui.floatAt(_a.setY(2.6), S.camera, L('停！停——', 'Stop! Stop—'), 'bad', 1.2); } S.door.open(clamp((t - T.bump - 0.05) / 0.35, 0, 1)); if (this._once('door', t >= T.bump + 0.05)) A.play('open', { vol: 0.7 }); this._runs(t); if (this._once('gasp', t >= T.stop - 0.35)) { A.play('gasp', { vol: 0.8 }); S.people.hear(); }
      if (this._once('hold', t >= T.hold)) { A.play('winchjam', { vol: 0.5 }); A.play('whistle3', { vol: 0.5, delay: 0.25 }); this._nose(T.hold); S.ui.floatAt(_a.setY(2.6), S.camera, L('停住了！', 'It stopped!'), 'info', 1.2); S.fx.emit('star', _a.setY(2), 5, { speed: 1.6, up: 2 }); } if (this._once('go', t >= T.go - 0.28)) { A.play('horn', { vol: 0.9, rate: 1.1 }); A.play('horn', { vol: 0.9, rate: 1.1, delay: 0.24 }); A.play('rl_gaa', { vol: 0.6, delay: 0.34 }); }
      if (this._once('stop', t >= T.stop)) { A.play('scrape', { vol: 0.5, rate: 1.4 }); A.play('stamp', { vol: 0.5 }); S.engine.shake(0.2); this._slide(); }
      if (this._once('park', t >= T.park)) A.play('board', { vol: 0.6 }); A.loop('engine', t < T.stop ? (t > T.hold && t < T.go - 0.2 ? 0.12 : 0.42) : t >= T.van && t < T.park ? 0.4 : 0, { rate: t < T.stop ? 1.05 : 0.8 });
    }
    if (this._once('pop', t >= T.pop)) { A.play('popup', { vol: 0.9 }); A.play('rl_plink', { vol: 0.8, delay: 0.05 }); S.fx.emit('confetti', _a.set(a.x, 2.4, a.z + BOX.z), 24, { speed: 2.6, up: 4 }); S.fx.emit('star', _a, 6, { speed: 2, up: 2 }); }
    if (this._once('pan', t >= T.pan)) A.play('whoosh', { vol: 0.5 }); if (this._once('bare', t >= T.pan - BARE)) this._bare(); if (this._once('lit', t >= T.lit)) { this.M?.view?.flash(full ? 1.6 : 0.8); if (full) { sound(S, 'mt_start', { vol: 0.9 }); S.engine.shake(0.12); const m = this.M; if (m) S.fx.emit('smoke', _a.set(m.at.x + PRESS_AT.steam[0], PRESS_AT.steam[1], m.at.z), 5, { speed: 0.5, up: 1.6, size: 0.5, color: '#f2f0ea' }); } }
  }
  /** 头一回来：镜头还没到（早 BARE 秒），印刷间的盖板先一片片翻开，不然推到那儿看见的是一片蓝图 */
  _bare() { if (this.mode === 'full') this.S.api.rooms?.reveal?.('press', 'show'); }
  /** 保安从车头上滑下来，坐着转圈 */
  _slide() { const g = this.g, q = this.sit; if (!g) return; this._free(); g.x = q.x; g.z = q.z; this.S.guards.stunG(g, 9, 0, 1.6, 1.8); g.calm = true; this.S.fx.emit('star', _a.set(q.x, 1.4, q.z), 8, { speed: 2, up: 2 }); this.S.audio.play('rl_wobble', { vol: 0.6, delay: 0.1 }); }
  /** 把借来的保安还回去 */
  _free() { if (this.anim && this.g) { this.g.ch.animate = this.anim; this.anim = null; } if (this.M) this.M.act = null; }

  // ---------------------------------------------------------------- 每帧
  rate() { return 1; }
  update(dt, rawDt) {
    if (this.over) { this._after(dt, rawDt); return; } const S = this.S, T = this.T, inp = S.input; this.t += dt; this.rt += dt; this.raw += rawDt; const t = Math.min(this.t, T.end);
    if (this.raw > 0.35 && (this.tap || inp.btn('action').pressed || inp.btn('throw').pressed || inp.btn('tool').pressed || Math.hypot(inp.move.x, inp.move.y) > 0.4)) { this.finish(true); return; } this.tap = false;
    this._float(t, dt); if (this.mode === 'full') this._van(t, dt); this._hero(t, dt); this._crew(t, dt); this._cues(t); this._hold(); this._shot(t); S.audio.loop('rl_song', 0.55, {}); if (this.t >= T.end) this.finish(false);
  }
  /** 交还操作以后：黑边收走；花车停在那儿接着放歌，走远就听不见，铃一响就关了 */
  _after(dt, rawDt) {
    if (!this.rig) return; this.rt += dt; if (this.root && (this.tail += rawDt) > this.T.tail) { this.root.remove(); this.root = this.e = null; } const S = this.S, c = S.cam.t, d = Math.hypot(S.player.pos.x - this.at.x, S.player.pos.z - this.at.z), near = Math.abs(c.x - this.at.x) < 17 && Math.abs(c.z - this.at.z) < 15;
    if (near) this.rig.anim(this.rt, !S.alarm); S.audio.loop('rl_song', S.phase === 'play' && !S.alarm && this.mode ? 0.3 * clamp(1 - d / 9, 0, 1) : 0, {});
  }

  // ---------------------------------------------------------------- 收场
  /** 演完的样子：跳过、演完、调试都落在这里。拦车的保安还坐在车头前面转圈，三秒后接着巡逻 */
  _rest() {
    const S = this.S, v = S.grid.van, r = S.van.root, g = this.g, q = this.sit; this._parked(9); this.rig.roll(this.len); S.door.open(1); this._hide(); S.audio.loop('engine', 0); this._free(); this._bare(); if (g) { g.x = q.x; g.z = q.z + 0.3; g.y = g.vy = g.vx = g.vz = 0; g.stun = 0; S.guards.stunG(g, 3); g.calm = true; g.see = 0; }
    r.visible = true; r.position.set(v.x, 0, v.rear + S.van.van.rear); r.rotation.y = PI; S.van.door = 1; S.van.van.doors.open(1); S.van.speed = 0; S.van.pitch = 0; for (const w of S.crew.list) { w.x = w.home.x; w.z = w.home.z; w.ch.root.visible = true; w.ch.root.position.set(w.x, 0, w.z); }
  }
  finish(skip) {
    if (this.over) return; this.over = true; const S = this.S, P = S.player, d = this.land; this._rest(); if (!this.mode) return; // 调试：主角留在院子里的出生点，自动玩家照旧
    this._hold(); P.hidden = false; P.silMat.visible = true; P.ch.root.visible = true; P.pos.set(d.x, 0, d.z); P.vx = P.vz = 0; P.yaw = 0; P.ch.root.position.set(d.x, 0, d.z); P.ch.root.rotation.y = 0; this._listen(false); for (const p of S.people.list) S.rf.hide.push(p.ch.root);
    S.cam.lens(36); S.cam.home(); this.e.skip.hidden = true; this.root.classList.add('off'); S.hud.root.classList.remove('show'); S.state.d.seen['bk.' + S.run.place.id] = S.run.no; S.state.save(); S._startPlay(); S.ui.banner(S.run.place.name, S.run.place.sub, 'gold', skip ? 1500 : 1900);
  }
  /** 演的时候收起手电光锥和探头的扇形：低机位从侧面看是一片怪东西 */
  veil() { if (this.over || this.t >= this.T.end) return; const S = this.S; for (const g of S.guards.list) if (g.fan) g.fan.mesh.visible = false; for (const c of S.haz.cams) c.fan.mesh.visible = false; }
  dispose() { this._listen(false); this._free(); this.S.audio?.loop('rl_song', 0); this.root?.remove(); this.root = null; this.rig?.dispose(); this.rig = null; }
}
