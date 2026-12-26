// 霜天：减速、冰封、敲碎。把一片海冻住，鱼跃不起也潜不下。
import type { FightCtx, Passive } from '../../sim/fight/api';
import { active, broken, every, fighting, has, icd, isTech, lvOf, moving, pack, passive, pct, plv, postLeft, rise, ultimate, v, whole } from './_kit';
const S = 'shuangtian' as const;
export const frozen = (c: FightCtx) => c.stacks('freeze') > 0;
const field = (c: FightCtx) => c.buffStacks('st.bing') > 0;
/** 冰面从下面撞上来：跃水作废，并把这份力气还给它 */
const iceHit = (c: FightCtx, thin: boolean) => {
  const id = c.s.move!.id; if (!c.interrupt('wall')) return; // 冰面一直横在那儿，次次都拦得住；只是十秒内同一招再撞，力气小了一半
  const key = 'ice:' + id, k = !thin && c.s.t < (c.mem[key] ?? -1) ? 0.5 : 1; c.mem[key] = c.s.t + 10;
  c.damage((thin ? 2 : 1.5) * k, 'st.bingfeng', { tags: [S, 'ice'] }); c.posture((thin ? 14 : 8) * k, 'st.bingfeng'); c.status('chill', 2 * k); c.fx('ice.shatter', thin ? 1.5 : 0.7);
  if (thin) c.unbuff('st.bing'); if (plv(c, 'st.core') > 1) rise(c);
};
const core: Passive = {
  id: 'st.core', name: '入门·寒意', school: S, max: 3, tags: ['core'],
  desc: (lv) => `弦在正区时，每 ${v(lv, [2.4, 2.1, 1.8])} 秒沿线送去 1 层寒。寒让它变慢，满 10 层冻住。天冷弦也脆：失手的弦伤 +25%。`,
  bot: { tension: [0.45, 0.76] },
  hooks: {
    tick(c, dt, lv) {
      if (!fighting(c)) return;
      if (c.s.line.zone === 'sweet' && every(c, 'c', dt, v(lv, [2.4, 2.1, 1.8]) * (1 - [0, 0.18, 0.32][plv(c, 'st.hanqi')]!))) c.status('chill', 1);
      if (field(c) && every(c, 'f', dt, 2)) c.status('chill', 1);
      const m = moving(c);
      if (field(c) && m && has(m, 'air') && m.phase === 'act') iceHit(c, lvOf(c, 'st.bingfeng') === 4);
    },
    strike(c) { if (c.buffStacks('st.linlie')) c.status('chill', whole(c, 'll', 0.7)); },
    modHurt(c, d) {
      if (d.src === 'miss') d.amount *= 1.25;
      if (d.src === 'miss' && c.buffStacks('st.guzhou')) { d.amount = 0; c.mem.gz = 1; }
      if (d.src === 'miss' && c.buffStacks('st.binjia')) d.amount *= 0.75;
    },
    fail(c) { if (c.mem.gz) { c.mem.gz = 0; c.unbuff('st.guzhou'); c.status('chill', 5); c.fx('ice.shield', 1); } },
  },
};

// ───── 主动 ─────
const hanchao = active(S, 'st.hanchao', '寒潮', ['倒春寒', '凛冽'], 20, 8, ['chill'],
  (lv) => (lv === 3 ? '已经冻过它也不要紧：这一次添寒不打折，直接挂上 7 层寒、伤 0.5，8 秒内它每出一招再挨 1 层。' : lv === 4 ? '挂 3 层寒、伤 0.6；7 秒内你每顿一次竿，就再抖落一点寒气（约每三次添 2 层）。手勤，它就冷。' : `一阵冷风压过水面，添 ${v(lv, [3, 4])} 层寒、伤 ${v(lv, [0.9, 1.1])}。`),
  (c, lv) => {
    if (lv === 3) { const to = Math.min(10, c.stacks('chill') + 7); for (let i = 0; i < 12 && !frozen(c) && c.stacks('chill') < to - 0.01; i++) { const was = c.stacks('chill'); c.status('chill', Math.max(0.5, to - was)); if (c.stacks('chill') <= was) break; } } else c.status('chill', v(lv, [3, 4, 7, 3])); c.damage(v(lv, [0.9, 1.1, 0.5, 0.6]), 'st.hanchao', { tags: [S, 'skill', 'ice'] });
    if (lv === 3) c.buff('st.daochun', '倒春寒', 8); if (lv === 4) c.buff('st.linlie', '凛冽', 7);
    c.fx('ice.ring', 1);
  },
  (c) => (frozen(c) || broken(c) ? 0.05 : 0.45 + 0.05 * c.stacks('chill')), { fx: 'ice.ring' });

