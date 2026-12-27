// 规矩的公共件。一条有名字的鱼 = 一份 Rule：鱼自己的脑子照常游、照常出招，规矩在旁边改掉「怎么溜」。
// 规矩要让人看见：世界里画的写进 marks / echoes，屏幕上的数写进 gauges，短话用 say()。这三样由 render/named.ts 与 ui/hud-named.ts 统一画，规矩里不碰 DOM 与 three。
// 要机器人（和「提示」）照顾的事写进 coach，说清此刻手上该怎么做；没有就是照常。
import { t as tr } from '../../i18n';
import type { MoveId, SchoolId } from '../../core/types';
import { clamp } from '../../core/math';
import type { Rng } from '../../core/rng';
import type { FightEvent, FightInput, FightModule, FightSimApi, FightState, Grade } from '../fight/api';
import type { Sim } from '../fight/sim';
import { dropMove, enterStage } from '../fight/ai';

/** 手上的五样。规矩里只拿 id 比，要给人看时才换成字：世界里的记号与屏幕上的数用同一套，跟按钮上写的一致 */
export type Hand = 'reel' | 'give' | 'strike' | 'left' | 'right';
export const HAND: Record<Hand, string> = { reel: tr('REEL|~action'), give: tr('GIVE|~action'), strike: tr('STRIKE|~action'), left: '←', right: '→' };
/** 轮流的两边：鱼与你 */ export const sides = () => [tr('Fish|~whose turn'), tr('You|~whose turn')];

/** 各派在 Legends 身上失手有多疼。规矩占掉了不少本来用来放技能的时间：靠红线硬吃的 Heavy 几乎不受影响，要一直放线、连着敲、等人帮忙的几派吃亏大。按点数占比摊，混搭的摊到中间；没点流派的是 1。数是 namedlab --matrix 量出来的 */
const TOLL: Partial<Record<SchoolId, number>> = { heavy: 3.71, remix: 1.38, rig: 0.9, drift: 3.04, crew: 1.11, frost: 0.76, volt: 0.48, flow: 0.41 };
const toll = (p: Partial<Record<SchoolId, number>>, bias?: Partial<Record<SchoolId, number>>) => { let n = 0, x = 0; for (const k in p) { const v = p[k as SchoolId] ?? 0; n += v; x += v * Math.log((TOLL[k as SchoolId] ?? 1) * (bias?.[k as SchoolId] ?? 1)); } return Math.exp(x / Math.max(n, 30)); };

/** 时窗再急也只急到这儿，再紧真人跟不上 */ const EASE = 0.65;

/** 屏幕上的数。pips 几颗珠子；bar 一条；seq 一串词，v 为走到第几个；turn 两边轮流，v 为 0/1 */
export interface Gauge { id: string; /** 一两个词 */ label: string; style: 'pips' | 'bar' | 'seq' | 'turn'; v: number; max: number; /** 变红、发颤 */ warn?: boolean; /** seq、turn 用的词，长度 = max */ chars?: string[] }
/** 世界里的记号，坐标同鱼（y 相对海面）。k 在同一条鱼里唯一，画面靠它认人、做渐入渐出 */
export interface Mark {
  k: string; kind: 'ring' | 'disc' | 'lamp' | 'ink' | 'post' | 'beam' | 'bolt' | 'line' | 'gust' | 'glyph';
  x: number; y: number; z: number; /** 半径或长度（米） */ r: number; /** 世界朝向 */ yaw?: number; /** 0..1 浓淡 */ a: number; hue: 'gold' | 'red' | 'blue' | 'white' | 'ink' | 'green' | 'violet';
  /** 进度 0..1：ring 画成缺口弧，beam 画成高度 */ v?: number; /** line：另一端 */ to?: { x: number; y: number; z: number }; /** glyph：一个箭头或一个词，画的一侧负责缩进格子 */ ch?: string;
}
/** 另一条身子：同伴、影子、第二头。sp 缺省就是它自己 */
export interface Echo { k: string; sp?: string; len: number; x: number; y: number; z: number; yaw: number; roll?: number; /** 0..1 实在程度 */ a: number; /** 染成影子 / 带光 */ tint?: 'ink' | 'glow' | 'gold' | 'white'; anim?: FightState['fish']['anim']; speed?: number }
/** 此刻手上该怎么做。写了的才管，没写的照常。k 是这一回的名字：换了 k 就是新的一回，机器人会重新反应一次、也可能看漏 */
export interface Coach { k: string; lean?: [number, number]; /** 张力养在这一段 */ keep?: [number, number]; /** 按住收 / 放，或两样都松开 */ hand?: 'reel' | 'give' | 'free'; /** 此刻别 Strike（hand 写了就不必再写） */ quiet?: true; /** 该在 state.t 的这一刻顿 */ at?: number; /** 那一顿的容差（秒），缺省 0.2 */ win?: number }
export interface NamedState { id: string; t: number; say?: string; gauges: Gauge[]; marks: Mark[]; echoes: Echo[]; coach?: Coach; /** 规矩自己的数，画面要用也可以读 */ d: Record<string, number> }

