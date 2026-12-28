// 零号金库第一幕最费的画面。写法见 base.js；run 在页面里跑，走完停在那一刻。
/** 别的几关街坊都来了、警报早响过、四个保安都到场，人站在第 gate 关（0–3，4 是猫头大门）前面；foam 真 = 刚从泡沫里爬出来，一身泡泡 */
const act1 = async ({ gate, foam }) => {
  const V = __vr; V.finishHeist = V.finishEscape = () => {}; V.state.d.story.finale.friends = Object.fromEntries(['plate', 'keys', 'queue', 'nap'].filter((_, i) => i !== gate).map((k) => [k, true])); await V.debug.start({ place: 'zero', seed: 5, plan: { act: 1 }, ch: 7, kit: '' }); const S = V.cur, A = S.mods.list.find((m) => m.id === 'finale/base'), P = S.player; P.inv = 1e9; S.time = S.run.time = 0.05;
  V.fast(12, () => { P.inv = 1e9; }); while (A.i < gate) { A.gate.pass('friend'); V.fast(1.2, () => { P.inv = 1e9; }); }
  const q = A.goal(), at = foam ? { x: 0, z: -12 } : { x: q.x, z: q.z - 1.6 }; P.pos.x = at.x; P.pos.z = at.z; V.fast(1.2, () => { P.inv = 1e9; P.pos.x = at.x; P.pos.z = at.z; });
};
export default [
  { id: 'special.zero.pool', kind: 'special', run: act1, arg: { gate: 0, foam: true } },
  { id: 'special.zero.keys', kind: 'special', run: act1, arg: { gate: 1 } },
  { id: 'special.zero.queue', kind: 'special', run: act1, arg: { gate: 2 } },
  { id: 'special.zero.nap', kind: 'special', run: act1, arg: { gate: 3 } },
  { id: 'special.zero.door', kind: 'special', run: act1, arg: { gate: 4 } },
];
