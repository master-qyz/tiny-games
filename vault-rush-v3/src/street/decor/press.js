// 退休印钞机：印钞厂第一次得手送的，摆在夜总会东边。钞版早拆了，现在谁点它就印一张：这条街的寻人启事，或者小孩的涂鸦，六张轮着来。
// 机器后头拉了一根绳，六张都晾在上面。poke：机器哆嗦两下，吐一张出来飘到半空给你看清楚，再慢慢落地。
import { PRESS_OUT, SHEETS, pressBody } from '../../art/special/deco.js';
import { CityKit } from '../../art/buildings.js';
import { GOLD, H, INK, L, THREE, WOOD, aged, box, cyl, lines, quad } from '../kit.js';

const NO = { ao: 0, cast: false }, [W, HT] = PRESS_OUT.sheet, KEY = (i) => 'presssheet' + i, OLD = 0.24, LINE = { y: 2.42, z: -1.02, w: 3.2 }, SIGN = { x: -1.7, z: 0.78, w: 0.86, h: 0.38, y: 0.68 }; // 木牌的字小，自己刻一块清楚的
/** 印一张的几个时刻（秒）：哆嗦完开始吐、吐完、飘到半空、开始落、落地收走 */
const T = { shake: 0.45, out: 1, up: 1.5, fall: 3.5, end: 4.7 }, BIG = 2.1, hit = { t: 99, n: 0, say: null }; let last = 0;
const LINES = [['又是一张寻人启事。', 'Another missing poster.'], ['这张是我画的！', 'I drew that one!'], ['那鹅我见过，别惹它。', "Seen that goose. Don't."], ['它以前可印过真钱。', 'It used to print real money.']];
const geos = [];
/** 第 i 张纸：贴图用街上那张图集里早画好的格子（晾在绳上的同一格） */
const sheetGeo = (S, i) => (geos[i] = (() => { const [a, t, b, d] = S.town.atlas.put(KEY(i), W, HT, SHEETS[i], 2.4), k = new CityKit({ ao: 0 }); S.town.atlas.free([KEY(i)]); k.add(new THREE.PlaneGeometry(W, HT), '#fff', [0.75, 0, 0.32], { ao: 0, uvs: [a, t, b, t, a, d, b, d] }); return k.geometry(); })());
/** 机器哆嗦多大劲 */
const shiver = (u) => (u < T.out ? Math.sin(u * 52) * 0.02 * Math.min(1, u * 8) * (u < T.shake ? 1 : 0.5) : 0);

