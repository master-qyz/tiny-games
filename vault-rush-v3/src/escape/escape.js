// 撤离追车：场景搭建与流程。逻辑全部在 (s, x, y) 路面坐标里推进，渲染时再映射到世界。
import * as THREE from 'three';
import { disposeTree } from '../core/engine.js';
import { clamp, damp, makeRng, money } from '../core/util.js';
import { KEYCAP } from '../core/input.js';
import { ESCAPE } from '../data/tune.js';
import { dress } from '../data/compat.js';
import { initMaterials } from '../art/materials.js';
import { palette, skyDome } from '../art/city.js';
import { bakeSky } from '../art/sky.js';
import { cashGeo, goldGeo, cashMat, goldMat } from '../art/loot.js';
import { makeLight } from './looks.js';
import { railWall, setLean, carBumper, carWheel, carPanel } from './setpieces.js';
import { ROUTES, planSections, CHUNK } from './routes.js';
import { Track } from './track.js';
import { Road } from './road.js';
import { Props } from './pool.js';
import { cullBeforeRender } from '../core/cull.js';
import { Dresser, roadColors, roadLayers, LAMP_GAP, LAMP_IN } from './dress.js';
import { surfaceUniforms } from './surface.js';
import { setCityLook } from '../art/facade.js';
import { detailTex } from '../art/detail.js';
import { Deco } from './deco.js';
import { Ambient } from './ambient.js';
import { Effects } from './effects.js';
import { Dyn, Bodies } from './bodies.js';
import { Solids } from './solids.js';
import { Plan } from './director.js';
import { Obstacles } from './obstacles.js';
import { Traffic } from './traffic.js';
import { Police } from './police.js';
import { Heli } from './heli.js';
import { Crowd } from './crowd.js';
import { Van } from './van.js';
import { Cam } from './cam.js';
import { Hud } from './hud.js';
import { makeFinale } from './finale.js';
import { makeBackdrop } from './backdrop.js';
import { Mirror } from './mirror.js';
import { RoadReflection, mirrored } from './reflect.js';

const _p = new THREE.Vector3();
const INTRO = 1.9;
const BITS = [['bit_bumper', carBumper], ['bit_wheel', carWheel], ['bit_panel', carPanel]];
const RING = [[-9, 1.2], [8.5, 3.4], [-4.5, 5.4], [-13.5, -1.6], [13, 0.4], [-15, 3.6]]; // 收尾时警车停的位置 [前后, 朝路中间]：离面包车和彼此都留出车身
const MIRRORED = /^(b|cont|lamp|line|wash|gate|crane|car|lowcar|pylon|cables|stall|neon|gantry|tlight)\d*$/; // 湿路面上映得出的街景
const BEHIND = /^(b|cont|rock|tree|lamp|pylon|cables)\d*$/; // 后视镜里要看到的街景

export class EscapeScene {
  constructor(ctx) {
    Object.assign(this, ctx); this.ctx = ctx;
    this.camera = new THREE.PerspectiveCamera(62, 1.6, 0.15, 620);
    initMaterials(this.engine);
  }

