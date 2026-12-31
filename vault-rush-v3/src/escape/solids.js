import { fxRand } from '../core/util.js';
// 路面上的“谁在哪”：全部车身按 s 排成一列，跟车、变道、找空当只问邻居；每步最后统一把压在一起的分开，并按谁撞谁算后果。
// 面包车被撞的后果（伤害、掉货）写在各自的模块里（traffic / police / obstacles 的 onVan），这里管车与车、车与残骸之间。
import { overlap, HIT, VAN, CAR, COP, OBS } from './hull.js';
import { BYWAY } from '../data/tune.js';
import { CHUNK } from './routes.js';
import { clamp } from '../core/util.js';
import { L } from '../i18n.js';

const PASS = 4, REACH = 8.8; // 每步最多分离几轮；相邻两件东西中心最远可能相距多少还碰得到

export class Solids {
  constructor(g) { this.g = g; this.A = []; this.front = null; this.sparkT = 0; this.jam = 0; }
  add(b) { b.gone = false; b.idx = this.A.length; this.A.push(b); b.fit(); return b; }
  /** 清掉离场的，按 s 重排。上一步基本有序，插入排序几乎不动 */
  sort() {
    const A = this.A; let n = 0; for (let i = 0; i < A.length; i++) if (!A[i].gone) A[n++] = A[i]; A.length = n;
    for (let i = 1; i < n; i++) { const b = A[i], s = b.hull.s; let j = i - 1; while (j >= 0 && A[j].hull.s > s) { A[j + 1] = A[j]; j--; } A[j + 1] = b; }
    for (let i = 0; i < n; i++) A[i].idx = i;
  }
  _find(s) { const A = this.A; let a = 0, b = A.length; while (a < b) { const m = (a + b) >> 1; if (A[m].hull.s < s) a = m + 1; else b = m; } return a; }

  // ---------- 开车的人看路 ----------
  /** 行驶方向上、以 x 为中心的带子里最近的挡路物：返回车头到它的净距，没有返回 Infinity，它本身在 this.front */
  ahead(self, dir, x, hw, look, skip = -1) {
    const A = this.A, h = self.hull; let best = Infinity; this.front = null;
    for (let k = self.idx + dir; k >= 0 && k < A.length; k += dir) {
      const b = A[k], q = b.hull, d = (q.s - h.s) * dir; if (d > look + h.es + 5) break; if (d < 0 || b.gone || b.soft || b.type === skip || q.y0 > 1.7 || Math.abs(q.x - x) > hw + q.ex) continue;
      const gap = d - q.es - h.es; if (gap < -1.2 && Math.abs(q.x - h.x) > q.ex + h.ex - 0.1) continue; // 并排的不算挡路
      if (gap < best) { best = gap; this.front = b; }
    }
    return best;
  }
  /** 同 ahead，但按碰面那一刻对方会在哪算（横穿车、正在变道的车） */
  probe(self, x, hw, look, skip = -1) {
    const A = this.A, h = self.hull, v = self.v; let best = Infinity; this.front = null;
    for (let k = self.idx + 1; k < A.length; k++) {
      const b = A[k], q = b.hull, gap = q.s - h.s - q.es - h.es; if (gap > look + 5) break; if (b.gone || b.soft || b.type === skip || q.y0 > 1.7 || gap < -3) continue;
      const cl = v - b.VS; if (cl < 1.5 && gap > 5) continue; const t = Math.min(1.4, Math.max(0, gap) / Math.max(4, cl)); if (Math.abs(q.x + b.vx * t - x) > hw + q.ex) continue;
      if (gap < best) { best = gap; this.front = b; }
    }
    return best;
  }
  /** 从 s−back 到 s+fore、以 x 为中心的这块地上有没有东西 */
  free(self, s, x, hw, back, fore) {
    const A = this.A; for (let k = this._find(s - back - REACH); k < A.length; k++) {
      const b = A[k], q = b.hull; if (q.s > s + fore + REACH) break; if (b === self || b.gone || b.soft) continue;
      if (q.s + q.es > s - back && q.s - q.es < s + fore && Math.abs(q.x - x) < hw + q.ex) return false;
    }
    return true;
  }
  /** 往 sd 一侧挪之前先看旁边：reach 米内有车身就别挤 */
  beside(self, sd, reach) {
    const A = this.A, h = self.hull, i0 = self.idx;
    for (let u = -1; u < 2; u += 2) for (let k = i0 + u; k >= 0 && k < A.length; k += u) {
      const b = A[k], q = b.hull, d = Math.abs(q.s - h.s); if (d > REACH + 1) break; if (b.gone || b.soft || q.y0 > 1.7) continue;
      const e = (q.x - h.x) * sd; if (e > 0 && d < q.es + h.es + 0.8 && e - q.ex - h.ex < reach) return true;
    }
    return false;
  }

