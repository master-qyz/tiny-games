// 船与人是一体的：人往哪边探出去，船就往哪边侧立；鱼一发力，人先被拽过去，再一屁股坐回来，船头跟着低一下又翘起。只读模拟。
// 人的全身每帧由这里摆好（AnglerRig），脚钉在船帮上，手钉在竿上；船与人的惯性都是弹簧，换边会过冲，落水会蹲一下。
import * as THREE from 'three';
import { clamp, damp, lerp, smooth, wrapPi } from '../src/core/math';
import type { Stage } from '../src/game/stage';
import type { AnglerRig } from '../src/render/api';
import type { FrameInfo } from '../src/render/engine';
import type { RideState } from './api';
import { clock, guardHull, row, Vee, Veil, type Row } from './splash';

const PI = Math.PI, V = () => new THREE.Vector3(), _a = V(), _b = V(), _c = V(), E = new THREE.Euler(0, 0, 0, 'YXZ');
/** 二阶弹簧：w 快慢，z 阻尼（越小越弹） */
interface Sp { x: number; v: number }
const spring = (s: Sp, to: number, w: number, z: number, dt: number) => { const n = Math.max(1, Math.ceil(dt * w * 2.5)), h = dt / n; for (let i = 0; i < n; i++) { s.v += ((to - s.x) * w * w - 2 * z * w * s.v) * h; s.x += s.v * h; } return s.x; };
/** 在 [t, 值] 的关键帧之间平滑取值 */
const track = (k: readonly (readonly [number, number])[], t: number) => { if (t <= k[0]![0]) return k[0]![1]; for (let i = 1; i < k.length; i++) if (t < k[i]![0]) return lerp(k[i - 1]![1], k[i]![1], smooth(k[i - 1]![0], k[i]![0], t)); return k[k.length - 1]![1]; };

/** 姿态通道。up 胯离脚多高；back side 胯往后、往右让出多少；pb ps 骨盆后仰、右倾，cb cs 胸口再加多少；g* 后手离两肩正中；rp ry 竿的仰角与左偏；l* r* 手离竿时离各自肩膀多远；wide long 两脚横纵开多宽 */
const C0 = { up: 0.72, back: 0.1, side: 0, pb: 0, ps: 0, cb: 0, cs: 0, hyaw: -0.3, sy: -0.1, kp: 0, ky: 0, gx: 0.12, gy: -0.26, gz: -0.36, rp: 0.95, ry: 0.1, lw: 0, rw: 0, lx: -0.42, ly: 0.1, lz: -0.25, rx: 0.42, rY: 0.1, rz: -0.25, st: 0, ku: 0.25, wide: 0.3, long: 0.28, look: 0.85, cr: 0, whip: 0, jump: 0 };
type Ch = typeof C0; type CK = keyof Ch; const CK = Object.keys(C0) as CK[];
type Keys = Record<string, readonly (readonly [number, number])[]>;
/** 甩鱼上天：从最低处弹起来，竿抽过头顶、梢子落在后面，再弹过去。[秒, 值] */
const TOSS = { up: [[0, 0.34], [0.12, 0.8], [0.4, 0.8]], back: [[0, 0.5], [0.14, 0.02], [0.3, -0.1]], pb: [[0, 0.4], [0.16, 0.3], [0.34, 0.1]], cb: [[0, 0.2], [0.14, 0.5], [0.3, 0.28]], gy: [[0, -0.18], [0.14, 0.36]], gz: [[0, -0.48], [0.14, -0.16]], rp: [[0, 1.2], [0.15, 2.35], [0.26, 2.75], [0.42, 2.3]], whip: [[0, -1.6], [0.12, -1.3], [0.2, 0.9], [0.34, -0.35], [0.5, 0.1], [0.6, 0]] } satisfies Keys;
/** 甩饵：[饵飞了几成, 值] */
const CAST = { back: [[0, 0.2], [0.3, -0.22], [1, -0.1]], pb: [[0, 0.14], [0.3, -0.25], [1, -0.12]], cb: [[0, 0.2], [0.3, -0.3], [1, -0.1]], sy: [[0, -0.4], [0.3, 0.35], [1, 0.1]], gy: [[0, 0.16], [0.22, 0.22], [0.42, -0.2]], gz: [[0, 0.1], [0.4, -0.46]], rp: [[0, 2.5], [0.18, 1.7], [0.42, 0.16], [1, 0.45]], whip: [[0, 0.6], [0.16, 1.5], [0.4, 0.5], [0.55, -0.7], [0.75, 0.2], [1, 0]] } satisfies Keys;

/** 船头尖与右舷船帮上最容易进水的几处 */
const RAIL = [[0, 0.6, -2.1], [0.68, 0.56, -1.3], [0.74, 0.53, -0.2], [0.74, 0.53, 0.9], [0.66, 0.46, 2.36], [-0.66, 0.46, 2.36]] as const;

