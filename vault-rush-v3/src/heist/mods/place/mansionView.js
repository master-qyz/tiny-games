// 豪宅看得见的东西：大床和一起一伏的被子、五层套娃柜、锁盘外面那圈“现在能不能拧”、他头上的三个 Z、鼻涕泡、卧室门缝的暖光、床头柜上的闹钟、代替钟的小窗。
// 规则和状态全在 mansion.js，这里每帧只看 breath / doll / asleep 摆样子。模型在 art/special/mansion.js。
//   “能不能拧”三样一起说，缺一样也看得懂：圈的颜色（绿 / 红）、圈的动作（绿的是一整圈在走完，红的往里收）、中间的图标（转动箭头 / 手掌）。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { SKIN } from '../../../data/tune/skin.js';
import { DOLL } from '../../../data/tune.js';
import { cachedGeo, sphere } from '../../../art/kit.js';
import { canvasTex, toyMat } from '../../../art/materials.js';
import { BED, NESTBOX, alarmClock, bedLow, dialGeo, faceGeo, quiltGeo, shellGeo } from '../../../art/special/mansion.js';
import { slipperGeo } from '../../../art/special/mansionFolk.js';
import { clamp, damp, lerp, smooth } from '../../../core/util.js';
import { CALM } from './kit.js';

const PI = Math.PI, H = PI / 2, PITCH = -(52 * PI) / 180, GO = '#4fd66a', NO = '#ff4a34', AU = '#ffd05a', _c = new THREE.Color(), _a = new THREE.Color(), SEG = 56;
const mesh = (g, cast = true) => { const m = new THREE.Mesh(g, toyMat); m.castShadow = cast; m.receiveShadow = true; return m; };
const lampGeo = (on) => cachedGeo('mv_lamp' + on, (k) => { k.add(sphere(0.082, 9, 6), on ? '#7dff8e' : '#9c8a74', on ? 'glow' : 'gloss', { ao: 0 }); k.add(sphere(0.1, 9, 4), '#ffc23a', 'gold', { z: -0.045, sz: 0.5, ao: 0 }); });

/** 图标和 Z：一张贴图，四格。0 转动箭头　1 手掌　2 Z　3 锁 */
const signs = () => canvasTex(512, 128, (g) => {
  g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 15;
  g.beginPath(); g.arc(64, 64, 34, -0.35 * PI, 1.25 * PI); g.stroke(); g.save(); g.translate(64 + Math.cos(-0.35 * PI) * 34, 64 + Math.sin(-0.35 * PI) * 34); g.rotate(-0.85 * PI + 0.2); g.beginPath(); g.moveTo(-4, -26); g.lineTo(30, 0); g.lineTo(-4, 26); g.closePath(); g.fill(); g.restore();
  g.save(); g.translate(192, 66); g.beginPath(); g.roundRect(-25, -6, 50, 48, 20); g.fill(); g.lineWidth = 12; for (const [x, y, a] of [[-19, -36, -0.12], [-6.5, -45, -0.04], [6.5, -44, 0.04], [19, -34, 0.13]]) { g.beginPath(); g.moveTo(x * 0.98, 2); g.lineTo(x + Math.sin(a) * 6, y); g.stroke(); } g.lineWidth = 13; g.beginPath(); g.moveTo(-20, 22); g.lineTo(-41, 0); g.stroke(); g.restore();
  g.lineWidth = 19; g.beginPath(); g.moveTo(292, 28); g.lineTo(348, 28); g.lineTo(292, 100); g.lineTo(348, 100); g.stroke();
  g.lineWidth = 13; g.beginPath(); g.roundRect(416, 58, 64, 48, 9); g.fill(); g.beginPath(); g.arc(448, 56, 21, PI, 0); g.stroke();
});
const cell = (i, s) => { const g = new THREE.PlaneGeometry(s, s), u = g.attributes.uv; for (let k = 0; k < 4; k++) u.setX(k, (u.getX(k) + i) / 4); return g; };
const soft = () => canvasTex(128, 128, (g, w) => { const q = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); g.fillStyle = '#000'; g.fillRect(0, 0, w, w); q.addColorStop(0, '#fff'); q.addColorStop(0.45, '#777'); q.addColorStop(1, '#000'); g.fillStyle = q; g.fillRect(0, 0, w, w); });

