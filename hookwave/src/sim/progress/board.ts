// 委托板：按海域、等级、见过的鱼生成要求，先估「要花几分钟、有多难」，再按同一把尺子定报酬。
import { REGIONS } from '../../data/regions';
import { SPECIES, speciesIn } from '../../data/species';
import { MOVE_MAP } from '../../data/moves';
import { MOOD_INFO, REGION_G, TTK } from '../fight/api';
import type { FightResult, Mood } from '../fight/api';
import { t as tr } from '../../i18n';
import type { MatId, RegionId, Species, Tech, TimeSlot } from '../../core/types';
import { clamp } from '../../core/math';
import type { Rng } from '../../core/rng';
import { countCatch } from '../../data/quests/goals';
import type { RodAt } from '../../data/quests/goals';
import { isOpen } from '../../data/unlocks';
import { build } from './deps';
import { questReward } from './economy';
import type { Contract } from './api';
import type { Core } from './core';
import { VOICES } from './boardText';

/** 能点名要的天气：晴天多云不算条件 */
const ASK_WEATHER = new Set(['mist', 'rain', 'storm', 'ash', 'snow', 'aurora', 'still']);
export const contractNeed = (w: Contract['want']) => (w.n > 0 ? w.n : w.techN ?? 1);
/** 同时能揽几份 */
export const TAKE_MAX = 4;

interface Draft { w: Contract['want']; kind: 'n' | 'c' | 't'; min: number; /** 难度 0..5，决定珍珠与额外之物 */ hard: number }
const kindOf = (w: Contract['want']): Draft['kind'] => (w.n === 0 ? 't' : w.chainMin ? 'c' : 'n');
/** 该鱼在板上可点名：不是海主天物，不是只吃活饵的（除非已会接链） */
const askable = (s: Species, lv: number) => s.tier <= 8 && !s.spots && (!s.chainOnly || lv >= 16);
const oneMin = (tier: number) => (TTK[clamp(Math.round(tier), 1, 10)]! * 1.2 + 62) / 60;

