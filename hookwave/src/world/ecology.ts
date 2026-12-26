// 鱼在哪儿、什么时候、肯吃什么。所有权重都是几个因子相乘，界面能逐项说出「它为什么不来」。
import { clamp, smooth } from '../core/math';
import { Rng, hash } from '../core/rng';
import type { BaitTag, Clan, EnvState, FishZone, RegionDef, RegionId, Species, TimeSlot, WeatherId, ZoneKind } from '../core/types';
import { SPECIES, SPECIES_MAP, speciesIn } from '../data/species';
import { REGIONS } from '../data/regions';
import { BASE_STATS, REGION_G, type ChainLink, type FishInstance, type Mood } from '../sim/fight/api';
import { makeFish, oddsOf } from '../sim/fight/fish';
import type { BiteQuery, EcologyPlus, HeightField, WaterRead, WhyNot } from './api';
import { secretOpen, zoneAt } from './chart';
import { SLOT_NAME, slotOf } from './env';

export type MakeFish = (sp: Species, rng: Rng, o: { region: RegionId; len?: number; big?: boolean; gold?: boolean; mood?: Mood | null }) => FishInstance;

// ───── 因子表 ─────
const RARE = [0, 1, 0.52, 0.24, 0.11, 0.05];
/** 越大的鱼越少单独咬钩，多半要靠活饵请 */
const TIERW = [0, 1, 1, 0.95, 0.85, 0.7, 0.5, 0.34, 0.22];
/** 相近的水域偶尔串门，没写的按 0.02 */
const KIN: [ZoneKind, ZoneKind, number][] = [['shore', 'reef', 0.22], ['shore', 'weed', 0.28], ['reef', 'weed', 0.25], ['reef', 'wreck', 0.25], ['reef', 'cave', 0.2], ['open', 'shore', 0.16], ['open', 'deep', 0.24], ['open', 'weed', 0.12], ['open', 'reef', 0.08], ['deep', 'cave', 0.16], ['deep', 'vent', 0.16], ['deep', 'wreck', 0.12], ['deep', 'ice', 0.14], ['open', 'ice', 0.2], ['open', 'sky', 0.35], ['cave', 'wreck', 0.2], ['cave', 'vent', 0.2], ['shore', 'ice', 0.15]];
const kin = (a: ZoneKind, b: ZoneKind) => (a === b ? 1 : KIN.find((k) => (k[0] === a && k[1] === b) || (k[0] === b && k[1] === a))?.[2] ?? 0.02);
const SLOTS: TimeSlot[] = ['dawn', 'day', 'dusk', 'night'];
export const KIND_NAME: Record<ZoneKind, string> = { shore: '近岸浅水', reef: '礁石', open: '开阔水面', deep: '深沟', wreck: '沉船', weed: '海藻', cave: '洞穴', ice: '浮冰', vent: '热泉', sky: '云上' };
export const BAIT_NAME: Record<BaitTag, string> = { worm: '虫饵', shrimp: '虾饵', fish: '鱼饵', squid: '鱿饵', plant: '素饵', shiny: '亮片', blood: '血饵', glow: '荧光饵', hot: '烫饵', cold: '冰饵', song: '会响的饵', spirit: '灵饵', live: '活饵' };