export default {
  id: 'press', h: 2.5, ry: [0],
  build(c) {
    for (const s of [1, -1]) { c.add(cyl(0.035, 0.045, LINE.y + 0.1, 7, 0), WOOD, 'wood', { x: (s * LINE.w) / 2, y: (LINE.y + 0.1) / 2, z: LINE.z, cast: true }); c.add(cyl(0.16, 0.2, 0.16, 9, 0), '#6d645c', 'matte', { x: (s * LINE.w) / 2, y: 0.08, z: LINE.z, ...NO }); } c.add(box(LINE.w, 0.016, 0.016, 0), INK, 'matte', { y: LINE.y, z: LINE.z, ...NO });
    SHEETS.forEach((draw, i) => { const x = (i - 2.5) * 0.51, rz = ((i * 7) % 5 - 2) * 0.03; c.face(KEY(i), W, HT, draw, { x, y: LINE.y - HT / 2 + 0.01, z: LINE.z + 0.02, rz }, 0.14, 2.4); c.add(quad(W, HT), '#e9e0c6', 'matte', { x, y: LINE.y - HT / 2 + 0.01, z: LINE.z - 0.005, rz, ry: H * 2, ...NO }); c.add(box(0.03, 0.09, 0.04, 0), i & 1 ? GOLD : '#d8452c', 'satin', { x, y: LINE.y + 0.01, z: LINE.z, ...NO }); });
    const { w, h, y } = SIGN; c.at({ x: SIGN.x, z: SIGN.z, ry: 0.35 }, () => { for (const s of [1, -1]) c.add(box(0.06, y + h / 2, 0.05, 0), WOOD, 'satin', { x: s * w * 0.36, y: (y + h / 2) / 2, z: -0.03 }); c.add(box(w, h, 0.06, 0.012), '#f3dfae', 'satin', { y });
      c.face('pl_pressfree', w - 0.06, h - 0.06, (g, W, H2) => { g.fillStyle = '#f3dfae'; g.fillRect(0, 0, W, H2); lines(g, [L('随便印', 'PRINT ONE')], W / 2, H2 / 2 + 0.01, W - 0.1, H2 * 0.74, INK, 1); }, { y, z: 0.034 }, 0, 2.6); });
  },
  movers: () => [
    { key: 'pressbody', at: [0, 0, 0.05], cast: true, make: (k) => aged({ k }, () => pressBody(k), OLD), tick: (m, t) => { hit.t += Math.max(0, Math.min(0.1, t - last)); last = t; if (hit.say && hit.t > T.fall) { hit.say(); hit.say = null; } const q = shiver(hit.t); m.rotation.z = q; m.scale.y = 1 + Math.abs(q) * 1.4; } },
    { key: 'presspaper', at: [0, 0, 0], make: (k) => k.add(quad(W, HT), '#fff7e2', 'matte', NO), tick: (m) => {
      const u = hit.t; m.visible = u > T.shake && u < T.end && !!m.userData.sheet; if (!m.visible) return; const o = PRESS_OUT.out, k = Math.min(1, (u - T.shake) / (T.out - T.shake)), a = Math.min(1, Math.max(0, (u - T.out) / (T.up - T.out))), e = a * a * (3 - 2 * a), f = Math.max(0, (u - T.fall) / (T.end - T.fall));
      const sway = u > T.up ? Math.sin((u - T.up) * 2.6) : 0; m.position.set(o[0] - 0.35 + k * 0.5 - e * 1.5 + sway * (0.05 + f * 0.35), o[1] + 0.05 + e * 1.55 - f * f * 2.1, 0.05 + e * 1.25 + f * 0.3); m.rotation.set(-H * (1 - e) - 0.4 * e - f * 0.9, 0, sway * (0.04 + f * 0.3) + (1 - e) * H); m.scale.setScalar((0.8 + (BIG - 0.8) * e) * (1 - f * 0.45) * (f > 0.85 ? (1 - f) / 0.15 : 1) + 0.001);
    } },
  ],
  /** 点它：S 是老街场景 */
  poke(S) {
    if (hit.t < T.up) return; hit.say?.(); /* 上一张还没来得及说的，先说了 */ const ch = S.town.chunks.get('press'), m = ch && S.town.movers.find(ch, 'presspaper'), i = hit.n++ % SHEETS.length, c = S.town.spot('press'); hit.t = 0; if (m) { geos[i]?.dispose(); m.geometry = sheetGeo(S, i); m.material = ch.mats.sign; m.userData.sheet = true; m.castShadow = false; }
    const { audio } = S; audio.play('clank', { vol: 0.5, rate: 1.2 }); audio.play('mt_brick', { delay: T.shake, vol: 0.9 }); audio.play('whoosh', { delay: T.out, vol: 0.4 }); S.fx?.emit('smoke', { x: c.x + PRESS_OUT.steam[0], y: PRESS_OUT.steam[1], z: c.z }, 4, { speed: 0.5, up: 1.2, size: 0.4 });
    S.folk.crowd('look', { where: [c.x, c.z], radius: 6, secs: 2.4 }); const who = S.folk.people.filter((p) => !p.gone && !p.spec.ghost).sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z))[0]; hit.say = who && Math.hypot(who.x - c.x, who.z - c.z) < 9 ? () => S.mode === 'free' && S.town.chunks.get('press') === ch && S.talk.say(who.id, ...LINES[i === 2 ? 2 : i % 2 ? 1 : (i >> 1) % 2 ? 3 : 0], 1.8) : null; // 先让人看清纸上画的，纸往下落了再开口：早说的话那只气泡正好盖住纸
  },
};
