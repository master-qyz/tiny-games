// Sunny Cay 的 Samples。立意是「把这条鱼的本事借给你」：距离、滞空、分身小鱼。
// 强度按 BUDGET.soul 估：三阶约合每秒 0.1 伤，一二阶为其四成与七成；带条件的可上浮到 1.6 倍。
import { T, t } from '../../i18n';
import type { BotHint, Hooks, Passive, StatMods, FightCtx } from '../../sim/fight/api';
import type { SchoolId, SpeciesId } from '../../core/types';
import { broken, every, fighting, fresh, hpf, icd, inRed, isTech, moving, taut, telling, v } from '../schools/_kit';

/** 三档数值 */
export type L3 = readonly [number, number, number];
/** 主句与三阶那句拼在一起：西文隔一个空格，译文以全角句号收尾时不隔 */
export const join3 = (lv: number, text: (lv: number, x3: (s: string) => string) => string) => { let more = ''; const s = text(lv, (x) => { if (lv >= 3) more = x; return ''; }); return more ? s + (/[\u3002\uff01\uff1f\u300d]$/.test(s) ? '' : ' ') + more : s; };
/** Sample 构造。text(lv, x3) 里第二参只在三阶生效，规则变化都写在那里 */
export const soul = (id: SpeciesId, name: string, on: keyof Hooks, verb: string, to: SchoolId | 'any', text: (lv: number, three: (s: string) => string) => string, hooks: Hooks, o: { mods?: (lv: number) => StatMods; great?: boolean; bot?: BotHint } = {}): Passive => ({
  id: 'soul:' + id, name, max: 3, sig: { on, verb, for: to }, ...(o.great ? { tags: ['great'] } : {}), desc: (lv) => join3(lv, text), ...(o.mods ? { mods: o.mods } : {}), ...(o.bot ? { bot: o.bot } : {}), hooks,
});
/** 不许碰的弦伤：自己花的、欠下的 */
export const payable = (src: string) => src !== 'cost' && src !== 'debt';
/** 玩家身上能洗掉的负面 */
export const AILS = ['heat', 'snarl', 'ice', 'weed', 'numb'];
export const cleanse = (c: FightCtx) => { for (const a of AILS) if (c.buffStacks(a)) c.unbuff(a); };
/** 顿竿类只认绷着弦的顿；破势时也算 */
export const biting = (c: FightCtx) => taut(c) || broken(c);
/** 必定破势：正翻着时先记账，等它翻过身来再结 */
export const forceBreak = (c: FightCtx, src: string) => { if (broken(c)) { c.mem.owe = 1; return; } c.mem.owe = 0; c.posture(999, src); };
export const settle = (c: FightCtx, src: string) => { if (c.mem.owe && c.s.phase === 'fight') forceBreak(c, src); };


const cloak = (c: FightCtx, lv: number) => { c.interrupt('cancel'); c.buff('soul.reefsquid', t('Fading Out'), v(lv, [5, 6, 7])); c.unhook(-20); c.fx('ink.field', 1); };
const cannon = (c: FightCtx, lv: number) => { c.damage(v(lv, [0.7, 1, 1.2]), 'soul:triggerfish', { tags: ['soul', 'gadget'] }); if (!broken(c)) c.posture(3, 'soul:triggerfish'); c.fx('iron.beam', 0.8); };

