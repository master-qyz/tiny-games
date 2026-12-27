// Volt：Strike 派。顿出 Charge，拆招时一并引爆；招来得越密，雷声越急。
import type { FightCtx, Passive } from '../../sim/fight/api';
import { active, broken, cool, every, fighting, fresh, has, isTech, lines, lvOf, moving, pack, passive, pct, plus, plv, stamLeft, taut, telling, ultimate, v, wet, whole } from './_kit';
const S = 'volt' as const;
import { T, t } from '../../i18n';
/** 零碎电荷攒成整层再挂上去 */
export const zap = (c: FightCtx, n: number) => { const k = whole(c, 'zap', n); if (k > 0) c.status('charge', k); };
const stormy = (c: FightCtx) => wet(c) || c.buffStacks('jl.yunqi') > 0;
/** 天上劈下来的一记，心法、雷池、雷霆万钧共用 */
export const bolt = (c: FightCtx, dmg: number, pos: number, src: string, tags: string[] = [], x = 1) => { c.damage(dmg, src, { tags: [S, 'thunder', ...tags], crit: 'roll' }); if (pos && !broken(c)) c.posture(pos, src); c.fx('thunder.beam', x); };

const core: Passive = {
  id: 'jl.core', name: 'Basics: Charge', school: S, max: 3, tags: ['core'],
  desc: (lv) => lines(T`{strike} on a tight line: +${v(lv, [0.35, 0.45, 0.55])} Charge, less if you mash. +0.3 in rain or thunder.`, t('60% more when the fish is below 6 m. Answer a move and it all goes off.')),
  bot: { strikeEvery: 1.1 },
  hooks: {
    strike(c, _e, lv) {
      const f = c.buffStacks('jl.leichi') ? 1 : fresh(c);
      if (!taut(c) && !broken(c)) return;
      zap(c, (v(lv, [0.35, 0.45, 0.55]) + [0, 0.25, 0.45][plv(c, 'jl.xudian')]! + (stormy(c) ? 0.3 + [0, 0.3, 0.55][plv(c, 'jl.yunqi')]! : 0)) * f * (c.s.fish.y < -6 ? 1.6 : 1));
      const n = c.buffStacks('jl.jingzhe');
      if (n) { const l = lvOf(c, 'jl.jingzhe'); c.unbuff('jl.jingzhe'); if (l === 3 && n > 1) c.buff('jl.jingzhe', t('Triple Espresso'), 6, { stacks: n - 1, max: 3 }); c.status('charge', v(l || 2, [2, 3, 1, 3])); bolt(c, v(l || 2, [0.6, 0.8, 0.4, 0.5]), l === 3 ? 2 : 3, 'jl.jingzhe', ['skill'], 0.6); }
      if (c.buffStacks('jl.wulei')) { c.unbuff('jl.wulei'); c.damage(0.6, 'jl.leiting', { tags: [S, 'skill', 'thunder'] }); if (!broken(c)) c.posture(3, 'jl.leiting'); }
      if (c.buffStacks('jl.leichi')) bolt(c, 0.8 * f, 2.5, 'jl.leichi', ['ult'], 1);
      if (c.buffStacks('jl.zhen')) { c.status('charge', 1); c.damage(0.15 * f, 'jl.yinlei', { tags: [S, 'skill'] }); }
    },
    modHurt(c, d) { if (d.src === 'miss' && c.buffStacks('jl.bilei')) { c.mem.eat = (c.mem.eat ?? 0) + d.amount * 0.5; d.amount *= 0.5; } },
    tick(c, dt) { if ((c.mem.eat ?? 0) > 0) { zap(c, c.mem.eat! * 0.35); c.mem.eat = 0; } if (c.buffStacks('jl.leichi') && fighting(c) && every(c, 'lc', dt, 1.5)) c.status('charge', 1); },
    counter(c) { if (c.buffStacks('jl.xinglei')) bolt(c, 0.6, 2, 'jl.yinlei', ['skill'], 0.8); },
  },
};

