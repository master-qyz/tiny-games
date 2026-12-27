// Titan 脚本公共件（甲乙两组共用，接口稳定，别改名）。
// 一条 Titan = 三段 PhaseDef，每段几处「部位」，打空一处换一个钓位；最后一段打空后进入「放手」，松开线才算结束。
// 约定：鱼的 x/y/z 是钩子挂住的那一点（离船 15~40 米，能看见线）；整个身体的位姿写在 giant.d 的 bx by bz byaw bpitch broll 里，
//       画面用同一个 bodyPoint() 把身体局部坐标换成世界坐标，模拟与画面共享各 Titan 文件里导出的解剖常量。
// 精力是唯一的血条：每段占总精力的 share，段内按部位权重再分；parts[i].hp 只是它的投影。
import { t as tr } from '../../i18n';
import type { MoveId } from '../../core/types';
import type { FightEvent, FightInput, FightModule, FightSimApi, FightState } from '../fight/api';
import type { Sim } from '../fight/sim';
import type { Rng } from '../../core/rng';
import { clamp, damp, wrapPi } from '../../core/math';
import { dropMove, enterStage } from '../fight/ai';

export type D = Record<string, number>;
export interface P3 { x: number; y: number; z: number }
export interface PartDef { id: string; /** 段内血量权重 */ hp?: number; r?: number }
/** 出招表的一行：w 权重，p 覆写招式参数，then 接成连段 */
export interface Deal { id: MoveId; w?: number; p?: Record<string, number>; then?: MoveId[]; /** 同一条至少隔几秒 */ cd?: number }
export interface PhaseDef {
  /** 占总精力的比例，各段相加为 1 */
  share: number; parts: PartDef[]; /** 本段失手伤害再乘一次，默认前轻后重 0.75 / 1 / 1.15 */ hurt?: number; /** 本段拉力倍率，默认 0.9 / 0.96 / 1 */ force?: number;
  /** 出招间隔秒 */ gap: [number, number];
  /** 进入本段（检查点再战也从这里开始），把身体、船、钩点摆好 */
  enter?(g: Giant): void;
  /** 每步都调：写身体位姿、钩点、船位、驱动量。出招用 g.deal() */
  step(g: Giant, dt: number, inp: FightInput): void;
  /** 招式有了结果 */
  judged?(g: Giant, e: Extract<FightEvent, { k: 'counter' }>): void;
  /** 某部位打空，i 为下标；g.busy 决定换钓位的过场多长（默认 2.6 秒，其间不出招、不受伤） */
  broke?(g: Giant, i: number): void;
  event?(g: Giant, e: FightEvent): void;
}
export interface GiantDef {
  id: string; /** 精力倍率：调时长用 */ stam?: number; /** 失手伤害倍率 */ hurt?: number;
  phases: PhaseDef[];
  /** 开场只做一次：定出身体的世界位置 */
  init?(g: Giant): void;
  /** 放手阶段每步调用；k 为放手进度 0..1 */
  release?(g: Giant, dt: number, k: number): void; /** 松开之后再演几秒才算完（收尾的大镜头），默认 1.6 */ slack?: number;
}
/** 身体局部坐标（头朝 -z，+x 右，+y 上）→ 世界坐标。旋转次序 YXZ，与全项目一致 */
export function bodyPoint(d: D, x: number, y: number, z: number, out: P3): P3 {
  const cr = Math.cos(d.broll ?? 0), sr = Math.sin(d.broll ?? 0), cp = Math.cos(d.bpitch ?? 0), sp = Math.sin(d.bpitch ?? 0), cy = Math.cos(d.byaw ?? 0), sy = Math.sin(d.byaw ?? 0);
  const x1 = x * cr - y * sr, y1 = x * sr + y * cr, y2 = y1 * cp - z * sp, z2 = y1 * sp + z * cp;
  out.x = (d.bx ?? 0) + x1 * cy + z2 * sy; out.y = (d.by ?? 0) + y2; out.z = (d.bz ?? 0) - x1 * sy + z2 * cy; return out;
}
export const headingTo = (ax: number, az: number, bx: number, bz: number) => Math.atan2(-(bx - ax), -(bz - az));
export const fwd = (yaw: number): [number, number] => [-Math.sin(yaw), -Math.cos(yaw)];
export const right = (yaw: number): [number, number] => [Math.cos(yaw), -Math.sin(yaw)];
/** 0→1 缓入缓出 */
export const ease = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };

