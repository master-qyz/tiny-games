/**
 * 资源点布置：同一世界种子结果固定，分两遍。
 * 一、全图撒点：生境加权 + 成簇 + 间距，避开水体、道路、陡坡、固定构件与兴趣点；出生点附近零星几处。次序与随机数流不可改动：槽位号写在老存档里。
 * 二、资源地（GROVES）：出生广场外成片的林子、草甸、矿坡……保证主线前段所需就在门口。另起随机数流与槽位段，因此给老存档补上时不会错动旧槽位。
 */
import type { NodeDef } from '../../../shared/types';
import type { Biome } from '../../../shared/terrain';
import type { World } from '../../world';
import { getNode } from '../../../shared/data';
import { Rng, hashStr } from '../../../shared/math';
import { pushOut } from '../../../shared/physics';

export interface Spot { slot: number; def: NodeDef; x: number; y: number; z: number; rot: number; scale: number; /** 重生用时倍率，缺省 1 */ quick?: number }
interface Habitat { w: Partial<Record<Biome, number>>; slope: number; gap: number; group: number; spread: number; starter: number }
const H = (w: Habitat['w'], slope: number, gap: number, group: number, spread: number, starter: number): Habitat => ({ w, slope, gap, group, spread, starter });
/** gap=同类最小间距 group=每簇数量 spread=簇半径 starter=出生点保底数量 */
const HABITAT: Record<Exclude<NodeDef['kind'], 'lock'>, Habitat> = {
  tree: H({ forest: 1, grass: 0.3, snow: 0.7, sand: 0.8, rock: 0.2, metal: 0.7, crystal: 0.25, swamp: 0.4 }, 0.75, 3.2, 7, 12, 6),
  rock: H({ rock: 1, sand: 0.6, grass: 0.35, forest: 0.25, snow: 0.6, metal: 0.8, crystal: 0.6, swamp: 0.6 }, 0.9, 3.4, 3, 8, 4),
  ore: H({ rock: 1, crystal: 0.8, sand: 0.45, snow: 0.5, metal: 0.8, grass: 0.15, forest: 0.15, swamp: 0.4 }, 0.95, 3.6, 4, 8, 2),
  crystal: H({ crystal: 1, rock: 0.9, metal: 0.7, snow: 0.35, sand: 0.35, forest: 0.2, grass: 0.12, swamp: 0.5 }, 0.95, 5, 2, 6, 1),
  bush: H({ grass: 1, forest: 0.7, sand: 0.8, snow: 0.8, rock: 0.3, metal: 0.5, swamp: 0.7, crystal: 0.3 }, 0.7, 2.2, 4, 8, 5),
  herb: H({ forest: 1, grass: 0.8, swamp: 0.9, snow: 0.7, sand: 0.35, rock: 0.4, metal: 0.6, crystal: 0.5 }, 0.7, 2, 3, 6, 3),
  fish: H({ water: 1 }, 9, 9, 1, 0, 0),
};
/** 生长在浅水中的资源（按模型判断） */
const AQUATIC = new Set(['kelp', 'coral', 'clam']);

