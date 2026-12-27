// 抛竿与搏鱼：瞄准 → 蓄力 → 飞线 → 等口 → 搏鱼 → 起鱼卡片，然后回到瞄准，一竿接一竿。
import { t as tr } from '../i18n';
import * as THREE from 'three';
import { clamp, damp, lerp, seaY, wrapPi } from '../core/math';
import { Rng } from '../core/rng';
import type { EnvState } from '../core/types';
import { BAIT_MAP } from '../data/baits';
import { SPECIES_MAP } from '../data/species';
import { createFight, copyView, lerpView, makeView, STEP_ } from './fightdeps';
import type { FightEvent, FightInput, FightModule, FightResult, FightSetup, FightSimApi, FightState, FishInstance, Loadout } from '../sim/fight/api';
import type { Pt } from '../ui/api';
import { oddsOf } from '../sim/fight/index';
import { giantModule } from '../sim/giants/index';
import { namedModule } from '../sim/named/index';
import { NAMED_MAP, isNamed } from '../data/named/index';
import { createNamedView, type NamedView } from '../render/named';
import { lightGallery } from '../render/land/parts/landmark';
import { KUN, STAND } from '../sim/giants/atlas';
import type { FrameInfo } from '../render/engine';
import type { BiteQuery } from '../world/api';
import { biteQuery, dailyRun, locate } from '../world/ecology';
import { zoneAt } from '../world/chart';
import { createFightView, type FightView } from '../render/fightview';
import { createCastView, type CastView } from '../render/boat/cast';
import { createFish } from '../render/fish/index';
import { createGiantView } from '../render/giants/index';
import { createHeadliner, type HeadlinerView } from '../render/giants/headliner';
import type { GiantView } from '../render/api';
import { Feel } from './feel';
import { Loom } from './loom';
import type { Game } from './game';
import { isGiant, isLord } from './story';
import { Tutor } from './tutor';

