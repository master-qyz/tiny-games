// 车神开车：少挨两成撞、擦车多赚一成都算在 game/kit.js 里（只算一次），这里只管样子。
// 他坐驾驶座，胳膊肘搭在窗沿上，跟着方向歪身子；擦过一辆车就竖个大拇指，隔一阵才肯开口说一句。小跑车是敞篷，直接坐副驾驶位上。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { clamp, damp } from '../../../core/util.js';
import { suitFace } from '../../../art/characterCast.js';
import { bust } from '../../../art/kitCrew.js';

const SAY = [L('稳。', 'Easy.'), L('就差一层漆。', 'A coat of paint to spare.'), L('这叫礼让。', 'I call that yielding.'), L('后视镜擦亮了。', 'Polished his mirror.'), L('坐稳，还早。', 'Relax. We\'re early.')], EVERY = 9; // 隔几秒才说一句

export default class RoadDriver {
  static order = 500;
  constructor(E) { this.E = E; this.up = 0; this.cd = 0; this.k = 0; this.n = 0; }
  build() {
    const E = this.E, M = E.van.model; if (E.run.kit.shell === 'roadster') { M.seat('driver'); return; }
    M.window?.(true); const o = (this.o = new THREE.Group()), m = (this.m = bust('driver', 'drive')), face = suitFace('driver'); m.scale.setScalar(face?.window ?? .65); this.sink = face?.windowSink ?? 0; o.add(m); o.position.set(.86, 1.44, 1.39); M.body.add(o); this._sit(0);
  }
  start() { this.E.floatVan(L('车神：坐稳了。', 'Wheels: Buckle up.'), 'info', 1); }
  near() { this.n++; this.up = 1; if (this.cd > 0 || this.E.over) return; this.cd = EVERY; if (!this.E.say.screen.busy) this.E.floatVan(SAY[this.k++ % SAY.length], 'info', 0.95); }
  update(dt) { this.cd -= dt; this.up = Math.max(0, this.up - dt / 0.9); if (this.o) this._sit(dt); }
  /** 平时半个身子在窗里，擦过车就探出来往后看一眼、挥一下 */
  _sit(dt) {
    const E = this.E, v = E.van, k = Math.sin(clamp(this.up, 0, 1) * Math.PI) ** 0.6; this.st = damp(this.st || 0, clamp(v.steer || 0, -1, 1), 7, dt); this.o.position.x = 0.86 + k * 0.14; this.o.position.y = 1.44 - this.sink * (1 - k) + Math.sin((E.t || 0) * 6) * 0.012;
    this.o.rotation.z = -0.3 - k * 0.35 + this.st * 0.1; this.m.rotation.y = 0.35 + k * 1.9; this.m.rotation.x = 0.06 + Math.sin(this.up * 30) * 0.12 * k;
  }
}
