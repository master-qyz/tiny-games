// 破门而入：进场演出的导演。第一次来这家银行演全套（约 5.6 秒），以后只演短的（约 2.5 秒），按任意键 / 点屏幕就跳过。
//   平静的营业厅 → 门外引擎轰鸣，面包车倒着冲过来 → 砰！门扇朝镜头飞 → 主角飞踹进来喊话，众人各自受惊
//   → 切到柜员，一巴掌拍下报警钮，红灯亮起 → 「警报已发出，安保 N 秒后赶到」飞进倒计时，镜头滑到主角头顶，开始
// 所有东西进场时就建好，演出里只改位置；每个镜头都由时间直接算出来，慢动作、掉帧、暂停、快进都落在同一处。
import * as THREE from 'three';
import { clamp, lerp, smooth, easeInOut, easeOutCubic, easeOutBack, h } from '../core/util.js';
import { boxOf } from '../core/screen.js';
import { canvasTex } from '../art/materials.js';
import { icon } from '../ui/icons.js';
import { tr } from '../i18n.js';

/** 时间表（秒，按演出自己的钟；撞门那一下的慢动作另占半秒）：drive 起倒车，bang 撞门，cut 切到柜员，slap 拍下，back 切回俯视，end 交还操作 */
const FULL = { drive: 0.6, bang: 1.55, cut: 2.85, slap: 3.45, back: 4.12, end: 5.15 }, SHORT = { drive: -0.35, bang: 0.36, cut: 0.98, slap: 1.24, back: 1.54, end: 2.12 };
/** 每家冲进来喊的话：[头一次, 再来] */
const LINE = [
  [tr('快搬公司，上门取件！', 'Quick Movers! Here for a pickup!'), tr('老客户，又来搬家啦！', 'Regular customer! Moving day again!')],
  [tr('打扰了！快搬公司！', 'Pardon us! Quick Movers!'), tr('大家好，又是我们！', "Hi everyone, it's us again!")],
  [tr('珠宝太重？我来搬！', "Jewels too heavy? We'll carry them!"), tr('听说又上新货了？', 'Heard you got new stock?')],
  [tr('快搬公司，马上搬空！', 'Quick Movers! Empty in no time!'), tr('今天也是搬运日！', "It's moving day. Again!")],
  [tr('文物搬迁，请让一让！', 'Moving the exhibits, coming through!'), tr('闭馆啦，都让一让！', "Museum's closed! Coming through!")],
  [tr('储备库的金条，我包了！', "I'll take all your gold bars!"), tr('快搬公司，最后一趟！', 'Quick Movers! One last trip!')],
];
const KICK = { L: [2.3, 0.95, 0.5, 0], R: [2.3, 0.95, 0.5, 0], lean: -0.3, headX: 0.1 }, LAND = { L: [0.6, 1.1, 0.3, 0], R: [0.6, 1.1, 0.3, 0], lean: 0.36, headX: -0.2, crouch: 0.24 }, SHOUT = { L: [0.35, 0.95, 1.7, 0], R: [2.75, 0.4, 0.15, 0], lean: -0.1, headX: -0.1 };
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _p = {};
const BURST = (() => { let d = ''; for (let i = 0; i < 28; i++) { const a = (i / 28) * 6.2832, r = i & 1 ? 58 + ((i * 7) % 5) * 2 : 88 + ((i * 11) % 7) * 2.4; d += `${i ? 'L' : 'M'}${(Math.cos(a) * r * 1.22).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`; } return `<svg viewBox="-130 -110 260 220"><path class="b" d="${d}z"/><path class="m" transform="scale(.86)" d="${d}z"/><path class="t" transform="scale(.66)" d="${d}z"/></svg>`; })();
const segHit = (s, x, z, r) => x > s.x0 - r && x < s.x1 + r && z > s.z0 - r && z < s.z1 + r;

