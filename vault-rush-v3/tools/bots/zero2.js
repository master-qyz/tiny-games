// 零号金库第二幕和全街演习的司机：认猫 → 套绳子 → 拖着走，路上照眼下那关的过法一步步来（带对了 / 店主来 / 笨办法），有人扒车就走回去推开，拖到坡脚按住绞上去。
// 只经 body.go 和按键，不碰场景。run({ only:['zero2'] })；一趟下来的数在 __zero2：log 每关怎么过的、haul 扒了几回推了几回、wall 板车进过墙没有、pace 每秒走多快
import { register } from './core.js';

const P = (S) => S.player.pos, B = () => ({ move: { x: 0, y: 0 }, run: false, action: false, throw: false, tool: false }), base = (S) => S?.mods?.list.find((m) => m.id === 'finale/base' || m.id === 'finale/drill')?.m || S?.mods?.list.find((m) => m.id === 'finale/base' || m.id === 'finale/drill');
const d = (S, x, z) => Math.hypot(x - P(S).x, z - P(S).z), haul = (S) => base(S)?.parts?.find((p) => 'tow' in p);
const to = (body, b, x, z, o = {}) => body.go(b, x, z, { near: 0.3, ...o });
/** 猫边上站得住的一点：朝 (ux,uz) 那边离猫心 k 米；那儿是柱子或墙，就往两边转着找最近的空地 */
const _q = { x: 0, z: 0 }, beside = (S, T, ux, uz, k) => { const a0 = Math.atan2(uz, ux), at = (a) => [T.x + Math.cos(a) * k, T.z + Math.sin(a) * k]; for (let i = 0; i < 13; i++) { const [x, z] = at(a0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 6)); _q.x = x; _q.z = z; if (!S.grid.resolve(_q, 0.42, { self: T.c, skip: 'door' })) return [x, z]; } return at(a0); };
/** 票签已经亮着要的那一样：人不会再去找更正的位置，直接按 */
const lit = (S, kind) => !!kind && S.interact.cur?.kind === kind && S.interact.cur.rd === 1;
/** 走到 (x,z) 旁边再点一下 / 按住动作键。kind 给了，票签亮的正是它就不再挪 */
const tap = (S, body, b, x, z, ax = x, az = z, near = 0.7, kind = '') => { if (d(S, x, z) > near && !lit(S, kind)) to(body, b, x, z); else { body.face(b, ax, az); body.beat(b, 'action'); } return b; };
const hold = (S, body, b, x, z, ax = x, az = z, near = 0.7, kind = '') => { if (d(S, x, z) > near && !lit(S, kind)) to(body, b, x, z); else { body.face(b, ax, az); b.action = S.interact.active ? true : body.t % 0.5 > 0.12; } return b; }; // 还没按上的时候隔一会儿松一下，免得一直按着算不得“按下”

