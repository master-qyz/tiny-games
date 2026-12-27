// 海图的画布：水按深浅上那片海自己的两色，陆地是干净的浅块；上面浮一层可点的标记。拖动平移，双指或滚轮缩放，点水面选一处。
// 只管画和手势；选中之后写什么、去哪儿，由 chart.ts 决定。
import type { FishZone, RegionId } from '../../core/types';
import { clamp } from '../../core/math';
import { REGIONS } from '../../data/regions';
import { toChart, type ChartData } from '../../world/chart';
import { h, svg } from '../dom';
import { C, F, seaCol } from '../theme';
import type { Kid } from './shared';

export interface Spot { x: number; z: number; name: string; zone?: FishZone; harbor?: string; quest?: string }
export interface Pin { o: Spot; cls: string; ic?: Kid; label: string; /** 抢位次序，大的先占 */ pr: number; id: string }
export interface MapOpt { r: RegionId; d: ChartData; pins: Pin[]; boat?: { x: number; z: number; yaw: number } | null; pick(o: Spot): void; /** 点到图外 */ far(): void; /** 被信息卡遮住的一边，取景时让开（像素） */ pad(): { l: number; b: number }; /** 图上还压着别的东西（右边那列钮）：名字绕开写 */ taken?(): DOMRect[] }
export interface MapView { el: HTMLElement; zoom(k: number): void; select(o: Spot | null): void; at(x: number, z: number, min?: number): void; /** 整片海刚好放进看得见的那一块，k 再放大几倍 */ fit(k?: number, x?: number, z?: number): void; draw(): void; off(): void; pins: Pin[] }

