import { alight, crewOut, resetExit } from './breakin/exit.js';
// 破门而入：进场演出的导演。头一次来这家银行演全套（9 到 10 秒），以后每趟换一套短的（4 到 5 秒），按任意键 / 点屏幕就跳过；系统里减少了动画的只给一眼结果。
//   门开之前各演各的（breakin/acts.js 八套桥段，每家头一次演哪套、再来按这一单的种子挑，见 breakin/pick.js）
//   → 砰！门开了，众人各自受惊：举手的、泼了咖啡的、躲在绿植后头抖的，还有一位头也不抬接着填单子 → 站定，喊一嗓子
//   → 切到柜员：全套里手抖，先拍了两样别的才拍对报警钮 → 「警报已发出，安保 N 秒后赶到」飞进倒计时，镜头滑到主角头顶，开始
// 道具进场时一次造好（breakin/props.js），演完整套拆掉；每个镜头、每个人的位置都由时间直接算，慢动作、掉帧、暂停、快进都落在同一处。
import * as THREE from 'three';
import { clamp, lerp, smooth, easeInOut, easeOutCubic, easeOutBack, h } from '../core/util.js';
import { boxOf } from '../core/screen.js';
import { canvasTex, glassMat } from '../art/materials.js';
import { icon } from '../ui/icons.js';
import { L, tr } from '../i18n.js';
import { SKIN } from '../data/tune/skin.js';
import { BREAK } from '../data/tune/heist.js';
import { ACTS, KICK, SHOUT, resetPoses } from './breakin/acts.js';
import { actOf, slowmo, timeline, blocks } from './breakin/pick.js';
import { Props, bars, WRONG, peek, still } from './breakin/props.js';
import { B } from '../art/characterKit.js';
import { reach } from '../art/reach.js';

/** 落到俯视时头顶那句招呼：[头一次, 再来] */
const LINE = [
  [tr('快搬公司，上门取件！', 'Quick Movers! Here for a pickup!'), tr('老客户，又来搬家啦！', 'Regular customer! Moving day again!')],
  [tr('打扰了！快搬公司！', 'Pardon us! Quick Movers!'), tr('大家好，又是我们！', "Hi everyone, it's us again!")],
  [tr('珠宝太重？我来搬！', "Jewels too heavy? We'll carry them!"), tr('听说又上新货了？', 'Heard you got new stock?')],
  [tr('快搬公司，马上搬空！', 'Quick Movers! Empty in no time!'), tr('今天也是搬运日！', "It's moving day. Again!")],
  [tr('文物搬迁，请让一让！', 'Moving the exhibits, coming through!'), tr('闭馆啦，都让一让！', "Museum's closed! Coming through!")],
  [tr('储备库的金条，我包了！', "I'll take all your gold bars!"), tr('快搬公司，最后一趟！', 'Quick Movers! One last trip!')],
];
const LAND = { L: [0.6, 1.1, 0.3, 0], R: [0.6, 1.1, 0.3, 0], lean: 0.36, headX: -0.2, crouch: 0.24 };
/** 错按的那几样：响什么、冒什么字、喷什么 */
const OOPS = { punch: [L('打卡？', 'Clock in?'), 'stamp'], coffee: [L('咖啡？', 'Coffee?'), 'pffft'], bell: [L('服务铃？', 'Service?'), 'rl_bell'], radio: [L('迪斯科？', 'Disco?'), 'rl_riff'], staple: [L('订书机？', 'Stapler?'), 'stamp'], popper: [L('生日快乐？', 'Happy birthday?'), 'partycannon'] };
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _p1 = new THREE.Vector3(), _l1 = new THREE.Vector3(), _p = {};
const BURST = (() => { let d = ''; for (let i = 0; i < 28; i++) { const a = (i / 28) * 6.2832, r = i & 1 ? 58 + ((i * 7) % 5) * 2 : 88 + ((i * 11) % 7) * 2.4; d += `${i ? 'L' : 'M'}${(Math.cos(a) * r * 1.22).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`; } return `<svg viewBox="-130 -110 260 220"><path class="b" d="${d}z"/><path class="m" transform="scale(.86)" d="${d}z"/><path class="t" transform="scale(.66)" d="${d}z"/></svg>`; })();
const segHit = (s, x, z, r) => x > s.x0 - r && x < s.x1 + r && z > s.z0 - r && z < s.z1 + r;

export class BreakIn {
  /** mode: 'full' | 'short' | null（调试：直接是演完的样子） */
  constructor(S, mode, visits) {
    this.S = S; this.calm = !!mode && still(); this.mode = mode = this.calm ? 'short' : mode; this.full = mode === 'full'; const run = S.run, seen = S.state.d.seen, want = S.debug && new URLSearchParams(location.search).get('bk'), f = (this.f = S.grid.front), v = S.grid.van;
    this.id = ACTS[want] ? want : actOf({ skin: run.skin, seed: run.seed, first: this.full, last: seen.bkAct }); this.act = ACTS[this.id]; this.T = timeline(this.id, this.full && BREAK.acts[this.id].full ? 'full' : 'short'); this.sk = 1;
    this.t = 0; this.raw = 0; this.w = 0; this.q = -9; this.done = {}; this.st = {}; this.tail = 0; this.bell = 0; this.line = (LINE[run.skin] || LINE[0])[visits ? 1 : 0];
    const L = (this.land = { x: clamp(v.x, f.x0 + 0.6, f.x1 - 0.6), z: f.z + 1.75 }); S.grid.resolve(L, S.player.r); this.over = false; this.hit = f.z - 0.05 - v.rear; this.i0 = (S.door?.n || 4) / 2; this.lx = S.door ? S.door.leafX(this.i0) : f.x;
    if (!mode) { this.finish(true); return; }
    const P = S.player; peek(S, P.ch.root, S.van.root); if (!this.calm) { S.door.close(); this.P = new Props(S); resetPoses(); this.act.warm?.(this); this._extras(); this._sky(); this._clear(true); } this._dom(); if (!this.calm) this._plan(); P.hidden = true; P.silMat.visible = false; P.ch.root.visible = false; P.pos.set(L.x, 0, L.z); P.yaw = 0; for (const w of S.crew.list) w.ch.root.visible = false;
    this.men = S.guards.list.map((g) => [g, g.x, g.z, g.yaw, g.wi, g.wait, Math.hypot(g.x - f.x, g.z - f.z) < 15]); this.tap = false; this._tap = (e) => { if (!S.game.paused && !e.target.closest?.('button:not(.t-btn), .modal, input') && !e.repeat && !/^(Escape|KeyP|KeyF|Tab|F\d+|(Meta|Control|Alt|OS)(Left|Right)?)$/.test(e.code || '')) this.tap = true; }; this._listen(true); S.hud.root.classList.add('show'); if (this.calm) this._still(); else this._shot(0);
  }

