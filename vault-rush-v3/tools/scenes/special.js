// 特殊地点最费的画面。写法见 base.js；run 在页面里跑，走完停在那一刻。
/** 赌场大厅正中：八只都在，一只在吐六倍（币最多），地上再摊一地币，背着满包 */
const casino = async ({ night, at, coins }) => {
  const V = __vr; V.finishHeist = V.finishEscape = () => {}; await V.debug.start({ place: 'casino', ch: 6, tier: 3, gear: 'fair', seed: 5, night, first: false }); const S = V.cur, C = S.mods.list.find((m) => m.id === 'place/casino'), P = S.player;
  P.pos.x = at[0]; P.pos.z = at[1]; P.inv = 0; S.time = 400; V.fast(3); if (!C) return; // 先走近，灯都停稳
  for (const q of C.list) q.see(); const q = C.list[3], it = () => S.take.make('cash', { kind: 'cash', room: null, x: 0, z: 0 }); for (let k = 0; k < 24; k++) P.stow(it()); P.pos.x = q.fx; P.pos.z = q.fz + 0.4; P.yaw = q.a + Math.PI;
  for (let k = 0; k < coins; k += 48) C.coins.spit(-1 + (k / 48) * 0.6, 1.2, 1.5, (k / 48) * 1.1, 48, 24864, 0.1); P.inv = 9; V.fast(1.5); P.inv = 0; C.list[3].eat(3, 900); C.list[3].chew(); V.fast(0.9);
};
export default [
  { id: 'special.casino.hall', kind: 'special', run: casino, arg: { night: 'gen', at: [0, 1.6], coins: 240 } },
  { id: 'special.casino.door', kind: 'special', run: casino, arg: { night: 'tight', at: [0, -5], coins: 0 } },
];
