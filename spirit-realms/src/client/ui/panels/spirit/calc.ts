/** 灵阵面板的本地推演：换位、面板属性、技能效果量化、差一只即可激活的共鸣 */
import type { ActiveSlot, BeastInst, CompiledLoadout, CompiledSkill, Element, Loadout, LoadoutSlot, ReactionDef, ResonanceDef, SkillOp, SpeciesDef, StatKey, StatMods, StatusId, Wear, WorldFx, Payload } from '../../../../shared/types';
import { ACTIVE_SLOTS, LOADOUT_SLOTS, RUNE_SLOTS } from '../../../../shared/types';
import { getSpecies, getTech, REACTIONS, RESONANCES, TECHS } from '../../../../shared/data';
import { ELEMENT_WORLD, SLOT_INFO, SLOT_LV } from '../../../../shared/data/elements';
import { addMods, xpToNext } from '../../../../shared/formulas';
import { heroBase } from '../../../../shared/wear';
import { availableCombos, compileLoadout } from '../../../../shared/morph/compile';

export const isActive = (s: LoadoutSlot): s is ActiveSlot => (ACTIVE_SLOTS as string[]).includes(s);
export const isRune = (s: LoadoutSlot): s is 'r1' | 'r2' | 'r3' | 'r4' => (RUNE_SLOTS as string[]).includes(s);
export const isFollow = (s: LoadoutSlot): s is 'f1' | 'f2' => s === 'f1' || s === 'f2';
export const GLYPH: Record<LoadoutSlot, string> = { weapon: '兵', wing: '遁', relic: '器', armor: '甲', core: '骑', r1: '纹', r2: '纹', r3: '纹', r4: '纹', f1: '随', f2: '随' };
/** 各阵位的一句话职责，用于空位与未解锁时的说明 */
export const SLOT_ROLE: Record<'weapon' | 'wing' | 'relic' | 'armor' | 'rune' | 'core' | 'follow', string> = {
  weapon: '给手里的兵器化刃，再带来一式主攻幻技。左键怎么打由你手里的兵器定。', wing: '遁 · 身法留身几秒，跳闪借力，攻击把它打出去。', relic: '法器能召唤或铺场，放完两秒内接攻击、跳跃或闪避。', armor: '攻击甲收招后可接招，持续甲可用攻击反震，甲位还决定变身绝技。',
  rune: '此位不出招，而是把灵兽的灵纹同时刻进相邻两式幻技：多重、连锁、回响、灌注……任意相合。', core: '放在这里的就是坐骑：按骑乘键骑上去，跑得更快，有的能掠水滑翔。', follow: '灵兽以本相随行，自行迎敌或采集，并为你带来光环。',
};
export const roleOf = (s: LoadoutSlot) => SLOT_ROLE[isActive(s) ? s : isRune(s) ? 'rune' : s === 'core' ? 'core' : 'follow'];
/** 未解锁槽位的条件；tag 是主界面键面上的几个字 */
export const lockText = (s: LoadoutSlot): { short: string; long: string; tag: string } => {
  const lv = SLOT_LV[s]; if (lv) return { short: `${lv} 级解锁`, long: `修为达到 ${lv} 级即可解锁。`, tag: `${lv} 级` };
  const t = TECHS.find(x => x.unlock?.slot?.includes(s)); return t ? { short: t.name.replace('灵纹', ''), long: `在科技中研习「${t.name}」后解锁。`, tag: '科技' } : { short: '未解锁', long: '尚未解锁。', tag: '未开' };
};

/** 上阵/换位，与模拟层规则一致：阵中已有者与目标位互换 */
export function placeIn(lo: Loadout, slot: LoadoutSlot, uid: string | null): Loadout {
  const n = { ...lo }, old = n[slot]; if (!uid) { delete n[slot]; return n; } if (old === uid) return n;
  const from = LOADOUT_SLOTS.find(s => n[s] === uid); n[slot] = uid; if (from) { if (old) n[from] = old; else delete n[from]; } return n;
}
export const slotOf = (lo: Loadout, uid: string) => LOADOUT_SLOTS.find(s => lo[s] === uid);
export const unfit = (b: BeastInst): string => (b.wound ?? 0) > 0 ? '灵伤' : b.at.startsWith('bld:') ? '驻守' : '';
export const beastXpNeed = (lv: number) => Math.round(xpToNext(lv) * 0.65);

