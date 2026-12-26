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
/** 章名：每章第一个任务出现时出字（ui.banner kind='chapter'） */
export const CHAPTERS: ChapterDef[] = [
  { n: 1, region: 'qingluo', name: '第一章 半截弦', sub: '青螺湾', verse: '网漏吞舟之鱼' },
  { n: 2, region: 'qianyu', name: '第二章 会挪的岛', sub: '千屿', verse: '雾里看山，山也看你' },
  { n: 3, region: 'chijiao', name: '第三章 憋气的山', sub: '赤礁', verse: '众人之息以喉，此山之息以踵' },
  { n: 4, region: 'chenzhou', name: '第四章 那盏灯', sub: '沉舟海', verse: '长，长，短' },
  { n: 5, region: 'leize', name: '第五章 那场风暴', sub: '雷泽', verse: '越拉越紧，一松就开' },
  { n: 6, region: 'liuli', name: '第六章 借走的月亮', sub: '琉璃夜海', verse: '底下有人替你看' },
  { n: 7, region: 'shuangmen', name: '第七章 没有了的岛', sub: '霜门', verse: '日暮乡关' },
  { n: 8, region: 'beiming', name: '第八章 脚下', sub: '北冥', verse: '北冥有鱼' },
  { n: 9, region: 'tianhai', name: '第九章 南边', sub: '天海', verse: '去以六月息者也' },
];
/** 当前章：ch2…ch9 旗标由各章末任务置起 */
export const chapterOf = (flags: Readonly<Record<string, number>>): number => { let n = 1; for (let i = 2; i <= 9; i++) if (flags['ch' + i]) n = i; return n; };
export { FINDS } from './finds'; export * from './text'; export * from './goals'; export type * from './types';