/** 放手需要的秒数：放线算满，松开一切算六成 */
const RELEASE = 3.2, SLACKEN = 1.6;
export class Giant {
  readonly S: Sim; readonly d: D = {}; readonly rng: Rng; readonly s: FightState;
  /** 当前段 1..n、段内秒数、当前部位下标 */
  phase = 0; t = 0; pi = 0;
  /** 距下一次出招 */ cool = 1.6;
  /** >0 时是过场：不出招、不掉血、弦受保护 */ busy = 0;
  /** 伤害倍率：缠住时调低，露出要害时调高 */ vul = 1;
  /** 放手进度 */ rel = -1; private slack = 0;
  private was = 0; private floor = 0; private eps = 1; private cd = new Map<string, number>(); private last = ''; private cues: { at: number; f: () => void }[] = []; private sayT = 0; private total: number;
  private own = false; private hk = 1; /** 本段拆中与失手几回 */ private hits = 0; private slips = 0;
  constructor(readonly sim: FightSimApi, readonly def: GiantDef) {
    this.S = sim as Sim; this.rng = sim.rng.fork(def.id); this.s = sim.state; const f = this.s.fish;
    this.total = f.staminaMax *= def.stam ?? 1; f.stamina = this.total; f.stages = Math.min(3, def.phases.length) as 2 | 3; this.hk = this.S.hurtK * (def.hurt ?? 1);
    // Titan 就是地形：真实海床与礁石不再参与，水深取钓点处的常数
    (this.S as { setup: Sim['setup'] }).setup = { ...this.S.setup, depthAt: undefined, obstacles: undefined, predators: undefined };
    this.s.giant = { id: def.id, phase: 1, t: 0, parts: {}, d: this.d }; this.s.fish.hooked = true;
    Object.assign(this.d, { bx: f.x, by: 0, bz: f.z, byaw: 0, bpitch: 0, broll: 0, release: 0, busy: 0 });
    def.init?.(this); this.goto(clamp(Math.round(this.S.setup.resume?.phase ?? 1), 1, def.phases.length), true);
  }
  get ph(): PhaseDef { return this.def.phases[this.phase - 1]!; }
  /** 正在进行的招式（含收尾） */
  get move() { return this.s.move; }
  get boat() { return this.s.boat; }
  emit(what: string, v?: number) { this.sim.emit(v === undefined ? { k: 'giant', id: this.def.id, what } : { k: 'giant', id: this.def.id, what, v }); }
  /** 机制提示，一句短话，界面显示在鱼名下面 */
  say(text: string, sec = 4) { this.s.giant!.say = text; this.sayT = sec; }
  /** 若干秒后做某事；换段时清空 */
  after(sec: number, f: () => void) { this.cues.push({ at: this.t + sec, f }); }