/** 船尾的杆、旗与灯串正好横在镜头与人、鱼之间：拉扯和天上那几段收进船帮里，巡航与举着鱼时再立起来。它们烘在船身网格里，换画质会重造一条船，那时重新认一遍 */
class Mast {
  private deck: THREE.Object3D | null = null; private bits: { a: THREE.BufferAttribute; /** 第几个点 */ i: number[]; /** 立着时的 x y z */ p: number[]; /** 0 杆 1 旗 2 灯串 */ kind: number[] }[] = []; private k = 0; private put = 0;
  update(boat: THREE.Object3D | undefined, down: boolean, dt: number) {
    let g: THREE.Object3D | null = null; for (const o of boat?.children ?? []) if (o.type === 'Group' && (o.children[0] as THREE.Mesh | undefined)?.isMesh) g = o; if (g && g !== this.deck) { this.deck = g; this.put = 0; this.bits = []; this.find(g.children[0] as THREE.Mesh, 'position'); for (const o of g.children) if ((o as THREE.Mesh).geometry?.getAttribute('aL')) this.find(o as THREE.Mesh, 'aL'); }
    this.k = damp(this.k, down ? 1 : 0, down ? 9 : 5, dt); const k = smooth(0.03, 0.97, this.k); if (k === this.put || (k > 0 && k < 1 && Math.abs(k - this.put) < 0.004)) return; this.put = k;
    for (const b of this.bits) { let lo = 1e9, hi = 0; for (let n = 0; n < b.i.length; n++) { const i = b.i[n]!, x = b.p[n * 3]!, y = b.p[n * 3 + 1]!, z = b.p[n * 3 + 2]!, kind = b.kind[n]!, t = clamp((2.24 - z) / 3.54); lo = Math.min(lo, i); hi = Math.max(hi, i); b.a.setXYZ(i, x, kind === 2 ? y + k * (0.96 * t * (1 - t) - 1.265 * (1 - t)) : 0.5 + (y - 0.5) * (1 - 0.93 * k), kind === 1 ? 2.26 + (z - 2.26) * (1 - 0.88 * k) : z); } const w = b.a.itemSize; b.a.addUpdateRange(lo * w, (hi - lo + 1) * w); b.a.needsUpdate = true; } // 灯串另一头还拴在船头，绷直了贴着船帮
  }
  /** 认东西靠位置加软摆权重（aW）：船壳没有权重，不会被一起拽下去。灯串拴在杆上那一圈也没有权重，漏了它就会拉出一根长刺，所以一米以上不看权重 */
  private find(m: THREE.Mesh, name: string) {
    const a = m.geometry.getAttribute(name) as THREE.BufferAttribute, W = m.geometry.getAttribute('aW'), b = { a, i: [] as number[], p: [] as number[], kind: [] as number[] };
    for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), t = (2.24 - z) / 3.54, soft = W ? W.getX(i) > 0 || W.getY(i) > 0 : true; let kind = -1; if (Math.abs(x + 0.61) < 0.002 && y > 1.95 && z > 2.2595) kind = 1; else if (Math.abs(x + 0.6) < 0.05 && z > 2.14 && z < 2.3 && y > 0.5 && y < 2.36 && (soft || y > 1)) kind = 0; else if (soft && t > 0 && t < 0.97 && Math.abs(x + 0.605) < 0.1 && Math.abs(y - (1.86 - 1.2 * t - 1.2 * t * (1 - t))) < 0.2) kind = 2; if (kind >= 0) { b.i.push(i); b.p.push(x, y, z); b.kind.push(kind); } }
    if (b.i.length) this.bits.push(b);
  }
}

export class Crew {
  /** 这一帧人头与两脚正中（世界坐标），水花要避开这一条 */ readonly head = V(); readonly feet = V();
  /** 举着鱼的两手正中（世界坐标）：鱼摆在这里就跟手不脱节；holdK 为举起来的程度 */ readonly hold = V(); holdK = 0;
  /** 整条船在天上打滚：外加的侧翻、俯仰（弧度），hold 0..1 人死死扒着船 */ readonly tumble = { roll: 0, pitch: 0, hold: 0 };
  private c: Ch = { ...C0 }; private t: Ch = { ...C0 }; private water: Water;
  /** 压向哪边（右为正） */ private hang: Sp = { x: 0, v: 0 }; /** 身子对拉力的反应：慢半拍，还会过头 */ private sit: Sp = { x: 0, v: 0 }; private bob: Sp = { x: 0, v: 0 }; private sink: Sp = { x: 0, v: 0 }; private nose: Sp = { x: 0, v: 0 };
  private yank = 0; private lift = 0; private wasHop = 0; private wasVy = 0; private phase = ''; private spin = 0; private twist = 0; private side = -1; private wasSpin = 0; private mast = new Mast(); private m4 = new THREE.Matrix4(); private one = new THREE.Vector3(1, 1, 1); private whirl = 0; private bend = 0; private face = 0; private faced = false; private over = 0;
  private fl = new THREE.Vector3(-0.3, 0.35, -1.1); private fr = new THREE.Vector3(0.3, 0.35, -0.6); private q0 = new THREE.Quaternion(); private qi = new THREE.Quaternion(); private pivot = V(); private was = V();
  private rig: AnglerRig = { tilt: 0, hip: V(), footL: V(), footR: V(), handL: V(), handR: V(), grabL: 0, grabR: 0, look: V(), lookK: 0.85, sole: 0.4, whip: 0, p: { hp: 0, hyaw: 0, hr: 0, sp: 0, sy: 0, sr: 0, kp: 0, ky: 0, kr: 0, fLa: 0.3, fRa: -0.4, tp: 0, gx: 0, gy: 0, gz: 0, rp: 0.9, ry: 0, ro: 0, rs: 0.37, ls: 0.74, sm: 0, lw: 0, rw: 0, lx: 0, ly: 0, lz: 0, rx: 0, rY: 0, rz: 0, cr: 0, kn: 0, ku: 0.2, st: 0 } };
  constructor(private st: Stage) { this.water = new Water(st); }

