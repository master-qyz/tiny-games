// 灵机的抽、看、拿，以及「一手灵机 → Loadout」。
import type { SchoolId, SpeciesId, Tier } from '../../core/types';
import type { Rng } from '../../core/rng';
import { bondId, compileLoadout, defaultPreset, nodeCost, registry } from '../build';
import type { CompanionInst, Loadout, Passive, StatMods } from '../fight/api';
import { T, english, t } from '../../i18n';
import { CURSE_MAP, EXP_ROD_MAP, GOODS, MATES, RELICS, RELIC_MAP, RELIC_THEMES, RULES, abbr, cursePassive, formBoons, kindOfNode, nodeBoons, nodeDef, relicPassive, spName, themesIn, type Purse, type Rules } from '../../data/boons';
import { SPECIES_MAP } from '../../data/species';
import { plus } from '../../data/schools/_kit';
import { CLANS } from '../../data/clans';
import type { BoonKind, BoonView, Card, Gift, Owned, RunState } from './api';
import { heatOf } from './tiers';

/** 三层的装备阶：鱼级跟着它走 */
export const GEAR = [3, 5, 7];
/** 行囊：远航不带主线的淬炼、鱼魄与归岛加成，这里补一截底子。数是机器人跑出来的 */
export const PACK: StatMods[] = [{ power: { more: 1.14 } }, { power: { more: 1.28 } }, { power: { more: 1.5 } }];
/** 各派行囊厚薄不同：靠凑齐一套才转得起来的（天工、知音、乘风）多带一点，开局就稳的（霜天）少带一点。more 是伤害，soft 是挨的弦伤 */
export const KIT: Record<SchoolId, { more: number; soft: number }> = { heavy: { more: 1.08, soft: 0.93 }, flow: { more: 1.03, soft: 0.97 }, volt: { more: 1.05, soft: 0.92 }, frost: { more: 0.95, soft: 1.28 }, crew: { more: 0.96, soft: 1.08 }, drift: { more: 1.14, soft: 0.81 }, rig: { more: 1.22, soft: 0.84 }, remix: { more: 1.1, soft: 0.96 } };
const NODE = (id: string) => id.slice(2);
export const kindOf = (id: string): BoonKind => ({ n: 'node', f: 'form', s: 'soul', r: 'relic', b: 'bond', m: 'mate', g: 'goods', c: 'curse' } as Record<string, BoonKind>)[id[0]!]!;
const formOf = (id: string) => { const [, node, f] = id.split(':'); return { node: node!, f: Number(f) as 3 | 4 }; };
export const levelOf = (deck: readonly Owned[], id: string) => deck.find((o) => o.id === id)?.lv ?? 0;
export const maxOf = (id: string): number => { switch (kindOf(id)) { case 'node': { const k = kindOfNode(NODE(id)); return k === 'active' ? 2 : k === 'heart' ? 1 : 2; } case 'form': return formOf(id).f; case 'soul': return 3; case 'bond': return 2; case 'mate': return 3; default: return 1; } };

/** 奇物合起来的局规 */
export function rulesOf(run: Pick<RunState, 'deck'>): Rules {
  const o: Rules = { ...RULES }; for (const d of run.deck) { const r = RELIC_MAP.get(d.id)?.rule; if (!r) continue; for (const k of Object.keys(r) as (keyof Rules)[]) o[k] = k === 'price' || k === 'coin' ? o[k] * r[k]! : o[k] + r[k]!; } return o;
}
const nodesOf = (deck: readonly Owned[]) => { const n: Record<string, number> = {}; for (const d of deck) if (d.id[0] === 'n') n[NODE(d.id)] = d.lv; return n; };
export const pointsOf = (deck: readonly Owned[]) => { const o: Partial<Record<SchoolId, number>> = {}; for (const [k, v] of Object.entries(nodesOf(deck))) { const s = k2s(k); o[s] = (o[s] ?? 0) + nodeCost(v); } return o; };
const k2s = (node: string): SchoolId => { const s = nodeDef(node)?.school; return (Array.isArray(s) ? s[0] : s) as SchoolId; };
export const activesIn = (deck: readonly Owned[]) => deck.filter((d) => d.id[0] === 'n' && kindOfNode(NODE(d.id)) === 'active').map((d) => NODE(d.id));
const has = (deck: readonly Owned[], k: 'heart' | 'ult') => deck.filter((d) => d.id[0] === 'n' && kindOfNode(NODE(d.id)) === k).map((d) => NODE(d.id));

