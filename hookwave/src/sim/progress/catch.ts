// 一竿的结算：精通、经验、掉落、入舱、老相识、检查点、链名、纪录、手法熟悉。
import { CHAINS } from '../../data/chains';
import type { ChainEnv } from '../../data/chains';
import type { EnvState, RegionId, SpeciesId, Tech } from '../../core/types';
import { clamp } from '../../core/math';
import { T, t } from '../../i18n';
import type { FightResult, FishInstance, Stats } from '../fight/api';
import type { RodAt } from '../../data/quests/goals';
import { build } from './deps';
import { baseXp, bonusXp, chainMul, EATEN, FIRST_XP, fishValue, fishXp, holdCost, hopsOf, knownMul, questReward, RANK_XP } from './economy';
import type { Save } from './api';
import type { Core } from './core';
import { giftSoul, onCatch as questCatch } from './quests';
import { onCatchBoard } from './board';
import { gainPondXp } from './home';

/** fish：咬钩的那条。没顿竿就放走（left）时 FightResult 里没有它，由游戏层补上，「放走某种鱼」的目标才认得 */
export interface CatchAt { region: RegionId; zone?: string; env: EnvState; fish?: FishInstance }
/** 这一竿最后面对的是谁：起获取末环，没留住取 lost */
export const facing = (r: FightResult, at: Pick<CatchAt, 'fish'>): FishInstance | undefined => (r.outcome === 'landed' || r.outcome === 'released' ? r.links[r.links.length - 1]?.inst : r.lost ?? at.fish ?? r.links[r.links.length - 1]?.inst);
/** 海主与天物不杀，放归也算起获 */
export const isLanded = (r: FightResult) => r.outcome === 'landed' || (r.outcome === 'released' && r.links.some((l) => l.inst.tier >= 9));
const entry = (s: Save, id: SpeciesId) => (s.dex[id] ??= { seen: 0, n: 0, best: 0, big: 0, gold: 0, perfect: 0 });

