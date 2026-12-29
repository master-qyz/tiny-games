// 吞金港的进场演出：旱龙船下水。船装着轮子从港口大街冲过去，一头扎进海里，码头上的人全跑去看，大闸敞着没人管，你的车悄悄倒进来。
//   全套（第一次，8 秒）：四下鼓，旱龙船从左边滑下来 → 从闸口飞过去，看闸的吓一跳，拔腿就追 → 街到头就是海，扑通，不倒翁在船尾晃三下 → 看闸的三位在岸边一字排开，举牌打分：10、10、3 → 没人看着门，你的车倒进来 → 一道闪电照亮六只箱子和舱单牌 → 横幅，人能动
//   短的（以后，2.2 秒）：船已经在海里漂着，从停车那一段开始，照样有那道闪电。mode 为 null（调试）直接是演完的样子
// 旱龙船是 art/rigs.js 的 makeRig('boat')。演完它在东边岸壁外头自己划着漂，走到院子东半边就看得见；离远了整只不画。
// 所有东西进场时就建好，位置和机位都由时间直接算；跳过和演完走同一个 _rest()，落在同一处。
import * as THREE from 'three';
import { clamp, lerp, smooth, easeInOut, easeOutBack, dampAngle, h } from '../../core/util.js';
import { createCharacter } from '../../art/characters.js';
import { CIV_POSE } from '../../art/characterCivs.js';
import { Kit, box } from '../../art/kit.js';
import { makeRig } from '../../art/rigs.js';
import { L } from '../../i18n.js';
import { LEVEL, seaOf } from '../mods/place/portSea.js';
import { sound } from '../mods/place/kit.js';

/** 时间表（秒）：pass 船从闸口飞过，run 看闸的追出去，leap 冲出岸，splash 落水，score 举牌打分，van 镜头切回闸口、车倒进来，park 停稳，out 下车，flash 闪电，boom 雷响，end 人能动，tail 横幅和黑边收完 */
const FULL = { pass: 1.15, run: 1.35, leap: 2.2, splash: 2.62, score: 3.75, van: 5.0, park: 5.7, out: 5.7, wide: 5.9, flash: 6.15, boom: 6.45, end: 7.2, tail: 0.8 }, SHORT = { pass: -9, run: -9, leap: -9, splash: -9, score: 99, van: -0.4, park: 0.3, out: 0.3, wide: 0.55, flash: 0.8, boom: 1.05, end: 1.65, tail: 0.55 };
const PI = Math.PI, H = PI / 2, DOWN = (52 * PI) / 180, X0 = -17, NOSE = 3.5, SINK = LEVEL - 0.42, _a = new THREE.Vector3(); // X0 船从哪滑进画面；NOSE 船头比船心靠前多少；SINK 漂着的时候船心多低（轮子在水下）
/** 沿折线走到第 s 米 → { x, z, yaw } */
function along(W, s) { for (let i = 1; i < W.length; i++) { const dx = W[i][0] - W[i - 1][0], dz = W[i][1] - W[i - 1][1], l = Math.hypot(dx, dz) || 1e-3; if (s <= l || i === W.length - 1) { const k = clamp(s / l, 0, 1); return { x: W[i - 1][0] + dx * k, z: W[i - 1][1] + dz * k, yaw: Math.atan2(dx, dz) }; } s -= l; } return { x: W[0][0], z: W[0][1], yaw: 0 }; }
const long = (W) => W.reduce((n, p, i) => (i ? n + Math.hypot(p[0] - W[i - 1][0], p[1] - W[i - 1][1]) : 0), 0);

