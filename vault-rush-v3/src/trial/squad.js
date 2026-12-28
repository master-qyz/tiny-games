// 断路追逐里的保安：头两个怎么进场、谁去守门、守门的怎么扑、卷闸砸到人怎么办。平常的追人、扑抓、晕倒还是 heist/guards.js 那一套。
import * as THREE from 'three';
import { moveAgent } from '../heist/guards.js';
import { chaserDelay, pathLen } from './route.js';

const SOLID = { skip: 'door', circles: false }, DUST = { speed: 1.2, up: 0.8, size: 0.3 };

export class Squad {
  constructor(C) { this.C = C; this.S = C.S; this.T = C.T; this.pose = { action: 'none', lean: 0 }; this.out = { x: 0, z: 0 }; this.v = new THREE.Vector3(); this.late = null; this.nd = this.down = 99; }

  // ---------------------------------------------------------------- 派人
  /** 路断了：一个去守还开着的出口，一个追人。钟自己走完再抱货的，保安已经在场，就近挑一个去守 */
  assign(exit) {
    const S = this.S, D = S.guards, spot = this.C.ways.exits[exit].in; this.exit = exit;
    if (D.wave === 0) { D.wave = 1; D.waveT = this.T.wave; } // 钟刚响、头一波还没进门：照抱货响铃那样派
    else if (D.queue.length) { D.queue[0].post = exit; return; }
    if (!D.list.length) {
      // 守侧窗的从街上包抄、翻窗进来：从安保门跑过去会和玩家走同一条路，擦肩而过却不理人，很怪
      const w = this.C.ways.exits.window, e = S.level.entries[0], yard = { x: w.x - 0.6, z: S.grid.oz + 1, s: 0, want: 1, in: spot };
      const knock = this.C.cut === 'vault' ? this._outside() : null, q = { t: knock ? this.T.chaser.min : this.T.chaser.max, kind: 'guard', e, first: true, knock }; D.queue.push({ t: this.T.post.delay, kind: 'guard', e: exit === 'window' ? yard : e, post: exit }, q); this.late = { q, t: 0, think: 0, safe: pathLen(this.C.route) * (1 - this.T.chaser.upto), f: S.grid.distField(e.in.x, e.in.z, 0.42), g: null }; this.tick(0); return;
    }
    const f = S.grid.distField(spot.x, spot.z, 0.42); let b = null, bd = Infinity;
    for (const g of D.list) { const d = S.grid.dist(f, g.x, g.z) + (g.stun > 0 ? 6 : 0); if (d < bd) { bd = d; b = g; } }
    if (b) this._post(b, exit);
  }
  /**
   * 追人的那个什么时候进门：一边等一边按玩家此刻走到哪儿重算。只在响铃那一刻算一次的话，
   * 看错路、停下来想的人会晚两三秒，正好在小门外的走廊里和他撞个对脸。
   * 断圆门的一单，他先进来冲到卷闸外面撞门（隔着闸就在眼前，不然头九秒屏幕里一个保安都没有），算好的那一刻到了再绕过去追
   */
  tick(dt) {
    const L = this.late; if (!L) return; const S = this.S, C = this.C, T = this.T.chaser, P = S.player; L.t += dt; const g = L.g; if (g ? !g.knock : !S.guards.queue.includes(L.q)) { this.late = null; return; } if (L.q.knock && !g) return; // 他还在往门里冲
    if (g && L.t > T.knock) { this._round(g); return; }
    if ((L.think -= dt) > 0) return; L.think = 0.25; const way = L.t ? C._way() : C.route; if (!way) return; if (g) S.grid.distField(g.x, g.z, 0.42, L.f);
    const w = chaserDelay(S.grid, way, L.f, { vp: P.st.moveSpeed * P.speedMult() * T.pace, vg: S.guards.base * T.speed, end: pathLen(way) - L.safe, lag: T.lag[C.cut] ?? T.lag.front });
    if (g) { if (w <= 0) this._round(g); return; }
    L.q.t = Math.max(T.min - L.t, Math.min(T.max - L.t, w));
  }
  _post(g, exit) { g.post = exit; g.bore = 0; g.think = 0; }
  /** 保安刚进门（guards.js 的 _enter 调） */
  entered(g, q) {
    if (q.first) g.speed = this.T.chaser.speed; if (q.knock && this.late) { g.knock = q.knock; g.beat = -1; this.late.g = g; }
    if (q.post) { this._post(g, q.post); g.speed = 1; if (!q.e.s) { g.state = 'post'; g.yaw = 0; } }
  }

