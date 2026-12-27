// Freestyle：码头上的船票（选 Style、竿、Encore）→ 一趟之中的各屏 → 巡演回放 → 用 Stamps 换东西。
//
// 面板 → 主循环的动作：
//   expedition:fight   面板已收起，请调 expeditionOf(progress).fightSetup() 开打；打完 afterFight(result) 再 ui.open('expedition')
//   expedition:home    这一趟结束了（或玩家在结算页点了回码头），把船放回家岛
// 中途点「返回」只是合上海图，这一趟留在存档里，下回打开接着走。
import type { SchoolId } from '../../core/types';
import { SCHOOLS } from '../../core/types';
import { EXP_RODS, spName } from '../../data/boons';
import { REGIONS } from '../../data/regions';
import { registry } from '../../sim/build';
import type { GearDef } from '../../sim/build/api';
import { ECON, TIERS, TIER_MAX, buyToken, closeExpedition, expeditionOf, firstSteps, layerName, rodsOpen, schoolsAllowed, settle, startExpedition, tierOpen, tierToken, tokenGoods, type Run } from '../../sim/expedition';
import { P as plural, T, t } from '../../i18n';
import { h, num, svg } from '../dom';
import { btn, chip, meter, rich, stepper } from '../dom-kit';
import { registerPanel } from '../dom-panel';
import { icon } from '../icons';
import { type View, deckInfo, deckList, eventView, loopArt, pickView, restView, shopView, tickets } from './expedition-cards';
import { KIND, castOff, fightView, mapView } from './expedition-map';
import { partSvg } from './gear-art';
import { type Kid, act, pic, real, refocus, schoolInk } from './shared';
import './expedition.css';

/** 八派一句话：带它出远门靠什么 */
const LINE: Record<SchoolId, string> = { heavy: t('Pull in the Red. The Line pays, the fish pays more.'), flow: t('Give when it runs. Every inch comes back as damage.'), volt: t('Strike, strike, strike. Then lightning.'), frost: t('Slow it down. Cool it off. No rush.'), crew: t('Bring fish to catch fish.'), drift: t('Follow it. Outlast it. Let the boat do the work.'), rig: t('Set the gadgets first. Then sit back.'), remix: t('Play five moves in a row. The Riff fights for you.') };
const hash = (s: string) => { let k = 7; for (const ch of s) k = (Math.imul(k, 31) + ch.charCodeAt(0)) >>> 0; return k; };
/** 票根上的条码其实是一段波形 */
const code = (key: string) => { let k = hash(key), d = ''; for (let i = 0; i < 64; i++) { k = (Math.imul(k, 1103515245) + 12345) >>> 0; const e = 5 + ((k >> 16) % 24) * (0.4 + 0.6 * Math.abs(Math.sin(i * 0.19))); d += `M${4 + i * 6} ${(32 - e).toFixed(1)}V${(32 + e).toFixed(1)}`; } return svg(`<svg viewBox="0 0 388 64" class="tx-w" preserveAspectRatio="none" aria-hidden="true"><path d="${d}"/></svg>`); };

