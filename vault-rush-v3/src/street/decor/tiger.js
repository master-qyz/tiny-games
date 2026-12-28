// 退休老虎：吞金乐宫第一次得手送的。头顶的灯全灭了，一条腿底下垫着两块砖；后背加了副鞍，小孩排着队骑，摇三下换一个。
// 骑它的小孩在 data/cast.js 的 tiger 那一伙（坐在 SEAT_H.tiger 高、正好是这块的原点，所以虎往前挪了 F）。
// poke：往嘴里扔个铁皮罐，嚼两口，打个嗝，罐子吐回脚边——永远不会给钱。
// 零件和赌场那八只是同一份（art/tiger.js），调旧一层；灯拱从头后面挪到了小孩背后，正好当靠背。
import { RIG, jawTurn, lampAt, puffed, tigerParts } from '../../art/tiger.js';
import { into } from '../../art/gpt/index.js';
import { CREAM, GOLD, H, INK, L, RED, THREE, aged, box, cyl, rrect, extrude, sphere, text, torus } from '../kit.js';

const F = 0.72, UP = 0.12, OR = '#ff7d12', NO = { ao: 0, cast: false }, [, HY, HZ] = RIG.head, [, JY, JZ] = RIG.jaw, DULL = 0.3, _p = new THREE.Vector3();
/** 灯拱往后挪多远、扶正几弧度：给骑着的小孩让地方 */
const BACK = { z: -0.62, rx: 0.16 };
/** 骑一下摇几弧度、多快（和 people/acts.js 的 ride 同一个拍子） */
const ROCK = 0.035, BEAT = 4.4;
/** 扔进去那一下的几个时刻（秒）：进嘴、闭着嚼到、嗝、落地弹完、收走 */
const T = { in: 0.42, chew: 1.15, burp: 1.45, down: 2, end: 3.4 }, FAR = [0.55, 1.5], FEET = [0.5, 1.75];
const LINES = [['打了个嗝！', 'It burped!'], ['罐子还我了！', 'It gave my can back!'], ['它退休啦，不给钱的', "It's retired. No more prizes."]];
const hit = { t: 99, n: 0, can: true }; let last = 0;
/** 只打个嗝，不扔罐子（show/present.js：吸尘器从它嘴里出来）。返回几秒以后嘴张到最大；MOUTH = 嘴在哪（这块的坐标） */
export function burp() { hit.t = T.chew; hit.can = false; return T.burp - T.chew + 0.2; }
export const MOUTH = [0, HY + UP + 0.3, F + 0.62];
const put = (k, geo, o) => into(k, '', { geo, ...o });
const SIGN = (g, w, h) => { g.fillStyle = '#fff1cf'; g.fillRect(0, 0, w, h); g.strokeStyle = RED; g.lineWidth = 0.025; g.strokeRect(0.025, 0.025, w - 0.05, h - 0.05); text(g, L('退休了', 'RETIRED'), w / 2, h * 0.36, w - 0.12, h * 0.44, RED); text(g, L('随便骑，不要钱', 'FREE RIDES'), w / 2, h * 0.76, w - 0.12, h * 0.25, INK); };

