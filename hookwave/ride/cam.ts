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
  /** 次要的一个点：落点、来抢的大鱼、瞄着的鱼影。k 0..1 慢慢算进来，r 半径 */ aux: THREE.Vector3; auxR: number; auxK: number; /** 落点圈多大，0 为没有圈 */ ring: number;
  /** 鱼身上另外几处也不能出画的点（尾鳍尖、背鳍尖、满天沙丁里最高最远的），前 extraN 个有效 */ extra: THREE.Vector3[]; extraN: number;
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
const DEG = Math.PI / 180, N = 36, X = 6;

export class RideCam {
  /** 稳镜头：不震、不倾、转得更慢 */ steady = false; /** 触屏：左下角有摇杆，船别躲到那儿去 */ touch = false;
  /** 不带震动的朝向，量测用 */ readonly q = new THREE.Quaternion(); /** 换过几次边，量测用 */ flips = 0;
  /** 鱼在天上时镜头偏向哪一边 */ private lean = 1;
  private yaw = new Knob(0, true); private az = new Knob(0); private dist = new Knob(6); private up = new Knob(3.3); private dy = new Knob(0); private pp = new Knob(-0.2); private fov = new Knob(56); private tilt = new Knob(0); private push = new Knob(0); private floor = new Knob(3);
  private y = 0; private sp = 12; private side = 1; private sideT = 0; private leanLP = 0; private near = 1; private lift = 0; private barT = 0; private trauma = 0; private first = true; private t = 0; private hero = -1; private whip = 0; private whipAt = 0; private half = 1; private spun = 0; private lost = 0; private stray = 0; private gone = 0; private fall = 1; private near2 = 1; private gap = 0; private gap2 = 0; private readonly pos = new THREE.Vector3();
  /** 离水的硬底线此刻是多少；镜头自己走得多快；浪圈还要闹多久 */ private hard = 2; private readonly go = new THREE.Vector3(); private readonly was = new THREE.Vector3(); private swell = 0;
  /** 人挡着鱼时再绕开多少 */ private dodge = 0; /** 起跳那一段先不换边 */ private pin = false; private readonly extra = Array.from({ length: X }, () => new THREE.Vector3()); private extraN = 0;
  private readonly nose = new THREE.Vector3(); private readonly tail = new THREE.Vector3(); private readonly pts = Array.from({ length: N }, () => new THREE.Vector3());
  kick(v: number) { if (!this.steady) this.trauma = Math.min(1, this.trauma + v); }
  snap() { this.first = true; this.hero = -1; this.whip = 0; this.trauma = 0; this.near = 1; this.lift = 0; this.leanLP = 0; this.near2 = 1; this.gap = this.gap2 = 0; this.barT = 0; this.side = 1; this.sideT = 0; this.swell = this.dodge = this.hop = this.extraN = 0; this.open = this.pin = false; }
  event(e: RideEvent, s: RideState) {
    if (e.k === 'wave' || (e.k === 'slam' && e.size > 3)) this.swell = 3.2;
    if (e.k === 'catch' && !s.air?.over) this.hero = 0; else if (e.k === 'bite') this.hero = -1;
    else if (e.k === 'act' && e.id === 'cut') this.turn(e.side, 1.6); else if (e.k === 'toss') this.turn(1, 0); else if (e.k === 'whip') { this.whip = 0.85; this.whipAt = this.yaw.x; }
  }
  /** 镜头绕在船前时，画面的左右和船的左右是反的：转回来之前先别把方向交给玩家 */
  steer() { return smooth(0, 0.4, Math.cos(this.az.x)); }
  /** 正脸看够了，玩家已经急着动手：提前绕回船后 */
  hurry() { if (this.hero > 0.9) this.hero = -1; }
  /** 机位换到哪一侧。刚换过就先不换，免得来回晃 */
  private turn(side: number, hold: number) { if (side === this.side || this.sideT < hold || this.pin) return; this.side = side; this.sideT = 0; this.flips++; }

