// 吞金港的吊车：选号码 → 吊臂转过去 → 挂钩 → 吊过来 → 放下 → 箱门弹开。只管规则和位置，样子在 portView.js。没有默认导出，不会被当成插件。
//   选箱（on）：占住人（P.busy.lock），推摇杆换箱，动作键吊，抛键、往后一拉或被保安看见就退出。
//   一趟（st）：idle → swing 2.5 → hook 0.8 → carry 4.2 → land 1.5 → idle，共 9 秒，数在 tune 的 CRANE.time。人确定以后随便走；响铃也照吊完。
//   落箱区只有一块：第二只来之前，上一只空箱往西滑一个箱位；第三只来之前，第二只滑过去，第一只先跳起来骑到它背上，所以永远最多两块碰撞盒。
import * as THREE from 'three';
import { faceValue } from '../../../data/loot.js';
import { L } from '../../../i18n.js';
import { CARGO, SAY, mouthOf } from '../../../data/special.js';
import { CRANE } from '../../../data/tune.js';
import { haptics } from '../../../core/haptics.js';
import { clamp, damp, lerp, money, smooth } from '../../../core/util.js';
import { say, sound } from './kit.js';

const C = CRANE, T = C.time, SAID = SAY.port, _a = new THREE.Vector3(), _b = new THREE.Vector3();
/** 箱子半长、半宽、高；吊着走的时候箱底离地多高（从别的箱子头上过）；吊钩收起来时的高度；往西滑多远 */
export const HW = 2.45, HD = 1.15, TALL = 2.3, FLY = 2.75, SLING = 0.86, HIGH = 6.0, SHIFT = 5.05;
const ORDER = ['swing', 'hook', 'carry', 'land'], ZOOM = 1.62, NUDGE = 0.4, POUR = 0.03; // 选箱时镜头拉远几倍、人离箱边多近算挡着、货隔几秒蹦出来一件

export class Crane {
  /** M：port.js 的插件；at 操作台；drop 落箱区；park 吊臂平时停在哪（x, z） */
  constructor(M, at, drop, park) {
    this.M = M; this.S = M.S; this.at = at; this.drop = drop; this.park = park; this.on = false; this.sel = 0; this.rep = 0; this.back = 0; this.st = 'idle'; this.t = 0; this.left = C.lifts; this.cur = null; this.done = [];
    this.x = this.x0 = park.x; this.z = this.z0 = park.z; this.y = HIGH; this.rest = 0; this.pour = null; this.sl = null; this.lit = 0; const G = this.S.grid, box = (x, tag) => G.solidBox(x - HW, drop.z - HD, x + HW, drop.z + HD, { tag, h: TALL, on: false }); this.solid = [box(drop.x, 'cbox'), box(drop.x - SHIFT, 'cbox')]; // 碰撞盒先造好，用到再打开
  }
  get busy() { return this.st !== 'idle'; }
  /** 离落地还有几秒；没在吊 = Infinity */
  get eta() { const i = ORDER.indexOf(this.st); if (i < 0) return Infinity; let s = -this.t; for (let k = i; k < ORDER.length; k++) s += T[ORDER[k]]; return s; }
  get warn() { return this.eta <= C.warn; }

