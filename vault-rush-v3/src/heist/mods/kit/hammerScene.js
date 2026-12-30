// 命中表只在落锤时读一次。房间、通路和掉落照旧当场生效，墙皮、门扇和帽子按距离演。
import * as THREE from 'three';
import { KIT } from '../../../data/tune.js';
import { clamp } from '../../../core/util.js';
import { pose } from '../../pool.js';
import { HammerLoot } from './hammerLoot.js';

const K = KIT.hammer, J = K.pose, A = K.burst, _v = new THREE.Vector3();
const unit = (v) => clamp(v, 0, 1);
const arrival = (f, x, z) => f.gun ? Math.max(0, (x - f.x) * f.dx + (z - f.z) * f.dz) / A.jet : f.delay || 0;

export class HammerScene {
  constructor(m, inside) {
    const S = this.S = m.S; this.m = m; this.inside = inside; this.burst = m.art.burst; this.goods = new HammerLoot(S, this.burst);
    this.props = []; this.doors = []; this.guards = []; this.flying = []; this.end = 0;
    for (const o of S.level.jostle || []) this.props.push({ o, x: o.position.x, z: o.position.z });
    for (const r of S.player.bump.ropes.list) this.props.push({ rope: r, x: r.x, z: r.z });
    for (const p of S.people.list) this.props.push({ p });
    for (const p of S.crew.list) this.props.push({ p });
    for (const c of m.walls.cracks) this.props.push({ wall: c, x: c.x, z: c.z });
    for (const c of S.level.cases) this.props.push({ c, x: c.x, z: c.z });
    for (const b of S.level.boxes) this.props.push({ b, x: b.x, z: b.z });
    for (const s of S.level.shelves) if (s.kind === 'gold') this.props.push({ s, x: s.x, z: s.z });
  }
  // 不另建围栏，平移的是两根柱子和现有绳节的实例矩阵。绳子自己的模拟没动。
  rope(r, y) {
    if (!r.up || r.hid) return;
    for (const p of r.posts) p.g.position.y = y;
    const R = this.S.player.bump.ropes, m = R.mesh, n = r.p.length / 3 - 1;
    R._draw(r);
    for (let i = r.i * n; i < (r.i + 1) * n; i++) m.instanceMatrix.array[i * 16 + 13] += y;
  }
  source(x, z) {
    const m = this.m, G = this.S.grid;
    if (this.inside(G, m.f, x, z)) return m.f;
    for (const f of m.live) if (this.inside(G, f, x, z)) return f;
  }
  move(q, y, d) {
    const S = this.S;
    if (q.p) { const o = q.p.ch.root; o.position.y = (q.p.y || 0) + y; o.rotation.z = d; }
    else if (q.o) { q.o.position.y = y; q.o.rotation.z = d; }
    else if (q.rope) this.rope(q.rope, y + Math.abs(d));
    else if (q.wall) {
      const c = q.wall; c.panel?.set(c.slot, pose(c.x, 0, c.z, c.H ? 0 : Math.PI / 2, 0, d));
      if (c.mesh) c.mesh.rotation.z = d;
    }
    else if (q.c) q.c.obj.rotation.z = d;
    else if (q.b && !q.b.done) { q.b.door.mesh.rotation.z = d; S.level.doorBatch.refresh(q.b.door.mesh); }
    else if (q.s) {
      const s = q.s;
      for (let j = 0; j < s.n; j++) { const p = s.slots[j]; S.items.place(s.h[j], p.x, p.y + Math.abs(d), p.z, s.yaw, 0, d); }
    }
  }
  wind() {
    const m = this.m, power = unit(m.up / K.wind);
    for (let i = 0; i < this.props.length; i++) {
      const q = this.props[i], p = q.p || q, on = power && (q.wall ? !q.wall.open && (m.f.gun ? q.wall.hit === m.f.seq : q.wall.mesh && this.inside(this.S.grid, m.f, p.x, p.z, true))
        : !q.c?.done && !q.b?.done && this.source(p.x, p.z));
      if (on || q.on) this.move(q, 0, on ? Math.sin(this.S.t * J.tremor + i) * J.rattle * power : 0);
      q.on = !!on;
    }
    if (power >= 1) for (let i = 0; i < m.count; i++) {
      const q = m.list[i]; if (q.kind === 'guard') q.o.ch.root.rotation.y += J.rattle * power * Math.sin(this.S.t * J.tremor);
    }
  }
  hit() {
    const m = this.m, S = this.S;
    this.burst.strike(m); this.last = null; this.shaken = false; this.end = S.t + A.debris; m.art.floor = 0;
    for (const q of this.props) {
      if (q.on) { this.move(q, 0, 0); q.on = false; }
      if (q.b || q.c || q.s || q.wall) continue;
      const p = q.p || q, f = this.source(p.x, p.z); if (!f) continue;
      q.start = S.t + arrival(f, p.x, p.z) + J.wait + (f.gun ? 0 : J.travel * Math.hypot(p.x - f.x, p.z - f.z) / f.r);
    }
    for (let i = 0; i < m.count; i++) {
      const q = m.list[i], o = q.o, f = q.src; q.delay = arrival(f, o.x, o.z);
      if (q.kind === 'wall') { o.delay = f.gun ? o.dist / A.jet : q.delay; o.start = S.t + o.delay; this.flying.push(o); }
      if (q.kind === 'case' && !f.gun && o.x === m.f.x && o.z === m.f.z) m.art.floor = o.top.y;
    }
  }
  shatter(c, delay) {
    const S = this.S;
    if (delay > 0) { c.obj.userData.reset(); c.burstAt = S.t + delay; return; }
    c.obj.userData.shatter(); S.fx.emit('glass', _v.set(c.x, c.top.y + A.top, c.z), this.burst.low ? A.glassLow : A.glass, A.pane);
  }
  door(b, delay) {
    b.open = 1; // 已开。接手铰链，不让普通开箱动画再摆一遍。
    const hinge = b.door.mesh, left = hinge.position.x < 0, first = this.last !== b.wall;
    this.last = b.wall; this.doors.push({ b, at: this.S.t + delay, side: left ? -1 : 1, hang: first, fold: first ? J.fold : J.bent });
  }
  hinges() {
    const S = this.S;
    for (let i = this.doors.length - 1; i >= 0; i--) {
      const q = this.doors[i], t = S.t - q.at; if (t < 0) continue;
      const h = q.b.door.mesh, k = unit(t / J.door), hang = q.hang ? Math.sin(t * J.sway) * Math.exp(-t / J.hang) : 0;
      q.b.door.open(k); h.rotation.y += q.side * (Math.sin(k * Math.PI) * J.fold + hang * J.bent);
      h.rotation.z = q.side * k * (q.fold + hang * J.fold); h.rotation.x = k * q.fold * q.side;
      // 上角向外拧、下角往里折。只歪这扇门的局部矩阵，共用的门板模型不用拆。
      if (!q.b.safe) {
        const panel = h.children[0]; panel.matrixAutoUpdate = false;
        panel.matrix.elements[4] = q.side * k * J.bent; panel.matrix.elements[6] = k * q.fold;
      }
      S.level.doorBatch.refresh(h);
      if (t > (q.hang ? J.hang * 3 : J.door)) { this.doors[i] = this.doors[this.doors.length - 1]; this.doors.pop(); }
    }
  }
  down(g) {
    if (!g.ch.mesh?.skeleton || g.kind !== 'guard' && g.kind !== 'swat') return;
    const juice = this.S.carry.toss.juice;
    for (const old of this.guards) if (old.g === g) return;
    for (const old of juice.laps) if (old.g === g) juice._end(old);
    const q = { g, cap: g.kind === 'guard', said: 3, t: 0, spin: 0, vx: g.vx * J.hatSide, vy: J.hat, vz: g.vz * J.hatSide };
    if (q.cap) juice._loosen(g, q); this.guards.push(q);
  }
  sit(dt) {
    const S = this.S, juice = S.carry.toss.juice;
    for (let i = this.guards.length - 1; i >= 0; i--) {
      const q = this.guards[i], g = q.g, r = g.ch.root;
      if (!(g.stun > 0) || g.state !== 'stun') { juice._end(q); this.guards[i] = this.guards[this.guards.length - 1]; this.guards.pop(); continue; }
      const u = unit((q.t - J.blast) / J.spin);
      r.rotation.y = g.yaw + u * Math.PI * 4; r.position.y += Math.sin(Math.PI * u) * J.hop;
      if (u === 1 && !q.land) { q.land = true; S.fx.emit('star', _v.set(g.x, J.stars, g.z), A.stars, A.glint); S.audio.play('land', A.thump); }
      juice._sit(q, dt);
    }
  }
  after(dt) {
    const m = this.m, S = this.S, fx = this.burst;
    if (m.up || this.winding) this.wind(); this.winding = !!m.up;
    fx.begin(dt, m.raw);
    if (m.art.flash && m.art.o.visible) {
      const p = m.art.o.localToWorld(_v.set(.42, 0, 1.96)); fx.rays(p.x, p.y, p.z, 0, J.flash * m.art.flash / J.glint);
    }
    if (S.t <= this.end) {
      if (!this.shaken && fx.age >= J.blast) { S.engine.shake(K.shake); this.shaken = true; }
      for (const q of this.props) {
        if (q.c?.burstAt && q.c.burstAt <= S.t) { q.c.burstAt = 0; this.shatter(q.c, 0); }
        if (!q.start || S.t < q.start) continue;
        const u = unit((S.t - q.start) / J.jump); this.move(q, J.hop * 4 * u * (1 - u), J.rattle * Math.sin(u * Math.PI * 2));
        if (u === 1) q.start = 0;
      }
    }
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const c = this.flying[i], t = S.t - c.start; fx.wall(c, t); if (t > A.debris) { this.flying[i] = this.flying[this.flying.length - 1]; this.flying.pop(); }
    }
    this.sit(dt); this.hinges(); this.goods.update(dt); fx.finish();
  }
}
