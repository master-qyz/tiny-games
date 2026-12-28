// 大活和第一单的画面。写法见 base.js：run 在页面里跑，走完停在那一刻。每加一件大活，在 COIN 那样的表里添几行就行
/**
 * 大活现场。upto 走到哪一步：wait 猫头醒着等钥匙 · tongue 张嘴、舌头上托着那一件 · run 推着跑，后面追着一串保安（最费的一刻）· flat 躺平当盾、旁边压扁一个 · home 绑上车顶
 * 直接拨那个插件，不靠机器人，所以构建出来的包也能量
 */
const coin = async ({ upto, guards = 0 }) => {
  const V = __vr; V.finishHeist = V.finishEscape = () => {}; const seen = V.state.d.seen, was = seen.heist; seen.heist = 1; /* 大活那晚早教过了，别让第一单的牌子挡着 */ await V.debug.start({ place: 'corner', ch: 1, gear: 'fair', seed: 11, plan: { big: 'coin', jackOff: true, cuts: false } }); seen.heist = was; V.fast(3); const S = V.cur, B = S.mods.list.find((m) => m.which); if (!B?.spot) return;
  const P = S.player, q = B.spot, to = (d) => { P.pos.set(q.fx + q.dx * d, 0, q.fz + q.dz * d); P.yaw = Math.atan2(-q.dx, -q.dz); }, safe = () => { P.inv = 9; P.hearts = 99; }, step = (secs, fn = safe) => V.fast(secs, fn); to(1.5); step(1); if (upto === 'wait') return;
  B._open(); to(2.4); if (upto === 'tongue') { step(1.05); return; } for (let i = 0; i < 90 && !(B.phase === 'out' && B.st === 'roll' && B.slip <= 0); i++) step(1 / 30); step(0.5);
  P.pos.set(B.pos.x - Math.sin(B.yaw) * 0.9, 0, B.pos.z - Math.cos(B.yaw) * 0.9); B._grab(); const V0 = S.van.at, g = S.grid, tx = V0.x, tz = V0.rear + 0.6, f = g.distField(tx, tz, 0.56), at = {}, drive = () => { safe(); const o = g.steer(f, B.pos.x, B.pos.z, 0.5, at, { x: tx, z: tz }) ? at : { x: tx, z: tz }, dx = o.x - B.pos.x, dz = o.z - B.pos.z, l = Math.hypot(dx, dz) || 1; V.input.bot = { move: { x: (dx / l) * 0.8, y: (-dz / l) * 0.8 }, run: false, action: false, throw: false, tool: false }; };
  if (upto === 'home') { for (let i = 0; i < 600 && B.phase !== 'home'; i++) { drive(); if (B.tail() < 2.2 && B.v < 1.3) B.home(); V.fast(1 / 30, drive); } step(1.2); V.input.bot = null; return; }
  for (let i = 0; i < 45 && B.phase === 'move'; i++) V.fast(1 / 30, drive); for (let i = 0; i < guards; i++) { const s = Math.sin(P.yaw), c = Math.cos(P.yaw), o = S.guards.spawn('guard', P.pos.x - s * (1.7 + i * 0.7), P.pos.z - c * (1.7 + i * 0.7), { state: 'chase' }); if (o) o.state = 'chase'; }
  if (upto === 'flat') { const s = Math.sin(B.yaw), c = Math.cos(B.yaw), o = S.guards.spawn('guard', B.pos.x + s * 0.9, B.pos.z + c * 0.9, { state: 'chase' }); V.fast(0.3, drive); if (o) B._press(o); B.drop('put'); V.input.bot = null; step(0.7); return; } V.fast(0.5, drive); V.input.bot = null;
};
/** 第一单教学走到第几步的样子 */
const coach = async ({ step }) => {
  const V = __vr; V.finishHeist = V.finishEscape = () => {}; await V.debug.start({ place: 'corner', ch: 1, seed: 7, first: true }); V.fast(4); const S = V.cur, T = S.tut; if (!T?.steps) return; for (let i = 0; i < 12 && S.api.coach?.step < step; i++) { T._done?.(T.steps[T.i]); V.fast(1.2); } S.player.inv = 9; V.fast(0.6);
};
/** 回街装真货那一段，停在第几秒。直接搭街，要开发服务器 */
const install = async ({ part, at, short = false }) => {
  const V = __vr, E = V.engine, from = (p) => import(/* @vite-ignore */ `/src/${p}.js`), THREE = (await from('street/kit')).THREE;
  const [{ Town, planOf }, { StreetLight }, { StreetCam }, { Folk }, { Runner }, { rewind }, { default: make }, { fresh }, { PART_IDS }, { BIGJOBS }, { Particles }] = await Promise.all(['street/town', 'street/light', 'street/cam', 'street/people/folk', 'street/show/runner', 'street/show/arrive', 'street/show/install', 'game/fresh', 'data/street', 'data/bigjobs', 'art/fx'].map(from));
  const d = fresh(0), n = PART_IDS.indexOf(part) + 1; d.seed = 5; d.stat.runs = n * 6; d.street.visit = n * 6; d.street.shops.noodle = 1; if (n > 1) for (const id of ['tea', 'grocer', 'gallery']) d.street.shops[id] = 1; for (const id of PART_IDS.slice(0, n)) { d.story.got[id] = 1; d.story.staff.push(BIGJOBS[id].staff); } d.story.ch = n + 1; d.street.show = [{ k: 'part', id: part }];
  await V.go('street', { mode: 'free' }); V.warming = true; const live = rewind(d), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, E.w / E.h, .5, 420), light = new StreetLight(E, scene), town = new Town({ engine: E, scene, light }), folk = new Folk({ low: !E.tier }), cam = new StreetCam(camera, { engine: E, clear: town.clear }), fx = new Particles(300);
  for (const _ of town.build(planOf(live))) void _; for (const _ of folk.cast(live)) void _; scene.add(folk.group, fx.object); light.enter(live.street.tier); cam.frame(E.w, E.h, null, true); await town.atlas.refont?.(4000); const R = new Runner({ scene, camera, cam, town, light, folk, van: town.van, fx, audio: { play() {} }, live, save: () => d, ui: {} }); R.push(make({ part }));
  const cur = { scene, camera, town, folk, light, canPause: false, update(dt) { R.update(dt); town.update(dt); light.update(dt); folk.update(dt); fx.update(dt); cam.frame(E.w, E.h); cam.update(dt); }, exit() { R.dispose(); folk.group.removeFromParent(); folk.dispose(); town.dispose(); light.dispose(); }, dispose() {} };
  V.ui.hud.replaceChildren(); V.ui.screen.replaceChildren(); V.cur.exit?.(); V.cur = cur; cur.update(.0001); await E.warm(scene, camera); E.shadows?.(scene); V.warming = false; if (short) R.skip(); for (let t = 0; t < at; t += 1 / 30) { cur.update(1 / 30); await new Promise((ok) => { const m = new MessageChannel(); m.port1.onmessage = ok; m.port2.postMessage(0); }); } globalThis.__frame?.(2);
};
export default [
  { id: 'big.coin.wait', kind: 'bank', run: coin, arg: { upto: 'wait' } },
  { id: 'big.coin.tongue', kind: 'bank', run: coin, arg: { upto: 'tongue' } },
  { id: 'big.coin.run', kind: 'peak', ref: true, run: coin, arg: { upto: 'run', guards: 4 } },
  { id: 'big.coin.flat', kind: 'peak', run: coin, arg: { upto: 'flat' } },
  { id: 'big.coin.home', kind: 'bank', run: coin, arg: { upto: 'home' } },
  { id: 'big.coach', kind: 'bank', run: coach, arg: { step: 1 } },
  { id: 'big.install', kind: 'street', run: install, arg: { part: 'coin', at: 3 } },
  { id: 'big.staff', kind: 'street', run: install, arg: { part: 'coin', at: 7.6 } },
];
