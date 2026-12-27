// Riff。五个动作 0 收 1 放 2 倾 3 顿 4 静当音弹，尾部匹配，末音必为顿或静。
// Hum 人人会；其余随 Remix 的点数解锁，最后四首长的来自两个被动（B-Sides、Hidden Tracks）。说明末尾那串图标就是指法，要与 seq 对得上。
import type { FightCtx, Note, SongDef } from '../sim/fight/api';
import { T, t } from '../i18n';
import { add, broken, lvOf, plv } from './schools/_kit';

/** 每场的奏曲记录：同曲重奏的疲劳、上一曲。以状态对象为键，战斗结束随之回收 */
interface Rec { at: Record<string, number>; last: string[]; mute: number }
const REC = new WeakMap<object, Rec>();
export const rec = (c: FightCtx): Rec => { let r = REC.get(c.s); if (!r) REC.set(c.s, (r = { at: {}, last: [], mute: 0 })); return r; };
export const FATIGUE = 8;
export const FANYIN = [1.3, 1.45, 1.55, 1.3];
/** 曲的威力：投的点数、Blisters、Reverb 都算在这里 */
export function amp(c: FightCtx): number {
  let k = 1 + 0.004 * (c.loadout.schools.remix ?? 0) + [0, 0.07, 0.13][plv(c, 'zy.zhifa')]!;
  if (c.buffStacks('zy.fanyin') || c.buffStacks('zy.fanyin2')) k *= FANYIN[(lvOf(c, 'zy.fanyin') || 2) - 1]!;
  return k;
}
/** 不计疲劳地再奏一遍（Replay、心法、Mashup 用） */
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
const x = (a: number, k: number) => +(a * k).toFixed(2);

