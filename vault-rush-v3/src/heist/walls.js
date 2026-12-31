// 墙：像剖开的建筑模型。普通墙有踢脚、墙裙镶板、腰线、压顶，墙顶嵌一条深色石板；金库墙是铆接钢板加灯带。
// 门洞两侧立门柱和球灯。碰撞盒在 grid.js 里，这里只管好看，凸出墙面不超过 12cm。
import * as THREE from 'three';
import { Kit } from '../art/kit.js';
import { box, sphere, cyl, lathe } from './lite.js';
import { mix } from './looks.js';
import { lowWall } from './chase/stageArt.js';

/** 按 16m 分块的合并器：一块一个网格，镜头外的整块剔掉 */
export class Chunks {
  constructor(Cls = Kit, size = 16, opt = { ao: 0.2 }) { this.Cls = Cls; this.size = size; this.opt = opt; this.map = new Map(); }
  at(x, z) { const k = Math.floor(x / this.size) + ',' + Math.floor(z / this.size); return this.map.get(k) || this.map.set(k, new this.Cls(this.opt)).get(k); }
  meshes(material, { cast = true } = {}) { return [...this.map.values()].filter((k) => k.pos.length).map((k) => k.mesh(material ? { material, cast } : { cast })); }
}

/** 只投影、不出画面。墙芯跟墙一起画的话，它竖着的侧面正对镜头时深度算不准，会从门柱顶、压顶上透出一像素宽的暗竖线，镜头一动就闪 */
const CORE = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); CORE.userData.shared = true;
const BRASS = '#d9a441';
const INSET = { '#': 0.105, '%': 0.1125 }; // 墙顶嵌条（钢墙是外侧那根铜线）离墙面多远：接过来的墙，嵌条正好顶到这里
/**
 * 墙顶嵌条按接头分段。横墙竖墙的碰撞盒在接头处是整段叠着的，嵌条照整面墙铺，竖墙的深色石板和铜线就从横墙底下钻出来：
 * 外沿压顶上露一截黑色短条；叠着的地方只错开两毫米，嵌条竖着的侧面又几乎正对镜头，深度误差比两毫米还大，透上来两三道断断续续的细黑线。
 * 所以被别的墙横着盖住的那段不铺。竖墙让横墙；压低过的横墙（正门旁边）反过来让高的竖墙。
 * @returns [{ w, lo, hi, ja, jb }]  lo / hi 沿墙的起止，ja / jb 起、止那头接在哪面墙上（null = 露在外面的端头）
 */
