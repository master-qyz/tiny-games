// Heavy：贴着红线打。红区里攒 Grit，张力越高打得越疼，拿弦的命换输出。
import type { FightCtx, Passive } from '../../sim/fight/api';
import { active, add, broken, cool, fighting, has, hpf, icd, inRed, isTech, lvOf, moving, pack, passive, pct, postLeft, res, spend, telling, plus, ultimate, v, every } from './_kit';
import { clamp } from '../../core/math'; import { T, t } from '../../i18n';
const S = 'heavy' as const;

const core: Passive = {
  id: 'bs.core', name: 'Basics: Grit', school: S, max: 3, tags: ['core'],
  desc: (lv) => T`In the Red you gain 1 Grit a second, up to 10. Each one is +${pct(v(lv, [0.012, 0.016, 0.02]))} damage. Leave the Red and it fades.`,
  bot: { tension: [0.66, 0.9] },
  hooks: {
    tick(c, dt) {
      if (!fighting(c)) return;
      const has = res(c, 'beng');
      if (inRed(c)) { c.mem.out = 0; add(c, 'beng', dt); }
      else if (!broken(c)) { c.mem.out = (c.mem.out ?? 0) + dt; if (has > 0 && c.mem.out > 2.5) add(c, 'beng', -0.5 * dt); }
      if (c.buffStacks('bs.bawang')) { if (every(c, 'bw', dt, 1)) { c.damage(v(lvOf(c, 'bs.bashan'), [0.7, 0.85]), 'bs.bashan', { tags: [S, 'ult'] }); c.posture(2.5, 'bs.bashan'); } add(c, 'beng', dt); }
    },
    modDamage(c, d, lv) { d.inc += v(lv, [0.012, 0.016, 0.02]) * res(c, 'beng'); },
    modHurt(c, d) {
      if (c.buffStacks('bs.bawang') && (d.src === 'over' || d.src === 'red')) d.amount *= 0.1;
      if (c.buffStacks('bs.hengjiang') && d.src === 'miss') d.amount *= 0.5;
      if (c.buffStacks('bs.shengji') && d.src !== 'cost' && d.src !== 'debt') d.amount = 0;
    },
    move(c, m) { if (c.buffStacks('bs.hengjiang') && isTech(m, 'give', 'hoist', 'steer')) { add(c, 'beng', 3); c.posture(4, 'bs.tiesuo'); } },
  },
};

// ───── 主动 ─────
const J = { dur: [4, 5, 8, 3.5], red: [0.35, 0.5, 0.35, 0.4], pos: 2.5, dmg: 0.22 };
const juding = active(S, 'bs.juding', 'Dig In', ['Boil Over', 'Dump Truck'], 20, 8, ['red', 'stance'],
  (lv) => plus(T`For ${v(lv, J.dur)}s: tension climbs faster, the Red costs half the {line}, +${pct(v(lv, J.red))} damage in the Red.`,
    lv === 3 ? t('Grit builds twice as fast.') : lv === 4 ? T`Then dump all your Grit: ${J.pos} {guard} damage and ${J.dmg} damage each.` : ''),
  (c, lv) => {
    c.buff('bs.juding', t('Dig In'), v(lv, J.dur), { mods: { strength: { mul: 0.82 }, redCost: { mul: 0.5 }, redMul: { add: v(lv, J.red) } } });
    if (lv === 3) for (let i = 1; i <= 8; i++) c.after(i, (k) => { if (inRed(k)) add(k, 'beng', 1); });
    if (lv === 4) c.after(3.4, (k) => { const n = spend(k, 'beng'); if (n >= 1) { k.posture(n * J.pos, 'bs.juding'); k.damage(n * J.dmg, 'bs.juding', { tags: [S, 'skill'] }); k.fx('iron.ring', n / 10); } });
  },
  (c) => { const m = moving(c); return c.buffStacks('bs.juding') || hpf(c) < 0.35 || isTech(m, 'bow', 'still', 'give', 'tune') ? 0 : broken(c) ? 0.25 : 0.62; }, { fx: 'iron.shield' });

