// 数一数从一处到另一处有几条不同的走法。地图体检（tools/map/audit.mjs）用；旧的六图体检随旧地图退掉了，新地图的在 tools/map/ 和 tools/maps.test.mjs。
const D2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** 不同走法：先取最短的一条，再把它中段一带封住找下一条；两条路之间圈着实物才算两条 */
export function countRoutes(G, a, b, r = 0.42) {
  const found = [], add = [];
  for (let i = 0; i < 6; i++) {
    G.invalidate(); const p = G.path(a.x, a.z, b.x, b.z, r); if (!p) break; let len = 0; for (let k = 1; k < p.length; k++) len += D2(p[k], p[k - 1]);
    if (len > 75) break; const pts = []; for (let k = 1; k < p.length; k++) { const L = D2(p[k], p[k - 1]); for (let t = 0; t < L; t += 0.4) pts.push({ x: p[k - 1].x + ((p[k].x - p[k - 1].x) * t) / L, z: p[k - 1].z + ((p[k].z - p[k - 1].z) * t) / L }); }
    if (found.every((q) => encloses(G, q.pts, pts))) found.push({ len: +len.toFixed(0), pts });
    let n = 0; for (const q of pts) if (D2(q, a) > 3 && D2(q, b) > 3) { add.push(G.solidBox(q.x - 0.5, q.z - 0.5, q.x + 0.5, q.z + 0.5, { tag: 'tmp' })); n++; } if (!n) break;
  }
  G.solids = G.solids.filter((s) => s.tag !== 'tmp'); for (const B of G.buckets) for (let i = B.length - 1; i >= 0; i--) if (B[i].tag === 'tmp') B.splice(i, 1); G.invalidate(); void add; return found;
}
function encloses(G, p, q) {
  const poly = p.concat(q.slice().reverse()), inn = (x, z) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const A = poly[i], B = poly[j]; if (A.z > z !== B.z > z && x < ((B.x - A.x) * (z - A.z)) / (B.z - A.z) + A.x) c = !c; } return c; };
  let area = 0; for (const s of G.solids) { if (s.tag === 'tmp' || !s.on) continue; for (let x = s.x0 + 0.1; x < s.x1; x += 0.25) for (let z = s.z0 + 0.05; z < s.z1; z += 0.25) if (inn(x, z)) area += 0.0625; } return area > 0.5;
}
