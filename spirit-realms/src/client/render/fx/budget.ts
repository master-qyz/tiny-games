/**
 * 特效的占屏预算与负载调节。半透明的大面积叠加是混战掉帧的主因：每个像素被重复上色十几遍，显卡就跟不上。
 * 于是按「屏高²」给贴花与体积壳各定一个总面积，按重要程度依次分配，分不到的淡出并停画，腾出来再淡回。
 * 次序：危险范围(hard，不参与，永远画全) → 自己刚放的 → 自己的 → 敌方命中后的余波、反应等无主效果 → 队友；同级新的先于旧的。
 */
import type { Cx } from './clarity';
import { decalArea, type Decal } from './decals';
import type { Eff } from './kit';
const { min, max, abs, sign } = Math, D: Decal[] = [], E: Eff[] = [];
/** 重要程度：own 2=自己 1=队友，敌方与无主按 1.5；三秒内随时间减轻 */
export const rank = (c: Pick<Cx, 'foe' | 'own'>, age: number, less = 0) => (c.foe ? 1.5 : c.own === 2 ? 2 : c.own === 1 ? 1 : 1.5) - min(1, age / 3) * 0.9 - less;
/** 刚放出来的一小段时间可以超支到两倍：单放一招时不打折扣，混战里也看得见自己出了手 */
const fresh = (c: Pick<Cx, 'own'>) => (c.own === 2 ? 0.9 : 0.35);
const ease = (v: number, to: number, s: number) => v + sign(to - v) * min(s, abs(to - v));
/** 地面贴花：lists 为同一层的贴花与冲击环(type 0，只有一圈细边，按四分之一面积计)；B 总额；t 当前时刻；over 新效果可超支到几倍 */
export function shareDecals(lists: Decal[][], B: number, t: number, dt: number, over = 2, area: (d: Decal) => number = decalArea) {
  D.length = 0; for (const l of lists) for (const d of l) if (d.hard) d.vis = d.want = 1; else { d.rank = rank(d.cx, t - d.born, d.type ? 0 : 0.4); D.push(d); } D.sort((a, b) => b.rank - a.rank); let used = 0; const s = min(1, dt * 7);
  for (const d of D) { const A = d.a * d.cx.a > 0.02 ? area(d) * (d.type ? 1 : 0.25) : 0, age = t - d.born; d.want = used + A * 0.5 <= B || (age < fresh(d.cx) && used < B * over) ? 1 : 0; if (d.want) used += A; d.vis = age < dt * 1.5 ? d.want : ease(d.vis, d.want, s); } D.length = 0;
}
/** 体积壳(球、罩、柱、漏斗)：面积 sa 由 Shells 在画的时候记在所属效果上 */
export function shareShells(l: Eff[], foe: number, B: number, dt: number, over = 2) {
  E.length = 0; for (const e of l) if (e.cx.foe === foe && (e.sa > 0 || e.sv < 1)) if (e.hard) { e.sa = 0; e.sv = 1; } else E.push(e); E.sort((a, b) => rank(b.cx, b.t) - rank(a.cx, a.t)); let used = 0; const s = min(1, dt * 7);
  for (const e of E) { e.st = used + e.sa * 0.5 <= B || (e.cx.own === 2 && e.t < 0.6 && used < B * over) ? 1 : 0; if (e.st) used += e.sa; e.sv = ease(e.sv, e.st, s); e.sa = 0; } E.length = 0;
}
/**
 * 负载调节：打斗中帧率掉到 45 以下就逐步收紧预算与粒子密度(load 0→1)，恢复后慢慢放开。
 * 它先于动态分辨率起作用：特效减到底仍不够，才轮到 AutoRes 降清晰度(engine.spare)。自动化测试里不启用，免得截图时有时无。
 * 放开后马上又掉帧，下次就多等一倍再放(最长 12 秒)，否则收放之间帧率会一快一慢地打摆；打完重新计。
 */
export class Governor {
  load = 0; private avg = 1 / 60; private busy = false; private good = 0; private wait = 0.5; private eased = false; auto = typeof navigator === 'undefined' || !navigator.webdriver;
  /** 正在掉帧而特效还没减到底 */
  get spare() { return this.auto && this.busy && this.load < 1 && !this.vain && this.avg > 1 / 45; } private vain = false;
  /** busy=场上确有特效在画；dt 为真实帧间隔；vain=已试过减负载也快不起来(屏幕只刷 30 帧、主线程吃紧)，只留轻度收紧 */
  step(dt: number, busy: boolean, vain = false) {
    this.busy = busy; this.vain = vain; if (dt > 0.4) return; /* 切后台、载入 */ this.avg += (dt - this.avg) * min(1, dt * 4); if (!this.auto) return;
    const slow = this.avg > 1 / 45 && busy, top = vain ? 0.3 : 1; this.good = this.avg < 1 / 52 ? this.good + dt : 0; if (!busy) this.wait = 0.5;
    if (slow && this.eased) { this.eased = false; if (busy) this.wait = min(12, this.wait * 2); }
    const d = this.load > top ? -dt * 0.5 : slow ? min(top - this.load, dt * (this.avg > 1 / 30 ? 1.6 : 0.8)) : !busy || this.good > this.wait ? -dt * 0.25 : 0; if (d < 0 && busy && this.load > 0) this.eased = true; this.load = max(0, min(1, this.load + d));
  }
}
