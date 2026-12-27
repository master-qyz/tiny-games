// The Hush 的 Samples：残血、代价、禁用某个动作。安静的东西都要拿什么去换。
import { T, t } from '../../i18n';
import type { SpeciesId } from '../../core/types';
import type { FightCtx, Note, Passive, StatusId } from '../../sim/fight/api';
import { broken, cancel, crack, every, get, hit, hpf, icd, live, owed, quiet, same, soul, n2, taut, telling, tug, v } from './aurora';

const DEBUFFS: StatusId[] = ['chill', 'charge', 'bleed', 'snare', 'drunk', 'fear', 'mark', 'burn', 'weak'];
const LEARN = 't_', VOTE = 'n_';
const costOf = (c: FightCtx, id: string) => c.loadout.actives.find((a) => a.def.id === id);

/** The Choir 开票：谁票多听谁的 */
const act = (c: FightCtx, n: Note, lv: number) => {
  if (n === 0) tug(c, 'choir', v(lv, [5, 6.5, 8])); else if (n === 1) c.heal(v(lv, [3, 4, 5])); else if (n === 2) crack(c, 'choir', v(lv, [9, 12, 15]));
  else if (n === 3) hit(c, 'choir', v(lv, [1.6, 2.2, 2.8])); else c.jin(v(lv, [15, 20, 25]));
};
const gape = (c: FightCtx, lv: number, self: boolean) => { hit(c, 'bottomless', v(lv, [0.4, 0.5, 0.6]) + (self ? 0.5 : 0.2 * Math.min(3, c.s.companions.length))); c.fx('blood.burst', 0.8); };

