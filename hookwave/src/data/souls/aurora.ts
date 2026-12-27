// Aurora Shelf 的 Samples：冻、碎、延时。前半是三片北海共用的小件（hush、skysea 也从这里取）。
import { T, t } from '../../i18n';
import { join3 } from './sunny';
import type { SchoolId, SpeciesId } from '../../core/types';
import { powerAt, type ActiveMove, type FightCtx, type Hooks, type Passive } from '../../sim/fight/api';

// ───── 小件 ─────
/** 按阶取值 */
export const v = (lv: number, a: readonly [number, number, number]) => a[Math.max(1, Math.min(3, Math.round(lv))) - 1]!;
export const n2 = (x: number) => String(+x.toFixed(2));
export const live = (c: FightCtx) => c.s.phase === 'fight' || c.s.phase === 'broken';
export const broken = (c: FightCtx) => c.s.phase === 'broken';
export const hpf = (c: FightCtx) => c.s.line.hp / Math.max(1, c.s.line.hpMax);
export const stamf = (c: FightCtx) => c.s.fish.stamina / Math.max(1, c.s.fish.staminaMax);
export const taut = (c: FightCtx) => c.s.line.zone === 'red' || c.s.line.zone === 'over';
/** 正在前兆里的招 */
export const telling = (c: FightCtx) => { const m = c.s.move; return m && m.phase === 'tell' ? m : undefined; };
/** 羽：收、放、顿都不碰（倾竿不算） */
export const quiet = (c: FightCtx) => !c.input.reel && !c.input.give && !c.input.strike;
export const get = (c: FightCtx, k: string, d = 0) => c.mem[k] ?? d;
/** 每 sec 秒为真一次 */
export const every = (c: FightCtx, k: string, dt: number, sec: number) => { const x = get(c, k) + dt; if (x >= sec) { c.mem[k] = x - sec; return true; } c.mem[k] = x; return false; };
/** 内置冷却：可用则占用并返回 true */
export const icd = (c: FightCtx, k: string, sec: number) => { if (c.s.t < get(c, k, -1)) return false; c.mem[k] = c.s.t + sec; return true; };
/** 作废眼下这一招，成功才吃内置冷却 */
export const cancel = (c: FightCtx, k: string, sec: number) => { if (c.s.t < get(c, k, -1) || !c.s.move || c.s.move.phase === 'end' || !c.interrupt('cancel')) return false; c.mem[k] = c.s.t + sec; return true; };
/** 还是刚才那一招吗：招式钩子里登记的延时回调要先确认 */
export const same = (c: FightCtx, m: ActiveMove) => !!c.s.move && c.s.move.id === m.id && c.s.move.phase !== 'end';
export const tagged = (m: ActiveMove, ...tags: string[]) => (m.def.tags ?? []).some((x) => tags.includes(x));
/** 伤害钩子里的绝对值换回「几秒标准消耗」，好存起来以后再放 */
export const unit = (c: FightCtx) => powerAt(c.loadout.gear);
/** 不由自主的付出（代价、欠账）不该再被免伤类 Sample吃掉 */
export const owed = (src: string) => src === 'cost' || src === 'debt';
type Opt = Pick<Passive, 'mods' | 'tags' | 'bot'>;
export const soul = (sp: SpeciesId, name: string, on: string, verb: string, who: SchoolId | 'any', text: (lv: number, three: (s: string) => string) => string, hooks: Hooks, o: Opt = {}): [SpeciesId, Passive] =>
  [sp, { id: 'soul:' + sp, name, max: 3, sig: { on, verb, for: who }, desc: (lv) => join3(lv, text), hooks, ...o }];