  _listen(on) { for (const k of ['pointerdown', 'keydown']) (on ? addEventListener : removeEventListener)(k, this._tap, true); }

  // ---------------------------------------------------------------- 准备
  /** 路尽头的天和远处楼影：平时俯视看不到，只有这个低机位会穿帮 */
  _sky() {
    const id = this.S.run.skin, dark = this.S.dark, C = dark ? ['#0c1430', '#24305a', '#131a34'] : [['#8b83a0', '#f2bf98', '#8a7488'], ['#eaa57e', '#ffe0b0', '#b07a68'], ['#2c2c50', '#806080', '#3a3050'], ['#a9cbd0', '#ffe8c6', '#93a8ac'], ['#74838a', '#bcc6c0', '#647278'], ['#e0906a', '#ffd89c', '#a56a60']][id];
    const t = canvasTex(256, 160, (g, w, q) => { const l = g.createLinearGradient(0, 0, 0, q); l.addColorStop(0, C[0]); l.addColorStop(0.8, C[1]); g.fillStyle = l; g.fillRect(0, 0, w, q); let s = id * 97 + 3; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (const [y, a] of [[0.62, 0.45], [0.76, 1]]) { g.globalAlpha = a; g.fillStyle = C[2]; for (let x = -4; x < w;) { const b = 9 + r() * 16, hh = (0.1 + r() * 0.24) * q; g.fillRect(x, y * q - hh * 0.5, b, q); if (r() < 0.3) g.fillRect(x + b / 2 - 0.6, y * q - hh * 0.5 - 9, 1.2, 9); x += b + r() * 2; } } g.globalAlpha = 0.9; g.fillStyle = dark || id === 2 || id === 0 ? '#ffd07a' : '#ffe9c0'; for (let i = 0; i < 70; i++) g.fillRect(r() * w, q * (0.72 + r() * 0.26), 1.3, 1.7); });
    const m = (this.sky = new THREE.Mesh(new THREE.PlaneGeometry(46, 28), new THREE.MeshBasicMaterial({ map: t, fog: false }))); m.position.set(this.f.x, 11, this.S.grid.van.z - 50); this.S.scene.add(m); this.S.rf.hide.push(m); const B = this.S.scene.background; this.bg = [B.clone(), new THREE.Color(C[0])]; B.copy(this.bg[1]); // 竖屏时天幕够不到画面最上沿，底色先换成天色
  }
  _dom() {
    const S = this.S, E = (this.e = {}), touch = S.input.touch;
    this.root = h('div.bk' + (this.mode === 'short' ? '.short' : ''), h('i.edge.t'), h('i.edge.b'), (E.burst = h('div.bk-burst', { hidden: true }, h('div.sv', { html: BURST }), (E.bt = h('b', tr('砰！', 'BAM!'))))), (E.say = h('div.bk-say', { hidden: true }, (E.st = h('b', this.act.say)))),
      (E.msg = h('div.bk-msg', { hidden: true }, icon('siren'), h('div', h('b', tr('警报已发出！', 'Alarm sent!')), h('span', tr('安保 ', 'Guards in '), h('em.num', String(Math.ceil(S.time))), tr(' 秒后赶到', ' s'))))), (E.skip = h('div.bk-skip', touch ? L('点一下跳过', 'Tap to skip') : L('按任意键跳过', 'Press any key to skip'))));
    S.ui.hud.append(this.root);
  }
  /** 机位：开场先算好，挑没有柱子、牌子、后脑勺挡着的一侧 */
  _plan() {
    const S = this.S, G = S.grid, f = this.f, e = S.engine, asp = (this.asp = e.w / e.h), need = f.w / 2 + (asp < 1 ? 0.5 : 1.7); let D = 10.6, fov = (2 * Math.atan(need / (D * asp)) * 180) / Math.PI; if (fov > 50) { D *= Math.tan((fov * Math.PI) / 360) / Math.tan((50 * Math.PI) / 360); fov = 50; } this.D = Math.min(D, 16); this.fov = clamp(fov, 33, 54);
    const free = (x, z, tx, tz, h0, r = 0.45) => !G.solids.some((s) => s.on && s.h >= h0 && segHit(s, x, z, r)) && G.los(x, z, tx, tz, r, { h: h0 }), sign = S.level.plan.props.filter((p) => p.id === 'kiosk').map((p) => ({ x: p.x + Math.sin(p.yaw) * 0.22, z: p.z + Math.cos(p.yaw) * 0.22, ux: Math.cos(p.yaw), uz: -Math.sin(p.yaw) })); // 大堂经理台上那块高牌子，碰撞盒里看不出来，最容易挡脸
    // 开场低机位：主角喊话时（推近之后）和落地时各量一次，看谁挡在镜头和主角之间；挡脸比挡身子严重得多
    const L = this.land, P = S.people.list, c = new THREE.Vector3(), hide = (px, pz, half, y0, y1) => { const k = (pz - L.z) / (c.z - L.z); if (k < 0.02 || k > 0.97) return 0; const side = 1 - Math.abs(px - lerp(L.x, c.x, k)) / (half + 0.44 * (1 - k)); if (side <= 0) return 0; const hit = (y, r) => Math.max(0, Math.min(y1, lerp(y, c.y, k) + r * (1 - k)) - Math.max(y0, lerp(y, c.y, k) - r * (1 - k))) / (2 * r * (1 - k)); return Math.min(1, side * 2.5) * (hit(1.36, 0.36) * 3 + hit(0.62, 0.36)); };
    const bad = (x, y) => { let n = Math.abs(x) * 0.16 + y * 1.1; for (const w of [0.35, 1]) { this._camA(1, w, x, y, c); if (!free(c.x, c.z, f.x, f.z + 1, 1.7)) n += 9; for (const p of P) { n += hide(p.x0, p.z0, 0.44, 0, 1.85) * 1.6; const d = Math.hypot(p.x0 - c.x, p.z0 - c.z); if (d < 1.3) n += (1.3 - d) * 4; } if (w === 1) n += hide(S.people.op.x, S.people.op.z, 0.44, 0, 1.85) * 1.6; /* 冲到按钮前的那位 */ for (const p of sign) n += hide(p.x, p.z, 0.56, 1.44, 1.8) * 1.6; if (asp < 1) for (const s of G.solids) if (s.on && s.h > 0.95 && s.z1 < c.z && s.z1 > c.z - 3.4 && segHit(s, lerp(c.x, L.x, 0.16), s.z1, 0.7)) n += w * 0.9; /* 竖屏镜头退得深：别让闸机、矮墙占掉画面下半截 */ } return n; };
    let bs = 1e9; for (const y of [0, 0.45, 0.9]) for (const m of [1.5, -1.5, 0.7, -0.7, 2.6, -2.6, 3.5, -3.5, 4.6, -4.6]) { const x = (m * this.D) / 10.6, n = bad(x, y); if (n < bs) { bs = n; this.cx = x; this.cy = y; } }
    if (this.sky) this.sky.scale.x = asp < 1 ? 1.7 : 1; this._camA(1, 1, this.cx, this.cy, c); for (const p of P) { let l = 0, i = 1; const R = p.away; p.stay = false; for (let d = 0.3; i < R.length && d < 4; d += 0.3) { while (i < R.length && d > l + R[i].l) l += R[i++].l; if (i < R.length) { const k = (d - l) / R[i].l; if (hide(lerp(R[i - 1].x, R[i].x, k), lerp(R[i - 1].z, R[i].z, k), 0.44, 0, 1.85) > 0.4) p.stay = true; } } } // 逃跑路线会横过主角面前的，先举着手愣住，等镜头切走再跑
    // 按钮特写：人在按钮一侧、镜头在另一侧；小红灯换到不挡按钮的那边
    const O = S.people, F = O.opYaw, fx = Math.sin(F), fz = Math.cos(F); let b = null; const cut = (p, ax, az, bx, bz) => { const nx = p.uz, nz = -p.ux, da = (ax - p.x) * nx + (az - p.z) * nz, db = (bx - p.x) * nx + (bz - p.z) * nz; if (da * db > 0) return false; const k = da / (da - db || 1); return Math.abs((lerp(ax, bx, k) - p.x) * p.ux + (lerp(az, bz, k) - p.z) * p.uz) < 0.86; }, hid = (x, z) => sign.some((p) => cut(p, x, z, O.at.x, O.at.z) || cut(p, x, z, O.op.x, O.op.z));
    for (const a of [0.8, 0.5, 1.05, 0.2, 1.35]) for (const d of [3, 2.6, 3.4]) for (const s of S.run.skin === 1 || S.run.skin === 5 ? [-1, 1] : [1, -1]) /* 这两家柜台上的绿台灯在左手边，会盖住手 */ { const w = F + s * a, x = O.op.x + Math.sin(w) * d, z = O.op.z + Math.cos(w) * d; if (!b && !hid(x, z) && free(x, z, O.at.x, O.at.z, 1.2, 0.3)) b = { x, z }; } b ||= { x: O.op.x + fx * 2.7 + fz * 0.8, z: O.op.z + fz * 2.7 - fx * 0.8 }; this.B = b; this.tfov = asp < 1 ? 54 : 36; this.keys = this.act.keys(this); O.lampAway(b);
  }
  /** 近景：顺着大门机位的方向凑近，装得下 w × h 米就停 */
  _near(key, fov, pos, look) { const at = key[1]; if (!at) return; const E = this.S.engine, tan = Math.tan((fov * Math.PI) / 360), d = Math.max(key[3] / (2 * tan), (key[2] * (E.w < E.h ? 0.74 : 1)) / (2 * tan * (E.w / E.h))); look.set(at[0], at[1], at[2]); _d.copy(pos).sub(look); const l = _d.length(); if (l > d) pos.copy(look).addScaledVector(_d, Math.max(1.6, d) / l); }
  /** 大门低机位：u 慢推进度，w 撞门后的跟推进度，cx / cy 横向与高度偏移 */
  _camA(u, w, cx, cy, out) { const f = this.f; return out.set(f.x + cx * (1 - 0.35 * w), 2.55 - 0.45 * w + cy, f.z + this.D * (1.04 - 0.06 * u - 0.24 * w)); }

