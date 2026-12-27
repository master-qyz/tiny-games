// 开场那条沙丁与那条鬼头刀的教练：一步一步来，做到了才走下一步（docs/UI.md §4 的时间表）。
// 以「旁听」模块的身份接进真模拟：鱼的力气、出哪一招、翻不翻白都由它拿主意，判定与张力仍是游戏自己的。幽灵拇指和时间快慢在 tutor.ts。
import { clamp, damp, lerp, smooth } from '../core/math';
import type { MoveId } from '../core/types';
import { SPECIES_MAP } from '../data/species';
import type { FightEvent, FightInput, FightModule, FightSimApi, FishInstance, PredatorShadow } from '../sim/fight/api';

/** 提竿 → 收线 → 进红区再放回来 → 反着倾 → BREAK → 收 → 大影子与 Go Live → 张口那一下 → 鬼头刀：放、压、放、压 → 收场 */
export type Step = 'strike' | 'reel' | 'red' | 'counter' | 'break' | 'pull' | 'live' | 'take' | 'mahi' | 'end';
const DRILL: MoveId[] = ['dash', 'leap', 'dash', 'leap'];
/** 同一手最多试几回：第三回是幽灵拇指代做的，再不成也往下走 */ const TRIES = 3;
export class Coach implements FightModule {
  readonly id = 'coach'; readonly light = true;
  step: Step = 'strike'; /** 张力进过红区了 */ red = false; /** 每换一步叫一声 */ onStep: ((s: Step) => void) | null = null;
  private t = 0; private held = 0; private gap = 0; private kick = 0; private n = 0; private tries = 0; private learnt = false; private loom: PredatorShadow | null = null;
  /** big 是要来吃沙丁的那一条，与真正上钩的是同一条 */
  constructor(private big: () => FishInstance) {}
  /** 又一竿：剪了线、断在半路的人，学过的不再从头教 */
  again() { this.step = 'strike'; this.red = false; this.t = this.held = this.gap = this.kick = 0; this.n = this.tries = 0; this.loom = null; }
  private go(s: Step, gap = 0) { this.step = s; this.t = this.held = 0; this.gap = gap; this.onStep?.(s); }