export class BreakIn {
  /** mode: 'full' | 'short' | null（调试：直接是演完的样子） */
  constructor(S, mode, visits) {
    this.S = S; this.mode = mode; this.T = mode === 'short' ? SHORT : FULL; this.t = 0; this.raw = 0; this.k = 1; this.done = {}; this.tail = 0; this.bell = 0; this.line = (LINE[S.run.skin] || LINE[0])[visits ? 1 : 0]; const f = (this.f = S.grid.front), v = S.grid.van;
    const L = (this.land = { x: clamp(v.x, f.x0 + 0.6, f.x1 - 0.6), z: f.z + 1.75 }); S.grid.resolve(L, S.player.r); this.over = false;
    if (!mode) { this.finish(true); return; }
    S.door.close(); this._sky(); this._dom(); this._plan(); const P = S.player; P.hidden = true; P.silMat.visible = false; P.ch.root.visible = false; P.pos.set(L.x, 0, L.z); P.yaw = 0; for (const w of S.crew.list) w.ch.root.visible = false;
    this.tap = false; this._tap = (e) => { if (!S.game.paused && !e.target.closest?.('button:not(.t-btn), .modal, input') && !e.repeat && !/^(Escape|KeyP|KeyF|Tab|F\d+|(Meta|Control|Alt|OS)(Left|Right)?)$/.test(e.code || '')) this.tap = true; }; this._listen(true); S.hud.root.classList.add('show'); this._shot(0);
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
    this.root = h('div.bk' + (this.mode === 'short' ? '.short' : ''), h('i.edge.t'), h('i.edge.b'), (E.burst = h('div.bk-burst', { hidden: true }, h('div.sv', { html: BURST }), (E.bt = h('b', tr('砰！', 'BAM!'))))), (E.say = h('div.bk-say', { hidden: true }, h('b', this.line))),
      (E.msg = h('div.bk-msg', { hidden: true }, icon('siren'), h('div', h('b', tr('警报已发出！', 'Alarm sent!')), h('span', tr('安保 ', 'Guards in '), h('em.num', String(Math.ceil(S.time))), tr(' 秒后赶到', ' s'))))), (E.skip = h('div.bk-skip', touch ? tr('点一下跳过', 'Tap to skip') : tr('按任意键跳过', 'Press any key to skip'))));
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
    for (const a of [0.8, 0.5, 1.05, 0.2, 1.35]) for (const d of [3, 2.6, 3.4]) for (const s of S.run.skin === 1 || S.run.skin === 5 ? [-1, 1] : [1, -1]) /* 这两家柜台上的绿台灯在左手边，会盖住手 */ { const w = F + s * a, x = O.op.x + Math.sin(w) * d, z = O.op.z + Math.cos(w) * d; if (!b && !hid(x, z) && free(x, z, O.at.x, O.at.z, 1.2, 0.3)) b = { x, z }; } b ||= { x: O.op.x + fx * 2.7 + fz * 0.8, z: O.op.z + fz * 2.7 - fx * 0.8 }; this.B = b; this.tfov = asp < 1 ? 48 : 36; O.lampAway(b);
  }
  /** 大门低机位：u 慢推进度，w 撞门后的跟推进度，cx / cy 横向与高度偏移 */
  _camA(u, w, cx, cy, out) { const f = this.f; return out.set(f.x + cx * (1 - 0.35 * w), 2.55 - 0.45 * w + cy, f.z + this.D * (1.04 - 0.06 * u - 0.24 * w)); }

