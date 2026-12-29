// 零号金库第一幕的司机：看眼下这一关是哪种过法（带对了 / 店主来 / 笨办法），照着一步步按键过去，最后在猫头大门前按住动作。
// 只经 body.go 和按键，不碰场景。run({ only:['zero1'] })；o.zero = { peek:true } 每过一关记一句到 __zero
import { register } from './core.js';

const P = (S) => S.player.pos, B = () => ({ move: { x: 0, y: 0 }, run: false, action: false, throw: false, tool: false }), base = (S) => S.mods.list.find((m) => m.id === 'finale/base');
const d = (S, x, z) => Math.hypot(x - P(S).x, z - P(S).z);
/** 走过去；到了返回 true */
const to = (body, b, x, z, o = {}) => body.go(b, x, z, { near: 0.3, ...o });
/** 站在 (x,z)、朝着 (ax,az)，按住动作键 */
const use = (S, body, b, x, z, ax, az, near = 0.75) => { if (d(S, x, z) > near) { to(body, b, x, z); return; } body.face(b, ax, az); b.action = true; };

/** 桥搭好了就从桥上走，不往泡沫里踩 */
const over = (S, body, b, box, zb) => { const p = P(S); if (p.x > box.x1 + 0.3 || p.z < box.z0 - 0.5 || p.z > box.z1) return false; if (p.x < box.x0 - 0.1 && Math.abs(p.z - zb) > 0.5) to(body, b, box.x0 - 0.6, zb); else to(body, b, box.x1 + 1.2, zb); return true; };
const PLAY = {
  plate(S, g, way, body, m) {
    const b = B(), box = g.box; if (way === 'friend') { const p = g.pt(g.cfg.friend); to(body, b, p.x + 1.6, p.z + 1.2); return b; }
    if (way === 'slow') { to(body, b, g.at.x + 0.4, g.at.z); if (g.wading) { b.run = false; body.beat(b, 'action'); if (body.o.zero?.nopaddle) b.action = false; } return b; }
    if (!g.mine && !S.carry.toss.on) { m.ch = 0; if (d(S, g.brk.x, g.brk.z - 1.05) > 0.5) to(body, b, g.brk.x, g.brk.z - 1.05); else { body.face(b, g.brk.x, g.brk.z); body.beat(b, 'action'); } return b; }
    if (!S.carry.toss.on && !m.ch && d(S, box.x0 - 0.7, g.zb) > 0.5) { to(body, b, box.x0 - 0.7, g.zb); return b; } if (!S.carry.toss.on && !m.ch && !body.face(b, g.at.x, g.at.z)) return b;
    m.ch = (m.ch || 0) + body.dt; body.face(b, g.at.x, g.at.z); b.throw = m.ch < 0.95; if (m.ch > 1.2) m.ch = 0; return b;
  },
  keys(S, g, way, body) {
    const b = B(); if (way === 'friend') { if (d(S, g.lk.x + 1.5, g.lk.z - 1) > 0.6) to(body, b, g.lk.x + 1.5, g.lk.z - 1); return b; } const H = g.count('hand'), kit = way === 'kit';
    if (H && !(kit && g.count('peg') && d(S, g.brd.x, g.brd.z + 0.9) < 1.6)) { use(S, body, b, g.lk.x, g.lk.z, g.door.x, g.door.z); return b; }
    if (kit) use(S, body, b, g.brd.x, g.brd.z + 0.9, g.brd.x, g.brd.z); else if (d(S, g.brd.x, g.brd.z + 0.95) > 0.6) to(body, b, g.brd.x, g.brd.z + 0.95); else { body.face(b, g.brd.x, g.brd.z); body.beat(b, 'action'); } return b;
  },
  queue(S, g, way, body, m) {
    const b = B(), it = S.run.kit.items; if (way === 'friend') { const p = g.panes[0]; to(body, b, p.x - 1.6, p.z - 1.6); return b; }
    if (way === 'slow') { to(body, b, g.panes[2].x, g.end + 1); return b; }
    if (it.includes('hammer')) { const p = g.panes.find((o) => !o.gone); if (p) use(S, body, b, p.x, p.z - 0.75, p.x, p.z, 0.7); else to(body, b, g.panes[2].x, g.end + 1); return b; }
    const p = g.panes[0]; if (!m.lit) { if (to(body, b, p.x, p.z - 0.8)) { b.tool = true; m.lit = 1; } return b; } to(body, b, p.x + 4, p.z - 1); return b; // 搁好就往边上躲
  },
  nap(S, g, way, body) {
    const b = B(), z = S.grid.Z(21.9), x = g.x1 + 1.4; if (way === 'friend' && !g.covered()) { to(body, b, g.x0 - 1.4, z); return b; }
    if (way !== 'slow' || !g.inside) { if (way === 'slow' && P(S).z > S.grid.Z(19.4) && P(S).x > g.x0 - 1.2 && !(g.snoring && g.cyc < 0.3)) return b; to(body, b, P(S).x < g.x0 - 0.4 ? g.x0 : x, z); return b; } // 先走到道口，等呼噜响起来再迈步
    const late = body.k.react * 0.6; if (g.snoring && g.cyc > late && g.cyc < 1.52 + late * 0.8) to(body, b, x, z); return b;
  },
};

register('zero1', {
  order: 50, home: true, when: (S) => S.run?.plan?.act === 1 && !!base(S)?.gates?.length,
  tasks(S, mem) {
    const A = base(S); return [{ id: 'zero', score: 1, play: (S2, dt, body) => {
      body.dt = dt; const g = A.gate; if (g) { if (mem.id !== g.id) { mem.id = g.id; mem.m = {}; mem.t = 0; } mem.t += dt; const b0 = B(), pl = A.gates[0]; if (pl.done && over(S2, body, b0, pl.box, pl.zb)) return b0; return PLAY[g.id](S2, g, A.way(g.id), body, mem.m); }
      const b = B(), at = A.at; if (S2.guards.list.some((q) => q.state === 'chase' && d(S2, q.x, q.z) < 3)) b.run = true; use(S2, body, b, at.x, at.z - 0.3, A.cat.x, A.cat.z, 1.4); return b;
    } }];
  },
});
/** 一趟下来：每关用的哪种过法、第几秒过的 */
globalThis.__zero = { log: () => base(globalThis.__vr.cur)?.log || [], base: () => base(globalThis.__vr.cur) };
