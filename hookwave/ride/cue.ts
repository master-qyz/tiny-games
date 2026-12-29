// 此刻该干什么。全部提示只有这一个出处：上头的大字、两侧的箭头、大键上的字、教学、测试都照它来，绝不会各说各的。
// 规矩只有三条：亮了箭头就往那边推；别的时候按住；鱼一闪光就松手。
import type { ActId, RideInput, RideState } from './api';
import { FISH } from './spec';

/** keep：这会儿什么都不用做 */
export type Verb = 'tap' | 'hold' | 'release' | 'left' | 'right' | 'keep';
export type CueId = 'seek' | 'cast' | 'bite' | 'pull' | 'ready' | 'whip' | 'again' | 'charge' | 'toss' | 'catch' | 'still' | 'rest' | Exclude<ActId, 'swim' | 'leap'> | 'ram';
export interface Cue {
  id: CueId; verb: Verb; /** 出了什么事 */ why: string; /** 该做什么 */ say: string; /** 要推的方向，-1 左 1 右，0 不用推 */ dir: -1 | 0 | 1; /** 大键此刻该不该按着，null 是无所谓 */ hold: boolean | null;
  /** 正在照做 */ ok: boolean; /** 做到几成 0..1；要松手的，是离那一刻还有多近 */ k: number;
}
const LR = (d: number) => (d < 0 ? '左' : '右');
export const cue0 = (): Cue => ({ id: 'rest', verb: 'keep', why: '', say: '', dir: 0, hold: null, ok: true, k: 0 });
export function cue(s: RideState, inp: RideInput, o: Cue = cue0()): Cue {
  const w = s.want, f = s.fish, a = s.air, on = inp.hold, set = (id: CueId, verb: Verb, why: string, say: string, k = 0) => { o.id = id; o.verb = verb; o.why = why; o.say = say; o.k = k; o.dir = verb === 'left' ? -1 : verb === 'right' ? 1 : 0; o.hold = verb === 'release' ? false : s.phase === 'hook' || s.phase === 'fight' || s.phase === 'dizzy' ? true : verb === 'tap' ? true : null; o.ok = o.dir ? inp.steer * o.dir > 0.5 && (on || !o.hold) : verb === 'hold' ? on : verb === 'keep'; return o; };
  // 要推的：小字只说出了什么事、顺着还是反着，左右两个字只在大字里出现一次，免得「往左冲」「往右推」挤在一起看花眼；拉着鱼时右手也得按着，两只手一起说。推对了小字就夸，推反了就直说
  const push = (id: CueId, why: string, d: number, good: string, k = 0) => { const q = inp.steer * d, fight = s.phase === 'fight'; return set(id, d < 0 ? 'left' : 'right', q > 0.5 ? (on || !fight ? good : '右手也要按住！') : q < -0.35 && id !== 'seek' ? '推反了！' : why, `${fight ? '按住，' : ''}往${LR(d)}推`, k); };
  switch (s.phase) {
    case 'cruise': if (s.calm > 0) return s.calm0 - s.calm < 3.4 ? set('rest', 'keep', '海静下来了', '随便开，压浪会飞') : set('rest', 'keep', '', ''); return s.cast.lock >= 0 ? set('cast', 'tap', `${FISH[s.shades[s.cast.lock]!.id].name}！`, '按一下，甩竿') : w.steer ? push('seek', '那边有鱼影', w.steer, '对！开过去') : set('seek', 'keep', '鱼影就在前头', '直着开过去');
    case 'cast': return set('rest', 'keep', '线甩出去了', '等它咬钩', s.cast.fly);
    case 'hook': return set('bite', 'hold', f ? `${FISH[f.id].name}！${FISH[f.id].say}` : '咬钩了！', '按住，拉它');
    case 'dizzy': return w.whip ? set('toss', 'release', '满了！', on ? '松手！' : '按一下！', 1) : set('charge', 'hold', '它没劲了！', '按住，攒劲', s.charge);
    case 'air': if (!a || a.over) return set('rest', 'keep', '大家伙飞起来了！', '不用按，看着就好'); if (a.steal?.go || a.steal?.sure) return set('rest', 'keep', '大鱼来抢了！', '不用按，等它咬钩'); return w.steer ? push('catch', a.steal ? '大鱼要抢！快去接' : '鱼上天了！去接住', w.steer, '对！去接住', a.t / a.dur) : set('still', 'keep', '对准了！', '别推了，等它落下来', a.t / a.dur);
    case 'fight': break;
    default: return set('rest', 'keep', s.phase === 'lost' ? '鱼跑了' : '', s.phase === 'lost' ? '再找一条' : '');
  }
  if (!f) return set('rest', 'keep', '', '');
  if (s.boat.stun > 0) return set('rest', 'keep', '船打转了', '不用按，马上回来');
  if (s.swing) return set('again', 'hold', '甩中了！', '再按住，接着拉');
  if (w.whip) return set('whip', 'release', '它飞起来了！', on ? '松手！' : '按一下！', f.flash);
  if (f.phase === 'win') return f.act === 'charge' && f.more ? set('pull', 'hold', '躲开了！', '按住，它还要来') : f.act === 'charge' && f.t < 0.12 * f.dur ? set('ready', 'hold', '躲开了！', '按住，准备松手') : f.t < 0.5 * f.dur ? set('ready', 'hold', '拽起来了！', '按住，准备松手') : set('pull', 'hold', '它还在闹', '按住，拉它');
  switch (f.act) {
    case 'cut': return push('cut', '它横着冲！反着拽', w.steer || -f.side, '对！拽住它', f.k);
    case 'run': return push('run', '它跑了！跟上去', w.steer || f.side, '对！追上它', f.k);
    case 'charge': return push('ram', f.nth > 1 ? (f.more ? '又冲来了！快躲' : '最后一下！快躲') : '它要撞船！快躲', w.steer || -f.side, '对！躲开它', f.phase === 'go' ? f.t / f.dur : 0);
    case 'dive': return set('dive', 'hold', '它往下钻！', '按住别松', f.k);
    case 'leap': return f.phase === 'go' && f.t > 0.7 * f.dur ? set('pull', 'hold', '它落下来了', '按住，接着拉') : set('ready', 'hold', f.nth > 1 ? (f.more ? '又要跳了！' : '再跳一下！') : '它要跳了！', '按住，准备松手', f.phase === 'tell' ? 0.4 * f.t / f.dur : 0.6);
    default: return f.daze > 0 ? set('pull', 'hold', '它晕了！', '按住，使劲拉') : set('pull', 'hold', '它在拽', '按住，拉它');
  }
}
