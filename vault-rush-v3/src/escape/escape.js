import { fxRand } from '../core/util.js';
// 撤离追车：场景搭建与流程。逻辑全部在 (s, x, y) 路面坐标里推进，渲染时再映射到世界。
import * as THREE from 'three';
import { ENTRY } from '../data/tune/quality.js';
import { warmView } from '../core/warm.js';
import { breathe, disposeTree, sliceWork } from '../core/engine.js';
import { clamp, damp, freshHint, lerp, makeRng, money } from '../core/util.js';
import { Mult } from '../core/mult.js';
import { Cue } from '../ui/coach.js';
import { COACH } from '../data/tune/story.js';
import { keyed } from '../core/keys.js';
import { L, plural } from '../i18n.js';
import { weight, roofValue } from '../game/slots.js';
import { ECO, OVER, ESCAPE, FLOAT, ROAD, ROADLEN, WIND } from '../data/tune.js';
import { TOOL_KEYS } from '../data/kit.js';
import { LOOT } from '../data/loot.js';
import { grossOf } from '../game/settle.js';
import { install } from './modlist.js';
import { initMaterials } from '../art/materials.js';
import { palette, skyDome } from '../art/city.js';
import { bakeSky } from '../art/sky.js';
import { cashGeo, goldGeo, cashMat, goldMat } from '../art/loot.js';
import { makeLight } from './looks.js';
import { railWall, setLean, carBumper, carWheel, carPanel } from './setpieces.js';
import { routeOf, planSections, CHUNK } from './routes.js';
import { Track } from './track.js';
import { Road } from './road.js';
import { Props } from './pool.js';
import { cullBeforeRender } from '../core/cull.js';
import { Dresser, roadColors, roadLayers, LAMP_GAP, LAMP_IN } from './dress.js';
import { surfaceUniforms } from './surface.js';
import { setCityLook } from '../art/facade.js';
import { detailTex } from '../art/detail.js';
import { townMat, aniso } from './lod.js';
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
import { Beats } from './beats.js';
import { pickBig } from './bigs.js';
import { windOf, CALM } from './wind.js';
import { Crowd } from './crowd.js';
import { Storm } from './storm.js';
import { Van } from './van.js';
import { Cam } from './cam.js';
import { Hud } from './hud.js';
import { Say } from './say.js';
import { Floats } from './floats.js';
import { makeFinale } from './finale.js';
import { makeBackdrop } from './backdrop.js';
import { Mirror, MIRROR_LAYER } from './mirror.js';
import { RoadReflection, mirrored } from './reflect.js';

const _p = new THREE.Vector3();
const INTRO = 1.9;
const BITS = [['bit_bumper', carBumper], ['bit_wheel', carWheel], ['bit_panel', carPanel]];
const RING = [[-9, 1.2], [8.5, 3.4], [-4.5, 5.4], [-13.5, -1.6], [13, 0.4], [-15, 3.6]]; // 收尾时警车停的位置 [前后, 朝路中间]：离面包车和彼此都留出车身
import { ROAD_VIEW } from '../data/tune/escape.js';
import { roadBatch, warmRoad } from './roadBatch.js';
import { WayArt } from './wayArt.js';
const MIRRORED = /^(b|cont|lamp|line|wash|gate|crane|car|lowcar|pylon|cables|stall|neon|gantry|tlight|r_box|r_magnet|r_spring|r_pepper|w_(lane|park|site|pier|dirt|river|mall|shop|portal|crane|mixer|round))\d*$/; // 湿路面上映得出的街景
const BEHIND = /^(b|cont|rock|tree|lamp|pylon|cables)\d*$/; // 后视镜里要看到的街景

export class EscapeScene {
  constructor(ctx) {
    Object.assign(this, ctx); this.ctx = ctx;
    this.camera = new THREE.PerspectiveCamera(62, 1.6, 0.15, 620);
    initMaterials(this.engine);
  }

