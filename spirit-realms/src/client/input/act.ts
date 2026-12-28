/**
 * 攻击键此刻做什么：打架、砍树、挖矿、割草、翻地、播种、浇水、收割。
 * 全是纯函数：出手（index.ts）、攻击键图标（hud/skills.tsx）与焦点提示共用同一个结果，图标说什么，按下去就是什么。
 */
import type { ItemDef, SkillOp } from '../../shared/types';
import { getCrop, getNode } from '../../shared/data';
import { byHands, owned, pickTool, soft, TIER_NAME, tierNote, toolItem, toolsFor, TOOL_INFO, type Kit, type Tool } from '../../shared/kit';

/** atk=普攻 hand=徒手采收 sow=播种 use=使用手里的东西，其余为挥动对应工具 */
export type Do = 'atk' | Tool | 'hand' | 'sow' | 'use';
export interface Act {
  do: Do; /** 冲着哪个实体；0=没有特定对象 */ id: number; /** 两三个字的动作名 */ label: string; tool?: ItemDef;
  /** 补充说明；warn=阶位不足一类的提醒 */ note?: string; warn?: boolean;
  /** 眼下做不成（没有工具、地翻不动）：按下去只说明缘由 */ stuck?: boolean;
  /** 冲着正在交战的敌人：手里有活也先放下 */ hot?: boolean;
  /** 作用在田块上，按着可以一路做过去 */ plot?: boolean; x?: number; z?: number;
}
/** hot=正在交战（发怒的野兽、夺宝者、界主、刚打过的）；aimed=准星正对着它；d=到边缘的距离 */
export interface Foe { id: number; x: number; z: number; d: number; hot: boolean; aimed: boolean }
/** 身边的资源点或田块。g=长势 0..1，w=水分 0..1 */
export interface Site { id: number; k: 'node' | 'plot'; def?: string; x: number; z: number; d: number; g?: number; w?: number }
export interface Scene {
  x: number; z: number; /** 镜头朝向 */ yaw: number; /** 角色朝向 */ rot: number; /** 准星直接指着的实体，0=没有 */ pointed: number;
  foes: Foe[]; sites: Site[]; /** 快捷栏里选中的物品 */ item: ItemDef | null; kit?: Kit; /** 普攻够得着多远 */ reach: number; /** 真身幻化中 */ ult?: boolean;
  /** 脚前那格地：ok=能翻，否则 why 说明原因 */ till?: { x: number; z: number; ok: boolean; why?: string };
  /** 上一刻选中的对象：给一点粘性，免得两棵树之间来回跳 */ cur?: number;
}
/** 够得着资源点、田块的距离；打起架来，这么近的敌人不论在哪个方向都算数 */
export const REACH = { node: 2.4, plot: 2.2, brawl: 7 };
/** 低于 dry 才主动去浇；已经在浇的那块一直浇到 wet */
export const WATER = { dry: 0.6, wet: 0.95 };
const FRONT = 0.35, ATK: Act = { do: 'atk', id: 0, label: '普攻' };
const cos = (s: Scene, o: { x: number; z: number }, yaw: number) => { const dx = o.x - s.x, dz = o.z - s.z, l = Math.hypot(dx, dz); return l < 1e-3 ? 1 : (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / l; };
/** 近、正对镜头、正对身子的优先；够不着或在背后的返回 1e9 */
function rank(s: Scene, o: Site): number {
  const cam = cos(s, o, s.yaw), body = cos(s, o, s.rot); if (o.d > REACH[o.k] || (o.d > 0.9 && Math.max(cam, body) < FRONT)) return 1e9;
  return o.d + (1 - cam) * 1.1 + (1 - body) * 0.7 - (o.id === s.pointed ? 2 : 0) - (o.id === s.cur ? 0.5 : 0);
}
/** 对着这处资源点挥什么。返回 null 表示工具与徒手都奈何不得（多为元素机关，要用幻技） */
export function nodeAct(o: { id: number; def?: string; x: number; z: number }, kit: Kit | undefined): Act | null {
  const n = getNode(o.def ?? ''); if (!n) return null; const t = pickTool(n, kit), base = { id: o.id, x: o.x, z: o.z }, easy = soft(n), fish = n.kind === 'fish';
  if (t) { const tool = owned(kit, t)!, w = tierNote(n, tool.tool!.tier, t); return { do: t, ...base, tool, label: n.kind === 'lock' ? '破开' : fish ? '捕捞' : easy ? '采集' : TOOL_INFO[t].act, ...(w && { note: w.text, warn: true }) }; }
  if (n.kind === 'lock') return null; const want = toolsFor(n)[0]; if (!want) return null; const first = toolItem(want, 1).name;
  if (!byHands(n) || (!easy && (n.kind === 'herb' || n.kind === 'bush'))) return { do: want, ...base, label: TOOL_INFO[want].act, stuck: true, warn: true, note: `徒手采不动，先做一把${first}` };
  const w = tierNote(n, 0, want); return { do: 'hand', ...base, label: easy ? '采集' : fish ? '捕捞' : '徒手' + TOOL_INFO[want].act, ...(w ? { note: w.text, warn: true, stuck: w.block || undefined } : easy ? {} : { note: `做一把${first}会快得多` }) };
}
function plotAct(o: Site, s: Scene, on: boolean): Act | null {
  if (!o.def) return null; const base = { id: o.id, x: o.x, z: o.z, plot: true }, crop = getCrop(o.def)?.name ?? '作物';
  if ((o.g ?? 0) >= 1) { const tool = owned(s.kit, 'sickle'); return { do: tool ? 'sickle' : 'hand', ...base, tool, label: '收割', note: `${crop}熟了` }; }
  if ((o.w ?? 1) >= (on ? WATER.wet : WATER.dry)) return null; const tool = owned(s.kit, 'can');
  return tool ? { do: 'can', ...base, tool, label: '浇水', note: `${crop}缺水` } : (o.w ?? 1) < 0.3 ? { do: 'can', ...base, label: '浇水', stuck: true, warn: true, note: `${crop}缺水：先做一把${toolItem('can', 1).name}` } : null;
}
/** 选着种子、对着没翻过的地 */
function tillAct(s: Scene): Act | null {
  const t = s.till; if (!t) return null; const tool = owned(s.kit, 'hoe'), base = { do: 'hoe' as const, id: 0, x: t.x, z: t.z, plot: true, label: '翻地' };
  if (!t.ok) return { ...base, stuck: true, warn: true, note: t.why ?? '这里翻不了地' }; return tool ? { ...base, tool, note: '翻好再按就是播种' } : { ...base, stuck: true, warn: true, note: `要先翻地：做一把${toolItem('hoe', 1).name}` };
}
const USE: Record<string, string> = { eat: '食用', throw: '投掷', fert: '施肥', learn: '研读', seal: '刻印' };

/** 情境判断。次序：真身 > 手里的吃食符药 > 交战中的敌人 > 种子（播种、照料、翻地） > 准星正对的野兽 > 身前的资源与田块 > 普攻 */
export function decide(s: Scene): Act {
  if (s.ult) return ATK; const seed = s.item?.use === 'plant'; if (s.item?.use && !seed) return { do: 'use', id: 0, label: USE[s.item.use] ?? '使用', note: s.item.name };
  let foe: Foe | undefined, near = 1e9; for (const f of s.foes) if (f.hot && f.d < near && (f.d <= REACH.brawl || (f.d <= s.reach && (f.aimed || cos(s, f, s.yaw) >= 0.6)))) { foe = f; near = f.d; }
  if (foe) return { ...ATK, id: foe.id, hot: true };
  let node: Act | null = null, ns = 1e9, work: Act | null = null, ws = 1e9, bed: Site | undefined, bs = 1e9;
  for (const o of s.sites) {
    const k = rank(s, o); if (k >= 1e9) continue;
    if (o.k === 'plot') { if (!o.def) { if (k < bs) { bs = k; bed = o; } continue; } const a = plotAct(o, s, o.id === s.cur); /* 熟了的先收，缺工具的靠后 */ const v = k - (a?.label === '收割' ? 0.7 : 0) + (a?.stuck ? 3 : 0); if (a && v < ws) { ws = v; work = a; } continue; }
    const v = k + (soft(getNode(o.def ?? '')!) ? 0 : 0.8); if (v < ns) { const a = nodeAct(o, s.kit); if (a) { ns = v; node = a; } }
  }
  const aimed = s.foes.find(f => f.aimed && f.d <= s.reach), at = s.pointed && (node?.id === s.pointed || work?.id === s.pointed);
  if (seed) {
    if (bed) return { do: 'sow', id: bed.id, x: bed.x, z: bed.z, label: '播种', note: s.item!.name, plot: true }; if (node && node.id === s.pointed) return node; if (work && !work.stuck) return work;
    const t = tillAct(s); if (t && !t.stuck) return t; return node ?? t ?? work ?? ATK;
  }
  /* 准星既挨着野兽又擦到它身后的石头：谁离得近听谁的 */ const spot = at ? s.sites.find(o => o.id === s.pointed) : undefined; if (aimed && (!at || aimed.d < (spot?.d ?? 0))) return { ...ATK, id: aimed.id };
  return node && work ? ns <= ws ? node : work : node ?? work ?? ATK;
}

// ───── 按住不放 ─────
/** 按下那一刻认准的活计。over=这一按已经做完（树倒了、石头碎了），松手再按才接下一个 */
export interface Grip { do: Do; id: number; plot?: boolean; over?: boolean }
export const grip = (a: Act): Grip => ({ do: a.do, id: a.id, plot: a.plot });
/**
 * 按住期间这一刻该做什么；null=歇着等松手。now=此刻的情境判断，own=认准的那处资源点还在不在、够不够得着。
 * 打起来就一直打；树石草采尽算一次按完；田里的活可以沿着垄做过去，但翻完地不会自己接着播种。
 */
export function follow(g: Grip, now: Act, own: Act | null): Act | null {
  if (g.do === 'atk') return now.do === 'atk' ? now : { ...ATK }; if (g.do === 'use') return now.do === 'use' ? now : null;
  if (now.hot) { g.do = 'atk'; g.id = now.id; return now; }   // 干着活被盯上了：先应战
  if (g.over) return null; if (!g.plot) { if (own) return own; g.over = true; return null; }
  if (now.plot && now.do === g.do && !now.stuck) { g.id = now.id; return now; } return null;
}

/** 普攻够得着多远：看连段里最远的那一招 */
export function reachOf(combo: { ops: SkillOp[] }[]): number {
  let r = 2.4; const eat = (l: SkillOp[]) => { for (const o of l) { r = Math.max(r, o.op === 'melee' ? o.reach : o.op === 'proj' ? o.dist : o.op === 'dash' ? o.dist + 1.5 : o.op === 'nova' && (o.at ?? 'self') === 'self' ? o.radius : 0); } }; for (const s of combo) eat(s.ops); return r + 0.6;
}
/** 名牌上的阶位提醒：手头工具够用时不说 */
export function tierTag(def: string, kit: Kit | undefined): string | undefined {
  const n = getNode(def), t = n && n.kind !== 'lock' ? pickTool(n, kit) ?? toolsFor(n)[0] : undefined; if (!n || !t || !tierNote(n, kit?.[t] ?? 0, t)) return undefined; return `需${TIER_NAME[toolItem(t, n.tier).tool!.tier]}${TOOL_INFO[t].name}`;
}
