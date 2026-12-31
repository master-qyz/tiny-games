// 路上的静态物：路障、锥桶、油桶、货摊、集装箱、落石、坡道、钉刺带、补给。撞上后变成翻滚的碎件。补给的光效归 goods.js。
import { createBarricade, spikeStrip, ramp, cone, barrel } from '../art/vehicles.js';
import { container } from '../art/city.js';
import { crate } from '../art/props.js';
import { moved, once, tint } from '../art/retint.js';
import * as SP from './setpieces.js';
import { Body, OBS } from './hull.js';
import { Kit, lathe, box } from '../art/kit.js';
import { CROSS, GOOD } from '../data/tune.js';
import { GOODS, Goods, finish } from './goods.js';

// 大场面一排排的锥桶只画一层锥面，白条和红漆共边，脚下借车流的接触影。
function showCone() {
  const k = new Kit(), at = [.05,.265,.415,.505,.595,.72];
  k.add(box(.46,.05,.46,0),'#33282a','rubber',{y:.025});
  for(let i=1;i<at.length;i++) {
    const line = at.slice(i-1,i+1).map(y=>[.19-(y-.05)*.23,y]);
    k.add(lathe(line,CROSS.art.cones,0,{smooth:true}),i%2 ? '#ff5320' : '#fff3d8','lit');
  }
  return k.mesh();
}

export const RAMP = { w: 4.4, h: 1.55, l: 7.6 };
/** 换几处颜色再用（几何只做一次，存着）。规矩见 goods.js：坏东西一律红黄，好东西用自己的颜色 */
const paint = (o, L, fn) => { o.traverse((m) => { if (m.isMesh) m.geometry = once('road_' + m.name, m.geometry, (g) => (fn ? moved(tint(g, L), fn) : tint(g, L))); }); return o; };
/** 路障本来是藏青条、蓝灯，远看跟氮气瓶一个颜色：换成红条、橙灯 */
const redBarricade = () => paint(createBarricade(), [['#24508f', '#d8361c', 'gloss'], ['#1f5cff', '#ff8a14', 'gloss', 0.995]]);
/** 坡面漆紫箭头，两侧边条当灯带 */
const goodRamp = () => paint(ramp(RAMP), [['#ffc23a', GOODS.ramp.color, 'lit']]);
/**
 * 钉刺带本来是黑底米白细条，三十米外就融进路面，只剩黄牌在说有它：换成红底黄条，钉子高一截，前后铺到和碰撞一样宽（1.3 米）。
 * 贴着地的东西远了只剩一条线，所以两头的红墩子拔成七十厘米高的小桩：远远看见两根红桩夹着一条红的。算不算轧上照旧（宽没变，半长在 spawn 里写死）
 */
const loudSpikes = () => paint(spikeStrip(6), [['#241a1a', '#e8301c', 'paint'], ['#fbecc9', '#ffc23a', 'paint'], ['#ffc23a', '#ffc23a', 'paint'], ['#e4eaea', '#fff1cf', 'gloss']], (v) => {
  const end = Math.abs(v.x) > 2.97 && v.y > 0.06; if (end && v.y > 0.127) { const c = Math.sign(v.x) * 3.05; v.x = c + (v.x - c) * 1.4; } v.y *= end ? 5 : 1.8; v.z *= end ? 1.2 : 2.4;
});
// dmg 伤害 / loss 掉货比例 / slow 撞后保留速度 / fly 是否飞走 / solid 撞不开
export const K = {
  cone: { make: cone, cap: 70, dmg: 0, loss: 0, slow: 0.992, fly: 1, spin: 12, y: 0.2 },
  barrel: { make: barrel, cap: 50, dmg: 3, loss: 0.003, slow: 0.95, fly: 1, spin: 9, y: 0.4, boom: true },
  crate: { make: crate, cap: 50, dmg: 3, loss: 0.004, slow: 0.93, fly: 1, spin: 8, y: 0.4, dust: '#c99a5c' },
  stall: { make: () => SP.stall(0), cap: 24, dmg: 6, loss: 0.012, slow: 0.82, fly: 1, spin: 4, y: 0.7, fruit: true },
  barricade: { make: redBarricade, cap: 50, dmg: 8, loss: 0.016, slow: 0.76, fly: 1, spin: 6, y: 0.5 },
  barrier: { make: () => SP.waterBarrier(0), cap: 60, dmg: 7, loss: 0.014, slow: 0.8, fly: 1, spin: 6, y: 0.4, splash: true },
  arrowL: { make: () => SP.arrowBoard(-1), cap: 8, dmg: 4, loss: 0.006, slow: 0.9, fly: 1, spin: 6, y: 0.9 },
  arrowR: { make: () => SP.arrowBoard(1), cap: 8, dmg: 4, loss: 0.006, slow: 0.9, fly: 1, spin: 6, y: 0.9 },
  rock: { make: () => SP.boulder(0), cap: 24, dmg: 12, loss: 0.028, slow: 0.62, fly: 1, spin: 5, y: 0.6, heavy: true, dust: '#c98a5c' },
  fallrock: { make: () => SP.boulder(1), cap: 26, dmg: 13, loss: 0.03, slow: 0.6, fly: 1, spin: 5, y: 0.6, heavy: true, dust: '#c98a5c' },
  cont: { make: () => container(2), cap: 16, dmg: 20, loss: 0.045, slow: 0.4, solid: true, heavy: true },
  ramp: { make: goodRamp, cap: 5 },
  spikes: { make: loudSpikes, cap: 10 },
  nitro: { make: (time) => finish(SP.nitroBottle(), 'nitro', time), cap: 8, pick: true },
  repair: { make: (time) => finish(SP.repairKit(), 'repair', time), cap: 6, pick: true },
};

