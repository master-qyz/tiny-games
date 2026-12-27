// 合景：正式的天、海、岛、船、鱼第一次站在一起，次序与 ARCHITECTURE「一帧的次序」一致。
// 参数：r 海域 t 时刻 wx 天气 ship 船 q 画质 isl 目标岛 flags=a,b；view=hero|boat|low|top|harbor|under|split|street|free（hero 是商店页机位，默认）
//   d 离岛距离（岛半径的倍数，自岸线起算） a 方位偏移（弧度） off 船头偏离岛心的角度（正为把岛放到画面右侧） fish=0 不放鱼 boat=0 不放船 moor=1 船泊着不走
// 页内换景不必重载：await __scene.go({ r, t, wx, view, … })，__scene.leak() 反复切画质与海域测泄漏。
import { bench, num, P } from './harness';
import { REGIONS } from '../src/data/regions';
import { SHIPS, type ShipId } from '../src/data/ids';
import { SPECIES } from '../src/data/species/index';
import { createEnv } from '../src/world/env';
import { newRide, rideWaves } from '../src/world/ride';
import { createOcean } from '../src/render/ocean/index';
import { createSky } from '../src/render/sky/index';
import { buildLand, harborPad, type LandView } from '../src/render/land/index';
import { createBoat } from '../src/render/boat/index';
import { createFish, createSchool } from '../src/render/fish/index';
import { U } from '../src/render/shared';
import { clamp, lerp } from '../src/core/math';
import type { AnglerPose, BoatPose, FishView, LineState, SchoolView } from '../src/render/api';
import type { EnvSimPlus } from '../src/world/api';
import type { QualityLevel, RegionDef, RegionId, WeatherId } from '../src/core/types';

const b = bench(), { THREE, engine } = b, cam = engine.camera, W = globalThis as unknown as Record<string, unknown>;
interface Shot { r?: RegionId; t?: number; wx?: WeatherId; view?: string; isl?: string; d?: number; a?: number; off?: number; h?: number; ty?: number; fov?: number; ship?: ShipId; q?: QualityLevel; v?: number; warm?: number; moor?: number; boat?: number; fish?: number; flags?: string; day?: number; cx?: number; cy?: number; cz?: number; lx?: number; ly?: number; lz?: number; back?: number; side?: number; dep?: number; ice?: number; mode?: AnglerPose['mode']; hi?: number }
const NUM = ['t', 'd', 'a', 'off', 'h', 'ty', 'fov', 'v', 'warm', 'moor', 'boat', 'fish', 'day', 'cx', 'cy', 'cz', 'lx', 'ly', 'lz', 'back', 'side', 'dep', 'ice', 'hi'] as const;
const first: Shot = Object.fromEntries([...P].filter(([k]) => k !== 'q').map(([k, v]) => [k, (NUM as readonly string[]).includes(k) ? Number(v) : v]));

/** 商店页机位（ART §5）：相机 1.6~2.2 米高、视场 55、船占三成在左下、地标在右上三分点。方位 a 不写就由太阳定：站到太阳在画外 20°~50° 的那一侧 */
const HERO: Record<RegionId, Shot> = {
  sunny: { isl: 'driftwood', t: 14.9, wx: 'clear', d: 0.38, a: 0.6, ship: 'skiff' }, stacks: { isl: 'toyblocks', t: 15.4, wx: 'clear', d: 1.1, a: -0.74, lx: 0.2, ship: 'sunrunner' }, ember: { isl: 'bigmama', t: 16.7, wx: 'clear', d: 0.95, ship: 'sunrunner' },
  rustwater: { isl: 'threefunnels', t: 17.0, wx: 'clear', d: 0.45, a: 2.1, ship: 'roadie' }, voltage: { isl: 'thunderdrum', t: 11, wx: 'storm', d: 1.0, ship: 'skimmer' }, neon: { isl: 'allnight', wx: 'clear', d: 0.42, a: 2.45, ship: 'roadie' },
  aurora: { isl: 'icebox', t: 9.5, wx: 'clear', d: 1.5, a: -0.62, lx: 0.05, ship: 'mainstage' }, hush: { isl: 'home_n', flags: 'home_north,home_beacon:5', wx: 'still', d: 0.7, a: 0.4, ship: 'weightless' }, skysea: { isl: 'balcony', wx: 'clear', d: 0.45, ship: 'weightless' },
};
const sky = createSky(engine), ocean = createOcean(engine), boat = createBoat(engine, (P.get('ship') as ShipId) ?? 'skiff'); boat.sea = (x, z) => ocean.heightAt(x, z);
let region: RegionDef, land: LandView | null = null, env: EnvSimPlus, flagKey = '', S: Shot = {}, fishes: { v: FishView; r: number; y: number; w: number; p: number; cx: number; cz: number }[] = [], schools: { v: SchoolView; x: number; z: number; y: number }[] = [];
const ride = newRide(), pose: BoatPose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, speed: 0, throttle: 0, steer: 0, sail: 1 }, angler: AnglerPose = { mode: 'steer' }, line: LineState = { on: false, end: new THREE.Vector3(), tension: 0, vib: 0 };
const look = new THREE.Vector3(), eye = new THREE.Vector3(); let camSet: ((dt: number) => void) | null = null, loadMs = 0; const marks: [k: number, ms: number][] = [];

