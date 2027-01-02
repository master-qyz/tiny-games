// 船、人、绳子。船与人借上一个样片的船员（ride/crew.ts）：每帧把这里的状态翻成它认的那几个字段。绳子在 hull-rope.ts，船掀起来的水在 hull-water.ts。只读规则。
// 脚下是什么、几岁、在干什么，照分镜机的 show 来（只读）：动次的船、老爸的旧木船、站在石头上；不钓鱼的架势在 hull-act.ts；换了装备船上长什么样在 hull-gear.ts；阿浪的身子在 who/hero.ts。
// 每帧分两下叫：place 在鱼之前（先定船），man 在鱼之后（要知道鱼嘴在哪、手里举的是哪条）。
import * as THREE from 'three';
import { clamp, damp, dampAngle, lerp, smooth, wrapPi } from '../src/core/math';
import type { Stage } from '../src/game/stage';
import type { FrameInfo } from '../src/render/engine';
import type { AirState, FishState as Prey, RideState } from '../ride/api';
import { Crew } from '../ride/crew';
import { AQUA, GOLD, KEEP, P, WHITE, rnd, row, rr, type Vee, type Veil } from '../ride/splash';
import type { SeaEvent, SeaState } from './api';
import { Aim } from './aim';
import type { FishesView } from './fishes';
import { Dabs, Float } from './float';
import { Mime, type Ask } from './hull-act';
import { Fittings } from './hull-gear';
import { VIOLET, type Fx } from './fx';
import { RopeView } from './hull-rope';
import { HullWater } from './hull-water';
import { FACE } from './map';
import { LEN, REEL, SEA_ROD } from './rod';
import { G as RULE } from './spec';
import type { Game } from './story/game';
import type { Actor, Thing } from './story/types';
import { swellAt } from './swell';
import { Held } from './who/bits';
import { Hero } from './who/hero';
import type { Puppet } from './who/puppet';

const V = new THREE.Vector3(), E = new THREE.Euler(0, 0, 0, 'YXZ'), W = row(), /** 规则里被撞一下转 5.2 弧度，画面上转整一圈 */ WHOLE = (2 * Math.PI) / 5.2;
/** 船员认的那份状态。用不着的字段摆着不动 */
const blank = (): RideState => ({
  t: 0, phase: 'cruise', pt: 0, boat: { x: 0, z: 0, yaw: 0, vx: 0, vz: 0, speed: 0, lean: 0, hop: 0, vy: 0, spin: 0, stun: 0, surge: 0, drift: 0 }, fish: null, line: { mode: 'none', tension: 0, heat: 0, tips: 0, k: 0 }, air: null,
  cast: { k: 0, x: 0, z: 0, lock: -1, aim: -1, fly: 0 }, shades: [{ id: 'sardine', x: 0, z: 0, yaw: 0, r: 1, k: 1 }], ref: FACE.yaw, charge: 0, chain: 1, wake: null, swing: false, want: { steer: null, hold: true, whip: false }, skill: { swim: 0, cut: 0, run: 0, leap: 0, charge: 0, dive: 0 },
  calm: 0, calm0: 0, rollers: [], slow: 1, caught: null, tally: { fish: 0, score: 0, high: 0, chain: 0, best: { sardine: 0, mahi: 0, mako: 0, whaleshark: 0 }, streak: 0, full: 0, snatch: 0 },
});

/** 线割开的那道水 */
const CUT = { white: 1, step: 0.03, mist: true };
const fight = (s: SeaState) => !!s.hooked && s.rope.tail === 'fish';
/** 竿弯到 x 步要多大力，翻成人那边「甩」的刻度（rider.ts：F = 13·whip）；带正负号：正的是竿梢落在后头（往身后弯），负的往前弯 */
const whipOf = (x: number) => (Math.sign(x) * (0.13 * Math.exp(5.05 * Math.min(1.04, Math.abs(x))) - 0.13)) / 13;
/** 挑鱼那一竿举到哪：一把抽到身后，兜住，鱼过了最高点就把竿插回架上，腾出两手来接 [秒, 仰角] */
const HOIST = [[0, 0], [0.09, 2.3], [0.22, 2.6], [0.6, 2.2], [1.2, 1.7]] as const;
/** 甩竿：往身后引（蓄得浅、蓄满）、抽到前头，各部位在哪。rp ry 竿的仰角与偏向；sp hp 胸口、骨盆后仰；sy hyaw 上身、骨盆往后拧；g* 握把；l* 左手；back 胯往后让 */
const BACK0 = { rp: 1.86, ry: -0.1, sp: 0.1, hp: 0.04, sy: -0.32, hyaw: -0.45, kp: 0.02, gx: 0.26, gy: 0.06, gz: 0, lx: -0.2, ly: 0.12, lz: -0.44, back: 0.06 }, BACK1: Swing = { rp: 2.62, ry: -0.2, sp: 0.42, hp: 0.2, sy: -0.95, hyaw: -0.8, kp: 0.1, gx: 0.3, gy: 0.2, gz: 0.12, lx: -0.12, ly: 0.24, lz: -0.5, back: 0.24 }, FORE: Swing = { rp: 0.3, ry: 0.02, sp: -0.46, hp: -0.22, sy: 0.45, hyaw: -0.05, kp: 0.2, gx: 0.1, gy: -0.06, gz: -0.5, lx: -0.48, ly: 0.06, lz: 0.22, back: -0.2 };
type Swing = typeof BACK0; const PARTS = ['rp', 'ry', 'sp', 'hp', 'sy', 'hyaw', 'kp', 'gx', 'gy', 'gz', 'lx', 'ly', 'lz'] as const;

export class HullView {
  /** 举着鱼的两手正中（世界坐标），holdK 为举起来的程度 0..1 */ readonly hold = new THREE.Vector3(); holdK = 0;
  /** 漂；瞄准时的记号；两样一起画的那把小片 */ readonly float: Float; readonly aimer: Aim; private dabs: Dabs;
  readonly crew: Crew; readonly rope: RopeView; private water: HullWater; private r = blank(); private prey = { id: 'mahi', x: 0, y: 0, z: 0 } as Prey; private sky: AirState = { t: 0, dur: 1, h: 0, lx: 0, lz: 0, off: 0, r: 0, bounce: 0, power: 1, full: true, steal: null, over: false };
  /** 两手离船心多远 */ private grip = new THREE.Vector3(); /** 刚咬上、刚甩出饵、刚断线各过了多久 */ private bit = 9; private cast = 9; private lost = 9; private jerk = 0; private trail = 0; private s: SeaState | null = null; private tail: THREE.Vector3 | null = null; private mist = 0; /** 上回绷直崩水是什么时候 */ private shed = -9; private wasSpin = 0; private turned = 0; private carry = 0; private pull = 0; private aim = new THREE.Vector3(0, -1, 0); /** 鱼在船底下几成；人朝哪边探身；入水处隔多久一圈涟漪；轮子上的水雾 */ private deep = 0; private lean = 0; private drop = 0; private fizz = 0; /** 被从船底顶飞过了多久（负的为没有）、往哪边滚 */ private fling = -1; private roll = 1;
  /** 硬拽着几成、任它往外拖几成、一下一下往回泵几成；泵到哪一步、这会儿竿抬起几成；绳上崩的火星；竿子回弹（一根弹簧）；上一刻按没按着、绷到几成 */ private mad = 0; private out = 0; private gold = 0; private beat = 0; private up = 0; private ember = 0; private reb = { x: 0, v: 0 }; private held = false; private taut = 0; /** 竿弯到哪一步，一根弹簧 */ private rod = { x: 0, v: 0 }; /** 人盯着的方位 */ private yawP = 0; private chase = false; /** 躲着石柱，竿至少竖多高 */ private dodge = 0;
  /** 甩竿的架势摆出来几成、蓄到几成、真甩出去了没有；竿梢甩来甩去（一根弹簧，正的落在后头）；提鱼提了多久（负的为没有）、提之前竿多高；刺中、绷直那一下竿还压着几成；它朝船猛窜着 */ private pose = 0; private full = 0; private shot = false; private lash = { x: 0, v: 0 }; private lift = -1; private lift0 = 1; private strike = 0; private rush = false; /** 真使着几成劲；背着鱼开、和它对着拽几成；朝它开、线是松的几成 */ private work = 0; private back = 0; private chase0 = 0; /** 被它挣脱、往后一个趔趄过了多久 */ private trip = 9; /** 猛拽那一把过了多久 */ private wrenched = 9; /** 飞天一拽：竿正一路往上抡、兜住了几成；浪脊上的亮边 */ private soarK = 0; private crestT = 0; /** 磨掉它一截时，竿梢往下一点还剩几成 */ private nod = 0; private dig = 0; /** 船晃：往哪边低下去（世界坐标，弧度），一根弹簧 */ private rock = { x: 0, z: 0, vx: 0, vz: 0 }; /** 线换了一头：还差多少没顺过去；上一刻线的那头在哪；切水的钟 */ private slip = new THREE.Vector3(); private end = new THREE.Vector3(); private tied = ''; private cutT = 0; private cutN = 0; /** 饵落水多久了、开始蓄力多久了 */ private landed = 9; private dipT = 9;
  /** 谁占上风：被它拖着走几成、背着它使足了油门却走不动几成、这条鱼的力气该放大几倍；一窜一窜走到哪一步、这一刻窜出去几成、朝哪边 */ private drag = 0; private stall = 0; private force = 1; private hopT = 0; private lurch = 0; private pullX = 0; private pullZ = 0;
  /** 竿往哪边压（左为正，一根弹簧，它换边那一下会被甩过去）；侧着拽得有多管用 */ private side = { x: 0, v: 0 }; private edge = 0; /** 轮子转多快（弧度每秒，正的是收）、转到哪；一秒收放几米；冲刺用光力气多久了 */ private spinV = 0; private crank = 0; private lenV = 0; private len0 = 0; private puff = 9;
  /** 阿浪这个人；船上会换的东西 */ readonly hero: Hero; readonly gear: Fittings; private mime = new Mime(); private ask: Ask = { act: '', age: 0, k: 0, talk: 0, kid: false, rod: true, rack: true, hold: false };
  /** 人坐在别的东西上时（show.actors.hero.on 写着哪样），问它这会儿在哪：接 Things.frame */ seat: ((on: Thing) => THREE.Matrix4) | null = null;
  /** 从 show 里读出来的：脚下是什么、五岁吗、分镜机要他摆什么架势（不用就是空）、人在不在自己船上、竿在不在手里、漂还在不在、这一帧是不是硬切过来的 */
  private hull: 'skiff' | 'oldboat' | 'none' = 'skiff'; private small = false; private who: Actor | null = null; private away = false; private armed = true; private bobless = false; private cut = false; private reelK = -1; /** 大马达刚装上，船身还在抖几成 */ private rev = 0; private clk = 0; private foot = new THREE.Vector3();
  constructor(private st: Stage, private g: Game, private fx: Fx) {
    const H = (this.hero = new Hero(st)); this.gear = new Fittings(st); this.carried = new Held(st); this.hands = { ok: true, root: st.boat.object, palmFrame: (s, o) => H.palmFrame(s, o), palmAt: (s, o) => H.palmAt(s, o) };
    this.crew = new Crew(st); const w = (this.crew as unknown as { water: { veil: Veil; vee: Vee; frame: HullWater['frame'] } }).water; this.water = new HullWater(st, fx, w.veil, w.vee); w.frame = (s, f, hang, spin) => this.water.frame(s, f, hang, spin);
    this.rope = new RopeView(st); this.dabs = new Dabs(st); this.float = new Float(st, fx, this.dabs); this.aimer = new Aim(st, this.dabs); st.engine.addPre(-900, (f) => { this.hero.kid.pose(this.hero); this.carryOn(); if (this.s && this.tail) this.strings(this.s, f, this.tail); }); // 等船、人、竿都摆好了，竿尖才是这一帧的
  }
  reset() { this.mime.reset(); this.rev = 0; this.rope.reset(); this.water.reset(); this.bit = this.cast = this.lost = 9; this.holdK = 0; this.shed = this.ground = -9; this.wasSpin = this.turned = this.carry = this.pull = this.deep = this.mad = this.out = this.gold = this.reb.x = this.reb.v = this.taut = this.rod.x = this.rod.v = this.pose = this.full = this.lash.x = this.lash.v = this.strike = this.rock.x = this.rock.z = this.rock.vx = this.rock.vz = 0; this.lift = -1; this.work = this.back = this.chase0 = this.nod = 0; this.trip = this.wrenched = 9; this.soarK = 0; this.drag = this.stall = this.lurch = this.hopT = this.side.x = this.side.v = this.edge = this.spinV = this.lenV = 0; this.puff = 9; this.rope.bead = 0; this.shot = this.rush = false; this.tied = ''; this.slip.set(0, 0, 0); this.float.reset(); this.aimer.reset(); this.held = false; this.fling = -1; Object.assign(this.crew.tumble, { roll: 0, pitch: 0, hold: 0 }); this.r.phase = 'cruise'; this.r.pt = 0; }

