// 天涯远航的星图：一张裱好的夜海，路是船走过会发亮的线。左进右出，尽头伏着那位的影子。
import type { MapNode, NodeKind, Foe } from '../../sim/expedition/api';
import { ROWS, layerName, type Run } from '../../sim/expedition';
import { MOVE_MAP } from '../../data/moves';
import { REGIONS } from '../../data/regions';
import { SPECIES_MAP } from '../../data/species';
import { SLOT_NAME, WEATHER_NAME, slotOf } from '../../world/env';
import { cn, h, lenText, svg } from '../dom';
import { chip } from '../dom-kit';
import { icon } from '../icons';
import { act, pic, type Kid } from './shared';
import { type View, deckInfo, deckList, stars } from './expedition-cards';

export const KIND: Record<NodeKind, { name: string; ch: string; text: string }> = {
  fish: { name: '钓点', ch: '渔', text: '一条不大不小的鱼。赢了三选一。' }, elite: { name: '精英', ch: '凶', text: '这一带最横的一条，是巨物。灵机更稀罕，潮钱更多。' }, shop: { name: '海市', ch: '市', text: '蜃九的灯亮着。买灵机，接弦，换曲。' }, event: { name: '奇遇', ch: '遇', text: '前头有点什么。说不好是什么。' },
  rest: { name: '修整', ch: '泊', text: '背风的地方。补弦、精修、哼一段，只来得及做一样。' }, lord: { name: '海主之影', ch: '主', text: '这片海的主人。它只来了一个影子，影子也够你受的。必得一件奇物。' }, giant: { name: '天物之影', ch: '影', text: '路的尽头。你先看见的是一座山，然后山动了。' },
};
export const GIFT: Record<string, [string, string]> = { pu: ['谱', '灵机多半是谱上的功夫'], bian: ['变', '灵机多半是手上那几招的变化与精进'], po: ['魄', '灵机多半是鱼魄'], qi: ['奇', '灵机里多半有奇物'], xian: ['弦', '赢了顺带回一截弦韧'], qian: ['钱', '赢了多得潮钱'] };

