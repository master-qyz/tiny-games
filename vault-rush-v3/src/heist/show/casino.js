// 吞金乐宫的进场演出：草台班子在门口开演，把客人引出来，你逆着人群走进去。不撞门、没人按报警钮，安静时间从人能动那一刻算起。
//   全套（第一次，7.4 秒）：演出车倒进院子 → 侧板咣地放成戏台 → 礼花筒“噗”，哑了，安静一拍 → 这才开花、鹦鹉喊开演 → 三位客人扭头跑出去看 → 运钞车从右边停好，你下车往里走 → 八只虎一起扭头张嘴，你当场定住：“我是摆设。” → 横幅，人能动
//   短的（以后，2.8 秒）：戏已经在演，从停车那一段开始。mode 为 null（调试）直接是演完的样子
// 演出车是 art/rigs.js 的 makeRig('band')，停在地图写着 stagetruck 的地方，一直演到散场。
// 所有东西进场时就建好，位置和机位都由时间直接算；跳过和演完走同一个 _rest()，落在同一处。
import * as THREE from 'three';
import { clamp, lerp, smooth, easeInOut, easeOutBack, easeOutCubic, dampAngle, wrapAngle, h } from '../../core/util.js';
import { makeRig } from '../../art/rigs.js';
import { SAY } from '../../data/special.js';
import { SHOW } from '../../data/tune/heist.js';
import { L } from '../../i18n.js';
import { FURN, addFurn } from '../furn.js';
import { peek, still } from '../breakin/props.js';
import { say, sound } from '../mods/place/kit.js';

addFurn({ stagetruck: { ...FURN.stagetruck, mod: 1 } }); // 关卡只给它放碰撞盒，车由这里摆

/** 时间表在 data/tune/heist.js 的 SHOW.casino */
const { full: FULL, short: SHORT } = SHOW.casino;
const PI = Math.PI, DOWN = (52 * PI) / 180, HUG = { L: [1.42, 0.52, 0.42, 0], R: [1.42, 0.52, 0.42, 0], lean: 0.2, headX: -0.12 }, STATUE = { L: [2.9, 0.75, 1.5, 0], R: [0.3, 1.2, 1.6, 0], lean: 0.12, headX: -0.1, headZ: 0.2 }, STAGE = { x0: -2.05, x1: 0.85, z0: 1, z1: 2.15 }; // 放平的台口在车身外面占的地
const _a = new THREE.Vector3(), _p = {};

export default class CasinoShow {
  /** mode: 'full' | 'short' | null（调试：直接是演完的样子） */
  constructor(S, mode) {
    if (mode === 'full' && still()) mode = 'short'; // 怕晃的人头一回也只看短的
    this.S = S; this.mode = mode; this.T = mode === 'short' ? SHORT : FULL; this.t = 0; this.raw = 0; this.done = {}; this.bell = 0; this.over = false; this.rt = 0; this.tail = 0; this.clapT = 5; const f = (this.f = S.grid.front), v = S.grid.van;
    const q = S.level.slots.stagetruck?.[0] || { x: S.grid.X(3.2), z: S.grid.Z(1.4), yaw: 0 }; this.at = { x: q.x, z: q.z }; const rig = (this.rig = makeRig('band')); rig.root.position.set(q.x, 0, q.z); S.scene.add(rig.root); if (!S.run.place.wet) S.rf.hide.push(rig.root);
    S.grid.solidBox(q.x + STAGE.x0, q.z + STAGE.z0, q.x + STAGE.x1, q.z + STAGE.z1, { tag: 'prop', h: 1.05 }); S.refreshPaths();
    this.out = S.people.list.filter((p) => p.out); this.land = { x: clamp(v.x, f.x0 + 0.6, f.x1 - 0.6), z: f.z + 1.75 }; S.grid.resolve(this.land, S.player.r);
    if (!mode) { this.finish(true); return; }
    // 走路的线：驾驶座旁下车 → 绕过车尾 → 进门
    const d = v.door, W = (this.walk = [[d.x, d.z], [v.x - 1.75, v.rear + 0.35], [this.land.x, this.land.z]]); this.legs = [Math.hypot(W[1][0] - W[0][0], W[1][1] - W[0][1]), Math.hypot(W[2][0] - W[1][0], W[2][1] - W[1][1])];
    S.audio.warmPlace?.('street'); S.audio.warmPlace?.('casino'); S.ui.bannerEl.hidden = true; const P = S.player; peek(S, P.ch.root, S.van.root); P.hidden = true; P.silMat.visible = false; P.ch.root.visible = false; P.pos.set(d.x, 0, d.z); P.yaw = 0; for (const w of S.crew.list) w.ch.root.visible = false;
    if (mode === 'short') { this._crowd(); S.door.open(1); } else { S.door.close(); rig.open(0); rig.draw(0); this._guests(); }
    this._dom(); this._keys(); this.tap = false; this._tap = (e) => { if (!S.game.paused && !e.target.closest?.('button:not(.t-btn), .modal, input') && !e.repeat && !/^(Escape|KeyP|KeyF|Tab|F\d+|(Meta|Control|Alt|OS)(Left|Right)?)$/.test(e.code || '')) this.tap = true; };
    this.men = S.guards.list.map((g) => [g, g.x, g.z, g.yaw, g.wi, g.wait]); this._listen(true); S.hud.root.classList.add('show'); this._truck(0); this._van(0, 0); this._shot(0);
  }
  _listen(on) { if (this._tap) for (const k of ['pointerdown', 'keydown']) (on ? addEventListener : removeEventListener)(k, this._tap, true); }