export const hit = (c: FightCtx, sp: string, x: number, raw = false) => c.damage(x, 'soul:' + sp, { tags: ['soul'], raw });
export const crack = (c: FightCtx, sp: string, x: number) => c.posture(x, 'soul:' + sp);
/** 拉近。离船不到 12 米还硬拽，只会让它贴着船撒泼，多出的部分折成架势（4 米 ≈ 5 点） */
export const tug = (c: FightCtx, sp: string, m: number) => { const k = Math.max(0, Math.min(m, c.s.line.dist - 12)); if (k > 0) c.pull(k); if (m - k > 0.05) crack(c, sp, (m - k) * 1.25); };

// ───── Aurora Shelf ─────
const MAO = { need: [8, 7, 6], dmg: [0.22, 0.27, 0.32] } as const;
const maolinRush = (c: FightCtx, lv: number) => { const n = v(lv, MAO.need); c.mem.n = 0; c.fx('water.rain', 0.8); for (let i = 0; i < 3; i++) c.after(0.12 * i, (k) => { hit(k, 'capelin', (n / 3) * v(lv, MAO.dmg)); }); };
const maolinJoin = (c: FightCtx, lv: number) => { const n = v(lv, MAO.need); c.mem.n = Math.min(n, get(c, 'n') + 1); if (c.mem.n >= n && lv < 3) maolinRush(c, lv); };

const PRE = 't_'; // 学过的手法记在 mem 里

