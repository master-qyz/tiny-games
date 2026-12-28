// 吸尘器最糟的一刻：和 scenes/kit.js 同一家、同一个站位（中央银行最挤的那处），三件套里带上它，两个伙计都在。
// 正吸着、四捆钞票在半空、脚边散着一地真空砖。减 kit.none 就是它多花的，上限同别的道具：一单多 14 次绘制、4.5 万三角（高画质）。
const peak = async ({ kit }) => {
  const V = __vr; V.finishHeist = V.finishEscape = () => {}; await V.debug.start({ place: 'central', tier: 1, ch: 7, gear: 'max', kit, plan: { cells: 5 }, seed: 5 }); V.fast(4); const S = V.cur, P = S.player, X = S.grid.X(7), Z = S.grid.Z(10), M = S.mods.list.find((m) => m.id === 'kit/vacuum');
  S.time = .05; V.fast(20, () => { P.inv = 1; P.hearts = 99; }); P.pos.x = X; P.pos.z = Z; P.busy = null; P.held = null; M.x = X + .7; M.z = Z + .3; M.lesson = false; M.mark && (M.mark.visible = false);
  for (let i = 0; i < 16; i++) { const it = S.take.make('cash', { kind: 'vacuum', x: X, z: Z, how: 'vacuum' }, 'me'), a = i * 2.4, r = .7 + (i % 5) * .25; it.n = 2; it.m.vac = true; S.items.drop(it, X + Math.cos(a) * r, .1, Z + Math.sin(a) * r, 0, 0, 0, { h: S.items.make('cash', it), hold: 60, spin: 0 }); }
  P.inv = 9; V.fast(.3); P.pos.x = X; P.pos.z = Z; for (let i = 0; i < 40; i++) S.cam.update(1 / 30); for (let i = 0; i < 4; i++) M._fly(S.items.make('cash', S.take.make('cash', { kind: 'vacuum', x: X, z: Z, how: 'vacuum' }, 'me')), { x: X + 1.1, y: 1.1, z: Z - .6 }, 0, i * .05); M.on = .32; M.lump = .5; V.step(1 / 60); P.ch.root.visible = true;
};
/** 广场上的退休老虎：街全修好、小孩骑着，镜头对着它。和 scenes/street.js 里同一档的整条街比 */
const tiger = async () => {
  const V = __vr, { SOON } = await import('/src/data/ready.js'), { fresh } = await import('/src/game/fresh.js'), { plazaShot } = await import('/src/street/show/unveil.js'), d = fresh(5), had = SOON.delete('plaza:tiger'); Object.assign(d.stat, { runs: 40, wins: 36 }); d.look.gift = 2; d.story.ch = 5; d.street.tier = 3; for (const k in d.street.shops) d.street.shops[k] = 2; for (const k of ['lamp', 'chess', 'grill', 'line', 'tiger', 'bed']) d.street.plaza[k] = { at: 0, on: 9 }; Object.assign(d.special, { open: ['casino'], done: { casino: 1 }, card: 'casino', seed: 4242 << 2 });
  V.state._swap(d); await V.go('street', { mode: 'free' }); const S = V.cur; S.close(true); S.cam.to(plazaShot(S, 'tiger', 7.4, 5.6), 0); V.fast(1.2); if (had) SOON.add('plaza:tiger');
};
export default [
  { id: 'kit.vacuum', kind: 'peak', run: peak, arg: { kit: 'vacuum,mitts,score,rabbit,bear' } },
  { id: 'street.tiger', kind: 'peak', run: tiger },
];