// ───────── 面板属性 ─────────
export interface Sheet { c: CompiledLoadout; hp: number; atk: number; def: number; spi: number; mods: StatMods }
/** 与模拟层 recompile 同式：(底子 + 装备 + 灵兽) × (1 + 加成)，含科技，不含临时增益 */
export function sheetOf(beasts: BeastInst[], lo: Loadout, lv: number, tech: string[], comboPref?: Record<string, number>, wear: Wear = {}): Sheet {
  let combo: string | undefined; if (comboPref && Object.keys(comboPref).some(k => k.startsWith('combo:'))) { let v = 0; for (const { id } of availableCombos(beasts, lo)) { const n = comboPref['combo:' + id] ?? 0; if (n > v) { v = n; combo = id; } } }
  const c = compileLoadout(beasts, lo, { playerLv: lv, wear, combo }), b = heroBase(lv), mods = addMods({}, c.stats); for (const id of tech) addMods(mods, getTech(id)?.unlock?.stats);
  const k = (v?: number) => Math.max(0.1, 1 + (v ?? 0)); return { c, mods, hp: (b.hp + c.flat.hp) * k(mods.hp), atk: (b.atk + c.flat.atk) * k(mods.atk), def: (b.def + c.flat.def) * k(mods.def), spi: (b.spi + c.flat.spi) * k(mods.spi) };
}
export const SHEET_MODS: StatKey[] = ['crit', 'critDmg', 'cdr', 'move', 'leech', 'dmgTaken', 'dmgDealt', 'reaction', 'healing', 'harvest', 'farm', 'luck', 'capture', 'craft', 'ranch', 'companion', 'sp', 'spRegen', 'stamina', 'ultGain', 'regen', 'xp', 'heatRes', 'coldRes'];

// ───────── 技能量化 ─────────
/** 由 ops 推算一次施放的总量。多段/多目标按全部命中计，用于横向比较而非精确伤害 */
export interface Facts { mul: number; hits: number; area: number; dur: number; heal: number; shield: number; count: number; targets: number; world: WorldFx; infuse: Element[]; status: StatusId[]; hard: number }
const SOFT = new Set<StatusId>(['haste', 'regen', 'might', 'fortify', 'focus', 'stealth', 'lucky', 'warm', 'cool', 'feather', 'invuln', 'reflect', 'rebirth', 'overclock', 'farsight']);
export function factsOf(s: Pick<CompiledSkill, 'ops' | 'element'>): Facts {
  const f: Facts = { mul: 0, hits: 0, area: 0, dur: 0, heal: 0, shield: 0, count: 0, targets: 0, world: {}, infuse: [], status: [], hard: 0 };
  const pay = (p: Payload | undefined, n: number, el: Element | undefined) => {
    if (!p) return; const e = p.element ?? el ?? s.element, g = p.gauge ?? 1; if (p.power > 0) { f.mul += p.power * n; f.hits += n; } f.heal += (p.heal ?? 0) * n; f.shield += (p.shield ?? 0) * n;
    const w = p.world ?? ELEMENT_WORLD[e], k = p.world ? 1 : g * Math.max(0.5, p.power); if (k > 0) for (const x in w) f.world[x as keyof WorldFx] = (f.world[x as keyof WorldFx] ?? 0) + w[x as keyof WorldFx]! * k * n;
    for (const i of p.infuse ?? []) if (!f.infuse.includes(i.element)) f.infuse.push(i.element);
    for (const x of p.status ?? []) if (!f.status.includes(x.id)) f.status.push(x.id);
  };
  const go = (ops: SkillOp[] | undefined, k: number, depth = 0): void => {
    if (!ops || depth > 4 || k <= 0) return;
    for (const o of ops) {
      const el = o.element, sub = (l: SkillOp[] | undefined, n: number) => go(l, n, depth + 1), size = (r?: number) => { if (r && r < 40) f.area = Math.max(f.area, r); };
      switch (o.op) {
        case 'melee': { const n = o.hits ?? 1; size(o.reach); pay(o.payload, n * k, el); sub(o.onHit, n * k); break; }
        case 'proj': { const n = Math.max(1, o.count); f.count = Math.max(f.count, n * k); f.targets = Math.max(f.targets, 1 + (o.pierce ?? 0) + (o.bounce ?? 0)); size(o.pattern === 'rain' ? (o.area ?? 0) + o.radius : o.radius); pay(o.payload, n * k * (o.boomerang ? 2 : 1), el); sub(o.onHit, n * k); sub(o.onEnd, n * k); if (o.trail) pay(o.trail.payload, Math.max(1, o.trail.dur / o.trail.tick) * 0.5 * k, el); break; }
        case 'beam': f.dur = Math.max(f.dur, o.dur); size(o.width); pay(o.payload, Math.max(1, o.dur / o.tick) * k, el); sub(o.onHit, Math.max(1, o.dur / o.tick) * k); break;
        case 'nova': size(o.radius); pay(o.payload, k, el); sub(o.onHit, k); break;
        case 'zone': f.dur = Math.max(f.dur, o.dur); size(o.radius); pay(o.payload, Math.max(1, o.dur / o.tick) * k, el); sub(o.onEnd, k); sub(o.onTick, Math.max(1, o.dur / o.tick) * k); break;
        case 'wall': f.dur = Math.max(f.dur, o.dur); size(o.length); pay(o.payload, k, el); break;
        case 'dash': pay(o.payload, k, el); sub(o.onHit, k); sub(o.onEnd, k); if (o.trail) pay(o.trail.payload, Math.max(1, o.trail.dur / o.trail.tick) * k, el); break;
        case 'blink': pay(o.payload, k, el); sub(o.onEnd, k); break;
        case 'buff': f.dur = Math.max(f.dur, o.dur); f.shield += (o.shield ?? 0) * k; f.heal += (o.heal ?? 0) * k; for (const x of o.status ?? []) if (!f.status.includes(x.id)) f.status.push(x.id); break;
        case 'orbit': f.dur = Math.max(f.dur, o.dur); f.count = Math.max(f.count, o.count * k); size(o.radius); pay(o.payload, Math.min(3, o.count * Math.abs(o.speed) / 6.283) * o.dur * k, el); sub(o.release, k); break;
        case 'chain': f.targets = Math.max(f.targets, 1 + o.jumps); pay(o.payload, (1 + o.jumps) * k, el); break;
        case 'trap': f.dur = Math.max(f.dur, o.dur); f.count = Math.max(f.count, o.count * k); size(o.radius); sub(o.ops, o.count * k); break;
        case 'summon': f.dur = Math.max(f.dur, o.dur); f.count = Math.max(f.count, o.count * k); sub(o.ops, o.count * Math.max(1, Math.floor(o.dur / Math.max(0.3, o.interval))) * k); break;
        case 'platform': f.dur = Math.max(f.dur, o.dur); break;
        case 'special': f.dur = Math.max(f.dur, o.dur ?? 0); size(o.radius); sub(o.ops, Math.max(1, o.id === 'decoy' ? o.count ?? 1 : 1) * k); break;
        default: break;
      }
    }
  };
  go(s.ops, 1); f.hits = Math.round(f.hits); f.hard = f.status.filter(x => !SOFT.has(x)).length; return f;
}
/** 灌注元素与本命元素（及彼此）会自行触发的反应 */
export function selfReactions(el: Element, infuse: Element[]): ReactionDef[] {
  const all = [el, ...infuse], out: ReactionDef[] = []; for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const r = REACTIONS.find(x => (x.pair[0] === all[i] && x.pair[1] === all[j]) || (x.pair[1] === all[i] && x.pair[0] === all[j])); if (r && !out.includes(r)) out.push(r); } return out;
}