/** 资源地的槽位段起点（0~4999 归全图撒点，机关自 10000 起） */
export const GROVE_SLOT = 5000;
/** n=份数（按方位均匀分开） at=中心到出生点的距离 r=半径 s=内容 quick=重生用时倍率 */
interface Grove { n: number; at: [number, number]; r: number; s: [id: string, n: number][]; quick: number }
const G = (n: number, r0: number, r1: number, r: number, s: string, quick: number): Grove => ({ n, at: [r0, r1], r, s: s.split(' ').map(t => { const [id, k] = t.split(':'); return [id, +k]; }), quick });
/** 出生区重生用时：青岚草木土石取常值的四分之一（草丛约 1 分钟、树约 1 分 45 秒）——采完一圈回头已长好；矿与灵晶取三分之一。人多时还会更快，见 gather.shatter */
const Q = 0.25, QO = 0.34, QX = 0.5;
const GROVES: Partial<Record<string, Grove[]>> = {
  verdant: [
    G(8, 13, 22, 4, 'grass_tuft:5', Q),                                                    // 草甸：八方各一片，出广场就看得见
    G(3, 18, 23, 6, 'tree_green:6 herb_spirit:2 mushroom_patch:2', Q),                     // 林子：树下长灵草与香菇
    G(2, 16, 24, 4.5, 'rock_wind:5', Q),                                                   // 石滩
    G(2, 18, 28, 4, 'bush_berry:4', Q),                                                    // 莓丛
    G(1, 28, 35, 8, 'ore_copper:6 ore_iron:5 ore_coal:4 rock_wind:2', QO),                 // 矿坡
    G(1, 28, 36, 5, 'crystal_spirit:6 rock_wind:1', QO),                                   // 晶坳
    G(2, 24, 34, 4, 'mound_clay:3', Q),                                                    // 泥塘
    G(1, 22, 32, 4, 'herb_spirit:5', Q),                                                   // 药圃
    G(12, 60, 190, 6, 'grass_tuft:5', 1),                                                  // 远处的草甸：安家在别处也割得到草
  ],
  ember: [G(1, 28, 36, 8, 'ore_ember:7 rock_obsidian:5 mound_sulfur:3', QX), G(2, 18, 28, 5, 'cactus_flame:3 herb_spirit:4', QX)],
  frost: [G(1, 28, 36, 8, 'ore_frost:7 ore_coal:3 rock_glacier:2', QX), G(1, 26, 38, 6, 'crystal_ice:3 ore_coal:2', QX)],
  tide: [G(2, 55, 95, 9, 'clam_pearl:4 coral_reef:2', QX)],
  sky: [G(1, 20, 34, 7, 'crystal_thunder:5 rock_float:2', QX), G(1, 20, 34, 6, 'meteor_star:4', QX)],
  shade: [G(2, 22, 36, 6, 'crystal_soul:5 bone_pile:1', QX)],
  gear: [G(1, 24, 38, 8, 'ore_mithril:6 scrap_gear:2', QX), G(1, 24, 40, 6, 'board_circuit:3 cell_relic:2', QX)],
  primal: [G(2, 24, 38, 7, 'crystal_chaos:5 crystal_dragon:2', QX)],
};
/** 布置内容的指纹（改了第二遍的算法，把开头的数字加一）：改动 GROVES 后，老存档里这一段的采尽记录作废 */
export const groveStamp = (w: World) => hashStr(`2:${w.seed}:${JSON.stringify(GROVES[w.def.id] ?? 0)}`);
/** 宅地半边长 */
const LOT = 5.5;
/** 七米见方的取样点，由外到内：先看四角，坡地一眼就排除 */
const PAD = Array.from({ length: 49 }, (_, k) => [k % 7 - 3, Math.floor(k / 7) - 3]).sort((a, b) => b[0] ** 2 + b[1] ** 2 - a[0] ** 2 - a[1] ** 2);
/** 资源地里彼此挨得更近些，才成片 */
const TIGHT: Partial<Record<NodeDef['kind'], number>> = { tree: 2.8, rock: 2.6, ore: 2.7, crystal: 2.4, bush: 1.4, herb: 1.4 };
const MARGIN: Partial<Record<string, number>> = { spawn: 0, gate: 4, altar: 4, rift: 4, npc: 2.5, camp: 0, boss: 2, chest: 2.5, lock: 2, container: 2, extract: 3, guardian: 1, raider: 0, ruin: -99 };