  // ---------- 分开压在一起的 ----------
  resolve(dt) {
    const A = this.A; this.sort();
    for (let i = 0; i < A.length; i++) { const b = A[i]; b.fit(); b.pin = 0; b.moved = 0; if (b.type!==OBS && !b.cross && this.g.ways?.fence(b)) continue; if (b.wreck ? !b.still : b.type === CAR) this._edge(b); }
    for (let it = 0; it < PASS; it++) {
      let any = false;
      for (let i = 0; i < A.length; i++) {
        const a = A[i], ha = a.hull; if (a.gone) continue;
        for (let j = i + 1; j < A.length; j++) {
          const b = A[j], hb = b.hull, ds = hb.s - ha.s; if (ds > REACH) break; if (b.gone || a.gone || (a.type === OBS && b.type === OBS)) continue;
          if (ds > ha.es + hb.es || Math.abs(hb.x - ha.x) > ha.ex + hb.ex || Math.min(ha.y1, hb.y1) - Math.max(ha.y0, hb.y0) < 0.25) continue;
          if (overlap(ha, hb)) { any = true; this._pair(a, b, it); }
        }
      }
      this.g.fin.fence(); if (!any) break;
    }
    const van = this.g.van; this.jam = van.v < 7 && !this.g.over && !van.air && this.g.t > 2 && this.ahead(van, 1, van.x, van.hull.hw - 0.15, 3) < 1 ? this.jam + dt : Math.max(0, this.jam - dt * 2); if (this.jam > 0.5) this._plow(van);
  }
  /** 被残骸和停着的车堵在身前动不了：油门到底，把正前方几件一起顶开，挤出一条路 */
  _plow(van) {
    this.jam = 0; const g = this.g, h = van.hull, side = van.x > 0 ? -1 : 1, wall = this.A.some((b) => b.fixed && b.hull.s > h.s && b.hull.s - h.s < 24 && Math.abs(b.hull.x - h.x) < b.hull.ex + h.ex + 1); let n = 0; // 往路中间那侧钻，把挡路的往外拨
    for (const b of this.A) {
      const q = b.hull, ds = q.s - h.s; if (b === van || b.type === OBS || b.fixed || b.gone || ds < 0 || ds - q.es - h.es > 5 || Math.abs(q.x - h.x) > q.ex + h.ex + 0.6) continue; const out = Math.sign(q.x - h.x - side * 0.8) || -side, k = 1 / Math.sqrt(b.mass); n++;
      if (b.wreck) { b.vs = wall ? b.vs : Math.max(b.vs, 9 + 7 * k); b.vx = out * 8 * k; b.vy = Math.max(b.vy, 3.4 * k); b.w.z += out * 2.4 * k; b.still = false; } else if (b.cross) b.vs = Math.max(b.vs, 5); else if (b.type === CAR && !b.t.big) g.traffic.fling(b, wall ? 3 : 14, out * 6, 5, out); else { if (!wall) b.v = Math.max(b.v, 11); b.vx = out * 3; b.daze = 0.5; }
    }
    if (!n) return; van.v = Math.max(van.v, 9); van.vx = side * (wall ? 10 : 3); van.push = 0.3; g.engine.shake(0.22); g.audio.play('hit', { vol: 0.7, rate: 0.85 }); g.fx.emit('spark', h.s + h.hl, van.x, 0.6, 12, { drag: 0.6, speed: 6, up: 3 }); g.fx.emit('smoke', van.s - 2, van.x, 0.2, 5, { drag: 0.3, size: 1, up: 0.7, color: '#eadfd0' });
  }
  _pair(a, b, it) {
    if (b.type === VAN || (b.type < a.type && a.type !== VAN)) { const t = a; a = b; b = t; HIT.ns = -HIT.ns; HIT.nx = -HIT.nx; } // a 的种类号更小：面包车 < 车流 < 警车 < 路障
    const H = HIT, g = this.g; if (b.fixed && !a.fixed && Math.abs(H.nx) > 0.5) this._wedge(a, b, H);
    if (a.type === VAN) { if (b.wreck) return this._vanWreck(a, b, H, it); if (b.type === CAR) return g.traffic.onVan(b, H, it); if (b.type === COP) return g.police.onVan(b, H, it); return g.obs.onVan(b, H, it); }
    const vn = (a.VS - b.VS) * H.ns + (a.vx - b.vx) * H.nx; // 正数 = 正在撞上去
    if (b.type === OBS) return this._obstacle(a, b, vn, H);
    if (a.wreck && b.wreck) { if (vn > 4) this.clash(a, b, vn, H); return this.part(a, b, H, 0.35); }
    if (a.wreck) return this._chain(a, b, vn, H); if (b.wreck) { H.ns = -H.ns; H.nx = -H.nx; return this._chain(b, a, vn, H); } // 法线始终从残骸指向好车
    if (a.type === CAR && b.type === CAR) return this._cars(a, b, vn, H);
    if (a.type === CAR) return g.police.onCar(b, a, vn, H);
    return g.police.onCop(a, b, vn, H);
  }