const bingfeng = active(S, 'st.bingfeng', '冰封', ['三尺', '薄冰'], 35, 16, ['field', 'chill', 'control'],
  (lv) => `水面结冰 ${v(lv, [9, 11, 16, 11])} 秒：它跃不出来，一头撞在冰上（招式作废，伤 ${lv === 4 ? 2 : 1.5}、架势 ${lv === 4 ? 14 : 8}${lv === 4 ? '' : '，十秒内同一招再撞减半'}）；冰下每 2 秒添 1 层寒，每 3 秒蹭着冰面伤 0.3。`
    + (lv === 3 ? '冰冻三尺：冰面更久，其间它也别想远走，每 3 秒缚 1 层。' : lv === 4 ? '如履薄冰：故意冻得薄。它撞破冰面那一下格外疼，冰也随之碎掉。专治爱跳的。' : ''),
  (c, lv) => { const d = v(lv, [9, 11, 16, 11]); c.buff('st.bing', '冰封', d); c.prop('icefield', d, undefined, 1, { follow: 'fish', every: 3, pulse: (k) => { k.damage(0.3, 'st.bingfeng', { tags: [S, 'skill', 'ice'] }); if (lv === 3) k.status('snare', 1); } }); c.status('chill', 2); c.fx('ice.field', 1.5); },
  (c) => (field(c) ? 0 : has(moving(c), 'air') ? 0.95 : broken(c) ? 0.05 : c.s.fish.sp.style === 'jumper' ? 0.75 : 0.55), { fx: 'ice.field' });

const K = { per: [0.24, 0.29, 0.36, 0.2] };
const suiyu = active(S, 'st.suiyu', '碎玉', ['玉碎', '瓦全'], 35, 14, ['damage', 'posture', 'ice'],
  (lv) => `一声脆响，震碎它身上全部的寒：每层伤 ${v(lv, K.per)}、架势 1。正冻着的算 10 层，再加五成。`
    + (lv === 3 ? '宁为玉碎：每层更疼，碎完它 6 秒内不再积寒。留到最后敲。' : lv === 4 ? '不求玉碎，但求瓦全：只震落一半的寒，另回 5 点弦韧、10 点劲。' : ''),
  (c, lv) => {
    const ice = frozen(c), n = ice ? 10 : c.stacks('chill'); if (n < 3) return false;
    const m = ice ? 1.5 : 1;
    if (ice && lv !== 4) c.consume('freeze'); c.consume('chill', lv === 4 ? Math.ceil(n / 2) : undefined);
    c.damage((0.4 + n * v(lv, K.per)) * m, 'st.suiyu', { tags: [S, 'skill', 'ice'], crit: 'roll' }); if (!broken(c)) c.posture(n * m, 'st.suiyu');
    if (lv === 4) { c.heal(5); c.jin(10); }
    if (lv === 3) c.buff('st.jin', '寒尽', 6, { icon: 'wait' });
    c.fx('ice.shatter', 0.6 + n / 10);
  },
  (c) => { const n = c.stacks('chill'); return frozen(c) ? 0.95 : broken(c) ? (n >= 4 ? 0.9 : 0) : n >= 7 ? 0.35 : 0; }, { fx: 'ice.shatter' });

