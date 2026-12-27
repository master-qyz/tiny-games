// 标题画面。头一回来只有一只 PLAY 圆环，点一下就进海里；有存档才有字标与三颗大按钮。一根弦横穿整屏，字标骑在弦上。
import type { AudioApi } from '../audio/api';
import type { SlotInfo, TitleInfo, UiApi, UiSettings } from './api';
import { REGIONS } from '../data/regions';
import { SPECIES } from '../data/species';
import { P, T, t } from '../i18n';
import { cls, h, spanText } from './dom';
import { btn, blank, iconBtn } from './dom-kit';
import { registerPanel } from './dom-panel';
import { Nav } from './dom-nav';
import { icon, logo } from './icons';
import { live } from './string';
import { seaCol } from './theme';
import './lang-pick';
import type { Layout } from './touch';
import type { View } from './theme';
import './title.css';
export const slotLine = (s: SlotInfo) => [/* 没起过名字的存档就叫海域名，别念两遍 */ s.region && REGIONS[s.region]?.name !== s.name && REGIONS[s.region]?.name, s.lv && T`LV ${s.lv}`, s.day && T`Day ${s.day}`].filter(Boolean).join(' · ');
type Pick = { act: 'continue' | 'new' | 'load' | 'del'; slot: number };
export class Title {
  readonly el = h('div.title'); open = false; private nav: Nav; private str = live({ pin: false, amp: 0.42, gain: 1.5, wave: 0.8, over: true }); private idle = 0;
  constructor(private ui: UiApi, private audio: AudioApi, private onChange: () => void) { this.nav = new Nav(this.el, () => { audio.play('ui.move'); this.str.pluck(0.2 + Math.random() * 0.2, 0.8); this.idle = 0; }); this.el.addEventListener('click', (e) => { if ((e.target as Element).closest('[data-f]')) audio.play('ui.tap'); }, true); }
  place(_L: Layout, _v: View, _set: UiSettings) { /* 全由样式排 */ }
  show(i: TitleInfo): Promise<Pick> {
    return new Promise((res) => {
      const done = (p: Pick) => { this.open = false; this.el.classList.remove('on'); this.onChange(); res(p); }, cur = i.slots.find((s) => s.slot === i.current && !s.empty) ?? i.slots.find((s) => !s.empty), free = i.slots.find((s) => s.empty);
      const corner = h('div.t-corner', null, cur && iconBtn('save', t('Saves'), () => this.ui.open('save', { title: i, done })), iconBtn('globe', t('Language'), () => this.ui.open('lang')));
      const fresh = () => { if (free) done({ act: 'new', slot: free.slot }); else this.ui.open('save', { title: i, done }); };
      cls(this.el, 'first', !cur);
      if (!cur) this.el.replaceChildren(h('button.t-play.t-it', { 'data-f': 'play', 'data-first': true, 'aria-label': t('PLAY|~button'), onclick: fresh }, h('i'), h('i'), icon('play'), h('span.t-hand', null, icon('touch')), h('b.tt.over', null, t('PLAY|~button'))), corner);
      else {
        const go = btn(t('Continue'), () => done({ act: 'continue', slot: cur.slot }), { kind: 'main', id: 'go', first: true, key: ['Enter', 'A'] }), note = h('p.t-note', null, h('b', null, cur.name), h('span', null, slotLine(cur)), h('span', null, spanText(cur.playtime ?? 0)));
        go.classList.add('t-it'); // 试玩脚本（tools/play.mjs）靠这个类名进游戏
        this.el.replaceChildren(h('div.t-shade'), h('div.t-str', null, this.str.el), h('div.t-in', null, h('h1.t-logo', { 'aria-label': 'HOOKWAVE' }, logo('wide', { plate: true })), h('div.t-menu', null, h('div.t-go', null, go, note), btn(t('New Game'), fresh, { id: 'new', note: free ? undefined : t('All saves are full. Pick one to clear.') }), btn(t('Settings'), () => this.ui.open('settings'), { id: 'set' }))), corner);
        setTimeout(() => this.str.pluck(0.3, 1.8), 420);
      }
      this.open = true; this.el.classList.add('on'); this.nav.cur = null; this.nav.fix(); this.onChange();
    });
  }
  tick(dt: number) { if (!this.open) return; if ((this.idle += dt) > 6) { this.idle = 0; this.str.pluck(0.2 + Math.random() * 0.6, 0.9); } }
  key(code: string): boolean { return this.open && this.nav.key(code); }
}

