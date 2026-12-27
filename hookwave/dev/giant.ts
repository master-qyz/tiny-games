// 天物开发页（甲乙两组共用）。真模拟 + 机器人 + 真海真天 + 天物视图。
// ?id=mossback &phase=1..3 &t=该段开场后几秒（不是时刻；时刻用 tod=）&part=0.. 直接推进到第几个部位 &rel=0..1.6 直接到放手进度
// &mv=招式id &mt=招式开始后几秒（负数为前兆里） &ev=事件名 &off=事件后几秒 &n=第几次；ship= gear= seed= lv= wx= land=1 带真岛 free=1 用搏鱼镜头 tag=1 显示状态 god=0 会掉血
// 八位 Headliner 也走这里（id=gulliver…）：登场一跃从第一帧开始，warm= 就是跃到第几秒；hop=0.3 把鱼摆在船前半空（hy hp hr 朝向）看行头
// cx cy cz lx ly lz（相对船、随 viewYaw 转）覆盖机位；warm=预热秒。live=1 或不带 shot 时实时跑。
import { bench, num, P, region as region0 } from './harness';
import { createSky } from '../src/render/sky/index';
import { createOcean } from '../src/render/ocean/index';
import { createBoat } from '../src/render/boat/index';
import { createFx } from '../src/render/fx/index';
import { createFish } from '../src/render/fish/index';
import { createFightView } from '../src/render/fightview';
import { createGiantView } from '../src/render/giants/index';
import { createHeadliner, HEADLINERS } from '../src/render/giants/headliner';
import { giantModule } from '../src/sim/giants/index';
import { bot, copyView, createFight, lerpView, makeFish, makeView, plainLoadout } from '../src/sim/fight';
import type { FightEvent, FightSetup } from '../src/sim/fight/api';
import type { LandApi } from '../src/render/api';
import { SPECIES_MAP } from '../src/data/species';
import { REGIONS } from '../src/data/regions';
import { SHIPS, type ShipId } from '../src/data/ids';
import { Rng } from '../src/core/rng';
import { sunMoon, weatherLook } from '../src/world/env';
import type { MoveId } from '../src/core/types';
import { isNamed } from '../src/data/named/index';
import { namedModule } from '../src/sim/named/index';
import { createNamedView } from '../src/render/named';