export function inlays(walls) {
  const cut = (w, by) => {
    const H = w.dir === 'h', [lo, hi, s0, s1] = H ? ['x0', 'x1', 'z0', 'z1'] : ['z0', 'z1', 'x0', 'x1']; let list = [{ w, lo: w[lo], hi: w[hi], ja: null, jb: null }];
    for (const o of by) if (o.h > w.h - 0.02 && o[s0] < w[s0] + 0.01 && o[s1] > w[s1] - 0.01) list = list.flatMap((s) => {
      const a = o[lo], b = o[hi], over = Math.abs(o.h - w.h) < 0.02 ? INSET[o.type] : 0; if (b <= s.lo || a >= s.hi) return [s]; // 一样高：伸过压顶，顶到它的嵌条；更高：到墙面为止
      const out = []; if (a - s.lo > 0.05) out.push({ ...s, hi: a + over, jb: o }); if (s.hi - b > 0.05) out.push({ ...s, lo: b - over, ja: o }); return out;
    });
    return list;
  };
  const h = walls.filter((w) => w.dir === 'h'), v = walls.filter((w) => w.dir === 'v'); return [...v.flatMap((w) => cut(w, h)), ...h.flatMap((w) => cut(w, v.filter((o) => o.h > w.h + 0.02)))];
}
/** 一条嵌条：压在墙顶上的底面、顶着别的嵌条的端头、两边埋在铜线里的侧面（sunk）都看不见，不建 */
function strip(l, ht, t, H, ja, jb, sunk) {
  const g = new THREE.BoxGeometry(H ? l : t, ht, H ? t : l), hide = [3, ja && (H ? 1 : 5), jb && (H ? 0 : 4), ...(sunk ? (H ? [4, 5] : [0, 1]) : [])], I = g.index.array; g.setIndex([...I].filter((_, i) => !hide.includes((i / 6) | 0))); return g; // 六个面的次序：+x -x +y -y +z -z
}
/** 方块有一头埋在别的东西里：那头的端面连同倒角都不建（ja 小的一头，jb 大的一头） */
function blunt(g, ax, ja, jb) {
  if (!ja && !jb) return g; const P = g.attributes.position, get = (i) => P['get' + ax.toUpperCase()](i), I = g.index ? [...g.index.array] : [...Array(P.count).keys()], out = []; g.computeBoundingBox(); const m = (g.boundingBox.min[ax] + g.boundingBox.max[ax]) / 2;
  for (let i = 0; i < I.length; i += 3) { const s = [0, 1, 2].map((j) => get(I[i + j]) - m); if (!(ja && s.every((v) => v < 0)) && !(jb && s.every((v) => v > 0))) out.push(I[i], I[i + 1], I[i + 2]); }
  g.setIndex(out); return g;
}
/** @returns { group, globes:[{x,z}] }  globes：球灯位置，light.js 会在下面画一圈暖光 */
export function buildWalls(G, pal, L, skin, tier, size = tier > 1 ? 16 : 18) {
  const C = new Chunks(Kit, size), globes = [], fine = tier > 0, dark = L.dark;
  const body = pal.wall, deep = mix(pal.wall, '#1a1210', skin === 5 ? 0.86 : 0.42), panel = mix(pal.wall, skin === 5 ? '#b9a88c' : '#fff0d0', skin === 5 ? 0.35 : 0.1), rail = pal.trim, top = mix(pal.wall2, '#d8c4a0', 0.25), inset = mix(pal.wall, '#161010', skin === 5 ? 0.8 : 0.48), upper = pal.wall2, stripe = mix(pal.wall2, pal.wall, 0.14);
  const pale = skin === 5 ? '#e2d6c0' : mix(pal.wall2, '#ffffff', 0.2), cap5 = skin === 5 ? '#cfc2a8' : top;
  const steel = mix('#8fa3a2', pal.wall, 0.14), steelD = mix('#46565a', pal.wall, 0.16), steelT = mix('#b9c6c4', pal.wall, 0.08), STEEL = [0.42, 0.55, 0], TUBE = dark ? [0.6, 0, 0] : 'glow', solid = (c) => c !== undefined && c !== ' ' && c !== '#' && c !== '%';
  lowWall(G); // 开了侧窗的图：侧窗和正门之间那段外墙压低，别挡住沿墙往车尾跑的人
  const lay = inlays(G.walls);
  for (const w of G.walls) {
    const H = w.dir === 'h', len = H ? w.x1 - w.x0 : w.z1 - w.z0, T = H ? w.z1 - w.z0 : w.x1 - w.x0, cx = (w.x0 + w.x1) / 2, cz = (w.z0 + w.z1) / 2, e = (H ? 0 : -0.004) - (w.type === '%' ? 0.002 : 0), h = w.h; // e：横墙竖墙、普通墙钢墙的压顶各错开两毫米，接头处两种颜色不闪
    // 局部坐标：u 沿墙，v 垂直墙面（横墙 v>0 朝镜头）
    const at = (u, v) => [cx + (H ? u : v), cz + (H ? v : u)], B = (l, ht, t, c, s, u, y, v, b = 0.012, hide = 0) => { const [x, z] = at(u, v), g = box(H ? l : t, ht, H ? t : l, b); C.at(x, z).add(hide ? blunt(g, 'y', true, hide > 1) : g, c, s, { x, y: y + e, z }); }; // hide：1 = 底面埋在踢脚里，2 = 顶面也埋着
    /** 墙顶通长的一条，露在外面的端头缩进 d */
    const line = (ht, t, c, s, y, v, d, sunk) => { for (const p of lay) if (p.w === w) { const a = p.lo + (p.ja ? 0 : d), b = p.hi - (p.jb ? 0 : d); if (b - a > 0.02) C.at(cx, cz).add(strip(b - a, ht, t, H, p.ja, p.jb, sunk), c, s, { x: H ? (a + b) / 2 : cx + v, y: y + e, z: H ? cz + v : (a + b) / 2 }); } };
    /** 压顶：露在外面的端头伸出 d；接着别的墙的那头只到人家墙面为止，藏在人家的压顶里。整条穿过去的话，侧面正对镜头，会在横墙的深色嵌条上透出一串浅色的点 */
    const cap = (d, ht, t, c, s, y, b) => { for (const p of lay) if (p.w === w) {
      const over = (o) => (Math.abs(o.h - h) < 0.02 ? INSET[o.type] : 0), a = p.lo + (p.ja ? over(p.ja) : -d), z = p.hi - (p.jb ? over(p.jb) : -d); if (z - a < 0.02) continue;
      const u = (a + z) / 2, x = H ? u : cx, o = H ? cz : u; C.at(x, o).add(blunt(box(H ? z - a : t, ht, H ? t : z - a, b), H ? 'x' : 'z', p.ja, p.jb), c, s, { x, y: y + e, z: o });
    } };
    const faces = H ? [1] : [1, -1], half = T / 2, segs = Math.max(1, Math.round(len / (w.type === '%' ? 2 : 1.12))), sl = len / segs;
    if (w.type === '%') {
      B(len, h - 0.1, T, steel, STEEL, 0, (h - 0.1) / 2, 0, 0.015, 1); B(len + 0.1, 0.2, T + 0.1, steelD, STEEL, 0, 0.1, 0, 0.02);
      for (const f of faces) {
        for (let i = 0; i < segs; i++) { const u = -len / 2 + sl * (i + 0.5); B(sl - 0.14, h - 0.62, 0.05, steelT, STEEL, u, 0.24 + (h - 0.62) / 2, f * half, 0.018); if (fine) for (const a of [-1, 1]) for (const b of [0, 1]) B(0.055, 0.055, 0.03, '#e6ecea', [0.3, 1, 0], u + a * (sl / 2 - 0.15), 0.33 + b * (h - 0.8), f * (half + 0.03), 0); if (i) B(0.09, h - 0.34, 0.1, steelD, STEEL, u - sl / 2, 0.1 + (h - 0.3) / 2, f * half, 0.015); }
        B(len - 0.1, 0.1, 0.07, steelD, STEEL, 0, h - 0.24, f * (half + 0.01), 0.015); B(len - 0.3, 0.035, 0.03, dark || !L.tube ? '#4a3a34' : L.tube, TUBE, 0, h - 0.24, f * (half + 0.045), 0); // 墙顶灯带
      }
      cap(0.07, 0.12, T + 0.14, steelT, STEEL, h - 0.05, 0.03); line(0.02, T - 0.24, mix('#4f6165', pal.wall, 0.2), [0.6, 0.3, 0], h + 0.012, 0, 0.05, true); for (const v of [-1, 1]) line(0.022, 0.035, BRASS, 'brass', h + 0.014, v * (half - 0.13), 0.05);
      continue;
    }
    const waist = w.tall ? 0.95 : h - 0.1;
    B(len, waist - 0.004, T, body, 'satin', 0, waist / 2 - 0.002, 0, 0.006, 2); B(len + 0.06, 0.18, T + 0.1, deep, 'gloss', 0, 0.09, 0, 0.02); B(len + 0.02, 0.035, T + 0.05, BRASS, 'brass', 0, 0.2, 0, 0.008);
    for (const f of faces) for (let i = 0; i < segs; i++) { const u = -len / 2 + sl * (i + 0.5), ph = waist - 0.4; B(sl - 0.16, ph, 0.05, panel, 'satin', u, 0.27 + ph / 2, f * half, 0.018); if (fine) B(sl - 0.34, ph - 0.18, 0.02, mix(body, '#1a1210', 0.12), 'satin', u, 0.27 + ph / 2, f * (half + 0.018), 0.006); }
    B(len + 0.04, 0.06, T + 0.1, rail, 'gloss', 0, waist - 0.03, 0, 0.02);
    if (w.tall) {
      B(len, h - waist, T - 0.04, upper, 'matte', 0, waist + (h - waist) / 2, 0, 0.004);
      const n = Math.round(len / 0.5); if (fine) for (let i = 0; i < n; i++) if (i & 1) B(0.2, h - waist - 0.24, 0.012, stripe, 'matte', -len / 2 + ((i + 0.5) * len) / n, waist + (h - waist - 0.24) / 2, half - 0.018, 0); // 竖条墙纸
      const np = Math.max(1, Math.round(len / 4.2)); for (let i = 0; i <= np; i++) { const u = Math.max(-len / 2 + 0.24, Math.min(len / 2 - 0.24, -len / 2 + (len * i) / np)); B(0.36, h - 0.12, 0.13, pale, 'satin', u, (h - 0.12) / 2, half, 0.02); B(0.46, 0.3, 0.17, pale, 'satin', u, 0.15, half, 0.025); B(0.46, 0.1, 0.17, BRASS, 'brass', u, h - 0.24, half, 0.02); }
      B(len + 0.08, 0.08, T + 0.1, BRASS, 'brass', 0, h - 0.15, 0, 0.02);
    }
    cap(0.07, 0.11, T + 0.16, cap5, 'satin', h - 0.045, 0.035); line(0.02, T - 0.2, inset, [0.34, 0, 0], h + 0.012, 0, 0.03);
    // 开口端：门柱 + 球灯
    const I = (i) => (H ? G.at(i, w.j) : G.at(w.j, i)); for (const [i, s] of [[w.a - 1, -1], [w.b + 1, 1]]) {
      const c = I(i); if (!solid(c) || 'EOX'.includes(c)) continue; const end = H ? (s < 0 ? w.x0 : w.x1) : s < 0 ? w.z0 : w.z1; if (Math.abs(end - (H ? G.X(i) : G.Z(i))) > 1.05) continue; // 墙没有伸到门洞边；下面门柱上那块嵌板只建露在外面的正反两面，两侧埋在柱子里，正对镜头时会透到柱帽上来
      const ph = Math.max(h + 0.1, 1.4), u = s * (len / 2 - 0.33), [x, z] = at(u, 0), k = C.at(x, z), S2 = T + 0.2; k.add(box(0.72, ph, S2, 0.025), pale, 'satin', { x, y: ph / 2, z, ry: H ? 0 : Math.PI / 2 }); k.add(box(0.84, 0.22, S2 + 0.12, 0.03), deep, 'gloss', { x, y: 0.11, z, ry: H ? 0 : Math.PI / 2 }); k.add(blunt(box(0.5, ph - 0.62, S2 + 0.03, 0.012), 'x', true, true), body, 'satin', { x, y: 0.3 + (ph - 0.6) / 2, z, ry: H ? 0 : Math.PI / 2 }); k.add(box(0.86, 0.09, S2 + 0.14, 0.03), cap5, 'satin', { x, y: ph, z, ry: H ? 0 : Math.PI / 2 }); k.add(box(0.78, 0.04, S2 + 0.06, 0.01), BRASS, 'brass', { x, y: ph - 0.09, z, ry: H ? 0 : Math.PI / 2 });
      k.add(lathe([[0, 0], [0.16, 0], [0.13, 0.05], [0.05, 0.08], [0.05, 0.16], [0.1, 0.2], [0, 0.2]], 14, 0.01), BRASS, 'brass', { x, y: ph + 0.045, z }); k.add(sphere(0.17, 14, 10), dark ? '#e9dcc4' : L.globe, dark ? 'gloss' : 'glow', { x, y: ph + 0.38, z, ao: 0 }); k.add(cyl(0.05, 0.02, 0.05, 8, 0.01), BRASS, 'brass', { x, y: ph + 0.56, z });
      globes.push({ x, z });
    }
  }
  const group = new THREE.Group(); group.add(...C.meshes(undefined, { cast: !tier }));
  if (tier) { // 中档以上的墙影由藏在墙芯里的方块投：轮廓一样，省两三万个三角形
    const k = new Kit(); for (const w of G.walls) k.add(new THREE.BoxGeometry(w.x1 - w.x0 - (w.dir === 'h' ? 0.006 : 0.12), w.h - 0.06, w.z1 - w.z0 - (w.dir === 'h' ? 0.12 : 0.006)), body, 'satin', { x: (w.x0 + w.x1) / 2, y: w.h / 2 - 0.02, z: (w.z0 + w.z1) / 2 }); group.add(k.mesh({ material: CORE }));
  }
  for (const m of group.children) m.name = 'walls'; return { group, globes };
}

