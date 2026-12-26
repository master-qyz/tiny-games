// 天涯远航的牌面：灵机卡、行囊里的小牌、海市、奇遇、修整。各屏只管画，动作交给 Run。
import { EVENT_MAP } from '../../sim/expedition/events';
import { ECON, activesIn, honeable, viewCard, type BoonView, type Card, type Run } from '../../sim/expedition';
import { registry } from '../../sim/build';
import { h, num, svg } from '../dom';
import { btn } from '../dom-kit';
import { icon } from '../icons';
import type { PanelCtx } from '../api';
import { type Kid, face, keeper, pic, schoolInk } from './shared';

export interface View { c: PanelCtx; r: Run; draw(): void; /** 面板自己记的东西：选中谁、开着哪一层 */ ui: { sel: string; mode: string } }
/** 变招名写在 forms 里，字体脚本收不到，在这儿替它点个名 */
export const FORM_GLYPHS = /*brush*/ '鼎沸掷开山连斧断岳余震沉江横天柱折地维绝满潮退钱塘平从之中坻更流归墟若谷春雷启蛰珠穿云石火拈花避行五旱倒寒凛冽三尺薄冰玉碎瓦全孤舟蓑笠百丈桥撕咬合围反噬衔枚相忘同泉双影借魂千口蚁穴东风草船勒马走锚字顺旗冲角势九万里羊桶爆缆叉子母哑八音回声诱鸣移宫定弦弹日翻新楚歌急安魔';
const RAR = ['', '常见', '少见', '稀有', '珍品', '奇物'];
export const boonInk = (v: Pick<BoonView, 'school' | 'kind'>) => (v.school ? schoolInk(v.school) : { soul: '#17707c', relic: '#8a5f06', bond: '#7a4a6a', mate: '#4d6b4a', goods: '#6a5a48', curse: '#4a4f52', node: '#43504f', form: '#43504f' }[v.kind]);
/** 一笔泼开的墨，衬在字和鱼后面。三种形状，按名字取，免得三张一个样 */
const WASH = ['M8 62C2 34 24 10 58 9s70 6 78 30-6 58-40 66S14 92 8 62Z', 'M12 40C20 14 52 4 84 10s58 22 54 52-34 48-70 46S4 68 12 40Z', 'M6 54C8 26 40 16 66 8s66 14 72 44-22 54-56 58S4 84 6 54Z'];
export const wash = (key: string) => {
  let k = 7; for (const ch of key) k = (k * 31 + ch.charCodeAt(0)) >>> 0; const id = 'xw' + (k % 9999), dots = Array.from({ length: 7 }, (_, i) => { const a = ((k >> i) % 63) / 10, d = 62 + ((k >> (i + 3)) % 17); return `<circle cx="${(73 + Math.cos(a) * d).toFixed(0)}" cy="${(56 + Math.sin(a) * d * 0.72).toFixed(0)}" r="${(0.8 + ((k >> (i * 2)) % 5) * 0.55).toFixed(1)}"/>`; }).join('');
  return svg(`<svg class="xc-w" viewBox="-6 -6 158 128" preserveAspectRatio="none"><filter id="${id}" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".035 .06" numOctaves="3" seed="${k % 97}"/><feDisplacementMap in="SourceGraphic" scale="17" xChannelSelector="R" yChannelSelector="G"/></filter><g filter="url(#${id})"><path class="b" d="${WASH[(k + 1) % 3]}" transform="translate(-6 7) scale(1.04)"/><path d="${WASH[k % 3]}" transform="translate(7 6) scale(.9)"/>${dots}</g></svg>`);
};

