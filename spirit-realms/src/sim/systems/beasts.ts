/** 灵兽个体：生成、入囊、成长、饱食心情、灵伤、照料命令；灵阵装配见 ai/loadout，结契见 ai/capture */
import type { BeastInst, ItemDef, LoadoutSlot, Talents } from '../../shared/types';
import { ACTIVE_SLOTS, RUNE_LINKS, RUNE_SLOTS } from '../../shared/types';
import { TRAITS, getItem, getSpecies, getTrait } from '../../shared/data';
import { MAX_BEASTS, MAX_LV } from '../../shared/constants';
import { masteryRank, xpToNext } from '../../shared/formulas';
import { Rng, clamp } from '../../shared/math';
import type { BeastEnt, PlayerEnt } from '../ents';
import { onItemUse } from '../registry';
import { gameOf, svc } from '../services';
import type { World, System } from '../world';
import { commit, instOfUid, label, pull, registerLoadout, restore, sanitize, slotUnlocked, stationed } from './ai/loadout';
import { companionsOf, party, recallAll, refreshCompanions, syncCompanion, tickParty } from './ai/companion';
import { happy, pickFeed, tickThrows } from './ai/capture';
import { d2, playerOf } from './ai/common';

const rng = new Rng((Math.random() * 4294967296) >>> 0); let seq = 0;
const newUid = () => `b${Date.now().toString(36)}${(seq = (seq + 1) % 46656).toString(36)}${Math.floor(rng.next() * 46656).toString(36)}`;
/** 特性池：异变(mut_*)只由秘境捕获获得 */
const isMut = (id: string) => id.startsWith('mut');
export function rollTraits(n?: number): string[] {
  const pool = TRAITS.filter(t => !isMut(t.id)), out: string[] = [], r = rng.next(), k = Math.min(pool.length, n ?? (r < 0.1 ? 3 : r < 0.4 ? 2 : 1));
  while (out.length < k) { const t = rng.weighted(pool, t => [0, 12, 7, 3.5, 1.4, 0.5][t.rarity]); if (!out.includes(t.id)) out.push(t.id); } return out;
}
const talent = (min: number) => Math.round(clamp(min + (rng.next() + rng.next()) / 2 * (105 - min), 0, 100));
export function newInst(sp: string, lv: number, o: Partial<BeastInst> = {}): BeastInst {
  const shiny = o.shiny ?? rng.chance(1 / 200), m = shiny ? 45 : 5, tal: Talents = { hp: talent(m), atk: talent(m), def: talent(m), spi: talent(m) };
  return { uid: newUid(), sp, xp: 0, sex: rng.chance(0.5) ? 1 : 0, tal, traits: rollTraits(), bond: 0, mastery: 0, hunger: 80, mood: 70, hp: 1, gen: 0, at: 'box', ...o, lv: clamp(Math.round(o.lv ?? lv) || 1, 1, MAX_LV), shiny };
}

const worldOf = (p: PlayerEnt): World | undefined => { try { return gameOf(p).worldOf(p); } catch { return undefined; } };
/** 首次目击：登记图鉴 */
export function seen(p: PlayerEnt, _w: World, sp: string) { const c = p.save.codex[sp]; if (c?.seen) return; p.save.codex[sp] = { seen: true, caught: c?.caught ?? 0, forms: c?.forms ?? [] }; gameOf(p).dirty(p, 'codex'); gameOf(p).bus.emit('see', { p, sp }); }

