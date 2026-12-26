// 崩山：贴着红线打。满区攒崩劲，张力越高打得越疼，拿弦韧换输出。
import type { FightCtx, Passive } from '../../sim/fight/api';
import { active, add, broken, cool, fighting, has, hpf, icd, inRed, isTech, lvOf, moving, num, pack, passive, pct, postLeft, res, spend, telling, ultimate, v, every } from './_kit';
import { clamp } from '../../core/math';
const S = 'bengshan' as const;

const core: Passive = {
  id: 'bs.core', name: '入门·崩劲', school: S, max: 3, tags: ['core'],
  desc: (lv) => `弦在满区时每秒攒 1 层崩劲（上限 10），离开满区后慢慢散掉。每层崩劲伤害 +${pct(v(lv, [0.012, 0.016, 0.02]))}。`,
  bot: { tension: [0.66, 0.9] },
  hooks: {
    tick(c, dt) {
      if (!fighting(c)) return;
      const has = res(c, 'beng');
      if (inRed(c)) { c.mem.out = 0; add(c, 'beng', dt); }
      else if (!broken(c)) { c.mem.out = (c.mem.out ?? 0) + dt; if (has > 0 && c.mem.out > 2.5) add(c, 'beng', -0.5 * dt); }
      if (c.buffStacks('bs.bawang')) { if (every(c, 'bw', dt, 1)) { c.damage(v(lvOf(c, 'bs.bashan'), [0.7, 0.85]), 'bs.bashan', { tags: [S, 'ult'] }); c.posture(2.5, 'bs.bashan'); } add(c, 'beng', dt); }
    },
    modDamage(c, d, lv) { d.inc += v(lv, [0.012, 0.016, 0.02]) * res(c, 'beng'); },
    modHurt(c, d) {
      if (c.buffStacks('bs.bawang') && (d.src === 'over' || d.src === 'red')) d.amount *= 0.1;
      if (c.buffStacks('bs.hengjiang') && d.src === 'miss') d.amount *= 0.5;
      if (c.buffStacks('bs.shengji') && d.src !== 'cost' && d.src !== 'debt') d.amount = 0;
    },
    move(c, m) { if (c.buffStacks('bs.hengjiang') && isTech(m, 'give', 'hoist', 'steer')) { add(c, 'beng', 3); c.posture(4, 'bs.tiesuo'); } },
  },
};

// ───── 主动 ─────
const J = { dur: [4, 5, 8, 3.5], red: [0.35, 0.5, 0.35, 0.4], pos: 2.5, dmg: 0.22 };
const juding = active(S, 'bs.juding', '举鼎', ['鼎沸', '掷鼎'], 20, 8, ['red', 'stance'],
  (lv) => `${num(v(lv, J.dur))} 秒内弦更吃劲（弦强 -18%，张力更容易顶进满区），满区耗弦减半，满区伤害 +${pct(v(lv, J.red))}。`
    + (lv === 3 ? '其间崩劲攒得快一倍，适合长吃红线。' : lv === 4 ? `到点把鼎掷出去：崩劲清空，每层架势 ${J.pos}、伤 ${J.dmg}。短架子，专打破势。` : ''),
  (c, lv) => {
    c.buff('bs.juding', '举鼎', v(lv, J.dur), { mods: { strength: { mul: 0.82 }, redCost: { mul: 0.5 }, redMul: { add: v(lv, J.red) } } });
    if (lv === 3) for (let i = 1; i <= 8; i++) c.after(i, (k) => { if (inRed(k)) add(k, 'beng', 1); });
    if (lv === 4) c.after(3.4, (k) => { const n = spend(k, 'beng'); if (n >= 1) { k.posture(n * J.pos, 'bs.juding'); k.damage(n * J.dmg, 'bs.juding', { tags: [S, 'skill'] }); k.fx('iron.ring', n / 10); } });
  },
  (c) => { const m = moving(c); return c.buffStacks('bs.juding') || hpf(c) < 0.35 || isTech(m, 'bow', 'still', 'give', 'tune') ? 0 : broken(c) ? 0.25 : 0.62; }, { fx: 'iron.shield' });

