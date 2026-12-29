// 印钞厂看得见的东西：趴着的铁牛（机身抖、指针、三条纸带、牛头、烟囱）、红钮、越印越瘦的纸卷、红钮上头那块圆牌。
// 规则全在 mint.js 的 Press，这里每帧只看 press 摆样子。模型在 art/special/mint.js。
//   圆牌三样一起说，缺一样也看得懂：外圈五格 = 现在第几档；颜色 = 平安（绿）/ 抖（黄）/ 冒烟（橙）/ 要卡（红，一闪一闪）；中间图标 = 按下去会怎样（三角 = 开，手掌 = 停）。
import * as THREE from 'three';
import { PRESS } from '../../../data/tune.js';
import { canvasTex, toyMat } from '../../../art/materials.js';
import { KNOB_Y, PRESS_AT, glowGeo, knobGeo, pressModel, rollGeo, zoneGeo } from '../../../art/special/mint.js';
import { clamp, damp, lerp } from '../../../core/util.js';
import { CALM } from './kit.js';

const PI = Math.PI, PITCH = -(52 * PI) / 180, COL = ['#4fd66a', '#ffd23a', '#ff8a2a', '#ff3a24'], IDLE = '#ffe9b8', DIM = '#6a5a5e', SEG = 9, _v = new THREE.Vector3();
/** 指针停在几度：0 停着，1～5 档从左往右扫，6 = 红区 */
const DIAL = [222, 186, 146, 100, 54, 12, -52].map((a) => ((a - 45) * PI) / 180);
const mesh = (g, cast = true) => { const m = new THREE.Mesh(g, toyMat); m.castShadow = cast; m.receiveShadow = true; return m; };
/** 图标一张贴图，四格：0 三角（开） 1 手掌（停） 2 叉（没纸、卡住） 3 朝门口的箭头（道杆） */
const signs = () => canvasTex(512, 128, (g) => {
  g.lineCap = g.lineJoin = 'round'; g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 14; g.beginPath(); g.moveTo(46, 32); g.lineTo(96, 64); g.lineTo(46, 96); g.closePath(); g.fill(); g.stroke();
  g.save(); g.translate(192, 66); g.beginPath(); g.roundRect(-25, -6, 50, 48, 20); g.fill(); g.lineWidth = 12; for (const [x, y, a] of [[-19, -36, -0.12], [-6.5, -45, -0.04], [6.5, -44, 0.04], [19, -34, 0.13]]) { g.beginPath(); g.moveTo(x * 0.98, 2); g.lineTo(x + Math.sin(a) * 6, y); g.stroke(); } g.lineWidth = 13; g.beginPath(); g.moveTo(-20, 22); g.lineTo(-41, 0); g.stroke(); g.restore();
  g.lineWidth = 17; g.beginPath(); g.moveTo(296, 40); g.lineTo(344, 88); g.moveTo(344, 40); g.lineTo(296, 88); g.stroke(); g.lineWidth = 16; g.beginPath(); g.moveTo(448, 98); g.lineTo(448, 34); g.moveTo(420, 60); g.lineTo(448, 32); g.lineTo(476, 60); g.stroke();
});
const cell = (i, s) => { const g = new THREE.PlaneGeometry(s, s), u = g.attributes.uv; for (let k = 0; k < 4; k++) u.setX(k, (u.getX(k) + i) / 4); return g; };

