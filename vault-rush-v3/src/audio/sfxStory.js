// 大活、零号金库、回家、灯会 的声音（空壳）。五个 sfx*.js 都导出同样三样，audio/sfx.js、loops.js、core/haptics.js 固定引它们，加声音只改这个文件：
//   sfx(def, K)   登记一次性音效：def(名字, 响度dB, (r, 变体号) => 波形, { n gap poly room jit duck })；K 是 sfx.js 里现成的零件（thud metal shards creak whooshy coin coins paper play …）
//   loops(K)      返回循环音 { 名字: { lv, gen } }；K = { bed, am, wrap, cfilt }
//   HAPTIC        { 名字: [重 0–1, 轻 0–1, 毫秒] }，跟着同名音效一起震
export function sfx(def, K) { void def; void K; }
export const loops = (K) => { void K; return {}; };
export const HAPTIC = {};
