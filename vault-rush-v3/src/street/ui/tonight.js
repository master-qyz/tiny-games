// 今晚去哪（两张卡）和口袋页的外壳。里面那块是 ui/kit/night.js、panel.js，这里只管放在哪、镜头、返回和出发。
//   今晚页里点“换口袋”：口袋开在今晚页上面，关了接着挑，选的卡、接的委托都还在
import { h } from '../../core/util.js';
import { focus } from '../../core/focus.js';
import { L } from '../../i18n.js';
import { SHOP_IDS } from '../../data/street.js';
import { ensure } from '../../game/night.js';
import { icon } from '../../ui/icons.js';
import { mountKit } from '../../ui/kit/panel.js';
import { mountNight } from '../../ui/kit/night.js';
import { planOf } from '../town.js';

const px = (n, s) => `calc(${n}px + var(--${s}))`;
/** 口袋框：手机竖着是底部抽屉，横着贴右边，其余是右边一块卡 */
const kitBox = (w, hh) => (w < 560 ? { left: 0, right: 0, top: 'auto', bottom: 0, width: 'auto', height: `calc(max(${hh * .62}px, min(480px, ${hh - 60}px)) + var(--sb))`, '--kp-b': px(10, 'sb'), '--kp-r': '16px' } : hh < 480 ? { left: 'auto', right: 0, top: 0, bottom: 0, width: `calc(${w * .56}px + var(--sr))`, height: 'auto', '--kp-r': px(12, 'sr'), '--kp-b': px(4, 'sb') } : { left: 'auto', right: px(24, 'sr'), top: Math.max(20, (hh - Math.min(700, hh - 88)) / 2 - 10) + 'px', bottom: 'auto', width: '460px', height: Math.min(700, hh - 88) + 'px', '--kp-r': '16px', '--kp-b': '14px' });
const nightBox = (w, hh) => (w < 560 ? { left: '6px', right: '6px', top: px(56, 'st'), bottom: px(6, 'sb') } : hh < 480 ? { left: px(6, 'sl'), right: px(6, 'sr'), top: px(46, 'st'), bottom: 'max(4px, var(--sb))' } : { left: px(34, 'sl'), right: px(34, 'sr'), top: px(84, 'st'), bottom: px(26, 'sb') });
const put = (el, o) => { for (const k in o) k.startsWith('--') ? el.style.setProperty(k, o[k]) : (el.style[k] = o[k]); };

/** 口袋开着时：换了东西就把车身涂的字、HUD 都跟上 */
const changed = (S) => { S.state.touch(); S.live.kit = JSON.parse(JSON.stringify(S.state.d.kit)); const v = planOf(S.live).van; S.town.van.setLabel?.(v.name); S.hud.refresh(); };

export function mountKitPage(S) {
  const n = SHOP_IDS.filter((id) => !(S.state.d.street.shops[id] > 0)).length, box = h('div.kt-box'), tip = n ? h('p.kt-tip', L(`街上还有 ${n} 家店没开。`, `${n} ${n === 1 ? 'shop' : 'shops'} still dark.`)) : null; S.host.append(box); if (tip) S.host.append(tip); const size = (w, hh) => put(box, kitBox(w, hh)); size(S.engine.w, S.engine.h); S.cam.to('van', .6);
  const it = mountKit(box, { save: S.state.d, card: S.state.d.night.cards?.[S.pick] || null, onChange: () => changed(S), onClose: () => S.close(), onNo: () => S.audio.play('deny') }); return { el: box, size, refresh() {}, dispose() { it.dispose(); S.state.flushNow?.(); } };
}

export function mountTonight(S) {
  const { d } = S.state, cards = ensure(d) || d.night.cards; S.state.touch(); let sub = null; const box = h('div.nt-box'), title = h('h2.nt-t', L('今晚去哪？', 'Where to tonight?')), shut = h('button.sp-x.nt-x', { type: 'button', 'data-focus': 'shut', 'aria-label': L('回到街上', 'Back to the street'), onclick: () => S.close() }, icon('close')), wrap = h('div.nt', title, shut, box); S.host.append(wrap);
  const size = (w, hh) => { put(box, nightBox(w, hh)); if (sub) put(sub.box, kitBox(w, hh)); }; size(S.engine.w, S.engine.h); S.light.dim(1); S.cam.to('tonight', .7); for (const c of cards) S.game.prefetch('heist', c.place); // 那边要用的声音先合成着
  const it = mountNight(box, { save: d, cards, sel: Math.min(S.pick, cards.length - 1), onPick: (c) => { S.pick = Math.max(0, cards.findIndex((x) => x.id === c.id)); S.audio.play('tab'); S.game.prefetch('heist', c.place); }, onKit: () => kit(), onGo: (card, { take }) => S.depart(card, { take }) });
  // 今晚卡自己登记的那层没有“返回”，罩一层把 B / Esc 接住
  const off1 = focus.scope(wrap, { start: () => box.querySelector(`[data-focus="card${S.pick}"]`), back: () => S.close(), keys: { X: () => kit(), Y: () => { const f = document.activeElement?.closest?.('[data-card]'), i = +(f?.dataset.card ?? S.pick); box.querySelector(`[data-focus="job${i}"]`)?.click(); } } });
  function kit() { if (sub) return; S.audio.play('open'); const b = h('div.kt-box'), veil = h('div.nt-veil', { onclick: () => shutKit() }); S.host.append(veil, b); put(b, kitBox(S.engine.w, S.engine.h)); wrap.inert = true; sub = { box: b, veil, it: mountKit(b, { save: S.state.d, card: it.now(), onChange: () => changed(S), onClose: () => shutKit(), onNo: () => S.audio.play('deny') }) }; }
  function shutKit() { if (!sub) return; sub.it.dispose(); sub.box.remove(); sub.veil.remove(); sub = null; wrap.inert = false; S.state.flushNow?.(); S.audio.play('close'); it.refresh(); S.focusTo(box.querySelector('[data-focus=kit]')); }
  return { el: wrap, size, refresh() {}, get card() { return it.now(); }, dispose() { if (sub) shutKit(); off1(); it.dispose(); wrap.remove(); } };
}
