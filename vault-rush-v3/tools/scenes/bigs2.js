// 后三次大活和假金猫的画面（写法见 base.js；前三次在 big.js、bigs.js）。直接拨插件，不靠机器人，构建出来的包也能量。
/**
 * which：plaque 铜铭牌（中央）· whisker 金胡须（博物馆）· paw 右爪（储备库）。upto：out 东西刚出来 · hide 铜牌：蹲在牌子后头，巡逻凑过来念 · run 搬着跑，后面追着 guards 个保安 · wave 右爪：抬着手，地上亮圈，车上装满金条，三个保安扒着
 */
const big = async ({ which, upto, guards = 0 }) => {
  const V = __vr; V.finishHeist = V.finishEscape = () => {}; const place = { plaque: 'central', whisker: 'museum', paw: 'reserve' }[which], seen = V.state.d.seen, was = seen.heist; seen.heist = 1; await V.debug.start({ place, ch: { plaque: 5, whisker: 6, paw: 7 }[which], gear: 'fair', seed: 11, plan: { big: which, jackOff: true, cuts: false } }); seen.heist = was; V.fast(3); const S = V.cur, B = S.mods.list.find((m) => m.which); if (!B?.spot) return;
  const P = S.player, q = B.spot, bot = (o) => { V.input.bot = o && { move: { x: 0, y: 0 }, run: false, action: false, throw: false, tool: false, ...o }; }, safe = () => { P.inv = 9; P.hearts = 99; }, step = (secs, fn = safe) => V.fast(secs, fn), show = () => { bot(null); P.ch.root.visible = true; }, to = (d) => { P.pos.set(q.fx + q.dx * d, 0, q.fz + q.dz * d); P.yaw = Math.atan2(-q.dx, -q.dz); };
  to(1.5); step(1); B._open(); to(4.4); for (let i = 0; i < 200 && B.st !== { plaque: 'rack', whisker: 'lie', paw: 'cart' }[which]; i++) step(1 / 30); step(2.2); if (upto === 'out') { step(0.4); show(); return; }
  if (which === 'plaque') { while (B.left) B._undone({}); step(3.4); if (upto === 'deed') { show(); return; } B._lift(); } else if (which === 'whisker') B._lift(); else B._take(); step(0.6); B.tail = () => 50; B._dockT = () => {};
  const G = S.grid, A = S.van.at; let hall = null; for (let z = A.rear + 6; z < A.rear + 24 && !hall; z += 0.5) for (let k = 0; k < 28 && !hall; k++) { const x = A.x + (k % 2 ? 1 : -1) * k * 0.25; if (!S.areas.at(x, z) && !G.resolve({ x, y: 0, z }, 1.3) && !G.resolve({ x, y: 0, z: z + 2.4 }, 1.1) && G.los(x, z, x, z + 4, 0.4)) hall = { x, z }; } // 出生点在门外车边：往里找一块站得开、前头看得过去的地方
  hall ||= G.start; P.pos.set(hall.x, 0, hall.z); P.vx = P.vz = 0; if (which === 'paw') { B.tow.x = hall.x; B.tow.z = hall.z + 2.4; B.tow.pts.length = 0; } step(0.2);
  if (upto === 'hide') { bot({ throw: true }); const g = S.guards.spawn('guard', P.pos.x, P.pos.z + 4, { state: 'patrol', yaw: Math.PI, way: [{ x: P.pos.x, z: P.pos.z + 3 }, { x: P.pos.x, z: P.pos.z + 5 }] }); V.fast(5, () => { safe(); return B.eyes.get(g)?.st === 'read'; }); step(0.5); show(); return; }
  B.bell('gate'); if (upto === 'wave') { for (let i = 0; i < 6; i++) B._seat(S.items.drop(S.take.make('gold', { kind: 'rack', how: 'shelf' }), B.tow.x + 1, 0.1, B.tow.z, 0, 0, 0, { rest: true })); for (let i = 0; i < 3; i++) B.tow.cling(S.guards.spawn('guard', B.tow.x + i - 1, B.tow.z + 1.6)); }
  for (let i = 0; i < guards; i++) S.guards.spawn('guard', P.pos.x - 2.2 + i * 1.5, P.pos.z + 3.6 + (i % 2)); if (upto === 'wave') { B.wait = 0.01; step(0.55); show(); return; } bot({ move: { x: 0.7, y: 0.7 } }); step(0.7); show();
};
/** 假金猫：挂着钢索，卡在半路，巡逻听见了过来看 */
const fake = async ({ upto }) => {
  const V = __vr; V.finishHeist = V.finishEscape = () => {}; await V.debug.start({ place: 'museum', ch: 5, gear: 'fair', seed: 11, plan: { big: 'fakecat', jackOff: true, cuts: false } }); V.fast(3); const S = V.cur, B = S.mods.list.find((m) => m.fake), s = B?.s, P = S.player; if (!s) return; S.api.rooms?.open('B'); const safe = () => { P.inv = 9; P.hearts = 99; }, by = () => { const a = [0, 1.57, 4.71, 3.14].find((k) => !S.grid.resolve({ x: s.x + Math.sin(k) * 2.3, y: 0, z: s.z + Math.cos(k) * 2.3 }, 0.42)) ?? 0; P.pos.set(s.x + Math.sin(a) * 2.3, 0, s.z + Math.cos(a) * 2.3); P.yaw = a + Math.PI; };
  by(); V.fast(1.2, safe); if (upto === 'jam') { S.heavy.takeHook(); S.heavy.attach(s); V.fast(40, () => { safe(); by(); return s.state === 'jam'; }); V.fast(0.6, safe); } P.ch.root.visible = true;
};
export default [
  ...[['plaque', 'out', 'bank'], ['plaque', 'deed', 'bank'], ['plaque', 'hide', 'bank'], ['plaque', 'run', 'peak', 4], ['whisker', 'out', 'bank'], ['whisker', 'run', 'peak', 4], ['paw', 'out', 'bank'], ['paw', 'wave', 'peak', 3]].map(([which, upto, kind, guards]) => ({ id: `bigs2.${which}.${upto}`, kind, ref: upto === 'run' || upto === 'wave' || upto === 'hide', run: big, arg: { which, upto, guards } })),
  { id: 'bigs2.fakecat.see', kind: 'bank', run: fake, arg: { upto: 'see' } }, { id: 'bigs2.fakecat.jam', kind: 'peak', ref: true, run: fake, arg: { upto: 'jam' } },
];
