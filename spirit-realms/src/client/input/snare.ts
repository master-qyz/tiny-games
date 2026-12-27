/**
 * 一键收服的判断：盯上哪一只、用哪张契符、按钮该不该露面。
 * 只认数字，不碰画面、网络与界面，便于单测；取数与投掷见 catcher.ts，按钮见 ui/hud/snare.tsx。
 */
export const SNARE = {
  /** 露面的距离，比服务端射程（THROW.range 24）少两步：你跑它也跑，消息在路上时它可能刚好迈出射程 */ range: 22, /** 已经为它亮着的，要再退出一步半才收：它在射程边上来回跑时按钮不忽闪 */ rangeOff: 23.5,
  /** 露面：剩余血量不高于六成，或成功率已过四成（沉睡、符好的时候不必打那么残）。常见灵兽（基础 0.3、结契符）打到六成血时约三成把握，再打就往上走；成功率这条线若放到两成五，拿着灵契符打第一下（剩九成血）就会弹，等于催人浪费好符 */ hp: 0.6, odds: 0.4,
  /** 收起要退得更远：血量回到七成且成功率跌破三成。伤害、回血、转身在界线上来回时按钮不会忽闪 */ hpOff: 0.7, oddsOff: 0.3,
  /** 几乎满血的不主动提示：路过的小动物、还没开打的都不算 */ full: 0.98,
  /** 换目标至少隔这么久，免得手指落下的一瞬间换了人 */ dwell: 0.6,
  /** 目标被树石挡住后再留一会儿，绕柱子打的时候按钮不闪 */ grace: 0.7,
  /** 「刚被我打过」算多久（秒） */ fresh: 8,
  /** 成功率过半就算够用：先用最便宜的一张 */ enough: 0.5,
  /** 按住多久才算「手动瞄准」，更短的都是一键投出（毫秒） */ tap: 220,
  /** 瞄准画面至少亮了这么久才算真在瞄准：卡顿时轻点也可能超过上面那条线，玩家没看到抛物线就仍按一键处理（毫秒） */ look: 80,
  /** 出手后自己的普攻歇这么久（毫秒），免得还按着攻击键把它打死 */ truce: 600,
} as const;

/** 眼前的一只可结契灵兽。hp=剩余血量比例；ago=距我（或我的随从）上次打中它的秒数 */
export interface Prey { id: number; hp: number; dist: number; odds: number; /** 界主臣服窗口 */ boss?: boolean; /** 已锁定 */ locked?: boolean; /** 准星正指着 */ aimed?: boolean; ago?: number }
export interface Charm { id: string; bonus: number; n: number }

/** 优先级：锁定 > 准星 > 臣服的界主 > 刚被我打过的 > 射程内其余 */
export const tier = (p: Prey) => p.locked ? 0 : p.aimed ? 1 : p.boss ? 2 : (p.ago ?? 1e9) < SNARE.fresh ? 3 : 4;
/** 该不该提示。kept=按钮已经为它亮着（用更宽的界线）；没打过也没瞄着的，只认残血 */
export function worth(p: Prey, kept = false): boolean {
  if (p.boss) return true; if (p.hp > SNARE.full) return false; const weak = p.hp <= (kept ? SNARE.hpOff : SNARE.hp); return weak || (tier(p) < 4 && p.odds >= (kept ? SNARE.oddsOff : SNARE.odds));
}
const score = (p: Prey) => tier(p) * 10 + p.hp + Math.min(p.ago ?? 0, SNARE.fresh) * 0.04 * +(tier(p) === 3) + p.dist * 0.004;

/** 选目标，带记忆：换人有停顿、被挡有宽限。seen=此刻看得见（只在需要时才问，射线较贵） */
export class Chooser {
  cur = 0; private since = -1e9; private seenAt = -1e9;
  reset() { this.cur = 0; }
  next(now: number, list: Prey[], seen: (id: number) => boolean): Prey | null {
    let c = list.find(p => p.id === this.cur && worth(p, true)); if (c) { if (seen(c.id)) this.seenAt = now; else if (now - this.seenAt > SNARE.grace) c = undefined; }
    const l = list.filter(p => p.id !== c?.id && worth(p)).sort((a, b) => score(a) - score(b));
    for (const p of l) {
      if (c) { const a = tier(p), b = tier(c), up = a < b || (a === b && p.hp < c.hp - 0.12); if (!up || (a > 0 && now - this.since < SNARE.dwell)) break; }   // 锁定是明确的意思，立刻换；其余要等停顿过去
      if (!seen(p.id)) continue; c = p; this.cur = p.id; this.since = this.seenAt = now; break;
    }
    if (!c) this.cur = 0; return c ?? null;
  }
}
/** 选契符：够用的里面最便宜的；都不够就用最好的（好不了多少的话仍用便宜的）。keep=上一次选的，界线上不来回换 */
export function pickCharm<T extends Charm>(l: T[], odds: (c: T) => number, keep?: string | null): T | null {
  const s = l.filter(c => c.n > 0).sort((a, b) => a.bonus - b.bonus); if (!s.length) return null; const o = s.map(odds), i = s.findIndex((c, k) => o[k] >= SNARE.enough - (c.id === keep ? 0.05 : 0)); if (i >= 0) return s[i];
  const top = Math.max(...o); return s[o.findIndex(v => v >= top - 0.02)];
}
/** 背包里的契符，同名合并 */
export function charmsIn(bag: ({ id: string; n: number } | null)[], bonus: (id: string) => number | undefined): Charm[] {
  const m = new Map<string, Charm>(); for (const s of bag) { if (!s) continue; const b = bonus(s.id); if (b === undefined) continue; const c = m.get(s.id); if (c) c.n += s.n; else m.set(s.id, { id: s.id, bonus: b, n: s.n }); } return [...m.values()];
}
/** 成功率分三档，配色与说法由界面定 */
export const grade = (odds: number): 'hi' | 'mid' | 'lo' => odds >= 0.55 ? 'hi' : odds >= 0.25 ? 'mid' : 'lo';
