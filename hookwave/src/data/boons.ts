// 天涯远航的灵机。谱节点、变招、双修、鱼魄从注册表自动包装；破格奇物、晦气、行竿是这里手写的。
// 奇物的规矩：一定改掉一条规则，一定有代价，两头都要写进卡面。独立乘区 more 只有这里能大方地用。
import type { SchoolId, SpeciesId } from '../core/types';
import { SCHOOLS } from '../core/types';
import type { BotHint, FightCtx, Hooks, Passive, StatMods } from '../sim/fight/api';
import { NODES, registry } from '../sim/build';
import { broken, every, fighting, fresh, hpf, pct } from './schools/_kit';
import { SPECIES_MAP } from './species';

// ───── 局规：奇物与天阶改的都是它 ─────
export interface Rules {
  /** 三选一多给几张 */ choices: number; /** 每份能挑几张 */ picks: number; /** 稀有度加成，1 约为高一档 */ rar: number; /** 只看得见花色 */ blind: number; /** 挑中的多升一级 */ dup: number;
  /** 鱼多学几招 */ foeMoves: number; /** 钓点全是巨物 */ bigFish: number; /** 手法字不显 */ hush: number;
  /** 海市价钱倍率 */ price: number; /** 头一件白拿 */ freeFirst: number; /** 进门折弦韧 */ ticket: number; /** 潮钱倍率 */ coin: number;
  /** 起鱼回弦韧 */ winHeal: number; /** 不再补弦 */ noMend: number; /** 不再遇到新主动技 */ noActive: number; /** 被动按高一级算、主动按低一级算 */ bookworm: number; /** 跳过三选一时攒一份狠劲 */ abstain: number;
}
export const RULES: Rules = { choices: 0, picks: 0, rar: 0, blind: 0, dup: 0, foeMoves: 0, bigFish: 0, hush: 0, price: 1, freeFirst: 0, ticket: 0, coin: 1, winHeal: 0, noMend: 0, noActive: 0, bookworm: 0, abstain: 0 };
/** 编译那一刻的身家，给会变的奇物看 */
export interface Purse { coin: number; empty: number; vow: number }
export interface Relic {
  id: string; name: string; ch: string; gain: string; cost: string;
  mods?: StatMods | ((p: Purse) => StatMods); hooks?: Hooks; bot?: BotHint; rule?: Partial<Rules>;
  /** 到手即刻生效：two 两张珍品，heart 旁门心法；hp 弦韧上限增减 */ take?: { boons?: 'two' | 'heart'; hp?: number };
  /** 天涯令价；不填则人人可遇 */ token?: number; /** 格外合哪派 / 哪派拿了是废纸 */ for?: SchoolId[]; not?: SchoolId[];
}
const M = (n: number) => ({ more: n }), X = (n: number) => ({ mul: n }), A = (n: number) => ({ add: n });
const D = (c: FightCtx, v: number, id: string, tags: string[] = []) => c.damage(v, 'r:' + id, { tags: ['relic', ...tags] });
const P = (c: FightCtx, v: number, id: string) => { if (!broken(c)) c.posture(v, 'r:' + id); };
const R = (id: string, name: string, ch: string, gain: string, cost: string, o: Omit<Relic, 'id' | 'name' | 'ch' | 'gain' | 'cost'> = {}): Relic => ({ id: 'r:' + id, name, ch, gain, cost, ...o });