export function layout(w: World): Spot[] {
  const t = w.terrain, out: Spot[] = [], cells = new Map<number, Spot[]>(), C = 8, R = t.half - 6; let rng = new Rng(hashStr(`${w.def.id}:nodes:${w.seed}`));
  const key = (x: number, z: number) => (Math.floor(x / C) + 512) * 1024 + Math.floor(z / C) + 512;
  const clash = (x: number, z: number, d: NodeDef, gap: number) => {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const s of cells.get(key(x + i * C, z + j * C)) ?? []) { const m = s.def.id === d.id || s.def.kind === d.kind ? Math.max(gap, d.radius + s.def.radius + 0.8) : d.radius + s.def.radius + 1.2; if ((s.x - x) ** 2 + (s.z - z) ** 2 < m * m) return true; }
    return false;
  };
  const keep = t.pois.map(p => ({ x: p.x, z: p.z, m: p.r + (MARGIN[p.kind] ?? 1) })).filter(p => p.m > 0);
  const nearPoi = (x: number, z: number) => { for (const p of keep) { const dx = p.x - x, dz = p.z - z; if (dx * dx + dz * dz < p.m * p.m) return true; } return false; };
  /** ease 0..1：反复失败时逐步放宽生境要求，保证数量 */
  const lies = (d: NodeDef, h: Habitat, x: number, z: number, ease: number): boolean => {
    if (Math.abs(x) > R || Math.abs(z) > R || w.isVoid(x, z)) return false; const y = t.height(x, z), depth = t.water === null ? -1 : t.water - y, b = t.biome(x, z);
    if (d.kind === 'fish') { if (depth < 0.7 - ease * 0.4) return false; }
    else if (AQUATIC.has(d.model) && t.water !== null) { if (depth < 0.15 - ease * 0.6 || depth > 3 + ease * 3 || b === 'lava' || b === 'path') return false; }
    else { if (depth > -0.15 || b === 'path' || b === 'lava' || b === 'water' || b === 'void' || t.slope(x, z) > h.slope) return false; if (rng.next() > Math.max(h.w[b] ?? 0.1, ease)) return false; }
    return !nearPoi(x, z);
  };
  /** 地貌合适，又不碰着别的资源点与构件 */
  const fits = (d: NodeDef, h: Habitat, x: number, z: number, ease: number): boolean => {
    if (!lies(d, h, x, z, ease) || clash(x, z, d, h.gap)) return false; const y = t.height(x, z);
    return !pushOut(w.cols, x, z, y, Math.max(0.5, d.radius) + 0.5, 1.6).hit && w.ground(x, z, y + 1.5) - y < 0.3;
  };
  const push = (d: NodeDef, x: number, z: number) => {
    const scale = d.kind === 'tree' ? rng.range(0.82, 1.2) : d.kind === 'fish' ? 1 : rng.range(0.88, 1.12), s: Spot = { slot: out.length, def: d, x, y: d.kind === 'fish' ? t.water! : t.height(x, z), z, rot: rng.next() * Math.PI * 2, scale };
    out.push(s); const k = key(x, z), l = cells.get(k); if (l) l.push(s); else cells.set(k, [s]);
  };
  const uniform = (): [number, number] => { if (t.rooms?.length) { const r = rng.pick(t.rooms); return [r.x + rng.range(-r.hx, r.hx) * 0.85, r.z + rng.range(-r.hz, r.hz) * 0.85]; } return [rng.range(-R, R), rng.range(-R, R)]; };
  const spawn = w.tier ? undefined : t.pois.find(p => p.kind === 'spawn');
  for (const { id, n } of w.def.nodes) {
    const d = getNode(id); if (!d || d.kind === 'lock' || (d.kind === 'fish' && t.water === null)) continue; const h = HABITAT[d.kind]; let left = n;
    if (spawn && d.tier <= 1) for (let k = Math.min(left, h.starter, Math.ceil(n / 5)), i = 0; k > 0 && i < 160; i++) { const a = rng.next() * Math.PI * 2, r = spawn.r + rng.range(5, 40); const x = spawn.x + Math.sin(a) * r, z = spawn.z + Math.cos(a) * r; if (fits(d, h, x, z, Math.min(0.9, i / 80))) { push(d, x, z); k--; left--; } }
    for (let miss = 0; left > 0 && miss < 400;) {
      const [cx, cz] = uniform(); if (!fits(d, h, cx, cz, miss < 60 ? 0 : Math.min(1, (miss - 60) / 200))) { miss++; continue; }
      push(d, cx, cz); left--; miss = 0;
      for (let k = Math.min(left, rng.int(0, h.group * 2 - 2)), i = 0; k > 0 && i < h.group * 4; i++) { const a = rng.next() * Math.PI * 2, r = h.spread * Math.sqrt(rng.next()), x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r; if (fits(d, h, x, z, 0.3)) { push(d, x, z); left--; k--; } }
    }
  }
  const home = t.pois.find(p => p.kind === 'spawn'), plan = w.tier ? undefined : GROVES[w.def.id]; if (!home || !plan) return out;
  // ── 第二遍：资源地 ──
  rng = new Rng(hashStr(`${w.def.id}:groves:${w.seed}`)); const beds: { x: number; z: number; r: number }[] = []; let slot = GROVE_SLOT;
  const polar = (a: number, r: number, cx = home.x, cz = home.z): [number, number] => [cx + Math.sin(a) * r, cz + Math.cos(a) * r];
  // 先留宅地：近处难得的平整空地不许资源长进来，好让人开田盖房
  const lots: [number, number][] = [], onLot = (x: number, z: number, pad: number) => lots.some(([a, b]) => Math.abs(a - x) < LOT + pad && Math.abs(b - z) < LOT + pad);
  const by = t.pois.filter(p => p.kind !== 'spawn' && p.kind !== 'ruin' && Math.hypot(p.x - home.x, p.z - home.z) < p.r + 50);
  const level = (x: number, z: number, max: number): number => {   // 七米见方内的高差；有路、有水、有构件或已有资源点则不算
    if (by.some(p => (p.x - x) ** 2 + (p.z - z) ** 2 < (p.r + 3.5) ** 2)) return 9; let lo = Infinity, hi = -Infinity;
    for (const [i, j] of PAD) { const h = t.height(x + i, z + j); if (h < lo) lo = h; if (h > hi) hi = h; if (hi - lo > max || (t.water !== null && lo < t.water + 0.4)) return 9; }
    for (const [i, j] of PAD) if (t.biome(x + i, z + j) === 'path') return 9;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const s of cells.get(key(x + i * C, z + j * C)) ?? []) if (Math.hypot(s.x - x, s.z - z) < 4.6) return 9;
    return pushOut(w.cols, x, z, (lo + hi) / 2, 4.2, 1.6).hit ? 9 : hi - lo;
  };
  // 逐格扫一遍出生点周围，先挑能开田的（高差三分米内），彼此分开；不够四块再收只够盖房的
  const sites: [x: number, z: number, v: number][] = [], ox = rng.next() * 2, oz = rng.next() * 2;
  for (let x = -42 + ox; x < 42; x += 2) for (let z = -42 + oz; z < 42; z += 2) { const d = Math.hypot(x, z); if (d < 14.5 || d > 42) continue; const v = level(home.x + x, home.z + z, 0.8); if (v < 9) sites.push([home.x + x, home.z + z, Math.max(0.3, v) + rng.next() * 0.04]); }
  sites.sort((a, b) => a[2] - b[2]); for (const gap of [22, 10]) for (const [x, z] of sites) if (lots.length < 4 && lots.every(([a, b]) => Math.hypot(a - x, b - z) >= gap)) lots.push([x, z]);
  for (const g of plan) {
    const turn = rng.next() * Math.PI * 2, step = Math.PI * 2 / g.n, main = getNode(g.s[0][0])!, hab = HABITAT[main.kind as 'tree'], wet = AQUATIC.has(main.model) ? 0 : 1;
    const wide = () => rng.range(-0.5, 0.5) * (g.n < 8 ? Math.PI * 2 : step);   // 放宽时：八方草甸仍守着自己的方位，别的可绕到任何一边
    for (let c = 0; c < g.n; c++) {
      // 选址：先在自己的方位里找，块块能落脚、合生境、不与别的资源地重叠者为佳；实在不行再放宽
      let best: [number, number] = polar(turn + c * step, g.at[0]), top = -1e9;
      for (let i = 0; i < 40 && top < (i < 14 ? 1.15 : 0.75); i++) {
        const [x, z] = polar(turn + c * step + (i < 14 ? rng.range(-0.38, 0.38) * step : wide()), rng.range(g.at[0], g.at[1] + (i < 14 ? 0 : 6))); let v = 0;
        for (let k = 0; k < 10; k++) { const [a, b] = polar(k * 2.4, g.r * Math.sqrt(k / 10), x, z); if (!onLot(a, b, 0.5) && lies(main, hab, a, b, wet)) v += 1 + 0.25 * (hab.w[t.biome(a, b)] ?? 0); }
        v /= 10; for (const o of beds) v -= 0.8 * Math.max(0, 1 - Math.hypot(o.x - x, o.z - z) / (o.r + g.r)); if (v > top) { top = v; best = [x, z]; }
      }
      const [cx, cz] = best; beds.push({ x: cx, z: cz, r: g.r });
      for (const [id, n] of g.s) {
        const d = getNode(id)!, h = { ...HABITAT[d.kind as 'tree'], gap: TIGHT[d.kind] ?? 2 }, w1 = AQUATIC.has(d.model) ? 0 : 1;
        for (let k = 0; k < n; k++) for (let i = 0; i < 260; i++) {   // 先在圈内，渐渐放宽到圈外；仍不成则退到这一环里另寻落脚处
          const [x, z] = i < 120 ? polar(rng.next() * Math.PI * 2, g.r * Math.sqrt(rng.next()) * (1 + i / 120), cx, cz) : polar(turn + c * step + wide(), rng.range(g.at[0], g.at[1] + (i - 120) * 0.15));
          if (!onLot(x, z, d.radius) && fits(d, h, x, z, w1)) { push(d, x, z); const s = out[out.length - 1]; s.slot = slot++; if (g.quick !== 1) s.quick = g.quick; break; }
        }
      }
    }
  }
  return out;
}
