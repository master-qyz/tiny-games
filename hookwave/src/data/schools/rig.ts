// Rig：机关。桶、吸盘炮、汽笛浮标、自动轮、水听器，按场次数用，不耗 Hype。
import { clamp } from '../../core/math'; import { P, T, t } from '../../i18n';
import type { ActiveSkill, FightCtx, Passive } from '../../sim/fight/api';
import { active, add, broken, every, fighting, has, hpf, icd, inRed, isTech, lines, lvOf, moving, pack, passive, pct, plus, plv, res, rested, spend, stamLeft, ultimate, v } from './_kit';
const S = 'rig' as const;
const KINDS = ['buoy', 'cannon', 'mine', 'autoreel', 'sonar'];
export const gadgetsOn = (c: FightCtx) => c.s.props.filter((p) => KINDS.includes(p.kind));
/** 机关威力：装备与被动的 gadget，加上战斗内的临时加成 */
const reach = (c: FightCtx) => 1.3 - 0.8 * clamp((c.s.line.dist - 6) / 10);
const G = (c: FightCtx) => c.stats.gadget * reach(c) * (broken(c) ? 1 + [0, 0.15, 0.28][plv(c, 'tg.chazhen')]! : 1);
const hit = (c: FightCtx, d: number, pos: number, src: string, tags: string[] = []) => { c.damage(d * G(c), src, { tags: [S, 'gadget', 'skill', ...tags], crit: 'roll' }); if (pos && !broken(c)) c.posture(pos * Math.sqrt(G(c)), src); };
const gad = (id: string, name: string, forms: [string, string], charges: number, cd: number, tags: string[], text: (lv: number) => string, cast: ActiveSkill['cast'], ai: ActiveSkill['ai'], auto: (c: FightCtx) => boolean, fx: string) =>
  active(S, id, name, forms, 0, cd, ['gadget', ...tags], text, (c, lv) => (rested(c, id, cd) && cast(c, lv) !== false ? rested(c, id, cd, true) : false), (c) => (rested(c, id, cd) ? ai(c) : 0), { charges, perFight: true, auto: (c) => rested(c, id, cd) && auto(c), fx });

const core: Passive = {
  id: 'tg.core', name: 'Basics: Gadgets', school: S, max: 3, tags: ['core'],
  desc: (lv) => lines(t('Gadgets cost uses, not {hype}. +1 use per 3 answers, per chain link and per new Verse.'), t('They are bolted to the boat: +30% power within 6 m, half power past 16 m.'), t('Cluttered deck: misses hurt 30% more.'), lv > 1 && t('Start with 1 more Part.'), lv > 2 && t('+6% gadget power.')),
  bot: { tension: [0.45, 0.78] }, mods: (lv) => (lv > 2 ? { gadget: { mul: 1.06 } } : {}),
  hooks: {
    start(c, lv) { add(c, 'liao', lv > 1 ? 2 : 1); },
    // 每拆中三次、接一环、换阶段的回充由搏鱼模拟统一处理，这里不重复
    skill(c, e) { if (!e.tags.includes('gadget')) return; add(c, 'liao', 0.5); if (c.buffStacks('tg.huisheng') && e.id !== 'tg.diting') { c.unbuff('tg.huisheng'); hit(c, 0.8, 5, 'tg.diting'); } },
    modHurt(_c, d) { if (d.src === 'miss') d.amount *= 1.3; },
    tick(c, dt) {
      if (c.buffStacks('tg.zilun') && fighting(c) && !isTech(moving(c), 'still', 'bow')) c.pull(v(lvOf(c, 'tg.zilun') || 2, [0.7, 0.9, 0.9, 0.7]) * Math.min(1.6, G(c)) * dt);
      if (c.buffStacks('tg.muniu') && every(c, 'm', dt, 2.2)) { hit(c, 0.42, 3, 'tg.yanshi', ['ult']); c.fx('wood.burst', 0.7); }
    },
    move(c, m) { if (c.buffStacks('tg.diting')) { m.reveal = 0; c.status('mark', 1); } if (c.buffStacks('tg.lianzhuang') && has(m, 'deep')) c.posture(4, 'tg.futong'); },
  },
};

