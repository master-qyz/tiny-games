/**
 * 开局资源测量：把主线目标经配方、建筑、科技展开成原料，再量一量每样离出生点多远、凑够要走多大一圈。
 * 直接运行可打印对照表：npx tsx tests/starter.ts [世界 id，缺省 verdant] [种子数，缺省 40]
 */
import type { QuestDef, WorldDef } from '../src/shared/types';
import type { NodeEnt } from '../src/sim/ents';
import { QUESTS, RECIPES, SPECIES, getBuilding, getNode, getTech, mustWorld } from '../src/shared/data';
import { hashStr } from '../src/shared/math';
import { Game, newSave } from '../src/sim/game';
import { World } from '../src/sim/world';
import { layout } from '../src/sim/systems/progress/nodes';

export type Bill = Map<string, number>;
const add = (b: Bill, id: string, n: number) => { b.set(id, (b.get(id) ?? 0) + n); };
/** 逐击零星产出的份额，与 sim/systems/gather.ts 的 PARTIAL 一致 */
const PARTIAL = 0.35;
/** 采尽一处必得的件数（掉落取下限；不算概率掉落） */
export function floorYield(node: string, item: string): number {
  const d = getNode(node); if (!d) return 0; let n = 0; for (const f of d.drops) if (f.item === item && f.chance >= 1) n += f.n[0];
  const f = d.drops[0]; if (n && f.item === item && d.hp > 3) n += Math.floor(PARTIAL * (f.n[0] + f.n[1]) / 2 - 1e-6); return n;
}
/** 该世界里能稳定采到此物的资源点 */
export const sources = (w: WorldDef, item: string) => w.nodes.map(n => n.id).filter(id => getNode(id)?.kind !== 'lock' && floorYield(id, item) > 0);

/** 展开成原料：资源点能采的、野兽掉的算原料，其余按配方拆；工具、工坊、科技连带计入（各只算一次） */
export class Ledger {
  own = new Set<string>();
  constructor(public w: WorldDef) {}
  private raw = (id: string) => sources(this.w, id).length > 0;
  need(b: Bill, id: string, n: number, depth = 0) {
    if (this.raw(id) || depth > 6) return add(b, id, n); const l = RECIPES.filter(r => r.out.id === id && !r.in.some(x => x.id === id)), r = l.find(x => x.station === 'hand') ?? l.find(x => !x.tech) ?? l[0];
    if (!r || (r.station !== 'hand' && SPECIES.some(s => s.drops.some(o => o.item === id)))) return add(b, id, n); const k = Math.ceil(n / r.out.n);
    if (r.tech) this.tech(b, r.tech); if (r.station !== 'hand') this.station(b, r.station); for (const c of r.in) this.need(b, c.id, c.n * k, depth + 1);
  }
  station(b: Bill, kind: string) { const id = ({ workbench: 'workbench', cookpot: 'campfire', furnace: 'furnace', loom: 'loom', alchemy: 'alchemy', forge: 'forge', research: 'research', assembler: 'assembler' } as Record<string, string>)[kind]; if (id) this.build(b, id, 1, true); }
  build(b: Bill, id: string, n: number, once = false) { const d = getBuilding(id)!; if (once && this.own.has('b:' + id)) return; this.own.add('b:' + id); if (d.tech) this.tech(b, d.tech); for (const c of d.cost) this.need(b, c.id, c.n * n); }
  tech(b: Bill, id: string) { if (this.own.has('t:' + id)) return; this.own.add('t:' + id); const t = getTech(id)!; for (const r of t.req) this.tech(b, r); for (const c of t.cost) this.need(b, c.id, c.n); }
  /** 一条主线所需原料 */
  quest(q: QuestDef): Bill {
    const b: Bill = new Map();
    for (const { g } of q.goals) switch (g.t) {
      case 'gather': add(b, g.item, g.n); break; case 'craft': this.need(b, g.item, g.n); break; case 'build': this.build(b, g.bld, g.n); break; case 'tech': this.tech(b, g.id); break;
      case 'capture': add(b, '〔野生灵兽〕', g.n); this.need(b, 'talisman1', g.n * 3); break; case 'kill': add(b, '〔野生灵兽〕', g.n); break; case 'have': this.need(b, g.item, g.n); break;
    }
    return b;
  }
}
export const mainline = () => QUESTS.filter(q => q.chapter === 'main');
/** 各主线步骤的原料清单；steps 为主线编号区间（含），岔出去的三课不备料 */
export function bills(world: string, from: number, to: number): { q: QuestDef; b: Bill }[] { const l = new Ledger(mustWorld(world)); return mainline().filter(q => /^m\d/.test(q.id)).slice(from - 1, to).map(q => ({ q, b: l.quest(q) })); }

