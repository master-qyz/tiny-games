// 金库场景：流程（开场 → 搬运 → 警报 → 撤离/被捕）与各子系统的装配
import * as THREE from 'three';
import { setupLight, disposeTree } from '../core/engine.js';
import { cullBeforeRender } from '../core/cull.js';
import { clamp, damp, smooth, money } from '../core/util.js';
import { LOOT } from '../data/config.js';
import { initMaterials } from '../art/materials.js';
import { Particles } from '../art/fx.js';
import { MAPS } from './maps.js';
import { Items } from './items.js';
import { Level } from './level.js';
import { mix } from './floor.js';
import { Interact } from './interact.js';
import { VanDock } from './van.js';
import { Player } from './player.js';
import { Carry } from './carry.js';
import { Heavy } from './heavy.js';
import { Crack } from './crack.js';
import { Hazards } from './hazards.js';
import { Guards } from './guards.js';
import { Crew } from './crew.js';
import { CamRig } from './cam.js';
import { Hud } from './hud.js';
import { Tutorial } from './tutorial.js';

const _v = new THREE.Vector3();
const INTRO = 2.5, LEAVE = 1.7;

export class HeistScene {
  constructor(ctx) { Object.assign(this, ctx); this.ctx = ctx; this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(); }

  async enter({ run }) {
    this.teardown();
    initMaterials(this.engine);
    try { await Promise.race([document.fonts?.load('40px "ZCOOL QingKe HuangYou"', '装车上'), new Promise((r) => setTimeout(r, 700))]); } catch { /* 字体可缺省 */ }
    const pal = run.bank.pal, scene = (this.scene = new THREE.Scene());
    this.run = run; this.t = 0; this.phase = 'boot'; this.alarm = false; this.time = run.time; this.hs = 0; this.vanField = null; this._refT = 0; this._tick = 99; this.sw = null;
    run.overstay = 0;
    scene.background = new THREE.Color(mix(pal.bg, '#1a0f0c', 0.08)); scene.fog = new THREE.Fog(scene.background, 48, 96);
    const dark = !!run.intel.dark; this.dark = dark; this._bloom0 = this.engine.bloom; this.engine.bloom = { strength: dark ? 0.5 : 0.3, radius: 0.5, threshold: 1.3 };
    this.light = setupLight(scene, this.engine, { color: pal.light, intensity: dark ? 0.36 : [2.05, 1.62, 1.95, 1.66, 1.95, 1.85][run.bankId], dir: [-6.5, 15, 7.5], size: 17, hemi: dark ? 0.25 : [0.95, 0.84, 0.95, 0.84, 0.95, 0.9][run.bankId], env: dark ? 0.12 : 0.34, sky: '#fff4e0', ground: mix(pal.floor2, '#7a5a48', 0.4) });
    this.hemi0 = this.light.hemi.intensity;
    this.items = new Items(this); this.level = new Level(this, MAPS[run.bankId]); this.grid = this.level.grid;
    this.interact = new Interact(this); this.van = new VanDock(this); this.fx = new Particles(this.engine.quality === 'low' ? 260 : 460); scene.add(this.fx.object);
    this.player = new Player(this); this.carry = new Carry(this); this.heavy = new Heavy(this); this.crack = new Crack(this); this.haz = new Hazards(this);
    this.guards = new Guards(this); this.crew = new Crew(this); this.cam = new CamRig(this); this.camera = this.cam.cam;
    const { pools } = this.items; cullBeforeRender(scene, this.camera, this.light.light, (visit) => { for (const t in pools) for (const p of pools[t].parts) visit(p.cull, pools[t].hi); });
    this.hud = new Hud(this); this.tut = new Tutorial(this);
    this._door();
    if (dark) { // 停电：只剩手电和车灯
      const f = (this.torch = new THREE.SpotLight('#fff0c8', 95, 15, 0.62, 0.55, 1.2)); scene.add(f, f.target);
      const l = new THREE.PointLight('#ffcf8a', 26, 14, 1.4); l.position.set(this.grid.van.x, 3, this.grid.van.rear + 1.6); scene.add(l);
    } else this.torch = null;
    this.input.setLayout('heist', { action: '动作', throw: null, tool: run.stats.flash ? '闪光' : null });
    this.audio.music('heist', 0.12);
    // 开场镜头：最深处的宝物 → 玩家
    const deep = this.level.trophy || this.level.statues[0] || this.level.shelves.find((s) => s.type === 'gold') || this.grid.start;
    this.phase = 'intro'; this.introT = 0; this.cam.intro({ x: deep.x, z: deep.z }, INTRO); this.level.vaultDoor?.set(0);
    this.ui.banner(run.bank.name, `${this.engine.w < 560 ? '' : `${run.intel.id === 'none' ? run.bank.sub : `情报 · ${run.intel.name}`}　｜　`}悬赏：${run.jobText}`, 'gold', 2300);
    if (this.debug) this._startPlay();
  }