// ───────── 差一只的共鸣 ─────────
export interface Near { def: ResonanceDef; have: number; need: number; sp?: string; owned: BeastInst[] }
const teamOf = (beasts: BeastInst[], lo: Loadout) => { const by = new Map(beasts.map(b => [b.uid, b])); return LOADOUT_SLOTS.map(s => lo[s] && by.get(lo[s]!)).filter((b): b is BeastInst => !!b); };
export const countEl = (l: SpeciesDef[], e: Element) => l.filter(s => s.element === e || s.element2 === e).length;
/** 再添一只就能激活（或升档）的共鸣，囊中有合适灵兽者在前 */
export function nearMisses(beasts: BeastInst[], lo: Loadout): Near[] {
  const team = teamOf(beasts, lo), sp = team.map(b => getSpecies(b.sp)!).filter(Boolean), used = new Set(team.map(b => b.uid)), free = beasts.filter(b => !used.has(b.uid) && !unfit(b)), out: Near[] = []; if (!sp.length) return out;
  const els = new Set(sp.flatMap(s => s.element2 ? [s.element, s.element2] : [s.element]));
  for (const r of RESONANCES) {
    if (r.kind === 'bond') { const miss = r.need.species!.filter(id => !sp.some(s => s.id === id)); if (miss.length === 1 && r.need.species!.length > 1) out.push({ def: r, have: r.need.species!.length - 1, need: r.need.species!.length, sp: miss[0], owned: free.filter(b => b.sp === miss[0]) }); continue; }
    const need = r.need.count ?? 2;
    if (r.kind === 'family') { const n = sp.filter(s => s.family === r.need.family).length; if (n === need - 1) out.push({ def: r, have: n, need, owned: free.filter(b => getSpecies(b.sp)?.family === r.need.family) }); continue; }
    if (r.need.element) { const e = r.need.element, n = countEl(sp, e); if (n === need - 1) out.push({ def: r, have: n, need, owned: free.filter(b => { const d = getSpecies(b.sp); return d?.element === e || d?.element2 === e; }) }); continue; }
    if (els.size === need - 1) out.push({ def: r, have: els.size, need, owned: free.filter(b => { const d = getSpecies(b.sp); return !!d && (!els.has(d.element) || (!!d.element2 && !els.has(d.element2))); }) });
  }
  const w = (n: Near) => (n.owned.length ? 0 : 100) + (n.def.kind === 'bond' ? 0 : 10) - n.need; return out.sort((a, b) => w(a) - w(b));
}
export { SLOT_INFO };
/** 各个位的颜色：兵红、甲青、遁蓝、器黄、骑紫、随粉、纹深靛；灵阵、角色、横幅都用这一套 */
const HUE = { weapon: 'var(--coral)', wing: 'var(--sky)', relic: 'var(--sun)', armor: 'var(--mint)', core: 'var(--grape)' };
export const slotColor = (s: LoadoutSlot) => isRune(s) ? '#2c285e' : isFollow(s) ? 'var(--pink)' : HUE[s as keyof typeof HUE];