function draft(c: Core, rg: RegionId, g: Rng): Draft | null {
  const s = c.s, lv = s.lv, G = REGION_G[rg], pool = speciesIn(rg).filter((x) => askable(x, lv)), known = pool.filter((x) => (s.dex[x.id]?.n ?? 0) > 0); if (!pool.length) return null;
  const topTier = clamp(Math.floor(G + 0.5), 2, 7), hardOk = isOpen('chainhard', lv);
  const kinds: [string, number][] = [['fish', 5], ['clan', 2.5], ['size', known.length > 2 ? 3 : 0], ['quality', lv >= 3 ? 2 : 0], ['chain', lv >= 3 ? 2.5 : 0], ['tech', 2.5], ['any', 2], ['mood', known.length > 3 ? 1.2 : 0]];
  const kind = g.weighted(kinds, (k) => k[1])![0];
  let d: Draft;
  if (kind === 'fish') {
    const x = g.weighted(pool, (q) => (6 - q.rarity) * (s.dex[q.id]?.n ? 1 : 1.6) * (q.tier <= topTier ? 1 : 0.15))!; const n = x.tier >= 7 ? 1 : x.rarity >= 3 ? 1 : x.tier >= 5 ? g.int(1, 2) : g.int(2, 4);
    d = { w: { sp: x.id, n }, kind: 'n', min: n * oneMin(x.tier) * (1.6 + 0.8 * x.rarity) * (x.times || x.weathers ? 1.25 : 1), hard: x.rarity * 0.7 + (x.tier > G ? 1 : 0) };
  } else if (kind === 'clan') {
    const cl = g.pick([...new Set(pool.map((q) => q.clan))]), tier = pool.filter((q) => q.clan === cl).reduce((a, q) => a + q.tier, 0) / pool.filter((q) => q.clan === cl).length, n = tier > 4.5 ? g.int(2, 3) : g.int(3, 5);
    d = { w: { clan: cl, n }, kind: 'n', min: n * oneMin(tier) * 2.2, hard: 1 };
  } else if (kind === 'size') {
    const x = g.pick(known), q = g.range(0.45, hardOk ? 0.9 : 0.75), len = x.len[0] + (x.len[1] - x.len[0]) * q, sizeMin = len < 1 ? Math.round(len * 100) / 100 : Math.round(len * 10) / 10;
    d = { w: { sp: x.id, n: 1, sizeMin }, kind: 'n', min: oneMin(x.tier) * (1.8 + 0.6 * x.rarity) * Math.min(5, 0.8 / (1 - q)), hard: 1 + q * 2 };
  } else if (kind === 'quality') {
    const tm = clamp(topTier - g.int(0, 2), 2, 6), n = g.int(1, 3), qm = g.pick(hardOk ? [60, 70, 80, 90] : [50, 60, 70]);
    d = { w: { tierMin: tm, n, qualityMin: qm }, kind: 'n', min: n * oneMin(tm + 0.7) * (1 + (qm - 40) / 45), hard: (qm - 40) / 14 };
  } else if (kind === 'chain') {
    const n = lv < 6 ? 2 : g.int(2, hardOk ? (lv >= 30 ? 5 : 4) : 3), tm = g.chance(0.4) ? clamp(topTier - 1, 3, 7) : undefined;
    d = { w: { n: 1, chainMin: n, tierMin: tm }, kind: 'c', min: 2 + n * oneMin(topTier - 0.5) * 1.35, hard: n - 1 };
  } else if (kind === 'tech') {
    const ts = [...new Set(pool.filter((q) => q.tier <= topTier + 1).flatMap((q) => q.moves.map((m) => MOVE_MAP.get(m.id)!.tech)))].filter((t) => t !== 'steer' || G >= 4); if (!ts.length) return null; const t = g.pick(ts), n = g.int(5, 9) + Math.floor(lv / 12);
    d = { w: { n: 0, tech: t, techN: n }, kind: 't', min: 3 + n * 0.95, hard: 1 };
  } else if (kind === 'mood') {
    const m = g.pick(Object.keys(MOOD_INFO) as Mood[]), n = g.int(1, 3); d = { w: { mood: m, n, tierMin: Math.max(1, topTier - 2) }, kind: 'n', min: n * oneMin(topTier - 1) * 5, hard: 1.4 };
  } else {
    const tm = clamp(topTier - g.int(0, 1), 2, 7), n = g.int(2, 4); d = { w: { tierMin: tm, n }, kind: 'n', min: n * oneMin(tm + 0.4) * 1.3, hard: 0.6 };
  }
  // 附加条件：等级越高越爱刁难，最多两条，且不与主体打架
  const add: [string, number][] = d.kind === 't' ? [] : [['slot', 1.4], ['noSkill', lv >= 4 ? 1.2 : 0], ['noMiss', lv >= 6 ? 1 : 0], ['tech', d.w.sp ? 1.2 : 0], ['within', lv >= 8 && d.kind === 'n' ? 1 : 0], ['weather', d.w.sp ? 0 : 0.8], ['early', lv >= 10 ? 0.8 : 0], ['strings', lv >= 12 && (d.w.tierMin ?? 0) >= 3 ? 0.7 : 0]];
  const want = g.chance(lv < 4 ? 0.15 : 0.45) ? (hardOk && g.chance(0.3) ? 2 : 1) : 0; const used = new Set<string>(), spd = d.w.sp ? SPECIES.find((x) => x.id === d.w.sp)! : null, tier = spd?.tier ?? d.w.tierMin ?? topTier - 1;
  for (let i = 0; i < want; i++) {
    const a = g.weighted(add.filter((x) => !used.has(x[0])), (x) => x[1]); if (!a) break; used.add(a[0]);
    if (a[0] === 'slot') { if (REGIONS[rg].sky.lockTime !== undefined) continue; const sl = g.pick(spd?.times ?? (['dawn', 'dusk', 'night'] as TimeSlot[])); d.w.slot = sl; d.min *= 1.2; d.hard += 0.4; }
    else if (a[0] === 'noSkill') { d.w.noSkill = true; d.min *= 1.35; d.hard += 0.9; }
    else if (a[0] === 'noMiss') { if (tier >= 6 && lv < 40) continue; d.w.noMiss = true; d.min *= 1.3 + tier * 0.2; d.hard += 1 + tier * 0.15; }
    else if (a[0] === 'tech') { const ts = spd!.moves.map((m) => MOVE_MAP.get(m.id)!.tech); const t: Tech = g.pick(ts); d.w.tech = t; d.w.techN = tier >= 3 ? 2 : 1; d.min *= 1.2; d.hard += 0.5; }
    else if (a[0] === 'within') { d.w.within = Math.max(20, Math.round((TTK[clamp(tier, 1, 10)]! * 0.95) / 5) * 5); d.min *= 1.35; d.hard += 0.8; }
    else if (a[0] === 'weather') { const ws = REGIONS[rg].weather.filter((w) => ASK_WEATHER.has(w.id)); if (!ws.length) continue; const w = g.weighted(ws, (q) => q.w)!, all = REGIONS[rg].weather.reduce((a, q) => a + q.w, 0); d.w.weather = [w.id]; d.min *= clamp((0.4 * all) / w.w, 1.1, 2.4); d.hard += 0.5; }
    else if (a[0] === 'early') { d.w.early = tier >= 4 ? 2 : 1; d.min *= 1.3; d.hard += 0.8; }
    else if (a[0] === 'strings') { d.w.strings = 1; d.min *= 1.2; d.hard += 0.6; }
  }
  return d;
}

