// 幽灵拇指：半透明的拇指直接在一只小控件上演一遍正解。触屏是摇杆、轮柄、顿键；键盘与手柄换成要按的键。
import type { Tech } from '../core/types';
import { t } from '../i18n';
import { cls, h, sty } from './dom';
import { cap } from './dom-kit';
import { icon, techAct, TECH_STEPS } from './icons';
import { keyName } from './keymap';
import './ghost.css';
type Act = ReturnType<typeof techAct>;
const WORD: Record<Act, string> = { lean: t('LEAN|~action'), reel: t('REEL|~action'), give: t('GIVE|~action'), strike: t('STRIKE|~action'), off: t('HANDS OFF|~action'), ring: t('LEAN|~action') };
/** need 为要倾的方向（屏幕系，y>0 抬竿）。每步 1.1 秒，走完停半拍再来 */
export function ghost(tech: Tech, need: readonly [number, number] = [1, 0]) {
  const n = TECH_STEPS[tech].length, thumb = h('i.gh-t'), pad = h('div.gh-pad', null, h('u'), thumb), word = h('b.tt'), keys = h('div.gh-k'), el = h('div.gh', null, pad, h('div', null, word, keys)); let cur = -1;
  const set = (s: number) => {
    const a = techAct(tech, s); pad.className = `gh-pad a-${a}`; word.textContent = WORD[a]; const x = need[0], y = need[1]; keys.replaceChildren(...(a === 'strike' ? [cap(keyName('strike'), 'A')] : a === 'reel' ? [cap(keyName('reel'), 'RT')] : a === 'give' ? [cap(keyName('give'), 'LT')] : a === 'lean' ? [cap(keyName(Math.abs(x) >= Math.abs(y) ? (x < 0 ? 'left' : 'right') : y > 0 ? 'up' : 'down'), 'LS')] : a === 'ring' ? [cap(`${keyName('up')}${keyName('right')}${keyName('down')}${keyName('left')}`, 'LS')] : [icon('off')]));
  };
  set(0);
  return { el, tick(T: number) {
    const u = T / 1.1, s = Math.floor(u) % n, k = u % 1; if (s !== cur) { cur = s; set(s); } const a = techAct(tech, s), e = k < 0.35 ? k / 0.35 : k > 0.85 ? (1 - k) / 0.15 : 1, q = e * e * (3 - 2 * e); let x = 0, y = 0, sc = 1;
    if (a === 'lean') { x = need[0] * 34 * q; y = -need[1] * 34 * q; } else if (a === 'ring') { x = Math.sin(T * 5) * 32; y = -Math.cos(T * 5) * 32; } else if (a === 'reel') y = 10 + 22 * q; else if (a === 'give') y = -10 - 22 * q; else if (a === 'strike') sc = k > 0.4 && k < 0.6 ? 0.8 : 1.12;
    sty(thumb, 'transform', `translate(${x.toFixed(1)}%, ${y.toFixed(1)}%) scale(${sc.toFixed(2)})`); cls(pad, 'down', a === 'strike' ? k > 0.4 && k < 0.6 : a !== 'off' && q > 0.5);
  } };
}