const P = { dmg: [2.1, 2.6, 1.9, 1.75], cost: 5, per: 0.26 };
const pishan = active(S, 'bs.pishan', '劈山', ['开山', '连斧'], 35, 14, ['damage', 'red'],
  (lv) => `耗 ${P.cost} 弦韧，顺着弦劈下一斧，伤 ${num(v(lv, P.dmg))}，张力低时只有五成，绷得越紧越疼，最多加两成。`
    + (lv === 3 ? `连崩劲一起劈出去，每层再加 ${P.per}。` : lv === 4 ? '在满区劈中，冷却立刻少 8 秒并还 8 点劲，可以一斧接一斧。' : ''),
  (c, lv) => {
    const red = inRed(c), t = clamp(c.s.line.tension / 0.85, 0.5, 1.2);
    c.hurt(P.cost, 'cost', [S]);
    c.damage((v(lv, P.dmg) + (lv === 3 ? spend(c, 'beng') * P.per : 0)) * t, 'bs.pishan', { tags: [S, 'skill'], crit: 'roll' });
    if (lv === 4 && red) { c.jin(8); cool(c, 'bs.pishan', 8); }
    c.fx('iron.beam', t);
  },
  (c) => (hpf(c) < 0.22 ? 0 : broken(c) ? 0.95 : inRed(c) && !isTech(moving(c), 'still') ? 0.45 + 0.04 * res(c, 'beng') : 0.15), { fx: 'iron.beam' });

const H = { pos: [18, 23, 19, 8], per: 1.1 };
const hanyue = active(S, 'bs.hanyue', '撼岳', ['断岳', '余震'], 35, 14, ['posture'],
  (lv) => (lv === 4 ? `三记闷震，每秒一记，各伤架势 ${H.pos[3]} 并添 1 层惧。` : `一股闷劲沿弦传过去，伤架势 ${v(lv, H.pos)}，每层崩劲再加 ${H.per}。`)
    + (lv === 3 ? '赶在它出招的前兆里使，直接把这一招震散（耗 3 层崩劲）。' : ''),
  (c, lv) => {
    if (lv === 4) { for (let i = 0; i < 3; i++) c.after(i, (k) => { k.posture(H.pos[3]! + 0.3 * res(k, 'beng'), 'bs.hanyue'); k.status('fear', 1); k.fx('iron.ring', 0.6); }); return; }
    c.posture(v(lv, H.pos) + H.per * res(c, 'beng'), 'bs.hanyue');
    if (lv === 3 && telling(c) && res(c, 'beng') >= 3) { spend(c, 'beng', 3); c.interrupt('cancel'); }
    c.fx('iron.ring', 1);
  },
  (c) => (broken(c) ? 0 : telling(c) && lvOf(c, 'bs.hanyue') === 3 && has(c.s.move, 'heavy', 'air', 'electric') ? 0.95 : postLeft(c) < 0.3 ? 0.9 : 0.5), { fx: 'iron.ring' });

const T = { pull: [5, 6.5, 8, 5], pos: [8, 10, 8, 6] };
const tiesuo = active(S, 'bs.tiesuo', '铁锁横江', ['沉江', '横江'], 35, 14, ['pull', 'control'],
  (lv) => `铁锁一沉，把鱼拽回 ${num(v(lv, T.pull))} 米，伤架势 ${v(lv, T.pos)}，缚 ${lv === 1 ? 1 : 2} 层。`
    + (lv === 3 ? '它正往下扎的话，招式当场作废，头被生生提起来。' : lv === 4 ? '锁链横在水里 7 秒：失手的弦伤减半；它每次想窜、想潜，都要撞上铁锁，掉 4 架势并送你 3 层崩劲。' : ''),
  (c, lv) => {
    c.pull(v(lv, T.pull)); c.posture(v(lv, T.pos), 'bs.tiesuo'); c.status('snare', lv === 1 ? 1 : 2);
    if (lv === 3 && has(moving(c), 'deep')) c.interrupt('cancel');
    if (lv === 4) c.buff('bs.hengjiang', '横江', 7, { max: 1 });
    c.fx('iron.chain', 1);
  },
  (c) => { const m = moving(c); return lvOf(c, 'bs.tiesuo') === 3 && has(m, 'deep') ? 0.95 : c.s.line.dist > 28 ? 0.7 : broken(c) ? 0.05 : c.s.line.dist > 9 ? 0.55 : lvOf(c, 'bs.tiesuo') === 4 ? 0.52 : 0.3; }, { fx: 'iron.chain' });

const B = { dmg: [3.2, 3.9, 3.3, 2.9], pay: 0.15 };
const buzhou = active(S, 'bs.buzhou', '怒触不周', ['天柱折', '地维绝'], 50, 22, ['damage', 'posture', 'cost'],
  (lv) => `一头撞上不周山：耗当前弦韧的 ${pct(B.pay)}，伤 ${num(v(lv, B.dmg))}、架势 ${lv === 4 ? 14 : 8}。`
    + (lv === 3 ? '弦越残越狠，最多翻一倍。留着一口气来用它。' : lv === 4 ? '若它架势已不足三成五，直接破势。' : ''),
  (c, lv) => {
    c.hurt(c.s.line.hp * B.pay, 'cost', [S]);
    c.damage(v(lv, B.dmg) * (lv === 3 ? 1 + clamp((1 - hpf(c)) * 1.25) : 1), 'bs.buzhou', { tags: [S, 'skill'], crit: 'roll' });
    if (!broken(c)) c.posture(lv === 4 ? (postLeft(c) <= 0.35 ? 999 : 14) : 8, 'bs.buzhou');
    c.fx('iron.shatter', 1);
  },
  (c) => { const l = lvOf(c, 'bs.buzhou'); if (hpf(c) < 0.15) return 0; if (l === 4 && !broken(c)) return postLeft(c) <= 0.35 ? 1 : 0.2; return broken(c) ? 1 : l === 3 && hpf(c) < 0.5 ? 0.75 : 0.35; }, { fx: 'iron.shatter' });

