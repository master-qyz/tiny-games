// 关灯展厅（博物馆二档起）：整栋楼关了灯，摄像头和激光也跟着断电；多出一个打手电的在大厅里转。手电照到哪儿，就是他看到哪儿：很远、很窄。
// 你身边三米看得清，货自己发亮。柱子、雕塑后头光照不过去，站那儿等他转身。铃一响灯就亮，他和别的保安一样追。
// 和停电不同晚（data/deals.js 的 NOT_WITH）。黑是 heist/light.js 的 dim，这里只管开头关掉、响铃打开。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { HAZARD, TIER } from '../../../data/tune.js';
import { TIERS } from '../../../data/spots.js';
import { damp } from '../../../core/util.js';
import { First, hit } from './first.js';

const T = TIER.dark, RIM = 2.4, BACK = 0.55, DEEP = 0.46, ENV = 0.62, POSE = { action: 'none', lean: 0.04 }; // 货的轮廓光提到几倍；整张画面的曝光、天光再收几成（比停电浅：要在里头走一整晚）；灯亮回来先啪地亮到几成（剩下的跟着上来，前后半秒多）
/** 地上一圈奶白的亮：中间亮、边上没，叠在地面上，不加灯 */
function pool(r) { const g = new THREE.CircleGeometry(r, 40).rotateX(-Math.PI / 2), n = g.attributes.position.count, c = new Float32Array(n * 3); c[0] = 1; c[1] = 0.86; c[2] = 0.62; g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }

export default class DarkHall {
  static order = 300;
  constructor(S) { this.S = S; this.on = false; this.k = 0; this.g = null; this.seen = false; this.n = { seen: 0 }; this.first = new First(S, 'dark', { ic: 'rm_guard', near: 9, sec: 1.6, at: () => this.g && { x: this.g.x, z: this.g.z, y: 2.75 } }); }
  build() {
    const S = this.S, G = S.grid, way = (S.level.map.tiers || TIERS[S.run.map]).dark.ways[0].map(([x, z]) => ({ x: G.X(x), z: G.Z(z) })), [a, b] = way; this.on = true; this.k = 1;
    this.g = S.guards.spawn('guard', a.x, a.z, { state: 'patrol', way, range: T.range, half: T.half, yaw: Math.atan2(b.x - a.x, b.z - a.z) }); this._beam(this.g); for (const g of S.guards.list) if (g !== this.g && g.fan) this._beam(g); // 今晚人人打手电；看多远不变，只有多出来的这个看得远
    const m = (this.disc = new THREE.Mesh(pool(T.glow), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false }))); m.name = 'tier:dark'; m.renderOrder = 1; m.frustumCulled = false; m.userData.solo = true; S.scene.add(m);
    S.light.dimK = T.dim; S.light.dim(T.dim); S.haz.power(false); this.ex0 = S.light.look0.exposure; this.env0 = S.light.env0; this._deep(1);
  }
  /** 光压暗只管灯，这里管整张画面：不收曝光的话，暖色的木地板看着还是亮堂堂的 */
  _deep(k) { if (k < 0.002) k = 0; if (k === this.dk) return; this.dk = k; const l = this.S.light; l.look.exposure = this.ex0 * (1 - DEEP * k); l.env0 = this.env0 * (1 - ENV * k); }
  start() { this.first.start(); }
  /** 扇形改成一束光：叠加在地上，近处最亮 */
  _beam(g) { const m = g.fan.mat; m.blending = THREE.AdditiveBlending; m.opacity = 1; const c = g.fan.col, n = c.length / 4; for (let i = 1; i < n; i++) c[i * 4 + 3] = i === 1 || i === n - 1 ? 0.04 : 0.34; g.fan.geo.attributes.color.needsUpdate = true; g.torch = true; }
  /** 走路、认人都是引擎那一套，只把颜色换成手电的淡黄；盯上你的时候照样发红 */
  drive(g, dt, d) { if (!g.torch || g.state !== 'patrol' || !this.on) return null; this.S.guards._patrol(g, dt, d); const s = Math.max(0, g.see); g.fan.mat.color.setRGB(1, 0.92 - s * 0.85, 0.62 - s * 0.6); return POSE; }
  update(dt) {
    const S = this.S, P = S.player; this.first.update(dt); this.k = damp(this.k, this.on ? 1 : 0, this.on ? 9 : 5, dt); this._deep(this.k); if (this.on) S.items.rim(RIM + Math.sin(S.t * 2.2) * 0.3);
    const m = this.disc, on = this.k > 0.02 && !P.hidden; if (m.visible !== on) m.visible = on; if (on) { m.position.set(P.pos.x, 0.035, P.pos.z); m.material.opacity = this.k * 0.4; }
  }
  /** 他喊的话换一句：你是被手电照着的 */
  noise(n) { if (!this.seen || n.kind !== 'spotted') return; this.seen = false; n.text = L('手电照到你了！', 'Caught in the torchlight!'); }
  guard(g, what) { if (what !== 'seen' || !g.torch || !this.on) return; this.seen = true; this.n.seen++; hit(this.S, this.first, 'dark', { sec: HAZARD.spotted }); }
  /** 铃响：啪，灯全亮。激光今晚不再通电——人在逃命，不添新花样 */
  alarm() { this.first.end(); if (!this.on) return; const S = this.S; this.on = false; S.light.dimK = Math.max(S.light.dimK, BACK); S.light.dim(1); S.items.rim(1); S.audio.play('lightson'); }
  leave() { this.first.end(); }
  dispose() { this.S.items.rim(1); }
}