const spell = (giver: string, w: Contract['want'], say: readonly [number, number]): string | null => { const v = VOICES.find((x) => x.id === giver), a = v?.[kindOf(w)]?.[say[0]]; return a ? (v!.z?.[say[1]] ? `${a} ${v!.z[say[1]]}` : a) : null; };
/** 条子上写的话。按编号现查，换了语言旧条子也跟着换；要什么、几条、什么条件由界面写成签条 */
export const gigText = (b: Contract): string => (b.say && spell(b.giver, b.want, b.say)) || b.text;

export function makeContract(c: Core, g: Rng, avoid: { text: string; giver: string; key: string }[] = []): Contract | null {
  const s = c.s, regs = s.unlocked.filter((r) => speciesIn(r).length > 0); if (!regs.length) return null;
  for (let tries = 0; tries < 24; tries++) {
    const rg = g.chance(0.68) && regs.includes(s.region) ? s.region : g.pick(regs.slice(-3)); const d = draft(c, rg, g); if (!d) continue;
    const key = JSON.stringify([d.w.sp, d.w.clan, d.w.tech, d.kind]); if (tries < 16 && avoid.some((a) => a.key === key)) continue;
    const vs = VOICES.filter((v) => (!v.at || v.at === rg) && !(v.until && s.flags[v.until]) && (v[d.kind]?.length ?? 0) > 0 && (tries > 10 || !avoid.some((a) => a.giver === v.id))); if (!vs.length) continue;
    const v = g.weighted(vs, (x) => (x.at ? 1.5 : 1))!, say: [number, number] = [g.int(0, v[d.kind]!.length - 1), v.z && g.chance(0.6) ? g.int(0, v.z.length - 1) : -1], text = spell(v.id, d.w, say)!; if (tries < 16 && avoid.some((a) => a.text.startsWith(v[d.kind]![say[0]]!))) continue;
    // 鱼本身也能卖，所以只按七成工时算，再按难度加码
    const lvR = Math.max(2, (REGIONS[rg].level[0] + REGIONS[rg].level[1]) / 2 * 0.4 + s.lv * 0.6), pay = questReward(Math.min(60, lvR), d.min * 0.7 * (1 + 0.12 * d.hard)), k = 1 + c.fx('boardPay');
    const reward: Contract['reward'] = { coin: Math.round((pay.coin * k) / 5) * 5, xp: pay.xp };
    const roll = g.next();
    if (roll < 0.3) reward.mats = { [g.pick(['wood', 'iron', 'silk'] as MatId[])]: g.int(3, 6) + Math.floor(d.hard * 2) };
    else if (roll < 0.55) reward.mats = { [`core:${rg}`]: 1 + Math.floor(d.hard / 1.6) };
    else if (roll < 0.75) { const bs = [...build().registry.baits.values()].filter((b) => !b.reusable && b.price && b.tier <= s.lv / 7 + 2); if (bs.length) reward.bait = { [g.pick(bs).id]: g.int(4, 8) }; }
    if (d.hard >= 3.2) reward.pearl = 1 + (d.hard >= 4.6 ? 1 : 0);
    return { id: `c${s.day}_${c.count('contractId')}`, giver: v.id, text, say, region: rg, want: d.w, prog: 0, reward, expire: s.day + g.int(3, 5), taken: false };
  }
  return null;
}
const keyOf = (x: Contract) => JSON.stringify([x.want.sp, x.want.clan, x.want.tech, kindOf(x.want)]);
/** 撤掉过期与没人接的，补满格子。已揽下的不动 */
export function refill(c: Core, all = false) {
  const s = c.s, g = c.dayRng('board' + c.n('contractId')); s.board = s.board.filter((b) => b.taken || (!all && b.expire > s.day)); const n = c.fx('board') + s.board.filter((b) => b.taken).length;
  for (let guard = 0; s.board.length < n && guard < 12; guard++) { const x = makeContract(c, g, s.board.map((b) => ({ text: b.text, giver: b.giver, key: keyOf(b) }))); if (!x) return; s.board.push(x); }
  s.boardDay = s.day;
}
/** 揽下的过期作废：只扣面子，不扣钱 */
export function expire(c: Core) { for (const b of c.s.board) if (b.taken && b.expire < c.s.day && b.prog < contractNeed(b.want)) { c.emit({ k: 'note', text: tr('A gig ran out of time. They found somebody else.') }); c.count('contractLost'); } c.s.board = c.s.board.filter((b) => !b.taken || b.expire >= c.s.day || b.prog >= contractNeed(b.want)); }
export function onCatchBoard(c: Core, r: FightResult, at: RodAt) {
  for (const b of c.s.board) {
    if (!b.taken) continue; const need = contractNeed(b.want); if (b.prog >= need) continue; const w = b.want; let v = 0;
    if (w.n === 0 && w.tech) { const t = r.techs[w.tech]; v = t ? t.perfect + t.good : 0; }
    else { const { chainMin, ...rest } = w; if (chainMin) { const last = r.links[r.links.length - 1]; v = r.links.length >= chainMin && last && (w.tierMin ?? 0) <= last.inst.tier && countCatch({ g: 'catch', ...rest, tierMin: undefined, n: 1 }, r, at) > 0 ? 1 : 0; } else v = b.region === at.region ? countCatch({ g: 'catch', ...rest }, r, at) : 0; }
    if (!v) continue; b.prog = Math.min(need, b.prog + v); c.emit({ k: 'contract', id: b.id, state: b.prog >= need ? 'ready' : 'step' });
  }
}
export function payout(c: Core, b: Contract) {
  const r = b.reward; c.s.board = c.s.board.filter((x) => x.id !== b.id); c.count('contracts'); c.emit({ k: 'contract', id: b.id, state: 'done' });
  if (r.coin) c.coin(r.coin); if (r.xp) c.xp(r.xp); if (r.pearl) c.pearl(r.pearl); c.mats(r.mats); for (const [k, n] of Object.entries(r.bait ?? {})) c.item(k, n);
}
