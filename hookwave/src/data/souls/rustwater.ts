// Rustwater 的 Samples：真假、偷取、标记。前半是这一册三片海（Rustwater、Voltage Bay、Neon Gulf）共用的小件，voltage 与 neon 也从这里取。
// 强度照 BUDGET.soul 估：三阶约合每分钟 6~9 点标准伤，一二阶为其五成与七成，要挑时机的可上浮到 1.6 倍；海主与天物翻一番。
import { T, t } from '../../i18n';
import { join3 } from './sunny';
import type { SchoolId, SpeciesId, Tech } from '../../core/types';
import type { ActiveMove, FightCtx, Hooks, Passive, StatMods } from '../../sim/fight/api';

// ───── 小件 ─────
export type L3 = readonly [number, number, number];
export const at = (lv: number, a: L3) => a[Math.max(1, Math.min(3, Math.round(lv))) - 1]!;
export const n2 = (x: number) => String(+x.toFixed(2));
export const pct = (x: number) => Math.round(x * 100) + '%';
export const live = (c: FightCtx) => c.s.phase === 'fight' || c.s.phase === 'broken';
export const fighting = (c: FightCtx) => c.s.phase === 'fight';
export const broken = (c: FightCtx) => c.s.phase === 'broken';
export const get = (c: FightCtx, k: string, d = 0) => c.mem[k] ?? d;
/** 每 sec 秒为真一次；停用时不调即可，余量保留 */
export const every = (c: FightCtx, k: string, dt: number, sec: number) => { const x = get(c, k) + dt; if (x >= sec) { c.mem[k] = x - sec; return true; } c.mem[k] = x; return false; };
/** 内置冷却：可用则占用并返回真 */
export const icd = (c: FightCtx, k: string, sec: number) => { if (c.s.t < get(c, k, -1)) return false; c.mem[k] = c.s.t + sec; return true; };
export const until = (c: FightCtx, k: string, sec: number) => { c.mem[k] = c.s.t + sec; };
export const within = (c: FightCtx, k: string) => c.s.t < get(c, k, -1);
export const telling = (c: FightCtx) => { const m = c.s.move; return m && m.phase === 'tell' ? m : undefined; };
/** 延时回调先确认鱼还在出同一招 */
export const same = (c: FightCtx, id: string) => { const m = c.s.move; return !!m && m.id === id && m.phase !== 'end'; };
/** 作废前兆里的招，成功才占冷却 */
export const spoil = (c: FightCtx, k: string, sec: number) => { if (within(c, k) || !telling(c) || !c.interrupt('cancel')) return false; until(c, k, sec); return true; };
/** 这一招起手后替玩家拆掉 */
export const answer = (c: FightCtx, m: ActiveMove, fx: string) => { const id = m.id; c.after(Math.max(0.1, m.tell * 0.85), (k) => { if (same(k, id) && k.interrupt('counter', 'good')) k.fx(fx, 1); }); };
/** 一下一下来的弦伤；代价与欠账赖不掉，慢慢磨的不算 */
export const blow = (src: string) => src === 'miss' || src === 'crash' || src === 'env' || src === 'pest';
export const has = (m: { tags?: string[] }, ...t: string[]) => (m.tags ?? []).some((x) => t.includes(x));
/** 顿竿鲜度：连打没有好处 */
export const fresh = (c: FightCtx) => { const f = Math.max(0.3, Math.min(1, (c.s.t - get(c, 'lastStrike', -9)) / 0.8)); c.mem.lastStrike = c.s.t; return f; };
/** 把存数画进资源条，好让人看见攒了多少 */
export const show = (c: FightCtx, id: string, name: string, v: number, max: number, color: string) => { const h = c.res(id, { name, max, color }); if (Math.abs(h - v) > 1e-6) c.addRes(id, v - h); };
export const hit = (c: FightCtx, sp: string, v: number, ...tags: string[]) => c.damage(v, 'soul:' + sp, { tags: ['soul', ...tags] });
export const crack = (c: FightCtx, sp: string, v: number) => c.posture(v, 'soul:' + sp);
/** Sample 构造。text 的第二参只在三阶原样返回，规则的变化都写在那里 */
export const soul = (sp: SpeciesId, name: string, on: keyof Hooks, verb: string, to: SchoolId | 'any', text: (lv: number, three: (s: string) => string) => string, hooks: Hooks, o: { mods?: (lv: number) => StatMods; great?: boolean } = {}): [SpeciesId, Passive] =>
  [sp, { id: 'soul:' + sp, name, max: 3, sig: { on, verb, for: to }, ...(o.great ? { tags: ['great'] } : {}), desc: (lv) => join3(lv, text), ...(o.mods ? { mods: o.mods } : {}), hooks }];

