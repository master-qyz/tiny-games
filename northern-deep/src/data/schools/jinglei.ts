// 惊雷：顿竿派。顿出电荷，拆招时一并引爆；招来得越密，雷声越急。
import type { FightCtx, Passive } from '../../sim/fight/api';
import { active, broken, cool, every, fighting, fresh, has, isTech, lvOf, moving, pack, passive, pct, plv, stamLeft, taut, telling, ultimate, v, wet, whole } from './_kit';
const S = 'jinglei' as const;
/** 零碎电荷攒成整层再挂上去 */
export const zap = (c: FightCtx, n: number) => { const k = whole(c, 'zap', n); if (k > 0) c.status('charge', k); };
const stormy = (c: FightCtx) => wet(c) || c.buffStacks('jl.yunqi') > 0;
/** 天上劈下来的一记，心法、雷池、雷霆万钧共用 */
export const bolt = (c: FightCtx, dmg: number, pos: number, src: string, tags: string[] = [], x = 1) => { c.damage(dmg, src, { tags: [S, 'thunder', ...tags], crit: 'roll' }); if (pos && !broken(c)) c.posture(pos, src); c.fx('thunder.beam', x); };

const core: Passive = {
  id: 'jl.core', name: '入门·电荷', school: S, max: 3, tags: ['core'],
  desc: (lv) => `弦绷着时顿竿，给它添 ${v(lv, [0.35, 0.45, 0.55])} 层电荷（连打会打折）；下雨打雷时多添 0.3 层。电荷在拆招时自动引爆。水是导体：它沉到 6 米以下，电荷多添六成。`,
  bot: { strikeEvery: 1.1 },
  hooks: {
    strike(c, _e, lv) {
      const f = c.buffStacks('jl.leichi') ? 1 : fresh(c);
      if (!taut(c) && !broken(c)) return;
      zap(c, (v(lv, [0.35, 0.45, 0.55]) + [0, 0.25, 0.45][plv(c, 'jl.xudian')]! + (stormy(c) ? 0.3 + [0, 0.3, 0.55][plv(c, 'jl.yunqi')]! : 0)) * f * (c.s.fish.y < -6 ? 1.6 : 1));
      const n = c.buffStacks('jl.jingzhe');
      if (n) { const l = lvOf(c, 'jl.jingzhe'); c.unbuff('jl.jingzhe'); if (l === 3 && n > 1) c.buff('jl.jingzhe', '春雷', 6, { stacks: n - 1, max: 3 }); c.status('charge', v(l || 2, [2, 3, 1, 3])); bolt(c, v(l || 2, [0.6, 0.8, 0.4, 0.5]), l === 3 ? 2 : 3, 'jl.jingzhe', ['skill'], 0.6); }
      if (c.buffStacks('jl.wulei')) { c.unbuff('jl.wulei'); c.damage(0.6, 'jl.leiting', { tags: [S, 'skill', 'thunder'] }); if (!broken(c)) c.posture(3, 'jl.leiting'); }
      if (c.buffStacks('jl.leichi')) bolt(c, 0.8 * f, 2.5, 'jl.leichi', ['ult'], 1);
      if (c.buffStacks('jl.zhen')) { c.status('charge', 1); c.damage(0.15 * f, 'jl.yinlei', { tags: [S, 'skill'] }); }
    },
    modHurt(c, d) { if (d.src === 'miss' && c.buffStacks('jl.bilei')) { c.mem.eat = (c.mem.eat ?? 0) + d.amount * 0.5; d.amount *= 0.5; } },
    tick(c, dt) { if ((c.mem.eat ?? 0) > 0) { zap(c, c.mem.eat! * 0.35); c.mem.eat = 0; } if (c.buffStacks('jl.leichi') && fighting(c) && every(c, 'lc', dt, 1.5)) c.status('charge', 1); },
    counter(c) { if (c.buffStacks('jl.xinglei')) bolt(c, 0.6, 2, 'jl.yinlei', ['skill'], 0.8); },
  },
};

