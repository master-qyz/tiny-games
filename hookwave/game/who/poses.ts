// 每个人每样动作摆成什么样。只写「这一刻想摆成什么样」，怎么追过去归 puppet.ts，所以随时能换、能打断。
// 手机上动次连帽子才十八个点高：动作都用整个身子做，脸上什么都不指望。
// 身子：俯仰往前为负，侧倒往右为负，转身往左为正。手的九个数：掌心在哪、指头朝哪、手心朝哪。
import * as THREE from 'three';
import { clamp, smooth } from '../../src/core/math';
import type { Who } from '../story/types';
import { C, type Puppet } from './puppet';

/** 摆姿势要知道的事。一个人一份，每帧改写 */
export interface In {
  t: number; /** 这个动作做了几秒；做到几成 */ age: number; k: number; /** 要往哪边拐：右正左负，推杆那一下就有，不等船 */ steer: number; /** 船跑多快 0..1；船在半空几成 */ gas: number; air: number;
  /** 舵柄握点（世界），在他哪只手边；音箱顶上（世界） */ tiller: THREE.Vector3 | null; side: 1 | -1; amp: THREE.Vector3 | null; /** 眼睛看的那一点，换到他身上的坐标 */ see: THREE.Vector3; has: boolean; /** 脑袋跟不跟着看，姿势自己要转头时改小 */ mind: number;
  /** 老爸抢竿：站到哪儿（离座位多远），两只手攥的地方（世界） */ goX: number; goY: number; goZ: number; goYaw: number; rodL: THREE.Vector3; rodR: THREE.Vector3; rod: boolean; /** 手里拿着什么 */ hold: string; /** 正坐在船上、东西上，还是站在地上 */ aboard: boolean; talk: number;
}
export type Pose = (p: Puppet, o: In) => void;
const { sin, cos, PI, max, min, abs } = Math, S = smooth, bump = (x: number) => (x <= 0 || x >= 1 ? 0 : sin(x * PI)), d = new THREE.Vector3();
/** 一下一下的劲：每秒 hz 下，落下去快、回来慢 */
const beat = (t: number, hz: number) => { const x = (t * hz) % 1; return x < 0.3 ? S(0, 0.3, x) : 1 - S(0.3, 1, x); };
/** 胳膊朝看的那一点伸直 */
function aim(p: Puppet, s: 1 | -1, o: In, far = 1, up = 0) { const k = s < 0 ? p.S.armL : p.S.armR, L = Math.hypot(k.d[0] - k.c[0], k.d[1] - k.c[1], k.d[2] - k.c[2]) + Math.hypot(k.c[0] - k.b[0], k.c[1] - k.b[1], k.c[2] - k.b[2]) + Math.hypot(k.b[0] - k.a[0], k.b[1] - k.a[1], k.b[2] - k.a[2]); d.set(o.see.x - k.a[0], o.see.y - k.a[1], o.see.z - k.a[2]); if (!o.has || d.z > -0.05) d.set(s * 0.15, -0.12, -1); d.normalize(); d.y = max(d.y, -0.45) + up; d.normalize(); p.put(s, k.a[0] + d.x * L * far, k.a[1] + d.y * L * far, k.a[2] + d.z * L * far, d.x, d.y, d.z, -s * 0.5, -0.8, 0); return d; }

// ───── 动次 ─────
const lap = (p: Puppet, s: 1 | -1, t: number) => p.put(s, s * 0.235, 0.25 + 0.006 * sin(t * 1.7), -0.215, -s * 0.15, -0.5, -0.85, -s * 0.3, -0.8, 0.4);
/** 爪子搭上舵柄；够不着就搁肚子上 */
const hold = (p: Puppet, o: In) => { if (o.tiller) { p.put(1, 0.36, 0.6, -0.2, 0.1, -0.35, -1, 0, -1, 0.1); p.pin(1, o.tiller); } else lap(p, 1, o.t); };
/** 下了地就站起来：两条后腿收到身子底下，肚子一挺，尾巴拖在后头（tailP 正的往下） */
const up = (p: Puppet, t: number) => { p.hips(0.012 * sin(t * 0.9), UP, 0.02); for (const s of [1, -1] as const) p.foot(s, -0.02, 0.07, 0.16, -1.57, 0.22); /* 坐着时脚底朝前，放平了才踩得着地 */ p.T[C.sq] = 1.05; p.T[C.tailP] = 0.35; };
const UP = 0.12;
/** 坐着打舵：推杆的那一下身子先倒过去，头往回找平一点。船慢半拍才跟上，那是船自己的事 */
const seat = (p: Puppet, o: In, lean = 1) => { const s = o.steer * lean, br = sin(o.t * 1.5); p.body(-0.05 * o.gas + 0.012 * br, -0.2 * s, -0.44 * s); p.head(0.03 * o.gas, -0.3 * s + 0.16 * sin(o.t * 0.23) * (1 - abs(s)), 0.2 * s); p.hips(0.03 * s, 0, 0); p.T[C.tail] = 0.35 * s + 0.1 * sin(o.t * 0.8); p.T[C.tailP] = -0.05 * max(0, sin(o.t * 1.1)); p.stiff(15, C.bp, C.by, C.br, C.hx); p.stiff(8, C.np, C.ny, C.nr, C.tail); p.foot(1, 0, 0, 0, 0.16 * s); p.foot(-1, 0, 0, 0, -0.16 * s);
  if (!o.aboard) up(p, o.t);
  else if (o.air > 0.01) { const a = o.air; p.hips(0.03 * s, 0.09 * a, 0); p.foot(1, 0.02, 0.1 * a, -0.05, 0.5 * a); p.foot(-1, 0.02, 0.1 * a, -0.05, 0.5 * a); p.T[C.tailP] = -0.5 * a; } };
