// 新平面沿用本行的货单、库房陈设和门号。图纸从第五行开始改，院子、正门和装车区照旧。
// 柜台每段写起点、几节、朝向。两个钱箱和柜员跟着所在那一段走。
import { flipMap } from './flip.js';
import { TIERS } from '../spots.js';

export function lobby(m, id, { desks, tills, extra, stuff, guests, loose, alarm, tiers }) {
  const counters = desks.flatMap(([x, z, n, q = 2]) => Array.from({ length: n }, (_, i) => ['counter', x + (q % 2 ? 0 : i), z + (q % 2 ? i : 0), q]));
  const people = guests.map(([x, z, face, a, b, role = 'guest']) => ({ role, at: [x, z], face, hide: [a, b] }));
  for (const [x, z, q = 0] of tills) {
    const dx = [0, .52, 0, -.52][q], dz = [.52, 0, -.52, 0][q];
    people.push({ role: 'teller', at: [x + dx, z + dz], face: 'NWSE'[q], hide: [x + dx, z + dz] });
  }
  const loot = m.loot.map(([k, , , , o], i) => [k, ...extra[i], ...(o ? [o] : [])]);
  // 新图的路标取库内写房号的地点。信用社有两张刻意只留独道，第二条路要砸墙，另由 cracks 验。
  const key = { corner: 'AB', savings: 'BCD', jewel: 'AC', central: 'CD', museum: 'ABC', reserve: 'CDE' }[id];
  const routes = Object.fromEntries(m.rooms.filter((r) => key.includes(r.id)).map((r) => [r.id, [...r.at, 2]]));
  return { ...m, loot, props: [...counters, ...stuff], people, alarm, tiers: { ...TIERS[id], ...tiers }, nooks: loose, claims: { ...m.claims, routes } };
}
// 挪门就把旧洞砌上，门板、卷闸和新洞用同一份尺寸。内拱门两边共用，改的时候一起改。
export function doors(m, changes) {
  const rows = m.rows.map((s) => [...s]), paint = (d, c) => { const h = 'NS'.includes(d.side); for (let i = 0; i < d.n; i++) rows[d.at[1] + (h ? 0 : i)][d.at[0] + (h ? i : 0)] = c; };
  const rooms = m.rooms.map((r) => ({ ...r, doors: r.doors.map((d) => {
    const move = changes[r.id + '.' + d.id]; if (!move) return d;
    const [x, z, n, kind, side = d.side] = move;
    paint(d, r.r[1] === 5 ? '#' : '%'); return { ...d, at: [x, z], n, kind, side };
  }) }));
  for (const r of rooms) for (const d of r.doors) paint(d, d.kind === 'round' ? 'O' : r.r[1] === 5 ? (d.side === 'S' && r.style === 'gallery' ? ';' : '.') : ':');
  const cuts = m.cuts.map((c) => {
    const d = rooms.flatMap((r) => r.doors).find((a) => a.id === c.id && (a.id !== 'hall' || a.at[1] === c.at[1]));
    const room = rooms.find((r) => r.doors.includes(d)), changed = d && m.rooms.find((r) => r.id === room.id).doors.find((v) => v.id === d.id).kind !== d.kind;
    return d ? { ...c, name: changed && c.id !== 'hall' ? room.name : c.name, at: d.at, n: d.n, dir: 'NS'.includes(d.side) ? 'h' : 'v' } : c;
  });
  return { ...m, rooms, cuts, rows: rows.map((r) => r.join('')) };
}
// 有些图只把后排库区掉头，门轴也跟着换边。前厅、车位、侧窗保持原方向。
export function rear(m, line) {
  const b = flipMap(m), half = (key, f) => m[key].map((v, i) => f(v) >= line ? b[key][i] : v);
  const rooms = half('rooms', (r) => r.r[1]), cuts = half('cuts', (v) => v.at[1]), nooks = half('nooks', (v) => v[2]);
  return { ...m, rows: [...m.rows.slice(0, line), ...b.rows.slice(line)], rooms, cuts, nooks, rightHinge: true };
}
export const crack = (x, z, room = null, dir = 'h') => ({ id: 'a', at: [x, z], dir, room, n: 1 });
export const opening = (m, id, x, z, n, dir = 'h') => m.cuts.map((c) => c.id === id ? { ...c, at: [x, z], n, dir } : c);
export const row = (m, z, s) => m.rows.map((a, k) => k === z ? s : a);
// 只改大厅的内隔断（格坐标）。挪的是登记过的门时用 doors。
export function walls(m, ...lines) {
  const rows = m.rows.map((s) => [...s]);
  for (const [x, z, text] of lines) rows[z].splice(x, text.length, ...text);
  return { ...m, rows: rows.map((a) => a.join('')) };
}
