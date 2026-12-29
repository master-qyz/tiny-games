/** 一键搭配：以技能量化 + 共鸣收益做贪心与爬山，给出战斗 / 农耕两套阵容与理由 */
import type { ActiveSlot, BeastInst, CompiledSkill, Loadout, LoadoutSlot, SkillMod, SpeciesDef, StatKey, StatMods, WorldFx } from '../../../../shared/types';
import { ACTIVE_SLOTS, RUNE_LINKS, RUNE_SLOTS } from '../../../../shared/types';
import { getSpecies } from '../../../../shared/data';
import { GAIT_NAME, paceText, rideOf } from '../../../../shared/ride';
import { SLOT_INFO } from '../../../../shared/data/elements';
import { compileSkillPreview, matchResonances, runeModsOf, WORLD_NAME } from '../../../../shared/morph/compile';
import { factsOf, unfit } from './calc';

const rideLine = (sp: string) => { const r = rideOf(sp); return `走法「${GAIT_NAME[r.gait]}」，${paceText(r.speed)}${r.hover ? '，能掠过水面' : ''}${r.glide ? '，还能滑翔' : ''}。`; };
export type Mode = 'war' | 'farm';
export interface Advice { mode: Mode; lo: Loadout; why: { slot?: LoadoutSlot; title: string; text: string }[]; res: string[]; combo?: string }
const FARM: Partial<Record<keyof WorldFx, number>> = { water: 5, grow: 0.12, reap: 0.9, till: 1, chop: 0.55, mine: 0.55, gust: 0.35, mend: 0.1, light: 0.15, heat: 0.12, charge: 0.1, lure: 0.2, reveal: 0.1 };
const GROUP: Record<string, (keyof WorldFx)[]> = { 灌溉: ['water'], 催熟: ['grow', 'light'], 收割: ['reap', 'gust'], 开垦: ['till'], 伐木: ['chop'], 采矿: ['mine'], 杂务: ['heat', 'charge', 'mend', 'lure', 'reveal'] };
const WAR_STAT: Partial<Record<StatKey, number>> = { atk: 1, hp: 0.5, def: 0.4, spi: 0.6, crit: 1.2, critDmg: 0.5, cdr: 1.2, leech: 1.4, dmgDealt: 1.1, reaction: 0.35, dmgTaken: -0.9, healing: 0.3, move: 0.35, ultGain: 0.3, companion: 0.3, regen: 12 };
const FARM_STAT: Partial<Record<StatKey, number>> = { farm: 1.6, harvest: 1.4, luck: 0.8, craft: 0.7, ranch: 0.6, cdr: 0.9, sp: 0.4, spRegen: 0.5, stamina: 0.2, move: 0.5, xp: 0.3, capture: 0.3 };
const statScore = (s: StatMods | undefined, m: Mode) => { let v = 0; const W = m === 'war' ? WAR_STAT : FARM_STAT; for (const k in s) { const w = W[k as StatKey] ?? (m === 'war' && k.startsWith('dmg_') ? 0.3 : 0); v += (s[k as StatKey] ?? 0) * w; } return v; };
interface Val { v: number; g: Record<string, number>; sk: CompiledSkill }
const skillVal = (sk: CompiledSkill, m: Mode, slot: ActiveSlot): Val => {
  const f = factsOf(sk), cd = Math.max(2.5, sk.cd), g: Record<string, number> = {};
  if (m === 'war') { const soft = Math.log2(1 + (f.mul * sk.atk) / cd), care = Math.log2(1 + ((f.heal + f.shield) * sk.spi) / cd) * (slot === 'armor' ? 0.9 : 0.35), tag = (slot === 'wing' && sk.tags.includes('move') ? 0.8 : 0) + (slot === 'armor' && (sk.tags.includes('guard') || sk.tags.includes('buff')) ? 0.7 : 0) + f.hard * 0.12; return { v: soft * (slot === 'armor' || slot === 'wing' ? 0.55 : 1) + care + tag, g, sk }; }
  for (const k in GROUP) g[k] = GROUP[k].reduce((s, w) => s + (f.world[w] ?? 0) * (FARM[w] ?? 0), 0) / cd * 6; return { v: 0, g, sk };
};
/** 农耕看覆盖面：同一用途的收益递减，缺一样不如样样都有 */
const cover = (l: Val[]) => { const t: Record<string, number> = {}; for (const x of l) for (const k in x.g) t[k] = (t[k] ?? 0) + x.g[k]; let v = 0; for (const k in t) v += Math.log2(1 + t[k]) * (k === '杂务' ? 0.3 : k === '伐木' || k === '采矿' || k === '开垦' ? 0.7 : 1.1); return v; };
const rest = () => new Promise<void>(r => setTimeout(r));
const resScore = (team: SpeciesDef[], m: Mode) => matchResonances(team).reduce((s, { def, tier }) => s + statScore(def.stats, m) * 3.2 + (def.mods?.length ? 0.25 : 0) + (def.procs?.length ? 0.2 : 0) + (def.combo ? (m === 'war' ? 0.7 : /种植|催熟|收|灵雨|生长|耕|田/.test(def.life ?? '') ? 1.1 : 0.4) : 0) + (tier ?? 0) * 0.08, 0);

