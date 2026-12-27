// 一场真搏鱼的定格：真模拟 + 机器人 + 真海真天。?sp=鱼种 &t=秒 定格；ev=break|jump|perfect|land|landed|snap|take|counter|crit|splash 直接找到第 n 次该事件，off 为其后几秒。
// cam=auto|split|under ship= rod= reel= line= seed= lv=机器人水平 len= gold=1 gear= r=海域 tod=时刻 wx= land=1 带岛 school=流派 warm=预热秒 tag=1 显示状态；多时刻 strip=0,0.2,0.5 由截图工具分多张 url 截。
import { bench, num, P, region } from './harness';
import { createSky } from '../src/render/sky/index';
import { createOcean } from '../src/render/ocean/index';
import { createBoat } from '../src/render/boat/index';
import { createCastView } from '../src/render/boat/cast';
import { newRide, rideWaves } from '../src/world/ride';
import type { AnglerPose, LineState } from '../src/render/api';
import { createFx } from '../src/render/fx/index';
import { createFightView, type Shot } from '../src/render/fightview';
import { bot, copyView, createFight, lerpView, makeFish, makeView, plainLoadout } from '../src/sim/fight';
import type { FightEvent, FightSetup } from '../src/sim/fight/api';
import { compileLoadout, sampleBuild } from '../src/sim/build';
import { SPECIES } from '../src/data/species';
import { SHIPS, type ShipId } from '../src/data/ids';
import type { SchoolId } from '../src/core/types';
import { Rng } from '../src/core/rng';
import { DROP_OF } from '../src/render/fx/drops';
import { sunMoon, weatherLook } from '../src/world/env';

const b = bench(), { engine, env, THREE } = b, S = (k: string, d: string) => P.get(k) ?? d, sp = SPECIES.find((s) => s.id === S('sp', 'yellowfin')) ?? SPECIES[12]!, seed = num('seed', 5);
env.time = num('tod', region.sky.lockTime ?? 9.5); const sm = sunMoon(region.id, env.time, 3), wx = P.has('wx') ? env.weather : 'clear', wl = weatherLook(wx, region); env.sunDir = sm.sun; env.moonDir = sm.moon; Object.assign(env, { cloud: wl.cloud, rain: wl.rain, snow: wl.snow, fog: wl.fog, ash: wl.ash, aurora: wl.aurora, lightning: wl.lightning, wind: num('wind', wl.wind) });
const sky = createSky(engine), ocean = createOcean(engine), ship = S('ship', 'skiff') as ShipId, boat = createBoat(engine, ship), fx = createFx(engine); engine.camera.near = 0.15;
sky.setLook(region.sky); ocean.setLook(region.sea, region.seabed.depth); boat.sea = (x, z) => ocean.heightAt(x, z); boat.setGear({ rod: S('rod', 'bamboo'), reel: S('reel', 'wood'), line: S('line', 'silk') }); boat.light = engine.points[0]; fx.setSea(ocean, region.sea); fx.setBed(region.seabed.depth);
let X0 = num('x', 0), Z0 = num('z', 0);
if (P.has('land')) { const { buildLand } = await import('../src/render/land/index'), land = await buildLand(engine, region, {}, () => {}); engine.scene.add(land.group); ocean.setShore(land.heightTex, land.bounds, land.heightAt); b.onFrame((f) => land.update(env, f)); }
else { const bed = new THREE.Mesh(new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: new THREE.Color(...region.seabed.color), roughness: 1 })); bed.position.set(X0, -region.seabed.depth, Z0); engine.scene.add(bed); }
const r = new Rng(seed), fish = makeFish(sp, r, { region: region.id, len: P.has('len') ? num('len', 1) : undefined, gold: P.has('gold'), mood: null }), gear = num('gear', fish.pow + 0.5), yaw = num('yaw', 0.5), D = 11 + Math.min(12, fish.len);
const lo = P.has('school') ? compileLoadout(sampleBuild(S('school', 'volt') as SchoolId, num('level', 40))) : plainLoadout(gear), skill = new Map([...lo.actives, ...(lo.ult ? [lo.ult] : [])].map((a) => [a.def.id, a.def.fx]));
const setup: FightSetup = { fish, loadout: lo, env, region: region.id, seed, boat: { x: X0, z: Z0, yaw }, hook: { x: X0 - Math.sin(yaw) * D, z: Z0 - Math.cos(yaw) * D, depth: 3.5 }, floor: region.seabed.depth, skipBite: P.has('skip') };
if (P.has('cast')) { // 抛竿：cast=秒 定格，pw=力度
  boat.setLure(S('lure', 'float') as 'float'); const cv = createCastView(boat, ocean, fx), ride = newRide(), W = SHIPS[ship] ?? SHIPS.skiff, a: AnglerPose = { mode: 'cast', k: 0 }, l: LineState = { on: true, end: new THREE.Vector3(), tension: 0, vib: 0 }, A = new THREE.Vector3(), H = setup.hook; let T = 0; const stop = num('cast', 0.5);
  b.onFrame((f) => { sky.update(env, f); ocean.update(env, f); rideWaves((x, z) => ocean.heightAt(x, z), X0, Z0, yaw, W.len, W.beam, f.dt, ride); const pre = 0.5; if (T < pre && T + f.dt >= pre) cv.start({ x: H.x, z: H.z, depth: H.depth, power: num('pw', 0.7) }); else if (T < pre) cv.charge(T / pre); T += f.dt; const ph = cv.update(f.dt, a, l); if (ph === 'idle') l.on = false;
    boat.update(f, { x: X0, y: ride.y, z: Z0, yaw, pitch: ride.pitch, roll: ride.roll, speed: 0, throttle: 0, steer: 0, sail: 0 }, a, l); boat.head(A); const sx = Math.sin(yaw), cz = Math.cos(yaw), k = num('side', 1.5); engine.camera.position.set(A.x + sx * 4.4 + cz * k, A.y + 0.9, A.z + cz * 4.4 - sx * k); engine.camera.lookAt(A.x - sx * 5, A.y - 0.2, A.z - cz * 5); fx.update(f); tag.textContent = `${ph} ${T.toFixed(2)}s k=${(a.k ?? 0).toFixed(2)}`; });
  const tag = document.getElementById('tag')!; engine.resize(96, 54); for (let i = 0; i < Math.round((stop + 0.5) * 60); i++) { engine.camera.aspect = innerWidth / innerHeight; engine.camera.updateProjectionMatrix(); engine.render(1 / 60); } engine.resize(innerWidth, innerHeight); sky.settle(); b.ready(); } else main();