function giveBeast(p: PlayerEnt, inst: BeastInst, how: 'capture' | 'befriend' | 'breed' | 'reward') {
  const g = gameOf(p), d = getSpecies(inst.sp), w = worldOf(p); if (!d || p.save.beasts.some(b => b.uid === inst.uid)) return;
  if (p.realm) { // 秘境：先装入灵囊，撤离成功才真正入囊
    if (!p.realm.beasts.includes(inst)) p.realm.beasts.push(inst); if (w) seen(p, w, inst.sp); g.dirty(p, 'realm'); svc.toast(p, `${inst.mut ? `【${getTrait(inst.mut)?.name ?? '异变'}】` : ''}${d.name} 已收入灵囊，带出秘境方可结契`, 'good'); return;
  }
  if (p.save.beasts.length >= MAX_BEASTS) { svc.toast(p, `灵兽囊已满，${d.name} 依依不舍地离开了`, 'bad'); return; }
  inst.at = 'box'; p.save.beasts.push(inst); const c = p.save.codex[inst.sp] ??= { seen: true, caught: 0, forms: [] }, first = !c.caught; c.seen = true; c.caught++;
  if (first) { svc.addInsight(p, 2 + d.rarity * 2); g.send(p, { m: 'discover', kind: 'species', id: d.id, name: d.name, desc: d.desc }); }
  svc.toast(p, `${how === 'befriend' ? '结缘成功' : how === 'breed' ? '新生命诞生' : how === 'reward' ? '获得灵兽' : '结契成功'}：${inst.shiny ? '✦异色 ' : ''}${d.name} Lv.${inst.lv}`, inst.shiny || d.rarity >= 4 ? 'epic' : 'good');
  g.dirty(p, 'beasts', 'codex'); if (w) g.bus.emit('capture', { p, inst, how, w });
}

// ───── 成长 ─────
/** 灵兽列表体积较大，经验/饱食等琐碎变化合并到每 3 秒发送一次 */
const stale = new WeakSet<PlayerEnt>(); const soon = (p: PlayerEnt) => stale.add(p);
/** 返回是否升级；later=由调用方统一重编灵阵 */
export function addBeastXp(p: PlayerEnt, i: BeastInst, xp: number, later = false): boolean {
  const cap = Math.min(MAX_LV, p.save.lv + 3); if (!(xp > 0) || !Number.isFinite(xp)) return false; if (i.lv >= cap) { i.xp = Math.min(i.xp, need(i.lv)); return false; }
  i.xp += Math.round(xp); let up = false; while (i.lv < cap && i.xp >= need(i.lv)) { i.xp -= need(i.lv); i.lv++; up = true; } if (i.lv >= cap) i.xp = Math.min(i.xp, need(i.lv) - 1);
  soon(p); if (!up) return false; const w = worldOf(p), e = companionsOf(p).find(c => c.inst === i); gameOf(p).dirty(p, 'beasts');
  if (!later && Object.values(p.save.presets[p.save.preset] ?? {}).includes(i.uid)) svc.recompile(p); if (e) { syncCompanion(p, e); w?.touch(e); w?.fx({ f: 'level', id: e.id, lv: i.lv }, e.x, e.z); } return true;
}
const need = (lv: number) => Math.round(xpToNext(lv) * 0.65);
const SHARE = (s: LoadoutSlot) => s === 'f1' || s === 'f2' ? 0.8 : s === 'core' ? 0.45 : s[0] === 'r' && s !== 'relic' ? 0.45 : 0.6;
/** 战斗经验分给当前灵阵全员；同阵灵兽常在同一击中一起升级，灵阵只重编一次 */
export function shareXp(p: PlayerEnt, xp: number) { const lo = p.save.presets[p.save.preset] ?? {}; let up = false; for (const s in lo) { const i = instOfUid(p, lo[s as LoadoutSlot]); if (i && addBeastXp(p, i, xp * SHARE(s as LoadoutSlot), true)) up = true; } if (up) svc.recompile(p); }
export function addMastery(p: PlayerEnt, i: BeastInst, n: number) {
  if (!(n > 0) || !Number.isFinite(n) || i.mastery >= 9999) return; const r = masteryRank(i.mastery); i.mastery = Math.min(9999, i.mastery + n); soon(p); const q = masteryRank(i.mastery); if (q === r) return;
  svc.recompile(p); svc.toast(p, `${label(i)} 幻化熟练提升至 ${q} 阶，形态技能觉醒！`, 'epic'); const w = worldOf(p), s = LOAD(p, i.uid); if (w && s) w.fx({ f: 'morph', src: p.id, slot: s, sp: i.sp }, p.x, p.z);
}
const LOAD = (p: PlayerEnt, uid: string) => Object.entries(p.save.presets[p.save.preset] ?? {}).find(([, v]) => v === uid)?.[0] as LoadoutSlot | undefined;

