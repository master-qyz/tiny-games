// 回家那晚的街坊：先全躲在屋里，哪家灯亮了哪家的人出来，看一眼、欢呼一声，走到猫座边上站好；夜总会和画廊那批跟在拖板后面一路走过来。
//   new Crowd(S, tow)；hide() 全藏起来；door(店) 这家的人出门；update(dt, m) 跟着拖板的人；seat() 剩下的直接站好；done() 不管了（人由 folk 收）
import { makeRng, wrapAngle } from '../../../core/util.js';
import { STAND } from '../../../data/tune/neighbours.js';
import { BACK } from '../../../data/tune/street.js';
import { FIXED, SHOP_AT } from '../../../data/town.js';
import { ROUTE } from '../../light.js';
import { AXIS } from '../../plinth.js';

const [CX, CZ] = FIXED.cat.at, hyp = Math.hypot, TAIL = ['club', 'gallery'], CREW = ['rabbit', 'bear', 'raccoon', 'hacker', 'driver'];
/** 不能站人的长方形：拖板倒进来的道、吊臂转的那一片 [x0, x1, z0, z1] */
const KEEP = [[.4, 5.2, 2.7, 11], [AXIS[0] - 2.1, 1.9, AXIS[1] - 1.7, AXIS[1] + 2.4]];
/** 猫座四周能站人的点，从近到远：离开所有摆设、不挡拖板，朝着猫 */
export function slots(discs, n) {
  const C = []; for (let x = -5.6; x <= 11; x += .42) for (let z = -3.8; z <= 9.2; z += .42) { const d = hyp(x - CX, z - CZ); if (d < 3.25 || d > 9.5 || KEEP.some(([a, b, c, e]) => x > a && x < b && z > c && z < e) || discs.some((q) => hyp(q[0] - x, q[1] - z) < q[3] + .32)) continue; const back = Math.max(0, CZ - z) * .8, side = x < CX ? .3 : 0; C.push([x, z, d + back + side]); }
  C.sort((a, b) => a[2] - b[2]); const out = []; for (const [x, z] of C) { if (out.length >= n) break; if (out.every((q) => hyp(q[0] - x, q[1] - z) > .82)) out.push([x, z, Math.atan2(CX - x, CZ - z)]); } return out;
}

