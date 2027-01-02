// 特殊地点头一回得手，回街那一下（3.6 秒）：退休老虎刚落地，打个嗝，吐出来一台老式吸尘器；它自己响着跑到你跟前，跳进道具里。
// 默认导出 present(home) → 一段演出或 null（这次没带回来吸尘器就没有）。排在老虎揭幕后面；落地以后的大卡（能干什么、代价、带上它）在 ui/unlock.js。
import * as THREE from 'three';
import { lerp } from '../../core/util.js';
import { ready } from '../../data/ready.js';
import { FIXED, SPOTS, discs } from '../../data/town.js';
import { vacuumProp } from '../../art/kitWorld.js';
import { MOUTH, burp } from '../decor/tiger.js';

const SAID = [['它吐了台吸尘器出来！', 'It coughed up a vacuum!'], ['多了台吸尘器', 'New vacuum']], TALL = { lamp: 3, tree: 1, candy: 1, grill: 1 }, D = 8.4, { hypot, max, min, sin, cos, atan2, PI } = Math; // 每样头几个是高的，会挡镜头
/**
 * 猫站哪、镜头从哪边拍：广场上买了什么、摆在哪都不一样，路灯常常正好立在中间。把老虎正面一圈都试一遍，挑不压着东西、没东西挡镜头、猫和老虎不叠在一起、看得见虎脸的那个。
 * plaza 是存档里的 street.plaza。返回 { end 猫, land 吸尘器落点, yaw, hit 压着几样, block 挡着几样 }
 */
export function stage(plaza) {
  const [tx, tz, ty] = FIXED.tiger.at, all = [], tall = [], turn = (a) => atan2(sin(a), cos(a)); let best = null, low = 1e9;
  for (const id in plaza) if (Array.isArray(SPOTS[id]?.[0]?.[0])) discs(id, plaza[id].at).forEach((o, i) => { all.push(o); if (i < (TALL[id] || 0)) tall.push(o); });
  for (let a = -0.9; a < 1.35; a += 0.1) for (const r of [4.1, 3.7, 3.4]) {
    const dir = ty + a, at = (d) => [tx + sin(dir) * d, tz + cos(dir) * d], end = at(r), land = at(r - 1.45), m = at(r / 2), hit = all.filter((o) => hypot(o[0] - end[0], o[1] - end[1]) < o[2] + 0.4 || hypot(o[0] - land[0], o[1] - land[1]) < o[2] + 0.45).length;
    for (let yaw = -1; yaw < 1.05; yaw += 0.1) {
      const cx = m[0] + sin(yaw) * D, cz = m[1] + cos(yaw) * D, ang = (q) => turn(atan2(q[0] - cx, q[1] - cz) - yaw - PI), p = ang(end), q = ang([tx, tz]), lo = min(p, q) - 0.1, hi = max(p, q) + 0.13;
      const block = tall.filter((o) => { const R = hypot(o[0] - cx, o[1] - cz), g = ang(o), w = o[2] / max(R, 1); return R < D + 0.8 && g > lo - w && g < hi + w; }).length;
      const cost = hit * 20 + block * 10 + max(0, Math.abs(turn(yaw - ty)) - 1.15) * 4 + max(0, 0.8 - Math.abs(sin(yaw - dir))) * 8 + Math.abs(a) * 0.6 + (4.1 - r) * 0.5; if (cost < low) { low = cost; best = { end, land, yaw, hit, block }; }
    }
  }
  const r = [cos(best.yaw), -sin(best.yaw)], f = [sin(best.yaw), cos(best.yaw)], s = Math.sign((best.end[0] - tx) * r[0] + (best.end[1] - tz) * r[1]) || 1, over = (q) => all.reduce((n, o) => n + max(0, o[2] + 0.35 - hypot(o[0] - q[0], o[1] - q[1])), 0); // 小豆站猫和老虎中间靠后（猫背后是大背包，贴不得）：画面里看得见、不挡猫、不踩东西
  best.pal = [[-0.75, -1.25], [-0.5, -1.45], [-1, -1.05], [0.3, -1.5], [1.35, -0.3]].map(([u, v]) => [best.end[0] + r[0] * u * s + f[0] * v, best.end[1] + r[1] * u * s + f[1] * v]).sort((p, q) => over(p) - over(q))[0]; return best;
}
const shot = (p, q, yaw) => ({ yaw, pitch: 0.26, fov: 32, look: [(p.x + q[0]) / 2, 1.15, (p.z + q[1]) / 2], w: 7.2, h: 5, tall: { fov: 44, w: 5.4, h: 6 } });