const P = { dmg: [2.1, 2.6, 1.9, 1.75], cost: 5, per: 0.26 };
const pishan = active(S, 'bs.pishan', 'Power Chord', ['Full Stack', 'Double Kick'], 35, 14, ['damage', 'red'],
  (lv) => plus(T`Costs ${P.cost} {line}. ${v(lv, P.dmg)} damage: 20% more on a screaming tight line, half on a loose one.`,
    lv === 3 ? T`Spends all your Grit for +${P.per} damage each.` : lv === 4 ? t('Land it in the Red: ready 8s sooner, +8 {hype}.') : ''),
  (c, lv) => {
    const red = inRed(c), t = clamp(c.s.line.tension / 0.85, 0.5, 1.2);
    c.hurt(P.cost, 'cost', [S]);
    c.damage((v(lv, P.dmg) + (lv === 3 ? spend(c, 'beng') * P.per : 0)) * t, 'bs.pishan', { tags: [S, 'skill'], crit: 'roll' });
    if (lv === 4 && red) { c.jin(8); cool(c, 'bs.pishan', 8); }
    c.fx('iron.beam', t);
  },
  (c) => (hpf(c) < 0.22 ? 0 : broken(c) ? 0.95 : inRed(c) && !isTech(moving(c), 'still') ? 0.45 + 0.04 * res(c, 'beng') : 0.15), { fx: 'iron.beam' });

const H = { pos: [18, 23, 19, 8], per: 1.1 };
const hanyue = active(S, 'bs.hanyue', 'Floor Tom', ['Stop the Show', 'Triple Stomp'], 35, 14, ['posture'],
  (lv) => (lv === 4 ? T`3 stomps, one a second. Each: ${H.pos[3]} {guard} damage, a bit more with Grit, and 1 Stage Fright.`
    : plus(T`${v(lv, H.pos)} {guard} damage, +${H.per} for each Grit.`, lv === 3 && t('Hit it while it winds up and the move never happens. Uses 3 Grit.'))),
  (c, lv) => {
    if (lv === 4) { for (let i = 0; i < 3; i++) c.after(i, (k) => { k.posture(H.pos[3]! + 0.3 * res(k, 'beng'), 'bs.hanyue'); k.status('fear', 1); k.fx('iron.ring', 0.6); }); return; }
    c.posture(v(lv, H.pos) + H.per * res(c, 'beng'), 'bs.hanyue');
    if (lv === 3 && telling(c) && res(c, 'beng') >= 3) { spend(c, 'beng', 3); c.interrupt('cancel'); }
    c.fx('iron.ring', 1);
  },
  (c) => (broken(c) ? 0 : telling(c) && lvOf(c, 'bs.hanyue') === 3 && has(c.s.move, 'heavy', 'air', 'electric') ? 0.95 : postLeft(c) < 0.3 ? 0.9 : 0.5), { fx: 'iron.ring' });

const T_ = { pull: [5, 6.5, 8, 5], pos: [8, 10, 8, 6] };
const tiesuo = active(S, 'bs.tiesuo', 'Tow Chain', ['Up You Come', 'Speed Bump'], 35, 14, ['pull', 'control'],
  (lv) => plus(T`Yank it ${v(lv, T_.pull)} m closer: ${v(lv, T_.pos)} {guard} damage and ${lv === 1 ? 1 : 2} Tangled.`,
    lv === 3 ? t('Diving? Not anymore. The dive is cancelled.') : lv === 4 ? t('The chain stays 7s: misses hurt half as much, and every run or dive takes 4 {guard} damage and gives you 3 Grit.') : ''),
  (c, lv) => {
    c.pull(v(lv, T_.pull)); c.posture(v(lv, T_.pos), 'bs.tiesuo'); c.status('snare', lv === 1 ? 1 : 2);
    if (lv === 3 && has(moving(c), 'deep')) c.interrupt('cancel');
    if (lv === 4) c.buff('bs.hengjiang', t('Speed Bump'), 7, { max: 1 });
    c.fx('iron.chain', 1);
  },
  (c) => { const m = moving(c); return lvOf(c, 'bs.tiesuo') === 3 && has(m, 'deep') ? 0.95 : c.s.line.dist > 28 ? 0.7 : broken(c) ? 0.05 : c.s.line.dist > 9 ? 0.55 : lvOf(c, 'bs.tiesuo') === 4 ? 0.52 : 0.3; }, { fx: 'iron.chain' });

const B = { dmg: [3.2, 3.9, 3.3, 2.9], pay: 0.15 };
const buzhou = active(S, 'bs.buzhou', 'Stage Rush', ['Running on Empty', 'Through the Wall'], 50, 22, ['damage', 'posture', 'cost'],
  (lv) => plus(T`Costs ${pct(B.pay)} of the {line} you have left. ${v(lv, B.dmg)} damage, ${lv === 4 ? 14 : 8} {guard} damage.`,
    lv === 3 ? t('The less {line} you have, the harder it hits. Up to double.') : lv === 4 ? t('If its {guard} is at 35% or less, instant BREAK.') : ''),
  (c, lv) => {
    c.hurt(c.s.line.hp * B.pay, 'cost', [S]);
    c.damage(v(lv, B.dmg) * (lv === 3 ? 1 + clamp((1 - hpf(c)) * 1.25) : 1), 'bs.buzhou', { tags: [S, 'skill'], crit: 'roll' });
    if (!broken(c)) c.posture(lv === 4 ? (postLeft(c) <= 0.35 ? 999 : 14) : 8, 'bs.buzhou');
    c.fx('iron.shatter', 1);
  },
  (c) => { const l = lvOf(c, 'bs.buzhou'); if (hpf(c) < 0.15) return 0; if (l === 4 && !broken(c)) return postLeft(c) <= 0.35 ? 1 : 0.2; return broken(c) ? 1 : l === 3 && hpf(c) < 0.5 ? 0.75 : 0.35; }, { fx: 'iron.shatter' });

