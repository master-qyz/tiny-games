// 具名食物链。以「谁吃了谁、吃出了什么形状」命名；条件尽量写成形状而不是点名，鱼种怎么增减都成立。
// 环数一律按鱼的条数算（两条鱼 = 两环）。同一条链可以同时应验好几个名字。
import type { EnvState, RegionId, Species } from '../core/types';
import type { FightResult, FishInstance } from '../sim/fight/api';
export interface ChainEnv { f: FishInstance[]; sp: Species[]; n: number; region: RegionId; env: EnvState; r: FightResult }
export interface ChainName { id: string; name: string; poem: string; /** 图鉴里的线索 */ hint: string; test(c: ChainEnv): boolean; /** 报酬：相当于几分钟的钓鱼所得，另加珍珠 */ min: number; pearl?: number; /** 只看链形、不看战况，离线工具可查可行性 */ shape?: true }
const C = (id: string, name: string, poem: string, hint: string, test: ChainName['test'], min: number, pearl?: number, shape = true): ChainName => ({ id, name, poem, hint, test, min, pearl, ...(shape ? { shape: true as const } : {}) });
const last = (c: ChainEnv) => c.sp[c.n - 1]!, first = (c: ChainEnv) => c.sp[0]!;
const rising = (c: ChainEnv) => c.f.every((x, i) => !i || x.tier > c.f[i - 1]!.tier);
const distinct = <T>(a: T[]) => new Set(a).size;
/** 有一口：吃的那条满足 p，被吃的满足 q */
const bite = (c: ChainEnv, p: (s: Species, f: FishInstance, prey: FishInstance) => boolean) => c.sp.some((s, i) => i > 0 && p(s, c.f[i]!, c.f[i - 1]!));
const lord = (id: string) => (c: ChainEnv) => c.n >= 2 && last(c).id === id;

