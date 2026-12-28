// 车后面拖着的一节：跟着走、挨撞、脱钩翻滚、画。C 的拖斗和回家那晚的金猫拖板都用它。
//   const t = new Trailer(E, { len, hw, gap, lag, hurt, mass, h, whip, make })     make() → 模型（Object3D 或 { root }），正面朝 +Z、原点在厢板正中的地面。wheels 是要转的轮子，一个或一串
//   whip：甩得够猛的时候，屁股扫到旁边的警车就把它扫飞（几米每秒算猛；不给 = 不会）。t.rubs 蹭过几次路边，连着蹭算一次
//   每帧在插件的 update(dt) 里叫 t.update(dt)；画也在里面。t.tail 写给 van.tail 是它自己写的，警车和镜头照着让开
// 它也是一只车身盒，但挂着的时候不进 g.solid：那边按“面包车、车流、警车、路障”四种分派后果，没有“拖着的”这一种。所以谁碰着它由这里自己查，
//   撞它 = 撞你的车：伤害走 E.crash，乘 o.hurt。脱了钩就是一只普通残骸，进 g.solid，会砸到后面的车。
import { Body, CAR, COP, OBS, HIT, overlap } from './hull.js';
import { REFLECT_LAYER } from './reflect.js';
import { clamp, damp } from '../core/util.js';
import { L } from '../i18n.js';

const SWING = (14 * Math.PI) / 180, BEND = 0.65, KEEP = 48; // 过弯最多往外甩几度；拖杆最多折多少（被撞得打转也不许折进车里）；面包车走过的路记几个点（高低起伏照着走一遍）
const PAIN = { car: 5, big: 8, cop: 4, cont: 9, wreck: 2.5 }; // 各样撞上拖着的那节，按车况扣多少（再乘 hurt）

