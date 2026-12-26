// 星图：每层六行四列，几条路从头走到尾，岔口各有彩头。生成只看种子与天阶。
import type { RegionId } from '../../core/types';
import type { Rng } from '../../core/rng';
import type { Gift, MapNode, NodeKind } from './api';
import { makeFoe, type FoeOpt } from './foes';
import type { Heat } from './tiers';

export const ROWS = 6, COLS = 4;
const FISH_GIFT: [Gift, number][] = [['pu', 3], ['bian', 2.4], ['po', 2.2], ['qian', 1.4], ['xian', 1.2]], ELITE_GIFT: [Gift, number][] = [['qi', 3], ['po', 1.4], ['bian', 1.4]];
export function makeMap(layer: number, region: RegionId, rng: Rng, heat: Heat, rule: Pick<FoeOpt, 'moves' | 'big'> = {}): MapNode[] {
  // 走三四条路，后走的不许与先走的交叉
  const grid = new Map<string, Set<number>>(), key = (r: number, c: number) => `${r}-${c}`, touch = (r: number, c: number) => { const k = key(r, c); if (!grid.has(k)) grid.set(k, new Set()); return grid.get(k)!; };
  const starts = rng.shuffle([0, 1, 2, 3]).slice(0, 3); starts.push(rng.pick(starts));
  for (const s of starts) { let c = s; for (let r = 0; r < ROWS - 1; r++) { const ok = [c - 1, c, c + 1].filter((n) => n >= 0 && n < COLS && !(n !== c && grid.get(key(r, n))?.has(c))); const n = rng.pick(ok); touch(r, c).add(n); touch(r + 1, n); c = n; } }
  // 只有一条路可走就不叫选：给独路的站补岔口，每层至少三处
  const solo = rng.shuffle([...grid.keys()].filter((k) => Number(k[0]) < ROWS - 1 && grid.get(k)!.size === 1)), forks = () => [...grid.values()].filter((x) => x.size > 1).length;
  for (const k of solo) { const [r, c] = k.split('-').map(Number) as [number, number]; if (forks() >= 3 && !rng.chance(0.4)) continue; const ok = [c - 1, c, c + 1].filter((n) => !grid.get(k)!.has(n) && grid.has(key(r + 1, n)) && !(n < c && [...(grid.get(key(r, c - 1)) ?? [])].some((x) => x > n)) && !(n > c && [...(grid.get(key(r, c + 1)) ?? [])].some((x) => x < n))); if (ok.length) grid.get(k)!.add(rng.pick(ok)); }
  const nodes: MapNode[] = [...grid].map(([k, to]) => { const [r, c] = k.split('-').map(Number) as [number, number]; return { id: `${layer}-${r}-${c}`, row: r, col: c, jx: Math.round(rng.range(-1, 1) * 100) / 100, jy: Math.round(rng.range(-1, 1) * 100) / 100, kind: 'fish' as NodeKind, next: r === ROWS - 1 ? [] : [...to].sort().map((n) => `${layer}-${r + 1}-${n}`) }; }).sort((a, b) => a.row - b.row || a.col - b.col);
  const by = new Map(nodes.map((n) => [n.id, n])), up = (n: MapNode) => nodes.filter((m) => m.next.includes(n.id)), row = (r: number) => nodes.filter((n) => n.row === r);
  const clash = (n: MapNode, k: NodeKind) => k !== 'fish' && (up(n).some((m) => m.kind === k) || n.next.some((id) => by.get(id)!.kind === k));
  // 末行：修整与海市隔着来，保证两样都有得选
  const last = row(ROWS - 1), first: NodeKind = rng.chance(0.5) ? 'rest' : 'shop'; last.forEach((n, i) => (n.kind = i % 2 === 0 ? first : first === 'rest' ? 'shop' : 'rest')); if (last.length === 1) last[0]!.kind = 'rest';
  const mids = rng.shuffle(nodes.filter((n) => n.row >= 1 && n.row < ROWS - 1));
  // 先把该有的钉下，再随手填
  const need = (k: NodeKind, n: number, ok: (m: MapNode) => boolean) => { for (const m of rng.shuffle([...mids])) { if (nodes.filter((x) => x.kind === k).length >= n) return; if (m.kind === 'fish' && ok(m) && !clash(m, k)) { m.kind = k; fixed.add(m.id); } } }, fixed = new Set<string>();
  need('elite', 1, (m) => m.row >= 2); need('shop', 1, (m) => m.row === 2 || m.row === 3); need('rest', 1, (m) => m.row === 2 || m.row === 3); need('event', 2, () => true);
  for (const n of mids) if (!fixed.has(n.id)) { const k = rng.weighted<[NodeKind, number]>([['fish', 4.4], ['elite', n.row >= 2 ? 2.4 : layer ? 1.1 : 0], ['event', 1.6], ['shop', n.row < 3 ? 0.7 : 0], ['rest', n.row < 3 ? 0.4 : 0]], ([k, w]) => (clash(n, k) ? 0 : w)); if (k) n.kind = k[0]; }
  if (heat.lessRest) { const r = rng.shuffle(nodes.filter((n) => n.kind === 'rest')); if (r[0]) r[0].kind = r[0].row === ROWS - 1 ? 'fish' : 'event'; }
  // 对手与彩头：同一行、同一岔口尽量不重样
  const met: string[] = []; const foe = (kind: 'fish' | 'elite' | 'lord' | 'giant', fog = false) => { const f = makeFoe(kind, rng, { layer, region, heat, ...rule, avoid: met, fog }); met.push(f.sp); return f; };
  for (const n of nodes) if (n.kind === 'fish' || n.kind === 'elite') {
    n.foe = foe(n.kind, n.row === 0 && !!heat.fog); const near = new Set([...row(n.row), ...up(n).flatMap((m) => m.next.map((id) => by.get(id)!))].map((m) => m.gift).filter(Boolean)), list = n.kind === 'elite' ? ELITE_GIFT : FISH_GIFT;
    n.gift = (rng.weighted(list, ([g, w]) => (near.has(g) ? w * 0.08 : w)) ?? list[0]!)[0];
  }
  const end = (kind: 'lord' | 'giant', r: number): MapNode => ({ id: `${layer}-${r}-e`, row: r, col: 1.5, jx: 0, jy: 0, kind, next: [], foe: foe(kind), gift: 'qi' });
  const tail = layer < 2 ? [end('lord', ROWS)] : heat.twin ? [end('lord', ROWS), end('giant', ROWS + 1)] : [end('giant', ROWS)]; if (tail[1]) tail[0]!.next = [tail[1].id];
  for (const n of last) n.next = [tail[0]!.id]; return [...nodes, ...tail];
}
