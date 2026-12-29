// 挑目标：手里拿着能扔的东西时，车厢口、保安、插件给的（虎嘴、踏板、蹦床……走 lock 钩子）排个队，按 方向 × 距离 × 值不值 挑一个锁上。
// 往哪指有四种说法：鼠标光标落在地上的点、触屏拖抛键、手柄右摇杆、键盘左摇杆推的方向；都没有就按身子朝哪。谁最后动过就听谁的。
import * as THREE from 'three';
import { wrapAngle } from '../../core/util.js';
import { TOSS } from '../../data/tune/toss.js';
import { vanArc, copArc } from './arc.js';

const D = Math.PI / 180, _c = new THREE.Vector3(), _r = new THREE.Vector3(), _q = new THREE.Vector3(), _s = { T: 1, dz: 0, az: 0 };
const OUT = new Set(['sleep', 'nap', 'gone', 'enter']); // 睡着的、还没进门的不当靶子
const HOT = new Set(['chase', 'windup', 'lunge', 'recover', 'alert']);
/** 插件的 lock 只看正前方一小片：替玩家往两边都看一眼。头一个是真朝的方向（有的插件隔一会儿才算一次，要先问对的） */
const LOOKS = [0, 24, -24, 48, -48, 72, -72, 96, -96].map((a) => a * D);
const blank = () => ({ kind: '', x: 0, y: 0, z: 0, d: 0, g: null, hit: null, s: 0, ok: false, why: '', gap: 0, need: 0, T: 1, dz: 0, az: 0, yaw: 0 });

export class Aim {
  constructor(S) {
    this.S = S; this.all = Array.from({ length: 24 }, blank); this.n = 0; this.goal = blank(); this.has = false; this.men = []; this.full = false; this._it = null;
    /** 往哪指：by 'mouse' | 'wheel' | 'move' | 'face'；x z 是光标落在地上的点，far 离自己几米 */
    this.way = { by: 'face', yaw: 0, x: 0, z: 0, far: 0, cone: TOSS.cone }; this.pt = { on: false, x: 0, z: 0 }; this.fix = false; // fix：已经松手了，正等着蓄够、转过身：别再换人
    /** 金圈就是承诺：按下去那一刻套着谁（swear 记下来），点一下就一定是他，手指还没抬起来方向键、光标挪了一点都不算数。t 按下去几秒了 */
    this.vow = blank(); this.vowT = 0; this.sworn = false;
  }
  /** 够得着几米：没蓄 / 眼下 / 蓄满。车厢和人都有点宽，比射程多放一点 */
  reach(spec, power) { return spec.range * (1 + this.more(spec) * power) + (spec.flat ? 0 : TOSS.pad); }
  /** 蓄力能多扔几成：用主角自己臂力的（钱袋、大手套那几包）才有；插件写死了距离的（踏板那块砖、往前抛的镇店货）照它写的来 */
  more(spec) { return spec.range === this.S.run.stats.throwRange ? TOSS.more : 0; }

  /** 抛键刚按下：眼下亮着金圈的那个记下来 */
  swear() { const g = this.goal, P = this.S.player.pos; this.vow.kind = ''; this.vowT = 0; if (this.has && (g.ok || g.need > 0) && Math.abs(Math.hypot(g.x - P.x, g.z - P.z) - g.d) < 1) Object.assign(this.vow, g); /* 人一下子被挪走了（被扑、被拖）的旧账不算 */ }
  _same(q, v) { return !!v.kind && v.kind === q.kind && v.g === q.g && (q.kind !== 'plug' || Math.hypot(v.x - q.x, v.z - q.z) < 1.2); }

