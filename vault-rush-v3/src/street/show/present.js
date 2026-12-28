// 特殊地点头一回得手，回街那一下（3.6 秒）：退休老虎刚落地，打个嗝，吐出来一台老式吸尘器；它自己响着跑到你跟前，跳进道具里。
// 默认导出 present(home) → 一段演出或 null（这次没带回来吸尘器就没有）。排在老虎揭幕后面；落地以后的大卡（能干什么、代价、带上它）在 ui/unlock.js。
import * as THREE from 'three';
import { lerp } from '../../core/util.js';
import { ready } from '../../data/ready.js';
import { vacuumProp } from '../../art/kitWorld.js';
import { MOUTH, burp } from '../decor/tiger.js';

/** 猫站哪、吸尘器落在哪：都在老虎正脸前面，让开排队的两个小孩（data/town.js 的 POSTS.tiger） */
const FRONT = 2.75, ME = 4.1, SIDE = 0.35, SAID = [['它吐了台吸尘器出来！', 'It coughed up a vacuum!'], ['多了台吸尘器', 'New vacuum']];
const shot = (p, q) => ({ yaw: 0.2, pitch: 0.26, fov: 32, look: [(p.x + q[0]) / 2, 1.15, (p.z + q[1]) / 2], w: 7.2, h: 5, tall: { fov: 44, w: 5.4, h: 6 } });

export default function present(home, { pri = 13 } = {}) {
  if (!ready('kit', 'vacuum') || !(home.unveils || []).some((u) => u.id === 'tiger')) return null; let S = null;
  return {
    id: 'vacuum', pri, secs: 3.6, items: [],
    async run(x) {
      const ch = x.town.chunks.get('tiger'), me = x.folk.find('player'); if (!ch) return; const mouth = ch.world(...MOUTH), land = ch.world(SIDE, 0, MOUTH[2] + FRONT - 1), end = ch.world(-SIDE, 0, ME), c = x.town.spot('tiger'), V = vacuumProp(), g = new THREE.Group(), dir = Math.atan2(end.x - mouth.x, end.z - mouth.z);
      S = { g }; g.name = 'vacgift'; V.nozzle.position.set(...V.at.nozzle); g.add(V.root); V.root.add(V.nozzle); g.visible = false; g.rotation.y = dir; x.scene.add(g);
      if (me) { x.folk.place(me, end.x, end.z, Math.atan2(c.x - end.x, c.z - end.z)); me.act('idle', null); } x.folk.near(['player']); x.cam?.to(shot(c, [end.x, end.z]), 0.5); await x.at(0.55);
      const wait = burp(); x.audio?.play('tg_gulp'); x.folk.crowd('look', { where: [c.x, c.z], radius: 7, secs: 1.8, but: ['player'] }); await x.wait(wait); // 嘴张到最大才出来
      g.visible = true; x.audio?.play('popup'); x.fx?.emit('dust', mouth, 8, { speed: 1.6, up: 1.4, size: 0.5 }); await x.tween(0.5, (k) => { g.position.set(lerp(mouth.x, land.x, k), lerp(mouth.y - 0.3, 0, k * k) + Math.sin(k * Math.PI) * 0.7, lerp(mouth.z, land.z, k)); g.rotation.set(-6.283 * k, dir, 0, 'YXZ'); g.scale.setScalar(0.55 + 0.75 * k); }, null);
      g.rotation.set(0, dir, 0); x.audio?.play('land'); x.fx?.emit('dust', { x: land.x, y: 0.15, z: land.z }, 14, { speed: 2.2, up: 1, size: 0.6 }); await x.tween(0.22, (k) => { const q = Math.sin(k * Math.PI) * 0.22; g.scale.set(1.3 * (1 + q), 1.3 * (1 - q), 1.3 * (1 + q)); }, null);
      x.audio?.loop('vacuum', 0.7, { rate: 0.9 }); S.loop = true; me?.act('cheer', 1); x.talk?.say(['bean', 'parrot'].find((id) => x.folk.find(id)) || 'player', ...SAID[0], 1.6)?.catch?.(() => {});
      await x.tween(0.75, (k) => { const w = Math.sin(k * 20); g.position.set(lerp(land.x, end.x, k * 0.72), Math.abs(w) * 0.05, lerp(land.z, end.z, k * 0.72)); g.rotation.z = w * 0.06; }); x.audio?.loop('vacuum', 0); S.loop = false;
      const a = g.position.clone(); x.audio?.play('hook'); await x.tween(0.38, (k) => { g.position.set(lerp(a.x, end.x, k), Math.sin(k * Math.PI * 0.72) * 1.9, lerp(a.z, end.z, k)); g.rotation.set(0, dir + k * 6.283, 0); g.scale.setScalar(1.3 * (1 - k * 0.72)); }, null);
      g.visible = false; x.audio?.play('stepdone'); x.fx?.emit('star', { x: end.x, y: 1.35, z: end.z }, 16, { speed: 3, up: 2.6 }); me?.act('proud', 0.9); await x.wait(0.75);
    },
    settle(x) { if (S) { if (S.loop) x.audio?.loop('vacuum', 0); S.g.removeFromParent(); S = null; } x.folk.settle(['player'], !x.skipped); },
    calm(x) { x.audio?.play('popup'); x.talk?.say('player', ...SAID[1], 1.2); },
  };
}
