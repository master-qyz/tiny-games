// 主循环与状态机。规则都在 sim，画面都在 render，这里只把它们按次序接起来。
import { t as tr } from '../i18n';
import type { EnvState, RegionId, Tech } from '../core/types';
import { REGIONS } from '../data/regions';
import { SPECIES_MAP } from '../data/species';
import { GEAR_MAP } from '../data/gear';
import { BOTTLES } from '../data/bottles';
import { QUESTS, QUEST_MAP, sameHarbor } from '../data/quests/index';
import { createAudio } from '../audio/index';
import type { AudioApi, MusicScene } from '../audio/api';
import { createProgress, newSave } from '../sim/progress/index';
import type { PEvent, Progress, Save } from '../sim/progress/api';
import type { FightEvent, FightInput, FightSimApi, FishInstance, Passive, StatMods } from '../sim/fight/api';
import { makeFish } from '../sim/fight/index';
import { Rng } from '../core/rng';
import { clamp, damp } from '../core/math';
import { createUi, fontsReady } from '../ui/index';
import type { UiApi } from '../ui/api';
import { setPanelWorld } from '../ui/panels/shared';
import { portrait, portraitInto } from '../render/fish/index';
import type { FrameInfo } from '../render/engine';
import { U } from '../render/shared';
import { PAINT_MAP } from '../data/shop';
import { lookOf, looking } from './look';
import { createSail, type SailSimPlus } from '../world/sail';
import { createEcology } from '../world/ecology';
import { beaconOk, setSecretSlack } from '../world/chart';
import type { BiteQuery, EcologyPlus } from '../world/api';
import { Angling } from './angling';
import { Director } from './camera';
import { Cine } from './cine';
import { Harbor } from './harbor';
import { Input } from './input';
import { NamedGame } from './named';
import { omen } from './perks';
import { Voyage } from './voyage';
import { guess, Perf } from './perf';
import { Photo } from './photo';
import { Coach } from './coach';
import { Practice } from './drill';
import { bucket, createPrologue } from './prologue';
import { Cloud } from './cloud';
import { currentSlot, listSlots, setSlot, storageOk, store, slotOfKey } from './saves';
import { Sailing } from './sailing';
import { Stage } from './stage';
import { Story } from './story';

export type Mode = 'boot' | 'title' | 'sail' | 'cast' | 'harbor' | 'cine' | 'photo';
type SailWorld = Parameters<SailSimPlus['tick']>[2];
interface Buff { name: string; left: number; mods: StatMods }
export class Game {
  st!: Stage; ui!: UiApi; audio!: AudioApi; progress!: Progress; input!: Input; cam!: Director; story!: Story; sailing!: Sailing; angling!: Angling; harbor!: Harbor; cine!: Cine; photo!: Photo; perf!: Perf; readonly eco: EcologyPlus = createEcology(); readonly sail: SailSimPlus = createSail('skiff');
  /** 有名字的鱼 */ readonly named = new NamedGame(this);
  mode: Mode = 'boot'; timeScale = 1; slot = 1; idleFast = false; lineColor: string | undefined;
  /** 剧情指定下一口咬的是谁 */ nextFish: ((q: BiteQuery) => { fish: FishInstance; wait: number } | null) | null = null;
  /** 机器人试玩挂钩 */ autoplay: ((sim: FightSimApi, i: FightInput) => Partial<FightInput>) | null = null;
  private buffList: Buff[] = []; private rdt = 0; /** 换景中：按钮与快捷键一概不收 */ busy = true; private autoT = 0; private hidden = false; private lost = false; private photoFrom: Mode = 'sail'; private after: (() => void)[] = []; private shipKey = ''; private under = 0; private rng = new Rng(Date.now() >>> 0); private last = 0; private closers: (() => void)[] = []; private musicKey = '';
  constructor(readonly canvas: HTMLCanvasElement, private uiRoot: HTMLElement, private boot: { set(k: number, t?: string): void; done(): void }) {}
  rnd(a: number, b: number) { return this.rng.range(a, b); }
  questDef(id: string) { return QUEST_MAP.get(id); }

