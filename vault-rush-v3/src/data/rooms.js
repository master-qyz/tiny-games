// 房间牌：每种牌占几份钱、每家一摞什么牌、每种牌里放什么。怎么发在 game/deal.js；房间本身在 data/maps/banks.js 的 rooms。
// 货的种类用地图里的叫法（容器）：cash 钞票架 gold 金条架 coins 钱袋堆 cart 小推车 box 保管箱墙 safe 小保险柜 case 展柜 art 名画 atm 提款机 pallet 钞票垛 statue 巨像 nap 值班椅
import { LOOT, BOX_DROPS } from './loot.js';

const avg = (list) => list.reduce((a, [t, w]) => a + LOOT[t].value * w, 0) / list.reduce((a, d) => a + d[1], 0);
/** 小保险柜里开出什么，按份抽：准是好东西 */
export const SAFE_DROPS = [['ledger', 62], ['diamond', 38]];
/** 一墙保管箱几只、一车钞票几捆 */
export const BOXES = 6, CART = 12;
/** 一处货值多少底价：钞票、金条、钱袋是一件的价，别的是整处的价。这家不一样的写在地图的 unit 里（珠宝交易行一只展柜两包珠宝） */
export const UNIT = {
  cash: LOOT.cash.value, gold: LOOT.gold.value, coins: LOOT.coin.value, cart: LOOT.cash.value * CART, box: avg(BOX_DROPS) * BOXES, safe: avg(SAFE_DROPS), case: LOOT.jewel.value, art: LOOT.painting.value,
  atm: LOOT.atm.value, pallet: LOOT.pallet.value, statue: LOOT.statue.value,
};
/** 每种牌占多少份（同一区里按份分钱，再归一）；bad = 坏牌。J 镇店货 F 满仓 N 普通 E 空房 W 值班房 M 机关房 */
export const CARDS = { J: { m: 0.5 }, F: { m: 1.6 }, N: { m: 1 }, E: { m: 0, bad: 1 }, W: { m: 0.8, bad: 1 }, M: { m: 1.2, bad: 1 } };
/** 一摞牌：比房间多三张。没教过的坏牌换成普通货。信用社只有两间，没有空房和机关房 */
export const PILE = { corner: 'JFNNW', savings: 'JFNNEWM', jewel: 'JFNNEWM', central: 'JFFNNEWM', museum: 'JFNNEWM', reserve: 'JFNNNEWM' };
/** 一晚最多几张坏牌 */
export const BAD = { corner: 1, savings: 1, jewel: 1, central: 1, museum: 2, reserve: 2 };
/** 按件数放的货，一处 [最少, 最多] 几件；FIX 是整处一个价的 */
export const N = { cash: [8, 48], gold: [4, 18], coins: [2, 4] }, FIX = new Set(['cart', 'box', 'safe', 'case', 'art', 'atm', 'pallet', 'statue']);
/** 整处一个价的货最多超出这间剩下的钱几成还放（保险柜例外，值班房总得有一只） */
export const SLACK = 1.15;
/** 哪种货能放哪种点位，按先后挑 */
export const FIT = { trophy: 'pc', statue: 'p', pallet: 'p', atm: 'p', case: 'cfp', coins: 'fcpw', cart: 'fcp', nap: 'fcp', art: 'aw', cash: 'w', gold: 'w', box: 'w', safe: 'w', key: 'w', relic: 'r' };
/** 各家每种牌里放什么。写在前面的先占位置；定价的货先扣钱，剩下的钱由钞票、金条、金币袋按数量补平。F 按哪一种满仓分开写 */
export const FILL = {
  corner: {
    N: ['cash gold coins', 'gold cash cash', 'coins cash cash'], J: ['gold coins'], W: ['nap safe cash'], M: ['case case cash gold'],
    F: { cash: 'cash cash cash cart', gold: 'gold gold gold', coin: 'coins coins cash', big: 'atm cash cash' },
  },
  savings: {
    N: ['box cash coins', 'gold cash cash', 'gold coins cash'], J: ['gold coins'], W: ['nap safe gold cash'], M: ['case case gold cash'],
    F: { cash: 'cash cash cash cart', gold: 'gold gold gold coins', coin: 'coins coins coins cash', box: 'box box gold', big: 'atm gold cash' },
  },
  jewel: {
    N: ['case gold cash', 'art gold case', 'box cash case'], J: ['gold case'], W: ['nap safe gold cash'], M: ['case case gold cash'],
    F: { cash: 'cash cash cash cart', gold: 'gold gold gold', coin: 'coins coins cash gold', box: 'box box gold', art: 'art art case gold', big: 'atm gold gold cash' },
  },
  central: {
    N: ['box gold cash', 'pallet gold cash', 'gold gold coins cash'], J: ['gold cash'], W: ['nap safe gold box'], M: ['case case gold gold'],
    F: { cash: 'pallet cash cash cash', gold: 'gold gold gold cash', coin: 'coins coins coins gold cash', box: 'box box box gold', big: 'pallet pallet gold gold' },
  },
  museum: {
    N: ['box case gold gold', 'art art gold gold', 'gold gold gold case'], J: ['gold case'], W: ['nap safe gold gold box'], M: ['case case gold gold box'],
    F: { gold: 'gold gold gold gold', box: 'box box box gold', art: 'art art art gold case', big: 'statue gold gold' },
  },
  reserve: {
    N: ['box gold gold cash', 'pallet gold gold cash', 'gold gold gold cash'], J: ['gold gold cash'], W: ['nap safe gold gold box cash'], M: ['case gold gold box cash'],
    F: { cash: 'pallet cash cash cash gold', gold: 'gold gold gold gold', coin: 'coins gold gold cash cash', box: 'box box box gold', art: 'art art gold gold case', big: 'statue gold gold' },
  },
};
/** 平常夜的满仓牌也可能是大件的几家 */
export const BIG = new Set(['central', 'museum', 'reserve']);
/** 钱装不下时拿什么添，按先后 */
export const TOP = { corner: 'gold cash', savings: 'gold cash box', jewel: 'gold cash art', central: 'gold pallet box cash', museum: 'gold art statue case', reserve: 'gold pallet box statue cash' };
/** 货单 → 那一夜的满仓牌是哪一种。哪家出哪几种，看上面 F 里有没有 */
export const NIGHT = { payday: 'cash', gold: 'gold', coin: 'coin', box: 'box', art: 'art', big: 'big' };
/** 信用社第一单，永远是这一副（教学按它写）：一号库满屋金条，二号库满仓钱袋。没有镇店货、没有锁、没有老物件 */
export const FIRST = { rooms: [{ id: 'A', card: 'F', theme: 'gold' }, { id: 'B', card: 'F', theme: 'coin', items: 'coins coins cash' }], locks: [], relicRoom: null };
/** 没轮上货的点位摆什么家具，免得一间屋子空荡荡。DRESS_WALL = 靠墙的一间最多补几件 */
export const DRESS = {
  vault: { p: 'counting', c: 'counting', f: 'crates', w: 'archive' },
  office: { p: 'workdesk', c: 'workdesk', f: 'plant', w: 'cabinet' },
  gallery: { p: 'plinth', c: 'plinth', f: 'plinth', w: 'bench' },
};
export const DRESS_WALL = 2;
/** 翻开以后盖板上画哪几个小图标，最多 ICONS_MAX 个 */
export const ICON = { trophy: 'crown', gold: 'gold', cash: 'cash', cart: 'cash', coins: 'coin', art: 'art', box: 'box', safe: 'safe', case: 'gem', pallet: 'pallet', statue: 'cat', atm: 'atm', relic: 'relic' };
export const ICONS_MAX = 3;