export const RELICS: Relic[] = [
  R('danxian', /*brush*/ '单弦琴', /*brush*/ '单', '七根弦拆得只剩一根，声音反而大了：伤害 ×1.4。', '弦韧上限减三成。', { mods: { power: M(1.4), lineHp: M(0.7) } }),
  R('straightpin', /*brush*/ '太公的直钩', /*brush*/ '直', '两手一摊，愿者上钩：收、放、顿都不碰满 1 秒后，每秒伤 1.4、架势 2.5。', '钩子是直的：脱钩快一倍。', { mods: { hook: M(0.5) }, for: ['flow', 'crew', 'rig'], hooks: {
    tick(c, dt) { const i = c.input, busy = i.reel || i.give || i.strike; c.mem.idle = busy ? 0 : (c.mem.idle ?? 0) + dt; if (c.mem.idle! > 1 && fighting(c) && every(c, 'q', dt, 0.5)) { D(c, 0.7, 'straightpin'); P(c, 1.25, 'straightpin'); if (every(c, 'fx', 0.5, 2)) c.fx('gold.trail', 0.5); } },
  } }),
  R('shedao', /*brush*/ '赊刀人的刀', /*brush*/ '赊', '技能先用着，钱以后再说：劲花多少还多少，冷却快四成。', '每赊一次，记你 1 点弦韧。', { mods: { cdr: X(1.4) }, not: ['rig'], hooks: {
    skill(c, e) { const a = c.loadout.actives.find((q) => q.def.id === e.id)?.def ?? (c.loadout.ult?.def.id === e.id ? c.loadout.ult.def : undefined); if (!a?.cost) return; c.jin((a.cost * c.stats.cost) / Math.max(0.2, c.stats.jinGain)); c.hurt(1, 'cost'); },
  } }),
  R('qianchuan', /*brush*/ '钱串子', /*brush*/ '钱', '腰里有钱，手上有劲：身上每有 10 枚潮钱，伤害 +2.5%，至多 +60%。', '掌柜的也看见了：海市样样贵五成。', { mods: (p) => ({ power: M(1 + Math.min(0.6, Math.floor(p.coin / 10) * 0.025)) }), rule: { price: 1.5 } }),
  R('nishui', /*brush*/ '逆水行舟', /*brush*/ '逆', '它离船每远 5 米，伤害 +9%，至多 +72%。', '不进则退：收线慢三成。', { mods: { reel: M(0.7) }, for: ['flow', 'drift'], hooks: { modDamage(c, d) { d.more *= 1 + Math.min(0.72, Math.floor(c.s.line.dist / 5) * 0.09); } } }),
  R('yigu', /*brush*/ '一鼓作气', /*brush*/ '鼓', '开打头 20 秒伤害 ×1.9；它每进一重斗志，再擂 10 秒。', '鼓声一停，伤害只剩八成。', { for: ['volt', 'heavy'], hooks: {
    start(c) { c.buff('r.gu', '一鼓作气', 20, { mods: { power: M(1.9) } }); c.fx('sound.burst', 1); },
    stage(c) { c.unbuff('r.shuai'); c.buff('r.gu', '再擂一通', 10, { mods: { power: M(1.9) } }); },
    tick(c) { if (fighting(c) && !c.buffStacks('r.gu') && !c.buffStacks('r.shuai')) c.buff('r.shuai', '气衰', 9999, { mods: { power: M(0.8) } }); },
  } }),
  R('daqiao', /*brush*/ '大巧若拙', /*brush*/ '拙', '技能格空着才好：每空一格，伤害 ×1.16。', '从此再遇不到新的主动技。', { mods: (p) => ({ power: M(Math.pow(1.16, p.empty)) }), rule: { noActive: 1 }, for: ['heavy', 'remix'] }),
  R('bimu', /*brush*/ '闭目钓叟', /*brush*/ '闭', '眼睛一闭，手就醒了：架势伤害 ×1.4，完美拆招另伤 1.6。', '手法字再也不显，只能看它身子、听弦上动静。', { mods: { posture: M(1.4) }, rule: { hush: 1 }, hooks: { counter(c, e) { if (e.grade === 'perfect') { D(c, 1.6, 'bimu'); c.fx('sound.ring', 0.8); } } } }),
  R('tanxin', /*brush*/ '贪心不足', /*brush*/ '贪', '每赢一场，三张里挑走两张。', '钓点的鱼全长成了巨物，皮厚，还多一重斗志。', { rule: { picks: 1, bigFish: 1 }, token: 18 }),
  R('xiantou', /*brush*/ '外婆的线头', /*brush*/ '续', '弦断的那一刻，线头自己打了个结：不断，回 25 弦韧。整趟只灵一回。', '老线占地方：弦韧上限 -12。', { mods: { lineHp: A(-12) }, hooks: { snap(c) { if (c.store.used) return false; c.store.used = 1; c.heal(25, true); c.fx('gold.shield', 2); return true; } } }),
  R('yishi', /*brush*/ '千虑一失', /*brush*/ '失', '每失手一回，反手就抽回去：伤 3.4、架势 11。', '想得太多：判定窗口 -20%。', { mods: { window: X(0.8) }, for: ['heavy', 'crew'], hooks: { fail(c) { D(c, 3.4, 'yishi'); P(c, 11, 'yishi'); c.fx('blood.burst', 1); } } }),
  R('chaozhong', /*brush*/ '潮汐钟', /*brush*/ '钟', '每 20 秒换一次潮，涨潮时伤害 ×1.6。', '落潮时只剩八成。钟不等人。', { for: ['flow'], hooks: { tick(c) { if (!fighting(c) || c.buffStacks('r.zhang') || c.buffStacks('r.luo')) return; const up = (c.mem.n = (c.mem.n ?? 0) + 1) % 2 === 1; if (up) { c.buff('r.zhang', '涨潮', 20, { mods: { power: M(1.6) } }); c.fx('water.ring', 1.2); } else c.buff('r.luo', '落潮', 20, { mods: { power: M(0.8) } }); } } }),
  R('jingluo', /*brush*/ '鲸落', /*brush*/ '落', '一鲸落，万物生：每起一条鱼，弦韧回 9。', '修整处和海市都不再给你补弦。', { rule: { winHeal: 9, noMend: 1 } }),
  R('qishang', /*brush*/ '七伤弦', /*brush*/ '伤', '先伤己，后伤鱼：伤害 ×1.3，架势 ×1.2。', '每场开打先折 7 点弦韧。', { mods: { power: M(1.3), posture: M(1.2) }, hooks: { start(c) { if (c.s.line.hp > 12) c.hurt(7, 'cost'); } } }),
  R('duoshi', /*brush*/ '多管闲事', /*brush*/ '多', '三选一从此是四选一。', '你在打听它，它也在打听你：每条鱼都多学一招。', { rule: { choices: 1, foeMoves: 1 }, token: 15 }),
  R('zuizhou', /*brush*/ '醉舟', /*brush*/ '醉', '一坛酒全倒进海里：它一直醉着 3 层，判定宽得能跑马，冲劲还虚 2 层。', '你也闻着了：倾竿软三成，满区耗弦 +30%。', { mods: { control: X(0.7), redCost: X(1.3) }, for: ['volt', 'remix'], hooks: { tick(c, dt) { if (!fighting(c) || !every(c, 't', dt, 2)) return; if (c.stacks('drunk') < 3) c.status('drunk', 3 - c.stacks('drunk')); if (c.stacks('weak') < 2) c.status('weak', 2 - c.stacks('weak')); } } }),
  R('jieshou', /*brush*/ '借寿', /*brush*/ '寿', '当场得两张珍品灵机。', '弦韧上限永久 -22。利息先付。', { take: { boons: 'two', hp: -22 } }),
  R('yixian', /*brush*/ '一线天', /*brush*/ '线', '正区只剩一道缝，缝里伤害 ×1.65。', '真的只剩一道缝：0.55 到 0.70，再往上就是满区。', { mods: { sweetLo: A(0.15), sweetHi: A(-0.1) }, bot: { tension: [0.54, 0.7] }, not: ['heavy'], hooks: { modDamage(c, d) { if (c.s.line.zone === 'sweet') d.more *= 1.65; } } }),
  R('wulun', /*brush*/ '无轮竿', /*brush*/ '无', '没有轮子，全凭手腕：顿竿架势 ×2.1，每次有效顿另伤 0.5（连打打折）。', '收线慢四成五，纯靠手捋。', { mods: { strike: M(2.1), reel: M(0.55) }, bot: { strikeEvery: 1.7 }, for: ['volt'], hooks: { strike(c, e) { if (e.hit) D(c, 0.5 * fresh(c), 'wulun', ['strike']); } } }),
  R('shaizi', /*brush*/ '庄家的骰子', /*brush*/ '骰', '每场开打掷一把：伤害从 ×0.8 到 ×1.8，点数说了算。', '掷出一点，庄家通吃，弦韧 -12。', { hooks: { start(c) { const n = c.rng.int(1, 6); c.buff('r.dice', `骰出${'一二三四五六'[n - 1]}点`, 9999, { mods: { power: M(0.6 + 0.2 * n) } }); if (n === 1) c.hurt(12, 'cost'); c.fx('gold.burst', 0.5 + n * 0.2); } } }),
  R('tubi', /*brush*/ '秃笔', /*brush*/ '秃', '灵机的稀有度一律高一档。', '笔秃了，写不清：卡上只看得见花色，名字挑完才知道。', { rule: { rar: 1, blind: 1 } }),
  R('jingzhong', /*brush*/ '镜中鱼', /*brush*/ '镜', '每挑一张，镜子里也挑一张：到手就多升一级。', '另一只手在镜子里：三选一只剩二选一。', { rule: { dup: 1, choices: -1 }, token: 18 }),
  R('leizhang', /*brush*/ '雷公的账本', /*brush*/ '雷', '每 8 秒一道雷劈下来：伤 3.4、架势 7。', '老人家眼神不好，三回劈歪一回，劈的是你：弦韧 -3。', { for: ['volt'], hooks: { tick(c, dt) { if (!fighting(c) || !every(c, 't', dt, 8)) return; if (c.rng.chance(1 / 3)) { c.hurt(3, 'cost'); c.fx('thunder.shatter', 1); } else { D(c, 3.4, 'leizhang', ['thunder']); P(c, 7, 'leizhang'); c.fx('thunder.beam', 1.6); } } } }),
  R('tieshi', /*brush*/ '铁石心肠', /*brush*/ '铁', '架势伤害 ×1.5，破势多维持五成。', '真翻了白肚又下不去手：破势时的伤害只剩七成五。', { mods: { posture: M(1.5), breakDur: X(1.5), breakDmg: M(0.75) }, for: ['frost', 'heavy'] }),
  R('guixi', /*brush*/ '龟息', /*brush*/ '龟', '弦会自己长回来：每 2 秒回 0.6 弦韧。', '气沉下去了：劲的获取 -35%。', { mods: { jinGain: X(0.65) }, for: ['rig', 'crew'], hooks: { tick(c, dt) { if (fighting(c) && every(c, 't', dt, 2)) c.heal(0.6); } } }),
  R('hetun', /*brush*/ '拼死吃河豚', /*brush*/ '豚', '弦韧每少一成，伤害 +11%。', '嘴上抹了毒：弦韧过六成就慢慢漏，每 3 秒 -1，漏到六成为止。', { for: ['heavy'], hooks: { modDamage(c, d) { d.more *= 1 + 0.11 * Math.floor((1 - hpf(c)) * 10 + 1e-6); }, tick(c, dt) { if (fighting(c) && hpf(c) > 0.6 && every(c, 't', dt, 3)) c.hurt(1, 'cost'); } } }),
  R('shenlou', /*brush*/ '蜃楼船票', /*brush*/ '蜃', '每回进海市，头一件白拿。', '船票不便宜：进门先折 9 点弦韧。', { rule: { freeFirst: 1, ticket: 9 } }),
  R('jingying', /*brush*/ '北冥来信', /*brush*/ '冥', '开打和它每进一重斗志时，海底有个极大的影子翻身：伤 4.5、架势 14。', '那影子给它也壮了胆：弦强 -10%。', { mods: { strength: X(0.9) }, token: 15, hooks: { start(c) { c.after(1.5, whale); }, stage(c) { whale(c); } } }),
  R('yacang', /*brush*/ '压舱石', /*brush*/ '石', '船底塞了半座山：弦强 ×1.3，被拖着也稳如老龟。', '手也沉：冷却恢复 -20%。', { mods: { strength: M(1.3), tow: M(1.6), cdr: X(0.8) }, not: ['rig'], for: ['heavy'] }),
  R('hongxian', /*brush*/ '红线客', /*brush*/ '红', '不红不痛快：满区伤害 ×1.55，满区耗弦 -40%。', '正区里手软：伤害只剩八成。', { mods: { redMul: M(1.55), redCost: X(0.6) }, bot: { tension: [0.8, 0.94] }, for: ['heavy'], not: ['flow', 'rig'], hooks: { modDamage(c, d) { if (c.s.line.zone === 'sweet' && !broken(c)) d.more *= 0.8; } } }),
  R('fangsheng', /*brush*/ '放生簿', /*brush*/ '放', '三选一时一张也不要，就在簿上记一笔：每笔伤害 ×1.1。', '记了账的人不收钱：跳过不再折成潮钱。', { mods: (p) => ({ power: M(Math.pow(1.1, p.vow)) }), rule: { abstain: 1 }, token: 12 }),
  R('shuchong', /*brush*/ '书虫', /*brush*/ '虫', '谱上的被动全都按高一级算。', '光看书不下水：主动技按低一级算（最低一级）。', { rule: { bookworm: 1 }, token: 20 }),
  R('shuangtou', /*brush*/ '双头蛇', /*brush*/ '双', '当场学会旁门一派的心法，和本派的并着用。', '两个脑袋都要吃饭：弦韧上限永久 -10。', { take: { boons: 'heart', hp: -10 }, token: 20 }),
  R('baozhu', /*brush*/ '海底爆竹', /*brush*/ '爆', '每次破势，它肚皮底下炸开一挂鞭：伤 3，且当场再得 14 点劲。', '响声传得远：它从翻白里醒得快，破势短四分之一。', { mods: { breakDur: X(0.75) }, hooks: { break(c) { D(c, 3, 'baozhu', ['fire']); c.jin(14); c.fx('fire.burst', 1.6); } } }),
];
function whale(c: FightCtx) { D(c, 4.5, 'jingying'); P(c, 14, 'jingying'); c.fx('water.field', 2); c.fx('spirit.beam', 1.2); }
export const RELIC_MAP: Map<string, Relic> = new Map(RELICS.map((r) => [r.id, r]));