export type CastPhase = 'aim' | 'power' | 'fly' | 'wait' | 'fight' | 'end';
export interface FightOpts { modules?: FightModule[]; skipBite?: boolean; noChain?: boolean; onEnd?: (r: FightResult, s: FightState) => boolean | Promise<boolean>; assist?: number; resume?: number; env?: EnvState; loadout?: Loadout; note?: string; predators?: FightSetup['predators']; moves?: FightSetup['moves']; carry?: FightSetup['carry']; at?: { x: number; z: number }; music?: string; hints?: FightSetup['hints']; seed?: number; /** 不带主线的手法熟练与图鉴熟悉 */ bare?: boolean; /** 练习场的快慢：真实时间流过多少给模拟 */ pace?: number }
export class Angling {
  phase: CastPhase = 'aim'; yaw = 0; depth = 4; power = 0; dist = 12; sim: FightSimApi | null = null; view: FightView | null = null; giant: GiantView | null = null; rule: NamedView | null = null; private evs: FightEvent[] = []; private skillFx = new Map<string, string>();
  private t = 0; private dir = 1; private hold = false; private hook = new THREE.Vector3(); private wait = 0; private pending: FishInstance | null = null; private q: BiteQuery | null = null; private prev = makeView(); private shown = makeView(); private acc = 0; private opt: FightOpts = {}; private rng = new Rng(7); private endT = 0; private carry: FightSetup['carry']; private tableT = 0; private table: { sp: string; known: boolean; p: number }[] = []; private from = new THREE.Vector3(); private closing = false; private ripple = 0; private lastFish: FishInstance | null = null; private cut = false; private stolen = false; tier = 0;
  readonly feel = new Feel(); readonly tutor = new Tutor(() => this.g.ui); private slow = 1; private inp: FightInput | null = null;
  constructor(private g: Game) {}
  private get floor() { return this.g.st.depthAt(this.hook.x, this.hook.z); }
  private hookPos(yaw: number, d: number) { const b = this.g.sail.s; return { x: b.x - Math.sin(yaw) * d, z: b.z - Math.cos(yaw) * d }; }
  enter() {
    const g = this.g; g.sail.s.throttle = 0; g.input.stopGear(); this.rng = new Rng((g.progress.s.seed ^ Math.floor(g.progress.s.playtime * 97)) >>> 0); this.yaw = g.sail.s.yaw; this.dist = 14; const h = this.hookPos(this.yaw, 14), fl = g.st.depthAt(h.x, h.z); if (this.depth > fl - 0.3 || this.depth < fl * 0.12) this.depth = clamp(fl * 0.55, 0.8, 40); this.carry = undefined; this.again();
    // 船头若正对着岸，转到水深的一边
    if (fl < 1.2) for (const a of [0.6, -0.6, 1.2, -1.2, 1.9, -1.9, 2.6, -2.6, Math.PI]) { const p = this.hookPos(this.yaw + a, 14); if (g.st.depthAt(p.x, p.z) > 2) { this.yaw = wrapPi(this.yaw + a); break; } }
    this.look(true);
  }
  again() { this.tutor.reveal(this.g.hudN); this.cv?.cancel(); this.phase = 'aim'; this.power = 0; this.hold = true; this.closing = false; this.tableT = 0; this.g.ui.mode('cast'); this.g.input.setMode('cast'); this.g.cam.to('cast', 0.8); this.g.st.line.on = false; this.g.st.boat.setLure('none'); this.g.audio.scene(this.g.seaMusic()); this.g.audio.calm?.(true); }
  leave() { this.drop(); if (this.g.prologue) this.again(); else this.g.toSail(); }
  /** Headliner 与 Legends 的行头和登场。鱼链会半路换成另一条，所以认的是此刻弦上这条的种类 */
  private dress: HeadlinerView | null = null; private dressed = '';
  private readonly whoAt = new THREE.Vector3(); private wear(sp: string) { if (sp === this.dressed) return; const st = this.g.st; this.dressed = sp; this.dress?.dispose(); this.dress = createHeadliner(sp, { engine: st.engine, ocean: st.ocean, fx: st.fx }); }
  /** 收掉一场搏鱼的画面 */
  private loom: Loom | null = null;
  drop() { const g = this.g, st = g.st; this.awe = 0; this.loom?.dispose(); this.loom = null; this.feel.reset(); this.tutor.end(); g.ui.teach?.(null); /* 剪线、被剧情打断时教学条还亮着，不收就跟到抛竿画面里 */ g.audio.calm?.(false); this.cv?.cancel(); this.phase = 'aim'; this.pending = null; if (this.view) { this.view.dispose(); this.view = null; g.cam.grab(); } this.giant?.dispose(); this.giant = null; this.dress?.dispose(); this.dress = null; this.dressed = ''; this.rule?.dispose(); this.rule = null; this.sim = null; st.fighting = false; st.line.on = false; st.boat.dip = 0; st.boat.setLure('none'); st.boat.hullOn = true; this.lift = 0; this.perchAt = null; this.hushed = false; g.audio.line(false); st.ocean.features.length = 0; }
  get fighting() { return this.phase === 'fight' || this.phase === 'end'; }
  /** 一份此刻此地的咬钩条件 */
  query(rng = this.rng): BiteQuery {
    const g = this.g, s = g.progress.s, lo = g.progress.loadout(g.buffs()), bait = lo.bait ? BAIT_MAP.get(lo.bait.id) : null, day = dailyRun(g.st.region, s.day, s.seed), h = this.hook, zone = zoneAt(g.st.region, h.x, h.z, g.env.s), boost: Record<string, number> = { ...g.st.life.boostAt(h.x, h.z) }; if (day && zone?.id === day.zone.id) for (const k in day.boost) boost[k] = (boost[k] ?? 1) * day.boost[k]!;
    const want = g.progress.quests().flatMap((v) => { const t = v.state === 'active' ? v.def.steps[v.step]?.goal : null; return t && (t.g === 'catch' || t.g === 'free') && t.sp ? [t.sp] : []; });
    return biteQuery({ region: g.st.region, x: h.x, z: h.z, field: { depthAt: g.st.depthAt }, depth: this.depth, bait: bait ? { id: bait.id, tags: bait.tags, size: bait.size } : null, env: g.env.s, rng, stats: lo.stats, flags: g.progress.seaFlags(), boost, seen: (sp) => s.dex[sp]?.n ?? 0, rivals: g.progress.rivalsIn(g.st.region.id), want });
  }
  private look(force = false) { const p = this.hookPos(this.yaw, this.phase === 'power' ? this.dist : 15); if (this.phase === 'aim' || this.phase === 'power') this.hook.set(p.x, 0, p.z); if (!force && this.tableT > 0) return; this.tableT = 0.7; const q = this.query(), w = this.g.eco.water({ ...q, seen: undefined }); this.q = q; this.table = w.top.slice(0, 5).map((x) => ({ sp: x.sp, known: (this.g.progress.s.dex[x.sp]?.seen ?? 0) > 0, p: x.p })); }
  act(a: string): boolean {
    if (a === 'depth-') { this.depth = Math.max(0.6, this.depth - Math.max(0.5, this.floor * 0.08)); this.tableT = 0; return true; } if (a === 'depth+') { this.depth = Math.min(Math.max(0.7, this.floor - 0.3), this.depth + Math.max(0.5, this.floor * 0.08)); this.tableT = 0; return true; }
    if (a === 'reelin') { if (this.phase === 'wait' || this.phase === 'fly') { this.g.audio.play('cast.reset'); this.again(); } else if (this.phase === 'aim') this.leave(); return true; } if (a === 'cut' && this.sim && this.phase === 'fight') { this.cut = true; return true; } return false;
  }
  /** 直接开打（剧情、奇遇、天物、远航）。hook 缺省在船前 */
  start(fish: FishInstance, o: FightOpts = {}) {
    const g = this.g, b = g.sail.s, s = g.progress.s, set = g.ui.settings; this.opt = o; this.lastFish = fish; if (o.at) this.hook.set(o.at.x, 0, o.at.z); else if (!this.q || !this.fighting && this.phase !== 'wait') { const p = this.hookPos(this.yaw || b.yaw, 14); this.hook.set(p.x, 0, p.z); }
    const lo = o.loadout ?? g.progress.loadout(g.buffs()), floor = Math.max(1, this.floor), q = this.q ?? this.query(), mod = giantModule(fish.sp), nm = namedModule(fish.sp), modules = [...(mod ? [mod] : []), ...(nm ? [nm] : []), ...(o.modules ?? []), ...(o.bare ? [] : [this.tutor.mercy, ...(g.prologue && this.tutor.coach ? [this.tutor.coach] : [])])];
    const setup: FightSetup = { fish, loadout: lo, env: o.env ?? { ...g.env.s }, region: g.st.region.id, seed: o.seed ?? this.rng.int(1, 1e9), boat: { x: b.x, z: b.z, yaw: b.yaw }, hook: { x: this.hook.x, z: this.hook.z, depth: clamp(this.depth, 0.5, floor) }, floor, skipBite: o.skipBite, predators: this.extra?.chain ?? o.predators ?? (o.noChain || mod || nm ? undefined : (chain, rng) => g.eco.predators(chain, { ...q, rng, env: g.env.s }, lo.gear)),
      obstacles: g.st.obstacles, depthAt: g.st.depthAt, assist: this.extra?.assist ?? o.assist ?? (set.slow ? 1.4 : g.ui.isTouch ? 1.2 : 1), latency: set.latency || g.audio.latency || 0, hints: o.hints === 'none' ? 'none' : set.hints, fam: o.bare ? {} : s.fam, known: o.bare ? 0 : g.progress.mastery(fish.sp).n, moves: o.moves, carry: o.carry ?? this.carry, resume: o.resume ? { phase: o.resume, hp: g.progress.fx('resume') || undefined } : undefined, taught: new Set(s.taught), modules };
    this.sim = createFight(setup); this.feel.reset(); this.feel.calm = set.calm; this.slow = 1; this.inp = null; g.audio.calm?.(false); g.st.boat.sweet?.set(lo.stats.sweetLo, lo.stats.sweetHi); this.acc = 0; this.prev = makeView(); this.shown = makeView(); copyView(this.prev, this.sim.state); this.phase = 'fight'; this.endT = 0; this.closing = false; this.cut = this.stolen = false; this.tier = fish.tier;
    this.skillFx.clear(); for (const a of [...lo.actives, ...(lo.ult ? [lo.ult] : [])]) if (a.def.fx) this.skillFx.set(a.def.id, a.def.fx);
    this.view?.dispose(); this.giant?.dispose(); this.rule?.dispose(); this.rule = nm ? createNamedView({ engine: g.st.engine, ocean: g.st.ocean, fx: g.st.fx, createFish, species: (id) => SPECIES_MAP.get(id)!, calm: () => g.ui.settings.calm }) : null; this.giant = mod ? createGiantView(fish.sp, { engine: g.st.engine, ocean: g.st.ocean, sky: g.st.sky, land: g.st.land, fx: g.st.fx, region: g.st.region, createFish }) : null; this.dressed = ''; this.wear(fish.sp); g.st.fighting = true;
    this.view = createFightView({ engine: g.st.engine, ocean: g.st.ocean, boat: g.st.boat, fx: g.st.fx, sky: g.st.sky, beam: g.st.ship.beam, ride: g.st.ride, species: (id) => SPECIES_MAP.get(id)!, external: { pose: g.st.pose, angler: g.st.angler, line: g.st.line }, giant: !!this.giant, skim: g.st.region.sea.cloudSea ? 3 : undefined }); this.view.setReduced(set.calm); this.view.shakeK = set.shake ? 1 : 0; this.view.shot = g.st.splitOn ? 'split' : 'auto'; this.hookAt = setup.hook; this.tutor.known(s.fam); this.tutor.quiet = set.hints === 'none' && !g.prologue;
    g.ui.fightStart({ loadout: lo, known: setup.known, fam: s.fam, parts: o.bare ? undefined : this.tutor.start(g.prologue, g.hudN), note: o.note ?? NAMED_MAP.get(fish.sp)?.rule }); g.ui.mode('fight'); g.input.setMode('fight'); g.cam.to('fight', 0); 
    g.story.fightStart(fish.sp); if (!isLord(fish.sp) && !isGiant(fish.sp) && o.skipBite) this.music(fish);
  }
  private music(f: FishInstance) { this.g.audio.scene((this.opt.music as 'fight') ?? (f.tier >= 9 ? 'lord' : f.tier >= 6 || f.big ? 'big' : 'fight')); }