  // ---------------------------------------------------------------- 镜头
  _shot(t) {
    const E = this.S.engine; if (Math.abs(E.w / E.h - this.asp) > 0.02) this._plan(); // 演到一半转屏、拉窗口：按新画幅重新取景
    const S = this.S, T = this.T, f = this.f, L = this.land, cam = S.cam, P = S.player;
    if (t < T.cut) { // 低机位看大门：桥段自己报看哪儿（keys），没报的就是整扇大门，撞门后跟着主角再推一把
      const u = clamp(t / T.bang, 0, 1), w = easeInOut(clamp((t - T.bang - 0.12) / (T.cut - T.bang), 0, 1)); this._camA(u, w, this.cx, this.cy, _a); _b.set(lerp(f.x, L.x, w * 0.8), 1.28 - 0.12 * w, f.z + 1.2 * w); const F = this.fov * (1 - 0.06 * w), K = this.keys; let i = 0; while (i < K.length - 1 && t >= K[i + 1][0]) i++;
      const k = K[i][4] ? easeInOut(clamp((t - K[i][0]) / K[i][4], 0, 1)) : 1; _p1.copy(_a); _l1.copy(_b); if (k < 1 && i) this._near(K[i - 1], F, _p1, _l1); this._near(K[i], F, _a, _b); _a.lerpVectors(_p1, _a, k); _b.lerpVectors(_l1, _b, k); cam.shot(_a, _b, F); for (const p of S.people.list) p.off = blocks(_a, _b, p, Math.tan((F * Math.PI) / 360) * this.asp, p.off); /* 正好站在镜头上、挡在正中间的那位先不画，镜头退远了才回来 */ return;
    }
    if (t < T.back) { // 柜员正面：手、按钮、惊慌的脸都在画面里
      const O = S.people, u = clamp((t - T.cut) / (T.back - T.cut), 0, 1), k = (this.full ? (this.asp < 1 ? 1.75 : 1.38) : 1.26) - 0.2 * easeOutCubic(u), hit = Math.max(0, 1 - Math.abs(t - T.slap - 0.05) * 9); { const m = this.asp < 1 ? 0.28 : 0.4; _b.set(lerp(O.op.x, O.at.x, m), this.full ? 1.34 : 1.5, lerp(O.op.z, O.at.z, m)); } /* 竖屏窄，先保住脸 */ _a.set(lerp(_b.x, this.B.x, k), (this.full ? 2.62 : 1.78) - 0.06 * hit, lerp(_b.z, this.B.z, k)); /* 全套要看清台面上按错的是哪样：抬高往下看，前头的屏幕、打卡机才不挡脸 */ cam.shot(_a, _b, this.tfov * (1 - 0.05 * hit)); for (const p of O.list) p.off = p !== O.slapper && Math.hypot(p.x - _a.x, p.z - _a.z) < 1.7; return;
    }
    const u = easeInOut(clamp((t - T.back) / (T.end - T.back), 0, 1)), O = S.people.at, B = cam.base(), z1 = P.pos.z + cam._bias(); cam.t.set(lerp(O.x, P.pos.x, u), 0, lerp(O.z, z1, u)); cam.d = B * (0.74 + 0.26 * u + Math.sin(u * Math.PI) * 0.08); cam.lens(36); cam._put(cam.t.x, 0.6, cam.t.z, cam.d);
  }

