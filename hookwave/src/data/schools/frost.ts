// Frost：减速、冰封、敲碎。把一片海冻住，鱼跃不起也潜不下。
import type { FightCtx, Passive } from '../../sim/fight/api';
import { active, broken, every, fighting, has, icd, isTech, lines, lvOf, moving, pack, passive, pct, plus, plv, postLeft, rise, ultimate, v, whole } from './_kit';
const S = 'frost' as const;
import { T, t } from '../../i18n';
export const frozen = (c: FightCtx) => c.stacks('freeze') > 0;
const field = (c: FightCtx) => c.buffStacks('st.bing') > 0;
/** 冰面从下面撞上来：跃水作废，并把这份力气还给它 */
const iceHit = (c: FightCtx, thin: boolean) => {
  const id = c.s.move!.id; if (!c.interrupt('wall')) return; // 冰面一直横在那儿，次次都拦得住；只是十秒内同一招再撞，力气小了一半
  const key = 'ice:' + id, k = !thin && c.s.t < (c.mem[key] ?? -1) ? 0.5 : 1; c.mem[key] = c.s.t + 10;
  c.damage((thin ? 2 : 1.5) * k, 'st.bingfeng', { tags: [S, 'ice'] }); c.posture((thin ? 14 : 8) * k, 'st.bingfeng'); c.status('chill', 2 * k); c.fx('ice.shatter', thin ? 1.5 : 0.7);
  if (thin) c.unbuff('st.bing'); if (plv(c, 'st.core') > 1) rise(c);
};
const core: Passive = {
  id: 'st.core', name: 'Basics: Chill', school: S, max: 3, tags: ['core'],
  desc: (lv) => lines(T`In the Sweet Spot, 1 Chill runs down the line every ${v(lv, [2.4, 2.1, 1.8])}s. Chill slows the fish, 10 freezes it.`, t('Cold lines are brittle: misses hurt 25% more.')),
  bot: { tension: [0.45, 0.76] },
  hooks: {
    tick(c, dt, lv) {
      if (!fighting(c)) return;
      if (c.s.line.zone === 'sweet' && every(c, 'c', dt, v(lv, [2.4, 2.1, 1.8]) * (1 - [0, 0.18, 0.32][plv(c, 'st.hanqi')]!))) c.status('chill', 1);
      if (field(c) && every(c, 'f', dt, 2)) c.status('chill', 1);
      const m = moving(c);
      if (field(c) && m && has(m, 'air') && m.phase === 'act') iceHit(c, lvOf(c, 'st.bingfeng') === 4);
    },
    strike(c) { if (c.buffStacks('st.linlie')) c.status('chill', whole(c, 'll', 0.7)); },
    modHurt(c, d) {
      if (d.src === 'miss') d.amount *= 1.25;
      if (d.src === 'miss' && c.buffStacks('st.guzhou')) { d.amount = 0; c.mem.gz = 1; }
      if (d.src === 'miss' && c.buffStacks('st.binjia')) d.amount *= 0.75;
    },
    fail(c) { if (c.mem.gz) { c.mem.gz = 0; c.unbuff('st.guzhou'); c.status('chill', 5); c.fx('ice.shield', 1); } },
  },
};

// ───── 主动 ─────
const hanchao = active(S, 'st.hanchao', 'Cold Front', ['Second Winter', 'Cold Hands'], 20, 8, ['chill'],
  (lv) => (lv === 3 ? t('7 Chill, even if you just froze it. 0.5 damage. Every move it tries in the next 8s adds 1 more.')
    : lv === 4 ? t('3 Chill and 0.6 damage. For 7s your {strike} shakes off more frost, about 2 Chill every 3 of them.') : T`${v(lv, [3, 4])} Chill and ${v(lv, [0.9, 1.1])} damage.`),
  (c, lv) => {
    if (lv === 3) { const to = Math.min(10, c.stacks('chill') + 7); for (let i = 0; i < 12 && !frozen(c) && c.stacks('chill') < to - 0.01; i++) { const was = c.stacks('chill'); c.status('chill', Math.max(0.5, to - was)); if (c.stacks('chill') <= was) break; } } else c.status('chill', v(lv, [3, 4, 7, 3])); c.damage(v(lv, [0.9, 1.1, 0.5, 0.6]), 'st.hanchao', { tags: [S, 'skill', 'ice'] });
    if (lv === 3) c.buff('st.daochun', t('Second Winter'), 8); if (lv === 4) c.buff('st.linlie', t('Cold Hands'), 7);
    c.fx('ice.ring', 1);
  },
  (c) => (frozen(c) || broken(c) ? 0.05 : 0.45 + 0.05 * c.stacks('chill')), { fx: 'ice.ring' });

