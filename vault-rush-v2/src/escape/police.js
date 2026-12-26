// 警车：尾随 → 夹击 → 侧撞 / 前方别车 → 被甩翻。速度始终参照玩家做橡皮筋，压迫感与公平兼顾。
import * as THREE from 'three';
import { createPolice } from '../art/vehicles.js';
import { clamp, damp } from '../core/util.js';
import { Mirror } from './mirror.js';
import { mirrored } from './reflect.js';

const KIND = {
  car: { hw: 0.98, hl: 2.25, h: 1.5, hp: 2, mass: 1, dmg: 6, loss: 0.012 },
  suv: { hw: 1.05, hl: 2.45, h: 2.0, hp: 3, mass: 1.35, dmg: 8, loss: 0.016 },
  truck: { hw: 1.25, hl: 3.1, h: 2.7, hp: 5, mass: 2.1, dmg: 12, loss: 0.022 },
};
const WASH = [1, 0.6, 0.3];
const _dummy = { aim: 1, phase: 0 };
const _ax = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);

export class Police {
  constructor(g) {
    this.g = g; this.list = []; this.pool = { car: [], suv: [], truck: [] };
    this.cool = 0; this.kills = 0; this.bust = 0; this.boxed = 0; this.near = 0; this.oils = [];
    this.root = new THREE.Group(); g.scene.add(this.root);
    // 先备好常用数量，避免中途建模
    for (let i = 0; i < 4; i++) this._mesh('car', true);
    if (g.heat > 0.3) for (let i = 0; i < 2; i++) this._mesh('suv', true);
    if (g.heat > 0.6) this._mesh('truck', true);
  }
  _mesh(kind, warm) {
    let m = warm ? null : this.pool[kind].pop();
    if (!m) { m = createPolice({ kind }); m.root.visible = false; this.root.add(m.root); Mirror.show(m.root); mirrored(m.root); if (warm) this.pool[kind].push(m); }
    return m;
  }
  _free(p) { p.mesh.root.visible = false; this.pool[p.kind].push(p.mesh); p.gone = true; }

  add(kind, o) {
    const K = KIND[kind];
    const p = { kind, K, mesh: this._mesh(kind), hw: K.hw, hl: K.hl, hp: K.hp, s: 0, x: 0, y: 0, v: 0, vx: 0, yaw: 0, roll: 0, mode: 'tail', t: 0, side: 0, slip: 0, hit: 0, q: new THREE.Quaternion(), spin: 0, vy: 0, gone: false, phase: Math.random() * 6, aim: 1 + Math.random(), flash: 0, ...o };
    p.mesh.root.visible = true; p.mesh.root.scale.setScalar(1);
    this.list.push(p);
    return p;
  }
  park(s, x, yaw) { this.add('car', { s, x, yaw, mode: 'parked' }); }
  get active() { let n = 0; for (const p of this.list) if (p.mode !== 'wreck' && p.mode !== 'parked') n++; return n; }

  /** 从身后、或从前方横街杀出一辆 */
  spawn(front = false) {
    const g = this.g, h = g.heat, r = g.rng();
    const kind = r < (h - 0.65) * 0.5 ? 'truck' : r < (h - 0.2) * 0.7 ? 'suv' : 'car';
    const sd = g.rng.chance(0.5) ? 1 : -1;
    const p = front
      ? this.add(kind, { s: g.van.s + 62, x: sd * (g.track.half(g.van.s + 62) + 9), v: g.van.v * 0.8, vx: -sd * 9, mode: 'join', side: sd, yaw: -sd * 1.1 })
      : this.add(kind, { s: g.van.s - 36, x: sd * g.track.half(g.van.s) * 0.45, v: g.van.v + 17, side: sd });
    if (this.active <= 1 || g.rng.chance(0.3)) g.audio.play('siren', { vol: 0.7 });
    return p;
  }

