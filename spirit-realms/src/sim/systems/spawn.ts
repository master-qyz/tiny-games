/** 刷新导演：围绕玩家维持野生灵兽密度、群落与精英；界主降临与重生；秘境按阶位强化并带异变 */
import type { SpeciesDef, WorldDef } from '../../shared/types';
import { TRAITS, getSpecies } from '../../shared/data';
import { wildStats } from '../../shared/formulas';
import { TAU, clamp, lerp } from '../../shared/math';
import type { BeastEnt, PlayerEnt } from '../ents';
import { svc } from '../services';
import type { World, System } from '../world';
import { brain, caps, cloneStats, newBrain, seasoned, threat, traitStats, unitStats, type Caps } from './ai/common';
import { solidAt } from './ai/nav';
import { isNight } from './ai/wild';

export const SPAWN = { near: 45, far: 85, density: 16, cap: 60, perPlayer: 15, elite: 0.05, shiny: 1 / 200, despawn: 115, safe: 25 };
interface State { next: number; bossAt: number; boss?: number; fill: Set<number>; exclusive?: number }
const st = (w: World): State => (w.state.spawn ??= { next: 0, bossAt: 0, fill: new Set() });

/** 界主体魄随等级增厚：反应与共鸣让满编灵阵的输出远超面板成长，需以此保证每位界主都打得有来有回（无失误约一分半） */
const bossHp = (lv: number) => 1.15 * (2 + Math.max(0, lv - 14) * 0.078);
/** 个别调整：首位界主迎战的多是六七只初成的灵兽；沧溟鲲常在水上，近身机会少 */
const BOSS_HP: Record<string, number> = { verdantstag: 0.72, leviakun: 0.5 };
/** 落在岛外的（牧场、界主召援绕圈撒点时）往自己的地盘退，退到踩得着地为止 */
function inland(w: World, x: number, z: number, h: { x: number; z: number }): [number, number] {
  const off = (a: number, b: number) => w.isVoid(a, b) && w.ground(a, b) <= w.terrain.void!, d = Math.hypot(h.x - x, h.z - z); if (!off(x, z)) return [x, z];
  for (let q = 1; q < d; q++) { const a = x + (h.x - x) * q / d, b = z + (h.z - z) * q / d; if (!off(a, b)) { const k = Math.min(1, (q + 1) / d); return [x + (h.x - x) * k, z + (h.z - z) * k]; } } return [h.x, h.z];
}
function spawnBeast(w: World, sp: string, lv: number, x: number, z: number, o: Parameters<typeof svc.spawnBeast>[5] = {}): BeastEnt {
  const d = getSpecies(sp); if (!d) throw new Error('未知灵兽 ' + sp); const mode = o.mode ?? 'wild', wild = mode === 'wild' || mode === 'boss' || (mode === 'summon' && o.owner === undefined); lv = clamp(Math.round(lv) || 1, 1, 70); [x, z] = inland(w, x, z, o.home && !w.isVoid(o.home.x, o.home.z) ? o.home : { x: 0, z: 0 });
  const n = wild && mode !== 'boss' ? 1 + 0.4 * Math.max(0, w.units.size ? [...w.players.values()].filter(p => Math.hypot(p.x - x, p.z - z) < 90).length - 1 : 0) : 1;
  const s = wildStats(lv, d, n, w.game.save.rules.difficulty), tier = w.tier > 0 && wild ? w.tier - 1 : 0, T = wild ? threat(lv) : { hp: 1, atk: 1 }, S = mode === 'wild' ? seasoned(lv) : { hp: 1, atk: 1 }, hpK = T.hp * S.hp * (wild && !w.tier ? softHp(lv) : 1) * (o.elite ? 2.55 : 1) * (o.mut ? 1.25 : 1) * (1 + tier * 0.15) * (mode === 'boss' ? d.boss ? bossHp(lv) * (BOSS_HP[sp] ?? 1) : 4 + 3.2 * bossHp(lv) : 1) * (mode === 'summon' ? 0.6 : 1) * (o.mul ?? 1), atkK = T.atk * S.atk * (wild && !w.tier ? softAtk(lv) : 1) * (o.elite ? 1.35 : 1) * (o.mut ? 1.1 : 1) * (1 + tier * 0.08) * (mode === 'boss' && !d.boss ? 1.3 : 1);
  const base = unitStats({ hp: s.hp * hpK, atk: s.atk * atkK, def: s.def, spi: s.spi }, wild ? traitStats({}, undefined, o.mut) : {}), scale = o.scale ?? (o.elite ? 1.3 : mode === 'boss' && !d.boss ? 1.7 : 1), size = d.body.size * scale;
  const e = w.add<BeastEnt>({
    kind: 'beast', sp, inst: o.inst, owner: o.owner, mode, shiny: o.shiny ?? o.inst?.shiny ?? (mode === 'wild' && w.rng.chance(SPAWN.shiny)), mut: o.mut, scale, phase: 1, home: o.home ?? { x, z, r: mode === 'boss' ? 26 : 14 }, ai: newBrain(w), atkMul: 1, tame: 0,
    x, y: w.ground(x, z), z, rot: w.rng.range(-Math.PI, Math.PI), radius: clamp(size * 0.42 * (d.body.prop?.plump ?? 1), 0.3, 3), height: Math.max(0.5, size), name: o.inst?.nick || (o.elite ? '精英·' : '') + d.name, lv, faction: o.faction ?? (wild ? 'wild' : 'player'), team: o.team ?? (wild ? 'W' : 'P'),
    hp: base.maxHp, base, stats: cloneStats(base), shield: 0, element: d.element, element2: d.element2, gauges: {}, statuses: [], buffs: [], anim: 'idle', animLock: 0, vx: 0, vy: 0, vz: 0, cds: {}, lastHurt: -99, lastCombat: -99, dmgBy: {},
  });
  const b = brain(e), c = caps(e), t = w.terrain; if (o.elite) b.elite = true; if (mode === 'boss') { b.mul = hpK; b.mulA = atkK; }
  if (t.water !== null && e.y < t.water) e.y = c.fly ? t.water : Math.max(e.y, t.water - e.height * 0.55); b.fy = e.y; e.y += c.hover; svc.refreshStats(e); return e;
}
Object.assign(svc, { spawnBeast });

