// 印钞厂最费的画面。写法见 base.js；run 在页面里跑，走完停在那一刻。
/** 站在机器前：变尖的那几秒，冒着烟，带子上排满砖。jam 真 = 已经卡了，纸喷了一屋子，警报响着，工头正扳道杆，保安围过来 */
const floor = async ({ jam }) => {
  const V = __vr; V.finishHeist = V.finishEscape = () => {}; await V.debug.start({ place: 'mint', ch: 8, tier: 3, gear: 'fair', seed: 5, first: false }); const S = V.cur, M = S.mods.list.find((m) => m.id === 'place/mint'), P = S.player; if (!M) return;
  const step = (n, bot = {}) => { for (let k = 0; k < n; k++) { P.inv = 9; V.input.bot = { move: { x: 0, y: 0 }, ...bot }; V.step(1 / 60); } V.input.bot = null; }; P.pos.x = M.btn.x + 0.1; P.pos.z = M.btn.z + 1.05; P.yaw = Math.PI; step(20); step(3, { action: true }); for (let i = 0; i < 2400 && M.press.warn < 3; i++) step(1); for (let i = 0; i < 6; i++) M.belt.add('brick'); step(40); if (!jam) return;
  S.ring('test'); for (let i = 0; i < 1500 && M.man.st !== 'pull'; i++) step(1); P.pos.x = M.belt.lever.x - 1.6; P.pos.z = M.belt.lever.z + 1.4; step(24);
};
export default [
  { id: 'special.mint.shrill', kind: 'special', run: floor, arg: { jam: false } },
  { id: 'special.mint.lever', kind: 'special', run: floor, arg: { jam: true } },
];
