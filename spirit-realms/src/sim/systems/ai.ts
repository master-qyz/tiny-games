/** AI 主循环：按模式分派、远距离降频、受伤事件入仇恨表 */
import type { System } from '../world';
import type { BeastEnt } from '../ents';
import { brain, playerOf, setMood, teles } from './ai/common';
import { separate } from './ai/move';
import { onHurt } from './ai/threat';
import { tickRanch, tickWild } from './ai/wild';
import { tickBoss } from './ai/boss';
import { noteDamage, tickCompanion } from './ai/companion';
import { tickCapture } from './ai/capture';
import './ai/death';

const step = (w: Parameters<NonNullable<System['tick']>>[0], u: BeastEnt, dt: number) => {
  const b = brain(u); if (b.cap) { tickCapture(w, u); return; }
  if (u.mood === 'happy' && w.time > (b.happyAt ?? 0) && b.st !== 'eat') setMood(w, u, undefined);
  switch (u.mode) { case 'boss': tickBoss(w, u, dt); break; case 'follow': tickCompanion(w, u, dt); break; case 'ranch': tickRanch(w, u, dt); break; default: tickWild(w, u, dt); }
};
export const aiSystem: System = {
  id: 'ai',
  register(g) {
    g.bus.on('damage', ({ w, src, tgt, n }) => {
      if (tgt.kind === 'beast' || tgt.kind === 'raider') { onHurt(w, tgt, src, n); if (src && src !== tgt) { const p = playerOf(w, src); if (p && src === p && playerOf(w, tgt) !== p) noteDamage(w, p, tgt, true); } }
      const v = playerOf(w, tgt); if (v && src && playerOf(w, src) !== v) noteDamage(w, v, src, false);
    });
  },
  tick(w, dt) {
    const n = (w.state.aiN = (w.state.aiN ?? 0) + 1), ps = [...w.players.values()], tl = teles(w); if (tl.length) w.state.aiTele = tl.filter(t => t.until > w.time);
    for (const u of w.units.values()) {
      if (u.kind !== 'beast' || u.dead || (u.hp <= 0 && !u.ai.submit)) continue; const b = brain(u); let q = 1e9;
      for (const p of ps) { const d = (p.x - u.x) ** 2 + (p.z - u.z) ** 2; if (d < q) q = d; }
      // >70m 每 10 tick、>42m 且非战斗每 3 tick、近处静止每 2 tick，其余逐 tick
      const lod = u.mode === 'follow' ? 1 : q > 4900 ? 10 : q > 1764 && b.st !== 'chase' && b.st !== 'fight' ? 3 : (b.st === 'idle' || b.st === 'eat' || b.st === 'sleep') && !b.cap && !b.submit && u.vx === 0 && u.vz === 0 && u.vy === 0 ? 2 : 1; b.lodDt += dt; if (lod > 1 && (n + b.seed) % lod) continue; const s = b.lodDt; b.lodDt = 0;
      if (lod < 3 && (n + b.seed) % 6 === 0) { if (b.st === 'idle' || b.st === 'sleep' || b.st === 'submit') b.sx = b.sz = 0; else separate(w, u); }
      step(w, u, Math.min(s, 0.6));
    }
  },
};
