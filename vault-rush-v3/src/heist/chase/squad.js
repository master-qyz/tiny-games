// 断路追逐里的保安：头两个怎么进场、谁去守门、守门的怎么扑、卷闸砸到人怎么办。平常的追人、扑抓、晕倒还是 heist/guards.js 那一套。
import * as THREE from 'three';
import { L } from '../../i18n.js';
import { moveAgent } from '../guards.js';
import { chaserDelay, offPath, pathLen } from './route.js';

const DUST = { speed: 1.2, up: 0.8, size: 0.3 }, OUT = new Set(['sleep', 'nap', 'gone']); // 这几种不归追逐管
const turn = (g, yaw, k) => { g.yaw += Math.atan2(Math.sin(yaw - g.yaw), Math.cos(yaw - g.yaw)) * k; };
/** 派得动的：占名额、醒着、没拴住、没按住 */
const able = (g) => g.inCap && !g.extra && !g.leash && !OUT.has(g.state) && (g.kind === 'guard' || g.kind === 'swat');

export class Squad {
  constructor(C) { this.C = C; this.S = C.S; this.T = C.T; this.pose = { action: 'none', lean: 0 }; this.out = { x: 0, z: 0 }; this.v = new THREE.Vector3(); this.late = null; this.nd = this.down = 99; this.exit = null; const P = this.T.place[C.S.run?.place.id]; this.upto = P?.upto ?? this.T.chaser.upto; this.prowl = P?.prowl || null; this.wind = P?.wind ?? this.T.post.wind; this.wake = { ...this.T.post.wake.inner, ...P?.wake }; }
  /** 守哪种口就用哪套数：守侧窗的一套（exit），守正门的一套（inner） */
  _of(q, id) { return this.C.ways.exits[id].win ? q.exit : q.inner; }

