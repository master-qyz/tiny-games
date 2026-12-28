// 老物件绑在车顶上带回家：倒扣的铜锅、鸟笼、鱼缸……没装上车的那晚，车顶就是空的。
// 纯好看，不改驾驶。绑带、跟着车身弹是 van.roofLoad 管的；摆法和银行里绑上去那一刻一样（heist/mods/relic/base.js 的 _roof）
import * as THREE from 'three';
import { toyMat } from '../../../art/materials.js';
import { relicGeo, RELIC_SHAPE } from '../../../art/relics.js';

export default class Relic {
  static order = 241;
  constructor(E) { this.E = E; }
  build() {
    const E = this.E, r = E.run.relic; if (r?.state !== 'van') return;
    const s = RELIC_SHAPE[r.id] || RELIC_SHAPE.pot, [x, y, z, rx, ry] = s.roof, m = new THREE.Mesh(relicGeo(r.id), toyMat), box = new THREE.Group(); box.name = 'relic'; // 几何是共享的，离场不用管
    m.castShadow = true; m.position.set(x, y, z - (s.size?.[2] < 1.2 ? 1.15 : 0)); m.rotation.set(rx, ry, 0); box.add(m); E.van.model.roofLoad(box); // 小件靠车尾绑：镜头在车后头，看得见
  }
}
