// 路上的拖斗：跟在车后面，撞它也算撞你（挨撞多两成已经在 game/kit.js 里乘过）。车要报废、被逼停的时候它替你挡最后一下：
// 崩断、翻滚、砸翻后面最近那辆警车，车况回到三成半，斗里的货全没了。一单只有一个。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { KIT } from '../../../data/tune.js';
import { trailerProp } from '../../../art/kitWorld.js';
import { cashGeo, cashMat, goldGeo, goldMat, lootMesh } from '../../../art/loot.js';
import { Trailer } from '../../tow.js';
import { clamp, money } from '../../../core/util.js';

const K = KIT.trailer, BIG = [['statue', 0.42, 0.9], ['pallet', 0.72, 1], ['piano', 0.62, 1.1], ['atm', 0.62, 0.8], ['safe', 0.72, 0.8]]; // 斗里摆得下的大件：缩到几成、占多长

export default class RoadTrailer {
  static order = 200;
  constructor(E) { this.E = E; this.tow = null; this.saved = false; this.value = 0; this.t = 0; }
  /** 斗里的货现在值多少：路上掉过货的，按同样的成数打折 */
  get worth() { const E = this.E; return Math.round(this.value * (E.run.whole?.mul ?? 1) * E.remain); }
  build() {
    const E = this.E; this.load = E.run.cargo.filter((c) => c.box === 'trailer' && !c.free); this.value = this.load.reduce((a, c) => a + c.value, 0);
    this.tow = new Trailer(E, { len: 2.6, hw: 0.95, gap: 0.5, lag: 0.25, hurt: K.hurt, h: 1.2, make: () => { const g = trailerProp(); this._pile(g.userData); return g; } });
  }
  /** 斗里看得见的货：大件靠前，剩下的按占的地方码成钞票和金条 */
  _pile({ cargo, size }) {
    const n = {}; for (const c of this.load) n[c.type] = (n[c.type] || 0) + (c.n || 1); let zf = size.z / 2; const zb = -size.z / 2, M = new THREE.Matrix4(), add = (m) => { m.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.userData.loot = true; } }); cargo.add(m); return m; };
    for (const [type, s, len] of BIG) for (let i = Math.min(2, n[type] || 0); i > 0 && zf - zb > len; i--) { const m = lootMesh(type, { skin: this.E.run.skin, seed: 1 }); m.scale.setScalar(s); m.position.set(0, 0, zf - len / 2); add(m); zf -= len; }
    const rest = this.load.reduce((a, c) => a + (BIG.some((b) => b[0] === c.type) ? 0 : c.slots), 0), gold = Math.min(18, n.gold || 0), cash = Math.min(72, Math.round(rest * 8)), row = Math.max(1, Math.floor((zf - zb) / 0.24)); this.im = [];
    const fill = (geo, mat, N, x0, cols, dx, dy) => { if (!N) return; const m = new THREE.InstancedMesh(geo, mat, N); m.receiveShadow = true; for (let i = 0; i < N; i++) { const c = i % cols, r = Math.floor(i / cols) % row, l = Math.floor(i / cols / row); m.setMatrixAt(i, M.makeRotationY(Math.sin(i * 3.7) * 0.12).setPosition(x0 + dx * (c + 0.5), 0.02 + l * dy, zb + 0.24 * (r + 0.5))); } add(m); this.im.push([m, N]); };
    fill(cashGeo, cashMat, cash, -size.x / 2, gold ? 3 : 4, 0.4, 0.125); fill(goldGeo, goldMat, gold, 0.42, 1, 0.3, 0.14);
  }
  start() { this.E.audio.play('hook', { vol: 0.6 }); }
  update(dt) {
    const E = this.E; if (!this.tow) return; this.t += dt; this.tow.update(dt); if (this.tow.on) for (const [m, n] of this.im) m.count = E.remain > 0.02 ? Math.max(1, Math.round(n * E.remain)) : 0;
  }
  /** 身后几米内最近的一辆警车 */
  _behind(s) { let b = null, bd = K.back; for (const p of this.E.police.list) { if (p.mode === 'wreck' || p.mode === 'parked') continue; const d = s - p.s; if (d > -2 && d < bd) { bd = d; b = p; } } return b; }
  dying(kind) {
    const E = this.E, van = E.van, t = this.tow; if (!t?.on || this.saved) return false; this.saved = true; const lost = Math.min(this.worth, Math.max(0, E.gross - E.run.lost)), cop = this._behind(t.s), at = [t.s, t.x];
    t.drop(van.v * 0.5, cop ? clamp((cop.x - t.x) * 3, -6, 6) : -Math.sign(t.x || 1) * 2); E.run.lost += lost; van.hp = van.maxHp * K.save; van.inv = K.inv; van.flat = 0; van.v = Math.max(van.v, 16); if (kind === 'box') { van.v = Math.max(van.v, van.top0 * 0.8); for (const p of E.police.list) if (p.mode !== 'wreck' && Math.abs(p.s - van.s) < 9) p.vx += Math.sign(p.x - van.x || 1) * 7; }
    if (cop) E.police._damage(cop, K.dmg, Math.sign(cop.x - van.x) || 1, L('拖斗砸中', 'Trailer Delivered')); van.setRemain(E.remain); E.hud.lose();
    E.audio.play('cablecut'); E.audio.play('crash', { vol: 0.8, rate: 0.85 }); E.fx.emit('dust', at[0], at[1], 0.8, 16, { drag: 0.5, speed: 6, color: '#c99a5c' }); E.fx.emit('cash', at[0], at[1], 1.2, 26, { drag: 0.6, speed: 7, up: 6, life: 2.4 }); E.debris(at[0], at[1], 0.8, 3, van.v * 0.5);
    E.slow(0.3, K.slow); E.engine.shake(0.7); E.cam.punch(5); E.floatVan(lost ? L(`拖斗替你挡了 -${money(lost)}`, `The trailer took it −${money(lost)}`) : L('拖斗替你挡了！', 'The trailer took it!'), 'gold', 1.35); return true;
  }
  dispose() { this.tow?.dispose(); for (const [m] of this.im || []) m.dispose(); }
}