  async enter({ run }) {
    this.run = dress(run);
    this.route = run.route; const R = (this.R = ROUTES[this.route.key]);
    this.rng = makeRng((run.seed ^ 0x5eed) >>> 0);
    this.scene = new THREE.Scene(); this.scene.add(this.camera);
    // 难度热度 0~1.3：这一家有多难、惹了几颗星
    this.heat = clamp((run.rank * 0.62 + (run.stars - 1) * 0.72) / 5.2, 0, 1.3);
    this.harsh = ESCAPE.hurt[run.rank] * (1 + Math.max(0, run.stars - run.stars0) * ESCAPE.star);
    this.t = 0; this.over = null; this.loseKind = null; this.extraCops = 0; this.slowT = 0; this.slowK = 1; this.pressure = 0;
    // 第 1 关放宽受伤；从没成功撤离过的玩家再加一层保护（受伤减半、只有一辆警车能贴身、教学播完才开始侧撞）
    this.rookie = run.rank === 0 && !this.state.d.stat.wins; this.ease = this.rookie ? 0.5 : run.rank === 0 ? 0.66 : 1; this.idle = 0;
    this.scrape = this.scrT = this.scufT = 0; this.sir = 0; this.kick = { s: 0, x: 0, y: 0, r: 0, vs: 0, vx: 0, vy: 0, vr: 0 }; this.lastSlow = -9; this.rams = 0; this.heliDone = this.rained = false;
    this.throwCd = 0; this.throwMax = 3; this.sprint = false; this.noSpawn = true; this.noWalls = false; this.guard = false; this.launchK = null; this.camFloor = 0;
    this.oilLeft = run.stats.oil; this.finished = false; this.inTunnel = false; this.tunnelK = 0;
    this.gross = Math.max(1, run.cargo.reduce((a, c) => a + c.value, 0));
    run.lost = 0; run.nearMiss = 0; run.nearCash = 0; run.jumped = run.beatTrain = run.escaped = false; run.armorLeft = 1;
    this.count = { hits: 0, rams: 0, throws: 0 };

    // —— 光与天空
    const pal = (this.pal = palette(this.route.time, this.route.key)), time = this.route.time;
    setCityLook(pal.T, this.engine.tier); setLean(this.engine.tier); // 先定画质档，楼模和小布景按它选精细度
    this.wet = time === 'rain'; this.dark = time === 'night' || time === 'rain' || time === 'dusk';
    this.light = makeLight(this, pal);
    this.sky = skyDome(time, this.route.key, this.engine.tier); this.scene.add(this.sky); bakeSky(this.engine.renderer, this.sky);
    this.base = { sun: this.light.light.intensity, hemi: this.light.hemi.intensity, env: pal.env };

    // —— 路与街景
    const plan = planSections(this.route);
    this.track = new Track(R, plan, this.rng);
    const st = run.stats; this.vRef = R.speed * (1 + (st.topSpeed - 1) * 0.62) * (1 - st.loadPenalty * Math.min(1, run.loadRatio)) * 0.95;
    this.introT = INTRO; this.dyn = new Dyn(this.scene, this.track);
    this.bodies = new Bodies(this); this.bits = BITS.map(([n, make]) => this.dyn.def(n, make, 14)); // 撞下来的保险杠、轮子、车门板
    this.fx = new Effects(this);
    this.solid = new Solids(this); this.van = new Van(this); this.solid.add(this.van);
    this.police = new Police(this);
    this.obs = new Obstacles(this);
    this.plan = new Plan(this, plan);
    this.traffic = new Traffic(this);
    this.fin = makeFinale(this);
    this.heli = new Heli(this);
    this.crowd = new Crowd(this);
    const colors = roadColors(this.route.key, pal);
    this.props = new Props(this.scene, this.track);
    this.dresser = new Dresser(this.props, this.track, R, this.route, this.rng, (ci) => this.plan.cross.has(ci));
    if ((this.dresser.rail = this.fin.sc)) this.props.def('rwall', railWall, 8);
    this.dresser.nearGap = (ci) => !!this.fin.h1 && ci * CHUNK > this.fin.h1 - 130 && ci * CHUNK < this.fin.h2 + 60;
    this.dresser.tunnelEdge = (s) => { const a = this.zoneAt(s - 1), b = this.zoneAt(s + CHUNK + 1); return a !== 'tunnel' ? 'in' : b !== 'tunnel' ? 'out' : null; };
    if (this.engine.tier > 1) this.dresser.deco = new Deco(this.props, this.track, this.route, run.seed || 1, this.dresser.crossAt); if (this.dresser.deco) this.dresser.deco.rail = this.fin.sc;
    this.dresser.warm();
    this.cash = this.dyn.def('cash', () => new THREE.Mesh(cashGeo, cashMat), 60); this.goldP = this.dyn.def('gold', () => new THREE.Mesh(goldGeo, goldMat), 30);
    this.surf = surfaceUniforms(pal.T, this.engine.tier); this.surf.uLamp.value.y = LAMP_GAP[this.route.key]; this.surf.uLamp.value.z = LAMP_IN[this.route.key];
    this.road = new Road(this.scene, this.track, R, colors, this.props, {
      u: this.surf, tier: this.engine.tier, layers: roadLayers(this.route.key), zone: (ci) => this.zoneAt(ci * CHUNK + 20), cross: (ci) => this.plan.cross.has(ci), edge: (ci, sd) => this.edgeAt(ci, sd),
      dress: (ci, list) => { if (this.isGarage(ci)) this.dresser.yard(ci, list, this.fin.sd); else if (!this.isGap(ci)) this.dresser.dress(ci, list, this.zoneAt(ci * CHUNK + 20)); }, hideRoad: (ci) => this.isGap(ci),
    });
    this.backdrop = makeBackdrop(this); this.amb = this.engine.tier > 1 ? new Ambient(this) : null;
    this.road.update(0);

    // —— 开场：城市路线从侧街甩尾冲出，其余路线从路肩烧胎起步
    const alley = R.edge === 'street';
    Object.assign(this.van, { s: 14, x: alley ? -R.half - 7 : -R.half + 2.2, v: this.van.top0 * (alley ? 0.3 : 0.2), vx: alley ? 14 : 5, yaw: alley ? 1.2 : 0.55 });
    this.noWalls = alley; this.cam = new Cam(this);
    this.input.setLayout('escape', { throw: '氮气', action: '撒钱', tool: st.oil ? '漏油\n×' + st.oil : null });
    this.hud = new Hud(this);
    this.mirror = new Mirror(this, this.hud.mirror); this.road.onMesh = Mirror.show; this.props.onPool = (n, p) => { if (BEHIND.test(n)) p.meshes.forEach(Mirror.show); };
    for (const o of [this.sky, this.fx.parts.object, this.fx.sk, ...this.road.meshes, ...this.backdrop.meshes, ...[this.fx.red, this.fx.blue, this.fx.blobs, ...this.crowd.pools, ...this.dyn.map.values()].flatMap((p) => p.meshes), ]) Mirror.show(o);
    for (const [n, p] of this.props.pools) this.props.onPool(n, p);
    if (pal.T.wet || pal.T.night) { // 湿路倒影（高画质起）
      const rf = (this.rf = new RoadReflection(this)); rf.apply(this.road.roadMat, { strength: 0.14, edge: 0.95, blur: 2.6, gloss: 0.62, warp: 0.05 }); rf.apply(this.road.sideMat, { strength: 0.08, edge: 0.6, blur: 3, gloss: 0.62, warp: 0.05 });
      for (const o of [this.sky, this.van.root, this.fin.root, ...this.backdrop.meshes]) mirrored(o); for (const [n, p] of [...this.props.pools, ...this.dyn.map]) if (MIRRORED.test(n)) p.meshes.forEach(mirrored);
      this.scene.userData.reflect = rf;
    }
    for (const t of this.traffic.types) t.pools.sort();
    if (st.oil) this.oilDecals = this._oilPool();
    const { props, dyn, crowd } = this; cullBeforeRender(this.scene, this.camera, this.light.light, (visit) => { for (const m of [props.pools, dyn.map]) for (const p of m.values()) visit(p.cull, p.n); for (const p of crowd.pools) visit(p.cull, p.n); }, () => this.engine.tier);
    this.rf?.cullWith(this.scene, [...props.pools, ...dyn.map].filter(([n, p]) => p.cull && MIRRORED.test(n) && p.meshes[0].layers.test(this.rf.cam.layers)).map(([, p]) => p));
    this._q = () => this._quality(); this.engine.onQuality.add(this._q);
    this.audio.music('escape', 0.35); this.audio.play('engineStart'); this.audio.play('policespin', { vol: 0.7 });
    this.ui.banner(this.route.name, `${'★'.repeat(run.stars)} 通缉 · 甩掉警察，回到安全屋`, 'gold', 1700);
    this._tips();
  }

