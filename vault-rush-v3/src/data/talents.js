// 技能：三支十二样，每样五级，一点一级；升一级给两点（game/level.js）。每级给多少在 tune/eco.js 的 TAL，怎么叠到属性上在 game/stats.js。
// say(l) 第 l 级是什么样，more(a, b) 这一级多了什么：和装备一样，页面只从 game/eco.js 的 next() 拿
import { L } from '../i18n.js';
import { ECO, TAL } from './tune/eco.js';
import { BAG, lug } from './gear.js';

const P = (k) => `${Math.round(k * 100)}%`, T = TAL;
export const BRANCHES = [
  { id: 'haul',   name: L('搬运', 'Hauling'), desc: L('拿得多、拿得快、卖得贵', 'Carry more, faster, for more money') },
  { id: 'sneak',  name: L('潜行', 'Sneaking'), desc: L('少惊动人，抓到了也能跑', 'Stay quiet, slip away when caught') },
  { id: 'outlaw', name: L('亡命', 'Outlaw'),  desc: L('越危险，赚得越多', 'More danger, more money') },
];
const LIST = {
  power:   { branch: 'haul', name: L('一身蛮力', 'Brute Strength'), say: (l) => L(`背包 +${l * T.power.bag * BAG} 格，抱着重货走快 ${P(lug(1 - l * T.power.slow))}`, `Bag +${l * T.power.bag * BAG}, carry speed +${P(lug(1 - l * T.power.slow))}`), more: () => L(`背包多 ${T.power.bag * BAG} 格`, `Bag +${T.power.bag * BAG}`) },
  combo:   { branch: 'haul', name: L('手速惊人', 'Fast Paws'), say: (l) => L(`连着扫更快 +${P(l * T.combo.rate)}`, `Combo speed +${P(l * T.combo.rate)}`), more: () => L('连着扫，越扫越快', 'Combos speed up more') },
  arm:     { branch: 'haul', name: L('投篮高手', 'Hoop Star'), say: (l) => L(`扔远 +${P(l * T.arm.range)}`, `Throw range +${P(l * T.arm.range)}`) + (l >= T.arm.two ? L('，能扛 2 袋', ', carry 2 sacks') : ''), more: (a, b) => (a < T.arm.two && b >= T.arm.two ? L('一次能扛两袋', 'Carry two sacks at once') : L(`钱袋扔得更远 ${P(T.arm.range)}`, `Throw ${P(T.arm.range)} farther`)) },
  apprais: { branch: 'haul', name: L('火眼金睛', 'Keen Eye'), say: (l) => L(`所有货多卖 ${P(l * T.apprais.sell)}`, `All loot sells for +${P(l * T.apprais.sell)}`), more: () => L(`每单多赚 ${P(T.apprais.sell)}`, `Earn ${P(T.apprais.sell)} more every job`) },
  calm:    { branch: 'sneak', name: L('心如止水', 'Calm Paws'), say: (l) => L(`弄出响声少扣 ${P(l * T.calm.noise)} 时间`, `Noise costs ${P(l * T.calm.noise)} less time`), more: () => L('弄出响声，安保没那么急', 'Noise costs less time') },
  stall:   { branch: 'sneak', name: L('调虎离山', 'Red Herring'), say: (l) => L(`保安慢 ${P(l * T.stall.speed)}，增援晚 ${P(l * T.stall.gap)}`, `Guards -${P(l * T.stall.speed)} speed, backup ${P(l * T.stall.gap)} later`), more: () => L('保安更慢，增援更晚', 'Slower guards, later backup') },
  luck:    { branch: 'sneak', name: L('神偷手感', 'Light Fingers'), say: (l) => L(`开锁亮区 +${P(l * T.luck.zone)}`, `Lock sweet spot +${P(l * T.luck.zone)}`) + (l >= T.luck.pin ? L('，少撬 1 道', ', one pin fewer') : ''), more: (a, b) => (a < T.luck.pin && b >= T.luck.pin ? L('每个箱子少撬一道', 'One pin fewer per box') : L('撬保管箱更容易', 'Easier lockpicking')) },
  escape:  { branch: 'sneak', name: L('脱身术', 'Slippery'), say: (l) => L(`体力 +${P(l * T.escape.stamina)}，被抓少愣 ${P(l * T.escape.stun)}`, `Stamina +${P(l * T.escape.stamina)}, ${P(l * T.escape.stun)} less stun`), more: () => L('跑得更久，挣脱更快', 'Run longer, break free faster') },
  drift:   { branch: 'outlaw', name: L('漂移本能', 'Drift Instinct'), say: (l) => L(`车辆操控 +${P(l * T.drift.turn)}`, `Van handling +${P(l * T.drift.turn)}`), more: () => L(`转向再灵 ${P(T.drift.turn)}`, `Steering +${P(T.drift.turn)}`) },
  near:    { branch: 'outlaw', name: L('贴脸超车', 'Close Shave'), say: (l) => L(`擦车奖金和氮气 +${P(l * T.near.pay)}`, `Near-miss cash and nitro +${P(l * T.near.pay)}`), more: () => L('擦车赚得更多', 'Near misses pay more') },
  outlaw:  { branch: 'outlaw', name: L('亡命之徒', 'Most Wanted'), say: (l) => L(`每颗通缉星多卖 ${P(ECO.star + l * T.outlaw.star)}`, `+${P(ECO.star + l * T.outlaw.star)} per wanted star`), more: () => L(`每颗通缉星再多 ${P(T.outlaw.star)}`, `+${P(T.outlaw.star)} more per star`) },
  insure:  { branch: 'outlaw', name: L('狡兔三窟', 'Rainy-Day Stash'), say: (l) => L(`失手多保住 ${P(l * T.insure.keep)}`, `Keep +${P(l * T.insure.keep)} on a bust`), more: () => L(`失手多保住 ${P(T.insure.keep)}`, `Keep ${P(T.insure.keep)} more on a bust`) },
};
export const TALENTS = Object.fromEntries(Object.entries(LIST).map(([id, t]) => [id, { id, max: 5, ...t }]));
export const TALENT_IDS = Object.keys(TALENTS);