// ───── 主动 ─────
const jingzhe = active(S, 'jl.jingzhe', '惊蛰', ['春雷', '启蛰'], 20, 8, ['charge', 'strike'],
  (lv) => (lv === 4 ? '一声雷，百虫惊而出走：它立刻被吓得出一招，你的判定窗口宽三成，持续 4 秒，另添 3 层电荷。别等它，叫它来。'
    : `6 秒内${lv === 3 ? '接下来三次顿竿各' : '下一次顿竿'}带一声雷：伤 ${v(lv, [0.6, 0.8, 0.4])}、架势 ${lv === 3 ? 2 : 3}、电荷 ${v(lv, [2, 3, 1])} 层。`),
  (c, lv) => {
    if (lv === 4) { if (moving(c) || broken(c)) return false; c.status('charge', 3); c.buff('jl.qizhe', '启蛰', 4, { mods: { window: { mul: 1.3 } } }); c.provoke(); c.fx('thunder.ring', 1); return; }
    c.buff('jl.jingzhe', lv === 3 ? '春雷' : '惊蛰', 6, { stacks: lv === 3 ? 3 : 1, max: 3 }); c.fx('thunder.mark', 0.7);
  },
  (c) => (lvOf(c, 'jl.jingzhe') === 4 ? (moving(c) || broken(c) ? 0 : 0.7) : c.buffStacks('jl.jingzhe') || isTech(moving(c), 'still') ? 0 : 0.55), { fx: 'thunder.mark' });

const L = { per: [0.17, 0.2, 0.18, 0.18] };
const pili = active(S, 'jl.pili', '霹雳', ['连珠', '穿云'], 35, 14, ['charge', 'damage'],
  (lv) => `不等拆招，当场引爆身上全部电荷：每层伤 ${v(lv, L.per)}、架势 0.8，另有起手伤 0.5。`
    + (lv === 3 ? '炸完还留四成电荷，连着响。' : lv === 4 ? '它离水面不到 4 米或跃在空中时，雷直接劈中，威力 ×1.7。' : ''),
  (c, lv) => {
    const n = c.stacks('charge'); if (n < 3) return false; c.consume('charge');
    const up = lv === 4 && c.s.fish.y > -4 ? 1.7 : 1;
    bolt(c, (0.5 + n * v(lv, L.per)) * up, n * 0.8 * up, 'jl.pili', ['skill'], 0.6 + n / 20);
    if (lv === 3) c.after(0.4, (k) => k.status('charge', Math.round(n * 0.4)));
  },
  (c) => { const n = c.stacks('charge'), up = lvOf(c, 'jl.pili') === 4 && c.s.fish.y > -4; return n < 5 ? 0 : broken(c) || up ? 0.6 + n / 30 : telling(c) ? 0.05 : n / 18; }, { fx: 'thunder.burst' });

const dianguang = active(S, 'jl.dianguang', '电光石火', ['石火', '拈花'], 20, 10, ['parry', 'control'],
  (lv) => (lv === 4 ? '它前兆一露，随手拈掉：招式作废，添 5 层电荷。不算拆招，胜在任何招都行。'
    : `它前兆过半以后使出，抢在前头弹开，算化解。${lv === 1 ? '前兆走完六成才接得住。' : '前兆走完四成五就接得住。'}${lv === 3 ? '弹中后冷却少 5 秒，还 8 点劲。' : ''}使早了只添 2 层电荷。`),
  (c, lv) => {
    const m = telling(c); if (!m) return false;
    if (lv === 4) { if (!c.interrupt('cancel')) return false; c.status('charge', 5); c.fx('thunder.shatter', 0.7); return; }
    if (m.t < m.tell * (lv === 1 ? 0.6 : 0.45)) { c.status('charge', 2); return; }
    if (!c.interrupt('counter', 'good')) return false;
    if (lv === 3) { c.jin(8); cool(c, 'jl.dianguang', 5); }
    c.fx('thunder.shatter', 1);
  },
  (c) => { const m = telling(c); if (!m) return 0; const l = lvOf(c, 'jl.dianguang'); if (l === 4) return has(m, 'heavy', 'air', 'tow', 'fake') ? 0.95 : 0.4; return m.t < m.tell * (l === 1 ? 0.62 : 0.5) ? 0 : has(m, 'heavy', 'tow', 'fake') || !isTech(m, 'give', 'oppose') ? 0.95 : 0.7; }, { fx: 'thunder.shatter' });

