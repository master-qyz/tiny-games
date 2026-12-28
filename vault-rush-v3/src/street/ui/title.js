// 标题：标志、开始 / 继续、设置、语言、版本号。背景就是那条街，镜头在 scene.js 里慢慢摇。按了开始才放开场——浏览器在碰屏幕之前不让出声。
import { h } from '../../core/util.js';
import { L, LANG, Z, setLang } from '../../i18n.js';
import { titleLogo } from '../../ui/logo.js';
import { icon } from '../../ui/icons.js';
import { fullButton } from '../../ui/fullscreen.js';
import { version } from '../../../package.json';

export function mountTitle(S, { go }) {
  const { stat } = S.state.d, other = LANG === 'zh' ? 'en' : 'zh', start = h('button.btn.go.tt-go', { type: 'button', 'data-start': '', 'data-focus': 'start', onclick: () => go() }, stat.runs ? L(`继续 · 第 ${stat.runs + 1} 晚`, `Resume · Night ${stat.runs + 1}`) : L('开始', 'Play'));
  const el = h('div.tt', h('div.tt-logo', { 'aria-label': L('撒币大盗', 'Flat Broke Bandits') }, titleLogo()), h('div.tt-main', start), h('div.tt-row', h('button.sh-ib', { type: 'button', 'data-focus': 'gear', 'aria-label': L('设置', 'Settings'), onclick: () => S.settings() }, icon('gear')), h('button.sh-ib.tt-lang', { type: 'button', 'data-focus': 'lang', lang: other, 'aria-label': other === 'en' ? 'English' : Z('中'), onclick: () => setLang(other, () => S.state.flushNow?.()) }, other === 'en' ? 'EN' : Z('中')), fullButton(S.ctx, '.sh-ib')), h('small.tt-ver', 'v' + version));
  S.el.append(el); requestAnimationFrame(() => el.classList.add('in')); S.focusTo(start); return { el, dispose: () => el.remove() };
}
