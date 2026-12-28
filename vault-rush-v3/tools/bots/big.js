// 大活的司机：开猫头门 → 追上那一件 → 弄回车上。身体在 core.js。装：loadBots(page, ['big'])，再 __bots.run({ only:['big'], big:{ … } })
// 大活一（开市金币）：推着滚的东西停不住，所以摇杆永远指着“圆心该往哪走”，慢了自然拐得快；到车尾慢了就按一下推上去。
// 每件一份 HOW：move(S, B, b, body) 搬着的时候怎么走 · tasks(S, B, body) 出来以后、放下的时候干什么 · react(S, B, b, body) 要当场接管的那一刻（可以不写）。以后几件往里加。
// 另外几样给脚本用：__big.map() 信用社还没换成第三版图的时候先换上（换好以后什么都不做）；__big.job() 场上的大活；__big.roofAt() 绑在车顶哪儿
import { register } from './core.js';

const hyp = Math.hypot, job = (S) => S?.mods?.list.find((m) => m.which) || null, _o = {}, idle = () => ({ move: { x: 0, y: 0 }, run: false, action: false, throw: false, tool: false });
/** 抱着走的那几件：顺着路回车尾，到了就按一下装上去。r 人加货多粗 */
const carry = (S, B, b, body, r, run) => {
  const V = S.van.at, g = S.grid, P = S.player.pos, to = { x: V.x, z: V.rear + 1.1 }; if (body._cf?.v !== g.ver) body._cf = { v: g.ver, f: g.distField(to.x, to.z, r) }; const at = g.steer(body._cf.f, P.x, P.z, r - 0.06, _o, to) ? _o : to, dx = at.x - P.x, dz = at.z - P.z, l = hyp(dx, dz) || 1;
  body._at = at; b.move.x = dx / l; b.move.y = -dz / l; b.run = run; if (B.tail(P.x, P.z) < 2) b.action = body.t % 0.4 < 0.2; const c = S.interact.cur; if (c && !c.dim && (c.kind === 'door' || c.kind === 'kick')) b.action = c.mode === 'hold' || body.t % 0.4 < 0.2; return b;
};
const HOW = {
  coin: {
    move(S, B, b, body) {
      const V = S.van.at, g = S.grid, to = { x: V.x, z: V.rear + 0.6 }; if (body._bf?.v !== g.ver) body._bf = { v: g.ver, f: g.distField(to.x, to.z, 0.56) }; const at = g.steer(body._bf.f, B.pos.x, B.pos.z, 0.5, _o, to) ? _o : to; let dx = at.x - B.pos.x, dz = at.z - B.pos.z; const l = hyp(dx, dz) || 1, hx = Math.sin(B.yaw), hz = Math.cos(B.yaw), off = (dx * hx + dz * hz) / l;
      const slow = off < 0.5 && B.v > 1.4 ? 0.35 : 1; b.move.x = (dx / l) * slow; b.move.y = (-dz / l) * slow; if (B.tail() < 2.2 && B.v < 1.3) b.action = body.t % 0.4 < 0.2;
    },
    react(S, B, b, body) { // 它自己还在滚：追着跑，够得着就扶
      if (B.phase !== 'out' || B.st !== 'roll' || !B.v || S.player.held) return null; if (hyp(B.pos.x - S.player.pos.x, B.pos.z - S.player.pos.z) > 1.2) body.go(b, B.pos.x, B.pos.z, { near: 0.9 }); else if (B.slip <= 0) body.beat(b, 'action'); return b;
    },
    tasks(S, B) {
      const P = S.player, near = () => hyp(B.pos.x - P.pos.x, B.pos.z - P.pos.z) < 1.25, flat = B.st !== 'roll', t = { score: 90, at: B.pos, near, wide: 0.42, until: () => B.phase === 'move' };
      return [flat ? { ...t, id: 'raise', do: 'hold', sec: 4, gone: () => B.phase === 'home' || B.st === 'roll' } : { ...t, id: 'fetch', do: 'tap', sec: 3, gone: () => B.phase === 'home' || B.st !== 'roll' }]; // 躺平了要按住扶起来，立着的点一下就行
    },
  },
  // 铃铛：先塞严（扛钱袋、背包里的钞票都行），再抱走。big:{ loud:true } 不塞直接抱　{ rush:true } 一路按着跑键
  bell: {
    move(S, B, b, body) { carry(S, B, b, body, 0.6, !!body.o.big?.rush); },
    tasks(S, B, body) {
      if (B.st !== 'set') return []; const P = S.player, H = P.held, near = () => hyp(B.pos.x - P.pos.x, B.pos.z - P.pos.z) < 1.3, t = { at: B.pos, near, wide: 0.42, gone: () => B.phase === 'home' || B.st !== 'set' };
      if (H?.kind === 'sack') return B._need() > 0 ? [{ ...t, id: 'stuff', score: 95, do: 'tap', sec: 3, until: () => !P.held }] : [{ id: 'free', score: 95, do: 'throw', sec: 0.4, until: () => !P.held }]; if (H) return [{ id: 'free', score: 95, do: 'throw', sec: 0.1, until: () => !P.held }];
      if (!body.o.big?.loud && !B.rung && B.fill < 0.9) {
        if (B._paper()) return [{ ...t, id: 'paper', score: 92, do: 'tap', sec: 4, until: () => B.fill >= 0.9 || !B._paper() }];
        const l = S.items.loose.filter((q) => q.type === 'coin' && q.rest).map((q) => ({ q, d: body.dist(q.x, q.z) })).sort((p, q) => p.d - q.d)[0]; if (l && l.d < 30) return [{ id: 'sack', score: 91, at: l.q, r: 1, near: () => hyp(l.q.x - P.pos.x, l.q.z - P.pos.z) < 1.1, do: 'tap', sec: 2, until: () => !!P.held, gone: () => l.q.gone }];
      }
      return [{ ...t, id: 'lift', score: 90, do: 'hold', sec: 2, until: () => B.phase === 'move' }];
    },
  },
  // 左眼：先去拉闸，黑着挑那只会眨眼的。big:{ guess:n } 不拉闸，先硬拿错 n 只　{ again:true } 逃跑路上再拉一次闸
  eye: {
    move(S, B, b, body) { carry(S, B, b, body, 0.52, false); },
    react(S, B, b, body) { const k = B.kn; if (!body.o.big?.again || B.phase !== 'move' || !k || k.n < 1 || B.dark.on || !S.alarm || S.player.pos.x < k.x - 0.6) return null; if (hyp(k.x - S.player.pos.x, k.z - S.player.pos.z) > 0.8) body.go(b, k.x, k.z, { near: 0.5, r: 0.52 }); else b.action = true; return b; },
    tasks(S, B, body) {
      if (B.st === 'set') return [{ id: 'back', score: 90, at: B.pos, near: () => B._near(S.player.pos.x, S.player.pos.z) < 0.8, do: 'hold', sec: 2, until: () => B.phase === 'move' }]; if (B.st !== 'tray') return [];
      const P = S.player, k = B.kn, bad = (body.o.big?.guess || 0) > B.wrong, e = bad ? B.eyes.find((q) => !q.real && !q.gone) : B.eye, c = B.tray.position, q = B.spot, w = 0.71 + 0.5; if (!bad && !B.halo && !B.dark.on && !B.rung && !body.o.big?.guess) return [{ id: 'knife', score: 95, at: k, r: 0.5, do: 'hold', sec: 2, until: () => B.dark.on }];
      // 站到盘子朝外的那一边，正对着它那一列；同一列靠后的，点几下换过去再按住
      const at = { x: c.x + q.dx * w + q.dz * e.u, z: c.z + q.dz * w - q.dx * e.u }, cup = { x: c.x + e.u * q.dz + e.v * q.dx, z: c.z - e.u * q.dx + e.v * q.dz };
      return [{ id: 'pick', score: 92, at, r: 0.16, near: () => hyp(at.x - P.pos.x, at.z - P.pos.z) < 0.18, play: (T, dt, me) => { const b = idle(); if (hyp(at.x - P.pos.x, at.z - P.pos.z) > 0.2 && !me._pk) { me.go(b, at.x, at.z, { near: 0.16, run: hyp(at.x - P.pos.x, at.z - P.pos.z) > 2.5 }); return b; } if (B.sel !== e.i) { me.beat(b, 'action'); me._pk = 0; } else { me._pk = 1; b.action = (me._ph = me._ph || me.t) && me.t - me._ph > 0.3; } if (B.phase === 'move' || e.gone) { me._pk = me._ph = 0; me.job = null; me.acting = null; } else if (!b.action) me.face(b, cup.x, cup.z); return b; }, until: () => B.phase === 'move' || e.gone }];
    },
  },
  // 铜牌：拧四颗，巡逻来看就停手；扛着走，路上碰见巡逻就蹲下装牌子。big:{ rash:true } 听见人来也不停手　{ bold:true } 路上不躲
  plaque: {
    move(S, B, b, body) {
      const P = S.player.pos, o = body.o.big || {}, risk = (g, r) => { const d = hyp(g.x - P.x, g.z - P.z), a = Math.abs(Math.atan2(Math.sin(Math.atan2(P.x - g.x, P.z - g.z) - g.yaw), Math.cos(Math.atan2(P.x - g.x, P.z - g.z) - g.yaw))); return g.stun <= 0 && d < r && (a < 0.95 || d < 2.2) && S.grid.los(g.x, g.z, P.x, P.z, 0.05); };
      if (!S.alarm && !o.bold) { if (S.guards.list.some((q) => q.state === 'patrol' && (['come', 'read'].includes(B.eyes.get(q)?.st) || risk(q, B.hide ? 8.4 : 7.6)))) { b.throw = true; body._hid = body.t; return b; } if (body.t - (body._hid ?? -9) < 0.6) { b.throw = true; return b; } } // 他念完转身了再起来
      carry(S, B, b, body, 0.48, false);
    },
    react(S, B, b, body) { if (B.phase !== 'out' || body.o.big?.rash || S.alarm) return null; const P = S.player.pos, g = S.guards.list.find((q) => q.state === 'patrol' && q.stun <= 0 && (q.lure || q.see > 0.05 || hyp(q.x - P.x, q.z - P.z) < 5.5) && hyp(q.x - P.x, q.z - P.z) < 7.5); return g && hyp(B.at.x - P.x, B.at.z - P.z) < 2.2 ? b : null; },
    tasks(S, B) {
      const P = S.player, near = () => B._near(P.pos.x, P.pos.z) < 1.05, q = B.spot; if (B.st === 'rack') { const v = B._screw(B.left - 1, B.at.clone()), n = B.left; return [{ id: 'screw', score: 92, at: { x: v.x + q.dx * 0.7, z: v.z + q.dz * 0.7 }, r: 0.35, near: () => B._near(P.pos.x, P.pos.z) < 0.55, do: 'hold', sec: 3, until: () => B.left < n }]; }
      return B.st === 'flat' || B.st === 'set' ? [{ id: 'lift', score: 90, at: B.pos, near, do: 'hold', sec: 2, until: () => B.phase === 'move' }] : [];
    },
  },
  // 胡须：过窄门先退到正前方再直着走；铃响后有人贴上来就抡一圈。big:{ crook:n } 头 n 回故意斜着撞门
  whisker: {
    move(S, B, b, body) {
      const P = S.player.pos, V = S.van.at, G = S.grid, o = body.o.big || {}; carry(S, B, b, body, 0.46, false); const at = body._at; if (S.alarm && !(B.cd > 0) && S.guards.list.some((g) => !(g.stun > 0) && !['gone', 'sleep', 'patrol'].includes(g.state) && hyp(g.x - P.x, g.z - P.z) < 1.35)) { body.beat(b, 'throw'); return; } if (hyp(V.x - P.x, V.rear - P.z) < 2.5) return;
      for (const g of B.gaps) { const al = (P.x - g.x) * g.ux + (P.z - g.z) * g.uz, la = (P.x - g.x) * g.uz - (P.z - g.z) * g.ux, sd = Math.sign(al) || 1, d = Math.abs(al); if (d > 2.6 || Math.abs(la) > 2.2) continue; const ta = (at.x - g.x) * g.ux + (at.z - g.z) * g.uz, tl = (at.x - g.x) * g.uz - (at.z - g.z) * g.ux; if ((ta * sd > 0.3 && d > 0.4) || (Math.abs(tl) > 3 && ta * sd > 0)) continue;
        const crook = (o.crook || 0) > B.n.ting; let x = -g.ux * sd, z = -g.uz * sd; if (crook) { if (d > 0.4) { x += g.uz * 0.62; z -= g.ux * 0.62; } } else if (d > 0.45) { const off = Math.abs(la) > 0.14 && d < 1.1 ? 1.5 : 0; if (off) { x = g.x + g.ux * sd * 1.6 - P.x; z = g.z + g.uz * sd * 1.6 - P.z; } else { x -= g.uz * la * 1.8; z += g.ux * la * 1.8; } } const l = hyp(x, z) || 1; b.move.x = x / l; b.move.y = -z / l; break; }
    },
    tasks(S, B) { const P = S.player; return B.st === 'lie' || B.st === 'set' ? [{ id: 'lift', score: 90, at: B.pos, near: () => B._near(P.pos.x, P.pos.z) < 1.05, do: 'tap', sec: 2, until: () => B.phase === 'move' }] : []; },
  },
  // 右爪：照着板车钻得过的路走，有人扒车就走回去推，到车尾按住绞。big:{ lazy:true } 扒车也不推
  paw: {
    move(S, B, b, body) {
      const P = S.player.pos, T = B.tow, V = S.van.at, g = S.grid; if (T.grips.length && !body.o.big?.lazy) { const d = hyp(T.x - P.x, T.z - P.z); if (d > T.r + 0.95) { b.move.x = (T.x - P.x) / d; b.move.y = -(T.z - P.z) / d; } else body.beat(b, 'action'); return; }
      if (T.nearRear(2)) { b.action = !B.act0; return; } const to = { x: V.x, z: V.rear + 0.7 }; if (body._pf?.v !== g.ver) body._pf = { v: g.ver, f: g.distField(to.x, to.z, 0.78) }; const at = g.steer(body._pf.f, P.x, P.z, 0.7, _o, to) || g.steer(g.distField(to.x, to.z, 0.42), P.x, P.z, 0.4, _o, to) ? _o : to, dx = at.x - P.x, dz = at.z - P.z, l = hyp(dx, dz) || 1; b.move.x = dx / l; b.move.y = -dz / l;
    },
    tasks(S, B) { const P = S.player, T = B.tow, k = T.grips.length; return B.st === 'cart' ? [{ id: k ? 'shove' : 'rope', score: 90, at: B.pos, near: () => hyp(T.x - P.pos.x, T.z - P.pos.z) < T.r + 0.9, do: 'tap', sec: 2, until: () => (k ? T.grips.length < k : B.phase === 'move') }] : []; },
  },
};
register('big', {
  order: 5, when: (S) => !!job(S)?.spot,
  react(S, mem, dt, body) {
    const B = job(S), H = HOW[B.which], b = idle(); if (S.player.grab) { body.beat(b, 'action'); return b; }
    const r = H.react?.(S, B, b, body); if (r) return r; if (B.phase === 'move') { H.move(S, B, b, body); return b; } return null;
  },
  tasks(S, mem, body) {
    const B = job(S), q = B.spot, P = S.player; if (B.phase === 'wait') return P.held ? [] : [{ id: 'open', score: 50, at: { x: q.fx + q.dx * 0.8, z: q.fz + q.dz * 0.8 }, do: 'hold', sec: 3, until: () => B.phase !== 'wait' }];
    return B.phase === 'out' || B.phase === 'rest' ? HOW[B.which].tasks(S, B, body, mem) : [];
  },
});
globalThis.__big = {
  job: () => job(globalThis.__vr.cur),
  /** 绑上车顶的那一件现在在哪：[离车中线, 最低点多高, 前后中点离车尾]，按车现在停的（或者已经开走的）地方算；没绑着返回 null */
  roofAt() {
    const S = globalThis.__vr.cur, k = cat(S)?.s, o = k ? k.state === 'loaded' && !cat(S).fly && k.mesh : S.van.root.getObjectByName('big:' + job(S)?.which); if (!o) return null; S.van.root.updateWorldMatrix(true, true); let x0 = 1e9, x1 = -1e9, y = 1e9, z0 = 1e9, z1 = -1e9; const v = o.position.clone();
    o.traverse((m) => { const p = m.isMesh && m.visible && m.geometry.attributes.position; if (p) for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y = Math.min(y, v.y); z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z); } });
    const r = S.van.root.position; return [(x0 + x1) / 2 - r.x, y, (z0 + z1) / 2 - (r.z - S.van.van.rear)].map((n) => +n.toFixed(2));
  },
  async map() {
    const { MAPS, fillMap } = await import('/src/data/maps/index.js'); if (MAPS.corner.cat) return false; const [B, D] = await Promise.all([import('/src/data/maps/banks.js'), import('/src/game/deal.js')]), raw = fillMap('corner', B.MAPS.corner);
    Object.defineProperty(MAPS, 'corner', { configurable: true, enumerable: true, get: () => { const S = globalThis.__vr.cur; return S?.phase === 'boot' && S.run?.hand ? D.compose(raw, S.run.hand) : raw; } }); return true; // 发牌读空图，搭场景读填好牌的图
  },
};
/** 第一单照着箭头走的司机：眼睛只看箭头指哪、第几步，手上做那一步教的动作。装：loadBots(page, ['big'])，run({ only:['coach'] }) */
register('coach', {
  order: 4, when: (S) => !!S.api.coach,
  react(S, mem, dt, body) {
    const T = S.tut, P = S.player, n = S.api.coach.step, g = T.goal, b = { move: { x: 0, y: 0 }, run: false, action: false, throw: false, tool: false }, V = S.grid.van, cur = S.interact.cur; if (P.grab) { body.beat(b, 'action'); return b; } if (P.busy?.lock) return b;
    if (n === 6 && mem.last !== 6 && P.held) { b.throw = body.t % 0.4 < 0.2; return b; } mem.last = n; if (!g) return b;
    if (P.held?.kind === 'sack') { // 扛着钱袋：站到离车尾四米正后方，对着车厢蓄力，圈一亮就松手
      const dx = V.x - P.pos.x, dz = V.rear - P.pos.z, d = hyp(dx, dz), R = P.st.throwRange; if (P.charge > 0) { b.move.x = (dx / d) * 0.6; b.move.y = (-dz / d) * 0.6; b.throw = P.charge < Math.min(1, (d / R - 0.22) / 0.78); return b; }
      const at = { x: V.x, z: V.rear + 3.9 }; if (hyp(P.pos.x - at.x, P.pos.z - at.z) > 0.5) { body.go(b, at.x, at.z, { near: 0.3 }); return b; } if (body.face(b, V.x, V.rear)) b.throw = !P.held.lift; return b;
    }
    if (g.dock || n === 3) { body.go(b, g.x, g.z, { near: 0.25 }); return b; }
    if (cur && !cur.dim && hyp(cur.x - g.x, cur.z - g.z) < 1.6) { b.action = cur.mode === 'hold' || body.t % 0.4 < 0.2; if (n !== 5) return b; }
    if (!mem.at || mem.gx !== g.x || mem.gz !== g.z) { // 东西四面里走得到、离人最近的那一面
      mem.gx = g.x; mem.gz = g.z; mem.at = [[0, 0.85], [0.85, 0], [-0.85, 0], [0, -0.85], [0, 0]].map(([x, z]) => ({ x: g.x + x, z: g.z + z })).map((q) => ({ ...q, d: body.dist(q.x, q.z) })).sort((p, q) => p.d - q.d)[0];
    }
    if (body.go(b, mem.at.x, mem.at.z, { near: 0.2, r: 0.4 })) body.face(b, g.x, g.z); return b;
  },
});
// 假金猫（第五章）：取钩、挂上、跟着走、卡住就踹。它不是 BigJob，所以另记一个司机；loadBots(page, ['big']) 一起装，only 里写 'fakecat'
const cat = (S) => S?.mods?.list.find((m) => m.fake && m.s) || null;
register('fakecat', {
  order: 5, when: (S) => !!cat(S),
  tasks(S, mem, body) {
    const s = cat(S).s, a = S.heavy.anchor, P = S.player, H = P.held, by = (r) => hyp(s.x - P.pos.x, s.z - P.pos.z) < s.c.r + r;
    const ring = [...Array(8).keys()].map((i) => ({ x: s.x + Math.sin(i * 0.785) * (s.c.r + 0.75), z: s.z + Math.cos(i * 0.785) * (s.c.r + 0.75) })).filter((q) => !S.grid.resolve({ ...q, y: 0 }, 0.4)).map((q) => ({ ...q, d: body.dist(q.x, q.z) })).sort((p, q) => p.d - q.d), on = ring[0] || { x: s.x, z: s.z }; // 站到它身边走得到的那一面
    const room = S.areas.at(s.x, s.z), R = S.api.rooms; if (room?.locked && s.state === 'idle' && !H) { // 巨像厅今晚上了锁：先去拿钥匙或者钻开，再取钩
      if (!(S.run.drills > 0) && !R.hasKey && R.key) return [{ id: 'key', score: 70, at: { x: R.key.x, z: R.key.z }, r: 0.5, do: 'walk', until: () => R.hasKey }];
      const d = room.doors.map((q) => ({ x: q.x - q.nx * 0.85, z: q.z - q.nz * 0.85, q })).map((q) => ({ ...q, k: body.dist(q.x, q.z) })).sort((p, q) => p.k - q.k)[0]; return [{ id: 'lock', score: 70, at: d, r: 0.3, near: () => hyp(d.x - P.pos.x, d.z - P.pos.z) < 0.5, do: 'hold', sec: 4, until: () => !room.locked || R.drilling.includes(room.id) }];
    }
    if (s.state === 'idle' && !H) return [{ id: 'hook', score: 60, at: { x: a.x + 0.7, z: a.z + 0.7 }, r: 0.4, do: 'tap', sec: 2, until: () => P.held?.kind === 'hook' }];
    if (s.state === 'idle' && H?.kind === 'hook') return [{ id: 'attach', score: 60, at: on, near: () => by(0.95), do: 'hold', sec: 3, until: () => s.state !== 'idle' }]; if (s.state === 'jam') return [{ id: 'kick', score: 60, at: on, near: () => by(0.95), do: 'tap', sec: 2, until: () => s.state !== 'jam' }];
    return s.state === 'drag' && !by(2.2) ? [{ id: 'follow', score: 40, at: on, near: () => by(2), sec: 0.1, until: () => true }] : [];
  },
});