/** 当前这手灵机编译成面板。影子战另给 thin（你的伤害倍率）与 soft（它的手劲倍率） */
export function compileRun(run: RunState, thin = 1, soft = 1): Loadout {
  const p = defaultPreset(), rule = rulesOf(run), rod = EXP_ROD_MAP.get(run.rod) ?? EXP_ROD_MAP.get('qingzhu')!, heat = heatOf(run.tier), extra: { def: Passive; lv: number }[] = [];
  p.name = t('Freestyle'); p.nodes = nodesOf(run.deck);
  if (rule.bookworm) for (const k in p.nodes) { const kind = kindOfNode(k); if (kind === 'passive') p.nodes[k] = Math.min(2, p.nodes[k]! + 1); else if (kind === 'active') p.nodes[k] = p.nodes[k]! >= 3 ? 2 : 1; }
  p.actives = [0, 1, 2, 3].map((i) => run.slots[i] ?? null); const h = has(run.deck, 'heart'); p.hearts = [h[0] ?? null, h[1] ?? null]; p.ult = has(run.deck, 'ult')[0] ?? null;
  const bond = run.deck.find((d) => d.id[0] === 'b'); p.bond = bond ? bond.id.slice(2) : null;
  const add = (id: string, name: string, mods: StatMods | undefined) => { if (mods) extra.push({ def: { id, name, desc: () => name, mods }, lv: 1 }); };
  const kit = KIT[run.school]; soft *= kit.soft; add('exp:pack', t('Tour Bag'), PACK[run.layer]); add('exp:kit', t('Tour Bag'), { power: { more: kit.more } }); add('exp:rod', rod.name, rod.mods); for (const [i, m] of heat.mods.entries()) add('exp:tier' + i, t('Encore|~difficulty'), m);
  const hp = heat.hp + run.hpAdd; if (hp) add('exp:hp', t('Along the Way'), { lineHp: { add: hp } }); if (heat.stam !== 1) add('exp:stam', t('Thick Skins'), { power: { more: 1 / heat.stam } }); if (thin !== 1) add('exp:thin', t('Cover Version'), { power: { more: thin } }); if (soft !== 1) extra.push({ def: { id: 'exp:soft', name: t('Cover Version'), desc: () => t('A copy pulls softer than the real one.'), hooks: { modHurt(_, d) { d.amount *= soft; } } }, lv: 1 });
  const purse: Purse = { coin: run.coin, empty: 4 - Math.min(4, run.slots.length), vow: run.store['r:fangsheng']?.vow ?? 0 };
  for (const d of run.deck) { const k = d.id[0]; if (k === 's') { const def = registry.souls.get(d.id.slice(2)); if (def) extra.push({ def, lv: Math.min(3, d.lv) }); } else if (k === 'r') { const r = RELIC_MAP.get(d.id); if (r && (r.mods || r.hooks)) extra.push({ def: relicPassive(r, purse), lv: 1 }); } else if (k === 'c') { const c = CURSE_MAP.get(d.id); if (c) extra.push({ def: cursePassive(c), lv: 1 }); } }
  const companions: CompanionInst[] = run.deck.filter((d) => d.id[0] === 'm').flatMap((d) => { const s = SPECIES_MAP.get(d.id.slice(2)); return s ? [{ uid: d.id, sp: s.id, clan: s.clan, tier: s.tier as Tier, lv: mateLv(run.layer, d.lv) }] : []; });
  const L = compileLoadout({ preset: p, level: 60, plus: {}, norm: { gear: GEAR[run.layer]!, level: 60 }, soulRank: () => 0, companions, extra });
  return { ...L, look: { ...L.look, rod: rod.look } };
}
export const mateLv = (layer: number, lv: number) => 2 + layer * 3 + lv * 3;