/** 灵机卡。大字或真鱼在上，名字压着墨；奇物是夜色洒金的，一眼分得出 */
export function boonCard(c: PanelCtx, v: BoonView, o: { id: string; pick?: () => void; first?: boolean; price?: Kid; off?: string | null; sold?: boolean; small?: boolean }) {
  const short = !!c.root.closest('.is-short'), w = short ? 112 : o.small ? 146 : 232, art = v.blind ? h('b.brush', null, '？') : v.sp ? pic(c, v.sp, w, Math.round(w * 0.56)) : h('b.brush', null, v.ch), up = v.from > 0 && !v.blind;
  return h('button.xc', { class: `r${v.rarity} k-${v.kind} ${o.small ? 'sm' : ''} ${o.sold ? 'sold' : ''} ${o.off ? 'no' : ''} ${v.blind ? 'bl' : (v.desc + (v.cost ?? '')).length + (v.cost ? 12 : 0) > (o.small ? 50 : 88) ? 'lg' : ''}`, 'data-f': o.id, 'data-first': o.first, style: { '--sc': boonInk(v) }, disabled: o.sold, onclick: () => (o.off ? c.toast(o.off, 'bad') : o.pick?.()) },
    h('span.xc-a', null, wash(v.id), art, v.sp && !v.blind && v.kind === 'soul' && h('i.brush', null, v.ch)),
    h('span.xc-s', null, RAR[v.rarity]), up && h('span.xc-u', null, `精进 ${'〇一二三四'[v.from]} → ${'〇一二三四'[v.lv]}`),
    h('span.xc-n.brush', null, v.blind ? '看不清' : v.name), h('span.xc-t', null, v.blind ? '笔秃了，只剩花色' : [v.school && registry.schools.get(v.school)?.name, v.type].filter(Boolean).join(' · ')),
    h('span.xc-d', null, v.blind ? '挑中才知道是什么。' : v.desc, !v.blind && v.cost && h('em', null, v.cost)),
    h('span.xc-f', null, o.price ?? null, !v.blind && v.syn.slice(0, o.small ? 1 : 2).map((x) => h('i', null, x))));
}
/** 行囊里的小牌 */
export const token = (r: Run, d: Card, o: { on?: boolean; pick?: () => void; id?: string; pre?: string } = {}) => { const v = viewCard(r.s, d), slot = d.id[0] === 'n' ? r.s.slots.indexOf(d.id.slice(2)) : -1; return h('button.xt', { class: `k-${v.kind} r${v.rarity} ${o.on ? 'on' : ''}`, 'data-f': `${o.pre ?? 'd'}-${d.id}`, title: v.name, 'aria-label': v.name, style: { '--sc': boonInk(v) }, onclick: o.pick }, h('b.brush', null, v.ch), h('small', null, v.name), v.max > 1 && v.lv > 1 && h('i', null, '〇一二三四'[v.lv]), slot >= 0 && h('u', null, String(slot + 1))); };
/** 行囊分堆：上场的技能、其余的谱、魄与奇物、晦气 */
export function deckList(v: View, pre = 'd') {
  const { r, ui } = v, D = r.s.deck, acts = activesIn(D), is = (d: Card) => d.id[0] === 'n' && acts.includes(d.id.slice(2)), order = [...D].sort((a, b) => (is(a) ? r.s.slots.indexOf(a.id.slice(2)) + 9 * +!r.s.slots.includes(a.id.slice(2)) : 99) - (is(b) ? r.s.slots.indexOf(b.id.slice(2)) + 9 * +!r.s.slots.includes(b.id.slice(2)) : 99)), g = (name: string, l: Card[]) => l.length > 0 && h('div.xd', null, h('span.lab', null, name), h('div.xd-l', null, l.map((d) => token(r, d, { pre, on: ui.sel === d.id, pick: () => { ui.sel = ui.sel === d.id ? '' : d.id; v.draw(); } }))));
  return [g('主动', order.filter(is)), g('谱与双修', order.filter((d) => ('nb'.includes(d.id[0]!) && !is(d)))), g('魄与役鱼', order.filter((d) => 'sm'.includes(d.id[0]!))), g('奇物', order.filter((d) => d.id[0] === 'r')), g('晦气', order.filter((d) => d.id[0] === 'c'))];
}
/** 选中的那张写的是什么；主动技可在此换上场 */
export function deckInfo(v: View): Kid {
  const { r, ui } = v, d = r.s.deck.find((x) => x.id === ui.sel); if (!d) return null; const b = viewCard(r.s, d), node = d.id.slice(2), act = d.id[0] === 'n' && activesIn(r.s.deck).includes(node), out = act && !r.s.slots.includes(node);
  return h('div.xi', { style: { '--sc': boonInk(b) } }, h('h4', null, h('b.brush', null, b.name), h('small', null, b.type)), h('p', null, b.desc), b.cost && h('p.cin', null, b.cost), out && h('div.btns', null, r.s.slots.map((x, i) => btn(`换下${registry.actives.get(x)?.name ?? ''}`, () => { r.equip(i, node); v.draw(); }, { id: 'eq' + i, kind: 'line' }))));
}