  update(dt) {
    const g = this.g, van = g.van, L = this.list;
    this.cool -= dt;
    const want = g.over || g.fin.leash(_dummy) !== null ? 0 : Math.round(g.plan.police(van.s) * (1.9 + g.heat * 3) + g.extraCops);
    if (g.rookie && (!this.lead || this.lead.gone || this.lead.mode === 'wreck')) { let b = null; for (const p of L) if (p.mode !== 'wreck' && p.mode !== 'parked' && (!b || Math.abs(p.s - van.s) < Math.abs(b.s - van.s))) b = p; this.lead = b; }
    if (this.active < Math.min(want, g.rookie ? 3 : 6) && this.cool <= 0 && !g.noSpawn) {
      this.spawn(!g.rookie && g.plan.at(van.s).type === 'chase' && g.rng.chance(0.35));
      this.cool = this.active < 2 ? 1.1 : 2.5 - g.heat;
    }
    let near = 0, close = 99, n = 0;
    for (let i = 0; i < L.length; i++) {
      const p = L[i];
      p.t += dt; p.hit = Math.max(0, p.hit - dt); p.flash = Math.max(0, p.flash - dt);
      if (p.mode === 'wreck') this._wreck(p, dt);
      else if (p.mode === 'parked') this._parked(p);
      else { this._think(p, dt); this._move(p, dt); this._versusVan(p); if (p.mode !== 'wreck') this._versusWorld(p); }
      const gap = p.s - van.s;
      if (gap < -110 || (gap < -18 && (p.mode === 'wreck' || p.mode === 'parked')) || p.t > 4.5 && p.mode === 'wreck') this._free(p);
      if (p.gone) continue;
      if (p.mode !== 'wreck' && p.mode !== 'parked') { const d = Math.hypot(gap * 0.7, p.x - van.x); if (d < 6.5) near++; if (Math.abs(gap) < close) close = Math.abs(gap); }
      this._draw(p, dt);
      L[n++] = p;
    }
    L.length = n;
    this._apart();
    this._oil(dt);
    this.near = near; this.close = close;
    this._box(dt, near);
  }