export const SOULS_SUNNY: Record<SpeciesId, Passive> = {
  sardine: soul('sardine', 'Double Tap', /* tl: 连点两下 */ 'strike', 'shoal', 'volt', (lv, x3) => T`Strike on a tight line and 2 little echoes follow it in for ${v(lv, [0.09, 0.12, 0.15])} damage each. Rapid Strikes hit softer.` + x3(t('The echoes save up. After 12 Strikes, they take the Line damage from one miss for you.')), {
    strike(c, _e, lv) {
      if (!biting(c)) return; const d = v(lv, [0.09, 0.12, 0.15]) * fresh(c);
      for (let i = 0; i < 2; i++) c.after(0.12 + 0.13 * i, (k) => { k.damage(d, 'soul:sardine', { tags: ['soul', 'shoal'] }); });
      c.fx('spirit.trail', 0.5); if (lv >= 3) c.mem.g = Math.min(12, (c.mem.g ?? 0) + 1);
    },
    modHurt(c, d, lv) { if (lv >= 3 && d.src === 'miss' && (c.mem.g ?? 0) >= 12) { d.amount = 0; c.mem.g = 0; c.mem.show = 1; } },
    tick(c) { if (c.mem.show) { c.mem.show = 0; c.fx('spirit.shield', 1); } },
  }, { bot: { strikeEvery: 2.2 } }),
  clownfish: soul('clownfish', 'House Band', /* tl: 驻场乐队 */ 'start', 'summon', 'crew', (lv, x3) => T`At the start, and at every Chain link, a clownfish guards your boat for ${v(lv, [25, 35, 45])} seconds and blocks small hits.` + x3(t("While it's here it takes on anything that charges the boat. That move counts as a GOOD, once every 20 seconds.")), {
    start(c, lv) { c.summon({ sp: 'clownfish', dur: v(lv, [25, 35, 45]), lv: v(lv, [2, 4, 6]) }); },
    chain(c, _e, lv) { c.summon({ sp: 'clownfish', dur: v(lv, [25, 35, 45]), lv: v(lv, [2, 4, 6]) }); },
    move(c, m, lv) {
      if (lv < 3 || m.tech !== 'chase' || !c.s.companions.some((x) => x.sp === 'clownfish') || !icd(c, 'cd', 20)) return;
      const id = m.id; c.after(m.tell * 0.7, (k) => { if (telling(k)?.id === id && k.interrupt('counter', 'good')) k.fx('spirit.burst', 1); });
    },
  }),
  flyingfish: soul('flyingfish', 'Glide FM', /* tl: 像一个电台名：滑翔台 */ 'jump', 'glide', 'drift', (lv, x3) => T`Reel ${v(lv, [4, 6, 8])}% faster. When the fish leaves the water, your boat surfs in ${v(lv, [3, 4.5, 6])} m closer.` + x3(t("While it's in the air, your line can't snap.")), {
    jump(c, lv) { c.pull(v(lv, [3, 4.5, 6])); c.boat({ thrust: 0.8 }); c.fx('wind.trail', 0.8); },
    modTension: (c, t, lv) => (lv >= 3 && c.s.fish.y > 0 ? Math.min(t, 0.95) : t),
  }, { mods: (lv) => ({ reel: { mul: 1 + v(lv, [0.04, 0.06, 0.08]) } }) }),
  seahorse: soul('seahorse', 'Slow Dance', 'tick', 'drunk', 'any', (lv, x3) => T`Every ${v(lv, [4, 3.2, 2.5])} seconds in the Sweet Spot, the fish gets 1 Dizzy and takes ${v(lv, [3.3, 4.4, 5.7])} Guard damage. Dizzy makes your timing easier.` + x3(t('At 5 Dizzy it trips over itself. The move it was starting is canceled, and its head clears.')), {
    tick(c, dt, lv) {
      if (c.s.phase !== 'fight') return;
      if (c.s.line.zone === 'sweet' && every(c, 'w', dt, v(lv, [4, 3.2, 2.5]))) { c.status('drunk', 1); c.posture(v(lv, [3.3, 4.4, 5.7]), 'soul:seahorse'); }
      if (lv >= 3 && telling(c) && c.stacks('drunk') >= 5 && c.interrupt('cancel')) { c.consume('drunk'); c.fx('water.ring', 1); }
    },
  }),
  pufferfish: soul('pufferfish', 'Fuzz Ball', /* tl: 毛球；fuzz 也是吉他的失真音色 */ 'fail', 'thorns', 'heavy', (lv, x3) => T`Miss a move and you puff up too: ${v(lv, [7, 10, 13])} Guard damage and ${v(lv, [3, 4, 5])} Rattled.` + x3(t('Answer a move within 6 seconds and you win back half the Line you just lost.')), {
    fail(c, _e, lv) { c.posture(v(lv, [7, 10, 13]), 'soul:pufferfish'); c.status('bleed', v(lv, [3, 4, 5])); c.mem.till = c.s.t + 6; c.fx('blood.burst', 0.7); },
    modHurt(c, d) { if (d.src === 'miss') c.mem.lost = d.amount; },
    counter(c, _e, lv) { if (lv >= 3 && c.s.t < (c.mem.till ?? -1) && (c.mem.lost ?? 0) > 0) { c.heal(Math.min(12, c.mem.lost! * 0.5)); c.mem.lost = 0; c.mem.till = -1; } },
  }),
  reefsquid: soul('reefsquid', 'Fade Out', /* tl: 曲终渐弱，也是渐隐 */ 'low', 'cloak', 'any', (lv, x3) => T`The first time your Line drops below 30%, you fade: its move is canceled, Slip drops by 20, and you take half damage for ${v(lv, [5, 6, 7])} seconds.` + x3(t('Every new Verse loads one more Fade Out.')), {
    low(c, lv) { cloak(c, lv); },
    stage(c, _e, lv) { if (lv >= 3) c.mem.bag = 1; },
    tick(c, _dt, lv) { if (c.mem.bag && fighting(c) && hpf(c) < 0.3 && !c.buffStacks('soul.reefsquid')) { c.mem.bag = 0; cloak(c, lv); } },
    modHurt(c, d) { if (payable(d.src) && c.buffStacks('soul.reefsquid')) d.amount *= 0.5; },
  }),
  grouper: soul('grouper', 'Room Reverb', /* tl: 房间混响 */ 'tick', 'burrow', 'rig', (lv, x3) => T`While the fish dives or hides in a hole, it gets 1 Marked a second. When it comes out, each second in there costs it ${v(lv, [0.44, 0.62, 0.81])} damage and 3.7 Guard damage.` + x3(t("You can send it in yourself. While it's resting, lean down and Give for 1 second, once every 18 seconds.")), {
    tick(c, dt, lv) {
      const inside = c.buffStacks('burrowed') > 0 || isTech(moving(c), 'hoist', 'pluck');
      if (inside) { c.mem.sec = Math.min(8, (c.mem.sec ?? 0) + dt); if (every(c, 'h', dt, 1)) c.status('mark', 1); }
      else if ((c.mem.sec ?? 0) > 0) { const n = c.mem.sec!; c.mem.sec = 0; if (n > 0.6 && fighting(c)) { c.damage(n * v(lv, [0.44, 0.62, 0.81]), 'soul:grouper', { tags: ['soul'] }); if (!broken(c)) c.posture(n * 3.7, 'soul:grouper'); c.fx('gold.shatter', n / 4); } }
      if (lv < 3 || c.s.phase !== 'fight' || moving(c) || !(c.input.give && c.input.lean[1] <= -0.6)) { c.mem.p = 0; return; }
      c.mem.p = (c.mem.p ?? 0) + dt; if (c.mem.p >= 1 && icd(c, 'cd', 18)) { c.mem.p = 0; c.provoke('burrow'); c.fx('gold.mark', 1); }
    },
  }),
  mackerel: soul('mackerel', 'Cold Open', /* tl: 不报幕直接开演；也有「冷」的意思 */ 'break', 'chill', 'frost', (lv, x3) => T`On a BREAK, add ${v(lv, [3, 4, 5])} Chill and deal ${v(lv, [1.2, 2, 2.8])} damage.` + x3(t('When it gets back up, it stays Frozen for another 1.5 seconds.')), {
    break(c, lv) { c.status('chill', v(lv, [3, 4, 5])); c.damage(v(lv, [1.2, 2, 2.8]), 'soul:mackerel', { tags: ['soul', 'cold'] }); c.fx('ice.field', 0.8); },
    breakEnd(c, lv) { if (lv >= 3) c.status('freeze', 1, 1.5); },
  }),
  triggerfish: soul('triggerfish', 'Auto Reload', 'counter', 'reload', 'rig', (lv, x3) => T`For every ${v(lv, [4, 4, 3])} moves you answer, a gadget gets 1 charge back. No gadget? You fire a Plunger Cannon instead: ${v(lv, [2.5, 3.6, 4.3])} damage and 3 Guard damage.` + x3(t('Strike in the Red and the cannon goes off by itself, once every 9 seconds.')), {
    counter(c, _e, lv) { c.mem.n = (c.mem.n ?? 0) + 1; if (c.mem.n < v(lv, [4, 4, 3])) return; c.mem.n = 0; if (c.charge('gadget', 1) <= 0) cannon(c, lv); else c.fx('iron.mark', 0.6); },
    strike(c, _e, lv) { if (lv >= 3 && inRed(c) && icd(c, 'cd', 9)) cannon(c, lv); },
  }),
  trumpetfish: soul('trumpetfish', 'Call and Response', /* tl: 一领一和的唱法 */ 'note', 'refrain', 'remix', (lv, x3) => T`Play 3 different actions in a row and the old bones answer: ${v(lv, [0.18, 0.27, 0.36])} damage and +1 Hype.` + x3(t('On the 7th answer the whole whale joins in. The fish stops to listen, its move is canceled, and it takes 0.5 damage.')), {
    note(c, n, lv) {
      const a = c.mem.a ?? -1, b = c.mem.b ?? -1; c.mem.a = b; c.mem.b = n; if (!fighting(c) || a < 0 || b < 0 || a === b || b === n || a === n) return;
      c.mem.a = c.mem.b = -1; c.damage(v(lv, [0.18, 0.27, 0.36]), 'soul:trumpetfish', { tags: ['soul', 'music'] }); c.jin(1); c.fx('sound.ring', 0.4);
      if (lv < 3) return; c.mem.k = (c.mem.k ?? 0) + 1; if (c.mem.k >= 7) { c.mem.k = 0; c.interrupt('cancel'); c.damage(0.5, 'soul:trumpetfish', { tags: ['soul', 'music'] }); c.fx('sound.field', 1); }
    },
  }),
  mahi: soul('mahi', 'Color Cycle', 'jump', 'color', 'any', (lv, x3) => T`Every jump and every BREAK changes the color of your line. Green: +${v(lv, [7.2, 11, 14])} Line. Blue: 12% wider timing for 6 seconds. Gold: +${v(lv, [12, 15, 18])}% damage for 6 seconds. Silver: +${v(lv, [6, 8, 10])} Hype.` + x3(t('Get through all four colors for a sure BREAK, once every 45 seconds.')), (() => {
    const turn = (c: FightCtx, lv: number) => {
      const i = c.mem.i ?? 0; c.mem.i = (i + 1) % 4;
      if (i === 0) c.heal(v(lv, [7.2, 11, 14])); else if (i === 1) c.buff('soul.guitou1', t('Blue Phase'), 6, { mods: { window: { mul: 1.12 } } });
      else if (i === 2) c.buff('soul.guitou2', t('Gold Phase'), 6, { mods: { power: { mul: 1 + v(lv, [0.12, 0.15, 0.18]) } } }); else c.jin(v(lv, [6, 8, 10]));
      c.fx(['wood.trail', 'water.trail', 'gold.trail', 'spirit.trail'][i]!, 1);
      if (i === 3 && lv >= 3 && icd(c, 'cd', 45)) forceBreak(c, 'soul:mahi');
    };
    return { jump: turn, break: turn, tick: (c: FightCtx) => settle(c, 'soul:mahi') };
  })()),
  moray: soul('moray', 'Slapback', /* tl: 一种很短的回声 */ 'strike', 'rebite', 'volt', (lv, x3) => T`Strike on a tight line and a second bite lands half a second later: ${v(lv, [0.15, 0.22, 0.3])} damage and ${v(lv, [2, 2.8, 3.5])} Guard damage. Rapid Strikes hit softer.` + x3(t('The second bite holds on: 1 Tangled and 1 m closer, once every 8 seconds.')), {
    strike(c, _e, lv) {
      if (!biting(c)) return; const f = fresh(c);
      c.after(0.5, (k) => { if (!fighting(k)) return; k.damage(v(lv, [0.15, 0.22, 0.3]) * f, 'soul:moray', { tags: ['soul'] }); if (!broken(k)) k.posture(v(lv, [2, 2.8, 3.5]) * f, 'soul:moray'); k.fx('blood.mark', 0.4); if (lv >= 3 && icd(k, 'cd', 8)) { k.status('snare', 1); k.pull(1); } });
    },
  }, { bot: { strikeEvery: 2.2 } }),
  yellowfin: soul('yellowfin', 'Tape Rewind', /* tl: 磁带倒带 */ 'tick', 'distance', 'flow', (lv, x3) => T`Records up to ${v(lv, [20, 25, 30])} m of the line it runs out. For every 6 m you reel back in, it takes ${v(lv, [0.68, 1, 1.3])} damage.` + x3(t('When the tape is full, its move is canceled and it gets 3 Winded, once every 15 seconds.')), {
    tick(c, _dt, lv) {
      const D = c.s.line.dist, d = D - (c.mem.d ?? D), cap = v(lv, [20, 25, 30]); c.mem.d = D; if (!fighting(c) || Math.abs(d) > 30) return;
      if (d > 0) { const was = c.mem.far ?? 0; c.mem.far = Math.min(cap, was + d); if (lv >= 3 && was < cap && c.mem.far >= cap && icd(c, 'cd', 15)) { c.interrupt('cancel'); c.status('weak', 3); c.fx('wind.shatter', 1); } }
      else if (d < 0 && (c.mem.far ?? 0) > 0) { const k = Math.min(-d, c.mem.far!); c.mem.far! -= k; c.mem.back = (c.mem.back ?? 0) + k; while (c.mem.back! >= 6) { c.mem.back! -= 6; c.damage(v(lv, [0.68, 1, 1.3]), 'soul:yellowfin', { tags: ['soul', 'water'] }); c.fx('water.trail', 0.5); } }
    },
    chain(c) { c.mem.d = c.s.line.dist; },
  }),
  eagleray: soul('eagleray', 'Belly Flop', 'splash', 'slam', 'drift', (lv, x3) => T`When the fish lands, the sea slaps it: ${v(lv, [13, 18, 22])} Guard damage, and your boat slides ${v(lv, [1.5, 2.5, 3.5])} m closer.` + x3(t("When it's resting within 3 m of the surface, lean up and Strike to flip it into the air, once every 12 seconds.")), {
    splash(c, lv) { if (!broken(c)) c.posture(v(lv, [13, 18, 22]), 'soul:eagleray'); c.pull(v(lv, [1.5, 2.5, 3.5])); c.fx('water.burst', 1); },
    strike(c, _e, lv) { if (lv >= 3 && c.s.phase === 'fight' && !moving(c) && c.s.fish.y > -3 && c.input.lean[1] >= 0.5 && icd(c, 'cd', 12)) { c.provoke('leap'); c.fx('water.beam', 0.8); } },
  }),
  mako: soul('mako', 'Shredder', /* tl: 弹琴极快的吉他手；也是碎纸机 */ 'break', 'bleed', 'heavy', (lv, x3) => T`On a BREAK, shake ${v(lv, [4, 6, 8])} Rattled out of it. Rattled hurts double while you're in the Red.` + x3(t("As long as it's Rattled, the Red costs you no Line.")), {
    break(c, lv) { c.status('bleed', v(lv, [4, 6, 8])); c.fx('blood.burst', 1); },
    modHurt(c, d, lv) { if (lv >= 3 && d.src === 'red' && c.stacks('bleed') > 0) d.amount = 0; },
  }),
  whaleshark: soul('whaleshark', 'Low-Pass Filter', /* tl: 低通滤波器；它靠滤水吃饭 */ 'zone', 'filter', 'any', (lv, x3) => T`When the line eases off to Easy, take a big gulp: +${v(lv, [2, 3, 4])} Hype and -${v(lv, [5, 6, 8])} Slip, once every 3.5 seconds.` + x3(t('After 5 gulps a sardine falls out and bites for you for 12 seconds.')), {
    zone(c, e, lv) {
      if (e.to !== 'loose' || e.from === 'slack' || !fighting(c) || !icd(c, 'cd', 3.5)) return;
      c.jin(v(lv, [2, 3, 4])); c.unhook(-v(lv, [5, 6, 8])); c.fx('water.ring', 0.5); if (lv < 3) return;
      c.mem.n = (c.mem.n ?? 0) + 1; if (c.mem.n >= 5) { c.mem.n = 0; c.summon({ sp: 'sardine', dur: 12, lv: 4, ghost: true }); }
    },
  }),
  gulliver: soul('gulliver', 'Boat Eater', 'modHurt', 'swallow', 'heavy', (lv, x3) => T`Swallows ${v(lv, [25, 32, 40])}% of your Line damage, up to 25 points. On a BREAK, the fish gets it all back at 0.25 damage a point.` + x3(t("When it's full, it spits out a whole boat: 4.9 damage and a sure BREAK.")), {
    modHurt(c, d, lv) { if (!payable(d.src)) return; const k = Math.min(25 - (c.mem.belly ?? 0), d.amount * v(lv, [0.25, 0.32, 0.4])); if (k <= 0) return; d.amount -= k; c.mem.belly = (c.mem.belly ?? 0) + k; },
    tick(c, _dt, lv) {
      const b = c.mem.belly ?? 0; const shown = c.res('soul.gulliver', { name: t('Swallowed'), max: 25, color: '#1fb0a0' }); if (Math.abs(shown - b) >= 1 || (b === 0 && shown > 0)) c.addRes('soul.gulliver', b - shown);
      if (lv >= 3 && b >= 24.9 && c.s.phase === 'fight') { c.mem.belly = 0; c.damage(4.9, 'soul:gulliver', { tags: ['soul'] }); c.fx('wood.shatter', 2); c.time(0.5, 0.6); forceBreak(c, 'soul:gulliver'); }
    },
    break(c) { const b = c.mem.belly ?? 0; if (b < 1) return; c.mem.belly = 0; c.damage(b * 0.25, 'soul:gulliver', { tags: ['soul'] }); c.fx('water.burst', 0.4 + b / 15); },
  }, { great: true }),
};
