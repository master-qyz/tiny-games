// 等级带来的新东西。升级演出直接念 text；id 供界面判断入口开没开。槽位等级以 sim/build/api.ts 的 SLOT_LV 为准。
import { HOME } from './home';
export interface UnlockDef { lv: number; id: string; text: string; /** 1 大事，单独演出 */ big?: 1 }
const FIX: UnlockDef[] = [
  { lv: 2, id: 'dex', text: '小螺的图鉴归你保管了，她说画错的地方不许改' },
  { lv: 2, id: 'board', text: '茶摊委托板：有人出钱，有人出力，你是后面那个' },
  { lv: 3, id: 'schools', text: '八派琴谱全部翻开，想学哪派学哪派', big: 1 },
  { lv: 3, id: 'temper', text: '淬炼：给竿子、弦线再加一把火' },
  { lv: 4, id: 'active3', text: '第三个技能位' },
  { lv: 5, id: 'soul2', text: '第二个魄位' },
  { lv: 6, id: 'companion1', text: '役鱼同行：塘里的鱼可以跟着出海了', big: 1 },
  { lv: 7, id: 'preset', text: '五套方案随时换，出海前不用再背口诀' },
  { lv: 8, id: 'heart1', text: '心法：装一门，改一条规矩', big: 1 },
  { lv: 10, id: 'active4', text: '第四个技能位' },
  { lv: 12, id: 'ult', text: '绝技开放，按下去之前请先站稳', big: 1 },
  { lv: 12, id: 'soul3', text: '第三个魄位' },
  { lv: 14, id: 'chainhard', text: '高级委托：开始有人指名要金鳞和长链' },
  { lv: 16, id: 'forge', text: '重斫：旧竿子也能跟着你去远海' },
  { lv: 18, id: 'companion2', text: '第二条役鱼同行' },
  { lv: 20, id: 'bond', text: '双修共鸣：两派同练，能听见和声', big: 1 },
  { lv: 22, id: 'soul4', text: '第四个魄位' },
  { lv: 26, id: 'rarebait', text: '各港鱼市开始卖奇饵，老板不保证它是死的' },
  { lv: 30, id: 'halfway', text: '走到一半了。回头看，归岛的灯只有米粒大' },
  { lv: 34, id: 'soul5', text: '第五个魄位' },
  { lv: 40, id: 'companion3', text: '第三条役鱼同行' },
  { lv: 45, id: 'heart2', text: '第二门心法，两条规矩一起改', big: 1 },
  { lv: 46, id: 'soul6', text: '第六个魄位' },
  { lv: 52, id: 'pearlshop', text: '珍珠可以换到最后一批奇物了' },
  { lv: 60, id: 'cap', text: '满级。海还没有', big: 1 },
];
/** 归岛新一级可以动工，也算新东西 */
export const UNLOCKS: UnlockDef[] = [...FIX, ...HOME.flatMap((h) => h.levels.map((l, i) => ({ lv: l.lv, id: `home:${h.id}:${i + 1}`, text: `归岛 · ${h.name}${i ? `可扩到${'一二三四五'[i]}级` : '可以动工'}` })))].sort((a, b) => a.lv - b.lv);
const AT = new Map(UNLOCKS.map((u) => [u.id, u.lv]));
export const isOpen = (id: string, lv: number) => lv >= (AT.get(id) ?? 1);
export const unlocksAt = (lv: number) => UNLOCKS.filter((u) => u.lv === lv);
/** 三级之前只能碰阿弦递给你的那一派；旗标名 trial:<派> */
export const TRIAL_SCHOOLS = ['bengshan', 'liushui', 'jinglei'] as const;