  // ---------- 路段查询 ----------
  /** 段落地貌：street | alley | tunnel | containers | rail | quay | rock | sea */
  zoneAt(s) {
    const x = this.plan.at(clamp(s, 0, this.plan.total)), R = this.R;
    if (x.type === 'narrow' && s >= x.s0 && s < x.s1) return R.tunnel;
    if (R.edge === 'cliff') return s > this.seaFrom() ? 'sea' : 'rock';
    if (this.route.finale === 'bridge' && this.fin && s > this.fin.h1 - 90) return 'sea';
    return R.edge;
  }
  zone(s) { return this.zoneAt(s); }
  /** 跨海大桥路线：过隧道后就是海 */
  seaFrom() { return (this._sea ??= {})[this.plan.total] ??= this.plan.sections.find((x) => x.type === 'narrow').s1; }
  edgeAt(ci, sd) {
    const z = this.zoneAt(ci * CHUNK + 20);
    if (z === 'rock') return sd < 0 ? 'rock' : 'drop';
    if (z === 'quay' || z === 'containers') return sd < 0 || z === 'containers' ? 'quay' : 'wharf';
    return z;
  }
  isGap(ci) { const f = this.fin; return !!f?.h1 && ci * CHUNK >= f.h1 && ci * CHUNK < f.h2; }
  isGarage(ci) { return !!this.fin?.sd && (ci + 1) * CHUNK > this.fin.sd - 4; }
  /** 路边可用的余量（米）：车身外沿能超出路面多少 */
  margin(s, sd) {
    const f = this.fin?.margin(s, sd); if (f != null) return f;
    return Math.min(this._verge(s, sd), this._verge(s + 5, sd)); // 快到洞口就先收窄，车身不蹭进门框
  }
  _verge(s, sd) {
    switch (this.zoneAt(s)) { case 'tunnel': return 0.35; case 'alley': return 0.35; case 'containers': return 1.2; case 'rail': return 1.55; case 'quay': return 1.25; case 'rock': return sd < 0 ? 1.7 : 1.4; case 'sea': return 0.85; default: return 0.75; }
  }
  ground(s, x) { return Math.max(this.obs.ground(s, x), this.fin.on || this.fin.h1 ? this.fin.ground(s, x) : 0) || (this.fin.h1 ? Math.min(0, this.fin.ground(s, x)) : 0); }
  groundPitch(s, x) { return this.obs.pitch(s, x) || this.fin.pitch(s, x); }
  get remain() { return 1 - clamp(this.run.lost / this.gross, 0, 1); }

  // ---------- 主循环 ----------
  update(dt, raw) {
    if (this.finished) return;
    // 慢动作：按真实时间计时，结束后平滑恢复
    if (this.slowT > 0) { this.slowT -= raw; this.game.timeScale = this.slowK; } else this.game.timeScale = Math.min(1, this.game.timeScale + raw * 3.2);
    this.t += dt;
    const van = this.van, I = this.input;
    this.fx.beginFrame(); this.dyn.begin();
    const intro = this.t < INTRO;
    if (!this.over) {
      const ctl = (this._ctl ||= { x: 0, y: 0, nitro: false });
      ctl.x = I.move.x; ctl.y = I.touch && Math.abs(I.move.x) > 0.35 && !I.b.down.down ? 0 : I.move.y; ctl.nitro = I.btn('throw').down;
      this.idle = Math.abs(ctl.x) > 0.12 || ctl.y < -0.5 || ctl.nitro ? 0 : this.idle + dt;
      if (intro) { ctl.x = ctl.x * 0.4 + clamp(-van.x * 0.12, -1, 1) * 0.6; ctl.y = 0; ctl.nitro = ctl.nitro && this.t > 1.2; if (Math.abs(van.x) < this.R.half - 2) this.noWalls = false; if (Math.random() < dt * 60) this.fx.emit('smoke', van.s - 1.6, van.x - 1, 0.2, 1, { drag: 0.3, size: 1.1, life: 0.9, up: 0.8, color: '#eadfd0' }); }
      else this.noWalls = false;
      if (!intro && this.noSpawn) this.noSpawn = false;
      van.update(dt, ctl);
      if (I.btn('action').pressed) this.throwCash();
      if (I.btn('tool').pressed) this.dropOil();
      if (this.police.bust > 0.1 && (I.btn('throw').pressed || I.btn('action').pressed)) { this.police.bust = Math.max(0, this.police.bust - 0.14); van.v += 2.5; for (const p of this.police.list) if (Math.abs(p.s - van.s) < 7) p.vx += Math.sign(p.x - van.x) * 5; this.engine.shake(0.12); }
      if (!this.fin.on && van.s > this.fin.trig) this.fin.begin();
    } else this._outro(dt, raw);
    this.throwCd = Math.max(0, this.throwCd - dt);
    this.plan.update();
    this._helicopter(dt);
    this.obs.update(dt); this.traffic.update(dt); this.police.update(dt); this.bodies.update(dt); this.fin.update(dt); this.crowd.update(dt);
    // 大家都动完了：把压在一起的分开、结算撞击，再照最终位置画出来
    this.solid.resolve(dt); van.pose(dt); this.obs.draw(); this.traffic.draw(); this.police.draw(dt);
    // 压迫感：贴身警车数量与距离，驱动镜头、音乐
    this.pressure = damp(this.pressure, this.over ? 0 : clamp(this.police.near * 0.4 + this.police.bust, 0, 1), 2.4, dt);
    this.fx.update(dt); this.fx.endFrame(); this.dyn.end();
    this.road.update(van.s);
    this._ambience(dt);
    this.cam.update(dt, raw); this._knock(dt);
    this.track.pos(van.s + (this.engine.tier > 1 ? 24 : 12), 0, 0, _p); this.light.follow(_p.x, _p.z, _p.y); this.light.air.base(_p.y);
    this._surface(); this.amb?.update(dt); this.rf?.aim(); this.sky.position.copy(this.camera.position); this.backdrop.update(dt, this); this.mirror.update(raw);
    this._sound(dt);
    this.hud.update(raw); this._tipTick(dt);
  }
  _helicopter(dt) {
    const r = this.plan.heliRange, s = this.van.s;
    if (r && !this.over) { if (!this.heli.on && s > r[0] && s < r[1] - 60 && !this.heliDone) this.heli.start(); if (this.heli.on && s > r[1]) { this.heli.stop(); this.heliDone = true; } }
    this.heli.update(dt);
  }
  /** 路面着色器要知道车灯和镜头在路面坐标里的位置 */
  _surface() {
    const u = this.surf, v = this.van, c = this.camera.position, o = this.track.at(v.s), dx = c.x - o.x, dz = c.z - o.z;
    u.uVan.value.set(v.x, v.s, v.vx / Math.max(12, v.v), 0); u.uCam.value.set(-Math.cos(o.h) * dx + Math.sin(o.h) * dz, v.s + Math.sin(o.h) * dx + Math.cos(o.h) * dz, Math.max(0.5, c.y - o.y), 0);
  }
  /** 隧道里压暗主光，出洞恢复 */
  _ambience(dt) {
    const z = this.zoneAt(this.van.s + 4); const inT = z === 'tunnel';
    if (inT !== this.inTunnel) { this.inTunnel = inT; this.audio.play('whoosh', { vol: 0.7, rate: inT ? 0.8 : 1.1 }); }
    this.tunnelK = damp(this.tunnelK, inT ? 1 : 0, 6, dt);
    const k = this.tunnelK; this.light.light.intensity = this.base.sun * (1 - k * 0.82); this.light.hemi.intensity = this.base.hemi * (1 - k * 0.25);
  }
  _sound(dt) {
    const v = this.van, A = this.audio, r = v.v / v.top0, live = !this.over;
    A.loop('engine', v.tumble ? 0 : live ? 0.55 + (v.boosting ? 0.25 : 0) : 0.3, { rate: 0.6 + r * 0.75 + (v.air ? 0.35 : 0) + (v.boosting ? 0.2 : 0) });
    A.loop('nitro', v.boosting && live ? 0.8 : 0); A.loop('wind', clamp(r * 0.5 + (v.air ? 0.3 : 0), 0, 0.9));
    A.loop('skid', !v.air && live ? clamp(Math.abs(v.drift) * 0.7 + (Math.abs(v.latA) > 17 ? 0.35 : 0) + (v.scrape > 0.5 ? 0.3 : 0) + (this.t < INTRO ? 0.8 : 0), 0, 0.9) : 0);
    const close = this.police.active ? clamp(1 - (this.police.close ?? 99) / 60, 0.15, 1) : 0; this.sir = damp(this.sir || 0, live ? close * 0.55 : close * 0.2, 2, dt); A.loop('siren', this.sir);
    if (live) this._mus = damp(this._mus ?? 0.35, clamp(0.35 + this.pressure * 0.4 + (this.fin.on ? 0.4 : 0) + (this.plan.at(v.s).type === 'rush' ? 0.25 : 0), 0, 1), 1, dt), A.music('escape', this._mus);
  }