// ───── 看 ─────
const memo = new Map<string, string[]>();
/** 一张卡的路数。说明换了语言就认不出，所以总按英文源文认 */
function themesOf(id: string, lv: number): string[] { const k = id + '*' + lv; let a = memo.get(k); if (!a) memo.set(k, (a = kindOf(id) === 'relic' ? RELIC_THEMES.get(id) ?? [] : english(() => themesIn(textOf(id, lv).text)))); return a; }
/** 手上这副牌的路数 → 头一张这路的牌名 */
export function deckThemes(run: Pick<RunState, 'deck' | 'school'>): Map<string, string> {
  const m = new Map<string, string>(); for (const d of run.deck) for (const c of themesOf(d.id, d.lv)) if (!m.has(c)) m.set(c, textOf(d.id, d.lv).name); return m;
}
const TYPE = { active: t('Active|~skill type'), passive: t('Passive|~skill type'), heart: t('Core|~skill type'), ult: t('Drop|~skill type') } as const;
function textOf(id: string, lv: number): { name: string; text: string } {
  switch (kindOf(id)) {
    case 'node': { const d = nodeDef(NODE(id)); return { name: d?.name ?? id, text: d?.desc(lv) ?? '' }; }
    case 'form': { const f = formOf(id), d = registry.actives.get(f.node)!; return { name: `${d.name}: ${d.forms?.[f.f - 3] ?? ''}`, text: d.desc(f.f) }; }
    case 'soul': { const d = registry.souls.get(id.slice(2)); return { name: d?.name ?? id, text: d?.desc(lv) ?? '' }; }
    case 'bond': { const d = registry.bonds.get(id.slice(2)); return { name: d?.name ?? id, text: d?.desc(lv) ?? '' }; }
    case 'relic': { const r = RELIC_MAP.get(id)!; return { name: r.name, text: r.gain }; }
    case 'mate': { const s = SPECIES_MAP.get(id.slice(2))!, c = CLANS[s.clan]; return { name: s.name, text: plus(T`Joins the band and helps every 6s. ${c.act}.`, lv > 1 && t('Hits harder with each level.')) }; }
    case 'goods': { const g = GOODS[id]!; return { name: g.name, text: g.text }; }
    case 'curse': { const c = CURSE_MAP.get(id)!; return { name: c.name, text: c.text }; }
  }
}
/** 这张卡多稀罕 */
export function rarityOf(id: string, lv: number): 1 | 2 | 3 | 4 | 5 {
  switch (kindOf(id)) { case 'node': { const k = kindOfNode(NODE(id)); return k === 'heart' || k === 'ult' ? 4 : k === 'active' ? 2 : lv >= 2 ? 2 : 1; } case 'form': return 3; case 'soul': return (lv + 1 + (registry.souls.get(id.slice(2))?.tags?.includes('great') && lv < 3 ? 1 : 0)) as 2 | 3 | 4; case 'relic': return 5; case 'bond': return 4; case 'mate': return 2; default: return 1; }
}
export function viewCard(run: RunState, c: Card, blind = false): BoonView {
  const kind = kindOf(c.id), base = textOf(c.id, c.lv), own = kind === 'form' ? levelOf(run.deck, 'n:' + formOf(c.id).node) : levelOf(run.deck, c.id), node = kind === 'node' ? NODE(c.id) : kind === 'form' ? formOf(c.id).node : '', nk = node ? kindOfNode(node) : null;
  const school = node ? k2s(node) : undefined, sp = kind === 'soul' || kind === 'mate' ? (c.id.slice(2) as SpeciesId) : undefined, syn: string[] = [], from = own >= c.lv ? 0 : own;
  if (from && kind !== 'form') syn.push(t('Level up')); if (kind === 'form') syn.push(t('Changes a skill you have'));
  if (school && (school === run.school || school === run.side[2])) syn.push(t('Your style')); const sig = sp && kind === 'soul' ? registry.souls.get(sp)?.sig?.for : undefined; if (sig && sig === run.school) syn.push(t('Fits your style'));
  if (kind === 'relic' && RELIC_MAP.get(c.id)!.for?.includes(run.school)) syn.push(t('Fits your style')); if (kind === 'mate') syn.push(from ? t('Already in the band') : t('New Bandmate')); if (kind === 'bond') syn.push(t('You play both styles'));
  if (syn.length < 2) { const mine = deckThemes(run); for (const x of themesOf(c.id, c.lv)) { if (syn.length >= 2) break; const who = mine.get(x); if (who && who !== base.name && x !== 'break' && x !== 'tangle') syn.push(T`Goes with ${who}`); } }
  const act = nk === 'active' || nk === 'ult' ? registry.actives.get(node) : undefined, type = nk ? [TYPE[nk], act ? (act.perFight ? t('Limited uses') : T`${act.cost} Hype`) : c.lv > 1 && nk === 'passive' && T`Lv ${c.lv}`].filter(Boolean).join(' · ') : kind === 'soul' ? [T`Sample Lv ${c.lv}`, spName(sp!)].join(' · ') : kind === 'relic' ? t('Gold Record') : kind === 'bond' ? t('Mashup') : kind === 'mate' ? t('Bandmate') : kind === 'curse' ? t('Jinx') : t('Supplies');
  return { id: c.id, lv: c.lv, from, max: maxOf(c.id), name: base.name, type, desc: base.text, ...(from && kind !== 'relic' ? { was: textOf(kind === 'form' ? 'n:' + node : c.id, from).text } : {}), ...(kind === 'relic' && RELIC_MAP.get(c.id)!.cost ? { cost: RELIC_MAP.get(c.id)!.cost } : {}), rarity: rarityOf(c.id, c.lv), kind, ...(school ? { school } : {}), ...(sp ? { sp } : {}), ch: kind === 'relic' ? RELIC_MAP.get(c.id)!.ch : kind === 'goods' ? GOODS[c.id]!.ch : kind === 'curse' ? CURSE_MAP.get(c.id)!.ch : abbr(base.name), syn, ...(blind ? { blind: true } : {}) };
}