const yinlei = active(S, 'jl.yinlei', '引雷针', ['避雷', '行雷'], 35, 16, ['prop', 'charge'],
  (lv) => `在水里立一根引雷针，${v(lv, [10, 12, 12, 12])} 秒内你每顿一次多添 1 层电荷、伤 0.15；每 3 秒自落一道小雷，伤 0.25。`
    + (lv === 3 ? '其间失手的弦伤减半，减掉的变成电荷；放电类的招干脆被它吃掉。' : lv === 4 ? '针会追着鱼走；每拆中一招，再劈下一道伤 0.6、架势 2 的雷。' : ''),
  (c, lv) => {
    const d = v(lv, [10, 12, 12, 12]);
    c.buff('jl.zhen', '引雷针', d); if (lv === 3) c.buff('jl.bilei', '避雷', d); if (lv === 4) c.buff('jl.xinglei', '行雷', d);
    c.prop('totem', d, undefined, 1, { follow: lv === 4 ? 'fish' : undefined, every: 3, pulse: (k) => { bolt(k, 0.25, 0, 'jl.yinlei', ['skill'], 0.5); if (lv === 3 && has(moving(k), 'electric')) k.interrupt('cancel'); } });
    c.fx('thunder.trail', 0.8);
  },
  (c) => (c.buffStacks('jl.zhen') || stamLeft(c) < 0.12 ? 0 : has(moving(c), 'electric') && lvOf(c, 'jl.yinlei') === 3 ? 0.95 : 0.58), { fx: 'thunder.trail' });

const W = { dmg: [3.2, 3.8, 0.58, 1.8] };
const leiting = active(S, 'jl.leiting', '雷霆万钧', ['五雷', '旱雷'], 50, 22, ['damage', 'thunder'],
  (lv) => (lv === 3 ? `五道雷，隔 0.8 秒一道，各伤 ${W.dmg[2]}。雷落后 0.45 秒里跟一记顿竿，那一道再加伤 0.6、架势 3。跟得上，就是全场最响的鼓。`
    : lv === 4 ? `一声旱雷，伤 ${W.dmg[3]}，凭空添满 12 层电荷。引爆的活，留给下一次拆招或霹雳。` : `仰头等一秒，雷自天上来：伤 ${v(lv, W.dmg)}、架势 ${lv === 1 ? 7 : 9}。`),
  (c, lv) => {
    if (lv === 3) { for (let i = 0; i < 5; i++) c.after(0.8 * (i + 1), (k) => { bolt(k, W.dmg[2]!, 0, 'jl.leiting', ['skill'], 1); k.buff('jl.wulei', '跟雷', 0.45); }); return; }
    c.after(1, (k) => { bolt(k, v(lv, W.dmg), lv === 4 ? 0 : lv === 1 ? 7 : 9, 'jl.leiting', ['skill'], 2); if (lv === 4) k.status('charge', 12); });
    c.fx('thunder.mark', 1.2);
  },
  (c) => (lvOf(c, 'jl.leiting') === 4 ? (c.stacks('charge') > 8 ? 0 : 0.65) : broken(c) ? 0.95 : 0.4), { fx: 'thunder.mark' });

const leichi = ultimate(S, 'jl.leichi', '雷池', 80, 45, ['thunder', 'strike'],
  (lv) => `不可越雷池一步。${v(lv, [7, 9])} 秒内，你每顿一次就落一道真雷（伤 0.8、架势 2.5），连顿不再打折；电荷也自己往上攒。`,
  (c, lv) => { c.buff('jl.leichi', '雷池', v(lv, [7, 9]), { mods: { elastic: { mul: 1.3 } } }); c.time(0.5, 0.5); c.fx('thunder.field', 2); },
  (c) => (isTech(moving(c), 'still', 'bow') ? 0 : broken(c) ? 0.9 : 0.55), 'thunder.field');

