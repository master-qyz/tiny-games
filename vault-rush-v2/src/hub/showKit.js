// 两场购买演出（vanShow 改装、gearShow 换装）共用的小件：称号横幅贴着 3D 空白区放，铭牌上“下一个新样”的提示。
import { nextStage } from '../data/stages.js';

/** 称号提升的横幅：只占 3D 空白区的上沿，不盖住商店条目，也不压在正在换装的主角 / 货车身上。left：画面扁长时缩到左半边（主角站在右边） */
export function rankBanner(g, name, sub, ms, left = false) {
  const { ui } = g.ctx, r = g.rig.rect; ui.banner(name, sub, 'gold rankup', ms); if (!r) return;
  const wide = r.w > r.h * 1.35, half = left && wide, w = half ? r.w * 0.5 : r.w, S = ui.bannerEl.style, fs = Math.round(Math.min(52, w / (name.length + 1.6), r.h * (wide ? 0.13 : 0.075)));
  S.setProperty('--bx', `${Math.round(r.x)}px`); S.setProperty('--bw', `${Math.round(w)}px`); S.setProperty('--by', `${Math.round(r.y + (half ? r.h * 0.2 : wide ? 4 : 10))}px`); S.setProperty('--bf', `${Math.max(24, fs)}px`);
}

/** 离得最近的下一次变样：先比还差几级，再比价钱；没上架的不算。全换完了返回空串 */
export function nextLook(state, ids) {
  let best = null, k = Infinity;
  for (const id of ids) {
    const lv = state.lvl('up', id), n = nextStage(id, lv); if (!n || !state.isListed('up', id) || state.isMax('up', id)) continue;
    const q = (n.lv - lv) * 1e15 + state.cost('up', id); if (q < k) { k = q; best = n; }
  }
  return best?.name || '';
}