  /** 竿尖这一帧定下来以后：漂、记号、线。线的另一头在漂上，咬上了才到鱼嘴 */
  private strings(s: SeaState, f: FrameInfo, mouth: THREE.Vector3) {
    const R = this.rope, F = this.float, tip = this.st.tip, bait = s.rope.tail === 'bait', dt = f.dt; this.dabs.begin(); this.aimer.place(s, f); F.place(s, f, tip, !s.held && this.lost > 1.1 && this.armed && !this.bobless); R.bare = !this.armed; R.stub = this.armed && this.bobless && !s.held && this.lost > 1.1; this.dabs.flush(); R.hang = F.hung ? F.knot : null; R.aloft = this.fling >= 0; R.sag = this.lift < 0 ? -1 : this.air(s);
    const key = bait ? 'bait' : s.rope.tail, to = bait ? F.knot : mouth; if (key !== this.tied) { if (this.tied === 'bait' && key !== 'none') this.slip.copy(this.end).sub(to); else this.slip.set(0, 0, 0); this.tied = key; } this.slip.multiplyScalar(Math.exp((-18 * dt) / Math.max(0.05, s.slow))); this.end.copy(to).add(this.slip); R.frame(s, f, this.end); this.slice(s, dt);
    // 竿抽过去那一下，竿梢扫出一片水
    if ((this.shot && this.cast < 0.15) || (this.lift >= 0 && this.lift < 0.16)) { const a = R.marks[3]!; W.ox = a.x; W.oy = a.y; W.oz = a.z; W.sx = tip.x - a.x; W.sy = tip.y - a.y; W.sz = tip.z - a.z; W.vx = s.boat.vx * 0.3; W.vy = 0; W.vz = s.boat.vz * 0.3; W.wx = W.wy = W.wz = 0; W.k = 0.5; this.fx.veil.add('竿', W, 0.15, { white: 0.5, g: 1.5, along: true }); }
  }
  /** 侧着带对了、它还在水底下：线扎进水的那一点，往竿压的那边一小撮一小撮翻水，夹着金点 */
  private gild(s: SeaState, dt: number) {
    const R = this.rope, q = s.hooked, k = q && q.mood === 'hooked' && R.sunk > 0.3 && R.dive < 0.2 && s.tug.good ? smooth(0.3, 0.7, this.edge) * R.straight : 0; if (k < 0.1 || dt <= 0 || (this.gildT += dt) < 0.05) return; this.gildT = 0; const e = this.end, b = s.boat, dx = e.x - b.x, dz = e.z - b.z, l = Math.hypot(dx, dz) || 1, sw = Math.sign(this.side.x) || 1, nx = (dz / l) * sw, nz = (-dx / l) * sw, y = this.st.seaAt(e.x, e.z);
    this.fx.spray.toss(e.x, e.z, 3, { R: 0.12, out: 2.4 * k, up: 2 + 2.2 * k, r: 0.1, y, dir: Math.atan2(nz, nx), arc: 1.1, long: 0.05 }); this.fx.pops.add({ x: e.x + nx * 0.2, y: y + 0.12, z: e.z + nz * 0.2, vx: nx * rr(1.5, 4), vy: rr(1.8, 4), vz: nz * rr(1.5, 4), g: 10, kind: P.spark, r0: rr(0.4, 0.8) * (0.7 + 0.4 * k), r1: 0.05, life: rr(0.3, 0.55), a: WHITE, b: GOLD, rot: rnd(), up: 1.2, free: true }); if (rnd() < 0.4) this.st.ocean.foam(e.x + nx * 0.3, e.z + nz * 0.3, 0.5, 0.45 * k);
  }
  private gildT = 0;
  /** 线贴着水面被扯开：从线碰上水的地方到鱼嘴，割出一道细细的白刃。它朝船猛窜时最凶，平时猛冲也有一点 */
  private slice(s: SeaState, dt: number) {
    this.gild(s, dt); const R = this.rope, q = s.hooked, g = R.skimG, side = 0.95 * smooth(0.25, 0.75, this.edge) * smooth(0.12, 0.35, s.tug.heat) * R.straight, k = !q || q.mood !== 'hooked' || g < 0 || R.dive > 0.2 || R.sunk > 0.3 ? 0 : this.rush ? 1 : Math.max(side, q.surge ? 0.75 * smooth(0.3, 0.8, s.tug.heat) * R.straight : 0); R.cut = damp(R.cut, k, 12, dt); if (k < 0.08 || dt <= 0) { if (this.cutN) { this.cutN = 0; this.fx.veil.cut('割'); } return; }
    const p = R.skim, b = s.boat, dx = this.end.x - p.x, dz = this.end.z - p.z, l = Math.hypot(dx, dz) || 1, sw = side > 0.2 ? Math.sign(this.side.x) || 1 : 1, nx = (dz / l) * sw, nz = (-dx / l) * sw; this.cutN = 1; /* 侧着拽：线往竿压的那边扫，水就往那边翻 */ W.ox = p.x; W.oy = p.y - 0.02; W.oz = p.z; W.sx = W.sz = 0; W.sy = 0.05; W.vx = q!.vx * 0.12; W.vz = q!.vz * 0.12; W.vy = 0.2; W.wx = nx * (0.5 + 1.6 * side); W.wz = nz * (0.5 + 1.6 * side); W.wy = 1.1 + 2.1 * k; W.k = 0.45 + 0.55 * k; this.fx.veil.add('割', W, 0.46, CUT);
    if ((this.cutT += dt) < 0.03) return; this.cutT = 0; for (let i = 0; i < (k > 0.8 ? 5 : 2); i++) { R.point(lerp(g, 1, rnd()), V); const y = this.st.seaAt(V.x, V.z), e = rnd() < 0.5 ? 1 : -1; this.fx.spray.toss(V.x, V.z, 2, { R: 0.05, out: 1.6 * k, up: 1.2 + 2.6 * k, r: 0.07 + 0.05 * k, y, vx: b.vx * 0.1, vz: b.vz * 0.1, dir: Math.atan2(nz * e, nx * e), arc: 0.9, long: 0.05 }); if (side > 0.3 || rnd() < 0.5) this.st.ocean.foam(V.x, V.z, 0.4 + 0.3 * k, (side > 0.3 ? 0.6 : 0.35) * k); if (side > 0.35 && s.tug.good && i < 2 && !s.tug.red) this.fx.pops.add({ x: V.x + nx * 0.15, y: y + 0.12, z: V.z + nz * 0.15, vx: nx * rr(1.5, 3.5), vy: rr(1.6, 3.4), vz: nz * rr(1.5, 3.5), g: 10, kind: P.spark, r0: rr(0.35, 0.7) * (0.7 + 0.5 * side), r1: 0.05, life: rr(0.3, 0.5), a: WHITE, b: GOLD, rot: rnd(), up: 1.2, free: true }); /* 侧着带对了：翻起来的水沫里夹着金点 */ }
  }
  /** 挑在半空那一程走了几成；到顶以后线松下来，多出来几米，跟着鱼一道往下落 */
  private air(s: SeaState) { const q = s.hooked, u = q && q.mood === 'flip' ? clamp(q.t / (q.dur || RULE.haul.lift)) : 1, d = this.end.distanceTo(this.st.tip); return u < 0.5 || q?.slip ? 0 : smooth(0.5, 0.72, u) * (0.9 + 0.3 * d); }
  /** 船被扯得往那边一晃：dx dz 往哪边低，v 多狠 */
  private jog(dx: number, dz: number, v: number) { const l = Math.hypot(dx, dz) || 1; this.rock.vx += (dx / l) * v; this.rock.vz += (dz / l) * v; }
  private sinks(v: number) { const c = this.crew as unknown as { sink: { v: number }; bob: { v: number } }; c.sink.v -= v; c.bob.v -= v * 1.4; }

