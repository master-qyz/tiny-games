// 镜头：站在船后头远远地看，稳字当头。朝向只跟着 s.ref 慢慢转，从不换边、不倾斜、不绕着人转；
// 鱼和船跑开了，靠平移和退远把它们框住，而不是转头去追——转头才让人晕，平移不会。
// 画面里永远留着海平线，它不歪不晃，眼睛就有个准头。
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
const DEG = Math.PI / 180, V = new THREE.Vector3(), D = new THREE.Vector3(), R = new THREE.Vector3(), U = new THREE.Vector3(), E = new THREE.Euler(), Q = new THREE.Quaternion();
/** 带速度的临界阻尼弹簧，速度封顶：起步收尾都是软的 */
class Knob {
  v = 0; constructor(public x: number) {}
  set(x: number) { this.x = x; this.v = 0; }
  to(t: number, w: number, dt: number, vm = 1e9) { const n = Math.max(1, Math.ceil(dt * w * 3)), h = dt / n; for (let i = 0; i < n; i++) { const a = w * w * (t - this.x) - 2 * w * this.v; this.v = clamp(this.v + a * h, -vm, vm); this.x += this.v * h; } return this.x; }
}

export class RideCam {
  /** 稳镜头：不震，转得更慢，站得更远 */ steady = false; /** 触屏：左右下角有按钮，底下多留一点 */ touch = false;
  /** 不带震动的朝向，量测用 */ readonly q = new THREE.Quaternion(); /** 换过几次边，量测用（现在从不换） */ flips = 0;
  private yaw = new Knob(0); private pitch = new Knob(-0.3); private dist = new Knob(11); private side = new Knob(0); private rise = new Knob(1.2); private lift = new Knob(0); private floor = new Knob(3);
  private readonly piv = new THREE.Vector3(); private readonly vel = new THREE.Vector3(); private readonly pos = new THREE.Vector3(); /** 这一场里退到过多远：退出去就稳在那儿，只慢慢收 */ private keep = 0; private fov = 50; private first = true; private hero = false; private trauma = 0; private t = 0; private barT = 0; private bar = 0; private half = 1;
  kick(v: number) { if (!this.steady) this.trauma = Math.min(1, this.trauma + v); }
  snap() { this.first = true; this.hero = false; this.trauma = 0; this.bar = this.barT = 0; }
  event(e: RideEvent, s: RideState) { if (e.k === 'catch' && !s.air?.over) this.hero = true; else if (e.k === 'bite' || e.k === 'done') this.hero = false; }
  /** 看够了，玩家急着动手：提前退回去 */
  hurry() { this.hero = false; }

