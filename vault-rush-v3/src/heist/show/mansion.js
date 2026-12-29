// 豪宅的进场演出：假装是来赴宴的客人。不撞门、不出大动静，因为主人就睡在里头。
//   全套（第一次，7.5 秒）：车熄着火滑进月光花园 → 老管家开门，举烛台打量你，你一动不动 → 蜡像慢慢往前栽，差半尺碰到他鼻子，又被你从后面一把拽直 → 管家吓一跳，当什么都没看见，鞠躬“这边请” → 镜头穿过走廊停在主卧门口，暖光一起一伏，第一声呼噜 → 退回前厅，小窗亮起，人能动
//   短的（以后，2 秒）：主卧门缝里“呼噜……”，镜头往回拉，掠过管家时他“嘘——”；管家不迎客了，端着烛台背对你往走廊里走——他今晚在巡夜。mode 为 null（调试）直接是演完的样子
// 赴宴的蜡像车 makeRig('rich') 做好以后自动换它上场（坐着椅子滑进来，最后停在餐厅），没有就是你自己走进去。
// 所有东西进场时就建好，位置和机位都由时间直接算；跳过和演完走同一个 _rest()，落在同一处。管家那个人是 mansion.js 的，这里借来演，演完还回去。
import * as THREE from 'three';
import { clamp, lerp, smooth, easeInOut, easeOutBack, easeOutCubic, dampAngle, h } from '../../core/util.js';
import { RIGS, makeRig } from '../../art/rigs.js';
import { SAY } from '../../data/special.js';
import { SHOW } from '../../data/tune/heist.js';
import { L } from '../../i18n.js';
import { peek, still } from '../breakin/props.js';
import { say, sound } from '../mods/place/kit.js';

/** 时间表在 data/tune/heist.js 的 SHOW.mansion */
const { full: FULL, short: SHORT } = SHOW.mansion;
const PI = Math.PI, DOWN = (52 * PI) / 180, GRAB = { L: [1.75, 0.15, 0.35, 0], R: [1.75, 0.15, 0.35, 0], lean: -0.1, headX: 0.1 }, STIFF = { L: [0.12, 0.1, 0.12, 0], R: [0.12, 0.1, 0.12, 0], lean: 0, headX: 0 }, REST = { action: 'none', lean: 0 };
const _a = new THREE.Vector3(), _p = {};
/** 沿折线走到第 s 米 → { x, z, yaw } */
function along(W, s) { for (let i = 1; i < W.length; i++) { const dx = W[i][0] - W[i - 1][0], dz = W[i][1] - W[i - 1][1], l = Math.hypot(dx, dz) || 1e-3; if (s <= l || i === W.length - 1) { const k = clamp(s / l, 0, 1); return { x: W[i - 1][0] + dx * k, z: W[i - 1][1] + dz * k, yaw: Math.atan2(dx, dz) }; } s -= l; } return { x: W[0][0], z: W[0][1], yaw: 0 }; }
const long = (W) => W.reduce((n, p, i) => (i ? n + Math.hypot(p[0] - W[i - 1][0], p[1] - W[i - 1][1]) : 0), 0);

