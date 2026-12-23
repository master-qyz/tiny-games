/** Preact 11 核心不再给数字样式补 px（移到了 compat）。界面各处习惯写 width: 54，这里统一补上。 */
import { options } from 'preact';
const RAW = /acit|ex(?:s|g|n|p|$)|rph|grid|ows|mnc|ntw|ine[ch]|zoo|^ord|itera|^--|scale|aspect/i, prev = options.vnode;
options.vnode = v => {
  const p = v.props as { style?: unknown } | null, s = p?.style;
  if (typeof v.type === 'string' && s && typeof s === 'object') { let o: Record<string, unknown> | null = null; for (const k in s) { const n = (s as Record<string, unknown>)[k]; if (typeof n === 'number' && n !== 0 && !RAW.test(k)) (o ??= { ...s })[k] = n + 'px'; } if (o) p!.style = o; }
  prev?.(v);
};