// ───── 晦气 ─────
export interface Curse { id: string; name: string; ch: string; text: string; mods: StatMods }
const C = (id: string, name: string, ch: string, text: string, mods: StatMods): Curse => ({ id: 'c:' + id, name, ch, text, mods });
export const CURSES: Curse[] = [
  C('shishou', /*brush*/ '湿手', /*brush*/ '湿', '判定窗口 -7%。擦也擦不干。', { window: X(0.93) }),
  C('jiushang', /*brush*/ '旧伤', /*brush*/ '旧', '弦韧上限 -10。阴天会疼。', { lineHp: A(-10) }),
  C('liang', /*brush*/ '凉了半截', /*brush*/ '凉', '劲的获取 -18%。', { jinGain: X(0.82) }),
  C('songgou', /*brush*/ '松钩', /*brush*/ '松', '钩力 -25%，它一软就想跑。', { hook: X(0.75) }),
  C('maobian', /*brush*/ '毛边', /*brush*/ '毛', '满区耗弦 +30%。弦上起了一层毛。', { redCost: X(1.3) }),
  C('xiushi', /*brush*/ '锈柿子', /*brush*/ '锈', '收线 -10%。轮子里卡着半个柿饼，没人承认。', { reel: X(0.9) }),
];
export const CURSE_MAP: Map<string, Curse> = new Map(CURSES.map((c) => [c.id, c]));

