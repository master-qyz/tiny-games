// Flow：以退为进。放线积 Tide，收线时一浪一浪涌回去；让着它，它自己累垮。
import type { FightCtx, Passive } from '../../sim/fight/api';
import { active, add, broken, cool, every, fighting, has, icd, inRed, isTech, lvOf, moving, pack, passive, pct, plus, plv, res, spend, telling, ultimate, v } from './_kit';
import { clamp } from '../../core/math'; import { T, t } from '../../i18n';
const S = 'flow' as const;
export const giving = (c: FightCtx) => c.s.line.reelSpeed < -0.2;
export const TIDE = { per: 10, dmg: 0.28, pull: 0.45 };

/** 海纳百川存下的弦伤放在入门被动里，由它到点结算 */
const settle = (c: FightCtx) => {
  if (c.buffStacks('ls.haina')) { c.mem.on = lvOf(c, 'ls.haina') || 2; return; }
  if (!c.mem.on) return;
  const n = c.mem.na ?? 0, l = c.mem.on; c.mem.na = 0; c.mem.on = 0;
  add(c, 'chao', n * 1.5);
  if (l === 3) { c.damage(Math.min(6, 1 + n * 0.1), 'ls.haina', { tags: [S, 'skill'] }); c.pull(4); c.fx('water.burst', 1.4); }
  if (l === 4) c.heal(Math.min(18, 4 + n * 0.35), true);
};
const core: Passive = {
  id: 'ls.core', name: 'Basics: Tide', school: S, max: 3, tags: ['core'],
  desc: (lv) => T`Every meter you {give} adds ${v(lv, [1.5, 1.8, 2.1])} Tide, up to 100. {reel} sends it back: ${TIDE.dmg} damage and ${TIDE.pull} m closer per ${TIDE.per}.`,
  bot: { give: 0.2 },
  hooks: {
    tick(c, dt, lv) {
      if (!fighting(c)) return;
      const rs = c.s.line.reelSpeed;
      if (giving(c)) { add(c, 'chao', -rs * dt * v(lv, [1.5, 1.8, 2.1]) * (1 + [0, 0.3, 0.55][plv(c, 'ls.xuchao')]!) * (plv(c, 'ls.heart') ? 1.4 : 1)); c.mem.g = (c.mem.g ?? 0) + dt; }
      else c.mem.g = 0;
      const flood = c.buffStacks('ls.tianshang') > 0;
      if (flood) add(c, 'chao', 60 * dt);
      const h = res(c, 'chao');
      if ((c.input.reel || flood) && h > 0 && c.s.line.zone !== 'slack') {
        const k = flood ? 0 : spend(c, 'chao', Math.min(h, (c.buffStacks('ls.huitou') ? 26 : 13) * dt));
        c.mem.f = (c.mem.f ?? 0) + (flood ? 40 * dt : k);
      }
      if ((c.mem.f ?? 0) >= TIDE.per) { c.mem.f = c.mem.f! - TIDE.per; c.damage(TIDE.dmg, 'ls.core', { tags: [S, 'tide'] }); c.pull(TIDE.pull); }
      if (c.buffStacks('ls.congzhi') && giving(c)) c.pull(2.2 * dt);
      settle(c);
    },
    // 中坻：水托着它，再想往深处扎先吃架势伤
    move(c, m) { if (c.buffStacks('ls.zhongchi') && has(m, 'deep')) c.posture(6, 'ls.suhui'); },
    modHurt(c, d) {
      if (c.buffStacks('ls.haina') && d.src !== 'cost' && d.src !== 'debt') { const k = d.amount * 0.7; d.amount -= k; c.mem.na = (c.mem.na ?? 0) + k; }
    },
  },
};
// ───── 主动 ─────
const yinchao = active(S, 'ls.yinchao', 'High Tide', ['Full Moon', 'Low Tide'], 20, 8, ['tide'],
  (lv) => [T`+${v(lv, [30, 42])} Tide out of nowhere, and 2 Winded.`, T`+${v(lv, [30, 42])} Tide out of nowhere, and 2 Winded.`, t('+75 Tide at once and 2 Winded, but it leaks 6 a second. Use it now.'), t('Let the fish swim 8 m out for 56 Tide and 3 Winded. Best friends with a long line.')][lv - 1]!,
  (c, lv) => {
    add(c, 'chao', v(lv, [30, 42, 75, 56])); c.status('weak', lv === 4 ? 3 : 2);
    if (lv === 3) for (let i = 1; i <= 6; i++) c.after(i, (k) => { spend(k, 'chao', 6); });
    if (lv === 4) c.pull(-8);
    c.fx('water.ring', 0.8);
  },
  (c) => { const l = lvOf(c, 'ls.yinchao'), h = res(c, 'chao'); return h > (l === 3 ? 35 : 60) || (l === 4 && (broken(c) || c.s.line.out > c.s.line.max * 0.8)) ? 0 : l === 3 && broken(c) ? 0.9 : 0.6; }, { fx: 'water.ring' });

