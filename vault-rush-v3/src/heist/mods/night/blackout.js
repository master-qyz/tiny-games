// 突发 · 停电：安静时间走到三成半到六成之间，灯先抖三秒，然后全黑十秒。摄像头、激光、感应地板全停，巡逻站在原地摸墙；货自己发亮，趁黑直穿机关房。
// 铃先响了（连同预告那三秒）就不停电了；黑着的时候响了铃，备用电源顶上，灯提前亮。数在 tune/kit.js 的 DEAL.blackout，文案在 data/deals.js 的 EVENTS.blackout。
// “黑”这件事本身是下面的 Dark，左眼那晚的电闸（big/eye.js）用的也是它。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { DEAL } from '../../../data/tune/kit.js';
import { EVENTS } from '../../../data/deals.js';
import { damp, lerp } from '../../../core/util.js';

const B = DEAL.blackout, OUT = new Set(['patrol', 'sleep', 'nap', 'enter', 'gone', 'stun', 'pin']), MAX = 12, R = 1.05, DEEP = 0.56, ENV = 0.7; // 不归“看丢了人”管的几种状态；最多几个亮圈；亮圈多大；在压暗之上曝光再收几成、天光再收几成
const _m = new THREE.Matrix4(), _v = new THREE.Vector3(), GROPE = { action: 'grab', lean: -0.06 };

/** 地上一圈暗亮：中间亮边上没，叠加在地面上，不加灯 */
function discGeo() {
  const g = new THREE.CircleGeometry(R, 30).rotateX(-Math.PI / 2), n = g.attributes.position.count, c = new Float32Array(n * 3); c.fill(0); c[0] = 1; c[1] = 0.86; c[2] = 0.6; g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
}

/**
 * 全黑一阵子。build() 在进场时叫；fall(秒) 灭，rise() 亮；on 黑着没有，left 还剩几秒，k 黑到几成（0–1）。
 * 用的人把自己的 update / drive / vision / dispose 转给它。lose：离开几米，追着的保安就看丢了，去最后看见你的地方找
 */
export class Dark {
  constructor(S, { lose = 4 } = {}) { this.S = S; this.lose = lose; this.on = false; this.left = 0; this.sec = 0; this.mem = new Map(); this.last = { x: 0, z: 0 }; this.k = 0; this.fT = 0; }
  build() {
    const S = this.S, m = (this.disc = new THREE.InstancedMesh(discGeo(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }), MAX));
    this.ex0 = S.light.look0.exposure; this.env0 = S.light.env0; m.frustumCulled = false; m.renderOrder = 1; m.visible = false; m.name = 'dark:disc'; for (let i = 0; i < MAX; i++) m.setMatrixAt(i, _m.makeTranslation(0, -9, 0)); S.scene.add(m); S.warm.push(m);
  }
  fall(sec) {
    const S = this.S, P = S.player.pos; this.on = true; this.left = this.sec = sec; this.last.x = P.x; this.last.z = P.z; this.mem.clear(); S.light.dim(B.dim); S.haz.power(false);
  }
  /** 亮回来：啪一下先亮一半，剩下的跟着慢慢上来 */
  rise() {
    if (!this.on) return; const S = this.S; this.on = false; this.left = 0; S.light.dimK = Math.max(S.light.dimK, 0.55); S.light.dim(1); S.haz.power(true); S.items.rim(1); S.audio.play('lightson');
    for (const [g, m] of this.mem) if (m.on) this._see(g, m); this.mem.clear();
  }
  update(dt) {
    const S = this.S; this.k = damp(this.k, this.on ? 1 : 0, this.on ? 9 : 5, dt); this._deep(); this._discs(); if (!this.on) return;
    S.items.rim(3 + Math.sin(S.t * 3.1) * 0.8); this._chasers(dt); if ((this.left -= dt) <= 0) this.rise();
  }
  /** 光压暗管灯，这里管整张画面：连墙上的灯泡、招牌一起沉下去，只剩发光的货和身边那圈 */
  _deep(k = this.k) { if (k < 0.002) k = 0; if (k === this.dk || (!k && !this.dk)) return; this.dk = k; const l = this.S.light; l.look.exposure = this.ex0 * (1 - DEEP * k); l.env0 = this.env0 * (1 - ENV * k); }
  /** 追着你的人：四米外就看丢了，去最后看见你的地方转圈；守门的站着不动，只是看不见 */
  _chasers(dt) {
    const S = this.S, P = S.player.pos;
    for (const g of S.guards.list) {
      if (OUT.has(g.state) || g.kind === 'dog') continue; let m = this.mem.get(g); if (!m) this.mem.set(g, (m = { x: this.last.x, z: this.last.z, on: false, T: null }));
      if (Math.hypot(P.x - g.x, P.z - g.z) < this.lose && S.grid.los(g.x, g.z, P.x, P.z, 0.05)) { m.x = this.last.x = P.x; m.z = this.last.z = P.z; if (m.on) this._see(g, m); continue; }
      g.blind = Math.max(g.blind, 0.25); if (g.post || (m.on && g.lure)) continue; m.on = true; S.guards.attract(g, m.x, m.z, this.left + 0.4); m.T = g.lure;
    }
  }
  _see(g, m) { m.on = false; if (g.lure && g.lure === m.T) { g.lure = null; g.think = 0; g.blind = Math.min(g.blind, 0.1); } m.T = null; }
  _discs() {
    const S = this.S, m = this.disc; if (!m) return; const on = this.k > 0.02; if (m.visible !== on) m.visible = on; if (!on) return; m.material.opacity = this.k * 0.34; let n = 0; const put = (x, z, s) => { if (n < MAX) m.setMatrixAt(n++, _m.makeScale(s, 1, s).setPosition(x, 0.03 + n * 0.0015, z)); };
    const P = S.player; if (!P.hidden) put(P.pos.x, P.pos.z, 1.9); for (const w of S.crew.list) if (!w.in && w.ch.root.visible) put(w.x, w.z, 1); m.count = n; m.instanceMatrix.needsUpdate = true;
  }
  /** 巡逻的：站住，伸着手慢慢转圈，摸到跟前才认得出人 */
  drive(g, dt, d) {
    if (!this.on || g.state !== 'patrol' || g.kind === 'dog' || g.lure) return null; const S = this.S, P = S.player, F = g.fan; g.vx = damp(g.vx, 0, 10, dt); g.vz = damp(g.vz, 0, 10, dt); g.moved = 0; g.yaw += (0.45 + Math.sin(S.t * 1.7 + g.id * 6) * 0.9) * dt;
    if (F) { F.range = S.vis(g); F.mesh.visible = F.range > 0.3 && g.blind <= 0; if (F.mesh.visible) F.update(S.grid, g.x, g.z, g.yaw); }
    const see = S.phase === 'play' && !P.grab && P.inv <= 0 && g.blind <= 0 && d < B.see && S.grid.los(g.x, g.z, P.pos.x, P.pos.z, 0.05); g.see = Math.max(0, Math.min(1, g.see + (see ? dt : -dt))); if (g.see > 0.5) S.guards.spot(g); return GROPE;
  }
  vision(r, who) { return !this.on ? r : who === 'cam' || who?.kind === 'cam' ? 0 : Math.min(r, B.see); }
  dispose() { if (this.disc) this._deep(0); if (this.on) { this.S.haz.power(true); this.S.items.rim(1); } this.on = false; }
}

