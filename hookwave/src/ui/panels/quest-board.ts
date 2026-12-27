// Gigs：码头边一根灯柱，柱上柱下糊满撕条小广告。谁要什么鱼、几条、什么条件，全写在签条上；撕一条就算揽下。
// Quests 面板里的 Gigs 页也用这里的传单（mine 只看已经揽下的）。
import type { Contract } from '../../sim/progress/api';
import { TECH_INFO } from '../../core/types';
import { CONTRACT_MAX, contractNeed } from '../../sim/progress';
import { gigText } from '../../sim/progress/board';
import { CLANS } from '../../data/clans';
import { SPECIES_MAP, speciesIn } from '../../data/species';
import { hash } from '../../core/rng';
import { P as plural, T, t } from '../../i18n';
import { h, num, svg } from '../dom';
import { blank, btn, rich } from '../dom-kit';
import { registerPanel } from '../dom-panel';
import { icon, techIcon } from '../icons';
import type { PanelCtx } from '../api';
import { type Kid, face, npcName, pic, regionName, refocus } from './shared';
import { conds, rewardChips, times } from './quest';
import './quest-board.css';

/** 纸色轮着来，同一张条子永远同一色 */
const PAPER = ['--sun', '--foam', '--s-drift', '--aqua', '--s-frost', '--volt', '--s-heavy'];
/** 底边的撕条：揽下的那张少一根 */
const strips = (text: () => Kid, torn: number) => h('div.gg-st', { 'aria-hidden': true }, Array.from({ length: 8 }, (_, i) => h('i', { class: i === torn ? 'off' : '' }, i === torn ? null : h('span', null, text()))));

