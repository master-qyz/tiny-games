// 最小 DOM 工具：h() 建元素；txt/sty/cls 带缓存，每帧随便调也只在值变时才碰 DOM。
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
/** 千分位；万以上写成「3.2 万」 */
export const num = (n: number) => (Math.abs(n) >= 1e5 ? `${(n / 1e4).toFixed(n >= 1e6 ? 0 : 1)} 万` : Math.round(n).toLocaleString('en-US'));
/** 体长、体重的读法随量级换单位 */
export const lenText = (m: number) => (m < 1 ? `${Math.round(m * 100)} 厘米` : m < 100 ? `${m.toFixed(m < 10 ? 2 : 1)} 米` : m < 2000 ? `${Math.round(m)} 米` : `${(m / 500).toFixed(m < 5000 ? 1 : 0)} 里`);
export const massText = (kg: number) => (kg < 1 ? `${Math.max(1, Math.round(kg * 1000))} 克` : kg < 1000 ? `${kg.toFixed(kg < 10 ? 2 : 1)} 公斤` : kg < 1e7 ? `${num(kg / 1000)} 吨` : `${(kg / 1e7).toFixed(1)} 万吨`);
export const pctText = (x: number) => `${Math.round(x * 100)}%`;
/** 把 24 小时制换成时辰：子时从 23 点起 */
export const shichen = (t: number) => '子丑寅卯辰巳午未申酉戌亥'[Math.floor(((t + 1) % 24) / 2)] + '时';
export const clock = (t: number) => { const m = Math.floor((((t % 24) + 24) % 24) * 60); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
export const CN = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
export const cn = (n: number) => (n <= 10 ? CN[n]! : n < 20 ? '十' + CN[n - 10] : n < 100 ? CN[Math.floor(n / 10)] + '十' + (n % 10 ? CN[n % 10] : '') : String(n));
