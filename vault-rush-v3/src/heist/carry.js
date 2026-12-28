// 徒手搬法：扫钞 / 叠金（弹簧摆金塔）/ 抛袋（蓄力投篮）/ 护送（完好度），以及卸货与散落
import * as THREE from 'three';
import { LOOT } from '../data/compat.js';
import { clamp, damp, wrapAngle, money } from '../core/util.js';
import { SMALL, FRONT } from './items.js';
import { slotsOf } from './player.js';
import { KEYCAP } from '../core/input.js';
import { TRIAL } from '../trial/flag.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const BAR = 0.13;
const G = 16; // 与 items.js 一致
const LOBS = [[1, -0.35, 0], [1.25, -0.35, 0], [1.55, 0.25, 0.1], [1.9, 0.25, 0.1], [2.3, 0.25, 0.1]]; // 投篮的几种抛法，越往后越高：[滞空几倍, 落点离车尾多远, 出手后头几秒不蹭墙（人贴着墙根，袋子还没升过墙头）]

export class Carry {
  constructor(S) {
    this.S = S; this.acc = 0; this.combo = 0; this.comboT = 0; this.streak = 0; this.unT = 0; this.unRate = 0.1; this.zoneFull = false; this.cashFloat = 0; this.cashT = 0; this.dumpT = 0;
    this.lastHoop = null; this.debt = 0; this.lastC = -9; this.lastG = -9;
    this._targets(); this._preview();
  }

