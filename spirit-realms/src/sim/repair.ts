/** 存档修复：旧版本、手改或写坏的存档在载入时补齐缺项、剔除坏项；完好的存档原样不动。另提供「换主」（以单机存档开房） */
import { cleanLook } from '../shared/avatar';
import type { BeastInst, GameSave, ItemStack, PlayerSave } from '../shared/types';
import { BAG_SIZE, HOT_SIZE, MAX_LV, REALM_SAFE_BASE } from '../shared/constants';
import { getItem } from '../shared/data';
import { hasTool, learn, toolOf, TOOLS, topTier } from '../shared/kit';
import { endow, mendWear } from './systems/progress/wear';

type Any = Record<string, any>;
const isObj = (v: unknown): v is Any => !!v && typeof v === 'object' && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const num = (v: unknown, d: number, lo = 0, hi = 1e12) => isNum(v) ? Math.min(hi, Math.max(lo, v)) : d;
const strs = (v: unknown): string[] => Array.isArray(v) ? v.every(s => typeof s === 'string') ? v : v.filter(s => typeof s === 'string') : [];
/** 剔除坏项；没有坏项时返回原数组 */
const keep = (v: unknown, ok: (x: any) => boolean): any[] => Array.isArray(v) ? v.every(ok) ? v : v.filter(ok) : [];
const nums = (v: unknown): Record<string, number> => { if (!isObj(v)) return {}; for (const k in v) if (!isNum(v[k])) delete v[k]; return v; };
const stack = (s: unknown): s is ItemStack => isObj(s) && typeof s.id === 'string' && isNum(s.n) && s.n > 0 && s.n <= 1e6;
/** 坐标：最大的地图边长 832。离谱的坐标会让按格子的查找走不到头 */
const pos = (v: unknown): v is number => isNum(v) && Math.abs(v) <= 5000;
const cut = <T>(l: T[], n: number): T[] => l.length > n ? l.slice(0, n) : l;

