// 口袋道具最糟的一刻：中央银行最挤的那个站位（和 scenes/heist.js 的 bank.central.peak 同一处，好相减），三件套全摆出来、伙计都在。
// 和它相减就是这套口袋多花的：定的上限是一单多 14 次绘制、4.5 万三角（高画质，含阴影和倒影）。
const peak = async ({ kit, act }) => {
  const V = __vr; V.finishHeist = V.finishEscape = () => {}; await V.debug.start({ place: 'central', tier: 1, ch: 7, gear: 'max', kit, plan: { cells: 5 }, seed: 5 }); V.fast(4); const S = V.cur, P = S.player, X = S.grid.X(7), Z = S.grid.Z(10);
  S.time = .05; V.fast(20, () => { P.inv = 1; P.hearts = 99; }); P.pos.x = X; P.pos.z = Z; P.busy = null; const tap = () => { V.input.bot = { move: { x: 0, y: 0 }, tool: true }; V.step(1 / 30); V.input.bot = null; };
  if (act === 'tramp') { tap(); V.fast(.6); }
  if (act === 'horn') { S.noise(6, '响', P.pos, 'glass'); V.fast(.3); }
  if (act === 'tower') { P.pos.x = X; P.pos.z = Z; const h = { kind: 'stack', bars: [], pend: 0, top: null, tx: 0, tz: 0, vx: 0, vz: 0, creak: 0, danger: 0 }; for (let i = 0; i < 26; i++) { const it = S.take.lock(S.take.make('gold', { kind: 'gold', x: X, z: Z, how: 'hand' }, 'me')); h.bars.push({ h: S.items.make('gold', it), it, j: 0, pop: 0 }); } P.held = h; h.live = true; S.bus.emit('tower:start'); }
  if (act === 'dyna') tap();
  P.pos.x = X; P.pos.z = Z; P.inv = 9; V.fast(.1); P.pos.x = X; P.pos.z = Z; for (let i = 0; i < 40; i++) S.cam.update(1 / 30);
};
export default [
  { id: 'kit.none', kit: '' }, { id: 'kit.net', kit: 'mitts,score,tramp,rabbit,bear', act: 'tramp' }, { id: 'kit.breath', kit: 'tray,strap,skates,bear,raccoon', act: 'tower' }, { id: 'kit.chaos', kit: 'hammer,horn,dyna,rabbit,raccoon', act: 'dyna' },
].map(({ id, ...arg }) => ({ id, kind: 'peak', run: peak, arg }));
