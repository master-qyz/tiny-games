// 两场购买演出（vanShow 改装、gearShow 换装）共用的小件：称号横幅贴着 3D 空白区放，铭牌上“下一个新样”的提示。
import { GEAR } from '../data/gear.js';
import { L } from '../i18n.js';

/** 称号提升的横幅：只占 3D 空白区的上沿，不盖住商店条目，也不压在正在换装的主角 / 货车身上。left：画面扁长时缩到左半边（主角站在右边） */
export function rankBanner(g, name, sub, ms, left = false) {
  const { ui } = g.ctx, r = g.rig.rect; ui.banner(name, sub, 'gold rankup', ms); if (!r) return;
  const wide = r.w > r.h * 1.35, half = left && wide, w = half ? r.w * 0.5 : r.w, S = ui.bannerEl.style, fs = Math.round(Math.min(52, w / (name.length + 1.6), r.h * (wide ? 0.13 : 0.075)));
  S.setProperty('--bx', `${Math.round(r.x)}px`); S.setProperty('--bw', `${Math.round(w)}px`); S.setProperty('--by', `${Math.round(r.y + (half ? r.h * 0.2 : wide ? 4 : 10))}px`); S.setProperty('--bf', `${Math.max(24, fs)}px`);
}

/** 下一次换样：还没买满、这一章能买的里面最便宜的那一级，返回它的外形名；没有就空串 */
export function nextLook(d, ids) {
  let best = '', k = Infinity; for (const id of ids) { const g = GEAR[id], lv = d.gear[id] || 0; if (!g || lv >= g.max || g.ch[lv] > d.story.ch || g.price[lv] >= k) continue; k = g.price[lv]; best = g.look[lv]; } return best;
}
/** 铭牌小字：平时说下一样换什么，全买齐了、要等下一章的各说各的 */
export const nextLine = (d, ids) => { const n = nextLook(d, ids); return n ? L(`下个新样 · ${n}`, `Next look: ${n}`) : ids.some((id) => GEAR[id] && (d.gear[id] || 0) < GEAR[id].max) ? L('更多的等下一章', 'More next chapter') : L('齐了', 'Complete'); };
/** 刚买下一样时的小字 */
export const gotLine = (id, n) => L(`换新样 · ${GEAR[id].name} ${n} 级`, `New look: ${GEAR[id].name} Lv.${n}`);
