// 一人高的不倒翁：从博物馆搬回来的，摆在街心给小孩推。推倒过它的人，一个也没有。
// 推它的小孩站在南边 .95 米（data/cast.js，动作 push）。点它：它歪到快要躺平，又“咚”地弹回来。
import { relicPartC } from '../../art/relicsC.js';
import { into } from '../../art/gpt/index.js';
import { GOLD, L, box, cyl, placard } from '../kit.js';

const BALL = .44, HIT = { t: 9 }, SWAY = .13, BEAT = 3.1; let last = 0, n = 0; // 底下那个球多大：绕着球心晃；平时歪多少弧度；一秒晃多快（和小孩推的动作差不多齐）
const LINES = [['又没倒！', 'Still standing!'], ['我再推一次！', 'One more push!'], ['它在笑我！', "It's laughing at me!"]];
/** 点了以后：先歪到底，再一点点晃回来 */
const kick = (u) => (u > 3 ? 0 : u < .28 ? -1.05 * Math.sin((u / .28) * Math.PI / 2) : -1.05 * Math.cos((u - .28) * 9) * Math.exp(-(u - .28) * 1.7));
export default {
  id: 'tumbler', h: 1.5,
  build(c) {
    c.add(cyl(.62, .66, .06, 20, .01), '#c9a877', 'matte', { y: .03, cast: false }); for (let i = 0; i < 3; i++) c.add(box(.05, .012, .3, 0), '#8a6a48', 'matte', { x: -.36 + i * .36, y: .062, z: .46, ry: (i - 1) * .4, ao: 0, cast: false }); // 地上被它转出来的一圈印子
    placard(c, -.7, -.12, .4, 'topple', L('倒？', 'TOPPLE?'), { w: .56, h: .34, y: .72, bg: '#f6dca2', fg: '#b3301e', size: .7 }); c.add(cyl(.05, .05, .02, 10, 0), GOLD, 'gold', { x: -.42, y: .07, z: .5, ao: 0, cast: false });
  },
  movers: () => [{ key: 'tumblerball', at: [0, .06, 0], cast: true, make: (k) => into(k, '', { geo: relicPartC('tumbler', 'body'), y: -BALL }), tick: (m, t) => {
    HIT.t += Math.max(0, Math.min(.1, t - last)); last = t; const k = kick(HIT.t), a = k + Math.sin(t * BEAT) * SWAY * Math.min(1, HIT.t / 3), b = Math.sin(t * 1.3) * .04; m.rotation.set(a, Math.sin(t * .4) * .12, b); m.position.set(-b * BALL, .06 + BALL, a * BALL);
  } }],
  glow: () => [],
  poke(S) {
    if (HIT.t < 1.4) return; HIT.t = 0; const c = S.town.spot('tumbler'); S.audio.play('rl_wobble'); S.audio.play('rl_boing', { delay: .26 }); S.fx?.emit('dust', { x: c.x, y: .2, z: c.z }, 10, { speed: 1.8, up: .8, size: .4 }); S.folk.crowd('clap', { where: [c.x, c.z], radius: 5, secs: 1.4, but: ['pusher'] }); const kid = S.folk.people.find((p) => !p.gone && p.id === 'pusher'); if (kid) S.talk.say(kid.id, ...LINES[n++ % LINES.length], 1.6);
  },
};
