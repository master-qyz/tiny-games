// 升级的“变样”节点：每样装备、改装买到第几级换一副样子。建模（art/van*.js、art/character*.js）、车库演出（hub/vanShow.js、hub/gearShow.js）都读这一张表。
// 节点写在 data/gear.js（at 和 look）；节点之间的小级也有小变化（更长、更厚、多一颗），画在建模代码里。等级就是存档里的级数，不用换算。
import { L } from '../i18n.js';
import { GEAR, GEAR_IDS as BUY, ON_VAN } from './gear.js';

/** 不单卖、但身上看得见的两样：地牛带了才有，钻机从第二家银行起 */
const FREE = { jack: [[1, L('折叠地牛', 'Folding Jack')]], drill: [[1, L('腿挂热熔钻', 'Thigh-Strap Thermal Drill')]] };
/** id → [[买到第几级, 换成什么样子], ...]，从小到大 */
export const STAGES = { ...Object.fromEntries(BUY.map((id) => [id, GEAR[id].at.map((lv, i) => [lv, GEAR[id].look[i]])])), ...FREE };
/** 建模代码按这两张名单读等级；第三版不卖的那几样留着名字，等级恒为 0，免得它们算出 undefined */
export const VAN_IDS = ON_VAN, GEAR_IDS = [...BUY.filter((id) => !ON_VAN.includes(id)), 'jack', 'drill', 'harness', 'foam', 'pick', 'cutter', 'winch'];

/** 第几个外形节点：0 = 还没有，1 起依次对应 STAGES[id] */
export const stageOf = (id, lv) => { const s = STAGES[id]; let n = 0; if (s) while (n < s.length && lv >= s[n][0]) n++; return n; };
/** 下一个外形节点 { lv, name }，没有了返回 null */
export const nextStage = (id, lv) => { const s = STAGES[id]?.[stageOf(id, lv)]; return s ? { lv: s[0], name: s[1] } : null; };
/** 升到 lv 这一级是不是正好换样；是则返回新样子的名字，否则空串 */
export const stageUp = (id, lv) => STAGES[id]?.find((s) => s[0] === lv)?.[1] || '';
/** 每一小级身上、车上具体多了什么（下标 = 等级 - 1）：建模代码照着它做，买下时铭牌念这一句。换新样那几级念新样子的名字，这里写 0 */
const NOTES = {
  backpack: [0, L('缝上两个侧袋', 'Two side pockets'), L('挂上水壶', 'Clip-on canteen'), 0, L('捆上睡袋卷', 'Strapped-on bedroll'), L('加两个侧挂包', 'Two side bags'), L('挂一盘登山绳', 'Coil of climbing rope'), 0, L('加装钱箱', 'Cash box'), L('架上一箱金条', 'Crate of gold'), L('挂上马灯', 'Hurricane lamp'), 0],
  gloves: [0, L('加长护腕', 'Longer cuffs'), L('换红胶掌心', 'Red rubber palms'), 0, L('指节加铆钉', 'Studded knuckles'), L('腕部钢护圈', 'Steel wrist rings'), 0, L('黄铜指节', 'Brass knuckles'), L('腕上双活塞', 'Twin wrist pistons'), 0],
  exo: [0, L('加装肘关节', 'Elbow joints'), L('上臂加强杆', 'Upper-arm struts'), 0, L('肩甲加大', 'Bigger shoulder plates'), L('液压推杆', 'Hydraulic rams'), L('警示条纹肩甲', 'Hazard-stripe shoulders'), 0, L('膝部护甲', 'Knee armor'), L('胯部动力盘', 'Hip power packs'), L('双肩散热鳍', 'Shoulder cooling fins'), 0],
  shoes: [0, L('加厚鞋底', 'Thicker soles'), L('荧光反光条', 'Reflective strips'), 0, L('发光气柱', 'Glowing air columns'), L('金属鞋头', 'Steel toe caps'), L('踝部护甲', 'Ankle armor'), 0],
  jammer: [0, L('加长天线', 'Longer antenna'), L('双天线加话筒', 'Twin antennas and a mic'), 0, L('三根天线', 'Three antennas'), L('四根天线', 'Four antennas'), L('五根天线', 'Five antennas'), 0, L('加大碟面', 'Bigger dish'), L('镀金雷达', 'Gold-plated radar')],
  flash: [0, L('再挂一颗', 'One more on the belt'), 0, L('再挂一颗', 'One more on the belt'), 0], vest: [0, 0, 0, 0],
  cargo: [0, L('加一箱奶瓶', 'Crate of milk bottles'), L('捆上大地毯', 'Rolled-up carpet'), 0, L('再接一口抽屉箱', 'Extra drawer box'), L('车顶大油布包', 'Big tarp bundle'), 0, L('厢顶护栏', 'Roof rails'), L('厢顶冷风机', 'Rooftop AC unit'), 0, L('竖起双天线', 'Twin aerials'), L('一对警示灯', 'Pair of warning lights'), L('一排顶灯', 'Row of roof lamps'), 0],
  engine: [0, L('双联排气管', 'Double exhaust'), 0, L('两侧进气鳃', 'Side gills'), 0, L('加高烟囱', 'Taller stacks'), L('一边两根烟囱', 'Two stacks a side'), 0, L('金色大喇叭口', 'Golden trumpets'), 0],
  armor: [0, L('杠上射灯', 'Bar spotlights'), 0, L('侧护踏杠', 'Side step bars'), 0, L('黄圈大灯护网', 'Headlight guards'), L('警示重尾杠', 'Heavy striped bumper'), 0, L('铲口钢牙', 'Steel teeth on the blade'), 0],
  tires: [0, L('黄边竞速胎', 'Yellow-wall racing tires'), 0, L('轮圈锁环', 'Beadlock rings'), L('黄边铆钉轮眉', 'Riveted yellow fenders'), 0],
  nitro: [0, L('气罐翻倍', 'Double the tanks'), 0, L('烤蓝隔热圈', 'Blued heat rings'), 0, L('粗镀金翼边', 'Gilded wing edge'), L('尾翼加水平翼', 'Extra wing plane'), 0],
};
const note = (id, lv) => stageUp(id, lv) || NOTES[id]?.[lv - 1] || '';
export const vanNote = note, gearNote = note;

