// How to play：一页看完。上面五个动作，幽灵拇指轮流在真控件的样子上演一遍；下面十六手，点哪手看哪手。
// 键位去设置里改，这里只告诉手指往哪放。
import type { Tech } from '../../core/types';
import { TECH_INFO } from '../../core/types';
import { t, T } from '../../i18n';
import { h, sty, svg } from '../dom';
import { btn, cap, live, rich } from '../dom-kit';
import { registerPanel } from '../dom-panel';
import { icon, techIcon, type TechNode } from '../icons';
import { type KeyId, keyName } from '../keymap';
import { refocus } from './shared';
import './help.css';

type Move = 'reel' | 'give' | 'lean' | 'strike' | 'off';
interface Act5 { id: Move; name: string; text: string; keys: KeyId[]; pad: string[]; art: string; /** 拇指在这一刻的位置（画里坐标）与按下多深；-1 是抬走了 */ thumb: (u: number) => [x: number, y: number, press: number] }
const ease = (x: number) => x * x * (3 - 2 * x), tap = (u: number, a: number, b: number) => (u < a || u > b ? 0 : Math.sin(((u - a) / (b - a)) * Math.PI));
/** 轮柄：上放下收，同一只胶囊 */
const wheel = (down: boolean) => `<rect x="62" y="8" width="56" height="104" rx="28" class="b"/><path d="${down ? 'M62 61H118V84A28 28 0 0 1 62 84Z' : 'M62 59H118V36A28 28 0 0 0 62 36Z'}" class="hot"/><path d="M80 38l10 -10 10 10M80 82l10 10 10 -10" class="ln"/>`;
const ACTS: Act5[] = [
  { id: 'reel', name: t('Reel|~action'), text: t('Pull it in. The string gets tight.'), keys: ['reel'], pad: ['RT'], art: wheel(true), thumb: (u) => [92, 90, u < 0.16 ? u / 0.16 : u > 0.84 ? (1 - u) / 0.16 : 1] },
  { id: 'give', name: t('Give|~action'), text: t('Let line out. The string gets loose.'), keys: ['give'], pad: ['LT'], art: wheel(false), thumb: (u) => [92, 34, u < 0.16 ? u / 0.16 : u > 0.84 ? (1 - u) / 0.16 : 1] },
  { id: 'lean', name: t('Lean|~action'), text: t('Tip the rod. Mostly against the fish.'), keys: ['up', 'left', 'down', 'right'], pad: ['LS'], art: '<circle cx="90" cy="60" r="52" class="b"/><path d="M127 23A52 52 0 0 1 127 97L113 83A32 32 0 0 0 113 37Z" class="hot"/><path d="M50 52l-8 8 8 8M82 26l8 -8 8 8M82 94l8 8 8 -8" class="ln"/><g class="kn"><circle cx="90" cy="60" r="22" class="k"/></g>', thumb: (u) => [90 + 30 * (u < 0.3 ? ease(u / 0.3) : u > 0.8 ? ease((1 - u) / 0.2) : 1), 62, 0.7] },
  { id: 'strike', name: t('Strike|~action'), text: t('One quick tap, when the ring closes.'), keys: ['strike'], pad: ['A'], art: '<circle cx="90" cy="60" r="34" class="b"/><circle cx="90" cy="60" r="34" class="ring"/><g transform="translate(69 39) scale(1.75)" class="ic">*</g>', thumb: (u) => [94, 66, tap(u, 0.56, 0.78)] },
  { id: 'off', name: t('Hands off|~action'), text: t('Let go of everything. That is a move too.'), keys: [], pad: [], art: '<path d="M68 8H112L142 38V82L112 112H68L38 82V38Z" class="b dash"/><path d="M78 40V80M102 40V80" class="ln fat"/>', thumb: (u) => [90 + 44 * ease(Math.min(1, u * 2.4)), 66 - 30 * ease(Math.min(1, u * 2.4)), -ease(Math.min(1, u * 2.4))] },
];
const LAP = 1.9;

