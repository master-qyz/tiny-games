// 新到手的道具跟他说过没有。记在 save.seen['got:' + id]：没有 = 还没说过；1 = 弹过卡了，道具页上还没看；2 = 看过了。
// 没有就当没说过，所以存档不用升版本，默认值也没动。兔子一开始就在，不算。有哪些道具照旧现查（game/kit.js 的 owned），这里不记。
import { owned } from '../../game/kit.js';

const K = (id) => 'got:' + id, TOLD = 1, LOOKED = 2;
/** 加这个记号以前就能拿到的。旧存档里有它们不算新到手。冻住，以后放出新道具不用往里加 */
const BEFORE = 'mitts score tramp tray strap skates hammer horn dyna bear raccoon'.split(' ');
const mine = (d) => { const o = owned(d); return [...o.items, ...o.crew].filter((id) => id !== 'rabbit'); };
/** 哪一套里装着的，那就是会用了 */
const packed = (d, id) => d.kit.sets.some((s) => s && (s.items.includes(id) || s.crew.includes(id) || s.seat === id));

/** 旧存档第一次走到这儿：以前就有的、装着的、在银行里教过的，都算看过。补过一次就不再补。skip 正要弹大卡说的那几样 */
export function backfill(d, skip = []) { if (Object.keys(d.seen).some((k) => k.startsWith('got:'))) return; for (const id of mine(d)) if (!skip.includes(id) && (BEFORE.includes(id) || packed(d, id) || d.seen['kit.' + id])) d.seen[K(id)] = LOOKED; }
/** 到手了、还没跟他说过的 */
export const untold = (d) => mine(d).filter((id) => !d.seen[K(id)] && !packed(d, id));
/** 弹过卡了 */
export function told(d, ids) { for (const id of ids) d.seen[K(id)] ||= TOLD; }
/** 道具页上要不要贴“新” */
export const isNew = (d, id) => id !== 'rabbit' && (d.seen[K(id)] || 0) < LOOKED && !packed(d, id);
/** 点过、带上过。改了存档返回 true */
export function looked(d, id) { if (id === 'rabbit' || d.seen[K(id)] === LOOKED) return false; d.seen[K(id)] = LOOKED; return true; }