const own = (d, ids) => Object.fromEntries(ids.filter((id) => GEAR[id]).map((id) => [id, d.gear[id] || 0]));
/** 从存档取整车 / 全身的等级表，直接喂给 createVan().setLevel(0, …) 与 createCharacter({ gear })。kit = 归一化过的口袋，不给就看正在用的那套 */
export const vanLevels = ({ d }) => own(d, VAN_IDS);
export const gearLevels = ({ d }, kit = d.kit.sets[d.kit.cur]) => ({ ...own(d, GEAR_IDS), jack: kit?.items.includes('jack') ? 1 : 0, drill: d.story.ch > 1 ? 1 : 0, ...(d.look?.hood && d.look.hood !== 'red' && { hood: d.look.hood }) }); // 换过帽兜颜色才带这一格

// —— 整体称号：由所有外形节点的总数决定，整车涂装 / 全身配色也跟着换
export const VAN_RANKS = [[0, L('送奶车', 'Milk Van')], [3, L('街头快手', 'Street Runner')], [8, L('改装猛兽', 'Custom Beast')], [13, L('装甲战车', 'Battle Wagon')], [18, L('黑金传说', 'Black and Gold')]];
export const GEAR_RANKS = [[0, L('临时工', 'Day Laborer')], [3, L('熟练搬运工', 'Seasoned Mover')], [8, L('专业大盗', 'Pro Burglar')], [14, L('重装行家', 'Fully Geared')], [20, L('黄金传奇', 'Golden Legend')]];
const rankOf = (ids, table) => (levels) => {
  const n = ids.reduce((a, id) => a + stageOf(id, levels[id] || 0), 0); let i = 0; while (i + 1 < table.length && n >= table[i + 1][0]) i++;
  const next = table[i + 1]; return { rank: i, name: table[i][1], points: n, next: next ? { need: next[0] - n, name: next[1] } : null, k: next ? (n - table[i][0]) / (next[0] - table[i][0]) : 1 };
};
/** { rank 0~4, name, points, next:{need,name}|null, k 到下一档的进度 0~1 } */
export const vanRank = rankOf(VAN_IDS, VAN_RANKS), gearRank = rankOf(GEAR_IDS, GEAR_RANKS);
