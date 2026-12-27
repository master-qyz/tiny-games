// 教到才出现：控件一样一样露面，头一回遇到的手法放慢、停在判定点上等人，头两次失手不扣弦，再错由幽灵拇指代做一遍。写法见 docs/UI.md §4。
// 停住靠放慢喂给模拟的时间，代做靠改写这一帧的输入，免扣靠一个旁听的搏鱼模块当场还回来；规则本身一处不改。开场走哪一步由 coach.ts 说。
import { wrapPi } from '../core/math';
import type { Tech } from '../core/types';
import { bot, type BotFn } from '../sim/fight/bot';
import type { FightEvent, FightInput, FightModule, FightSimApi, FightState } from '../sim/fight/api';
import type { UiApi } from '../ui/api';
import type { GhostCtl, GhostPath, HudPart } from '../ui/touch';
import { push, type GhostKey } from '../ui/touch-art';
import type { Coach } from './coach';

const HANDS: readonly HudPart[] = ['stick', 'reel', 'give', 'strike', 'line'];
/** 断弦之后每钓一尾多露一样；水深与 Split View 不在搏鱼 HUD 里，走根节点上的类名 */
export const LATER = ['hype', 'guard', 'skills', 'next', 'eye', 'depth'] as const;
/** 停下来等人最多等多久（真实秒）；等的时候留一丝流动，环还在慢慢收，不像死机 */
const PATIENCE = 6, CREEP = 0.05, SLOW = 0.25, SHOW = 0.55;
/** 按住蓄力、松手甩出去 */ const WIND: GhostKey[] = [[0, 0.3, -0.3, 0], [0.3, 0, 0, 0], [0.4, 0, 0, 1], [1.3, 0, 0, 1], [1.4, 0, 0, 0], [2.2, 0.3, -0.3, 0]];
type Want = { c: GhostCtl | null; p: GhostPath; ok(i: FightInput): boolean };
const dirOf = (x: number, y: number): GhostPath => (Math.abs(x) > Math.abs(y) * 2 ? (x < 0 ? 'left' : 'right') : Math.abs(y) > Math.abs(x) * 2 ? (y > 0 ? 'up' : 'down') : push(x * 0.85, y * 0.85));
const lean = (x: number, y: number): Want => ({ c: 'stick', p: dirOf(x, y), ok: (i) => i.lean[0] * x + i.lean[1] * y > 0.55 * Math.hypot(x, y) }), REEL: Want = { c: 'reel', p: 'hold', ok: (i) => i.reel }, GIVE: Want = { c: 'give', p: 'hold', ok: (i) => i.give }, HIT: Want = { c: 'strike', p: 'tap', ok: (i) => i.strike };
/** 这一刻该做的那一个动作。拍子类只停在头一拍上，跟上了就不再打断 */
function want(s: FightState): Want | null {
  const m = s.move; if (!m || m.phase !== 'act') return null; const hit = m.hitAt !== undefined && m.t > m.hitAt - 0.1;
  switch (m.tech) {
    case 'oppose': return lean(...(m.need ?? [1, 0])); case 'give': return hit ? HIT : GIVE; case 'bow': return hit ? HIT : lean(0, -1); case 'hoist': case 'pump': return m.t < 0.4 ? lean(0, 1) : null; case 'chase': return REEL;
    case 'pluck': case 'rhythm': { const b = m.beats?.[0]; return b && !b.hit && m.t > b.at - 0.06 ? HIT : null; }
    case 'unwind': return m.t < 0.3 ? { c: 'stick', p: (m.spin ?? 1) > 0 ? 'cw' : 'ccw', ok: (i) => Math.hypot(i.lean[0], i.lean[1]) > 0.55 } : null;
    case 'breath': return m.t < 0.3 ? (m.exhale ? REEL : GIVE) : null; case 'tune': return m.t < 0.3 && m.target !== undefined ? (s.line.tension < m.target ? REEL : GIVE) : null;
    case 'arc': { const d = m.path?.[0]; return d && !m.pathAt ? lean(d[0], d[1]) : null; } case 'track': { const d = m.decoys?.find((x) => x.real)?.dir; return d && m.t < 0.4 ? lean(d[0], d[1]) : null; }
    case 'steer': { const e = wrapPi(s.boat.yaw - (m.heading ?? s.boat.yaw)); return m.t < 0.4 && Math.abs(e) > 0.1 ? lean(Math.sign(e), 0) : null; }
    case 'still': return m.t < 0.4 ? { c: null, p: 'tap', ok: (i) => !i.reel && !i.give && !i.strike && Math.hypot(i.lean[0], i.lean[1]) < 0.2 } : null; default: return null;
  }
}
export class Tutor {
  /** 开场的教练；上岸后为空 */ coach: Coach | null = null; /** 玩家把提示关了：不停、不演 */ quiet = false;
  private parts: HudPart[] | null = null; private opening = false; private hide: (() => void) | null = null; private showing = ''; private waited = 0; private lesson: Tech | null = null; private done = new Set<string>(); private slips = new Map<Tech, number>(); private last: Tech | null = null; private stage = ''; private hand: ((i: FightInput) => void) | null = null; private play: { fn: BotFn; tech: Tech } | null = null; private fresh = '';
  constructor(private ui: () => UiApi) {}
  /** 开打前叫：返回 HUD 该露出的那几样，null 为全部。n 是断弦之后打过几条 */
  start(opening: boolean, n: number): readonly HudPart[] | undefined {
    this.end(); this.opening = opening; this.lesson = null; this.stage = ''; if (opening) { this.parts = ['strike']; this.coach?.again(); return this.parts; }
    const got = LATER.slice(0, Math.max(0, n) + 1); this.reveal(n); this.parts = n + 1 < 4 ? [...HANDS, ...got.flatMap((x): HudPart[] => (x === 'skills' ? ['skills', 'riff'] : x === 'eye' || x === 'depth' ? [] : [x]))] : null; return this.parts ?? undefined;
  }
  /** 抛竿与航行里的那两样，外加给新露面的那一样一圈亮 */
  reveal(n: number) {
    const c = typeof document === 'undefined' ? null : document.getElementById('ui')?.classList; if (!c) return; c.toggle('no-eye', n < 4); c.toggle('no-depth', n < 5); const f = LATER[n] ?? ''; if (f !== this.fresh) { for (const x of LATER) c.toggle('new-' + x, x === f); this.fresh = f; }
  }
  /** 屏上只留 Go Live：连提示盘与血条一起让开 */
  private solo(on: boolean, near = false) { if (typeof document === 'undefined') return; const c = document.getElementById('ui')?.classList; c?.toggle('only-live', on); c?.toggle('live-far', on && !near); }
  end() { this.solo(false); this.hide?.(); this.hide = null; this.showing = ''; this.hand = null; this.play = null; this.waited = 0; }
  /** 新开一局 */
  reset() { this.end(); this.done.clear(); this.slips.clear(); }
  private only(...p: HudPart[]) { this.parts = p; this.ui().hudParts?.(p); }
  /** 幽灵拇指在真控件上演；已经在演同一样就不打断 */
  ghost(c: GhostCtl | null, p: GhostPath = 'tap') { const k = c ? c + String(p) : ''; if (k === this.showing) return; this.hide?.(); this.hide = null; this.showing = k; if (c) this.hide = this.ui().ghost?.(c, p) ?? null; }
  /** 开场的第一竿：半天没动就在 CAST 上按住、松手给他看 */
  cast(rdt: number, aiming: boolean, holding: boolean) { if (this.stage !== 'cast') { this.stage = 'cast'; this.only(); } if (!aiming || holding) { this.waited = 0; this.ghost(null); return; } this.waited += rdt; if (this.waited > 1.6 && this.ui().isTouch) this.ghost('act', WIND); /* 键鼠上那颗键帽自己会一按一松，见 ghost.css */ }
  events(ev: readonly FightEvent[]) {
    for (const e of ev) {
      if (e.k === 'teach') { this.lesson = e.tech; this.waited = 0; }
      if (e.k === 'tell') { const real = e.tech; this.last = real; if (!this.quiet && (this.opening || !this.done.has('g:' + real)) && !this.done.has('m:' + real) && (this.slips.get(real) ?? 0) >= 2) { this.done.add('g:' + real); this.play = { fn: bot(2, 11, { plan: 'perfect', skills: false, cfg: { react: 0.03 } }), tech: real }; } }
      if (e.k === 'counter') { this.play = null; this.waited = 0; if (e.grade === 'miss') this.slips.set(e.tech, (this.slips.get(e.tech) ?? 0) + 1); else if (this.lesson) this.lesson = null; }
      if (e.k === 'break' || e.k === 'chain') this.play = null;
    }
  }
  /** 喂给模拟之前：代做的时候由幽灵的手来；开场里还没教到的键按了也不算数 */
  touch(i: FightInput, sim: FightSimApi) {
    const s = sim.state; if (this.opening) { if (s.phase === 'bite' && s.bite?.state !== 'take') i.strike = false; if (s.phase === 'baiting') { i.reel = i.give = false; if (!s.chain.predators.some((q) => q.gape >= 0.45)) i.strike = false; } const live = this.coach?.step === 'live'; if (live) i.reel = i.give = i.strike = false; if (!live || (s.phase === 'broken' && !this.coach!.near)) i.bait = false; if (this.coach?.step === 'reel') i.give = false; i.skill = 0; }
    if (this.play && s.move && s.phase === 'fight') { const o = this.play.fn(s, sim.ctx); i.lean = [o.lean[0], o.lean[1]]; i.reel = o.reel; i.give = o.give; i.strike = o.strike; i.strikeAge = 0; } else this.hand?.(i);
  }
  /** 等人做一个动作。做到了、或者等满了改由幽灵的手来做，都返回 true：时间该照常走了 */
  private near = 0; private press = 0;
  private ask(w: Want, i: FightInput, rdt: number, act: (i: FightInput) => void): boolean {
    if (w.ok(i) && !this.hand) { this.ghost(null); this.waited = 0; return true; } this.waited += rdt; this.ghost(w.c, w.p); if (this.waited > PATIENCE) this.hand = act; return !!this.hand;
  }
  /** 每帧叫一次，返回要乘上的时间倍率 */
  tick(rdt: number, s: FightState, i: FightInput): number {
    if (this.opening) { const k = this.script(rdt, s, i); if (k !== null) return k; }
    if (this.play) { this.ghost(null); return SHOW; } // 代做的这一遍放慢给人看；拇指由搏鱼 HUD 跟着提示盘演
    if (this.lesson && s.move && !this.quiet) {
      if (s.move.phase === 'tell') return Math.min(1, SLOW / Math.max(0.05, s.timeScale)); const w = want(s);
      if (w && this.waited < PATIENCE) { if (w.ok(i)) { this.ghost(null); return 1; } this.waited += rdt; this.ghost(w.c, w.p); return CREEP; }
    }
    // 技能头一回亮起来：在真键上点给他看，不停下来等
    if (this.fresh === 'skills' && !this.done.has('skill') && s.phase === 'fight' && !s.move) { if (i.skill) this.done.add('skill'); else if (s.cds.length && s.cds[0]!.t <= 0 && s.jin >= 40) { this.ghost('skill1', 'tap'); return 1; } }
    if (this.showing) this.ghost(null); return 1;
  }
  /** 开场这一步该露什么、该演什么；返回 null 就按平常的教法走 */
  private script(rdt: number, s: FightState, i: FightInput): number | null {
    const st = this.coach?.step; if (!st) return null;
    if (st !== this.stage) {
      this.stage = st; this.waited = this.near = this.press = 0; this.hand = null; this.ghost(null); this.solo(st === 'live');
      switch (st) { case 'strike': this.only('strike'); break; case 'reel': this.only('reel', 'line', 'strike'); break; case 'red': this.only('reel', 'give', 'line', 'strike'); break; case 'live': this.only(); break; case 'take': this.only('line', 'strike'); break; case 'counter': case 'break': case 'pull': case 'mahi': this.only(...HANDS); break; }
    }
    if (st === 'strike' || st === 'take') { const now = st === 'strike' ? s.phase === 'bite' && s.bite?.state === 'take' : s.chain.predators.some((q) => q.gape >= 0.5); if (!now) { this.ghost(null); this.waited = 0; return 1; } return this.ask(HIT, i, rdt, (o) => { o.strike = true; }) ? 1 : CREEP; }
    if (s.move && s.move.phase !== 'end') return null;
    if (st === 'reel' || st === 'pull') { this.ask(REEL, i, rdt, (o) => { o.reel = true; o.give = false; }); return 1; }
    if (st === 'red') { if (!this.coach!.red) { this.ghost(null); return 1; } return this.ask(GIVE, i, rdt, (o) => { o.give = true; o.reel = false; }) ? 1 : SLOW; }
    if (st === 'live') { this.solo(true, this.coach!.near); if (s.phase !== 'broken' || !this.coach!.near) { this.ghost(null); this.waited = 0; return 1; } const go = (o: FightInput) => { o.bait = true; }; this.near += rdt; if (i.bait && !this.hand) this.press += rdt; /* 头一回按：一下一下点的人攒够了也算他按住了，不然圈永远满不了 */ if (this.press > 0.7 || this.near > PATIENCE + 2) this.hand = go; this.ask({ c: 'bait', p: 'hold', ok: (o) => o.bait }, i, rdt, go); return i.bait || this.waited < 1.2 ? 1 : 0.45; }
    return null;
  }
  /** 头两次没接住同一手，丢的弦韧当场还回来，界面上也不跳数字；开场里一概不扣 */
  readonly mercy: FightModule = { id: 'tutor', light: true, event: (sim, e) => { if (e.k !== 'hurt' || !(e.v > 0)) return; if (this.opening || (e.src === 'miss' && this.last && !this.done.has('m:' + this.last) && (this.slips.get(this.last) ?? 0) < 2)) { const l = sim.state.line; l.hp = Math.min(l.hpMax, l.hp + e.v); e.v = 0; } } };
  /** 早已练熟的手法不再客气 */
  known(fam: Partial<Record<Tech, number>>) { for (const k of Object.keys(fam) as Tech[]) if ((fam[k] ?? 0) >= 2) this.done.add('m:' + k); }
}