  async enter({ run }) {
    this.run = run; this.hints = new Map(); this.route = run.route; const R = (this.R = routeOf(this.route)), P = run.plan;
    this.rng = makeRng((run.seed ^ 0x5eed) >>> 0); this.rngLook = makeRng((run.seed ^ 0xd2e5) >>> 0); // 街景自己一串随机数：少摆几棵树，路障和警车一个都不变
    run.loadRatio ??= run.cargo.reduce((a, c) => a + (c.slots ?? LOOT[c.type].slots * (c.n || 1)), 0) / run.stats.vanSlots;
    this.scene = new THREE.Scene(); this.scene.add(this.camera);
    // 难度热度 0~1.3：这一家有多难、惹了几颗星、风声多大（这家搬过几次、车改得多猛）
    const wind = (this.wind = run.wind = P.act || P.mini ? CALM : windOf(this.state.d, run.place.id, run));
    this.heat = P.heat ?? clamp((run.rank * 0.62 + (run.stars - 1) * 0.72 + wind.k) / 5.2, 0, 1.3);
    this.harsh = ESCAPE.hurt[run.rank] * (1 + Math.max(0, run.stars - run.stars0) * ESCAPE.star + wind.lv * WIND.hurt);
    this.ways = null; this.t = 0; this.over = null; this.loseKind = null; this.extraCops = 0; this.slowT = 0; this.slowK = 1; this.pressure = 0;
    // 从没成功撤离过的人有一层保护：受伤减半、只有一辆警车能贴身、教学播完才开始侧撞。第二单起一视同仁
    this.rookie = run.rank === 0 && !this.state.d.stat.wins; this.ease = this.rookie ? ESCAPE.ease : 1; this.idle = 0;
    this.told = this.ramTold = false; this.say = new Say(this); this.soft = { car: 1, cross: 1, cop: 1 }; if (!run.rank && !P.act && !P.mini) { const { wins = 0, runs = 0 } = this.state.d.stat, F = ESCAPE.fresh, [pk, top, per] = ESCAPE.pity, k = wins ? 1 - pk * clamp(runs - wins - Math.floor(wins / per), 0, top) : 1, at = (l) => l[Math.min(wins, l.length - 1)] * k; this.soft.car = this.soft.cross = at(F.road); this.soft.cop = at(F.cop); } // 头几单撞民车、挨警车没那么疼，失手过还再轻一点
    this.scrape = this.scrT = this.scufT = 0; this.sir = 0; this.kick = { s: 0, x: 0, y: 0, r: 0, vs: 0, vx: 0, vy: 0, vr: 0 }; this.lastSlow = -9; this.rams = 0; this.heliDone = this.rained = false;
    this.throwCd = 0; this.throwMax = 3; this.sprint = false; this.noSpawn = true; this.noWalls = false; this.guard = false; this.launchK = null; this.camFloor = 0;
    this.finished = false; this.inTunnel = false; this.tunnelK = 0;
    this.gross = grossOf(run); this.bare = P.act === 3 || this.gross < 1; this.gross = Math.max(1, this.gross); // bare：车上没有会掉的钱（第三幕、借拖车、空车），撒钱不扣、撞了不掉
    this.roofCash = run.over ? roofValue(run) : 0; this.bayGross = this.gross - this.roofCash;
    run.lost = 0; run.nearMiss = 0; run.nearCash = 0; run.stunts = 0; run.stuntCash = 0; // nearCash 是两样的总数，其中特技占 stuntCash
    run.wrecks = 0; run.jumped = run.beatTrain = run.escaped = false; run.armorLeft = 1;
    this.count = { hits: 0, rams: 0, throws: 0 }; this._H = { what: '', v: 0, side: 0, o: null };
    // 插件（口袋的路上本事、突发、大活）。lead：警察早到几秒，负数 = 晚到
    this.mult = new Mult(); this.lead = 0; install(this, this.debug);

    // —— 光与天空
    const pal = (this.pal = palette(this.route.time, this.route.key)), time = this.route.time;
    this._det(true); setCityLook(pal.T, this.engine.tier); setLean(this.engine.tier); // 先定画质档，楼模和小布景按它选精细度
    this.wet = time === 'rain'; this.dark = time === 'night' || time === 'rain' || time === 'dusk';
    this.light = makeLight(this, pal);
    this.sky = skyDome(time, this.route.key, this.engine.tier); this.scene.add(this.sky); bakeSky(this.engine.renderer, this.sky);
    this.base = { sun: this.light.light.intensity, hemi: this.light.hemi.intensity, env: pal.env };

    // —— 路与街景
    await breathe();
    const plan = planSections(this.route, P.act === 3 || P.mini === 'mini1' ? 1 : run.chainN > 1 ? ROADLEN.chain : ESCAPE.trim); plan.sections = this.mods.fold('plan', plan.sections);
    this.track = new Track(R, plan, this.rng);
    const st = run.stats; this.vRef = R.speed * (1 + (st.topSpeed - 1) * 0.62) * (1 - st.loadPenalty * weight(run.loadRatio,run.over)) * 0.95;
    this.introT = INTRO; this.dyn = new Dyn(this.scene, this.track);
    this.bodies = new Bodies(this); this.bits = BITS.map(([n, make]) => this.dyn.def(n, make, 14)); // 撞下来的保险杠、轮子、车门板
    this.fx = new Effects(this);
    this.solid = new Solids(this); this.van = new Van(this); this.solid.add(this.van);
    await breathe();
    this.police = new Police(this);
    this.obs = new Obstacles(this);
    this.big = pickBig(this); this.beats = new Beats(this); this.plan = new Plan(this, plan);
    const cars = this.rookie ? 6 : Math.min(9, 5 + (this.big?.id === 'leap' ? 4 : 1));
    if (this.engine.mobile) {
      const n = this.rookie ? cars : Math.max(ENTRY.cars, cars);
      for (let i = this.police.pool.car.length; i < n; i++) { await breathe(); this.police.warm(i + 1); }
      // 送金猫时封锁线里还有越野车和卡车。进场一起入池，车轴和后视镜才进得了同一批。
      if(P.act===3 && this.engine.fastPath && this.engine.tier===3)for(const [kind,count] of Object.entries(ROAD_VIEW.homeCars)){
        while(this.police.pool[kind].length<count){ await breathe(); this.police._mesh(kind,true); }
      }
    } else this.police.warm(cars);
    this.traffic = new Traffic(this);
    this.fin = makeFinale(this);
    this.heli = new Heli(this);
    this.crowd = new Crowd(this);
    await breathe();
    const colors = roadColors(this.route.key, pal);
    this.props = new Props(this.scene, this.track);
    this.dresser = new Dresser(this.props, this.track, R, this.route, this.rngLook, (ci) => this.plan.cross.has(ci));
    if ((this.dresser.rail = this.fin.sc)) this.props.def('rwall', railWall, 8);
    this.dresser.nearGap = (ci) => !!this.fin.h1 && ci * CHUNK > this.fin.h1 - 130 && ci * CHUNK < this.fin.h2 + 60;
    this.dresser.tunnelEdge = (s) => { const a = this.zoneAt(s - 1), b = this.zoneAt(s + CHUNK + 1); return a !== 'tunnel' ? 'in' : b !== 'tunnel' ? 'out' : null; };
    if (this.engine.tier > 1) this.dresser.deco = new Deco(this.props, this.track, this.route, run.seed || 1, this.dresser.crossAt); if (this.dresser.deco) this.dresser.deco.rail = this.fin.sc;
    await breathe();
    if (this.engine.mobile) {
      const pause = sliceWork(this.engine);
      for (const n of this.props.defs.keys()) { this.props.pool(n); const wait = pause(); if (wait) await wait; }
      await this.mods.buildInParts(pause);
    } else { this.dresser.warm(); this.mods.call('build'); }
    this.crowd.build();
    if(this.ways?.active) this.ways.art=new WayArt(this.ways);
    this.cash = this.dyn.def('cash', () => new THREE.Mesh(cashGeo, cashMat), 60); this.goldP = this.dyn.def('gold', () => new THREE.Mesh(goldGeo, goldMat), 30);
    this.storm = new Storm(this); // 撒钱的场面：建在后视镜登记之前，跟着一起预编译
    this.surf = surfaceUniforms(pal.T, this.engine.tier); this.surf.uLamp.value.y = LAMP_GAP[this.route.key]; this.surf.uLamp.value.z = LAMP_IN[this.route.key];
    this.road = new Road(this.scene, this.track, R, colors, this.props, {
      grouped: this.engine.mobile, u: this.surf, tier: this.engine.tier, layers: roadLayers(this.route.key), zone: (ci) => this.zoneAt(ci * CHUNK + 20), cross: (ci) => this.plan.cross.has(ci), edge: (ci, sd) => this.edgeAt(ci, sd),
      dress: (ci, list) => { if (this.ways?.has(ci*CHUNK)) this.ways.art.street(ci,list); else if (this.isGarage(ci)) this.dresser.yard(ci, list, this.fin.sd); else if (!this.isGap(ci)) this.dresser.dress(ci, list, this.zoneAt(ci * CHUNK + 20)); }, hideRoad: (ci) => this.isGap(ci) || this.ways?.has(ci*CHUNK),
    });
    this.backdrop = makeBackdrop(this); this.amb = this.engine.tier > 1 ? new Ambient(this) : null;
    await breathe();
    this.road.update(0);

    // —— 开场：城市路线从侧街甩尾冲出，其余路线从路肩烧胎起步
    const alley = R.edge === 'street';
    Object.assign(this.van, { s: 14, x: alley ? -R.half - 7 : -R.half + 2.2, v: this.van.top0 * (alley ? 0.3 : 0.2), vx: alley ? 14 : 5, yaw: alley ? 1.2 : 0.55 });
    this.noWalls = alley; this.cam = new Cam(this);
    this.input.setLayout('escape', { tool2: null, throw: [L('氮气', 'Nitro'), 'nitro'] });
    this.hud = new Hud(this); this.pops = new Floats(this, this.hud.el); this.mods.call('hud', this.hud.el); this.relabel();
    this.mirror = new Mirror(this, this.hud.mirror); this.road.onMesh = Mirror.show; this.props.onPool = (n, p) => { if (BEHIND.test(n)) p.shown.forEach(Mirror.show); };
    for (const o of [this.sky, this.fx.parts.object, this.fx.sk, this.storm.bills.mesh, ...this.road.meshes, ...this.backdrop.meshes, ...[this.fx.red, this.fx.blue, this.fx.blobs, ...this.dyn.map.values()].flatMap((p) => p.meshes)]) if (o.name !== 'wiper' && !o.name.startsWith('l_') && (!o.name.startsWith('r_') || o.name.startsWith('r_banana') || o.name === 'r_flock')) Mirror.show(o); // 车顶、车尾的挂件别挡镜子，镜里的鹅只画远景
    this.dyn.get('r_flock')?.meshes.forEach(m=>m.layers.set(MIRROR_LAYER)); // 鹅群单独送进镜子，主镜头不重画
    for (const [n, p] of this.props.pools) this.props.onPool(n, p);
    if (pal.T.wet || pal.T.night) { // 湿路倒影（高画质起）
      const rf = (this.rf = new RoadReflection(this)); rf.apply(this.road.roadMat, { strength: 0.14, edge: 0.95, blur: 2.6, gloss: 0.62, warp: 0.05 }); rf.apply(this.road.sideMat, { strength: 0.08, edge: 0.6, blur: 3, gloss: 0.62, warp: 0.05 });
      for (const o of [this.sky, this.van.root, this.fin.root, ...this.backdrop.meshes]) mirrored(o); for (const [n, p] of [...this.props.pools, ...this.dyn.map]) if (MIRRORED.test(n)) p.shown.forEach(mirrored);
      this.scene.userData.reflect = rf;
    }
    for (const t of this.traffic.types) t.pools.sort();
    const { props, dyn } = this; cullBeforeRender(this.scene, this.camera, this.light.light, (visit) => { for (const m of [props.pools, dyn.map]) for (const p of m.values()) visit(p.cull, p.n); }, () => this.engine.tier, this.engine.mobile);
    this.rf?.cullWith(this.scene, [...props.pools, ...dyn.map].filter(([n, p]) => p.cull && MIRRORED.test(n) && p.meshes[0].layers.test(this.rf.cam.layers)).map(([, p]) => p));
    if (this.engine.fastPath && this.engine.tier === 3) {
      this.road.roadMat.map.anisotropy=ROAD_VIEW.roadAniso;
      roadBatch(this);
    }
    this._q = () => this._quality(); this.engine.onQuality.add(this._q);
    this.audio.music('escape', 0.35); this.audio.play('engineStart'); this.audio.play('policespin', { vol: 0.7 });
    this.ui.banner(this.route.name, '★'.repeat(run.stars) + ' ' + (run.plan.act === 3 ? L('送金猫回老街', 'Bring the golden cat home') : L('通缉中 · 甩掉警察，回安全屋', 'Wanted · Shake the cops, reach the safehouse')), 'gold', 1700);
    this._tips();
  }

