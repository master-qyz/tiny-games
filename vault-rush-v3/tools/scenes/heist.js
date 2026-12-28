// 银行里绘制最多的站位（扫过全场每个能站的格子挑出来的）：警报后保安到齐、每间房都翻开了、没装别的插件。换了地图要重扫：把 at 换成新图上最挤的那一格
const peak = async ({ place, at }) => {
  const V = __vr; V.finishHeist = V.finishEscape = () => {}; await V.debug.start({ place, tier: 1, ch: 7, gear: 'max', seed: 5 }); V.fast(4); const S = V.cur, P = S.player, hold = () => { P.inv = 1; P.hearts = 99; };
  S.time = .05; V.fast(20, hold); for (const id in S.api.rooms?.names) S.api.rooms.open(id, 'bell'); V.fast(3, hold); P.pos.x = S.grid.X(at[0]); P.pos.z = S.grid.Z(at[1]); for (let i = 0; i < 40; i++) S.cam.update(1 / 30);
};
/** 断路追逐正忙的一刻：抱着镇店货，卷闸落了、脚印亮着、追的和守的都到了。secs = 铃响后几秒；人沿着脚印往回走 */
const chase = async ({ place, secs }) => {
  const V = __vr; V.finishHeist = V.finishEscape = () => {}; await V.debug.start({ place, tier: 1, ch: 7, gear: 'max', seed: 5, plan: { cuts: true } }); V.fast(4);
  const S = V.cur, P = S.player, C = S.mods.list.find((m) => m.id === 'chase'), T = S.level.trophy, G = S.grid, hold = () => { P.inv = 1; P.hearts = 99; }, idle = { move: { x: 0, y: 0 }, run: false, action: false, throw: false, tool: false };
  const f = G.distField(G.van.x, G.van.rear + 1.4, .62), [x, z] = [[0, -1.1], [0, 1.1], [1.1, 0], [-1.1, 0]].map(([a, b]) => [T.x + a, T.z + b]).sort((a, b) => G.dist(f, ...a) - G.dist(f, ...b))[0]; P.pos.x = x; P.pos.z = z; P.yaw = Math.atan2(T.x - x, T.z - z);
  V.fast(2, hold); V.input.bot = { ...idle, action: true }; V.fast(3, () => { hold(); return S.alarm; }); V.input.bot = idle; let i = 1;
  V.fast(secs, (_n, t) => { hold(); const r = C.route; if (t < 1 || !r.length) return; let left = 3.2 / 30; while (left > 0 && i < r.length) { const dx = r[i].x - P.pos.x, dz = r[i].z - P.pos.z, d = Math.hypot(dx, dz); if (d <= left) { i++; left -= d; } else { P.pos.x += (dx / d) * left; P.pos.z += (dz / d) * left; left = 0; } } }); V.input.bot = null;
};
const PEAK = { corner: [5, 8], savings: [9, 10], jewel: [7, 8], central: [7, 10], museum: [13, 8], reserve: [9, 10] };
export default [
  ...Object.entries(PEAK).map(([place, at]) => ({ id: `bank.${place}.peak`, kind: 'peak', run: peak, arg: { place, at } })),
  ...['savings', 'jewel', 'central', 'museum', 'reserve'].map((place) => ({ id: `bank.${place}.chase`, kind: 'peak', run: chase, arg: { place, secs: 4 } })),
];