// ───── 杂货：池子见底时垫一手 ─────
export const GOODS: Record<string, { name: string; ch: string; text: string; hp?: number; coin?: number; hpAdd?: number }> = {
  'g:tea': { name: '一壶粗茶', ch: '茶', text: '弦韧回 22。茶叶梗子竖着，说是好兆头。', hp: 22 },
  'g:purse': { name: '湿钱袋', ch: '钱', text: '得 45 枚潮钱。失主多半是鱼。', coin: 45 },
  'g:wax': { name: '一块松蜡', ch: '蜡', text: '弦韧上限 +8，并回 8。', hpAdd: 8, hp: 8 },
};

// ───── 行竿：入场只带一根 ─────
export interface RodDef { id: string; name: string; text: string; look: string; token: number; mods?: StatMods; coin?: number; boon?: number; reroll?: number; hp?: number }
export const EXP_RODS: RodDef[] = [
  { id: 'qingzhu', name: '青竹竿', look: 'bamboo', token: 0, text: '后山砍的。没有长处，也就没有短处。', mods: { lineHp: A(5) } },
  { id: 'juanfei', name: '倦飞竿', look: 'oldwood', token: 10, text: '出发时先挑一次灵机。竿太旧，弦韧上限 -10。', boon: 1, mods: { lineHp: A(-10) } },
  { id: 'tongtai', name: '铜胎竿', look: 'iron', token: 10, text: '架势伤害 +15%，收线 -8%。敲锅也行。', mods: { posture: X(1.15), reel: X(0.92) } },
  { id: 'kongxin', name: '空心竿', look: 'ebony', token: 12, text: '里头藏着 70 枚潮钱，多一次重掷。判定窗口 -5%。', coin: 70, reroll: 1, mods: { window: X(0.95) } },
  { id: 'fenghuo', name: '烽火竿', look: 'coral', token: 14, text: '劲的获取 +22%，冷却快一成。满区耗弦 +20%。', mods: { jinGain: X(1.22), cdr: X(1.1), redCost: X(1.2) } },
];
export const EXP_ROD_MAP: Map<string, RodDef> = new Map(EXP_RODS.map((r) => [r.id, r]));

