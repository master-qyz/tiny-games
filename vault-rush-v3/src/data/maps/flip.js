// 沿院子中线翻图。格心从 0 数，格线比格心多一根，横着的门洞记的总是最左一格。
// 只动数据，标牌、地砖上的字仍然正着画。小数格取整去掉减法的尾差。
const turn = (v) => ({ 1: 3, 3: 1, E: 'W', W: 'E' }[v] ?? v);
// 房号、闸号仍是剧本里那一个。只有方位词随图换边，贴图交给原来的双语绘制。
const directions = [['西', 'West'], ['东', 'East'], ['左', 'Left'], ['右', 'Right']];
const opposite = new Map(directions.flatMap((pair, i) => pair.map((word, j) => [word, directions[i ^ 1][j]])));
const label = (a) => a.map((s) => s.replace(/[东西左右]|West|East|Left|Right/g, (w) => opposite.get(w)));
export function flipMap(m) {
  const W = m.rows[0].length, x = (a, n = 1) => +(W - n - a).toFixed(6);
  const pos = (p) => [x(p[0]), ...p.slice(1)], face = (p) => [x(p[0]), p[1], turn(p[2]), ...p.slice(3)];
  const stuff = (list) => list.map(([k, a, b, ...tail]) => [k, x(a), b, ...(tail.length ? [turn(tail[0]), ...tail.slice(1)] : [])]);
  const span = (v) => ({ ...v, at: [x(v.at[0], v.dir === 'v' || 'EW'.includes(v.side) ? 1 : v.n), v.at[1]] });
  const beam = (l) => ({ ...l, a: pos(l.a), b: pos(l.b) }), ways = (a) => a.map((w) => w.map(pos));
  const box = ([a, b, c, d], n = 1) => [x(c, n), b, x(a, n), d], lines = (a) => a.map((b) => box(b, 0));
  const tier = (q) => ({ ...q, ...q.ways && { ways: ways(q.ways) }, ...q.at && { at: q.at.map(pos) }, ...q.lever && { lever: pos(q.lever) },
    ...q.rects && { rects: lines(q.rects) }, ...q.solid && { solid: lines(q.solid) }, ...q.turn && { turn: q.turn.map((a) => a.map(span)) } });
  const windows = m.windows.map(span), fields = (o, f) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, f(v)]));
  const out = { ...m, rows: m.rows.map((s) => [...s].reverse().join('')), props: stuff(m.props), loot: stuff(m.loot), nooks: stuff(m.nooks),
    rooms: m.rooms.map((r) => ({ ...r, name: label(r.name), r: box(r.r), at: pos(r.at), doors: r.doors.map((d) => ({ ...span(d), side: turn(d.side) })),
      spots: stuff(r.spots), rest: stuff(r.rest), trap: beam(r.trap), key: face(r.key) })),
    cuts: m.cuts.map((c) => ({ ...span(c), name: label(c.name) })), cracks: m.cracks.map(span), windows, window: windows[0] ?? null, cat: { at: pos(m.cat.at), face: turn(m.cat.face) }, truck: face(m.truck),
    patrol: ways(m.patrol), cams: m.cams.map(face), lasers: m.lasers.map(beam), alarm: face(m.alarm), emblem: pos(m.emblem),
    people: m.people.map((p) => ({ ...p, face: turn(p.face), at: pos(p.at), hide: pos(p.hide), ...p.out && { out: pos(p.out) } })),
    ...m.tiers && { tiers: fields(m.tiers, tier) }, ...m.claims?.routes && { claims: { ...m.claims, routes: fields(m.claims.routes, pos) } },
  };
  if (m.mirrored) delete out.mirrored; else out.mirrored = true;
  if (m.rightHinge) delete out.rightHinge; else out.rightHinge = true;
  return out;
}