export const SOULS_AURORA: Record<SpeciesId, Passive> = Object.fromEntries([
  soul('capelin', 'Flash Mob', /* tl: 快闪 */ 'companion', 'swarm', 'crew', (lv, x3) => T`Each answer, and each Bandmate attack, brings one capelin to your line. At ${v(lv, MAO.need)} they rush the beach together for ${n2(v(lv, MAO.dmg))} damage each.` + x3(t('A full crowd now waits for its next move and shoves that move right up the sand. Canceled, once every 12 seconds.')), {
      counter: (c, _e, lv) => maolinJoin(c, lv), companion: (c, _e, lv) => maolinJoin(c, lv),
      move(c, m, lv) { if (lv < 3 || get(c, 'n') < v(lv, MAO.need)) return; maolinRush(c, lv); c.after(0.2, (k) => { if (same(k, m)) cancel(k, 'cut', 12); }); },
    }),
  soul('seaangel', 'Quiet Loud Quiet', /* tl: 安静、炸开、安静，摇滚的经典写法 */ 'strike', 'ambush', 'volt', (lv, x3) => T`Touch nothing for 0.6 seconds and your next Strike turns nasty: ${n2(v(lv, [0.45, 0.6, 0.75]))} damage and ${v(lv, [2, 3, 4])} Charge.` + x3(t('It also sets off any Charge already on the fish, right there. No answer needed.')), {
      tick(c, dt) { if (!live(c) || c.input.reel || c.input.give) c.mem.q = 0; else if (!c.input.strike) c.mem.q = get(c, 'q') + dt; },
      strike(c, _e, lv) {
        const q = get(c, 'q'); c.mem.q = 0; if (q < 0.6) return;
        if (lv >= 3) { const n = c.consume('charge'); if (n) { hit(c, 'seaangel', 0.25 * n); crack(c, 'seaangel', n); } }
        hit(c, 'seaangel', v(lv, [0.45, 0.6, 0.75])); c.status('charge', v(lv, [2, 3, 4])); c.fx('thunder.burst', 0.8);
      },
    }),
  soul('herring', 'Bubble Chorus', /* tl: chorus 是合唱，也是合唱效果器 */ 'song', 'mimic', 'remix', (lv, x3) => T`Finish a Riff and 1.6 seconds later the herring play it back in bubbles at ${v(lv, [35, 45, 55])}% power.` + x3(t('They always get it wrong. What comes out is another Riff you know, so you get both.')), {
      song(c, e, lv) {
        if (e.echo || get(c, 'mute')) return;
        let id = e.id; if (lv >= 3) { const o = c.loadout.songs.filter((s) => s.id !== e.id); if (o.length) id = c.rng.pick(o).id; }
        c.after(1.6, (k) => { if (!live(k)) return; k.mem.mute = 1; k.song(id, v(lv, [0.35, 0.45, 0.55])); k.mem.mute = 0; k.fx('sound.ring', 0.5); });
      },
    }),
  soul('arcticcod', 'Freeze Pedal', /* tl: 定格踏板：把一个音冻住 */ 'frozen', 'haul', 'frost', (lv, x3) => T`The moment the fish is Frozen, your line slips through the crack: ${v(lv, [4, 6, 8])} m closer. Until it thaws, your line pulls 30% lighter, so just Reel.` + x3(t('The cold stays in its bones. When the ice goes, 4 Chill is left.')), {
      frozen(c, lv) { tug(c, 'arcticcod', v(lv, [4, 6, 8])); c.fx('ice.chain', 0.8); if (lv >= 3) c.after(2.6, (k) => { if (live(k)) k.status('chill', 4); }); },
      modTension: (c, x) => (c.stacks('freeze') > 0 ? x * 0.7 : x),
    }),
  soul('lumpsucker', 'Hold Music', /* tl: 电话等待音乐 */ 'red', 'stick', 'heavy', (lv, x3) => T`Stay in the Red for 0.8 seconds and the suction cup grabs your line for ${n2(v(lv, [2, 2.5, 3]))} seconds. It can't go over, and letting go rips off ${v(lv, [13, 18, 23])} Guard damage. Once every 9 seconds.` + x3(t("Miss while it's holding and only the cup falls off. Your Line is fine.")), {
      tick(c, dt, lv) {
        if (get(c, 'on') > 0) { c.mem.on = get(c, 'on') - dt; if (c.mem.on <= 0) { crack(c, 'lumpsucker', v(lv, [13, 18, 23])); c.fx('iron.burst', 0.6); } return; }
        c.mem.r = live(c) && taut(c) ? get(c, 'r') + dt : 0;
        if (c.mem.r >= 0.8 && icd(c, 'cd', 9)) { c.mem.on = v(lv, [2, 2.5, 3]); c.mem.r = 0; c.fx('iron.shield', 0.7); }
      },
      modTension: (c, x) => (get(c, 'on') > 0 ? Math.min(x, 0.97) : x),
      modHurt(c, d, lv) { if (lv >= 3 && d.src === 'miss' && get(c, 'on') > 0) { d.amount = 0; c.mem.on = 0.01; } },
    }),
  soul('icefish', 'Cold Wave', /* tl: 寒潮；也是一种乐风 */ 'hurt', 'transfuse', 'frost', (lv, x3) => T`Every ${n2(v(lv, [5, 4, 3]))} Line you lose puts 1 Chill on the fish.` + x3(t('Ice on your line gets soaked right up. For 6 seconds after that, the fish gets 1 Chill and you get 2 Hype every second.')), {
      modHurt(c, d) { if (d.amount > 0) c.mem.b = get(c, 'b') + d.amount; },
      tick(c, dt, lv) {
        if (!live(c)) return;
        const per = v(lv, [5, 4, 3]), n = Math.min(3, Math.floor(get(c, 'b') / per)); if (n > 0) { c.mem.b = get(c, 'b') - n * per; c.status('chill', n); }
        if (lv >= 3 && c.buffStacks('ice') > 0) { c.unbuff('ice'); c.mem.f = 6; c.fx('ice.shatter', 0.6); }
        if (get(c, 'f') > 0) { c.mem.f = get(c, 'f') - dt; if (every(c, 'ft', dt, 1)) { c.status('chill', 1); c.jin(2); } }
      },
    }),
  soul('arcticchar', 'From the Top', /* tl: 从头再来一遍 */ 'give-reel', 'upstream', 'flow', (lv, x3) => T`Give the fish 8 m, then Reel, and your line jumps back upstream: ${n2(v(lv, [1.5, 2, 2.5]))} m closer and ${n2(v(lv, [0.25, 0.32, 0.4]))} damage, once every 2 seconds.` + x3(t('The third jump within 12 seconds clears the waterfall. It pulls nothing, and deals 16 Guard damage.')), {
      tick(c, _dt, lv) {
        const o = c.s.line.out, up = o - get(c, 'last', o); c.mem.last = o; if (!live(c)) return;
        if (c.input.give) { c.mem.run = get(c, 'run') + Math.max(0, up); return; }
        if (!c.input.reel || get(c, 'run') < 8 || !icd(c, 'cd', 2)) return;
        c.mem.run = 0; c.mem.k = c.s.t - get(c, 'at', -99) < 12 ? get(c, 'k') + 1 : 1; c.mem.at = c.s.t;
        hit(c, 'arcticchar', v(lv, [0.25, 0.32, 0.4]));
        if (lv >= 3 && c.mem.k >= 3) { c.mem.k = 0; crack(c, 'arcticchar', 16); c.fx('water.burst', 1.2); } else { tug(c, 'arcticchar', v(lv, [1.5, 2, 2.5])); c.fx('water.trail', 0.6); }
      },
    }),
  soul('kingcrab', 'Side Chain', /* tl: 侧链压缩；也指横着走 */ 'counter', 'sidestep', 'drift', (lv, x3) => T`Answer a move and your boat slides sideways and yanks the fish along: ${n2(v(lv, [0.09, 0.12, 0.15]))} damage for each m/s. A slow boat counts as 4.` + x3(t("Miss in the 2 seconds after a slide and you're already somewhere else. No harm done, once every 8 seconds.")), {
      counter(c, _e, lv) {
        c.mem.d = get(c, 'd', 1) > 0 ? -1 : 1; c.mem.till = c.s.t + 2; c.boat({ thrust: 4, turn: 0.4 * c.mem.d }); c.fx('wind.trail', 0.5);
        c.after(0.7, (k) => { hit(k, 'kingcrab', Math.max(4, Math.min(12, k.s.boat.speed)) * v(lv, [0.09, 0.12, 0.15])); });
      },
      modHurt(c, d, lv) { if (lv >= 3 && d.src === 'miss' && c.s.t < get(c, 'till', -1) && icd(c, 'cd', 8)) d.amount = 0; },
    }),
  soul('wolffish', 'Bitcrusher', /* tl: 位元破碎效果器，这里是真的在嚼 */ 'strike-red', 'crunch', 'heavy', (lv, x3) => T`Strike in the Red and take a bite: ${n2(v(lv, [2, 2.6, 3.2]))} Guard damage. Rushed bites are smaller.` + x3(t('The fourth bite is the big one. It chews up all Chill, Rattled and Marked for 0.54 damage a stack, up to 2.')), {
      strike(c, _e, lv) {
        const f = Math.max(0.3, Math.min(1, (c.s.t - get(c, 'at', -9)) / 0.8)); c.mem.at = c.s.t; if (!live(c) || !taut(c)) return;
        crack(c, 'wolffish', v(lv, [2, 2.6, 3.2]) * f); c.fx('iron.mark', 0.5);
        c.mem.n = get(c, 'n') + 1; if (lv >= 3 && c.mem.n >= 4) { c.mem.n = 0; const k = c.consume('chill') + c.consume('bleed') + c.consume('mark'); if (k) { hit(c, 'wolffish', Math.min(2, 0.54 * k)); c.fx('ice.shatter', 0.9); } }
      },
    }, { bot: { tension: [0.72, 0.92], strikeEvery: 1.6 } }),
  soul('halibut', 'Mid Boost', /* tl: 中频提升 */ 'sweet', 'balance', 'any', (lv, x3) => T`Keep the pull between 50% and 72%. Every ${n2(v(lv, [3.2, 2.8, 2.4]))} seconds of that deals ${n2(v(lv, [0.4, 0.5, 0.6]))} damage and gives you 3 Hype.` + x3(t('It also saves up one free miss. No Line lost, no Slip.')), {
      tick(c, dt, lv) {
        const x = c.s.line.tension; if (!live(c) || x < 0.5 || x > 0.72) { c.mem.m = Math.max(0, get(c, 'm') - dt); return; }
        if (!every(c, 'm', dt, v(lv, [3.2, 2.8, 2.4]))) return;
        hit(c, 'halibut', v(lv, [0.4, 0.5, 0.6])); c.jin(3); c.fx('gold.ring', 0.4); if (lv >= 3) c.mem.seal = 1;
      },
      modHurt(c, d, lv) { if (lv >= 3 && d.src === 'miss' && get(c, 'seal')) { d.amount = 0; c.mem.seal = 0; c.mem.calm = 1; } },
      fail(c, _e, lv) { if (lv >= 3 && get(c, 'calm')) { c.mem.calm = 0; c.unhook(-15); } },
    }, { bot: { tension: [0.54, 0.68] } }),
  soul('auroraribbon', 'Light Show', 'perfect', 'curtain', 'rig', (lv, x3) => T`A PERFECT hangs a curtain of light for ${v(lv, [9, 11, 13])} seconds, up to 3 at a time. Within 14 m of one, the fish takes ${n2(v(lv, [0.22, 0.28, 0.34]))} damage a second.` + x3(t('Three at once close into a ring. The fish is Frozen on the spot and the curtains come down, once every 10 seconds.')), {
      counter(c, e, lv) {
        if (e.grade !== 'perfect' || get(c, 'n') >= 3) return;
        c.mem.n = get(c, 'n') + 1; const f = c.s.fish, gen = get(c, 'gen'); // gen：连成一圈后旧帘子作废，不再计数
        c.prop('lantern', v(lv, [9, 11, 13]), { x: f.x, y: Math.min(-1, f.y), z: f.z }, 1, {
          every: 1, pulse: (k, p) => { const g = k.s.fish; if (live(k) && get(k, 'gen') === gen && Math.hypot(g.x - p.x, g.z - p.z) < 14) hit(k, 'auroraribbon', v(lv, [0.22, 0.28, 0.34])); },
          end: (k) => { if (get(k, 'gen') === gen) k.mem.n = Math.max(0, get(k, 'n') - 1); },
        });
        c.fx('ice.beam', 0.7);
        if (lv >= 3 && c.mem.n >= 3 && icd(c, 'cd', 10)) { c.mem.n = 0; c.mem.gen = gen + 1; c.status('freeze', 1); c.fx('ice.ring', 1.2); }
      },
    }),
  soul('snowplow', 'Cold Storage', /* tl: 冷库 */ 'freeze-damage', 'bank', 'frost', (lv, x3) => T`While the fish is Frozen, ${v(lv, [25, 35, 45])}% of your damage is also stored in the ice. When it thaws, all of it lands, plus ${n2(v(lv, [0.5, 0.7, 0.9]))} for the ice.` + x3(t('If that happens during a BREAK, the stored damage doubles and the splinters leave 5 Chill.')), {
      modDamage(c, d, lv) { if (c.stacks('freeze') > 0 && d.src !== 'soul:snowplow') c.mem.bank = Math.min(5, get(c, 'bank') + (d.amount / unit(c)) * v(lv, [0.25, 0.35, 0.45])); },
      tick(c, _dt, lv) {
        const f = c.stacks('freeze') > 0 ? 1 : 0, was = get(c, 'was'); c.mem.was = f; if (!was || f || !live(c)) return;
        const up = lv >= 3 && broken(c), b = get(c, 'bank'); c.mem.bank = 0; hit(c, 'snowplow', b * (up ? 2 : 1) + v(lv, [0.5, 0.7, 0.9]), true); if (up) c.status('chill', 5); c.fx('ice.shatter', 0.6 + b * 0.2);
      },
    }),
  soul('lionsmane', 'Hair Metal', /* tl: 长发金属乐 */ 'fail', 'entangle', 'any', (lv, x3) => T`Miss a move and it gets a faceful of hair: 1 Tangled, ${v(lv, [1, 2, 3])} Dizzy and ${n2(v(lv, [0.5, 0.75, 1]))} damage.` + x3(t("Line Twist and Weedy won't stick to you anymore. They come off and go on the fish as 2 Tangled.")), {
      fail(c, _e, lv) { c.status('snare', 1); c.status('drunk', v(lv, [1, 2, 3])); hit(c, 'lionsmane', v(lv, [0.5, 0.75, 1])); c.fx('wood.chain', 0.7); },
      tick(c, _dt, lv) { if (lv < 3) return; for (const b of ['snarl', 'weed']) if (c.buffStacks(b) > 0) { c.unbuff(b); c.status('snare', 2); c.fx('wood.burst', 0.6); } },
    }),
  soul('greenlandshark', 'Long Delay', /* tl: 长延迟 */ 'hurt', 'delay', 'any', (lv, x3) => T`Pain takes its time. ${v(lv, [40, 50, 60])}% of each Line hit waits 5 seconds, then comes out slowly, 6 a second at most. Every answer makes you forget 40% of what's still coming.` + x3(t('What you forget, it remembers. Every 10 Line forgotten deals 7.2 damage.')), {
      modHurt(c, d, lv) { if (owed(d.src) || d.amount <= 0) return; const x = d.amount * v(lv, [0.4, 0.5, 0.6]); d.amount -= x; if (get(c, 'debt') <= 0) c.mem.due = c.s.t + 5; c.mem.debt = get(c, 'debt') + x; },
      counter(c, _e, lv) { const x = get(c, 'debt') * 0.4; if (x < 0.5) return; c.mem.debt = get(c, 'debt') - x; if (lv >= 3) hit(c, 'greenlandshark', x * 0.72); },
      tick(c, dt) { const x = get(c, 'debt'); if (x <= 0 || c.s.t < get(c, 'due')) return; if (!live(c)) { c.mem.debt = 0; return; } if (every(c, 'g', dt, 0.5)) { const k = Math.min(3, x); c.mem.debt = x - k; c.hurt(k, 'debt', ['soul']); } },
    }),
  soul('beluga', 'Sing-Along', /* tl: 大合唱 */ 'counter', 'learn', 'remix', (lv, x3) => T`Answer a technique once and the beluga learns it. Next time you get ${v(lv, [10, 14, 18])}% wider timing, and answering it gives ${v(lv, [2, 3, 4])} more Hype and ${n2(v(lv, [0.3, 0.45, 0.6]))} damage.` + x3(t('Once it knows four, it sings the next one for you. PERFECT. Then it forgets them all and starts over.')), {
      move(c, m, lv) {
        if (!get(c, PRE + m.tech)) return; m.window *= 1 + v(lv, [0.1, 0.14, 0.18]);
        if (lv >= 3 && get(c, 'n') >= 4) c.after(m.tell + 0.25, (k) => { if (!same(k, m) || !k.interrupt('counter', 'perfect')) return; for (const x of Object.keys(k.mem)) if (x.startsWith(PRE)) k.mem[x] = 0; k.mem.n = 0; k.fx('sound.burst', 1); });
      },
      counter(c, e, lv) { if (get(c, PRE + e.tech)) { c.jin(v(lv, [2, 3, 4])); hit(c, 'beluga', v(lv, [0.3, 0.45, 0.6])); } else { c.mem[PRE + e.tech] = 1; c.mem.n = get(c, 'n') + 1; c.fx('sound.mark', 0.5); } },
    }),
  soul('orca', 'Family Band', /* tl: 一家子组的乐队 */ 'break', 'pack', 'crew', (lv, x3) => T`On a BREAK, two orcas come in from both sides and bump it ${v(lv, [4, 5, 6])} times for ${n2(v(lv, [0.3, 0.36, 0.42]))} damage each. On the first two, your Bandmates bite as well.` + x3(t("Once its Stamina is under 30%, they don't wait for a BREAK. They drop by every 10 seconds.")), {
      break: (c, lv) => pack(c, lv),
      tick(c, _dt, lv) { if (lv >= 3 && c.s.phase === 'fight' && stamf(c) < 0.3 && icd(c, 'cd', 10)) pack(c, lv); },
    }),
  soul('icebreaker', 'Deep Freeze', /* tl: 速冻 */ 'breakEnd', 'seal', 'frost', (lv, x3) => T`After every BREAK the sea freezes over for ${v(lv, [14, 18, 22])} seconds and the fish gets 1 Chill a second. Any jump or dive smacks into the ice: canceled, ${v(lv, [43, 54, 65])} Guard damage and ${n2(v(lv, [1.2, 1.6, 2]))} damage.` + x3(t('Not even the heavy moves get through. Every smack keeps the ice for 3 more seconds.')), {
      breakEnd(c, lv) { c.mem.till = c.s.t + v(lv, [14, 18, 22]); c.prop('icefield', v(lv, [14, 18, 22]), { x: c.s.fish.x, y: 0, z: c.s.fish.z }, 1); c.fx('ice.field', 1.5); },
      tick(c, dt) { if (live(c) && c.s.t < get(c, 'till', -1) && every(c, 'ch', dt, 1)) c.status('chill', 1); },
      move(c, m, lv) {
        if (c.s.t >= get(c, 'till', -1) || !(tagged(m, 'air', 'deep') || (lv >= 3 && tagged(m, 'heavy')))) return;
        c.after(0.25, (k) => { if (!same(k, m) || !k.interrupt('cancel')) return; crack(k, 'icebreaker', v(lv, [43, 54, 65])); hit(k, 'icebreaker', v(lv, [1.2, 1.6, 2])); if (lv >= 3) k.mem.till = get(k, 'till') + 3; k.fx('ice.shatter', 1.2); });
      },
    }, { tags: ['great'] }),
  soul('whiteout', 'Tip of the Iceberg', /* tl: 冰山一角 */ 'damage', 'capsize', 'any', (lv, x3) => T`${v(lv, [10, 13, 16])}% of all your damage also sinks below the surface, up to 10. On a BREAK the iceberg rolls over and all of it lands.` + x3(t('Once per fight, when your line would snap, it rolls early. You keep 20 Line, and the stored damage lands double.')), {
      modDamage(c, d, lv) { if (d.src !== 'soul:whiteout') c.mem.bank = Math.min(10, get(c, 'bank') + (d.amount / unit(c)) * v(lv, [0.1, 0.13, 0.16])); },
      break: (c) => c.after(0.3, (k) => { const b = get(k, 'bank'); k.mem.bank = 0; if (b > 0.05) { hit(k, 'whiteout', b, true); k.fx('ice.burst', 1 + b * 0.1); } }),
      snap(c, lv) { if (lv < 3 || get(c, 'used')) return; c.mem.used = 1; c.after(0.02, (k) => { k.heal(20, true); const b = get(k, 'bank') * 2; k.mem.bank = 0; if (b > 0) hit(k, 'whiteout', b, true); k.fx('ice.burst', 2); k.time(0.4, 0.6); }); return true; },
    }, { tags: ['great'] }),
]);

function pack(c: FightCtx, lv: number) {
  c.summon({ sp: 'orca', dur: 8, lv: 2 + lv, ghost: true });
  for (let i = 0; i < v(lv, [4, 5, 6]); i++) c.after(0.4 + 0.7 * i, (k) => { if (!live(k)) return; hit(k, 'orca', v(lv, [0.3, 0.36, 0.42])); if (i < 2) k.order('all', 'bite', 1); k.fx('water.burst', 0.7); });
}