  // ---------------------------------------------------------------- 小工具（子系统共用）
  stars() { return Math.min(5, this.run.baseStars + Math.floor(this.run.overstay / 15)); }
  /** 警报后的贪婪倍率：+20% 起，每 15 秒 +10%，上限 +60% */
  greed() { return this.alarm ? Math.min(1.6, 1.2 + 0.1 * Math.floor(this.run.overstay / 15)) : 1; }
  floatP(text, kind, size = 1) { _v.set(this.player.pos.x, 2.15, this.player.pos.z); this.ui.floatAt(_v, this.camera, text, kind, size); }
  floatV(text, kind, size = 1) { _v.set(this.van.at.x + (Math.random() - 0.5) * 0.9, 2.5, this.van.at.rear); this.ui.floatAt(_v, this.camera, text, kind, size); }
  puff(p, n = 2) { _v.set(p.x, 0.12, p.z); this.fx.emit('dust', _v, n, { speed: 0.9, up: 0.5, size: 0.16 }); }
  hitStop(s) { this.hs = Math.max(this.hs, s); }
  /** 噪音：警报前扣倒计时，警报后让下一波增援提前 */
  noise(sec, text, at) {
    const s = sec * this.run.stats.noise; _v.set(at?.x ?? this.player.pos.x, (at?.y || 0) + 2.3, at?.z ?? this.player.pos.z); const n = s < 1 ? s.toFixed(1) : String(Math.round(s * 10) / 10);
    if (this.alarm) { this.guards.waveT -= s; this.ui.floatAt(_v, this.camera, text, 'bad', 0.95); return; }
    this.time = Math.max(0.05, this.time - s); this.ui.floatAt(_v, this.camera, `-${n}秒 ${text}`, 'bad', 1.15); this.hud.loss();
  }
  refuse() { if (this._refT > this.t) return; this._refT = this.t + 2.2; this.audio.play('deny'); this.ui.toast('车厢满了，拿更值钱的', 'bad', 1800); }
  /** 换货记账：一次卸货里换下多少、补进多少，停手后合并成一条提示 */
  _swap(c, plan) {
    let w = this.sw; if (!plan.pick.length && !w) return; if (!w) w = this.sw = { n: {}, net: 0 };
    for (const o of plan.pick) { w.n[o.type] = (w.n[o.type] || 0) + 1; w.net -= o.value; } w.net += c.value; w.t = 0.45;
  }
  _swapFlush() {
    const w = this.sw, unit = { cash: '捆', gold: '根', coin: '袋', painting: '幅', pallet: '垛', statue: '尊' }; this.sw = null;
    this.ui.toast(`换下 ${Object.entries(w.n).map(([t, k]) => `${k} ${unit[t] || '件'}${LOOT[t].name.replace(/[捆袋垛]$/, '')}`).join('、')}${w.net > 0 ? `，净赚 ${money(w.net)}` : ''}`, 'info', 2000);
  }
  cancelBusy() { this.player.busy?.cancel?.(); this.player.busy = null; this.interact.reset(); }
  onProjectile(L) { return this.carry.projectile(L); }
  itemBounce(L, v) { if (v < 2.2) return; const vol = clamp(v / 9, 0.12, 0.7); if (L.type === 'coin') { this.audio.play('land', { vol }); this.puff(L, 3); if (v > 5) this.fx.emit('coin', _v.set(L.x, 0.2, L.z), 4, { speed: 2, up: 2 }); } else if (L.type === 'gold') this.audio.play('gold', { vol: vol * 0.7, rate: 0.8 + Math.random() * 0.3 }); }
  onTake(type) { this.tut.took(type); }
  onHoop() { this.tut.threw(); }
  /** 搬空比例：按每件的基准价值算，不含贪婪 / 投篮 / 完好加成 */
  clearRatio() { return clamp(this.van.base / this.level.total, 0, 1); }
  onLoaded(c, plan) { this.run.clear = this.clearRatio(); this._swap(c, plan); if (!c.hoop) this.hud.kick(this.hud.e.total, 'pop'); }
  jobProgress() {
    const r = this.run, n = r.jobN, id = r.job.id;
    if (id === 'gold' || id === 'cash') return `${Math.min(n, r.count[id] || 0)}/${n}`; if (id === 'box') return `${Math.min(n, r.boxes)}/${n}`; if (id === 'full') return `${Math.min(100, Math.round(this.van.ratio * 100))}%`;
    if (id === 'greedy') return `${Math.min(n, Math.floor(r.overstay))}/${n}秒`; if (id === 'clean') return r.grabs ? '失败' : ''; if (id === 'ghost') return this.alarm ? '失败' : ''; return '';
  }