// ───── 主动 ─────
const jingzhe = active(S, 'jl.jingzhe', 'Wake-Up Call', ['Triple Espresso', 'Doorbell'], 20, 8, ['charge', 'strike'],
  (lv) => (lv === 4 ? t('Ding-dong. The fish makes its move right now. 3 Charge, and your timing is 30% wider for 4s.')
    : lv === 3 ? t('Your next 3 {strike} in 6s each thunder: 0.4 damage, 2 {guard} damage, 1 Charge.')
      : T`Your next {strike} in 6s thunders: ${v(lv, [0.6, 0.8])} damage, 3 {guard} damage, ${v(lv, [2, 3])} Charge.`),
  (c, lv) => {
    if (lv === 4) { if (moving(c) || broken(c)) return false; c.status('charge', 3); c.buff('jl.qizhe', t('Doorbell'), 4, { mods: { window: { mul: 1.3 } } }); c.provoke(); c.fx('thunder.ring', 1); return; }
    c.buff('jl.jingzhe', lv === 3 ? t('Triple Espresso') : t('Wake-Up Call'), 6, { stacks: lv === 3 ? 3 : 1, max: 3 }); c.fx('thunder.mark', 0.7);
  },
  (c) => (lvOf(c, 'jl.jingzhe') === 4 ? (moving(c) || broken(c) ? 0 : 0.7) : c.buffStacks('jl.jingzhe') || isTech(moving(c), 'still') ? 0 : 0.55), { fx: 'thunder.mark' });

const L = { per: [0.17, 0.2, 0.18, 0.18] };
const pili = active(S, 'jl.pili', 'Blow the Fuse', ['Flicker', 'Pool Party'], 35, 14, ['charge', 'damage'],
  (lv) => plus(T`Set off all the Charge now, needs 3: 0.5 damage, plus ${v(lv, L.per)} damage and 0.8 {guard} damage each.`,
    lv === 3 ? t('40% of the Charge stays.') : lv === 4 ? t('×1.7 if the fish is in the air or above 4 m.') : ''),
  (c, lv) => {
    const n = c.stacks('charge'); if (n < 3) return false; c.consume('charge');
    const up = lv === 4 && c.s.fish.y > -4 ? 1.7 : 1;
    bolt(c, (0.5 + n * v(lv, L.per)) * up, n * 0.8 * up, 'jl.pili', ['skill'], 0.6 + n / 20);
    if (lv === 3) c.after(0.4, (k) => k.status('charge', Math.round(n * 0.4)));
  },
  (c) => { const n = c.stacks('charge'), up = lvOf(c, 'jl.pili') === 4 && c.s.fish.y > -4; return n < 5 ? 0 : broken(c) || up ? 0.6 + n / 30 : telling(c) ? 0.05 : n / 18; }, { fx: 'thunder.burst' });

const dianguang = active(S, 'jl.dianguang', 'Snap Back', ['Quick Reply', 'No Thanks'], 20, 10, ['parry', 'control'],
  (lv) => (lv === 4 ? t('Use it while any move winds up: the move is off, 5 Charge. Not an answer, but it never asks questions.')
    : plus(T`Use it ${lv === 1 ? 60 : 45}% into a wind-up or later: it counts as a GOOD answer. Too early is only 2 Charge.`, lv === 3 && t('Land it: ready 5s sooner, +8 {hype}.'))),
  (c, lv) => {
    const m = telling(c); if (!m) return false;
    if (lv === 4) { if (!c.interrupt('cancel')) return false; c.status('charge', 5); c.fx('thunder.shatter', 0.7); return; }
    if (m.t < m.tell * (lv === 1 ? 0.6 : 0.45)) { c.status('charge', 2); return; }
    if (!c.interrupt('counter', 'good')) return false;
    if (lv === 3) { c.jin(8); cool(c, 'jl.dianguang', 5); }
    c.fx('thunder.shatter', 1);
  },
  (c) => { const m = telling(c); if (!m) return 0; const l = lvOf(c, 'jl.dianguang'); if (l === 4) return has(m, 'heavy', 'air', 'tow', 'fake') ? 0.95 : 0.4; return m.t < m.tell * (l === 1 ? 0.62 : 0.5) ? 0 : has(m, 'heavy', 'tow', 'fake') || !isTech(m, 'give', 'oppose') ? 0.95 : 0.7; }, { fx: 'thunder.shatter' });