export interface Probe { seed: number; ms: number; nodes: number; spots: { id: string; d: number; x: number; z: number; quick: number }[] }
/** 生成一界并量出全部资源点到出生点的距离（米） */
export function probe(world: string, seed: number): Probe {
  const def = mustWorld(world), game = new Game(newSave('t', 't', seed), { solo: true }), s = hashStr(world + seed); game.terrain = ((orig) => { const t = orig.call(game, def, s, 0); return () => t; })(game.terrain);
  const bare = new World(game, world, def, s), t0 = performance.now(); layout(bare); const ms = performance.now() - t0;
  const w = game.world(world), sp = w.terrain.pois.find(p => p.kind === 'spawn')!;
  const spots = [...w.ents.values()].filter((e): e is NodeEnt => e.kind === 'node' && e.def.kind !== 'lock').map(e => ({ id: e.def.id, d: Math.hypot(e.x - sp.x, e.z - sp.z), x: e.x - sp.x, z: e.z - sp.z, quick: e.quick ?? 1 })).sort((a, b) => a.d - b.d);
  return { seed, ms, nodes: spots.length, spots };
}
/** 某物：最近一处的距离、凑够 n 件要走的半径（凑不齐为 Infinity） */
export function reach(p: Probe, item: string, n: number): { first: number; enough: number } {
  let got = 0, first = Infinity; for (const s of p.spots) { const y = floorYield(s.id, item); if (!y) continue; if (first === Infinity) first = s.d; if ((got += y) >= n) return { first, enough: s.d }; } return { first, enough: Infinity };
}
export const pct = (l: number[], k: number) => { const s = [...l].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(s.length * k))]; };

if (process.argv[1]?.endsWith('starter.ts')) {
  const [world = 'verdant', n = '40', lo, hi] = process.argv.slice(2), RANGE: Record<string, [number, number]> = { verdant: [1, 16], ember: [18, 21], frost: [24, 27], tide: [29, 30], sky: [33, 34], shade: [36, 37], gear: [40, 42], primal: [44, 46] }, [a, b] = lo ? [+lo, +hi] : RANGE[world];
  const list = bills(world, a, b), def = mustWorld(world), ps = Array.from({ length: +n }, (_, i) => probe(world, i + 1)), f = (v: number) => Number.isFinite(v) ? v.toFixed(0) : '∞';
  console.log(`${def.name}：${ps.length} 个种子，资源点 ${Math.round(ps.reduce((s, p) => s + p.nodes, 0) / ps.length)} 处，布置耗时中位 ${pct(ps.map(p => p.ms), 0.5).toFixed(1)}ms`);
  console.log('步骤\t原料\t用量\t最近处 中位/九成/最差\t凑够 中位/九成/最差');
  /** 主线没有硬性要求、但一开局就用得着的：伤药与契符、吃食、头一批铁器 */
  if (world === 'verdant') list.push({ q: { id: '常备' } as QuestDef, b: new Map([['herb', 6], ['berry', 10], ['mushroom', 4], ['ironore', 10], ['crystal', 6]]) });
  for (const { q, b } of list) for (const [id, need] of b) {
    if (!sources(def, id).length) { console.log(`${q.id}\t${id}\t${need}\t—（非本界资源点）`); continue; }
    const r = ps.map(p => reach(p, id, need)), A = r.map(x => x.first), B = r.map(x => x.enough); console.log(`${q.id}\t${id}\t${need}\t${[0.5, 0.9, 1].map(k => f(pct(A, k))).join('/')}\t${[0.5, 0.9, 1].map(k => f(pct(B, k))).join('/')}`);
  }
}