export const CHAINS: ChainName[] = [
  C('lianshou', 'Trade Up', 'You put in a sardine. The sea put in a bigger fish.', 'Make your first two-link chain.', (c) => c.n >= 2, 6),
  C('boda', 'Punching Up', 'The bait was two inches long. The bite was not.', 'Have one link jump two tiers or more.', (c) => bite(c, (_, f, p) => f.tier - p.tier >= 2), 8),
  C('huangque', 'Look Behind You', 'Every open mouth had another one right behind it.', 'Chain three links, each bigger than the last.', (c) => c.n >= 3 && rising(c), 12),
  C('bubu', 'Escalator', 'Going up. Every step has teeth.', 'Chain four links, each bigger than the last.', (c) => c.n >= 4 && rising(c), 20, 1),
  C('wushi', 'Started with a Sardine', 'Five fish later, a rock the size of a bus asked for seconds.', 'Start with a sardine and finish with Gulliver, five links or more.', (c) => c.n >= 5 && first(c).id === 'sardine' && last(c).id === 'gulliver', 40, 3),
  C('tongshi', 'Family Dinner', 'They skipped the small talk and went for the cousin.', 'Have a fish bite its own kind.', (c) => bite(c, (s, _, p) => s.id === p.sp), 12),
  C('yimai', 'Runs in the Family', 'Same nose, same fins, same terrible manners.', 'Chain three links from one family.', (c) => c.n >= 3 && distinct(c.sp.map((s) => s.clan)) === 1, 15),
  C('sihai', 'Mixed Seating', 'Four families, one table, no name cards.', 'Get four different families into one chain.', (c) => distinct(c.sp.map((s) => s.clan)) >= 4, 20, 1),
  C('liuhe', 'Full House', 'Everybody came. Nobody brought a plate.', 'Get six different families into one chain.', (c) => distinct(c.sp.map((s) => s.clan)) >= 6, 60, 5),
  C('yubang', 'Knock Knock', 'The one in the shell thought nobody was home either.', 'Have something crack open a Hard Shell.', (c) => c.sp.some((s, i) => i < c.n - 1 && s.clan === 'shell'), 10),
  C('jinmo', 'Ink Stain', 'It left a mark on the line. And on your shirt.', 'Have an Inker bite the fish on your hook.', (c) => bite(c, (s) => s.clan === 'ink'), 10),
  C('qikai', 'Bullseye', 'Right in the middle, nose first.', 'Have a marlin or a swordfish bite the fish on your hook.', (c) => bite(c, (s) => s.clan === 'bill'), 12),
  C('shetun', 'Big Eyes, Small Belly', 'Halfway down, it started to have doubts.', 'Have an Eel swallow a fish of its own tier or higher.', (c) => bite(c, (s, f, p) => s.clan === 'eel' && p.tier >= f.tier), 14),
  C('yidian', 'Pen Pals', 'Two little lights in the dark, blinking back and forth.', 'Get two Deep Ones into one chain.', (c) => c.sp.filter((s) => s.clan === 'abyss').length >= 2, 18, 1),
  C('jingtun', 'Next, Please', 'It opened up. It closed. It looked around for more.', 'Have a Whale come for the fish on your line.', (c) => bite(c, (s) => s.clan === 'whale'), 25, 1),
  C('longzi', 'Ask Your Grandpa', 'He was here before the sea was. He still wants dinner.', 'Chain three links or more and finish with an Old Timer.', (c) => c.n >= 3 && last(c).clan === 'ancient', 20, 1),
  C('youling', 'No Further Questions', 'Dr. Quill wrote down what it was. Then he crossed it out.', 'Get an Oddball into a chain.', (c) => c.n >= 2 && c.sp.some((s) => s.clan === 'spirit'), 18, 1),
  C('luanshi', 'Way Out of Your League', 'The big one still tells people it slipped.', 'Start with a tier 1 fish and finish with tier 8 or up.', (c) => first(c).tier === 1 && last(c).tier >= 8, 45, 3),
  C('daqi', 'Slow Build', 'Three quiet verses, then the drop.', 'Keep three links at tier 4 or under, then finish with tier 7 or up.', (c) => c.n >= 4 && c.f.slice(0, 3).every((f) => f.tier <= 4) && last(c).tier >= 7, 40, 2),
  C('qixing', 'Seven-Course Meal', 'Seven fish on one string, and none of them said hello.', 'Make a seven-link chain.', (c) => c.n >= 7, 80, 6),
  C('liushun', 'Six-Pack', 'By the time the sixth came up, the first was a legend.', 'Make a six-link chain.', (c) => c.n >= 6, 50, 3),
  C('jinyu', 'Gold Filling', 'That was an expensive snack.', 'Get a golden fish into a chain.', (c) => c.n >= 2 && c.f.some((f) => f.gold), 30, 2),
  C('shuangxi', 'Double Booking', 'Two giants wanted the same table.', 'Get two giant-size fish into one chain.', (c) => c.f.filter((f) => f.big).length >= 2, 35, 2),
  C('yuanjia', 'You Again', 'You knew the scar. It knew your boat.', 'Get an old rival into a chain.', (c) => c.n >= 2 && c.f.some((f) => f.scar), 25, 1),
  C('xinu', 'Mood Swings', 'One was angry, one was shy, one was asleep. The line had a long day.', 'Get three different moods into one chain.', (c) => distinct(c.f.map((f) => f.mood).filter(Boolean)) >= 3, 25, 1),
  // 以下看战况
  C('yechang', 'Midnight Snack', 'The longer you wait, the bigger the shadow gets.', 'Make a four-link chain at night.', (c) => c.n >= 4 && c.env.slot === 'night', 22, 1, false),
  C('leiting', 'Rolling Thunder', 'One boom from the sky, one from the line, one from a belly.', 'Make a three-link chain in a storm.', (c) => c.n >= 3 && c.env.weather === 'storm', 22, 1, false),
  C('wuzhong', 'Who Ate Who?', 'You could not see a thing, but the count came out right.', 'Make a three-link chain in thick fog.', (c) => c.n >= 3 && c.env.weather === 'mist', 18, 1, false),
  C('yiqi', 'One Take', 'No mistakes. Even the fish were impressed.', 'Make a three-link chain without missing once.', (c) => c.n >= 3 && c.r.misses === 0, 30, 2, false),
  C('kuaidao', 'Speed Dating', 'They never got to swap names.', 'Land a three-link chain in two and a half minutes.', (c) => c.n >= 3 && c.r.time <= 150, 25, 1, false),
  C('xuanyi', 'Hanging by a Thread', 'Juno framed what was left of that string.', 'Land three links or more after your line drops to 10%.', (c) => c.n >= 3 && c.r.minLineHp <= c.r.end.hpMax * 0.1, 25, 1, false),
  C('sushou', 'Unplugged', 'Five moves. No tricks. It still sounded great.', 'Make a three-link chain without using a skill.', (c) => c.n >= 3 && !Object.values(c.r.casts).some((v) => v > 0), 25, 1, false),
  // 海主：各有一个名字
  C('l_gulliver', 'Boat Swallower', 'It came for the bait and stayed for the boat.', 'Use live bait to call the Headliner of Sunny Cay.', lord('gulliver'), 15, 1),
  C('l_fogmachine', 'Lights, Fog, Action', 'The fog lifted, and it had scales.', 'Use live bait to call the Headliner of the Stacks.', lord('fogmachine'), 15, 1),
  C('l_overdrive', 'Well Done', 'The bait was cooked before it was eaten.', 'Use live bait to call the Headliner of Ember Isles.', lord('overdrive'), 15, 1),
  C('l_heavymetal', 'New Captain', 'The ship never finished sinking. It just changed crews.', 'Use live bait to call the Headliner of Rustwater.', lord('heavymetal'), 15, 1),
  C('l_kickdrum', 'Excuse Me', 'Thunder or a burp? Even it is not sure.', 'Use live bait to call the Headliner of Voltage Bay.', lord('kickdrum'), 15, 1),
  C('l_mirrorball', 'Moon for One', 'Two moons were out that night. One of them was hungry.', 'Use live bait to call the Headliner of Neon Sound.', lord('mirrorball'), 15, 1),
  C('l_icebreaker', 'Cold Open', 'It nodded once, and the whole sea froze.', 'Use live bait to call the Headliner of Aurora.', lord('icebreaker'), 15, 1),
  C('l_feedback', 'Say My Name', 'You asked who it was. It asked you right back.', 'Use live bait to call the Headliner of the Hush.', lord('feedback'), 20, 2),
];
export const CHAIN_MAP: Map<string, ChainName> = new Map(CHAINS.map((c) => [c.id, c]));
/** 在给定鱼种表里能否凑出（只查链形类）。内容作者改完食性后跑一遍 tests/progress.data */
export function feasibleChain(def: ChainName, all: Species[], tries: (sp: Species) => FishInstance): boolean {
  if (!def.shape) return true;
  const eats = (p: Species, q: Species) => !!p.eats?.some((e) => e === q.clan || e === q.id) && (p.tier >= 9 || (p.tier - q.tier >= 0 && p.tier - q.tier <= 2)) && p.regions.some((r) => q.regions.includes(r));
  const next = new Map(all.map((q) => [q.id, all.filter((p) => eats(p, q))]));
  const mk = (path: Species[], v: number): ChainEnv => ({ sp: path, n: path.length, f: path.map((s, i) => ({ ...tries(s), gold: v === 1, big: v === 2, scar: v === 3 ? 1 : 0, mood: v === 4 ? (['lie', 'ao', 'jing'] as const)[i % 3] : undefined })), region: path[0]!.regions[0]!, env: {} as EnvState, r: {} as FightResult });
  let seen = 0; const key = new Set<string>();
  const walk = (path: Species[], reg: RegionId[]): boolean => {
    if (++seen > 200000) return false;
    for (let v = 0; v < 5; v++) if (def.test(mk(path, v))) return true;
    if (path.length >= 8) return false;
    for (const p of next.get(path[path.length - 1]!.id) ?? []) {
      const r = reg.filter((x) => p.regions.includes(x)); if (!r.length) continue;
      const k = path.length + ':' + p.id + ':' + distinct([...path, p].map((s) => s.clan)) + ':' + path[0]!.id; if (path.length > 2 && key.has(k)) continue; key.add(k);
      if (walk([...path, p], r)) return true;
    }
    return false;
  };
  return all.some((s) => walk([s], s.regions));
}
