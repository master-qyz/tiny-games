// 镜头：不跟着浪起落，只平着走；朝哪边看全由玩家（FACE.yaw，主控每帧写），自己从不转。甩得远、鱼离得远，画面装不下时才往后退一点。画面上沿永远留一条海平线。
// 玩家转它的时候，绕着此刻看着的那一点转（船和鱼的中间）；取景全在画面坐标里算，朝哪边看都是同一套。转过去以后船和鱼在画面里换了位置，再慢慢挪到摆得下的地方。
// 平时跟船。船和线另一头的东西离得远了，立足点往两者中间挪，让两头都在画里；蓄力和飞的时候以落点为准，静等的时候漂太远就靠过去看漂，一推摇杆就回到船后。
// 想去哪儿每帧都重算，真走过去靠一根不回弹的弹簧：起步、刹车都是慢慢来的，换场面也不顿。
import * as THREE from 'three';
import { clamp, damp, lerp, smooth, wrapPi } from '../src/core/math';
import type { SeaInput, SeaState } from './api';
import { FACE, O } from './map';
import { G } from './spec';

const DEG = Math.PI / 180; /** 镜头最低低到什么俯角，再往上就只仰头 */ const LOW = -7 * DEG;
/** 此刻的朝向，和它的余弦、正弦：每帧开头照 FACE.yaw 换一次 */ let A0 = FACE.yaw, CK = Math.cos(A0), SK = Math.sin(A0);
interface P2 { u: number; v: number }
/** 世界坐标 → 画面坐标，写进现成的对象里 */
const uv = (o: P2, x: number, z: number) => { const dx = x - O.x, dz = z - O.z; o.u = CK * dx - SK * dz; o.v = -SK * dx - CK * dz; return o; };
/** 镜头转了一点：画面坐标里存着的那些量（看哪一点、离船多远、走多快）跟着换算，世界里的那一点不动 */
const spin = (o: P2, c: number, n: number) => { const u = o.u; o.u = c * u + n * o.v; o.v = c * o.v - n * u; };
/** 一样东西许在画面里哪一块（半宽半高为 1）：左右各到多远、最低、最高；pad 它自己从正中到头尾几米，也得整个留在里头 */
interface Room { x: number; lo: number; hi: number; pad: number }
/** 落点和漂；船（下边两角是摇杆和大键，不许挪到它们底下）；钩着的鱼；钩着鱼时的船 */
const MARK: Room = { x: 0.8, lo: -0.42, hi: 0.66, pad: 0 }, BOAT: Room = { x: 0.86, lo: -0.27, hi: 0.68, pad: 3 }, FISH: Room = { x: 0.8, lo: -0.5, hi: 0.7, pad: 0 }, FIGHT: Room = { x: 0.8, lo: -0.32, hi: 0.7, pad: 0 };
export class SeaCam {
  /** 玩家把镜头抬起来多少弧度（往上看为正，主控每帧写）；镜头脚下的海面或地面多高（主控接上），再低不许钻进去 */ tilt = 0; floor: ((x: number, z: number) => number) | null = null; private lean = 0; private lift = 0;
  /** 稳镜头：碰撞时也不晃，走得更慢 */ steady = false; private at0: P2 = { u: 0, v: 0 }; private u = 0; private v = 0; /** 离船多远（画面方向）、往后退几倍；各走多快 */ private w = { u: 0, v: 0, z: 1 }; private s = { u: 0, v: 0, z: 0 }; private to = { u: 0, v: 0, z: 1 }; private first = true; private shake = 0; private t = 0;
  /** 弹簧多快；推着摇杆几成；刚上钩那阵子还剩几成 */ private om = 3.4; private go = 0; private calm = 0; private had = false; /** 鱼正被高高挑起来几成：镜头跟着略略一仰、往前凑一点 */ private hoist = 0; /** 飞天一拽：跟鱼脸对脸挂在半空那一下，镜头凑近几成 */ private close = 0; /** 猛拽那一下：镜头往前猛凑一点，再慢慢退回来，还剩几成；正往前凑着 */ private lunge = 0; private lungeTo = 0; /** 冲刺、冲浪跑起来几成：镜头张开一点点，看着更快；为了从礁柱头顶看过来抬高了几米 */ private rush = 0; private over = 0; /** 玩家正在转它，转得多急 0..1 */ private whirl = 0; /** 落点正往旁边扫多快（弧度每秒）、上一刻朝哪 */ private turn = 0; private yaw0 = 0; private aimed = false;
  /** 竖着拿的时候横向窄，站远一些。只跟屏幕形状有关，玩的过程里不变 */
  static shape(aspect: number, o = { dist: 31, fov: 56, pitch: -27 }) { const tall = clamp((1.3 - aspect) / 0.7), wide = clamp((aspect - 1.5) / 0.7); o.dist = lerp(lerp(31, 45, tall), 28, wide); o.fov = lerp(lerp(56, 60, tall), 50, wide); o.pitch = lerp(lerp(-27, -33, tall), -24.5, wide); return o; }
  snap() { this.first = true; }
  /** 猛拽出手：镜头跟着往前一凑 */ thrust(v: number) { if (!this.steady) this.lungeTo = Math.max(this.lungeTo, v); }
  kick(v: number) { if (!this.steady) this.shake = Math.min(1, this.shake + v); }
  // ───── 取景 ─────
  /** 镜头的样子：站多远、半高的正切、宽高比、俯角；这一回算出来的立足点与退几倍 */
  private o = { dist: 31, fov: 56, pitch: -27 }; private tn = 0.53; private asp = 1.4; private cv = 0;
  /** 站在 D 米开外时，画面高 n 处（-1 下 .. 1 上）看到的海面离镜头多远 */
  private reach(D: number, n: number) { const p = this.o.pitch * DEG, a = -(p + Math.atan(n * this.tn)); return a <= 0.03 ? 999 : (D * -Math.sin(p) + 0.6) / Math.tan(a); }
  /** 立足点放在 cv 时，v 处的海面半边画面有多少米宽 */
  private half(D: number, v: number) { const p = this.o.pitch * DEG, back = D * Math.cos(p) - 2.2, dz = v - this.cv + back, dy = -(0.6 - D * Math.sin(p)); return Math.max(1, dz * Math.cos(p) + dy * Math.sin(p)) * this.tn * this.asp; }
  /** 上下先摆好：想在 want，可两样东西都得在各自那一块里，主的那样说了算 */
  private level(D: number, want: number, a: P2, A: Room, b: P2, B: Room) { const back = D * Math.cos(this.o.pitch * DEG) - 2.2; let c = clamp(want, b.v + back - this.reach(D, B.hi), b.v + back - this.reach(D, B.lo)); c = clamp(c, a.v + back - this.reach(D, A.hi), a.v + back - this.reach(D, A.lo)); return (this.cv = c); }
  /** 站在 D 米开外时，左右还差几米装不下（负的是装得下） */
  private lack(D: number, want: number, a: P2, A: Room, b: P2, B: Room) { this.level(D, want, a, A, b, B); return Math.abs(a.u - b.u) - this.half(D, a.v) * A.x - this.half(D, b.v) * B.x + A.pad + B.pad; }
  /** 把 a（要紧的）和 b 都装进画面：先挪，挪不下再往后退，最多退 most 倍。结果写进 to，都从船算起 */
  private fit(o: { u: number; v: number; z: number }, wu: number, wv: number, a: P2, A: Room, b: P2, B: Room, most: number, boat: P2) {
    const D0 = this.o.dist; let z = o.z; if (this.lack(D0 * z, wv, a, A, b, B) > 0) { let lo = z, hi = Math.max(z, most); if (this.lack(D0 * hi, wv, a, A, b, B) > 0) z = hi; else { for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2; if (this.lack(D0 * m, wv, a, A, b, B) > 0) lo = m; else hi = m; } z = hi; } }
    const D = D0 * z, v = this.level(D, wv, a, A, b, B), hb = Math.max(0, this.half(D, b.v) * B.x - B.pad), ha = Math.max(0, this.half(D, a.v) * A.x - A.pad); let u = clamp(wu, b.u - hb, b.u + hb); u = clamp(u, a.u - ha, a.u + ha); o.u = u - boat.u; o.v = v - boat.v; o.z = z;
  }
  /** 落点眼看要跑出画面：越靠边，镜头被它拽得越快。拽的是速度，不是一下挪过去，所以不顿 */
  private leash(m: P2, D: number, dt: number, side = 0.8, lo = -0.36, hi = 0.74, k = 190) { const back = D * Math.cos(this.o.pitch * DEG) - 2.2, v = clamp(this.v, m.v + back - this.reach(D, hi), m.v + back - this.reach(D, lo)) - this.v; this.cv = this.v; const h = this.half(D, m.v) * side, u = clamp(this.u, m.u - h, m.u + h) - this.u; this.s.v += clamp(v * k, -2.2 * k, 2.2 * k) * dt; this.s.u += clamp(u * k, -2.2 * k, 2.2 * k) * dt; }
  /** 离海面 y 米的一样东西，眼看要出画：立足点往它刚好还在画里的地方挪 e 成（左右 x、下边 lo，半宽半高为 1；e 为 1 就是一步到位；pad 它从正中到鼻尖几米，四边多让出这么多，钩着的嘴才不出画）。它自己是连着走的，镜头贴着它挪也就是连着的；真隔得老远才露面的，一秒最多追九十米 */
  private hold(m: P2, y: number, D: number, dt: number, x: number, lo: number, e: number, pad = 0) { const p = this.o.pitch * DEG, s = -Math.sin(p), c = Math.cos(p), back = D * c - 2.2, L = lo * this.tn, dy = y - 0.6 - D * s, most = 90 * dt; let dz = m.v - this.v + back; const near = (dy * (L * s - c)) / (s + L * c) + pad; if (dz < near) { const k = Math.min((near - dz) * e, most); this.v -= k; dz += k; } const h = Math.max(1, dz * c - dy * s) * this.tn * this.asp * x - pad, du = m.u - this.u; this.u += clamp((du - clamp(du, -h, h)) * e, -most, most); }
  /** 钩着的鱼马上要到哪儿：镜头总慢半拍，照它再冲一小会儿的地方去看，从船边擦过去、直奔画面下方时才不出画 */
  private soon(f: { x: number; z: number; vx: number; vz: number }, b: { vx: number; vz: number }) { const vx = f.vx - b.vx, vz = f.vz - b.vz, k = Math.min(0.34, 7 / (Math.hypot(vx, vz) || 1)); return uv(this.ps, f.x + vx * k, f.z + vz * k); }
  apply(c: THREE.PerspectiveCamera, s: SeaState, rdt: number, inp?: SeaInput) {
    { const d = FACE.yaw - A0; this.whirl = damp(this.whirl, clamp(Math.abs(d) / Math.max(rdt, 1e-3) / 3), 8, rdt); if (d) { A0 = FACE.yaw; CK = Math.cos(A0); SK = Math.sin(A0); if (!this.first) { const k = Math.cos(d), n = Math.sin(d), a = this.at0; a.u = this.u; a.v = this.v; spin(a, k, n); this.u = a.u; this.v = a.v; spin(this.w, k, n); spin(this.s, k, n); } } }
    const b = uv(this.pb, s.boat.x, s.boat.z), o = SeaCam.shape(c.aspect, this.o), r = s.rope, f = s.hooked, C = s.cast, bait = r.tail === 'bait', aim = C.phase !== 'idle', q = f ? uv(this.pq, f.x, f.z) : r.tail === 'skiff' ? uv(this.pq, s.skiff.x, s.skiff.z) : bait ? uv(this.pq, s.bait.x, s.bait.z) : b, T = this.to; { const top = G.boat.top; this.rush = damp(this.rush, this.steady ? 0 : Math.max(s.boat.dash, s.boat.surf) * smooth(top * 0.75, top * 1.3, s.boat.speed), 2.4, rdt); } const fov = o.fov + 4 * this.rush; this.tn = Math.tan((fov * DEG) / 2); this.asp = c.aspect; { const k = clamp((c.aspect - 1.5) / 0.7); BOAT.lo = lerp(-0.27, -0.1, k); MARK.lo = lerp(-0.42, -0.3, k); FIGHT.lo = lerp(-0.32, -0.16, k); } /* 手机矮，两个键占掉的高度就多：都再抬高些 */
    const stick = inp ? Math.hypot(inp.x, inp.y) : 0; this.go = damp(this.go, !aim && stick > 0.12 ? 1 : 0, stick > 0.12 ? 7 : 1.6, rdt); if (!!f !== this.had) { this.had = !!f; this.calm = f ? 1 : 0; } this.calm = Math.max(0, this.calm - rdt / 2.6); const tall = clamp((1.3 - c.aspect) / 0.55), most = aim ? lerp(1.8, 3, tall) : 1.55, /* 竖着拿、分屏时画面窄，横着甩远得退得更多才装得下船和落点 */ slow = this.steady ? 0.78 : 1; let om = 3.4;
    // 跟船的样子：往前多看一点，船往哪开那边就多露一些；钩着鱼时几乎不看前头，先把鱼留在画里。画面下边看得最近，鱼在下边时多让一些。
    // 鱼自己跳上天时看它的落点；一竿子提起来的、落点圈接住的反正要到手里，镜头不动
    const sky = !!s.soar && s.soar.phase !== 'wait' && s.soar.phase !== 'fall', got = !!f && ((f.mood === 'flip' && f.dur > 0) || !!s.ring?.lock || sky), air = !!f && !got && (f.mood === 'leap' || f.mood === 'flip'), z = air ? uv(this.pz, f!.landX, f!.landZ) : f && !got && f.mood === 'hooked' ? this.soon(f, s.boat) : q, k = f ? 0.42 : 0.2, a = f ? 0.25 : 1, d = uv(this.pd, s.boat.vx + O.x, s.boat.vz + O.z) /* 船速，换成画面方向 */, side = Math.min(10.5, 0.44 * o.dist * this.tn * c.aspect);
    let wu = clamp(clamp((z.u - b.u) * k, -9, 9) + clamp(d.u * 0.42, -6, 6) * a, -side, side), wv = clamp((z.v - b.v) * (f && z.v < b.v ? 0.5 : k), f ? -13 : -8, 8) + clamp(d.v * 0.34, -5, 5) * a; T.z = 1;
    if (aim) { // 蓄力、飞着：落点说了算，船尽量也留着。越远镜头越往前探、略退一点；飞起来就往漂那边再靠一些
      // 弹簧总要慢半拍，落点却一秒跑三十多米：照它再过一会儿会到的地方去，正好抵掉这半拍；摇杆指着哪边，也先往哪边看
      const m = uv(this.pz, C.x, C.z), du = m.u - b.u, dv = m.v - b.v, far = Math.hypot(du, dv) || 1, char = C.phase === 'charge', g = char ? 0.5 : lerp(0.5, 0.66, C.t), R = G.cast; om = char ? 4.8 : 5; let nu = du / far, nv = dv / far, d1 = far; if (char) { const late = 2 / (this.om * slow); this.turn = this.aimed ? damp(this.turn, clamp(wrapPi(C.yaw - A0 - this.yaw0) / Math.max(rdt, 1e-3), -3, 3), 12, rdt) : 0; this.aimed = true; this.yaw0 = C.yaw - A0; /* 照画面里的方向量，镜头自己在转不算 */ let off = 0; if (stick > 0.3) { const x = inp!.x / stick, y = inp!.y / stick; off = 1 - (nu * x + nv * y); nu = lerp(nu, x, 0.85); nv = lerp(nv, y, 0.85); const l = Math.hypot(nu, nv) || 1; nu /= l; nv /= l; } const w = this.turn * late * smooth(0.12, 0.01, off), cw = Math.cos(w), sw = Math.sin(w), t = nu * cw - nv * sw; nv = nu * sw + nv * cw; nu = t; if (C.k < 1) d1 = Math.min(R.far, far + ((R.far - R.near) / R.full) * late); } else this.aimed = false;
      const a = this.pa; a.u = b.u + nu * d1; a.v = b.v + nv * d1; T.z = 1 + 0.28 * smooth(16, 60, d1) * lerp(0.5, 1, smooth(-0.7, 0.1, nv)); /* 甩得远飞得也高：退一点，漂在最高处也还在画里。往镜头这边甩时船本来就远，少退一点 */ this.fit(T, b.u + nu * d1 * g, b.v + nv * d1 * g, a, MARK, b, BOAT, most, b);
    } else {
      this.aimed = false; const dist = Math.hypot(q.u - b.u, q.v - b.v); if (bait && this.go < 0.995) { // 静静等着：两样都看得见；漂在三十五米外就靠过去，船退到画面边上
        const far = smooth(30, 46, dist), g = lerp(0.5, 0.72, far), W = this.wait, A = this.near, B = this.edge; W.z = 1; A.x = lerp(MARK.x, 0.84, far); A.lo = MARK.lo; A.hi = MARK.hi; B.x = lerp(BOAT.x, 0.92, far); B.lo = BOAT.lo; B.hi = BOAT.hi; this.fit(W, b.u + (q.u - b.u) * g, b.v + (q.v - b.v) * g, q, A, b, B, lerp(1.8, 3, tall) - 0.1, b); const e = smooth(0, 1, this.go); wu = lerp(W.u, wu, e); wv = lerp(W.v, wv, e); T.z = lerp(W.z, 1, e); om = lerp(2.7, 6.2, this.go);
      }
      T.u = wu; T.v = wv; if (f && !got) { this.fit(T, b.u + wu, b.v + wv, z, FISH, b, FIGHT, most, b); om = lerp(air ? 5 : 3.4, 2.4, smooth(0, 0.4, this.calm) * smooth(20, 28, dist)); } // 隔得老远刚上钩：它正朝船猛窜，镜头慢慢收回来，不追着甩
    }
    this.om = damp(this.om, om + 5 * this.whirl, 5, rdt); /* 正转着：鱼一会儿到近处、一会儿到远处，跟紧些，别让它掉出画面 */ const w = this.w, S = this.s; if (this.first) { w.u = T.u; w.v = T.v; w.z = T.z; S.u = S.v = S.z = 0; this.om = om; } else for (const n of AX) { const x = this.om * slow * (n === 'z' ? 0.85 : 1), e = Math.exp(-x * rdt), g = w[n] - T[n], h = (S[n] + x * g) * rdt; S[n] = (S[n] - x * h) * e; w[n] = T[n] + (g + h) * e; }
    const g = 1 - Math.exp(-9 * rdt); if (this.first) { this.u = b.u + w.u; this.v = b.v + w.v; this.first = false; } this.u += (b.u + w.u - this.u) * g; this.v += (b.v + w.v - this.v) * g; if (C.phase === 'charge') this.leash(this.pz, o.dist * w.z, rdt); else if (f && (f.mood === 'hooked' || air)) this.leash(q, o.dist * w.z, rdt, 0.86, lerp(-0.7, -0.5, this.whirl), 0.8, (this.steady ? 60 : 95) * (1 + 1.5 * this.whirl));
    { const D1 = o.dist * w.z, e = 1 - Math.exp(-13 * rdt), y = f ? Math.max(f.y, -1.5) : 0; if (f) { const L = clamp(0.45 * f.draw, 0, 4); this.hold(q, y, D1, rdt, 0.9, 0.84, e, L); this.hold(q, y, D1, rdt, 0.98, 0.95, 1, 0.6 * L); } this.hold(b, 0.8, D1, rdt, 0.86, 0.82, e); this.hold(b, 0.8, D1, rdt, 0.95, 0.92, 1); } // 最后一道：弹簧和绳都没拽住的（猛甩镜头、鲯鳅蹦出老远），照实量一遍：快到边了先软软地拽，真到边了就贴着边留住；船最要紧，排在后头
    { const sky = s.soar && (s.soar.phase === 'pull' || s.soar.phase === 'hang' || s.soar.phase === 'hand'), up = f && f.mood === 'flip' && f.dur > 0 ? Math.sin(Math.PI * clamp(f.t / f.dur)) : sky ? 0.9 : 0; this.close = damp(this.close, sky && s.soar!.phase !== 'pull' ? 1 : sky ? 0.55 : 0, sky ? 6 : 2.6, rdt); this.hoist = damp(this.hoist, up * up * (this.steady ? 0.4 : 1), 5, rdt); this.lunge = damp(this.lunge, this.lungeTo, this.lungeTo > this.lunge ? 22 : 4.5, rdt); this.lungeTo *= Math.exp(-7 * rdt); }
    this.t += rdt; this.shake = Math.max(0, this.shake - rdt * 2.6); const h = this.shake * this.shake * 0.55, jx = h * Math.sin(this.t * 41), jy = h * Math.sin(this.t * 53 + 1);
    this.lean = damp(this.lean, aim ? clamp(this.tilt, -0.12, 0.1) /* 甩竿要看得见落点：先往平常的角度收一收 */ : this.tilt, aim ? 5 : 20, rdt); if (Math.abs(this.lean) < 1e-4) this.lean = 0;
    // 上下转：绕着看的那一点转，取景仍照平常那个俯角算。低到快贴着水面了，镜头就不再往下，只管仰头看天；俯得深了往后退一点，看得全
    const look = o.pitch * DEG + this.lean, p0 = this.lean ? clamp(look, -1.32, LOW) : look, p = look + 1.7 * DEG * this.hoist, D = o.dist * w.z * (1 - 0.07 * this.hoist - 0.1 * this.lunge - (this.steady ? 0.08 : 0.17) * lerp(0.25, 1, clamp((c.aspect - 1) / 0.4)) /* 画面窄的少凑一点，不然船出画 */ * this.close) * (1 + 0.25 * clamp(-this.lean / 0.7) - 0.2 * clamp(this.lean / 0.4)), back = D * Math.cos(p0) - 2.2, pu = this.u + jx, pv = this.v - back; /* 立足点略低于画面正中，上面多留给远处与跳起来的鱼 */ if (Math.abs(c.fov - fov) > 0.01) { c.fov = fov; c.updateProjectionMatrix(); } const ex = O.x + CK * pu - SK * pv, ez = O.z - SK * pu - CK * pv, h1 = -D * Math.sin(p0); { const want = this.floor && this.lean > 0 ? Math.max(0, this.floor(ex, ez) - 0.6 - h1) : 0; this.lift = damp(this.lift, want, want > this.lift ? 14 : 3, rdt); } const h0 = h1 + this.lift;
    // 转过去以后背后可能正好是一根高礁柱：抬高一点从它头顶上看过来，俯角跟着压，看的还是同一点
    let need = 0; for (const n of s.rocks) if (n.tall) need = Math.max(need, (n.h + 5.5 - h0) * smooth(n.r + 10, n.r + 2, Math.hypot(n.x - ex, n.z - ez))); this.over = damp(this.over, need, 3, rdt);
    c.rotation.set(p - Math.atan((h0 + this.over) / back) + Math.atan(h0 / back), A0, 0, 'YXZ'); c.position.set(ex, 0.6 + h0 + this.over + jy, ez); c.updateMatrixWorld();
  }
  private pb: P2 = { u: 0, v: 0 }; private ps = { u: 0, v: 0 }; private pq: P2 = { u: 0, v: 0 }; private pz: P2 = { u: 0, v: 0 }; private pd: P2 = { u: 0, v: 0 }; private pa: P2 = { u: 0, v: 0 }; private wait = { u: 0, v: 0, z: 1 }; private edge: Room = { ...BOAT }; private near: Room = { ...MARK };
}
const AX = ['u', 'v', 'z'] as const;