  // ---------------------------------------------------------------- 选箱
  can(c) { return c?.st === 'yard'; }
  enter() {
    const S = this.S, P = S.player; if (this.on || this.busy || this.left <= 0 || P.held || S.carry.toss.on) return false;
    this.on = true; this.rep = 0.3; this.back = 0; this.hot = true; if (!this.can(this.M.list[this.sel])) this.sel = this.M.list.findIndex((c) => this.can(c)); P.busy = this.mine = { lock: true, cancel: () => this._off(), yaw: 0, action: 'pick' }; S.audio.play('open', { vol: 0.6 }); S.mult.set('cam', 'crane', ZOOM); S.bus.emit('port:desk', { on: true }); return true;
  }
  /** 退出选箱：按抛键、往后拉、被看见、被抓 */
  exit(quiet) { if (!this.on) return; const P = this.S.player; this._off(); if (P.busy === this.mine) P.busy = null; if (!quiet) this.S.audio.play('close', { vol: 0.5 }); }
  _off() { if (!this.on) return; this.on = false; this.S.mult.clear('cam', 'crane'); this.S.cam.lx = this.S.cam.lz = 0; this.S.bus.emit('port:desk', { on: false }); }
  /** 往一个方向挪：同一排（列）里有箱子的下一格；那边空了就换一排（列）找最近的 */
  move(dx, dy) {
    const L6 = this.M.list, c0 = this.sel % 3, r0 = (this.sel / 3) | 0; let to = -1, bs = 1e9;
    for (const q of L6) { if (!this.can(q) || q.i === this.sel) continue; const c = q.i % 3, r = (q.i / 3) | 0, f = dx ? (c - c0) * dx : (r - r0) * dy; if (f <= 0) continue; const s = f + (dx ? Math.abs(r - r0) : Math.abs(c - c0)) * 2.5; if (s < bs) { bs = s; to = q.i; } }
    if (to < 0) { this.S.audio.play('deny', { vol: 0.25 }); return; } this.pick(to);
  }
  pick(i) { if (!this.on || !this.can(this.M.list[i]) || i === this.sel) return false; this.sel = i; this.S.audio.play('click', { vol: 0.6, rate: 0.9 + i * 0.05 }); return true; }
  _choose(dt) {
    const S = this.S, I = S.input, m = I.move, c = this.M.list[this.sel], P = S.player; if (P.busy !== this.mine || P.grab) { this._off(); return; }
    const ax = Math.abs(m.x), ay = Math.abs(m.y), big = Math.max(ax, ay); this.rep -= dt; if (big < 0.4) { this.rep = 0; this.hot = false; } else if (!this.hot || this.rep <= 0) { this.rep = this.hot ? 0.24 : 0.42; this.hot = true; if (ax >= ay) this.move(Math.sign(m.x), 0); else this.move(0, -Math.sign(m.y)); }
    S.cam.lx = c.x - P.pos.x + (S.engine.h < 481 ? 2.4 : 0); S.cam.lz = c.z - P.pos.z - (S.engine.w < S.engine.h ? 4.4 : 0); // 镜头挪到选中的那只头顶；舱单挡着的那边让开：竖屏箱子往下落，手机横着往左落
    if (I.btn('throw').pressed) { this.exit(); return; } if (I.btn('action').pressed) this.go(this.sel);
  }

