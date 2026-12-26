// 搏鱼内部共用的小件：运动驱动量、招式运行时、手法判定器的形状、常量。
import type { Tech } from '../../core/types';
import { clamp } from '../../core/math';
import type { ActiveMove, FishAnim, FishDrive, Grade, MoveDef } from './api';
import type { Sim } from './sim';

/** 竿梢相对水面的高度，弦的一端 */
export const TIP = 1.5;
/** 弦的弹性：每米伸长的张力、阻尼（每 m/s） */
export const K = 0.5, CD = 0.045;
export const REEL = 2.4, DRAG = 0.13, MINL = 2.4;
/** 顿：硬直、缓冲、两次有效顿的最小间隔、张力冲击 */
export const STUN = 0.25, STUN_BUF = 0.08, GAP = 0.4, JOLT = 0.15;
export const SLACK = 0.15;

/** 鱼每一步想做什么。人与天物脚本写它，物理负责让它连续 */
export interface Brain extends FishDrive {
  /** 水平径向：inb>0 表示主动冲向船（m/s）；snap 为速度跟随的快慢 */
  inb: number; agil: number;
  /** 腾空：竖向走抛物线，不受弦的竖向力 */ air: boolean; grav: number;
  /** 竖向由脚本控制（不受弦力），vkk 为跟随快慢 */ vk: boolean; vkk: number;
  /** 直接指定张力，<0 表示不用（拖舟）；此时水平速度跟随 kx kz（世界系） */ cmd: number; kx: number; kz: number;
  /** 朝向意图：径向外、横向右的分量；NaN 表示随驱动量 */ fo: number; fl: number; turn: number;
  /** 滚转目标与自转 */ roll: number; spin: number;
  /** 收放速率倍率、是否忽略轮的加成（定音） */ rate: number; even: boolean;
  /** 收线对鱼无效（进洞） */ stuck: boolean;
  /** 轮子在这个张力上打滑出线：招式再凶，也只到它设计好的那一下 */ slip: number;
}
export const newBrain = (): Brain => ({ pull: 0.4, drag: DRAG, lat: 0, vert: 0, hold: false, anim: 'swim', inb: 0, agil: 3.2, air: false, grav: 9.81, vk: false, vkk: 14, cmd: -1, kx: 0, kz: 0, fo: NaN, fl: NaN, turn: 3, roll: 0, spin: 0, rate: 1, even: false, stuck: false, slip: 1.5 });
export function resetBrain(b: Brain) { b.pull = 0.4; b.drag = DRAG; b.lat = 0; b.vert = 0; b.hold = false; b.anim = 'swim'; b.inb = 0; b.agil = 3.2; b.air = false; b.grav = 9.81; b.vk = false; b.vkk = 14; b.cmd = -1; b.kx = 0; b.kz = 0; b.fo = NaN; b.fl = NaN; b.turn = 3; b.roll = 0; b.spin = 0; b.rate = 1; b.even = false; b.stuck = false; b.slip = 1.5; }

/** 一次出招的运行时。m 给外面看，其余是判定用的草稿 */
export interface Run {
  m: ActiveMove; def: MoveDef; h: Handler; p: Record<string, number>; real: MoveDef;
  /** 鱼往屏幕哪边 */ side: 1 | -1;
  /** 本步输入是否合乎正解；k 为推力系数 1 → 0.6 的平滑值 */ ok: boolean; k: number;
  /** 窗口倍率 */ w: number;
  okT: number; reelT: number; sweetT: number; giveT: number; n: number; bad: number; q: number; t0: number; last: number; hit: 0 | 1 | 2;
  y0: number; d0: number; noise: number; okAt: number; acc: number; gap: number; free: boolean; s: number; hd: number;
  /** 替代解累计、弹开结果 */ alt: number[]; parry: Grade | 0; stash: boolean; prep: number;
  /** 弦伤是否已因此招结算过（避免重复） */ done: boolean;
  /** 时限被窗口放宽了几倍；反制伤按原长算，不因此变多 */ ext: number;
}
export const newRun = (m: ActiveMove, def: MoveDef, real: MoveDef, h: Handler, p: Record<string, number>): Run => ({
  m, def, real, h, p, side: 1, ok: false, k: 1, w: 1, okT: 0, reelT: 0, sweetT: 0, giveT: 0, n: 0, bad: 0, q: 0, t0: 0, last: -9, hit: 0, y0: 0, d0: 0, noise: -1, okAt: -9, acc: 0, gap: 0, free: false, s: 0, hd: 0, alt: [], parry: 0, stash: false, prep: 0, done: false, ext: 1,
});