const S = (k: string, d: string) => P.get(k) ?? d, id = S('id', 'mossback'), sp = SPECIES_MAP.get(id)!, region = P.has('r') ? region0 : REGIONS[sp.regions[0]!], b = bench(), { engine, env, THREE } = b, seed = num('seed', 3);
env.region = region.id; env.time = num('tod', region.sky.lockTime ?? 9.5); const sm = sunMoon(region.id, env.time, num('day', 3)), wx = P.has('wx') ? env.weather : (({ voltage: 'storm', ember: 'ash', rustwater: 'mist', stacks: 'mist' } as Record<string, typeof env.weather>)[region.id] ?? 'clear'), wl = weatherLook(wx, region);
env.weather = env.next = wx; env.sunDir = sm.sun; env.moonDir = sm.moon; Object.assign(env, { cloud: wl.cloud, rain: wl.rain, snow: wl.snow, fog: num('fog', wl.fog), ash: wl.ash, aurora: wl.aurora, lightning: num('lightning', 0), wind: num('wind', wl.wind), windDir: num('wd', 0.6), slot: env.time < 5 || env.time >= 20 ? 'night' : env.time < 8 ? 'dawn' : env.time < 17 ? 'day' : 'dusk' });
const sky = createSky(engine), ocean = createOcean(engine), ship = S('ship', 'roadie') as ShipId, boat = createBoat(engine, ship), fx = createFx(engine); engine.camera.near = 0.3;
sky.setLook(region.sky); ocean.setLook(region.sea, region.seabed.depth); boat.sea = (x, z) => ocean.heightAt(x, z); boat.setGear({ rod: 'bamboo', reel: 'wood', line: 'silk' }); boat.light = engine.points[0]; fx.setSea(ocean, region.sea); fx.setBed(region.seabed.depth);
const ZONE: Record<string, [number, number]> = { mossback: [-680, -380], caldera: [420, -1320], lighthouse: [300, -1020], longwave: [900, -1000] }, [X0, Z0] = P.has('land') ? (ZONE[id] ?? [num('x', 0), num('z', 0)]) : [num('x', 0), num('z', 0)], D = 22, yaw = num('yaw', id === 'mossback' ? Math.atan2(220, 40) : 0.5);
let land = { group: new THREE.Group(), harbors: [], heightAt: () => -region.seabed.depth, colliders: () => [], collide: () => null, update() {}, setFlags() {}, dispose() {} } as unknown as LandApi;
if (P.has('land')) { const { buildLand } = await import('../src/render/land/index'); land = await buildLand(engine, region, { ['giant_' + id]: 1 }, () => {}); engine.scene.add(land.group); ocean.setShore(land.heightTex, land.bounds, land.heightAt); b.onFrame((f) => land.update(env, f)); }
const nm = isNamed(id), hl = nm || HEADLINERS.includes(id), fish = makeFish(sp, new Rng(seed), { region: region.id, big: false, gold: false, mood: null }), phase = num('phase', 1), setup = (): FightSetup => ({ fish, loadout: plainLoadout(num('gear', fish.pow + 0.5)), env, region: region.id, seed, boat: { x: X0, z: Z0, yaw }, hook: { x: X0 - Math.sin(yaw) * D, z: Z0 - Math.cos(yaw) * D, depth: 3 }, floor: region.seabed.depth, skipBite: true, resume: hl ? undefined : { phase }, modules: nm ? [namedModule(id)!].filter(Boolean) : hl ? [] : [giantModule(id)!] });
const sim = createFight(setup()), B = bot(num('lv', 2), seed, { skills: false }), prev = makeView(), view = makeView(), tl: string[] = []; let n = 0;
const step = (evs: FightEvent[]) => { copyView(prev, sim.state); if (P.get('god') !== '0') sim.state.line.hp = sim.state.line.max; sim.step(B(sim.state, sim.ctx)); const e = sim.drain(); for (const x of e) if (x.k === 'giant') tl.push(`${(n / 60).toFixed(1)} ${x.what}${x.v !== undefined ? ' ' + x.v.toFixed(2) : ''}`); evs.push(...e); n++; };
// ── 快进到想看的那一刻：先空跑找到步数，再从头重放到差几秒，最后带画面预热 ──
const G = () => sim.state.giant!, drainTo = (f: () => boolean, max = 60 * 40) => { let i = 0; while (!f() && i++ < max && sim.state.phase !== 'done') step([]); };
const part = num('part', 0); for (let i = 0; i < part; i++) { drainTo(() => sim.state.giant!.d.busy! <= 0); const on = Object.keys(G().parts).findIndex((k) => G().parts[k]!.on); if (on >= part) break; sim.state.fish.stamina = 0; drainTo(() => Object.keys(G().parts).findIndex((k) => G().parts[k]!.on) > on, 120); }
if (P.has('mv')) { const mv = S('mv', 'tow') as MoveId; drainTo(() => sim.state.move?.id === mv); const mt = num('mt', 0.5); drainTo(() => { const m = sim.state.move; return !m || m.id !== mv || (mt < 0 ? m.phase === 'tell' && m.t >= m.tell + mt : m.phase !== 'tell' && m.t >= mt); }); }
if (P.has('ev')) { let c = 0; const w = S('ev', ''); drainTo(() => { for (; c < num('n', 1); ) { const k = tl.filter((x) => x.split(' ')[1] === w).length; if (k <= c) return false; c = k; } return true; }, 60 * 120); const s0 = n; drainTo(() => n - s0 >= num('off', 0) * 60); }
if (P.has('rel')) { let w = 0; drainTo(() => { if (G().d.release! > 0) return true; if (G().d.busy! <= 0 && ++w > 60 * 16) { sim.state.fish.stamina = 0; w = 0; } return false; }, 60 * 200); drainTo(() => G().d.release! >= num('rel', 0.5)); }
const stop = Math.round(num('t', P.has('mv') || P.has('ev') || P.has('rel') || part ? 0 : 6) * 60), warm = Math.min(Math.floor(stop / 2), Math.round(num('warm', 2) * 30)), n0 = n; while (n - n0 < stop - warm * 2) step([]);
const W = SHIPS[ship] ?? SHIPS.roadie, dress = createHeadliner((P.has('dlx') ? 'yx_' : '') + id, { engine, ocean, fx }), hop = num('hop', 0), giant = hl ? null : createGiantView(id, { engine, ocean, sky, land, fx, region, createFish }), fv = createFightView({ engine, ocean, boat, fx, sky, beam: W.beam, species: (k) => SPECIES_MAP.get(k)!, giant: !!giant }), cam = engine.camera, pos = new THREE.Vector3(), look = new THREE.Vector3();
const marks = nm ? createNamedView({ engine, ocean, fx, createFish, species: (k) => SPECIES_MAP.get(k)! }) : null; if (hop) dress?.enter(false); let acc = 0, live = false, warming = false; const over = P.has('cx') || P.has('cy') || P.has('cz');
b.onFrame((f) => {
  const real = live ? f.dt / Math.max(0.05, sim.state.timeScale) : warming ? 1 / 30 : f.dt, evs: FightEvent[] = []; if (live) { acc += Math.min(0.1, real); while (acc >= 1 / 60) { step(evs); acc -= 1 / 60; } } else if (warming) { step(evs); step(evs); }
  lerpView(prev, sim.state, live ? acc * 60 : 1, view); giant?.update(f, view); sky.update(env, f); ocean.update(env, f); const h = P.has('free') ? undefined : dress ? (dress.cam.w > 0 ? dress.cam : undefined) : giant?.cam; fv.drive = h ? 1 - h.w : 1; fv.update(f, view, evs, { real, hook: { x: view.fish.x, z: view.fish.z, depth: 3 } }); if (hop && fv.fish) { const O = fv.fish.object, L = fv.fish.length, y = view.viewYaw; O.position.set(view.boat.x - Math.sin(y) * (L * 1.1 + 10), L * hop, view.boat.z - Math.cos(y) * (L * 1.1 + 10)); O.rotation.set(num('hp', 0.3), y + num('hy', 1.2), num('hr', -0.2), 'YXZ'); } dress?.update(f, view, fv.fish); marks?.update(f, view);
  if (h) { cam.position.lerp(h.pos, h.w); look.copy(h.look); cam.lookAt(look); cam.fov = h.fov ?? cam.fov; cam.updateProjectionMatrix(); if (h.shake) { cam.position.x += Math.sin(f.t * 37) * h.shake * 0.12; cam.position.y += Math.sin(f.t * 43) * h.shake * 0.12; } }
  const mark = P.get('at') ? engine.scene.getObjectByName(P.get('at')!) as InstanceType<typeof THREE.Mesh> | undefined : undefined; if (mark) { mark.geometry.computeBoundingSphere(); mark.updateWorldMatrix(true, false); pos.copy(mark.geometry.boundingSphere!.center).applyMatrix4(mark.matrixWorld); cam.position.set(pos.x + num('cx', 0), pos.y + num('cy', 10), pos.z + num('cz', 60)); cam.lookAt(pos); cam.fov = num('fov', 50); cam.updateProjectionMatrix(); } // at=网格名：镜头以它为心，cx cy cz 是离它多远
  if (over && !mark) { const y = view.viewYaw, c = Math.cos(y), s = Math.sin(y), put = (o: InstanceType<typeof THREE.Vector3>, x: number, yy: number, z: number) => o.set(view.boat.x + x * c + z * s, yy, view.boat.z - x * s + z * c); put(cam.position, num('cx', 0), num('cy', 20), num('cz', 60)); put(pos, num('lx', 0), num('ly', 10), num('lz', -40)); cam.lookAt(pos); cam.fov = num('fov', 50); cam.updateProjectionMatrix(); }
  fx.lens.rain = env.rain; fx.update(f);
});
// 预热用极小画面一帧帧走，航迹、水雾、平滑量的历史才是真的
engine.resize(96, 54); const asp = innerWidth / innerHeight; warming = true; for (let i = 0; i < Math.max(2, warm); i++) { cam.aspect = asp; cam.updateProjectionMatrix(); engine.render(1 / 30); } warming = false; engine.resize(innerWidth, innerHeight); sky.settle();
const tag = document.getElementById('tag')!, label = () => { const s = sim.state, q = s.giant; tag.textContent = `${sp.name} ${fish.len.toFixed(0)} 米 · 第 ${q?.phase} 段 ${(n / 60).toFixed(1)}s ${s.phase}${s.move ? ' ' + s.move.def.name + ' ' + s.move.phase : ''} · 张力 ${s.line.tension.toFixed(2)} 距 ${s.line.dist.toFixed(0)}${q?.say ? ' · ' + q.say : ''}\n${Object.entries(q?.parts ?? {}).map(([k, p]) => k + (p.on ? '*' : '') + ' ' + ((p.hp / p.max) * 100).toFixed(0)).join('  ')}\n${Object.entries(q?.d ?? {}).filter(([k]) => !/^b[xyz]$/.test(k)).map(([k, v]) => k + ' ' + v.toFixed(2)).join('  ')}`; };
if (P.has('tag')) { label(); b.onFrame(label); } if (!P.has('shot') || P.has('live')) live = true;
Object.assign(globalThis as object, { __sim: sim, __fv: fv, __tl: tl, __giant: giant, __live: () => { live = true; } }); b.ready();