export class Crowd {
  constructor(S, tow) { this.S = S; this.tow = tow; this.wait = []; this.tail = []; this.out = new Set(); this.rnd = makeRng(19); this.plan(); }
  /** 谁从哪家出来、站哪。店主从自己店出来，路人轮着分到八家 */
  plan() {
    const { folk } = this.S, shops = Object.keys(ROUTE), all = folk.people.filter((p) => !p.gone && !p.spec.ghost && p.id !== 'player' && !CREW.includes(p.id) && p.id !== 'bean' && !(p.e.y > 1.7)); this.high = folk.people.filter((p) => p.e.y > 1.7); this.by = Object.fromEntries(shops.map((s) => [s, []])); const rest = [];
    for (const p of all) { const s = shops.find((id) => SHOP_AT[id].who === p.e.who); if (s) this.by[s].push(p); else rest.push(p); } rest.forEach((p, i) => this.by[shops[(i * 3 + (i >> 3)) % 8]].push(p));
    const S0 = slots(folk.paths.discs, all.length); const seq = shops.flatMap((s) => this.by[s]); /* 店主先挑近的 */ seq.sort((a, b) => +b.named - +a.named).forEach((p, i) => { p.slot0 = S0[i] || [9 + (i % 5) * .8, 8.6 - Math.floor(i / 5) * .8 % 4, -2]; });
  }
  hide() { for (const p of this.S.folk.people) { if (p.gone) continue; p.done(); p.rest(); p.hush = Infinity; p.s = .01; } const b = this.S.folk.find('bean'); if (b) { b.hush = 0; b.s = 1; b.put(); b.act('sleep', null); } return this; }
  show(p, x, z, yaw) { this.S.folk.place(p, x, z, yaw); p.s = .02; }
  /** 灯亮了：这家的人一个一个出来 */
  door(id) { if (this.out.has(id)) return; this.out.add(id); this.by[id].forEach((p, i) => this.wait.push({ p, id, t: .25 + i * .32 })); if (id === 'tea') for (const p of this.high) { p.hush = 0; p.s = .02; p.put(); p.act('cheer', 6); } }
  _go({ p, id }) {
    const a = SHOP_AT[id], [x, z] = a.door, j = this.rnd() - .5; this.show(p, x + j * .7, z, a.at[2]); const tail = TAIL.includes(id) && this.tail.length < BACK.followers && this.tow.m < this.tow.fwd * .62; p.act(p.named ? 'cheer' : ['cheer', 'lookup', 'wave'][Math.floor(this.rnd() * 3)], 1.1).then(() => { if (p.gone || p.hush > 0 || this.over) return; if (tail) { // 阿龙肩宽，走烤串摊和小汽车之间的空当，在路灯旁等车尾过去。
        const i = this.tail.length, way = p.spec.kind === 'long' && id === 'club' ? STAND.kerb : null; this.tail.push({ p, i, on: false }); p.walk(way?.at(-1) || [9.9 + (i % 3) * .7, 10.9], { speed: 2.5, act: 'cheer', pts: way && [[p.x, p.z], ...way] }).then((ok) => { const q = this.tail.find((e) => e.p === p); if (ok && q) q.on = true; }); } else this._home(p); });
  }
  _home(p, speed = 1.7 + this.rnd() * .7) { const q = p.slot0; p.walk([q[0], q[1]], { speed, yaw: q[2], act: this.rnd() < .4 ? 'wave' : null }).then((ok) => { if (ok && !this.over) p.act(['clap', 'lookup', 'wave', 'idle', 'bounce'][Math.floor(this.rnd() * 5)], 2 + this.rnd() * 3); }); }
  /** 跟在拖板后面的：排成两列半，车多快走多快；快到牌坊就拐进广场 */
  update(dt) {
    for (const w of this.wait.slice()) if ((w.t -= dt) <= 0) { this.wait.splice(this.wait.indexOf(w), 1); this._go(w); }
    const bx = this.tow.x; for (const q of this.tail.slice()) { if (!q.on) { if (this.tow.m > this.tow.fwd * .8) { this.tail.splice(this.tail.indexOf(q), 1); this._home(q.p, 2.4); } continue; } const p = q.p, tx = bx + 3.4 + Math.floor(q.i / 3) * 1.0 + (q.i % 3) * .22, tz = 12.7 + ((q.i % 3) - 1) * .72; if (tx < 6.6 || this.tow.m >= this.tow.fwd) { this.tail.splice(this.tail.indexOf(q), 1); this._home(p, 2.2); continue; }
      if (!q.cross && tx > p.x) continue; q.cross = true;
      const dx = tx - p.x, dz = tz - p.z, d = hyp(dx, dz), v = Math.min(3, d * 2.2); p.home0 = false; if (d > .02) { p.x += (dx / d) * Math.min(d, v * dt); p.z += (dz / d) * Math.min(d, v * dt); } p.v = v; const yaw = v > .5 ? Math.atan2(dx, dz) : -Math.PI / 2; p.yaw += wrapAngle(yaw - p.yaw) * (1 - Math.exp(-7 * dt)); p.turn = null; }
  }
  /** 全都出来站好（跳过、绞上去之前收队） */
  seat(ids = null) { this.wait.length = 0; this.tail.length = 0; for (const s in this.by) { this.out.add(s); for (const p of this.by[s]) { if (p.gone || (ids && !ids.includes(p.id))) continue; const q = p.slot0; this.S.folk.place(p, q[0], q[1], q[2]); p.s = 1; } } for (const p of this.high) { p.hush = 0; p.s = 1; p.put(); } }
  /** 还没走到的继续走，没出门的现在出门 */
  rush() { for (const s in this.by) this.door(s); for (const w of this.wait) w.t = Math.min(w.t, .6); }
  /** 离猫近的那几个，拍照、帮忙用 */
  get folks() { return Object.values(this.by).flat(); }
  done() { this.over = true; }
}