const bashan = ultimate(S, 'bs.bashan', 'Wall of Sound', 80, 45, ['red', 'stance'],
  (lv) => T`${v(lv, [6, 8])}s: the Red costs 10% as much {line} and hits +${pct(v(lv, [0.5, 0.6]))}. Each second: ${v(lv, [0.7, 0.85])} damage, 2.5 {guard} damage, +1 Grit.`,
  (c, lv) => { c.buff('bs.bawang', t('Wall of Sound'), v(lv, [6, 8]), { mods: { redMul: { add: v(lv, [0.5, 0.6]) }, strength: { mul: 0.8 } } }); c.time(0.5, 0.5); c.fx('iron.field', 1.5); },
  (c) => (isTech(moving(c), 'still', 'bow', 'tune') ? 0 : broken(c) ? 0.8 : 0.6), 'iron.field');

// ───── 被动 ─────
const passives: Passive[] = [
  passive(S, 'bs.yingkang', 'Not Moving', (lv) => plus(t('Side run, heavy move? Stay in the Red as it hits. No {lean} needed.'), lv > 1 ? t('6 {guard} damage, wider timing, +2 Grit, +2 {line}.') : t('3 {guard} damage.')), {
    tags: ['alt'], bot: { tension: [0.8, 0.95] },
    hooks: {
      move(_c, m, lv) { if (has(m, 'lateral', 'heavy') && !has(m, 'fake', 'electric')) { (m.alts ??= []).push('hold'); if (lv > 1) m.ease = Math.max(m.ease ?? 1, 1.2); } },
      judge(c, e, lv) { if (e.via === 'hold' && e.grade !== 'miss') { c.posture(3 * lv, 'bs.yingkang'); if (lv > 1) { add(c, 'beng', 2); c.heal(2); } } },
    },
  }),
  passive(S, 'bs.qianjun', 'Kick Pedal', (lv) => T`Every 3s in the Red: ${v(lv, [0.25, 0.42])} damage and ${v(lv, [1.5, 3])} {guard} damage.`, {
    hooks: { tick(c, dt, lv) { if (inRed(c) && !broken(c) && every(c, 'q', dt, 3)) { c.damage(v(lv, [0.25, 0.42]), 'bs.qianjun', { tags: [S] }); c.posture(v(lv, [1.5, 3]), 'bs.qianjun'); c.fx('iron.burst', 0.4); } } },
  }),
  passive(S, 'bs.laojian', 'Thick Skin', (lv) => T`The Red costs ${pct(v(lv, [0.17, 0.32]))} less {line}. Misses in the Red hurt ${pct(v(lv, [0.12, 0.24]))} less.`, {
    mods: (lv) => ({ redCost: { mul: v(lv, [0.83, 0.68]) } }),
    hooks: { modHurt(c, d, lv) { if (d.src === 'miss' && inRed(c)) d.amount *= 1 - v(lv, [0.12, 0.24]); } },
  }),
  passive(S, 'bs.jieli', 'Worth It', (lv) => T`Every miss gives ${v(lv, [2, 3])} Grit, then 6s of +${pct(v(lv, [0.09, 0.16]))} damage and 15% faster {reel}.`, {
    hooks: { fail(c, _e, lv) { add(c, 'beng', v(lv, [2, 3])); c.buff('bs.jieli', t('Worth It'), 6, { mods: { power: { mul: 1 + v(lv, [0.09, 0.16]) }, reel: { mul: 1.15 } } }); } },
  }),
  passive(S, 'bs.beishui', 'Last String', (lv) => T`+${pct(v(lv, [0.07, 0.13]))} damage when you're under 60% {line}. Double that under 30%.`, {
    hooks: { modDamage(c, d, lv) { const h = hpf(c); if (h < 0.6) d.inc += v(lv, [0.07, 0.13]) * (h < 0.3 ? 2 : 1); } },
  }),
  passive(S, 'bs.qiaoshan', 'Knock Knock', (lv) => T`{strike} in the Red: +${v(lv, [2.2, 3.6])} {guard} damage, once every 1.2s. With 5 Grit it also adds 1 Stage Fright.`, {
    bot: { strikeEvery: 1.6 },
    hooks: { strike(c, e, lv) { if (!e.broken && inRed(c) && icd(c, 'k', 1.2)) { c.posture(v(lv, [2.2, 3.6]), 'bs.qiaoshan'); if (res(c, 'beng') >= 5) c.status('fear', 1); } } },
  }),
  passive(S, 'bs.pofu', 'Smash the Guitar', (lv) => T`On BREAK: ${v(lv, [0.6, 1.1])} damage, +${v(lv, [3, 6])} {line}, +${v(lv, [3, 5])} Grit. BREAKs last ${pct(v(lv, [0.08, 0.15]))} longer.`, {
    mods: (lv) => ({ breakDur: { mul: 1 + v(lv, [0.08, 0.15]) } }),
    hooks: { break(c, lv) { add(c, 'beng', v(lv, [3, 5])); c.damage(v(lv, [0.6, 1.1]), 'bs.pofu', { tags: [S] }); c.heal(v(lv, [3, 6])); c.fx('iron.burst', 1); } },
  }),
  passive(S, 'bs.juechu', 'Not Today', (lv) => T`Once a fight, when the line would snap: +${v(lv, [12, 24])} {line}, full Grit, and nothing hurts it for ${v(lv, [3, 5])}s.`, {
    hooks: { snap(c, lv) { if (c.mem.used) return false; c.mem.used = 1; c.after(0.02, (k) => { k.heal(v(lv, [12, 24]), true); }); c.buff('bs.shengji', t('Not Today'), v(lv, [3, 5])); add(c, 'beng', 10); c.fx('iron.shield', 1.5); return true; } },
  }),
  passive(S, 'bs.odile', 'Blown Speaker', (lv) => T`At 10 Grit the speaker goes: ${v(lv, [1.2, 2])} damage, ${v(lv, [5, 9])} {guard} damage. You keep 4 Grit.`, {
    hooks: { tick(c, _dt, lv) { if (res(c, 'beng') >= 9.99 && icd(c, 'b', 1)) { spend(c, 'beng', 6); c.damage(v(lv, [1.2, 2]), 'bs.odile', { tags: [S], crit: 'roll' }); c.posture(v(lv, [5, 9]), 'bs.odile'); c.fx('iron.shatter', 0.7); } } },
  }),
];

