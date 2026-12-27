// The Stacks 的 Samples：缠缚与节拍。这里的鱼不跟人拼力气，它们绕着你走，等你自己乱了拍子。
import { T, t } from '../../i18n';
import type { FightCtx, Hooks, Passive } from '../../sim/fight/api';
import type { SpeciesId, Tech } from '../../core/types';
import { powerAt } from '../../sim/fight/api';
import { broken, every, fighting, fresh, has, icd, moving, stamLeft, telling, v } from '../schools/_kit';
import { biting, cleanse, forceBreak, payable, settle, soul } from './sunny';

const TANGLE: Tech[] = ['oppose', 'arc', 'unwind', 'pluck', 'pump'];
/** 撞客：一头顶上去，三阶时把它顶出火气来 */
const bump = (c: FightCtx, n: number, lv: number) => {
  c.posture(v(lv, [8, 11, 14]) * n, 'soul:sweetfish'); c.fx('water.burst', 0.6 + 0.3 * n);
  if (lv >= 3) c.after(0.8, (k) => { if (k.s.phase === 'fight' && !moving(k)) { k.mem.grudge = 1; k.provoke('charge'); } });
};
const dirBit = (x: number, y: number) => (Math.hypot(x, y) < 0.6 ? 0 : Math.abs(x) > Math.abs(y) ? (x > 0 ? 4 : 1) : y > 0 ? 2 : 8);

