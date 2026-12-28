// 第二套老物件最忙的几刻，站位、保安、房间都和 scenes/chase.js 的 relic.none 一模一样，两个一减就是老物件多花的（上限一单多 5 次绘制）。推着转椅时镜头按引擎的规矩退远一成，车和窗多进来的两三次不算它的。
// 转椅拍甩人那一下，鱼缸拍跑着洒满一地，蜡像拍被抱住那一刻。
const peak = async ({ relic, act }) => {
  const V = __vr; V.finishHeist = V.finishEscape = () => {}; const [card, opt] = V._force({ place: 'savings', tier: 1, ch: 7, gear: 'max', seed: 5 }); opt.force.relic = { id: relic, night: 3 }; await V.startRun(card, opt); V.fast(4);
  const S = V.cur, P = S.player, X = S.grid.X(9), Z = S.grid.Z(10), hold = () => { P.inv = 1; P.hearts = 99; }, idle = { move: { x: 0, y: 0 }, run: false, action: false }, R = S.mods.list.find((m) => m.id.startsWith('relic/')), at = () => { P.pos.x = X; P.pos.z = Z; };
  S.time = .05; V.fast(20, hold); for (const id in S.api.rooms?.names) S.api.rooms.open(id, 'bell'); V.fast(3, hold); at();
  const o = R.p || R.L; if (R.p) { R.p.x = X; R.p.z = Z + 1.3; R.p.vx = R.p.vz = 0; } else S.items.place(o.h, (o.x = X + .7), .02, (o.z = Z), 0); V.input.bot = idle; V.fast(.2, () => { hold(); at(); }); S.api.relic.pick(); V.fast(.5, hold); at();
  if (act === 'spill') { V.input.bot = { ...idle, move: { x: .1, y: 0 }, run: true }; for (let i = 0; i < 12; i++) { at(); P.pos.x += Math.cos(i * 2.4) * Math.sqrt(i) * .8; P.pos.z += Math.sin(i * 2.4) * Math.sqrt(i) * .8; R._spill1(); V.fast(.1, hold); } at(); }
  // 四个保安摆成一样的站位再量：谁走到镜头里谁没走到，一个就差两万三角
  const L = S.guards.list.filter((g) => g.state !== 'gone'); while (L.length < 4) L.push(S.guards.spawn('guard', X, Z - 3, { state: 'chase' })); L.forEach((g, i) => { g.x = X - 3 + (i % 4) * 2; g.z = Z - 3 - (i >> 2); g.stun = 0; g.state = 'recover'; g.t = 0; });
  if (act === 'fling' || act === 'hug') { L[1].x = P.pos.x + .8; L[1].z = P.pos.z - .5; R.cd = 0; R.hit(L[1]); } V.fast(.1, hold); P.inv = 0; P.ch.root.visible = true;
  V.input.bot = null; V.engine.trauma = 0; /* 镜头还在抖的话，窗和车会时有时无地进画面 */ at(); for (let i = 0; i < 40; i++) S.cam.update(1 / 30);
};
export default [
  { id: 'relic.chair', kind: 'peak', run: peak, arg: { relic: 'chair', act: 'fling' } }, { id: 'relic.fish', kind: 'peak', run: peak, arg: { relic: 'fish', act: 'spill' } }, { id: 'relic.wax', kind: 'peak', run: peak, arg: { relic: 'wax', act: 'hug' } },
];