  _van(t, dt, t0, t1) {
    const S = this.S, v = S.grid.van, r = S.van.root, hit = this.hit, u = (t - t0) / (t1 - t0); let o, w = 0;
    if (u < 1) { S.van.door = 0; S.van.van.doors.open(0); const k = clamp(u, 0, 1); o = lerp(-22, hit, k ** 1.2); w = Math.sin(k * 7.5) * 0.05 * (1 - k); S.van.speed = -(o - (this.vo ?? o)) / Math.max(1e-3, dt); if (u > 0.05 && S.t - (this.vs || 0) > 0.04) { this.vs = S.t; for (const s of [-0.8, 0.8]) S.fx.emit('smoke', _c.set(v.x + s, 0.2, v.rear + o - 0.5), 1, { speed: 0.8, up: 0.7, size: 0.5 }); } }
    else { const q = t - t1; o = q < 0.09 ? hit + 0.2 * Math.sin((q / 0.09) * 1.57) : lerp(hit + 0.2, 0, easeOutBack(clamp((q - 0.09) / 0.62, 0, 1))); S.van.pitch = 0.09 * Math.exp(-q * 5) * Math.cos(q * 17); S.van.speed = q < 0.6 ? 5 : 0; const k = clamp((q - .1) / .17, 0, 1); S.van.door = easeOutBack(k); S.van.van.doors.open(clamp(S.van.door, 0, 1.12)); }
    this.vo = o; r.position.set(v.x + w * 3, r.position.y, v.rear + S.van.van.rear + o); r.rotation.y = Math.PI + w; return u;
  }
  // —— 桥段用的手
  /** 主角摆在这儿、朝哪、什么姿势 */
  hero(x, y, z, yaw, pose = null, speed = 0, rate = 16, action = 'none', stun = false) { const P = this.S.player, s = (this.hs ||= { carry: 'none', scared: false }), r = P.ch.root; P.hidden = false; r.visible = true; r.scale.setScalar(1); P.pos.set(x, y, z); P.yaw = yaw; r.rotation.set(0, yaw, 0, 'YXZ'); s.speed = speed; s.pose = pose; s.rate = rate; s.action = action; s.stun = stun; P.ch.animate(this.dt, s); }
  /** 整个人往前趴多少弧度 */
  tip(a) { this.S.player.ch.root.rotation.x = a; }
  /** 右腿抬起来伸直：踹、卡在门里 */
  leg(k) { const b = this.S.player.ch.mesh.skeleton.bones, q = b[B.thighR].rotation; q.x = lerp(q.x, -1.62, clamp(k, 0, 1)); b[B.shinR].rotation.x *= 1 - k; }
  /** 左右手各够一个点 [x,y,z]；不给就照姿势 */
  hands(l, r, k = 1) { const c = this.S.player.ch; if (l) reach(c, 'L', ...l, k); if (r) reach(c, 'R', ...r, k); }
  /** 两手一上一下握住一根竖杆 */
  grab(p, gap, k = 1) { this.hands([p.x, p.y + gap, p.z], [p.x, p.y - gap, p.z], k); }
  /** 握住单独一扇门（hinged）这一面的把手 */
  hold(g, k, side) { g.updateWorldMatrix(true, false); const w = this.S.door.lw, z = this.S.player.pos.z > this.f.z ? .115 : -.115; _c.set(w - .072, 1.06, z); g.localToWorld(_c); reach(this.S.player.ch, side, _c.x, _c.y, _c.z, k); }
  /** 人在箱子里：尾巴收一收 */
  tuck() { this.S.player.ch.mesh.skeleton.bones[B.tail].scale.setScalar(.35); }
  /** 东西落在哪儿不砸人：照次序试，[横着几米, 进门几米]，x0 从哪量，w × d 占多大一块 */
  spot(list, x0, w, d) { const P = [...this.S.people.list, this.S.people.op].filter(Boolean), at = list.map(([x, z]) => ({ x: x0 + x, z: this.f.z + z })), bad = (p) => Math.abs(p.x - this.land.x) < w / 2 + .35 || P.some((q) => Math.abs((q.x0 ?? q.x) - p.x) < w / 2 + .5 && (q.z0 ?? q.z) > p.z - .6 && (q.z0 ?? q.z) < p.z + d + .5); return at.find((p) => !bad(p)) || at[0]; }
  /** 车停在离车位 o 米的地方，车门开到几成 */
  van(o, dt, door = 0) { const S = this.S, v = S.grid.van, r = S.van.root; S.van.speed = -(o - (this.vo ?? o)) / Math.max(1e-3, dt); this.vo = o; r.position.set(v.x, r.position.y, v.rear + S.van.van.rear + o); r.rotation.y = Math.PI; S.van.door = door; S.van.van.doors.open(clamp(door, 0, 1.12)); }
  /** 倒车冲过来，t1 那一刻撞在门上，弹回车位，开门 */
  ram(t, t0, t1, dt) { const u = (t - t0) / (t1 - t0); if (this.once('go', u > -0.05)) { this.snd('engineStart', 0.5); this.snd('screech', 0.8, { delay: this.full ? 0.3 : 0 }); } if (u > 0.42 && this.once('hear', true)) this.S.people.hear(); if (u < 1 && t < this.T.bang) this.S.door.rattle(clamp((u - 0.35) / 0.65, 0, 1) ** 2, t); this.rev = u < 1 ? clamp(u * 1.1, 0, 0.85) : 0.3 * Math.max(0, 1 - (t - t1)); this._van(t, dt, t0, t1); }
  /** 从车厢里飞踹出来，落在门内 */
  // 从正在回弹的车厢里起跳，过了门扇才往两旁分。横着跑、踢腿都留在车外。
  exit(u, x, z, pose, height = .32) {
    const D = this.S.van, r = this.S.player.ch.root; if (D.door < .86) { r.visible = false; return; }
    this.hero(x,0,z,0,u > .42 ? pose : null,0,36); alight(D,r,u,x,z,height);
  }
  flykick(q, dt) {
    const S = this.S, L = this.land, a = .23, d = .54; if (q < a) return; const u = clamp((q - a) / d,0,1), g = q - a - d;
    if (u < 1) this.exit(u,L.x,L.z,KICK,.65); else this.hero(L.x,0,L.z,0,g < .16 ? LAND : SHOUT,0,22);
    if (g > 0 && this.once('land', true)) { S.audio.play('land', { vol: 0.8 }); S.fx.emit('dust', _c.set(L.x, 0.1, L.z), 14, { speed: 3, up: 0.8, size: 0.34 }); S.engine.shake(0.28); }
  }
  get L() { return this.land; }
  once(k, on) { return this._once('a.' + k, on); }
  snd(n, vol = 1, o) { this.S.audio.play(n, { vol, ...o }); }
  /** 门外咚的一声：灰掉下来，全场一哆嗦 */
  thud(k = 1) { const S = this.S, f = this.f; S.engine.shake(0.5 * k); this.snd('ram', 0.7, { rate: 1.25 }); this.snd('clank', 0.5, { delay: 0.08 }); S.people.jolt(); S.door.rattle(3, S.t); for (let i = 0; i < 4; i++) S.fx.emit('dust', _c.set(f.x + (i / 3 - 0.5) * f.w * 0.8, 2.3, f.z + 0.25), 3, { speed: 0.8, up: 0.3, size: 0.34 }); }
  /** 头顶冒一句（不是主角说的）：at 在哪、多高 */
  bubble(text, at, y) { this._mouth(text, at); this.e.st.textContent = text; this.sayAt = { x: at.x, y, z: at.z }; this.su = this.sw = this.sh = 0; this.sk = 0.82; this.e.say.hidden = false; }
  hush() { this.e.say.hidden = true; }

