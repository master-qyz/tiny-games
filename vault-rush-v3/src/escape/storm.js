// 撒钱那一下的场面：后车门砰地弹开、钞票像爆米花一样往外喷、镜头往后拉、满街人来抢、警车被糊了一脸打滑撞成一堆。
// 这里全是画面和声音。扔掉几成、挡住哪几辆、挡几秒，照旧由 escape.js 的 throwCash 和 police.js 的 cashStun 说了算；
// 警车“晚点才刹住、转着圈撞成一堆”只改画出来的位置（p.show），真正的位置和盒子一个数都不动，所以同一个种子结果不变。
import * as THREE from 'three';
import { billMat } from '../art/materials.js';
import { clamp, damp, makeRng } from '../core/util.js';
import { L } from '../i18n.js';
import { Bills, billGeo } from './bills.js';
import { Grabbers } from './grab.js';
import { LAMP_GAP } from './dress.js';
import { CHUNK } from './routes.js';
import { wiper } from './people.js';

/** 按画质 [低 中 高 极高]：票子池子多大、一撒喷几张（二撒、三撒再乘 MORE） */
const CAP = [900, 1200, 2000, 2400], COUNT = [300, 420, 680, 820], MORE = [1, 1.5, 1.8], BRICK = [4, 6, 9];
const AMP = [1, 1.18, 1.3], HOLD = [2.1, 2.7, 3.1], POUR = [2.3, 2.7, 3]; // 镜头拉多远、拉几秒；往外倒几秒
/** 警车前挡风玻璃在车身坐标里的位置：下沿、上沿、半宽；机盖、车顶、后窗各贴哪儿 */
const GLASS = {
  car: { y0: 0.95, z0: 0.94, y1: 1.44, z1: 0.38, w: 0.6, hood: [0.93, 1.05, 1.95], roof: [1.53, -0.75, 0.2], back: [1.42, -0.95, 0.98, -1.4] },
  suv: { y0: 1.17, z0: 0.98, y1: 1.86, z1: 0.48, w: 0.68, hood: [1.17, 1.1, 2.05], roof: [1.99, -1.7, 0.3], back: [1.85, -1.95, 1.2, -2.08] },
  truck: { y0: 1.55, z0: 1.95, y1: 2.42, z1: 1.5, w: 0.86, hood: [1.42, 2.0, 2.65], roof: [2.68, -2.4, 1.2], back: [2.4, -2.9, 1.4, -2.9] },
};
/** 声音全用现成的叠：[第几秒, 名字, 音量, 音高, 左右, 至少第几连撒, 要有人才响]。同名的有最小间隔、最多两层，所以错开放 */
const CUES = [[0, 'partycannon', 0.85, 0.94, 0, 1], [0, 'doorbang', 0.7, 1.2, 0, 1], [0, 'throwcash', 1.2, 1, 0, 1], [0, 'whoosh', 1, 0.6, 0, 1], [0.12, 'crowd', 1.15, 1, 0, 1, 1], [0.24, 'throwcash', 1.15, 0.76, -0.4, 1], [0.34, 'coindrop', 0.6, 1, 0.2, 1], [0.5, 'panic', 0.5, 1.15, 0.5, 1, 1], [0.7, 'throwcash', 1, 1.14, 0.4, 1], [0.8, 'clap', 0.9, 1, 0, 1, 1],
  [0.95, 'crowd', 1.25, 1.2, -0.3, 2, 1], [1.15, 'throwcash', 1.05, 0.7, 0, 2], [1.4, 'coindrop', 0.6, 1.2, -0.3, 2], [1.55, 'clap', 1, 1.12, 0.3, 2, 1], [1.8, 'crowd', 1.3, 1.36, 0.3, 3, 1], [2, 'panic', 0.6, 1.3, -0.5, 3, 1]];
const STICK = 15; // 一辆警车最多糊几张
const _m = new THREE.Matrix4(), _c = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _a = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0), RIGHT = new THREE.Vector3(1, 0, 0), OUT = new THREE.Vector3(0, 0, 1);

