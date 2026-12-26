// 斫琴铺与淬炼台。竿如琴身、弦如琴弦：买、做、换、淬、重斫。
import type { GearSlot } from '../../core/types';
import type { GearDef } from '../../sim/build/api';
import type { StatKey, StatMods } from '../../sim/fight/api';
import { STAT_INFO, effTier, modText, registry, traitLv } from '../../sim/build';
import { cn, h, svg } from '../dom';
import { blank, btn, chip, fresh, price, rarity, row, rows } from '../dom-kit';
import { registerPanel } from '../dom-panel';
import { icon } from '../icons';
import type { PanelCtx } from '../api';
import { type Kid, GEAR_NAME, RARITY, diff, diffLine, diffList, filter, keeper, leader, popKey, presetOf, tierText, trial, refocus } from './shared';
import './town.css';

const SLOTS: GearSlot[] = ['rod', 'reel', 'line', 'hook'];
const ROLE = { rod: '管缓冲、顿竿与倾竿', reel: '管收线、放线与弦长', line: '管弦韧、弦强与张力', hook: '管咬钩、破势与连钓' } as const;
/** 小图：形随部位，色随稀有度。真模型在手里，这里只要一眼分得清 */
export function gearArt(d: GearDef, tier: number, size = 44) {
  const col = ['', '#6d7a72', '#2f7a6b', '#2f6c9a', '#7a4aa6', '#a8681a'][d.rarity]!, n = Math.min(5, 1 + Math.floor(tier / 2));
  const body = d.slot === 'rod' ? `<path d="M6 42 Q26 30 42 5" stroke-width="3.2"/><path d="M6 42 L15 36" stroke-width="6"/>${Array.from({ length: n }, (_, i) => { const t = 0.3 + (i * 0.62) / n, x = 6 + 36 * t, y = 42 - 37 * Math.pow(t, 1.25); return `<circle cx="${x}" cy="${y + 2.6}" r="1.9" stroke-width="1.4" fill="none"/>`; }).join('')}`
    : d.slot === 'reel' ? `<circle cx="24" cy="24" r="16" stroke-width="2.6"/><circle cx="24" cy="24" r="5" stroke-width="2.2"/>${Array.from({ length: n + 2 }, (_, i) => { const a = (i / (n + 2)) * 6.283; return `<circle cx="${24 + Math.cos(a) * 10.6}" cy="${24 + Math.sin(a) * 10.6}" r="1.9" stroke-width="1.3"/>`; }).join('')}<path d="M38 24h6" stroke-width="3"/>`
      : d.slot === 'line' ? Array.from({ length: n }, (_, i) => `<path d="M6 ${16 + i * 5 - n} Q24 ${40 - i * 3} 42 ${12 + i * 5 - n}" stroke-width="${1.1 + 0.3 * (n - i)}"/>`).join('') : `<path d="M28 6V28a9 9 0 0 1-18 0V22l5 4" stroke-width="${2.2 + n * 0.3}"/><circle cx="28" cy="6" r="2.4" stroke-width="1.6"/>`;
  return svg(`<svg viewBox="0 0 48 48" width="${size}" height="${size}" fill="none" stroke="${col}" stroke-linecap="round" stroke-linejoin="round" class="g-art">${body}</svg>`);
}
/** 词条：一行一项，好的带上箭头 */
export const modRows = (m: StatMods) => (Object.keys(m) as StatKey[]).map((k) => { const x = m[k]!, i = STAT_INFO[k], good = ((x.mul ?? 1) > 1 || (x.add ?? 0) > 0) !== !!i.low; return leader(i.name, h('b', { class: good ? 'delta-up' : 'delta-dn' }, modText(k, x))); });
const wayOf = (d: GearDef) => (d.from ? d.from : d.price ? '各港铺子有卖' : d.craft ? '凑齐材料，阿弦给你做' : '来路不明');