const inSlots = (s: Species, env: EnvState) => {
  if (!s.times?.length || s.times.includes(env.slot)) return 1; const lock = REGIONS[env.region].sky.lockTime !== undefined;
  if (lock) return s.times.includes(slotOf(env.clock ?? env.time)) ? 0.8 : 0.08; // 天色锁死的海里，鱼还记得外面的钟点
  const i = SLOTS.indexOf(env.slot), near = s.times.some((t) => { const d = Math.abs(SLOTS.indexOf(t) - i); return d === 1 || d === 3; }); return near ? 0.08 : 0.03;
};
const inWeather = (s: Species, env: EnvState) => { if (!s.weathers?.length) return 1; const a = s.weathers.includes(env.weather) ? 1 : 0.06, b = s.weathers.includes(env.next) ? 1 : 0.06; return a + (b - a) * env.mix; };
const inZone = (s: Species, q: Pick<BiteQuery, 'kind' | 'floor' | 'region'>) => {
  let w = 0; for (const z of s.zones) w = Math.max(w, kin(z, q.kind), q.kind === 'open' && q.floor > 60 ? kin(z, 'deep') * 0.5 : 0); return w; // 开阔水面底下若很深，沟里的鱼也会上来
};
/** 钩子够不够得着它待的水层。底下比它的水层还浅时，按「贴底」算 */
const inDepth = (s: Species, depth: number, floor: number) => {
  const [a, b] = s.depth, lo = Math.min(a, Math.max(0.5, floor * 0.75)), d = clamp(depth, 0.3, Math.max(0.5, floor)), off = d < lo ? lo - d : d > b ? d - b : 0; if (!off) return 1;
  const w = 1.5 + 0.35 * (b - a) + 0.12 * (d < lo ? lo : b); return Math.max(0.01, Math.exp(-((off / w) ** 2)));
};
const inBait = (s: Species, bait: BiteQuery['bait']) => {
  if (!bait) return s.tier <= 2 ? 0.3 : s.tier <= 3 ? 0.08 : 0.01; let n = 0; for (const t of bait.tags) if (s.baits.includes(t)) n++;
  const fit = n ? 1 + 0.3 * (n - 1) : s.tier <= 2 ? 0.1 : 0.03, k = bait.size; return k ? fit * Math.pow(0.35, Math.max(0, k[0] - s.tier, s.tier - k[1])) : fit;
};
/** 钓点常客：每个有名字的钓点固定偏爱其中几种鱼，熟客知道该去哪儿 */
const homeMul = (s: Species, z: FishZone | null) => (z ? (s.zones.includes(z.kind) ? 0.7 + 1.1 * new Rng(hash('e' + z.id + s.id)).next() : 1) : 1);
/** 秘境里好东西多 */
const secretMul = (s: Species, z: FishZone | null) => (z?.secret ? [0, 0.6, 0.9, 2, 3.2, 4][s.rarity]! : 1);
const boostMul = (s: Species, b?: Record<string, number>) => (b ? (b[s.id] ?? 1) * (b[s.clan] ?? 1) * (b['*'] ?? 1) : 1);
/** 只认地方的鱼：不在它那几个钓点、或秘境没开，就绝不露面 */
const athome = (s: Species, z: FishZone | null, env: EnvState) => !s.spots || (!!z && s.spots.includes(z.id) && (!z.secret || secretOpen(z, env)));
/** 抛竿就会来的鱼。只吃活饵的、海主与天物不在此列 */
const free = (s: Species) => !s.chainOnly && s.tier <= 8;

function weigh(s: Species, q: BiteQuery, dry: number): number {
  if (!athome(s, q.zone, q.env)) return 0; const luck = q.stats.luck, rare = RARE[s.rarity]! * (s.rarity >= 3 ? Math.pow(luck, 0.5 + 0.25 * (s.rarity - 3)) : 1);
  const novel = q.fresh !== false && q.seen && q.seen(s.id) === 0 ? 1.3 + Math.min(3.2, 0.14 * dry) : 1; // 没见过的鱼略微照顾；越久没见着新鱼，照顾得越多
  return rare * TIERW[s.tier]! * inZone(s, q) * inDepth(s, q.depth, q.floor) * inSlots(s, q.env) * inWeather(s, q.env) * inBait(s, q.bait) * homeMul(s, q.zone) * secretMul(s, q.zone) * boostMul(s, q.boost) * novel;
}

// ───── 个体 ─────
const MOODS: Mood[] = ['lie', 'jing', 'chen', 'ao', 'juan'];
/** 脾气跟着天气与性格走：风暴里多烈，静水里多惊，夜里多沉，正午多倦 */
function moodOf(s: Species, env: EnvState, rng: Rng): Mood | undefined {
  if (!rng.chance(0.5)) return undefined; const st = env.lightning, w: Record<Mood, number> = { lie: 1, jing: 1, chen: 1, ao: 0.6 + 0.1 * s.tier, juan: 1 };
  w.lie += 1.2 * st + 0.5 * env.rain; w.jing += env.wind < 2 ? 0.8 : 0; w.chen += env.slot === 'night' ? 0.7 : 0; w.juan += env.slot === 'day' && env.cloud < 0.3 ? 0.9 : 0; w.juan *= 1 - 0.6 * st;
  if (s.style === 'brawler' || s.style === 'tower') w.ao += 0.8; if (s.style === 'runner' || s.style === 'schooler') w.jing += 0.7; if (s.style === 'diver' || s.style === 'clinger') w.chen += 0.7; return rng.weighted(MOODS, (m) => w[m]);
}
export { oddsOf };