export class Storm {
  constructor(g) {
    this.g = g; const t = (this.tier = clamp(g.engine.tier ?? 2, 0, 3)); this.rng = makeRng((g.run.seed ^ 0x0ca5) >>> 0);
    this.bills = new Bills(g, CAP[t]); this.people = new Grabbers(g);
    this.bills.mesh.onAfterRender = () => { if (this.warm > 0) this.warm--; };
    this.stuck = g.dyn.def('stuckbill', () => new THREE.Mesh(billGeo(3, 0.07), billMat), [40, 75, 120, 140][t], { cast: false }); this.wip = g.dyn.def('wiper', wiper, 14, { cast: false });
    this.lv = 0; this.at = -99; this.t = 99; this.wow = 0; this.door = 0; this.left = 0; this.pop = 0; this.lampS = -1e9; this.n = 0;
    this.warm = 4; this.cue = 99; this.folk = 0; this.shows = []; this.wrecks = []; // shows 正在演的警车，规则上已经甩掉、收走的（p.gone）还留着车模把戏演完，见 hold；wrecks 演到一半被撞毁、规则已经收走的残骸
    this.gap = LAMP_GAP[g.route.key] || 34; this.off = { street: 0.95, rail: 2.3, quay: 2.4, cliff: 1.15 }[g.R.edge] ?? 1;
    /** 捆着的钱砖第一次砸到地上就炸开 */
    this.crack = (b) => { if (b.y > b.lift + 0.02 || b.t < 0.08) return; b.onstep = null; b.life = b.t + 0.03; for (let i = 0; i < 9; i++) this._bill(b.s, b.x, 0.4, -4 + this.rng() * 5, (this.rng() - 0.5) * 9, 3 + this.rng() * 5, b.vs * 0.6, 1.4, 1); g.fx.emit('dust', b.s, b.x, 0.2, 2, { drag: 0.2, size: 0.4 }); };
  }
  /** 撒一把。folk：这会儿街上有没有人能来抢，返回冲出来几个 */
  burst(stunned) {
    const g = this.g, van = g.van, now = g.t, short = g.throwMax < 2; this.lv = now - this.at < 6.5 ? Math.min(3, this.lv + 1) : 1; this.at = now; this.t = 0; const i = this.lv - 1; this.n++;
    const total = COUNT[this.tier] * MORE[i] * (short ? 0.45 : 1); this.left = total * 0.58; this.pop = 0.08; this.pour = POUR[i] * (short ? 0.5 : 1); this.lampS = van.s - 6; this._spray(total * 0.42, 1.12 + i * 0.12); // 头一下先炸出来四成
    for (let k = 0, n = this.tier ? BRICK[i] : 4; k < n; k++) { g.bodies.add(g.cash, van.s - van.hl - 0.3, van.x + (Math.random() - 0.5), 1.4 + van.h, { vs: van.v * (0.45 + Math.random() * 0.35), vx: (k & 1 ? 1 : -1) * (2 + Math.random() * 8), vy: 5 + Math.random() * 6, spin: 13, life: 2.6, lift: 0.08, onstep: this.crack }); } // 粒子
    g.fx.emit('dust', van.s - van.hl - 0.3, van.x, 1.3 + van.h, 9, { drag: 0.7, speed: 7, up: 2, size: 0.7, color: '#fff3d8', life: 0.5 }); g.fx.emit('coin', van.s - van.hl, van.x, 1.4 + van.h, 8 + i * 8, { drag: 0.72, speed: 7, up: 7 }); g.fx.emit('star', van.s - van.hl, van.x, 1.5 + van.h, 7, { drag: 0.95, speed: 7, up: 3, size: 0.4 }); if (i) g.fx.emit('confetti', van.s - van.hl, van.x, 1.6 + van.h, 24 * i, { drag: 0.8, speed: 9, up: 9, life: 2.4 });
    van.susV += 2.4; van.jvp += 0.95 + i * 0.25; g.engine.shake(0.24 + i * 0.1); g.cam.punch(5 + i * 2); g.engine.pulse?.('flash', 0.1 + i * 0.05);
    const folk = this.people.start(this.lv, g.crowd); if (stunned) this._cops(); this.cue = 0; this.folk = folk;
    const E = g.engine, o = E.project(g.track.pos(van.s - 3, van.x, 0.6 + van.h, _p), g.camera, (this._o ||= {})), size = (E.w > 700 ? 1.4 : 1.2) + i * 0.2, row = g.vanAt().y + (E.h < 480 ? 6 : 30); // 拟声字就蹦在喷钱的地方。row：车顶那几行飘字的底边（floats.js 的 _place），它往上飘一个多字高也不许压着
    const say = [L('哗——！', 'WHOOSH!'), L('哗——哗——！！', 'MAKE IT RAIN!!'), folk > 2 ? L('整条街都疯了！！！', 'THE WHOLE STREET LOST IT!!!') : L('下钱啦！！！', 'CASH STORM!!!')][i], half = Math.min(E.w / 2, [...say].reduce((m, c) => m + (c > '\u2e7f' ? 1 : 0.6), 0) * 28 * size * 0.65 + 6); // half：蹦到最大（play.css 的 rise 放到 1.3 倍）时半边多宽，竖屏上别冲出去
    g.ui.float(clamp(o.x, Math.max(half, E.w * 0.3), Math.min(E.w - half, E.w * 0.7)), clamp(Math.max(o.y, row + 27 * size * 1.75), E.h * 0.4, E.h * (E.portrait > 1.2 ? 0.74 : 0.7)), say, 'gold', size); return folk;
  }
  // ---------- 钞票 ----------
  _bill(s, x, y, vs, vx, vy, ride, dec, rest) { this.bills.fly(s, x, y, vs, vx, vy, ride, dec, (0.4 + this.rng() * 0.26) * (this.g.engine.portrait > 1.2 ? 1.18 + 0.35 * clamp((this.g.van.v - 48) / 18, 0, 1) : 1), rest); }
  /** 从敞开的后门喷出去一股：左右两股最猛，中间矮，好让人从中间看见前路 */
  _spray(n, k) {
    const g = this.g, van = g.van, r = this.rng, s = van.s - van.hl - 0.15, v = Math.max(8, van.v), fast = Math.max(clamp((v - 48) / 18, 0, 1), 1 - (g.cam.room || 1)), lag = 1 - 0.35 * fast; // 高速上一眨眼就开出几十米，窄巷、隧道里镜头又拉不开：风裹得紧一点，多喷、票子大一点，不然天上转眼就空了
    for (n = Math.round(n * (1 + (g.engine.portrait > 1.2 ? 0.5 : 0.35) * fast)); n > 0; n--) {
      const a = r(), side = a < 0.42 ? -1 : a < 0.84 ? 1 : 0, swirl = r() < 0.66 + 0.2 * fast, tall = side && r() < 0.38; // swirl：被车尾的风卷着跟一段，tall：直冲楼上去的
      this._bill(s - r() * 0.8, van.x + (r() - 0.5) * 1.3, van.h + 1 + r() * 1, -(0.5 + r() * 6) * k, side ? side * (2 + r() * 8.5) * k : (r() - 0.5) * 3, (tall ? 9 + r() * 4 : side ? 3.2 + r() * 6 : 1.5 + r() * 3.2) * k, v * (swirl ? 1 - (0.1 - r() * 0.12) * lag : 0.3 + r() * 0.6), swirl ? (0.06 + r() * 0.16) * lag : 0.8 + r() * 0.5, 1.6 + r() * 2);
    }
  }
  /** 往一个定点扔 n 张挂住 */
  toss(s, x, y, secs, n, spread = 0.22) { const van = this.g.van, r = this.rng; if (!this.tier) n = Math.ceil(n / 2); for (; n > 0; n--) this.bills.home(van.s - van.hl, van.x + r() - 0.5, van.h + 1.5, s + (r() - 0.5) * spread, x + (r() - 0.5) * spread * 1.6, y + (r() - 0.3) * spread * 0.5, secs * (0.8 + r() * 0.5), 3.5, 0.3 + r() * 0.7, r() < 0.6 ? 1 : 0.2, 0.42 + r() * 0.12, r() * 0.12); }
  /** 路灯头上挂几张 */
  _lamps() {
    const g = this.g, van = g.van; for (let k = Math.ceil((this.lampS + 80) / this.gap); ; k++) {
      const s = -80 + k * this.gap; if (s > van.s + 1) break; this.lampS = s + 0.01; const ci = Math.floor(s / CHUNK), at = s - ci * CHUNK, z = g.zoneAt(s); if (z === 'alley' || z === 'tunnel' || z === 'containers' || z === 'rock' || (g.plan.cross.has(ci) && at > 10 && at < 27)) continue;
      const sd = Math.round(s / this.gap) & 1 ? 1 : -1; this.toss(s, sd * (g.track.half(s) + this.off - 0.75), 5.5, 0.42, 9, 0.75);
    }
  }
  // ---------- 警车：只改画出来的样子 ----------
  /** 刚被糊住的那几辆：先蒙着眼睛蛇行，再急刹打转，后面的收不住撞上来 */
  _cops() {
    const g = this.g, r = this.rng; let i = 0, q0 = 1;
    for (const p of g.police.list) {
      if (!(p.cash && p.slip > 3.99 && p.t === 0)) continue; const q = (p.show ||= { L: Array.from({ length: STICK }, () => new Float32Array(16)), on: false, s: 0 });
      if (!q.on) { q.s = p.s; q.ox = q.yaw = q.roll = q.y = 0; } q.on = true; q.t = 0; q.wk = 0; q.v = p.v; q.vy = 0; q.w = 0; q.bonk = 0; q.sc = false; q.gap = 2.4 + i * 2.6 + r() * 0.6; q.side = !i ? (q0 = p.x > g.van.x ? 1 : -1) : i & 1 ? -q0 : q0; q.hold = 0.46 + i * 0.06 + clamp((g.van.s - p.s - q.gap) * 0.01, 0, 0.25); q.dir = r() < 0.5 ? -1 : 1; q.turn = i++ ? 0.7 + r() * 0.8 : 2.3 + r() * 0.5; q.ph = r() * 6; // 头一辆转得最多，正好把挡风玻璃和雨刷亮给我们看
      this._plaster(p.kind, q); if (!this.shows.includes(p)) this.shows.push(p);
    }
  }
  /** 糊哪儿：挡风玻璃七张、机盖两张、车顶三张、后窗三张 */
  _plaster(kind, q) {
    const G = GLASS[kind] || GLASS.car, r = this.rng, tilt = Math.atan2(G.y1 - G.y0, G.z0 - G.z1);
    for (let i = 0; i < STICK; i++) {
      let x = (r() * 2 - 1) * G.w, y, z, a = 0; if (i % 5 === 4) { y = G.roof[0]; z = G.roof[1] + r() * (G.roof[2] - G.roof[1]); } else if (i % 5 === 3) { const u = r(); y = G.back[0] + (G.back[2] - G.back[0]) * u; z = G.back[1] + (G.back[3] - G.back[1]) * u; a = -0.75; } else if (i % 7 === 2) { y = G.hood[0]; z = G.hood[1] + r() * (G.hood[2] - G.hood[1]); a = 0.06; } else { const u = r(); y = G.y0 + (G.y1 - G.y0) * u; z = G.z0 + (G.z1 - G.z0) * u; a = tilt; }
      _q.setFromAxisAngle(RIGHT, a).multiply(_a.setFromAxisAngle(UP, r() * 6.28)); _p.set(x, y + 0.045, z + (a > 0.5 ? 0.04 : a < 0 ? -0.05 : 0)); _m.compose(_p, _q, _s.setScalar(0.48 + r() * 0.16)).toArray(q.L[i]);
    }
  }
  _sim(dt) {
    const g = this.g, van = g.van, P = this.shows, cap = van.s - van.hl - van.tail; let n = 0;
    for (const p of P) { const q = p.show; if (q.on && p.mode === 'wreck') { q.on = false; q.wk = 1; q.ws = q.s - p.s; q.wx = q.ox; } /* 演到一半被撞毁：残骸从画着的地方接着翻，见 slid */ if (q.on && ((p.gone && (!p.ghost || van.s - q.s > 48 || (q.t > 5 && van.s - q.s > 24))))) q.on = false; if (q.on) P[n++] = p; else this.drop(p); } P.length = n;
    for (const p of P) {
      const q = p.show; q.t += dt;
      if (p.slip <= 0) { q.yaw = damp(q.yaw, 0, 7, dt); q.ox = damp(q.ox, 0, 6, dt); q.roll = damp(q.roll, 0, 7, dt); q.s = damp(q.s, p.s, 7, dt); q.y = 0; q.v = p.v; if (Math.abs(q.yaw) + Math.abs(q.ox) + Math.abs(q.s - p.s) < 0.05) q.on = false; continue; }
      const blind = q.t < q.hold && !q.bonk;
      if (blind) { // 蒙着眼睛踩错了油门：先一头窜上来，窜到镜头看得见的地方
        const s1 = damp(q.s, van.s - van.hl - van.tail - p.hl - q.gap, 8, dt) + van.v * dt * 0.97; q.v = clamp((s1 - q.s) / dt, 8, van.v + 48); const k = clamp(q.t * 6, 0, 1); const lim = g.track.half(p.s) - 1.3, x = clamp(van.x + q.side * (2.9 + 0.7 * Math.sin(q.t * 9 + q.ph)), -lim, lim); q.ox = damp(q.ox, x - p.x, 7, dt); q.yaw = Math.cos(q.t * 9 + q.ph) * 0.3 * k; q.roll = Math.sin(q.t * 9 + q.ph) * 0.07; if (Math.random() < dt * 26) g.fx.emit('smoke', q.s - 1.7, p.x + q.ox, 0.2, 1, { drag: 0.4, size: 0.7, up: 0.6, color: '#eadfd0' }); } // 粒子
      else { // 一脚刹死：车头甩过去，轮胎冒白烟
        if (!q.sc) { q.sc = true; g.audio.play('screech', { vol: 0.6, rate: 1.15 + this.rng() * 0.2, pan: clamp((p.x - van.x) * 0.15, -0.6, 0.6) }); }
        q.ox = damp(q.ox, clamp(van.x + q.side * 0.7, 1.3 - g.track.half(p.s), g.track.half(p.s) - 1.3) - p.x, q.bonk ? 0 : 5.5, dt); q.v = Math.max(2.4, q.v - (q.t < q.hold + 0.5 ? 9 : 36) * dt); q.yaw = damp(q.yaw, q.dir * q.turn, 4.6, dt); q.yaw += q.w * dt; q.w *= Math.exp(-3 * dt); q.turn += Math.abs(q.w) * dt * 0.6; q.roll = damp(q.roll, -q.dir * clamp(q.v * 0.006, 0, 0.16), 7, dt); if (q.v > 5 && Math.random() < dt * 60) g.fx.emit('smoke', q.s + (Math.random() - 0.5) * 3, p.x + q.ox + (Math.random() - 0.5) * 1.6, 0.25, 1, { drag: 0.12, size: 1.1, up: 0.9, life: 1.1, color: '#f2e9dc' }); // 粒子
      }
      q.s = Math.max(p.s, q.s + q.v * dt); q.vy -= 20 * dt; q.y = Math.max(0, q.y + q.vy * dt); if (!q.y && q.vy < 0) q.vy = 0;
      if (q.s > cap - p.hl - 1.1) { q.s = Math.max(p.s, cap - p.hl - 1.1); q.v = Math.min(q.v, van.v); }
      this._room(p, q, dt);
    }
    for (let a = 0; a < P.length; a++) for (let b = a + 1; b < P.length; b++) { // 一左一右往中间甩，正好撞到一起；后面的收不住再怼上来
      const p = P[a], o = P[b], q = p.show, f = o.show; if (p.slip <= 0 || o.slip <= 0) continue; const d = f.s - q.s, dx = o.x + f.ox - p.x - q.ox; if (Math.abs(d) > 3.8 || Math.abs(dx) > 1.95) continue;
      if (Math.abs(d) < 2.6) { const m = (1.95 - Math.abs(dx)) * 0.5 * (dx < 0 ? -1 : 1); q.ox -= m; f.ox += m; } else { const bk = d > 0 ? q : f, w = d > 0 ? p : o; bk.s = Math.max(w.s, bk.s - (3.8 - Math.abs(d))); bk.v = Math.min(bk.v, (d > 0 ? f : q).v); }
      if (q.bonk && f.bonk) continue; q.bonk = f.bonk = 1; q.w += 3.6 * q.dir; f.w += 4.4 * f.dir; q.vy = 4.4; f.vy = 3.4; const m = (q.s + f.s) / 2, x = p.x + q.ox + dx / 2, v = Math.min(q.v, f.v);
      g.fx.emit('spark', m, x, 0.8, 18, { drag: 0.5, speed: 7, up: 5 }); g.fx.emit('star', m, x, 1.4, 6, { drag: 0.6, speed: 5, up: 4, size: 0.42 }); g.fx.emit('smoke', m, x, 0.8, 5, { drag: 0.4, size: 1, up: 1.6 }); g.debris(m, x, 0.9, 3, v); g.audio.play('crash', { vol: clamp(0.75 - (van.s - m) * 0.012, 0.2, 0.7), rate: 1.2 }); g.audio.play('clank', { vol: 0.5, delay: 0.1 });
      for (let k = 0; k < (this.tier ? 16 : 5); k++) this._bill(m, x, 1.3, (this.rng() - 0.5) * 6, (this.rng() - 0.5) * 10, 4 + this.rng() * 5, v, 1, 1.5);
    }
    for (const p of P) if (p.slip > 0) this._aside(p, p.show);
  }
  /** 画出来的警车转过角度以后占的半长、半宽 */
  _ext(p, q) { const o = (this._lw ||= { L: 0, W: 0 }), y = p.yaw + q.yaw, n = Math.abs(Math.sin(y)), c = Math.abs(Math.cos(y)); o.L = p.hl * c + p.hw * n; o.W = p.hl * n + p.hw * c; return o; }
  /** 画出来的警车别插进民用车里，打横了也别捅穿护栏 */
  _room(p, q, dt) {
    const g = this.g, van = g.van, { L, W } = this._ext(p, q);
    const over = Math.abs(p.x + q.ox) + W - g.track.half(q.s) - (g.R.edge === 'street' ? 1.4 : 0.1); if (over > 0) q.ox -= Math.sign(p.x + q.ox) * over * Math.min(1, dt * 14);
    for (const o of g.traffic.list) {
      const h = o.hull, ds = h.s - q.s, dx = h.x - p.x - q.ox, ps = h.es + L + 0.2 - Math.abs(ds), px = h.ex + W + 0.1 - Math.abs(dx); if (ps <= 0 || px <= 0) continue;
      if (px < ps * 0.7) q.ox -= Math.sign(dx) * Math.min(px, 14 * dt); // 只蹭到边：往旁边让
      else if (ds > 0) { // 顶在前车屁股上。真身已经挤到旁边、退不回去的，就往真身那一侧让
        const back = Math.min(q.s - p.s, ps < 2.6 ? ps : 45 * dt); q.s -= back; q.v = Math.min(q.v, Math.max(2, o.VS)); if (ps - back > 0.3) q.ox += (Math.sign(p.x - h.x) || 1) * Math.min(px, 14 * dt);
      }
      else { q.s += ps < 2.6 ? ps : 45 * dt; q.v = Math.max(q.v, Math.min(o.VS, van.v)); } // 被后面的车推着走
    }
  }
  /** 真身还和面包车并排的那辆：画出来的也得待在它那一侧，不许从面包车身上横穿过去 */
  _aside(p, q) { const v = this.g.van, h = v.hull, { L, W } = this._ext(p, q); if (Math.abs(q.s - h.s) >= L + h.es + v.tail) return; const sd = Math.sign(p.x - h.x) || 1, d = h.ex + W + 0.15 - (p.x + q.ox - h.x) * sd; if (d > 0) q.ox += sd * d; }
  /** 警车模型摆好以后叫：把糊在车上的票子、狂刮的雨刷、伸出窗外抢钱的手画上去 */
  dress(p, root, body) {
    const q = p.show; body.updateMatrix(); _c.compose(root.position, root.quaternion, root.scale).multiply(body.matrix); const n = Math.min(STICK, Math.floor(q.t * 34)) - Math.max(0, Math.floor((q.t - 2.4) * 4)), k = p.slip > 0 ? 1 : 0; if (n <= 0 || !k) return;
    const G = GLASS[p.kind] || GLASS.car; for (let i = 0; i < n; i++) { _m.fromArray(q.L[i]).premultiply(_c); const f = Math.sin(this.g.t * 26 + i * 2.1) * 0.09, e = _m.elements; e[4] += e[0] * f; e[5] += e[1] * f; e[6] += e[2] * f; this.stuck.push(_m); } // 边角在风里抖
    const b = Math.atan2(G.z1 - G.z0, G.y1 - G.y0), len = Math.hypot(G.y1 - G.y0, G.z1 - G.z0) / 0.62; for (const s of [-1, 1]) { _q.setFromAxisAngle(RIGHT, b).multiply(_a.setFromAxisAngle(OUT, Math.sin(q.t * 24 + (s > 0 ? 0.5 : 0)) * 1.05)); _p.set(s * G.w * 0.52, G.y0 + 0.06, G.z0 + 0.1); this.wip.push(_m.compose(_p, _q, _s.set(1.5, len, 1.5)).premultiply(_c)); }
    if (Math.abs(q.yaw) < 1 && !q.bonk) { const g = this.g; g.storm.people.hand(q.s + 0.1, p.x + q.ox + 0.8, p.y + q.y + (G.y0 + G.y1) / 2, 1, clamp(q.t * 5 - 0.6, 0, 1), null, q.ph); g.storm.people.hand(q.s + 0.1, p.x + q.ox - 0.8, p.y + q.y + (G.y0 + G.y1) / 2, -1, clamp(q.t * 5 - 1.1, 0, 1), null, q.ph + 2); }
  }
  /** 残骸画在哪儿：从演戏的位置往真正的位置收，看着像一路磨过去，不会一下子跳到后面 */
  slid(p, dt) { const q = p.show, o = (this._w ||= { s: 0, x: 0 }), k = q?.wk > 0.01 ? (q.wk *= Math.exp(-2.6 * dt)) : 0; o.s = k ? q.ws * k : 0; o.x = k ? q.wx * k : 0; return o; }
  /** 警车被甩掉、要收走了：戏还没演完就先留着车模，等新来的警车要用了再还（reclaim） */
  hold(p) {
    const q = p.show; if (this.g.over) return false;
    if (p.mode === 'wreck') { if (!(q?.wk > 0.05) || this.g.van.s - p.s - q.ws * q.wk > 26) return false; if (!p.ghost) this.wrecks.push(p); return (p.ghost = true); }
    return q?.on ? (p.ghost = true) : false;
  }
  /** 演完了，车模还回去 */
  drop(p) { p.show.on = false; if (p.ghost) { p.ghost = false; this.g.police.back(p); } }
  /** 新来的警车没有备用车模了：先从演戏的里面要回落得最远的那辆。后视镜里还看得清的（24 米内）不给，宁可现造一辆（不到半毫秒），也别让它在人眼前没了 */
  reclaim(kind) { let b = null, far = this.g.van.s - 24; for (const L of [this.wrecks, this.shows]) for (const p of L) if (p.ghost && p.kind === kind && this.at_(p) < far) { b = p; far = this.at_(p); } if (!b) return null; this.drop(b); return this.g.police.pool[kind].pop(); }
  /** 规则上已经没有、只剩戏的那几辆 */
  ghosts(dt) {
    const P = this.g.police, W = this.wrecks; let n = 0; for (const p of this.shows) if (p.ghost && p.show.on) P._draw(p, dt);
    for (const p of W) { if (!p.ghost) continue; p.tumble(dt); if (this.g.van.s - this.at_(p) > 26) this.drop(p); else { P._draw(p, dt); W[n++] = p; } } W.length = n;
  }
  /** 画出来的位置离面包车多远（镜头、后视镜、精细度都按它） */
  at_(p) { const q = p.show; return q?.on ? Math.max(p.s, q.s) : p.mode === 'wreck' && q?.wk > 0.01 ? p.s + q.ws * q.wk : p.s; }