/** 飞起来的时候另一只爪子按住帽子 */
const spare = (p: Puppet, o: In) => { if (o.air > 0.35) { p.put(-1, -0.2, 0.96, -0.16, 0.5, 0.5, 0.3, 0.4, -0.9, 0); p.firm(-1, 18); } else lap(p, -1, o.t); };
const dongci: Record<string, Pose> = {
  steer(p, o) { seat(p, o); hold(p, o); spare(p, o); },
  idle(p, o) { seat(p, o); lap(p, 1, o.t); lap(p, -1, o.t); },
  /** 一只爪子搂着舵，一只爪子捏着鱼，举到嘴边停一停，又端详一眼 */
  eat(p, o) { const w = (o.t * 0.28) % 1, up = S(0.05, 0.2, w) * (1 - S(0.62, 0.78, w)); seat(p, o, 0.5); hold(p, o); p.body(0.03 - 0.07 * up, 0.1, 0.03); p.head(0.1 * up - 0.1 * (1 - up), 0.16 - 0.1 * up, 0.06 * (1 - up)); p.put(-1, -0.15 + 0.05 * up, 0.44 + 0.11 * up, -0.44 + 0.02 * up, 0.75, 0.35, -0.6, 0.2, 0.25, 0.9); },
  /** 转过身趴上船屁股，屁股撅着，把鱼伸进水里左右涮 */
  dip(p, o) { const g = S(0, 0.45, o.age), w = o.t * 8; p.move(-0.22 * g, 0.1 * g + 0.1 * bump(o.age / 0.45), 0.44 * g, 2.95); p.stiff(11, C.yaw); const n = S(0.3, 0.8, o.age); p.body(-1.15 * n, 0.12 * sin(w) * n, 0.1 * n); p.hips(0, 0.06 * n, -0.05 * n); p.head(0.45 * n, 0.15, 0); p.put(-1, -0.16 + 0.1 * sin(w), -0.2 + 0.035 * cos(w * 2), -0.74, 0.25 * cos(w), -1, -0.25, 0.3, 0, 1); p.firm(-1, n > 0.5 ? 22 : 12); p.put(1, 0.3, 0.1, -0.36, 0, -0.5, -1); p.foot(1, 0, 0.02, 0.1, -0.6 * n); p.foot(-1, 0, 0.02, 0.1, -0.6 * n); p.T[C.tail] = 0.5 * sin(w * 0.5) * n; p.T[C.tailP] = -0.55 * n; follow(p); o.mind = 0; },
  /** 摊开那只捏过鱼的爪子，先低头看爪子，再抬头看人 */
  empty(p, o) { const a = S(0.05, 0.3, o.age), look = 1 - S(0.9, 1.2, o.age); seat(p, o, 0.3); lap(p, 1, o.t); p.body(0.05, 0.1, 0.05); p.put(-1, -0.3, 0.52, -0.5 * a, -0.35, 0.18, -1, 0, 1, 0.1); p.head(-0.28 * look, 0.35 * look, 0); o.mind = 1 - look; },
  /** 两只空爪举过帽子 */
  shrug(p, o) { const b = 0.03 * sin(o.t * 5); seat(p, o, 0.5); p.put(1, 0.46, 1.13 + b, -0.06, 0.3, 1, 0, 0, 0.15, -1); p.put(-1, -0.46, 1.13 - b, -0.06, -0.3, 1, 0, 0, 0.15, -1); p.T[C.bp] = 0.06; p.T[C.hy] = 0.03; p.firm(1, 17); p.firm(-1, 17); },
  /** 抬起一只爪子拦着，另一只不离舵 */
  halt(p, o) { seat(p, o, 0.5); hold(p, o); p.body(0.1, -0.12, 0.05); p.put(-1, -0.27, 0.84 + 0.02 * sin(o.t * 2), -0.52, 0, 1, -0.15, 0, 0.05, -1); p.firm(-1, 19); },
  /** 往前一扑，伸爪按掉，再坐回来 */
  mute(p, o) { const g = S(0, 0.28, o.age) * (1 - S(0.75, 1.15, o.age)), h = S(0.3, 0.42, o.age); if (g < 0.02 && o.age > 0.5) { seat(p, o); hold(p, o); lap(p, -1, o.t); return; } p.move(0.06 * g, 0.05 * bump(g) + 0.02, -0.5 * g); p.body(-0.72 * g, 0.1 * g, -0.12 * g); p.head(0.4 * g, 0, 0); p.put(1, 0.14, 0.72 - 0.05 * h, -0.95, 0.1, -0.35, -1, 0, -1, 0); if (o.amp && g > 0.5) p.pin(1, o.amp); p.put(-1, -0.25, 0.14, -0.36, 0, -0.4, -1); p.stiff(15, C.z, C.bp, C.onR); p.firm(1, 18); p.T[C.tailP] = -0.35 * g; o.mind = 1 - g; },
  /** 两只爪子搂得死死的，谁来都往旁边一扭 */
  hug(p, o) { const w = sin(o.t * 0.9), q = 0.5 + 0.5 * sin(o.t * 2.1); seat(p, o, 0.6); p.T[C.bp]! += -0.07; p.T[C.by]! += 0.22 * w; p.T[C.br]! += 0.06 * w; p.put(1, 0.13, 0.33 - 0.01 * q, -0.45, -0.95, 0.1, -0.1, 0, 0.15, 1); p.put(-1, -0.13, 0.4 - 0.01 * q, -0.45, 0.95, -0.05, -0.1, 0, 0.15, 1); p.T[C.np]! += -0.12; },
  /** 拽一把帽檐，拧响马达，整个人跟着一震 */
  yank(p, o) { const a = S(0.1, 0.25, o.age), pull = S(0.25, 0.38, o.age), off = 1 - S(0.55, 0.8, o.age), j = bump((o.age - 0.62) / 0.22) + bump((o.age - 0.9) / 0.26), on = S(0.95, 1.15, o.age); seat(p, o); hold(p, o); p.T[C.bp]! += 0.2 * j - 0.16 * on - 0.1 * pull * off; p.T[C.br]! += -0.22 * j; p.T[C.by]! += -0.18 * j; p.T[C.np]! += -0.22 * pull * off; p.T[C.hatP] = -0.2 * pull; p.T[C.hatY] = -0.035 * pull; if (off > 0.3) { p.put(-1, -0.17, 0.87 - 0.07 * pull, -0.3 * a - 0.1, 0.35, 0.3, 0.6, 0, -1, 0.2); p.firm(-1, 22); } else lap(p, -1, o.t); p.stiff(20, C.bp, C.br, C.by, C.hatP, C.hatY); const z = on * (1 - S(1.6, 2.6, o.age) * 0.7); p.A[C.y] = 0.006 * z * sin(o.t * 71); p.A[C.br] = 0.012 * z * sin(o.t * 57); },
  /** 屁股一颠一颠往船尾挪三下，把前头空出来 */
  scoot(p, o) { const n = clamp(o.age / 0.3, 0, 3), i = Math.floor(n), h = n >= 3 ? 0 : bump(n - i), g = (min(3, i) + (n >= 3 ? 0 : S(0.1, 0.9, n - i))) / 3; seat(p, o, 0.4); p.move(-0.12 * g, 0.09 * h, 0.2 * g, -0.12 * g); p.T[C.br] = 0.16 * h * (i % 2 ? 1 : -1); p.T[C.bp] = 0.08 * h; p.stiff(24, C.x, C.y, C.z, C.br); p.T[C.sq] = 1 + 0.06 * h - 0.05 * bump((n - i - 0.85) / 0.15); p.put(1, 0.3, 0.16 + 0.1 * h, -0.16, 0, -0.6, -1); p.put(-1, -0.3, 0.16 + 0.1 * h, -0.16, 0, -0.6, -1); },
  /** 一爪子按住，身子的分量全压上去，另一只叉着腰 */
  press(p, o) { const a = S(0.05, 0.22, o.age), w = sin(o.t * 2.4); seat(p, o, 0); p.move(0, 0, -0.1 * a); p.body(-0.5 * a, 0.14, -0.1); p.head(0.36 * a, 0, 0); p.put(1, 0.08, 0.16, -0.66, 0, -0.55, -1, 0, -1, 0); if (o.has && o.see.length() < 1.5 && o.see.y < 0.7) { p.put(1, o.see.x, o.see.y + 0.03, o.see.z, 0, -0.55, -1, 0, -1, 0); o.mind = 0.3; } p.T[C.R + 2]! += 0.008 * w; p.T[C.onR] = 0; p.put(-1, -0.33, 0.26, -0.06, 0.6, -0.2, 0.5, 0.9, 0, 0.3); p.firm(1, 22); follow(p); p.T[C.tail] = 0.2 * w; },
  /** 睡着了：帽子盖住眼，一鼓一鼓 */
  asleep(p, o) { const b = sin(o.t * 1.35); p.body(-0.2 - 0.03 * b, 0.05, 0.16); p.head(-0.34 + 0.03 * b, 0.1, 0.16); p.T[C.hatP] = -0.3; p.T[C.hatY] = -0.045; p.T[C.sq] = 1 + 0.022 * b; lap(p, 1, 0); lap(p, -1, 0); p.T[C.tail] = -0.5; o.mind = 0; for (let i = 0; i < 17; i++) p.W[i] = 5; },
};
/** 手不跟着身子走：爪子按在东西上、伸进水里，都得写死在原地。身子前俯的量反着算回去 */
const m = new THREE.Matrix4(), mm = new THREE.Matrix4(), e = new THREE.Euler();
function follow(p: Puppet) { const T = p.T, ch = p.S.chest; m.makeRotationFromEuler(e.set(T[C.bp]!, T[C.by]!, T[C.br]!, 'YXZ')); mm.copy(m).invert(); for (const c of [C.L, C.R]) { d.set(T[c]! - ch[0] - T[C.hx]!, T[c + 1]! - ch[1] - T[C.hy]!, T[c + 2]! - ch[2] - T[C.hz]!).applyMatrix4(mm); T[c] = d.x + ch[0]; T[c + 1] = d.y + ch[1]; T[c + 2] = d.z + ch[2]; for (const q of [3, 6]) { d.set(T[c + q]!, T[c + q + 1]!, T[c + q + 2]!).applyMatrix4(mm); T[c + q] = d.x; T[c + q + 1] = d.y; T[c + q + 2] = d.z; } } }

