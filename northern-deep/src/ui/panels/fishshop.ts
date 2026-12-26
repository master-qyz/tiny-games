// 鱼市：左边一舱鱼过秤，右边一张小票。另两页是饵料与杂货的货架。
import type { Clan } from '../../core/types';
import type { ShopItem } from '../../sim/progress/api';
import type { FishInstance } from '../../sim/fight/api';
import { MOOD_INFO } from '../../sim/fight/api';
import { holdCost, stars as starOf } from '../../sim/progress/economy';
import { registry } from '../../sim/build';
import { CLANS } from '../../data/clans';
import { SHOPS } from '../../data/shop';
import { sameHarbor } from '../../data/quests/text';
import { SPECIES_MAP } from '../../data/species';
import { BAIT_NAME } from '../../world/ecology';
import { hash } from '../../core/rng';
import { h, lenText, massText, num } from '../dom';
import { blank, btn, chip, fresh, matLabel, meter, price, row, rows, section, stars, stepper } from '../dom-kit';
import { registerPanel } from '../dom-panel';
import { icon } from '../icons';
import { filter, keeper, leader, pic, popKey, presetOf, tierText, refocus } from './shared';
import './town.css';

type Held = FishInstance & { q: number; cm?: number };
registerPanel('fishshop', (c) => {
  const P = c.progress, shop = SHOPS[P.s.region], home = sameHarbor(P.s.docked, 'home'), picked = new Set<string>(); let tab = '', sort: 'pay' | 'new' | 'q' = 'pay', cur: string | null = null, sold: { n: number; coin: number } | null = null;
  c.title(shop.name.replace(/（.*/, ''), P.s.docked ? '' : '你还在海上，只能看看');
  const val = (f: Held) => P.sellValue(f), spOf = (f: { sp: string }) => SPECIES_MAP.get(f.sp)!;
  const draw = () => { const top = Array.from(c.body.querySelectorAll('.scroll')).map((e) => e.scrollTop); c.body.replaceChildren(...(tab === 'sell' ? sell() : goods(tab as 'bait' | 'mat'))); c.body.querySelectorAll('.scroll').forEach((e, i) => { e.scrollTop = top[i] ?? 0; }); foot(); refocus(c); };

  // ───── 过秤 ─────
  function sell() {
    const m = P.market(), hold = P.s.hold as Held[]; for (const u of [...picked]) if (!hold.some((f) => f.uid === u)) picked.delete(u);
    const list = hold.map((f, i) => ({ f, i, v: val(f), hot: spOf(f).clan === m.hot, cold: spOf(f).clan === m.cold })); if (sort === 'pay') list.sort((a, b) => b.v - a.v); else if (sort === 'q') list.sort((a, b) => b.f.q - a.f.q); else list.reverse();
    const head = h('div.mk', null, keeper(c, shop.keeper, shop.hello[hash('fs' + P.s.day) % shop.hello.length]), h('div.mk-p', null, h('span', null, '今日行情'), h('b.up', null, CLANS[m.hot as Clan]?.name ?? '', h('small', null, '抢手')), h('b.dn', null, CLANS[m.cold as Clan]?.name ?? '', h('small', null, '积压'))));
    if (!list.length) return [head, sold ? h('div', null, slip([], true)) : blank('舱是空的。猫看了一眼舱，又看了一眼你')];
    return [h('div.cols.fs', null, h('div.fs-l', null, head, filter<typeof sort>([['pay', '按价钱'], ['q', '按品相'], ['new', '刚钓的']], sort, (v) => { sort = v; draw(); }), h('div.scroll', null, rows(list.map(({ f, v, hot, cold }) => line(f, v, hot, cold))))), h('div.scroll', null, slip(list.filter((x) => picked.has(x.f.uid)).map((x) => x.f), false)))];
  }
  function line(f: Held, v: number, hot: boolean, cold: boolean) {
    const s = spOf(f), on = picked.has(f.uid);
    return h('button.row.fish-r', { class: on ? 'on' : '', 'data-f': 'f-' + f.uid, 'aria-pressed': String(on), onclick: () => { if (on) picked.delete(f.uid); else picked.add(f.uid); cur = f.uid; sold = null; draw(); } }, h('div.lead', null, h('i.tick', { class: on ? 'on' : '' }, on && icon('check')), pic(c, s, 84, 40, { gold: f.gold })),
      h('div', null, h('div.nm', null, s.name, f.gold && chip('金鳞', { col: 'var(--gold-ink)' }), f.big && chip('巨物', { col: 'var(--cin)' }), f.mood && chip(MOOD_INFO[f.mood].ch), f.scar && chip('老相识')), h('div.nt', null, `${lenText(f.len)}　${massText(f.mass)}`, f.cm && f.cm > 1 && `　连钓 ×${f.cm.toFixed(2)}`)),
      h('div.rt', null, h('div.pay', null, num(v), hot && h('i.up', { title: '抢手' }, icon('up')), cold && h('i.dn', { title: '积压' }, icon('down'))), stars(starOf(f.q))));
  }
  /** 小票：没勾就是今天的合计与说明，勾了就是要卖的那几条 */
  function slip(go: Held[], done: boolean) {
    if (sold && !go.length) return h('div.slip', null, h('h4.brush', null, '钱货两清'), leader('卖出', `${sold.n} 条`), leader('入账', num(sold.coin)), h('p.dim', null, '猫把钱推过来，爪子没有立刻收回去。'));
    if (done) return null; const f = cur ? go.find((x) => x.uid === cur) : undefined, sum = go.reduce((a, x) => a + val(x), 0);
    if (!go.length) return h('div.slip', null, h('h4.brush', null, '小票'), h('p.txt', null, '点鱼勾选，一条一条卖；或者什么都不挑，底下一句「全卖了」。'), h('span.lab', null, '价钱怎么来的'), leader('体型级与海域', '底价'), leader('品相', '七成到一成三'), leader('个头', '八成到一成二'), leader('连钓的尾鱼', '每环加三成五'), leader('金鳞', '五倍'), leader('巨物', '一倍六'), h('p.dim', { style: { marginTop: '1rem' } }, '塘里养着的不会被卖掉。没见过的鱼，卖之前图鉴已经记下了。'));
    const s = f && spOf(f), n = f ? P.s.dex[f.sp]?.n ?? 0 : 0;
    return [f && s && h('div.fs-one', null, h('h3.nmb', null, s.name, h('small', null, tierText(f.tier), '　', CLANS[s.clan].name)), h('div.fs-pic', null, pic(c, s, 300, 120, { gold: f.gold })), h('p.dim', null, s.epithet, n > 1 ? `。你钓过 ${n} 条` : '。头一条'),
      h('div.btns', null, btn('放进鱼塘', () => { const nm = s.name; if (c.run({ c: 'keep', uid: f.uid })) { c.toast(`${nm}进了塘，慢慢养`); draw(); } }, { id: 'keep', off: P.can({ c: 'keep', uid: f.uid }) }), btn('放生', async () => { if ((f.gold || f.tier >= 5 || val(f) > sum * 0.5 && val(f) > 200) && !(await c.confirm({ title: `放了这条${s.name}？`, text: `少收 ${num(val(f))} 铜钱，得一点经验和一个好名声。`, ok: '放' }))) return; if (c.run({ c: 'free', uid: f.uid })) { c.toast('它回头看了你一眼。也可能没有'); draw(); } }, { id: 'free', kind: 'quiet' }))),
    h('div.slip', null, h('h4.brush', null, '小票'), go.slice(0, 9).map((x) => leader(spOf(x).name, num(val(x)))), go.length > 9 && leader(`另外 ${go.length - 9} 条`, num(go.slice(9).reduce((a, x) => a + val(x), 0))), h('div.sum', null, h('span', null, `共 ${go.length} 条`), h('b.n', null, num(sum))))];
  }

  // ───── 货架 ─────
  const amount = new Map<string, number>();
  function goods(kind: 'bait' | 'mat') {
    const all = P.shop(), list = all.filter((x) => (kind === 'bait' ? x.kind === 'bait' : x.kind === 'mat' || x.kind === 'special')), today = kind === 'bait' ? [] : list.filter((x) => x.kind === 'special' || x.today), rest = list.filter((x) => !today.includes(x));
    if (!list.length) return [blank('这家铺子今天只收鱼')]; const using = presetOf(P.s).bait;
    if (kind === 'mat') return [today.length ? section('今日特供', '一天一换', rows(today.map(item))) : null, section('材料', '每天的货有数', rows(rest.map(item)))].filter((x): x is HTMLElement => !!x);
    const craft = [...registry.baits.values()].filter((b) => b.craft && !P.can({ c: 'craft', id: b.id }) || b.craft && (P.s.baits[b.id] ?? 0) > 0);
    return [section('饵', '级数对得上，鱼才张得开嘴', rows(rest.map((x) => baitRow(x, using)))), ...(craft.length ? [section('自己做', '材料够就行，不收手工钱', rows(craft.map((b) => row({ id: 'mk-' + b.id, lead: icon('bait'), name: [b.name, baitTag(b.id)], note: b.desc, right: [price(P.price('craft:' + b.id), P.s), btn('做五份', () => { if (c.run({ c: 'craft', id: b.id, n: b.reusable ? 1 : 5 })) draw(); }, { id: 'c-' + b.id, off: P.can({ c: 'craft', id: b.id, n: b.reusable ? 1 : 5 }) })] }))))] : [])];
  }
  const baitTag = (id: string) => { const b = registry.baits.get(id)!; return [b.tags.map((t) => chip(BAIT_NAME[t])), b.size && h('small.dim', null, `钓 ${b.size[0]} 到 ${b.size[1]} 阶`), b.reusable && chip('用不完', { col: 'var(--sea)' })]; };
  function baitRow(x: ShopItem, using: string | null | undefined) {
    const n = amount.get(x.id) ?? 10, b = registry.baits.get(x.id)!, have = P.s.baits[x.id] ?? 0, one = !!b.reusable, k = one ? 1 : n, own = one && have > 0;
    return row({ lead: icon('bait'), name: [x.name, baitTag(x.id), using === x.id && fresh('用着')], note: x.desc, right: h('div.buy.g', null, h('small.dim', null, one ? '' : `存 ${have}`), one ? h('i') : stepper(n, (v) => { amount.set(x.id, v); draw(); }, { min: 1, max: 50, id: 'n-' + x.id }), own ? h('small.dim', null, '已有') : price({ coin: (x.cost.coin ?? 0) * k }, P.s), have > 0 && using !== x.id ? btn('挂上', () => { if (c.run({ c: 'bait', id: x.id })) draw(); }, { id: 'use-' + x.id, kind: 'quiet' }) : h('i'), !own && btn('买', () => { if (c.run({ c: 'buy', id: x.id, n: k })) draw(); }, { id: 'b-' + x.id, off: P.can({ c: 'buy', id: x.id, n: k }) })) });
  }
  function item(x: ShopItem) {
    const mat = x.kind === 'mat', n = mat ? Math.min(amount.get(x.id) ?? 5, Math.max(1, x.left ?? 99)) : 1, cost = { coin: (x.cost.coin ?? 0) * n, pearl: (x.cost.pearl ?? 0) * n };
    return row({ lead: icon(mat ? 'crate' : 'star'), name: [mat ? matLabel(x.id as never) : x.name, x.left !== undefined && h('small.dim', null, x.left ? `今天剩 ${x.left}` : '卖完了')], note: mat ? `手里有 ${P.s.mats[x.id as never] ?? 0}。${x.desc}` : x.desc, dim: x.owned || x.left === 0, right: h('div.buy', null, mat && (x.left ?? 9) > 0 && stepper(n, (v) => { amount.set(x.id, v); draw(); }, { min: 1, max: Math.min(50, x.left ?? 50), id: 'n-' + x.id }), price(cost, P.s), x.owned ? h('small.dim', null, '已有') : btn('买', () => { if (c.run({ c: 'buy', id: x.id, n })) draw(); }, { id: 'b-' + x.id, off: P.can({ c: 'buy', id: x.id, n }) })) });
  }
  function foot() {
    const used = P.holdUsed(), max = P.holdMax(), hold = P.s.hold as Held[], go = picked.size ? hold.filter((f) => picked.has(f.uid)) : hold, sum = go.reduce((a, f) => a + val(f), 0);
    const doSell = async () => { const rare = go.filter((f) => f.gold || f.tier >= 7); if (!picked.size && rare.length && !(await c.confirm({ title: '里头有难得的', text: `${rare.slice(0, 3).map((f) => (f.gold ? '金鳞' : '') + spOf(f).name).join('、')}也一起卖？`, ok: '都卖' }))) return; const n = go.length; if (c.run({ c: 'sell', uids: picked.size ? [...picked] : 'all' })) { sold = { n, coin: sum }; picked.clear(); cur = null; c.audio.play('ui.coin'); draw(); } };
    c.foot.replaceChildren(h('div.foot-l', null, h('div', { style: { width: '22rem' } }, meter('活水舱', used, max, { right: `${used} / ${max}` })), hold.length > 0 && h('small.dim', null, `大鱼占地方，${hold.filter((f) => holdCost(f.tier) > 1).length} 条占了不止一格`)), ...((tab === 'sell' ? [picked.size ? btn('全不要了', () => { picked.clear(); draw(); }, { id: 'none', kind: 'quiet' }) : null, btn(picked.size ? `卖这 ${picked.size} 条` : '全卖了', () => { void doSell(); }, { kind: 'main', id: 'sell', first: true, note: go.length ? num(sum) : undefined, off: P.can({ c: 'sell', uids: 'all' }) })] : []) as (HTMLElement | null)[]).filter((x): x is HTMLElement => !!x));
  }
  c.tabs([{ id: 'sell', name: '卖鱼' }, { id: 'bait', name: '饵料' }, { id: 'mat', name: home ? '杂货与特供' : '杂货' }], (id) => { tab = id; draw(); }, typeof c.arg === 'string' && c.arg ? c.arg : 'sell');
  return { size: 'full', refresh: draw, key: (k) => popKey(c, k) };
});