// ───── 主动 ─────
const futong = gad('tg.futong', 'Barrel Buddy', ['Conga Line', 'Confetti Pop'], 2, 9, ['control', 'prop'],
  (lv) => plus(T`Clip a barrel to the fish for ${v(lv, [10, 12, 14, 7])}s: ${v(lv, [0.14, 0.18, 0.15, 0.14])} damage and 1 Tangled every 2s.`,
    lv === 3 ? t("3 in a row, so it can't dive. Every try is cancelled and costs it 4 {guard}.") : lv === 4 ? t("It's full of confetti. At the end: pop, 0.9 damage, 7 {guard} damage.") : ''),
  (c, lv) => { const d = v(lv, [10, 12, 14, 7]), x = v(lv, [0.14, 0.18, 0.15, 0.14]); if (lv === 3) c.buff('tg.lianzhuang', t('Conga Line'), d);
    c.prop('buoy', d, undefined, lv === 3 ? 3 : 1, { follow: 'fish', every: 2, pulse: (k) => { hit(k, x, 0, 'tg.futong'); k.status('snare', 1); }, end: lv === 4 ? (k) => { if (!fighting(k)) return; hit(k, 0.9, 7, 'tg.futong'); k.fx('fire.burst', 1.2); } : undefined });
    if (lv === 3) for (let i = 1; i < d * 2; i++) c.after(i / 2, (k) => { const m = k.s.move; if (m && m.phase !== 'end' && has(m, 'deep') && !m.grade) k.interrupt('wall'); });
    c.fx('wood.chain', 0.8); },
  (c) => (c.s.props.some((p) => p.kind === 'buoy') || stamLeft(c) < 0.1 ? 0 : has(moving(c), 'deep') ? 0.85 : 0.6),
  (c) => !c.s.props.some((p) => p.kind === 'buoy') && c.s.phase === 'fight', 'wood.chain');

const yupao = gad('tg.yupao', 'Plunger Cannon', ['Triple Plunge', 'Plunger on a Rope'], 2, 6, ['damage'],
  (lv) => (lv === 3 ? t('3 plungers, half a second apart. Each: 0.42 damage, 1 {guard} damage, 1 Rattled.')
    : lv === 4 ? t('Stick it, then winch it: 1.1 damage, 2 {guard} damage, 2 Tangled, 8 m closer.') : T`Pop! ${v(lv, [1.2, 1.5])} damage, 2 {guard} damage, ${v(lv, [2, 3])} Rattled.`),
  (c, lv) => { if (lv === 3) { for (let i = 0; i < 3; i++) c.after(0.05 + i * 0.5, (k) => { hit(k, 0.42, 1, 'tg.yupao'); k.status('bleed', 1); k.fx('iron.beam', 0.7); }); } else { hit(c, v(lv, [1.2, 1.5, 0, 1.1]), 2, 'tg.yupao'); if (lv === 4) { c.pull(8); c.status('snare', 2); } else c.status('bleed', v(lv, [2, 3])); } c.prop('cannon', 1.5, { x: c.s.boat.x, y: 1, z: c.s.boat.z }, 1, { follow: 'boat' }); c.fx('iron.beam', 1); },
  (c) => (broken(c) ? 1 : c.stacks('mark') >= 3 ? 0.8 : lvOf(c, 'tg.yupao') === 4 && c.s.line.dist > 20 ? 0.7 : 0.38),
  (c) => broken(c) || c.s.line.dist > 25, 'iron.beam');