function learn(c: Core, f: FishInstance, q: number, share: number) {
  const s = c.s, d = entry(s, f.sp), was = c.rank(f.sp), first = d.n === 0; let bonus = 0; const unit = bonusXp(f.tier, f.pow);
  d.seen++; d.n++; if (f.big) d.big++; if (f.gold) d.gold++; if (q >= 95) d.perfect++; if (first) { d.first = s.day; bonus += FIRST_XP; }
  if (f.len > d.best) { if (d.best > 0) c.emit({ k: 'record', sp: f.sp, len: f.len }); d.best = f.len; }
  const now = c.rank(f.sp); if (now > was) for (let r = was + 1; r <= now; r++) bonus += RANK_XP[r]!;
  c.emit({ k: 'dex', sp: f.sp, first, rank: now, ranked: now > was });
  if (now >= 3 && now > was) c.emit({ k: 'soul', sp: f.sp, rank: (now - 2) as 1 | 2 | 3 });
  if (f.sp === 'sardine' && d.n >= 3) giftSoul(c, 'sardine'); // 开场第三尾沙丁必得第一枚魄
  return fishXp(f, q, s.lv) * knownMul(d.n, f.tier) * share + unit * bonus * (1 + c.fx('firstXp'));
}
function drops(c: Core, f: FishInstance, st: Stats, region: RegionId) {
  const g = c.rng('drop'), sp = c.sp(f.sp), luck = st.luck; const n = Math.ceil(f.tier / 2) * (f.big ? 2 : 1); c.mat(`scale:${sp.clan}`, n + (g.chance(clamp((luck - 1) * 0.8)) ? 1 : 0));
  if (g.chance(clamp((0.2 + 0.05 * f.tier) * luck * (f.big ? 2 : 1)))) c.mat(`core:${region}`, 1); if (f.tier >= 9) c.mat(`core:${region}`, 3);
  // 首次另有三颗珍珠；重温时遗物照给，好让一位海主能配出不止一件装备
  if (f.tier >= 9) { c.mat(`relic:${f.sp}`, 1); if (!c.s.flags['relic:' + f.sp]) { c.pearl(3); c.s.flags['relic:' + f.sp] = 1; } }
  let p = 0; if (f.gold) p += 1 + Math.floor(f.tier / 4); if (g.chance(clamp((f.big ? 0.12 : 0) + (f.tier >= 9 ? 0.5 : f.tier >= 7 ? 0.14 : f.tier >= 5 ? 0.03 : 0) * luck))) p++; c.pearl(p);
}
/** 入舱。放不下就把最不值钱的放回海里，宁可少带也不丢大鱼 */
function stow(c: Core, fs: (FishInstance & { q: number; cm?: number })[], max: number) {
  const s = c.s; s.hold.push(...fs); const used = () => s.hold.reduce((a, f) => a + holdCost(f.tier), 0); if (used() <= max) return;
  while (used() > max && s.hold.length) { let k = 0, v = Infinity; s.hold.forEach((f, i) => { const x = fishValue(c.sp(f.sp), f) / holdCost(f.tier); if (x < v) { v = x; k = i; } }); s.hold.splice(k, 1); c.count('overboard'); }
  c.emit({ k: 'full' });
}
function rival(c: Core, f: FishInstance, region: RegionId) {
  const s = c.s, i = s.rivals.findIndex((r) => r.uid === f.uid); if (i >= 0) s.rivals.splice(i, 1);
  const grow = 1 + 0.05 / (1 + (f.scar ?? 0) * 0.6); s.rivals.push({ ...f, len: f.len * grow, mass: f.mass * grow ** 3, scar: (f.scar ?? 0) + 1, region });
  while (s.rivals.length > 8) { let k = 0, v = Infinity; s.rivals.forEach((r, j) => { const x = fishValue(c.sp(r.sp), { ...r, q: 50 }) * (1 + (r.scar ?? 1)); if (x < v && j < s.rivals.length - 1) { v = x; k = j; } }); s.rivals.splice(k, 1); }
  c.emit({ k: 'rival', sp: f.sp });
}
function names(c: Core, r: FightResult, at: CatchAt) {
  const f = r.links.map((l) => l.inst), e: ChainEnv = { f, sp: f.map((x) => c.sp(x.sp)), n: f.length, region: at.region, env: at.env, r }; let old: string | null = null;
  // 一竿应验好几个名字时，头一个给足，其余越排越薄：否则开局撞上一条七环，报酬能顶两小时
  CHAINS.filter((d) => d.test(e) && (!c.s.chains.includes(d.id) || ((old = d.name), false))).sort((a, b) => b.min - a.min).forEach((d, i) => {
    c.s.chains.push(d.id); c.emit({ k: 'chain', name: d.name, first: true }); const p = questReward(c.s.lv, (d.min * 0.35) / (1 + i * 1.5)); c.coin(p.coin); c.xp(p.xp); if (d.pearl) c.pearl(d.pearl);
  });
  if (old && !c.ev.some((x) => x.k === 'chain')) c.emit({ k: 'chain', name: old, first: false });
}
/** 用掉一枚饵；用完就从所有方案里摘下来 */
function useBait(c: Core) {
  const s = c.s, id = s.presets[s.preset]!.bait; if (!id) return; const b = build().registry.baits.get(id); if (b?.reusable) return;
  c.item(id, -1); if (!s.baits[id]) { for (const p of s.presets) if (p.bait === id) p.bait = undefined; c.emit({ k: 'note', text: b ? T`You just used your last ${b.name}.` : t("You're out of bait.") }); }
}
const record = (s: Save, k: string, v: number, low = false) => { const o = s.records[k]; if (o === undefined || (low ? v < o : v > o)) s.records[k] = v; };

