// 百鳞：役鱼上阵。撕咬、护线、合唱；连钓里被吃掉的活饵化作鱼灵，继续替你打。
import type { FightCtx, Passive } from '../../sim/fight/api';
import type { Clan, SpeciesId } from '../../core/types';
import { SPECIES } from '../species';
import { absorb, active, add, broken, every, fighting, hpf, icd, isTech, lvOf, moving, pack, passive, pct, plv, res, spend, stamLeft, ultimate, v, has } from './_kit';
const S = 'bailin' as const;
export const clans = (c: FightCtx) => new Set(c.s.companions.map((x) => x.clan)).size;
/** 让 n 条役鱼各出一手（按场上次序轮着来） */
export const sic = (c: FightCtx, n = 1, act: 'bite' | 'guard' | 'sing' = 'bite', not?: string) => { const l = c.s.companions.filter((x) => x.uid !== not); let k = 0; for (let i = 0; i < Math.min(n, l.length); i++) { c.mem.turn = ((c.mem.turn ?? 0) + 1) % l.length; k += c.order(l[c.mem.turn]!.uid, act); } return k; };
/** 每个族类挑一条代表，唤鱼灵时用；优先中等体型 */
const envoy = (cl: Clan): SpeciesId | undefined => SPECIES.filter((s) => s.clan === cl && s.tier <= 6).sort((a, b) => b.tier - a.tier)[0]?.id;
const ghost = (c: FightCtx, sp: SpeciesId, dur: number, lv = 5) => { const g = c.summon({ sp, dur, lv, ghost: true }); if (g) c.fx('spirit.ring', 0.8); return g; };

const core: Passive = {
  id: 'bl.core', name: '入门·默契', school: S, max: 3, tags: ['core'],
  desc: (lv) => `役鱼每出一次手、你每拆一招，攒 1 层默契；满 8 层全体齐上一口。挤在一块儿咬，每口会轻些，缓几秒就好；鱼多线乱，失手的弦伤 +35%；它缩壳、贴底、放电、吞吐时，役鱼不敢近身，口劲只剩三成五，失势的那一阵也只敢咬六成；得势时反过来，口劲再添两成半。没带役鱼时，也有一条沙丁的鱼灵跟着你。接环时，被吃掉的活饵化作鱼灵助战 ${v(lv, [20, 28, 36])} 秒。`,
  bot: { tension: [0.45, 0.78] },
  hooks: {
    start(c) { if (!c.loadout.companions.length) ghost(c, 'shading', 9999, 4); },
    companion(c, e) {
      if (c.depth <= 1) add(c, 'mo', 1);
      if (c.buffStacks('bl.yumo')) c.heal(1);
      if (c.buffStacks('bl.sihao') && e.act === 'bite') c.status('bleed', 1);
    },
    counter(c) { add(c, 'mo', 1); },
    tick(c, dt) {
      if (fighting(c) && res(c, 'mo') >= 8 && icd(c, 'all', 2)) { spend(c, 'mo'); c.order('all', 'bite'); c.fx('spirit.burst', 1); }
      if (c.buffStacks('bl.wanyu') && every(c, 'w', dt, 1.6)) c.order('all', 'bite');
    },
    modDamage(c, d) { if (d.src.startsWith('comp:') && isTech(moving(c), 'pluck', 'pump', 'still', 'breath')) d.more *= 0.35; else if (d.src.startsWith('comp:') && c.buffStacks('shi.down')) d.more *= 0.6; else if (d.src.startsWith('comp:') && c.buffStacks('shi.up')) d.more *= 1.25; },
    chain(c, e, lv) { ghost(c, e.eaten.id, plv(c, 'bl.fanbu') ? 9999 : v(lv, [20, 28, 36]), 5 + 3 * plv(c, 'bl.fanbu')); },
    modHurt(c, d) {
      if (d.src === 'miss') d.amount *= 1.35;
      if (d.src === 'cost' || d.src === 'debt' || !c.buffStacks('bl.yuli')) return;
      const k = absorb(d, c.mem.sh ?? 0); c.mem.sh = (c.mem.sh ?? 0) - k; if (k > 1) c.mem.hit = 1;
    },
    skill(c, e) { if (e.id === 'bl.yuli') c.mem.sh = v(lvOf(c, 'bl.yuli') || 2, [22, 28, 24, 32]); },
  },
};
const base = core.hooks!.tick!;
core.hooks!.tick = (c, dt, lv) => {
  base(c, dt, lv);
  if (c.mem.hit) { c.mem.hit = 0; const l = lvOf(c, 'bl.yuli'); if (l === 3) sic(c, 2); if (l === 4) c.jin(4); if ((c.mem.sh ?? 0) <= 0.01) c.unbuff('bl.yuli'); }
};