  /** 船：随浪、侧立、小跳、打转 */
  boat(s: RideState, f: FrameInfo) {
    const st = this.st, b = s.boat, dt = f.dt, ph = s.phase, pull = ph === 'fight' || ph === 'hook' || ph === 'dizzy', ten = pull ? 1.08 * Math.pow(Math.max(0, s.line.tension), 0.72) : 0; // 小力也要看得出来，大力留着顶
    if (ph !== this.phase) { if (ph === 'caught') { this.sink.v -= s.air?.over ? 0.6 : 3.6; this.bob.v -= s.air?.over ? 1 : 6; } if (ph === 'air') { this.bob.v += 3; this.sink.v -= 1.2; } this.phase = ph; }
    // 换边：弹簧跟得紧又会过冲，过中的那一下是甩过去的
    const amp = ph === 'cruise' || ph === 'cast' ? 0.62 : ph === 'dizzy' ? 0.7 : ph === 'air' ? 0.8 : ph === 'caught' ? 0.35 : 1; spring(this.hang, b.lean * amp, 15, 0.52, dt); if (b.spin) this.twist = Math.sign(b.spin); /* 转停了还记着方向，歪着的那点慢慢正回来 */ this.spin = damp(this.spin, Math.max(this.tumble.hold, b.spin ? clamp(Math.abs(b.spin) * 0.9) : 0), 12, dt); this.whirl = dt > 0 && b.spin && this.wasSpin ? (b.spin - this.wasSpin) / dt : 0; this.wasSpin = b.spin;
    spring(this.sit, ten, 7.5, 0.42, dt); this.yank = damp(this.yank, clamp((ten - this.sit.x) * 1.5, -0.7, 0.8), 18, dt); // 拉力会一帧变零（鱼翻上天、收上船），不缓一缓人就闪到另一个姿势
    // 离水与落水：起跳先被压一下，空中蜷起来，落水再压下去弹回来
    if (this.wasHop < 0.05 && b.vy > 1) { this.bob.v -= b.vy * 0.55; this.nose.v += b.vy * 0.34; } if (this.wasHop > 0.05 && b.hop <= 0.02) { const v = clamp(-this.wasVy / 9, 0.15, 1); this.bob.v -= 8.5 * v; this.sink.v -= 3.4 * v; this.nose.v -= 1.6 * v; } this.wasHop = b.hop; this.wasVy = b.vy;
    spring(this.bob, b.hop > 0.2 ? -0.3 : 0, 13, 0.42, dt); spring(this.sink, 0, 12, 0.4, dt); const hx = this.hang.x, up = b.hop > 0.05;
    spring(this.nose, 0.05 * smooth(9, 18, b.speed) + b.surge * 0.13 + s.charge * 0.1 - Math.max(0, this.yank) * 0.46 - Math.min(0, this.yank) * 0.15 + (up ? clamp(b.vy * 0.05, -0.2, 0.3) : 0), 11, 0.42, dt);
    const heel = -hx * 0.585; st.float({ x: b.x, z: b.z, yaw: b.yaw + b.spin, speed: b.speed, roll: 0, steer: clamp(hx, -1, 1) }, dt, { throttle: 0.6 + 0.4 * b.surge, sail: 0, heel }); st.ride.wet = 0; /* 船头扎进浪里就溅一镜头水珠，是给慢船写的：这儿每压一道长浪就糊一脸，水珠只留给鲸鲨砸水那一下 */
    const p = st.pose, k = clamp(Math.abs(hx)); p.roll = (p.roll - heel) * (up ? 0.3 : 1 - 0.6 * k) + heel - this.twist * this.spin * 0.3 + this.tumble.roll; p.pitch = p.pitch * (1 - 0.4 * k) + this.nose.x + this.tumble.pitch; p.y += b.hop + this.sink.x - 0.06 * s.charge; p.y += this.dry(dt, p.y);
    guardHull(this.m4.compose(_a.set(p.x, p.y, p.z), this.q0.setFromEuler(E.set(p.pitch, p.yaw, p.roll)), this.one)); this.water.frame(s, f, hx, this.spin); this.mast.update(st.boat.object, pull || ph === 'air' || ph === 'lost' || (ph === 'caught' && !!s.air?.over), dt);
  }

