// 抛：扛起钱袋就知道能扔给谁，点一下就中；按住越蓄越远、越猛，不会过头。
// 能扔什么由“抛法”说了算：{ range 最远几米, flat 平着飞, take() → { it, h, r 砸人的半径, stun 晕几秒, n 最多砸几个 } }。
// 扛着的钱袋是内置的那份，别的（大手套、飞砖、把镇店货往前抛）由插件在 aim 钩子里给。
// 分工：toss/aim.js 挑目标，toss/arc.js 算弧线，toss/view.js 画靶圈和抛物线，toss/juice.js 管手感。车厢口多高多大只读 S.van。
import * as THREE from 'three';
import { L } from '../i18n.js';
import { clamp, damp, wrapAngle, money } from '../core/util.js';
import { TOSS } from '../data/tune/toss.js';
import { Aim } from './toss/aim.js';
import { View } from './toss/view.js';
import { Juice } from './toss/juice.js';
import { flight, speed } from './toss/arc.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const SOFT = { stun: 3, n: 1, r: 0.75 };

export class Toss {
  constructor(S) {
    this.S = S; this.shot = this.far = null; this.o = new THREE.Vector3(); this.land = { x: 0, y: 0, z: 0 }; this.t = 0; this.auto = false; this.ranAt = -9; this.wait = 0; this.turned = false; this.lead = { x: 0, z: 0, on: false };
    /** 眼下这一抛：初速度、滞空几秒、套住东西没有、是不是车厢口、出手后几秒不蹭墙；hit 是插件给的那个目标 */
    this.v = { x: 0, y: 0, z: 0, az: 0, T: 1, lock: false, van: false, ghost: 0, hit: null };
    this.shows = { q: null, o: this.o, v: this.v, land: this.land, live: false, power: 0, hot: false, by: '' }; /* 每帧交给画面的那一份，反复用 */ this.aim = new Aim(S); this.view = new View(S); this.juice = new Juice(S, this.view);
  }
  get on() { return !!this.shot; }
  /** 套在目标身上的那个圈（大手套往前抛的时候把它藏起来，画自己的） */
  get ring() { return this.view.ring; }

  // ---------------------------------------------------------------- 没按键
  /** 扛着钱袋的每一帧：先挑好、先画淡淡的一条，按下去之前就知道会扔给谁 */
  ready(dt, spec) {
    this.seen = spec; const S = this.S, P = S.player, A = this.aim; if (Math.hypot(P.vx, P.vz) >= TOSS.run) this.ranAt = S.t; P.ch.anchors.shoulder.getWorldPosition(this.o); let q = A.has ? A.goal : null;
    if (S.van.inZone(P.pos.x, P.pos.z)) { this._unface(); this.view.hide(); S.input.setAim(''); A.has = false; return; } // 踩在装车区里：自动卸，不用扔
    if ((this.wait -= dt) <= 0 || !q) { if (this.wait <= 0) { this.wait = TOSS.think; q = A.pick(spec, this.o, 0, TOSS.think, false); } } else if (q.g) { q.x = q.g.x; q.z = q.g.z; }
    if (A.way.by === 'mouse') { P.faceYaw = A.way.yaw; this.turned = true; } else this._unface(); // 站着的时候身子跟着光标转
    if (q) { this._solve(q, spec, 0); this._show(dt, q, false); } else { this.view.hide(); if (A.way.by === 'mouse') S.input.setAim('on'); }
  }
  _unface() { if (this.turned) { this.turned = false; this.S.player.faceYaw = undefined; } }

  /** 镜头往目标那头让一点（cam.js 每帧来问）：车厢口离得远，常常在画面外头。鼠标瞄着的时候不让，光标底下的地会跟着跑 */
  look(dt) {
    const S = this.S, N = this.lead, A = this.aim, C = TOSS.cam, l = this.far;
    // 远投松手后仍看着车口，进筐或脱靶才收镜头。下一次瞄准优先。
    if (l && (l.gone || l.goal?.kind !== 'van' || this.on)) this.far = null;
    const on = this.view.shown && A.has && A.way.by !== 'mouse' && S.input.aimBy !== 'mouse', g = this.far?.goal || A.goal, k = this.far ? Math.min(C.follow, C.limit / l.from) : on ? Math.min(C.max, g.d * C.k) / (g.d || 1) : 0; N.on = on || !!this.far;
    const rate = this.far ? C.pan : C.damp; N.x = damp(N.x, N.on ? (g.x - S.player.pos.x) * k : 0, rate, dt); N.z = damp(N.z, N.on ? (g.z - S.player.pos.z) * k : 0, rate, dt); return N;
  }

