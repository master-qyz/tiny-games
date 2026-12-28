// 大喇叭：你弄出多大动静，安保都不会提前到。级别照算（委托的“安静活”该算犯规还算），只是不扣钟；铃后也一样，下一波不会因此早到。
// 上了路警察早到 10 秒，那一半在撤离场景的底座里（E.lead 读 run.kit.has.horn）。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { NOISE } from '../../../data/tune.js';
import { roofHorn } from '../../../art/kitWorld.js';
import { onRoof } from './shot.js';

const _a = new THREE.Vector3(), LIST = new Set(NOISE.horn);
const SAY = [L('街道施工，请绕行！', 'Road works, folks!'), L('刚才是打雷！', 'That was thunder!'), L('大减价，最后一天！', 'Everything must go!'), L('没事没事，接着睡！', 'Go back to sleep!')];

export default class Horn {
  static order = 410; // 赶在听诊器、铁锤前面把响声改掉
  constructor(S) { this.S = S; this.i = 0; this.cd = 0; this.shake = 0; this.n = 0; this.saved = 0; }
  build() { onRoof(this.S, (this.o = roofHorn()), -0.68, 0.55); } // 喇叭口朝着银行
  noise(n) {
    if (n.mute || !(n.sec > 0) || !LIST.has(n.kind)) return; this.saved += n.sec; n.sec = 0; this.n++; if (this.cd > 0) return; const S = this.S;
    this.cd = 1.1; this.shake = 0.5; S.audio.play('megaphone'); this.o.getWorldPosition(_a); _a.y += 0.7; S.ui.floatAt(_a, S.camera, SAY[this.i++ % SAY.length], 'info', 0.9);
  }
  update(dt) { this.cd -= dt; if (this.shake <= 0) return; this.shake = Math.max(0, this.shake - dt); const q = this.o.userData.horn; q.rotation.z = Math.sin(this.S.t * 70) * 0.16 * this.shake; q.scale.setScalar(1 + this.shake * 0.35); }
}