export default class PortShow {
  /** mode: 'full' | 'short' | null（调试：直接是演完的样子） */
  constructor(S, mode) {
    this.S = S; this.mode = mode; this.T = mode === 'short' ? SHORT : FULL; this.t = 0; this.raw = 0; this.rt = 0; this.done = {}; this.bell = 0; this.over = false; this.tail = 0; const f = (this.f = S.grid.front), v = S.grid.van, Q = (this.q = seaOf(S.grid)); this.M = S.mods.list.find((m) => m.id === 'place/port') || null;
    this.road = (Q.north + Q.za) / 2; this.land = { x: clamp(v.x, f.x0 + 0.6, f.x1 - 0.6), z: f.z + 1.75 }; S.grid.resolve(this.land, S.player.r); const rig = (this.rig = makeRig('boat')); S.scene.add(rig.root); S.rf.hide.push(rig.root); rig.cover?.(0); this.men = []; this.sail = 99; // sail：下水以后漂了几秒
    if (!mode) { this.finish(true); return; }
    const d = v.door; this.step = [[d.x, d.z], [v.x + (d.x < v.x ? -1.75 : 1.75), v.rear + 0.4], [this.land.x, this.land.z]]; this.hold = S.guards.list.map((g) => [g, g.x, g.z, g.yaw, g.wi, g.wait]);
    if (mode === 'full') { this.sail = -99; const shore = [Q.shore - 1.3, this.road]; for (const [i, w] of [[0, [[f.x1 + 0.7, f.z - 1.5], [f.x1 + 3, this.road + 0.5], [shore[0] + 0.1, shore[1] + 0.7]]], [1, [[Q.shore - 8, this.road + 2.4], [shore[0] - 1.15, shore[1] + 0.55]]], [2, [[f.x0 - 0.9, f.z - 1.3], [f.x0 + 2, this.road + 1.5], [shore[0] - 2.4, shore[1] + 0.7]]]]) { const ch = createCharacter({ kind: i === 1 ? 'guard' : ['clerk', 0, 'courier'][i], seed: 41 + i }); S.scene.add(ch.root); S.rf.hide.push(ch.root); this.men.push({ ch, w, n: long(w), at: this.T.run + (i === 1 ? 0.75 : i * 0.12), yaw: i === 1 ? 0.4 : PI, x: w[0][0], z: w[0][1], card: this._card([10, 3, 10][i]) }); } }
    S.audio.warmPlace?.('street'); S.audio.warmPlace?.('port'); S.ui.bannerEl.hidden = true; const P = S.player; P.hidden = true; P.silMat.visible = false; P.ch.root.visible = false; P.pos.set(d.x, 0, d.z); P.yaw = 0; for (const w of S.crew.list) w.ch.root.visible = false; if (mode === 'short') S.door.open(1); else S.door.close();
    this._dom(); this._keys(); this.tap = false; this._tap = (e) => { if (!S.game.paused && !e.target.closest?.('button:not(.t-btn), .modal, input') && !e.repeat && !/^(Escape|KeyP|KeyF|Tab|F\d+|(Meta|Control|Alt|OS)(Left|Right)?)$/.test(e.code || '')) this.tap = true; };
    this._listen(true); S.hud.root.classList.add('show'); this._boat(0, 0); this._van(0, 0); this._shot(0);
  }
  _listen(on) { if (this._tap) for (const k of ['pointerdown', 'keydown']) (on ? addEventListener : removeEventListener)(k, this._tap, true); }

  // ---------------------------------------------------------------- 准备
  _dom() { const S = this.S, E = (this.e = {}); this.root = h('div.bk' + (this.mode === 'short' ? '.short' : ''), h('i.edge.t'), h('i.edge.b'), (E.skip = h('div.bk-skip', S.input.touch ? L('点一下跳过', 'Tap to skip') : L('按任意键跳过', 'Press any key to skip')))); S.ui.hud.append(this.root); }
  /** 机位表：[秒, x, y, z, 画面要装下几米宽, 俯角]；两行挨着同一秒就是硬切；最后一段接到平时的俯视 */
  _keys() {
    const T = this.T, f = this.f, v = this.S.grid.van, r = this.road, q = this.q, tall = this.S.engine.w < this.S.engine.h, gate = [v.x - 0.6, 0.8, v.rear - 0.4, tall ? 9 : 14, 0.8], yard = [T.wide + 0.2, 0.4, 0, f.z + (tall ? 9 : 10.5), tall ? 24 : 38, 0.98];
    this.keys = this.mode === 'short' ? [[0, ...gate], [T.wide - 0.15, ...gate], yard, [T.end - 0.35, ...yard.slice(1)]]
      : [[0, X0 + 4, 0.8, r + 0.2, tall ? 9 : 15, 0.86], [0.55, X0 + 9, 0.9, r + 0.2, tall ? 9 : 14, 0.84], [T.pass + 0.1, f.x + 1.5, 1.1, r + 0.8, tall ? 9 : 15, 0.56], [T.leap - 0.35, q.shore - 7, 0.9, r + 0.4, tall ? 9 : 15, 0.8], [T.leap + 0.15, q.shore + 0.5, 0.8, r + 0.4, tall ? 9 : 15, 0.56], [T.splash + 0.2, q.shore + 3.4, 0.2, r + 0.3, tall ? 10 : 14, 0.5], [T.score - 0.3, q.shore + 2.4, 0.4, r + 0.4, tall ? 8.6 : 12, 0.46], [T.score + 0.1, q.shore - 2.3, 1.45, r + 0.6, tall ? 5.4 : 6.6, 0.24], [T.van - 0.02, q.shore - 2.3, 1.5, r + 0.6, tall ? 5 : 6, 0.24], [T.van, ...gate], [T.wide - 0.1, ...gate], yard, [T.end - 0.4, ...yard.slice(1)]];
  }

