// 大活五 · 金胡须（皇家博物馆）：一米六的金杆子，得横着扛，左右各伸出去八十厘米。教：横着的东西怎么过门
// 转身慢半拍，两米宽的单门要对正了才过得去：地上那条道绿了就能走，歪着撞上去“叮——”一声弹回来，巡逻都听得见，三声就拉铃。杆子头扫到瓶子瓶子倒，扫到玻璃柜玻璃碎。
// 有保安靠近，离他近的那头自己发抖，越近越急。点一下抛键原地抡一圈，身边的全扫趴下；按住是放下。铃响以后头一个扑上来的，它弯成一张弓把他弹出去。数在 tune/story.js 的 BIG.whisker
import * as THREE from 'three';
import { L } from '../../i18n.js';
import { HAZARD } from '../../data/tune.js';
import { clamp, damp, easeOutBack, h, wrapAngle } from '../../core/util.js';
import { cachedMesh, cyl, lathe } from '../../art/kit.js';
import { catPart, PART_FORM } from '../../art/goldcat.js';
import { geoOf, into } from '../../art/gpt/index.js';
import { fine, tint } from '../../art/retint.js';
import { isWall } from '../grid.js';
import { BigJob } from './base.js';
import './big.css';

const PI = Math.PI, HOLD = 0.98, OUT = 0.26, DOCK = 2.4, FAT = 1.7, KEY = 0.4, NEAR = 9; // 抱着多高、在身前多远；离车尾几米能直接装；杆子画粗一点，远处也看得见；按住多久算放下；几米内的保安会让它发抖
/** 细脚花瓶摆在哪（格坐标），只有博物馆有。摆在大厅和走廊的边上，抄近道、转弯不看两头就会带倒 */
export const VASES = { museum: [[17.1, 10.62], [14.6, 12.52], [9.7, 12.52], [18.35, 9.5], [12.75, 8.5], [14.2, 5.35]] };
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _p = { x: 0, z: 0 };

// ---------------------------------------------------------------- 模型初稿：尺寸、原点已定，样子等 GPT 的（接口写在 progress/5C.md）
/** 细脚高几：0.4 宽 0.8 高，原点在脚底正中 */
export function standGeo(k) { if (into(k, 'vase_kit', { node: 'stand' })) return; k.add(lathe([[0.19, 0], [0.2, 0.03], [0.07, 0.08], [0.045, 0.4], [0.07, 0.7], [0.17, 0.75], [0.17, 0.79]], 12, 0, { smooth: true }), '#7a2c22', 'satin'); k.add(cyl(0.175, 0.175, 0.02, 16), '#d9973a', 'brass', { y: 0.79, ao: 0 }); }
/** 青花瓶：0.34 宽 0.5 高，原点在瓶底正中 */
export function vaseGeo(k) { const v = geoOf('vase_kit', 'vase'); if (v) return void into(k, null, { geo: fine(tint(v, [['#f0cfa6', '#eef4f2', 'gloss'], ['#3334a2', '#2f62b5', 'gloss']]), 0.003) }); /* 图上的瓷是米黄的，换回白瓷青花 */ k.add(lathe([[0, 0], [0.09, 0], [0.16, 0.12], [0.17, 0.22], [0.1, 0.36], [0.06, 0.41], [0.095, 0.49], [0.07, 0.49]], 16, 0, { smooth: true }), '#eef4f2', 'gloss'); for (const [y, r] of [[0.1, 0.153], [0.24, 0.17], [0.38, 0.085]]) k.add(cyl(r, r, 0.022, 16), '#2f62b5', 'gloss', { y, ao: 0 }); }

