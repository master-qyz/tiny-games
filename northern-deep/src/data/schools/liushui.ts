// 流水：以退为进。放线积潮，收线时一浪一浪涌回去；让着它，它自己累垮。
import type { FightCtx, Passive } from '../../sim/fight/api';
import { active, add, broken, cool, every, fighting, has, icd, inRed, isTech, lvOf, moving, num, pack, passive, pct, plv, res, spend, telling, ultimate, v } from './_kit';
import { clamp } from '../../core/math';
const S = 'liushui' as const;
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
  id: 'ls.core', name: '入门·潮', school: S, max: 3, tags: ['core'],
  desc: (lv) => `每放出 1 米线积 ${v(lv, [1.5, 1.8, 2.1])} 点潮（上限 100）。收线时潮水涌回去，每 10 点化作伤 ${TIDE.dmg}、拉近 ${TIDE.pull} 米。`,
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
const yinchao = active(S, 'ls.yinchao', '引潮', ['满潮', '退潮'], 20, 8, ['tide'],
  (lv) => ([`凭空引来 ${v(lv, [30, 42])} 点潮，它的冲劲虚 2 层。`, `凭空引来 ${v(lv, [30, 42])} 点潮，它的冲劲虚 2 层。`, '一口气引来 75 点潮，但潮水留不住，每秒退 6 点。引来就得马上用。', '松手让它游出去 8 米，换 56 点潮、虚 3 层。线越长越划算的打法，全靠它。'])[lv - 1]!,
  (c, lv) => {
    add(c, 'chao', v(lv, [30, 42, 75, 56])); c.status('weak', lv === 4 ? 3 : 2);
    if (lv === 3) for (let i = 1; i <= 6; i++) c.after(i, (k) => { spend(k, 'chao', 6); });
    if (lv === 4) c.pull(-8);
    c.fx('water.ring', 0.8);
  },
  (c) => { const l = lvOf(c, 'ls.yinchao'), h = res(c, 'chao'); return h > (l === 3 ? 35 : 60) || (l === 4 && (broken(c) || c.s.line.out > c.s.line.max * 0.8)) ? 0 : l === 3 && broken(c) ? 0.9 : 0.6; }, { fx: 'water.ring' });

const X = { k: [0.031, 0.038, 0.013, 0.036], pull: [0.05, 0.06, 0.02, 0.05] };
const chaoxin = active(S, 'ls.chaoxin', '潮信', ['钱塘', '平潮'], 35, 14, ['tide', 'damage', 'pull'],
  (lv) => (lv === 3 ? `八月十八的潮，分三浪来，隔一秒一浪：每浪每 10 点潮伤 ${num(X.k[2]! * 10)}、架势 3，后浪比前浪高两成。`
    : lv === 4 ? `只涌出一半的潮，每 10 点伤 ${num(X.k[3]! * 10)}，冷却立刻少 7 秒。细水长流，一浪接一浪。`
      : `满江的潮一次打回去：每 10 点潮伤 ${num(v(lv, X.k) * 10)}、拉近 ${num(v(lv, X.pull) * 10)} 米。潮满时最壮观。`),
  (c, lv) => {
    const h = res(c, 'chao'); if (h < 12) return false;
    const n = spend(c, 'chao', lv === 4 ? h / 2 : h), hit = (k: FightCtx, m: number) => { k.damage(0.4 + n * v(lv, X.k) * m, 'ls.chaoxin', { tags: [S, 'skill', 'tide'], crit: 'roll' }); k.pull(n * v(lv, X.pull)); k.fx('water.burst', 0.5 + n / 80); };
    if (lv === 3) for (let i = 0; i < 3; i++) c.after(i, (k) => { hit(k, 1 + 0.2 * i); k.posture(3, 'ls.chaoxin'); }); else hit(c, 1);
    if (lv === 4) cool(c, 'ls.chaoxin', 7);
  },
  (c) => { const h = res(c, 'chao'), l = lvOf(c, 'ls.chaoxin'); return h < 20 ? 0 : clamp((broken(c) ? 0.45 : 0.05) + h / (l === 4 ? 70 : 105)); }, { fx: 'water.burst' });