registerPanel('help', (c) => {
  const all = Object.keys(TECH_INFO) as Tech[], fam = (x: Tech) => c.progress.s.fam?.[x] ?? 0; let pick: Tech = typeof c.arg === 'string' && c.arg in TECH_INFO ? (c.arg as Tech) : 'oppose', big: TechNode | null = null, time = 0, on = -1;
  c.title(t('How to play'), t('Five moves. That is all of it'));
  const cells = ACTS.map((a) => { const pic = svg(`<svg viewBox="0 0 180 120" aria-hidden="true">${a.art.replace('*', icon('strike').innerHTML)}<g class="th"><g transform="rotate(-64)"><rect x="-15" y="-17" width="30" height="78" rx="15"/><rect x="-8" y="-12" width="16" height="15" rx="7" class="nl"/></g></g></svg>`), el = h('div.hw-a', { class: 'm-' + a.id }, pic, h('b.tt', null, a.name), h('p', null, a.text), h('span.hw-k', null, a.keys.map((k, i) => cap(keyName(k), a.pad[i])))); return { a, el, thumb: pic.querySelector<SVGElement>('.th')!, ring: pic.querySelector<SVGElement>('.ring'), knob: pic.querySelector<SVGElement>('.kn') }; });
  const zone = live({ amp: 0.5, gain: 1.4, wave: 2 }), info = h('div.hw-i'), grid = h('div.hw-g', null, all.map((x) => h('button', { 'data-f': x, 'data-first': x === pick, class: fam(x) ? '' : 'un', 'aria-label': TECH_INFO[x].name, onclick: () => { pick = x; c.string.pluck((all.indexOf(x) + 0.5) / all.length, 0.8); show(); } }, techIcon(x, { bare: true }), h('span', null, TECH_INFO[x].name))));
  c.body.append(h('div.hw-v', null, h('div.hw-5', null, cells.map((x) => x.el)), h('div.hw-z', null, zone.el, h('ol', null, ([['slack', t('Slack|~tension'), t('It can shake loose')], ['easy', t('Easy|~tension'), ''], ['sweet', t('Sweet Spot|~tension'), t('Stay here')], ['red', t('Red|~tension'), t('Fast, but it hurts')], ['snap', t('Snap|~tension'), '']] as const).map(([k, n, s]) => h('li', { class: 'z-' + k }, h('b.lb', null, n), s && h('small', null, s))))), h('div.hw-b', null, grid, info)));
  function show() {
    const i = TECH_INFO[pick], n = fam(pick); big = techIcon(pick, {}); grid.querySelectorAll<HTMLElement>('button').forEach((b) => { b.classList.toggle('on', b.dataset.f === pick); b.setAttribute('aria-pressed', String(b.dataset.f === pick)); b.toggleAttribute('data-first', b.dataset.f === pick); });
    info.replaceChildren(big, h('div', null, h('h3.tt', null, i.name), h('p', null, rich(i.tip)), h('small.mute', null, n ? T`You have done this ${n} times.` : t('You will meet this one soon.'))));
    c.foot.replaceChildren(btn(t('Controls'), () => c.ui.open('settings', 'ctrl'), { id: 'keys', icon: 'gamepad' }), btn(t('Practice it'), () => c.ui.open('soundcheck' as never, pick), { id: 'practice', kind: 'main', icon: 'pads', off: n || c.progress.s.taught.includes(pick) ? null : t('A fish has to show you this one first.') })); refocus(c);
  }
  /** 一次只有一个动作在演，轮着来 */
  function play() {
    const calm = !!c.ui.settings.calm, at = calm ? -1 : Math.floor(time / LAP) % ACTS.length, u = (time % LAP) / LAP; if (at !== on) { on = at; cells.forEach((x, i) => x.el.classList.toggle('on', i === at)); }
    cells.forEach((x, i) => { const v = i === at ? Math.min(1, u * 1.12) : calm ? 0.5 : 0, [px, py, p] = x.a.thumb(v), now = i === at || calm; sty(x.thumb, 'transform', `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px) scale(${(1.12 - 0.16 * Math.max(0, p)).toFixed(3)})`); sty(x.thumb, 'opacity', now ? (p < 0 ? (0.95 * (1 + p)).toFixed(2) : (0.55 + 0.4 * p).toFixed(2)) : 0); if (x.ring) sty(x.ring, 'transform', `scale(${(now ? 1 + 0.62 * Math.max(0, 1 - v / 0.62) : 1.3).toFixed(3)})`); if (x.knob) sty(x.knob, 'transform', `translateX(${(px - 90).toFixed(1)}px)`); });
  }
  show(); play(); return { size: 'free', veil: 0, tick: (dt) => { time += dt; play(); if (!c.ui.settings.calm) big?.set({ t: time }); } };
});