  // ---------------------------------------------------------------- 目标
  _targets() {
    const S = this.S, I = S.interact, L = S.level, P = () => S.player, key = KEYCAP.throw;
    // 手里占着：给一条灰色提示，而不是装作没看见
    const busy = (t, v) => { const h = P().held; if (h.kind === 'pallet') return 0; t.busy = true; t.val = v; t.verb = '手里占着'; t.sub = h.kind === 'sack' ? '先把钱袋送上车，或抛出去' : h.kind === 'hook' ? '先把钢索挂到金像上' : `先送上车，或${S.input.touch ? '点「放下」' : `按${key}放下`}`; return 2; };
    S.interact.busy = busy;
    // 按下的一瞬间就给第一件；但连点不会比按住更快
    const prime = (last, rate) => { this.acc = clamp((S.t - last) * rate, 0, 1); };
    for (const sh of L.shelves) {
      const cx = Math.cos(sh.yaw), sx = Math.sin(sh.yaw), half = sh.half ?? 0.8;
      const mid = sh.kind === 'till' ? 0.35 : 0, nx = sh.x - sx * mid, nz = sh.z - cx * mid; // 钱箱摆在柜台正中，柜里柜外一样好够
      const near = (px, pz) => { const dx = px - nx, dz = pz - nz, u = clamp(dx * cx - dz * sx, -half, half); return Math.hypot(dx - u * cx, dz + u * sx); };
      if (sh.type === 'cash') I.add({
        x: sh.x, z: sh.z, y: 2.15, r: 1.45, near, auto: true, kind: 'cash', sh, touch: '扫钞',
        ready: (t) => {
          if (!sh.n) { t.gone = true; return 0; } if (P().held) return busy(t, L.val('cash')); t.busy = false;
          t.val = L.val('cash'); if (!P().room('cash')) { t.verb = '背包满了'; t.sub = '送回车上'; return 2; }
          t.verb = '扫进背包'; t.sub = `还剩 ${sh.n} 捆`; return 1;
        },
        down: () => prime(this.lastC, P().st.grabRate), hold: (t, dt) => this._scoop(sh, dt), up: () => { this.acc = 0; },
      });
      else I.add({
        x: sh.x, z: sh.z, y: 1.5, r: 1.5, near, auto: true, kind: 'gold', sh, touch: '叠金',
        ready: (t) => {
          if (!sh.n) { t.gone = true; return 0; } const h = P().held; if (h && h.kind !== 'stack') return busy(t, L.val('gold')); t.busy = false;
          t.val = L.val('gold'); if (h && h.bars.length + h.pend >= P().st.stackMax) { t.verb = '抱不下了'; t.sub = '送回车上'; return 2; }
          t.verb = '叠到怀里'; t.sub = `${h ? h.bars.length : 0}/${P().st.stackMax} 根`; return 1;
        },
        down: () => prime(this.lastG, P().st.stackRate), hold: (t, dt) => this._stackFrom(dt, () => { const i = --sh.n, h = sh.h[i]; return { h, from: _a.copy(sh.slots[i]) }; }, () => sh.n > 0), up: () => { this.acc = 0; },
      });
    }
    // 地上的金条 / 钱袋 / 画：一个动态目标跟着最近的那件走
    const loose = (kind, r, y, test, o) => I.add({
      x: 0, z: 0, y, r, kind, ...o,
      near: function (px, pz) { const l = S.items.nearest(px, pz, r, test); this.L = l; if (!l) return 99; this.x = l.x; this.z = l.z; return Math.hypot(l.x - px, l.z - pz); },
    });
    loose('gold', 1.25, 0.9, (l) => l.type === 'gold', {
      auto: true, touch: '叠金',
      ready: (t) => { const h = P().held; if (!t.L) return 0; if (h && h.kind !== 'stack') return busy(t, L.val('gold')); t.busy = false; t.val = L.val('gold'); if (h && h.bars.length + h.pend >= P().st.stackMax) { t.verb = '抱不下了'; t.sub = '送回车上'; return 2; } t.verb = '捡起金条'; t.sub = ''; return 1; },
      down: () => prime(this.lastG, P().st.stackRate), hold: (t, dt) => this._stackFrom(dt, () => { const l = t.L; S.items.remove(l, true); t.L = S.items.nearest(P().pos.x, P().pos.z, 1.4, (q) => q.type === 'gold'); return { h: l.h, from: _a.set(l.x, l.y, l.z) }; }, () => !!t.L && !t.L.gone),
      up: () => { this.acc = 0; },
    });
    loose('coin', 1.3, 1.2, (l) => l.type === 'coin', {
      mode: 'tap', touch: '扛起',
      ready: (t) => { const h = P().held; if (!t.L) return 0; if (h && h.kind !== 'sack') return busy(t, L.val('coin')); if (h && !(h.h.length < P().st.sackMax && !(h.charge > 0))) return 0; t.busy = false; t.val = L.val('coin'); t.verb = h ? '再扛一袋' : '扛起钱袋'; t.sub = ''; return 1; },
      down: (t) => { if (t.L && !t.L.gone) this._liftSack(t.L); },
    });
    loose('art', 1.4, 1.3, (l) => l.type === 'painting' || l.type === 'trophy', {
      mode: 'hold', touch: '抱起',
      ready: (t) => { if (!t.L) return 0; const i = t.L.item; if (P().held) return busy(t, L.val(i.type, i.q)); t.busy = false; t.val = L.val(i.type, i.q); t.verb = i.type === 'trophy' ? '抱起宝物' : '抱起名画'; t.sub = `完好 ${Math.round(i.q * 100)}% · 抱着别跑别撞`; if (TRIAL && i.trophy) t.verb = '抱起镇店货'; return 1; },
      down: (t) => { t.prog = 0; }, hold: (t, dt) => { t.prog = (t.prog || 0) + dt / 0.35; P().act('grab', 0.1); if (t.prog >= 1) { t.prog = 0; const l = t.L; S.items.remove(l, true); this._takeArt(l.item, l.h.mesh); } }, up: (t) => { t.prog = 0; },
    });
    for (const a of L.arts) I.add({
      x: a.x, z: a.z, y: 2.3, r: 1.45, kind: 'painting', touch: '取画', art: a,
      near: (px, pz) => { const dx = px - a.x, dz = pz - a.z; return dx * Math.sin(a.yaw) + dz * Math.cos(a.yaw) < -0.5 ? 99 : Math.hypot(dx, dz); }, // 挂在展墙上的，不能从背面隔墙摘
      ready: (t) => { if (a.taken) { t.gone = true; return 0; } if (P().held) return busy(t, L.val('painting')); t.busy = false; t.val = L.val('painting'); t.verb = '取下名画'; t.sub = '抱着别跑别撞'; return 1; },
      down: (t) => { t.prog = 0; }, up: (t) => { t.prog = 0; },
      hold: (t, dt) => { t.prog += dt / 0.6; P().act('grab', 0.1); P().busyYaw = a.yaw; if (t.prog >= 1) { a.taken = true; this._takeArt({ type: 'painting', q: 1, seed: a.seed }, a.mesh); } },
    });
    const T = L.trophy;
    if (T) I.add({
      x: T.x, z: T.z, y: 2.3, r: 1.75, pri: 0.3, kind: 'trophy', touch: '取宝',
      ready: (t) => { if (T.taken) { t.gone = true; return 0; } if (P().held) return busy(t, L.val('trophy')); t.busy = false; t.val = L.val('trophy'); t.verb = `取下「${S.run.place.trophy.name}」`; t.sub = `抱着别跑别撞${S.alarm ? '' : ` · 惊动底座 -${Math.round(8 * S.run.stats.noise)} 秒`}`; if (TRIAL) S.chase.label(t); return 1; },
      down: (t) => { t.prog = 0; }, up: (t) => { t.prog = 0; },
      hold: (t, dt) => {
        if (TRIAL) return S.chase.lift(t, T, dt);
        t.prog += dt / 1.1; P().act('grab', 0.1);
        if (t.prog >= 1) { T.taken = true; this._takeArt({ type: 'trophy', q: 1, trophy: true }, T.mesh); S.audio.play('laser'); S.engine.shake(0.35); S.fx.emit('star', T.top, 18, { speed: 3, up: 3 }); S.ui.banner(S.run.place.trophy.name, '镇馆之宝到手，稳稳送上车', 'gold', 1500); S.noise(8, '惊动底座', T.top); }
      },
    });
  }