const suhui = active(S, 'ls.suhui', '溯洄', ['从之', '中坻'], 20, 9, ['pull', 'control'],
  (lv) => `水在它身下打了个转，${v(lv, [4, 5, 6, 5])} 秒内每秒把它往回带 1.1 米、伤 0.25，虚 1 层。`
    + (lv === 3 ? '道阻且长也不要紧：其间放线，它反而会更快地游回来。' : lv === 4 ? '水把它托在当中：正在下潜的招立刻作废，6 秒内再想往深处扎都要先吃 6 点架势伤。' : ''),
  (c, lv) => {
    for (let i = 1; i <= v(lv, [4, 5, 6, 5]); i++) c.after(i, (k) => { k.pull(1.1); k.damage(0.25, 'ls.suhui', { tags: [S, 'skill', 'tide'] }); k.status('weak', 1); });
    if (lv === 3) c.buff('ls.congzhi', '从之', 6);
    if (lv === 4) { c.buff('ls.zhongchi', '中坻', 6); if (has(moving(c), 'deep')) c.interrupt('cancel'); }
    c.fx('water.field', 1);
  },
  (c) => (broken(c) ? 0.1 : has(moving(c), 'deep') && lvOf(c, 'ls.suhui') === 4 ? 0.95 : c.s.line.dist > 10 ? 0.62 : 0.52), { fx: 'water.field' });

const choudao = active(S, 'ls.choudao', '抽刀断水', ['更流', '断流'], 35, 14, ['control', 'tide'],
  (lv) => (lv === 4 ? '不管它出不出招，先把水断了：解开身上所有负面，弦韧 +8，钩子紧 20，缚 3 层。喘口气再说。'
    : `它出招时使：一刀下去，招式断了，水没断，化作 ${v(lv, [30, 40, 22])} 点潮。${lv === 3 ? '而且算你化解了这一招。' : ''}`),
  (c, lv) => {
    if (lv === 4) { for (const b of [...c.s.buffs]) if (b.bad) c.unbuff(b.id); c.heal(8); c.unhook(-20); c.status('snare', 3); c.fx('water.shield', 1); return; }
    const m = moving(c); if (!m || m.grade) return false;
    if (!c.interrupt(lv === 3 ? 'counter' : 'cancel', 'good')) return false;
    add(c, 'chao', v(lv, [30, 40, 22])); c.fx('water.beam', 1);
  },
  (c) => { const m = moving(c), l = lvOf(c, 'ls.choudao'); if (broken(c)) return 0; if (l === 4) return c.s.line.hook > 55 || c.s.line.hp < c.s.line.hpMax * 0.6 || c.s.buffs.some((b) => b.bad) ? 0.8 : 0; return !m || m.grade ? 0 : has(m, 'heavy', 'air', 'tow') ? 0.9 : m.phase === 'act' && m.t > m.dur * 0.6 && m.progress < 0.4 ? 0.85 : 0.35; }, { fx: 'water.beam' });

const haina = active(S, 'ls.haina', '海纳百川', ['归墟', '若谷'], 50, 22, ['guard', 'tide'],
  (lv) => `${v(lv, [5, 7, 7, 7])} 秒里，弦受的伤七成被海收下，到点化作潮（每点伤 1.5 潮），并先送你 ${v(lv, [25, 32, 25, 25])} 点潮、伤 1.4。`
    + (lv === 3 ? '到点时归墟倒灌：收下的越多炸得越狠，最高伤 6，再拉近 4 米。' : lv === 4 ? '到点时虚怀若谷：还你 4 点弦韧，外加收下的三成五，最多 18。' : ''),
  (c, lv) => { c.buff('ls.haina', '海纳百川', v(lv, [5, 7, 7, 7])); add(c, 'chao', v(lv, [25, 32, 25, 25])); c.damage(1.4, 'ls.haina', { tags: [S, 'skill'] }); c.fx('water.shield', 1.3); },
  (c) => { const m = moving(c); return broken(c) ? 0.05 : has(m, 'heavy') ? 0.9 : c.s.line.hp < c.s.line.hpMax * 0.5 ? 0.75 : m ? 0.5 : 0.2; }, { fx: 'water.shield' });