const shuilei = gad('tg.shuilei', 'Airhorn Buoy', ['Horn Section', 'Silent but Rude'], 2, 9, ['damage', 'posture', 'prop'],
  (lv) => (lv === 3 ? t('3 small ones. Each of its next moves sets one off: 0.6 damage, 4 {guard} damage.')
    : lv === 4 ? t('No light, no warning. Its next move is cancelled: 1.4 damage, 8 {guard} damage.') : T`Float one in its way. Next time it makes a move: HOOONK. ${v(lv, [1.5, 1.9])} damage, ${v(lv, [7, 9])} {guard} damage.`),
  (c, lv) => {
    let left = lv === 3 ? 3 : 1;
    const boom = (k: FightCtx) => { const m = moving(k); if (!left || !m || m.phase !== 'act') return; const id = `${m.id}@${Math.round((k.s.t - m.t) * 10)}`; if (seen === id) return; seen = id; left--;
      if (lv === 4) k.interrupt('cancel'); hit(k, v(lv, [1.5, 1.9, 0.6, 1.4]), v(lv, [7, 9, 4, 8]), 'tg.shuilei'); k.fx('fire.burst', 1.2); };
    let seen = ''; c.prop('mine', 22, undefined, left, { follow: 'fish', every: 0.1, pulse: boom, end: (k) => { if (left && fighting(k)) { hit(k, 0.5 * left, 2, 'tg.shuilei'); k.fx('fire.burst', 0.7); left = 0; } } });
    c.damage(0.2, 'tg.shuilei', { tags: [S, 'gadget'] }); c.fx('iron.mark', 1);
  },
  (c) => (c.s.props.some((p) => p.kind === 'mine') || broken(c) ? 0 : moving(c)?.phase === 'tell' ? 0.8 : 0.5),
  (c) => c.s.phase === 'fight' && !c.s.props.some((p) => p.kind === 'mine'), 'iron.mark');

const zilun = gad('tg.zilun', 'Cruise Control', ['Full Service', 'Music Box'], 2, 10, ['pull', 'prop'],
  (lv) => plus(T`The reel runs by itself for ${v(lv, [8, 10, 12, 10])}s: ${v(lv, [0.7, 0.9, 0.9, 0.7])} m closer and +1 {hype} a second. You handle the moves.`,
    lv === 3 ? t('Every second: +0.5 {line}, 3 less Slip.') : lv === 4 ? t('Plays a little tune: 0.2 damage every 2s.') : ''),
  (c, lv) => { const d = v(lv, [8, 10, 12, 10]); c.buff('tg.zilun', t('Cruise Control'), d); let i = 0; c.prop('autoreel', d, { x: c.s.boat.x, y: 1, z: c.s.boat.z }, 1, { follow: 'boat', every: 1, pulse: (k) => { k.jin(1); if (lv === 3) { k.unhook(-3); k.heal(0.5); } if (lv === 4 && i++ % 2 === 0) { hit(k, 0.2, 0, 'tg.zilun'); k.fx('sound.ring', 0.4); } } }); hit(c, 0.35, 0, 'tg.zilun'); c.fx('gold.ring', 0.8); },
  (c) => (c.buffStacks('tg.zilun') || stamLeft(c) < 0.08 ? 0 : hpf(c) < 0.5 || c.s.line.dist > 18 ? 0.7 : 0.45),
  (c) => !c.buffStacks('tg.zilun') && c.s.phase === 'fight', 'gold.ring');

const diting = gad('tg.diting', 'Big Ear', ['Ping!', 'Prank Call'], 2, 10, ['sound', 'stance'],
  (lv) => plus(T`For ${v(lv, [12, 15, 12, 10])}s you hear every move the moment it starts: ${pct(v(lv, [0.14, 0.2, 0.14, 0.2]))} wider timing, 1 Marked per move.`,
    lv === 3 ? t('3 Marked now. Your next gadget: 0.8 damage, 5 {guard} damage.') : lv === 4 ? t('Rings the fish up. It makes a move right now, 2 more Marked.') : ''),
  (c, lv) => { const d = v(lv, [12, 15, 12, 10]); if (lv === 4 && moving(c)) return false; c.buff('tg.diting', t('Big Ear'), d, { mods: { window: { mul: 1 + v(lv, [0.14, 0.2, 0.14, 0.2]) } } }); c.prop('sonar', d, undefined, 1, { follow: 'boat' }); hit(c, 0.35, 2, 'tg.diting'); if (lv === 3) { c.status('mark', 3); c.buff('tg.huisheng', t('Ping!'), 10); } if (lv === 4) { c.status('mark', 2); c.provoke(); } c.fx('sound.ring', 1.2); },
  (c) => (c.buffStacks('tg.diting') || broken(c) ? 0 : lvOf(c, 'tg.diting') === 4 && moving(c) ? 0 : 0.55),
  (c) => !c.buffStacks('tg.diting') && c.s.phase === 'fight', 'sound.ring');