  // ---------------------------------------------------------------- 派人
  /** 离 p 最近的安保门 */
  _door(p) { let b = null, bd = 1e9; for (const e of this.S.level.entries) { const d = Math.hypot(e.x - p.x, e.z - p.z); if (d < bd) { bd = d; b = e; } } return b; }
  /** 守侧窗的从街上包抄、翻窗进来：从安保门跑过去会和玩家走同一条路，擦肩而过却不理人，很怪 */
  _street(E) { const G = this.S.grid; let k = 1.5; while (k < 9 && G.isYard(E.x + E.nx * (k + 0.5), E.z + E.nz * (k + 0.5))) k += 0.5; k -= 1; return { x: E.x + E.nx * k - E.tx * 0.6, z: E.z + E.nz * k - E.tz * 0.6, s: 0, want: 1, in: E.in }; }
  /**
   * 路断了：一个去守还开着的出口，一个追人，平常加起来两个。exit 为 null 就是没断成，没有口要守，两个都追。
   * 场上已经有人的（钟先走完、有巡逻的银行）就近挑一个去守，不够两个再从安保门补。
   * 出口总要有人守：巡逻的全贴在人身边、一个也派不去的时候，另外补一个来守，那两个照样追。
   * 返回有没有人去守：只有场上已经满员、补不进来的时候才没有
   */
  assign(exit) {
    const S = this.S, D = S.guards, P = D.plan, spot = exit && this.C.ways.exits[exit]; this.exit = exit; if (D.wave === 0) { D.wave = 1; D.waveT = P.every; } // 钟刚响、头一波还没进门：照抱货响铃那样派
    const list = D.list.filter(able), wait = D.queue.filter((q) => !q.extra), want = Math.min(2, P.first, Math.max(0, P.max - list.length - wait.length) + list.length + wait.length); let n = list.length + wait.length, post = !exit;
    if (!post && list.length) { // 近的去守。巡逻的要是就在人身边，别派他：他去守门正好跟人抢同一条路，一路蹭着走
      const f = S.grid.distField(spot.in.x, spot.in.z, 0.42); let b = null, bd = Infinity; for (const g of list) { if (this.prowl && g.way && Math.hypot(g.x - S.player.pos.x, g.z - S.player.pos.z) < this.T.post.apart) continue; const d = S.grid.dist(f, g.x, g.z) + (g.stun > 0 ? 6 : 0); if (d < bd) { bd = d; b = g; } } if (b) { this._post(b, exit); post = true; }
    }
    for (const g of list) if (!g.post && g.state === 'patrol' && Math.hypot(g.x - S.player.pos.x, g.z - S.player.pos.z) < this.T.near) D.wake(g);
    if (!post && wait.length) { wait[0].post = exit; post = true; }
    if (!post && (n < want || n < P.max)) { D.queue.push({ t: this.T.post.delay, kind: 'guard', e: (spot.win ? null : this._door(spot.in)) || this._street(spot), post: exit, wave: 1 }); n++; post = true; }
    if (this.prowl && exit) for (const g of list) if (!g.post && g.way && !g.lure) g.hold = { t: 0, think: 0, yaw: g.yaw, safe: pathLen(this.C.route) * (1 - this.upto), f: null }; // 屋里巡逻的那个就是今晚追人的
    if (n < want) this._chasers(want - n); return post;
  }
  /** 追人的 k 个。头一个掐着点进门，第二个跟在他后面 */
  _chasers(k) {
    const S = this.S, D = S.guards, C = this.C, T = this.T.chaser, e = D._ways()[0]; if (!e) return; const cut = C.cut && C.ways.exits[C.cut], knock = cut && !cut.out ? this._outside(cut) : null, q = { t: knock ? T.min : T.max, kind: 'guard', e, first: true, knock, wave: 1 };
    D.queue.push(q); const more = []; for (let i = 1; i < k; i++) { const o = { t: q.t + i * 0.55, kind: 'guard', e, wave: 1, first: true }; more.push(o); D.queue.push(o); }
    this.late = { q, more, t: 0, think: 0, safe: pathLen(C.route) * (1 - this.upto), f: S.grid.distField(e.in.x, e.in.z, 0.42), g: null }; this.tick(0);
  }
  /**
   * 追人的那个什么时候进门：一边等一边按玩家此刻走到哪儿重算。只在响铃那一刻算一次的话，
   * 看错路、停下来想的人会晚两三秒，正好在小门外的走廊里和他撞个对脸。
   * 断楼里的口时，他先进来冲到卷闸外面撞门（隔着闸就在眼前，不然头九秒屏幕里一个保安都没有），算好的那一刻到了再绕过去追
   */
  tick(dt) {
    const Q = this.late; if (!Q) return; const S = this.S, C = this.C, T = this.T.chaser, P = S.player; Q.t += dt; const g = Q.g; if (g ? !g.knock : !S.guards.queue.includes(Q.q)) { this.late = null; return; } if (Q.q.knock && !g) return; // 他还在往门里冲
    if (g && Q.t > T.knock) { this._round(g); return; }
    if ((Q.think -= dt) > 0) return; Q.think = 0.25; const way = Q.t ? C.way() : C.route; if (!way?.length) return; if (g) { S.grid.distField(g.x, g.z, 0.42, Q.f); const b = g.knock; g.behind = offPath(way, b.x, b.z) < Math.min(this.T.knock.by, Math.hypot(b.x - P.pos.x, b.z - P.pos.z) - 0.8); } // 人还没到，待会儿要从他背后跑过去
    const w = this._after(way, Q.f, Q.safe);
    if (g) { if (w <= 0) this._round(g); return; }
    Q.q.t = Math.max(T.min - Q.t, Math.min(T.max - Q.t, w)); Q.more.forEach((o, i) => { o.t = Q.q.t + (i + 1) * 0.55; });
  }
  /** 照人此刻的脚程，从 f 量起的那个保安再等几秒动身才总在人身后 */
  _after(way, f, safe) {
    const S = this.S, P = S.player, T = this.T.chaser, cut = this.C.cut && this.C.ways.exits[this.C.cut]; return chaserDelay(S.grid, way, f, { vp: P.st.moveSpeed * P.speedMult() * S.mult.get('move') * T.pace, vg: S.guards.base * T.speed, end: pathLen(way) - safe, lag: cut && !cut.out ? T.lag.inner : T.lag.exit });
  }
  /**
   * 铃响时正在屋里巡逻的（后三家）：马上去追的话，十有八九在新路上和人迎面撞上。先让他原地转着找，人跑过去了再从后面追，和安保门进来的那个一样。
   * 跑到他跟前当场发现，回头喊一声
   */
  _search(g, dt, d) {
    const H = g.hold, S = this.S, P = S.player.pos; if (S.phase !== 'play' || g.lure || g.post) { g.hold = null; return null; } H.t += dt; const near = d < this.T.knock.bump && g.blind <= 0 && S.grid.los(g.x, g.z, P.x, P.z, 0.05);
    if (!near && (H.think -= dt) <= 0) { H.think = 0.25; const way = H.t > this.T.chaser.knock ? null : this.C.way(); if (!way?.length || this._after(way, (H.f = S.grid.distField(g.x, g.z, 0.42, H.f)), H.safe) <= 0) { g.hold = null; g.state = 'chase'; g.think = 0; return null; } }
    if (near) { g.hold = null; this._spin(g); return null; } if (!H.said) { H.said = true; S.ui.floatAt(this.v.set(g.x, 2.3, g.z), S.camera, L('哪儿响？', 'Where is it?'), 'bad', 1.5); }
    g.state = 'alert'; g.t = 0; g.vx = g.vz = 0; g.moved = 0; turn(g, H.yaw + Math.sin(H.t * 2.6) * 1.5, Math.min(1, dt * 9)); this.pose.action = 'none'; this.pose.lean = 0; return this.pose;
  }
  /** 人就在背后：先回头愣一下，再追 */
  _spin(g) { g.state = 'alert'; g.t = 0.55 - this.T.knock.turn; g.think = 0; this.S.audio.play('guardshout'); this.S.ui.floatAt(this.v.set(g.x, 2.3, g.z), this.S.camera, L('在后面！', 'Behind me!'), 'bad', 1.4); }
  _post(g, exit) { g.post = exit; g.bore = 0; g.think = 0; g.stood = false; }
  /** 保安刚进门（guard 钩子的 enter） */
  entered(g) {
    const q = g.q; if (q.first) g.speed = this.T.chaser.speed; if (q.knock && this.late) { g.knock = q.knock; g.beat = -1; this.late.g = g; }
    if (q.post) { this._post(g, q.post); g.speed = 1; if (!q.e.s) { const E = this.C.ways.exits[q.post]; g.state = 'post'; g.yaw = Math.atan2(-E.nx, -E.nz); } }
  }