const tianshang = ultimate(S, 'ls.tianshang', '天上来', 80, 45, ['tide', 'pull'],
  (lv) => `黄河之水灌 ${v(lv, [7, 9])} 秒：潮一直往上涨，不收线也照样涌，像有四双手在替你收。它跑不远，冲劲虚 5 层。`,
  (c, lv) => { const d = v(lv, [7, 9]); c.buff('ls.tianshang', '天上来', d, { mods: { reel: { mul: 1.3 } } }); add(c, 'chao', 40); c.status('weak', 5); for (let i = 1; i <= d; i++) c.after(i, (k) => { k.damage(0.32, 'ls.tianshang', { tags: [S, 'ult', 'tide'] }); if (i % 3 === 0) k.status('weak', 3); }); c.time(0.5, 0.5); c.fx('water.rain', 2); },
  (c) => (broken(c) ? 0.9 : 0.5), 'water.rain');

// ───── 被动 ─────
const passives: Passive[] = [
  passive(S, 'ls.yirang', '以让代解', (lv) => `替代解：横切、扎底、吐纳、缠礁这几类招，放线让它过去也算拆中（发动段放线六成以上）；只是前兆里得先住一住手，一路放着不停的不算让。它扑个空，伤 ${v(lv, [0.6, 0.9])}。${lv > 1 ? '另得 14 点潮、4 点劲。' : ''}`, {
    tags: ['alt'], bot: { give: 0.4 },
    hooks: {
      // 让，是看见它来了才让：前兆里收过手，发动时再放才算
      tick(c) { const m = telling(c); if (m && !giving(c) && isTech(m, 'oppose', 'hoist', 'breath', 'arc', 'pump') && !has(m, 'fake') && !m.alts?.includes('give')) (m.alts ??= []).push('give'); },
      judge(c, e, lv) { if (e.via !== 'give' || e.grade === 'miss' || e.m.tech === 'give') return; c.damage(v(lv, [0.6, 0.9]), 'ls.yirang', { tags: [S] }); if (lv > 1) { add(c, 'chao', 14); c.jin(4); } },
    },
  }),
  passive(S, 'ls.xuchao', '蓄潮', (lv) => `放线积潮 +${pct(v(lv, [0.3, 0.55]))}，开场就带着 ${v(lv, [20, 40])} 点潮。`, { hooks: { start(c, lv) { add(c, 'chao', v(lv, [20, 40])); } } }),
  passive(S, 'ls.shuidi', '水滴石穿', (lv) => `只要不碰满区，每 3 秒添一滴，每滴伤害 +${pct(v(lv, [0.02, 0.035]))}，最多 8 滴。进一次满区，掉三滴。`, {
    hooks: {
      tick(c, dt, lv) { if (c.s.phase !== 'fight' || inRed(c) || c.s.line.zone === 'slack') return; if (every(c, 'd', dt, 3)) c.buff('ls.shuidi', '水滴石穿', 999, { mods: { power: { mul: 1 + v(lv, [0.02, 0.035]) } }, max: 8 }); },
      zone(c, e, lv) { if (e.to !== 'red' || !icd(c, 'z', 1.5)) return; const n = c.buffStacks('ls.shuidi'); if (n) { c.unbuff('ls.shuidi'); if (n > 3) c.buff('ls.shuidi', '水滴石穿', 999, { mods: { power: { mul: 1 + v(lv, [0.02, 0.035]) } }, stacks: n - 3, max: 8 }); } },
    },
  }),
  passive(S, 'ls.rou', '柔能克刚', (lv) => `弦在柔区也磨得动它：每秒伤 ${v(lv, [0.22, 0.38])}，每秒再得 ${v(lv, [0.8, 1.5])} 点劲。`, {
    bot: { tension: [0.3, 0.62] },
    hooks: { tick(c, dt, lv) { if (c.s.phase === 'fight' && c.s.line.zone === 'loose' && every(c, 'r', dt, 0.5)) { c.damage(v(lv, [0.22, 0.38]) / 2, 'ls.rou', { tags: [S] }); c.jin(v(lv, [0.8, 1.5]) / 2); } } },
  }),
  passive(S, 'ls.yiyi', '以逸待劳', (lv) => `一口气放线满 1 秒后，每再放 0.8 秒它就虚 1 层、你得 ${v(lv, [1.5, 3])} 点劲。它跑得越欢，你越清闲。`, {
    hooks: { tick(c, dt, lv) { if (!giving(c)) { c.mem.g = 0; return; } c.mem.g = (c.mem.g ?? 0) + dt; if (c.mem.g > 1 && every(c, 'e', dt, 0.8)) { c.status('weak', 1); c.jin(v(lv, [1.5, 3])); } } },
  }),
  passive(S, 'ls.huitou', '回头浪', (lv) => `拆中「让」类的招或拿到完美后 4 秒内，收线 +${pct(v(lv, [0.22, 0.4]))}，潮水涌得快一倍，另得 ${v(lv, [5, 9])} 点潮。`, {
    hooks: { counter(c, e, lv) { if (e.tech === 'give' || e.grade === 'perfect') { c.buff('ls.huitou', '回头浪', 4, { mods: { reel: { mul: 1 + v(lv, [0.22, 0.4]) } } }); add(c, 'chao', v(lv, [5, 9])); } } },
  }),
  passive(S, 'ls.runwu', '润物无声', (lv) => `潮在 30 点以上时，弦韧每秒回 ${v(lv, [0.35, 0.6])}，脱钩每秒少 ${v(lv, [1, 2])}。`, {
    hooks: { tick(c, dt, lv) { if (c.s.phase === 'fight' && res(c, 'chao') >= 30 && every(c, 'h', dt, 1)) { c.heal(v(lv, [0.35, 0.6])); c.unhook(-v(lv, [1, 2])); } } },
  }),
  passive(S, 'ls.yuanliu', '源远流长', (lv) => `弦长上限 +${v(lv, [20, 40])} 米。它离船 10 米以外，每再远 8 米伤害 +${pct(v(lv, [0.035, 0.06]))}，最多 8 段。放长线，真的能钓大鱼。`, {
    mods: (lv) => ({ lineLen: { add: v(lv, [20, 40]) } }),
    hooks: { modDamage(c, d, lv) { d.inc += v(lv, [0.035, 0.06]) * clamp((c.s.line.dist - 10) / 8, 0, 8); } },
  }),
  passive(S, 'ls.houlang', '后浪', (lv) => `用潮的技能放完后，2 秒内退回 ${v(lv, [12, 22])} 点潮，下一次放线积潮前先涌一小浪，伤 ${v(lv, [0.35, 0.65])}。`, {
    hooks: { skill(c, e, lv) { if (e.tags.includes('tide') && e.tags.includes(S)) c.after(2, (k) => { add(k, 'chao', v(lv, [12, 22])); k.damage(v(lv, [0.35, 0.65]), 'ls.houlang', { tags: [S, 'tide'] }); k.fx('water.trail', 0.5); }); } },
  }),
];
const heart = passive(S, 'ls.heart', '上善若水', () => '放线也是在打它：只要弦没松，放线时每秒伤 1.1，积潮再多四成。它每多跑一步，就多累一分。', {
  tags: ['heart'], max: 1, bot: { give: 0.55, tension: [0.3, 0.66] },
  hooks: { tick(c, dt) { if (fighting(c) && giving(c) && c.s.line.zone !== 'slack' && every(c, 'g', dt, 0.5)) c.damage(0.55, 'ls.heart', { tags: [S, 'tide'] }); } },
});

