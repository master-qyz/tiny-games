// Crew：伴奏鱼上阵。咬、护线、合唱；连钓里被吃掉的活饵变成 Echo，继续替你打。
import type { FightCtx, Passive } from '../../sim/fight/api';
import type { Clan, SpeciesId } from '../../core/types';
import { SPECIES } from '../species';
import { absorb, active, add, broken, every, fighting, hpf, icd, isTech, lines, lvOf, moving, pack, passive, pct, plus, plv, res, spend, stamLeft, ultimate, v, has } from './_kit';
const S = 'crew' as const;
import { T, t } from '../../i18n';
export const clans = (c: FightCtx) => new Set(c.s.companions.map((x) => x.clan)).size;
/** 让 n 条役鱼各出一手（按场上次序轮着来） */
export const sic = (c: FightCtx, n = 1, act: 'bite' | 'guard' | 'sing' = 'bite', not?: string) => { const l = c.s.companions.filter((x) => x.uid !== not); let k = 0; for (let i = 0; i < Math.min(n, l.length); i++) { c.mem.turn = ((c.mem.turn ?? 0) + 1) % l.length; k += c.order(l[c.mem.turn]!.uid, act); } return k; };
/** 每个族类挑一条代表，唤鱼灵时用；优先中等体型 */
const envoy = (cl: Clan): SpeciesId | undefined => SPECIES.filter((s) => s.clan === cl && s.tier <= 6).sort((a, b) => b.tier - a.tier)[0]?.id;
const ghost = (c: FightCtx, sp: SpeciesId, dur: number, lv = 5) => { const g = c.summon({ sp, dur, lv, ghost: true }); if (g) c.fx('spirit.ring', 0.8); return g; };

const core: Passive = {
  id: 'bl.core', name: 'Basics: Sync', school: S, max: 3, tags: ['core'],
  desc: (lv) => lines(t('Bandmates acting and you answering both add Sync. At 8, everybody bites at once.'),
    t('No Bandmate? A sardine Echo shows up to help.'),
    T`In a chain, the fish that got swallowed comes back as an Echo for ${v(lv, [20, 28, 36])}s.`,
    t('Crowded deck: misses hurt 35% more. Bandmates bite 65% softer while the fish digs in, puffs up or zaps.')),
  bot: { tension: [0.45, 0.78] },
  hooks: {
    start(c) { if (!c.loadout.companions.length) ghost(c, 'sardine', 9999, 4); },
    companion(c, e) {
      if (c.depth <= 1) add(c, 'mo', 1);
      if (c.buffStacks('bl.yumo')) c.heal(1);
      if (c.buffStacks('bl.sihao') && e.act === 'bite') c.status('bleed', 1);
    },
    counter(c) { add(c, 'mo', 1); },
    tick(c, dt) {
      if (fighting(c) && res(c, 'mo') >= 8 && icd(c, 'all', 2)) { spend(c, 'mo'); c.order('all', 'bite'); c.fx('spirit.burst', 1); }
      if (c.buffStacks('bl.wanyu') && every(c, 'w', dt, 1.6)) c.order('all', 'bite');
    },
    modDamage(c, d) { if (d.src.startsWith('comp:') && isTech(moving(c), 'pluck', 'pump', 'still', 'breath')) d.more *= 0.35; else if (d.src.startsWith('comp:') && c.buffStacks('shi.down')) d.more *= 0.6; else if (d.src.startsWith('comp:') && c.buffStacks('shi.up')) d.more *= 1.25; },
    chain(c, e, lv) { ghost(c, e.eaten.id, plv(c, 'bl.fanbu') ? 9999 : v(lv, [20, 28, 36]), 5 + 3 * plv(c, 'bl.fanbu')); },
    modHurt(c, d) {
      if (d.src === 'miss') d.amount *= 1.35;
      if (d.src === 'cost' || d.src === 'debt' || !c.buffStacks('bl.yuli')) return;
      const k = absorb(d, c.mem.sh ?? 0); c.mem.sh = (c.mem.sh ?? 0) - k; if (k > 1) c.mem.hit = 1;
    },
    skill(c, e) { if (e.id === 'bl.yuli') c.mem.sh = v(lvOf(c, 'bl.yuli') || 2, [22, 28, 24, 32]); },
  },
};
const base = core.hooks!.tick!;
core.hooks!.tick = (c, dt, lv) => {
  base(c, dt, lv);
  if (c.mem.hit) { c.mem.hit = 0; const l = lvOf(c, 'bl.yuli'); if (l === 3) sic(c, 2); if (l === 4) c.jin(4); if ((c.mem.sh ?? 0) <= 0.01) c.unbuff('bl.yuli'); }
};