  // ---------- 路段查询 ----------
  /** 段落地貌：street | alley | tunnel | containers | rail | quay | rock | sea */
  zoneAt(s) {
    if(this.ways?.has(s)) return 'byway';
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
    if (z === 'byway') return 'rail';
    if (z === 'rock') return sd < 0 ? 'rock' : 'drop';
    if (z === 'quay' || z === 'containers') return sd < 0 || z === 'containers' ? 'quay' : 'wharf';
    return z;
  }
  isGap(ci) { const f = this.fin; return !!f?.h1 && ci * CHUNK >= f.h1 && ci * CHUNK < f.h2; }
  isGarage(ci) { return !!this.fin?.sd && (ci + 1) * CHUNK > this.fin.sd - 4; }
  /** 路边可用的余量（米）：车身外沿能超出路面多少 */
  margin(s, sd) {
    if(this.ways?.has(s)) return this.ways.outer(s,sd)-this.track.half(s);
    const f = this.fin?.margin(s, sd); if (f != null) return f;
    return Math.min(this._verge(s, sd), this._verge(s + 5, sd)); // 快到洞口就先收窄，车身不蹭进门框
  }
  _verge(s, sd) {
    switch (this.zoneAt(s)) { case 'tunnel': return 0.35; case 'alley': return 0.35; case 'containers': return 1.2; case 'rail': return 1.55; case 'quay': return 1.25; case 'rock': return sd < 0 ? 1.7 : 1.4; case 'sea': return 0.85; default: return 0.75; }
  }
  ground(s, x) { return Math.max(this.ways?.ground(s,x) || 0,this.obs.ground(s, x), this.fin.on || this.fin.h1 ? this.fin.ground(s, x) : 0) || (this.fin.h1 ? Math.min(0, this.fin.ground(s, x)) : 0); }
  groundPitch(s, x) { return this.obs.pitch(s, x) || this.fin.pitch(s, x); }
  /** 车上还剩几成 */
  get remain() { return 1 - clamp(this.run.lost / this.gross, 0, 1); }

  get bayLeft() { return Math.max(0,this.gross - this.run.lost - this.roofCash); }
  get bayRemain() { return this.bayGross ? Math.min(1, this.bayLeft / this.bayGross) : 0; } // 磁铁收回车顶的钱也不能让车里的实例超数

