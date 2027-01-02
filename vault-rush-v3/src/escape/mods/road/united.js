// 路上「一条心」：伙计从车窗探出半截身子，拖鞋、面碗、枕头轮着往后扔，砸中身后 6～24 米里最近那辆警车，打滑 2.5 秒。
// 一个伙计六秒扔一样，每多一个快 0.8 秒，最快三秒。看得见的最多两个（车神坐了驾驶座就只有副驾驶那边一个），其余的在车里递东西。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { ROAD, VAN_WINDOW as WIN } from '../../../data/tune.js';
import { clamp, damp } from '../../../core/util.js';
import { tuneOf } from '../../../art/castSkin.js';
import { skinned, suitFace, CREW_KIND as KIND } from '../../../art/characterCast.js';
import { bust, noodles, pillow, slipper } from '../../../art/kitCrew.js';

const K = ROAD.united;
/** 坐哪儿 [x, y, z, 往外歪几弧度]：面包车从两边门窗探出来；小跑车敞篷，坐直了往后扔 */
const SEAT = { van: [[-0.86, 1.43, 1.39, 0.62], [0.86, 1.43, 1.39, -0.62]], roadster: [[-0.38, 0.98, -0.3, 0]] };
/** 扔什么：模型、砸中的声音、砸中喊什么、碎出来的颜色 */
const STUFF = [
  { id: 'slipper', make: slipper, snd: 'slap', say: L('拖鞋糊脸！', 'Slipper to the windshield!'), col: '#ff8fa3' },
  { id: 'noodles', make: noodles, snd: 'oil', say: L('请你吃面！', 'Noodles, on the house!'), col: '#ffd27a' },
  { id: 'pillow', make: pillow, snd: 'hushpuff', say: L('枕头送到，晚安！', 'Pillow delivered. Good night!'), col: '#ffffff' },
];

export default class RoadUnited {
  static order = 500;
  constructor(E) { this.E = E; this.crew = E.run.kit.crew; this.cd = 2.5; this.k = 0; this.fly = []; this.seats = []; this.n = { thrown: 0, hit: 0 }; }
  /** 几秒扔一回 */
  get every() { return Math.max(K.min, K.every - K.per * (this.crew.length - 1)); }
  build() {
    const E = this.E; for (const o of STUFF) o.pool = E.dyn.def('road_' + o.id, o.make, 3); const at = E.run.kit.shell === 'roadster' ? SEAT.roadster : SEAT.van, who = this.crew.filter((c) => c.id !== 'driver').slice(0, this.crew.some((c) => c.id === 'driver') ? 1 : at.length);
    if (who.length) E.van.model.window?.(true); this.pool = STUFF.map((o) => o.pool);
    who.forEach((c, i) => {
      const [x, y, z, lean] = at[i], o = new THREE.Group(), kind = KIND[c.id] || 'runner', m = bust(kind), face = lean && suitFace(kind);
      const [inset, dip, size] = lean && skinned(kind) && tuneOf(kind).window || face && WIN.fit[kind] || [0, 0];
      if (lean) m.scale.setScalar(size ?? face?.window ?? .68);
      m.rotation.set(0, Math.PI, 0); o.add(m); o.position.set(x, y, z); E.van.model.body.add(o); this.seats.push({ o, m, x: x + Math.sign(lean) * inset, y, z, lean, dip, shift: face ? WIN.shift : 0, ph: i * 2.1, up: 0, sw: 0 }); this._sit(this.seats[i], 0);
    });
  }
  start() { if (this.crew.length) this.E.floatVan(L('伙计都探出头了！', 'The crew leans out!'), 'info', 0.95); }
  /** 身后够得着的、最近的、还没在打滑的那辆 */
  _pick() { const E = this.E; let b = null, bd = 1e9; for (const p of E.police.list) { if (p.mode === 'wreck' || p.mode === 'parked' || p.slip > 0) continue; const d = E.van.s - p.s; if (d >= K.range[0] && d <= K.range[1] && d < bd) { bd = d; b = p; } } return b; }
  update(dt) {
    const E = this.E; this.cd -= dt; for (const q of this.seats) this._sit(q, dt); for (let i = this.fly.length - 1; i >= 0; i--) if ((this.fly[i].t -= dt) <= 0) this._hit(this.fly.splice(i, 1)[0]);
    if (E.over || this.cd > 0 || !this.crew.length || E.van.tumble) return; const p = this._pick(); if (p) this._throw(p);
  }
  _throw(p) {
    const E = this.E, v = E.van, i = this.k % STUFF.length, q = this.seats[this.k % Math.max(1, this.seats.length)], side = q ? -Math.sign(q.x) : 1; /* 模型的 +X 是左边，路面的 +x 是右边 */ this.k++; this.n.thrown++; this.cd = this.every; if (q) q.sw = 1;
    const s0 = v.s + 0.6, x0 = v.x + side * 1.5, y0 = 2 + v.h, gap = s0 - p.s, T = clamp(0.42 + gap * 0.016, 0.45, 0.85); // 抛一条弧线，正好落在它的前挡风上
    E.bodies.add(this.pool[i], s0, x0, y0, { vs: p.v - gap / T, vx: (p.x + p.vx * T * 0.5 - x0) / T, vy: (p.y + 1.35 - y0) / T + 11 * T, spin: 8, life: T + 1.1, lift: 0.2, bounce: 0.25, scale: 1.7 }); this.fly.push({ p, t: T, i }); E.audio.play('whoosh', { vol: 0.55, rate: 1.25 });
  }
  _hit({ p, i }) {
    const E = this.E, o = STUFF[i]; if (p.mode === 'wreck' || p.mode === 'parked' || E.over) return; this.n.hit++; p.slip = Math.max(p.slip, K.slip); p.cash = false; p.mode = 'tail'; p.t = 0; E.audio.play(o.snd, { vol: 0.8 }); E.audio.play('policespin', { vol: 0.6 });
    E.fx.emit('dust', p.s + 1.2, p.x, 1.2, 9, { drag: 0.6, speed: 3.5, color: o.col }); E.fx.emit('star', p.s + 1, p.x, 1.7, 5, { drag: 0.6, speed: 3 }); E.floatVan(o.say, 'good', 1.05);
  }
  /** 探着身子一颠一颠；扔的那一下整个人往后甩 */
  _sit(q, dt) {
    const E = this.E; q.sw = Math.max(0, q.sw - dt / 0.5); q.up = damp(q.up, E.over ? 0.35 : 1, 5, dt); const s = Math.sin(q.sw * Math.PI), t = (E.t || 0) * 5 + q.ph, l = Math.sign(q.lean); // 收尾时缩回去一半
    q.o.position.set(q.x + l * (1 - q.up) * 0.5, q.y + Math.sin(t) * 0.02 - q.dip * (1 - WIN.lift * s * s), q.z + q.shift * s);
    q.o.rotation.z = q.lean * (0.85 + 0.15 * Math.sin(t * 0.5)) + l * s * 0.18; q.m.rotation.x = -s * 0.75 + Math.sin(t * 0.7) * 0.05; q.m.rotation.y = Math.PI + l * 0.35 * s;
  }
}
