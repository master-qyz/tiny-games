// 成长模块内部共用的上下文：改钱、改货、升级、发事件都走这里，别处不直接动这些字段。
import { hash, Rng } from '../../core/rng';
import { sp as species, SPECIES_MAP } from '../../data/species';
import type { Clan, MatId, RegionId, Species, SpeciesId } from '../../core/types';
import { CLANS } from '../../data/clans';
import { REGIONS } from '../../data/regions';
import { P, T } from '../../i18n';
import type { FightResult, FishInstance } from '../fight/api';
import type { EnvState } from '../../core/types';
import type { QuestDef } from '../../data/quests/types';
import { defNow } from '../../data/quests/text';
import { HOME, HOME_BASE } from '../../data/home';
import type { HomeFx } from '../../data/home';
import { PAINT_MAP } from '../../data/shop';
import { SHIPS } from '../../data/ids';
import type { ShipId } from '../../data/ids';
import { unlocksAt } from '../../data/unlocks';
import { build } from './deps';
import { MAX_LV, XP_TO_COIN, xpNeed } from './economy';
import type { Cost, PEvent } from './api';
import type { FullSave } from './save';

export interface CatchLink { f: FishInstance; sp: Species; q: number }
/** 一竿的整理结果。lost 为没起上来的那条（断线、脱钩时的末环） */
export interface CatchInfo { r: FightResult; landed: boolean; got: CatchLink[]; eaten: CatchLink[]; lost: CatchLink | null; at: { region: RegionId; zone?: string; env: EnvState } }

