// 搏鱼模拟本体：状态、时间、输入、结算。鱼怎么想在 ai，怎么动在 physics，招式判定在 moves/*。
import type { MoveId, Species } from '../../core/types';
import { clamp, wrapPi } from '../../core/math';
import { Rng } from '../../core/rng';
import { sp as species } from '../../data/species';
import { AILMENTS, STATUS } from '../../data/statuses';
import { BASE_STATS, CLOSE, HURT, JIN, OPEN, REGEN, POSTURE, STEP, TTK, foldStats, powerAt, staminaAt } from './api';
import type { BuffInst, DamageInfo, FightCtx, FightEvent, FightInput, FightResult, FightSetup, FightSimApi, FightState, FishBody, FishInstance, Grade, HurtInfo, HurtSrc, Loadout, Note, Outcome, StatMods, Stats, Zone } from './api';
import { GAP, JOLT, SLACK, STUN, STUN_BUF, newBrain, resetBrain, setAnim, type Run } from './kit';
import { physics, sounding } from './physics';
import { Ctxs } from './ctx';
import { aiStep, aiReset, beginMove, dropMove, moveStep, moveStrike, resolve, enterStage, hintStep } from './ai';
import { drop, markAmp, statusStep } from './status';
import { listen } from './songs';
import { companionsInit, companionsStep, guardHit } from './companions';
import { propsStep } from './props';
import { biteInit, biteStep, biteStrike } from './bite';
import { baitHold, chainStep, chainStrike } from './chain';
import { landStart, landStep, landStrike } from './landing';
import { skillsInit, skillsStep, useSkill } from './skills';

const fin = (x: unknown, d = 0) => (typeof x === 'number' && Number.isFinite(x) ? x : d);
/** 精力的校准：让「强度等于装备、构筑成型」的中等玩家落在 TTK 附近。按体型级 */
const CAL = [1, 1.19, 1.52, 1.75, 1.58, 1.76, 1.65, 1.97, 1.94, 1.55, 1.55];
const NONE: string[] = [];

export class Sim implements FightSimApi {
  readonly state: FightState; readonly setup: FightSetup; readonly rng: Rng; /** 暴击与技能用的另一支：你的手气不改变鱼的性子 */ readonly luck: Rng; readonly loadout: Loadout; readonly ctx: FightCtx; readonly ctxs: Ctxs;
  readonly b = newBrain(); get drive() { return this.b; }
  st: Stats; ev: FightEvent[] = []; dt = STEP; run: Run | null = null;
  readonly inp: Required<Pick<FightInput, 'amt' | 'strikeAge' | 'cut'>> & FightInput = { lean: [0, 0], reel: false, give: false, amt: 1, strike: false, strikeAge: 0, skill: 0, bait: false, cut: false };
  // ── 物理 ──
  T = 0; jolt = 0; hx = 0; hz = -1; dh = 10; bvx = 0; bvz = 0; byr = 0; rollV = 0; reelV = 0; pullQ = 0; pullV = 0; pulled = 0; thrust = 0; anchorT = 0; helm = false; aground = false; shoreT = 0;
  floor = 20; floorTo = 20; floorT = 0; shoal = 0; lo = -20; hi = -0.2; yawR = 0; viewR = 0; vibK = 0; vibF = -1; weedT = 0; prot = false; slow = 1; force = 1; forceB = 1; /** 虚：满弦那一截还剩几成 */ soft = 1;
  // ── 手 ──
  stun = 0; buf = false; lastSwing = -9; lastEff = -9; swings = [-9, -9, -9]; fresh = 1; numb = 0;
  // ── 数值 ──
  dirty = true; hpScale = 1; readonly g: number; readonly pw: number; hurtK = 1; /** 你和它谁领先：Line 剩得比它的 Stamina 多，失手就更疼；落在后头，它也留点手。乘 1 + grip × 两者之差。0 不管。Legends 用：最后几下总是拉锯，厚薄不同的流派也不会一个稳赢、一个必输 */ grip = 0; woundT = -1; /** 连着失手几回；亲手拆中一招才清，鱼魄代拆的不算 */ slips = 0; slackT = 0; safeT = 0; sweetT = 0; redT = 0; drainAcc = 0; drainT = 0; hurtAcc = 0; hurtT = 0; hurtSrc: HurtSrc = 'over'; snaps = 0; snapPend = false; breakPend = false; wasLow = false; heals: [number, number][] = [];
  shatter = 0; /** 役鱼的口劲，见 companions */ crowd = 0; qMul = 1; qGain = 1; started = false;
  slows: { scale: number; left: number }[] = [];
  timers: { at: number; f: () => void }[] = [];
  // ── 统计 ──
  readonly rs: FightResult; private over?: FightResult; t0 = 0;
  // ── 各子系统的私有状态 ──
  ai = aiReset(); land = { win: 0.3, miss: 0, perf: true, lift: -1, auto: false, x: 0, z: 0, y: 0 };
  bite = { times: NONE as unknown as number[], i: 0, ang: 0, perfect: 0, win: 0.75 };
  chain = { t: 0, reel: 0, queue: [] as FishInstance[], next: 0, tries: 0, sel: -1, ang: [] as number[], quit: 0 };
  songs = { idle: 0, idleN: 0, reelT: 0, giveT: 0, lx: 0, ly: 0, leaning: false, quiet: 0, last: -1 as number, lastT: -9, n: 0 };
  recent = { counters: 0 }; stolen = false; known = 0;
  /** 一竿起：不必拆招，直接甩上船 */
  flyUp() { this.state.fish.stamina = 0; landStart(this, true); }