// ───── 主动 ─────
const haoling = active(S, 'bl.haoling', '号令', ['撕咬', '合围'], 20, 8, ['companion', 'damage'],
  (lv) => `竿梢一点，役鱼齐上：全体立刻出手一次，另伤 ${v(lv, [0.8, 1, 0.8, 0.7])}。`
    + (lv === 3 ? '6 秒内它们每咬一口都见血，流血 1 层。' : lv === 4 ? '四面围住不让走：缚 2 层，默契 +3。' : ''),
  (c, lv) => { c.damage(v(lv, [0.8, 1, 0.8, 0.7]), 'bl.haoling', { tags: [S, 'skill', 'companion'] }); if (lv === 3) c.buff('bl.sihao', '撕咬', 6); c.order('all', 'bite'); if (lv === 4) { c.status('snare', 2); add(c, 'mo', 3); } c.fx('spirit.trail', 1); },
  (c) => (broken(c) ? 0.95 : 0.4 + 0.12 * c.s.companions.length), { fx: 'spirit.trail' });

const yuli = active(S, 'bl.yuli', '鱼丽阵', ['反噬', '衔枚'], 35, 14, ['companion', 'guard'],
  (lv) => `先偏后伍，伍承弥缝。鱼群护住弦，10 秒内替你挡下共 ${v(lv, [22, 28, 24, 32])} 点弦伤。`
    + (lv === 3 ? '每挡一下，就有两条役鱼咬回去。' : lv === 4 ? '衔枚疾走，不出声地扛：每挡一下得 4 点劲。' : ''),
  (c) => { c.buff('bl.yuli', '鱼丽阵', 10); c.order('all', 'guard'); c.fx('spirit.shield', 1.2); },
  (c) => (c.buffStacks('bl.yuli') || broken(c) ? 0 : has(moving(c), 'heavy') ? 0.9 : hpf(c) < 0.65 ? 0.7 : moving(c) ? 0.45 : 0.2), { fx: 'spirit.shield' });

const xiangru = active(S, 'bl.xiangru', '相濡以沫', ['相忘', '同泉'], 35, 16, ['companion', 'heal'],
  (lv) => (lv === 3 ? '相濡以沫，不如相忘于江湖：散尽默契，每层回 1.6 弦韧、2.5 点劲。攒满了再说再见。' : lv === 4 ? '泉涸，鱼相与处于陆。先回 3 点弦韧，10 秒内役鱼每出一次手，再替你润 1 点。' : `它们吐着泡沫把弦润了一遍：弦韧 +${v(lv, [9, 12])}，脱钩 -${v(lv, [10, 16])}，默契 +2。`),
  (c, lv) => { if (lv === 3) { const n = spend(c, 'mo'); if (n < 2) return false; c.heal(n * 1.6); c.jin(n * 2.5); } else if (lv === 4) { c.heal(3); c.buff('bl.yumo', '同泉', 10); } else { c.heal(v(lv, [9, 12])); c.unhook(-v(lv, [10, 16])); add(c, 'mo', 2); } c.fx('spirit.rain', 0.8); },
  (c) => { const h = hpf(c); if (h > 0.85) return 0; return lvOf(c, 'bl.xiangru') === 3 ? (res(c, 'mo') >= 6 ? 1.05 - h * 0.6 : 0) : 1.1 - h; }, { fx: 'spirit.rain' });

const yinling = active(S, 'bl.yinling', '唤影', ['双影', '借魂'], 35, 16, ['companion', 'summon'],
  (lv) => (lv === 3 ? '唤出它的两道影子，各助战 9 秒。它被自己咬得很困惑。' : lv === 4 ? '唤回上一环被吃掉的那条（没有就用它自己的影子），带着怨气回来：助战 20 秒，更凶，一来先咬一口。' : `唤出它自己的影子来咬它，助战 ${v(lv, [12, 15])} 秒。子非鱼，但影子是。`) + '现身时伤 1。',
  (c, lv) => {
    const me = c.s.fish.inst.sp, last = c.s.chain.links[c.s.chain.links.length - 1]?.inst.sp ?? me;
    const g = lv === 4 ? ghost(c, last, 20, 13) : ghost(c, me, v(lv, [12, 15, 9]), 8); if (!g) return false;
    if (lv === 3) ghost(c, me, 9, 8); if (lv === 4) c.order(g.uid, 'bite'); c.damage(1, 'bl.yinling', { tags: [S, 'skill', 'companion'] });
  },
  (c) => (stamLeft(c) < 0.12 ? 0 : 0.62), { fx: 'spirit.beam' });

