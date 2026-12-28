// 银行里绘制最多的站位（扫过全场每个能站的格子挑出来的）：警报后保安到齐、没装插件。换了新地图要重扫：把 at 换成新图上最挤的那间
const peak = async ({ place, at }) => {
  const V = __vr; V.finishHeist = V.finishEscape = () => {}; await V.debug.start({ place, tier: 1, ch: 7, gear: 'max', seed: 5 }); V.fast(4); const S = V.cur, P = S.player;
  S.time = .05; V.fast(20, () => { P.inv = 1; P.hearts = 99; }); P.pos.x = S.grid.X(at[0]); P.pos.z = S.grid.Z(at[1]); for (let i = 0; i < 40; i++) S.cam.update(1 / 30);
};
export default [['central', [7, 10]], ['museum', [13, 8]], ['reserve', [15, 10]]].map(([place, at]) => ({ id: `bank.${place}.peak`, kind: 'peak', run: peak, arg: { place, at } }));