  // ---------- 决策 ----------
  _think(p, dt) {
    const g = this.g, van = g.van, h = g.heat;
    if (p.slip > 0) return;
    const flankers = this.list.reduce((a, q) => a + (q !== p && (q.mode === 'flank' || q.mode === 'wind' || q.mode === 'ram')), 0);
    switch (p.mode) {
      case 'join': if (Math.abs(p.x) < g.track.half(p.s) - 1.6 || p.t > 1.6) this._set(p, g.rng.chance(0.5 + h * 0.3) ? 'front' : 'tail'); break;
      case 'tail': { // 卡车又高又长，尾随时留在镜头后面（后视镜里看），不挡住面包车
        p.ts = van.s - (6.2 + p.aim * 1.6 + (p.kind === 'truck' ? 3.6 : 0)); p.tx = van.x + p.side * (1.9 + Math.sin(g.t * 0.9 + p.phase) * 0.9);
        if (g.rookie && (p !== this.lead || !g.ramOK)) { p.ts -= p === this.lead ? 4.5 : 11 + p.aim * 3; p.t = 0; break; } // 首次撤离：教学没播完不动手，其余警车只在后面压阵
        if (p.t > (1.1 - h * 0.5) * p.aim && van.s - p.s < 14 && !g.over && flankers < (h > 0.45 ? 2 : 1)) {
          // 两侧都被占就去前面别车
          const used = this.list.find((q) => q !== p && (q.mode === 'flank' || q.mode === 'wind' || q.mode === 'ram'));
          if (used && used.side === p.side) p.side = -p.side;
          const front = !this.list.some((q) => q.mode === 'front') && g.rng.chance(0.12 + h * 0.3);
          this._set(p, front ? 'front' : 'flank');
        }
        break;
      }
      case 'flank': {
        const room = g.track.half(van.s) - van.x * p.side; // 这一侧还剩多宽
        if (room < 3.1) p.side = -p.side;
        p.ts = van.s + 0.4; p.tx = van.x + p.side * (van.hw + p.hw + 0.95);
        if (Math.abs(p.s - p.ts) < 2.6 && Math.abs(p.x - p.tx) < 1.7) { p.hold = (p.hold || 0) + dt; if (p.hold > (0.45 - h * 0.15) * p.aim) this._set(p, 'wind'); }
        if (p.t > 5) this._set(p, 'tail');
        break;
      }
      case 'wind': // 蓄力：先往外让一下，警灯爆闪 + 屏幕边缘警告
        if (!p.warned) { p.warned = true; g.ramWarn(p.side); g.audio.play('siren', { vol: 0.5, rate: 1.25, pan: p.side * 0.7 }); }
        p.flash = 0.2; p.ts = van.s + 0.5; p.tx = van.x + p.side * (van.hw + p.hw + 1.7);
        if (p.t > 0.62 - h * 0.12) { this._set(p, 'ram'); g.audio.play('whoosh', { vol: 0.5, pan: p.side * 0.6 }); }
        break;
      case 'ram':
        p.ts = van.s + 0.3; p.tx = van.x - p.side * 3; p.flash = 0.2;
        if (p.t > 0.75) this._set(p, 'tail');
        break;
      case 'front': // 冲到前面，减速堵路
        p.ts = van.s + 15 - Math.min(8, Math.max(0, p.t - 2) * 3.4); p.tx = p.s > van.s + 6 ? van.x : van.x + p.side * 3;
        if (p.s > van.s + 5 && !p.told) { p.told = true; g.warn('前车急刹', 'up', 1.3); }
        if (p.t > 6.5) this._set(p, 'tail');
        break;
    }
    // 终局机关附近收队：不再缠斗，排在玩家身后，等着被火车 / 卷帘门 / 断桥拦下
    const lim = g.fin.leash(p); p.stop = null;
    if (lim !== null && p.mode !== 'halt') {
      if (p.mode !== 'tail') this._set(p, 'tail');
      p.t = 0; p.ts = Math.min(p.ts ?? lim, lim); p.stop = g.fin.stopAt(p);
      if (p.s > van.s - 5) p.tx = van.x + (Math.sign(p.x - van.x) || p.side || 1) * 3.6;
    }
  }
  _set(p, mode) { p.mode = mode; p.t = 0; p.hold = 0; p.warned = false; p.told = false; }

