// 地上的金虎币：散的一只 InstancedMesh、成摞的一只，抛物线用公式算，不进物理。走近自动捡进背包，背包满了就停。
// 币太多时把最老的八枚并成一摞，只少画几枚，钱一分不少。被抓、倒背包掉出来的币停稳以后也收回这里。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { TIGER } from '../../../data/tune.js';
import { coinOf } from '../../../game/tigerOdds.js';
import { Kit, cachedGeo, lathe } from '../../../art/kit.js';
import { toyInst } from '../../../art/materials.js';
import { clamp, money } from '../../../core/util.js';

const R = 0.17, THICK = 0.05, HOP = 0.16; // 币的半径、厚、落地弹多高
const AIR = 0, REST = 1, BAG = 2;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _b = new THREE.Vector3();
/** 币（初稿，约 100 面）：中心在圆心，平躺，直径 0.34 米，边上一圈凸起。换模型只换这一个函数 */
export function coinGeo(k = new Kit({ ao: 0 }), y = 0, yaw = 0) {
  const h = THICK / 2; k.add(lathe([[0, -h], [R, -h], [R, h], [R * 0.8, h], [R * 0.74, h * 0.35], [0, h * 0.35]], 12, 0), (x, v, z) => (Math.hypot(x, z) < R * 0.78 ? '#ffd75e' : '#ffab14'), [0.3, 0.75, 0.22], { y, ry: yaw }); k.add(new THREE.CircleGeometry(R * 0.42, 5), '#a85a08', [0.5, 0.4, 0.05], { y: y + h * 0.35 + 0.003, rx: -Math.PI / 2, rz: yaw }); return k;
}

