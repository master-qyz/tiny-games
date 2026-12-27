// 断路追逐里的保安：头两个怎么进场、谁去守门、守门的怎么扑、卷闸砸到人怎么办。平常的追人、扑抓、晕倒还是 heist/guards.js 那一套。
import { moveAgent } from '../heist/guards.js';
import { chaserDelay, pathLen } from './route.js';

export class Squad {
  constructor(C) { this.C = C; this.S = C.S; this.T = C.T; this.pose = { action: 'none', lean: 0 }; this.out = { x: 0, z: 0 }; this.f = null; this.fv = -1; this.late = null; }

  // ---------------------------------------------------------------- 派人
  /** 路断了：一个去守还开着的出口，一个追人。钟自己走完再抱货的，保安已经在场，就近挑一个去守 */
  assign(exit) {
    const S = this.S, D = S.guards, spot = this.C.ways.exits[exit].in; this.exit = exit;
    if (D.wave === 0) { D.wave = 1; D.waveT = this.T.wave; } // 钟刚响、头一波还没进门：照抱货响铃那样派
    else if (D.queue.length) { D.queue[0].post = exit; return; }
    if (!D.list.length) {
      // 守侧窗的从街上包抄、翻窗进来：从安保门跑过去会和玩家走同一条路，擦肩而过却不理人，很怪
      const w = this.C.ways.exits.window, e = S.level.entries[0], yard = { x: w.x - 0.6, z: S.grid.oz + 1, s: 0, want: 1, in: spot };
      const q = { t: this.T.chaser.max, kind: 'guard', e, first: true }; D.queue.push({ t: this.T.post.delay, kind: 'guard', e: exit === 'window' ? yard : e, post: exit }, q); this.late = { q, t: 0, think: 0, safe: pathLen(this.C.route) * (1 - this.T.chaser.upto), f: S.grid.distField(e.in.x, e.in.z, 0.42), fr: null }; this.tick(0); return;
    }
    const f = S.grid.distField(spot.x, spot.z, 0.42); let b = null, bd = Infinity;
    for (const g of D.list) { const d = S.grid.dist(f, g.x, g.z) + (g.stun > 0 ? 6 : 0); if (d < bd) { bd = d; b = g; } }
    if (b) this._post(b, exit);
  }
  /**
   * 追人的那个什么时候进门：一边等一边按玩家此刻走到哪儿重算。只在响铃那一刻算一次的话，
   * 看错路、停下来想的人会晚两三秒，正好在小门外的走廊里和他撞个对脸
   */
  tick(dt) {
    const L = this.late; if (!L) return; const S = this.S, C = this.C, T = this.T.chaser, P = S.player; L.t += dt; if (!S.guards.queue.includes(L.q)) { this.late = null; return; }
    if ((L.think -= dt) > 0) return; L.think = 0.25; const way = L.t ? C._way() : C.route; if (!way) return;
    const w = chaserDelay(S.grid, way, L.f, { vp: P.st.moveSpeed * P.speedMult() * T.pace, vg: S.guards.base * T.speed, end: pathLen(way) - L.safe, lag: T.lag[C.cut] ?? T.lag.front });
    L.q.t = Math.max(T.min - L.t, Math.min(T.max - L.t, w));
  }
  _post(g, exit) { g.post = exit; g.bore = 0; g.think = 0; }
  /** 保安刚进门（guards.js 的 _enter 调） */
  entered(g, q) {
    if (q.first) g.speed = this.T.chaser.speed;
    if (q.post) { this._post(g, q.post); g.speed = 1; if (!q.e.s) { g.state = 'post'; g.yaw = 0; } }
  }