  constructor(setup: FightSetup) {
    this.setup = setup; this.known = setup.known ?? 0; this.loadout = setup.loadout; this.rng = new Rng(setup.seed); this.luck = new Rng((setup.seed >>> 0) ^ 0x2f6b1c9d); this.g = Math.max(0.5, fin(setup.loadout.gear, 1)); this.pw = powerAt(this.g);
    this.st = { ...BASE_STATS };
    const b = setup.boat, h = setup.hook, sp = species(setup.fish.sp);
    this.floor = this.floorTo = Math.max(1, fin(setup.floor, 20));
    const dx = h.x - b.x, dz = h.z - b.z, d = Math.hypot(dx, dz), beta = d > 0.1 ? Math.atan2(-dx, -dz) : b.yaw;
    this.hx = -Math.sin(beta); this.hz = -Math.cos(beta); this.dh = d;
    this.state = {
      t: 0, phase: setup.skipBite ? 'fight' : 'bite', region: setup.region, viewYaw: beta,
      fish: this.body(setup.fish, sp, h.x, -Math.min(Math.max(0.4, h.depth), this.floor - 0.3), h.z),
      boat: { x: b.x, z: b.z, yaw: b.yaw, speed: 0, roll: 0, towed: false, steer: 0 },
      line: { out: d, dist: d, max: 120, tension: 0, zone: 'slack', hp: 100, hpMax: 100, hook: 0, vib: 0, note: -12, heat: 0, ice: 0, shock: 0, reelSpeed: 0 },
      rod: { lean: [0, 0], bend: 0 }, jin: 0, jinMax: 100, cds: [], buffs: [], resources: [], combo: 0, quality: 50, notes: [],
      chain: { n: 0, links: [], predators: [], hold: 0, ready: false }, obstacles: [], companions: [], props: [], timeScale: 1,
    };
    this.rs = { outcome: 'left', time: 0, links: [], quality: 0, perfects: 0, goods: 0, misses: 0, maxCombo: 0, techs: {}, minLineHp: 100, damageBySrc: {}, postureBySrc: {}, healBySrc: {}, procs: {}, casts: {}, songs: 0, crashes: 0, breaks: 0, earlies: 0, strings: 0, stageTimes: [], end: { hp: 0, hpMax: 0, jin: 0, res: {}, store: {} } };
    this.ctxs = new Ctxs(this); this.ctx = this.ctxs.root;
    const c = setup.carry, base = this.fold();
    this.hpScale = (c?.hpMax ? c.hpMax / base.lineHp : 1) * (setup.resume ? setup.resume.hp ?? 0.85 : 1); this.refresh();
    this.state.line.hp = clamp(c?.hp ?? this.state.line.hpMax, 1, this.state.line.hpMax); this.state.jin = clamp(c?.jin ?? 0, 0, this.st.jinMax); this.rs.minLineHp = this.state.line.hp;
    skillsInit(this); companionsInit(this);
    sounding(this, 0); const f = this.state.fish, D = Math.hypot(d, f.y - 1.5); this.state.line.dist = D; this.state.line.out = Math.min(D, this.state.line.max); this.state.line.max = Math.max(this.st.lineLen, D + 5);
    if (setup.skipBite) this.beginFight('good', true); else biteInit(this);
    for (const m of setup.modules ?? []) m.init?.(this);
  }

  body(inst: FishInstance, sp: Species, x: number, y: number, z: number): FishBody {
    const t = inst.tier, juan = inst.mood === 'juan' ? 0.8 : 1, sm = staminaAt(t, inst.pow) * (sp.stat.stam ?? 1) * CAL[t]! * juan * (inst.big ? 1.2 : 1), pm = POSTURE[t]! * (sp.stat.posture ?? 1);
    this.forceB = (sp.stat.pull ?? 1) * (inst.mood === 'juan' ? 0.85 : inst.mood === 'chen' ? 1.12 : 1) * (inst.big ? 1.06 : 1) * Math.pow(1.16, clamp(inst.pow - this.g, -4, 5));
    this.hurtK = HURT[t]! * clamp(Math.pow(1.2, inst.pow - this.g), 0.5, 2.2) * (inst.mood === 'ao' ? 1.3 : 1);
    this.qGain = clamp(7 / (TTK[t]! / 6.5), 0.45, 2.6);
    return { inst, sp, x, y, z, vx: 0, vy: 0, vz: 0, yaw: this.setupYaw(), roll: 0, anim: 'swim', animT: 0, stamina: sm, staminaMax: sm, posture: pm * (inst.scar ? 0.8 : 1), postureMax: pm, stage: 1, stages: t >= 7 || inst.big ? 3 : 2, statuses: [], hooked: false };
  }
  private setupYaw() { return wrapPi(Math.atan2(-this.hx, -this.hz) + 1.2); }

