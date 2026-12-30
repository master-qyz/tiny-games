// 飞行和散落的时钟还是 Items 的。每帧在它摆好以后改一次实例姿态，叠怀里、上盘、被伙计捡走就立刻交还。
import * as THREE from 'three';
import { KIT } from '../../../data/tune.js';
import { L } from '../../../i18n.js';
import { clamp, money, h } from '../../../core/util.js';

const K = KIT.hammer, Q = K.loot, A = K.burst, PI = Math.PI, _v = new THREE.Vector3();
const unit = (v) => clamp(v, 0, 1), mix = (a, b, u) => a + (b - a) * u;
export class HammerLoot {
  constructor(S, burst) {
    this.S = S; this.burst = burst; this.active = []; this.heads = []; this.point = {};
    this.last = -Infinity; this.next = this.gain = this.chain = 0; this.note = { vol: Q.loud, rate: 1 };
  }
  hud(root) {
    this.sum = h('b.float.num', { style: { animation: 'none', pointerEvents: 'none' } }); this.sum.hidden = true; root.append(this.sum);
  }
  // 一架金条按落点分堆，同一堆共用一个领头的。领头的先被捡走，后面那根站出来。
  add(it, handle, from, to, source, i, delay) {
    const row = source.row, j = it.type === 'gold' ? i % Q.stacks : i;
    const a = j * Q.fan + (source.yaw || 0), jewel = it.type === 'jewel', gold = it.type === 'gold';
    const dx = gold ? Math.sin(a) * Q.spread + (row.x - from.x) : Math.cos(a) * (jewel ? Q.spread : Q.wide);
    const dz = gold ? Math.cos(a) * Q.spread + (row.z - from.z) : Math.sin(a) * Q.spread + (jewel ? 0 : Q.out);
    const q = { it, h: handle, from: from.clone(), to, t: -delay - j * Q.beat, j, l: null, pull: null, ding: false,
      row, dx, dz, dur: K.air + (j % 4) * Q.stagger, height: mix(Q.low, Q.high, (j % 3) / 2) };
    this.active.push(q); return q;
  }
  // 账已经在背包里，接管的只是那次飞进包的句柄。飞得再慢也不延后装车。
  collect(q, f) {
    const S = this.S;
    if (S.t - this.last > Q.pause) this.chain = this.gain = 0;
    this.last = S.t; const rate = Q.faster ** this.chain++;
    const lag = Math.max(0, this.next - S.t, q.dur - q.t + Q.hop);
    this.next = S.t + lag + Q.pull * rate;
    q.pull = f; q.wait = lag; q.time = Q.collect * Math.max(Q.tip, rate); q.rate = Math.min(Q.limit, Q.bass + this.chain * Q.gain);
    f.dur = f.t + lag + q.time;
  }
  credit(q) {
    const S = this.S; this.note.rate = q.rate; S.audio.play('unload', this.note);
    this.gain += S.take.worth(q.it); this.until = S.t + Q.fade;
    if (this.sum) { this.sum.hidden = false; this.sum.textContent = L('+', '+') + money(this.gain); S.hud.kick(this.sum, 'pop'); }
  }
  label() {
    const S = this.S;
    if (!this.sum || this.sum.hidden) return;
    if (S.t >= this.until) { this.sum.hidden = true; return; }
    const p = S.engine.project(S.player.back(_v), S.camera, this.point), e = this.sum.style;
    e.left = (p.x / S.engine.w * 100 + Q.offset) + '%'; e.top = (p.y / S.engine.h * 100 - Q.lift) + '%';
  }
  // 连砸几处才可能超额。先给正在飞的货留位置，地上优先露出脚边的几堆。
  order(a, p) {
    for (let i = 0; i < a.length; i++) {
      const q = a[i]; let j = i;
      q.dist = !q.l || q.pull || q.l.gone || q.t < q.dur ? -1 : (q.l.x - p.x) ** 2 + (q.l.z - p.z) ** 2;
      while (j && a[j - 1].dist > q.dist) { a[j] = a[j - 1]; j--; }
      a[j] = q;
    }
  }
  update(dt) {
    const S = this.S, P = S.player, I = S.items, a = this.active;
    if (a.length > Q.cap) this.order(a, P.pos);
    const heads = this.heads; heads.length = 0;
    for (let i = 0; i < a.length; i++) {
      const q = a[i], l = q.l, h = q.h;
      if (l?.gone && !q.pull && !h.dead && P.bag.includes(q.it)) {
        for (const f of I.fly) if (f.h === h) { this.collect(q, f); break; }
      }
      if (h.dead || l?.gone && !q.pull || l?.hop) {
        if (q.pull && !q.paid) this.credit(q);
        a[i--] = a[a.length - 1]; a.pop(); continue;
      }
      q.t += dt;
      if (q.pull && (q.wait -= dt) <= 0) {
        const u = unit(-q.wait / q.time);
        if (!q.paid) { this.credit(q); q.paid = true; }
        if (heads.length >= Q.cap) { I.place(h, l.x, 0, l.z, 0, 0, 0, 0); continue; }
        heads.push(q); P.back(_v);
        I.place(h, mix(l.x, _v.x, u), mix(Q.up, _v.y, u) + Q.reach * Math.sin(u * PI), mix(l.z, _v.z, u), l.yaw + u * PI, u * PI * 2, 0, Q.land * (1 - u * Q.tip));
        continue;
      }
      const p = l || q.to; let stack = false;
      // 窄过道的落点少，小批金条先全部弹出，落地才并堆。
      if (!(q.row.i <= Q.stacks && q.t < q.dur)) for (const b of heads) if (!b.pull && b.it.type === q.it.type && Math.abs(b.to.x - q.to.x) + Math.abs(b.to.z - q.to.z) < Q.drift) { stack = true; break; }
      if (stack || heads.length >= Q.cap) {
        if (!q.hidden || !l?.rest || q.pull) I.place(h, p.x, 0, p.z, 0, 0, 0, 0);
        q.hidden = true; continue;
      }
      heads.push(q);
      if (q.t < 0) { I.place(h, q.from.x, q.from.y, q.from.z, 0, 0, 0, q.it.type === 'gold' ? 1 : 0); continue; }
      if (!q.ding && q.t < q.dur) {
        q.ding = true; this.note.rate = Math.min(Q.pitchMax, Q.pitch + q.j * Q.rise); S.audio.play(q.j % 2 ? 'gold' : q.j % 4 ? 'pickup' : 'belljing', this.note);
        if (!q.j && q.it.type !== 'jewel') S.fx.emit('cash', q.from, this.burst.low ? A.billsLow : A.bills, A.notes);
      }
      if (q.t < q.dur) {
        const u = q.t / q.dur, e = u * u, k = Math.sin(PI * u), s = mix(1, Q.land, u) + k * (Q.size - (1 + Q.land) / 2);
        const x = mix(q.from.x, p.x, e) + q.dx * k, z = mix(q.from.z, p.z, e) + q.dz * k, y = mix(q.from.y, Q.up, u) + k * (q.height - (q.from.y + Q.up) / 2);
        I.place(h, x, y, z, u * PI, u * PI * Q.turns * 2, k * PI, s);
        if (q.it.type === 'jewel' || q.it.type === 'diamond') this.burst.glitter(q.j, x, y, z, u, k, Q.cap - a.length);
      } else {
        const u = unit((q.t - q.dur) / Q.bounce), v = unit((q.t - q.dur - Q.bounce) / Q.roll);
        if (!q.hidden && q.still && l?.rest && !q.pull) continue;
        q.still = v === 1 && l?.rest;
        const y = Q.spring * 4 * u * (1 - u) + Q.hop * Math.abs(Math.sin(v * 2 * PI)) * (1 - v);
        I.place(h, p.x, y + Q.up * (1 - v), p.z, (l?.yaw || 0) * u, (v * (2 - v) * 2 + (Q.turns - 1) * (1 - u)) * 2 * PI, 0, Q.land);
      }
      q.hidden = false;
    }
    this.label();
  }
}
