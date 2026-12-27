// Biscuit's Market：俯视一只冰桶，鱼躺在碎冰上，点一条它就翻过来露出价签，翻过来的就是要卖的。另两页：饵是钓具盒，杂货是码头货架。
import type { Clan, MatId } from '../../core/types';
import type { FishInstance } from '../../sim/fight/api';
import { MOOD_INFO } from '../../sim/fight/api';
import type { ShopItem } from '../../sim/progress/api';
import { holdCost, stars as starOf } from '../../sim/progress/economy';
import { registry } from '../../sim/build';
import { CLANS } from '../../data/clans';
import { SHOPS } from '../../data/shop';
import { HOME } from '../../data/home';
import { SPECIES_MAP, speciesIn } from '../../data/species';
import { BAIT_NAME } from '../../world/ecology';
import { hash } from '../../core/rng';
import { P as plural, T, t } from '../../i18n';
import { h, lenText, massText, num, svg } from '../dom';
import { btn, chip, gl, matLabel, meter, price, rich, stars, stepper } from '../dom-kit';
import { registerPanel } from '../dom-panel';
import { icon } from '../icons';
import { type MoodId, personSvg } from '../portrait';
import { type Kid, act, filter, pic, popKey, presetOf, real, redraw, tierText, refocus } from './shared';
import { baitSize } from './loadout';
import { baitArt, iceUrl, wareArt } from './stock-art';
import './fishshop.css';