const bashan = ultimate(S, 'bs.bashan', '力拔山兮', 80, 45, ['red', 'stance'],
  (lv) => `气盖世 ${v(lv, [6, 8])} 秒：满区、崩区几乎不伤弦（只剩一成），满区伤害 +${pct(v(lv, [0.5, 0.6]))}，每秒震出伤 ${v(lv, [0.7, 0.85])}、架势 2.5，崩劲自涨。只管往死里拽。`,
  (c, lv) => { c.buff('bs.bawang', '力拔山兮', v(lv, [6, 8]), { mods: { redMul: { add: v(lv, [0.5, 0.6]) }, strength: { mul: 0.8 } } }); c.time(0.5, 0.5); c.fx('iron.field', 1.5); },
  (c) => (isTech(moving(c), 'still', 'bow', 'tune') ? 0 : broken(c) ? 0.8 : 0.6), 'iron.field');

// ───── 被动 ─────
const passives: Passive[] = [
  passive(S, 'bs.yingkang', '硬扛', (lv) => `替代解：横切与一切重招不必倾竿，发动时把弦顶进满区别松手，就算拆中。${lv > 1 ? '判定再宽两成，扛下来多得 2 层崩劲并回 2 弦韧。' : ''}`, {
    tags: ['alt'], bot: { tension: [0.8, 0.95] },
    hooks: {
      move(_c, m, lv) { if (has(m, 'lateral', 'heavy') && !has(m, 'fake', 'electric')) { (m.alts ??= []).push('hold'); if (lv > 1) m.ease = Math.max(m.ease ?? 1, 1.2); } },
      judge(c, e, lv) { if (e.via === 'hold' && e.grade !== 'miss') { c.posture(3 * lv, 'bs.yingkang'); if (lv > 1) { add(c, 'beng', 2); c.heal(2); } } },
    },
  }),
  passive(S, 'bs.qianjun', '千钧', (lv) => `在满区每撑满 3 秒，落下一记千钧：伤 ${v(lv, [0.25, 0.42])}、架势 ${v(lv, [1.5, 3])}。`, {
    hooks: { tick(c, dt, lv) { if (inRed(c) && !broken(c) && every(c, 'q', dt, 3)) { c.damage(v(lv, [0.25, 0.42]), 'bs.qianjun', { tags: [S] }); c.posture(v(lv, [1.5, 3]), 'bs.qianjun'); c.fx('iron.burst', 0.4); } } },
  }),
  passive(S, 'bs.laojian', '老茧', (lv) => `手上的茧就是护具：满区耗弦 -${pct(v(lv, [0.17, 0.32]))}，满区里失手受的伤 -${pct(v(lv, [0.12, 0.24]))}。`, {
    mods: (lv) => ({ redCost: { mul: v(lv, [0.83, 0.68]) } }),
    hooks: { modHurt(c, d, lv) { if (d.src === 'miss' && inRed(c)) d.amount *= 1 - v(lv, [0.12, 0.24]); } },
  }),
  passive(S, 'bs.jieli', '不白挨', (lv) => `每次失手得 ${v(lv, [2, 3])} 层崩劲，接下来 6 秒伤害 +${pct(v(lv, [0.09, 0.16]))}、收线 +15%。`, {
    hooks: { fail(c, _e, lv) { add(c, 'beng', v(lv, [2, 3])); c.buff('bs.jieli', '不白挨', 6, { mods: { power: { mul: 1 + v(lv, [0.09, 0.16]) }, reel: { mul: 1.15 } } }); } },
  }),
  passive(S, 'bs.beishui', '背水', (lv) => `弦韧不到六成时伤害 +${pct(v(lv, [0.07, 0.13]))}，不到三成时翻倍。船后面就是海，没地方退。`, {
    hooks: { modDamage(c, d, lv) { const h = hpf(c); if (h < 0.6) d.inc += v(lv, [0.07, 0.13]) * (h < 0.3 ? 2 : 1); } },
  }),
  passive(S, 'bs.qiaoshan', '敲山震虎', (lv) => `在满区顿竿多伤 ${v(lv, [2.2, 3.6])} 架势（每 1.2 秒一次）；崩劲满 5 层时还会吓它一跳，添 1 层惧。`, {
    bot: { strikeEvery: 1.6 },
    hooks: { strike(c, e, lv) { if (!e.broken && inRed(c) && icd(c, 'k', 1.2)) { c.posture(v(lv, [2.2, 3.6]), 'bs.qiaoshan'); if (res(c, 'beng') >= 5) c.status('fear', 1); } } },
  }),
  passive(S, 'bs.pofu', '破釜沉舟', (lv) => `破势时再伤 ${v(lv, [0.6, 1.1])}，回 ${v(lv, [3, 6])} 弦韧，崩劲直接加 ${v(lv, [3, 5])} 层；破势多维持 ${pct(v(lv, [0.08, 0.15]))}。`, {
    mods: (lv) => ({ breakDur: { mul: 1 + v(lv, [0.08, 0.15]) } }),
    hooks: { break(c, lv) { add(c, 'beng', v(lv, [3, 5])); c.damage(v(lv, [0.6, 1.1]), 'bs.pofu', { tags: [S] }); c.heal(v(lv, [3, 6])); c.fx('iron.burst', 1); } },
  }),
  passive(S, 'bs.juechu', '绝处逢生', (lv) => `每场一次：弦将断未断时死死咬住，回 ${v(lv, [12, 24])} 弦韧，${v(lv, [3, 5])} 秒内刀枪不入，崩劲立刻满层。`, {
    hooks: { snap(c, lv) { if (c.mem.used) return false; c.mem.used = 1; c.after(0.02, (k) => { k.heal(v(lv, [12, 24]), true); }); c.buff('bs.shengji', '绝处逢生', v(lv, [3, 5])); add(c, 'beng', 10); c.fx('iron.shield', 1.5); return true; } },
  }),
  passive(S, 'bs.shipo', '石破天惊', (lv) => `崩劲满 10 层时自行炸开：伤 ${v(lv, [1.2, 2])}、架势 ${v(lv, [5, 9])}，余下 4 层。`, {
    hooks: { tick(c, _dt, lv) { if (res(c, 'beng') >= 9.99 && icd(c, 'b', 1)) { spend(c, 'beng', 6); c.damage(v(lv, [1.2, 2]), 'bs.shipo', { tags: [S], crit: 'roll' }); c.posture(v(lv, [5, 9]), 'bs.shipo'); c.fx('iron.shatter', 0.7); } } },
  }),
];