  // ---------------------------------------------------------------- 守门
  /** 每个保安每帧先过这里（在 guards.js 的状态机之前）。返回姿势就是这里全管了，返回 null 走平常那一套 */
  drive(g, dt, d) {
    if (!g.post) return null; const S = this.S, P = S.player, T = this.T.post, E = this.C.ways.exits[g.post]; if (S.phase !== 'play') return null;
    if (P.pos.z < E.z - 0.2) { this.release(g); return null; } // 人已经出去了：不守了，追
    if (g.state === 'chase' || g.state === 'alert') { g.state = 'post'; g.think = 0; g.cool = Math.max(g.cool, T.again); } // 扑空、被闪晕、被撞开以后，回去接着守
    if (g.state !== 'post') return null;
    const near = d < T.look && S.grid.los(g.x, g.z, P.pos.x, P.pos.z, 0.05), home = E.in, off = Math.hypot(home.x - g.x, home.z - g.z);
    if (near && d < T.see && g.cool <= 0 && P.inv <= 0 && !P.grab) { g.state = 'windup'; g.t = 0; g.wt = T.wind; S.ui.floatAt(this.C.v.set(g.x, 2.3, g.z), S.camera, '！', 'bad', 1.6); return null; }
    if (off > 0.3) this._walk(g, home, dt); else { g.vx *= 0.8; g.vz *= 0.8; g.moved = 0; const y = near ? Math.atan2(P.pos.x - g.x, P.pos.z - g.z) : Math.sin(g.t * 1.3) * 0.5; g.yaw += Math.atan2(Math.sin(y - g.yaw), Math.cos(y - g.yaw)) * Math.min(1, dt * 9); }
    // 人一直躲着不来：站够了就进去找，不能傻站到底
    if (near) g.bore = 0; else if (off < 1 && (g.bore += dt) > T.bored[g.post]) { this.release(g); return null; }
    this.pose.action = near ? 'grab' : 'none'; this.pose.lean = near ? -0.12 : 0; return this.pose;
  }
  _walk(g, home, dt) {
    const S = this.S, G = S.grid; if (!this.f || this.fv !== G.ver) { this.fv = G.ver; this.f = G.distField(home.x, home.z, 0.42, this.f); }
    if ((g.think -= dt) <= 0) { g.think = 0.2; if (!G.steer(this.f, g.x, g.z, 0.38, this.out, home)) { this.out.x = home.x; this.out.z = home.z; } g.tx = this.out.x; g.tz = this.out.z; }
    moveAgent(S, g, g.tx, g.tz, S.guards.base * g.speed, dt); if (Math.hypot(g.x - g.tx, g.z - g.tz) < 0.3) g.think = 0;
  }
  /** 不守了，去追人。没人守的出口，脚印可以重新指过去 */
  release(g) {
    const e = g.post, w = this.T.post.wake[e]; g.post = null; if (g.state === 'post') { g.state = w ? 'alert' : 'chase'; g.t = 0.55 - w; g.think = 0; } // alert 站满 0.55 秒就追（见 guards.js）
    for (const o of this.S.guards.list) if (o.post === e) return; if (this.C.guarded === e) { this.C.guarded = null; this.C.reroute(); }
  }

  // ---------------------------------------------------------------- 杂项
  /** 卷闸砸下来，把压在线上的人和货挪到两边，免得卡进墙里 */
  clear(b) {
    const z = (b.z0 + b.z1) / 2, S = this.S, on = (o, r) => o.x > b.x0 - r && o.x < b.x1 + r && o.z > b.z0 - r && o.z < b.z1 + r, side = (o) => (o.z + (o.vz || 0) * 0.1 >= z ? 1 : -1);
    for (const g of S.guards.list) if (on(g, 0.38)) { g.z = z + side(g) * 0.8; g.vz = 0; g.think = 0; }
    for (const p of S.people.list) if (on(p, 0.3)) p.z = z + side(p) * 0.75;
    for (const l of S.items.loose) if (l.y < 1 && on(l, l.r)) { l.z = z + side(l) * (0.35 + l.r); if (l.rest) S.items.place(l.h, l.x, l.y, l.z, l.yaw); }
  }
  /** 离玩家最近、还能动的保安 */
  nearest() { const P = this.S.player.pos; let b = null, bd = 99; for (const g of this.S.guards.list) if (!(g.stun > 0)) { const d = Math.hypot(g.x - P.x, g.z - P.z); if (d < bd) { bd = d; b = g; } } this.nd = bd; return b; }
  /** 人已经跳起来了：最近那个扑个空，慢动作里正好看见 */
  miss(g) { if (!g || g.state === 'enter' || g.state === 'recover') return; const V = this.S.van.at, dx = V.x - g.x, dz = V.rear + 0.9 - g.z, l = Math.hypot(dx, dz) || 1; g.state = 'lunge'; g.t = 0; g.lx = (dx / l) * 7; g.lz = (dz / l) * 7; }
}
