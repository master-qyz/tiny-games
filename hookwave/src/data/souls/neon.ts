// Neon Gulf 的 Samples：音、曲、回声。这片海里的本事，多半要用耳朵学。
import { T, t } from '../../i18n';
import type { SpeciesId } from '../../core/types';
import type { FightCtx, Note, Passive } from '../../sim/fight/api';
import { answer, at, broken, crack, every, fighting, fresh, get, hit, icd, live, n2, pct, show, soul, telling, until, within } from './rustwater';

const pour = (c: FightCtx, lv: number, k: number) => {
  if (get(c, 'self')) return; // 自己泼出去的寒与醉不再往回接
  const need = at(lv, [14, 12, 10]), n = get(c, 'n') + k; if (n < need) { c.mem.n = n; return; } c.mem.n = 0; c.mem.self = 1; c.status('chill', 3); c.status('drunk', 2); c.mem.self = 0; hit(c, 'lavalamp', 0.8, 'ice'); c.fx('ice.shatter', 0.9); if (lv >= 3) until(c, 'mirror', 5);
};
const ring = (c: FightCtx, v: number, amp: number) => { crack(c, 'cowbell', v); c.fx('sound.ring', amp); };
const moon = (c: FightCtx, lv: number) => { c.pull(at(lv, [3, 4, 5])); c.mem.side = 1; c.fx('gold.ring', 1); };

