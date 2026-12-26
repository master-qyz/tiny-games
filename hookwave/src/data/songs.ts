// 琴曲。五音 0 宫（收）1 商（放）2 角（倾）3 徵（顿）4 羽（静），尾部匹配，末音必为徵或羽。
// 渔歌人人会奏；其余随知音谱的点数解锁，最后四首长曲来自两部琴谱被动。
import type { FightCtx, Note, SongDef } from '../sim/fight/api';
import { add, broken, lvOf, num, plv } from './schools/_kit';

/** 每场的奏曲记录：同曲重奏的疲劳、上一曲。以状态对象为键，战斗结束随之回收 */
interface Rec { at: Record<string, number>; last: string[]; mute: number }
const REC = new WeakMap<object, Rec>();
export const rec = (c: FightCtx): Rec => { let r = REC.get(c.s); if (!r) REC.set(c.s, (r = { at: {}, last: [], mute: 0 })); return r; };
export const FATIGUE = 8;
export const FANYIN = [1.3, 1.45, 1.55, 1.3];
/** 曲的威力：谱上的点数、指法、泛音、余韵都算在这里 */
export function amp(c: FightCtx): number {
  let k = 1 + 0.004 * (c.loadout.schools.remix ?? 0) + [0, 0.07, 0.13][plv(c, 'zy.zhifa')]!;
  if (c.buffStacks('zy.fanyin') || c.buffStacks('zy.fanyin2')) k *= FANYIN[(lvOf(c, 'zy.fanyin') || 2) - 1]!;
  return k;
}
/** 不计疲劳地再奏一遍（余音、心法、共鸣用） */
export function echo(c: FightCtx, id: string, power: number) { rec(c).mute = 1; c.song(id, power); rec(c).mute = 0; }
export const lastSong = (c: FightCtx, back = 0) => rec(c).last[rec(c).last.length - 1 - back];

const hurt = (c: FightCtx, d: number, id: string) => c.damage(d, 'song.' + id, { tags: ['remix', 'song'], crit: 'roll' });
const pos = (c: FightCtx, d: number, id: string) => { if (!broken(c)) c.posture(d, 'song.' + id); };
const song = (id: string, name: string, seq: Note[], desc: (k: number) => string, go: (c: FightCtx, p: number) => void, fx = 'sound.ring'): SongDef => ({
  id, name, seq, desc: (lv) => desc(Math.max(0.1, lv)),
  play(c, power) {
    const r = rec(c); let f = 1;
    if (!r.mute) { const gap = FATIGUE - [0, 2, 3.5][plv(c, 'zy.quburikou')]!; f = c.buffStacks('zy.dingxian') ? 1 : Math.min(1, Math.max(0.25, (c.s.t - (r.at[id] ?? -99)) / gap)); r.at[id] = c.s.t; if (r.last[r.last.length - 1] !== id) { r.last.push(id); if (r.last.length > 4) r.last.shift(); } }
    const p = power * f * amp(c); go(c, p); c.fx(fx, Math.min(2, 0.5 + p * 0.5));
  },
});
const x = (a: number, k: number) => num(a * k);

