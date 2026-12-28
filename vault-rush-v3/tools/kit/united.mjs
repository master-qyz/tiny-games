// 一条心（工头哨子，再带三个伙计）：手一空就跑到最近的那架金条跟前吹一声，三个人都来搬金条，自己接着搬别的；路过没探的门就吹，派人进去翻开；铃响以后被人追就吹，抱大腿。
// 四格的店（储蓄）只装得下哨子、棕熊、浣熊。哨子喊一回管二十秒，正搬着就不重复喊；金条搬光了，身边哪堆多就喊哪堆。
import { combo } from './lib.mjs';

combo('united', {
  kit: { items: ['whistle'], crew: ['bear', 'raccoon', 'hacker'], seat: 'rabbit' },
  pilot: (S, b, m, dt) => {
    const P = S.player, bot = globalThis.__bot, W = S.mods.list.find((q) => q.id === 'kit/whistle'); if (!W || P.grab || P.hidden || (m.wait = (m.wait || 0) - dt) > 0) return;
    const p = P.pos, k = W.cd > 0 ? '' : W.what(), busy = S.api.crew.list.some((w) => w.focus && S.t < w.focus.end), idle = !P.held && P.bagSlots < P.bagCap * 0.4 && !S.crack.lock && !S.interact.active, blow = () => { b.tool = true; b.action = b.throw = false; m.wait = 0.4; m.to = null; };
    if (k === 'hug' || k === 'door') return blow(); const heap = (r) => S.level.shelves.reduce((n, s) => n + (s.n > 0 && Math.hypot(s.x - p.x, s.z - p.z) < r ? s.n * (s.type === 'gold' ? 2 : 1) : 0), 0);
    m.gold ||= () => { // 离得最近、还剩三根以上、那间翻开了、来得及搬回车的那架金条
      const f = S.grid.distField(p.x, p.z), v = S.grid.distField(S.grid.van.x, S.grid.van.rear + 1.4); let best = null, bd = 16; for (const s of S.level.shelves) { if (s.type !== 'gold' || s.n < 3) continue; const x = s.x + Math.sin(s.yaw || 0) * 0.8, z = s.z + Math.cos(s.yaw || 0) * 0.8, room = S.api.rooms?.at(x, z), d = S.grid.dist(f, x, z) + S.grid.dist(v, x, z) * 0.3; if (d < bd && (room == null || S.api.rooms.isOpen(room))) { bd = d; best = { x, z }; } } return best;
    };
    if (busy || S.escape) { m.to = null; return; } if (k === 'pile' && !m.to && heap(4) >= 14) return blow();
    if (bot && idle && !m.to && (m.look = (m.look || 0) - dt) <= 0) { m.look = 1.5; m.to = m.gold(); m.end = S.t + 9; }
    if (m.to) { if (S.t > m.end || !idle) { m.to = null; return; } if (Math.hypot(m.to.x - p.x, m.to.z - p.z) < 1.4) { if (k === 'pile') blow(); else if (W.cd <= 0) m.to = null; } else { b.action = b.throw = false; bot.job = null; bot.goto(b, m.to.x, m.to.z, { run: true, near: 0.3 }); } }
    else if (k === 'pile' && heap(4) >= 6) blow();
  },
  tally: (S) => { const W = S.mods.list.find((q) => q.id === 'kit/whistle'), n = W?.n || {}; return { 抱: n.hug || 0, 腿: n.legs || 0, 探: n.door || 0, 搬: n.pile || 0, 喊来几成: +((n.sum || 0) / S.run.par).toFixed(2), 伙计件: S.run.cargo.filter((c) => String(c.by).startsWith('crew')).length, 金条: S.run.cargo.filter((c) => c.item.type === 'gold').length }; },
});
