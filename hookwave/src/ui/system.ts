// 系统态：画面丢失、存储写不进、存档在别的标签页里更新了。一句话、一颗按钮，盖在一切之上；画面可能已经没了，所以不用任何 canvas。
import { t } from '../i18n';
import { h } from './dom';
import { btn } from './dom-kit';
import { live } from './string';
import './system.css';
export type SystemKind = 'lost' | 'stale' | 'full';
const TEXT: Record<SystemKind, () => [string, string, string]> = {
  lost: () => [t('The picture is gone'), t('Your device took the graphics away. Your game is saved.'), t('Reload')],
  stale: () => [t('Playing in another tab'), t('This game has moved on in another tab. This tab has stopped saving.'), t('Load the newer game')],
  full: () => [t('Could not save'), t('The browser storage is full or blocked. Copy your save so you do not lose it.'), t('Open saves')],
};
let on: HTMLElement | null = null;
/** 同一时刻只有一张；严重的顶掉轻的。go 缺省为重新载入 */
export function systemCard(root: HTMLElement, kind: SystemKind, go: () => void = () => location.reload()): () => void {
  if (on?.dataset.k === kind || on?.dataset.k === 'lost') return () => undefined; on?.remove(); const [a, b, c] = TEXT[kind](), off = () => { el.remove(); if (on === el) on = null; }, cut = kind === 'lost', strs = (cut ? ['a', 'b'] : ['']).map((c) => h('div.sys-s', { class: c }, live({ pin: false, rest: true, amp: 0.3, wave: 0.7 }).el));
  const el = h('div.sys', { class: cut ? 'cut' : '', 'data-k': kind, role: 'alertdialog', 'aria-label': a }, strs, h('div.sys-in', null, h('h2.tt', null, a), h('p', null, b), btn(c, () => { off(); go(); }, { kind: 'main', first: true, id: 'sys' })));
  // 开着时键盘只归它：Enter 与空格就是那颗按钮
  el.addEventListener('keydown', (e) => e.stopPropagation()); on = el; root.append(el); el.querySelector('button')?.focus(); return off;
}
