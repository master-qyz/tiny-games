// 图鉴与观海阁。图鉴是一本鱼拓册：左页一片海，右页一条鱼，越熟写得越满。
import type { RegionId, Species } from '../../core/types';
import { REGION_ORDER, TECH_INFO } from '../../core/types';
import type { MoveDef } from '../../sim/fight/api';
import { ACHIEVEMENTS } from '../../data/achievements';
import { CHAINS } from '../../data/chains';
import { CLANS } from '../../data/clans';
import { SHIPS } from '../../data/ids';
import { MOVE_MAP } from '../../data/moves';

import { SOULS } from '../../data/souls';
import { SPECIES, SPECIES_MAP, speciesIn } from '../../data/species';
import { BAIT_NAME, KIND_NAME } from '../../world/ecology';
import { SLOT_NAME, WEATHER_NAME } from '../../world/env';
import { h, lenText, massText, num, svg } from '../dom';
import { btn, rarity, slider } from '../dom-kit';
import { registerPanel } from '../dom-panel';
import { icon } from '../icons';
import { type Kid, RANK, act, filter, keeper, leader, pic, pips, popKey, regionName, schoolTag, tierText, refocus } from './shared';
import { shipShape } from './ship';
import { PAINT_MAP, PAINTS } from '../../data/shop';
import { clue } from './soul';
import { BOOK_TAB, bookOpen, namedBook } from './named';
import './dex.css';