  // ---------------------------------------------------------------- 镜头
  _shot(t) {
    const S = this.S, cam = S.cam, E = S.engine, asp = E.w / E.h, K = this.keys, n = K.length, fit = (w) => clamp(Math.max(w / (0.65 * asp), w * 0.72), 6.5, 42); cam.lens(36);
    let i = 0; while (i < n && K[i][0] <= t) i++; const a = K[Math.max(0, i - 1)], end = i >= n, b = end ? null : K[i], B = cam.base(), L0 = this.land, to = end ? [this.T.end, L0.x, 0.6, L0.z + cam._bias(), 0, DOWN] : b, u = this.mode === 'full' && t < this.T.leap ? clamp((t - a[0]) / Math.max(1e-3, to[0] - a[0]), 0, 1) : easeInOut(clamp((t - a[0]) / Math.max(1e-3, to[0] - a[0]), 0, 1));
    const x = lerp(a[1], to[1], u), y = lerp(a[2], to[2], u), z = lerp(a[3], to[3], u); cam.d = lerp(fit(a[4]), end ? B : fit(b[4]), u); cam.t.set(x, 0, z); cam._put(x, y, z, cam.d, lerp(a[5], to[5], u));
  }

  // ---------------------------------------------------------------- 船、人、车随时间的位置
  /** 船：滑下来 → 冲出岸 → 落水晃三下 → 掉头往南，贴着岸壁慢慢漂。w 是过了几秒（演完以后接着走 sail） */
  _boat(t, dt) {
    const R = this.rig, T = this.T, r = R.root, q = this.q, edge = q.shore - NOSE + 0.8; if (this.sail < 0 && t >= T.splash) this.sail = 0; if (this.sail >= 0) this.sail += dt; const s = this.sail;
    if (s < 0) { // 陆地上和半空里
      const u = clamp(t / T.leap, 0, 1), run = edge - X0, k = clamp((t - T.leap) / (T.splash - T.leap), 0, 1), x = X0 + run * (0.55 * u + 0.45 * u * u) + k * 6.4, y = k * (1 - k) * 2.6 + SINK * k * k; R.y = y; R.anim(t * 1.5, true); R.roll(x); r.position.x = x; r.position.z = this.road + Math.sin(t * 5) * 0.12 * (1 - k); r.position.y = y + (k ? 0 : Math.abs(Math.sin(t * 13)) * 0.05); r.rotation.y = Math.sin(t * 4.2) * 0.05 * (1 - k); r.rotation.z = -0.05 * (1 - k) - 0.42 * k * k; R.tip(0.5 * Math.sin(t * 6) * (1 - k)); return;
    }
    const x1 = edge + 6.4, xs = q.shore + 2.5, turn = smooth(clamp((s - 1) / 7, 0, 1)), go = Math.max(0, s - 2.5), south = q.quay - 9, z = lerp(this.road, south, smooth(clamp(go / 26, 0, 1))) + Math.sin(go * 0.16) * 1.8 * turn, bob = Math.exp(-s * 1.9);
    R.y = SINK - 0.55 * bob * Math.cos(s * 6.4); R.anim(this.rt, true); r.position.x = lerp(x1 + 0.8 * (1 - Math.exp(-s * 3)), xs, turn) + Math.sin(this.rt * 0.23) * 0.25 * turn; r.position.z = z; r.rotation.y = -H * turn + Math.sin(this.rt * 0.31) * 0.07 * turn; r.rotation.z = -0.36 * bob * Math.cos(s * 5.2) + Math.sin(this.rt * 0.9) * 0.02; R.tip(clamp(s / 0.15, 0, 1) * 1.1 * Math.exp(-s * 1.3) * Math.cos(s * 9.2)); // 不倒翁正好晃三下
  }
  /** 看闸的三个：打着哆嗦让开 → 追出去 → 站在岸边背对着大闸看海 */
  _men(t, dt) { for (const [i, m] of this.men.entries()) { const u = clamp((t - m.at) / 1.55, 0, 1), go = u > 0 && u < 1, p = along(m.w, smooth(u) * m.n), sp = dt ? Math.hypot(p.x - m.x, p.z - m.z) / dt : 0; m.x = p.x; m.z = p.z; const sc = t - this.T.score - i * 0.16, up = easeOutBack(clamp(sc / 0.2, 0, 1)); m.yaw = dampAngle(m.yaw, go ? p.yaw : sc > -0.25 ? (i - 1) * 0.1 : u >= 1 ? H + (i - 1) * 0.12 : PI, 12, dt); m.card.visible = sc > 0 && t < this.T.van; m.card.position.set(p.x, 1.72 + 0.44 * up, p.z + 0.12); m.card.scale.setScalar(Math.max(0.01, up)); m.card.rotation.z = Math.sin(t * 9 + i * 2) * 0.05; if (sc > 0 && this._once('sc' + i, true)) this.S.audio.play('popup', { vol: 0.8, rate: 1.1 - (i === 1 ? 0.35 : 0) }); m.ch.root.position.set(p.x, 0, p.z); m.ch.root.rotation.y = m.yaw; m.ch.animate(dt, { speed: go ? Math.min(6, sp) : 0, action: 'none', pose: go ? CIV_POSE.flee : t > this.T.pass - 0.25 && !u ? CIV_POSE.startle : u >= 1 && (i !== 1 || sc > -0.1) ? CIV_POSE.hands : null, rate: 14 }); m.ch.root.visible = t < this.T.van; } }
  /** 打分牌：白板红边，数字用小方条拼 */
  _card(n) { const k = new Kit(), D = { 0: [1, 1, 1, 0, 1, 1, 1], 1: [0, 0, 1, 0, 0, 1, 0], 3: [1, 0, 1, 1, 0, 1, 1] }, s = String(n), w = 0.2, y = 0.135; k.add(box(0.86, 0.6, 0.04, 0.012), '#d8391f', 'gloss', {}); k.add(box(0.78, 0.52, 0.05, 0.008), '#fffaf0', 'satin', {}); k.add(box(0.05, 0.5, 0.04, 0.01), '#8a5a34', 'satin', { y: -0.5 }); [...s].forEach((c, i) => { const x = (i - (s.length - 1) / 2) * 0.34; [[0, y * 1.5, 1], [-w / 2, y * 0.75, 0], [w / 2, y * 0.75, 0], [0, 0, 1], [-w / 2, -y * 0.75, 0], [w / 2, -y * 0.75, 0], [0, -y * 1.5, 1]].forEach(([dx, dy, h], j) => D[c][j] && k.add(h ? box(w + 0.05, 0.055, 0.02, 0) : box(0.055, y * 1.5 + 0.05, 0.02, 0), '#2a1d1a', 'satin', { x: x + dx, y: dy, z: 0.03, ao: 0 })); }); const m = k.mesh(); m.visible = false; m.userData.solo = true; this.S.scene.add(m); this.S.warm.push(m); return m; }
  /** 看闸的三位和三块牌子：演完就拆 */
  _dismiss() { const S = this.S; for (const m of this.men) { m.ch.root.removeFromParent(); m.ch.mesh.geometry.dispose(); m.card.removeFromParent(); m.card.geometry.dispose(); } if (S.warm) S.warm = S.warm.filter((o) => !this.men.some((m) => m.card === o)); this.men = []; }
  /** 车关着灯，倒着溜进院子 */
  _van(t, dt) {
    const S = this.S, T = this.T, v = S.grid.van, r = S.van.root, k = clamp((t - T.van) / Math.max(0.01, T.park - T.van), 0, 1), q = (1 - k) ** 1.7, z = v.rear + S.van.van.rear - 6.2 * q, x = v.x + 1.4 * q * q, d = this.vz === undefined ? 0 : Math.hypot(z - this.vz, x - this.vx); this.vz = z; this.vx = x; r.visible = t >= T.van;
    r.position.x = x; r.position.z = z; r.rotation.y = PI - 0.2 * q; S.van.speed = dt && t > T.van + 0.02 ? -d / dt : 0; const u = t - T.park; S.van.pitch = u > 0 ? 0.03 * Math.exp(-u * 6) * Math.cos(u * 14) : 0; const o = clamp((u - 0.1) / 0.3, 0, 1); S.van.door = easeOutBack(o); S.van.van.doors.open(clamp(S.van.door, 0, 1.12));
  }
  _hero(t, dt) {
    const S = this.S, T = this.T, P = S.player; if (t < T.out) return; const n = long(this.step), u = clamp((t - T.out) / (T.end - 0.25 - T.out), 0, 1), p = along(this.step, smooth(u) * n), stand = u >= 1, q = (this.hs ||= { speed: 0, pose: null, rate: 14, action: 'none', scared: false }); if (stand) p.yaw = 0;
    P.ch.root.visible = true; const sp = dt ? Math.hypot(p.x - P.pos.x, p.z - P.pos.z) / dt : 0; P.pos.set(p.x, 0, p.z); P.yaw = dampAngle(P.yaw, p.yaw, 13, dt); P.ch.root.position.set(p.x, 0, p.z); P.ch.root.rotation.y = P.yaw; q.speed = stand ? 0 : Math.min(5, sp); P.ch.animate(dt, q); const s = Math.floor((smooth(u) * n) / 1.1); if (s > (this.fn || 0)) { this.fn = s; S.audio.play('step', { vol: 0.3 }); }
  }
  _crew(t, dt) {
    const S = this.S, v = S.grid.van, a0 = this.T.out + 0.25; S.crew.list.forEach((w, i) => { const a = a0 + i * 0.1, u = clamp((t - a) / 0.8, 0, 1); if (t < a) return; const D = w.home, x = lerp(v.x + (i & 1 ? 0.4 : -0.4), D.x, u), z = lerp(v.rear + 0.4, D.z, u), sp = u < 1 && dt ? Math.hypot(x - w.x, z - w.z) / dt : 0; w.ch.root.visible = true; w.x = x; w.z = z; w.ch.root.position.set(x, 0, z); w.yaw = u < 1 ? Math.atan2(D.x - v.x, D.z - v.rear) : 0.4; w.ch.root.rotation.y = w.yaw; w.ch.animate(dt, { speed: Math.min(4, sp), action: 'none', pose: null, carry: 'none' }); });
  }
  /** 演的时候院子里的保安站在原地张望，不走路线 */
  _hold() { for (const [g, x, z, yaw, wi, wait] of this.hold || []) { g.x = x; g.z = z; g.yaw = yaw; g.wi = wi; g.vx = g.vz = 0; g.see = 0; g.wait = this.over ? wait : g.way ? 0.5 : wait; } }

