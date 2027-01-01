import { hitCop } from './cross.js';
// 警车：尾随 → 夹击 → 侧撞 / 前方别车 → 被甩翻。速度始终参照玩家做橡皮筋，压迫感与公平兼顾。
import * as THREE from 'three';
import { createPolice } from '../art/vehicles.js';
import { ROAD_VIEW as K } from '../data/tune/escape.js';
import { thinCop, isNear } from './lod.js';
import { clamp, damp, lerp, makeRng } from '../core/util.js';
import { L } from '../i18n.js';
import { OVER, CROSS, CHASER as C } from '../data/tune.js';
import { Squad } from './squad.js';
import { Mirror } from './mirror.js';
import { mirrored } from './reflect.js';
import { Body, COP, VAN } from './hull.js';
import { CHUNK } from './routes.js';

const KIND = {
  car: { hw: 0.98, hl: 2.31, h: 1.5, hp: 2, mass: 1, dmg: 6, loss: 0.012 },
  suv: { hw: 1.05, hl: 2.5, h: 2.0, hp: 3, mass: 1.35, dmg: 8, loss: 0.016 },
  truck: { hw: 1.25, hl: 3.14, h: 2.7, hp: 5, mass: 2.1, dmg: 12, loss: 0.022 },
};
const WASH = [1, 0.6, 0.3];
const MASS = 2.2; // 面包车平时多重
const _dummy = { aim: 1, phase: 0 };
const OFFS = [-2.2, 2.2, -3.8, 3.8, -5.6, 5.6, -7.6, 7.6]; // 换线时逐个试的横向距离

export class Police {
  constructor(g) {
    this.g = g; this.spark = makeRng(104); this.list = []; this.pool = { car: [], suv: [], truck: [] };
    this.cool = 0; this.kills = 0; this.bust = 0; this.boxed = 0; this.near = 0;
    this.root = new THREE.Group(); g.scene.add(this.root);
    const road = g.api?.parcel && !g.rookie ? C.road : null;
    this.base = road?.base[g.run.rank] ?? C.base; this.front = road?.front[g.run.rank] ?? C.front;
    this.gap = road?.gap ?? C.gap; this.cargo = road?.cargo ?? 1; this.hit = road?.hit[g.run.rank] ?? 1; this.brake = road?.brake ?? 1;
    if(road?.hot?.[g.run.rank] != null) { const [a,b] = road.fade; this.hit = lerp(this.hit,road.hot[g.run.rank],clamp((g.heat-a)/(b-a),0,1)); }
    this.squad = new Squad(g); // 两三辆一起上的配合
    // 先备好常用数量，避免中途建模
    this.warm(4);
    if (g.heat > 0.3) for (let i = 0; i < 2; i++) this._mesh('suv', true);
    if (g.heat > 0.6) this._mesh('truck', true);
  }
  /** 先把 n 辆警车的模型备好（编排里有封锁线的，escape.js 排完路再叫一次） */
  warm(n) { while (this.pool.car.length < n) this._mesh('car', true); }
  _mesh(kind, warm) {
    let m = warm ? null : this.pool[kind].pop() || this.g.storm?.reclaim(kind);
    if (!m) { m = createPolice({ kind }); m.root.visible = false; this.root.add(m.root); Mirror.show(m.root); mirrored(m.root); m.far = thinCop(m); if (warm) this.pool[kind].push(m); }
    return m;
  }
  _free(p) { p.gone = true; if (!this.g.storm?.hold(p)) this.back(p); }
  back(p) { p.mesh.open(0); p.mesh.root.visible = false; this.pool[p.kind].push(p.mesh); }

  add(kind, o) {
    const K = KIND[kind];
    const p = Object.assign(new Body(COP), { kind, K, mesh: this._mesh(kind), hw: K.hw, hl: K.hl, hh: K.h / 2, hp: K.hp, mass: K.mass, roll: 0, mode: 'tail', t: 0, side: 0, slip: 0, spin: 0, phase: this.g.rng() * 6, duty: null, next: null, lunge: 0, aim: 1 + this.g.rng(), flash: 0, eye: 0, av: null, room: 99, seeV: 0, blind: this.g.rng.chance(this.g.rookie ? 0.24 : C.blind), ...o }); // blind：有些司机只盯着面包车，不看前面
    p.mesh.root.visible = true; p.mesh.root.scale.setScalar(1);
    this.list.push(p); this.g.solid.add(p);
    return p;
  }
  park(s, x, yaw) { this.add('car', { s, x, yaw, mode: 'parked', mass: 1.6 }); }
  get active() { let n = 0; for (const p of this.list) if (p.mode !== 'wreck' && p.mode !== 'parked') n++; return n; }