const heart = passive(S, 'bs.heart', 'Pay Me Later', () => plus(t('Past 100% tension your {line} pays 3s later, 20% off. A BREAK halves the bill.'), t('Tighter hits harder, up to +45%.')), {
  tags: ['heart'], max: 1, bot: { tension: [0.86, 1.06] },
  hooks: {
    modHurt(c, d) { if (d.src === 'over') { c.mem.debt = (c.mem.debt ?? 0) + d.amount * 0.8; if (!c.mem.at) c.mem.at = c.s.t + 3; d.amount = 0; } },
    tick(c) { if (c.mem.at && c.s.t >= c.mem.at) { const x = c.mem.debt ?? 0; c.mem.debt = 0; c.mem.at = 0; if (x > 0.5) { c.hurt(x, 'debt', [S]); c.fx('iron.shatter', 0.6); } } },
    break(c) { c.mem.debt = (c.mem.debt ?? 0) * 0.5; },
    modDamage(c, d) { d.more *= 1 + 0.45 * clamp((c.s.line.tension - 0.72) / 0.36); },
  },
});


export const HEAVY = pack(S, {
  name: t('Heavy|~style'), motto: 'A line is loudest right before it breaks.', color: '#c8452e', ink: '#5a1a10',
  desc: 'Fight in the Red. Tension builds Grit, Grit hits hard, and your {line} pays for it. Know when to let go.',
  like: ['pluck', 'pump', 'breath'], hate: ['bow', 'still', 'track'],
  fear: 'Jumpers, zappers, anyone who makes you let go. Let go and the Grit leaks out. Fish that dig in are lunch.',
  routes: [
    { name: 'Living in the Red', text: 'Dig In as Boil Over, Thick Skin and the Core. Stay above 90% and let Blown Speaker go off on its own.', core: ['bs.juding', 'bs.laojian', 'bs.odile', 'bs.heart'] },
    { name: 'One Bar Left', text: 'Drop under 30% {line} on purpose. Last String doubles, Running on Empty hits, Not Today catches you.', core: ['bs.buzhou', 'bs.beishui', 'bs.juechu', 'bs.jieli'] },
    { name: 'Break Stuff', text: 'Not Moving, Knock Knock and Floor Tom only care about {guard}. Smash the Guitar pays you back.', core: ['bs.yingkang', 'bs.hanyue', 'bs.qiaoshan', 'bs.pofu'] },
  ],
}, core, [juding, pishan, hanyue, tiesuo, buzhou], passives, heart, bashan);
