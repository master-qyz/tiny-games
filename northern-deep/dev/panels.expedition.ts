// 远航面板的预览：把一趟推到想看的那一屏。dev/panels.html?p=expedition&exp=map|fight|pick|shop|event|rest|over|win&layer=0..2&eseed=&tier=&ev=奇遇id
import type { SchoolId } from '../src/core/types';
import { Rng } from '../src/core/rng';
import type { Progress } from '../src/sim/progress/api';
import type { FightResult } from '../src/sim/fight/api';
import { startExpedition, type Run } from '../src/sim/expedition';
export function previewRun(p: Progress, o: { phase: string; layer: number; seed: number; school: SchoolId; tier: number; ev?: string; card?: string }): Run {
  p.s.expedition.best = Math.max(p.s.expedition.best, o.tier - 1); const r = startExpedition(p, { school: o.school, tier: o.tier, seed: o.seed }), g = new Rng(o.seed), s = r.s, want = { win: 'over', curse: 'map' }[o.phase] ?? o.phase; r.s.rerolls = 2;
  const ok = (): FightResult => ({ outcome: 'landed', time: 52, links: [{ inst: r.foe()!.fish, q: 1 }], quality: 1, perfects: 4, goods: 2, misses: 1, maxCombo: 4, techs: {}, minLineHp: 40, damageBySrc: {}, postureBySrc: {}, healBySrc: {}, procs: {}, casts: {}, phase: 1, end: { hp: Math.max(28, s.hp - 9), hpMax: r.hpMax, jin: 50, res: {}, store: {} } } as unknown as FightResult);
  for (let i = 0; i < 300 && s.phase !== 'over'; i++) {
    if (s.phase === want && s.layer >= o.layer && (want !== 'map' || s.path.length >= 2 + o.layer * 7 || o.layer < 1)) break;
    if (o.phase === 'over' && s.layer >= Math.max(1, o.layer) && s.phase === 'fight') { r.afterFight({ ...ok(), outcome: 'snapped' }); break; }
    if (s.phase === 'map') { const c = r.choices(); r.choose((c.find((n) => n.kind === want) ?? g.pick(c)).id); } else if (s.phase === 'fight') r.afterFight(ok()); else if (s.phase === 'pick') { const v = r.current().map((x, k) => ({ k, n: x.rarity + x.syn.length + (x.type.startsWith('主动') ? 1 : 0) })).sort((a, b) => b.n - a.n)[0]!; r.pick(v.k); } else if (s.phase === 'event') { if (s.event!.out) r.leave(); else if (r.answer(0)) if (r.answer(1)) r.answer(2); } else { if (s.phase === 'rest') r.rest('mend'); r.leave(); }
  }
  if (o.phase === 'curse') s.deck.push({ id: 'c:shishou', lv: 1 }); if (o.ev && s.event) s.event = { id: o.ev }; if (o.card && s.offers[0]) s.offers[0].cards = o.card.split(',').map((x) => ({ id: x.split('@')[0]!, lv: Number(x.split('@')[1] ?? 1) })); r.rev++; return r;
}