registerPanel('dex', (c) => {
  const P = c.progress; let tab = '', sel = '', miss: 'all' | 'no' | 'near' = 'all'; c.title('图鉴', '一条一条拓下来的');
  const dex = (id: string) => P.s.dex[id], rk = (id: string) => P.mastery(id).rank, arg = typeof c.arg === 'string' ? c.arg : '', argSp = SPECIES_MAP.get(arg), open = REGION_ORDER.filter((r) => P.s.unlocked.includes(r) || SPECIES.some((s) => s.regions[0] === r && dex(s.id)?.n));
  const draw = () => { const top = Array.from(c.body.querySelectorAll('.scroll')).map((e) => e.scrollTop); const was = c.body.querySelector<HTMLElement>('.nb-b')?.dataset.at; c.body.replaceChildren(tab === 'chain' ? chains() : tab === BOOK_TAB.id ? book.view() : region(tab as RegionId)); const same = c.body.querySelector<HTMLElement>('.nb-b')?.dataset.at === was; c.body.querySelectorAll('.scroll').forEach((e, i) => { e.scrollTop = i && !same ? 0 : top[i] ?? 0; }); refocus(c); };
  const named = bookOpen(c), toBook = named && /^named(:|$)/.test(arg), book = namedBook(c, () => draw(), toBook ? arg.slice(6) : undefined);
  function region(r: RegionId) {
    const all = speciesIn(r).slice().sort((a, b) => a.tier - b.tier || a.len[1] - b.len[1]), known = all.filter((s) => rk(s.id)), done = all.filter((s) => rk(s.id) >= 3).length, list = all.filter((s) => miss === 'all' || (miss === 'no' ? !rk(s.id) : rk(s.id) > 0 && rk(s.id) < 5 && P.mastery(s.id).next - P.mastery(s.id).n <= 3));
    if (!list.some((s) => s.id === sel)) sel = (list.find((s) => rk(s.id)) ?? list[0])?.id ?? '';
    return h('div.cols.dx', null, h('div.dx-l', null, h('div.dx-h', null, h('div', null, h('b.n', null, `${known.length}`), h('span', null, ` / ${all.length} 种`), h('small', null, `　${done} 枚鱼魄`)), filter<typeof miss>([['all', '全部'], ['no', '还没见过'], ['near', '就差几条']], miss, (v) => { miss = v; draw(); })),
      h('div.scroll', null, list.length ? h('div.dx-g', null, list.map((s) => { const k = rk(s.id), e = dex(s.id), n = P.mastery(s.id), nw = e?.first === P.s.day; return h('button', { class: `${sel === s.id ? 'on' : ''} ${k ? '' : 'no'} ${s.tier >= 9 ? 'big' : ''}`, 'data-f': s.id, 'data-first': sel === s.id, onclick: () => { sel = s.id; draw(); } }, pic(c, s, s.tier >= 9 ? 216 : 104, 52, { known: k > 0 }), h('b', null, k ? s.name : e?.seen ? '见过影子' : '？？？', nw && h('i.dot')), h('small', null, k ? h('span', null, pips(k, 5)) : `${tierText(s.tier)}`, k > 0 && k < 5 && n.next > 0 && h('span.n', null, `${n.n}/${n.next}`))); })) : h('p.dim', null, miss === 'no' ? '这片海里没有生人了。' : '没有快要升阶的。'))), h('div.scroll', null, sel ? page(SPECIES_MAP.get(sel)!, r) : null));
  }
  const answer = (m: MoveDef) => h('button.mv', { 'data-f': 'mv-' + m.id, onclick: () => c.ui.open('help', m.tech) }, h('i.brush', null, TECH_INFO[m.tech].ch), h('span', null, h('b', null, m.name), h('small', null, m.desc), h('em', null, m.answer)));
  /** 还没揭开的一段：压着纸，写明还差几条 */
  const veil = (t: string, s: Species, need: number) => { const m = P.mastery(s.id); return h('div.veil', null, icon('lock'), h('span', null, t), h('small', null, m.rank + 1 === need && m.next ? `再钓 ${m.next - m.n} 条` : `精通到「${RANK[need]}」`)); };
  function page(s: Species, r: RegionId): Kid {
    const k = rk(s.id), e = dex(s.id), m = P.mastery(s.id), mv = [...new Set(s.moves.map((x) => x.id))].map((id) => MOVE_MAP.get(id)!).filter(Boolean);
    if (!k) return [h('div.dx-p', null, pic(c, s, 340, 170, { known: false })), h('h3.nmb', null, e?.seen ? '见过影子' : '？？？', h('small', null, tierText(s.tier))), h('p.note', null, clue(c, s.id)), e?.seen && h('p.txt', { style: { marginTop: '1rem' } }, `你跟它照过 ${e.seen} 次面，没留住。`), h('div.btns', null, btn('去海图看看', () => c.ui.open('chart', { region: r }), { id: 'chart', icon: 'map' }))];
    const best = e!.best, [lo, hi] = s.len, at = Math.max(0, Math.min(100, ((best - lo) / (hi - lo)) * 100));
    return [h('div.dx-p', null, pic(c, s, 340, 170, { gold: !!e!.gold }), h('div.ruler', null, h('i', { style: { left: `${at}%`, '--p': at.toFixed(0) } }, h('b.n', null, lenText(best))), h('span', null, lenText(lo)), h('span', null, lenText(hi)))),
      h('h3.nmb', null, s.name, h('small', null, `${tierText(s.tier)}　${CLANS[s.clan].name}`), rarity(s.rarity)), h('p.dx-e', null, s.epithet),
      h('div.dx-m', null, RANK.slice(1).map((t, i) => h('span', { class: i < k ? 'on' : '' }, h('i'), t))), k < 5 && m.next > 0 && h('p.dim', null, `钓过 ${m.n} 条，再有 ${m.next - m.n} 条就「${RANK[k + 1]}」。金鳞与巨物一条顶几条。`),
      h('p.txt.lore', null, s.lore), h('span.lab', null, '在哪儿找'), h('div.dx-w', null, h('div.dx-d', { title: `水下 ${s.depth[0]} 到 ${s.depth[1]} 米` }, h('i', { style: { top: `${depthY(s.depth[0])}%`, bottom: `${100 - depthY(s.depth[1])}%` } }), h('small', { style: { top: `${Math.min(80, Math.max(4, depthY((s.depth[0] + s.depth[1]) / 2) - 5))}%` } }, `${s.depth[0]}~${s.depth[1]} 米`)), h('div', null, leader('水域', s.zones.map((z) => KIND_NAME[z]).join('、')), leader('时辰', s.times ? s.times.map((t) => SLOT_NAME[t]).join('、') : '不挑'), leader('天气', s.weathers ? s.weathers.map((w) => WEATHER_NAME[w]).join('、') : '不挑'), leader('吃', s.chainOnly ? '只吃活鱼（连钓）' : s.baits.map((b) => BAIT_NAME[b]).join('、')), s.eats?.length && leader('也吃别的鱼', s.eats.slice(0, 4).map((x) => CLANS[x as never as Species['clan']]?.name ?? SPECIES_MAP.get(x)?.name ?? '').filter(Boolean).join('、')))),
      h('span.lab', null, '它会什么'), k >= 2 ? [h('div.mvs', null, mv.map(answer)), s.strings?.length && h('p.dx-s', null, '连段　', s.strings.map((x) => h('span', null, x.seq.map((id) => TECH_INFO[MOVE_MAP.get(id)!.tech].ch).join('·')))), h('p.note.sea', null, h('b', null, '老渔人说　'), s.tactic)] : veil('招式与拆法', s, 2),
      h('span.lab', null, '鱼魄'), k >= 3 ? h('div.trait', null, h('b', null, icon('pearl'), SOULS[s.id]!.name, schoolTag(SOULS[s.id]!.sig?.for)), h('p', null, SOULS[s.id]!.desc(Math.max(1, P.soulRank(s.id)))), h('div.btns', null, btn('去装配', () => c.ui.open('soul', s.id), { id: 'soul', kind: 'quiet' }), s.tier >= 9 && P.fx('replay') > 0 && btn('梦里再会它一次', () => act(c, `replay:${s.id}`), { id: 'replay', kind: 'quiet', icon: 'moon' }))) : veil('它肯教你的本事', s, 3),
      h('span.lab', null, '你和它'), h('div.dx-k', null, ([['钓过', `${e!.n}`], ['最大', lenText(best)], ['约重', massText(s.k * best ** 3 * 1000)], ['巨物', `${e!.big}`], ['金鳞', `${e!.gold}`], ['绝品', `${e!.perfect}`], ['跑掉', `${e!.lost ?? 0}`], ['头一回', `第 ${e!.first ?? '?'} 天`]] as const).map(([a, b]) => h('div', null, h('small', null, a), h('b.n', null, b))))];
  }
  function chains() {
    const got = new Set(P.s.chains);
    return h('div.scroll.cn-w', null, h('p.txt', null, `接出名堂的连钓会记在这里。现在 ${got.size} / ${CHAINS.length}。没接出来的只给一句线索。`), h('div.cn-g', null, CHAINS.map((x) => h('article', { class: got.has(x.id) ? 'on' : '' }, h('h4.brush', null, got.has(x.id) ? x.name : h('span.unk', null, '　'.repeat(x.name.length))), h('p', null, got.has(x.id) ? x.poem : x.hint), h('small', null, got.has(x.id) ? x.hint : [x.pearl ? `${x.pearl} 颗珍珠` : '头一次有赏'])))));
  }
  c.tabs([...open.map((r) => ({ id: r, name: regionName(r) })), ...(named ? [BOOK_TAB] : []), { id: 'chain', name: '链名录' }], (id) => { tab = id; sel = argSp?.regions.includes(id as RegionId) ? argSp.id : ''; draw(); }, toBook ? BOOK_TAB.id : arg === 'chain' ? 'chain' : argSp ? argSp.regions.find((r) => open.includes(r)) ?? open[0] : open.includes(arg as RegionId) ? arg : P.s.region);
  c.foot.replaceChildren(h('div.foot-l', null, h('span', null, `天下 ${SPECIES.length} 种，识得 ${SPECIES.filter((s) => rk(s.id)).length}`), h('span.dim', null, `得魄 ${SPECIES.filter((s) => rk(s.id) >= 3).length}　三阶 ${SPECIES.filter((s) => rk(s.id) >= 5).length}`)), btn('观海阁', () => c.ui.open('records'), { id: 'rec', icon: 'crown' }));
  return { size: 'full', refresh: draw, key: (k) => popKey(c, k) };
});
/** 深度标尺：浅处放大，400 米到底 */
const depthY = (d: number) => Math.min(100, 100 * Math.pow(Math.max(0, d) / 400, 0.45));