export const SONGS: SongDef[] = [
  song('hum', 'Hum', [0, 1, 3], (k) => T`${x(0.65, k)} damage. {reel} {give} {strike}`, (c, p) => { hurt(c, 0.65 * p, 'hum'); }),
  song('sandbar', 'Sandbar', [4, 2, 3], (k) => T`${x(8, k)} {guard} damage. {off} {lean} {strike}`, (c, p) => { if (broken(c)) hurt(c, 0.9 * p, 'sandbar'); else pos(c, 8 * p, 'sandbar'); }),
  song('rainyday', 'Rainy Day', [1, 1, 4], (k) => T`+${x(5, k)} {line}. {give} {give} {off}`, (c, p) => { c.heal(5 * p); }, 'water.rain'),
  song('deepbreath', 'Deep Breath', [4, 4, 4], (k) => T`+${x(12, k)} {hype}, and everything bad wears off. {off} {off} {off}`, (c, p) => { for (const b of [...c.s.buffs]) if (b.bad) c.unbuff(b.id); c.jin(12 * p); }, 'wood.ring'),
  song('riptide', 'Riptide', [1, 0, 1, 3], (k) => T`${x(10, k)} m closer, 1 Tangled, ${x(0.4, k)} damage. {give} {reel} {give} {strike}`, (c, p) => { c.pull(10 * p); c.status('snare', 1); hurt(c, 0.4 * p, 'riptide'); }, 'water.beam'),
  song('snowfall', 'Snowfall', [2, 4, 2, 4], (k) => T`${x(4, k)} Chill, ${x(0.5, k)} damage. {lean} {off} {lean} {off}`, (c, p) => { c.status('chill', Math.max(1, Math.round(4 * p))); hurt(c, 0.5 * p, 'snowfall'); }, 'ice.rain'),
  song('partyfoul', 'Party Foul', [2, 3, 2, 3], (k) => T`${x(3, k)} Dizzy, ${x(0.6, k)} damage. {lean} {strike} {lean} {strike}`, (c, p) => { c.status('drunk', Math.max(1, Math.round(3 * p))); hurt(c, 0.6 * p, 'partyfoul'); }, 'ink.burst'),
  song('divebomb', 'Dive Bomb', [0, 2, 4, 3], (k) => T`${x(13, k)} {guard} damage. {reel} {lean} {off} {strike}`, (c, p) => { if (broken(c)) hurt(c, 1.6 * p, 'divebomb'); else pos(c, 13 * p, 'divebomb'); }, 'sound.beam'),
  song('headbanger', 'Headbanger', [3, 3, 0, 3], (k) => T`${x(1.8, k)} damage, but it costs you 6 {line}. {strike} {strike} {reel} {strike}`, (c, p) => { c.hurt(6, 'cost', ['remix']); hurt(c, 1.8 * p, 'headbanger'); }, 'blood.beam'),
  song('lastcall', 'Last Call', [0, 1, 2, 3, 4], (k) => T`${x(2.2, k)} damage, +${x(5, k)} {line}, +${x(14, k)} {hype}. {reel} {give} {lean} {strike} {off}`, (c, p) => { hurt(c, 2.2 * p, 'lastcall'); c.heal(5 * p); c.jin(14 * p); }, 'gold.ring'),
  // 以下四首更长，来自两个被动
  song('callresponse', 'Call and Response', [0, 2, 0, 2, 4], (k) => T`${x(1.6, k)} damage, ${x(6, k)} {guard} damage, 3 Marked, 20% wider timing for 6s. {reel} {lean} {reel} {lean} {off}`, (c, p) => { hurt(c, 1.6 * p, 'callresponse'); pos(c, 6 * p, 'callresponse'); c.status('mark', 3); c.buff('song.callresponse', t('Call and Response'), 6, { mods: { window: { mul: 1.2 } } }); }, 'wood.burst'),
  song('seagulls', 'Seagulls', [1, 4, 1, 4, 4], (k) => T`Its move is off. 3 Tangled, 2 Dizzy, +${x(6, k)} {line}, ${x(1.2, k)} damage. {give} {off} {give} {off} {off}`, (c, p) => { if (c.s.move && c.s.move.phase !== 'end') c.interrupt('cancel'); c.status('snare', 3); c.status('drunk', 2); c.heal(6 * p); hurt(c, 1.2 * p, 'seagulls'); }, 'wind.ring'),
  song('longroad', 'Long Road', [2, 1, 2, 1, 3, 3], (k) => T`18 beats in 6s, ${x(0.16, k)} damage each, ${x(2.9, k)} in all. {lean} {give} {lean} {give} {strike} {strike}`, (c, p) => { for (let i = 0; i < 18; i++) c.after(i / 3, (q) => { hurt(q, 0.16 * p, 'longroad'); if (i % 6 === 5) pos(q, 3 * p, 'longroad'); }); }, 'blood.ring'),
  song('standingovation', 'Standing Ovation', [0, 1, 2, 1, 0, 3], (k) => T`${x(24, k)} {guard} damage, ${x(1.6, k)} damage, full Groove. {reel} {give} {lean} {give} {reel} {strike}`, (c, p) => { pos(c, 24 * p, 'standingovation'); hurt(c, (broken(c) ? 3.8 : 1.6) * p, 'standingovation'); if (c.loadout.schools.remix) add(c, 'yun', 5); }, 'gold.field'),
];
export const SONG_MAP: Map<string, SongDef> = new Map(SONGS.map((s) => [s.id, s]));
/** 投进 Remix 的点数 → 会的曲；book 为两个教曲被动的等级 */
const STEPS: [number, string[]][] = [[0, ['hum']], [1, ['sandbar', 'rainyday', 'deepbreath']], [4, ['riptide', 'snowfall']], [7, ['partyfoul', 'divebomb']], [10, ['headbanger', 'lastcall']]];
export const songsFor = (pts: number, book1 = 0, book2 = 0): SongDef[] => [...STEPS.filter(([n]) => pts >= n).flatMap(([, l]) => l), ...['callresponse', 'seagulls'].slice(0, book1), ...['longroad', 'standingovation'].slice(0, book2)].map((id) => SONG_MAP.get(id)!);