  // ---------------------------------------------------------------- 吊
  go(i) {
    const S = this.S, c = this.M.list[i]; if (this.busy || this.left <= 0 || !this.can(c)) return false; this.exit(true); this.left--; this.sel = i; this.cur = c; this.x0 = this.x; this.z0 = this.z; this._to('swing'); this._shift();
    S.hurry(C.sec, L('开了吊车', 'Crane'), { x: this.at.x, y: 0.6, z: this.at.z }); haptics.feel('thud'); S.audio.play('clank', { vol: 0.8 }); S.engine.shake(0.1); this.M.says(this.left ? say(SAID.lift, this.left) : L('这是最后一次', 'That was the last of the power'), this.at.x, this.at.z); return true;
  }
  _to(st) { this.st = st; this.t = 0; }
  _shift() { if (!this.done.length) return; this.sl = { t: 0, sec: 1.5 }; for (const c of this.done) { c.sx = c.x; c.sy = c.y; } this.solid[0].on = false; this.solid[1].on = true; this.S.refreshPaths(); this.S.audio.play('clank', { vol: 0.7, rate: 0.7, delay: 0.1 }); }
  /** 空箱让位：第一只滑到西边；轮到第二只滑过去时，第一只跳起来骑上去 */
  _slide(dt) {
    const s = this.sl; s.t += dt; const k = clamp(s.t / s.sec, 0, 1), e = smooth(k), n = this.done.length; this.done.forEach((c, i) => {
      if (i === n - 1) { c.x = lerp(c.sx, this.drop.x - SHIFT, e); c.y = 0; c.tuck = e; } else { const up = clamp(k / 0.42, 0, 1), dn = clamp((k - 0.8) / 0.2, 0, 1); c.y = lerp(c.sy, TALL + 0.7, smooth(up)) - 0.7 * dn * dn; c.tilt = Math.sin(k * 19) * 0.05 * (1 - k); }
    });
    this._clear(this.drop.x - SHIFT * e, dt, 2.4); if (k < 1) return; this.sl = null; if (n > 1) { this.S.audio.play('pt_land', { vol: 0.5, rate: 1.2 }); this.S.engine.shake(0.15); }
  }
  _lift() {
    const S = this.S, c = this.cur; c.st = 'air'; if (c.solid) c.solid.on = false; S.refreshPaths(); this.M.away(c); S.bus.emit('port:lifted', { no: c.no, left: this.left }); this.M.talk.say(say(SAID.up)); S.fx.emit('water', _a.set(c.x, 0.1, c.z), 16, { speed: 2.4, up: 1.6, spread: 2 });
  }
  _land() {
    const S = this.S, c = this.cur; c.x = this.drop.x; c.z = this.drop.z; c.y = 0; this._clear(c.x, 0, 0, true); this.solid[0].on = true; S.refreshPaths(); sound(S, 'pt_land'); S.engine.shake(0.5); S.hitStop(0.05); haptics.feel('bump'); for (const s of [-1, 1]) S.fx.emit('dust', _a.set(c.x + s * 2, 0.1, c.z + 1.2), 8, { speed: 2.6, up: 0.7 }); S.fx.emit('water', _a.set(c.x, 0.1, c.z + 1.2), 18, { speed: 3, up: 2, spread: 2 });
    c.st = 'open'; c.t = 0; this.done.push(c); this.cur = null; this._to('idle'); this.x0 = this.x; this.z0 = this.z; this.rest = 0; this.pour = { c, t: -0.35, n: 0 }; S.people.flinch(c.x, c.z, 9);
  }
  update(dt) {
    this.lit = Math.max(0, this.lit - dt); if (this.on) this._choose(dt); if (this.sl) this._slide(dt); if (this.pour) this._pour(dt); if (this.st === 'idle') { this._home(dt); return; } this.t += dt; const c = this.cur, k = clamp(this.t / T[this.st], 0, 1);
    switch (this.st) {
      case 'swing': { const e = smooth(k); this.x = lerp(this.x0, c.x, e); this.z = lerp(this.z0, c.z, e); this.y = damp(this.y, HIGH, 6, dt); if (k >= 1) { this._to('hook'); } break; }
      case 'hook': this.y = lerp(HIGH, TALL + SLING, smooth(k)); if (k >= 1) { sound(this.S, 'pt_hook'); this.S.engine.shake(0.12); this._to('carry'); } break;
      case 'carry': {
        if (c.st === 'yard' && this.t > 0.35) this._lift(); const up = smooth(clamp((this.t - 0.35) / 1.15, 0, 1)), go = smooth(clamp((this.t - 1.0) / (T.carry - 1.0), 0, 1)), bx = c.bx ?? (c.bx = c.x), bz = c.bz ?? (c.bz = c.z);
        c.y = FLY * up; c.x = this.x = lerp(bx, this.drop.x, go); c.z = this.z = lerp(bz, this.drop.z, go); this.y = c.y + TALL + SLING; c.tilt = Math.sin(this.t * 2.6) * 0.045 * up * (1 - go * 0.6); if (k >= 1) this._to('land'); break;
      }
      case 'land': c.tilt = 0; c.y = FLY * (1 - k * k * (1.6 - 0.6 * k)); this.y = c.y + TALL + SLING; if (k >= 1) { this._land(); return; } break;
      default:
    }
    if (this.warn) this._clear(this.drop.x, dt, 1.6 + 3 * Math.max(0, 1 - this.eta));
  }
  /** 放完：钩子收起来，吊臂马上让开（刚开的箱子别挡着），回到东墙头上停着 */
  _home(dt) { this.rest += dt; this.y = damp(this.y, HIGH, 2.2, dt); const k = smooth(clamp((this.rest - 0.5) / 2.6, 0, 1)); this.x = lerp(this.x0, this.park.x, k); this.z = lerp(this.z0, this.park.z, k); }
  /** 吊车转起来有多响（0–1）：给循环声用 */
  get hum() { return this.st === 'idle' ? (this.rest > 0.5 && this.rest < 3.1 ? 0.35 : 0) : this.st === 'hook' ? 0.5 : 1; }

