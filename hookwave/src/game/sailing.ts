// 航行：开船、海上活物、奇遇、找东西、靠港提示、自动航行、罗盘标记。
import { T, list, t as tr } from '../i18n';
import { depthText } from '../ui/dom';
import { keyName } from '../ui/keymap';
import { clamp, hypot2 } from '../core/math';
import { Rng, hash } from '../core/rng';
import type { FishZone } from '../core/types';
import { bottleFlag, nextBottle } from '../data/bottles';
import { BAITS } from '../data/baits';
import type { Encounter } from '../data/encounters';
import { FINDS, npcAt, sameHarbor } from '../data/quests/index';
import type { Bottle, Goal } from '../data/quests/types';
import { NPCS } from '../data/npcs';
import { makeFish } from '../sim/fight/index';
import type { LifeView } from '../render/fx/life';
import { createFish } from '../render/fish/index';
import { SPECIES_MAP } from '../data/species';
import type { FrameInfo } from '../render/engine';
import { zoneAt, secretOpen } from '../world/chart';
import { blocked, createSeaPacer, openFind, pickEncounter, resolve, type EncCtx, type EncResult } from '../world/encounter';
import { fadeOf } from '../world/life';
import { bearing } from '../world/sail';
import type { LifeEnt } from '../world/api';
import type { HarborView } from '../render/api';
import { createFindView, type FindView } from '../render/finds';
import { sight } from './perks';
import type { Game } from './game';

interface Find { key: string; id: string; name: string; x: number; z: number; view: FindView; quest: string }
/** 手上的事压成一行：任务名、这一步、做了几个 */
const objective = (name: string, text: string, p?: [number, number]) => { const n = p && p[1] > 1 ? p : null; return name === text ? (n ? T`${text} (${n[0]}/${n[1]})` : text) : n ? T`${name}: ${text} (${n[0]}/${n[1]})` : T`${name}: ${text}`; };
interface Mark { x: number; z: number; kind: string; label?: string; main?: boolean }
/** 放走它之后，原处会变成什么样 */
const LEAVE: Record<string, string> = { mossback: tr('When Mossback goes, Odile goes too.'), caldera: tr("One big breath out, and this won't be the same mountain."), whiteout: tr("When this iceberg rolls over, it won't be here anymore.") };
export class Sailing {
  private lives = new Map<number, LifeView>(); private deps = { createFish, species: (id: string) => SPECIES_MAP.get(id)! }; private finds = new Map<string, Find>(); private zone: FishZone | null = null; private slow = 0; private marks: Mark[] = []; private pacer = createSeaPacer(1); private watchT = 0; private near: HarborView | null = null; private hint: { t: string; until: number } | null = null; private T = 0; private rev = -1; private askRev = -1; private turn = false; private lastBottle = false; /** 夜市船就在边上、或还在它摊上：换它的曲子。partyT 是上船到开摊之间的空当 */ party = false; private partyT = 0; private arriving: string | null = null; private lift = 0; watching: { text: string; k: number } | null = null; goal: { x: number; z: number; name: string } | null = null;
  constructor(private g: Game) {}
  reset() { for (const v of this.lives.values()) v.dispose(); this.lives.clear(); for (const f of this.finds.values()) f.view.dispose(); this.finds.clear(); this.zone = null; this.near = null; this.rev = -1; this.pacer = createSeaPacer(this.g.progress.s.seed + this.g.progress.s.day); this.goal = null; this.party = false; this.partyT = 0; }
  say(t: string, sec = 5) { this.hint = { t, until: this.T + sec }; }
  get place() { return this.zone; }