// 路障共用的原模型有小灯、反光贴。只关道路这一份的自发光，保留漆色和金属高光。
for (const [kind, d] of Object.entries(K)) if (!GOODS[kind]) {
  const make = d.make; d.make = () => {
    const o = make(); o.traverse((m) => {
      if (!m.isMesh || !m.geometry.attributes.pbr) return;
      m.geometry = once('hazard_' + kind + m.name, m.geometry, (g) => {
        const q = g.clone(), a = q.attributes.pbr; for (let i = 0; i < a.count; i++) if (a.getZ(i) > 0) a.setZ(i, 0); return q;
      });
    }); return o;
  };
}

// 碰撞尺寸与模型外观脱钩：模型重做后差了几毫米，碰撞时机就会偏，这里固定为 V1 的数值 [宽, 高, 长]
const SIZE = { cone: [0.46000000834465027, 0.7200000289827585, 0.46000000834465027], barrel: [0.6466872096061707, 1.125, 0.6466872096061707], barricade: [3, 1.325099991634488, 0.7249590754508972], nitro: [0.7091, 1.5, 0.74], repair: [0.95, 0.9479, 0.44] }; // 补给只放大外观

/** 路障也是一个车身盒；推它不会让它“有速度”，只会挪开或飞走 */
class Prop extends Body { constructor() { super(OBS); } kick() {} }

export class Obstacles {
  constructor(g) {
    this.g = g; this.list = []; this.goods = new Goods(g);
    this.pools = {};
    this.marker = g.dyn.def('x_marker',showCone,K.cone.cap,{cast:false});
    for (const k in K) this.pools[k] = g.dyn.def('o_' + k, () => K[k].make(this.goods.time), K[k].cap);
    for (const k in SIZE) Object.assign(this.pools[k].size, { x: SIZE[k][0], y: SIZE[k][1], z: SIZE[k][2] });
    this.ramps = [];
  }
  hw(kind) { return this.pools[kind].size.x / 2; }
  spawn(it) {
    const g = this.g;
    if (it.kind === 'copcar') return g.police.park(it.s, it.x, it.yaw);
    const pool = (it.tag==='bench' || it.tag==='hay' ? g.ways?.art?.pools[it.tag] : null) || this.pools[it.kind];
    const def = K[it.kind], z = pool.size, sc = it.scale || 1;
    const o = Object.assign(new Prop(), { kind: it.kind, def, pool, s: it.s, x: it.x, y: 0, yaw: it.yaw || 0, scale: sc, hw: (z.x / 2) * sc, hl: (z.z / 2) * sc, h: z.y * sc, hh: (z.y * sc) / 2, dead: false, t: 0, fall: !!it.fall, spin: 0, fixed: !!def.solid, soft: it.kind === 'cone', mass: def.heavy ? 1.2 : 0.3 });
    if (it.tag==='tidy' || it.tag==='guide') o.pool = this.marker;
    if (it.kind === 'spikes') o.hl = 0.7;
    if (it.kind === 'ramp') { o.hw = RAMP.w / 2; o.hl = RAMP.l / 2; this.ramps.push(o); g.traffic?.clear(o.s, o.x, o.hw, o.hl); } if (def.pick || it.kind === 'ramp') this.goods.add(o);
    o.tag = it.tag || it.kind; o.past = false; o.slide = it.slide || null; if (o.slide) o.y = o.slide.y; // tag：算哪一样险情（beats.js 记着）；slide：从前车上掉下来的，边落边滑 { vs, vx, y }
    if (it.kind === 'fallrock' || it.fall) { o.wait = true; o.y = 60; o.hw *= 0.85; o.hl *= 0.85; }
    this.list.push(o); if (!def.pick && it.kind !== 'ramp' && it.kind !== 'spikes') g.solid.add(o); // 坡道、钉刺带是开上去的，补给是捡的，不占地方
    return o;
  }
  /** 坡道顶出的高度；只有从坡脚开上来才算 */
  ground(s, x) {
    for (const r of this.ramps) if (r.on && s > r.s - r.hl && s < r.s + r.hl && Math.abs(x - r.x) < r.hw + 0.7) return RAMP.h * ((s - r.s + r.hl) / RAMP.l);
    return 0;
  }
  pitch(s, x) { return this.ground(s, x) > 0.02 ? Math.atan(RAMP.h / RAMP.l) : 0; }

