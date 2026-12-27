// Drift：船也是武器。借风、抛锚、抢上风，把鱼的拖力原样还给它。
import type { FightCtx, Passive } from '../../sim/fight/api';
import { active, add, broken, cool, every, fighting, has, icd, isTech, lines, lvOf, moving, pack, passive, pct, plus, plv, res, spend, ultimate, v, windAlong, windPow } from './_kit';
import { clamp } from '../../core/math'; import { T, t } from '../../i18n';
const S = 'drift' as const;
const locked = (c: FightCtx) => c.buffStacks('cf.qi') > 0 || c.buffStacks('cf.wanli') > 0;

const core: Passive = {
  id: 'cf.core', name: 'Basics: Tailwind', school: S, max: 3, tags: ['core'],
  desc: (lv) => lines(t('{lean} the way the wind blows to build Tailwind, up to 100. Getting towed builds it faster.'), T`Every 10 Tailwind is +${pct(v(lv, [0.009, 0.0115, 0.014]))} damage. Dead calm still counts as a light breeze.`),
  bot: { wind: true },
  hooks: {
    tick(c, dt) {
      if (!fighting(c)) return;
      const a = windAlong(c), k = 1 + [0, 0.3, 0.55][plv(c, 'cf.zhangfan')]!;
      let g = a > 0.3 ? 5 * a * (0.7 + windPow(c) / 20) : 0;
      if (c.s.boat.towed) g += clamp(c.s.boat.speed, 0, 12) * 0.7;
      add(c, 'feng', locked(c) ? 40 * dt : g > 0 ? g * k * dt : -1.4 * dt);
      if (c.buffStacks('cf.mao')) {
        const f = c.s.fish, sp = Math.hypot(f.vx, f.vz); c.boat({ anchor: 1 });
        c.mem.a = (c.mem.a ?? 0) + (0.12 + 0.045 * clamp(sp, 0, 14)) * dt;
        if (c.mem.a >= 0.3) { c.damage(c.mem.a, 'cf.paomao', { tags: [S, 'skill'] }); c.mem.a = 0; }
      }
    },
    modDamage(c, d, lv) { d.inc += v(lv, [0.009, 0.0115, 0.014]) * res(c, 'feng') / 10; },
    modHurt(c, d) { if (d.src === 'miss' && c.buffStacks('cf.caochuan')) { d.amount *= 0.5; c.mem.jian = 1; } },
    counter(c) { if (c.buffStacks('cf.zhi')) { add(c, 'feng', 15); c.damage(0.6, 'cf.qiangshang', { tags: [S, 'skill'] }); cool(c, 'cf.qiangshang', 3); } },
    fail(c) { if (c.mem.jian) { c.mem.jian = 0; c.jin(10); c.damage(0.8, 'cf.jiefeng', { tags: [S, 'skill'] }); } },
  },
};

// ───── 主动 ─────
const jiefeng = active(S, 'cf.jiefeng', 'Borrow a Breeze', ['Hot Air', 'Free Hits'], 20, 8, ['wind', 'pull'],
  (lv) => plus(T`+${v(lv, [16, 22, 18, 18])} Tailwind, ${v(lv, [0.8, 1, 0.7, 0.8])} damage, and the boat glides ${+(3 * v(lv, [1, 1.3, 1.1, 1.1])).toFixed(1)} m closer over 3s.`,
    lv === 3 ? t('The wind is hot: 3 Heated, or 6 at 60 Tailwind and up.') : lv === 4 ? t('For 6s misses hurt half as much, give +10 {hype} and bounce back for 0.8 damage.') : ''),
  (c, lv) => { add(c, 'feng', v(lv, [16, 22, 18, 18])); c.damage(v(lv, [0.8, 1, 0.7, 0.8]), 'cf.jiefeng', { tags: [S, 'skill'] }); for (let i = 1; i <= 3; i++) c.after(i, (k) => { k.pull(v(lv, [1, 1.3, 1.1, 1.1])); }); c.boat({ thrust: 1 }); if (lv === 3) c.status('burn', res(c, 'feng') >= 60 ? 6 : 3); if (lv === 4) c.buff('cf.caochuan', t('Free Hits'), 6); c.fx('wind.trail', 1); },
  (c) => (broken(c) ? 0.3 : lvOf(c, 'cf.jiefeng') === 4 && has(moving(c), 'heavy') ? 0.9 : 0.58), { fx: 'wind.trail' });