  // ---------------------------------------------------------------- 全套才有的零碎：填单子的、躲绿植的、泼了的咖啡、横幅、柜台上按错的东西
  _extras() {
    if (!this.full) return; const S = this.S, O = S.people, X = (this.x = {}), P = this.P, guest = O.list.filter((p) => p.role === 'guest' && p !== O.slapper), far = O.list.filter((p) => p !== O.slapper);
    X.busy = guest.find((p) => p.kind !== 'reader') || null; if (X.busy) { X.board = P.make('board', X.busy.ch.body); X.board.position.set(-0.06, 0.98, 0.4); X.board.rotation.x = -0.75; X.board.visible = true;  }
    X.cover = far.filter((p) => p !== X.busy).pop() || null; if (X.cover) X.shrub = P.make('shrub'); X.spill = far.find((p) => p !== X.busy && p !== X.cover) || null; if (X.spill) X.cup = P.make('cup');
    if (O.post) { const ids = WRONG[S.run.skin % WRONG.length], c = Math.cos(O.yaw), s = Math.sin(O.yaw), y = O.at.y - 0.2; X.wrong = ids.map((id, i) => { const m = P.make(id), w = (i ? 1 : -1) * 0.62; m.position.set(O.at.x + c * w, y, O.at.z - s * w); m.rotation.y = O.yaw + Math.PI + (i ? -0.2 : 0.2); /* 正面转过来朝镜头：观众得看见她拍的是什么 */ m.visible = true; if (!S.grid.solids.some((q) => q.on && Math.abs(q.h - y) < 0.14 && segHit(q, m.position.x, m.position.z, -0.08))) { const t = P.make('stand', P.root, y); t.position.set(m.position.x, 0, m.position.z); t.visible = true; m.userData.stand = t; } return { id, m, w }; }); if (ids[0] === 'punch') { X.card = P.make('card'); } }
    if (this.act.banner) { const g = (X.flag = new THREE.Group()); P.root.add(g); X.rod = P.make('rod', g); X.rod.visible = true; X.spin = new THREE.Group(); g.add(X.spin); P.text('banner', 3.9, 0.76, X.spin); g.position.set(this.f.x, 2.62, this.f.z + 0.4); }
  }
  /** q 从门开算起几秒 */
  _more(t, q) {
    const X = this.x, S = this.S, T = this.T; if (!X) return; if (X.flag) X.flag.visible = false; if (X.board) { X.board.visible = t < T.back; const p = X.busy;
      if (p.ch.skin && X.board.visible) { const b = p.ch.mesh.skeleton.bones[B.handL]; b.getWorldPosition(_c); p.ch.body.worldToLocal(_c); X.board.position.fromArray(SKIN.scene.board).add(_c); }
    } if (q < 0) return; const inn = t < T.cut;
    if (X.shrub) { const p = X.cover, k = clamp((q - 0.55) / 0.22, 0, 1), m = X.shrub; m.visible = k > 0 && t < T.back; if (m.visible) { const gap = p.ch.skin ? SKIN.scene.pot : .64; m.position.set((p.ch.skin ? p.x0 : p.x) + Math.sin(p.dyaw) * gap + Math.sin(t * 57) * 0.012, 0, (p.ch.skin ? p.z0 : p.z) + Math.cos(p.dyaw) * gap); m.rotation.z = Math.sin(t * 41) * 0.05; m.scale.setScalar(easeOutBack(k)); if (this.once('shrub', true)) this.snd('popup', 0.4); } }
    if (X.cup) { const p = X.spill, u = clamp(q / 0.7, 0, 1), m = X.cup; m.visible = u < 1; m.position.set(p.x0 + 0.3 + u * 0.8, 1.2 + 4 * 0.9 * u * (1 - u) - u * 1.1, p.z0 + 0.3 + u * 0.7); m.rotation.set(u * 9, 0, u * 6); if (this.once('spill', true)) S.fx.emit('water', _c.set(p.x0 + 0.2, 1.5, p.z0 + 0.3), 16, { color: '#6a3c1e', speed: 2.4, up: 3, size: 0.13 }); if (this.once('mug', u >= 1)) this.snd('vasebreak', 0.35, { rate: 1.4 }); }
    if (X.flag) { const a = this.act.banner * (T.cut - T.bang), u = clamp((q - a) / 0.2, 0, 1), k = clamp((q - a - 0.62) / 0.24, 0, 1), g = X.flag; g.visible = u > 0 && inn; if (g.visible) { g.position.y = 2.62 + (1 - easeOutBack(u)) * 0.9; X.spin.position.y = -0.46; X.spin.rotation.z = Math.PI * (1 - easeOutBack(k)) + Math.sin(q * 9) * 0.02; if (this.once('flag', true)) this.snd('clothpull', 0.8); if (this.once('flip', k > 0)) this.snd('paperflip', 0.9); } }
    if (X.wrong) for (let i = 0; i < 2; i++) { const e = X.wrong[i], at = T.tries[i]; if (at === undefined) break; const h = t - at; e.m.scale.y = 1 - 0.22 * Math.max(0, 1 - Math.abs(h - 0.04) * 10); if (this.once('oops' + i, h >= 0)) this._oops(e); if (e.id === 'radio' && h > 0) e.m.rotation.z = Math.sin(h * 26) * 0.09; if (e.id === 'punch' && X.card) { const c = X.card, k = clamp(h / 0.22, 0, 1); c.visible = h > 0 && t < T.back; c.position.set(e.m.position.x, e.m.position.y + 0.3 + 0.2 * easeOutBack(k), e.m.position.z); c.rotation.y = e.m.rotation.y; } }
  }
  _oops(e) {
    const S = this.S, [text, n] = OOPS[e.id], p = _c.copy(e.m.position); p.y += 0.62; S.engine.shake(0.14); this.snd(n, 0.9); this.pop(text, p, 0.58, 'sm oops'); this.by -= Math.min(S.engine.w, S.engine.h) * 0.13; const W = S.engine.w, x = this.bx, min = Math.min(W, S.engine.h) * 0.42; if (S.people.slapper) { S.engine.project(_d.set(S.people.op.x, 1.7, S.people.op.z), S.camera, _p); if (Math.abs(x - _p.x) < min) this.bx = clamp(_p.x + (_p.x > W / 2 ? -min : min), min * 0.4, W - min * 0.4); } /* 字别糊在脸上 */ const at = e.m.position; p.set(at.x, at.y + 0.35, at.z);
    if (e.id === 'coffee') { S.fx.emit('water', p, 22, { color: '#6a3c1e', speed: 2.2, up: 3.2, size: 0.12 }); S.fx.emit('smoke', p, 5, { speed: 0.5, up: 1.2, size: 0.3 }); } else if (e.id === 'popper') S.fx.emit('confetti', p, 30, { speed: 2.6, up: 4.6 }); else S.fx.emit('star', p, 4, { speed: 1.4, up: 1.4, size: 0.14 });
  }