export const SOULS_STACKS: Record<SpeciesId, Passive> = {
  glassfish: soul('glassfish', 'Cross-Stitch', 'note', 'stitch', 'remix', (lv, x3) => T`Switch between Reel and Give to sew a stitch. Every ${v(lv, [6, 5, 5])} stitches tie a knot: 1 Tangled and ${v(lv, [0.6, 0.85, 1.1])} damage.` + x3(t('At 3 Tangled the thread pulls tight: 2.1 damage and 4 m closer, once every 12 seconds.')), {
    note(c, n, lv) {
      if (n > 1 || !fighting(c)) return; if ((c.mem.last ?? 0) === n + 1) return; c.mem.last = n + 1; c.mem.n = (c.mem.n ?? 0) + 1; if (c.mem.n < v(lv, [6, 5, 5])) return;
      c.mem.n = 0; c.status('snare', 1); c.damage(v(lv, [0.6, 0.85, 1.1]), 'soul:glassfish', { tags: ['soul'] }); c.fx('spirit.chain', 0.6);
      if (lv >= 3 && c.stacks('snare') >= 3 && icd(c, 'cd', 12)) { c.damage(2.1, 'soul:glassfish', { tags: ['soul'] }); c.pull(4); c.fx('spirit.beam', 1); }
    },
  }),
  confettijelly: soul('confettijelly', 'Silent Disco', /* tl: 戴着耳机跳的无声舞会 */ 'note', 'chill', 'frost', (lv, x3) => T`Every beat you spend with your hands off adds ${v(lv, [1, 1, 2])} Chill and gives back ${v(lv, [2.1, 3.1, 4.2])} Line.` + x3(t('When the fish freezes, confetti goes off inside the ice: +4 Line, and your Slip drops to zero.')), {
    note(c, n, lv) { if (n !== 4 || !fighting(c)) return; c.status('chill', v(lv, [1, 1, 2])); c.heal(v(lv, [2.1, 3.1, 4.2])); c.fx('ice.ring', 0.3); },
    frozen(c, lv) { if (lv < 3) return; c.heal(4); c.unhook(-100); c.fx('ice.shatter', 1); },
  }),
  mudskipper: soul('mudskipper', 'Skip Track', /* tl: 跳到下一首 */ 'splash', 'cooldown', 'any', (lv, x3) => T`Every splash takes ${v(lv, [1.2, 1.6, 2])} seconds off all your cooldowns. A fish within 4 m of the surface counts as a splash every 3 seconds.` + x3(t('The first skill within 4 seconds of a splash gives you back 40% of its Hype.')), (() => {
    const hop = (c: FightCtx, lv: number) => { c.cooldown('all', v(lv, [1.2, 1.6, 2])); c.mem.hop = c.s.t + 4; c.fx('water.ring', 0.4); };
    return {
      splash: hop,
      tick(c, dt, lv) { if (c.s.phase === 'fight' && c.s.fish.y > -4 && c.s.fish.y <= 0) { if (every(c, 's', dt, 3)) hop(c, lv); } else c.mem.s = 0; },
      skill(c, e, lv) { if (lv < 3 || c.s.t > (c.mem.hop ?? -1)) return; c.mem.hop = -1; const a = [...c.loadout.actives, ...(c.loadout.ult ? [c.loadout.ult] : [])].find((x) => x.def.id === e.id); if (a && a.def.cost > 0) { const n = a.def.cost * 0.4; c.after(0.05, (k) => k.jin(n)); } },
    } satisfies Hooks;
  })()),
  sweetfish: soul('sweetfish', 'Opening Act', /* tl: 暖场嘉宾 */ 'chain', 'rival', 'crew', (lv, x3) => T`When you hook a fish, your own sweetfish headbutts it: ${v(lv, [8, 11, 14])} Guard damage. Each Chain link makes it hit harder, up to 3 times as hard.` + x3(t('The fish takes it personally and charges you first. Answer that move for 18 more Guard damage.')), {
    hooked(c, e, lv) { if (e.grade !== 'miss') bump(c, 1, lv); },
    chain(c, e, lv) { bump(c, Math.min(3, 1 + e.n), lv); },
    counter(c, e, lv) { if (lv < 3 || !c.mem.grudge) return; c.mem.grudge = 0; if (e.tech === 'chase') { c.posture(18, 'soul:sweetfish'); c.fx('water.shatter', 1); } },
    fail(c) { c.mem.grudge = 0; },
  }),
  lilyperch: soul('lilyperch', 'Stereo Pan', /* tl: 声音在左右声道间移动 */ 'tick', 'compass', 'remix', (lv, x3) => T`Lean left, up, right and down, in any order, to pick a flower: ${v(lv, [1.3, 2, 2.5])} damage and +${v(lv, [3, 4, 5])} Hype, once every 6 seconds.` + x3(t('If the fish was just starting a move, that counts as a GOOD, once every 14 seconds.')), {
    tick(c, _dt, lv) {
      if (!fighting(c)) return; const [x, y] = c.input.lean, b = dirBit(x, y); if (b) c.mem.b = (c.mem.b ?? 0) | b; if (c.mem.b !== 15 || !icd(c, 'cd', 6)) return;
      c.mem.b = 0; c.damage(v(lv, [1.3, 2, 2.5]), 'soul:lilyperch', { tags: ['soul', 'music'] }); c.jin(v(lv, [3, 4, 5])); c.fx('wood.ring', 0.8);
      if (lv >= 3 && telling(c) && icd(c, 'cd2', 14)) c.interrupt('counter', 'good');
    },
  }),
  peacockbass: soul('peacockbass', 'Early Bird', 'judge', 'ambush', 'any', (lv, x3) => T`Every CALLED IT! deals ${v(lv, [21, 31, 42])} Guard damage and gives +${v(lv, [3, 4, 5])} Hype.` + x3(t('Two in a row and you can read its mind. Its next move is canceled before it starts.')), {
    judge(c, e, lv) {
      if (e.grade === 'miss' || !e.m.early) { c.mem.k = 0; return; }
      c.posture(v(lv, [21, 31, 42]), 'soul:peacockbass'); c.jin(v(lv, [3, 4, 5])); c.fx('spirit.mark', 0.6); c.mem.k = (c.mem.k ?? 0) + 1; if (lv >= 3 && c.mem.k >= 2) { c.mem.k = 0; c.mem.see = 1; }
    },
    move(c, m, lv) { if (lv < 3 || !c.mem.see) return; c.mem.see = 0; const id = m.id; c.after(0.2, (k) => { if (telling(k)?.id === id && k.interrupt('cancel')) k.fx('spirit.shatter', 0.8); }); },
  }),
  snapturtle: soul('snapturtle', 'Hard Limiter', /* tl: 硬限幅器：声音再大也不许超过一条线 */ 'modHurt', 'cap', 'any', (lv, x3) => T`Any Line hit bigger than ${v(lv, [14, 12, 10])} is cut down to ${v(lv, [14, 12, 10])}, once every 12 seconds.` + x3(t("Then the turtle clamps down. For 5 seconds you can't Slip, and the fish comes 0.8 m closer every second.")), {
    modHurt(c, d, lv) { const cap = v(lv, [14, 12, 10]); if (!payable(d.src) || d.amount <= cap || !icd(c, 'cd', 12)) return; d.amount = cap; c.mem.bite = c.s.t + 5; c.mem.show = 1; },
    tick(c, dt, lv) { if (c.mem.show) { c.mem.show = 0; c.fx('wood.shield', 1); } if (lv < 3 || c.s.t > (c.mem.bite ?? -1)) return; if (every(c, 'u', dt, 0.25)) c.unhook(-10); if (every(c, 'p', dt, 1)) c.pull(0.8); },
  }),
  snook: soul('snook', 'Upstroke', /* tl: 吉他的上拨 */ 'strike', 'uplift', 'volt', (lv, x3) => T`Strike with your rod up and the line tight: ${v(lv, [0.31, 0.41, 0.5])} damage and ${v(lv, [2.5, 3.5, 4.5])} Guard damage. Rapid Strikes hit softer.` + x3(t('Do it while the fish is diving and the dive is canceled, once every 12 seconds.')), {
    strike(c, _e, lv) {
      if (!biting(c) || c.input.lean[1] < 0.5) return; const f = fresh(c); c.damage(v(lv, [0.31, 0.41, 0.5]) * f, 'soul:snook', { tags: ['soul'] }); if (!broken(c)) c.posture(v(lv, [2.5, 3.5, 4.5]) * f, 'soul:snook');
      if (lv >= 3 && has(moving(c), 'deep') && icd(c, 'cd', 12)) { c.interrupt('cancel'); c.fx('water.beam', 1); }
    },
  }, { bot: { strikeEvery: 2.2 } }),
  stripedbass: soul('stripedbass', 'Noise Gate', /* tl: 噪声门：把杂音关在外面 */ 'tick', 'rinse', 'flow', (lv, x3) => T`When Slip reaches ${v(lv, [24, 20, 16])}, it drops to zero and every bad effect on you washes off, once every ${v(lv, [14, 12, 10])} seconds.` + x3(t('The fish gets it all in the face: 7.5 Guard damage for every 10 Slip.')), {
    tick(c, _dt, lv) { const h = c.s.line.hook; if (!fighting(c) || h < v(lv, [24, 20, 16]) || !icd(c, 'cd', v(lv, [14, 12, 10]))) return; c.unhook(-h); cleanse(c); c.fx('water.ring', 1); if (lv >= 3 && !broken(c)) c.posture(h * 0.75, 'soul:stripedbass'); },
  }),
  hurdlemullet: soul('hurdlemullet', 'High Bar', /* tl: 跳高的横杆 */ 'counter', 'gate', 'any', (lv, x3) => T`Answer ${v(lv, [5, 4, 4])} moves in a row without a miss and get +${v(lv, [18, 22, 25])}% damage for 8 seconds.` + x3(t('Clearing the bar also makes all your skills ready again.')), {
    counter(c, _e, lv) { c.mem.n = (c.mem.n ?? 0) + 1; if (c.mem.n < v(lv, [5, 4, 4])) return; c.mem.n = 0; c.buff('soul.hurdlemullet', t('Over the Bar'), 8, { mods: { power: { mul: 1 + v(lv, [0.18, 0.22, 0.25]) } } }); c.fx('gold.beam', 1); if (lv >= 3) c.cooldown('all', 60); },
    fail(c) { c.mem.n = 0; },
  }),
  marbleeel: soul('marbleeel', 'Wraparound', 'counter', 'snare', 'flow', (lv, x3) => T`Answer a Counter, Weave, Spin, Pluck or Pump move and you wrap the fish right back: 1 Tangled for ${v(lv, [5, 6, 7])} seconds, ${v(lv, [9, 13, 16])} Guard damage and ${v(lv, [0.5, 1, 1.5])} m closer.` + x3(t('At 3 Tangled it all squeezes at once: 4.3 damage and 29 Guard damage. Then the knot comes loose.')), {
    counter(c, e, lv) {
      if (!TANGLE.includes(e.tech)) return; c.status('snare', 1, v(lv, [5, 6, 7])); c.pull(v(lv, [0.5, 1, 1.5])); if (!broken(c)) c.posture(v(lv, [9, 13, 16]), 'soul:marbleeel'); c.fx('water.chain', 0.6);
      if (lv >= 3 && c.stacks('snare') >= 3) { c.consume('snare'); c.damage(4.3, 'soul:marbleeel', { tags: ['soul'] }); if (!broken(c)) c.posture(29, 'soul:marbleeel'); c.fx('water.shatter', 1); }
    },
  }),
  grandpacat: soul('grandpacat', 'Mud Bass', /* tl: 浑厚的低音；mud 是泥 */ 'companion', 'stir', 'crew', (lv, x3) => T`Every ${v(lv, [6, 5, 4])} Bandmate moves, an old catfish stirs up the mud and the whole band plays again. No band? It bites on its own every ${v(lv, [9, 8, 7])} seconds for ${v(lv, [1.4, 1.9, 2.2])} damage.` + x3(t("The mud drives the fish crazy. If it's resting it has to make a move, and your timing is 30% wider, once every 14 seconds.")), (() => {
    const stir = (c: FightCtx, lv: number) => { c.fx('water.field', 0.6); if (lv >= 3 && c.s.phase === 'fight' && !moving(c) && icd(c, 'cd', 14)) { c.buff('soul.grandpacat', t('Muddy Water'), 5, { mods: { window: { mul: 1.3 } } }); c.provoke(); } };
    return {
      companion(c, _e, lv) { c.mem.n = (c.mem.n ?? 0) + 1; if (c.mem.n < v(lv, [6, 5, 4])) return; c.mem.n = 0; c.order('all', 'bite'); stir(c, lv); },
      tick(c, dt, lv) { if (!fighting(c) || c.s.companions.length) return; if (every(c, 's', dt, v(lv, [9, 8, 7]))) { c.damage(v(lv, [1.4, 1.9, 2.2]), 'soul:grandpacat', { tags: ['soul'] }); stir(c, lv); } },
    } satisfies Hooks;
  })()),
  alligatorgar: soul('alligatorgar', 'Closing Time', 'modDamage', 'execute', 'heavy', (lv, x3) => T`Once its Stamina is under ${v(lv, [35, 40, 45])}%, you deal +${v(lv, [12, 15, 16])}% damage.` + x3(t('At 7% Stamina, one last chomp ends it. Headliners and Titans are too big to chomp.')), {
    modDamage(c, d, lv) { if (stamLeft(c) < v(lv, [0.35, 0.4, 0.45])) d.inc += v(lv, [0.12, 0.15, 0.16]); },
    tick(c, _dt, lv) { if (lv < 3 || !fighting(c) || c.s.fish.inst.tier >= 9 || stamLeft(c) > 0.07 || c.s.fish.stamina <= 0 || !icd(c, 'cd', 5)) return; c.damage((c.s.fish.stamina / powerAt(c.loadout.gear)) * 1.05, 'soul:alligatorgar', { tags: ['soul'], raw: true }); c.fx('blood.shatter', 1); },
  }),
  leafray: soul('leafray', 'Wet Blanket', /* tl: 扫兴的人；字面是一条湿毯子 */ 'break', 'net', 'rig', (lv, x3) => T`On a BREAK, a giant leaf lands on the fish. For ${v(lv, [5, 6, 7])} seconds it takes ${v(lv, [0.18, 0.26, 0.33])} damage a second and your Slip keeps going down.` + x3(t('When the leaf lifts, a gadget gets 1 charge back and the fish gets 2 Tangled.')), {
    break(c, lv) {
      const f = c.s.fish, d = v(lv, [0.18, 0.26, 0.33]);
      c.prop('net', v(lv, [5, 6, 7]), { x: f.x, y: f.y, z: f.z }, 1, { follow: 'fish', every: 1, pulse: (k) => { k.damage(d, 'soul:leafray', { tags: ['soul', 'gadget'] }); k.unhook(-4); }, end: (k) => { if (lv >= 3) { k.charge('gadget', 1); k.status('snare', 2); } } }); c.fx('wood.field', 1);
    },
  }),
  ziplineeel: soul('ziplineeel', 'Whammy Bar', /* tl: 吉他的摇把 */ 'modTension', 'bend', 'drift', (lv, x3) => T`When the tension goes over the top, your rod bends for ${v(lv, [0.8, 1.1, 1.4])} seconds and the line can't snap. Then it whips back for ${v(lv, [6, 8, 10])} Guard damage. Once every 9 seconds.` + x3(t('The whip throws your boat forward too, 4 m closer.')), {
    modTension(c, t, lv) { const now = c.s.t; if (now < (c.mem.till ?? -1)) return Math.min(t, 0.99); if (t <= 1 || !fighting(c) || !icd(c, 'cd', 9)) return t; c.mem.till = now + v(lv, [0.8, 1.1, 1.4]); c.mem.bent = 1; return 0.99; },
    tick(c, _dt, lv) { if (!c.mem.bent || c.s.t < (c.mem.till ?? 0)) return; c.mem.bent = 0; if (!fighting(c)) return; if (!broken(c)) c.posture(v(lv, [6, 8, 10]), 'soul:ziplineeel'); c.fx('wood.beam', 1); if (lv >= 3) { c.boat({ thrust: 1.6 }); c.pull(4); } },
  }),
  paddlefish: soul('paddlefish', 'Long Distance Call', 'stage', 'elegy', 'remix', (lv, x3) => T`At every new Verse, something far away answers you: +${v(lv, [10, 15, 21])} Line, +${v(lv, [6, 8, 10])} Hype, and every bad effect is gone.` + x3(t('If your line is about to snap, it answers one last time and puts you back at 15 Line. After that it stays quiet for the rest of the fight.')), {
    stage(c, e, lv) { if (e.stage < 2 || c.mem.gone) return; c.heal(v(lv, [10, 15, 21]), true); c.jin(v(lv, [6, 8, 10])); cleanse(c); c.fx('sound.ring', 1); },
    snap(c, lv) { if (lv < 3 || c.mem.gone) return false; c.mem.gone = 1; c.heal(15, true); c.time(0.35, 1.4); c.fx('sound.shatter', 2); return true; },
  }),
  fogmachine: soul('fogmachine', 'Stage Fog', /* tl: 舞台烟雾 */ 'move', 'fog', 'any', (lv, x3) => T`For every ${v(lv, [4, 3, 2])} moves you answer by hand, the next one gets lost in the fog. It counts as a GOOD.` + x3(t('It counts as a PERFECT instead, and the fish comes out of the fog with 2 Dizzy.')), {
    move(c, m, lv) {
      if ((c.mem.n ?? 0) < v(lv, [4, 3, 2])) return; c.mem.n = 0; const id = m.id; c.fx('ink.field', 1.2);
      c.after(m.tell * 0.75, (k) => { if (telling(k)?.id !== id) return; if (k.interrupt('counter', lv >= 3 ? 'perfect' : 'good') && lv >= 3) k.status('drunk', 2); k.fx('water.field', 1); });
    },
    judge(c, e) { if (e.grade !== 'miss' && e.via !== 'gadget' && e.via !== 'song') c.mem.n = (c.mem.n ?? 0) + 1; },
  }, { great: true }),
  mossback: soul('mossback', 'Heavy Rotation', /* tl: 电台里反复播放的热门歌；字面是「很重地转」 */ 'tick', 'island', 'drift', (lv, x3) => T`Your boat weighs as much as an island, so nothing tows it fast. Every ${v(lv, [12, 11, 10])} m the fish pulls away costs it ${v(lv, [5, 7, 9])} Guard damage and adds 1 Tangled.` + x3(t('After 10 of those, the island rolls over: a sure BREAK, and the fish is hauled back 15 m.')), {
    tick(c, dt, lv) {
      settle(c, 'soul:mossback'); const D = c.s.line.dist, d = D - (c.mem.d ?? D); c.mem.d = D; if (!fighting(c)) return;
      if (c.s.boat.towed && every(c, 'k', dt, 0.4)) c.boat({ anchor: 0.6 }); if (every(c, 'g', dt, 6)) c.fx('wood.ring', 0.4); if (d <= 0 || d > 30) return;
      c.mem.far = (c.mem.far ?? 0) + d; if (c.mem.far < v(lv, [12, 11, 10])) return; c.mem.far = 0; if (!broken(c)) c.posture(v(lv, [5, 7, 9]), 'soul:mossback'); c.status('snare', 1); c.fx('wood.burst', 0.8);
      if (lv < 3) return; c.mem.n = (c.mem.n ?? 0) + 1; if (c.mem.n >= 10) { c.mem.n = 0; c.time(0.4, 0.8); c.pull(15); c.fx('wood.shatter', 3); forceBreak(c, 'soul:mossback'); }
    },
    chain(c) { c.mem.d = c.s.line.dist; },
  }, { great: true }),
};
