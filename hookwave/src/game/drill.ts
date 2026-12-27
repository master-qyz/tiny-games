// 练习场的陪练（面板在 ui/panels/practice.ts）：真的海、真的模拟，鱼只出要练的那一手，三档速度。
// 弦不会断、鱼不会累、不记图鉴也不花东西；打完带着成绩回到面板，人还在原来的地方。
import { t as tr } from '../i18n';
import { clamp } from '../core/math';
import { Rng } from '../core/rng';
import { TECH_INFO, type MoveId, type Tech } from '../core/types';
import { MOVES } from '../data/moves';
import { SPECIES } from '../data/species';
import type { FightModule, FightSimApi } from '../sim/fight/api';
import { makeFish } from '../sim/fight/index';
import type { PracticeResult, PracticeSpeed } from '../ui/panels/practice';
import type { Game } from './game';

/** 一轮练几下 */ export const ROUND = 8;
const PACE: Record<PracticeSpeed, number> = { slow: 0.5, mid: 0.75, full: 1 };
/** 这一手里最好懂的两招：先练头一招，后一半换着来 */
export const drillMoves = (tech: Tech): MoveId[] => MOVES.filter((m) => m.tech === tech && !m.p?.lure).sort((a, b) => a.dur - b.dur).slice(0, 2).map((m) => m.id);
/** 陪练的鱼：会这一招的里头挑个头最小、又看得清楚的，动作才对得上 */
export const partner = (id: MoveId) => SPECIES.filter((s) => s.tier >= 2 && s.tier <= 7 && s.moves.some((m) => m.id === id)).sort((a, b) => a.tier - b.tier)[0] ?? SPECIES.find((s) => s.id === 'mahi')!;
export class Drill implements FightModule {
  readonly id = 'drill'; hits = 0; tries = 0; best = 0; private run = 0; private gap = 1.2; private bad = 0; private t = 0;
  constructor(private moves: readonly MoveId[], private round = ROUND) {}
  drive(sim: FightSimApi, dt: number) { const s = sim.state, d = sim.drive; if (s.move && s.move.phase !== 'end') return false; this.t += dt; d.anim = 'swim'; d.pull = 0.42; d.drag = 0.12; d.lat = Math.sin(this.t * 1.1) * 0.9; d.vert = clamp((-2.2 - s.fish.y) * 0.7, -2, 2.5); return true; }
  tick(sim: FightSimApi, dt: number) {
    const s = sim.state, f = s.fish, l = s.line; l.hp = l.hpMax; l.hook = 0; f.stamina = f.staminaMax; f.posture = f.postureMax; if (s.phase !== 'fight' || (s.move && s.move.phase !== 'end')) return; if ((this.gap -= dt) > 0) return;
    if (this.tries >= this.round) { sim.end('released'); return; } const id = this.moves[this.tries >= this.round / 2 ? this.tries % this.moves.length : 0]!; if (sim.startMove(id)) { this.gap = 1; this.bad = 0; } else { this.gap = 0.4; if (++this.bad > 20) sim.end('released'); } // 这片水里使不出来就别让人干等
  }
  event(_s: FightSimApi, e: Parameters<NonNullable<FightModule['event']>>[1]) { if (e.k !== 'counter') return; this.tries++; if (e.grade === 'miss') this.run = 0; else { this.hits++; this.best = Math.max(this.best, ++this.run); } this.gap = 1; }
}
export class Practice {
  /** 正在练：船位与靠港照练之前的存 */ on = false;
  constructor(private g: Game) {}
  /** 从断线卡进来的：卡还在等人按，先替他收掉，等那一场彻底散了再开练 */
  private async leaveCard() { this.g.ui.root.querySelector<HTMLElement>('.ls [data-f="again"]')?.click(); for (let i = 0; i < 40 && this.g.angling.phase === 'end'; i++) await new Promise((r) => setTimeout(r, 25)); }
  async start(tech: string, speed: string) {
    const g = this.g; if (g.busy || this.on || !(tech in TECH_INFO)) return; if (g.angling.phase === 'end') await this.leaveCard(); if (g.angling.fighting) { g.ui.toast(tr('Finish this fish first. Then practice all you like.'), 'info'); return; }
    const k = tech as Tech, v = (speed in PACE ? speed : 'slow') as PracticeSpeed, b = g.sail.s, from = { x: b.x, z: b.z, yaw: b.yaw }, dock = g.mode === 'harbor' ? g.progress.s.docked : null, casting = g.mode === 'cast', mute = g.story.mute, moves = drillMoves(k), drill = new Drill(moves), sp = partner(moves[0]!); this.on = g.busy = true; g.story.mute = true;
    await g.ui.fade(1, 0.45); if (dock) g.harbor.leave(); if (dock || g.st.depthAt(b.x, b.z) < 6) { const o = g.offing(dock ?? undefined, 170); g.sail.place(o.x, o.z, o.yaw); }
    g.fightFrom(() => g.angling.start(makeFish(sp, new Rng((Math.random() * 1e9) >>> 0), { region: g.st.region.id, mood: null, big: false, gold: false }), { modules: [drill], moves: [...moves, 'cut' as MoveId, 'dash' as MoveId].map((id) => ({ id })), skipBite: true, noChain: true, bare: true, hints: 'full', pace: PACE[v], note: TECH_INFO[k].name, onEnd: async () => {
      g.busy = true; await g.ui.fade(1, 0.45); g.angling.drop(); g.story.mute = mute; if (dock) g.enterHarbor(dock, true); else { g.sail.place(from.x, from.z, from.yaw); g.toSail(true); } this.on = g.busy = false; if (casting) g.toCast(); const res: PracticeResult = { tech: k, speed: v, hits: drill.hits, tries: drill.tries, best: drill.best }; g.ui.open('soundcheck' as 'help', res); void g.ui.fade(0, 0.4); return true;
    } })); g.busy = false; void g.ui.fade(0, 0.5);
  }
}