  // ---------------------------------------------------------------- 撞闸
  /** 圆门卷闸外头、离玩家最近、又退得开几步助跑的地方。back：能退多远 */
  _outside() {
    const b = this.C.bars.vault, G = this.S.grid, z = b.z0 - 0.5, px = Math.max(b.x0 + 0.7, Math.min(b.x1 - 0.7, this.S.player.pos.x)); let at = null;
    for (const back of [1.7, 1.3, 0.9, 0]) for (const x of [px, (b.x0 + b.x1) / 2, b.x0 + 0.7, b.x1 - 0.7]) if (!at && G.los(x, z, x, z - back - 0.01, 0.38)) at = { x, z, back };
    return at || { x: px, z, back: 0 };
  }
  /**
   * 在卷闸外面一下一下地撞：退两步，冲上来，咚。贴着门站是看不见人的（镜头从金库这边往下看，两米高的闸把他挡得只剩一个帽顶），退开那两步才露得出来。
   * 人从别处冒出来、看得见了，就直接追
   */
  _bang(g, dt, d) {
    const S = this.S, P = S.player.pos, b = g.knock, T = this.T.knock; if (g.state === 'stun' || g.state === 'enter' || S.phase !== 'play') return null; if (d < 9 && S.grid.los(g.x, g.z, P.x, P.z, 0.05)) { this._round(g); return null; }
    this.pose.action = 'none'; this.pose.lean = 0; if (g.state !== 'knock') { g.state = 'knock'; g.think = 0; g.beat = -1; }
    if (g.beat < 0) { if (Math.hypot(b.x - g.x, b.z - g.z) > 0.35) { this._walk(g, b, dt); return this.pose; } g.beat = T.every; } // 先跑到门口，到了就撞头一下
    if ((g.beat += dt) >= T.every) {
      g.beat -= T.every; const near = Math.max(0, 1 - d / 16); g.hits = (g.hits || 0) + 1;
      if (g.hits % 3 === 1) { S.audio.play('guardshout'); S.ui.floatAt(this.v.set(g.x, 2.6, b.z - 0.8), S.camera, g.hits > 1 ? '开门！' : '把门打开！', 'bad', 1.2); }
      S.audio.play('doorbang', { vol: 0.25 + near * 0.4, rate: 1.15 }); S.engine.shake(0.08 + near * 0.22); S.fx.emit('dust', this.v.set(g.x, 0.7, this.C.bars.vault.z1 + 0.2), 6, DUST); // 灰扑在玩家这一面
    }
    const u = g.beat, z0 = g.z, k = u < T.hit ? 0 : u < T.away ? (u - T.hit) / (T.away - T.hit) : u < T.run ? 1 : 1 - ((u - T.run) / (T.every - T.run)) ** 2; // 贴着门 → 退开 → 站一下 → 越冲越快
    g.x += (b.x - g.x) * Math.min(1, dt * 8); g.z += (b.z - b.back * k - g.z) * Math.min(1, dt * 20); g.vx = 0; g.vz = dt > 0 ? (g.z - z0) / dt : 0; g.moved = Math.abs(g.vz); g.yaw += Math.atan2(Math.sin(-g.yaw), Math.cos(-g.yaw)) * Math.min(1, dt * 12);
    this.pose.lean = u < T.hit ? 0.5 : u < T.run ? -0.12 : 0.35; return this.pose;
  }
  _round(g) { g.knock = null; this.late = null; if (g.state === 'knock') { g.state = 'chase'; g.think = 0; } }

