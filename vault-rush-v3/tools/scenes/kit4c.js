// 后四派最糟的一刻：和 scenes/kit.js 同一家（中央银行）同一个站位，三件套全摆出来、伙计都在。
// 减谁：kit.heavy 减 kit.base（一样两个伙计、一样抱着镇店货：响铃以后锁门全弹开、保安换了站位，这些不是口袋花的），其余减 kit.none。
// 上限同前三派：一单多 14 次绘制、4.5 万三角（高画质，含阴影和倒影）。小跑车把车换掉了，比的是整辆。
const peak = async ({ kit, act }) => {
  const V = __vr; V.finishHeist = V.finishEscape = () => {}; await V.debug.start({ place: 'central', tier: 1, ch: 7, gear: 'max', kit, plan: { cells: 5 }, seed: 5 }); V.fast(4); const S = V.cur, P = S.player, X = S.grid.X(7), Z = S.grid.Z(10);
  S.time = .05; V.fast(20, () => { P.inv = 1; P.hearts = 99; }); P.pos.x = X; P.pos.z = Z; P.busy = null; const key = (k) => { V.input.bot = { move: { x: 0, y: 0 }, [k]: true }; V.step(1 / 30); V.input.bot = null; };
  if (act === 'cape') { key('tool'); V.fast(.2); } // 红布正抖开
  if (act === 'cart') { const it = S.take.lock(S.take.make('trophy', { kind: 'trophy', x: X, z: Z, how: 'hand' }, 'me')), h = S.items.make('trophy', it); S.carry.hug(it, h.mesh); V.fast(.2); key('action'); V.fast(.6); } // 镇店货搁在推车上
  if (act === 'hold') { const it = S.take.lock(S.take.make('trophy', { kind: 'trophy', x: X, z: Z, how: 'hand' }, 'me')), h = S.items.make('trophy', it); S.carry.hug(it, h.mesh); V.fast(.8); } // 什么都没带，抱着镇店货走
  if (act === 'art') { const it = S.take.lock(S.take.make('painting', { kind: 'art', x: X, z: Z, how: 'hand' }, 'me')), h = S.items.make('painting', it); S.carry.hug(it, h.mesh); V.fast(.2); } // 抱着画，三圈金光都亮着
  P.pos.x = X; P.pos.z = Z; P.inv = 9; V.fast(.1); if (!P.held?.drive) { P.pos.x = X; P.pos.z = Z; } for (let i = 0; i < 40; i++) S.cam.update(1 / 30); P.ch.root.visible = true; // 无敌时人在闪，量的那一帧必须看得见
};
export default [
  { id: 'kit.base', kit: 'rabbit,bear', act: 'hold' }, { id: 'kit.risk', kit: 'cape,ticker,hoodie,rabbit,bear', act: 'cape' }, { id: 'kit.hush', kit: 'paws,steth,uniform,rabbit,bear' }, { id: 'kit.fine', kit: 'loupe,roadster,rabbit,bear', act: 'art' }, { id: 'kit.heavy', kit: 'jack,trailer,rabbit,bear', act: 'cart' }, { id: 'kit.twin', kit: 'twin,trailer,rabbit,bear' },
].map(({ id, ...arg }) => ({ id, kind: 'peak', run: peak, arg }));
