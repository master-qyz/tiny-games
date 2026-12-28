// 升级的“变样”节点：每样底子买到第几级换一副样子。建模（art/van*.js、art/character*.js）、车库演出（hub/vanShow.js、hub/gearShow.js）都读这一张表。
// 建模代码认的是第二版的等级数，一行不改：这里用 data/gear.js 的 oldLv 换过去。现在每一级都换样，不再有“只加一点点”的小级数。
import { L } from '../i18n.js';
import { GEAR, GEAR_IDS as BUY, ON_VAN, oldLv } from './gear.js';

/** 不单卖、但身上车上看得见的几样：轮胎跟着引擎走，地牛带了才有，钻机从第二家银行起，闪光弹一直挂着一颗 */
const FREE = {
  tires: [[1, L('加宽轮胎', 'Wide Tires')], [3, L('越野大脚胎', 'Off-Road Tires')], [6, L('装甲轮毂', 'Armored Wheels')]],
  jack: [[1, L('折叠地牛', 'Folding Jack')]], drill: [[1, L('腿挂热熔钻', 'Thigh-Strap Thermal Drill')]], flash: [[1, L('胸挂闪光弹', 'Chest-Clip Flashbang')]],
};
/** id → [[旧等级数, 这一级装上了什么], ...]，从小到大 */
export const STAGES = { ...Object.fromEntries(BUY.map((id) => [id, GEAR[id].look.map((name, i) => [oldLv(id, i + 1), name])])), ...FREE };
/** 建模代码按这两张名单读等级；并进别处、不再单卖的那几样留着名字，等级恒为 0，免得它们算出 undefined */
export const VAN_IDS = [...ON_VAN, 'tires', 'oil'], GEAR_IDS = [...BUY.filter((id) => !ON_VAN.includes(id)), 'jack', 'drill', 'flash', 'harness', 'foam', 'pick', 'cutter', 'winch', 'vest'];

/** 第几个外形节点：0 = 还没有，1 起依次对应 STAGES[id]。lv 是旧等级数 */
export const stageOf = (id, lv) => { const s = STAGES[id]; let n = 0; if (s) while (n < s.length && lv >= s[n][0]) n++; return n; };
/** 下一个外形节点 { lv, name }，没有了返回 null */
export const nextStage = (id, lv) => { const s = STAGES[id]?.[stageOf(id, lv)]; return s ? { lv: s[0], name: s[1] } : null; };
/** 升到 lv 这一级是不是正好换样；是则返回新样子的名字，否则空串 */
export const stageUp = (id, lv) => STAGES[id]?.find((s) => s[0] === lv)?.[1] || '';
/** 买下时铭牌上念的那一句：现在就是新样子的名字 */
export const vanNote = stageUp, gearNote = stageUp;

const own = (d, ids) => Object.fromEntries(ids.filter((id) => GEAR[id]).map((id) => [id, oldLv(id, d.gear[id])]));
/** 从存档取整车 / 全身的（旧）等级表，直接喂给 createVan().setLevel(0, …) 与 createCharacter({ gear })。kit = 归一化过的口袋，不给就看正在用的那套 */
export const vanLevels = ({ d }) => ({ ...own(d, VAN_IDS), tires: oldLv('tires', d.gear.engine) });
export const gearLevels = ({ d }, kit = d.kit.sets[d.kit.cur]) => ({ ...own(d, GEAR_IDS), jack: kit?.items.includes('jack') ? 1 : 0, drill: d.story.ch > 1 ? 1 : 0, flash: 1 });

// —— 整体称号：由所有外形节点的总数决定，整车涂装 / 全身配色也跟着换
export const VAN_RANKS = [[0, L('送奶车', 'Milk Van')], [3, L('街头快手', 'Street Runner')], [8, L('改装猛兽', 'Custom Beast')], [13, L('装甲战车', 'Battle Wagon')], [18, L('黑金传说', 'Black and Gold')]];
export const GEAR_RANKS = [[0, L('临时工', 'Day Laborer')], [3, L('熟练搬运工', 'Seasoned Mover')], [7, L('专业大盗', 'Pro Burglar')], [12, L('重装行家', 'Fully Geared')], [17, L('黄金传奇', 'Golden Legend')]];
const rankOf = (ids, table) => (levels) => {
  const n = ids.reduce((a, id) => a + stageOf(id, levels[id] || 0), 0); let i = 0; while (i + 1 < table.length && n >= table[i + 1][0]) i++;
  const next = table[i + 1]; return { rank: i, name: table[i][1], points: n, next: next ? { need: next[0] - n, name: next[1] } : null, k: next ? (n - table[i][0]) / (next[0] - table[i][0]) : 1 };
};
/** { rank 0~4, name, points, next:{need,name}|null, k 到下一档的进度 0~1 } */
export const vanRank = rankOf(VAN_IDS, VAN_RANKS), gearRank = rankOf(GEAR_IDS, GEAR_RANKS);
