// 流派内容的公共小件：资源登记、节点布局、时机判断。各派文件只写自己的规则。
import type { ActiveSkill, FightCtx, Passive, ActiveMove, Hooks, StatMods, BotHint, HurtInfo } from '../../sim/fight/api';
import type { SchoolDef, SkillNode } from '../../sim/build/api';
import { TECH_INFO, type SchoolId, type Tech } from '../../core/types';
import { clamp } from '../../core/math';
import { T, lang, t } from '../../i18n';

export interface SchoolPack { def: SchoolDef; core: Passive; actives: ActiveSkill[]; passives: Passive[]; heart: Passive; ult: ActiveSkill }

// ───── 数值 ─────
/** 把第二句接在第一句后面。走词典，译文可以去掉中间的空格 */
export const plus = (a: string, b?: string | false | 0) => (b ? t('{0} {1}', a, b) : a);
/** 各占一行，入门说明用：一行一件事 */
export const lines = (...a: (string | false)[]) => a.filter(Boolean).join('\n');
/** 「A, B, or C」 */
export const orList = (a: string[]) => new Intl.ListFormat(lang(), { type: 'disjunction' }).format(a);

/** 按等级取值；主动技 [一级, 二级, 甲, 乙]，被动 [一级, 二级] */
export const v = (lv: number, a: readonly number[]) => a[Math.min(a.length, Math.max(1, Math.round(lv))) - 1]!;
export const num = (x: number) => String(+x.toFixed(2));
/** 小数留一位：每层 +1.2% 与 +1.6% 不能都写成 2% */
export const pct = (x: number) => `${+(x * 100).toFixed(1)}%`;

// ───── 流派资源 ─────
export const RES = {
  beng: { name: 'Grit', max: 10, color: '#c8452e', school: 'heavy' as SchoolId },
  chao: { name: 'Tide', max: 100, color: '#3f9fb5', school: 'flow' as SchoolId },
  mo: { name: 'Sync', max: 8, color: '#5fae7a', school: 'crew' as SchoolId },
  feng: { name: 'Tailwind', max: 100, color: '#8fb8a8', school: 'drift' as SchoolId },
  liao: { name: 'Parts', max: 3, color: '#b98a4a', school: 'rig' as SchoolId },
  yun: { name: 'Groove', max: 5, color: '#a9793b', school: 'remix' as SchoolId },
};
export type ResId = keyof typeof RES;
export const res = (c: FightCtx, id: ResId) => c.res(id, RES[id]);
export const add = (c: FightCtx, id: ResId, n: number) => { c.res(id, RES[id]); return c.addRes(id, n); };
/** 花掉资源，返回实际花掉的量 */
export const spend = (c: FightCtx, id: ResId, n = Infinity) => { const h = res(c, id), k = Math.min(h, n); if (k > 0) c.addRes(id, -k); return k; };

// ───── 时间与累积 ─────
/** 把零碎的量攒成整数层，余数留到下次 */
export const whole = (c: FightCtx, key: string, n: number) => { const t = (c.mem[key] ?? 0) + n, k = Math.floor(t + 1e-6); c.mem[key] = t - k; return k; };
/** 每 sec 秒返回一次 true；停用时调用方不调即可，余量保留 */
export const every = (c: FightCtx, key: string, dt: number, sec: number) => { const t = (c.mem[key] ?? 0) + dt; if (t >= sec) { c.mem[key] = t - sec; return true; } c.mem[key] = t; return false; };
/** 内置冷却：可用则记下时刻并返回 true */
export const icd = (c: FightCtx, key: string, sec: number) => { if (c.s.t < (c.mem[key] ?? -1)) return false; c.mem[key] = c.s.t + sec; return true; };
/** 顿竿的鲜度：连打没有好处 */
export const fresh = (c: FightCtx, key = 'last') => { const f = clamp((c.s.t - (c.mem[key] ?? -9)) / 0.8, 0.3, 1); c.mem[key] = c.s.t; return f; };