/** 金库门洞两侧的重型门框：三级台阶状钢框 + 黄铜箍 + 状态灯。side = ±1 朝向门洞外侧 */
export function vaultJamb(k, x, z, side, h = 1.72) {
  const S = [0.4, 0.6, 0], c = ['#5f7378', '#8b9ea1', '#c3d0d0']; for (let i = 0; i < 3; i++) k.add(box(0.2, h - i * 0.1, 1.5 - i * 0.22, 0.03), c[i], S, { x: x + side * (0.2 - i * 0.12), y: (h - i * 0.1) / 2, z });
  k.add(box(0.5, 0.26, 1.62, 0.04), '#39474b', S, { x: x + side * 0.14, y: 0.13, z }); k.add(box(0.52, 0.12, 1.6, 0.04), BRASS, 'brass', { x: x + side * 0.14, y: h - 0.03, z }); k.add(box(0.36, 0.03, 1.3, 0.01), '#2c383c', [0.5, 0.3, 0], { x: x + side * 0.14, y: h + 0.04, z });
  for (let i = 0; i < 4; i++) { k.add(cyl(0.06, 0.06, 0.05, 12, 0.012), '#e6ecea', [0.25, 1, 0], { x: x - side * 0.03, y: 0.42 + i * 0.32, z: z + 0.36, rz: Math.PI / 2 }); k.add(cyl(0.05, 0.05, 0.03, 10, 0.01), BRASS, 'brass', { x: x + side * 0.16, y: 0.42 + i * 0.32, z: z + 0.755, rx: Math.PI / 2 }); }
}