  // ---------------------------------------------------------------- 扫钞
  _scoop(sh, dt) {
    const S = this.S, P = S.player, st = P.st;
    const rate = st.grabRate * (1 + Math.min(1.8, this.combo * 0.03) * st.comboRate);
    this.acc += dt * rate; this.comboT = 0.75; P.act('grab', 0.16); P.slow = 0.62;
    while (this.acc >= 1 && sh.n > 0 && P.room('cash')) {
      this.acc -= 1; this.combo++; this.lastC = S.t; S.interact.got = true;
      const i = --sh.n, h = sh.h[i]; _a.copy(sh.slots[i]);
      S.items.launch(h, _a, (o) => P.back(o), { dur: 0.3, arc: 0.55 + Math.random() * 0.3, s1: 0.65, yaw: sh.yaw, done: (q) => { S.items.kill(q); P.bagPop = 1; } });
      P.bag.push({ type: 'cash', q: 1 }); P.bagSlots++; P.ch.setBag(P.bagSlots / P.bagCap);
      S.audio.play('cash', { rate: 1 + Math.min(1.1, this.combo * 0.022), vol: 0.75 }); S.hud?.pop('bag');
      this.gainN = (this.gainN || 0) + 1; S.onTake?.('cash');
      if (!P.room('cash')) { this.acc = 0; S.audio.play('bagfull'); S.floatP('背包满了！', 'info', 0.95); this._flushGain(); break; }
    }
    if (this.combo > 0 && this.combo % 10 === 0 && this._lastC !== this.combo) { this._lastC = this.combo; S.floatP(`连扫 ×${this.combo}`, 'gold', 0.8 + Math.min(0.6, this.combo * 0.01)); }
  }
  _flushGain() { if (this.gainN) { this.S.floatP(`+${money(this.gainN * this.S.level.val('cash'))}`, 'good', 0.95); this.gainN = 0; } }

  // ---------------------------------------------------------------- 叠金
  _stackFrom(dt, take, more) {
    const S = this.S, P = S.player, st = P.st; let h = P.held;
    if (!h) h = P.held = { kind: 'stack', bars: [], pend: 0, tx: 0, tz: 0, vx: 0, vz: 0, creak: 0, danger: 0 };
    const rate = st.stackRate * (1 + Math.min(0.9, this.streak * 0.07));
    this.acc += dt * rate; P.act('grab', 0.14); P.slow = 0.5; this.comboT = 0.75;
    while (this.acc >= 1 && more() && h.bars.length + h.pend < st.stackMax) {
      this.acc -= 1; this.streak++; h.pend++; this.lastG = S.t; S.interact.got = true;
      const { h: b, from } = take(); S.onTake?.('gold');
      S.items.launch(b, from, (o) => this._barPos(h, h.bars.length, o), { dur: 0.24, arc: 0.7, spin: 0.6, yaw: P.yaw, done: (q) => {
        h.pend--; if (P.held !== h) { S.items.drop({ type: 'gold', q: 1 }, P.pos.x, 0.8, P.pos.z, 0, 0, 0, { h: q }); return; }
        h.bars.push({ h: q, j: (Math.random() - 0.5) * 0.22, pop: 1 }); h.sq = 1; h.vx += (Math.random() - 0.5) * 0.9 * P.st.sway; h.vz += (Math.random() - 0.5) * 0.9 * P.st.sway;
        S.audio.play('gold', { rate: 0.92 + h.bars.length * 0.055, vol: 0.85 }); S.hud?.pop('stack'); S.run.bestStack = Math.max(S.run.bestStack, h.bars.length);
        if (h.bars.length >= st.stackMax) S.floatP('叠满了！', 'gold', 0.95);
      } });
      if (h.bars.length + h.pend >= st.stackMax) this.acc = 0;
    }
  }
  _barPos(h, i, out) { // 第 i 根金条中心（底面）世界坐标
    this.S.player.hug(out); const n = Math.max(5, h.bars.length), H = Math.max(0.62, n * BAR), f = Math.min(1.2, (i + 0.6) / n), k = f ** 1.7 * H * 0.62;
    const sq = 1 - (h.sq || 0) * 0.08;
    out.x += h.tx * k; out.z += h.tz * k; out.y += i * BAR * sq - (h.tx * h.tx + h.tz * h.tz) * k * 0.22;
    return out;
  }
  _tower(dt, h) {
    const S = this.S, P = S.player, n = h.bars.length; h.sq = Math.max(0, (h.sq || 0) - dt * 7);
    if (!n) { if (!h.pend) P.held = null; return; }
    const gain = (0.215 + 0.142 * n) * P.st.sway * (P.running ? 1.15 : 1), K = 40 / (1 + n * 0.09), C = 2.6;
    const m = Math.hypot(h.tx, h.tz), soft = m < 0.85 ? 1 - (m / 0.95) ** 3 : Math.max(-0.42, 1 - (m / 0.95) ** 3);
    h.vx += (-h.tx * K * soft - h.vx * C - P.ax * gain) * dt; h.vz += (-h.tz * K * soft - h.vz * C - P.az * gain) * dt;
    h.tx += h.vx * dt; h.tz += h.vz * dt;
    const M = Math.hypot(h.tx, h.tz); h.danger = M;
    // 预警
    if (M > 0.62 && (h.creak -= dt) <= 0) { h.creak = 0.2; S.audio.play('goldwobble', { rate: 0.9 + M * 0.4, vol: 0.5 + M * 0.4 }); }
    if (M > 1.28) { this._topple(h, M); return; }
    const jig = Math.hypot(h.vx, h.vz) * 0.006, heat = clamp((M - 0.55) / 0.5, 0, 1);
    for (let i = 0; i < n; i++) {
      const b = h.bars[i]; this._barPos(h, i, _b); b.pop = Math.max(0, b.pop - dt * 6);
      const f = (i + 1) / Math.max(5, n), a = P.yaw + b.j + Math.sin(S.t * 21 + i * 1.7) * jig * 3;
      // 倾角：把世界方向的倾倒换算到金条自身坐标
      const lx = h.tx * Math.cos(a) - h.tz * Math.sin(a), lz = h.tx * Math.sin(a) + h.tz * Math.cos(a);
      S.items.place(b.h, _b.x + Math.sin(S.t * 26 + i) * jig, _b.y, _b.z, a, lz * f * 0.5, -lx * f * 0.5, 1 + b.pop * 0.12);
      S.items.tint(b.h, heat > 0.02 ? _tint(heat, S.t) : null);
    }
  }
  _topple(h, M) {
    const S = this.S, P = S.player, n = h.bars.length, k = Math.max(1, Math.ceil(n * 0.4)), dx = h.tx / M, dz = h.tz / M;
    for (let i = 0; i < k; i++) { const b = h.bars.pop(); this._barPos(h, n - 1 - i, _b); S.items.tint(b.h, null); S.items.drop({ type: 'gold', q: 1 }, _b.x, _b.y, _b.z, dx * (2.4 + Math.random() * 2) + (Math.random() - 0.5), 1 + Math.random() * 1.5, dz * (2.4 + Math.random() * 2) + (Math.random() - 0.5), { h: b.h, spin: 9, hold: 0.8 }); }
    h.tx *= 0.15; h.tz *= 0.15; h.vx = h.vz = 0;
    S.audio.play('goldfall'); S.engine.shake(0.25 + k * 0.04); S.hud?.flash('stack'); S.noise(1 + k * 0.5, k > 1 ? `塌了 ${k} 根` : '掉了一根', P.pos); this.streak = 0;
    if (!h.bars.length && !h.pend) P.held = null;
  }