/** 不动的：底座、灯拱、十盏灭了的灯、牌子、三条矮腿和一摞砖 */
export function stand(c) {
  const P = tigerParts(), W = RIG.board, A = RIG.arch, hoop = () => { if (P.arch) aged(c, () => put(c, P.arch, {}), DULL); for (let i = 0; i < 10; i++) { lampAt(i, _p); c.add(sphere(0.1, 8, 6), '#6d6458', 'gloss', { x: _p.x, y: _p.y, z: _p.z, ...NO }); } };
  aged(c, () => put(c, P.stand, { y: UP, z: F }), DULL); if (P.arch) c.at({ y: A.at[1] + UP, z: A.at[2] + F + BACK.z, rx: BACK.rx }, () => c.at({ y: -A.at[1], z: -A.at[2] }, hoop)); else c.at({ y: UP, z: F }, hoop); // 初稿的灯拱和底座是一整块，挪不动
  if (P.arch) for (const q of [1, -1]) { c.add(cyl(0.05, 0.05, 0.64, 8, 0), GOLD, 'gold', { x: q * 0.55, y: 0.32, z: -0.29, ...NO }); c.add(cyl(0.12, 0.14, 0.05, 10, 0), GOLD, 'gold', { x: q * 0.55, y: 0.025, z: -0.29, ...NO }); } // 拆下来的灯拱自己站两只脚
  for (const [x, z] of [[-0.5, 0.45], [0.5, -0.45], [-0.5, -0.45]]) c.add(cyl(0.09, 0.07, UP, 8, 0), GOLD, 'gold', { x, y: UP / 2, z: z + F, ...NO });
  c.add(box(0.34, UP / 2, 0.18, 0.008), '#b5552f', 'matte', { x: 0.52, y: UP / 4, z: 0.46 + F, ry: 0.3, ...NO }); c.add(box(0.34, UP / 2, 0.18, 0.008), '#c9663a', 'matte', { x: 0.5, y: UP * 0.75, z: 0.47 + F, ry: -0.25, ...NO });
  c.at({ x: W.at[0], y: W.at[1] + UP, z: W.at[2] + F, rx: W.tilt }, () => c.face('tigersign', W.w + 0.04, W.h + 0.04, SIGN, { z: P.arch ? 0.012 : 0.045 }, 0, 1.4)); const b = RIG.button; if (P.arch) c.add(sphere(0.1, 9, 6), '#8f2a20', 'satin', { x: b[0], y: b[1] + UP, z: b[2] + F, ...NO });
}
/** 会晃的那半：身子、头、腮帮、眼睛，后背的鞍和扶手。原点在底座面的正中（虎自己的坐标） */
export function mount(k) {
  const P = tigerParts(), c = { k };
  aged(c, () => { put(k, P.body, {}); k.add(sphere(0.42, 12, 8), OR, 'paint', { y: 0.6, z: -0.5, sz: 1.15 }); for (const [z, r] of [[-0.5, 0.422], [-0.68, 0.396], [-0.83, 0.312]]) k.add(torus(r, 0.022, 3, 12, 2.5), INK, 'paint', { y: 0.6, z, rz: H - 1.25, sz: 1.6, ao: 0 }); }, DULL); // 屁股接长一截给鞍坐，也有虎纹
  k.at({ y: HY, z: HZ, rx: RIG.pitch }, () => { aged(c, () => { put(k, P.head, {}); for (const [i, q] of [1, -1].entries()) put(k, P.cheek[i], { x: q * RIG.cheek[0], y: RIG.cheek[1], z: RIG.cheek[2], s: puffed(P.arch ? 0.1 : 0.62) }); }, DULL); put(k, P.eyes, {}); });
  const y = 1.18 - UP - 0.05; k.at({ z: -F }, () => { k.add(extrude(rrect(0.44, 0.5, 0.14, 3), 0.07, 0.02), RED, 'leather', { y: y + 0.03, rx: -H }); k.add(box(0.4, 0.13, 0.07, 0.03), RED, 'leather', { y: y + 0.08, z: -0.25, rx: 0.25 }); k.add(cyl(0.12, 0.17, 0.2, 10, 0), CREAM, 'satin', { y: y - 0.1, ao: 0 }); for (const s of [1, -1]) k.add(box(0.05, 0.36, 0.1, 0.01), '#8f2114', 'leather', { x: s * 0.27, y: y - 0.14, z: 0.05, rz: s * 0.28, ao: 0 }); });
  for (const s of [1, -1]) k.add(cyl(0.022, 0.022, 0.24, 6, 0), GOLD, 'gold', { x: s * 0.16, y: 1.3, z: -0.42, rz: H, ao: 0 });
  k.add(cyl(0.022, 0.022, 0.3, 6, 0), GOLD, 'gold', { y: 1.16, z: -0.42, ao: 0 });
}
const can = (k) => { k.add(cyl(0.085, 0.085, 0.2, 12, 0.012), '#3f9a62', 'satin'); k.add(cyl(0.087, 0.087, 0.09, 12, 0), CREAM, 'satin', { ao: 0 }); for (const y of [0.1, -0.1]) k.add(cyl(0.088, 0.088, 0.014, 12, 0), '#c9d2d4', 'chrome', { y, ao: 0 }); };

