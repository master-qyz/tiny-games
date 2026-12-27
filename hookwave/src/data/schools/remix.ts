// Remix：五个动作就是五个音。按顺序凑成 Riff，Riff 就响了，像搓招一样作曲。
import type { FightCtx, Note, Passive } from '../../sim/fight/api';
import { active, add, broken, every, fighting, has, hpf, isTech, lines, lvOf, moving, pack, passive, pct, plus, res, spend, ultimate, v, whole } from './_kit';
import { echo, lastSong, rec, FATIGUE, FANYIN } from '../songs';
const S = 'remix' as const;
import { T, t } from '../../i18n';

const core: Passive = {
  id: 'zy.core', name: 'Basics: Groove', school: S, max: 3, tags: ['core'],
  desc: (lv) => lines(t('Your moves are notes. Get them in the right order and a Riff goes off. This teaches you 3.'), t('2 more Riffs at 4, 7 and 10 points.'),
    T`Each Riff: +1 Groove, up to 5, +${pct(v(lv, [0.01, 0.013, 0.016]))} damage each. 9s of silence costs 1.`, T`The same Riff again within ${FATIGUE}s is weaker.`),
  bot: { notes: [[0, 1, 3], [4, 2, 3]] },
  hooks: {
    song(c, e) {
      if (!e.echo) { add(c, 'yun', 1); c.mem.q = 0; }
      if (e.echo) return;
      if (c.buffStacks('zy.fanyin2')) { c.unbuff('zy.fanyin2'); c.after(1.2, (k) => echo(k, e.id, 0.45)); }
      if (c.buffStacks('zy.fanyin')) { c.unbuff('zy.fanyin'); if (lvOf(c, 'zy.fanyin') === 4) { c.status('drunk', 2); if (!broken(c)) c.posture(8, 'zy.fanyin'); } }
      if (c.buffStacks('zy.juexiang')) c.after(0.9, (k) => echo(k, e.id, 0.4));
    },
    note(c) { if (c.buffStacks('zy.juexiang') && fighting(c)) c.damage(0.07, 'zy.juexiang', { tags: [S, 'ult'] }); if (c.buffStacks('zy.shimian') && fighting(c)) { const l = lvOf(c, 'zy.shimian'); c.damage(v(l || 2, [0.08, 0.1, 0.08, 0.09]), 'zy.shimian', { tags: [S, 'skill'] }); if (!broken(c)) c.posture(0.6, 'zy.shimian'); if (l === 3 && whole(c, 'fear', 0.25)) { c.status('fear', 1); c.status('weak', 1); } if (l === 4) c.jin(0.8); } },
    tick(c, dt) { if (fighting(c) && res(c, 'yun') > 0 && every(c, 'q', dt, 9)) add(c, 'yun', -1); },
    modDamage(c, d, lv) { d.inc += v(lv, [0.01, 0.013, 0.016]) * res(c, 'yun'); },
    modHurt(c, d) { if (d.src === 'miss' && c.buffStacks('zy.anhun')) d.amount *= 0.5; },
  },
};

/** 按已奏的尾部，找最接近完成的曲：返回还差的音 */
export function missing(c: FightCtx, max: number): Note[] | null {
  const q = c.s.notes; let best: Note[] | null = null, sc = -1;
  for (const s of c.loadout.songs) for (let need = 1; need <= Math.min(max, s.seq.length - 1); need++) {
    const have = s.seq.length - need; if (q.length < have) continue;
    let ok = true; for (let i = 0; i < have; i++) if (q[q.length - have + i] !== s.seq[i]) { ok = false; break; }
    if (!ok) continue; const w = s.seq.length * 2 - need * 1.5 - (c.s.t - (rec(c).at[s.id] ?? -99) < 5 ? 4 : 0) + (s.id === 'rainyday' || s.id === 'deepbreath' ? -2 : 0); if (w > sc) { sc = w; best = s.seq.slice(have); }
  }
  return best;
}