  // ---------- 玩家技能 ----------
  onBoost() { this.audio.play('nitro'); this.cam.punch(5); this.engine.shake(0.16); this.fx.emit('fire', this.van.s - 2.7, this.van.x, 0.6, 10, { drag: 0.75, speed: 3, size: 0.55 }); this.used = true; }
  throwCash() {
    if (this.throwCd > 0 || this.remain < 0.06) { if (this.throwCd <= 0) this.ui.toast('车里没什么可扔的了', 'bad'); return; }
    const van = this.van, left = this.gross - this.run.lost, amt = left * 0.04;
    this.throwMax = this.sprint ? 0.9 : 3; this.throwCd = this.throwMax; this.count.throws++; this.threw = true;
    this.run.lost += amt; van.setRemain(this.remain); this.hud.lose();
    for (const [dx, n] of [[-0.7, 16], [0, 18], [0.7, 16]]) this.fx.emit('cash', van.s - 2.6, van.x + dx, 1.5 + van.h, n, { drag: 0.42, speed: 7, up: 5, side: dx * 5, life: 2.4 });
    for (let i = 0; i < 5; i++) this.bodies.add(this.cash, van.s - 2.6, van.x + (Math.random() - 0.5), 1.4 + van.h, { vs: van.v * 0.5, vx: (Math.random() - 0.5) * 9, vy: 4 + Math.random() * 4, spin: 10, life: 2.4, lift: 0.08 });
    this.audio.play('throwcash'); this.cam.punch(2);
    const n = this.police.cashStun(), folk = this.crowd.rush(van.s);
    this.ui.floatAt(this.track.pos(van.s - 1, van.x, 2.6 + van.h, _p), this.camera, '-' + money(amt), 'bad', 0.95);
    if (n) this.floatVan(folk > 2 ? `人群堵住 ${n} 辆警车` : `${n} 辆警车被钞票糊住`, 'good', 1);
    if (this.sprint) { van.speedMul = Math.min(1.3, van.speedMul + 0.045); van.v += 1.6; this.floatVan('减重 +4%', 'good', 1); }
    if (this.police.bust > 0) this.police.bust = Math.max(0, this.police.bust - 0.4);
  }
  dropOil() {
    if (this.oilLeft <= 0) { if (!this.run.stats.oil) return; this.ui.toast('漏油用完了', 'bad'); return; }
    this.oilLeft--; const v = this.van; this.police.oil(v.s - 4, v.x); this.audio.play('oil'); this.floatVan('漏油！', 'info', 1);
    for (let i = 0; i < 3; i++) this.fx.emit('dust', v.s - 3, v.x + (i - 1) * 0.8, 0.3, 6, { drag: 0.2, speed: 3, up: 2, color: '#2a2026', size: 0.45, life: 0.9 });
    (this.oilDecals ||= this._oilPool()).add(v.s - 5, v.x);
  }
  _oilPool() {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#1a1218'; g.beginPath(); for (let i = 0; i <= 20; i++) { const a = (i / 20) * 6.283, r = 24 + Math.sin(i * 2.7) * 5; g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); } g.fill();
    const tex = new THREE.CanvasTexture(c), geo = new THREE.PlaneGeometry(6.5, 7.5).rotateX(-Math.PI / 2), mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.08, metalness: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const seed = new THREE.Mesh(geo, mat); seed.visible = false; this.scene.add(seed); Mirror.show(seed); // 藏一块在场景里：着色器随转场一起编好，贴图也随场景释放
    return { add: (s, x) => { const m = new THREE.Mesh(geo, mat); this.track.place(m, s, x, 0.03); this.scene.add(m); Mirror.show(m); } };
  }