// ───── 食物链 ─────
export const eatsIt = (p: Species, prey: Species) => !!p.eats?.some((e) => e === prey.clan || e === prey.id);
const powIn = (s: Species, r: RegionId) => s.pow ?? clamp(s.tier, REGION_G[r] - 2, REGION_G[r] + 1);
/** 能来吃这一环的鱼。海主只看食性与剧情开关；普通鱼不吃比自己级高的，也看不上小太多的——鲸除外，它张嘴就是一整群 */
export function eaters(prey: Species, r: RegionId, flags: Record<string, number>): Species[] {
  return SPECIES.filter((p) => p.regions.includes(r) && p.tier <= 9 && eatsIt(p, prey) && (p.tier === 9 ? !!flags['lord_' + p.id] : p.tier >= prey.tier && (p.tier - prey.tier <= 3 || p.clan === 'whale')));
}
/** 级差 0 / +1 / +2 的来客占比；+3 只在前面全空时顶上 */
const STEPW = [0.45, 0.4, 0.15, 0.02];

// ───── 水情 ─────
const COLOR: Record<ZoneKind, string[]> = {
  shore: ['水清得能数沙粒，影子都往暗处躲。', '浅水发绿，草根边上有动静。'], reef: ['底下花花绿绿，石缝里全是眼睛。', '礁石把浪撕碎了，碎的地方有鱼。'], open: ['一片匀净的蓝，偶尔有银光翻一下。', '水色平平，鱼在路过。'],
  deep: ['水色忽然沉下去，像有人在底下拉了帘子。', '线放下去很久，才觉出底。'], wreck: ['船骨横在底下，每个窗口都住着谁。', '铁锈味。有东西从桅杆后面绕过去了。'], weed: ['藻叶密密地晃，挂底和咬钩很难分清。', '金色的草一直铺下去，草底下是黑的。'],
  cave: ['弦上有回声，底下是空的。', '洞口往外冒冷水，鱼脸朝里排着队。'], ice: ['冰底下透着蓝光，影子走得很慢。', '浮冰咔地响了一声，鱼没动，你动了。'], vent: ['水里一串串往上冒泡，饵下去就半熟了。', '底下有红光一明一暗，像在喘气。'], sky: ['线垂进云里，风在下面。', '云底有影子滑过去，翻身时露出一点天蓝。'],
};
const WX_LINE: Partial<Record<WeatherId, string>> = { rain: '雨点打在水面上，鱼的胆子大了些。', storm: '浪底下乱成一锅，咬钩的都是狠角色。', mist: '雾压着水，弦音传得特别远。', still: '太静了，它们听得见你换脚。', ash: '灰落进水里，有鱼当成饭在吃。', snow: '雪化在水面，底下反倒暖和。', aurora: '光落下来的地方，影子是绿的。' };
const plural = (n: number) => (n > 0.45 ? '多半是' : n > 0.2 ? '常见' : '偶有');

/** 手上任务点名的鱼：条件对得越齐，至少占到一成六的份，免得几十竿等一条。条件不对照样不来 */
function lift(a: { sp: string; w: number }[], q: BiteQuery) {
  for (const id of q.want!) { const x = a.find((k) => k.sp === id), s = SPECIES_MAP.get(id); if (!x || !s) continue; const fit = Math.min(1, inZone(s, q) * inDepth(s, q.depth, q.floor) * inSlots(s, q.env) * inWeather(s, q.env) * Math.min(1, inBait(s, q.bait))), k = 0.16 * fit, rest = a.reduce((n, y) => n + y.w, 0) - x.w; x.w = Math.max(x.w, (rest * k) / (1 - k)); }
}