const F = { n: [12, 14, 14, 12], d: [0.24, 0.26, 0.22, 0.24] };
const guojiang = active(S, 'bl.guojiang', '过江之鲫', ['千口', '蚁穴'], 50, 22, ['companion', 'damage'],
  (lv) => `银光一片压过来，5 秒里咬它 ${v(lv, F.n)} 口，每口伤 ${v(lv, F.d)}。`
    + (lv === 3 ? '口口见血，每三口流血 1 层。' : lv === 4 ? '千里之堤毁于蚁穴：它精力不足四成时，每口加七成。收尾用。' : ''),
  (c, lv) => { const n = v(lv, F.n); for (let i = 0; i < n; i++) c.after((5 * i) / n, (k) => { k.damage(v(lv, F.d) * (lv === 4 && stamLeft(k) < 0.4 ? 1.7 : 1) * Math.sqrt(k.stats.companion), 'bl.guojiang', { tags: [S, 'skill', 'companion'], crit: 'roll' }); if (lv === 3 && i % 3 === 0) k.status('bleed', 1); if (i % 4 === 0) k.fx('spirit.rain', 0.6); }); },
  (c) => (broken(c) ? 0.95 : lvOf(c, 'bl.guojiang') === 4 && stamLeft(c) < 0.4 ? 0.9 : 0.35), { fx: 'spirit.rain' });

const ROLL: Clan[] = ['hunter', 'eel', 'bill', 'ray', 'whale', 'silver', 'bottom'];
const wanyu = ultimate(S, 'bl.wanyu', '万鱼朝宗', 80, 45, ['companion', 'summon'],
  (lv) => `四海的鱼灵都来了：唤 ${v(lv, [2, 3])} 条不同族类的鱼灵助战，${v(lv, [9, 11])} 秒内全体役鱼每 1.6 秒就齐出手一次。`,
  (c, lv) => { const d = v(lv, [9, 11]), own = new Set(c.s.companions.map((x) => x.clan)); let n = v(lv, [2, 3]); for (const cl of ROLL) { if (!n) break; const sp = own.has(cl) ? undefined : envoy(cl); if (sp && ghost(c, sp, d + 1, 8)) n--; } while (n-- > 0) ghost(c, 'shading', d + 1, 8); c.buff('bl.wanyu', '万鱼朝宗', d); c.time(0.5, 0.5); c.fx('spirit.field', 2); },
  (c) => (broken(c) ? 0.9 : 0.55), 'spirit.field');

