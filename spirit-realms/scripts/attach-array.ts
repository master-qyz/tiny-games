/** 无界面穷举。tsx scripts/attach-array.ts [起始序号] [结束序号]，输出逐行 JSON，可分片跑。 */
import { ATTACH, ATTACH_BEASTS, SPREADS, type Perch } from '../src/shared/data/attach';
import { getBuilding } from '../src/shared/data';
import { DT } from '../src/shared/constants';
import type { ItemStack } from '../src/shared/types';
import { Rng } from '../src/shared/math';
import { Game, newSave } from '../src/sim/game';
import { svc } from '../src/sim/services';
import { cs } from '../src/sim/combat/state';
import { knock, setHosts } from '../src/sim/systems/attach-home';
import type { Plot } from '../src/sim/systems/home/common';
import { addPlot, ripe, sow } from '../src/sim/systems/home/plots';
import { addBld } from '../src/sim/systems/home/structure';
import { gatherSystem } from '../src/sim/systems/gather';
import { interacts } from '../src/sim/registry';
import { attachTrial } from '../src/client/net/attach-trial';

const types = (Object.keys(SPREADS) as Perch[]).filter(t => t !== 'plot');
const variants = types.flatMap(type => Object.keys(ATTACH_BEASTS).map(sp => ({ type, sp, name: ATTACH_BEASTS[sp].on[type].name })));
const dense = process.argv.includes('--dense');
const fields: [string, number, number, number, number][] = dense
  ? [['wheat', -6.5, -2.5, 4, 5], ['rice', 3.5, -1.5, 3, 3], ['pumpkin', 3.5, 1.5, 3, 3]]
  : [['wheat', -.5, .5, 2, 2], ['rice', -3.5, 1.5, 2, 2], ['pumpkin', 2.5, 1.5, 2, 2]];
