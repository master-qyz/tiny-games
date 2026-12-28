// 老物件和断路最忙的几刻。都在储蓄银行最挤的那个站位（和 scenes/heist.js 的 bank.savings.peak 同一处）：铃响后保安到齐、每间房都翻开、老物件正在身边使性子。
// 减去 relic.none 就是老物件多花的：定的上限是一单多 5 次绘制。relic.roof 是断路跑到半路、东西已经绑在车顶上，拿 bank.savings.chase 减。
const peak = async ({ relic, act, puddles }) => {
  const V = __vr; V.finishHeist = V.finishEscape = () => {}; const [card, opt] = V._force({ place: 'savings', tier: 1, ch: 7, gear: 'max', seed: 5 }); if (relic) opt.force.relic = { id: relic, night: 3 }; await V.startRun(card, opt); V.fast(4);
  const S = V.cur, P = S.player, X = S.grid.X(9), Z = S.grid.Z(10), hold = () => { P.inv = 1; P.hearts = 99; }, idle = { move: { x: 0, y: 0 }, run: false, action: false }, R = S.mods.list.find((m) => m.id.startsWith('relic/')), at = () => { P.pos.x = X; P.pos.z = Z; };
  S.time = .05; V.fast(20, hold); for (const id in S.api.rooms?.names) S.api.rooms.open(id, 'bell'); V.fast(3, hold); at();
  if (R) { // 摆到脚边，拿起来，让它闹
    const o = R.p || R.L; if (R.p) { R.p.x = X; R.p.z = Z + 1.3; R.p.vx = R.p.vz = 0; } else S.items.place(o.h, (o.x = X + .7), .02, (o.z = Z), 0); V.input.bot = idle; V.fast(.2, () => { hold(); at(); }); S.api.relic.pick(); V.fast(.5, hold); at();
    if (act === 'boom') { R.calm = 0; for (let i = 0; i < 3; i++) R.bump(2.4); V.fast(R.D.fuse + .1, () => { hold(); return R.empty; }); }
    if (act === 'loud') { V.input.bot = { ...idle, move: { x: .1, y: 0 }, run: true }; V.fast(.7, () => { hold(); at(); }); }
  }
  if (puddles) { const m = await import('/src/heist/puddles.js'), W = m.puddlesOf(S); for (let i = 0; i < 40; i++) W.add(X + Math.cos(i * 2.4) * Math.sqrt(i) * .9, Z + Math.sin(i * 2.4) * Math.sqrt(i) * .9, .5 + (i % 4) * .15, i & 1 ? 'water' : 'oil'); for (let i = 0; i < 20; i++) { S.t += 1 / 30; W.update(1 / 30); } }
  // 四个保安摆成一样的站位再量：谁走到镜头里谁没走到，一个就差两万三角
  const L = S.guards.list.filter((g) => g.state !== 'gone'); while (L.length < 4) L.push(S.guards.spawn('guard', X, Z - 3, { state: 'chase' })); L.forEach((g, i) => { g.x = X - 3 + (i % 4) * 2; g.z = Z - 3 - (i >> 2); g.stun = 0; g.state = 'recover'; g.t = 0; }); V.fast(.07, hold); P.inv = 0; P.ch.root.visible = true; // 受伤后那一闪一闪也会让人整个不画
  V.input.bot = null; at(); for (let i = 0; i < 40; i++) S.cam.update(1 / 30);
};
/** 抱着镇店货跑到半路：卷闸落了、脚印亮着，礼花筒绑在车顶 */
const roof = async ({ relic, secs }) => {
  const V = __vr; V.finishHeist = V.finishEscape = () => {}; const [card, opt] = V._force({ place: 'savings', tier: 1, ch: 7, gear: 'max', seed: 5, plan: { cuts: true } }); opt.force.relic = { id: relic, night: 1 }; await V.startRun(card, opt); V.fast(4);
  const S = V.cur, P = S.player, C = S.mods.list.find((m) => m.id === 'chase'), R = S.mods.list.find((m) => m.id.startsWith('relic/')), T = S.level.trophy, G = S.grid, hold = () => { P.inv = 1; P.hearts = 99; }, idle = { move: { x: 0, y: 0 }, run: false, action: false };
  P.pos.x = G.van.x; P.pos.z = G.van.rear + 2; P.yaw = Math.PI; if (R.p) { R.p.x = P.pos.x; R.p.z = P.pos.z - 1.2; R.p.yaw = Math.PI; } else S.items.place(R.L.h, (R.L.x = P.pos.x + .6), .02, (R.L.z = P.pos.z), 0); V.input.bot = idle; V.fast(.2, hold); S.api.relic.pick(); V.input.bot = { ...idle, move: { x: 0, y: 1 } }; V.fast(3, () => { hold(); return R.state === 'roof'; }); V.input.bot = idle; V.fast(1.5, hold); if (R.state !== 'roof') throw new Error('没绑上车顶');
  const f = G.distField(G.van.x, G.van.rear + 1.4, .62), [x, z] = [[0, -1.1], [0, 1.1], [1.1, 0], [-1.1, 0]].map(([a, b]) => [T.x + a, T.z + b]).sort((a, b) => G.dist(f, ...a) - G.dist(f, ...b))[0]; P.pos.x = x; P.pos.z = z; P.yaw = Math.atan2(T.x - x, T.z - z);
  V.fast(2, hold); V.input.bot = { ...idle, action: true }; V.fast(3, () => { hold(); return S.alarm; }); V.input.bot = idle; let i = 1;
  V.fast(secs, (_n, t) => { hold(); const r = C.route; if (t < 1 || !r.length) return; let left = 3.2 / 30; while (left > 0 && i < r.length) { const dx = r[i].x - P.pos.x, dz = r[i].z - P.pos.z, d = Math.hypot(dx, dz); if (d <= left) { i++; left -= d; } else { P.pos.x += (dx / d) * left; P.pos.z += (dz / d) * left; left = 0; } } }); V.input.bot = null;
};
export default [
  { id: 'relic.none', kind: 'peak', run: peak, arg: {} }, { id: 'relic.pot', kind: 'peak', run: peak, arg: { relic: 'pot', act: 'loud' } }, { id: 'relic.parrot', kind: 'peak', run: peak, arg: { relic: 'parrot', act: 'loud' } }, { id: 'relic.cannon', kind: 'peak', run: peak, arg: { relic: 'cannon', act: 'boom' } },
  { id: 'relic.puddles', kind: 'peak', run: peak, arg: { puddles: true } }, { id: 'relic.roof', kind: 'peak', run: roof, arg: { relic: 'cannon', secs: 4 } },
];