// ───── 主动 ─────
const haoling = active(S, 'bl.haoling', 'All Together Now', ['Loud Bunch', 'Group Hug'], 20, 8, ['companion', 'damage'],
  (lv) => plus(T`Everyone in the band goes at once, plus ${v(lv, [0.8, 1, 0.8, 0.7])} damage from you.`,
    lv === 3 ? t('For 6s every bite adds 1 Rattled.') : lv === 4 ? t('Nobody leaves: 2 Tangled, +3 Sync.') : ''),
  (c, lv) => { c.damage(v(lv, [0.8, 1, 0.8, 0.7]), 'bl.haoling', { tags: [S, 'skill', 'companion'] }); if (lv === 3) c.buff('bl.sihao', t('Loud Bunch'), 6); c.order('all', 'bite'); if (lv === 4) { c.status('snare', 2); add(c, 'mo', 3); } c.fx('spirit.trail', 1); },
  (c) => (broken(c) ? 0.95 : 0.4 + 0.12 * c.s.companions.length), { fx: 'spirit.trail' });

const yuli = active(S, 'bl.yuli', 'Fish Wall', ['Shove Back', 'Unbothered'], 35, 14, ['companion', 'guard'],
  (lv) => plus(T`For 10s your Bandmates stand in front of the line and take up to ${v(lv, [22, 28, 24, 32])} damage for it.`,
    lv === 3 ? t('Every hit they take, 2 of them bite back.') : lv === 4 ? t('+4 {hype} for every hit they take.') : ''),
  (c) => { c.buff('bl.yuli', t('Fish Wall'), 10); c.order('all', 'guard'); c.fx('spirit.shield', 1.2); },
  (c) => (c.buffStacks('bl.yuli') || broken(c) ? 0 : has(moving(c), 'heavy') ? 0.9 : hpf(c) < 0.65 ? 0.7 : moving(c) ? 0.45 : 0.2), { fx: 'spirit.shield' });

const xiangru = active(S, 'bl.xiangru', 'Water Break', ['Goodbye Hug', 'Refill Station'], 35, 16, ['companion', 'heal'],
  (lv) => (lv === 3 ? t('Spend all your Sync: +1.6 {line} and +2.5 {hype} each. Save up before you say goodbye.')
    : lv === 4 ? t('+3 {line}. For 10s, every time a Bandmate acts you get 1 more.') : T`+${v(lv, [9, 12])} {line}, ${v(lv, [10, 16])} less Slip, +2 Sync.`),
  (c, lv) => { if (lv === 3) { const n = spend(c, 'mo'); if (n < 2) return false; c.heal(n * 1.6); c.jin(n * 2.5); } else if (lv === 4) { c.heal(3); c.buff('bl.yumo', t('Refill Station'), 10); } else { c.heal(v(lv, [9, 12])); c.unhook(-v(lv, [10, 16])); add(c, 'mo', 2); } c.fx('spirit.rain', 0.8); },
  (c) => { const h = hpf(c); if (h > 0.85) return 0; return lvOf(c, 'bl.xiangru') === 3 ? (res(c, 'mo') >= 6 ? 1.05 - h * 0.6 : 0) : 1.1 - h; }, { fx: 'spirit.rain' });

const yinling = active(S, 'bl.yinling', 'Tribute Act', ['Double Act', 'Reunion Tour'], 35, 16, ['companion', 'summon'],
  (lv) => (lv === 3 ? t('Two Echoes join you for 9s. They look just like the fish. It has no idea who to fight. 1 damage.')
    : lv === 4 ? t('The last fish swallowed in this chain comes back grumpy for 20s and bites first. No chain? An Echo of this one. 1 damage.')
      : T`An Echo of the fish itself plays for your side for ${v(lv, [12, 15])}s. 1 damage on arrival.`),
  (c, lv) => {
    const me = c.s.fish.inst.sp, last = c.s.chain.links[c.s.chain.links.length - 1]?.inst.sp ?? me;
    const g = lv === 4 ? ghost(c, last, 20, 13) : ghost(c, me, v(lv, [12, 15, 9]), 8); if (!g) return false;
    if (lv === 3) ghost(c, me, 9, 8); if (lv === 4) c.order(g.uid, 'bite'); c.damage(1, 'bl.yinling', { tags: [S, 'skill', 'companion'] });
  },
  (c) => (stamLeft(c) < 0.12 ? 0 : 0.62), { fx: 'spirit.beam' });

