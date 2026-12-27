// Mashup（两派合奏）28 组：任意两派各投 8 点可用，各投 16 点升二阶，全身只能装一个。
// 每组都把两派的资源拧到一起，而不是各加各的。
import type { FightCtx, Hooks, Passive, StatMods } from '../sim/fight/api';
import type { SchoolId } from '../core/types';
import { SCHOOLS } from '../core/types';
import { P, T, t } from '../i18n';
import { add, broken, every, fighting, icd, inRed, pct, plus, res, spend, v, whole, windAlong } from './schools/_kit';
import type { ResId } from './schools/_kit';
import { bolt } from './schools/volt';
import { frozen } from './schools/frost';
import { giving } from './schools/flow';
import { clans, sic } from './schools/crew';
import { gadgetsOn } from './schools/rig';
import { missing } from './schools/remix';
import { echo, lastSong } from './songs';

const B: Passive[] = [];
const bond = (a: SchoolId, b: SchoolId, name: string, desc: (lv: number) => string, hooks: Hooks, mods?: (lv: number) => StatMods) => { B.push({ id: bondId(a, b), name, school: [a, b], max: 2, tags: ['bond'], desc, hooks, mods }); };
export const bondId = (a: SchoolId, b: SchoolId) => { const [x, y] = SCHOOLS.indexOf(a) < SCHOOLS.indexOf(b) ? [a, b] : [b, a]; return `bond.${x}.${y}`; };
const D = (c: FightCtx, d: number, id: string, tags: string[] = []) => c.damage(d, 'bond.' + id, { tags: ['bond', ...tags] });
const G = (c: FightCtx, d: number, id: string) => { if (!broken(c)) c.posture(d, 'bond.' + id); };
/** 资源净流出的量：两次之间减少了多少 */
const drained = (c: FightCtx, id: ResId) => { const now = res(c, id), was = c.mem['r' + id] ?? now; c.mem['r' + id] = now; return Math.max(0, was - now); };
const isGad = (t: string[]) => t.includes('gadget') && !t.includes('ult');

