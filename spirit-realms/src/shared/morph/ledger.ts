/**
 * 属性账本：把面板上的每个数拆回来源，逐条相加就是总数。与模拟层 recompile / refreshStats 同式，由 tests/ledger.test.ts 逐键对照。
 * 生命、攻击、防御、灵力强度是连乘：（等级 + 装备 + 灵兽）×（1 + 常驻百分比）×（1 + 临时百分比）。百分比折成它实际多出来的点数，才能相加。
 * 灵力上限、体力上限只乘一次；其余属性全是直接相加。
 */
import type { BeastInst, CompiledLoadout, Loadout, LoadoutSlot, StatKey, Wear } from '../types';
import type { TempGain } from '../protocol';
import { getTech } from '../data';
import { playerBase } from '../formulas';
import { heroBase } from '../wear';
import { r3 } from './forge';
import { loadoutGains, type Gain } from './compile';

export type EntryKind = 'lv' | 'base' | 'tech' | 'cap' | Gain['kind'] | TempGain['k'];
export interface Entry {
  kind: EntryKind; /** 状态类为 StatusId */ name: string; v: number;
  slot?: LoadoutSlot; inst?: BeastInst; /** 装备的物品 id */ item?: string; /** 计入几成 */ share?: number; /** 折成点数前的百分比 */ pct?: number;
}
export interface Ledger { key: StatKey; total: number; rows: Entry[]; /** 连乘的各步：底数、常驻倍率、临时倍率 */ chain?: { flat: number; perm: number; temp?: number } }
export interface LedgerIn { lv: number; beasts: readonly BeastInst[]; loadout: Loadout; /** 身上的装备；玩家必给 */ wear?: Wear; tech: readonly string[]; temp: readonly TempGain[]; /** 模拟层正在用的编译结果。灵兽亲密度随时在涨，面板过几秒才重算；给了它就以它为准 */ c?: Pick<CompiledLoadout, 'flat' | 'stats'> }

const MAIN = ['hp', 'atk', 'def', 'spi'] as const; type Main = typeof MAIN[number];
export const isMain = (k: StatKey): k is Main => (MAIN as readonly string[]).includes(k);
/** 不靠加成就有的底子：暴击 5%、暴击伤害 150%、体力 100 */
export const INNATE = { crit: 0.05, critDmg: 1.5, stamina: 100 } as const;
const sum = (l: readonly { v: number }[]) => l.reduce((a, b) => a + b.v, 0);
/** 编译结果保留三位小数，零头记在最大的一笔上 */
function snug<T extends { v: number }>(rows: T[], want: number): T[] { const d = want - sum(rows); if (d && rows.length) rows.reduce((a, b) => (Math.abs(b.v) > Math.abs(a.v) ? b : a)).v += d; return rows; }

export function openLedger(o: LedgerIn): (k: StatKey) => Ledger {
  const gains = loadoutGains(o.beasts, o.loadout, o.wear), base = o.wear ? heroBase(o.lv) : playerBase(o.lv);
  /** 常驻百分比：形态、特性、共鸣，外加科技 */
  const perm = (k: StatKey): Entry[] => {
    const l: Entry[] = gains.filter(g => g.stats?.[k]).map(g => ({ kind: g.kind, name: g.name, slot: g.slot, inst: g.inst, item: g.item, share: g.share, v: g.stats![k]! })); snug(l, o.c ? o.c.stats[k] ?? 0 : r3(sum(l)));
    for (const id of o.tech) { const t = getTech(id), v = t?.unlock?.stats?.[k]; if (v) l.push({ kind: 'tech', name: t!.name, v }); } return l;
  };
  const temp = (k: StatKey): Entry[] => o.temp.filter(t => t.s[k]).map(t => ({ kind: t.k, name: t.n, v: t.s[k]! }));
  const cap = (rows: Entry[], v: number, name: string) => { if (Math.abs(v) > 1e-9) rows.push({ kind: 'cap', name, v }); };
  return k => {
    if (isMain(k)) {
      const rows: Entry[] = [{ kind: 'lv', name: `${o.lv} 级`, v: base[k] }], own: Entry[] = gains.filter(g => g.kind === 'wear' ? g.flat?.[k] : g.flat).map(g => ({ kind: g.kind, name: g.name, slot: g.slot, inst: g.inst, item: g.item, share: g.share, v: g.flat![k] })), f = o.c ? o.c.flat[k] : r3(sum(own)); rows.push(...snug(own, f));
      const flat = base[k] + f; let now = flat;
      const step = (l: Entry[]) => { const p = 1 + sum(l), m = Math.max(0.1, p); for (const e of l) rows.push({ ...e, pct: e.v, v: now * e.v }); cap(rows, now * (m - p), '减到一成为止'); now *= m; return m; };
      const a = step(perm(k)), b = step(temp(k)); return { key: k, total: now, rows, chain: { flat, perm: a, temp: b } };
    }
    const all = [...perm(k), ...temp(k)];
    if (k === 'sp' || k === 'stamina') { const flat = k === 'sp' ? base.sp : INNATE.stamina, p = 1 + sum(all); return { key: k, total: flat * p, rows: [{ kind: k === 'sp' ? 'lv' : 'base', name: k === 'sp' ? `${o.lv} 级` : '与生俱来', v: flat }, ...all.map(e => ({ ...e, pct: e.v, v: flat * e.v }))], chain: { flat, perm: p } }; }
    const rows: Entry[] = k === 'crit' || k === 'critDmg' ? [{ kind: 'base', name: '与生俱来', v: INNATE[k] }, ...all] : all; let total = sum(rows);
    if (k === 'move') { const t = o.temp.some(x => x.lock) ? -1 : Math.max(-0.9, total); cap(rows, t - total, t === -1 ? '被定住了' : '最多慢九成'); total = t; }
    return { key: k, total, rows };
  };
}
/** 各条取整后仍加得出总数（最大余数法）。total 为总数取整后的份数，unit 为一份多大 */
export function tidy(vs: readonly number[], total: number, unit = 1): number[] {
  const f = vs.map(v => Math.floor(v / unit + 1e-9)), left = total - f.reduce((a, b) => a + b, 0), by = vs.map((v, i) => [v / unit - f[i], i]).sort((a, b) => b[0] - a[0]);
  for (let i = 0; i < Math.min(left, by.length); i++) f[by[i][1]]++; return f;
}