// ───── 三选一 ─────
export function pickView(v: View): Kid {
  const { c, r } = v, o = r.s.offers[0]!, cards = r.current(); return h('div.xs', { class: cards.length > 3 ? 'four' : '' }, stars(), h('div.xs-h', null, h('b.brush', null, o.title), h('span', null, o.left > 1 ? `可以挑 ${o.left} 张` : cards.length === 1 ? '最后一张' : `${'〇一二三四五'[cards.length]}选一`)),
    h('div.xs-c', null, cards.map((b, i) => boonCard(c, b, { id: 'pick' + i, first: i === 0, pick: () => { const blind = b.blind, name = b.name; c.audio.play(b.rarity >= 4 ? 'ui.good' : 'ui.card'); r.pick(i); if (blind) c.toast(`是「${name}」`, 'good'); v.ui.sel = ''; v.draw(); } }))));
}
/** 夜空与远潮：几十颗定死的星，不用算 */
export const stars = () => svg(`<svg class="xs-sky" viewBox="0 0 1000 500" preserveAspectRatio="xMidYMid slice">${Array.from({ length: 70 }, (_, i) => { const a = (i * 7919) % 1000, b = (i * 4729) % 410, q = 0.5 + ((i * 37) % 10) / 9; return `<circle cx="${a}" cy="${b}" r="${q.toFixed(1)}" opacity="${(0.25 + ((i * 13) % 7) / 11).toFixed(2)}"/>`; }).join('')}<path d="M0 452q60-16 125 0t125 0 125 0 125 0 125 0 125 0 125 0 125 0V500H0Z"/><path d="M-40 472q50-14 110 0t110 0 110 0 110 0 110 0 110 0 110 0 110 0 110 0 110 0V500H-40Z"/></svg>`);

// ───── 海市 ─────
export function shopView(v: View): Kid {
  const { c, r, ui } = v, s = r.s, S = s.shop!, coin = (n: number) => h('span.xm', { class: s.coin < n ? 'lack' : '' }, icon('coin'), num(n)), curse = s.deck.find((d) => d.id[0] === 'c'), say = (why: string | null, ok: string) => { if (why) c.toast(why, 'bad'); else c.toast(ok, 'good'); v.draw(); };
  if (ui.mode === 'swap') return h('div.scroll.xq', null, h('p.txt', null, `挑一张递给蜃九，他换一张同样稀罕的给你，是什么要看他手边有什么。每换一回，下回贵一半。`), h('div.xs-c.wrap', null, s.deck.filter((d) => d.id[0] !== 'c').map((d, i) => boonCard(c, { ...viewCard(s, d), syn: [] , from: 0 }, { id: 'sw' + i, small: true, first: i === 0, pick: () => { const had = new Map(s.deck.map((x) => [x.id, x.lv])), old = viewCard(s, d).name, why = r.swap(d.id), got = s.deck.find((x) => (had.get(x.id) ?? 0) < x.lv); ui.mode = ''; say(why, got ? `「${old}」换成了「${viewCard(s, got).name}」` : '换过了'); } }))));
  return h('div.xh', null, h('div.xh-l', null, keeper(c, 'shenjiu', S.ticket ? '船票我收下了。头一件，您随便拿。' : s.coin < 30 ? '看看不要钱。看久了，也不要钱。' : ['都是有人在路上落下的。您看得上哪件，它就是哪件。', '今晚的雾好，照得货色也好。', '不还价。还过价的那位，如今在架子上。'][s.layer]!),
    h('div.xh-g', null, S.wares.map((w, i) => { const b = viewCard(s, w); return boonCard(c, b, { id: 'buy' + i, small: true, first: i === 0, sold: w.sold, off: w.sold ? null : !S.ticket && s.coin < w.price ? '潮钱不够' : null, price: w.sold ? h('span.xm', null, '卖出去了') : S.ticket ? h('span.xm', null, '白拿') : coin(w.price), pick: () => say(r.buy(i), `得了「${b.name}」`) }); }))),
    h('div.scroll.xh-r', null, h('span.lab', null, '手艺'), service('接一段弦', S.mended ? '师傅收摊了' : `弦韧回 ${Math.round(r.hpMax * ECON.mendHp)}`, S.mended ? null : coin(S.mend), 'mend', () => say(r.mend(), '弦接上了')), service('换曲', '一张换一张，同样稀罕', coin(S.swap), 'swap', () => { if (s.coin < S.swap) { c.toast('潮钱不够', 'bad'); return; } ui.mode = 'swap'; v.draw(); }), curse && service(`洗掉「${viewCard(s, curse).name}」`, '晦气洗了就没了', coin(S.wash), 'wash', () => say(r.wash(curse.id), '身上轻了')), deckInfo(v), deckList(v)));
}
const service = (name: string, note: string, right: Kid, id: string, on: () => void) => h('button.xv', { 'data-f': id, onclick: on }, h('span', null, name, h('small', null, note)), right);

