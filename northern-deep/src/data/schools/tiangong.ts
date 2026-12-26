// 天工：机关。浮桶、鱼叉炮、水雷、自鸣轮、地听，按场次数用，不耗劲。
import { clamp } from '../../core/math';
import type { ActiveSkill, FightCtx, Passive } from '../../sim/fight/api';
import { active, add, broken, every, fighting, has, hpf, icd, inRed, isTech, lvOf, moving, num, pack, passive, pct, plv, res, rested, spend, stamLeft, ultimate, v } from './_kit';
const S = 'tiangong' as const;
const KINDS = ['buoy', 'cannon', 'mine', 'autoreel', 'sonar'];
export const gadgetsOn = (c: FightCtx) => c.s.props.filter((p) => KINDS.includes(p.kind));
/** 机关威力：装备与被动的 gadget，加上战斗内的临时加成 */
const reach = (c: FightCtx) => 1.3 - 0.8 * clamp((c.s.line.dist - 6) / 10);
const G = (c: FightCtx) => c.stats.gadget * reach(c) * (broken(c) ? 1 + [0, 0.15, 0.28][plv(c, 'tg.chazhen')]! : 1);
const hit = (c: FightCtx, d: number, pos: number, src: string, tags: string[] = []) => { c.damage(d * G(c), src, { tags: [S, 'gadget', 'skill', ...tags], crit: 'roll' }); if (pos && !broken(c)) c.posture(pos * Math.sqrt(G(c)), src); };
const gad = (id: string, name: string, forms: [string, string], charges: number, cd: number, tags: string[], text: (lv: number) => string, cast: ActiveSkill['cast'], ai: ActiveSkill['ai'], auto: (c: FightCtx) => boolean, fx: string) =>
  active(S, id, name, forms, 0, cd, ['gadget', ...tags], text, (c, lv) => (rested(c, id, cd) && cast(c, lv) !== false ? rested(c, id, cd, true) : false), (c) => (rested(c, id, cd) ? ai(c) : 0), { charges, perFight: true, auto: (c) => rested(c, id, cd) && auto(c), fx });

