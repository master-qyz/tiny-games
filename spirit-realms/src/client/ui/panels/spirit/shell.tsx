/** 灵卷：灵阵 / 灵兽 / 图鉴 共用的全屏外壳与小部件 */
import type { ComponentChildren } from 'preact';
import type { Element, LoadoutSlot } from '../../../../shared/types';
import { ELEMENT_INFO } from '../../../../shared/data/elements';
import { cx } from '../../kit';
import { GLYPH } from './calc';
import './spirit.css';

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
