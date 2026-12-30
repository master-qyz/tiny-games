// 老街和收集的进度：几处修好了、哪几套凑齐了、金猫什么样；下一单回来哪些工地落成。全部现算，不另存。
import { SHOPS, SHOP_IDS, PLAZA, RELICS, SETS, PART_IDS } from '../data/street.js';
import { STREET, KIT, ECO } from '../data/tune.js';
import { ready } from '../data/ready.js';

// 找回来当晚就开门，付钱修好后才算永久拥有。车库原本就亮着，发动机修好才算二级。
export const repairLevel = (id) => id === 'garage' ? 2 : 1;
export const litLevel = (d,id) => Math.max(shopLv(d,id), d.relics.home[SHOPS[id].relic] ? 1 : 0);
// 二级新零件交货的那晚，发牌留白。可同时做一处摆设。
export const delivery = (d) => d.street.build.some((b) => b.k === 'shop' && b.to === 2 && b.on <= d.stat.runs + 1);
export const again = (d,id) => !d.street.loan && shopLv(d,id) < repairLevel(id) && !!d.street.returned[id] && d.stat.runs - d.street.returned[id] >= KIT.lendAgain;
// 先亮本晚的主入口。柜子里有东西时，在空下来的第一晚露出收藏。
export function tabs(d) {
  const s = d.street, old = d.story.ch > 1, n = d.stat.runs;
  return ['job','gear', (old || n >= ECO.vanAt) && 'van', (old || n >= ECO.skillAt) && 'skill', (old || s.shops.noodle || d.relics.home.pot) && 'street', (old || s.shops.noodle || d.story.seen['new.wok']) && 'kit', (d.seen['finds'] || old && (d.stat.jack || Object.keys(d.relics.home).length || Object.keys(d.story.got).length)) && 'trophy'].filter(Boolean);
}
export const shopLv = (d, id) => d.street.shops[id] || 0;
/** 街修好几处：八家店的级数 + 广场上的东西，满 40，只增不减。快搬公司开局就算 1 处；上线以后才有的两样不算 */
export const sites = (d) => SHOP_IDS.reduce((a, id) => a + shopLv(d, id), 0) + Object.keys(d.street.plaza).filter((id) => PLAZA[id] && !PLAZA[id].later).length;
/** 广场中间那只猫：装上了哪几件真货、纸箱猫在不在、第几单回家的（0 = 还没） */
export const cat = (d) => ({ parts: PART_IDS.filter((id) => d.story.got[id]), box: d.stat.runs > 0 && !d.story.home, home: d.story.home });
/** 凑齐了哪几套：['band', …] */
export const sets = (d) => Object.keys(SETS).filter((id) => SETS[id].items.every((r) => d.relics.home[r]));
/** 工地：{ list 正在盖的, max 一晚最多几处, free 还能开几处 } */
export const queue = (d) => { const max = d.story.ended ? STREET.siteMaxAfter : STREET.siteMax, list = d.street.build; return { list, max, free: Math.max(0, max - list.length) }; };
/**
 * 回街揭幕：到点的工地落成、店升三级、送的和搬回来的东西摆上广场，每样往 street.show 推一条。no = 刚打完的是第几单
 * 看的都是“现在有没有”，叫两次只推一次。被抓、空车、中途退出回来也照样盖好
 */
export function landed(d, no = d.stat.runs + 1) {
  const st = d.street, n0 = st.show.length, set = (id, at) => { st.plaza[id] = { at, on: no }; st.show.push({ k: 'plaza', id, at }); };
  for (const b of st.build.filter((x) => x.on <= no)) {
    st.build.splice(st.build.indexOf(b), 1); if (b.k === 'plaza') { if (!st.plaza[b.id]) set(b.id, b.at); continue; }
    const from = shopLv(d, b.id), to = b.to; if (to > from) { st.shops[b.id] = to; st.show.push({ k: 'shop', id: b.id, from, to }); }
  }
  for (const id of Object.keys(PLAZA)) { const p = PLAZA[id]; if (!st.plaza[id] && ready('plaza', id) && (p.gift ? d.special.done[p.gift] : p.relic && RELICS[p.relic].home === 'plaza' && d.relics.home[p.relic])) set(id, 0); }
  return st.show.slice(n0);
}
