// 等级带来的新东西。升级演出直接念 text；id 供界面判断入口开没开。槽位等级以 sim/build/api.ts 的 SLOT_LV 为准。
import { T } from '../i18n';
import { HOME } from './home';
export interface UnlockDef { lv: number; id: string; text: string; /** 1 大事，单独演出 */ big?: 1 }
const FIX: UnlockDef[] = [
  { lv: 2, id: 'dex', text: "Pip's Fish-dex is yours now. Every fish you meet gets a page. Please don't fix her drawings." },
  { lv: 2, id: 'board', text: 'Gigs: take a slip off the board in any harbor, catch what it asks for, come back and get paid.' },
  { lv: 3, id: 'schools', text: 'All 8 Styles are open. Put your Style Points anywhere. Take them back for free in any harbor.', big: 1 },
  { lv: 3, id: 'temper', text: 'Tune up your gear with Juno. Same rod, bigger numbers.' },
  { lv: 4, id: 'active3', text: 'Third skill slot. Open your Loadout and put something loud in it.' },
  { lv: 5, id: 'soul2', text: 'Second Sample slot. Now your rod can play two fish at once.' },
  { lv: 6, id: 'companion1', text: 'Bandmates: pick a fish from your Aquarium. It rides along in the Livewell and helps in every fight.', big: 1 },
  { lv: 7, id: 'preset', text: 'Save 5 different loadouts and switch anytime, even at sea.' },
  { lv: 8, id: 'heart1', text: 'Cores: equip one and a rule of the game changes. Read it twice, then try it on something small.', big: 1 },
  { lv: 10, id: 'active4', text: "Fourth skill slot. That's all of them. No more excuses." },
  { lv: 12, id: 'ult', text: 'Your Drop is ready. Fill your Hype, wait for the big moment, then let it go. Hold on to your hat.', big: 1 },
  { lv: 12, id: 'soul3', text: 'Third Sample slot. Some Samples like each other. Try a few together.' },
  { lv: 14, id: 'chainhard', text: 'Harder Gigs on the board: Golden fish, long chains, strange requests. They pay better, too.' },
  { lv: 16, id: 'forge', text: "Rebuild old gear to a higher Tier at Juno's Workshop. Your favorite rod is coming with you." },
  { lv: 18, id: 'companion2', text: 'Second Bandmate slot. Hope they like each other.' },
  { lv: 20, id: 'bond', text: 'Mashups: put 8 points into two Styles and they start playing together. Pick the bonus you like.', big: 1 },
  { lv: 22, id: 'soul4', text: 'Fourth Sample slot. Your rod is starting to sound like a fish market.' },
  { lv: 26, id: 'rarebait', text: 'Every market has the strange bait out now. Some of it looks back at you.' },
  { lv: 30, id: 'halfway', text: "You're halfway. Look back: from here, the light on Backbeat is the size of a crumb." },
  { lv: 34, id: 'soul5', text: 'Fifth Sample slot. Try that old one you never use. It may fit now.' },
  { lv: 40, id: 'companion3', text: 'Third Bandmate slot. Three is a band. Somebody has to pick a name.' },
  { lv: 45, id: 'heart2', text: 'Second Core slot. Now you can change two rules at once. Look for two that get along.', big: 1 },
  { lv: 46, id: 'soul6', text: 'Sixth Sample slot, and the last one. The rod is full. So is the noise.' },
  { lv: 52, id: 'pearlshop', text: 'The last rare things are out, and they cost Pearls. Check every harbor. No two shops have the same ones.' },
  { lv: 60, id: 'cap', text: "Level 60. That's the top. There's still more sea than you.", big: 1 },
];
/** 归岛新一级可以动工，也算新东西 */
export const UNLOCKS: UnlockDef[] = [...FIX, ...HOME.flatMap((h) => h.levels.map((l, i) => ({ lv: l.lv, id: `home:${h.id}:${i + 1}`, text: i ? T`${h.name} can go up to level ${i + 1}` : T`You can build this at home now: ${h.name}` })))].sort((a, b) => a.lv - b.lv);
const AT = new Map(UNLOCKS.map((u) => [u.id, u.lv]));
export const isOpen = (id: string, lv: number) => lv >= (AT.get(id) ?? 1);
export const unlocksAt = (lv: number) => UNLOCKS.filter((u) => u.lv === lv);
/** 三级之前只能碰阿弦递给你的那一派；旗标名 trial:<派> */
export const TRIAL_SCHOOLS = ['heavy', 'flow', 'volt'] as const;