const X = { k: [0.031, 0.038, 0.013, 0.036], pull: [0.05, 0.06, 0.02, 0.05] };
const chaoxin = active(S, 'ls.chaoxin', 'Wipeout', ['Three-Wave Set', 'Nice Swell'], 35, 14, ['tide', 'damage', 'pull'],
  (lv) => (lv === 3 ? T`Spends all Tide as 3 waves, each bigger than the last: ${X.k[2]! * 10} damage per 10 Tide and 3 {guard} damage.`
    : lv === 4 ? T`Spends half your Tide: ${X.k[3]! * 10} damage per 10 Tide. Ready again 7s sooner.`
      : T`Spends all your Tide in one wave. Per 10 Tide: ${+(v(lv, X.k) * 10).toFixed(2)} damage and ${+(v(lv, X.pull) * 10).toFixed(2)} m closer.`),
  (c, lv) => {
    const h = res(c, 'chao'); if (h < 12) return false;
    const n = spend(c, 'chao', lv === 4 ? h / 2 : h), hit = (k: FightCtx, m: number) => { k.damage(0.4 + n * v(lv, X.k) * m, 'ls.chaoxin', { tags: [S, 'skill', 'tide'], crit: 'roll' }); k.pull(n * v(lv, X.pull)); k.fx('water.burst', 0.5 + n / 80); };
    if (lv === 3) for (let i = 0; i < 3; i++) c.after(i, (k) => { hit(k, 1 + 0.2 * i); k.posture(3, 'ls.chaoxin'); }); else hit(c, 1);
    if (lv === 4) cool(c, 'ls.chaoxin', 7);
  },
  (c) => { const h = res(c, 'chao'), l = lvOf(c, 'ls.chaoxin'); return h < 20 ? 0 : clamp((broken(c) ? 0.45 : 0.05) + h / (l === 4 ? 70 : 105)); }, { fx: 'water.burst' });

const suhui = active(S, 'ls.suhui', 'Undertow', ['Moonwalk', 'Pool Floatie'], 20, 9, ['pull', 'control'],
  (lv) => plus(T`For ${v(lv, [4, 5, 6, 5])}s the water drags it back 1.1 m a second: 0.25 damage and 1 Winded each time.`,
    lv === 3 ? t('Meanwhile, {give} brings it closer too.') : lv === 4 ? t('It floats: a dive is cancelled now, and for 6s new ones cost it 6 {guard}.') : ''),
  (c, lv) => {
    for (let i = 1; i <= v(lv, [4, 5, 6, 5]); i++) c.after(i, (k) => { k.pull(1.1); k.damage(0.25, 'ls.suhui', { tags: [S, 'skill', 'tide'] }); k.status('weak', 1); });
    if (lv === 3) c.buff('ls.congzhi', t('Moonwalk'), 6);
    if (lv === 4) { c.buff('ls.zhongchi', t('Pool Floatie'), 6); if (has(moving(c), 'deep')) c.interrupt('cancel'); }
    c.fx('water.field', 1);
  },
  (c) => (broken(c) ? 0.1 : has(moving(c), 'deep') && lvOf(c, 'ls.suhui') === 4 ? 0.95 : c.s.line.dist > 10 ? 0.62 : 0.52), { fx: 'water.field' });