  // ───── 阶段与部位 ─────
  goto(n: number, first = false) {
    const s = this.s, G = s.giant!; this.phase = n; this.S.hurtK = this.hk * (this.ph.hurt ?? [0.75, 1, 1.15][n - 1] ?? 1.15); G.phase = n; this.t = 0; this.pi = 0; this.vul = 1; this.cool = first ? 2.2 : 2.6; this.cues.length = 0; this.cd.clear(); this.last = ''; s.obstacles.length = 0;
    let a = this.total; for (let i = 0; i < n - 1; i++) a -= this.total * this.def.phases[i]!.share; s.fish.stamina = this.was = a;
    for (const k in G.parts) delete G.parts[k]; const w = this.ph.parts.reduce((t, p) => t + (p.hp ?? 1), 0); for (const p of this.ph.parts) { const hp = (this.total * this.ph.share * (p.hp ?? 1)) / w; G.parts[p.id] = { hp, max: hp, x: s.fish.x, y: s.fish.y, z: s.fish.z, r: p.r ?? 6, on: false }; }
    if (!first) { this.stop(); s.line.hook = 0; this.relief(22); this.hits = this.slips = 0; this.S.cleanse(); enterStage(this.S, Math.min(3, n) as 1 | 2 | 3); this.busy = Math.max(this.busy, 3); } else { s.fish.stage = Math.min(3, n) as 1 | 2 | 3; this.busy = 2; }
    this.aim(); this.emit('phase', n); this.ph.enter?.(this);
  }
  private aim() { let f = this.total; for (let i = 0; i < this.phase; i++) f -= this.total * this.def.phases[i]!.share; const P = this.ph.parts, G = this.s.giant!.parts; for (let i = P.length - 1; i > this.pi; i--) f += G[P[i]!.id]!.max; this.floor = Math.max(0, f); for (let i = 0; i < P.length; i++) G[P[i]!.id]!.on = i === this.pi; }
  /** 眼下的部位 id */
  get partId() { return this.ph.parts[Math.min(this.pi, this.ph.parts.length - 1)]!.id; }
  part(id: string) { return this.s.giant!.parts[id]!; }
  /** 当前部位剩余 0..1 */
  get left() { const p = this.part(this.partId); return clamp(p.hp / p.max); }
  private crack() {
    const i = this.pi, P = this.ph.parts, p = this.part(P[i]!.id); p.hp = 0; p.on = false; this.stop(); this.busy = 2.6; this.S.time(0.35, 0.5); this.relief(9); this.emit('part', i); this.pi++;
    const last = this.pi >= P.length; this.ph.broke?.(this, i); if (!last) { this.aim(); return; }
    if (this.phase < this.def.phases.length) this.goto(this.phase + 1); else this.let();
  }
  /** 停下手头的招与破势，给过场让路 */
  stop() { const S = this.S; dropMove(S); S.ai.str = null; S.ai.runT = 0; if (S.ai.burrow > 0) S.unbuff('burrowed'); if (this.s.phase === 'broken') S.breakEnd(); this.cool = Math.max(this.cool, 1.2); }
  /** 直接削掉当前部位的一截（穿过拱、敲掉岩壳之类的奖励），比例相对本部位 */
  chip(k: number, src = 'part') { const p = this.part(this.partId), v = Math.min(p.hp, p.max * k); if (this.busy > 0 || this.rel >= 0 || !(v > 0)) return; this.s.fish.stamina -= v; this.sim.emit({ k: 'dmg', v, src }); }

  // ───── 放手 ─────
  private let() { this.rel = 0; this.busy = 0; this.d.release = 1e-3; this.stop(); this.say(tr('Let go!'), 99); this.emit('release_ready'); }
  private releasing(dt: number, inp: FightInput) {
    const S = this.S, l = this.s.line; S.prot = true; S.ai.grace = 1; l.hook = 0; l.heat = l.ice = l.shock = 0;
    if (this.rel < 1) {
      S.drive.pull = 0.97 / Math.max(0.3, S.force); this.rel = clamp(this.rel + (inp.give ? dt / RELEASE : !inp.reel && !inp.strike ? (dt * 0.6) / RELEASE : -dt / RELEASE)); this.d.release = Math.max(1e-3, this.rel); // 越拽越紧，松开才动
      if (this.rel >= 1) { this.emit('release'); this.S.time(0.5, 1); }
    } else { this.slack += dt; S.b.pull = 0; S.b.slip = Math.max(0, 0.9 - this.slack); this.d.release = 1 + this.slack; if (this.slack >= (this.def.slack ?? SLACKEN)) { this.own = true; this.sim.end('released'); return; } }
    this.def.release?.(this, dt, this.rel);
  }

