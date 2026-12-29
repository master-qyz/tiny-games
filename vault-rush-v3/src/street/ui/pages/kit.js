// 道具：八种玩法、随手换着带的家伙。面板本体在 ui/kit/panel.js（三选一也用它），这里装进外壳，换了就让街上的车跟着变。
import { h } from '../../../core/util.js';
import { L } from '../../../i18n.js';
import { fix, kitName, crewList } from '../../../game/kit.js';
import { mountKit } from '../../../ui/kit/panel.js';
import { backfill, isNew, looked } from '../found.js';

export function kitPage(U, o = {}) {
  const { S, state } = U; backfill(state.d); const box = h('div.kitbox'), changed = () => { state.touch(); S.live.kit = JSON.parse(JSON.stringify(state.d.kit)); S.town.van.setLabel?.(kitName(state.d)); S.indoor?.sync(state.d); U.audio.play('click'); U.refresh(); }, card = () => { const c = state.d.night.cards?.[S.pick]; return c ? { ...c, take: !!S.takes?.has(c.id) } : null; };
  const K = mountKit(box, { save: state.d, card: card(), onChange: changed, onNo: () => U.audio.play('deny'), onSay: (t, bad) => U.ui.toast(t, bad ? 'bad' : 'info'), onShop: (id) => S.open('street', { id }), embed: true, news: { is: (id) => isNew(state.d, id), look: (id) => looked(state.d, id) && (state.touch(), true) } }); if (o.id) K.pick(o.id);
  return {
    pick(id) { K.pick(id); U.reveal(id); },
    title: L('道具', 'Gadgets'), sub: L('干活带的家伙，随时能换，不花钱', 'What you bring along. Swap any time, free'), body: K.el, cls: '.p-kit', start: K.start, keys: K.keys, back: K.back,
    note: () => { const k = fix(state.d, state.d.kit.sets[state.d.kit.cur]), n = crewList(k, state.d).length; return n > 1 ? L(`${n} 个伙计跟着`, `${n} crew along`) : ''; }, sync() {}, refresh: K.refresh, dispose: K.dispose,
  };
}
