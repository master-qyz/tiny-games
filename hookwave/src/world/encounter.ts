// 奇遇的挑选与结算。内容在 data/encounters.ts；这里只管「现在该遇到哪一段、选了之后得到什么」，改存档由游戏层照结果去做。
import { T, t } from '../i18n';
import { clamp } from '../core/math';
import { Rng, hash } from '../core/rng';
import type { EnvState, MatId, RegionDef } from '../core/types';
import { ENCOUNTERS, ENCOUNTER_MAP, TRINKETS, type EncChoice, type EncFx, type EncOn, type EncOut, type Encounter } from '../data/encounters';
import { speciesIn } from '../data/species';
import { REGION_G, type FishInstance } from '../sim/fight/api';
import { questReward } from '../sim/progress/economy';
import { makeFish } from '../sim/fight/fish';
import type { MakeFish } from './ecology';

export interface EncCtx { region: RegionDef; env: EnvState; flags: Record<string, number>; lv: number; day: number }
/** 结算结果：数额已折成实数，flags 直接逐条写进存档（含「见过」与日期戳） */
export interface EncResult {
  text: string; coin: number; xp: number; pearl: number; mats: Partial<Record<MatId, number>>; bait: EncFx['bait'] | null; flags: Record<string, number>;
  boost: EncFx['boost'] | null; weather: EncFx['weather'] | null; hours: number; spawn: EncFx['spawn'] | null; buff: EncFx['buff'] | null; fight: FishInstance | null; /** 新标到海图上的秘境 id */ reveal: string | null; next: Encounter | null;
}
const SEEN = (id: string) => 'enc:' + id, STAMP = (f: string) => f + '@';
/** 海图上已标出的秘境旗标 */
export const chartFlag = (zone: string) => 'chart:' + zone;

export function fits(e: Encounter, c: EncCtx): boolean {
  if (e.inner || (e.regions && !e.regions.includes(c.region.id)) || e.not?.includes(c.region.id) || (e.lv ?? 0) > c.lv) return false;
  if (e.slots && !e.slots.includes(c.env.slot)) return false; if (e.weathers && !e.weathers.includes(c.env.weather)) return false;
  if (e.until && c.flags[e.until]) return false; const seen = c.flags[SEEN(e.id)]; if (seen && (e.once || c.day - (seen - 1) < (e.gap ?? 5))) return false;
  return (e.need ?? []).every((n) => !!c.flags[n.flag] && c.day - (c.flags[STAMP(n.flag)] ?? 0) >= (n.days ?? 0));
}
/** 挑一段奇遇；没有合适的返回 null（瓶与箱改用 trinket） */
export const pickEncounter = (on: EncOn, c: EncCtx, rng: Rng): Encounter | null => rng.weighted(ENCOUNTERS.filter((e) => e.on === on && fits(e, c)), (e) => (e.w ?? 1) * (e.regions ? 1.8 : 1)) ?? null;
/** 打开瓶子或箱子：六成是奇遇，其余是寻常东西。返回 Encounter 或一条现成结果 */
export function openFind(kind: 'bottle' | 'crate', c: EncCtx, rng: Rng): { enc: Encounter } | { out: EncResult } {
  const e = rng.chance(0.6) ? pickEncounter(kind, c, rng) : null; if (e) return { enc: e };
  const k = `trinket:${kind}`, last = c.flags[k] ?? 0, L = TRINKETS[kind], i = (last + 1 + rng.int(0, L.length - 3)) % L.length; // 不连着给同一样
  const r = settle(L[i]!, c, rng); r.flags[k] = i; return { out: r };
}
/** 选项此刻能不能点；不能则返回原因 */
export function blocked(ch: EncChoice, s: { coin: number; lv: number; flags: Record<string, number>; mats: Partial<Record<MatId, number>> }): string | null {
  const n = ch.need; if (!n) return null; if (n.coin && s.coin < questReward(s.lv, n.coin).coin) return T`Costs ${questReward(s.lv, n.coin).coin} Clams`; if (n.flag && !s.flags[n.flag]) return t("Something's missing"); if (n.mat && (s.mats[n.mat[0]] ?? 0) < n.mat[1]) return t('Not enough materials'); return null;
}
export function resolve(e: Encounter, choice: number, c: EncCtx, rng: Rng, make: MakeFish = makeFish): EncResult {
  const ch = e.choices[clamp(choice, 0, e.choices.length - 1)]!, r = settle(rng.weighted(ch.outs, (o) => o.w ?? 1) ?? ch.outs[0]!, c, rng, make); r.flags[SEEN(e.id)] = c.day + 1; return r;
}
function settle(out: EncOut, c: EncCtx, rng: Rng, make: MakeFish = makeFish): EncResult {
  const f = out.fx ?? {}, money = (m?: number) => (m ? Math.sign(m) * questReward(c.lv, Math.abs(m)).coin : 0), flags: Record<string, number> = {}, mats: Partial<Record<MatId, number>> = {};
  for (const k in f.flags) { flags[k] = f.flags[k]!; flags[STAMP(k)] = c.day; }
  for (const k in f.mats) { const id = (k === 'core:@' ? `core:${c.region.id}` : k) as MatId; mats[id] = (mats[id] ?? 0) + f.mats[k as MatId]!; }
  let xp = f.xp ? questReward(c.lv, f.xp).xp : 0, reveal: string | null = null;
  if (f.reveal) { const z = c.region.zones.filter((k) => k.secret && !c.flags[chartFlag(k.id)]); if (z.length) { reveal = rng.pick(z).id; flags[chartFlag(reveal)] = 1; } else xp += questReward(c.lv, 5).xp; } // 都标过了，折成见识
  return { text: out.text, coin: money(f.coin), xp, pearl: f.pearl ?? 0, mats, bait: f.bait ?? null, flags, boost: f.boost ?? null, weather: f.weather ?? null, hours: f.hours ?? 0, spawn: f.spawn ?? null, buff: f.buff ?? null, reveal, next: f.next ? ENCOUNTER_MAP.get(f.next) ?? null : null, fight: f.fight ? foe(f.fight, c, rng, make) : null };
}
/** 奇遇里冲出来的那条鱼：以该等级常见的体型为准上下浮动 */
function foe(f: NonNullable<EncFx['fight']>, c: EncCtx, rng: Rng, make: MakeFish): FishInstance | null {
  const want = clamp(Math.round(2 + c.lv * 0.07) + f.tier, 1, 7), all = speciesIn(c.region.id).filter((s) => s.tier <= 7), near = (l: typeof all) => l.filter((s) => Math.abs(s.tier - want) <= 1), pool = near(all.filter((s) => s.clan === f.clan)), s = rng.weighted(pool.length ? pool : near(all).length ? near(all) : all, (x) => 1 / (1 + 2 * Math.abs(x.tier - want)) / x.rarity);
  if (!s) return null; const i = make(s, rng, { region: c.region.id, big: !!f.big, gold: false, mood: f.mood ?? null }); i.pow = Math.min(i.pow, REGION_G[c.region.id] + 1); return i;
}
/** 行船途中的奇遇节拍：满帆跑上四到七分钟来一段；刚遇过别的就往后推 */
export function createSeaPacer(seed: number | string = 1): { tick(dt: number, sailing: boolean): boolean; defer(sec?: number): void } {
  const rng = new Rng(hash('pace' + seed)); let left = rng.range(150, 260);
  return { tick(dt, sailing) { if (sailing) left -= dt; if (left > 0) return false; left = rng.range(240, 420); return true; }, defer(sec = 110) { left = Math.max(left, sec); } };
}