const TECHS: Tech[] = ['oppose', 'give', 'bow', 'hoist', 'pluck', 'pump', 'unwind', 'still', 'rhythm', 'tune', 'track', 'chase', 'breath', 'arc', 'steer', 'doubt'];

// ───── Rustwater ─────
const ghost = (c: FightCtx, lv: number) => { c.summon({ sp: 'silverside', dur: at(lv, [20, 30, 45]), lv: at(lv, [1, 3, 5]), ghost: true }); };
const weave = (c: FightCtx, lv: number) => {
  if (get(c, 'self') || !icd(c, 'gap', 1)) return; // 自己缠上的那层不算数，免得越缠越快
  const n = get(c, 'n') + 1, need = at(lv, [5, 4, 3]); if (n < need) { c.mem.n = n; return; } c.mem.n = 0; c.mem.self = 1; c.status('snare', 1); c.mem.self = 0; c.fx('water.chain', 0.5);
  if (lv >= 3 && c.stacks('snare') >= 3 && icd(c, 'cut', 10)) { crack(c, 'manowar', 14); c.interrupt('cancel'); c.fx('ice.chain', 1); }
};
const HULL: L3 = [2, 3, 3];

export const SOULS_RUSTWATER: Record<SpeciesId, Passive> = Object.fromEntries([
  soul('silverside', 'Backup Vocals', /* tl: 和声歌手 */ 'companion', 'steal', 'crew', (lv, x3) => T`At the start, and at every Chain link, a silverside echo joins your Bandmates for ${at(lv, [20, 30, 45])} seconds. When they bite, it sneaks in a bite too: ${n2(at(lv, [0.1, 0.14, 0.18]))} damage, once a second.` + x3(t('It has sticky fins. After every 6 bites it steals 5 Hype from the fish and hands it to you.')), {
    start: ghost, chain: (c, _e, lv) => ghost(c, lv),
    companion(c, _e, lv) { if (!icd(c, 'cd', 1)) return; hit(c, 'silverside', at(lv, [0.1, 0.14, 0.18])); if (lv < 3) return; const n = get(c, 'n') + 1; c.mem.n = n % 6; if (n >= 6) { c.jin(5); c.fx('gold.trail', 0.4); } },
  }),
  soul('glasseel', 'Way Home', 'counter', 'return', 'flow', (lv, x3) => T`Every answer reminds the fish of home. It swims back ${n2(at(lv, [1.2, 1.8, 2.4]))} m for every 20 m between you, from 2 m up to 8 m.` + x3(t('Once per fish, if it gets more than 60 m away, it turns around and swims 20 m back in one go.')), {
    counter(c, _e, lv) { c.pull(Math.min(8, Math.max(2, (c.s.line.dist / 20) * at(lv, [1.2, 1.8, 2.4])))); c.fx('water.trail', 0.5); },
    tick(c, _dt, lv) { if (lv >= 3 && fighting(c) && !get(c, 'home') && c.s.line.dist > 60) { c.mem.home = 1; c.pull(20); c.fx('water.ring', 1.2); } },
    chain(c) { c.mem.home = 0; },
  }),
  soul('frogfish', 'Helping Hand', 'counter', 'truth', 'any', (lv, x3) => T`One out of every ${at(lv, [4, 3, 3])} GOODs pays out like a PERFECT, with all the damage, Guard damage and Hype.` + x3(t('The extra hand stays on your line and takes the next miss for you. It only has room for one.')), {
    counter(c, e, lv) {
      if (e.grade !== 'good') return; const n = get(c, 'n') + 1; if (n < at(lv, [4, 3, 3])) { c.mem.n = n; return; } c.mem.n = 0;
      crack(c, 'frogfish', e.move.posture[0] - e.move.posture[1]); hit(c, 'frogfish', 0.7 * Math.min(5, e.move.tell + e.move.dur), 'counter'); c.jin(6); c.quality(3.5); c.fx('spirit.burst', 0.8); if (lv >= 3) c.mem.hand = 1;
    },
    modHurt(c, d, lv) { if (lv >= 3 && d.src === 'miss' && get(c, 'hand')) { d.amount = 0; c.mem.hand = 0; c.mem.fx = 1; } },
    tick(c) { if (get(c, 'fx')) { c.mem.fx = 0; c.fx('spirit.shatter', 1); } },
  }),
  soul('papernautilus', 'Paper Boat', 'break', 'buoy', 'rig', (lv, x3) => T`On a BREAK, a paper boat sticks to its back for ${at(lv, [8, 10, 12])} seconds. Every 2 seconds it deals ${n2(at(lv, [0.2, 0.25, 0.3]))} damage and brings the fish 0.6 m closer.` + x3(t('When it falls apart, a new one folds itself around your line and blocks up to 15 from the next hit.')), {
    break(c, lv) {
      c.prop('buoy', at(lv, [8, 10, 12]), undefined, lv, { follow: 'fish', every: 2, pulse(k) { hit(k, 'papernautilus', at(lv, [0.2, 0.25, 0.3]), 'gadget'); k.pull(0.6); }, end(k) { if (lv >= 3) { k.mem.fold = 15; k.fx('spirit.shield', 0.7); } } }); c.fx('water.ring', 0.7);
    },
    modHurt(c, d) { if (blow(d.src) && get(c, 'fold') > 0) { d.amount = Math.max(0, d.amount - 15); c.mem.fold = 0; } },
  }),
  soul('remora', 'Free Ride', 'modHurt', 'hold', 'heavy', (lv, x3) => T`Your first ${n2(at(lv, [0.6, 0.8, 1]))} seconds in the Red cost no Line, once every 5 seconds. Drop from the Red into the Sweet Spot afterwards for ${at(lv, [3, 4, 5])} Guard damage.` + x3(t('That tug has a suction cup on it: 2 m closer, and any move it was winding up is canceled, once every 15 seconds.')), {
    modHurt(c, d, lv) { if (d.src !== 'red') return; if (icd(c, 'cd', 5)) until(c, 'free', at(lv, [0.6, 0.8, 1])); if (within(c, 'free')) { d.amount = 0; c.mem.rode = 1; } },
    zone(c, e, lv) { if (e.from !== 'red' || !get(c, 'rode')) return; c.mem.rode = 0; if (e.to !== 'sweet') return; crack(c, 'remora', at(lv, [3, 4, 5])); c.fx('iron.burst', 0.6); if (lv >= 3) { c.pull(2); spoil(c, 'cut', 15); } },
  }),
  soul('pilotfish', 'Pilot Track', /* tl: 录音时用来带路的参考音轨；也是领航 */ 'counter', 'speed', 'drift', (lv, x3) => T`After every answer, a pilotfish leads your boat for 4 seconds: ${n2(at(lv, [0.4, 0.6, 0.8]))} m closer and ${n2(at(lv, [0.18, 0.24, 0.32]))} damage every second.` + x3(t('While it leads, bumping into things costs no Line. It knows every rock by name.')), {
    counter(c, _e, lv) { until(c, 'lead', 4); c.boat({ thrust: at(lv, [1.5, 2, 2.5]) }); c.fx('wind.trail', 0.6); },
    tick(c, dt, lv) { if (live(c) && within(c, 'lead') && every(c, 'w', dt, 0.5)) { c.pull(at(lv, [0.4, 0.6, 0.8]) * 0.5); hit(c, 'pilotfish', at(lv, [0.18, 0.24, 0.32]) * 0.5); }; },
    modHurt(c, d, lv) { if (lv >= 3 && d.src === 'crash' && within(c, 'lead')) d.amount = 0; },
  }),
  soul('nightwatch', 'Midnight Bell', /* tl: 半夜的船钟 */ 'tick', 'watch', 'remix', (lv, x3) => T`Every 10 seconds, a sunken ship rings its bell. Strike within 0.9 seconds for ${n2(at(lv, [1.8, 2.7, 3.6]))} damage and ${at(lv, [11, 14, 18])} Guard damage.` + x3(t('Catch 5 bells in a row and the shift is over: 20 Guard damage, and the fish forgets the move it was about to make.')), {
    tick(c, dt) {
      if (!live(c)) return; if (every(c, 'w', dt, 10)) { until(c, 'beat', 0.9); c.mem.open = 1; c.fx('sound.ring', 1); }
      else if (get(c, 'open') && !within(c, 'beat')) { c.mem.open = 0; c.mem.n = 0; }
    },
    strike(c, _e, lv) {
      if (!get(c, 'open') || !within(c, 'beat')) return; c.mem.open = 0; hit(c, 'nightwatch', at(lv, [1.8, 2.7, 3.6]), 'music'); crack(c, 'nightwatch', at(lv, [11, 14, 18])); c.fx('sound.burst', 0.7);
      if (lv < 3) return; const n = get(c, 'n') + 1; c.mem.n = n; if (n >= 5) { c.mem.n = 0; crack(c, 'nightwatch', 20); c.interrupt('cancel'); c.fx('gold.ring', 1.6); }
    },
  }),
  soul('inkjet', 'Buy Now, Pay Later', /* tl: 先买后付 */ 'modHurt', 'debt', 'heavy', (lv, x3) => T`${pct(at(lv, [0.4, 0.5, 0.6]))} of your Line damage goes on a tab, due 8 seconds later. A GOOD wipes off half the tab. A PERFECT wipes off all of it.` + x3(t('Once you owe 20 or more, the ink eats the bill, once every 30 seconds.')), {
    modHurt(c, d, lv) { if (d.src === 'debt' || d.src === 'cost') return; const k = d.amount * at(lv, [0.4, 0.5, 0.6]); d.amount -= k; if (!get(c, 'debt')) until(c, 'due', 8); c.mem.debt = get(c, 'debt') + k; },
    counter(c, e) { if (!get(c, 'debt')) return; c.mem.debt = e.grade === 'perfect' ? 0 : get(c, 'debt') / 2; c.fx('ink.burst', 0.5); },
    tick(c, _dt, lv) {
      const x = get(c, 'debt'); if (!live(c) || x <= 0) return; show(c, 'soul_debt', t('Tab|~money you owe'), x, 60, '#19b8ff');
      if (lv >= 3 && x >= 20 && icd(c, 'eat', 30)) { c.mem.debt = 0; c.fx('ink.shatter', 1.2); } else if (!within(c, 'due')) { c.mem.debt = 0; c.hurt(x, 'debt', ['soul']); }
      if (!get(c, 'debt')) show(c, 'soul_debt', t('Tab|~money you owe'), 0, 60, '#19b8ff');
    },
  }),
  soul('manowar', 'Cable Mess', 'status', 'snare', 'frost', (lv, x3) => T`Every answer, and every status you add, sends out one more arm, up to one a second. ${at(lv, [5, 4, 3])} arms make 1 Tangled.` + x3(t('At 3 Tangled they all pull tight: 14 Guard damage, and its move is canceled, once every 10 seconds.')), { status: (c, _e, lv) => weave(c, lv), counter: (c, _e, lv) => weave(c, lv) }),
  soul('barracuda', 'Dramatic Pause', /* tl: 戏剧性的停顿 */ 'strike', 'mark', 'volt', (lv, x3) => T`Don't Strike for 4 seconds, and the next one deals ${n2(at(lv, [0.92, 1.4, 1.9]))} damage and adds 1 Marked.` + x3(t('Land it while the fish is winding up and that move is canceled, once every 15 seconds.')), {
    strike(c, e, lv) {
      const ok = c.s.t - get(c, 'last', -9) >= 4; c.mem.last = c.s.t; if (!ok || !(e.hit || e.broken)) return;
      hit(c, 'barracuda', at(lv, [0.92, 1.4, 1.9])); c.status('mark', 1); c.fx('iron.beam', 0.8); if (lv >= 3 && spoil(c, 'cut', 15)) c.fx('iron.shatter', 1);
    },
  }),
  soul('conger', 'Rent Day', 'tick', 'steal', 'any', (lv, x3) => T`The fish lives on your line, so it pays rent. Every 9 seconds: ${n2(at(lv, [1, 1.2, 1.5]))} damage and +2 Hype. Deeper than 12 m, the rent is double.` + x3(t('After 5 payments you throw it out: 6 m closer, and its move is canceled.')), {
    tick(c, dt, lv) {
      if (!live(c) || !every(c, 'w', dt, 9)) return; const k = c.s.fish.y < -12 ? 2 : 1; hit(c, 'conger', at(lv, [1, 1.2, 1.5]) * k); c.jin(2 * k); c.fx('gold.burst', 0.4 * k);
      if (lv < 3) return; const n = get(c, 'n') + 1; c.mem.n = n % 5; if (n >= 5) { c.pull(6); c.interrupt('cancel'); c.fx('water.burst', 1); }
    },
  }),
  soul('graffitisole', 'False Ending', /* tl: 假结尾：歌好像完了又响起来 */ 'zone', 'truth', 'any', (lv, x3) => T`Let the line go slack, as if it broke: -8 Slip. Tighten it again within 2.5 seconds and the trick deals ${at(lv, [15, 22, 30])} Guard damage and 1.2 damage, once every 12 seconds.` + x3(t("If the fish was winding up, it's so confused that it forgets the move.")), {
    zone(c, e, lv) {
      if (!fighting(c)) return; if (e.to === 'slack') { if (within(c, 'cd')) return; until(c, 'lie', 2.5); c.unhook(-8); c.fx('spirit.trail', 0.5); return; }
      if (e.from !== 'slack' && e.from !== 'loose') return; if (!within(c, 'lie') || (e.to === 'loose')) return; c.mem.lie = -1; until(c, 'cd', 12);
      crack(c, 'graffitisole', at(lv, [15, 22, 30])); hit(c, 'graffitisole', 1.2); c.fx('spirit.shatter', 1); if (lv >= 3 && telling(c)) c.interrupt('cancel');
    },
  }),
  soul('monkfish', 'Clickbait', /* tl: 骗点击的标题；bait 是饵 */ 'zone', 'mark', 'flow', (lv, x3) => T`While the line is loose, the fish gets 1 Marked every 0.8 seconds, up to 5. Go back to the Sweet Spot to cash in: ${n2(at(lv, [0.34, 0.46, 0.58]))} damage and 0.5 m closer for each one.` + x3(t("Cash in all 5 and it can't resist. It charges your boat, and your timing is 40% wider, once every 15 seconds.")), {
    tick(c, dt) { const z = c.s.line.zone; if (!fighting(c) || (z !== 'slack' && z !== 'loose')) return; if (every(c, 'w', dt, 0.8) && c.stacks('mark') < 5) c.status('mark', 1); },
    zone(c, e, lv) {
      if (!live(c) || e.to !== 'sweet' || (e.from !== 'loose' && e.from !== 'slack')) return; const n = c.consume('mark'); if (!n) return;
      hit(c, 'monkfish', n * at(lv, [0.34, 0.46, 0.58])); c.pull(0.5 * n); c.fx('gold.mark', n / 5);
      if (lv >= 3 && n >= 5 && !c.s.move && icd(c, 'cd', 15)) { c.buff('soul.monkfish', t('Took the Bait'), 5, { mods: { window: { mul: 1.4 } } }); c.provoke('charge'); }
    },
  }),
  soul('molamola', 'Sunday Afternoon', 'break', 'bask', 'any', (lv, x3) => T`After a BREAK, let go and sunbathe with the fish for up to 3 seconds: +4 Hype and +${n2(at(lv, [2.5, 3.8, 5]))} Line every second.` + x3(t("After two full seconds in the sun, the first move it makes when it wakes up doesn't count.")), {
    break(c) { c.mem.sun = 3; c.mem.done = 0; },
    tick(c, dt, lv) {
      if (!broken(c) || c.s.broken?.spent || get(c, 'sun') <= 0 || c.input.reel || c.input.give) return; const was = get(c, 'sun'), k = Math.min(dt, was); c.mem.sun = was - k; c.heal(at(lv, [2.5, 3.8, 5]) * k); c.jin(4 * k);
      if (lv >= 3 && was > 1 && get(c, 'sun') <= 1) { c.mem.daze = 1; c.fx('gold.field', 0.8); }
    },
    move(c, _m, lv) { if (lv >= 3 && get(c, 'daze')) { c.mem.daze = 0; c.interrupt('cancel'); c.fx('gold.shatter', 0.8); } },
  }),
  soul('mantaray', 'Full Sail', 'tick', 'speed', 'drift', (lv, x3) => T`An old sail helps out: ${n2(at(lv, [0.07, 0.11, 0.15]))} damage a second, and the same again for every 1 m/s your boat is moving, up to 6 times.` + x3(t("Stay faster than 3 m/s for 3 seconds and the sail fills up. Your line can't snap for 3 seconds, once every 15 seconds.")), {
    tick(c, dt, lv) {
      if (!live(c)) return; const v = c.s.boat.speed; c.mem.acc = get(c, 'acc') + (1 + Math.min(6, v)) * dt; if (every(c, 'w', dt, 1)) { hit(c, 'mantaray', at(lv, [0.07, 0.11, 0.15]) * get(c, 'acc')); c.mem.acc = 0; }
      if (lv < 3) return; c.mem.run = v > 3 ? get(c, 'run') + dt : 0; if (get(c, 'run') >= 3 && icd(c, 'cd', 15)) { until(c, 'full', 3); c.fx('wind.shield', 1); }
    },
    modTension: (c, t, lv) => (lv >= 3 && within(c, 'full') ? Math.min(t, 0.98) : t),
  }),
  soul('giantsquid', 'Ten-Track Tape', /* tl: 十轨录音带；它有十条胳膊 */ 'counter', 'steal', 'heavy', (lv, x3) => T`A GOOD wraps 1 arm around the fish, a PERFECT wraps 2. At ${at(lv, [10, 9, 8])} arms they all squeeze: ${n2(at(lv, [7.2, 9, 11]))} damage and 4 m closer.` + x3(t('The squeeze also steals the trick you just answered. If the fish tries it again within 20 seconds, that arm answers it for you.')), {
    counter(c, e, lv) {
      const need = at(lv, [10, 9, 8]), n = get(c, 'n') + (e.grade === 'perfect' ? 2 : 1); c.mem.n = n; if (n < need) { show(c, 'soul_arm', t('Arms|~squid'), n, need, '#ff4d7a'); return; }
      c.mem.n = 0; show(c, 'soul_arm', t('Arms|~squid'), 0, need, '#ff4d7a'); hit(c, 'giantsquid', at(lv, [7.2, 9, 11])); c.pull(4); c.fx('ink.chain', 1.3); if (lv >= 3) { c.mem.tech = TECHS.indexOf(e.tech) + 1; until(c, 'know', 20); }
    },
    move(c, m, lv) { if (lv < 3 || !within(c, 'know') || get(c, 'tech') !== TECHS.indexOf(m.tech) + 1) return; c.mem.tech = 0; answer(c, m, 'ink.burst'); },
  }),
  soul('heavymetal', 'Scrap Armor', 'modHurt', 'hull', 'any', (lv, x3) => T`You wear a ship too: ${at(lv, HULL)} plates at the start and 1 more at each Chain link. A Line hit of 4 or more knocks off a plate instead, and the plate flies back for ${n2(at(lv, [1, 1.3, 1.6]))} damage and ${at(lv, [14, 17, 20])} Guard damage.` + x3(t('On every BREAK, you pull one plate off the fish and put it on.')), {
    start(c, lv) { c.mem.n = at(lv, HULL); show(c, 'soul_hull', t('Plates|~armor'), c.mem.n!, 4, '#ff8a3c'); },
    modHurt(c, d) { if (blow(d.src) && d.amount >= 4 && get(c, 'n') > 0) { d.amount = 0; c.mem.n = get(c, 'n') - 1; c.mem.shed = get(c, 'shed') + 1; } },
    tick(c, _dt, lv) { if (!get(c, 'shed')) return; const k = get(c, 'shed'); c.mem.shed = 0; show(c, 'soul_hull', t('Plates|~armor'), get(c, 'n'), 4, '#ff8a3c'); crack(c, 'heavymetal', at(lv, [14, 17, 20]) * k); hit(c, 'heavymetal', at(lv, [1, 1.3, 1.6]) * k); c.fx('wood.shatter', 1.4); },
    break(c, lv) { if (lv < 3) return; c.mem.n = Math.min(4, get(c, 'n') + 1); show(c, 'soul_hull', t('Plates|~armor'), get(c, 'n'), 4, '#ff8a3c'); c.fx('wood.shield', 0.8); },
    chain(c) { c.mem.n = Math.min(4, get(c, 'n') + 1); show(c, 'soul_hull', t('Plates|~armor'), get(c, 'n'), 4, '#ff8a3c'); },
  }, { great: true }),
  soul('lighthouse', 'Searchlight', /* tl: 探照灯 */ 'move', 'truth', 'rig', (lv, x3) => T`Your boat gets its own lighthouse. Every ${at(lv, [15, 14, 13])} seconds the beam comes around for 3 seconds: ${n2(at(lv, [0.9, 1.3, 1.8]))} damage and 2 Marked. In the light, fakes can't hide and your timing is 25% wider.` + x3(t("A move caught in the beam is forgotten, and the fish swims 4 m toward the light. So that's how it got all those boats.")), {
    tick(c, dt, lv) {
      if (!live(c) || !every(c, 'w', dt, at(lv, [15, 14, 13]))) return; until(c, 'lit', 3); hit(c, 'lighthouse', at(lv, [0.9, 1.3, 1.8]), 'gadget'); c.status('mark', 2); c.prop('lantern', 3, undefined, lv, { follow: 'boat' }); c.fx('gold.beam', 1.8);
      c.buff('soul.lighthouse', t('Searchlight'), 3, { mods: { window: { mul: 1.25 } } }); if (lv >= 3) { c.pull(4); if (telling(c)) c.interrupt('cancel'); }
    },
    move(c, m, lv) { if (!within(c, 'lit')) return; m.fake = false; m.shown = m.tech; m.reveal = 0; if (lv >= 3 && c.interrupt('cancel')) { c.mem.lit = -1; c.fx('gold.shatter', 1); } },
  }, { great: true }),
]);
