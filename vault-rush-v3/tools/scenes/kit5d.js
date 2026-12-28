// 人派和夜总会最糟的一刻。
//   kit.crew  和 scenes/kit4c.js 同一家同一个站位：哨子刚吹响，白圈正传出去，三个伙计都系着绿头带往这边跑。减 kit.base（一样两个伙计）；一单道具的上限多 14 次绘制、4.5 万三角
//   road.crew 车窗探出两个半身，后面有警车，刚扔出去一只拖鞋；road.driver 是车神在驾驶座。都减 road.alone：同一段路、同一辆贴上来的警车，只是没亮“一条心”
//   street.club 四档街：夜总会三级、茶桌、扇子舞音响都在，红毯上有人跳。和 street.4 比
const peak = async ({ kit }) => {
  const V = __vr; V.finishHeist = V.finishEscape = () => {}; await V.debug.start({ place: 'central', tier: 1, ch: 7, gear: 'max', kit, plan: { cells: 5 }, seed: 5 }); V.fast(4); const S = V.cur, P = S.player, X = S.grid.X(7), Z = S.grid.Z(10), key = (k) => { V.input.bot = { move: { x: 0, y: 0 }, [k]: true }; V.step(1 / 30); V.input.bot = null; };
  S.time = .05; V.fast(20, () => { P.inv = 1; P.hearts = 99; }); P.pos.x = X; P.pos.z = Z; P.busy = null; key('tool'); V.fast(.25); for (const [i, w] of S.crew.list.entries()) { w.x = X - 1.6 + i * 1.5; w.z = Z + 1.6; } P.pos.x = X; P.pos.z = Z; P.inv = 9; V.fast(.1); P.pos.x = X; P.pos.z = Z; for (let i = 0; i < 40; i++) S.cam.update(1 / 30); P.ch.root.visible = true;
};
const road = async ({ kit, secs }) => {
  const V = __vr; V.finishHeist = V.finishEscape = () => {}; await V.go('escape', { run: V.fakeRun('central', { ch: 7, gear: 'max', seed: 5, tier: 3, kit, plan: { cells: 5 } }) }); const steer = () => { const c = V.cur, v = c.van; v.hp = v.maxHp; const o = c.track.at(v.s); V.input.bot = { move: { x: Math.max(-1, Math.min(1, -v.x * .3 - (o.k * v.v * v.v * .2) / 11)), y: 0 } }; };
  V.fast(secs, steer); const m = V.cur.mods.list.find((q) => q.id === 'road/united'), n = m?.n.thrown; V.fast(m ? 12 : 4, () => { steer(); const p = V.cur.police.list.find((q) => q.mode !== 'wreck'); if (p) { p.s = V.cur.van.s - 12; p.x = V.cur.van.x; } return !!m && m.n.thrown > n; }); V.fast(.25, steer); V.input.bot = null;
};
const street = async ({ shot, lv = 3, tier = 4, build = [], visit = 48, at: spots = 0, bare = false }) => { // 直接搭街，写法同 scenes/street.js
  const V = __vr, E = V.engine, at = (p) => import(/* @vite-ignore */ p), THREE = (await at('/src/street/kit.js')).THREE;
  const [{ Town, planOf }, { StreetLight }, { StreetCam }, { Folk }, { fresh }] = await Promise.all(['street/town', 'street/light', 'street/cam', 'street/people/folk', 'game/fresh'].map((p) => at(`/src/${p}.js`)));
  const d = fresh(0), S = d.street; d.seed = 5; S.tier = tier; S.visit = visit; d.stat.runs = 60; d.story.ch = 6; d.story.staff = ['clerk', 'guide', 'smith', 'sales', 'guard', 'teller']; Object.assign(S.shops, { garage: 3, noodle: 3, tea: 3, grocer: 3, barber: 2, laundry: 2, gallery: 2, club: lv }); S.build = build.map((id) => ({ k: 'shop', id, to: lv + 1, at: 0, on: 99 }));
  for (const id of bare ? ['teatable', 'dance'] : ['lamp', 'chess', 'grill', 'line', 'lantern', 'candy', 'toycar', 'tree', 'teatable', 'dance']) S.plaza[id] = { at: spots, on: 1 }; d.relics.home = Object.fromEntries(['pot', 'parrot', 'cannon', 'jukebox'].map((k) => [k, 1])); d.story.got = { coin: 1, bell: 1, eye: 1, plaque: 1 };
  await V.go('street', { mode: 'free' }); V.warming = true; const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, E.w / E.h, .5, 420), light = new StreetLight(E, scene), town = new Town({ engine: E, scene, light }), folk = new Folk({ low: !E.tier }), cam = new StreetCam(camera, { engine: E, tall: town.tall });
  for (const _ of town.build(planOf(d))) void _; for (const _ of folk.cast(d)) void _; scene.add(folk.group); light.enter(tier); cam.frame(E.w, E.h, null, true); cam.to(shot, 0); await town.atlas.refont?.(4000);
  const cur = { scene, camera, town, folk, light, cam, free: false, canPause: false, update(dt) { town.update(dt); light.update(dt); folk.update(dt); if (this.free) return; cam.frame(E.w, E.h); cam.update(dt); }, exit() { folk.group.removeFromParent(); folk.dispose(); town.dispose(); light.dispose(); }, dispose() {} };
  scene.onBeforeRender = () => { light.sun.light.shadow.needsUpdate = true; }; V.ui.hud.replaceChildren(); V.ui.screen.replaceChildren(); V.cur.exit?.(); V.cur = cur; cur.update(.0001); await E.warm(scene, camera); E.shadows?.(scene); V.warming = false; V.fast(1.5); globalThis.__frame?.(2);
};
export default [
  { id: 'kit.crew', kind: 'peak', run: peak, arg: { kit: 'whistle,rabbit,bear,raccoon' } },
  { id: 'road.alone', kind: 'escape', run: road, arg: { kit: 'bear', secs: 14 } }, { id: 'road.crew', kind: 'escape', run: road, arg: { kit: 'bear,raccoon,hacker', secs: 14 } }, { id: 'road.driver', kind: 'escape', run: road, arg: { kit: 'bear,raccoon,driver', secs: 14 } },
  { id: 'street.club', kind: 'street', run: street, arg: { shot: 'club' } }, { id: 'street.tea', kind: 'street', run: street, arg: { shot: 'over' } },
];