export class Tokens {
  constructor(S) {
    this.S = S; this.list = []; this.piles = []; this.acc = 0; this.got = 0; this.sum = 0; this.gotT = 0; this.full = false; this.dirty = true; this.total = 0;
    const make = (key, build, cap) => { const m = new THREE.InstancedMesh(cachedGeo(key, build), toyInst, cap); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; S.rf.hide.push(m); /* 贴着地的薄片：不投影、不进倒影，几百枚也只画一遍 */ m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.name = key; S.scene.add(m); S.warm.push(m); return m; };
    this.mesh = make('tg_coin', (k) => { coinGeo(k); }, TIGER.coinCap); this.tall = make('tg_pile', (k) => { for (let i = 0; i < TIGER.pile; i++) coinGeo(k, THICK * (i + 0.5) - THICK / 2, i * 1.3); }, TIGER.pileCap);
  }
  /** 从 (x,y,z) 朝 yaw 扇形吐 n 枚，加起来正好值 value；secs 秒里陆续出口。落点从 (ox,oz) 量起：嘴在虎身子上头，从嘴量的话条条路都被它自己挡住 */
  spit(x, y, z, yaw, n, value, secs = 0.75, ox = x, oz = z) {
    const S = this.S, r = S.rng, sum = { each: Math.floor(value / n), odd: value % n }; this._room(n);
    for (let i = 0; i < n; i++) {
      const a = yaw + (r() * 2 - 1) * TIGER.fan, d = TIGER.reach[0] + (TIGER.reach[1] - TIGER.reach[0]) * Math.sqrt(r()); let tx = ox, tz = oz;
      for (const k of [1, 0.65, 0.35, 0.15]) { const ex = ox + Math.sin(a) * d * k, ez = oz + Math.cos(a) * d * k; if (S.grid.los(ox, oz, ex, ez, R)) { tx = ex; tz = ez; break; } } // 别落进墙里、柜子里
      this.list.push({ v: coinOf(sum, i), it: null, st: AIR, t: -(i / n) * secs, d: 0.5 + r() * 0.4, ax: x, ay: y, az: z, x: tx, z: tz, y: 0, up: 0.6 + r() * 0.7, yaw: r() * 6.28, sp: 9 + r() * 9, hold: 0.15 });
    }
    this.dirty = true;
  }
  /** 掉在地上的一枚（被抓、倒背包）停稳了：还是原来那个货，收回来 */
  adopt(l) { this._room(1); this.list.push({ v: this.S.take.worth(l.item), it: l.item, st: REST, t: 0, x: l.x, z: l.z, y: 0, yaw: l.yaw, hold: Math.max(0, l.hold) }); this.dirty = true; }
  /** 腾地方：最老的八枚并成一摞；摞也满了就叠到最近那摞上 */
  _room(n) {
    while (this.list.length + n > TIGER.coinCap) {
      const old = this.list.filter((c) => c.st === REST).slice(0, TIGER.pile), q = old.length ? old : this.list.slice(0, TIGER.pile), at = q[0]; this.list = this.list.filter((c) => !q.includes(c));
      let p = null; if (this.piles.length >= TIGER.pileCap) { let bd = 1e9; for (const o of this.piles) { const d = (o.x - at.x) ** 2 + (o.z - at.z) ** 2; if (d < bd) { bd = d; p = o; } } } else this.piles.push((p = { x: at.x, z: at.z, yaw: at.yaw, coins: [] }));
      for (const c of q) p.coins.push({ v: c.v, it: c.it });
    }
  }
  /** 这儿 r 米内躺着几枚 */
  near(x, z, r) { let n = 0; for (const c of this.list) if (c.st === REST && (c.x - x) ** 2 + (c.z - z) ** 2 < r * r) n++; for (const p of this.piles) if ((p.x - x) ** 2 + (p.z - z) ** 2 < r * r) n += p.coins.length; return n; }
  /** 最近的一枚在哪 → { x, z, d } | null（给会捡币的伙计找路用） */
  find(x, z) { let b = null, bd = 1e9; const see = (o) => { const d = (o.x - x) ** 2 + (o.z - z) ** 2; if (d < bd) { bd = d; b = o; } }; for (const c of this.list) if (c.st === REST && c.hold <= 0) see(c); for (const p of this.piles) see(p); return b && { x: b.x, z: b.z, d: Math.sqrt(bd) }; }
  /** 拿走 (x,z) 周围 r 米内最多 n 枚 → 货的数组；不管飞到哪、装不装得下，那是拿的人的事 */
  take(n, x = this.S.player.pos.x, z = this.S.player.pos.z, r = TIGER.coinPick, by = 'me') {
    const out = []; for (let i = 0; i < this.list.length && out.length < n;) { const c = this.list[i]; if (c.st === REST && (c.x - x) ** 2 + (c.z - z) ** 2 < r * r) { out.push(this._item(c, c, by)); this.list.splice(i, 1); } else i++; }
    for (let i = this.piles.length - 1; i >= 0 && out.length < n; i--) { const p = this.piles[i]; if ((p.x - x) ** 2 + (p.z - z) ** 2 >= r * r) continue; while (p.coins.length && out.length < n) out.push(this._item(p.coins.pop(), p, by)); if (!p.coins.length) this.piles.splice(i, 1); }
    if (out.length) this.dirty = true; return out;
  }
  _item(c, at, by = 'me') { return c.it || this.S.take.make('token', { kind: 'tiger', how: 'spit', room: null, x: at.x, z: at.z, v: c.v }, by); }
  /** 地上一共几枚、一共值多少（离场前核账用） */
  left() { let n = 0, v = 0; for (const c of this.list) if (c.st !== BAG) { n++; v += c.v; } for (const p of this.piles) for (const c of p.coins) { n++; v += c.v; } return { n, v }; }