const paomao = active(S, 'cf.paomao', 'Drop Anchor', ['Whoa There', 'Drag Your Feet'], 35, 14, ['anchor', 'control', 'damage'],
  (lv) => plus(T`For ${v(lv, [5, 6, 5, 9])}s the boat won't budge. The faster the fish swims, the more it hurts itself.`,
    lv === 3 ? t('Drop it mid-run and that counts as a GOOD answer. 6 {guard} damage.') : lv === 4 ? t('The anchor drags along the bottom: 1 Tangled every 3s.') : T`${v(lv, [4, 6])} {guard} damage.`),
  (c, lv) => {
    const d = v(lv, [5, 6, 5, 9]); c.buff('cf.mao', t('Drop Anchor'), d); c.prop('anchor', d, { x: c.s.boat.x, y: -3, z: c.s.boat.z }, 1, { follow: 'boat', every: 3, pulse: (k) => { if (lv === 4) k.status('snare', 1); } });
    const m = moving(c); if (lv === 3) { if (m && !m.grade && (isTech(m, 'give', 'steer') || m.def.anim === 'dash')) c.interrupt('counter', 'good'); c.posture(6, 'cf.paomao'); } else if (lv < 3) c.posture(v(lv, [4, 6]), 'cf.paomao');
    c.damage(0.5, 'cf.paomao', { tags: [S, 'skill'] }); c.fx('iron.chain', 1);
  },
  (c) => { const m = moving(c); return broken(c) || c.buffStacks('cf.mao') ? 0 : isTech(m, 'give', 'steer') ? 0.95 : m ? 0.55 : 0.3; }, { fx: 'iron.chain' });

const qiangshang = active(S, 'cf.qiangshang', 'Good Side', ['Zigzag', 'Lucky Flag'], 20, 9, ['wind', 'stance'],
  (lv) => plus(T`Steer to the windy side: ${pct(v(lv, [0.15, 0.2, 0.15, 0.1]))} wider timing for ${v(lv, [5, 6, 5, 9])}s, +${v(lv, [16, 22, 16, 14])} Tailwind, 0.6 damage.`,
    lv === 3 ? t('Every answer meanwhile: +15 Tailwind, 0.6 damage, ready 3s sooner.') : lv === 4 ? t('Meanwhile Tailwind builds by itself, whichever way you {lean}.') : ''),
  (c, lv) => { const d = v(lv, [5, 6, 5, 9]); c.buff(lv === 4 ? 'cf.qi' : lv === 3 ? 'cf.zhi' : 'cf.shang', lv === 4 ? t('Lucky Flag') : lv === 3 ? t('Zigzag') : t('Good Side'), d, { mods: { window: { mul: 1 + v(lv, [0.15, 0.2, 0.15, 0.1]) }, control: { mul: 1.2 } } }); add(c, 'feng', v(lv, [16, 22, 16, 14])); c.damage(0.6, 'cf.qiangshang', { tags: [S, 'skill'] }); c.boat({ turn: 1, thrust: 0.6 }); c.fx('wind.ring', 0.8); },
  (c) => (broken(c) || c.buffStacks('cf.qi') ? 0 : moving(c)?.phase === 'tell' ? 0.75 : res(c, 'feng') < 40 ? 0.6 : 0.3), { fx: 'wind.ring' });

