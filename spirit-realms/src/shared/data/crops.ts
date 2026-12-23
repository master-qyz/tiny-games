/**
 * 作物表。grow 为湿润状态下的总成长秒数；thirst 为每秒耗水（1/thirst≈一次浇透能撑多久）。
 * 变异：成长期间被对应元素的幻技命中会累积该元素的点化，收获时按累积量 × chance 判定是否结出新作物。水/木是日常照料元素，概率刻意压低。
 */
import type { CropDef, Element, WorldId } from '../types';

type Look = CropDef['look'];
const crop = (id: string, name: string, desc: string, n: [number, number], grow: number, thirst: number, look: [Look['shape'], string, string, number], o: Partial<CropDef> = {}): CropDef =>
  ({ id, name, desc, out: { id, n }, seed: 'seed_' + id, grow, thirst, look: { shape: look[0], c1: look[1], c2: look[2], h: look[3] }, ...o });
const mut = (...m: [Element, string, number][]) => ({ mutate: m.map(([element, into, chance]) => ({ element, into, chance })) });
const at = (...climate: WorldId[]) => ({ climate });

export const CROPS: CropDef[] = [
  // ───── 基础作物 ─────
  crop('rice', '灵稻', '喜水的主粮。稻苗娇气，断水便停长，浇透则一夜一个样。', [3, 5], 320, 0.006, ['grain', '#8fbf4a', '#e6c85a', 0.9], { likes: 'water', ...at('verdant', 'tide'), ...mut(['fire', 'firerice', 0.2], ['ice', 'frostrice', 0.2]) }),
  crop('wheat', '灵麦', '耐旱好养，忘了浇水也不与你计较。', [3, 5], 300, 0.0035, ['grain', '#b5b04a', '#e0a83c', 0.9], { likes: 'light', ...at('verdant', 'sky'), ...mut(['thunder', 'thunderwheat', 0.2]) }),
  crop('radish', '玉萝卜', '长得最快的菜，适合刚学会拿锄头的人。', [2, 3], 240, 0.005, ['root', '#5fae57', '#f2f2ec', 0.4], { likes: 'rock', ...at('verdant', 'frost'), ...mut(['rock', 'jaderadish', 0.15]) }),
  crop('cabbage', '灵菘', '越浇越水灵。叶片层层抱起时，记得别数到睡着。', [2, 3], 300, 0.007, ['leafy', '#8fce6a', '#f2ffd6', 0.45], { likes: 'water', ...at('verdant', 'tide'), ...mut(['water', 'dewcabbage', 0.07]) }),
  crop('pumpkin', '金瓜', '占地方的大家伙，一株能喂饱一窝灵兽。', [2, 3], 460, 0.0055, ['vine', '#5f9a3f', '#f08a2a', 0.6], { likes: 'fire', ...at('verdant', 'ember'), ...mut(['fire', 'lanternpumpkin', 0.18], ['shadow', 'soulpumpkin', 0.18]) }),
  crop('berry', '灵莓', '种一次收很多次，灌木丛里总藏着几双眼睛。', [3, 5], 360, 0.005, ['bush', '#4f8f4a', '#d0365a', 0.8], { regrow: 0.55, likes: 'wood', ...at('verdant'), ...mut(['ice', 'frostberry', 0.2]) }),
  crop('cotton', '灵棉', '棉桃绽开时，田里像落了一小片云。', [3, 5], 380, 0.004, ['bush', '#7a9a5a', '#ffffff', 0.9], { likes: 'light', ...at('verdant', 'ember'), ...mut(['wind', 'cloudcotton', 0.18]) }),
  crop('tea', '灵茶', '常青茶丛，掐一芽，明日再来。', [2, 4], 420, 0.005, ['bush', '#3f7a3f', '#c6e89a', 0.8], { regrow: 0.6, likes: 'wind', ...at('verdant', 'sky'), ...mut(['wind', 'cloudtea', 0.16]) }),
  crop('moonflower', '月华花', '白日合拢，入夜方开。月光越足，花瓣越厚。', [2, 3], 440, 0.0045, ['flower', '#6f8fbf', '#d6dcff', 0.7], { likes: 'light', ...at('shade', 'sky'), ...mut(['light', 'solarflower', 0.14], ['shadow', 'darklotus', 0.2]) }),
  crop('ginseng', '灵参', '急不得。它在地下一边长大一边偷听你说话。', [1, 2], 780, 0.0035, ['root', '#6f9a4a', '#d9a86a', 0.5], { likes: 'wood', ...at('verdant', 'primal'), ...mut(['wood', 'kingginseng', 0.06]) }),
  crop('chili', '赤椒', '越热越旺，寒地须得以焰系幻技烘着。', [3, 5], 340, 0.003, ['bush', '#4f8f3a', '#e23a2a', 0.7], { regrow: 0.6, likes: 'fire', ...at('ember'), ...mut(['thunder', 'thunderchili', 0.2]) }),
  crop('lotus', '灵藕', '非水田不肯长，喝水比喝酒的人还凶。', [2, 4], 420, 0.009, ['leafy', '#5fb88a', '#ffc9d6', 0.6], { likes: 'water', ...at('tide', 'verdant'), ...mut(['ice', 'snowlotus', 0.16], ['light', 'goldlotus', 0.08]) }),
  crop('starfruit', '星果', '树不高，却总让人觉得枝头挂着夜空。', [2, 3], 640, 0.0045, ['tree', '#5a7f8f', '#ffd84a', 1.7], { regrow: 0.5, likes: 'light', ...at('sky', 'primal'), ...mut(['light', 'galaxyfruit', 0.08]) }),
  crop('mushroom', '香菇', '躲在阴湿处一夜冒头，采过还会再来。', [2, 4], 280, 0.004, ['mushroom', '#a8764a', '#f0dcc0', 0.35], { regrow: 0.45, likes: 'shadow', ...at('verdant', 'shade'), ...mut(['shadow', 'ghostshroom', 0.18]) }),
  crop('herb', '灵草', '种在门口的小药圃，随手一掐便是一味药。', [2, 4], 260, 0.004, ['leafy', '#4fae57', '#c9f2a0', 0.4], { regrow: 0.4, likes: 'wood', ...at('verdant', 'primal') }),
  crop('crystal', '晶芽', '会生根的灵晶。不怕渴，只怕你等不及。', [1, 2], 840, 0.002, ['crystal', '#4fc3f7', '#e0f7ff', 0.7], { likes: 'rock', ...at('gear', 'primal') }),
  // ───── 元素变异作物（自身亦有种子，可继续种植） ─────
  crop('firerice', '赤焰稻', '稻穗如一簇簇小火苗，夜里能把田埂照亮。', [3, 4], 380, 0.004, ['grain', '#c9502a', '#ff9a3a', 0.95], { likes: 'fire', ...at('ember') }),
  crop('frostrice', '霜华稻', '稻芒挂霜，风过时有碎冰相击之声。', [3, 4], 380, 0.005, ['grain', '#6fb8d6', '#eafaff', 0.95], { likes: 'ice', ...at('frost') }),
  crop('thunderwheat', '惊雷麦', '雷雨天疯长，麦田上空总有细小的电弧。', [3, 4], 380, 0.0035, ['grain', '#8a6bd6', '#fff3a0', 1.0], { likes: 'thunder', ...at('sky', 'gear') }),
  crop('jaderadish', '玉髓萝卜', '埋在土里的部分已是半块玉。', [2, 3], 360, 0.004, ['root', '#4fae8a', '#c9ffe0', 0.45], { likes: 'rock', ...at('ember', 'gear') }),
  crop('dewcabbage', '碧潮菘', '叶脉里潮起潮落，月圆时会轻轻鼓起来。', [2, 3], 400, 0.008, ['leafy', '#3fb8d6', '#d6fff8', 0.5], { likes: 'water', ...at('tide') }),
  crop('lanternpumpkin', '灯笼金瓜', '一到傍晚瓜瓤便亮起灯来，照得藤蔓影影绰绰。', [2, 3], 540, 0.0045, ['vine', '#7a9a3f', '#ff9a2a', 0.7], { likes: 'fire', ...at('ember', 'shade') }),
  crop('soulpumpkin', '幽魂瓜', '夜里会小声聊天，早上装作无事发生。', [2, 3], 540, 0.0045, ['vine', '#3f5a4a', '#7a5bd6', 0.7], { likes: 'shadow', ...at('shade') }),
  crop('frostberry', '霜莓', '霜越重果越甜，指尖染蓝要三日才褪。', [3, 4], 420, 0.0045, ['bush', '#4a7f9a', '#8fc6ff', 0.8], { regrow: 0.55, likes: 'ice', ...at('frost') }),
  crop('cloudcotton', '云棉', '成熟后务必尽快收，不然它们会一起飞走。', [3, 4], 440, 0.0035, ['bush', '#8fc9b8', '#f0fbff', 1.0], { likes: 'wind', ...at('sky') }),
  crop('cloudtea', '云雾茶', '茶垄之上常年浮着一层及腰的薄雾。', [2, 3], 480, 0.005, ['bush', '#4f9a7a', '#d6fff0', 0.85], { regrow: 0.6, likes: 'wind', ...at('sky') }),
  crop('solarflower', '日曜花', '花盘追着太阳转，无日时追着光系灵兽转。', [2, 3], 520, 0.0045, ['flower', '#8f9a3f', '#ffc23c', 1.2], { likes: 'light', ...at('ember', 'primal') }),
  crop('darklotus', '幽昙', '无月之夜开一瞬，收割者须得比花谢更快。', [1, 3], 560, 0.005, ['flower', '#3a2f5a', '#a58bff', 0.8], { likes: 'shadow', ...at('shade') }),
  crop('kingginseng', '参王', '夜里会换坑。若哪日田里空了一格，先看看隔壁。', [1, 2], 900, 0.0035, ['root', '#7fae3f', '#ffcf6a', 0.65], { likes: 'wood', ...at('primal') }),
  crop('thunderchili', '雷霆椒', '椒串如紫电垂枝，采摘前先放电，再放手。', [3, 4], 420, 0.003, ['bush', '#5a4a8a', '#c06aff', 0.8], { regrow: 0.6, likes: 'thunder', ...at('gear', 'ember') }),
  crop('snowlotus', '雪莲', '离了冰崖的雪莲性子温和许多，仍旧不爱见烈日。', [1, 3], 600, 0.007, ['flower', '#7fb8d6', '#ffffff', 0.6], { likes: 'ice', ...at('frost') }),
  crop('goldlotus', '九品金莲', '九重花瓣，一日一开。第九日的清晨，水面会先亮起来。', [1, 2], 860, 0.008, ['flower', '#5f9a6a', '#ffcf3c', 0.9], { likes: 'light', ...at('primal', 'tide') }),
  crop('ghostshroom', '幽影菇', '伞盖透明，菌褶里流着幽幽的绿光。', [2, 3], 400, 0.004, ['mushroom', '#4f3a8a', '#9fffd6', 0.45], { regrow: 0.45, likes: 'shadow', ...at('shade') }),
  crop('galaxyfruit', '银河果', '每一颗都不一样，据说对应着天上某处的名字。', [1, 2], 880, 0.0045, ['tree', '#4a4f8f', '#b08bff', 1.9], { regrow: 0.4, likes: 'light', ...at('primal', 'sky') }),
];
