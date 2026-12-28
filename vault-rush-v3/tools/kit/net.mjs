// 空心球（手套、记分牌、蹦床）：背包半满就回车，隔着四到七米整包投；扛着金条也远远投，不走进装货区。每六次故意瞄歪一次（人不会次次都中），连中从头数。
import { combo } from './lib.mjs';

combo('net', {
  kit: 'mitts,score,tramp,bear,raccoon',
  pilot: (S, b, m, dt) => {
    const P = S.player, p = P.pos, a = S.van.at, hx = a.x - p.x, hz = a.rear - p.z, d = Math.hypot(hx, hz), T = S.carry.toss, h = P.held, bag = !h && P.bag.length > 0, load = bag || h?.kind === 'stack' || h?.kind === 'sack'; m.n ??= 0; m.k ??= 0; m.miss ??= 0; m.cd = (m.cd || 0) - dt;
    if (P.grab || !load || S.crack.lock || S.interact.active || m.cd > 0) { m.t = 0; return; } if (bag && P.bagSlots < P.bagCap * 0.5 && !m.t) return; if (d > S.run.stats.throwRange * 1.08 || d < 2.9 || !S.grid.los(p.x, p.z, a.x, a.rear + 0.6, 0.3)) { m.t = 0; return; }
    m.t = (m.t || 0) + dt; b.action = false; b.run = false; b.move.x = (hx / d) * 0.35; b.move.y = (-hz / d) * 0.35; const lit = T.on && P.charge > 0.06 && T.v.van; b.throw = !lit; if (!m.t0) { m.t0 = 1; m.off = ++m.k % 6 === 0; } if (m.off && T.on && P.charge > 0.12 && !T.v.van) { b.throw = false; m.miss++; m.t = m.t0 = 0; m.cd = 1; return; } if (lit) { m.n++; m.t = m.t0 = 0; m.cd = h?.kind === 'stack' ? 0.25 : 0.4; } if (m.t > 2.6) { m.t = m.t0 = 0; m.cd = 2; b.throw = false; }
  },
  tally: (S, m) => ({ 出手: m.n || 0, 瞄歪: m.miss || 0, 投进: S.run.hoops, 连中: Math.max(0, ...S.run.cargo.map((c) => c.m.chain || 0)) }),
});
