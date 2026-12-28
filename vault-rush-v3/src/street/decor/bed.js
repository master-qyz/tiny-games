// 董事长的大床：豪宅第一次去成送的。摆在街口让小孩蹦，床头贴着他自己的寻物启事。床头朝 −Z、床尾朝 +Z。
// 蹦的小孩在 data/cast.js 的 bed 那一伙（站在 SEAT_H.bed 高）；被子跟着他们一下一下往下压。poke：点它一下，你也蹦上去，落地“咚”。
import { BED_OUT, notice } from '../../art/special/deco.js';
import { BED, bedGeo, quiltGeo } from '../../art/special/mansion.js';
import { text } from '../kit.js';

const EASY = ['轻点！', 'Easy on the springs!'], BEAT = 0.9, HIT = { t: 9 }; // 小孩蹦一下几秒（同 people/acts.js 的 bounce）
let last = 0;
/** 床面压下去多少：两个小孩错开半拍，加上你那一下 */
const dip = (t) => { let k = 0; for (const o of [0, 0.45]) { const p = ((t + o) % BEAT) / BEAT; k += Math.max(0, 1 - Math.min(p, 1 - p) * 9) * 0.5; } return k + (HIT.t < 0.7 ? Math.exp(-HIT.t * 6) * Math.cos(HIT.t * 22) * 1.5 : 0); };
export default {
  id: 'bed', h: 1.9, ry: [0.4],
  build(c) { c.at({ y: -BED_OUT.sink }, () => { bedGeo(c); c.face('bednotice', 0.62, 0.42, (g, w, h) => notice(g, w, h, text), { x: BED.notice[0], y: BED.notice[1] - 0.16, z: BED.notice[2] - 0.05 }, 0, 1.6); }); },
  movers: () => [{ key: 'bedquilt', at: [BED.quilt[0], BED.quilt[1] - BED_OUT.sink, BED.quilt[2]], cast: true, make: quiltGeo, tick: (m, t) => { HIT.t += Math.max(0, Math.min(0.1, t - last)); last = t; m.scale.y = BED_OUT.flat * (1 - 0.32 * dip(t)); } }],
  /** 点它：床面一沉一弹，“咚”，旁边上了年纪的那位说一句。S 是老街场景 */
  poke(S) {
    HIT.t = 0; const c = S.town.spot('bed'); S.audio.play('land', { vol: 0.7, rate: 0.8 }); S.audio.play('kick', { vol: 0.4, rate: 0.6, delay: 0.05 }); S.fx?.emit('dust', { x: c.x, y: 0.6, z: c.z }, 10, { speed: 1.6, up: 1.2, size: 0.5 }); S.folk.crowd('look', { where: [c.x, c.z], radius: 6, secs: 1.2 });
    const old = S.folk.people.filter((p) => !p.gone && !p.spec.ghost && !p.id.startsWith('jumper')).sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z))[0]; if (old) S.talk.say(old.id, ...EASY, 1.8);
  },
};
