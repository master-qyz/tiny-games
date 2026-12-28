// 墙：像剖开的建筑模型。普通墙有踢脚、墙裙镶板、腰线、压顶，墙顶嵌一条深色石板；金库墙是铆接钢板加灯带。
// 门洞两侧立门柱和球灯。碰撞盒在 grid.js 里，这里只管好看，凸出墙面不超过 12cm。
import * as THREE from 'three';
import { Kit } from '../art/kit.js';
import { box, sphere, cyl, lathe } from './lite.js';
import { mix } from './looks.js';
import { TRIAL } from '../trial/flag.js';
import { lowWall } from '../trial/stageArt.js';

/** 按 16m 分块的合并器：一块一个网格，镜头外的整块剔掉 */
export class Chunks {
  constructor(Cls = Kit, size = 16, opt = { ao: 0.2 }) { this.Cls = Cls; this.size = size; this.opt = opt; this.map = new Map(); }
  at(x, z) { const k = Math.floor(x / this.size) + ',' + Math.floor(z / this.size); return this.map.get(k) || this.map.set(k, new this.Cls(this.opt)).get(k); }
  meshes(material, { cast = true } = {}) { return [...this.map.values()].filter((k) => k.pos.length).map((k) => k.mesh(material ? { material, cast } : { cast })); }
}