  frame(f: FrameInfo, rdt: number) {
    const g = this.g, st = g.st, live = !g.halt && !g.holding; this.tableT -= rdt;
    if (this.phase === 'fight' || this.phase === 'end') return this.fightFrame(f, rdt, live);
    // 船锚着，随浪晃
    const b = g.sail.s; if (live) { g.sail.tick(rdt, { throttle: 0, steer: 0, anchor: true }, g.sailWorld()); g.st.life.tick(rdt, { x: b.x, z: b.z, speed: 0 }, g.env.s); } st.float({ x: b.x, z: b.z, yaw: b.yaw, speed: b.speed, roll: 0, steer: 0 }, f.dt, { throttle: 0, sail: 0 }); const a = st.angler, L = st.line, i = live ? g.input.cast() : { x: 0, y: 0, hold: false }; a.face = this.yaw; a.lean = [0, 0]; a.reel = 0; a.bend = 0; a.strain = 0; if (!i.hold) this.hold = false;
    if (live && g.input.dragX) this.yaw = wrapPi(this.yaw - g.input.dragX * 0.004);
    if (g.prologue && live) this.tutor.cast(rdt, this.phase === 'aim', i.hold); const canAim = this.phase === 'aim'; if (canAim) { this.yaw = wrapPi(this.yaw - i.x * 1.5 * rdt); if (i.y) { const fl = Math.max(1, this.floor); this.depth = clamp(this.depth - i.y * (1 + fl * 0.35) * rdt, 0.6, Math.max(0.7, fl - 0.3)); this.tableT = Math.min(this.tableT, 0.25); } if (g.input.wheel) this.act(g.input.wheel > 0 ? 'depth+' : 'depth-'); }
    this.t += rdt; const lo = 7, hi = 24 + st.ship.len * 0.5 + 10 * clamp((g.progress.s.lv - 1) / 20);
    switch (this.phase) {
      case 'aim': a.mode = 'idle'; a.k = 0; L.on = false; if (i.hold && !this.hold && !g.input.dragX) { this.phase = 'power'; this.power = 0; this.dir = 1; this.t = 0; g.audio.play('cast.windup'); } if (live && g.input.pressed('KeyR', 'Escape', 'KeyF')) { if (!g.prologue) { this.leave(); return; } if (g.input.pressed('Escape')) g.act('pause'); } this.look(); break;
      case 'power':  this.power = clamp(this.power + this.dir * rdt * 0.95); if (this.power >= 1) this.dir = -1; else if (this.power <= 0) this.dir = 1; this.caster.charge(this.power); this.caster.update(rdt, a, L); this.dist = lerp(lo, hi, this.power); this.look(); if (!i.hold) this.throw(); break;
      case 'fly': if (this.caster.update(f.dt, a, L) === 'sink') this.splash(); break;
      case 'wait': { if (this.caster.phase === 'sink') this.caster.update(f.dt, a, L); else { a.mode = 'wait'; a.k = 1; L.on = true; L.end.set(this.hook.x, st.seaAt(this.hook.x, this.hook.z) - this.depth, this.hook.z); L.tension = 0.18; } L.vib = 0.03; st.boat.dip = 0; if (!live) break; this.wait -= rdt * (g.idleFast ? 3 : 1);
        if ((this.ripple -= rdt) <= 0) { this.ripple = g.rnd(1.6, 3.4); st.ocean.disturb(this.hook.x, this.hook.z, 0.3, 0.05); }
        if (g.input.pressed('KeyR', 'Escape', 'KeyK') || g.input.mouse & 4) { this.act('reelin'); return; }
        if (this.wait <= 0) { if (this.pending) { const fish = this.pending; this.pending = null; this.start(fish); this.music(fish); return; } this.bite(true); } break; }
    }
    g.cam.aim(this.yaw, this.phase === 'aim' ? 15 : this.dist, rdt, this.phase === 'power' ? this.power : this.phase === 'wait' ? 0.55 : 0);
    const bait = g.progress.loadout().bait, fl = Math.max(0.6, this.floor), z = zoneAt(st.region, this.hook.x, this.hook.z, g.env.s);
    g.ui.cast({ state: this.phase as 'aim', power: this.power, depth: Math.min(this.depth, fl), maxDepth: fl, bait: bait ? BAIT_MAP.get(bait.id)?.name ?? null : null, table: this.table, dist: this.dist, zone: z?.name ?? null, vib: this.phase === 'wait' ? 0.05 : 0, bare: g.prologue, named: this.phase === 'aim' || this.phase === 'power' ? g.named.hint(this.q) : null }, rdt);
  }
  private cv: CastView | null = null;
  private get caster() { return (this.cv ??= createCastView(this.g.st.boat, this.g.st.ocean, this.g.st.fx)); }
  private throw() {
    const g = this.g; let d = this.dist; for (; d > 5; d -= 1.5) { const p = this.hookPos(this.yaw, d); if (g.st.depthAt(p.x, p.z) > 0.7) break; } if (d <= 5) { g.ui.toast(tr("That's land. Aim for the wet part."), 'bad'); this.phase = 'aim'; this.hold = true; return; }
    this.dist = d; const p = this.hookPos(this.yaw, d); this.hook.set(p.x, 0, p.z); this.depth = Math.min(this.depth, Math.max(0.6, this.floor - 0.3)); this.caster.start({ x: p.x, z: p.z, depth: this.depth, power: this.power }); this.phase = 'fly'; this.t = 0; g.audio.play('cast.whoosh', { v: 0.6 + 0.4 * this.power }); g.audio.play('cast.fly', { delay: 0.1 }); g.st.boat.setLure('float');
  }
  /** 巨物现名时冻住搏鱼的余下秒数 */ awe = 0;
  private splash() { const g = this.g; this.phase = 'wait'; this.t = 0; g.audio.play('cast.plop'); this.bite(false); if (g.progress.quests().some((q) => q.def.id === 'm9_6' && q.state === 'active')) { g.story.sub('ending_three', { sec: 3 }); this.wait += 9; } }
  private bite(retry: boolean) {
    const g = this.g; this.q = this.query(); const forced = g.nextFish ? g.nextFish(this.q) : g.named.next(this.q); if (forced) { this.pending = forced.fish; this.wait = forced.wait; return; }
    const r = g.eco.roll(this.q); if (!r) { this.wait = 6; this.pending = null; if (retry) g.ui.toast(tr('Nothing yet. Try another depth, or another bait.'), 'info'); return; } this.pending = r.fish; this.wait = Math.max(0.8, (r.wait - 1.6) * (this.power > 0.94 ? 0.75 : 1)); this.rng.next();
  }