// ───── 老爸 ─────
const knee = (p: Puppet, s: 1 | -1, t: number) => p.put(s, s * 0.17, 0.565 + 0.006 * sin(t * 1.6), -0.33, -s * 0.35, -0.2, -1, 0, -1, 0);
/** 一只手搭舵柄，另一只搁膝盖上 */
const helm = (p: Puppet, o: In) => { const s = o.side; knee(p, -s as 1 | -1, o.t); if (o.tiller) { p.put(s, s * 0.33, 0.68, 0.1, s * 0.1, -0.2, 0.9, 0, -1, 0); p.pin(s, o.tiller); } else knee(p, s, o.t); };
const dadSit = (p: Puppet, o: In) => { const s = o.steer; p.body(-0.04 + 0.012 * sin(o.t * 1.4) - 0.05 * o.gas, 0.1 - 0.12 * s, -0.2 * s); p.head(0.02, -0.15 * s + 0.1 * sin(o.t * 0.3), 0.1 * s); if (o.air > 0.01) p.hips(0, 0.08 * o.air, 0); };
const dad: Record<string, Pose> = {
  steer(p, o) { dadSit(p, o); helm(p, o); },
  idle(p, o) { dadSit(p, o); helm(p, o); p.head(0.05 * sin(o.t * 0.7), 0.12 * sin(o.t * 0.4), 0); },
  /** 欠起身，胳膊朝水里一戳，再戳两下 */
  point(p, o) { const j = 0.12 * beat(o.age, 1.1) * (1 - S(2.4, 3, o.age)); dadSit(p, o); helm(p, o); p.hips(0.02, 0.07, -0.05); const s = -o.side as 1 | -1, q = aim(p, s, o, 1.1 - j, 0.12); p.T[C.by]! += clamp(Math.atan2(-q.x, -q.z), -0.9, 0.9) * 0.45; p.T[C.bp] = -0.2; p.firm(s, 20); },
  /** 让鱼糊了一脸：人往后一仰，手脚全张开，回过神来还在晃 */
  splat(p, o) { const a = 1 - S(0.35, 0.75, o.age), w = S(0.5, 0.9, o.age) * (1 - S(1.8, 2.6, o.age)); dadSit(p, o); p.body(0.5 * a + 0.1, 0.1 * sin(o.t * 5) * w, 0.2 * sin(o.t * 6) * w); p.head(0.4 * a, 0.3 * sin(o.t * 7) * w, 0.2 * sin(o.t * 6 + 1) * w); if (a > 0.1) { for (const s of [1, -1] as const) { p.put(s, s * 0.66, 0.98, -0.18, s * 0.8, 0.6, -0.1, 0, 0, -1); p.foot(s, 0.06, 0.24, -0.16, 0.6); } p.firm(1, 24); p.firm(-1, 24); } else helm(p, o); p.stiff(24, C.bp, C.np); p.stiff(20, C.fL + 1, C.fR + 1); o.mind = 1 - a; },
  /** 拿胳膊来回抹脸，抹完甩甩头 */
  wipe(p, o) { const w = o.age * 7.5, go = 1 - S(3.4, 3.8, o.age % 5.2), sh = go < 0.5 ? 0.3 * sin(o.t * 15) : 0; dadSit(p, o); helm(p, o); p.body(-0.1, 0.1 * cos(w) * go, 0.05 * cos(w) * go); p.head(-0.12 * go, 0.2 * cos(w) * go + sh, 0.12 * cos(w) * go); p.stiff(22, C.ny, C.nr); if (go > 0.5) { const s = -o.side as 1 | -1; p.put(s, 0.13 * cos(w) + 0.02 * s, 0.9 + 0.035 * sin(w), -0.36, -0.9 * s, 0.35, -0.2, 0, 0, 1); p.firm(s, 22); } o.mind = 0; },
  /** 扔下舵，几步冲到船头，两只手攥住竿，往后仰着使劲。他腿短，膝盖弯多了看着像坐下 */
  grab(p, o) {
    const run = S(0.12, 0.95, o.age), got = o.rod ? S(0.8, 1, o.age) : 0, up = S(0, 0.18, o.age), h = 0.06 - 0.02 * got, y = p.stand(h), tug = sin(o.t * 9) * 0.5 + sin(o.t * 5.3) * 0.5; p.hips(0, y * up, 0.13 * got); p.move(o.goX * run, o.goY * run, o.goZ * run, o.goYaw * got); p.body(-0.3 * bump(run) + 0.26 * got + 0.05 * tug * got, 0.12 * got + 0.05 * tug * got, 0.04 * tug * got); p.head(-0.14 * got, 0, 0); p.stiff(11, C.x, C.z); p.stiff(18, C.hy, C.y);
    for (const s of [1, -1] as const) { if (got > 0.5) { const c = s < 0 ? C.fL : C.fR; p.T[c]! += s * 0.07; p.T[c + 2]! += s < 0 ? -0.26 : 0.06; p.T[c + 3] = s < 0 ? 0.15 : 0; } p.put(s, s * 0.14, 0.8, -0.5, 0, 0.2, -1, 0, -1, 0); p.firm(s, 16); } if (got > 0) { p.pin(-1, o.rodL); p.pin(1, o.rodR); } o.mind = 0.6;
  },
  /** 倒挂在半空：头朝下，手脚乱刨 */
  tumble(p, o) { const w = o.t * 9; p.T[C.roll] = PI + 0.25 * sin(o.t * 1.7); p.T[C.pitch] = 0.3 * sin(o.t * 1.3); p.stiff(7, C.roll, C.pitch); p.stand(0.05); p.body(0.15, 0.1 * sin(w * 0.4), 0.12 * sin(w * 0.5)); p.head(0.25, 0.2 * sin(w * 0.3), 0); for (const s of [1, -1] as const) { const q = w + (s > 0 ? 0 : 2.2); p.put(s, s * (0.5 + 0.08 * sin(q)), 1.08 + 0.14 * cos(q), -0.14 + 0.12 * sin(q), s * 0.6, 0.8, 0, 0, 0, -1); const c = s < 0 ? C.fL : C.fR; p.T[c]! += s * 0.14; p.T[c + 1]! += 0.18 + 0.1 * sin(q * 0.8); p.T[c + 2]! += -0.14 + 0.16 * cos(q * 0.8); p.T[c + 3] = -0.5; p.firm(s, 20); } o.mind = 0; },
  cheer(p, o) { const b = abs(sin(o.t * 6)); p.stand(0.06); p.T[C.hy]! += 0.05 * b; for (const s of [1, -1] as const) p.put(s, s * 0.34, 1.16 + 0.07 * b, -0.1, s * 0.2, 1, 0, 0, 0, -1); p.body(0.08, 0.1 * sin(o.t * 3), 0.05 * sin(o.t * 6)); p.head(0.15, 0, 0); p.firm(1, 18); p.firm(-1, 18); },
};