const O = { k: [0.027, 0.033, 0.025, 0.03], b: [1.1, 1.4, 1.2, 1.1] };
const pobang = active(S, 'cf.pobang', 'Full Send', ['Bumper Boat', 'Slingshot'], 35, 14, ['wind', 'damage', 'pull'],
  (lv) => plus(T`Spend all your Tailwind: ${v(lv, O.b)} damage, +${+(v(lv, O.k) * 10).toFixed(2)} per 10 Tailwind, and ${lv === 1 ? 4 : 6} m closer.`,
    lv === 3 ? t('Within 12 m the boat bonks it: 12 {guard} damage.') : lv === 4 ? t('While it tows you: ×1.5 power, and you keep 40% of the Tailwind.') : ''),
  (c, lv) => {
    const tow = c.s.boat.towed || has(moving(c), 'tow') || c.s.line.reelSpeed < -3, n = spend(c, 'feng'), close = c.s.line.dist <= 12;
    c.damage((v(lv, O.b) + n * v(lv, O.k)) * (lv === 4 && tow ? 1.5 : 1), 'cf.pobang', { tags: [S, 'skill'], crit: 'roll' }); c.pull(lv === 1 ? 4 : 6); c.boat({ thrust: 2 });
    if (lv === 3 && close && !broken(c)) { c.posture(12, 'cf.pobang'); c.fx('wood.burst', 1.2); }
    if (lv === 4 && tow) add(c, 'feng', n * 0.4); c.fx('wind.beam', 0.6 + n / 80);
  },
  (c) => { const f = res(c, 'feng'), l = lvOf(c, 'cf.pobang'); return f < 25 ? 0 : clamp((broken(c) ? 0.5 : 0.05) + f / 130 + (l === 4 && c.s.boat.towed ? 0.3 : 0) + (l === 3 && c.s.line.dist <= 12 ? 0.2 : 0)); }, { fx: 'wind.beam' });

const updraft = active(S, 'cf.updraft', 'Elevator', ['Big Air', 'Pet Tornado'], 50, 22, ['wind', 'damage', 'control'],
  (lv) => (lv === 4 ? t('A small tornado sits on it for 9s: 0.42 damage and +4 Tailwind a second. No diving allowed.')
    : plus(T`A waterspout lifts it up: ${v(lv, [3.4, 4.2, 2.6])} damage, ${lv === 1 ? 5 : 7} {guard} damage. A dive is cancelled.`, lv === 3 && t('It has to jump. For 5s: 40% wider timing, +35% {guard} damage.'))),
  (c, lv) => {
    if (has(moving(c), 'deep')) c.interrupt('cancel');
    if (lv === 4) { c.buff('cf.yangjiao', t('Pet Tornado'), 9); for (let i = 1; i <= 9; i++) c.after(i, (k) => { k.damage(0.42, 'cf.updraft', { tags: [S, 'skill'] }); add(k, 'feng', 4); if (moving(k)?.phase === 'tell' && has(moving(k), 'deep')) k.interrupt('cancel'); if (i % 3 === 1) k.fx('wind.field', 1); }); return; }
    c.damage(v(lv, [3.4, 4.2, 2.6]), 'cf.updraft', { tags: [S, 'skill'], crit: 'roll' }); if (!broken(c)) c.posture(lv === 1 ? 5 : 7, 'cf.updraft');
    if (lv === 3) { c.buff('cf.jiuwan', t('Big Air'), 5, { mods: { window: { mul: 1.4 }, posture: { mul: 1.35 } } }); if (!moving(c) && !broken(c)) c.provoke('leap'); }
    c.fx('wind.field', 1.8);
  },
  (c) => { const l = lvOf(c, 'cf.updraft'); return has(moving(c), 'deep') && !broken(c) ? 0.9 : l === 3 ? (moving(c) ? 0 : broken(c) ? 0.6 : 0.7) : broken(c) ? 0.9 : 0.42; }, { fx: 'wind.field' });

const wanli = ultimate(S, 'cf.wanli', 'Wind Machine', 80, 45, ['wind', 'pull'],
  (lv) => T`${v(lv, [8, 10])}s of big wind: Tailwind stays full, 15% wider timing. Each second: ${v(lv, [0.55, 0.65])} damage and 1 m closer.`,
  (c, lv) => { const d = v(lv, [8, 10]); c.buff('cf.wanli', t('Wind Machine'), d, { mods: { window: { mul: 1.15 } } }); add(c, 'feng', 100); for (let i = 1; i <= d; i++) c.after(i, (k) => { k.damage(v(lv, [0.55, 0.65]), 'cf.wanli', { tags: [S, 'ult'] }); k.pull(1); }); c.boat({ thrust: 2 }); c.time(0.5, 0.5); c.fx('wind.field', 2.5); },
  (c) => (broken(c) ? 0.9 : 0.55), 'wind.field');

