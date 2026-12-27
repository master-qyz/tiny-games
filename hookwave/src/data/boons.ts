// 天涯远航的灵机。谱节点、变招、双修、鱼魄从注册表自动包装；破格奇物、晦气、行竿是这里手写的。
// 奇物的规矩：一定改掉一条规则，一定有代价，两头都要写进卡面。独立乘区 more 只有这里能大方地用。
import type { SchoolId, SpeciesId } from '../core/types';
import { SCHOOLS } from '../core/types';
import { T, t } from '../i18n';
import type { BotHint, FightCtx, Hooks, Passive, StatMods } from '../sim/fight/api';
import { NODES, registry } from '../sim/build';
import { broken, every, fighting, fresh, hpf, pct, plus } from './schools/_kit';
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
/** 小圆标上的两个字母：两个词取首字母，一个词取头两个 */
export const abbr = (name: string) => { const w = name.split(/[^\p{L}\p{N}']+/u).filter(Boolean); return (w.length > 1 ? [...w[0]!][0]! + [...w[1]!][0]! : [...(w[0] ?? name)].slice(0, 2).join('')).toUpperCase(); };
const R = (id: string, name: string, gain: string, cost: string, o: Omit<Relic, 'id' | 'name' | 'ch' | 'gain' | 'cost'> = {}): Relic => ({ id: 'r:' + id, name, ch: abbr(name), gain, cost, ...o });

export const RELICS: Relic[] = [
  R('danxian', 'One String Left', 'Five strings snapped. The last one took it personally: ×1.4 damage.', '30% less max {line}.', { mods: { power: M(1.4), lineHp: M(0.7) } }),
  R('straightpin', 'Hands in Pockets', 'No {reel}, {give} or {strike} for 1s: then 1.4 damage and 2.5 {guard} damage a second.', 'Fish slip off the hook twice as easily.', { mods: { hook: M(0.5) }, for: ['flow', 'crew', 'rig'], hooks: {
    tick(c, dt) { const i = c.input, busy = i.reel || i.give || i.strike; c.mem.idle = busy ? 0 : (c.mem.idle ?? 0) + dt; if (c.mem.idle! > 1 && fighting(c) && every(c, 'q', dt, 0.5)) { D(c, 0.7, 'straightpin'); P(c, 1.25, 'straightpin'); if (every(c, 'fx', 0.5, 2)) c.fx('gold.trail', 0.5); } },
  } }),
  R('shedao', /* tl: 记在我账上 */ 'Put It on My Tab', 'Skills give back all the {hype} they cost, and reload 40% faster.', 'Every skill costs you 1 {line}. The tab is real.', { mods: { cdr: X(1.4) }, not: ['rig'], hooks: {
    skill(c, e) { const a = c.loadout.actives.find((q) => q.def.id === e.id)?.def ?? (c.loadout.ult?.def.id === e.id ? c.loadout.ult.def : undefined); if (!a?.cost) return; c.jin((a.cost * c.stats.cost) / Math.max(0.2, c.stats.jinGain)); c.hurt(1, 'cost'); },
  } }),
  R('qianchuan', 'Jingly Pockets', '+2.5% damage for every 10 tickets you carry, up to +60%.', 'The Afterparty can hear you coming. Everything there costs 50% more.', { mods: (p) => ({ power: M(1 + Math.min(0.6, Math.floor(p.coin / 10) * 0.025)) }), rule: { price: 1.5 } }),
  R('nishui', 'Long Distance', '+9% damage for every 5 m between you and the fish, up to +72%.', '{reel} is 30% slower. Long distance is hard.', { mods: { reel: M(0.7) }, for: ['flow', 'drift'], hooks: { modDamage(c, d) { d.more *= 1 + Math.min(0.72, Math.floor(c.s.line.dist / 5) * 0.09); } } }),
  R('yigu', 'Big Entrance', '×1.9 damage for the first 20s, and for 10s after every new Verse.', 'Then the crowd sits down: ×0.8 damage.', { for: ['volt', 'heavy'], hooks: {
    start(c) { c.buff('r.gu', t('Big Entrance'), 20, { mods: { power: M(1.9) } }); c.fx('sound.burst', 1); },
    stage(c) { c.unbuff('r.shuai'); c.buff('r.gu', t('Big Entrance'), 10, { mods: { power: M(1.9) } }); },
    tick(c) { if (fighting(c) && !c.buffStacks('r.gu') && !c.buffStacks('r.shuai')) c.buff('r.shuai', t('Crowd Sat Down'), 9999, { mods: { power: M(0.8) } }); },
  } }),
  R('daqiao', 'Less Is More', 'Every empty skill slot is ×1.16 damage.', "You'll never be offered a new active skill again.", { mods: (p) => ({ power: M(Math.pow(1.16, p.empty)) }), rule: { noActive: 1 }, for: ['heavy', 'remix'] }),
  R('bimu', 'Eyes Closed', '×1.4 {guard} damage. Every PERFECT answer does 1.6 extra damage.', 'Move names are gone. Watch its body. Listen to the line.', { mods: { posture: M(1.4) }, rule: { hush: 1 }, hooks: { counter(c, e) { if (e.grade === 'perfect') { D(c, 1.6, 'bimu'); c.fx('sound.ring', 0.8); } } } }),
  R('tanxin', 'Second Helping', 'After every win, take 2 Loops instead of 1.', 'Every regular fish is XXL now. Thicker skin, one more Verse.', { rule: { picks: 1, bigFish: 1 }, token: 18 }),
  R('xiantou', "Nana's Knot", 'When the line snaps, it ties itself back on with 25 {line}. Once a run.', "It's a big knot: -12 max {line}.", { mods: { lineHp: A(-12) }, hooks: { snap(c) { if (c.store.used) return false; c.store.used = 1; c.heal(25, true); c.fx('gold.shield', 2); return true; } } }),
  R('yishi', 'Sore Loser', 'Every time you miss, you hit back anyway: 3.4 damage, 11 {guard} damage.', "You're still thinking about it: 20% less time to answer.", { mods: { window: X(0.8) }, for: ['heavy', 'crew'], hooks: { fail(c) { D(c, 3.4, 'yishi'); P(c, 11, 'yishi'); c.fx('blood.burst', 1); } } }),
  R('chaozhong', 'Tide Clock', "The tide turns every 20s. While it's in: ×1.6 damage.", "While it's out: ×0.8 damage. No, you can't wind it.", { for: ['flow'], hooks: { tick(c) { if (!fighting(c) || c.buffStacks('r.zhang') || c.buffStacks('r.luo')) return; const up = (c.mem.n = (c.mem.n ?? 0) + 1) % 2 === 1; if (up) { c.buff('r.zhang', t('Tide In'), 20, { mods: { power: M(1.6) } }); c.fx('water.ring', 1.2); } else c.buff('r.luo', t('Tide Out'), 20, { mods: { power: M(0.8) } }); } } }),
  R('jingluo', 'Potluck', 'Every fish you land brings a dish: +9 {line}.', 'Nobody else feeds you. No line repairs at rest stops or the Afterparty.', { rule: { winHeal: 9, noMend: 1 } }),
  R('qishang', "Didn't Stretch", '×1.3 damage, ×1.2 {guard} damage.', 'You pull something at the start of every fight: -7 {line}.', { mods: { power: M(1.3), posture: M(1.2) }, hooks: { start(c) { if (c.s.line.hp > 12) c.hurt(7, 'cost'); } } }),
  R('duoshi', 'Nosy', 'Pick from 4 Loops instead of 3.', 'The fish heard you were asking around. Each one learns a new move.', { rule: { choices: 1, foeMoves: 1 }, token: 15 }),
  R('zuizhou', 'Disco Ball', 'The fish always has 3 Dizzy and 2 Winded.', "You're looking at it too: {lean} is 30% weaker, the Red costs 30% more {line}.", { mods: { control: X(0.7), redCost: X(1.3) }, for: ['volt', 'remix'], hooks: { tick(c, dt) { if (!fighting(c) || !every(c, 't', dt, 2)) return; if (c.stacks('drunk') < 3) c.status('drunk', 3 - c.stacks('drunk')); if (c.stacks('weak') < 2) c.status('weak', 2 - c.stacks('weak')); } } }),
  R('jieshou', 'Sign Here', 'Get 2 rare Loops right now.', "-22 max {line} for the rest of the run. You didn't read the small print.", { take: { boons: 'two', hp: -22 } }),
  R('yixian', 'Tightrope', '×1.65 damage in the Sweet Spot.', 'The Sweet Spot is now 55% to 70%. Above that is the Red.', { mods: { sweetLo: A(0.15), sweetHi: A(-0.1) }, bot: { tension: [0.54, 0.7] }, not: ['heavy'], hooks: { modDamage(c, d) { if (c.s.line.zone === 'sweet') d.more *= 1.65; } } }),
  R('wulun', "Where's the Reel?", '×2.1 {strike} power. Every good {strike} also does 0.5 damage, less if you mash.', 'You pull line in by hand: {reel} is 45% slower.', { mods: { strike: M(2.1), reel: M(0.55) }, bot: { strikeEvery: 1.7 }, for: ['volt'], hooks: { strike(c, e) { if (e.hit) D(c, 0.5 * fresh(c), 'wulun', ['strike']); } } }),
  R('shaizi', 'Fuzzy Dice', 'Roll before every fight: from ×0.8 damage on a 1 to ×1.8 on a 6.', 'Roll a 1 and you lose 12 {line} too.', { hooks: { start(c) { const n = c.rng.int(1, 6); c.buff('r.dice', T`Rolled a ${n}`, 9999, { mods: { power: M(0.6 + 0.2 * n) } }); if (n === 1) c.hurt(12, 'cost'); c.fx('gold.burst', 0.5 + n * 0.2); } } }),
  R('tubi', 'Mystery Tapes', "Every Loop you're offered is one rarity higher.", 'Nobody wrote on the labels. You see the color, you pick, you find out.', { rule: { rar: 1, blind: 1 } }),
  R('jingzhong', 'Copycat', 'Every Loop you pick comes one level higher.', 'The mirror wants one too: you choose from 2 instead of 3.', { rule: { dup: 1, choices: -1 }, token: 18 }),
  R('leizhang', 'Pet Thunderstorm', 'Every 8s it zaps the fish: 3.4 damage, 7 {guard} damage.', "It's still a puppy. One time in three it zaps you: -3 {line}.", { for: ['volt'], hooks: { tick(c, dt) { if (!fighting(c) || !every(c, 't', dt, 8)) return; if (c.rng.chance(1 / 3)) { c.hurt(3, 'cost'); c.fx('thunder.shatter', 1); } else { D(c, 3.4, 'leizhang', ['thunder']); P(c, 7, 'leizhang'); c.fx('thunder.beam', 1.6); } } } }),
  R('tieshi', 'Puppy Eyes', '×1.5 {guard} damage, and BREAKs last 50% longer.', 'Then it rolls over and looks at you: ×0.75 damage during a BREAK.', { mods: { posture: M(1.5), breakDur: X(1.5), breakDmg: M(0.75) }, for: ['frost', 'heavy'] }),
  R('guixi', 'Nap Schedule', 'Your line grows back: +0.6 {line} every 2s.', "You're so relaxed: 35% less {hype}.", { mods: { jinGain: X(0.65) }, for: ['rig', 'crew'], hooks: { tick(c, dt) { if (fighting(c) && every(c, 't', dt, 2)) c.heal(0.6); } } }),
  R('hetun', 'Ghost Pepper', "+11% damage for every 10% of {line} you've lost.", "It burns on the way down: -1 {line} every 3s, until you're at 60%.", { for: ['heavy'], hooks: { modDamage(c, d) { d.more *= 1 + 0.11 * Math.floor((1 - hpf(c)) * 10 + 1e-6); }, tick(c, dt) { if (fighting(c) && hpf(c) > 0.6 && every(c, 't', dt, 3)) c.hurt(1, 'cost'); } } }),
  R('shenlou', 'VIP Wristband', 'The first thing you grab at every Afterparty is free.', "Getting in isn't: -9 {line} at the door.", { rule: { freeFirst: 1, ticket: 9 } }),
  R('jingying', 'Big Friend', 'At the start and every new Verse, something huge rolls over: 4.5 damage, 14 {guard} damage.', 'The fish feels braver with it around: your line is 10% weaker.', { mods: { strength: X(0.9) }, token: 15, hooks: { start(c) { c.after(1.5, whale); }, stage(c) { whale(c); } } }),
  R('yacang', 'Bowling Balls', 'The hold is full of them: ×1.3 line strength, and the boat hardly moves.', 'So are your pockets: skills reload 20% slower.', { mods: { strength: M(1.3), tow: M(1.6), cdr: X(0.8) }, not: ['rig'], for: ['heavy'] }),
  R('hongxian', /* tl: 引擎转速表的红线区 */ 'Redline', '×1.55 damage in the Red, and the Red costs 40% less {line}.', 'The Sweet Spot bores you now: ×0.8 damage there.', { mods: { redMul: M(1.55), redCost: X(0.6) }, bot: { tension: [0.8, 0.94] }, for: ['heavy'], not: ['flow', 'rig'], hooks: { modDamage(c, d) { if (c.s.line.zone === 'sweet' && !broken(c)) d.more *= 0.8; } } }),
  R('fangsheng', 'Picky Eater', 'Skip a Loop pick and get ×1.1 damage for the rest of the run. Every skip adds up.', "Saying no doesn't pay tickets anymore.", { mods: (p) => ({ power: M(Math.pow(1.1, p.vow)) }), rule: { abstain: 1 }, token: 12 }),
  R('shuchong', 'Bookworm', 'Passive skills count as one level higher.', 'Active skills count as one level lower, never below 1.', { rule: { bookworm: 1 }, token: 20 }),
  R('shuangtou', 'Two Hats', 'Learn a second Core from one of your side styles, and use both.', 'Two hats, one neck: -10 max {line}.', { take: { boons: 'heart', hp: -10 }, token: 20 }),
  R('baozhu', 'Popping Candy', 'Every BREAK pops: 3 damage, +14 {hype}.', "It's loud down there. The fish wakes up 25% sooner.", { mods: { breakDur: X(0.75) }, hooks: { break(c) { D(c, 3, 'baozhu', ['fire']); c.jin(14); c.fx('fire.burst', 1.6); } } }),
];
function whale(c: FightCtx) { D(c, 4.5, 'jingying'); P(c, 14, 'jingying'); c.fx('water.field', 2); c.fx('spirit.beam', 1.2); }
export const RELIC_MAP: Map<string, Relic> = new Map(RELICS.map((r) => [r.id, r]));

// ───── 晦气 ─────
export interface Curse { id: string; name: string; ch: string; text: string; mods: StatMods }
const C = (id: string, name: string, text: string, mods: StatMods): Curse => ({ id: 'c:' + id, name, ch: abbr(name), text, mods });
export const CURSES: Curse[] = [
  C('shishou', 'Butter Fingers', '7% less time to answer.', { window: X(0.93) }),
  C('jiushang', 'Bad Knee', "-10 max {line}. It knows when it's going to rain.", { lineHp: A(-10) }),
  C('liang', 'Monday', '18% less {hype}.', { jinGain: X(0.82) }),
  C('songgou', 'Wobbly Hook', "Hook grip is 25% weaker. Any slack and they're gone.", { hook: X(0.75) }),
  C('maobian', 'Split Ends', 'The Red costs 30% more {line}.', { redCost: X(1.3) }),
  C('xiushi', 'Sand in the Reel', "{reel} is 10% slower. Someone ate lunch over it. Nobody's talking.", { reel: X(0.9) }),
];
export const CURSE_MAP: Map<string, Curse> = new Map(CURSES.map((c) => [c.id, c]));

// ───── 杂货：池子见底时垫一手 ─────
export const GOODS: Record<string, { name: string; ch: string; text: string; hp?: number; coin?: number; hpAdd?: number }> = {
  'g:tea': { name: 'Tour Bus Coffee', ch: 'TB', text: '+22 {line}. Tastes like the bus.', hp: 22 },
  'g:purse': { name: 'Wet Wallet', ch: 'WW', text: '+45 tickets. The owner was probably a fish.', coin: 45 },
  'g:wax': { name: 'Surf Wax', ch: 'SW', text: '+8 max {line}, and fills it by 8. Smells like coconut.', hpAdd: 8, hp: 8 },
};

// ───── 行竿：入场只带一根 ─────
export interface RodDef { id: string; name: string; text: string; look: string; token: number; mods?: StatMods; coin?: number; boon?: number; reroll?: number; hp?: number }
export const EXP_RODS: RodDef[] = [
  { id: 'qingzhu', name: 'Camp Rod', look: 'bamboo', token: 0, text: "From the lost and found. Nothing special, nothing broken. +5 max {line}.", mods: { lineHp: A(5) } },
  { id: 'juanfei', name: 'Retired Rod', look: 'oldwood', token: 10, text: 'Pick 1 Loop before you leave. It has seen a lot: -10 max {line}.', boon: 1, mods: { lineHp: A(-10) } },
  { id: 'tongtai', name: 'Cowbell Rod', look: 'iron', token: 10, text: '+15% {guard} damage, {reel} is 8% slower. Yes, it rings.', mods: { posture: X(1.15), reel: X(0.92) } },
  { id: 'kongxin', name: 'Piggy Bank Rod', look: 'ebony', token: 12, text: '70 tickets and 1 extra reroll inside. It rattles: 5% less time to answer.', coin: 70, reroll: 1, mods: { window: X(0.95) } },
  { id: 'fenghuo', name: 'Hot Sauce Rod', look: 'coral', token: 14, text: '+22% {hype}, skills reload 10% faster. The Red costs 20% more {line}.', mods: { jinGain: X(1.22), cdr: X(1.1), redCost: X(1.2) } },
];
export const EXP_ROD_MAP: Map<string, RodDef> = new Map(EXP_RODS.map((r) => [r.id, r]));

// ───── 役鱼：只有百鳞流会遇上 ─────
export const MATES: SpeciesId[] = ['sardine', 'mahi', 'grouper', 'sweetfish', 'torpedoray', 'gianttrevally', 'inkjet', 'leafray', 'sailfish'];

// ───── 魄 ─────
/** 玩家的魄不够时垫底的一批：各派都有，全是一到四级的小家伙 */
export const BASE_SOULS: SpeciesId[] = ['sardine', 'clownfish', 'flyingfish', 'seahorse', 'pufferfish', 'reefsquid', 'grouper', 'mackerel', 'triggerfish', 'mahi', 'moray', 'glassfish', 'confettijelly', 'mudskipper', 'sweetfish', 'peacockbass', 'snapturtle', 'snook', 'stripedbass', 'hurdlemullet', 'cinderfly', 'saltshiner', 'ironsnail', 'lionfish', 'stonefish', 'redsnapper', 'hotskipjack', 'scorchoctopus', 'pilotfish', 'yellowfin', 'marbleeel', 'leafray', 'sailfish', 'nightwatch', 'inkjet', 'torpedoray'];

// ───── 相应：从说明文字里认出一张卡的路数 ─────
/** 只认英文源文。各派同事有的写图标 {strike}，有的写 Strike，两种都收 */
export const THEMES: { id: string; name: string; re: RegExp }[] = [
  { id: 'cold', name: 'Chill and Frozen', re: /\b(Chill|Frozen|ice)\b/ }, { id: 'volt', name: 'Charge and lightning', re: /\bCharge\b|lightning/ }, { id: 'rattle', name: 'Rattled', re: /\bRattled\b/ }, { id: 'red', name: 'The Red', re: /\bRed\b|\bGrit\b/ },
  { id: 'tide', name: 'Tide and Give', re: /\bTide\b|\{give\}|\bGive\b/ }, { id: 'crew', name: 'Bandmates', re: /\bBandmates?\b|\bEcho(es)?\b|\bSync\b/ }, { id: 'rig', name: 'Gadgets', re: /\b[Gg]adgets?\b|\bParts\b/ }, { id: 'riff', name: 'Riffs', re: /\bRiffs?\b|\bnotes?\b|\bGroove\b/ },
  { id: 'wind', name: 'Tailwind', re: /\bTailwind\b/ }, { id: 'strike', name: 'Strike', re: /\{strike\}|\bStrikes?\b/ }, { id: 'break', name: 'BREAK and Guard', re: /\bBREAKs?\b|\{guard\}/ }, { id: 'mind', name: 'Dizzy and Stage Fright', re: /\bDizzy\b|\bStage Fright\b/ }, { id: 'tangle', name: 'Tangled and Winded', re: /\bTangled\b|\bWinded\b/ },
];
export const themesIn = (english: string): string[] => THEMES.filter((x) => x.re.test(english)).map((x) => x.id);
/** 奇物的字启动后会被换成译文，趁模块刚求值、还是英文时认好 */
export const RELIC_THEMES: ReadonlyMap<string, string[]> = new Map(RELICS.map((r) => [r.id, themesIn(r.gain)]));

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
  return { id: r.id, name: r.name, tags: ['relic'], desc: () => plus(r.gain, r.cost), ...(r.mods ? { mods: typeof r.mods === 'function' ? r.mods(p) : r.mods } : {}), ...(r.hooks ? { hooks: r.hooks } : {}), ...(r.bot ? { bot: r.bot } : {}) };
}
export const cursePassive = (c: Curse): Passive => ({ id: c.id, name: c.name, tags: ['curse'], desc: () => c.text, mods: c.mods });
export const spName = (id: SpeciesId) => SPECIES_MAP.get(id)?.name ?? id;
export const registryHas = (id: SpeciesId) => registry.souls.has(id);
export { pct };