function main() {
// 先空跑一遍找到要看的那一刻
const want = S('ev', ''), nth = num('n', 1), hit = (e: FightEvent) => want === 'drop' ? e.k === 'skill' && e.id in DROP_OF : want === 'perfect' ? e.k === 'counter' && e.grade === 'perfect' : want === 'land' ? e.k === 'landing' : want === 'snap' ? e.k === 'end' && e.outcome === 'snapped' : want === 'take' ? e.k === 'bite' && e.state === 'take' : want === 'lift' ? e.k === 'jump' : want === 'crit' ? e.k === 'dmg' && !!e.crit : e.k === want;
const pilot = () => bot(num('lv', 2), seed, { skills: P.has('school') }); let stop = Math.round(num('t', 12) * 60); const tl: string[] = [];
{ const s = createFight(setup), B = pilot(); let c = 0, found = -1; for (let i = 0; i < 60 * 260 && s.state.phase !== 'done'; i++) { s.step(B(s.state, s.ctx)); for (const e of s.drain()) { if (/counter|break$|jump|splash|landing|landed|end|stage/.test(e.k)) tl.push(`${(i / 60).toFixed(1)} ${e.k}${'grade' in e ? ':' + e.grade : ''}${'outcome' in e ? ':' + e.outcome : ''}${'move' in e ? ' ' + e.move : ''}`); if (want && hit(e) && (want !== 'lift' || s.state.phase === 'landing') && ++c === nth) found = i; } } if (found >= 0) stop = found + Math.round(num('off', 0.2) * 60); else if (want) tl.unshift('没找到 ' + want); }
(globalThis as unknown as Record<string, unknown>).__tl = tl;
const sim = createFight(setup), B = pilot(), prev = makeView(), view = makeView(), W = SHIPS[ship] ?? SHIPS.skiff, fv = createFightView({ engine, ocean, boat, fx, sky, beam: W.beam, species: (id) => SPECIES.find((s) => s.id === id)! }); fv.shot = S('cam', 'auto') as Shot; fv.shakeK = num('shake', 1);
engine.camera.position.set(X0 + Math.sin(yaw) * 12, 5, Z0 + Math.cos(yaw) * 12); engine.camera.lookAt(X0, 2, Z0);
/** inj=技能号 或 snap：定格前 off 秒往事件流里塞一条（机器人很少放绝技、也很少断线） */ const inj = S('inj', ''), injAt = stop - Math.round(num('off', 0.3) * 60); let injd = !inj;
let n = 0, acc = 0, live = false, warming = false; const step = (evs: FightEvent[]) => { copyView(prev, sim.state); sim.step(B(sim.state, sim.ctx)); evs.push(...sim.drain()); n++; };
b.onFrame((f) => {
  const real = live ? f.dt / Math.max(0.05, sim.state.timeScale) : warming ? 1 / 30 : f.dt, evs: FightEvent[] = []; if (live) { acc += Math.min(0.1, real); while (acc >= 1 / 60) { step(evs); acc -= 1 / 60; } } else if (warming) { step(evs); step(evs); } if (!injd && n >= injAt) { injd = true; evs.push(inj === 'snap' ? { k: 'end', outcome: 'snapped' } as FightEvent : { k: 'skill', id: inj, slot: 0 }); }
  lerpView(prev, sim.state, live ? acc * 60 : 1, view); sky.update(env, f); ocean.update(env, f); fv.update(f, view, evs, { real, hook: setup.hook, skillFx: (id) => skill.get(id) }); fx.lens.rain = env.rain; fx.update(f);
});
// 预热：先把模拟快进到差几秒，再用极小画面一帧帧走，航迹与粒子的历史才是真的
const warm = Math.min(Math.floor(stop / 2), Math.round(num('warm', 2.6) * 30)); { const evs: FightEvent[] = []; while (n < stop - warm * 2) step(evs); } fv.cut();
engine.resize(96, 54); const asp = innerWidth / innerHeight; warming = true; for (let i = 0; i < warm; i++) { engine.camera.aspect = asp; engine.camera.updateProjectionMatrix(); engine.render((1 / 30) * sim.state.timeScale); } warming = false; engine.resize(innerWidth, innerHeight); sky.settle();
const tag = document.getElementById('tag')!; if (P.has('tag')) { const s = sim.state; tag.textContent = `${sp.name} ${fish.len.toFixed(2)} 米 · ${(n / 60).toFixed(1)}s ${s.phase}${s.move ? ' ' + s.move.def.name + ' ' + s.move.phase : ''} · 张力 ${s.line.tension.toFixed(2)} 距 ${s.line.dist.toFixed(1)} 深 ${(-s.fish.y).toFixed(1)} ${s.fish.anim}`; }
if (!P.has('shot') || P.has('live')) live = true;
Object.assign(globalThis as object, { __sim: sim, __fv: fv, __fx: fx, __live: () => { live = true; } }); b.ready();
}