  // ---------------------------------------------------------------- 准备
  _dom() {
    const S = this.S, E = (this.e = {}); this.root = h('div.bk' + (this.mode === 'short' ? '.short' : ''), h('i.edge.t'), h('i.edge.b'), (E.say = h('div.bk-say', { hidden: true }, h('b', say(SAY.casino.show)))), (E.skip = h('div.bk-skip', S.input.touch ? L('点一下跳过', 'Tap to skip') : L('按任意键跳过', 'Press any key to skip'))));
    S.ui.hud.append(this.root);
  }
  /** 装雕像那一刻走到哪了（_hero 里走完八成八的地方） */
  _stand() { const [a, b] = this.legs, s = ((0.88 - 0.06) / 0.94) * (a + b), i = s < a ? 0 : 1, k = i ? (s - a) / b : s / a, A = this.walk[i], B = this.walk[i + 1]; return [lerp(A[0], B[0], k), lerp(A[1], B[1], k)]; }
  /** 机位表：[秒, x, y, z, 画面要装下几米宽, 俯角]；最后一段接到平时的俯视。竖屏装不下整排，第一眼偏向演出车那边 */
  _keys() {
    const T = this.T, a = this.at, f = this.f, v = this.S.grid.van, low = 0.62, tall = this.S.engine.w < this.S.engine.h, wx = tall ? a.x + 3.4 : a.x + 7, lx = tall ? 0.6 : 0, look = [T.look + 0.1, f.x, 0.6, f.z + 6.4, 26, DOWN];
    const hx = this.land.x - 0.35, hz = f.z + 0.8, wide = [T.look + 0.5, ...look.slice(1)], near = [T.look + 0.5, hx, 1.35, hz, tall ? 4.6 : 6.4, 0.42]; // 虎先扭头，再硬切到你脸上
    const [sx, sz] = this._stand(), hop = T.look + 0.16, back = T.look + 0.12 + T.still; // 短版也硬切到脸上：远看只见气泡不见人
    this.keys = this.mode === 'short' ? [[0, v.x - 1.6, 0.8, v.rear - 0.6, 14, 0.8], [T.out, v.x - 0.6, 0.8, v.rear + 0.6, 13, 0.82], look, [hop, ...look.slice(1)], [hop, sx, 1.35, sz, tall ? 4.6 : 6.4, 0.42], [back, sx, 1.35, sz, tall ? 4.3 : 5.9, 0.42]]
      : [[0, wx, 0.6, f.z + 3.6, 28, DOWN], [0.5, wx - 0.6, 0.6, f.z + 2.8, 27, DOWN], [1.15, a.x + 0.9 - lx, 1.3, a.z + 1.2, tall ? 7.6 : 11, low], [T.turn - 0.2, a.x + 0.7 - lx, 1.5, a.z + 1.2, tall ? 6.8 : 9.6, low], [T.turn + 0.25, f.x - 1.4, 0.6, f.z + 7.6, 17, 0.86], [T.turn + 0.6, f.x - 1.6, 0.6, f.z + 6.6, 17, 0.86], [T.park - 0.15, v.x - 0.9, 0.8, v.rear - 0.8, 13, 0.8], [T.out + 0.15, v.x - 0.8, 0.8, v.rear + 0.2, 13, 0.82], look, wide, near, [T.look + 0.12 + T.still, hx, 1.35, hz, tall ? 4.3 : 5.9, 0.42]];
  }
  /** 开场前：客人各抱一只离得最近的老虎，贴着肚子发呆 */
  _guests() {
    const S = this.S, C = this._tigers(), used = new Set(); for (const p of this.out) {
      let b = null, bd = 1e9; for (const q of C) { const d = Math.hypot(q.x - p.x0, q.z - p.z0); if (!used.has(q) && d < bd) { bd = d; b = q; } } if (!b) continue; used.add(b);
      p.x = b.x + Math.sin(b.a) * 1.02; p.z = b.z + Math.cos(b.a) * 1.02; p.yaw = wrapAngle(b.a + PI); p.st = 'hug'; p.run = S.people._path(p.x, p.z, p.hx, p.hz); S.people._place(p);
    }
  }
  /** 演完以后众人在哪：看热闹的围着演出车，别人躲进角落；手里的东西搁在脚边。跳过、演完都走这里 */
  _crowd() {
    const P = this.S.people; for (const p of P.list) { if (p.item?.on) this._drop(p); p.x = p.hx; p.z = p.hz; p.y = 0; p.st = p.out ? 'watch' : 'hide'; p.yaw = p.out ? this._to(p) : p.hyaw; p.t = p.ph; p.s.look = 0; p.s.speed = 0; P._place(p); }
    P.heard = true; P.mark.visible = false; for (const o of P.air) P._rest(o); P.air.length = 0;
  }
  /** 手里的报纸、提包搁到原先站的地方旁边 */
  _drop(p) { const P = this.S.people, o = p.item; o.on = false; P.root.attach(o.m); o.m.position.set(p.x0 + 0.5, 0, p.z0 + 0.35); P._rest(o); }
  _to(p) { return Math.atan2(this.at.x - p.x, this.at.z + 1 - p.z); }
  _tigers() { return this.S.mods.list.find((m) => m.id === 'place/casino')?.list || []; }

