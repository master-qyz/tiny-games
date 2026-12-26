// 标题画面：片名之下横一根真的弦，四个去处是弦上的四粒徽。移动选择就是拨弦。存档槽也在这里。
import type { AudioApi } from '../audio/api';
import type { SlotInfo, TitleInfo, UiApi, UiSettings } from './api';
import { REGIONS } from '../data/regions';
import { h, sty } from './dom';
import { btn, blank, row, rows } from './dom-kit';
import { registerPanel } from './dom-panel';
import { DIRS, OK_KEYS } from './dom-nav';
import { StringView } from './hud-string';
import { icon } from './icons';
import type { Layout } from './touch';
import type { View } from './theme';
import './title.css';
const hours = (s = 0) => (s < 3600 ? `${Math.max(1, Math.round(s / 60))} 分钟` : `${(s / 3600).toFixed(1)} 小时`);
export const slotLine = (s: SlotInfo) => [s.region && REGIONS[s.region]?.name, s.lv && `${s.lv} 级`, s.day && `第 ${s.day} 日`].filter(Boolean).join('　');
type Pick = { act: 'continue' | 'new' | 'load' | 'del'; slot: number };
interface Item { id: string; name: string; note?: string; go(): void }
export class Title {
  readonly el = h('div.title'); open = false; private str = new StringView(); private items: Item[] = []; private els: HTMLElement[] = []; private cur = 0; private row = h('div.t-items'); private note = h('div.t-note.over'); private name = h('div.t-name.brush.over', null, Array.from(/*brush*/ '北冥有鱼').map((c) => h('span', null, c))); private L!: Layout; private v!: View; private idle = 0;
  constructor(private ui: UiApi, private audio: AudioApi, private onChange: () => void) { this.el.append(h('div.t-shade'), this.str.canvas, this.name, this.row, this.note); this.str.mode = 'idle'; }
  place(L: Layout, v: View, set: UiSettings) { this.v = v; this.L = { ...L, k: v.k * (v.short ? 0.8 : 1.150), str: { x0: 0, x1: v.w, tx: 0, y: Math.round(v.h * (v.short ? 0.66 : 0.68)), hx: v.w } }; this.str.calm = set.calm; this.str.place(this.L, v.w, v.h, v.dpr); sty(this.row, 'top', `${this.L.str.y}px`); this.layout(); }
  private layout() { const n = this.els.length, w = this.v?.w ?? innerWidth, a = this.v?.short ? 0.1 : 0.12, b = 1 - a; this.els.forEach((e, i) => { e.style.left = `${(n === 1 ? 0.5 : a + ((b - a) * (i + 0.5)) / n) * w}px`; }); }
  show(i: TitleInfo): Promise<Pick> {
    return new Promise((res) => {
      const done = (p: Pick) => { this.open = false; this.el.classList.remove('on'); this.onChange(); res(p); }, cur = i.slots.find((s) => s.slot === i.current && !s.empty) ?? i.slots.find((s) => !s.empty), free = i.slots.find((s) => s.empty); this.items = [];
      if (cur) this.items.push({ id: 'go', name: '继续', note: `${slotLine(cur)}　已玩 ${hours(cur.playtime)}`, go: () => done({ act: 'continue', slot: cur.slot }) });
      this.items.push({ id: 'new', name: '新的开始', note: free ? '从门前浅滩的那一竿起' : '三个存档都满了，先腾出一个', go: () => { if (free) done({ act: 'new', slot: free.slot }); else this.ui.open('save', { title: i, done }); } });
      if (cur || this.ui.saves?.importText) this.items.push({ id: 'slots', name: '存档', note: cur ? `${i.slots.filter((s) => !s.empty).length} / ${i.slots.length}` : '有抄本的，从这里读入', go: () => this.ui.open('save', { title: i, done }) }); this.items.push({ id: 'set', name: '设置', note: '声音、画面、操作、辅助', go: () => this.ui.open('settings') });
      this.els = this.items.map((it, n) => h('button.t-it', { onclick: () => { if (this.cur !== n) this.move(n); it.go(); }, onpointerenter: () => this.move(n) }, h('i'), h('span', null, it.name))); this.row.replaceChildren(...this.els); this.cur = -1; this.layout(); this.open = true; this.el.classList.add('on'); this.str.reset(); this.onChange(); this.move(0);
    });
  }
  private move(n: number) { if (n === this.cur) return; this.cur = n; this.els.forEach((e, i) => e.classList.toggle('foc', i === n)); this.note.textContent = this.items[n]?.note ?? ''; const x = parseFloat(this.els[n]?.style.left ?? '0'); this.str.pluck(x / Math.max(1, this.v?.w ?? 1), 9); this.audio.note(([0, 2, 3, 4, 1] as const)[n % 5]!, 0.7); this.idle = 0; }
  tick(dt: number) { if (!this.open) return; if ((this.idle += dt) > 5) { this.idle = 0; this.str.pluck(0.15 + Math.random() * 0.7, 4); } this.str.draw({ tension: 0.5, lo: 0.4, hi: 0.8, zone: 'loose', hp: 1, hpMax: 1, vib: 0.02, hook: 0, out: 0, reel: 0, heat: 0, ice: 0, shock: 0 }, dt); }
  key(code: string): boolean { if (!this.open) return false; const d = DIRS[code]; if (d) { const s = d[0] || d[1]; this.move((this.cur + s + this.els.length) % this.els.length); return true; } if (OK_KEYS.has(code)) { this.els[this.cur]?.click(); return true; } return false; }
}
registerPanel('save', (c) => {
  const a = c.arg as { title: TitleInfo; done(p: Pick): void } | undefined, hooks = c.ui.saves; c.title('存档', a ? '选一册接着写' : '回港、过夜与起鱼之后会自动存');
  const draw = () => {
    const list = hooks?.list() ?? a?.title.slots ?? []; if (!list.length) { c.body.replaceChildren(blank('此刻不能存档')); return; }
    c.body.replaceChildren(rows(list.map((s) => h('div.slot', null, row({ id: 'slot' + s.slot, lead: h('span.brush.sl-n', null, ['', '甲', '乙', '丙', '丁', '戊'][s.slot] ?? String(s.slot)), name: s.empty ? '空白' : s.name, note: s.empty ? null : `${slotLine(s)}　图鉴 ${s.dex ?? 0}　已玩 ${hours(s.playtime)}`, right: s.empty ? null : s.when ?? null, dim: s.empty, pick: async () => { if (a) { if (s.empty) { c.close(); a.done({ act: 'new', slot: s.slot }); } else { c.close(); a.done({ act: 'load', slot: s.slot }); } return; } if (s.empty || (await c.confirm({ title: '覆盖这一册？', text: `${s.name}\n${slotLine(s)}`, ok: '覆盖', danger: true }))) { if (hooks?.save(s.slot)) c.toast('记下了', 'good'); else c.toast('没能存下', 'bad'); draw(); } } }), !s.empty && h('button.p-x', { 'data-f': 'del' + s.slot, 'aria-label': '删除', onclick: async () => { if (!(await c.confirm({ title: '撕掉这一册？', text: `${s.name}\n${slotLine(s)}\n撕了就没有了。`, ok: '撕掉', danger: true }))) return; if (a) { c.close(); a.done({ act: 'del', slot: s.slot }); } else { hooks?.del(s.slot); draw(); } } }, icon('trash'))))));
    const word = hooks?.note?.(); if (word) c.body.append(h('p.sl-cloud', null, word));
    if (hooks?.exportText) c.foot.replaceChildren(...(a ? [] : [btn('抄出一份', () => copy(hooks.exportText!()), { kind: 'quiet' })]), btn('从抄本读入', () => paste(), { kind: 'quiet' })); c.focus();
  };
  // 沙盒页面不给读剪贴板，写也未必让：都留一块能手动复制粘贴的纸
  const sheet = (text: string, tip: string, ...keys: HTMLElement[]) => { const t = h('textarea.sl-text', { rows: 5, spellcheck: false, 'aria-label': tip }) as HTMLTextAreaElement; t.value = text; c.body.replaceChildren(h('p.sl-cloud', null, tip), t); c.foot.replaceChildren(...keys, btn('回去', draw, { kind: 'quiet' })); t.focus(); if (text) t.select(); return t; };
  const copy = async (text: string) => { try { await navigator.clipboard.writeText(text); c.toast('已抄到剪贴板，找个地方贴好', 'good'); } catch { sheet(text, '剪贴板不让写。长按或 Ctrl+C 自己抄走，存到备忘录里。'); } };
  const paste = () => { const t: HTMLTextAreaElement = sheet('', a ? '把抄本整段粘到这里，会放进一册空的。' : '把抄本整段粘到这里。读入后会接替眼下这一册。', btn('读入', () => { const text = t.value.trim(); if (!text) { c.toast('纸上还是空的', 'bad'); return; } const e = hooks?.importText?.(text); if (e) c.toast(e, 'bad'); else c.toast('读入了', 'good'); }, { kind: 'seal' })); };
  draw(); return { size: 'wide', refresh: draw };
});