/** 存档：一盒盒磁带。颜色是停在哪片海，卷带多少是图鉴走了多远 */
registerPanel('save', (c) => {
  const a = c.arg as { title: TitleInfo; done(p: Pick): void } | undefined, hooks = c.ui.saves; c.title(t('Saves'), a ? t('Pick a tape to play') : t('Saves by itself in port and after every catch'));
  const copy = async () => { const text = hooks!.exportText!(); try { await navigator.clipboard.writeText(text); c.toast(t('Save copied. Paste it somewhere safe.'), 'good'); } catch { sheet(text, t('Copy this text and keep it somewhere safe.')); } };
  // 沙盒页面不给读剪贴板，写也未必让：都留一块能手动复制粘贴的地方
  let inSheet = false; const sheet = (text: string, tip: string, ...keys: HTMLElement[]) => { const e = h('textarea.sv-text', { rows: 6, spellcheck: false, 'aria-label': tip, 'data-one': true }) as HTMLTextAreaElement; e.value = text; c.body.replaceChildren(h('div.sv-sheet', null, h('p', null, tip), e)); c.foot.replaceChildren(btn(t('Cancel'), draw, { kind: 'quiet', id: 'no' }), ...keys); inSheet = true; /* 存档是一整行，回车就当「好了」；不然手在键盘上的人出不了这个框 */ e.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); draw(); } else if (ev.key === 'Enter' && !ev.isComposing) { ev.preventDefault(); ev.stopPropagation(); (keys.at(-1) ?? e).click(); } }); e.focus(); if (text) e.select(); return e; };
  const paste = () => { const e: HTMLTextAreaElement = sheet('', a ? t('Paste your copied save here. It goes into an empty tape.') : t('Paste your copied save here. It replaces the game you are playing now.'), btn(t('Load it'), () => { const s = e.value.trim(); if (!s) { c.toast(t('Nothing pasted yet'), 'bad'); return; } const why = hooks?.importText?.(s); if (why) c.toast(why, 'bad'); else c.toast(t('Save loaded'), 'good'); }, { kind: 'main', id: 'load' })); };
  const pick = async (s: SlotInfo) => {
    if (a) { c.close(); a.done({ act: s.empty ? 'new' : 'load', slot: s.slot }); return; }
    if (!s.empty && !(await c.confirm({ title: t('Record over this tape?'), text: `${s.name} · ${slotLine(s)}`, ok: t('Record over it'), danger: true }))) return; if (hooks?.save(s.slot)) { c.toast(t('Saved'), 'good'); c.string.pluck(0.5, 1.4); } else c.toast(t('Could not save. Storage may be full.'), 'bad'); draw();
  };
  const del = async (s: SlotInfo) => { if (!(await c.confirm({ title: t('Erase this tape?'), text: T`${s.name} · ${slotLine(s)}. This cannot be undone.`, ok: t('Erase|~save'), danger: true }))) return; if (a) { c.close(); a.done({ act: 'del', slot: s.slot }); } else { hooks?.del(s.slot); draw(); } };
  function draw() {
    inSheet = false; const list = hooks?.list() ?? a?.title.slots ?? []; if (!list.length) { c.body.replaceChildren(blank(t('Saving is not available right now.'))); c.foot.replaceChildren(); return; }
    const reel = (f: number) => h('i.sv-r', { style: { '--f': f.toFixed(2) } }, h('u'));
    c.body.replaceChildren(h('div.sv', null, list.map((s) => { const f = Math.min(1, (s.dex ?? 0) / SPECIES.length); return h('div.sv-slot', { class: s.empty ? 'none' : '', style: s.region ? { '--tc': seaCol(s.region) } : undefined }, h('button.sv-tape', { 'data-f': 'slot' + s.slot, 'data-first': a ? s.slot === a.title.current : false, onclick: () => void pick(s) }, h('span.sv-lab', null, h('b.hero', null, String(s.slot)), h('span', null, h('strong.tt', null, s.empty ? t('Empty tape') : s.name), h('small', null, s.empty ? (a ? t('Start a new game here') : t('Save here')) : slotLine(s)))), h('span.sv-win', null, reel(1 - f * 0.55), h('em'), reel(0.45 + f * 0.55))), h('div.sv-ft', null, h('span', null, s.empty ? '' : [spanText(s.playtime ?? 0), P(s.dex ?? 0, '{0} species', '{0} species'), s.when].filter(Boolean).join(' · ')), !s.empty && iconBtnOf('trash', T`Erase tape ${s.slot}`, () => void del(s)))); })), hooks?.note?.() ? h('p.sv-cloud', null, icon('info'), hooks.note()) : '');
    c.foot.replaceChildren(...(hooks?.exportText && !a ? [btn(t('Copy save'), () => void copy(), { icon: 'export', id: 'out' })] : []), ...(hooks?.importText ? [btn(t('Paste save'), paste, { icon: 'import', id: 'in' })] : [])); c.focus();
  }
  draw(); return { refresh: () => { if (!inSheet) draw(); }, back: () => { if (!inSheet) return false; draw(); return true; } };
});
const iconBtnOf = (id: string, label: string, on: () => void) => { const e = iconBtn(id, label, on); e.classList.add('sv-x'); return e; };