export default class MansionShow {
  /** mode: 'full' | 'short' | null（调试：直接是演完的样子） */
  constructor(S, mode) {
    if (mode === 'full' && still()) mode = 'short'; // 怕晃的人头一回也只看短的
    this.S = S; this.mode = mode; this.T = mode === 'short' ? SHORT : FULL; this.t = 0; this.raw = 0; this.done = {}; this.bell = 0; this.over = false; this.tail = 0; const f = (this.f = S.grid.front), v = S.grid.van; this.M = S.mods.list.find((m) => m.id === 'place/mansion') || null;
    this.land = { x: clamp(v.x, f.x0 + 0.6, f.x1 - 0.6), z: f.z + 1.75 }; S.grid.resolve(this.land, S.player.r); const D = (this.deep = this.M?.door || { x: f.x, z: f.z + 12, w: 4 }), G = S.grid, map = S.level.map, dine = (map.props || []).find((q) => q[0] === 'dining');
    this.table = dine ? { x: G.X(dine[1] - 0.9), z: G.Z(dine[2] + 1.0) } : { x: f.x + 8, z: f.z + 6 }; this.rich = RIGS.rich ? makeRig('rich') : null; if (this.rich) { this.rich.root.rotation.order = 'YXZ'; /* 往前栽要顺着它自己的脸 */ this.rich.onBubble = () => S.audio?.play('rl_bubble'); S.scene.add(this.rich.root); }
    if (!mode) { this.finish(true); return; }
    const d = v.door, L0 = this.land, gate = [f.x + 1.05, f.z + 1.15]; this.step = [[d.x, d.z], [v.x + (d.x < v.x ? -1.75 : 1.75), v.rear + 0.4], gate]; this.inn = [gate, [f.x + 0.4, f.z + 1.3], [L0.x, L0.z]]; const hall = Math.min(D.z - 5, f.z + 6.2);
    // 管家的几段路：门里 → 门口 → 让开 → 领进去（往餐厅那边拐）；短版从前厅往走廊里走
    this.meet = [[f.x - 1.1, f.z + 4], [f.x - 1.1, f.z + 1.15]]; this.lead = [[f.x - 1.1, f.z + 1.15], [f.x - 1.7, f.z + 3], [f.x + 2.2, hall]]; const w = this.M?.but?.way; this.off = w ? [[w[1].x, w[1].z - 4.2], [w[1].x, w[1].z]] : null; if (this.M) { this.M.quiet = this.M.lure = true; this.M.act = (g, dt) => this._butler(g, dt); }
    S.audio.warmPlace?.('mansion'); S.ui.bannerEl.hidden = true; const P = S.player; peek(S, P.ch.root, S.van.root); P.hidden = true; P.silMat.visible = false; P.ch.root.visible = false; P.pos.set(d.x, 0, d.z); P.yaw = 0; for (const q of S.crew.list) q.ch.root.visible = false; if (mode === 'short') { S.door.open(1); P.pos.set(L0.x, 0, L0.z); } else S.door.close();
    this._dom(); this._keys(); this.tap = false; this._tap = (e) => { if (!S.game.paused && !e.target.closest?.('button:not(.t-btn), .modal, input') && !e.repeat && !/^(Escape|KeyP|KeyF|Tab|F\d+|(Meta|Control|Alt|OS)(Left|Right)?)$/.test(e.code || '')) this.tap = true; };
    this._listen(true); S.hud.root.classList.add('show'); this._van(0, 0); this._shot(0);
  }
  _listen(on) { if (this._tap) for (const k of ['pointerdown', 'keydown']) (on ? addEventListener : removeEventListener)(k, this._tap, true); }

  // ---------------------------------------------------------------- 准备
  _dom() {
    const S = this.S, E = (this.e = {}); this.root = h('div.bk' + (this.mode === 'short' ? '.short' : ''), h('i.edge.t'), h('i.edge.b'), (E.say = h('div.bk-say', { hidden: true }, h('b', say(SAY.mansion.door)))), (E.skip = h('div.bk-skip', S.input.touch ? L('点一下跳过', 'Tap to skip') : L('按任意键跳过', 'Press any key to skip'))));
    S.ui.hud.append(this.root);
  }
  /** 机位表：[秒, x, y, z, 画面要装下几米宽, 俯角]；最后一段接到平时的俯视 */
  _keys() {
    const T = this.T, f = this.f, v = this.S.grid.van, D = this.deep, tall = this.S.engine.w < this.S.engine.h, crack = [D.x, 0.6, D.z - 1.4, tall ? 7 : 10.5, 0.82];
    this.keys = this.mode === 'short' ? [[0, ...crack], [T.back, ...crack]]
      : [[0, v.x - 0.5, 0.6, v.rear - 1.2, tall ? 9 : 17, 0.86], [T.park, v.x - 0.3, 0.8, f.z - 1.3, tall ? 8 : 13, 0.76], [T.meet, f.x, 1.15, f.z + 1.2, tall ? 5 : 7.4, 0.46], [T.in, f.x, 1.1, f.z + 1.3, tall ? 4.8 : 6.8, 0.46], [T.peek, ...crack], [T.back, crack[0], crack[1], crack[2] + 0.2, crack[3] * 0.94, crack[4]]];
  }