export function addCatch(c: Core, r: FightResult, at: CatchAt, st: Stats, holdMax: number) {
  const s = c.s, rod: RodAt = { region: at.region, zone: at.zone, env: at.env }, landed = isLanded(r), links = r.links, last = links[links.length - 1], who = facing(r, at);
  c.count('casts'); if (r.outcome !== 'left') useBait(c);
  if (!links.length && (r.outcome === 'left' || r.outcome === 'spooked')) { if (who) entry(s, who.sp).seen++; c.count(r.outcome); questCatch(c, who && r.outcome === 'left' ? { ...r, links: [{ inst: who, quality: 0 }] } : r, rod); return; }
  c.count('fights'); c.count('fightSec', Math.round(r.time)); c.count('perfects', r.perfects); c.count('strings', r.strings); c.count('earlies', r.earlies); c.count('breaks', r.breaks);
  const fam = c.fx('famMul'); for (const [k, v] of Object.entries(r.techs) as [Tech, { perfect: number; good: number; miss: number }][]) { if (v.perfect + v.good) s.fam[k] = (s.fam[k] ?? 0) + (v.perfect + v.good) * fam; if (!r.taught && !s.taught.includes(k)) s.taught.push(k); } for (const k of r.taught ?? []) if (!s.taught.includes(k)) s.taught.push(k);
  let xp = 0; const hops = Math.max(0, links.length - 1), mul = chainMul(hopsOf(links.map((l) => l.inst.sp)), st.chain);
  if (landed) {
    const top = last!.inst; if (top.tier >= 9) c.flag('giant_' + top.sp);
    for (const l of links) { xp += learn(c, l.inst, l.quality, l === last ? mul : mul * EATEN); drops(c, l.inst, st, at.region); if (l.inst.mood) c.count('mood:' + l.inst.mood); const i = s.rivals.findIndex((x) => x.uid === l.inst.uid); if (i >= 0) { s.rivals.splice(i, 1); c.count('rivalWon'); } }
    if (r.outcome === 'landed') stow(c, links.filter((l) => l.inst.tier < 9).map((l) => ({ ...l.inst, q: Math.round(l.quality), ...(hops ? (l === last ? { cm: mul } : { cm: mul * EATEN, eaten: true as const }) : {}) })), holdMax);
    record(s, 'chain', links.length); record(s, 'combo', r.maxCombo); record(s, 'mass', top.mass); record(s, `fast:${top.tier}`, Math.round(r.time * 10) / 10, true); if (!r.misses && top.tier > (s.records.nohurt ?? 0)) s.records.nohurt = top.tier;
    if (hops) names(c, r, at); if (s.checkpoint?.sp === top.sp) delete s.checkpoint;
    if (s.flags['sea:skysea'] && at.region === 'sunny' && links.some((l) => l.inst.sp === 'sardine')) c.count('homeagain');
    c.count('landed');
  } else if (r.outcome === 'released') { // 溜赢了又放走：认得它了，钱不要，经验照给七成
    if (last) { xp += learn(c, last.inst, last.quality, 0.7); c.freed(last.inst.sp, last.inst.tier); }
  } else {
    for (const l of links) xp += learn(c, l.inst, l.quality, 0.5); // links 是已经溜赢、挂在水里当饵的前几环
    c.count(r.outcome); if (links.length) c.count('chainLost');
    const f = r.lost ?? at.fish; if (f) { const d = entry(s, f.sp); d.seen++; d.lost = (d.lost ?? 0) + 1; xp += baseXp(f.tier, f.pow) * clamp(r.time / 60, 0, 1) * 0.15;
      if (f.tier >= 9 && r.phase) { s.checkpoint = { sp: f.sp, phase: r.phase }; c.emit({ k: 'checkpoint', sp: f.sp, phase: r.phase }); }
      else if (f.tier >= 5 && f.tier < 9 && r.outcome !== 'fled') rival(c, f, at.region); }
  }
  xp *= st.xp * (1 + c.fx('xp')); c.xp(xp); gainPondXp(c, xp * 0.35);
  questCatch(c, r, rod); onCatchBoard(c, r, rod);
}