// ───── 役鱼：只有百鳞流会遇上 ─────
export const MATES: SpeciesId[] = ['sardine', 'mahi', 'grouper', 'sweetfish', 'torpedoray', 'gianttrevally', 'inkjet', 'leafray', 'sailfish'];

// ───── 魄 ─────
/** 玩家的魄不够时垫底的一批：各派都有，全是一到四级的小家伙 */
export const BASE_SOULS: SpeciesId[] = ['sardine', 'clownfish', 'flyingfish', 'seahorse', 'pufferfish', 'reefsquid', 'grouper', 'mackerel', 'triggerfish', 'mahi', 'moray', 'glassfish', 'confettijelly', 'mudskipper', 'sweetfish', 'peacockbass', 'snapturtle', 'snook', 'stripedbass', 'hurdlemullet', 'cinderfly', 'saltshiner', 'ironsnail', 'lionfish', 'stonefish', 'redsnapper', 'hotskipjack', 'scorchoctopus', 'pilotfish', 'yellowfin', 'marbleeel', 'leafray', 'sailfish', 'nightwatch', 'inkjet', 'torpedoray'];

// ───── 相应：从说明文字里认出一张卡的路数 ─────
export const THEMES: { ch: string; name: string; re: RegExp }[] = [
  { ch: '寒', name: '寒与冻', re: /寒|冻|冰|霜/ }, { ch: '电', name: '电荷与雷', re: /电荷|雷/ }, { ch: '血', name: '流血', re: /流血|见血/ }, { ch: '红', name: '满区与崩劲', re: /满区|崩劲/ },
  { ch: '潮', name: '潮与放线', re: /潮(?!钱|汐)|放线/ }, { ch: '役', name: '役鱼', re: /役鱼|鱼灵|默契|助战/ }, { ch: '机', name: '机关', re: /机关|备料/ }, { ch: '曲', name: '曲与音', re: /曲|落音|余韵/ },
  { ch: '风', name: '风势', re: /风势|顺风|顺着风/ }, { ch: '顿', name: '顿竿', re: /顿竿|每顿|一顿|次顿|顿一下/ }, { ch: '破', name: '破势', re: /破势|架势/ }, { ch: '醉', name: '醉与惧', re: /醉|惧/ }, { ch: '缚', name: '缚与虚', re: /缚|虚 ?\d/ },
];
const themeMemo = new Map<string, string[]>();
export function themesOf(text: string): string[] { let a = themeMemo.get(text); if (!a) themeMemo.set(text, (a = THEMES.filter((t) => t.re.test(text)).map((t) => t.ch))); return a; }