const yanshi = ultimate(S, 'tg.yanshi', 'Speaker Stack', 80, 45, ['gadget', 'summon'],
  (lv) => plus(T`${v(lv, [12, 15])}s of thump: 0.42 damage and 3 {guard} damage every 2.2s. +1 use on every gadget.`, P(v(lv, [1, 2]), 'It answers {0} move for you.', 'It answers {0} moves for you.')),
  (c, lv) => { const d = v(lv, [12, 15]); c.buff('tg.muniu', t('Speaker Stack'), d); let n = v(lv, [1, 2]); c.prop('totem', d, { x: c.s.boat.x, y: 1, z: c.s.boat.z }, 1, { follow: 'boat', every: 0.1, pulse: (k) => { const m = moving(k); if (n && m?.phase === 'act' && m.t > 0.2 && !m.grade && !m.fake && k.interrupt('counter', 'good')) { n--; k.fx('wood.shield', 1); } } }); c.charge('gadget', 1); c.time(0.5, 0.5); c.fx('wood.field', 1.6); },
  (c) => (broken(c) ? 0.5 : 0.62), 'wood.field');

// ───── 被动 ─────
const passives: Passive[] = [
  passive(S, 'tg.yingzhao', "The Boat's Got It", (lv) => T`With a gadget out, it answers a move for you: 1 Part, 6 {line}, once every ${v(lv, [30, 22])}s. 2 gadget uses make 1 Part.`, {
    tags: ['alt'], bot: { tension: [0.45, 0.78] },
    hooks: { tick(c, _d, lv) { const m = moving(c); if (!m || m.phase !== 'act' || m.grade || m.fake || m.t < Math.min(0.5, m.dur * 0.35) || isTech(m, 'doubt') || c.s.t < (c.mem.cd ?? 0) || m.progress > 0.6 || res(c, 'liao') < 1 || !gadgetsOn(c).length) return; if (c.interrupt('counter', 'good')) { c.hurt(6, 'cost', [S]); spend(c, 'liao', 1); c.mem.cd = c.s.t + v(lv, [30, 22]); c.fx('gold.shield', 1); } } },
  }),
  passive(S, 'tg.beiliao', 'Spare Screws', (lv) => T`+1 use on every gadget at the start, then 1 more every ${v(lv, [26, 17])}s.`, { hooks: { start(c) { c.charge('gadget', 1); }, tick(c, dt, lv) { if (fighting(c) && every(c, 'b', dt, v(lv, [26, 17]))) c.charge('gadget', 1); } } }),
  passive(S, 'tg.shangyou', 'Fresh Grease', (lv) => T`+${pct(v(lv, [0.08, 0.15]))} gadget power.`, { mods: (lv) => ({ gadget: { mul: 1 + v(lv, [0.08, 0.15]) } }) }),
  passive(S, 'tg.jiangxin', 'Busy Hands', (lv) => T`Past ${v(lv, [70, 55])} {hype}, trade ${v(lv, [45, 35])} for 1 use on every gadget. Every 12s at most, never when your Drop is close.`, {
    hooks: { tick(c, _d, lv) { if (c.s.phase === 'fight' && c.s.jin >= v(lv, [70, 55]) && !(c.loadout.ult && (c.s.cds[c.s.cds.length - 1]?.t ?? 9) < 8 && c.s.jin < c.loadout.ult.def.cost + 20) && icd(c, 'j', 12)) { c.jin(-v(lv, [45, 35])); c.charge('gadget', 1); c.fx('gold.burst', 0.5); } } },
  }),
  passive(S, 'tg.lianhuan', 'Mix and Match', (lv) => T`Use a different gadget within ${v(lv, [6, 8])}s: +${pct(v(lv, [0.06, 0.1]))} gadget power, up to 3 times.`, {
    hooks: { skill(c, e, lv) { if (!e.tags.includes('gadget')) return; const h = [...e.id].reduce((a, x) => (a * 31 + x.charCodeAt(0)) % 9973, 7); if (c.mem.l !== h) c.buff('tg.lianhuan', t('Mix and Match'), v(lv, [6, 8]), { mods: { gadget: { mul: 1 + v(lv, [0.06, 0.1]) } }, max: 3 }); c.mem.l = h; } },
  }),
  passive(S, 'tg.huishou', 'Good as New', (lv) => T`You fish the gadget back out: ${pct(v(lv, [0.16, 0.28]))} chance a use is free.`, {
    hooks: { skill(c, e, lv) { if (!e.tags.includes('gadget') || e.tags.includes('ult') || !c.rng.chance(v(lv, [0.16, 0.28]))) return; const i = c.loadout.actives.findIndex((a) => a.def.id === e.id); if (i >= 0) { c.after(0.02, (k) => { k.charge(i, 1); }); c.fx('gold.mark', 0.5); } } },
  }),
  passive(S, 'tg.tiejia', 'Bubble Padding', (lv) => T`Each gadget out takes ${pct(v(lv, [0.05, 0.08]))} off all damage to your {line}, up to 3 gadgets.`, { hooks: { modHurt(c, d, lv) { if (d.src !== 'cost' && d.src !== 'debt') d.amount *= 1 - v(lv, [0.05, 0.08]) * Math.min(3, gadgetsOn(c).length); } } }),
  passive(S, 'tg.chazhen', 'Everything Must Go', (lv) => T`+${pct(v(lv, [0.15, 0.28]))} gadget power during a BREAK. Every BREAK gives +1 use on every gadget.`, { hooks: { break(c) { c.charge('gadget', 1); } } }),
  passive(S, 'tg.qianji', 'Garage Genius', (lv) => T`Each gadget use this fight is +${pct(v(lv, [0.006, 0.011]))} damage, up to 12 times.`, {
    hooks: { skill(c, e, lv) { if (e.tags.includes('gadget')) c.buff('tg.qianji', t('Garage Genius'), 9999, { mods: { power: { mul: 1 + v(lv, [0.006, 0.011]) } }, max: 12 }); } },
  }),
];