  // ───── 启动 ─────
  readonly cloud = new Cloud(() => (this.mode === 'boot' || this.mode === 'title' ? null : this.slot));
  async start(o: { quality?: 'low' | 'mid' | 'high' | 'ultra' } = {}) {
    this.boot.set(0.04, tr('Rigging up')); await tick(); this.audio = createAudio(); this.progress = createProgress(undefined, { quests: QUESTS, bottles: BOTTLES }); this.ui = createUi(this.uiRoot, this.progress, this.audio);
    const q = this.ui.settings.quality, lv = o.quality ?? (q === 'auto' ? guess(this.ui.isTouch) : q); this.boot.set(0.1, tr('Checking the wind')); await tick(); const st = (this.st = new Stage(this.canvas, lv)); this.perf = new Perf(st.engine); this.cam = new Director(st); this.input = new Input(() => this.ui, this.canvas); this.story = new Story(this); this.sailing = new Sailing(this); this.angling = new Angling(this); this.harbor = new Harbor(this); this.cine = new Cine(this); this.photo = new Photo(this);
    setPanelWorld(() => ({ field: this.st.land.field, env: this.st.env.s, forecast: this.st.env.forecast(24), boat: { x: this.sail.s.x, z: this.sail.s.z, yaw: this.sail.s.yaw }, canSail: !this.angling.fighting && this.mode !== 'cine' && this.mode !== 'title' && !this.prologue }));
    this.ui.portrait = portrait; this.ui.portraitInto = portraitInto; this.ui.onAct((a) => this.act(a)); this.ui.saves = { list: listSlots, save: (n) => { this.stash(); const e = store(n).write(this.progress.s as Save); if (e) this.ui.toast(e, 'bad'); else { this.slot = n; this.stale = false; setSlot(n); this.cloud.touch(n, true); } return !e; }, load: (n) => { void this.loadSlot(n); }, del: (n) => { store(n).clear(); this.cloud.drop(n); }, note: () => this.cloud.note, exportText: () => store(this.slot).exportText(this.progress.s as Save), importText: (t) => { try { const s = store(this.slot).importText(t); if (this.mode !== 'title') { void this.adopt(s).then(() => this.save('import')); return null; } const free = listSlots().find((x) => x.empty); if (!free) return tr('All your tapes are full. Erase one first.'); const e = store(free.slot).write(s); if (e) return e; this.cloud.touch(free.slot, true); setSlot(free.slot); this.cloud.onChange?.(tr('Save loaded into an empty tape.')); return null; } catch (e) { return e instanceof Error ? e.message : tr("This doesn't look like a HOOKWAVE save."); } } };
    let qual = ''; this.ui.onSettings((s) => { this.cam.shake = s.shake && !s.calm; this.cam.calm = s.calm; st.fx.setReduced(s.calm || s.flashes === 'off'); st.engine.final.flashes = s.flashes; if (!qual) { this.perf.auto = s.quality === 'auto' && !o.quality; this.perf.aim(this.ui.isTouch); } else if (qual !== s.quality) this.perf.choose(s.quality, this.ui.isTouch); /* 别的设置变了不碰画质：自动降下去的档会被打回来 */ qual = s.quality; });
    this.perf.onLevel = () => st.warm(); this.perf.quiet = () => (this.angling.fighting || this.mode === 'cine' || this.mode === 'photo' ? 0 : this.busy || this.ui.modal || this.mode === 'harbor' ? 2 : 1);
    const size = () => { st.engine.resize(this.canvas.clientWidth || innerWidth, this.canvas.clientHeight || innerHeight); }; size(); addEventListener('resize', size); new ResizeObserver(size).observe(this.canvas); this.guards();
    st.engine.addPre(-1000, (f) => this.frame(f)); this.slot = currentSlot() ?? 1; const cur = store(this.slot).load(); if (cur) this.progress.load(cur.save); await this.enterWorld(this.progress.s.region, (k) => this.boot.set(0.15 + 0.75 * k, k < 0.5 ? tr('Stacking the islands') : tr('Adding water'))); void fontsReady();
    if (this.cloud.state === 'wait' && listSlots().every((s) => s.empty)) { this.boot.set(0.93, tr('Looking for your save')); await Promise.race([this.cloud.ready, new Promise((ok) => setTimeout(ok, 4000))]); }
    this.boot.set(0.95, tr('Turning the light on')); this.titlePose(); this.audio.scene('title'); this.mode = 'title'; this.ui.mode('title'); for (let i = 0; i < 3; i++) { st.engine.render(1 / 30); await tick(); } this.boot.done(); requestAnimationFrame((t) => { this.last = t; this.loop(t); }); void this.title();
  }
  private loop = (ms: number) => { requestAnimationFrame(this.loop); const d = ms - this.last; this.last = ms; if (this.hidden || this.lost || this.manual) return; this.step(Math.min(0.1, Math.max(0.001, d / 1000))); this.perf.frame(d); };
  /** 试玩脚本用：标题页任点一项，改为载入这份存档 */ inject: Save | null = null; manual = false;
  /** 推进一帧。测试也用它 */
  step(dt: number) { this.rdt = dt; this.st.engine.render(dt * this.timeScale); for (const f of this.after.splice(0)) f(); }
  afterFrame(f: () => void) { this.after.push(f); }
  /** 存储写不进的整屏卡一次打开只给一回，之后只提一句 */ private full = false;
  /** 这一册在别的标签页里又往前写了：这边再存，就把那边的进度盖掉了 */ private stale = false;
  private guards() {
    addEventListener('storage', (e: StorageEvent) => { if (e.newValue && slotOfKey(e.key) === this.slot && this.mode !== 'boot' && this.mode !== 'title') { this.stale = true; if (!document.hidden) this.system('stale'); } }); // 只有别的页面写，这里才会响
    const away = () => { if (this.hidden) return; this.hidden = true; this.input.release(); this.audio.suspend(); if (this.mode !== 'boot' && this.mode !== 'title') this.save('hide'); }, back = () => { if (!this.hidden || this.lost) return; this.hidden = false; this.last = performance.now(); this.audio.resume(); this.perf.rest(2); if (this.stale) this.save(); if (this.angling.fighting && !this.ui.modal && !this.manual) { if (this.photo.on) this.photoToggle(); this.act('pause'); } };
    document.addEventListener('visibilitychange', () => (document.hidden ? away() : back())); addEventListener('pagehide', away); addEventListener('pageshow', back);
    this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (this.lost) return; this.lost = true; /* 只能重新打开；与切后台分开记，免得回前台又跑起来 */ this.input.release(); this.audio.suspend(); this.save('lost'); this.system('lost'); });
    // 失去焦点时键抬没抬起来再也听不到：全当松开；正搏着鱼就停下来等人
    const stop = () => { this.input.release(); if (this.hidden || this.lost || this.manual || !this.angling?.fighting || this.angling.phase !== 'fight' || this.ui.modal || this.halted) return; if (this.photo.on) return; this.act('pause'); };
    addEventListener('blur', () => setTimeout(() => { if (!document.hidden && !document.hasFocus()) stop(); }, 120)); addEventListener('gamepaddisconnected', () => { if (this.ui.device !== 'pad') return; stop(); this.ui.toast(tr('Controller disconnected.'), 'info'); });
  }
  /** 系统态卡开着：世界停摆，等玩家按那颗按钮 */ private card = '';
  private system(kind: 'lost' | 'stale' | 'full') {
    if (this.card === kind || this.card === 'lost') return; this.card = kind; this.input.release();
    this.ui.system?.(kind, () => { this.card = ''; if (kind === 'lost') location.reload(); else if (kind === 'stale') void this.loadSlot(this.slot).then((ok) => { if (!ok) location.reload(); }); else this.ui.open('save'); });
  }

  // ───── 标题与存档 ─────
  private titlePose() { const h = this.st.land.harbors[0], s = this.progress.s, r = this.st.region; let x = 60, z = 60, yaw = 0.4; if (h) { const o = this.offing(h.id, 96); x = o.x; z = o.z; yaw = o.yaw + 2.5; } void s; void r; this.sail.place(x, z, yaw); this.st.angler.mode = 'sit'; this.st.line.on = false; this.lean = listSlots().every((x) => x.empty) ? 0.74 : 0.5; this.cam.to('title', 0); }
  private async title(): Promise<void> {
    for (;;) {
      const r = await Promise.race([this.ui.title({ slots: listSlots(), current: currentSlot() }), new Promise<'cloud'>((ok) => { this.cloud.onChange = (t) => { this.ui.close(); this.ui.toast(t, 'gold'); ok('cloud'); }; })]); this.cloud.onChange = (t) => this.ui.toast(t, 'gold'); if (this.inject) { const s = this.inject; this.inject = null; await this.adopt(s); return; } if (r === 'cloud') continue; if (r.act === 'del') { store(r.slot).clear(); this.cloud.drop(r.slot); continue; }
      this.audio.unlock(); this.slot = r.slot; setSlot(r.slot); if (r.act === 'new') { await this.ui.fade(1, 0.8); const s = newSave((Math.random() * 2 ** 31) >>> 0); this.progress.load(s); if (!storageOk) this.ui.toast(this.cloud.state === 'off' ? tr("This page can't save. Close it and this game is gone.") : tr("This device can't save. Your game only lives in the cloud."), 'bad'); await this.enterWorld('sunny'); await this.opening(); return; }
      if (await this.loadSlot(r.slot)) return; this.ui.toast(tr("This tape won't play. Try another one."), 'bad');
    }
  }
  private async loadSlot(n: number) { const r = store(n).load(); if (!r) return false; this.slot = n; setSlot(n); if (r.rescued) this.ui.toast(tr('Your last save got cut off, so this is the backup.'), 'info'); await this.adopt(r.save, (Date.now() - r.at) / 1000); return true; }
  /** 换上一份存档并进入世界 */
  async adopt(s: Save, away = 0) {
    this.stale = false;
    for (let i = 0; i < 8 && this.ui.modal; i++) this.ui.close(); this.busy = true; await this.ui.fade(1, 0.6); this.story.clear(); this.angling.drop(); this.harbor.leave(); this.buffList = []; this.progress.load(s); await this.enterWorld(s.region); if (!this.progress.s.flags.opening_done) { await this.opening(); return; }
    const v = this.progress.s; if (v.docked && this.st.land.harbors.some((h) => sameHarbor(h.id, v.docked))) { this.enterHarbor(this.st.land.harbors.find((h) => sameHarbor(h.id, v.docked))!.id, true); } else { const p = v.pos, ok = this.st.depthAt(p.x, p.z) > this.st.ship.draft + 0.5; if (ok) this.sail.place(p.x, p.z, p.yaw); else { const o = this.offing(this.st.land.harbors[0]?.id); this.sail.place(o.x, o.z, o.yaw); } this.toSail(true); }
    if (away > 600) this.apply(this.progress.arrive({ kind: 'offline', id: '', v: away })); this.story.resume(); await this.ui.fade(0, 1);
  }
  save(_why = '') { if (this.mode === 'boot' || this.mode === 'title') return; if (!this.progress.s.flags.opening_done) return; if (this.stale) { this.system('stale'); return; } if (!this.voyage.on && !this.practice.on) this.stash(); this.autoT = 0; const e = store(this.slot).write(this.progress.s as Save); if (e) { if (this.full) this.ui.toast(e, 'bad'); else { this.full = true; this.system('full'); } } this.cloud.touch(this.slot, _why === 'hide' || _why === 'lost'); }
  private stash() { const b = this.sail.s; (this.progress.s as Save).pos = { x: b.x, z: b.z, yaw: b.yaw }; }

  // ───── 换海 ─────
  /** 近海一个能停的点：离港口 d 米，船头对着岛 */
  offing(id?: string, d = 150) { const h = this.st.land.harbors.find((x) => x.id === id) ?? this.st.land.harbors[0]; if (!h) return { x: 0, z: this.st.region.radius * 0.5, yaw: 0 }; const def = this.st.region.islands.find((i) => i.id === h.id)!, a0 = Math.atan2(h.berth.z - def.z, h.berth.x - def.x); let best = { x: h.berth.x, z: h.berth.z, yaw: h.berth.yaw }; for (const da of [0, 0.4, -0.4, 0.8, -0.8]) for (let r = d; r > 25; r -= 15) { const x = h.berth.x + Math.cos(a0 + da) * r, z = h.berth.z + Math.sin(a0 + da) * r; if (Math.hypot(x, z) < this.st.region.radius * 0.94 && this.st.depthAt(x, z) > 5 && !this.st.land.collide(x, z, 12)) return { x, z, yaw: Math.atan2(-(def.x - x), -(def.z - z)) + 0.22 }; best = { x, z, yaw: best.yaw }; } return best; }
  async enterWorld(id: RegionId, onProgress?: (k: number) => void, over: Record<string, number> = {}) {
    this.busy = true; const s = this.progress.s, far = !onProgress && id !== this.st.region?.id; if (far) this.ui.loading?.(0, REGIONS[id].name); this.sailing.reset(); this.harbor.leave();
    try { await this.st.load(id, { ...this.landFlags(), ...over }, s.seed, { day: s.day, time: s.time }, onProgress ?? (far ? (k) => this.ui.loading?.(k * 0.96) : undefined)); this.ui.sea?.(id); this.audio.setRegion(this.st.region); this.shipKey = ''; this.sync(); this.settle(); this.st.warm(); this.perf?.rest(5, true); } finally { if (far) this.ui.loading?.(null); this.busy = false; }
  }
  /** 天色、时辰、机位一下子全变了：天立刻跳到新样子，画面的时间历史也清掉，免得旧景的残影拖进来 */
  settle() { this.st.sky.settle(); this.st.engine.cut(); }
  /** 去另一片海。to 为港口 id 时直接靠过去 */
  async travel(id: RegionId, to?: string) {
    if (this.busy) return; const s = this.progress.s; if (!s.unlocked.includes(id)) { this.ui.toast(tr("You don't know the way there yet. Keep going with the main story."), 'bad'); return; } if (id === s.region && !to) return; this.busy = true; this.audio.play('whoosh'); this.st.pilot?.cancel(); await this.ui.fade(1, 0.9);
    const first = !s.flags['sea:' + id]; if (id !== this.st.region.id) { this.angling.drop(); this.harbor.leave(); const ev = this.progress.arrive({ kind: 'sea', id }); await this.enterWorld(id); this.apply(ev); } this.busy = false;
    if (to) { this.enterHarbor(to, true); await this.ui.fade(0, 1); } else { const o = this.offing(undefined, 190); this.sail.place(o.x, o.z, o.yaw); this.toSail(true); await this.ui.fade(0, 1.2); this.audio.play('region'); if (first) this.story.enterRegion(id); else this.ui.banner(REGIONS[id].name, REGIONS[id].sub, 'region'); } this.save('sea');
  }
  /** 循灯返港：灯塔修到几级，就能不走海路直接回到哪些港 */
  beaconOk(region: RegionId, harbor: string) { return beaconOk(this.progress.fx('beacon'), this.progress.s, region, harbor); }
  private beacon(region: RegionId, harbor: string) { if (!this.beaconOk(region, harbor) || (this.mode !== 'sail' && this.mode !== 'cast') || this.angling.fighting) { this.ui.toast(tr("You can't follow the light there right now."), 'bad'); return; } if (this.mode === 'cast') this.angling.leave(); this.audio.play('horn.light', { v: 0.7 }); if (region === this.st.region.id) this.enterHarbor(harbor); else void this.travel(region, harbor); }
  /** 装备与船变了就换模型 */
  private sync() { setSecretSlack(this.progress.fx('secretHour')); const s = this.progress.s, F = s.flags as Record<string, number>, d = this.progress.shipNow(), G = s.presets[s.preset]!.gear, look = (id: string | undefined, d0: string) => GEAR_MAP.get(id ?? '')?.look ?? d0, gear = { rod: look(G.rod, 'bamboo'), reel: look(G.reel, 'wood'), line: look(G.line, 'silk') }, k = [s.ship, JSON.stringify(s.shipMods), gear.rod, gear.reel, gear.line, d.speed, s.paint, F.look_skin, F.look_hair, F.look_tint].join('|'); if (k === this.shipKey) return; this.shipKey = k; this.sail.setShip(d, s.shipMods); this.st.setShip(d, gear, s.shipMods); const p = s.paint && s.paint !== 'plain' ? PAINT_MAP.get(s.paint) : null, b = this.st.boat; b.setPaint?.(p ? { hull: p.hull, trim: p.trim, a: p.sail } : null); b.setLook?.(lookOf(F)); }
  readonly voyage = new Voyage(this); readonly practice = new Practice(this);
  /** 海岛画面要看的开关：剧情开关，加归岛各处修到几级 */
  private landFlags(): Record<string, number> { const s = this.progress.s; return { ...(s.flags as Record<string, number>), ...Object.fromEntries(Object.entries(s.home).map(([k, v]) => ['home_' + k, v])) }; }
  worldFlags() { if (this.st?.land && !this.voyage.on) { this.st.setFlags(this.landFlags()); if (this.harbor.view) this.harbor.place(); } }

  // ───── 状态切换 ─────
  toSail(cut = false) { this.mode = 'sail'; this.ui.mode('sail'); this.input.setMode('sail'); this.input.stopGear(); this.cam.to('sail', cut ? 0 : 1); if (cut) this.cam.snap(); this.audio.scene(this.seaMusic()); this.st.angler.mode = 'idle'; this.st.line.on = false; }
  toCast() { if (this.busy || this.mode === 'cast') return; const b = this.sail.s; if (this.st.depthAt(b.x, b.z) < 0.8) { this.ui.toast(tr('Too shallow to fish. Move out a bit.'), 'bad'); return; } if (this.progress.holdUsed() >= this.progress.holdMax()) this.ui.toast(tr('Your hold is full. The cheapest fish will go back in the sea.'), 'bad'); this.st.pilot.cancel(); this.mode = 'cast'; this.audio.play('boat.anchor'); this.angling.enter(); }
  /** 不经抛竿直接开战（天物、奇遇） */
  fightFrom(start: () => void) { this.st.pilot.cancel(); if (this.mode === 'harbor') this.harbor.leave(); this.mode = 'cast'; this.angling.enter(); start(); }
  /** 片尾：放完回到原处接着玩 */
  async finale() { const back = this.mode; this.mode = 'cine'; this.ui.mode('cine'); this.input.setMode('none'); this.angling.drop(); this.audio.scene('ending', 2); await this.cine.roll(); await this.ui.fade(1, 1.6); await this.ui.logo(); this.cam.snap(); if (back === 'harbor' && this.harbor.view) { this.mode = 'harbor'; this.ui.mode('harbor'); } else this.toSail(true); await this.ui.fade(0, 1.6); this.story.first('ending_roll'); this.save('ending'); }
  enterHarbor(id: string, cut = false) {
    const h = this.st.land.harbors.find((x) => x.id === id) ?? this.st.land.harbors.find((x) => sameHarbor(x.id, id)); if (!h) { if (cut) { const o = this.offing(undefined, 190); this.sail.place(o.x, o.z, o.yaw); this.toSail(true); } return; } /* 港没了：停在近海，别留在半路 */ this.st.pilot.cancel(); const go = () => { this.sail.place(h.berth.x, h.berth.z, h.berth.yaw); this.mode = 'harbor'; this.input.setMode('none'); this.ui.mode('harbor'); this.harbor.enter(h); this.cam.to('harbor', cut ? 0 : 0); this.cam.snap(); this.audio.scene(sameHarbor(h.id, 'home') ? 'home' : 'harbor'); this.apply(this.progress.arrive({ kind: 'dock', id: h.id, env: this.st.env.s })); this.story.docked(h.id); this.harbor.greet(); this.save('dock'); };
    if (cut) { go(); return; } this.busy = true; this.audio.play('boat.dock'); void this.ui.fade(1, 0.35).then(() => { go(); this.busy = false; return this.ui.fade(0, 0.6); });
  }
  async leaveHarbor() { if (this.busy || this.mode !== 'harbor') return; this.busy = true; this.audio.play('boat.undock'); await this.ui.fade(1, 0.35); const o = this.offing(this.harbor.view?.id, 62); this.harbor.leave(); this.sail.place(o.x, o.z, o.yaw + Math.PI); (this.progress.s as Save).docked = null; this.busy = false; this.toSail(true); this.save('leave'); await this.ui.fade(0, 0.6); }

  // ───── 小工具，给各模块用 ─────
  get env() { return this.st.env; }
  /** 世界该停下来等人：开着面板、对话、卡片，或系统态整屏卡 */ get halt() { return this.ui.modal || !!this.card; }
  sailWorld(): SailWorld { const st = this.st, b = this.sail.s; return { depthAt: st.depthAt, collide: st.land.collide, env: st.env.s, radius: st.region.radius, waveAt: st.seaAt, push: st.life.forceAt(b.x, b.z) }; }
  apply(ev: PEvent[]) { if (!ev.length) return; this.story.events(ev); this.show(ev); }
  /** 交给界面演。对白归剧情队列；新的一站独占一屏，比一行提示值得 */
  show(ev: PEvent[]) {
    if (this.prologue) return; // 开场里不弹材料、等级、建设：它们要等到上岸才有意义
    const sea = this.ui.unlock ? ev.filter((e): e is Extract<PEvent, { k: 'region' }> => e.k === 'region') : []; this.ui.progress(ev.filter((e) => e.k !== 'dialog' && !(sea.length && e.k === 'region')));
    for (const e of sea) void this.ui.unlock!({ big: true, tag: tr('New stop on the tour'), title: REGIONS[e.id].name, text: REGIONS[e.id].sub, icon: 'compass' });
  }
  buffs(): { def: Passive; lv: number }[] { return this.buffList.map((b) => ({ def: { id: 'buff:' + b.name, name: b.name, desc: () => b.name, mods: b.mods }, lv: 1 })); }
  addBuff(name: string, sec: number, mods: StatMods) { this.buffList = this.buffList.filter((b) => b.name !== name); this.buffList.push({ name, left: sec, mods }); }
  canTalk() { return !this.busy && !this.halt && !this.cine.on && (this.mode === 'sail' || this.mode === 'harbor' || (this.mode === 'cast' && this.angling.phase === 'aim')); }
  subtitle(l: { who?: string; text: string }[], sec?: number): Promise<void> { return this.ui.subtitle(l, sec); }
  seaMusic(): MusicScene { return this.sailing.party ? 'afterparty' : 'sail'; }
  taught(_t: Tech) { /* 熟悉度由结算写入 */ }
  /** 天物视图自己听事件，这里只管剧情字幕 */
  onGiant(e: Extract<FightEvent, { k: 'giant' }>, _s: FightSimApi) { if (e.id === 'atlas') { if (e.what === 'release') { this.story.sub('ending_release'); this.audio.scene('silence', 4); } /* 松手后二十来秒只留水声 */ if (e.what === 'leap') { this.story.sub('ending_leap'); this.audio.scene('crescendo', 6); } if (e.what === 'sky') this.story.sub('ending_sky'); } }
  /** 搏鱼里开过面板或相机：合上之后数三拍，数完才接着打。数到一半又开了，就作废重来 */ private halted = false; private beats = 0; holding = false;
  private resume() {
    const f = this.mode === 'cast' && this.angling.phase === 'fight'; if (this.halted && this.holding) { this.beats++; this.holding = false; void this.ui.countdown(0); } if (this.mode === 'photo' || this.ui.modal || !this.halted) return;
    this.halted = false; if (!f) return; const n = ++this.beats; this.holding = true; void this.ui.countdown(3).then(() => { if (n === this.beats) this.holding = false; });
  }
  /** 等面板都关上 */
  closed() { return new Promise<void>((r) => { this.closers.push(r); }); }

  // ───── 按钮与快捷键 ─────
  act(a: string) {
    if (this.busy) return; if (this.mode === 'photo') { if (a === 'photo') this.photoToggle(); return; } if (this.mode === 'cast' && this.angling.phase === 'fight') this.halted = a === 'cut' ? false : this.halted || HALT.has(a);
    switch (a) {
      case 'pause': this.ui.open('pause'); return; case 'map': this.ui.open('chart'); return; case 'bag': this.ui.open('loadout'); return; case 'quest': this.ui.open('quest'); return; case 'dex': this.ui.open('dex'); return; case 'settings': this.ui.open('settings'); return;
      case 'resume': this.ui.close(); return; case 'eye': this.st.splitOn = !this.st.splitOn; this.audio.play(this.st.splitOn ? 'water.dive' : 'water.surface', { v: 0.6 }); return; case 'photo': this.photoToggle(); return;
      case 'quit': this.ui.close(); this.save('quit'); setTimeout(() => location.reload(), 60); return; case 'baitbox': this.ui.open('loadout', { slot: 'bait' }); return; case 'anchor': this.input.stopGear(); this.audio.play('boat.anchor'); return;
    }
    if (a === 'omen') { void omen(this); return; } if (a.startsWith('replay:')) { void this.voyage.dream(a.slice(7)); return; } if (a === 'expedition:fight') { void this.voyage.fight(); return; } if (a === 'expedition:home') { void this.voyage.home(true); return; }
    const [k, ...r] = a.split(':'); if (k === 'beacon') { this.beacon(r[0] as RegionId, r[1]!); return; } if (k === 'practice') { void this.practice.start(r[0]!, r[1]!); return; } if (k === 'travel') { const [reg, h] = r; void this.travel(reg as RegionId, h); return; }
    if (this.mode === 'cast' && this.angling.act(a)) return; if (this.mode === 'harbor') { if (this.harbor.act(a)) return; if (k === 'goto' || k === 'dock') { void this.leaveHarbor().then(() => this.sailing.act(a)); return; } } if (this.mode === 'sail' || (this.mode === 'cast' && !this.angling.fighting)) { if (this.mode === 'cast' && (k === 'goto' || k === 'dock')) this.angling.leave(); if (this.sailing.act(a)) return; }
  }
  private photoToggle() { if (this.photo.on) { this.photo.close(); this.mode = this.photoFrom; this.ui.mode(this.angling.fighting ? 'fight' : (this.mode as 'sail')); this.input.setMode(this.angling.fighting ? 'fight' : this.mode === 'cast' ? 'cast' : this.mode === 'sail' ? 'sail' : 'none'); return; } if (this.mode !== 'sail' && this.mode !== 'cast' && this.mode !== 'harbor') return; this.ui.close(); this.photoFrom = this.mode; this.mode = 'photo'; this.ui.mode('photo'); this.input.setMode('none'); this.photo.open(); }
  private hotkeys() { const i = this.input; if (this.halt || this.busy) return; if (this.mode === 'photo') { if (i.pressed('Escape', 'KeyP')) this.act('photo'); return; } const f = this.angling.fighting && this.mode === 'cast'; if (i.pressed('KeyP')) { this.act('photo'); return; } if (i.pressed('Escape') && (this.mode === 'sail' || this.mode === 'harbor' || f)) this.act('pause'); if (this.mode === 'sail' || this.mode === 'harbor') { if (i.pressed('KeyM')) this.act('map'); if (i.pressed('KeyB', 'KeyI')) this.act('bag'); if (i.pressed('KeyJ')) this.act('quest'); if (i.pressed('KeyG')) this.act('dex'); } if (i.pressed('KeyV') && this.mode !== 'harbor' && !f) this.act('eye'); if (i.pressed('KeyT') && this.mode === 'cast' && !f) this.act('baitbox'); }

  // ───── 一帧 ─────
  private frame(f: FrameInfo) {
    const st = this.st, rdt = this.rdt, live = !this.halt && !this.busy; this.pulse(rdt); this.input.poll(rdt, this.ui.modal ? 'menu' : this.mode === 'photo' || this.mode === 'sail' ? this.mode : this.mode === 'cast' ? (this.angling.fighting ? 'fight' : 'cast') : 'menu'); this.hotkeys(); const e = st.env.s;
    this.named.tick(rdt); this.resume(); if (!this.ui.modal && this.closers.length) for (const c of this.closers.splice(0)) c();
    if (live && (this.mode === 'sail' || this.mode === 'cast')) { if (!this.prologue || st.env.s.time < 18.2) st.env.tick(rdt); /* 开场的天色停在晚霞里，等那条大鱼 */ this.progress.tick(rdt); this.apply(this.progress.drain()); for (const b of this.buffList) b.left -= rdt; if (this.buffList.some((b) => b.left <= 0)) this.buffList = this.buffList.filter((b) => b.left > 0); if ((this.autoT += rdt) > 75 && !this.angling.fighting) this.save('auto'); } else if (this.mode === 'harbor' || this.mode === 'title') st.env.tick(0);
    if (this.mode !== 'boot') { this.sync(); } st.world(e, f, rdt); st.life.paused = this.mode !== 'sail';
    switch (this.mode) {
      case 'sail': this.sailing.frame(f, rdt); this.mirror('sail'); break; case 'cast': this.sailing.nature(true); this.sailing.life(f); this.angling.frame(f, rdt); if (this.angling.phase === 'aim') this.mirror('cast'); break;
      case 'harbor': { const b = this.sail.s; st.float({ x: b.x, z: b.z, yaw: b.yaw, speed: 0, roll: 0, steer: 0 }, f.dt, { throttle: 0, sail: 0 }); st.angler.mode = 'idle'; if (this.harbor.view) { this.harbor.frame(f, rdt); if (!this.mirror('harbor')) this.cam.harbor(this.harbor.view, f.t, this.harbor.focus); } break; }
      case 'title': { const b = this.sail.s; st.float({ x: b.x, z: b.z, yaw: b.yaw, speed: 0, roll: 0, steer: 0 }, f.dt, { throttle: 0, sail: 0 }); st.angler.mode = 'sit'; this.titleCam(f.t); break; }
      case 'cine': this.cine.frame(f, rdt); break; case 'photo': this.photo.frame(rdt); break;
    }
    st.crew(f); st.fx.lens.rain = this.under > 0.5 ? 0 : e.rain * (this.mode === 'harbor' ? 0.5 : 1); st.fx.update(f); if (!this.angling.view) this.cam.apply(rdt, f.t, this.mode === 'cine' || this.mode === 'photo'); this.cam.shadow(this.mode === 'harbor' || this.mode === 'title');
    st.engine.camera.updateMatrixWorld(); if (this.mode === 'cast') this.angling.late(rdt); const c = st.engine.camera.position, h = st.seaAt(c.x, c.z); this.under = damp(this.under, c.y < h ? 1 : 0, 9, rdt);
    this.audio.ambient(e, { speed: this.mode === 'sail' ? Math.abs(this.sail.s.speed) / Math.max(4, this.sail.vmax) : 0, under: this.under, shore: clamp(1 - st.depthAt(c.x, c.z) / 14), wave: clamp(e.wind / 22) }); this.ui.tick(rdt); this.story.pump(); this.input.flush(); this.ui.touch.act = null;
  }
  /** 参赛证开着：镜头转到主角正脸；合上再推回 back 那个机位。海上、港里都能改样子 */
  private mirror(back: string) { if (looking.on) { this.cam.to('talk:look', 0.8); this.cam.portrait(); } else if (this.cam.mode === 'talk:look') this.cam.to(back, 0.8); return looking.on; }
  private hushT = 0;
  /** 灯火与水纹跟拍。没有声音的设备上（建不出音频、还没点过屏）也给一口很慢的呼吸，世界不会死掉；减弱动态时起伏减半 */
  private pulse(rdt: number) {
    const b = this.audio.bands?.(), u = U.uBeat.value, k = this.ui.settings.calm ? 0.5 : 1; this.hushT = b && b[0] + b[1] + b[2] + b[3] > 1e-3 ? 0 : this.hushT + rdt; if (b && this.hushT < 1.2) { u.set(b[0] * k, b[1] * k, b[2] * k, b[3] * k); return; }
    const t = this.st.engine.time * 1.6, q = Math.exp(-(t % 1) * 3.2) * 0.32 * k, h = Math.exp(-((t + 0.5) % 1) * 4) * 0.2 * k; u.set(q, h, h * 0.6, 0.12 * k * (1 + Math.sin(t * 0.8)));
  }
  /** 标题机位偏开多少：头一回正中是播放圆环，有存档时左边是菜单，船都得让开 */ private lean = 0.5;
  private titleCam(t: number) { const p = this.st.pose, L = this.st.ship.len, h = this.st.land.harbors[0], k = this.cam.calm ? 0 : 1, a = p.yaw + 0.55 + Math.sin(t * 0.05) * 0.1 * k; void h; const bx = p.x + Math.sin(a) * (L * 1.35 + 4.2), bz = p.z + Math.cos(a) * (L * 1.35 + 4.2); TP.set(bx, p.y + 1.9 + Math.sin(t * 0.2) * 0.08 * k, bz); TL.set(p.x - Math.sin(a + this.lean) * 14, p.y + 2.5, p.z - Math.cos(a + this.lean) * 14); this.cam.put(TP, TL, 46); }

  // ───── 开场 ─────
  /** 还在开场里：不能走开，屏上只留抛竿 */ get prologue() { return !this.progress.s.flags.opening_done; }
  /** 断弦之后打过几条：搏鱼 HUD 上的东西按它一样一样露面。旧档没记过，按图鉴里的尾数算 */
  get hudN() { const s = this.progress.s; if (this.prologue) return -1; return s.flags.hud_n ?? Object.values(s.dex).reduce((n, d) => n + d.n, 0); }
  /** 一条沙丁教完收、放、倾、BREAK，留给大影子 → 鬼头刀 → 吞舟。不扣任何东西 */
  private async opening() {
    const s = this.progress.s, st = this.st, g = this.story, A = this.angling, seed = s.seed; await this.ui.fade(1, 0); this.sail.place(s.pos.x, s.pos.z, s.pos.yaw); st.env.setTime(17); st.env.setWeather('clear', 0); this.settle(); this.cam.snap(); this.mode = 'cast'; A.tutor.reset(); A.tutor.reveal(-1); A.enter(); A.depth = 3; let done = false; const P = createPrologue(), mk = (sp: string, len: number): FishInstance => ({ ...makeFish(SPECIES_MAP.get(sp)!, new Rng(seed + P.nth), { region: 'sunny', len, mood: null }), gold: undefined, scar: undefined }) as FishInstance, dorado = () => mk('mahi', 1.15);
    this.nextFish = () => { const n = P.next(); return { fish: mk(n.sp, n.len), wait: n.wait }; };
    const big = dorado(), coach = (A.tutor.coach = new Coach(() => big)); A.extra = { chain: () => [big], assist: 1.6 };
    coach.onStep = (k) => { if (k === 'pull') g.sub('opening_sardine', { now: true }); if (k === 'live') { g.sub('opening_shadow', { always: true, now: true }); g.sub('opening_hold', { always: true }); } if (k === 'take' || k === 'mahi') void this.ui.subtitle([]); };
    A.onEvent = (e, sim) => { const sp = sim.state.fish.sp.id; if (e.k === 'bite' && e.state === 'take' && P.nth === 1) g.sub('opening_bite', { now: true }); if (e.k === 'landed' && sp === 'sardine') P.over('landed'); if (e.k === 'baitStolen') P.over('stolen'); if (sp === 'mahi' && e.k === 'tell') { if (e.tech === 'give') g.sub('opening_give', { now: true }); if (e.tech === 'bow') g.sub('opening_bow', { now: true }); } };
    let T = 0; A.script = (sim, dt) => { const F = sim.state; if (done || F.fish.sp.id !== 'mahi') return; T += dt; if (F.phase === 'broken' || F.phase === 'landing' || F.phase === 'done' || (T > 170 && F.phase === 'fight')) { done = true; void this.openingEnd({ x: F.fish.x, z: F.fish.z, yaw: F.fish.yaw }, { sp: 'mahi', len: F.fish.inst.len }); } };
    await this.ui.fade(0, 2.2); g.sub('opening_radio', { tail: () => this.mode === 'cast' && A.phase === 'aim' && P.nth <= 1 });
  }
  private async openingEnd(at: { x: number; z: number; yaw: number }, small: { sp: string; len: number }) {
    const A = this.angling, r = A.sim!.result(); this.nextFish = null; A.onEvent = A.script = null; A.extra = null; A.tutor.coach = null; this.ui.hudParts?.(null); const b = A.sim!.state.boat; this.sail.place(b.x, b.z, b.yaw); this.cam.grab(); A.drop(); this.timeScale = 1; this.mode = 'cine'; this.ui.mode('cine'); this.input.setMode('none'); void this.ui.subtitle([]); await this.cine.opening(at, small);
    void this.ui.subtitle([]); await this.ui.logo(); await this.skipCine(); const s = this.progress.s; this.story.events(bucket(this.progress, r, { ...makeFish(SPECIES_MAP.get('sardine')!, new Rng(s.seed + 1), { region: 'sunny', len: 0.14, mood: null, big: false, gold: false }), scar: undefined }, { region: 'sunny', env: this.st.env.s })); const h = this.st.land.harbors.find((x) => x.id === 'home')!; this.st.env.skipTo(19.6); this.settle(); this.story.flag('opening_done'); this.story.flag('hud_n', 0); this.story.push(async () => { await this.ui.fade(0, 1.6); }); this.enterHarbor(h.id, true); this.apply(this.progress.run({ c: 'rest', until: 19.6 }).filter((e) => e.k !== 'note')); this.story.talk('opening_home'); this.story.push(async () => { this.ui.open('look' as 'save', { first: true }); await this.closed(); }); this.save('open');
  }
  private async skipCine() { this.cine.clearFocus(); }
  get frameEnv(): EnvState { return this.st.env.s; }
}
import * as THREE from 'three';
/** 会把搏鱼停住的按钮 */ const HALT = new Set(['pause', 'map', 'bag', 'quest', 'dex', 'settings', 'baitbox', 'photo']);
const TP = new THREE.Vector3(), TL = new THREE.Vector3(), tick = () => new Promise<void>((r) => setTimeout(r, 0));