export default class BigWhisker extends BigJob {
  static part = 'whisker'; static icon = 'arrow'; static push = false; static own = true;
  make() {
    const S = this.S, B = this, G = S.grid;
    /** st：tongue 顺着舌头出来 | lie 躺在舌头尖上 | held 扛着 | set 放在地上 | home */
    this.st = 'tongue'; this.sT = 0; this.at = new THREE.Vector3(); this.from = new THREE.Vector3(); this.liftT = 0; this.yaw = 0; this.yaw0 = 0; this.tings = 0; this.lock = 0; this.kT = -1; this.sweep = 0; this.cd = 0; this.spin = 0; this.bowK = 0; this.bowV = 0; this.buzz = 0; this.bzT = 0; this.hitT = 0; this.done = new Set(); this.ends = [{ x: 0, z: 0, v: 0 }, { x: 0, z: 0, v: 0 }]; this.n = { ting: 0, sweep: 0, down: 0, vase: 0, case: 0 };
    this.rod = catPart('whisker'); this.rod.root.scale.set(1, FAT, FAT); this.box.add(this.rod.root); const bones = []; this.rod.root.traverse((o) => { if (o.isSkinnedMesh) bones.push(...o.skeleton.bones); }); this.tipB = bones[1]; this.pegB = bones[2];
    /** 一格宽的口子：ux uz 顺着哪个方向过，t 墙半厚 */
    this.gaps = []; for (let z = 0; z < G.H; z++) for (let x = 0; x < G.W; x++) { const c = G.at(x, z), w = [G.at(x - 1, z), G.at(x + 1, z)], n = [G.at(x, z - 1), G.at(x, z + 1)], we = w.every(isWall), ns = n.every(isWall); if (!isWall(c) && c !== ' ' && we !== ns) this.gaps.push({ x: G.X(x), z: G.Z(z), ux: we ? 0 : 1, uz: we ? 1 : 0, t: (we ? w : n).includes('%') ? 0.55 : 0.35 }); }
    this.vases = []; for (const [cx, cz] of VASES[S.run.place.id] || []) { const x = G.X(S.level.map.mirrored ? G.W - 1 - cx : cx), z = G.Z(cz); _p.x = x; _p.z = z; if (G.resolve(_p, 0.24)) continue; const c = { x, z, r: 0.2, h: 1.2, on: true, tag: 'prop' }, a = cachedMesh('bigwhisker:stand', standGeo), b = cachedMesh('bigwhisker:vase', vaseGeo), g = new THREE.Group(); b.position.y = 0.8; g.add(a, b); g.position.set(x, 0, z); S.level.root.add(g); G.circles.push(c); this.vases.push({ x, z, c, g, b, t: -1, dx: 0, dz: 0 }); } if (this.vases.length) S.refreshPaths();
    const V = [], I = [], A = [[-0.62, -0.3], [0, 0.14], [0.62, -0.3], [0.62, -0.02], [0, 0.42], [-0.62, -0.02]]; for (let i = 0; i < 3; i++) { for (const [x, y] of A) V.push(x, 0, (1 - i) * 0.8 - y); for (const j of [0, 4, 5, 0, 1, 4, 1, 2, 3, 1, 3, 4]) I.push(j + i * 6); } const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); geo.setIndex(I); // 地上三道往前指的箭头，一片
    this.lane = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#7dff8a', transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide })); this.lane.position.y = 0.06; this.lane.visible = false; this.lane.name = 'big:lane'; S.scene.add(this.lane); S.warm.push(this.lane); S.rf.hide.push(this.lane);
    this.pick = S.interact.add({ x: 0, z: 0, y: 1.3, r: 1.2, pri: 0.5, kind: 'big', ic: 'up', mode: 'tap', auto: true, near: (x, z) => B._near(x, z), ready: (t) => B._ready(t), down: () => B._lift() });
  }
  hud() { this.chip = h('span.hh-chip.pips.ting', { hidden: true }, ...Array.from({ length: this.T.tings }, () => h('i')), h('b')); this.chip.title = L('磕满三下就拉铃', 'Three clangs and the bell rings'); this.S.hud.slot('mid').append(this.chip); }
  out() { this.st = 'tongue'; this.sT = 0; }
  _near(x, z) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw), dx = x - this.pos.x, dz = z - this.pos.z, u = dx * c - dz * s, v = dx * s + dz * c; return Math.hypot(Math.max(0, Math.abs(u) - 0.6), v); }
  _ready(t) {
    if (!((this.phase === 'out' && this.st === 'lie') || (this.phase === 'rest' && this.st === 'set'))) return 0; t.x = this.pos.x; t.z = this.pos.z; t.val = 0; t.busy = false; t.verb = L('横着扛起来', 'Carry it sideways'); t.touch = L('扛起', 'Lift'); t.sub = L('过窄门要对正', 'Line up for narrow doors'); if (!this.S.player.held) return 1; t.busy = true; t.sub = L('先把手空出来', 'Empty your hands first'); return 2;
  }

  // ---------------------------------------------------------------- 扛着走
  _lift() { const S = this.S; if (S.player.held) return; S.cancelBusy(); this.from.copy(this.at); this.yaw0 = this.yaw; this.liftT = 1; this.st = 'held'; this.kT = -1; this.shut = S.input.btn('throw').down; S.audio.play('whiskup'); this.hands({ pose: 'two', heft: 0 }); this._ends(0); if (!this.told) { this.told = true; S.ui.toast(L('杆子比门窄一点点：对正了再过', 'The rod barely fits a door. Line up first'), 'gold', 3200); } }
  move(dt, mx, mz) {
    const S = this.S, P = S.player, T = this.T, m = P.busy?.lock || this.lock > 0 || this.sweep > 0 ? 0 : Math.min(1, Math.hypot(mx, mz)), y0 = P.yaw, want = m > 0.05 ? wrapAngle(Math.atan2(mx, mz) - y0) : 0, slow = 0.5 + 0.5 * Math.max(0, Math.cos(want)); // 身子还没转过来，脚下就慢
    const vx = P.vx, vz = P.vz; this.stroll(dt, m ? mx * slow : 0, m ? mz * slow : 0, T.v, 0.42); if (this.lock > 0) { const f = Math.exp(-3.5 * dt); P.pos.x += (vx * f - P.vx) * dt; P.pos.z += (vz * f - P.vz) * dt; P.vx = vx * f; P.vz = vz * f; S.grid.resolve(P.pos, 0.42); } // 弹开的那一下自己滑出去
    const w = (T.turn * PI) / 180; P.yaw = this.sweep > 0 || P.busy?.yaw !== undefined ? P.yaw : wrapAngle(y0 + clamp(want, -w * dt, w * dt)); P.turn = wrapAngle(P.yaw - y0) / Math.max(dt, 1e-3);
    this.rub = !this._gate(dt, mx, mz, m); if (this.rub && !(this.sweep > 0)) this._walls(dt); this._ends(dt); this._knock(); return Math.hypot(P.vx, P.vz);
  }
  /** 杆子和口子差几弧度：0 = 正好横在门里 */
  _off(g, yaw) { let a = wrapAngle(yaw - Math.atan2(g.ux, g.uz)); if (a > PI / 2) a -= PI; else if (a < -PI / 2) a += PI; return a; }
  /** 过一格宽的口子：对正了把人往中间带，歪着就弹回来。返回真 = 在口子里，墙不用再管 */
  _gate(dt, mx, mz, m) {
    const S = this.S, P = S.player, p = P.pos, fit = (this.T.fit * PI) / 180; let g = null, gd = 9; for (const q of this.gaps) { const d = Math.hypot(p.x - q.x, p.z - q.z); if (d < gd) { gd = d; g = q; } } this.lineup = gd < 5 ? g : null; if (!g || gd > 2.2) return false;
    const al = (p.x - g.x) * g.ux + (p.z - g.z) * g.uz, la = (p.x - g.x) * g.uz - (p.z - g.z) * g.ux, a = this._off(g, P.yaw), sd = Math.sign(al) || 1, d = Math.abs(al) - g.t, go = (P.vx * g.ux + P.vz * g.uz) * -sd, push = (mx * g.ux + mz * g.uz) * -sd; if (d > 0.75 || Math.abs(la) > 0.95) return false;
    const ok = Math.abs(a) <= fit * (this.inGap === g ? 1.6 : 1); if (d > 0.04 && !ok) { this.inGap = null; if (d < 0.3 && (go > 0.5 || (push > 0.4 && d < 0.12)) && this.lock <= 0) this._ting(g, sd); return d < 0.42 && Math.abs(la) < 0.5; } // 歪着往里闯
    if (d > 0.3 && !(push > 0.2)) return false; this.inGap = g; const k = 1 - Math.exp(-(d > 0.04 ? 9 : 16) * dt); p.x -= la * g.uz * k; p.z += la * g.ux * k; if (d < 0.04) { const l2 = (p.x - g.x) * g.uz - (p.z - g.z) * g.ux, over = l2 - clamp(l2, -0.18, 0.18); p.x -= over * g.uz; p.z += over * g.ux; const lim = clamp(a, -fit, fit); P.yaw = wrapAngle(P.yaw - (a - lim) - lim * k * 0.6); } return true;
  }
  _ting(g, sd) {
    const S = this.S, P = S.player; this.n.ting++; this.lock = 0.3; P.vx = g.ux * sd * 4.4; P.vz = g.uz * sd * 4.4; this.bowV += 9; S.audio.play('whiskting'); S.engine.shake(0.3); S.hitStop(0.05); this._end(P.yaw, 1, _a); S.fx.emit('spark', _a, 9, { speed: 3, up: 2 }); this._end(P.yaw, -1, _a); S.fx.emit('spark', _a, 9, { speed: 3, up: 2 }); S.noise(2, L('叮！', 'Ting!'), P.pos, 'ting');
    if (this.rung) return; const n = ++this.tings, i = this.chip.children[Math.min(n, this.T.tings) - 1]; i.classList.add('x'); S.hud.kick(this.chip, 'no'); if (n >= this.T.tings) this.bell('ting'); else S.floatP(n < 2 ? L('歪了，退一步对正', 'Crooked. Step back, line up') : L('再磕一下就拉铃了', 'One more and the bell goes'), 'bad', 1.15);
  }
  /** 杆子头在哪：e = 1 尖、-1 根 */
  _end(yaw, e, out) { const s = Math.sin(yaw), c = Math.cos(yaw), P = this.S.player.pos, r = this.T.half * e; return out.set(P.x + s * OUT + c * r, HOLD, P.z + c * OUT - s * r); }
  /** 两头碰墙：把人往回顶，杆子不穿墙。只蹭着一头就往空的那头让，拐角一带就过 */
  _walls(dt) {
    const S = this.S, P = S.player, G = S.grid; let side = 0; for (let i = 0; i < 2; i++) for (const e of [1, -1]) { this._end(P.yaw, e, _a); _p.x = _a.x; _p.z = _a.z; if (!G.resolve(_p, 0.06, { circles: false, y: 0.9 })) continue; if (!i) side += e; P.pos.x += clamp(_p.x - _a.x, -0.12, 0.12); P.pos.z += clamp(_p.z - _a.z, -0.12, 0.12); }
    if (side) { const k = -side * 2.4 * dt; P.pos.x += Math.cos(P.yaw) * k; P.pos.z -= Math.sin(P.yaw) * k; if (P.speed > 1 && (this.rubT = (this.rubT || 0) - dt) <= 0) { this.rubT = 0.16; this._end(P.yaw, side, _a); S.fx.emit('spark', _a, 2, { speed: 1.6, up: 1.2 }); } } G.resolve(P.pos, 0.4);
  }
  /** 两头这一刻扫得多快 */
  _ends(dt) { for (const [i, e] of [1, -1].entries()) { const q = this.ends[i]; this._end(this.S.player.yaw + this.spin, e, _a); q.v = dt > 0 ? Math.hypot(_a.x - q.x, _a.z - q.z) / dt : 0; q.x = _a.x; q.z = _a.z; } }
  /** 扫倒瓶子、扫碎玻璃柜 */
  _knock() {
    const S = this.S, P = S.player.pos; for (const q of this.vases) { if (q.t >= 0) continue; const d = this._dist(q.x, q.z), w = this.ends.some((e) => e.v > 1.1); if ((d < 0.27 && w) || (Math.hypot(q.x - P.x, q.z - P.z) < 0.66 && S.player.speed > 1.4)) this._break(q); }
    for (const c of S.level.cases) if (!c.done && this._dist(c.x, c.z) < 0.62 && this.ends.some((e) => e.v > 1.1 && Math.hypot(e.x - c.x, e.z - c.z) < 1.3)) { if (!S.crack.smashNear(c.x, c.z, 0.2, { how: 'whisker' })) continue; this.n.case++; S.noise(HAZARD.smash, L('扫碎了玻璃柜', 'Swept the glass off'), _a.set(c.x, 0, c.z), 'glass'); this.bell('case'); }
  }
  /** (x, z) 离整根杆子多远 */
  _dist(x, z) { const [a, b] = this.ends, dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(a.x + dx * t - x, a.z + dz * t - z); }
  _break(q) { const S = this.S, P = S.player.pos, l = Math.hypot(q.x - P.x, q.z - P.z) || 1; q.t = 0; q.dx = (q.x - P.x) / l; q.dz = (q.z - P.z) / l; q.c.on = false; this.n.vase++; S.refreshPaths(); S.audio.play('whiskhit', { vol: 0.5, rate: 1.3 }); }
  _vases(dt) {
    for (const q of this.vases) { if (q.t < 0 || q.t > 9) continue; const old = q.t; q.t += dt; const u = Math.min(1, q.t / 0.34), a = (u * u * PI) / 2; q.g.rotation.set(q.dz * a, 0, -q.dx * a); if (old < 0.34 && q.t >= 0.34) { const S = this.S; q.b.visible = false; _a.set(q.x + q.dx * 0.95, 0.2, q.z + q.dz * 0.95); S.fx.emit('glass', _a, 18, { speed: 3.2, up: 2.4 }); S.audio.play('vasebreak'); S.engine.shake(0.15); S.noise(2, L('瓶子倒了', 'There goes a vase'), _a, 'vase'); q.t = 10; } }
  }

  // ---------------------------------------------------------------- 抡一圈、放下
  /** 抛键：点一下抡一圈，按住放下 */
  _key(dt) { const b = this.S.input.btn('throw'); if (this.shut) { if (!b.down) this.shut = false; return; } if (b.pressed) this.kT = 0; if (this.kT < 0) return; if (b.down) { this.kT += dt; if (this.kT >= KEY) { this.kT = -1; this.drop('put'); } return; } this.kT = -1; this._sweep(); }
  _sweep() { const S = this.S, P = S.player; if (this.sweep > 0 || this.lock > 0 || P.busy?.lock) return; if (this.cd > 0) { S.audio.play('deny', { vol: 0.4 }); return; } this.n.sweep++; this.sweep = this.T.sweep.t; this.cd = this.T.sweep.cd; this.done.clear(); P.vx = P.vz = 0; S.audio.play('whisksweep'); P.act('throw', 0.3); }
  _sweepT(dt) {
    const S = this.S, P = S.player, T = this.T.sweep; this.sweep = Math.max(0, this.sweep - dt); this.spin = -(1 - this.sweep / T.t) * 2 * PI; if (!this.sweep) this.spin = 0; P.ch.root.rotation.y = P.yaw + this.spin; this._ends(dt); this._knock();
    for (const e of this.ends) { _p.x = e.x; _p.z = e.z; if (S.grid.resolve(_p, 0.05, { circles: false, y: 0.9 }) > 0.2) { this.sweep = 0; this.spin = 0; this.lock = 0.5; this.bowV += 8; S.audio.play('whiskting', { rate: 0.7 }); S.engine.shake(0.3); S.fx.emit('spark', _a.set(e.x, HOLD, e.z), 10, { speed: 3, up: 2 }); S.floatP(L('卡墙上了', 'Stuck on the wall'), 'bad', 1.1); return; } }
    for (const g of S.guards.list) if (!this.done.has(g) && !(g.stun > 0) && g.state !== 'gone' && Math.hypot(g.x - P.pos.x, g.z - P.pos.z) < T.r + 0.3) {
      this.done.add(g); const l = Math.hypot(g.x - P.pos.x, g.z - P.pos.z) || 1, dx = (g.x - P.pos.x) / l, dz = (g.z - P.pos.z) / l; S.guards.down(g, T.stun, 'ram', dx * 3.4, dz * 3.4, 2.8); this.n.down++; S.audio.play('whiskhit'); S.engine.shake(0.25); S.hitStop(0.05); S.fx.emit('star', _a.set(g.x, 1.2, g.z), 10, { speed: 3, up: 3 }); S.ui.floatAt(_b.set(g.x, 2.3, g.z), S.camera, L('扫趴下！', 'Swept!'), 'good', 1.25);
      if (this.rung) continue; g.calm = true; if (S.guards.list.some((o) => o !== g && !(o.stun > 0) && o.state !== 'gone' && o.state !== 'sleep' && Math.hypot(o.x - g.x, o.z - g.z) < 8 && S.grid.los(o.x, o.z, g.x, g.z, 0.05))) this.bell('seen'); // 没人看见就不响
    }
  }
  act() { if (this.tail() < DOCK) { this.home(); return; } this._sweep(); }
  keys() { const cd = this.cd > 0; return { action: this.tail() < DOCK ? [L('装上车', 'Load It'), 'tab_van'] : [L('抡一圈', 'Sweep'), 'combo', cd], throw: [L('按住放下', 'Hold: Drop'), 'gloves'] }; } // 两颗都写“抡”会挤出圈外，也看不出哪颗是放下；点一下照样抡，下面那句提示里有
  hint() { return L('点 {throw} 抡一圈，按住放下', 'Tap {throw} to sweep, hold to drop'); }
  lay(how) { const S = this.S, P = S.player; this.st = 'set'; this.sweep = 0; this.spin = 0; this.lock = 0; this.from.copy(this.at); this.yaw0 = this.yaw; this.liftT = 1; this.pos.set(P.pos.x + Math.sin(P.yaw) * OUT, 0, P.pos.z + Math.cos(P.yaw) * OUT); this.yaw = P.yaw; S.audio.play('whiskting', { vol: how === 'put' ? 0.25 : 0.5, rate: 1.25 }); }
  /** 头一个扑上来的：弯成弓，把他弹出去四米 */
  hit(g) {
    if (!this.shield || this.st !== 'held') return false; this.shield = 0; const S = this.S, P = S.player, l = Math.hypot(g.x - P.pos.x, g.z - P.pos.z) || 1, dx = (g.x - P.pos.x) / l, dz = (g.z - P.pos.z) / l, v = this.T.bow * 1.68; this.bowK = 1; this.bowV = 0; S.guards.down(g, 3, 'ram', dx * v, dz * v, 3.4); P.inv = Math.max(P.inv, 1.3); P.vx -= dx * 2; P.vz -= dz * 2;
    S.audio.play('whiskbow'); S.engine.shake(0.45); S.hitStop(0.1); S.fx.emit('star', _a.set(g.x, 1.2, g.z), 18, { speed: 4, up: 3 }); S.ui.floatAt(_b.set(g.x, 2.4, g.z), S.camera, L('嘣——！', 'BOING!'), 'good', 1.6); return true;
  }

  // ---------------------------------------------------------------- 每帧
  tick(dt) {
    const S = this.S, P = S.player; this.liftT = Math.max(0, this.liftT - dt * 4.5); this.lock = Math.max(0, this.lock - dt); this.cd = Math.max(0, this.cd - dt); this._vases(dt);
    if (this.st === 'tongue') { const k = Math.min(1, (this.sT += dt / 0.6)); this._slide(k * k * (3 - 2 * k)); if (k >= 1) { this.st = 'lie'; S.audio.play('whiskup', { vol: 0.6 }); S.fx.emit('star', this.at, 8, { speed: 1.6, up: 1.6 }); } }
    else if (this.st === 'held') { this._key(dt); if (this.st !== 'held') return; if (this.sweep > 0) this._sweepT(dt); const y = P.yaw + this.spin, k = this.liftT * this.liftT; _a.set(P.pos.x + Math.sin(y) * OUT, HOLD + Math.sin(S.t * 10) * 0.018 * Math.min(1, P.speed / 2), P.pos.z + Math.cos(y) * OUT); this.at.lerpVectors(_a, this.from, k); this.at.y += Math.sin(this.liftT * PI) * 0.25; this.yaw = y + wrapAngle(this.yaw0 - y) * k; this.pos.set(P.pos.x, 0, P.pos.z); }
    else if (this.st === 'set') { const k = this.liftT * this.liftT; _a.set(this.pos.x, 0.12, this.pos.z); this.at.lerpVectors(_a, this.from, k); }
    this._feel(dt); this._place(); this._lane(); const on = this.phase === 'move' && !this.rung; if (this.chip.hidden === on) this.chip.hidden = !on;
  }
  /** 弓的回弹；离保安近的那头发抖 */
  _feel(dt) {
    const S = this.S, n = Math.min(4, Math.ceil(dt / 0.012)); for (let i = 0; i < n; i++) { const e = dt / n; this.bowV += (-this.bowK * 420 - this.bowV * 9) * e; this.bowK = clamp(this.bowK + this.bowV * e, -0.7, 1); } this.rod.bow(this.bowK * 0.8); let near = null, nd = NEAR; const P = S.player.pos; for (const g of S.guards.list) { if (g.stun > 0 || g.state === 'sleep' || g.state === 'gone') continue; const d = Math.hypot(g.x - P.x, g.z - P.z); if (d < nd) { nd = d; near = g; } }
    const k = near && this.st === 'held' && !(this.sweep > 0) ? 1 - nd / NEAR : 0; this.buzz = damp(this.buzz, k, 8, dt); const z = Math.sin(S.t * 74) * (0.12 + 0.3 * this.buzz) * (this.buzz > 0.03 ? 1 : 0); let e = 1; if (near) { const y = S.player.yaw; e = (near.x - P.x) * Math.cos(y) - (near.z - P.z) * Math.sin(y) >= 0 ? 1 : -1; }
    if (this.tipB) { this.tipB.rotation.z = e > 0 ? z : 0; this.pegB.rotation.z = e < 0 ? z : 0; } if (k > 0 && (this.bzT -= dt) <= 0) { this.bzT = 0.14 + (nd / NEAR) * 0.75; S.audio.play('whisknear', { vol: 0.35 + k * 0.65, rate: 0.9 + k * 0.5 }); if (k > 0.45) { this._end(S.player.yaw, e, _b); S.fx.emit('spark', _b, 1, { speed: 0.8, up: 0.8 }); } }
  }
  /** 地上那条道：最近的窄门前面，对正了是绿的 */
  _lane() {
    const g = this.st === 'held' && this.phase === 'move' ? this.lineup : null, l = this.lane, on = !!g && this.S.van.zone(this.pos.x, this.pos.z) === null; if (l.visible !== on) l.visible = on; if (!on) return; const S = this.S, P = S.player, sd = Math.sign((P.pos.x - g.x) * g.ux + (P.pos.z - g.z) * g.uz) || 1, ok = Math.abs(this._off(g, P.yaw)) <= (this.T.fit * PI) / 180;
    l.position.set(g.x + g.ux * sd * (g.t + 0.75), 0.06, g.z + g.uz * sd * (g.t + 0.75)); l.rotation.y = Math.atan2(-g.ux * sd, -g.uz * sd) + PI; l.material.color.set(ok ? '#6dff86' : '#ffb03a'); l.material.opacity = 0.5 + 0.22 * Math.sin(S.t * 7);
  }
  _slide(k) { const q = this.spot; this.door.along(0.2 + 0.76 * k, _b); const s = 0.6 + 0.4 * easeOutBack(k); this.at.set(q.x + q.dx * _b.z, _b.y + 0.1, q.z + q.dz * _b.z); this.size = s; this.yaw = q.yaw; this.pos.set(this.at.x, 0, this.at.z); }
  pose() { this._slide(0); this._place(); }
  _place() { this.box.position.copy(this.at); this.box.rotation.set(0, this.yaw, 0); this.box.scale.setScalar(this.st === 'tongue' ? this.size : 1); }
  home() { if (this.phase === 'home') return; this.st = 'home'; this.lane.visible = false; this.rod.bow(0); if (this.tipB) this.tipB.rotation.z = this.pegB.rotation.z = 0; super.home(); this.chip.hidden = true; }
  roof() { const R = PART_FORM.whisker.roof; this.box.scale.setScalar(1); this.rod.root.position.set(0, R.y, 0); this.rod.root.rotation.set(0, R.ry || 0, 0); }
  dispose() { super.dispose(); this.rod?.dispose(); this.chip?.remove(); this.lane?.material.dispose(); }
}