  frame(f: FrameInfo, rdt: number) {
    const g = this.g, st = g.st, live = !g.halt && g.mode === 'sail', s = g.sail.s; this.T += rdt; g.timeScale = 1; if (live) this.partyT -= rdt; const party = this.partyT > 0 || (live && st.life.ents.some((e) => e.kind === 'mirage' && hypot2(e.x - s.x, e.z - s.z) < (this.party ? 150 : 110))); if (party !== this.party && (live || party)) { this.party = party; if (g.mode === 'sail') g.audio.scene(g.seaMusic()); }
    let inp = live ? g.input.sail() : { throttle: 0, steer: 0 }; if (live && st.pilot.active) { const haul = !!g.ui.touch.haul; if (haul || Math.abs(inp.steer) > 0.3 || g.input.pressed('KeyW', 'KeyS', 'ArrowUp', 'ArrowDown', 'KeyX')) { st.pilot.cancel(); this.goal = null; g.ui.toast(tr('You have the wheel.'), 'info'); if (!haul) g.input.setGear(clamp(s.throttle, 0, 1)); /* 手正拉着帆位，就听手的 */ } else { const d = st.pilot.drive(s, rdt, g.sail.vmax); inp = d; if (d.done) { g.input.stopGear(); const to = this.arriving; this.goal = null; this.arriving = null; g.ui.toast(tr("We're here."), 'good'); if (to) g.enterHarbor(to); } } }
    if (live) { g.sail.tick(rdt, inp, g.sailWorld()); if (s.bump! > 0.6) { g.audio.play('boat.bump', { v: clamp(s.bump! / 6, 0.2, 1) }); g.cam.kick(clamp(s.bump! * 0.09, 0, 0.6)); } if (s.aground > 0.4 && this.lift <= 0) { this.lift = 6; g.audio.play('boat.aground'); } this.lift -= rdt; }
    st.float({ x: s.x, z: s.z, yaw: s.yaw, speed: s.speed, roll: 0, steer: s.steer }, f.dt, { throttle: s.throttle, sail: s.sail, heel: s.heel }); st.wakes(f.dt); const a = st.angler; a.mode = Math.abs(s.speed) > 0.4 || s.throttle ? 'steer' : 'idle'; a.lean = [0, 0]; a.bend = 0; a.reel = 0; a.k = 0; a.face = s.yaw; st.line.on = false;
    const R = st.ride; if (R.slam! > 0.12) { g.audio.play('boat.slam', { v: R.slam }); g.cam.kick(R.slam! * 0.3); const b = st.boat.marks.bow; st.fx.play('spray', b, { v: 0.5 + R.slam!, dir: DIR.set(-Math.sin(s.yaw), 0.4, -Math.cos(s.yaw)) }); st.ocean.foam(b.x, b.z, 1.6, R.slam!); } if (R.wet! > 0.2) st.fx.lens.hit(R.wet!);
    if (live) { st.life.tick(rdt, { x: s.x, z: s.z, speed: s.speed }, g.env.s); this.nature(false); if (this.pacer.tick(rdt, Math.abs(s.speed) > 3) && g.story.idle && this.T > 40) this.meet(); }
    this.life(f); this.slow -= rdt; if (this.slow <= 0) { this.slow = 0.25; this.scan(); } for (const q of this.finds.values()) q.view.update(f, q.x, st.seaAt(q.x, q.z), q.z);
    if (live) { this.watch(rdt); this.keys(); }
    g.cam.look(g.input.dragX, g.input.dragY, g.input.wheel, rdt, Math.abs(s.speed) > 1); if (g.mode !== 'harbor') g.cam.sail(rdt);
    if (g.mode === 'sail') this.hud(rdt);
  }
  /** 鸟、鱼群、瓶子……的画面 */
  life(f: FrameInfo) {
    const st = this.g.st, ents = st.life.ents, c = st.engine.camera.position; for (const e of ents) { let v = this.lives.get(e.id); const d = hypot2(e.x - c.x, e.z - c.z), far = e.kind === 'mirage' || e.kind === 'waterspout' || e.kind === 'meteor' || e.kind === 'ghostship' ? 900 : 380; if (!v) { if (d > far) continue; v = st.fx.createLifeView(e.kind, this.deps); this.lives.set(e.id, v); } v.object.visible = d < far * 1.1; if (v.object.visible) v.update(e, f, fadeOf(e)); }
    for (const [k, v] of this.lives) if (!ents.some((e) => e.id === k)) { v.dispose(); this.lives.delete(k); }
  }
  /** 天象与活物的声画。quiet：搏鱼、抛竿时不出提示 */
  nature(quiet: boolean) {
    const g = this.g, st = g.st; for (const e of st.life.drain()) {
      if (e.k === 'notice') { if (quiet) continue; this.say(e.text, 6); if (e.ent.kind === 'birds') g.audio.play('gull', { v: 0.6 }); if (e.ent.kind === 'mirage' && g.story.first('first_mirage')) { /* 近了再说 */ } }
      else if (e.k === 'cue') { const s = g.sail.s, d = hypot2(e.x - s.x, e.z - s.z), v = clamp(1.1 - d / 260) * e.v, pan = clamp(Math.sin(g.cam.orbit.yaw + s.yaw - bearing(s.x, s.z, e.x, e.z)), -1, 1); if (v > 0.03) { const id = { blow: 'whale.blow', splash: 'splash.m', impact: 'splash.xl', brush: 'boat.creak', dolphin: 'splash.s', dive: 'gull' }[e.id]; g.audio.play(id, { v, pan, delay: Math.min(1.2, d / 340) }); if (e.id === 'dolphin' && Math.random() < 0.35) g.audio.play('dolphin', { v, pan }); } if (e.id === 'impact' || e.id === 'splash') { st.ocean.disturb(e.x, e.z, 1 + e.v * 5, 0.5 + e.v); st.ocean.foam(e.x, e.z, 1 + e.v * 5, 0.6); } if (e.id === 'brush') g.cam.kick(0.35); }
    }
    for (const e of g.env.drain()) {
      if (e.k === 'slot' || e.k === 'weather') { if (quiet) { if (!g.angling.fighting) g.ui.toast(e.text, 'info'); } else this.say(e.text, 5); if (e.k === 'slot' && e.slot === 'night') g.story.talk('first_night'); if (e.k === 'weather' && e.id === 'storm') g.story.talk('first_storm'); }  else if (e.k === 'bolt') { const s = g.sail.s; st.sky.bolt(s.x + e.dx, s.z + e.dz); g.audio.play(e.dist < 500 ? 'thunder.near' : 'thunder.far', { v: clamp(1.15 - e.dist / 3000, 0.15, 1), delay: Math.min(6, e.delay), pan: clamp(e.dx / 900, -1, 1) }); if (e.dist < 220) g.cam.kick(0.4); }
    }
  }

