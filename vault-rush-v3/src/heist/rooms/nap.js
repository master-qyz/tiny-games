// 值班的：坏牌 W 那间屋里，扶手椅上睡着一个保安，旁边是他自己的小保险柜（里头的钱多值两成五）。走路吵不醒他。
// 吵得醒的：三米内跑动攒够半秒；八米内一声二级以上的响；碰到他；铃响。醒了先伸个懒腰，这一下还放得倒；伸完就和别的保安一样追。
import * as THREE from 'three';
import { NAP } from '../../data/tune/rooms.js';
import { smooth } from '../../core/util.js';
import { L } from '../../i18n.js';
import { createCharacter } from '../../art/characters.js';
import { lean } from '../guards.js';

const _v = new THREE.Vector3(), TOUCH = 0.86, UP = 0.45; // 离椅子中心多近算碰到；伸懒腰的前几秒从椅子上站起来

export class Nap {
  constructor(S) { this.S = S; this.list = []; this.pose = { action: 'cheer', lean: -0.05 }; S.bus.on('noise', (n) => { if (n.lv >= 2) for (const q of this.list) if (Math.hypot(n.x - q.x, n.z - q.z) < NAP.ear) this.wake(q); }); }
  build() {
    const S = this.S; for (const it of S.level.plan.loot) if (it.kind === 'nap') {
      const ch = lean(S, () => createCharacter({ kind: 'guard', seed: 5 })), out = this._stand(it), q = { x: it.x, z: it.z, out, room: S.areas.at(it.x, it.z)?.id ?? null, run: 0, bell: -1, zz: 1, g: null };
      const raw = ch.animate.bind(ch), st = {}; ch.animate = (dt, s) => { if (q.g?.state !== 'sleep') return raw(dt, s); Object.assign(st, s); st.sit = true; st.lean = 0.16 + Math.sin(S.t * 2.1) * 0.05; return raw(dt, st); }; // 睡着的时候坐着、一起一伏
      q.g = S.guards.spawn('nap', it.x, it.z, { state: 'sleep', yaw: it.yaw, ch, way: [out] }); this.list.push(q); // way：醒了又跟丢了人，就回来守在椅子前面
    }
  }
  /** 从椅子上站起来站哪儿：正前方，挤着墙、挤着家具就换到旁边 */
  _stand({ x, z, yaw }) {
    const G = this.S.grid; for (const d of [0.95, 1.2, 1.5]) for (const a of [0, 0.8, -0.8, 1.57, -1.57, 2.4, -2.4]) { const px = x + Math.sin(yaw + a) * d, pz = z + Math.cos(yaw + a) * d; _v.set(px, 0, pz); G.resolve(_v, 0.38); if (Math.hypot(_v.x - px, _v.z - pz) < 0.02 && this.S.areas.at(px, pz) === this.S.areas.at(x, z)) return { x: px, z: pz }; } return { x, z };
  }
  /** 他那只柜子里的钱多值两成五：改的是底价，倍率照算 */
  took(it, src) { if (src?.kind === 'safe' && this.list.some((q) => q.room && q.room === src.room)) it.v = Math.round(this.S.take.base(it) * NAP.safe); }
  bell() { for (const q of this.list) if (q.g.state === 'sleep') q.bell = NAP.bell; }
  wake(q) {
    const S = this.S, g = q.g; if (g.state !== 'sleep') return; g.state = 'stretch'; g.t = 0; S.audio.play('guardshout'); S.ui.floatAt(_v.set(g.x, 2.2, g.z), S.camera, L('谁在那儿？！', "Who's there?!"), 'bad', 1.5); if (!S.alarm) S.noise(NAP.sec, L('吵醒了值班的', 'Woke the night guard'), g, 'spotted');
  }
  /** 伸懒腰：从椅子上站到跟前，两只手举过头 */
  drive(g) {
    if (g.state !== 'stretch') return null; const q = this.list.find((o) => o.g === g); if (!q) return null; const u = smooth(Math.min(1, g.t / UP)); g.x = q.x + (q.out.x - q.x) * u; g.z = q.z + (q.out.z - q.z) * u; g.vx = g.vz = 0;
    if (g.t < NAP.stretch) return this.pose; const P = this.S.player.pos; g.state = 'alert'; g.t = 0.4; g.yaw = Math.atan2(P.x - g.x, P.z - g.z); return null;
  }
  update(dt) {
    const S = this.S, P = S.player, R = S.api.rooms; for (const q of this.list) {
      const g = q.g; if (g.state !== 'sleep') continue; const d = Math.hypot(P.pos.x - q.x, P.pos.z - q.z), open = R.isOpen(q.room); if (q.bell >= 0 && (q.bell -= dt) < 0) { this.wake(q); continue; } if (S.phase !== 'play' || !open) continue;
      if (d < TOUCH) { this.wake(q); continue; } if (P.running && d < NAP.run && (q.run += dt) >= NAP.runSec) { this.wake(q); continue; }
      if ((q.zz -= dt) <= 0) { q.zz = 1.6; if (d < 14) S.ui.floatAt(_v.set(g.x, 1.9, g.z), S.camera, L('呼……', 'Zzz…'), 'info', 0.9); }
    }
  }
}