const F = { n: [12, 14, 14, 12], d: [0.24, 0.26, 0.22, 0.24] };
const guojiang = active(S, 'bl.guojiang', 'Feeding Frenzy', ['Nibble Nibble', 'Last Push'], 50, 22, ['companion', 'damage'],
  (lv) => plus(T`A silver cloud of small fish: ${v(lv, F.n)} bites in 5s, ${v(lv, F.d)} damage each.`,
    lv === 3 ? t('Every 3rd bite adds 1 Rattled.') : lv === 4 ? t('Under 40% {stam}, each bite does 70% more.') : ''),
  (c, lv) => { const n = v(lv, F.n); for (let i = 0; i < n; i++) c.after((5 * i) / n, (k) => { k.damage(v(lv, F.d) * (lv === 4 && stamLeft(k) < 0.4 ? 1.7 : 1) * Math.sqrt(k.stats.companion), 'bl.guojiang', { tags: [S, 'skill', 'companion'], crit: 'roll' }); if (lv === 3 && i % 3 === 0) k.status('bleed', 1); if (i % 4 === 0) k.fx('spirit.rain', 0.6); }); },
  (c) => (broken(c) ? 0.95 : lvOf(c, 'bl.guojiang') === 4 && stamLeft(c) < 0.4 ? 0.9 : 0.35), { fx: 'spirit.rain' });

const ROLL: Clan[] = ['hunter', 'eel', 'bill', 'ray', 'whale', 'silver', 'bottom'];
const wanyu = ultimate(S, 'bl.wanyu', 'Full Lineup', 80, 45, ['companion', 'summon'],
  (lv) => T`${v(lv, [2, 3])} Echoes from different fish families join in. For ${v(lv, [9, 11])}s the whole band goes every 1.6s.`,
  (c, lv) => { const d = v(lv, [9, 11]), own = new Set(c.s.companions.map((x) => x.clan)); let n = v(lv, [2, 3]); for (const cl of ROLL) { if (!n) break; const sp = own.has(cl) ? undefined : envoy(cl); if (sp && ghost(c, sp, d + 1, 8)) n--; } while (n-- > 0) ghost(c, 'sardine', d + 1, 8); c.buff('bl.wanyu', t('Full Lineup'), d); c.time(0.5, 0.5); c.fx('spirit.field', 2); },
  (c) => (broken(c) ? 0.9 : 0.55), 'spirit.field');