  update(dt) {
    if (this.warm > 0) { const g = this.g; g.track.matrix(_m, g.van.s, 0, -4); for (const k of ['grab0', 'grab1', 'grab2', 'grab3', 'grabB', 'grabArm', 'stuckbill', 'wiper', 'cash']) g.dyn.map.get(k)?.push(_m); } // 进场头几帧在路面底下各摆一个：模型和影子的着色器趁黑幕编好，头一次撒才不卡。按“真画了几次”数，不按逻辑步数：慢机器一帧要走好几步
    this.t += dt; const g = this.g, van = g.van, i = Math.max(0, this.lv - 1), t = this.t, live = t < HOLD[i] && !g.over;
    this.wow = damp(this.wow, live ? AMP[i] : 0, live ? 7.5 : 2.4, dt); if (this.wow < 0.002) this.wow = 0;
    this.door = t < 0.05 ? -0.7 : t < 3 ? 0.34 * Math.exp(-2.2 * t) * Math.cos(t * 21) + 0.18 * clamp(1.4 - t, 0, 1) : 0; // 先一缩，砰地甩到头，再来回晃
    if (this.left > 0 && t < 6) { this.pop -= dt; if (this.pop <= 0) { const k = 0.075 + this.rng() * 0.05; this.pop += k; const n = Math.min(this.left, (COUNT[this.tier] * MORE[i] * 0.58 * k) / this.pour * (0.4 + this.rng() * 1.2)); this.left -= n; if (this.left < 2) this.left = 0; this._spray(n, 0.72 + this.rng() * 0.42); if (this.tier && this.rng() < 0.5) g.fx.emit('coin', van.s - van.hl, van.x, 1.4 + van.h, 2, { drag: 0.75, speed: 5, up: 6 }); van.susV += 0.5; } }
    for (; this.cue < CUES.length && CUES[this.cue][0] <= t; this.cue++) { const c = CUES[this.cue]; if (this.lv >= c[5] && (!c[6] || this.folk > 2)) g.audio.play(c[1], { vol: c[2], rate: c[3] + (this.lv - 1) * 0.05, pan: c[4] }); }
    if (t < POUR[i] + 0.5 && van.v > 6 && !g.inTunnel) this._lamps();
    if (this.shows.length) this._sim(dt); this.people.update(dt); this.bills.update(dt);
  }
  /** 镜头摆完以后 */
  aim() { if (this.bills.mesh.visible) this.bills.aim(this.g.camera, _p, this.t); }
}