const yinlei = active(S, 'jl.yinlei', 'Live Wire', ['Surge Protector', 'Follow Spot'], 35, 16, ['prop', 'charge'],
  (lv) => plus(T`Plug one in for ${v(lv, [10, 12, 12, 12])}s: every {strike} adds 1 Charge and 0.15 damage. A small bolt every 3s, 0.25 damage.`,
    lv === 3 ? t('Misses hurt half as much and make Charge. It eats zap moves.') : lv === 4 ? t('It follows the fish. Every answer: 0.6 damage, 2 {guard} damage.') : ''),
  (c, lv) => {
    const d = v(lv, [10, 12, 12, 12]);
    c.buff('jl.zhen', t('Live Wire'), d); if (lv === 3) c.buff('jl.bilei', t('Surge Protector'), d); if (lv === 4) c.buff('jl.xinglei', t('Follow Spot'), d);
    c.prop('totem', d, undefined, 1, { follow: lv === 4 ? 'fish' : undefined, every: 3, pulse: (k) => { bolt(k, 0.25, 0, 'jl.yinlei', ['skill'], 0.5); if (lv === 3 && has(moving(k), 'electric')) k.interrupt('cancel'); } });
    c.fx('thunder.trail', 0.8);
  },
  (c) => (c.buffStacks('jl.zhen') || stamLeft(c) < 0.12 ? 0 : has(moving(c), 'electric') && lvOf(c, 'jl.yinlei') === 3 ? 0.95 : 0.58), { fx: 'thunder.trail' });

const W = { dmg: [3.2, 3.8, 0.58, 1.8] };
const leiting = active(S, 'jl.leiting', 'Thunderclap', ['Drum Solo', 'Spare Battery'], 50, 22, ['damage', 'thunder'],
  (lv) => (lv === 3 ? T`5 bolts, 0.8s apart, ${W.dmg[2]!} damage each. {strike} right after one for +0.6 damage and 3 {guard} damage.`
    : lv === 4 ? T`Wait a second, then ${W.dmg[3]!} damage and a full 12 Charge. Setting it off is your job.` : T`Look up, wait a second: ${v(lv, W.dmg)} damage and ${lv === 1 ? 7 : 9} {guard} damage.`),
  (c, lv) => {
    if (lv === 3) { for (let i = 0; i < 5; i++) c.after(0.8 * (i + 1), (k) => { bolt(k, W.dmg[2]!, 0, 'jl.leiting', ['skill'], 1); k.buff('jl.wulei', t('Drum Solo'), 0.45); }); return; }
    c.after(1, (k) => { bolt(k, v(lv, W.dmg), lv === 4 ? 0 : lv === 1 ? 7 : 9, 'jl.leiting', ['skill'], 2); if (lv === 4) k.status('charge', 12); });
    c.fx('thunder.mark', 1.2);
  },
  (c) => (lvOf(c, 'jl.leiting') === 4 ? (c.stacks('charge') > 8 ? 0 : 0.65) : broken(c) ? 0.95 : 0.4), { fx: 'thunder.mark' });

const leichi = ultimate(S, 'jl.leichi', 'Thunder Floor', 60, 45, ['thunder', 'strike'],
  (lv) => T`${v(lv, [7, 9])}s: every {strike} calls a real bolt, 0.8 damage and 2.5 {guard} damage. Mash all you like. Charge builds by itself.`,
  (c, lv) => { c.buff('jl.leichi', t('Thunder Floor'), v(lv, [7, 9]), { mods: { elastic: { mul: 1.3 } } }); c.time(0.5, 0.5); c.fx('thunder.field', 2); },
  (c) => (isTech(moving(c), 'still', 'bow') ? 0 : broken(c) ? 0.9 : 0.55), 'thunder.field');