  /** 歪得再狠，船帮也只贴着水面滑，别让海漫进来：在下沉那一侧量几个点，离真实海面差多少就把船抬多少。抬得快、落得慢，免得随浪抖 */
  private dry(dt: number, y: number) {
    const p = this.st.pose, e = p.roll > 0 ? -1 : 1; this.q0.setFromEuler(E.set(p.pitch, p.yaw, p.roll)); let d = 0; for (const [x, h, z] of RAIL) { const v = _a.set(x * e, h, z).applyQuaternion(this.q0); d = Math.max(d, this.st.seaAt(p.x + v.x, p.z + v.z) + 0.16 - y - v.y); }
    return (this.lift = damp(this.lift, d, d > this.lift ? 45 : 5, dt));
  }

  /** 人、竿、绷直的线。mouth 是鱼嘴，hook 是线从竿尖出来先搭到哪儿（多半就是嘴；大鱼背对着船时是它的脸颊边），cheer 是举着鱼的秒数 */
  man(s: RideState, f: FrameInfo, mouth: THREE.Vector3, hook: THREE.Vector3, cheer: number) {
    const st = this.st, q = s.fish, a = st.angler, l = st.line, b = s.boat, p = st.pose, dt = f.dt, ph = s.phase, ten = s.line.tension, tight = s.line.mode === 'tight' && !!q, held = ph === 'caught' && !s.air?.over && !!q, pull = tight && (ph === 'fight' || ph === 'hook' || ph === 'dizzy');
    const G = this.t, c = this.c; Object.assign(G, C0); let rate = 14, fwd = s.ahead ?? s.ref, face = q ? Math.atan2(-(q.x - b.x), -(q.z - b.z)) : fwd; const sit = clamp(this.sit.x, -0.2, 1.3), yank = this.yank, charge = s.charge, look = this.rig.look.set(p.x - Math.sin(fwd) * 20, p.y + 1.2, p.z - Math.cos(fwd) * 20);
    if (pull) {
      const high = smooth(1.2, 4, q!.y), far = Math.max(2, Math.hypot(q!.x - b.x, q!.z - b.z)); look.copy(mouth); // 鱼离了水，竿就追着它举上去
      Object.assign(G, { up: 0.76 - 0.2 * sit, back: 0.08 + 0.42 * sit, pb: 0.36 * sit, cb: 0.02 + 0.3 * sit, hyaw: -0.34, sy: -0.1, gy: -0.24 + 0.1 * high, gz: -0.38 - 0.06 * sit, rp: lerp(0.98 + 0.12 * sit, clamp(Math.atan2(q!.y, far) + 0.5, 0.9, 1.75), high), ry: 0.12, cr: s.want.hold !== false && ten > 0.3 ? 1 : 0, long: 0.32 + 0.12 * sit });
      if (ph === 'hook') { const u = smooth(0, 0.16, s.pt) * (1 - smooth(0.5, 0.9, s.pt)); G.rp = lerp(G.rp, 1.5, u); G.pb += 0.22 * u; G.up -= 0.08 * u; G.gy += 0.12 * u; rate = 20; }
      if (ph === 'dizzy') { const k = smooth(0, 1, charge); Object.assign(G, { up: lerp(0.7, 0.3, k), back: lerp(0.26, 0.5, k), pb: lerp(0.16, 0.42, k), cb: lerp(0.1, 0.2, k), rp: lerp(1.05, 1.28, k), gy: -0.18, gz: lerp(-0.4, -0.5, k), ku: 0.6, wide: 0.36, long: 0.1, cr: 0 }); rate = 11; }
    } else if (ph === 'air') {
      const A = s.air!, u = s.pt, left = A.dur - A.t, near = q ? Math.hypot(q.x - b.x, q.z - b.z) : 9; look.copy(mouth); if (near < 1.4) face = this.face; const w = smooth(0.42, 0.72, u), free = s.line.mode === 'none' ? 1 : 0, get = smooth(1.5, 0.35, left);
      this.over = A.over ? smooth(9, 3.5, near) * smooth(0.12, 0.3, A.t / A.dur) : 0; const o = this.over;
      // 先是那一甩，之后仰头追着鱼、伸手等着接
      Object.assign(G, { up: lerp(track(TOSS.up, u), 0.74 - 0.05 * get, w), jump: 0.42 * Math.sin(PI * clamp((u - 0.05) / 0.36)), back: lerp(track(TOSS.back, u), 0.02, w), pb: lerp(track(TOSS.pb, u), 0.06, w), cb: lerp(track(TOSS.cb, u), 0.2 + 0.1 * get, w), gx: lerp(0.1, 0.34, w), gy: lerp(track(TOSS.gy, u), -0.12, w), gz: lerp(track(TOSS.gz, u), -0.2, w), rp: lerp(track(TOSS.rp, u), 1.0, w), ry: lerp(0, -0.95, w), whip: track(TOSS.whip, u), hyaw: -0.2, sy: 0, look: 0.95, lw: w, lx: -0.12, ly: 0.36 + 0.14 * get, lz: -0.34 + 0.12 * get, wide: 0.32, st: free, rw: free, rx: 0.12, rY: 0.36 + 0.14 * get, rz: -0.34 + 0.12 * get }); rate = u < 0.5 ? 34 : 15;
      if (o > 0) Object.assign(G, { up: lerp(G.up, 0.32, o), back: lerp(G.back, 0.2, o), pb: lerp(G.pb, -0.2, o), cb: lerp(G.cb, 0.05, o), ku: 0.7, lw: 1, lx: lerp(G.lx, -0.02, o), ly: lerp(G.ly, 0.34, o), lz: lerp(G.lz, -0.12, o) });
    } else if (held) {
      // 接住：先被砸得一蹲，再一把举过头顶
      const u = cheer, k = smooth(0.1, 0.36, u), on = smooth(0.4, 0.6, u), hop = Math.abs(Math.sin(u * 7.4)) * on; face = s.ref + PI - 0.55; /* 镜头在船后头不绕过来，他自己转过身，把鱼举给你看 */ Object.assign(G, { st: 1, lw: 1, rw: 1, up: lerp(0.42, 0.76, k) + 0.03 * hop, back: lerp(0.22, 0.02, k), pb: lerp(-0.14, 0.05, k), cb: lerp(-0.1, 0.12, k), hyaw: 0, sy: 0.14 * Math.sin(u * 7.4) * on, side: 0.05 * Math.sin(u * 7.4) * on, lx: -0.2, ly: lerp(0.18, 0.54, k), lz: lerp(-0.34, -0.1, k), rx: 0.2, rY: lerp(0.18, 0.54, k), rz: lerp(-0.34, -0.1, k), look: lerp(0.8, 0.25, on), wide: 0.34, long: 0.12, kp: 0.1 * on, jump: 0.05 * hop }); look.copy(mouth); rate = 26;
    } else if (ph === 'caught') { // 巨物飞过去了，骑着它掀起的浪，双臂张开欢呼
      const u = s.pt, w = Math.sin(u * 6); face = s.ref; look.copy(mouth); Object.assign(G, { st: 1, lw: 1, rw: 1, up: 0.62 + 0.05 * w, back: 0.05, pb: -0.05, cb: 0.12, hyaw: -0.7, sy: 0.2, lx: -0.34, ly: 0.36 + 0.08 * w, lz: -0.06, rx: 0.34, rY: 0.36 - 0.08 * w, rz: 0.06, look: 0.5, long: 0.42, wide: 0.2 });
    } else if (ph === 'lost') { // 线断了，一屁股坐空，再垂下头
      const u = s.pt, k = smooth(0, 0.18, u) * (1 - smooth(0.7, 1.2, u)), d = smooth(0.9, 1.5, u); Object.assign(G, { up: lerp(0.74, 0.34, k), back: 0.1 + 0.4 * k, pb: 0.4 * k - 0.1 * d, cb: 0.25 * k - 0.3 * d, rp: lerp(0.9, 1.7, k) - 0.5 * d, lw: k, lx: -0.5, ly: 0.2, lz: 0, kp: -0.35 * d, look: 1 - d, whip: 0.5 * Math.cos(u * 30) * Math.exp(-u * 5) }); if (q) look.copy(mouth); rate = 18;
    } else {
      // 巡航：侧身踩船，单手扛竿，另一只手找平衡；瞄准时竿引到脑后，出手抽过去
      const eye = ph === 'cruise' ? s.shades[s.cast.lock] : undefined, u = ph === 'cast' ? s.cast.fly : 0, cast = ph === 'cast', w = Math.sin(s.t * 2.2); if (cast || eye) { face = Math.atan2(-(s.cast.x - b.x), -(s.cast.z - b.z)); look.set(s.cast.x, p.y + 0.5, s.cast.z); } // 有鱼就扭过身去盯着它，竿也提起来
      Object.assign(G, { up: 0.68 + 0.012 * w, back: 0.04, pb: -0.04, cb: -0.02, hyaw: -0.62, sy: 0.12, wide: 0.24, long: 0.42, gx: 0.26, gy: -0.2, gz: -0.2, rp: 0.92 + 0.03 * w, ry: -0.34, lw: 1, lx: -0.44, ly: 0.02 + 0.04 * w, lz: -0.12, look: 0.7 });
      if (s.ahead !== undefined && !eye && !cast) Object.assign(G, { hyaw: -0.12, sy: 0.02, wide: 0.3, long: 0.2, gx: 0.3, gz: -0.26, ry: -0.12, look: 1 }); // 只管开船：身子、脸都正对着船头
      if (eye) Object.assign(G, { up: 0.64 + 0.02 * Math.sin(s.t * 6), back: 0.1, pb: 0.06, sy: -0.12, gx: 0.28, gy: -0.06, gz: -0.12, rp: 1.55 + 0.08 * Math.sin(s.t * 6), ry: -0.3 });
      if (cast) { Object.assign(G, { back: track(CAST.back, u), pb: track(CAST.pb, u), cb: track(CAST.cb, u), hyaw: -0.45, sy: track(CAST.sy, u), gy: track(CAST.gy, u), gz: track(CAST.gz, u), gx: 0.16, rp: track(CAST.rp, u), ry: 0, lx: -0.5, ly: 0.05, lz: 0.2, whip: track(CAST.whip, u) }); rate = 40; }
      if (s.line.mode === 'reel') G.look = 0.4;
    }
    if (b.spin || this.tumble.hold) { face = p.yaw - PI / 2 + this.whirl / 13; look.set(p.x - Math.cos(p.yaw) * -6, p.y + 1.6, p.z - Math.sin(p.yaw) * 6); } // 打转时人是挂在船上的：背朝舷外，跟着船一起转（后一项补上人转身的滞后）
    for (const k of CK) if (k !== 'st') c[k] = damp(c[k], G[k], rate, dt);
    c.st += clamp(G.st - c.st, -5 * dt, 5 * dt); // 竿从手里插回架上要甩过大半圈：匀着走 0.2 秒，跟着手的快慢就一帧到位了
    { const m = (b.spin || this.tumble.hold ? 40 : 14) * dt; this.face = this.faced ? wrapPi(this.face + clamp(wrapPi(face - this.face), -m, m)) : face; this.faced = true; } // 转身也要时间：转半圈约 0.2 秒
    this.put(s, f, this.face, cheer, held);

    a.mode = 'fight'; a.k = 0; a.face = this.face; a.reel = c.cr > 0.5 && s.line.mode === 'tight' ? 1 : 0; a.give = false; a.lean = [0, 0]; a.rig = this.rig; a.strain = pull ? clamp(s.line.heat * 0.8 + ten * 0.25 + charge * 0.7) : 0; this.bend = damp(this.bend, pull ? clamp(0.16 + 1.02 * Math.pow(Math.max(0, ten), 0.72) + charge * 0.35, 0, 1.3) : 0.03, ten < this.bend ? 22 : 11, dt); a.bend = this.bend;
    l.on = tight; if (l.on) { l.end.copy(hook); l.tension = clamp(0.2 + ten * 0.42, 0, 0.76) + smooth(0.45, 1, s.line.heat) * 0.42; l.vib = clamp(ten - 0.3) * 0.7 + s.line.heat * 0.4; l.charge = charge * 0.8; l.heat = smooth(0.7, 1, s.line.heat); }
  }

