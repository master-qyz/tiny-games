// 趁乱（铁锤、喇叭、炸药）：见到箱墙、展柜就抡一锤，满地的货走过去捡；保安贴上来先贴一根炸药再跑。
import { combo } from './lib.mjs';

combo('chaos', {
  kit: 'hammer,horn,dyna,bear,raccoon',
  pilot: (S, b, m, dt) => {
    const P = S.player, cur = S.interact.cur, H = S.mods.list.find((q) => q.id === 'kit/hammer'), D = S.mods.list.find((q) => q.id === 'kit/dyna'), bot = globalThis.__bot; if (P.grab) return; m.cd = (m.cd || 0) - dt;
    if (H?.fall) { b.action = false; b.move.x = b.move.y = 0; m.pick = 6; return; }
    if (bot && !S.alarm && !P.held && !P.bag.length && (m.look = (m.look || 0) - dt) <= 0) { // 手里空着、箱墙还整着：先去那一面
      m.look = 1; const by = {}; for (const q of S.level.boxes) if (!q.done && !q.safe) (by[q.wall] ||= []).push(q); const f = S.grid.distField(P.pos.x, P.pos.z); let best = null, bd = 30;
      for (const w of Object.values(by)) if (w.length >= 5) { const q = w.slice().sort((a, c) => Math.abs(a.y - 1.2) - Math.abs(c.y - 1.2) || a.x - c.x)[w.length >> 2], x = q.x + Math.sin(q.yaw) * 0.6, z = q.z + Math.cos(q.yaw) * 0.6, d = S.grid.dist(f, x, z); if (d < bd) { bd = d; best = { kind: 'box', o: q, x, z }; } }
      if (best && bot.job?.kind !== 'box') { bot.job = best; bot.jt = 0; }
    }
    if (!P.held && !S.crack.lock && cur && !cur.dim && (cur.kind === 'box' || cur.kind === 'case')) { b.action = true; b.move.x = b.move.y = 0; return; }
    if ((m.pick = (m.pick || 0) - dt) > 0 && !P.held && P.bagSlots < P.bagCap - 0.1) { let l = null, bd = 5; for (const q of S.items.loose) { if (!q.rest || q.gone || !['ledger', 'diamond', 'watch', 'jewel'].includes(q.type)) continue; const e = Math.hypot(q.x - P.pos.x, q.z - P.pos.z); if (e < bd && P.canStow(q.item)) { bd = e; l = q; } } if (l) { bot?.goto(b, l.x, l.z, { near: 0.2 }); b.action = false; return; } }
    if (D?.left > 0 && m.cd <= 0) { let g = null; for (const q of S.guards.list) if (!(q.stun > 0) && !['gone', 'enter', 'patrol'].includes(q.state) && Math.hypot(q.x - P.pos.x, q.z - P.pos.z) < 3) g = q; if (g) { b.tool = !m.was; m.was = b.tool; if (b.tool) m.cd = 1.5; } }
  },
  tally: (S) => { const H = S.mods.list.find((q) => q.id === 'kit/hammer')?.n || {}, D = S.mods.list.find((q) => q.id === 'kit/dyna')?.n || {}; const k = ['ledger', 'diamond', 'watch', 'jewel', 'bond'], left = S.items.loose.filter((l) => k.includes(l.type)).length; return { 砸的装车: S.run.cargo.filter((c) => c.item.m?.smash).length, 落下: left, 锤: H.swings || 0, 格: H.boxes || 0, 柜: H.cases || 0, 炸晕: D.stunned || 0, 墙: D.walls || 0, 盖住: S.mods.list.find((q) => q.id === 'kit/horn')?.n || 0 }; },
});