function chart(v: View): HTMLElement {
  const { r, ui, c } = v, s = r.s, cols = s.map.map((n) => n.col), lo = Math.min(...cols), wide = Math.max(1, Math.max(...cols) - lo), Y = (n: MapNode) => (n.col === 1.5 ? 53 : 24 + ((n.col - lo) / wide) * 58 + n.jy * 3.2), X = (n: MapNode, rows: number) => 7.6 + (n.row / rows) * 82.5 + n.jx * 1.2, rows = Math.max(ROWS, ...s.map.map((n) => n.row)), can = new Set(r.choices().map((n) => n.id)), walked = new Set(s.path), by = new Map(s.map.map((n) => [n.id, n])), sel = by.get(ui.sel), R = REGIONS[s.regions[s.layer]!], end = s.map[s.map.length - 1]!;
  let lines = ''; for (const a of s.map) for (const id of a.next) { const b = by.get(id)!, x1 = X(a, rows) * 10, y1 = Y(a) * 5.6, x2 = X(b, rows) * 10, y2 = Y(b) * 5.6, on = walked.has(a.id) && walked.has(b.id), live = (s.at === a.id && s.phase === 'map') || on; lines += `<path class="${on ? 'on' : live ? 'live' : ''}" d="M${x1.toFixed(0)} ${y1.toFixed(0)}C${(x1 + (x2 - x1) * 0.45).toFixed(0)} ${y1.toFixed(0)} ${(x1 + (x2 - x1) * 0.55).toFixed(0)} ${y2.toFixed(0)} ${x2.toFixed(0)} ${y2.toFixed(0)}"/>`; }
  if (!s.at) for (const n of s.map) if (n.row === 0) lines += `<path class="live" d="M0 ${(Y(n) * 5.6).toFixed(0)}H${(X(n, rows) * 10).toFixed(0)}"/>`;
  const giant = SPECIES_MAP.get(end.foe!.sp), short = !!c.root.closest('.is-short');
  return h('div.xm-c', null, stars(), h('div.xm-g', null, giant && c.fish(giant, short ? 300 : 520, short ? 170 : 290, false)), h('div.xm-r', null, h('b.brush', null, R.name), h('span', null, layerName(s.layer))), svg(`<svg class="xm-l" viewBox="0 0 1000 560" preserveAspectRatio="none">${lines}</svg>`),
    s.map.map((n) => { const k = KIND[n.kind], go = can.has(n.id); return h('button.xn', { class: `k-${n.kind} ${go ? 'go' : ''} ${walked.has(n.id) ? 'was' : ''} ${s.at === n.id ? 'at' : ''} ${sel === n ? 'on' : ''}`, 'data-f': n.id, 'data-first': sel ? sel === n : go, style: { left: `${X(n, rows)}%`, top: `${Y(n)}%` }, 'aria-label': `${k.name}${n.gift ? '，' + GIFT[n.gift]![0] : ''}`, onclick: () => { if (ui.sel === n.id && go) { r.choose(n.id); ui.sel = ''; } else ui.sel = n.id; v.draw(); } }, h('b.brush', null, k.ch), n.gift && n.kind !== 'lord' && n.kind !== 'giant' && h('i', null, GIFT[n.gift]![0])); }));
}
/** 这条鱼是谁、什么天、多学了什么 */
export function foeInfo(v: View, f: Foe, gift?: string): Kid {
  const { c, r } = v, sp = SPECIES_MAP.get(f.sp)!, seen = (c.progress.s.dex[f.sp]?.seen ?? 0) > 0, big = f.kind !== 'lord' && f.kind !== 'giant' && !!f.fish.big, heat = r.heat;
  return [h('h4.xf-n', null, h('b.brush', null, seen ? sp.name : f.kind === 'giant' ? '一座山' : '没见过的'), h('small', null, seen ? sp.epithet : '只看得见影子')), h('div.xf-c', null, chip(f.kind === 'lord' ? '海主' : f.kind === 'giant' ? '天物' : `${cn(sp.tier)}阶`), big && chip('巨物', { col: 'var(--cin)' }), seen && f.kind !== 'giant' && chip(lenText(f.fish.len)), chip(`${SLOT_NAME[slotOf(f.time)]} · ${WEATHER_NAME[f.weather]}`, { icon: f.weather in WEATHER_NAME ? f.weather : undefined }), f.fog && chip('大雾，手法字不显', { col: 'var(--cin)' })),
    f.moves.length > 0 && h('p.xf-m', null, '新学了 ', f.moves.map((m) => MOVE_MAP.get(m.id)?.name ?? m.id).join('、')), gift && GIFT[gift] && f.kind !== 'giant' && h('p.xf-g', null, h('b.brush', null, GIFT[gift]![0]), GIFT[gift]![1]), heat.stam > 1 && f.kind === 'giant' && h('p.dim', null, '天阶高了，影子也厚了。')];
}
/** 没选站的时候，侧栏认字 */
const legend = () => h('div.xi.xl', null, h('span.lab', null, '挑一站'), h('ul', null, (Object.keys(KIND) as NodeKind[]).filter((k) => k !== 'giant').map((k) => h('li', { class: 'k-' + k }, h('b.brush', null, KIND[k].ch), KIND[k].name))), h('p.dim', null, '角上的小字是彩头：', Object.values(GIFT).map((g) => g[0]).join('、'), '，说的是赢了多半给哪一样。'));
export function mapView(v: View): Kid {
  const { r, ui } = v, n = r.s.map.find((x) => x.id === ui.sel), k = n && KIND[n.kind];
  return h('div.xm-v', null, chart(v), h('div.scroll.xm-s', null, n && k ? h('div.xi', null, h('span.lab', null, n.done ? `${k.name}，去过了` : k.name), n.foe ? foeInfo(v, r.s.at === n.id && r.foe() ? r.foe()! : n.foe, n.gift) : null, h('p', null, k.text)) : ui.sel ? deckInfo(v) : legend(), deckList(v)));
}
/** 下竿之前：看清楚再打 */
export function fightView(v: View): Kid {
  const { c, r } = v, f = r.foe()!, seen = (c.progress.s.dex[f.sp]?.seen ?? 0) > 0, short = !!c.root.closest('.is-short'), k = KIND[f.kind];
  return h('div.xm-v.xf', null, h('div.xm-c.xf-a', null, stars(), h('b.brush.xf-k', null, k.ch), h('div.xf-p', null, pic(c, f.sp, short ? 330 : 620, short ? 190 : 350, { known: seen }))), h('div.scroll.xm-s', null, h('div.xi', null, h('span.lab', null, k.name), foeInfo(v, f, r.s.foeGift), h('p', null, k.text)), deckInfo(v), deckList(v)));
}
export const castOff = (v: View) => { act(v.c, 'expedition:fight'); };
export { icon };
