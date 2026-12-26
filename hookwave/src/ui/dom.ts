// 最小 DOM 工具：h() 建元素；txt/sty/cls 带缓存，每帧随便调也只在值变时才碰 DOM。
import { T, locale } from '../i18n';
import './theme.css'; // 放在最底层，保证它先于各处样式：复位规则与「.x button」同权重，谁后到谁赢
type Kid = Node | string | number | null | undefined | false | Kid[];
type Props = { [k: string]: unknown; class?: string; style?: string | Partial<Record<string, string | number>> };
/** h('button.btn.is-main', { onclick, 'data-f': 1 }, '确定')；标签名后可直接跟类名 */
export function h<K extends keyof HTMLElementTagNameMap = 'div'>(tag: K | `${K}.${string}`, props?: Props | null, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const [name, ...cls] = (tag as string).split('.'), e = document.createElement(name || 'div');
  if (cls.length) e.className = cls.join(' ');
  if (props) apply(e, props);
  add(e, kids); return e as HTMLElementTagNameMap[K];
}
export function add(e: Node, kids: Kid[]) { for (const k of kids) { if (k === null || k === undefined || k === false) continue; if (Array.isArray(k)) add(e, k); else e.appendChild(typeof k === 'object' ? k : document.createTextNode(String(k))); } }
function apply(e: HTMLElement, p: Props) {
  for (const k in p) {
    const v = p[k]; if (v === undefined || v === null || v === false) continue;
    if (k === 'class') e.className += (e.className ? ' ' : '') + String(v);
    else if (k === 'style') { if (typeof v === 'string') e.style.cssText = v; else for (const s in v as object) { const x = String((v as Record<string, unknown>)[s]); if (s.startsWith('--')) e.style.setProperty(s, x); else (e.style as unknown as Record<string, string>)[s] = x; } }
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'html') e.innerHTML = String(v);
    else e.setAttribute(k, v === true ? '' : String(v));
  }
}
/** 由 SVG 源码建元素（源码只来自本项目，不接外部文本） */
export function svg(src: string, cls = ''): SVGSVGElement { const t = document.createElement('template'); t.innerHTML = src.trim(); const e = t.content.firstElementChild as SVGSVGElement; if (cls) e.setAttribute('class', cls); return e; }
type Memo = { __m?: Record<string, unknown> };
const memo = (e: Element, k: string, v: unknown) => { const m = ((e as unknown as Memo).__m ??= {}); if (m[k] === v) return false; m[k] = v; return true; };
export const txt = (e: Element, s: string | number) => { if (memo(e, 't', s)) e.textContent = String(s); };
export const sty = (e: HTMLElement | SVGElement, k: string, v: string | number) => { if (memo(e, 's' + k, v)) e.style.setProperty(k, String(v)); };
export const cls = (e: Element, c: string, on: boolean) => { if (memo(e, 'c' + c, on)) e.classList.toggle(c, on); };
export const attr = (e: Element, k: string, v: string) => { if (memo(e, 'a' + k, v)) e.setAttribute(k, v); };
export const empty = (e: Element) => { e.textContent = ''; return e; };
/** 重放 CSS 动画 */
export function replay(e: HTMLElement | SVGElement, c: string) { e.classList.remove(c); void (e as HTMLElement).offsetWidth; e.classList.add(c); }
export const wait = (sec: number) => new Promise<void>((r) => setTimeout(r, sec * 1000));
/** 千分位；十万以上收成 128K 这样的短写，按当前语言 */
let nfL = '', nfC: Intl.NumberFormat | null = null, nfN: Intl.NumberFormat | null = null;
export const num = (n: number) => { if (nfL !== locale()) { nfL = locale(); nfC = new Intl.NumberFormat(nfL, { notation: 'compact', maximumFractionDigits: 1 }); nfN = new Intl.NumberFormat(nfL, { maximumFractionDigits: 0, useGrouping: 'min2' } as Intl.NumberFormatOptions); } return (Math.abs(n) >= 1e5 ? nfC! : nfN!).format(Math.abs(n) < 0.5 ? 0 : n); };
/** 长度与重量的单位由设置决定，index.ts 在设置变化时改 */
let imperial = false; export const setUnits = (u: 'metric' | 'imperial') => { imperial = u === 'imperial'; };
const dig = (x: number) => +(x < 10 ? x.toFixed(2) : x < 100 ? x.toFixed(1) : Math.round(x));
export const lenText = (m: number) => {
  if (imperial) { const i = m / 0.0254, f = i / 12, r = Math.round(i); return i < 24 ? T`${+i.toFixed(1)} in` : f < 20 ? T`${Math.floor(r / 12)} ft ${r % 12} in` : f < 5280 ? T`${num(f)} ft` : T`${dig(f / 5280)} mi`; }
  return m < 1 ? T`${Math.round(m * 100)} cm` : m < 1000 ? T`${dig(m)} m` : T`${dig(m / 1000)} km`;
};
export const massText = (kg: number) => {
  if (imperial) { const p = kg / 0.45359237; return p < 1 ? T`${Math.max(1, Math.round(p * 16))} oz` : p < 2000 ? T`${dig(p)} lb` : T`${num(p / 2000)} tons`; }
  return kg < 1 ? T`${Math.max(1, Math.round(kg * 1000))} g` : kg < 1000 ? T`${dig(kg)} kg` : T`${num(kg / 1000)} t`;
};
/** 水深、距离：整数就够 */ export const depthText = (m: number) => (imperial ? T`${Math.round(m / 0.3048)} ft` : T`${Math.round(m)} m`);
export const speedText = (ms: number) => T`${Math.round(Math.abs(ms) * 1.94384)} kn`;
export const pctText = (x: number) => T`${Math.round(x * 100)}%`;
export const clock = (t: number) => { const m = Math.floor((((t % 24) + 24) % 24) * 60); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
/** 时长：3 h 24 min / 12 min / 45 s */
export const spanText = (sec: number) => (sec < 60 ? T`${Math.round(sec)} s` : sec < 3600 ? T`${Math.round(sec / 60)} min` : T`${Math.floor(sec / 3600)} h ${Math.floor((sec % 3600) / 60)} min`);
// 旧名，只为没重写完的面板能编译；新代码直接用数字与 clock()
export const shichen = clock, cn = (n: number) => String(n), CN = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10'];