  update(dt) {
    const van = this.g.van;
    for (const o of this.list) {
      o.t += dt; o.hit = Math.max(0, o.hit - dt);
      if (o.s < van.s - 22) { o.dead = o.gone = true; if (o.kind === 'ramp') this.ramps = this.ramps.filter((r) => r !== o); continue; }
      if (o.slide) this._slide(o, dt);
      if(this.g.ways?.apart(o)) continue;
      const ds = o.s - van.s, dx = o.x - van.x; if (!o.past && ds < 5) { o.past = true; if (o.def.dmg || o.kind === 'ramp' || o.kind === 'spikes') this.g.beats.mark(o.tag); }
      if (o.def.pick) this._pickup(o, ds, dx, dt);
      else if (o.kind === 'fallrock' || o.fall) this._fall(o, ds, dt);
      else if (o.kind === 'ramp') this._ramp(o, ds, dx);
      else if (o.kind === 'spikes') this._spikes(o, ds, dx);
    }
    this.goods.update(dt);
  }
  /** 碰撞都算完再画：这一步被撞飞的不再出现在原地 */
  draw() {
    const g = this.g, L = this.list; let n = 0;
    for (const o of L) if (!o.dead) { if (!o.wait) { g.dyn.put(o.pool,o.s,o.x,o.y,o.yaw,0,0,o.scale); if(o.pool===this.marker) g.fx.blob(o.s,o.x,o.y,0,o.hw*2,o.hl*2); } L[n++] = o; } // 还在天上等着的不画
    L.length = n; this.goods.draw();
  }
  _pickup(o, ds, dx, dt) {
    o.yaw += dt * GOOD.turn; o.y = GOOD.lift + Math.sin(o.t * GOOD.wave) * GOOD.bob;
    if (Math.abs(ds) < 2.9 && Math.abs(dx) < 2.0 && this.g.van.h < 5) { o.dead = true; this.goods.take(o); }
  }
  _fall(o, ds, dt) {
    const g = this.g, van = g.van;
    const box = !!o.def.solid; if (o.wait) { if (ds < Math.max(18, van.v) * (box ? 2.7 : 1.75) + 6) { o.wait = false; o.vy = -2; } else { o.y = 60; return; } o.y = box ? 24 : 17; } // 箱子大，早一秒掉
    if (!o.landed) {
      const k = 1 - o.y / (box ? 40 : 26); g.fx.blob(o.s, o.x, 0, 0, 2.4 * o.scale * k, (box ? 6.4 : 2.4) * o.scale * k);
      o.vy -= 20 * dt; o.y += o.vy * dt; if (!box) o.yaw += dt * 4;
      if (o.y <= 0) { o.y = 0; o.landed = true; g.fx.emit('dust', o.s, o.x, 0.3, 9, { drag: 0.1, size: 0.9, speed: 4, color: '#d9a878' }); g.audio.play('land', { vol: 0.8 }); if (ds < 45) g.engine.shake(0.22); }
    }
  }
  /** 前车上掉下来的：落地、往前滑一段停住，没滑出路边 */
  _slide(o, dt) {
    const d = o.slide, w = this.g.track.half(o.s) - o.hw; d.vy = (d.vy || 0) - 20 * dt; o.y += d.vy * dt; if (o.y <= 0) { o.y = 0; if (d.vy < -3) this.g.fx.emit('dust', o.s, o.x, 0.2, 3, { drag: 0.2, speed: 2, size: 0.5, color: '#d9b98a' }); d.vy = d.vy < -3 ? -d.vy * 0.3 : 0; }
    const f = Math.exp(-1.7 * dt); d.vs *= f; d.vx *= f; o.s += d.vs * dt; o.x += d.vx * dt; if (Math.abs(o.x) > w) { o.x = Math.sign(o.x) * w; d.vx = 0; }
    if(this.g.ways?.has(o.s)) {
      const x=this.g.ways.clip(o.s,o.x,o.hw,o.branch ||= Math.sign(o.x));
      if(x!==o.x) { o.x=x; d.vx=0; }
    }
    if (d.vs < 0.4 && o.y === 0) o.slide = null;
  }
  _ramp(o, ds, dx) {
    const van = this.g.van;
    if (!o.on && ds < o.hl + 0.2 && ds > -o.hl) {
      if (Math.abs(dx) < o.hw + 0.5) { if (ds > o.hl - 2.4) o.on = true; else if (van.h < 0.6) { van.x = o.x - Math.sign(dx || 1) * (o.hw + van.hw); van.vx = -Math.sign(dx || 1) * 2; } }
    } else if (o.on && ds < -o.hl - 1) o.on = false;
  }
  _spikes(o, ds, dx) {
    const g = this.g, van = g.van;
    if (o.used || van.h > 0.4 || Math.abs(ds) > o.hl + van.hl || Math.abs(dx) > o.hw + van.hw - 0.3) return;
    o.used = true; g.onSpikes(o);
  }
  /** 撞飞一件路障：按撞它的那辆车的速度翻滚出去 */
  fling(o, vs, vx) {
    if (o.dead) return; const g = this.g, d = o.def; o.dead = o.gone = true;
    g.bodies.add(o.pool, o.s, o.x, d.y, { vs: vs * g.rng.range(0.75, 1.15), vx, vy: g.rng.range(5, 9) * (d.heavy ? 0.7 : 1), spin: d.spin, lift: Math.min(0.6, d.y), life: 2.6, scale: o.scale, yaw: o.yaw });
    if (d.dust) g.fx.emit('dust', o.s, o.x, 0.6, 8, { drag: 0.5, speed: 5, color: d.dust, size: 0.5 });
    if (d.splash) g.fx.emit('glass', o.s, o.x, 0.6, 14, { drag: 0.6, speed: 6, up: 6, color: '#cfeeea', size: 0.14 });
    if (d.fruit) g.fx.emit('confetti', o.s, o.x, 1.1, 16, { drag: 0.7, speed: 6, up: 6, size: 0.2 });
    g.mods.call('flung', o);
  }
  /** 面包车撞上路障。H 的法线从面包车指向它 */
  onVan(o, H, it) {
    const g = this.g, van = g.van, d = o.def, sd = Math.sign(o.x - van.x) || (g.rng.chance(0.5) ? 1 : -1), nitro = van.boosting;
    if (van.h > o.h * 0.9 || o.dead) return;
    if (d.solid) { // 集装箱：正面撞停弹开，侧面贴着滑过去
      const side = Math.abs(H.nx) > Math.abs(H.ns);
      if (!it && !o.hit && !g.over) {
        const first = !o.used; o.used = true; o.hit = 0.6; if (side && !first) g.scuff(H, sd); else { const k = side ? 0.6 : van.bite(); van.push = 0.35; van.v *= side ? 0.7 : d.slow; g.crash({ dmg: d.dmg * (first ? k : 0.3), loss: first ? d.loss * k : 0, shake: side ? 0.6 : 0.9, at: [H.s, H.x, 1], n: H, side: sd, heavy: true, what: 'cont', o }); g.debris(H.s, H.x, 0.9, 3, van.v); }
      }
      if (!side) { const out = Math.abs(o.x) > 1 ? -Math.sign(o.x) : -sd; van.vx = out * 11; van.push = Math.max(van.push, 0.2); } else if (!it) van.vx = -sd * Math.max(3, Math.abs(van.vx) * 0.4); // 往路中间那侧滑开，不会卡在箱子前面
      g.solid.part(van, o, H, 0, 1); if (!side && !g.over) van.v = Math.max(van.v, 5); return; // 顶住时油门不松，滑出去就能接着跑
    }
    if (g.over && !o.soft && van.v < 2) return g.solid.part(van, o, H, 0, 0);
    const k = nitro ? 0.35 : van.bite(); if (!g.over) van.v *= nitro ? 1 - (1 - d.slow) * 0.35 : d.slow;
    this.fling(o, van.v, (o.x - van.x) * 2 + sd * g.rng.range(2, 6)); if (g.over) return;
    if (o.tag==='tidy') g.big.collect();
    if (d.boom && (nitro || g.rng.chance(0.25))) g.explode(o.s, o.x, 0.7);
    if (d.dmg) g.crash({ dmg: d.dmg * k, loss: d.loss * k, shake: d.heavy ? 0.65 : 0.12 + d.dmg * 0.03, at: [H.s, H.x, 0.8], n: H, side: sd, heavy: d.heavy, light: !d.heavy, what: 'prop', o });
    else { g.audio.play('bump', { vol: 0.5, rate: 1.2, pan: sd * 0.3 }); g.engine.shake(0.05); }
  }
}
