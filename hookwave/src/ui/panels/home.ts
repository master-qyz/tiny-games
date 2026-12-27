// Home：Backbeat 的实景。点房子，镜头推到门口：屋主说句话，五级各一行，右下角动工或进门。
// Juice Bar 的吧台是同一个面板的另一面（arg = 'tea'），从那栋房子进去。
import { HOME, HOME_MAP, TEAS, type HomeId } from '../../data/home';
import { T, t } from '../../i18n';
import { registry } from '../../sim/build';
import type { PanelCtx, PanelView } from '../api';
import { h, num, svg } from '../dom';
import { btn, matLabel, meter, pips, price, rich } from '../dom-kit';
import { registerPanel } from '../dom-panel';
import { icon } from '../icons';
import { personSvg } from '../portrait';
import { type Light, SITE, VH, VW, glassSvg, sceneSvg } from './home-art';
import { act, diff, diffLine, keeper, npcName, real, redraw, refocus, trial } from './shared';
import './home.css';

const lightAt = (h24: number): Light => (h24 < 5.5 || h24 > 19.5 ? 'night' : h24 < 7.5 || h24 > 17 ? 'gold' : 'day');
/** 门后面是哪个面板；second 是门边的第二件事 */
const DOOR: Record<HomeId, { name: string; to: [id: string, arg?: unknown]; second?: [name: string, icon: string, id: string, arg?: unknown] } | null> = {
  market: { name: t('Go to market'), to: ['fishshop'] }, workshop: { name: t('Open the Workshop'), to: ['gear'], second: [t('Tuning'), 'gear', 'forge'] }, boatyard: { name: t('See the boats'), to: ['ship'] }, museum: { name: t('See your records'), to: ['records'], second: [t('Fish-dex'), 'book', 'dex'] },
  aquarium: { name: t('Visit the fish'), to: ['pond'] }, smokehouse: null, beacon: null, juicebar: { name: t('Get a drink'), to: ['home', 'tea'], second: [t('Gigs'), 'gigs', 'board'] }, studio: { name: t('Open Styles'), to: ['school'], second: [t('Sound Check'), 'pads', 'soundcheck'] }, tourpier: { name: t('Go aboard'), to: ['expedition'] },
};
/** 各级要用到的开关：没有它，门还开不了 */
const NEED: Partial<Record<HomeId, 'tea' | 'exp'>> = { juicebar: 'tea', tourpier: 'exp' };

registerPanel('home', (c) => (c.arg === 'tea' ? juice(c) : isle(c)));