  /** 还跟得上的有几辆：被甩开、被撒钱糊住落在后面的不算，新的接着来 */
  _near() { let n = 0; for (const p of this.list) if (p.mode !== 'wreck' && p.mode !== 'parked' && p.s > this.g.van.s - (this.g.rookie ? 110 : C.near)) n++; return n; }
  /** 从身后、或从前方横街杀出一辆 */
  spawn(front = false) {
    const g = this.g, h = g.heat, r = g.rng();
    const kind = r < (h - 0.65) * 0.5 ? 'truck' : r < (h - 0.2) * 0.7 ? 'suv' : 'car';
    const sd = g.rng.chance(0.5) ? 1 : -1;
    const st = front ? this._street() : 0, fs = st || g.van.s + 135, fx = sd * (st ? g.track.half(fs) + 9 : g.track.half(fs) + g.margin(fs, sd) - 1.5); // 近处有横街就从街口冲出来，没有就早早停在前面路边等着
    if(g.ways?.has(fs)) front = false;
    if (front) front = g.solid.free(null, fs, sd * g.track.half(fs), st ? 5 : 2.4, 9, 12); // 冲出来的地方得空着
    let back = g.rookie ? 36 : C.back; if (!front) while (back < 60 && !g.solid.free(null, g.van.s - back, sd * g.track.half(g.van.s) * 0.45, 1.6, 4, 4)) back += 8;
    const p = front
      ? this.add(kind, { s: fs, x: fx, v: st ? 3 : g.van.v * 0.4, vx: st ? -sd * 13 : 0, mode: 'join', side: sd, yaw: st ? -sd * 1.45 : 0, tx: sd * g.track.half(fs) * 0.42, fast: st ? 14 : 5.5 })
      : this.add(kind, { s: g.van.s - back, x: sd * g.track.half(g.van.s) * 0.45, v: g.van.v + 17, side: sd });
    if (this.active <= 1 || g.rng.chance(0.3)) g.audio.play('siren', { vol: 0.7 });
    return p;
  }

  /** 前方 48~92 米内没被横穿车占着的横街，没有返回 0 */
  _street() {
    const g = this.g, s = g.van.s; if (!g.R.cross) return 0;
    for (const c of g.plan.cross) { const at = c * CHUNK + 18, d = at - s; if (d > 48 && d < 92 && !g.traffic.zones.some((z) => Math.abs(z.s - at) < 20)) return at; }
    return 0;
  }

  update(dt) {
    const g = this.g, van = g.van, all = this.list;
    this.cool -= dt;
    // 这一段路该有几辆：按前面 lead 秒的路段算（大喇叭早 10 秒），负的就是晚来
    const want = g.over || g.t < -g.lead || g.fin.leash(_dummy) !== null ? 0 : this._want();
    if (g.rookie && (!this.lead || this.lead.gone || this.lead.mode === 'wreck')) { let b = null; for (const p of all) if (p.mode !== 'wreck' && p.mode !== 'parked' && (!b || Math.abs(p.s - van.s) < Math.abs(b.s - van.s))) b = p; this.lead = b; }
    const life = g.api?.life; if (life?.wait) life.dispatch(want,this._near());
    if (this._near() + (life?.reserved || 0) < Math.min(want, g.rookie ? C.rookie[1] : C.cap) && this.cool <= 0 && !g.noSpawn) {
      this.spawn(!g.rookie && g.plan.police(van.s) > 0.3 && !g.plan.blocked(van.s + 135) && g.rng.chance(this.front));
      this.cool = (this._near() < 2 ? this.gap[0] : this.gap[1] - g.heat) * (g.api?.parcel?.gap ?? 1) * (g.api?.roadkit?.gap ?? 1);
    }
    this.squad.update(dt);
    for (let i = 0; i < all.length; i++) {
      const p = all[i];
      p.t += dt; p.hit = Math.max(0, p.hit - dt); p.flash = Math.max(0, p.flash - dt);
      if (p.mode === 'wreck') this._wreck(p, dt);
      else if (p.mode !== 'parked') { this._think(p, dt); this._move(p, dt); const why = g.fin.blocks(p); if (why) { this.kill(p, g.fin.side ? -g.fin.side : 1, why); g.engine.shake(0.4); p.vs = 3; p.vx = -g.fin.side * 16; } else { this._above(p); this._spiked(p); } }
      const gap = p.s - van.s; p.fit();
      if (gap < (p.river ? -220 : g.rookie || g.over ? -110 : -C.lost) || (!p.river && gap < (g.cam?.mode !== 'chase' ? -60 : p.mode === 'wreck' ? -26 : -18) && (p.mode === 'wreck' || p.mode === 'parked')) || (p.mode === 'wreck' && p.wt > 14 && (gap < -10 || gap > 140))) this._free(p);
    }
  }
  /** 教学那一单，还没教完（或者刚教完几秒） */
  get mild() { const g = this.g; return g.rookie && !(g.ramOK && g.t > C.rookie[3]); }
  /** 这一段路该来几辆。教学那一单照老样子；之后出了起步段，身后至少咬着一辆 */
  _want() {
    const g = this.g, k = g.plan.police(g.van.s + g.lead * g.van.v), n = k * (g.rookie ? C.rookie[this.mild ? 0 : 2] : this.base + g.heat * C.heat) + g.extraCops;
    return Math.round(Math.max(n, k > 0 && !g.rookie ? C.floor : 0) * g.mult.get('police'));
  }
  /** 碰撞都算完之后：画出来、数身边有几辆、判断有没有被围住 */
  draw(dt) {
    const van = this.g.van, all = this.list; let near = 0, close = 99, n = 0;
    for (let i = 0; i < all.length; i++) {
      const p = all[i]; if (p.gone) continue;
      if (!p.away && p.mode !== 'wreck' && p.mode !== 'parked') { const gap = p.s - van.s, d = Math.hypot(gap * 0.7, p.x - van.x); if (d < 6.5) near++; if (Math.abs(gap) < close) close = Math.abs(gap); }
      this._draw(p, dt); all[n++] = p;
    }
    all.length = n; this.near = near; this.close = close; this._box(dt, near);
  }

