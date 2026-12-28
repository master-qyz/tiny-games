// 拖斗：总车位翻倍（game/kit.js 里算），这里切成两箱：车厢一半、拖斗一半。拖斗停在车右边，自己一个装货口。
// 从车尾卸：先装车厢，满了进拖斗，两箱都满就挑踢掉的货更不值钱的那一箱；站在拖斗尾卸只进拖斗。镇店货永远进车厢。
// 开走时拖斗甩到车尾后面挂上。路上那一半（挡最后一下）在 escape/mods/road/trailer.js。
import { L } from '../../../i18n.js';
import { KIT } from '../../../data/tune.js';
import { clamp, easeInOut } from '../../../core/util.js';
import { itemValue } from '../../../game/price.js';
import { trailerProp } from '../../../art/kitWorld.js';

const K = KIT.trailer, DX = 3.3, HALF = 1.32, OPEN = -2.1, EPS = 1e-6;

export default class Trailer {
  static order = 505; // 排在招牌后面：空心球改过车位、一口气记过价，才好挑装哪一箱
  constructor(S) { this.S = S; this.n = { van: 0, back: 0 }; }
  build() {
    const S = this.S, G = S.grid, v = G.van, o = (this.o = trailerProp()), U = o.userData; this.x = v.x + DX; o.position.set(this.x, 0, v.rear - HALF); o.rotation.y = Math.PI; U.gate.rotation.x = OPEN; S.scene.add(o); o.updateMatrixWorld(true);
    G.solidBox(this.x - 0.98, v.rear - 2 * HALF, this.x + 0.98, v.rear - 0.02, { tag: 'van', h: 1.2 }); S.refreshPaths(); this.T = S.van.split('trailer', 1 / K.slots, { x: this.x, rear: v.rear, y: 1.15, r: 0.86 }, U.cargo, U.size);
    S.bus.on('loaded', (c) => { c.box ? this.n.back++ : this.n.van++; if (c.box && !this.told) { this.told = true; S.ui.floatAt({ x: this.x, y: 2.2, z: v.rear }, S.camera, L('装进拖斗', 'In the trailer'), 'good', 0.9); } if (!c.preview) this.bounce = 1; });
  }
  start() { this.S.audio.play('hitch', { delay: 0.3, rate: 0.8 }); }
  /** 装哪一箱。只写 c.box；点名要拖斗的照办（镇店货除外） */
  loaded(c, opt) {
    const V = this.S.van, T = this.T; if (!T || c.free) return; if (c.trophy) { c.box = null; return; } if (opt.box === 'trailer') { c.box = 'trailer'; return; }
    if (V.cap - V.used >= c.slots - EPS) { c.box = null; return; } if (T.cap - T.used >= c.slots - EPS) { c.box = 'trailer'; return; }
    c.value = itemValue(c.base, c.item, c.m, V); c.box = null; const a = V._plan(c, opt.rest); c.box = 'trailer'; const b = V._plan(c, opt.rest); if (!b || (a && a.lose <= b.lose)) c.box = null;
  }
  update(dt) {
    const S = this.S, o = this.o, v = S.grid.van; this.bounce = Math.max(0, (this.bounce || 0) - dt * 5); if (S.phase !== 'leaving') { o.position.y = -Math.sin(this.bounce * Math.PI) * 0.035; return; }
    const t = S.leaveT, k = easeInOut(clamp(t / 0.4, 0, 1)); if (!this.gone) { this.gone = true; this.z0 = S.van.root.position.z; S.audio.play('hitch'); } // 收起尾板，甩到车屁股后面，跟着走
    o.userData.gate.rotation.x = OPEN * (1 - k); o.position.set(v.x + DX * (1 - k), Math.sin(k * Math.PI) * 0.25, v.rear - HALF + (HALF + 2.2) * k + (S.van.root.position.z - this.z0)); o.userData.wheels.rotation.x -= (S.van.speed * dt) / 0.36;
  }
}