  // ───── 出招 ─────
  /** 轮到出招就从表里抽一张；返回是否出了招。每步都可以调 */
  deal(dt: number, list: Deal[]): boolean {
    if (this.S.run || this.busy > 0 || this.rel >= 0 || this.s.phase !== 'fight' || this.S.frozen() || (this.cool -= dt) > 0) return false;
    const e = this.rng.weighted(list, (x) => ((this.cd.get(key(x)) ?? -1) > this.t ? 0 : (x.w ?? 1) * (key(x) === this.last && list.length > 1 ? 0.25 : 1))); if (!e) { this.cool = 0.4; return false; } return this.play(e);
  }
  play(e: Deal): boolean {
    if (this.S.run || this.s.phase !== 'fight') return false; if (e.then?.length) this.S.ai.str = { seq: [e.id, ...e.then], i: 0 };
    if (!this.sim.startMove(e.id, e.p)) { this.S.ai.str = null; this.cool = 0.4; return false; } this.last = key(e); if (e.cd) this.cd.set(key(e), this.t + e.cd); this.rest(); return true;
  }
  /** 重置出招间隔 */
  rest(k = 1) { const [a, b] = this.ph.gap, f = this.s.fish; this.cool = (this.rng.range(a, b) * k) / Math.max(0.5, f.sp.stat.temper ?? 1); }
  /** 驭类招式进行时，指定船头该对准的世界航向；返回是否正在掌舵 */
  guide(yaw: number): boolean { const r = this.S.run; if (!r || r.m.tech !== 'steer') return false; r.hd = yaw; r.t0 = 1e9; r.m.heading = yaw; return r.m.phase === 'act'; }
  /** 正在掌舵：船由玩家开，别去拽它 */
  get helm() { const m = this.s.move; return !!m && m.tech === 'steer' && m.phase === 'act'; }

  // ───── 摆位 ─────
  /** 钩点放到世界坐标（y 相对海面）。k 为趋近快慢，0 为直接放 */
  hook(x: number, y: number, z: number, dt: number, k = 3) {
    const f = this.s.fish; this.eps = -this.eps; const q = k > 0 ? 1 - Math.exp(-k * dt) : 1; f.x += (x - f.x) * q + this.eps * 1e-6; f.y += (y - f.y) * q; f.z += (z - f.z) * q;
  }
  /** 把船带到某处并保持；掌舵时不管。vmax 最大船速 m/s */
  station(x: number, z: number, dt: number, vmax = 6, yaw?: number) {
    const S = this.S, b = this.s.boat; if (this.helm) return; const dx = x - b.x, dz = z - b.z, l = Math.hypot(dx, dz), v = Math.min(vmax, l * 0.7), q = 1 - Math.exp(-2.2 * dt);
    S.bvx += ((l > 0.01 ? (dx / l) * v : 0) - S.bvx) * q; S.bvz += ((l > 0.01 ? (dz / l) * v : 0) - S.bvz) * q; if (yaw !== undefined) S.byr = damp(S.byr, clamp(wrapPi(yaw - b.yaw) * 1.2, -0.7, 0.7), 5, dt);
  }
  /** 船横摇一下（浪、撞击） */
  rock(v: number) { this.S.rollV += v; }

