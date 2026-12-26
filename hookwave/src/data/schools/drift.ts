// 乘风：船也是武器。借风、抛锚、抢上风，把鱼的拖力原样还给它。
import type { FightCtx, Passive } from '../../sim/fight/api';
import { active, add, broken, cool, every, fighting, has, icd, isTech, lvOf, moving, num, pack, passive, pct, plv, res, spend, ultimate, v, windAlong, windPow } from './_kit';
import { clamp } from '../../core/math';
const S = 'drift' as const;
const locked = (c: FightCtx) => c.buffStacks('cf.qi') > 0 || c.buffStacks('cf.wanli') > 0;

const core: Passive = {
  id: 'cf.core', name: '入门·风势', school: S, max: 3, tags: ['core'],
  desc: (lv) => `顺着风的方向倾竿就能借到风，攒「风势」（上限 100）；船被拖着跑时攒得更快。每 10 点风势伤害 +${pct(v(lv, [0.009, 0.0115, 0.014]))}。没风的海里，也按六级风算。`,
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
const jiefeng = active(S, 'cf.jiefeng', '借风', ['东风', '草船'], 20, 8, ['wind', 'pull'],
  (lv) => `向老天借一阵风：风势 +${v(lv, [16, 22, 18, 18])}，船顺势靠过去，3 秒里把线收回 ${num(3 * v(lv, [1, 1.3, 1.1, 1.1]))} 米，风刃伤 ${v(lv, [0.8, 1, 0.7, 0.8])}。`
    + (lv === 3 ? '万事俱备：风里带火，灼 3 层；风势过六成时灼 6 层。' : lv === 4 ? '草船借箭：6 秒内失手只伤一半，每挨一下白得 10 点劲，还把箭射回去，伤 0.8。' : ''),
  (c, lv) => { add(c, 'feng', v(lv, [16, 22, 18, 18])); c.damage(v(lv, [0.8, 1, 0.7, 0.8]), 'cf.jiefeng', { tags: [S, 'skill'] }); for (let i = 1; i <= 3; i++) c.after(i, (k) => { k.pull(v(lv, [1, 1.3, 1.1, 1.1])); }); c.boat({ thrust: 1 }); if (lv === 3) c.status('burn', res(c, 'feng') >= 60 ? 6 : 3); if (lv === 4) c.buff('cf.caochuan', '草船', 6); c.fx('wind.trail', 1); },
  (c) => (broken(c) ? 0.3 : lvOf(c, 'cf.jiefeng') === 4 && has(moving(c), 'heavy') ? 0.9 : 0.58), { fx: 'wind.trail' });

const paomao = active(S, 'cf.paomao', '抛锚', ['勒马', '走锚'], 35, 14, ['anchor', 'control', 'damage'],
  (lv) => `锚一沉，船钉在海上 ${v(lv, [5, 6, 5, 9])} 秒：它拖不动你，每一分冲劲都由它自己吃回去，游得越快伤得越重。`
    + (lv === 3 ? '赶在它狂奔的时候下锚，当场勒住，算你化解，再伤架势 6。' : lv === 4 ? '锚爪拖着海底走：时间更长，每秒另缚它一下，慢慢把它磨停。' : `另伤架势 ${v(lv, [4, 6])}。`),
  (c, lv) => {
    const d = v(lv, [5, 6, 5, 9]); c.buff('cf.mao', '抛锚', d); c.prop('anchor', d, { x: c.s.boat.x, y: -3, z: c.s.boat.z }, 1, { follow: 'boat', every: 3, pulse: (k) => { if (lv === 4) k.status('snare', 1); } });
    const m = moving(c); if (lv === 3) { if (m && !m.grade && (isTech(m, 'give', 'steer') || m.def.anim === 'dash')) c.interrupt('counter', 'good'); c.posture(6, 'cf.paomao'); } else if (lv < 3) c.posture(v(lv, [4, 6]), 'cf.paomao');
    c.damage(0.5, 'cf.paomao', { tags: [S, 'skill'] }); c.fx('iron.chain', 1);
  },
  (c) => { const m = moving(c); return broken(c) || c.buffStacks('cf.mao') ? 0 : isTech(m, 'give', 'steer') ? 0.95 : m ? 0.55 : 0.3; }, { fx: 'iron.chain' });

const qiangshang = active(S, 'cf.qiangshang', '抢上风', ['之字', '顺风旗'], 20, 9, ['wind', 'stance'],
  (lv) => `一舵打满，抢到上风头：${v(lv, [5, 6, 5, 9])} 秒内判定窗口 +${pct(v(lv, [0.15, 0.2, 0.15, 0.1]))}，风势 +${v(lv, [16, 22, 16, 14])}、伤 0.6。`
    + (lv === 3 ? '之字抢风：其间每拆中一招，风势再 +15、伤 0.6，冷却少 3 秒。' : lv === 4 ? '桅顶的旗怎么飘都是顺风：其间风势自己往上涨，不挑方向。' : ''),
  (c, lv) => { const d = v(lv, [5, 6, 5, 9]); c.buff(lv === 4 ? 'cf.qi' : lv === 3 ? 'cf.zhi' : 'cf.shang', lv === 4 ? '顺风旗' : lv === 3 ? '之字' : '上风', d, { mods: { window: { mul: 1 + v(lv, [0.15, 0.2, 0.15, 0.1]) }, control: { mul: 1.2 } } }); add(c, 'feng', v(lv, [16, 22, 16, 14])); c.damage(0.6, 'cf.qiangshang', { tags: [S, 'skill'] }); c.boat({ turn: 1, thrust: 0.6 }); c.fx('wind.ring', 0.8); },
  (c) => (broken(c) || c.buffStacks('cf.qi') ? 0 : moving(c)?.phase === 'tell' ? 0.75 : res(c, 'feng') < 40 ? 0.6 : 0.3), { fx: 'wind.ring' });

const O = { k: [0.027, 0.033, 0.025, 0.03], b: [1.1, 1.4, 1.2, 1.1] };
const pobang = active(S, 'cf.pobang', '长风破浪', ['冲角', '顺势'], 35, 14, ['wind', 'damage', 'pull'],
  (lv) => `直挂云帆，一头扎过去：放掉全部风势，伤 ${v(lv, O.b)}，每 10 点风势再加 ${num(v(lv, O.k) * 10)}，拉近 ${lv === 1 ? 4 : 6} 米。`
    + (lv === 3 ? '船头包了铁：它离船 12 米以内时直接撞上去，再伤架势 12。' : lv === 4 ? '正被它拖着跑，就借它的势：威力 ×1.5，风势还能剩四成。' : ''),
  (c, lv) => {
    const tow = c.s.boat.towed || has(moving(c), 'tow') || c.s.line.reelSpeed < -3, n = spend(c, 'feng'), close = c.s.line.dist <= 12;
    c.damage((v(lv, O.b) + n * v(lv, O.k)) * (lv === 4 && tow ? 1.5 : 1), 'cf.pobang', { tags: [S, 'skill'], crit: 'roll' }); c.pull(lv === 1 ? 4 : 6); c.boat({ thrust: 2 });
    if (lv === 3 && close && !broken(c)) { c.posture(12, 'cf.pobang'); c.fx('wood.burst', 1.2); }
    if (lv === 4 && tow) add(c, 'feng', n * 0.4); c.fx('wind.beam', 0.6 + n / 80);
  },
  (c) => { const f = res(c, 'feng'), l = lvOf(c, 'cf.pobang'); return f < 25 ? 0 : clamp((broken(c) ? 0.5 : 0.05) + f / 130 + (l === 4 && c.s.boat.towed ? 0.3 : 0) + (l === 3 && c.s.line.dist <= 12 ? 0.2 : 0)); }, { fx: 'wind.beam' });

const updraft = active(S, 'cf.updraft', '扶摇', ['九万里', '羊角'], 50, 22, ['wind', 'damage', 'control'],
  (lv) => (lv === 4 ? '羊角风钉在它身上 9 秒：每秒伤 0.42、风势 +4，它始终浮在上层，扎不下去。' : `抟扶摇而上：一柱旋风把它从水里卷起来，伤 ${v(lv, [3.4, 4.2, 2.6])}，正下潜的招当场作废。`)
    + (lv === 3 ? '卷到半空：它被迫跃水，你的窗口宽四成。落水那一下顿准了，算你九万里。' : ''),
  (c, lv) => {
    if (has(moving(c), 'deep')) c.interrupt('cancel');
    if (lv === 4) { c.buff('cf.yangjiao', '羊角', 9); for (let i = 1; i <= 9; i++) c.after(i, (k) => { k.damage(0.42, 'cf.updraft', { tags: [S, 'skill'] }); add(k, 'feng', 4); if (moving(k)?.phase === 'tell' && has(moving(k), 'deep')) k.interrupt('cancel'); if (i % 3 === 1) k.fx('wind.field', 1); }); return; }
    c.damage(v(lv, [3.4, 4.2, 2.6]), 'cf.updraft', { tags: [S, 'skill'], crit: 'roll' }); if (!broken(c)) c.posture(lv === 1 ? 5 : 7, 'cf.updraft');
    if (lv === 3) { c.buff('cf.jiuwan', '九万里', 5, { mods: { window: { mul: 1.4 }, posture: { mul: 1.35 } } }); if (!moving(c) && !broken(c)) c.provoke('leap'); }
    c.fx('wind.field', 1.8);
  },
  (c) => { const l = lvOf(c, 'cf.updraft'); return has(moving(c), 'deep') && !broken(c) ? 0.9 : l === 3 ? (moving(c) ? 0 : broken(c) ? 0.6 : 0.7) : broken(c) ? 0.9 : 0.42; }, { fx: 'wind.field' });

const wanli = ultimate(S, 'cf.wanli', '大块噫气', 80, 45, ['wind', 'pull'],
  (lv) => `夫大块噫气，其名为风。${v(lv, [8, 10])} 秒长风不歇：风势常满，每秒伤 ${v(lv, [0.55, 0.65])}、收回 1 米，判定窗口 +15%。`,
  (c, lv) => { const d = v(lv, [8, 10]); c.buff('cf.wanli', '大块噫气', d, { mods: { window: { mul: 1.15 } } }); add(c, 'feng', 100); for (let i = 1; i <= d; i++) c.after(i, (k) => { k.damage(v(lv, [0.55, 0.65]), 'cf.wanli', { tags: [S, 'ult'] }); k.pull(1); }); c.boat({ thrust: 2 }); c.time(0.5, 0.5); c.fx('wind.field', 2.5); },
  (c) => (broken(c) ? 0.9 : 0.55), 'wind.field');

// ───── 被动 ─────
const passives: Passive[] = [
  passive(S, 'cf.yichuan', '以船代竿', (lv) => `替代解：横切、缠礁、冲船这几类招，不动竿也行，打舵让船头跟住它就算拆中。${lv > 1 ? '判定宽两成，拆中得 12 点风势、架势 +3。' : ''}`, {
    tags: ['alt'], bot: { wind: true },
    hooks: {
      move(_c, m, lv) { if (isTech(m, 'oppose', 'arc', 'chase', 'unwind') && !has(m, 'fake')) { (m.alts ??= []).push('steer'); if (lv > 1) m.ease = Math.max(m.ease ?? 1, 1.2); } },
      judge(c, e, lv) { if (lv > 1 && e.via === 'steer' && e.grade !== 'miss') { add(c, 'feng', 12); c.posture(3, 'cf.yichuan'); } },
    },
  }),
  passive(S, 'cf.zhangfan', '张帆', (lv) => `风势攒得快 ${pct(v(lv, [0.3, 0.55]))}，开场自带 ${v(lv, [20, 40])} 点。`, { hooks: { start(c, lv) { add(c, 'feng', v(lv, [20, 40])); } } }),
  passive(S, 'cf.wenduo', '稳舵', (lv) => `船更稳（船稳 +${pct(v(lv, [0.2, 0.4]))}），触礁的伤减半，失手的弦伤 -${pct(v(lv, [0.18, 0.3]))}；弦强 +${pct(v(lv, [0.04, 0.07]))}，竿的缓冲 +${pct(v(lv, [0.08, 0.15]))}。`, {
    mods: (lv) => ({ tow: { mul: 1 + v(lv, [0.2, 0.4]) }, strength: { mul: 1 + v(lv, [0.04, 0.07]) }, elastic: { mul: 1 + v(lv, [0.08, 0.15]) } }), hooks: { modHurt(_c, d, lv) { if (d.src === 'crash') d.amount *= 0.5; else if (d.src === 'miss') d.amount *= 1 - v(lv, [0.18, 0.3]); } },
  }),
  passive(S, 'cf.zuofeng', '坐北朝南', (lv) => `占住风水：风势过半时伤害 +${pct(v(lv, [0.05, 0.09]))}，收线 +${pct(v(lv, [0.06, 0.12]))}。`, {
    hooks: { modDamage(c, d, lv) { if (res(c, 'feng') >= 50) d.inc += v(lv, [0.05, 0.09]); }, tick(c, _d, lv) { if (res(c, 'feng') >= 50 && icd(c, 'b', 0.9)) c.buff('cf.zuofeng', '坐北朝南', 1.2, { mods: { reel: { mul: 1 + v(lv, [0.06, 0.12]) } } }); } },
  }),
  passive(S, 'cf.shunshou', '搭便船', (lv) => `它拖着你跑的时候，你就当搭便船：每秒得 ${v(lv, [1.5, 2.6])} 点劲、回 ${v(lv, [0.8, 1.4])} 弦韧。其余时候船每被拽动一下，也有四成。`, {
    hooks: { tick(c, dt, lv) { if (c.s.phase !== 'fight') return; const k = c.s.boat.towed ? 1 : c.s.boat.speed > 0.6 || c.s.line.reelSpeed < -1.5 ? 0.4 : 0; if (k && every(c, 't', dt, 1)) { c.jin(v(lv, [1.5, 2.6]) * k); c.heal(v(lv, [0.8, 1.4]) * k); } } },
  }),
  passive(S, 'cf.jiezhuang', '借撞', (lv) => `船和它、它和礁石，撞上了都算你的：伤架势 ${v(lv, [9, 15])}、伤 ${v(lv, [0.6, 1])}。冲船与让线类的招拆中时，也有五成。`, {
    hooks: { crash(c, _e, lv) { if (icd(c, 'c', 1.5)) { c.posture(v(lv, [9, 15]), 'cf.jiezhuang'); c.damage(v(lv, [0.6, 1]), 'cf.jiezhuang', { tags: [S] }); c.fx('wood.burst', 1); } }, counter(c, e, lv) { if (e.tech === 'chase' || e.tech === 'give' || e.tech === 'steer') { c.posture(v(lv, [9, 15]) * 0.5, 'cf.jiezhuang'); c.damage(v(lv, [0.6, 1]) * 0.5, 'cf.jiezhuang', { tags: [S] }); } } },
  }),
  passive(S, 'cf.fengtou', '出风头', (lv) => `拆中的那一刻若正顺着风倾竿，追加伤 ${v(lv, [0.25, 0.42])}、架势 ${v(lv, [2, 3.5])}；没顺风也有一半。`, {
    hooks: { counter(c, _e, lv) { const k = windAlong(c) > 0.3 ? 1 : 0.5; c.damage(v(lv, [0.25, 0.42]) * k, 'cf.fengtou', { tags: [S] }); c.posture(v(lv, [2, 3.5]) * k, 'cf.fengtou'); } },
  }),
  passive(S, 'cf.liezi', '列子御风', (lv) => `风势满 100 时泠然而起，${v(lv, [6, 9])} 秒内冷却恢复 +25%、劲的获取 +20%、伤害 +${pct(v(lv, [0.06, 0.1]))}。每 14 秒一次，不耗风势。`, {
    hooks: { tick(c, _d, lv) { if (res(c, 'feng') >= 99.5 && fighting(c) && icd(c, 'l', 14)) { c.buff('cf.liezi', '御风', v(lv, [6, 9]), { mods: { cdr: { mul: 1.25 }, jinGain: { mul: 1.2 }, power: { mul: 1 + v(lv, [0.06, 0.1]) } } }); c.fx('wind.ring', 1.2); } } },
  }),
  passive(S, 'cf.qingping', '青萍之末', (lv) => `风起于青萍之末：每不失手满 5 秒，伤害 +${pct(v(lv, [0.016, 0.027]))}，最多 7 层。失手一次散三层。`, {
    hooks: {
      tick(c, dt, lv) { if (c.s.phase === 'fight' && every(c, 'q', dt, 5)) c.buff('cf.qingping', '青萍', 9999, { mods: { power: { mul: 1 + v(lv, [0.016, 0.027]) } }, max: 7 }); },
      fail(c, _e, lv) { const n = c.buffStacks('cf.qingping'); c.mem.q = 0; c.unbuff('cf.qingping'); if (n > 3) c.buff('cf.qingping', '青萍', 9999, { mods: { power: { mul: 1 + v(lv, [0.016, 0.027]) } }, stacks: n - 3, max: 7 }); },
    },
  }),
];

const heart = passive(S, 'cf.heart', '御六气', () => '乘天地之正，御六气之辩：你和它之间只要距离在变，不论谁拽谁，每秒每变一米就伤 0.07（最多算 12 米）。它跑得越快、你收得越快，它越疼。', {
  tags: ['heart'], max: 1, bot: { wind: true, tension: [0.42, 0.8] },
  hooks: { tick(c, dt) { const d = c.s.line.dist, sp = c.mem.d === undefined ? 0 : clamp(Math.abs(d - c.mem.d) / Math.max(1e-3, dt), 0, 12); c.mem.d = d; if (!fighting(c)) return; c.mem.s = (c.mem.s ?? 0) + sp * 0.07 * dt; if (c.mem.s >= 0.25) { c.damage(c.mem.s, 'cf.heart', { tags: [S, 'heart'] }); c.mem.s = 0; } } },
});

export const DRIFT = pack(S, {
  name: '乘风', motto: '若夫乘天地之正，而御六气之辩。', color: '#7fb5a5', ink: '#1c3a35',
  desc: '船也是武器。顺着风倾竿攒「风势」，被拖着跑时更是求之不得；下一次锚，它冲得多猛就疼得多狠。',
  like: ['give', 'steer', 'chase'], hate: ['pluck', 'pump', 'still'],
  fear: '贴底、藏洞、缩壳：它不动，风就没处使。',
  routes: [
    { name: '逐浪', text: '专挑会跑的大鱼。搭便船一路蹭劲，顺势的长风破浪借它的力打它。', core: ['cf.shunshou', 'cf.pobang', 'cf.jiezhuang', 'cf.heart'] },
    { name: '满帆', text: '张帆、顺风旗把风势顶满不放，列子御风与坐北朝南全程在线，青萍越吹越大。', core: ['cf.zhangfan', 'cf.qiangshang', 'cf.liezi', 'cf.qingping'] },
    { name: '钉海', text: '走锚加羊角，让它原地打转；想跑，勒马伺候。', core: ['cf.paomao', 'cf.updraft', 'cf.wenduo'] },
  ],
}, core, [jiefeng, paomao, qiangshang, pobang, updraft], passives, heart, wanli);