  // ---------- 主循环 ----------
  update(dt, raw) {
    if (this.finished) return;
    // 慢动作：按真实时间计时，结束后平滑恢复
    if (this.slowT > 0) { this.slowT -= raw; this.game.timeScale = this.slowK; } else this.game.timeScale = Math.min(1, this.game.timeScale + raw * 3.2);
    if (this.demoKey && !this.over && this.tipNow && !this.say.busy && !this.say.screen?.cur) dt *= COACH.road.slow;
    this.t += dt;
    const van = this.van, I = this.input;
    this.fx.beginFrame(); this.dyn.begin();
    const intro = this.t < INTRO;
    if (!this.over) {
      const ctl = (this._ctl ||= { x: 0, y: 0, nitro: false });
      ctl.x = I.move.x; ctl.y = I.touch && Math.abs(I.move.x) > 0.35 && !I.b.down.down ? 0 : I.move.y; ctl.nitro = I.btn('throw').down;
      this.idle = Math.abs(ctl.x) > 0.12 || ctl.y < -0.5 || ctl.nitro ? 0 : this.idle + dt;
      if (intro) { ctl.x = ctl.x * 0.4 + clamp(-van.x * 0.12, -1, 1) * 0.6; ctl.y = 0; ctl.nitro = ctl.nitro && this.t > 1.2; if (Math.abs(van.x) < this.R.half - 2) this.noWalls = false; if (fxRand() < dt * 60) this.fx.emit('smoke', van.s - 1.6, van.x - 1, 0.2, 1, { drag: 0.3, size: 1.1, life: 0.9, up: 0.8, color: '#eadfd0' }); } // 粒子
      else this.noWalls = false;
      if (!intro && this.noSpawn) { this.noSpawn = false; this.mods.call('start'); }
      this.mods.call('drive', ctl, dt);
      van.update(dt, ctl);
      if(this.ways?.active) this.ways.update(dt);
      if (I.btn('action').pressed && !this.mods.first('act')) this.throwCash();
      for (const key of TOOL_KEYS) if (I.btn(key).pressed) this.mods.first('tool',key);
      if (this.police.bust > 0.1 && (I.btn('throw').pressed || I.btn('action').pressed)) { this.police.bust = Math.max(0, this.police.bust - ESCAPE.bustOff); van.v += 2.5; for (const p of this.police.list) if (Math.abs(p.s - van.s) < 7) p.vx += Math.sign(p.x - van.x) * 5; this.engine.shake(0.12); }
      if (!this.fin.on && van.s > this.fin.trig) this.fin.begin();
    } else this._outro(dt, raw);
    this.throwCd = Math.max(0, this.throwCd - dt);
    this.plan.update();
    this._helicopter(dt);
    if (this.wind.lv && !this.told && this.t > 1.9) { this.told = true; const w = this.wind; this.say.note(L(`风声 ${w.lv} 级：${w.tip}`, `Heat ${w.lv}: ${w.tip}`)); } this.beats.update(dt); this.big?.update(dt); this.obs.update(dt); this.traffic.update(dt); this.police.update(dt); this.mods.call('update', dt, raw); this.crowd.life.update(dt); this.bodies.update(dt); this.fin.update(dt);
    // 大家都动完了：把压在一起的分开、结算撞击，再照最终位置画出来
    this.solid.resolve(dt); this.storm.update(dt); van.pose(dt); this.obs.draw(); this.traffic.draw(); this.police.draw(dt); this.storm.ghosts(dt); this.crowd.update(dt);
    // 压迫感：贴身警车数量与距离，驱动镜头、音乐
    this.pressure = damp(this.pressure, this.over ? 0 : clamp(this.police.near * 0.4 + this.police.bust, 0, 1), 2.4, dt);
    this.ways?.art?.draw(); this.fx.update(dt); this.fx.endFrame(); this.dyn.end();
    this.road.update(van.s);
    this._ambience(dt);
    this.cam.update(dt, raw); this._knock(dt); this.storm.aim();
    this.track.pos(van.s + (this.engine.tier > 1 ? 24 : 12), 0, 0, _p); this.light.follow(_p.x, _p.z, _p.y); this.light.air.base(_p.y);
    this._surface(); this.amb?.update(dt); this.rf?.aim(); this.sky.position.copy(this.camera.position); this.backdrop.update(dt, this); this.mirror.update(raw);
    this._sound(dt);
    this.say.update(); this.pops.update(dt); this.hud.update(raw); this._tipTick(dt);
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
    const z = this.zoneAt(this.van.s + 4); const inT = z === 'tunnel' || this.ways?.own(this.van.s+4)?.kind==='mall';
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
  /** 喷空以后没攒满一格就按：说一声差在哪，别像按键坏了 */
  onDry() { this.audio.play('deny', { vol: .5 }); this.hud.short(); if (this.t - (this.dryAt ?? -9) > 4) { this.dryAt = this.t; this.floatVan(L('氮气满一格才能喷', 'Fill one nitro bar first'), 'dim'); } }
  onBoost() { this.audio.play('nitro'); this.cam.punch(5); this.engine.shake(0.16); this.fx.emit('fire', this.van.s - 2.7, this.van.x, 0.6, 10, { drag: 0.75, speed: 3, size: 0.55 }); this.used = true; }
  /** 按钮上的字。插件用 buttons() 换掉撒钱、加出道具键：值是字，或者 [字, 图标 id]；状态变了再叫一次这里 */
  relabel() {
    const b = { ...this.api.roadkit?.buttons(), ...this.mods.first('buttons') }, two = (v) => (Array.isArray(v) ? v : v ? [v] : [null]);
    const act = b.action ? two(b.action) : [L('撒钱', 'Throw'), 'cash'];
    this.actOwn = !!b.action; this.input.setLabel('action', ...act);
    for (const key of TOOL_KEYS) this.input.setLabel(key,...two(b[key]));
    this.hud?.labels(act[0],b); this.api.roadkit?.rings(); const tools = TOOL_KEYS.filter(k=>b[k]).join(); if (tools !== this._toolOn) { this._toolOn = tools; this.pops?.settle(); }
  }
  throwCash() {
    if (this.throwCd > 0 || this.bayRemain < 0.06) { if (this.throwCd <= 0) this.ui.toast(L('车里没什么可扔的了', 'Nothing left to throw'), 'bad'); return; }
    const van = this.van, left = this.bayLeft, amt = this.bare ? 0 : left * ESCAPE.throw;
    this.throwMax = this.sprint ? 0.9 : 3; this.throwCd = this.throwMax; this.count.throws++; this.threw = true;
    if (amt) { this.run.lost += amt; van.setRemain(this.bayRemain); this.hud.lose(); }
    const n = this.police.cashStun(), folk = this.storm.burst(n); // 规则只有上面这几行和 cashStun；storm 里全是画面和声音
    if (amt >= 1) this._minus(amt, null, 0.95);
    const said = (k) => (folk > 2 ? L(`人群堵住 ${k} 辆警车`, `Crowd stopped ${plural(k, 'cop car')}`) : L(`钞票糊住 ${k} 辆警车`, `Cash blinded ${plural(k, 'cop car')}`)); if (n) this.floatVan(said(n), 'good', 1, { key: 'cash', n, fmt: said });
    if (this.sprint) { van.speedMul = Math.min(1.3, van.speedMul + 0.045); van.v += 1.6; this.floatVan(L('车轻了，更快！', 'Lighter! Faster!'), 'good', 1); }
    if (this.police.bust > 0) this.police.bust = Math.max(0, this.police.bust - 0.4);
    this.mods.call('threw', van.s, van.x); this.crowd.life.threw();
  }
  // ---------- 事件 ----------
  /** 屏幕上方预警。dir 往哪边打方向：left|right|up；eta 几秒后碰面。同一时间只亮一块，谁先撞上谁先说（say.js）；终局有自己的计时牌，别的先不说了 */
  warn(text, dir = 'up', secs = 2, eta) { if (!this.over && !this.fin.on) this.say.sign(text, dir, secs, eta); }
  ramWarn(side) { this.hud.ram(side); this.beats.mark('ram'); this.rams = (this.rams || 0) + 1; if (!this.ramTold && this.say.clear) { this.ramTold = true; this.warn(side > 0 ? L('警车要撞过来，往右顶', 'Cop on the right! Steer into it') : L('警车要撞过来，往左顶', 'Cop on the left! Steer into it'), side > 0 ? 'right' : 'left', 1.8, 1.6); } }
  /** 受伤与掉货倍率。保护只给在开车的人：几秒不碰操作就按原伤害算 */
  get hurtK() { return this.run.stats.hitMult * (this.idle > 4 ? 1 : this.ease); }
  /** 这一下最后扣多少车况：倍率、插件都过一遍。what 见 mods.js 的 hurt */
  _hurt(dmg, what, v, side, o) { if (!(dmg > 0)) return 0; const H = this._H; H.what = what; H.v = v; H.side = side; H.o = o; return Math.max(0, this.mods.fold('hurt', dmg * this.mult.get('hurt'), H)); }
  /** 可以开始侧撞了：首次撤离要等教学提示播完 */
  get ramOK() { return !this.rookie || (!this.tipQ.length && !this.tipNow && this.t > 9) || this.t > 24; }
  slow(k, secs) { this.slowK = k; this.slowT = Math.max(this.slowT, secs); this.game.timeScale = k; }
  /** 车顶飘字：坏消息在左、好消息在右，一行压一行往上排（floats.js） */
  floatVan(text, kind, size = 1, o = null) { if (kind!=='info' || o || freshHint(this,text)) this.pops.say(text, kind, size, o); }
  /** 掉了多少钱：半秒里的几笔合成一个数 */
  _minus(amt, label, size) { if (amt < ECO.minCash) return; this.pops.say((label ? label + ' ' : '') + '-' + money(amt,true), 'bad', size, label ? { key: 'lost ' + label, n: amt, fmt: (n) => `${label} -${money(n,true)}` } : { key: 'lost', n: amt, join: FLOAT.join, fmt: (n) => '-' + money(n,true) }); }
  /** 面包车头顶在屏幕上的位置 */
  vanAt() { return this.engine.project(this.track.pos(this.van.s, this.van.x, 2.7 + this.van.h, _p), this.camera, (this._fp ||= {})); }

  /** 统一的受撞入口。what 撞了什么、v 撞得多快、o 撞上的那件，都只给插件看 */
  crash({ dmg = 0, loss = 0, shake = 0.4, at, n, side = 1, heavy = false, light = false, what = 'hit', v = this.van.v, o = null }) {
    if (this.over) return;
    const van = this.van; if (n) { van.jolt(n, clamp(shake * 1.5, 0.2, 1.3)); this.knock(n, shake); }
    if (at) { this.fx.emit('spark', at[0], at[1], at[2], heavy ? 22 : 10, { drag: 0.7, speed: heavy ? 9 : 6, up: 4 }); if (heavy) { this.fx.emit('smoke', at[0], at[1], at[2], 6, { drag: 0.6, speed: 3, size: 1 }); this.fx.emit('glass', at[0], at[1], at[2] + 0.4, 12, { drag: 0.7, speed: 6 }); } }
    this.engine.shake(n ? shake * 0.8 : shake); this.audio.play(heavy ? 'crash' : light ? 'bump' : 'hit', { vol: light ? 0.55 + Math.min(0.35, shake) : 0.75 + Math.min(0.25, shake * 0.4), pan: side * 0.35, rate: heavy ? 1.08 - Math.min(0.16, shake * 0.16) : 1 });
    if (heavy) this.slow(0.22, 0.1);
    if (this.guard) return;
    const soft = van.inv > 0 ? 0.3 : 1; // 刚被撞过：短暂减伤，避免连环车祸一下带走
    van.inv = Math.max(van.inv, heavy ? 1.5 : 0.7);
    van.hp -= this._hurt(dmg * this.hurtK * soft * this.harsh * (this.ways?.impact(van.s) ?? 1) * (this.soft[what] ?? 1) * lerp(ESCAPE.firstK, 1, clamp((this.t - ESCAPE.first - INTRO) / ESCAPE.firstOut, 0, 1)), what, v, side, o);
    if (dmg > 3) { this.count.hits++; this.hud.hurt(heavy); this.traffic.combo = 0; this.cam.punch(heavy ? -5 : -2); }
    if (van.roof && (heavy || dmg > OVER.hit || what === 'car' || what === 'cross' || what === 'cop')) van.spill(heavy,side);
    if (loss > 0) this.loseCargo(loss * this.hurtK * soft * (what==='cop' ? this.police.cargo : 1), null, side);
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
    for (let i = 0; i < n; i++) this.bodies.add(this.bits[(fxRand() * 3) | 0], s + (fxRand() - 0.5), x + (fxRand() - 0.5), y, { vs: v * (0.75 + fxRand() * 0.5), vx: (fxRand() - 0.5) * 13, vy: 4 + fxRand() * 6, spin: 9 + fxRand() * 6, life: 2.4, lift: 0.14, bounce: 0.5 }); // 粒子
  }
  /** 掉货：只累计 run.lost，画面上真的飞出来 */
  loseCargo(frac, label, side = 0) {
    if (this.bare) return; frac = clamp(this.mods.fold('lose', frac * this.mult.get('loss'), label), 0, 1);
    const left = this.bayLeft, amt = left * frac, van = this.van;
    if (amt < 1) return;
    this.run.lost += amt; van.setRemain(this.bayRemain); this.hud.lose();
    const n = clamp(Math.round(frac * 260), 3, 14), hasGold = (this.run.count.gold || 0) > 0;
    for (let i = 0; i < n; i++) this.bodies.add(hasGold && i % 3 === 0 ? this.goldP : this.cash, van.s - 1.6, van.x + (fxRand() - 0.5) * 1.4, 1.8 + van.h, { vs: van.v * (0.72 + fxRand() * 0.36), vx: side * -3 + (fxRand() - 0.5) * 11, vy: 5 + fxRand() * 6, spin: 11, life: 2.6, lift: 0.08, bounce: 0.5 }); // 粒子
    this.fx.emit('cash', van.s - 2, van.x, 2 + van.h, n * 2, { drag: 0.62, speed: 6, up: 5, life: 2.2 });
    this._minus(amt, label, 0.8 + Math.min(0.5, frac * 9));
    if (frac > 0.008) this.audio.play('drop', { vol: 0.7 });
  }
  wallHit(sd, into) { this.crash({ dmg: (into - 3) * 0.75, loss: into > 6 ? 0.006 : 0, shake: 0.12 + into * 0.03, at: [this.van.s + 1.4, this.van.x + sd * 1.1, 0.8], n: this._wn(sd), side: sd, what: 'wall', v: into }); }
  /** 路边护栏的法线（与碰撞结果同一格式） */
  _wn(sd) { const w = (this._wall ||= { ns: 0, nx: 1, s: 0, x: 0 }), v = this.van; w.nx = sd; w.s = v.s + 1.4; w.x = v.x + sd * 1.1; return w; }
  scraping(sd, dt) {
    const van = this.van; van.hp -= this._hurt(3.6 * dt * this.hurtK, 'scrape', van.v, sd, null); this.scrT = (this.scrT || 0) - dt; this.scrape = (this.scrape || 0) + dt;
    if (fxRand() < dt * 45) this.fx.emit('spark', van.s + (fxRand() * 3 - 1.5), van.x + sd * 1.08, 0.7, 2, { drag: 0.8, speed: 4, up: 3, side: -sd * 3 }); // 粒子
    if (this.scrT <= 0) { this.scrT = 0.42; this.audio.play('scrape', { vol: 0.6, pan: sd * 0.5 }); this.engine.shake(0.13); if (this.scrape > 0.35) this.loseCargo(0.0035 * this.hurtK, null, sd); }
    if (van.hp <= 0) { van.hp = 0; this.lose('wreck'); }
  }
  onSpikes(o) {
    const van = this.van; if (this.mods.first('spikes', o)) return; this.audio.play('spike'); this.fx.emit('spark', o.s, van.x, 0.2, 14, { drag: 0.6, speed: 6 });
    if (this.run.stats.spikeProof) { this.floatVan(L('防爆胎！', 'Run-flats!'), 'good', 1.1); return; }
    van.flat = 4.2; van.v *= 0.86; this.crash({ dmg: 6, loss: 0.012, shake: 0.5, side: 1, what: 'spikes', o }); this.floatVan(L('爆胎！', 'Flat tire!'), 'bad', 1.3);
  }
  onNear(n, cash, side, hard, rel) {
    this.audio.play('nearmiss', { rate: 0.95 + Math.min(0.6, n * 0.07), pan: side * 0.7 }); this.audio.play('whoosh', { vol: 0.6, pan: side * 0.8, rate: 0.9 + fxRand() * 0.2 }); // 音高，和粒子一样不影响玩法
    this.hud.near(n, cash); this.mods.call('near', n); this.cam.punch(hard ? 2.6 : 1.5); this.engine.shake(hard ? 0.14 : 0.07);
    this.fx.emit('spark', this.van.s, this.van.x + side * 1.1, 1, 4, { drag: 0.5, speed: 3 }); void rel;
  }
  /** 一次擦车值多少钱 */
  get nearPay() { return this.bare ? 0 : this.gross * ESCAPE.near * this.run.stats.nearBonus * this.mult.get('near'); }
  /** 特技奖金：k 为"几次擦车"的价值。钱和擦车的一起进 nearCash，另外单记几次、多少钱，小票上才分得开 */
  stunt(text, k, x) {
    if (this.over === 'lose') return; // 车毁后残骸滑过机关不算特技
    const cash = Math.round(this.nearPay * k); this.run.nearCash += cash; if (cash) { this.run.stunts++; this.run.stuntCash += cash; }
    this.van.nitro = Math.min(this.van.nitroMax, this.van.nitro + 0.05 * k + 0.04);
    if (cash || !this.say.screen.busy) this.floatVan(cash >= ECO.minCash ? L(`${text} · 奖金 +${money(cash,true)}`, `${text} · Bonus +${money(cash,true)}`) : text, 'gold', 1 + Math.min(0.5, k * 0.14)); void x;
  }
  /** 眼前这辆警车报废（报废的每一辆都在 police.kill 里叫过插件的 wreck） */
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
    for (const p of this.police.list) if (p.mode !== 'wreck' && Math.abs(p.s - s) < 5 && Math.abs(p.x - x) < 3.5) this.police._damage(p, 2, Math.sign(p.x - x) || 1, L('炸翻', 'Blown up'));
  }
  splash(s, x) { this.fx.emit('glass', s, x, -7.5, 40, { drag: 0.2, speed: 7, up: 16, size: 0.4, color: '#dff3ec', life: 1.4, floor: -99 }); this.fx.emit('smoke', s, x, -7, 12, { drag: 0.1, speed: 4, up: 7, size: 1.6, color: '#e8f5ee', life: 1.1, floor: -99 }); this.audio.play('crash', { vol: 0.6, rate: 0.6 }); this.audio.play('land', { vol: 1, rate: 0.7 }); }
  onJump() { this.mods.call('jump'); this.audio.play('jump'); this.cam.punch(3); this.launched = this.van.vy > 8; if (this.launched && !this.over && !this.fin.jumped) this.slow(0.55, 0.35); this.launchK = null; }
  onLand(imp, airT) {
    if (imp > OVER.land) this.van.spill(imp > OVER.land*OVER.hard,Math.sign(this.van.vx));
    this.engine.shake(clamp(imp * 0.045, 0.1, 0.7)); this.audio.play('landcar', { vol: clamp(imp / 14, 0.3, 1) });
    this.fx.emit('spark', this.van.s - 2, this.van.x, 0.15 + this.van.h, 12, { drag: 0.7, speed: 6, up: 3 }); this.fx.emit('dust', this.van.s, this.van.x, 0.2 + this.van.h, 8, { drag: 0.4, speed: 5, size: 0.8, color: '#e2cda8' });
    if (airT > 0.7 && !this.over && !this.fin.on) this.stunt(L(`飞跃 ${airT.toFixed(1)} 秒`, `${airT.toFixed(1)}s Air`), 2.2, this.van.x);
    this.mods.call('land', airT);
  }
  onTumble() { this.audio.play('crash', { vol: 0.7 }); this.engine.shake(0.5); this.fx.emit('spark', this.van.s, this.van.x, 0.3, 14, { drag: 0.7, speed: 7 }); }

