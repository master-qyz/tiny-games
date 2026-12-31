// 房间的几何：每间的边界、门、某一点在哪间。Level 建关时就要用（陈设按房间分开合批），所以不放在插件里。
// 盖板、门板、提示都不归这里：rooms/index.js 拿着 S.areas 去做。没有房间的图 on = false，下面的方法一律直接放行。
import { Group } from 'three';
import { isWall } from '../grid.js';

const HALF = { '#': 0.35, '%': 0.55 }, OUT = 0.5; // 两种墙的半厚；某点离屋子多近还算屋里的（挂在墙上的东西）
/** 地图里的格线矩形 [左, 上, 右, 下]（格 n 的左边线是 n）→ 米 */
export const rectOf = (G, r) => ({ x0: G.X(r[0]) - 1, z0: G.Z(r[1]) - 1, x1: G.X(r[2]) - 1, z1: G.Z(r[3]) - 1 });
/** 一个门洞（门、断点、侧窗、裂缝都这么写：at 左上那格、n 几格宽、dir 'h' 横墙上 | 'v' 竖墙上）→ 墙中线上的一段 { x0, x1, z0, z1, x, z } */
export function spanOf(G, { at: [cx, cz], n = 1, dir = 'h' }) {
  const h = dir === 'h', x = G.X(cx) + (h ? n - 1 : 0), z = G.Z(cz) + (h ? 0 : n - 1), a = h ? n : 0, b = h ? 0 : n; return { x0: x - a, x1: x + a, z0: z - b, z1: z + b, x, z };
}
/** 一家的侧窗，总是数组：银行写 window 一扇，特殊地点写 windows 几扇 */
export const windowsOf = (map) => map.windows ?? (map.window ? [{ id: 'window', n: 1, dir: 'h', ...map.window }] : []);

export class Areas {
  /** hand = run.hand，可以不给（体检脚本） */
  constructor(G, map, hand = null) {
    const lock = new Set(hand?.locks), inner = new Map();
    this.rooms = (map.rooms || []).map((m, i) => {
      const [a, c, b, e] = m.r, q = hand?.rooms.find((v) => v.id === m.id), lid = !!(m.spots || m.lid);
      const half = (list) => HALF[list.map(([x, z]) => G.at(x, z)).find(isWall)] ?? HALF['#'], row = (z) => Array.from({ length: b - a + 1 }, (_, k) => [a + k, z]), col = (x) => Array.from({ length: e - c + 1 }, (_, k) => [x, c + k]);
      const r = {
        id: m.id, name: m.name, i, map: m, lid, hid: lid, go: false, t: 0, locked: lock.has(m.id), card: q?.card ?? null, hints: q?.hints ?? [],
        x0: G.X(a - 1) + half(col(a - 1)), x1: G.X(b + 1) - half(col(b + 1)), z0: G.Z(c - 1) + half(row(c - 1)), z1: G.Z(e + 1) - half(row(e + 1)),
        doors: [], grp: new Group(), objs: [], h: [], boxes: [],
      };
      r.grp.name = 'room:' + m.id; r.grp.visible = !r.hid;
      for (const d of m.doors || []) r.doors.push(this._door(G, r, d, inner)); return r;
    });
    for (const r of this.rooms) for (const d of r.doors) if (r.locked) d.state = 'locked'; // 锁的是一间的全部门；内门两边共用，一边锁了两边都是锁的
    this.on = this.rooms.some((r) => r.lid);
  }
  /** 一扇门。两间房共用的内门在两边各登记一次，leaf solid state 是同一份 */
  _door(G, r, d, inner) {
    const ns = d.side === 'N' || d.side === 'S', { x0, x1, z0, z1, x, z } = spanOf(G, { at: d.at, n: d.n, dir: ns ? 'h' : 'v' }), key = d.at + '';
    const own = inner.get(key) || { leaf: null, solid: null, state: d.kind === 'arch' ? 'open' : 'closed' }; inner.set(key, own);
    return {
      id: d.id, room: r, side: d.side, kind: d.kind, n: d.n, x, z, x0, x1, z0, z1, nx: d.side === 'W' ? 1 : d.side === 'E' ? -1 : 0, nz: d.side === 'N' ? 1 : d.side === 'S' ? -1 : 0, // x z 门洞正中，nx nz 指向屋里
      get leaf() { return own.leaf; }, set leaf(v) { own.leaf = v; }, get solid() { return own.solid; }, set solid(v) { own.solid = v; }, get state() { return own.state; }, set state(v) { own.state = v; },
    };
  }
  /** 这一点在哪间 | null。墙里外扩半米也算屋里（画、壁柜挂在墙上）；门洞算屋外 */
  at(x, z) {
    let near = null; for (const r of this.rooms) {
      const dx = Math.max(r.x0 - x, x - r.x1), dz = Math.max(r.z0 - z, z - r.z1); if (dx <= 0 && dz <= 0) return r;
      if (!near && dx < OUT && dz < OUT && !r.doors.some((d) => (d.nx ? dx > 0 && (d.nx > 0) === (x < r.x0) && z > d.z0 && z < d.z1 : dz > 0 && (d.nz > 0) === (z < r.z0) && x > d.x0 && x < d.x1))) near = r;
    }
    return near;
  }
  /** 还盖着的那间 | null */
  under(x, z) { if (!this.on) return null; const r = this.at(x, z); return r?.hid ? r : null; }
  /** 单独的网格归到那间房：还盖着就先不画，翻开时由盖板叫出来。返回归到了哪间 */
  own(mesh, x = mesh.position.x, z = mesh.position.z) { const r = this.on ? this.at(x, z) : null; if (!r?.lid) return null; r.objs.push(mesh); if (r.hid) mesh.visible = false; return r; }
  /** 一批陈设按房间分开：每间自己用 bake 合批、收进 r.grp，剩下公共区的原样还回去。grp 由 Level 加进场景 */
  split(list, bake, all = false) {
    if (!this.on && !all) return list; const pub = [], by = new Map();
    for (const o of list) { const r = this.at(o.position.x, o.position.z); if (r && (all || r.lid)) (by.get(r) || by.set(r, []).get(r)).push(o); else pub.push(o); }
    for (const [r, l] of by) r.grp.add(bake(l)); return pub;
  }
  /**
   * items.place 的关口：h 是那件货的句柄，pose = [x, y, z, 朝向, 俯仰, 侧倾, 大小, 高矮]。房间还盖着就记下位姿、返回 false，叫的人把它缩成零；翻开以后照记下的位姿放回去。
   * 每帧都摆的货先问 under(x, z)，是 null 就不用拼 pose 这个数组
   */
  gate(h, pose) {
    const r = this.under(pose[0], pose[2]); if (!r) { if (h.fa) h.fa = null; return true; }
    if (h.room !== r) { h.room = r; r.h.push(h); } const f = (h.fa ||= []); for (let i = 0; i < pose.length; i++) f[i] = pose[i]; f.length = pose.length; return false;
  }
}
