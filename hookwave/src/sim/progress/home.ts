// 归岛的日常：鱼塘长鱼、晒场与池底的离线产出、换日。
import type { MatId } from '../../core/types';
import { clamp } from '../../core/math';
import { build } from './deps';
import { baseXp, perHour } from './economy';
import type { Core } from './core';

/** 生产时钟（秒）：在线时长 + 折算后的离线时长 */
export const prodClock = (c: Core) => c.s.playtime + c.n('offline');
export const pondXpNeed = (lv: number) => Math.round(60 * Math.pow(1.34, lv - 1));
export function growFish(c: Core, f: Core['s']['pond'][number], xp: number) {
  const cap = c.fx('pondLv'); if (f.lv >= cap) return; f.xp += xp; const was = f.lv;
  while (f.lv < cap && f.xp >= pondXpNeed(f.lv)) { f.xp -= pondXpNeed(f.lv); f.lv++; } if (f.lv >= cap) f.xp = 0; if (f.lv > was) c.emit({ k: 'pond', uid: f.uid, lv: f.lv });
}
/** 随行的鱼跟着长经验 */
export function gainPondXp(c: Core, xp: number) { const s = c.s, on = s.presets[s.preset]!.companions; if (xp > 0) for (const f of s.pond) if (on.includes(f.uid)) growFish(c, f, xp * c.fx('pondGrow')); }
/** 喂鱼：舱里的一条换多少经验 */
export const feedXp = (tier: number, pow: number, q: number) => baseXp(tier, pow) * (1.2 + q / 100);

export function pending(c: Core) {
  const s = c.s, cap = c.fx('capHours') || 0, hours = clamp((prodClock(c) - s.homeAt) / 3600, 0, cap || 6), h = perHour(s.lv);
  const coin = Math.floor((h.coin / 60) * c.fx('dryCoin') * hours), mats: Partial<Record<MatId, number>> = {}, baits: Record<string, number> = {};
  const m = Math.floor(c.fx('dryMat') * hours); if (m) { mats.wood = Math.ceil(m / 2); const i = Math.floor(m / 3); if (i) mats.iron = i; const k = m - Math.ceil(m / 2) - i; if (k > 0) mats.silk = k; }
  const roe = Math.floor(c.fx('roe') * hours); if (roe && s.pond.length) for (let i = 0; i < roe; i++) { const cl = `scale:${c.sp(s.pond[i % s.pond.length]!.sp).clan}` as MatId; mats[cl] = (mats[cl] ?? 0) + 1; }
  const b = Math.floor(c.fx('dryBait') * hours * 2); if (b) { const id = [...build().registry.baits.values()].filter((x) => !x.reusable && x.price && x.tier <= Math.max(1, s.lv / 9)).sort((x, y) => y.tier - x.tier || (x.id < y.id ? -1 : 1))[0]?.id; if (id) baits[id] = b; }
  return { coin, mats, baits, hours, capHours: cap };
}
export function collect(c: Core) {
  const p = pending(c); if (p.capHours && p.hours >= p.capHours) c.count('dryfull'); c.s.homeAt = prodClock(c); c.coin(p.coin); c.mats(p.mats); for (const [k, n] of Object.entries(p.baits)) c.item(k, n);
}
/** 塘里的鱼按时间慢慢长；每次换日与离线回来时结算 */
export function pondTime(c: Core, sec: number) { const s = c.s; if (!s.pond.length) return; const v = (perHour(s.lv).xp * 0.05 * c.fx('pondGrow') * sec) / 3600; for (const f of s.pond) growFish(c, f, v); }