const heart = passive(S, 'bs.heart', '弦断山崩', () => '张力过了十成，弦也不会马上受伤：伤害先记在账上，3 秒后一次结清（打八折）；其间破势，账面再抹去一半。张力八成以上越高越疼，最多伤害 ×1.45。', {
  tags: ['heart'], max: 1, bot: { tension: [0.86, 1.06] },
  hooks: {
    modHurt(c, d) { if (d.src === 'over') { c.mem.debt = (c.mem.debt ?? 0) + d.amount * 0.8; if (!c.mem.at) c.mem.at = c.s.t + 3; d.amount = 0; } },
    tick(c) { if (c.mem.at && c.s.t >= c.mem.at) { const x = c.mem.debt ?? 0; c.mem.debt = 0; c.mem.at = 0; if (x > 0.5) { c.hurt(x, 'debt', [S]); c.fx('iron.shatter', 0.6); } } },
    break(c) { c.mem.debt = (c.mem.debt ?? 0) * 0.5; },
    modDamage(c, d) { d.more *= 1 + 0.45 * clamp((c.s.line.tension - 0.72) / 0.36); },
  },
});


export const BENGSHAN = pack(S, {
  name: '崩山', motto: '弦要断的那一刻，最响。', color: '#c8452e', ink: '#5a1a10',
  desc: '贴着红线打。弦在满区时攒「崩劲」，张力越高打得越疼；代价是弦韧一直在掉，什么时候松手全看胆量。',
  like: ['pluck', 'pump', 'breath'], hate: ['bow', 'still', 'track'],
  fear: '跃水、放电、听音这些逼你松手的招；手一松，崩劲就散。反过来，越是赖着不动的，越合你胃口。',
  routes: [
    { name: '长吃红线', text: '举鼎·鼎沸接老茧、千钧，配心法一直待在九成以上，石破天惊自己会响。', core: ['bs.juding', 'bs.laojian', 'bs.shipo', 'bs.heart'] },
    { name: '残弦一击', text: '故意把弦韧压到三成以下，背水翻倍，天柱折一头撞过去，绝处逢生兜底。', core: ['bs.buzhou', 'bs.beishui', 'bs.juechu', 'bs.jieli'] },
    { name: '破势连环', text: '硬扛、敲山震虎、撼岳只打架势，破釜沉舟回血，地维绝收尾。', core: ['bs.yingkang', 'bs.hanyue', 'bs.qiaoshan', 'bs.pofu'] },
  ],
}, core, [juding, pishan, hanyue, tiesuo, buzhou], passives, heart, bashan);