export interface Rule {
  init?(n: Named): void;
  /** 每步，在鱼的脑子之前。返回 true 表示这一步的走位归你（写 n.S.b.* 或直接搬 fish.x/y/z），鱼不再自己选招 */
  step?(n: Named, dt: number, inp: FightInput): boolean | void;
  /** 每步，在一切结算之后 */
  after?(n: Named, dt: number, inp: FightInput): void;
  event?(n: Named, e: FightEvent): void;
  /** 招式有了结果 */
  judged?(n: Named, e: Extract<FightEvent, { k: 'counter' }>): void;
  /** 精力见底：返回 true 拦下（进下一段） */
  spent?(n: Named): boolean;
  /** 分几段：各段占总精力的比例，相加为 1。写了就由 n.phase 管，打空一段调 phase() */
  phases?: number[]; phase?(n: Named, i: number): void;
}

/** 一条鱼自己的旋钮，说明在 data/named/types.ts */ type Tune = { hurt?: number; pace?: number; rush?: number; bias?: Partial<Record<SchoolId, number>> };
export class Named {
  readonly S: Sim; readonly s: FightState; readonly st: NamedState; readonly rng: Rng; readonly d: Record<string, number> = {};
  /** 伤害倍率：上闩、缩壳时调低，露出要害时调高。0 为刀枪不入。架势另算 */ vul = 1; guard = 1;
  /** 0 起的段号 */ phase = 0; /** 段内秒数 */ t = 0; /** 过场剩余：不出招、不掉血、弦受保护 */ busy = 0;
  /** 放宽几倍：慢弦 1.4，触屏 1.2，平常 1，再乘这条鱼的 pace。规矩自己的时窗、宽限都要乘上它 */ get ease() { return Math.max(Math.min(this.pace, EASE), this.pace * this.S.hurry); } private readonly pace: number;
  private was: number; private pwas: number; private sayT = 0; private cues: { at: number; f: () => void }[] = []; private total: number;
  constructor(readonly sim: FightSimApi, readonly id: string, readonly rule: Rule, o: Tune = {}) {
    this.S = sim as Sim; this.s = sim.state; this.rng = sim.rng.fork(id); const kind = clamp(this.S.setup.assist ?? 1, 1, 1.8); this.pace = kind * (o.pace ?? 1); const tl = toll(this.S.setup.loadout.schools, o.bias); this.S.hurtK *= (o.hurt ?? 1) * tl / kind ** 1.6; this.S.grip = 2.6; this.S.rush = kind > 1.05 ? 0 : 0.9 * (o.rush ?? 1) * tl ** 0.6; this.st = this.s.named = { id, t: 0, gauges: [], marks: [], echoes: [], d: this.d };
    this.total = this.s.fish.staminaMax; this.was = this.s.fish.stamina; this.pwas = this.s.fish.posture; const r = this.S.setup.resume?.phase ?? 1; rule.init?.(this); if (rule.phases) { this.phase = clamp(r - 1, 0, rule.phases.length - 1); this.was = this.s.fish.stamina = this.top(this.phase); this.s.fish.stage = Math.min(this.s.fish.stages, this.phase + 1) as 1 | 2 | 3; rule.phase?.(this, this.phase); }
  }
  get fish() { return this.s.fish; } get line() { return this.s.line; } get boat() { return this.s.boat; } get move() { return this.s.move; }
  /** 精力剩余 0..1 */ get left() { return this.s.fish.stamina / this.total; }
  /** 正在普通地打（不在出招、破势、过场） */ get idle() { return this.s.phase === 'fight' && !this.S.run && this.busy <= 0; }
  /** 屏幕右方向的世界向量，鱼相对船 */ get right(): [number, number] { return [-this.S.hz, this.S.hx]; }