export const LIUSHUI = pack(S, {
  name: '流水', motto: '抽刀断水水更流。', color: '#3f9fb5', ink: '#123c47',
  desc: '以退为进。放线积「潮」，收线时一浪一浪涌回去。它越想跑，你手里的潮越满。',
  like: ['give', 'oppose'], hate: ['pluck', 'pump', 'chase'],
  fear: '冲船和贴底：它不往外跑，就没有潮可积。遇上小鱼，潮还没涨它先上船了。',
  routes: [
    { name: '远线', text: '退潮把鱼放到五十米开外，源远流长吃满八段，上善若水边放边磨，一次也不急着收。', core: ['ls.yinchao', 'ls.yuanliu', 'ls.yiyi', 'ls.heart'] },
    { name: '潮涌', text: '满潮引来就打出去，后浪补，回头浪加速，破势时三浪钱塘拍在白肚皮上。', core: ['ls.yinchao', 'ls.chaoxin', 'ls.houlang', 'ls.huitou'] },
    { name: '以伤养潮', text: '海纳百川专等重招，挨的打全变成潮；若谷回弦，归墟回敬。', core: ['ls.haina', 'ls.runwu', 'ls.choudao'] },
  ],
}, core, [yinchao, chaoxin, suhui, choudao, haina], passives, heart, tianshang);