// ───── 被动 ─────
const passives: Passive[] = [
  passive(S, 'cf.yichuan', 'Hands on the Wheel', (lv) => plus(t('Side runs, snags, rolls, charges: aim the bow at it and that counts.'), lv > 1 && t('Wider timing, +12 Tailwind, 3 {guard} damage.')), {
    tags: ['alt'], bot: { wind: true },
    hooks: {
      move(_c, m, lv) { if (isTech(m, 'oppose', 'arc', 'chase', 'unwind') && !has(m, 'fake')) { (m.alts ??= []).push('steer'); if (lv > 1) m.ease = Math.max(m.ease ?? 1, 1.2); } },
      judge(c, e, lv) { if (lv > 1 && e.via === 'steer' && e.grade !== 'miss') { add(c, 'feng', 12); c.posture(3, 'cf.yichuan'); } },
    },
  }),
  passive(S, 'cf.zhangfan', 'Bigger Sail', (lv) => T`Tailwind builds ${pct(v(lv, [0.3, 0.55]))} faster. You start every fight with ${v(lv, [20, 40])}.`, { hooks: { start(c, lv) { add(c, 'feng', v(lv, [20, 40])); } } }),
  passive(S, 'cf.wenduo', 'Sea Legs', (lv) => plus(T`Boat ${pct(v(lv, [0.2, 0.4]))} steadier, line ${pct(v(lv, [0.04, 0.07]))} stronger, rod ${pct(v(lv, [0.08, 0.15]))} springier.`, T`Rocks hurt half, misses ${pct(v(lv, [0.18, 0.3]))} less.`), {
    mods: (lv) => ({ tow: { mul: 1 + v(lv, [0.2, 0.4]) }, strength: { mul: 1 + v(lv, [0.04, 0.07]) }, elastic: { mul: 1 + v(lv, [0.08, 0.15]) } }), hooks: { modHurt(_c, d, lv) { if (d.src === 'crash') d.amount *= 0.5; else if (d.src === 'miss') d.amount *= 1 - v(lv, [0.18, 0.3]); } },
  }),
  passive(S, 'cf.zuofeng', 'Window Seat', (lv) => T`At 50 Tailwind or more: +${pct(v(lv, [0.05, 0.09]))} damage and ${pct(v(lv, [0.06, 0.12]))} faster {reel}.`, {
    hooks: { modDamage(c, d, lv) { if (res(c, 'feng') >= 50) d.inc += v(lv, [0.05, 0.09]); }, tick(c, _d, lv) { if (res(c, 'feng') >= 50 && icd(c, 'b', 0.9)) c.buff('cf.zuofeng', t('Window Seat'), 1.2, { mods: { reel: { mul: 1 + v(lv, [0.06, 0.12]) } } }); } },
  }),
  passive(S, 'cf.shunshou', 'Hitchhiker', (lv) => T`While it tows you: +${v(lv, [1.5, 2.6])} {hype} and +${v(lv, [0.8, 1.4])} {line} a second. Even a small tug gives you 40% of that.`, {
    hooks: { tick(c, dt, lv) { if (c.s.phase !== 'fight') return; const k = c.s.boat.towed ? 1 : c.s.boat.speed > 0.6 || c.s.line.reelSpeed < -1.5 ? 0.4 : 0; if (k && every(c, 't', dt, 1)) { c.jin(v(lv, [1.5, 2.6]) * k); c.heal(v(lv, [0.8, 1.4]) * k); } } },
  }),
  passive(S, 'cf.jiezhuang', 'Fender Bender', (lv) => plus(T`Any bump with a boat or a rock costs the fish ${v(lv, [9, 15])} {guard} and ${v(lv, [0.6, 1])} damage.`, t('Give, Chase and Steer answers do half that.')), {
    hooks: { crash(c, _e, lv) { if (icd(c, 'c', 1.5)) { c.posture(v(lv, [9, 15]), 'cf.jiezhuang'); c.damage(v(lv, [0.6, 1]), 'cf.jiezhuang', { tags: [S] }); c.fx('wood.burst', 1); } }, counter(c, e, lv) { if (e.tech === 'chase' || e.tech === 'give' || e.tech === 'steer') { c.posture(v(lv, [9, 15]) * 0.5, 'cf.jiezhuang'); c.damage(v(lv, [0.6, 1]) * 0.5, 'cf.jiezhuang', { tags: [S] }); } } },
  }),
  passive(S, 'cf.fengtou', 'Wind in Your Hair', (lv) => T`Answer while you {lean} with the wind: ${v(lv, [0.25, 0.42])} damage, ${v(lv, [2, 3.5])} {guard} damage. Half if you don't.`, {
    hooks: { counter(c, _e, lv) { const k = windAlong(c) > 0.3 ? 1 : 0.5; c.damage(v(lv, [0.25, 0.42]) * k, 'cf.fengtou', { tags: [S] }); c.posture(v(lv, [2, 3.5]) * k, 'cf.fengtou'); } },
  }),
  passive(S, 'cf.liezi', 'Liftoff', (lv) => T`At 100 Tailwind, every 14s: ${v(lv, [6, 9])}s of +25% skill reload, +20% {hype} and +${pct(v(lv, [0.06, 0.1]))} damage. Costs nothing.`, {
    hooks: { tick(c, _d, lv) { if (res(c, 'feng') >= 99.5 && fighting(c) && icd(c, 'l', 14)) { c.buff('cf.liezi', t('Liftoff'), v(lv, [6, 9]), { mods: { cdr: { mul: 1.25 }, jinGain: { mul: 1.2 }, power: { mul: 1 + v(lv, [0.06, 0.1]) } } }); c.fx('wind.ring', 1.2); } } },
  }),
  passive(S, 'cf.qingping', 'Smooth Sailing', (lv) => T`Every 5s without a miss: +${pct(v(lv, [0.016, 0.027]))} damage, up to 7 times. A miss takes 3 away.`, {
    hooks: {
      tick(c, dt, lv) { if (c.s.phase === 'fight' && every(c, 'q', dt, 5)) c.buff('cf.qingping', t('Smooth Sailing'), 9999, { mods: { power: { mul: 1 + v(lv, [0.016, 0.027]) } }, max: 7 }); },
      fail(c, _e, lv) { const n = c.buffStacks('cf.qingping'); c.mem.q = 0; c.unbuff('cf.qingping'); if (n > 3) c.buff('cf.qingping', t('Smooth Sailing'), 9999, { mods: { power: { mul: 1 + v(lv, [0.016, 0.027]) } }, stacks: n - 3, max: 7 }); },
    },
  }),
];