const dudiao = active(S, 'st.dudiao', '独钓寒江', ['孤舟', '蓑笠'], 20, 12, ['calm', 'control'],
  (lv) => `天地忽然静了，时间慢下来 ${v(lv, [1.6, 2.2, 1.6, 2.2])} 秒，5 秒内判定窗口 +25%，雪落在它身上，伤 0.6。`
    + (lv === 3 ? '另得一叶孤舟：8 秒内替你挡掉下一次失手，并反送它 5 层寒。' : lv === 4 ? '其间你若当真什么都不按，收官时得 14 劲、寒 5 层。钓的是雪，不是鱼。' : '添 2 层寒。'),
  (c, lv) => {
    const d = v(lv, [1.6, 2.2, 1.6, 2.2]); c.time(0.45, d); c.damage(0.6, 'st.dudiao', { tags: [S, 'skill', 'ice'] }); c.buff('st.dudiao', '独钓', 5, { mods: { window: { mul: 1.25 } } });
    if (lv < 3) c.status('chill', 2);
    if (lv === 3) c.buff('st.guzhou', '孤舟', 8);
    if (lv === 4) { c.store.busy = 0; for (let i = 1; i <= 8; i++) c.after(i * 0.12, (k) => { if (k.input.reel || k.input.give || k.input.strike) k.store.busy = (k.store.busy ?? 0) + 1; }); c.after(1.05, (k) => { if ((k.store.busy ?? 0) <= 2) { k.jin(14); k.status('chill', 5); k.fx('ice.rain', 1); } }); }
    c.fx('ice.rain', 0.8);
  },
  (c) => { const m = moving(c), l = lvOf(c, 'st.dudiao'); if (broken(c)) return 0; return l === 4 ? (!m || isTech(m, 'still') ? 0.7 : 0) : m?.phase === 'tell' && (has(m, 'heavy', 'tow', 'electric') || isTech(m, 'rhythm', 'tune', 'track', 'pluck')) ? 0.85 : m?.phase === 'tell' ? 0.45 : 0; }, { fx: 'ice.rain' });

const Z = { dmg: [3.6, 4.4, 4.6, 2.6] };
const xuanbing = active(S, 'st.xuanbing', '悬冰百丈', ['百丈', '冰桥'], 50, 22, ['damage', 'ice', 'posture'],
  (lv) => (lv === 4 ? `水下竖起一排冰柱，伤 ${Z.dmg[3]}。12 秒内它一往下扎就磕在冰上：招式作废，架势 6，再添 2 层寒。` : `百丈悬冰砸下来，一秒后落水：伤 ${v(lv, Z.dmg)}、架势 ${v(lv, [7, 9, 9])}、寒 3 层。`)
    + (lv === 3 ? '砸中正冻着的，或架势不足四成的，当场破势。' : ''),
  (c, lv) => {
    if (lv === 4) { c.damage(Z.dmg[3]!, 'st.xuanbing', { tags: [S, 'skill', 'ice'], crit: 'roll' }); c.buff('st.qiao', '冰桥', 12); c.prop('ice', 12, undefined, 1, { follow: 'fish', every: 0.2, pulse: (k) => { const m = moving(k); if (m?.phase === 'act' && has(m, 'deep') && k.interrupt('wall')) { k.posture(6, 'st.xuanbing'); k.status('chill', 2); k.fx('ice.shatter', 0.8); } } }); c.fx('ice.chain', 1); return; }
    c.after(1, (k) => { const ice = frozen(k) || postLeft(k) < 0.4; k.damage(v(lv, Z.dmg), 'st.xuanbing', { tags: [S, 'skill', 'ice'], crit: 'roll' }); if (!broken(k)) k.posture(lv === 3 && ice ? 999 : v(lv, [7, 9, 9]), 'st.xuanbing'); k.status('chill', 3); k.fx('ice.shatter', 2); });
    c.fx('ice.mark', 1);
  },
  (c) => { const l = lvOf(c, 'st.xuanbing'); if (l === 4) return c.buffStacks('st.qiao') ? 0 : has(moving(c), 'deep') ? 0.95 : 0.4; if (l === 3) return broken(c) ? 0.5 : frozen(c) || postLeft(c) < 0.38 ? 1 : 0.25; return broken(c) ? 0.95 : frozen(c) ? 0.85 : 0.35; }, { fx: 'ice.mark' });

const guanghan = ultimate(S, 'st.guanghan', '广寒', 80, 45, ['ice', 'control', 'field'],
  (lv) => `月宫开了一条缝。它立刻冻住，海面封冻 ${v(lv, [9, 12])} 秒；其间每 ${v(lv, [1.2, 1])} 秒补 2 层寒，冻得住就再冻一回，满场霜花各伤 0.55。`,
  (c, lv) => { const d = v(lv, [9, 12]), g = v(lv, [1.2, 1]); c.status('freeze', 1, 3); c.buff('st.bing', '广寒', d); c.prop('icefield', d, undefined, 2, { follow: 'fish', every: g, pulse: (k) => { k.status('chill', 2); k.damage(0.55, 'st.guanghan', { tags: [S, 'ult', 'ice'] }); } }); c.time(0.4, 0.6); c.fx('ice.field', 2.5); },
  (c) => (broken(c) ? 0.55 : has(moving(c), 'heavy', 'tow') ? 0.95 : 0.6), 'ice.field');

