// Ember Coast 的 Samples：Heated，以及以伤换力。这里的本事都要先挨烫。
import { T, t } from '../../i18n';
import type { Passive, StatusId } from '../../sim/fight/api';
import type { SpeciesId } from '../../core/types';
import { broken, every, fighting, fresh, hpf, icd, inRed, isTech, moving, slotOf, stamLeft, v, whole } from '../schools/_kit';
import { biting, forceBreak, settle, soul } from './sunny';

const FLOCK = { name: t('Cinderflies'), max: 5, color: '#ff7a2f' };

export const SOULS_EMBER: Record<SpeciesId, Passive> = {
  cinderfly: soul('cinderfly', 'Spark Choir', /* tl: 火花合唱团 */ 'counter', 'flock', 'crew', (lv, x3) => T`Answer a move and a cinderfly joins you, up to 5. Every 2.5 seconds each of them pecks for ${v(lv, [0.14, 0.2, 0.25])} damage. Miss once and they all scatter.` + x3(t('With all 5 there, your next answer sends them in together: 4 Heated and 1.7 damage. They fly right back.')), {
    counter(c, _e, lv) { const n = c.res('soul.cinderfly', FLOCK); if (n >= 5) { if (lv >= 3 && icd(c, 'cd', 6)) { c.status('burn', 4); c.damage(1.7, 'soul:cinderfly', { tags: ['soul', 'heat', 'shoal'] }); c.fx('fire.burst', 1); } return; } c.addRes('soul.cinderfly', 1); c.fx('fire.trail', 0.4); },
    fail(c) { const n = c.res('soul.cinderfly', FLOCK); if (n > 0) { c.addRes('soul.cinderfly', -n); c.fx('fire.shatter', 0.5); } },
    tick(c, dt, lv) { if (!fighting(c)) return; const n = c.res('soul.cinderfly', FLOCK); if (n > 0 && every(c, 'p', dt, 2.5)) c.damage(n * v(lv, [0.14, 0.2, 0.25]), 'soul:cinderfly', { tags: ['soul', 'shoal'] }); },
  }),
  saltshiner: soul('saltshiner', 'Pinch of Salt', 'counter', 'salt', 'any', (lv, x3) => T`Every answer deals ${v(lv, [0.65, 0.86, 1.1])} extra damage for each kind of status on the fish. No status? It deals ${v(lv, [7.2, 11, 14])} Guard damage instead.` + x3(t('Salt makes things last. Every status on the fish gains 1 stack and its timer starts over, except Frozen.')), {
    counter(c, _e, lv) {
      const on = [...new Set(c.s.fish.statuses.filter((x) => x.stacks > 0).map((x) => x.id))] as StatusId[];
      if (!on.length) { if (!broken(c)) c.posture(v(lv, [7.2, 11, 14]), 'soul:saltshiner'); return; }
      c.damage(on.length * v(lv, [0.65, 0.86, 1.1]), 'soul:saltshiner', { tags: ['soul'] }); c.fx('ice.shatter', 0.5); if (lv >= 3) for (const id of on) if (id !== 'freeze') c.status(id, 1);
    },
  }),
  ironsnail: soul('ironsnail', 'Cooling Fan', /* tl: 电脑或音箱的散热风扇 */ 'zone', 'quench', 'frost', (lv, x3) => T`When your line drops out of the Red: ${v(lv, [2, 3, 4])} Chill, ${v(lv, [0.52, 0.73, 0.94])} damage and +${v(lv, [6.5, 9.9, 13])} Line, once every 3 seconds.` + x3(t('After 4 of those your line turns to steel, and the next miss costs you no Line.')), {
    zone(c, e, lv) { if ((e.from !== 'red' && e.from !== 'over') || e.to === 'red' || e.to === 'over' || !fighting(c) || !icd(c, 'cd', 3)) return; c.status('chill', v(lv, [2, 3, 4])); c.damage(v(lv, [0.52, 0.73, 0.94]), 'soul:ironsnail', { tags: ['soul', 'ice'] }); c.heal(v(lv, [6.5, 9.9, 13])); c.fx('iron.ring', 0.7); if (lv >= 3) { c.mem.n = Math.min(4, (c.mem.n ?? 0) + 1); if (c.mem.n === 4) c.fx('iron.shield', 1); } },
    modHurt(c, d, lv) { if (lv >= 3 && d.src === 'miss' && (c.mem.n ?? 0) >= 4) { d.amount = 0; c.mem.n = 0; } },
  }),
  lionfish: soul('lionfish', 'Wah Wah', /* tl: 哇音踏板，声音像张嘴闭嘴 */ 'note', 'jet', 'flow', (lv, x3) => T`When you Give, you also blow in its face: ${v(lv, [4.4, 6.6, 8.5])} Guard damage, once every 1.2 seconds.` + x3(t('Puff three times, then Reel, and it coughs: 1.6 damage and 2 m closer.')), {
    note(c, n, lv) {
      if (!fighting(c)) return; if (n === 1) { if (!icd(c, 'cd', 1.2)) return; if (!broken(c)) c.posture(v(lv, [4.4, 6.6, 8.5]), 'soul:lionfish'); c.mem.j = Math.min(3, (c.mem.j ?? 0) + 1); c.fx('water.beam', 0.4); return; }
      if (n === 0) { if (lv >= 3 && (c.mem.j ?? 0) >= 3) { c.damage(1.6, 'soul:lionfish', { tags: ['soul', 'water'] }); c.pull(2); c.fx('water.burst', 0.8); } c.mem.j = 0; }
    },
  }),
  stonefish: soul('stonefish', 'Quiet Intro', 'strike', 'dormant', 'any', (lv, x3) => T`Hold the line tight for 1 second, no Reel, no Give, and you turn to stone. Your next Strike deals ${v(lv, [13, 20, 25])} Guard damage and adds 1 Winded.` + x3(t("Stone doesn't feel much. If you miss while you're stone, you lose only half the Line.")), {
    tick(c, dt) { if (!fighting(c) || c.input.reel || c.input.give) c.mem.q = 0; else c.mem.q = (c.mem.q ?? 0) + dt; },
    strike(c, _e, lv) { const q = c.mem.q ?? 0; c.mem.q = 0; if (q < 1 || !biting(c)) return; if (!broken(c)) c.posture(v(lv, [13, 20, 25]), 'soul:stonefish'); else c.damage(v(lv, [0.3, 0.45, 0.6]), 'soul:stonefish', { tags: ['soul'] }); c.status('weak', 1); c.fx('iron.burst', 0.7); },
    modHurt(c, d, lv) { if (lv >= 3 && d.src === 'miss' && (c.mem.q ?? 0) >= 1) d.amount *= 0.5; },
  }),
  redsnapper: soul('redsnapper', 'Triplet', /* tl: 三连音 */ 'strike', 'knock', 'remix', (lv, x3) => T`On a tight line, every 3rd Strike deals ${v(lv, [0.13, 0.18, 0.23])} damage and takes 5 off your Slip.` + x3(t('That Strike echoes: it adds 3 Strike notes to your Riff and deals 1.5 Guard damage.')), {
    strike(c, _e, lv) {
      if (!biting(c) || fresh(c) < 0.6) return; c.mem.n = (c.mem.n ?? 0) + 1; if (c.mem.n < 3) return; c.mem.n = 0; c.damage(v(lv, [0.13, 0.18, 0.23]), 'soul:redsnapper', { tags: ['soul', 'music'] }); c.unhook(-5); c.fx('sound.burst', 0.8);
      if (lv >= 3) { if (!broken(c)) c.posture(1.5, 'soul:redsnapper'); if (icd(c, 'cd', 7)) for (let i = 1; i <= 3; i++) c.after(0.3 * i, (k) => k.note(3)); }
    },
  }, { bot: { strikeEvery: 2.2 } }),
  hotskipjack: soul('hotskipjack', 'Sear and Chill', 'break', 'sear', 'frost', (lv, x3) => T`A BREAK sears the fish: ${v(lv, [3, 4, 6])} Heated. When it gets back up, the fire goes out and it gets ${v(lv, [2, 3, 4])} Chill.` + x3(t('Any Heated it still has pops in the ice for 0.9 damage a stack.')), {
    break(c, lv) { c.status('burn', v(lv, [3, 4, 6])); c.fx('fire.burst', 0.9); },
    breakEnd(c, lv) { const n = c.consume('burn'); if (lv >= 3 && n > 0) c.damage(n * 0.9, 'soul:hotskipjack', { tags: ['soul', 'heat', 'cold'] }); c.status('chill', v(lv, [2, 3, 4])); c.fx('ice.burst', 0.8); },
  }),
  scorchoctopus: soul('scorchoctopus', 'Fifth Draft', 'skill', 'mark', 'rig', (lv, x3) => T`Every skill or gadget you use splashes ink on the fish: 1 Marked and ${v(lv, [1, 1.7, 2.4])} Guard damage.` + x3(t('The fifth splash is your best work. That skill is ready again right away, or that gadget gets its charge back.')), {
    skill(c, e, lv) {
      if (!fighting(c)) return; const id = e.id; c.after(0.05, (k) => k.status('mark', 1)); if (!broken(c)) c.posture(v(lv, [1, 1.7, 2.4]), 'soul:scorchoctopus'); c.fx('ink.mark', 0.6); if (lv < 3) return;
      c.mem.n = (c.mem.n ?? 0) + 1; if (c.mem.n < 5) return; c.mem.n = 0; c.after(0.05, (k) => { const i = slotOf(k, id); if (i < 0) return; if (k.loadout.actives[i]!.def.perFight) k.charge(i, 1); else k.cooldown(i, 60); k.fx('ink.ring', 1); });
    },
  }),
  sunsetdiscus: soul('sunsetdiscus', 'Glass Blower', 'tick', 'blow', 'flow', (lv, x3) => T`Give for 0.8 seconds to breathe in, then Reel to blow: ${v(lv, [0.77, 1.1, 1.5])} damage.` + x3(t('Five breaths make a glass bubble around your line. It breaks instead of your line, and the pieces deal 1.4 damage.')), {
    tick(c, dt, lv) {
      if (!fighting(c)) return; if (c.mem.pop) { c.mem.pop = 0; c.damage(1.4, 'soul:sunsetdiscus', { tags: ['soul', 'heat'] }); c.fx('fire.shatter', 1.2); }
      if (c.input.give) { c.mem.air = Math.min(1.2, (c.mem.air ?? 0) + dt); return; } if (!c.input.reel) return; const a = c.mem.air ?? 0; c.mem.air = 0; if (a < 0.8) return;
      c.damage(v(lv, [0.77, 1.1, 1.5]), 'soul:sunsetdiscus', { tags: ['soul', 'heat'] }); c.fx('fire.ring', 0.6); if (lv < 3 || c.mem.glass) return; c.mem.n = (c.mem.n ?? 0) + 1; if (c.mem.n >= 5) { c.mem.n = 0; c.mem.glass = 1; c.fx('fire.shield', 1); }
    },
    modHurt(c, d, lv) { if (lv >= 3 && c.mem.glass && (d.src === 'miss' || d.src === 'crash')) { d.amount = 0; c.mem.glass = 0; c.mem.pop = 1; } },
  }),
  heaterray: soul('heaterray', 'Space Heater', 'low', 'hearth', 'any', (lv, x3) => T`The first time your Line drops below 30%, the heater comes on. For ${v(lv, [8, 10, 12])} seconds you get +1 Line a second and Hot Line can't hurt you.` + x3(t("While it's on, every answer adds 3 Heated and keeps it running 1.5 seconds longer.")), {
    low(c, lv) { c.buff('soul.heaterray', t('Space Heater'), v(lv, [8, 10, 12])); c.mem.till = c.s.t + v(lv, [8, 10, 12]); c.fx('fire.shield', 1.2); },
    tick(c, dt) { if (c.s.t >= (c.mem.till ?? -1)) return; if (c.buffStacks('heat')) c.unbuff('heat'); if (every(c, 'h', dt, 1)) c.heal(1); },
    counter(c, _e, lv) { if (lv < 3 || c.s.t >= (c.mem.till ?? -1)) return; c.status('burn', 3); c.mem.till! += 1.5; c.buff('soul.heaterray', t('Space Heater'), c.mem.till! - c.s.t); c.fx('fire.burst', 0.7); },
  }),
  fuseeel: soul('fuseeel', 'Short Fuse', /* tl: 引线短；也指一点就着 */ 'judge', 'fuse', 'rig', (lv, x3) => T`Every move the fish makes lights a fuse. Answer it and the fish takes ${v(lv, [0.59, 0.79, 0.94])} damage. Miss it and you lose 2 Line.` + x3(t('Each answer in a row makes the next bang 40% bigger. The third one also gives a gadget 1 charge, then it starts over.')), {
    judge(c, e, lv) {
      if (e.grade === 'miss') { c.mem.n = 0; c.hurt(2, 'cost'); c.fx('fire.burst', 0.5); return; }
      const n = lv >= 3 ? c.mem.n ?? 0 : 0; c.damage(v(lv, [0.59, 0.79, 0.94]) * (1 + 0.4 * n), 'soul:fuseeel', { tags: ['soul', 'heat', 'gadget'] }); c.fx('fire.chain', 0.5 + 0.3 * n);
      if (lv < 3) return; if (n >= 2) { c.mem.n = 0; c.charge('gadget', 1); } else c.mem.n = n + 1;
    },
  }),
  firepoker: soul('firepoker', 'Gain Boost', /* tl: 增益：把声音推大 */ 'zone', 'stoke', 'heavy', (lv, x3) => T`Every time your line goes into the Red: ${v(lv, [2, 3, 4])} Heated and ${v(lv, [0.42, 0.72, 1])} damage, once every 4 seconds.` + x3(t('At 3 Heated or more, the fish is in a bigger hurry than you are. The Red costs you no Line.')), {
    zone(c, e, lv) { if (e.to !== 'red' || e.from === 'over' || !fighting(c) || !icd(c, 'cd', 4)) return; c.status('burn', v(lv, [2, 3, 4])); c.damage(v(lv, [0.42, 0.72, 1]), 'soul:firepoker', { tags: ['soul', 'heat'] }); c.fx('fire.burst', 0.6); },
    modHurt(c, d, lv) { if (lv >= 3 && d.src === 'red' && c.stacks('burn') >= 3) d.amount = 0; },
  }),
  afterglow: soul('afterglow', 'Comeback Tour', /* tl: 复出巡演 */ 'snap', 'rekindle', 'any', (lv, x3) => T`Just as your line is about to snap, one last spark wakes up. You're back at ${v(lv, [28, 42, 56])} Line and the fish gets ${v(lv, [4, 6, 8])} Heated, once a fight.` + x3(t('For the next 5 seconds, Line damage goes to the fish as fire: 1 Heated for every 5 points.')), {
    snap(c, lv) { if (c.mem.used) return false; c.mem.used = 1; c.heal(v(lv, [28, 42, 56]), true); c.status('burn', v(lv, [4, 6, 8])); c.unhook(-40); if (lv >= 3) c.mem.till = c.s.t + 5; c.time(0.4, 1); c.fx('fire.field', 2); return true; },
    modHurt(c, d) { if (c.s.t < (c.mem.till ?? -1) && d.src !== 'cost' && d.src !== 'debt') { c.mem.eat = (c.mem.eat ?? 0) + d.amount; d.amount = 0; } },
    tick(c) { const n = Math.floor((c.mem.eat ?? 0) / 5); if (n > 0) { c.mem.eat! -= n * 5; c.status('burn', n); } },
  }),
  sailfish: soul('sailfish', 'Tailwind', 'tick', 'sail', 'drift', (lv, x3) => T`Lean to one side for 0.8 seconds and a sail opens. The boat slides ${v(lv, [0.5, 0.7, 0.9])} m closer every second until you straighten up.` + x3(t('Snap your rod to the other side and the sail smacks the fish: 10 Guard damage and 0.65 damage, once every 3 seconds.')), {
    tick(c, dt, lv) {
      const x = c.input.lean[0], s = Math.abs(x) >= 0.6 ? Math.sign(x) : 0; if (!fighting(c) || (c.s.move?.phase === 'act' && isTech(moving(c), 'steer'))) { c.mem.up = 0; return; }
      if (!s) { c.mem.up = Math.max(0, Math.min(0.8, c.mem.up ?? 0) - dt * 2); return; }
      if (c.mem.side && s !== c.mem.side) { if (lv >= 3 && (c.mem.up ?? 0) >= 0.4 && icd(c, 'cd', 3)) { if (!broken(c)) c.posture(10, 'soul:sailfish'); c.damage(0.65, 'soul:sailfish', { tags: ['soul', 'wind'] }); c.fx('wind.beam', 1); } else c.mem.up = 0; } c.mem.side = s;
      c.mem.up = (c.mem.up ?? 0) + dt; if (c.mem.up < 0.8) return; if (every(c, 'p', dt, 0.5)) { c.pull(v(lv, [0.5, 0.7, 0.9]) * 0.5); c.boat({ thrust: 0.4 }); c.fx('wind.trail', 0.3); }
    },
  }),
  hammerhead: soul('hammerhead', 'Anvil Kick', /* tl: 砧子上的底鼓 */ 'counter', 'forge', 'heavy', (lv, x3) => T`Every answer lands like a hammer: ${v(lv, [2.8, 4.1, 5.5])} Guard damage, plus ${v(lv, [0.45, 0.6, 0.8])} for each Heated on the fish. In the Red it counts as 3 more.` + x3(t("Seven hits and you've made something. For 10 seconds, every Strike throws sparks: 0.65 damage and 1 Heated.")), {
    counter(c, _e, lv) {
      if (!broken(c)) c.posture(v(lv, [2.8, 4.1, 5.5]) + v(lv, [0.45, 0.6, 0.8]) * (c.stacks('burn') + (inRed(c) ? 3 : 0)), 'soul:hammerhead'); c.fx('iron.burst', 0.6); if (lv < 3) return;
      c.mem.n = (c.mem.n ?? 0) + 1; if (c.mem.n >= 7) { c.mem.n = 0; c.buff('soul.hammerhead', t('Fresh Off the Anvil'), 10); c.fx('iron.ring', 1.2); }
    },
    strike(c, _e, lv) { if (lv < 3 || !c.buffStacks('soul.hammerhead') || !biting(c)) return; const f = fresh(c); c.damage(0.65 * f, 'soul:hammerhead', { tags: ['soul', 'heat'] }); if (f > 0.6) c.status('burn', 1); c.fx('fire.trail', 0.6); },
  }),
  graywhale: soul('graywhale', 'Static Cloud', 'tick', 'plume', 'volt', (lv, x3) => T`Every ${v(lv, [9, 9, 8])} seconds, up goes a cloud of ash with lightning in it: ${v(lv, [1, 2, 2])} Charge and 1 Winded.` + x3(t("At 8 Charge the cloud thunders on its own: 0.34 damage and 1.1 Guard damage a stack, and the fish's move is canceled.")), {
    tick(c, dt, lv) {
      if (!fighting(c)) return; if (every(c, 'p', dt, v(lv, [9, 9, 8]))) { c.status('charge', v(lv, [1, 2, 2])); c.status('weak', 1); c.fx('thunder.field', 0.7); }
      if (lv >= 3 && c.stacks('charge') >= 8 && c.s.phase === 'fight' && icd(c, 'cd', 8)) { const n = c.consume('charge'); c.damage(n * 0.34, 'soul:graywhale', { tags: ['soul', 'thunder'] }); c.posture(n * 1.1, 'soul:graywhale'); c.interrupt('cancel'); c.fx('thunder.beam', 1.4); }
    },
  }),
  overdrive: soul('overdrive', 'Tube Amp', /* tl: 电子管音箱，越热越好听 */ 'tick', 'furnace', 'heavy', (lv, x3) => T`Your line burns by itself for 0.3 Line a second, and takes a break when you're under 25%. While it burns, the fish always has at least ${v(lv, [3, 4, 5])} Heated, even in deep water.` + x3(t("The hotter the fish, the faster your furnace fills. When it's full, all that heat goes off at once for a sure BREAK, and it starts again.")), {
    tick(c, dt, lv) {
      settle(c, 'soul:overdrive'); if (!fighting(c) || hpf(c) < 0.25) return; const burn = c.stacks('burn');
      if (every(c, 'c', dt, 1)) { c.hurt(0.3, 'cost'); const lo = v(lv, [3, 4, 5]) + 1; if (burn < lo - 0.01) c.status('burn', Math.ceil(lo - burn - 0.01)); c.fx('fire.trail', 0.3); }
      if (lv < 3) return; const q = c.res('soul.overdrive', { name: t('Furnace'), max: 100, color: '#ff5a1f' }), up = whole(c, 'w', (0.35 * burn * dt) / 2) * 2; if (up) c.addRes('soul.overdrive', up); if (q + up < 100 || c.s.phase !== 'fight') return;
      c.addRes('soul.overdrive', -100); c.consume('burn'); c.time(0.5, 0.6); c.fx('fire.field', 2); forceBreak(c, 'soul:overdrive');
    },
  }, { great: true }),
  caldera: soul('caldera', 'Pressure Cooker', /* tl: 高压锅 */ 'tick', 'erupt', 'any', (lv, x3) => T`You're standing on a volcano. Answers, misses and time in the Red all build pressure. At 100 it blows: ${v(lv, [7.5, 10, 12])} damage, 38 Guard damage and 5 Heated. You lose 5 Line too.` + x3(t('The lava sets hard around the fish: its move is canceled and it gets 3 Tangled. Below 20% Stamina, pressure builds twice as fast.')), {
    tick(c, dt, lv) {
      if (!fighting(c)) return; const p = c.res('soul.caldera', { name: t('Pressure|~volcano'), max: 100, color: '#ff3d2f' }), k = lv >= 3 && stamLeft(c) < 0.2 ? 2 : 1;
      const add = whole(c, 'w', ((c.mem.add ?? 0) * k + (inRed(c) ? 6 * dt * k : 0)) / 2) * 2; c.mem.add = 0; if (add) c.addRes('soul.caldera', add); if (p + add < 100) return;
      c.addRes('soul.caldera', -100); c.damage(v(lv, [7.5, 10, 12]), 'soul:caldera', { tags: ['soul', 'heat'] }); if (!broken(c)) c.posture(38, 'soul:caldera'); c.status('burn', 5); c.hurt(5, 'cost'); c.time(0.45, 0.7); c.fx('fire.rain', 2.5); if (lv >= 3) { c.interrupt('cancel'); c.status('snare', 3); }
    },
    counter(c) { c.mem.add = (c.mem.add ?? 0) + 15; },
    fail(c) { c.mem.add = (c.mem.add ?? 0) + 20; },
  }, { great: true }),
};
