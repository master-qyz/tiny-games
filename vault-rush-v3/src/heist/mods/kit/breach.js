// 进场时一次切好墙板。开洞时只收实例，碰撞按这面墙上所有已开洞口分段。
import * as THREE from 'three';
import { withDetail } from '../../../art/kit.js';
import { buildWalls } from '../../walls.js';

const _a = new THREE.Vector3();
export class Breach {
  constructor(S) { this.S = S; this.cracks = []; }
  /** 把裂缝那几格从整条墙里单独切出来重砌：原来那组墙换成“没有这几格”的，切出来的每格一组，收得掉 */
  _recut(panels) {
    const S = this.S, V = S.level, G = S.grid; let host = null; V.root.traverse((o) => { if (!host && o.name === 'walls') host = o.parent; }); if (!host) return;
    const cut = new Map(); for (const q of this.cracks) { const l = cut.get(q.w) || cut.set(q.w, []).get(q.w); l.push(q); }
    const rest = [], one = []; for (const w of G.walls) { const l = cut.get(w); if (!l) { rest.push(w); continue; } const H = w.dir === 'h', k0 = H ? 'x0' : 'z0', k1 = H ? 'x1' : 'z1'; let at = w[k0], a = w.a; for (const q of l.sort((p, r) => p[k0] - r[k0])) { const i = H ? q.at[0] : q.at[1], n = q.n || 1; if (q[k0] - at > 0.05) rest.push({ ...w, [k0]: at, [k1]: q[k0], a, b: i - 1 }); one.push([q, { ...w, [k0]: q[k0], [k1]: q[k1], a: i, b: i + n - 1 }]); at = q[k1]; a = i + n; } if (w[k1] - at > 0.05) rest.push({ ...w, [k0]: at, a }); }
    const lay = (walls) => { const g = Object.create(G); g.walls = walls; return buildWalls(g, V.pal, S.light.L, S.run.skin, S.engine.tier).group; }, whole = S.engine.tier === 2 ? withDetail({ e: 0.005, k: 1, lite: 0 }, () => lay(rest)) : lay(rest); for (const m of [...host.children]) if (m.name === 'walls') { m.removeFromParent(); m.geometry.dispose(); } host.add(...whole.children);
    panels(host, one);
  }
  /** 墙没了：碰撞盒换成洞两边各一段，寻路重铺 */
  _breach(c) {
    const S = this.S, G = S.grid, w = c.w, o = { tag: 'wall', h: w.h }; c.open = true; w.solid.on = false; for (const p of this.cracks) if (p.w === w) for (const s of p.stubs || []) s.on = false;
    const H = c.H, k0 = H ? 'x0' : 'z0', k1 = H ? 'x1' : 'z1', holes = this.cracks.filter((p) => p.w === w && p.open).sort((p, q) => p[k0] - q[k0]); let at = w[k0]; c.stubs = []; const seg = (a, b) => { if (b - a > 0.05) c.stubs.push(H ? G.solidBox(a, w.z0, b, w.z1, o) : G.solidBox(w.x0, a, w.x1, b, o)); }; for (const h of holes) { seg(at, h[k0]); at = h[k1]; } seg(at, w[k1]);
    if (c.mesh) c.mesh.visible = false; c.panel?.release(c.slot);
    _a.set(c.x, 0.8, c.z); S.fx.emit('dust', _a, 30, { speed: 4, up: 3 }); S.audio.play('doorbang', { vol: 0.7 });
    const M = S.api.rooms; if (c.rooms) { for (const id of c.rooms) if (id) M?.reveal(id, 'blast'); } else if (M?.crack) M.crack(c.id); else if (c.room && M && !M.isOpen(c.room)) M.reveal(c.room, 'blast'); S.bus.emit('door:open', { id: c.id, room: c.room ?? null, how: 'blast' });
  }
}
