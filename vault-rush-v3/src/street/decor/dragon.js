// 舞龙的龙头：从国家大金库搬回来的，搁在武馆的木架上，尾巴搭在后头那根横杆上。旁边两个徒弟天天练步子（data/cast.js 的 lionA、lionB）。
// 点它：眼一瞪、嘴一合，“嗷”一嗓子，两个徒弟跟着吼。
import { PART_AT_C, relicPartC } from '../../art/relicsC.js';
import { into } from '../../art/gpt/index.js';
import { GOLD, H, RED, WOOD, WOOD2, box, cyl, lantern, sphere } from '../kit.js';

const NO = { ao: 0, cast: false }, UP = .78, Z = .12, P = PART_AT_C.dragon, HIT = { t: 9 }; let last = 0, n = 0; // 龙头离地多高；往前挪一点，尾巴才有地方放
const LINES = [['起——！', 'And up!'], ['龙来了！', 'Here comes the dragon!'], ['师父说再练一百遍。', 'Sifu says a hundred more.']];
/** 尾巴五节：从脖子后头出来，翻过横杆垂下去。[y, z, 俯仰] */
const TAIL = [[UP + .42, Z - .62, .25], [UP + .5, Z - .98, -.35], [UP + .32, Z - 1.3, -1.1], [UP - .06, Z - 1.42, -1.45], [UP - .47, Z - 1.42, -1.2]];
export default {
  id: 'dragon', h: 2.1,
  build(c) {
    // 木架：两头叉脚，中间一块托板；后头一根高横杆
    for (const z of [.5, -.42]) { for (const s of [1, -1]) c.add(box(.08, .95, .08, .01), WOOD, 'satin', { x: s * .4, y: .4, z: z + Z, rz: s * .24 }); c.add(box(.78, .08, .1, .01), WOOD2, 'satin', { y: UP - .05, z: z + Z }); } c.add(box(.7, .06, 1.24, .01), WOOD2, 'satin', { y: UP - .02, z: .04 + Z, cast: true }); c.add(box(.05, .05, 1, 0), WOOD, 'satin', { y: .3, z: .04 + Z, ...NO });
    for (const s of [1, -1]) { c.add(cyl(.04, .05, 1.36, 7, 0), WOOD, 'satin', { x: s * .42, y: .68, z: Z - 1.06 }); c.add(sphere(.06, 7, 5), GOLD, 'gold', { x: s * .42, y: 1.38, z: Z - 1.06, ...NO }); } c.add(cyl(.04, .04, .92, 7, 0), RED, 'satin', { y: UP + .28, z: Z - 1.06, rz: H });
    into(c, '', { geo: relicPartC('dragon', 'body'), y: UP, z: Z, cast: true }); TAIL.forEach(([y, z, rx], i) => into(c, '', { geo: relicPartC('dragon', 'tail'), y, z, rx, s: 1 - i * .07, cast: i < 3 })); lantern(c, -.42, 1.24, Z - 1.06, .5);
  },
  movers: () => [
    { key: 'dragonjaw', at: [P.jaw[0], P.jaw[1] + UP, P.jaw[2] + Z], make: (k) => into(k, '', { geo: relicPartC('dragon', 'jaw') }), tick: (m, t) => { HIT.t += Math.max(0, Math.min(.1, t - last)); last = t; const u = HIT.t; m.rotation.x = u < .9 ? .42 * Math.abs(Math.sin(u * 10)) * (u < .5 ? 1 : 2 - u * 2) : Math.max(0, Math.sin(t * .8) - .82) * 1.2; } },
    ...['whiskerL', 'whiskerR'].map((key, i) => ({ key: 'dragon' + key, at: [P[key][0], P[key][1] + UP, P[key][2] + Z], make: (k) => into(k, '', { geo: relicPartC('dragon', key) }), tick: (m, t) => { const s = i ? -1 : 1, k = HIT.t < 1.2 ? (1.2 - HIT.t) : 0; m.rotation.set(Math.sin(t * 2.1 + i) * .08, s * (Math.sin(t * 1.6) * .1 + Math.sin(t * 24) * .22 * k), 0); } })),
  ],
  glow: () => [{ x: -.42, y: 1.1, z: Z - 1.06, color: '#ff9a50', r: .9, pool: 1.8 }],
  poke(S) {
    if (HIT.t < 1.6) return; HIT.t = 0; const c = S.town.spot('dragon'); S.audio.play('rl_rattle'); S.audio.play('rl_roar', { delay: .2, vol: .8 }); S.fx?.emit('star', { x: c.x, y: 1.9, z: c.z }, 10, { speed: 1.8, up: 1.4 }); S.folk.crowd('look', { where: [c.x, c.z], radius: 6, secs: 1.4, but: ['lionA', 'lionB'] }); const who = S.folk.people.find((p) => !p.gone && (p.id === 'lionA' || p.id === 'lionB')); if (who) S.talk.say(who.id, ...LINES[n++ % LINES.length], 1.6);
  },
};
