// 没来过（软垫、听诊器、制服）：先听锁着的门、只开有好货的；拿东西挑不出声的，展柜切不砸；安静越久后拿的越贵，贵的留到后头。镇店货换沙袋。
import { combo } from './lib.mjs';

combo('ghost', {
  kit: 'paws,steth,uniform,raccoon,bear',
  pilot: (S, b, m, dt) => {
    const P = S.player, bot = globalThis.__bot, H = S.mods.list.find((q) => q.id === 'kit/steth'), R = S.api.rooms; m.n ??= 0; if (bot && !m.on) { m.on = 1; bot.o.take = 24; } if (P.grab || S.alarm) return; m.cd = (m.cd || 0) - dt;
    if (H?.offer && m.cd <= 0 && !P.held && !S.crack.lock && !S.interact.active) { const d = H._door(), c = S.interact.cur; if (d && (!c || c.dim || c.kind === 'door' || c.kind === 'kick')) { b.action = true; b.move.x = b.move.y = 0; b.run = false; m.t = (m.t || 0) + dt; if (m.t > 1.6) { m.t = 0; m.cd = 6; } if (!H.heard[d.room?.id ?? d.room]) return; m.n++; } } m.t = 0;
    b.run = b.run && !P.held; void R;
  },
  tally: (S) => ({ 听门: S.mods.list.find((q) => q.id === 'kit/steth')?.n.heard || 0, 盖住: S.mods.list.find((q) => q.id === 'kit/paws')?.n.hush || 0, 沙袋: S.run.decoy || 0, 敬礼: S.mods.list.find((q) => q.id === 'kit/uniform')?.n.hello || 0, 安静到: S.mods.list.find((q) => q.id === 'sign/ghost')?.n.best || 0 }),
});