/** 旧存档里工具是占格子的物品：收进 kit 并清掉格子，用不上的多余那几件按标价折成灵玉。marks.kit 留个记号，落地时告诉玩家一声 */
function stow(s: PlayerSave, l: (ItemStack | null)[]) {
  l.forEach((x, i) => { if (!x || !toolOf(x.id)) return; const n = Math.floor(x.n) - +learn(s.kit ??= {}, x.id); if (n > 0) s.jade += n * (getItem(x.id)?.value ?? 0); l[i] = null; (s.marks ??= {}).kit = 1; });
}
const creature = (b: unknown) => isObj(b) && typeof b.uid === 'string' && typeof b.sp === 'string';
function beast(b: Any): BeastInst {
  const t = isObj(b.tal) ? b.tal : {};
  b.lv = Math.round(num(b.lv, 1, 1, MAX_LV)); b.xp = num(b.xp, 0); b.sex = b.sex === 1 ? 1 : 0; b.shiny = !!b.shiny; b.tal = t; for (const k of ['hp', 'atk', 'def', 'spi']) t[k] = num(t[k], 50, 0, 100);
  b.traits = strs(b.traits); b.bond = num(b.bond, 0, 0, 100); b.mastery = num(b.mastery, 0); b.hunger = num(b.hunger, 80, 0, 100); b.mood = num(b.mood, 70, 0, 100); b.hp = num(b.hp, 1, 0, 1); b.gen = num(b.gen, 0);
  for (const k of ['nick', 'mut', 'rune2']) if (b[k] !== undefined && typeof b[k] !== 'string') delete b[k];
  if (typeof b.at !== 'string') b.at = 'box'; if (b.wound !== undefined) b.wound = num(b.wound, 0); if (b.back !== undefined) b.back = keep(b.back, x => Array.isArray(x) && isNum(x[0]) && typeof x[1] === 'string');
  return b as BeastInst;
}
function player(s: Any, pid: string): PlayerSave {
  s.pid = pid; if (typeof s.name !== 'string') s.name = '无名灵师'; s.look = cleanLook(s.look);
  s.lv = Math.round(num(s.lv, 1, 1, MAX_LV)); for (const k of ['xp', 'jade', 'insight', 'tutorial']) s[k] = num(s[k], 0); s.hunger = num(s.hunger, 90, 0, 100); s.hp = num(s.hp, 1, 0, 1); s.safe = num(s.safe, REALM_SAFE_BASE);
  const bag: unknown[] = Array.isArray(s.bag) ? s.bag : s.bag = []; for (let i = 0; i < Math.max(BAG_SIZE, bag.length); i++) if (!stack(bag[i])) bag[i] = null;
  const hot: unknown[] = Array.isArray(s.hot) ? s.hot : s.hot = []; for (let i = 0; i < HOT_SIZE; i++) if (typeof hot[i] !== 'string') hot[i] = null;
  s.beasts = keep(s.beasts, creature); for (const b of s.beasts) beast(b);
  const ps: unknown[] = Array.isArray(s.presets) ? s.presets : s.presets = []; for (let i = 0; i < Math.max(3, ps.length); i++) if (!isObj(ps[i])) ps[i] = {}; if (!Number.isInteger(s.preset) || !ps[s.preset]) s.preset = 0;
  s.quests = keep(s.quests, q => isObj(q) && typeof q.id === 'string' && Array.isArray(q.prog)); s.questsDone = strs(s.questsDone); s.reactions = strs(s.reactions); s.resonances = strs(s.resonances);
  if (!isObj(s.codex)) s.codex = {}; for (const k in s.codex) { const c = s.codex[k]; if (!isObj(c)) delete s.codex[k]; else { c.seen = !!c.seen; c.caught = num(c.caught, 0); c.forms = strs(c.forms); } }
  s.buffs = keep(s.buffs, b => isObj(b) && isNum(b.left)); s.stats = nums(s.stats); if (s.marks !== undefined) s.marks = nums(s.marks); if (s.owed !== undefined && !(s.owed = keep(s.owed, stack)).length) delete s.owed;
  if (s.kit !== undefined) { if (!isObj(s.kit)) s.kit = {}; for (const k in s.kit) { const t = TOOLS.find(x => x === k), v = Math.floor(num(s.kit[k], 0, 0, t ? topTier(t) : 0)); if (v) s.kit[k] = v; else delete s.kit[k]; } }
  stow(s as PlayerSave, s.bag); for (let i = 0; i < hot.length; i++) if (hot[i] && toolOf(hot[i] as string)) hot[i] = null;
  if (s.wear === undefined) endow(s as PlayerSave); else mendWear(s as PlayerSave);
  if (typeof s.world !== 'string') s.world = 'verdant'; if (![s.x, s.z].every(pos)) { s.x = NaN; s.z = 0; } if (!pos(s.y)) s.y = 0; if (s.bed !== undefined && !(Array.isArray(s.bed) && s.bed.length === 3 && s.bed.every(pos))) { delete s.bed; delete s.bedWorld; }
  return s as PlayerSave;
}
/** 世界状态里逐条存放的列表：坏掉的条目单独剔除，不连累整个家园 */
const LISTS: Record<string, (x: any) => boolean> = {
  build: x => isObj(x) && typeof x.d === 'string' && Array.isArray(x.p) && [0, 1, 2, 3].every(i => pos(x.p[i])),
  farm: x => Array.isArray(x) && [0, 1, 2].every(i => pos(x[i])) && [5, 6, 7].every(i => isNum(x[i])),
};
/** 设施里的订单、产物与存货：数量与进度离谱的一条就能让推进循环没完没了，一律剔除 */
function facility(d: Any) {
  const list = (k: string, n: number, ok: (x: any) => boolean) => { if (d[k] !== undefined) d[k] = cut(keep(d[k], ok), n); };
  list('queue', 64, j => isObj(j) && typeof j.r === 'string' && Number.isInteger(j.n) && j.n >= 1 && j.n <= 1e5 && isNum(j.left) && j.left >= 0 && isNum(j.total) && j.total >= 0.5);
  list('out', 200, stack); list('feed', 200, stack); list('_owed', 500, o => Array.isArray(o) && typeof o[0] === 'string' && typeof o[1] === 'string' && isNum(o[2]) && o[2] >= 0 && o[2] <= 1e6);
  list('_beasts', 64, b => isObj(b) && typeof b.uid === 'string' && typeof b.pid === 'string' && isNum(b.t)); if (d._beasts) for (const b of d._beasts) b.t = num(b.t, 0, 0, 1);
  if (d._items !== undefined) { const l = d._items = Array.isArray(d._items) ? cut(d._items as unknown[], 400) : []; for (let i = 0; i < l.length; i++) if (l[i] !== null && !stack(l[i])) l[i] = null; }
  if (d._boost !== undefined) { if (!isObj(d._boost)) delete d._boost; else { d._boost.left = num(d._boost.left, 0, 0, 1e5); d._boost.mul = num(d._boost.mul, 1, 0, 10); } }
  // 育灵巢：蛋完好就补齐余时与外观，蛋本身残缺才当空巢
  if (d._egg !== undefined || d.egg !== undefined) {
    if (isObj(d._egg) && typeof d._egg.pid === 'string' && creature(d._egg.inst)) { const b = beast(d._egg.inst), g: Any = isObj(d.egg) ? d.egg : {}; d._left = num(d._left, 0, 0, 1e6); d.egg = { ...g, sp: b.sp, left: num(g.left, Math.ceil(d._left), 0, 1e6), total: num(g.total, Math.max(1, d._left), 1, 1e6) }; }
    else for (const k of ['a', 'b', 'by', 'egg', '_egg', '_left']) delete d[k];
  }
}
/** 箱子里存的旧工具归屋主。屋主不在册，或屋主已有同样好使的而房里另有旁人，就留在箱里，等打开的人来收（见 trade.ts） */
function tools(ps: Record<string, PlayerSave>, b: Any) {
  const l: (ItemStack | null)[] | undefined = b.data._items, me = ps[b.o]; if (!l || !me || !l.some(x => x && toolOf(x.id))) return; const mine = Object.keys(ps).length === 1 ? l : l.map(x => x && toolOf(x.id) && !hasTool(me.kit, x.id) ? x : null);
  const at = mine.map(x => !!x && !!toolOf(x.id)); stow(me, mine); at.forEach((t, i) => { if (t) l[i] = null; }); if (isNum(b.data.n)) b.data.n = l.filter(Boolean).length;
}
export function repairSave(save: GameSave): GameSave {
  const s = save as Any; if (!isNum(s.v)) s.v = 1; if (typeof s.id !== 'string') s.id = 'save'; if (typeof s.name !== 'string') s.name = '灵幻万界';
  s.seed = num(s.seed, 1); s.created = num(s.created, 0, 0, 1e15); s.played = num(s.played, 0); s.day = Math.floor(num(s.day, 1, 1)); s.time = num(s.time, 0.3, 0, 1);
  s.tech = strs(s.tech); s.worlds = strs(s.worlds); if (!s.worlds.includes('verdant')) s.worlds.unshift('verdant'); s.offered = nums(s.offered); s.bossKills = nums(s.bossKills);
  const r = isObj(s.rules) ? s.rules : s.rules = {}; r.pvp = r.pvp === true; if (![1, 2, 3].includes(r.difficulty)) r.difficulty = 2;
  if (!isObj(s.players)) s.players = {}; for (const k in s.players) if (isObj(s.players[k])) player(s.players[k], k); else delete s.players[k];
  const w: Any = isObj(s.worldState) ? s.worldState : s.worldState = {};
  for (const k in w) { const ok = LISTS[k.slice(k.lastIndexOf(':') + 1)]; if (ok) w[k] = keep(w[k], ok); else if (k.endsWith(':_left') && !isNum(w[k])) delete w[k]; }
  for (const k in w) if (k.endsWith(':build')) for (const b of w[k]) { if (typeof b.o !== 'string') b.o = ''; if (!isObj(b.data)) b.data = {}; else facility(b.data); if (!isNum(b.h)) delete b.h; tools(s.players, b); }
  const runs = w['realm:runs']; if (runs !== undefined) { if (!isObj(runs)) delete w['realm:runs']; else for (const k in runs) { const u = runs[k]; if (!isObj(u) || !pos(u.x) || !pos(u.z)) { delete runs[k]; continue; } if (u.kept !== undefined) u.kept = keep(u.kept, stack); if (u.halt !== undefined) { u.halt = keep(u.halt, creature); for (const b of u.halt) beast(b); } } }
  return save;
}

/** 玩家换了身份标识：角色本身与散落在各世界里的归属（驻守、牧场、灵蛋、工坊订单、农田、床榻、秘境凭据）一并改过来 */
export function rekeyPlayer(save: GameSave, from: string, to: string) {
  const me = save.players[from]; if (!me || from === to) return; delete save.players[from]; me.pid = to; save.players[to] = me;
  const TEXT = new Set(['text', 'name', 'nick', 'by', 'owner']);   // 这些键存的是玩家写的字或名号，不是标识
  const walk = (v: any): any => {
    if (v === from) return to; if (!v || typeof v !== 'object') return v; if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) v[i] = walk(v[i]); return v; }
    for (const k of Object.keys(v)) { if (TEXT.has(k)) continue; const x = walk(v[k]); if (k === from) { delete v[k]; v[to] = x; } else v[k] = x; } return v;
  };
  walk(save.worldState);
}