  // ---------- 结局 ----------
  win(title, sub, orbit = { r: 9.5, a0: 0.8, w: -0.16, y: 2.4, ty: 2.4 }) {
    if (this.over) return;
    this.over = 'win'; this.outT = 0; this.run.escaped = true; this.run.armorLeft = clamp(this.van.hp / this.van.maxHp, 0, 1); this.say.end(); this.hud.end(); this.pops.settle(); this.input.setLayout(null);
    this.ui.banner(title, sub, 'good', 2400); this.audio.play('win'); this.orbit = orbit; this.orbitAt = orbit.wait ? 0.7 : 0.12; this.mods.call('win');
  }
  /** kind: wreck 车毁 | box 被逼停 | train 撞火车 | water 落水 */
  lose(kind) {
    if (this.over) return;
    if ((kind === 'wreck' || kind === 'box') && this.mods.first('dying', kind)) { this.van.hp = Math.max(1, this.van.hp); this.police.bust = 0; return; } // 有东西替它挡了（撞上火车、掉进河里救不回来，不问）
    this.over = 'lose'; this.outT = 0; this.loseKind = kind; this.run.escaped = false; this.run.armorLeft = 0; this.say.end(); this.hud.end(); this.pops.settle(); this.input.setLayout(null);
    const T = {
      wreck: [L('车报废了', 'Van wrecked'), L('警察围了上来', 'The cops close in')], box: [L('被逼停了', 'Boxed in'), L('双手抱头，慢慢下车', 'Hands up, out of the van')],
      train: [L('撞上火车', 'Hit by the train'), L('差一点点就过去了', 'So close')], water: [L('掉进河里', 'In the river'), this.bare ? L('水有点凉', 'Cold, too') : L('赃款随水漂走', 'There goes the loot')],
    }[kind];
    this.ui.banner(T[0], T[1], 'bad', 2600); this.audio.play('lose'); this.audio.play('bust');
    const van = this.van;
    if (kind === 'wreck' || kind === 'train') {
      van.flip(this.rng.chance(0.5) ? 1 : -1); if (kind === 'train') { van.v = 0; van.s = this.fin.sc - 6; van.vx = this.fin.side * -9; }
      this.slow(0.3, 0.9); this.explode(van.s + 1, van.x, 1.3); this.engine.shake(1);
      if (!this.bare) for (let i = 0; i < 3; i++) this.fx.emit('cash', van.s, van.x, 1.5, 26, { drag: 0.6, speed: 9, up: 9, life: 3 });
      if (!this.bare) for (let i = 0; i < 12; i++) this.bodies.add(i % 3 ? this.cash : this.goldP, van.s, van.x, 1.6, { vs: van.v * fxRand(), vx: (fxRand() - 0.5) * 14, vy: 7 + fxRand() * 6, spin: 10, life: 4, lift: 0.08 }); // 粒子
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
      van.hold(dt); if (van.tumble && fxRand() < dt * 24) this.fx.emit('smoke', van.s, van.x, 1.4, 1, { drag: 0.2, up: 3, size: 1.1, color: '#5a4844' }); // 粒子
      // 警车围上来停成一圈
      let i = 0; for (const p of this.police.list) if (p.mode !== 'wreck' && p.mode !== 'parked') { const [ds, dx] = RING[i++ % RING.length], ts = Math.min(wall, van.s + ds - (ds < 0 ? van.tail : 0)), sd = van.x > 0 ? -1 : 1, tx = clamp(van.x + dx * sd, -this.R.half + 0.6, this.R.half - 0.6); p.mode = 'halt'; p.ts = ts; p.tx = tx; p.v = clamp((ts - p.s) * 2, -6, 30); }
      if (k > 3.0) this._finish();
    }
  }
  /** 暂停页“退出这一单”。结局已定的不走这里（canPause） */
  quit() { if (this.over || this.finished) return; this.run.quit = true; this.run.escaped = false; this.run.how = 'quit'; this.run.armorLeft = clamp(this.van.hp / this.van.maxHp, 0, 1); this._finish(); }
  _finish() { if (this.finished) return; this.finished = true; this.run.roadSecs = this.t; this.count.kills = this.police.kills; this.game.timeScale = 1; this.mods.call('end', this.over === 'win'); this.game.finishEscape(this.run); }