  // ---------- 事件 ----------
  /** 屏幕上方预警。dir: left|right|up */
  warn(text, dir = 'up', secs = 2) { if (this.over) return; this.hud.warn(text, dir, secs); this.audio.play('tick', { vol: 0.7, rate: 1.2 }); }
  ramWarn(side) { this.hud.ram(side); this.rams = (this.rams || 0) + 1; if (this.rams === 1) this._tip(`警车要撞过来了！<em>往${side > 0 ? '右' : '左'}打方向撞回去</em>`, 2.6); }
  /** 受伤与掉货倍率。保护只给在开车的人：几秒不碰操作就按原伤害算 */
  get hurtK() { return this.run.stats.hitMult * (this.idle > 4 ? 1 : this.ease); }
  /** 可以开始侧撞了：首次撤离要等教学提示播完 */
  get ramOK() { return !this.rookie || (!this.tipQ.length && !this.tipNow && this.t > 9) || this.t > 24; }
  slow(k, secs) { this.slowK = k; this.slowT = Math.max(this.slowT, secs); this.game.timeScale = k; }
  /** 车顶飘字。短时间内多条会错开排，坏消息在左、好消息在右，互不遮挡 */
  floatVan(text, kind, size = 1) {
    const p = this.engine.project(this.track.pos(this.van.s, this.van.x, 2.7 + this.van.h, _p), this.camera, (this._fp ||= {})), L = (this._fl ||= [0, 0]), i = kind === 'bad' ? 0 : 1;
    const wide = this.engine.w > 700, now = this.t; if (now - (this._ft?.[i] ?? -9) > 0.55) L[i] = 0; (this._ft ||= [-9, -9])[i] = now;
    this.ui.float(clamp(p.x + (i ? 1 : -1) * (wide ? 150 : 74), 90, this.engine.w - 90), p.y + 20 - L[i] * 32, text, kind, size * (wide ? 1 : 0.85)); L[i] = (L[i] + 1) % 4;
  }

