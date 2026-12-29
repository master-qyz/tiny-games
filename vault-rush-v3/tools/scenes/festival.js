// 庙会最糟的一刻：五档、全街的人都在、舞龙和扇子舞都在动、花车和旱龙船停在路边、天上同时开着五朵烟花、彩纸在飘。写法见 base.js；和 street.js 一样直接搭街，不走界面。
// 换画质看平板档：node tools/perf.mjs --only=fest --q=mid（人、龙身、花瓣都照 data/tune/street.js 的 FAIR 自动减）
/** secs 放到第几秒；shot 看哪儿（festival.js 的 VIEW） */
const fest = async ({ secs, shot }) => {
  const V = __vr, E = V.engine, at = (p) => import(/* @vite-ignore */ p), THREE = (await at('/src/street/kit.js')).THREE;
  const [{ Town, planOf }, { StreetLight }, { StreetCam }, { Folk }, { fresh }, { Particles }, F, { ended }] = await Promise.all(['/src/street/town.js', '/src/street/light.js', '/src/street/cam.js', '/src/street/people/folk.js', '/src/game/fresh.js', '/src/art/fx.js', '/src/street/show/festival.js', '/tools/pages/lamps.js'].map(at));
  const d = ended(10)(fresh(5)); for (const id of ['lamp', 'chess', 'grill', 'line', 'lantern', 'candy', 'toycar', 'tree']) d.street.plaza[id] = { at: 0, on: 1 }; d.story.staff = ['teller', 'guard', 'sales', 'clerk', 'guide', 'smith'];
  await V.go('street', { mode: 'free' }); V.warming = true; const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, E.w / E.h, .5, 420), light = new StreetLight(E, scene), town = new Town({ engine: E, scene, light }), folk = new Folk({ low: !E.tier }), cam = new StreetCam(camera, { engine: E, tall: town.tall }), fx = new Particles(300); scene.add(folk.group, fx.object);
  for (const _ of town.build(planOf(d))) void _; for (const _ of folk.cast(d, { max: F.headcount(E.tier) })) void _; light.enter(5); cam.frame(E.w, E.h, null, true); await town.atlas.refont?.(4000);
  const S = { engine: E, street: scene, town, light, folk, cam, fx, live: d, audio: null }, fair = new F.Festival(S); for (const _ of fair.build()) void _;
  const cur = { scene, camera, town, folk, light, canPause: false, update(dt) { fair.update(dt); town.update(dt); light.update(dt); folk.update(dt); fx.update(dt); cam.frame(E.w, E.h); cam.update(dt); }, exit() { fair.stop(); folk.group.removeFromParent(); folk.dispose(); town.dispose(); light.dispose(); }, dispose() {} };
  scene.onBeforeRender = () => { light.sun.light.shadow.needsUpdate = true; }; V.ui.hud.replaceChildren(); V.ui.screen.replaceChildren(); V.cur.exit?.(); V.cur = cur; cur.update(.0001); await E.warm(scene, camera); E.shadows?.(scene); V.warming = false;
  fair.start({ list: F.PLAN.loop }); V.fast(secs - .75); fair.auto = false; cam.to(F.VIEW[shot], 0); for (let i = 0; i < 5; i++) fair.boom(i); V.fast(.75); globalThis.__frame?.(2);
};
export default [
  { id: 'fest.worst', kind: 'street', ref: true, run: fest, arg: { secs: 35, shot: 'wide' } },
  { id: 'fest.road', kind: 'street', run: fest, arg: { secs: 16, shot: 'road' } },
  { id: 'fest.dragon', kind: 'street', run: fest, arg: { secs: 5, shot: 'dragon' } },
];