  // ---------------------------------------------------------------- 时间点
  _once(k, on) { if (!on || this.done[k]) return false; return (this.done[k] = true); }
  _cues(t) {
    const S = this.S, T = this.T, A = S.audio, full = this.mode === 'full', b = this.rig.root.position;
    if (full) {
      if (this._once('drum', t >= 0.05)) A.play('rl_drums', { vol: 0.95 }); if (this._once('honk', t >= T.pass - 0.3)) A.play('rl_honk', { vol: 0.8 }); if (this._once('whoosh', t >= T.pass)) { A.play('whoosh', { vol: 0.8, rate: 0.8 }); A.play('crowd', { vol: 0.75, delay: 0.15 }); } if (this._once('door', t >= T.run)) A.play('open', { vol: 0.6, rate: 0.85 }); S.door.open(clamp((t - T.run) / 0.5, 0, 1));
      if (t < T.leap && (this.wet = (this.wet || 0) + 1) % 5 === 0) S.fx.emit('water', _a.set(b.x - 2.6, 0.1, b.z + 0.6), 3, { speed: 1.8, up: 1.4, size: 0.32 }); if (this._once('leap', t >= T.leap)) A.play('whoosh', { vol: 0.7, rate: 1.3 });
      if (this._once('splash', t >= T.splash)) { sound(S, 'rl_splash', { vol: 1, rate: 0.55 }); A.play('rl_splash', { vol: 1, rate: 0.8, delay: 0.06 }); A.play('land', { vol: 0.7, rate: 0.6 }); S.engine.shake(0.3); for (const [dx, n, up] of [[-1.8, 22, 5.5], [1.2, 28, 7.5], [3.8, 24, 5.5]]) S.fx.emit('water', _a.set(b.x + dx, LEVEL + 0.2, b.z + 0.4), n, { speed: 4.6, up, size: 0.5 }); S.fx.emit('smoke', _a.set(b.x + 1, LEVEL + 0.4, b.z + 0.8), 6, { speed: 2.4, up: 1.2, size: 0.45, color: '#e6f3f6' }); }
      if (this._once('wob', t >= T.splash + 0.2)) A.play('rl_wobble', { vol: 0.9 }); if (this._once('gaa', t >= T.splash + 0.62)) A.play('rl_gaa', { vol: 0.8 }); if (this._once('claps', t >= T.score + 0.75)) A.play('clap', { vol: 0.8 }); if (this._once('stop', t >= T.park)) A.play('winchjam', { vol: 0.25, rate: 0.7 });
    }
    if (this._once('step', t >= T.out)) A.play('open', { vol: 0.35, rate: 0.8 }); if (this._once('flash', t >= T.flash)) this.M?.view?.flash(); if (this._once('boom', t >= T.boom)) { sound(S, 'pt_thunder', { vol: 0.9 }); S.engine.shake(0.2); } A.loop('pt_rain', 0.55, {}); A.loop('engine', t > T.van && t < T.park ? 0.18 : 0, { rate: 0.6 });
  }