const choudao = active(S, 'ls.choudao', 'Let It Slide', ['Smooth Move', 'Deep Reset'], 35, 14, ['control', 'tide'],
  (lv) => (lv === 4 ? t('Any time: shake off everything bad, +8 {line}, 20 less Slip, 3 Tangled.')
    : plus(T`Use it during a move: the move is cancelled and turns into ${v(lv, [30, 40, 22])} Tide.`, lv === 3 && t('It counts as a GOOD answer.'))),
  (c, lv) => {
    if (lv === 4) { for (const b of [...c.s.buffs]) if (b.bad) c.unbuff(b.id); c.heal(8); c.unhook(-20); c.status('snare', 3); c.fx('water.shield', 1); return; }
    const m = moving(c); if (!m || m.grade) return false;
    if (!c.interrupt(lv === 3 ? 'counter' : 'cancel', 'good')) return false;
    add(c, 'chao', v(lv, [30, 40, 22])); c.fx('water.beam', 1);
  },
  (c) => { const m = moving(c), l = lvOf(c, 'ls.choudao'); if (broken(c)) return 0; if (l === 4) return c.s.line.hook > 55 || c.s.line.hp < c.s.line.hpMax * 0.6 || c.s.buffs.some((b) => b.bad) ? 0.8 : 0; return !m || m.grade ? 0 : has(m, 'heavy', 'air', 'tow') ? 0.9 : m.phase === 'act' && m.t > m.dur * 0.6 && m.progress < 0.4 ? 0.85 : 0.35; }, { fx: 'water.beam' });

const haina = active(S, 'ls.haina', 'Big Sponge', ['Splashback', 'Soak It Up'], 50, 22, ['guard', 'tide'],
  (lv) => plus(T`${v(lv, [5, 7, 7, 7])}s: 70% of the damage to your {line} turns into Tide instead. Right away: +${v(lv, [25, 32, 25, 25])} Tide, 1.4 damage.`,
    lv === 3 ? t('At the end it all splashes back: up to 6 damage and 4 m closer.') : lv === 4 ? t('At the end: +4 {line}, plus 35% of what it soaked up, 18 at most.') : ''),
  (c, lv) => { c.buff('ls.haina', t('Big Sponge'), v(lv, [5, 7, 7, 7])); add(c, 'chao', v(lv, [25, 32, 25, 25])); c.damage(1.4, 'ls.haina', { tags: [S, 'skill'] }); c.fx('water.shield', 1.3); },
  (c) => { const m = moving(c); return broken(c) ? 0.05 : has(m, 'heavy') ? 0.9 : c.s.line.hp < c.s.line.hpMax * 0.5 ? 0.75 : m ? 0.5 : 0.2; }, { fx: 'water.shield' });

const tianshang = ultimate(S, 'ls.tianshang', 'Floodgates', 80, 45, ['tide', 'pull'],
  (lv) => T`${v(lv, [7, 9])}s: Tide keeps rising and crashes in even if you don't {reel}. 5 Winded, 0.32 damage a second, 30% faster {reel}.`,
  (c, lv) => { const d = v(lv, [7, 9]); c.buff('ls.tianshang', t('Floodgates'), d, { mods: { reel: { mul: 1.3 } } }); add(c, 'chao', 40); c.status('weak', 5); for (let i = 1; i <= d; i++) c.after(i, (k) => { k.damage(0.32, 'ls.tianshang', { tags: [S, 'ult', 'tide'] }); if (i % 3 === 0) k.status('weak', 3); }); c.time(0.5, 0.5); c.fx('water.rain', 2); },
  (c) => (broken(c) ? 0.9 : 0.5), 'water.rain');

