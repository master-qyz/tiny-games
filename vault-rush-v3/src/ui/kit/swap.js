// 换上一件、挤下来一件，又反悔了：拿出来的时候把挤下来的放回原来那一格。
// 只在这次打开网页期间记着，不进存档。口袋怎么放、放不放得下仍然只问 game/kit.js。
import { CREW } from '../../data/kit.js';
import { canAdd, take } from '../../game/kit.js';

const MEMO = new WeakMap(), book = (save) => MEMO.get(save) || MEMO.set(save, {}).get(save), key = (save, id) => save.kit.cur + ':' + id;
/** 记一笔：为了放进 id，从 before 这份口袋里换下了 drop 这几样 */
export function swapped(save, before, id, drop) { const b = book(save), k = key(save, id); if (drop.length) b[k] = { items: before.items.slice(), crew: before.crew.slice(), drop: drop.slice() }; else delete b[k]; }
/** 把 id 拿出来：{ kit 拿好的口袋, back:[跟着回来的] }。空出来的格子后来放了别的，放不下的就不勉强；今晚带不了的（forbid）也不放 */
export function undo(save, kit, id, forbid = []) {
  const m = book(save)[key(save, id)], out = take(kit, id), back = []; delete book(save)[key(save, id)]; if (!m) return { kit: out, back };
  for (const x of [...m.items, ...m.crew]) {
    if (!m.drop.includes(x) || forbid.includes(x)) continue; const r = canAdd(save, out, x); if (!r.ok || r.drop.length) continue; // 不为了它再挤别人
    const [list, was] = x in CREW ? [out.crew, m.crew] : [out.items, m.items], before = was.slice(0, was.indexOf(x)).findLast((q) => list.includes(q)); list.splice(before ? list.indexOf(before) + 1 : 0, 0, x); back.push(x);
  } return { kit: out, back };
}