bond('heavy', 'flow', 'Rock the Boat', (lv) => T`{give}: every 0.5s, 1 Grit turns into ${v(lv, [8, 12])} Tide and ${v(lv, [0.3, 0.45])} damage. Every 20 Tide that crashes back makes 1 Grit.`, {
  tick(c, dt, lv) { if (!fighting(c)) return; if (giving(c)) { if (res(c, 'beng') >= 1 && every(c, 'g', dt, 0.5)) { spend(c, 'beng', 1); add(c, 'chao', v(lv, [8, 12])); D(c, v(lv, [0.3, 0.45]), 'shanshui'); } drained(c, 'chao'); } else { const k = whole(c, 'b', drained(c, 'chao') / 20); if (k) add(c, 'beng', k); } },
});
bond('heavy', 'volt', 'Loud and Live', (lv) => T`{strike} in the Red: 1 Grit becomes ${v(lv, [2, 3])} Charge and a small bolt, ${v(lv, [0.48, 0.76])} damage. Once a second.`, {
  strike(c, _e, lv) { if ((inRed(c) || broken(c)) && res(c, 'beng') >= 1 && icd(c, 's', 1)) { spend(c, 'beng', 1); c.status('charge', v(lv, [2, 3])); D(c, v(lv, [0.48, 0.76]), 'benglei', ['thunder']); c.fx('thunder.burst', 0.5); } },
});
bond('heavy', 'frost', 'Cold Hard Rock', (lv) => T`The Red adds 1 Chill every ${v(lv, [1.5, 1.1])}s. When it freezes, each Grit does ${v(lv, [0.22, 0.34])} damage, ${v(lv, [0.8, 1.2])} {guard} damage. Half stays.`, {
  tick(c, dt, lv) { if (inRed(c) && fighting(c) && every(c, 'c', dt, v(lv, [1.5, 1.1]))) c.status('chill', 1); },
  frozen(c, lv) { const n = res(c, 'beng'); if (n < 1) return; spend(c, 'beng', n / 2); D(c, n * v(lv, [0.22, 0.34]), 'bingchuan', ['ice']); G(c, n * v(lv, [0.8, 1.2]), 'bingchuan'); c.fx('ice.shatter', 1.4); },
});
bond('heavy', 'crew', 'Mosh Pit', (lv) => T`In the Red, Bandmates bite again: ${v(lv, [0.22, 0.36])} damage, +0.5 Grit, every 0.5s. The Red costs ${pct(v(lv, [0.12, 0.2]))} less {line}.`, {
  companion(c, _e, lv) { if ((inRed(c) || broken(c)) && icd(c, 'q', 0.5)) { D(c, v(lv, [0.22, 0.36]), 'quhu', ['companion']); add(c, 'beng', 0.5); } },
}, (lv) => ({ redCost: { mul: 1 - v(lv, [0.12, 0.2]) } }));
bond('heavy', 'drift', 'Heavy Weather', (lv) => T`The Red adds ${v(lv, [4, 6])} Tailwind a second. At 80, spend 40: ${v(lv, [0.9, 1.4])} damage, ${v(lv, [4, 7])} {guard} damage, +3 Grit.`, {
  tick(c, dt, lv) { if (!fighting(c)) return; if (inRed(c)) add(c, 'feng', v(lv, [4, 6]) * dt); if (res(c, 'feng') >= 80 && icd(c, 'y', 6)) { spend(c, 'feng', 40); D(c, v(lv, [0.9, 1.4]), 'shanyu', ['wind']); G(c, v(lv, [4, 7]), 'shanyu'); add(c, 'beng', 3); c.fx('wind.rain', 1); } },
});
bond('heavy', 'rig', 'Turn It to Eleven', (lv) => T`Gadgets used in the Red: 0.2 damage, +${v(lv, [0.06, 0.095])} for each Grit you have. Then +2 Grit.`, {
  skill(c, e, lv) { if (isGad(e.tags) && (inRed(c) || broken(c))) { D(c, 0.2 + res(c, 'beng') * v(lv, [0.06, 0.095]), 'kaishan', ['gadget']); add(c, 'beng', 2); c.fx('fire.burst', 0.8); } },
});
bond('heavy', 'remix', 'Volume War', (lv) => T`Every Riff: +1 Grit. A Riff in the Red also spends 2 Grit to play again at ${pct(v(lv, [0.4, 0.6]))} power.`, {
  song(c, e, lv) { if (e.echo) return; add(c, 'beng', 1); if ((inRed(c) || broken(c)) && res(c, 'beng') >= 2) { spend(c, 'beng', 2); c.after(0.4, (k) => echo(k, e.id, v(lv, [0.4, 0.6]))); c.fx('iron.ring', 1); } },
});
bond('flow', 'volt', 'Puddle Jumper', (lv) => T`Answer with 15 Tide or more: spend 15 for ${v(lv, [0.5, 0.8])} damage and ${v(lv, [3, 5])} fresh Charge. Every {strike}: +1.5 Tide.`, {
  counter(c, _e, lv) { if (res(c, 'chao') >= 15) { spend(c, 'chao', 15); D(c, v(lv, [0.5, 0.8]), 'shuiyin', ['thunder']); c.after(0.35, (k) => k.status('charge', v(lv, [3, 5]))); c.fx('thunder.trail', 1); } }, strike(c) { if (icd(c, 's', 0.5)) add(c, 'chao', 1.5); },
});
bond('flow', 'frost', 'Freeze, Thaw, Repeat', (lv) => T`{give}: every 0.5s 1 Chill melts into ${v(lv, [6, 9])} Tide, ${v(lv, [0.28, 0.44])} damage. {reel} at 50 Tide: 1 Chill every ${v(lv, [2, 1.4])}s. Freeze: +${v(lv, [12, 20])} Tide.`, {
  tick(c, dt, lv) { if (!fighting(c)) return; if (giving(c)) { if (c.stacks('chill') > 0 && every(c, 'm', dt, 0.5)) { c.consume('chill', 1); add(c, 'chao', v(lv, [6, 9])); D(c, v(lv, [0.28, 0.44]), 'bingxiao', ['ice']); c.fx('water.trail', 0.4); } } else if (c.input.reel && res(c, 'chao') >= 50 && every(c, 'n', dt, v(lv, [2, 1.4]))) c.status('chill', 1); },
  frozen(c, lv) { add(c, 'chao', v(lv, [12, 20])); },
});
bond('flow', 'crew', 'Just Add Water', (lv) => T`At 30 Tide, Bandmates are ${pct(v(lv, [0.2, 0.34]))} stronger. Every time one acts: +${v(lv, [2.5, 4])} Tide.`, {
  companion(c, _e, lv) { add(c, 'chao', v(lv, [2.5, 4])); }, tick(c, _d, lv) { if (res(c, 'chao') >= 30 && icd(c, 't', 0.9)) c.buff('bond.deshui', t('Just Add Water'), 1.2, { mods: { companion: { mul: 1 + v(lv, [0.2, 0.34]) } } }); },
});
bond('flow', 'drift', 'Endless Summer', (lv) => T`{give}: +${v(lv, [6, 10])} Tailwind a second. {lean} with the wind: +${v(lv, [1.6, 2.6])} Tide a second. Both at 40: +${pct(v(lv, [0.14, 0.24]))} damage.`, {
  tick(c, dt, lv) { if (!fighting(c)) return; if (giving(c)) add(c, 'feng', v(lv, [6, 10]) * dt); if (windAlong(c) > 0.3) add(c, 'chao', v(lv, [1.6, 2.6]) * dt); }, modDamage(c, d, lv) { if (res(c, 'feng') >= 40 && res(c, 'chao') >= 40) d.inc += v(lv, [0.14, 0.24]); },
});
bond('flow', 'rig', 'Car Wash', (lv) => T`Every ${v(lv, [60, 42])} Tide that crashes back is +1 use on every gadget. Each gadget use: +${v(lv, [8, 12])} Tide, ${v(lv, [0.12, 0.2])} damage.`, {
  tick(c, _d, lv) { const k = whole(c, 'w', drained(c, 'chao') / v(lv, [60, 42])); if (k) { c.charge('gadget', k); c.fx('wood.ring', 0.6); } }, skill(c, e, lv) { if (isGad(e.tags)) { add(c, 'chao', v(lv, [8, 12])); D(c, v(lv, [0.12, 0.2]), 'shuidui', ['gadget']); } },
});
bond('flow', 'remix', 'Beach Mix', (lv) => T`Every Riff: +${v(lv, [8, 12])} Tide. At 40 Tide it also spends 15: ${v(lv, [0.6, 0.95])} damage, 1 Dizzy, 2 m closer.`, {
  song(c, e, lv) { if (e.echo) return; if (res(c, 'chao') >= 40) { spend(c, 'chao', 15); D(c, v(lv, [0.6, 0.95]), 'liushang', ['song']); c.status('drunk', 1); c.pull(2); c.fx('water.ring', 1); } add(c, 'chao', v(lv, [8, 12])); },
});
bond('volt', 'frost', 'Thundersnow', (lv) => T`When the fish freezes, its Charge goes off, ${v(lv, [0.26, 0.36])} damage each, and ${v(lv, [5, 7])} new ones appear. Every answer: 1 Chill.`, {
  frozen(c, lv) { const n = c.consume('charge'); if (n) bolt(c, n * v(lv, [0.26, 0.36]), n * 0.6, 'bond.donglei', ['bond'], 1.2); c.status('charge', v(lv, [5, 7])); }, counter(c) { c.status('chill', 1); },
});
bond('volt', 'crew', 'Buzz Band', (lv) => plus(T`Every Bandmate turn adds ${v(lv, [0.45, 0.7])} Charge.`, P(v(lv, [1, 2]), 'Answer a move and {0} Bandmate bites right away.', 'Answer a move and {0} Bandmates bite right away.')), {
  companion(c, _e, lv) { const k = whole(c, 'z', v(lv, [0.45, 0.7])); if (k) c.status('charge', k); }, counter(c, _e, lv) { sic(c, v(lv, [1, 2])); c.fx('thunder.chain', 0.7); },
});
bond('volt', 'drift', 'Storm Chasers', (lv) => T`At 50 Tailwind, {strike} adds ${v(lv, [0.4, 0.7])} Charge. Answers: +8 Tailwind, and at 90 a bolt for half of it: ${v(lv, [1.5, 2.3])} damage.`, {
  strike(c, _e, lv) { if (res(c, 'feng') >= 50 && icd(c, 's', 0.6)) { const k = whole(c, 'z', v(lv, [0.4, 0.7])); if (k) c.status('charge', k); } },
  counter(c, _e, lv) { if (add(c, 'feng', 8) >= 90) { spend(c, 'feng', 45); bolt(c, v(lv, [1.5, 2.3]), 5, 'bond.fenglei', ['bond'], 1.4); } },
});
bond('volt', 'rig', 'Do Not Touch', (lv) => T`Gadgets burn up to 6 Charge for ${v(lv, [0.2, 0.31])} damage each. A gadget in the water adds 1 Charge every ${v(lv, [3, 2])}s.`, {
  skill(c, e, lv) { if (!isGad(e.tags)) return; const n = c.consume('charge', 6); if (n) { D(c, n * v(lv, [0.2, 0.31]), 'yinxin', ['gadget', 'thunder']); c.fx('fire.burst', 0.8); } }, tick(c, dt, lv) { if (fighting(c) && gadgetsOn(c).length && every(c, 'l', dt, v(lv, [3, 2]))) c.status('charge', 1); },
});
bond('volt', 'remix', /* tl: 仿 drum and bass（鼓打贝斯） */ 'Drum and Boom', (lv) => T`Every {strike} in a Riff: ${v(lv, [0.2, 0.34])} damage, ${v(lv, [1.5, 2.5])} Charge. Answers replay your last Riff at ${pct(v(lv, [0.42, 0.62]))}, every 5s.`, {
  song(c, e, lv) { if (e.echo) return; const n = (c.loadout.songs.find((s) => s.id === e.id)?.seq ?? []).filter((x) => x === 3).length, k = whole(c, 'z', n * v(lv, [1.5, 2.5])); if (n) D(c, n * v(lv, [0.2, 0.34]), 'wafu', ['thunder', 'music']); if (k) c.status('charge', k); },
  counter(c, _e, lv) { const s = lastSong(c); if (s && icd(c, 'e', 5)) c.after(0.3, (k) => echo(k, s, v(lv, [0.42, 0.62]))); },
});
bond('frost', 'crew', 'Snowball Squad', (lv) => T`Every ${v(lv, [3, 2])} Bandmate turns: 1 Chill. When it freezes, everybody bites, with +${v(lv, [0.24, 0.38])} damage while it's Frozen.`, {
  companion(c, _e, lv) { if (frozen(c) && icd(c, 'q', 0.5)) D(c, v(lv, [0.24, 0.38]), 'frozenshrimp', ['companion']); if (whole(c, 'n', 1 / v(lv, [3, 2]))) c.status('chill', 1); }, frozen(c) { c.order('all', 'bite'); c.fx('spirit.burst', 1); },
});
bond('frost', 'drift', 'Wind Chill', (lv) => T`At 40 Tailwind: 1 Chill every ${v(lv, [1.9, 1.3])}s. When the fish freezes: ${v(lv, [1.8, 2.8])} damage and +${v(lv, [15, 25])} Tailwind.`, {
  tick(c, dt, lv) { if (fighting(c) && res(c, 'feng') >= 40 && every(c, 'c', dt, v(lv, [1.9, 1.3]))) c.status('chill', 1); }, frozen(c, lv) { add(c, 'feng', v(lv, [15, 25])); D(c, v(lv, [1.8, 2.8]), 'shuofeng', ['ice', 'wind']); c.fx('wind.rain', 1); },
});
bond('frost', 'rig', 'Ice Fishing', (lv) => T`Gadgets do +${v(lv, [0.1, 0.15])} damage per Chill on the fish (Frozen counts as 12) and add ${v(lv, [1, 2])} Chill.`, {
  skill(c, e, lv) { if (!isGad(e.tags)) return; const n = frozen(c) ? 12 : c.stacks('chill'); if (n) D(c, n * v(lv, [0.1, 0.15]), 'zaobing', ['gadget', 'ice']); c.status('chill', v(lv, [1, 2])); },
});
bond('frost', 'remix', 'Chillwave', (lv) => T`Every Riff: ${v(lv, [1, 2])} Chill. If it's Frozen, the Riff plays again at ${pct(v(lv, [0.5, 0.75]))}. Freezing it replays your last one at ${pct(v(lv, [0.3, 0.45]))}.`, {
  song(c, e, lv) { if (e.echo) return; if (frozen(c)) c.after(0.4, (k) => echo(k, e.id, v(lv, [0.5, 0.75]))); else c.status('chill', v(lv, [1, 2])); }, frozen(c, lv) { const s = lastSong(c); if (s) c.after(0.3, (k) => echo(k, s, v(lv, [0.3, 0.45]))); },
});
bond('crew', 'drift', 'Frequent Fliers', (lv) => T`Every Bandmate turn: +${v(lv, [2.5, 4])} Tailwind. At 85, spend 35: everybody bites, plus ${v(lv, [0.3, 0.45])} damage per Bandmate.`, {
  companion(c, _e, lv) { if (c.depth <= 1) add(c, 'feng', v(lv, [2.5, 4])); }, tick(c, _d, lv) { if (fighting(c) && res(c, 'feng') >= 85 && icd(c, 'a', 5)) { spend(c, 'feng', 35); c.order('all', 'bite'); D(c, v(lv, [0.3, 0.45]) * Math.min(5, c.s.companions.length), 'yuyan', ['companion', 'wind']); c.fx('wind.chain', 1); } },
});
bond('crew', 'rig', 'Robot Fish', (lv) => T`With a gadget out: one bonk every ${v(lv, [4.5, 3.2])}s, ${v(lv, [0.45, 0.65])} damage, +1 Sync. Use a gadget and a Bandmate bites too.`, {
  tick(c, dt, lv) { if (fighting(c) && gadgetsOn(c).length && every(c, 'k', dt, v(lv, [4.5, 3.2]))) { D(c, v(lv, [0.45, 0.65]), 'muyu', ['companion', 'gadget']); add(c, 'mo', 1); c.fx('wood.ring', 0.6); } }, skill(c, e) { if (isGad(e.tags)) sic(c, 1); },
});
bond('crew', 'remix', 'Karaoke Night', (lv) => plus(P(v(lv, [1, 2]), 'Every Riff gets {0} Bandmate to bite.', 'Every Riff gets {0} Bandmates to bite.'), T`It also does ${v(lv, [0.12, 0.19])} damage per fish family on your side.`), {
  song(c, e, lv) { if (e.echo) return; sic(c, v(lv, [1, 2])); D(c, 0.1 + clans(c) * v(lv, [0.12, 0.19]), 'chuting', ['song', 'companion']); },
});
bond('drift', 'rig', 'Wind-Up Toys', (lv) => T`Every ${v(lv, [70, 50])} Tailwind you build is +1 use on every gadget. At 50 or more, gadgets do +${v(lv, [0.8, 1.25])} damage.`, {
  tick(c, _d, lv) { const now = res(c, 'feng'), g = Math.max(0, now - (c.mem.f ?? now)); c.mem.f = now; const k = whole(c, 'm', g / v(lv, [70, 50])); if (k) c.charge('gadget', k); }, skill(c, e, lv) { if (isGad(e.tags) && res(c, 'feng') >= 50) { D(c, v(lv, [0.8, 1.25]), 'liuma', ['gadget', 'wind']); c.fx('wood.trail', 0.6); } },
});
bond('drift', 'remix', 'Windows Down', (lv) => T`Every Riff: +${v(lv, [7, 11])} Tailwind. At 50 or more it also does ${v(lv, [0.5, 0.8])} damage and pulls 1.5 m.`, {
  song(c, e, lv) { if (e.echo) return; if (add(c, 'feng', v(lv, [7, 11])) >= 50) { D(c, v(lv, [0.5, 0.8]), 'rusong', ['song', 'wind']); c.pull(1.5); c.fx('wind.ring', 0.8); } },
});
bond('rig', 'remix', 'Drum Machine', (lv) => T`Every ${v(lv, [3, 2])} Riffs: +1 use on every gadget. Every gadget use plays the next note of your Riff and does ${v(lv, [0.28, 0.45])} damage.`, {
  song(c, e, lv) { if (e.echo) return; c.mem.n = (c.mem.n ?? 0) + 1; if (c.mem.n >= v(lv, [3, 2])) { c.mem.n = 0; c.charge('gadget', 1); c.fx('gold.ring', 0.6); } },
  skill(c, e, lv) { if (!isGad(e.tags)) return; D(c, v(lv, [0.28, 0.45]), 'bianzhong', ['gadget', 'song']); const m = missing(c, 5); c.note(m ? m[0]! : 3); },
});
export const BONDS = B;
export const BOND_NEED = [8, 16] as const;
