// 金锚滑滑梯：吞金港第一次得手送的。船长室那只纯金船锚被小孩刷了半边红漆，斜靠着当滑梯，锚环上挂着船上的汽笛。
// 滑的小孩在 data/cast.js 的 anchor 那一伙（顶上那个点见 art/special/anchor.js 的 SLIDE）。poke：拉一下汽笛，“呜——”，全广场都回头看。
import { SLIDE, anchorPart, toot } from '../../art/special/anchor.js';
import { INK, L, placard } from '../kit.js';

const hit = { t: 9, n: 0 }; let last = 0;
const LINES = [['呜——开船啦！', 'Toot! All aboard!'], ['这锚是纯金的？别告诉别人。', "It's solid gold? Tell no one."], ['我的耳朵！', 'My ears!'], ['轮到我滑了！', 'My turn to slide!']];
export default {
  id: 'anchor', h: 2.5, ry: [0.25],
  picks: () => [[21.75, 2.65, 0.45, 0, 2.5], [20.8, 2.85, 0.5, 0, 1.9], [22.7, 2.75, 0.5, 0, 2.3], [21.6, 3.75, 0.75, 0, 1], [21.6, 2.2, 0.5, 0, 1.1]], // 照着锚身、两边锚爪、滑道分开算：一整只大方盒会挡住后面的印钞机，点印钞机响的是汽笛
  build(c) { anchorPart(c, 'body'); anchorPart(c, 'anchor'); placard(c, -1.02, 0.9, 0.3, 'anchorfree', L('随便滑', 'SLIDE ON IN'), { w: 0.74, h: 0.32, y: 0.62, bg: '#f3dfae', fg: INK, size: 0.68 }); },
  movers: () => [{ key: 'anchorhorn', at: SLIDE.horn, cast: true, make: (k) => anchorPart(k, 'horn'), tick: (m, t) => { hit.t += Math.max(0, Math.min(0.1, t - last)); last = t; const k = toot(hit.t); m.scale.setScalar(1 + k * 0.12 + k * 0.05 * Math.sin(t * 70)); m.rotation.z = Math.sin(t * 58) * 0.05 * k; } }],
  /** 点它：船笛一声，冒一口白汽，近处的人都回头。S 是老街场景 */
  poke(S) {
    hit.t = 0; const c = S.town.spot('anchor'), [x, y] = SLIDE.horn; S.audio.play('trainhorn', { vol: 0.75, rate: 0.62 }); S.fx?.emit('smoke', { x: c.x + x + 0.4, y: y + 0.1, z: c.z - 0.6 }, 10, { speed: 1.4, up: 1.6, size: 0.4 }); S.folk.crowd('look', { where: [c.x, c.z], radius: 9, secs: 1.6 });
    const who = S.folk.people.filter((p) => !p.gone && !p.spec.ghost).sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z))[0]; if (who) S.talk.say(who.id, ...LINES[hit.n++ % LINES.length], 1.9);
  },
};
