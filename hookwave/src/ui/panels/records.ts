// Records：一面挂金唱片的墙。四张大金碟是四条鱼，底下是唱片封套背面那种小字；Awards 每拿一样换上一张金碟；Sizes 把所有鱼按真实长短排在一条海平线上。
import type { Species } from '../../core/types';
import { ACHIEVEMENTS } from '../../data/achievements';
import { SHIPS } from '../../data/ids';
import { SPECIES } from '../../data/species';
import { PAINT_MAP, PAINTS } from '../../data/shop';
import { T, t } from '../../i18n';
import { h, lenText, massText, num, pctText, spanText, svg } from '../dom';
import { gl, slider } from '../dom-kit';
import { registerPanel } from '../dom-panel';
import { icon } from '../icons';
import { type Kid, filter, leader, pic, tierText, refocus } from './shared';
import { times } from './quest';
import { shipShape } from './ship';
import './records.css';

registerPanel('records', (c) => {
  const P = c.progress, s = P.s, C = s.count ?? {}, R = s.records; let show: 'all' | 'got' | 'no' = 'all', cur = ''; c.title(t('Records'), t('The biggest, the longest, the most annoying'));
  const caught = SPECIES.filter((x) => s.dex[x.id]?.n);
  /** 一张裱起来的唱片，标心里是那条鱼 */
  const gold = (label: string, x: Species | undefined, big: Kid, note: string, i: number) => h('figure', { class: x ? '' : 'no', style: { '--i': String(i) } }, h('div.rc-d', null, h('i'), x ? pic(c, x, 180, 90, { gold: !!s.dex[x.id]!.gold }) : icon('fish')), h('figcaption', null, h('small', null, label), h('b.tt', null, x ? x.name : t('Still empty')), x && h('strong.tt.n', null, big), h('span', null, x ? note : t('Catch something and we will hang it here.'))));
  function wall(): Kid {
    const by = (f: (x: Species) => number, l = caught) => l.slice().sort((a, b) => f(b) - f(a))[0], best = (x: Species) => s.dex[x.id]!.best, long = by(best), often = by((x) => s.dex[x.id]!.n), rel = by((x) => best(x) / x.len[1]), foe = by((x) => s.dex[x.id]!.lost!, SPECIES.filter((x) => s.dex[x.id]?.lost)), fast = Object.entries(R).filter(([k]) => k.startsWith('fast:')).map(([k, v]) => [+k.slice(5), v] as const).sort((a, b) => b[0] - a[0]).slice(0, 3);
    return [h('div.rc-w', null, gold(t('Longest'), long, long ? lenText(best(long)) : '', t('Measured twice. Then against the boat.'), 0), gold(t('Most caught'), often, often ? times(s.dex[often.id]!.n) : '', t('It knows the bottom of your boat by now.'), 1), gold(t('Most over the top'), rel, rel ? pctText(best(rel) / rel.len[1]) : '', t('Of how big this fish is supposed to get.'), 2), gold(t('Owes you the most'), foe, foe ? times(s.dex[foe.id]!.lost!) : '', t('Times it got away. Or you owe it. Depends who you ask.'), 3)),
      h('div.rc-n', null, h('section', null, h('h4.tt', null, t('Rod work')), leader(t('Longest Chain'), num(R.chain ?? 0)), leader(t('Longest streak'), num(R.combo ?? 0)), leader(t('Heaviest catch'), R.mass ? massText(R.mass) : t('None yet')), leader(t('Best with zero misses'), R.nohurt ? tierText(R.nohurt) : t('None yet')), fast.map(([k, v]) => leader(T`Fastest ${tierText(k)} fish`, spanText(v)))),
        h('section', null, h('h4.tt', null, t('On the water')), leader(t('Casts'), num(C.casts ?? 0)), leader(t('Landed'), num(C.landed ?? 0)), leader(t('Lines snapped'), num(C.snapped ?? 0)), leader(t('BREAKs'), num(C.breaks ?? 0)), leader(t('Full combos answered'), num(C.strings ?? 0)), leader(t('CALLED IT!'), num(C.earlies ?? 0))),
        h('section', null, h('h4.tt', null, t('The money')), leader(t('Fish sold'), num(C.sold ?? 0)), leader(t('Fish let go'), num(C.freed ?? 0)), leader(t('Best sale'), h('span', null, gl('clam'), num(R.bestsale ?? 0))), leader(t('Gigs finished'), num(C.contracts ?? 0)), leader(t('Days out'), num(s.day)), leader(t('Time on the water'), spanText(s.playtime))))];
  }
  function awards(): Kid {
    const got = new Set(s.ach ?? []), all = ACHIEVEMENTS.filter((a) => !a.after || s.flags[a.after] || got.has(a.id)), list = all.filter((a) => show === 'all' || got.has(a.id) === (show === 'got'));
    return [h('header.rc-h', null, h('h3.tt', null, T`${got.size} of ${all.length} Awards`), filter<typeof show>([['all', t('All|~filter')], ['got', t('Got it|~filter')], ['no', t('Not yet|~filter')]], show, (v) => { show = v; put('ach'); })),
      h('div.rc-a', null, list.map((a) => { const ok = got.has(a.id), hid = !ok && a.hide; return h('div', { class: ok ? 'on' : '' }, h('i'), h('div', null, h('b.tt', null, hid ? t('???|~hidden award') : a.name), h('p', null, hid ? t('You will know it when you do it.') : a.desc)), !!a.pearl && h('small', null, gl('pearl'), String(a.pearl))); }))];
  }
  /** 从小到大排在同一条海平线上，拉远一点，小的就缩到角落里去 */
  function sizes(): Kid {
    type It = { len: number; name: string; el: () => Element; known: boolean }; const sh = SHIPS[s.ship];
    const me: It = { len: 0.55, name: t('You|~speaker'), known: true, el: () => svg('<svg viewBox="0 0 26 74"><path d="M3 12C3 2 23 2 23 12" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="13" cy="12" r="7"/><path d="M0 9h6v9H0zM20 9h6v9h-6z"/><path d="M4 21h18l3 25h-5v28h-6V52h-2v22H6V46H1z"/></svg>') }, ship: It = { len: sh.len, name: T`${sh.name}, ${lenText(sh.len)}`, known: true, el: () => svg(`<svg viewBox="-3 -90 110 100">${shipShape(s.ship, PAINT_MAP.get(s.paint ?? 'plain') ?? PAINTS[0]!)}</svg>`) };
    const oct = new Map<number, It>(); for (const x of SPECIES) { const e = s.dex[x.id], len = e?.n ? e.best : x.len[1], k = Math.round(Math.log2(len) * 1.05), it: It = { len, name: e?.n ? T`${x.name}, ${lenText(len)}` : '? ? ?', known: !!e?.n, el: () => pic(c, x, 220, 110, { known: !!e?.n, gold: !!e?.gold }) }, o = oct.get(k); if (!o || (!o.known && it.known) || (o.known === it.known && it.len > o.len)) oct.set(k, it); }
    const all = [me, ship, ...oct.values()].sort((a, b) => a.len - b.len); let x = 0; const at = all.map((o) => { const p = x + o.len * 0.12; x = p + o.len * 1.08; return p; }), max = Math.log10(x * 1.02), min = Math.log10(1.1), els = all.map((o) => h('div', { class: o.known ? '' : 'unk' }, h('span', null, o.el()), h('small', null, o.name))), box = h('div.rc-s', null, els, h('i')), rule = h('p');
    const tws = new Map<Element, number>(), place = (z: number) => {
      const v = box.closest<HTMLElement>('.v-size'), hz = box.lastElementChild as HTMLElement; if (v && hz.offsetTop) v.style.setProperty('--hz', `${box.offsetTop - (box.offsetParent === v ? 0 : v.offsetTop) + hz.offsetTop + hz.offsetHeight}px`); /* 水面跟着那条线走：手机上线比屏高的三分之二高得多，名字会落在浅天色上看不清 */ const W = box.clientWidth || 900, ends = [-9, -9, -9], wide = 10 ** z, px = W / wide;
      all.forEach((o, i) => { const e = els[i]!, w = o.len * px, l = at[i]! * px, vis = w > 5 && l < W; e.style.display = vis ? '' : 'none'; if (!vis) return; e.style.transform = `translateX(${l.toFixed(1)}px)`; e.style.width = `${w.toFixed(1)}px`; const sm = e.querySelector<HTMLElement>('small'), tw = tws.get(e) || (sm?.offsetWidth ?? 0); /* 字有多宽真去量：中文、长译文都不是每字 9 点 */ if (tw) tws.set(e, tw); const half = ((tw || o.name.length * 9) + 10) / 2, mid = l + w / 2, dx = Math.max(0, half + 6 - mid) + Math.min(0, W - 6 - half - mid), lv = w < 26 ? -1 : ends.findIndex((v) => mid + dx - half > v); e.classList.toggle('t', lv < 0); if (lv >= 0) { ends[lv] = mid + dx + half; e.style.setProperty('--lv', String(lv)); e.style.setProperty('--dx', `${dx.toFixed(0)}px`); } const pc = e.querySelector<HTMLElement>('.fishpic'); if (pc) { pc.style.width = `${w}px`; pc.style.height = `${w / 2}px`; } }); rule.textContent = T`This screen is ${lenText(wide)} wide`;
    };
    const z0 = Math.min(max, Math.log10(sh.len * 3.4)); requestAnimationFrame(() => place(z0)); return [box, h('div.rc-z', null, h('p', null, t('Everyone at real size. Pull back until you and the boat are two dots.')), h('div', null, icon('plus'), slider(z0, place, { min, max, step: 0.01, label: t('Pull back'), text: () => '' }), icon('minus')), rule)];
  }
  const put = (id: string) => { cur = id; c.body.replaceChildren(h('div.rc.scroll', { class: 'v-' + id }, id === 'rec' ? wall() : id === 'ach' ? awards() : sizes())); refocus(c); };
  c.tabs([{ id: 'rec', name: t('Gold discs') }, { id: 'ach', name: t('Awards') }, { id: 'size', name: t('Sizes') }], put, typeof c.arg === 'string' ? c.arg : 'rec'); return { size: 'free', veil: 1, refresh: () => put(cur) };
});