  // ───── 低频扫描：钓点、港口、任务标记、找东西 ─────
  private scan() {
    const g = this.g, st = g.st, s = g.sail.s, z = zoneAt(st.region, s.x, s.z, g.env.s);
    if (z?.id !== this.zone?.id) { this.zone = z; g.apply(g.progress.arrive({ kind: 'zone', id: z?.id ?? '', env: g.env.s })); if (z) { this.rival(z); } }
    else if (z && this.askRev !== g.progress.rev) { this.askRev = g.progress.rev; if (g.progress.quests().some((q) => { const t = q.state === 'active' ? q.def.steps[q.step]?.goal : null; return t?.g === 'go' && t.zone === z.id && t.region === st.region.id; })) g.apply(g.progress.arrive({ kind: 'zone', id: z.id, env: g.env.s })); } // 人已经在这儿才接到「去这儿」，也算到了
    let best = 1e9; this.near = null; for (const h of st.land.harbors) { const d = hypot2(h.berth.x - s.x, h.berth.z - s.z); if (d < best) { best = d; if (d < 30 + st.ship.len) this.near = h; } }
    const F = g.progress.s.flags, M: Mark[] = []; const tr = g.progress.tracked(); for (const q of g.progress.quests()) { if (q.state !== 'active' && q.state !== 'ready') continue; const main = q.def.id === tr?.def.id, p = this.where(q.def.id); if (p && (main || hypot2(p.x - s.x, p.z - s.z) < 900)) M.push({ ...p, kind: 'quest', label: q.def.name, main }); }
    for (const h of st.land.harbors) M.push({ x: h.berth.x, z: h.berth.z, kind: sameHarbor(h.id, 'home') ? 'home' : 'harbor', label: h.name });
    const far = sight(g); for (const k of st.region.zones) { const d = hypot2(k.x - s.x, k.z - s.z), known = F['zone:' + k.id] || F['chart:' + k.id]; if (d < k.r || d > far || (k.secret && !(known && secretOpen(k, g.env.s)))) continue; M.push({ x: k.x, z: k.z, kind: 'zone', label: known ? k.name : '?' }); }
    for (const e of st.life.ents) if ((e.kind === 'birds' || e.kind === 'bottle' || e.kind === 'crate' || e.kind === 'whale' || e.kind === 'shadow') && hypot2(e.x - s.x, e.z - s.z) < 260 && fadeOf(e) > 0.5) M.push({ x: e.x, z: e.z, kind: e.kind });
    if (this.goal) M.push({ x: this.goal.x, z: this.goal.z, kind: 'pin', label: this.goal.name, main: !tr }); this.marks = M; if (g.progress.rev !== this.rev) { this.rev = g.progress.rev; this.syncFinds(); }
  }
  /** 本章寒江会在钓点等你一次 */
  private rival(z: FishZone) { const g = this.g, r = g.st.region.id; if (r === 'skysea' || (r === 'voltage' && !!g.progress.s.flags.hj_saved)) return; const ch = g.story.chapter(), mains = g.progress.s.done.filter((q) => q.startsWith(`m${ch}_`)).length; if (mains >= 4 && g.st.region.order === ch && !z.secret) g.story.talk('rook_sea_' + r); }
  /** 任务当前该去哪（本海域内）；不在本海域返回 null */
  where(id: string): { x: number; z: number } | null {
    const g = this.g, q = g.progress.quests().find((x) => x.def.id === id); if (!q) return null; const step = q.state === 'ready' ? null : q.def.steps[q.step], goal = step?.goal, r = g.st.region; const npc = goal?.g === 'talk' ? goal.npc : q.state === 'ready' ? q.def.giver : null;
    let at = q.at as { region: string; zone?: string; harbor?: string } | undefined; if (npc) { const n = NPCS[npc], a = n && npcAt(n, g.progress.s.flags); if (a) at = a; }
    if (!at) return null; const home = at.harbor && sameHarbor(at.harbor, 'home'), hb = at.harbor ? g.st.land.harbors.find((h) => h.id === at!.harbor || (home && sameHarbor(h.id, 'home'))) : null; if (hb) return { x: hb.berth.x, z: hb.berth.z }; if (at.region !== r.id) return null; const z = r.zones.find((k) => k.id === at!.zone); return z ? { x: z.x, z: z.z } : null;
  }
  private syncFinds() {
    const g = this.g, want = new Set<string>(); for (const q of g.progress.quests()) {
      if (q.state !== 'active') continue; const st = q.def.steps[q.step], goal = st?.goal; if (!st || goal?.g !== 'find' || !st.at?.zone || st.at.region !== g.st.region.id) continue; const z = g.st.region.zones.find((k) => k.id === st.at!.zone), d = FINDS[goal.id]; if (!z || !d) continue; const n = goal.n ?? 1, got = q.prog[0]?.[0] ?? 0, rng = new Rng(hash(q.def.id + goal.id));
      for (let i = 0; i < n; i++) { let x = z.x, zz = z.z; for (let t = 0; t < 14; t++) { const a = rng.range(0, 6.283), r = n === 1 ? rng.range(0, z.r * 0.35) : rng.range(z.r * 0.2, z.r * 0.75); x = z.x + Math.cos(a) * r; zz = z.z + Math.sin(a) * r; if (g.st.depthAt(x, zz) > 1.6) break; } if (i < got) continue; const key = `${q.def.id}:${goal.id}:${i}`; want.add(key); if (!this.finds.has(key)) this.finds.set(key, { key, id: goal.id, name: d.name, x, z: zz, view: createFindView(g.st.engine, g.st.fx, d.look), quest: q.def.id }); }
    }
    for (const [k, f] of this.finds) if (!want.has(k)) { f.view.dispose(); this.finds.delete(k); }
  }
  private nearFind(): Find | null { const s = this.g.sail.s; let b: Find | null = null, bd = 16 + this.g.st.ship.len * 0.6; for (const f of this.finds.values()) { const d = hypot2(f.x - s.x, f.z - s.z); if (d < bd) { bd = d; b = f; } } return b; }
  /** 「只看不钓」：停船、没抛竿，每秒报一次 */
  private watch(dt: number) {
    const g = this.g; this.watching = null; for (const q of g.progress.quests()) { if (q.state !== 'active') continue; const st = q.def.steps[q.step], goal = st?.goal as Extract<Goal, { g: 'watch' }> | undefined; if (goal?.g !== 'watch' || goal.region !== g.st.region.id || this.zone?.id !== goal.zone) continue; const still = Math.abs(g.sail.s.speed) < 0.6, [a, n] = q.prog[0] ?? [0, goal.sec]; this.watching = { text: still ? T`Just watching. ${a}/${n}` : tr('Stop the boat. Rod down. Just watch.'), k: a / Math.max(1, n) }; if (!still) return; if ((this.watchT += dt) >= 1) { this.watchT -= 1; g.apply(g.progress.arrive({ kind: 'find', id: 'watch:' + goal.zone, v: 1, env: g.env.s })); } return; }
  }
  /** 眼下的任务要去见哪条天物：在它的钓点里（或就在这座港口）才返回 */
  giantAt(harbor?: string): { sp: string; text: string } | null { const g = this.g; for (const q of g.progress.quests()) { if (q.state !== 'active') continue; const st = q.def.steps[q.step], goal = st?.goal; if (goal?.g !== 'giant') continue; const at = st!.at; if (harbor ? !!at?.harbor && sameHarbor(at.harbor, harbor) && (sameHarbor(harbor, 'home') || at.region === g.st.region.id) : !!at?.zone && at.region === g.st.region.id && this.zone?.id === at.zone) return { sp: goal.sp, text: st!.text }; } return null; }
  /** 天物一走，有些事就换了说法。头一回去放它之前，还有这样的事没了结就先问一句 */
  private async farewell(sp: string): Promise<boolean> {
    const g = this.g; if (!LEAVE[sp] || g.progress.s.dex[sp]?.seen) return true; const L = g.progress.quests().filter((q) => { const l = q.def.later; return l?.flag === 'giant_' + sp && (q.state === 'open' || (q.state === 'active' && (!!l.giver || Object.keys(l.steps ?? {}).some((k) => +k >= q.step)))); }); if (!L.length) return true;
    return (await g.ui.dialog([{ text: LEAVE[sp]! }, { text: T`You still have things to do here: ${list(L.map((q) => q.def.name))}.`, choices: [tr('Finish those first'), tr('Today is the day')], esc: 0 }])) === 1;
  }
  /** 开战：天物不从抛竿里出来，得自己去说一声 */
  async callGiant(sp: string, place?: () => void) { const g = this.g; if (!(await this.farewell(sp))) return; place?.(); const inst = makeFish(SPECIES_MAP.get(sp)!, this.rng(), { region: g.st.region.id, mood: null }); g.st.pilot.cancel(); g.input.stopGear(); const ck = g.progress.s.checkpoint; g.fightFrom(() => g.angling.start(inst, { skipBite: true, noChain: true, resume: ck && ck.sp === sp ? ck.phase : undefined })); }
  prompts() {
    const g = this.g, st = g.st, s = g.sail.s, out: { act: string; label: string; key?: string }[] = [], f = this.nearFind(), l = st.life.prompt(); if (f) out.push({ act: 'pick:' + f.key, label: T`Pick up: ${f.name}` }); else if (l) out.push({ act: 'life:' + l.id, label: l.label }); const G = this.giantAt(); if (G) out.unshift({ act: 'giant:' + G.sp, label: G.text }); if (this.near && !f) out.push({ act: 'dock:' + this.near.id, label: T`Dock: ${this.near.name}` });
    out.forEach((o, i) => { o.key = 'FHN'[i]; }); // 按次序给键；G 是图鉴，占不得
    if (st.depthAt(s.x, s.z) > 1 && !this.near) out.push({ act: 'cast', label: tr('Cast|~button'), key: 'Space' }); else if (this.near && st.depthAt(s.x, s.z) > 1.2) out.push({ act: 'cast', label: tr('Cast|~button'), key: 'Space' }); return out;
  }
  private keys() { const g = this.g, P = this.prompts(); for (const [k, ...c] of [['F', 'KeyF', 'Enter'], ['H', 'KeyH'], ['N', 'KeyN']] as const) if (g.input.pressed(...c)) { const a = P.find((p) => p.key === k)?.act; if (a) g.act(a); } if (g.input.pressed('Space')) g.act('cast'); }
  private hud(dt: number) {
    const g = this.g, s = g.sail.s, st = g.st, q = g.progress.tracked(), txt = q ? objective(q.def.name, q.text, q.prog[0]) : null; if (this.hint && this.hint.until < this.T) this.hint = null;
    g.ui.sail({ region: st.region, env: g.env.s, speed: s.speed, throttle: s.throttle, x: s.x, z: s.z, yaw: s.yaw, zone: this.zone?.name ?? null, hint: s.hint ?? this.watching?.text ?? (st.pilot.active ? T`Steering itself. ${depthText(st.pilot.left)} to go` : null) ?? this.hint?.t ?? this.learn(dt), prompt: this.prompts(), depth: st.depthAt(s.x, s.z), hold: [g.progress.holdUsed(), g.progress.holdMax()], objective: txt, markers: this.marks, day: g.progress.s.day }, dt);
  }
  /** 头一回掌舵：键位亮到船真开起来、也转过弯为止 */
  private learnT = 0;
  private learn(dt: number) { const g = this.g; if (g.story.seen('helm')) return null; if (Math.abs(g.sail.s.speed) > 1.5 && (this.learnT += dt * (Math.abs(g.sail.s.steer) > 0.3 ? 4 : 1)) > 12) g.story.first('helm'); return g.ui.isTouch ? (g.ui.settings.lefty ? tr('Push the throttle to go. Drag on the right side to steer.') : tr('Push the throttle to go. Drag on the left side to steer.')) : T`Speed: ${keyName('up')} and ${keyName('down')}. Steer: ${keyName('left')} and ${keyName('right')}.`; }
  act(a: string): boolean {
    const g = this.g, [k, ...rest] = a.split(':'), v = rest.join(':'); switch (k) {
      case 'cast': g.toCast(); return true;
      case 'pick': { const f = this.finds.get(v); if (!f) return true; const d = FINDS[f.id]!; if (f.id === 'tea') g.story.talk('ending_tea'); g.audio.play('gain.item'); g.st.fx.play('splash', V.set(f.x, g.st.seaAt(f.x, f.z), f.z), { v: 0.4 }); g.ui.toast(d.text, 'info'); f.view.dispose(); this.finds.delete(v); this.rev = -1; g.apply(g.progress.arrive({ kind: 'find', id: f.id })); return true; }
      case 'giant': void this.callGiant(v); return true;
      case 'life': { const e = g.st.life.ents.find((x) => x.id === +v); if (e) this.take(e); return true; }
      case 'dock': { const h = g.st.land.harbors.find((x) => x.id === v); if (!h) return false; if (hypot2(h.berth.x - g.sail.s.x, h.berth.z - g.sail.s.z) < 60 + g.st.ship.len) g.enterHarbor(v); else this.go(h.berth.x, h.berth.z, h.name, v); return true; }
      case 'goto': { const [x, z] = v.split(',').map(Number); this.go(x!, z!, zoneAt(g.st.region, x!, z!, undefined, true)?.name ?? ''); return true; }
    } return false;
  }
  go(x: number, z: number, name: string, dock?: string) { const g = this.g, r = g.st.pilot.goto(g.sail.s, x, z, dock ? 20 : 26); if (!r) { g.ui.toast(tr("The boat can't get there."), 'bad'); return; } this.goal = { x, z, name }; this.arriving = dock ?? null; g.ui.toast(name ? T`On our way to ${name}.` : tr('On our way.'), 'good'); }