  // ───── 每步 ─────
  step(input: FightInput) {
    const s = this.state; if (s.phase === 'done') return;
    let ts = 1; for (let i = this.slows.length - 1; i >= 0; i--) { const q = this.slows[i]!; ts = Math.min(ts, q.scale); if ((q.left -= STEP) <= 0) this.slows.splice(i, 1); }
    s.timeScale += (ts - s.timeScale) * 0.35; if (Math.abs(ts - s.timeScale) < 0.004) s.timeScale = ts;
    const dt = (this.dt = STEP * s.timeScale); s.t += dt; if (s.giant) s.giant.t += dt;
    this.read(input); if (this.inp.cut && this.cut()) return;
    if (this.dirty) this.refresh();
    resetBrain(this.b); this.helm = false; this.prot = false; s.fish.animT += dt;
    this.hands(dt); listen(this, dt); skillsStep(this, dt);
    if ((this.phaseNow() === 'fight' || s.phase === 'broken') && !this.started) this.startHooks();
    const mods = this.setup.modules; let driven = false; const f = s.fish, px = f.x, py = f.y, pz = f.z;
    sounding(this, dt); this.forces();
    if (mods && (s.phase === 'fight' || s.phase === 'broken')) for (const m of mods) if (m.drive?.(this, dt, this.inp)) driven = true;
    const moved = driven && (f.x !== px || f.y !== py || f.z !== pz);
    switch (this.phaseNow()) {
      case 'bite': biteStep(this, dt); break;
      case 'fight': baitHold(this, dt); aiStep(this, dt, driven); if (this.run) moveStep(this, dt); break;
      case 'broken': baitHold(this, dt); if (this.phaseNow() !== 'broken') break; /* 刚转进留饵：翻白已经结束，别再往下走，否则会被打回 fight */ this.prot = true; if (!driven) this.limp(); this.brokenStep(dt); break;
      case 'baiting': chainStep(this, dt); break;
      case 'landing': landStep(this, dt); break;
    }
    if (this.phaseNow() === 'done') return;
    if (moved) this.kinematic(px, py, pz, dt); else physics(this, dt);
    if (s.fish.anim !== this.b.anim && !this.run) setAnim(this, this.b.anim);
    if (s.phase === 'fight' || s.phase === 'broken') this.settle(dt);
    statusStep(this, dt); buffStep(this, dt); propsStep(this, dt); companionsStep(this, dt); this.runTimers();
    this.ctxs.tick(dt); if (mods) for (const m of mods) m.tick?.(this, dt, this.inp);
    this.pend(); hintStep(this, dt);
  }
  /** 状态机会在一步之内改变，绕开类型收窄 */
  phaseNow(): FightState['phase'] { return this.state.phase; }