// ───── 抽 ─────
type Cat = 'own' | 'side' | 'soul' | 'relic' | 'up' | 'bond' | 'mate' | 'act';
interface Cand { c: Card; w: number; r: number; cat: Cat }
/** 彩头偏向：没写的按 1 算 */
const LEAN: Partial<Record<Gift, Partial<Record<Cat, number>>>> = {
  pu: { own: 2.4, act: 2, side: 1.6, up: 1, soul: 0.12, mate: 2 }, bian: { up: 5, act: 2, own: 0.5, side: 0.2, soul: 0.15 }, po: { soul: 5, own: 0.12, act: 0.12, side: 0.1, up: 0.4, mate: 0.3 }, qi: { relic: 6 },
};
/** 眼下够得着的全部灵机。同一张只会以一种等级出现在一份里 */
export function pool(run: RunState): Cand[] {
  const out: Cand[] = [], deck = run.deck, rule = rulesOf(run), acts = activesIn(deck), hearts = has(deck, 'heart').length, ults = has(deck, 'ult').length, both = run.side[2]; const put = (id: string, lv: number, w: number, cat: Cat) => { out.push({ c: { id, lv }, w, r: rarityOf(id, lv), cat }); };
  for (const [i, s] of [run.school, ...run.side].entries()) {
    const main = i === 0 || s === both, k = main ? 1 : 0.24, cat: Cat = main ? 'own' : 'side'; if (i === 3 && s === run.side[0]) continue;
    for (const n of nodeBoons(s)) {
      const id = 'n:' + n, lv = levelOf(deck, id), kind = kindOfNode(n);
      if (kind === 'active') { if (!lv) { if (!rule.noActive) put(id, 1, k * (acts.length >= 4 ? 0.25 : 1.4), main ? 'act' : 'side'); } else if (lv === 1) put(id, 2, 1.2, 'up'); }
      else if (kind === 'heart') { if (!lv && hearts < 2) put(id, 1, k * (hearts ? 0.4 : 1.6), cat); } else if (kind === 'ult') { if (!lv && !ults) put(id, 1, k * 1.1, cat); else if (lv === 1) put(id, 2, 1, 'up'); }
      else if (!lv) { put(id, 1, k, cat); put(id, 2, k * 0.8, cat); } else if (lv === 1) put(id, 2, 1.3, 'up');
    }
    for (const f of formBoons(s)) { const lv = levelOf(deck, 'n:' + formOf(f).node); if (lv && lv < 3) put(f, formOf(f).f, lv === 2 ? 1.5 : 0.9, 'up'); }
  }
  for (const s of run.souls) { const id = 's:' + s, lv = levelOf(deck, id), d = registry.souls.get(s); if (!d) continue; const k = d.sig?.for === run.school ? 1.7 : d.sig?.for === 'any' ? 0.9 : 0.5; if (!lv) { put(id, 1, k, 'soul'); put(id, 2, k, 'soul'); put(id, 3, k, 'soul'); } else if (lv < 3) put(id, lv + 1, 2, 'soul'); }
  for (const r of RELICS) if (!levelOf(deck, r.id) && !r.not?.includes(run.school) && (!r.token || run.extra.includes(r.id)) && !(r.rule?.noActive && acts.length >= 4) && !(r.take?.boons === 'heart' && hearts >= 2)) put(r.id, 1, r.for?.includes(run.school) ? 2 : 1, 'relic');
  const pts = pointsOf(deck); if (!deck.some((d) => d.id[0] === 'b')) { const s = (Object.keys(pts) as SchoolId[]).filter((x) => pts[x]! >= 8); if (s.length >= 2) put('b:' + bondId(s[0]!, s[1]!), pts[s[0]!]! >= 16 && pts[s[1]!]! >= 16 ? 2 : 1, 4, 'bond'); }
  if (run.school === 'crew' || both === 'crew') { const m = deck.filter((d) => d.id[0] === 'm'); for (const s of MATES) { const id = 'm:' + s, lv = levelOf(deck, id); if (!lv && m.length < 3) put(id, 1, 1, 'mate'); else if (lv && lv < 3) put(id, lv + 1, 1.2, 'mate'); } }
  return out;
}
const ODDS = [0, 0.32, 0.42, 0.17, 0.075, 0.015];
/** 抽一份。rar 为稀有度加成；保底至少一张与本派或手上的灵机相应 */
export function rollCards(run: RunState, rng: Rng, n: number, rar: number, gift?: Gift, opt: { relics?: number; skip?: string[] } = {}): Card[] {
  const all = pool(run).filter((x) => !opt.skip?.includes(x.c.id)), out: Card[] = [], lean = gift ? LEAN[gift] : undefined, taken = new Set<string>(), key = (id: string) => (id[0] === 'f' ? 'n:' + formOf(id).node : id);
  const draw = (ok: (x: Cand) => boolean, force?: number) => {
    const list = all.filter((x) => !taken.has(key(x.c.id)) && ok(x)); if (!list.length) return false; const w = [0, 1, 2, 3, 4, 5].map((r) => (list.some((x) => x.r === r) ? ODDS[r]! * Math.pow(1 + 0.9 * Math.max(-0.6, rar), r - 1.5) * (r === 5 && gift === 'qi' ? 4 : 1) : 0));
    const r = force ?? rng.weighted([1, 2, 3, 4, 5], (q) => w[q]!)!, q = rng.weighted(list.filter((x) => x.r === r), (x) => x.w * (lean?.[x.cat] ?? 1)) ?? rng.weighted(list, (x) => x.w * (lean?.[x.cat] ?? 1)); if (!q) return false; out.push(q.c); taken.add(key(q.c.id)); return true;
  };
  for (let i = 0; i < n; i++) if (!(i < (opt.relics ?? 0) && draw((x) => x.cat === 'relic', 5)) && !draw((x) => (opt.relics ? true : x.cat !== 'relic' || !out.some((o) => o.id[0] === 'r')))) break;
  if (n > 1 && out.length === n && !out.some((c) => viewCard(run, c).syn.length)) { const was = out.pop()!; taken.delete(key(was.id)); if (!draw((x) => viewCard(run, x.c).syn.length > 0)) out.push(was); }
  for (const g of rng.shuffle(Object.keys(GOODS))) if (out.length < n) out.push({ id: g, lv: 1 });
  return rng.shuffle(out);
}