async function load(id: RegionId, flags: string) {
  const key = id + '|' + flags; if (key === flagKey) return; flagKey = key; const fl: Record<string, number> = Object.fromEntries(flags.split(',').filter(Boolean).map((s) => { const [k, v] = s.split(':'); return [k!, Number(v ?? 1)]; })); if (id === 'hush' && !('home_north' in fl)) fl.home_north = 1;
  land?.dispose(); region = REGIONS[id]; env = createEnv(region, 7); marks.length = 0; const t0 = performance.now(); land = await buildLand(engine, region, fl, (k) => marks.push([Math.round(k * 100) / 100, Math.round(performance.now() - t0)])); loadMs = performance.now() - t0; engine.scene.add(land.group);
  sky.setLook(region.sky); ocean.setLook(region.sea, region.seabed.depth); ocean.setShore(land.heightTex, land.bounds, land.heightAt);
}
const dropFish = () => { for (const f of fishes) f.v.dispose(); for (const s of schools) s.v.dispose(); fishes = []; schools = []; };
/** 本海域挑一群小鱼、几条中等的，放在镜头前方水里 */
function putFish(x: number, z: number, y: number, s: number) {
  dropFish(); const mine = Object.values(SPECIES).filter((f) => f.regions?.includes(region.id) && f.look), small = mine.filter((f) => f.tier <= 2), mid = mine.filter((f) => f.tier >= 3 && f.tier <= 5);
  if (small.length) for (let i = 0; i < 2; i++) { const v = createSchool(small[(i * 3) % small.length]!, 60, 2.2 * s, 5 + i); engine.scene.add(v.object); schools.push({ v, x: x + (i ? 5 : -3) * s, z: z + (i ? -5 : -1) * s, y: y * (i ? 1.2 : 0.75) }); }
  for (let i = 0; i < Math.min(3, mid.length); i++) { const sp = mid[(i * 5 + 1) % mid.length]!, v = createFish(sp, lerp(sp.len[0], sp.len[1], 0.5), { seed: i + 3 }); engine.scene.add(v.object); fishes.push({ v, r: (3 + i * 1.7) * s, y: y * (0.8 + i * 0.35), w: 0.32 - i * 0.06, p: i * 2.1, cx: x, cz: z }); }
}
const shoreK = (d: { x: number; z: number; r: number }, ang: number) => { let k = 5; const f = land!.field; for (let q = d.r * 1.7; q > 5; q -= 3) if (f.heightAt(d.x + Math.cos(ang) * q, d.z + Math.sin(ang) * q) > 0) { k = q; break; } return k; };

