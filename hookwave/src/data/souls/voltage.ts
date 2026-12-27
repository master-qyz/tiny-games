// Voltage Bay 的 Samples：电荷、船速、先机。风和雷都是现成的，借来用就是。
import { T, t } from '../../i18n';
import type { SpeciesId } from '../../core/types';
import type { FightCtx, Passive } from '../../sim/fight/api';
import { answer, at, blow, broken, crack, every, fighting, fresh, get, has, hit, icd, live, n2, pct, show, soul, spoil, telling, until, within } from './rustwater';

/** 风越大越有劲：十五米每秒为一倍 */
const gust = (c: FightCtx) => Math.max(0.6, Math.min(1.6, 0.4 + c.env.wind / 25));
const wet = (c: FightCtx) => c.env.weather === 'rain' || c.env.weather === 'storm';
const sail = (c: FightCtx) => Math.min(10, c.s.boat.speed);

export const SOULS_VOLTAGE: Record<SpeciesId, Passive> = Object.fromEntries([
  soul('raindrop', 'Hi-Hat Hail', /* tl: 踩镲声像下冰雹 */ 'counter', 'hail', 'frost', (lv, x3) => T`Answer a move and ${at(lv, [5, 6, 8])} hailstones come down for ${n2(at(lv, [0.07, 0.09, 0.1]))} damage each, plus 1 Chill. In the rain it's 2 Chill.` + x3(t('If the fish is Frozen, every stone also deals 2.8 Guard damage.')), {
    counter(c, _e, lv) {
      const n = at(lv, [5, 6, 8]), cold = c.stacks('freeze') > 0; c.fx('ice.rain', 0.8); c.status('chill', wet(c) ? 2 : 1);
      for (let i = 0; i < n; i++) c.after(0.12 + 0.09 * i, (k) => { hit(k, 'raindrop', at(lv, [0.07, 0.09, 0.1]), 'ice'); if (lv >= 3 && cold) crack(k, 'raindrop', 2.8); });
    },
  }),
  soul('wavecutter', 'Surf Guitar', /* tl: 冲浪摇滚的吉他音色 */ 'note', 'glide', 'flow', (lv, x3) => T`Give for 0.6 seconds, then Reel, and the fish skims ${n2(at(lv, [1.4, 2, 2.6]))} m closer for ${n2(at(lv, [0.52, 0.73, 0.91]))} damage, once every 5 seconds.` + x3(t("For the next 1.5 seconds your line can't snap.")), {
    tick(c, dt) { if (c.input.give) { c.mem.g = get(c, 'g') + dt; c.mem.last = c.s.t; } else if (c.s.t - get(c, 'last', -9) > 0.5) c.mem.g = 0; },
    note(c, n, lv) { if (n !== 0 || get(c, 'g') < 0.6 || !live(c) || !icd(c, 'cd', 5)) return; c.mem.g = 0; c.pull(at(lv, [1.4, 2, 2.6])); hit(c, 'wavecutter', at(lv, [0.52, 0.73, 0.91])); until(c, 'air', 1.5); c.fx('water.trail', 0.8); },
    modTension: (c, t, lv) => (lv >= 3 && within(c, 'air') ? Math.min(t, 0.96) : t),
  }),
  soul('leapblenny', 'Grip Tape', /* tl: 滑板砂纸 */ 'modHurt', 'cling', 'heavy', (lv, x3) => T`When one hit would cost 6 Line or more, you hang on: it costs ${pct(at(lv, [0.25, 0.33, 0.4]))} less, and your line can't snap for 2.5 seconds. Once every ${at(lv, [12, 11, 10])} seconds.` + x3(t('While you hang on, the extra pull is saved up and thrown at the fish, up to 2 damage.')), {
    modHurt(c, d, lv) { if (!blow(d.src) || d.amount < 6 || !icd(c, 'cd', at(lv, [12, 11, 10]))) return; d.amount *= 1 - at(lv, [0.25, 0.33, 0.4]); until(c, 'hold', 2.5); c.mem.on = 1; c.mem.ex = 0; },
    modTension(c, t) { if (!within(c, 'hold') || t <= 0.98) return t; c.mem.ex = Math.min(2, get(c, 'ex') + (t - 0.98) * 0.05); return 0.98; },
    tick(c, _dt, lv) { if (get(c, 'on') === 1) { c.mem.on = 2; c.fx('iron.shield', 0.8); } if (get(c, 'on') === 2 && !within(c, 'hold')) { c.mem.on = 0; if (lv >= 3 && get(c, 'ex') > 0.05) { hit(c, 'leapblenny', get(c, 'ex')); c.fx('iron.burst', 0.9); } } },
  }),
  soul('stargazer', 'Open-Air Show', /* tl: 露天演出 */ 'tick', 'charge', 'volt', (lv, x3) => T`Keep the rod up and look at the sky. Every ${n2(at(lv, [2.4, 1.8, 1.4]))} seconds, 1 Charge falls on the fish.` + x3(t('Look up for 4 seconds straight and a shooting star lands: 2.5 damage and 2 more Charge, once every 10 seconds.')), {
    tick(c, dt, lv) {
      if (!live(c)) return; if (c.input.lean[1] < 0.35) { c.mem.up = 0; return; } if (every(c, 'w', dt, at(lv, [2.4, 1.8, 1.4]))) { c.status('charge', 1); c.fx('thunder.trail', 0.4); }
      const was = get(c, 'up'); c.mem.up = was + dt; if (lv >= 3 && was + dt >= 4 && icd(c, 'cd', 10)) { c.mem.up = 0; hit(c, 'stargazer', 2.5, 'thunder'); c.status('charge', 2); c.fx('thunder.beam', 1.2); }
    },
  }),
  soul('flashsquid', 'Delay Pedal', /* tl: 延迟效果器 */ 'judge', 'afterimage', 'any', (lv, x3) => T`Half a second after a PERFECT, your hand plays it again: ${n2(at(lv, [1.4, 2.2, 2.9]))} damage and 1 Charge. If you called it early, 3 Charge.` + x3(t('If you called it early, 35% of the Guard damage plays twice too.')), {
    judge(c, e, lv) {
      if (e.grade !== 'perfect') return; const early = !!e.m.early, p = e.m.def.posture[0];
      c.after(0.5, (k) => { hit(k, 'flashsquid', at(lv, [1.4, 2.2, 2.9]), 'thunder'); k.status('charge', early ? 3 : 1); if (lv >= 3 && early) crack(k, 'flashsquid', p * 0.35); k.fx('thunder.burst', early ? 1.2 : 0.7); });
    },
  }),
  soul('kiteray', 'Wind Section', /* tl: 管乐组，也指风 */ 'song', 'wind', 'remix', (lv, x3) => T`Finish a Riff and the wind joins in: ${n2(at(lv, [1, 1.4, 1.8]))} m closer and ${n2(at(lv, [0.25, 0.35, 0.45]))} damage. The windier it is, the more you get.` + x3(t('Your line keeps ringing for 4 seconds. Every note you play in that time adds 0.08 damage and pulls 0.3 m.')), {
    song(c, e, lv) { if (e.echo || !live(c)) return; const g = gust(c); c.pull(at(lv, [1, 1.4, 1.8]) * g); hit(c, 'kiteray', at(lv, [0.25, 0.35, 0.45]) * g, 'music'); until(c, 'ring', 4); c.fx('wind.ring', g); },
    note(c, _n, lv) { if (lv < 3 || !within(c, 'ring') || !live(c)) return; hit(c, 'kiteray', 0.08, 'music'); c.pull(0.3); c.fx('sound.ring', 0.3); },
  }),
  soul('surfbass', 'Reset Button', 'fail', 'shake', 'any', (lv, x3) => T`After a miss you have 2 seconds to shake the rod left and right. You win back ${pct(at(lv, [0.4, 0.5, 0.6]))} of the Line you just lost, and Hot Line, Line Twist, Iced Line and Weedy are gone.` + x3(t('All of it lands in the face of the fish: 2 Winded and 1 Tangled.')), {
    modHurt(c, d) { if (d.src === 'miss') c.mem.loss = d.amount; },
    fail(c) { until(c, 'open', 2); c.mem.n = 0; c.mem.side = 0; },
    tick(c, _dt, lv) {
      if (!within(c, 'open')) return; const x = c.input.lean[0], s = x > 0.5 ? 1 : x < -0.5 ? -1 : 0; if (!s || s === get(c, 'side')) return; c.mem.side = s; c.mem.n = get(c, 'n') + 1; if (get(c, 'n') < 2) return;
      c.mem.open = -1; c.heal(get(c, 'loss') * at(lv, [0.4, 0.5, 0.6])); c.mem.loss = 0; for (const a of ['heat', 'snarl', 'ice', 'weed']) if (c.buffStacks(a)) c.unbuff(a);
      if (lv >= 3) { c.status('weak', 2); c.status('snare', 1); } c.fx('water.burst', 1);
    },
  }),
  soul('drumcat', 'Drum Fill', /* tl: 鼓手的加花 */ 'strike', 'drum', 'volt', (lv, x3) => T`Strike three times, 0.7 to 1.4 seconds apart. The third one is thunder: ${n2(at(lv, [1.8, 2.4, 3]))} damage and 1 Charge, once every 9 seconds.` + x3(t('If it was winding up a move, it gets such a fright that it forgets which one.')), {
    strike(c, e, lv) {
      const g = c.s.t - get(c, 'last', -9); c.mem.last = c.s.t; if (!(e.hit || e.broken)) { c.mem.n = 0; return; } const n = g >= 0.7 && g <= 1.4 ? get(c, 'n') + 1 : 1; c.mem.n = n; if (n < 3 || !icd(c, 'cd', 9)) return;
      c.mem.n = 0; hit(c, 'drumcat', at(lv, [1.8, 2.4, 3]), 'thunder'); c.status('charge', 1); c.fx('thunder.ring', 1.2); if (lv >= 3 && telling(c)) c.interrupt('cancel');
    },
  }),
  soul('torpedoray', 'Power Bank', /* tl: 充电宝 */ 'fail', 'charge', 'volt', (lv, x3) => T`Miss a move and you pass the shock along: ${at(lv, [3, 4, 5])} Charge on the fish and 8 Hype for you.` + x3(t('If it was an electric move, the miss costs no Line and the fish gets 8 Charge.')), {
    modHurt(c, d, lv) { if (lv >= 3 && d.src === 'miss' && d.tags.includes('electric')) d.amount = 0; },
    fail(c, e, lv) { const el = lv >= 3 && has(e.move, 'electric'); c.status('charge', el ? 8 : at(lv, [3, 4, 5])); c.jin(8); c.fx('thunder.shield', el ? 1.4 : 0.7); },
  }),
  soul('gianttrevally', 'Volume Swell', /* tl: 音量渐强 */ 'zone', 'slash', 'heavy', (lv, x3) => T`Go from Easy to Red in under 1.2 seconds and it lands like a wave: ${n2(at(lv, [1.4, 2.1, 2.8]))} damage and 10 Guard damage, once every 7 seconds.` + x3(t("Do it while it's winding up and that move is canceled.")), {
    zone(c, e, lv) {
      if (!live(c)) return; if (e.from === 'slack' || e.from === 'loose') c.mem.low = c.s.t; if (e.to !== 'red' && e.to !== 'over') return; if (c.s.t - get(c, 'low', -9) > 1.2 || !icd(c, 'cd', 7)) return;
      c.mem.low = -9; hit(c, 'gianttrevally', at(lv, [1.4, 2.1, 2.8])); crack(c, 'gianttrevally', 10); c.fx('iron.trail', 1.1); if (lv >= 3 && telling(c)) c.interrupt('cancel');
    },
  }),
  soul('fairweather', 'Dry Signal', /* tl: 录音术语「干声」，也指没淋到雨 */ 'tick', 'calm', 'drift', (lv, x3) => T`Every ${at(lv, [13, 11, 9])} seconds you get 3 seconds of sunshine. Your line pulls 20% lighter, and the Red, the Snap zone and the weather cost no Line.` + x3(t('The clouds go to the fish: 0.4 damage and 1 m closer, every second.')), {
    tick(c, dt, lv) {
      if (!live(c)) return; if (every(c, 'w', dt, at(lv, [13, 11, 9]))) { until(c, 'eye', 3); c.mem.b = 0; c.fx('wind.field', 1.4); }
      if (lv >= 3 && within(c, 'eye') && every(c, 'b', dt, 0.5)) { hit(c, 'fairweather', 0.2, 'wind'); c.pull(0.5); }
    },
    modTension: (c, t) => (within(c, 'eye') ? t * 0.8 : t),
    modHurt(c, d) { if (within(c, 'eye') && (d.src === 'red' || d.src === 'over' || d.src === 'env')) d.amount = 0; },
  }),
  soul('swordfish', 'Front Row', /* tl: 前排座位 */ 'counter', 'harpoon', 'rig', (lv, x3) => T`A springy pole on the bow pokes the fish every time you answer a move: ${n2(at(lv, [0.25, 0.35, 0.45]))} damage, double within 12 m.` + x3(t('Within 12 m it also leaves 2 Tangled and gives you back 1 gadget charge, once every 25 seconds.')), {
    counter(c, _e, lv) { const near = c.s.line.dist <= 12; hit(c, 'swordfish', at(lv, [0.25, 0.35, 0.45]) * (near ? 2 : 1), 'gadget'); c.fx('iron.beam', near ? 1.2 : 0.7); if (lv >= 3 && near) { c.status('snare', 2); if (!within(c, 'cd') && c.charge('gadget', 1) > 0) until(c, 'cd', 25); } },
  }),
  soul('threshershark', 'Crew Call', /* tl: 巡演后台喊全员集合 */ 'note', 'herd', 'crew', (lv, x3) => T`Flick the rod to one side: ${n2(at(lv, [1.1, 1.5, 2]))} damage, and all your Bandmates bite at once. Once every ${at(lv, [13, 12, 11])} seconds.` + x3(t('Every fourth flick, the echo of a thresher shark shows up and helps for 12 seconds.')), {
    note(c, n, lv) {
      if (n !== 2 || !live(c) || c.depth > 0 || !icd(c, 'cd', at(lv, [13, 12, 11]))) return; hit(c, 'threshershark', at(lv, [1.1, 1.5, 2])); c.order('all', 'bite'); c.fx('water.trail', 1);
      if (lv < 3) return; const k = get(c, 'n') + 1; c.mem.n = k % 4; if (k >= 4) c.summon({ sp: 'threshershark', dur: 12, lv: 5, ghost: true });
    },
  }),
  soul('bluefin', 'Double Time', /* tl: 速度翻倍的节奏 */ 'counter', 'gallop', 'drift', (lv, x3) => T`Answers hit harder the faster your boat is going: ${n2(at(lv, [0.16, 0.23, 0.31]))} damage for each m/s, up to 10. The boat gets a kick forward too.` + x3(t("Above 4 m/s you don't have to Give when it runs. Steer after it. That counts as an answer.")), {
    counter(c, _e, lv) { hit(c, 'bluefin', sail(c) * at(lv, [0.16, 0.23, 0.31])); c.boat({ thrust: 1.5 }); c.fx('water.burst', 0.4 + sail(c) / 10); },
    move(c, m, lv) { if (lv < 3 || m.tech !== 'give' || c.s.boat.speed <= 4) return; m.alts = [...(m.alts ?? []), 'steer']; c.fx('wind.mark', 0.7); },
  }),
  soul('oarfish', 'Sneak Preview', /* tl: 抢先试映 */ 'move', 'omen', 'any', (lv, x3) => T`You feel every move coming: ${n2(at(lv, [0.14, 0.2, 0.26]))} seconds more warning, and ${n2(at(lv, [5.5, 7.7, 9.9]))} Guard damage while it winds up.` + x3(t("The second time you see a move, you've already called it.")), {
    move(c, m, lv) { m.tell += at(lv, [0.14, 0.2, 0.26]); crack(c, 'oarfish', at(lv, [5.5, 7.7, 9.9])); if (lv < 3) return; const k = 'm_' + m.id, n = get(c, k) + 1; c.mem[k] = n; if (n >= 2 && !m.early) { m.early = true; c.fx('spirit.mark', 0.8); } },
  }),
  soul('bottlerocket', 'Big Finish', /* tl: 压轴大场面 */ 'stage', 'ascend', 'any', (lv, x3) => T`Every new Verse gives you ${at(lv, [14, 20, 26])} Hype, takes ${at(lv, [3, 4, 5])} seconds off every cooldown, and puts 5 Heated on the fish.` + x3(t('When the last Verse starts, you glow for 12 seconds. Every answer adds a bolt of lightning: 1.3 damage and 3 Charge.')), {
    stage(c, e, lv) { c.jin(at(lv, [14, 20, 26])); c.cooldown('all', at(lv, [3, 4, 5])); c.status('burn', 5); c.fx('fire.ring', 1.2); if (lv >= 3 && e.stage >= c.s.fish.stages) { until(c, 'long', 12); c.buff('soul.bottlerocket', t('Big Finish'), 12); c.fx('fire.beam', 1.6); } },
    counter(c) { if (!within(c, 'long')) return; hit(c, 'bottlerocket', 1.3, 'thunder'); c.status('charge', 3); c.fx('thunder.beam', 1.3); },
  }),
  soul('kickdrum', 'Subwoofer', /* tl: 低音炮 */ 'strike', 'thunder', 'volt', (lv, x3) => T`Your Strikes bring down thunder: ${n2(at(lv, [0.45, 0.55, 0.65]))} damage and 1 Charge, once every ${n2(at(lv, [4, 3.6, 3.2]))} seconds. Every fifth one is the big one: 2.2 damage and 10 Guard damage.` + x3(t("While the boom is still rolling, for 1.2 seconds, it can't start a move. Works once every 10 seconds.")), {
    strike(c, e, lv) {
      if (!(e.hit || e.broken) || fresh(c) < 0.6 || !icd(c, 'cd', at(lv, [4, 3.6, 3.2]))) return; const n = get(c, 'n') + 1, big = n >= 5; c.mem.n = big ? 0 : n;
      hit(c, 'kickdrum', big ? 2.2 : at(lv, [0.45, 0.55, 0.65]), 'thunder'); if (big) crack(c, 'kickdrum', 10); c.status('charge', 1); c.fx(big ? 'thunder.shatter' : 'thunder.beam', big ? 2 : 1); until(c, 'awe', 1.2); if (lv >= 3) spoil(c, 'cut', 10);
    },
    move(c, _m, lv) { if (lv >= 3 && within(c, 'awe') && spoil(c, 'cut', 10)) c.fx('thunder.ring', 1); },
  }, { great: true }),
  soul('longwave', 'Rain Delay', /* tl: 因雨推迟；delay 也是延迟效果 */ 'tick', 'storm', 'drift', (lv, x3) => T`Every ${at(lv, [12, 11, 10])} seconds it rains: 3 Charge on the fish, 3 m closer, and +2 Line.` + x3(t('The fifth rain leaves a bridge up for 7 seconds. While it stands, every run, dive and tow is answered for you.')), {
    tick(c, dt, lv) {
      if (!live(c)) return; show(c, 'soul_rain', t('Rain|~Sample counter'), get(c, 'n'), 5, '#7f9fd0'); if (!every(c, 'w', dt, at(lv, [12, 11, 10]))) return;
      c.status('charge', 3); c.boat({ thrust: 3 }); c.pull(3); c.heal(2); c.fx('water.rain', 1.4); const n = get(c, 'n') + 1; c.mem.n = n % 5; if (lv >= 3 && n >= 5) { until(c, 'bridge', 7); c.buff('soul.longwave', t('The Bridge'), 7); c.fx('spirit.beam', 2); }
    },
    move(c, m, lv) { if (lv >= 3 && within(c, 'bridge') && fighting(c) && !broken(c) && (m.tech === 'steer' || m.tech === 'give' || m.tech === 'hoist')) answer(c, m, 'water.ring'); },
  }, { great: true }),
]);
