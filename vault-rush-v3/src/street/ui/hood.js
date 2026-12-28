// 换帽兜：车库“装备”页最上面、灯会那一页里都用这一小条。手上只有一顶红的时候不出现。
// 换了当场生效：存档、车库里站着的那只、街上走着的那只一起换。
import { h } from '../../core/util.js';
import { L } from '../../i18n.js';
import { dressPlayer } from '../people/looks.js';
import { HOOD, hoods, outfit, wear } from '../lampbook.js';
import './lamps.css';

/** 街上那只猫照存档换身：只重拼它一个，别人不动。folk 给街上的人那一套 */
export function regown(folk, d) {
  if (!dressPlayer(outfit(d)) || !folk?.doll) return false;
  for (const n of folk.doll.near) if (n.key.startsWith('player')) n.key = ''; // 外形键没变，得让它重取一次
  folk.wield('player'); return true;
}
/** S 老街场景。返回一行 { el, sync }，只有一顶时返回 null；onwear 换完再叫一声 */
export function hoodRow(S, { onwear = null } = {}) {
  const { state, audio } = S, all = hoods(state.d); if (all.length < 2) return null;
  const btns = all.map((id) => h('button.lp-hood', { type: 'button', role: 'radio', 'data-focus': 'hood-' + id, style: { '--hue': HOOD[id].hue }, onclick: () => put(id) }, h('i'), HOOD[id].name));
  const el = h('div.lp-hoods', { role: 'radiogroup', 'aria-label': L('帽兜', 'Hood') }, h('b', L('帽兜', 'Hood')), btns), sync = () => btns.forEach((b, i) => { const on = all[i] === state.d.look.hood; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); });
  function put(id) { if (!wear(state.d, id)) return; state.touch(); audio.play('equip'); sync(); S.indoor?.sync(state.d); regown(S.folk, state.d); onwear?.(id); }
  sync(); return { el, sync };
}
