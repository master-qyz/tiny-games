// 让一让（地牛、拖斗，中央以后双头绞盘）：先推大件：提款机、整只保险柜、钢琴、钞票垛；车尾满了自动进拖斗；保安挡路直接推过去；镇店货搁在推车上跑。
import { combo } from './lib.mjs';

combo('through', {
  kit: 'jack,trailer,bear,raccoon',
  pilot: (S, b, m, dt) => {
    const P = S.player, bot = globalThis.__bot, J = S.mods.list.find((q) => q.id === 'kit/jack'), h = P.held, cur = S.interact.cur; m.big ??= 0; if (P.grab) return; m.cd = (m.cd || 0) - dt;
    if (bot && !h && !P.bag.length && !S.crack.lock && (m.look = (m.look || 0) - dt) <= 0 && bot.job?.kind !== 'trophy') { // 手里空着：场上还有推得动的就先推它
      m.look = 1; const f = S.grid.distField(P.pos.x, P.pos.z), v = S.grid.distField(S.van.at.x, S.van.at.rear + 1.4, 0.86); let best = null, bs = 0; for (const p of S.heavy.list) { if (p.loaded || p.free || p.boxes?.some((q) => q.claim || q.done) || (bot.avoid.get(p) || 0) > S.t || S.areas.at(p.x, p.z)?.locked || !S.van.accepts(p.it || S.take.sample(p.type))) continue; for (const [x, z] of p.boxes ? [[p.boxes[0].x - p.x + Math.sin(p.boxes[0].yaw) * 0.6, p.boxes[0].z - p.z + Math.cos(p.boxes[0].yaw) * 0.6]] : [[0, 1.3], [0, -1.3], [1.3, 0], [-1.3, 0]]) { const a = S.grid.dist(f, p.x + x, p.z + z), w = S.grid.dist(v, p.x + x, p.z + z); if (!isFinite(a) || !isFinite(w)) continue; const t = a / 4.2 + w / 3.2 + 3, s = S.heavy.worth(p) / t; if (t < S.time + 6 && s > bs) { bs = s; best = { kind: 'pallet', o: p, x: p.x + x, z: p.z + z }; } } }
      if (best && bot.job?.o !== best.o) { bot.job = best; bot.jt = 0; }
    }
    { const j = bot?.job; m.hold = j?.kind === 'pallet' && !h && Math.hypot(j.x - P.pos.x, j.z - P.pos.z) < 0.5 ? (m.hold || 0) + dt : 0; if (m.hold > 3) { bot.avoid.set(j.o, S.t + 60); bot.job = null; m.hold = 0; } } // 站到跟前三秒还推不动：换一样
    const sf = cur?.kind === 'box' && cur.b?.safe && bot?.job?.kind === 'pallet' && S.interact.alt; if (sf && cur.alt === S.interact.alt) { b.action = false; b.throw = (S.t * 3) % 1 < 0.5; }
    if (h?.kind === 'art' && h.item.type === 'trophy' && cur?.kind === 'cartup' && !cur.dim && m.cd <= 0 && (m.seat = (m.seat || 0) + 1) < 3) { b.action = true; m.cd = 4; } if (h?.kind === 'cart' && b.action && cur?.kind === 'letgo') b.action = false; void J;
  },
  tally: (S) => { const J = S.mods.list.find((q) => q.id === 'kit/jack')?.n || {}, T = S.mods.list.find((q) => q.id === 'kit/trailer')?.n || {}; return { 大件: S.run.heavyN || 0, 提款机: J.atm || 0, 保险柜: J.safe || 0, 推镇店货: J.seats || 0, 撞翻: S.mods.list.find((q) => q.id === 'sign/through')?.n.rams || 0, 装进拖斗: T.back || 0 }; },
});