  // ───── 说与画 ─────
  say(text: string, sec = 3.5) { this.st.say = text; this.sayT = sec; }
  fx(id: string, v?: number, at?: { x: number; y: number; z: number }) { this.S.fx(id, v, at); }
  gauge(id: string, label: string, style: Gauge['style'], v: number, max: number, o: { warn?: boolean; chars?: string[] } = {}) { let g = this.st.gauges.find((x) => x.id === id); if (!g) this.st.gauges.push((g = { id, label, style, v, max })); g.label = label; g.style = style; g.v = v; g.max = max; g.warn = !!o.warn; if (o.chars) g.chars = o.chars; }
  noGauge(id: string) { const a = this.st.gauges, i = a.findIndex((x) => x.id === id); if (i >= 0) a.splice(i, 1); }
  /** 同名的就地改，没有就添；返回那一份，之后直接改它的字段 */
  mark(k: string, m: Omit<Mark, 'k'>): Mark { let x = this.st.marks.find((q) => q.k === k); if (x) Object.assign(x, m); else this.st.marks.push((x = { k, ...m })); return x; }
  noMark(k: string) { const a = this.st.marks; for (let i = a.length - 1; i >= 0; i--) if (a[i]!.k === k || (k.endsWith('*') && a[i]!.k.startsWith(k.slice(0, -1)))) a.splice(i, 1); }
  echo(k: string, e: Omit<Echo, 'k'>): Echo { let x = this.st.echoes.find((q) => q.k === k); if (x) Object.assign(x, e); else this.st.echoes.push((x = { k, ...e })); return x; }
  noEcho(k: string) { const a = this.st.echoes; for (let i = a.length - 1; i >= 0; i--) if (a[i]!.k === k || (k.endsWith('*') && a[i]!.k.startsWith(k.slice(0, -1)))) a.splice(i, 1); }
  /** 若干秒后做某事；换段时清空 */
  later(sec: number, f: () => void) { this.cues.push({ at: this.t + sec, f }); }

  // ───── 奖与罚 ─────
  /** 削掉总精力的一截（0..1），不受 vul 影响。做对了规矩的赏 */
  chip(k: number, src = 'rule') { const f = this.s.fish, v = Math.min(f.stamina - this.floor, this.total * k); if (!(v > 0) || this.busy > 0) return; f.stamina -= v; this.was = f.stamina; this.sim.emit({ k: 'dmg', v, src }); this.S.rs.damageBySrc[src] = (this.S.rs.damageBySrc[src] ?? 0) + v; }
  /** 它回一口气（0..1），不越过本段上限 */
  mend(k: number) { const f = this.s.fish; f.stamina = this.was = Math.min(this.top(this.phase), f.stamina + this.total * k); }
  /** 弦伤：v 是普通失手的倍数，1 约等于漏一招 */
  punish(v = 1) { this.S.hurt((14 * v * this.S.hurtK) / this.ease, 'miss', ['rule']); this.S.woundT = this.s.t + 1.5; }
  heal(v: number) { this.S.heal(v, 'rule'); } jin(v: number) { this.S.gainJin(v); }
  posture(v: number) { return this.S.posture(v, 'rule'); }
  /** 这一步护住弦：不断线、不脱钩、不算满弦伤 */ safe() { this.S.prot = true; this.S.ai.grace = Math.max(this.S.ai.grace, 0.3); }
  /** 远近归规矩管的时候：技能、Sample 的拖拽拉不动它，只有你手上的收放倾算数。不这样，爱拉鱼的流派会一次次把它拽过头。贴得太近就自己退到 min 米外 */
  plant(min = 0) { const S = this.S; S.pullQ = S.pullV = 0; if (S.dh < min) S.pullQ = -Math.min(1.2, (min - S.dh) * 0.4); }
  slow(scale: number, sec: number) { this.S.time(scale, sec); }