type Held = FishInstance & { q: number; cm?: number };
type Good = { id: string; item?: ShopItem };
registerPanel('fishshop', (c) => {
  const P = c.progress, shop = SHOPS[P.s.region], picked = new Set<string>(), amount = new Map<string, number>(); let tab = '', sort: 'pay' | 'q' | 'new' = 'pay', cur: string | null = null, sold: { n: number; coin: number } | null = null, good: Record<string, string> = {}, said = '';
  c.title(shop.name, P.s.docked ? '' : t('You are at sea, so this is just looking.'));
  const val = (f: Held) => P.sellValue(f), sp = (f: { sp: string }) => SPECIES_MAP.get(f.sp)!, hold = () => P.s.hold as Held[];
  const draw = () => { redraw(c, h('div.fm', { class: 'k-' + tab }, tab === 'sell' ? sell() : goods())); foot(); refocus(c); };
  /** 店主趴在桶沿上，话写在旁边 */
  const cat = (line: string, mood: MoodId = 'calm') => h('div.fm-c', null, h('div.fm-cf', null, svg(personSvg(shop.keeper, mood, { bust: true }))), h('p', null, rich(line)));

  // ───── 冰桶 ─────
  function sell(): Kid {
    const m = P.market(), H = hold(); for (const u of [...picked]) if (!H.some((f) => f.uid === u)) picked.delete(u); if (cur && !H.some((f) => f.uid === cur)) cur = null;
    const list = H.map((f) => ({ f, v: val(f) })); if (sort === 'new') list.reverse(); else list.sort((a, b) => (sort === 'pay' ? b.v - a.v : b.f.q - a.f.q));
    const hello = sold ? T`${plural(sold.n, '{0} fish', '{0} fish')}, ${num(sold.coin)} clams. Pleasure.` : said || (H.length ? shop.hello[hash('fs' + P.s.day) % shop.hello.length]! : t('The tub is empty. So am I.'));
    return [h('div.fm-tub', { style: { '--ice': iceUrl() } }, h('i.hd'), h('i.hd.r'), h('div.fm-ice.scroll', { class: list.length ? '' : 'none' }, list.length ? list.map(({ f, v }) => fish(f, v, m)) : h('div.fm-0', null, h('p.tt', null, t('No fish on ice')), P.s.docked && btn(t('Go catch some'), () => act(c, 'sail'), { id: 'sail', icon: 'rod' })))),
      h('div.fm-r', null, cat(hello, sold ? 'happy' : 'calm'), h('div.fm-mk', null, [[m.hot, 1], [m.cold, 0]].map(([k, up]) => h('div', { class: up ? 'up' : 'dn' }, h('small', null, up ? t('Paying extra') : t('Paying less')), h('b.tt', null, icon(up ? 'up' : 'down'), CLANS[k as Clan]?.name ?? '')))), cur ? one(H.find((f) => f.uid === cur)!) : h('p.fm-tip', null, H.length ? t('Tap a fish to flip it. Flipped fish get sold.') : t('Fish you keep in the Aquarium are never for sale.')))];
  }
  function fish(f: Held, v: number, m: { hot: string; cold: string }) {
    const s = sp(f), on = picked.has(f.uid), k = hash(f.uid), big = holdCost(f.tier) > 1 || f.big;
    // 价钱怎么来的：最多三条，写最有分量的
    const why = [f.gold && [t('Golden'), '×5'], (f.cm ?? 1) > 1.01 && [t('Chain|~sale bonus'), `×${f.cm!.toFixed(2)}`], f.big && [t('XXL'), '×1.6'], s.clan === m.hot && [t('Hot today'), icon('up')], s.clan === m.cold && [t('Cold today'), icon('down')], [t('Quality'), stars(starOf(f.q))], [t('Size|~fish'), massText(f.mass)]].filter((x): x is [string, string | SVGSVGElement] => !!x).slice(0, 3);
    return h('button.fm-f', { class: `${on ? 'on' : ''} ${big ? 'big' : ''} ${f.gold ? 'gold' : ''}`, 'data-f': 'f-' + f.uid, 'aria-pressed': String(on), 'aria-label': T`${s.name}, ${num(v)} clams`, style: { '--r': `${((k % 13) - 6) * 1.6}deg`, '--dy': `${((k >> 4) % 9) - 4}px`, '--tr': `${(((k >> 7) % 9) - 4) * 1.3}deg` }, onclick: () => flip(f.uid) },
      h('span.a', null, pic(c, s, big ? 260 : 196, big ? 114 : 88, { gold: f.gold }), (f.gold || f.big || f.scar) && h('em', null, f.gold ? t('Golden') : f.big ? t('XXL') : t('Grudge')), h('i.tg', null, h('b', null, num(v)))),
      h('span.b', null, h('b.fm-pn', null, num(v)), why.map(([a, b]) => h('small', null, h('span', null, a), h('span', null, b)))));
  }
  /** 只翻这一条，不重排整桶，翻面的动画才看得见 */
  function flip(uid: string) {
    const on = !picked.has(uid); if (on) picked.add(uid); else picked.delete(uid); cur = on ? uid : picked.size ? [...picked].at(-1)! : null; const was = sold; sold = null; said = ''; c.audio.play(on ? 'ui.pick' : 'ui.back');
    const e = c.body.querySelector<HTMLElement>(`[data-f="f-${CSS.escape(uid)}"]`); if (!e || was) { draw(); return; } e.classList.toggle('on', on); e.setAttribute('aria-pressed', String(on)); const f = hold().find((x) => x.uid === cur); c.body.querySelector('.fm-r > :last-child')?.replaceWith(f ? one(f) : h('p.fm-tip', null, t('Tap a fish to flip it. Flipped fish get sold.'))); foot();
  }
  function one(f: Held) {
    const s = sp(f), n = P.s.dex[f.sp]?.n ?? 0, v = val(f);
    return h('div.fm-o', null, h('h3.tt.bal', null, s.name), h('p.fm-om', null, h('span', null, tierText(f.tier)), h('span', null, lenText(f.len)), h('span', null, massText(f.mass)), h('span', null, stars(starOf(f.q))), f.mood && h('span', null, MOOD_INFO[f.mood].ch)), h('p', null, n > 1 ? T`${s.epithet}. You have landed ${n}.` : T`${s.epithet}. Your first one.`),
      h('div.fm-ob', null, btn(t('Keep in Aquarium'), () => { if (c.run({ c: 'keep', uid: f.uid })) { picked.delete(f.uid); cur = null; said = T`${s.name}, huh? Fine. Visit it.`; draw(); } }, { id: 'keep', off: P.can({ c: 'keep', uid: f.uid }) }), btn(t('Let it go|~fish'), async () => { if ((f.gold || f.tier >= 5 || v > 200) && !(await c.confirm({ title: T`Let ${s.name} go?`, text: T`You give up ${num(v)} clams for a little XP and a good name.`, ok: t('Let it go|~fish') }))) return; if (c.run({ c: 'free', uid: f.uid })) { picked.delete(f.uid); cur = null; said = t('It looked back at you. Or it did not.'); draw(); } }, { id: 'free', kind: 'quiet' })));
  }

  // ───── 钓具盒与货架 ─────
  function goods(): Kid {
    const all = P.shop(), using = presetOf(P.s).bait, isB = tab === 'bait', list: Good[] = isB ? [...all.filter((x) => x.kind === 'bait').map((x) => ({ id: x.id, item: x })), ...[...registry.baits.values()].filter((b) => !all.some((x) => x.id === b.id) && ((P.s.baits[b.id] ?? 0) > 0 || (b.craft && !P.can({ c: 'craft', id: b.id })))).map((b) => ({ id: b.id }))] : all.filter((x) => x.kind === 'special' || x.kind === 'mat').sort((a, b) => Number(b.kind === 'special') - Number(a.kind === 'special') || Number(!!b.today) - Number(!!a.today)).map((x) => ({ id: x.id, item: x }));
    if (!list.length) return [cat(t('Only fish today. Bring fish.'))]; if (!list.some((x) => x.id === good[tab])) good[tab] = (isB && using && list.some((x) => x.id === using) ? using : list[0]!.id); const pick = list.find((x) => x.id === good[tab])!;
    const cell = (x: Good) => { const b = isB ? registry.baits.get(x.id)! : null, have = isB ? P.s.baits[x.id] ?? 0 : x.item!.kind === 'mat' ? P.s.mats[x.id as MatId] ?? 0 : 0, gone = x.item?.owned || x.item?.left === 0, nm = b?.name ?? (x.item!.kind === 'mat' ? matLabel(x.id as MatId) : x.item!.name);
      return h('button', { class: `${pick.id === x.id ? 'on' : ''} ${gone ? 'gone' : ''} ${isB && !have ? 'none' : ''}`, 'data-f': 'g-' + x.id, 'data-first': pick.id === x.id, onclick: () => { good[tab] = x.id; said = ''; draw(); } }, isB ? baitArt(x.id) : wareArt(x.id), h('b', null, nm), h('small', null, isB ? (using === x.id ? t('On the hook') : b!.reusable ? (have ? t('Yours|~bait') : [gl('clam'), num(x.item?.cost.coin ?? 0)]) : have ? T`×${num(have)}` : x.item ? [gl('clam'), num(x.item.cost.coin ?? 0)] : t('Make it|~bait')) : x.item!.owned ? t('Yours|~item') : x.item!.left === 0 ? t('Sold out') : x.item!.cost.pearl ? [gl('pearl'), num(x.item!.cost.pearl)] : [gl('clam'), num(x.item!.cost.coin ?? 0)])); };
    return [h('div', { class: isB ? 'fm-tray scroll' : 'fm-shf scroll' }, list.map(cell)), h('div.fm-r.gd', null, isB ? bait(pick, using) : ware(pick.item!), isB ? biters(pick.id) : pick.item!.kind === 'mat' ? uses(pick.id as MatId) : null, cat(said || shop.hello[hash(tab + P.s.day) % shop.hello.length]!))];
  }
  /** 这饵在本海招得来谁：见过的给画，没见过的只给个数 */
  function biters(id: string): Kid {
    const b = registry.baits.get(id)!, all = speciesIn(P.s.region).filter((x) => x.baits.some((k) => b.tags.includes(k)) && (!b.size || (x.tier >= b.size[0] && x.tier <= b.size[1]))), met = all.filter((x) => P.s.dex[x.id]?.seen).sort((a, z) => z.tier - a.tier), hid = all.length - Math.min(5, met.length); if (!all.length) return h('p.fm-us', null, h('span.lb', null, t('Nobody bites on it here')));
    return h('div.fm-us', null, h('span.lb', null, t('Who bites on it here')), h('div', null, met.slice(0, 5).map((x) => h('button', { 'data-f': 'sp-' + x.id, title: x.name, 'aria-label': x.name, onclick: () => c.ui.open('dex', x.id) }, pic(c, x, 84, 42))), hid > 0 && h('b.n', null, `+${hid}`)));
  }
  /** 这料眼下用在哪：能动工的房子、造得出的装备 */
  function uses(id: MatId): Kid {
    const needs = (k: string) => P.price(k)?.mats?.[id] ?? 0, L = [...HOME.map((x) => ({ n: needs('build:' + x.id), name: x.name, ic: ({ smokehouse: 'merch', juicebar: 'juice' } as Record<string, string>)[x.id] ?? x.id })), ...[...registry.gear.values()].filter((g) => !P.s.gear[g.id] && g.craft?.[id]).sort((a, z) => a.tier - z.tier).map((g) => ({ n: g.craft![id]!, name: g.name, ic: g.slot as string }))].filter((x) => x.n > 0).slice(0, 4); if (!L.length) return null;
    return h('div.fm-us', null, h('span.lb', null, t('What it builds')), h('ul', null, L.map((x) => h('li', null, icon(x.ic), h('span', null, x.name), h('b.n', { class: (P.s.mats[id] ?? 0) >= x.n ? 'ok' : '' }, `${num(P.s.mats[id] ?? 0)}/${num(x.n)}`)))));
  }
  const step = (id: string, d: number, max: number) => { const n = Math.min(max, amount.get(id) ?? d); return [n, stepper(n, (v) => { amount.set(id, v); foot(); }, { min: 1, max, id: 'n' })] as const; };
  function bait(x: Good, using: string | null | undefined): Kid {
    const b = registry.baits.get(x.id)!, have = P.s.baits[x.id] ?? 0;
    return [h('div.fm-bi', null, baitArt(x.id)), h('h3.tt.bal', null, b.name), h('p.fm-om', null, b.tags.map((k) => chip(BAIT_NAME[k])), b.size && h('span', null, baitSize(b.size)), b.reusable && h('span', null, t('Never runs out'))), h('p', null, rich(b.desc)), h('p.mute', null, b.reusable ? (have ? t('You own this one.') : '') : T`You have ${num(have)}`), b.craft && h('div.fm-mkb', null, h('span.lb', null, b.reusable ? t('Make one yourself') : t('Make five yourself')), price(P.price('craft:' + b.id), P.s), btn(t('Make it|~bait'), () => { if (c.run({ c: 'craft', id: b.id, n: b.reusable ? 1 : 5 })) draw(); }, { id: 'craft', off: P.can({ c: 'craft', id: b.id, n: b.reusable ? 1 : 5 }) })), !!x.item && !(b.reusable && have) && !b.reusable && step(x.id, 10, 50)[1], using === x.id && chip(t('On the hook'), { fill: true })];
  }
  const ware = (x: ShopItem): Kid => { const mat = x.kind === 'mat'; return [h('div.fm-bi', null, wareArt(x.id)), h('h3.tt.bal', null, mat ? matLabel(x.id as MatId) : x.name), h('p.fm-om', null, x.today && chip(t('Today only'), { fill: true }), !x.owned && x.left !== undefined && h('span', null, x.left ? T`${x.left} left today` : t('Sold out today')), mat && h('span', null, T`You have ${num(P.s.mats[x.id as MatId] ?? 0)}`)), h('p', null, rich(x.desc)), mat && (x.left ?? 9) > 0 && step(x.id, 5, Math.max(1, Math.min(50, x.left ?? 50)))[1]]; };

  function foot() {
    const H = hold(), used = P.holdUsed(), max = P.holdMax();
    if (tab === 'sell') {
      const go = picked.size ? H.filter((f) => picked.has(f.uid)) : H, sum = go.reduce((a, f) => a + val(f), 0);
      const doSell = async () => { const rare = go.filter((f) => f.gold || f.tier >= 7); if (!picked.size && rare.length && !(await c.confirm({ title: t('Some of these are special'), text: T`Sell ${rare.slice(0, 3).map((f) => sp(f).name).join(', ')} too?`, ok: t('Sell them all') }))) return; if (c.run({ c: 'sell', uids: picked.size ? [...picked] : 'all' })) { sold = { n: go.length, coin: sum }; picked.clear(); cur = null; c.audio.play('ui.coin'); c.string.pluck(0.5, 1.5); draw(); } };
      c.foot.replaceChildren(...real(h('div.foot-l', null, H.length > 1 && filter<typeof sort>([['pay', t('Price|~sort')], ['q', t('Quality')], ['new', t('Newest')]], sort, (v) => { sort = v; draw(); }), h('div.fm-h', null, meter(t('Hold|~boat'), used, max, { right: `${used}/${max}` }))), H.length > 0 && h('span.fm-sum', null, gl('clam'), h('b.n', null, num(sum))), H.length > 0 && btn(picked.size ? T`Sell ${picked.size}` : t('Sell all'), () => void doSell(), { kind: 'main', id: 'sell', first: !picked.size, off: P.can({ c: 'sell', uids: 'all' }) }))); return;
    }
    const x = P.shop().find((q) => q.id === good[tab]), isB = tab === 'bait', b = isB ? registry.baits.get(good[tab]!) : null, have = b ? P.s.baits[b.id] ?? 0 : 0, multi = isB ? !b?.reusable : x?.kind === 'mat', n = multi ? Math.min(amount.get(good[tab]!) ?? (isB ? 10 : 5), Math.max(1, x?.left ?? 50)) : 1, own = b?.reusable ? have > 0 : x?.owned;
    c.foot.replaceChildren(...real(b && have > 0 && presetOf(P.s).bait !== b.id && btn(t('Use this bait'), () => { if (c.run({ c: 'bait', id: b.id })) draw(); }, { id: 'use' }), x && !own && x.left !== 0 && price({ coin: (x.cost.coin ?? 0) * n, pearl: (x.cost.pearl ?? 0) * n }, P.s), x && !own && x.left !== 0 && btn(multi ? T`Buy ${n}` : t('Buy'), () => { if (c.run({ c: 'buy', id: x.id, n })) { c.audio.play('ui.coin'); draw(); } }, { kind: 'main', id: 'buy', off: P.can({ c: 'buy', id: x.id, n }) })));
  }
  c.tabs([{ id: 'sell', name: t('Sell|~tab') }, { id: 'bait', name: t('Bait') }, { id: 'mat', name: t('Supplies') }], (id) => { tab = id; said = ''; draw(); }, typeof c.arg === 'string' && c.arg ? c.arg : 'sell');
  return { size: 'free', veil: 0, refresh: draw, key: (k) => popKey(c, k) };
});
