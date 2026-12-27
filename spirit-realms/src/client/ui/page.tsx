import type { ComponentChildren, JSX } from 'preact';
import { Ico } from './icons';
import './page.css';

type Kids = { children?: ComponentChildren };
/** left 内可直接放 SideTab，触屏下自动横滚。三块配色可用 --pl / --pc / --ps 覆盖。 */
export function Page({ title, onClose, class: cls, style, left, main, children, right, tabs, chips, foot }: Kids & {
  title: string; onClose: () => void; class?: string; style?: JSX.IntrinsicElements['section']['style'];
  left?: ComponentChildren; main?: ComponentChildren; right?: ComponentChildren; tabs?: ComponentChildren; chips?: ComponentChildren; foot?: ComponentChildren;
}) {
  return <section class={'page ' + (cls ?? '')} style={style} role="dialog" aria-label={title}>
    <header class="page-title"><Close onClose={onClose} /><h1>{title}</h1></header>
    <div class="page-tabs">{tabs}</div><div class="page-chips">{chips}</div>
    {left && <aside class="page-left">{left}</aside>}
    <main class="page-main scroll">{main ?? children}</main>
    {(right || foot) && <aside class="page-right"><div class="page-detail scroll">{right}</div>{foot && <footer>{foot}</footer>}</aside>}
  </section>;
}
export function Close({ onClose }: { onClose: () => void }) {
  return <button class="page-x" aria-label="关闭" onClick={onClose}><Ico id="close" /></button>;
}
export function SideTab({ icon, active, count, children, onClick }: Kids & { icon?: ComponentChildren; active?: boolean; count?: number; onClick: () => void }) {
  return <button class="side-tab" aria-pressed={!!active} onClick={onClick}>{icon}{children}{count != null && <Num>{count}</Num>}</button>;
}
export function InfoRow({ icon, label, value, children }: Kids & { icon?: ComponentChildren; label: ComponentChildren; value?: ComponentChildren }) {
  return <div class="info-row">{icon}<span>{label}</span><b>{value ?? children}</b></div>;
}
export const Num = ({ children, class: cls = '' }: Kids & { class?: string }) => <span class={'num ' + cls}>{children}</span>;
export const Keycap = ({ children, k }: Kids & { k?: string }) => <kbd class="key">{k === '右键' ? <Ico id="mouse" size={24} /> : k ?? children}</kbd>;

type Deco = { color?: string; class?: string; count?: number };
function path(n: number, rays: boolean) {
  let seed = rays ? 9 : 23;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const p = (a: number, r: number) => (50 + Math.cos(a) * r).toFixed(1) + ' ' + (50 + Math.sin(a) * r).toFixed(1);
  return Array.from({ length: n }, (_, i) => {
    const a = (i + (rays ? rnd() * .7 : 0)) * Math.PI * 2 / n;
    return rays ? 'M' + p(a, 28 + rnd() * 10) + 'L' + p(a + .022, 75) + 'L' + p(a - .022, 75) + 'Z'
      : (i ? 'L' : 'M') + p(a, 45 + rnd() * 5) + 'L' + p(a + Math.PI / n, 32 + rnd() * 7);
  }).join('') + 'Z';
}
export function Burst({ color = 'var(--coral)', count = 13, class: cls = '' }: Deco) {
  return <svg class={'deco burst ' + cls} aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none"><path d={path(count, false)} fill={color} stroke="white" stroke-width="2" stroke-linejoin="round" /></svg>;
}
export function Rays({ color = 'white', class: cls = '', count = 30 }: Deco) {
  return <svg class={'deco rays ' + cls} aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none"><path d={path(count, true)} fill={color} /></svg>;
}
export const Dots = ({ color = 'var(--ink)', class: cls = '' }: Deco) => <i aria-hidden="true" class={'deco dots ' + cls} style={{ color }} />;