  // ───── 奇遇 ─────
  private ctx(): EncCtx { const g = this.g, s = g.progress.s; return { region: g.st.region, env: g.env.s, flags: s.flags, lv: s.lv, day: s.day }; }
  private rng() { return new Rng((Math.random() * 1e9) >>> 0); }
  private meet() { const e = pickEncounter('sea', this.ctx(), this.rng()); if (e) this.g.story.push(() => this.run(e)); }
  private take(e: LifeEnt) {
    const g = this.g; if (!g.st.life.take(e.id)) return; this.pacer.defer(); this.g.sail.s.throttle = 0; g.input.stopGear(); g.audio.play(e.kind === 'bottle' || e.kind === 'crate' ? 'gain.item' : 'ui.open'); g.st.fx.play('splash', V.set(e.x, g.st.seaAt(e.x, e.z), e.z), { v: 0.35 });
    if (e.kind === 'bottle') { g.story.talk('first_bottle'); const b = nextBottle(g.st.region.id, g.progress.s.flags); if (b && !this.lastBottle) { this.lastBottle = true; g.story.push(() => this.letter(b)); return; } this.lastBottle = false; }
    if (e.kind === 'crate') g.apply(g.progress.arrive({ kind: 'find', id: 'crate' })); if (e.kind === 'mirage') { this.partyT = 2.5; const n = g.progress.s.flags.mirage_n ?? 0; if (g.story.first('first_mirage')) g.story.talk('first_mirage', { always: true }); else g.story.talk('mirage_' + ((n % 5) + 1), { always: true }); g.story.flag('mirage_n', n + 1); g.story.push(() => { const fs = g.progress.s as { fogShop?: boolean }; fs.fogShop = true; void g.closed().then(() => { delete fs.fogShop; }); g.ui.open('gear', { at: 'mirage' }); }); return; }
    if (e.kind === 'bottle' || e.kind === 'crate') { const o = openFind(e.kind, this.ctx(), this.rng()); g.story.push(() => ('enc' in o ? this.run(o.enc) : this.settle(o.out))); return; } const n = pickEncounter(e.kind, this.ctx(), this.rng()); if (n) g.story.push(() => this.run(n)); else g.apply(g.progress.run({ c: 'gain', xp: 4 + g.progress.s.lv * 3 }));
  }
  private async letter(b: Bottle) { const g = this.g; g.audio.play('ui.page'); await g.ui.dialog(b.text.split('\n').filter(Boolean).map((text) => ({ text, title: b.title }))); g.apply(g.progress.arrive({ kind: 'find', id: 'bottle:' + b.id })); void bottleFlag; }
  async run(e: Encounter): Promise<void> {
    const g = this.g, c = this.ctx(), offs = e.choices.map((x) => blocked(x, g.progress.s)), i = await g.ui.dialog(e.text.map((t, k) => ({ text: t, title: e.title, ...(k === e.text.length - 1 ? { choices: e.choices.map((x) => x.text), offs } : {}) }))); await this.settle(resolve(e, i, c, this.rng()));
  }
  async settle(r: EncResult): Promise<void> {
    const g = this.g; if (r.text) await g.ui.dialog([{ text: r.text }]); const baits: Record<string, number> = {}; if (r.bait) { const t = r.bait.tag, tier = 1 + Math.floor(g.st.region.order * 0.9), pool = BAITS.filter((b) => b.tier <= tier + 1 && b.price && !b.reusable && (t === '*' || b.tags.includes(t))).sort((a, b) => b.tier - a.tier); const b = pool[Math.floor(Math.random() * Math.min(3, pool.length))]; if (b) baits[b.id] = r.bait.n; }
    if (r.hours) { g.env.skipTo((g.env.s.clock ?? g.env.s.time) + r.hours); g.settle(); } g.apply(g.progress.run({ c: 'gain', coin: r.coin || undefined, xp: r.xp || undefined, pearl: r.pearl || undefined, mats: r.mats, baits, flags: r.flags, hours: r.hours || undefined }));
    if (r.weather) g.env.setWeather(r.weather.id, r.weather.sec); const s = g.sail.s; if (r.boost) g.st.life.addBoost({ x: s.x, z: s.z, r: 220, sec: r.boost.sec, mul: r.boost.mul }); if (r.buff) { g.addBuff(r.buff.name, r.buff.min * 60, r.buff.mods); g.ui.toast(r.buff.name, 'gold'); } if (r.reveal) { const z = g.st.region.zones.find((k) => k.id === r.reveal); g.ui.toast(T`New on your Tour map: ${z?.name ?? ''}`, 'gold'); } if (r.spawn) { const a = Math.random() * 6.28; g.st.life.spawn(r.spawn, s.x + Math.cos(a) * 60, s.z + Math.sin(a) * 60); }
    if (r.fight) { const f = r.fight; g.story.push(() => { g.fightFrom(() => g.angling.start(f, { skipBite: false })); }); return; } if (r.next) await this.run(r.next); g.save('event');
  }
}
import * as THREE from 'three';
const V = new THREE.Vector3(), DIR = new THREE.Vector3();