const bingfeng = active(S, 'st.bingfeng', 'Ice Rink', ['Thick Ice', 'Thin Ice'], 35, 16, ['field', 'chill', 'control'],
  (lv) => plus(lv === 4 ? T`Ice over the water for ${v(lv, [9, 11, 16, 11])}s. Jump and bonk: no jump, 2 damage, 14 {guard} damage, and the ice breaks.`
    : T`Ice for ${v(lv, [9, 11, 16, 11])}s: jumps bonk and fail, 1.5 damage, 8 {guard} damage, half on a repeat. 1 Chill every 2s.`,
  lv === 3 && t('It gets Tangled every 3s, too.')),
  (c, lv) => { const d = v(lv, [9, 11, 16, 11]); c.buff('st.bing', t('Ice Rink'), d); c.prop('icefield', d, undefined, 1, { follow: 'fish', every: 3, pulse: (k) => { k.damage(0.3, 'st.bingfeng', { tags: [S, 'skill', 'ice'] }); if (lv === 3) k.status('snare', 1); } }); c.status('chill', 2); c.fx('ice.field', 1.5); },
  (c) => (field(c) ? 0 : has(moving(c), 'air') ? 0.95 : broken(c) ? 0.05 : c.s.fish.sp.style === 'jumper' ? 0.75 : 0.55), { fx: 'ice.field' });

const K = { per: [0.24, 0.29, 0.36, 0.2] };
const suiyu = active(S, 'st.suiyu', 'Crushed Ice', ['Brain Freeze', 'Half a Slushie'], 35, 14, ['damage', 'posture', 'ice'],
  (lv) => plus(T`Shatter the Chill, 3 or more: ${v(lv, K.per)} damage and 1 {guard} damage each. Frozen fish: counts as 10, +50%.`,
    lv === 3 ? t('No new Chill for 6s after.') : lv === 4 ? t('Uses only half, +5 {line}, +10 {hype}.') : ''),
  (c, lv) => {
    const ice = frozen(c), n = ice ? 10 : c.stacks('chill'); if (n < 3) return false;
    const m = ice ? 1.5 : 1;
    if (ice && lv !== 4) c.consume('freeze'); c.consume('chill', lv === 4 ? Math.ceil(n / 2) : undefined);
    c.damage((0.4 + n * v(lv, K.per)) * m, 'st.suiyu', { tags: [S, 'skill', 'ice'], crit: 'roll' }); if (!broken(c)) c.posture(n * m, 'st.suiyu');
    if (lv === 4) { c.heal(5); c.jin(10); }
    if (lv === 3) c.buff('st.jin', t('Brain Freeze'), 6, { icon: 'wait' });
    c.fx('ice.shatter', 0.6 + n / 10);
  },
  (c) => { const n = c.stacks('chill'); return frozen(c) ? 0.95 : broken(c) ? (n >= 4 ? 0.9 : 0) : n >= 7 ? 0.35 : 0; }, { fx: 'ice.shatter' });