  // ---------------------------------------------------------------- 抛袋
  _liftSack(L) {
    const S = this.S, P = S.player; S.items.remove(L, true);
    const add = () => { let h = P.held; if (!h) h = P.held = { kind: 'sack', h: [], charge: 0 }; if (h.kind !== 'sack') { S.items.drop(L.item, L.x, 0, L.z, 0, 0, 0, { h: L.h, rest: true }); return; } h.h.push(L.h); S.onTake?.('coin'); };
    P.act('grab', 0.3); S.audio.play('sack'); add();
    const h = P.held; if (h?.kind === 'sack') h.lift = 1, (h.from = _a.set(L.x, L.y, L.z).clone());
  }
  _sackFollow(dt, h) {
    const P = this.S.player; h.lift = Math.max(0, (h.lift || 0) - dt * 5);
    P.ch.anchors.shoulder.getWorldPosition(_a);
    h.h.forEach((q, i) => {
      const top = i === h.h.length - 1, l = top ? h.lift : 0, wob = Math.sin(this.S.t * 9) * Math.min(1, P.speed / 4) * 0.03, wind = h.charge > 0 ? h.charge * 0.22 : 0;
      _b.set(_a.x - Math.sin(P.yaw) * wind, _a.y + i * 0.42 + wob + (h.charge > 0 ? Math.sin(this.S.t * 38) * 0.012 * h.charge : 0), _a.z - Math.cos(P.yaw) * wind); if (l && h.from) { _b.lerp(h.from, l * l); _b.y += Math.sin(l * Math.PI) * 0.5; }
      this.S.items.place(q, _b.x, _b.y, _b.z, P.yaw + 0.4, 0, 0.35 - i * 0.2, 1);
    });
  }
  _preview() {
    const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: '#fff3d2', transparent: true, opacity: 0.95, depthWrite: false });
    this.dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 8, 6), m, 15); this.dots.frustumCulled = false;
    this.ringM = new THREE.MeshBasicMaterial({ color: '#fff3d2', transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.38, 0.56, 32), this.ringM); this.ring.rotation.x = -Math.PI / 2;
    g.add(this.dots, this.ring); g.visible = false; g.renderOrder = 3; this.prev = g; this.S.scene.add(g);
  }
  _aim(h) { // 计算抛出参数：初速度 + 是否锁定车厢
    const S = this.S, P = S.player, R = P.st.throwRange * (0.22 + 0.78 * h.charge); P.ch.anchors.shoulder.getWorldPosition(_a);
    const yaw = P.yaw; let tx = P.pos.x + Math.sin(yaw) * R, tz = P.pos.z + Math.cos(yaw) * R, ty = 0.1, lock = false, ghost = 0;
    S.van.hoop(_c); const hx = _c.x - P.pos.x, hz = _c.z - P.pos.z, hd = Math.hypot(hx, hz), da = Math.abs(wrapAngle(Math.atan2(hx, hz) - yaw));
    if (P.pos.z > _c.z + 0.6 && da < 0.34 && hd < P.st.throwRange + 1.5 && Math.abs(hd - R) < 1.7 && Math.abs(hx) < hd * 1.6) { tx = _c.x; tz = _c.z - 0.35; ty = 1.25; lock = true; }
    let dx = tx - _a.x, dz = tz - _a.z, D = Math.hypot(dx, dz), T = 0.42 + D * 0.062;
    if (lock) { // 站在正门墙根底下：平着扔会砸墙弹回来，改成高抛（落点挪到车尾跟前）；怎么抛都过不去就不亮金圈
      const k = LOBS.find(([q, dz1, free]) => this._flies(_a, dx, _c.z + dz1 - _a.z, ty, T * q, free));
      if (k) { T *= k[0]; ghost = k[2]; tz = _c.z + k[1]; dz = tz - _a.z; } else { lock = false; tx = P.pos.x + Math.sin(yaw) * R; tz = P.pos.z + Math.cos(yaw) * R; ty = 0.1; dx = tx - _a.x; dz = tz - _a.z; D = Math.hypot(dx, dz); T = 0.42 + D * 0.062; }
    }
    h.v = { x: dx / T, z: dz / T, y: (ty - _a.y) / T + 0.5 * G * T, T, lock, ghost }; h.o = _a.clone(); h.land = { x: tx, y: ty, z: tz }; return h.v;
  }
  /** 从 o 出发、T 秒飞到车厢口的抛物线，路上会不会撞到墙或家具 */
  _flies(o, dx, dz, ty, T, free) {
    const G = this.S.grid, v = this.S.van.at, vy = (ty - o.y) / T + 8 * T, n = 48;
    for (let i = 1; i <= n; i++) {
      const t = (i / n) * T, x = o.x + (dx * i) / n, z = o.z + (dz * i) / n, y = o.y + vy * t - 8 * t * t - 0.12 - 0.2 * t; // 留点余量：逐帧积分会比公式低一点
      if (z < v.rear + 0.6 && Math.abs(x - v.x) < 1) { if (y < 2.2) return y > 0.4; continue; } // 到车厢口了
      if (t > free) for (const s of G.near(x, z)) if (s.on && y <= s.h && x > s.x0 - 0.32 && x < s.x1 + 0.32 && z > s.z0 - 0.32 && z < s.z1 + 0.32) return false;
    }
    return false;
  }
  _charge(dt, h, btn) {
    const S = this.S, P = S.player;
    if (btn.pressed && !(h.charge > 0) && !h.lift) { h.charge = 0.02; h.cd = 1; h.aimYaw = P.yaw; S.audio.play('whoosh', { vol: 0.25, rate: 0.7 }); }
    if (h.charge > 0) {
      const mx = S.input.move.x, mz = -S.input.move.y; if (Math.hypot(mx, mz) > 0.25) h.aimYaw = Math.atan2(mx, mz);
      // 轻微吸附：朝向车厢附近时自动对准
      S.van.hoop(_c); const hy = Math.atan2(_c.x - P.pos.x, _c.z - P.pos.z); if (P.pos.z > _c.z + 0.6 && Math.abs(wrapAngle(hy - h.aimYaw)) < 0.42 && Math.hypot(_c.x - P.pos.x, _c.z - P.pos.z) < P.st.throwRange + 2) h.aimYaw = hy;
      if (btn.down) { h.cd = h.charge >= 1 ? -1 : h.charge <= 0.25 ? 1 : h.cd || 1; h.charge = clamp(h.charge + (h.cd * dt) / (h.cd > 0 ? 0.75 : 1.1), 0.02, 1); } // 力度条来回摆，过头了可以等它回来
      const v = this._aim(h); this._drawAim(h, v);
      if (!btn.down) { this.prev.visible = false; this._throw(h, v); }
    } else this.prev.visible = false;
  }
  _drawAim(h, v) {
    const m = _m4, n = this.dots.count; this.prev.visible = true;
    const phase = (this.S.t * 1.6) % 1;
    for (let i = 0; i < n; i++) { const t = ((i + phase) / n) * v.T; m.makeScale(1, 1, 1).setPosition(h.o.x + v.x * t, h.o.y + v.y * t - 0.5 * G * t * t, h.o.z + v.z * t); this.dots.setMatrixAt(i, m); }
    this.dots.instanceMatrix.needsUpdate = true;
    const c = v.lock ? '#ffc23d' : '#fff3d2'; this.dots.material.color.set(c); this.ringM.color.set(c);
    const s = (v.lock ? 1.5 : 1) * (1 + Math.sin(this.S.t * 10) * 0.07); this.ring.scale.setScalar(s); this.ring.position.set(h.land.x, v.lock ? 1.3 : 0.05, h.land.z + (v.lock ? 0.4 : 0)); this.ring.rotation.x = v.lock ? 0 : -Math.PI / 2;
  }
  _throw(h, v) {
    const S = this.S, P = S.player, q = h.h.pop(), d = Math.hypot(P.pos.x - S.van.at.x, P.pos.z - S.van.at.rear); h.charge = 0;
    S.items.drop({ type: 'coin', q: 1 }, h.o.x, h.o.y, h.o.z, v.x, v.y, v.z, { h: q, thrown: true, spin: 7, hold: 0.45, yaw: P.yaw, ghost: v.ghost }).from = d;
    P.act('throw', 0.3); S.audio.play('throw', { rate: 1.15 - h.charge * 0.2 }); if (!h.h.length) P.held = null;
    P.vx -= Math.sin(P.yaw) * 1.2; P.vz -= Math.cos(P.yaw) * 1.2;
  }
  /** 飞行中的钱袋：进车厢 / 砸保安。返回 true 表示已被消耗 */
  projectile(L) {
    const S = this.S, v = S.van.at;
    if (L.type === 'coin' && L.vz < 0 && L.z < v.rear + 0.6 && L.z > v.rear - 0.9 && Math.abs(L.x - v.x) < 1.02 && L.y > 0.35 && L.y < 2.35) {
      const far = L.from > 7.5, r = S.van.load('coin', { hoop: true, from: _a.set(L.x, L.y, L.z), h: L.h, dur: 0.16, arc: 0.1 });
      if (r) {
        S.items.remove(L, true); S.audio.play('hoop'); S.engine.shake(0.18); S.van.hoop(_b);
        S.fx.emit('confetti', _b, 26, { speed: 4, up: 4 }); S.fx.emit('coin', _b, 10, { speed: 3, up: 3 });
        S.ui.floatAt(_b.setY(2.6), S.camera, far ? `超远投篮！+${money(r.net)}` : `投篮！+${money(r.net)}`, 'gold', 1.3); S.hitStop(0.05); S.onHoop?.(); return true;
      }
      L.vz = Math.abs(L.vz) * 0.5; S.refuse(); return false;
    }
    if (L.type === 'coin' && Math.hypot(L.vx, L.vz) > 2.2 && S.guards.hitBy(L, 0.75, 3, '砸晕了！')) { L.vx *= -0.25; L.vz *= -0.25; L.vy = 2; S.fx.emit('coin', _a.set(L.x, 1.2, L.z), 12, { speed: 3, up: 3 }); }
    return false;
  }

  // ---------------------------------------------------------------- 护送
  _takeArt(item, mesh) {
    const S = this.S, P = S.player; mesh.traverse((o) => { o.renderOrder = FRONT; }); mesh.updateWorldMatrix(true, false); const w = new THREE.Vector3().setFromMatrixPosition(mesh.matrixWorld);
    P.held = { kind: 'art', item, mesh, lift: 1, from: w, warn: 0, yaw0: mesh.rotation.y }; S.audio.play('pickup'); S.onTake?.(item.type);
  }
  _artFollow(dt, h) {
    const S = this.S, P = S.player, it = h.item; h.lift = Math.max(0, h.lift - dt * 4.5); P.hug(_a, it.type === 'painting' ? 0.35 : 1);
    const big = it.type === 'painting', l = h.lift * h.lift;
    _b.set(_a.x + Math.sin(P.yaw) * (big ? 0.12 : 0.06), _a.y - (big ? 0.3 : 0.08) + Math.sin(S.t * 11) * 0.014 * Math.min(1, P.speed), _a.z + Math.cos(P.yaw) * (big ? 0.12 : 0.06)).lerp(h.from, l); _b.y += Math.sin(h.lift * Math.PI) * 0.3;
    h.mesh.position.copy(_b); h.mesh.rotation.set(big ? -0.08 : 0, P.yaw, Math.sin(S.t * 7) * 0.02 * P.speed * 0.25, 'YXZ');
    // 损耗：奔跑、急转
    const f = P.st.fragile; let lose = 0, why = ''; if (Math.abs(P.turn) > 6.5 && P.speed > 1.5) { lose += 0.13 * dt; why = '别急转！'; } if (P.running && P.speed > 3) { lose += 0.085 * dt; why = '别跑！'; }
    if (lose) this.hurtArt(lose * f, null, why); h.warn = Math.max(0, h.warn - dt);
  }
  /** label：立刻飘字（磕碰）；why：持续掉损，约每秒合并飘一次 */
  hurtArt(d, label, why) {
    const S = this.S, h = S.player.held; if (h?.kind !== 'art') return; if (TRIAL && S.chase.spare(label)) return; const q0 = h.item.q; h.item.q = Math.max(0.3, q0 - d); if (h.item.q === q0) return;
    if (!label) h.acc = (h.acc || 0) + q0 - h.item.q;
    if (label) { S.hud?.flash('art'); S.floatP(`${label} -${Math.max(1, Math.round((q0 - h.item.q) * 100))}%`, 'bad', 0.95); }
    else if (h.warn <= 0 && h.acc > 0.012) { h.warn = TRIAL && S.alarm ? 3 : 1; S.hud?.flash('art'); S.floatP(`${why} -${Math.max(1, Math.round(h.acc * 100))}%`, 'bad', 0.95); h.acc = 0; S.audio.play('goldwobble', { vol: 0.35, rate: 1.5 }); }
  }
  /** 撞墙 */
  bump(v) {
    const S = this.S, h = S.player.held; if (this._bt > S.t) return; this._bt = S.t + 0.35;
    if (h?.kind === 'art') { this.hurtArt((0.05 + clamp((v - 2.6) / 5, 0, 1) * 0.12) * S.player.st.fragile, '磕到了'); S.audio.play('bump'); S.engine.shake(0.18); }
    else if (v > 4.2) { S.audio.play('bump', { vol: 0.5 }); S.engine.shake(0.08); S.puff(S.player.pos, 3); }
  }
  onStep(run) { const h = this.S.player.held; if (h?.kind === 'stack' && h.bars.length > 2) { const P = this.S.player, s = (this._foot = -(this._foot || 1)) * (run ? 0.75 : 0.28) * (0.1 + 0.05 * h.bars.length) * P.st.sway * 2.2; h.vx += Math.cos(P.yaw) * s; h.vz -= Math.sin(P.yaw) * s; } }

  // ---------------------------------------------------------------- 放下 / 散落
  release() { // throw 键：放下手里的东西
    const S = this.S, P = S.player, h = P.held; if (!h) return; const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
    if (h.kind === 'stack') { const n = h.bars.length; h.bars.forEach((b, i) => { S.items.tint(b.h, null); const u = ((i % 3) - 1) * 0.24; S.items.drop({ type: 'gold', q: 1 }, P.pos.x + fx * 0.75 + fz * u, 0.1 + Math.floor(i / 3) * 0.14, P.pos.z + fz * 0.75 - fx * u, 0, 0, 0, { h: b.h, hold: 0.7, spin: 0, yaw: P.yaw + Math.PI / 2 }); }); if (n) S.audio.play('drop'); P.held = null; }
    else if (h.kind === 'art') { S.items.drop(h.item, P.pos.x + fx * 0.8, 0.12, P.pos.z + fz * 0.8, 0, 0, 0, { h: { type: h.item.type, mesh: h.mesh }, hold: 0.6, spin: 0, yaw: P.yaw }); S.audio.play('drop'); P.held = null; }
    else if (h.kind === 'pallet') S.heavy.letGo(); else if (h.kind === 'hook') S.heavy.dropHook();
  }
  /** 被抓：东西撒一地，保安没收一部分 */
  scatter(g) {
    const S = this.S, P = S.player, h = P.held; let lost = 0; const out = [];
    this.prev.visible = false;
    if (h?.kind === 'stack') { for (const b of h.bars) { S.items.tint(b.h, null); out.push([{ type: 'gold', q: 1 }, b.h]); } }
    if (h?.kind === 'sack') for (const q of h.h) out.push([{ type: 'coin', q: 1 }, q]);
    if (h?.kind === 'art') { h.item.q = Math.max(0.3, h.item.q - 0.2 * P.st.fragile); out.push([h.item, { type: h.item.type, mesh: h.mesh }]); }
    if (h?.kind === 'pallet') S.heavy.letGo(); if (h?.kind === 'hook') S.heavy.dropHook();
    P.held = null;
    for (const b of P.bag) out.push([b, null]); P.bag.length = 0; P.bagSlots = 0; P.ch.setBag(0);
    const val = ([i]) => S.level.val(i.type, i.q);
    out.forEach((o) => {
      const [it, hh] = o, a = Math.random() * 6.28, s = 1.5 + Math.random() * 2.6;
      if (it.type !== 'trophy' && it.type !== 'painting' && Math.random() < 0.3) { lost += val(o); if (hh) S.items.kill(hh); return; }
      S.items.drop(it, P.pos.x, 0.9, P.pos.z, Math.cos(a) * s, 2 + Math.random() * 2.5, Math.sin(a) * s, { h: hh || undefined, hold: 1.6 });
    });
    if (lost > 0) S.floatP(`没收 -${money(lost)}`, 'bad', 1); if (out.length) S.audio.play('drop');
  }

  // ---------------------------------------------------------------- 每帧
  update(dt) {
    const S = this.S, P = S.player, h = P.held, btn = S.input.btn('throw');
    if (this.comboT > 0 && (this.comboT -= dt) <= 0) { this.combo = 0; this.streak = 0; this._flushGain(); }
    if (S.phase === 'play' && !P.grab && !P.busy?.lock) {
      if (h?.kind === 'sack') this._charge(dt, h, btn);
      else {
        this.prev.visible = false;
        if (h && btn.pressed) this.release();
        else if (!h && P.bag.length && btn.down) { if ((this.dumpT += dt) > 0.7) { this.dumpT = -9; this._dump(); } } else this.dumpT = 0;
      }
      this._pickup(); this._dock(dt);
    }
    const k = P.held;
    if (k?.kind === 'stack') this._tower(dt, k); else if (k?.kind === 'sack') this._sackFollow(dt, k); else if (k?.kind === 'art') this._artFollow(dt, k);
    if (this.cashT > 0 && (this.cashT -= dt) <= 0) this._flushCash();
  }
  _dump() { const S = this.S, P = S.player; while (P.bag.length) { const b = P.unstow(P.bag.length - 1), a = Math.random() * 6.28; S.items.drop(b, P.pos.x, 0.8, P.pos.z, Math.cos(a) * 1.3 + Math.sin(P.yaw) * 1.5, 1.5, Math.sin(a) * 1.3 + Math.cos(P.yaw) * 1.5, { hold: 3 }); } S.audio.play('drop'); S.floatP('倒空背包', 'info', 0.9); }
  /** 小件靠近自动捡 */
  _pickup() {
    const S = this.S, P = S.player; if (P.inv > 1.2) return;
    for (let i = S.items.loose.length - 1; i >= 0; i--) {
      const l = S.items.loose[i]; if (!SMALL.has(l.type) || l.hold > 0 || l.y > 0.8) continue;
      if ((l.x - P.pos.x) ** 2 + (l.z - P.pos.z) ** 2 > 1.35 || !P.canStow(l.type)) continue;
      S.items.remove(l, true); P.stow(l.item); S.items.launch(l.h, _a.set(l.x, l.y, l.z), (o) => P.back(o), { dur: 0.24, arc: 0.5, s1: 0.65, done: (q) => { S.items.kill(q); P.bagPop = 1; } });
      S.audio.play(l.type === 'cash' ? 'cash' : 'pickup', { vol: 0.6 }); S.onTake?.(l.type);
    }
  }
  /** 车尾自动卸货：连珠炮，越卸越快 */
  _dock(dt) {
    const S = this.S, P = S.player, V = S.van;
    if (!V.inZone(P.pos.x, P.pos.z)) { this.unRate = 0.11; this.unT = 0; this.zoneFull = false; this.unN = 0; this.debt = 0; return; }
    const h = P.held; if (h?.charge > 0) return;
    if ((this.unT -= dt) > 0) return;
    const rate = () => 1 + Math.min(1.2, (this.unN || 0) * 0.03);
    const step = () => { this.unT = this.unRate; this.unRate = Math.max(0.026, this.unRate * 0.93); this.unN = (this.unN || 0) + 1; };
    const rest = () => { const L = P.bag.slice(); if (h?.kind === 'stack') for (let i = 1; i < h.bars.length; i++) L.push({ type: 'gold', q: 1 }); if (h?.kind === 'sack') for (let i = 1; i < h.h.length; i++) L.push({ type: 'coin', q: 1 }); return L; };
    if (h?.kind === 'stack' && h.bars.length) {
      const b = h.bars[h.bars.length - 1]; this._barPos(h, h.bars.length - 1, _a); const r = V.load('gold', { from: _a, h: b.h, arc: 0.6, dur: 0.32, rest });
      if (!r) return this._refused(); h.bars.pop(); S.items.tint(b.h, null); S.audio.play('unload', { rate: rate() }); S.audio.play('gold', { vol: 0.5, rate: rate() }); this._gain(r, '+', 0.95); step(); return;
    }
    if (h?.kind === 'sack' && !h.lift && !S.input.btn('throw').down) {
      P.ch.anchors.shoulder.getWorldPosition(_a); const r = V.load('coin', { from: _a, h: h.h[h.h.length - 1], arc: 0.6, rest }); if (!r) return this._refused();
      h.h.pop(); if (!h.h.length) P.held = null; S.audio.play('unload'); S.audio.play('land', { vol: 0.5 }); this._gain(r, '+', 1); step(); this.unT = 0.18; return;
    }
    if (TRIAL && S.chase.linger()) return; // 响铃后先等一下，让人来得及抱着扑上车
    if (h?.kind === 'art' && !h.lift) {
      const it = h.item, r = V.load(it.type, { q: it.q, trophy: it.trophy, seed: it.seed, from: h.mesh.position, h: { type: it.type, mesh: h.mesh }, dur: 0.6, arc: 0.5, spin: 0, rest }); if (!r) return this._refused();
      P.held = null; S.audio.play('unload'); S.audio.play(it.trophy ? 'rare' : it.q >= 0.99 ? 'stepdone' : 'land'); S.fx.emit('star', _a.copy(h.mesh.position), it.trophy ? 24 : 12, { speed: 3, up: 3 });
      this._gain(r, it.q >= 0.99 ? '完好无损！+' : '+', 1.25); if (it.trophy) S.ui.toast(`「${S.run.place.trophy.name}」已装车，活着带回去才算数`, 'gold', 2600); step(); this.unT = 0.35; return;
    }
    if (P.bag.length && !this.zoneFull) {
      let k = 0, bd = -1; P.bag.forEach((b, i) => { const d = S.level.val(b.type, b.q) / LOOT[b.type].weight; if (d > bd) { bd = d; k = i; } });
      const b = P.bag[k]; P.back(_a); const r = V.load(b.type, { q: b.q, from: _a, arc: 0.8, dur: 0.34, rest: () => P.bag.filter((o) => o !== b) });
      if (!r) { this.zoneFull = true; return this._refused(); }
      P.unstow(k); S.audio.play('unload', { rate: rate(), vol: 0.8 }); if (b.type === 'cash') { this.cashFloat += r.net; this.cashT = 0.22; } else this._gain(r, `${LOOT[b.type].name} +`, 0.95); step();
      if (!P.bag.length) S.audio.play('total', { vol: 0.5 });
    }
  }
  /** 飘出净增值。整批换货时第一件可能先亏后赚，亏的部分记账，从后面的飘字里扣 */
  _gain(r, head, size) { const v = r.net + this.debt; if (v <= 0) { this.debt = v; return; } this.debt = 0; this.S.floatV(head + money(v), 'gold', size); }
  _flushCash() { this.cashFloat += this.debt; this.debt = 0; if (this.cashFloat > 0) { this.S.floatV(`+${money(this.cashFloat)}`, 'good', 1.05); this.cashFloat = 0; } }
  _refused() { this.unT = 1.2; this.S.refuse(); }
}
const _m4 = new THREE.Matrix4(), _tc = new THREE.Color();
const _tint = (k, t) => { const p = 0.75 + 0.25 * Math.sin(t * 22); return '#' + _tc.setRGB(1, 1 - k * 0.62 * p, 1 - k * 0.75 * p).getHexString(); };
export { slotsOf, damp };
