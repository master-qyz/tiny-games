// 地点表：六家银行、四处特殊地点、零号金库。一个 id 管到底：数据、地图（data/maps）、长相（heist/looks.js）、插件（mods/place/<id>.js）都用它。
//   kind       bank | special | finale
//   chapter    第几章开；rank 0–5 有多难（保安快慢、锁多难、路上多凶），特殊地点出发时按现在的章抬高，见 game/run.js
//   skin       0–5，美术模块认的数字下标，只管长相；time 安静几秒；stars 路上警察多不多
//   route      { key 外观, time 时间, name, length 米, finale none|train|bridge, plan? }；trophyMul 镇店货按几成算；wet 门前地面反光
import { L } from '../i18n.js';
import { SPECIALS, ORDER } from './special.js';

const BANKS = [
  {
    id: 'corner', kind: 'bank', chapter: 1, rank: 0, skin: 0, name: L('街角信用社', 'Corner Credit Union'), sub: L('新手也能搬空的小金库', 'Small vault. Good for beginners'),
    time: 80, stars: 1, features: [], trophyMul: .35,
    route: { key: 'suburb', time: 'dusk', name: L('老城街区', 'Old Town'), length: 1500, finale: 'none' },
    trophy: { name: L('第一枚金币', 'The First Penny'), desc: L('信用社开业时裱起来的那枚。', 'Framed on opening day.') },
    pal: { wall: '#2f8f86', wall2: '#f4e6c4', floor: '#e8d3a6', floor2: '#d9bf8a', trim: '#f0452c', light: '#ffe9c4', bg: '#1d4f4d' },
  },
  {
    id: 'savings', kind: 'bank', chapter: 2, rank: 1, skin: 1, name: L('城市储蓄银行', 'City Savings'), sub: L('保管箱开始值钱了', 'The boxes are worth opening now'),
    time: 100, stars: 1, features: ['camera'], trophyMul: 1,
    route: { key: 'downtown', time: 'sunset', name: L('市中心大道', 'Downtown'), length: 1800, finale: 'train' },
    trophy: { name: L('行长的怀表', "The Manager's Watch"), desc: L('停在银行成立的那一刻。', 'Stopped the minute the bank opened.') },
    pal: { wall: '#176b72', wall2: '#f7ecd0', floor: '#cfd8cf', floor2: '#b6c4bb', trim: '#ffc23d', light: '#fff1d0', bg: '#0f3f45' },
  },
  {
    id: 'jewel', kind: 'bank', chapter: 3, rank: 2, skin: 2, name: L('珠宝交易行', 'Jewel Exchange'), sub: L('玻璃、激光和名画', 'Glass, lasers and fine art'),
    time: 90, stars: 2, features: ['camera', 'laser'], trophyMul: .6, wet: true,
    route: { key: 'market', time: 'night', name: L('夜市窄巷', 'Market Lanes'), length: 1900, finale: 'train' },
    trophy: { name: L('人鱼之泪', "Mermaid's Tear"), desc: L('据说戴过它的人都破产了。', 'Everyone who wore it went broke.') },
    pal: { wall: '#8e2f45', wall2: '#f6dcc8', floor: '#e6c7b0', floor2: '#cfa58d', trim: '#ffcf6b', light: '#ffe0cf', bg: '#4a1626' },
  },
  {
    id: 'central', kind: 'bank', chapter: 4, rank: 3, skin: 3, name: L('中央商业银行', 'Central Commercial Bank'), sub: L('整垛整垛的现金', 'Cash by the pallet'),
    time: 98, stars: 2, features: ['camera', 'patrol', 'gate'], trophyMul: 1,
    route: { key: 'highway', time: 'dawn', name: L('环城高速', 'Ring Road'), length: 2300, finale: 'bridge' },
    trophy: { name: L('零号钞版', 'Plate Zero'), desc: L('印钞厂找了它三十年。', 'The mint has looked for it for thirty years.') },
    pal: { wall: '#d98a1f', wall2: '#f3ead6', floor: '#c9c6bb', floor2: '#b3afa2', trim: '#1f6f6b', light: '#fff4dc', bg: '#6b4310' },
  },
  {
    id: 'museum', kind: 'bank', chapter: 5, rank: 4, skin: 4, name: L('皇家博物馆', 'Royal Museum'), sub: L('巨像、名画与激光迷阵', 'Statues, paintings and a laser maze'),
    time: 104, stars: 3, features: ['camera', 'laser', 'patrol'], trophyMul: 2.2, wet: true,
    route: { key: 'harbor', time: 'rain', name: L('港口码头', 'The Docks'), length: 2400, finale: 'bridge' },
    trophy: { name: L('猫神面具', 'The Mask of the Cat God'), desc: L('眼睛会跟着你走。', 'Its eyes follow you.') },
    pal: { wall: '#3d6b4a', wall2: '#efe2c0', floor: '#d8c9a4', floor2: '#bda97f', trim: '#c9472f', light: '#fff0cc', bg: '#1f3b28' },
  },
  {
    id: 'reserve', kind: 'bank', chapter: 6, rank: 5, skin: 5, name: L('联邦黄金储备库', 'Federal Gold Reserve'), sub: L('一屋子金子，一屋子保安', 'All the gold. All the guards'),
    time: 108, stars: 4, features: ['camera', 'laser', 'patrol', 'gate'], trophyMul: 3,
    route: { key: 'canyon', time: 'sunset', name: L('跨海大桥', 'Sea Bridge'), length: 2800, finale: 'bridge' },
    trophy: { name: L('世界第一金砖', "The World's Biggest Brick"), desc: L('重得离谱，闪得离谱。', 'Absurdly heavy. Absurdly shiny.') },
    pal: { wall: '#e9e2d2', wall2: '#c8372a', floor: '#d6d0c0', floor2: '#a8322a', trim: '#ffc23d', light: '#fff6e0', bg: '#5c1713' },
  },
];
/** 零号金库没有钟、没有货卖；第三幕走“回家的路” */
const ZERO = {
  id: 'zero', kind: 'finale', chapter: 7, rank: 5, skin: 5, name: L('零号金库', 'Vault Zero'), sub: L('金猫就在里面', 'The Golden Cat is in there'),
  time: 0, stars: 5, features: ['camera', 'laser', 'patrol', 'gate'], trophyMul: 0,
  route: { key: 'suburb', time: 'night', name: L('回家的路', 'The Way Home'), length: 1700, finale: 'none', plan: 'home' },
  trophy: { name: L('镇街金猫', 'The Golden Cat'), desc: L('非卖品。', 'Not for sale.') },
  pal: BANKS[5].pal,
};
/** 小活一（借空板车）走的那条路，不属于任何地点 */
export const BORROW = { key: 'highway', time: 'sunset', name: L('吞金货场', 'Gulp Motor Pool'), length: 1500, finale: 'none' };

/** 次序就是“地点序号”（stat.pay、调试参数里的数字认它），只许在末尾加 */
export const PLACES = [...BANKS, ...ORDER.map((id) => SPECIALS[id]), ZERO];
for (const p of PLACES) p.wet = !!p.wet;
const BY = Object.fromEntries(PLACES.map((p) => [p.id, p]));
export const isPlace = (id) => Object.hasOwn(BY, id);
/** 按 id 取；也收旧数字（0–5 就是那六家）。写错了当场报错，别让它悄悄变成别家 */
export function placeOf(id) { const p = typeof id === 'number' ? PLACES[id] : isPlace(id) ? BY[id] : null; if (!p) throw new Error(`没有这个地点：${id}`); return p; }
export const placeNo = (id) => PLACES.indexOf(BY[id]);
/** 六家按章排，第 n 章的就是 banks()[n-1] */
export const banks = () => BANKS;
export const specials = () => ORDER.map((id) => SPECIALS[id]);