function isle(c: PanelCtx): PanelView {
  const P = c.progress, s = P.s, lvOf = (id: string) => P.s.home[id] ?? 0, can = (id: HomeId) => !P.can({ c: 'build', id }), arg = c.arg as string | undefined; let sel: HomeId | '' = arg && HOME_MAP.has(arg) ? (arg as HomeId) : '', said = '', last: HomeId = 'market', drawn = '';
  c.title(t('Backbeat'), t('Home. Tap a house to go in'));
  const stage = h('div.hm-st'), side = h('aside.hm-sd.scroll'), tags = h('div.hm-tags'), light = lightAt(s.time), wrap = h('div.hm', { class: light }, stage, side); c.body.append(wrap);
  const cam = () => { const on = sel !== ''; wrap.classList.toggle('in', on); if (on) { const [x, y] = SITE[sel as HomeId]; stage.style.setProperty('--fx', (x / VW).toFixed(4)); stage.style.setProperty('--fy', ((y - 62) / VH).toFixed(4)); } };
  /** 房子变了样才重画，平时只挪镜头 */
  const paint = () => { const key = HOME.map((b) => lvOf(b.id)).join(); if (key === drawn) return; drawn = key; const [a, b, f] = sceneSvg(lvOf, light), [bx, by] = SITE.beacon, top = by - 155 - lvOf('beacon') * 9; stage.replaceChildren(h('div.hm-ly', null, svg(a)), h('div.hm-ly.isle', null, svg(b), lvOf('beacon') > 0 && light !== 'day' && h('i.hm-beam', { style: { left: `${(bx / VW) * 100}%`, top: `${(top / VH) * 100}%` } })), h('div.hm-ly.sea', null, svg(f)), tags); };
  const pick = (id: HomeId | '') => { if (sel) last = sel; sel = id; said = ''; if (id) c.string.pluck(SITE[id][0] / VW, 1); draw(); };
  const draw = () => { paint(); cam(); marks(); if (sel) { const top = side.scrollTop, same = side.dataset.at === sel; side.dataset.at = sel; side.replaceChildren(...real(...sheet(HOME_MAP.get(sel)!.id))); side.scrollTop = same ? top : 0; } foot(); refocus(c); };
  function marks() {
    tags.replaceChildren(...HOME.map((b) => { const lv = lvOf(b.id), ok = can(b.id), [x, y] = SITE[b.id]; return h('button.hm-b', { class: `${lv ? '' : 'lot'} ${ok ? 'ok' : ''}`, 'data-f': b.id, 'data-first': !sel && (arg === 'build' ? ok : b.id === last), tabindex: sel ? -1 : 0, 'aria-label': `${b.name}. ${lv ? T`Level ${lv} of 5` : t('Empty lot')}`, style: { left: `${(x / VW) * 100}%`, top: `${(y / VH) * 100}%` }, onclick: () => pick(b.id) }, h('span.hm-n', null, h('b.tt', null, b.name), lv > 0 && h('i.hm-p', null, Array.from({ length: 5 }, (_, i) => h('u', { class: i < lv ? 'on' : '' }))), ok && h('em', { title: t('You can build this now') }, icon('up')))); }));
  }
  function sheet(id: HomeId): (HTMLElement | null | false)[] {
    const d = HOME_MAP.get(id)!, lv = lvOf(id), off = P.can({ c: 'build', id }), D = d.levels[lv]?.mods ? diff(P.loadout(), trial(c, (g) => { g.home = { ...g.home, [id]: lv + 1 }; })) : [], door = DOOR[id];
    return [h('header.hm-hd', null, h('h3.tt', null, d.name), h('p', null, lv ? pips(lv, 5, { label: T`Level ${lv}` }) : h('span.lb.mute', null, t('Empty lot')))), keeper(c, d.keeper, said || d.blurb, said ? 'happy' : 'calm'), extras(id, lv, door?.second),
      h('ol.hm-l', null, d.levels.map((l, i) => { const done = i < lv, next = i === lv; return h('li', { class: done ? 'on' : next ? 'nx' : '' }, h('b.n', null, done ? icon('check') : String(i + 1)), h('div', null, h('p', null, rich(l.desc)), next && D.length > 0 && h('p.hm-df', null, diffLine(D, 3)), next && price(P.price('build:' + id), s), next && off && h('p.hm-no', null, off), !done && !next && s.lv < l.lv && h('small.mute', null, T`Opens at your level ${l.lv}`))); }))];
  }
  /** 门边那一两件小事。周边摊和灯塔没有门，事情就在这儿办完 */
  function extras(id: HomeId, lv: number, second?: [string, string, string, unknown?]): HTMLElement | null {
    const k: HTMLElement[] = []; if (!lv && id !== 'beacon') return null;
    if (second) k.push(btn(second[0], () => c.ui.open(second[2] as never, second[3]), { icon: second[1], id: 'more' }));
    if (id === 'beacon') { k.push(rest()); if (P.fx('omen') > 0) k.push(btn(t('Ask for new weather'), () => act(c, 'omen'), { id: 'omen', icon: 'cloudy' })); }
    if (id === 'smokehouse') k.push(earned(true)); return k.length ? h('div.hm-ex', null, k) : null;
  }
  const rest = () => btn(t('Rest here'), () => act(c, 'rest'), { id: 'rest', icon: 'moon', kind: 'quiet', off: s.docked ? null : t('Dock at a harbor first') });
  /** 离线攒下的东西。全岛视图只给钱数与进度，进了摊子才逐样列 */
  function earned(all: boolean): HTMLElement {
    const p = P.pending(), m = [...Object.entries(p.mats).filter(([, v]) => v).map(([k, v]) => [matLabel(k as never), v] as const), ...Object.entries(p.baits).filter(([, v]) => v).map(([k, v]) => [registry.baits.get(k)?.name ?? k, v] as const)];
    return h('div.hm-er', { class: all ? 'all' : '' }, meter(all ? t('Waiting for you') : [icon('merch'), h('b.n', null, num(p.coin))], p.hours, Math.max(1, p.capHours), { right: T`${p.hours.toFixed(1)} of ${p.capHours} h` }), all && h('p', null, p.coin > 0 && h('b.n', null, icon('clam'), num(p.coin)), m.map(([n, v]) => h('span', null, `${n} `, h('b.n', null, `×${v}`))), !p.coin && !m.length && h('span.mute', null, t('Nothing yet. Go fish for a while.'))));
  }
  const collect = (kind: 'main' | 'line') => btn(t('Collect'), () => { if (c.run({ c: 'collect' })) { c.audio.play('ui.coin'); c.string.pluck(0.9, 1.2); draw(); } }, { id: 'collect', icon: 'clam', kind, note: P.pending().coin > 0 ? num(P.pending().coin) : undefined, off: P.can({ c: 'collect' }) });
  function foot() {
    if (!sel) { const shop = lvOf('smokehouse') > 0; c.foot.replaceChildren(...real(shop && h('div.hm-ft.foot-l', null, earned(false)), rest(), shop && collect(P.can({ c: 'collect' }) ? 'line' : 'main'))); return; }
    const id = sel, lv = lvOf(id), door = DOOR[id], d = HOME_MAP.get(id)!, off = P.can({ c: 'build', id }), need = NEED[id], shut = need && !P.fx(need) ? t('Build it first') : null, build = lv < d.levels.length && btn(lv ? T`Build level ${lv + 1}` : t('Build it'), () => { if (!c.run({ c: 'build', id })) return; said = lv ? t('Look at that. Bigger already.') : t('It has a roof! Come in, come in.'); c.string.pluck(0.7, 1.6); wrap.classList.remove('thud'); void wrap.offsetWidth; wrap.classList.add('thud'); draw(); }, { kind: off ? 'line' : 'main', id: 'build', off, icon: 'up' });
    c.foot.replaceChildren(...real(id === 'smokehouse' ? lv > 0 && collect('line') : door && btn(door.name, () => c.ui.open(door.to[0] as never, door.to[1]), { kind: off || !build ? 'main' : 'line', id: 'door', off: shut }), build));
  }
  // 推进去以后，「返回」先退回全岛
  c.root.addEventListener('click', (e) => { if (sel && (e.target as Element).closest('.p-head > .rbtn') && (e.target as Element).closest('[data-panel="home"]')) { e.stopPropagation(); pick(''); } }, true);
  stage.addEventListener('click', (e) => { if (sel && !(e.target as Element).closest('.hm-b')) pick(''); }); draw(); return { size: 'free', veil: 0, refresh: draw, key: (k) => { if (sel && (k === 'Escape' || k === 'Backspace')) { pick(''); return true; } } };
}