const terrain = attachTrial(42).world('verdant').terrain;
const conn = { id: 'manual', remote: false, close() {}, send() {} };
// 四米正好能让两件最宽的井和中间两列麦子都放得下。
const spots = [[-2, 0], [2, 0], [0, Math.sqrt(12)]];
if (process.argv.includes('--original')) {
  SPREADS.lamp_paper.r = 8;
  SPREADS.lamp_stone.focus!.r = 1.8;
}
const owner = 'yard', X = 7, Z = -41;
function simulate(ids: number[]) {
  const g = new Game(newSave('array', '院子', 42), { solo: true, attach: true });
  g.terrain = () => terrain; g.guard = fn => fn();
  g.systems = g.systems.filter(s => !['spawn', 'worlds', 'gather'].includes(s.id));
  g.systems.push({ id: 'trialRegrow', tick: gatherSystem.tick });
  const w = g.world('verdant'), manual = !ids.length;
  const p = manual ? g.join(conn, { c: 'join', pid: owner, name: '徒手', look: { hue: 0, hair: 0, robe: 0, skin: 0 } })! : undefined;
  if (p) { p.x = X; p.z = Z; p.y = terrain.height(X, Z); w.reindex(p); p.save.bag.fill(null); p.save.kit = {}; }
  w.rng = new Rng(42);
  const build = (type: string, x: number, z: number) =>
    addBld(w, getBuilding(type)!, { x: X + x, y: terrain.height(X + x, Z + z), z: Z + z, rot: 0 }, { owner, data: { world: true } });
  const box = build('chest_wood', 0, -1.8);
  const plots: Plot[] = [];
  for (const [crop, dx, dz, cols, rows] of fields) {
    for (let i = 0; i < cols * rows; i++) {
      const x = X + dx + i % cols, z = Z + dz + Math.floor(i / cols);
      const q = addPlot(w, x, terrain.height(x, z), z, owner);
      q.data = { _seed: crop }; sow(w, q, crop); q.growth = i % 2 ? .52 : 1; q.water = .45; plots.push(q);
    }
  }
  const nodes = ([['ore_copper', -2, -2.3], ['ore_darkiron', 2, -2.3], ['rock_blue', 0, -4], ['tree_green', -2, 4], ['tree_green', 2, 4]] as const).map(([id, x, z]) => {
    const q = svc.spawnNode(w, id, X + x, Z + z)!; q.quick = 12 / q.def.respawn; return q;
  });
  const list = ids.map((id, i) => {
    const { type, sp } = variants[id], e = build(type, spots[i][0], spots[i][1]);
    setHosts(w, e, [{ sp, uid: 'r' + i }]); return e;
  });
  const reactions = new Set<string>(), seen = new Set<number>();
  let loop = false, idle = 0, rounds = 0, hops = 0, last = 0;
  const log = (...args: unknown[]) => { if (process.env.ARRAY_TRACE) console.error(w.time.toFixed(2), ...args); };
  w.fx = e => {
    if (e.f === 'reaction') reactions.add(e.r);
    if (e.f !== 'knock') return;
    log('knock', e.n, e.id, e.sp);
    if (e.n < 0) { idle++; return; }
    if (e.n === 0) { seen.clear(); rounds++; }
    if (seen.has(e.id)) loop = true;
    seen.add(e.id); hops++; last = w.time;
  };
  const advance = (sec: number) => {
    for (let i = 0; i < Math.round(sec / DT); i++) {
      if (p && i % 10 === 0) {
        const e = plots.find(ripe) ?? nodes.find(n => n.hp > 0);
        if (e) interacts.get(e.kind)!(w, p, e, undefined, undefined);
      }
      g.tickN++; g.save.played += DT; w.tick(DT);
    }
  };
  const count = () => {
    const items: Record<string, number> = {};
    const add = (s: ItemStack | null) => { if (s) items[s.id] = (items[s.id] ?? 0) + s.n; };
    for (const d of w.ents.values()) if (d.kind === 'drop') add(d.stack);
    for (const s of box.data._items) add(s);
    if (p) for (const s of p.save.bag) add(s);
    return items;
  };
  const sum = (items: Record<string, number>) => Object.values(items).reduce((a, b) => a + b, 0);
  for (const e of list) {
    const at = w.time; knock(w, e); advance(2.5);
    log('敲完', last - at, cs(w).delays.map(d => d.t));
    if (last - at > ATTACH.hop * (list.length - 1) + DT || cs(w).delays.length) loop = true;
  }
  if (rounds !== list.length) throw Error('敲击次数不符 ' + ids);
  const before = sum(count()), mark = hops;
  advance(60);
  log('60 秒', mark, hops, cs(w).delays.map(d => d.t));
  const items = count(), total = sum(items), stored = box.data._items.reduce((n: number, s: ItemStack | null) => n + (s?.n ?? 0), 0);
  const result = { ids, names: ids.map(i => variants[i].name), reactions: [...reactions], hops, idle, before, perMin: total - before, total, items, stored };
  // 第 60 秒截产量，最后一拍可能尚在飞行。等足一次落地时间，不能再有新动作或遗留回调。
  advance(ATTACH.delay);
  log('收尾', hops, idle, cs(w).delays.map(d => d.t));
  if (mark !== hops || cs(w).delays.length || idle !== result.idle || idle > Math.ceil(60 / ATTACH.idle) * list.length) loop = true;
  return { ...result, loop };
}
const rows: number[][] = [[]];
for (let size = 2; size <= 3; size++) {
  function append(ids: number[], lo: number) {
    if (ids.length === size) { rows.push(ids); return; }
    for (let i = lo; i < variants.length; i++) append([...ids, i], i);
  }
  append([], 0);
}
const args = process.argv.slice(2).filter(s => !s.startsWith('--'));
for (const ids of rows.slice(Number(args[0] ?? 0), Number(args[1] ?? rows.length))) console.log(JSON.stringify(simulate(ids)));
