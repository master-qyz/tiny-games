// 断路追逐里和“路”有关的算法：任意地图的卷闸、侧窗碰撞盒，断哪里合不合规矩，脚印往哪走，守门的站哪儿。
// 纯逻辑，不碰画面也不碰浏览器，tools/chase.test.mjs 直接在 node 里测。口在哪全看地图的 cuts / windows，这里不认得哪一家。
import { clamp } from '../../core/util.js';
import { spanOf, windowsOf } from '../rooms/areas.js';

const hyp = Math.hypot, KEEP = 8; // 寻路网最多留几张
const FRONT = { id: 'front', name: ['正门', 'Front door'] }, SIDE = ['侧窗', 'Side window'];
const arr = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);

/*
 * 一个口 exits[id]：
 *   x z 门洞正中 · w 洞宽 · dir 'h' 横墙 'v' 竖墙 · out 是不是出楼的口 · win 是不是侧窗 · open 现在过不过得去
 *   nx nz 墙的法线：出楼的口指向外面，楼里的指向院子那一头 · tx tz 沿墙 · in 守门的站哪儿（屋里一侧） · room 那间房 · name [中, 英]
 *   opens 断了这处以后弹开哪几扇窗 · guards 依次试着让人守哪个口（楼里的口才有得选）
 */
export class Ways {
  /** @param G 地图骨架 @param T 数值表 CHASE @param map 补齐过缺省的地图 */
  constructor(G, T, map) {
    this.G = G; this.T = T; this.bars = {}; this.exits = {}; this.twin = {}; this.navs = new Map(); this.ver = -1; const cuts = map.cuts || [], wins = windowsOf(map), f = G.front;
    /** 卷闸平时收着，侧窗平时关死。没有断路的图也登记正门：脚印、守门都要认得它 */
    if (!cuts.some((c) => c.id === 'front')) this._add({ ...FRONT, dir: 'h', x0: f.x0, x1: f.x1, z0: f.z, z1: f.z, x: f.x, z: f.z }, { out: true });
    for (const c of cuts) this._add({ ...c, ...spanOf(G, c) }, { out: !!c.exit, cut: true });
    for (const w of wins) this._add({ ...w, ...spanOf(G, w) }, { out: true, win: true });
    this.wins = wins.map((w) => w.id); this.cuts = cuts.map((c) => c.id); this.outs = Object.keys(this.exits).filter((id) => this.exits[id].out);
    for (const c of cuts) { const e = this.exits[c.id]; e.opens = c.open ? arr(c.open) : this.wins; e.guards = c.guard ? arr(c.guard) : e.out ? e.opens.slice(-1) : ['front', ...e.opens]; }
    this.dock = { x: G.van.x, z: G.van.rear + 1.4 };
    G.invalidate();
  }
  _add(q, { out = false, win = false, cut = false }) {
    const G = this.G, T = this.T.post, h = q.dir !== 'v', { x, z } = q, half = 0.3; let nx = h ? 0 : -1, nz = h ? -1 : 0;
    if (out) { if (!G.isYard(x + nx * 2, z + nz * 2) && G.isYard(x - nx * 2, z - nz * 2)) { nx = -nx; nz = -nz; } } else if ((G.van.x - x) * nx + (G.van.rear - z) * nz < 0) { nx = -nx; nz = -nz; }
    this.bars[q.id] = G.solidBox(h ? q.x0 : x - half, h ? z - half : q.z0, h ? q.x1 : x + half, h ? z + half : q.z1, { tag: 'gate', h: 2.4, on: win });
    const back = win ? T.exit : T.inner; this.exits[q.id] = { id: q.id, name: q.name || (win ? SIDE : FRONT.name), x, z, w: h ? q.x1 - q.x0 : q.z1 - q.z0, dir: h ? 'h' : 'v', out, win, cut, open: !win, room: q.room ?? null, nx, nz, tx: h ? 1 : 0, tz: h ? 0 : 1, in: { x: x - nx * back, z: z - nz * back }, opens: [], guards: [] };
  }
  /** 一道口开或关：碰撞盒和记号一起换。换完要自己叫一次 S.refreshPaths() */
  set(id, open) { this.exits[id].open = open; this.bars[id].on = !open; if (this.twin[id]) this.twin[id].on = !open; }