// ───── 五岁的妮可 ─────
/** 两只手捧着胸前的相机 */
const cradle = (p: Puppet) => { for (const s of [1, -1] as const) p.put(s, s * 0.1, 0.52, -0.16, -s * 0.5, 0.35, -0.8, -s, 0, 0); };
const kid: Record<string, Pose> = {
  idle(p, o) { const w = sin(o.t * 1.2); p.body(0, 0.12 * w, 0.03 * sin(o.t * 0.9)); p.head(0, 0.1 * sin(o.t * 0.6), 0.05 * w); p.hips(0.012 * w, 0, 0); if (o.hold === 'camera') cradle(p); else for (const s of [1, -1] as const) p.hand(s, 0.28, -0.9, 0.06 - s * 0.14 * w, 0.1, -1, -0.1, -1, 0, 0); },
  /** 直跺脚：攥着拳头，一只脚一只脚往下砸，身子跟着一沉一沉 */
  stomp(p, o) { const x = o.t * 2.7, s = Math.floor(x) % 2 ? 1 : -1, h = bump(x % 1), hit = 1 - S(0, 0.25, x % 1); p.foot(s as 1 | -1, 0.02, 0.17 * h, -0.05 * h, -0.2 * h); p.stiff(30, C.fL, C.fL + 1, C.fL + 2, C.fR, C.fR + 1, C.fR + 2, C.hy, C.br); p.hips(-s * 0.02 * h, -0.035 * hit + 0.02 * h, 0); p.body(-0.16 - 0.06 * hit, 0.12 * s * h, s * 0.1 * h); p.head(0.08, 0.16 * sin(x * PI), 0); for (const q of [1, -1] as const) { p.hand(q, 0.42, -0.72 - 0.1 * hit, 0.34, 0.1, -1, 0.1, -1, 0, 0); p.firm(q, 24); } p.T[C.sq] = 1 - 0.04 * hit; },
  /** 举起相机，咔嚓。吓了一跳那下往后一缩 */
  shoot(p, o) { const a = S(0, 0.12, o.age), j = bump((o.age - 0.12) / 0.35); p.T[C.ax] = 0; p.T[C.ay] = 0.345 * a; p.T[C.az] = -0.07 * a; p.T[C.ap] = 0; p.stiff(30, C.ay, C.az); for (const s of [1, -1] as const) { p.put(s, s * 0.105, 0.87 * a + 0.53 * (1 - a), -0.24, -s * 0.5, 0.75, -0.4, -s, 0, 0); p.firm(s, 30); p.foot(s, 0.05, 0, 0); } p.body(0.1 + 0.14 * j, 0, 0); p.hips(0, -0.03 - 0.02 * j, 0.02); p.head(-0.06, 0, 0.04); o.mind = 0.7; },
  wave(p, o) { const w = sin(o.t * 9), b = abs(sin(o.t * 4.5)); kid.idle!(p, o); p.hand(1, 0.42 + 0.22 * w, 0.95, -0.1, 0.35 * w + 0.1, 1, 0, 0, 0, -1); p.firm(1, 22); p.T[C.hy]! += 0.03 * b; p.T[C.br]! += 0.07; p.T[C.nr]! += -0.05; },
};
kid.steer = kid.idle!;