/** 一种手法的判定器。act 每步写 S.b（鱼怎么动）并在出结果时返回评价；超时由各自负责返回 */
export interface Handler {
  tech: Tech;
  /** 前兆到判定后 0.4 秒，松弦不算脱钩 */ safe?: boolean;
  /** 发动时镜头放慢跟随，让横向动作看得出来 */ lock?: boolean;
  setup(S: Sim, r: Run): void;
  tell?(S: Sim, r: Run, dt: number): void;
  begin?(S: Sim, r: Run): void;
  act(S: Sim, r: Run, dt: number): Grade | 0;
  /** at 为扣除按键延迟后的发动段时刻；返回是否命中判定点 */
  strike?(S: Sim, r: Run, at: number): boolean;
  /** 起手：手法字出现之前摆出这个姿势就是先机 */
  prep(S: Sim, r: Run): boolean;
}

export const gradeAt = (d: number, w: number): Grade => { const a = Math.abs(d); return a <= w * 0.3 + 1e-6 ? 'perfect' : a <= w + 1e-6 ? 'good' : 'miss'; };
/** 不靠一个时间点、靠「做到几成」来判的手法，窗口折成要求的松紧：倍率 1 时不变 */
export const wide = (w: number) => clamp(w, 0.6, 1.8);
export const lax = (q: number, w: number) => clamp(1 - (1 - q) * wide(w), q * 0.6, Math.max(q, 0.97));
export const extend = (r: Run) => { r.ext = wide(r.w); r.m.dur *= r.ext; };
/** 0→1→0 的平滑鼓包 */
export const bump = (x: number) => { x = clamp(x); return Math.sin(Math.PI * x) ** 2; };
/** 不应对时的那一下重拽：t 秒时起，约 0.35 秒越过弦强 */
export const jab = (t: number, at: number, len = 0.7) => bump((t - at) / len);
/** 快起慢落的冲刺包络 */
export const surge = (x: number, up = 0.12, down = 0.25) => (x <= 0 || x >= 1 ? 0 : x < up ? ease(x / up) : x > 1 - down ? ease((1 - x) / down) : 1);
export const ease = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };
export const DIR8: [number, number][] = [[0, 1], [0.7071, 0.7071], [1, 0], [0.7071, -0.7071], [0, -1], [-0.7071, -0.7071], [-1, 0], [-0.7071, 0.7071]]; // 从上开始顺时针
/** 张力 → 弦音（相对主音的半音） */
export const noteOf = (t: number) => clamp(t, 0, 1.4) * 24 - 12;
export const setAnim = (S: Sim, a: FishAnim, restart = false) => { const f = S.state.fish; if (f.anim !== a || restart) { f.anim = a; f.animT = 0; } };
/** 有蓄势的动作，蓄到第几秒为止：前兆只演蓄势，发动那一刻正好放开 */
export const WIND: Partial<Record<FishAnim, number>> = { dash: 0.34, dive: 0.3, rise: 0.25, leap: 0.42, charge: 0.45, roll: 0.2, slam: 0.55 };
/** 竖向末端制导：沿三次曲线走，恰好在 tau 秒后以速度 vT 到达 yT；返回这一步该有的速度 */
export const guide = (y: number, v: number, yT: number, vT: number, tau: number, dt: number) => { if (tau < dt) return vT; const q = tau, u = dt / q, u2 = u * u, u3 = u2 * u; return ((2 * u3 - 3 * u2) * (y - yT) + (u3 - 2 * u2 + u) * q * v + (u3 - u2) * q * vT) / dt; };
export const quiet = (S: Sim) => !S.inp.reel && !S.inp.give && !S.inp.strike;
/** 判定时刻的按键延迟补偿留出的尾巴：过了窗口还要再等这么久才判漏 */
export const TAIL = 0.1;