// ───── 自动包装 ─────
export const nodeDef = (id: string) => registry.actives.get(id) ?? registry.passives.get(id);
/** 每一派能摆上台面的谱节点与变招。旁门不给绝技之外的深行，免得抢了本派的戏 */
export const nodeBoons = (s: SchoolId) => registry.schools.get(s)!.nodes.map((n) => n.id);
export const formBoons = (s: SchoolId) => registry.schools.get(s)!.nodes.filter((n) => n.kind === 'active').flatMap((n) => [`f:${n.id}:3`, `f:${n.id}:4`]);
export const kindOfNode = (id: string) => NODES.get(id)!.kind;
/** 全游戏灵机总数，统计与测试用 */
export const countBoons = () => { const node = SCHOOLS.reduce((n, s) => n + nodeBoons(s).length, 0), form = SCHOOLS.reduce((n, s) => n + formBoons(s).length, 0); return { node, form, soul: registry.souls.size, relic: RELICS.length, bond: registry.bonds.size, mate: MATES.length, total: node + form + registry.souls.size + RELICS.length + registry.bonds.size + MATES.length }; };
/** 奇物 → 被动。会变的数值在开打前按当时的身家定下来 */
export function relicPassive(r: Relic, p: Purse): Passive {
  return { id: r.id, name: r.name, tags: ['relic'], desc: () => r.gain + r.cost, ...(r.mods ? { mods: typeof r.mods === 'function' ? r.mods(p) : r.mods } : {}), ...(r.hooks ? { hooks: r.hooks } : {}), ...(r.bot ? { bot: r.bot } : {}) };
}
export const cursePassive = (c: Curse): Passive => ({ id: c.id, name: c.name, tags: ['curse'], desc: () => c.text, mods: c.mods });
export const spName = (id: SpeciesId) => SPECIES_MAP.get(id)?.name ?? id;
export const registryHas = (id: SpeciesId) => registry.souls.has(id);
export { pct };