  // ---------------------------------------------------------------- 角色与道具随时间的位置
  _crew(q, dt) {
    const S = this.S, D = S.van; if (D.door < .86) return; this.outAt ??= Math.max(.55,q);
    crewOut(S,q - this.outAt,dt);
  }

  // ---------------------------------------------------------------- 时间点
  _once(k, on) { if (!on || this.done[k]) return false; return (this.done[k] = true); }
  /** 门开的那一下（q = 0）：全场吓一跳，按桥段的 boom 决定门是飞了、倒了还是好好的 */
  _bang() {
    this._clear(false); const S = this.S, T = this.T, O = S.people, X = this.x || {}, b = this.act.boom || {}; O.bang(T.slap - T.bang, T.cut - T.bang, !this.full, { busy: X.busy, cover: X.cover, tries: T.tries.map((t, i) => [t - T.bang, i ? 1 : -1]), reach: 0.5, wrong: X.wrong }); S.ui.bannerEl.hidden = true; this.boom(b);
    for (const [g, , , , , , near] of this.men) if (near) { S.guards.stunG(g, T.end - T.bang + 0.3); g.calm = true; S.fx.emit('star', _c.set(g.x, 1.6, g.z), 6, { speed: 2, up: 2.4 }); } // 大厅里巡逻的保安被震得眼冒金星，演完正好缓过来
    for (const p of O.list) if (p.role !== 'guest') S.fx.emit('confetti', _c.set(p.x, 1.35, p.z), 12, { color: '#fff6e0', size: 0.3, up: 4.4, speed: 2.2, life: 1.2 }); // 手里的单据飞上天
  }
  /** 轰。blast 门扇满天飞（默认）· soft 动静小一半 · keep 留一扇立着 · extra 门开过以后补的一下（剩下的门塌了、车才到） · word 冒哪个字 */
  boom({ blast = true, soft = false, keep = false, extra = false, word = null } = {}) {
    const S = this.S, f = this.f, E = S.engine, k = soft ? 0.5 : extra ? 0.75 : 1; if (blast) { S.door.blast(_d.copy(S.camera.position), keep ? this.i0 : -1); S.audio.play('ram', { vol: k }); S.audio.play('glass', { delay: 0.05, vol: k }); S.audio.play('glass', { delay: 0.22, rate: 0.85, vol: k }); } else S.audio.play(soft ? 'popup' : 'ram');
    if (!extra) S.hitStop(0.075); E.shake(k); E.pulse('flash', 0.5 * k); E.pulse('chroma', k); if (!soft) E.pulse('speed', 0.8 * k); if (word) this.word = word;
    if (blast || !soft) { S.light.burst(f.x, f.z + 0.1, 1, f.w * 0.8, 9, 1.1, S.dark ? '#8fb0ff' : '#ffdca0', 2.6); const n = extra ? 2 : 5, vz = extra ? 1.2 : 3.4; /* 补的那一下，人已经站在门里准备开口：灰别往脸上扑 */ for (let i = 0; i < 5; i++) { const x = f.x + (i / 4 - 0.5) * (f.w - 1); S.fx.emit('glass', _c.set(x, 1.3, f.z + 0.2), 9, { speed: 4.5, up: 3.4, vel: [0, 0, 4.5], size: 0.2 }); S.fx.emit('dust', _c.set(x, 0.7, f.z + 0.2), n, { speed: 2.4, up: 1.1, vel: [0, 0, vz], size: 0.7, life: extra ? 0.8 : 1.2 }); } S.fx.emit('spark', _c.set(f.x, 1, f.z), 18, { speed: 6, up: 3, vel: [0, 0, 3] }); }
  }
  _slap() { const S = this.S, O = S.people; O.press(); this.bell = 1; S.light.panic = 0.62; S.engine.shake(0.45); S.engine.pulse('chroma', 0.5); S.audio.play('slap'); S.audio.play('alarm', { delay: 0.05 }); S.fx.emit('spark', O.at, 10, { speed: 2.6, up: 2.2, size: 0.1 }); S.hitStop(0.05); this.pop(tr('啪！', 'SLAP!'), O.at, 0.42, 'sm'); const x = this.bx; S.engine.project(_c.set(O.op.x, O.at.y, O.op.z), S.camera, _p); this.bx = clamp(x + (_p.x > x ? -1 : 1) * Math.min(S.engine.w, S.engine.h) * 0.17, 60, S.engine.w - 60); /* 让到手的另一侧，拍下去那一下要看得见 */ }
  /** 漫画式拟声字：炸开一下就收 */
  pop(text, at, sec, cls = '') { const E = this.e, S = this.S; E.bt.textContent = text; E.burst.className = 'bk-burst ' + cls; E.burst.hidden = false; S.engine.project(at, S.camera, _p); this.bx = _p.x; this.by = _p.y; this.bu = 0; this.bs = sec; }