  /** 把通道摆到船上：先在「找平的船」里算脚、胯、躯干，再换回船身坐标 */
  private put(s: RideState, f: FrameInfo, face: number, cheer: number, held: boolean) {
    const st = this.st, p = st.pose, c = this.c, R = this.rig, o = R.p, dt = f.dt, h = this.hang.x, spin = this.spin, phi = wrapPi(face - p.yaw), cf = Math.cos(phi), sf = Math.sin(phi); this.q0.setFromEuler(E.set(p.pitch, 0, p.roll)); this.qi.copy(this.q0).invert(); if (Math.abs(h) > 0.12) this.side = Math.sign(h);
    const sd = this.side, k = smooth(0.1, 0.85, Math.abs(h)) * (held ? 0.3 : 1) * (1 - spin), over = Math.max(0, Math.abs(h) - 1);
    // 脚：平时一前一后跨在前甲板；压出去就一脚踩上船帮、一脚抵住船帮里侧
    const A = _a.set(-cf * c.wide - sf * c.long, 0.35, -0.86 + sf * c.wide - cf * c.long), B = _b.set(cf * c.wide + sf * c.long, 0.35, -0.86 - sf * c.wide + cf * c.long); for (const v of [A, B]) { v.x = clamp(v.x, -0.42, 0.42); v.z = clamp(v.z, -1.45, -0.3); }
    const swap = sd * (cf * 0.09 + sf * 0.5) > 0 ? 1 : 0, rail = _c.set(sd * 0.56, 0.6, -1.24), inn = this.pivot.set(sd * 0.47, 0.37, -0.74); A.lerp(swap ? inn : rail, k); B.lerp(swap ? rail : inn, k); const kf = 1 - Math.exp(-20 * dt);
    for (const [v, to] of [[this.fl, A], [this.fr, B]] as const) { v.x += (to.x - v.x) * kf; v.z += (to.z - v.z) * kf; v.y += (to.y + Math.min(0.16, Math.hypot(to.x - v.x, to.z - v.z) * 0.6) - v.y) * kf; } R.footL.copy(this.fl); R.footR.copy(this.fr); R.footL.y += c.jump; R.footR.y += c.jump; if (spin > 0.01) { const w = 0.12 * Math.sin(s.t * 21); R.footL.lerp(_c.set(-0.24, 0.86 + w, -1.16), spin); R.footR.lerp(_c.set(-0.14, 1.02 - w, -0.8), spin); }
    // 胯：站着时在两脚正上方偏后；压出去时沿「外、上、略前」离开船帮
    const L = _a.copy(R.footL).applyQuaternion(this.q0), Q = _b.copy(R.footR).applyQuaternion(this.q0), m = this.pivot.addVectors(L, Q).multiplyScalar(0.5), hip = R.hip, low = this.bob.x - 0.12 * Math.abs(this.hang.v) * 0.12 * (1 - k); const back = c.back - this.yank * 0.45, side = c.side;
    const th = 1.0 + 0.16 * over , r = 0.7 - 0.1 * (1 - c.up / 0.74); const X = lerp(m.x + sf * back + cf * side, m.x + sd * Math.sin(th) * r * 0.9, k), Yy = lerp(m.y + c.up + 0.07 + low, m.y + 0.07 + Math.cos(th) * r + low * 0.6, k), Z = lerp(m.z + cf * back - sf * side, m.z - Math.sin(th) * r * 0.4 + cf * (back - 0.14) * 0.5, k); hip.set(X, Yy, Z);
    for (let i = 0; i < 3; i++) for (const v of [L, Q]) { const d = Math.hypot(hip.x - v.x, hip.y - v.y - 0.1, hip.z - v.z); if (d > 0.78) { const e = 1 - 0.78 / d; hip.x -= (hip.x - v.x) * e; hip.y -= (hip.y - v.y - 0.1) * e; hip.z -= (hip.z - v.z) * e; } }
    hip.applyQuaternion(this.qi); if (spin > 0.01) hip.lerp(_c.set(-0.8, 0.7, -1), spin);
    // 躯干：骨盆先倒，胸口再倒一截，头自己找平。倾倒都是脚下坐标系里的：左右 lx，前后 lz
    const ox = 0.92 * sd * cf + 0.4 * sf, oz = 0.92 * sd * sf - 0.4 * cf, y1 = this.yank, w1 = 0.52 * k, w2 = 0.28 * k + 0.15 * over; let px = c.ps + ox * w1, pz = c.pb * (1 - 0.4 * k) + oz * w1 - y1 * 0.7, cx = c.cs + ox * w2, cz = c.cb * (1 - 0.3 * k) + oz * w2 - y1 * 0.85; if (Math.abs(h) < 0.5) { const q = clamp(this.hang.v * 0.03, -0.3, 0.3); px += cf * q; cx += cf * q; pz += sf * q; } px *= 1 - spin; cx *= 1 - spin; pz = lerp(pz, 0.72, spin); cz = lerp(cz, 0.1, spin);
    o.hyaw = c.hyaw + 0.1 * k * ox; const c1 = Math.cos(o.hyaw), s1 = Math.sin(o.hyaw); o.hr = -(px * c1 - pz * s1); o.hp = pz * c1 + px * s1; o.sy = c.sy; o.sr = -(cx * c1 - cz * s1); o.sp = cz * c1 + cx * s1; o.kr = (px + cx) * 0.2; o.kp = c.kp; o.ky = c.ky;
    // 竿：压向哪边就往哪边摆，线从另一头扯回来，弯出一张大弓
    const pull = clamp(this.sit.x) * (s.line.mode === 'tight' ? 1 : 0); o.gx = c.gx + ox * 0.06 * k; o.gy = c.gy + 0.05 * k; o.gz = c.gz - 0.2 * Math.max(0, this.yank); o.rp = c.rp - 0.6 * Math.max(0, this.yank) - 0.45 * Math.min(0, this.yank) - 0.12 * k * pull; o.ry = c.ry - ox * 0.75 * k * (s.phase === 'air' ? 0.3 : 1); o.rs = 0.37; o.ls = 0.78; o.cr = c.cr; o.st = c.st; o.ku = c.ku + 0.2 * spin; o.kn = 0;
    o.lw = Math.max(c.lw, spin); o.rw = c.rw; o.lx = c.lx; o.ly = c.ly; o.lz = c.lz; o.rx = c.rx; o.rY = c.rY; o.rz = c.rz; o.fLa = 0.35; o.fRa = -0.5; o.tp = 0; if (spin > 0.02) { o.gx = lerp(o.gx, 0.36, spin); o.gy = lerp(o.gy, 0.22, spin); o.gz = lerp(o.gz, -0.2, spin); o.rp = lerp(o.rp, 1.45, spin); o.ry = lerp(o.ry, -0.3, spin); o.hyaw = lerp(o.hyaw, 0, spin); }
    R.grabL = spin; R.handL.set(-0.6, 0.6, -1.3); R.sole = 0.25 + 0.5 * k; R.whip = c.whip; R.lookK = c.look;
    // 举着鱼：上一帧左掌离船多远就还是多远，往右半个肩宽即两掌正中，再抬半个鱼身
    this.holdK = held ? smooth(0, 0.12, cheer) : 0; if (held) { st.boat.palm(this.hold).sub(this.was); this.hold.x += p.x + Math.cos(face) * 0.36; this.hold.y += p.y + 0.1; this.hold.z += p.z - Math.sin(face) * 0.36; } st.boat.head(this.head).sub(this.was); this.head.x += p.x; this.head.y += p.y; this.head.z += p.z; this.was.set(p.x, p.y, p.z);
    this.feet.addVectors(R.footL, R.footR).multiplyScalar(0.5).applyMatrix4(this.m4);
  }
}