// ───── 主动 ─────
const tiaozhen = active(S, 'zy.tiaozhen', 'Autotune', ['Key Change', 'Locked In'], 20, 8, ['music'],
  (lv) => plus(lv === 3 ? t('Plays the last 2 notes of the Riff you started. No Riff started? Nothing happens.') : t('Plays the last note of the Riff you started. No Riff started? Nothing happens.'),
    lv === 2 ? t('+5 {hype}.') : lv === 4 ? t('For 8s, repeating a Riff never makes it weaker.') : ''),
  (c, lv) => { const m = missing(c, lv === 3 ? 2 : 1); if (!m) return false; if (lv === 4) c.buff('zy.dingxian', t('Locked In'), 8); let at = 0, last = c.s.notes[c.s.notes.length - 1]; for (const n of m) { if (n === last) at += 0.27; if (at) c.after(at, (k) => k.note(n)); else c.note(n); last = n; at += 0.12; } if (lv === 2) c.jin(5); c.fx('sound.mark', 0.8); },
  (c) => { const m = missing(c, lvOf(c, 'zy.tiaozhen') === 3 ? 2 : 1); return m ? (broken(c) ? 0.9 : 0.6 + 0.15 * m.length) : 0; }, { fx: 'sound.mark' });

const fanyin = active(S, 'zy.fanyin', 'Reverb', ['Double Take', 'Off-Key'], 20, 9, ['music'],
  (lv) => plus(T`Your next Riff within 10s is ${pct(v(lv, FANYIN) - 1)} stronger. 0.4 damage.`,
    lv === 2 ? t('+6 {hype}.') : lv === 3 ? t('It plays again 1.2s later at 45% power.') : lv === 4 ? t('It comes out horribly wrong: 8 {guard} damage, 2 Dizzy.') : ''),
  (c, lv) => { c.buff(lv === 3 ? 'zy.fanyin2' : 'zy.fanyin', t('Reverb'), 10); if (lv === 2) c.jin(6); c.damage(0.4, 'zy.fanyin', { tags: [S, 'skill'] }); c.fx('sound.ring', 0.7); },
  (c) => (c.buffStacks('zy.fanyin') || c.buffStacks('zy.fanyin2') ? 0 : c.s.notes.length >= 1 ? 0.7 : 0.45), { fx: 'sound.ring' });

const raoliang = active(S, 'zy.raoliang', 'Replay', ['Stuck in Your Head', 'Oldies Medley'], 35, 14, ['music'],
  (lv) => (lv === 3 ? t('Your last Riff plays 3 more times, every 2s, at 38% power. +1 Groove.')
    : lv === 4 ? t('Your last 2 different Riffs play on top of each other, 65% power each. +1 Groove.') : T`Your last Riff plays again at ${pct(v(lv, [0.8, 1]))} power. +1 Groove.`),
  (c, lv) => { const a = lastSong(c); if (!a) return false; if (lv === 3) { for (let i = 0; i < 3; i++) c.after(0.1 + 2 * i, (k) => echo(k, a, 0.38)); } else { echo(c, a, v(lv, [0.8, 1, 0, 0.65])); const b = lastSong(c, 1); if (lv === 4 && b) c.after(0.5, (k) => echo(k, b, 0.65)); } add(c, 'yun', 1); c.fx('sound.chain', 1); },
  (c) => { const a = lastSong(c); return !a ? 0 : a === 'rainyday' ? (hpf(c) < 0.6 ? 0.8 : 0.1) : a === 'deepbreath' ? 0.15 : broken(c) ? 0.95 : ['lastcall', 'headbanger', 'longroad', 'standingovation', 'divebomb', 'callresponse'].includes(a) ? 0.8 : 0.45; }, { fx: 'sound.chain' });

const shimian = active(S, 'zy.shimian', 'Shredding', ['Creepy Solo', 'Double Time'], 35, 14, ['music', 'damage'],
  (lv) => plus(T`For ${v(lv, [7, 8, 8, 10])}s every note you play does ${v(lv, [0.08, 0.1, 0.08, 0.09])} damage and 0.6 {guard} damage. Starts with 0.7 damage.`,
    lv === 3 ? t('Every 4th note: 1 Stage Fright, 1 Winded.') : lv === 4 ? t('+0.8 {hype} per note.') : ''),
  (c, lv) => { c.buff('zy.shimian', t('Shredding'), v(lv, [7, 8, 8, 10])); c.damage(0.7, 'zy.shimian', { tags: [S, 'skill'] }); c.fx('sound.field', 1); },
  (c) => (c.buffStacks('zy.shimian') || isTech(moving(c), 'still') ? 0 : broken(c) ? 0.8 : 0.55), { fx: 'sound.field' });