// ───── 被动 ─────
const passives: Passive[] = [
  passive(S, 'st.fengzhao', '封招', (lv) => `替代解：它身上寒满 ${v(lv, [6, 5])} 层时，跃水与下潜的招还没出来就冻散了，每封一次耗 ${v(lv, [4, 3])} 层寒，伤 ${v(lv, [0.7, 1.1])}、架势 ${v(lv, [5, 8])}，也算得势。`, {
    tags: ['alt'], bot: { tension: [0.45, 0.76] },
    hooks: { tick(c, _d, lv) { const m = c.s.move; if (!m || m.phase !== 'tell' || m.t < m.tell * 0.5 || !has(m, 'air', 'deep') || has(m, 'tow') || c.stacks('chill') < v(lv, [6, 5])) return; if (c.interrupt('cancel')) { c.consume('chill', v(lv, [4, 3])); c.damage(v(lv, [0.7, 1.1]), 'st.fengzhao', { tags: [S, 'ice'] }); c.posture(v(lv, [5, 8]), 'st.fengzhao'); if (plv(c, 'st.core') > 1) rise(c); c.fx('ice.shatter', 0.8); } } },
  }),
  passive(S, 'st.hanqi', '寒气入弦', (lv) => `沿线送寒快 ${pct(v(lv, [0.18, 0.32]))}，抗寒 +${pct(v(lv, [0.15, 0.3]))}（结冰的弦也不脆）。`, { mods: (lv) => ({ resCold: { add: v(lv, [0.15, 0.3]) } }) }),
  passive(S, 'st.ningzhi', '凝滞', (lv) => `它每有 1 层寒，受伤 +${pct(v(lv, [0.013, 0.022]))}；冻住时按 10 层算。`, { hooks: { modDamage(c, d, lv) { d.inc += v(lv, [0.013, 0.022]) * (frozen(c) ? 10 : c.stacks('chill')); } } }),
  passive(S, 'st.lengyan', '冷眼', (lv) => `它慢，你就看得清：寒满 5 层时判定窗口 +${pct(v(lv, [0.07, 0.12]))}；完美拆招再添 ${v(lv, [1, 2])} 层寒。`, {
    hooks: { tick(c) { if (c.stacks('chill') >= 5 || frozen(c)) { if (icd(c, 'w', 0.9)) c.buff('st.lengyan', '冷眼', 1.2, { mods: { window: { mul: 1 + v(plv(c, 'st.lengyan'), [0.07, 0.12]) } } }); } }, counter(c, e, lv) { if (e.grade === 'perfect') c.status('chill', v(lv, [1, 2])); } },
  }),
  passive(S, 'st.bingjia', '冰甲', (lv) => `每次冻住它，弦上也结一层薄甲：${v(lv, [6, 9])} 秒内失手的弦伤减两成五，并回 ${v(lv, [1, 2])} 弦韧。`, {
    hooks: { frozen(c, lv) { c.buff('st.binjia', '冰甲', v(lv, [6, 9])); c.heal(v(lv, [1, 2])); } },
  }),
  passive(S, 'st.shuangjiang', '霜降', (lv) => `换斗志阶段与破势结束时，立刻落霜：寒 ${v(lv, [3, 5])} 层、伤 ${v(lv, [0.5, 0.9])}。`, {
    hooks: { breakEnd(c, lv) { c.status('chill', v(lv, [3, 5])); c.damage(v(lv, [0.5, 0.9]), 'st.shuangjiang', { tags: [S, 'ice'] }); c.fx('ice.rain', 0.8); }, stage(c, _e, lv) { c.status('chill', v(lv, [3, 5])); c.damage(v(lv, [0.5, 0.9]), 'st.shuangjiang', { tags: [S, 'ice'] }); } },
  }),
  passive(S, 'st.lixue', '立雪', (lv) => `冻得更久：冻住后它再缓 ${v(lv, [0.6, 1.1])} 秒才醒，其间受伤再 +${pct(v(lv, [0.12, 0.2]))}。`, {
    hooks: { frozen(c, lv) { c.status('freeze', 1, 2.5 + v(lv, [0.6, 1.1])); }, modDamage(c, d, lv) { if (frozen(c)) d.inc += v(lv, [0.12, 0.2]); } },
  }),
  passive(S, 'st.suibing', '碎冰', (lv) => `冻结化开的一刻冰面崩裂：伤 ${v(lv, [0.9, 1.6])}、架势 ${v(lv, [4, 7])}。`, {
    hooks: { tick(c, _d, lv) { const f = frozen(c) ? 1 : 0; if (c.mem.f && !f && fighting(c)) { c.damage(v(lv, [0.9, 1.6]), 'st.suibing', { tags: [S, 'ice'], crit: 'roll' }); if (!broken(c)) c.posture(v(lv, [4, 7]), 'st.suibing'); c.fx('ice.shatter', 1); } c.mem.f = f; } },
  }),
  passive(S, 'st.buhua', '经冬不化', (lv) => `冻过一回，它以为没事了：之后 6 秒里每 ${v(lv, [1.5, 1])} 秒回 1 层寒，正好补上冻过之后打的折。`, {
    hooks: { frozen(c) { c.mem.u = c.s.t + 9; }, tick(c, dt, lv) { if ((c.mem.u ?? 0) > c.s.t && !frozen(c) && every(c, 'b', dt, v(lv, [1.5, 1]))) c.status('chill', 1); } },
  }),
];
/** 倒春寒：它每出一招再挨一层；寒尽：玉碎之后短暂不积寒 */
core.hooks!.move = (c) => { if (c.buffStacks('st.daochun')) c.status('chill', 1); };
core.hooks!.status = (c, e) => { if (e.id === 'chill' && c.buffStacks('st.jin') && c.depth < 2) c.consume('chill'); };