  /** 统一的受撞入口 */
  crash({ dmg = 0, loss = 0, shake = 0.4, at, n, side = 1, heavy = false, light = false }) {
    if (this.over) return;
    const van = this.van; if (n) { van.jolt(n, clamp(shake * 1.5, 0.2, 1.3)); this.knock(n, shake); }
    if (at) { this.fx.emit('spark', at[0], at[1], at[2], heavy ? 22 : 10, { drag: 0.7, speed: heavy ? 9 : 6, up: 4 }); if (heavy) { this.fx.emit('smoke', at[0], at[1], at[2], 6, { drag: 0.6, speed: 3, size: 1 }); this.fx.emit('glass', at[0], at[1], at[2] + 0.4, 12, { drag: 0.7, speed: 6 }); } }
    this.engine.shake(n ? shake * 0.8 : shake); this.audio.play(heavy ? 'crash' : light ? 'bump' : 'hit', { vol: light ? 0.55 + Math.min(0.35, shake) : 0.75 + Math.min(0.25, shake * 0.4), pan: side * 0.35, rate: heavy ? 1.08 - Math.min(0.16, shake * 0.16) : 1 });
    if (heavy) this.slow(0.22, 0.1);
    if (this.guard) return;
    const soft = van.inv > 0 ? 0.3 : 1; // 刚被撞过：短暂减伤，避免连环车祸一下带走
    van.inv = Math.max(van.inv, heavy ? 1.5 : 0.7);
    van.hp -= dmg * this.hurtK * soft * this.harsh;
    if (dmg > 3) { this.count.hits++; this.hud.hurt(heavy); this.traffic.combo = 0; this.cam.punch(heavy ? -5 : -2); }
    if (loss > 0) this.loseCargo(loss * this.hurtK * soft, null, side);
    if (van.hp <= 0) { van.hp = 0; this.lose('wreck'); }
  }
  /** 镜头挨一下：朝被撞开的方向弹出去再弹回来，不是乱抖 */
  knock(n, k) { const K = this.kick; K.vx -= n.nx * 9 * k; K.vs -= n.ns * 12 * k; K.vr -= n.nx * 0.5 * k; K.vy -= Math.abs(n.ns) * 2.6 * k; }
  _knock(dt) {
    const K = this.kick, c = this.camera, h = this.track.at(this.van.s).h, d = Math.exp(-9 * dt), W = 170 * dt;
    K.vx = (K.vx - K.x * W) * d; K.vs = (K.vs - K.s * W) * d; K.vr = (K.vr - K.r * W) * d; K.vy = (K.vy - K.y * W) * d; K.x += K.vx * dt; K.s += K.vs * dt; K.r += K.vr * dt; K.y += K.vy * dt;
    if (Math.abs(K.x) + Math.abs(K.s) + Math.abs(K.r) + Math.abs(K.y) < 1e-3) return; const sn = Math.sin(h), cs = Math.cos(h), q = this.engine.shakeScale ?? 1;
    c.position.x += (sn * K.s - cs * K.x) * q; c.position.z += (cs * K.s + sn * K.x) * q; c.position.y += K.y * q; c.rotateZ(K.r * q);
  }
  /** 蹭了一下：只有火花和刮擦声，不扣血 */
  scuff(H, sd) { if (this.t < (this.scufT || 0)) return; this.scufT = this.t + 0.22; this.audio.play('scrape', { vol: 0.4, pan: sd * 0.5 }); this.fx.emit('spark', H.s, H.x, 0.7, 5, { drag: 0.85, speed: 4 }); this.engine.shake(0.05); this.knock(H, 0.08); }
  /** 撞下来的零件：保险杠、轮子、车门板 */
  debris(s, x, y, n, v) {
    if (!this.engine.tier) n = Math.min(n, 2);
    for (let i = 0; i < n; i++) this.bodies.add(this.bits[(Math.random() * 3) | 0], s + (Math.random() - 0.5), x + (Math.random() - 0.5), y, { vs: v * (0.75 + Math.random() * 0.5), vx: (Math.random() - 0.5) * 13, vy: 4 + Math.random() * 6, spin: 9 + Math.random() * 6, life: 2.4, lift: 0.14, bounce: 0.5 });
  }
  /** 掉货：只累计 run.lost，画面上真的飞出来 */
  loseCargo(frac, label, side = 0) {
    const left = this.gross - this.run.lost, amt = left * frac, van = this.van;
    if (amt < 1) return;
    this.run.lost += amt; van.setRemain(this.remain); this.hud.lose();
    const n = clamp(Math.round(frac * 260), 3, 14), hasGold = (this.run.count.gold || 0) > 0;
    for (let i = 0; i < n; i++) this.bodies.add(hasGold && i % 3 === 0 ? this.goldP : this.cash, van.s - 1.6, van.x + (Math.random() - 0.5) * 1.4, 1.8 + van.h, { vs: van.v * (0.72 + Math.random() * 0.36), vx: side * -3 + (Math.random() - 0.5) * 11, vy: 5 + Math.random() * 6, spin: 11, life: 2.6, lift: 0.08, bounce: 0.5 });
    this.fx.emit('cash', van.s - 2, van.x, 2 + van.h, n * 2, { drag: 0.62, speed: 6, up: 5, life: 2.2 });
    this.floatVan((label ? label + ' ' : '') + '-' + money(amt), 'bad', 0.8 + Math.min(0.6, frac * 9));
    if (frac > 0.008) this.audio.play('drop', { vol: 0.7 });
  }
  wallHit(sd, into) { this.crash({ dmg: (into - 3) * 0.75, loss: into > 6 ? 0.006 : 0, shake: 0.12 + into * 0.03, at: [this.van.s + 1.4, this.van.x + sd * 1.1, 0.8], n: this._wn(sd), side: sd }); }
  /** 路边护栏的法线（与碰撞结果同一格式） */
  _wn(sd) { const w = (this._wall ||= { ns: 0, nx: 1, s: 0, x: 0 }), v = this.van; w.nx = sd; w.s = v.s + 1.4; w.x = v.x + sd * 1.1; return w; }
  scraping(sd, dt) {
    const van = this.van; van.hp -= 3.6 * dt * this.hurtK; this.scrT = (this.scrT || 0) - dt; this.scrape = (this.scrape || 0) + dt;
    if (Math.random() < dt * 45) this.fx.emit('spark', van.s + (Math.random() * 3 - 1.5), van.x + sd * 1.08, 0.7, 2, { drag: 0.8, speed: 4, up: 3, side: -sd * 3 });
    if (this.scrT <= 0) { this.scrT = 0.42; this.audio.play('scrape', { vol: 0.6, pan: sd * 0.5 }); this.engine.shake(0.13); if (this.scrape > 0.35) this.loseCargo(0.0035 * this.hurtK, null, sd); }
    if (van.hp <= 0) { van.hp = 0; this.lose('wreck'); }
  }
  onSpikes(o) {
    const van = this.van; this.audio.play('spike'); this.fx.emit('spark', o.s, van.x, 0.2, 14, { drag: 0.6, speed: 6 });
    if (this.run.stats.spikeProof) { this.floatVan('防爆胎！', 'good', 1.1); return; }
    van.flat = 4.2; van.v *= 0.86; this.crash({ dmg: 6, loss: 0.012, shake: 0.5, side: 1 }); this.floatVan('爆胎！', 'bad', 1.3);
  }
  onNear(n, cash, side, hard, rel) {
    this.audio.play('nearmiss', { rate: 0.95 + Math.min(0.6, n * 0.07), pan: side * 0.7 }); this.audio.play('whoosh', { vol: 0.6, pan: side * 0.8, rate: 0.9 + Math.random() * 0.2 });
    this.hud.near(n, cash); this.cam.punch(hard ? 2.6 : 1.5); this.engine.shake(hard ? 0.14 : 0.07);
    this.fx.emit('spark', this.van.s, this.van.x + side * 1.1, 1, 4, { drag: 0.5, speed: 3 }); void rel;
  }
  /** 特技奖金（计入擦车奖金一栏）：k 为"几次擦车"的价值 */
  stunt(text, k, x) {
    if (this.over === 'lose') return; // 车毁后残骸滑过机关不算特技
    const cash = Math.round(this.gross * 0.006 * this.run.stats.nearBonus * k); this.run.nearCash += cash;
    this.van.nitro = Math.min(this.van.nitroMax, this.van.nitro + 0.05 * k + 0.04);
    this.floatVan(`${text} +${money(cash)}`, 'gold', 1 + Math.min(0.5, k * 0.14)); void x;
  }
  onWreck(p, why, parked) {
    this.audio.play('crash', { vol: 0.8 }); this.engine.shake(0.35);
    if (this.over) return;
    if (!parked && p.s - this.van.s > -9 && this.t - (this.lastSlow ?? -9) > 5) { this.lastSlow = this.t; this.slow(0.32, 0.42); }
    this.stunt(why, parked ? 0.8 : 2, p.x);
  }
  explode(s, x, k = 1) {
    this.debris(s, x, 0.8, Math.round(2 * k), 6);
    this.fx.emit('fire', s, x, 0.6, Math.round(16 * k), { drag: 0.55, speed: 6 * k, up: 6, size: 1.0 * k, life: 0.7 }); this.fx.emit('smoke', s, x, 1, Math.round(9 * k), { drag: 0.5, speed: 3, up: 4, size: 1.6 * k, life: 1.4, color: '#4a3a38' }); this.fx.emit('spark', s, x, 0.6, 14, { drag: 0.6, speed: 11, up: 8 });
    const gap = Math.abs(s - this.van.s); if (gap < 60) { this.engine.shake(0.4 * k * (1 - gap / 80)); this.audio.play('explode', { vol: clamp(1 - gap / 90, 0.2, 1) }); }
    for (const p of this.police.list) if (p.mode !== 'wreck' && Math.abs(p.s - s) < 5 && Math.abs(p.x - x) < 3.5) this.police._damage(p, 2, Math.sign(p.x - x) || 1, '炸翻');
  }
  splash(s, x) { this.fx.emit('glass', s, x, -7.5, 40, { drag: 0.2, speed: 7, up: 16, size: 0.4, color: '#dff3ec', life: 1.4, floor: -99 }); this.fx.emit('smoke', s, x, -7, 12, { drag: 0.1, speed: 4, up: 7, size: 1.6, color: '#e8f5ee', life: 1.1, floor: -99 }); this.audio.play('crash', { vol: 0.6, rate: 0.6 }); this.audio.play('land', { vol: 1, rate: 0.7 }); }
  onJump() { this.audio.play('jump'); this.cam.punch(3); this.launched = this.van.vy > 8; if (this.launched && !this.over && !this.fin.jumped) this.slow(0.55, 0.35); this.launchK = null; }
  onLand(imp, airT) {
    this.engine.shake(clamp(imp * 0.045, 0.1, 0.7)); this.audio.play('landcar', { vol: clamp(imp / 14, 0.3, 1) });
    this.fx.emit('spark', this.van.s - 2, this.van.x, 0.15 + this.van.h, 12, { drag: 0.7, speed: 6, up: 3 }); this.fx.emit('dust', this.van.s, this.van.x, 0.2 + this.van.h, 8, { drag: 0.4, speed: 5, size: 0.8, color: '#e2cda8' });
    if (airT > 0.7 && !this.over && !this.fin.on) this.stunt(`飞跃 ${airT.toFixed(1)} 秒`, 2.2, this.van.x);
  }
  onTumble() { this.audio.play('crash', { vol: 0.7 }); this.engine.shake(0.5); this.fx.emit('spark', this.van.s, this.van.x, 0.3, 14, { drag: 0.7, speed: 7 }); }
  pickup(kind) {
    const v = this.van; this.audio.play('pickup');
    if (kind === 'nitro') { v.nitro = Math.min(v.nitroMax, v.nitro + 0.55); this.floatVan('氮气 +', 'good', 1); this.fx.emit('star', v.s + 1, v.x, 1, 10, { drag: 0.95, speed: 5, color: '#7ff0e0' }); }
    else { v.hp = Math.min(v.maxHp, v.hp + v.maxHp * ESCAPE.repair); v.flat = 0; this.floatVan('修车 +', 'good', 1); this.fx.emit('star', v.s + 1, v.x, 1, 10, { drag: 0.95, speed: 5, color: '#ffd36b' }); }
  }

