// 手感：命中顿帧、BREAK 放慢再弹回、跃水慢镜头、起鱼定格，外加镜头推一把。
// 模拟自带的慢动作（教学、换环、抄鱼、天物部位）是规则的一部分，照旧由它自己管；这里只管「真实时间流过多少给模拟」。
// 一步的长短不变、步数的次序不变，所以结果与机器人回放都不受影响；画面按同一个倍率走，弦音与界面不停。
import { clamp, damp } from '../core/math';
import type { FightEvent, FightState } from '../sim/fight/api';

/** 一段变速：放到 k，停 hold 秒，再用 back 秒回到 1；over 是弹过头多少（1.15 = 先快一截再落回来） */
interface Beat { k: number; hold: number; back: number; over: number; t: number; pri: number }
export class Feel {
  private b: Beat | null = null; private gap = 0; private air = 0; private airT = 99; private flown = false; private stopped = 99;
  /** 眼下的时间倍率（真实秒 → 给模拟的秒） */ k = 1;
  /** 镜头冲击 0..1：往目标推一把再弹回 */ punch = 0; /** 横向一晃，正负随招式方向 */ jolt = 0;
  /** 减弱动态：慢镜头留着，镜头冲击不要 */ calm = false;
  reset() { this.b = this.after = null; this.k = 1; this.punch = this.jolt = 0; this.gap = 0; this.air = 0; this.airT = 99; this.flown = false; this.stopped = 99; }
  private set(pri: number, k: number, hold: number, back: number, over = 1) { if (this.b && this.b.pri > pri && this.b.t < this.b.hold) return; this.after = null; this.b = { k, hold, back, over, t: 0, pri }; }
  /** 顿帧要有间隔：连着挨打时一卡一卡的比没有还糟 */
  private stop(sec: number, pri = 1) { if (this.gap > 0) return; this.gap = 0.28; this.set(pri, 0.03, sec, 0.05); }
  private hit(p: number, j = 0) { if (this.calm) return; this.punch = Math.max(this.punch, p); if (j) this.jolt = clamp(j, -1, 1) * p; }

  events(ev: readonly FightEvent[], s: FightState) {
    const boss = s.fish.inst.tier >= 9;
    for (const e of ev) switch (e.k) {
      // 判定窗口还开着的时候（多拍的 beat）绝不停：停一下，后面的拍子就和耳朵听到的对不上了
      case 'counter': if (e.grade === 'perfect') { this.stop(0.085, 2); this.hit(0.55, -(s.rod.lean[0] || 0.4)); } else if (e.grade === 'good') { this.stop(0.045); this.hit(0.25); } else this.hit(0.18, 0.5); break;
      case 'strike': if (e.hit && !s.move) { this.stop(0.03 + 0.03 * clamp(e.power)); this.hit(0.2 + 0.15 * clamp(e.power)); } break;
      case 'bite': if (e.state === 'hooked' || e.state === 'perfect') { this.stop(e.state === 'perfect' ? 0.11 : 0.07, 2); this.hit(e.state === 'perfect' ? 0.7 : 0.45); } break;
      case 'break': this.gap = 0.6; this.set(5, 0.06, 0.13, 0, 1); this.hit(1); this.after = { k: 0.26, hold: boss ? 0.55 : 0.36, back: 0.32, over: 1.22, t: 0, pri: 4 }; break;
      case 'crash': this.hit(0.6, 0.8); break;
      case 'landed': this.set(6, 0.02, e.perfect ? 0.5 : 0.34, 0.3); this.hit(e.perfect ? 0.8 : 0.5); break;
      case 'giant': if (e.what === 'part' || e.what === 'phase') { this.set(4, 0.08, 0.12, 0.3); this.hit(0.8); } break;
      case 'end': if (e.outcome === 'snapped') { this.set(6, 0.05, 0.16, 0.4); this.hit(0.9, 0.6); } break;
      default: break;
    }
  }
  private after: Beat | null = null;
  /** 每帧叫一次，返回这一帧的倍率。live 为假（开着面板、倒数中）时一切按兵不动 */
  tick(rdt: number, s: FightState, live: boolean): number {
    this.gap -= rdt; this.punch *= Math.exp(-rdt * 9); this.jolt *= Math.exp(-rdt * 7); if (this.punch < 0.004) this.punch = 0; if (!live) return 1;
    this.leap(rdt, s); const b = this.b; if (!b) { this.k = 1; return 1; } b.t += rdt;
    if (b.t < b.hold) this.k = b.k; else { const u = b.back > 0 ? (b.t - b.hold) / b.back : 1; if (u >= 1) { this.b = this.after; this.after = null; this.k = this.b?.k ?? 1; } else { const e = u * u * (3 - 2 * u); this.k = b.k + (1 - b.k) * e + (b.over - 1) * Math.sin(Math.PI * u) * u * 2; } }
    return this.k;
  }
  /** 跃到半空那一下放慢，落水前弹回。一条鱼每隔几秒才给一次，小跳不给；躬竿的判定在同一套时间里走，放慢只会更从容 */
  private leap(rdt: number, s: FightState) {
    const f = s.fish, up = f.y > 0.25 && s.phase === 'fight'; this.airT += rdt; if (!up) { this.flown = false; this.air = damp(this.air, 0, 8, rdt); return; } if (this.flown) return;
    if (f.vy > 2.2 || this.airT < 7 || f.y < 0.5 + f.inst.len * 0.18) return; // 等它升到快顶上才放慢，起跳那一蹿要快
    this.flown = true; this.airT = 0; this.set(3, 0.34, 0.3 + Math.min(0.35, f.inst.len * 0.05), 0.28, 1.1); this.hit(0.3);
  }
}
