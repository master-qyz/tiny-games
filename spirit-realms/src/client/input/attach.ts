import { signal } from '@preact/signals';
import { ATTACH_BEASTS, PERCHES, perchOf, type AttachView, type Rider } from '../../shared/data/attach';
import type { Cmd, EntView } from '../../shared/protocol';
import { ACTIVE_SLOTS, type ActiveSlot } from '../../shared/types';
import type { Focus } from './focus';

export const HOLD = 220;
export const perch = (v: EntView) => v.k === 'bld' ? perchOf(v.def) : v.k === 'plot' && (v.def === 'pumpkin' || v.hosts?.length) ? perchOf(v.def, true) : undefined;
export function houseFocus(v: EntView, a: AttachView): Focus | null {
  const k = perch(v); if (!k) return null;
  const host = v.hosts?.[0], sp = host ?? a.hand.find(r => r.uid === a.palm), art = sp && ATTACH_BEASTS[sp.sp]?.on[k];
  if (host && a.tour) return { label: art?.name ?? PERCHES[k], acts: [{ key: 'F', label: '再来一次', act: 'knock' }] };
  if (host) return { label: art?.name ?? PERCHES[k], acts: [{ key: 'F', label: '再来一次', act: 'knock' }, { key: '长按F', label: '叫回', act: 'detach', hold: true }] };
  return { label: art?.name ?? PERCHES[k], note: art?.hint ?? '点下方头像换灵兽', acts: [] };
}
export function partCmd(v: EntView, a: AttachView, pick?: string): Cmd | undefined {
  const parts = v.parts; if (!parts?.length || parts[0].last) return;
  const aim = a.aim?.id === v.id ? a.aim : undefined;
  const i = parts.findIndex(p => p.uid === (aim?.uid ?? v.lit));
  const uid = pick ? aim && !aim.auto && aim.uid === pick ? null : pick : parts[(i + 1) % parts.length].uid;
  return { c: 'part', id: v.id, uid };
}

type Choice = Rider & { from?: ActiveSlot };
export function choices(a: AttachView) {
  const list: Choice[] = a.hand.slice();
  for (const from of ACTIVE_SLOTS) for (const r of a.on[from] ?? []) {
    const i = list.findIndex(b => b.uid === r.uid);
    list[i < 0 ? list.length : i] = { ...r, from };
  }
  return list;
}
export const CELL = 54;
export function tray(list: Choice[], w: number, h: number, x: number, y: number) {
  const cols = Math.max(1, Math.min(list.length, Math.floor((w - 32) / CELL))), rows = Math.ceil(list.length / cols);
  const left = Math.max(16, Math.min(w - cols * CELL - 16, x - cols * CELL / 2));
  const top = Math.max(40, Math.min(h - rows * CELL - 16, y - 42 - rows * CELL));
  return { list, cols, left, top, over: -1 };
}
type Tray = ReturnType<typeof tray>;
export function cellAt(t: Tray, x: number, y: number) {
  const j = Math.floor((x - t.left) / CELL), i = Math.floor((y - t.top) / CELL) * t.cols + j;
  return j >= 0 && j < t.cols && i >= 0 && i < t.list.length ? i : -1;
}
/** 指针锁住时用相对位移，解锁和触摸时用屏幕坐标。展开后名单固定，战利品入手不挤走指下那只。 */
export class PalmPress {
  private panel = signal<Tray | null>(null);
  // 忙帧结束时，指针消息可能排在已到期的定时器前。读面板或处理输入时也核对按下时间。
  get menu() { this.advance(performance.now()); return this.panel; }
  advance(now: number) {
    const h = this.held;
    if (h && !this.panel.peek() && now - h.at >= HOLD) h.open();
  }
  private held?: { at: number; timer: number; key: boolean; open: () => void };
  private x = 0; private y = 0;
  constructor(private state: () => AttachView | undefined, private send: (cmd: Cmd) => void, private tap: () => void) {}
  begin(at: number, x = innerWidth / 2, y = innerHeight / 2, key = true) {
    if (this.held) return;
    this.x = x; this.y = y;
    const open = () => {
      if (this.panel.peek()) return;
      const a = this.state(); if (!a) return;
      if (a.tour) return;
      const t = tray(choices(a), innerWidth, innerHeight, x, y);
      if (key && document.pointerLockElement) {
        const i = Math.max(0, t.list.findIndex(b => b.uid === a.palm));
        this.x = t.left + CELL * (i % t.cols + .5); this.y = t.top + CELL * (Math.floor(i / t.cols) + .5);
      }
      if (!key || !document.pointerLockElement) t.over = cellAt(t, this.x, this.y);
      this.panel.value = t;
    };
    const timer = window.setTimeout(open, Math.max(0, Math.ceil(HOLD - (performance.now() - at))));
    this.held = { at, timer, key, open };
  }
  move(x: number, y: number, key = false, delta = false) {
    if (this.held?.key !== key) return false;
    const t = this.menu.peek();
    if (delta && t) {
      this.x = Math.max(t.left, Math.min(t.left + t.cols * CELL - 1, this.x + x));
      this.y = Math.max(t.top, Math.min(t.top + Math.ceil(t.list.length / t.cols) * CELL - 1, this.y + y));
    } else if (!delta) { this.x = x; this.y = y; }
    if (t) { const over = cellAt(t, this.x, this.y); if (over !== t.over) this.panel.value = { ...t, over }; }
    return !!t;
  }
  end(at: number, key = true) {
    const h = this.held; if (!h || h.key !== key) return;
    this.advance(at); const t = this.panel.peek();
    this.cancel(); if (!this.state()) return;
    if (!t || at - h.at < HOLD) return this.tap();
    const b = t?.list[t.over]; if (b) this.send(b.from ? { c: 'detach', uid: b.uid, from: b.from } : { c: 'palm', uid: b.uid });
  }
  cancel() { clearTimeout(this.held?.timer); this.held = undefined; this.panel.value = null; }
}