function gearPanel(c: PanelCtx, mode: 'gear' | 'forge') {
  const P = c.progress; let slot: GearSlot = 'rod', sel = '', show: 'own' | 'buy' | 'craft' = (c.arg as { at?: string } | undefined)?.at === 'mirage' ? 'buy' : 'own', fresh_ = '', flash = '';
  const fog = (c.arg as { at?: string } | undefined)?.at === 'mirage'; c.title(fog ? '雾里的货担' : mode === 'gear' ? '斫琴铺' : '淬炼台', fog ? '雾散之前' : '竿是琴身，弦是琴弦');
  const eq = () => presetOf(P.s).gear, plus = (id: string) => P.s.gear[id]?.plus ?? 0, tierOf = (d: GearDef) => (P.s.gear[d.id]?.forge ? Math.max(d.tier, P.s.gear[d.id]!.forge!) : effTier(d));
  const shopCost = (id: string) => P.shop().find((x) => x.id === id && x.kind === 'gear');
  const nm = (d: GearDef) => [d.name, plus(d.id) > 0 && h('b.plus', null, `+${plus(d.id)}`)];
  const tryOn = (d: GearDef) => { const own = !!P.s.gear[d.id]; return diff(P.loadout(), trial(c, (s) => { if (!own) s.gear[d.id] = { plus: 0 }; presetOf(s).gear[slot] = d.id; })); };
  function lists() {
    const all = [...registry.gear.values()].filter((d) => d.slot === slot), stock = new Set(P.shop().filter((x) => x.kind === 'gear').map((x) => x.id)), own = all.filter((d) => P.s.gear[d.id]), top = Math.max(...own.map(tierOf), 1);
    return { own: own.sort((a, b) => (b.id === eq()[slot] ? 1 : 0) - (a.id === eq()[slot] ? 1 : 0) || tierOf(b) - tierOf(a) || b.rarity - a.rarity), buy: all.filter((d) => stock.has(d.id) && !P.s.gear[d.id]).sort((a, b) => b.tier - a.tier), craft: all.filter((d) => d.craft && !P.s.gear[d.id] && d.tier <= top + 2).sort((a, b) => a.tier - b.tier) };
  }
  const draw = () => {
    const top = Array.from(c.body.querySelectorAll('.scroll')).map((e) => e.scrollTop); c.body.replaceChildren(mode === 'gear' ? shopBody() : forgeBody()); c.body.querySelectorAll('.scroll').forEach((e, i) => { e.scrollTop = top[i] ?? 0; }); refocus(c);
  };
  // ───── 买与换 ─────
  function shopBody() {
    const L = lists(), list = L[show]; if (!list.some((d) => d.id === sel)) sel = list[0]?.id ?? ''; const d = sel ? registry.gear.get(sel) : undefined;
    return h('div.cols.gr', null, h('div.fs-l', null, fog ? keeper(c, 'shenjiu', ['都是有人丢了的东西。不问来路。', '原主人想不起来自己丢过它。', '您看得上哪件，它就是哪件。'][P.s.day % 3]!) : keeper(c, 'axian', `${GEAR_NAME[slot]}${ROLE[slot]}。${['别看名字，先掂分量。', '换之前想想你手上那招吃什么。', '贵的不一定合手，合手的一般都贵。'][P.s.day % 3]}`), filter([['own', '手上的', L.own.length], ['buy', fog ? '担子里' : '铺里的', L.buy.length], ...(fog ? [] : [['craft', '能做的', L.craft.length] as ['craft', string, number]])], show, (v) => { show = v; sel = ''; draw(); }),
      h('div.scroll', null, list.length ? rows(list.map((x) => { const on = eq()[slot] === x.id, D = on ? [] : tryOn(x); return h('button.row', { class: sel === x.id ? 'on' : '', 'data-f': x.id, 'data-first': sel === x.id, onclick: () => { sel = x.id; flash = ''; draw(); } }, h('div.lead', null, gearArt(x, tierOf(x))), h('div', null, h('div.nm', null, nm(x), rarity(x.rarity), on && chip('用着', { fill: true }), x.id === fresh_ && fresh()), h('div.nt', null, on ? (x.trait ? `器性「${x.trait.name}」` : '没有器性') : diffLine(D, 3))), h('div.rt', null, h('b.tr-n', null, tierText(tierOf(x))), show === 'buy' ? price(shopCost(x.id)?.cost ?? null, P.s) : show === 'craft' ? h('small', { class: P.can({ c: 'craft', id: x.id }) ? 'dim' : 'delta-up' }, P.can({ c: 'craft', id: x.id }) ? '料不够' : '可以做') : null)); })) : blank(show === 'buy' ? '这个港的铺子没有你缺的了，去下一片海看看' : show === 'craft' ? '眼下没有做得动的方子' : '空的'))),
      h('div.scroll', null, d ? detail(d) : null));
  }
  function detail(d: GearDef): Kid {
    const own = P.s.gear[d.id], on = eq()[slot] === d.id, D = on ? [] : tryOn(d), it = shopCost(d.id), tl = traitLv(d, tierOf(d)), craft = !own && d.craft ? P.price('craft:' + d.id) : null, buy = !own && it ? it.cost : null, now = registry.gear.get(eq()[slot]!)!;
    return [h('div.g-head', null, gearArt(d, tierOf(d), 84), h('div', null, h('h3.nmb', null, nm(d)), h('p.dim', null, `${tierText(tierOf(d))}${own?.forge ? `（原${tierText(d.tier)}，重斫过）` : ''}　${RARITY[d.rarity]}　${GEAR_NAME[d.slot]}`))), flash && h('p.said', null, flash), h('p.g-desc', null, d.desc),
      d.trait && h('div.trait', null, h('b', null, icon('star'), `器性　${d.trait.name}${(d.trait.max ?? 1) > 1 ? `　${cn(tl)}级` : ''}`), h('p', null, d.trait.desc(tl || 1)), d.grow && h('small', null, '它跟着阶一起长')),
      h('span.lab', null, '本身的脾气'), modRows(d.mods), !on && [h('span.lab', null, `换下「${now.name}」会怎样`), diffList(D, '面板一样，差的是器性')], !own && h('p.dim', { style: { marginTop: '1.2rem' } }, `来路：${wayOf(d)}`),
      h('div.btns.stick', null, own ? (on ? fog ? null : [btn('去淬炼', () => c.ui.open('forge', slot), { id: 'to-forge', icon: 'up' })] : btn('换上', () => { if (c.run({ c: 'equip', slot, id: d.id })) { flash = `「${d.name}」上手了`; draw(); } }, { kind: 'main', id: 'wear' })) : null, buy && [price(buy, P.s), btn('买下', () => { if (c.run({ c: 'buy', id: d.id })) { fresh_ = d.id; show = 'own'; sel = d.id; flash = '归你了。掂一掂，再决定换不换'; draw(); } }, { kind: 'main', id: 'buy', off: P.can({ c: 'buy', id: d.id }) })], craft && [price(craft, P.s), btn('请阿弦做', () => { if (c.run({ c: 'craft', id: d.id })) { fresh_ = d.id; show = 'own'; sel = d.id; flash = '做好了。阿弦在竿尾刻了个很小的字'; draw(); } }, { kind: buy ? 'line' : 'main', id: 'craft', off: P.can({ c: 'craft', id: d.id }) })])];
  }
  // ───── 淬炼与重斫 ─────
  function forgeBody() {
    const own = lists().own; if (!own.some((d) => d.id === sel)) sel = eq()[slot] ?? own[0]!.id; const d = registry.gear.get(sel)!, p = plus(sel), cap = P.fx('temperCap'), t = tierOf(d), can1 = P.can({ c: 'temper', id: sel }), can2 = P.can({ c: 'forge', id: sel }), on = eq()[slot] === sel;
    const with_ = (f: (g: { plus: number; forge?: number }) => void) => { const base = trial(c, (s) => { presetOf(s).gear[slot] = sel; }); return diff(base, trial(c, (s) => { presetOf(s).gear[slot] = sel; f(s.gear[sel]!); })); };
    const D1 = p < 10 ? with_((g) => { g.plus++; }) : [], D2 = t < 10 && d.rarity >= 3 ? with_((g) => { g.forge = t + 1; }) : [];
    return h('div.cols.fg', null, h('div.scroll', null, keeper(c, 'axian', p >= cap && p < 10 ? '炉子就这么大的火。想再往上，先把斫琴坊扩一扩。' : '淬火不会失败。失败的那些我没让你看见。'), rows(own.map((x) => row({ id: x.id, on: x.id === sel, lead: gearArt(x, tierOf(x)), name: [nm(x), rarity(x.rarity)], note: eq()[slot] === x.id ? '用着' : x.trait?.name, right: tierText(tierOf(x)), pick: () => { sel = x.id; flash = ''; draw(); } })))),
      h('div.scroll', null, h('div.g-head', null, gearArt(d, t, 84), h('div', null, h('h3.nmb', null, nm(d)), h('p.dim', null, `${tierText(t)}　${RARITY[d.rarity]}${on ? '' : '　没装在手上，淬了要换上才见效'}`))), flash && h('p.said', null, flash),
        h('section.fg-s', null, h('h4', null, h('b.brush', null, '淬炼'), h('small', null, `现在 +${p}，炉火管到 +${cap}`)), h('div.ladder', null, Array.from({ length: 10 }, (_, i) => h('i', { class: `${i < p ? 'on' : ''} ${i === p ? 'nx' : ''} ${i >= cap ? 'lim' : ''}` }, h('span', null, String(i + 1))))), p < 10 ? diffList(D1.slice(0, 6)) : h('p.txt', null, '淬到顶了，敲一下能响半分钟。'), p < 10 && h('div.btns', null, price(P.price('temper:' + sel), P.s), btn(`淬到 +${p + 1}`, () => { if (c.run({ c: 'temper', id: sel })) { flash = `「嗤」的一声。${d.name} +${p + 1}`; draw(); } }, { kind: 'main', id: 'temper', first: true, off: can1 })), can1 && p < 10 && h('p.dim', null, can1)),
        h('section.fg-s', null, h('h4', null, h('b.brush', null, '重斫'), h('small', null, '整件拆开重做，往上提一阶。只有稀有以上值得')), d.rarity < 3 ? h('p.txt', null, `「${d.name}」是${RARITY[d.rarity]}货，阿弦看了看，没有伸手。`) : t >= 10 ? h('p.txt', null, '十阶了，再往上没有更好的木头。') : [h('div.fg-t', null, h('span', null, tierText(t)), icon('next'), h('b', null, tierText(t + 1))), diffList(D2.slice(0, 6)), h('div.btns', null, price(P.price('forge:' + sel), P.s), btn(`重斫到${tierText(t + 1)}`, async () => { if (!(await c.confirm({ title: '拆开重做？', text: `「${d.name}」提到${tierText(t + 1)}，淬炼与器性都保留，花掉的料不退。`, ok: '动手' }))) return; if (c.run({ c: 'forge', id: sel })) { flash = `重新上了漆。${d.name}现在是${tierText(t + 1)}`; draw(); } }, { kind: 'seal', id: 'reforge', off: can2 })), can2 && h('p.dim', null, can2)])));
  }
  c.tabs(SLOTS.map((s) => ({ id: s, name: GEAR_NAME[s] })), (id) => { slot = id as GearSlot; sel = mode === 'forge' ? eq()[slot] ?? '' : ''; flash = ''; draw(); }, SLOTS.includes(c.arg as GearSlot) ? (c.arg as string) : 'rod');
  c.foot.replaceChildren(h('div.foot-l', null, h('span.dim', null, '装备阶 '), h('b.n', null, P.loadout().gear.toFixed(2)), h('span.dim', null, '竿轮弦钩折算出来的底子，弦强与伤害都跟着它。比鱼低一阶就吃力，低两阶别硬来')), fog ? btn('走了', () => c.close(), { kind: 'quiet' }) : mode === 'gear' ? btn('淬炼与重斫', () => c.ui.open('forge', slot), { icon: 'up' }) : btn('回铺子', () => c.close(), { kind: 'quiet' }));
  return { size: 'full' as const, refresh: () => { draw(); c.foot.querySelector('b.n')!.textContent = P.loadout().gear.toFixed(2); }, key: (k: string) => popKey(c, k) };
}
registerPanel('gear', (c) => gearPanel(c, 'gear')); registerPanel('forge', (c) => gearPanel(c, 'forge'));
