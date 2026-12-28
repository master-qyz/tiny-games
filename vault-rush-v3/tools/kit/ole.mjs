// 喝彩（红布、怀表、帽衫，再带兔子浣熊）：安静的时候只拿便宜的（钞票、钱袋、保管箱）把车垫满，金条和整垛的钞票留着不碰；镇店货也不抱，一抱铃就提前响。
// 钟快走完先站到最肥的那堆跟前，铃一响按 ×1.4 往上拿，车上的便宜货自己让位；跟前两个以上醒着的保安就抖红布。多待四十多秒再走，只剩一颗心就收工。
import { combo } from './lib.mjs';

combo('ole', {
  kit: 'cape,ticker,hoodie,rabbit,raccoon',
  pilot: (S, b, m, dt) => {
    const P = S.player, bot = globalThis.__bot, C = S.mods.list.find((q) => q.id === 'kit/cape'), STAY = 45, end = S.run.overT > STAY - 4 || (S.alarm && P.hearts <= 1), idle = !P.held && !P.bag.length && !S.crack.lock && !S.interact.active;
    if (bot && !m.on) { m.on = 1; bot.o.over = STAY + 8; bot.o.leave = 7; bot.o.take = 0; }
    m.big ||= () => { // 推得回车尾的大件里，值 ÷ 时间最高的那一垛
      const f = S.grid.distField(P.pos.x, P.pos.z), v = S.grid.distField(S.van.at.x, S.van.at.rear + 1.4, 0.86); let best = null, bs = 0;
      for (const p of S.heavy.list) { if (p.loaded || p.free || (bot.avoid.get(p) || 0) > S.t || S.areas.at(p.x, p.z)?.locked || !S.van.accepts(p.it || S.take.sample(p.type))) continue; for (const [x, z] of [[0, 1.3], [0, -1.3], [1.3, 0], [-1.3, 0]]) { const t = S.grid.dist(f, p.x + x, p.z + z) / 4.5 + S.grid.dist(v, p.x + x, p.z + z) / 2.6 + 3, q = S.heavy.worth(p) / t; if (t < (S.out ? STAY - S.run.overT : 99) && q > bs) { bs = q; best = { kind: 'pallet', o: p, x: p.x + x, z: p.z + z }; } } }
      return best;
    };
    m.bars ||= () => { // 没有大件：离车最近、剩得多的那架金条
      const f = S.grid.distField(P.pos.x, P.pos.z), v = S.grid.distField(S.grid.van.x, S.grid.van.rear + 1.4); let best = null, bd = 1e9; for (const q of S.level.shelves) if (q.n > 0 && q.type === 'gold') { const x = q.x + Math.sin(q.yaw || 0) * 0.75, z = q.z + Math.cos(q.yaw || 0) * 0.75, d = S.grid.dist(f, x, z) / 4.5 < S.time + 3 ? S.grid.dist(v, x, z) - Math.min(q.n, 9) * 1.5 : 1e9; if (d < bd) { bd = d; best = { x, z }; } } return best;
    };
    if (bot) {
      bot.o.skip = ['trophy', ...(S.out ? ['box', ...(S.van.ratio > 0.9 ? ['cash', 'coin'] : [])] : ['gold', 'pallet', 'statue'])]; if (S.alarm && P.hearts <= 1) bot.o.over = -99; if (!S.alarm && S.interact.cur?.kind === 'leave') b.action = false;
      if (!S.alarm && S.time < 16 && idle) { m.at ||= m.big() || m.bars(); if (m.at) { b.action = b.throw = false; bot.job = null; bot.goto(b, m.at.x, m.at.z, { run: true, near: 0.3 }); } }
      if (S.out && !end && idle && bot.job?.kind !== 'pallet' && (m.look = (m.look || 0) - dt) <= 0) { m.look = 1; const h = m.big(); if (h) { bot.job = h; bot.jt = 0; } }
    }
    if (P.grab || !C) return; m.cd = (m.cd || 0) - dt;
    if (C.st || C.cd > 0 || m.cd > 0 || P.held?.drive || C.spent || S.crack.lock || S.interact.active) return; let near = 0, d0 = 99; for (const g of S.guards.list) if (C._sees(g) && (S.alarm || g.state !== 'patrol')) { const d = Math.hypot(g.x - P.pos.x, g.z - P.pos.z); if (d < 6.5) { near++; d0 = Math.min(d0, d); } }
    if (near >= (d0 < 3.2 ? 1 : 2)) { b.tool = true; b.action = b.throw = false; m.cd = 0.6; }
  },
  tally: (S) => ({ 抖: S.mods.list.find((q) => q.id === 'kit/cape')?.n.flicks || 0, 摔: S.mods.list.find((q) => q.id === 'kit/cape')?.n.downs || 0, 满堂彩: S.mods.list.find((q) => q.id === 'sign/ole')?.n.cheers || 0, 喝彩的货: S.run.cargo.filter((c) => c.item.m?.cheer).length, 超时: Math.round(S.run.overT), 伙计挡: S.mods.list.find((q) => q.id === 'kit/hoodie')?.n.runs || 0 }),
});
