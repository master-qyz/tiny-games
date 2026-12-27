// 新档、修补、迁移、双槽存取、导出导入。时钟与存储都由外面注入。
import { REGION_ORDER } from '../../core/types';
import type { RegionId, Tech } from '../../core/types';
import { TECH_INFO } from '../../core/types';
import { SHIP_IDS } from '../../data/ids';
import type { ShipId } from '../../data/ids';
import { HOME_MAP } from '../../data/home';
import { SPECIES_MAP } from '../../data/species';
import type { Preset } from '../build/api';
import { build } from './deps';
import { MAX_LV } from './economy';
import { T, t } from '../../i18n';
import { packText, unpackText, unwrap, wrap } from './codec';
import type { Save, SaveStorage } from './api';

type Added = 'bag' | 'count' | 'ach' | 'track' | 'paints' | 'soulGift' | 'shopDay' | 'shopBuy' | 'tea' | 'named';
/** 运行时的存档：追加字段一定在 */
export type FullSave = Save & Required<Pick<Save, Added>>;
export const PRESETS = 5;
const presetName = (i: number) => T`Loadout ${i + 1}`;

export function newSave(seed = 1): FullSave {
  const base = build().defaultPreset(), presets: Preset[] = Array.from({ length: PRESETS }, (_, i) => ({ ...(structuredClone(base) as Preset), name: presetName(i) }));
  const gear: Save['gear'] = {}; for (const id of Object.values(base.gear)) gear[id] = { plus: 0 };
  return {
    v: 1, rev: 0, seed: seed >>> 0 || 1, playtime: 0, day: 1, time: 17, lv: 1, xp: 0, coin: 0, pearl: 0, token: 0,
    region: 'sunny', pos: { x: 40, z: 70, yaw: 0 }, docked: null, unlocked: ['sunny'],
    gear, baits: base.bait ? { [base.bait]: 20 } : {}, mats: {}, ships: ['skiff'], ship: 'skiff', shipMods: {}, paint: 'plain',
    presets, preset: 0, dex: {}, hold: [], pond: [], home: {}, homeAt: 0, quests: [], done: [], flags: {}, board: [], boardDay: 0, rivals: [],
    fam: {}, taught: [], chains: [], records: {}, expedition: { best: 0, runs: 0, wins: 0, unlocks: [] },
    bag: {}, count: {}, ach: [], track: null, paints: ['plain'], soulGift: {}, shopDay: 0, shopBuy: {}, tea: null, named: {},
  };
}

// ───────────── 迁移 ─────────────
/** 第 n 项把 v=n 的旧档改成 v=n+1。0 是正式版之前的试作档，字段名不同 */
const MIGRATE: Record<number, (o: Record<string, unknown>) => Record<string, unknown>> = {
  0: (o) => ({ ...o, v: 1, coin: o.coin ?? o.money ?? 0, lv: o.lv ?? o.level ?? 1 }),
};
export const SAVE_V = 1;
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
/** 改过编号的装备：旧存档照样认 */
const GEAR_ID: Record<string, string> = { silk: 'silkline' };
const num = (x: unknown, d: number, a = 0, b = 1e12) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(b, Math.max(a, x)) : d);
const nums = (x: unknown): Record<string, number> => (isObj(x) ? Object.fromEntries(Object.entries(x).filter((e): e is [string, number] => typeof e[1] === 'number' && Number.isFinite(e[1]))) : {});
const strs = (x: unknown): string[] => (Array.isArray(x) ? [...new Set(x.filter((s): s is string => typeof s === 'string'))] : []);

