// Freestyle 的路线图：夜海上一把散开的弦，从左弹到右。走过的弦亮着、还在响；尽头伏着那位 Titan 的影子。
import type { Foe, MapNode, NodeKind } from '../../sim/expedition/api';
import { ROWS, type Run } from '../../sim/expedition';
import { MOVE_MAP } from '../../data/moves';
import { REGIONS } from '../../data/regions';
import { SPECIES_MAP } from '../../data/species';
import { WEATHER_NAME, slotOf } from '../../world/env';
import { T, t } from '../../i18n';
import { clock, h, lenText, svg } from '../dom';
import { chip, rich } from '../dom-kit';
import { hasIcon, icon } from '../icons';
import { act, pic, tierText, type Kid } from './shared';
import { type View, deckInfo, deckList, loopRing } from './expedition-cards';

/** 站名、图标、一句白话。形状在样式里按 k-xx 分：鱼圆、Diva 星、夜市方、怪事菱形、歇脚胶囊、Headliner 大圆 */
export const KIND: Record<NodeKind, { name: string; icon: string; text: string; go: string }> = {
  fish: { name: t('Fishing spot'), icon: 'fish', text: t('One fish. Win and you pick a Loop.'), go: t('Sail to the spot') }, elite: { name: /* tl: 精英鱼，脾气大的大牌 */ t('Diva'), icon: 'star', text: t('The biggest ego around, and the biggest fish. Better Loops, more tickets.'), go: t('Meet the Diva') }, shop: { name: t('The Afterparty'), icon: 'market', text: t('Mirage has the lights on. Buy Loops, fix your Line, trade.'), go: t('Join the party') }, event: { name: t('Something odd'), icon: 'help', text: t('There is something out there. Could be anything.'), go: t('Take a look') },
  rest: { name: t('Rest stop'), icon: 'moon', text: t('Calm water. Fix your Line, practice, or hum. Pick one.'), go: t('Take a break') }, lord: { name: t('Headliner'), icon: 'trophy', text: t('The star of this sea sent an Echo. An Echo is plenty. Win and you get a Gold Record.'), go: t('Face the Headliner') }, giant: { name: t('Titan'), icon: 'wave', text: t('The end of the line. First you see a mountain. Then the mountain moves.'), go: t('Face the Titan') },
};
export const GIFT: Record<string, { icon: string; text: string }> = { pu: { icon: 'mixer', text: t('Loops from your Style are more likely') }, bian: { icon: 'up', text: t('Level ups are more likely') }, po: { icon: 'pads', text: t('Samples are more likely') }, qi: { icon: 'vinyl', text: t('A Gold Record is likely') }, xian: { icon: 'line', text: t('A win also fixes some Line') }, qian: { icon: 'ticket', text: t('A win pays extra tickets') } };