  // ---------- 首次提示 ----------
  _tips() {
    this.tipQ = []; this.tipEnd = 0; this.tipNow = null; this.teach = false;
    if (this.state.d.seen.escape) return;
    this.teach = true;
    const K = COACH.road;
    // 开车就教转向。再往后三件事仍由原来的队列播，险情说完再接着教。
    this.tipQ = [
      [K.start, keyed(L('{brake} 刹车','{brake} to brake')), K.read, 'brake'],
      [K.start, keyed(L('按住 {nitro} 喷氮气','Hold {nitro} to boost')), K.read, 'nitro'],
      [K.start, keyed(L('按 {action} 撒钱挡追兵','Tap {action} to scatter cash and block cops')), K.read, 'action'],
    ];
    if (this.hud.tip) { this.demo = new Cue(this,this.hud.tip); this.accel = this.scatter = false; this.ui.bannerEl.hidden = true; }
    this._tip(keyed(L('{move} 躲车回家','Dodge cars with {move}')),K.read,'move');
  }
  _showKey(key) {
    const D = this.demo, I = this.input, H = this.hud; if (!D) return;
    this.demoKey = key; this.demoDevice = I.device;
    if (key === 'nitro') this.accel = true;
    if (key === 'action') this.scatter = true;
    for (const el of [I.tb.throw,H.kN]) el.classList.toggle('coach-off',this.teach && !this.accel);
    for (const el of [I.tb.action,H.kC]) el.classList.toggle('coach-off',this.teach && !this.scatter);
    for (const el of [I.tb.tool,H.kO]) el.classList.toggle('coach-off',this.teach && !this.state.d.seen.parcel && !this.api.roadkit?.buttons().tool);
    this.ui.root.classList.toggle('road-teach',!!key);
    D.demo(key,key === 'move' ? 'steer' : key === 'brake' && I.touch ? 'brake' : key === 'nitro' || key === 'brake' ? 'hold' : 'tap');
  }
  skipTips() {
    this.tipQ.length = 0; this.teach = false; this.tipEnd = 0; this.tipNow = null; this.hud.setTip(null); this._showKey(null);
    this.state.d.seen.escape = this.state.d.seen.parcel = this.run.no; this.state.touch();
  }
  /** 显示一条教学提示 */
  _tip(nodes, secs, key) { this._showKey(null); this.tipNow = nodes; this.hud.setTip(nodes); this.tipEnd = this.t + secs; if (key) this._showKey(key); }
  _tipTick(dt) {
    if (this.over) { if (this.demoKey) { this.hud.setTip(null); this.tipNow = null; this._showKey(null); } return; }
    if (this.demo && this.demoKey && !this.tipNow) this._showKey(null);
    if (this.demoKey && this.input.device !== this.demoDevice) this._showKey(this.demoKey);
    if (this.tipEnd && this.tipNow && (this.say.busy || this.say.screen?.cur)) this.tipEnd += dt; // 被险情预警盖住的时间不算
    if (this.tipEnd && this.t > this.tipEnd) { this.tipEnd = 0; this.tipNow = null; this.hud.setTip(null); this._showKey(null); }
    if (this.tipEnd) return;
    const q = this.tipQ[0]; if (q) { if (this.t > q[0] && !this.say.busy) { this.tipQ.shift(); this._tip(q[1], q[2], q[3]); } } else if (this.teach) { this.teach = false; this._showKey(null); this.state.d.seen.escape = this.run.no; } // 三条都播完才算学过
  }

