// 最糟画面登记（公共的几个）。谁加了绘制谁在 tools/scenes/ 下加一个自己的文件：
//   export default [{ id: 'bank.central.worst', kind: 'bank', run: async (arg) => { … }, arg: { … }, ref: true }]
//   id    全表不重；kind 对着 tools/budget.json 里的一行（bank special street escape home）
//   run   在页面里执行：从哪都能直接走进那一刻，走完就停住（工具不再推进，只画几帧量数）。会被转成文字送进去，不能用外面的变量，要什么写进 arg
//   ref   true = 也拿来做截图对照（shots-ref）
// 随机数由工具固定，场景自己不用管。用它的：perf --check、leak、shots-ref、zh-live
/** worst：警报响了 20 秒，保安到齐、红灯全转。玩家不会死，免得画面停在被捕上 */
const bank = async ({ place, worst }) => {
  const V = __vr; V.finishHeist = V.finishEscape = () => {}; await V.debug.start({ place, tier: 1, ch: 7, gear: 'max', seed: 5 }); V.fast(4); if (!worst) return;
  V.cur.time = .05; V.fast(20, () => { const P = V.cur.player; P.inv = 1; if (P.hearts !== undefined) P.hearts = 99; });
};
/** 开到第几秒：车贴着路中间走，修好不坏 */
const road = async ({ place, secs }) => {
  const V = __vr; V.finishHeist = V.finishEscape = () => {}; await V.go('escape', { run: V.fakeRun(place, { ch: 7, gear: 'max', seed: 5, tier: 3 }) });
  V.fast(secs, () => { const c = V.cur, v = c.van; if (!v) return; v.hp = v.maxHp; const o = c.track.at(v.s); V.input.bot = { move: { x: Math.max(-1, Math.min(1, -v.x * .3 - (o.k * v.v * v.v * .2) / 11)), y: 0 } }; }); V.input.bot = null;
};
const BANKS = ['corner', 'savings', 'jewel', 'central', 'museum', 'reserve'];
export default [
  { id: 'street.town', kind: 'street', ref: true, run: async () => { await __vr.go('street', { mode: 'free' }); __vr.fast(1); } },
  ...BANKS.flatMap((place) => [{ id: `bank.${place}.calm`, kind: 'bank', ref: true, run: bank, arg: { place } }, { id: `bank.${place}.worst`, kind: 'bank', run: bank, arg: { place, worst: true } }]),
  ...BANKS.map((place) => ({ id: `road.${place}`, kind: 'escape', ref: true, run: road, arg: { place, secs: 12 } })),
];