  // ---------------------------------------------------------------- 寻路
  /** 假设只有 ids 这几处堵着，算点东西，再恢复原状。寻路网按“多粗的人 + 堵着哪几处”各留一张，和平时用的互不相干 */
  _as(ids, r, fn) {
    const G = this.G, B = this.bars, W = this.twin, was = []; if (this.ver !== G.ver) { this.ver = G.ver; this.navs.clear(); }
    for (const id in B) { was.push(B[id].on); B[id].on = ids.includes(id); if (W[id]) W[id].on = B[id].on; }
    const key = r.toFixed(2) + '|' + Object.keys(B).filter((id) => B[id].on), keep = G.navs.get(r), mine = this.navs.get(key); if (mine) G.navs.set(r, mine); else G.navs.delete(r);
    const out = fn(), made = G.navs.get(r); if (made && !mine) { if (this.navs.size >= KEEP) this.navs.delete(this.navs.keys().next().value); this.navs.set(key, made); }
    if (keep) G.navs.set(r, keep); else G.navs.delete(r); let i = 0; for (const id in B) { B[id].on = was[i++]; if (W[id]) W[id].on = B[id].on; } return out;
  }
  _path(ids, x, z, r) { return this._as(ids, r, () => this.G.path(x, z, this.dock.x, this.dock.z, r)); }
  /** 从 (x,z) 回车尾的折线，走不到返回 null。r 人多粗；shut 有人守着、要当成堵住的口；push 推着东西走：窗台半米高推不过去，侧窗一律当成关着 */
  path(x, z, { r = this.T.carry, shut = null, push = false } = {}) { const also = push ? [...arr(shut), ...this.wins] : arr(shut); return this._path(Object.keys(this.bars).filter((id) => this.bars[id].on || also.includes(id)), x, z, r); }
  /** 离那个口的门洞线有几米 */
  gap(id, x, z) { const b = this.bars[id]; return hyp(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1)); }
  /** 人已经在外面了：院子里，或者正踩在哪个出口的门洞里、过了墙中线 */
  outside(x, z) {
    if (this.G.isYard(x, z)) return true;
    for (const id of this.outs) { const e = this.exits[id], dx = x - e.x, dz = z - e.z, n = dx * e.nx + dz * e.nz; if (n > 0.2 && n < 1.5 && Math.abs(dx * e.tx + dz * e.tz) < e.w / 2 + 0.3) return true; }
    return false;
  }

  // ---------------------------------------------------------------- 断哪里
  /**
   * 断这一处合不合规矩：离人够远、真挡得住人、绕得够多又不过分、断了还回得了车。
   * 断出楼的口就守侧窗；断楼里的门先试守正门（新路走窗），不行再守窗。守着的口当成堵住，除非只剩它一个
   * opt：far 离人至少几米　r 人多粗　push 人正推着东西（侧窗走不了）　also [{x,z,r,leave}] 停在外面的大件，断完以后它们不翻窗也得推得到车尾（leave 的只要不压在闸线上）
   * 返回 { cut, guard, shut 脚印要避开的口, open 弹开哪几扇窗, ok, why, len 新路, base 原路, bite 真挡住了几米, path }
   * why 为什么不行：near 离人太近 · lost 本来就没有路 · sealed 断了回不了车 · bite 挡不住人 · short 绕得不够 · long 绕过头（比原路长太多，或者新路太长）· blocked 门洞里停着大件 · stuck 外面的大件推不回来
   */
  judge(cut, x, z, { far = this.T.far, r = this.T.carry, push = false, also = null } = {}) {
    const T = this.T, e = this.exits[cut], W = this.wins, base = pathLen(this._path(W, x, z, r)), bite = pathLen(this._path([cut, ...W], x, z, r)) - base, gap = this.gap(cut, x, z), closed = push ? W : W.filter((w) => !e.opens.includes(w)); let res = null;
    for (const guard of e.guards.length ? e.guards : [null]) {
      const free = this.outs.some((o) => o !== cut && o !== guard && !closed.includes(o)), shut = free ? guard : null, ids = [cut, ...closed, ...arr(shut)], path = this._path(ids, x, z, r), len = pathLen(path);
      const why = gap < far ? 'near' : !(base < 1e6) ? 'lost' : !path ? 'sealed' : bite < T.bite ? 'bite' : len - base < T.longer ? 'short' : len > Math.min(base * T.ratio, T.most) ? 'long' : also?.some((q) => this.gap(cut, q.x, q.z) < (q.r ?? r) + 0.3) ? 'blocked' : also?.some((q) => !q.leave && !this._path([cut, ...W], q.x, q.z, q.r ?? r)) ? 'stuck' : '';
      res = { cut, guard, shut, open: e.opens, ok: !why, why, len, base, bite, path }; if (res.ok) break;
    }
    return res;
  }
  /** 按 order 逐个试，第一个合规矩的；都不行就不断 */
  choose(order, x, z, opt) { for (const id of order) { const j = this.judge(id, x, z, opt); if (j.ok) return j; } return { cut: null, guard: null, shut: null, open: [], ok: false, why: '', len: 0, base: 0, bite: 0, path: null }; }
  /** 合规矩的前 n 处（进场时按镇店货的位置先算好，只给它们建卷闸） */
  pick(order, x, z, n = 2) { const out = []; for (const id of order) if (out.length < n && this.judge(id, x, z, { far: 0 }).ok) out.push(id); return out; }
  /** 卷闸上砸开 w 米宽的洞，洞心尽量对着 (x, z)：碰撞盒换成左右两块。返回洞心 */
  reopen(id, w, x, z) {
    const b = this.bars[id], h = this.exits[id].dir === 'h', a = h ? 'x0' : 'z0', c = h ? 'x1' : 'z1', lo = b[a], hi = b[c], m = hi - lo <= w ? (lo + hi) / 2 : clamp(h ? x : z, lo + w / 2, hi - w / 2);
    const t = (this.twin[id] = this.G.solidBox(b.x0, b.z0, b.x1, b.z1, { tag: b.tag, h: b.h, on: b.on })); b[c] = Math.max(lo, m - w / 2); t[a] = Math.min(hi, m + w / 2); return h ? { x: m, z: this.exits[id].z } : { x: this.exits[id].x, z: m };
  }
}
export function pathLen(p) { if (!p) return Infinity; let n = 0; for (let i = 1; i < p.length; i++) n += hyp(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z); return n; }
/** 推着的东西到了侧窗跟前：窗台挡着，按回屋里（或者院子）这一侧。q { x, z, r }，直接改它。返回真 = 顶上了 */
export function sill(e, q, half = 0.3) {
  const dx = q.x - e.x, dz = q.z - e.z, n = dx * e.nx + dz * e.nz, u = dx * e.tx + dz * e.tz, k = half + q.r; if (Math.abs(u) > e.w / 2 + 0.2 || Math.abs(n) >= k) return false;
  const to = (n > 0 ? k : -k) - n; q.x += e.nx * to; q.z += e.nz * to; return true;
}
/** 点离折线多远 */
export function offPath(p, x, z) {
  let best = Infinity;
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i], dx = b.x - a.x, dz = b.z - a.z, l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l)) : 0;
    best = Math.min(best, hyp(a.x + dx * t - x, a.z + dz * t - z));
  }
  return best;
}
/**
 * 追人的保安该再等几秒进门：沿剩下的路每隔一米看一眼“人几秒到、保安几秒到”，让保安在前 end 米里总比人慢 lag 秒。
 * 这样他总是从身后追上来，而不是在走廊里迎面堵死。field 是从安保门量起的距离场。人已经过了那一段就返回 -Infinity（现在就进）
 */
export function chaserDelay(G, route, field, { vp, vg, end, lag }) {
  let s = 0, late = -Infinity;
  for (let i = 1; i < route.length && s < end; i++) {
    const a = route[i - 1], b = route[i], l = hyp(b.x - a.x, b.z - a.z);
    for (let u = 0; u < l && s + u < end; u += 1) { const d = G.dist(field, a.x + ((b.x - a.x) * u) / l, a.z + ((b.z - a.z) * u) / l); if (d < 1e6) late = Math.max(late, (s + u) / vp - d / vg); }
    s += l;
  }
  return late + lag;
}