  // ---------------------------------------------------------------- 驾驶座
  _door() {
    const d = this.grid.van.door, S = this;
    this.interact.add({
      x: d.x, z: d.z, y: 2.7, r: 1.35, pri: -0.2, kind: 'leave', touch: '上车',
      ready: (t) => { const P = S.player; if (P.held?.kind === 'pallet') return 0; const empty = !S.run.cargo.length; t.verb = empty ? '空车开走？' : '上车撤离'; t.sub = P.held || P.bag.length ? '手里的东西带不走' : empty ? '车厢还是空的' : `已装 ${money(S.van.value)}`; t.val = 0; return 1; },
      down: (t) => { t.prog = 0; }, up: (t) => { t.prog = 0; }, hold: (t, dt) => { t.prog = (t.prog || 0) + dt / (S.run.cargo.length ? 0.6 : 1.4); S.player.slow = 0.2; if (t.prog >= 1) S.leave(); },
    });
  }

  // ---------------------------------------------------------------- 流程
  _startPlay() { if (this.phase !== 'intro') return; this.phase = 'play'; this.cam.path = null; this.level.vaultDoor?.set(1); this.ui.bannerEl.hidden = true; this.tut.start(); }
  startAlarm() {
    this.alarm = true; this.time = 0; this.audio.play('alarm'); this.audio.play('doorbang'); this.engine.shake(0.8); this.guards.startAlarm(); this.hud.hurt();
    this.ui.banner('安保到了！', '赃款价值 +20%，越贪越高，也越危险', 'bad', 2200);
  }
  _finalize(ok) {
    const r = this.run; r.stars = this.stars(); r.loadRatio = this.van.ratio; r.clear = this.clearRatio(); r.overstay = this.alarm ? r.overstay : 0; this.tut.finish(ok && r.cargo.length > 0);
  }
  leave() {
    if (this.phase !== 'play') return; this.cancelBusy(); const crew = this.crew.board(); if (this.sw) this._swapFlush(); this._finalize(true); this.phase = 'leaving'; this.leaveT = 0; const P = this.player; P.hidden = true; P.vx = P.vz = 0; P.held && this.carry.release();
    if (crew > 0) this.ui.toast(`队员抱着货跳上车 +${money(crew)}`, 'good', 1800); this.audio.play('board'); this.audio.play('engineStart', { delay: 0.25 }); this.input.setLayout(null); this.hud.tut(null); this.hud.root.classList.add('out');
  }
  busted(g) {
    if (this.phase !== 'play') return; this._finalize(false); this.run.busted = true; this.phase = 'busted'; this.bustT = 0; this.cancelBusy(); this.audio.play('bust'); this.engine.shake(0.9); this.game.timeScale = 0.25;
    this.ui.banner('被捕了！', this.run.cargo.length ? '车里的货还能保住一部分' : '两手空空……', 'bad', 2600); this.player.grab = { t: -99, dur: 99, guard: g }; this.input.setLayout(null);
  }
  _end() { if (this.phase === 'done') return; this.phase = 'done'; this.game.timeScale = 1; this.audio.stopLoops(); this.game.finishHeist(this.run); }

