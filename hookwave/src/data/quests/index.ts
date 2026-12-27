// 任务总表。次序即任务簿的默认排序：主线在前，支线按章。
import type { ChapterDef, QuestDef } from './types';
import { CH1 } from './ch1'; import { CH2 } from './ch2'; import { CH3 } from './ch3'; import { CH4 } from './ch4'; import { CH5 } from './ch5'; import { CH6 } from './ch6'; import { CH7 } from './ch7'; import { CH8 } from './ch8'; import { CH9 } from './ch9';
import { SIDE1 } from './side1'; import { SIDE2 } from './side2'; import { SIDE3 } from './side3'; import { SIDE4 } from './side4'; import { SIDE5 } from './side5'; import { SIDE6 } from './side6'; import { SIDE7 } from './side7'; import { SIDE8 } from './side8'; import { SIDE9 } from './side9';
import { SIDE10 } from './side10'; import { SIDE11 } from './side11'; import { SIDE12 } from './side12';
import { weave } from './more';
export const MAIN: QuestDef[] = [...CH1, ...CH2, ...CH3, ...CH4, ...CH5, ...CH6, ...CH7, ...CH8, ...CH9].map(weave);
export const SIDE: QuestDef[] = [...SIDE1, ...SIDE2, ...SIDE3, ...SIDE4, ...SIDE5, ...SIDE6, ...SIDE7, ...SIDE8, ...SIDE9, ...SIDE10, ...SIDE11, ...SIDE12];
export const QUESTS: QuestDef[] = [...MAIN, ...SIDE];
export const QUEST_MAP: Map<string, QuestDef> = new Map(QUESTS.map((q) => [q.id, q]));
/** 章名：每章第一个任务出现时出字（ui.banner kind='chapter'）。名字里不带章号，章号由界面用 T`Chapter ${n}` 写 */
export const CHAPTERS: ChapterDef[] = [
  { n: 1, region: 'sunny', name: 'Half a String', sub: 'Sunny Cay', verse: 'It eats boats. It has eaten eleven.' },
  { n: 2, region: 'stacks', name: 'The Island That Moves', sub: 'The Stacks', verse: 'The front door faces west today.' },
  { n: 3, region: 'ember', name: 'Hold Your Breath', sub: 'Ember Coast', verse: 'Every oven in town runs on one mountain.' },
  { n: 4, region: 'rustwater', name: 'Anyone There?', sub: 'Rustwater', verse: 'Long, long, short.' },
  { n: 5, region: 'voltage', name: 'The Storm That Stayed', sub: 'Voltage Bay', verse: 'Twelve years is a lot of rain.' },
  { n: 6, region: 'neon', name: 'Borrowed Moon', sub: 'Neon Gulf', verse: 'Somebody is holding the moon in their mouth.' },
  { n: 7, region: 'aurora', name: "The Island That Isn't There", sub: 'Aurora Shelf', verse: 'There is a circle on the chart, and nothing in it.' },
  { n: 8, region: 'hush', name: 'Under Our Feet', sub: 'The Hush', verse: 'Turn around.' },
  { n: 9, region: 'skysea', name: 'South', sub: 'Skysea', verse: 'Nobody is holding on to anything.' },
];
/** 当前章：ch2…ch9 旗标由各章末任务置起 */
export const chapterOf = (flags: Readonly<Record<string, number>>): number => { let n = 1; for (let i = 2; i <= 9; i++) if (flags['ch' + i]) n = i; return n; };
export { FINDS } from './finds'; export * from './text'; export * from './goals'; export type * from './types';
