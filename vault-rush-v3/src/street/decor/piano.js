// 自动钢琴：从博物馆搬回来的，摆在画廊门前，谁路过都能坐下来弹两句。没人碰，琴键自己也在跳。
// 弹琴的坐在 (0, .74)，听的那位站在 (.98, .5)（data/cast.js）。点它：弹一小串，周围的人都停下来听。
import { PART_AT_C, relicPartC } from '../../art/relicsC.js';
import { into } from '../../art/gpt/index.js';
import { CREAM, GOLD, INK, L, RED, WOOD, cyl, placard, soft, sphere, stool, box } from '../kit.js';

const NO = { ao: 0, cast: false }, K = PART_AT_C.piano, HIT = { t: 9 }, Z = -.12; let last = 0;
const LINES = [['再来一首！', 'Play another one!'], ['这调子我会哼。', 'I know this tune.'], ['谁弹的？哦，它自己。', "Who's playing? Oh. Nobody."]]; let n = 0;
/** 键往下跳多深：有人点了就跳得欢，平时懒懒地两下一停 */
const dip = (t, i) => { const busy = HIT.t < 2 ? 1 : 0, k = Math.max(0, Math.sin(t * (busy ? 15 : 5.2) + i * 2.1)); return -k * (busy ? .045 : Math.sin(t * .9 + i) > -.3 ? .03 : 0); };
const tick = (key, i) => (m, t) => { if (!i) { HIT.t += Math.max(0, Math.min(.1, t - last)); last = t; } m.position.y = K[key][1] + dip(t, i); };
export default {
  id: 'piano', h: 1.7,
  build(c) {
    into(c, '', { geo: relicPartC('piano', 'body'), z: Z, cast: true }); stool(c, 0, .74, RED);
    // 琴顶上：一盏小油灯、一个收零钱的铁皮罐、两本翻烂的谱子
    c.at({ x: .52, y: 1.4, z: Z - .05 }, () => { c.add(cyl(.09, .11, .05, 10, 0), GOLD, 'brass', { y: .025, ...NO }); c.add(cyl(.055, .07, .15, 9, 0), '#ffe2a0', [.4, 0, 2.6], { y: .13, ...NO }); c.add(cyl(.02, .06, .05, 8, 0), GOLD, 'brass', { y: .23, ...NO }); });
    c.at({ x: -.5, y: 1.4, z: Z }, () => { c.add(cyl(.08, .08, .15, 11, 0), '#3f8a7a', 'satin', { y: .075, ...NO }); c.add(sphere(.03, 6, 4), GOLD, 'gold', { x: .02, y: .155, z: .01, ...NO }); }); for (const [ry, y, col] of [[.2, 0, CREAM], [-.15, .03, '#c9503a']]) c.add(box(.34, .03, .24, 0), col, 'matte', { x: 0, y: 1.415 + y, z: Z - .04, ry, ...NO });
    c.add(soft(.5, .05, .34, .02), WOOD, 'wood', { x: 0, y: .018, z: Z + .34, ...NO }); placard(c, -.86, .42, .5, 'pianofree', L('随便弹', 'PLAY ME'), { w: .56, h: .26, y: .62, bg: '#f3dfae', fg: INK, size: .66 });
  },
  movers: () => ['keyA', 'keyB', 'keyC'].map((key, i) => ({ key: 'piano' + key, at: [K[key][0], K[key][1], K[key][2] + Z], make: (k) => k.add(box(.096, .145, .254, .008), '#f0ca8c', 'lit', { x: [.058, -.041, -.076][i], y: -.1155, z: .122, ao: 0 }), /* 会动的不吃街上烘好的暖光，和旁边不动的键一比发灰：自己带一点亮 */ tick: tick(key, i) })),
  glow: () => [{ x: .52, y: 1.55, z: Z, color: '#ffc870', r: .9, pool: 1.9 }],
  /** 点它：S 是老街场景 */
  poke(S) {
    if (HIT.t < 1.6) return; HIT.t = 0; const c = S.town.spot('piano'); S.audio.play('rl_riff'); S.fx?.emit('star', { x: c.x, y: 1.7, z: c.z }, 8, { speed: 1.2, up: 1.6 }); S.folk.crowd('listen', { where: [c.x, c.z], radius: 6, secs: 2, but: ['pianist'] }); const who = S.folk.people.find((p) => !p.gone && p.id === 'listener') || S.folk.people.find((p) => !p.gone && p.id === 'pianist'); if (who) S.talk.say(who.id, ...LINES[n++ % LINES.length], 1.8);
  },
};