// ───── 奇遇 ─────
export function eventView(v: View): Kid {
  const { c, r } = v, s = r.s, ev = s.event!, d = EVENT_MAP.get(ev.id)!;
  return h('div.xe', null, h('div.xe-a', null, stars(), h('b.brush', null, d.ch), d.who && h('span', null, face(d.who))), h('div.scroll.xe-t', null, h('h3.nmb', null, d.name), h('p.txt.big', null, ev.out ?? d.text),
    ev.out ? [h('div.xg', null, (ev.got ?? []).map((g) => h('span', { class: /−|沾|失去/.test(g) ? 'bad' : '' }, g)), !ev.got?.length && h('span', null, '什么也没发生')), h('div.btns', null, btn(s.offers.length ? '看看是什么' : s.foe ? '下竿' : '接着走', () => { r.leave(); v.draw(); }, { kind: 'main', id: 'go', first: true }))]
      : h('div.xo', null, d.choices.map((o, i) => { const off = o.need?.coin && s.coin < o.need.coin ? `要 ${o.need.coin} 潮钱` : null; return h('button', { class: off ? 'no' : '', 'data-f': 'ans' + i, 'data-first': i === 0, onclick: () => { const why = off ?? r.answer(i); if (why) c.toast(why, 'bad'); v.draw(); } }, h('b', null, o.label), h('small', null, off ?? o.note)); }))));
}

// ───── 修整 ─────
export function restView(v: View): Kid {
  const { c, r, ui } = v, s = r.s, used = s.rest?.used, can = honeable(s), curse = s.deck.find((d) => d.id[0] === 'c'), mend = Math.round(Math.min(r.hpMax - s.hp, r.hpMax * ECON.rest * r.heat.mend)), done = (why: string | null, ok: string) => { if (why) c.toast(why, 'bad'); else { ui.mode = ''; c.toast(ok, 'good'); } v.draw(); };
  if (used) return h('div.xe', null, h('div.xe-a', null, stars(), h('b.brush', null, '泊')), h('div.scroll.xe-t', null, h('h3.nmb', null, '天快亮了'), h('p.txt.big', null, { mend: '一截一截捋过去，毛的地方打蜡，松的地方重绞。弦不说话，但是紧了。', hone: '同一个动作做了两百遍。第两百零一遍，手自己做了。', hum: '你哼了一段，水底下有谁跟着哼，慢半拍。', wash: '换了三盆水。第三盆是清的。' }[used] ?? ''), h('div.btns', null, btn('起锚', () => { r.leave(); v.draw(); }, { kind: 'main', id: 'go', first: true }))));
  if (ui.mode === 'hone') return h('div.scroll.xq', null, h('p.txt', null, '挑一张再练练。'), h('div.xs-c.wrap', null, can.map((x, i) => { const b = viewCard(s, x); return boonCard(c, b, { id: 'hone' + i, small: true, first: i === 0, pick: () => done(r.rest('hone', x.id), `「${b.name}」又熟了一层`) }); })));
  const opt = (id: string, ch: string, name: string, note: string, on: () => void, off?: string | null) => h('button', { class: off ? 'no' : '', 'data-f': id, 'data-first': id === 'mend', onclick: () => (off ? c.toast(off, 'bad') : on()) }, h('i.brush', null, ch), h('b.brush', null, name), h('small', null, off ?? note));
  return h('div.xr', null, h('p.txt', null, '一处背风的礁石，水浅得能看见自己的锚。歇一晚，只够做一件事。'), h('div.xr-g', null, opt('mend', '补', '补弦', `弦韧回 ${mend}`, () => done(r.rest('mend'), '弦补好了'), mend < 1 ? '弦好好的' : null), opt('hone', '磨', '精修', '一张灵机升一级', () => { ui.mode = 'hone'; v.draw(); }, can.length ? null : '手上没有能再练的'), opt('hum', '哼', '哼一段', '下次三选一多一张，也更稀罕', () => done(r.rest('hum'), '水底下有谁记住了')), curse && opt('wash', '洗', '洗晦气', `洗掉「${viewCard(s, curse).name}」`, () => done(r.rest('wash', curse.id), '干净了'))));
}