// ───── Juice Bar 的吧台 ─────
function juice(c: PanelCtx): PanelView {
  const P = c.progress, s = P.s, who = HOME_MAP.get('juicebar')!.keeper; let sel = s.tea?.day === s.day ? s.tea.id : TEAS[0]!.id; c.title(t('Juice Bar'), t('One drink a day. It lasts until night'));
  const draw = () => {
    const n = P.fx('tea'), cur = s.tea?.day === s.day ? s.tea.id : null, base = P.price('tea')?.coin ?? 0, i = Math.max(0, TEAS.findIndex((x) => x.id === sel)), d = TEAS[i]!, open = i < n, cost = { coin: Math.round((base * d.coin) / 5) * 5 };
    redraw(c, h('div.jb', null, h('div.jb-p', null, svg(personSvg(who, cur ? 'happy' : 'calm', { bust: true }))), h('div.jb-w', null, h('p.jb-s', null, h('b.lb', null, npcName(who)), cur ? t('You had one today. Two and you will float.') : t('One a day. Pick a glass.')), h('div.jb-t', null, open ? [h('h3.tt', null, d.name), h('p', null, rich(d.desc))] : [h('h3.tt', null, '???'), h('p.mute', null, t('Make the Juice Bar bigger to unlock this one.'))])),
      h('div.jb-c', { role: 'list' }, TEAS.map((x, k) => h('button.jb-g', { class: `${x.id === sel ? 'on' : ''} ${k >= n ? 'off' : ''} ${cur === x.id ? 'had' : ''}`, 'data-f': x.id, 'data-first': x.id === sel, 'aria-label': k < n ? x.name : '???', onclick: () => { sel = x.id; c.string.pluck((k + 0.5) / TEAS.length, 0.9); draw(); } }, svg(glassSvg(k, k >= n)), cur === x.id && h('i', null, icon('check')))))));
    c.foot.replaceChildren(...real(!cur && open && price(cost, s), btn(cur ? t('See you tomorrow') : t('Drink it'), () => { if (c.run({ c: 'tea', id: d.id })) { c.audio.play('ui.good'); c.string.pluck((i + 0.5) / TEAS.length, 1.6); c.toast(T`${d.name}. Good until night.`, 'good'); draw(); } }, { kind: 'main', id: 'drink', off: !open ? t('Make the Juice Bar bigger to unlock this one.') : P.can({ c: 'tea', id: d.id }) }))); refocus(c);
  };
  draw(); return { size: 'free', veil: 0, refresh: draw };
}