// ───── 拿 ─────
/** 把一张收进手里，返回收到的名字。会连带的（Sign Here、Two Hats）一并结清 */
export function take(run: RunState, c: Card, rng: Rng): string[] {
  const got: string[] = [], kind = kindOf(c.id), rule = rulesOf(run);
  if (kind === 'goods') { const g = GOODS[c.id]!; run.coin += g.coin ?? 0; run.hpAdd += g.hpAdd ?? 0; run.hp += g.hp ?? 0; return [g.name]; }
  const id = kind === 'form' ? 'n:' + formOf(c.id).node : c.id; let lv = c.lv; if (rule.dup && kind !== 'form' && kind !== 'curse') lv = Math.min(maxOf(id), lv + 1);
  const o = run.deck.find((d) => d.id === id); if (o) o.lv = Math.max(o.lv, lv); else run.deck.push({ id, lv }); got.push(textOf(c.id, lv).name);
  const node = kind === 'node' ? NODE(id) : ''; if (node && kindOfNode(node) === 'active' && !run.slots.includes(node) && run.slots.length < 4) run.slots.push(node);
  const t = kind === 'relic' ? RELIC_MAP.get(c.id)!.take : undefined; if (t?.hp) run.hpAdd += t.hp;
  if (t?.boons === 'two') for (let i = 0; i < 2; i++) { const q = rng.weighted(pool(run).filter((x) => x.r >= 3 && x.r < 5), (x) => x.w); if (q) got.push(...take(run, q.c, rng)); }
  if (t?.boons === 'heart') { const s = run.side.find((x) => x !== run.school && !has(run.deck, 'heart').some((h) => k2s(h) === x)) ?? run.side[0]!, h = nodeBoons(s).find((n) => kindOfNode(n) === 'heart')!; if (!levelOf(run.deck, 'n:' + h)) got.push(...take(run, { id: 'n:' + h, lv: 1 }, rng)); }
  return got;
}
/** 能再精进一级的那些；修整处用 */
export const honeable = (run: RunState) => run.deck.filter((d) => kindOf(d.id) !== 'relic' && kindOf(d.id) !== 'curse' && d.lv < maxOf(d.id)).map((d): Card => ({ id: d.id, lv: d.lv + 1 }));
export function drop(run: RunState, id: string) { run.deck = run.deck.filter((d) => d.id !== id); if (id[0] === 'n') { const n = NODE(id); run.slots = run.slots.filter((x) => x !== n); for (const a of activesIn(run.deck)) if (!run.slots.includes(a) && run.slots.length < 4) run.slots.push(a); } }