  // ---------------------------------------------------------------- 按着
  begin(spec) { const S = this.S, P = S.player; this._unface(); if (spec === this.seen) this.aim.swear(); this.shot = spec; this.t = 0; this.auto = false; this.off = 0; P.charge = 0.02; P.aimYaw = P.yaw; S.audio.play('whoosh', { vol: 0.25, rate: 0.7 }); }
  cancel() { if (!this.shot && !this.view.shown && !this.turned) return; this.shot = null; this.S.player.charge = 0; this._unface(); this.view.hide(); this.S.input.setAim(''); this.juice.ease(); this.aim.drop(); this.wait = 0; }
  /** 蓄着力的每一帧。松手：够得着就扔；差一口气的（点一下、目标又远）自己接着蓄到够为止 */
  update(dt, btn) {
    const S = this.S, P = S.player, spec = this.shot, A = this.aim, up = !btn.down; this.t += dt; if (!up || this.auto) P.charge = clamp(P.charge + dt / TOSS.rise, 0.02, 1); P.ch.anchors.shoulder.getWorldPosition(this.o);
    const q = A.pick(spec, this.o, P.charge, dt, true), w = A.way, can = q && (q.ok || q.need > 0); if (can || (q && w.by === 'face')) P.aimYaw = q.yaw; else if (w.by !== 'face') P.aimYaw = w.yaw;
    this._solve(q, spec, P.charge); this._show(dt, q, true); this.juice.wind(P.charge); if (P.charge >= 1 && !this.rang) { this.rang = true; S.audio.play('hover', { vol: 0.6, rate: 1.6 }); } else if (P.charge < 1) this.rang = false;
    if (!up) return; if (q?.need > 0) { this.auto = A.fix = true; return; } if (can && Math.abs(wrapAngle(P.yaw - P.aimYaw)) > 0.7 && (this.off += dt) < TOSS.turn) { A.fix = true; return; } this._throw(q); // 背对着：先转过身来再出手，看得见他甩出去
  }
  /** 这会儿松手算不算卡在金圈上 */
  get gold() { return !this.auto && Math.abs(this.t - TOSS.rise) <= TOSS.gold; }
  /** 算初速度。套住了就照挑好的弧线；没套住扔到前方几米（光标指着哪就扔到哪） */
  _solve(q, spec, power) {
    const S = this.S, P = S.player, v = this.v, o = this.o, D = this.land, w = this.aim.way, can = !!q && (q.ok || q.need > 0), flat = spec.flat ? TOSS.flat : 1; v.lock = can; v.van = can && q.kind === 'van'; v.hit = can ? q.hit : null; v.ghost = 0;
    if (!can) {
      let yaw = P.yaw, R = spec.range * (TOSS.low + (1 - TOSS.low) * power); if (w.by === 'mouse') { yaw = w.yaw; R = Math.min(w.far, spec.range * (1 + this.aim.more(spec) * power)); } else if (q?.why === 'far') { yaw = q.yaw; R = Math.max(R, spec.range * 0.9); } // 太远了还是要扔：往那边扔到最远
      D.x = P.pos.x + Math.sin(yaw) * R; D.z = P.pos.z + Math.cos(yaw) * R; D.y = flat < 1 ? 0.8 : 0.1; speed(o, D.x, D.y, D.z, flight(o, D.x, D.z) * flat, v); return;
    }
    if (v.van) { D.x = q.x; D.y = q.y - 0.1; D.z = q.z + q.dz; v.ghost = q.T + 0.3; speed(o, D.x, D.y, D.z, q.T, v, q.az); return; }
    if (q.g) { const g = q.g, k = q.T * 0.75; D.x = g.x + (g.vx || 0) * k; D.y = 1; D.z = g.z + (g.vz || 0) * k; v.ghost = Math.max(0.06, q.T * Math.min(0.5, 0.7 / q.d)); speed(o, D.x, D.y, D.z, q.T, v); return; } // 往他跑的前头扔一点；刚出手的大半米算弧线时没查（贴着墙站也能扔），那一段就真的不蹭墙，不然袋子卡在墙头
    D.x = q.x; D.y = q.y; D.z = q.z; speed(o, D.x, D.y, D.z, flight(o, D.x, D.z) * flat, v);
  }
  _show(dt, q, live) { const F = this.shows; F.q = q; F.live = live; F.power = live ? this.S.player.charge : 0; F.hot = live && this.gold && this.v.lock; F.by = this.aim.way.by; this.view.draw(dt, F); }

  // ---------------------------------------------------------------- 出手
  _throw(q) {
    const S = this.S, P = S.player, { v, o } = this, spec = this.shot, k = P.charge, can = !!q && q.ok, kind = can ? q.kind : '', clean = can && this.gold, ran = S.t - this.ranAt < TOSS.runIn, here = (spec.n ?? 1) <= 0; if (q?.why === 'full') { this.cancel(); S.refuse(); return; } // 装不下：别白扔
    if (kind === 'plug') this.aim.seal(spec.range); const man = q?.g || (kind === 'plug' && spec.flat ? S.guards.near(q.x, q.z, 1.2) : null), goal = can && !(here && kind === 'plug') && !q.hit?.exact ? { kind, g: man, x: q.x, y: q.y, z: q.z, T: v.T, az: v.az, t: 0 } : null;
    this.cancel(); const e = spec.take(); if (!e) return; this.view.told++;
    const l = S.items.drop(e.it, o.x, o.y, o.z, v.x, v.y, v.z, { h: e.h, thrown: true, spin: 7, hold: 0.45, yaw: P.yaw, ghost: v.ghost });
    l.from = Math.hypot(P.pos.x - S.van.at.x, P.pos.z - S.van.at.rear); l.reach = e.r ?? SOFT.r; l.stun = e.stun ?? SOFT.stun + TOSS.stun * k; /* 钱袋蓄得越满砸得越晕；插件的货写了几秒就是几秒 */ l.left = e.n ?? SOFT.n; l.aimed = v.van; l.by = 'me'; l.goal = goal; l.power = k; l.clean = clean; l.ran = ran; this.juice.release(l, k); if (v.van && l.from > TOSS.far) this.far = l;
  }

