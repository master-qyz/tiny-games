/** 俯视图：八个主世界各画一张 400 像素见方的图拼成一张，改地形时自己看一眼。
 * 用法：npx tsx tests/maps.ts <输出.png> [种子=11] [源码目录=本仓库，可指向旧版作对照] */
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';
import type { WorldDef } from '../src/shared/types';
import type { Terrain } from '../src/shared/terrain';

const [out, seed = '11', root] = process.argv.slice(2), src = root ? pathToFileURL(root + '/src/').href : new URL('../src/', import.meta.url).href;
const { WORLDS } = await import(src + 'shared/data/index.ts') as { WORLDS: WorldDef[] }, { createTerrain } = await import(src + 'shared/terrain.ts') as { createTerrain: (d: WorldDef, s: number) => Terrain };
const CELL = 400, COLS = 4, W = CELL * COLS, ROWS = Math.ceil(WORLDS.length / COLS), px = Buffer.alloc(W * CELL * ROWS * 3), SKY = [196, 222, 238], rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
/** 落点颜色：出生白、星门蓝、界主红、祭坛紫、裂门深紫、人物黄、营地橙、夺宝者暗红、遗迹棕、宝箱金、机关青绿、传送石亮青 */
const DOT: Record<string, [number, number[]]> = { spawn: [5, [255, 255, 255]], gate: [4, [80, 160, 255]], boss: [5, [255, 40, 40]], altar: [3, [190, 90, 255]], rift: [3, [120, 40, 200]], npc: [3, [255, 230, 90]], camp: [3, [255, 150, 30]], raider: [3, [140, 20, 20]], ruin: [3, [90, 70, 50]], chest: [2, [255, 200, 0]], lock: [3, [0, 200, 170]], way: [5, [0, 240, 255]] };
const put = (x: number, y: number, c: number[]) => { const k = (y * W + x) * 3; for (let i = 0; i < 3; i++) px[k + i] = Math.max(0, Math.min(255, c[i])); };
WORLDS.forEach((d, i) => {
  const t = createTerrain(d, +seed), G = d.theme.ground, S = Math.max(832, t.size) / CELL, ox = i % COLS * CELL, oy = Math.floor(i / COLS) * CELL, at = (v: number) => Math.round(v / S + CELL / 2);   // 新旧同一比例尺，大小一眼可比
  const C: Record<string, number[]> = { grass: rgb(G.mid), forest: rgb(G.high).map(v => v * 0.72), sand: rgb(G.low), rock: rgb(G.cliff), snow: rgb(G.high), path: rgb(G.path).map(v => v * 1.12), swamp: [70, 110, 100], metal: rgb(G.mid), crystal: [170, 200, 240], lava: [255, 90, 20], water: [60, 130, 190], void: SKY };
  for (let b = 0; b < CELL; b++) for (let a = 0; a < CELL; a++) {
    const x = (a - CELL / 2 + 0.5) * S, z = (b - CELL / 2 + 0.5) * S, h = t.height(x, z), off = Math.max(Math.abs(x), Math.abs(z)) > t.half || (t.void !== null && h <= t.void); if (off) { put(ox + a, oy + b, SKY); continue; }
    if (t.water !== null && h < t.water) { const q = Math.min(1, (t.water - h) / 6); put(ox + a, oy + b, [90 - 60 * q, 180 - 90 * q, 215 - 50 * q]); continue; }
    const dx = (t.height(x + 1.5, z) - t.height(x - 1.5, z)) / 3, dz = (t.height(x, z + 1.5) - t.height(x, z - 1.5)) / 3, l = Math.max(Math.abs(dx), Math.abs(dz)) > 8 ? 0.75 : Math.max(0.35, Math.min(1.5, 1 - (dx + dz) * 0.55)) * (0.86 + Math.max(-0.2, Math.min(0.5, h / 70))); put(ox + a, oy + b, C[t.biome(x, z)].map(v => v * l));
  }
  const dot = (x: number, z: number, r: number, c: number[]) => { const u = at(x), v = at(z); for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const q = Math.hypot(a, b); if (q <= r + 0.3 && u + a >= 0 && v + b >= 0 && u + a < CELL && v + b < CELL) put(ox + u + a, oy + v + b, q > r - 0.8 ? [0, 0, 0] : c); } };
  for (const s of t.solids) if (s.model === 'bridge') for (let z = -s.hz; z <= s.hz; z += S) for (let x = -s.hx; x <= s.hx; x += S) { const u = at(s.x + x), v = at(s.z + z); if (u >= 0 && v >= 0 && u < CELL && v < CELL) put(ox + u, oy + v, [235, 215, 170]); }
  for (const f of t.falls ?? []) dot(f.x, f.z, 1, f.lava ? [255, 120, 40] : [255, 255, 255]); for (const p of t.pois) { const q = DOT[p.kind]; if (q) dot(p.x, p.z, ...q); }
});
const H = CELL * ROWS, raw = Buffer.alloc((W * 3 + 1) * H); for (let y = 0; y < H; y++) px.copy(raw, y * (W * 3 + 1) + 1, y * W * 3, (y + 1) * W * 3);
const chunk = (n: string, b: Buffer) => { const l = Buffer.alloc(4), c = Buffer.alloc(4), body = Buffer.concat([Buffer.from(n), b]); l.writeUInt32BE(b.length); c.writeUInt32BE(crc32(body)); return Buffer.concat([l, body, c]); }, head = Buffer.alloc(13); head.writeUInt32BE(W, 0); head.writeUInt32BE(H, 4); head.set([8, 2], 8);
writeFileSync(out, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