  // ---------------------------------------------------------------- 守门
  /** 每个保安每帧先过这里（在 guards.js 的状态机之前）。返回姿势就是这里全管了，返回 null 走平常那一套 */
  drive(g, dt, d) {
    if (g.state === 'windup' || g.state === 'recover') this._solid(g); if (g.knock) return this._bang(g, dt, d);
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
    const S = this.S, G = S.grid; if (g.homeV !== G.ver || g.home !== home) { g.homeV = G.ver; g.home = home; g.homeF = G.distField(home.x, home.z, 0.42, g.homeF); }
    if ((g.think -= dt) <= 0) { g.think = 0.2; if (!G.steer(g.homeF, g.x, g.z, 0.38, this.out, home)) { this.out.x = home.x; this.out.z = home.z; } g.tx = this.out.x; g.tz = this.out.z; }
    moveAgent(S, g, g.tx, g.tz, S.guards.base * g.speed, dt); if (Math.hypot(g.x - g.tx, g.z - g.tz) < 0.3) g.think = 0;
  }
  /** 人从别处出去了，守门的愣多久才追。照人此刻的脚程算：走得慢的多给一会儿，不然院子里那几步每次都正好撞上 */
  _wake(e) {
    const k = this.T.post.wake[e]; if (!k) return 0; const C = this.C, P = this.S.player, len = pathLen(C.ways.path(P.pos.x, P.pos.z)); return len < 99 ? Math.max(k.min, Math.min(k.max, len / Math.max(1, P.speed) - k.lead)) : k.min;
  }
  /** 钟先走完、人被追着的时候才去抱货：在场的保安一齐愣住，给他掉头的工夫，不然在展台边当场就挨一下 */
  startle() { const D = this.S.guards, t = this.T.startle; for (const g of D.list) if (!(g.stun > 0) && g.state !== 'enter') { g.state = 'alert'; g.t = 0.55 - t; g.vx = g.vz = 0; this.S.ui.floatAt(this.v.set(g.x, 2.3, g.z), this.S.camera, '？', 'bad', 1.6); } }
  /** 不守了，去追人。没人守的出口，脚印可以重新指过去 */
  release(g) {
    const e = g.post, w = this._wake(e); g.post = null; if (g.state === 'post') { g.state = w ? 'alert' : 'chase'; g.t = 0.55 - w; g.think = 0; } // alert 站满 0.55 秒就追（见 guards.js）
    for (const o of this.S.guards.list) if (o.post === e) return; if (this.C.guarded === e) { this.C.guarded = null; this.C.reroute(); }
  }

  // ---------------------------------------------------------------- 杂项
  /** 起手和扑空收势那两段，guards.js 只加速度、不查碰撞：正式版没有卷闸看不出来，这里会滑穿过去，所以每帧推出来一次 */
  _solid(g) { this.v.set(g.x, 0, g.z); if (this.S.grid.resolve(this.v, 0.36, SOLID)) { g.x = this.v.x; g.z = this.v.z; } }
  /** 卷闸砸下来，把压在线上的人和货挪到两边，免得卡进墙里 */
  clear(b) {
    const z = (b.z0 + b.z1) / 2, S = this.S, on = (o, r) => o.x > b.x0 - r && o.x < b.x1 + r && o.z > b.z0 - r && o.z < b.z1 + r, side = (o) => (o.z + (o.vz || 0) * 0.1 >= z ? 1 : -1);
    for (const g of S.guards.list) if (on(g, 0.38)) { g.z = z + side(g) * 0.8; g.vz = 0; g.think = 0; }
    for (const p of S.people.list) if (on(p, 0.3)) p.z = z + side(p) * 0.75;
    for (const l of S.items.loose) if (l.y < 1 && on(l, l.r)) { l.z = z + side(l) * (0.35 + l.r); if (l.rest) S.items.place(l.h, l.x, l.y, l.z, l.yaw); }
  }
  /** 离玩家最近、还能动的保安。nd 是他离多远，down 是最近那个躺着的离多远 */
  nearest() { const P = this.S.player.pos; let b = null, bd = 99, down = 99; for (const g of this.S.guards.list) { const d = Math.hypot(g.x - P.x, g.z - P.z); if (g.stun > 0) down = Math.min(down, d); else if (d < bd) { bd = d; b = g; } } this.nd = bd; this.down = down; return b; }
  /** 人已经跳起来了：最近那个扑个空，慢动作里正好看见 */
  miss(g) { if (!g || g.state === 'enter' || g.state === 'recover') return; const V = this.S.van.at, dx = V.x - g.x, dz = V.rear + 0.9 - g.z, l = Math.hypot(dx, dz) || 1; g.state = 'lunge'; g.t = 0; g.lx = (dx / l) * 7; g.lz = (dz / l) * 7; }
}
