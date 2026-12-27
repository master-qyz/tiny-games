// 有名字的鱼在主循环里的一段：认条件、请它来、打完记进名册。判断在 sim/named/call.ts，规矩在 sim/named/*，这里只接线。
import { t as tr } from '../i18n';
import { Rng } from '../core/rng';
import { AGAIN, NAMED_MAP, isNamed, namedFish } from '../data/named';
import type { FightResult, FightState, FishInstance } from '../sim/fight/api';
import { NAMED_OPEN, comes, nearly, type CallCtx } from '../sim/named/call';
import type { BiteQuery } from '../world/api';
import type { Game } from './game';

export class NamedGame {
  /** 停船守了几秒 */ private still = 0;
  constructor(private g: Game) {}
  get open() { return !!this.g.progress.s.flags[NAMED_OPEN]; }
  tick(dt: number) {
    const g = this.g; if (g.mode === 'sail') this.still = Math.abs(g.sail.s.speed) < 0.6 ? this.still + dt : 0; else if (g.mode === 'cast' && g.angling.phase === 'aim') this.still += dt;
  }
  private ctx(q: BiteQuery): CallCtx {
    const s = this.g.progress.s, e = this.g.env.s; return { region: q.region.id, zone: q.zone?.id ?? null, hour: e.clock ?? e.time, slot: e.slot, weather: e.weather, bait: q.bait?.id ?? null, depth: Math.min(q.depth, q.floor), still: this.still, holds: (sp) => s.hold.filter((f) => f.sp === sp).length, freed: (sp) => s.freedDay?.day === s.day && s.freedDay.sp.includes(sp) };
  }
  /** 这一竿来的是不是有名字的那位 */
  next(q: BiteQuery): { fish: FishInstance; wait: number } | null {
    const g = this.g; if (!this.open) return null; const n = comes(g.progress.s.flags, this.ctx(q)); if (!n) return null;
    const fish = namedFish(n.id, g.progress.loadout(g.buffs()).gear, new Rng((g.progress.s.seed ^ Math.floor(g.progress.s.playtime * 61)) >>> 0)); void g.ui.subtitle(n.meet.map((text) => ({ text })), 2.8); return { fish, wait: 1.2 + n.meet.length * 2.6 };
  }
  /** 站对了地方、还差什么：抛竿界面的一行。条件全齐时 miss 为空 */
  hint(q: BiteQuery | null): { name: string; miss: string[] } | null {
    if (!q || !this.open) return null; const f = this.g.progress.s.flags, x = this.ctx(q), c = comes(f, x); if (c) return { name: c.name, miss: [] }; const h = nearly(f, x); return h && { name: h.n.name, miss: h.miss.map((p) => p.text) };
  }
  /** 打完了。返回接下来做什么；retry 带检查点 */
  async done(r: FightResult, s: FightState, drop: () => void): Promise<{ then: 'again' | 'leave' } | { then: 'retry'; phase: number }> {
    const g = this.g, id = s.fish.sp.id, n = NAMED_MAP.get(id)!, won = r.outcome === 'landed' || r.outcome === 'released', fish = s.fish.inst; this.still = 0;
    if (r.outcome === 'left' || r.outcome === 'spooked') { drop(); g.ui.toast(tr('It left, but everything is still right. Cast again.'), 'info'); return { then: 'again' }; }
    const ev = g.progress.arrive({ kind: 'named', id, ok: won, v: r.time, q: r.quality }); g.save('named');
    if (!won) {
      const boss = id.startsWith('yx_'), ph = Math.min(3, r.phase ?? 1), pick = await g.ui.loss({ outcome: r.outcome, fish, chain: [], events: ev, tip: n.tip, ...(boss && ph > 1 ? { checkpoint: { phase: ph, phases: 3, hp: Math.min(1, g.progress.fx('resume') || 0.85) } } : {}) }); drop(); return pick === 'retry' ? { then: 'retry', phase: ph } : { then: pick === 'leave' ? 'leave' : 'again' };
    }
    await g.ui.subtitle(n.after.map((text) => ({ text })), 2.9); const pick = await g.ui.named({ id, sec: r.time, quality: r.quality, first: ev.some((e) => e.k === 'named' && e.first), events: ev }); drop(); g.audio.play('release'); g.apply(ev); if (pick === 'book') g.ui.open('dex', 'named:' + id); return { then: pick === 'leave' ? 'leave' : 'again' };
  }
}
export { AGAIN, isNamed };
