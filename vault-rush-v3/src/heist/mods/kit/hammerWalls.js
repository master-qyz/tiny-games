// 裂口共用切墙、补碰撞和揭房。礼花筒多备一层内墙板，只在进场分一次，按材质各画一批。
import { Kit, box } from '../../../art/kit.js';
import { KIT } from '../../../data/tune.js';
import { spanOf } from '../../rooms/areas.js';
import { InstPool, pose } from '../../pool.js';
import { Breach } from './breach.js';

const K = KIT.hammer, floor = (c) => '.:;'.includes(c);
/** 射线和墙盒相交时，返回碰到近面的距离。平行且贴边的不算穿墙。 */
export function entry(s, x, z, dx, dz) {
  let a = 0, b = Infinity;
  if (Math.abs(dx) < 1e-7) { if (x <= s.x0 || x >= s.x1) return Infinity; }
  else { const u = (s.x0 - x) / dx, v = (s.x1 - x) / dx; a = Math.max(a, Math.min(u, v)); b = Math.min(b, Math.max(u, v)); }
  if (Math.abs(dz) < 1e-7) { if (z <= s.z0 || z >= s.z1) return Infinity; }
  else { const u = (s.z0 - z) / dz, v = (s.z1 - z) / dz; a = Math.max(a, Math.min(u, v)); b = Math.min(b, Math.max(u, v)); }
  return a < b ? a : Infinity;
}
// 锤头和爆竹都在墙的近面炸。橱柜和矮柜台不挡冲击，隔墙的另一头不能白拿。
export function clear(G, x, z, tx, tz, wall = false) {
  const dx = tx - x, dz = tz - z;
  for (const s of G.solids) {
    if (!s.on || s.tag !== 'wall' || (wall && tx >= s.x0 && tx <= s.x1 && tz >= s.z0 && tz <= s.z1)) continue;
    if (entry(s, x, z, dx, dz) < 1) return false;
  }
  return true;
}
/** 只收完整的直墙。墙角、外墙、贴画、钥匙、剧情地图都不纳入礼花筒的额外墙板。 */
export function panels(S, cannon) {
  const G = S.grid, V = S.level, out = [], cell = (x, z) => V.map.rows[z]?.[x]; // 布置家具后 G.rows 会把近旁的地面也标成 u
  for (const w of G.walls) {
    const H = w.dir === 'h', t = H ? w.z1 - w.z0 : w.x1 - w.x0;
    for (let i = w.a; i <= w.b; i++) {
      const u = H ? i : w.j, v = H ? w.j : i, ax = H ? 0 : 1, az = H ? 1 : 0;
      if (!floor(cell(u - ax, v - az)) || !floor(cell(u + ax, v + az))) continue;
      const c = Object.values(V.cracks).find((q) => q.wall === w && q.at[0] === u && q.at[1] === v);
      if (c) { out.push({ ...c, w, t, H, open: false }); continue; }
      if (!cannon) continue;
      const at = [u, v], q = spanOf(G, { at, dir: w.dir }), { x, z } = q;
      if (V.arts.some((a) => Math.hypot(a.x - x, a.z - z) < 2) || V.map.rooms.some((r) => r.key && Math.hypot(G.X(r.key[0]) - x, G.Z(r.key[1]) - z) < 1.4)) continue;
      // 礼花穿过柜台和架子背后的墙，机关的门轴留着。裂纹另按地图上的净空要求挑。
      if (G.solids.some((s) => s.on && s.id === 'leaf' && s.x0 < q.x1 && s.x1 > q.x0 && s.z0 < q.z1 + t && s.z1 > q.z0 - t)) continue;
      const R = S.api.rooms, rooms = [R?.at(x + ax * 2, z + az * 2), R?.at(x - ax * 2, z - az * 2)];
      out.push({ ...q, id: 'party-' + u + '-' + v, at, dir: w.dir, rooms, w, t, H, open: false });
    }
  }
  return out;
}

function panel(pal, t, h, steel) {
  const k = new Kit(), body = steel ? '#81929c' : pal.wall, cap = steel ? '#bec9d1' : pal.wall2;
  k.add(box(2, h, t, 0), body, steel ? 'metal' : 'satin', { y: h / 2 });
  for (const y of [0.1, h - 0.1]) k.add(box(2, 0.19, t + 0.06, 0), cap, 'satin', { y });
  for (const y of [0.23, h - 0.23]) k.add(box(2, 0.06, t + 0.08, 0), '#eaa74a', 'brass', { y });
  k.add(box(1.87, 0.04, t - 0.14, 0), steel ? '#556572' : pal.trim, 'satin', { y: h });
  return k.mesh({ cast: false });
}

export class HammerWalls extends Breach {
  prepare(cannon) {
    const S = this.S; this.cracks = panels(S, cannon);
    if (this.cracks.length) this._recut((host, one) => {
      const pools = {};
      for (const [c, w] of one) {
        c.panel = pools[w.type] ||= new InstPool(panel(S.level.pal, c.t, w.h, w.type === '%'), one.length, host, { cast: false });
        c.slot = c.panel.alloc(); c.panel.set(c.slot, pose(c.x, 0, c.z, c.H ? 0 : Math.PI / 2));
      }
    });
  }
  /** 外墙、不可拆的墙段、钢门截住射线。能穿的墙按实际穿过的位置选格，不扩大到相邻墙。 */
  trace(f) {
    const S = this.S, { x, z, dx, dz } = f; let len = K.range;
    for (const s of S.grid.solids) {
      if (!s.on || (s.tag !== 'wall' && s.tag !== 'window' && s.tag !== 'door')) continue;
      const d = entry(s, x, z, dx, dz); if (d >= len) continue;
      const px = x + dx * d, pz = z + dz * d; let pass = false;
      if (s.tag === 'wall') for (const c of this.cracks) {
        const w = c.w; if (c.open || (c.H ? Math.abs(c.z - (s.z0 + s.z1) / 2) : Math.abs(c.x - (s.x0 + s.x1) / 2)) > 0.01) continue;
        if (c.H ? px >= c.x0 && px < c.x1 && Math.abs(pz - c.z) <= (w.z1 - w.z0) / 2 + 0.01 : pz >= c.z0 && pz < c.z1 && Math.abs(px - c.x) <= (w.x1 - w.x0) / 2 + 0.01) { pass = true; c.hit = f.seq; c.dist = d; break; }
      }
      if (!pass) len = d;
    }
    for (const r of S.areas.rooms) for (const d of r.doors) if (d.kind === 'round' && d.state !== 'open' && d.state !== 'broken' && d.solid) len = Math.min(len, entry(d.solid, x, z, dx, dz));
    f.len = len;
  }
  breach(c) {
    if (c.open) return;
    // 先让碰撞和寻路一次过账，射到这段时再撤下墙板。暂时摘掉引用，免得炸药底座提前释放槽位。
    const panel = c.panel; c.panel = null; this._breach(c); c.panel = panel; c.waiting = !!panel;
    if (c.mesh && panel) c.mesh.visible = true;
    const G = this.S.grid; G.floor[c.at[1] * G.W + c.at[0]] = this.S.level.map.rows[c.at[1] + (c.H ? 1 : 0)][c.at[0] + (c.H ? 0 : 1)];
  }
}