export const RANKS = [1, 3, 6, 15, 30], RANKS_BIG = [1, 1, 2, 4, 7];
export class Core {
  ev: PEvent[] = []; rev = 0; /** 当前所在钓点，不进存档 */ zone: string | null = null; qmap: Map<string, QuestDef>;
  constructor(public s: FullSave, public quests: QuestDef[]) { this.qmap = new Map(quests.map((q) => [q.id, q])); }
  /** 任务一律从这里取：天物走后要换成事后版 */
  def(id: string): QuestDef | undefined { const d = this.qmap.get(id); return d && defNow(d, this.s.flags); }
  emit(e: PEvent) { this.ev.push(e); }
  drain(): PEvent[] { const e = this.ev; this.ev = []; return e; }
  /** 每次取用都往前走一格，读档重来结果不变 */
  rng(tag: string): Rng { return new Rng(hash(tag) ^ Math.imul(this.s.seed, 2654435761) ^ this.count('rng')); }
  /** 某日的固定随机：货架、行情、委托 */
  dayRng(tag: string, day = this.s.day): Rng { return new Rng(hash(`${tag}:${day}`) ^ this.s.seed); }
  count(k: string, v = 1): number { return (this.s.count[k] = (this.s.count[k] ?? 0) + v); }
  n(k: string): number { return this.s.count[k] ?? 0; }
  sp(id: SpeciesId): Species { return species(id); }
  coin(v: number) { v = Math.round(v); if (!v) return; if (v < 0) this.count('spent', -v); else this.count('earned', v); this.s.coin = Math.max(0, this.s.coin + v); this.emit({ k: 'coin', v }); }
  pearl(v: number) { if (!v) return; this.s.pearl = Math.max(0, this.s.pearl + v); this.emit({ k: 'pearl', v }); }
  token(v: number) { if (!v) return; this.s.token = Math.max(0, this.s.token + v); this.emit({ k: 'token', v }); }
  xp(v: number) {
    const s = this.s; v = Math.round(v); if (v <= 0) return;
    if (s.lv >= MAX_LV) { this.coin(v * XP_TO_COIN); return; }
    s.xp += v; this.emit({ k: 'xp', v });
    while (s.lv < MAX_LV && s.xp >= xpNeed(s.lv)) { s.xp -= xpNeed(s.lv); s.lv++; this.emit({ k: 'level', lv: s.lv, unlocks: unlocksAt(s.lv).map((u) => u.text) }); }
    if (s.lv >= MAX_LV) { const over = s.xp; s.xp = 0; this.coin(over * XP_TO_COIN); }
  }
  mat(id: MatId, n: number) { if (!n) return; this.s.mats[id] = Math.max(0, (this.s.mats[id] ?? 0) + n); if (n > 0) this.emit({ k: 'mat', id, n }); }
  mats(m: Partial<Record<MatId, number>> | undefined, sign = 1) { for (const [k, v] of Object.entries(m ?? {})) if (v) { if (k === 'pearl') this.pearl(v * sign); else this.mat(k as MatId, v * sign); } }
  /** 放走一条：计数，并记下今天放过谁（请名鱼用） */
  freed(sp: SpeciesId, tier: number) { const s = this.s; if (tier >= 2) this.count('freed'); if (s.freedDay?.day !== s.day) s.freedDay = { day: s.day, sp: [] }; if (!s.freedDay.sp.includes(sp)) s.freedDay.sp.push(sp); }
  flag(id: string, v = 1) { if (this.s.flags[id] === v) return; this.s.flags[id] = v; this.emit({ k: 'flag', id, v }); }
  /** 按 id 归类入库：饵、装备、船、涂装，认不出的进剧情包 */
  item(id: string, n = 1) {
    const s = this.s, r = build().registry;
    if (r.baits.has(id)) { s.baits[id] = (s.baits[id] ?? 0) + n; if (s.baits[id]! <= 0) delete s.baits[id]; }
    else if (r.gear.has(id)) { if (s.gear[id]) { this.coin((r.gear.get(id)!.price ?? 200) * 0.5); return; } s.gear[id] = { plus: 0 }; }
    else if (id in SHIPS) this.ship(id as ShipId);
    else if (PAINT_MAP.has(id)) { if (!s.paints.includes(id)) s.paints.push(id); }
    else if (id === 'pearl') { this.pearl(n); return; } else if (/^(scale|core|relic):/.test(id) || id === 'wood' || id === 'iron' || id === 'silk') { this.mat(id as MatId, n); return; }
    else { s.bag[id] = Math.max(0, (s.bag[id] ?? 0) + n); if (!s.bag[id]) delete s.bag[id]; }
    if (n > 0) this.emit({ k: 'item', id, n });
  }
  have(id: string): number { const s = this.s; return s.bag[id] ?? s.baits[id] ?? s.mats[id as MatId] ?? (s.gear[id] || (s.ships as string[]).includes(id) || s.paints.includes(id) ? 1 : 0); }
  ship(id: ShipId) { if (!this.s.ships.includes(id)) this.s.ships.push(id); }
  unlock(r: RegionId) { if (!this.s.unlocked.includes(r)) { this.s.unlocked.push(r); this.emit({ k: 'region', id: r }); } }
  /** 归岛效果：取已建最高级里写了该键的那一级 */
  fx(k: HomeFx): number { let v = HOME_BASE[k] ?? 0; for (const h of HOME) { const lv = this.s.home[h.id] ?? 0; for (let i = lv - 1; i >= 0; i--) { const x = h.levels[i]!.fx?.[k]; if (x !== undefined) { v = k === 'pondLv' || k === 'pondCap' ? Math.max(v, x) : x; break; } } } return v; }
  /** 缺什么，说清楚；够了返回 null */
  lack(c: Cost, n = 1): string | null {
    const s = this.s, coin = Math.ceil((c.coin ?? 0) * n - s.coin), pearl = (c.pearl ?? 0) * n, token = (c.token ?? 0) * n;
    if (coin > 0) return P(coin, "You're {0} clam short. Go sell a fish.", "You're {0} clams short. Go sell some fish.");
    if (pearl > s.pearl) return P(pearl, 'You need {0} Pearl and have {1}. Golden fish and Headliners carry them.', 'You need {0} Pearls and have {1}. Golden fish and Headliners carry them.', s.pearl);
    if (token > s.token) return P(token, 'You need {0} Stamp and have {1}. You earn Stamps in Freestyle.', 'You need {0} Stamps and have {1}. You earn Stamps in Freestyle.', s.token);
    for (const [k, v] of Object.entries(c.mats ?? {})) { const d = (v ?? 0) * n - (s.mats[k as MatId] ?? 0); if (d > 0) return this.lackMat(k as MatId, d); }
    return null;
  }
  /** 差哪样材料，顺带说去哪弄 */
  private lackMat(m: MatId, d: number): string {
    const [k, v = ''] = m.split(':'), name = this.matName(m);
    if (k === 'core') return T`You need ${d} more ${name}. Fish in ${REGIONS[v as RegionId]?.name ?? v} carry them.`; if (k === 'scale') return T`You need ${d} more ${name}. Catch more from this family: ${CLANS[v as Clan]?.name ?? v}.`;
    if (k === 'relic') return T`You need ${d} more ${name}. Only ${SPECIES_MAP.get(v)?.name ?? v} gives those out.`; return T`You need ${d} more ${name}. Any market sells it.`;
  }
  pay(c: Cost, n = 1) { if (c.coin) this.coin(-c.coin * n); if (c.pearl) this.pearl(-c.pearl * n); if (c.token) this.token(-c.token * n); for (const [k, v] of Object.entries(c.mats ?? {})) if (v) this.mat(k as MatId, -v * n); }
  matName: (m: MatId) => string = (m) => m;
  // ── 精通 ──
  ranks(id: SpeciesId): number[] { const s = SPECIES_MAP.get(id); if (s && s.tier >= 7) return RANKS_BIG; const top = this.fx('souls3'); return top === 30 ? RANKS : [1, 3, 6, 15, top]; }
  rank(id: SpeciesId): 0 | 1 | 2 | 3 | 4 | 5 {
    const d = this.s.dex[id]; const gift = this.s.soulGift[id] ?? 0; let r = 0;
    if (d) { if (d.gold > 0) r = 5; else for (const t of this.ranks(id)) if (d.n >= t) r++; }
    return Math.max(r, gift ? 2 + gift : 0) as 0 | 1 | 2 | 3 | 4 | 5;
  }
  soulRank(id: SpeciesId): 0 | 1 | 2 | 3 { return Math.max(0, this.rank(id) - 2) as 0 | 1 | 2 | 3; }
}