  // ---------------------------------------------------------------- 铃响以前的巡逻
  /** 巡逻开始追人（guard 钩子的 chase）。铃响以前追得慢、忘得快：这会儿要罚的是扣掉的那几秒钟，不是一条命 */
  hunt(g) { const K = this.prowl; if (!K || this.S.alarm || !g.way || g.extra || g.kind !== 'guard') return; g.speed = K.speed; g.left = K.lost; }
  /** 铃一响都恢复平常的脚程 */
  rouse() { if (this.prowl) for (const g of this.S.guards.list) if (g.way && g.speed === this.prowl.speed) g.speed = 1; }
  /** 人在门外：屋里的巡逻看见了也不管，追到一半的掉头回去。不然他一路追到车尾，正码着货的人放下东西才跑得掉 */
  _stay(g) {
    if (this.S.alarm || !this.prowl || !g.way || g.extra || g.kind !== 'guard' || (g.state !== 'patrol' && g.state !== 'chase') || g.lure) return; const S = this.S, P = S.player.pos; if (!this.C.ways.outside(P.x, P.z)) return;
    g.see = Math.min(g.see, 0); if (g.state === 'patrol') return; g.state = 'patrol'; g.think = 0; g.wait = 0; g.fan.mesh.visible = true; S.ui.floatAt(this.v.set(g.x, 2.3, g.z), S.camera, L('外头不归我管', "Outside's not my job"), 'info', 1.2); S.mods.call('guard', g, 'lost');
  }