  // ---------------------------------------------------------------- 飞着
  /** 飞着的东西每一步：先拐一点，插件先问，再看进没进车厢、砸没砸到人。返回 true = 这一步归别人管了 */
  fly(l, dt) {
    const S = this.S; if (l.goal) this._bend(l, dt); else if (l.by === 'me') this._suck(l, dt); if (S.mods.first('flying', l, dt)) return true; const q = S.van.enter(l);
    if (q) {
      const far = l.from > TOSS.far, board = l.wall, it = S.take.lock(l.it), r = S.van.load(it, { hoop: it.type !== 'trophy', board, far, by: l.by, box: q.box, from: _a.set(l.x, l.y, l.z), h: l.h, dur: 0.16, arc: 0.1 });
      if (r) {
        const clean = !!l.clean && !board, ran = !!l.ran; if (!board && Math.abs(l.x - q.x) < q.r * 0.4) S.run.swish++; S.items.remove(l, true); S.audio.play('hoop'); _b.set(q.x, q.y, q.rear); S.fx.emit('confetti', _b, 26, { speed: 4, up: 4 });
        S.ui.floatAt(_b.setY(2.7), S.camera, `${cheer(board, clean, far, ran)}${r.net > 0 ? ' +' + money(r.net,true) : ''}`, 'gold', clean || far || board ? 1.9 : 1.6); S.bus.emit('hoop', { c: r.c, far, board, clean, ran }); return true;
      }
      l.vz = Math.abs(l.vz) * 0.5; l.aimed = false; l.goal = null; l.ghost = 0; S.refuse(); return false;
    }
    if (l.left > 0 && (l.goal?.g || Math.hypot(l.vx, l.vz) > 2.2)) { // 套住了人的再慢也算：他都贴到鼻子跟前了，袋子几乎是竖着掉下去的
      const g = S.guards.hitBy(l, l.reach, l.stun); if (g) { const on = l.goal?.kind === 'van'; l.left--; this.juice.bonk(g, l, l.power || 0, on); if (!on) { l.goal = null; if (l.left <= 0 && !l.lap) { l.vx *= -0.25; l.vz *= -0.25; l.vy = 2; } } } // 往车里投的路上顺带砸到人：人倒下，袋子照样进车
    }
    return false;
  }
  /** 套住了的：朝目标轻轻拐。车厢那条是算准了的，只有站在车身旁边扔的弧线球要拐；人会跑，一路跟着；别的只在跟前拐 */
  _bend(l, dt) {
    const g = l.goal, M = TOSS.magnet; g.t += dt; if (g.kind === 'van') { l.vz += g.az * dt; l.z += 0.5 * g.az * dt * dt; return; } const left = g.T - g.t; if (left < (g.g ? -0.4 : 0) || (g.g && (g.g.stun > 0 || g.g.state === 'gone'))) { l.goal = null; return; } if (g.g) { g.x = g.g.x; g.z = g.g.z; }
    const dx = g.x - l.x, dz = g.z - l.z, d = Math.hypot(dx, dz); if (d < 0.05 || d > (g.g ? M.copR + 99 * (left > 0) : M.r)) return; const s = Math.hypot(l.vx, l.vz) || 1, t = Math.max(0.1, left), wx = g.g ? dx / t : (dx / d) * s, wz = g.g ? dz / t : (dz / d) * s; let ax = wx - l.vx, az = wz - l.vz; const a = Math.hypot(ax, az), m = (g.g ? M.cop : M.pull) * dt; if (a > m) { ax *= m / a; az *= m / a; } l.vx += ax; l.vz += az;
  }
  /** 没套住、随手扔到车厢口边上的：差一点也吸进去 */
  _suck(l, dt) {
    if (l.vz >= 0) return; const c = this.S.van.hoop(_c, l.x, l.z), M = TOSS.magnet, dx = c.x - l.x, dz = c.z - l.z; if (dz > 0.2 || dz < -M.r || Math.abs(dx) > M.r || Math.abs(l.y - c.y) > M.r) return; const want = dx * 5; l.vx += clamp(want - l.vx, -M.pull * dt, M.pull * dt); if (l.y < c.y - 0.4 && l.vy < 0) l.vy += Math.min(-l.vy, M.pull * dt);
  }
}
const cheer = (board, clean, far, ran) => (board ? L('打板！', 'Off the wall!') : clean && far ? L('超远空心！', 'Downtown, nothing but net!') : clean ? L('空心！', 'Nothing but net!') : far ? L('超远投篮！', 'From downtown!') : ran ? L('跑投！', 'On the run!') : L('投篮！', 'Nice shot!'));