  // ---------- 决策 ----------
  _think(p, dt) {
    const g = this.g, van = g.van, h = g.heat;
    if (g.mods.first('police', p, dt) || p.slip > 0) return;
    if(g.ways?.route(p,dt)) return;
    const flankers = this.list.reduce((a, q) => a + (q !== p && (q.mode === 'flank' || q.mode === 'wind' || q.mode === 'ram')), 0);
    if (!this.squad.think(p, dt)) switch (p.mode) {
      case 'join': if (Math.abs(p.x) < g.track.half(p.s) - 1.6 || (p.t > 2.2 && Math.abs(p.x) < g.track.half(p.s) + g.margin(p.s, p.side) - p.hw)) this._set(p, p.next || (g.rng.chance(0.5 + h * 0.3) ? 'front' : 'tail')); break;
      case 'tail': { // 卡车又高又长，尾随时留在镜头后面（后视镜里看），不挡住面包车
        p.ts = van.s - (3.7 + van.hl + van.tail + p.aim * 1.6 + (p.kind === 'truck' ? 3.6 : 0)); p.tx = van.x + p.side * (1.9 + Math.sin(g.t * 0.9 + p.phase) * 0.9);
        if (this.mild && (p !== this.lead || !g.ramOK)) { p.ts -= p === this.lead ? 4.5 : 11 + p.aim * 3; p.t = 0; break; } // 首次撤离：教学没播完不动手，刚教完只有一辆贴上来，其余在后面压阵
        if (p.t > (1.1 - h * 0.5) * p.aim && van.s - p.s < 14 && !g.over && flankers < (h > 0.45 ? 2 : 1)) {
          // 两侧都被占就去前面别车
          const used = this.list.find((q) => q !== p && (q.mode === 'flank' || q.mode === 'wind' || q.mode === 'ram'));
          if (used && used.side === p.side) p.side = -p.side;
          const front = !this.list.some((q) => q.mode === 'front') && g.rng.chance(g.rookie ? C.show : 0.12 + h * 0.3);
          this._set(p, front ? 'front' : 'flank');
        }
        break;
      }
      case 'flank': {
        const room = g.track.half(van.s) - van.x * p.side; // 这一侧还剩多宽
        if (room < 3.1) p.side = -p.side;
        const out = (p.x - van.x) * p.side > van.hw + p.hw + 0.12 || p.s > van.s + 3; // 先从车尾横出去，露出身位再贴上来并排
        p.ts = van.s + (out ? 0.4 : -van.hl - van.tail - p.hl - 1.2); p.tx = van.x + p.side * (van.hw + p.hw + 0.95);
        if (Math.abs(p.s - van.s - 0.4) < 2.8 && Math.abs(p.x - p.tx) < 1.8) { p.hold = (p.hold || 0) + dt; if (p.hold > (0.4 - h * 0.13) * p.aim) this._set(p, 'wind'); }
        if (p.t > 6.5) this._set(p, 'tail');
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
        if (p.s > van.s + 5 && !p.told) { p.told = true; g.beats?.mark('front'); g.warn(L('警车点刹，刹车或绕开', 'Brake check! Slow down or dodge'), van.x > 0 ? 'left' : 'right', 1.5, 1.8); }
        if (p.t > 6.5) this._set(p, 'tail');
        break;
    }
    // 终局机关附近收队：不再缠斗，排在玩家身后，等着被火车 / 卷帘门 / 断桥拦下
    const lim = g.fin.leash(p); p.stop = null;
    if (lim !== null && p.mode !== 'halt') {
      p.duty = null; if (p.mode !== 'tail') this._set(p, 'tail');
      p.t = 0; p.ts = this._queue(p, Math.min(p.ts ?? lim, lim)); p.stop = this._queue(p, g.fin.stopAt(p));
      if (p.s > van.s - 5) p.tx = van.x + (Math.sign(p.x - van.x) || p.side || 1) * 3.6;
    }
  }
  /** 终局前收队、停车：前头同一条线上已经有几辆，就往后排几个车位 */
  _queue(p, at) { if (at == null) return at; let n = 0; for (const q of this.list) if (q !== p && q.mode !== 'wreck' && q.mode !== 'parked' && q.s > p.s && q.s < this.g.van.s && Math.abs(q.x - p.x) < q.hw + p.hw + 0.4) n++; return at - n * 5.6; }
  _set(p, mode) { p.mode = mode; p.t = 0; p.hold = 0; p.warned = false; p.told = false; p.duty = null; }

  _move(p, dt) {
    const g = this.g, van = g.van, q = g.track.at(p.s), curve = q.k, half = q.w; // track.at 每次还的是同一个对象，下面冒一口烟就把它改掉了，先抄出来
    if (p.wreck) return; // 打喷嚏撞墙
    if (!p.freeRoll && p.slip > 0) {
      p.slip -= dt; if (p.slip <= 0) p.yaw = Math.atan2(Math.sin(p.yaw), Math.cos(p.yaw)); // 转了几圈就算几圈，别倒着拧回来
      p.v = damp(p.v, p.cash ? 5 : 9, 2.2, dt); p.vx = damp(p.vx, Math.sin(p.t * 9 + p.phase) * 3, 3, dt); p.yaw += (p.cash ? 0 : 7) * dt * (p.phase > 3 ? 1 : -1) * Math.min(1, p.slip);
    } else if (!p.freeRoll) {
      // 纵向：朝目标位置追，封顶不超过空载车速太多；玩家开氮气时就追不上
      const err = (p.ts ?? van.s - 8) - p.s, cap = van.top0 * (1.3 + g.heat * 0.08) + ((!this.mild || this.squad.booked) && !van.boosting && van.s - p.s > 13 ? C.catch : 0); // 落在镜头后面的追得快些，看得见的地方不耍赖
      let want = clamp(van.v + clamp(err * 1.7, -15, 17), 5, cap); const brake = p.stop != null && (p.stop - p.s) * 1.9 < want;
      if (brake) { want = Math.max(0, (p.stop - p.s) * 1.9); if (p.v > 6 && this.spark() < dt * 30) g.fx.emit('smoke', p.s - 1.6, p.x, 0.2, 1, { drag: 0.2, size: 0.8, up: 0.8, color: '#eadfd0' }); } // 粒子
      const join = p.mode === 'join', fast = p.mode === 'ram' ? 11.5 : join ? p.fast : 6.2 + g.heat * 1.4, turn = (p.mode === 'ram' ? 46 : join ? 60 : 26) * dt; if (join) want = Math.max(want, van.v * 0.75);
      const target = this._route(p,dt,p.tx ?? p.x), tx=g.ways?.steer(p,target) ?? target; // 主动绕开残骸、路障与车流；贴着玩家打架时会分心
      if (p.room < 40) { const c = Math.sqrt(p.seeV * p.seeV + 44 * Math.max(0, p.room - 1.6)); if (c < want) { want = c; if (p.v - want > 5 && this.spark() < dt * 26) g.fx.emit('smoke', p.s - 1.6, p.x, 0.2, 1, { drag: 0.2, size: 0.8, up: 0.8, color: '#eadfd0' }); } } // 粒子
      let dec = brake ? 62 : 32;
      for(const z of g.traffic.zones) if(z.hold && z.kind && p.s<z.s) {
        if(z.kind!=='fire') {
          // 横街只留了一辆车的宽度。并排的追兵收油落到车尾，已经领先的先过，别推着等车的队伍闯路口。
          const gap = p.s-van.s, space = van.hl+p.hl+CROSS.yieldGap;
          if(z.s-p.s<CROSS.clear) {
            if(gap>space) {
              // 已经领先、而且越过了购物车头的夹击车先穿出去。别在唯一的缺口里刹车等队友。
              if(z.kind==='carts' && z.bus && p.mode==='flank' && (z.bus.x-p.x)*z.side>p.hw+z.bus.hl+CROSS.margin) want=Math.max(want,van.v+CROSS.yieldGap*CROSS.yieldBrake);
              else if(p.room>CROSS.line) want = Math.max(want,van.v);
            }
            else want = Math.min(want,Math.max(0,van.v-(gap+space)*CROSS.yieldBrake));
          }
          continue;
        }
        if(z.wake) continue;
        const room = z.s-p.s-p.hl-CROSS.fireLine;
        if(room<0 && p.v*p.v>2*CROSS.fireBrake*(room+CROSS.fireLine)) continue;
        dec = Math.max(dec,CROSS.fireBrake); want = Math.min(want,Math.sqrt(CROSS.fireBrake*Math.max(0,room)));
      }
      p.v += clamp(want - p.v, -dec * dt, 20 * dt);
      const vx = clamp((tx - p.x) * (p.mode === 'ram' ? 9 : 2.6), -fast, fast);
      p.vx += clamp(vx - p.vx, -turn, turn);
      p.yaw = damp(p.yaw, Math.atan2(p.vx, Math.max(9, p.v)) * 1.15, Math.abs(p.yaw) > 1.2 ? 5 : 10, dt);
    }
    p.s += p.v * dt; p.x += p.vx * dt + curve * p.v * p.v * 0.04 * dt;
    p.roll = damp(p.roll, -p.vx * 0.007, 6, dt);
    const lim = half + g.margin(p.s, Math.sign(p.x)) - p.hw;
    if (!g.ways?.has(p.s) && Math.abs(p.x) > lim && p.mode !== 'join') { const sd = Math.sign(p.x); if (p.vx * sd > 6 && p.hit > 0) this._damage(p, 1, -sd, L('警车撞墙', 'Cop hit the wall')); p.x = sd * lim; p.vx *= -0.25; if (this.spark() < dt * 20) g.fx.emit('spark', p.s, p.x + sd * p.hw, 0.6, 2, { drag: 0.8, speed: 3 }); } // 粒子
    // 坡道与地形：警车也会被坡道弹起来
    const gr = g.ground(p.s, p.x); p.y = gr > p.y ? gr : Math.max(gr, p.y - 9 * dt);
  }
  /** 看路：要走的线被堵就挑一条更通的；都不通就跟着刹。返回这一步该往哪条线靠 */
  _route(p, dt, tx) {
    if (p.blind && !p.duty || p.mode === 'ram' || p.mode === 'join' || (p.mode === 'wind' && p.phase > 2)) { p.room = 99; return tx; }
    p.eye -= dt; if (p.eye > 0) return p.av ?? tx; p.eye = 0.09;
    const g = this.g, S = g.solid, look = 7 + p.v * 0.66, hw = p.hw + 0.3, near = p.x + clamp(tx - p.x, -2.4, 2.4), own = S.probe(p, near, hw, look, p.mode === 'flank' || p.mode === 'wind' ? VAN : -1), f = S.front; p.av = null; p.room = 99;
    if (own >= look) return tx;
    const lim = g.track.half(p.s) + g.margin(p.s, Math.sign(p.x)) - p.hw; let best = own, bx = null;
    for (let i = 0; i < OFFS.length; i++) { const x = p.x + OFFS[i]; if (Math.abs(x) > lim || g.ways?.clip(p.s,x,hw,p.branch)!==x && g.ways) continue; const r = Math.min(look, S.probe(p, x, hw, look, p.mode === 'flank' || p.mode === 'wind' ? VAN : -1)) - Math.abs(OFFS[i]) * 1.3 - Math.abs(x - tx) * 0.4; if (r > best) { best = r; bx = x; } }
    if (bx !== null && !S.beside(p, Math.sign(bx - p.x), 0.2)) { p.av = bx; if (own > 7) return bx; }
    p.room = own; p.seeV = Math.max(0, f.VS); return p.av ?? tx;
  }

  // ---------- 碰撞 ----------
  /** 面包车从天上落到警车头顶 */
  _above(p) {
    if (this.g.api?.roadkit?.flying) return; // 蹦床在警车全动完以后判车顶，只踩下降的那一下
    const van = this.g.van, h = p.hull; if (p.hit > 0 || this.g.over || (this.g.api?.parcel?.flying && (van.vy >= 0 || van.h > p.K.h)) || van.h < p.K.h * 0.8 || Math.abs(p.s - van.s) > h.es + van.hl || Math.abs(p.x - van.x) > h.ex + van.hw) return;
    p.hit = 1; this._damage(p, 2, Math.sign(p.x - van.x) || 1, L('从天而降', 'Landed on a cop'));
  }
  /** 自己人的钉刺带照样扎 */
  _spiked(p) {
    for (const o of this.g.obs.list) if (o.kind === 'spikes' && p.mode !== 'wreck' && Math.abs(o.s - p.s) < o.hl + p.hl && Math.abs(o.x - p.x) < o.hw + p.hw - 0.2 && p.y < 0.5 && !(o.cops ||= new Set()).has(p)) { o.cops.add(p); p.slip = 1.6; this._damage(p, 1, Math.sign(p.vx) || 1, L('自己人的钉刺', 'Hit their own spikes')); }
  }
  /** 真撞上了：先问插件。me 自己挨几成、it 警车多挨几点、mass 车有多重（越重越不容易被推开、减速越少） */
  _ram(p, H, side) { const M = (this._M ||= {}); M.me = 1; M.it = 0; M.mass = MASS; M.side = side; M.ns = H.ns; M.nx = H.nx; M.s = H.s; M.x = H.x; this.g.mods.call('ram', p, M); M.give = MASS / Math.max(0.5, M.mass); return M; }
  /** 和面包车贴上了。H 的法线从面包车指向警车 */
  onVan(p, H, it) {
    const g = this.g, van = g.van, S = g.solid, sd = Math.sign(p.x - van.x) || p.side || 1, side = Math.abs(H.nx) > Math.abs(H.ns);
    if (van.h > p.K.h * 0.8) return; if (p.mode === 'parked') return this._parked(p, H, sd);
    if (it || g.over) return S.part(van, p, H, 0, g.over ? 0.02 : side ? 0.4 : 0.1);
    const at = [H.s, H.x, 0.9];
    if (side) { // 侧向接触
      const into = -p.vx * sd, mine = van.vx * sd; // 各自朝对方的速度
      if (p.hit > 0) return S.part(van, p, H, 0, 0.45);
      if (p.duty === 'side') { // 有任务的：摆位置时蹭一下不算数；正在贴边挤就一直压着，不会一碰就散
        p.hit = 0.5; S.part(van, p, H, 0, 0.45); p.vx = sd * 2; if (!this.squad.pressing) { g.scuff(H, sd); return; }
        const hold = van.steer * sd > 0.35, k = this.squad.rub(p, hold); if (hold) { p.vx = sd * 6; g.scuff(H, sd); return; }
        const M = this._ram(p, H, sd); g.count.rams++; van.vx = -sd * 4 * M.give; g.crash({ dmg: p.K.dmg * k * M.me, loss: p.K.loss * k * M.me, shake: 0.35, at, n: H, side: sd, light: true, what: 'cop', v: into + mine, o: p }); return;
      }
      if (mine > into + 1.2 && mine > 3.2 || van.boosting && mine > 1.5) { // 玩家主动撞回去
        p.hit = 0.45; S.part(van, p, H, 0, 0.45); const M = this._ram(p, H, sd); p.vx = sd * (7 + mine * 0.6) / p.K.mass; van.vx = -sd * 1.5 * M.give;
        g.crash({ dmg: 1.5 * M.me, loss: 0, shake: 0.4, at, n: H, side: sd, light: true, what: 'cop', v: mine + into, o: p }); g.debris(H.s, H.x, 0.9, 1, van.v);
        this._damage(p, (van.boosting ? 2 : 1) + M.it, sd, L('反撞', 'Rammed it back'));
        if (p.mode !== 'wreck') this._set(p, 'tail');
      } else if (p.mode === 'ram' || into > 5) {
        // 迎着它打方向 = 顶住了：只疼一点点、不被推开、掉得也少。反应对了就该有回报
        const hold = van.steer * sd > 0.35; p.hit = 0.45; S.part(van, p, H, 0, 0.45); const M = this._ram(p, H, sd), me = M.me * (hold ? C.brace : 1), give = M.give * (hold ? 0.3 : 1); g.count.rams++; van.vx = -sd * (6.4 + p.K.mass * 1.4) * give; van.push = 0.3 * give; if (!hold) van.v *= 0.94; p.vx = sd * (M.it ? 9 : hold ? 6 : 3);
        if (hold) g.stunt(L('顶住了', 'Held it'), 0.4, van.x);
        g.crash({ dmg: p.K.dmg * 1.25 * me, loss: p.K.loss * 1.4 * me, light: hold, shake: 0.55 + p.K.mass * 0.12, at, n: H, side: sd, what: 'cop', v: into + mine, o: p });
        if (M.it) this._damage(p, M.it, sd, L('撞上铁板', 'Bounced off you')); if (p.mode !== 'wreck') this._set(p, 'tail');
      } else if (mine + into > 0.6) { p.hit = 0.45; S.part(van, p, H, 0, 0.45); van.vx -= sd * 2; p.vx += sd * 3; g.scuff(H, sd); } else S.part(van, p, H, 0, 0.45);
    } else if (H.ns > 0) { // 追尾前车
      const rel = van.v - p.v;
      if (p.hit > 0) { S.part(van, p, H, 0, 0.35); van.v = Math.min(van.v, p.v + 1); return; }
      p.hit = 0.6; const M = this._ram(p, H, sd);
      if (van.boosting) { S.part(van, p, H, 0, 0.05); p.v = van.v * 1.15; this._damage(p, 3 + M.it, Math.sign(p.x - van.x) || 1, L('顶飞', 'Sent flying')); van.v *= 0.96; van.jolt(H, 0.5); g.engine.shake(0.4); g.debris(H.s, H.x, 0.9, 2, van.v); return; }
      const v0 = van.v; S.part(van, p, H, 0, 0.35); van.v = Math.min(v0, Math.max(p.v * 0.86, v0 * (1 - 0.58 * M.give))); p.v = Math.max(p.v + 5, van.v + 4); // 前车再慢也不至于把面包车钉死在原地
      const hit = van.braking ? this.brake : this.hit;
      g.crash({ dmg: (6 + Math.max(0, rel) * 0.36) * M.me * hit, loss: 0.02 * M.me, shake: 0.5, at, n: H, side: sd, what: 'cop', v: rel, o: p });
      this._damage(p, 1 + M.it, sd, L('追尾', 'Rear-ended'));
    } else { // 被顶屁股
      const rel = p.v - van.v; S.part(van, p, H, 0, 0.1); p.v = van.v * 0.94;
      if (p.hit > 0) return; p.hit = 0.9; const M = this._ram(p, H, sd);
      van.v += 2.2; g.crash({ dmg: (4 + Math.max(0, rel) * 0.2) * M.me, loss: 0.018 * M.me, shake: 0.35, at, n: H, side: sd, what: 'cop', v: rel, o: p });
      if (M.it) this._damage(p, M.it, sd, L('撞上铁板', 'Bounced off you'));
    }
  }
  /** 面包车撞上横停的警车：撞穿 */
  _parked(p, H, sd) {
    const g = this.g, van = g.van, nitro = van.boosting; if (g.over || van.v < 6) return g.solid.part(van, p, H, 0, 0.6);
    const M = this._ram(p, H, sd), k = nitro ? 0.4 : van.bite(); this.kill(p, sd, L('撞穿路障', 'Smashed through'));
    van.v *= 1 - (nitro ? 0.14 : 0.55) * M.give; van.vx = -sd * 5 * M.give; van.push = 0.25;
    g.crash({ what: 'block', o: p, dmg: 17 * k * M.me, loss: 0.04 * k * M.me, shake: 0.9, at: [H.s, H.x, 1], n: H, side: sd, heavy: true }); g.debris(H.s, H.x, 0.9, 4, van.v);
    g.solid.part(van, p, H, 0, 0.05);
  }
  /** 警车撞路障。返回 true 表示警车已经报销 */
  onObstacle(p, o, vn) {
    const g = this.g; if (o.def.solid) { if (vn < 7) return false; this.kill(p, Math.sign(p.x - o.x) || 1, L('警车撞路障', 'Cop hit a roadblock')); p.vs *= 0.35; return true; }
    g.obs.fling(o, p.v * 0.9, (o.x - p.x) * 3);
    if (o.def.dmg > 5 && p.duty && p.hp > 1) { this._damage(p, 1, 1, ''); p.v *= 0.85; } // 正在打配合的撞穿路障还能接着来，不然一招都摆不成
    else if (o.def.dmg > 5) this.kill(p, Math.sign(p.x - o.x) || 1, L('警车撞路障', 'Cop hit a roadblock')); return true;
  }
  /** 警车撞民用车：小车撞翻，大车撞不动；皮实的警车能扛一次。被横穿车拦腰撞上一定翻 */
  onCar(p, c, vn, H) {
    const g = this.g, S = g.solid, sd = Math.sign(p.x - c.x) || 1;
    if (c.cross && hitCop(g.traffic,p,c)) return;
    if (vn < 4.5 || p.hit > 0) { if (vn > 2) S.clash(p, c, vn, H); return S.part(c, p, H, 0); }
    S.clash(p, c, vn, H); p.hit = 0.4;
    if (c.cross && c.t.big) { this.kill(p, Math.sign(c.vx) || sd, L('横穿车拦截', 'Cross traffic')); p.vx = c.vx * 0.9; p.vs *= 0.5; c.vs += 1.5; return S.part(c, p, H, 0); }
    if (!c.t.big) g.traffic.fling(c, c.VS + (p.v - c.VS) * 0.75, (c.x - p.x) * 3, 6, -sd);
    if (c.t.big || p.hp <= 1) { this.kill(p, sd, L('警车撞车', 'Cop hit a car')); return S.part(c, p, H, 0); }
    this._damage(p, 1, sd, L('警车撞车', 'Cop hit a car')); if (p.mode !== 'wreck') { p.vx = sd * 5; p.v *= 0.82; } S.part(c, p, H, 0);
  }
  /** 警车之间：并排的互相让开，撞上自家路障一起翻 */
  onCop(a, b, vn, H) {
    this.g.api?.roadkit?.clash(a,b); this.g.api?.parcel?.clash(a, b, vn);
    const S = this.g.solid; if ((a.mode === 'parked' || b.mode === 'parked') && a.mode !== b.mode && vn > 6) { const k = a.mode === 'parked' ? a : b, p = k === a ? b : a; this.kill(k, Math.sign(k.x - p.x) || 1, null); this.kill(p, Math.sign(p.x - k.x) || 1, L('撞自家路障', 'Hit their own roadblock')); S.clash(a, b, vn, H); }
    else if (vn > 7) S.clash(a, b, vn, H);
    S.part(a, b, H, 0);
  }

  // ---------- 受损与翻车 ----------
  _damage(p, n, dir, why) {
    if (p.mode === 'wreck') return;
    p.hp -= n;
    if (p.hp <= 0) this.kill(p, dir, why); else this.g.fx.emit('smoke', p.s, p.x, 1, 4, { drag: 0.7, size: 0.7 });
  }
  kill(p, dir, why) {
    if (p.mode === 'wreck') return;
    const g = this.g, wasParked = p.mode === 'parked', gap = p.s - g.van.s, r = g.rng();
    p.t = 0; p.boomed = false; p.y = Math.max(p.y, 0.1);
    p.toss(g.traffic.slide(p,wasParked ? g.van.v * 0.9 : Math.max(p.v, 8) * 0.86), dir * (4 + r * 4), 8.5 + g.rng() * 2.5, dir * (5 + r * 3), 2.4 + g.rng() * 2, dir * (g.rng() * 2.4 - 0.6)); // 残骸会砸到别的车，走场景那串随机数
    g.mods.call('wreck', p, why); if (!why) { g.explode(p.s, p.x, 0.8); return; }
    g.run.wrecks = ++this.kills;
    if (gap > -24 && gap < 60) g.onWreck(p, why, wasParked);
    this.cool = Math.max(this.cool, C.kill[0] - g.heat * C.kill[1]);
  }
  _wreck(p, dt) {
    const g = this.g, imp = p.tumble(dt);
    if (imp > 2.6) { if (!p.boomed) { p.boomed = true; g.explode(p.s, p.x, 1.25); } else { g.fx.emit('spark', p.s, p.x, 0.3, 8, { drag: 0.6, speed: 6 }); g.audio.play('hit', { vol: 0.35 }); } }
    if (!p.still && p.hull.y0 < 0.3 && p.vs > 5 && this.spark() < dt * 24) g.fx.emit('spark', p.s, p.x, 0.15, 1, { drag: 0.6, speed: 3 }); // 粒子
    if (this.spark() < dt * (p.wt < 3 ? 26 : 12)) g.fx.emit(p.boomed && p.wt < 5 ? 'fire' : 'smoke', p.s, p.x, p.hull.y1 * 0.7, 1, { drag: p.vs / Math.max(1, g.van.v), size: 0.8, up: 2 }); // 粒子
  }

  // ---------- 撒钱、逼停 ----------
  /** 撒钱：身后 40 米内的警车被人群和钞票挡住 */
  _blind(p) { p.slip = 4; p.cash = true; p.hold = 0; p.mode = 'tail'; p.t = 0; }
  // 掉下的货只糊碾到它的那一辆。碰过一次就撤掉这个刚体的判定。
  rollOver(b) {
    const g = this.g, k = OVER.fly; if (b.y > b.lift+k.touch || g.over) return;
    for (const p of this.list) {
      if (p.gone || p.away || p.slip > 0 || p.mode === 'wreck' || p.mode === 'parked' || p.s >= g.van.s || Math.abs(p.s-b.s)>p.hl+k.radius || Math.abs(p.x-b.x)>p.hw+k.radius) continue;
      this._blind(p); g.storm._cops(); g.audio.play('policespin'); b.onstep = null; b.life = b.t; break;
    }
  }
  cashStun() {
    const g = this.g; let n = 0;
    for (const p of this.list) if (!p.away && p.mode !== 'wreck' && p.mode !== 'parked') {
      const gap = g.van.s - p.s;
      if (gap > 1 && gap < 42) { this._blind(p); n++; }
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
    const g = this.g, r = p.mesh.root, T = g.track, q = p.show?.on ? p.show : null, s = q ? Math.max(p.s, q.s) : p.s, x = q ? p.x + q.ox : p.x, yaw = q ? p.yaw + q.yaw : p.yaw, gap = s - g.van.s; // q：被钞票糊住时画出来的位置另算，真正的位置不动
    const near = isNear(g,gap) && (!g.engine.fastPath || g.engine.tier!==3 || g.cam.mode!=='chase' || gap<K.cop/(p.fine?K.back:1));
    p.mesh.far(!near);p.fine=near;
    const w = p.mode === 'wreck' ? g.storm.slid(p, dt) : null; // 被钞票糊着的时候撞毁：先画在演戏的地方，再收回真正的位置
    if (w) {
      T.placeQ(r, p.s + w.s, p.x + w.x, p.y, p.q); r.scale.set(1, 0.93, 0.95);
    } else T.place(r, s, x, p.y + (q ? q.y : 0), yaw, p.y > 0.2 && !q ? g.groundPitch(p.s, p.x) * Math.cos(p.yaw) : 0, p.roll + (q ? q.roll : 0));
    p.mesh.animate(dt, { speed: p.mode === 'parked' ? 0 : q ? q.v : p.v, steer: clamp(-p.vx * 0.1, -1, 1), siren: p.mode === 'wreck' ? 0 : p.flash > 0 ? 2 : 1, wash: WASH[Math.min(2, this._rank(p))], damage: p.mode === 'wreck' ? 1 : clamp(1 - p.hp / p.K.hp, 0, 1) });
    if (p.mode === 'wreck') { const h = p.hull; g.fx.blob(h.s + w.s, h.x + w.x, Math.max(0, h.y0), Math.atan2(h.n, h.c), h.hw * 2, h.hl * 2); return; }
    g.fx.blob(s, x, p.y, yaw, p.hw * 2, p.hl * 2); if (q) g.storm.dress(p, r, p.mesh.body);
  }
}
