// 重派招牌「让一让」：钞票垛、金像、提款机、整只保险柜、钢琴装车多卖四成；推着它们（或者搁着镇店货的推车）走到每秒 1 米，碰到的保安全趴下 4.5 秒，平时要快得多才撞得动。
// 撞人归这里先撞一遍：heavy.js 自己那一下要 1.5 米/秒、只躺 3.2 秒，先躺下的它就不管了。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { LOOT } from '../../../data/loot.js';
import { PRICE, SIGN } from '../../../data/tune.js';
import { Kit, cyl } from '../../../art/kit.js';
import { Badge } from './badge.js';

const K = SIGN.through, BIG = new Set(['push', 'winch']), _v = new THREE.Vector3(), UP = Math.round(PRICE.through * 100);

export default class Through extends Badge {
  constructor(S) { super(S, 'heavy'); this.cd = 0; this.n = { rams: 0, big: 0 }; S.bus.on('loaded', (c) => { if (c.m.through) { if (!this.n.big++) S.floatV(L(`大件 +${UP}%`, `Big stuff +${UP}%`), 'gold', 1.1); this.set(`×${this.n.big}`); this.kick('pop'); } }); }
  build() { const S = this.S, k = new Kit(); k.both((q, s) => { q.add(cyl(0.085, 0.085, 0.05, 12), '#ffd23f', 'glow', { x: 0.36 * s, y: 0.5, rx: Math.PI / 2 }); q.add(cyl(0.11, 0.11, 0.04, 12), '#2a1d1a', 'satin', { x: 0.36 * s, y: 0.5, z: -0.02, rx: Math.PI / 2 }); }); this.lamps = k.mesh(); this.lamps.castShadow = false; this.lamps.visible = false; S.scene.add(this.lamps); S.warm.push(this.lamps); }
  loaded(c) { if (BIG.has(LOOT[c.type].carry)) c.m.through = true; }
  update(dt) {
    super.update(dt); const S = this.S, h = S.player.held, p = h?.p, o = this.lamps; this.cd -= dt; o.visible = !!p; if (!p) return; const a = h.yaw; o.position.set(p.x + Math.sin(a) * (p.r + 0.04), 0, p.z + Math.cos(a) * (p.r + 0.04)); o.rotation.y = a; const v = Math.hypot(p.vx, p.vz); if (v > 0.8 && Math.sin(S.t * 14) < -0.4) o.visible = false; // 一闪一闪
    if (v < K.v || S.phase !== 'play') return; const n = S.guards.ram(p.x, p.z, p.r + 0.36, p.vx, p.vz, K.stun * S.mult.get('ram')); if (!n) return; this.n.rams += n; S.audio.play('bump'); S.engine.shake(0.35); S.hitStop(0.06);
    if (this.cd <= 0) { this.cd = 2.5; S.audio.play('airhorn', { vol: 0.7 }); S.ui.floatAt(_v.set(p.x, 2.5, p.z), S.camera, L('让一让！', 'Coming through!'), 'gold', 1.15); }
  }
}