  /** 集装箱和路边之间的缝比车还窄：往缝里挤不算数，按迎面撞上算，从前头（或后头）推出来 */
  _wedge(a, b, H) {
    const p = a.hull, q = b.hull, sd = -Math.sign(H.nx); if (q.x * sd < 0) return; const g = this.g, room = g.track.half(p.s) + g.margin(p.s, sd) - (q.x * sd + q.ex); if (room > p.ex * 2 - 0.1) return;
    H.ns = q.s > p.s ? 1 : -1; H.nx = 0; H.d = Math.max(0.05, p.es + q.es - Math.abs(q.s - p.s));
  }
  /** 按质量分摊把两个盒子推开，并抵消正在靠近的速度。e 为弹性；sa 可指定 a 承担的比例 */
  part(a, b, H, e = 0.1, sa = -1) {
    let ia = a.fixed ? 0 : 1 / a.mass, ib = b.fixed ? 0 : 1 / b.mass; if (sa >= 0) { ia = sa; ib = 1 - sa; }
    if (a.pin && Math.sign(-H.nx) === a.pin && Math.abs(H.nx) > 0.4) ia = 0; if (b.pin && Math.sign(H.nx) === b.pin && Math.abs(H.nx) > 0.4) ib = 0; // 已经被挤到墙根的不再动
    const sum = ia + ib; if (!sum) return; const d = H.d + 0.03, ka = ia / sum, kb = ib / sum;
    const hard = a.fixed || b.fixed; if (ka) this._move(a, -H.ns * d * ka, -H.nx * d * ka, hard); if (kb) this._move(b, H.ns * d * kb, H.nx * d * kb, hard);
    const vn = (a.VS - b.VS) * H.ns + (a.vx - b.vx) * H.nx; if (vn <= 0) return; const j = vn * (1 + e);
    if (ka) a.kick(-H.ns * j * ka, -H.nx * j * ka); if (kb) b.kick(H.ns * j * kb, H.nx * j * kb);
  }
  /** 挪动，顺便别挤出路边 */
  _move(b, ds, dx, hard) {
    const d = Math.hypot(ds, dx), m = (hard ? 1.4 : 0.85) - b.moved; if (d > m) { const k = Math.max(0, m) / d; ds *= k; dx *= k; } b.moved += Math.min(d, Math.max(0, m)); // 一步最多让 0.85 米，压得再深也是几帧里推开，不会瞬移
    b.shift(ds, dx); this._edge(b);
  }
  /** 在不在横街口那一段 */
  _side(h) { const u = h.s % CHUNK; return !!this.g.R.cross && u > 10 && u < 26 && this.g.plan.cross.has((h.s / CHUNK) | 0); }
  /** 路边拦一下：楼墙、隧道壁、护栏。路口那一段是通的，已经滑进横街的不拽回来 */
  _edge(b) {
    if (b.cross) { const h = b.hull, d = b.zone ? h.s - b.zone.s : 0, k = Math.abs(d) - 7.4 + h.es; if (k > 0 && Math.abs(h.x) > this.g.track.half(h.s) + 2) { b.shift(-Math.sign(d) * Math.min(k, 0.2), 0); if (b.vs * d > 0) b.vs *= 0.5; } return; } // 横穿车只能从横街里走
    if (b.type!==OBS && this.g.ways?.fence(b)) return;
    if (b.type === OBS || b.mode === 'join' || (b.type === VAN && this.g.noWalls)) return; const g = this.g, h = b.hull, sd = h.x > 0 ? 1 : -1;
    if (b.wreck && h.x * sd > g.track.half(h.s) + 1 && this._side(h)) { const d = h.s - ((h.s / CHUNK) | 0) * CHUNK - 18, m = Math.max(1, 7.5 - h.es), k = Math.abs(d) - m; if (k > 0) { b.shift(-Math.sign(d) * Math.min(k, 0.6), 0); if (b.vs * d > 0) b.vs *= -0.2; } return; } // 滑进横街的：两边是楼，别扎进墙里
    const o = h.x * sd - (g.track.half(h.s) + g.margin(h.s, sd) + (b.wreck || b.type === CAR ? 0.2 : 0) - h.ex); if (o < 0.01 || o > (b.wreck ? 1.6 : 99)) return;
    if (b.wreck && this._side(h)) return;
    b.shift(0, -sd * o); b.pin = sd; if (b.vx * sd > 0) b.vx *= -0.2;
  }