// ───── 被动 ─────
const passives: Passive[] = [
  passive(S, 'bl.daishou', '代受', (lv) => `替代解：没拆中的招，役鱼扑上来替你挡：弦伤减去三成五、脱钩减半，挡完默契 +2。每 ${v(lv, [28, 22])} 秒一次。`, {
    tags: ['alt'], bot: { tension: [0.45, 0.78] },
    hooks: {
      modHurt(c, d, lv) { if (d.src === 'miss' && c.s.companions.length && c.s.t >= (c.mem.cd ?? 0)) { c.mem.cd = c.s.t + v(lv, [28, 22]); d.amount *= 0.65; c.mem.did = 1; } },
      tick(c) { if (c.mem.did) { c.mem.did = 0; sic(c, 1, 'guard'); add(c, 'mo', 2); c.unhook(-10); c.fx('spirit.shield', 1); } },
    },
  }),
  passive(S, 'bl.xunyang', '驯养', (lv) => `役鱼强度 +${pct(v(lv, [0.1, 0.18]))}。喂得好，自然肯卖力。`, { mods: (lv) => ({ companion: { mul: 1 + v(lv, [0.1, 0.18]) } }) }),
  passive(S, 'bl.tongchou', '同仇', (lv) => `你每拆中一招，就有${lv > 1 ? '一条役鱼跟着咬上去；完美时两条' : '一条役鱼跟着咬上去'}。`, { hooks: { counter(c, e, lv) { sic(c, lv > 1 && e.grade === 'perfect' ? 2 : 1); } } }),
  passive(S, 'bl.xuexing', '血腥味', (lv) => `役鱼每三次出手让它流血 ${v(lv, [1, 2])} 层；它流着血时，役鱼相关的伤害 +${pct(v(lv, [0.06, 0.1]))}。`, {
    hooks: { companion(c, _e, lv) { c.mem.n = (c.mem.n ?? 0) + 1; if (c.mem.n >= 3) { c.mem.n = 0; c.status('bleed', v(lv, [1, 2])); } }, modDamage(c, d, lv) { if (c.stacks('bleed') && d.tags.includes('companion')) d.inc += v(lv, [0.06, 0.1]); } },
  }),
  passive(S, 'bl.zage', '各显神通', (lv) => `场上每有一种不同族类的役鱼，伤害 +${pct(v(lv, [0.02, 0.035]))}，劲的获取 +${pct(v(lv, [0.02, 0.04]))}（最多算 5 种）。`, {
    hooks: { tick(c, _d, lv) { const n = Math.min(5, clans(c)); if (n === c.mem.n) return; c.mem.n = n; c.unbuff('bl.zage'); if (n) c.buff('bl.zage', '各显神通', 9999, { mods: { power: { mul: 1 + v(lv, [0.02, 0.035]) }, jinGain: { mul: 1 + v(lv, [0.02, 0.04]) } }, stacks: n, max: 5 }); } },
  }),
  passive(S, 'bl.fanbu', '反哺', (lv) => `被吃掉的活饵化作鱼灵后不再散去，且更凶。接环时弦韧 +${v(lv, [5, 9])}，每环弦韧上限的损失少 ${pct(v(lv, [0.18, 0.35]))}；不接环时，每 ${v(lv, [12, 9])} 秒也有一条役鱼多出一手。`, {
    mods: (lv) => ({ chainGuard: { add: v(lv, [0.18, 0.35]) } }),
    hooks: { chain(c, _e, lv) { c.heal(v(lv, [5, 9])); }, tick(c, dt, lv) { if (fighting(c) && every(c, 'x', dt, v(lv, [12, 9]))) sic(c, 1); } },
  }),
  passive(S, 'bl.hujia', '护驾', (lv) => `弦韧首次跌破三成，全体护线，默契攒满，并回 ${v(lv, [7, 12])} 弦韧。平时每 12 秒，它们也会替你理一理弦，回 ${v(lv, [1, 1.5])}。`, {
    hooks: { low(c, lv) { c.order('all', 'guard'); add(c, 'mo', 8); c.heal(v(lv, [7, 12])); c.fx('spirit.shield', 1.5); }, tick(c, dt, lv) { if (c.s.phase === 'fight' && every(c, 'l', dt, 12)) c.heal(v(lv, [1, 1.5])); } },
  }),
  passive(S, 'bl.touyu', '头鱼', (lv) => `只带一条役鱼时，它就是头鱼：役鱼强度 +${pct(v(lv, [0.3, 0.5]))}。带得多时，每条也各 +${pct(v(lv, [0.03, 0.05]))}。`, {
    hooks: { start(c, lv) { const n = Math.max(1, c.loadout.companions.length); c.buff('bl.touyu', '头鱼', 9999, { mods: { companion: { mul: 1 + (n === 1 ? v(lv, [0.3, 0.5]) : n * v(lv, [0.03, 0.05])) } } }); } },
  }),
  passive(S, 'bl.yuguan', '鱼贯', (lv) => `一条接一条：役鱼每出手 ${v(lv, [5, 3])} 次，下一条立刻接上。`, {
    hooks: { companion(c, e, lv) { if (c.depth > 1) return; c.mem.n = (c.mem.n ?? 0) + 1; if (c.mem.n >= v(lv, [5, 3])) { c.mem.n = 0; sic(c, 1, 'bite', c.s.companions.length > 1 ? e.who.uid : undefined); } } },
  }),
];

const heart = passive(S, 'bl.heart', '鱼龙曼衍', () => '役鱼出手时，场上每多一种族类，就有另一条跟着多出一手（最多三手，每 2.5 秒触发一次）。只有一种族类时，它自己多来一下，每 5 秒一次。', {
  tags: ['heart'], max: 1, bot: { tension: [0.45, 0.78] },
  hooks: { companion(c, e) { if (c.depth > 1) return; const n = clans(c); if (!icd(c, 'h', n > 1 ? 2.5 : 5)) return; if (n > 1) sic(c, Math.min(3, n - 1), 'bite', e.who.uid); else c.order(e.who.uid, 'bite'); c.fx('spirit.chain', 0.6); } },
});

export const BAILIN = pack(S, {
  name: '百鳞', motto: '子非鱼，但鱼听我的。', color: '#5fae7a', ink: '#173b28',
  desc: '鱼不是对手，是同伙。役鱼撕咬、护线、合唱；连钓时被吃掉的活饵化作鱼灵，一环比一环热闹。',
  like: ['oppose', 'track'], hate: ['pluck', 'pump', 'still', 'breath'],
  fear: '缩壳的、贴底的、会吞吐的：皮厚嘴大，小口小口咬不动。会放电的一下子能电晕一船鱼。',
  routes: [
    { name: '百族', text: '活舱里装满不同族类，各显神通加心法，一条动手全家上。', core: ['bl.heart', 'bl.zage', 'bl.yuguan', 'bl.haoling'] },
    { name: '头鱼', text: '只养一条，往死里疼。头鱼加驯养，同仇让它跟着你的每一次拆招咬。', core: ['bl.touyu', 'bl.xunyang', 'bl.tongchou'] },
    { name: '灵军', text: '连钓不停，反哺让每一环的活饵都留下来，五环之后海里全是自己人。', core: ['bl.fanbu', 'bl.yinling', 'bl.wanyu'] },
  ],
}, core, [haoling, yuli, xiangru, yinling, guojiang], passives, heart, wanyu);