// ───── 被动 ─────
const passives: Passive[] = [
  passive(S, 'ls.yirang', 'After You', (lv) => plus(T`Side run, dive or snag: ease off, then {give} as it goes and it counts. ${v(lv, [0.6, 0.9])} damage.`, lv > 1 && t('+14 Tide, +4 {hype}.')), {
    tags: ['alt'], bot: { give: 0.4 },
    hooks: {
      // 让，是看见它来了才让：前兆里收过手，发动时再放才算
      tick(c) { const m = telling(c); if (m && !giving(c) && isTech(m, 'oppose', 'hoist', 'breath', 'arc', 'pump') && !has(m, 'fake') && !m.alts?.includes('give')) (m.alts ??= []).push('give'); },
      judge(c, e, lv) { if (e.via !== 'give' || e.grade === 'miss' || e.m.tech === 'give') return; c.damage(v(lv, [0.6, 0.9]), 'ls.yirang', { tags: [S] }); if (lv > 1) { add(c, 'chao', 14); c.jin(4); } },
    },
  }),
  passive(S, 'ls.xuchao', 'Rain Barrel', (lv) => T`{give} makes ${pct(v(lv, [0.3, 0.55]))} more Tide. You start every fight with ${v(lv, [20, 40])}.`, { hooks: { start(c, lv) { add(c, 'chao', v(lv, [20, 40])); } } }),
  passive(S, 'ls.shuidi', 'Drip Drip Drip', (lv) => T`Every 3s out of the Red is one drip: +${pct(v(lv, [0.02, 0.035]))} damage, up to 8 drips. Touch the Red and you lose 3.`, {
    hooks: {
      tick(c, dt, lv) { if (c.s.phase !== 'fight' || inRed(c) || c.s.line.zone === 'slack') return; if (every(c, 'd', dt, 3)) c.buff('ls.shuidi', t('Drip Drip Drip'), 999, { mods: { power: { mul: 1 + v(lv, [0.02, 0.035]) } }, max: 8 }); },
      zone(c, e, lv) { if (e.to !== 'red' || !icd(c, 'z', 1.5)) return; const n = c.buffStacks('ls.shuidi'); if (n) { c.unbuff('ls.shuidi'); if (n > 3) c.buff('ls.shuidi', t('Drip Drip Drip'), 999, { mods: { power: { mul: 1 + v(lv, [0.02, 0.035]) } }, stacks: n - 3, max: 8 }); } },
    },
  }),
  passive(S, 'ls.rou', 'Soft Hands', (lv) => T`A line on Easy still does ${v(lv, [0.22, 0.38])} damage a second and gives you ${v(lv, [0.8, 1.5])} {hype}.`, {
    bot: { tension: [0.3, 0.62] },
    hooks: { tick(c, dt, lv) { if (c.s.phase === 'fight' && c.s.line.zone === 'loose' && every(c, 'r', dt, 0.5)) { c.damage(v(lv, [0.22, 0.38]) / 2, 'ls.rou', { tags: [S] }); c.jin(v(lv, [0.8, 1.5]) / 2); } } },
  }),
  passive(S, 'ls.yiyi', 'Tire Yourself Out', (lv) => T`{give} for a full second. After that, every 0.8s more is 1 Winded for it and +${v(lv, [1.5, 3])} {hype} for you.`, {
    hooks: { tick(c, dt, lv) { if (!giving(c)) { c.mem.g = 0; return; } c.mem.g = (c.mem.g ?? 0) + dt; if (c.mem.g > 1 && every(c, 'e', dt, 0.8)) { c.status('weak', 1); c.jin(v(lv, [1.5, 3])); } } },
  }),
  passive(S, 'ls.huitou', 'Bounce Back', (lv) => T`After a Give or any PERFECT: 4s of ${pct(v(lv, [0.22, 0.4]))} faster {reel}, Tide lands twice as fast, +${v(lv, [5, 9])} Tide.`, {
    hooks: { counter(c, e, lv) { if (e.tech === 'give' || e.grade === 'perfect') { c.buff('ls.huitou', t('Bounce Back'), 4, { mods: { reel: { mul: 1 + v(lv, [0.22, 0.4]) } } }); add(c, 'chao', v(lv, [5, 9])); } } },
  }),
  passive(S, 'ls.runwu', 'Slow Soak', (lv) => T`With 30 Tide or more: +${v(lv, [0.35, 0.6])} {line} and ${v(lv, [1, 2])} less Slip every second.`, {
    hooks: { tick(c, dt, lv) { if (c.s.phase === 'fight' && res(c, 'chao') >= 30 && every(c, 'h', dt, 1)) { c.heal(v(lv, [0.35, 0.6])); c.unhook(-v(lv, [1, 2])); } } },
  }),
  passive(S, 'ls.yuanliu', 'Long Way Round', (lv) => T`+${v(lv, [20, 40])} m of line. Past 10 m, every 8 m between you is +${pct(v(lv, [0.035, 0.06]))} damage, up to 8 times.`, {
    mods: (lv) => ({ lineLen: { add: v(lv, [20, 40]) } }),
    hooks: { modDamage(c, d, lv) { d.inc += v(lv, [0.035, 0.06]) * clamp((c.s.line.dist - 10) / 8, 0, 8); } },
  }),
  passive(S, 'ls.houlang', 'Second Wave', (lv) => T`2s after a Tide skill, ${v(lv, [12, 22])} Tide rolls back in with one more little wave: ${v(lv, [0.35, 0.65])} damage.`, {
    hooks: { skill(c, e, lv) { if (e.tags.includes('tide') && e.tags.includes(S)) c.after(2, (k) => { add(k, 'chao', v(lv, [12, 22])); k.damage(v(lv, [0.35, 0.65]), 'ls.houlang', { tags: [S, 'tide'] }); k.fx('water.trail', 0.5); }); } },
  }),
];
const heart = passive(S, 'ls.heart', 'Go With It', () => t('{give} is an attack now: 1.1 damage a second unless the line is slack. It also makes 40% more Tide.'), {
  tags: ['heart'], max: 1, bot: { give: 0.55, tension: [0.3, 0.66] },
  hooks: { tick(c, dt) { if (fighting(c) && giving(c) && c.s.line.zone !== 'slack' && every(c, 'g', dt, 0.5)) c.damage(0.55, 'ls.heart', { tags: [S, 'tide'] }); } },
});

