// 第二幕和全街演习最费的画面。写法见 base.js；run 在页面里跑，走完停在那一刻。
//   special.zero.block 拖到配重间，扒着人；special.zero.lobby 大堂：巡逻四个、街坊都在推车；special.zero.van 拖车边上：全到齐了正往上绞；special.zero.drill 演习有人推的那一段
const act2 = async ({ at, friends, fails = 0, drill }) => {
  const V = __vr; V.finishHeist = V.finishEscape = () => {}; await import('/tools/bots/core.js'); await import('/tools/bots/zero2.js'); const f = V.state.d.story.finale; f.friends = Object.fromEntries((friends || []).map((k) => [k, true])); f.fails[1] = fails; await V.debug.start({ place: 'zero', seed: 37, plan: drill ? { mini: 'mini3' } : { act: 2 }, ch: 7, kit: '' });
  const S = V.cur, H = globalThis.__zero2.haul(), on = { block: () => H.room(H.tow.z) === 1 && H.tow.grips.length > 0, lobby: () => H.room(H.tow.z) === 3 && H.men.length > 5 && H.men.every((q) => q.on), van: () => H.prog > 0.6, drill: () => H.men.length === 2 && H.men.every((q) => q.on) && H.tow.sp > 2 }[at];
  globalThis.__bots.run({ skill: 'normal', seed: 1, leave: 'never', only: ['zero2'], max: 200, each: () => { S.player.hearts = Math.max(S.player.hearts, 3); return on(); } }); V.input.bot = null;
};
const ALL = ['three', 'block', 'twin', 'march'];
export default [
  { id: 'special.zero.block', kind: 'special', run: act2, arg: { at: 'block' } },
  { id: 'special.zero.lobby', kind: 'special', run: act2, arg: { at: 'lobby', friends: ALL, fails: 4 } },
  { id: 'special.zero.van', kind: 'special', run: act2, arg: { at: 'van', friends: ALL, fails: 4 } },
  { id: 'special.zero.drill', kind: 'special', run: act2, arg: { at: 'drill', drill: true } },
];