  // ---------------------------------------------------------------- 撞闸
  /** 卷闸外头（玩家的另一侧）、离玩家最近、又退得开几步助跑的地方。nx nz 从闸指向他，back 能退多远 */
  _outside(E) {
    const G = this.S.grid, P = this.S.player.pos, s = (P.x - E.x) * E.nx + (P.z - E.z) * E.nz > 0 ? -1 : 1, nx = E.nx * s, nz = E.nz * s, h = E.w / 2 - 0.7, pu = Math.max(-h, Math.min(h, (P.x - E.x) * E.tx + (P.z - E.z) * E.tz)), at = (u) => ({ x: E.x + E.tx * u + nx * 0.8, z: E.z + E.tz * u + nz * 0.8, nx, nz, back: 0 });
    for (const back of [1.7, 1.3, 0.9]) for (const u of [pu, 0, -h, h]) { const p = at(u); if (G.los(p.x, p.z, p.x + nx * (back + 0.01), p.z + nz * (back + 0.01), 0.38)) { p.back = back; return p; } }
    return at(pu);
  }
  /**
   * 在卷闸外面一下一下地撞：退两步，冲上来，咚。贴着门站是看不见人的（镜头从金库这边往下看，两米高的闸把他挡得只剩一个帽顶），退开那两步才露得出来。
   * 人从别处冒出来、看得见了，就直接追。可要是脚印正好从他背后经过（博物馆东宝库断圆门），他砸得入神，等人溜过去了才回头：不然每回都在走廊里迎面堵死。正往闸门跑的时候也一样，一心看着门
   */
  _bang(g, dt, d) {
    const S = this.S, P = S.player.pos, b = g.knock, T = this.T.knock; if (g.state === 'enter' || S.phase !== 'play') return null; if (g.lure) { this._round(g); return null; } if (g.blind <= 0 && d < (g.behind || g.beat < 0 ? T.bump : 9) && S.grid.los(g.x, g.z, P.x, P.z, 0.05)) { this._round(g, d < 6); return null; }
    this.pose.action = 'none'; this.pose.lean = 0; if (g.state !== 'knock') { g.state = 'knock'; g.think = 0; g.beat = -1; }
    if (g.beat < 0) { if (Math.hypot(b.x - g.x, b.z - g.z) > 0.35) { this._walk(g, b, dt); return this.pose; } g.beat = T.every; } // 先跑到门口，到了就撞头一下
    if ((g.beat += dt) >= T.every) {
      g.beat -= T.every; const near = Math.max(0, 1 - d / 16); g.hits = (g.hits || 0) + 1;
      if (g.hits % 3 === 1) { S.audio.play('guardshout'); S.ui.floatAt(this.v.set(b.x + b.nx * 0.8, 2.6, b.z + b.nz * 0.8), S.camera, g.hits > 1 ? L('开门！', 'Open up!') : L('把门打开！', 'Open this gate!'), 'bad', 1.2); }
      S.audio.play('doorbang', { vol: 0.25 + near * 0.4, rate: 1.15 }); S.engine.shake(0.08 + near * 0.22); S.fx.emit('dust', this.v.set(g.x - b.nx * 1.3, 0.7, g.z - b.nz * 1.3), 6, DUST); // 灰扑在玩家这一面
    }
    const u = g.beat, x0 = g.x, z0 = g.z, k = u < T.hit ? 0 : u < T.away ? (u - T.hit) / (T.away - T.hit) : u < T.run ? 1 : 1 - ((u - T.run) / (T.every - T.run)) ** 2; // 贴着门 → 退开 → 站一下 → 越冲越快
    const ax = Math.min(1, dt * (b.nx ? 20 : 8)), az = Math.min(1, dt * (b.nz ? 20 : 8)); g.x += (b.x + b.nx * b.back * k - g.x) * ax; g.z += (b.z + b.nz * b.back * k - g.z) * az; g.vx = dt > 0 ? ((g.x - x0) / dt) * Math.abs(b.nx) : 0; g.vz = dt > 0 ? ((g.z - z0) / dt) * Math.abs(b.nz) : 0; g.moved = Math.abs(g.vx + g.vz); turn(g, Math.atan2(-b.nx, -b.nz), Math.min(1, dt * 12));
    this.pose.lean = u < T.hit ? 0.5 : u < T.run ? -0.12 : 0.35; return this.pose;
  }
  /** 不撞了，去追。turn：人就在背后 */
  _round(g, turn = false) { g.knock = null; g.behind = false; this.late = null; if (g.state !== 'knock') return; if (turn) this._spin(g); else { g.state = 'chase'; g.think = 0; } }
  /** 那道闸被人砸开了，或者用不着撞了：直接追 */
  unbar() { if (this.late?.g) this._round(this.late.g); }