function flyer(c: PanelCtx, b: Contract, C: string, draw: () => void) {
  const P = c.progress, w = b.want, n = contractNeed(w), done = b.taken && b.prog >= n, left = b.expire - P.s.day, sp = w.sp ? SPECIES_MAP.get(w.sp) : undefined, clan = w.clan ? CLANS[w.clan as keyof typeof CLANS] : undefined, tech = w.n > 0 ? undefined : w.tech, hs = hash(b.id + b.giver), off = P.can({ c: b.taken ? 'turnin' : 'accept', id: b.id });
  // 只写族类的，拿本海里一条同族的鱼做个剪影，一眼知道是哪一路
  const kin = sp ?? speciesIn(b.region).find((x) => (clan ? x.clan === clan.id : x.tier >= (w.tierMin ?? 1))), name = sp?.name ?? clan?.name ?? (tech ? TECH_INFO[tech].name : t('Any fish')), met = !sp || !!P.s.dex[sp.id]?.seen;
  const tags = [...(w.tech && w.n > 0 ? [plural(w.techN ?? 1, 'Use {1} at least once', 'Use {1} {0} times', TECH_INFO[w.tech].name)] : []), ...conds(w)];
  const take = () => { if (c.run({ c: 'accept', id: b.id })) { c.string.pluck(0.4, 1.4); draw(); } }, tear = async () => { if (await c.confirm({ title: t('Tear it up?'), text: t('The flyer is gone for good, and they will remember for a couple of days.'), ok: t('Tear it up'), danger: true }) && c.run({ c: 'drop', id: b.id })) draw(); }, pay = () => { if (c.run({ c: 'turnin', id: b.id })) { c.audio.play('ui.coin'); c.string.pluck(0.7, 1.5); draw(); } };
  return h('article.gg.on-foam', { class: `${b.taken ? 'mine' : ''} ${done ? 'done' : ''}`, style: { '--gc': `var(${C})` } }, h('i.gg-pin'), h('div.gg-a', null, tech ? techIcon(tech) : kin && pic(c, kin, 230, 104, { known: !!sp && met }), h('b.tt.n', { 'aria-label': plural(n, '{0} needed', '{0} needed') }, times(n))), h('div.gg-b', null, h('h3.tt', null, name), h('p.gg-t', null, rich(gigText(b))), tags.length > 0 && h('div.gg-c', null, tags.map((x) => h('span', null, rich(x))))),
    h('div.gg-f', null, face(b.giver), h('p', null, h('b', null, npcName(b.giver)), h('small', null, regionName(b.region))), h('em', { class: left <= 0 ? 'last' : '' }, left <= 0 ? t('Last day') : plural(left, '{0} day left', '{0} days left'))),
    h('div.gg-p', null, h('div.ql-rr', null, rewardChips(b.reward as never)), b.taken && h('div.ql-n', null, h('span', null, h('i', { style: { width: `${Math.min(1, b.prog / n) * 100}%` } })), h('b.tt.n', null, `${num(Math.min(b.prog, n))}/${num(n)}`)), done ? btn(t('Get paid'), pay, { kind: 'main', id: 'b' + b.id, off }) : b.taken ? btn(t('Tear it up'), tear, { kind: 'quiet', id: 'b' + b.id }) : btn(t('Take the gig'), take, { id: 'b' + b.id, off })),
    strips(() => rich(b.reward.coin ? T`{clam} ${num(b.reward.coin)}` : t('Gigs')), b.taken ? hs % 6 + 1 : -1));
}
export function gigs(c: PanelCtx, mine: boolean, draw: () => void): HTMLElement {
  const B = c.progress.s.board.filter((b) => !mine || b.taken); if (!B.length) return blank(mine ? t('You are not on any gigs. Tear one off the lamp post in a harbor.') : t('Nothing up today. Look again tomorrow morning.'));
  let last = -1; const L = B.map((b) => { let k = hash('paper' + b.id) % PAPER.length; if (k === last) k = (k + 2) % PAPER.length; last = k; return flyer(c, b, PAPER[k]!, draw); });
  if (mine) return h('div.gg-g', null, h('div', null, L)); const half = Math.ceil(L.length / 2); return h('div.gg-g.two', null, h('div', null, L.slice(0, half)), h('div', null, L.slice(half)));
}
/** 灯柱：灯头、横臂、三道箍。只画中间这根，柱身拉伸 */
const post = () => h('div.gg-post', { 'aria-hidden': true }, svg('<svg viewBox="0 0 300 150" class="hd"><path class="gl" d="M150 58L-260 700H560Z"/><path class="p" d="M138 150V54h24v96z"/><path class="p" d="M96 26h108l18 34H78z"/><path class="b" d="M88 60h124l-10 12H98z"/><path class="p" d="M142 8h16v20h-16z"/></svg>'), h('i'), h('i.bd', { style: { top: '38%' } }), h('i.bd', { style: { top: '78%' } }));

registerPanel('board', (c) => {
  const P = c.progress; c.title(t('Gigs'), t('Small jobs for clams. Tear one off.'));
  const draw = () => {
    const q = c.body.querySelector('.scroll')?.scrollTop ?? 0, k = P.price('refreshBoard')?.coin ?? 0, n = P.s.board.filter((b) => b.taken).length; c.body.replaceChildren(h('div.gg-w', null, post(), h('div.scroll', null, gigs(c, false, draw)))); c.body.querySelector('.scroll')!.scrollTop = q;
    c.foot.replaceChildren(h('div.foot-l.gg-l', null, h('span.gg-n', { 'aria-hidden': true }, Array.from({ length: CONTRACT_MAX }, (_, i) => h('i', { class: i < n ? 'on' : '' }))), h('b', null, T`${n} of ${CONTRACT_MAX} gigs taken`)), btn(t('New flyers'), () => { if (c.run({ c: 'refreshBoard' })) draw(); }, { id: 'refresh', icon: 'rotate', note: k ? T`{clam} ${num(k)}` : t('First one today is free'), off: P.can({ c: 'refreshBoard' }) })); refocus(c);
  };
  draw(); return { size: 'free', veil: 1, refresh: draw };
});