const BRASS = '#d9a441';
/** @returns { group, globes:[{x,z}] }  globes：球灯位置，light.js 会在下面画一圈暖光 */
export function buildWalls(G, pal, L, bankId, tier) {
  const C = new Chunks(Kit, tier > 1 ? 16 : 18), globes = [], fine = tier > 0, dark = L.dark;
  const body = pal.wall, deep = mix(pal.wall, '#1a1210', bankId === 5 ? 0.86 : 0.42), panel = mix(pal.wall, bankId === 5 ? '#b9a88c' : '#fff0d0', bankId === 5 ? 0.35 : 0.1), rail = pal.trim, top = mix(pal.wall2, '#d8c4a0', 0.25), inset = mix(pal.wall, '#161010', bankId === 5 ? 0.8 : 0.48), upper = pal.wall2, stripe = mix(pal.wall2, pal.wall, 0.14);
  const pale = bankId === 5 ? '#e2d6c0' : mix(pal.wall2, '#ffffff', 0.2), cap5 = bankId === 5 ? '#cfc2a8' : top;
  const steel = mix('#8fa3a2', pal.wall, 0.14), steelD = mix('#46565a', pal.wall, 0.16), steelT = mix('#b9c6c4', pal.wall, 0.08), STEEL = [0.42, 0.55, 0], TUBE = dark ? [0.6, 0, 0] : 'glow', solid = (c) => c !== undefined && c !== ' ' && c !== '#' && c !== '%';
  if (TRIAL) lowWall(G); // 侧窗和正门之间那段外墙压低，别挡住沿墙往车尾跑的人
  for (const w of G.walls) {
    const H = w.dir === 'h', len = H ? w.x1 - w.x0 : w.z1 - w.z0, T = H ? w.z1 - w.z0 : w.x1 - w.x0, cx = (w.x0 + w.x1) / 2, cz = (w.z0 + w.z1) / 2, e = H ? 0 : -0.004, h = w.h;
    // 局部坐标：u 沿墙，v 垂直墙面（横墙 v>0 朝镜头）
    const at = (u, v) => [cx + (H ? u : v), cz + (H ? v : u)], B = (l, ht, t, c, s, u, y, v, b = 0.012, o = null) => { const [x, z] = at(u, v); C.at(x, z).add(box(H ? l : t, ht, H ? t : l, b), c, s, { x, y: y + e, z, ...o }); };
    const faces = H ? [1] : [1, -1], half = T / 2, segs = Math.max(1, Math.round(len / (w.type === '%' ? 2 : 1.12))), sl = len / segs;
    if (w.type === '%') {
      B(len, h - 0.1, T, steel, STEEL, 0, (h - 0.1) / 2, 0, 0.015); B(len + 0.1, 0.2, T + 0.1, steelD, STEEL, 0, 0.1, 0, 0.02);
      for (const f of faces) {
        for (let i = 0; i < segs; i++) { const u = -len / 2 + sl * (i + 0.5); B(sl - 0.14, h - 0.62, 0.05, steelT, STEEL, u, 0.24 + (h - 0.62) / 2, f * half, 0.018); if (fine) for (const a of [-1, 1]) for (const b of [0, 1]) B(0.055, 0.055, 0.03, '#e6ecea', [0.3, 1, 0], u + a * (sl / 2 - 0.15), 0.33 + b * (h - 0.8), f * (half + 0.03), 0); if (i) B(0.09, h - 0.34, 0.1, steelD, STEEL, u - sl / 2, 0.1 + (h - 0.3) / 2, f * half, 0.015); }
        B(len - 0.1, 0.1, 0.07, steelD, STEEL, 0, h - 0.24, f * (half + 0.01), 0.015); B(len - 0.3, 0.035, 0.03, dark ? '#4a3a34' : L.tube, TUBE, 0, h - 0.24, f * (half + 0.045), 0); // 墙顶灯带
      }
      B(len + 0.14, 0.12, T + 0.14, steelT, STEEL, 0, h - 0.05, 0, 0.03); B(len - 0.1, 0.02, T - 0.24, mix('#4f6165', pal.wall, 0.2), [0.6, 0.3, 0], 0, h + 0.012, 0, 0); for (const v of [-1, 1]) B(len - 0.1, 0.022, 0.035, BRASS, 'brass', 0, h + 0.014, v * (half - 0.13), 0);
      continue;
    }
    const waist = w.tall ? 0.95 : h - 0.1;
    B(len, waist, T, body, 'satin', 0, waist / 2, 0, 0.006); B(len + 0.06, 0.18, T + 0.1, deep, 'gloss', 0, 0.09, 0, 0.02); B(len + 0.02, 0.035, T + 0.05, BRASS, 'brass', 0, 0.2, 0, 0.008);
    for (const f of faces) for (let i = 0; i < segs; i++) { const u = -len / 2 + sl * (i + 0.5), ph = waist - 0.4; B(sl - 0.16, ph, 0.05, panel, 'satin', u, 0.27 + ph / 2, f * half, 0.018); if (fine) B(sl - 0.34, ph - 0.18, 0.02, mix(body, '#1a1210', 0.12), 'satin', u, 0.27 + ph / 2, f * (half + 0.018), 0.006); }
    B(len + 0.04, 0.06, T + 0.1, rail, 'gloss', 0, waist - 0.03, 0, 0.02);
    if (w.tall) {
      B(len, h - waist, T - 0.04, upper, 'matte', 0, waist + (h - waist) / 2, 0, 0.004);
      const n = Math.round(len / 0.5); if (fine) for (let i = 0; i < n; i++) if (i & 1) B(0.2, h - waist - 0.24, 0.012, stripe, 'matte', -len / 2 + ((i + 0.5) * len) / n, waist + (h - waist - 0.24) / 2, half - 0.018, 0); // 竖条墙纸
      const np = Math.max(1, Math.round(len / 4.2)); for (let i = 0; i <= np; i++) { const u = Math.max(-len / 2 + 0.24, Math.min(len / 2 - 0.24, -len / 2 + (len * i) / np)); B(0.36, h - 0.12, 0.13, pale, 'satin', u, (h - 0.12) / 2, half, 0.02); B(0.46, 0.3, 0.17, pale, 'satin', u, 0.15, half, 0.025); B(0.46, 0.1, 0.17, BRASS, 'brass', u, h - 0.24, half, 0.02); }
      B(len + 0.08, 0.08, T + 0.1, BRASS, 'brass', 0, h - 0.15, 0, 0.02);
    }
    B(len + 0.14, 0.11, T + 0.16, cap5, 'satin', 0, h - 0.045, 0, 0.035); B(len - 0.06, 0.02, T - 0.2, inset, [0.34, 0, 0], 0, h + 0.012, 0, 0);
    // 开口端：门柱 + 球灯
    const I = (i) => (H ? G.at(i, w.j) : G.at(w.j, i)); for (const [i, s] of [[w.a - 1, -1], [w.b + 1, 1]]) {
      const c = I(i); if (!solid(c) || 'EOX'.includes(c)) continue; const end = H ? (s < 0 ? w.x0 : w.x1) : s < 0 ? w.z0 : w.z1; if (Math.abs(end - (H ? G.X(i) : G.Z(i))) > 1.05) continue; // 墙没有伸到门洞边
      const ph = Math.max(h + 0.1, 1.4), u = s * (len / 2 - 0.33), [x, z] = at(u, 0), k = C.at(x, z), S2 = T + 0.2; k.add(box(0.72, ph, S2, 0.025), pale, 'satin', { x, y: ph / 2, z, ry: H ? 0 : Math.PI / 2 }); k.add(box(0.84, 0.22, S2 + 0.12, 0.03), deep, 'gloss', { x, y: 0.11, z, ry: H ? 0 : Math.PI / 2 }); k.add(box(0.5, ph - 0.62, S2 + 0.03, 0.012), body, 'satin', { x, y: 0.3 + (ph - 0.6) / 2, z, ry: H ? 0 : Math.PI / 2 }); k.add(box(0.86, 0.09, S2 + 0.14, 0.03), cap5, 'satin', { x, y: ph, z, ry: H ? 0 : Math.PI / 2 }); k.add(box(0.78, 0.04, S2 + 0.06, 0.01), BRASS, 'brass', { x, y: ph - 0.09, z, ry: H ? 0 : Math.PI / 2 });
      k.add(lathe([[0, 0], [0.16, 0], [0.13, 0.05], [0.05, 0.08], [0.05, 0.16], [0.1, 0.2], [0, 0.2]], 14, 0.01), BRASS, 'brass', { x, y: ph + 0.045, z }); k.add(sphere(0.17, 14, 10), dark ? '#e9dcc4' : L.globe, dark ? 'gloss' : 'glow', { x, y: ph + 0.38, z, ao: 0 }); k.add(cyl(0.05, 0.02, 0.05, 8, 0.01), BRASS, 'brass', { x, y: ph + 0.56, z });
      globes.push({ x, z });
    }
  }
  const group = new THREE.Group(); group.add(...C.meshes(undefined, { cast: !tier }));
  if (tier) { // 中档以上的墙影由藏在墙芯里的方块投：轮廓一样，省两三万个三角形
    const k = new Kit(); for (const w of G.walls) k.add(new THREE.BoxGeometry(w.x1 - w.x0 - (w.dir === 'h' ? 0.006 : 0.12), w.h - 0.06, w.z1 - w.z0 - (w.dir === 'h' ? 0.12 : 0.006)), body, 'satin', { x: (w.x0 + w.x1) / 2, y: w.h / 2 - 0.02, z: (w.z0 + w.z1) / 2 }); group.add(k.mesh());
  }
  for (const m of group.children) m.name = 'walls'; return { group, globes };
}

