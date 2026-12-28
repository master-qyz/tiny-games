// 假画（珠宝交易行二档起）：几幅是昨天刚画的，只值半成。真的画框包着四只铜角、挂得正；假的没包角、歪着四度，颜料没干，跟前地上滴着几点（侧墙上的画只看得见一条边，也认得出来）。
// 票签上照写真画的价——看走眼就白扛一趟。
// 哪几幅是假的由发牌定（game/deal.js 的 forge），价钱由公式乘（PRICE.fake）；这里管看得出来、拿下来怎么说。假画不怕磕、不怕扔。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { RULE } from '../../../data/tune.js';
import { cachedGeo, cachedMesh, box, cyl } from '../../../art/kit.js';
import { texMat, textTex, toyMat, fitText } from '../../../art/materials.js';
import { First, hit, point } from './first.js';

const TILT = (RULE.fakeart.tilt * Math.PI) / 180, W = 1.3, H = 1.0, _v = new THREE.Vector3(); // 画框外沿多宽多高，和 art/loot.js 的 painting 一样

/** 真画的四只铜包角：两条直边夹一块斜角，各一颗铆钉。原点在画框底边正中 */
export const copperCorners = () => cachedGeo('tier_corners', (k) => {
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) k.at({ x: sx * W / 2, y: H / 2 + sy * H / 2, sx, sy }, (q) => {
    q.add(box(0.27, 0.105, 0.15, 0.014), '#d9743a', 'metal', { x: -0.115, y: -0.036, z: 0.028 }); q.add(box(0.105, 0.27, 0.15, 0.014), '#d9743a', 'metal', { x: -0.036, y: -0.115, z: 0.028 }); q.add(box(0.13, 0.13, 0.1, 0), '#f0a468', 'metal', { x: -0.092, y: -0.092, z: 0.036, rz: Math.PI / 4 });
    for (const [x, y] of [[-0.205, -0.036], [-0.036, -0.205]]) q.add(cyl(0.021, 0.021, 0.02, 6, 0), '#ffe0b0', 'brass', { x, y, z: 0.096, rx: Math.PI / 2 });
  });
});
/** 没干的颜料滴在地上。原点在画的正下方，朝 +Z 是屋里 */
export const wetPaint = () => cachedMesh('tier_drips', (k) => {
  for (const [x, z, r, c] of [[-0.2, 0.14, 0.17, '#e8472b'], [0.13, 0.05, 0.13, '#2f8fc4'], [0.3, 0.26, 0.095, '#ffc23d'], [-0.02, 0.36, 0.08, '#2f8fc4'], [-0.4, 0.34, 0.065, '#ffc23d'], [0.44, 0.06, 0.055, '#e8472b']]) k.add(cyl(r, r * 0.92, 0.014, 12, 0), c, 'gloss', { x, y: 0.007, z, sz: 0.82, ao: 0 });
}, { cast: false });
/** 放大镜底下的灰章 */
const stampTex = (g, w, h) => { const c = '#6d7478'; g.translate(w / 2, h / 2); g.rotate(-0.12); g.strokeStyle = c; g.lineWidth = h * 0.055; g.strokeRect(-w * 0.42, -h * 0.34, w * 0.84, h * 0.68); g.lineWidth = h * 0.02; g.strokeRect(-w * 0.38, -h * 0.28, w * 0.76, h * 0.56); fitText(g, L('赝品', 'FAKE'), 0, h * 0.02, w * 0.7, h * 0.46, { color: c, weight: 900 }); };

export default class FakeArt {
  static order = 300;
  static words = [L('赝品', 'FAKE')];
  constructor(S) { this.S = S; this.fakes = []; this.reals = []; this.n = { fake: 0, real: 0 }; this.first = new First(S, 'fakeart', { ic: 'art', near: 3.4, at: () => this._near() }); }
  build() {
    const S = this.S, lens = !!S.run.kit.has.loupe; for (const a of S.level.arts) {
      if (!a.fake) { this.reals.push(a); const m = new THREE.Mesh(copperCorners(), toyMat); m.name = 'tier:corners'; m.castShadow = false; m.receiveShadow = true; a.mesh.add(m); continue; }
      a.mesh.rotation.z += (this.fakes.length & 1 ? -1 : 1) * TILT; this.fakes.push(a); const w = wetPaint(); w.position.set(a.x, 0, a.z); w.rotation.y = a.yaw; S.scene.add(w); S.areas.own(w, a.x, a.z); if (!lens) continue;
      const st = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.49), texMat('tier_fake', () => textTex(512, 256, stampTex), { transparent: true, rough: 0.9, polygonOffset: true })); st.position.set(0, H / 2, 0.075); st.name = 'tier:stamp'; a.mesh.add(st); // 带着放大镜：一眼看穿，盖个灰章
    }
  }
  start() { this.first.start(); }
  _near() { return point(this.S, this.fakes.filter((a) => !a.taken), (a) => a.top.y + 1.75); }
  /** 头一晚教他认：把记号写在提示上。以后不写 */
  prompt(t) { const a = this.first.mine && t.kind === 'art' && t.rd === 1 && this.S.level.arts.find((q) => Math.abs(q.x - t.x) < 0.6 && Math.abs(q.z - t.z) < 0.6); if (a) t.sub = a.fake ? L('没包角，颜料还没干', 'No corners, wet paint') : L('四只铜包角', 'Copper corners'); }
  took(it, by, src) {
    if (src?.kind !== 'art') return; const S = this.S, me = by === 'me';
    if (!src.fake) { this.n.real++; if (me) { S.floatP(L('真迹！', 'The real deal!'), 'gold', 1.15); S.audio.play('sparkle', { vol: 0.7 }); S.fx.emit('star', _v.set(S.player.pos.x, 1.7, S.player.pos.z), 8, { speed: 1.8, up: 2 }); } return; }
    it.m.fake = true; this.n.fake++; if (!me) return; S.floatP(L('背面写着：昨天刚画的', 'On the back: "Painted yesterday"'), 'info', 1.1); S.audio.play('paperflip'); hit(S, this.first, 'fakeart'); // 不罚钟、不出响声：白跑一趟就是代价
  }
  /** 假的不怕磕 */
  hurt(d, label, it) { return it?.m.fake ? 0 : undefined; }
  update(dt) { this.first.update(dt); }
  alarm() { this.first.end(); }
  leave() { this.first.end(); }
}
