// 天物乙组预览：星罗 玄英 鲲 鹏。真模拟 + 机器人 + 正式天海岛船，镜头按主循环的规矩混合 hint。
// 参数：id ph 段（6 为鲲放手后）sec 段内秒数 fin 鲲松手后秒数 lv 机器人档；d=wing:1,rise:1 直接覆写 giant.d；cam=free&cx.. 固定机位；boat=0 藏船；play=1 不截图时实时打。
// 页内换镜头：await __g.go({ id, ph, sec, fin, … })，不必重载。
import { bench, num, P } from './harness';
import { REGIONS } from '../src/data/regions';
import { SHIPS, type ShipId } from '../src/data/ids';
import { SPECIES_MAP } from '../src/data/species/index';
import { createEnv } from '../src/world/env';
import { newRide, rideWaves } from '../src/world/ride';
import { createOcean } from '../src/render/ocean/index';
import { createSky } from '../src/render/sky/index';
import { buildLand, type LandView } from '../src/render/land/index';
import { createBoat } from '../src/render/boat/index';
import { createFx } from '../src/render/fx/index';
import { createFish } from '../src/render/fish/index';
import { createGiantView } from '../src/render/giants/index';
import { giantModule } from '../src/sim/giants/index';
import { bot, createFight, makeFish, plainSetup } from '../src/sim/fight/index';
import { Rng } from '../src/core/rng';
import { clamp, lerp } from '../src/core/math';
import type { FightSimApi } from '../src/sim/fight/api';
import type { AnglerPose, BoatPose, GiantView, LineState } from '../src/render/api';
import type { EnvSimPlus } from '../src/world/api';
import type { RegionId, WeatherId } from '../src/core/types';

const b = bench(), { THREE, engine } = b, cam = engine.camera, W = globalThis as unknown as Record<string, unknown>;
interface Spec { id?: string; ph?: number; sec?: number; fin?: number; t?: number; wx?: WeatherId; lv?: number; d?: string; warm?: number; cam?: string; cx?: number; cy?: number; cz?: number; lx?: number; ly?: number; lz?: number; fov?: number; boat?: number; ship?: ShipId; seed?: number; idle?: number }
const HOME: Record<string, { r: RegionId; x: number; z: number; yaw: number; t: number; wx: WeatherId; flags: Record<string, number>; ship: ShipId }> = {
  xingluo: { r: 'liuli', x: -40, z: -1080, yaw: 0, t: 22.5, wx: 'clear', flags: {}, ship: 'fuchuan' }, xuanying: { r: 'shuangmen', x: 160, z: -1060, yaw: -1, t: 21, wx: 'aurora', flags: {}, ship: 'fuchuan' },
  kun: { r: 'beiming', x: 44, z: 1036, yaw: Math.PI, t: 4.6, wx: 'clear', flags: { home_north: 1 }, ship: 'fuchuan' }, peng: { r: 'tianhai', x: 1500, z: -200, yaw: 0, t: 17.6, wx: 'clear', flags: {}, ship: 'fuchuan' },
};
const sky = createSky(engine), ocean = createOcean(engine), boat = createBoat(engine, 'sanban'), fx = createFx(engine), ride = newRide(), eye = new THREE.Vector3(), look = new THREE.Vector3();
let land: LandView | null = null, env: EnvSimPlus | null = null, cur = '', view: GiantView | null = null, sim: FightSimApi | null = null, brain: ReturnType<typeof bot> | null = null, S: Spec = {}, acc = 0, forced: Record<string, number> = {}; const log: string[] = [];
boat.sea = (x, z) => ocean.heightAt(x, z); boat.setLure('none');
const pose: BoatPose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, speed: 0, throttle: 0, steer: 0, sail: 0 }, angler: AnglerPose = { mode: 'fight', lean: [0, 0] }, line: LineState = { on: true, end: new THREE.Vector3(), tension: 0, vib: 0 };

