// 看门大白鹅：从国家大金库抱回来的。不肯站定，天天沿着猫座最下面那一级石阶巡逻，走到小豆跟前就停下来瞪一眼，再往回走。谁也不让，警长敬礼它也啄。
// 点它：张开翅膀“嘎——！”，周围的人都站得笔直。原点在猫座正中（data/town.js 的 FIXED.goose）。
import { PART_AT_C, relicPartC } from '../../art/relicsC.js';
import { into } from '../../art/gpt/index.js';
import { FIXED } from '../../data/town.js';

const [CX, CZ] = FIXED.goose.at, R = 2.6, Y = .54, S0 = .82, P = PART_AT_C.goose, HIT = { t: 9 }; let n = 0, box = null; // 走多大一圈；那一级台阶多高（street/plinth.js 的 STEPS）；比抱着的那只小一号，台阶窄
/** 从哪走到哪（弧度，0 = 正南）：避开坐在台阶上的小豆和那只空心猫。走一趟几秒，两头停几秒 */
const FROM = 1.68, TO = 6.52, WALK = 24, REST = 2.6, LOOP = (WALK + REST) * 2, POSE = { a: 0, dir: 1, go: 0, x: 0, z: 0, yaw: 0, u: 0 };
const LINES = [['它瞪我了……', 'It looked at me...'], ['别跑，一跑它就追！', "Don't run. It chases."], ['这鹅比保安还凶。', 'Worse than any guard.']];
/** 第 t 秒走到哪 */
function pose(t) {
  if (t === POSE.t) return POSE; HIT.t += Math.max(0, Math.min(.1, t - (POSE.t ?? t))); POSE.t = t; const u = t % LOOP, back = u > WALK + REST, v = back ? u - WALK - REST : u, k = Math.min(1, v / WALK), q = Math.min(1, (v - WALK) / .7); POSE.go = v < WALK && HIT.t > 1.4 ? 1 : 0; const a = (POSE.a = back ? TO + (FROM - TO) * k : FROM + (TO - FROM) * k); POSE.dir = back ? -1 : 1;
  POSE.x = Math.sin(a) * R; POSE.z = Math.cos(a) * R; POSE.yaw = a + POSE.dir * Math.PI / 2 - (v > WALK ? POSE.dir * Math.PI * Math.max(0, q) : 0); // 到头了原地转个身
  if (box) { box.min.set(CX + POSE.x - .5, .3, CZ + POSE.z - .5); box.max.set(CX + POSE.x + .5, 1.7, CZ + POSE.z + .5); } return POSE;
}
const step = (t) => t * 7.5;
export default {
  id: 'goose', h: 1.4,
  build() {},
  /** 点得到的地方跟着它走：town.js 把那只盒子交过来，pose() 里挪 */
  picks: () => [[CX + Math.sin(FROM) * R, CZ + Math.cos(FROM) * R, .5, .3, 1.7]], follow(b) { box = b; },
  /** 人要看它、镜头要拍它：正南偏西那一段，它总要走过来的 */
  spot: () => [CX - .9, CZ + 3.1],
  movers: () => [
    { key: 'goosebody', at: [0, Y, 0], s: S0, cast: true, make: (k) => into(k, '', { geo: relicPartC('goose', 'body') }), tick: (m, t) => { const p = pose(t), w = p.go ? Math.sin(step(t)) : 0; m.position.set(p.x, Y + Math.abs(w) * .015, p.z); m.rotation.set(0, p.yaw, w * .085); } },
    { key: 'gooseneck', at: [0, Y, 0], s: S0, make: (k) => into(k, '', { geo: relicPartC('goose', 'neck') }), tick: (m, t) => { const p = pose(t), [, y, z] = P.neck, s = Math.sin(p.yaw), c = Math.cos(p.yaw), u = HIT.t, hiss = u < 1.1 ? Math.sin((u / 1.1) * Math.PI) : 0; m.position.set(p.x + s * z * S0, Y + y * S0, p.z + c * z * S0); m.rotation.set(p.go ? Math.sin(step(t) * 2) * .06 : .12 - hiss * .5, p.yaw + (p.go ? Math.sin(t * .8) * .35 : Math.sin(t * 1.4) * .7) * (hiss ? 0 : 1), 0, 'YXZ'); } },
    { key: 'goosewing', at: [0, Y, 0], s: S0, n: 2, make: (k) => into(k, '', { geo: relicPartC('goose', 'wingL') }), tick: (o, t, i) => { const p = pose(t), q = i ? -1 : 1, [x, y, z] = P.wingL, s = Math.sin(p.yaw), c = Math.cos(p.yaw), u = HIT.t, f = u < 1.2 ? (1.1 + Math.sin(u * 30) * .35) * Math.min(1, (1.2 - u) * 4) : 0; o.position.set(p.x + (c * x * q + s * z) * S0, Y + y * S0, p.z + (-s * x * q + c * z) * S0); o.rotation.set(0, p.yaw + (i ? Math.PI : 0), f, 'YXZ'); } },
    { key: 'goosefoot', at: [0, Y, 0], s: S0, n: 2, make: (k) => into(k, '', { geo: relicPartC('goose', 'legL') }), tick: (o, t, i) => { const p = pose(t), q = i ? -1 : 1, [x, y, z] = P.legL, s = Math.sin(p.yaw), c = Math.cos(p.yaw), w = p.go ? Math.sin(step(t) + (i ? Math.PI : 0)) : 0; o.position.set(p.x + (c * x * q + s * z) * S0, Y + (y + Math.max(0, w) * .05) * S0, p.z + (-s * x * q + c * z) * S0); o.rotation.set(w * .55, p.yaw, 0, 'YXZ'); } },
  ],
  glow: () => [],
  poke(S) {
    if (HIT.t < 1.6) return; HIT.t = 0; const x = CX + POSE.x, z = CZ + POSE.z; S.audio.play('rl_gaa'); S.audio.play('capeflap', { vol: .7 }); S.fx?.emit('dust', { x, y: Y + .1, z }, 8, { speed: 1.4, up: .8, size: .35 }); S.folk.crowd('salute', { where: [x, z], radius: 6, secs: 1.5 });
    let who = null, d = 1e9; for (const p of S.folk.people) { if (p.gone || p.spec.ghost) continue; const q = Math.hypot(p.x - x, p.z - z); if (q < d) { d = q; who = p; } } if (who && d < 7) S.talk.say(who.id, ...LINES[n++ % LINES.length], 1.8);
  },
};