async function go(o: Shot) {
  const id = o.r ?? region?.id ?? 'sunny'; if (o.q && o.q !== engine.q.level) engine.setQuality(o.q); await load(id, o.flags ?? HERO[id].flags ?? (id === region?.id ? flagKey.split('|')[1]! : ''));
  S = { ...HERO[id], ...o }; const L = land!, def = L.field.own.find((q) => q.id === S.isl)?.def ?? region.islands[0]!, pad = harborPad(def), view = S.view ?? 'hero';
  env.setTime(S.t ?? region.sky.lockTime ?? 9.5); if (S.day) env.day = S.day; env.setWeather(S.wx ?? 'clear', 0); boat.setShip(S.ship ?? 'skiff'); const ship = SHIPS[S.ship ?? 'skiff'];
  const base = pad ? def.harbor!.angle : Math.atan2(-def.z, -def.x), sd = env.s.sunDir, sa = Math.atan2(sd[2], sd[0]), near = (p: number, q: number) => Math.abs(((p - q + Math.PI * 9) % (Math.PI * 2)) - Math.PI);
  const sides = [1, -1].map((k) => sa + k * 1.32 - Math.PI), auto = near(sides[0]!, base) < near(sides[1]!, base) ? sides[0]! : sides[1]!; // 画面朝岛，太阳偏离视轴约 75°
  const ang = view === 'hero' && S.a === undefined && !region.sky.lockTime ? auto : base + (S.a ?? 0), dist = shoreK(def, ang) + (S.d ?? 0.8) * def.r, moor = !!S.moor || view === 'harbor' || view === 'street', v = moor ? 0 : (S.v ?? ship.speed * 0.8); let bx = def.x + Math.cos(ang) * dist, bz = def.z + Math.sin(ang) * dist, yaw = Math.atan2(-(def.x - bx), -(def.z - bz)) + (view === 'hero' ? 0 : S.off ?? 0);
  if ((view === 'harbor' || view === 'street') && L.harbors.length) { const h = L.harbors.find((q) => q.id === def.id) ?? L.harbors[0]!; bx = h.berth.x; bz = h.berth.z; yaw = h.berth.yaw; }
  const warm = S.warm ?? (moor ? 1 : 3.2), bx0 = bx, bz0 = bz; bx += Math.sin(yaw) * v * warm; bz += Math.cos(yaw) * v * warm; ride.m = undefined; Object.assign(pose, { x: bx, z: bz, yaw, speed: v, throttle: v ? 0.8 : 0, sail: v ? 1 : 0.15 }); boat.object.visible = S.boat !== 0; angler.mode = S.mode ?? (moor ? 'idle' : 'steer');
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw), len = ship.len; cam.fov = S.fov ?? 50; cam.updateProjectionMatrix(); dropFish(); ocean.split.on = view === 'split' ? 1 : 0; engine.camera.near = view === 'split' || view === 'under' ? 0.1 : 0.2;
  const at = (x: number, z: number, y: number, lx: number, ly: number, lz: number) => { cam.position.set(x, y, z); cam.lookAt(lx, ly, lz); }, sea = (x: number, z: number) => ocean.heightAt(x, z);
  if (view === 'hero') { // 先定相机，再把船摆进左下三分点；船头斜指地标，露出一点侧脸
    if (!S.fov) { cam.fov = 55; cam.updateProjectionMatrix(); } const half = Math.atan(Math.tan((cam.fov * Math.PI) / 360) * cam.aspect), toL = Math.atan2(def.z - bz, def.x - bx), lookA = toL - Math.atan((S.lx ?? 0.34) * Math.tan(half)), boatA = lookA - Math.atan((S.side ?? 0.33) * Math.tan(half)), back = S.back ?? len * 1.15 + 3.4;
    const ox = -Math.cos(boatA) * back, oz = -Math.sin(boatA) * back; let y = 0, f0 = true; pose.yaw = Math.atan2(-Math.cos(toL + 0.12), -Math.sin(toL + 0.12)) + (S.off ?? 0);
    camSet = (dt) => { eye.set(pose.x + ox, 0, pose.z + oz); const w = sea(eye.x, eye.z); y = f0 ? w : lerp(y, w, 1 - Math.exp(-3 * dt)); f0 = false; eye.y = Math.max(y + (S.hi ?? 1.9), w + 0.6) + (region.seabed.kind === 'cloud' ? 2.6 : 0); cam.position.copy(eye); cam.lookAt(eye.x + Math.cos(lookA) * 30, eye.y + 3.4 + (S.ty ?? 0), eye.z + Math.sin(lookA) * 30); }; }
  else if (view === 'boat') { const back = S.back ?? len * 0.95 + 5.5, hi = S.hi ?? len * 0.26 + 2.1, side = S.side ?? 0; let y = 0, f0 = true; // 船尾第三人称：高度跟着船的低频起伏，不跟每个碎浪
    camSet = (dt) => { y = f0 ? pose.y : lerp(y, pose.y, 1 - Math.exp(-2.2 * dt)); f0 = false; eye.set(pose.x - fx * back - fz * side, 0, pose.z - fz * back + fx * side); eye.y = Math.max(y + hi, sea(eye.x, eye.z) + 0.9); look.set(pose.x + fx * len * 1.2, y + hi * 0.55 + (S.ty ?? 0), pose.z + fz * len * 1.2); cam.position.copy(eye); cam.lookAt(look); }; }
  else if (view === 'low') camSet = () => { const s = S.side ?? len * 0.55 + 2.4, k = S.back ?? len * 0.55 + 3, x = pose.x - fx * k - fz * s, z = pose.z - fz * k + fx * s; at(x, z, sea(x, z) + (S.h ?? (region.seabed.kind === 'cloud' ? 3.4 : 0.62)), pose.x + fx * len * 3, pose.y + 1 + (S.ty ?? 0), pose.z + fz * len * 3); };
  else if (view === 'top') camSet = () => { const k = def.r * 1.7, h = def.r * (S.h ?? 1.05); at(def.x + Math.cos(ang) * k, def.z + Math.sin(ang) * k, h, def.x + Math.cos(ang) * def.r * 0.15, 0, def.z + Math.sin(ang) * def.r * 0.15); };
  else if (view === 'harbor') { const c = L.harbors.find((q) => q.id === def.id)?.cam ?? L.harbors[0]!.cam; camSet = () => at(c.pos[0], c.pos[2], c.pos[1], c.look[0], c.look[1], c.look[2]); }
  else if (view === 'street' && pad) camSet = () => { const [dx, dz] = pad.dir; at(pad.x + dx * (pad.pad * 0.8) - dz * 6, pad.z + dz * (pad.pad * 0.8) + dx * 6, 4.1, pad.x - dx * 10 + dz * 6, 5.5, pad.z - dz * 10 - dx * 6); };
  else if (view === 'under' || view === 'split') { // 沿射线找到指定水深处，朝岸看
    const dep = S.dep ?? (view === 'split' ? 3.4 : 8); let q = shoreK(def, ang); while (q < def.r * 2 + 900 && (L.heightAt(def.x + Math.cos(ang) * q, def.z + Math.sin(ang) * q) > -dep || L.field.sdfAt(def.x + Math.cos(ang) * q, def.z + Math.sin(ang) * q) < (id === 'aurora' ? 26 : 5) || L.colliders(def.x + Math.cos(ang) * q, def.z + Math.sin(ang) * q, 16).length)) q += 1; const x = def.x + Math.cos(ang) * q, z = def.z + Math.sin(ang) * q, dir = ang + Math.PI + (S.off ?? 0) + (view === 'under' ? 0.9 : 0.25), dx = Math.cos(dir), dz = Math.sin(dir), floor = L.heightAt(x, z);
    const deep = Math.min(dep, -floor); if (S.fish !== 0) putFish(x + dx * 7, z + dz * 7, -deep * 0.5, view === 'under' ? 1 : 0.7); if (!S.fov) { cam.fov = 64; cam.updateProjectionMatrix(); }
    Object.assign(pose, { x: x + dx * 8 - dz * 3.5, z: z + dz * 8 + dx * 3.5, yaw: Math.atan2(-dx, -dz) + 0.9, speed: 0, throttle: 0 });
    camSet = view === 'split' ? () => at(x, z, sea(x, z) + (S.h ?? 0.02), x + dx * 12, sea(x, z) + (S.ty ?? -0.25), z + dz * 12) : () => at(x, z, -(S.h ?? deep * 0.62), x + dx * 12, -(S.h ?? deep * 0.62) + (S.ty ?? 0.6), z + dz * 12); }
  else camSet = () => at(S.cx ?? 0, S.cz ?? 30, S.cy ?? 6, S.lx ?? 0, S.ly ?? 2, S.lz ?? 0);
  if (S.ice) for (let i = 0; i < 9; i++) { const a = i * 2.4, r = Math.sqrt(i) * 6; ocean.ice(bx0 + Math.cos(a) * r, bz0 + Math.sin(a) * r, 9, 1); }
  // 先小尺寸空跑，让白沫、航迹、云的时间累积站稳
  const w = innerWidth, h = innerHeight; engine.resize(96, 54); const n = Math.round(warm * 30); for (let i = 0; i < n; i++) engine.render(1 / 30); engine.resize(w, h);
}
b.onFrame((f) => {
  if (!land || !camSet) return; const e = env.s; env.tick(f.dt); if (S.t !== undefined) env.setTime(S.t);
  sky.update(e, f); ocean.update(e, f); land.update(e, f);
  const sh = SHIPS[S.ship ?? 'skiff'], dt = f.dt; pose.x -= Math.sin(pose.yaw) * pose.speed * dt; pose.z -= Math.cos(pose.yaw) * pose.speed * dt; rideWaves((x, z) => ocean.heightAt(x, z), pose.x, pose.z, pose.yaw, sh.len, sh.beam, dt, ride); pose.y = ride.y; pose.pitch = ride.pitch; pose.roll = ride.roll;
  if (boat.object.visible && pose.speed > 0.3) { const m = boat.marks, v = pose.speed / 9, k = sh.beam / 2; ocean.disturb(m.bow.x, m.bow.z, 0.55 * k + 0.4, 0.15 * v); ocean.disturb(m.stern.x, m.stern.z, 0.6 * k + 0.4, -0.09 * v); ocean.foam(m.stern.x, m.stern.z, 0.8 * k + 0.35, 0.22 * v); for (const p of [m.portBow, m.starBow]) ocean.foam(p.x, p.z, 0.35 * k + 0.35, 0.12 * v); }
  boat.update(f, pose, angler, line);
  for (const q of fishes) { const a = f.t * q.w + q.p; q.v.object.position.set(q.cx + Math.cos(a) * q.r, q.y + Math.sin(f.t * 0.5 + q.p) * 0.3, q.cz + Math.sin(a) * q.r); q.v.object.rotation.set(0, Math.atan2(Math.sin(a), -Math.cos(a)), 0, 'YXZ'); q.v.update(f, { speed: q.w * q.r, turn: -0.2 }); }
  for (const s of schools) { s.v.center.set(s.x, s.y, s.z); s.v.update(f); }
  camSet(dt); const near = S.view === 'top' || S.view === 'harbor'; cam.getWorldDirection(look); if (near) engine.setShadowFocus(cam.position.x + look.x * 70, 4, cam.position.z + look.z * 70, 75); else engine.setShadowFocus(lerp(cam.position.x, pose.x, 0.7) + look.x * 22, 2, lerp(cam.position.z, pose.z, 0.7) + look.z * 22, 38);
});
W.__scene = {
  go, get ms() { return loadMs; }, marks, U, engine, get land() { return land; }, get env() { return env?.s; }, ocean, sky, boat, pose,
  info: () => { const i = engine.renderer.info; return { calls: i.render.calls, tris: Math.round(i.render.triangles / 1e3) / 10, programs: i.programs?.length ?? 0, tex: i.memory.textures, geo: i.memory.geometries }; },
  async leak(rs: RegionId[] = ['stacks', 'sunny'], qs: QualityLevel[] = ['low', 'mid']) { const out: unknown[] = [], i = engine.renderer.info; for (let k = 0; k < 3; k++) { for (const r of rs) { await go({ r, warm: 0.1 }); engine.render(0.03); } for (const q of qs) { engine.setQuality(q); engine.render(0.03); engine.render(0.03); } out.push([i.memory.textures, i.memory.geometries, i.programs?.length]); } return out; },
};
await go({ r: (P.get('r') ?? 'sunny') as RegionId, ...first }); void num; void clamp;
b.ready();
/** 三角账本：按名字合计当前可见网格（不含阴影与倒影那几遍），给 --eval="__tri()" 用 */
W.__tri = () => { const m = new Map<string, number>(); engine.scene.traverseVisible((o) => { const q = o as import('three').Mesh; if (!q.isMesh) return; const g = q.geometry, n = Math.min(g.drawRange.count, g.index?.count ?? g.attributes.position?.count ?? 0) / 3, k = (q as import('three').InstancedMesh).isInstancedMesh ? (q as import('three').InstancedMesh).count : (g as import('three').InstancedBufferGeometry).instanceCount ?? 1; let p: import('three').Object3D | null = o, name = ''; while (p && name.length < 24) { if (p.name) name = p.name + (name ? '/' + name : ''); p = p.parent; } m.set(name, (m.get(name) ?? 0) + n * (Number.isFinite(k) ? k : 1)); }); return [...m].sort((a, b) => b[1] - a[1]).slice(0, 16).map(([a, n]) => `${a} ${(n / 1e4).toFixed(1)}`).join(' | '); };
/** 岸线密度（ART §4「植被」）：沿每座岛的水边线走一圈，数内侧 45 米里的乔木、灌木与外侧的礁石，折成每百米；gap 是最长的一段空岸（10 米内什么都没有，港口除外） */
W.__coast = () => { const L = land!, out: string[] = []; for (const o of L.field.own) { const d = o.def; if (!L.field.owners.includes(o.id)) continue; const pt: [number, number][] = [], N = 720, H = (x: number, z: number) => L.field.heightAt(d.x + x, d.z + z);
  for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2; let q = d.r * 1.6; while (q > 6 && H(Math.cos(a) * q, Math.sin(a) * q) < 0.05) q -= 1; if (q > 6) pt.push([Math.cos(a) * q, Math.sin(a) * q]); } let len = 0; const step = pt.map((p, i) => { const q = pt[(i + 1) % pt.length]!, l = Math.min(14, Math.hypot(p[0] - q[0], p[1] - q[1])); len += l; return l; });
  const near = (x: number, z: number) => { let b = 1e9; for (let i = 0; i < pt.length; i += 2) b = Math.min(b, Math.hypot(pt[i]![0] - x, pt[i]![1] - z)); return b; }, at = (n: string) => L.group.children.find((c) => c.name === n && Math.hypot(c.position.x - d.x, c.position.z - d.z) < 1), P2: [number, number][] = []; let tree = 0, bush = 0, rock = 0;
  for (const b of (at('flora')?.userData.sites ?? []) as { spec: { kind: string }; mat: Float32Array; n: number }[]) for (let i = 0; i < b.n; i++) { const x = b.mat[i * 16 + 12]!, z = b.mat[i * 16 + 14]!, q = near(x, z); if (q > 45 || b.spec.kind === 'ground') continue; if (b.spec.kind === 'tree') tree++; else bush++; if (q < 22) P2.push([x, z]); }
  for (const j of (at('rocks')?.userData.sites ?? []) as { x: number; z: number; s: number }[]) if (near(j.x, j.z) < 16) { rock++; if (j.s > 0.8) P2.push([j.x, j.z]); }
  const pad = harborPad(d); let gap = 0, run = 0, tot = 0; for (let k = 0; k < pt.length * 2; k++) { const i = k % pt.length, p = pt[i]!, busy = P2.some(([x, z]) => Math.hypot(x - p[0], z - p[1]) < 22) || (pad && Math.hypot(p[0] + d.x - pad.x, p[1] + d.z - pad.z) < pad.pad + 12); if (busy) run = 0; else { run += step[i]!; if (k < pt.length) tot += step[i]!; } gap = Math.max(gap, Math.min(run, len)); }
  const h = len / 100; out.push(`${d.id} 岸${Math.round(len)}m 乔${(tree / h).toFixed(0)} 灌${(bush / h).toFixed(0)} 礁${(rock / h).toFixed(0)} 空${Math.round(gap)}m/${Math.round((tot / len) * 100)}%`); } return out.join(' | '); };