  // ---------------------------------------------------------------- 往哪指
  /** 屏幕上 (-1~1, -1~1) 那一点落在地上哪儿：从镜头射一条线下去。指着天上返回 false */
  _hit(nx, ny, out) { const c = this.S.camera; _r.set(nx, ny, 0.5).unproject(c).sub(c.position); if (_r.y > -0.02) return false; const k = -c.position.y / _r.y; out.set(c.position.x + _r.x * k, 0, c.position.z + _r.z * k); return true; }
  /** 光标落在地上的哪一点（镜头、右摇杆推镜头都已经算在射线里） */
  _cursor(dt) {
    const m = this.S.input.mouse, q = this.pt; if (!this._hit(m.x, m.y, _q)) return false; const k = q.on && Math.hypot(_q.x - q.x, _q.z - q.z) < 2 ? 1 - Math.exp(-TOSS.mouse.damp * dt) : 1; // 小抖抹平，大动作直接到
    q.x += (_q.x - q.x) * k; q.z += (_q.z - q.z) * k; q.on = true; return true;
  }
  /** live：抛键正按着 */
  steer(dt, live) {
    const S = this.S, I = S.input, P = S.player, w = this.way, a = I.point, mx = I.move.x, mz = -I.move.y; if (this.fix && this.has) { w.by = 'move'; w.yaw = this.goal.yaw; w.cone = 25; return w; } w.cone = TOSS.cone; const V = this.vow; this.sworn = live && !!V.kind && !a.on && (this.vowT += dt) < TOSS.vow;
    if (this.sworn) { if (V.g) { V.x = V.g.x; V.z = V.g.z; } w.by = 'move'; w.yaw = Math.atan2(V.x - P.pos.x, V.z - P.pos.z); w.cone = 25; return w; }
    if (a.on && (live || I.device === 'pad')) { w.by = 'wheel'; w.yaw = Math.atan2(a.x, -a.y); w.cone = TOSS.wheel.cone; this.pt.on = false; return w; }
    if (I.aimBy === 'mouse' && this._cursor(dt)) { const dx = this.pt.x - P.pos.x, dz = this.pt.z - P.pos.z; w.x = this.pt.x; w.z = this.pt.z; w.far = Math.hypot(dx, dz); if (w.far > TOSS.mouse.self) { w.by = 'mouse'; w.yaw = Math.atan2(dx, dz); w.cone = TOSS.mouse.cone; return w; } } else this.pt.on = false;
    if (Math.hypot(mx, mz) > 0.25) { w.by = 'move'; w.yaw = Math.atan2(mx, mz); } else { w.by = 'face'; w.yaw = live ? P.aimYaw : P.yaw; } return w;
  }

