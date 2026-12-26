// 海图：一张本海的测深图，一张九海总图。点哪里，船就去哪里。
import type { FishZone, RGB, RegionId } from '../../core/types';
import { REGION_ORDER } from '../../core/types';
import type { ForecastItem } from '../../world/api';
import { beaconOk, buildChart, secretOpen, toChart, type ChartData } from '../../world/chart';
import { WEATHER_NAME } from '../../world/env';
import { KIND_NAME } from '../../world/ecology';
import { buildField } from '../../world/terrain';
import { MAIN, sameHarbor } from '../../data/quests';
import { REGIONS } from '../../data/regions';
import { SPECIES_MAP, speciesIn } from '../../data/species';
import { clamp } from '../../core/math';
import { clock, h, svg } from '../dom';
import { btn } from '../dom-kit';
import { registerPanel } from '../dom-panel';
import { icon } from '../icons';
import { type Kid, act, hoursText, leader, npcName, panelWorld, pic, popKey, regionName, refocus } from './shared';
import { type Dest, destOf } from './quest';
import './chart.css';

const cache = new Map<string, ChartData>();
/** 会改变岛屿的旗标不多，拼进键里就行 */
const keyOf = (r: RegionId, f: Readonly<Record<string, number>>) => r + REGIONS[r].islands.map((i) => `${i.hiddenIf && f[i.hiddenIf] ? 'h' : ''}${i.shownIf && f[i.shownIf] ? 's' : ''}`).join('.');
const chartOf = (r: RegionId, flags: Readonly<Record<string, number>>): ChartData => { const k = keyOf(r, flags); let d = cache.get(k); if (!d) { const w = panelWorld().field, f = w && w.region === r ? w : buildField(REGIONS[r], flags as Record<string, number>); d = buildChart(f, REGIONS[r], flags as Record<string, number>); cache.set(k, d); } return d; };
const css = (c: RGB, k = 1) => `rgb(${c.map((v) => Math.round(255 * Math.pow(clamp(v * k), 1 / 2.2))).join(',')})`;
/** 从海的光学参数推两色：浅处看得见底，深处只剩散射。跟真海面同源，不另配色 */
const deepOf = (r: RegionId): RGB => REGIONS[r].sea.scatter.map((v) => v * 1.6 + 0.004) as unknown as RGB;
const shalOf = (r: RegionId): RGB => { const d = REGIONS[r], b = d.seabed.color; return d.sea.absorb.map((a, i) => b[i]! * 0.55 * Math.exp(-a * 5) + d.sea.scatter[i]! * 1.8 * (1 - Math.exp(-a * 5)) + 0.02) as unknown as RGB; };

const bearing = (dx: number, dz: number) => ['北', '东北', '东', '东南', '南', '西南', '西', '西北'][Math.round((Math.atan2(dx, -dz) / (Math.PI * 2)) * 8 + 8) % 8]!;
type Spot = { x: number; z: number; name: string; zone?: FishZone; harbor?: string; quest?: string };

