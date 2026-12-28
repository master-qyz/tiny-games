// 断路追逐里和“路”有关的算法：三个碰撞盒、断哪里合不合规矩、脚印往哪走、守门的站哪儿。
// 纯逻辑，不碰画面也不碰浏览器，tools/chase.test.mjs 直接在 node 里测。文件顶层只放字面量：开关关着时才能被整份删掉。
import { CUTS, WINDOW } from './map.js';

/** 有人守着的出口要“当成堵住”另算一张寻路网。网按半径缓存，给它们各配一个差一丝的半径就不会和平时的混在一起 */
const ODD = { front: 1e-4, window: 2e-4 };
const hyp = Math.hypot;

export class Ways {
  /** @param G 地图骨架 @param T chase.js 顶上的 TUNE */
  constructor(G, T) {
    this.G = G; this.T = T;
    const bar = (c, on) => G.solidBox(G.X(c.cx0 ?? c.cx) - 1, G.Z(c.cz) - 0.3, G.X(c.cx1 ?? c.cx) + 1, G.Z(c.cz) + 0.3, { tag: 'gate', h: 2.4, on });
    /** 两道卷闸平时收着，侧窗平时关死 */
    this.bars = { front: bar(CUTS.front, false), vault: bar(CUTS.vault, false), window: bar(WINDOW, true) };
    this.dock = { x: G.van.x, z: G.van.rear + 1.4 };
    /** 出口：x 中心、z 墙中线、w 洞宽、in 守门的站哪儿（站在屋里一侧） */
    const exit = (b, k) => ({ x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2, w: b.x1 - b.x0, in: { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 + k } });
    this.exits = { front: exit(this.bars.front, T.post.front), window: exit(this.bars.window, T.post.window), vault: exit(this.bars.vault, 1.5) };
    G.invalidate();
  }
  /** 抱着货从 (x,z) 回车尾的折线，走不到返回 null。shut：有人守着、要当成堵住的那个出口 */
  path(x, z, shut = null) {
    const G = this.G, b = shut ? this.bars[shut] : null, r = this.T.carry; if (!b || b.on) return G.path(x, z, this.dock.x, this.dock.z, r);
    b.on = true; const p = G.path(x, z, this.dock.x, this.dock.z, r + ODD[shut]); b.on = false; return p;
  }
  /** 假设三个碰撞盒是某种样子，算点东西，再恢复原状 */
  _as(front, vault, window, fn) {
    const B = this.bars, f = B.front.on, v = B.vault.on, w = B.window.on; B.front.on = front; B.vault.on = vault; B.window.on = window; this.G.invalidate();
    const r = fn(); B.front.on = f; B.vault.on = v; B.window.on = w; this.G.invalidate(); return r;
  }
  /** 离那道卷闸落下的线有几米 */
  gap(cut, x, z) { const b = this.bars[cut]; return hyp(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1)); }
  /** 断这一处合不合规矩：离人够远、绕得够多又不过分、断了还回得了车。返回 { cut, ok, why, len 新路, base 原路, path } */
  judge(cut, x, z, far = this.T.far) {
    const T = this.T, base = pathLen(this._as(false, false, false, () => this.path(x, z, 'window'))), gap = this.gap(cut, x, z);
    const path = this._as(cut === 'front', cut === 'vault', false, () => this.path(x, z, cut === 'vault' ? 'front' : null)), len = pathLen(path);
    const why = gap < far ? `离人只有 ${gap.toFixed(1)} 米` : !path ? '断了就回不了车' : len - base < T.longer ? `只多绕 ${(len - base).toFixed(1)} 米` : len > base * T.ratio ? `绕了 ${(len / base).toFixed(1)} 倍` : '';
    return { cut, ok: !why, why, len, base, path };
  }
  /** 按这一单指定的断；不合规矩换另一处；都不行就不断。守的总是断了以后还开着的那个出口 */
  choose(want, x, z, far) {
    for (const cut of want === 'front' ? ['front', 'vault'] : ['vault', 'front']) { const j = this.judge(cut, x, z, far); if (j.ok) return { cut, guarded: cut === 'front' ? 'window' : 'front', len: j.len, base: j.base }; }
    return { cut: null, guarded: 'front', len: 0, base: 0 };
  }
}
export function pathLen(p) { if (!p) return Infinity; let n = 0; for (let i = 1; i < p.length; i++) n += hyp(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z); return n; }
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