// ───── 被动 ─────
const passives: Passive[] = [
  passive(S, 'bl.daishou', 'I Got This', (lv) => T`Miss a move and a Bandmate jumps in: 35% less {line} damage, less Slip, +2 Sync. Once every ${v(lv, [28, 22])}s.`, {
    tags: ['alt'], bot: { tension: [0.45, 0.78] },
    hooks: {
      modHurt(c, d, lv) { if (d.src === 'miss' && c.s.companions.length && c.s.t >= (c.mem.cd ?? 0)) { c.mem.cd = c.s.t + v(lv, [28, 22]); d.amount *= 0.65; c.mem.did = 1; } },
      tick(c) { if (c.mem.did) { c.mem.did = 0; sic(c, 1, 'guard'); add(c, 'mo', 2); c.unhook(-10); c.fx('spirit.shield', 1); } },
    },
  }),
  passive(S, 'bl.xunyang', 'Band Practice', (lv) => T`Bandmates are ${pct(v(lv, [0.1, 0.18]))} stronger. Snacks help.`, { mods: (lv) => ({ companion: { mul: 1 + v(lv, [0.1, 0.18]) } }) }),
  passive(S, 'bl.tongchou', 'Backing Vocals', (lv) => plus(t('Answer a move and a Bandmate bites right after you.'), lv > 1 && t('Two of them on a PERFECT.')), { hooks: { counter(c, e, lv) { sic(c, lv > 1 && e.grade === 'perfect' ? 2 : 1); } } }),
  passive(S, 'bl.xuexing', 'Rattle Rattle', (lv) => T`Every 3rd Bandmate turn adds ${v(lv, [1, 2])} Rattled. Bandmates hit a Rattled fish ${pct(v(lv, [0.06, 0.1]))} harder.`, {
    hooks: { companion(c, _e, lv) { c.mem.n = (c.mem.n ?? 0) + 1; if (c.mem.n >= 3) { c.mem.n = 0; c.status('bleed', v(lv, [1, 2])); } }, modDamage(c, d, lv) { if (c.stacks('bleed') && d.tags.includes('companion')) d.inc += v(lv, [0.06, 0.1]); } },
  }),
  passive(S, 'bl.zage', 'Mixed Bill', (lv) => T`For each fish family on your side, up to 5: +${pct(v(lv, [0.02, 0.035]))} damage and +${pct(v(lv, [0.02, 0.04]))} {hype}.`, {
    hooks: { tick(c, _d, lv) { const n = Math.min(5, clans(c)); if (n === c.mem.n) return; c.mem.n = n; c.unbuff('bl.zage'); if (n) c.buff('bl.zage', t('Mixed Bill'), 9999, { mods: { power: { mul: 1 + v(lv, [0.02, 0.035]) }, jinGain: { mul: 1 + v(lv, [0.02, 0.04]) } }, stacks: n, max: 5 }); } },
  }),
  passive(S, 'bl.fanbu', 'Friends Forever', (lv) => plus(T`Chain Echoes stay all fight and bite harder. Each link: +${v(lv, [5, 9])} {line}, ${pct(v(lv, [0.18, 0.35]))} less max {line} lost.`, T`One extra bite every ${v(lv, [12, 9])}s.`), {
    mods: (lv) => ({ chainGuard: { add: v(lv, [0.18, 0.35]) } }),
    hooks: { chain(c, _e, lv) { c.heal(v(lv, [5, 9])); }, tick(c, dt, lv) { if (fighting(c) && every(c, 'x', dt, v(lv, [12, 9]))) sic(c, 1); } },
  }),
  passive(S, 'bl.longroad', 'Bodyguards', (lv) => plus(T`First time under 30% {line}: everyone guards, full Sync, +${v(lv, [7, 12])} {line}.`, T`Also +${v(lv, [1, 1.5])} {line} every 12s.`), {
    hooks: { low(c, lv) { c.order('all', 'guard'); add(c, 'mo', 8); c.heal(v(lv, [7, 12])); c.fx('spirit.shield', 1.5); }, tick(c, dt, lv) { if (c.s.phase === 'fight' && every(c, 'l', dt, 12)) c.heal(v(lv, [1, 1.5])); } },
  }),
  passive(S, 'bl.touyu', 'Lead Singer', (lv) => T`With just 1 Bandmate, it's ${pct(v(lv, [0.3, 0.5]))} stronger. With more, they each add ${pct(v(lv, [0.03, 0.05]))}.`, {
    hooks: { start(c, lv) { const n = Math.max(1, c.loadout.companions.length); c.buff('bl.touyu', t('Lead Singer'), 9999, { mods: { companion: { mul: 1 + (n === 1 ? v(lv, [0.3, 0.5]) : n * v(lv, [0.03, 0.05])) } } }); } },
  }),
  passive(S, 'bl.yuguan', 'Pass the Mic', (lv) => T`Every ${v(lv, [5, 3])} Bandmate turns, the next one goes right away.`, {
    hooks: { companion(c, e, lv) { if (c.depth > 1) return; c.mem.n = (c.mem.n ?? 0) + 1; if (c.mem.n >= v(lv, [5, 3])) { c.mem.n = 0; sic(c, 1, 'bite', c.s.companions.length > 1 ? e.who.uid : undefined); } } },
  }),
];

const heart = passive(S, 'bl.heart', 'Everybody Solos', () => t('A Bandmate acts and up to 3 more join, 1 per extra family, every 2.5s. One family? It goes twice, every 5s.'), {
  tags: ['heart'], max: 1, bot: { tension: [0.45, 0.78] },
  hooks: { companion(c, e) { if (c.depth > 1) return; const n = clans(c); if (!icd(c, 'h', n > 1 ? 2.5 : 5)) return; if (n > 1) sic(c, Math.min(3, n - 1), 'bite', e.who.uid); else c.order(e.who.uid, 'bite'); c.fx('spirit.chain', 0.6); } },
});

export const CREW = pack(S, {
  name: t('Crew|~style'), motto: "You don't fish alone. You fish with fish.", color: '#5fae7a', ink: '#173b28',
  desc: "Fish are in your band. They bite, guard and sing. In a chain, the ones that get eaten come back to help.",
  like: ['oppose', 'track'], hate: ['pluck', 'pump', 'still', 'breath'],
  fear: 'Shells, bottom huggers and big puffers: small bites do nothing. One good zap and the whole band is on break.',
  routes: [
    { name: 'Festival', text: 'Fill the Livewell with different families. Mixed Bill and the Core: one moves, everybody moves.', core: ['bl.heart', 'bl.zage', 'bl.yuguan', 'bl.haoling'] },
    { name: 'Solo Artist', text: 'Raise one fish and spoil it. Lead Singer, Band Practice, and Backing Vocals on every answer.', core: ['bl.touyu', 'bl.xunyang', 'bl.tongchou'] },
    { name: 'Old Friends', text: 'Keep the chain going. Friends Forever keeps every Echo, and by link 5 the sea is on your side.', core: ['bl.fanbu', 'bl.yinling', 'bl.wanyu'] },
  ],
}, core, [haoling, yuli, xiangru, yinling, guojiang], passives, heart, wanyu);