  // ---------------------------------------------------------------- 排队
  _put(kind, x, y, z, g, hit) { if (this.n >= this.all.length) return null; const P = this.S.player.pos, q = this.all[this.n++]; q.kind = kind; q.x = x; q.y = y; q.z = z; q.g = g; q.hit = hit; q.d = Math.hypot(x - P.x, z - P.z); q.yaw = Math.atan2(x - P.x, z - P.z); q.ok = true; q.why = ''; q.gap = q.need = 0; q.s = 0; q.T = 1; q.dz = q.az = 0; return q; }
  /** 车满了又换不进：扔过去只会弹回来。每件只算一次 */
  _full() { const S = this.S, V = S.van, h = S.player.held, it = h?.kind === 'sack' ? h.h.at(-1)?.it : null, k = V.full; if (!it || k < V.total - 1) return false; if (this._it !== it || this._k !== k) { this._it = it; this._k = k; this.full = !V.accepts(it); } return this.full; }
  /** 方向得几分：正对着 1，偏 half 度减半；出了这一圈不算 */
  _turn(q, w) { // 光标、方向键抖一下不掉锁：已经套着的放宽一点
    const a = Math.abs(wrapAngle(q.yaw - w.yaw)) / D;
    if (w.by === 'mouse') { // 光标：贴着目标的先算，再算“指着那边”
      const cam = this.S.camera.position; _r.set(w.x - cam.x, -cam.y, w.z - cam.z).normalize(); _q.set(q.x - cam.x, q.y - cam.y, q.z - cam.z); const m = _q.cross(_r).length(); // 目标离“镜头到光标”那条线多远：车厢口离地一米多，只看地上的点会差一截
      const near = Math.min(m, Math.hypot(w.x - q.x, w.z - q.z)), k = this.has && this._same(q, this.goal) ? TOSS.mouse.keep : 1; if (near < TOSS.mouse.snap * k) return 5 - near; return a < w.cone * k ? 1 - a / 90 : 0;
    }
    if (a > w.cone && !(w.by === 'face' && q.kind === 'van')) return 0; /* 站着没按方向：车在背后也算，转个身的事 */ return 1 / (1 + (a / TOSS.half) ** 2);
  }
  /** 挑一个，写进 this.goal；没有返回 null。o 出手的位置，power 蓄了几成，live 抛键正按着。why：hold 蓄一下才够得着 far 太远 wall 隔着墙 side 在车头那边 full 装不下 */
  pick(spec, o, power, dt, live) {
    const S = this.S, P = S.player.pos, W = TOSS.worth, w = this.steer(dt, live), here = (spec.n ?? 1) <= 0, now = this.reach(spec, power), far = this.reach(spec, 1), flat = spec.flat ? TOSS.flat : 1, G = S.grid, last = this.goal; this.n = 0; this.men.length = 0; if (here) w.cone = Math.min(w.cone, TOSS.wheel.cone * 0.7); // 往前抛的（落点就在面前）：只看面前
    for (const g of S.guards.list) if (!OUT.has(g.state) && !(g.stun > 0) && !(g.pin > 0)) { this.men.push(g); if (here || flat < 1 || Math.hypot(g.x - P.x, g.z - P.z) > (w.by === 'mouse' ? far : now)) continue; const q = this._put('cop', g.x, 1, g.z, g, null); if (q) q.s = HOT.has(g.state) ? W.chase + (q.d < TOSS.near ? W.close : 0) : W.idle; }
    { const c = S.van.hoop(_c, P.x, P.z), q = this._put('van', c.x, c.y, c.z, null, null); if (q) { q.s = W.van * (flat < 1 ? 0.5 : 1); if (P.z <= c.z + 0.6 && (P.z < c.z - TOSS.curl.back || Math.abs(P.x - c.x) < 1.7)) { q.ok = false; q.why = 'side'; } } } // 平着飞的是拿来砸人的
    this._ask(w, spec.range * (1 + this.more(spec) * power), here); let b = null, bs = 0;
    for (let i = 0; i < this.n; i++) {
      const q = this.all[i]; if (q.d > far + TOSS.show) continue; const mine = live && this._same(q, this.vow), lax = mine && (this.sworn || this.fix) ? TOSS.slack : 0; if (q.ok && q.d > now + lax) { q.ok = false; q.gap = q.d - far; if (q.d <= far + lax) { q.why = 'hold'; q.need = Math.min(1, ((q.d - TOSS.pad) / spec.range - 1) / (this.more(spec) || 1) + 0.02); } else q.why = 'far'; }
      if (q.kind === 'van' && (q.ok || q.need) && this._full()) { q.ok = false; q.need = 0; q.why = 'full'; }
      let s = this._turn(q, w); if (!s && mine && (w.by === 'move' || w.by === 'face')) s = 0.03; /* 按着的时候绕着柜台走、一时背过身去：宁可还是他，也别变成谁都不套 */ if (!s) continue; if (w.by !== 'mouse') s *= q.s * (1 - TOSS.dist * Math.min(1, q.d / now)); else if (s <= 1) s *= q.s; const can = q.ok || q.need > 0;
      if (!here && this.has && last.kind === q.kind && last.g === q.g && Math.hypot(last.x - q.x, last.z - q.z) < 1.2) s *= TOSS.stick; if (!can) s *= 0.3; if (mine && this.sworn) s *= 50; // 够不着的只在没有够得着的时候才说
      if (s <= bs) continue;
      if (can && q.kind !== 'plug') { // 真飞得到才算数：飞不到的留着说“隔着墙”，但排在后头
        const k = Math.max(power, q.need), arc = q.kind === 'van' ? vanArc(G, o, q, S.van.van.hoop.r, k, this.men, _s, flat) : copArc(G, o, q.x, q.y, q.z, k, _s); if (arc) { q.T = arc.T; q.dz = arc.dz; q.az = arc.az; } else { if (q.kind === 'cop') continue; q.ok = false; q.need = 0; q.why = q.kind === 'van' && P.z < q.z + 0.6 ? 'side' : 'wall'; if ((s *= 0.3) <= bs) continue; }
      }
      bs = s; b = q;
    }
    if (!b) { this.has = false; return null; } Object.assign(last, b); this.has = true; return last;
  }
  /** 问插件。方向按着的时候赌场那只会自己改看摇杆，这里先替它收起来：要问的是“那边有没有”，挑归我挑 */
  _ask(w, now, here) {
    const S = this.S, P = S.player.pos, I = S.input, M = S.mods; if (!M.has('lock')) return; const mx = I.move.x, my = I.move.y; I.move.x = I.move.y = 0;
    try {
      for (const a of LOOKS) {
        if (a && (here || Math.abs(a) > w.cone * D)) break; const h = M.first('lock', P.x, P.z, w.yaw + a, now); if (!h) continue; let old = false;
        for (let i = 0; i < this.n; i++) { const q = this.all[i]; if (q.kind === 'plug' && Math.hypot(q.x - h.x, q.z - h.z) < 0.7) old = true; } if (old) continue;
        const q = this._put('plug', h.x, h.y ?? 1, h.z, null, h); if (!q) break; q.s = TOSS.worth.plug;
      }
    } finally { I.move.x = mx; I.move.y = my; }
  }
  /** 出手前最后对一次：插件记的是“上一次问到的那个”，要让它记住真挑中的 */
  seal(now) {
    const q = this.goal, S = this.S, I = S.input; if (!this.has || q.kind !== 'plug') return; const mx = I.move.x, my = I.move.y; I.move.x = I.move.y = 0; try { S.mods.first('lock', S.player.pos.x, S.player.pos.z, q.yaw, now); } finally { I.move.x = mx; I.move.y = my; }
  }
  drop() { this.has = this.fix = this.sworn = false; this.vow.kind = ''; this.vow.g = this.vow.hit = null; this.pt.on = false; this.goal.kind = ''; this.goal.g = null; this.goal.hit = null; }
}
