// 两场购买演出（vanShow 改装、gearShow 换装）共用的小件：称号横幅贴着 3D 空白区放，铭牌上“下一个新样”的提示。
import { GEAR } from '../data/gear.js';
import { L } from '../i18n.js';

/** 称号提升的横幅：只占 3D 空白区的上沿，不盖住商店条目，也不压在正在换装的主角 / 货车身上。left：画面扁长时缩到左半边（主角站在右边） */
export function rankBanner(g, name, sub, ms, left = false) {
  const { ui } = g.ctx, r = g.rig.rect; ui.banner(name, sub, 'gold rankup', ms); if (!r) return;
  const wide = r.w > r.h * 1.35, half = left && wide, w = half ? r.w * 0.5 : r.w, S = ui.bannerEl.style, fs = Math.round(Math.min(52, w / (name.length + 1.6), r.h * (wide ? 0.13 : 0.075)));
  S.setProperty('--bx', `${Math.round(r.x)}px`); S.setProperty('--bw', `${Math.round(w)}px`); S.setProperty('--by', `${Math.round(r.y + (half ? r.h * 0.2 : wide ? 4 : 10))}px`); S.setProperty('--bf', `${Math.max(24, fs)}px`);
}

/** 下一次换样：再升几级就换、离得最近的那一样（一样近就挑便宜的）→ { id, name 新样子叫什么, need 还差几级 } | null 全换齐了 */
export function nextLook(d, ids) {
  let best = null, k = Infinity; for (const id of ids) { const g = GEAR[id]; if (!g) continue; const lv = d.gear[id] || 0, i = g.at.findIndex((x) => x > lv); if (i < 0) continue; const w = (g.at[i] - lv) * 1e9 + g.price[lv]; if (w < k) { k = w; best = { id, name: g.look[i], need: g.at[i] - lv }; } } return best;
}
/** 铭牌小字：平时说下一样换什么、还差几级；全齐了说齐了 */
export const nextLine = (d, ids) => { const n = nextLook(d, ids); return !n ? L('全换齐了', 'Complete') : n.need > 1 ? L(`再升 ${n.need} 级换新样 · ${n.name}`, `${n.need} levels to ${n.name}`) : L(`下一级换新样 · ${n.name}`, `Next level: ${n.name}`); };
/** 刚买下一级时的小字：正好换样的那一级要说出来 */
export const gotLine = (id, n) => (GEAR[id].at.includes(n) ? L(`换新样 · ${GEAR[id].name} ${n} 级`, `New look: ${GEAR[id].name} Lv.${n}`) : L(`${GEAR[id].name} ${n} 级`, `${GEAR[id].name} Lv.${n}`));