// ───── 地点评估 ─────
const lite = new Map<string, Caps>(); const capsOf = (d: SpeciesDef) => { let c = lite.get(d.id); if (!c) lite.set(d.id, c = caps({ kind: 'beast', sp: d.id } as BeastEnt)); return c; };
interface Site { x: number; z: number; wet: boolean; shore: boolean; forest: boolean; high: boolean; safe: boolean }
function site(w: World, x: number, z: number): Site | undefined {
  const t = w.terrain, half = t.half - 8; if (Math.abs(x) > half || Math.abs(z) > half || w.isVoid(x, z)) return; const h = t.height(x, z), wet = w.isWater(x, z), bio = t.biome(x, z);
  if (bio === 'lava' || (!wet && (t.slope(x, z) > 0.65 || solidAt(w, x, z, h, 0.7, 2)))) return;
  let shore = wet; if (!shore && t.water !== null) for (let i = 0; i < 6 && !shore; i++) shore = w.isWater(x + Math.sin(i * TAU / 6) * 8, z + Math.cos(i * TAU / 6) * 8);
  let trees = 0, hut = false, base = false; w.each(x, z, SPAWN.safe, (e, d) => { if (e.kind === 'node') { if (e.def.kind === 'tree' && d < 14 && e.hp > 0) trees++; } else if (e.kind === 'bld') { base = true; if (d < 14) hut = true; } }); if (hut) return;
  const safe = base || t.pois.some(p => (p.kind === 'spawn' || p.kind === 'gate' || p.kind === 'npc' || p.kind === 'way') && Math.hypot(p.x - x, p.z - z) < p.r + SPAWN.safe);
  return { x, z, wet, shore, forest: bio === 'forest' || bio === 'swamp' || trees >= 2, high: h > w.def.terrain.amp * 0.45, safe };
}
type SpawnRow = WorldDef['spawns'][number];
/** 初见保护：低等级地带不刷好斗的灵兽与精英；野兽下手较轻、体魄较弱，随等级渐至足额（攻击 Lv13、生命 Lv8）。首次结契前玩家只有一双拳头 */
const GENTLE = 4, /* 三级以下再收一档：头一回结契多半站着对打，不该被一级小兽放倒 */ softAtk = (lv: number) => Math.min(1, 0.5 + (lv - 1) / 24, 0.34 + (lv - 1) * 0.095), softHp = (lv: number) => Math.min(1, 0.72 + (lv - 1) / 25);
function choose(w: World, s: Site, lv: number): SpeciesDef | undefined {
  const night = isNight(w), l: { d: SpeciesDef; w: number }[] = [];
  for (const r of w.def.spawns as SpawnRow[]) {
    const d = getSpecies(r.sp); if (!d || d.boss || !(r.w > 0) || (r.time && !w.tier && (r.time === 'night') !== night)) continue; const c = capsOf(d); if (s.wet && !c.aqua && !c.fly) continue;
    let k = r.w; if (r.near === 'water') { if (!s.shore && w.terrain.water !== null) continue; k *= 2; } else if (s.wet && !c.fly) k *= 0.3; if (r.near === 'forest') k *= s.forest ? 1.5 : 0.15; if (r.near === 'high') k *= s.high ? 1.5 : 0.2;
    if (d.active !== 'any' && (d.active === 'night') !== night) k *= 0.4; if ((s.safe || (!w.tier && lv < GENTLE)) && (d.temper === 'aggressive' || d.temper === 'territorial')) continue; l.push({ d, w: k });
  }
  return l.length ? w.rng.weighted(l, q => q.w).d : undefined;
}
/** 等级：主世界随离出生点距离递增（按旧图的尺度，出了旧图便是满级地带）；秘境由阶位决定 */
export function levelAt(w: World, x: number, z: number): number {
  const [a, b] = w.def.lv; if (w.tier) return Math.max(1, Math.round(lerp(a, b, (w.tier - 1) / 4)) + w.rng.int(-2, 1));
  const o = w.terrain.pois.find(p => p.kind === 'spawn') ?? { x: 0, z: 0 }; return clamp(Math.round(lerp(a, b, clamp((Math.hypot(x - o.x, z - o.z) - 25) / ((w.terrain.core ?? w.terrain).half * 1.05), 0, 1)) + w.rng.range(-0.8, 0.8)), a, b);
}
const muts = () => TRAITS.filter(t => t.id.startsWith('mut'));
export function rollMut(w: World): string | undefined { const l = muts(); return l.length ? w.rng.weighted(l, t => 6 - t.rarity).id : undefined; }
/** 在环带内尝试刷一群；返回数量 */
function group(w: World, p: PlayerEnt, r0: number, r1: number, room: number): number {
  for (let i = 0; i < 7; i++) {
    const a = w.rng.next() * TAU, r = w.rng.range(r0, r1), x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r; let close = false; for (const q of w.players.values()) if (Math.hypot(q.x - x, q.z - z) < Math.min(r0, 34)) close = true; if (close) continue;
    const s = site(w, x, z); if (!s) continue; const lv = levelAt(w, x, z), d = choose(w, s, lv); if (!d) continue;
    const n = Math.min(room, d.rarity <= 2 ? w.rng.weighted([1, 2, 3], v => [0, 5, 3, 2][v]) : 1), elite = d.rarity <= 3 && (w.tier > 0 || lv >= GENTLE) && w.rng.chance(SPAWN.elite * (w.tier ? 1.8 : 1)); let made = 0;
    for (let k = 0; k < n; k++) { const q = k ? w.rng.range(2, 4.5) : 0, b = w.rng.next() * TAU, sx = x + Math.sin(b) * q, sz = z + Math.cos(b) * q; if (k && !site(w, sx, sz)) continue; spawnBeast(w, d.id, lv + (k ? w.rng.int(-1, 0) : 0), sx, sz, { elite: elite && !k, mut: w.tier && w.rng.chance(0.12 + w.tier * 0.08) ? rollMut(w) : undefined, home: { x, z, r: d.temper === 'territorial' ? 9 : 15 } }); made++; }
    return made;
  }
  return 0;
}
function director(w: World) {
  const s = st(w), ps = [...w.players.values()]; if (!ps.length) return; const cap = w.tier ? 40 + ps.length * 10 : SPAWN.cap + SPAWN.perPlayer * (ps.length - 1), wild: BeastEnt[] = []; const night = isNight(w);
  for (const u of w.units.values()) if (u.kind === 'beast' && u.mode === 'wild' && !u.dead) {
    let q = 1e9; for (const p of ps) q = Math.min(q, Math.hypot(p.x - u.x, p.z - u.z)); const b = brain(u), busy = b.st === 'chase' || b.st === 'flee' || !!b.cap || u.tame > 20, row = !w.tier && w.def.spawns.find(r => r.sp === u.sp);
    if (q > SPAWN.despawn + (u.tame > 0 || b.keep ? 60 : 0) || (row && row.time && (row.time === 'night') !== night && q > 55 && !busy && !b.keep)) { u.dead = true; continue; } wild.push(u);
  }
  let room = cap - wild.length;
  for (const p of ps) {
    if (room <= 0) break; if (p.hp <= 0) continue; const mates = ps.filter(q => Math.hypot(q.x - p.x, q.z - p.z) < 60).length - 1, want = Math.min(28, (w.tier ? 9 + w.tier : SPAWN.density) + mates * 3); let have = 0; for (const u of wild) if (Math.hypot(u.x - p.x, u.z - p.z) < 90) have++;
    const first = s.fill.delete(p.id), tries = first ? 14 : 2; for (let i = 0; i < tries && have < want && room > 0; i++) { const n = group(w, p, first ? 28 : w.tier ? 32 : SPAWN.near, w.tier ? 70 : SPAWN.far, Math.min(room, want - have + 1)); have += n; room -= n; }
  }
}
/** 界主：地形 boss 点；冷却完毕自动降临 */
export function ensureBoss(w: World, force = false): BeastEnt | undefined {
  const s = st(w), def = w.def.boss; if (!def || w.tier || !getSpecies(def.sp)) return; const cur = w.get<BeastEnt>(s.boss); if (cur && !cur.dead) return cur; if (!force && w.game.save.played < s.bossAt) return;
  const poi = w.terrain.pois.find(p => p.kind === 'boss'); if (!poi) return; const b = spawnBeast(w, def.sp, def.lv, poi.x, poi.z, { mode: 'boss', home: { x: poi.x, z: poi.z, r: Math.max(24, poi.r) } }); s.boss = b.id; if (s.bossAt) { for (const p of w.players.values()) svc.toast(p, `${w.def.name}界主「${b.name}」再度降临`, 'epic'); w.fx({ f: 'magic', s: 'portal', x: b.x, y: b.y, z: b.z, el: b.element }); } return b;
}
export const spawnSystem: System = {
  id: 'spawn',
  init(w) { st(w); },
  register(g) { g.bus.on('enterWorld', ({ p, w }) => { st(w).fill.add(p.id); st(w).next = 0; }); g.bus.on('leaveWorld', ({ p, w }) => { st(w).fill.delete(p.id); }); },
  tick(w) { const s = st(w); if (w.time < s.next) return; s.next = w.time + 1.2; ensureBoss(w); director(w); },
  // 无人期间的野兽全部换新，避免回到世界时看到一群旧面孔挤在原地
  catchUp(w, sec) { if (sec > 60 && !w.tier) for (const u of [...w.units.values()]) if (u.kind === 'beast' && (u.mode === 'wild' || u.mode === 'summon')) w.remove(u); },
  save(w) { const s = st(w); return s.bossAt > w.game.save.played ? { bossAt: s.bossAt } : undefined; },
  load(w, d) { if (d && Number.isFinite(d.bossAt)) st(w).bossAt = d.bossAt; },
};