const mimi = active(S, 'zy.mimi', 'Slow Jam', ['Bedtime Song', 'Breakup Song'], 50, 22, ['music', 'control'],
  (lv) => plus(T`So smooth it forgets what it was doing: move cancelled, ${v(lv, [4, 5, 5, 5])} Dizzy, 3 Tangled, ${v(lv, [2.6, 3.3, 2.2, 4])} damage.`,
    lv === 3 ? t('+10 {line}. For 6s misses hurt half as much.') : lv === 4 ? t('This one hits close to home: 3 Stage Fright.') : ''),
  (c, lv) => { if (moving(c)) c.interrupt('cancel'); c.status('drunk', v(lv, [4, 5, 5, 5])); c.status('snare', 3); c.damage(v(lv, [2.6, 3.3, 2.2, 4]), 'zy.mimi', { tags: [S, 'skill'], crit: 'roll' }); if (lv === 3) { c.heal(10); c.buff('zy.anhun', t('Bedtime Song'), 6); } if (lv === 4) c.status('fear', 3); c.fx('ink.field', 1.2); },
  (c) => (broken(c) ? 0.25 : has(moving(c), 'heavy', 'tow') ? 0.95 : lvOf(c, 'zy.mimi') === 3 && hpf(c) < 0.55 ? 0.85 : 0.4), { fx: 'ink.field' });

const juexiang = ultimate(S, 'zy.juexiang', 'Drop the Beat', 80, 45, ['music'],
  (lv) => T`3.2 damage, +3 Groove. For ${v(lv, [9, 12])}s every Riff plays again at 40% power and every note does 0.07 damage.`,
  (c, lv) => { c.buff('zy.juexiang', t('Drop the Beat'), v(lv, [9, 12])); c.damage(3.2, 'zy.juexiang', { tags: [S, 'ult', 'song'], crit: 'roll' }); add(c, 'yun', 3); c.time(0.45, 0.6); c.fx('sound.field', 2.2); },
  (c) => (broken(c) ? 0.9 : 0.55), 'sound.field');