function chart(v: View): HTMLElement {
  const { r, ui, c } = v, s = r.s, cols = s.map.map((n) => n.col), lo = Math.min(...cols), wide = Math.max(1, Math.max(...cols) - lo), rows = Math.max(ROWS, ...s.map.map((n) => n.row)), Y = (n: MapNode) => (n.col === 1.5 ? 50 : 12 + ((n.col - lo) / wide) * 74 + n.jy * 3), X = (n: MapNode) => 9 + (n.row / rows) * 80 + n.jx * 1.4;
  const can = new Set(r.choices().map((n) => n.id)), walked = new Set(s.path), by = new Map(s.map.map((n) => [n.id, n])), sel = by.get(ui.sel), end = s.map[s.map.length - 1]!; let wires = '', hot = '';
  const wire = (x1: number, y1: number, x2: number, y2: number, k: string) => { const a = x1 * 10, b = y1 * 5.6, p = x2 * 10, q = y2 * 5.6; return `<path class="${k}" d="M${a.toFixed(0)} ${b.toFixed(0)}C${(a + (p - a) * 0.45).toFixed(0)} ${b.toFixed(0)} ${(a + (p - a) * 0.55).toFixed(0)} ${q.toFixed(0)} ${p.toFixed(0)} ${q.toFixed(0)}"/>`; };
  for (const a of s.map) for (const id of a.next) { const b = by.get(id)!, on = walked.has(a.id) && walked.has(b.id), live = s.at === a.id && s.phase === 'map', w = wire(X(a), Y(a), X(b), Y(b), on ? 'on' : live ? (sel === b ? 'go sel' : 'go') : ''); if (on || live) hot += w; else wires += w; }
  if (!s.at) for (const n of s.map) if (n.row === 0) hot += wire(0, 50, X(n), Y(n), sel === n ? 'go sel' : 'go'); const first = by.get(s.path[0] ?? ''); if (first) hot += wire(0, 50, X(first), Y(first), 'on');
  const boss = SPECIES_MAP.get(end.foe!.sp), short = !!document.querySelector('.is-short');
  return h('div.rm', null, h('div.rm-g', null, boss && c.fish(boss, short ? 330 : 640, short ? 165 : 320, false)), svg(`<svg class="rm-w" viewBox="0 0 1000 560" preserveAspectRatio="none" aria-hidden="true">${wires}${hot}</svg>`),
    s.map.map((n) => { const k = KIND[n.kind], go = can.has(n.id), g = n.gift && n.kind !== 'lord' && n.kind !== 'giant' ? GIFT[n.gift] : null; return h('button.rn', { class: `k-${n.kind} ${go ? 'go' : ''} ${walked.has(n.id) ? 'was' : ''} ${s.at === n.id ? 'at' : ''} ${sel === n ? 'on' : ''}`, 'data-f': n.id, 'data-first': sel ? sel === n : go, style: { left: `${X(n)}%`, top: `${Y(n)}%` }, 'aria-label': k.name, onclick: () => { if (ui.sel === n.id && go) { r.choose(n.id); ui.sel = ''; } else ui.sel = n.id; c.string.pluck(X(n) / 100, 0.9); v.draw(); } }, h('i'), icon(k.icon), g && h('u', null, icon(g.icon))); }));
}
/** 这条鱼是谁、什么天、多学了什么 */
export function foeInfo(v: View, f: Foe, gift?: string): Kid {
  const { c, r } = v, sp = SPECIES_MAP.get(f.sp)!, seen = (c.progress.s.dex[f.sp]?.seen ?? 0) > 0, big = f.kind !== 'lord' && f.kind !== 'giant' && !!f.fish.big, g = gift && f.kind !== 'giant' ? GIFT[gift] : null, wx = f.weather as string;
  return [h('h4.tt.rf-n', null, seen ? sp.name : f.kind === 'giant' ? t('A mountain') : t('Never met')), h('p.mute', null, seen ? sp.epithet : t('Just a shadow so far')), h('div.rf-c', null, chip(f.kind === 'lord' ? t('Headliner') : f.kind === 'giant' ? t('Titan') : tierText(sp.tier)), big && chip(t('XXL')), seen && f.kind !== 'giant' && chip(lenText(f.fish.len)), chip(`${clock(f.time)} · ${WEATHER_NAME[f.weather]}`, { icon: hasIcon(wx) ? wx : slotOf(f.time) === 'night' ? 'moon' : 'sun' }), f.fog && chip(t('Fog: no hints'), { icon: 'eye' })),
    f.moves.length > 0 && h('p.rf-m', null, icon('warn'), h('span', null, T`New tricks: ${f.moves.map((m) => MOVE_MAP.get(m.id)?.name ?? m.id).join(', ')}`)), g && h('p.rf-m.g', null, icon(g.icon), h('span', null, g.text)), r.heat.stam > 1 && f.kind === 'giant' && h('p.mute', null, t('Your Encore makes it tougher.'))];
}
const legend = () => h('div.xi', null, h('h4.tt.rf-n', null, t('Pick your next stop')), h('ul.rm-k', null, (['fish', 'elite', 'shop', 'event', 'rest', 'lord'] as const).map((k) => h('li', { class: 'k-' + k }, h('span.rn', { class: `k-${k} was` }, h('i'), icon(KIND[k].icon)), KIND[k].name))), h('p.mute', null, t('The small badge shows what you are likely to win.')));
export function mapView(v: View): Kid {
  const { r, ui } = v, n = r.s.map.find((x) => x.id === ui.sel), k = n && KIND[n.kind];
  return h('div.rm-v', { style: pal(r) }, chart(v), h('div.rm-s.scroll', null, n && k ? h('div.xi', null, h('span.lb.live', null, k.name, n.done && ` · ${t('Done|~stop')}`), n.foe ? foeInfo(v, r.s.at === n.id && r.foe() ? r.foe()! : n.foe, n.gift) : null, h('p', null, rich(k.text))) : ui.sel ? deckInfo(v) : legend(), deckList(v)));
}
/** 图底用这片海自己的颜色，压得很暗 */
export const pal = (r: Run) => { const p = REGIONS[r.s.regions[r.s.layer]!].pal; return { '--xa': p.deep, '--xb': p.shallow }; };
/** 下竿之前：看清楚再打 */
export function fightView(v: View): Kid {
  const { c, r } = v, f = r.foe()!, seen = (c.progress.s.dex[f.sp]?.seen ?? 0) > 0, short = !!document.querySelector('.is-short'), k = KIND[f.kind];
  return h('div.rm-v.bt', { style: pal(r) }, h('div.bt-a', null, h('span.bt-r', null, loopRing({ id: f.sp, kind: 'node', ch: '' })), h('div.bt-f', null, pic(c, f.sp, short ? 380 : 760, short ? 190 : 380, { known: seen }))), h('div.rm-s.scroll', null, h('div.xi', null, h('span.lb.live', null, k.name), foeInfo(v, f, r.s.foeGift), h('p', null, rich(k.text))), deckInfo(v), deckList(v)));
}
export const castOff = (v: View) => { act(v.c, 'expedition:fight'); };