const PLAY = {
  three(S, g, way, body) {
    const b = B(); if (way === 'friend') { const p = g.pt(g.cfg.friend); to(body, b, p.x + 1.4, p.z + 2.6); return b; } if (g.flop >= 0) return b; const near = (q) => d(S, q.x, q.z);
    const list = g.cats.filter((q) => !q.out), heard = list.find((q) => q.heard && q.real) || (body.o.zero2?.wrong && !g.cats.some((q) => q.out) && list.find((q) => q.heard && !q.real)), q = way === 'kit' ? g.real : heard || list.filter((o) => !o.heard).sort((a, c) => near(a) - near(c))[0]; if (!q) return b;
    return way !== 'kit' && q.heard ? tap(S, body, b, q.x, q.z + 1.75, q.x, q.z) : hold(S, body, b, q.x, q.z + 1.75, q.x, q.z);
  },
  block(S, g, way, body) { const b = B(); if (way === 'friend') { const p = g.pt(g.cfg.friend); if (d(S, p.x - 1, p.z + 1.6) > 1) to(body, b, p.x - 1, p.z + 1.6); return b; } if (g.mine) { b.action = true; return b; } return hold(S, body, b, g.x + 1.5, g.z, g.x, g.z, 0.8, 'zblock'); },
  twin(S, g, way, body, m) {
    const b = B(), [a, c] = g.sw; if (way === 'friend') { const p = g.pt(g.cfg.friend); if (d(S, p.x, p.z + 1.8) > 1.2) to(body, b, p.x, p.z + 1.8); return b; }
    if (way === 'kit') { if (!g.inside) { to(body, b, P(S).x, a.z + 0.6); return b; } if (!g.job) { m.t = (m.t || 0) + body.dt; b.tool = m.t % 0.6 < 0.2; return b; } const q = g.sw.find((o) => o.crew); if (q && g.job.list.length === 1) return tap(S, body, b, g.sw[1 - q.i].x, g.sw[1 - q.i].z, g.sw[1 - q.i].wx, g.sw[1 - q.i].z); return b; }
    const jam = g.sw.find((q) => q.jam); if (jam) { const q = g.sw[1 - jam.i]; return tap(S, body, b, q.x, q.z, q.wx, q.z); } if (g.mine) return tap(S, body, b, a.x, a.z, a.wx, a.z); return tap(S, body, b, g.ch.x, g.ch.z + (g.ch.z > a.z ? -0.9 : 0.9), g.ch.x, g.ch.z, 0.7, 'zchair');
  },
  march(S, g, way, body, m) {
    const b = B(); if (g.mode !== 'march') return null; if (way === 'friend') { const p = g.pt(g.cfg.friend); if (g.A.helpers.some((h) => h.g === g && h.u >= 0)) return b; to(body, b, p.x + 1, p.z + 0.6); return b; }
    if (way === 'kit') { const D = g.A.door('twin'), q = g.men.reduce((s, o) => (d(S, o.x, o.z) < d(S, s.x, s.z) ? o : s)); if (d(S, q.x, q.z) > 7) { if (d(S, D.x, D.z - 1.6) > 0.6) to(body, b, D.x, D.z - 1.6); return b; } m.t = (m.t || 0) + body.dt; b.tool = m.t % 0.7 < 0.2; return b; }
    return null; // 笨办法：看准空当拖过去，走路的那段会等
  },
};
/** 笨办法过大堂：猫到门口先停住，等队尾走过门前再走 */
const clear = (g) => { if (!g || g.id !== 'march' || g.mode !== 'march' || !g.on) return true; const D = g.A.door('twin'), T = g.men[g.men.length - 1], L = g.men[0], zb = g.loop[2].z; return (Math.abs(T.z - zb) < 0.8 && T.x < D.x - 1.2) || (T.x < g.loop[0].x + 1 && L.x < g.loop[0].x + 2.5); };

const TOW = {
  /** 抓起绳子，照着门洞走。猫没到门口之前人不许抢太前头 */
  pull(S, H, body, m) {
    const b = B(), T = H.tow, W = H.way, i = H.room(T.z), A = H.A, g = A.gate; if (!T.on) { return tap(S, body, b, ...beside(S, T, P(S).x - T.x, P(S).z - T.z, T.r + 0.8), T.x, T.z, 0.6); }
    const stop = { block: [S.grid.X(5.4), S.grid.Z(18.7)], twin: [S.grid.X(6.4), S.grid.Z(13.2)] }[g?.id]; // 到了没过的那一间：先把猫停在边上
    if (i >= W.length) { to(body, b, H.x, H.zr + 1.2, { r: 0.5 }); if (Math.hypot(P(S).x - H.x, P(S).z - H.zr) < 2.6) { const s = Math.sign(P(S).x - T.x) || 1; to(body, b, H.x + s * 2.6, H.zr - 0.4); } return b; } const D = W[i]; if (stop && { block: 1, twin: 2 }[g.id] === i) { if (Math.hypot(T.x - stop[0], T.z - stop[1]) > 1.8 && d(S, ...stop) > 0.5) { to(body, b, ...stop); return b; } b.action = body.t % 0.4 < 0.2; return b; }
    if (g?.id === 'march' && i === 3 && !clear(g) && T.z > D.z) { m.wait = 1; return b; } if (P(S).z > D.z + 0.6 || Math.abs(P(S).x - D.x) > 1.6 && P(S).z > D.z - 0.4) { to(body, b, D.x, D.z + 0.2); if (d(S, D.x, D.z) < 0.9) to(body, b, D.x, D.z - 3); } else { const n = W[i + 1] || { x: H.x, z: H.zr + 1.2 }; if (T.z > D.z + T.r + 0.6 || Math.abs(T.x - D.x) > 0.5) to(body, b, D.x, D.z - 3.4); else to(body, b, n.x, n.z); } return b;
  },
};