  _move(p, dt) {
    const g = this.g, van = g.van, o = g.track.at(p.s);
    if (p.slip > 0) {
      p.slip -= dt; p.v = damp(p.v, p.cash ? 5 : 9, 2.2, dt); p.vx = damp(p.vx, Math.sin(p.t * 9 + p.phase) * 3, 3, dt); p.yaw += (p.cash ? 0 : 7) * dt * (p.phase > 3 ? 1 : -1) * Math.min(1, p.slip);
    } else {
      // 纵向：朝目标位置追，封顶不超过空载车速太多；玩家开氮气时就追不上
      const err = (p.ts ?? van.s - 8) - p.s, cap = van.top0 * (1.3 + g.heat * 0.08);
      let want = clamp(van.v + clamp(err * 1.7, -15, 17), 5, cap); const brake = p.stop != null && (p.stop - p.s) * 1.9 < want;
      if (brake) { want = Math.max(0, (p.stop - p.s) * 1.9); if (p.v > 6 && Math.random() < dt * 30) g.fx.emit('smoke', p.s - 1.6, p.x, 0.2, 1, { drag: 0.2, size: 0.8, up: 0.8, color: '#eadfd0' }); }
      p.v += clamp(want - p.v, -(brake ? 62 : 30) * dt, 20 * dt);
      const fast = p.mode === 'ram' ? 11.5 : 6.2 + g.heat * 1.4;
      let tx = p.tx ?? p.x;
      // 主动绕开前方障碍与车流；贴着玩家打架时会分心
      const dodge = this._ahead(p); if (dodge) tx = p.x + dodge * 3.4;
      const vx = clamp((tx - p.x) * (p.mode === 'ram' ? 9 : 2.6), -fast, fast);
      p.vx += clamp(vx - p.vx, -(p.mode === 'ram' ? 46 : 26) * dt, (p.mode === 'ram' ? 46 : 26) * dt);
      p.yaw = damp(p.yaw, Math.atan2(p.vx, Math.max(9, p.v)) * 1.15, 10, dt);
    }
    p.s += p.v * dt; p.x += p.vx * dt + o.k * p.v * p.v * 0.04 * dt;
    p.roll = damp(p.roll, -p.vx * 0.012, 6, dt);
    const lim = o.w + g.margin(p.s, Math.sign(p.x)) - p.hw;
    if (Math.abs(p.x) > lim && p.mode !== 'join') { const sd = Math.sign(p.x); if (p.vx * sd > 6 && p.hit > 0) this._damage(p, 1, -sd, '警车撞墙'); p.x = sd * lim; p.vx *= -0.25; if (Math.random() < dt * 20) g.fx.emit('spark', p.s, p.x + sd * p.hw, 0.6, 2, { drag: 0.8, speed: 3 }); }
    // 坡道与地形：警车也会被坡道弹起来
    const gr = g.ground(p.s, p.x); p.y = gr > p.y ? gr : Math.max(gr, p.y - 9 * dt);
  }
  /** 返回需要让开的方向；专注撞人时有概率看不见 */
  _ahead(p) {
    if (p.mode === 'ram' || (p.mode === 'wind' && p.phase > 2)) return 0;
    const g = this.g, look = 6 + p.v * 0.62;
    const check = (o, hw) => { const ds = o.s - p.s; return ds > 0 && ds < look && Math.abs(o.x - p.x) < hw + p.hw + 0.35 ? Math.sign(p.x - o.x) || 1 : 0; };
    if (p.blind === undefined) p.blind = g.rng.chance(0.15); // 每辆车有个"新手司机"概率
    if (p.blind) return 0;
    for (const o of g.obs.list) if (!o.def.pick && o.kind !== 'ramp' && o.kind !== 'cone' && o.kind !== 'spikes') { const r = check(o, o.hw); if (r) return r; }
    for (const c of g.traffic.list) { const r = check(c, c.t.hw); if (r) return r; }
    for (const q of this.list) if (q.mode === 'parked') { const r = check(q, 2.2); if (r) return r; }
    return 0;
  }

