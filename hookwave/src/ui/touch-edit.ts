// 触屏布局编辑：把控件拖到顺手的地方，选中后调大小。存的是相对缺省位置的偏移（以布局的 k 为单位），换屏幕、换左右手都跟着走。
import type { UiSettings } from './api';
import { clamp } from '../core/math';
import { t } from '../i18n';
import { cls, h, sty } from './dom';
import { btn, slider } from './dom-kit';
import { registerPanel } from './dom-panel';
import { icon } from './icons';
import { measure, type View } from './theme';
import { layout, type Layout } from './touch';
import './dom-settings.css';

export type PadId = 'stick' | 'wheel' | 'strike' | 'bait' | 'throttle' | 'act';
type Pads = NonNullable<UiSettings['pads']>; type Box = { x: number; y: number; w: number; h: number };
const NAME: Record<PadId, string> = { stick: t('Lean stick'), wheel: t('Reel, Hype and skills'), strike: t('Strike'), bait: t('Go Live'), throttle: t('Throttle'), act: t('Action button') }, ICON: Record<PadId, string> = { stick: 'lean', wheel: 'reel', strike: 'strike', bait: 'live', throttle: 'speed', act: 'touch' };
const WHERE: Record<'fight' | 'sail', PadId[]> = { fight: ['stick', 'wheel', 'strike', 'bait'], sail: ['stick', 'throttle', 'act'] };
const boxOf = (L: Layout, id: PadId): Box => { const q = L[id]; return 'r' in q ? { x: q.x, y: q.y, w: q.r * 2, h: q.r * 2 } : q; };
/** 圆弧路径（只含 M L A）绕 (cx, cy) 放大 s 再平移 */
function movePath(d: string, cx: number, cy: number, dx: number, dy: number, s: number) {
  const pt = (x: string, y: string) => `${(cx + (+x - cx) * s + dx).toFixed(1)} ${(cy + (+y - cy) * s + dy).toFixed(1)}`, N = '(-?[\\d.]+)', S = '[\\s,]+';
  return d.replace(new RegExp(`([ML])\\s*${N}${S}${N}`, 'g'), (_, c: string, x: string, y: string) => c + pt(x, y)).replace(new RegExp(`A\\s*${N}${S}${N}${S}${N}${S}([01])[\\s,]*([01])${S}${N}${S}${N}`, 'g'), (_, a: string, b: string, r: string, f: string, g: string, x: string, y: string) => `A${(+a * s).toFixed(1)} ${(+b * s).toFixed(1)} ${r} ${f} ${g} ${pt(x, y)}`);
}
/** 把玩家的摆法套到缺省布局上（就地改）。轮柄带着技能与 Hype 弧一起走。没有越出屏幕的机会 */
export function applyPads(L: Layout, v: Pick<View, 'w' | 'h' | 'safe'>, set: Pick<UiSettings, 'pads' | 'lefty'>): Layout {
  if (!L.touch || !set.pads) return L;
  for (const id of ['stick', 'wheel', 'strike', 'bait', 'throttle', 'act'] as const) {
    const p = set.pads[id]; if (!p) continue; const b = boxOf(L, id), s = clamp(p[2] || 1, 0.7, 1.4), hw = (b.w * s) / 2, hh = (b.h * s) / 2, x = clamp(b.x + p[0] * L.k * (set.lefty ? -1 : 1), v.safe.l + hw, v.w - v.safe.r - hw), y = clamp(b.y + p[1] * L.k, v.safe.t + hh, v.h - v.safe.b - hh), dx = x - b.x, dy = y - b.y;
    if (id === 'wheel') { for (const k of L.skills) { k.x = b.x + (k.x - b.x) * s + dx; k.y = b.y + (k.y - b.y) * s + dy; k.r *= s; } if (L.hype) L.hype = movePath(L.hype, b.x, b.y, dx, dy, s); }
    const q = L[id]; q.x = x; q.y = y; if ('r' in q) q.r *= s; else { q.w *= s; q.h *= s; }
  } return L;
}
const hits = (a: Box, b: Box) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 - 4 && Math.abs(a.y - b.y) < (a.h + b.h) / 2 - 4;