  // ---------------------------------------------------------------- 镜头
  _shot(t) {
    const S = this.S, cam = S.cam, E = S.engine, asp = E.w / E.h, K = this.keys, n = K.length, fit = (w) => clamp(Math.max(w / (0.65 * asp), w * 0.72), 6.5, 38); cam.lens(36);
    let i = 0; while (i < n && K[i][0] <= t) i++; const a = K[Math.max(0, i - 1)], end = i >= n, b = end ? null : K[i], B = cam.base(), L0 = this.land, z1 = end ? L0.z + cam._bias() : 0, to = end ? [this.T.end, L0.x, 0.6, z1, 0, DOWN] : b;
    const u = easeInOut(clamp((t - a[0]) / Math.max(1e-3, to[0] - a[0]), 0, 1)), x = lerp(a[1], to[1], u), y = lerp(a[2], to[2], u), z = lerp(a[3], to[3], u); cam.d = lerp(fit(a[4]), end ? B : fit(b[4]), u); cam.t.set(x, 0, z); cam._put(x, y, z, cam.d, lerp(a[5], to[5], u));
  }

  // ---------------------------------------------------------------- 车和人随时间的位置
  /** 车熄了火、关着灯，倒着慢慢滑到门口 */
  _van(t, dt) {
    const S = this.S, T = this.T, v = S.grid.van, r = S.van.root, k = this.rich ? 1 : clamp(t / Math.max(0.01, T.park), 0, 1), q = this.mode === 'short' ? 0 : (1 - k) ** 1.7, z = v.rear + S.van.van.rear - 6.5 * q, x = v.x + 1.6 * q * q, d = this.vz === undefined ? 0 : Math.hypot(z - this.vz, x - this.vx); this.vz = z; this.vx = x;
    r.position.x = x; r.position.z = z; r.rotation.y = PI - 0.22 * q; S.van.speed = dt ? -d / dt : 0; const u = this.mode === 'short' ? 9 : t - T.park; S.van.pitch = u > 0 ? 0.02 * Math.exp(-u * 6) * Math.cos(u * 14) : 0; const o = clamp((u - 0.1) / 0.3, 0, 1); S.van.door = easeOutBack(o); S.van.van.doors.open(clamp(S.van.door, 0, 1.12));
  }
  /** 你：下车走到门口，站得笔直；管家让开以后进门。有蜡像车的时候你躲在椅背后面，到前厅才溜出来 */
  _hero(t, dt) {
    const S = this.S, T = this.T, P = S.player, R = this.rich, q = (this.hs ||= { speed: 0, pose: null, rate: 14, action: 'none', scared: false }); let p, s = 0, stand = false;
    if (this.mode === 'short') { p = { ...this.land, yaw: 0 }; stand = true; } else if (t < T.out) return; else if (t < T.in) { const n = long(this.step), u = clamp((t - T.out) / (T.meet - T.out), 0, 1); s = smooth(u) * n; p = along(this.step, s); if (u >= 1) { stand = true; p.yaw = -PI / 2; } } else { const n = long(this.inn), u = clamp((t - T.in) / 0.9, 0, 1); s = 20 + smooth(u) * n; p = along(this.inn, smooth(u) * n); if (u >= 1) { stand = true; p.yaw = 0; } }
    if (R) { R.root.position.set(p.x, 0, p.z); R.root.rotation.y = p.yaw; const a = t - T.fix; R.root.rotation.x = this.mode !== 'full' ? 0 : a < 0 ? 0.52 * clamp((t - T.slip) / (T.fix - T.slip), 0, 1) ** 2 : 0.52 * Math.exp(-a * 9) * Math.cos(a * 24); R.y = 0.34 * Math.abs(Math.sin(R.root.rotation.x)); R.anim?.(t, stand); }
    P.ch.root.visible = !R || t >= T.back - 0.2; const sp = dt ? Math.hypot(p.x - P.pos.x, p.z - P.pos.z) / dt : 0; P.pos.set(p.x, 0, p.z); P.yaw = this.yawed ? dampAngle(P.yaw, p.yaw, 13, dt) : ((this.yawed = true), p.yaw); P.ch.root.position.set(p.x, 0, p.z); P.ch.root.rotation.y = P.yaw; q.speed = stand ? 0 : Math.min(5, sp); q.pose = stand && t < T.in && this.mode === 'full' ? STIFF : null;
    if (R && this.mode === 'full' && t < T.in) { const k = smooth(clamp((t - T.fix + 0.55) / 0.25, 0, 1)) * (1 - smooth(clamp((t - T.fix - 0.3) / 0.16, 0, 1))); if (k > 0) { P.ch.root.visible = true; P.yaw = p.yaw; P.ch.root.position.set(p.x - Math.sin(p.yaw) * 0.72, 0.25 - 1.25 * (1 - k), p.z - Math.cos(p.yaw) * 0.72); P.ch.root.rotation.y = p.yaw; q.pose = GRAB; } } // 从椅背后头冒出来，一把拽住 q.rate = stand ? 24 : 14; P.ch.animate(dt, q);
    const n = Math.floor(s / 1.1); if (n > (this.fn || 0) && !R) { this.fn = n; S.audio.play('step', { vol: 0.3 }); }
  }
  _crew(t, dt) {
    const S = this.S, T = this.T, v = S.grid.van; S.crew.list.forEach((w, i) => { const a = (this.mode === 'short' ? 0 : T.back - 0.9) + i * 0.1, u = clamp((t - a) / 0.8, 0, 1); if (t < a) return; const H = w.home, x = lerp(v.x + (i & 1 ? 0.4 : -0.4), H.x, u), z = lerp(v.rear + 0.4, H.z, u), sp = u < 1 && dt ? Math.hypot(x - w.x, z - w.z) / dt : 0; w.ch.root.visible = true; w.x = x; w.z = z; w.ch.root.position.set(x, 0, z); w.yaw = u < 1 ? Math.atan2(H.x - v.x, H.z - v.rear) : 0.4; w.ch.root.rotation.y = w.yaw; w.ch.animate(dt, { speed: Math.min(4, sp), action: 'none', pose: null, carry: 'none' }); });
  }
  /** 管家归这里演。mansion.js 每帧叫一次；返回姿势 = 这一帧归我管 */
  _butler(g, dt) {
    if (this.over) return null; const T = this.T, t = Math.min(this.t, T.end), c = g.ch; let p, go = true; g.vx = g.vz = 0; g.see = 0;
    if (this.mode === 'short') { if (!this.off) return null; const u = clamp(t / T.end, 0, 1); p = along(this.off, u * long(this.off)); go = u < 1; } else if (t < T.bow) { const n = long(this.meet), u = clamp((t - T.door) / (T.meet - 0.25 - T.door), 0, 1); p = along(this.meet, smooth(u) * n); go = u > 0 && u < 1; if (u >= 1) p.yaw = PI / 2; } else { const n = long(this.lead), u = clamp((t - T.in) / (T.end - T.in), 0, 1); p = along(this.lead, u * n); go = u > 0 && u < 1; if (!go && u <= 0) p.yaw = PI / 2; }
    c.bow = clamp(t - T.ahem, 0, 0.35) * 0.45 * (t < T.fix ? 1 : 0) - (t >= T.fix && t < T.bow ? 0.3 * Math.sin(clamp((t - T.fix) / 0.45, 0, 1) * PI) : 0) + 0.95 * smooth(clamp((t - T.bow) / 0.25, 0, 1)) * (1 - smooth(clamp((t - T.bow - 0.75) / 0.3, 0, 1))); if (go && dt && this.by) { const k = Math.min(1, 3.4 / Math.max(1e-3, Math.hypot(p.x - g.x, p.z - g.z) / dt)) / dt; g.vx = (p.x - g.x) * k; g.vz = (p.z - g.z) * k; } g.x = p.x; g.z = p.z; g.yaw = this.by === undefined ? p.yaw : dampAngle(g.yaw, p.yaw, 9, dt); this.by = 1; return REST;
  }