  /** rdt 为真实时间：慢动作里镜头照常走 */
  apply(c: THREE.PerspectiveCamera, s: RideState, sub: Subject, w: CamWorld, rdt: number) { const n = Math.min(4, Math.max(1, Math.ceil(rdt / 0.034))); for (let i = 0; i < n; i++) this.step(c, s, sub, w, rdt / n); this.put(c); }
  private step(c: THREE.PerspectiveCamera, s: RideState, sub: Subject, w: CamWorld, dt: number) {
    const first = this.first, a = s.air, f = s.fish, b = s.boat, calm = this.steady, tall = clamp((1.25 - c.aspect) / 0.6); this.first = false; this.t += dt; this.sideT += dt; this.trauma = Math.max(0, this.trauma - dt * 1.7);
    this.swell = Math.max(0, this.swell - dt); const over = !!a?.over && (s.phase === 'air' || s.phase === 'caught'), flying = s.phase === 'air' && !over, giant = f?.id === 'whaleshark', fight = s.phase === 'fight' || s.phase === 'hook' || s.phase === 'dizzy', cruise = s.phase === 'cruise' || s.phase === 'cast' || s.phase === 'lost', k = a ? clamp(a.t / a.dur) : 0, act = s.phase === 'fight' ? f!.act : 'swim', busy = f?.phase !== 'end', early = act === 'leap' && (f!.phase === 'tell' || (f!.phase === 'go' && f!.t < f!.dur * 0.35));
    // 接住之后的正脸：到点就回，玩家急着走就提前回
    if (this.hero >= 0) { this.hero += dt; if (this.hero > 1.75 || (s.phase !== 'caught' && this.hero > 0.4)) this.hero = -1; }
    const hero = this.hero >= 0 && s.phase === 'caught';
    // 站哪一侧：船往左切就站到右边，船在画面左、鱼在右。一直压着才换，换一次至少管两秒多
    this.leanLP = damp(this.leanLP, fight ? b.lean : 0, 1.5, dt); if (act === 'charge' && f!.phase !== 'tell') { if (Math.abs(b.lean) > 0.4) this.turn(Math.sign(b.lean), 1.2); } else if (fight && Math.abs(this.leanLP) > 0.5) this.turn(-Math.sign(this.leanLP), 4);
    // 鱼眼下在人的哪一边，就让它留在那一边：鱼从侧面往前头游时，方位跟着换过去，镜头的朝向反而几乎不动；不换的话鱼要从人背后横穿过去，正好挡住该看的那一下
    if (fight && sub.fish && !first && Math.abs(this.leanLP) < 0.35 && (s.phase === 'dizzy' || act === 'dive' || act === 'run' || act === 'leap' || (act === 'swim' && s.phase === 'fight'))) { const p = this.pos, e = wrapPi(Math.atan2(p.x - sub.body.x, p.z - sub.body.z) - Math.atan2(p.x - sub.head.x, p.z - sub.head.z)); if (Math.abs(e) > 0.12) this.turn(-Math.sign(e), s.phase === 'dizzy' ? 0.9 : 2.2); }

    // ───── 想要的机位：方位、远近、高低、视角 ─────
    let az = 0, dist = 6.2, up = 3.2, fov = 57, dMin = 5, dMax = 8.5, fMax = 74, fast = 1;
    if (hero) { az = 2.2; dist = 4.8 + 1.6 * tall; up = 1.55; fov = 44; dMin = 4.2; dMax = 7.5; fMax = lerp(74, 52 + 6 * tall, smooth(0.3, 0.9, this.hero)); fast = 1.5; if (sub.auxK > 0 && sub.auxR > 2.5) { dist += sub.auxR * 0.9; dMax += sub.auxR * 1.5; fMax = 76; up += 0.5; } } // 虎口夺食：扑空的大家伙就在人身后，退远了一起拍
    else if (over) { // 巨物：镜头慢下来，放船先从它底下钻过去，自己绕到它要落下的那一侧，让它砸在镜头和船中间，几乎糊到脸上；落水以后再一口气追上船。全程不转身
      const back = s.phase === 'caught' ? smooth(0.7, 1.5, s.pt) : 0, gone = f ? (b.x - f.x) * -Math.sin(s.ref) + (b.z - f.z) * -Math.cos(s.ref) : 0; if (s.phase === 'air' && k < 0.3) this.fall = Math.sign(a!.off) || 1; az = lerp(this.fall * 1.05 * smooth(0.1, 0.5, k), 0, back); dist = lerp(Math.max(lerp(8, 14.2, smooth(0.02, 0.24, k)), gone + 10), 6.4, back); up = lerp(1.35, 3.2, back); fov = lerp(60, 57, back); dMin = 6; dMax = back > 0 ? 6.4 + (dist - 6.4) * 1.1 : dist + 3; fMax = lerp(86, 70, back); fast = back > 0 ? 1.5 : 1.2; if (back <= 0) up += 1.1 * smooth(0.8, 0.98, k); // 它一落水就掀起一圈大浪，赶在浪到之前先抬起来
    }
    else if (flying) { if (k < 0.12 && !a!.bounce) this.lean = Math.sign(a!.off) || 1; /* 落点在哪边，镜头就往哪边让：画面里圈和箭头才对得上 */ const pre = a!.steal?.go || Math.abs(a!.off) > a!.r * 0.9 ? 0 : smooth(0.5, 0, (1 - k) * a!.dur); az = this.lean * (lerp(0.42, 0.35, tall) + 0.4 * pre); dist = 5.6; up = lerp(1.3, 2.0, smooth(0.55, 1, k)); fov = 62; dMin = 5; dMax = 9.5; fMax = 82; fast = 1.7; if (a!.steal) { const q = a!.steal.go ? 1 : a!.steal.k; up = lerp(up, 3.3, q); az += this.lean * 0.22 * q * (1 - tall); } } // 底下有大鱼等着：站高、偏开一点，落点和黑影才不被船头和人挡住；它一蹿起来就要接着打，正好已经在拉扯的高度上
    else if (fight) {
      az = this.side * lerp(act === 'dive' && busy ? 1.02 : 0.68, act === 'dive' && busy ? 0.3 : 0.1, tall); const small = f?.id === 'sardine', act2 = giant && act !== 'swim' && act !== 'run' && busy; dist = giant ? 8.2 : small ? 4.7 : 5.5; up = giant ? 3.8 : 3.05; fov = small ? 51 : 56; dMin = giant ? 6 : small ? 4 : 4.5; dMax = giant ? 16 : 9; fMax = 78; if (act2) { dist += 2.8; dMin = 9; fov += 5; up += 0.3; } // 大家伙一有前兆就先退开，等它真动起来再退就来不及了
      if (s.phase === 'dizzy') { fov = 53 - 5 * s.charge; up -= 0.15; } else if (busy) { if (act === 'dive' && f!.phase !== 'win') up += 1.1; else if (early) up += 0.8; else if (act === 'charge') { up += 0.3 + 1.2 * tall; dist += 1.2 + 4 * tall; if (!giant && f!.phase !== 'tell') { dMin = 6.8; dist += 1; } } }
    }
    if (tall) { // 竖屏：宽度金贵，鱼摆在船的正上方，镜头站高一点顺着线往下看
      dist *= 1 + (over ? 0.55 : 0.3) * tall; dMax *= 1 + 0.9 * tall; if (!over) fast *= 1 + 0.6 * tall; dMin *= 1 + 0.2 * tall; if (!over && !flying && !hero) up *= 1 + 0.7 * tall; fov += 8 * tall; fMax += 9 * tall; if (flying) { dist += 1.5 * tall; dMin += 1.8 * tall; if (sub.ring) up = lerp(up, lerp(3.4, 6.2, smooth(0.1, 0.55, k)), tall); } } // 鱼上了天：越飞越站高，落点圈才是个圆，不是贴着海平线的一道缝
    // 快起来：视角张开、镜头压低一点；猛一加速，船先蹿出去，镜头随后才跟上
    this.sp = first ? b.speed : damp(this.sp, b.speed, 1.3, dt); const gust = calm ? 0 : clamp((b.speed - this.sp) * 0.13, -0.5, 1.3) + b.surge * (cruise || fight ? 0.7 : 0), quick = smooth(10, 24, b.speed) * (hero || over ? 0 : 1); fov += (calm ? 3 : 8) * quick + (calm ? 0 : 4) * b.surge * (hero || over ? 0 : 1); if (fight || cruise) up -= 0.25 * quick;
    this.push.to(gust, 5, dt, 6, 40);

    // ───── 要紧的点 ─────
    const soft = first ? 1 : 1 - Math.exp(-11 * dt); let n = 0; const add = (v: THREE.Vector3) => this.pts[Math.min(n++, N - 1)]!.copy(v); this.spun = damp(this.spun, Math.abs(b.spin) > 0.3 ? 1 : 0, 9, dt); // 掀得打转时只认船心，镜头不跟着船头画圈
    if (sub.fish) { // 鱼在翻腾，头尾转得飞快：把「头尾相对鱼心」磨平了再用。换成更大的鱼时也慢慢长大
      V.copy(sub.nose).sub(sub.body); this.nose.lerp(V, soft); V.copy(sub.tail).sub(sub.body); this.tail.lerp(V, soft); const r = sub.nose.distanceTo(sub.tail) / 2; this.half = first ? r : damp(this.half, r, 6, dt);
      add(sub.body).add(this.nose); add(sub.body).add(this.tail); if (!giant) { add(sub.body).y += this.half * 0.55; add(sub.body).y -= this.half * 0.35; }
      const m = Math.min(X, sub.extraN); for (let i = 0; i < m; i++) { const e = this.extra[i]!; V.copy(sub.extra[i]!).sub(sub.body); if (i < this.extraN) e.lerp(V, soft); else e.copy(V); add(sub.body).add(e); } this.extraN = m; if (giant && act === 'dive' && f!.phase === 'tell') add(sub.body).y += this.half * 1.5; // 大家伙扎下去之前先把尾巴高高甩起来，天上那一截提前留好
      if (f && (fight || flying)) { const q = (giant ? 0.3 : 0.16) * s.slow; add(sub.body).add(V.set((f.vx - b.vx) * q, clamp(f.vy, -9, giant ? 16 : 12) * (giant ? 0.3 : 0.28) * s.slow + (f.y > 0 && (giant || f.vy > 0) ? this.half * (giant ? 0.85 : 0.5) : 0), (f.vz - b.vz) * q)); } // 它马上要到的地方也先留出来，大家伙翻起来头尾都够得着天，留得更多
    }
    if (this.whip > 0) { this.whip -= dt; if (fight && f) for (const i of [-1, 1]) { const q = this.whipAt + i * 0.75, l = 6 + f.draw * 0.35; add(sub.boat).add(V.set(-Math.sin(q) * l, 0.4, -Math.cos(q) * l)); } } // 抡圆：从这一侧甩到那一侧，两头都先框进来，镜头就不用追着它甩
    if (over && s.phase === 'caught') { const u = smooth(0.25, 0.8, s.pt); for (let i = 0; i < n; i++) this.pts[i]!.lerp(sub.head, u); }
    this.gone = first ? 0 : damp(this.gone, fight && f ? smooth(2.5, 3.1, Math.abs(this.lost)) * smooth(9, 16, Math.hypot(f.x - b.x, f.z - b.z)) : 0, 5, dt); if (this.gone > 0.01) for (let i = 0; i < n; i++) this.pts[i]!.lerp(sub.head, this.gone); // 鱼跑到正背后老远：两头装不下时先保住人和船
    // 人两边各留一点，别让他贴着画面边；蓄力时头顶也先留出来，甩那一下人会跳起来、竿举过头顶
    const o0 = this.yaw.x + this.az.x, hx = Math.cos(o0) * 0.8, hz = -Math.sin(o0) * 0.8, rise = s.phase === 'dizzy' ? 1.7 * s.charge : flying && s.pt < 0.7 ? 2.6 : 0; for (const i of [-1, 1]) { const q = add(sub.head); q.x += hx * i; q.z += hz * i; } if (flying && s.pt < 0.7) add(sub.tip).y += 0.2;
    add(sub.head).y += 0.4 + rise; add(sub.head).y -= 1.7; add(sub.bow).lerp(sub.boat, this.spun); add(sub.port).lerp(sub.star, 0.5); if (sub.tight) add(sub.tip); if (flying || over) add(sub.stern); if (hero) { add(sub.port); add(sub.star); }
    if (sub.auxK > 0.01) for (const i of [-1, 1]) { V.copy(sub.aux); if (sub.auxR) V.y += i * sub.auxR; V.lerp(sub.head, 1 - smooth(0, 1, sub.auxK)); add(V); if (!sub.auxR) break; }
    if (sub.ring && tall > 0.01 && sub.auxK > 0.01) for (const i of [-1, 1]) { const q = i * sub.ring * 0.8 * tall; V.copy(sub.aux); V.x += Math.cos(o0) * q; V.z -= Math.sin(o0) * q; add(V.lerp(sub.head, 1 - smooth(0, 1, sub.auxK))); } // 竖屏窄，圈的左右两边也要框进来

    // ───── 摆机位 ─────
    this.y = first ? sub.boat.y : damp(this.y, sub.boat.y, 3, dt); az += this.see(s, sub, w, az, dt, fight || cruise || hero);
    const slow = calm ? 0.6 : 1, tw = hero ? 5 : flying ? 5 : cruise ? 3.4 : act === 'charge' ? 5 : lerp(3, 7, tall); if (first) { this.yaw.set(s.ref); this.az.set(az); this.dist.set(dist); this.up.set(up); this.fov.set(fov); } // ref 每秒最多转两弧度，镜头顺着它的速度走
    // 鱼窜到船侧后方去了，而操舵的方向还没跟上：镜头自己先绕过去，顶多绕七十度，它从背后一晃而过时不追
    const wh = this.whip > 0 ? 0.4 : 1; if (fight && f) { const q = wrapPi(Math.atan2(b.x - f.x, b.z - f.z) - s.ref); this.lost = clamp(Math.abs(q) > 2 && this.lost ? this.lost + wrapPi(q - this.lost) : q, -4, 4); } else this.lost = 0; const far = Math.abs(this.lost); this.stray = first ? 0 : damp(this.stray, Math.sign(this.lost) * clamp(far - 0.9, 0, 1.2) * smooth(3.9, 3.2, far), 4, dt);
    az = this.clear(s, sub, az, up + this.lift, dt, fight, flying, early, tall);
    this.yaw.to(s.ref + this.stray, tw * wh * (calm ? 0.75 : 1), dt, (calm ? 1.3 : flying ? 1.8 : lerp(2.1, this.pin ? 2.15 : 2.4, tall)) * wh, calm ? 6 : 12 - 2 * tall, (cruise ? 0.5 : lerp(0.6, 0.95, tall)) * wh);
    const big = Math.abs(az - this.az.x) > 1.6; this.az.to(az, hero ? 5.2 : this.pin ? 4.2 : big || over ? 3.4 : flying ? 4 : 2.1 + 2.4 * Math.abs(this.dodge), dt, (hero ? 2.4 : this.pin ? clamp(2.4 - Math.sign(az - this.az.x) * this.yaw.v, 0.35, 2.2) : big ? 1.9 : clamp(2.5 - Math.sign(az - this.az.x) * this.yaw.v, 0.35, 1.1)) * slow, (this.pin ? 10.8 : big || hero ? 11 : act === 'charge' ? 8 : 4 + 10 * Math.abs(this.dodge)) * slow);
    this.up.to(up + this.lift + this.hop, this.rush ? 6 : 3 * fast, dt, flying ? 9 : this.rush ? 6.5 : 4, flying ? 60 : this.rush ? 34 : 14);
    const o = this.yaw.x + this.az.x, d = this.dist.x * this.near + this.push.x, fx = -Math.sin(o), fz = -Math.cos(o); P.set(sub.boat.x - fx * d, 0, sub.boat.z - fz * d);
    // 离水：先看脚下与马上要到的地方（按镜头自己走的速度算，它常比船快），有大浪圈时连四周一圈都看，弹簧提前抬上去；最后一道硬底线只是兜底，自己也是慢慢升降的，所以不会一跳
    if (first) this.was.copy(P); if (dt > 0) { V.copy(P).sub(this.was).divideScalar(dt); if (V.lengthSq() > 3600) V.set(0, 0, 0); this.go.lerp(V, 1 - Math.exp(-6 * dt)); } this.was.copy(P);
    const ride = over && s.phase === 'caught', low = fight ? 2.85 : cruise ? 2.75 : ride ? 2.1 : over ? lerp(1.15, 2.1, smooth(0.8, 0.98, k)) : 1.15; let sea = w.sea(P.x, P.z); const here = sea; for (const q of [0.18, 0.4]) sea = Math.max(sea, w.sea(P.x + this.go.x * q, P.z + this.go.z * q)); if (this.swell > 0) for (let i = 0; i < 5; i++) { const q = o + i * 1.2566; sea = Math.max(sea, w.sea(P.x + this.go.x * 0.2 + Math.sin(q) * 3.6, P.z + this.go.z * 0.2 + Math.cos(q) * 3.6)); }
    const y0 = Math.max(sea + low, w.ground(P.x, P.z) + 2.4); if (first) this.floor.set(y0); this.floor.to(y0, 7, dt, 12, 90);
    const y1 = this.y + this.up.x, soft2 = 0.35, e = y1 - this.floor.x; P.y = e > soft2 ? y1 : this.floor.x + soft2 * Math.exp((e - soft2) / soft2); // 离地板近了就软软地托住，不硬卡
    const h0 = fight ? 2.62 : cruise ? 2.2 : ride ? 1.4 : 0.95; this.hard = first ? h0 : this.hard + clamp(h0 - this.hard, -5 * dt, 2.2 * dt); P.y = Math.max(P.y, here + this.hard);
    this.pos.copy(P);

    // ───── 看哪儿：把外框摆正，装不下就先张视角、再慢慢退远 ─────
    let yy = o, pp = 0, need = Math.tan(fov * DEG * 0.5), now = need; const asp = c.aspect, sx = over ? 0.82 : calm ? 0.77 : lerp(0.84, 0.785, tall), sy = over ? 0.76 : calm ? 0.77 : 0.84; // 稳镜头转得慢，四边多留一点余地；竖屏左右窄，鱼一甩头就出去了，也多留一点
    if (cruise && sub.auxK <= 0.01) { V.set(sub.boat.x + fx * 14, this.y + 1.2, sub.boat.z + fz * 14).sub(P); yy = Math.atan2(-V.x, -V.z); pp = Math.atan2(V.y, Math.hypot(V.x, V.z)); V.copy(sub.head).sub(P); const q = Math.atan2(V.y - 1.9, Math.hypot(V.x, V.z)) + Math.atan(need * 0.84); if (q < pp) pp = q; }
    else { // 先按角度取正中（怎么都不会跑飞），再按画面里的位置修两遍
      V.copy(sub.head).sub(P); const y0 = Math.atan2(-V.x, -V.z); let a0 = 9, a1 = -9; for (let i = 0; i < n; i++) { V.copy(this.pts[i]!).sub(P); const q = clamp(wrapPi(Math.atan2(-V.x, -V.z) - y0), -1.9, 1.9); a0 = Math.min(a0, q); a1 = Math.max(a1, q); } yy = y0 + (a0 + a1) / 2;
      a0 = 9; a1 = -9; for (let i = 0; i < n; i++) { V.copy(this.pts[i]!).sub(P); const q = Math.atan2(V.y, Math.max(0.6, -V.x * Math.sin(yy) - V.z * Math.cos(yy))); a0 = Math.min(a0, q); a1 = Math.max(a1, q); } pp = (a0 + a1) / 2;
      const last = over ? 4 : 2; for (let it = 0; it <= last; it++) { // 竖屏上下有富余：整组往下放一点，露出天和海平线，别让下半截空着一大片水。巨物在头顶那几秒左右都空着（aside）：船和它一起让到一侧三分之一处，正中下方的提示才不会盖住人；它落下来时船本来就该在那一侧
        const cp = Math.cos(pp), sp = Math.sin(pp); D.set(-Math.sin(yy) * cp, sp, -Math.cos(yy) * cp); R.set(Math.cos(yy), 0, -Math.sin(yy)); U.crossVectors(R, D); let x0 = 9, x1 = -9, y2 = 9, y3 = -9;
        for (let i = 0; i < n; i++) { V.copy(this.pts[i]!).sub(P); const z = Math.max(0.8, V.dot(D)), x = clamp(V.dot(R) / z, -3, 3), y = clamp(V.dot(U) / z, -3, 3); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y2 = Math.min(y2, y); y3 = Math.max(y3, y); }
        need = clamp(Math.max((x1 - x0) / 2 / (sx * asp), (y3 - y2) / 2 / sy), 0.2, 1.3); const wide = (x1 - x0) / 2, aside = over && s.phase === 'air' ? this.fall * clamp(0.8 * need * asp - wide, 0, (this.touch ? 0.2 : 0.42) * need * asp) * smooth(0.12, 0.4, k) * (1 - tall) : 0; if (it < last) { yy -= clamp((x0 + x1) / 2 + aside, -0.4, 0.4) * 0.7; pp = clamp(pp + clamp((y2 + y3) / 2 - need * (hero ? 0 : 0.05 - tall * Math.min(flying ? 0.36 : 0.18, 1 - (y3 - y2) / 2 / (need * sy))), -0.4, 0.4) * 0.7, -0.9, 1); }
      }
    }
    // 眼下的朝向还没转到位，边上快装不下了，就先张开视角兜住，而不是猛地拨过去
    { const y = o + this.dy.x, p = this.pp.x, cp = Math.cos(p), sp = Math.sin(p); D.set(-Math.sin(y) * cp, sp, -Math.cos(y) * cp); R.set(Math.cos(y), 0, -Math.sin(y)); U.crossVectors(R, D); let m = 0; for (let i = 0; i < n; i++) { V.copy(this.pts[i]!).sub(P); const z = Math.max(0.8, V.dot(D)); m = Math.max(m, Math.abs(V.dot(R)) / (z * asp), Math.abs(V.dot(U)) / z); } if (!(cruise && sub.auxK <= 0.01)) now = Math.max(need, m / 0.92); else now = need; }
    const base = Math.tan(fov * DEG * 0.5), r = need / base; if (cruise) this.dist.to(dist, 2.4, dt, 5, 12); else this.dist.to(over ? dist : clamp(this.dist.x * lerp(1, r, 0.8), dMin, dMax), 2.6 * fast, dt, over ? 60 : 7, over ? 90 : 26, over ? 0.9 : 0);
    const want = clamp((2 * Math.atan(now)) / DEG, fov * 0.8, fMax); const snap = giant && act === 'dive' && fight; this.fov.to(want, want > this.fov.x ? (snap ? 18 : 12) : 2.6, dt, snap ? 130 : 90, snap ? 1500 : 700); // 大家伙扎下去是一眨眼尾巴朝天，视角得跟着弹开
    if (first) { this.dy.set(wrapPi(yy - o)); this.pp.set(pp); this.fov.set(want); }
    const lw = (hero ? lerp(8.5, 6, smooth(0.2, 0.7, this.hero)) : 8.5) * (calm ? 0.8 : 1); const e2 = wrapPi(yy - o), run = Math.max(0, Math.sign(e2 - this.dy.x) * (this.yaw.v + this.az.v)); this.dy.to(e2, lw, dt, Math.max(0.5, (calm ? 1.6 : 2.4) - run), calm ? 8 : 12 - 5 * tall, 0.9); this.pp.to(pp, lw, dt, calm ? 1.4 : 2, calm ? 8 : 12, 0.9);
    this.tilt.to(calm || hero || over ? 0 : -b.lean * 0.075 * smooth(4, 14, b.speed) * (b.hop > 0.3 ? 0.5 : 1), 4, dt, 0.8, 5);
  }
  /** 人不许挡着鱼：从船心、鱼、镜头三点算出镜头至少要偏开多少，鱼才从人身侧露出来，不够就补上，不等真挡住了再绕；正要从人背后过、一时绕不开，就先站高（hop），从人头顶上看过去。补的那份自己磨平，走的还是方位和高低那两根弹簧，不会跳。
   *  起跳前兆和下扎（quick）那一下，鱼常贴着船头绕到另一边去，方向一秒能变两百度，追是追不上的：照它眼下的走法往前推四成秒，看它到时候在镜头的哪一边，镜头就从那一边看——这样镜头自己几乎不用转 */
  private clear(s: RideState, sub: Subject, az: number, high: number, dt: number, fight: boolean, flying: boolean, early: boolean, tall: number): number {
    const quick = early || (fight && s.fish?.act === 'dive' && s.fish.phase !== 'win'); let want = 0, k = 5, over = 0; this.pin = quick; if ((fight || flying) && sub.fish) {
      const p = this.pos, up = (v: THREE.Vector3) => (v.y - p.y) / Math.max(1, Math.hypot(v.x - p.x, v.z - p.z)), hid = smooth(0.09, -0.03, up(sub.body) - up(sub.head)); // 鱼在人头顶上方看得见，就不用绕
      const x = sub.body.x - sub.head.x, z = sub.body.z - sub.head.z, D = Math.max(1, Math.hypot(x, z)), d = Math.hypot(p.x - sub.head.x, p.z - sub.head.z), b = Math.atan2(-x, -z), o = this.yaw.x + this.az.x, now = wrapPi(o - b);
      if (this.open && dt > 0) { this.relV.x = damp(this.relV.x, clamp((x - this.rel.x) / dt, -30, 30), 12, dt); this.relV.y = damp(this.relV.y, clamp((z - this.rel.y) / dt, -30, 30), 12, dt); } else this.relV.set(0, 0); this.open = true; this.rel.set(x, z); const at = (T: number) => wrapPi(o - Math.atan2(-x - this.relV.x * T, -z - this.relV.y * T)), soon = at(0.22), then = at(0.4);
      this.held += dt; if (quick && this.held > 0.3 && Math.abs(then) > 0.1 && Math.abs(then) < 2.6 && Math.sign(then) !== this.side) { this.side = Math.sign(then); this.sideT = this.held = 0; this.flips++; az = -az; }
      if (quick && soon * this.side > 0.8) az = clamp(this.az.x - this.side * (soon * this.side - 0.8), -1.1, 1.1); // 已经让得够开了，再转鱼就要出画
      const goal = wrapPi(s.ref + this.stray + az - b), room = early ? 0.26 : 0.17, need = room + Math.asin(clamp((d * Math.sin(room)) / D, 0, 0.9)), side = quick || Math.abs(goal) < 0.06 ? this.side : Math.sign(goal);
      if (goal * side < need) want = side * Math.min(need - goal * side, 0.9) * (quick ? lerp(1, hid, tall) : hid) * (1 - 0.3 * tall); if (quick) k = 12;
      const cross = now * then < 0 && Math.abs(now) < 1.5 && Math.abs(then) < 1.6, D2 = clamp(Math.hypot(x + this.relV.x * 0.25, z + this.relV.y * 0.25), 2.6, D); this.rush = early || (fight && s.fish?.act === 'swim' && D < 7 && cross); // 平时游着，眼看要贴着船头横穿过去，也先抬：十有八九它一穿就起跳
      if (fight) { const top = sub.head.y + (this.rush ? 0.6 : 0.45), near = Math.min(Math.abs(now), Math.abs(soon), now * soon < 0 || (this.rush && cross) ? 0 : 9); over = clamp(top + ((top - sub.body.y) * d) / (this.rush ? D2 : D) - this.y - high, 0, this.rush ? 2 : 0.7) * (this.rush ? smooth(0.95, 0.5, near) : smooth(0.5, 0.25, near)); }
    } else this.open = this.rush = false;
    this.hop = damp(this.hop, over, this.rush ? 20 : 4, dt); return az + (this.dodge = damp(this.dodge, want, k, dt));
  }
  private open = false; private rel = new THREE.Vector2(); private relV = new THREE.Vector2(); private held = 9; private hop = 0; private rush = false;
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
