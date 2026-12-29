// 新买的东西，下一单一进门就说一声：“新背包：一趟 24 格”。东西在老街上买，用处在银行里，这一句把两头接上。
// 老街出发时叫 tell(game, d)：等破门演出走完、人能动了，在时钟底下的横条里一条一条念，每条停够念完的时间，不和地上的字叠在一起。
// 只说上次出门以后买的（game/eco.js 的 newly）。
import { h } from '../../core/util.js';
import { L } from '../../i18n.js';
import { boxOf } from '../../core/screen.js';
import { newly } from '../../game/eco.js';
import { icon } from '../../ui/icons.js';

/** 一次最多说几条、每条停几秒、两条之间隔几秒、最多等多久 */
const MAX = 3, STAY = 2.5, GAP = .35, LONG = 60;
/** → ['新背包：一趟 22 格', …]。升得最多的先说 */
export const words = (d) => newly(d).sort((a, b) => (b.to - b.from) - (a.to - a.from)).slice(0, MAX).map((n) => (n.key.startsWith('tal') ? L(`新本事 ${n.name}：${n.text}`, `New skill, ${n.name}: ${n.text}`) : n.from ? L(`${n.name} ${n.to} 级：${n.text}`, `${n.name} Lv. ${n.to}: ${n.text}`) : L(`新${n.name}：${n.text}`, `New ${n.name}: ${n.text}`)));
/** 左上角的圆章、右上角的暂停钮占着同一行（手机竖屏）：往下让，不压在它们身上。圆章过半秒才亮出招牌名，先按亮出来的宽度留 */
function clear(el, host) {
  const o = boxOf(host), at = (n) => { const q = boxOf(n); return { l: q.left - o.left, r: q.right - o.left, t: q.top - o.top, b: q.bottom - o.top }; }, others = [...host.querySelectorAll('.hh-chip, .pt-sheet, button')].filter((n) => !n.hidden).map((n) => { const q = at(n); return n.className.includes('hh-chip') ? { ...q, r: Math.max(q.r, q.l + 170) } : q; }).filter((q) => q.r > q.l && q.t < o.height * .4).sort((a, b) => a.t - b.t);
  const w = el.offsetWidth, k = el.offsetHeight, l = (o.width - w) / 2; let top = parseFloat(el.style.top);
  for (const q of others) if (q.r > l - 6 && q.l < l + w + 6 && q.b > top - 4 && q.t < top + k + 4) top = q.b + 8; el.style.top = Math.round(top) + 'px';
}
export function tell(game, list) {
  if (!list.length) return; const t0 = performance.now(), again = (s) => setTimeout(run, s * 1e3);
  const run = () => {
    const H = game.cur, at = game.name; if ((performance.now() - t0) / 1e3 > LONG || at === 'escape' || (at === 'street' && H?.mode === 'free')) return; // 等太久、已经开走了、又回到街上了：不说了
    if (at !== 'heist' || game.switching || game.paused || H.phase !== 'play' || H.ui?.bannerEl?.hidden === false || H.ui?.hud?.querySelector('.hh-radio:not([hidden]), .hh-mash:not([hidden])')) { again(.25); return; }
    const host = H.ui?.hud, el = host && h('div.said', { style: { top: Math.round((H.ui.floatTop || 96) + 12) + 'px' } }, icon('up'), h('span', list.shift())); if (!el) return; host.append(el); clear(el, host);
    // 靠近集装箱，舱单会临时展开。只在这条提示还在、舱单变大时再让一让。
    const sheet = host.querySelector('.pt-sheet'), watch = sheet && new ResizeObserver(() => clear(el, host)); watch?.observe(sheet);
    H.audio?.play('stepdone', { vol: .5 }); setTimeout(() => el.classList.add('bye'), STAY * 1e3); setTimeout(() => { watch?.disconnect(); el.remove(); }, STAY * 1e3 + 300); if (list.length) again(STAY + GAP);
  }; again(.25);
}