  // ---------------------------------------------------------------- 镜头
  _shot(t) {
    const E = this.S.engine; if (Math.abs(E.w / E.h - this.asp) > 0.02) this._plan(); // 演到一半转屏、拉窗口：按新画幅重新取景
    const S = this.S, T = this.T, f = this.f, L = this.land, cam = S.cam, P = S.player;
    if (t < T.cut) { // 低机位看大门：先慢慢推近，撞门后跟着主角再推一把
      const u = clamp(t / T.bang, 0, 1), w = easeInOut(clamp((t - T.bang - 0.12) / (T.cut - T.bang), 0, 1)); this._camA(u, w, this.cx, this.cy, _a); _b.set(lerp(f.x, L.x, w * 0.8), 1.28 - 0.12 * w, f.z + 1.2 * w); cam.shot(_a, _b, this.fov * (1 - 0.06 * w)); return;
    }
    if (t < T.back) { // 柜员正面：手、按钮、惊慌的脸都在画面里
      const O = S.people, u = clamp((t - T.cut) / (T.back - T.cut), 0, 1), k = 1.1 - 0.2 * easeOutCubic(u), hit = Math.max(0, 1 - Math.abs(t - T.slap - 0.05) * 9); _b.set(lerp(O.op.x, O.at.x, 0.4), 1.42, lerp(O.op.z, O.at.z, 0.4)); _a.set(lerp(_b.x, this.B.x, k), 1.78 - 0.06 * hit, lerp(_b.z, this.B.z, k)); cam.shot(_a, _b, this.tfov * (1 - 0.05 * hit)); return;
    }
    const u = easeInOut(clamp((t - T.back) / (T.end - T.back), 0, 1)), O = S.people.at, B = cam.base(), z1 = P.pos.z + cam._bias(); cam.t.set(lerp(O.x, P.pos.x, u), 0, lerp(O.z, z1, u)); cam.d = B * (0.74 + 0.26 * u + Math.sin(u * Math.PI) * 0.08); cam.lens(36); cam._put(cam.t.x, 0.6, cam.t.z, cam.d);
  }

  // ---------------------------------------------------------------- 角色与道具随时间的位置
  _van(t, dt) {
    const S = this.S, T = this.T, v = S.grid.van, r = S.van.root, hit = this.f.z - 0.05 - v.rear, u = (t - T.drive) / (T.bang - T.drive); let o, w = 0;
    if (u < 1) { const k = clamp(u, 0, 1); o = lerp(-22, hit, k ** 1.2); w = Math.sin(k * 7.5) * 0.05 * (1 - k); S.van.speed = -(o - (this.vo ?? o)) / Math.max(1e-3, dt); if (u > 0.05 && S.t - (this.vs || 0) > 0.04) { this.vs = S.t; for (const s of [-0.8, 0.8]) S.fx.emit('smoke', _c.set(v.x + s, 0.2, v.rear + o - 0.5), 1, { speed: 0.8, up: 0.7, size: 0.5 }); } }
    else { const q = t - T.bang; o = q < 0.09 ? hit + 0.2 * Math.sin((q / 0.09) * 1.57) : lerp(hit + 0.2, 0, easeOutBack(clamp((q - 0.09) / 0.62, 0, 1))); S.van.pitch = 0.09 * Math.exp(-q * 5) * Math.cos(q * 17); S.van.speed = q < 0.6 ? 5 : 0; const k = clamp((q - 0.1) / 0.24, 0, 1); S.van.door = easeOutBack(k); S.van.van.doors.open(clamp(S.van.door, 0, 1.12)); }
    this.vo = o; r.position.set(v.x + w * 3, r.position.y, v.rear + S.van.van.rear + o); r.rotation.y = Math.PI + w; return u;
  }
  /** 从车厢里飞踹出来，落在门内 */
  _hero(q, dt) {
    const S = this.S, P = S.player, L = this.land, v = S.grid.van, s = (this.hs ||= { speed: 0, pose: null, rate: 30, action: 'none', scared: false }), a = 0.2, d = 0.5; if (q < a) return; P.hidden = false; P.ch.root.visible = true; const u = clamp((q - a) / d, 0, 1), y = 0.75 * (1 - u) + 4 * 0.85 * u * (1 - u), z0 = v.rear + 1.1;
    P.pos.set(lerp(v.x, L.x, u), u < 1 ? y : 0, lerp(z0, L.z, u)); P.yaw = 0; P.ch.root.rotation.y = 0; const g = q - a - d; s.action = u < 1 ? 'kick' : 'none'; s.pose = u < 1 ? KICK : g < 0.16 ? LAND : g < 1.15 ? SHOUT : null; s.rate = u < 1 ? 40 : 22; P.ch.animate(dt, s);
    if (g > 0 && !this.done.land) { this.done.land = 1; S.audio.play('land', { vol: 0.8 }); S.fx.emit('dust', _c.set(L.x, 0.1, L.z), 14, { speed: 3, up: 0.8, size: 0.34 }); S.engine.shake(0.28); }
  }
  _crew(q, dt) {
    const S = this.S, v = S.grid.van; S.crew.list.forEach((w, i) => { const a = 0.55 + i * 0.13, u = clamp((q - a) / 0.55, 0, 1); if (q < a) return; w.ch.root.visible = true; const H = w.home; w.x = lerp(v.x + (i & 1 ? 0.4 : -0.4), H.x, u); w.z = lerp(v.rear + 0.4, H.z, u); w.ch.root.position.set(w.x, 0.7 * (1 - u) + 4 * 0.55 * u * (1 - u), w.z); w.ch.root.rotation.y = w.yaw = lerp(0, 0.4, u); w.ch.animate(dt, { speed: 0, action: u < 1 ? 'none' : 'cheer', pose: u < 1 ? KICK : null, carry: 'none' }); });
  }