export default function present(home, { pri = 13 } = {}) {
  if (!ready('kit', 'vacuum') || !(home.unveils || []).some((u) => u.id === 'tiger')) return null; let S = null;
  return {
    id: 'vacuum', pri, secs: 3.6, items: [],
    async run(x) {
      const ch = x.town.chunks.get('tiger'), me = x.folk.find('player'); if (!ch) return; const mouth = ch.world(...MOUTH), T = stage(x.save().street.plaza), [land, end] = [T.land, T.end].map(([a, b]) => ({ x: a, z: b })), c = x.town.spot('tiger'), V = vacuumProp(), g = new THREE.Group(), dir = Math.atan2(end.x - mouth.x, end.z - mouth.z);
      S = { g }; g.name = 'vacgift'; V.nozzle.position.set(...V.at.nozzle); g.add(V.root); V.root.add(V.nozzle); g.visible = false; g.rotation.y = dir; x.scene.add(g);
      if (me) { x.folk.place(me, end.x, end.z, Math.atan2(c.x - end.x, c.z - end.z)); me.act('idle', null); } const pal = x.folk.find('bean'); if (pal) { x.folk.place(pal, ...T.pal, Math.atan2(c.x - T.pal[0], c.z - T.pal[1])); x.folk.wield('bean', null); pal.act('look', null); } x.folk.near(pal ? ['player', 'bean'] : ['player']); x.cam?.to(shot(c, T.end, T.yaw), 0.5); await x.at(0.55);
      const wait = burp(); x.audio?.play('tg_gulp'); x.folk.crowd('look', { where: [c.x, c.z], radius: 7, secs: 1.8, but: ['player'] }); await x.wait(wait); // 嘴张到最大才出来
      g.visible = true; x.audio?.play('popup'); x.fx?.emit('dust', mouth, 8, { speed: 1.6, up: 1.4, size: 0.5 }); await x.tween(0.5, (k) => { g.position.set(lerp(mouth.x, land.x, k), lerp(mouth.y - 0.3, 0, k * k) + Math.sin(k * Math.PI) * 0.7, lerp(mouth.z, land.z, k)); g.rotation.set(-6.283 * k, dir, 0, 'YXZ'); g.scale.setScalar(0.55 + 0.75 * k); }, null);
      g.rotation.set(0, dir, 0); x.audio?.play('land'); x.fx?.emit('dust', { x: land.x, y: 0.15, z: land.z }, 14, { speed: 2.2, up: 1, size: 0.6 }); await x.tween(0.22, (k) => { const q = Math.sin(k * Math.PI) * 0.22; g.scale.set(1.3 * (1 + q), 1.3 * (1 - q), 1.3 * (1 + q)); }, null);
      x.audio?.loop('vacuum', 0.7, { rate: 0.9 }); S.loop = true; me?.act('cheer', 1); pal?.act('bounce', 1.6); x.talk?.say(pal ? 'bean' : 'player', ...SAID[0], 1.6)?.catch?.(() => {});
      await x.tween(0.75, (k) => { const w = Math.sin(k * 20); g.position.set(lerp(land.x, end.x, k * 0.34), Math.abs(w) * 0.05, lerp(land.z, end.z, k * 0.34)); g.rotation.z = w * 0.06; }); x.audio?.loop('vacuum', 0); S.loop = false;
      const a = g.position.clone(); x.audio?.play('hook'); await x.tween(0.38, (k) => { g.position.set(lerp(a.x, end.x, k), Math.sin(k * Math.PI * 0.72) * 1.9, lerp(a.z, end.z, k)); g.rotation.set(0, dir + k * 6.283, 0); g.scale.setScalar(1.3 * (1 - k * 0.72)); }, null);
      g.visible = false; x.audio?.play('stepdone'); x.fx?.emit('star', { x: end.x, y: 1.35, z: end.z }, 16, { speed: 3, up: 2.6 }); me?.act('proud', 0.9); await x.wait(0.75);
    },
    settle(x) { if (S) { if (S.loop) x.audio?.loop('vacuum', 0); S.g.removeFromParent(); S = null; } x.folk.settle(['player', 'bean'], !x.skipped); },
    calm(x) { x.audio?.play('popup'); x.talk?.say('player', ...SAID[1], 1.2); },
  };
}
