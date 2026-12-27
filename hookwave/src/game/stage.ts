// 舞台：天、海、岛、船、特效这些常驻的东西，以及换一片海时要拆装的部分。只管「摆好」与「每帧照状态更新」，不懂规则。
import * as THREE from 'three';
import type { EnvState, QualityLevel, RegionDef, RegionId } from '../core/types';
import { clamp, damp } from '../core/math';
import { REGIONS } from '../data/regions';
import type { ShipDef } from '../data/ids';
import { SPECIES_MAP } from '../data/species';
import type { AnglerPose, BoatPose, FishView, GiantView, LineState } from '../render/api';
import { createFish } from '../render/fish/index';
import { createEngine, type Engine, type FrameInfo } from '../render/engine';
import { createSky, type SkyView } from '../render/sky/index';
import { createOcean } from '../render/ocean/index';
import { buildLand, type LandView } from '../render/land/index';
import { createBoat, type BoatExt } from '../render/boat/index';
import { createHullFx, type HullFx } from '../render/fx/hull';
import { createFx, type FxSystem } from '../render/fx/index';
import { createEnv } from '../world/env';
import { createLife } from '../world/life';
import { newRide, rideWaves } from '../world/ride';
import { seaPilot, type Autopilot } from '../world/route';
import { hullR } from '../world/sail';
import type { EnvSimPlus, LifeSimPlus, RideState } from '../world/api';
import type { Obstacle } from '../sim/fight/api';