  // ---------- 谁撞了谁 ----------
  /** 车流撞车流：正常不会发生；被别人挤到一起时轻的蹭一下，重的一起翻 */
  _cars(a, b, vn, H) {
    const T = this.g.traffic; if (a.cross || b.cross) { if (a.cross && b.cross) return this.part(a, b, H); const big = a.cross ? a : b, c = big === a ? b : a;
      // 购物车被撞散以后还会滚到车轮底下，重量只够把自己弹开。
      if (big.toy==='carts') return this.part(a,b,H,.35,a===big ? 1 : 0);
      if (vn > 2.5) { this.clash(a, b, vn, H); T.fling(c, big.vs + (c.s - big.s) * 1.5, big.vx * 1.15 + (this.g.rng() - 0.5) * 3, 5.5, Math.sign(big.vx) || 1); big.vx *= 0.9; } return this.part(a, b, H); }
    if (vn > 11) { this.clash(a, b, vn, H); const c = a.mass <= b.mass ? a : b, o = c === a ? b : a; T.fling(c, (c.VS + o.VS) * 0.5, c.vx + (c === a ? -1 : 1) * H.nx * 4, 4.5, Math.sign(c.x - o.x) || 1); o.daze = 1; } else if (vn > 3.5) { this.clash(a, b, vn, H); a.daze = b.daze = 0.7; }
    this.part(a, b, H);
  }
  /** 残骸 w 撞上还好好的车 c：撞得重就把它也带翻（连环车祸），轻的互相顶住 */
  _chain(w, c, vn, H) {
    const g = this.g, m = clamp(w.mass / c.mass, 0.4, 2.2);
    if (c.cross) { if (vn > 3) { this.clash(w, c, vn, H); w.vx += c.vx * 0.5; w.vy = Math.max(w.vy, 2.5); w.still = false; } return this.part(w, c, H, 0.2); }
    if (vn > 3.5) this.clash(w, c, vn, H);
    if (c.type === COP) { if (vn > 8 && c.hit <= 0) { c.hit = 0.6; g.police._damage(c, vn > 17 ? 2 : 1, Math.sign(c.x - w.x) || 1, L('连环追尾', 'Pileup')); } }
    else if (vn * m > 8) { const f = 0.5 * m; g.traffic.fling(c, c.VS + (w.VS - c.VS) * f, c.vx + (w.vx - c.vx) * f, 4, Math.sign(c.x - w.x) || 1); } else if (vn > 2) c.daze = 0.8;
    this.part(w, c, H, 0.2);
  }
  /** 车或残骸碰到路障：轻的撞飞，集装箱、停着的警车纹丝不动 */
  _obstacle(m, o, vn, H) {
    const g = this.g; if (m.type === COP && !m.wreck) { if (g.police.onObstacle(m, o, vn)) return; }
    if (!o.def.solid && vn > 1.2) { g.obs.fling(o, m.VS, (o.x - m.x) * 3); if (!o.soft) m.kick(-H.ns * Math.min(vn * 0.2, 3), 0); return; }
    if (o.soft) return; if (vn > 7) { this.clash(m, o, vn, H); if (m.type === CAR && !m.wreck) g.traffic.fling(m, m.VS * 0.35, -H.nx * 4, 4, -Math.sign(H.nx) || 1); }
    this.part(m, o, H, 0.25);
  }
  /** 面包车碰到残骸：顶开。头一下有分量，之后贴着推不再反复扣血 */
  _vanWreck(van, w, H, it) {
    const g = this.g, vn = (van.v - w.vs) * H.ns + (van.vx - w.vx) * H.nx, m = Math.min(4, w.mass), nitro = van.boosting;
    // 封闭通道里横过来的残骸没地方滑开。被车头持续顶着就掀过车顶，免得一路推到出口。
    if(g.ways?.has(van.s) && it===0 && w.s>van.s && van.v<van.top0*BYWAY.plow && w.hull.y0<van.h+1.5) {
      w.still=false; w.vy=Math.max(w.vy,BYWAY.pop); w.vs=van.v; w.w.x=BYWAY.roll;
    }
    if (w.hull.y0 > van.h + 1.5) { w.vy = Math.max(w.vy, 3); w.floor = Math.max(w.floor, 0); return this.part(van, w, H, 0, 0); } // 砸在车顶上：弹开
    if (it === 0 && !w.hit && vn > 4) {
      const sd = Math.sign(w.x - van.x + w.vx * 0.1) || 1, wall = w.pin === sd ? -1 : 1, k = clamp(vn / 22, 0.25, 1); w.hit = 0.55;
      if (Math.abs(H.ns) > 0.6) { w.vs = Math.max(w.vs, van.v * (nitro ? 1.12 : 1)); w.vx += sd * wall * (4 + 4 * k); } else w.vx += H.nx * (3 + vn * 0.5);
      w.vy = Math.max(w.vy, (2.6 + 2.6 * k) / Math.sqrt(m)); w.w.z += sd * (2 + 4 * k) / m; w.w.x += 1.6 * k; w.still = false;
      if (!g.over) { van.v *= 1 - clamp(0.13 * m * k, 0.03, 0.4) * (nitro ? 0.4 : 1); g.crash({ dmg: (nitro ? 1 : 3.4) * k * Math.sqrt(m), loss: nitro ? 0 : 0.004 * k, shake: 0.16 + 0.24 * k * Math.min(1.6, m), at: [H.s, H.x, 0.8 + van.h], n: H, side: Math.sign(H.nx) || sd, light: k < 0.7, what: 'wreck', v: vn, o: w }); }
    }
    this.part(van, w, H, 0, clamp(0.06 * m, 0.05, 0.3));
  }
  /** 看得见的撞击：火花、玻璃、碎件和按轻重分的响声。只在面包车附近算，互相错开 */
  clash(a, b, vn, H) {
    const g = this.g, gap = H.s - g.van.s; if (gap < -45 || gap > 130 || g.t - this.sparkT < 0.05) return; this.sparkT = g.t;
    const k = clamp(vn / 22, 0.15, 1), y = Math.max(a.hull.y0, b.hull.y0) + 0.7, dr = clamp((a.VS + b.VS) * 0.5 / Math.max(8, g.van.v), -0.4, 1);
    g.fx.emit('spark', H.s, H.x, y, 5 + Math.round(12 * k), { drag: dr, speed: 4 + 6 * k, up: 3 + 3 * k }); if (vn > 6) { g.fx.emit('glass', H.s, H.x, y + 0.4, 5 + Math.round(9 * k), { drag: dr, speed: 5, up: 3 }); g.fx.emit('smoke', H.s, H.x, y, 2 + Math.round(3 * k), { drag: dr, speed: 2, size: 0.8 }); g.debris(H.s, H.x, y, 1 + Math.round(2 * k), (a.VS + b.VS) * 0.5); }
    const far = clamp(1 - Math.abs(gap) / 110, 0.1, 1); g.audio.play(vn > 9 ? 'crash' : 'hit', { vol: far * (0.35 + 0.5 * k), pan: clamp((H.x - g.van.x) * 0.12, -0.8, 0.8), rate: 0.92 + fxRand() * 0.2 }); if (far > 0.55 && vn > 9) g.engine.shake(0.14 * k * far); // 音高随机，和粒子一样不影响玩法
  }
}