  // ---------------------------------------------------------------- 落箱区：轻轻推开，不砸人
  /** 那块地上的人、保安、伙计、推车和散货往最近的一边挪。last = 落地那一下，还赖着不走的直接请出去 */
  _clear(x, dt, v, last = false) {
    const S = this.S, z = this.drop.z, hw = HW + NUDGE, hd = HD + NUDGE, push = (o, r = 0) => {
      const dx = o.x - x, dz = o.z - z, px = hw + r - Math.abs(dx), pz = hd + r - Math.abs(dz); if (px <= 0 || pz <= 0) return 0; const s = last ? 9 : v * dt; if (pz <= px) o.z += Math.sign(dz || 1) * Math.min(pz, s); else o.x += Math.sign(dx || 1) * Math.min(px, s); return pz <= px ? 1 : 2;
    };
    push(S.player.pos); for (const g of S.guards.list) if (!(g.y > 0.3)) push(g); for (const w of S.crew.list) push(w);
    for (const p of S.heavy.list) { if (p.held || p.loaded) continue; const w = push(p, p.r - NUDGE); if (w && last) { p.c.x = p.x; p.c.z = p.z; p.mesh.position.x = p.x; p.mesh.position.z = p.z; } else if (w === 1) p.vz = Math.sign(p.z - z || 1) * v; else if (w === 2) p.vx = Math.sign(p.x - x || 1) * v; }
    for (const l of S.items.loose) { if (l.gone || l.y > 1 || (!l.rest && !last)) continue; const dx = l.x - x, dz = l.z - z; if (Math.abs(dx) > HW + 0.2 || Math.abs(dz) > HD + 0.2) continue; const o = Math.abs(dz) / HD > Math.abs(dx) / HW; if (last) { if (o) l.z = z + Math.sign(dz || 1) * (HD + 0.35); else l.x = x + Math.sign(dx || 1) * (HW + 0.35); } l.rest = false; l.hop = null; l.vx = o ? 0 : Math.sign(dx || 1) * 2.6; l.vz = o ? Math.sign(dz || 1) * 2.6 : 0; l.vy = 2.4; l.hold = Math.max(l.hold, 0.3); }
  }

  // ---------------------------------------------------------------- 开箱
  /** 这箱里一件的底价（含地点倍率）；不值钱的那几箱里压着的钞票按平常价，返回 undefined */
  each(D) { const r = this.S.run; return D.each ? faceValue(D.each * mouthOf(r.stats.vanSlots, C), r.notes) : undefined; }
  /** 箱门弹开，货从门口蹦出来 */
  _pour(dt) {
    const S = this.S, q = this.pour, c = q.c, D = CARGO[c.id], [type, n] = D.loot || [null, 0], was = q.t; q.t += dt; const x = c.x + HW + 0.3; if (q.t < 0) return;
    if (was < 0) this._show(c, D, type, n, x); if (!type) { this.pour = null; return; }
    while (q.n < n && q.t >= q.n * (n > 20 ? POUR / 2 : POUR * 2)) {
      const R = S.rng, big = type === 'painting', heavy = type === 'gold' || type === 'coin', v = big ? 1.5 : heavy ? 1.2 + R() * 2 : 1.5 + R() * 3.2, it = S.take.lay(type, (q.src ||= S.level._src('cbox', c.x, c.z, { seed: c.no, v: this.each(D) })));
      S.items.drop(it, x, 0.5 + R() * 0.8, c.z + (big ? 0.1 : (R() - 0.4) * 1.3), v, big ? 1.6 : 1.8 + R() * 1.8, big ? 0.3 : (R() - 0.35) * 2, { hold: 0.35, spin: big ? 0 : 6 }); q.n++;
    }
    if (q.n >= n) this.pour = null;
  }
  _show(c, D, type, n, x) {
    const S = this.S, v = type ? (this.each(D) ?? S.take.unit(type)) * n : 0, big = D.v > 1; if (type) S.level.total = Math.max(1, S.level.total + v); S.bus.emit('port:open', { no: c.no, id: c.id, value: v }); this.M.opened(c, big); if (!big) S.hurry(C.miss, L('白吊了', 'Wrong box'), { x: c.x + 1.2, y: 1.4, z: c.z }); _b.set(c.x + 1.2, 2.9, c.z);
    S.ui.floatAt(_b, S.camera, big ? `${L(...D.name)}  +${money(v,true)}` : L(...D.name) + L('……', '…'), big ? 'gold' : 'info', big ? 1.5 : 1.25);
    if (big) { S.audio.play('bigwin', { vol: 0.75 }); S.fx.emit('confetti', _a.set(x, 1.2, c.z), 34, { speed: 4.5, up: 5 }); S.fx.emit('coin', _a, 14, { speed: 3, up: 4 }); } else { S.audio.play('deny', { vol: 0.4, rate: 0.8 }); if (c.id === 'pillow') S.fx.emit('confetti', _a.set(x + 0.6, 1.6, c.z), 70, { speed: 3.4, up: 4.6, color: '#fffaf0', size: 0.15, life: 3.4, gravity: 2.2 }); }
  }
}