const dudiao = active(S, 'st.dudiao', 'Snow Day', ['Snow Fort', 'Do Nothing'], 20, 12, ['calm', 'control'],
  (lv) => plus(T`Everything slows down for ${v(lv, [1.6, 2.2, 1.6, 2.2])}s. Timing is 25% wider for 5s, 0.6 damage.`,
    lv === 3 ? t('For 8s a snow fort takes your next miss and throws back 5 Chill.') : lv === 4 ? t('Press nothing at all while it lasts: +14 {hype}, 5 Chill.') : t('2 Chill.')),
  (c, lv) => {
    const d = v(lv, [1.6, 2.2, 1.6, 2.2]); c.time(0.45, d); c.damage(0.6, 'st.dudiao', { tags: [S, 'skill', 'ice'] }); c.buff('st.dudiao', t('Snow Day'), 5, { mods: { window: { mul: 1.25 } } });
    if (lv < 3) c.status('chill', 2);
    if (lv === 3) c.buff('st.guzhou', t('Snow Fort'), 8);
    if (lv === 4) { c.store.busy = 0; for (let i = 1; i <= 8; i++) c.after(i * 0.12, (k) => { if (k.input.reel || k.input.give || k.input.strike) k.store.busy = (k.store.busy ?? 0) + 1; }); c.after(1.05, (k) => { if ((k.store.busy ?? 0) <= 2) { k.jin(14); k.status('chill', 5); k.fx('ice.rain', 1); } }); }
    c.fx('ice.rain', 0.8);
  },
  (c) => { const m = moving(c), l = lvOf(c, 'st.dudiao'); if (broken(c)) return 0; return l === 4 ? (!m || isTech(m, 'still') ? 0.7 : 0) : m?.phase === 'tell' && (has(m, 'heavy', 'tow', 'electric') || isTech(m, 'rhythm', 'tune', 'track', 'pluck')) ? 0.85 : m?.phase === 'tell' ? 0.45 : 0; }, { fx: 'ice.rain' });

const Z = { dmg: [3.6, 4.4, 4.6, 2.6] };
const xuanbing = active(S, 'st.xuanbing', 'Big Icicle', ['Timber!', 'Ice Fence'], 50, 22, ['damage', 'ice', 'posture'],
  (lv) => (lv === 4 ? T`${Z.dmg[3]!} damage. For 12s icicles block the way down: any dive is cancelled, 6 {guard} damage, 2 Chill.`
    : plus(T`Lands after 1s: ${v(lv, Z.dmg)} damage, ${v(lv, [7, 9, 9])} {guard} damage, 3 Chill.`, lv === 3 && t('Frozen, or under 40% {guard}? Instant BREAK.'))),
  (c, lv) => {
    if (lv === 4) { c.damage(Z.dmg[3]!, 'st.xuanbing', { tags: [S, 'skill', 'ice'], crit: 'roll' }); c.buff('st.qiao', t('Ice Fence'), 12); c.prop('ice', 12, undefined, 1, { follow: 'fish', every: 0.2, pulse: (k) => { const m = moving(k); if (m?.phase === 'act' && has(m, 'deep') && k.interrupt('wall')) { k.posture(6, 'st.xuanbing'); k.status('chill', 2); k.fx('ice.shatter', 0.8); } } }); c.fx('ice.chain', 1); return; }
    c.after(1, (k) => { const ice = frozen(k) || postLeft(k) < 0.4; k.damage(v(lv, Z.dmg), 'st.xuanbing', { tags: [S, 'skill', 'ice'], crit: 'roll' }); if (!broken(k)) k.posture(lv === 3 && ice ? 999 : v(lv, [7, 9, 9]), 'st.xuanbing'); k.status('chill', 3); k.fx('ice.shatter', 2); });
    c.fx('ice.mark', 1);
  },
  (c) => { const l = lvOf(c, 'st.xuanbing'); if (l === 4) return c.buffStacks('st.qiao') ? 0 : has(moving(c), 'deep') ? 0.95 : 0.4; if (l === 3) return broken(c) ? 0.5 : frozen(c) || postLeft(c) < 0.38 ? 1 : 0.25; return broken(c) ? 0.95 : frozen(c) ? 0.85 : 0.35; }, { fx: 'ice.mark' });

const guanghan = ultimate(S, 'st.guanghan', 'Ice Age', 80, 45, ['ice', 'control', 'field'],
  (lv) => T`Frozen on the spot, and the sea with it for ${v(lv, [9, 12])}s. Every ${v(lv, [1.2, 1])}s: 2 Chill and 0.55 damage. It will freeze again.`,
  (c, lv) => { const d = v(lv, [9, 12]), g = v(lv, [1.2, 1]); c.status('freeze', 1, 3); c.buff('st.bing', t('Ice Age'), d); c.prop('icefield', d, undefined, 2, { follow: 'fish', every: g, pulse: (k) => { k.status('chill', 2); k.damage(0.55, 'st.guanghan', { tags: [S, 'ult', 'ice'] }); } }); c.time(0.4, 0.6); c.fx('ice.field', 2.5); },
  (c) => (broken(c) ? 0.55 : has(moving(c), 'heavy', 'tow') ? 0.95 : 0.6), 'ice.field');