  // ---------------------------------------------------------------- 守门
  /** 每个保安每帧先过这里（drive 钩子）。返回姿势就是这里全管了，返回 null 走平常那一套。晕着、按住、飞在半空的，底座不来问 */
  drive(g, dt, d) {
    if (g.knock) return this._bang(g, dt, d); if (g.hold) return this._search(g, dt, d); this._stay(g);
    if (!g.post) return null; const S = this.S, P = S.player, T = this.T.post, E = this.C.ways.exits[g.post]; if (S.phase !== 'play') return null;
    if (this.C.ways.outside(P.pos.x, P.pos.z)) { this.release(g); return null; } // 人已经出去了：不守了，追
    if (g.lure) { if (g.state === 'post') g.state = 'chase'; return null; } // 被引开了，回头再来守
    if (g.state === 'chase' || g.state === 'alert') { g.state = 'post'; g.think = 0; g.cool = Math.max(g.cool, T.again); } // 扑空、被闪晕、被撞开以后，回去接着守
    if (g.state !== 'post') return null;
    const near = d < T.look && g.blind <= 0 && S.grid.los(g.x, g.z, P.pos.x, P.pos.z, 0.05), home = E.in, off = Math.hypot(home.x - g.x, home.z - g.z);
    if (near && d < (g.way && !g.stood ? T.pass : T.see) && g.cool <= 0 && P.inv <= 0 && !P.grab) { /* 巡逻的正赶去守门，路上一心看着门，碰到脸上了才扑 */ g.state = 'windup'; g.t = 0; g.wt = this.wind; S.ui.floatAt(this.v.set(g.x, 2.3, g.z), S.camera, L('！', '!'), 'bad', 1.6); return null; }
    if (off > 0.3) this._walk(g, home, dt); else { g.vx *= 0.8; g.vz *= 0.8; g.moved = 0; turn(g, near ? Math.atan2(P.pos.x - g.x, P.pos.z - g.z) : Math.atan2(-E.nx, -E.nz) + Math.sin(g.t * 1.3) * 0.5, Math.min(1, dt * 9)); if (!g.stood) { g.stood = true; S.bus.emit('exit:guard', { g, where: g.post }); } }
    // 人一直躲着不来：站够了就进去找，不能傻站到底
    if (near) g.bore = 0; else if (off < 1 && (g.bore += dt) > this._of(T.bored, g.post)) { this.release(g); return null; }
    this.pose.action = near ? 'grab' : 'none'; this.pose.lean = near ? -0.12 : 0; return this.pose;
  }
  _walk(g, home, dt) {
    const S = this.S, G = S.grid; if (g.homeV !== G.ver || g.home !== home) { g.homeV = G.ver; g.home = home; g.homeF = G.distField(home.x, home.z, 0.42, g.homeF); }
    if ((g.think -= dt) <= 0) { g.think = 0.2; if (!G.steer(g.homeF, g.x, g.z, 0.38, this.out, home)) { this.out.x = home.x; this.out.z = home.z; } g.tx = this.out.x; g.tz = this.out.z; }
    moveAgent(S, g, g.tx, g.tz, S.guards.base * g.speed * S.mult.get('guardSpeed'), dt); if (Math.hypot(g.x - g.tx, g.z - g.tz) < 0.3) g.think = 0;
  }
  /** 人从别处出去了，守门的愣多久才追。照人此刻的脚程算：走得慢的多给一会儿，不然院子里那几步每次都正好撞上 */
  _wake(id) {
    if (!this._of(this.T.post.wake, id)) return 0; const k = this.wake, P = this.S.player, len = pathLen(this.C.ways.path(P.pos.x, P.pos.z)); return len < 99 ? Math.max(k.min, Math.min(k.max, len / Math.max(1, P.speed) - k.lead)) : k.min;
  }
  /** 钟先走完、人被追着的时候才去抱货：在场的保安一齐愣住，给他掉头的工夫，不然在展台边当场就挨一下 */
  startle() { const D = this.S.guards, t = this.T.startle; for (const g of D.list) if (!(g.stun > 0) && !(g.pin > 0) && g.state !== 'enter' && !OUT.has(g.state)) { g.state = 'alert'; g.t = 0.55 - t; g.vx = g.vz = 0; this.S.ui.floatAt(this.v.set(g.x, 2.3, g.z), this.S.camera, L('？', '?'), 'bad', 1.6); } }
  /** 不守了，去追人。没人守的出口，脚印可以重新指过去 */
  release(g) {
    const e = g.post, w = this._wake(e); g.post = null; if (g.state === 'post') { g.state = w ? 'alert' : 'chase'; g.t = 0.55 - w; g.think = 0; } // alert 站满 0.55 秒就追（见 guards.js）
    for (const o of this.S.guards.list) if (o.post === e) return; if (this.C.guarded === e) { this.C.guarded = null; this.C.reroute(); }
  }

