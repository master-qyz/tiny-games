// 天涯远航：渡口开局、一趟之中的各屏、归航结算、天涯令换物。
//
// 面板 → 主循环的动作：
//   expedition:fight   面板已收起，请调 expeditionOf(progress).fightSetup() 开打；打完 afterFight(result) 再 ui.open('expedition')
//   expedition:home    这一趟结束了（或玩家在结算页点了回渡口），把船放回归岛
// 中途点「返回」只是合上海图，这一趟留在存档里，下回打开接着走。
import type { SchoolId } from '../../core/types';
import { SCHOOLS } from '../../core/types';
import { EXP_RODS, spName } from '../../data/boons';
import { REGIONS } from '../../data/regions';
import { registry } from '../../sim/build';
import { TIERS, TIER_MAX, buyToken, closeExpedition, expeditionOf, firstSteps, layerName, rodsOpen, schoolsAllowed, settle, startExpedition, tierOpen, tierToken, tokenGoods, type Run } from '../../sim/expedition';
import { cn, h, num } from '../dom';
import { btn, chip, meter, stepper } from '../dom-kit';
import { registerPanel } from '../dom-panel';
import { icon } from '../icons';
import { type View, deckInfo, deckList, eventView, pickView, restView, shopView, wash } from './expedition-cards';
import { KIND, castOff, fightView, mapView } from './expedition-map';
import { type Kid, act, pic, refocus, schoolInk } from './shared';
import './expedition.css';

/** 八派一句话：这一派出远门靠什么 */
const LINE: Record<SchoolId, string> = { bengshan: '越红越狠，拿弦换伤', liushui: '它冲你放，放出去的都算账', jinglei: '一顿接一顿，攒满就劈', shuangtian: '慢，冷，越拖越稳', bailin: '带着一船鱼去钓鱼', chengfeng: '跟着跑，跑得比它久', tiangong: '机关先下水，人后下手', zhiyin: '五声凑成曲，曲子替你打' };