// ───── 被动 ─────
const passives: Passive[] = [
  passive(S, 'jl.qiangxian', 'Cut in Line', (lv) => plus(t('{strike} at the last moment of a wind-up answers it. Not zaps, listeners, songs, fakes or tows.'), lv > 1 && t('+2 Charge, +2 {hype}.')), {
    tags: ['alt'], bot: { strikeEvery: 1.1 },
    hooks: {
      move(_c, m, lv) { if (!isTech(m, 'still', 'doubt', 'steer', 'tune') && !has(m, 'fake', 'electric')) { (m.alts ??= []).push('parry'); if (lv > 1) m.ease = Math.max(m.ease ?? 1, 1.15); } },
      judge(c, e, lv) { if (lv > 1 && e.via === 'parry' && e.grade !== 'miss') { c.status('charge', 2); c.jin(2); } },
    },
  }),
  passive(S, 'jl.xudian', 'Static Socks', (lv) => T`Every {strike} adds ${v(lv, [0.25, 0.45])} more Charge. Your line is ${pct(v(lv, [0.03, 0.06]))} stronger.`, { mods: (lv) => ({ strength: { mul: 1 + v(lv, [0.03, 0.06]) } }) }),
  passive(S, 'jl.jianwei', 'Bonus Track', (lv) => T`After a PERFECT, your next {strike} within 3s brings a bolt: ${v(lv, [0.4, 0.7])} damage, ${v(lv, [1.5, 3])} {guard} damage.`, {
    hooks: { counter(c, e) { if (e.grade === 'perfect') c.mem.w = c.s.t + 3; }, strike(c, _e, lv) { if ((c.mem.w ?? -1) > c.s.t) { c.mem.w = -1; bolt(c, v(lv, [0.4, 0.7]), v(lv, [1.5, 3]), 'jl.jianwei', [], 0.6); } } },
  }),
  passive(S, 'jl.tingjin', 'Good Buzz', (lv) => T`Every {strike} on a tight line gives +${v(lv, [0.9, 1.6])} {hype}, less if you mash.`, {
    hooks: { strike(c, _e, lv) { const f = fresh(c); if (taut(c)) c.jin(v(lv, [0.9, 1.6]) * f); } },
  }),
  passive(S, 'jl.yunqi', 'Pocket Cloud', (lv) => T`{strike} in the rain adds ${v(lv, [0.3, 0.55])} more Charge. No rain? Your own cloud shows up every 16s for ${v(lv, [6, 8])}s.`, {
    hooks: { tick(c, dt, lv) { if (wet(c) || !fighting(c)) return; if (every(c, 'y', dt, 16)) { c.buff('jl.yunqi', t('Pocket Cloud'), v(lv, [6, 8])); c.fx('thunder.rain', 0.6); } }, start(c) { c.mem.y = 11; } },
  }),
  passive(S, 'jl.ganying', 'Goosebumps', (lv) => T`Each Charge on the fish is +${pct(v(lv, [0.006, 0.011]))} crit chance. A crit adds 1 Charge, once a second.`, {
    hooks: {
      tick(c, _dt, lv) { const n = c.stacks('charge'); if (n ? Math.abs(n - (c.mem.n ?? 0)) < 2 : !c.mem.n) return; c.mem.n = n; c.unbuff('jl.ganying'); if (n) c.buff('jl.ganying', t('Goosebumps'), 12, { mods: { crit: { add: v(lv, [0.006, 0.011]) } }, stacks: n, max: 20 }); },
      crit(c) { if (c.s.t > (c.mem.i ?? -1)) { c.mem.i = c.s.t + 1; c.status('charge', 1); } },
    },
  }),
  passive(S, 'jl.cuiku', 'Short Circuit', (lv) => T`When 7 or more Charge goes off at once: ${v(lv, [3, 5])} extra {guard} damage. Double at 14.`, {
    hooks: {
      tick(c) { c.mem.p = c.mem.n ?? 0; c.mem.n = c.stacks('charge'); if (c.mem.p - c.mem.n >= Math.floor(c.mem.p / 2) && !broken(c)) { const n = c.mem.p, lv = plv(c, 'jl.cuiku'); if (n >= 7) { c.posture(v(lv, [3, 5]) * (n >= 14 ? 2 : 1), 'jl.cuiku'); c.fx('thunder.shatter', 0.6); } } },
    },
  }),
  passive(S, 'jl.dianche', 'Fast Hands', (lv) => T`4s after an answer: {strike} does +${pct(v(lv, [0.22, 0.38]))} {guard} damage and ${v(lv, [0.08, 0.14])} damage, skills reload ${pct(v(lv, [0.1, 0.18]))} faster.`, {
    hooks: { counter(c, _e, lv) { c.buff('jl.dianche', t('Fast Hands'), 4, { mods: { strike: { mul: 1 + v(lv, [0.22, 0.38]) }, cdr: { mul: 1 + v(lv, [0.1, 0.18]) } } }); }, strike(c, _e, lv) { const f = fresh(c); if (c.buffStacks('jl.dianche')) c.damage(v(lv, [0.08, 0.14]) * f, 'jl.dianche', { tags: [S] }); } },
  }),
  passive(S, 'jl.yudian', 'Leftovers', (lv) => T`After an answer sets off the Charge, ${pct(v(lv, [0.18, 0.32]))} of it is still there for next time.`, {
    hooks: { tick(c) { c.mem.n = c.stacks('charge') || (c.mem.n ?? 0); }, counter(c, _e, lv) { const n = Math.max(c.mem.n ?? 0, c.stacks('charge')); c.mem.n = 0; const k = Math.round(n * v(lv, [0.18, 0.32])); if (k > 0) c.after(0.3, (q) => q.status('charge', k)); } },
  }),
];