function stepSim() { // 放手段松开一切，其余交给机器人
  const s = sim!.state, i = brain!(s, sim!.ctx); if ((s.giant!.d.release ?? 0) > 0) Object.assign(i, { reel: false, give: false, strike: false, lean: [0, 0] }); if (S.idle) Object.assign(i, { reel: false, give: false, strike: false }); sim!.step(i);
  for (const e of sim!.drain()) if (e.k === 'giant' && e.what !== 'heart') { log.push(`${s.t.toFixed(1)} ${e.what}${e.v ?? ''}`); }
  s.line.hp = s.line.hpMax; s.line.hook = 0; Object.assign(s.giant!.d, forced);
}
let hid: import('three').Object3D | null = null; const box = new THREE.Box3();
/** 船体那一组：boat.object 里最长的那个孩子 */
const hull = () => { if (hid?.parent === boat.object) return hid; let m = 0; for (const c of boat.object.children) { if (!(c as { isGroup?: boolean }).isGroup) continue; const l = box.setFromObject(c).getSize(look.clone()).length(); if (l > m) { m = l; hid = c; } } return hid; };
async function go(n: Spec) {
  S = { ...n }; const id = S.id ?? 'xingluo', H = HOME[id]!, def = REGIONS[H.r]; view?.dispose(); view = null; log.length = 0;
  if (cur !== H.r) { land?.dispose(); land = await buildLand(engine, def, H.flags); engine.scene.add(land.group); sky.setLook(def.sky); ocean.setLook(def.sea, def.seabed.depth); ocean.setShore(land.heightTex, land.bounds, land.heightAt); fx.setSea(ocean, def.sea); fx.setBed(def.seabed.depth); cur = H.r; }
  ocean.features.length = 0; env = createEnv(def, 3); env.setTime(S.t ?? H.t); env.setWeather(S.wx ?? H.wx, 0); const sid = S.ship ?? H.ship; boat.setShip(sid); const ship = SHIPS[sid];
  const sp = SPECIES_MAP.get(id)!, ph = S.ph ?? 1, seed = S.seed ?? 7, fish = makeFish(sp, new Rng(seed), { region: H.r, big: false, gold: false, mood: null });
  sim = createFight(plainSetup(fish, (sp.pow ?? 10) + 1, seed, { region: H.r, skipBite: true, modules: [giantModule(id)!], floor: 600, boat: { x: H.x, z: H.z, yaw: H.yaw }, hook: { x: H.x - Math.sin(H.yaw) * 20, z: H.z - Math.cos(H.yaw) * 20, depth: 2 }, resume: ph > 1 ? { phase: ph } : undefined })); brain = bot(S.lv ?? 2, seed);
  forced = {}; for (const q of (S.d ?? '').split(',')) { const [k, v] = q.split(':'); if (k && v !== undefined) forced[k] = Number(v); }
  const rush = S.fin !== undefined || (id === 'kun' && ph === 6), warm = S.warm ?? 1.5; if (rush) { let g = 0; while ((sim.state.giant!.d.release ?? 0) < 1 && sim.state.phase !== 'done' && g++ < 60 * 400) { sim.state.fish.stamina *= 0.985; stepSim(); } } // 快进到松手
  const sec = Math.max(0, (S.fin ?? S.sec ?? 5) - warm), pre = Math.min(sec, 22); for (let i = 0; i < (sec - pre) * 60 && sim.state.phase !== 'done'; i++) stepSim();
  view = createGiantView(id, { engine, ocean, sky, land: land!, fx, region: def, createFish }); for (let i = 0; i < pre * 10; i++) { for (let k = 0; k < 6 && sim.state.phase !== 'done'; k++) stepSim(); view!.update({ t: 100 + i * 0.1, dt: 0.1, camera: cam } as never, sim.state); } acc = 0; void ship; // 画面里的缓动也要快进，不然截到的是半路
  const w = innerWidth, h = innerHeight; engine.resize(96, 54); for (let i = 0; i < warm * 20; i++) engine.render(1 / 20); engine.resize(w, h); return info();
}
const info = () => { const s = sim!.state, g = s.giant!; return { t: +s.t.toFixed(1), ph: g.phase, phase: s.phase, move: s.move?.def.name, say: g.say, w: view?.cam?.w, dyaw: view?.cam ? +(Math.atan2(-(view.cam.look.x - view.cam.pos.x), -(view.cam.look.z - view.cam.pos.z)) - s.viewYaw).toFixed(2) : 0, feat: ocean.features.length, d: Object.fromEntries(Object.entries(g.d).map(([k, v]) => [k, +v.toFixed(2)])), log: log.slice(-6) }; };
b.onFrame((f) => {
  if (!land || !sim || !env || !view) return; acc += f.dt; let n = 0; while (acc >= 1 / 60 && n++ < 12) { acc -= 1 / 60; if (sim.state.phase !== 'done') stepSim(); }
  const e = env.s, s = sim.state, g = s.giant!, d = g.d, B = s.boat, F = s.fish; env.tick(f.dt); if (S.t ?? HOME[S.id ?? 'xingluo']!.t) env.setTime(S.t ?? HOME[S.id ?? 'xingluo']!.t); sky.update(e, f); ocean.update(e, f); land.update(e, f);
  const sh = SHIPS[S.ship ?? HOME[S.id ?? 'xingluo']!.ship]; rideWaves((x, z) => ocean.heightAt(x, z), B.x, B.z, B.yaw, sh.len, sh.beam, f.dt, ride); Object.assign(pose, { x: B.x, y: ride.y, z: B.z, yaw: B.yaw, pitch: ride.pitch, roll: ride.roll + B.roll * 0.5, speed: B.speed, steer: B.steer });
  // 主循环要照做的两条：站灯塔（stand）与飞在天上（alt）
  const ship = d.stand ? hull() : null; if (d.stand) { const q = sh.stand, c = Math.cos(s.viewYaw), n = Math.sin(s.viewYaw); Object.assign(pose, { x: d.sx! - (q[0] * c + q[2] * n), y: d.sy! - q[1], z: d.sz! - (q[2] * c - q[0] * n), pitch: 0, roll: 0, speed: 0, yaw: s.viewYaw }); } else if (d.alt) Object.assign(pose, { y: d.alt, pitch: d.pitch, roll: d.bank, speed: 0 });
  if (!d.stand && !d.alt && pose.speed > 0.3) { const m = boat.marks, v = pose.speed / 9, k = sh.beam / 2; ocean.disturb(m.bow.x, m.bow.z, 0.55 * k + 0.4, 0.15 * v); ocean.foam(m.stern.x, m.stern.z, 0.8 * k + 0.35, 0.22 * v); }
  view.update(f, s); const y = F.y > 0 ? F.y + ocean.heightAt(F.x, F.z) : ocean.heightAt(F.x, F.z) + F.y; line.on = !d.noline && s.phase !== 'done'; line.end.set(F.x, y, F.z); line.tension = s.line.tension; line.vib = s.line.vib; line.ice = s.line.ice; line.heat = s.line.heat; angler.lean = s.rod.lean; angler.bend = s.rod.bend; angler.strain = s.line.tension; angler.face = s.viewYaw; angler.reel = s.line.reelSpeed; if (d.alt) angler.mode = 'steer'; else angler.mode = 'fight';
  boat.object.visible = S.boat !== 0; boat.update(f, pose, angler, line); if (ship) ship.visible = false; else if (hid) { hid.visible = true; hid = null; } fx.update(f);
  // 常规越肩机位 × (1-w) + hint × w
  const a = s.viewYaw, fx0 = -Math.sin(a), fz0 = -Math.cos(a), L = sh.len; eye.set(B.x - fx0 * (3.6 + L * 0.2 + 26) + Math.cos(a) * 4, pose.y + 12, B.z - fz0 * (3.6 + L * 0.2 + 26) - Math.sin(a) * 4); look.set(B.x + fx0 * 30, 0, B.z + fz0 * 30); let fov = 53; const c = view.cam; if (c) { const k = clamp(c.w); eye.lerp(c.pos, k); look.lerp(c.look, k); fov = lerp(fov, c.fov ?? fov, k); }
  if (S.cam === 'free') { eye.set(S.cx ?? 0, S.cy ?? 6, S.cz ?? 30); look.set(S.lx ?? 0, S.ly ?? 2, S.lz ?? 0); fov = S.fov ?? 50; } cam.position.copy(eye); cam.up.set(0, 1, 0); cam.lookAt(look); if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
  engine.setShadowFocus(B.x, 2, B.z, 60);
});
W.__g = { go, info, get sim() { return sim; }, get view() { return view; }, engine, ocean, boat, log };
const NUM = ['ph', 'sec', 'fin', 't', 'lv', 'warm', 'cx', 'cy', 'cz', 'lx', 'ly', 'lz', 'fov', 'boat', 'seed', 'idle'];
await go(Object.fromEntries([...P].map(([k, v]) => [k, NUM.includes(k) ? Number(v) : v])) as Spec); void num; b.ready();