  // ---------- 碰撞 ----------
  _versusVan(p) {
    const g = this.g, van = g.van, ds = p.s - van.s, dx = p.x - van.x;
    const as = Math.abs(ds) - p.hl - van.hl, ax = Math.abs(dx) - p.hw - van.hw;
    if (as > 0 || ax > 0 || van.h > p.K.h * 0.8 || g.over) { if (as < 0 && ax < 0 && van.h > p.K.h * 0.8 && p.hit <= 0) { p.hit = 1; this._damage(p, 2, Math.sign(dx) || 1, '从天而降'); } return; }
    const sd = Math.sign(dx) || p.side || 1;
    if (ax > as) { // 侧向接触
      const into = -p.vx * sd, mine = van.vx * sd; // 各自朝对方的速度
      van.x += sd * ax * 0.45; p.x -= sd * ax * 0.55;
      if (p.hit > 0) return;
      p.hit = 0.45;
      if (mine > into + 1.2 && mine > 3.2 || van.boosting && mine > 1.5) { // 玩家主动撞回去
        p.vx = sd * (7 + mine * 0.6) / p.K.mass; van.vx = -sd * 1.5;
        g.crash({ dmg: 1.5, loss: 0, shake: 0.4, at: [van.s, van.x + sd * 1.1, 0.9], side: sd, light: true });
        this._damage(p, van.boosting ? 2 : 1, sd, '反撞');
        if (p.mode !== 'wreck') this._set(p, 'tail');
      } else if (p.mode === 'ram' || into > 5) {
        van.vx = -sd * (6.4 + p.K.mass * 1.4); van.push = 0.3; van.v *= 0.94; p.vx = sd * 3;
        g.crash({ dmg: p.K.dmg, loss: p.K.loss, shake: 0.5 + p.K.mass * 0.12, at: [van.s + ds * 0.4, van.x + sd * 1.1, 0.9], side: sd });
        this._set(p, 'tail');
      } else { van.vx -= sd * 2; p.vx += sd * 3; g.audio.play('scrape', { vol: 0.4, pan: sd * 0.5 }); g.fx.emit('spark', van.s, van.x + sd * 1.05, 0.7, 4, { drag: 0.8, speed: 4 }); }
    } else if (ds > 0) { // 追尾前车
      van.s += as * 0.5; const rel = van.v - p.v;
      if (p.hit > 0) { van.v = Math.min(van.v, p.v + 1); return; }
      p.hit = 0.6;
      if (van.boosting) { p.v = van.v * 1.15; this._damage(p, 3, Math.sign(dx) || 1, '顶飞'); van.v *= 0.96; g.engine.shake(0.4); return; }
      van.v = p.v * 0.86; p.v += 5;
      g.crash({ dmg: 5 + Math.max(0, rel) * 0.35, loss: 0.014, shake: 0.5, at: [van.s + van.hl, van.x, 0.9], side: sd });
      this._damage(p, 1, sd, '追尾');
    } else { // 被顶屁股
      p.s += as * 0.6; const rel = p.v - van.v; p.v = van.v * 0.94;
      if (p.hit > 0) return; p.hit = 0.9;
      van.v += 2.2; g.crash({ dmg: 3 + Math.max(0, rel) * 0.15, loss: 0.013, shake: 0.35, at: [van.s - van.hl, van.x, 0.9], side: sd });
    }
  }
  /** 撞上障碍 / 车流就报销 */
  _versusWorld(p) {
    const g = this.g, why = g.fin.blocks(p);
    if (why) { this.kill(p, g.fin.side ? -g.fin.side : 1, why); g.engine.shake(0.4); p.vs = 3; p.vx = -g.fin.side * 16; return; }
    for (const o of g.obs.list) {
      if (o.def.pick || o.kind === 'ramp' || o.dead) continue;
      if (Math.abs(o.s - p.s) > o.hl + p.hl || Math.abs(o.x - p.x) > o.hw + p.hw - 0.2 || p.y > o.h || o.y > 2) continue;
      if (o.kind === 'spikes') { if (!o.cops) o.cops = new Set(); if (!o.cops.has(p)) { o.cops.add(p); p.slip = 1.6; this._damage(p, 1, Math.sign(p.vx) || 1, '自己人的钉刺'); } if (p.mode === 'wreck') return; continue; }
      if (!o.def.solid) { o.dead = true; g.bodies.add(o.pool, o.s, o.x, o.def.y, { vs: p.v * 0.9, vx: (o.x - p.x) * 3, vy: 6, spin: o.def.spin, scale: o.scale, lift: 0.4 }); }
      if (o.def.dmg > 5) return this.kill(p, Math.sign(p.x - o.x) || 1, '警车撞路障');
    }
    for (const c of g.traffic.list) {
      if (c.dead || Math.abs(c.s - p.s) > c.t.hl + p.hl || Math.abs(c.x - p.x) > c.t.hw + p.hw - 0.25) continue;
      if (!c.t.big) { c.dead = true; g.bodies.add(c.t.pool, c.s, c.x, 0.4, { vs: p.v * 0.7, vx: (c.x - p.x) * 3, vy: 6, spin: 5, lift: 0.7, yaw: c.yaw, life: 3 }); }
      const sd = Math.sign(p.x - c.x) || 1;
      if (c.t.big || p.hp <= 1) return this.kill(p, sd, '警车撞车');
      this._damage(p, 1, sd, '警车撞车'); p.vx = sd * 5; p.v *= 0.82; g.audio.play('hit', { vol: 0.5 }); g.fx.emit('glass', c.s, c.x, 1, 8, { drag: 0.6, speed: 5 }); return; // 皮实的警车能扛一次
    }
    for (const q of this.list) if (q.mode === 'parked' && Math.abs(q.s - p.s) < 3.2 && Math.abs(q.x - p.x) < 2.8) { this.kill(q, Math.sign(q.x - p.x) || 1, null); return this.kill(p, Math.sign(p.x - q.x) || 1, '撞自家路障'); }
  }
  _parked(p) {
    const g = this.g, van = g.van;
    if (Math.abs(p.s - van.s) > p.hw + van.hl || Math.abs(p.x - van.x) > p.hl + van.hw - 0.25 || van.h > 1.2) return;
    const sd = Math.sign(p.x - van.x) || 1, nitro = van.boosting;
    van.v *= nitro ? 0.86 : 0.45; van.vx = -sd * 5; van.push = 0.25;
    g.crash({ dmg: nitro ? 7 : 17, loss: nitro ? 0.015 : 0.04, shake: 0.9, at: [van.s + van.hl, van.x, 1], side: sd, heavy: true });
    this.kill(p, sd, '撞穿路障');
  }
  /** 警车互相分开；玩家变道时不至于叠成一坨 */
  _apart() {
    const L = this.list;
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const a = L[i], b = L[j]; if (a.mode === 'wreck' || b.mode === 'wreck' || a.mode === 'parked' || b.mode === 'parked') continue;
      const ds = b.s - a.s, dx = b.x - a.x; if (Math.abs(ds) > 5.2 || Math.abs(dx) > 2.3) continue;
      const sx = Math.sign(dx) || 1, px = (2.3 - Math.abs(dx)) * 0.22; a.x -= sx * px; b.x += sx * px;
      const ss = Math.sign(ds) || 1; a.s -= ss * 0.03; b.s += ss * 0.03;
    }
  }

  // ---------- 受损与翻车 ----------
  _damage(p, n, dir, why) {
    if (p.mode === 'wreck') return;
    p.hp -= n;
    if (p.hp <= 0) this.kill(p, dir, why); else this.g.fx.emit('smoke', p.s, p.x, 1, 4, { drag: 0.7, size: 0.7 });
  }
  kill(p, dir, why) {
    if (p.mode === 'wreck') return;
    const g = this.g, wasParked = p.mode === 'parked', gap = p.s - g.van.s;
    p.mode = 'wreck'; p.t = 0; p.vy = 8.5 + Math.random() * 2.5; p.vs = wasParked ? g.van.v * 0.9 : Math.max(p.v, 8) * 0.86; p.vx = dir * (4 + Math.random() * 4); p.spin = 7 + Math.random() * 3;
    p.dir = dir; p.y = Math.max(p.y, 0.2); p.q.setFromAxisAngle(Y, -p.yaw); p.boomed = false;
    if (!why) { g.explode(p.s, p.x, 0.8); return; }
    this.kills++;
    if (gap > -24 && gap < 60) g.onWreck(p, why, wasParked);
    this.cool = Math.max(this.cool, 1.7 - g.heat * 0.8);
  }
  _wreck(p, dt) {
    const g = this.g;
    p.vy -= 20 * dt; p.y += p.vy * dt; p.s += p.vs * dt; p.x += p.vx * dt;
    if (p.y < 0) {
      p.y = 0;
      if (p.vy < -3) { p.vy *= -0.4; p.spin *= 0.7; if (!p.boomed) { p.boomed = true; g.explode(p.s, p.x, 1.25); } else { g.fx.emit('spark', p.s, p.x, 0.3, 8, { drag: 0.6, speed: 6 }); g.audio.play('hit', { vol: 0.35 }); } } else p.vy = 0;
    }
    if (p.y === 0) { const f = Math.exp(-1.7 * dt); p.vs *= f; p.vx *= f; p.spin *= Math.exp(-3 * dt); }
    _ax.set(0.55, 0, -p.dir).normalize(); p.q.premultiply(_q.setFromAxisAngle(_ax, p.spin * dt));
    if (Math.random() < dt * 26) g.fx.emit(p.boomed ? 'fire' : 'smoke', p.s, p.x, p.y + 0.8, 1, { drag: p.vs / Math.max(1, g.van.v), size: 0.8, up: 2 });
  }

  // ---------- 漏油与撒钱 ----------
  oil(s, x) { this.oils.push({ s, x, t: 0 }); }
  _oil(dt) {
    const g = this.g;
    for (let i = this.oils.length - 1; i >= 0; i--) {
      const o = this.oils[i]; o.t += dt;
      if (o.t > 7) { this.oils.splice(i, 1); continue; }
      for (const p of this.list) if (p.mode !== 'wreck' && p.mode !== 'parked' && p.slip <= 0 && Math.abs(p.s - o.s) < 3.6 && Math.abs(p.x - o.x) < 3.6) {
        p.slip = 2.4; p.cash = false; g.audio.play('policespin', { vol: 0.8 }); this._damage(p, 2, p.phase > 3 ? 1 : -1, '漏油打滑');
      }
    }
  }
  /** 撒钱：身后 40 米内的警车被人群和钞票挡住 */
  cashStun() {
    const g = this.g; let n = 0;
    for (const p of this.list) if (p.mode !== 'wreck' && p.mode !== 'parked') {
      const gap = g.van.s - p.s;
      if (gap > 1 && gap < 42) { p.slip = 4; p.cash = true; p.hold = 0; p.mode = 'tail'; p.t = 0; n++; }
      else if (gap <= 1 && gap > -3) { p.vx = Math.sign(p.x - g.van.x) * 7; this._set(p, 'tail'); }
    }
    if (n) g.audio.play('policespin', { vol: 0.6 });
    return n;
  }
  /** 低速被围：累计 3 秒就被逼停 */
  _box(dt, near) {
    const g = this.g, van = g.van;
    const slow = van.v < van.top0 * 0.5 && !g.over && g.t > 6;
    if (slow && near >= 2) this.bust += dt / 3; else this.bust -= dt * (van.boosting ? 1.6 : 0.5);
    this.bust = clamp(this.bust, 0, 1);
    if (this.bust >= 1) g.lose('box');
  }

  /** 比它离面包车更近的警车有几辆：扫光逐辆减弱，几辆叠在一起时路面才不会糊成一片品红 */
  _rank(p) { const s = this.g.van.s, d = Math.abs(p.s - s); let n = 0; for (const o of this.list) if (o !== p && o.mode !== 'wreck' && Math.abs(o.s - s) < d) n++; return n; }

  _draw(p, dt) {
    const g = this.g, r = p.mesh.root, T = g.track;
    if (p.mode === 'wreck') {
      const o = T.at(p.s); r.position.set(o.x - Math.cos(o.h) * p.x, o.y + p.y + Math.abs(Math.sin(p.t * p.spin * 0.6)) * 0.3, o.z + Math.sin(o.h) * p.x);
      r.quaternion.copy(_q2.setFromAxisAngle(Y, o.h)).multiply(p.q);
    } else T.place(r, p.s, p.x, p.y, p.yaw, p.y > 0.2 ? 0.12 : 0, p.roll);
    p.mesh.animate(dt, { speed: p.mode === 'parked' ? 0 : p.v, steer: clamp(p.vx * 0.1, -1, 1), siren: p.mode === 'wreck' ? 0 : p.flash > 0 ? 2 : 1, wash: WASH[Math.min(2, this._rank(p))], damage: p.mode === 'wreck' ? 1 : clamp(1 - p.hp / p.K.hp, 0, 1) });
    if (p.mode === 'wreck') return;
    g.fx.blob(p.s, p.x, p.y, p.yaw, p.hw * 2, p.hl * 2);
  }
}