// ───── 被动 ─────
const passives: Passive[] = [
  passive(S, 'jl.qiangxian', '抢先手', (lv) => `替代解：前兆最后一刻顿竿，把它的招弹回去，算拆中。横切、直窜、下潜、甩头、冲船都弹得开；放电、听音、假相和拖舟弹不开。${lv > 1 ? '弹中再添 2 层电荷、2 点劲，判定宽一成五。' : ''}`, {
    tags: ['alt'], bot: { strikeEvery: 1.1 },
    hooks: {
      move(_c, m, lv) { if (!isTech(m, 'still', 'doubt', 'steer', 'tune') && !has(m, 'fake', 'electric')) { (m.alts ??= []).push('parry'); if (lv > 1) m.ease = Math.max(m.ease ?? 1, 1.15); } },
      judge(c, e, lv) { if (lv > 1 && e.via === 'parry' && e.grade !== 'miss') { c.status('charge', 2); c.jin(2); } },
    },
  }),
  passive(S, 'jl.xudian', '蓄电', (lv) => `每次顿竿多添 ${v(lv, [0.25, 0.45])} 层电荷，弦强 +${pct(v(lv, [0.03, 0.06]))}（顿起来手更稳）。`, { mods: (lv) => ({ strength: { mul: 1 + v(lv, [0.03, 0.06]) } }) }),
  passive(S, 'jl.jianwei', '见微知著', (lv) => `拿到完美后 3 秒内，下一次顿竿追一道雷：伤 ${v(lv, [0.4, 0.7])}、架势 ${v(lv, [1.5, 3])}。`, {
    hooks: { counter(c, e) { if (e.grade === 'perfect') c.mem.w = c.s.t + 3; }, strike(c, _e, lv) { if ((c.mem.w ?? -1) > c.s.t) { c.mem.w = -1; bolt(c, v(lv, [0.4, 0.7]), v(lv, [1.5, 3]), 'jl.jianwei', [], 0.6); } } },
  }),
  passive(S, 'jl.tingjin', '霆劲', (lv) => `顿竿本身也回劲，每次 ${v(lv, [0.9, 1.6])} 点（连打打折）。`, {
    hooks: { strike(c, _e, lv) { const f = fresh(c); if (taut(c)) c.jin(v(lv, [0.9, 1.6]) * f); } },
  }),
  passive(S, 'jl.yunqi', '云起', (lv) => `雨天雷天里，每次顿竿再多 ${v(lv, [0.3, 0.55])} 层电荷。天晴也不怕：每 16 秒自己带来一片雨云，停 ${v(lv, [6, 8])} 秒。`, {
    hooks: { tick(c, dt, lv) { if (wet(c) || !fighting(c)) return; if (every(c, 'y', dt, 16)) { c.buff('jl.yunqi', '云起', v(lv, [6, 8])); c.fx('thunder.rain', 0.6); } }, start(c) { c.mem.y = 11; } },
  }),
  passive(S, 'jl.ganying', '感应', (lv) => `每层电荷让暴击 +${pct(v(lv, [0.006, 0.011]))}，暴击时再加 1 层电荷（每秒至多一次）。`, {
    hooks: {
      tick(c, _dt, lv) { const n = c.stacks('charge'); if (n ? Math.abs(n - (c.mem.n ?? 0)) < 2 : !c.mem.n) return; c.mem.n = n; c.unbuff('jl.ganying'); if (n) c.buff('jl.ganying', '感应', 12, { mods: { crit: { add: v(lv, [0.006, 0.011]) } }, stacks: n, max: 20 }); },
      crit(c) { if (c.s.t > (c.mem.i ?? -1)) { c.mem.i = c.s.t + 1; c.status('charge', 1); } },
    },
  }),
  passive(S, 'jl.cuiku', '摧枯', (lv) => `引爆时（化解也算）电荷满 7 层，再震掉 ${v(lv, [3, 5])} 架势；满 14 层加倍。`, {
    hooks: {
      tick(c) { c.mem.p = c.mem.n ?? 0; c.mem.n = c.stacks('charge'); if (c.mem.p - c.mem.n >= Math.floor(c.mem.p / 2) && !broken(c)) { const n = c.mem.p, lv = plv(c, 'jl.cuiku'); if (n >= 7) { c.posture(v(lv, [3, 5]) * (n >= 14 ? 2 : 1), 'jl.cuiku'); c.fx('thunder.shatter', 0.6); } } },
    },
  }),
  passive(S, 'jl.dianche', '电掣', (lv) => `拆中后 4 秒内手快如电：顿竿架势 +${pct(v(lv, [0.22, 0.38]))}，每顿再伤 ${v(lv, [0.08, 0.14])}，冷却恢复 +${pct(v(lv, [0.1, 0.18]))}。`, {
    hooks: { counter(c, _e, lv) { c.buff('jl.dianche', '电掣', 4, { mods: { strike: { mul: 1 + v(lv, [0.22, 0.38]) }, cdr: { mul: 1 + v(lv, [0.1, 0.18]) } } }); }, strike(c, _e, lv) { const f = fresh(c); if (c.buffStacks('jl.dianche')) c.damage(v(lv, [0.08, 0.14]) * f, 'jl.dianche', { tags: [S] }); } },
  }),
  passive(S, 'jl.yudian', '余电', (lv) => `拆招引爆电荷后，还有 ${pct(v(lv, [0.18, 0.32]))} 留在它身上，等下一声。`, {
    hooks: { tick(c) { c.mem.n = c.stacks('charge') || (c.mem.n ?? 0); }, counter(c, _e, lv) { const n = Math.max(c.mem.n ?? 0, c.stacks('charge')); c.mem.n = 0; const k = Math.round(n * v(lv, [0.18, 0.32])); if (k > 0) c.after(0.3, (q) => q.status('charge', k)); } },
  }),
];