/** 一层套娃柜：两半壳、锁盘。转开以后两半壳像花瓣一样留在原地 */
class Layer {
  constructor(root, i) {
    const s = NESTBOX.scale[i], [hx, , hz] = NESTBOX.hinge; this.i = i; this.s = s; this.k = 0; this.g = new THREE.Group(); this.g.scale.setScalar(s); this.g.position.y = 0.05 * i; root.add(this.g);
    this.sh = [1, -1].map((q) => { const m = mesh(shellGeo(i, q)); m.position.set(q * hx, 0, hz); this.g.add(m); return m; });
    this.hub = new THREE.Group(); this.hub.position.set(NESTBOX.dial[0] - hx, NESTBOX.dial[1], NESTBOX.dial[2] - hz); this.hub.rotation.x = NESTBOX.tilt; this.sh[0].add(this.hub); this.dial = mesh(dialGeo()); const f = faceGeo(); this.hub.add(this.dial); if (f) this.hub.add(mesh(f, false));
  }
  set(k) { this.k = k; const a = NESTBOX.swing * k; this.sh[0].rotation.y = a; this.sh[1].rotation.y = -a; }
}

export class MansionView {
  /** M：mansion.js 的插件；bed doll 两个位置 */
  constructor(M, bed, doll) {
    const S = (this.S = M.S); this.M = M; this.bedAt = bed; this.dollAt = doll; this.t = 0; this.breath = 0; this.own = []; this.bubK = 0; this.lampK = -1; this.zs = []; this.moonT = 0;
    this._bed(); this._safe(); this._marks(); this._door();
    const T = (this.clock = alarmClock()); T.position.set(bed.x + 2.5, 0.92, bed.z + 0.75); T.rotation.y = -0.2; S.scene.add(T); S.areas?.own(T, bed.x, bed.z);
    this.spare = [1, -1].map((s) => { const m = mesh(slipperGeo(s)); S.scene.add(m); return m; });
  }
  _bed() {
    const S = this.S, r = (this.bed = new THREE.Group()); r.add(mesh(cachedGeo('ms_bedlow', bedLow))); this.quilt = mesh(cachedGeo('ms_quilt', quiltGeo)); this.quilt.position.set(...BED.quilt); this._quilt(0, true); r.add(this.quilt); r.position.set(this.bedAt.x, 0, this.bedAt.z); r.rotation.y = this.bedAt.yaw + PI; S.scene.add(r); S.areas?.own(r, this.bedAt.x, this.bedAt.z); r.name = 'bed';
  }
  _safe() {
    const S = this.S, r = (this.safe = new THREE.Group()); this.layers = NESTBOX.scale.map((s, i) => new Layer(r, i)); this.lamps = [0, 1, 2, 3, 4].map(() => { const q = { on: mesh(lampGeo(1), false), off: mesh(lampGeo(0), false) }; r.add(q.on, q.off); return q; });
    r.position.set(this.dollAt.x, 0, this.dollAt.z); S.scene.add(r); S.areas?.own(r, this.dollAt.x, this.dollAt.z); r.name = 'nestSafe'; this.show(0);
  }
  /** 现在露在外面的是第 n 层（0 起）：再往里的先藏着，开门那一刻才露出来 */
  show(n) { for (const l of this.layers) l.g.visible = l.i <= n; this.lampK = -1; }
  /** 推走的那一件：没开的几层挪到一个新架子上，已经开的壳留在原地 */
  load(n) { const g = new THREE.Group(); this.S.level.root.add(g); for (const l of this.layers) if (l.i >= n) g.add(l.g); for (const q of this.lamps) q.on.visible = q.off.visible = false; g.name = 'nestLoad'; return g; }
  _flat(g, o = {}) { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, depthTest: false, fog: false, toneMapped: false, ...o })); m.rotation.x = PITCH; m.renderOrder = 6; m.visible = false; this.S.rf.hide.push(m); this.S.warm.push(m); this.own.push(m); return m; }
  _marks() {
    const S = this.S, map = signs();
    this.mark = new THREE.Group(); S.scene.add(this.mark); this.back = this._flat(new THREE.CircleGeometry(0.4, 40), { color: '#160c10', opacity: 0.66 }); this.base = this._flat(new THREE.RingGeometry(0.4, 0.5, SEG, 1), { color: '#160c10', opacity: 0.7 }); this.ring = this._flat(new THREE.RingGeometry(0.4, 0.5, SEG, 1, H, -PI * 2)); this.ring.material.side = THREE.DoubleSide;
    this.turn = this._flat(new THREE.RingGeometry(0.3, 0.365, SEG, 1, H, -PI * 2), { color: '#fff3d0', side: THREE.DoubleSide }); this.arrow = this._flat(cell(0, 0.5), { map }); this.palm = this._flat(cell(1, 0.52), { map }); this.lock = this._flat(cell(3, 0.5), { map });
    [this.back, this.base, this.ring, this.turn, this.arrow, this.palm, this.lock].forEach((m, i) => { m.renderOrder = 6 + i * 0.1; this.mark.add(m); });
    for (let i = 0; i < DOLL.err; i++) { const m = this._flat(cell(2, 0.62), { map, color: '#fff3d0' }); S.scene.add(m); this.zs.push({ m, gone: 0, i }); }
    const b = (this.bubble = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), new THREE.MeshStandardMaterial({ color: '#bfeaff', transparent: true, opacity: 0.55, roughness: 0.06, metalness: 0.1, depthWrite: false }))); b.renderOrder = 5; b.visible = false; S.scene.add(b); S.rf.hide.push(b); S.warm.push(b); this.own.push(b);
  }
  /** 卧室门缝里漏出来的暖光，跟着呼吸一亮一灭：全图最重要的一处指引 */
  _door() {
    const S = this.S, D = this.M.door; if (!D) return; const g = new THREE.BufferGeometry(), a = [new THREE.PlaneGeometry(D.w * 2, 6).rotateX(-H).translate(0, 0.06, -1.6), new THREE.PlaneGeometry(D.w * 1.7, 4.2).rotateX(PITCH).translate(0, 1.1, 0.3)]; // 地上漏出来的一滩，门上罩着的一团
    for (const k of ['position', 'uv']) { const n = k === 'uv' ? 2 : 3; g.setAttribute(k, new THREE.Float32BufferAttribute(a.flatMap((q) => [...q.attributes[k].array]), n)); } g.setIndex([0, 2, 1, 2, 3, 1, 4, 6, 5, 6, 7, 5]); a.forEach((q) => q.dispose());
    const m = (this.glow = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: soft(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, fog: false }))); m.material.color.setRGB(1.7, 0.84, 0.2); m.position.set(D.x, 0, D.z); m.renderOrder = 2; S.scene.add(m); S.rf.hide.push(m); this.own.push(m);
  }

  // ---------------------------------------------------------------- 每帧
  _quilt(dt, zz) {
    const [edge, length, height, lift] = SKIN.who.chairman.bed.quilt; this.quilt.scale.y = zz ? height + lift * this.breath : damp(this.quilt.scale.y, 0.5, 5, dt); this.quilt.scale.z = length + 0.02 * this.breath; if (zz) this.quilt.position.z = BED.quilt[2] + edge; else this.quilt.position.z = damp(this.quilt.position.z, BED.quilt[2] + 0.3, 4, dt);
  }
  update(dt) {
    const M = this.M, S = this.S, b = M.breath, t = (this.t += dt), out = b.phase === 'out', e = smooth(b.k), lid = !!S.areas?.under(this.dollAt.x, this.dollAt.z), zz = M.asleep; this.breath = zz ? (out ? 1 - e : e) : damp(this.breath, 0.2, 6, dt); // 吸进来鼓、呼出去瘪
    this._quilt(dt, zz);
    if (this.glow) { const near = this.M.lure ? 1.2 : clamp(1 - (Math.hypot(S.player.pos.x - this.M.door.x, S.player.pos.z - this.M.door.z) - 2) / 14, 0.5, 1); this.glow.material.opacity = (zz ? 0.16 + 0.66 * (1 - this.breath) : 0.5) * near * (lid ? 1 : 0.3); }
    this._layers(dt); this._ring(b, lid); this._sleep(dt, b, lid); const left = S.time, ring = zz && left <= DOLL.jiggle && !S.out; this.clock.rotation.z = ring && !CALM ? Math.sin(t * 46) * 0.16 : 0; this.clock.position.y = 0.92 + (ring ? Math.abs(Math.sin(t * 23)) * 0.06 : 0);
  }
  _layers(dt) {
    const D = this.M.doll; for (const l of this.layers) { const to = l.i < D.layer ? 1 : l.i === D.layer && D.st === 'open' ? smooth(D.t / DOLL.open) : 0; if (l.k !== to) l.set(Math.abs(l.k - to) < 0.002 ? to : damp(l.k, to, 22, dt)); }
    const c = this.layers[Math.min(4, D.layer)], a = D.st === 'turn' ? D.turn * 2.4 : 0, sl = D.st === 'slip' ? Math.sin(D.t * 42) * 0.25 * (1 - Math.min(1, D.t * 2)) : 0; c.dial.rotation.z = damp(c.dial.rotation.z, -(D.lock * 2.4 + a) + sl, 26, dt);
    const n = D.layer < 5 && D.st !== 'gone' ? D.need : 0, key = n * 100 + D.lock * 10 + (D.st === 'open' ? 1 : 0); if (key === this.lampK) return; this.lampK = key; // 锁孔灯：几颗就是几道，亮的是开了的
    const s = c.s; this.lamps.forEach((q, i) => { const on = i < n && D.st !== 'open', k = i - (n - 1) / 2, w = Math.min(0.42, 1.5 / Math.max(1, n)); q.on.visible = on && i < D.lock; q.off.visible = on && i >= D.lock; for (const m of [q.on, q.off]) { m.position.set(Math.sin(k * w) * 0.6 * s, (0.05 * c.i) + 1.08 * s, Math.cos(k * w) * 0.56 * s + 0.02); m.rotation.y = k * w; m.scale.setScalar(Math.max(0.75, s)); } });
  }
  /** 锁盘外面那圈：呼的时候绿，走完一整圈就该停手；吸的时候红，往里收，收到头又能拧 */
  _ring(b, lid) {
    const S = this.S, D = this.M.doll, P = S.player.pos, d = Math.hypot(P.x - this.dollAt.x, P.z - this.dollAt.z), on = !lid && D.layer < 5 && D.st !== 'gone' && D.st !== 'open' && d < 6 && S.phase === 'play'; if (!on) { if (this.back.visible) for (const m of this.mark.children) m.visible = false; return; }
    const s = this.layers[D.layer].s, sc = clamp(0.62 + 0.42 * s, 0.7, 1), go = this.M.can(), dead = D.st === 'bolt', out = b.phase === 'out'; this.mark.position.set(this.dollAt.x, NESTBOX.dial[1] * s + 0.06 * D.layer + 0.32, this.dollAt.z + 0.75 * s + 0.42); this.mark.scale.setScalar(sc);
    for (const m of [this.back, this.base]) m.visible = true; this.ring.visible = !dead; this.lock.visible = dead; this.arrow.visible = !dead && go && D.st !== 'slip'; this.palm.visible = !dead && !this.arrow.visible; this.turn.visible = D.st === 'turn'; if (dead) return;
    const slip = D.st === 'slip', col = go && !slip ? GO : NO; this.ring.material.color.set(col); this.arrow.material.color.set(col); this.palm.material.color.set(slip ? NO : '#ffb0a4');
    this.ring.geometry.setDrawRange(0, 6 * (out ? Math.max(1, Math.ceil(SEG * clamp(b.left / DOLL.out, 0, 1))) : SEG)); const k = out ? 1 : lerp(1.36, 1, smooth(b.k)); this.ring.scale.setScalar(k); this.arrow.rotation.z = D.st === 'turn' ? -D.turn * PI * 2 : CALM ? 0 : -Math.sin(this.t * 2) * 0.25; this.palm.scale.setScalar(slip && !CALM ? 1 + 0.12 * Math.sin(this.t * 30) : 1);
    if (this.turn.visible) this.turn.geometry.setDrawRange(0, 6 * Math.ceil(SEG * clamp(D.turn, 0, 1)));
  }
  /** 头上的 Z 和鼻涕泡 */
  _sleep(dt, b, lid) {
    const M = this.M, B = this.bedAt, z = B.z + 0.85, t = this.t, out = b.phase === 'out';
    for (const q of this.zs) {
      const lost = !M.asleep || q.i >= DOLL.err - M.errs; q.gone = clamp(q.gone + (lost ? dt / 0.7 : -dt), 0, 1); q.m.visible = !lid && q.gone < 1; if (!q.m.visible) continue; const u = q.gone, w = CALM ? 0 : Math.sin(t * 1.6 + q.i * 0.9);
      q.m.position.set(B.x + 0.42 + q.i * 0.34 + w * 0.05 + u * u * 2, 1.65 + q.i * 0.4 + (1 - this.breath) * 0.12 + u * 1.8, z + 0.05 - q.i * 0.08); q.m.scale.setScalar((0.72 + q.i * 0.2) * (1 + u * 0.4)); q.m.material.opacity = 1 - u; q.m.rotation.z = w * 0.12 - u * 3;
    }
    const to = M.asleep && !M.boss.rollT ? (out ? 0.25 + 0.85 * smooth(b.k) : 1.1 * (1 - smooth(Math.min(1, b.k * 1.6))) + 0.12) : 0; this.bubK = damp(this.bubK, to, 18, dt); this.bubble.visible = !lid && this.bubK > 0.05; if (this.bubble.visible) { this.bubble.scale.setScalar(this.bubK); M.boss.ch.nose.getWorldPosition(this.bubble.position); this.bubble.position.x -= this.bubK * 0.1; this.bubble.position.y += this.bubK * 0.12; }
  }
  dispose() { for (const m of this.own) { m.geometry.dispose(); m.material.map?.dispose(); m.material.dispose(); } }
}