  /** 结局已定（冲线庆祝 / 被捕镜头）时不该再弹“弃车逃跑” */
  get canPause() { return !this.over; }

  /** 供着色器预编译：后视镜用的镜头与画布 */
  async prime() {
    if (!this.engine.mobile) return;
    await this.road.prepare(sliceWork(this.engine));
    // 同款追兵全在场时，后来补的车仍复用原网格。它们的车壳、车轴已移出主层，
    // 试画时每款各带上一套，避免增援头一次入镜才传缓冲或编后视镜的程序。
    const extra=this.engine.fastPath && this.engine.tier===3 ? new Set() : null;
    if(extra)for(const cars of Object.values(this.police.pool)){
      const car=cars[0];if(!car?.low)continue;
      extra.add(car.body.children[0]);extra.add(car.low);
      for(const o of car.root.children)if(o.name.startsWith('pol_axle'))extra.add(o);
    }
    if (this.engine.tier && this.mirror?.rt) await warmView(this, this.mirror.cam, this.mirror.rt,extra);
    // 牌坊前停车投降，开门用的车框、贴花和门板也在黑幕里切好并试画。
    const open=extra && this.run.plan.act===3 ? Object.values(this.police.pool).map(a=>a[0]).filter(Boolean) : [];
    try {
      for(const car of open)car.open(1);
      await warmView(this,this.camera,this.engine.post.rt,extra);
    }finally{for(const car of open)car.open(0);}
    if(extra && this.engine.fastPath)warmRoad(this);
  }
  views() { const m = this.mirror; return m?.rt ? [[m.cam, m.rt]] : []; }

