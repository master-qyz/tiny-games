/** 触屏随手键的共用状态：开没开、玩家挑定的那样、进秘境与存箱子时哪些留在身上。界面在 quick.tsx */
import { signal } from '@preact/signals';
import { getItem } from '../../../shared/data';
import type { ItemDef } from '../../../shared/types';
import type { App } from '../../app';
import { getLocal, setLocal } from '../../net/saves';
import { vh, vw } from '../local';
import { bestFood, bestMed, foodsOf, medsOf } from './pick';
export { packable } from './pick';

type Bag = readonly ({ id: string; n: number } | null)[];
export const quickOn = (a: Pick<App, 'settings'>) => a.settings.touch.value && !!a.settings.quick?.value;
/** 横握时功能键收成了一个 */
export const fanOn = (a: Pick<App, 'settings'>) => a.settings.touch.value && !!a.settings.fan?.value && vw.value >= vh.value;
/** 长按换过的那样，记在本机 */
export const fav = signal(getLocal<{ food?: string; med?: string }>('quick', {}));
export const setFav = (k: 'food' | 'med', id: string) => { fav.value = { ...fav.value, [k]: id }; setLocal('quick', fav.value); };
/** 这样东西归哪枚键管 */
export const keyOf = (d: ItemDef | undefined): 'food' | 'med' | null => !d ? null : d.cat === 'food' && d.food ? 'food' : d.cat === 'potion' && (d.food || d.use === 'heal') ? 'med' : null;
/** 「全部存入」时留在身上的：两枚键上摆着的、契符、手里拿着的种子 */
export function keepList(a: App): string[] {
  const s = a.store, v = s.vit.value, bag = s.bag.value, hand = s.hotSel.value >= 0 ? s.hot.value[s.hotSel.value] : null; if (!v) return []; return [bestFood(foodsOf(bag), v, fav.value.food)?.id, bestMed(medsOf(bag), v, fav.value.med)?.id, hand, ...bag.map(b => b && getItem(b.id)?.talisman ? b.id : null)].filter((x): x is string => !!x);
}