  // ---------------------------------------------------------------- 每帧
  /** 慢动作：撞开后有一小段几乎停住 */
  rate() { return this.over || this.calm ? 1 : slowmo(this.t - this.T.bang, this.full); }
  update(dt, rawDt) {
    if (this.over) { this._after(dt, rawDt); return; }
    const S = this.S, T = this.T, f = this.f, inp = S.input; this.t += dt; this.raw += rawDt; const t = this.t, q = t - T.bang; this._hold();
    if (this.raw > BREAK.skip && (this.tap || inp.btn('action').pressed || inp.btn('throw').pressed || inp.btn('tool').pressed || Math.hypot(inp.move.x, inp.move.y) > 0.4)) { this.finish(true); return; } this.tap = false;
    if (this.calm) { this._ui(rawDt, BREAK.calm - 0.3); if (t >= BREAK.calm) this.finish(true); return; }
    this.dt = dt; this.q = q; this.w = q < 0 ? 0 : Math.min(1, q / (T.cut - T.bang)); const A = this.act; if (this._once('bang', q >= 0)) { S.van.speed = 0; this._bang(); } if (t < T.cut) A.act(this, t, q, dt); else if (this._once('swap', true)) this._stage(); if (q > 0) this._crew(q, dt); this._more(t, q);
    if (this._once('boom', q > 0.015 && (this.word || (A.boom?.blast ?? true)))) this.pop(this.word || L('砰！', 'BAM!'), this.word ? _c.set(this.land.x + 1.35, 1.35, this.land.z) /* 人正好蹦起来，字让到旁边 */ : _c.set(f.x, 1.6, f.z + 0.5), 0.5, this.word ? 'word' : '');
    if (this._once('say', this.w >= A.at && t < T.cut)) this._say(A.say, 1); if (this._once('hi', t > T.back + 0.06)) { this._say(this.line, 0.72); this.sayT = 1.15; } // 落到俯视时在头顶招呼一句，边跑边说完
    if (this._once('cut', t >= T.cut)) { this.e.say.hidden = this.e.burst.hidden = true; S.scene.background.lerpColors(this.bg[1], this.bg[0], 0.55); }
    if (this._once('slap', t >= T.slap)) this._slap(); if (this._once('msg', t >= T.slap + (this.full ? 0.28 : 0.05))) { this.e.msg.hidden = false; this.mu = 0; this.e.burst.hidden = true; }
    if (this._once('back', t >= T.back)) { this._crowd(); this._bars(true); S.scene.background.copy(this.bg[0]); S.light.panic = 0.5; S.engine.pulse('flash', 0.18); }
    const vd = S.level.vaultDoor; if (vd) { const a = clamp((t - T.back + 0.1) / 0.95, 0, 1); if (a > 0) { vd.set(smooth(a)); if (vd.k > 0 && this._once('vault', a > 0.3)) S.light.burst(vd.cx, vd.z, -1, vd.w, 7.5, 0.8, S.dark ? '#8fb4ff' : '#ffdc9a', 2.2); } }
    if (this.full) S.audio.loop('engine', this.rev || 0, { rate: q < 0 ? 0.8 + (this.rev || 0) * 1.3 : 0.7 });
    S.light.torchK = t >= T.cut && t < T.back ? 0.25 : 1; this._shot(t); if (t < T.cut) A.late?.(this, t, q); this._ui(rawDt, this.full ? T.end - 0.5 : T.end - 0.42); if (t >= T.end) this.finish(false);
  }
  /** 话是谁说的，谁的嘴动：离气泡最近的那个人 */
  _mouth(text, at) { let who = null, near = .9; for (const a of [this.S.player, ...this.S.crew.list]) { const p = a.pos || a, d = Math.hypot(p.x - at.x, p.z - at.z); if (d < near) { near = d; who = a; } } who?.ch.speak(text); }
  _say(text, k) { this.S.player.ch.speak(text); this.e.st.textContent = text; this.sayAt = null; this.sk = k; this.su = this.sw = this.sh = 0; this.e.say.hidden = false; }
  /** 镜头切走：门、车、主角摆成演完的样子，道具里只留柜台上那几样 */
  _stage() { const S = this.S, L = this.land; S.door.smash(); this.van(0, 1, 1); S.van.speed = 0; this.hero(L.x, 0, L.z, 0, null); for (const o of this.P.root.children) if (o.name !== 'bk:shrub' && !this.x?.wrong?.some((e) => e.m === o || e.m.userData.stand === o)) o.visible = false; if (this.st.h) this.st.h.visible = false; }
  /** 减少了动画：直接是演完的样子，停一眼 */
  _still() { const S = this.S, L = this.land, v = S.grid.van; S.door.smash(); S.people.settle(); S.van.root.position.set(v.x, 0, v.rear + S.van.van.rear); for (const w of S.crew.list) w.ch.root.visible = true; const P = S.player; P.hidden = false; P.ch.root.visible = true; P.pos.set(L.x, 0, L.z); S.cam.home(); this.keys = [[0, null]]; this._say(this.line, 0.8); this.e.msg.hidden = false; this.mu = 0; this.done.msg = true; }
  _ui(dt, fly) {
    const S = this.S, E = this.e, W = S.engine.w, H = S.engine.h; if (!E) return;
    if (!E.burst.hidden) { this.bu += dt; const u = this.bu / this.bs, k = u < 0.24 ? easeOutBack(u / 0.24) : u < 0.8 ? 1 + (u - 0.24) * 0.12 : 1.07 * (1 - ((u - 0.8) / 0.2) ** 2); E.burst.style.transform = `translate(${this.bx.toFixed(1)}px,${this.by.toFixed(1)}px) translate(-50%,-50%) rotate(${(-7 + u * 5).toFixed(1)}deg) scale(${Math.max(0, k).toFixed(3)})`; if (u >= 1) E.burst.hidden = true; }
    if (!E.say.hidden) { const b = E.say, w = (this.sw ||= b.offsetWidth), hh = (this.sh ||= b.offsetHeight); this.su = (this.su || 0) + dt; const A = this.sayAt; if (A) _c.set(A.x, A.y, A.z); else _c.set(S.player.pos.x, S.player.pos.y + 1.95, S.player.pos.z); S.engine.project(_c, S.camera, _p); const x = clamp(_p.x + w * 0.24, w / 2 + 10, W - w / 2 - 10), y = Math.max(hh + H * 0.08, _p.y - 12); b.style.setProperty('--tx', clamp(_p.x - x + w / 2, 26, w - 26).toFixed(0) + 'px'); b.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%) scale(${(easeOutBack(clamp(this.su / 0.2, 0, 1)) * (this.sk || 1)).toFixed(3)})`; }
    if (S.api.coach && !S.state.d.seen.skipCoach) E.msg.hidden = true;
    if (!E.msg.hidden) this._msg(dt, this.over ? 1 : (this.t - fly) / 0.5);
  }
  /** 「警报已发出」：先在画面中间砸下来，再缩小飞进顶上的倒计时 */
  _msg(dt, fly) {
    const S = this.S, E = this.e, W = S.engine.w, H = S.engine.h, m = E.msg; this.mu += dt; if (this.over) fly = Math.max(this.fly ?? -0.5, -0.5) + dt * 2.1; this.fly = fly; const k = easeInOut(clamp(fly, 0, 1)), c = boxOf(S.hud.e.clock), x0 = W / 2, y0 = H * (H > W ? 0.72 : 0.76), x = lerp(x0, (c.left + c.right) / 2, k), y = lerp(y0, (c.top + c.bottom) / 2, k * k), s = this.mu < 0.2 ? lerp(2.2, 1, easeOutCubic(this.mu / 0.2)) : 1 - 0.68 * k;
    m.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%) scale(${s.toFixed(3)})`; m.style.opacity = k > 0.86 ? ((1 - k) / 0.14).toFixed(2) : Math.min(1, this.mu * 9).toFixed(2); if (k > 0.02) this.root.classList.add('off'); if (k > 0.55 && this._once('hud', true)) S.hud.root.classList.remove('show'); if (k >= 1) { m.hidden = true; S.hud.armed(); }
  }
  /** 收尾：交还操作之后，铃声渐弱、字飞完、天幕撤掉 */
  _after(dt, rawDt) { if (!this.bell && !this.root) return; const S = this.S; this.bell = Math.max(0, this.bell - dt / 5); S.light.panic = Math.max(0, S.light.panic - dt * 0.24); if (this.root) { if (this.sayT > 0 && (this.sayT -= rawDt) <= 0) this.e.say.hidden = true; this._ui(rawDt, 0); this.tail += rawDt; if (this.e.msg.hidden && this.e.say.hidden && this.tail > 0.5) { this.root.remove(); this.root = this.e = null; } } }