  /** 高画质的细节图平时各向异性 8（银行地面、老街用），路上满屏都是墙和路，降到 2 能省一成多时间；离开时还原 */
  _det(on) { if (on && this.engine.tier < 2) return; const t = on ? detailTex(512) : this._dt; if (t) aniso(this.engine.renderer, t, on ? this.engine.fastPath && this.engine.tier === 3 ? ROAD_VIEW.detailAniso : 2 : 8); this._dt = on ? t : null; }

  /** 跑动中切换画质：材质重编译成对应档，高画质专属的小物、雾、落叶收起或放出 */
  _quality() {
    const t = this.engine.tier, T = this.pal.T; setCityLook(T, t); townMat(); this._det(true); if (t) this.surf.tDet.value = detailTex(t > 1 ? 512 : 256);
    this.road.roadMat.setTier(t); this.road.sideMat.setTier(t); this.dresser.deco?.show(t > 1); this.amb?.show(t > 1);
  }
  exit() {
    if (this.demo) { this.teach = false; this._showKey(null); this.demo.close(); this.demo = null; }
    let job;
    if (this._q) { this.engine.onQuality.delete(this._q); this._q = null; }
    this._det(false); this.finished = true; this.mods?.dispose(); this.pops?.dispose(); this.hud?.dispose(); this.audio.stopLoops?.(); this.game.timeScale = 1;
    if (this.scene) { this.scene.remove(this.camera); for (const c of [...this.camera.children]) { this.camera.remove(c); disposeTree(c); } this.scene.traverse((o) => o.shadow?.dispose()); job = disposeTree(this.scene, this.engine); } // 灯光的阴影贴图不归 disposeTree 管
    this.mirror?.dispose(); this.mirror = null; this.rf?.dispose(); this.rf = null;
    this.hud = this.road = this.props = this.dyn = this.bodies = this.solid = this.bits = this.fx = this.police = this.traffic = this.obs = this.beats = this.big = this.heli = this.crowd = this.say = this.pops = this.storm = this.fin = this.backdrop = this.amb = this.surf = this.light = this.dresser = this.cam = null; this.orbit = null; this._mus = undefined;
    // 天空和面包车的 parent 都能一路指回整条路。碰撞对象、钱堆和关卡插件也会间接抓住模型。
    this.ways = this.sky = this.van = this._H = this.cash = this.goldP = this.track = this.plan = this.mods = this.api = this.mult = this.run = null;
    this.scene = new THREE.Scene(); return job;
  }
}