/** 骑着摇：两下半一停，像投了币的摇摇车 */
const rock = (t) => ROCK * Math.sin(t * BEAT) * Math.min(1, Math.max(0, 2.2 - Math.abs((t % 6) - 2.4)));
/** 嘴张多大：扔的时候张、嚼两口、打嗝再张 */
const gape = (u) => (u < T.in ? 0.85 * Math.min(1, u / 0.16) : u < T.in + 0.08 ? 0.85 * (1 - (u - T.in) / 0.08) : u < T.chew ? 0.16 * Math.abs(Math.sin((u - T.in) * 13)) : u < T.burp ? 0 : u < T.burp + 0.45 ? 0.95 * Math.sin(((u - T.burp) / 0.45) * Math.PI) : 0.06);
/** 罐子在哪：扔 → 嘴里（看不见）→ 吐回脚边弹两下 → 收走。返回缩放，0 = 看不见 */
function fly(u, p) {
  const m = MOUTH; if (!hit.can || u >= T.end || (u > T.in && u < T.burp + 0.1)) return 0; if (u <= T.in) { const k = u / T.in; p.set(FAR[0] * (1 - k), 0.9 + (m[1] - 0.9) * k + Math.sin(k * Math.PI) * 0.5, F + FAR[1] + (m[2] - F - FAR[1]) * k); return 1; }
  const a = u - T.burp - 0.1, k = Math.min(1, a / (T.down - T.burp - 0.1)), hop = a > T.down - T.burp - 0.1 ? Math.abs(Math.sin((a - (T.down - T.burp - 0.1)) * 9)) * 0.16 * Math.max(0, 1 - (u - T.down) * 2.2) : 0;
  p.set(m[0] + FEET[0] * k, m[1] + (0.09 - m[1]) * k * k + Math.sin(k * Math.PI) * 0.25 + hop, m[2] + (F + FEET[1] - m[2] - 0.9) * k); return Math.min(1, (T.end - u) * 4);
}

export default {
  id: 'tiger', h: 2.6, ry: [-0.9], build: stand,
  movers: () => [
    { key: 'tigerbody', at: [0, UP, F], cast: true, make: mount, tick: (m, t) => { hit.t += Math.max(0, Math.min(0.1, t - last)); last = t; const u = hit.t, b = u > T.chew && u < T.burp ? Math.sin(((u - T.chew) / (T.burp - T.chew)) * Math.PI) * 0.07 : u >= T.burp && u < T.burp + 0.3 ? -0.05 * Math.sin(((u - T.burp) / 0.3) * Math.PI) : 0; m.rotation.x = rock(t); m.scale.set(1 + b, 1 - b, 1 + b); } },
    { key: 'tigerjaw', at: [0, UP, F], make: (k) => aged({ k }, () => put(k, tigerParts().jaw, {}), DULL), tick: (m, t) => { const r = rock(t), a = r + RIG.pitch, y = HY + JY * Math.cos(RIG.pitch) - JZ * Math.sin(RIG.pitch), z = HZ + JY * Math.sin(RIG.pitch) + JZ * Math.cos(RIG.pitch); m.position.set(0, UP + y * Math.cos(r) - z * Math.sin(r), F + y * Math.sin(r) + z * Math.cos(r)); m.rotation.x = a + jawTurn(gape(hit.t)); } },
    { key: 'tigercan', at: [0, 0, 0], make: can, tick: (m, t) => { const s = fly(hit.t, m.position); m.visible = s > 0.01; if (m.visible) { m.scale.setScalar(s); m.rotation.set(hit.t < T.down ? t * 9 : H, 0, hit.t < T.down ? t * 4 : 0.6); } } },
  ],
  /** 点它：扔个罐子进去。S 是老街场景 */
  poke(S) {
    if (hit.t < T.down) return; hit.t = 0; hit.can = true; const { audio } = S, c = S.town.spot('tiger'); audio.play('whoosh'); audio.play('tg_bite', { delay: T.in, vol: 0.7 }); audio.play('tg_gulp', { delay: T.chew, vol: 0.9 }); audio.play('drop', { delay: T.down, vol: 0.6 });
    S.folk.crowd('look', { where: [c.x, c.z], radius: 6, secs: 1.6 }); setTimeout(() => { if (S.scene !== S.street || S.mode === 'gone') return; const kid = S.folk.people.find((p) => !p.gone && p.e.group === 'tiger'); if (kid) S.talk.say(kid.id, ...LINES[hit.n++ % LINES.length], 1.8); }, (T.burp + 0.25) * 1000);
  },
};