/** 任意来路的对象 → 能玩的存档。认不出的字段原样留着，认得出但坏了的换成缺省 */
export function repair(raw: unknown): FullSave {
  if (!isObj(raw)) throw new Error(t("There's no save in here."));
  let o = raw; let v = typeof o.v === 'number' ? o.v : 0; if (v > SAVE_V) throw new Error(t('This save is from a newer version of the game. Update first.'));
  while (v < SAVE_V) { const f = MIGRATE[v]; if (!f) throw new Error(t('This save is too old to open. Sorry.')); o = f(o); v++; }
  const d = newSave(num(o.seed, 1)), s = { ...d, ...o, v: 1 } as FullSave;
  for (const k of ['rev', 'playtime', 'coin', 'pearl', 'token', 'homeAt', 'boardDay', 'shopDay'] as const) s[k] = num(o[k], d[k]);
  s.day = Math.floor(num(o.day, 1, 1)); s.time = num(o.time, 8) % 24; s.lv = Math.floor(num(o.lv, 1, 1, MAX_LV)); s.xp = num(o.xp, 0);
  const regs = new Set<string>(REGION_ORDER); s.unlocked = [...new Set<RegionId>(['sunny', ...(strs(o.unlocked).filter((r) => regs.has(r)) as RegionId[])])];
  if (!regs.has(s.region) || !s.unlocked.includes(s.region)) s.region = 'sunny';
  s.pos = isObj(o.pos) ? { x: num(o.pos.x, 40, -1e5), z: num(o.pos.z, 70, -1e5), yaw: num(o.pos.yaw, 0, -100) } : d.pos; s.docked = typeof o.docked === 'string' ? o.docked : null;
  for (const k of ['baits', 'mats', 'shipMods', 'flags', 'records', 'bag', 'count', 'shopBuy'] as const) (s as unknown as Record<string, unknown>)[k] = nums(o[k]);
  for (const k of Object.keys(s.baits)) if (s.baits[k]! <= 0) delete s.baits[k];
  if (!isObj(o.baits)) s.baits = d.baits;
  s.gear = { ...d.gear }; if (isObj(o.gear)) for (const [k, g] of Object.entries(o.gear)) if (isObj(g)) s.gear[GEAR_ID[k] ?? k] = { plus: Math.floor(num(g.plus, 0, 0, 10)), ...(typeof g.forge === 'number' ? { forge: num(g.forge, 1, 1, 10) } : {}) };
  s.ships = [...new Set<ShipId>(['skiff', ...(strs(o.ships).filter((x) => (SHIP_IDS as readonly string[]).includes(x)) as ShipId[])])]; if (!s.ships.includes(s.ship)) s.ship = 'skiff';
  s.home = Object.fromEntries(Object.entries(nums(o.home)).filter(([k]) => HOME_MAP.has(k)).map(([k, x]) => [k, Math.floor(Math.min(5, Math.max(0, x)))]));
  s.presets = Array.from({ length: PRESETS }, (_, i) => fixPreset((Array.isArray(o.presets) ? o.presets[i] : null), d.presets[i]!, s)); s.preset = Math.floor(num(o.preset, 0, 0, PRESETS - 1));
  s.dex = {}; if (isObj(o.dex)) for (const [k, e] of Object.entries(o.dex)) if (isObj(e)) s.dex[k] = { seen: num(e.seen, 0), n: num(e.n, 0), best: num(e.best, 0), big: num(e.big, 0), gold: num(e.gold, 0), perfect: num(e.perfect, 0), ...(typeof e.first === 'number' ? { first: e.first } : {}), ...(typeof e.lost === 'number' ? { lost: e.lost } : {}) };
  const fish = <T extends { sp: string; uid: string; len: number }>(x: unknown): T[] => (Array.isArray(x) ? (x.filter((f) => isObj(f) && typeof f.uid === 'string' && SPECIES_MAP.has(f.sp as string) && Number.isFinite(f.len)) as T[]) : []);
  s.hold = fish(o.hold); s.pond = fish<Save['pond'][number]>(o.pond).map((f) => ({ ...f, lv: num(f.lv, 1, 1, 20), xp: num(f.xp, 0) })); s.rivals = fish<Save['rivals'][number]>(o.rivals).slice(-8);
  s.quests = (Array.isArray(o.quests) ? o.quests : []).filter(isObj).filter((q) => typeof q.id === 'string').map((q) => ({ id: q.id as string, step: Math.floor(num(q.step, 0)), prog: Array.isArray(q.prog) ? q.prog.map((x) => num(x, 0)) : [], at: num(q.at, 0), ...(Array.isArray(q.seen) ? { seen: strs(q.seen) } : {}) }));
  s.board = (Array.isArray(o.board) ? o.board : []).filter((b) => isObj(b) && isObj(b.want) && isObj(b.reward)) as unknown as Save['board'];
  for (const k of ['done', 'chains', 'ach', 'paints'] as const) s[k] = strs(o[k]); if (!s.paints.includes('plain')) s.paints.unshift('plain');
  s.taught = strs(o.taught).filter((t) => t in TECH_INFO) as Tech[]; s.fam = nums(o.fam);
  s.soulGift = nums(o.soulGift) as FullSave['soulGift']; s.track = typeof o.track === 'string' ? o.track : null;
  s.tea = isObj(o.tea) && typeof o.tea.id === 'string' ? { id: o.tea.id, day: num(o.tea.day, 0) } : null;
  const x = isObj(o.expedition) ? o.expedition : {}; s.expedition = { best: num(x.best, 0), runs: num(x.runs, 0), wins: num(x.wins, 0), unlocks: strs(x.unlocks), ...(x.run ? { run: x.run } : {}) };
  if (isObj(o.checkpoint) && typeof o.checkpoint.sp === 'string') s.checkpoint = { sp: o.checkpoint.sp, phase: num(o.checkpoint.phase, 0) }; else delete s.checkpoint;
  delete s.fogShop; // 站没站在货担前由主循环说了算
  s.named = {}; if (isObj(o.named)) for (const [k, e] of Object.entries(o.named)) if (isObj(e)) s.named[k] = { day: num(e.day, 0), sec: num(e.sec, 0), tries: num(e.tries, 0), ...(typeof e.q === 'number' ? { q: num(e.q, 0, 0, 100) } : {}) };
  if (isObj(o.freedDay)) s.freedDay = { day: num(o.freedDay.day, 0), sp: strs(o.freedDay.sp) }; else delete s.freedDay;
  return s;
}
function fixPreset(raw: unknown, d: Preset, s: Pick<Save, 'gear'>): Preset {
  if (!isObj(raw)) return d; const p = raw as unknown as Preset, arr = <T>(x: unknown, n: number) => Array.from({ length: n }, (_, i) => ((Array.isArray(x) ? x[i] : null) ?? null) as T | null);
  const gear = { ...d.gear }; if (isObj(p.gear)) for (const k of Object.keys(gear) as (keyof typeof gear)[]) { const id = p.gear[k], g = typeof id === 'string' ? GEAR_ID[id] ?? id : ''; if (s.gear[g]) gear[k] = g; }
  return { name: typeof p.name === 'string' ? p.name.slice(0, 12) : d.name, gear, bait: typeof p.bait === 'string' ? p.bait : undefined, actives: arr<string>(p.actives, 4), ult: p.ult ?? null, hearts: arr<string>(p.hearts, 2), souls: arr<string>(p.souls, 6), companions: arr<string>(p.companions, 3), bond: p.bond ?? null, nodes: nums(p.nodes) };
}