// ───── 被动 ─────
const passives: Passive[] = [
  passive(S, 'zy.yiqu', 'Right on Cue', (lv) => (lv > 1 ? T`Finish a Riff while the fish winds up or makes a move: PERFECT, whatever it was. +6 {hype}. Once every ${v(lv, [12, 8])}s.` : T`Finish a Riff while the fish makes a move: PERFECT, whatever it was. Once every ${v(lv, [12, 8])}s.`), {
    tags: ['alt'], bot: { notes: [[4, 2, 3], [0, 1, 3]] },
    hooks: { song(c, e, lv) { const m = moving(c); if (e.echo || !m || m.grade || (lv < 2 && m.phase !== 'act') || c.s.t < (c.mem.cd ?? 0)) return; if (c.interrupt('counter', 'perfect')) { c.mem.cd = c.s.t + v(lv, [12, 8]); if (lv > 1) c.jin(6); c.fx('sound.shield', 1); } } },
  }),
  passive(S, 'zy.zhifa', 'Blisters', (lv) => T`Riffs are ${pct(v(lv, [0.07, 0.13]))} stronger. So are your fingers.`, {}),
  passive(S, 'zy.miyin', 'B-Sides', (lv) => (lv > 1 ? t('Teaches two long Riffs: Call and Response, and Seagulls.') : t('Teaches a long Riff: Call and Response.')), { bot: { notes: [[0, 2, 0, 2, 4]] } }),
  passive(S, 'zy.quburikou', 'On Repeat', (lv) => T`A Riff is fresh again after ${v(lv, [6, 4.5])}s instead of ${FATIGUE}s. Every Riff gives +${v(lv, [1, 2])} {hype}.`, { hooks: { song(c, e, lv) { if (!e.echo) c.jin(v(lv, [1, 2])); } } }),
  passive(S, 'zy.zhengyin', 'Good Ear', (lv) => T`${pct(v(lv, [0.07, 0.12]))} wider timing. Answering a musical move does ${v(lv, [5, 9])} extra {guard} damage.`, {
    mods: (lv) => ({ window: { mul: 1 + v(lv, [0.07, 0.12]) } }), hooks: { counter(c, e, lv) { if ((e.move.tags ?? []).includes('music')) c.posture(v(lv, [5, 9]), 'zy.zhengyin'); } },
  }),
  passive(S, 'zy.heming', 'Setlist', (lv) => T`A different Riff than last time: ${v(lv, [0.12, 0.21])} damage, ${v(lv, [1, 2])} {guard} damage. 3 different ones in a row: double.`, {
    hooks: { song(c, e, lv) { if (e.echo) return; const h = c.loadout.songs.findIndex((s) => s.id === e.id) + 1, a = c.mem.a ?? 0, b = c.mem.b ?? 0; c.mem.b = a; c.mem.a = h; if (!a || h === a) return; const k = b && b !== h && b !== a ? 2 : 1; c.damage(v(lv, [0.12, 0.21]) * k, 'zy.heming', { tags: [S, 'song'] }); if (!broken(c)) c.posture(v(lv, [1, 2]) * k, 'zy.heming'); } },
  }),
  passive(S, 'zy.yiyin', 'Hidden Tracks', (lv) => (lv > 1 ? t('Teaches two long Riffs: Long Road, and Standing Ovation.') : t('Teaches a long Riff: Long Road.')), { bot: { notes: [[2, 1, 2, 1, 3, 3]] } }),
  passive(S, 'zy.xianwai', 'Big Finish', (lv) => T`Riffs that end on {strike} do ${v(lv, [0.13, 0.22])} extra damage. Riffs that end on {off} give +${v(lv, [0.7, 1.2])} {line}.`, {
    hooks: { song(c, e, lv) { if (e.echo) return; const s = c.loadout.songs.find((q) => q.id === e.id); if (!s) return; if (s.seq[s.seq.length - 1] === 3) c.damage(v(lv, [0.13, 0.22]), 'zy.xianwai', { tags: [S, 'song'] }); else c.heal(v(lv, [0.7, 1.2])); } },
  }),
  passive(S, 'zy.sandie', 'One More Chorus', (lv) => T`At 5 Groove, your next Riff plays a second time at ${pct(v(lv, [0.45, 0.75]))} power. Uses 3 Groove.`, {
    hooks: { song(c, e, lv) { if (e.echo || res(c, 'yun') < 5) return; spend(c, 'yun', 3); c.after(0.7, (k) => echo(k, e.id, v(lv, [0.45, 0.75]))); } },
  }),
];

const heart = passive(S, 'zy.heart', 'Echo Chamber', () => t('Every Riff plays itself again 1.5s later at 55% power. The sea sings along.'), {
  tags: ['heart'], max: 1, bot: { notes: [[0, 1, 3], [4, 2, 3], [0, 1, 2, 3, 4]] },
  hooks: { song(c, e) { if (!e.echo) c.after(1.5, (k) => { echo(k, e.id, 0.55); k.fx('sound.chain', 0.8); }); } },
});

export const REMIX = pack(S, {
  name: t('Remix|~style'), motto: "Five moves. That's an album.", color: '#b3823f', ink: '#3a2610',
  desc: '{reel} {give} {lean} {strike} {off} are your five notes. Play them in the right order and a Riff goes off.',
  like: ['rhythm', 'tune', 'doubt'], hate: ['still', 'hoist'],
  fear: 'Zappers and listeners make you stop playing. Divers keep your rod in the air. Singers? Love them. Free duet.',
  routes: [
    { name: 'Greatest Hits', text: 'Keep switching between short Riffs. Setlist and Big Finish pay for each one. No note is wasted.', core: ['zy.heming', 'zy.xianwai', 'zy.quburikou', 'zy.shimian'] },
    { name: 'Extended Version', text: 'B-Sides and Hidden Tracks teach the big ones. Key Change plays the last 2 notes for you.', core: ['zy.yiyin', 'zy.miyin', 'zy.tiaozhen', 'zy.raoliang'] },
    { name: 'Play It Again', text: 'Echo Chamber, One More Chorus and your Drop. One Riff, three times over.', core: ['zy.heart', 'zy.sandie', 'zy.juexiang'] },
  ],
}, core, [tiaozhen, fanyin, raoliang, shimian, mimi], passives, heart, juexiang);
