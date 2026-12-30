// 还没做完的东西。planNight / offer / canBuy / tonight / owned 遇到就当它不存在：跳过、不显示、不报错。
// 前缀：beat: 规矩　treat: 小新鲜　place: 地点　big: 大活　relic: 老物件　shop: 店　plaza: 广场摆设　kit: 道具和伙计
// 做完哪样，由当批的底座值守把它从这里删掉。七批结束必须是空的。
// 永远不进这张表的：信用社、快搬公司现有的样子、副驾驶白带的那位兔子——没有它们连第一单都打不了。
import { ITEMS } from './kit.js';
const list = (pre, ids) => ids.split(' ').filter(Boolean).map((id) => pre + id);
export const SOON = new Set([
  'kit:strap', // 捆货绳退役，留着数据给旧剧本
  'kit:dyna', // 退役：杂货铺不再发，保留旧编号和剧本
]);
/** 做好了没有：ready('shop', 'tea')。规则函数一律走这一句 */
export const ready = (kind, id) => !(kind === 'kit' && ITEMS[id]?.retired) && !SOON.has(`${kind}:${id}`);
