// 镜头：人、竿、线、鱼永远同框，拉扯时不切镜、不贴水。
// 只有几个旋钮（绕船的方位、远近、高低、视角、看哪儿），每个旋钮都是带速度的弹簧，转速和角加速度封顶，所以再乱的招数也不会一帧一跳。
// 先摆机位，再把「要紧的点」的外框摆到画面正中：船和人自然落在下方一侧，鱼在另一侧上方，弯竿和线把两头连起来。
import * as THREE from 'three';
import { clamp, damp, lerp, smooth, wrapPi } from '../src/core/math';
import type { RideEvent, RideState } from './api';

export interface CamWorld { sea(x: number, z: number): number; ground(x: number, z: number): number; /** 礁石与岛：返回推开的位移，没挡着为 null */ rock?(x: number, z: number, r: number): { x: number; z: number } | null }
export interface Subject {
  /** 船心，y 为水面 */ boat: THREE.Vector3; /** 人头、竿尖 */ head: THREE.Vector3; tip: THREE.Vector3; /** 船壳四点 */ bow: THREE.Vector3; stern: THREE.Vector3; port: THREE.Vector3; star: THREE.Vector3;
  /** 鱼心与头尾 */ fish: boolean; body: THREE.Vector3; nose: THREE.Vector3; tail: THREE.Vector3; /** 线绷着，竿尖也要入画 */ tight: boolean;
  /** 次要的一个点：落点、来抢的大鱼、瞄着的鱼影。k 0..1 慢慢算进来，r 半径 */ aux: THREE.Vector3; auxR: number; auxK: number;
}
/** 旋钮：速度封顶的临界阻尼弹簧，顺着目标自己的速度走，所以跟得上又不拖尾 */
class Knob {
  v = 0; private was = NaN; private tv = 0; private s = NaN;
  constructor(public x: number, private readonly round = false) {}
  set(x: number) { this.x = x; this.v = this.tv = 0; this.was = this.s = NaN; }
  /** w 快慢，vm 最快，am 加速度上限，ff 跟目标速度的比例 */
  to(t: number, w: number, dt: number, vm = 1e9, am = 1e9, ff = 0) {
    if (dt <= 0) return this.x; if (this.round) t = this.x + wrapPi(t - this.x);
    this.s = t = Number.isNaN(this.s) ? t : t - (this.round ? wrapPi(t - this.s) : t - this.s) * Math.exp(-3 * w * dt); // 目标先磨一道，换主角时加速度才是慢慢起来的
    if (ff) { const d = Number.isNaN(this.was) ? 0 : this.round ? wrapPi(t - this.was) : t - this.was, raw = d / dt; this.was = t; this.tv = damp(this.tv, Math.abs(raw) > vm * 4 ? 0 : clamp(raw, -vm, vm), w * 1.4, dt); } // 目标自己跳了一下（换了主角），那一下不算速度
    const n = Math.max(1, Math.ceil(dt * w * 4)), h = dt / n; for (let i = 0; i < n; i++) { const want = clamp(this.tv * ff + (t - this.x) * w * 0.5, -vm, vm); this.v += clamp((want - this.v) * (1 - Math.exp(-2 * w * h)) / h, -am, am) * h; this.x += this.v * h; } return this.x;
  }
}
const V = new THREE.Vector3(), D = new THREE.Vector3(), R = new THREE.Vector3(), U = new THREE.Vector3(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler();
const DEG = Math.PI / 180, N = 20;

export class RideCam {
  /** 稳镜头：不震、不倾、转得更慢 */ steady = false;
  /** 不带震动的朝向，量测用 */ readonly q = new THREE.Quaternion(); /** 换过几次边，量测用 */ flips = 0;
  private yaw = new Knob(0, true); private az = new Knob(0); private dist = new Knob(6); private up = new Knob(3.3); private dy = new Knob(0); private pp = new Knob(-0.2); private fov = new Knob(56); private tilt = new Knob(0); private push = new Knob(0); private floor = new Knob(3);
  private y = 0; private sp = 12; private side = 1; private sideT = 0; private leanLP = 0; private near = 1; private lift = 0; private barT = 0; private trauma = 0; private first = true; private t = 0; private hero = -1; private whip = 0; private whipAt = 0; private half = 1; private spun = 0; private lost = 0; private stray = 0; private gone = 0; private fall = 1; private near2 = 1; private gap = 0; private gap2 = 0; private readonly pos = new THREE.Vector3();
  private readonly nose = new THREE.Vector3(); private readonly tail = new THREE.Vector3(); private readonly pts = Array.from({ length: N }, () => new THREE.Vector3());
  kick(v: number) { if (!this.steady) this.trauma = Math.min(1, this.trauma + v); }
  snap() { this.first = true; this.hero = -1; this.whip = 0; this.trauma = 0; this.near = 1; this.lift = 0; this.leanLP = 0; this.near2 = 1; this.gap = this.gap2 = 0; this.barT = 0; this.side = 1; this.sideT = 0; }
  event(e: RideEvent, s: RideState) {
    if (e.k === 'catch' && !s.air?.over) this.hero = 0; else if (e.k === 'bite') this.hero = -1;
    else if (e.k === 'act' && e.id === 'cut') this.turn(e.side, 1.6); else if (e.k === 'toss') this.turn(1, 0); else if (e.k === 'whip') { this.whip = 0.85; this.whipAt = this.yaw.x; }
  }
  /** 镜头绕在船前时，画面的左右和船的左右是反的：转回来之前先别把方向交给玩家 */
  steer() { return smooth(0, 0.4, Math.cos(this.az.x)); }
  /** 正脸看够了，玩家已经急着动手：提前绕回船后 */
  hurry() { if (this.hero > 0.9) this.hero = -1; }
  /** 机位换到哪一侧。刚换过就先不换，免得来回晃 */
  private turn(side: number, hold: number) { if (side === this.side || this.sideT < hold) return; this.side = side; this.sideT = 0; this.flips++; }

  /** rdt 为真实时间：慢动作里镜头照常走 */
  apply(c: THREE.PerspectiveCamera, s: RideState, sub: Subject, w: CamWorld, rdt: number) { const n = Math.min(4, Math.max(1, Math.ceil(rdt / 0.034))); for (let i = 0; i < n; i++) this.step(c, s, sub, w, rdt / n); this.put(c); }
  private step(c: THREE.PerspectiveCamera, s: RideState, sub: Subject, w: CamWorld, dt: number) {
    const first = this.first, a = s.air, f = s.fish, b = s.boat, calm = this.steady, tall = clamp((1.25 - c.aspect) / 0.6); this.first = false; this.t += dt; this.sideT += dt; this.trauma = Math.max(0, this.trauma - dt * 1.7);
    const over = !!a?.over && (s.phase === 'air' || s.phase === 'caught'), flying = s.phase === 'air' && !over, giant = f?.id === 'whaleshark', fight = s.phase === 'fight' || s.phase === 'hook' || s.phase === 'dizzy', cruise = s.phase === 'cruise' || s.phase === 'cast' || s.phase === 'lost', k = a ? clamp(a.t / a.dur) : 0, act = s.phase === 'fight' ? f!.act : 'swim', busy = f?.phase !== 'end';
    // 接住之后的正脸：到点就回，玩家急着走就提前回
    if (this.hero >= 0) { this.hero += dt; if (this.hero > 1.75 || (s.phase !== 'caught' && this.hero > 0.4)) this.hero = -1; }
    const hero = this.hero >= 0 && s.phase === 'caught';
    // 站哪一侧：船往左切就站到右边，船在画面左、鱼在右。一直压着才换，换一次至少管两秒多
    this.leanLP = damp(this.leanLP, fight ? b.lean : 0, 1.5, dt); if (act === 'charge' && f!.phase !== 'tell') { if (Math.abs(b.lean) > 0.4) this.turn(Math.sign(b.lean), 3); } else if (fight && Math.abs(this.leanLP) > 0.5) this.turn(-Math.sign(this.leanLP), 4);

    // ───── 想要的机位：方位、远近、高低、视角 ─────
    let az = 0, dist = 6.2, up = 3.2, fov = 57, dMin = 5, dMax = 8.5, fMax = 74, fast = 1;
    if (hero) { az = 2.2; dist = 4.8 + 1.6 * tall; up = 1.55; fov = 44; dMin = 4.2; dMax = 7.5; fMax = lerp(74, 52 + 6 * tall, smooth(0.3, 0.9, this.hero)); fast = 1.5; }
    else if (over) { // 巨物：镜头慢下来，放船先从它底下钻过去，自己绕到它要落下的那一侧，让它砸在镜头和船中间，几乎糊到脸上；落水以后再一口气追上船。全程不转身
      const back = s.phase === 'caught' ? smooth(0.7, 1.5, s.pt) : 0, gone = f ? (b.x - f.x) * -Math.sin(s.ref) + (b.z - f.z) * -Math.cos(s.ref) : 0; if (s.phase === 'air' && k < 0.3) this.fall = Math.sign(a!.off) || 1; az = lerp(this.fall * 1.05 * smooth(0.1, 0.5, k), 0, back); dist = lerp(Math.max(lerp(8, 13, smooth(0.02, 0.2, k)), gone + 10), 6.4, back); up = lerp(1.35, 3.2, back); fov = lerp(60, 57, back); dMin = 6; dMax = back > 0 ? 6.4 + (dist - 6.4) * 1.1 : dist + 3; fMax = lerp(86, 70, back); fast = back > 0 ? 1.5 : 1.2;
    }
    else if (flying) { const pre = a!.steal?.go || Math.abs(a!.off) > a!.r * 0.9 ? 0 : smooth(0.5, 0, (1 - k) * a!.dur); az = lerp(0.42, 0.1, tall) + 0.4 * pre; dist = 5.6; up = lerp(1.3, 2.0, smooth(0.55, 1, k)); fov = 62; dMin = 5; dMax = 9.5; fMax = 82; fast = 1.7; }
    else if (fight) {
      az = this.side * lerp(0.68, 0.1, tall); dist = giant ? 7.4 : 5.5; up = giant ? 3.7 : 3.05; fov = 56; dMin = giant ? 5.6 : 4.5; dMax = giant ? 14 : 9; fMax = 78;
      if (s.phase === 'dizzy') { fov = 53 - 5 * s.charge; up -= 0.15; } else if (busy) { if (act === 'dive' && f!.phase !== 'win') up += 1.1; else if (act === 'charge') { up += 0.3 + 1.2 * tall; dist += 1.2 + 4 * tall; } }
    }
    if (tall) { // 竖屏：宽度金贵，鱼摆在船的正上方，镜头站高一点顺着线往下看
      dist *= 1 + (over ? 0.55 : 0.3) * tall; dMax *= 1 + 0.9 * tall; if (!over) fast *= 1 + 0.6 * tall; dMin *= 1 + 0.2 * tall; if (!over && !flying && !hero) up *= 1 + 0.7 * tall; fov += 8 * tall; fMax += 9 * tall; }
    // 快起来：视角张开、镜头压低一点；猛一加速，船先蹿出去，镜头随后才跟上
    this.sp = first ? b.speed : damp(this.sp, b.speed, 1.3, dt); const gust = calm ? 0 : clamp((b.speed - this.sp) * 0.13, -0.5, 1.3) + b.surge * (cruise || fight ? 0.7 : 0), quick = smooth(10, 24, b.speed) * (hero || over ? 0 : 1); fov += (calm ? 3 : 8) * quick + (calm ? 0 : 4) * b.surge * (hero || over ? 0 : 1); if (fight || cruise) up -= 0.25 * quick;
    this.push.to(gust, 5, dt, 6, 40);

    // ───── 要紧的点 ─────
    const soft = first ? 1 : 1 - Math.exp(-11 * dt); let n = 0; const add = (v: THREE.Vector3) => this.pts[n++]!.copy(v); this.spun = damp(this.spun, Math.abs(b.spin) > 0.3 ? 1 : 0, 9, dt); // 掀得打转时只认船心，镜头不跟着船头画圈
    if (sub.fish) { // 鱼在翻腾，头尾转得飞快：把「头尾相对鱼心」磨平了再用。换成更大的鱼时也慢慢长大
      V.copy(sub.nose).sub(sub.body); this.nose.lerp(V, soft); V.copy(sub.tail).sub(sub.body); this.tail.lerp(V, soft); const r = sub.nose.distanceTo(sub.tail) / 2; this.half = first ? r : damp(this.half, r, 6, dt);
      add(sub.body).add(this.nose); add(sub.body).add(this.tail); if (!giant) { add(sub.body).y += this.half * 0.55; add(sub.body).y -= this.half * 0.35; }
      if (f && (fight || flying)) { const q = 0.16 * s.slow; add(sub.body).add(V.set((f.vx - b.vx) * q, clamp(f.vy, -9, giant ? 16 : 12) * (giant ? 0.45 : 0.28) * s.slow + (f.y > 0 && (giant || f.vy > 0) ? this.half * (giant ? 1 : 0.5) : 0), (f.vz - b.vz) * q)); } // 它马上要到的地方也先留出来，大家伙翻起来头尾都够得着天，留得更多
    }
    if (this.whip > 0) { this.whip -= dt; if (fight && f) for (const i of [-1, 1]) { const q = this.whipAt + i * 0.75, l = 6 + f.draw * 0.35; add(sub.boat).add(V.set(-Math.sin(q) * l, 0.4, -Math.cos(q) * l)); } } // 抡圆：从这一侧甩到那一侧，两头都先框进来，镜头就不用追着它甩
    if (over && s.phase === 'caught') { const u = smooth(0.25, 0.8, s.pt); for (let i = 0; i < n; i++) this.pts[i]!.lerp(sub.head, u); }
    this.gone = first ? 0 : damp(this.gone, fight && f ? smooth(2.5, 3.1, Math.abs(this.lost)) * smooth(9, 16, Math.hypot(f.x - b.x, f.z - b.z)) : 0, 5, dt); if (this.gone > 0.01) for (let i = 0; i < n; i++) this.pts[i]!.lerp(sub.head, this.gone); // 鱼跑到正背后老远：两头装不下时先保住人和船
    add(sub.head).y += 0.4; add(sub.head).y -= 1.7; add(sub.bow).lerp(sub.boat, this.spun); add(sub.port).lerp(sub.star, 0.5); if (sub.tight) add(sub.tip); if (flying || over) add(sub.stern); if (hero) { add(sub.port); add(sub.star); }
    if (sub.auxK > 0.01) for (const i of [-1, 1]) { V.copy(sub.aux); if (sub.auxR) V.y += i * sub.auxR; V.lerp(sub.head, 1 - smooth(0, 1, sub.auxK)); add(V); if (!sub.auxR) break; }

    // ───── 摆机位 ─────
    this.y = first ? sub.boat.y : damp(this.y, sub.boat.y, 3, dt); az += this.see(s, sub, w, az, dt, fight || cruise || hero);
    const slow = calm ? 0.6 : 1, tw = hero ? 5 : flying ? 5 : cruise ? 3.4 : act === 'charge' ? 5 : lerp(3, 7, tall); if (first) { this.yaw.set(s.ref); this.az.set(az); this.dist.set(dist); this.up.set(up); this.fov.set(fov); } // ref 每秒最多转两弧度，镜头顺着它的速度走
    // 鱼窜到船侧后方去了，而操舵的方向还没跟上：镜头自己先绕过去，顶多绕七十度，它从背后一晃而过时不追
    const wh = this.whip > 0 ? 0.4 : 1; if (fight && f) { const q = wrapPi(Math.atan2(b.x - f.x, b.z - f.z) - s.ref); this.lost = clamp(Math.abs(q) > 2 && this.lost ? this.lost + wrapPi(q - this.lost) : q, -4, 4); } else this.lost = 0; const far = Math.abs(this.lost); this.stray = first ? 0 : damp(this.stray, Math.sign(this.lost) * clamp(far - 0.9, 0, 1.2) * smooth(3.9, 3.2, far), 4, dt);
    this.yaw.to(s.ref + this.stray, tw * wh * (calm ? 0.75 : 1), dt, (calm ? 1.3 : flying ? 1.8 : lerp(2.1, 2.4, tall)) * wh, calm ? 6 : 12, (cruise ? 0.5 : lerp(0.6, 0.95, tall)) * wh);
    const big = Math.abs(az - this.az.x) > 1.6; this.az.to(az, hero ? 5.2 : big || over ? 3.4 : flying ? 4 : 2.1, dt, (hero ? 2.4 : big ? 1.9 : clamp(2.5 - Math.sign(az - this.az.x) * this.yaw.v, 0.35, 1.1)) * slow, (big || hero ? 13 : 4) * slow);
    this.up.to(up + this.lift, 3 * fast, dt, flying ? 9 : 4, flying ? 60 : 14);
    const o = this.yaw.x + this.az.x, d = this.dist.x * this.near + this.push.x, fx = -Math.sin(o), fz = -Math.cos(o); P.set(sub.boat.x - fx * d, 0, sub.boat.z - fz * d);
    const low = flying || hero || over ? 1.0 : 2.75, sea = Math.max(w.sea(P.x, P.z), w.sea(P.x + b.vx * 0.12, P.z + b.vz * 0.12)), y0 = Math.max(sea + low, w.ground(P.x, P.z) + 2.4); if (first) this.floor.set(y0); this.floor.to(y0, 6, dt, 12, 80); // 浪起来时镜头先抬，不会被没过去
    const y1 = this.y + this.up.x, soft2 = 0.35, e = y1 - this.floor.x; P.y = e > soft2 ? y1 : this.floor.x + soft2 * Math.exp((e - soft2) / soft2); // 离地板近了就软软地托住，不硬卡
    this.pos.copy(P);

    // ───── 看哪儿：把外框摆正，装不下就先张视角、再慢慢退远 ─────
    let yy = o, pp = 0, need = Math.tan(fov * DEG * 0.5), now = need; const asp = c.aspect, sx = calm ? 0.77 : 0.84, sy = sx; // 稳镜头转得慢，四边多留一点余地
    if (cruise && sub.auxK <= 0.01) { V.set(sub.boat.x + fx * 14, this.y + 1.2, sub.boat.z + fz * 14).sub(P); yy = Math.atan2(-V.x, -V.z); pp = Math.atan2(V.y, Math.hypot(V.x, V.z)); V.copy(sub.head).sub(P); const q = Math.atan2(V.y - 1.9, Math.hypot(V.x, V.z)) + Math.atan(need * 0.84); if (q < pp) pp = q; }
    else { // 先按角度取正中（怎么都不会跑飞），再按画面里的位置修两遍
      V.copy(sub.head).sub(P); const y0 = Math.atan2(-V.x, -V.z); let a0 = 9, a1 = -9; for (let i = 0; i < n; i++) { V.copy(this.pts[i]!).sub(P); const q = clamp(wrapPi(Math.atan2(-V.x, -V.z) - y0), -1.9, 1.9); a0 = Math.min(a0, q); a1 = Math.max(a1, q); } yy = y0 + (a0 + a1) / 2;
      a0 = 9; a1 = -9; for (let i = 0; i < n; i++) { V.copy(this.pts[i]!).sub(P); const q = Math.atan2(V.y, Math.max(0.6, -V.x * Math.sin(yy) - V.z * Math.cos(yy))); a0 = Math.min(a0, q); a1 = Math.max(a1, q); } pp = (a0 + a1) / 2;
      for (let it = 0; it < 3; it++) { // 竖屏上下有富余：整组往下放一点，露出天和海平线，别让下半截空着一大片水
        const cp = Math.cos(pp), sp = Math.sin(pp); D.set(-Math.sin(yy) * cp, sp, -Math.cos(yy) * cp); R.set(Math.cos(yy), 0, -Math.sin(yy)); U.crossVectors(R, D); let x0 = 9, x1 = -9, y2 = 9, y3 = -9;
        for (let i = 0; i < n; i++) { V.copy(this.pts[i]!).sub(P); const z = Math.max(0.8, V.dot(D)), x = clamp(V.dot(R) / z, -3, 3), y = clamp(V.dot(U) / z, -3, 3); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y2 = Math.min(y2, y); y3 = Math.max(y3, y); }
        need = clamp(Math.max((x1 - x0) / 2 / (sx * asp), (y3 - y2) / 2 / sy), 0.2, 1.3); if (it < 2) { yy -= clamp((x0 + x1) / 2, -0.4, 0.4) * 0.7; pp = clamp(pp + clamp((y2 + y3) / 2 - need * (hero ? 0 : 0.05 - tall * Math.min(flying ? 0.36 : 0.18, 1 - (y3 - y2) / 2 / (need * sy))), -0.4, 0.4) * 0.7, -0.9, 1); }
      }
    }
    // 眼下的朝向还没转到位，边上快装不下了，就先张开视角兜住，而不是猛地拨过去
    { const y = o + this.dy.x, p = this.pp.x, cp = Math.cos(p), sp = Math.sin(p); D.set(-Math.sin(y) * cp, sp, -Math.cos(y) * cp); R.set(Math.cos(y), 0, -Math.sin(y)); U.crossVectors(R, D); let m = 0; for (let i = 0; i < n; i++) { V.copy(this.pts[i]!).sub(P); const z = Math.max(0.8, V.dot(D)); m = Math.max(m, Math.abs(V.dot(R)) / (z * asp), Math.abs(V.dot(U)) / z); } if (!(cruise && sub.auxK <= 0.01)) now = Math.max(need, m / 0.92); else now = need; }
    const base = Math.tan(fov * DEG * 0.5), r = need / base; if (cruise) this.dist.to(dist, 2.4, dt, 5, 12); else this.dist.to(over ? dist : clamp(this.dist.x * lerp(1, r, 0.8), dMin, dMax), 2.6 * fast, dt, over ? 60 : 7, over ? 90 : 26, over ? 0.9 : 0);
    const want = clamp((2 * Math.atan(now)) / DEG, fov * 0.8, fMax); this.fov.to(want, want > this.fov.x ? 12 : 2.6, dt, 90, 700);
    if (first) { this.dy.set(wrapPi(yy - o)); this.pp.set(pp); this.fov.set(want); }
    const lw = (hero ? lerp(8.5, 6, smooth(0.2, 0.7, this.hero)) : 8.5) * (calm ? 0.8 : 1); const e2 = wrapPi(yy - o), run = Math.max(0, Math.sign(e2 - this.dy.x) * (this.yaw.v + this.az.v)); this.dy.to(e2, lw, dt, Math.max(0.5, (calm ? 1.6 : 2.4) - run), calm ? 8 : 12, 0.9); this.pp.to(pp, lw, dt, calm ? 1.4 : 2, calm ? 8 : 12, 0.9);
    this.tilt.to(calm || hero || over ? 0 : -b.lean * 0.075 * smooth(4, 14, b.speed) * (b.hop > 0.3 ? 0.5 : 1), 4, dt, 0.8, 5);
  }
  private put(c: THREE.PerspectiveCamera) {
    this.q.setFromEuler(E.set(this.pp.x, this.yaw.x + this.az.x + this.dy.x, this.tilt.x, 'YXZ')); c.position.copy(this.pos); c.quaternion.copy(this.q); c.fov = this.fov.x;
    const tr = this.trauma * this.trauma; if (tr > 1e-4 && !this.steady) { const t = this.t * 31; c.quaternion.multiply(Q.setFromEuler(E.set(Math.sin(t) * 0.018 * tr, Math.sin(t * 1.3 + 1) * 0.018 * tr, Math.sin(t * 0.8 + 2) * 0.026 * tr))); c.position.y += Math.sin(t * 1.1) * 0.1 * tr; }
    c.updateProjectionMatrix(); c.updateMatrixWorld();
  }
  /** 船和镜头之间有没有岛或礁石：挡着就先往另一侧让，两侧都挡就凑近、抬高。隔几帧看一次 */
  private see(s: RideState, sub: Subject, w: CamWorld, az: number, dt: number, on: boolean): number {
    if ((this.barT -= dt) <= 0) { this.barT = 0.12; const now = on ? this.block(s.ref + az, sub, w) : 0; let best = 0; if (now > 0.05) { let bc = now; for (const t of [-0.4, 0.4, -0.8, 0.8]) { const q = this.block(s.ref + az + t, sub, w) + Math.abs(t) * 0.25; if (q < bc - 0.1) { bc = q; best = t; } } this.near2 = clamp(1 - bc * 0.45, 0.55, 1); } else this.near2 = 1; this.gap2 = best; }
    this.gap = damp(this.gap, this.gap2, 2.5, dt); this.near = damp(this.near, this.near2, 3, dt); this.lift = damp(this.lift, (1 - this.near2) * 3, 2.5, dt); return this.gap;
  }
  private block(yaw: number, sub: Subject, w: CamWorld) { const d = this.dist.x + 1.5, h = this.up.x, bx = Math.sin(yaw), bz = Math.cos(yaw); let q = 0; for (const u of [0.4, 0.7, 1]) { const x = sub.boat.x + bx * d * u, z = sub.boat.z + bz * d * u, y = lerp(1.6, h, u); q += clamp((w.ground(x, z) + 0.9 - y) * 0.6 + 0.4) * 0.5; if (w.rock?.(x, z, 0.8)) q += 0.5; } return Math.min(1, q); }
}