export const SONGS: SongDef[] = [
  song('hum', '渔歌', [0, 1, 3], (k) => `收、放、顿。人人会哼的调子，伤 ${x(0.65, k)}。`, (c, p) => { hurt(c, 0.65 * p, 'hum'); }),
  song('sandbar', '平沙落雁', [4, 2, 3], (k) => `静、倾、顿。雁落平沙，伤架势 ${x(8, k)}。`, (c, p) => { if (broken(c)) hurt(c, 0.9 * p, 'sandbar'); else pos(c, 8 * p, 'sandbar'); }),
  song('rainyday', '潇湘水云', [1, 1, 4], (k) => `长放之后静下来。云水苍茫，弦韧 +${x(5, k)}。`, (c, p) => { c.heal(5 * p); }, 'water.rain'),
  song('deepbreath', '幽兰', [4, 4, 4], (k) => `一动不动。空谷里没人听，也照样香：解开身上的负面，劲 +${x(12, k)}。`, (c, p) => { for (const b of [...c.s.buffs]) if (b.bad) c.unbuff(b.id); c.jin(12 * p); }, 'wood.ring'),
  song('riptide', '流水', [1, 0, 1, 3], (k) => `放、收、放、顿。洋洋乎若江河，拉近 ${x(10, k)} 米，缚 1 层，顺手伤 ${x(0.4, k)}。`, (c, p) => { c.pull(10 * p); c.status('snare', 1); hurt(c, 0.4 * p, 'riptide'); }, 'water.beam'),
  song('snowfall', '梅花三弄', [2, 4, 2, 4], (k) => `倾、静，反复。一弄叫月，二弄穿云：寒 ${x(4, k)} 层，伤 ${x(0.5, k)}。`, (c, p) => { c.status('chill', Math.max(1, Math.round(4 * p))); hurt(c, 0.5 * p, 'snowfall'); }, 'ice.rain'),
  song('partyfoul', '酒狂', [2, 3, 2, 3], (k) => `倾、顿，反复。步子越乱越对：醉 ${x(3, k)} 层，伤 ${x(0.6, k)}。`, (c, p) => { c.status('drunk', Math.max(1, Math.round(3 * p))); hurt(c, 0.6 * p, 'partyfoul'); }, 'ink.burst'),
  song('divebomb', '雁落', [0, 2, 4, 3], (k) => `收、倾、静、顿。一箭落双雁，伤架势 ${x(13, k)}。`, (c, p) => { if (broken(c)) hurt(c, 1.6 * p, 'divebomb'); else pos(c, 13 * p, 'divebomb'); }, 'sound.beam'),
  song('headbanger', '广陵散', [3, 3, 0, 3], (k) => `顿、顿、收、顿。聂政刺韩，伤 ${x(1.8, k)}，自己的弦也去 6。`, (c, p) => { c.hurt(6, 'cost', ['remix']); hurt(c, 1.8 * p, 'headbanger'); }, 'blood.beam'),
  song('lastcall', '阳关三叠', [0, 1, 2, 3, 4], (k) => `五音各一遍。劝君更尽一杯酒：伤 ${x(2.2, k)}、弦韧 +${x(5, k)}、劲 +${x(14, k)}。`, (c, p) => { hurt(c, 2.2 * p, 'lastcall'); c.heal(5 * p); c.jin(14 * p); }, 'gold.ring'),
  // 以下四首更长，来自两部琴谱
  song('callresponse', '渔樵问答', [0, 2, 0, 2, 4], (k) => `一收一倾，一问一答，最后都不说话。伤 ${x(1.6, k)}、架势 ${x(6, k)}，标记 3 层；它被问住了，6 秒内你的窗口宽两成。`, (c, p) => { hurt(c, 1.6 * p, 'callresponse'); pos(c, 6 * p, 'callresponse'); c.status('mark', 3); c.buff('song.callresponse', '渔樵问答', 6, { mods: { window: { mul: 1.2 } } }); }, 'wood.burst'),
  song('seagulls', '鸥鹭忘机', [1, 4, 1, 4, 4], (k) => `放一放，停一停。它忘了自己在被钓：当下的招作罢，缚 3 层、醉 2 层，弦韧 +${x(6, k)}，伤 ${x(1.2, k)}。`, (c, p) => { if (c.s.move && c.s.move.phase !== 'end') c.interrupt('cancel'); c.status('snare', 3); c.status('drunk', 2); c.heal(6 * p); hurt(c, 1.2 * p, 'seagulls'); }, 'wind.ring'),
  song('longroad', '胡笳十八拍', [2, 1, 2, 1, 3, 3], (k) => `倾、放、倾、放、顿、顿。十八拍里每拍伤 ${x(0.16, k)}，六秒弹完，合计 ${x(2.9, k)}。`, (c, p) => { for (let i = 0; i < 18; i++) c.after(i / 3, (q) => { hurt(q, 0.16 * p, 'longroad'); if (i % 6 === 5) pos(q, 3 * p, 'longroad'); }); }, 'blood.ring'),
  song('standingovation', '神人畅', [0, 1, 2, 1, 0, 3], (k) => `去五弦、回五弦，最后一顿落定。尧舜之乐，伤架势 ${x(24, k)}、伤 ${x(1.6, k)}，余韵攒满。`, (c, p) => { pos(c, 24 * p, 'standingovation'); hurt(c, (broken(c) ? 3.8 : 1.6) * p, 'standingovation'); if (c.loadout.schools.remix) add(c, 'yun', 5); }, 'gold.field'),
];
export const SONG_MAP: Map<string, SongDef> = new Map(SONGS.map((s) => [s.id, s]));
/** 投入知音的点数 → 会的曲；book 为两部琴谱被动的等级 */
const STEPS: [number, string[]][] = [[0, ['hum']], [1, ['sandbar', 'rainyday', 'deepbreath']], [4, ['riptide', 'snowfall']], [7, ['partyfoul', 'divebomb']], [10, ['headbanger', 'lastcall']]];
export const songsFor = (pts: number, book1 = 0, book2 = 0): SongDef[] => [...STEPS.filter(([n]) => pts >= n).flatMap(([, l]) => l), ...['callresponse', 'seagulls'].slice(0, book1), ...['longroad', 'standingovation'].slice(0, book2)].map((id) => SONG_MAP.get(id)!);