// ───── 观海阁 ─────
registerPanel('records', (c) => {
  const P = c.progress, s = P.s, C = s.count ?? {}, R = s.records; let show: 'all' | 'got' | 'no' = 'all'; c.title('观海阁', '庄先生替你记着');
  const caught = SPECIES.filter((x) => s.dex[x.id]?.n), hours = (x: number) => (x < 3600 ? `${Math.round(x / 60)} 分钟` : `${(x / 3600).toFixed(1)} 小时`);
  function book(): Kid {
    const by = (f: (x: Species) => number) => caught.slice().sort((a, b) => f(b) - f(a))[0], long = by((x) => s.dex[x.id]!.best), often = by((x) => s.dex[x.id]!.n), rel = by((x) => s.dex[x.id]!.best / x.len[1]), foe = SPECIES.filter((x) => s.dex[x.id]?.lost).sort((a, b) => s.dex[b.id]!.lost! - s.dex[a.id]!.lost!)[0], fast = Object.entries(R).filter(([k]) => k.startsWith('fast:')).sort((a, b) => +b[0].slice(5) - +a[0].slice(5)).slice(0, 4);
    const top = (t: string, x: Species | undefined, v: string, note: string) => x && h('figure', null, pic(c, x, 210, 96, { gold: !!s.dex[x.id]!.gold }), h('figcaption', null, h('small', null, t), h('b', null, x.name), h('span.n', null, v), h('em', null, note)));
    return [keeper(c, 'zhuang'), h('div.rc-t', null, long && top('最长的一条', long, lenText(s.dex[long.id]!.best), '拿船比过'), often && top('最熟的一位', often, `${s.dex[often.id]!.n} 条`, '它认得你的船底'), rel && top('最不像话的个头', rel, `${Math.round((s.dex[rel.id]!.best / rel.len[1]) * 100)}%`, '超出同类该有的样子'), foe && top('欠你最多的', foe, `跑了 ${s.dex[foe.id]!.lost} 回`, '或者说，你欠它的')),
      h('div.rc-c', null, h('div', null, h('span.lab', null, '手上功夫'), leader('最长连钓', `${R.chain ?? 0} 环`), leader('最高连击', `${R.combo ?? 0}`), leader('最重一条', R.mass ? massText(R.mass) : '还没称过'), leader('无失手起获的最高阶', R.nohurt ? tierText(R.nohurt) : '还没有'), fast.map(([k, v]) => leader(`最快起一条${tierText(+k.slice(5))}`, `${v.toFixed(1)} 秒`))),
        h('div', null, h('span.lab', null, '一路上'), leader('出竿', `${num(C.casts ?? 0)} 次`), leader('起鱼', `${num(C.landed ?? 0)} 竿`), leader('断线', `${num(C.snapped ?? 0)} 次`), leader('破势', `${num(C.breaks ?? 0)} 次`), leader('拆完整的连段', `${num(C.strings ?? 0)} 串`), leader('先机', `${num(C.earlies ?? 0)} 次`)), h('div', null, h('span.lab', null, '账本'), leader('卖出', `${num(C.sold ?? 0)} 条`), leader('放生', `${num(C.freed ?? 0)} 条`), leader('最贵一条', num(R.bestsale ?? 0)), leader('交过的委托', `${num(C.contracts ?? 0)} 份`), leader('出海', `第 ${s.day} 天`), leader('在水上', hours(s.playtime))))];
  }
  function ach(): Kid {
    const got = new Set(s.ach ?? []), all = ACHIEVEMENTS.filter((a) => !a.after || s.flags[a.after] || got.has(a.id)), list = all.filter((a) => show === 'all' || got.has(a.id) === (show === 'got'));
    return [filter<typeof show>([['all', '全部', all.length], ['got', '得了的', got.size], ['no', '还没的', all.length - got.size]], show, (v) => { show = v; put('ach'); }), h('div.ac-g', null, list.map((a) => { const ok = got.has(a.id), hid = !ok && a.hide; return h('div', { class: ok ? 'on' : '' }, h('i', null, ok ? icon('check') : ''), h('div', null, h('b', null, hid ? '？？？' : a.name), h('p', null, hid ? '有些事得碰巧做了才知道' : a.desc)), a.pearl && h('small', null, icon('pearl'), String(a.pearl))); }))];
  }
  /** 体型对照：从小到大排在同一条地平线上，拉远一点，小的就缩到角落里去 */
  function sizes(): Kid {
    type It = { len: number; name: string; el: () => Element; known: boolean }; const me: It = { len: 0.55, name: '你', known: true, el: () => svg('<svg viewBox="0 0 24 74"><circle cx="12" cy="10" r="6"/><path d="M3 9Q12 1 21 9L12 5Z"/><path d="M6 18h12l2 26h-4v28h-3V48h-2v24H8V44H4z"/></svg>') }, sh = SHIPS[s.ship], ship: It = { len: sh.len, name: `${sh.name}　${sh.len} 米`, known: true, el: () => svg(`<svg viewBox="-3 -90 110 100">${shipShape(s.ship, PAINT_MAP.get(s.paint ?? 'plain') ?? PAINTS[0]!)}</svg>`) };
    const oct = new Map<number, It>(); for (const x of SPECIES) { const e = s.dex[x.id], len = e?.n ? e.best : x.len[1], k = Math.round(Math.log2(len) * 1.05), it: It = { len, name: e?.n ? `${x.name}　${lenText(len)}` : '？？', known: !!e?.n, el: () => pic(c, x, 220, 110, { known: !!e?.n, gold: !!e?.gold }) }; const o = oct.get(k); if (!o || (!o.known && it.known) || (o.known === it.known && it.len > o.len)) oct.set(k, it); }
    const all = [me, ship, ...oct.values()].sort((a, b) => a.len - b.len); let x = 0; const at = all.map((o) => { const p = x + o.len * 0.12; x = p + o.len * 1.08; return p; }), max = Math.log10(x * 1.02), min = Math.log10(1.1), els = all.map((o) => { const e = h('div', { class: o.known ? '' : 'unk' }, h('span', null, o.el()), h('small', null, o.name)); return e; }), box = h('div.sz', null, els, h('div.sz-g')), rule = h('p.sz-r');
    const place = (z: number) => { const W = box.clientWidth || 900, ends = [-9, -9, -9], wide = 10 ** z, px = W / wide; all.forEach((o, i) => { const e = els[i]!, w = o.len * px, l = at[i]! * px, vis = w > 5 && l < W; e.style.display = vis ? '' : 'none'; if (!vis) return; e.style.transform = `translateX(${l.toFixed(1)}px)`; e.style.width = `${w.toFixed(1)}px`; { const half = (o.name.length * 13 + 8) / 2, mid = l + w / 2, lv = w < 26 ? -1 : ends.findIndex((v) => mid - half > v); e.classList.toggle('t', lv < 0); if (lv >= 0) { ends[lv] = mid + half; e.style.setProperty('--lv', String(lv)); } } const pc = e.querySelector<HTMLElement>('.fishpic'); if (pc) { pc.style.width = `${w}px`; pc.style.height = `${w / 2}px`; } }); rule.textContent = `这一屏宽 ${lenText(wide)}`; };
    const z0 = Math.min(max, Math.log10(sh.len * 3.4)); requestAnimationFrame(() => place(z0)); return [h('p.txt', null, '同一条地平线，按真实长短。往右拉远，直到你和船都缩成一点。'), box, h('div.sz-s', null, icon('minus'), slider(z0, place, { min: min, max, step: 0.01, label: '拉远', text: () => '' }), icon('plus'), rule)];
  }
  const put = (id: string) => { c.body.replaceChildren(h('div.scroll.rc', null, id === 'rec' ? book() : id === 'ach' ? ach() : sizes())); refocus(c); };
  let cur = ''; c.tabs([{ id: 'rec', name: '纪录' }, { id: 'ach', name: '成就' }, { id: 'size', name: '体型对照' }], (id) => { cur = id; put(id); }, typeof c.arg === 'string' ? c.arg : 'rec'); return { size: 'full', refresh: () => put(cur) };
});