export function createEcology(o: { make?: MakeFish } = {}): EcologyPlus {
  const make = o.make ?? makeFish; let dry = 0; // 连续多少竿没碰到新鱼
  const table: EcologyPlus['table'] = (q) => { const a: { sp: string; w: number }[] = []; for (const s of speciesIn(q.region.id)) if (free(s)) { const w = weigh(s, q, dry); if (w > 1e-5) a.push({ sp: s.id, w }); } if (q.want?.length) lift(a, q); return a.sort((x, y) => y.w - x.w); };
  const odds = (q: BiteQuery, s: Species, n: number) => ({ big: q.rng.chance(Math.min(0.5, 0.05 * q.stats.big * (1 + 0.4 * n) * (q.zone?.secret ? 1.6 : 1) * (s.tier >= 7 ? 0.7 : 1))), gold: q.rng.chance(Math.min(0.25, (1 / 60) * q.stats.gold * (1 + 0.15 * n))) });
  const spawn = (s: Species, q: BiteQuery, n: number): FishInstance => { const o = odds(q, s, n); return make(s, q.rng, { region: q.region.id, ...o, mood: moodOf(s, q.env, q.rng) ?? null }); };
  /** 等口 3~12 秒：小鱼快、大鱼慢；水里对路的鱼越多来得越快 */
  const waitOf = (tier: number, sum: number, bite: number, u: number, env: EnvState) => clamp((2.6 + 0.95 * tier) * (0.7 + 0.6 * u) * (1.35 - 0.5 * smooth(0.05, 1.6, sum)) * (1 - 0.12 * env.rain) * (env.slot === 'dawn' || env.slot === 'dusk' ? 0.88 : 1) / Math.max(0.3, bite), 3, 12);
  const why = (id: string, q: BiteQuery): WhyNot => {
    const s = SPECIES_MAP.get(id)!, z = inZone(s, q), d = inDepth(s, q.depth, q.floor), t = inSlots(s, q.env), w = inWeather(s, q.env), b = Math.min(1, inBait(s, q.bait)); let text = '条件都对，就看它饿不饿。';
    const spot = s.spots?.map((id) => q.region.zones.find((k) => k.id === id)).find(Boolean);
    if (s.tier === 9) text = '这种大家伙不看饵，只看你弦上挂着谁。'; else if (s.chainOnly) text = '它只吃活的。先钓一条它爱吃的，留在水里。'; else if (!s.regions.includes(q.region.id)) text = `这片海里没有它，去${s.regions.map((r) => REGIONS[r].name).join('、')}找。`;
    else if (spot && !athome(s, q.zone, q.env)) text = q.zone?.id === spot.id || !spot.secret ? `它只在${spot.name}露面，别处等不着。` : `它只认一个地方：${spot.name}。${spot.secret.hint}`;
    else { const m = Math.min(z, d, t, w, b); if (m < 0.5) text = m === z ? `它待在有${s.zones.map((k) => KIND_NAME[k]).join('、')}的地方。` : m === t ? `它${s.times!.map((x) => SLOT_NAME[x]).join('、')}才出来。` : m === w ? `得等天变，它挑天气。` : m === d ? (q.depth < s.depth[0] ? `钩子还得再下深些，大约 ${Math.round(s.depth[0])} 米往下。` : `钩子太深了，它在 ${Math.round(s.depth[1])} 米以上。`) : `饵不对胃口，它爱${s.baits.filter((x) => x !== 'live').slice(0, 2).map((x) => BAIT_NAME[x]).join('和') || '活的'}。`; }
    return { zone: z, depth: d, time: t, weather: w, bait: b, text };
  };
  return {
    table, why,
    roll(q) {
      const r = q.rng, tb = table(q), sum = tb.reduce((a, x) => a + x.w, 0); if (!tb.length || sum <= 0) return null;
      // 老相识：此时此地它本来就可能出现，才会回来找你
      for (const f of q.rivals ?? []) { const s = SPECIES_MAP.get(f.sp); if (!s || !s.regions.includes(q.region.id) || !athome(s, q.zone, q.env)) continue; const fit = inZone(s, q) * inDepth(s, q.depth, q.floor) * inSlots(s, q.env) * inWeather(s, q.env); if (r.chance(0.09 * Math.min(1, fit) + 0.01)) return { fish: { ...f }, wait: waitOf(f.tier, sum, q.stats.bite, r.next(), q.env) }; }
      const id = r.weighted(tb, (x) => x.w)!.sp, s = SPECIES_MAP.get(id)!; if (q.seen) dry = q.seen(id) === 0 ? 0 : dry + 1;
      return { fish: spawn(s, q, 0), wait: waitOf(s.tier, sum, q.stats.bite, r.next(), q.env) };
    },
    predators(chain, q, gear) {
      const link = chain[chain.length - 1]; if (!link) return []; const prey = SPECIES_MAP.get(link.inst.sp); if (!prey) return []; const r = q.rng, all = eaters(prey, q.region.id, q.flags).filter((s) => athome(s, q.zone, q.env)); if (!all.length) return [];
      const had = (s: Species) => chain.some((l) => l.inst.sp === s.id); // 一条链里别老是同一张脸
      const fit = (s: Species) => (s.tier === 9 ? 0.5 + 0.5 * inZone(s, q) : (0.25 + 0.75 * inZone(s, q)) * (0.4 + 0.6 * inSlots(s, q.env)) * (0.5 + 0.5 * inWeather(s, q.env))) * (0.35 + RARE[s.rarity]!) * (s.chainOnly ? 1.8 : 1) * (s.eats!.includes(prey.id) ? 1.5 : 1) * boostMul(s, q.boost) * (q.fresh !== false && q.seen?.(s.id) === 0 ? 1.5 : 1) * (had(s) ? 0.25 : 1);
      const step = (s: Species) => (s.clan === 'whale' ? clamp(Math.round(powIn(s, q.region.id) - powIn(prey, q.region.id)), 1, 3) : clamp(s.tier - prey.tier, 0, 3)), lords = all.filter((s) => s.tier === 9), norm = all.filter((s) => s.tier < 9), out: Species[] = [], n = r.chance(0.55) ? 3 : 2;
      for (const s of lords) if (r.chance(clamp(0.35 * fit(s) + 0.12 * (chain.length - 1), 0.2, 0.75))) { out.push(s); break; }
      const pickOne = (a: Species[]) => { const d = r.weighted([0, 1, 2, 3].filter((k) => a.some((s) => step(s) === k)), (k) => STEPW[k]! * (a.some((s) => step(s) === k && !had(s)) ? 1 : 0.3)); if (d === undefined) return undefined; const c = a.filter((s) => step(s) === d), fresh = c.filter((s) => !out.includes(s)); return r.weighted(fresh.length ? fresh : c, fit); }; // 先定级差再挑鱼，同一种来两条也行
      while (out.length < n && norm.length) { const s = pickOne(norm); if (!s) break; out.push(s); }
      if (!out.length) out.push(...lords.slice(0, 1));
      const fish = out.map((s) => spawn(s, q, chain.length));
      // 至少一道不高于「吃力」：全都打不过时，把最凶的普通鱼换成能找到的最弱的；开局装备太差、连最弱的都嫌凶，就来一条半大的
      const tired = 0.2 * (chain.length - 1), ok = (f: FishInstance) => oddsOf(f.pow + tired, gear) <= 2; // 与 fight/chain.ts 同口径：每多一环，胜算按强度 +0.2 算
      if (norm.length && !fish.some(ok)) { const weak = [...norm].sort((a, b) => powIn(a, q.region.id) - powIn(b, q.region.id))[0]!; let i = fish.length - 1; for (let k = 0; k < fish.length; k++) if (fish[k]!.tier < 9 && (fish[i]!.tier === 9 || fish[k]!.pow > fish[i]!.pow)) i = k; const f = make(weak, r, { region: q.region.id, big: false, gold: false, mood: null }); if (!ok(f)) { const l = weak.len[0], k = l / f.len; f.pow = Math.max(0.5, gear + 1.45 - tired); f.len = l; f.mass *= k * k * k; } if (fish.length < 3 && fish[i]!.tier === 9) fish.push(f); else fish[i] = f; }
      return fish;
    },
    baitable: (link, q) => { const s = SPECIES_MAP.get(link.inst.sp); return !!s && eaters(s, q.region.id, q.flags).some((x) => athome(x, q.zone, q.env)); },
    water(q): WaterRead {
      const t = table({ ...q, fresh: false }), sum = t.reduce((a, x) => a + x.w, 0) || 1, top = t.map((x) => ({ sp: x.sp, p: x.w / sum })).filter((x) => x.p > 0.004), h = hash((q.zone?.id ?? q.region.id) + q.kind), lines = [COLOR[q.kind][h % 2]!];
      const cl = new Map<Clan, number>(); let bigP = 0, avg = 0; for (const x of top) { const s = SPECIES_MAP.get(x.sp)!; cl.set(s.clan, (cl.get(s.clan) ?? 0) + x.p); if (s.tier >= 5) bigP += x.p; avg += x.p * s.tier; }
      const m = [...cl].sort((a, b) => b[1] - a[1])[0]; const wx = WX_LINE[q.env.weather];
      if (bigP > 0.3) lines.push('水里有大的，小鱼都不吭声。'); else if (sum < 0.12) lines.push('没什么动静。换个深浅，或者换个饵。'); else if (m) lines.push(`${plural(m[1])}${CLAN_SAY[m[0]]}。`); if (wx && lines.length < 3) lines.push(wx);
      const novel = q.seen ? top.reduce((a, x) => a + (q.seen!(x.sp) === 0 ? x.p : 0), 0) : 0, b = Math.max(0.3, q.stats.bite); if (novel > 0.25) lines.push('弦上有几个没听过的音。');
      return { title: q.zone?.name ?? KIND_NAME[q.kind], lines, top, novel, wait: [waitOf(Math.max(1, avg - 1), sum, b, 0, q.env), waitOf(Math.min(8, avg + 1), sum, b, 1, q.env)] };
    },
  };
}
const CLAN_SAY: Record<Clan, string> = { silver: '银亮亮的小鱼', reef: '花里胡哨的礁鱼', hunter: '一群急性子的猎手', bill: '带枪的', eel: '滑溜溜的长条', ray: '贴着底飞的扁家伙', bottom: '趴着不动的石头，其中一些是鱼', shell: '穿盔甲的', ink: '一言不合就喷墨的', jelly: '没骨头的', abyss: '自己带灯的', whale: '很大、很慢的影子', ancient: '辈分很高的', spirit: '不太像鱼的东西' };