// ───── 照料 ─────
const petAt = new Map<string, number>();
export function petBeast(p: PlayerEnt, i: BeastInst, e?: BeastEnt) {
  const g = gameOf(p), t = g.save.played, w = worldOf(p); if (t - (petAt.get(i.uid) ?? -99) < 60 && t >= (petAt.get(i.uid) ?? 0)) { if (e && w) happy(w, e); return; }
  petAt.set(i.uid, t); if (petAt.size > 4000) petAt.clear(); i.mood = clamp(i.mood + 10, 0, 100); i.bond = clamp(i.bond + 2, 0, 100); if (e && w) happy(w, e); g.dirty(p, 'beasts'); svc.toast(p, `${label(i)} 舒服地眯起了眼（亲密 ${Math.round(i.bond)}）`, 'good');
}
function feedBeast(p: PlayerEnt, i: BeastInst, arg?: string) {
  const d = getSpecies(i.sp)!, f = pickFeed(p, d, arg); if (!f) { svc.toast(p, arg ? `${label(i)} 嗅了嗅，把头扭开了` : `背包里没有${label(i)}爱吃的东西`, 'bad'); return; }
  if (i.hunger >= 98 && !f.like) { svc.toast(p, `${label(i)} 已经吃得很饱了`, 'info'); return; } if (!svc.take(p, f.item.id, 1)) return;
  i.hunger = clamp(i.hunger + (f.item.feed?.value ?? (f.item.food ? f.item.food.hunger : 20)), 0, 100); i.mood = clamp(i.mood + (f.like ? 16 : 5), 0, 100); i.bond = clamp(i.bond + (f.like ? 3 : 1), 0, 100); i.hp = Math.min(1, i.hp + 0.15);
  const e = companionsOf(p).find(c => c.inst === i), w = worldOf(p); if (e && w) { e.hp = Math.min(e.stats.maxHp, e.hp + e.stats.maxHp * 0.15); happy(w, e); } gameOf(p).dirty(p, 'beasts');
}
function healBeast(p: PlayerEnt, i: BeastInst): boolean { if (!(i.wound! > 0) && i.hp >= 1) return false; const wounded = i.wound! > 0; delete i.wound; i.hp = 1; const e = companionsOf(p).find(c => c.inst === i); if (e) e.hp = e.stats.maxHp; party(p).down.delete(i.uid); if (wounded) back(p, [i]); else svc.refreshCompanions(p); gameOf(p).dirty(p, 'beasts'); svc.toast(p, `${label(i)} 已痊愈`, 'good'); return true; }
/** 痊愈/召回后归位 */
function back(p: PlayerEnt, l: BeastInst[]) { const lo = p.save.presets[p.save.preset] ??= {}, before = { ...lo }; let any = false; for (const i of l) any = restore(p, i) || any; if (any) commit(p, worldOf(p), before, false); }
/** 出售/治疗等其它系统亦可用：选出最需要治疗的灵兽 */
const neediest = (p: PlayerEnt) => { const lo = new Set(p.save.presets.flatMap(l => Object.values(l ?? {}))); return p.save.beasts.filter(b => b.wound! > 0).sort((a, b) => (b.back?.length ? 1 : 0) - (a.back?.length ? 1 : 0) || (lo.has(b.uid) ? 1 : 0) - (lo.has(a.uid) ? 1 : 0) || b.lv - a.lv)[0]; };