  drive(sim: FightSimApi, dt: number, i: FightInput) {
    const s = sim.state, d = sim.drive, w = Math.sin(this.t * 1.3); if (s.phase !== 'fight' || (s.move && s.move.phase !== 'end')) return false;
    d.anim = 'swim'; d.vert = clamp((-1.4 - s.fish.y) * 0.6, -1, 1.5); d.lat = w * 0.7; d.drag = 0.12; d.pull = 0.44;
    if (this.step === 'reel') d.pull = 0.36 + 0.14 * clamp(this.held / 1.2); // 收着收着，弦自己就亮起来
    if (this.step === 'red') { // 不放就一直红着，也只红着，不替人绷断。弦有粗细，所以不写死力气，量着张力慢慢加
      d.anim = 'dash'; d.lat = w * 1.6; const T = s.line.tension; this.kick = clamp(this.kick + (T < 0.88 ? 1.1 : T > 0.95 ? -1.6 : 0) * dt, 0, 2.5); d.pull = i.give ? 0.5 : 0.8 + this.kick; d.drag = i.give ? 0.2 : 0.06;
    }
    return true;
  }
  tick(sim: FightSimApi, dt: number, i: FightInput) {
    const s = sim.state, f = s.fish, l = s.line; this.t += dt; this.gap -= dt; l.hp = l.hpMax; l.hook = 0; // 开场不扣任何东西
    const idle = !s.move && s.phase === 'fight' && this.gap <= 0;
    if (this.step !== 'end' && s.phase !== 'bite') { f.stamina = Math.max(f.stamina, f.staminaMax * 0.4); if (this.step !== 'break') f.posture = Math.max(f.posture, f.postureMax * 0.3); }
    if (this.step !== 'mahi' && this.step !== 'end' && (s.phase === 'fight' || s.phase === 'broken') && l.dist < 9) sim.ctx.pull(-(9 - l.dist) * 2 * dt); // 别让人把它收到船边：后面的影子要有地方绕，镜头也不必低头看脚下
    switch (this.step) {
      case 'strike': if (s.phase === 'fight') { if (f.sp.id === 'mahi') this.go('mahi', 1.3); else this.go(this.learnt ? 'break' : 'reel', 0.8); } break;
      case 'reel': if (i.reel) this.held += dt; if (this.held > 1.1 && (l.zone === 'sweet' || this.held > 4)) this.go('red'); break;
      case 'red': if (l.zone === 'red' || l.zone === 'over') this.red = true; if (this.red && i.give) this.held += dt; if (this.held > 0.3 && l.tension < 0.82) this.go('counter', 0.9); break;
      case 'counter': if (idle && sim.startMove('cut', { hold: 0.35 })) this.gap = 0.8; break;
      case 'break': if (idle) { f.posture = 0.5; sim.ctx.posture(40, 'strike'); } break;
      case 'pull': this.wait(sim); if (i.reel) this.held += dt; if (this.held > 1.3) { this.go('live'); this.enter(sim); } break;
      case 'live': this.wait(sim); this.stalk(sim, dt); break;
      case 'mahi': if (idle) { if (this.n >= DRILL.length) this.go('end', 0.5); else if (sim.startMove(DRILL[this.n]!)) this.gap = 1.1; } break;
      case 'end': if (idle) { f.posture = 0.5; sim.ctx.posture(40, 'strike'); } break;
    }
    if (this.step === 'pull') s.chain.ready = false; // 还没轮到 Go Live，键先别亮
  }
  event(sim: FightSimApi, e: FightEvent) {
    const s = sim.state;
    if (e.k === 'chain') { this.learnt = true; this.go('mahi', 1.3); }
    if (e.k === 'counter') { const ok = e.grade !== 'miss' || ++this.tries >= TRIES; this.gap = 1; if (ok) { this.tries = 0; if (this.step === 'counter') { this.learnt = true; this.go('break', 0.5); } else if (this.step === 'mahi') this.n++; } }
    if (e.k === 'break' && (this.step === 'counter' || this.step === 'break')) this.go('pull');
    if (e.k === 'baitStart') { this.learnt = true; this.go('take'); }
    if (e.k === 'predator' && this.loom) { const p = s.chain.predators[s.chain.predators.length - 1]!, q = this.loom; p.x = q.x; p.y = q.y; p.z = q.z; p.interest = 0.62; this.loom = null; }
  }
  /** 翻着白等人：不醒，也不会被收上船 */
  private wait(sim: FightSimApi) { const s = sim.state, f = s.fish; f.stamina = clamp(f.stamina, f.staminaMax * 0.4, f.staminaMax * 0.5); if (s.broken) s.broken.t = Math.min(s.broken.t, s.broken.dur * 0.5); }
  /** 大影子此刻在哪：先是绕着转的那一片，放了活饵就是真来的那一条，张了嘴就看真鱼 */
  dark(s: { phase: string; chain: { predators: readonly PredatorShadow[] } }) { return this.loom ?? (s.phase === 'baiting' && s.chain.predators[0] && s.chain.predators[0].gape < 0.6 ? s.chain.predators[0] : null); }
  /** 影子到了跟前没有：先看见它，再让人按 */
  get near() { return this.step === 'live' && this.t > 1.5; }
  /** 看影子的机位：站在船上往下看，活饵与影子都在画里。w 是压上去多少 */
  shot(st: { x: number; z: number }, f: { x: number; z: number }, rdt: number) {
    this.w = damp(this.w, this.step === 'live' || (this.step === 'take' && this.loom) ? 1 : 0, 3, rdt); if (this.w < 0.004) return null;
    const d = Math.max(0.1, Math.hypot(f.x - st.x, f.z - st.z)), ux = (f.x - st.x) / d, uz = (f.z - st.z) / d; return { w: this.w, x: st.x - ux * 1.2 - uz * 1.8, y: 5.6, z: st.z - uz * 1.2 + ux * 1.8, lx: f.x, lz: f.z };
  }
  private w = 0;
  /** 大影子从远处过来，贴着水面绕着沙丁转 */
  private enter(sim: FightSimApi) { const s = sim.state, f = s.fish, inst = this.big(), a = Math.atan2(f.z - s.boat.z, f.x - s.boat.x) + 0.5; this.loom = { inst: { ...inst, len: Math.max(inst.len, 2.1) }, sp: SPECIES_MAP.get(inst.sp)!, x: f.x + Math.cos(a) * 15, y: -1.6, z: f.z + Math.sin(a) * 15, interest: 0.3, gape: 0, odds: 1 }; s.chain.predators.push(this.loom); }
  private stalk(sim: FightSimApi, dt: number) { const s = sim.state, q = this.loom; if (!q || s.phase !== 'broken') return; const f = s.fish, a = Math.atan2(f.z - s.boat.z, f.x - s.boat.x) + 0.5 - this.t * 0.5, R = lerp(15, 3.2, smooth(0, 1.8, this.t)); q.x = damp(q.x, f.x + Math.cos(a) * R, 5, dt); q.z = damp(q.z, f.z + Math.sin(a) * R, 5, dt); q.y = damp(q.y, -0.9, 1.4, dt); if (!s.chain.predators.includes(q)) s.chain.predators.push(q); }
}