const rgb = (hex: string): [number, number, number] => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const mix = (a: [number, number, number], b: [number, number, number], k: number): [number, number, number] => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const lum = (c: [number, number, number]) => (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255, str = (c: [number, number, number], a = 1) => `rgba(${c.map(Math.round).join(',')},${a})`;
/** 一片海的四色：深水、浅水、陆地、山。静海的调色板近乎全黑，浅水借天际线那一档，不然看不出哪儿能走 */
export function mapInk(r: RegionId) {
  const p = REGIONS[r].pal, deep = mix(rgb(p.deep), rgb(C.ink), lum(rgb(p.deep)) > 0.5 ? 0.35 : 0.12), s = rgb(p.shallow), shal = lum(s) < 0.2 ? rgb(p.horizon) : mix(s, deep, lum(s) > 0.8 ? 0.2 : 0);
  // 静海的水黑到和雾一个色，兑一点浅，岸线和深浅才看得见
  if (lum(deep) < 0.08) return { deep: mix(deep, rgb(p.b), 0.16), shal: mix(shal, rgb(p.b), 0.42), land: rgb(C.foam), hill: rgb(p.a) };
  return { deep, shal, land: mix(rgb(C.foam), rgb(p.a), 0.12), hill: rgb(p.a) };
}
export function chartMap(q: MapOpt): MapView {
  const { d, r } = q, I = mapInk(r), cv = h('canvas'), g = cv.getContext('2d')!, pins = h('div.mp-pins'), el = h('div.mp', null, cv, pins), dpr = Math.min(2, devicePixelRatio || 1); let zoom = 1, least = 0.4, cx = 0.5, cy = 0.5, W = 1, H = 1, sel: Spot | null = null;
  // 深浅底图：陆地那几格也按浅水上色，免得放大后岸边糊出一圈
  const tint = h('canvas'); tint.width = tint.height = d.gray.n; { const x = tint.getContext('2d')!, im = x.createImageData(d.gray.n, d.gray.n); for (let i = 0; i < d.gray.data.length; i++) { const k = Math.pow(Math.min(1, d.gray.data[i]! / 119), 0.8), c = mix(I.deep, I.shal, k); im.data.set([c[0], c[1], c[2], 255], i * 4); } x.putImageData(im, 0, 0); }
  const trace = (p: Path2D, l: ChartData['coast'][number]) => { for (let i = 0; i < l.pts.length; i += 2) { const [u, v] = toChart(d, l.pts[i]!, l.pts[i + 1]!); if (i) p.lineTo(u, v); else p.moveTo(u, v); } if (l.closed) p.closePath(); }, all = (l: ChartData['coast']) => { const p = new Path2D(); for (const x of l) trace(p, x); return p; };
  const wide = (l: ChartData['coast'][number]) => { let a = 1e9, b = -1e9, c = 1e9, e = -1e9; for (let i = 0; i < l.pts.length; i += 2) { a = Math.min(a, l.pts[i]!); b = Math.max(b, l.pts[i]!); c = Math.min(c, l.pts[i + 1]!); e = Math.max(e, l.pts[i + 1]!); } return Math.hypot(b - a, e - c) > 190; };
  const coast = all(d.coast), shoal = all(d.shoal), depth = all(d.depth.filter(wide)), hills = [...new Set(d.hill.map((x) => x.level))].sort((a, b) => a - b).map((lv) => all(d.hill.filter((x) => x.level === lv)));
  /** 图心让开信息卡：看得见的那一块才算图面 */
  const S = () => Math.max(W, H) * zoom, off = { x: 0, y: 0 }, X = (u: number) => W / 2 + off.x + (u - cx) * S(), Y = (v: number) => H / 2 + off.y + (v - cy) * S();
  type M = { e: HTMLElement; u: number; v: number; p?: Pin; w: number; h: number; ic: [number, number, number, number] };
  const marks: M[] = q.pins.map((p) => { const [u, v] = toChart(d, p.o.x, p.o.z); return { u, v, p, w: 0, h: 0, ic: [-13, -13, 26, 26], e: h('button', { class: `mp-p ${p.cls}`, 'data-f': 'm-' + p.id, 'aria-label': p.o.name, title: p.o.name, onclick: (ev: Event) => { ev.stopPropagation(); q.pick(p.o); } }, h('i', null, p.ic), p.label && h('b.over', null, p.label)) }; });
  for (const m of marks) pins.append(m.e);
  if (q.boat) { const e = h('div.mp-me', null, svg('<svg viewBox="0 0 24 24"><path d="M12 1Q19 9 17.500 20Q12 23.500 6.500 20Q5 9 12 1Z"/></svg>')), [u, v] = toChart(d, q.boat.x, q.boat.z); (e.firstElementChild as SVGElement).style.transform = `rotate(${-q.boat.yaw}rad)`; pins.append(e); marks.push({ e, u, v, w: 0, h: 0, ic: [-13, -13, 26, 26] }); }
  const cross = h('div.mp-x'); pins.append(cross);
  /** 标注互相让位：重要的先占；下面摆不开就试上面，再不行先不写，放大自然会出来 */
  type B = [number, number, number, number]; const lap = (a: B, b: B) => Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1])); let sized = false;
  /** 字号、图标跟着界面大小走，量一次真的，别拿像素猜 */
  const size = () => { sized = true; for (const m of marks) { const i = m.e.querySelector<HTMLElement>(':scope > i'), l = m.e.querySelector<HTMLElement>(':scope > b'); if (i) { const h = i.offsetWidth / 2 + 3, dy = m.p?.o.quest ? i.offsetWidth * 0.86 : 0; m.ic = [-h, -h - dy, h * 2, h * 2]; } if (l) { m.w = l.offsetWidth; m.h = l.offsetHeight; } } };
  /** 任务钉画在目标上方一截。目标紧挨着港口时，这一截正好盖住港口的图标：那就让它站到港口头顶，两个都点得着；同一座港口有好几件事，就往右错开 */
  const near = (m: M): M | undefined => { if (!m.p?.o.quest) return undefined; const x = X(m.u), y = Y(m.v); return marks.find((n) => { if (n.p?.cls !== 'h') return false; const k = n.ic[2], dy = y - Y(n.v); return Math.abs(X(n.u) - x) < k && dy < k * 1.8 && dy > -k * 0.5; }); };
  const at = (m: M): [number, number] => { const n = near(m); if (!n) return [X(m.u), Y(m.v)]; const row = marks.filter((o) => near(o) === n).sort((a, b) => b.p!.pr - a.p!.pr); return [X(n.u) + row.indexOf(m) * n.ic[2] * 0.7, Y(n.v) - 8]; };
  function declutter() {
    if (!sized) size(); const rank = (m: M) => (m.p!.o === sel ? 9 : m.p!.pr), pin = marks.map((m): B => { const [x, y] = at(m); return [x + m.ic[0], y + m.ic[1], m.ic[2], m.ic[3]]; }), pad = q.pad(), room: B = [pad.l, 0, W - pad.l, H - pad.b], names: B[] = (q.taken?.() ?? []).map((r): B => { const o = el.getBoundingClientRect(); return [r.left - o.left - 4, r.top - o.top - 4, r.width + 8, r.height + 8]; }), place = ['', 'up', 'rt', 'lf'] as const;
    for (const m of marks.filter((x) => x.p?.label).sort((a, b) => rank(b) - rank(a))) {
      const [x, y] = at(m), [ix, iy, iw, ih] = m.ic, spot: B[] = [[x - m.w / 2, y + iy + ih, m.w, m.h], [x - m.w / 2, y + iy - m.h, m.w, m.h], [x + ix + iw + 2, y + iy + ih / 2 - m.h / 2, m.w, m.h], [x + ix - m.w - 2, y + iy + ih / 2 - m.h / 2, m.w, m.h]];
      const me = marks.indexOf(m), cost = spot.map((a) => names.reduce((s, b) => s + lap(a, b) * 3, 0) + pin.reduce((s, b, i) => s + (i === me ? 0 : lap(a, b)), 0) + a[2] * a[3] - lap(a, room)), order = m.p!.pr === 5 ? [1, 0, 2, 3] : [0, 1, 2, 3]; let k = order.find((i) => cost[i]! < 4) ?? -1;
      if (k < 0 && rank(m) >= 3) k = order.reduce((a, b) => (cost[b]! < cost[a]! ? b : a)); // 港口和正在做的事一定要写出名字，挑压得最少的一边
      m.e.classList.toggle('nl', k < 0); for (const [i, c] of place.entries()) if (c) m.e.classList.toggle(c, i === k); if (k >= 0) names.push(spot[k]!);
    }
  }
  function sync() { if (!sized) size(); for (const m of marks) { const [x, y] = at(m); m.e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; if (m.p) m.e.classList.toggle('on', m.p.o === sel); } declutter(); cross.style.display = sel ? '' : 'none'; if (sel) { const [u, v] = toChart(d, sel.x, sel.z); cross.style.transform = `translate(${X(u).toFixed(1)}px, ${Y(v).toFixed(1)}px)`; } }
  let want = 0; // 等量到尺寸再算，面板刚开时宽高还是零
  function draw() {
    const b = el.getBoundingClientRect(); if (!b.width) return; W = b.width; H = b.height; const cw = Math.round(W * dpr), ch = Math.round(H * dpr); if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; } const pad = q.pad(); off.x = pad.l / 2; off.y = -pad.b / 2;
    least = (Math.min(W - pad.l, H - pad.b) * 0.94 * d.size) / (2 * d.radius * Math.max(W, H)); if (want) { zoom = least * want; want = 0; } zoom = clamp(zoom, least, 6); cx = clamp(cx, 0.12, 0.88); cy = clamp(cy, 0.12, 0.88); const k = S(), line = (p: Path2D, col: string, n: number, dash: number[] = []) => { g.strokeStyle = col; g.lineWidth = n / k; g.setLineDash(dash.map((x) => x / k)); g.stroke(p); g.setLineDash([]); };
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = str(mix(I.deep, rgb(C.ink), 0.7)); g.fillRect(0, 0, W, H); g.save(); g.translate(X(0), Y(0)); g.scale(k, k); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(tint, 0, 0, 1, 1);
    line(depth, str(rgb(C.foam), 0.2), 1.2); line(shoal, str(rgb(C.foam), 0.55), 1.6, [2, 5]); line(coast, str(rgb(C.ink), 0.22), 10); g.fillStyle = str(I.land); g.fill(coast, 'evenodd'); for (const p of hills) { g.fillStyle = str(I.hill, 0.2); g.fill(p, 'evenodd'); } line(coast, C.ink, 2.4);
    // 出了赛区是一整片墨，不透：半透的话底图的方边会露出一道横线
    const R = d.radius / d.size; g.beginPath(); g.rect(-9, -9, 19, 19); g.arc(0.5, 0.5, R, 0, Math.PI * 2, true); g.fillStyle = str(mix(I.deep, rgb(C.ink), 0.7)); g.fill(); g.beginPath(); g.arc(0.5, 0.5, R, 0, Math.PI * 2); g.strokeStyle = seaCol(r); g.lineWidth = 3 / k; g.setLineDash([12 / k, 10 / k]); g.stroke(); g.setLineDash([]);
    // 赛区外是唱片的沟槽：一片海就是一张碟
    g.strokeStyle = str(rgb(C.foam), 0.075); for (let i = 1; i < 60; i++) { g.lineWidth = (i % 7 ? 1 : 3) / k; g.beginPath(); g.arc(0.5, 0.5, R * (1 + i * 0.045), 0, Math.PI * 2); g.stroke(); } g.restore(); sync();
  }
  const pt = new Map<number, [number, number]>(); let moved = 0, gap = 0, onPin = false;
  const local = (e: { clientX: number; clientY: number }): [number, number] => { const b = el.getBoundingClientRect(); return [cx + (e.clientX - b.left - W / 2 - off.x) / S(), cy + (e.clientY - b.top - H / 2 - off.y) / S()]; }, about = (u: number, v: number, z: number) => { z = clamp(z, least, 6); const f = zoom / z; cx = u - (u - cx) * f; cy = v - (v - cy) * f; zoom = z; draw(); };
  // 标记密，手常从标记上起：先不抓指针，好让它照样点得中；拖开了再抓
  el.addEventListener('pointerdown', (e) => { pt.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; gap = 0; onPin = !!(e.target as Element).closest('button'); if (!onPin) el.setPointerCapture(e.pointerId); });
  el.addEventListener('click', (e) => { if (onPin && moved > 8) { e.stopPropagation(); e.preventDefault(); } onPin = false; }, true);
  el.addEventListener('pointermove', (e) => {
    const p = pt.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; moved += Math.abs(dx) + Math.abs(dy); if (onPin && moved > 8) for (const id of pt.keys()) if (!el.hasPointerCapture(id)) try { el.setPointerCapture(id); } catch { /* 已经抬起 */ }
    if (pt.size === 1) { cx -= dx / S(); cy -= dy / S(); if (moved > 5) draw(); return; } const [a, b] = [...pt.values()] as [[number, number], [number, number]], n = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) { const [u, v] = local({ clientX: (a[0] + b[0]) / 2, clientY: (a[1] + b[1]) / 2 }); about(u, v, (zoom * n) / gap); } gap = n;
  });
  const up = (e: PointerEvent) => { if (!pt.delete(e.pointerId) || moved > 8 || onPin || e.type === 'pointercancel') return; const [u, v] = local(e), x = d.x + d.size * u, z = d.z + d.size * v; if (Math.hypot(x, z) > d.radius) q.far(); else q.pick({ x, z, name: '' }); };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('wheel', (e) => { e.preventDefault(); const [u, v] = local(e); about(u, v, zoom * Math.exp(-e.deltaY * 0.0016)); }, { passive: false });
  // 键盘走到图外的标记上：把图挪过去，不然焦点看不见
  el.addEventListener('focusin', (e) => { const m = marks.find((q) => q.e === e.target); if (!m || !m.e.matches(':focus-visible')) return; const p = q.pad(), x = X(m.u), y = Y(m.v); if (x < p.l + 40 || x > W - 40 || y < 40 || y > H - p.b - 40) { cx = m.u; cy = m.v; draw(); } });
  const ro = new ResizeObserver(draw); ro.observe(el);
  return { el, pins: q.pins, zoom: (k) => { zoom = clamp(zoom * k, least, 6); draw(); }, select: (o) => { sel = o; sync(); }, at: (x, z, min = 1.7) => { [cx, cy] = toChart(d, x, z); zoom = Math.max(zoom, min); draw(); }, fit: (k = 1, x, z) => { [cx, cy] = x === undefined ? [0.5, 0.5] : toChart(d, x, z!); want = k; draw(); }, draw, off: () => ro.disconnect() };
}