onItemUse('heal', (_w: World, p: PlayerEnt) => { const i = neediest(p); if (!i) { svc.toast(p, '没有受灵伤的灵兽', 'info'); return false; } return healBeast(p, i); });
onItemUse('seal', (_w: World, p: PlayerEnt, item: ItemDef) => { gameOf(p).send(p, { m: 'open', ui: 'seal', data: { item: item.id } }); svc.toast(p, '选择一只灵兽，为它刻入灵纹', 'info'); return false; });

Object.assign(svc, { newInst, giveBeast, addBeastXp, addMastery, refreshCompanions, slotUnlocked });

const acc = new WeakMap<PlayerEnt, number>();
/** 每秒：饱食心情、灵伤、自愈、随行重生、阵位归位 */
function upkeep(p: PlayerEnt, sec: number) {
  const g = gameOf(p), lo = p.save.presets[p.save.preset] ?? {}, on = new Set(Object.values(lo)), healed: BeastInst[] = []; let ch = false, pulled = false; const before = { ...lo };
  for (const i of p.save.beasts) {
    if (i.wound! > 0) { i.wound! -= sec; if (on.has(i.uid) || !i.back) pulled = pull(p, i, true) || pulled; if (i.wound! <= 0) { delete i.wound; i.hp = Math.max(i.hp, 0.5); healed.push(i); svc.toast(p, `${label(i)} 的灵伤已自行愈合`, 'good'); } ch = true; continue; }
    if (stationed(i)) { if (on.has(i.uid)) pulled = pull(p, i, true) || pulled; continue; }   // 驻守灵兽的饱食心情由设施/牧场系统管理
    if (i.back?.length) healed.push(i);
    if (on.has(i.uid)) { i.hunger = Math.max(0, i.hunger - sec / 36); i.mood = clamp(i.mood + (i.hunger < 20 ? -sec / 15 : i.mood < 60 ? sec / 60 : 0), 0, 100); if (i.mood > 50 && i.hunger > 20) i.bond = Math.min(100, i.bond + sec / 240); }
    else { i.hunger += clamp(65 - i.hunger, -sec / 90, sec / 60); i.mood += clamp(65 - i.mood, -sec / 120, sec / 60); }
    if (i.hp < 1 && !companionsOf(p).some(c => c.inst === i)) i.hp = Math.min(1, i.hp + sec * 0.004);
  }
  if (pulled) { svc.toast(p, '受灵伤或驻守的灵兽已暂离灵阵', 'info'); commit(p, worldOf(p), before, false); } if (healed.length) back(p, healed); tickParty(p, sec); if (ch) soon(p);
}