  // ---------------------------------------------------------------- 时间点
  _once(k, on) { if (!on || this.done[k]) return false; return (this.done[k] = true); }
  _bang() {
    const S = this.S, f = this.f, E = S.engine; S.door.blast(_d.copy(S.camera.position)); S.people.bang(this.T.slap - this.T.bang, this.T.cut - this.T.bang, this.mode === 'short'); S.ui.bannerEl.hidden = true;
    S.hitStop(0.075); E.shake(1); E.pulse('flash', 0.5); E.pulse('chroma', 1); E.pulse('speed', 0.8); S.audio.play('ram'); S.audio.play('glass', { delay: 0.05 }); S.audio.play('glass', { delay: 0.22, rate: 0.85 });
    S.light.burst(f.x, f.z + 0.1, 1, f.w * 0.8, 9, 1.1, S.dark ? '#8fb0ff' : '#ffdca0', 2.6);
    for (let i = 0; i < 5; i++) { const x = f.x + (i / 4 - 0.5) * (f.w - 1); S.fx.emit('glass', _c.set(x, 1.3, f.z + 0.2), 9, { speed: 4.5, up: 3.4, vel: [0, 0, 4.5], size: 0.2 }); S.fx.emit('dust', _c.set(x, 0.7, f.z + 0.2), 5, { speed: 2.4, up: 1.1, vel: [0, 0, 3.4], size: 0.7, life: 1.2 }); } S.fx.emit('spark', _c.set(f.x, 1, f.z), 18, { speed: 6, up: 3, vel: [0, 0, 3] });
    for (const g of S.guards.list) if (Math.hypot(g.x - f.x, g.z - f.z) < 15) { S.guards.stunG(g, this.T.end - this.T.bang + 0.3); g.calm = true; S.fx.emit('star', _c.set(g.x, 1.6, g.z), 6, { speed: 2, up: 2.4 }); } // 大厅里巡逻的保安被震得眼冒金星，演完正好缓过来
    for (const p of S.people.list) if (p.role !== 'guest') S.fx.emit('confetti', _c.set(p.x, 1.35, p.z), 12, { color: '#fff6e0', size: 0.3, up: 4.4, speed: 2.2, life: 1.2 }); // 手里的单据飞上天
  }
  _slap() { const S = this.S, O = S.people; O.press(); this.bell = 1; S.light.panic = 0.62; S.engine.shake(0.45); S.engine.pulse('chroma', 0.5); S.audio.play('slap'); S.audio.play('alarm', { delay: 0.05 }); S.fx.emit('spark', O.at, 10, { speed: 2.6, up: 2.2, size: 0.1 }); S.hitStop(0.05); this.pop(tr('啪！', 'SLAP!'), O.at, 0.42, 'sm'); const x = this.bx; S.engine.project(_c.set(O.op.x, O.at.y, O.op.z), S.camera, _p); this.bx = clamp(x + (_p.x > x ? -1 : 1) * Math.min(S.engine.w, S.engine.h) * 0.17, 60, S.engine.w - 60); /* 让到手的另一侧，拍下去那一下要看得见 */ }
  /** 漫画式拟声字：炸开一下就收 */
  pop(text, at, sec, cls = '') { const E = this.e, S = this.S; E.bt.textContent = text; E.burst.className = 'bk-burst ' + cls; E.burst.hidden = false; S.engine.project(at, S.camera, _p); this.bx = _p.x; this.by = _p.y; this.bu = 0; this.bs = sec; }