const heart = passive(S, 'tg.heart', 'Autopilot', () => t('Gadgets go off by themselves at the right moment. +1 use each, +12% power. You just fish.'), {
  tags: ['heart'], max: 1, bot: { tension: [0.45, 0.78] }, mods: { gadget: { more: 1.12 } },
  hooks: {
    start(c) { c.charge('gadget', 1); },
    tick(c, dt) {
      if (!fighting(c) || inRed(c) && hpf(c) < 0.2 || !every(c, 'a', dt, 1.4)) return;
      const l = c.loadout.actives;
      for (let j = 0; j < l.length; j++) { const i = (j + (c.mem.i ?? 0)) % l.length, a = l[i]!, cd = c.s.cds[i]; if (!a.def.perFight || !a.def.auto || (cd?.charges ?? 0) < 1 || (cd?.t ?? 0) > 0 || !a.def.auto(c)) continue; c.charge(i, -1); c.cast(a.def.id, true); c.mem.i = i + 1; return; }
    },
  },
});

export const RIG = pack(S, {
  name: t('Rig|~style'), motto: 'If it works, add another one.', color: '#c49a4c', ink: '#3d2c10',
  desc: 'Barrels, plungers, airhorns. They cost uses, not {hype}, and every few answers fills them up again.',
  like: ['chase', 'pluck', 'unwind'], hate: ['give', 'bow', 'still'],
  fear: 'Runners get out of reach. Zappers fry the wiring. Quiet fish give you nothing to answer, so no refills.',
  routes: [
    { name: 'Hands Free', text: 'Autopilot does the work. Spare Screws and Good as New keep it fed. Your one job: keep the line.', core: ['tg.heart', 'tg.beiliao', 'tg.huishou', 'tg.qianji'] },
    { name: 'Obstacle Course', text: 'Horn Section and Confetti Pop in the water, then Prank Call it. Every move steps on something loud.', core: ['tg.shuilei', 'tg.futong', 'tg.diting', 'tg.lianhuan'] },
    { name: 'Garage Sale', text: 'Save every use for the BREAK, then dump the whole boat on it. Everything Must Go.', core: ['tg.yupao', 'tg.chazhen', 'tg.jiangxin'] },
  ],
}, core, [futong, yupao, shuilei, zilun, diting], passives, heart, yanshi);