// ───── 查询辅助 ─────
/** 船在哪儿：钓点与水域类别。没名字的水面按水深归入 shore / open / deep */
export function locate(r: RegionDef, x: number, z: number, floor: number, env?: EnvState): { zone: FishZone | null; kind: ZoneKind } {
  const zone = zoneAt(r, x, z, env); if (zone) return { zone, kind: zone.kind }; if (r.sea.cloudSea) return { zone: null, kind: 'sky' };
  const sd = r.seabed.depth; return { zone: null, kind: floor < Math.min(13, sd * 0.45) ? 'shore' : floor >= Math.max(45, sd * 1.15) ? 'deep' : 'open' };
}
/** 拼一份 BiteQuery。depth 会按当地水深截断 */
export function biteQuery(o: { region: RegionDef; x: number; z: number; field?: Pick<HeightField, 'depthAt'>; floor?: number; depth: number; bait?: BiteQuery['bait']; env: EnvState; rng: Rng } & Partial<Pick<BiteQuery, 'stats' | 'flags' | 'boost' | 'seen' | 'rivals' | 'want'>>): BiteQuery {
  const floor = Math.max(o.floor ?? 0, o.field?.depthAt(o.x, o.z) ?? 0) || o.region.seabed.depth, at = locate(o.region, o.x, o.z, floor, o.env);
  return { region: o.region, x: o.x, z: o.z, zone: at.zone, kind: at.kind, floor, depth: Math.min(o.depth, Math.max(0.5, floor - 0.3)), bait: o.bait ?? null, env: o.env, stats: o.stats ?? { ...BASE_STATS }, flags: o.flags ?? {}, rng: o.rng, boost: o.boost, seen: o.seen, rivals: o.rivals, want: o.want };
}
/** 每天每片海一处鱼汛：某种常见鱼在某个钓点扎堆。鱼市、茶摊都会说起 */
export function dailyRun(r: RegionDef, day: number, seed: number): { zone: FishZone; sp: string; boost: Record<string, number>; text: string } | null {
  const rng = new Rng(hash(r.id + day + ':' + seed)), pool = speciesIn(r.id).filter((s) => free(s) && !s.spots && s.rarity <= 3 && s.tier >= 2), zs = r.zones.filter((z) => !z.secret && pool.some((s) => s.zones.includes(z.kind))); if (!zs.length) return null;
  const zone = rng.pick(zs), s = rng.pick(pool.filter((x) => x.zones.includes(zone.kind))); return { zone, sp: s.id, boost: { [s.id]: 3.5 }, text: rng.pick([`听说${zone.name}这两天${s.name}扎堆，去晚了只剩水。`, `${zone.name}那边，${s.name}多得能绊船。`, `有人在${zone.name}一上午钓了半舱${s.name}，说话声音都大了。`]) };
}