  // ---------------------------------------------------------------- 每帧
  /** 慢动作：撞开后有一小段几乎停住 */
  rate() { const q = this.t - this.T.bang; return this.over || q < 0.02 || q > 0.2 ? 1 : 0.3; }
  update(dt, rawDt) {
    if (this.over) { this._after(dt, rawDt); return; }
    const S = this.S, T = this.T, f = this.f, inp = S.input; this.t += dt; this.raw += rawDt; const t = this.t, q = t - T.bang;
    if (this.raw > 0.35 && (this.tap || inp.btn('action').pressed || inp.btn('throw').pressed || inp.btn('tool').pressed || Math.hypot(inp.move.x, inp.move.y) > 0.4)) { this.finish(true); return; } this.tap = false;
    const u = this._van(t, dt); if (this._once('go', u > -0.05)) { S.audio.play('engineStart', { vol: 0.5 }); S.audio.play('screech', { vol: 0.8, delay: this.mode === 'short' ? 0 : 0.3 }); } if (this._once('hear', u > 0.42)) S.people.hear(); if (q < 0) S.door.rattle(clamp((u - 0.35) / 0.65, 0, 1) ** 2, t);
    if (this._once('bang', q >= 0)) { S.van.speed = 0; this._bang(); }
    if (q > 0) { this._hero(q, dt); this._crew(q, dt); } if (this._once('boom', q > 0.015)) this.pop(tr('砰！', 'BAM!'), _c.set(f.x, 1.6, f.z + 0.5), 0.5);
    if (this._once('say', q > 0.72 && t < T.cut)) this.e.say.hidden = false; if (this.mode === 'short' && this._once('hi', t > T.back + 0.06)) { this.sk = 0.72; this.sayT = 1.15; this.e.say.hidden = false; } // 短版没有喊话镜头：落到俯视时在头顶招呼一句，边跑边说完
    if (this._once('cut', t >= T.cut)) { this.e.say.hidden = this.e.burst.hidden = true; S.scene.background.lerpColors(this.bg[1], this.bg[0], 0.55); }
    if (this._once('slap', t >= T.slap)) this._slap(); if (this._once('msg', t >= T.slap + (this.mode === 'short' ? 0.05 : 0.28))) { this.e.msg.hidden = false; this.mu = 0; this.e.burst.hidden = true; }
    if (this._once('back', t >= T.back)) { this._bars(true); S.scene.background.copy(this.bg[0]); S.light.panic = 0.5; S.engine.pulse('flash', 0.18); }
    const vd = S.level.vaultDoor; if (vd) { const a = clamp((t - T.back + 0.1) / 0.95, 0, 1); if (a > 0) { vd.set(smooth(a)); if (vd.k > 0 && this._once('vault', a > 0.3)) S.light.burst(vd.cx, vd.z, -1, vd.w, 7.5, 0.8, S.dark ? '#8fb4ff' : '#ffdc9a', 2.2); } }
    if (this.mode === 'full') S.audio.loop('engine', q < 0 ? clamp(u * 1.1, 0, 0.85) : 0.3 * Math.max(0, 1 - q), { rate: q < 0 ? 0.8 + clamp(u, 0, 1) * 1.3 : 0.7 });
    S.light.torchK = t >= T.cut && t < T.back ? 0.25 : 1; this._shot(t); this._ui(rawDt, this.mode === 'short' ? T.end - 0.42 : T.end - 0.5); if (t >= T.end) this.finish(false);
  }
  _ui(dt, fly) {
    const S = this.S, E = this.e, W = S.engine.w, H = S.engine.h; if (!E) return;
    if (!E.burst.hidden) { this.bu += dt; const u = this.bu / this.bs, k = u < 0.24 ? easeOutBack(u / 0.24) : u < 0.8 ? 1 + (u - 0.24) * 0.12 : 1.07 * (1 - ((u - 0.8) / 0.2) ** 2); E.burst.style.transform = `translate(${this.bx.toFixed(1)}px,${this.by.toFixed(1)}px) translate(-50%,-50%) rotate(${(-7 + u * 5).toFixed(1)}deg) scale(${Math.max(0, k).toFixed(3)})`; if (u >= 1) E.burst.hidden = true; }
    if (!E.say.hidden) { const b = E.say, w = (this.sw ||= b.offsetWidth), hh = (this.sh ||= b.offsetHeight); this.su = (this.su || 0) + dt; S.engine.project(_c.set(S.player.pos.x, 1.95, S.player.pos.z), S.camera, _p); const x = clamp(_p.x + w * 0.24, w / 2 + 10, W - w / 2 - 10), y = Math.max(hh + H * 0.08, _p.y - 12); b.style.setProperty('--tx', clamp(_p.x - x + w / 2, 26, w - 26).toFixed(0) + 'px'); b.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%) scale(${(easeOutBack(clamp(this.su / 0.2, 0, 1)) * (this.sk || 1)).toFixed(3)})`; }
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
    if (this.over) return; this.over = true; this._bars(true); const S = this.S, v = S.grid.van, P = S.player, L = this.land, r = S.van.root; S.light.torchK = 1; r.position.set(v.x, 0, v.rear + S.van.van.rear); r.rotation.y = Math.PI; S.van.door = 1; S.van.van.doors.open(1); S.van.speed = 0; S.van.pitch = 0;
    if (!this.done.bang) S.door.smash(); if (skip) S.people.settle(); for (const w of S.crew.list) { w.x = w.home.x; w.z = w.home.z; w.ch.root.visible = true; w.ch.root.position.set(w.x, 0, w.z); } S.level.vaultDoor?.set(1); S.audio.loop('engine', 0);
    if (!this.mode) return; // 调试：主角留在院子里的出生点，自动玩家照旧
    P.hidden = false; P.silMat.visible = true; P.ch.root.visible = true; P.pos.set(L.x, 0, L.z); P.vx = P.vz = 0; P.yaw = 0; this._listen(false); if (this.sky) { this.sky.removeFromParent(); this.sky.geometry.dispose(); this.sky.material.map.dispose(); this.sky.material.dispose(); this.sky = null; S.scene.background.copy(this.bg[0]); }
    for (const p of S.people.list) S.rf.hide.push(p.ch.root); S.cam.lens(36); const e = this.e; e.burst.hidden = e.skip.hidden = true; if (skip || !this.sayT) { e.say.hidden = true; this.sayT = 0; } this.root.classList.add('off'); S.ui.bannerEl.hidden = true;
    if (!this.done.slap) { this.bell = 0.8; S.light.panic = 0.45; S.audio.play('alarm'); } if (skip) { S.hud.root.classList.remove('show'); for (const g of S.guards.list) if (g.stun > 0.8) g.stun = 0.8; S.cam.home(); if (e.msg.hidden && !this.done.msg) { e.msg.hidden = false; this.mu = 0; } } S.state.d.seen['bk.' + S.run.place.id] = S.run.no; S.state.save(); S._startPlay();
  }
  /** 封路的卷闸：低机位正好从大门那道的横梁底下看出去，主角跃起时脸就在梁后面；走廊里那道更是贴着镜头，竖屏上占掉半个画面。头两个镜头先收起来，切回俯视再摆上 */
  _bars(on) { for (const o of this.S.scene.children) if (o.name === 'shutter') o.visible = on; }
  /** 低机位时收起手电光锥、探头的扇形和卷闸：前两样从侧面看是一片怪东西 */
  veil() { if (this.over || this.t >= this.T.back) return; const S = this.S; this._bars(false); for (const g of S.guards.list) if (g.fan) g.fan.mesh.visible = false; for (const c of S.haz.cams) c.fan.mesh.visible = false; }
  dispose() { this._listen(false); this.root?.remove(); this.root = null; }
}