export const FLOW = pack(S, {
  name: t('Flow|~style'), motto: "Let it run. It's only running out of breath.", color: '#3f9fb5', ink: '#123c47',
  desc: '{give} to build Tide, {reel} to send it crashing back. The harder the fish runs, the bigger your wave.',
  like: ['give', 'oppose'], hate: ['pluck', 'pump', 'chase'],
  fear: "Fish that charge you or hug the bottom: no running, no Tide. Small fry are in the boat before the wave gets going.",
  routes: [
    { name: 'The Long Line', text: 'Low Tide sends the fish 50 m out. Long Way Round loves that. Go With It wears it down while you watch.', core: ['ls.yinchao', 'ls.yuanliu', 'ls.yiyi', 'ls.heart'] },
    { name: 'Surf Report', text: 'Full Moon in, Wipeout out. Second Wave tops you up. Save the Three-Wave Set for a BREAK.', core: ['ls.yinchao', 'ls.chaoxin', 'ls.houlang', 'ls.huitou'] },
    { name: 'Hit Me Again', text: 'Open Big Sponge right before the heavy moves. Every hit you take comes back as Tide.', core: ['ls.haina', 'ls.runwu', 'ls.choudao'] },
  ],
}, core, [yinchao, chaoxin, suhui, choudao, haina], passives, heart, tianshang);
