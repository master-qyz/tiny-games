// 鉴宝放大镜：进门就挑好三处真品（怎么挑在 real.js），拿到贵六成；其余的货少收 8%（price 钩子里填 f.loupe）。
// 看得见的那几处套一圈慢慢转的金光（三处一个 InstancedMesh、一次绘制）；还盖着的房间只在盖板上画一枚放大镜，不说是什么。伙计把那三处留给你最后拿。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { LOOT } from '../../../data/loot.js';
import { KIT, PRICE } from '../../../data/tune.js';
import { loupeRing } from '../../../art/kitWorld.js';
import { monocle, wear } from '../../../art/kitHero.js';
import { pickReal } from './real.js';

const K = KIT.loupe, _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), UP = Math.round((PRICE.real - 1) * 100);

export default class Loupe {
  static order = 430;
  constructor(S) { this.S = S; this.spots = []; this.n = { got: 0 }; }
  build() {
    const S = this.S, V = S.level, room = (o) => S.areas?.at(o.x, o.z)?.id ?? 'hall', v = (t) => LOOT[t].value, all = [];
    for (const a of V.arts) if (!a.fake) all.push({ kind: 'art', v: v('painting'), room: room(a), x: a.x - Math.sin(a.yaw) * 0.3, y: a.top.y + 0.35, z: a.z - Math.cos(a.yaw) * 0.3, yaw: a.yaw, r: 1.6, up: true, own: a, live: () => !a.taken });
    for (const c of V.cases) all.push({ kind: 'case', v: v('jewel'), room: room(c), x: c.x, y: 0.05, z: c.z, r: 1.7, own: c, live: () => !c.done });
    for (const b of V.boxes) if (!b.fake) all.push({ kind: b.safe ? 'safe' : 'box', v: v(b.type), room: room(b), x: b.x + Math.sin(b.yaw) * 0.12, y: b.y, z: b.z + Math.cos(b.yaw) * 0.12, yaw: b.yaw, r: b.safe ? 1 : 0.62, up: true, own: b, live: () => !b.done && b.claim !== 'jack' });
    for (const u of V.shelves) if (u.kind === 'gold') all.push({ kind: 'gold', v: v('gold') * u.n, room: room(u), x: u.x, y: 0.05, z: u.z, r: 2, own: u, live: () => u.n > 0 });
    this.spots = pickReal(all, S.rng, { n: K.n, rooms: K.rooms, art: S.run.night?.manifest === 'art' }); this.spots.forEach((s, i) => { s.told = s.got = false; s.own.src = { ...s.own.src, real: i + 1 }; }); // 记号跟着来源走：谁拿、怎么开出来的都认得
    const g = loupeRing(); this.ring = new THREE.InstancedMesh(g.geometry, g.material, K.n); this.ring.userData.solo = true; this.ring.frustumCulled = false; this.ring.castShadow = false; S.scene.add(this.ring); this._place(0); wear(S.player.ch, 'head', monocle(), { x: 0.125, y: 0.322, z: 0.355, ry: 0.36 });
    S.api.crew.late = (x, z) => this.spots.some((s) => !s.got && s.live() && Math.hypot(s.x - x, s.z - z) < 1.2);
  }
  start() { for (const s of this.spots) if (!this._open(s)) this.S.api.rooms?.mark?.(s.room, 'loupe'); }
  price(f) { f.loupe = true; }
  took(it, by, src) {
    const s = src?.real && this.spots[src.real - 1]; if (!s) return; it.m.real = true; if (s.got) return; s.got = true; this.n.got++; const S = this.S;
    S.ui.floatAt(_p.set(s.x, 2.6, s.z), S.camera, by === 'me' ? L(`真货！+${UP}%`, `The real thing! +${UP}%`) : L('伙计拿走了真货', 'Your crew got the real one'), 'gold', 1.2); S.audio.play('sparkle'); S.fx.emit('star', _p.set(s.x, Math.max(1, s.y), s.z), 16, { speed: 2.4, up: 2.6 });
  }
  _open(s) { const R = this.S.api.rooms; return !R || s.room === 'hall' || R.isOpen(s.room); }
  _place(t) {
    for (let i = 0; i < K.n; i++) {
      const s = this.spots[i], on = s && this._open(s) && s.live(), k = on ? s.r * (1 + Math.sin(t * 2.4 + i * 2) * 0.04) : 0; if (!on) { this.ring.setMatrixAt(i, _m.makeScale(0, 0, 0)); continue; }
      if (s.up) _e.set(Math.PI / 2, s.yaw, t * 0.8, 'YXZ'); else _e.set(0, t * 0.8, 0, 'YXZ'); this.ring.setMatrixAt(i, _m.compose(_p.set(s.x, s.y, s.z), _q.setFromEuler(_e), _s.set(k, k, k)));
    } this.ring.instanceMatrix.needsUpdate = true;
  }
  update() {
    const S = this.S, P = S.player.pos; this._place(S.t); for (const s of this.spots) if (!s.told && s.live() && this._open(s) && Math.hypot(s.x - P.x, s.z - P.z) < K.see) { s.told = true; S.audio.play('sparkle', { vol: 0.8 }); }
  }
}