export const beastsSystem: System = {
  id: 'beasts',
  register(g) {
    registerLoadout(g);
    g.on('beast', (p, c) => {
      const i = instOfUid(p, c.uid); if (!i) return; const d = getSpecies(i.sp); if (!d) return; const arg = typeof c.arg === 'string' ? c.arg : undefined;
      switch (c.op) {
        case 'rename': { const n = [...(arg ?? '').replace(/[\p{C}<>]/gu, '').trim()].slice(0, 10).join(''); i.nick = n || undefined; const e = companionsOf(p).find(x => x.inst === i); if (e) { e.name = label(i); worldOf(p)?.touch(e); } break; }
        case 'release': {
          if (stationed(i)) { svc.toast(p, '它正在驻守，先将它召回', 'bad'); return; } if (p.realm) return; if (p.save.beasts.length <= 1) { svc.toast(p, '至少要留下一位伙伴', 'bad'); return; }
          const before = { ...(p.save.presets[p.save.preset] ?? {}) }, was = pull(p, i, false); p.save.beasts.splice(p.save.beasts.indexOf(i), 1); if (was) commit(p, worldOf(p), before, false);
          svc.addJade(p, 4 * d.rarity + i.lv * 2); for (const q of d.drops.slice(0, 2)) if (getItem(q.item)) svc.giveOrDrop(p, q.item, q.n[1]); svc.toast(p, `${label(i)} 回头望了你一眼，奔回了山野`, 'info'); break;
        }
        case 'feed': feedBeast(p, i, arg); return;
        case 'pet': petBeast(p, i, companionsOf(p).find(x => x.inst === i)); return;
        case 'seal': {
          const it = arg ? getItem(arg) : undefined, sp = it?.seal?.species; if (!sp || !getSpecies(sp)) return; if (sp === i.sp) { svc.toast(p, '这正是它自己的灵纹，刻入无益', 'bad'); return; } if (i.rune2 === sp) { svc.toast(p, '它已刻有同样的灵纹', 'info'); return; }
          if (p.realm) { svc.toast(p, '秘境中灵气紊乱，无法刻印', 'bad'); return; } if (!svc.take(p, arg!, 1)) return; i.rune2 = sp; if (Object.values(p.save.presets[p.save.preset] ?? {}).includes(i.uid)) svc.recompile(p); svc.toast(p, `${label(i)} 刻入第二灵纹「${getSpecies(sp)!.rune.name}」`, 'epic'); break;
        }
        case 'heal': { if (!(i.wound! > 0)) { svc.toast(p, '它没有灵伤', 'info'); return; } const it = arg ?? 'salve'; if (getItem(it)?.use !== 'heal' || !svc.take(p, it, 1)) { svc.toast(p, '需要灵愈膏', 'bad'); return; } healBeast(p, i); return; }
        default: return;
      }
      g.dirty(p, 'beasts');
    });
    g.on('command', (p, c, w) => {
      if (!['follow', 'attack', 'gather', 'stay'].includes(c.mode)) return; p.cmdMode = c.mode; const t = w.unit(c.target); p.cmdTarget = c.mode === 'attack' && t && t !== p && t.hp > 0 && d2(t, p) < 40 && svc.hostile(p, t) ? t.id : undefined;
      for (const e of companionsOf(p)) { e.ai.retarget = 0; e.ai.job = undefined; e.ai.staying = false; e.ai.workAt = 0; } svc.toast(p, { follow: '随行：跟随', attack: p.cmdTarget !== undefined ? '随行：集火目标！' : '随行：主动进攻', gather: '随行：四下采集', stay: '随行：原地驻留' }[c.mode], 'info');
    });
    const b = g.bus;
    b.on('join', ({ p }) => { sanitize(p); svc.recompile(p); svc.refreshCompanions(p); });
    b.on('enterWorld', ({ p }) => svc.refreshCompanions(p)); b.on('leaveWorld', ({ p, w }) => recallAll(p, w)); b.on('level', ({ p }) => svc.refreshCompanions(p)); b.on('tech', () => { for (const p of g.players.values()) { g.dirty(p, 'loadout'); svc.refreshCompanions(p); } });
    // 熟练度：施放者 +3，相邻纹位 +1；变身四主位各 +4；合体技全员 +1
    b.on('cast', ({ p, key }) => {
      const lo = p.save.presets[p.save.preset] ?? {}, m = (s: LoadoutSlot, n: number) => { const i = instOfUid(p, lo[s]); if (i) svc.addMastery(p, i, n); };
      if (key === 'ult') for (const s of ACTIVE_SLOTS) m(s, 4); else if (key === 'combo') { for (const s in lo) m(s as LoadoutSlot, 1); } else if (key === 'basic') return; else { m(key, 3); for (const r of RUNE_SLOTS) if (RUNE_LINKS[r].includes(key)) m(r, 1); }
    });
    b.on('kill', ({ w, killer }) => { const p = playerOf(w, killer); if (p) for (const i of p.save.beasts) if (i.mood < 90 && LOAD(p, i.uid)) i.mood = Math.min(90, i.mood + 0.5); });
  },
  tick(w, dt) {
    tickThrows(w);
    for (const p of w.players.values()) { const t = (acc.get(p) ?? 0) + dt; if (t < 1) { acc.set(p, t); continue; } acc.set(p, t - 1); upkeep(p, 1); if (stale.has(p) && Math.floor(w.time) % 3 === 0) { stale.delete(p); gameOf(p).dirty(p, 'beasts'); } }
  },
};