export async function advise(mode: Mode, beasts: BeastInst[], slots: LoadoutSlot[], lv: number, keep: Loadout, realm: boolean): Promise<Advice> {
  const inUse = new Set(Object.values(keep)), pool = beasts.filter(b => !unfit(b) && getSpecies(b.sp) && (!realm || inUse.has(b.uid))).sort((a, b) => b.lv + getSpecies(b.sp)!.rarity * 4 - a.lv - getSpecies(a.sp)!.rarity * 4).slice(0, 44), D = new Map(pool.map(b => [b.uid, getSpecies(b.sp)!])), by = new Map(pool.map(b => [b.uid, b]));
  const act = ACTIVE_SLOTS.filter(s => slots.includes(s)), T = new Map<string, Val>(), key = (u: string, s: string) => u + '|' + s, others = slots.filter(s => !act.includes(s as ActiveSlot)); let n = 0;
  for (const b of pool) { for (const s of act) { const v = skillVal(compileSkillPreview(b, s, [], lv), mode, s); v.v += statScore(D.get(b.uid)!.forms[s].stats, mode) * 2 + (mode === 'war' && D.get(b.uid)!.signature === s ? 0.45 : 0); T.set(key(b.uid, s), v); } if (++n % 6 === 0) await rest(); }
  // 坐骑看脚力：陆上快慢、能不能掠水滑翔；变身的属性在这一位不作数
  const minor = (b: BeastInst, s: LoadoutSlot) => { const d = D.get(b.uid)!, q = b.lv * 0.02; if (s === 'core') { const r = rideOf(d.id); return q + d.rarity * 0.1 + (r.speed - 1) * 2.2 + (r.hover ? 0.3 : 0) + (r.glide ? 0.3 : 0); } if (s === 'f1' || s === 'f2') return q + (d.companion.role === (mode === 'war' ? 'assault' : 'gather') ? 0.6 : d.companion.role === 'support' ? 0.3 : 0) + statScore(d.companion.aura, mode) * 2 + d.rarity * 0.08; return 0; };
  // 纹位收益：以当前主位为底，逐只试算
  const runeGain = new Map<string, number>(); let mains: Loadout = {};
  const score = (lo: Loadout): number => {
    const vals: Val[] = []; let v = 0; for (const s of act) { const u = lo[s]; if (!u) continue; const x = T.get(key(u, s))!; vals.push(x); v += x.v; } if (mode === 'farm') v += cover(vals);
    for (const s of others) { const u = lo[s]; if (!u) continue; v += s[0] === 'r' ? runeGain.get(key(u, s)) ?? 0.4 : minor(by.get(u)!, s); }
    return v + resScore(Object.values(lo).map(u => D.get(u!)!), mode);
  };
  const climb = async (lo: Loadout, free: LoadoutSlot[], rounds: number) => {
    let best = score(lo); for (let r = 0; r < rounds; r++) { let moved = false; for (const s of free) { let pick: Loadout | null = null; for (const b of pool) { if (lo[s] === b.uid) continue; const from = slots.find(k => lo[k] === b.uid); if (from && !free.includes(from)) continue; const t = { ...lo }, old = t[s]; t[s] = b.uid; if (from) { if (old) t[from] = old; else delete t[from]; } const v = score(t); if (v > best + 1e-4) { best = v; pick = t; } } if (pick) { lo = pick; moved = true; } await rest(); } if (!moved) break; } return lo;
  };
  let lo = await climb({}, [...act, ...others], 3); mains = { ...lo };
  const runeSlots = RUNE_SLOTS.filter(r => slots.includes(r)), mods = new Map<string, SkillMod[]>(), base = new Map<ActiveSlot, number>();
  if (runeSlots.length) {
    for (const s of act) if (mains[s]) base.set(s, T.get(key(mains[s]!, s))!.v + (mode === 'farm' ? cover([T.get(key(mains[s]!, s))!]) : 0));
    const cand = pool.filter(b => !act.some(s => mains[s] === b.uid)).slice(0, 26);
    for (const b of cand) { const m = runeModsOf(b); mods.set(b.uid, m); const g: Partial<Record<ActiveSlot, number>> = {}; for (const s of act) { const u = mains[s]; if (!u) continue; const v = skillVal(compileSkillPreview(by.get(u)!, s, [m], lv), mode, s); g[s] = (mode === 'farm' ? cover([v]) : v.v + statScore(D.get(u)!.forms[s].stats, mode) * 2 + (D.get(u)!.signature === s ? 0.45 : 0)) - base.get(s)!; } for (const r of runeSlots) runeGain.set(key(b.uid, r), RUNE_LINKS[r].reduce((t, s) => t + (g[s] ?? 0), 0) + 0.1); if (++n % 3 === 0) await rest(); }
    lo = await climb(lo, others, 3);
  }
  // 理由
  const why: Advice['why'] = [], nm = (u: string) => by.get(u)!.nick || D.get(u)!.name;
  for (const s of act) { const u = lo[s]; if (!u) continue; const d = D.get(u)!, v = T.get(key(u, s))!, f = factsOf(v.sk); let t: string;
    if (mode === 'war') t = `${d.signature === s ? '本命之位，威力 +25%。' : ''}${f.mul > 0.3 ? `一次施放约 ${f.mul.toFixed(1)} 倍攻击` : ''}${f.mul > 0.3 && (f.heal > 0.05 || f.shield > 0.05) ? '，' : ''}${f.shield > 0.05 ? '自带护盾' : f.heal > 0.05 ? '自带治疗' : ''}，${Math.round(v.sk.cd * 10) / 10} 秒一轮。`; else { const top = (Object.entries(v.g) as [string, number][]).filter(x => x[1] > 0.15 && x[0] !== '杂务').sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]); t = top.length ? `一式兼顾${top.join('、')}。` : `${d.forms[s].skill.life.split(/[；。]/)[0]}。`; }
    why.push({ slot: s, title: `${SLOT_INFO[s].name}位 · ${nm(u)}`, text: `${d.forms[s].skill.name}：${t.replace(/^，/, '')}` }); }
  for (const r of runeSlots) { const u = lo[r]; if (!u) continue; const d = D.get(u)!, [a, b] = RUNE_LINKS[r], m = mods.get(u) ?? runeModsOf(by.get(u)!), bits = [a, b].flatMap(s => { const h = lo[s]; if (!h) return []; const x = factsOf(T.get(key(h, s))!.sk), y = factsOf(compileSkillPreview(by.get(h)!, s, [m], lv)), sk = D.get(h)!.forms[s].skill.name; if (mode === 'farm') { const k = (Object.keys(y.world) as (keyof WorldFx)[]).map(w => [w, (y.world[w]! - (x.world[w] ?? 0)) * (FARM[w] ?? 0)] as const).sort((p, q) => q[1] - p[1])[0]; return k && k[1] > 0.05 ? [`${sk}${WORLD_NAME[k[0]]} +${Math.round((y.world[k[0]]! / Math.max(0.01, x.world[k[0]] ?? 0) - 1) * 100) > 900 ? '新增' : Math.round((y.world[k[0]]! / Math.max(0.01, x.world[k[0]] ?? 0) - 1) * 100) + '%'}`] : []; } const p = Math.round((y.mul / Math.max(0.01, x.mul) - 1) * 100); return p >= 5 && p < 900 ? [`${sk}总倍率 +${p}%`] : y.hits > x.hits ? [`${sk}命中 ${x.hits}→${y.hits}`] : []; });
    why.push({ slot: r, title: `纹位 · ${nm(u)}`, text: `灵纹「${d.rune.name}」${bits.length ? '令' + bits.join('，') + '。' : '：' + d.rune.desc.split(/[；。]/)[0] + '。'}`.replace(/\+新增/g, '新增') }); }
  if (lo.core) why.push({ slot: 'core', title: `坐骑 · ${nm(lo.core)}`, text: rideLine(D.get(lo.core)!.id) });
  for (const s of ['f1', 'f2'] as const) if (lo[s]) why.push({ slot: s, title: `随行 · ${nm(lo[s]!)}`, text: D.get(lo[s]!)!.companion.desc });
  const hit = matchResonances(Object.values(lo).map(u => D.get(u!)!)); return { mode, lo, why, res: hit.map(r => r.def.id), combo: hit.find(r => r.def.combo)?.def.combo!.name };
}