const heart = passive(S, 'cf.heart', 'Tug of Water', () => t('Any change in distance hurts it: 0.07 damage per meter, up to 12 m a second. Closer or farther, both count.'), {
  tags: ['heart'], max: 1, bot: { wind: true, tension: [0.42, 0.8] },
  hooks: { tick(c, dt) { const d = c.s.line.dist, sp = c.mem.d === undefined ? 0 : clamp(Math.abs(d - c.mem.d) / Math.max(1e-3, dt), 0, 12); c.mem.d = d; if (!fighting(c)) return; c.mem.s = (c.mem.s ?? 0) + sp * 0.07 * dt; if (c.mem.s >= 0.25) { c.damage(c.mem.s, 'cf.heart', { tags: [S, 'heart'] }); c.mem.s = 0; } } },
});

export const DRIFT = pack(S, {
  name: t('Drift|~style'), motto: "Let it pull. We needed a tow anyway.", color: '#7fb5a5', ink: '#1c3a35',
  desc: '{lean} with the wind for Tailwind. Getting dragged? Even better. Drop the anchor and let it tire itself out.',
  like: ['give', 'steer', 'chase'], hate: ['pluck', 'pump', 'still'],
  fear: "Homebodies. If it hides in a hole or sits on the bottom, there's no wind down there.",
  routes: [
    { name: 'Joyride', text: 'For big fish that run. Hitchhiker fills your {hype}, Slingshot uses its own speed against it.', core: ['cf.shunshou', 'cf.pobang', 'cf.jiezhuang', 'cf.heart'] },
    { name: 'Wide Open', text: 'Bigger Sail and Lucky Flag keep Tailwind at 100, so Liftoff and Window Seat never switch off.', core: ['cf.zhangfan', 'cf.qiangshang', 'cf.liezi', 'cf.qingping'] },
    { name: 'Parked', text: 'Drag Your Feet plus Pet Tornado and it spins in one spot. Tries to run? Whoa There.', core: ['cf.paomao', 'cf.updraft', 'cf.wenduo'] },
  ],
}, core, [jiefeng, paomao, qiangshang, pobang, updraft], passives, heart, wanli);