// ───── 局面判断 ─────
export const hpf = (c: FightCtx) => c.s.line.hp / Math.max(1, c.s.line.hpMax);
export const broken = (c: FightCtx) => c.s.phase === 'broken';
export const fighting = (c: FightCtx) => c.s.phase === 'fight' || c.s.phase === 'broken';
export const inRed = (c: FightCtx) => c.s.line.zone === 'red' || c.s.line.zone === 'over';
export const taut = (c: FightCtx) => c.s.line.zone !== 'slack' && c.s.line.zone !== 'loose';
export const moving = (c: FightCtx) => { const m = c.s.move; return m && m.phase !== 'end' ? m : undefined; };
export const telling = (c: FightCtx) => { const m = c.s.move; return m && m.phase === 'tell' ? m : undefined; };
export const has = (m: ActiveMove | undefined, ...t: string[]) => !!m && (m.def.tags ?? []).some((x) => t.includes(x));
export const isTech = (m: ActiveMove | undefined, ...t: Tech[]) => !!m && t.includes(m.tech);
export const postLeft = (c: FightCtx) => c.s.fish.posture / Math.max(1, c.s.fish.postureMax);
export const stamLeft = (c: FightCtx) => c.s.fish.stamina / Math.max(1, c.s.fish.staminaMax);
export const wet = (c: FightCtx) => c.env.weather === 'rain' || c.env.weather === 'storm' || c.env.rain > 0.3;
export const slotOf = (c: FightCtx, id: string) => c.loadout.actives.findIndex((a) => a.def.id === id);
/** 该技能的等级（没装为 0），供入门被动处理技能留下的窗口 */
export const lvOf = (c: FightCtx, id: string) => { const a = c.loadout.actives.find((x) => x.def.id === id); return a ? a.lv : c.loadout.ult?.def.id === id ? c.loadout.ult.lv : 0; };
export const plv = (c: FightCtx, id: string) => c.loadout.passives.find((x) => x.def.id === id)?.lv ?? 0;
/** 缩短自己的冷却；冷却在 cast 返回后才写入，所以晚一步再减 */
export const cool = (c: FightCtx, id: string, sec: number) => c.after(0.02, (k) => { const i = slotOf(k, id); if (i >= 0) k.cooldown(i, sec); });
export const absorb = (d: HurtInfo, max: number) => { const k = Math.min(max, d.amount); d.amount -= k; return k; };
/** 倾竿与风的夹角余弦 -1..1：屏幕上把风画成箭头（右、远为正），顺着它倾就是借风 */
export const windAlong = (c: FightCtx) => { const a = c.s.viewYaw - c.env.windDir, [x, y] = c.s.rod.lean; return x * Math.sin(a) + y * Math.cos(a); };
export const windPow = (c: FightCtx) => Math.max(6, c.env.wind);

/** 绝技快好了、劲也攒了一半，就先忍着不放小技；翻白时除外 */
const saving = (c: FightCtx) => { const u = c.loadout.ult; if (!u || c.s.phase === 'broken' || c.s.jinMax < u.def.cost) return false; const cd = c.s.cds[c.s.cds.length - 1]?.t ?? 9; return cd < 3 && c.s.jin >= u.def.cost * c.stats.cost * 0.45 && c.s.fish.stamina > c.s.fish.staminaMax * 0.2; };
const USED = new WeakMap<object, Record<string, number>>();
/** 机关两次使用的间隔：搏鱼那边机关不走冷却，得自己拦，不然翻白时能一口气全倒出去 */
export const rested = (c: FightCtx, id: string, sec: number, mark = false) => { let u = USED.get(c.s); if (!u) USED.set(c.s, (u = {})); if (c.s.t < (u[id] ?? -99) + sec) return false; if (mark) u[id] = c.s.t; return true; };

// ───── 构造 ─────
export interface ActOpt { fx?: string; charges?: number; perFight?: boolean; auto?: (c: FightCtx) => boolean }
/** 主动技。text 返回该等级的完整说明；变招名在 forms 里，界面自己标 */
export const active = (school: SchoolId, id: string, name: string, forms: [string, string], cost: number, cd: number, tags: string[], text: (lv: number) => string, cast: (c: FightCtx, lv: number) => boolean | void, ai: (c: FightCtx) => number, o: ActOpt = {}): ActiveSkill =>
  ({ id, name, school, forms, max: 4, cost, cd, tags: [school, ...tags], desc: text, cast, ai: (c) => { if (!fighting(c)) return 0; const x = clamp(ai(c)); return x < 0.9 && !o.perFight && saving(c) ? x * 0.5 : x; }, ...o });
export const ultimate = (school: SchoolId, id: string, name: string, cost: number, cd: number, tags: string[], text: (lv: number) => string, cast: (c: FightCtx, lv: number) => boolean | void, ai: (c: FightCtx) => number, fx?: string): ActiveSkill =>
  ({ id, name, school, ult: true, max: 2, cost, cd, tags: [school, 'ult', ...tags], desc: text, cast, ai: (c) => (fighting(c) ? clamp(ai(c)) : 0), fx });
