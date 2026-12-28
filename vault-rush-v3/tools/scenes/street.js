// 老街五档的总览和最糟的一刻。写法见 base.js：run 在页面里跑，走完停住。
// 直接搭街（Town + 灯 + 镜头 + 街坊），不走界面，所以换了界面、换了存档数都不影响量数。要开发服务器（从 /src 引源码）
/** tier 第几档；build 正在修的店（搭着脚手架）；rig 哪一套拼好了停在路边（band 演出车、rich 假富豪）；shot 看哪儿 */
const street = async ({ tier, build = [], rig = null, shot = 'over' }) => {
  const V = __vr, E = V.engine, at = (p) => import(/* @vite-ignore */ p), THREE = (await at('/src/street/kit.js')).THREE;
  const [{ Town, planOf }, { StreetLight }, { StreetCam }, { Folk }, { fresh }, { SHOP_IDS }, { makeRig }] = await Promise.all(['street/town', 'street/light', 'street/cam', 'street/people/folk', 'game/fresh', 'data/street', 'art/rigs'].map((p) => at(`/src/${p}.js`)));
  const d = fresh(0), S = d.street, lv = [[1, 0, 0, 0, 0, 0, 0, 0], [1, 1, 1, 1, 0, 0, 0, 0], [2, 3, 2, 2, 1, 1, 1, 0], [3, 3, 3, 3, 2, 2, 2, 1], [3, 3, 3, 3, 3, 3, 3, 3]][tier - 1]; d.seed = 5; S.tier = tier; S.visit = [1, 9, 25, 48, 80][tier - 1]; d.stat.runs = tier > 1 ? 9 : 0; d.story.ch = [1, 2, 4, 6, 8][tier - 1];
  SHOP_IDS.forEach((id, i) => { S.shops[id] = lv[i]; }); const all = ['lamp', 'chess', 'grill', 'line', 'lantern', 'candy', 'toycar', 'tree']; for (const id of [['lamp'], all.slice(0, 6), all, all][tier - 2] || []) S.plaza[id] = { at: 0, on: 1 }; S.build = build.map((id) => ({ k: 'shop', id, to: Math.min(3, S.shops[id] + 1), at: 0, on: 99 }));
  d.relics.home = Object.fromEntries(['pot', 'parrot', 'cannon', 'chair', 'fish', 'wax', 'jukebox', 'engine', 'piano', 'tumbler', 'dragon', 'goose'].slice(0, [0, 1, 3, 8, 12][tier - 1]).map((k) => [k, 1])); d.story.got = Object.fromEntries(['coin', 'bell', 'eye', 'plaque', 'whisker', 'paw'].slice(0, [0, 1, 3, 5, 6][tier - 1]).map((k) => [k, 1]));
  if (tier === 5) { d.story.home = 90; d.story.ended = true; } // 真金猫回来了，纸箱猫坐在台阶边
  await V.go('street', { mode: 'free' }); V.warming = true; const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, E.w / E.h, .5, 420), light = new StreetLight(E, scene), town = new Town({ engine: E, scene, light }), folk = new Folk({ low: !E.tier }), cam = new StreetCam(camera, { engine: E, tall: town.tall }); let car = null, t = 0;
  for (const _ of town.build(planOf(d))) void _; for (const _ of folk.cast(d)) void _; scene.add(folk.group); light.enter(tier); cam.frame(E.w, E.h, null, true); cam.to(shot, 0); if (rig) { car = makeRig(rig); car.root.position.set(1.8, 0, 12.1); scene.add(car.root); } await town.atlas.refont?.(4000);
  const cur = { scene, camera, town, folk, light, canPause: false, update(dt) { t += dt; town.update(dt); light.update(dt); folk.update(dt); cam.frame(E.w, E.h); cam.update(dt); car?.anim(t, true); }, exit() { car?.dispose(); folk.group.removeFromParent(); folk.dispose(); town.dispose(); light.dispose(); }, dispose() {} };
  scene.onBeforeRender = () => { light.sun.light.shadow.needsUpdate = true; }; /* 平时隔一帧才画一遍影子；量数要量贵的那一帧 */ V.ui.hud.replaceChildren(); V.ui.screen.replaceChildren(); V.cur.exit?.(); V.cur = cur; cur.update(.0001); await E.warm(scene, camera); E.shadows?.(scene); V.warming = false; V.fast(1.5); globalThis.__frame?.(2);
};
export default [
  ...[1, 2, 3, 4, 5].map((tier) => ({ id: `street.${tier}`, kind: 'street', ref: true, run: street, arg: { tier } })),
  // 三档时四家店同时搭着架子，人也多：绘制次数最多的平常日子
  { id: 'street.works', kind: 'street', run: street, arg: { tier: 3, build: ['tea', 'laundry', 'barber', 'club'] } },
  // 四档拼假富豪：八样摆设都在，蜡像坐着轮椅停在路边吐泡
  { id: 'street.rich', kind: 'street', run: street, arg: { tier: 4, rig: 'rich' } },
  // 最糟的一刻：五档、街坊全到、演出车在路边开演
  { id: 'street.worst', kind: 'street', run: street, arg: { tier: 5, rig: 'band' } },
];
