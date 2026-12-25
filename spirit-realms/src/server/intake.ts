/** 单机存档上传开房时的入口检查：只收认得的内容与合理的条数，免得一份精心构造的存档占满内存或硬盘。逐项修复仍由 repairSave 负责。 */
import { MAX_PLOTS } from '../sim/systems/home/plots';
import { WORLDS } from '../shared/data';
import type { GameSave, PlayerSave } from '../shared/types';
import { rekeyPlayer, repairSave } from '../sim/repair';
import { SYSTEMS } from '../sim/systems';

type Any = Record<string, any>;
/** 请求体字节、JSON 里括号与逗号的个数、整理后的存档字节。十人满配、上千座建筑的存档约 0.8 MB、7 万个 */
export const UPLOAD = 2e6, TOKENS = 15e4, SAVE = 3e6;
const isObj = (v: unknown): v is Any => !!v && typeof v === 'object' && !Array.isArray(v);
/** 解析之前先数一遍：几 MB 的「{},{},{}」解析出来会膨胀到几百 MB */
export function tooDense(b: Buffer): boolean { let n = 0; for (let i = 0; i < b.length; i++) { const c = b[i]; if ((c === 44 || c === 91 || c === 123) && ++n > TOKENS) return true; } return false; }

/** 角色身上各列表的条数上限，都远高于正常游玩所能达到的 */
const MINE: Record<string, number> = { bag: 200, hot: 20, beasts: 300, presets: 12, quests: 200, questsDone: 1000, reactions: 500, resonances: 500, buffs: 100 };
const PLACE: Record<string, number> = { build: 1200, farm: MAX_PLOTS * 4 }, KEYS = new Set(WORLDS.flatMap(w => [...SYSTEMS.map(s => s.id), '_left'].map(k => `${w.id}:${k}`)));
/** 过长的列表与文字截短，过深的结构丢弃 */
function tame(v: any, deep = 0): any {
  if (typeof v === 'string') return v.length > 2000 ? v.slice(0, 2000) : v; if (!v || typeof v !== 'object') return v; if (deep > 14) return null;
  if (Array.isArray(v)) { if (v.length > 5000) v.length = 5000; for (let i = 0; i < v.length; i++) v[i] = tame(v[i], deep + 1); return v; }
  for (const k of Object.keys(v)) { if (k === '__proto__' || k.length > 100) delete v[k]; else v[k] = tame(v[k], deep + 1); } return v;
}
/** 只留存档里的第一名角色，归到 pid 名下；返回文字表示不收的原因。raw 会被改写 */
export function intake(raw: unknown, pid: string): GameSave | string {
  if (!isObj(raw) || raw.v !== 1 || !isObj(raw.players) || !Array.isArray(raw.worlds)) return '存档格式不正确';
  const own = Object.keys(raw.players)[0], me = own === undefined ? undefined : raw.players[own], s: Any = { v: 1 };
  for (const k of ['seed', 'played', 'created', 'day', 'time', 'tech', 'worlds', 'offered', 'bossKills', 'rules']) if (k in raw) s[k] = tame(raw[k]);
  s.worlds = WORLDS.map(w => w.id as string).filter(id => s.worlds.includes(id)); if (Array.isArray(s.tech)) s.tech = s.tech.slice(0, 500);
  s.players = {}; if (isObj(me)) { for (const k in MINE) if (Array.isArray(me[k]) && me[k].length > MINE[k]) me[k].length = MINE[k]; s.players[own!] = tame(me) as PlayerSave; }
  s.worldState = {}; if (isObj(raw.worldState)) for (const k in raw.worldState) {
    const v = raw.worldState[k]; if (k === 'realm:runs') { if (isObj(v) && own !== undefined && isObj(v[own])) s.worldState[k] = { [own]: tame(v[own]) }; continue; } if (!KEYS.has(k)) continue;
    const cap = PLACE[k.slice(k.indexOf(':') + 1)]; if (cap && Array.isArray(v) && v.length > cap) v.length = cap; s.worldState[k] = tame(v);
  }
  const save = repairSave(s as GameSave); if (own !== undefined && save.players[own]) rekeyPlayer(save, own, pid);
  return JSON.stringify(save).length > SAVE ? '存档过大' : save;
}
