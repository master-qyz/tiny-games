// 港口：人像乐队一样在弦上排成一排，点谁跟谁说话；去处是左边一列图标；右下永远是「出海」。中间整块留给港口的景。
import type { AudioApi } from '../audio/api';
import type { HarborHudInfo, UiApi } from './api';
import { t } from '../i18n';
import { clock, cls, h, sty, svg, txt } from './dom';
import { btn, rich } from './dom-kit';
import { DIRS, Nav, OK_KEYS } from './dom-nav';
import { WX, wxIcon } from './hud-sail';
import { icon } from './icons';
import { hasPerson, personSvg } from './portrait';
import { npc } from './dialog';
import { live } from './string';
import './hud-harbor.css';

type Item = HarborHudInfo['items'][number];
const PLACE: Record<string, string> = { rest: 'moon', 'open:home': 'home', 'open:pond': 'aquarium', 'open:board': 'gigs', 'open:expedition': 'ferry', 'open:loadout': 'rod', 'open:chart': 'tour', 'open:fishshop': 'market', 'open:gear': 'workshop', 'open:forge': 'workshop', 'open:ship': 'boatyard', 'open:dex': 'book', 'open:save': 'save' };
const BADGE: Record<string, string> = { new: 'star', quest: 'quest', ready: 'check' };
export class HarborHud {
  readonly el = h('div.hud.hud-harbor'); private name = h('div.h-name.tt.over'); private wx = h('span'); private tm = h('b.n'); private sub = h('b'); private strip = h('div.h-strip'); private places = h('div.h-places'); private exit = h('div.h-exit'); private nav: Nav; private wxK = ''; private nameK = ''; key = '';
  constructor(private act: (a: string) => void, private audio: AudioApi, private ui: Pick<UiApi, 'toast'>) {
    const s = live({ pin: false, amp: 0.36, over: true }); this.el.append(h('div.h-head', null, this.name, h('div.s-bar', null, h('span', null, this.wx, this.tm), h('span', null, this.sub))), this.places, h('div.h-band', null, h('div.h-str', null, s.el), this.strip, this.exit)); this.nav = new Nav(this.el, () => audio.play('ui.move'));
    this.strip.addEventListener('scroll', this.more, { passive: true }); new ResizeObserver(() => this.crowd()).observe(this.strip); this.strip.addEventListener('wheel', (e) => { if (!e.deltaX) this.strip.scrollLeft += e.deltaY; }, { passive: true });
  }
  private more = () => { const s = this.strip; cls(s, 'more-l', s.scrollLeft > 4); cls(s, 'more-r', s.scrollWidth - s.scrollLeft - s.clientWidth > 4); };
  /** 身份最多写两行，有一个人写不下就全体只写名字 */
  private crowd() { const s = this.strip; s.classList.remove('many'); const over = s.childElementCount > 6 || [...s.querySelectorAll<HTMLElement>('small')].some((e) => e.offsetHeight > 2.7 * parseFloat(getComputedStyle(e).fontSize)); s.classList.toggle('many', over); this.more(); }
  /** 刚靠港：从头看起，不停在上一座港滚到的地方 */
  top() { this.strip.scrollLeft = 0; this.places.scrollLeft = 0; this.nav.set(null); }
  /** 方向键走人与去处，回车确认；没选中任何一个时回车不归这里管 */
  route(code: string, repeat: boolean): boolean {
    if (DIRS[code]) { if (!this.nav.cur?.isConnected) { this.nav.set(null); this.nav.set(this.nav.list()[0] ?? null); this.audio.play('ui.move'); } else this.nav.key(code); return true; }
    if (OK_KEYS.has(code) && this.nav.cur?.isConnected && !repeat) { this.nav.cur.click(); return true; } return false;
  }
  update(i: HarborHudInfo) {
    const nk = i.name + innerWidth; if (nk !== this.nameK && this.name.clientWidth) { this.nameK = nk; txt(this.name, i.name); this.name.classList.remove('long'); this.name.classList.toggle('long', this.name.offsetHeight > 1.7 * parseFloat(getComputedStyle(this.name).fontSize)); /* 名字折了行就小一号，不然压到下面那列去处 */ } else if (!this.nameK) txt(this.name, i.name); const e = i.env, k0 = e.weather + (e.time < 5.5 || e.time > 19); if (k0 !== this.wxK) { this.wxK = k0; this.wx.replaceChildren(wxIcon(e.weather, e.time)); this.wx.title = WX[e.weather] ?? ''; } txt(this.tm, clock(Math.floor(e.time * 6) / 6)); txt(this.sub, i.sub ?? ''); (this.sub.parentElement as HTMLElement).hidden = !i.sub;
    const short = !!this.el.closest('.bp-phone'), k = i.items.map((x) => x.act + x.label + x.badge + (x.off ?? '') + (x.note ?? '')).join() + short; if (k === this.key) return; this.key = k; const keep = this.nav.cur?.dataset.f, people: HTMLElement[] = [], places: HTMLElement[] = []; let out: Item | undefined;
    for (const x of i.items) { if (x.act === 'leave') out = x; else (x.npc ? people : places).push(this.one(x, short)); }
    this.strip.replaceChildren(...people); sty(this.strip, '--n', String(people.length)); this.places.replaceChildren(...places); this.exit.replaceChildren(...(out ? [btn(out.label, () => this.go(out!), { kind: 'main', id: 'leave', note: out.note, off: out.off })] : []));
    const f = keep && this.nav.list().find((q) => q.dataset.f === keep); this.nav.cur = null; if (f) this.nav.set(f, false); this.crowd();
  }
  private go(x: Item) { if (x.off) { this.audio.play('ui.deny'); this.ui.toast(x.off, 'bad'); } else { this.audio.play('ui.tap'); this.act(x.act); } }
  /** 矮屏放不下左边那一列，去处改成页头下一横排圆钮，名字在钮下面 */
  private one(x: Item, short: boolean) {
    const n = npc(x.npc), id = x.npc && (hasPerson(x.npc) || n) ? x.npc : null, bd = x.badge && h('i.h-bd', { class: 'h-' + x.badge }, icon(BADGE[x.badge]!));
    return h(id ? 'button.h-p' : 'button.h-l', { class: x.off ? 'no' : '', 'data-f': x.act, 'aria-label': x.label, onclick: () => this.go(x) }, id ? h('span.h-bust', null, svg(personSvg(id, x.badge === 'ready' ? 'happy' : 'calm', { bust: true }))) : h('span.h-ic', null, icon(PLACE[x.act] ?? (x.act.startsWith('giant') ? 'crown' : x.act.startsWith('find') ? 'search' : 'pin'))), bd, h('span.h-tx', null, h('b.tt', { class: short && !id ? 'over' : '' }, x.label), x.note && h('small', null, rich(x.note))));
  }
}