export class Trailer extends Body {
  constructor(g, { len = 2.6, hw = 0.95, gap = 0.5, lag = 0.25, hurt = 1, mass = 1.1, h = 1.2, whip = 0, make }) {
    super(CAR); Object.assign(this, { g, len, hw, hl: len / 2, hh: h / 2, gap, lag, hurt, mass, whip, t: { big: true, hl: len / 2 } }); // t：残骸在车流名单里会被问到“大不大”
    this.on = true; this.swing = this.swingV = this.off = this.offV = this.pitch = this.roll = 0; this.cd = 0; this.spark = 0; this.rubs = 0; this.rubT = -9; this.path = []; this.yaw = g.van.yaw; this.first = true;
    const m = make(); this.model = m; this.root = m.root || m; g.scene.add(this.root); this.wheels = [this.root.userData?.wheels || m.wheels || []].flat(); g.van.tail = this.tail;
    this.root.traverse((o) => { if (o.isMesh && (o.material.transparent || o.userData.loot)) o.layers.disable(REFLECT_LAYER); });
  }
  /** 车尾后面多伸出几米 */
  get tail() { return this.on ? this.gap + this.len : 0; }
  /** 面包车开过 s 那一点的时候离地多高：拖着的跟着同一条线起落 */
  _trail(s) { const P = this.path; for (let i = P.length - 1; i > 0; i--) if (P[i - 1].s <= s) { const a = P[i - 1], b = P[i], k = b.s > a.s ? clamp((s - a.s) / (b.s - a.s), 0, 1) : 1; return a.h + (b.h - a.h) * k; } return P[0]?.h ?? 0; }
  update(dt) {
    const g = this.g, van = g.van; if (!this.on) return this._loose(dt); const P = this.path, last = P.at(-1), yv = van.yaw + van.jy; this.cd = Math.max(0, this.cd - dt);
    if (!last || van.s - last.s > 0.35) { const q = P.length >= KEEP ? P.shift() : {}; q.s = van.s; q.h = van.h; P.push(q); } else if (van.s < last.s) P.length = 0; // 开场摆车位会往回挪
    if (this.first) { this.first = false; this.yaw = yv; }
    this.yaw = damp(this.yaw, yv, 1 / this.lag, dt); const out = clamp(-van.latA * 0.007 - van.drift * 0.1, -SWING, SWING); // 往弯外甩：弹簧，会晃两下
    this.swingV += ((out - this.swing) * 60 - this.swingV * 7) * dt; this.swing = clamp(this.swing + this.swingV * dt, -SWING, SWING); this.offV += (-this.off * 70 - this.offV * 10) * dt; this.off = clamp(this.off + this.offV * dt, -1.1, 1.1);
    const a = yv + clamp(this.yaw + this.swing - yv, -BEND, BEND), arm = this.gap + this.hl, hs = van.s - Math.cos(yv) * van.hl, hx = van.x - Math.sin(yv) * van.hl, w0 = this.x; this.s = hs - Math.cos(a) * arm; this.x = hx - Math.sin(a) * arm + this.off; this.va = a;
    const lim = g.track.half(this.s) + g.margin(this.s, Math.sign(this.x)) - this.hw * Math.cos(a) - this.hl * Math.abs(Math.sin(a)) * 0.6; // 别扎进护栏
    if (Math.abs(this.x) > lim && !g.noWalls) { const sd = Math.sign(this.x); this.off += sd * lim - this.x; this.offV = Math.min(0, this.offV * sd) * sd; this.x = sd * lim; if (g.t - this.rubT > 0.6 && !g.over && !g.noSpawn) this.rubs++; this.rubT = g.t; if (van.v > 14 && (this.spark -= dt) <= 0) { this.spark = 0.3; g.fx.emit('spark', this.s, this.x + sd * this.hw, 0.5, 3, { drag: 0.8, speed: 4 }); } }
    this.v = van.v; this.vx = dt > 0 ? clamp((this.x - w0) / dt, -14, 14) : 0; const gy = g.ground(this.s, this.x), hy = Math.max(this._trail(this.s), gy); this.y = hy; this.air = hy > gy + 0.12;
    this.pitch = damp(this.pitch, Math.atan2(van.h - hy, arm + van.hl) * 0.8, 12, dt); this.roll = damp(this.roll, clamp(this.swing * 0.35 - this.offV * 0.02, -0.14, 0.14), 9, dt);
    this.hull.set(this.s, this.x, a, this.hw - 0.05, this.hl - 0.05, this.y, this.y + this.hh * 2); if (!g.over && !g.noWalls && this.y < 1) this._touch(); van.tail = this.tail;
    for (const w of this.wheels) w.rotation.x += (van.v * dt) / 0.36; this.draw();
  }
  // ---------- 谁碰着它 ----------
  _touch() {
    const g = this.g, h = this.hull; for (const b of g.solid.A) {
      if (b === g.van || b.gone) continue; const q = b.hull; if (Math.abs(q.s - h.s) > h.es + q.es || Math.abs(q.x - h.x) > h.ex + q.ex || Math.min(h.y1, q.y1) - Math.max(h.y0, q.y0) < 0.25 || !overlap(h, q)) continue; this._meet(b, HIT);
    }
  }
  /** 疼一下：一起撞上几辆也只算一次 */
  _pain(b, H, dmg, loss, what, v, heavy = false) {
    if (this.cd > 0) return; this.cd = 0.6; const g = this.g, sd = Math.sign(H.nx) || Math.sign(b.x - this.x) || 1; this.offV -= sd * 5; this.swingV += sd * 1.6;
    g.crash({ dmg: dmg * this.hurt, loss, shake: heavy ? 0.5 : 0.25, at: [H.s, H.x, 0.7], n: H, side: sd, light: !heavy, what, v, o: b });
  }
  _meet(b, H) {
    const g = this.g, S = g.solid, sd = Math.sign(b.x - this.x) || 1, side = Math.abs(H.nx) > Math.abs(H.ns), v = Math.abs((this.v - b.VS) * H.ns + (this.vx - b.vx) * H.nx);
    if (b.type === OBS) { if (b.dead) return; if (b.fixed) { this._pain(b, H, PAIN.cont, 0.02, 'cont', v, true); this.off -= sd * Math.min(H.d, 0.4) * (side ? 1 : 0.5); this.offV = -sd * 3; return; } g.obs.fling(b, this.v, sd * 5); if (b.def.dmg) this._pain(b, H, b.def.dmg * 0.4, b.def.loss * 0.4, 'prop', v); return; } // 面包车躲过去了，它没躲过去：只疼四成
    if (b.wreck) { if (v > 5) this._pain(b, H, PAIN.wreck, 0.003, 'wreck', v); b.vx += sd * 3; b.still = false; S.part(this, b, H, 0, 0.1); return this._sync(sd); }
    if (b.type === COP) { if (b.mode === 'parked') g.police.kill(b, sd, null); else if (this.whip && side && this.vx * sd - g.van.vx * sd > this.whip) { g.police.kill(b, sd, L('甩尾扫飞', 'Tail Swipe')); this.swingV -= sd * 1.2; return this._sync(sd); } else { const hard = side && (b.mode === 'ram' || -b.vx * sd > 5); if (hard && b.hit <= 0) { b.hit = 0.45; this._pain(b, H, b.K.dmg * 0.6 + PAIN.cop, b.K.loss, 'cop', v, true); b.vx = sd * 7; b.mode = 'tail'; b.t = 0; } else if (!side && b.s < this.s) b.v = Math.min(b.v, this.v * 0.95); } S.part(this, b, H, 0, 0.12); return this._sync(sd); }
    if (v > 6 && b.hit <= 0) { const big = b.t?.big; this._pain(b, H, big ? PAIN.big : PAIN.car, big ? 0.016 : 0.008, 'car', v, big); b.hit = 0.5; if (!big && !b.cross && v > 14) g.traffic.fling(b, this.v * 0.6, sd * 6, 6, sd); else { b.vx = (sd * 4) / Math.sqrt(b.mass); b.daze = 0.6; } }
    S.part(this, b, H, 0, b.t?.big || b.cross ? 0.6 : 0.2); this._sync(sd);
  }
  /** 分开的时候自己挪了多少，记进侧移里，下一帧慢慢弹回来 */
  _sync() { const a = this.va, arm = this.gap + this.hl, van = this.g.van; this.off = clamp(this.x - (van.x - Math.sin(van.yaw + van.jy) * van.hl - Math.sin(a) * arm), -1.1, 1.1); }