  // ---------------------------------------------------------------- 镜头
  _shot(t) {
    const S = this.S, cam = S.cam, E = S.engine, asp = E.w / E.h, K = this.keys, n = K.length, fit = (w) => clamp(Math.max(w / (0.65 * asp), w * 0.72), w < 8 ? 5.4 : 9, 38); cam.lens(36);
    let i = 0; while (i < n && K[i][0] <= t) i++; const a = K[Math.max(0, i - 1)], end = i >= n, b = end ? null : K[i], B = cam.base(), z1 = end ? S.player.pos.z + cam._bias() : 0, to = end ? [this.T.end, S.player.pos.x, 0.6, z1, 0, DOWN] : b;
    const u = easeInOut(clamp((t - a[0]) / Math.max(1e-3, to[0] - a[0]), 0, 1)), x = lerp(a[1], to[1], u), y = lerp(a[2], to[2], u), z = lerp(a[3], to[3], u); cam.d = lerp(fit(a[4]), end ? B : fit(b[4]), u); cam.t.set(x, 0, z); cam._put(x, y, z, cam.d, lerp(a[5], to[5], u));
  }

  // ---------------------------------------------------------------- 车和人随时间的位置
  /** 演出车：从左边开进来，过头一点，嘀嘀倒回去停好；侧板放下、幕布拉开 */
  _truck(t) {
    const T = this.T, R = this.rig, a = this.at; let x = 0; if (this.mode === 'full') { x = t < T.gear ? lerp(-7.5, 2.4, easeOutCubic(clamp(t / T.gear, 0, 1))) : lerp(2.4, 0, smooth(clamp((t - T.gear) / (T.clang - T.gear), 0, 1))); const q = t - T.clang, k = clamp(q / 0.17, 0, 1); R.open(q < 0.17 ? k * k : 1 - 0.09 * Math.exp(-(q - 0.17) * 9) * Math.abs(Math.cos((q - 0.17) * 17))); R.draw(easeInOut(clamp((q - 0.12) / 0.38, 0, 1))); }
    R.root.position.x = a.x + x; R.roll(x); R.anim(this.rt, t > T.clang + 0.3); if (t < T.clang) R.root.position.y = Math.abs(Math.sin(t * 23)) * 0.02;
  }
  /** 你的运钞车：从右边拐进来，倒着慢慢停好，然后开后门 */
  _van(t, dt) {
    const S = this.S, T = this.T, v = S.grid.van, r = S.van.root, q = 1 - easeOutCubic(clamp((t - T.van) / (T.park - T.van), 0, 1)), x = v.x + 7.5 * q * q, z = v.rear + S.van.van.rear - 8.5 * q, d = this.vx === undefined ? 0 : Math.hypot(x - this.vx, z - this.vz); this.vx = x; this.vz = z;
    r.visible = t >= T.van; r.position.x = x; r.position.z = z; r.rotation.y = Math.atan2(15 * q, -8.5); if (r.rotation.y < 0) r.rotation.y += PI * 2; S.van.speed = dt ? -d / dt : 0; const u = t - T.park; S.van.pitch = u > 0 ? 0.03 * Math.exp(-u * 6) * Math.cos(u * 15) : 0; const k = clamp((u - 0.05) / 0.28, 0, 1); S.van.door = easeOutBack(k); S.van.van.doors.open(clamp(S.van.door, 0, 1.12));
  }
  /** 你：下车，绕过车尾，逆着人群进门 */
  _hero(t, dt) {
    const S = this.S, T = this.T, P = S.player, W = this.walk, [a, b] = this.legs; if (t < T.out) return; P.ch.root.visible = true; const held = clamp(t - T.look - 0.12, 0, T.still), still = held > 0 && held < T.still, u = clamp((t - held - T.out) / ((T.look + 0.12 - T.out) / 0.88 /* 装雕像时已经进了门：走完八成八 */), 0, 1), g = (u < 0.12 ? (u * u) / 0.24 : u - 0.06) / 0.94, s = g * (a + b), one = s < a, k = one ? s / a : (s - a) / b, A = W[one ? 0 : 1], B = W[one ? 1 : 2], x = lerp(A[0], B[0], k), z = lerp(A[1], B[1], k);
    const sp = dt ? Math.hypot(x - P.pos.x, z - P.pos.z) / dt : 0; P.pos.set(x, 0, z); P.yaw = u > 0.93 ? dampAngle(P.yaw, 0, 14, dt) : dampAngle(P.yaw, Math.atan2(B[0] - A[0], B[1] - A[1]), 16, dt); P.ch.root.rotation.y = P.yaw; const q = (this.hs ||= { speed: 0, pose: null, rate: 14, action: 'none', scared: false }); q.speed = u < 1 && !still ? Math.min(6.4, sp) : 0; q.pose = still ? STATUE : null; q.rate = still ? 40 : 14; P.ch.animate(dt, q); if (this._once('shh', still)) { this.me = true; this.su = this.sw = this.sh = 0; this.e.say.firstChild.textContent = L('我是摆设。', "I'm just decor."); this.e.say.hidden = false; S.audio.play('rl_huh', { vol: 0.5, delay: 0.3 }); } if (this._once('shoo', held >= T.still)) this.e.say.hidden = true; this._feet(s, x, z);
  }
  _feet(s, x, z) { const n = Math.floor(s / 1.15); if (n > (this.fn || 0)) { this.fn = n; this.S.audio.play('step', { vol: 0.5 }); this.S.fx.emit('dust', _a.set(x, 0.08, z), 2, { speed: 0.7, up: 0.4, size: 0.2 }); } }
  _crew(t, dt) {
    const S = this.S, T = this.T, v = S.grid.van; S.crew.list.forEach((w, i) => { const a = T.park + 0.25 + i * 0.12, u = clamp((t - a) / Math.min(0.7, T.end - 0.1 - a), 0, 1); if (t < a) return; const H = w.home, x = lerp(v.x + (i & 1 ? 0.4 : -0.4), H.x, u), z = lerp(v.rear + 0.4, H.z, u), sp = u < 1 && dt ? Math.hypot(x - w.x, z - w.z) / dt : 0; w.ch.root.visible = true; w.x = x; w.z = z; w.ch.root.position.set(x, 0.7 * (1 - smooth(clamp(u * 2.4, 0, 1))), z); w.yaw = u < 1 ? Math.atan2(H.x - v.x, H.z - v.rear) : 0.4; w.ch.root.rotation.y = w.yaw; w.ch.animate(dt, { speed: Math.min(5, sp), action: 'none', pose: null, carry: 'none' }); });
  }
  /** 抱虎的、扭头的、站在车边叫好的：这几种姿势归这里管（people.js 只替他们摆位置、放动作） */
  _pose(t) {
    const f = this.f; for (const p of this.out) if (p.st === 'hug') { const s = p.s; s.speed = 0; s.scared = false; s.action = 'none'; s.rate = 9; if (!p.item?.on) s.pose = HUG; s.look = t < this.T.turn ? 0.25 * Math.sin(t * 1.4 + p.ph) : clamp(wrapAngle(Math.atan2(f.x - p.x, f.z - p.z) - p.yaw), -1.3, 1.3); if (t >= this.T.turn) { s.rate = 26; s.pose = null; } }
  }
  /** 客人往外跑，赶在人能动之前全到；柜员和别的客人看见你下车，各自躲开 */
  _runs(t) {
    const T = this.T; let k = 0; for (const p of this.S.people.list) { const w = p.out ? T.run + k++ * 0.1 : T.out + 0.1 + p.i * 0.03; if (t < w || p.st === 'run' || p.st === 'watch' || p.st === 'hide') continue; if (p.item?.on) this._drop(p); if (!p.out) p.run = p.away; p.st = 'run'; p.goal = p.out ? 'watch' : 'hide'; p.seg = 1; p.y = 0; p.s.look = 0; p.spd = Math.max(p.out ? 3.4 : 2.4, p.run.L / Math.max(0.4, (p.out ? T.end - 0.25 : T.end - 0.1) - w)); }
  }
  /** 围着车看戏：隔一阵蹦一下叫好。走远了交还给 people.js 去藏（省绘制），走近再接过来 */
  _watch(dt) {
    const c = this.S.cam.t; for (const p of this.out) { const far = this.over && (Math.abs(p.x - c.x) > 17 || Math.abs(p.z - c.z) > 15); if (p.st === 'hide' && !far) p.st = 'watch'; if (p.st !== 'watch') continue; if (far) { p.st = 'hide'; continue; } const s = p.s, u = (this.rt + p.ph * 1.7) % 3.8; s.speed = 0; s.rate = 12; s.scared = false; s.look = 0; s.pose = null; s.action = u < 1.3 ? 'cheer' : 'none'; p.y = 0; p.yaw = dampAngle(p.yaw, this._to(p), 7, dt); }
  }