  // ---------------------------------------------------------------- 时间点
  _once(k, on) { if (!on || this.done[k]) return false; return (this.done[k] = true); }
  _cues(t) {
    const S = this.S, T = this.T, A = S.audio, full = this.mode === 'full', M = this.M;
    if (full) {
      if (this._once('stop', t >= T.park)) A.play('winchjam', { vol: 0.25, rate: 0.7 }); if (this._once('step', t >= T.out)) A.play('open', { vol: 0.35, rate: 0.8 });
      if (this._once('door', t >= T.door)) A.play('catcreak', { vol: 0.7, rate: 0.7 }); S.door.open(clamp((t - T.door) / 0.5, 0, 1)); if (this._once('ahem', t >= T.ahem)) A.play('ahem', { vol: 0.8, rate: 0.85, pan: -0.2 });
      if (this._once('slip', t >= T.slip)) A.play('rl_creak', { vol: 0.6, rate: 0.8 }); if (this._once('fix', t >= T.fix)) { A.play('rl_slap', { vol: 0.7 }); A.play('rl_wobble', { vol: 0.4, delay: 0.05 }); if (this.M) this.M.but && S.fx.emit('spark', _a.set(this.M.but.x + 0.4, 1.7, this.M.but.z + 0.2), 5, { speed: 1, up: 1.4, size: 0.08 }); }
      if (this._once('bow', t >= T.bow + 0.12)) { this.e.say.hidden = false; A.play('click', { vol: 0.4 }); } if (this._once('hush', t >= T.in + 0.5)) this.e.say.hidden = true;
    }
    else { // 短的也得有一句：门里打着呼噜，镜头掠过管家，他先冲你嘘一声
      if (this._once('snore', t >= T.breath + 0.1)) this._line(L('呼噜……', 'Zzz…'), this.deep); if (this._once('psst', t >= T.back + 0.3)) { this._line(L('嘘——', 'Shh.'), null); S.audio.play('rl_huh', { vol: 0.4, rate: 0.8 }); } if (this._once('gone', t >= T.end - 0.08)) this.e.say.hidden = true;
    }
    if (this._once('breath', t >= T.breath) && M) { M.breath.phase = 'out'; M.breath.t = 0; sound(S, 'ms_out', { vol: 0.95 }); } if (t > T.breath + 0.1 && M && !this.done.loud && t >= T.breath + M.breath.len) { this.done.loud = true; M.quiet = false; sound(S, 'ms_in', { vol: 0.6 }); }
    if (this._once('bell', t >= (full ? T.back + 0.1 : T.end - 0.5))) A.play('catbell', { vol: 0.5 }); S.audio.loop('engine', full && !this.rich && t < 0.5 ? 0.22 * (1 - t / 0.5) : 0, { rate: 0.7 });
  }