  // ---------------------------------------------------------------- 每帧
  update(dt, rawDt = dt) {
    if (!this.run || this.phase === 'boot' || this.phase === 'done') return;
    if (this.hs > 0) { this.hs -= rawDt; dt *= 0.05; }
    this.t += dt; const P = this.player, inp = this.input;
    if (this.phase === 'intro') {
      this.introT += dt; this.level.vaultDoor?.set(smooth(clamp((this.introT - 0.15) / 0.95, 0, 1))); if (this.introT < 0.2) this.audio.play('step', { vol: 0 });
      if (this.introT >= INTRO || (this.introT > 0.35 && (inp.btn('action').pressed || inp.btn('throw').pressed || Math.hypot(inp.move.x, inp.move.y) > 0.4))) this._startPlay();
    }
    if (this.phase === 'play') this._clock(dt); if (this.sw && (this.sw.t -= dt) <= 0) this._swapFlush();
    if (this.phase === 'play' && inp.btn('tool').pressed) this.haz.tool();
    P.update(dt); P.slow = 1;
    this.interact.update(dt); this.carry.update(dt); this.crack.update(dt); this.heavy.update(dt); this.haz.update(dt); this.guards.update(dt); this.crew.update(dt);
    if (this.phase === 'leaving') { this.leaveT += dt; this.van.depart(this.leaveT, dt); const r = this.van.root.position; if (this.leaveT > 0.4) this.fx.emit('smoke', _v.set(r.x + (Math.random() - 0.5) * 1.6, 0.25, r.z + 1.8), 2, { speed: 1.4, up: 0.8, size: 0.55 }); if (this.leaveT > 0.45 && !this._scr) { this._scr = true; this.audio.play('whoosh'); this.audio.loop('skid', 0.7); this.engine.shake(0.4); } if (this.leaveT >= LEAVE) { this._scr = false; this._end(); return; } }
    if (this.phase === 'busted') { this.bustT += rawDt; if (this.bustT > 2.1) { this._end(); return; } }
    this.items.update(dt); this.level.update(dt); this.van.update(dt); this.fx.update(dt); this.cam.update(dt); this.tut.update(dt); this.hud.update(rawDt);
    this._lights(dt); this._sound();
  }
  _clock(dt) {
    const run = this.run;
    if (!this.alarm) {
      this.time -= dt * (this.haz.seen ? 3 : 1); const s = Math.ceil(this.time);
      if (s !== this._tick) { this._tick = s; if (s <= 10 && s > 0) this.audio.play('tick', { rate: s <= 5 ? 1.2 : 1 }); if (s <= 15 && s > 0) this.audio.play('heartbeat', { vol: 0.5 + (15 - s) * 0.03 }); if (s === 15) this.ui.toast('还剩 15 秒，该往车上撤了', 'bad', 1800); }
      if (this.time <= 0) this.startAlarm();
    } else {
      const a = this.stars(); run.overstay += dt; if (this.stars() > a) { this.audio.play('guardshout'); this.ui.toast(`通缉升级 · ${this.stars()} 星`, 'bad', 1500); }
    }
  }
  _lights(dt) {
    const P = this.player, c = this.cam.t; this.light.follow(this.phase === 'leaving' ? this.grid.van.x : c.x, this.phase === 'leaving' ? this.van.root.position.z : c.z - 1.5);
    const al = this.alarm ? 1 : 0; this._al = damp(this._al || 0, al, 2, dt); this.light.hemi.intensity = this.hemi0 * (1 - this._al * 0.3); this.light.hemi.color.setRGB(1, 0.91 - this._al * 0.28, 0.75 - this._al * 0.33);
    if (this.torch) { this.torch.position.set(P.pos.x, 2.6, P.pos.z); this.torch.target.position.set(P.pos.x + Math.sin(P.yaw) * 5, 0, P.pos.z + Math.cos(P.yaw) * 5); this.torch.target.updateMatrixWorld(); }
  }
  _sound() {
    const run = this.run, near = this.alarm ? 1 : clamp(1 - this.time / run.time, 0, 1); this.audio.music('heist', this.alarm ? 1 : 0.12 + near * 0.6 + (this.time < 15 ? 0.15 : 0));
    const live = this.phase === 'play' || this.phase === 'leaving'; this.audio.loop('alarm', this.alarm && live ? 0.45 : 0); this.audio.loop('siren', live && (this.alarm || this.time < 9) ? (this.alarm ? 0.3 : 0.3 * (1 - this.time / 9)) : 0);
  }

  exit() { this.audio.stopLoops(); this.teardown(); this.input.setLayout(null); }
  teardown() {
    if (!this.run) return; this.phase = 'done'; if (this._bloom0) { this.engine.bloom = this._bloom0; this._bloom0 = null; } this.hud?.dispose(); this.engine.trauma = 0; this.scene.traverse((o) => { if (o.isLight) o.shadow?.dispose(); }); disposeTree(this.scene); this.level.floor.tex.dispose(); this.level.table.material.map.dispose(); this.run = null;
    for (const k of ['items', 'level', 'grid', 'interact', 'van', 'fx', 'player', 'carry', 'heavy', 'crack', 'haz', 'guards', 'crew', 'hud', 'tut', 'light']) this[k] = null;
  }
}
