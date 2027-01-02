// 船掀起来的水。平时船首两撇飞沫、身后一道 V 形浪；急转时船往外侧横着滑，那一侧掀起一道水墙；被绳子拽着跑时两舷一起炸开；被大鱼拖着走时，迎着去路那一头堆起浪来往两边翻。
// 水墙没有边：根上厚，越高越薄，顶上散成一颗颗飞沫，停了就自己塌下来。
// 水帘与 V 形浪的零件借船员那一套（ride/crew.ts 的 Water 已经建好、已经过了守卫），这里只换掉怎么喷。
import * as THREE from 'three';
import { clamp, damp, lerp, smooth } from '../src/core/math';
import type { Stage } from '../src/game/stage';
import type { FrameInfo } from '../src/render/engine';
import type { RideState } from '../ride/api';
import { AQUA, Drops, P, WHITE, rnd, row, type Drop, type Pops, type Row, type Vee, type Veil } from '../ride/splash';
import type { SeaEvent } from './api';
import type { Fx } from './fx';

/** 借来的零件不动源码，只在着色器外面改几个字（还没编过，改了就算） */
const patch = (o: object, L: [string, string][]) => { const m = (o as { mesh: THREE.Mesh }).mesh.material as THREE.ShaderMaterial; for (const [a, b] of L) { if (m.fragmentShader.includes(b)) continue; if (!m.fragmentShader.includes(a)) console.warn('水花接不上了，那边改过这一句：' + a); m.fragmentShader = m.fragmentShader.replace(a, () => b); } };
/** 水帘老了以后原来是顺着竖纹裂开，剩下一排等宽的白条，像栅栏：改成一团一团地烂开，收尾时整片一起淡掉 */
const tatter = (v: Veil) => patch(v, [
  ['float th = 0.5 * a.r + 0.34 * b.b + 0.22 * a.b, ', 'vec4 n_ = texture(uAtlas, vec3(vU.x * 0.19 + 0.17, v * 0.8 - vK.y * 0.1 + 0.4, 5.0)), n2_ = texture(uAtlas, vec3(vU.x * 0.083 + v * 0.31, v * 0.45 - vU.x * 0.06 + 0.7, 5.0)); float th = mix(0.5 * a.r + 0.34 * b.b + 0.22 * a.b, 0.14 + 0.5 * n_.r + 0.4 * n2_.b, vK.z > 0.5 ? 0.0 : 0.5 + 0.4 * smoothstep(0.03, 0.3, x)), '],
  ['vec3(s * 2.9 + 0.2, 0.6 + vK.y * 0.08, 5.0)', 'vec3(vU.x * 0.16 + v * 0.35 + 0.2, v * 0.7 + 0.6 + vK.y * 0.08, 5.0)'], // 根部断开的地方也得是一团一团的，不许顺着竖纹断成梳齿
  ['(1.0 - smoothstep(0.75, 1.0, x))', '(1.0 - smoothstep(vK.z > 0.5 ? 0.75 : 0.4, vK.z > 0.5 ? 1.0 : 0.88, x))'],
]);
/** 水花往外推的那一圈：咬成几段弧，不许是整圈（整圈只留给落点圈） */
export const ragged = (p: Pops) => patch(p, [['* (1.0 - smoothstep(0.93, 1.0, r)); m = 1.0; occ = 1.0; }', '* (1.0 - smoothstep(0.93, 1.0, r)) * smoothstep(0.4, 0.56, texture(uAtlas, vec3(vec2(cos(th), sin(th)) * 0.17 + fract(vM.z) * 7.3, 5.0)).b + 0.12 * f); m = 1.0; occ = 1.0; }']]);
/** V 形浪的边：原来像拿白漆刷出来的两条带子，边上再咬一层细碎的花，软软地化进水里 */
const feather = (v: Vee) => patch(v, [['0.25 * f.b * skirt, a = smoothstep(1.0 - k * 0.8, 1.25 - k * 0.6, m)', '0.25 * f.b * skirt + 0.7 * (texture(uAtlas, vec3(vW.xz * 1.13 + 0.3, 5.0)).b - 0.5) * clamp(crest + skirt, 0.0, 1.0), a = smoothstep(0.98 - k * 0.76, 1.46 - k * 0.58, m)']]);
const E = new THREE.Euler(0, 0, 0, 'YXZ'), PALE: [number, number, number] = [0.86, 0.97, 1], /** 水帘落下来多快 */ G = 12.5;
/** 船的水帘都是「泼起来的碎水」：上沿散成飞沫，没有边 */
const WALL = { white: 0.7, g: G, step: 0.036, mist: true }, BASE = { white: 1.4, g: G, step: 0.04, mist: true }, STERN = { white: 1.4, g: 10, step: 0.034, mist: true };
export class HullWater {
  /** 被拽着跑的劲头 0..1 */ tow = 0; /** 背着鱼硬开几成：螺旋桨在船尾翻出一大片白水；站着收、船扎在水里几成 */ churn = 0; dig = 0; /** 冲刺、骑浪各几成；被鱼拖着走几成（已乘上它的力气）、这一下正往前窜几成；浪把船往哪推（米每秒方） */ dash = 0; surf = 0; drag = 0; lurch = 0; shoveX = 0; shoveZ = 0;
  private boilT = 0; private boilN = 0; private digT = 0; private r: Row = row(); private q = new THREE.Quaternion(); private at = new THREE.Vector3(); private slap = 0; private wall = [0, 0]; private heap = [0, 0]; private run = 0; private bead = [0, 0, 0, 0]; private leak = 0; private wet = 0; private plowT = 0; private plowing = false;
  /** 水帘顶上飞出去的水珠：自己一份，不跟鱼那边抢 */ private drops: Drops; private d: Drop = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0.05, g: G };
  constructor(private st: Stage, private fx: Fx, private veil: Veil, private vee: Vee) { tatter(veil); tatter(fx.veil); veil.mist = fx.veil.mist = true; feather(vee); this.drops = new Drops(st.engine.scene, 420); }
  /** 从头来过，船一下子回到起点：水帘与 V 形浪在老地方收尾，不许拉出一条长带子 */
  reset() { const p = this.st.pose; this.vee.step(false, p.x, p.z, 0, -1, 0, 0.58); for (const k of ['p', 's', 'p2', 's2', '犁', '犁2']) this.veil.cut(k); this.fx.veil.cut('桨'); this.fx.veil.cut('桨2'); this.churn = this.dig = this.tow = this.slap = this.wall[0] = this.wall[1] = this.heap[0] = this.heap[1] = this.dash = this.surf = this.drag = this.lurch = this.shoveX = this.shoveZ = 0; }
  /** 顺着刚摆好的那一行水，在它顶上撒几颗飞沫：初速跟梢头那截水一样，有快有慢，水帘到哪儿它们就散到哪儿上头 */
  private fling(i: number, rate: number, dt: number, big: number) {
    if (dt <= 0 || (this.bead[i]! += dt * rate * Math.min(1, this.st.fx.kit.mulN + 0.25)) < 1) return; const n = Math.min(12, Math.floor(this.bead[i]!)), r = this.r, d = this.d; this.bead[i]! -= Math.floor(this.bead[i]!);
    for (let j = 0; j < n; j++) { const u = 0.45 + 0.72 * rnd(), w = u * (0.55 + 0.45 * u), t = rnd() * dt, b = rnd(); d.x = r.ox + r.sx * u - r.vx * t; d.y = r.oy + r.sy * u; d.z = r.oz + r.sz * u - r.vz * t; d.vx = r.vx + r.wx * w + (rnd() - 0.5) * 1.5; d.vz = r.vz + r.wz * w + (rnd() - 0.5) * 1.5; d.vy = r.vy + r.wy * w * (0.85 + 0.3 * rnd()); d.r = big * (0.24 + 0.76 * b * b * b); d.life = (2 * Math.max(0.5, d.vy)) / G + 0.1; d.long = 0.012 + 0.03 * rnd(); d.tint = rnd() < 0.3 ? 0.6 : 0; this.drops.add(d); }
  }
  /** 脚下没有船（站在石头上、岸上），或者船整个给掀上了天：不喷水，已经泼出去的照旧落完 */
  dry = false;
  private rest() { const p = this.st.pose; for (const k of ['p', 's', 'p2', 's2', '犁', '犁2']) this.veil.cut(k); this.fx.veil.cut('桨'); this.fx.veil.cut('桨2'); this.plowing = false; this.wall[0] = this.wall[1] = this.heap[0] = this.heap[1] = this.slap = 0; this.veil.update(); this.drops.update(); this.vee.step(false, p.x, p.z, 0, -1, 0, 0.58); }
  frame(s: RideState, f: FrameInfo, hang: number, spin: number) {
    if (this.dry) { this.rest(); return; }
    const st = this.st, b = s.boat, p = st.pose, dt = f.dt, r = this.r, wet = b.hop < 0.3, eye = f.camera.position, el = Math.hypot(eye.x - p.x, eye.z - p.z) || 1; if ((st.ride.slam ?? 0) > 0.3) st.ride.slam = 0.3; /* 再大就往镜头上溅水珠，镜头离得老远，溅不到 */ if (wet) st.wakes(dt); this.slap *= Math.exp(-6 * dt);
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), go = smooth(4, 12.5, b.speed), tow = this.tow, rush = Math.max(this.dash, 0.8 * this.surf) * go, still = 1 - smooth(2.5, 7.5, Math.abs(b.vx * fx + b.vz * fz)), comb = Math.abs(((f.t * 3.1) % 1) * 4 - 2) - 1 /* 船几乎不往前走（横着被推、被鱼拽住）时，水从整条船帮上翻起来：出水的地方来回扫，不然全摞在一处，立着一根白尖角 */; this.q.setFromEuler(E.set(p.pitch, p.yaw, p.roll)); let most = 0;
    for (let i = 0; i < 2; i++) {
      const e = i ? 1 : -1, ox = -fz * e, oz = fx * e, slide = b.vx * ox + b.vz * oz, push = this.shoveX * ox + this.shoveZ * oz, shove = Math.max(0.8 * smooth(2, 9, push), smooth(2, 7, -push)) /* 迎浪那一侧拍得最高，背浪那一侧被船身推起来 */, low = Math.sign(hang) === e ? smooth(0.35, 1, Math.abs(hang)) : 0, w = (this.wall[i] = damp(this.wall[i]!, wet ? Math.max(smooth(1.3, 6, slide) * smooth(3.5, 8, b.speed), 0.85 * shove) : 0, 16, dt)); most = Math.max(most, w); // 往这一侧横着滑多快、浪把船往这一侧推多狠，就把多少水推起来
      const k = (this.heap[i] = damp(this.heap[i]!, wet ? Math.min(1.5, go * (0.26 + 0.2 * low) + 1.05 * w + 0.5 * tow * go + this.slap + 0.45 * spin + 0.8 * rush) : 0, wet ? 13 : 30, dt)) /* 水是涌起来的：一下子拔高，帘子上就立起一个尖角 */, near = Math.max(0, (ox * (eye.x - p.x) + oz * (eye.z - p.z)) / el), h = 1 - 0.34 * near, wob = 0.86 + 0.13 * Math.sin(f.t * 13 + e * 2) + 0.12 * Math.sin(f.t * 29.3 + e); // 朝着镜头那侧压低一点，别把人和船盖住；水是一阵一阵掀的，顶上高高低低
      const a = this.at.set(e * 0.64, 0.3, lerp(lerp(-1.75, -0.5, Math.max(w, low * 0.7)), 1.5 * comb, still)).applyQuaternion(this.q), keep = 0.6 - 0.26 * rush /* 冲得快：水留在后头，两边的水线就拉得长 */; r.ox = p.x + a.x; r.oz = p.z + a.z; r.oy = st.seaAt(r.ox, r.oz) - 0.05; r.sx = ox * 0.14; r.sz = oz * 0.14; r.sy = 0.08; r.k = k < 0.06 ? 0 : clamp(0.45 + 0.6 * k);
      r.vx = b.vx * keep + ox * (0.9 + 1.7 * k); r.vz = b.vz * keep + oz * (0.9 + 1.7 * k); r.vy = 0.8 + 1.5 * k; r.wx = ox * (0.9 + 2.9 * k); r.wz = oz * (0.9 + 2.9 * k); r.wy = (1.4 + 5.2 * k) * h * wob * (1 - 0.2 * rush); this.veil.add(i ? 's' : 'p', r, 0.6 + 0.42 * k + 0.2 * rush, WALL); if (k > 0.2) this.fling(i, 90 * Math.min(1.15, k) * (0.5 + 0.5 * w + 0.9 * rush), dt, 0.06 + 0.035 * k);
      if (w > 0.05) { r.k = clamp(0.5 + w); r.vx = b.vx * 0.66 + ox * 1.4 * k; r.vz = b.vz * 0.66 + oz * 1.4 * k; r.wx *= 0.55; r.wz *= 0.55; r.wy *= 0.55; this.veil.add(i ? 's2' : 'p2', r, 0.42 + 0.24 * k, BASE); } // 里头再垫一层矮而厚的白水，根上才是实的
    }
    if (wet) this.plow(b.vx, b.vz, b.speed, fx, fz, dt); this.veil.update(); this.drops.update(); this.vee.step(wet && b.speed > 2.5, p.x + fx * 1.2, p.z + fz * 1.2, b.vx / (b.speed || 1), b.vz / (b.speed || 1), Math.min(1.2, 0.45 + 0.6 * go + 0.35 * most + 0.3 * tow + 0.4 * rush) * lerp(0.12, 1, smooth(2.5, 7, b.speed)) /* 再浓就糊成一整片白；几乎走不动时淡下去，不然船头底下杵着一块白三角 */, 0.58 + 0.16 * rush);
    // 横着滑、被拽着跑的地方犁出一条宽白沫，航迹因此是弯的、看得出刚才怎么拐的；冲起来、骑着浪时更宽更长
    const cut = Math.max(most, tow * 0.8, rush); if (wet && (this.run += b.speed * dt) > 0.6) { this.run = 0; const vx = b.vx / (b.speed || 1), vz = b.vz / (b.speed || 1), x = p.x + vx * 0.5 * most - fx * 1.7, z = p.z + vz * 0.5 * most - fz * 1.7; st.ocean.foam(x, z, 0.85 + 0.95 * cut, Math.min(1, 0.72 * go + 0.4 * cut)); if (cut > 0.3) st.ocean.disturb(x, z, 0.9, 0.45 * cut * go); if (rush > 0.3) for (let e = -1; e < 2; e += 2) st.ocean.foam(x - fz * e * 1.5 - fx * 0.6, z + fx * e * 1.5 - fz * 0.6, 0.45 + 0.3 * rush, 0.34 * rush); }
    // 背着鱼硬开：桨咬着水往后翻，船尾一大片白水滚出去；船几乎不走，白水就越堆越厚。冲刺时也翻一道高高的尾水
    const c = wet ? Math.max(this.churn, 0.62 * this.dash * smooth(2, 7, b.speed)) : 0; if (c > 0.06) {
      const ox = p.x - fx * 2.25, oz = p.z - fz * 2.25, hard = this.churn > 0.3 ? 1 : 0.55; r.oy = st.seaAt(ox, oz) - 0.12; // 两扇，从桨那儿往左右后方翻开；船走不动时翻得又宽又高，走得动、冲刺时是一道往后甩的尾水
      for (let i = 0; i < 2; i++) { const e = i ? 1 : -1, w = e * hard, y = 0.82 + 0.3 * Math.sin(f.t * 17.3 + e); r.ox = ox - fz * w * 0.28; r.oz = oz + fx * w * 0.28; r.sx = -fz * w * 0.25; r.sz = fx * w * 0.25; r.sy = 0; r.vx = b.vx * 0.55 - fx * (2.2 + 2.4 * c) - fz * w * (0.8 + c); r.vz = b.vz * 0.55 - fz * (2.2 + 2.4 * c) + fx * w * (0.8 + c); r.vy = 1.4 + 1.1 * c; r.wx = -fx * 1.7 - fz * w * (0.8 + 1.6 * c); r.wz = -fz * 1.7 + fx * w * (0.8 + 1.6 * c); r.wy = (2 + 4.3 * c) * y; r.k = clamp(0.5 + 0.6 * c); this.fx.veil.add(i ? '桨2' : '桨', r, 0.72 + 0.28 * c, STERN); this.fling(2, 110 * c, dt, 0.1); }
      if (dt > 0 && (this.boilT += dt * 34 * Math.min(1, c)) > 1) { // 白水从船尾板底下翻出来，往后越铺越宽；上头滚着大团水珠
        this.boilT %= 1; const n = ++this.boilN, d = 0.2 + 4.4 * ((n * 0.618) % 1), e = (((n * 0.755) % 1) * 2 - 1) * (0.45 + 0.3 * d), x = ox - fx * d - fz * e, z = oz - fz * d + fx * e; st.ocean.foam(x, z, 0.9 + 0.16 * d, (0.95 - 0.1 * d) * Math.min(1, c)); if (n % 3 === 0) st.ocean.disturb(ox - fx * 0.5, oz - fz * 0.5, 0.8, 0.45 * c);
        if (n % 2) this.fx.pops.add({ x: ox - fx * 0.5 - fz * e * 0.5, y: r.oy + 0.3, z: oz - fz * 0.5 + fx * e * 0.5, vx: -fx * 3.4, vz: -fz * 3.4, vy: 0.9, g: 3, kind: P.soft, r0: 0.3, r1: 0.7, life: 0.36, a: WHITE, b: PALE, al: 0.18, up: 0.3 }); }
    } else { this.fx.veil.cut('桨'); this.fx.veil.cut('桨2'); }
    // 站着收：船扎在那儿顶着，船帮周围一圈细碎的白沫
    if (wet && this.dig > 0.12 && dt > 0 && (this.digT += dt * 7 * this.dig) > 1) { this.digT = 0; const a = (rnd() - 0.5) * 3.6, e = hang >= 0 ? 1 : -1, s1 = rnd() < 0.7 ? e : -e; st.ocean.foam(p.x + fx * a - fz * 0.95 * s1, p.z + fz * a + fx * 0.95 * s1, 0.5 + 0.3 * rnd(), 0.55 * this.dig); }
    // 飞在天上：船底往下滴水
    if (!wet) { this.wet = Math.max(0, this.wet - dt); if (this.wet > 0 && (this.leak += dt * 34) > 1) { const n = Math.floor(this.leak); this.leak -= n; this.fx.spray.drip(p.x, p.y + 0.1, p.z, 2.6, b.vx, 0, b.vz, n); } } else this.wet = 0.55;
  }
  /** 被鱼拖着走：船肚子横着、倒着犁水，迎着去路那一头堆起一道浪，往两边、往前头翻；它往前窜一下，浪就跟着拱高一截 */
  private plow(bx: number, bz: number, sp: number, fx: number, fz: number, dt: number) {
    const k = this.drag * smooth(0.7, 3.6, sp) * (0.55 + 0.6 * this.lurch); if (k < 0.07) { if (this.plowing) { this.plowing = false; this.veil.cut('犁'); this.veil.cut('犁2'); } return; } this.plowing = true;
    const st = this.st, r = this.r, p = st.pose, vx = bx / sp, vz = bz / sp, far = 2.2 * Math.abs(vx * fx + vz * fz) + 0.8 * Math.abs(vz * fx - vx * fz), side = Math.abs(vz * fx - vx * fz), wide = 0.42 + 1 * side, x = p.x + vx * far, z = p.z + vz * far, y = st.seaAt(x, z);
    for (let i = 0; i < 2; i++) { const e = i ? 1 : -1, ox = -vz * e, oz = vx * e; r.ox = x + ox * wide; r.oz = z + oz * wide; r.oy = y - 0.08; r.sx = ox * 0.2; r.sz = oz * 0.2; r.sy = 0.05; r.k = clamp(0.5 + 0.6 * k); r.vx = bx * 0.8 + ox * (0.8 + 1.4 * k); r.vz = bz * 0.8 + oz * (0.8 + 1.4 * k); r.vy = 0.7 + 1.2 * k; r.wx = ox * (1.2 + 2.6 * k) + vx * 1.5 * k; r.wz = oz * (1.2 + 2.6 * k) + vz * 1.5 * k; r.wy = (1.2 + 3.6 * k) * (0.68 + 0.5 * side) /* 从船头翻开的压低些，别盖住船头上的人 */; this.veil.add(i ? '犁2' : '犁', r, 0.55 + 0.35 * k, BASE); this.fling(3, 45 * k, dt, 0.085); }
    if ((this.plowT += dt * (5 + 7 * k)) > 1) { this.plowT = 0; const e = (rnd() - 0.5) * 2 * (wide + 0.5); st.ocean.foam(x - vz * e, z + vx * e, 0.7 + 0.5 * k, 0.75 * Math.min(1, k)); st.ocean.disturb(x + vx * 0.3, z + vz * 0.3, 1, 0.4 * Math.min(1, k)); }
  }
  /** 冲刺起步：船尾猛地一蹬，一大蓬水往后甩 */
  private kick(b: { vx: number; vz: number }, v: number) { const p = this.st.pose, fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), x = p.x - fx * 2.3, z = p.z - fz * 2.3; this.slap = Math.max(this.slap, 0.45 * v); this.fx.spray.toss(x, z, 20 * v, { R: 0.4, out: 5.5, up: 5.2, r: 0.12, vx: b.vx * 0.2 - fx * 3, vz: b.vz * 0.2 - fz * 3, dir: Math.atan2(-fz, -fx), arc: 1.5, long: 0.05 }); for (let i = 0; i < 4; i++) this.st.ocean.foam(x - fx * i * 0.8, z - fz * i * 0.8, 1 + 0.2 * i, 0.9 * v); this.st.ocean.disturb(x, z, 1.2, 0.7 * v); }
  /** 浪拍过来：迎浪那一侧撞起一片水，顺着浪往船这边扑 */
  private swat(b: { vx: number; vz: number }, v: number) {
    const p = this.st.pose, l = Math.hypot(this.shoveX, this.shoveZ) || 1, nx = this.shoveX / l, nz = this.shoveZ / l, fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), side = Math.abs(nz * fx - nx * fz), far = 2.2 * Math.abs(nx * fx + nz * fz) + 0.8 * side, x = p.x - nx * far, z = p.z - nz * far, wide = 0.5 + 1.4 * side; this.slap = Math.max(this.slap, 0.4 * v);
    for (let i = -2; i <= 2; i++) { const e = (i / 2) * wide, X = x - nz * e, Z = z + nx * e; this.fx.spray.toss(X, Z, 6 + 8 * v, { R: 0.3, out: 2.6, up: 3.4 + 3.6 * v, r: 0.12, vx: b.vx * 0.5 + nx * 2, vz: b.vz * 0.5 + nz * 2 }); this.st.ocean.foam(X, Z, 0.9, 0.7 * v); }
  }
  event(e: SeaEvent, b: { x: number; z: number; vx: number; vz: number }) {
    if (this.dry) return; const { spray, pops, swells } = this.fx, st = this.st, sea = (x: number, z: number) => st.seaAt(x, z), shock = (x: number, z: number, r: number, life: number) => { r = Math.min(r, 3.1); pops.add({ x, y: sea(x, z) + 0.12, z, kind: P.shock, flat: true, r0: r * 0.35, r1: r, life: Math.min(life, 0.4), a: WHITE, b: AQUA, al: 0.7, w: 0.16, up: 0.1 }); };
    if (e.k === 'dash0') this.kick(b, 1); else if (e.k === 'surf') this.kick(b, 0.7); else if (e.k === 'shove') this.swat(b, 0.5 + 0.5 * e.v);
    else if (e.k === 'jump') { this.slap = Math.max(this.slap, 0.5 + 0.4 * e.v); spray.toss(b.x, b.z, 12 + 14 * e.v, { R: 1.1, out: 2.6, up: 4 + 4 * e.v, r: 0.12, vx: b.vx * 0.55, vz: b.vz * 0.55 }); shock(b.x, b.z, 3.4, 0.55); }
    else if (e.k === 'land') { const v = e.v; this.slap = Math.max(this.slap, 0.5 + 0.9 * v); spray.hit(b.x + b.vx * 0.06, b.z + b.vz * 0.06, 1.6 + 3 * v, { vx: b.vx * 0.5, vz: b.vz * 0.5, tall: 0.9, n: 14 + 16 * v }); shock(b.x, b.z, 4 + 4 * v, 0.6 + 0.2 * v); if (v > 0.35) swells.ring(b.x, b.z, 0.2 + 0.24 * v, 5, 0.7); }
    else if (e.k === 'ram') { this.slap = 1.1; spray.hit(e.x, e.z, 3 + 3 * e.v, { tall: 1.1, n: 34, vx: b.vx * 0.35, vz: b.vz * 0.35 }); shock(e.x, e.z, 7, 0.75); swells.ring(e.x, e.z, 0.4, 6, 0.75); pops.add({ x: e.x, y: sea(e.x, e.z) + 1, z: e.z, kind: P.bang, r0: 0.7, r1: 2.6, life: 0.24, a: WHITE, b: [0.2, 0.75, 1], w: 11, up: 2.5, free: true }); pops.add({ x: e.x, y: sea(e.x, e.z) + 1, z: e.z, kind: P.rays, r0: 1.5, r1: 5.5, life: 0.42, a: WHITE, b: [0.6, 0.92, 1], w: 17, up: 2.4, free: true }); }
    else if (e.k === 'bump') { if (Math.hypot(e.x - b.x, e.z - b.z) > 3.5) return; /* 是鱼撞的 */ spray.hit(e.x, e.z, 1 + 2.4 * e.v, { tall: 1.25, n: 10 + 18 * e.v }); pops.add({ x: e.x, y: sea(e.x, e.z) + 0.8, z: e.z, kind: P.rays, r0: 0.6, r1: 1.8 + 2.4 * e.v, life: 0.3, a: WHITE, b: [0.7, 0.95, 1], w: 11, up: 2, free: true }); }
    else if (e.k === 'ground') { spray.toss(e.x, e.z, 22, { R: 0.7, out: 3.4, up: 4.6, r: 0.11 }); for (let i = -1; i < 2; i++) st.ocean.foam(e.x + i * 0.9, e.z, 1.4, 0.9); shock(e.x, e.z, 3, 0.6); }
    else if (e.k === 'overreef') { this.wet = 0.9; spray.toss(b.x, b.z, 18, { R: 1, out: 1.6, up: 2.4, r: 0.1, vx: b.vx * 0.7, vz: b.vz * 0.7, y: st.pose.y, free: true }); }
  }
}