  /** rdt 为真实时间：慢动作里镜头照常走 */
  apply(c: THREE.PerspectiveCamera, s: RideState, sub: Subject, w: CamWorld, rdt: number) { const n = Math.min(4, Math.max(1, Math.ceil(rdt / 0.034))); for (let i = 0; i < n; i++) this.step(c, s, sub, w, rdt / n); this.put(c); }
  private step(c: THREE.PerspectiveCamera, s: RideState, sub: Subject, w: CamWorld, dt: number) {
    const first = this.first, f = s.fish, a = s.air, b = s.boat, tall = clamp((1.25 - c.aspect) / 0.55), wide = clamp((c.aspect - 1.5) / 0.6), hero = this.hero && s.phase === 'caught', over = !!a?.over && s.phase === 'air', flying = s.phase === 'air', giant = f?.id === 'whaleshark', busy = s.phase === 'hook' || s.phase === 'fight' || s.phase === 'dizzy' || flying, calm = this.steady; this.first = false; this.t += dt; this.trauma = Math.max(0, this.trauma - dt * 2.2);
    // 朝向：只跟着操舵的参考方向，它自己已经很慢了
    const y = this.yaw.x + wrapPi(s.ref - this.yaw.x); if (first) this.yaw.set(s.ref); else this.yaw.to(y, 5, dt, calm ? 0.8 : 2.4);
    // 站多远、俯视多少：平时就远；大家伙再远；抛上天时放平一点，好看见天
    const near = (hero ? 7.6 : giant ? 15.5 : busy ? 12.4 : s.calm > 0 ? 13.4 : 10.8) * (1 + 0.18 * tall) * (calm ? 1.12 : 1) * (1 - 0.12 * wide), far = over || giant ? 26 : flying ? 21 : 16 * (1 + 0.25 * tall), tilt = (hero ? -9 : over ? -7 : flying ? -13 : -19) - 4 * tall + 3 * wide; this.fov = lerp(50, 60, tall) - 6 * wide;
    if (first) this.pitch.set(tilt * DEG); else this.pitch.to(tilt * DEG, 1.6, dt, 0.22);
    // 立足点跟着船走，稍稍慢半拍：船往边上切时在画面里挪一挪，不是整个世界跟着晃
    V.set(b.vx, 0, b.vz); if (first) { this.vel.copy(V); this.piv.copy(sub.boat); } this.vel.lerp(V, 1 - Math.exp(-5 * dt)); this.piv.addScaledVector(this.vel, dt * s.slow); const k = 1 - Math.exp(-4.5 * dt); this.piv.x += (sub.boat.x - this.piv.x) * k; this.piv.z += (sub.boat.z - this.piv.z) * k; const lull = s.calm > 0; this.piv.y = first ? sub.boat.y : damp(this.piv.y, sub.boat.y, lull ? 0.3 : 1.6, dt); const swell = lull ? sub.boat.y - this.piv.y : 0, jump = lull ? b.hop + swell : 0; /* 自己跳起来的、被浪托起来的，两样都不跟 */ // 静海里船一道浪一道浪地飞：镜头不跟着起落，那正是晕船的节奏。船在画面里跳，头顶一直给它留着地方

    // 要紧的点投到「右、上、前」三条轴上：退到多远才装得下，是能直接算出来的
    const p = this.pitch.x - this.lift.x, yw = this.yaw.x, cp = Math.cos(p), sp = Math.sin(p); D.set(-Math.sin(yw) * cp, sp, -Math.cos(yw) * cp); R.set(Math.cos(yw), 0, -Math.sin(yw)); U.crossVectors(R, D);
    const ty = Math.tan((this.fov * DEG) / 2), tx = ty * c.aspect, mx = tx * 0.93, up = ty * (hero ? 0.74 : flying ? lerp(0.57, 0.67, tall) : 0.66), dn = ty * (hero ? 0.7 : this.touch ? 0.74 : 0.8); let L = -1e9, Rt = -1e9, T = -1e9, B = -1e9;
    const add = (q: THREE.Vector3, oy = 0, kk = 1) => { V.copy(q); V.y += oy; if (kk < 1) V.lerp(sub.head, 1 - kk); V.sub(this.piv); const x = V.dot(R), h = V.dot(U), z = V.dot(D); Rt = Math.max(Rt, x / mx - z); L = Math.max(L, -x / mx - z); T = Math.max(T, h / up - z); B = Math.max(B, -h / dn - z); };
    add(sub.head, 0.5 - jump + (lull ? 2.6 : 0)); add(sub.boat, -0.3 - swell); if (!hero) { add(sub.bow, -jump); add(sub.stern, -jump); }
    if (sub.fish && !(s.phase === 'caught' && a?.over)) {
      const r = sub.nose.distanceTo(sub.tail) / 2; this.half = first ? r : damp(this.half, r, 5, dt); const h = this.half * 0.7; V.copy(sub.body).sub(sub.boat); const gone = smooth(26, 40, Math.hypot(V.x, V.z)); // 真跑远了就不硬追
      for (const i of [-1, 1]) { D2.copy(sub.body); D2.x += R.x * h * i; D2.z += R.z * h * i; add(D2, 0, 1 - gone); } add(sub.nose, 0, 1 - gone); add(sub.tail, 0, 1 - gone); add(sub.body, h, 1 - gone); if (flying) for (let i = 0; i < sub.extraN; i++) add(sub.extra[i]!, 0, 1 - gone);
      if (f && !hero) { const q = f.phase === 'win' ? 0.4 * Math.max(s.slow, 0.6) : 0.28 * s.slow; D2.copy(sub.body); D2.x += (f.vx - b.vx) * q; D2.z += (f.vz - b.vz) * q; D2.y += clamp(f.vy, -6, 12) * q; add(D2, 0, 1 - gone); if (s.phase === 'fight' && (f.act === 'cut' || f.act === 'charge') && f.phase !== 'win') for (const i of f.act === 'cut' ? [f.side] : [-1, 1]) { D2.copy(sub.body); D2.x += R.x * 2.2 * i; D2.z += R.z * 2.2 * i; add(D2, 0, 1 - gone); } } // 马上要到的地方也先留出来：它一露出要横冲、要撞船的苗头，就先让出那一边
    }
    if (sub.auxK > 0.01) { const kk = smooth(0, 1, sub.auxK), r = sub.auxR || sub.ring * 0.8; for (const i of [-1, 1]) { D2.copy(sub.aux); D2.x += R.x * r * i; D2.z += R.z * r * i; add(D2, 0, kk); } if (sub.auxR) add(sub.aux, sub.auxR, kk); }
    // 左右、上下各自摆正（平移，不转头），再看要退多远
    const sx = clamp(((Rt - L) / 2) * mx, -7, 7), sy = clamp(((T - B) * up * dn) / (up + dn), -1, 9), need = Math.max(Rt - this.side.x / mx, L + this.side.x / mx, T - this.rise.x / up, B + this.rise.x / dn);
    if (first) { this.side.set(sx); this.rise.set(sy); } else { this.side.to(sx, 3.4, dt, 10); this.rise.to(sy, 2.4, dt, 7); }
    // 远近：一招一退、一招一进，和左右甩一样晕。退出去就稳在那儿，拉扯的时候只一点点往回收；鱼到手了才靠近
    const fit = clamp(Math.max(near, need), near, far); this.keep = first || fit > this.keep ? fit : this.keep + (fit - this.keep) * (1 - Math.exp(-(busy ? (calm ? 0.07 : 0.14) : hero ? 1.6 : 0.35) * dt)); const want = Math.min(this.keep, far);
    if (first) this.dist.set(want); else { const out = want > this.dist.x; this.dist.to(want, out ? 2.4 : 1, dt, out ? 10 : 2.4 + (hero ? 3 : 0)); }

    // 岛和礁石挡在中间：站高一点从上头看过去，不绕
    if ((this.barT -= dt) <= 0) { this.barT = 0.1; this.bar = this.block(w); } if (first) this.lift.set(this.bar); else this.lift.to(this.bar, 2, dt, 0.5);
    V.copy(this.piv).addScaledVector(R, this.side.x).addScaledVector(U, this.rise.x).addScaledVector(D, -this.dist.x);
    let low = 0; for (const q of [0, 0.35]) low = Math.max(low, w.sea(V.x + this.vel.x * q, V.z + this.vel.z * q)); low += hero ? 1.6 : 2.6; const g = w.ground(V.x, V.z) + 2.2; low = Math.max(low, g); if (first) this.floor.set(low); else this.floor.to(low, 4, dt, 9); const e = V.y - this.floor.x; if (e < 0.4) V.y = this.floor.x + 0.4 * Math.exp((e - 0.4) / 0.4); this.pos.copy(V);
  }
  /** 从船往镜头看过去，要再抬高多少弧度才不被岛挡住 */
  private block(w: CamWorld) { const d = this.dist.x, a = -this.pitch.x; let m = 0; for (const u of [0.35, 0.55, 0.75, 0.9, 1.05]) { const x = this.piv.x - D.x * d * u, z = this.piv.z - D.z * d * u; let h = w.ground(x, z) + 1.4; if (h < 3.4 && w.rock?.(x, z, 0.8)) h = 3.4; if (h > 1.6) m = Math.max(m, Math.atan2(h - 1.4, d * u) - a); } return clamp(m, 0, 0.75); }
  private put(c: THREE.PerspectiveCamera) {
    this.q.setFromEuler(E.set(this.pitch.x - this.lift.x, this.yaw.x, 0, 'YXZ')); c.position.copy(this.pos); c.quaternion.copy(this.q); c.fov = this.fov;
    const tr = this.trauma * this.trauma; if (tr > 1e-4 && !this.steady) { const t = this.t * 27; c.position.y += Math.sin(t) * 0.09 * tr; c.quaternion.multiply(Q.setFromEuler(E.set(Math.sin(t * 1.2) * 0.005 * tr, 0, 0))); } // 只上下抖一点点，不左右晃、不歪
    c.updateProjectionMatrix(); c.updateMatrixWorld();
  }
}
const D2 = new THREE.Vector3();