  // ---------- 结局 ----------
  win(title, sub, orbit) {
    if (this.over) return;
    this.over = 'win'; this.outT = 0; this.run.escaped = true; this.run.armorLeft = clamp(this.van.hp / this.van.maxHp, 0, 1); this.hud.end(); this.input.setLayout(null);
    this.ui.banner(title, sub, 'good', 2400); this.audio.play('win'); this.orbit = orbit; this.orbitAt = orbit.wait ? 0.7 : 0.12;
  }
  /** kind: wreck 车毁 | box 被逼停 | train 撞火车 | water 落水 */
  lose(kind) {
    if (this.over) return;
    this.over = 'lose'; this.outT = 0; this.loseKind = kind; this.run.escaped = false; this.run.armorLeft = 0; this.hud.end(); this.input.setLayout(null);
    const T = { wreck: ['车报废了', '警察围了上来'], box: ['被逼停了', '双手抱头，慢慢下车'], train: ['撞上火车', '差一点点就过去了'], water: ['掉进河里', '赃款随水漂走'] }[kind];
    this.ui.banner(T[0], T[1], 'bad', 2600); this.audio.play('lose'); this.audio.play('bust');
    const van = this.van;
    if (kind === 'wreck' || kind === 'train') {
      van.flip(Math.random() < 0.5 ? 1 : -1); if (kind === 'train') { van.v = 0; van.s = this.fin.sc - 6; van.vx = this.fin.side * -9; }
      this.slow(0.3, 0.9); this.explode(van.s + 1, van.x, 1.3); this.engine.shake(1);
      for (let i = 0; i < 3; i++) this.fx.emit('cash', van.s, van.x, 1.5, 26, { drag: 0.6, speed: 9, up: 9, life: 3 });
      for (let i = 0; i < 12; i++) this.bodies.add(i % 3 ? this.cash : this.goldP, van.s, van.x, 1.6, { vs: van.v * Math.random(), vx: (Math.random() - 0.5) * 14, vy: 7 + Math.random() * 6, spin: 10, life: 4, lift: 0.08 });
    }
    this.orbit = kind === 'water' ? { r: 13, a0: 2.4, w: 0.2, y: 9, ty: -6.5 } : { r: 10, a0: 2.3, w: 0.35, y: 3.6 }; this.orbitAt = 0.15;
  }
  /** 冲线 / 被捕之后的收尾镜头，车辆进入自动驾驶 */
  _outro(dt, raw) {
    const van = this.van, k = (this.outT += raw);
    if (this.orbit && k > this.orbitAt) { this.cam.set('orbit', this.orbit); this.orbit = null; }
    van.boosting = false; van.inv = 9;
    if (this.over === 'win') {
      const garage = this.fin.sd, stop = garage ? clamp((garage + 26 - van.s) / 22, 0, 1) : clamp(1 - (k - 0.9) / 1.3, 0, 1);
      van.v = Math.min(van.v, Math.max(0, van.top0 * 0.95 * stop)); if (van.v < 0.6) van.v = 0;
      van.s += van.v * dt; van.x = damp(van.x, garage ? 0 : clamp(van.x, -2, 2), 1.6, dt); van.steer = damp(van.steer, stop < 0.9 && stop > 0.02 ? 0.9 : 0, 4, dt); van.vx = 0; van.drift = damp(van.drift, stop < 0.85 && stop > 0.01 ? 1.7 : van.v ? 0 : 1.7, 5, dt);
      van._vertical(dt); van.hold(dt);
      if (!this.rained && k > 0.35) { this.rained = true; for (const dx of [-3, 0, 3]) { this.fx.emit('confetti', van.s, van.x + dx, 1.5, 26, { drag: 0.9, speed: 6, up: 11, life: 2.6 }); this.fx.emit('cash', van.s, van.x + dx, 1.5, 20, { drag: 0.9, speed: 5, up: 10, life: 2.8 }); } }
      if (k > 2.7) this._finish();
    } else {
      const wall = van.s > this.fin.barrier() + 3 ? Infinity : this.fin.barrier(); // 残骸不穿过卷帘门 / 火车 / 断桥；已经冲过去的不拉回来
      van.v = damp(van.v, 0, van.tumble ? 1.5 : 3, dt); van.s += van.v * dt; van.x += (van.vx *= 1 - 1.5 * dt) * dt * (van.tumble ? 1 : 0.3);
      if (this.loseKind === 'water') { van.h = Math.max(-9.6, van.h - (van.h > -7.4 ? 12 : 1.4) * dt); van.pitch = damp(van.pitch, -0.5, 2, dt); }
      if (this.loseKind !== 'water') {
        if (van.s > wall) { if (van.v > 6) { this.engine.shake(0.3); this.audio.play('hit', { vol: 0.6 }); } van.s = wall; van.v = 0; }
        const gy = Math.max(-0.5, this.ground(van.s, van.x)); van.h = van.h > gy ? Math.max(gy, van.h - 14 * dt) : gy;
        const lim = this.R.half - 1.2; if (Math.abs(van.x) > lim) { van.x = damp(van.x, Math.sign(van.x) * lim, 5, dt); van.vx *= -0.3; } }
      van.hold(dt); if (van.tumble && Math.random() < dt * 24) this.fx.emit('smoke', van.s, van.x, 1.4, 1, { drag: 0.2, up: 3, size: 1.1, color: '#5a4844' });
      // 警车围上来停成一圈
      let i = 0; for (const p of this.police.list) if (p.mode !== 'wreck' && p.mode !== 'parked') { const [ds, dx] = RING[i++ % RING.length], ts = Math.min(wall, van.s + ds), sd = van.x > 0 ? -1 : 1, tx = clamp(van.x + dx * sd, -this.R.half + 0.6, this.R.half - 0.6); p.mode = 'halt'; p.ts = ts; p.tx = tx; p.v = clamp((ts - p.s) * 2, -6, 30); }
      if (k > 3.0) this._finish();
    }
  }
  /** 暂停页“退出这一单”。结局已定的不走这里（canPause） */
  quit() { if (this.over || this.finished) return; this.run.quit = true; this.run.escaped = false; this.run.how = 'quit'; this.run.armorLeft = clamp(this.van.hp / this.van.maxHp, 0, 1); this._finish(); }
  _finish() { if (this.finished) return; this.finished = true; this.run.roadSecs = this.t; this.count.kills = this.police.kills; this.game.timeScale = 1; this.game.finishEscape(this.run); }