  // ---------------------------------------------------------------- 收场
  finish(skip) {
    if (this.over) return; this.over = true; this._clear(false); this._crowd(); this._bars(true); this.P?.dispose(); this.P = this.x = null; this.st = {}; const S = this.S, v = S.grid.van, P = S.player, L = this.land, r = S.van.root; S.light.torchK = 1; r.position.set(v.x, 0, v.rear + S.van.van.rear); r.rotation.y = Math.PI; S.van.door = 1; S.van.van.doors.open(1); S.van.speed = 0; S.van.pitch = 0;
    resetExit(S); S.door.smash(); if (skip) S.people.settle(); for (const w of S.crew.list) { w.x = w.home.x; w.z = w.home.z; w.ch.root.visible = !w.in; w.ch.root.position.set(w.x, 0, w.z); } S.level.vaultDoor?.set(1); S.audio.loop('engine', 0);
    if (!this.mode) return; // 调试：主角留在院子里的出生点，自动玩家照旧
    P.hidden = false; P.silMat.visible = true; P.ch.root.visible = true; P.pos.set(L.x, 0, L.z); P.vx = P.vz = 0; P.yaw = 0; P.ch.root.rotation.set(0, 0, 0); this._listen(false); if (this.sky) { this.sky.removeFromParent(); this.sky.geometry.dispose(); this.sky.material.map.dispose(); this.sky.material.dispose(); this.sky = null; S.scene.background.copy(this.bg[0]); }
    for (const p of S.people.list) S.rf.hide.push(p.ch.root); S.cam.lens(36); const e = this.e; e.burst.hidden = e.skip.hidden = true; if (skip || !this.sayT) { e.say.hidden = true; this.sayT = 0; } this.root.classList.add('off'); if (S.api.coach) S.hud.root.classList.remove('show'); S.ui.bannerEl.hidden = true;
    this._hold(); for (const [g, , , , , , near] of this.men) { g.think = 0; if (near) { S.guards.stunG(g, 0.8); g.stun = 0.8; g.calm = true; } } if (!this.done.slap) S.audio.play('alarm'); this.bell = 1; S.light.panic = 0.5; /* 在哪一秒跳过，铃和红光都从同一个数开始褪 */ if (skip) { S.hud.root.classList.remove('show'); S.cam.home(); if (e.msg.hidden && !this.done.msg) { e.msg.hidden = false; this.mu = 0; } } S.state.d.seen['bk.' + S.run.place.id] = S.run.no; S.state.d.seen.bkAct = this.id; S.state.save(); S._startPlay();
  }
  /** 封路的卷闸：低机位正好从大门那道的横梁底下看出去，主角跃起时脸就在梁后面；走廊里那道更是贴着镜头，竖屏上占掉半个画面。头两个镜头先收起来，切回俯视再摆上 */
  _bars(on) { bars(this.S, on); }
  /** 低机位时收起手电光锥、探头的扇形和卷闸：前两样从侧面看是一片怪东西 */
  veil() { if (this.over || this.calm || this.t >= this.T.back) return; const S = this.S; this._bars(false); for (const g of S.guards.list) if (g.fan) g.fan.mesh.visible = false; for (const c of S.haz.cams) c.fan.mesh.visible = false; }
  /** 演的时候巡逻的不走路线：不管看完还是在哪一秒跳过，人能动那一刻他们都在同一处；大厅里的那几位都还得晃 0.8 秒 */
  _hold() { for (const [g, x, z, yaw, wi, wait] of this.men) { g.x = x; g.z = z; g.yaw = yaw; g.wi = wi; g.vx = g.vz = 0; g.see = 0; g.wait = this.over ? wait : 0.5; } }
  /** 贴着镜头没画的那几位放回来 */
  _crowd() { for (const p of this.S.people?.list || []) p.off = false; }
  /** 门没开的时候戏全在玻璃外头：把玻璃擦亮一点，开门就还原 */
  _clear(on) { if (on) { this.glass = glassMat.opacity; glassMat.opacity = 0.07; } else if (this.glass) { glassMat.opacity = this.glass; this.glass = 0; } }
  dispose() { this._clear(false); this.P?.dispose(); this.P = null; this._listen(false); this.root?.remove(); this.root = null; }
}
