// 一口气（托盘、捆货绳、滑轮鞋）：金条叠到顶再走，走得稳；够八件不塌一次进车。塔边有能捆的顺手捆上。
import { combo } from './lib.mjs';

combo('breath', {
  kit: 'tray,strap,skates,bear,rabbit',
  pilot: (S, b, m, dt) => {
    const P = S.player, h = P.held; m.n ??= 0; if (P.grab || h?.kind !== 'stack') { m.t = 0; return; } const cur = S.interact.cur, cap = Math.min(S.run.stats.stackMax, 20), a = S.van.at, d = Math.hypot(a.x - P.pos.x, a.rear - P.pos.z);
    if (h.bars.length + h.pend < cap && cur?.kind === 'gold' && !cur.dim && !S.alarm && (m.t = (m.t || 0) + dt) < 7) { b.move.x = b.move.y = 0; b.run = false; b.action = true; return; }
    const k = h.danger > 0.3 ? 0.45 : h.bars.length > 12 ? 0.74 : 0.86; if (!S.alarm && d > 1.8) { b.move.x *= k; b.move.y *= k; b.run = false; } if (h.danger > 0.4) { b.move.x += h.tx * 0.9; b.move.y -= h.tz * 0.9; } m.top = Math.max(m.top || 0, h.bars.length);
  },
  tally: (S, m) => ({ 最高: m.top || 0, 一口气: S.run.cargo.filter((c) => c.m.breath).length, 塌: S.run.toppled || 0 }),
});