registerPanel('expedition', (c) => {
  const P = c.progress, ui: View['ui'] = { sel: '', mode: '' }; let tab = 'go', school = (P.s.presets[P.s.preset] ? lead(P.s.presets[P.s.preset]!.nodes) : null) ?? 'bengshan', second: SchoolId | null = null, tier = tierOpen(P), rod = 'qingzhu', said = '';
  function lead(nodes: Record<string, number>): SchoolId | null { const n: Partial<Record<SchoolId, number>> = {}; for (const [k, v] of Object.entries(nodes)) { const s = (registry.actives.get(k) ?? registry.passives.get(k))?.school, x = (Array.isArray(s) ? s[0] : s) as SchoolId | undefined; if (x) n[x] = (n[x] ?? 0) + v; } return (Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] as SchoolId) ?? null; }
  const run = () => expeditionOf(P);
  const draw = () => {
    const r = run(), top = Array.from(c.body.querySelectorAll('.scroll')).map((e) => e.scrollTop), same = c.body.dataset.s === (r?.s.phase ?? tab); c.body.dataset.s = r?.s.phase ?? tab; c.root.classList.add('xp'); c.root.classList.toggle('xp-run', !!r && r.s.phase !== 'over');
    if (!r) harbor(); else { const v: View = { c, r, draw, ui }; c.title(r.s.phase === 'over' ? (r.s.over!.win ? '天涯到了' : r.s.over!.why === 'quit' ? '半路归航' : '弦断归航') : '天涯远航', `${registry.schools.get(r.s.school)!.name} · 天阶${cn(r.s.tier)} · ${layerName(r.s.layer)}，${REGIONS[r.s.regions[r.s.layer]!].name}`); if (c.root.querySelector('.p-tab')) c.tabs([], () => {});
      const s = r.s; if (s.phase === 'over') settle(P); c.body.replaceChildren(...([{ map: mapView, fight: fightView, pick: pickView, shop: shopView, event: eventView, rest: restView, over: overView }[s.phase](v)] as HTMLElement[])); foot(v); }
    if (same) c.body.querySelectorAll('.scroll').forEach((e, i) => { e.scrollTop = top[i] ?? 0; }); else c.body.scrollTop = 0; refocus(c);
  };

  // ───── 渡口 ─────
  function harbor() { const n = run(); if (n) return; c.title('渡口', `木牌上写着「天涯」，箭头朝前。手上 ${P.s.token} 枚天涯令`); if (!c.root.querySelector('.p-tab')) { c.tabs([{ id: 'go', name: '出发' }, { id: 'token', name: '天涯令' }], (id) => { tab = id; harborBody(); refocus(c); }, tab); return; } harborBody(); }
  function harborBody() { c.body.dataset.s = tab; c.body.replaceChildren(tab === 'token' ? goods() : setOut()); if (tab === 'token') { c.foot.replaceChildren(h('div.foot-l', null, icon('token'), h('b', null, `${P.s.token} 枚天涯令`), h('span.dim', null, said || '走得越远、天阶越高，得的越多。'))); return; }
    const e = P.s.expedition; c.foot.replaceChildren(h('div.foot-l.dim', null, e.runs ? `出海 ${e.runs} 趟，走到尽头 ${e.wins} 趟，最高天阶${e.best ? cn(e.best) : '还没有'}` : '头一回走。带一根竿，一派的功夫，别的路上捡。'), btn('解缆', () => { startExpedition(P, { school, ...(second ? { second } : {}), tier, rod }); ui.sel = ''; ui.mode = ''; c.audio.play('ui.ok'); draw(); }, { kind: 'main', id: 'start', icon: 'sail' })); }
  function setOut(): HTMLElement {
    const S = registry.schools.get(school)!, open = tierOpen(P), rods = new Set(rodsOpen(P)), two = schoolsAllowed(P) > 1;
    return h('div.xo-v', null, h('div.scroll', null, h('span.lab.t0', null, two ? '带哪一派，再点一派作第二派' : '带哪一派'), h('div.xs-g', null, SCHOOLS.map((id) => { const d = registry.schools.get(id)!; return h('button', { class: school === id ? 'on' : second === id ? 'on2' : '', style: { '--sc': schoolInk(id) }, 'data-f': id, 'data-first': school === id, onclick: () => { if (two && id !== school) second = second === id ? null : id; else if (!two) school = id; else { second = null; } draw(); } }, wash(id), h('b.brush', null, d.name), h('small', null, LINE[id]), icon(id)); })), two && h('div.btns', null, btn('换本派', () => { const i = SCHOOLS.indexOf(school); school = SCHOOLS[(i + 1) % 8]!; if (second === school) second = null; draw(); }, { kind: 'quiet', id: 'next' })),
      h('p.txt.xo-k', { style: { '--sc': schoolInk(school) } }, h('b', null, `${S.name}开手`), firstSteps(school).map((n) => (registry.actives.get(n) ?? registry.passives.get(n))!.name).join('、'), school === 'bailin' ? '，另带一条沙丁' : '')),
      h('div.scroll', null, h('span.lab.t0', null, '带哪根竿'), h('div.xo-r', null, EXP_RODS.map((x) => { const ok = rods.has(x.id); return h('button', { class: `${rod === x.id ? 'on' : ''} ${ok ? '' : 'no'}`, 'data-f': 'rod-' + x.id, onclick: () => { if (!ok) { c.toast('要用天涯令换', 'bad'); return; } rod = x.id; draw(); } }, h('b.brush', null, x.name), h('small', null, ok ? x.text : `${x.text}　${x.token} 枚天涯令`)); }))),
      h('div.scroll', null, h('span.lab.t0', null, '天阶'), h('div.xo-t', null, stepper(tier, (n) => { tier = n; draw(); }, { min: 1, max: open, id: 'tier' }), h('p', null, h('b.brush', null, `第${cn(tier)}阶`), h('small', null, `天涯令 ×${tierToken(tier).toFixed(2)}${open < TIER_MAX ? `，走通第${cn(open)}阶开下一阶` : ''}`))), h('ol.xo-l', null, TIERS.slice(0, tier).map((t, i) => h('li', { class: i === tier - 1 ? 'nx' : '' }, h('i', null, cn(i + 1)), h('p', null, h('b', null, t.name), t.text))).reverse(), tier < TIER_MAX && h('li.off', null, h('i', null, cn(tier + 1)), h('p', null, h('b', null, TIERS[tier]!.name), '还没走到这儿')))));
  }
  function goods(): HTMLElement {
    const G = tokenGoods(P), it = (x: { id: string; name: string; text: string; cost?: string; token: number; owned: boolean; sp?: string; ch?: string }, k: string, buy: () => boolean) => h('button', { class: `${x.owned ? 'own' : P.s.token < x.token ? 'no' : ''} g-${k}`, 'data-f': x.id, onclick: async () => { if (x.owned) return; if (P.s.token < x.token) { c.toast('天涯令不够', 'bad'); return; } if (!(await c.confirm({ title: `换「${x.name}」？`, text: `用去 ${x.token} 枚天涯令。`, ok: '换' }))) return; if (buy()) { said = `换到了「${x.name}」`; c.audio.play('ui.good'); } draw(); } }, x.sp ? pic(c, x.sp, 92, 54) : h('b.brush.gl', null, x.ch ?? x.name[0]), h('span', null, h('b', null, x.name), h('small', null, x.text, x.cost && h('em', null, x.cost))), h('i', null, x.owned ? icon('check') : [icon('token'), String(x.token)]));
    const sec = (title: string, note: string, kids: Kid[]) => kids.length > 0 && h('section.sec', null, h('h3', null, title, h('small', null, note)), h('div.xg-g', null, kids)), mine = (g: string, k: string) => G.filter((x) => x.group === g).map((x) => it(x, k, () => { const why = buyToken(P, x.id); if (why) c.toast(why, 'bad'); return !why; }));
    return h('div.scroll', null, sec('行竿', '渡口开局时可换', mine('行竿', 'r')), sec('入册的奇物', '换了以后，路上才遇得到', mine('奇物', 'q')), sec('海上的老相识', '换了以后，它的魄每一趟都在灵机池里', mine('魄', 'p')), sec('带回归岛的', '不在路上用，挂在自家墙上', P.tokenShop().map((x) => it({ id: x.id, name: x.name, text: x.desc, token: x.cost.token ?? 0, owned: !!x.owned }, 'r', () => !!c.run({ c: 'unlockToken', id: x.id })))));
  }

  // ───── 结算 ─────
  function overView(v: View): Kid {
    const s = v.r.s, o = s.over!, t = s.tally, st = (a: string, b: string) => h('div', null, h('b', null, b), h('small', null, a));
    return h('div.xz', { class: o.win ? 'win' : '' }, h('div.xz-l', null, wash(o.why), h('b.brush', null, o.win ? '到了' : o.why === 'quit' ? '归' : '断'), h('p', null, o.win ? '尽头什么也没有。你在什么也没有的地方坐了一会儿，把船头掉过来。' : o.why === 'quit' ? '前头还有路。它不着急，你也不着急。' : `弦断在${o.killer ? spName(o.killer) : '半路'}手里。水把船往回推，推得很轻。`), h('div.xz-t', null, icon('token'), h('strong', null, `+${o.token}`), h('small', null, '天涯令')), h('ul', null, o.lines.map((l) => h('li', null, l.name, h('i', null, `${l.n}`))), s.tier > 1 && h('li', null, `天阶${cn(s.tier)}`, h('i', null, `×${tierToken(s.tier).toFixed(2)}`)), !!s.mul && h('li', null, '渡口的新帆', h('i', null, `×${s.mul}`)))),
      h('div.scroll', null, h('div.xz-s', null, st('搏鱼', `${t.fights} 场`), st('用时', `${Math.max(1, Math.round(t.sec / 60))} 分`), st('完美', num(t.perfects)), st('失手', num(t.misses)), st('最长一链', `${t.chain} 环`), st('潮钱', num(t.coin))), h('span.lab', null, '航海日志'), h('ol.xz-g', null, s.log.map((l, i) => h('li', { class: `${l.kind} ${i && s.log[i - 1]!.layer !== l.layer ? 'br' : ''}` }, h('i.brush', null, KIND[l.kind].ch), h('span', null, l.text), h('small', null, [l.sec ? `${l.sec} 秒` : '', `弦韧 ${l.hp}`].filter(Boolean).join('，')))))),
      h('div.scroll', null, h('span.lab.t0', null, '一路捡的'), deckInfo(v), deckList(v)));
  }

  // ───── 底栏 ─────
  function foot(v: View) {
    const { r } = v, s = r.s, max = r.hpMax, f = s.hp / max; if (s.phase === 'over') { c.foot.replaceChildren(btn('回渡口', () => { closeExpedition(P); ui.sel = ''; tab = 'go'; tier = Math.min(tier, tierOpen(P)); act(c, 'expedition:home', true); draw(); }, { kind: 'main', id: 'home', first: true })); return; }
    const n = s.map.find((x) => x.id === ui.sel), can = !!n && r.choices().includes(n), R: Kid[] = [];
    if (s.phase === 'map') R.push(btn(can ? `去${KIND[n!.kind].name}` : '挑一站', () => { if (!can) return; r.choose(n!.id); ui.sel = ''; draw(); }, { kind: 'main', id: 'go', icon: 'sail', off: can ? null : '先在星图上挑一站' }));
    if (s.phase === 'fight') R.push(btn('下竿', () => castOff(v), { kind: 'main', id: 'cast', icon: 'hook', first: true }));
    if (s.phase === 'pick') R.push(s.rerolls > 0 && btn(`重掷（${s.rerolls}）`, () => { const w = r.reroll(); if (w) c.toast(w, 'bad'); c.audio.play('ui.card'); draw(); }, { kind: 'line', id: 'reroll', icon: 'rotate' }), btn('都不要', () => { r.skip(); draw(); }, { kind: 'quiet', id: 'skip', note: s.deck.some((d) => d.id === 'r:fangsheng') ? '记一笔' : '换 14 潮钱' }));
    if (s.phase === 'shop') R.push(ui.mode === 'swap' && btn('不换了', () => { ui.mode = ''; draw(); }, { kind: 'quiet', id: 'nosw' }), btn('离开海市', () => { ui.mode = ''; r.leave(); draw(); }, { kind: 'main', id: 'leave' })); if (s.phase === 'rest' && ui.mode === 'hone') R.push(btn('再想想', () => { ui.mode = ''; draw(); }, { kind: 'quiet', id: 'nohone' }));
    c.foot.replaceChildren(h('div.foot-l.xp-f', null, h('div.xp-hp', { class: f < 0.35 ? 'low' : '' }, meter('弦韧', s.hp, max, { right: `${Math.round(s.hp)} / ${Math.round(max)}`, col: f < 0.35 ? 'var(--cin)' : 'var(--sea)' })), h('span.xm', { title: '潮钱，只在这一趟里用' }, icon('coin'), num(s.coin), h('small', null, '潮钱')), s.hum > 0 && chip('下次三选一更好'), btn('归航', async () => { if (await c.confirm({ title: '就到这儿？', text: '这一趟到此为止，按走过的路结算天涯令。', ok: '归航', danger: true })) { r.end(); ui.sel = ''; draw(); } }, { kind: 'quiet', id: 'quit' })), ...(R as HTMLElement[]).filter(Boolean));
  }
  draw(); return { size: 'full', refresh: draw, key: (k) => { if (k === 'KeyR' && run()?.s.phase === 'pick' && run()!.s.rerolls > 0) { run()!.reroll(); draw(); return true; } } };
});
export type { Run };
