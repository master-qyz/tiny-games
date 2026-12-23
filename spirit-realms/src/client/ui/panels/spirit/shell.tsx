/** 灵卷：灵阵 / 灵兽 / 图鉴 共用的全屏外壳与小部件 */
import type { ComponentChildren } from 'preact';
import type { App } from '../../../app';
import type { Element, LoadoutSlot } from '../../../../shared/types';
import { ELEMENT_INFO } from '../../../../shared/data/elements';
import { cx } from '../../kit';
import { Ico, Key } from '../../icons';
import { touch } from '../../local';
import { GLYPH } from './calc';
import './spirit.css';

export type Page = 'array' | 'beasts' | 'codex';
const NAV: [Page, string, string][] = [['array', '灵阵', 'K'], ['beasts', '灵兽', 'O'], ['codex', '图鉴', 'L']];
export function Folio({ app, page, close, head, tools, children, class: c }: { app: App; page: Page; close: () => void; head?: ComponentChildren; tools?: ComponentChildren; children?: ComponentChildren; class?: string }) {
  return <section class={cx('folio', 'p-' + page, c)} role="dialog" aria-label={NAV.find(n => n[0] === page)![1]}>
    <Hills />
    <header class="f-head"><nav>{NAV.map(([id, n, k]) => <button key={id} class={cx('f-nav', id === page && 'act')} aria-current={id === page ? 'page' : undefined} onClick={() => { if (id !== page) app.ui.open(id); }}>{n}{id !== page && !touch.value && <Key k={k} sm />}</button>)}</nav>
      <div class="f-mid">{head}</div><div class="f-tools">{tools}</div><button class="f-x" onClick={close} aria-label="关闭"><Ico id="close" size={20} /></button></header>
    {children}
  </section>;
}
/** 远山淡影 */
const Hills = () => <svg class="f-hills" viewBox="0 0 1600 420" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><path d="M0 250C90 236 140 160 220 168 300 176 330 236 410 214 500 190 540 92 640 96 730 100 760 190 850 196 940 202 990 120 1080 128 1170 136 1200 220 1290 214 1390 208 1450 140 1600 170V420H0Z" fill="#17383a" /><path d="M0 316C110 300 170 236 270 244 360 251 400 312 500 304 610 295 660 214 770 222 860 228 900 300 1000 300 1110 300 1160 232 1270 240 1380 248 1440 312 1600 288V420H0Z" fill="#143133" /><path d="M0 372C140 352 230 312 350 322 480 333 560 376 700 366 840 356 920 306 1060 314 1200 322 1300 372 1600 344V420H0Z" fill="#112a2c" /></svg>;
/** 元素圆印 */
export const ElDot = ({ el, size = 20 }: { el: Element; size?: number }) => <i class="f-dot" style={{ '--c': ELEMENT_INFO[el].color, '--d': ELEMENT_INFO[el].dark, width: size, height: size, fontSize: size * 0.6 }}>{ELEMENT_INFO[el].name}</i>;
/** 朱砂方印：阵位字 */
export const Seal = ({ s, t, size = 22 }: { s?: LoadoutSlot; t?: string; size?: number }) => <i class="f-seal" style={{ width: size, height: size, fontSize: size * 0.66 }}>{t ?? GLYPH[s!]}</i>;
/** 数值与变化：a 为现值，b 为预演值 */
export function Delta({ a, b, f = (n: number) => String(Math.round(n)), low, unit }: { a?: number; b: number; f?: (n: number) => string; low?: boolean; unit?: string }) {
  const same = a === undefined || f(a) === f(b); return <span class={cx('f-delta', !same && ((b > a!) !== !!low ? 'up' : 'down'))}>{!same && <s>{f(a!)}</s>}<b>{f(b)}</b>{unit && <small>{unit}</small>}</span>;
}
export const n1 = (v: number) => String(Math.round(v * 10) / 10);
export const pct = (v: number) => `${Math.round(v * 1000) / 10}%`;
export const Head = ({ children, right }: { children?: ComponentChildren; right?: ComponentChildren }) => <h4 class="f-h">{children}{right !== undefined && <span>{right}</span>}</h4>;