  /** 演的时候巡逻的站在原地张望，不走路线：演完、跳过，人能动那一刻他们都在同一处，也不会演着演着走到门口堵你 */
  _hold() { for (const [g, x, z, yaw, wi, wait] of this.men) { g.x = x; g.z = z; g.yaw = yaw; g.wi = wi; g.vx = g.vz = 0; g.see = 0; g.wait = this.over ? wait : g.way ? 0.5 : wait; } }

  // ---------------------------------------------------------------- 时间点
  _once(k, on) { if (!on || this.done[k]) return false; return (this.done[k] = true); }
  _cues(t) {
    const S = this.S, T = this.T, A = S.audio, a = this.at, full = this.mode === 'full', C = this.rig.spec.parts.cannon;
    if (full) {
      if (this._once('beep', t >= T.gear - 0.05)) sound(S, 'tg_beep', { vol: 0.8, rate: 1.2, pan: -0.4 });
      if (this._once('clang', t >= T.clang + 0.15)) { A.play('mallet'); A.play('potgong', { vol: 0.5, delay: 0.12 }); A.play('clothpull', { vol: 0.7, delay: 0.05 }); S.engine.shake(0.35); S.hitStop(0.04); for (let i = 0; i < 5; i++) S.fx.emit('dust', _a.set(a.x + lerp(STAGE.x0, STAGE.x1, i / 4), 0.15, a.z + STAGE.z1), 4, { speed: 2, up: 0.9, size: 0.45 }); }
      if (this._once('dud', t >= T.dud)) { A.play('pffft', { vol: 0.9 }); _a.set(a.x + C[0], C[1] + 0.7, a.z + 0.7); S.fx.emit('smoke', _a, 5, { speed: 0.4, up: 0.8, size: 0.3 }); S.fx.emit('confetti', _a, 1, { speed: 0.3, up: 1.6 }); A.play('rl_huh', { vol: 0.6, delay: 0.42 }); } // 全场等着，它吐出一张纸片
      if (this._once('squawk', t >= T.fire - 0.08)) A.play('squawk', { vol: 0.9 });
      if (this._once('door', t >= T.turn + 0.1)) A.play('open', { vol: 0.6 }); if (this._once('crowd', t >= T.turn + 0.12)) A.play('crowd', { vol: 0.9 });
      S.door.open(clamp((t - T.turn - 0.1) / 0.35, 0, 1)); this._runs(t);
    }
    if (this._once('fire', t >= T.fire)) { A.play('partycannon', { vol: full ? 1 : 0.6 }); S.engine.shake(full ? 0.3 : 0.12); _a.set(a.x + C[0], C[1] + 0.7, a.z + 0.7); for (let i = 0; i < 3; i++) S.fx.emit('confetti', _a, full ? 50 : 18, { speed: 2.4 + i * 1.6, up: 8 - i * 1.6, vel: [-1.6, 0, 1.4 + i * 0.8], life: 2.4 }); S.fx.emit('star', _a, 8, { speed: 3, up: 3 }); if (full) this.e.say.hidden = false; }
    if (this._once('hush', t >= T.turn)) { this.e.say.hidden = true; S.people.hear(); }
    if (this._once('step', t >= T.out)) { A.play('board', { vol: 0.9 }); if (!full) A.play('crowd', { vol: 0.5 }); }
    this._look(t); S.audio.loop('engine', t < T.clang ? 0.4 : t >= T.van && t < T.park ? 0.5 : t < T.park + 0.4 && t >= T.park ? 0.5 * (1 - (t - T.park) / 0.4) : 0, { rate: t < T.clang ? 1.1 : 0.8 });
  }
  /** 八只虎从左到右接连扭头张嘴，灯全亮一下（真有几盏要走近了才看得到，这里不漏底） */
  _look(t) {
    const L8 = (this.row ||= this._tigers().slice().sort((p, q) => p.x - q.x || p.z - q.z)); if (this._once('roar', t >= this.T.look)) L8.forEach((q, i) => sound(this.S, 'tg_open', { vol: 0.55, delay: i * 0.06, pan: clamp(q.x / 9, -0.8, 0.8), rate: 0.94 + i * 0.02 })); // 八声一次排好：掉帧时两只挤在同一帧也不会漏
    L8.forEach((q, i) => { if (!this._once('tg' + i, t >= this.T.look + i * 0.06)) return; q.show = new Array(10).fill(true); q.go('open'); });
  }