export default class Blackout {
  static order = 700;
  constructor(S) {
    this.S = S; this.dark = new Dark(S); this.D = EVENTS.blackout; this.at = lerp(B.at[0], B.at[1], S.rng()); this.st = 'wait'; this.t = 0; this.n = 0; this.hold = 0; S.run.evOn = false; // 真黑下来过，头版才登（settle 读它）
    S.bus.on('alarm', () => this._bell()); S.bus.on('cut', () => { this.hold = 4; }); // 断路正在演：等它演完
  }
  build() { this.dark.build(); }
  hud() { this.chip = this.S.hud.chip({ icon: this.D.ic, at: 'tl' }); this.chip.on(false); }
  update(dt) {
    const S = this.S; this.dark.update(dt); if (S.phase !== 'play') return; this.hold = Math.max(0, this.hold - dt);
    if (this.st === 'wait') { if (S.alarm || S.out) { this.st = 'off'; return; } if (this.hold > 0 || S.time > S.run.time * (1 - this.at) || S.time < DEAL.warn + 2) return; this._warn(); }
    else if (this.st === 'warn') this._flick(dt); else if (this.st === 'dark') { const n = Math.ceil(this.dark.left); if (n !== this.n && n > 0) { this.n = n; this.chip.set(n); if (n <= 3) S.audio.play('tick', { vol: 0.5 }); } if (!this.dark.on) this._end(); }
  }
  _warn() { const S = this.S; this.st = 'warn'; this.t = 0; this.n = -1; S.hud.radio(L(...this.D.warn), DEAL.warn); this.chip.set(DEAL.warn); this.chip.on(true); this.chip.kick('pop'); }
  /** 预告：灯在一和七成之间抖四下，门口那盏灯冒火花 */
  _flick(dt) {
    const S = this.S, was = this.t; this.t += dt; const step = DEAL.warn / 4, i = Math.floor(this.t / step), low = this.t % step < 0.3; if (i < 4 && low !== this.low) { this.low = low; S.light.dim(low ? 0.7 : 1); }
    if (i !== this.n && i < 4) { this.n = i; S.audio.play('duskflick', { vol: 0.5 + i * 0.15 }); const f = S.grid.front; if (f) S.fx.emit('spark', _v.set(f.x + (i % 2 ? 1 : -1) * (f.w / 2 + 0.2), 2.3, f.z), 7 + i * 2, { speed: 2.2, up: 1 }); } if (Math.ceil(DEAL.warn - was) !== Math.ceil(DEAL.warn - this.t)) this.chip.set(Math.max(1, Math.ceil(DEAL.warn - this.t)));
    if (this.t < DEAL.warn) return; this.st = 'dark'; S.run.evOn = true; this.n = B.sec; this.chip.set(B.sec); this.chip.kick('stamp'); this.dark.fall(B.sec); S.audio.play('nightdown'); S.engine.shake(0.15); S.hud.alert('dark', L(...this.D.go)); S.ui.toast(L('摄像头和激光都停了，值钱的自己在发光', 'Cameras and lasers are off. The good stuff glows'), 'gold', 3200); S.bus.emit('night:event', { id: 'blackout', on: true });
  }
  _bell() { if (this.st === 'warn') { this.st = 'off'; this.S.light.dim(1); this.chip.on(false); } else if (this.st === 'dark') this.dark.rise(); else if (this.st === 'wait') this.st = 'off'; }
  _end() { this.st = 'off'; this.chip.on(false); this.S.bus.emit('night:event', { id: 'blackout', on: false }); }
  drive(g, dt, d) { return this.dark.drive(g, dt, d); }
  vision(r, who) { return this.dark.vision(r, who); }
  dispose() { this.dark.dispose(); }
}