  private fightFrame(f: FrameInfo, rdt: number, live: boolean) {
    const g = this.g, st = g.st, sim = this.sim!, v = this.view!; let ev: FightEvent[] = [];
    if (g.input.pressed('KeyV')) g.act('eye');
    if (this.awe > 0) this.awe -= rdt; // 巨物现名：名字没退场之前不出招
    if (live && this.phase === 'fight' && this.awe <= 0) {
      this.acc = Math.min(this.acc + rdt * this.slow, 0.1); const inp = g.input.fight(sim.state); inp.strikeAge = (inp.strikeAge ?? 0) * this.slow; if (this.cut) { inp.cut = true; } if (g.autoplay && this.acc >= STEP_) Object.assign(inp, g.autoplay(sim, inp)); this.inp = { ...inp }; if (!this.opt.bare) this.tutor.touch(inp, sim); let n = 0;
      while (this.acc >= STEP_) { copyView(this.prev, sim.state); sim.step(n++ ? { ...inp, strike: false, skill: 0 } : inp); this.acc -= STEP_; if (sim.state.phase === 'done') break; } if (n) { g.input.ate(); this.cut = false; }
      ev = sim.drain();
    }
    const s = lerpView(this.prev, sim.state, clamp(this.acc / STEP_), this.shown), set = g.ui.settings; this.feel.events(ev, sim.state); if (!this.opt.bare) this.tutor.events(ev); this.slow = this.feel.tick(rdt, sim.state, live) * (live && this.inp && this.phase === 'fight' && !this.opt.bare ? this.tutor.tick(rdt, sim.state, this.inp) : 1) * (this.opt.pace ?? 1); g.timeScale = (live ? sim.state.timeScale : 1) * this.slow;
    st.float({ x: s.boat.x, z: s.boat.z, yaw: s.boat.yaw, speed: s.boat.speed, roll: s.boat.roll, steer: s.boat.steer }, f.dt, { throttle: 0, sail: 0, heel: s.boat.roll });
    const G = s.giant?.d ?? null; this.perch(G, s, f.dt);
    v.setReduced(set.calm); v.shakeK = set.shake ? 1 : 0; v.shot = st.splitOn && !this.dress?.entering ? 'split' : 'auto'; this.giant?.update(f, s); this.rule?.update(f, s); v.drive = 1;
    v.update(f, s, ev, { real: rdt, hook: this.hookAt, skillFx: (id) => this.skillFx.get(id), color: g.lineColor }); if (G?.noline) st.line.on = false; if (G?.alt) st.angler.mode = 'steer'; const hush = (G?.fin ?? -1) > 0 && isGiant(s.fish.sp.id) && (s.fish.sp.id === 'atlas' || s.fish.sp.id === 'crescendo') || !!this.dress?.entering; if (hush !== this.hushed) { this.hushed = hush; g.ui.mode(hush ? 'cine' : 'fight'); } this.wear(s.fish.sp.id); const D = this.dress; if (D) { D.hold = !live || g.story.talking; const was = D.entering; D.who = st.boat.head(this.whoAt); D.update(f, s, v.fish); if (D.entering && v.fish) v.fish.mouth(st.line.end); if (!was && D.entering) { this.awe = Math.max(this.awe, 3.9); g.audio.play('splash.xl', { delay: 0.5 }); g.audio.play('giant.roar', { v: 0.55, delay: 0.7 }); g.audio.play('splash.xl', { rate: 0.8, delay: 3.1 }); } } /* 登场那几秒不出招 */ const h = this.giant?.cam ?? D?.cam; if (h && h.w > 0.001) { const c = st.engine.camera; TC.position.copy(h.pos); TC.lookAt(h.look); c.position.lerp(h.pos, h.w); c.quaternion.slerp(TC.quaternion, h.w); c.fov = lerp(c.fov, h.fov ?? c.fov, h.w); if (h.shake && set.shake && !set.calm) { c.position.x += Math.sin(f.t * 37) * h.shake * 0.12; c.position.y += Math.sin(f.t * 43 + 1) * h.shake * 0.1; } c.updateProjectionMatrix(); c.updateMatrixWorld(); } const co = this.tutor.coach; if (co && !this.loom) this.loom = new Loom(st.engine.scene, st.seaAt); this.loom?.update(co?.dark(s) ?? null, f.dt); const q = co?.shot(s.boat, s.fish, rdt); if (q) { const c = st.engine.camera; TC.position.set(q.x, Math.max(st.pose.y + q.y, q.y), q.z); TC.lookAt(q.lx, st.seaAt(q.lx, q.lz) - 0.6, q.lz); c.position.lerp(TC.position, q.w); c.quaternion.slerp(TC.quaternion, q.w); c.fov = lerp(c.fov, 46, q.w); c.updateProjectionMatrix(); c.updateMatrixWorld(); } this.lens(rdt, s, Math.max(h ? h.w : 0, q ? q.w : 0)); this.evs = ev; this.shownS = s;
    for (const e of ev) { g.story.fight(e, sim.state); if (e.k === 'baitStart') g.audio.play('chain.keep'); if (e.k === 'baitStolen') this.stolen = true; if (e.k === 'bite' && (e.state === 'hooked' || e.state === 'perfect' || e.state === 'late') && !isLord(s.fish.sp.id) && !isGiant(s.fish.sp.id)) this.music(s.fish.inst); if (e.k === 'giant') g.onGiant(e, sim); this.onEvent?.(e, sim); }
    g.story.phases(sim.state); this.script?.(sim, rdt);
    if (sim.state.phase === 'done') { if (this.phase === 'fight') { this.phase = 'end'; this.endT = sim.state.outcome === 'landed' ? 0.45 : sim.state.outcome === 'snapped' ? 1.1 : 0.7; } this.endT -= rdt; if (this.endT <= 0 && !this.closing) { this.closing = true; void this.finish(sim); } }
  }
  /** 正式机位定下来之后：不让岛和礁挡在中间，再把命中那一下的推镜叠上去 */
  private lens(rdt: number, s: FightState, own: number) {
    const st = this.g.st, v = this.view!, c = st.engine.camera, D = s.giant?.d; if (!D?.stand && !D?.alt && own < 0.4) { c.getWorldDirection(V); const p = c.position, f = v.at, b = st.pose, near = Math.min(Math.max(2.5, (f.x - p.x) * V.x + (f.y - p.y) * V.y + (f.z - p.z) * V.z), Math.max(2.5, (b.x - p.x) * V.x + (b.z - p.z) * V.z)); this.g.cam.guard(rdt, near * 0.8 - 1); if (!st.splitOn) this.g.cam.overDeck(rdt, near); }
    const q = this.feel.punch; if (q > 0) { c.fov *= 1 - 0.075 * q; c.rotateZ(this.feel.jolt * 0.03); c.updateProjectionMatrix(); } c.updateMatrixWorld();
  }
  private readonly pts: Parameters<Game['ui']['fight']>[2] & { head?: Pt; parts?: Record<string, Pt>; partR?: Record<string, number>; spot?: Pt } = { fish: [0, 0, 0], boat: [0, 0, 0], tip: [0, 0, 0], decoys: [], predators: [] }; private slots: Record<string, Pt> = {}; private radii: Record<string, number> = {}; private headP: Pt = [0, 0, 0]; private spotP: Pt = [0, 0, 0];
  /** 界面要的屏幕坐标：镜头最后又动过，主要几点按最终相机重投一遍 */
  private points(s: FightState) {
    const g = this.g, st = g.st, v = this.view!, o = this.pts, w = g.canvas.clientWidth || innerWidth, h = g.canvas.clientHeight || innerHeight, G = s.giant, pj = (p: THREE.Vector3, q: Pt) => st.project(p, w, h, q); o.decoys = v.pts.decoys; o.predators = v.pts.predators; pj(v.at, o.fish);
    if (s.move?.decoys) s.move.decoys.forEach((q, i) => { const e = o.decoys[i]; if (!e) return; if (q.real) { V.copy(v.at); } else { const x = s.boat.x - Math.sin(q.bearing) * q.dist, z = s.boat.z - Math.cos(q.bearing) * q.dist; V.set(x, seaY(s.fish.y, st.seaAt(x, z)), z); } pj(V, e); }); s.chain.predators.forEach((q, i) => { const e = o.predators[i]; if (e) pj(V.set(q.x, seaY(q.y, st.seaAt(q.x, q.z)), q.z), e); });
    pj(st.boat.head(V), o.boat); pj(st.tip, o.tip);
    o.head = undefined; if (!G && v.fish && s.fish.hooked) { const L = s.fish.sp.look; v.fish.mouth(V); V.y = Math.max(V.y, v.at.y) + s.fish.inst.len * (L.h ?? 0.22) * 0.55; o.head = pj(V, this.headP); }
    o.parts = undefined; if (G) for (const k in G.parts) { const p = G.parts[k]!, far = st.engine.camera.position.distanceTo(V.set(p.x, p.y, p.z)); (o.partR ??= this.radii)[k] = (clamp(p.r, far * 0.022, far * 0.075) / (far * Math.tan((st.engine.camera.fov * Math.PI) / 360))) * h * 0.5; (o.parts ??= this.slots)[k] = pj(V.set(p.x, seaY(p.y, st.seaAt(p.x, p.z)), p.z), (this.slots[k] ??= [0, 0, 0])); }
    const m = s.move; o.spot = undefined; if (m?.tech === 'steer' && m.heading !== undefined && m.phase !== 'end') { const d = 26 + st.ship.len, x = s.boat.x - Math.sin(m.heading) * d, z = s.boat.z - Math.cos(m.heading) * d; o.spot = pj(V.set(x, st.seaAt(x, z) + 0.4, z), this.spotP); } // 该把船开去的那一点，水面上亮着
    return o;
  }
  private perchAt: ReturnType<typeof lightGallery> | null = null;
  /** 归岛灯塔的外廊：多高、塔放大了几倍，都问造塔的那一份。塔会随修缮变高，每场开头量一次 */
  private gallery() { const g = this.g, d = g.st.region.islands.find((i) => i.kind === 'home' && Math.hypot(i.x - KUN.ix, i.z - KUN.iz) < 1); return (this.perchAt ??= lightGallery(KUN, d?.r ?? 230, clamp(g.progress.s.home.beacon ?? 0, 0, 5), (x, z) => g.st.land.heightAt(x, z))); }
  private lift = 0; private hushed = false;
  /** 天物把人搬离水面：stand 站在灯塔廊上（船不在画里），alt 船飞在天上。升空从浪上慢慢接过去 */
  private perch(d: Record<string, number> | null, s: FightState, dt: number) {
    const st = this.g.st, p = st.pose; st.boat.hullOn = !d?.stand; this.lift = d?.alt ? Math.min(1, this.lift + dt / 3) : 0;
    if (d?.stand) { const at = this.gallery(), far = (3.1 * at.k) / Math.hypot(STAND[0] - KUN.x, STAND[2] - KUN.z); /* 站在灯室与栏杆当中 */ d.sy = at.y; d.sk = at.k; d.sx = KUN.x + (STAND[0] - KUN.x) * far; d.sz = KUN.z + (STAND[2] - KUN.z) * far; const q = st.ship.stand, c = Math.cos(s.viewYaw), n = Math.sin(s.viewYaw); p.x = d.sx! - (q[0] * c + q[2] * n); p.y = d.sy! - q[1]; p.z = d.sz! - (q[2] * c - q[0] * n); p.yaw = s.viewYaw; p.pitch = p.roll = p.speed = 0; }
    else if (d?.alt) { const k = this.lift * this.lift * (3 - 2 * this.lift); p.y = lerp(p.y, d.alt, k); p.pitch = lerp(p.pitch, d.pitch ?? 0, k); p.roll = lerp(p.roll, d.bank ?? 0, k); p.speed *= 1 - k; }
  }
  /** 相机与船都就位之后：界面、声音 */
  late(rdt: number) {
    const g = this.g, v = this.view, s = this.shownS; if (!v || !s || !this.sim || !this.fighting) return; const ev = this.evs, p = this.points(s); if (!this.hushed) g.ui.fight(s, ev, p, rdt); for (const e of ev) g.audio.fight(e, this.sim.state); this.evs = [];
    g.audio.line(this.phase === 'fight' && !g.ui.modal, { note: s.line.note, tension: s.line.tension, vib: s.line.vib, pan: clamp((p.fish[0] / Math.max(1, innerWidth)) * 2 - 1, -1, 1) * 0.7, reel: s.line.reelSpeed });
  }
  private shownS: FightState | null = null; private hookAt = { x: 0, z: 0, depth: 3 };
  /** 剧情脚本挂钩：每帧与每个事件 */
  script: ((sim: FightSimApi, dt: number) => void) | null = null; onEvent: ((e: FightEvent, sim: FightSimApi) => void) | null = null;
  private async finish(sim: FightSimApi) {
    const g = this.g, r = sim.result(), s = sim.state, b = s.boat, o = this.opt; g.timeScale = 1; g.sail.place(b.x, b.z, b.yaw); this.yaw = s.viewYaw; this.carry = { jin: r.end.jin * (g.progress.fx('keepJin') || 0.5), res: Object.fromEntries(Object.entries(r.end.res).map(([k, v]) => [k, v * 0.5])) };
    const done = () => this.drop();
    if (o.onEnd) { if (await o.onEnd(r, s)) { done(); return; } }
    if (isNamed(s.fish.sp.id)) { const fish = s.fish.inst, x = await g.named.done(r, s, done); if (x.then === 'retry') this.start(fish, { ...o, skipBite: true, resume: x.phase }); else if (x.then === 'leave') this.leave(); else this.again(); return; }
    if (!g.prologue && !o.bare && (g.progress.s.flags.hud_n ?? 9) < 9) g.story.flag('hud_n', g.progress.s.flags.hud_n! + 1); // 又打完一条，下一条多露一样
    const at = { region: g.st.region.id, zone: locate(g.st.region, this.hook.x, this.hook.z, this.floor, g.env.s).zone?.id, env: g.env.s, fish: this.lastFish ?? undefined }, ev = g.progress.addCatch(r, at); g.story.events(ev); g.save('catch');
    const top = r.links[r.links.length - 1], spId = (top?.inst ?? r.lost ?? this.lastFish)?.sp ?? '';
    if (r.outcome === 'landed' && top) {
      const c = ev.find((e) => e.k === 'chain'), held = g.progress.s.hold.find((h) => h.uid === top.inst.uid), can = !!held && top.inst.tier < 9;
      const pick = await g.ui.catchCard({ fish: top.inst, quality: top.quality, events: ev, value: held ? g.progress.sellValue(held) : undefined, chain: r.links, chainName: c?.k === 'chain' ? c.name : undefined, perfect: r.misses === 0, ship: g.progress.s.ship, actions: [{ id: 'again', label: tr('Cast again'), main: true }, ...(g.prologue ? [] : [{ id: 'leave', label: tr('Pack up') }]), ...(can ? [{ id: 'free', label: tr('Let it go') }] : [])] });
      done(); g.show(ev); if (pick === 'free') { const e = g.progress.run({ c: 'free', uid: top.inst.uid }); g.apply(e); g.audio.play('release'); g.st.fx.play('splash', V.set(b.x + 2, g.st.seaAt(b.x + 2, b.z), b.z), { v: 0.6 }); g.story.sub('first_free'); } g.story.landed(spId); if (pick === 'leave') this.leave(); else this.again(); return;
    }
    if (r.outcome === 'released') { done(); g.show(ev); if (isGiant(spId)) { g.story.landed(spId); this.leave(); } else { g.story.sub('first_free'); this.again(); } return; } // 天物没有抄起这回事，松手就是赢
    if (r.outcome === 'left' || r.outcome === 'spooked') { done(); g.show(ev); g.ui.toast(r.outcome === 'left' ? tr('It got bored and left.') : tr('You scared it off.'), 'info'); this.again(); return; }
    g.story.lost(spId, r.outcome === 'snapped'); const ck = g.progress.s.checkpoint, lost = r.lost ?? this.lastFish!, sp = SPECIES_MAP.get(lost.sp)!, pick = await g.ui.loss({ outcome: r.outcome, fish: lost, chain: r.links, events: ev, checkpoint: ck && ck.sp === lost.sp ? { phase: ck.phase, phases: s.giant ? Math.max(3, s.giant.phase) : 3, hp: Math.min(1, g.progress.fx('resume')) } : undefined, stolen: this.stolen }); void sp;
    done(); g.show(ev); if (pick === 'retry' && ck) { this.start(lost, { ...o, skipBite: true, resume: ck.phase }); return; } if (pick === 'leave') this.leave(); else this.again();
  }
  odds(f: FishInstance) { return oddsOf(f.pow, this.g.progress.loadout().gear); }
  /** 开场等脚本：固定来吃饵的是谁、判定放宽多少 */
  extra: { chain(): FishInstance[]; assist: number } | null = null;
}
const V = new THREE.Vector3(), TC = new THREE.PerspectiveCamera();
