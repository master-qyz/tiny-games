// 图号只在今晚的牌上，不写进存档。出发、预看和复盘都用同一张图。
import { reserve } from '../data/maps/reserve.js';
import { central } from '../data/maps/central.js';
import { museum } from '../data/maps/museum.js';
import { jewel } from '../data/maps/jewel.js';
import { savings } from '../data/maps/savings.js';
import { MAPS } from '../data/maps/index.js';
import { flipMap } from '../data/maps/flip.js';
import { corner } from '../data/maps/corner.js';
import { TIERS } from '../data/spots.js';
import { SHIFT } from '../data/tune/rooms.js';
import { makeRng } from '../core/util.js';

const plans = { corner, savings, jewel, central, museum, reserve };
export function listPlans(id) {
  return plans[id] ? Array.from({ length: id === 'corner' ? 5 : 4 }, (_, k) => [id + ':' + k, id + ':' + k + 'm']).flat() : [];
}
// 每轮从原图开始，后面几张按存档种子和轮次洗牌。轮与轮的边界也不会撞图。
export function layoutOf(d, id, seed, plan, force) {
  const all = listPlans(id); if (!all.length || plan.fixed === 'first' || force?.bench || (force?.war && !force.map)) return null;
  if (all.includes(force?.map)) return force.map;
  const count = all.length / 2, runs = d.places[id]?.runs || 0, round = Math.floor(runs / count), slot = runs % count;
  const r = makeRng(d.seed ^ Math.imul(round + 1, 0x9e3779b1) ^ id.charCodeAt(0)), k = slot ? r.shuffle(Array.from({ length: count - 1 }, (_, i) => i + 1))[slot - 1] : 0;
  return all[k * 2 + (runs ? (makeRng(seed ^ 0x72c4)() < .5 ? 1 : 0) : 0)];
}
const cache = new Map();
export function sheet(key, seed) {
  const [id, num] = key.split(':'), base = MAPS[id];
  if (!cache.has(key)) {
    const k = parseInt(num), m = k ? plans[id](base, k) : { ...base, tiers: TIERS[id] };
    cache.set(key, num.endsWith('m') ? flipMap(m) : m);
  }
  const m = cache.get(key); if (seed == null) return m;
  const r = makeRng(seed ^ 0x913fd), sign = num.endsWith('m') ? -1 : 1, shift = (a, q, d) => {
    const p = a.slice(), axis = q % 2 ? 1 : 0;
    p[axis] = +(p[axis] + (axis ? 1 : sign) * r.range(-d, d)).toFixed(4); return p;
  };
  const move = ([k, x, z, ...t], d) => [k, ...shift([x, z], t[0], d), ...t];
  return { ...m, loot: m.loot.map((p) => p[0] === 'till' ? move(p, SHIFT.till) : ['case', 'sack', 'cart'].includes(p[0]) || (id === 'museum' && p[0] === 'statue') ? move(p, SHIFT.goods) : p),
    props: m.props.map((p) => ['plant', 'stand', 'bench', 'plinth'].includes(p[0]) ? move(p, SHIFT.decor) : p),
    nooks: m.nooks.map((p) => p[0] === 'spill' || (id === 'museum' && p[0] === 'bin') ? move(p, SHIFT.loose) : p), people: m.people.map((p) => p.role === 'guest' ? { ...p, at: shift(p.at, 0, SHIFT.guest) } : p) };
}