  // ───── 出招 ─────
  /** 让它现在就出某一招；seq 为后面接的 */
  play(id: MoveId, p?: Record<string, number>, seq?: MoveId[]): boolean { if (this.S.run || this.s.phase !== 'fight') return false; this.S.ai.str = seq?.length ? { seq: [id, ...seq], i: 0 } : null; if (this.sim.startMove(id, p)) return true; this.S.ai.str = null; return false; }
  /** 这么久之内别自己出招 */ hush(sec: number) { this.S.ai.next = Math.max(this.S.ai.next, sec); }
  stop() { dropMove(this.S); this.S.ai.str = null; if (this.S.ai.burrow > 0) this.S.unbuff('burrowed'); if (this.s.phase === 'broken' && !this.s.broken?.spent) this.S.breakEnd(); }
  /** 立即给眼下这招下结论（规矩改判定时用） */ judge(g: Grade) { this.S.counter(g, 'gadget'); }

  // ───── 分段 ─────
  private top(i: number) { let a = 1; for (let k = 0; k < i; k++) a -= this.rule.phases?.[k] ?? 0; return this.total * a; }
  private get floor() { const P = this.rule.phases; return P && this.phase < P.length - 1 ? this.top(this.phase + 1) : 0; }
  /** 本段剩余 0..1 */ get partLeft() { return clamp((this.s.fish.stamina - this.floor) / Math.max(1e-6, this.top(this.phase) - this.floor)); }
  next(busy = 2.4) { const P = this.rule.phases!; if (this.phase >= P.length - 1) return; this.stop(); this.phase++; this.t = 0; this.cues.length = 0; this.busy = busy; this.vul = this.guard = 1; this.was = this.s.fish.stamina = this.top(this.phase); this.S.cleanse(); this.heal(18); this.line.hook = 0; enterStage(this.S, Math.min(this.fish.stages, this.phase + 1) as 1 | 2 | 3); this.rule.phase?.(this, this.phase); }

  // ───── 每步（由 namedFight 调用） ─────
  drive(dt: number, inp: FightInput): boolean {
    this.st.t += dt; this.t += dt; delete this.st.coach; if (this.st.say && (this.sayT -= dt) <= 0) delete this.st.say; if (this.s.broken?.spent) return false;
    for (let i = this.cues.length - 1; i >= 0; i--) if (this.cues[i]!.at <= this.t) this.cues.splice(i, 1)[0]!.f();
    if (this.busy > 0) { this.busy = Math.max(0, this.busy - dt); this.safe(); this.hush(0.8); } return !!this.rule.step?.(this, dt, inp);
  }
  tick(dt: number, inp: FightInput) {
    const f = this.s.fish; if (this.s.phase === 'done' || this.s.phase === 'landing') return; if (!this.s.broken?.spent) {
      const lost = this.was - f.stamina; if (lost > 0) f.stamina = Math.max(this.floor, this.was - lost * (this.busy > 0 ? 0 : this.vul)); if (lost > 0 && this.vul > 0 && this.busy <= 0 && f.stamina < this.floor + this.total * 5e-4) f.stamina = this.floor; /* 倍率不到 1 时，最后一丝只会越削越薄，永远削不完 */ this.was = f.stamina; if (this.s.phase === 'fight') { const p = this.pwas - f.posture; if (p > 0 && this.guard !== 1) f.posture = Math.min(f.postureMax, this.pwas - p * this.guard); } this.pwas = f.posture;
      if (this.rule.phases && this.phase < this.rule.phases.length - 1 && f.stamina <= this.floor + this.total * 1e-4 && this.busy <= 0) this.next(); } this.rule.after?.(this, dt, inp);
  }
  event(e: FightEvent) { if (e.k === 'counter') this.rule.judged?.(this, e); this.rule.event?.(this, e); }
}

/** 把一份规矩包成搏鱼模块 */
export const namedFight = (id: string, rule: () => Rule, o: Tune = {}): FightModule => {
  let n: Named | null = null, busy = false; const R = rule(), m: FightModule = {
    id: 'named:' + id, init(sim) { n = new Named(sim, id, R, o); }, drive: (_s, dt, inp) => n!.drive(dt, inp), tick: (_s, dt, inp) => n!.tick(dt, inp),
    event(_s, e) { if (!n || busy) return; busy = true; try { n.event(e); } finally { busy = false; } },
  };
  // 有 exhausted 的模块会接管「斗志」分段，所以只有真要拦的规矩才挂
  if (R.spent || R.phases) m.exhausted = () => (R.phases && n!.phase < R.phases.length - 1 ? true : R.spent?.(n!) ?? false);
  return m;
};
