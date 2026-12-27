// Skysea 的 Samples：把规则倒过来。小的比大的响，没用上的最有用，疼的时候在长肉。
import { T, t } from '../../i18n';
import type { SpeciesId } from '../../core/types';
import type { FightCtx, Passive } from '../../sim/fight/api';
import { broken, crack, every, get, hit, hpf, icd, live, owed, quiet, same, soul, stamf, n2, tagged, tug, v } from './aurora';

const skillOf = (c: FightCtx, id: string) => c.loadout.actives.find((a) => a.def.id === id)?.def;
const muster = (c: FightCtx, lv: number) => { const own = c.s.companions.filter((x) => !x.ghost).length; for (let i = 0; i < Math.max(1, 3 - own); i++) c.summon({ sp: 'dustmote', dur: v(lv, [20, 25, 30]), lv: 1 + lv, ghost: true }); c.fx('gold.rain', 0.7); };

export const SOULS_SKYSEA: Record<SpeciesId, Passive> = Object.fromEntries([
  soul('dustmote', 'Crowd Noise', /* tl: 观众的喧闹声 */ 'start', 'muster', 'crew', (lv, x3) => T`At the start, dust motes fill your empty Bandmate spots, at least one, for ${v(lv, [20, 25, 30])} seconds. Every Chain link calls in a fresh bunch.` + x3(t('So does every BREAK.')), {
      start: (c, lv) => muster(c, lv), chain: (c, _e, lv) => muster(c, lv), break(c, lv) { if (lv >= 3) muster(c, lv); },
    }),
  soul('sparrowfish', 'Heckler', /* tl: 台下起哄的观众 */ 'small-skill', 'mock', 'volt', (lv, x3) => T`Use a skill that costs 25 Hype or less and the sparrowfish pipes up: ${n2(v(lv, [0.5, 0.65, 0.8]))} damage and 2 Charge.` + x3(t("Until you use your Drop, it's twice as loud: double both. After that it goes quiet and says it always believed in you.")), {
      skill(c, e, lv) {
        if (e.tags.includes('ult')) { c.mem.big = 1; return; } const d = skillOf(c, e.id); if (!d || d.perFight || d.cost > 25 || !live(c)) return;
        const k = lv >= 3 && !get(c, 'big') ? 2 : 1; hit(c, 'sparrowfish', v(lv, [0.5, 0.65, 0.8]) * k); c.status('charge', 2 * k); c.fx('thunder.ring', 0.4 * k);
      },
    }),
  soul('daydream', 'Dream Pop', /* tl: 梦幻流行，一种乐风 */ 'miss', 'dream', 'any', (lv, x3) => T`That miss? Maybe you dreamed it. No Line lost, and for ${n2(v(lv, [2.5, 3, 3.5]))} seconds nothing hurts. 20% of every hit even heals you. Once every ${v(lv, [32, 28, 24])} seconds.` + x3(t('Answer a move in the dream and you roll over for 2 more seconds, up to 9 in all.')), {
      modHurt(c, d, lv) {
        if (owed(d.src)) return; const s = c.s.t;
        if (s >= get(c, 'till', -1)) { if (d.src !== 'miss' || !icd(c, 'cd', v(lv, [32, 28, 24]))) return; c.mem.from = s; c.mem.till = s + v(lv, [2.5, 3, 3.5]); }
        c.mem.h = get(c, 'h') + d.amount * 0.2; d.amount = 0;
      },
      counter(c, _e, lv) { if (lv >= 3 && c.s.t < get(c, 'till', -1)) c.mem.till = Math.min(get(c, 'from') + 9, get(c, 'till') + 2); },
      tick(c, dt) { const h = get(c, 'h'); if (h > 0 && every(c, 'hg', dt, 0.5)) { c.mem.h = 0; c.heal(h); c.fx('spirit.trail', 0.5); } },
    }),
  soul('cloudhorse', 'Gallop Riff', /* tl: 马蹄般的吉他节奏 */ 'boat-still', 'gallop', 'drift', (lv, x3) => T`While your boat is slower than 2.5 m/s, a herd runs by every ${n2(v(lv, [5, 4.5, 4]))} seconds: ${n2(v(lv, [0.28, 0.34, 0.4]))} damage and a push for the boat.` + x3(t('Above 6 m/s they hop on your line for a rest. It pulls 10% lighter.')), {
      tick(c, dt, lv) { if (c.s.phase !== 'fight' || c.s.boat.speed >= 2.5 || !every(c, 'g', dt, v(lv, [5, 4.5, 4]))) return; hit(c, 'cloudhorse', v(lv, [0.28, 0.34, 0.4])); c.boat({ thrust: 2 }); c.fx('wind.trail', 0.7); },
      modTension: (c, x, lv) => (lv >= 3 && c.s.boat.speed > 6 ? x * 0.9 : x),
    }),
  soul('coinflip', 'Label Advance', /* tl: 唱片公司的预付款，以后要还 */ 'skill-cost', 'defer', 'heavy', (lv, x3) => T`Use a skill and get ${v(lv, [50, 65, 80])}% of its Hype right back. 6 seconds later you owe it. Every 10 you can't pay costs 1 Line.` + x3(t('If the fish is in a BREAK when the bill comes, forget the bill.')), {
      skill(c, e, lv) {
        const d = skillOf(c, e.id); if (!d || d.perFight || d.cost <= 0) return; const x = d.cost * c.stats.cost * v(lv, [0.5, 0.65, 0.8]);
        c.jin(x); c.fx('gold.mark', 0.4);
        c.after(6, (k) => { if (!live(k) || (lv >= 3 && broken(k))) return; const lack = Math.max(0, x - k.s.jin); k.jin(-Math.min(x, k.s.jin)); if (lack > 1) k.hurt(lack / 10, 'debt', ['soul']); });
      },
    }),
  soul('blimp', 'Headroom', /* tl: 动态余量：没用上的那部分 */ 'idle-ready', 'float', 'rig', (lv, x3) => T`Every 4 seconds, each skill that's ready and waiting floats the fish up a little: ${n2(v(lv, [0.6, 0.8, 1]))} Guard damage and 0.05 damage.` + x3(t('With all four ready, any dive gets bounced right back up, once every 12 seconds.')), {
      tick(c, dt, lv) {
        if (c.s.phase !== 'fight' || !every(c, 'g', dt, 4)) return; const n = idle(c); if (!n) return;
        crack(c, 'blimp', v(lv, [0.6, 0.8, 1]) * n); hit(c, 'blimp', 0.05 * n); c.fx('gold.ring', 0.3 + 0.1 * n);
      },
      move(c, m, lv) { if (lv < 3 || !tagged(m, 'deep') || idle(c) < 4 || c.s.t < get(c, 'cut', -1)) return; c.after(0.25, (k) => { if (same(k, m) && k.interrupt('cancel')) { k.mem.cut = k.s.t + 12; k.fx('gold.shield', 0.9); } }); },
    }),
  soul('parasol', 'Whole Rest', /* tl: 全休止符 */ 'still', 'fast', 'frost', (lv, x3) => T`Touch nothing. Every second of that gives you ${n2(v(lv, [1, 1.4, 1.8]))} Hype and puts 1 Chill on the fish.` + x3(t('After 3 seconds straight the fish goes still too. Frozen, once every 16 seconds.')), {
      tick(c, dt, lv) {
        if (!live(c) || !quiet(c)) { c.mem.q = c.mem.s = 0; return; }
        c.mem.q = get(c, 'q') + dt; if (every(c, 's', dt, 1)) { c.jin(v(lv, [1, 1.4, 1.8])); c.status('chill', 1); c.fx('ice.rain', 0.4); }
        if (lv >= 3 && c.mem.q >= 3 && icd(c, 'cd', 16)) { c.status('freeze', 1); c.fx('ice.field', 0.9); }
      },
    }),
  soul('firebird', 'One Take', /* tl: 一次录成 */ 'perfect', 'purist', 'volt', (lv, x3) => T`Every PERFECT deals ${n2(v(lv, [0.6, 0.85, 1.1]))} damage, plus 25% for each one in a row, up to double. A GOOD costs you 3 Hype and starts the count over.` + x3(t('After five in a row it finally sits down: 30 Guard damage. Then it goes back to being picky.')), {
      judge(c, e, lv) {
        if (e.grade !== 'perfect') { c.mem.n = 0; if (e.grade === 'good') c.jin(-3); return; }
        c.mem.n = get(c, 'n') + 1; hit(c, 'firebird', v(lv, [0.6, 0.85, 1.1]) * (1 + Math.min(1, 0.25 * (c.mem.n - 1)))); c.fx('fire.trail', 0.5);
        if (lv >= 3 && c.mem.n >= 5) { c.mem.n = 0; crack(c, 'firebird', 30); c.fx('fire.burst', 1.3); }
      },
    }),
  soul('glider', 'Send and Return', /* tl: 效果发送与返回；这里是风送出去又送回来 */ 'cycle', 'repay', 'flow', (lv, x3) => T`Every 15 seconds the wind brings back ${v(lv, [18, 23, 28])}% of the line you gave, up to 9 m, and deals ${String(v(lv, [0.02, 0.028, 0.035]))} damage a meter.` + x3(t("If you're still giving when it gets here, it goes around again and brings 50% more next time.")), {
      tick(c, dt, lv) {
        const o = c.s.line.out, up = o - get(c, 'last', o); c.mem.last = o; if (!live(c)) return;
        if (c.input.give && up > 0) c.mem.sum = Math.min(120, get(c, 'sum') + up); if (!every(c, 'g', dt, 15)) return;
        const x = get(c, 'sum'); if (x < 2) return; if (lv >= 3 && c.input.give) { c.mem.sum = Math.min(120, x * 1.5); c.fx('wind.ring', 0.8); return; }
        c.mem.sum = 0; tug(c, 'glider', Math.min(9, x * v(lv, [0.18, 0.23, 0.28]))); hit(c, 'glider', x * v(lv, [0.02, 0.028, 0.035])); c.fx('wind.burst', 0.6 + x * 0.01);
      },
    }),
  soul('pipeorgan', 'Set List', /* tl: 演出曲目单 */ 'song', 'variety', 'remix', (lv, x3) => T`Play a different Riff from your last one: ${n2(v(lv, [0.2, 0.26, 0.32]))} damage. Each fresh one in a row adds 0.12, up to 3 times. Repeat yourself and it starts over.` + x3(t("Noodling counts too. After 10 notes that don't make a Riff, the wind finishes it for you: 0.6 damage and 5 Hype.")), {
      song(c, e, lv) {
        c.mem.x = 0; if (e.echo) return; const id = [...e.id].reduce((a, x) => (a * 31 + x.charCodeAt(0)) % 1e9, 7); c.mem.k = id === get(c, 'id') ? 0 : Math.min(4, get(c, 'k') + 1);
        c.mem.id = id; if (c.mem.k) { hit(c, 'pipeorgan', v(lv, [0.2, 0.26, 0.32]) + 0.12 * (c.mem.k - 1)); c.fx('sound.trail', 0.4 + 0.1 * c.mem.k); }
      },
      note(c, _n, lv) { if (lv < 3 || !live(c)) return; c.mem.x = get(c, 'x') + 1; if (c.mem.x < 10) return; c.mem.x = 0; hit(c, 'pipeorgan', 0.6); c.jin(5); c.fx('sound.burst', 0.8); },
    }),
  soul('updraft', 'Soft Clip', /* tl: 软削波：过载也不爆音 */ 'over', 'updraft', 'heavy', (lv, x3) => T`When your line goes into the Snap zone, the wind catches it. For ${n2(v(lv, [1.2, 1.5, 1.8]))} seconds that costs no Line, and the fish takes ${v(lv, [15, 20, 25])} Guard damage. Once every 8 seconds.` + x3(t('Answer a move while it holds you and you throw the fish into the sky: 4.5 damage, 4 m closer, and the wind is ready again.')), {
      zone(c, e, lv) { if (e.to !== 'over' || !live(c) || !icd(c, 'cd', 8)) return; c.mem.till = c.s.t + v(lv, [1.2, 1.5, 1.8]); crack(c, 'updraft', v(lv, [15, 20, 25])); c.fx('wind.field', 1); },
      // 事件与结算的先后不保证，崩区第一口伤也算在托举里
      modHurt(c, d) { if (d.src === 'over' && (c.s.t < get(c, 'till', -1) || c.s.t >= get(c, 'cd', -1))) d.amount = 0; },
      counter(c, _e, lv) { if (lv < 3 || c.s.t >= get(c, 'till', -1)) return; c.mem.till = c.mem.cd = -1; hit(c, 'updraft', 4.5); tug(c, 'updraft', 4); c.fx('wind.burst', 1.3); },
    }),
  soul('prismeel', 'Crossfader', /* tl: 唱机的推子，两边此消彼长 */ 'level', 'siphon', 'any', (lv, x3) => T`Every 2 seconds the fuller side pours into the other. If the fish has more left, you get ${n2(v(lv, [0.3, 0.4, 0.5]))} Line and it takes 0.08 damage. If you do, you lose 0.4 Line and it takes ${n2(v(lv, [0.2, 0.25, 0.3]))} damage. Under 30% Line you only gain.` + x3(t('When the two are level, within 4%, a rainbow opens for 6 seconds and both ends pour into you. Once every 18 seconds.')), {
      tick(c, dt, lv) {
        if (!live(c)) return; const d = stamf(c) - hpf(c), h = v(lv, [0.3, 0.4, 0.5]), x = v(lv, [0.2, 0.25, 0.3]);
        if (lv >= 3 && Math.abs(d) < 0.04 && icd(c, 'cd', 18)) { c.mem.till = c.s.t + 6; c.fx('spirit.beam', 1.4); }
        if (!every(c, 'g', dt, c.s.t < get(c, 'till', -1) ? 1 : 2)) return;
        if (c.s.t < get(c, 'till', -1)) { c.heal(h); hit(c, 'prismeel', x); } else if (d > 0) { c.heal(h); hit(c, 'prismeel', 0.08); } else if (hpf(c) > 0.3) { c.hurt(0.4, 'cost', ['soul']); hit(c, 'prismeel', x); }
      },
    }),
  soul('crescendo', 'Key Change', /* tl: 升调 */ 'breakEnd', 'soar', 'any', (lv, x3) => T`After every BREAK you both take off for ${v(lv, [8, 10, 12])} seconds. Up there your line can't go over, half of every hit heals you, and Give pulls the fish in: ${n2(v(lv, [1, 1.3, 1.6]))} m and ${n2(v(lv, [0.25, 0.35, 0.45]))} damage a second.` + x3(t('Answer a move up there and you climb higher: 10 Guard damage and 3 more seconds, up to 30 in one flight.')), {
      breakEnd(c, lv) { c.mem.from = c.s.t; c.mem.till = c.s.t + v(lv, [8, 10, 12]); c.buff('soul:crescendo', t('Key Change'), v(lv, [8, 10, 12]), { max: 1 }); c.time(0.5, 0.8); c.fx('wind.field', 2); },
      modTension: (c, x) => (up(c) ? Math.min(0.79, x) : x),
      modHurt(c, d) { if (!up(c) || owed(d.src)) return; c.mem.h = get(c, 'h') + d.amount * 0.5; d.amount = 0; },
      tick(c, dt, lv) {
        const h = get(c, 'h'); if (h > 0 && every(c, 'hg', dt, 0.5)) { c.mem.h = 0; c.heal(h); } if (!up(c) || !live(c) || !c.input.give) return;
        if (every(c, 'g', dt, 0.5)) { tug(c, 'crescendo', 0.5 * v(lv, [1, 1.3, 1.6])); hit(c, 'crescendo', 0.5 * v(lv, [0.25, 0.35, 0.45])); }
      },
      counter(c, _e, lv) { if (lv < 3 || !up(c)) return; const n = Math.min(get(c, 'from') + 30, get(c, 'till') + 3); c.mem.till = n; c.buff('soul:crescendo', t('Key Change'), n - c.s.t, { max: 1 }); crack(c, 'crescendo', 10); c.fx('wind.ring', 1.2); },
    }, { tags: ['great'] }),
]);

const up = (c: FightCtx) => c.s.t < get(c, 'till', -1);
/** 冷却好了却没用的主动技个数（末位是绝技，不算） */
function idle(c: FightCtx) { let n = 0; for (let i = 0; i < c.loadout.actives.length; i++) { const x = c.s.cds[i]; if (x && (x.t <= 0 || (x.charges ?? 0) > 0)) n++; } return n; }