/** 票面上的渡船，只用墨和票色印两遍 */
const ferry = () => svg('<svg viewBox="0 0 520 150" preserveAspectRatio="xMidYMax meet" aria-hidden="true"><g fill="var(--ink)"><circle cx="420" cy="58" r="34" opacity=".16"/><path d="M120 88H392Q380 124 346 128H166Q132 124 120 88Z"/><path d="M160 56H352V84H160Z"/><path d="M196 30H310V52H196Z"/><path d="M274 2H300V28H274Z"/><path d="M304 6q18 -12 34 0t34 0" fill="none" stroke="var(--ink)" stroke-width="5" stroke-linecap="round" opacity=".5"/></g><g fill="var(--sc)"><path d="M274 9H300V15H274ZM124 98H389L387 104H127Z"/>' + [176, 206, 236, 266, 296, 326].map((x) => `<rect x="${x}" y="63" width="16" height="13" rx="2"/>`).join('') + '</g><path d="M0 132q16 -10 32 0t32 0 32 0 32 0 32 0 32 0 32 0 32 0 32 0 32 0 32 0 32 0 32 0 32 0 32 0 32 0 32 0M60 146q16 -8 32 0t32 0 32 0 32 0 32 0 32 0 32 0 32 0 32 0 32 0 32 0 32 0" fill="none" stroke="var(--ink)" stroke-width="4" stroke-linecap="round"/></svg>');
registerPanel('expedition', (c) => {
  const P = c.progress, ui: View['ui'] = { sel: '', mode: '' }; let tab = 'go', tabbed = false, school = lead(P.s.presets[P.s.preset]?.nodes ?? {}) ?? 'heavy', second: SchoolId | null = null, tier = tierOpen(P), rod = EXP_RODS[0]!.id;
  function lead(nodes: Record<string, number>): SchoolId | null { const n: Partial<Record<SchoolId, number>> = {}; for (const [k, v] of Object.entries(nodes)) { const s = (registry.actives.get(k) ?? registry.passives.get(k))?.school, x = (Array.isArray(s) ? s[0] : s) as SchoolId | undefined; if (x) n[x] = (n[x] ?? 0) + v; } return (Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] as SchoolId) ?? null; }
  const run = () => expeditionOf(P);
  const draw = () => {
    const r = run(), at = r?.s.phase ?? tab, q = () => Array.from(c.body.querySelectorAll<HTMLElement>('.scroll')), top = q().map((e) => e.scrollTop), same = c.body.dataset.s === at; c.body.dataset.s = at;
    if (!r) { pier(); return; } const v: View = { c, r, draw, ui }, s = r.s; if (tabbed) { c.tabs([], () => {}); tabbed = false; }
    if (s.phase === 'shop') c.title(t('The Afterparty'), t('A night market in the fog')); else c.title(t('Freestyle'), s.phase === 'over' ? t('That was your run') : T`${layerName(s.layer)}: ${REGIONS[s.regions[s.layer]!].name}`);
    if (s.phase === 'over') settle(P); c.body.replaceChildren(({ map: mapView, fight: fightView, pick: pickView, shop: shopView, event: eventView, rest: restView, over: overView }[s.phase](v)) as HTMLElement); foot(v);
    if (same) q().forEach((e, i) => { e.scrollTop = top[i] ?? 0; }); refocus(c);
  };

  // ───── 码头：一张船票 ─────
  function pier() { c.title(t('Freestyle'), t('Endless run. No two are the same')); if (!tabbed) { tabbed = true; c.tabs([{ id: 'go', name: t('Ticket|~boat') }, { id: 'token', name: t('Stamps') }], (id) => { tab = id; board(); }, tab); return; } board(); }
  function board() {
    const old = c.body.querySelector('.sm-v')?.scrollTop ?? 0; c.body.dataset.s = tab; c.body.replaceChildren(tab === 'token' ? goods() : ticket()); const e = c.body.querySelector('.sm-v'); if (e) e.scrollTop = old; const X = P.s.expedition, have = h('span.sm-n.n', { title: t('Stamps') }, icon('sticker'), num(P.s.token));
    c.foot.replaceChildren(...real(h('p.foot-l.xp-r', null, have, h('span', null, tab === 'token' ? t('Go farther on a higher Encore to earn more Stamps.') : X.runs ? T`${plural(X.runs, '{0} run', '{0} runs')}. Finished: ${X.wins}. Best Encore: ${X.best || 1}.` : t('Bring one rod and one Style. Find the rest on the way.'))), tab !== 'token' && btn(t('Set sail'), () => { startExpedition(P, { school, ...(second ? { second } : {}), tier, rod }); ui.sel = ui.mode = ''; c.audio.play('ui.ok'); c.string.pluck(0.8, 1.8); draw(); }, { kind: 'main', id: 'start', icon: 'ferry' }))); refocus(c);
  }
  function ticket(): HTMLElement {
    const S = registry.schools.get(school)!, open = tierOpen(P), own = new Set(rodsOpen(P)), two = schoolsAllowed(P) > 1, R = EXP_RODS.find((x) => x.id === rod)!;
    const choose = (id: SchoolId) => { if (two && id !== school) second = second === id ? null : id; else if (two) { if (second) { school = second; second = null; } } else school = id; c.string.pluck((SCHOOLS.indexOf(id) + 0.5) / 8, 1); draw(); };
    return h('div.tx-v', null, h('div.tx', { style: { '--sc': schoolInk(school) } },
      h('div.tx-s', null, h('span.lb', null, two ? t('Pick a Style, then a second one') : t('Pick a Style')), h('div', null, SCHOOLS.map((id) => h('button', { class: school === id ? 'on' : second === id ? 'on two' : '', 'data-f': id, 'data-first': school === id, onclick: () => choose(id) }, icon(id), h('b.tt', null, registry.schools.get(id)!.name))))),
      h('div.tx-m', null, h('span.lb', null, t('Backbeat to')), h('b.hero', { style: { '--n': String(t('ANYWHERE').length) } }, t('ANYWHERE')), h('h3.tt', null, second ? `${S.name} + ${registry.schools.get(second)!.name}` : S.name), h('p', null, LINE[school]), h('p.tx-f', null, h('b', null, t('You start with')), firstSteps(school).map((n) => h('span', null, (registry.actives.get(n) ?? registry.passives.get(n))!.name))), h('div.tx-p', null, ferry()), h('div.tx-c', null, code(school + rod + tier + (second ?? '')), h('small.lb', null, t('Leaves whenever. No refunds.')))),
      h('div.tx-r.scroll', null, h('div', null, h('span.lb', null, t('Rod|~gear')), h('div.tx-o', null, EXP_RODS.map((x) => { const ok = own.has(x.id); return h('button', { class: `${rod === x.id ? 'on' : ''} ${ok ? '' : 'no'}`, 'data-f': 'rod-' + x.id, onclick: () => { if (!ok) { c.toast(T`Costs ${plural(x.token, '{0} Stamp', '{0} Stamps')}. See the Stamps tab.`, 'bad'); return; } rod = x.id; draw(); } }, h('b', null, x.name), !ok && h('small.n', null, icon('lock'), String(x.token))); })), h('p', null, rich(R.text))),
        h('div', null, h('span.lb', null, t('Encore'), h('small', null, t('Difficulty'))), h('div.tx-e', null, stepper(tier, (n) => { tier = n; draw(); }, { min: 1, max: open, id: 'tier' }), h('span', null, T`Stamps ×${tierToken(tier).toFixed(2)}`)), h('ol', null, TIERS.slice(0, tier).map((x, i) => h('li', null, h('i.n', null, String(i + 1)), h('p', null, h('b', null, x.name), ' ', rich(x.text)))).reverse(), tier === open && open < TIER_MAX && h('li.off', null, h('i.n', null, String(tier + 1)), h('p', null, t('Finish a run on this one to open the next.'))))))));
  }

  // ───── Stamps：一版邮票，买下的撕走 ─────
  function goods(): HTMLElement {
    type G = { id: string; name: string; text: string; cost?: string; token: number; owned: boolean; sp?: string; look?: string; ch?: string };
    const stamp = (x: G, k: 'rod' | 'record' | 'sample' | 'home', buy: () => boolean) => h('button.sm', { class: `g-${k} ${x.owned ? 'own' : P.s.token < x.token ? 'no' : ''}`, 'data-f': x.id, onclick: async () => { if (x.owned) return; if (P.s.token < x.token) { c.toast(t('Not enough Stamps'), 'bad'); return; } if (!(await c.confirm({ title: T`Get ${x.name}?`, text: plural(x.token, 'It costs {0} Stamp.', 'It costs {0} Stamps.'), ok: t('Get it') }))) return; if (buy()) { c.toast(T`${x.name} is yours`, 'good'); c.audio.play('ui.good'); c.string.pluck(0.5, 1.6); } draw(); } },
      h('span.sm-a', null, h('span.sm-i', null, k === 'record' ? loopArt(c, { id: x.id, kind: 'relic', ch: x.ch ?? '' }, 110) : x.sp ? pic(c, x.sp, 128, 64) : k === 'rod' ? partSvg({ id: x.id, slot: 'rod', look: x.look } as GearDef) : icon('home')), h('i.n', null, x.owned ? icon('check') : String(x.token))), h('b', null, x.name), h('small', null, rich(x.text), x.cost && h('em', null, ' ', rich(x.cost))));
    const sec = (title: string, note: string, kids: Kid[]) => kids.length > 0 && h('section', null, h('h3', null, h('b.tt', null, title), h('span', null, note)), h('div', null, kids)), of = (g: 'rod' | 'record' | 'sample') => tokenGoods(P).filter((x) => x.group === g).map((x) => stamp(x, g, () => { const why = buyToken(P, x.id); if (why) c.toast(why, 'bad'); return !why; }));
    return h('div.sm-v.scroll', null, sec(t('Rods'), t('Pick one of these on your ticket'), of('rod')), sec(t('Gold Records'), t('From now on you can find them on a run'), of('record')), sec(t('Samples'), t('These join the mix on every run'), of('sample')), sec(t('For home'), t('Not for a run. For your own wall.'), P.tokenShop().map((x) => stamp({ id: x.id, name: x.name, text: x.desc, token: x.cost.token ?? 0, owned: !!x.owned }, 'home', () => !!c.run({ c: 'unlockToken', id: x.id })))));
  }

  // ───── 结算：整趟的 Line 画成一条波形 ─────
  function overView(v: View): Kid {
    const s = v.r.s, o = s.over!, q = s.tally, L = s.log, n = Math.max(1, L.length), X = (i: number) => 3 + (i / Math.max(1, n - 1)) * 94, top = Math.max(1, ...L.map((l) => l.hp ?? 0)), Y = (hp: number) => 84 - (Math.max(0, hp) / top) * 66; let d = '', px = 0, py = Y(top);
    L.forEach((l, i) => { const x = X(i) * 10, y = Y(l.hp ?? top); d += d ? `C${(px + (x - px) / 2).toFixed(0)} ${py.toFixed(1)} ${(px + (x - px) / 2).toFixed(0)} ${y.toFixed(1)} ${x.toFixed(0)} ${y.toFixed(1)}` : `M0 ${y.toFixed(1)}L${x.toFixed(0)} ${y.toFixed(1)}`; px = x; py = y; }); if (o.why === 'snapped') d += `L${Math.min(1000, px + 10)} 96`; else d += 'H1000';
    const st = (a: string, b: string) => h('div', null, h('b.n', null, b), h('small', null, a)), big = o.win ? /* tl: 演出票全部卖光，表示大获成功 */ t('SOLD OUT|~result') : o.why === 'quit' ? t('HOME|~result') : t('SNAPPED|~result');
    return h('div.fz', { class: `${o.win ? 'win' : o.why}` }, h('div.fz-h', null, h('div', null, h('b.hero', null, big), h('p', null, o.win ? t('You reached the end of the line. It was quiet there. You sat for a while, then turned the boat around.') : o.why === 'quit' ? t('There is more road out there. It can wait. So can you.') : o.killer ? T`${spName(o.killer)} took this round. The tide walks you home.` : t('The Line gave out halfway. The tide walks you home.'))),
      h('div.fz-t', null, h('strong.hero', null, `+${num(o.token)}`), h('span.lb', null, t('Stamps')), h('ul', null, o.lines.map((l) => h('li', null, l.name, h('i.n', null, String(l.n)))), s.tier > 1 && h('li', null, T`Encore ${s.tier}`, h('i.n', null, `×${tierToken(s.tier).toFixed(2)}`)), !!s.mul && h('li', null, t('Tour Pier'), h('i.n', null, `×${s.mul}`))))),
      h('div.fz-w', { class: n > 14 ? 'many' : '' }, svg(`<svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><path d="${d}"/></svg>`), L.map((l, i) => h('i', { class: `k-${l.kind} ${i % 2 ? 'dn' : ''}`, style: { left: `${X(i)}%`, top: `${Y(l.hp ?? top)}%` }, title: l.text }, l.kind === 'fish' ? null : icon(KIND[l.kind].icon)))),
      h('div.fz-s', null, st(t('Fish fought'), num(q.fights)), st(t('Time'), T`${Math.max(1, Math.round(q.sec / 60))} min`), st(t('PERFECT|~count'), num(q.perfects)), st(t('Misses'), num(q.misses)), st(t('Longest Chain'), num(q.chain)), st(t('Tickets'), num(q.coin))), h('div.fz-d', null, deckInfo(v), deckList(v)));
  }

  // ───── 底栏 ─────
  function foot(v: View) {
    const { r } = v, s = r.s, max = r.hpMax, f = s.hp / max, R: (HTMLElement | false | null)[] = [];
    if (s.phase === 'over') { c.foot.replaceChildren(btn(t('Back to the pier'), () => { closeExpedition(P); ui.sel = ''; tab = 'go'; tier = Math.min(tier, tierOpen(P)); act(c, 'expedition:home', true); draw(); }, { kind: 'main', id: 'home', first: true })); return; }
    const n = s.map.find((x) => x.id === ui.sel), can = !!n && r.choices().includes(n);
    if (s.phase === 'map') R.push(btn(can ? KIND[n!.kind].go : t('Pick a stop'), () => { if (!can) return; r.choose(n!.id); ui.sel = ''; c.string.pluck(0.7, 1.4); draw(); }, { kind: 'main', id: 'go', icon: 'sail', off: can ? null : t('Tap one of the bright stops first') }));
    if (s.phase === 'fight') R.push(btn(t('Cast in'), () => castOff(v), { kind: 'main', id: 'cast', icon: 'hook', first: true }));
    if (s.phase === 'pick') R.push(btn(t('Skip'), () => { r.skip(); draw(); }, { kind: 'quiet', id: 'skip', note: s.deck.some((d) => d.id === 'r:fangsheng') ? t('It gets counted') : T`+${ECON.skip} tickets` }), s.rerolls > 0 && btn(t('Reroll'), () => { const w = r.reroll(); if (w) c.toast(w, 'bad'); c.audio.play('ui.card'); draw(); }, { id: 'reroll', icon: 'rotate', note: T`${s.rerolls} left` }));
    if (s.phase === 'shop') R.push(ui.mode === 'swap' ? btn(t('Never mind'), () => { ui.mode = ''; draw(); }, { id: 'nosw' }) : btn(t('Leave the party'), () => { ui.mode = ''; r.leave(); draw(); }, { kind: 'main', id: 'leave' })); if (s.phase === 'rest' && ui.mode === 'hone') R.push(btn(t('Never mind'), () => { ui.mode = ''; draw(); }, { id: 'nohone' }));
    c.foot.replaceChildren(...real(h('div.foot-l.xp-f', null, h('div.xp-hp', { class: f < 0.35 ? 'low' : '' }, meter([icon('line'), t('Line|~hp')], s.hp, max, { right: `${Math.round(s.hp)} / ${Math.round(max)}`, col: f < 0.35 ? 'var(--coral)' : 'var(--aqua)' })), tickets(s.coin), s.hum > 0 && chip(t('Next pick is better')), s.phase === 'map' && btn(t('End the run'), async () => { if (await c.confirm({ title: t('Stop here?'), text: t('You keep the Stamps for the road so far.'), ok: t('End the run'), danger: true })) { r.end(); ui.sel = ''; draw(); } }, { kind: 'quiet', id: 'quit' })), ...R));
  }
  draw(); return { size: 'free', veil: 0, refresh: draw, key: (k) => { if (k === 'KeyR' && run()?.s.phase === 'pick' && run()!.s.rerolls > 0) { run()!.reroll(); draw(); return true; } if ((k === 'Escape' || k === 'Backspace') && ui.mode) { ui.mode = ''; draw(); return true; } } };
});
export type { Run };