registerPanel('chart', (c) => {
  const P = c.progress, s = P.s, w = panelWorld(), R = REGIONS[s.region], arg = (typeof c.arg === 'object' && c.arg ? c.arg : {}) as Partial<Dest>; let tab = '', at: Spot | null = null, sea: RegionId = arg.region ?? s.region, zoom = 1, cx = 0.5, cy = 0.5, data: ChartData | null = null, paint: (() => void) | null = null;
  c.title('海图', `${clock(w.env?.clock ?? s.time)}　第 ${s.day} 天`);
  const boat = () => { if (w.boat && !s.docked) return w.boat; const d = data?.harbors.find((x) => sameHarbor(x.id, s.docked)); return d ? { x: d.x, z: d.z, yaw: 0 } : { x: s.pos.x, z: s.pos.z, yaw: s.pos.yaw }; };
  const busy = w.canSail === false ? '眼下走不开' : null, known = (z: FishZone) => !!s.flags['zone:' + z.id], jobs = () => P.quests().filter((q) => q.state !== 'done' && (q.state !== 'open')).map((q) => ({ q, d: destOf(c, q) })).filter((x) => x.d);

  // ───── 本海 ─────
  function local() {
    const box = h('div.mp'), side = h('div.scroll'), wrap = h('div.cols.ch', null, h('div.mp-w', null, box, h('div.mp-b', null, h('button.p-x', { 'data-f': '放大', 'aria-label': '放大', onclick: () => zoomTo(zoom * 1.6) }, icon('plus')), h('button.p-x', { 'data-f': '缩小', 'aria-label': '缩小', onclick: () => zoomTo(zoom / 1.6) }, icon('minus')), h('button.p-x', { 'data-f': '回到船边', 'aria-label': '回到船边', onclick: () => { const b = boat(); if (data) { [cx, cy] = toChart(data, b.x, b.z); zoomTo(Math.max(zoom, 2)); } } }, icon('helm')))), side);
    c.body.replaceChildren(wrap); const wait = h('p.mp-n.brush', null, '展卷'); box.append(wait); const k = keyOf(s.region, s.flags), go = () => { if (!box.isConnected) return; data = chartOf(s.region, s.flags); wait.remove(); mount(box, side); }; if (cache.has(k)) go(); else requestAnimationFrame(() => setTimeout(go, 16)); info(side);
  }
  let zoomTo = (_: number) => {};
  function mount(box: HTMLElement, side: HTMLElement) {
    const d = data!, cv = h('canvas'), g = cv.getContext('2d')!, pins = h('div.pins'), dpr = Math.min(2, devicePixelRatio || 1), tint = h('canvas'); tint.width = tint.height = d.gray.n; box.append(cv, pins);
    { const q = tint.getContext('2d')!, im = q.createImageData(d.gray.n, d.gray.n), a = shalOf(s.region), b = deepOf(s.region); for (let i = 0; i < d.gray.data.length; i++) { const v = d.gray.data[i]!, o = i * 4; if (v >= 120) { const m = (v - 120) / 135; im.data[o] = 205 + 40 * m; im.data[o + 1] = 199 + 38 * m; im.data[o + 2] = 172 + 42 * m; im.data[o + 3] = 255; } else { const t = Math.pow(v / 119, 0.7); for (let k = 0; k < 3; k++) { const col = 255 * Math.pow(clamp(b[k]! + (a[k]! - b[k]!) * t), 1 / 2.2); im.data[o + k] = 241 + (col - 241) * (0.62 - 0.4 * t); } im.data[o + 3] = 255; } } q.putImageData(im, 0, 0); }
    const pathsOf = (l: ChartData['coast']) => l.map((q) => { const p = new Path2D(); for (let i = 0; i < q.pts.length; i += 2) { const [u, v] = toChart(d, q.pts[i]!, q.pts[i + 1]!); if (i) p.lineTo(u, v); else p.moveTo(u, v); } if (q.closed) p.closePath(); return p; }), L = { coast: pathsOf(d.coast), shoal: pathsOf(d.shoal), depth: pathsOf(d.depth.filter((q) => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < q.pts.length; i += 2) { x0 = Math.min(x0, q.pts[i]!); x1 = Math.max(x1, q.pts[i]!); z0 = Math.min(z0, q.pts[i + 1]!); z1 = Math.max(z1, q.pts[i + 1]!); } return Math.hypot(x1 - x0, z1 - z0) > 190; })), hill: pathsOf(d.hill) };
    let W = 1, H = 1; const S = () => Math.max(W, H) * zoom, X = (u: number) => W / 2 + (u - cx) * S(), Y = (v: number) => H / 2 + (v - cy) * S();
    const marks: { e: HTMLElement; u: number; v: number; w?: number; pr?: number }[] = [], pin = (o: Spot, cls: string, ic: Kid, label: string) => { const [u, v] = toChart(d, o.x, o.z), e = h('button', { class: cls, 'data-f': `m-${o.zone?.id ?? o.harbor ?? o.quest}`, 'aria-label': label, onclick: (ev: Event) => { ev.stopPropagation(); at = o; info(side); sync(); } }, h('i', null, ic), h('small', null, label)); (e as unknown as { spot: Spot }).spot = o; pins.append(e); marks.push({ e, u, v, w: label.length * 13.5 + 6, pr: o.quest ? (label ? 5 : 0) : o.harbor ? 3 : o.zone && known(o.zone) ? 2 : 1 }); return e; };
    for (const z of R.zones) { if (z.secret && !known(z)) { pin({ x: z.x, z: z.z, name: '传闻之地', zone: z }, 'sec', '？', '传闻'); continue; } const open = !z.secret || !w.env || secretOpen(z, w.env); pin({ x: z.x, z: z.z, name: z.name, zone: z }, `${known(z) ? 'zn' : 'zn far'} ${z.secret ? 'sec' : ''} ${open ? '' : 'shut'}`, '', z.name); }
    for (const o of d.harbors) pin({ x: o.x, z: o.z, name: o.name, harbor: o.id }, 'hb', icon('anchor'), o.name); for (const { q, d: t } of jobs()) if (t!.region === s.region && t!.x !== undefined) { const e = pin({ x: t!.x!, z: t!.z!, name: q.def.name, quest: q.def.id }, `qt ${s.track === q.def.id ? 'tr' : ''}`, icon('pin'), s.track === q.def.id ? q.def.name : ''); e.title = q.def.name; }
    const b = boat(), me = h('div.me', null, svg('<svg viewBox="0 0 24 24"><path d="M12 1.5Q18 9 17 19Q12 22.5 7 19Q6 9 12 1.5Z"/></svg>')); (me.firstElementChild as SVGElement).style.transform = `rotate(${-b.yaw}rad)`; pins.append(me); { const [u, v] = toChart(d, b.x, b.z); marks.push({ e: me, u, v }); }
    const cross = h('div.cross'); pins.append(cross);
    /** 标注互相让位：重要的先占；下面摆不开就试上面，再不行先不写，放大自然会出来 */
    const declutter = () => {
      const used: [number, number, number, number][] = marks.filter((m) => m.w === undefined || m.pr! >= 3).map((m) => [X(m.u) - 11, Y(m.v) - 11, 22, 22]), hit = (a: [number, number, number, number]) => used.some((q) => a[0] < q[0] + q[2] && q[0] < a[0] + a[2] && a[1] < q[1] + q[3] && q[1] < a[1] + a[3]);
      for (const m of marks.filter((q) => q.pr).sort((a, q) => (q.e.classList.contains('on') ? 9 : q.pr!) - (a.e.classList.contains('on') ? 9 : a.pr!))) { const x = X(m.u) - m.w! / 2, y = Y(m.v), dn: [number, number, number, number] = [x, y + (m.pr === 3 ? 14 : 10), m.w!, 17], up: [number, number, number, number] = [x, y - (m.pr === 5 ? 51 : 29), m.w!, 17], q = m.pr === 5 ? up : !hit(dn) ? dn : !hit(up) ? up : m.e.classList.contains('on') ? dn : null; m.e.classList.toggle('nl', !q); m.e.classList.toggle('up', q === up && m.pr !== 5); if (q) used.push(q); }
    };
    const sync = () => { for (const m of marks) { m.e.style.transform = `translate(${X(m.u).toFixed(1)}px, ${Y(m.v).toFixed(1)}px)`; m.e.classList.toggle('on', !!at && (m.e as unknown as { spot?: Spot }).spot?.x === at.x && (m.e as unknown as { spot?: Spot }).spot?.z === at.z); } declutter(); if (at) { const [u, v] = toChart(d, at.x, at.z); cross.style.display = ''; cross.style.transform = `translate(${X(u).toFixed(1)}px, ${Y(v).toFixed(1)}px)`; } else cross.style.display = 'none'; pins.classList.toggle('near', zoom > 1.9); };
    paint = () => {
      const r = box.getBoundingClientRect(); if (!r.width) return; W = r.width; H = r.height; if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); } zoom = Math.max(zoom, Math.min(W, H) / Math.max(W, H)); const m = 0.5 / zoom; cx = clamp(cx, Math.min(0.5, m * (W / Math.max(W, H))), Math.max(0.5, 1 - m * (W / Math.max(W, H)))); cy = clamp(cy, Math.min(0.5, m * (H / Math.max(W, H))), Math.max(0.5, 1 - m * (H / Math.max(W, H))));
      const k = S(), lw = (n: number) => n / k, stroke = (l: Path2D[], col: string, n: number, dash: number[] = []) => { g.strokeStyle = col; g.lineWidth = lw(n); g.setLineDash(dash.map(lw)); for (const p of l) g.stroke(p); g.setLineDash([]); };
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#eef0ea'; g.fillRect(0, 0, W, H); g.save(); g.translate(X(0), Y(0)); g.scale(k, k); g.imageSmoothingEnabled = true; g.drawImage(tint, 0, 0, 1, 1); stroke(L.depth, 'rgba(23,86,104,.34)', 0.8); stroke(L.shoal, 'rgba(23,86,104,.6)', 1, [2, 3]); g.fillStyle = 'rgba(247,243,228,.35)'; for (const p of L.coast) g.fill(p); stroke(L.hill, 'rgba(60,56,40,.32)', 0.7); stroke(L.coast, '#172125', 1.7); stroke(L.coast, 'rgba(23,33,37,.16)', 5);
      const c0 = 0.5, rr = d.radius / d.size; g.beginPath(); g.rect(-1, -1, 3, 3); g.moveTo(c0 + rr, c0); g.arc(c0, c0, rr, 0, Math.PI * 2); g.fillStyle = 'rgba(241,241,234,.78)'; g.fill('evenodd'); g.beginPath(); g.arc(c0, c0, rr, 0, 7); g.strokeStyle = 'rgba(23,33,37,.5)'; g.lineWidth = lw(1); g.setLineDash([lw(7), lw(5)]); g.stroke(); g.setLineDash([]); g.restore();
      const step = zoom > 2.4 ? 200 : 500; g.strokeStyle = 'rgba(23,33,37,.1)'; g.fillStyle = 'rgba(23,33,37,.6)'; g.lineWidth = 1; g.font = '12px Archivo, sans-serif'; g.beginPath(); for (let q = -2500; q <= 2500; q += step) { const [u, v] = toChart(d, q, q), x = Math.round(X(u)) + 0.5, y = Math.round(Y(v)) + 0.5; g.moveTo(x, 0); g.lineTo(x, H); g.moveTo(0, y); g.lineTo(W, y); if (x > 26 && x < W - 26 && Math.abs(q) < d.radius + 60) g.fillText(String(Math.abs(q)), x + 3, H - 6); if (y > 20 && y < H - 26 && Math.abs(q) < d.radius + 60) g.fillText(String(Math.abs(q)), 5, y - 4); } g.stroke(); // 四边是到海心的米数
      if (w.env && w.env.wind > 1) { g.save(); g.translate(W - 44, 48); g.strokeStyle = '#172125'; g.lineWidth = 1.3; g.beginPath(); g.arc(0, 0, 24, 0, 7); g.moveTo(0, -30); g.lineTo(0, -18); g.stroke(); g.fillStyle = '#172125'; g.font = '14px "ND Kai", serif'; g.textAlign = 'center'; g.fillText('北', 0, -33); g.rotate(-w.env.windDir); g.beginPath(); g.moveTo(0, -17); g.lineTo(5, 9); g.lineTo(0, 5); g.lineTo(-5, 9); g.closePath(); g.fillStyle = '#17707c'; g.fill(); g.restore(); }
      sync();
    };
    zoomTo = (z) => { zoom = clamp(z, 0.4, 6); paint?.(); }; if (arg.region === s.region && arg.x !== undefined) { at = [...marks].map((m) => (m.e as unknown as { spot?: Spot }).spot).find((o) => o && Math.hypot(o.x - arg.x!, o.z! - arg.z!) < 80) ?? { x: arg.x!, z: arg.z!, name: arg.name ?? '那边' }; [cx, cy] = toChart(d, at.x, at.z); zoom = 1.7; } paint(); info(side); new ResizeObserver(() => paint?.()).observe(box);
    // 拖动平移、双指或滚轮缩放；没拖动就是点海面选一处
    const pt = new Map<number, [number, number]>(); let moved = 0, gap = 0, onPin = false;
    box.addEventListener('pointerdown', (e) => { pt.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; gap = 0; /* 标记密，手常从标记上起：先不抓指针，好让它照样点得中；拖开了再抓 */ onPin = !!(e.target as Element).closest('button'); if (!onPin) box.setPointerCapture(e.pointerId); });
    box.addEventListener('click', (e) => { if (onPin && moved > 8) { e.stopPropagation(); e.preventDefault(); } onPin = false; }, true);
    box.addEventListener('pointermove', (e) => { const p = pt.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; moved += Math.abs(dx) + Math.abs(dy); if (pt.size === 1) { cx -= dx / S(); cy -= dy / S(); } else { const [a, q] = [...pt.values()] as [[number, number], [number, number]], n = Math.hypot(a[0] - q[0], a[1] - q[1]); if (gap) zoom = clamp((zoom * n) / gap, 0.4, 6); gap = n; } if (onPin && moved > 8) for (const id of pt.keys()) if (!box.hasPointerCapture(id)) try { box.setPointerCapture(id); } catch { /* 已经抬起 */ } if (moved > 5) paint?.(); });
    const up = (e: PointerEvent) => { if (!pt.delete(e.pointerId) || moved > 8 || onPin || e.type === 'pointercancel') return; const r = box.getBoundingClientRect(), x = d.x + d.size * (cx + (e.clientX - r.left - W / 2) / S()), z = d.z + d.size * (cy + (e.clientY - r.top - H / 2) / S()); if (Math.hypot(x, z) > d.radius) { c.toast('再往外是雾，船自己会掉头', 'info'); return; } at = { x, z, name: '海面上一处' }; info(side); sync(); };
    box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up); box.addEventListener('wheel', (e) => { e.preventDefault(); const r = box.getBoundingClientRect(), u = cx + (e.clientX - r.left - W / 2) / S(), v = cy + (e.clientY - r.top - H / 2) / S(), z = clamp(zoom * Math.exp(-e.deltaY * 0.0016), 0.4, 6), f = zoom / z; cx = u - (u - cx) * f; cy = v - (v - cy) * f; zoom = z; paint?.(); }, { passive: false }); refocus(c);
  }
  function forecast(l: ForecastItem[]): Kid {
    return [h('span.lab', { style: { marginTop: '0' } }, `往后一天${P.fx('omen') ? '（灯塔看得准）' : ''}`), h('div.fc', null, l.slice(0, 7).map((f) => h('div', { style: { flexGrow: String(Math.max(1.6, Math.min(f.hours, 8))) }, class: f.sure < 0.65 ? 'un' : '' }, icon(f.id), h('b', null, WEATHER_NAME[f.id]), h('small', null, f.at < 0.01 ? '现在' : clock(f.hour)))))];
  }
  function info(side: HTMLElement) {
    const b = boat(), sp = Math.max(2, P.shipNow().speed * 0.8), out: Kid[] = []; if (!at && w.forecast?.length) out.push(forecast(w.forecast));
    if (at) {
      const o = at, dx = o.x - b.x, dz = o.z - b.z, m = Math.hypot(dx, dz), z = o.zone, sec = z?.secret, hid = !!sec && !known(z), sail = o.harbor ? `dock:${o.harbor}` : `goto:${Math.round(o.x)},${Math.round(o.z)}`, here = o.harbor && sameHarbor(s.docked, o.harbor), q = o.quest ? P.quests().find((x) => x.def.id === o.quest) : undefined;
      out.push(h('h3.nmb', null, o.name, h('small', null, o.harbor ? '港口' : z ? (hid ? '还没人说得清' : KIND_NAME[z.kind]) : q ? '手上的事' : '')), h('div.ch-d', null, h('span', null, `${bearing(dx, dz)}边 `, h('b.n', null, m < 1000 ? `${Math.round(m)} 米` : `${(m / 1000).toFixed(1)} 公里`)), h('span', null, '约 ', h('b.n', null, m / sp < 60 ? `${Math.max(1, Math.round(m / sp))} 秒` : `${Math.round(m / sp / 60)} 分钟`)), z && !hid && h('span', null, '水深 ', h('b.n', null, `${z.depth} 米`))), q && h('p.txt', null, q.text),
        sec && [h('p.note', null, h('b', null, hid ? '传闻　' : '秘境　'), sec.hint), !hid && h('p.dim', { style: { marginTop: '.6rem' } }, [sec.time && hoursText(...sec.time), sec.weather && sec.weather.map((x) => WEATHER_NAME[x]).join('、')].filter(Boolean).join('，'), w.env && (secretOpen(z!, w.env) ? '。此刻开着' : '。此刻没开'))],
        z && !hid && [h('span.lab', null, '在这儿见过的'), fishAt(z)]);
      const near = jobs().filter((j) => j.d!.region === s.region && !o.quest && j.d!.x !== undefined && Math.hypot(j.d!.x! - o.x, j.d!.z! - o.z) < 90); if (near.length) out.push(h('span.lab', null, '手上的事'), near.map((j) => h('p.txt', null, `「${j.q.def.name}」${j.q.text}`)));
      out.push(h('div.btns.stick', null, btn('不选了', () => { at = null; info(side); paint?.(); }, { id: 'clear', kind: 'quiet' }), !here && o.harbor && beaconOk(P.fx('beacon'), s, s.region, o.harbor) && btn('循着灯光回', () => act(c, `beacon:${s.region}:${o.harbor}`), { id: 'beacon', icon: 'star', off: busy }), here ? h('span.dim.here', null, '你就在这儿') : btn(o.harbor ? '驶过去靠岸' : '自动航行', () => act(c, sail), { kind: 'main', id: 'sail', icon: 'sail', off: busy ?? (hid ? '传闻里没说清在哪儿，自己去找' : null) })));
    } else {
      const tr = P.tracked(), d = tr && destOf(c, tr); out.push(h('span.lab', null, '追踪中'), tr ? h('button.ch-q', { 'data-f': 'tracked', onclick: () => { if (d?.region === s.region && d.x !== undefined) { at = { x: d.x, z: d.z!, name: d.name, quest: tr.def.id, ...(d.harbor ? { harbor: d.harbor } : {}) }; if (data) { [cx, cy] = toChart(data, at.x, at.z); zoom = Math.max(zoom, 1.7); } info(side); paint?.(); } else c.ui.open('quest', tr.def.id); } }, h('b', null, tr.def.name), h('span', null, tr.text), h('small', null, d ? `${regionName(d.region)}　${d.name}` : '')) : h('p.dim', null, '没有追踪的事。随便走走也行'),
        h('span.lab', null, `钓点　去过 ${R.zones.filter(known).length} / ${R.zones.length}`), h('div.ch-z', null, R.zones.filter((z) => !z.secret || known(z)).map((z) => h('button', { class: known(z) ? '' : 'far', 'data-f': 'z-' + z.id, onclick: () => { at = { x: z.x, z: z.z, name: z.name, zone: z }; info(side); paint?.(); } }, h('b', null, z.name), h('small', null, `${KIND_NAME[z.kind]}　${z.depth} 米`)))), h('p.dim', { style: { marginTop: '1rem' } }, '点海面任何一处，船自己过去。滚轮或双指放大。'));
    } side.replaceChildren(...flat(out)); side.scrollTop = 0; refocus(c);
  }
  const flat = (k: Kid[]): Node[] => Array.from(h('div', null, k).childNodes);
  function fishAt(z: FishZone): Kid { const l = speciesIn(s.region).filter((x) => (x.spots ? x.spots.includes(z.id) : x.zones.includes(z.kind)) && x.depth[0] <= z.depth), k = l.filter((x) => s.dex[x.id]?.n); return h('div.ch-f', null, k.map((x) => h('button', { 'data-f': 'sp-' + x.id, onclick: () => c.ui.open('dex', x.id) }, pic(c, x, 64, 32), h('small', null, x.name))), l.length > k.length && h('p.dim', null, `还有 ${l.length - k.length} 种没见过`)); }

  // ───── 九海 ─────
  /** 九片海沿一条向北的折线排开，像北斗，也像一条鱼的侧线 */
  const NODE: Record<RegionId, [number, number]> = { qingluo: [15, 88], qianyu: [31, 78], chijiao: [47, 84], chenzhou: [62, 73], leize: [79, 59], liuli: [61, 48], shuangmen: [44, 38], beiming: [29, 24], tianhai: [54, 12] };
  function world() {
    const pts = REGION_ORDER.map((r) => NODE[r]), box = h('div.wd'), open = (r: RegionId) => s.unlocked.includes(r); const n0 = REGION_ORDER.filter(open).length; let p = `M${pts[0]![0]} ${pts[0]![1]}`, done = p; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1]!, b = pts[i]!; p += `Q${(a[0] + b[0]) / 2 + (b[1] - a[1]) * 0.14} ${(a[1] + b[1]) / 2 - (b[0] - a[0]) * 0.14} ${b[0]} ${b[1]}`; if (i < n0) done = p; }
    box.append(svg(`<svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="${p}" class="l0"/><path d="${done}" class="l1"/></svg>`));
    REGION_ORDER.forEach((r, i) => { const d = REGIONS[r], ok = open(r), all = speciesIn(r), n = all.filter((x) => s.dex[x.id]?.n).length, job = jobs().some((j) => j.d!.region === r); box.append(h('button', { class: `${r === sea ? 'on' : ''} ${ok ? '' : 'no'} ${r === s.region ? 'here' : ''}`, 'data-f': 'r-' + r, 'data-first': r === sea, style: { left: `${NODE[r][0]}%`, top: `${NODE[r][1]}%` }, onclick: () => { sea = r; worldDraw(); } }, h('i', { style: { background: ok ? `radial-gradient(circle at 36% 30%, ${css(shalOf(r), 1.15)}, ${css(deepOf(r), 1.3)} 82%)` : '' } }, ok ? '' : icon('lock')), h('b', null, d.name, job && h('em')), h('small', null, ok ? (r === s.region ? '你在这儿' : `${n}/${all.length} 种`) : `${d.level[0]} 级起`), i === 0 && h('span'))); }); return box;
  }
  const worldDraw = () => { c.body.replaceChildren(h('div.cols.ch.w', null, world(), h('div.scroll', null, seaInfo(sea)))); refocus(c); };
  const ports = (r: RegionId) => REGIONS[r].islands.filter((i) => i.harbor && beaconOk(P.fx('beacon'), s, r, i.id));
  function seaInfo(r: RegionId): Kid {
    const d = REGIONS[r], ok = s.unlocked.includes(r), all = speciesIn(r), got = all.filter((x) => s.dex[x.id]?.n), key = MAIN.find((q) => q.reward.unlock === r), lord = d.lord ? SPECIES_MAP.get(d.lord) : undefined, won = lord && s.dex[lord.id]?.n, lv = s.lv, prev = REGION_ORDER[REGION_ORDER.indexOf(r) - 1], js = jobs().filter((j) => j.d!.region === r);
    return [h('div.wd-s', { style: { background: ok ? `linear-gradient(${css(d.sky.hazeColor, 0.6)}, ${css(d.sky.hazeColor)} 45%, ${css(deepOf(r), 1.5)} 45.5%, ${css(shalOf(r))} 92%)` : '' } }, !ok && icon('lock')), h('h3.nmb', null, d.name, h('small', null, d.sub)), h('p.g-desc', null, d.blurb), leader('建议等级', h('span', { class: lv < d.level[0] ? 'delta-dn' : '' }, `${d.level[0]} ~ ${d.level[1]}（你 ${lv}）`)), ok && leader('图鉴', `${got.length} / ${all.length}`), leader('海主', won ? lord!.name : lord ? '还没碰上' : '没听说有'), ok && leader('秘境', `找到 ${d.zones.filter((z) => z.secret && known(z)).length} / ${d.zones.filter((z) => z.secret).length}`), ok && leader('常见天气', d.weather.slice().sort((a, b) => b.w - a.w).slice(0, 3).map((x) => WEATHER_NAME[x.id]).join('、')),
      !ok && h('p.note.cin', { style: { marginTop: '1.4rem' } }, key ? [`得先把「${key.name}」办完`, prev && `（${regionName(prev)}那边${key.giver ? `，${npcName(key.giver)}的事` : '的主线'}）`, '。海图才会接着往北画。'] : '还不知道怎么去。'), ok && lv < d.level[0] && r !== s.region && h('p.note', { style: { marginTop: '1.4rem' } }, `那边的鱼比你高一截。${lv + 4 < d.level[0] ? '去看看可以，别硬拉。' : '带够弦韧再去。'}`), js.length > 0 && [h('span.lab', null, '那边有事'), js.slice(0, 4).map((j) => h('p.txt', null, `「${j.q.def.name}」${j.q.text}`))],
      r !== s.region && ports(r).length > 0 && [h('span.lab', null, '灯塔照得到的港'), h('div.btns', null, ports(r).map((i) => btn(i.harbor!.name ?? i.name, () => act(c, `beacon:${r}:${i.id}`), { id: 'bc-' + i.id, icon: 'star', off: busy })))],
      h('div.btns.stick', null, got.length > 0 && btn('翻图鉴', () => c.ui.open('dex', r), { id: 'dex', kind: 'quiet' }), r === s.region ? btn('看本海', () => c.root.querySelector<HTMLElement>('[data-f="tab-here"]')?.click(), { id: 'loc' }) : btn(`启程去${d.name}`, () => act(c, `travel:${r}`), { kind: 'main', id: 'travel', icon: 'sail', off: busy ?? (ok ? null : '那片海还没开') }))];
  }
  c.tabs([{ id: 'here', name: R.name }, { id: 'all', name: '八海' }], (id) => { tab = id; paint = null; if (id === 'here') local(); else worldDraw(); }, arg.region && arg.region !== s.region ? 'all' : 'here');
  return { size: 'full', refresh: () => { if (tab === 'all') worldDraw(); }, key: (k) => { if (popKey(c, k)) return true; if (tab === 'here' && (k === 'Equal' || k === 'Minus')) { zoomTo(zoom * (k === 'Equal' ? 1.4 : 1 / 1.4)); return true; } } };
});