export class MintView {
  constructor(M) {
    const S = (this.S = M.S); this.M = M; this.t = 0; this.own = []; this.smoke = 0; this.dip = 0; this.pop = 0; this.jamT = 0; this.jit = 0; this.jitT = 0; this.kick = 0; this.col = new THREE.Color(); this._machine(); this._paper(); this._mark();
  }
  _machine() {
    const S = this.S, M = this.M, m = (this.p = pressModel()); m.root.position.set(M.at.x, 0, M.at.z); S.scene.add(m.root); const z = mesh(zoneGeo(), false); z.position.set(PRESS_AT.dial[0], PRESS_AT.dial[1], PRESS_AT.dial[2] - 0.012); m.root.add(z);
    const g = (this.lit = mesh(glowGeo(false), false)); g.position.set(...PRESS_AT.button); m.root.add(g); this.knob = mesh(knobGeo()); this.knob.position.set(M.btn.x, KNOB_Y, M.btn.z); this.glow = mesh(glowGeo(true), false); this.knob.add(this.glow); S.scene.add(this.knob); for (const o of [m.root, this.knob]) S.areas?.own(o); g.visible = this.glow.visible = false; S.warm.push(g, this.glow);
  }
  /** 三卷纸：底下的木托和纸筒焊在场景里，这里只摆会变瘦的纸 */
  _paper() { const S = this.S, G = S.grid; this.rolls = S.level.map.rolls.map(([x, z]) => { const m = mesh(rollGeo()); m.position.set(G.X(x), 0, G.Z(z)); S.scene.add(m); S.areas?.own(m); return m; }); }
  _flat(g, o = {}) { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, depthTest: false, fog: false, toneMapped: false, ...o })); m.rotation.x = PITCH; m.visible = false; this.S.rf.hide.push(m); this.S.warm.push(m); this.own.push(m); this.mark.add(m); m.renderOrder = 6 + this.mark.children.length * 0.1; return m; }
  _mark() {
    const map = signs(); this.mark = new THREE.Group(); this.S.scene.add(this.mark); this.mark.position.set(this.M.btn.x, 1.62, this.M.btn.z + 0.05); this.back = this._flat(new THREE.CircleGeometry(0.56, 44), { color: '#160c10', opacity: 0.72 });
    const arc = (i) => new THREE.RingGeometry(0.4, 0.52, SEG, 1, (PI * 1.25) - ((i + 1) * PI * 1.5) / 5 + 0.05, (PI * 1.5) / 5 - 0.1); this.pips = [0, 1, 2, 3, 4].map((i) => this._flat(arc(i)));
    this.icon = [0, 1, 2].map((i) => this._flat(cell(i, 0.62), { map })); this.next = this._flat(new THREE.PlaneGeometry(0.34, 0.09).translate(0.17, 0, 0), { color: '#ffd05a' }); this.next.position.set(-0.17, -0.45 * Math.sin(-PITCH), 0.45 * Math.cos(PITCH)); // 底下小条：下一块砖攒了几成
    const q = this.M.belt.lever; this.S.scene.add((this.lever = new THREE.Group())); this.lever.position.set(q.x, 2.1, q.z); const kids = [this._flat(new THREE.CircleGeometry(0.52, 40), { color: '#ff4a26' }), this._flat(new THREE.CircleGeometry(0.44, 40), { color: '#fff3d8' }), this._flat(cell(3, 0.7), { map, color: '#d8351c' })]; for (const m of kids) this.lever.add(m); this.lever.visible = false; this.S.warm.push(this.lever); for (const m of kids) m.visible = true; // 道杆头顶的牌：带子倒着走才亮
  }
  /** 红钮亮 sec 秒：进场演出指给你看 */
  flash(sec) { this.lamp = sec; }
  /** 按了一下 */
  poke() { this.dip = 1; }
  /** 吐一块 */
  spit() { this.pop = 1; const A = PRESS_AT.out, M = this.M; this.S.fx.emit('dust', _v.set(M.at.x + A[0], A[1] + 0.2, M.at.z), 3, { speed: 0.8, up: 0.8, size: 0.16 }); }
  /** 卡纸：喷一地纸片，一大团黑烟 */
  burst() {
    this.jamT = 1.6; const S = this.S, M = this.M; S.fx.emit('confetti', _v.set(M.at.x + 0.2, 1.9, M.at.z + 0.4), 70, { speed: 5.5, up: 6, color: '#cfe0c0', floor: true }); S.fx.emit('cash', _v, 26, { speed: 4.5, up: 5, color: '#9fae94' }); S.fx.emit('smoke', _v.set(M.at.x + PRESS_AT.steam[0], PRESS_AT.steam[1], M.at.z), 14, { speed: 1.6, up: 2.2, size: 0.9, color: '#2a2226' });
  }

  // ---------------------------------------------------------------- 每帧
  update(dt) { this.t += dt; const P = this.M.press; this.lid = !!this.S.areas?.under(this.M.at.x, this.M.at.z); /* 印刷间还盖着：机器、钮、牌子都先不画 */ this._body(dt, P); this._chimney(dt, P); this._sheet(P); this._sign(P); }
  _body(dt, P) {
    const t = this.t, m = this.p, w = P.warn, on = P.running, jam = P.st === 'jam', g = P.gear, calm = CALM ? 0.35 : 1; this.jamT = Math.max(0, this.jamT - dt); this.pop = damp(this.pop, 0, 9, dt); this.dip = damp(this.dip, 0, 10, dt); this.kick = damp(this.kick, on || P.st === 'spin' ? 1 : 0, 6, dt);
    const amp = (0.004 + 0.0025 * g + (w ? 0.012 + w * 0.007 : 0) + (jam ? 0.05 : 0)) * calm * this.kick + (jam ? 0.03 * calm : 0), f = 16 + g * 5; m.root.rotation.z = Math.sin(t * f) * amp; m.root.rotation.x = Math.sin(t * f * 0.83 + 1) * amp * 0.5; m.root.position.y = Math.abs(Math.sin(t * f * 0.5)) * amp * 1.3; m.root.scale.y = 1 + this.pop * 0.018 - (P.st === 'limp' ? 0.012 * (1 + Math.sin(t * 5)) : 0);
    m.rollers.forEach((r, i) => { r.position.y = r.userData.y + (on ? Math.max(0, Math.sin(t * (6 + g * 3) - i * 1.4)) * (0.018 + 0.006 * g) : 0); });
    m.head.rotation.x = on ? Math.sin(t * (3 + g * 2)) * 0.03 : damp(m.head.rotation.x, jam ? 0.16 : 0, 8, dt); m.head.rotation.z = jam ? Math.sin(t * 34) * 0.05 * calm : w > 1 ? Math.sin(t * 19) * 0.018 * calm : 0;
    if ((this.jitT -= dt) <= 0) { this.jitT = 0.09; this.jit = w === 1 ? Math.sin(t * 91) * 0.75 : w === 2 ? Math.sin(t * 77) * 0.28 : w === 3 ? Math.sin(t * 83) * 0.12 : g ? Math.sin(t * 61) * 0.03 : 0; } const at = jam ? DIAL[6] : w === 3 ? DIAL[6] : DIAL[g]; m.needle.rotation.z = damp(m.needle.rotation.z, at + this.jit * calm, w ? 26 : 7, dt);
    this.lamp = Math.max(0, (this.lamp || 0) - dt); const blink = this.lamp > 0 ? true : w === 3 ? (CALM ? true : (t * 6) % 1 < 0.5) : w === 2 ? (t * 2.4) % 1 < 0.5 : jam; this.lit.visible = this.glow.visible = !!blink; this.knob.position.y = KNOB_Y - this.dip * 0.12 - (on || P.st === 'spin' ? 0.05 : 0); this.knob.scale.y = 1 - this.dip * 0.25;
  }
  /** 烟囱：平安的时候一小口一小口吐白汽，抖起来脚底扬灰，冒烟以后灰黑两色滚成一大股（地面是深绿的，光一种黑烟看不见） */
  _chimney(dt, P) {
    if (!P.running && P.st !== 'spin') return; if ((this.smoke -= dt) > 0) return; const w = P.warn, limp = P.st === 'limp', hot = w >= 2, S = this.S, A = this.M.at, n = (this.puff = (this.puff || 0) + 1); this.smoke = w === 3 ? 0.05 : hot ? 0.075 : limp ? 0.26 : 0.3 - 0.04 * P.gear;
    S.fx.emit('smoke', _v.set(A.x + PRESS_AT.steam[0], PRESS_AT.steam[1], A.z), 1, hot ? { speed: w === 3 ? 0.9 : 0.55, up: w === 3 ? 3.2 : 2.5, size: w === 3 ? 1.05 : 0.9, life: 1.5, alpha: 1.6, color: n % 3 ? (w === 3 ? '#4a3d3e' : '#8d827c') : '#e9ddcd' } : { speed: 0.3, up: 1.5, size: limp ? 0.6 : 0.5, alpha: limp ? 1.2 : 1.4, color: limp ? '#6d6460' : '#fffaf0' });
    if (w && n % 3 === 0) S.fx.emit('dust', _v.set(A.x + (n % 2 ? 1.5 : -1.5), 0.1, A.z + 0.8), 2, { speed: 1.6, up: 0.7, size: 0.34, alpha: 1.3 });
  }
  /** 用着的那卷越印越瘦，换纸的时候已经空了；没轮到的整整一卷 */
  _sheet(P) {
    const i0 = P.st === 'change' || P.st === 'empty' ? P.roll - 1 : P.roll; this.rolls.forEach((m, i) => { const k = i > i0 ? 1 : i < i0 || i0 !== P.roll ? 0 : P.paper, s = lerp(0.24, 1, Math.sqrt(k)); m.visible = k > 0.01 && !this.lid; m.scale.x = m.scale.z = s; if (i === i0 && P.running) m.rotation.y -= P.gear * 0.05; });
  }
  _sign(P) {
    const S = this.S, st = P.st, q = S.player.pos, d = Math.hypot(q.x - this.M.btn.x, q.z - this.M.btn.z), on = S.phase === 'play' && !this.lid && (P.running || st === 'spin' || st === 'jam' || d < 9); this._pull(); if (!on) { if (this.back.visible) for (const m of this.mark.children) m.visible = false; return; }
    const w = P.warn, t = this.t, dead = st === 'empty' || st === 'jam' || st === 'change', g = P.gear, hot = w === 3 && !CALM && (t * 6) % 1 < 0.5; this.back.visible = true; this.back.material.color.set(hot ? '#7a120a' : '#160c10');
    this.col.set(dead ? DIM : P.running ? (st === 'limp' ? '#a9b39c' : COL[w]) : IDLE); this.pips.forEach((m, i) => { m.visible = true; m.material.color.copy(i < g ? this.col : _dark); m.material.opacity = i < g ? 1 : 0.75; }); const k = dead ? 2 : P.running || st === 'spin' ? 1 : 0; this.icon.forEach((m, i) => { m.visible = i === k; }); this.icon[k].material.color.copy(k === 1 && !w ? _white : this.col);
    const beat = CALM ? 0 : w === 3 ? 0.12 * Math.abs(Math.sin(t * 12)) : k === 0 ? 0.07 * Math.max(0, Math.sin(t * 3.4)) : 0; this.mark.scale.setScalar(1 + beat); this.icon[k].scale.setScalar(w ? 1.1 : 1); this.next.visible = P.running; if (P.running) this.next.scale.x = clamp(P.acc / PRESS.brick, 0.02, 1);
  }
  /** 道杆头顶那块牌：带子倒着走的时候一跳一跳地招你过去 */
  _pull() { const S = this.S, on = S.phase === 'play' && this.M.belt.dir < 0 && S.interact.cur?.kind !== 'lever', g = this.lever; /* 走到跟前就换成提示牌，两块别叠着 */ g.visible = on; if (on) { const u = CALM ? 0 : Math.abs(Math.sin(this.t * 4.6)); g.position.y = 2.1 + u * 0.22; g.scale.setScalar(1 + u * 0.08); } }
  dispose() { for (const m of this.own) { m.geometry.dispose(); m.material.map?.dispose(); m.material.dispose(); } }
}
const _dark = new THREE.Color('#4a3c40'), _white = new THREE.Color('#fff3d8');
