// 搏斗里那几句提醒的词，和「这会儿该提醒哪一句」。它自己不开口：分镜机每帧问一回，想说就说，不想说就当没听见。纯逻辑，能在 node 里跑。
// 每句隔一阵才给第二回；事情没撑过一小会儿不算，免得他手上已经在改了，话还追着说。
import type { SeaState } from './api';

/** 照看见的说，不讲道理。key 是大键上那只拇指该怎么比划 */
export const WORD = {
  tight: { t: '红了，松一下', key: 'up' }, loose: { t: '线松了，按住收线', key: 'down' }, rest: { t: '它歇气了，按住收线', key: 'down' }, gold: { t: '没劲了，按一下提', key: 'down' }, gold2: { t: '没劲了，松开再按一下', key: 'up' },
  dip: { t: '漂沉了，按一下', key: 'down' }, let: { t: '到了，松手', key: 'up' }, pull: { t: '往外拉，收得更快', key: 'out' },
} as const;
export type Word = keyof typeof WORD;
/** 撑过几秒才算；同一句隔几秒 */
const WAIT: Record<Word, number> = { tight: 0.5, loose: 0.7, rest: 0.9, gold: 1.6, gold2: 1.2, dip: 0.25, let: 1, pull: 4 }, GAP: Record<Word, number> = { tight: 7, loose: 8, rest: 12, gold: 6, gold2: 6, dip: 8, let: 9, pull: 40 };
/** 先说要紧的 */ const ORDER = Object.keys(WORD) as Word[];

export class Hints {
  private on: Partial<Record<Word, number>> = {}; private last: Partial<Record<Word, number>> = {}; private t = 0;
  /** 每帧问一回：该提醒哪一句，没有就是空的。reel 手上正按着没有，pull 往外拉了几成；skip 是这会儿不许提醒的（还没教到的） */
  ask(s: SeaState, rdt: number, reel: boolean, pull = 0, skip: readonly Word[] = []): Word | '' {
    this.t += rdt; const g = s.tug, f = s.rope.tail === 'fish' ? s.hooked : null, calm = !!f && f.mood === 'hooked' && !f.surge && !g.gold;
    const now: Record<Word, boolean> = { tight: !!f && g.red && reel, loose: !!f && g.lax && !reel, rest: calm && !reel, gold: !!f && g.gold && !reel, gold2: !!f && g.gold && reel, dip: s.float.sunk && !reel, let: s.cast.phase === 'charge' && s.cast.k > 0.98, pull: calm && reel && pull < 0.2 };
    let say: Word | '' = ''; for (const w of ORDER) { this.on[w] = now[w] ? (this.on[w] ?? 0) + rdt : 0; if (!say && now[w] && this.on[w]! > WAIT[w] && this.t - (this.last[w] ?? -99) > GAP[w] && !skip.includes(w)) say = w; }
    if (say) this.last[say] = this.t; return say;
  }
  reset() { this.on = {}; this.last = {}; }
}