/** 金库门洞两侧的重型门框：三级台阶状钢框 + 黄铜箍 + 状态灯。side = ±1 朝向门洞外侧 */
export function vaultJamb(k, x, z, side, h = 1.72) {
  const S = [0.4, 0.6, 0], c = ['#5f7378', '#8b9ea1', '#c3d0d0']; for (let i = 0; i < 3; i++) k.add(box(0.2, h - i * 0.1, 1.5 - i * 0.22, 0.03), c[i], S, { x: x + side * (0.2 - i * 0.12), y: (h - i * 0.1) / 2, z });
  k.add(box(0.5, 0.26, 1.62, 0.04), '#39474b', S, { x: x + side * 0.14, y: 0.13, z }); k.add(box(0.52, 0.12, 1.6, 0.04), BRASS, 'brass', { x: x + side * 0.14, y: h - 0.03, z }); k.add(box(0.36, 0.03, 1.3, 0.01), '#2c383c', [0.5, 0.3, 0], { x: x + side * 0.14, y: h + 0.04, z });
  for (let i = 0; i < 4; i++) { k.add(cyl(0.06, 0.06, 0.05, 12, 0.012), '#e6ecea', [0.25, 1, 0], { x: x - side * 0.03, y: 0.42 + i * 0.32, z: z + 0.36, rz: Math.PI / 2 }); k.add(cyl(0.05, 0.05, 0.03, 10, 0.01), BRASS, 'brass', { x: x + side * 0.16, y: 0.42 + i * 0.32, z: z + 0.755, rx: Math.PI / 2 }); }
}
/** 闸门两侧的导轨柱，顶上一盏警示灯 */
export function gateJamb(k, x, z, side, h = 2.05) { const S = [0.42, 0.55, 0]; k.add(box(0.42, h, 1.2, 0.035), '#5f7378', S, { x: x + side * 0.1, y: h / 2, z }); k.add(box(0.5, 0.24, 1.3, 0.03), '#39474b', S, { x: x + side * 0.1, y: 0.12, z }); k.add(box(0.5, 0.1, 1.28, 0.03), BRASS, 'brass', { x: x + side * 0.1, y: h, z }); for (let i = 0; i < 5; i++) k.add(box(0.3, 0.13, 0.02, 0), i & 1 ? '#2a2422' : '#ffbe34', [0.45, 0, 0], { x: x + side * 0.1, y: 0.42 + i * 0.13, z: z + 0.605, ao: 0 }); k.add(cyl(0.11, 0.11, 0.06, 14, 0.015), '#39474b', S, { x: x + side * 0.1, y: h + 0.08, z }); k.add(sphere(0.085, 12, 8), '#ff5a1c', [0.5, 0, 0.9], { x: x + side * 0.1, y: h + 0.14, z, sy: 0.9 }); }
