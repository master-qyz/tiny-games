// 突发 · 喷淋：安静时间走到五成半，或者铃一响（哪个先到算哪个），天花板先滴三秒水，然后喷二十秒。
// 地滑：你松手还滑三米，金塔更晃；推车最高速多两成半、照样起得快，可是刹不住；保安扑空、急拐弯时三成半会自己摔一跤；摄像头起雾，只看得见一半远。
// 赚钱的机会就在这二十秒：大件推起来飞快，巡逻、摄像头都顾不上你。数在 tune/kit.js 的 DEAL.sprinkler，文案在 data/deals.js 的 EVENTS.sprinkler。
// 地上的水洼借 puddles.js，雨丝一个 InstancedMesh；地砖调亮靠改粗糙度，停了三秒晾干。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { DEAL } from '../../../data/tune/kit.js';
import { EVENTS } from '../../../data/deals.js';
import { makeRng, wrapAngle } from '../../../core/util.js';
import { puddlesOf } from '../../puddles.js';

const K = { fog: 0.5, ...DEAL.sprinkler }; // 摄像头还剩几成视野
const LINES = 96, BOX = 9, TOP = 3.3, FALL = 0.34, GLOSS = 0.2, DRY = 3; // 雨丝几根、罩住身边几米、从多高落下、落多久；地砖粗糙度压到几成；几秒晾干
const SHARP = 1.15, CD = 1.4, FAST = 2.4; // 拐弯多急（弧度）、同一个人隔几秒才再掷一次、跑多快才会滑
const _m = new THREE.Matrix4(), _v = new THREE.Vector3(), OUT = new Set(['patrol', 'sleep', 'nap', 'stun', 'pin', 'gone', 'enter']);

