// 吞金港最费的画面。写法见 base.js；run 在页面里跑，走完停在那一刻。
/** lift：第三只箱子正吊到半空，闪电最亮，警报响着，保安围过来，前两只开着门、货撒了一地　boat：站在东墙边，看得见海和漂着的旱龙船，雷雨 */
const yard = async ({ boat }) => {
  const V = __vr; V.finishHeist = V.finishEscape = () => {}; await V.debug.start({ place: 'port', ch: 8, tier: 3, gear: 'fair', seed: 5, first: false }); const S = V.cur, M = S.mods.list.find((m) => m.id === 'place/port'), P = S.player; if (!M) return; const K = M.crane;
  const step = (n) => { for (let k = 0; k < n; k++) { P.inv = 9; V.input.bot = { move: { x: 0, y: 0 } }; V.step(1 / 60); } V.input.bot = null; }, put = (x, z) => { P.pos.x = x; P.pos.z = z; }, lift = (n) => { put(M.desk.x, M.desk.z + 1.35); step(6); K.enter(); K.go(n); };
  for (const c of M.list.slice(0, 4)) M.knock(c); if (boat) { put(M.list[2].x + 3.6, M.list[2].z - 1); step(40 * 60); M.view.flash(); step(2); return; }
  for (const n of [0, 1]) { lift(n); for (let i = 0; i < 900 && (K.busy || K.pour); i++) step(1); } lift(4); step(3 * 60); if (!S.alarm) S.ring('test'); put(K.drop.x + 4.2, K.drop.z + 2.6); step(3 * 60 + 20); M.view.flash(); step(2);
};
export default [
  { id: 'special.port.lift', kind: 'special', run: yard, arg: { boat: false } },
  { id: 'special.port.boat', kind: 'special', run: yard, arg: { boat: true } },
];
