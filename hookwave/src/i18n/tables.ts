// 全部带文字的数据表：启动时把里面的英文换成当前语言，之后各处直接读 .name / .text 就是译文。main.ts 第二行引入，排在 boot 之后、其余模块之前。
// 新表加进来一行就行；漏了 tests/i18n.test.ts 会点名。第三项是 TEXT_KEYS 之外还要换的字段，['*'] 表示整张表都是文字（id → 名字那种平表）。
import { localize, settle } from './index';
import { TECH_INFO } from '../core/types';
import { ACHIEVEMENTS } from '../data/achievements';
import { BAITS } from '../data/baits';
import { BONDS } from '../data/bonds';
import { CURSES, EXP_RODS, GOODS, RELICS, THEMES } from '../data/boons';
import { BOTTLES } from '../data/bottles';
import { CHAINS } from '../data/chains';
import { CLANS } from '../data/clans';
import { BANNERS, DIALOGS } from '../data/dialogs';
import { ENCOUNTERS, TRINKETS } from '../data/encounters';
import { GEAR } from '../data/gear';
import { HOME, TEAS } from '../data/home';
import { SHIPS } from '../data/ids';
import { MOVES } from '../data/moves';
import { AGAIN, NAMED } from '../data/named';
import { NPCS } from '../data/npcs';
import { CHAPTERS, QUESTS } from '../data/quests';
import { FINDS } from '../data/quests/finds';
import { REGIONS } from '../data/regions';
import { SCHOOL_PACKS } from '../data/schools';
import { RES } from '../data/schools/_kit';
import { MOD_INFO, SHIPMODS } from '../data/shipmods';
import { PAINTS, SHOPS, SPECIALS } from '../data/shop';
import { SONGS } from '../data/songs';
import { SOULS } from '../data/souls';
import { SPECIES_MAP } from '../data/species';
import { AILMENTS, STATUS } from '../data/statuses';
import { UNLOCKS } from '../data/unlocks';
import { STAT_INFO, registry } from '../sim/build';
import { TIERS } from '../sim/expedition';
import { EVENTS } from '../sim/expedition/events';
import { MOOD_INFO } from '../sim/fight/api';
import { SKILL_BOOK } from '../sim/fight';
import { ITEMS } from '../sim/giants/atlas';
import { STARS } from '../sim/giants/nebula';
import { VOICES } from '../sim/progress/boardText';
import { BAIT_NAME, KIND_NAME } from '../world/ecology';
import { SLOT_NAME, WEATHER_NAME } from '../world/env';
import { LIFE, LIFE_NAME } from '../world/life';
import { GEAR_NAMES } from '../world/sail';

const ALL = ['*'] as const;
// species 用 Map 那一份：data/named 会把有名字的鱼也登记进去，数组里没有它们
export const TABLES: readonly (readonly [name: string, table: unknown, extra?: readonly string[]])[] = [
  ['regions', REGIONS], ['npcs', NPCS], ['chapters', CHAPTERS], ['quests', QUESTS], ['finds', FINDS], ['dialogs', DIALOGS], ['banners', BANNERS], ['bottles', BOTTLES], ['encounters', ENCOUNTERS], ['trinkets', TRINKETS],
  ['species', SPECIES_MAP], ['souls', SOULS], ['named', NAMED], ['again', AGAIN], ['clans', CLANS], ['moves', MOVES], ['tech', TECH_INFO], ['mood', MOOD_INFO], ['status', STATUS], ['ailments', AILMENTS],
  ['schools', SCHOOL_PACKS], ['res', RES], ['bonds', BONDS], ['songs', SONGS], ['chains', CHAINS], ['registry', registry], ['skillbook', SKILL_BOOK], ['stats', STAT_INFO],
  ['gear', GEAR], ['baits', BAITS], ['ships', SHIPS], ['modinfo', MOD_INFO], ['shipmods', SHIPMODS], ['shops', SHOPS], ['paints', PAINTS], ['specials', SPECIALS], ['home', HOME], ['teas', TEAS], ['achievements', ACHIEVEMENTS], ['unlocks', UNLOCKS],
  ['relics', RELICS], ['curses', CURSES], ['goods', GOODS], ['exprods', EXP_RODS], ['themes', THEMES], ['tiers', TIERS], ['events', EVENTS],
  ['atlasitems', ITEMS, ALL], ['stars', STARS], ['voices', VOICES, ALL], ['baitname', BAIT_NAME, ALL], ['kindname', KIND_NAME, ALL], ['slot', SLOT_NAME, ALL], ['weather', WEATHER_NAME, ALL], ['life', LIFE], ['lifename', LIFE_NAME, ALL], ['throttle', GEAR_NAMES, ALL],
];
// 同一个对象会从几张表里都走得到（registry 里装的就是各派的技能），共用一份「走过了」，免得把译文又拿去查一遍
const seen = new Set<unknown>(); for (const [name, x, extra] of TABLES) localize(x, extra, name, seen); settle();
