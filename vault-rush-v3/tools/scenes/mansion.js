// 豪宅最费的画面。写法见 base.js；run 在页面里跑，走完停在那一刻。
/** 主卧：翻开的屋子、大床、开到第 n 层的套娃柜（壳都摊在外面）。woke 真 = 他已经醒了，警报响着，两只拖鞋在天上飞，第一拨保安进了屋 */
const bed = async ({ n, woke }) => {
  const V = __vr; V.finishHeist = V.finishEscape = () => {}; await V.debug.start({ place: 'mansion', ch: 6, tier: 3, gear: 'fair', seed: 5, first: false }); const S = V.cur, M = S.mods.list.find((m) => m.id === 'place/mansion'), P = S.player; if (!M) return;
  for (const id of ['bed', 'closet', 'cellar']) S.api.rooms?.open?.(id); P.inv = 1e9; P.pos.x = M.doll.x - 1.62; P.pos.z = M.doll.z; P.yaw = Math.PI / 2; V.fast(1); for (let i = 0; i < n; i++) { M.doll.go('open'); M.view.show(i + 1); V.fast(0.7); } if (!woke) { V.fast(0.6); return; }
  M.wake('slip'); V.fast(6); M.boss.left = 2; P.pos.x = M.doll.x - 3; V.fast(1.4); // 站远一点，逼他扔拖鞋
};
/** 走廊正中：管家端着烛台走过来，主卧门缝漏着光，两边的门都开着 */
const hall = async () => { const V = __vr; V.finishHeist = V.finishEscape = () => {}; await V.debug.start({ place: 'mansion', ch: 6, tier: 3, gear: 'fair', seed: 5, first: false }); const S = V.cur, M = S.mods.list.find((m) => m.id === 'place/mansion'), P = S.player; if (!M) return; for (const id of ['study', 'dining', 'bed']) S.api.rooms?.open?.(id); P.inv = 1e9; P.pos.x = M.door.x - 1; P.pos.z = M.door.z - 3; V.fast(2.5); };
export default [
  { id: 'special.mansion.bed', kind: 'special', run: bed, arg: { n: 4, woke: false } },
  { id: 'special.mansion.woke', kind: 'special', run: bed, arg: { n: 3, woke: true } },
  { id: 'special.mansion.hall', kind: 'special', run: hall },
];