let port: { get(): UiSettings; set(p: Partial<UiSettings>): void }; export const setPadPort = (p: typeof port) => { port = p; };
registerPanel('pads', (c) => {
  c.title(t('Touch layout'), t('Drag a control. Tap it to resize.')); let at: 'fight' | 'sail' = 'fight', sel: PadId = 'wheel', els = new Map<PadId, HTMLElement>(), skills: HTMLElement[] = [], pads: Pads = { ...port.get().pads };
  const view = () => measure(c.ui.root, port.get()), place = () => {
    const v = view(), L = applyPads(layout(v, true, port.get().lefty), v, { pads, lefty: port.get().lefty }), put = (e: HTMLElement, b: Box) => { e.style.cssText = `left:${b.x - b.w / 2}px;top:${b.y - b.h / 2}px;width:${b.w}px;height:${b.h}px;border-radius:${Math.min(b.w, b.h) / 2}px`; };
    const boxes = WHERE[at].map((id) => [id, boxOf(L, id)] as const); for (const [id, b] of boxes) { const e = els.get(id)!; put(e, b); cls(e, 'on', id === sel); cls(e, 'hit', boxes.some(([o, q]) => o !== id && hits(b, q)) || (id !== 'wheel' && at === 'fight' && L.skills.some((k) => hits(b, { x: k.x, y: k.y, w: k.r * 1.6, h: k.r * 1.6 })))); }
    L.skills.forEach((k, i) => { const e = skills[i]; if (e) { put(e, { x: k.x, y: k.y, w: k.r * 2, h: k.r * 2 }); sty(e, 'display', at === 'fight' ? 'grid' : 'none'); } }); return L;
  };
  /** 工具条坐在左右两丛控件的空当里。按缺省位置算，拖动时它不跟着跳 */
  const seat = () => {
    const v = view(), B = layout(v, true, port.get().lefty), all = WHERE[at].map((id) => boxOf(B, id)); if (at === 'fight') for (const k of B.skills) all.push({ x: k.x, y: k.y, w: k.r * 2, h: k.r * 2 });
    const l = Math.max(v.safe.l, ...all.filter((b) => b.x < v.w / 2).map((b) => b.x + b.w / 2)) + 12, r = Math.min(v.w - v.safe.r, ...all.filter((b) => b.x >= v.w / 2).map((b) => b.x - b.w / 2)) - 12; sty(tool, 'left', `${Math.round((l + r) / 2)}px`); sty(tool, '--room', `${Math.round(r - l)}px`);
  };
  const swap = btn(t('Swap sides'), () => { port.set({ lefty: !port.get().lefty }); place(); seat(); }, { icon: 'swap', id: 'swap' }), reset = btn(t('Reset|~to default'), () => { pads = {}; save(); tools(); place(); }, { kind: 'quiet', id: 'reset' });
  const save = () => port.set({ pads: Object.keys(pads).length ? { ...pads } : undefined }), stage = h('div.pe'), tool = h('div.pe-tool');
  const tools = () => { const cur = pads[sel] ?? [0, 0, 1]; tool.replaceChildren(h('b.tt', null, NAME[sel]), slider(cur[2], (v) => { const p = pads[sel] ?? [0, 0, 1]; pads[sel] = [p[0], p[1], v]; place(); save(); }, { min: 0.7, max: 1.4, step: 0.05, text: (v) => `${Math.round(v * 100)}%`, label: t('Size|~control') }), h('span.pe-b', null, swap, reset)); };
  const draw = () => {
    els = new Map(); skills = []; const make = (id: PadId) => {
      const e = h('button.pe-d', { 'data-f': 'pad-' + id, 'aria-label': NAME[id], onclick: () => { sel = id; tools(); place(); } }, icon(ICON[id])); let o: [number, number, number, number] | null = null;
      e.addEventListener('pointerdown', (ev) => { e.setPointerCapture(ev.pointerId); const p = pads[id] ?? [0, 0, 1]; o = [ev.clientX, ev.clientY, p[0], p[1]]; sel = id; tools(); place(); });
      e.addEventListener('pointermove', (ev) => { if (!o) return; const v = view(), base = layout(v, true, port.get().lefty), k = base.k, dir = port.get().lefty ? -1 : 1, s = pads[id]?.[2] ?? 1, b = boxOf(base, id), nx = clamp(b.x + o[2] * k * dir + ev.clientX - o[0], (b.w * s) / 2, v.w - (b.w * s) / 2) - b.x, ny = clamp(b.y + o[3] * k + ev.clientY - o[1], (b.h * s) / 2, v.h - (b.h * s) / 2) - b.y; pads[id] = [+((nx * dir) / k).toFixed(1), +(ny / k).toFixed(1), s]; place(); });
      for (const x of ['pointerup', 'pointercancel']) e.addEventListener(x, () => { if (o) save(); o = null; }); els.set(id, e); return e;
    };
    for (let i = 0; i < 5; i++) skills.push(h('i.pe-s', null, icon(i === 4 ? 'drop' : 'star'))); stage.replaceChildren(...skills, ...WHERE[at].map(make)); if (!WHERE[at].includes(sel)) sel = WHERE[at][1]!; tools(); place(); seat();
  };
  c.body.append(stage, tool);
  c.tabs([{ id: 'fight', name: t('In a fight') }, { id: 'sail', name: t('Sailing') }], (id) => { at = id as 'fight'; draw(); }); return { size: 'free', veil: 0.62, refresh: draw };
});