const heart = passive(S, 'jl.heart', 'Sky Hotline', () => t('Every PERFECT calls a real bolt: 1.5 damage, 5 {guard} damage, double on zaps. Missed a zap? No harm, 7 Charge.'), {
  tags: ['heart'], max: 1, bot: { strikeEvery: 1.1 },
  hooks: {
    counter(c, e) { const el = (e.move.tags ?? []).includes('electric'); if (e.grade === 'perfect') bolt(c, el ? 3 : 1.5, el ? 10 : 5, 'jl.heart', ['heart'], 1.6); },
    modHurt(c, d) { if (d.src === 'miss' && c.s.move?.def.tags?.includes('electric')) { d.amount = 0; c.mem.z = 1; } },
    fail(c, e) { if ((e.move.tags ?? []).includes('electric')) { c.unbuff('numb'); c.lineFx('shock', -1); c.status('charge', 7); c.mem.z = 0; } },
  },
});

export const VOLT = pack(S, {
  name: t('Volt|~style'), motto: 'Lightning is fast. Be early.', color: '#7d6bd6', ink: '#2b2250',
  desc: '{strike} on a tight line to load the fish with Charge. Answer a move and the whole lot goes off at once.',
  like: ['hoist', 'breath', 'unwind'], hate: ['bow', 'still', 'tune', 'doubt'],
  fear: 'Jumpers and wave skippers: out of the water, nothing to zap. Singers and fakers just wait for your itchy hand.',
  routes: [
    { name: 'Called It', text: 'Cut in Line answers almost everything, Snap Back gets the rest, and every PERFECT rings the Sky Hotline.', core: ['jl.qiangxian', 'jl.dianguang', 'jl.dianche', 'jl.heart'] },
    { name: 'Fully Charged', text: 'Static Socks and Live Wire stack Charge to 20. Goosebumps crits. Blow the Fuse on the BREAK.', core: ['jl.xudian', 'jl.ganying', 'jl.pili', 'jl.yudian'] },
    { name: 'Ding-Dong Ditch', text: 'Ring the Doorbell so it never rests. More moves, more answers, more booms.', core: ['jl.jingzhe', 'jl.jianwei', 'jl.cuiku'] },
  ],
}, core, [jingzhe, pili, dianguang, yinlei, leiting], passives, heart, leichi);