  // ---------------------------------------------------------------- 每帧
  rate() { return 1; }
  update(dt, rawDt) {
    if (this.over) { this._after(dt, rawDt); return; } const S = this.S, T = this.T, inp = S.input; this.t += dt; this.rt += dt; this.raw += rawDt; const t = Math.min(this.t, T.end);
    if (this.raw > 0.35 && (this.tap || inp.btn('action').pressed || inp.btn('throw').pressed || inp.btn('tool').pressed || Math.hypot(inp.move.x, inp.move.y) > 0.4)) { this.finish(true); return; } this.tap = false;
    this._truck(t); this._van(t, dt); this._hero(t, dt); this._crew(t, dt); this._cues(t); this._pose(t); this._watch(dt); this._hold(); this._shot(t); this._say(rawDt); if (this.t >= T.end) this.finish(false);
  }
  /** 鹦鹉嘴边的那句“开演啦”，后来是你头顶那句 */
  _say(dt) {
    const S = this.S, b = this.e?.say, W = S.engine.w, H = S.engine.h; if (!b || b.hidden) return; const w = (this.sw ||= b.offsetWidth), hh = (this.sh ||= b.offsetHeight); this.su = (this.su || 0) + dt; if (this.me) _a.set(S.player.pos.x, 2.1, S.player.pos.z); else { this.rig.parts.parrot.getWorldPosition(_a); _a.y += 1.05; } S.engine.project(_a, S.camera, _p);
    const x = clamp(_p.x + w * 0.24, w / 2 + 10, W - w / 2 - 10), y = Math.max(hh + H * 0.08, _p.y - 8); b.style.setProperty('--tx', clamp(_p.x - x + w / 2, 26, w - 26).toFixed(0) + 'px'); b.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%) scale(${easeOutBack(clamp(this.su / 0.2, 0, 1)).toFixed(3)})`;
  }
  /** 交还操作以后：黑边收走；车一直演，围着看的人隔一阵拍拍手 */
  _after(dt, rawDt) {
    if (!this.rig) return; this.rt += dt; if (this.root && (this.tail += rawDt) > this.T.tail) { this.root.remove(); this.root = this.e = null; } const c = this.S.cam.t, near = Math.abs(c.x - this.at.x) < 20 && Math.abs(c.z - this.at.z) < 17; if (near) this.rig.anim(this.rt, true); this._watch(dt);
    if (this.out.length && this.S.phase === 'play' && (this.clapT -= dt) <= 0) { this.clapT = 9; if (near) this.S.audio.play('clap', { vol: 0.22, pan: -0.4 }); }
  }

  // ---------------------------------------------------------------- 收场
  /** 演完的样子：跳过、演完、调试都落在这里 */
  _rest() {
    const S = this.S, v = S.grid.van, r = S.van.root, a = this.at, R = this.rig; R.root.position.set(a.x, 0, a.z); R.roll(0); R.open(1); R.draw(1); S.door.open(1); this._crowd(); S.audio.loop('engine', 0);
    r.visible = true; r.position.set(v.x, 0, v.rear + S.van.van.rear); r.rotation.y = PI; S.van.door = 1; S.van.van.doors.open(1); S.van.speed = 0; S.van.pitch = 0; for (const w of S.crew.list) { w.x = w.home.x; w.z = w.home.z; w.ch.root.visible = true; w.ch.root.position.set(w.x, 0, w.z); } S.level.vaultDoor?.set(1);
    for (const q of this._tigers()) if (this.mode && q.st === 'open') { q.go('far'); q.show = q.o.lamps.slice(); }
  }
  finish(skip) {
    if (this.over) return; this.over = true; const S = this.S, P = S.player, d = this.land; this._rest(); if (!this.mode) return; // 调试：主角留在院子里的出生点，自动玩家照旧
    this._hold(); P.hidden = false; P.silMat.visible = true; P.ch.root.visible = true; P.pos.set(d.x, 0, d.z); P.vx = P.vz = 0; P.yaw = 0; P.ch.root.rotation.y = 0; this._listen(false); for (const p of S.people.list) S.rf.hide.push(p.ch.root);
    S.cam.lens(36); S.cam.home(); this.e.say.hidden = this.e.skip.hidden = true; this.root.classList.add('off'); S.hud.root.classList.remove('show'); S.state.d.seen['bk.' + S.run.place.id] = S.run.no; S.state.save(); S._startPlay();
    S.ui.banner(S.run.place.name, S.run.place.sub, 'gold', skip ? 1500 : 1900);
  }
  /** 演的时候收起手电光锥和探头的扇形：低机位从侧面看是一片怪东西 */
  veil() { if (this.over || this.t >= this.T.end) return; const S = this.S; for (const g of S.guards.list) if (g.fan) g.fan.mesh.visible = false; for (const c of S.haz.cams) c.fan.mesh.visible = false; }
  dispose() { this._listen(false); this.root?.remove(); this.root = null; this.rig?.dispose(); this.rig = null; }
}