  // ---------------------------------------------------------------- 每帧
  rate() { return 1; }
  update(dt, rawDt) {
    this.rt += dt; if (this.over) { this._after(dt, rawDt); return; } const S = this.S, T = this.T, inp = S.input; this.t += dt; this.raw += rawDt; const t = Math.min(this.t, T.end);
    if (this.raw > 0.35 && (this.tap || inp.btn('action').pressed || inp.btn('throw').pressed || inp.btn('tool').pressed || Math.hypot(inp.move.x, inp.move.y) > 0.4)) { this.finish(true); return; } this.tap = false;
    this._boat(t, dt); this._men(t, dt); this._van(t, dt); this._hero(t, dt); this._crew(t, dt); this._cues(t); this._hold(); this._shot(t); if (this.t >= T.end) this.finish(false);
  }
  /** 交还操作以后：黑边收走；船在岸壁外头漂，镜头照不到就不画也不动 */
  _after(dt, rawDt) { if (this.root && (this.tail += rawDt) > this.T.tail) { this.root.remove(); this.root = this.e = null; } if (!this.rig) return; this.sail += dt; const c = this.S.cam.t, r = this.rig.root, near = Math.abs(c.x - r.position.x) < 22 && Math.abs(c.z - r.position.z) < 20; r.visible = near; if (near) this._boat(9, 0); else this._place(); }
  /** 看不见的时候只记着它漂到哪了 */
  _place() { const q = this.q, s = this.sail, go = Math.max(0, s - 2.5); this.rig.root.position.set(q.shore + 2.5, SINK, lerp(this.road, q.quay - 9, smooth(clamp(go / 26, 0, 1)))); }