// ───── 被动 ─────
const passives: Passive[] = [
  passive(S, 'st.fengzhao', 'Cold Feet', (lv) => T`At ${v(lv, [6, 5])} Chill it's too stiff to jump or dive. Each try: cancelled, -${v(lv, [4, 3])} Chill, ${v(lv, [0.7, 1.1])} damage, ${v(lv, [5, 8])} {guard} damage.`, {
    tags: ['alt'], bot: { tension: [0.45, 0.76] },
    hooks: { tick(c, _d, lv) { const m = c.s.move; if (!m || m.phase !== 'tell' || m.t < m.tell * 0.5 || !has(m, 'air', 'deep') || has(m, 'tow') || c.stacks('chill') < v(lv, [6, 5])) return; if (c.interrupt('cancel')) { c.consume('chill', v(lv, [4, 3])); c.damage(v(lv, [0.7, 1.1]), 'st.fengzhao', { tags: [S, 'ice'] }); c.posture(v(lv, [5, 8]), 'st.fengzhao'); if (plv(c, 'st.core') > 1) rise(c); c.fx('ice.shatter', 0.8); } } },
  }),
  passive(S, 'st.hanqi', 'Freezer Line', (lv) => T`Chill runs down the line ${pct(v(lv, [0.18, 0.32]))} faster. +${pct(v(lv, [0.15, 0.3]))} cold resistance.`, { mods: (lv) => ({ resCold: { add: v(lv, [0.15, 0.3]) } }) }),
  passive(S, 'st.ningzhi', 'Slow and Sorry', (lv) => T`+${pct(v(lv, [0.013, 0.022]))} damage for each Chill on the fish. Frozen counts as 10.`, { hooks: { modDamage(c, d, lv) { d.inc += v(lv, [0.013, 0.022]) * (frozen(c) ? 10 : c.stacks('chill')); } } }),
  passive(S, 'st.lengyan', 'Cool Head', (lv) => T`At 5 Chill, your timing is ${pct(v(lv, [0.07, 0.12]))} wider. A PERFECT adds ${v(lv, [1, 2])} Chill.`, {
    hooks: { tick(c) { if (c.stacks('chill') >= 5 || frozen(c)) { if (icd(c, 'w', 0.9)) c.buff('st.lengyan', t('Cool Head'), 1.2, { mods: { window: { mul: 1 + v(plv(c, 'st.lengyan'), [0.07, 0.12]) } } }); } }, counter(c, e, lv) { if (e.grade === 'perfect') c.status('chill', v(lv, [1, 2])); } },
  }),
  passive(S, 'st.bingjia', 'Snow Coat', (lv) => T`Freeze the fish and you get +${v(lv, [1, 2])} {line}, then misses hurt 25% less for ${v(lv, [6, 9])}s.`, {
    hooks: { frozen(c, lv) { c.buff('st.binjia', t('Snow Coat'), v(lv, [6, 9])); c.heal(v(lv, [1, 2])); } },
  }),
  passive(S, 'st.shuangjiang', 'Morning Frost', (lv) => T`When a new Verse starts or a BREAK ends: ${v(lv, [3, 5])} Chill and ${v(lv, [0.5, 0.9])} damage.`, {
    hooks: { breakEnd(c, lv) { c.status('chill', v(lv, [3, 5])); c.damage(v(lv, [0.5, 0.9]), 'st.shuangjiang', { tags: [S, 'ice'] }); c.fx('ice.rain', 0.8); }, stage(c, _e, lv) { c.status('chill', v(lv, [3, 5])); c.damage(v(lv, [0.5, 0.9]), 'st.shuangjiang', { tags: [S, 'ice'] }); } },
  }),
  passive(S, 'st.lixue', 'Sleep In', (lv) => T`Frozen lasts ${v(lv, [0.6, 1.1])}s longer, and the fish takes another +${pct(v(lv, [0.12, 0.2]))} damage meanwhile.`, {
    hooks: { frozen(c, lv) { c.status('freeze', 1, 2.5 + v(lv, [0.6, 1.1])); }, modDamage(c, d, lv) { if (frozen(c)) d.inc += v(lv, [0.12, 0.2]); } },
  }),
  passive(S, 'st.suibing', 'Crack Up', (lv) => T`When Frozen ends, the ice goes off: ${v(lv, [0.9, 1.6])} damage and ${v(lv, [4, 7])} {guard} damage.`, {
    hooks: { tick(c, _d, lv) { const f = frozen(c) ? 1 : 0; if (c.mem.f && !f && fighting(c)) { c.damage(v(lv, [0.9, 1.6]), 'st.suibing', { tags: [S, 'ice'], crit: 'roll' }); if (!broken(c)) c.posture(v(lv, [4, 7]), 'st.suibing'); c.fx('ice.shatter', 1); } c.mem.f = f; } },
  }),
  passive(S, 'st.buhua', 'Never Thaw', (lv) => T`It thinks it's over. For about 6s after a thaw, 1 Chill comes back every ${v(lv, [1.5, 1])}s.`, {
    hooks: { frozen(c) { c.mem.u = c.s.t + 9; }, tick(c, dt, lv) { if ((c.mem.u ?? 0) > c.s.t && !frozen(c) && every(c, 'b', dt, v(lv, [1.5, 1]))) c.status('chill', 1); } },
  }),
];
/** 倒春寒：它每出一招再挨一层；寒尽：玉碎之后短暂不积寒 */
core.hooks!.move = (c) => { if (c.buffStacks('st.daochun')) c.status('chill', 1); };
core.hooks!.status = (c, e) => { if (e.id === 'chill' && c.buffStacks('st.jin') && c.depth < 2) c.consume('chill'); };