// ───── 站着的大人、学生 ─────
const loose = (p: Puppet, t: number, a = 1) => { const w = sin(t * 1.1); p.body(0.01 * sin(t * 1.5), 0.06 * w * a, 0.02 * w * a); p.head(0, 0.1 * sin(t * 0.5) * a, 0.03 * w); p.hips(0.018 * w * a, 0, 0); };
/** 叉腰 */
const akimbo = (p: Puppet, s: 1 | -1) => p.hand(s, 0.16, -0.5, -0.1, -0.8, -0.35, -0.3, -0.8, 0, 0.5);
const hang = (p: Puppet, s: 1 | -1, t: number) => p.hand(s, 0.14, -0.95, -0.04 + 0.03 * sin(t * 1.1 + s), 0.05, -1, -0.1, -1, 0, 0);
const waves = (p: Puppet, o: In, s: 1 | -1, hz = 8) => { const w = sin(o.t * hz); p.hand(s, 0.32 + 0.2 * w, 0.9, -0.12, 0.4 * w + 0.1, 1, 0, 0, 0, -1); p.firm(s, 20); p.T[C.br]! += s * 0.05; };
/** 两只手往上一举，一蹦一蹦 */
const jolly = (p: Puppet, o: In, hz = 5, ph = 0) => { const b = abs(sin(o.t * hz + ph)); loose(p, o.t); p.T[C.y] = 0.07 * b; p.T[C.hy] = -0.03 * (1 - b); for (const s of [1, -1] as const) { p.hand(s, 0.34, 0.84 + 0.1 * b, -0.12, 0.25, 1, 0, 0, 0, -1); p.firm(s, 18); } p.T[C.np] = 0.12; p.stiff(24, C.y, C.hy); };
const nico: Record<string, Pose> = {
  idle(p, o) { loose(p, o.t); akimbo(p, 1); hang(p, -1, o.t); p.T[C.hx]! += 0.03; }, wave(p, o) { loose(p, o.t); waves(p, o, 1); akimbo(p, -1); },
  steer(p, o) { loose(p, o.t, 0.3); p.hips(0, -0.07, 0.02); p.body(-0.14 - 0.04 * o.gas, 0, 0.04 * sin(o.t * 2)); p.hand(1, 0.05, -0.34, -0.68, -0.2, 0.2, -1); p.hand(-1, 0.05, -0.34, -0.68, -0.2, 0.2, -1); p.head(0.08, 0, 0); for (const s of [1, -1] as const) p.foot(s, 0.06, 0, 0.02); if (o.talk > 0.05) waves(p, o, -1, 6); },
  stomp(p, o) { nico.idle!(p, o); const b = beat(o.t, 2); p.foot(1, 0.02, 0.05 * (1 - b), -0.03, 0.35 * (1 - b)); p.stiff(26, C.fR + 1, C.fR + 3); }, shoot(p, o) { nico.idle!(p, o); },
};
const mina: Record<string, Pose> = {
  idle(p, o) { loose(p, o.t); akimbo(p, 1); akimbo(p, -1); },
  /** 守着炉子翻串：一手按着，一手翻，身子跟着点 */
  serve(p, o) { const w = (o.t * 1.15) % 1, f = S(0.1, 0.3, w) * (1 - S(0.45, 0.7, w)); loose(p, o.t, 0.4); p.body(-0.22 + 0.05 * f, 0.14 * sin(o.t * 0.9), 0); p.head(-0.16, 0, 0); p.hand(1, 0.02, -0.32 + 0.22 * f, -0.66, -0.2, -0.2 + 0.7 * f, -1, -f, -1 + f, 0); p.hand(-1, 0.02, -0.4, -0.6, -0.2, -0.3, -1); p.firm(1, 18); },
  /** 两手递过去 */
  give(p, o) { const a = S(0, 0.3, o.age); loose(p, o.t, 0.4); p.body(-0.2 * a, 0, 0); p.hand(1, -0.12, -0.12, -0.86 * a - 0.1, -0.1, 0.25, -1, 0, 0.8, -0.4); p.hand(-1, 0.02, -0.34, -0.6, -0.3, 0.1, -1, 0, 1, 0); p.firm(1, 16); },
  /** 一手拢在嘴边喊，一手高高地招 */
  call(p, o) { loose(p, o.t, 0.5); p.hand(-1, -0.1, 0.14, -0.36, -0.5, 0.8, -0.3, -0.8, 0, 0.4); const w = beat(o.t, 1.7); p.hand(1, 0.3, 0.86 - 0.14 * w, -0.16 - 0.3 * w, 0.1, 1 - 0.9 * w, -w, 0, -0.5, -1); p.firm(1, 18); p.T[C.bp] = 0.05 - 0.1 * w; p.foot(1, 0, 0, 0.06); },
  /** 举着串吆喝，左一下右一下 */
  sell(p, o) { const w = sin(o.t * 3.2); loose(p, o.t, 0.5); p.T[C.by] = 0.3 * w; p.T[C.hx] = 0.03 * w; p.hand(1, 0.24, 0.62 + 0.08 * abs(w), -0.46, 0, 1, -0.3, 0, 0, -1); akimbo(p, -1); p.firm(1, 16); },
};
const gus: Record<string, Pose> = {
  /** 搓鱼饵：两只手贴着来回搓，身子一晃一晃 */
  knead(p, o) { const w = sin(o.t * 6.5), c = cos(o.t * 6.5), s = S(-1, 1, sin(o.t * 0.4)); p.body(-0.05 + 0.015 * w, 0.05 * sin(o.t * 0.6), 0.02 * w); p.head(-0.1 * s, 0.08 * sin(o.t * 0.5), 0); p.put(1, 0.1 + 0.02 * c, 0.43 + 0.012 * w, -0.45 + 0.05 * w, -0.8, 0.1, -0.55, -1, 0, 0); p.put(-1, -0.06 + 0.02 * c, 0.43 - 0.012 * w, -0.45 - 0.05 * w, 0.8, 0.1, -0.55, 1, 0, 0); p.firm(1, 24); p.firm(-1, 24); },
  point(p, o) { gus.knead!(p, o); p.put(1, 0.13, 0.43, -0.44, -0.8, 0.1, -0.55, -1, 0, 0); const q = aim(p, -1, o, 1.12, 0.22); p.T[C.by]! += clamp(Math.atan2(-q.x, -q.z), -1, 1) * 0.35; p.T[C.bp] = -0.12; p.firm(-1, 17); },
};
gus.idle = gus.knead!;
/** 站着的老格斯：两只大手揪着背带，肚子往前一挺 */
const elder: Record<string, Pose> = {
  idle(p, o) { loose(p, o.t, 0.8); p.body(0.05, 0.05 * sin(o.t * 0.8), 0.02 * sin(o.t * 1.1)); for (const s of [1, -1] as const) { p.put(s, s * 0.17, 1.13 + 0.01 * sin(o.t * 1.5), -0.29, -s * 0.55, 0.45, -0.7, 0, -0.3, 1); const c = s < 0 ? C.fL : C.fR; p.T[c]! += s * 0.03; } },
  point(p, o) { elder.idle!(p, o); const q = aim(p, 1, o, 1, 0.1); p.T[C.by]! += clamp(Math.atan2(-q.x, -q.z), -1, 1) * 0.35; p.firm(1, 17); },
  cheer(p, o) { jolly(p, o, 4.4, 0.7); }, wave(p, o) { loose(p, o.t); waves(p, o, 1, 6.5); hang(p, -1, o.t); },
};
const boss: Record<string, Pose> = {
  /** 肚皮一鼓一鼓，猫跟着一上一下 */
  sleep(p, o) { const b = sin(o.t * 1.15); p.body(0.015 * b); p.head(-0.03 * b, 0, 0.02 * sin(o.t * 0.4)); p.T[C.ay] = 0.012 * b; p.T[C.sq] = 1; p.T[C.hatP] = 0.02 * b; o.mind = 0; for (let i = 0; i < 17; i++) p.W[i] = 7; },
  /** 闭着眼说话：抬起一只手，冲要说的那边一指；不说话就躺着 */
  idle(p, o) { boss.sleep!(p, o); if (o.talk > 0.05) { p.head(-0.06, 0, 0); if (o.has) aim(p, 1, o, 1.05, 0.25); else p.put(1, 0.5, 1.02 + 0.03 * sin(o.t * 5), -0.3, 0.1, 0.9, -0.4, -0.3, 0, -1); p.firm(1, 12); } },
  nod(p, o) { boss.sleep!(p, o); p.head(-0.05 - 0.16 * beat(o.age, 1.5), 0, 0); p.stiff(16, C.np); },
  /** 还闭着眼，欠起身来掂那盘子 */
  weigh(p, o) { const b = sin(o.t * 2.2); boss.sleep!(p, o); p.body(-0.34, 0, 0); p.head(0.12 + 0.03 * b, 0, 0); p.put(1, 0.5, 0.98 + 0.03 * b, -0.42, 0.1, 0.1, -1, 0, 1, 0); p.stiff(9, C.bp); p.T[C.ay] = -0.03; p.T[C.ap] = 0.25; },
  /** 腾地坐起来，猫蹦起老高，落回大腿上 */
  wake(p, o) { const a = S(0.05, 0.16, o.age), c = clamp((o.age - 0.06) / 0.55); p.awake = o.age > 0.07; p.body(-0.68 * a, 0, 0); p.head(0.6 * a, 0, 0); p.stiff(21, C.bp, C.np); p.T[C.hatY] = 0.06 * bump((o.age - 0.1) / 0.4); p.T[C.hatP] = 0.2 * bump((o.age - 0.1) / 0.5); p.T[C.ay] = 0.5 * bump(c) - 0.02 * c; p.T[C.az] = 0.02 * c; p.T[C.ap] = 0.62 * c; p.stiff(22, C.ay, C.az, C.ap, C.hatY, C.hatP); const t = S(0.3, 0.6, o.age); for (const s of [1, -1] as const) { p.put(s, s * (0.56 - 0.02 * t), 1.05 - 0.28 * t, -0.3 - 0.06 * t, s * 0.3, 0.6 - 0.9 * t, -0.8, 0, -t, -1 + t); p.firm(s, 20); p.foot(s, 0.03, 0.1 * bump((o.age - 0.05) / 0.4), 0); } },
  /** 站到椅子前头，瞪着看 */
  stare(p, o) { const g = S(0.05, 0.5, o.age); p.awake = true; p.body(-0.5, 0, 0); p.head(0.42 + 0.02 * sin(o.t * 1.3), 0, 0); p.hips(0, 0.3 * g, -0.95 * g); p.stiff(12, C.hy, C.hz, C.bp); for (const s of [1, -1] as const) { const c = s < 0 ? C.fL : C.fR; p.T[c] = s * 0.24; p.T[c + 1] = 0.4 - 0.27 * g; p.T[c + 2] = -0.8 - 0.22 * g; p.T[c + 3] = -0.55 * g; p.put(s, s * 0.5, 0.62, 0.02, s * 0.1, -1, -0.2, -s, 0, 0); } p.T[C.ay] = -0.3; p.T[C.az] = 0.12; p.T[C.ap] = 0.5; },
};
const pupil = (ph: number): Record<string, Pose> => ({
  /** 坐在横板上，脑袋东张西望，手撑着板 */
  sit(p, o) { const t = o.t + ph * 1.7; if (o.aboard) { p.hips(0, -0.17, 0.03); for (const s of [1, -1] as const) p.foot(s, 0, 0, -0.3, 0); } p.body(-0.06 + 0.02 * sin(t * 1.3), 0.12 * sin(t * 0.7), 0.04 * sin(t * 1.1)); p.head(0, 0.35 * sin(t * 0.55), 0.06 * sin(t)); for (const s of [1, -1] as const) if (o.aboard) p.put(s, s * 0.12, 0.6, -0.26, -s * 0.2, -0.3, -1, 0, -1, 0); else hang(p, s, t); },
  /** 往前挤，伸手要 */
  grab(p, o) { const t = o.t + ph, w = sin(t * 6); loose(p, t, 0.5); p.body(-0.26, 0.08 * w, 0); p.T[C.hz] = -0.05; p.hand(1, -0.05 + 0.1 * w, 0.06 + 0.06 * abs(w), -0.95, -0.1, 0.15, -1, 0, 0.9, 0); if (ph % 2 < 1) p.hand(-1, 0.05 - 0.1 * w, 0.02, -0.9, -0.1, 0.1, -1, 0, 0.9, 0); else p.hand(-1, 0.2, -0.6, -0.3, -0.2, 0, -1); p.T[C.np] = 0.14; p.firm(1, 18); p.T[C.hy] = 0.02 * abs(w); },
  cheer(p, o) { jolly(p, o, 5.2, ph * 1.3); }, idle(p, o) { loose(p, o.t + ph); hang(p, 1, o.t); hang(p, -1, o.t); },
});