// ---------------------------------------------------------------- 代替钟的小窗
const SKY = [[0, '#0a1230', '#1c2a5c'], [0.45, '#1b1d56', '#43347c'], [0.7, '#4c2c74', '#c0628c'], [0.86, '#a05482', '#ff9d5c'], [1, '#8fc4e8', '#ffe6b4']];
/** 天色：k 0 半夜 → 1 天亮。→ [上半边, 下半边] 颜色 */
export function skyAt(k) { let i = 0; while (i < SKY.length - 2 && k > SKY[i + 1][0]) i++; const a = SKY[i], b = SKY[i + 1], u = clamp((k - a[0]) / (b[0] - a[0]), 0, 1); return [1, 2].map((n) => '#' + _c.set(a[n]).lerp(_a.set(b[n]), u).getHexString()); }
/** 高窗：天、月亮落下去、太阳冒头、窗棂。看它就知道还剩多久，一个数字也不写 */
export class SkyClock {
  constructor(S) { this.S = S; this.t = 9; const c = (this.el = document.createElement('canvas')); this.w = 184; this.h = 116; c.width = this.w * 2; c.height = this.h * 2; c.className = 'mw-sky'; c.setAttribute('role', 'img'); c.style.cssText = 'display:block;width:calc(var(--fh,60px) * 2.05);height:auto;filter:drop-shadow(0 3px 5px rgba(12,6,20,.55))'; c.setAttribute('aria-label', L('窗外的天色', 'The sky outside')); this.g = c.getContext('2d'); }
  draw(dt) { if ((this.t += dt) < 0.12) return; this.t = 0; this.paint(clamp(1 - this.S.time / this.S.run.time, 0, 1)); }
  paint(k) {
    const g = this.g, W = this.w, H0 = this.h, [a, b] = skyAt(k), S = this.S, X = 9, Y = 7, w = W - 18, h = H0 - 20; g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, W, H0); g.save(); g.beginPath(); g.moveTo(X, Y + h); g.lineTo(X, Y + 26); g.quadraticCurveTo(X, Y, X + 30, Y); g.lineTo(X + w - 30, Y); g.quadraticCurveTo(X + w, Y, X + w, Y + 26); g.lineTo(X + w, Y + h); g.closePath(); g.save(); g.clip();
    const q = g.createLinearGradient(0, Y, 0, Y + h); q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; g.fillRect(X, Y, w, h); g.fillStyle = '#fff'; for (let i = 0; i < 16; i++) { g.globalAlpha = Math.max(0, 0.9 - k * 1.5) * (0.4 + ((i * 7) % 5) / 8); g.fillRect(X + ((i * 53) % w), Y + ((i * 31) % (h * 0.6)), 1.6, 1.6); } g.globalAlpha = 1;
    const mx = X + 26 + k * 62, my = Y + 20 + k * k * 74; g.fillStyle = '#fff4cf'; g.beginPath(); g.arc(mx, my, 13, 0, 7); g.fill(); g.globalCompositeOperation = 'source-atop'; g.fillStyle = a; g.beginPath(); g.arc(mx + 6.5, my - 3.5, 11.5, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over'; // 月牙
    const up = clamp((k - 0.72) / 0.28, 0, 1); if (up > 0) { const sy = Y + h + 16 - up * 42, sx = X + w - 40, r = g.createRadialGradient(sx, sy, 4, sx, sy, 46); r.addColorStop(0, 'rgba(255,236,150,.95)'); r.addColorStop(1, 'rgba(255,190,90,0)'); g.fillStyle = r; g.fillRect(X, Y, w, h); g.fillStyle = '#ffdf6a'; g.beginPath(); g.arc(sx, sy, 14, 0, 7); g.fill(); }
    g.fillStyle = _c.set('#141a34').lerp(_a.set('#5a4a5e'), up).getStyle(); g.beginPath(); g.moveTo(X, Y + h); g.lineTo(X, Y + h - 14); g.quadraticCurveTo(X + w * 0.25, Y + h - 30, X + w * 0.5, Y + h - 13); g.quadraticCurveTo(X + w * 0.75, Y + h - 27, X + w, Y + h - 11); g.lineTo(X + w, Y + h); g.fill(); g.restore();
    g.lineWidth = 7; g.strokeStyle = S.alarm ? '#b03020' : '#5b2c1c'; g.stroke(); g.lineWidth = 2; g.strokeStyle = '#ffc95a'; g.stroke(); g.restore(); g.fillStyle = S.alarm ? '#b03020' : '#6b3722'; g.fillRect(X + w / 2 - 2, Y, 4, h); g.fillRect(X, Y + h * 0.5 - 2, w, 4); g.beginPath(); g.roundRect(2, H0 - 15, W - 4, 9, 4); g.fill(); g.fillStyle = '#ffc95a'; g.fillRect(6, H0 - 14, W - 12, 2);
  }
}