export const SOULS_NEON: Record<SpeciesId, Passive> = Object.fromEntries([
  soul('fireflysquid', 'Arpeggiator', /* tl: 琶音器：把和弦拆成一个个音 */ 'note', 'gather', 'remix', (lv, x3) => T`Reel, Give, Lean, Strike, Hands Off. Each one lights a firefly squid. Light all five and they go in together: ${n2(at(lv, [1.8, 2.5, 3.2]))} damage and 4 Hype, once every 9 seconds.` + x3(t('Before they leave, they replay your last three notes. If that makes a Riff, you played it.')), {
    note(c, n, lv) {
      if (!live(c)) return; c.mem.a = get(c, 'b'); c.mem.b = get(c, 'c'); c.mem.c = n; if (c.depth > 0 || within(c, 'cd')) return;
      const m = get(c, 'set') | (1 << n); c.mem.set = m; if (m !== 31) return; c.mem.set = 0; until(c, 'cd', 9); hit(c, 'fireflysquid', at(lv, [1.8, 2.5, 3.2]), 'music'); c.jin(4); c.fx('spirit.burst', 1);
      if (lv >= 3) [get(c, 'a'), get(c, 'b'), get(c, 'c')].forEach((x, i) => c.after(0.35 + 0.3 * i, (k) => { k.note(x as Note); k.fx('spirit.ring', 0.3); }));
    },
  }),
  soul('flashlightfish', 'High Beams', /* tl: 车的远光灯 */ 'move', 'ambush', 'crew', (lv, x3) => T`When the fish starts a move, two lights snap on in the dark: ${n2(at(lv, [0.9, 1.3, 1.6]))} damage, and your Bandmates jump in too. Once every ${at(lv, [12, 11, 10])} seconds.` + x3(t("It can't see a thing for a moment. That move takes 30% longer to arrive.")), {
    move(c, m, lv) { if (!icd(c, 'cd', at(lv, [12, 11, 10]))) return; hit(c, 'flashlightfish', at(lv, [0.9, 1.3, 1.6]), 'companion'); c.order('all', 'bite'); c.fx('spirit.beam', 0.8); if (lv >= 3) m.tell *= 1.3; },
  }),
  soul('barreleye', 'Clear Head', /* tl: 头是透明的，也指头脑清醒 */ 'note', 'mark', 'any', (lv, x3) => T`Every Hands Off shows you what it's thinking: 1 Marked and ${n2(at(lv, [3.9, 5.2, 6.5]))} Guard damage, once every 2 seconds.` + x3(t("After five of those, you know its next move before it does. The sign is real, and you've called it.")), {
    note(c, n, lv) { if (n !== 4 || !live(c) || !icd(c, 'cd', 2)) return; c.status('mark', 1); crack(c, 'barreleye', at(lv, [3.9, 5.2, 6.5])); c.fx('spirit.mark', 0.5); if (lv >= 3) c.mem.n = Math.min(5, get(c, 'n') + 1); },
    move(c, m, lv) { if (lv < 3 || get(c, 'n') < 5) return; c.mem.n = 0; m.fake = false; m.shown = m.tech; m.reveal = 0; m.early = true; c.fx('spirit.beam', 1); },
  }),
  soul('ocarinapuffer', 'Sustain Pedal', /* tl: 延音踏板 */ 'tick', 'sustain', 'flow', (lv, x3) => T`Hold the line steady in the Sweet Spot for 1.6 seconds and it rings out: ${n2(at(lv, [0.6, 0.85, 1.1]))} damage and 2 Hype.` + x3(t('After four of those it has to sing along. It uses Long Note, and your timing is 30% wider.')), {
    tick(c, dt, lv) {
      const l = c.s.line; if (!fighting(c) || l.zone !== 'sweet' || Math.abs(l.tension - get(c, 'at', -9)) > 0.12) { c.mem.at = l.tension; c.mem.w = 0; return; }
      if (!every(c, 'w', dt, 1.6)) return; c.mem.at = l.tension; hit(c, 'ocarinapuffer', at(lv, [0.6, 0.85, 1.1]), 'music'); c.jin(2); c.fx('sound.trail', 0.6);
      if (lv < 3) return; const n = Math.min(4, get(c, 'n') + 1); c.mem.n = n; if (n >= 4 && !c.s.move) { c.mem.n = 0; c.buff('soul.ocarinapuffer', t('Singing Along'), 5, { mods: { window: { mul: 1.3 } } }); c.provoke('song'); }
    },
  }),
  soul('ghostoctopus', 'Flip Side', /* tl: 唱片的另一面 */ 'fail', 'invert', 'any', (lv, x3) => T`Miss a move and the cape flips over. Hot Line, Line Twist, Iced Line and Weedy are gone, you get ${at(lv, [8, 10, 12])} Hype, and your next answer deals ${at(lv, [15, 18, 20])} more Guard damage.` + x3(t('The move flips too. It takes 1 damage, and the next time it tries that one, nothing comes out.')), {
    fail(c, e, lv) {
      for (const a of ['heat', 'snarl', 'ice', 'weed']) if (c.buffStacks(a)) c.unbuff(a); c.jin(at(lv, [8, 10, 12])); c.mem.pow = 1; c.fx('ink.shield', 0.9);
      if (lv >= 3) { hit(c, 'ghostoctopus', 1); c.mem['x_' + e.move.id] = 1; }
    },
    counter(c, _e, lv) { if (!get(c, 'pow')) return; c.mem.pow = 0; crack(c, 'ghostoctopus', at(lv, [15, 18, 20])); },
    move(c, m) { const k = 'x_' + m.id; if (get(c, k) && c.interrupt('cancel')) { c.mem[k] = 0; c.fx('ink.shatter', 0.9); } },
  }),
  soul('gulpereel', 'Compressor', /* tl: 压缩器：压住大的，慢慢放出来 */ 'modHurt', 'swallow', 'heavy', (lv, x3) => T`Swallows ${pct(at(lv, [0.15, 0.2, 0.25]))} of every Line hit. On a BREAK it spits it all back: 0.42 damage for each point, up to 4.` + x3(t("At 16 points it can't hold it in. Out it comes, right away, and the move in progress is washed off.")), {
    modHurt(c, d, lv) { if (d.src === 'debt' || d.src === 'cost') return; const k = d.amount * at(lv, [0.15, 0.2, 0.25]); d.amount -= k; c.mem.n = Math.min(34, get(c, 'n') + k); },
    tick(c, _dt, lv) { const n = get(c, 'n'); if (lv < 3 || n < 16 || !fighting(c)) return; c.mem.n = 0; hit(c, 'gulpereel', Math.min(5, n * 0.42)); c.interrupt('cancel'); c.fx('water.burst', 1.3); },
    break(c) { const n = get(c, 'n'); if (n < 1) return; c.mem.n = 0; hit(c, 'gulpereel', Math.min(4, n * 0.42)); c.fx('water.burst', 1); },
  }),
  soul('lavalamp', 'Slow Pour', /* tl: 慢慢倒满 */ 'status', 'pour', 'frost', (lv, x3) => T`Each status you add is 1 drop. Each answer is 2. At ${at(lv, [14, 12, 10])} drops the whole lamp pours out: 3 Chill, 2 Dizzy and 0.8 damage.` + x3(t('The empty lamp glows for 5 more seconds. A miss in that time costs no Line.')), {
    status: (c, _e, lv) => pour(c, lv, 1), counter: (c, _e, lv) => pour(c, lv, 2),
    modHurt(c, d) { if (d.src === 'miss' && within(c, 'mirror')) { d.amount = 0; c.mem.mirror = -1; } },
  }),
  soul('cowbell', 'More Cowbell', /* tl: 「再多来点牛铃」，乐迷间的老笑话 */ 'tick', 'chime', 'rig', (lv, x3) => T`A cowbell on the bow rings every 9 seconds for ${n2(at(lv, [5.3, 7, 8.6]))} Guard damage. Strike within 0.7 seconds and it rings three times as hard, plus 3 Hype.` + x3(t('Now it also rings every time you use a skill or a gadget.')), {
    tick(c, dt, lv) { if (!live(c) || !every(c, 'w', dt, 9)) return; until(c, 'open', 0.7); ring(c, at(lv, [5.3, 7, 8.6]), 0.9); },
    strike(c, _e, lv) { if (!within(c, 'open')) return; c.mem.open = -1; ring(c, 2 * at(lv, [5.3, 7, 8.6]), 1.3); c.jin(3); },
    skill(c, _e, lv) { if (lv >= 3 && c.depth === 0) ring(c, 2.5, 0.7); },
  }),
  soul('harpfish', 'String Section', /* tl: 弦乐组 */ 'song', 'strum', 'remix', (lv, x3) => T`Every Riff gives you a string, up to 7. A miss breaks two. When you answer, they all play: ${n2(at(lv, [0.13, 0.19, 0.27]))} damage each.` + x3(t('With all 7, a PERFECT plays your last Riff again at 60%, once every 10 seconds.')), {
    song(c, e) { if (!e.echo) { c.mem.song = 1 + c.loadout.songs.findIndex((s) => s.id === e.id); c.mem.n = Math.min(7, get(c, 'n') + 1); show(c, 'soul_string', t('Strings|~Sample counter'), get(c, 'n'), 7, '#d9a441'); } },
    counter(c, e, lv) {
      const n = get(c, 'n'); if (!n) return; hit(c, 'harpfish', n * at(lv, [0.13, 0.19, 0.27]), 'music'); c.fx('sound.chain', n / 7); if (lv < 3 || n < 7 || e.grade !== 'perfect') return;
      const s = c.loadout.songs[get(c, 'song') - 1]; if (s && icd(c, 'cd', 10)) c.after(0.5, (k) => { if (live(k)) k.song(s.id, 0.6); });
    },
    fail(c) { c.mem.n = Math.max(0, get(c, 'n') - 2); show(c, 'soul_string', t('Strings|~Sample counter'), get(c, 'n'), 7, '#d9a441'); },
  }),
  soul('pixelfish', 'Lucky Seventh', /* tl: 幸运第七；七也指七和弦 */ 'strike', 'seventh', 'volt', (lv, x3) => T`Every 7th Strike drops a shooting star: ${n2(at(lv, [1.4, 1.9, 2.4]))} damage and 3 Heated. Rapid Strikes count for less.` + x3(t('It grants you a wish too. Your longest cooldown is over, just like that.')), {
    strike(c, e, lv) {
      if (!(e.hit || e.broken)) return; const n = get(c, 'n') + fresh(c); c.mem.n = n; if (n < 6.95) return; c.mem.n = 0; hit(c, 'pixelfish', at(lv, [1.4, 1.9, 2.4]), 'fire'); c.status('burn', 3); c.fx('fire.beam', 1.6); if (lv < 3) return;
      let b = -1, w = 0; c.s.cds.forEach((x, i) => { if (x.t > w) { w = x.t; b = i; } }); if (b >= 0) c.cooldown(b, w);
    },
  }),
  soul('holotang', 'Hidden Track', /* tl: 专辑末尾的隐藏曲目 */ 'skill', 'echo', 'any', (lv, x3) => T`Every ${at(lv, [6, 5, 4])} skills, your reflection does the last one again for free. It can't do your Drop.` + x3(t('Then it stays and stands in for you. Your next miss is its miss.')), {
    skill(c, e, lv) {
      if (c.depth > 0 || c.loadout.ult?.def.id === e.id) return; const n = get(c, 'n') + 1; if (n < at(lv, [6, 5, 4])) { c.mem.n = n; return; } c.mem.n = 0; const id = e.id;
      c.after(0.6, (k) => { if (!live(k)) return; k.fx('spirit.ring', 1.2); k.cast(id, true); }); if (lv >= 3) c.mem.guard = 1;
    },
    modHurt(c, d) { if (d.src === 'miss' && get(c, 'guard')) { d.amount = 0; c.mem.guard = 0; } },
  }),
  soul('frilledshark', 'Long Player', /* tl: LP，慢转唱片 */ 'tick', 'age', 'any', (lv, x3) => T`No hurry. Every ${at(lv, [14, 13, 12])} seconds: ${at(lv, [7.2, 11, 11])} Guard damage and +1 Line. Each round adds 0.6 more Guard damage.` + x3(t('The eighth round is the one: 30 Guard damage and 6 m closer. Then the record starts over.')), {
    tick(c, dt, lv) {
      if (!live(c) || !every(c, 'w', dt, at(lv, [14, 13, 12]))) return; const n = get(c, 'n') + 1; c.mem.n = n; crack(c, 'frilledshark', at(lv, [7.2, 11, 11]) + 0.6 * (n - 1)); c.heal(1); c.fx('sound.field', 0.4 + n * 0.08);
      if (lv >= 3 && n >= 8) { c.mem.n = 0; crack(c, 'frilledshark', 30); c.pull(6); c.fx('gold.ring', 1.8); }
    },
  }),
  soul('opah', 'Moon Phaser', /* tl: phaser 是相位效果器，也暗指月相 */ 'tick', 'tide', 'flow', (lv, x3) => T`The moon goes around every 20 seconds. Full moon: the tide brings the fish ${at(lv, [3, 4, 5])} m closer. New moon: +${n2(at(lv, [5.4, 7.2, 9]))} Line and 4 Hype.` + x3(t('On a BREAK the moon is full right away, wherever it was.')), {
    tick(c, dt, lv) { if (!live(c) || !every(c, 'w', dt, 10)) return; if (get(c, 'side') !== 1) { moon(c, lv); return; } c.mem.side = 0; c.heal(at(lv, [5.4, 7.2, 9])); c.jin(4); c.fx('blood.ring', 0.8); },
    break(c, lv) { if (lv >= 3) { moon(c, lv); c.mem.w = 0; } },
  }),
  soul('dipperray', 'Chart Topper', /* tl: 排行榜第一；chart 也是海图 */ 'tick', 'chart', 'drift', (lv, x3) => T`Every ${at(lv, [24, 20, 16])} m you sail lights a star for 0.88 damage. The seventh is worth 6 damage, a push for the boat, and 5 m closer.` + x3(t('Now you know the way. For 20 seconds, every tow, big wave and whirlpool is answered for you.')), {
    tick(c, dt, lv) {
      if (!live(c)) return; const d = get(c, 'd') + c.s.boat.speed * dt, need = at(lv, [24, 20, 16]); if (d < need) { c.mem.d = d; return; } c.mem.d = d - need; const n = get(c, 'n') + 1; c.mem.n = n % 7; hit(c, 'dipperray', 0.88); c.fx('spirit.mark', 0.5); show(c, 'soul_star', t('Stars|~Sample counter'), n % 7, 7, '#a9c8ff');
      if (n < 7) return; hit(c, 'dipperray', 6); c.boat({ thrust: 4 }); c.pull(5); c.fx('spirit.chain', 1.6); if (lv >= 3) { until(c, 'map', 20); c.buff('soul.dipperray', t('Star Chart'), 20); }
    },
    move(c, m, lv) { if (lv >= 3 && within(c, 'map') && m.tech === 'steer') answer(c, m, 'spirit.chain'); },
  }),
  soul('megamouth', 'Night Shift', /* tl: 夜班 */ 'tick', 'lift', 'heavy', (lv, x3) => T`Time to come up. Every ${n2(at(lv, [4, 3.5, 3]))} m you lift the fish deals ${n2(at(lv, [0.3, 0.4, 0.5]))} damage and gives you 2 Hype.` + x3(t('Bring it from below 20 m to the surface in one go and the light stuns it: 40 Guard damage, once every 30 seconds.')), {
    tick(c, _dt, lv) {
      const y = Math.min(0, c.s.fish.y), was = get(c, 'y', y); c.mem.y = y; if (!live(c)) return; const u = get(c, 'u') + Math.max(0, Math.min(0.5, y - was)), need = at(lv, [4, 3.5, 3]); c.mem.u = u; if (u >= need) { c.mem.u = u - need; hit(c, 'megamouth', at(lv, [0.3, 0.4, 0.5])); c.jin(2); c.fx('water.beam', 0.6); }
      if (lv < 3) return; if (y < -20) c.mem.deep = 1; else if (y > -2.5 && get(c, 'deep')) { c.mem.deep = 0; if (icd(c, 'cd', 30)) { crack(c, 'megamouth', 40); c.fx('gold.field', 1.4); } }
    },
  }),
  soul('spermwhale', 'Echo Sounder', /* tl: 回声测深仪 */ 'strike', 'sonar', 'rig', (lv, x3) => T`Your Strike runs down the line and bounces back. The farther the fish, the later it lands: ${n2(at(lv, [0.5, 0.71, 0.92]))} damage and 5.4 Guard damage, once every 1.5 seconds.` + x3(t("If the echo lands while it's winding up, you've called that move.")), {
    strike(c, e, lv) {
      if (!(e.hit || e.broken) || !icd(c, 'cd', 1.5)) return; c.fx('sound.beam', 0.5);
      c.after(Math.max(0.2, Math.min(3, c.s.line.dist / 25)), (k) => { hit(k, 'spermwhale', at(lv, [0.5, 0.71, 0.92]), 'gadget'); crack(k, 'spermwhale', 5.4); k.fx('sound.ring', 0.8); const m = telling(k); if (lv >= 3 && m && !m.early) { m.early = true; k.fx('gold.mark', 0.8); } });
    },
  }),
  soul('mirrorball', 'Last Dance', /* tl: 舞会的最后一支舞 */ 'break', 'moon', 'remix', (lv, x3) => T`On a BREAK the moon comes up in your hands: ${at(lv, [14, 18, 22])} Hype, and every cooldown is ${at(lv, [2, 3, 4])} seconds shorter. While the fish is down, each note you play deals ${n2(at(lv, [0.12, 0.15, 0.18]))} damage.` + x3(t('When it wakes up, those notes float back and play once more for 0.3 damage each, up to 12 of them.')), {
    break(c, lv) { c.mem.n = 0; c.jin(at(lv, [14, 18, 22])); c.cooldown('all', at(lv, [2, 3, 4])); c.fx('gold.field', 1.8); },
    note(c, _n, lv) { if (!broken(c) || c.s.broken?.spent) return; c.mem.n = Math.min(12, get(c, 'n') + 1); hit(c, 'mirrorball', at(lv, [0.12, 0.15, 0.18]), 'music'); c.fx('gold.ring', 0.5); },
    breakEnd(c, lv) { const n = get(c, 'n'); c.mem.n = 0; if (lv < 3 || !n) return; hit(c, 'mirrorball', 0.3 * n, 'music'); c.fx('sound.field', 1.6); },
  }, { great: true }),
  soul('nebula', 'Shimmer Reverb', /* tl: 闪光混响 */ 'note', 'constellation', 'any', (lv, x3) => T`Every note you play lights a star in the water. On an answer they all blink for ${n2(at(lv, [0.01, 0.01, 0.01]))} damage each. At ${at(lv, [60, 52, 45])} stars the sky comes down: 2.1 damage and 14 Guard damage.` + x3(t('Your reflection plays along. Your last skill and your last Riff go off again for free.')), {
    note(c, _n, lv) {
      if (!live(c)) return; const n = get(c, 'n') + 1, need = at(lv, [60, 52, 45]); c.mem.n = n >= need ? 0 : n; show(c, 'soul_sky', t('Stars|~Sample counter'), get(c, 'n'), need, '#cfe0ff'); if (n < need) return; hit(c, 'nebula', 2.1); crack(c, 'nebula', 14); c.fx('spirit.rain', 2.4); c.time(0.4, 0.5);
      if (lv < 3) return; const a = c.loadout.actives[get(c, 'sk') - 1], s = c.loadout.songs[get(c, 'sg') - 1]; c.after(0.7, (k) => { if (!live(k)) return; if (a) k.cast(a.def.id, true); if (s) k.song(s.id, 1); });
    },
    counter(c, _e, lv) { const n = get(c, 'n'); if (n < 5) return; hit(c, 'nebula', n * at(lv, [0.01, 0.01, 0.01])); c.fx('spirit.field', n / 45); },
    skill(c, e) { const i = c.loadout.actives.findIndex((a) => a.def.id === e.id); if (i >= 0) c.mem.sk = i + 1; },
    song(c, e) { c.mem.sg = 1 + c.loadout.songs.findIndex((s) => s.id === e.id); },
  }, { great: true }),
]);