  // ---------------------------------------------------------------- 每帧
  rate() { return 1; }
  update(dt, rawDt) {
    if (this.over) { if (this.root && (this.tail += rawDt) > this.T.tail) { this.root.remove(); this.root = this.e = null; } return; } const S = this.S, T = this.T, inp = S.input; this.t += dt; this.raw += rawDt; const t = Math.min(this.t, T.end);
    if (this.raw > 0.35 && (this.tap || inp.btn('action').pressed || inp.btn('throw').pressed || inp.btn('tool').pressed || Math.hypot(inp.move.x, inp.move.y) > 0.4)) { this.finish(true); return; } this.tap = false;
    this._van(t, dt); this._hero(t, dt); this._crew(t, dt); this._cues(t); this._shot(t); this._say(rawDt); if (this.t >= T.end) this.finish(false);
  }
  /** 换一句，冒在哪：at 是门口，空着就是管家嘴边 */
  _line(s, at) { const b = this.e.say; b.firstChild.textContent = s; b.hidden = false; this.sayAt = at; this.su = this.sw = this.sh = 0; }
  /** 管家嘴边（或主卧门口）的那句 */
  _say(dt) {
    const S = this.S, b = this.e?.say, W = S.engine.w, H = S.engine.h, g = this.M?.but; if (!b || b.hidden || !g) return; const w = (this.sw ||= b.offsetWidth), hh = (this.sh ||= b.offsetHeight); this.su = (this.su || 0) + dt; const D = this.sayAt; if (D) _a.set(D.x, 2.3, D.z - 0.6); else _a.set(g.x, 2.35 - (g.ch.bow || 0) * 0.6, g.z); S.engine.project(_a, S.camera, _p); if (D) this.su = Math.min(this.su, 0.2) + 0.02 * Math.sin(this.raw * 5); // 门口那句跟着呼噜一胀一缩
    const x = clamp(_p.x + w * 0.24, w / 2 + 10, W - w / 2 - 10), y = Math.max(hh + H * 0.08, _p.y - 8); b.style.setProperty('--tx', clamp(_p.x - x + w / 2, 26, w - 26).toFixed(0) + 'px'); b.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%) scale(${easeOutBack(clamp(this.su / 0.2, 0, 1)).toFixed(3)})`;
  }

  // ---------------------------------------------------------------- 收场
  /** 演完的样子：跳过、演完、调试都落在这里。管家还给 mansion.js：伺候的回餐厅，巡夜的从走廊口接着往前走 */
  _rest() {
    const S = this.S, v = S.grid.van, r = S.van.root, M = this.M, g = M?.but; S.door.open(1); S.audio.loop('engine', 0); r.position.set(v.x, 0, v.rear + S.van.van.rear); r.rotation.y = PI; S.van.door = 1; S.van.van.doors.open(1); S.van.speed = 0; S.van.pitch = 0;
    for (const w of S.crew.list) { w.x = w.home.x; w.z = w.home.z; w.ch.root.visible = true; w.ch.root.position.set(w.x, 0, w.z); } if (this.rich) { const R = this.rich; R.y = 0; R.root.position.set(this.table.x, 0, this.table.z); R.root.rotation.set(0, 0, 0); if (!this.kept) S.areas?.own(R.root, this.table.x, this.table.z); this.kept = true; } /* 停进餐厅才归那间屋子管：早交出去，屋子没翻开它就一直不画，前头的戏全没了主角 */
    if (M) { M.quiet = M.lure = false; M.act = null; } if (g) { g.ch.bow = 0; if (this.mode && g.way) { g.x = g.way[1].x; g.z = g.way[1].z; g.yaw = PI / 2; g.wi = 2 % g.way.length; g.see = 0; g.wait = 0; } }
  }
  finish(skip) {
    if (this.over) return; this.over = true; const S = this.S, P = S.player, d = this.land; this._rest(); if (!this.mode) return; // 调试：主角留在院子里的出生点，自动玩家照旧
    P.hidden = false; P.silMat.visible = true; P.ch.root.visible = true; P.pos.set(d.x, 0, d.z); P.vx = P.vz = 0; P.yaw = 0; P.ch.root.rotation.y = 0; this._listen(false);
    S.cam.lens(36); S.cam.home(); this.e.say.hidden = this.e.skip.hidden = true; this.root.classList.add('off'); S.hud.root.classList.remove('show'); S.state.d.seen['bk.' + S.run.place.id] = S.run.no; S.state.save(); S._startPlay();
    S.ui.banner(S.run.place.name, S.run.place.sub, 'gold', skip ? 1500 : 1900);
  }
  /** 演的时候收起手电光锥和探头的扇形：低机位从侧面看是一片怪东西 */
  veil() { if (this.over || this.t >= this.T.end) return; const S = this.S; for (const g of S.guards.list) if (g.fan) g.fan.mesh.visible = false; for (const c of S.haz.cams) c.fan.mesh.visible = false; }
  dispose() { this._listen(false); this.root?.remove(); this.root = null; if (this.M) { this.M.quiet = false; this.M.act = null; } this.rich?.dispose?.(); this.rich = null; }
}