  private read(i: FightInput) {
    const o = this.inp; let x = fin(i?.lean?.[0]), y = fin(i?.lean?.[1]); const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } o.lean[0] = x; o.lean[1] = y;
    const numb = this.numb > 0 && this.state.phase !== 'bite';
    o.give = !!i?.give && !numb; o.reel = !!i?.reel && !o.give && !numb; o.amt = clamp(fin(i?.amt, 1), 0.05, 1); o.strike = !!i?.strike && !numb; o.strikeAge = clamp(fin(i?.strikeAge), 0, 0.1); o.skill = numb ? 0 : (clamp(Math.round(fin(i?.skill)), 0, 5) as FightInput['skill']); o.bait = !!i?.bait; o.cut = !!i?.cut;
  }
  private hands(dt: number) {
    const o = this.inp; this.stun = Math.max(0, this.stun - dt); this.numb = Math.max(0, this.numb - dt);
    if (o.strike) { if (this.stun <= 0) this.swing(o.strikeAge * this.state.timeScale); else if (this.stun <= STUN_BUF + 1e-6) this.buf = true; }
    else if (this.buf && this.stun <= 0) { this.buf = false; this.swing(0); }
    if (o.skill) useSkill(this, o.skill - 1);
  }
  /** 顿一下。硬直里收放都停，所以连打只会让弦白绷着 */
  private swing(age: number) {
    const s = this.state, t = s.t - age, w = this.swings; this.stun = STUN; this.jolt += JOLT; this.vibK = Math.min(0.8, this.vibK + 0.5);
    let n = 1; for (const x of w) if (t - x <= 0.8) n++; w[0] = w[1]!; w[1] = w[2]!; w[2] = t; if (n >= 3 && s.phase !== 'bite') this.hurt(2, 'cost', ['strike']);
    this.fresh = clamp((t - this.lastSwing) / 0.8, 0.3, 1); this.lastSwing = t;
    if (t - this.lastEff < GAP - 1e-6) { this.emit({ k: 'strike', hit: false, power: 0 }); return; }
    this.lastEff = t; this.note(3); const taut = s.line.tension >= SLACK; let judged = false;
    switch (s.phase) {
      case 'bite': biteStrike(this, age); return;
      case 'baiting': chainStrike(this, age); return;
      case 'landing': landStrike(this, age); return;
      case 'fight': judged = moveStrike(this, age); if (taut) this.posture((judged ? 2.5 : 0.8) * this.fresh, 'strike'); break;
      case 'broken': break;
    }
    const hit = taut || judged; this.emit({ k: 'strike', hit, power: this.fresh }); this.markK = markAmp(this); this.markUsed = false;
    if (s.phase === 'broken' && taut) this.damage(0.3 * this.fresh, 'strike', { tags: ['strike'], crit: 'roll' });
    this.ctxs.fire1('strike', { hit, broken: s.phase === 'broken' }); this.markK = 1; if (this.markUsed) drop(this, 'mark');
  }
  private cut() { const p = this.state.phase; this.end(p === 'landing' ? 'released' : p === 'bite' ? 'left' : 'fled'); return true; }

  // ───── 开打 ─────
  startHooks() { this.started = true; this.ctxs.fire0('start'); }
  beginFight(g: Grade, silent = false) {
    const s = this.state, f = s.fish; f.hooked = true; s.phase = 'fight'; delete s.bite; this.t0 = s.t; this.rs.stageTimes.push(s.t - this.t0); this.T = 0.25; s.line.tension = 0.25;
    const D = Math.hypot(f.x - s.boat.x, f.y - 1.5, f.z - s.boat.z); s.line.out = D; s.line.dist = D; s.line.max = Math.max(this.st.lineLen, D + 5);
    if (g === 'perfect') f.posture = Math.max(1, f.posture - f.postureMax * 0.3); if (g === 'miss') s.line.hook = 40;
    if (f.inst.mood) this.emit({ k: 'mood', mood: f.inst.mood });
    const rm = this.setup.resume; if (rm && !this.owned && rm.phase > 1) { const n = Math.min(rm.phase, f.stages); f.stamina = f.staminaMax * (1 - (n - 1) / f.stages); f.stage = 1; for (let i = 2; i <= n; i++) enterStage(this, i as 1 | 2 | 3, true); }
    if (!silent) { if (!this.started) this.startHooks(); this.ctxs.fire1('hooked', { grade: g }); } else this.pendHook = g;
    this.ai.next = f.inst.mood === 'jing' ? 0.7 : this.rng.range(1.2, 1.9); this.ai.bolt = f.inst.mood === 'jing' && !this.owned;
  }
  private pendHook: Grade | null = null;
  /** 有剧本接管这一场（天物、名鱼、远航的规矩）；只旁听的不算 */
  get owned() { return !!this.setup.modules?.some((m) => !m.light); }

  /** 拉力系数：强度差、脾气、弦强、缚与虚 */
  private forces() {
    const s = this.state; let snare = 0, chill = 0, weak = 0, freeze = false; for (const x of s.fish.statuses) { if (x.id === 'snare') snare = x.stacks; else if (x.id === 'chill') chill = x.stacks; else if (x.id === 'weak') weak = x.stacks; else if (x.id === 'freeze') freeze = true; }
    if (this.pendHook) { const g = this.pendHook; this.pendHook = null; this.ctxs.fire1('hooked', { grade: g }); }
    const q = this.st.status * (s.fish.inst.tier >= 9 ? 0.6 : 1); this.slow = freeze ? 0.08 : Math.max(0.35, 1 - STATUS.chill.k.slow! * chill * q);
    this.soft = Math.max(0.4, 1 - STATUS.weak.k.jolt! * weak * q); this.force = clamp((this.forceB / this.st.strength) * Math.max(0.4, 1 - STATUS.snare.k.pull! * snare * q) * (1 + 0.15 * s.line.ice * (1 - this.st.resCold)), 0.3, 2.6) * (freeze ? 0.35 : 1);
  }
  private limp() {
    const b = this.b, f = this.state.fish; b.anim = 'limp'; b.pull = 0.16; b.drag = 0.05; b.vert = clamp((-0.5 - f.y) * 0.5, -0.4, 1.6); b.roll = 2.75 + 0.18 * Math.sin(this.state.t * 2.1); b.fo = -1; b.fl = 0.25; b.turn = 1.4;
  }
  private brokenStep(dt: number) {
    const s = this.state, q = s.broken!; if (!q) { s.phase = 'fight'; return; } q.t += dt;
    if (q.spent) { if (s.line.dist < landDist(s.fish) && s.fish.y > -4 - s.fish.inst.len * 0.3) landStart(this, false); return; }
    if (q.t >= q.dur && s.chain.hold <= 0) this.breakEnd();
  }
  breakEnd() {
    const s = this.state, f = s.fish; delete s.broken; s.phase = 'fight'; f.postureMax *= 1.15; f.posture = Math.max(1, f.postureMax - this.shatter); this.shatter = 0;
    this.emit({ k: 'breakEnd' }); this.ctxs.fire0('breakEnd'); this.ai.next = this.rng.range(0.7, 1.2); this.ai.dart = 0.5;
  }
  private startBreak() {
    const s = this.state, f = s.fish; if (s.phase !== 'fight') return; f.posture = 0; dropMove(this); this.ai.str = null;
    const dur = clamp(this.rng.range(4.4, 5.4) * this.st.breakDur * (f.inst.mood === 'ao' ? 1.4 : 1), 1.8, 12); s.broken = { t: 0, dur }; s.phase = 'broken'; setAnim(this, 'limp', true); this.rs.breaks++;
    s.line.hook = Math.max(0, s.line.hook - 25); this.gainJin(JIN.brk); this.addQuality(4); this.vibK = 1; this.time(0.3, 0.45); this.emit({ k: 'break' });
    if (this.frozen()) { this.shatter = STATUS.freeze.k.shatterPosture!; this.damage(STATUS.freeze.k.shatterDmg!, 'shatter', { tags: ['ice'] }); this.fx('ice.shatter', 1.5); }
    this.ctxs.fire0('break');
  }
  /** 精力见底：先问脚本，再翻白不醒 */
  private spent() {
    const s = this.state, f = s.fish; for (const m of this.setup.modules ?? []) if (m.exhausted?.(this)) { f.stamina = Math.max(f.stamina, f.staminaMax * 0.02); return; }
    f.stamina = 0; if (s.broken?.spent) return; dropMove(this); this.ai.str = null; f.posture = 0; s.broken = { t: 0, dur: 1e9, spent: true }; if (s.phase === 'fight') { s.phase = 'broken'; setAnim(this, 'limp', true); }
    this.time(0.4, 0.5); this.fx('gold.ring', 1);
  }

  // ───── 结算 ─────
  private zoneOf(T: number): Zone { const st = this.st; return T < SLACK ? 'slack' : T < st.sweetLo ? 'loose' : T <= st.sweetHi ? 'sweet' : T <= 1 ? 'red' : 'over'; }
  private settle(dt: number) {
    const s = this.state, l = s.line, st = this.st, T = l.tension, r = this.run, broken = s.phase === 'broken';
    const z = this.zoneOf(T); if (z !== l.zone && (this.zoneOf(T - 0.012) === z && this.zoneOf(T + 0.012) === z || Math.abs(T - 0.5) > 0.8)) { const from = l.zone; l.zone = z; this.emit({ k: 'zone', from, to: z }); this.ctxs.fire1('zone', { from, to: z }); }
    const q = l.zone, burrow = this.b.stuck; if (s.fish.open) s.fish.open = Math.max(0, s.fish.open - dt);
    // 弦韧
    if (q === 'red' && !this.prot && !broken) { this.hurt(3 * st.redCost * dt, 'red'); this.redT += dt; if (s.quality > 0) s.quality = Math.max(0, s.quality - 0.9 * dt); } else this.redT = q === 'over' ? this.redT + dt : 0;
    if (T > 1 && !this.prot && !broken) this.hurt(22 * (1 + (T - 1) * 4) * dt, 'over');
    if (l.heat > 0.15) this.hurt(3 * l.heat * (1 - st.resHeat) * dt, 'env', ['heat']);
    this.sweetT = q === 'sweet' ? this.sweetT + dt : 0; if (broken) this.regen(REGEN.broken * dt); else if (this.sweetT > 3 && s.t > this.woundT) this.regen(REGEN.sweet * dt);
    if (this.hurtAcc > 0 && (this.hurtT += dt) > 0.4) this.flushHurt();
    // 脱钩
    if (r && r.h.safe && r.m.phase !== 'end') this.safeT = 0.4; else this.safeT = Math.max(0, this.safeT - dt);
    if (q === 'slack' && !broken) { this.slackT += dt; if (this.slackT > 0.6 && this.safeT <= 0 && !this.prot && this.ai.grace <= 0) this.unhook((14 / st.hook) * dt); } else { this.slackT = 0; if (q === 'loose' || q === 'sweet' || broken) l.hook = Math.max(0, l.hook - 4 * dt); }
    // 精力
    if (this.stun <= 0) {
      let k = 0; if (broken) k = s.broken?.spent ? 0 : this.inp.reel || T >= SLACK ? 1 : 0; else { const c = clamp((CLOSE.far - l.dist) / (CLOSE.far - CLOSE.near)); k = q === 'loose' ? (this.frozen() ? 1 : 0.35 + (this.inp.reel ? CLOSE.held : CLOSE.loose) * c) : q === 'slack' ? 0 : (q === 'sweet' ? 1 : st.redMul) * (1 + CLOSE.sweet * c); } // 冻住的鱼不挣扎，弦自然松；不松到底就照样磨得动
      if (!broken && k) { const side = this.b.lat > 0.3 ? 1 : this.b.lat < -0.3 ? -1 : 0, d = this.inp.lean[0] * side; if (d <= -0.35) k *= 1.3; else if (d >= 0.35) k *= 0.8; }
      if (!broken && (s.fish.open ?? 0) > 0) k *= OPEN.mul; if (burrow) k *= 0.3; if (k) this.wear(k * dt, q);
    }
    if ((this.drainT += dt) >= 0.5) { if (this.drainAcc > 0) this.emit({ k: 'dmg', v: this.drainAcc, src: 'drain' }); this.drainAcc = 0; this.drainT = 0; }
    this.gainJin((q === 'sweet' ? JIN.sweet : q === 'red' || q === 'over' ? JIN.red : q === 'loose' ? JIN.loose : 0) * dt * (this.stun > 0 ? 0 : 1));
    // 斗志
    const f = s.fish; if (!s.broken?.spent && !this.setup.modules?.some((m) => m.exhausted)) { const p = f.stamina / f.staminaMax, n = f.stages; while (f.stage < n && p <= 1 - f.stage / n) enterStage(this, (f.stage + 1) as 1 | 2 | 3); }
  }
  /** 一步的终点统一处理破势、力竭、断线，避免钩子里重入 */
  private pend() {
    const s = this.state; if (s.phase === 'done') return;
    if (this.snapPend) { this.snapPend = false; if (s.line.hp <= 0) { if (this.snaps < 2 && this.ctxs.snap()) { this.snaps++; s.line.hp = Math.max(1, s.line.hp); this.fx('spirit.shield', 1); } else { this.end('snapped'); return; } } }
    if (s.line.hook >= 100 && (s.phase === 'fight' || s.phase === 'landing')) { this.end('unhooked'); return; }
    if (s.fish.stamina <= 0 && (s.phase === 'fight' || s.phase === 'broken') && !s.broken?.spent) this.spent();
    if (this.breakPend) { this.breakPend = false; if (s.fish.posture <= 0) this.startBreak(); }
  }

  // ───── 伤害与资源（ctx 也走这里） ─────
  private readonly dInfo = { amount: 0, src: 'drain', tags: ['drain', 'sweet'], crit: false, inc: 0, more: 1 };
  private wear(v: number, z: string) {
    const d = this.dInfo; d.amount = v * this.pw * this.st.power; d.inc = 0; d.more = 1; d.crit = false; d.src = 'drain'; d.tags.length = 2; d.tags[0] = 'drain'; d.tags[1] = z; this.ctxs.mod('modDamage', d); this.drainAcc += this.take(d);
  }
  private take(d: DamageInfo): number {
    const s = this.state, f = s.fish; let v = d.amount * Math.max(0, 1 + d.inc) * d.more; if (d.crit) v *= this.st.critDmg; if (s.phase === 'broken') v *= this.st.breakDmg;
    if (this.frozen()) v *= 1 + STATUS.freeze.k.vuln! * this.st.status; if (this.markK > 1) { v *= this.markK; this.markUsed = true; } if (!(v > 0) || !Number.isFinite(v)) return 0;
    const was = f.stamina; f.stamina = Math.max(0, f.stamina - v); this.rs.damageBySrc[d.src] = (this.rs.damageBySrc[d.src] ?? 0) + (was - f.stamina); return v;
  }
  markK = 1; markUsed = false;
  damage(v: number, src: string, opt?: { tags?: string[]; crit?: boolean | 'roll'; raw?: boolean }): number {
    const s = this.state; if (this.ctxs.inMod || !(v > 0) || !Number.isFinite(v) || s.broken?.spent || (s.phase !== 'fight' && s.phase !== 'broken')) return 0;
    const dep = this.ctxs.depth, raw = !!opt?.raw, crit = dep >= 1 || raw ? false : opt?.crit === true || (opt?.crit === 'roll' && this.luck.chance(this.st.crit));
    const d: DamageInfo = { amount: v * this.pw * (raw ? 1 : this.st.power), src, tags: opt?.tags ?? [], crit, inc: 0, more: 1 }; if (!raw) this.ctxs.mod('modDamage', d);
    const x = this.take(d); if (x <= 0) return 0; this.emit(opt?.tags ? { k: 'dmg', v: x, crit: d.crit, src, tags: opt.tags } : { k: 'dmg', v: x, crit: d.crit, src }); if (d.crit) this.ctxs.fire1('crit', d); return x;
  }
  posture(v: number, src: string): number {
    const s = this.state, f = s.fish; if (this.ctxs.inMod || !(v > 0) || s.phase !== 'fight' || f.posture <= 0) return 0;
    let x = v * this.st.posture; if (src === 'strike') x *= this.st.strike; for (const q of f.statuses) if (q.id === 'fear') x *= 1 + STATUS.fear.k.posture! * q.stacks * this.st.status; if (f.stamina < f.staminaMax * 0.2) x *= 1.5;
    x = Math.min(x, f.posture); f.posture -= x; this.rs.postureBySrc[src] = (this.rs.postureBySrc[src] ?? 0) + x; if (x >= 0.5) this.emit({ k: 'posture', v: x }); if (f.posture <= 0) this.breakPend = true; return x;
  }
  private readonly hInfo: HurtInfo = { amount: 0, src: 'over', tags: NONE };
  hurt(v: number, src: HurtSrc, tags: string[] = NONE) {
    const s = this.state, l = s.line; if (this.ctxs.inMod || !(v > 0) || !Number.isFinite(v) || s.phase === 'done') return; if (this.grip && src === 'miss') { const lead = l.hp / l.hpMax - s.fish.stamina / s.fish.staminaMax; v = Math.min(l.hpMax * 0.4, v * clamp(1 + (lead < 0 ? this.grip / Math.max(1, this.rush) : this.grip) * lead, 0.25, 3)); } // 封顶四成：领先再多，一下也打不死。急性子的鱼（rush 大）落后时也不大留手
    const cont = src === 'over' || src === 'red' || (src === 'env' && v < 1), d: HurtInfo = cont ? this.hInfo : { amount: 0, src, tags }; d.amount = v; d.src = src; d.tags = tags; this.ctxs.mod('modHurt', d);
    if (src === 'cost' || src === 'debt') d.amount = Math.max(d.amount, v); else if (!cont) d.amount = guardHit(this, d.amount);
    if (!(d.amount > 0)) return; l.hp -= d.amount; this.rs.minLineHp = Math.max(0, Math.min(this.rs.minLineHp, l.hp));
    if (cont) { this.hurtAcc += d.amount; this.hurtSrc = src; } else { this.emit({ k: 'hurt', v: d.amount, src }); this.vibK = Math.min(1, this.vibK + 0.4); }
    if (!this.wasLow && l.hp < l.hpMax * 0.3) { this.wasLow = true; this.ctxs.fire0('low'); } if (l.hp <= 0) { l.hp = 0; this.snapPend = true; }
  }
  private flushHurt() { this.emit({ k: 'hurt', v: this.hurtAcc, src: this.hurtSrc }); this.hurtAcc = 0; this.hurtT = 0; }
  /** 七级往上的鱼不陪一根筋的人耗：连着失手，从第三下起一下比一下重，回弦也按同样的倍数打折，最多四倍 */
  get nag() { return this.state.fish.inst.tier >= 7 ? 1 + 0.4 * clamp(this.slips - 2, 0, 7.5) : 1; }
  /** 你越领先，它越急：出招的间隔、规矩的时窗一起收紧（最多收到一半），线也越难养回来。只加重失手管不住不常失手的流派——一场就错一两回，每回封顶四成，两回之间早已回满，怎么也断不了。落后时照常。Legends 用，0 不管 */ rush = 0;
  private get ahead() { const l = this.state.line, f = this.state.fish; return this.rush ? this.rush * Math.max(0, l.hp / l.hpMax - f.stamina / f.staminaMax) : 0; }
  get hurry() { return Math.max(0.5, 1 - this.ahead); } private get mendK() { return Math.max(0.1, 1 - 1.5 * this.ahead); }
  private regen(v: number) { const l = this.state.line; l.hp = Math.min(l.hpMax, l.hp + (v * this.mendK) / this.nag); }
  heal(v: number, src = 'heal', full = false) {
    const s = this.state, l = s.line; if (this.ctxs.inMod || !(v > 0) || !Number.isFinite(v)) return; const hs = this.heals; while (hs.length && hs[0]![0] < s.t - 10) hs.shift(); let got = 0; for (const h of hs) got += h[1];
    const top = full ? v : Math.min(v, Math.max(0, 14 - got)), x = ((top + (v - top) * 0.3) * (full ? 1 : this.mendK)) / (full ? 1 : this.nag); if (!full) hs.push([s.t, v]); const was = l.hp; l.hp = Math.min(l.hpMax, l.hp + x); if (l.hp > was) { this.rs.healBySrc[src] = (this.rs.healBySrc[src] ?? 0) + l.hp - was; this.emit({ k: 'heal', v: l.hp - was }); }
  }
  gainJin(v: number) { const s = this.state; if (Number.isFinite(v)) s.jin = clamp(s.jin + (v > 0 ? v * this.st.jinGain : v), 0, s.jinMax); }
  unhook(v: number) { const l = this.state.line; if (Number.isFinite(v)) l.hook = clamp(l.hook + v, 0, 100); }
  addQuality(v: number) { const s = this.state; if (Number.isFinite(v)) s.quality = clamp(s.quality + (v > 0 ? v * this.st.quality * this.qGain : v), 0, 100); }
  frozen() { for (const x of this.state.fish.statuses) if (x.id === 'freeze') return true; return false; }
  time(scale: number, dur: number) { if (!(dur > 0) || !Number.isFinite(scale)) return; this.slows.push({ scale: clamp(scale, 0.05, 1), left: Math.min(dur, 4) }); }
  after(sec: number, f: () => void) { if (this.timers.length < 256) this.timers.push({ at: this.state.t + Math.max(0, fin(sec)), f }); }
  private runTimers() { const a = this.timers, t = this.state.t; for (let i = 0; i < a.length; i++) if (a[i]!.at <= t) { const q = a[i]!; a.splice(i--, 1); q.f(); if (this.state.phase === 'done') return; } }
  fx(id: string, v?: number, at?: { x: number; y: number; z: number }) { const e: FightEvent = { k: 'fx', id }; if (v !== undefined) e.v = v; if (at) { e.x = at.x; e.y = at.y; e.z = at.z; } this.emit(e); }
  note(n: Note) { listen.push(this, n); }

  // ───── 属性与 buff ─────
  private fold(): Stats {
    const L = this.loadout, list: { m: StatMods; n?: number }[] = L.mods.map((m) => ({ m })); for (const b of this.state?.buffs ?? []) if (b.mods) list.push({ m: b.mods, n: b.stacks });
    return foldStats(L.mods.length ? BASE_STATS : L.stats, list, L.uncapped);
  }
  refresh() {
    this.dirty = false; const st = (this.st = this.fold()), s = this.state, l = s.line, g = this.chainMul(st), m = Math.max(1, st.lineHp * this.hpScale * g); if (m !== l.hpMax) { l.hp = m > l.hpMax ? l.hp + (l.hpMax ? m - l.hpMax : 0) : Math.min(l.hp, m); l.hpMax = m; }
    s.jinMax = st.jinMax; s.jin = Math.min(s.jin, s.jinMax); l.max = Math.max(st.lineLen, Math.min(l.max, l.out)); this.qMul = this.setup.hints === 'none' ? 1.15 : 1;
  }
  private chainMul(st: Stats) { return Math.max(0.3, 1 - 0.08 * this.state.chain.n * (1 - st.chainGuard)); }
  modTension(t: number) { return this.ctxs.modTension(t); }
  addBuff(id: string, name: string, dur: number, o: { mods?: StatMods; stacks?: number; max?: number; bad?: boolean; icon?: string } = {}) {
    if (!(dur > 0)) return; const bs = this.state.buffs, n = o.stacks ?? 1; let b: BuffInst | undefined; for (const x of bs) if (x.id === id) b = x;
    if (b) { b.max = Math.max(b.max, o.max ?? 1); b.stacks = Math.min(b.max, b.stacks + n); b.t = 0; b.dur = dur; if (o.mods) b.mods = o.mods; }
    else { const max = Math.max(1, o.max ?? n); b = { id, name, stacks: Math.min(max, n), max, t: 0, dur }; if (o.mods) b.mods = o.mods; if (o.bad) b.bad = true; if (o.icon) b.icon = o.icon; bs.push(b); this.emit({ k: 'buff', id, on: true }); }
    if (b.mods) this.dirty = true;
  }
  unbuff(id: string) { const a = this.state.buffs; for (let i = 0; i < a.length; i++) if (a[i]!.id === id) { const b = a[i]!; a.splice(i, 1); if (b.mods) this.dirty = true; if (id === 'weed') this.weedT = 0; if (id === 'burrowed') this.ai.burrow = 0; if (id === 'numb') this.numb = 0; this.emit({ k: 'buff', id, on: false }); return; } }
  hasBuff(id: string) { for (const b of this.state.buffs) if (b.id === id) return b.stacks; return 0; }
  ail(id: string) {
    const a = AILMENTS[id]; if (!a) return; const st = this.st, res = id === 'heat' ? st.resHeat : id === 'ice' ? st.resCold : id === 'numb' ? st.resShock : 0, dur = a.dur * (1 - res);
    this.addBuff(id, a.name, dur, a.mods ? { bad: true, mods: a.mods } : { bad: true }); if (id === 'numb') this.numb = dur; if (id === 'weed') this.weedT = a.k!.tension!; if (id === 'burrowed') this.ai.burrow = a.k!.strikes!;
  }
  cleanse() { for (let i = this.state.buffs.length - 1; i >= 0; i--) { const b = this.state.buffs[i]!; if (b.bad) this.unbuff(b.id); } }

  // ───── FightSimApi ─────
  emit(e: FightEvent) { if (this.ev.length > 1200) this.ev.splice(0, 600); this.ev.push(e); const ms = this.setup.modules; if (ms && this.evDepth < 3) { this.evDepth++; for (const m of ms) m.event?.(this, e); this.evDepth--; } }
  private evDepth = 0;
  drain(): FightEvent[] { const e = this.ev; this.ev = []; return e; }
  startMove(id: MoveId, p?: Record<string, number>): boolean { return this.state.phase === 'fight' && !this.run && beginMove(this, id, p); }
  counter(g: Grade, via: Parameters<typeof resolve>[3]) { if (this.run && this.run.m.phase !== 'end') resolve(this, this.run, g, via); }
  /** 模块直接搬动了鱼：位置以它为准，速度取差分，张力仍按 pull 与收放起落 */
  private kinematic(px: number, py: number, pz: number, dt: number) {
    const f = this.state.fish, b = this.b, tx = f.x, ty = f.y, tz = f.z, lr = this.inp.give ? -0.22 : this.inp.reel ? 0.26 * Math.min(1.6, this.st.reel) * this.inp.amt : 0;
    f.x = px; f.y = py; f.z = pz; b.cmd = clamp(b.pull * this.force + lr, 0.02, 1.4); b.kx = b.kz = 0; const vx = (tx - px) / dt, vy = (ty - py) / dt, vz = (tz - pz) / dt; f.vx = f.vz = f.vy = 0; const yaw = f.yaw, lo = this.lo, hi = this.hi; b.air = true; b.grav = 0;
    physics(this, dt); this.lo = lo; this.hi = hi; f.x = tx; f.y = ty; f.z = tz; f.vx = clamp(vx, -400, 400); f.vy = clamp(vy, -400, 400); f.vz = clamp(vz, -400, 400); f.yaw = yaw; this.dh = Math.hypot(tx - this.state.boat.x, tz - this.state.boat.z); this.state.line.dist = Math.hypot(this.dh, ty - 1.5);
  }
  end(outcome: Outcome) {
    const s = this.state; if (s.phase === 'done') return; if (this.hurtAcc > 0) this.flushHurt(); this.lastPhase = s.phase; s.phase = 'done'; s.outcome = outcome; s.timeScale = 1; delete s.move; this.run = null;
    this.emit({ k: 'end', outcome }); this.over = this.compile(outcome);
  }
  result(): FightResult { return this.over ?? this.compile(this.state.outcome ?? 'fled'); }
  private compile(outcome: Outcome): FightResult {
    const s = this.state, r = this.rs, won = outcome === 'landed' || outcome === 'released', res: Record<string, number> = {}; for (const x of s.resources) res[x.id] = x.v;
    const links = [...s.chain.links], beaten = !this.stolen && (won || this.lastPhase === 'baiting'); if (beaten) links.push({ inst: s.fish.inst, quality: this.quality() });
    const o: FightResult = { ...r, outcome, time: s.t - this.t0, links, quality: this.quality(), phase: s.giant?.phase ?? s.fish.stage, end: { hp: Math.max(0, s.line.hp), hpMax: s.line.hpMax, jin: s.jin, res, store: this.ctxs.stores() } };
    if (!won && s.fish.hooked && !beaten && !this.stolen) o.lost = s.fish.inst; if (this.setup.taught) o.taught = [...this.setup.taught]; return o;
  }
  private lastPhase: FightState['phase'] = 'bite';
  quality() { return clamp(this.state.quality * this.qMul, 0, 100); }
}

export const landDist = (f: FishBody) => 5 + Math.min(12, f.inst.len * 0.6);
function buffStep(S: Sim, dt: number) {
  const a = S.state.buffs; for (let i = a.length - 1; i >= 0; i--) { const b = a[i]!; if ((b.t += dt) >= b.dur) S.unbuff(b.id); else if (b.id === 'heat') S.hurt(AILMENTS.heat!.k!.hps! * dt * (1 - S.st.resHeat), 'env', ['heat']); }
  const l = S.state.line, d = 0.2 * dt; l.heat = Math.max(0, l.heat - d); l.ice = Math.max(0, l.ice - d); l.shock = Math.max(0, l.shock - 0.5 * dt); if (l.shock >= 1) { l.shock = 0.3; S.ail('numb'); }
}