/** 一根雨丝：竖着的细长片，两片交叉，从哪边看都有 */
function lineGeo() {
  const a = new THREE.PlaneGeometry(0.03, 0.8), P = []; for (const r of [0, Math.PI / 2]) { const g = a.clone().rotateY(r), p = g.attributes.position, I = g.index.array; for (const i of I) P.push(p.getX(i), p.getY(i), p.getZ(i)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); return g;
}

export default class Sprinkler {
  static order = 700;
  constructor(S) {
    this.S = S; this.D = EVENTS.sprinkler; this.st = 'wait'; this.t = 0; this.left = 0; this.hold = 0; this.wet = 0; this.tick = -1; this.rng = makeRng((S.run.seed ^ 0x3a17) >>> 0); this.cd = new Map(); this.fast = new Map(); this.gl = { m: K.glide, brake: 1 }; this.n = { slips: 0, puddles: 0 }; S.run.evOn = false; // 真喷了水才算有过这回事，头版才登（settle 读它）
    S.bus.on('alarm', () => { if (this.st === 'wait') this._warn(); }); S.bus.on('cut', () => { this.hold = 4; }); // 断路正在演：等它演完
  }
  build() {
    const S = this.S, G = S.grid; this.W = puddlesOf(S); this.floor = Object.entries(S.level.floor.mats).filter(([k]) => k !== ',').map(([, m]) => [m, m.roughness]);
    const m = (this.rain = new THREE.InstancedMesh(lineGeo(), new THREE.MeshBasicMaterial({ color: '#cfeefb', transparent: true, opacity: 0.62, depthWrite: false }), LINES)); m.name = 'rain:in'; m.frustumCulled = false; m.visible = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); S.scene.add(m); S.warm.push(m);
    this.drops = Array.from({ length: LINES }, (_, i) => ({ x: 0, z: 0, t: -i / LINES })); this.spots = []; // 屋里能积水的格子
    for (let z = 0; z < G.H; z++) for (let x = 0; x < G.W; x++) { const X = G.X(x), Z = G.Z(z), c = G.at(x, z); if (c !== ' ' && c !== '#' && !G.isYard(X, Z) && !G.resolve({ x: X, y: 0, z: Z }, 0.3)) this.spots.push([X, Z]); }
  }
  hud() { this.chip = this.S.hud.chip({ icon: this.D.ic, at: 'tl' }); this.chip.on(false); }
  _in(x, z) { const c = this.S.grid.floorAt(x, z); return c !== ' ' && c !== undefined && c !== ','; }

  update(dt) {
    const S = this.S; this.hold = Math.max(0, this.hold - dt); this.W.update(dt);
    if (this.st === 'wait') { if (S.phase === 'play' && !S.alarm && this.hold <= 0 && S.time <= S.run.time * (1 - K.at) && S.time > 1) this._warn(); return; }
    if (this.st === 'warn') this._drip(dt); else if (this.st === 'on') this._pour(dt);
    if (this.st === 'on' || this.wet > 0) { this.wet = this.st === 'on' ? Math.min(1, this.wet + dt * 1.5) : Math.max(0, this.wet - dt / DRY); this._gloss(); }
    this._rain(dt);
  }

  // ---------------------------------------------------------------- 三秒预告：滴水
  _warn() { const S = this.S; this.st = 'warn'; this.t = 0; this.tick = DEAL.warn; this.beat = 0; S.hud.radio(L(...this.D.warn), DEAL.warn); this.chip.set(DEAL.warn); this.chip.on(true); this.chip.kick('pop'); S.bus.emit('night:event', { id: 'sprinkler', on: false, warn: true }); }
  _drip(dt) {
    const S = this.S; this.t += dt; if (this.hold > 0) this.t = Math.min(this.t, DEAL.warn - 0.05); // 卷闸正砸下来：预告等一等
    if ((this.beat -= dt) <= 0) { this.beat = 0.34 - this.t * 0.07; const [x, z] = this._spot(6); S.fx.emit('water', _v.set(x, 2.7, z), 2, { speed: 0.15, up: -1, spread: 0.1, life: 0.7 }); S.fx.emit('water', _v.set(x, 0.08, z), 3, { speed: 1, up: 1.4, size: 0.07 }); this._pool(x, z, 0.3 + this.t * 0.08); S.audio.play('rl_bubble', { vol: 0.35 + this.t * 0.12, rate: 1.3 + this.rng() * 0.5 }); }
    const n = Math.max(1, Math.ceil(DEAL.warn - this.t)); if (n !== this.tick) { this.tick = n; this.chip.set(n); } if (this.t >= DEAL.warn) this._open();
  }
  /** 身边 r 米里随便一处屋里的地 */
  _spot(r) {
    const P = this.S.player.pos, near = this.spots.filter(([x, z]) => Math.hypot(x - P.x, z - P.z) < r), A = near.length ? near : this.spots; if (!A.length) return [P.x, P.z];
    const [x, z] = A[Math.floor(this.rng() * A.length)]; return [x + (this.rng() - 0.5) * 1.2, z + (this.rng() - 0.5) * 1.2];
  }
  _pool(x, z, r) { if (!this._in(x, z) || !this._in(x + r, z) || !this._in(x - r, z) || !this._in(x, z + r) || !this._in(x, z - r) || this.S.grid.resolve(_v.set(x, 0, z), r * 0.7)) return; this.n.puddles++; this.W.add(x, z, r, 'water', DEAL.warn + K.sec + DRY - this.t); }

  // ---------------------------------------------------------------- 喷二十秒
  _open() {
    const S = this.S; S.run.evOn = true; this.st = 'on'; this.t = 0; this.left = K.sec; this.tick = K.sec; this.beat = 0; this.chip.set(K.sec); this.chip.kick('stamp'); this.rain.visible = true;
    S.mult.set('grip', 'rain', K.brake); S.mult.set('sway', 'rain', K.sway);
    for (let i = 0; i < 14 && this.spots.length; i++) { const [x, z] = this.spots[Math.floor(this.rng() * this.spots.length)]; this._pool(x + (this.rng() - 0.5), z + (this.rng() - 0.5), 0.5 + this.rng() * 0.45); }
    S.audio.play('rl_splash', { rate: 0.8 }); S.engine.shake(0.18); S.hud.alert('dark', L(...this.D.go)); S.ui.toast(L('推车飞快，就是刹不住。摄像头起雾，看不清你', 'Carts fly but won\'t stop. Cameras are fogged up'), 'gold', 3400); S.bus.emit('night:event', { id: 'sprinkler', on: true });
  }
  _pour(dt) {
    const S = this.S, P = S.player; this.t += dt; if (S.phase !== 'play') { S.audio.loop('pt_rain', 0); return; }
    if ((this.left -= dt) <= 0) return this._stop(); const n = Math.ceil(this.left); if (n !== this.tick) { this.tick = n; this.chip.set(n); if (n <= 3) S.audio.play('tick', { vol: 0.5 }); }
    const on = this._in(P.pos.x, P.pos.z); S.audio.loop('pt_rain', on ? 1 : 0.45); if (!P.glide) P.glide = this.gl; // 穿着滑轮鞋的本来就滑得更远，不叠
    this._carts(dt); this._guards(dt);
    if (on && P.speed > 2 && (this.beat -= dt) <= 0) { this.beat = 0.16; S.fx.emit('water', _v.set(P.pos.x, 0.06, P.pos.z), 3, { speed: 1.4, up: 1.6, size: 0.08 }); }
  }
  /** 推车：最高速多两成半；抓地差了起步也会慢，这里补回来——只让它刹不住，不让它推不动 */
  _carts(dt) {
    const S = this.S, h = S.player.held, js = S.run.stats.jackSpeed; for (const p of S.heavy.list) if (!this.fast.has(p)) { this.fast.set(p, p.v); p.v *= K.vmax; }
    if (!h?.p || h.v < 0) return; const m = S.input.move, mag = Math.min(1, Math.hypot(m.x, m.y)); if (mag < 0.15) return;
    const d = Math.abs(wrapAngle(Math.atan2(m.x, -m.y) - h.yaw)), top = h.p.v * js * S.player.slow * mag * Math.max(0.12, Math.cos(d)); if (d < 1.2 && h.v < top) h.v = Math.min(top, h.v + 2.9 * js * (1 - K.brake) * Math.cos(d) * dt);
  }
  /** 追着的拐弯太急：掷一次 */
  _guards(dt) {
    const S = this.S; for (const g of S.guards.list) {
      const c = (this.cd.get(g) || 0) - dt; this.cd.set(g, c); if (c > 0 || OUT.has(g.state) || g.y > 0 || !this._in(g.x, g.z)) continue; const v = Math.hypot(g.vx, g.vz); if (v < FAST) continue;
      if (Math.abs(wrapAngle(Math.atan2(g.tx - g.x, g.tz - g.z) - Math.atan2(g.vx, g.vz))) > SHARP && Math.hypot(g.tx - g.x, g.tz - g.z) > 0.5) { this.cd.set(g, CD); if (this.rng() < K.slip) this._slip(g); }
    }
  }
  /** 扑空那一下：掷一次 */
  guard(g, what) { if (what !== 'miss' || this.st !== 'on' || !this._in(g.x, g.z)) return; this.cd.set(g, CD); if (this.rng() < K.slip) this._slip(g); }
  _slip(g) {
    const S = this.S; this.n.slips++; S.guards.down(g, K.fall / (g.kind === 'swat' ? 0.6 : 1), 'slip', g.vx * 1.15, g.vz * 1.15, 2.4); S.audio.play('rl_slip', { vol: 0.9 }); S.audio.play('rl_splash', { vol: 0.6, rate: 1.2 });
    S.fx.emit('water', _v.set(g.x, 0.15, g.z), 14, { speed: 2.6, up: 3 }); S.fx.emit('star', _v.set(g.x, 1.3, g.z), 6, { speed: 2, up: 2 }); S.ui.floatAt(_v.set(g.x, 2.3, g.z), S.camera, L('哧溜——', 'Whoops!'), 'good', 1.2);
  }
  vision(r, who) { return this.st === 'on' && (who === 'cam' || who?.kind === 'cam') ? r * K.fog : r; }

  // ---------------------------------------------------------------- 画面
  _rain(dt) {
    const m = this.rain; if (!m.visible) return; const on = this.st === 'on', P = this.S.player.pos; let n = 0;
    for (const d of this.drops) {
      d.t += dt / FALL; if (d.t >= 1) { if (on) { d.t -= Math.floor(d.t); d.x = P.x + (this.rng() - 0.5) * 2 * BOX; d.z = P.z + (this.rng() - 0.5) * 2 * BOX; d.in = this._in(d.x, d.z); } else d.in = false; } if (d.t < 0 || !d.in) continue;
      m.setMatrixAt(n++, _m.makeTranslation(d.x, TOP * (1 - d.t), d.z));
    }
    m.count = n; m.instanceMatrix.needsUpdate = true; if (!on && !n) m.visible = false;
  }
  _gloss() { const k = 1 - (1 - GLOSS) * this.wet; for (const [m, r] of this.floor) m.roughness = r * k; }
  _stop() {
    const S = this.S; this._off(); this.chip.on(false); this.left = 0; S.audio.play('rl_bubble', { vol: 0.5, rate: 0.7 }); S.hud.radio(L('水停了', 'The water stopped'), 2); S.bus.emit('night:event', { id: 'sprinkler', on: false });
  }
  /** 手感全部还原。地还亮着，三秒晾干 */
  _off() {
    if (this.st !== 'on') return; const S = this.S; this.st = 'off'; S.mult.clear('grip', 'rain'); S.mult.clear('sway', 'rain'); if (S.player.glide === this.gl) S.player.glide = null; for (const [p, v] of this.fast) p.v = v; this.fast.clear(); S.audio.loop('pt_rain', 0);
  }
  leave() { if (this.st === 'on') this._off(); this.st = 'off'; }
  dispose() { this.S.audio.loop('pt_rain', 0); }
}