export const passive = (school: SchoolId, id: string, name: string, desc: (lv: number) => string, o: { mods?: StatMods | ((lv: number) => StatMods); hooks?: Hooks; bot?: BotHint; tags?: string[]; max?: number }): Passive =>
  ({ id, name, school, max: o.max ?? 2, tags: o.tags, desc, mods: o.mods, hooks: o.hooks, bot: o.bot });

/** 五行布局：0 替代解与起手，3、6（心法）、9（绝技）、14 */
export function layout(school: SchoolId, a: ActiveSkill[], p: Passive[], heart: Passive, ult: ActiveSkill): SkillNode[] {
  const N = (id: string, kind: SkillNode['kind'], row: number, col: number): SkillNode => ({ id, school, kind, row, col, need: [0, 3, 6, 9, 14][row]!, max: kind === 'active' ? 3 : kind === 'heart' ? 1 : 2 });
  return [
    N(a[0]!.id, 'active', 0, 0), N(p[0]!.id, 'passive', 0, 1), N(p[1]!.id, 'passive', 0, 3), N(a[1]!.id, 'active', 0, 4),
    N(p[2]!.id, 'passive', 1, 1), N(a[2]!.id, 'active', 1, 2), N(p[3]!.id, 'passive', 1, 3),
    N(p[4]!.id, 'passive', 2, 1), N(heart.id, 'heart', 2, 2), N(p[5]!.id, 'passive', 2, 3),
    N(a[3]!.id, 'active', 3, 1), N(ult.id, 'ult', 3, 2), N(p[6]!.id, 'passive', 3, 3),
    N(p[7]!.id, 'passive', 4, 1), N(a[4]!.id, 'active', 4, 2), N(p[8]!.id, 'passive', 4, 3),
  ];
}
/** 得势与失势：每派都有顺手的招和别扭的招，换一条鱼就该想想换不换流派。只有主修那派算数，双修不叠 */
export const SHI = { sec: 9, up: 1.55, down: 0.6, upPos: 1.3, downPos: 0.75 };
/** 立刻得势：给「没拆就作废了」的打法用（冰面撞、封招、机关代劳） */
export const rise = (c: FightCtx) => { c.unbuff('shi.down'); c.buff('shi.up', t('On a Roll'), SHI.sec, { mods: { power: { more: SHI.up }, posture: { more: SHI.upPos } } }); };
const main = (c: FightCtx, core: Passive) => { let b: Passive | undefined, n = 0; for (const p of c.loadout.passives) if (p.def.tags?.includes('core') && p.lv > n) { n = p.lv; b = p.def; } return b === core; };
function withShi(core: Passive, like: Tech[], hate: Tech[]): Passive {
  const h = (core.hooks ??= {}), move = h.move, counter = h.counter, text = core.desc, some = (a: Tech[]) => orList(a.map((x) => TECH_INFO[x].name));
  // 第一行是效果，得势与失势各占一行
  core.desc = (lv) => [text(lv), T`On a Roll: nail a ${some(like)}. +${pct(SHI.up - 1)} damage and +${pct(SHI.upPos - 1)} {guard} damage for ${SHI.sec}s.`, T`Off Beat: the fish calls for ${some(hate)}. -${pct(1 - SHI.down)} damage for ${SHI.sec}s.`].join('\n');
  h.counter = (c, e, lv) => { counter?.(c, e, lv); if (like.includes(e.tech) && main(c, core)) rise(c); };
  h.move = (c, m, lv) => { move?.(c, m, lv); if (hate.includes(m.tech) && main(c, core)) { c.unbuff('shi.up'); c.buff('shi.down', t('Off Beat'), SHI.sec, { bad: true, mods: { power: { more: SHI.down }, posture: { more: SHI.downPos } } }); } };
  return core;
}
export const pack = (id: SchoolId, info: Omit<SchoolDef, 'id' | 'nodes' | 'core'>, core: Passive, actives: ActiveSkill[], passives: Passive[], heart: Passive, ult: ActiveSkill): SchoolPack =>
  ({ def: { id, ...info, nodes: layout(id, actives, passives, heart, ult), core: info.like ? withShi(core, info.like, info.hate ?? []) : core }, core, actives, passives, heart, ult });