  // ---------- 首次提示 ----------
  _tips() {
    const T = this.input.touch; this.tipQ = []; this.tipEnd = 0; this.tipNow = null; this.teach = false;
    if (this.state.d.seen.escape) return;
    this.teach = true;
    const K = (k) => `<kbd>${k}</kbd>`;
    this.tipQ = [
      // [开始时间, 内容, 秒数]
      [2.1, T ? '左手 <em>左右拖动</em> 控制方向，躲开车流' : `${K('A')}${K('D')} 左右躲车，贴着车身擦过去 <em>有奖金</em>`, 3.8],
      [7, T ? '按 <em>氮气</em> 猛冲，能撞飞小车和警车' : `按住 ${K('空格')} 喷氮气，<em>能撞飞小车和警车</em>`, 4],
      [12.3, T ? '警车贴太近？按 <em>撒钱</em> 让路人堵住它们' : `警车贴太近？按 ${K(KEYCAP.action)} <em>撒钱</em> 拖住它们`, 4],
    ];
  }
  /** 显示一条提示；临时提示插队时，没播完的教学提示退回队首，稍后重播 */
  _tip(html, secs, teach = false) {
    if (!teach && this.tipEnd && this.tipNow) this.tipQ.unshift([0, this.tipNow, Math.max(2.2, this.tipEnd - this.t)]);
    this.tipNow = teach ? html : null; this.hud.setTip(html); this.tipEnd = this.t + secs;
  }
  _tipTick(dt) {
    if (this.over) return;
    if (this.tipEnd && this.tipNow && this.hud.busy) this.tipEnd += dt; // 被险情预警盖住的时间不算
    if (this.tipEnd && this.t > this.tipEnd) { this.tipEnd = 0; this.tipNow = null; this.hud.setTip(null); }
    if (this.tipEnd) return;
    const q = this.tipQ[0]; if (q) { if (this.t > q[0] && !this.hud.busy) { this.tipQ.shift(); this._tip(q[1], q[2], true); } } else if (this.teach) { this.teach = false; this.state.d.seen.escape = this.run.no; } // 三条都播完才算学过
  }

  /** 结局已定（冲线庆祝 / 被捕镜头）时不该再弹“弃车逃跑” */
  get canPause() { return !this.over; }

  /** 供着色器预编译：后视镜用的镜头与画布 */
  views() { const m = this.mirror; return m?.rt ? [[m.cam, m.rt]] : []; }

  /** 跑动中切换画质：材质重编译成对应档，高画质专属的小物、雾、落叶收起或放出 */
  _quality() {
    const t = this.engine.tier, T = this.pal.T; setCityLook(T, t); if (t) this.surf.tDet.value = detailTex(t > 1 ? 512 : 256);
    this.road.roadMat.setTier(t); this.road.sideMat.setTier(t); this.dresser.deco?.show(t > 1); this.amb?.show(t > 1);
  }
  exit() {
    if (this._q) { this.engine.onQuality.delete(this._q); this._q = null; }
    this.finished = true; this.audio.stopLoops?.(); this.game.timeScale = 1;
    if (this.scene) { this.scene.remove(this.camera); for (const c of [...this.camera.children]) { this.camera.remove(c); disposeTree(c); } this.scene.traverse((o) => o.shadow?.dispose()); disposeTree(this.scene); } // 灯光的阴影贴图不归 disposeTree 管
    this.mirror?.dispose(); this.mirror = null; this.rf?.dispose(); this.rf = null;
    this.hud = this.road = this.props = this.dyn = this.bodies = this.solid = this.bits = this.fx = this.police = this.traffic = this.obs = this.heli = this.crowd = this.fin = this.backdrop = this.amb = this.surf = this.light = this.dresser = this.cam = this.oilDecals = null; this._ft = null; this.orbit = null; this._mus = undefined;
  }
}
