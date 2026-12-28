/** 工具收进身上：不论从哪儿得来（制作、拾取、箱子、奖励、集市、老存档），一律记进 kit，不留在格子里 */
import type { ItemStack } from '../../../shared/types';
import type { PlayerEnt } from '../../ents';
import { getItem } from '../../../shared/data';
import { gotTool, hasTool, learn, toolOf } from '../../../shared/kit';
import { gameOf, svc } from '../../services';

/** 收下 n 件工具，返回是否为工具。已有同阶或更好的：多出来的按标价折成灵玉，不白丢 */
export function absorb(p: PlayerEnt, id: string, n = 1): boolean {
  const d = getItem(id); if (!d || !toolOf(id)) return false; let more = Math.max(1, Math.floor(n));
  if (learn(p.save.kit ??= {}, id)) { more--; gameOf(p).dirty(p, 'profile'); svc.toast(p, gotTool(d), 'epic'); }
  if (more > 0 && d.value > 0) { svc.addJade(p, d.value * more); svc.toast(p, `已有同样好使的工具，多出的${d.name}折成灵玉 ${d.value * more}`, 'info'); }
  return true;
}
/** 把一组格子里的工具都收进身上；only=只收能派上用场的（别人的箱子里，用不上的先留着）。返回是否动过 */
export function sweep(p: PlayerEnt, l: (ItemStack | null)[], only = false): boolean {
  let hit = false; for (let i = 0; i < l.length; i++) { const s = l[i]; if (!s || !toolOf(s.id) || (only && hasTool(p.save.kit, s.id))) continue; const n = only ? 1 : s.n; absorb(p, s.id, n); if ((s.n -= n) <= 0) l[i] = null; hit = true; } return hit;
}
