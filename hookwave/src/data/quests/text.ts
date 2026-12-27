// 对白的简写与播放小工具（纯逻辑）。
import { T } from '../../i18n';
import type { Line, NpcDef, QuestDef } from './types';
/** 简写：'谁|话'、'谁:心情|话'、'|旁白'。对象原样通过 */
export const L = (...a: (string | Line)[]): Line[] => a.map((s) => {
  if (typeof s !== 'string') return s;
  const i = s.indexOf('|'), [who, mood] = s.slice(0, i).split(':'), o: Line = { text: s.slice(i + 1) };
  if (who) o.who = who; if (mood) o.mood = mood as Line['mood']; return o;
});
/** 带条件：when('flag', '谁|话') */
export const when = (cond: string, s: string, next?: number): Line => ({ ...L(s)[0]!, if: cond, ...(next === undefined ? {} : { next }) });
/** 带跳转 */
export const jump = (s: string, next: number): Line => ({ ...L(s)[0]!, next });
/** 带选项：ask('谁|话', ['选项', to, flag], …) */
export const ask = (s: string, ...c: [text: string, to?: number, flag?: string][]): Line => ({ ...L(s)[0]!, choices: c.map(([text, to, flag]) => ({ text, ...(to === undefined ? {} : { to }), ...(flag ? { flag } : {}) })) });
export type Flags = Readonly<Record<string, number>>;
export const flagOk = (cond: string | undefined, f: Flags) => !cond || cond.split(' ').every((c) => (c[0] === '!' ? !f[c.slice(1)] : !!f[c]));
/** 接下来该说哪一句；没有了返回 -1。from 从 0 起，choice 为上一句选了第几项 */
export function nextLine(lines: Line[], from: number, f: Flags): number { let i = from; while (i >= 0 && i < lines.length && !flagOk(lines[i]!.if, f)) i++; return i >= 0 && i < lines.length ? i : -1; }
export function afterLine(lines: Line[], i: number, choice?: number): number { const l = lines[i]!, c = choice === undefined ? undefined : l.choices?.[choice]; return c?.to ?? l.next ?? i + 1; }
/**
 * 播一段对白。show 收到一批连续的句子（只有最后一句可能带选项），返回选了第几项；set 用来置旗标。
 * 主循环用法：await playLines(q.intro, save.flags, (b) => ui.dialog(b), (id, v) => progress.run({ c: 'flag', id, v }))
 */
export async function playLines(lines: Line[] | undefined, f: Flags, show: (batch: { who?: string; text: string; mood?: string; choices?: string[] }[]) => Promise<number>, set: (id: string, v: number) => void): Promise<void> {
  if (!lines) return;
  const live: Record<string, number> = { ...f }; let i = nextLine(lines, 0, live), buf: Line[] = [], guard = 0;
  while (i >= 0 && guard++ < 200) {
    const l = lines[i]!; buf.push(l);
    if (l.choices) {
      const k = await show(buf.map((x) => ({ who: x.who, text: x.text, mood: x.mood, choices: x.choices?.map((c) => c.text) }))); buf = [];
      const fl = l.choices[k]?.flag; if (fl) { const [id, v] = fl.split('='); live[id!] = v ? +v : 1; set(id!, live[id!]!); }
      i = nextLine(lines, afterLine(lines, i, k), live);
    } else i = nextLine(lines, afterLine(lines, i), live);
  }
  if (buf.length) await show(buf.map((x) => ({ who: x.who, text: x.text, mood: x.mood })));
}
/** 家岛（Backbeat）在三片海里是同一座岛 */
const HOME = new Set(['home', 'home_n', 'home_s']);
export const sameHarbor = (a: string | null | undefined, b: string | null | undefined) => a === b || (!!a && !!b && HOME.has(a) && HOME.has(b));
/** 家岛此刻在哪片海：先在 Sunny Cay，第八章现身 the Hush，第九章起浮在 Skysea */
export const homeAt = (f: Flags): { region: NpcDef['home']['region']; harbor: string } => (f.ch9 ? { region: 'skysea', harbor: 'home_s' } : f.home_north ? { region: 'hush', harbor: 'home_n' } : { region: 'sunny', harbor: 'home' });
export const npcAt = (n: NpcDef, f: Flags): { region: NpcDef['home']['region']; harbor: string } | null => {
  let at: { region: NpcDef['home']['region']; harbor: string } | null = n.voice ? null : n.home;
  for (const m of n.moves ?? []) if (flagOk(m.flag, f)) at = m.gone ? null : { region: m.region ?? n.home.region, harbor: m.harbor ?? n.home.harbor };
  return at && HOME.has(at.harbor) ? homeAt(f) : at;
};
/** 哪座港口都找不到他时，去向怎么说；在的人返回 null */
export const awayText = (n: NpcDef, f: Flags): string | null => { if (n.voice || npcAt(n, f)) return null; let s = ''; for (const m of n.moves ?? []) if (m.gone && m.say && flagOk(m.flag, f)) s = m.say; return s || T`${n.name} isn't in any harbor right now. Try again later.`; };
/** 任务此刻该按哪一版办：later 的旗标立起后换成事后版 */
const late = new WeakMap<QuestDef, QuestDef>();
export const defNow = (d: QuestDef, f: Flags): QuestDef => {
  const l = d.later; if (!l || !flagOk(l.flag, f)) return d; let o = late.get(d);
  if (!o) late.set(d, (o = { ...d, ...(l.giver ? { giver: l.giver } : {}), ...(l.intro ? { intro: l.intro } : {}), steps: d.steps.map((s, i) => l.steps?.[i] ?? s) })); return o;
};
/** 当前可说的闲话：常驻的加上满足条件的最后一组 */
export const idleOf = (n: NpcDef, chapter: number, f: Flags): string[] => {
  let last: string[] | null = null;
  for (const g of n.idleBy ?? []) if ((g.chapter === undefined || chapter >= g.chapter) && flagOk(g.flag, f)) last = g.lines;
  return last ? [...last, ...n.idle] : n.idle;
};