  /** 此刻人在忙什么 */
  private act(s: SeaState): RideState['phase'] {
    const f = s.hooked, r = this.r; r.air = null; if (this.who) return 'cruise'; if (s.held) return 'caught'; if (s.rope.tail === 'skiff') return 'fight';
    if (f) { if (f.mood === 'flip') { r.air = this.sky; this.sky.t = f.t; this.sky.dur = this.lift >= 0 ? f.dur || RULE.haul.lift : f.t + Math.max(0, f.landT); return 'air'; } return this.bit < 0.7 ? 'hook' : 'fight'; }
    if (this.lost < 1.25 && s.rope.tail === 'none') return 'lost'; return 'cruise';
  }
  /** 能飞的那道浪：正对着船的一段浪脊翻着亮白的边，越近越亮，一路往上蹿水星子 */
  private ridge(s: SeaState, dt: number) {
    const c = s.crest; if (!c || dt <= 0 || (this.crestT += dt) < 0.035) return; this.crestT = 0; const k = smooth(RULE.soar.see, 0.6, c.t), ax = -Math.cos(c.yaw), az = Math.sin(c.yaw); for (let i = 0; i < 4; i++) { const o = rr(-9, 9), x = c.x + ax * o, z = c.z + az * o, y = this.st.seaAt(x, z); this.st.ocean.foam(x, z, 1 + 0.5 * k, 0.6 + 0.4 * k); if (i < 2) this.fx.pops.add({ x, y: y + 0.3, z, vx: rr(-1, 1), vy: rr(2, 4.5), vz: rr(-1, 1), g: 8, kind: P.spark, r0: rr(0.5, 1) * (0.7 + 0.6 * k), r1: 0.06, life: rr(0.35, 0.6), a: WHITE, b: AQUA, rot: rnd(), up: 1.5 }); }
  }
  /** 读一遍台子：脚下是什么、几岁、在干什么，线和轮换了没有 */
  private read(s: SeaState, dt: number) {
    this.clk += dt; this.rev *= Math.exp(-1.9 * dt); this.cut = false; const g = this.g, R = this.rope, st = this.st;
    const S = g.show, a = S.actors.hero ?? null, G = g.save.gear, was = this.hull, kid = this.small, off = this.away; for (const c of g.cues) if (c.k === 'cut') this.cut = true;
    this.hull = S.hull; this.small = S.age === 'kid'; this.who = a && a.act !== 'auto' ? a : null; this.away = !!this.who && this.who.on !== 'me'; const b = s.boat; if (was !== this.hull || kid !== this.small || off !== this.away || Math.hypot(st.pose.x - b.x, st.pose.z - b.z) > 7 && !this.away) { if (off !== this.away && this.who?.act !== 'hop' || kid !== this.small || was !== this.hull) this.cut = true; if (s.rope.tail === 'none') { R.reset(); this.float.reset(); } }
    // 竿什么时候不在手里：它自己在水上漂着、躺着；人在街上、码头上（那会儿没有海可钓）；小时候刚从水里爬上来
    const act = this.who?.act ?? '', ashore = this.away && (g.still || !g.sea.stand); this.armed = !S.props.rod && !ashore && !(this.small && act === 'look');
    // 漂什么时候没了：小时候那一下连钩子带漂都让它扯走；长大后那回线断了，鱼叼着漂跑了，换上粗线才又有
    this.bobless = this.small ? act === 'tumble' || this.hull === 'none' : g.has('断') && !G.line; R.fat = !!G.line; R.faint = this.hull === 'skiff'; R.small = this.small; R.fray = Math.min(1, (g.has('毛') ? 0.7 : 0) + 0.8 * s.rope.fray); if (G.reel !== this.reelK) { this.reelK = G.reel; st.boat.setGear({ rod: SEA_ROD, reel: REEL[G.reel ? 1 : 0], line: 'silk' }); }
    this.hero.kid.slipper = this.hull !== 'none' && !S.props.slipper; if (this.cut) (this.crew as unknown as { faced: boolean }).faced = false; // 硬切过来：脸直接就朝着该朝的地方，不当着人慢慢转
  }
  /** 船摆好以后再改一道：人站在石头上、街上，就把「船」挪到脚底下（船壳不画）；船让鱼掀起来，也是在这儿抬高、翻过来 */
  private plant(s: SeaState, dt: number) {
    const g = this.g, p = this.st.pose, b = s.boat, a = this.who; this.st.boat.hullOn = this.hull === 'skiff' && !this.away;
    if (this.away && a) {
      const M = a.on === 'world' ? null : this.seat?.(a.on as Thing), q = a.on === 'world' ? null : g.show.props[a.on as Thing]; p.pitch = p.roll = p.steer = p.speed = 0; p.yaw = a.yaw; V.set(a.x, a.y, a.z); if (M) { V.applyMatrix4(M); p.yaw += E.setFromRotationMatrix(M, 'YXZ').y; } else if (q) { const c = Math.cos(q.yaw), n = Math.sin(q.yaw); V.set(q.x + c * a.x + n * a.z, q.y + a.y, q.z - n * a.x + c * a.z); p.yaw += q.yaw; }
      if (a.act === 'hop' && a.k > 0) { const k = clamp(a.k), x = b.x - Math.sin(b.yaw) * 0.86, z = b.z - Math.cos(b.yaw) * 0.86; V.set(lerp(V.x, x, k), lerp(V.y, b.y + 0.35, k) + 5.2 * k * (1 - k), lerp(V.z, z, k)); } p.x = V.x; p.y = V.y; p.z = V.z;
    } else if (this.hull === 'none') { p.x = b.x; p.y = b.y; p.z = b.z; p.pitch = p.roll = 0; }
    else { const T = g.show.toss; p.y += T.y; p.pitch += T.pitch; p.roll += T.roll; if (this.rev > 0.01) { const k = this.rev; p.roll += 0.045 * k * Math.sin(this.clk * 47); p.pitch += 0.014 * k * Math.sin(this.clk * 61 + 1); p.y += 0.03 * k * Math.sin(this.clk * 53 + 2); } }
    this.gear.place(this.away ? 'none' : this.hull, g.save.gear, this.cut, dt); if (this.gear.fired) { this.rev = 1; (this.crew as unknown as { nose: { v: number } }).nose.v += 1.6; this.sinks(1.3); }
    this.hero.wear(this.small, this.armed, this.hull !== 'none' || this.away || !!g.sea.stand);
  }
  /** 手里拿着的鱼、串串：跟别的人用一套，只是手换成他的 */ private carried: Held; private hands: { ok: true; root: THREE.Object3D; palmFrame: Hero['palmFrame']; palmAt: Hero['palmAt'] };
  private carryOn() { const a = this.who; if (!a?.hold) { this.carried.hide(); return; } this.hands.root = this.st.boat.object; this.carried.step(this.hands as unknown as Puppet, a, 1, true); }
  /** 收尾：缩到他的个头、挪到脚下真站着的地方，再盖上分镜机要的架势 */
  private settle(dt: number) {
    const st = this.st, a = st.angler, G = a.rig!, w = this.who, p = st.pose, none = this.hull === 'none' || this.away, y = none ? -0.35 : this.hull === 'oldboat' ? 0.045 : 0, z = none ? 0.86 : this.hull === 'oldboat' ? -0.62 : 0; if (this.small) this.hero.kid.shrink(G); // 船员只认动次那条船：人站在前甲板正中。老船站的是船头那块小平板；没有船就站在原点
    if (none || this.hull !== 'skiff') { G.p.st = 0; if (this.armed) G.p.rw = 0; } for (const v of [G.hip, G.footL, G.footR, G.handL] as const) { v.y += y; v.z += z; }
    let ask: Ask | null = null, turn = 0; if (w) { ask = this.ask; ask.act = w.act; ask.age = w.age; ask.k = w.k; ask.talk = w.talk; ask.kid = this.small; ask.rod = this.armed; ask.rack = this.hull === 'skiff' && !this.away; ask.hold = !!w.hold; if (this.away) this.foot.set(0, 0, 0); else { this.foot.set(w.x, w.y, w.z); turn = w.yaw; } a.face = p.yaw + turn; if (w.look) G.look.set(w.look[0], w.look[1], w.look[2]); else G.look.set(p.x - Math.sin(a.face) * 20, p.y + 1, p.z - Math.cos(a.face) * 20); }
    this.mime.run(G, ask, this.foot, turn, this.cut, dt, this.hero.kid); if (none) KEEP[1]!.set(p.x, p.y, p.z, 0.4);
  }
  /** 船的姿态：随浪、侧倾、飞起来、被撞得打转 */
  place(f: FrameInfo) {
    const s = this.g.sea.s; this.read(s, f.dt); this.rope.dry = this.hull === 'none' || this.away; this.water.dry = this.rope.dry || this.g.show.toss.y > 0.4; this.ridge(s, f.dt);
    const b = s.boat, r = this.r, o = r.boat, dt = f.dt, sp = Math.hypot(b.vx, b.vz), rope = s.rope; this.bit += dt; this.cast += dt; this.lost += dt; this.jerk *= Math.exp(-7 * dt); const ph = this.act(s); r.pt = ph === r.phase ? r.pt + dt : 0; r.phase = ph; r.t = s.t; r.slow = s.slow; r.ref = FACE.yaw; r.ahead = rope.tail === 'none' && s.cast.phase === 'idle' && !s.held && ph === 'cruise' ? this.st.pose.yaw : undefined; /* 手里空着只开船：人朝船头站着，看着前面 */ this.feel(s, dt);
    // 规则说「还要转多少」，被撞那一刻它从零一下跳到 5.2：放大到整一圈，起头就和原来的朝向对得上；还差的那点零头慢慢消掉
    const whole = b.spin * WHOLE; if (Math.abs(b.spin - this.wasSpin) > 1) this.carry = wrapPi(this.turned - whole); this.wasSpin = b.spin; this.carry *= Math.exp(-6 * dt); const all = (this.turned = whole + this.carry), spin = Math.sign(all) * Math.max(0, Math.abs(all) - 0.3); const jit = 0.022 * this.stall * this.force, hop = 0.42 * this.drag * this.force * this.lurch; o.x = b.x + this.pullX * hop + jit * Math.sin(s.t * 67); o.z = b.z + this.pullZ * hop + jit * Math.sin(s.t * 79 + 1); o.vx = b.vx; o.vz = b.vz; o.speed = sp; o.yaw = b.yaw + all - spin; o.spin = spin; o.stun = b.stun; o.lean = b.lean; o.drift = sp > 1 ? wrapPi(b.yaw - Math.atan2(-b.vx, -b.vz)) : 0;
    const gap = b.y - swellAt(s.swells, b.x, b.z); o.hop = b.air ? Math.max(0.051, gap + smooth(0, 1.2, gap) * (this.st.seaAt(b.x, b.z) - this.st.ride.y)) : 0; o.vy = b.air ? b.vy : 0; // 长浪已经在海面里了，只加离开浪面的那一截。船随浪有点滞后，飞高了就把这点差补上，不然浪从底下一过它会多蹿一截
    // 被从船底顶起来：抛得更高，整条船在天上滚一圈，照还要飞多久来排，落水时正好转正
    if (this.fling >= 0) { this.fling += dt; const T = this.crew.tumble, h = Math.max(0, gap), left = b.air ? (b.vy + Math.sqrt(Math.max(0, b.vy * b.vy + 24 * h))) / 12 : 0, u = b.air ? this.fling / Math.max(0.01, this.fling + left) : 1, k = smooth(0.02, 0.86, u); if (u >= 1) { this.fling = -1; T.roll = T.pitch = T.hold = 0; } else { T.roll = this.roll * 2 * Math.PI * k; T.pitch = 0.55 * Math.sin(Math.PI * Math.min(1, u * 1.1)); T.hold = u < 0.88 ? 1 : 0; o.hop *= 1 + 0.42 * Math.sin(Math.PI * u); } }
    { // 甩竿、刺中、鱼到手：船跟着一歪，晃两下才稳
      const c = s.cast, K = this.rock, on = c.phase === 'charge', n = Math.max(1, Math.ceil(dt * 60)), h = dt / n, k = on ? -0.05 * c.k : 0, q = this.r.phase === 'fight' ? s.hooked : null, dx = q ? this.prey.x - b.x : 0, dz = q ? this.prey.z - b.z : 0, dl = Math.hypot(dx, dz) || 1, heel = q ? 0.13 * smooth(0.25, 1, this.work) + 0.07 * this.back + 0.02 * this.rope.burn * Math.sin(s.t * 31) + this.drag * this.force * (0.04 + 0.09 * this.lurch) : 0 /* 线那头把船往下扯：越吃劲那一侧压得越低 */, tx = -Math.sin(c.yaw) * k + (dx / dl) * heel + 0.0075 * b.shoveX, tz = -Math.cos(c.yaw) * k + (dz / dl) * heel + 0.0075 * b.shoveZ; /* 浪推着走，也往那边歪 */ for (let i = 0; i < n; i++) { K.vx += ((tx - K.x) * 60 - K.vx * 4.2) * h; K.vz += ((tz - K.z) * 60 - K.vz * 4.2) * h; K.x += K.vx * h; K.z += K.vz * h; } r.charge = on ? 0.35 * c.k : 0;
      if (this.fling < 0) { const T = this.crew.tumble, a = -Math.sin(b.yaw), d = -Math.cos(b.yaw), sh = 0.016 * this.stall * this.force; T.pitch = clamp(-(K.x * a + K.z * d), -0.2, 0.24) - 0.13 * b.surf + 0.075 * b.dash * smooth(3, 9, sp) + sh * Math.sin(s.t * 71); T.roll = clamp(-(K.x * -d + K.z * a), -0.26, 0.26) + sh * Math.sin(s.t * 59 + 2); } } // 骑着浪：船头朝下贴着浪坡；使足了劲走不动：整条船打颤
    const tow = (this.water.tow = damp(this.water.tow, rope.tail === 'bait' ? 0 : b.tow, 7, dt)); o.surge = lerp(1.7 * tow * smooth(2.5, 8, sp) + 0.7 * b.gas * smooth(11, 3, sp), 1.35 + 0.65 * this.stall, this.back) + 0.85 * b.dash * smooth(2, 7, sp) * (1 - b.surf); { const w = this.water; w.churn = Math.min(1.25, Math.max(this.back * 0.75, this.stall * (0.8 + 0.3 * this.force))); w.dig = this.dig; w.dash = b.dash; w.surf = b.surf; w.drag = this.drag * this.force; w.lurch = this.lurch; w.shoveX = b.air ? 0 : b.shoveX; w.shoveZ = b.air ? 0 : b.shoveZ; } // 被拽着跑、刚起步，船头都翘起来；背着鱼硬开时翘得最高，船尾坐进水里；站着收的船是平的，稳稳扎在那儿
    const k = s.skiff, q = s.hooked; r.fish = null; if (q) { r.fish = this.prey; this.prey.x = q.x; this.prey.y = q.y; this.prey.z = q.z; } else if (rope.tail === 'skiff') { r.fish = this.prey; this.prey.x = k.x; this.prey.y = 0.4; this.prey.z = k.z; } else if (s.held || ph === 'lost') { r.fish = this.prey; if (s.held) { this.prey.x = b.x; this.prey.z = b.z; this.prey.y = 1; } }
    { // 三种力气：背着它开、和它对着拽；朝它开，线上没劲；停着收，两样都不是。都认真在推的油门和真实拉力
      const h = s.tug.heat, on = !!q && q.mood === 'hooked' && rope.tail === 'fish', dx = on ? q!.x - b.x : 0, dz = on ? q!.z - b.z : 0, l = Math.hypot(dx, dz) || 1, a = on ? (-Math.sin(b.yaw) * dx - Math.cos(b.yaw) * dz) / l : 0, g = smooth(0.15, 0.5, b.gas) * (on ? 1 : 0); this.back = damp(this.back, g * smooth(0.05, 0.7, -a) * smooth(0.3, 0.62, h), 6, dt); this.chase0 = damp(this.chase0, g * smooth(0.05, 0.7, a) * smooth(0.42, 0.28, h), 6, dt); this.work = damp(this.work, on ? smooth(0.3, 1, h) * this.rope.tight * this.rope.straight : 0, 9, dt); this.dig = this.work * (1 - this.back) * smooth(6, 3, sp); this.nod *= Math.exp(-9 * dt); this.trip += dt; }
    if (r.fish && this.rope.touched && !s.held) { this.prey.x = this.rope.lead.x; this.prey.z = this.rope.lead.z; this.prey.y = Math.min(this.prey.y, 0.5); } // 绳子绕着柱子时，劲是从柱子那边来的：身子朝那边坐，眼睛还盯着鱼
    // 鱼在船底下：身子探到船外往下看。它就在脚底下时方向乱转，记着刚才那一边
    const under = !!q && q.mood === 'hooked' && (q.deed === 'sink' || q.deed === 'lurk' || q.deed === 'rise'); this.deep = damp(this.deep, under ? smooth(0.8, 2.6, -q!.y) : 0, 8, dt); if (q && under) { const dx = q.x - b.x, dz = q.z - b.z, d = Math.hypot(dx, dz); if (d > 2.6) this.lean = Math.atan2(-dx, -dz); if (this.deep > 0.05) { const D = Math.max(d, 2.6); this.prey.x = b.x - Math.sin(this.lean) * D; this.prey.z = b.z - Math.cos(this.lean) * D; } } else if (q) this.lean = Math.atan2(b.x - q.x, b.z - q.z);
    if (q && !s.held) { const dx = this.prey.x - b.x, dz = this.prey.z - b.z, d = Math.hypot(dx, dz), a = Math.atan2(-dx, -dz); this.yawP = this.chase ? dampAngle(this.yawP, a, lerp(8, 20, smooth(4, 10, d)), dt) : a; this.chase = true; this.prey.x = b.x - Math.sin(this.yawP) * d; this.prey.z = b.z - Math.cos(this.yawP) * d; } else this.chase = false; // 鱼贴着船时方位一帧能转半圈：人和竿转得慢一些，竿尖不满屏乱抽
    const L = r.line; L.mode = (q && !(this.lift >= 0 && q.mood === 'flip' && !q.slip && q.t > 0.5 * (q.dur || RULE.haul.lift))) || rope.tail === 'skiff' ? 'tight' : 'none'; /* 鱼过了最高点往下落：竿插回架上，两只手都举起来接 */ this.pull = damp(this.pull, rope.tail === 'skiff' ? Math.min(1.15, rope.tension * 1.25) : q ? this.load(s) : 0, 13, dt); L.tension = this.pull; L.heat = rope.fray; r.want.hold = rope.reeling; { const c = s.cast, far = c.phase !== 'idle'; r.cast.lock = far || rope.tail === 'bait' ? 0 : -1; r.cast.x = far ? c.x : s.bait.x; r.cast.z = far ? c.z : s.bait.z; } this.rush = !!q && !s.soar && q.mood === 'hooked' && rope.tail === 'fish' && rope.len === rope.span && rope.span > RULE.rush.to - 0.5; /* 规则让线长一直贴着它走，就是它正朝船猛窜 */ this.strike *= Math.exp((-3.6 * dt) / Math.max(0.3, s.slow)); this.rope.low = damp(this.rope.low, this.rush ? 1 : 0, 7, dt); this.rope.pull = Math.max(this.rush || (!!s.soar && s.soar.phase !== 'wait') || (this.lift >= 0 && !!q && (q.slip || q.t < 0.5 * (q.dur || RULE.haul.lift))) ? 1 : 0, smooth(0.25, 0.5, this.strike)); this.rope.lit = damp(this.rope.lit, s.cast.phase === 'fly' ? 1 : this.lift >= 0 && this.lift < 0.5 ? 0.7 : rope.tail === 'bait' ? 0.3 * smooth(1.4, 0.4, this.landed) : 0, 9, dt); this.landed += dt; if (this.lift >= 0) { this.lift += dt; if (!q || q.mood !== 'flip') this.lift = -1; }
    this.crew.boat(r, f); this.plant(s, dt); this.hold.copy(this.grip).add(this.st.pose as unknown as THREE.Vector3);
  }
  /** 这一刻谁占上风、竿往哪边压：全从规则里的真东西来（拉力、油门、船速、鱼的力气），画面各处照它使劲 */
  private feel(s: SeaState, dt: number) {
    const b = s.boat, q = s.hooked, g = s.tug, on = !!q && q.mood === 'hooked' && s.rope.tail === 'fish', dx = on ? q!.x - b.x : 0, dz = on ? q!.z - b.z : 0, l = Math.hypot(dx, dz) || 1, fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw), gas = smooth(0.15, 0.5, b.gas); this.puff += dt;
    if (on) { this.pullX = damp(this.pullX, dx / l, 12, dt); this.pullZ = damp(this.pullZ, dz / l, 12, dt); this.force = damp(this.force, lerp(0.65, 1.4, smooth(0.35, 1.5, q!.might)), 5, dt); }
    const a = (fx * dx + fz * dz) / l, vf = b.vx * fx + b.vz * fz; this.drag = damp(this.drag, on ? g.drag : 0, 6, dt); this.stall = damp(this.stall, on ? gas * smooth(0.1, 0.65, -a) * smooth(0.38, 0.7, g.heat) * smooth(5, 1.8, vf) : 0, on ? 6 : 10, dt);
    { // 被拖着走不是匀着滑：它一甩尾，船就往前一窜
      const was = this.hopT; this.hopT = this.drag > 0.08 ? (was + dt * (1.25 + 0.5 * this.drag)) % 1 : 0; const u = this.hopT; this.lurch = this.drag > 0.08 ? (u < 0.24 ? smooth(0, 0.24, u) : 1 - smooth(0.24, 1, u)) : damp(this.lurch, 0, 8, dt); if (u < was && this.drag > 0.2) { this.jog(this.pullX, this.pullZ, 0.5 * this.drag * this.force); this.sinks(0.35 * this.drag * this.force); this.reb.v -= 1.6 * this.drag; } }
    { // 摇杆横着推（船头就朝那边）、船横着跑：竿往那一侧压下去。左为正
      const cross = on ? (fx * dz - fz * dx) / l : 0, vl = on ? (b.vx * dz - b.vz * dx) / l : 0, st = cross * gas, to = this.bit < 0.5 ? 0 : clamp(Math.abs(st) > 0.22 ? st * 1.25 : vl / 9, -1, 1) * smooth(0.06, 0.3, g.heat), S = this.side, n = Math.max(1, Math.ceil(dt * 120)), h = dt / n; for (let i = 0; i < n; i++) { S.v += ((to - S.x) * 90 - S.v * 11.5) * h; S.x += S.v * h; } S.x = clamp(S.x, -1.25, 1.25); this.edge = damp(this.edge, on ? g.edge : 0, 8, dt); this.rope.press = 0.8 * smooth(0.15, 0.7, this.edge) * Math.min(1, Math.abs(S.x)); }
    { // 轮子照真的线速转：收进来几米就转几圈，被拖出去就倒着飞转
      const r = s.rope, v = dt > 0 && r.tail !== 'none' && Math.abs(this.len0 - r.len) < 2 ? (this.len0 - r.len) / dt : 0; this.len0 = r.len; this.lenV = damp(this.lenV, v, 14, dt); const w = r.tail === 'fish' ? g.gain : this.lenV; this.spinV = damp(this.spinV, r.tail === 'none' || (this.lift >= 0) ? 0 : r.tail === 'fish' || g.crank > 0.05 ? lerp(4, 27, g.crank) * smooth(0.02, 0.1, g.crank) /* 人的手照摇把转，不看线收没收进来；松着手被拖出线，轮子才倒着转 */ + (g.crank < 0.05 ? clamp(w * 4.2, -34, 0) : 0) : clamp(w * 4.2, -34, 27), 16, dt); this.crank = (this.crank + this.spinV * dt) % (2 * Math.PI); const R = this.rope; R.bead = damp(R.bead, r.reeling && r.tail === 'fish' ? smooth(1.3, 3.8, w) * R.straight : 0, 8, dt); R.flow = (R.flow + Math.max(0, w) * 1.3 * dt) % 60; }
  }
  /** 身上吃着多大劲：只认真实拉力（松着的线拽不动人），往回泵时随着抬竿一重一轻 */
  private load(s: SeaState) { const g = s.tug, on = s.rope.reeling && s.boat.stun <= 0, T = this.rope.load, k = this.rope.tight * this.rope.straight; return Math.min(1.25, T * 1.15 + (0.2 * g.strain + (on && g.gain > 0.8 ? 0.18 * this.up : 0)) * k); }
  /** 竿该弯到哪一步，0 笔直 .. 1 弯到握把前。跟着真实拉力一格一格走，不许早早弯到头：0.2 只动竿梢，0.4 弯到上半根，0.65 弯过中段，快断了竿尖低过手 */
  private arch(s: SeaState) { const R = this.rope, k = R.tight * R.straight; return clamp(R.load + 0.3 * R.burn + (0.1 * this.up * smooth(0.02, 0.15, R.load) + (s.rope.tail === 'fish' ? 0.03 : 0)) * k, 0, 1); }
  /** 弯到 x 步要多大的力（竿梢软、越往下越硬，所以力要成倍地加，弯出来才是匀的），翻成人那边认的刻度（rider.ts：F = 0.12 + 16·b^1.45） */
  private static flexOf(x: number) { return Math.min(1.3, Math.pow(Math.max(0, 0.13 * Math.exp(5.05 * x) - 0.13) / 16, 1 / 1.45)); }
  /** 竿自己的分量：吃上劲约 0.15 秒弯到位，松了劲约 0.4 秒弹回来，过头一点再回来 */
  private sway(to: number, dt: number) { const f = this.rod, n = Math.max(1, Math.ceil(dt * 120)), h = dt / n; for (let i = 0; i < n; i++) { const up = to > f.x, w = up ? 18 : 6.8, z = up ? 0.85 : 0.46; f.v += ((to - f.x) * w * w - 2 * z * w * f.v) * h; f.x += f.v * h; } f.x = clamp(f.x, -0.25, 1.05); this.rope.flex = clamp(f.x); }
  /** 拉扯时的身子与手。硬拽：往后坐到底、脚蹬着船帮，绷得越久越被一下一下往前扯；放线：两臂送出去，竿子压弯，轮子倒着飞转；收：抬竿、低头卷线，一下一下，快慢跟着收回来多少走 */
  private tug(s: SeaState, dt: number) {
    const a = this.st.angler, G = a.rig!, p = G.p, g = s.tug, r = s.rope, R = this.rope, q = s.hooked, fight = !!q && this.r.phase === 'fight', slip = R.free > 0, on = fight && r.reeling && s.boat.stun <= 0, L = R.load, give = q?.mood === 'hooked' && L > (this.mad > 0.5 || this.out > 0.5 ? 0.14 : 0.2) && g.gain < 0.8, take = !!q && g.gain >= 0.8, t = s.t, strain = smooth(0.5, 1.05, L); // 没有「该收该松」：硬拽、往外拖、往回摇，全看线上真有多大劲、线在进还是在出
    if (q && on !== this.held && fight) { // 按下去、松开的那一下
      if (on) { this.reb.v += give ? -3 : 1.4; R.pluck(give ? 0.6 : 0.35); this.shake(give ? 2.4 : 1.4, 2, s); }
      else if (this.taut > 0.15 && this.mad > 0.2) this.spring(this.taut); }
    this.held = on; this.taut = Math.max(r.fray, 0.8 * smooth(0.68, 1.1, g.heat)) * R.tight; this.mad = damp(this.mad, on && give && !slip ? 1 : 0, 15, dt); this.out = damp(this.out, fight && give && (!on || slip) ? 1 : 0, 10, dt); this.gold = damp(this.gold, on && take ? 1 : 0, 10, dt);
    this.beat = this.gold > 0.02 ? (this.beat + dt * clamp(0.85 + 0.11 * g.gain, 0.8, 2)) % 1 : 0; const b = this.beat, up = (this.up = this.gold * (b < 0.56 ? smooth(0, 0.56, b) : 1 - smooth(0.56, 1, b)));
    { const e = this.reb, n = Math.max(1, Math.ceil(dt * 60)), h = dt / n; for (let i = 0; i < n; i++) { e.v += (-e.x * 150 - e.v * 7.5) * h; e.x += e.v * h; } } const x = clamp(this.reb.x, -0.8, 1), m = this.mad, o = this.out, w = this.gold * (1 - 0.7 * this.deep); if (!fight) return;
    const jolt = m * smooth(0.25, 0.95, strain) * Math.pow(Math.max(0, Math.sin(t * 8.5)), 5), buzz = m * (0.35 + 0.65 * strain); p.hp! += 0.32 * m - 0.44 * jolt - 0.08 * o + w * (0.24 * up - 0.06) + 0.26 * x; p.sp! += 0.36 * m - 0.52 * jolt + 0.03 * buzz * Math.sin(t * 37) - 0.14 * o + w * (0.36 * up - 0.24) + 0.3 * x; p.kp! += w * -0.25 * (1 - up);
    const near = 1 - smooth(5, 13, (this.tail ?? R.lead).distanceTo(this.crew.head)); p.rp = lerp(p.rp!, 1.12 - 0.16 * strain, 0.75 * m) + 0.03 * buzz * Math.sin(t * 43) - 0.08 * o + w * (0.42 * up - 0.12) + 0.36 * near * (1 - 0.3 * clamp(this.rod.x)) * (1 - this.deep) + 0.6 * x; p.gz! -= 0.1 * m + 0.13 * o - 0.1 * w * up; p.gy! += 0.05 * o + w * (0.2 * up - 0.06); G.hip.y -= 0.1 * m + w * 0.07 * up; G.sole = lerp(G.sole, 0.85, m);
    const f = wrapPi(a.face! - this.st.pose.yaw); G.hip.x += Math.sin(f) * 0.1 * m; G.hip.z += Math.cos(f) * 0.1 * m; const F = -Math.sin(f) * (G.footL.x - G.footR.x) - Math.cos(f) * (G.footL.z - G.footR.z) > 0 ? G.footL : G.footR; F.x -= Math.sin(f) * 0.14 * m; F.z -= Math.cos(f) * 0.14 * m; F.y += 0.17 * m; // 靠鱼那边的脚蹬上船帮
    if (o > 0.3) p.cr = 0; a.give = o > 0.3 && (R.zip > 0.2 || r.tension > 0.3); a.reel = (this.spinV + (a.give ? 26 : 0) /* 那边倒着转是写死的，抵掉 */ + (on && !slip && !take ? 0.8 + 1.2 * Math.sin(t * 9) : 0) /* 拽不动：手柄一顶一顶 */) / 13; { const c = on && !slip ? smooth(3, 16, this.spinV) : 0, y = Math.sin(this.crank), z = Math.cos(this.crank); p.sy! += 0.07 * c * y; p.sr! += 0.05 * c * z; p.gy! += 0.022 * c * z; p.gx! += 0.02 * c * y; p.rp! += 0.03 * c * y; p.kp! -= 0.12 * c; } /* 摇得快，肩膀、竿都跟着一圈一圈晃 */ 
    { // 有多吃劲，全身都看得出来：越紧越往后仰、胯越沉、蹬着船帮、两臂绷直；背着鱼开的时候再加一截。朝它开、线是松的，人就直起来，单手提着竿，歇着
      const w = this.work * (1 - 0.6 * this.deep), k = this.back * (1 - this.deep), z = this.chase0, S = w * 0.2 + 0.2 * k, sh = 0.016 * R.burn * Math.sin(t * 47); p.hp! += S + sh; p.sp! += 0.2 * w + 0.1 * k - sh * 2; p.kp! -= 0.25 * w; p.gz! -= 0.16 * w + 0.06 * k; p.gy! += 0.05 * w; G.hip.y -= 0.07 * w + 0.06 * k; const h = 0.09 * w + 0.07 * k; G.hip.x += Math.sin(f) * h; G.hip.z += Math.cos(f) * h; const e = Math.max(0, w - m) * smooth(0.35, 0.6, w); F.x -= Math.sin(f) * 0.14 * e; F.z -= Math.cos(f) * 0.14 * e; F.y += 0.17 * e; G.sole = lerp(G.sole, 0.85, e);
      if (z > 0.01) { const y = Math.sin(t * 2.3); p.lw = lerp(p.lw!, 1, z); p.lx = lerp(p.lx!, -0.4, z); p.ly = lerp(p.ly!, -0.32 + 0.03 * y, z); p.lz = lerp(p.lz!, -0.05, z); p.hp = lerp(p.hp!, -0.03, z); p.sp = lerp(p.sp!, -0.04, z); p.cr = lerp(p.cr!, 0, z); p.rp! += (0.06 * y - 0.05) * z; G.hip.y += 0.04 * z; }
      p.rp! -= 0.42 * this.nod; p.sp! -= 0.3 * this.nod; { const q2 = 1 - this.deep; p.hp = lerp(p.hp!, Math.min(p.hp!, 0.56 + 0.04 * k), q2); p.sp = lerp(p.sp!, Math.min(p.sp!, 0.34), q2); G.hip.y = Math.max(G.hip.y, (G.footL.y + G.footR.y) * 0.5 + 0.5 - 0.06 * k); } /* 再使劲也是人站着往后坐，不许仰倒进船舱里看不见了 */ }
    { // 被它拖着走：两脚蹬住船帮，人还是被扯得往前扑，两条胳膊抻直了，一窜一窜地被拽；它越有劲扑得越狠
      const d = clamp(this.drag * this.force * (0.6 + 0.6 * this.lurch), 0, 1.2) * (1 - 0.7 * this.deep); if (d > 0.01) { p.hp! -= 0.42 * d; p.sp! -= 0.44 * d; p.gz! -= 0.17 * d; p.gy! += 0.06 * d; p.kp! += 0.3 * d; p.rp! -= 0.16 * d; const h = 0.16 * d; G.hip.x -= Math.sin(f) * h * 0.6; G.hip.z -= Math.cos(f) * h * 0.6; G.hip.y -= 0.1 * d; F.y += 0.1 * d; G.sole = lerp(G.sole, 0.9, clamp(d)); }
      const w = this.stall; if (w > 0.01) { p.hp! += 0.1 * w; G.hip.y -= 0.06 * w; p.sp! += 0.02 * w * Math.sin(t * 53); p.gy! += 0.012 * w * Math.sin(t * 61); } }
    const T = R.load; if (T > 0.4 && (this.ember += dt * (12 + 85 * smooth(0.45, 0.95, T))) > 1) { this.ember = 0; const k = rr(0.03, 0.92); R.point(k, V); this.mote(V, 0.7 + 1.1 * smooth(0.45, 0.95, T), s); } // 真绷直了：线在细细地颤，上头的水一粒一粒弹开
  }
  /** 冲刺：身子压低、往前扑着；力气用光了，弯着腰大口喘；骑着浪时屈着腿、展开身子 */
  private crouch(s: SeaState) {
    const G = this.st.angler.rig!, p = G.p, b = s.boat, d = b.dash * smooth(1, 6, b.speed) * (this.r.phase === 'fight' ? 0.55 : 1) * (1 - 0.6 * b.surf), v = 0.8 * b.surf * (this.r.phase === 'fight' ? 0.4 : 1), k = smooth(0, 0.15, this.puff) * (1 - smooth(1, 1.7, this.puff)); if (d > 0.01) { G.hip.y -= 0.25 * d; p.hp! -= 0.42 * d; p.sp! -= 0.55 * d; p.kp! += 0.6 * d; p.rp! -= 0.18 * d; p.ly! -= 0.2 * d; p.lz! += 0.1 * d; }
    if (v > 0.01) { G.hip.y -= 0.12 * v; p.sp! += 0.08 * v; p.lx! -= 0.08 * v; p.ly! += 0.16 * v; } if (k > 0.01) { const w = Math.sin(this.puff * 11); G.hip.y -= 0.05 * k; p.sp! -= (0.34 + 0.09 * w) * k; p.kp! -= 0.25 * k; p.rp! -= 0.12 * k; }
  }
  /** 冲不动了：尾机噗噗吐几口黑烟，最后一口白气 */
  private cough() {
    const p = this.st.pose, fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), x = p.x - fx * 2.35, z = p.z - fz * 2.35, k = this.st.fx.kit; for (let i = 0; i < 7; i++) { const g = i > 4 ? 0.8 : 0.07 + 0.03 * i, e = (rnd() - 0.5) * 0.3; k.emit(1, { x: x - fz * e, y: p.y + 0.95, z: z + fx * e, t0: i * 0.085, tex: 1, s0: 0.22, s1: 1 + 0.4 * rnd(), life: 0.8 + 0.4 * rnd(), a: i > 4 ? 0.5 : 0.72, vx: -fx * 1.5 + rnd() - 0.5, vy: 1.7 + rnd(), vz: -fz * 1.5 + rnd() - 0.5, g: -0.6, drag: 1.6, c0: [g, g * 1.02, g * 1.1], occl: 1, rot: rnd() * 6, spin: rnd() - 0.5 }, undefined, true); }
  }
  /** 一粒细水珠，往线的两侧甩 */
  private mote(p: THREE.Vector3, v: number, s: SeaState) { const l = this.rope.lead, t = this.st.tip, a = Math.atan2(l.x - t.x, t.z - l.z) + (rnd() < 0.5 ? 0 : Math.PI); this.fx.spray.toss(p.x, p.z, 2, { R: 0.03, out: 2.6 * v, up: 2 * v, r: 0.045 + 0.03 * v, y: p.y, dir: a, arc: 0.9, vx: s.boat.vx * 0.4, vz: s.boat.vz * 0.4, long: 0.05, free: true }); }
  /** 绳上挂着的水整条崩出来 */
  /** 线断了：断口炸开一团白光，两截线头沿着线往两头抽回去，一路崩火星、甩水珠；竿子猛地弹直乱晃，人往后一仰，船跟着一沉 */
  private part(s: SeaState) {
    const R = this.rope, { pops, spray } = this.fx, b = s.boat, HOT: [number, number, number] = [1, 0.3, 0.22], a = new THREE.Vector3(), q = new THREE.Vector3(); this.lost = 0; R.point(0.55, a); R.point(1, q); const dx = q.x - b.x, dz = q.z - b.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l;
    pops.add({ x: a.x, y: a.y + 0.2, z: a.z, kind: P.soft, r0: 1.2, r1: 4.2, life: 0.22, a: WHITE, b: WHITE, up: 1.8, free: true }); pops.add({ x: a.x, y: a.y + 0.2, z: a.z, kind: P.rays, r0: 1.2, r1: 7.5, life: 0.5, a: WHITE, b: HOT, w: 17, up: 1.8, free: true }); pops.add({ x: a.x, y: a.y + 0.2, z: a.z, kind: P.rays, r0: 0.4, r1: 4.4, life: 0.34, t0: 0.05, a: HOT, b: WHITE, w: 9, up: 1.8, free: true }); pops.add({ x: a.x, y: a.y + 0.2, z: a.z, kind: P.bang, r0: 1.8, r1: 6.8, life: 0.4, a: WHITE, b: HOT, w: 13, up: 1.8, free: true });
    for (let i = 0; i < 34; i++) { const k = i / 33, back = k < 0.55 ? -1 : 1, d = Math.abs(k - 0.55); R.point(k, V); const v = 9 + 16 * rnd(); pops.add({ x: V.x, y: V.y + 0.1, z: V.z, vx: ux * v * back + rr(-4, 4), vy: rr(2, 9), vz: uz * v * back + rr(-4, 4), g: 16, kind: P.spark, r0: rr(0.8, 1.7), r1: 0.05, life: rr(0.34, 0.7), t0: 0.16 * d, a: i % 3 ? WHITE : HOT, b: HOT, rot: rnd(), up: 1.6, free: true }); if (i % 2) spray.drip(V.x, V.y, V.z, 2.2, ux * 6 * back, 5 + 4 * rnd(), uz * 6 * back, 5, true); }
    spray.drip(a.x, a.y, a.z, 5, 0, 5, 0, 26, true); R.snap(); this.rod.v -= 26; this.rod.x = Math.min(this.rod.x, 0.4); this.reb.v += 11; this.trip = 0; this.jog(-dx, -dz, 1.7); this.sinks(1.5); this.shake(6, 5, s);
  }
  private shake(up: number, n: number, s: SeaState) { for (let i = 1; i < 14; i++) { this.rope.point(i / 14, V); this.fx.spray.drip(V.x, V.y, V.z, 0.5, s.boat.vx * 0.3, up, s.boat.vz * 0.3, Math.max(1, n - 1), true); } }
  /** 松手救回来了：竿子猛地往上弹，绳子软下来，线哗地吐出去。k 刚才绷到几成 */
  private spring(k: number) { this.reb.v += 3 + 6 * k; this.rope.ease(0.7 + 1.5 * k, 0.12 + 0.3 * k); const e = this.rope.reel; this.fx.spray.toss(e.x, e.z, 4 + 8 * k, { R: 0.12, out: 2.4, up: 3 + 2 * k, r: 0.1, y: e.y, free: true }); }
  /** 人的动作与绳子。鱼嘴、饵的位置从 fish 拿 */
  man(f: FrameInfo, fish: FishesView) {
    const s = this.g.sea.s;    const st = this.st, l = st.line, a = st.angler, rope = s.rope, dt = f.dt, on = rope.tail !== 'none', bait = rope.tail === 'bait'; this.s = s; this.tail = fish.tail; this.rope.mouth = fish.low; if (!this.rope.on) this.rope.lead.copy(on ? fish.tail : st.tip);
    this.crew.man(this.r, f, s.held ? this.hold : fish.tail, this.rope.lead, s.held ? Math.max(0.001, s.held.t) : 0); this.holdK = this.crew.holdK; if (this.holdK > 0 && this.crew.hold.lengthSq() > 1) this.hold.copy(this.crew.hold); else { V.set(-Math.sin(st.pose.yaw) * 0.86 + st.pose.x, st.pose.y + 1.9, -Math.cos(st.pose.yaw) * 0.86 + st.pose.z); this.hold.copy(V); } this.grip.copy(this.hold).sub(st.pose as unknown as THREE.Vector3);
    if (this.who) { // 归分镜机摆：钓鱼那一套都不上，竿上没有劲，线自己垂着
      this.sway(0, dt); this.pose = 0; this.lift = -1; this.lash.x = this.lash.v = 0; a.bend = HullView.flexOf(this.rod.x); a.reel = 0; a.give = false; a.rig!.whip = 0; l.on = false; l.end.copy(st.tip); l.end.y -= 12; l.vib = l.charge = l.heat = 0; const c = this.crew; KEEP[0]!.set(c.head.x, c.head.y + 0.1, c.head.z, 0.36); KEEP[1]!.set(c.feet.x, c.feet.y, c.feet.z, 0.4); this.settle(dt); return; }
    // 拖着饵：竿放平一些指着它，绳子微微吃着劲；按下收线那一下整个人往后一挺，把饵抖出水面
    const p = a.rig!.p, J = this.jerk, w = (this.trail = damp(this.trail, bait && this.r.phase === 'cruise' ? 1 : 0, 10, dt)), sway = Math.sin(s.t * 2.1); p.rp = lerp(p.rp!, 0.62 + 0.05 * sway + 0.95 * J, w); p.ry = lerp(p.ry!, -0.12, w); p.gy! += w * (0.04 + 0.16 * J); p.sp! += w * 0.42 * J; p.hp! += w * 0.2 * J; if (bait && rope.reeling) { p.cr = Math.max(p.cr!, w); a.reel = Math.max(0.3, this.spinV / 13); }
    if (rope.tail === 'skiff') a.reel = this.spinV / 13; this.tug(s, dt); this.crouch(s); const R = this.rope, Q = this.deep * (1 - 0.8 * this.gold); /* 往上硬拽时直起身来，不再探着看 */ if (Q > 0.01) { p.rp = lerp(p.rp!, 1.25, Q); p.ry = lerp(p.ry!, 0, Q); p.hp! -= 0.28 * Q; p.sp! -= 0.62 * Q; p.kp! -= 0.35 * Q; p.gy! -= 0.1 * Q; p.gz! -= 0.08 * Q; p.cr = lerp(p.cr!, 0, Q); if (!this.held) a.reel = Math.min(0, a.reel ?? 0); if (R.dive > 0.6 && (this.drop += dt) > 0.32) { this.drop = 0; const e = R.entry; this.fx.pops.add({ x: e.x, y: e.y + 0.06, z: e.z, kind: P.ring, flat: true, r0: 0.12, r1: 1.15, life: 0.75, a: WHITE, b: AQUA, al: 0.8, w: 0.1, up: 0.5, free: true }); this.fx.spray.toss(e.x, e.z, 2, { R: 0.05, out: 0.5, up: 1.2, r: 0.04, free: true }); } }
    // 它潜下去了：线扎进水里的那一点，一圈一圈往外漾；越吃劲漾得越急
    if (R.sunk > 0.6 && Q < 0.05 && s.tug.heat > 0.12 && (this.drop += dt * (0.6 + 1.2 * this.work)) > 0.42) { this.drop = 0; const e = R.entry, k = 0.5 + 0.5 * this.work; this.fx.pops.add({ x: e.x, y: e.y + 0.06, z: e.z, kind: P.ring, flat: true, r0: 0.1, r1: 0.55 + 0.5 * k, life: 0.6, a: WHITE, b: AQUA, al: 0.6 * k, w: 0.1, up: 0.5, free: true }); if (this.work > 0.3) this.fx.spray.toss(e.x, e.z, 2, { R: 0.05, out: 0.7, up: 1 + 1.2 * this.work, r: 0.05, free: true }); }
    if (this.r.phase === 'fight') p.rp = Math.max(p.rp!, lerp(0.7, 1.14, smooth(0.3, 0.6, this.rod.x)) - 0.1 * smooth(0.8, 1, this.rod.x) - 0.3 * smooth(0.5, 0.8, this.rope.burn) * (1 - this.deep) - 0.42 * this.nod); if (this.r.phase === 'fight' && this.rope.red > 0.01 && this.deep < 0.5) { p.rp = lerp(p.rp!, Math.min(p.rp!, 0.57), this.rope.red); p.gy! -= 0.1 * this.rope.red; } // 越吃劲握把越要竖着顶住，弯才全落在竿身上；竿放平了，再大的劲也看不出弯
    if (R.low > 0.01) p.rp = lerp(p.rp!, 0.66, R.low); // 它朝船窜：竿放低，线贴着水走
    if (this.r.phase === 'fight') { // 侧着拽：竿整根往那一侧压下去，几乎放平，弯就弯在侧面；胯和肩跟着拧过去
      const S = this.side.x * (1 - this.deep) * (1 - 0.8 * R.low), k = Math.min(1, Math.abs(S)); if (k > 0.01) { p.ry = lerp(p.ry!, 1.22 * S, k); p.rp = lerp(p.rp!, 0.36 + 0.1 * smooth(0.6, 1, this.rod.x), 0.9 * k); p.gx! -= 0.16 * S; p.gy! -= 0.05 * k; p.sy! += 0.5 * S; p.hyaw! += 0.3 * S; p.hr! += 0.2 * S; p.sr! += 0.2 * S; const f = wrapPi(a.face! - st.pose.yaw), G = a.rig!; G.hip.x -= Math.cos(f) * 0.1 * S; G.hip.z += Math.sin(f) * 0.1 * S; G.hip.y -= 0.06 * k; } }
    // 竿长了会戳进石柱里：前头有柱子就把竿竖起来，竿尖留在柱子这一边
    { const h = this.crew.head, ux = -Math.sin(a.face!), uz = -Math.cos(a.face!); let need = 0; if (on && this.r.phase !== 'air') for (const c of s.rocks) { if (!c.tall) continue; const dx = c.x - h.x, dz = c.z - h.z, along = dx * ux + dz * uz, off = Math.abs(dx * uz - dz * ux), R = c.r + 0.6; if (along > 0 && off < R && along < LEN + R) need = Math.max(need, Math.acos(clamp((along - Math.sqrt(R * R - off * off)) / (LEN * 0.9), 0.05))); } this.dodge = damp(this.dodge, need, need > this.dodge ? 14 : 5, dt); if (this.dodge > 0.05) p.rp = Math.max(p.rp!, this.dodge); }
    // 线哗哗往外跑：轮子上甩出一蓬水雾
    if (R.zip > 0.25 && (this.fizz += dt * 15 * R.zip) > 1) { this.fizz = 0; const e = R.reel, vx = s.boat.vx * 0.6 + this.aim.x * 3, vz = s.boat.vz * 0.6 + this.aim.z * 3; this.fx.spray.toss(e.x, e.z, 7, { R: 0.12, out: 2, up: 3.4, r: 0.07, y: e.y, vx, vz, free: true }); }
    if (this.lift < 0) this.swing(s, dt); // 甩竿的架势盖在别的姿势上头
    // 鱼被拽上天：竿一直指着鱼那边，不许背着它；弯多少仍只看线上真有多大劲
    const q = s.hooked, sky = this.r.phase === 'air' && !!q && on; let to = bait ? 0.18 + 0.27 * s.bait.swing + 0.5 * J + 0.32 * Math.min(1, s.float.dip) : on ? Math.max(this.arch(s), this.rush ? 0.34 : 0) : 0; to = Math.max(to, this.strike); if (this.pose > 0.02 && bait) to *= 1 - this.pose;
    if (this.lift >= 0) this.heave(s, dt); else if (sky) { const h = this.crew.head, e = Math.atan2(fish.tail.y - h.y, Math.max(1.5, Math.hypot(fish.tail.x - h.x, fish.tail.z - h.z))), w = smooth(0.2, 0.55, this.r.pt); p.rp = lerp(Math.min(p.rp!, 1.45), clamp(e + 0.6, 0.8, 1.35), w); p.ry = 0.05; } 
    this.wrenched += dt / Math.max(0.35, s.slow); { const p = s.soar?.phase, on = p === 'pull' || p === 'hang' || p === 'hand'; this.soarK = damp(this.soarK, on ? 1 : 0, on ? 16 : 5, dt / Math.max(0.3, s.slow)); if (this.soarK < 0.004) this.soarK = 0; } if (this.wrenched < 0.9 || this.soarK > 0) this.haul(s); if (this.trip < 1.1) this.stagger(s);
    this.sway(to, dt); if (this.r.phase !== 'lost') { a.bend = HullView.flexOf(this.rod.x) * (1 - 0.3 * this.reb.x); if (this.soarK > 0) a.bend = Math.min(a.bend, lerp(a.bend, HullView.flexOf(lerp(0.42, 0.72, smooth(4, 12, this.end.distanceTo(this.st.tip)))), this.soarK)); } /* 鱼给拽到眼前了，竿弯不成圈 */
    // 竿往哪边弯：鱼远时照竿尖到绳子算，鱼贴到船边时改从人这儿算，不然竿尖一晃过鱼头方向就反过来，来回抽
    const lead = this.rope.lead, far = Math.max(this.deep, smooth(4, 9, lead.distanceTo(this.crew.head))), D = V.copy(this.crew.head).lerp(st.tip, far).sub(lead).negate(); if (D.lengthSq() > 0.04) this.aim.lerp(D.normalize(), 1 - Math.exp(-(sky ? 14 : 8) * dt)); if (this.aim.lengthSq() < 0.01) this.aim.set(0, -1, 0);
    l.on = (on || this.rope.on) && this.lift < 0 && this.pose < 0.04 && !this.rope.hang; l.end.copy(st.tip).addScaledVector(D.copy(this.aim).normalize(), 12); l.vib = 0; l.charge = l.heat = 0;
    const c = this.crew; KEEP[0]!.set(c.head.x, c.head.y + 0.1, c.head.z, 0.36); KEEP[1]!.set(c.feet.x, c.feet.y, c.feet.z, 0.4); this.settle(dt);
    // 绷紧了勒着石头：贴着的地方一直往外崩水珠
    if (R.touched && rope.tension > 0.3 && (this.mist += dt * (4 + 16 * rope.tension)) > 1) { this.mist = 0; for (let i = 0; i < R.touched; i++) { const m = R.touch[i]!; this.fx.spray.toss(m.x, m.z, 3, { R: 0.1, out: 2.2, up: 2.2, r: 0.07, y: m.y, dir: Math.atan2(m.oz, m.ox), arc: 2.4, free: true }); } }
  }
  /** 竿梢甩来甩去：往 to 去，w 多快，z 多肯停。写进人那边的「甩」 */
  private whip(to: number, w: number, z: number, dt: number) { const o = this.lash, n = Math.max(1, Math.ceil(dt * 160)), h = dt / n; for (let i = 0; i < n; i++) { o.v += ((to - o.x) * w * w - 2 * z * w * o.v) * h; o.x += o.v * h; } o.x = clamp(o.x, -1.05, 1.05); this.st.angler.rig!.whip = whipOf(o.x); }
  /** 甩竿：按下，竿往身后一沉；蓄得越久竿往后弯得越狠、人越往后拧，蓄满了竿身发抖；松手 0.12 秒抽到前头，竿梢先落在后面再啪地弹过去，晃几下才停 */
  private swing(s: SeaState, dt: number) {
    const c = s.cast, a = this.st.angler, G = a.rig!, p = G.p as Record<string, number>, on = c.phase === 'charge', t = this.cast, go = this.shot && t < 1.3; if (on) { this.shot = false; this.full = damp(this.full, c.k, 16, dt); } this.pose = damp(this.pose, on || (this.shot && t < 0.34) ? 1 : 0, on ? 17 : 8, dt); if (this.pose < 0.004 && !go) { this.lash.x = this.lash.v = 0; return; }
    const w = this.pose, u = this.shot ? clamp(t / 0.12) : 0, e = u * u * (3 - 2 * u), k = 1 - (1 - this.full) ** 1.6, top = on ? smooth(0.97, 1, c.k) : 0, jit = top * (0.032 * Math.sin(s.t * 61) + 0.02 * Math.sin(s.t * 97 + 1)), sag = on ? 0.12 * Math.exp(-this.dipT * 9) * Math.sin(this.dipT * 22) : 0; this.dipT += dt;
    for (const n of PARTS) p[n] = lerp(p[n]!, lerp(lerp(BACK0[n], BACK1[n], k), FORE[n], e), w); p.rp! += (jit + sag) * w; p.ry! += 0.5 * jit * w; p.lw = lerp(p.lw!, 1, w); p.rw = lerp(p.rw!, 0, w); p.cr = lerp(p.cr!, 0, w); if (w > 0.3) a.reel = 0;
    const f = wrapPi(a.face! - this.st.pose.yaw), back = lerp(lerp(BACK0.back, BACK1.back, k), FORE.back, e) * w; G.hip.x += Math.sin(f) * back; G.hip.z += Math.cos(f) * back; G.hip.y -= 0.07 * w * (on ? k : 1 - e * 0.4); G.sole = lerp(G.sole, 0.8, w * 0.7);
    this.whip(on ? 0.1 + 0.62 * k + 1.6 * jit : u < 1 && this.shot ? 0.62 + 0.4 * this.full : 0, on ? 15 : u < 1 && this.shot ? 60 : 27, on ? 0.6 : u < 1 && this.shot ? 0.6 : 0.2, dt); if (this.pose < 0.04) G.whip *= this.pose / 0.04;
  }
  /** 提：按下的当帧竿从前头猛抽到身后。鱼还在水里那一下竿弯到底，一出水就弹直；它要是还有劲，吊在最高点乱甩，竿梢就跟着一下一下被它扯：弯着的那一面始终朝着它，只是一紧一松，不许左右翻面 */
  private heave(s: SeaState, dt: number) {
    const q = s.hooked, slip = !!q?.slip, u0 = q ? q.t : 9, held = slip && u0 > 0.5 * (q?.dur || RULE.haul.lift) - 0.02 ? 1 : 0, t = Math.min(this.lift, Math.max(u0, 0.22)), p = this.st.angler.rig!.p; let i = 1; while (i < HOIST.length - 1 && t > HOIST[i]![0]) i++; const a = HOIST[i - 1]!, b = HOIST[i]!, u = smooth(a[0], b[0], t), j = held * Math.sin(s.t * 34); p.rp = lerp(i === 1 ? this.lift0 : a[1], b[1], u) + 0.16 * held + 0.05 * j; p.ry = 0.04 + 0.04 * held * Math.sin(s.t * 23); this.whip(t < 0.11 ? -1 : t < 0.32 ? -0.4 : held ? -0.46 - 0.12 * j : -0.14, t < 0.11 ? 60 : held ? 26 : 25, t < 0.11 ? 0.7 : held ? 0.6 : 0.3, dt); p.kp! += 0.1; }
  /** 被它挣脱：竿一下没了劲弹得笔直，人往后一个趔趄，一只手甩起来找平衡，再站稳 */
  private stagger(s: SeaState) {
    const a = this.st.angler, G = a.rig!, p = G.p, t = this.trip, k = smooth(0, 0.09, t) * (1 - smooth(0.42, 1.05, t)), f = wrapPi(a.face! - this.st.pose.yaw), w = Math.sin(t * 16) * Math.exp(-3 * t); p.hp! += 0.34 * k; p.sp! += 0.4 * k + 0.1 * w; p.kp! -= 0.2 * k; p.rp = lerp(p.rp!, 1.95 + 0.25 * w, k); p.lw = lerp(p.lw!, 1, k); p.lx = lerp(p.lx!, -0.52, k); p.ly = lerp(p.ly!, 0.34 + 0.2 * w, k); p.lz = lerp(p.lz!, 0.12, k); p.cr = lerp(p.cr!, 0, k); G.hip.x += Math.sin(f) * 0.24 * k; G.hip.z += Math.cos(f) * 0.24 * k; G.hip.y -= 0.14 * k; const F = -Math.sin(f) * (G.footL.x - G.footR.x) - Math.cos(f) * (G.footL.z - G.footR.z) > 0 ? G.footL : G.footR; F.y += 0.22 * k; F.x -= Math.sin(f) * 0.1 * k; F.z -= Math.cos(f) * 0.1 * k; void s;
  }
  /** 猛拽：竿从前头一把抡到身后，人往后坐到底、两脚蹬住；竿弯到头，再一点点站回来 */
  private haul(s: SeaState) {
    void s; const a = this.st.angler, G = a.rig!, p = G.p, t = this.wrenched, k = Math.max(this.soarK, smooth(0, 0.07, t) * (1 - smooth(0.34, 0.85, t))), f = wrapPi(a.face! - this.st.pose.yaw); p.rp = lerp(p.rp!, 1.62, k); p.ry = lerp(p.ry!, 0.25 * clamp(this.side.x), k); p.hp! += 0.42 * k; p.sp! += 0.34 * k; p.kp! -= 0.3 * k; p.gz! -= 0.22 * k; p.gy! += 0.1 * k; G.hip.x += Math.sin(f) * 0.3 * k; G.hip.z += Math.cos(f) * 0.3 * k; G.hip.y -= 0.2 * k; const F = -Math.sin(f) * (G.footL.x - G.footR.x) - Math.cos(f) * (G.footL.z - G.footR.z) > 0 ? G.footL : G.footR; F.x -= Math.sin(f) * 0.2 * k; F.z -= Math.cos(f) * 0.2 * k; F.y += 0.2 * k; G.sole = lerp(G.sole, 0.9, k);
  }
  /** 又磨掉它一截：竿梢往下一点再弹回来，线上一串水珠崩开，船身轻轻一震。背着它硬拽时最狠 */
  private ground = -9;
  private grind(s: SeaState, calm: boolean) {
    const k = calm ? 0.45 + 0.55 * this.back : 0.4, m = this.end, b = s.boat, R = this.rope, st = this.st, n = 7 + Math.round(9 * k); this.nod = Math.max(this.nod, 0.5 + 0.5 * k); this.rod.v += 3 + 5 * k; this.reb.v -= 1.5 + 2.5 * k; R.pluck(0.5 + 0.5 * k); this.jog(m.x - b.x, m.z - b.z, 0.3 + 0.55 * k); this.sinks(0.25 + 0.5 * k);
    for (let i = 1; i < n; i++) { R.point((i / n) * 0.94, V); this.mote(V, 1 + 0.8 * k, s); this.fx.spray.drip(V.x, V.y, V.z, 0.4, b.vx * 0.3, 1.6 + 2.2 * k * rnd(), b.vz * 0.3, 2, true); if (i % 3 === 0) this.fx.pops.add({ x: V.x, y: V.y, z: V.z, vy: 1.4, g: 7, kind: P.spark, r0: 0.24 + 0.26 * k, r1: 0.04, life: 0.28, a: WHITE, b: GOLD, rot: rnd(), up: 1.5, free: true }); }
    st.ocean.disturb(b.x, b.z, 1.1, 0.5 * k);
  }
  /** 差一点断了：轮子打滑，竿子弹起来，尖红的绳子一下松开，几米线哗地吐出去 */
  private saved(s: SeaState) {
    this.spring(1); this.reb.v += 2; this.rope.ease(2.8, 0.85); this.shake(4, 4, s); const e = this.rope.reel, b = s.boat; this.fx.spray.toss(e.x, e.z, 16, { R: 0.15, out: 3.4, up: 5.5, r: 0.13, y: e.y, vx: b.vx, vz: b.vz, free: true });
    this.fx.pops.add({ x: e.x, y: e.y, z: e.z, vx: b.vx, vz: b.vz, kind: P.rays, r0: 0.6, r1: 3, life: 0.45, a: WHITE, b: AQUA, w: 15, up: 1.5, free: true });
  }
  event(e: SeaEvent) {
    const s = this.g.sea.s;    const { spray, pops } = this.fx, R = this.rope, b = s.boat; this.water.event(e, b); this.float.event(e, s);
    if (e.k === 'bite' || e.k === 'steal') { this.bit = 0; R.pluck(0.8); } else if (e.k === 'charge0') { this.dipT = 0; this.shot = false; this.full = 0; this.jog(-Math.sin(s.cast.yaw), -Math.cos(s.cast.yaw), -0.35); }
    else if (e.k === 'cast') { // 抽出去：船往前一歪、一沉，竿上的水全甩出去
      this.cast = 0; this.shot = true; this.landed = 9; const c = s.cast, k = this.full, x = -Math.sin(c.yaw), z = -Math.cos(c.yaw), t = this.st.tip; this.jog(x, z, 0.8 + 0.9 * k); this.sinks(0.7 + 0.9 * k); spray.toss(t.x, t.z, 10 + 12 * k, { R: 0.2, out: 3 + 4 * k, up: 3.5 + 2 * k, r: 0.11, y: t.y, vx: x * (6 + 8 * k), vz: z * (6 + 8 * k), long: 0.06, free: true }); R.pluck(1); }
    else if (e.k === 'splash') this.landed = 0; else if (e.k === 'nibble') { this.rod.v += 2.2; R.pluck(0.45); } else if (e.k === 'gulp') { this.rod.v += 5; this.jerk = Math.max(this.jerk, 0.25); R.pluck(0.8); }
    else if (e.k === 'set') { // 线啪地绷直、竿一弯；刺得越准越狠，完美时一道亮光从竿尖冲到鱼，水花炸开（那一记闪由鱼那边画）
      const g = e.grade, m = this.end, x = m.x - b.x, z = m.z - b.z, d = Math.hypot(x, z) || 1, sc = clamp(d / 26, 1, 1.9); this.bit = 0; this.strike = [0.42, 0.66, 0.98][g]!; this.rod.v += [4, 9, 16][g]!; this.reb.v -= 2 + 2.5 * g; R.pluck(1); this.jog(x, z, 0.3 + 0.45 * g); if (g) this.sinks(0.5 * g); this.shake(1.6 + 1.6 * g, 2 + g, s);
      if (g) R.flash(g === 2 ? 1 : 0.55); spray.hit(m.x, m.z, [1.2, 2, 3.4][g]! * sc ** 0.6, { tall: 1 + 0.25 * g, n: 10 + 12 * g }); if (g > 1) spray.toss(m.x, m.z, 22, { R: 0.4, out: 5, up: 8, r: 0.17 * sc ** 0.5, long: 0.06 }); }
    else if (e.k === 'catch') { this.jog(rnd() - 0.5, rnd() - 0.5, 1.1); this.sinks(2.4); } // 落进手里：船往下一坐
    else if (e.k === 'drain') { if (!e.half && this.wrenched > 0.6 && s.t - this.ground > 0.8) { this.ground = s.t; this.grind(s, e.calm); } } // 半成的那下只归体力线和声音；挨得太近的、刚猛拽完的也不再顿一下
    else if (e.k === 'crest') { // 从浪尖飞起来了：船底下一大片水往下掉
      const x = -Math.sin(b.yaw), z = -Math.cos(b.yaw); this.sinks(-1.2); spray.toss(b.x, b.z, 26, { R: 1.2, out: 4, up: 4.5, r: 0.2, vx: b.vx * 0.5, vz: b.vz * 0.5, long: 0.05 }); pops.add({ x: b.x - x, y: b.y + 0.2, z: b.z - z, kind: P.ring, flat: true, r0: 1, r1: 5, life: 0.5, a: WHITE, b: AQUA, w: 0.14, up: 0.6, free: true }); R.pluck(0.8); }
    else if (e.k === 'soar') { // 线轮咬住：飞在半空的船让水底那条往下一扯，竿弯到头，一道青白的闪电顺着线扎进水里
      const m = this.end, x = m.x - b.x, z = m.z - b.z; this.wrenched = 0; this.reb.v -= 9; this.rod.v += 14; R.pluck(1); R.bolt(AQUA); this.jog(x, z, 2.4); this.sinks(2.6); this.shake(6, 5, s); const t = this.st.tip; pops.add({ x: t.x, y: t.y, z: t.z, kind: P.rays, r0: 0.6, r1: 4.6, life: 0.36, a: WHITE, b: AQUA, w: 15, up: 1.6, free: true }); for (let i = 1; i < 34; i++) { R.point(i / 34, V); pops.add({ x: V.x, y: V.y + 0.05, z: V.z, vx: rr(-3.5, 3.5), vy: rr(1.5, 6), vz: rr(-3.5, 3.5), g: 13, kind: P.spark, r0: rr(0.45, 1), r1: 0.05, life: rr(0.3, 0.65), t0: 0.003 * i, a: WHITE, b: i % 3 ? AQUA : WHITE, rot: rnd(), up: 1.5, free: true }); } }
    else if (e.k === 'wrench') { // 一把抡过去：线上的水整条炸开、一路金火星，一道白光从竿尖冲到鱼嘴，船头往鱼那边一栽
      const m = this.end, x = m.x - b.x, z = m.z - b.z, k = e.broke ? 1 : 0.6 /* 趁它使劲拽断的那一下最狠 */; this.wrenched = 0; this.reb.v -= 7; this.rod.v += 12 + 9 * k; R.pluck(1); R.bolt(VIOLET); this.jog(x, z, 1 + 0.8 * k); this.sinks(1 + 0.8 * k); this.shake(5, 4, s); const t = this.st.tip; pops.add({ x: t.x, y: t.y, z: t.z, kind: P.rays, r0: 0.5, r1: 2.2 + 1.6 * k, life: 0.3, a: WHITE, b: VIOLET, w: 13, up: 1.6, free: true });
      const n = Math.round(14 + 20 * k); for (let i = 1; i < n; i++) { R.point(i / n, V); pops.add({ x: V.x, y: V.y + 0.05, z: V.z, vx: rr(-3, 3), vy: rr(1.5, 5.5), vz: rr(-3, 3), g: 13, kind: P.spark, r0: rr(0.4, 0.95), r1: 0.05, life: rr(0.3, 0.6), t0: (0.09 * i) / n, a: WHITE, b: i % 3 ? VIOLET : WHITE, rot: rnd(), up: 1.5, free: true }); } const o = this.st.pose; spray.toss(o.x + Math.sin(o.yaw) * 2, o.z + Math.cos(o.yaw) * 2, 20, { R: 0.7, out: 5, up: 5.5, r: 0.17, long: 0.05 }); this.st.ocean.disturb(b.x, b.z, 1.6, 1.1); }
    else if (e.k === 'pass' && s.hooked?.id === e.id && s.rope.tail === 'fish') R.flash(0.8); // 躲过它一回冲撞：线上一道亮光
    else if (e.k === 'swap' && this.wrenched > 0.6) { R.flash(0.35 + 0.65 * e.quick); R.pluck(0.5); this.reb.v -= 1.5 * e.quick; } // 跟得快：线上一道亮光
    else if (e.k === 'jink') { // 它猛一扭头换边：线呼地甩过去，竿梢被带着甩到那一侧，线上的水扫成一片
      this.side.v += e.side * 15; R.sweep(2.2 * e.side); R.pluck(0.8); this.shake(2.2, 3, s); const m = this.end; this.jog(m.x - b.x, m.z - b.z, 0.4); if (R.skimG >= 0) for (let i = 0; i < 6; i++) { R.point(lerp(R.skimG, 1, i / 5), V); spray.toss(V.x, V.z, 5, { R: 0.1, out: 2.8, up: 3.2, r: 0.1, long: 0.05 }); this.st.ocean.foam(V.x, V.z, 0.7, 0.6); } }
    else if (e.k === 'dash0') { (this.crew as unknown as { nose: { v: number } }).nose.v += 1.5; this.sinks(0.5); } else if (e.k === 'puffed') { this.puff = 0; (this.crew as unknown as { nose: { v: number } }).nose.v -= 1.9; this.sinks(0.9); this.cough(); }
    else if (e.k === 'shove') { this.jog(b.shoveX, b.shoveZ, 0.7 * e.v); this.sinks(-0.5 * e.v); }
    else if (e.k === 'slip') { this.trip = 0; this.lift = -1; this.rod.v -= 14; this.rod.x = Math.min(this.rod.x, 0.3); this.reb.v += 5; this.lash.x = this.lash.v = 0; R.spill(3.4); this.jog(e.x - b.x, e.z - b.z, -1); this.sinks(0.9); this.shake(3, 3, s); }
    else if (e.k === 'hopbait') { this.jerk = 1; R.pluck(0.5); } else if (e.k === 'grab') { this.jerk = 0.6; R.pluck(0.7); } else if (e.k === 'jolt') R.pluck(0.4 + 0.5 * e.v); else if (e.k === 'burst') R.pluck(1); else if (e.k === 'surge') R.pluck(s.rope.reeling ? 1 : 0.35); else if (e.k === 'red') { R.pluck(0.7); this.reb.v -= 2.5; } else if (e.k === 'hoist') { // 竿从前弯猛甩到身后，线上挂的水整条崩出来，船头往鱼那边一栽
      this.lift = 0; this.lift0 = clamp(this.st.angler.rig?.p.rp ?? 1, 0.4, 1.5); this.lash.x = -Math.max(0.35, this.rod.x); this.lash.v = -6; this.jerk = 0; R.pluck(1); const m = this.end; this.jog(m.x - b.x, m.z - b.z, 1.1); this.sinks(1.4); for (let i = 1; i < 22; i++) { R.point(i / 22, V); spray.drip(V.x, V.y, V.z, 0.7, 0, 4.5 + 3 * rnd(), 0, 3, true); if (i % 3 === 0) pops.add({ x: V.x, y: V.y, z: V.z, vy: 2, g: 8, kind: P.spark, r0: rr(0.3, 0.55), r1: 0.05, life: rr(0.22, 0.4), a: WHITE, b: AQUA, rot: rnd(), up: 1.5, free: true }); } } else if (e.k === 'loosen') { if (s.rope.reeling) { R.pluck(1); this.reb.v -= 4; this.shake(2.5, 3, s); } } else if (e.k === 'ram' && b.vy > 7) { this.fling = 0; this.roll = Math.sign(b.spin) || 1; }
    else if (e.k === 'letgo') { this.lost = 0; R.loose(); const k = s.skiff; pops.add({ x: k.x, y: 1.5, z: k.z, kind: P.soft, r0: 0.2, r1: 1, life: 0.3, a: WHITE, b: AQUA, up: 1.5, free: true }); for (let i = 5; i < 10; i++) { R.point(i / 10, V); spray.drip(V.x, V.y, V.z, 1.2, 0, 1.5, 0, 2, true); } } // 那头松了手，绳子甩着水弹回来，人往后坐个空
    else if (e.k === 'taut') { R.pluck(0.45 + 0.55 * e.v); this.reb.v -= 3 + 5 * e.v; if (s.t - this.shed < 0.5) return; this.shed = s.t; for (let i = 1; i < 8; i++) { R.point(i / 8, V); spray.drip(V.x, V.y, V.z, 0.6, b.vx * 0.3, 1.5 + 1.5 * e.v, b.vz * 0.3, 2 + Math.round(2 * e.v), true); } } // 猛地绷直，绳上挂着的水整条崩出来
    else if (e.k === 'snap') this.part(s);
    else if (e.k === 'free') { R.loose(); this.reb.v += 5; this.jog(-this.aim.x, -this.aim.z, 0.6); for (let i = 3; i < 10; i++) { R.point(i / 10, V); spray.drip(V.x, V.y, V.z, 1, 0, 1.6, 0, 2, true); } } // 自己松的手：线软软地弹回来
    else if (e.k === 'spit') { this.lost = 0; R.snap(); R.point(0.62, V); pops.add({ x: V.x, y: V.y + 0.2, z: V.z, kind: P.rays, r0: 0.5, r1: 3.2, life: 0.36, a: WHITE, b: [1, 0.2, 0.2], w: 13, up: 1.5, free: true }); spray.drip(V.x, V.y, V.z, 3, 0, 3, 0, 14, true); }
    else if (e.k === 'wrap') { // 绳子搭上石头了：一圈短光、一蓬水珠，叫人看见它真能绕上去
      R.pluck(0.35); const w = s.rope.wraps.find((q) => q.rock.x === e.x && q.rock.z === e.z), r = w ? w.rock.r + 0.3 : 2, a = w ? w.a0 + w.side * w.arc * 0.5 : Math.atan2(b.z - e.z, b.x - e.x), x = e.x + Math.cos(a) * r, z = e.z + Math.sin(a) * r, up = r * 2 + 1;
      pops.add({ x: e.x, y: 1.2, z: e.z, kind: P.ring, flat: true, r0: r * 0.95, r1: r * 1.9, life: 0.42, a: WHITE, b: AQUA, w: 0.13, up, free: true }); pops.add({ x, y: 1.25, z, kind: P.spark, r0: 0.7, r1: 1.9, life: 0.34, a: WHITE, b: AQUA, up, free: true }); spray.toss(x, z, 18, { R: 0.15, out: 4.2, up: 4.6, r: 0.11, y: 1.2, dir: a, arc: 2.6, free: true });
    }
  }
}
