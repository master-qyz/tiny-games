// 教到才出现：开场里控件一样一样露面，头一回遇到的手法停在判定点上等人，头两次失手不扣弦。
// 只读模拟，不改规则：停住靠放慢喂给模拟的时间，免扣靠一个搏鱼模块事后还回来。演示用界面的幽灵拇指，写法见 docs/UI.md §4。
import type { Tech } from '../core/types';
import type { FightEvent, FightInput, FightModule, FightState } from '../sim/fight/api';
import type { UiApi } from '../ui/api';
import type { GhostCtl, GhostPath, HudPart } from '../ui/touch';

const HANDS: readonly HudPart[] = ['stick', 'reel', 'give', 'strike', 'line'], LATER: readonly HudPart[] = ['hype', 'skills', 'guard', 'next', 'riff'];
/** 停下来等人最多等多久（真实秒）；等的时候留一丝流动，环还在慢慢收，不像死机 */
const PATIENCE = 6, CREEP = 0.05;
type Want = { c: GhostCtl; p: GhostPath; ok(i: FightInput): boolean };
const dirOf = (x: number, y: number): GhostPath => (Math.abs(x) > Math.abs(y) ? (x < 0 ? 'left' : 'right') : y > 0 ? 'up' : 'down');
/** 这一刻该做的那一个动作；多步、带拍子的手法不在这里等，免得把节奏拖散 */
function want(s: FightState): Want | null {
  const m = s.move; if (!m || m.phase !== 'act' || m.fake) return null;
  switch (m.tech) {
    case 'oppose': { const [x, y] = m.need ?? [0, 0]; return { c: 'stick', p: dirOf(x, y), ok: (i) => i.lean[0] * x + i.lean[1] * y > 0.55 * Math.hypot(x, y) }; }
    case 'give': return m.hitAt !== undefined && m.t > m.hitAt - 0.1 ? { c: 'strike', p: 'tap', ok: (i) => i.strike } : { c: 'give', p: 'hold', ok: (i) => i.give };
    case 'bow': return m.hitAt !== undefined && m.t > m.hitAt - 0.1 ? { c: 'strike', p: 'tap', ok: (i) => i.strike } : { c: 'stick', p: 'down', ok: (i) => i.lean[1] < -0.5 };
    case 'hoist': return { c: 'stick', p: 'up', ok: (i) => i.lean[1] > 0.5 };
    case 'chase': return { c: 'reel', p: 'hold', ok: (i) => i.reel };
    default: return null;
  }
}
export class Tutor {
  /** 开场第二条沙丁起：翻白的时候只教留饵 */ live = false;
  private parts: HudPart[] | null = null; private opening = false; private hide: (() => void) | null = null; private showing = ''; private waited = 0; private lesson: Tech | null = null; private done = new Set<string>(); private reeled = 0; private gave = 0; private slips = new Map<Tech, number>(); private last: Tech | null = null;
  constructor(private ui: () => UiApi) {}
  /** 开打前叫：返回 HUD 该露出的那几样，null 为全部。caught 是图鉴里总共钓过几尾 */
  start(opening: boolean, caught: number): readonly HudPart[] | undefined {
    this.end(); this.opening = opening; this.waited = 0; this.lesson = null; this.slips.clear(); if (opening) this.parts = this.done.size ? [...HANDS] : ['strike']; else if (caught < LATER.length) this.parts = [...HANDS, ...LATER.slice(0, Math.max(0, caught))]; else this.parts = null; return this.parts ?? undefined;
  }
  end() { this.hide?.(); this.hide = null; this.showing = ''; }
  /** 新开一局 */
  reset() { this.end(); this.done.clear(); this.reeled = this.gave = 0; }
  private add(...p: HudPart[]) { const a = this.parts; if (!a) return; const n = p.filter((x) => !a.includes(x)); if (!n.length) return; a.push(...n); this.ui().hudParts?.(a); }
  private ghost(c: GhostCtl | null, p: GhostPath = 'tap') { const k = c ? c + p : ''; if (k === this.showing) return; this.hide?.(); this.hide = null; this.showing = k; if (c) this.hide = this.ui().ghost?.(c, p) ?? null; }
  events(ev: readonly FightEvent[]) {
    for (const e of ev) { if (e.k === 'teach') { this.lesson = e.tech; this.waited = 0; } if (e.k === 'tell') { this.last = e.tech; if (this.opening) this.add('stick', 'reel', 'give', 'strike', 'line'); } if (e.k === 'counter') { if (e.tech === this.lesson) this.lesson = null; if (e.grade === 'miss') this.slips.set(e.tech, (this.slips.get(e.tech) ?? 0) + 1); } if (e.k === 'break' && this.opening) this.waited = 0; }
  }
  /** 每帧叫一次，返回要乘上的时间倍率 */
  tick(rdt: number, s: FightState, i: FightInput): number {
    const w = this.lesson && s.move?.tech === this.lesson ? want(s) : null;
    if (w && this.waited < PATIENCE) { if (w.ok(i)) { this.ghost(null); return 1; } this.waited += rdt; this.ghost(w.c, w.p); return CREEP; }
    if (!this.opening) { if (this.showing) this.ghost(null); return 1; } const once = (k: string) => { this.done.add(k); this.ghost(null); this.waited = 0; };
    if (s.phase === 'baiting') { const near = s.chain.predators.some((q) => q.gape >= 0.5); if (!near || i.strike) { this.waited = 0; this.ghost(null); return 1; } this.ghost('strike', 'tap'); this.waited += rdt; return this.waited < PATIENCE ? CREEP * 2 : 1; }
    if (s.phase === 'bite') { if (s.bite?.state !== 'take' || this.done.has('strike')) { if (this.showing) this.ghost(null); return 1; } if (i.strike) { once('strike'); return 1; } this.ghost('strike', 'tap'); this.waited += rdt; return this.waited < PATIENCE ? CREEP : 1; }
    this.done.add('strike'); if (s.phase !== 'fight' && s.phase !== 'broken') { if (this.showing) this.ghost(null); return 1; }
    this.add('reel', 'line'); if (!this.done.has('reel')) { if (i.reel) this.reeled += rdt; if (this.reeled > 0.9) once('reel'); else { this.ghost('reel', 'hold'); return 1; } }
    if (s.phase === 'broken' && this.live && s.chain.ready && !i.bait) { this.ghost('bait', 'hold'); this.waited += rdt; return this.waited < PATIENCE ? 0.3 : 1; }
    if (s.phase === 'broken') { if (!i.reel) this.ghost('reel', 'hold'); else this.ghost(null); return 1; }
    if (s.line.tension > 0.86 || this.reeled > 3.4) this.add('give'); if (!this.done.has('give') && this.parts?.includes('give')) { if (i.give) this.gave += rdt; if (this.gave > 0.45) once('give'); else if (s.line.tension > 0.8 || this.showing) { this.ghost('give', 'hold'); if (s.line.tension > 0.98 && !i.give && (this.waited += rdt) < PATIENCE) return CREEP * 2; return 1; } }
    if (this.showing && !w) this.ghost(null); return 1;
  }
  /** 头两次没接住同一手，丢的弦韧当场还回来；开场里一概不扣 */
  readonly mercy: FightModule = { id: 'tutor', event: (sim, e) => { if (e.k !== 'hurt' || !(e.v > 0)) return; if (this.opening || (e.src === 'miss' && this.last && !this.done.has('m:' + this.last) && (this.slips.get(this.last) ?? 0) < 2)) sim.ctx.heal(e.v, true); } };
  /** 早已练熟的手法不再客气 */
  known(fam: Partial<Record<Tech, number>>) { for (const k of Object.keys(fam) as Tech[]) if ((fam[k] ?? 0) >= 2) this.done.add('m:' + k); }
}