export const SOULS_HUSH: Record<SpeciesId, Passive> = Object.fromEntries([
  soul('speck', 'Splash Cymbal', /* tl: 水镲 */ 'run-out', 'follow', 'drift', (lv, x3) => T`Every ${v(lv, [10, 9, 8])} m the fish drags you, your boat floats ${n2(v(lv, [1.2, 1.6, 2]))} m closer and saves a cup of water, up to 3. With 3, your next answer throws it all: ${n2(v(lv, [1, 1.3, 1.6]))} damage and 4 Guard damage.` + x3(t('With 3 cups your boat also gets there first. Its move misses and gets a bath, once every 10 seconds.')), {
      tick(c, _dt, lv) {
        const d = c.s.line.dist, up = d - get(c, 'last', d); c.mem.last = d; if (!live(c)) return;
        c.mem.run = get(c, 'run') + Math.max(0, up);
        const g = v(lv, [10, 9, 8]); if (c.mem.run >= g) { c.mem.run -= g; c.mem.k = Math.min(3, get(c, 'k') + 1); c.boat({ thrust: 3 }); tug(c, 'speck', v(lv, [1.2, 1.6, 2])); c.fx('wind.trail', 0.4); }
        if (lv >= 3 && get(c, 'k') >= 3 && telling(c) && cancel(c, 'cut', 10)) splash(c, lv);
      },
      counter(c, _e, lv) { if (get(c, 'k') >= 3) splash(c, lv); },
    }),
  soul('blinkjelly', 'Nobody Tell It', /* tl: 谁也别告诉它（弦已经断了） */ 'snap', 'unaware', 'any', (lv, x3) => T`Once per fight, when your line snaps, nobody tells it. For ${v(lv, [5, 6, 7])} seconds you lose no Line, and every answer gives you 8. Then it remembers and takes 8 back. If you can't pay, it snaps for real.` + x3(t('BREAK the fish before then and it never finds out. Nothing to pay, and +20 Line.')), {
      snap(c, lv) { if (get(c, 'used')) return; c.mem.used = 1; c.mem.on = v(lv, [5, 6, 7]); c.time(0.5, 0.6); c.fx('spirit.shield', 1.2); return true; },
      modHurt(c, d) { if (get(c, 'on') > 0 && !owed(d.src)) d.amount = 0; },
      counter(c) { if (get(c, 'on') > 0) { c.heal(8); c.fx('spirit.mark', 0.7); } },
      break(c, lv) { if (lv >= 3 && get(c, 'on') > 0) { c.mem.on = 0; c.heal(20, true); c.fx('spirit.ring', 1); } },
      tick(c, dt) { if (get(c, 'on') <= 0) return; c.mem.on = get(c, 'on') - dt; if (c.mem.on <= 0 && live(c)) c.hurt(8, 'debt', ['soul']); },
    }),
  soul('hatchetfish', 'Skylight', /* tl: 天窗 */ 'shallow', 'stargaze', 'any', (lv, x3) => T`Bring the fish within 9 m of the surface and it can't help looking up. Every 3 seconds it takes ${n2(v(lv, [2.4, 3.1, 3.8]))} Guard damage and you get 3 Hype.` + x3(t('Right near the top it gets lost in the view and forgets the move it was starting, once every 14 seconds. Keep that rod up.')), {
      tick(c, dt, lv) {
        if (c.s.phase !== 'fight' || c.s.fish.y < -9) return;
        if (every(c, 'g', dt, 3)) { crack(c, 'hatchetfish', v(lv, [2.4, 3.1, 3.8])); c.jin(3); c.fx('spirit.mark', 0.5); }
        if (lv >= 3 && c.s.fish.y > -2.5 && telling(c) && cancel(c, 'cut', 14)) c.fx('spirit.rain', 0.8);
      },
    }),
  soul('puddlecarp', 'Free Refills', /* tl: 免费续杯 */ 'give', 'sip', 'flow', (lv, x3) => T`Under 60% Line, every 1.5 seconds you Give gets you a cup of water: +${n2(v(lv, [0.9, 1.2, 1.5]))} Line.` + x3(t('Above 60% the cups are saved, up to 6. On a BREAK they all go over the fish: 0.87 damage and 1 m closer for each.')), {
      tick(c, dt, lv) {
        if (!live(c) || !c.input.give || !every(c, 's', dt, 1.5)) return;
        if (hpf(c) < 0.6) { c.heal(v(lv, [0.9, 1.2, 1.5])); c.fx('water.ring', 0.4); } else if (lv >= 3) c.mem.dou = Math.min(6, get(c, 'dou') + 1);
      },
      break(c, lv) { const n = get(c, 'dou'); if (lv < 3 || !n) return; c.mem.dou = 0; hit(c, 'puddlecarp', 0.87 * n); tug(c, 'puddlecarp', n); c.fx('water.burst', 0.5 + n * 0.15); },
    }),
  soul('blackpearl', 'Lost and Found', /* tl: 失物招领 */ 'no-skill', 'find', 'rig', (lv, x3) => T`Use no skills for ${v(lv, [8, 7, 6])} seconds and one just turns up in your pocket: ${v(lv, [5, 6, 8])} Hype, and every cooldown is ${n2(v(lv, [1.5, 2, 2.5]))} seconds shorter.` + x3(t('Every second one also gives you back a gadget charge. No gadget? 14 Hype.')), {
      skill(c) { c.mem.i = 0; },
      tick(c, dt, lv) {
        if (!live(c) || !every(c, 'i', dt, v(lv, [8, 7, 6]))) return;
        c.jin(v(lv, [5, 6, 8])); c.cooldown('all', v(lv, [1.5, 2, 2.5])); c.fx('ink.ring', 0.7);
        c.mem.n = get(c, 'n') + 1; if (lv >= 3 && c.mem.n >= 2) { c.mem.n = 0; if (!c.charge('gadget', 1)) c.jin(14); }
      },
    }),
  soul('tripodfish', 'Power Trio', /* tl: 三人乐队 */ 'counter', 'tripod', 'heavy', (lv, x3) => T`Answer three moves in a row, each with a different technique from the last: ${n2(v(lv, [1.5, 2, 2.5]))} damage, and for ${v(lv, [10, 12, 14])} seconds the Red and the Snap zone cost half the Line.` + (lv < 3 ? ' ' + t('A miss starts the count over.') : '') + x3(t("A miss only takes one off the count. Do it again while it's still up and it deals 60 Guard damage.")), {
      counter(c, e, lv) {
        const now = [...e.tech].reduce((a, x) => a * 31 + x.charCodeAt(0), 7); // 手法名折成数字，mem 只存数
        if (now === get(c, 'a')) return; c.mem.a = now; c.mem.n = get(c, 'n') + 1; if (c.mem.n < 3) return;
        const up = c.s.t < get(c, 'till', -1); c.mem.n = 0; c.mem.till = c.s.t + v(lv, [10, 12, 14]);
        hit(c, 'tripodfish', v(lv, [1.5, 2, 2.5])); if (lv >= 3 && up) crack(c, 'tripodfish', 60); c.fx('iron.shield', up ? 1.4 : 0.8);
      },
      fail(c, _e, lv) { if (lv >= 3) c.mem.n = Math.max(0, get(c, 'n') - 1); else c.mem.n = c.mem.a = 0; },
      modHurt(c, d) { if ((d.src === 'red' || d.src === 'over') && c.s.t < get(c, 'till', -1)) d.amount *= 0.5; },
    }),
  soul('fossilfish', 'Bare Bones', /* tl: 只剩骨架的编曲 */ 'low', 'boneless', 'heavy', (lv, x3) => T`The first time your Line drops below 30%, you're all bones for ${v(lv, [7, 9, 11])} seconds: +${v(lv, [10, 14, 18])}% damage and no Line lost. Every 10 Line you block costs ${v(lv, [6, 5, 4])} Hype. No Hype, no bones.` + x3(t("When time's up you can keep standing for 5 Hype a second. Each second costs 2 more than the last.")), {
      low(c, lv) { if (get(c, 'used')) return; c.mem.used = 1; c.mem.on = v(lv, [7, 9, 11]); c.fx('spirit.shield', 1); },
      modHurt(c, d, lv) { if (get(c, 'on') > 0 && !owed(d.src)) { c.mem.pay = get(c, 'pay') + d.amount * v(lv, [0.6, 0.5, 0.4]); d.amount = 0; } },
      modDamage(c, d, lv) { if (get(c, 'on') > 0) d.inc += v(lv, [0.1, 0.14, 0.18]); },
      tick(c, dt, lv) {
        if (get(c, 'on') <= 0) return; const p = get(c, 'pay'), dry = p > c.s.jin; if (p > 0) { c.mem.pay = 0; c.jin(-p); }
        c.mem.on = dry ? 0 : get(c, 'on') - dt; if (c.mem.on > 0) return;
        const due = 5 + 2 * get(c, 'over'); if (lv >= 3 && live(c) && c.s.jin >= due) { c.jin(-due); c.mem.over = get(c, 'over') + 1; c.mem.on = 1; } else c.fx('spirit.shatter', 0.8);
      },
    }),
  soul('vampiresquid', 'Double A-Side', /* tl: 双 A 面唱片 */ 'zone', 'flip', 'flow', (lv, x3) => T`Go up into the Red and the cape shows its spikes: ${n2(v(lv, [0.35, 0.45, 0.55]))} damage. Drop back to Easy and it wraps around you: one bad status gone and +1.5 Line. Each side once every 5 seconds.` + x3(t('Flip both sides within 6 seconds and you vanish. The move it was making hits nothing, once every 14 seconds.')), {
      zone(c, e, lv) {
        if (!live(c)) return; const out = e.to === 'red' && e.from !== 'over', into = e.to === 'loose' || e.to === 'slack' && e.from !== 'loose';
        if (out && icd(c, 'o', 5)) { hit(c, 'vampiresquid', v(lv, [0.35, 0.45, 0.55])); c.fx('ink.burst', 0.6); }
        else if (into && icd(c, 'i', 5)) { const b = c.s.buffs.find((x) => x.bad); if (b) c.unbuff(b.id); c.heal(1.5); c.fx('ink.shield', 0.6); } else return;
        const side = out ? 1 : 2, two = get(c, 'side') !== side && c.s.t - get(c, 'at', -99) < 6; c.mem.side = side; c.mem.at = c.s.t;
        if (lv >= 3 && two) cancel(c, 'cut', 14);
      },
    }),
  soul('bottomless', 'Feed the Band', /* tl: 给乐队管饭 */ 'companion', 'feed', 'crew', (lv, x3) => T`Every ${v(lv, [6, 5, 4])} Bandmate attacks, it opens wide too: ${n2(v(lv, [0.4, 0.5, 0.6]))} damage, plus 0.2 for each Bandmate out, up to 0.6. Once every 2.5 seconds.` + x3(t('With no Bandmates it eats your line: 2 Line every 8 seconds, for 1.1 damage. Under 40% Line it holds back.')), {
      companion(c, _e, lv) { c.mem.n = get(c, 'n') + 1; if (c.mem.n >= v(lv, [6, 5, 4]) && icd(c, 'cd', 2.5)) { c.mem.n = 0; gape(c, lv, false); } },
      tick(c, dt, lv) { if (lv < 3 || !live(c) || c.s.companions.length || hpf(c) < 0.4 || !every(c, 'h', dt, 8)) return; c.hurt(2, 'cost', ['soul']); gape(c, lv, true); },
    }),
  soul('patchwork', 'Patch Bay', /* tl: 录音棚的跳线盘；patch 也是补丁 */ 'status', 'stitch', 'frost', (lv, x3) => T`Put a status on the fish and you sew up another one it already has: +1 stack, and its timer starts over. Once every ${n2(v(lv, [1.8, 1.5, 1.2]))} seconds.` + x3(t('After six stitches the thread pulls tight: 0.42 damage for every stack on it, up to 1.8. It keeps them all.')), {
      status(c, e, lv) {
        if (!live(c) || e.stacks <= 0 || get(c, 'mute') || c.s.t < get(c, 'cd', -1)) return;
        const o = DEBUFFS.filter((x) => x !== e.id && c.stacks(x) > 0); if (!o.length) return;
        c.mem.cd = c.s.t + v(lv, [1.8, 1.5, 1.2]); c.mem.mute = 1; c.status(c.rng.pick(o), 1); c.mem.mute = 0; c.fx('blood.chain', 0.4);
        c.mem.n = get(c, 'n') + 1; if (lv >= 3 && c.mem.n >= 6) { c.mem.n = 0; hit(c, 'patchwork', Math.min(1.8, 0.42 * DEBUFFS.reduce((a, x) => a + c.stacks(x), 0))); c.fx('blood.shatter', 1); }
      },
    }),
  soul('shadowray', 'Ghost Note', /* tl: 鬼音：轻得几乎听不见的音 */ 'skill', 'replay', 'volt', (lv, x3) => T`After every ${v(lv, [4, 3, 3])} skills, your shadow does the last one again 1.2 seconds later. It's free, except for 3 Line. It can't do your Drop.` + x3(t('If the fish is in the middle of a move right then, the shadow answers it for you, once every 12 seconds.')), {
      skill(c, e, lv) {
        if (get(c, 'mute') || e.tags.includes('ult') || !costOf(c, e.id) || costOf(c, e.id)!.def.perFight) return;
        c.mem.n = get(c, 'n') + 1; if (c.mem.n < v(lv, [4, 3, 3])) return; c.mem.n = 0;
        c.after(1.2, (k) => {
          if (!live(k)) return; k.hurt(3, 'cost', ['soul']); k.mem.mute = 1; k.cast(e.id, true); k.mem.mute = 0; k.fx('ink.trail', 0.9);
          if (lv >= 3 && k.s.move && k.s.move.phase !== 'end' && icd(k, 'cut', 12)) k.interrupt('counter', 'good');
        });
      },
    }),
  soul('whitenoise', 'Tap Tempo', /* tl: 敲击定速 */ 'strike', 'drill', 'volt', (lv, x3) => T`Every Strike at least 0.8 seconds after the last one makes a tiny hole. Seven holes: ${v(lv, [47, 61, 76])} Guard damage and 2.2 damage. Then it rests for 14 seconds.` + x3(t('Stop at six, leave it alone for 5 seconds, and it opens one eye. No damage. You get 8 Line, 18 Hype, and your next miss is free.')), {
      strike(c, _e, lv) {
        const gap = c.s.t - get(c, 'at', -9); c.mem.at = c.s.t; if (!live(c) || gap < 0.8 || c.s.t < get(c, 'sleep', -1)) return;
        c.mem.n = get(c, 'n') + 1; if (c.mem.n < 7) return;
        c.mem.n = 0; c.mem.sleep = c.s.t + 14; crack(c, 'whitenoise', v(lv, [47, 61, 76])); hit(c, 'whitenoise', 2.2); c.fx('thunder.shatter', 1);
      },
      tick(c, _dt, lv) { if (lv < 3 || !live(c) || get(c, 'n') !== 6 || c.s.t - get(c, 'at') < 5) return; c.mem.n = 0; c.mem.sleep = c.s.t + 14; c.mem.eye = 1; c.heal(8); c.jin(18); c.fx('spirit.ring', 1.2); },
      modHurt(c, d) { if (d.src === 'miss' && get(c, 'eye')) { d.amount = 0; c.mem.eye = 0; } },
    }),
  soul('blinkmarlin', 'Hard Pan', /* tl: 声音甩到最左最右 */ 'lean', 'alternate', 'drift', (lv, x3) => T`Lean one way, then the other, within 5 seconds of each other. After ${v(lv, [4, 4, 3])} of those your boat blinks across: ${n2(v(lv, [2, 2.5, 3]))} m closer and ${n2(v(lv, [0.35, 0.45, 0.55]))} damage, once every 9 seconds.` + x3(t("If it's cutting sideways when you land, you're standing in the way. That counts as an answer.")), {
      tick(c, _dt, lv) {
        const x = c.input.lean[0]; if (!live(c) || Math.abs(x) < 0.6) return; const d = x > 0 ? 1 : -1; if (d === get(c, 'd')) return;
        c.mem.n = c.s.t - get(c, 'at', -99) <= 5 ? get(c, 'n') + 1 : 1; c.mem.d = d; c.mem.at = c.s.t;
        if (c.mem.n < v(lv, [4, 4, 3]) || !icd(c, 'cd', 9)) return;
        c.mem.n = 0; c.boat({ thrust: 6 }); tug(c, 'blinkmarlin', v(lv, [2, 2.5, 3])); hit(c, 'blinkmarlin', v(lv, [0.35, 0.45, 0.55])); c.fx('wind.beam', 0.9);
        const m = c.s.move; if (lv >= 3 && m && m.phase !== 'end' && (m.def.tags ?? []).includes('lateral')) c.interrupt('counter', 'good');
      },
    }),
  soul('quietwhale', 'Room Tone', /* tl: 录音棚里的「空气声」 */ 'song', 'hush', 'remix', (lv, x3) => T`After a Riff, touch nothing for ${n2(v(lv, [1, 0.9, 0.8]))} of the next 2.5 seconds and it plays again without a sound: ${n2(v(lv, [0.5, 0.7, 0.9]))} damage and ${n2(v(lv, [2, 2.5, 3]))} Guard damage.` + x3(t("It listens hardest when there's nothing to hear. It forgets the move it was starting, once every 12 seconds.")), {
      song(c, e) { if (!e.echo) { c.mem.till = c.s.t + 2.5; c.mem.q = 0; } },
      tick(c, dt, lv) {
        if (!live(c) || c.s.t > get(c, 'till', -1)) return; if (!quiet(c)) { c.mem.q = 0; return; }
        c.mem.q = get(c, 'q') + dt; if (c.mem.q < v(lv, [1, 0.9, 0.8])) return;
        c.mem.till = -1; hit(c, 'quietwhale', v(lv, [0.5, 0.7, 0.9])); crack(c, 'quietwhale', v(lv, [2, 2.5, 3])); c.fx('sound.field', 0.7); if (lv >= 3 && telling(c)) cancel(c, 'cut', 12);
      },
    }),
  soul('choir', 'Show of Hands', /* tl: 举手表决 */ 'note', 'vote', 'remix', (lv, x3) => T`Every ${v(lv, [4, 3, 3])} answers, everyone votes for the note you've played most. Reel: ${n2(v(lv, [5, 6.5, 8]))} m closer. Give: +${n2(v(lv, [3, 4, 5]))} Line. Lean: ${v(lv, [32, 43, 54])} Guard damage. Strike: ${n2(v(lv, [1.6, 2.2, 2.8]))} damage. Hands Off: ${v(lv, [15, 20, 25])} Hype.` + (lv < 3 ? ' ' + t('A tie goes to whoever spoke first.') : '') + x3(t('In a tie nobody backs down, so you get every one that tied.')), {
      note(c, n) { c.mem[VOTE + n] = get(c, VOTE + n) + 1; },
      counter(c, _e, lv) {
        c.mem.n = get(c, 'n') + 1; if (c.mem.n < v(lv, [4, 3, 3])) return; c.mem.n = 0;
        const all: Note[] = [0, 1, 2, 3, 4], top = Math.max(...all.map((x) => get(c, VOTE + x))), win = all.filter((x) => get(c, VOTE + x) === top && top > 0);
        for (const x of all) c.mem[VOTE + x] = 0; for (const x of lv >= 3 ? win : win.slice(0, 1)) act(c, x, lv); c.fx('sound.rain', 0.5 + 0.2 * win.length);
      },
    }),
  soul('coelacanth', 'Long Haul', /* tl: 长途 */ 'tow', 'sethook', 'drift', (lv, x3) => T`The farther it tows you, the better your hook holds. Every ${v(lv, [26, 22, 18])} m the boat and line travel: ${n2(v(lv, [0.9, 1.2, 1.5]))} damage, 1 Rattled and 8 less Slip.` + x3(t('After five of those, you tow it: 18 Guard damage and 6 m closer. Then it starts over.')), {
      tick(c, dt, lv) {
        const d = c.s.line.dist, up = Math.max(0, d - get(c, 'last', d)); c.mem.last = d; if (!live(c)) return;
        c.mem.m = get(c, 'm') + up + (c.s.boat.towed || c.s.boat.speed > 2.5 ? c.s.boat.speed * dt : 0);
        const g = v(lv, [26, 22, 18]); if (c.mem.m < g) return; c.mem.m -= g; hit(c, 'coelacanth', v(lv, [0.9, 1.2, 1.5])); c.status('bleed', 1); c.unhook(-8); c.fx('iron.mark', 0.6);
        c.mem.n = get(c, 'n') + 1; if (lv >= 3 && c.mem.n >= 5) { c.mem.n = 0; crack(c, 'coelacanth', 18); tug(c, 'coelacanth', 6); c.fx('iron.chain', 1.3); }
      },
    }),
  soul('feedback', 'Cover Version', /* tl: 翻唱 */ 'fail', 'steal', 'any', (lv, x3) => (lv >= 2 ? T`Miss a technique and Feedback learns it. Next time that one comes up, it plays it for you: always a PERFECT, for ${v(lv, [5, 4, 4])} Line.` : T`Miss a technique and Feedback learns it. Next time that one comes up, it plays it for you: a GOOD, for ${v(lv, [5, 4, 4])} Line.`) + (lv < 3 ? ' ' + t('Then it forgets. Miss again and it learns again.') : '') + x3(t("Now it never forgets. After each cover, answer one move yourself and it's ready to play again. Once every 7 seconds.")), {
      fail(c, e) { c.mem[LEARN + e.tech] = 1; c.fx('ink.mark', 0.6); },
      judge(c, e) { if (e.grade !== 'miss' && e.via !== 'gadget' && e.via !== 'song') c.mem.owe = 0; },
      move(c, m, lv) {
        if (!get(c, LEARN + m.tech) || c.s.t < get(c, 'cd', -1) || get(c, 'owe')) return;
        c.after(m.tell + 0.2, (k) => { if (!same(k, m) || !k.interrupt('counter', lv >= 2 ? 'perfect' : 'good')) return; k.mem.cd = k.s.t + (lv >= 3 ? 7 : 0); if (lv < 3) k.mem[LEARN + m.tech] = 0; else k.mem.owe = 1; k.hurt(v(lv, [5, 4, 4]), 'cost', ['soul']); k.fx('ink.burst', 1.2); });
      },
    }, { tags: ['great'] }),
  soul('atlas', 'Heartbeat', 'stage', 'turnover', 'any', (lv, x3) => T`Every new Verse, the ground under you turns over: +20 Line, every cooldown is done, and the fish is tossed out of the water for ${v(lv, [25, 34, 42])} Guard damage and 8 m closer.` + x3(t('For 12 seconds after that, your line rests on a very big back. Reel or Give all you like. It stays in the Sweet Spot.')), {
      stage(c, e, lv) {
        if (e.stage < 2) return; c.heal(20, true); c.cooldown('all', 99); crack(c, 'atlas', v(lv, [25, 34, 42])); tug(c, 'atlas', 8); c.mem.till = c.s.t + 12; c.time(0.35, 1); c.fx('water.field', 2.5); c.fx('spirit.ring', 2);
      },
      modTension: (c, x, lv) => (lv >= 3 && c.s.t < get(c, 'till', -1) && c.s.phase === 'fight' ? Math.min(0.78, Math.max(0.42, x)) : x),
    }, { tags: ['great'] }),
]);

function splash(c: FightCtx, lv: number) { c.mem.k = 0; hit(c, 'speck', v(lv, [1, 1.3, 1.6])); crack(c, 'speck', 4); c.fx('water.burst', 0.9); }