const heart = passive(S, 'st.heart', 'Whole Sea Rink', () => t('The sea stays frozen all fight, so jumps always hit the ice. BREAK: 3 blasts, 1.1 damage each, +60% if Frozen.'), {
  tags: ['heart'], max: 1, bot: { tension: [0.45, 0.76] },
  hooks: {
    start(c) { c.buff('st.bing', t('Whole Sea Rink'), 9999); c.prop('icefield', 9999, undefined, 0.7, { follow: 'fish' }); },
    tick(c) { if (!c.buffStacks('st.bing')) { if (!c.mem.re) c.mem.re = c.s.t + 5; else if (c.s.t > c.mem.re) { c.mem.re = 0; c.buff('st.bing', t('Whole Sea Rink'), 9999); } } },
    break(c) { const x = frozen(c) ? 1.6 : 1; for (let i = 0; i < 3; i++) c.after(0.35 + 0.45 * i, (k) => { k.damage(1.1 * x, 'st.heart', { tags: [S, 'ice', 'heart'], crit: 'roll' }); k.fx('ice.shatter', 1.2 + 0.4 * i); }); },
  },
});

export const FROST = pack(S, {
  name: t('Frost|~style'), motto: "Everybody chill. Especially you, fish.", color: '#7fc4e8', ink: '#17364a',
  desc: 'Stack Chill until the fish freezes, then smash the ice. On your rink nothing jumps and nothing dives.',
  like: ['bow', 'give'], hate: ['still', 'rhythm', 'tune'],
  fear: 'Zappers, fire breathers and loud singers shake the Chill right off. Headliners and Titans thaw twice as fast.',
  routes: [
    { name: 'Endless Winter', text: 'Never Thaw, Sleep In and Ice Age take turns. It spends most of the fight asleep.', core: ['st.buhua', 'st.lixue', 'st.bingjia', 'st.guanghan'] },
    { name: 'Smash Hit', text: 'Save up Chill for one big swing: Brain Freeze, Crack Up, Timber! The Core keeps blasting on a BREAK.', core: ['st.suiyu', 'st.suibing', 'st.xuanbing', 'st.heart'] },
    { name: 'No Jumping', text: 'For fish that love to fly. Lay Thin Ice and wait. Every bonk costs it a chunk of {guard}.', core: ['st.bingfeng', 'st.fengzhao', 'st.shuangjiang'] },
  ],
}, core, [hanchao, bingfeng, suiyu, dudiao, xuanbing], passives, heart, guanghan);