// ───────────── 双槽 ─────────────
export interface LoadReport { save: FullSave; at: number; slot: 'a' | 'b'; /** 有一个槽坏了，已从另一个救回 */ rescued: boolean }
export interface SaveStore {
  load(): LoadReport | null;
  /** 成功返回 null，失败返回中文原因（配额满、隐私模式……），不抛错 */
  write(s: Save): string | null;
  exportText(s: Save): string;
  /** 解不开会抛出带中文说明的错误；调用方拿到后自行 progress.load + write */
  importText(code: string): FullSave;
  clear(): void;
}
/** clock 返回毫秒时间戳，由浏览器层注入；算离线时长用 at 与它相减 */
export function createSaveStore(st: SaveStorage, clock: () => number = () => 0, prefix = 'hush'): SaveStore {
  const key = (k: string) => `${prefix}.${k}`; let next: 'a' | 'b' | null = null, topRev = 0;
  const read = (k: 'a' | 'b') => { let t: string | null = null; try { t = st.get(key(k)); } catch { /* 读不了等于没有 */ } if (!t) return { k, there: false as const }; const u = unwrap(t); if (!u) return { k, there: true as const, bad: true as const }; try { return { k, there: true as const, save: repair(JSON.parse(u.json)), rev: u.rev, at: u.at }; } catch { return { k, there: true as const, bad: true as const }; } };
  const load = (): LoadReport | null => {
    const rs = [read('a'), read('b')], ok = rs.filter((r): r is Extract<typeof r, { save: FullSave }> => 'save' in r && !!r.save).sort((x, y) => y.rev - x.rev);
    if (!ok.length) { next = 'a'; return null; } const top = ok[0]!; topRev = top.rev; next = top.k === 'a' ? 'b' : 'a'; return { save: top.save, at: top.at, slot: top.k, rescued: rs.some((r) => 'bad' in r && r.bad) };
  };
  return {
    load,
    write(s) {
      if (!next) load(); const slot = next ?? 'a'; topRev = s.rev = Math.max(s.rev, topRev) + 1; const txt = wrap(JSON.stringify(s), s.rev, Math.floor(clock()));
      try { st.set(key(slot), txt); } catch { return t("Couldn't save. The browser is full, or it won't let us. Export your save as text to be safe."); }
      let back: string | null = null; try { back = st.get(key(slot)); } catch { /* 下面按失败处理 */ } if (back !== txt) return t("Couldn't save. What we wrote isn't what we got back. Try again.");
      next = slot === 'a' ? 'b' : 'a'; return null;
    },
    exportText: (s) => packText(JSON.stringify(s)), importText: (c) => { const j = unpackText(c); return repair(JSON.parse(j)); },
    clear() { for (const k of ['a', 'b']) { if (st.remove) st.remove(key(k)); else st.set(key(k), ''); } next = 'a'; topRev = 0; },
  };
}
