// 新买的东西，下一单一进门就说一声：“新背包：一趟 22 格”。东西在老街上买，用处在银行里，这一句把两头接上。
// 老街出发时叫 tell(game, d)：等破门演出走完、人能动了，在头顶上一条条飘出来。只说上次出门以后买的（game/eco.js 的 newly）。
import { L } from '../../i18n.js';
import { newly } from '../../game/eco.js';

/** 一次最多说几条、隔几秒、最多等多久 */
const MAX = 3, GAP = 1.5, LONG = 60;
/** → ['新背包：一趟 22 格', …]。升得最多的先说 */
export const words = (d) => newly(d).sort((a, b) => (b.to - b.from) - (a.to - a.from)).slice(0, MAX).map((n) => (n.key.startsWith('tal') ? L(`新本事 ${n.name}：${n.text}`, `New skill, ${n.name}: ${n.text}`) : n.from ? L(`${n.name} ${n.to} 级：${n.text}`, `${n.name} Lv. ${n.to}: ${n.text}`) : L(`新${n.name}：${n.text}`, `New ${n.name}: ${n.text}`)));
export function tell(game, list) {
  if (!list.length) return; const t0 = performance.now(), again = (s) => setTimeout(run, s * 1e3);
  const run = () => {
    const H = game.cur, at = game.name; if ((performance.now() - t0) / 1e3 > LONG || at === 'escape' || (at === 'street' && H?.mode === 'free')) return; // 等太久、已经开走了、又回到街上了：不说了
    if (at !== 'heist' || game.switching || game.paused || H.phase !== 'play') { again(.25); return; }
    H.floatP?.(list.shift(), 'gold', 1); H.audio?.play('stepdone', { vol: .5 }); if (list.length) again(GAP);
  }; again(.25);
}