  // ───── 每步（由 giantModule 调用） ─────
  drive(dt: number, inp: FightInput): boolean {
    this.t += dt; this.S.force *= this.ph.force ?? [0.9, 0.96, 1][this.phase - 1] ?? 1; this.d.busy = this.busy = Math.max(0, this.busy - dt); if (this.busy > 0) { this.S.prot = true; this.S.ai.grace = 0.6; this.S.drive.pull = 0.42; }
    if ((this.sayT -= dt) <= 0 && this.s.giant!.say) delete this.s.giant!.say;
    for (let i = this.cues.length - 1; i >= 0; i--) if (this.cues[i]!.at <= this.t) this.cues.splice(i, 1)[0]!.f();
    if (this.rel < 0) { const t = this.s.t; this.S.drive.pull = 0.4 + 0.04 * Math.sin(t * 1.1) + 0.02 * Math.sin(t * 3.7); }
    this.ph.step(this, dt, inp); if (this.rel >= 0) this.releasing(dt, inp); return true;
  }
  tick() {
    const f = this.s.fish; if (this.s.phase === 'done') return; let lost = this.was - f.stamina; if (lost > 0) { lost *= this.busy > 0 || this.rel >= 0 ? 0 : this.vul; f.stamina = Math.max(this.floor, this.was - lost); } if (this.rel >= 0) f.stamina = Math.max(f.stamina, this.total * 1e-4); this.was = f.stamina;
    if (this.rel < 0) { const p = this.part(this.partId); p.hp = clamp(f.stamina - this.floor, 0, p.max); p.x = f.x; p.y = f.y; p.z = f.z; if (p.hp <= p.max * 1e-4 && this.busy <= 0) this.crack(); }
  }
  event(e: FightEvent) { if (e.k === 'counter') { if (e.grade === 'miss') this.slips++; else this.hits++; } if (e.k === 'counter') this.ph.judged?.(this, e); else this.ph.event?.(this, e); }
  /** 过一处、换一段回的弦韧，按这一段拆中的几成给：光扛着不拆，喘不过气来 */
  private relief(v: number) { const n = this.hits + this.slips; this.S.heal(n ? (v * this.hits) / n : v, 'giant'); }
  get ended() { return this.own; }
}
const key = (e: Deal) => e.id + (e.then ? '>' + e.then.join('>') : '');

/** 把一份 GiantDef 包成搏鱼模块 */
export const giantFight = (def: GiantDef): FightModule => {
  let g: Giant | null = null;
  return {
    id: 'giant:' + def.id,
    init(sim) { g = new Giant(sim, def); },
    drive: (_s, dt, inp) => g!.drive(dt, inp), tick: () => g!.tick(),
    event(_s, e) { if (g && e.k !== 'giant') g.event(e); },
    exhausted: () => true, // Titan 不会力竭，只会被放开
  };
};

// ───── 一串门：拱洞、石峰间的水道、熔岩缝里的活路 ─────
export interface Gate { x: number; z: number; /** 通行航向 */ yaw: number; /** 半宽 */ r: number; hit?: boolean; /** 已过 */ done?: boolean }
/** 驭招进行时把船头引向下一扇门。门在世界坐标里；身体会动就每步改 gates[i] */
export class Course {
  i = 0; pass = 0; constructor(public gates: Gate[]) {}
  get next(): Gate | undefined { return this.gates[this.i]; }
  get done() { return this.i >= this.gates.length; }
  /** 该对准的航向：离门远时瞄门前的引导点，近了瞄门后，走出来是条顺的弧线 */
  aim(bx: number, bz: number): number {
    const q = this.next; if (!q) return this.gates.length ? this.gates[this.gates.length - 1]!.yaw : 0; const [fx, fz] = fwd(q.yaw), a = (q.x - bx) * fx + (q.z - bz) * fz, k = clamp(a * 0.45, -16, 26); return headingTo(bx, bz, q.x - fx * (k - 14), q.z - fz * (k - 14));
  }
  /** 每步调用。过了门平面就结算这一扇：ok 为从洞里过去 */
  step(g: Giant, on: (ok: boolean, i: number) => void) {
    const q = this.next, b = g.s.boat; if (!q) return; const [fx, fz] = fwd(q.yaw), a = (b.x - q.x) * fx + (b.z - q.z) * fz; if (a < 0) return;
    const [rx, rz] = right(q.yaw), ok = Math.abs((b.x - q.x) * rx + (b.z - q.z) * rz) <= q.r; q.done = true; q.hit = !ok; if (ok) this.pass++; const i = this.i++; on(ok, i);
  }
}