register('zero2', {
  order: 50, home: true, when: (S) => (S.run?.plan?.act === 2 || S.run?.plan?.mini === 'mini3') && !!haul(S),
  tasks(S, mem) {
    const A = base(S), H = haul(S); return [{ id: 'zero2', score: 1, play: (S2, dt, body) => {
      body.dt = dt; const b = B(), T = H.tow, g = A.gate, n = { three: 0, block: 1, twin: 2, march: 3 }[g?.id] ?? 9; if (mem.id !== g?.id) { mem.id = g?.id; mem.m = {}; } if (A.phase === 'act') return b;
      const cat = H.st === 'idle' ? 0 : H.room(T.z); if (H.canCall) { if (T.on) { body.beat(b, 'action'); return b; } } if (T.grips.length && (T.on || H.docked || cat > n || !g)) { mem.g = (mem.g || 0) + dt; if (mem.g > body.k.react) { const x = P(S2).x - T.x, z = P(S2).z - T.z, l = Math.hypot(x, z) || 1; if (l > T.r + 1.5) to(body, b, ...beside(S2, T, x, z, T.r + 1.1)); else { body.face(b, T.x, T.z); body.beat(b, 'action'); } return b; } } else mem.g = 0;
      if (H.st === 'ready') { return hold(S2, body, b, ...beside(S2, T, P(S2).x - T.x, P(S2).z - T.z, T.r + 0.8), T.x, T.z, 0.6); }
      if (H.docked) { return d(S2, H.x + 2, H.dock.z) > 1.2 && d(S2, H.x - 2, H.dock.z) > 1.2 && !H.prog && T.on ? (to(body, b, H.x + (P(S2).x > H.x ? 2 : -2), H.dock.z), b) : (body.face(b, T.x, T.z), (b.action = body.t % 6 > 0.3), b); }
      const parked = !T.on && cat >= n; if (g && (n === 0 || parked || (n === 3 && cat === 3 && A.way(g.id) !== 'slow' && T.z < S2.grid.Z(11.2) + 0.5))) { const r = PLAY[g.id](S2, g, A.way(g.id), body, mem.m); if (r) return r; } if (g && n === 3 && cat === 3 && T.on && A.way(g.id) !== 'slow' && g.mode === 'march' && T.z < S2.grid.Z(10.9)) { b.action = body.t % 0.5 < 0.2; return b; }
      const o = TOW.pull(S2, H, body, mem.m), q = P(S2), away = (k) => { const D = H.way[H.room(T.z)] || { x: H.x, z: H.zr }; return beside(S2, T, D.x - T.x, D.z - T.z, k); };
      if (mem.rd > 0) { mem.rd -= dt; const w = B(), [x, z] = away(T.r + 0.8); if (T.on) { w.action = body.t % 0.4 < 0.2; return w; } if (d(S2, x, z) > 0.6) { to(body, w, x, z); return w; } mem.rd = 0; } // 猫挡在自己和门之间，顶着它走不动：松手，绕到靠门那边再拉
      if (!T.on || Math.hypot(o.move.x, o.move.y) < 0.1) { mem.at = null; return o; } if (!mem.at || d(S2, ...mem.at) > 0.35) { mem.at = [q.x, q.z]; mem.st = 0; } else if ((mem.st += dt) > 1.2) { mem.st = 0; mem.rd = 6; } return o;
    } }];
  },
});
globalThis.__zero2 = { base: () => base(globalThis.__vr.cur), haul: () => haul(globalThis.__vr.cur) };
