// 动图标的笔：每帧按同样的次序「重画」一遍，但只改动有变化的属性，不重建节点，手机上一帧几十微秒。
// 画的内容先记成一串 [标签, 属性]，浏览器里落到 DOM，Node 里可直接拼成字符串（重叠率测试用）。
export type Rec = [tag: string, a: Record<string, string | number>];
const NS = 'http://www.w3.org/2000/svg';
export const n2 = (v: number) => +v.toFixed(2);
export const TAU = Math.PI * 2;
/** 多边形倒圆角：r 可逐点给 */
export function poly(p: [number, number][], r: number | number[] = 0): string {
  const n = p.length; let d = '';
  for (let i = 0; i < n; i++) {
    const a = p[(i + n - 1) % n]!, b = p[i]!, c = p[(i + 1) % n]!, q = typeof r === 'number' ? r : (r[i] ?? 0), u = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, v = Math.hypot(c[0] - b[0], c[1] - b[1]) || 1, k = Math.min(q, u / 2, v / 2);
    const s = [b[0] + ((a[0] - b[0]) / u) * k, b[1] + ((a[1] - b[1]) / u) * k], e = [b[0] + ((c[0] - b[0]) / v) * k, b[1] + ((c[1] - b[1]) / v) * k];
    d += `${i ? 'L' : 'M'}${n2(s[0]!)} ${n2(s[1]!)}` + (k ? `Q${n2(b[0])} ${n2(b[1])} ${n2(e[0]!)} ${n2(e[1]!)}` : '');
  }
  return d + 'Z';
}
/** 圆弧路径，角度为弧度，0 朝右、顺时针为正（屏幕系） */
export const arcD = (x: number, y: number, r: number, a: number, b: number) => `M${n2(x + r * Math.cos(a))} ${n2(y + r * Math.sin(a))}A${n2(r)} ${n2(r)} 0 ${Math.abs(b - a) > Math.PI ? 1 : 0} ${b > a ? 1 : 0} ${n2(x + r * Math.cos(b))} ${n2(y + r * Math.sin(b))}`;
export interface Sty { f?: string; s?: string; w?: number; a?: number; dash?: string; off?: number; /** 垫底：外扩多少，0 为不垫 */ u?: number; cap?: 'round' | 'butt' }
export class Pen {
  out: Rec[] = []; private st: string[] = ['']; /** 缺省垫底宽度；底色 */ under = 0; ink = 'var(--ti-ink, #071427)';
  push(t: string) { this.st.push(this.tf + t); return this; } pop() { this.st.pop(); return this; }
  private get tf() { return this.st[this.st.length - 1]!; }
  el(tag: string, a: Record<string, string | number>) { const t = this.tf; this.out.push([tag, t ? { ...a, transform: t } : a]); return this; }
  path(d: string, o: Sty) {
    const u = o.u ?? this.under, base: Record<string, string | number> = { d, 'stroke-linecap': o.cap ?? 'round', 'stroke-linejoin': 'round' };
    if (u) this.el('path', { ...base, fill: o.f && o.f !== 'none' ? this.ink : 'none', stroke: this.ink, 'stroke-width': (o.s ? (o.w ?? 0) : 0) + u * 2, ...(o.a !== undefined ? { opacity: n2(o.a) } : {}) });
    this.el('path', { ...base, fill: o.f ?? 'none', stroke: o.s ?? 'none', 'stroke-width': o.w ?? 0, ...(o.dash ? { 'stroke-dasharray': o.dash, 'stroke-dashoffset': n2(o.off ?? 0) } : {}), ...(o.a !== undefined ? { opacity: n2(o.a) } : {}) }); return this;
  }
  dot(x: number, y: number, r: number, o: Sty) { return this.path(`M${n2(x - r)} ${n2(y)}a${n2(r)} ${n2(r)} 0 1 0 ${n2(r * 2)} 0a${n2(r)} ${n2(r)} 0 1 0 ${n2(-r * 2)} 0Z`, o); }
  /** 落到 DOM：同位置同标签的节点复用；属性 __html 是子树的字符串 */
  commit(root: SVGElement) {
    type N = SVGElement & { __a?: Record<string, string | number> }; const k = root.childNodes; let i = 0;
    for (const [tag, a] of this.out) {
      let e = k[i] as N | undefined; if (!e || e.tagName !== tag) { const f = document.createElementNS(NS, tag) as N; if (e) root.replaceChild(f, e); else root.append(f); e = f; }
      const o = e.__a ?? {}; for (const x in a) if (o[x] !== a[x]) { if (x === '__html') e.innerHTML = String(a[x]); else e.setAttribute(x, String(a[x])); }
      for (const x in o) if (!(x in a)) { if (x === '__html') e.innerHTML = ''; else e.removeAttribute(x); } e.__a = a; i++;
    }
    while (root.childNodes.length > i) root.lastChild!.remove(); this.out = [];
  }
  html() { const s = this.out.map(([t, a]) => { const h = a.__html; return `<${t} ${Object.entries(a).filter(([k]) => k !== '__html').map(([k, v]) => `${k}="${v}"`).join(' ')}${h === undefined ? '/>' : `>${h}</${t}>`}`; }).join(''); this.out = []; return s; }
}
/** 字符串 → 节点。单独放在这里，图标与立绘模块就不必牵上 dom.ts 的样式表，Node 里也能跑 */
export function toNode(src: string, cls = ''): SVGSVGElement { const t = document.createElement('template'); t.innerHTML = src.trim(); const e = t.content.firstElementChild as SVGSVGElement; if (cls) e.setAttribute('class', cls); return e; }
