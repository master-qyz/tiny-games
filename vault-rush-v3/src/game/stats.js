// 属性表：BODY 打底 → 装备、货车盖上去 → 技能 → 店和摆设 → 第五章起送绞盘 → 口袋（applyKit）改。
// 出发那一刻算一次放进 run.stats，这一单不再变；要临时改快慢用 S.mult，别改这里。读的人只许用 STAT_IDS 里有的名字。
import { BODY, ECO, PERK, SHOPUP, TAL } from '../data/tune.js';
import { GEAR, GEAR_IDS } from '../data/gear.js';
import { PLAZA } from '../data/street.js';
import { applyKit } from './kit.js';

/** 没有任何升级的样子：身体和车的底（tune/body.js），加上卖价、经验这些成长才有的几样（tune/eco.js 的 PERK） */
export const BASE = { ...BODY, ...PERK };
export const STAT_IDS = Object.keys(BASE);
/** 广场上几样摆设在给钱 */
export const decor = (d) => Object.keys(d.street.plaza).filter((id) => PLAZA[id]).length;

/** 技能。t(id) 学到第几级 */
function skill(st, tal) {
  const t = (id) => tal[id] || 0; st.loadSlow *= 1 - TAL.power.slow * t('power'); st.bagCap += TAL.power.bag * t('power'); st.comboRate += TAL.combo.rate * t('combo'); st.throwRange *= 1 + TAL.arm.range * t('arm'); if (t('arm') >= TAL.arm.two) st.sackMax++; st.sell += TAL.apprais.sell * t('apprais');
  st.noise *= 1 - TAL.calm.noise * t('calm'); st.guardSpeed *= 1 - TAL.stall.speed * t('stall'); st.waveGap *= 1 + TAL.stall.gap * t('stall'); st.lockZone *= 1 + TAL.luck.zone * t('luck'); if (t('luck') >= TAL.luck.pin) st.lockPins--; st.stamina *= 1 + TAL.escape.stamina * t('escape'); st.stun *= 1 - TAL.escape.stun * t('escape');
  st.handling += TAL.drift.turn * t('drift'); st.nearBonus += TAL.near.pay * t('near'); st.nitroGain += TAL.near.pay * t('near'); st.starPay += TAL.outlaw.star * t('outlaw'); st.keep += TAL.insure.keep * t('insure');
}
/** 店的长期好处、摆设的一点点 */
function town(st, d) {
  const u = (id, k) => SHOPUP[id][k][Math.min(d.street.shops[id] || 0, 3)]; st.vanSlots += u('garage', 'vanSlots'); st.stamina *= 1 + u('noodle', 'stamina'); st.timeBonus += u('tea', 'timeBonus'); st.sell += u('grocer', 'sell') + decor(d) * ECO.site;
  st.xpRate += u('barber', 'xpRate'); st.keep += u('laundry', 'keep'); st.art += u('gallery', 'art'); st.crewRate += u('club', 'crewRate');
}
/** kit = 归一化过的口袋（kit.fix 的结果）；给 null = 空着口袋是什么样（车库里给玩家看用） */
export function stats(d, kit = null) {
  const st = { ...BASE }; for (const id of GEAR_IDS) { const eff = GEAR[id].eff, lv = d.gear[id] || 0; for (const k in eff) st[k] = eff[k][Math.min(lv, eff[k].length - 1)]; }
  skill(st, d.tal); town(st, d); st.keep = Math.min(.95, st.keep);
  st.hasWinch = d.story.ch >= 5; // 金像从博物馆起才有，绞盘跟着送，不单卖
  return kit ? applyKit(st, kit, d) || st : st;
}