export const POSES: Record<Exclude<Who, 'hero'>, Record<string, Pose>> = { dongci, dad, nico, boss, mina, gus, pupil1: pupil(0), pupil2: pupil(1.1), pupil3: pupil(2.3) };
export const KID = kid, ELDER = elder;

// ───── 走路、起跳 ─────
/** 人挪了地方就自己迈步。走得多快是量出来的，写戏的只管改坐标 */
export class Gait {
  private ph = 0; private sp = 0; private up = 0;
  reset() { this.sp = this.up = 0; }
  /** (vx, vz) 往自己的右、往自己的后走多快；vy 起跳落下多快；short 是没有腿的 */
  step(p: Puppet, vx: number, vz: number, vy: number, dt: number, short: boolean) {
    const v = min(6, Math.hypot(vx, vz)); this.sp += (v - this.sp) * (1 - Math.exp(-14 * dt)); this.up += (clamp(abs(vy) / 2.2) - this.up) * (1 - Math.exp(-16 * dt)); const a = S(0.15, 1.1, this.sp) * (1 - this.up), A = p.A, T = p.T; this.ph += dt * (5.5 + 2.6 * this.sp) * (a > 0.01 ? 1 : 0); if (a < 0.01 && this.up < 0.02) return;
    const l = Math.hypot(vx, vz) || 1, dx = vx / l, dz = vz / l, c = cos(this.ph), s = sin(this.ph), H = p.S.hips[1], st = a * (short ? 0.07 : min(0.26, H * 0.34)) * min(1.3, 0.55 + this.sp * 0.25), hi = a * (short ? 0.06 : H * 0.2); A[C.fL]! += dx * st * c; A[C.fL + 2]! += dz * st * c; A[C.fL + 1]! += hi * max(0, -s); A[C.fR]! -= dx * st * c; A[C.fR + 2]! -= dz * st * c; A[C.fR + 1]! += hi * max(0, s); A[C.fL + 3]! -= 0.5 * a * max(0, -s); A[C.fR + 3]! -= 0.5 * a * max(0, s);
    A[C.hy]! += a * 0.03 * abs(s) - a * 0.02; A[C.bp]! += -0.1 * a * clamp(-dz) * min(1, this.sp * 0.5); A[C.by]! += 0.12 * a * c; if (short) A[C.br]! += 0.16 * a * s; const sw = st * 0.9; A[C.L + 2]! -= dz * sw * c * (1 - T[C.onL]!); A[C.R + 2]! += dz * sw * c * (1 - T[C.onR]!);
    if (this.up > 0.02) { const u = this.up; A[C.fL + 1]! += 0.14 * u; A[C.fR + 1]! += 0.09 * u; A[C.fL + 2]! -= 0.1 * u; A[C.fR + 2]! += 0.06 * u; A[C.L + 1]! += 0.16 * u; A[C.R + 1]! += 0.16 * u; A[C.L]! -= 0.08 * u; A[C.R]! += 0.08 * u; }
  }
}