/** 船掀起来的水：两舷各一扇水帘（压哪边哪边高高掀起，平时只是船首两撇飞沫），身后一道弯弯的 V 形白浪 */
class Water {
  private veil: Veil; private vee: Vee; private r: Row = row(); private slap = 0; private wasHop = 0; private wasVy = 0; private seen = -1; private run = 0; private q = new THREE.Quaternion(); private at = V();
  constructor(private st: Stage) { this.veil = new Veil(st.engine.scene, 160); this.vee = new Vee(st.engine.scene, st.seaAt); }
  frame(s: RideState, f: FrameInfo, hang: number, spin: number) {
    const st = this.st, b = s.boat, p = st.pose, dt = f.dt, r = this.r, wet = b.hop < 0.3, eye = f.camera.position, el = Math.hypot(eye.x - p.x, eye.z - p.z) || 1; if (clock.now === this.seen) clock.add(dt); this.seen = clock.now; // 钟是画鱼的那边在走；它没走就自己走
    if (wet) st.wakes(dt); if (this.wasHop > 0.05 && b.hop <= 0.02) this.slap = clamp(-this.wasVy / 8, 0.3, 1.1); this.wasHop = b.hop; this.wasVy = b.vy; this.slap *= Math.exp(-7 * dt);
    const go = smooth(5, 13, b.speed), fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), cut = smooth(0.3, 1, Math.abs(hang)); this.q.setFromEuler(E.set(p.pitch, p.yaw, p.roll));
    for (const e of [-1, 1]) {
      const low = Math.sign(hang) === e ? cut : 0, k = wet ? Math.min(1.15, go * (0.2 + 0.8 * low * (0.75 + 0.5 * Math.min(1, Math.abs(b.drift)))) + this.slap + 0.8 * spin) : 0, ox = -fz * e, oz = fx * e, near = Math.max(0, (ox * (eye.x - p.x) + oz * (eye.z - p.z)) / el), h = (1 - 0.55 * near) * (s.phase === 'air' || s.phase === 'caught' ? 0.55 : 1); // 帘子朝着镜头掀的时候压低，别把人和鱼盖住； 平时从船肩掀起，压弯时整条舷都在犁水，掀水的地方往后挪
      const a = this.at.set(e * 0.62, 0.3, lerp(-1.75, -0.7, low)).applyQuaternion(this.q); r.ox = p.x + a.x; r.oz = p.z + a.z; r.oy = st.seaAt(r.ox, r.oz) - 0.05; r.sx = ox * 0.12; r.sz = oz * 0.12; r.sy = 0.06; r.k = k < 0.06 ? 0 : clamp(0.35 + 0.65 * k);
      r.vx = b.vx * 0.72 + ox * (0.8 + 1.7 * k); r.vz = b.vz * 0.72 + oz * (0.8 + 1.7 * k); r.vy = 0.6 + 1.2 * k; r.wx = ox * (0.7 + 2.6 * k * h); r.wz = oz * (0.7 + 2.6 * k * h); r.wy = (1.1 + 4.6 * k) * h; this.veil.add(e < 0 ? 'p' : 's', r, 0.5 + 0.35 * k, { white: 0.55, g: 11, step: 0.034 }); // 水得带着大半船速走，不然帘子还没升起来就落到镜头后面去了
    }
    this.veil.update(); this.vee.step(wet && b.speed > 3, p.x + fx * 1.2, p.z + fz * 1.2, b.vx / (b.speed || 1), b.vz / (b.speed || 1), 0.45 + 0.55 * go + 0.25 * cut, 0.55);
    // 压弯时下沉的那一侧犁出一条宽白沫，航迹因此是弯的
    if (wet && (this.run += b.speed * dt) > 0.6) { this.run = 0; const e = Math.sign(hang) || 1, x = p.x - fx * 1.6 - fz * e * 0.6 * cut, z = p.z - fz * 1.6 + fx * e * 0.6 * cut; st.ocean.foam(x, z, 0.8 + 0.7 * cut, 0.75 * go); if (cut > 0.3) st.ocean.disturb(x, z, 0.8, 0.5 * cut * go); }
  }
}