  // ---------------------------------------------------------------- 杂项
  /** 门洞线上压着手里推的、还在滑的大件：这时候砸下来会砸在货上 */
  jammed(id) { const b = this.C.ways.bars[id]; return this.S.heavy.list.some((p) => !p.loaded && (p.held || Math.hypot(p.vx, p.vz) > 0.3) && p.x > b.x0 - p.r && p.x < b.x1 + p.r && p.z > b.z0 - p.r && p.z < b.z1 + p.r); }
  /** 卷闸砸下来，把压在门洞线上的人和货挪到两边，免得卡进墙里 */
  clear(id) {
    const E = this.C.ways.exits[id], b = this.C.ways.bars[id], S = this.S, on = (o, r) => o.x > b.x0 - r && o.x < b.x1 + r && o.z > b.z0 - r && o.z < b.z1 + r;
    const push = (o, k) => { const n = (o.x + (o.vx || 0) * 0.1 - E.x) * E.nx + (o.z + (o.vz || 0) * 0.1 - E.z) * E.nz >= 0 ? k : -k; if (E.nx) o.x = E.x + E.nx * n; else o.z = E.z + E.nz * n; };
    for (const g of S.guards.list) if (on(g, 0.38)) { push(g, 0.8); if (E.nx) g.vx = 0; else g.vz = 0; g.think = 0; }
    for (const p of S.people.list) if (on(p, 0.3)) push(p, 0.75);
    for (const w of S.crew?.list || []) if (!w.in && on(w, 0.36)) { push(w, 0.8); if (E.nx) w.vx = 0; else w.vz = 0; }
    for (const p of S.heavy.list) if (!p.loaded && on(p, p.r)) { if (p.held) S.heavy.letGo(); push(p, p.r + 0.35); if (E.nx) p.vx = 0; else p.vz = 0; }
    for (const l of S.items.loose) if (l.y < 1 && on(l, l.r)) { push(l, 0.35 + l.r); if (l.rest) S.items.place(l.h, l.x, l.y, l.z, l.yaw); }
  }
  /** 离玩家最近、还能动的保安。nd 是他离多远，down 是最近那个躺着的（或被按住的）离多远 */
  nearest() { const P = this.S.player.pos; let b = null, bd = 99, down = 99; for (const g of this.S.guards.list) { if (OUT.has(g.state)) continue; const d = Math.hypot(g.x - P.x, g.z - P.z); if (g.stun > 0 || g.pin > 0) down = Math.min(down, d); else if (d < bd) { bd = d; b = g; } } this.nd = bd; this.down = down; return b; }
  /** 人已经跳起来了：最近那个扑个空，慢动作里正好看见 */
  miss(g) { if (!g || g.state === 'enter' || g.state === 'recover') return; const V = this.S.van.at, dx = V.x - g.x, dz = V.rear + 0.9 - g.z, l = Math.hypot(dx, dz) || 1; g.state = 'lunge'; g.t = 0; g.lx = (dx / l) * 7; g.lz = (dz / l) * 7; }
}