  // ---------------------------------------------------------------- 收场
  /** 演完的样子：跳过、演完、调试都落在这里 */
  _rest() {
    const S = this.S, v = S.grid.van, r = S.van.root; S.door.open(1); S.audio.loop('engine', 0); r.visible = true; r.position.set(v.x, 0, v.rear + S.van.van.rear); r.rotation.y = PI; S.van.door = 1; S.van.van.doors.open(1); S.van.speed = 0; S.van.pitch = 0; this._dismiss();
    for (const w of S.crew.list) { w.x = w.home.x; w.z = w.home.z; w.ch.root.visible = true; w.ch.root.position.set(w.x, 0, w.z); } this.sail = Math.max(12, this.sail); this._boat(9, 0); this._hold();
  }
  finish(skip) {
    if (this.over) return; this.over = true; const S = this.S, P = S.player, d = this.land; this._rest(); if (!this.mode) return; // 调试：主角留在院子里的出生点，自动玩家照旧
    P.hidden = false; P.silMat.visible = true; P.ch.root.visible = true; P.pos.set(d.x, 0, d.z); P.vx = P.vz = 0; P.yaw = 0; P.ch.root.position.set(d.x, 0, d.z); P.ch.root.rotation.y = 0; this._listen(false);
    S.cam.lens(36); S.cam.home(); this.e.skip.hidden = true; this.root.classList.add('off'); S.hud.root.classList.remove('show'); S.state.d.seen['bk.' + S.run.place.id] = S.run.no; S.state.save(); S._startPlay(); S.ui.banner(S.run.place.name, S.run.place.sub, 'gold', skip ? 1500 : 1900);
  }
  /** 演的时候收起手电光锥：低机位从侧面看是一片怪东西 */
  veil() { if (this.over || this.t >= this.T.end) return; const S = this.S; for (const g of S.guards.list) if (g.fan) g.fan.mesh.visible = false; for (const c of S.haz.cams) c.fan.mesh.visible = false; }
  dispose() { this._listen(false); this.root?.remove(); this.root = null; this._dismiss(); this.rig?.dispose(); this.rig = null; }
}