export interface FightLike { x: number; z: number; yaw: number; speed: number; roll: number; steer: number }
export class Stage {
  readonly engine: Engine; readonly sky: SkyView; readonly ocean: ReturnType<typeof createOcean>; readonly boat: BoatExt; readonly fx: FxSystem;
  region!: RegionDef; land!: LandView; env!: EnvSimPlus; life!: LifeSimPlus; pilot!: Autopilot; giant: GiantView | null = null;
  ship!: ShipDef; ride: RideState = newRide(); splitOn = false; /** 搏鱼时分水镜由搏鱼画面接管 */ fighting = false;
  readonly pose: BoatPose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, speed: 0, throttle: 0, steer: 0, sail: 0 };
  readonly angler: AnglerPose = { mode: 'idle' };
  readonly line: LineState = { on: false, end: new THREE.Vector3(), tension: 0, vib: 0 };
  readonly tip = new THREE.Vector3();
  /** 世界停摆时仍按真实时间起伏，这个系数只给船的随浪 */
  private flagKey = ''; private split = 0; private wake = 0;
  constructor(canvas: HTMLCanvasElement, q: QualityLevel) {
    this.engine = createEngine(canvas, q); this.sky = createSky(this.engine); this.ocean = createOcean(this.engine);
    this.boat = createBoat(this.engine, 'skiff'); this.boat.sea = (x, z) => this.ocean.heightAt(x, z);
    this.fx = createFx(this.engine); this.engine.camera.near = 0.2; this.engine.camera.updateProjectionMatrix();
  }
  /** 换海途中旧岛已释放、新岛未建好，这段时间不碰岛的画面 */ private swapping = false;
  get loaded() { return !!this.land; }
  async load(id: RegionId, flags: Record<string, number>, seed: number, at: { day: number; time: number }, onProgress: (k: number) => void = () => {}) {
    const same = this.region?.id === id && this.land;
    if (!same) {
      this.fx.clear(); this.fx.fight(null, []); this.swapping = true; if (this.land) { this.land.group.removeFromParent(); this.land.dispose(); } this.region = REGIONS[id];
      this.land = await buildLand(this.engine, this.region, flags, onProgress); this.engine.scene.add(this.land.group); this.swapping = false;
      this.sky.setLook(this.region.sky); this.ocean.setLook(this.region.sea, this.region.seabed.depth); this.ocean.setShore(this.land.heightTex, this.land.bounds, this.land.heightAt); this.ocean.features.length = 0;
      this.fx.setSea(this.ocean, this.region.sea); this.fx.setBed(this.region.seabed.depth);
      this.env = createEnv(this.region, seed + at.day); this.life = createLife(this.region, seed + at.day, { depthAt: (x, z) => this.depthAt(x, z) });
    } else this.setFlags(flags);
    this.env.day = at.day; this.env.setTime(at.time); this.flagKey = key(flags); this.renav(); onProgress(1);
  }
  setFlags(f: Record<string, number>) { const k = key(f); if (k === this.flagKey) return; this.flagKey = k; this.land.setFlags(f); setTimeout(() => this.renav(), 600); }
  /** 船与改件的指纹：船身换了样子才变 */ shipKey = '';
  setShip(d: ShipDef, look: { rod: string; reel: string; line: string }, mods: Record<string, number>) { this.ship = d; this.shipKey = d.id + JSON.stringify(mods); this.boat.setShip(d.id); this.boat.setMods(mods); this.boat.setGear(look); if (this.land) this.renav(); }
  renav() { if (!this.ship || !this.land) return; this.pilot = seaPilot(this.land.field, { radius: this.region.radius, draft: this.ship.draft, hull: hullR(this.ship), near: this.land.colliders }); }

  /** 搏鱼要用的着色器先编好，免得头一次开打当场卡住。黑幕里叫；编过的再叫只是走一遍场景。特效的网格平时藏着，compile 照样编；鱼要真画一帧，才轮到阴影与烘图 */
  warm() {
    this.dummy?.v.dispose(); const e = this.engine, v = createFish(SPECIES_MAP.get('sardine')!, 0.2, { detail: 1 }); v.object.traverse((o) => { o.frustumCulled = false; }); v.object.position.y = -400; e.scene.add(v.object); v.object.updateMatrixWorld(true); this.dummy = { v, n: 0 };
    e.renderer.compile(e.scene, e.camera);
  }
  private dummy: { v: FishView; n: number } | null = null;

  depthAt = (x: number, z: number) => Math.max(0, -this.land.heightAt(x, z));
  seaAt = (x: number, z: number) => this.ocean.heightAt(x, z);
  obstacles = (x: number, z: number, r: number): Obstacle[] => {
    const k = this.region.seabed.kind, kind: Obstacle['kind'] = k === 'ice' ? 'ice' : k === 'lava' ? 'lava' : this.region.id === 'rustwater' ? 'wreck' : 'rock', out: Obstacle[] = this.land.colliders(x, z, r).map((c) => ({ ...c, kind }));
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, px = x + Math.cos(a) * r * 0.7, pz = z + Math.sin(a) * r * 0.7; if (this.depthAt(px, pz) < 0.8) out.push({ x: px + Math.cos(a) * 6, z: pz + Math.sin(a) * 6, r: 8, kind: 'reef' }); }
    return out;
  };
  /** 船随浪；返回起伏记忆供水花 */
  float(b: FightLike, dt: number, o: { throttle: number; sail: number; heel?: number }) {
    const p = this.pose; rideWaves(this.seaAt, b.x, b.z, b.yaw, this.ship.len, this.ship.beam, dt, this.ride);
    p.x = b.x; p.z = b.z; p.yaw = b.yaw; p.y = this.ride.y; p.pitch = this.ride.pitch; p.roll = this.ride.roll + (o.heel ?? 0); p.speed = b.speed; p.throttle = o.throttle; p.steer = b.steer; p.sail = o.sail;
  }
  private hull: HullFx | null = null; private waked = false;
  /** 航迹、船首浪、船尾白沫。哪一帧没叫它，crew() 就把常驻水花收掉 */
  wakes(dt: number) {
    const p = this.pose; this.hull ??= createHullFx(this.fx, this.ocean); this.waked = true; this.hull.update(dt, this.boat.marks, { speed: p.speed, yaw: p.yaw, len: this.ship.len, beam: this.ship.beam, slam: this.ride.slam, wet: this.ride.wet });
  }
  /** 世界的画面部分：天 → 海 → 岛。env 的推进由主循环决定 */
  world(e: EnvState, f: FrameInfo, dt: number) { this.split = damp(this.split, this.splitOn ? 1 : 0, 6, dt); if (!this.fighting) this.ocean.split.on = this.split < 0.01 ? 0 : this.split; this.sky.update(e, f); this.ocean.update(e, f); if (!this.swapping) this.land.update(e, f); }
  get splitK() { return this.split; }
  /** 船、人、弦 */
  crew(f: FrameInfo) { if (this.dummy && ++this.dummy.n > 2) { this.dummy.v.dispose(); this.dummy = null; } if (!this.waked) this.hull?.stop(); this.waked = false; this.boat.update(f, this.pose, this.angler, this.line); this.boat.rodTip(this.tip); }
  project(v: THREE.Vector3, w: number, h: number, out: [number, number, number]): [number, number, number] { const p = V.copy(v).project(this.engine.camera), c = this.engine.camera; const back = W.copy(v).applyMatrix4(c.matrixWorldInverse).z > 0; out[0] = (p.x * 0.5 + 0.5) * w; out[1] = (0.5 - p.y * 0.5) * h; out[2] = back || p.x < -1.05 || p.x > 1.05 || p.y < -1.05 || p.y > 1.05 ? 0 : 1; if (back) { out[0] = w - out[0]; out[1] = clamp(out[1], 0, h); } return out; }
}
const V = new THREE.Vector3(), W = new THREE.Vector3();
const key = (f: Record<string, number>) => Object.keys(f).filter((k) => f[k] && /^(ch\d|home_|giant_|lord_|part_|sky_open|hj_)/.test(k)).map((k) => k + (k.startsWith('home_') ? f[k] : '')).sort().join();