  update(dt) {
    this._pick(dt); let move = false;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const c = this.list[i]; if (c.hold > 0) c.hold -= dt; if (c.st === REST) continue; move = true; c.t += dt;
      if (c.st === BAG) { if (c.t >= c.d) { this.list.splice(i, 1); this.S.player.bagPop = 1; } continue; }
      if (c.t >= c.d + 0.2) { c.st = REST; c.y = 0; }
    }
    if (this.gotT > 0 && (this.gotT -= dt) <= 0) this._flush(); if (move || this.dirty) this._draw(); this.dirty = move;
  }
  /** 走近自动捡。不走 take.got：它会把几十枚币都记进“响铃后拿了几件” */
  _pick(dt) {
    const S = this.S, P = S.player; if (S.phase !== 'play' || P.grab || P.inv > 1.2) { this.acc = 0; return; } const { x, z } = P.pos, r2 = TIGER.coinPick ** 2;
    const near = (c) => (c.x - x) ** 2 + (c.z - z) ** 2 < r2; let any = false; this.acc = Math.min(4, this.acc + dt * TIGER.pick);
    const grab = (it, c, fly) => { P.stow(it); S.bus.emit('took', it, 'me'); this.sum += it.v; this.gotT = 0.45; if (++this.got % 2) S.audio.play('gold', { vol: 0.24, rate: 1.7 + Math.min(0.7, this.got * 0.02) }); this.dirty = true; if (fly) Object.assign(fly, { st: BAG, t: 0, d: 0.22, ax: c.x, ay: c.y || 0, az: c.z }); };
    for (let i = 0; i < this.list.length; i++) { const c = this.list[i]; if (c.st !== REST || c.hold > 0 || !near(c)) continue; any = true; if (this.acc < 1) break; if (!P.room('token')) return this._stop(); this.acc--; grab(this._item(c, c), c, c); }
    for (let i = this.piles.length - 1; i >= 0; i--) { const p = this.piles[i]; if (!near(p)) continue; any = true; while (this.acc >= 1 && p.coins.length) { if (!P.room('token')) return this._stop(); this.acc--; grab(this._item(p.coins.pop(), p), p, null); } if (!p.coins.length) this.piles.splice(i, 1); }
    if (!any) this.full = false;
  }
  /** 背包满了：说一声，走开再说 */
  _stop() { if (this.full) return; this.full = true; this._flush(); const S = this.S; S.audio.play('bagfull'); S.floatP(L('背包满了！', 'Bag full!'), 'info', 0.95); }
  _flush() { if (!this.got) return; const S = this.S; S.floatP(`${L('金虎币', 'Tiger Coin')} ×${this.got}  +${money(this.sum,true)}`, 'gold', 1); S.audio.play('total', { vol: 0.4 }); this.total += this.got; this.got = this.sum = this.gotT = 0; }
  _draw() {
    let n = 0; for (const c of this.list) {
      let x = c.x, y = c.y, z = c.z, pitch = 0, s = 1;
      if (c.st === AIR) {
        if (c.t < 0) continue; const u = c.t / c.d; if (u < 1) { x = c.ax + (c.x - c.ax) * u; z = c.az + (c.z - c.az) * u; y = c.ay * (1 - u) + c.up * 4 * u * (1 - u); pitch = (1 - u) * c.sp; } else { const h = clamp((c.t - c.d) / 0.2, 0, 1); y = HOP * 4 * h * (1 - h); pitch = (1 - h) * 0.5; }
      } else if (c.st === BAG) { const u = clamp(c.t / c.d, 0, 1); this.S.player.back(_b); x = c.ax + (_b.x - c.ax) * u; z = c.az + (_b.z - c.az) * u; y = c.ay + (_b.y - c.ay) * u + 0.5 * u * (1 - u) * 4; s = 1 - 0.35 * u; pitch = u * 5; }
      if (n < TIGER.coinCap) this.mesh.setMatrixAt(n++, _m.compose(_p.set(x, y + THICK / 2 + 0.004, z), _q.setFromEuler(_e.set(pitch, c.yaw, 0)), _s.setScalar(s)));
    }
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true;
    this.piles.forEach((p, i) => this.tall.setMatrixAt(i, _m.compose(_p.set(p.x, THICK / 2, p.z), _q.setFromEuler(_e.set(0, p.yaw, 0)), _s.set(1, clamp(p.coins.length / TIGER.pile, 0.15, 2), 1)))); this.tall.count = this.piles.length; this.tall.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.mesh.dispose(); this.tall.dispose(); this.list = []; this.piles = []; }
}