const heart = passive(S, 'st.heart', '千里冰封', () => '满海成冰，它再也跃不出水面（撞冰作废，伤 1.5、架势 8，十秒内同一招再撞减半，也算得势）。破势时冰面连环炸裂三次，每次伤 1.1；冻着破势，每次再加六成。', {
  tags: ['heart'], max: 1, bot: { tension: [0.45, 0.76] },
  hooks: {
    start(c) { c.buff('st.bing', '千里冰封', 9999); c.prop('icefield', 9999, undefined, 0.7, { follow: 'fish' }); },
    tick(c) { if (!c.buffStacks('st.bing')) { if (!c.mem.re) c.mem.re = c.s.t + 5; else if (c.s.t > c.mem.re) { c.mem.re = 0; c.buff('st.bing', '千里冰封', 9999); } } },
    break(c) { const x = frozen(c) ? 1.6 : 1; for (let i = 0; i < 3; i++) c.after(0.35 + 0.45 * i, (k) => { k.damage(1.1 * x, 'st.heart', { tags: [S, 'ice', 'heart'], crit: 'roll' }); k.fx('ice.shatter', 1.2 + 0.4 * i); }); },
  },
});

export const SHUANGTIAN = pack(S, {
  name: '霜天', motto: '孤舟蓑笠翁，独钓寒江雪。', color: '#7fc4e8', ink: '#17364a',
  desc: '一层层添寒，满十层冻住，再一声敲碎。冰面上的鱼跃不起、潜不下，慢得能数清鳞片。',
  like: ['bow', 'give'], hate: ['still', 'rhythm', 'tune'],
  fear: '放电的、喷火的、爱唱的，一嗓子就把寒震散。海主天物体大，冻的时间减半。跃水的鱼最怕你：冰面不讲情面。',
  routes: [
    { name: '长冬', text: '经冬不化、立雪、广寒轮着冻，它大半场都醒不过来。伤害不高，稳如冰山。', core: ['st.buhua', 'st.lixue', 'st.bingjia', 'st.guanghan'] },
    { name: '碎冰', text: '攒寒只为一敲：玉碎、碎冰、百丈悬冰，配心法在破势时连环炸。', core: ['st.suiyu', 'st.suibing', 'st.xuanbing', 'st.heart'] },
    { name: '薄冰', text: '专吃跃鱼。冻一层薄冰等它来撞，每撞一次少半管架势。', core: ['st.bingfeng', 'st.fengzhao', 'st.shuangjiang'] },
  ],
}, core, [hanchao, bingfeng, suiyu, dudiao, xuanbing], passives, heart, guanghan);