const heart = passive(S, 'jl.heart', '引雷入海', () => '每次完美拆招，天上真的劈下来一道雷：伤 1.5、架势 5。放电类的招不再麻手，挨了反而充电 7 层，拆中则雷力加倍。', {
  tags: ['heart'], max: 1, bot: { strikeEvery: 1.1 },
  hooks: {
    counter(c, e) { const el = (e.move.tags ?? []).includes('electric'); if (e.grade === 'perfect') bolt(c, el ? 3 : 1.5, el ? 10 : 5, 'jl.heart', ['heart'], 1.6); },
    modHurt(c, d) { if (d.src === 'miss' && c.s.move?.def.tags?.includes('electric')) { d.amount = 0; c.mem.z = 1; } },
    fail(c, e) { if ((e.move.tags ?? []).includes('electric')) { c.unbuff('numb'); c.lineFx('shock', -1); c.status('charge', 7); c.mem.z = 0; } },
  },
});

export const JINGLEI = pack(S, {
  name: '惊雷', motto: '雷不等人，手别等雷。', color: '#7d6bd6', ink: '#2b2250',
  desc: '顿竿派。绷着弦顿，给鱼叠「电荷」；拆招的一瞬全部引爆。会抢拍子的人，海面上一直在打雷。',
  like: ['hoist', 'breath', 'unwind'], hate: ['bow', 'still', 'tune', 'doubt'],
  fear: '放电、跃水、贴浪飞：电一离了水就断。听音、诈死最恨你手痒。水越深，雷越响。',
  routes: [
    { name: '抢拍', text: '抢先手弹一切，电光石火补漏，电掣加快手速，心法把每次完美变成一道雷。', core: ['jl.qiangxian', 'jl.dianguang', 'jl.dianche', 'jl.heart'] },
    { name: '满电', text: '蓄电、云起、引雷针把电荷堆到二十层，感应吃暴击，破势时一发霹雳。', core: ['jl.xudian', 'jl.ganying', 'jl.pili', 'jl.yudian'] },
    { name: '催蛰', text: '启蛰逼它不停出招，拆得越多炸得越勤，把一场长战压成一阵急雨。', core: ['jl.jingzhe', 'jl.jianwei', 'jl.cuiku'] },
  ],
}, core, [jingzhe, pili, dianguang, yinlei, leiting], passives, heart, leichi);