  // ---------- 脱钩 ----------
  /** 崩断了：留在路上翻滚，砸到谁算谁 */
  drop(vs = this.g.van.v * 0.55, vx = 0) {
    if (!this.on) return; const g = this.g, r = g.rng; this.on = false; g.van.tail = 0; this.yaw = this.va ?? this.yaw; this.y = Math.max(0, this.y); this.toss(vs, vx, 6.4, (r.chance(0.5) ? 1 : -1) * (3 + r() * 2), -3.4 - r() * 1.6, (r() - 0.5) * 2); g.solid.add(this); this.draw();
  }
  _loose(dt) {
    if (this.gone) return; const g = this.g; this.hit = Math.max(0, this.hit - dt); const imp = this.tumble(dt);
    if (imp > 2.6) { g.fx.emit('spark', this.s, this.x, 0.3, 10, { drag: 0.6, speed: 6 }); g.fx.emit('dust', this.s, this.x, 0.4, 8, { drag: 0.5, speed: 4, color: '#c99a5c' }); if (g.van.s - this.s < 60) g.audio.play('hit', { vol: 0.4, rate: 0.8 }); }
    if (g.van.s - this.s > 70) { this.gone = true; this.root.visible = false; return; } this.draw();
  }
  draw() {
    const T = this.g.track, r = this.root; if (this.mode === 'wreck') { T.placeQ(r, this.s, this.x, this.y, this.q); r.scale.set(1, 0.93, 0.95); const h = this.hull; this.g.fx.blob(h.s, h.x, Math.max(0, h.y0), Math.atan2(h.n, h.c), h.hw * 2, h.hl * 2); return; }
    T.place(r, this.s, this.x, this.y + 0.02, this.va, this.pitch, this.roll); this.g.fx.blob(this.s, this.x, this.y, this.va, this.hw * 2, this.hl * 2);
  }
  /** 模型的几何是大家共用的，离场由场景统一收；这里只把让位还回去 */
  dispose() { this.g.van.tail = 0; this.root.removeFromParent(); }
}