const core: Passive = {
  id: 'tg.core', name: '入门·机关', school: S, max: 3, tags: ['core'],
  desc: (lv) => `机关按次数用，不耗劲，同一件歇几秒才能再用。每拆中 3 次、每接一环、每进新斗志阶段，各件机关补 1 次。机关都拴在船上：它在 6 米内威力 +30%，跑出 16 米就只剩一半。船上堆满家什，躲闪不开：失手的弦伤 +30%${lv > 1 ? `；开场另多 1 次备用零件，留给「机关应招」` : ''}${lv > 2 ? '，机关威力 +6%' : ''}。`,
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
const futong = gad('tg.futong', '浮桶', ['连桶', '爆桶'], 2, 9, ['control', 'prop'],
  (lv) => `把浮桶挂上去，拖着它 ${v(lv, [10, 12, 14, 7])} 秒：每 2 秒伤 ${v(lv, [0.14, 0.18, 0.15, 0.14])}、缚 1 层，越游越累。`
    + (lv === 3 ? '三只连成一串，它再也沉不下去：下潜的招一露头就作废，伤架势 4。' : lv === 4 ? '桶里装的不是空气。到点就炸，伤 0.9、架势 7。' : ''),
  (c, lv) => { const d = v(lv, [10, 12, 14, 7]), x = v(lv, [0.14, 0.18, 0.15, 0.14]); if (lv === 3) c.buff('tg.lianzhuang', '连桶', d);
    c.prop('buoy', d, undefined, lv === 3 ? 3 : 1, { follow: 'fish', every: 2, pulse: (k) => { hit(k, x, 0, 'tg.futong'); k.status('snare', 1); }, end: lv === 4 ? (k) => { if (!fighting(k)) return; hit(k, 0.9, 7, 'tg.futong'); k.fx('fire.burst', 1.2); } : undefined });
    if (lv === 3) for (let i = 1; i < d * 2; i++) c.after(i / 2, (k) => { const m = k.s.move; if (m && m.phase !== 'end' && has(m, 'deep') && !m.grade) k.interrupt('cancel'); });
    c.fx('wood.chain', 0.8); },
  (c) => (c.s.props.some((p) => p.kind === 'buoy') || stamLeft(c) < 0.1 ? 0 : has(moving(c), 'deep') ? 0.85 : 0.6),
  (c) => !c.s.props.some((p) => p.kind === 'buoy') && c.s.phase === 'fight', 'wood.chain');

const yupao = gad('tg.yupao', '鱼叉炮', ['三连珠', '缆叉'], 2, 6, ['damage'],
  (lv) => (lv === 3 ? '一架三叉，隔半秒一发，各伤 0.42、流血 1 层。三叉都中，血流不止。' : lv === 4 ? '叉尾拴了缆：伤 1.1，钉住就往回绞，拉近 8 米、缚 2 层。' : `船头那门小炮终于派上用场：伤 ${v(lv, [1.2, 1.5])}，流血 ${v(lv, [2, 3])} 层。`),
  (c, lv) => { if (lv === 3) { for (let i = 0; i < 3; i++) c.after(0.05 + i * 0.5, (k) => { hit(k, 0.42, 1, 'tg.yupao'); k.status('bleed', 1); k.fx('iron.beam', 0.7); }); } else { hit(c, v(lv, [1.2, 1.5, 0, 1.1]), 2, 'tg.yupao'); if (lv === 4) { c.pull(8); c.status('snare', 2); } else c.status('bleed', v(lv, [2, 3])); } c.prop('cannon', 1.5, { x: c.s.boat.x, y: 1, z: c.s.boat.z }, 1, { follow: 'boat' }); c.fx('iron.beam', 1); },
  (c) => (broken(c) ? 1 : c.stacks('mark') >= 3 ? 0.8 : lvOf(c, 'tg.yupao') === 4 && c.s.line.dist > 20 ? 0.7 : 0.38),
  (c) => broken(c) || c.s.line.dist > 25, 'iron.beam');

const shuilei = gad('tg.shuilei', '水雷', ['子母', '哑雷'], 2, 9, ['damage', 'posture', 'prop'],
  (lv) => (lv === 3 ? '一只大的带三只小的，它每次出招就撞响一只，每只伤 0.6、架势 4。' : lv === 4 ? '哑雷不响，只等它下一次出招：招式当场炸断，伤 1.4、架势 8。拖舟这样的大招也照炸。' : `沉一颗水雷在它前头，它一出招就撞上：伤 ${v(lv, [1.5, 1.9])}、架势 ${v(lv, [7, 9])}。`),
  (c, lv) => {
    let left = lv === 3 ? 3 : 1;
    const boom = (k: FightCtx) => { const m = moving(k); if (!left || !m || m.phase !== 'act') return; const id = `${m.id}@${Math.round((k.s.t - m.t) * 10)}`; if (seen === id) return; seen = id; left--;
      if (lv === 4) k.interrupt('cancel'); hit(k, v(lv, [1.5, 1.9, 0.6, 1.4]), v(lv, [7, 9, 4, 8]), 'tg.shuilei'); k.fx('fire.burst', 1.2); };
    let seen = ''; c.prop('mine', 22, undefined, left, { follow: 'fish', every: 0.1, pulse: boom, end: (k) => { if (left && fighting(k)) { hit(k, 0.5 * left, 2, 'tg.shuilei'); k.fx('fire.burst', 0.7); left = 0; } } });
    c.damage(0.2, 'tg.shuilei', { tags: [S, 'gadget'] }); c.fx('iron.mark', 1);
  },
  (c) => (c.s.props.some((p) => p.kind === 'mine') || broken(c) ? 0 : moving(c)?.phase === 'tell' ? 0.8 : 0.5),
  (c) => c.s.phase === 'fight' && !c.s.props.some((p) => p.kind === 'mine'), 'iron.mark');

const zilun = gad('tg.zilun', '自鸣轮', ['走马', '八音'], 2, 10, ['pull', 'prop'],
  (lv) => `上满发条，${v(lv, [8, 10, 12, 10])} 秒里它自己往回收线，每秒 ${num(v(lv, [0.7, 0.9, 0.9, 0.7]))} 米，你只管应招；每秒另得 1 点劲。`
    + (lv === 3 ? '走马灯似地转：钩子每秒紧 3、弦韧每秒回 0.5。手忙脚乱时的一口气。' : lv === 4 ? '轮里藏了八音匣，每 2 秒敲一记，各伤 0.2，照着五音走一遍。' : ''),
  (c, lv) => { const d = v(lv, [8, 10, 12, 10]); c.buff('tg.zilun', '自鸣轮', d); let i = 0; c.prop('autoreel', d, { x: c.s.boat.x, y: 1, z: c.s.boat.z }, 1, { follow: 'boat', every: 1, pulse: (k) => { k.jin(1); if (lv === 3) { k.unhook(-3); k.heal(0.5); } if (lv === 4 && i++ % 2 === 0) { hit(k, 0.2, 0, 'tg.zilun'); k.fx('sound.ring', 0.4); } } }); hit(c, 0.35, 0, 'tg.zilun'); c.fx('gold.ring', 0.8); },
  (c) => (c.buffStacks('tg.zilun') || stamLeft(c) < 0.08 ? 0 : hpf(c) < 0.5 || c.s.line.dist > 18 ? 0.7 : 0.45),
  (c) => !c.buffStacks('tg.zilun') && c.s.phase === 'fight', 'gold.ring');

const diting = gad('tg.diting', '地听', ['回声', '诱鸣'], 2, 10, ['sound', 'stance'],
  (lv) => `把大瓮沉下去听：${v(lv, [12, 15, 12, 10])} 秒内它的来意立刻看得清清楚楚，判定窗口 +${pct(v(lv, [0.14, 0.2, 0.14, 0.2]))}，每出一招就被标记 1 层。`
    + (lv === 3 ? '先敲一声等回响：立刻标记 3 层，下一件机关追打伤 0.8、架势 5。' : lv === 4 ? '朝瓮里学它叫唤，骗它马上出一招，还多标记 2 层。' : ''),
  (c, lv) => { const d = v(lv, [12, 15, 12, 10]); if (lv === 4 && moving(c)) return false; c.buff('tg.diting', '地听', d, { mods: { window: { mul: 1 + v(lv, [0.14, 0.2, 0.14, 0.2]) } } }); c.prop('sonar', d, undefined, 1, { follow: 'boat' }); hit(c, 0.35, 2, 'tg.diting'); if (lv === 3) { c.status('mark', 3); c.buff('tg.huisheng', '回声', 10); } if (lv === 4) { c.status('mark', 2); c.provoke(); } c.fx('sound.ring', 1.2); },
  (c) => (c.buffStacks('tg.diting') || broken(c) ? 0 : lvOf(c, 'tg.diting') === 4 && moving(c) ? 0 : 0.55),
  (c) => !c.buffStacks('tg.diting') && c.s.phase === 'fight', 'sound.ring');

const yanshi = ultimate(S, 'tg.yanshi', '偃师献技', 80, 45, ['gadget', 'summon'],
  (lv) => `偃师造的木人登场 ${v(lv, [12, 15])} 秒，唱歌、跳舞、打鱼：每 2.2 秒打一下（伤 0.42、架势 3），其间替你化解 ${v(lv, [1, 2])} 次出招，各件机关补 1 次。穆王看了都怕。`,
  (c, lv) => { const d = v(lv, [12, 15]); c.buff('tg.muniu', '木人', d); let n = v(lv, [1, 2]); c.prop('totem', d, { x: c.s.boat.x, y: 1, z: c.s.boat.z }, 1, { follow: 'boat', every: 0.1, pulse: (k) => { const m = moving(k); if (n && m?.phase === 'act' && m.t > 0.2 && !m.grade && !m.fake && k.interrupt('counter', 'good')) { n--; k.fx('wood.shield', 1); } } }); c.charge('gadget', 1); c.time(0.5, 0.5); c.fx('wood.field', 1.6); },
  (c) => (broken(c) ? 0.5 : 0.62), 'wood.field');

// ───── 被动 ─────
const passives: Passive[] = [
  passive(S, 'tg.yingzhao', '机关应招', (lv) => `替代解：场上有机关时，它发动的招由机关替你化解，每次耗 1 份备料，弦也跟着一震，掉 6 弦韧。每 ${v(lv, [30, 22])} 秒一次。用两次机关得 1 份备料，最多存 3 份。`, {
    tags: ['alt'], bot: { tension: [0.45, 0.78] },
    hooks: { tick(c, _d, lv) { const m = moving(c); if (!m || m.phase !== 'act' || m.grade || m.fake || m.t < Math.min(0.5, m.dur * 0.35) || isTech(m, 'doubt') || c.s.t < (c.mem.cd ?? 0) || m.progress > 0.6 || res(c, 'liao') < 1 || !gadgetsOn(c).length) return; if (c.interrupt('counter', 'good')) { c.hurt(6, 'cost', [S]); spend(c, 'liao', 1); c.mem.cd = c.s.t + v(lv, [30, 22]); c.fx('gold.shield', 1); } } },
  }),
  passive(S, 'tg.beiliao', '备料', (lv) => `鲁大脚说，多带一颗螺丝，少喝一口海水：开场各件机关多 1 次，此后每 ${v(lv, [26, 17])} 秒自己补 1 次。`, { hooks: { start(c) { c.charge('gadget', 1); }, tick(c, dt, lv) { if (fighting(c) && every(c, 'b', dt, v(lv, [26, 17]))) c.charge('gadget', 1); } } }),
  passive(S, 'tg.shangyou', '上油', (lv) => `机关威力 +${pct(v(lv, [0.08, 0.15]))}。`, { mods: (lv) => ({ gadget: { mul: 1 + v(lv, [0.08, 0.15]) } }) }),
  passive(S, 'tg.jiangxin', '匠心', (lv) => `劲攒过 ${v(lv, [70, 55])} 点时，自动拿 ${v(lv, [45, 35])} 点换各件机关 1 次，每 12 秒至多一次。手闲不住的人，劲也别闲着。`, {
    hooks: { tick(c, _d, lv) { if (c.s.phase === 'fight' && c.s.jin >= v(lv, [70, 55]) && !(c.loadout.ult && (c.s.cds[c.s.cds.length - 1]?.t ?? 9) < 8 && c.s.jin < c.loadout.ult.def.cost + 20) && icd(c, 'j', 12)) { c.jin(-v(lv, [45, 35])); c.charge('gadget', 1); c.fx('gold.burst', 0.5); } } },
  }),
  passive(S, 'tg.lianhuan', '连环', (lv) => `${v(lv, [6, 8])} 秒内换着用不同的机关，每换一件机关威力 +${pct(v(lv, [0.06, 0.1]))}，最多 3 层。`, {
    hooks: { skill(c, e, lv) { if (!e.tags.includes('gadget')) return; const h = [...e.id].reduce((a, x) => (a * 31 + x.charCodeAt(0)) % 9973, 7); if (c.mem.l !== h) c.buff('tg.lianhuan', '连环', v(lv, [6, 8]), { mods: { gadget: { mul: 1 + v(lv, [0.06, 0.1]) } }, max: 3 }); c.mem.l = h; } },
  }),
  passive(S, 'tg.huishou', '回收', (lv) => `用完的机关捞回来修修：每次使用有 ${pct(v(lv, [0.16, 0.28]))} 概率不耗次数。`, {
    hooks: { skill(c, e, lv) { if (!e.tags.includes('gadget') || e.tags.includes('ult') || !c.rng.chance(v(lv, [0.16, 0.28]))) return; const i = c.loadout.actives.findIndex((a) => a.def.id === e.id); if (i >= 0) { c.after(0.02, (k) => { k.charge(i, 1); }); c.fx('gold.mark', 0.5); } } },
  }),
  passive(S, 'tg.tiejia', '铁甲', (lv) => `场上每有一件机关，弦受的伤 -${pct(v(lv, [0.05, 0.08]))}（最多三件）。`, { hooks: { modHurt(c, d, lv) { if (d.src !== 'cost' && d.src !== 'debt') d.amount *= 1 - v(lv, [0.05, 0.08]) * Math.min(3, gadgetsOn(c).length); } } }),
  passive(S, 'tg.chazhen', '见缝插针', (lv) => `破势期间机关威力 +${pct(v(lv, [0.15, 0.28]))}；每次破势，各件机关补 1 次。`, { hooks: { break(c) { c.charge('gadget', 1); } } }),
  passive(S, 'tg.qianji', '千机', (lv) => `这一场每用过一次机关，伤害 +${pct(v(lv, [0.006, 0.011]))}，最多 12 层。`, {
    hooks: { skill(c, e, lv) { if (e.tags.includes('gadget')) c.buff('tg.qianji', '千机', 9999, { mods: { power: { mul: 1 + v(lv, [0.006, 0.011]) } }, max: 12 }); } },
  }),
];

const heart = passive(S, 'tg.heart', '机关算尽', () => '机关自己看时机触发，不用你按；每件每场多 1 次，威力 +12%。你专心溜鱼，船自己在打仗。', {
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

export const TIANGONG = pack(S, {
  name: '天工', motto: '巧者劳。但巧者先吃到鱼。', color: '#c49a4c', ink: '#3d2c10',
  desc: '机关不耗劲，按次数用：拆招补零件，接环补零件，换阶段也补零件。会过日子的渔人，船上从不缺一颗螺丝。',
  like: ['chase', 'pluck', 'unwind'], hate: ['give', 'bow', 'still'],
  fear: '撒腿就跑的鱼：机关拴在船上，够不着。会放电的：一受潮就哑火。招式稀疏的也难受，拆不到招就补不了次数。',
  routes: [
    { name: '甩手掌柜', text: '心法全自动，备料、回收管够，千机越打越疼。你只要别断线。', core: ['tg.heart', 'tg.beiliao', 'tg.huishou', 'tg.qianji'] },
    { name: '雷场', text: '子母雷加爆桶，地听·诱鸣骗它出招去踩，每一招都踩在雷上。', core: ['tg.shuilei', 'tg.futong', 'tg.diting', 'tg.lianhuan'] },
    { name: '一炮', text: '机关全攒着，破势那几秒用见缝插针一口气倒出去。', core: ['tg.yupao', 'tg.chazhen', 'tg.jiangxin'] },
  ],
}, core, [futong, yupao, shuilei, zilun, diting], passives, heart, yanshi);