// ───── 内容自检（测试与内容作者用） ─────
export interface Reach { sp: string; region: RegionId; p: number; at: string; depth: number; slot: TimeSlot; weather: WeatherId; tags: BaitTag[] }
const envFor = (r: RegionDef, slot: TimeSlot, w: WeatherId, clock?: number): EnvState => ({ region: r.id, time: r.sky.lockTime ?? { dawn: 6.2, day: 12, dusk: 18.4, night: 23 }[slot], clock: clock ?? { dawn: 6.2, day: 12, dusk: 18.4, night: 23 }[slot], sunDir: [0, 1, 0], moonDir: [0, -1, 0], weather: w, next: w, mix: 0, cloud: 0.3, rain: 0, snow: 0, fog: 0, lightning: w === 'storm' ? 1 : 0, aurora: 0, ash: 0, wind: r.sea.wind, windDir: 0, slot: slotOf(r.sky.lockTime ?? { dawn: 6.2, day: 12, dusk: 18.4, night: 23 }[slot]) });
/** 逐个钓点、时段、天气、深度、单一饵枚举，求某种鱼的最佳咬钩占比。用基础属性、无新鱼保底，得到的是玩家真能碰到的下限 */
export function bestReach(s: Species): Reach | null {
  const eco = createEcology(); let best: Reach | null = null; const rng = new Rng(1), stats = { ...BASE_STATS };
  for (const id of s.regions) {
    const r = REGIONS[id], sd = r.seabed.depth, spots: { zone: FishZone | null; kind: ZoneKind; floor: number; name: string }[] = r.zones.map((z) => ({ zone: z, kind: z.kind, floor: z.depth, name: z.name }));
    if (r.sea.cloudSea) spots.push({ zone: null, kind: 'sky', floor: sd, name: '云面' }); else spots.push({ zone: null, kind: 'shore', floor: Math.min(10, sd * 0.4), name: '岸边' }, { zone: null, kind: 'open', floor: sd, name: '开阔水面' });
    for (const sp of spots) {
      if (inZone(s, { kind: sp.kind, floor: sp.floor, region: r }) < 0.2) continue;
      const mid = (s.depth[0] + s.depth[1]) / 2, ds = [...new Set([s.depth[0] + 0.5, mid, s.depth[1] - 0.5, 0.75 * s.depth[1]].map((d) => Math.round(clamp(d, 0.5, Math.min(sp.floor - 0.3, 250)) * 10) / 10))];
      for (const slot of s.times ?? (['day'] as TimeSlot[])) for (const w of s.weathers?.filter((x) => r.weather.some((y) => y.id === x)) ?? [r.weather[0]!.id]) {
        let env = envFor(r, slot, w); const sec = sp.zone?.secret; if (sec) { const c = sec.time ? sec.time[0] + 0.05 : env.clock; env = envFor(r, slotOf(c!), sec.weather && !sec.weather.includes(w) ? sec.weather[0]! : w, c); if (!secretOpen(sp.zone!, env)) continue; }
        for (const depth of ds) for (const tag of s.baits) { if (tag === 'live') continue; const t = eco.table({ region: r, x: 0, z: 0, zone: sp.zone, kind: sp.kind, floor: sp.floor, depth, bait: { id: tag, tags: [tag] }, env, stats, flags: {}, rng }), sum = t.reduce((a, x) => a + x.w, 0), p = (t.find((x) => x.sp === s.id)?.w ?? 0) / (sum || 1); if (!best || p > best.p) best = { sp: s.id, region: id, p, at: sp.name, depth, slot: env.slot, weather: env.weather, tags: [tag] }; }
      }
    }
  }
  return best;
}
/** 只吃活饵的鱼与海主：本海域里有没有从抛竿能钓到的鱼一路接得上来。返回最短的链，接不上为 null */
export function chainPath(s: Species, max = 6): string[] | null {
  for (const r of s.regions) {
    const flags = { ['lord_' + s.id]: 1 }, pool = speciesIn(r).filter(free), from = new Map<string, string>(), seen = new Set(pool.map((x) => x.id)); let front = pool;
    for (let d = 0; d < max && front.length; d++) { const nx: Species[] = []; for (const p of front) for (const e of eaters(p, r, flags)) { if (e.id === s.id) { const o = [s.id, p.id]; let k = p.id; while (from.has(k)) o.push((k = from.get(k)!)); return o.reverse(); } if (e.tier < 9 && !seen.has(e.id)) { seen.add(e.id); from.set(e.id, p.id); nx.push(e); } } front = nx; }
  }
  return null;
}
