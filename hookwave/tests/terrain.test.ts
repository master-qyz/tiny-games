// 地形：确定性、港口与地标台地、钓点水深、海域边缘、剧情显隐、耗时。
import { describe, expect, it } from 'vitest';
import { REGION_LIST } from '../src/data/regions';
import { harborPad, landmarkSpot } from '../src/render/land/api';
import type { RegionDef, RegionId } from '../src/core/types';
import { buildField, shown, type LandField } from '../src/world/terrain';

const cache = new Map<string, LandField>(), ms = new Map<string, number>(), reg = (id: RegionId) => REGION_LIST.find((r) => r.id === id)!;
const field = (r: RegionDef, flags: Record<string, number> = {}) => { const k = r.id + JSON.stringify(flags); let f = cache.get(k); if (!f) { const t = cpu(); cache.set(k, (f = buildField(r, flags))); ms.set(k, cpu() - t); } return f; };
const sum = (a: Float32Array) => { let h = 2166136261; const u = new Uint32Array(a.buffer, a.byteOffset, a.length); for (let i = 0; i < u.length; i += 7) h = Math.imul(h ^ u[i]!, 16777619); return h >>> 0; };
/** 圆内按向日葵分布取样 */
const disc = (x: number, z: number, r: number, n: number, f: (x: number, z: number) => number) => Array.from({ length: n }, (_, i) => { const a = i * 2.39996, q = r * Math.sqrt((i + 0.5) / n); return f(x + Math.cos(a) * q, z + Math.sin(a) * q); });
const median = (a: number[]) => [...a].sort((p, q) => p - q)[a.length >> 1]!;

/** 本进程实际用掉的 CPU 毫秒：机器忙时墙钟会虚高，量不出代码快慢 */
const cpu = () => process.cpuUsage().user / 1000;
describe('地形', () => {
  it('同一海域两次生成逐位相同', () => { const r = reg('hush'), a = buildField(r), b = buildField(r); expect(sum(a.h)).toBe(sum(b.h)); expect(sum(a.sdf)).toBe(sum(b.sdf)); a.tiles.forEach((t, i) => expect(sum(t.t)).toBe(sum(b.tiles[i]!.t))); const q = reg('skysea'); expect(sum(buildField(q).h)).toBe(sum(field(q).h)); });
  for (const r of REGION_LIST) describe(r.name, () => {
    it('没有坏数', () => { const f = field(r); for (const a of [f.h, f.sdf, f.g]) for (let i = 0; i < a.length; i += 5) if (!Number.isFinite(a[i])) throw new Error('坏数 ' + i); });
    it('港口台地平整，泊位吃得下水', () => {
      const f = field(r); for (const d of r.islands) { const p = harborPad(d); if (!p || !shown(d, {})) continue;
        const h = disc(p.x, p.z, p.pad * 0.8, 60, d.kind === 'sky' ? f.heightAt : f.groundAt), lo = Math.min(...h), hi = Math.max(...h); expect(hi - lo, d.name + ' 台地起伏').toBeLessThan(0.6); expect(Math.abs(median(h) - p.y), d.name + ' 台地标高').toBeLessThan(0.4);
        const bx = p.x + p.dir[0] * p.berthOut, bz = p.z + p.dir[1] * p.berthOut; expect(Math.max(...disc(bx, bz, 7, 24, f.heightAt)), d.name + ' 泊位水深').toBeLessThan(-2.5); }
    });
    it('地标立在平地上', () => { const f = field(r); for (const o of f.own) { if (!o.lm || o.lm.y <= 0 || !shown(o.def, {}) || o.def.kind === 'sky' || o.def.kind === 'ice') continue; const s = landmarkSpot(o.def), h = disc(s.x, s.z, 8, 30, f.groundAt); expect(Math.max(...h) - Math.min(...h), o.def.name).toBeLessThan(1.6); } });
    it('钓点水深与标注相符', () => { const f = field(r); for (const z of r.zones) { const d = disc(z.x, z.z, z.r * 0.4, 60, (x, y) => -f.heightAt(x, y)).filter((v) => v > 0.3); expect(d.length, z.name + ' 大半是水').toBeGreaterThan(30); const m = median(d) / z.depth; expect(m, `${z.name} 标 ${z.depth} 中位 ${median(d).toFixed(1)}`).toBeGreaterThan(0.8); expect(m, z.name).toBeLessThan(1.25); const c = -f.groundAt(z.x, z.z) / z.depth; expect(c, z.name + ' 中心').toBeGreaterThan(0.75); expect(c, z.name + ' 中心').toBeLessThan(1.3); } });
    it('岩体的面都朝外（翻了面，照见的是内壁，还会整块落进自己的影子）', () => { const f = field(r); for (const o of f.own) o.meshes.forEach((m, i) => { const s = o.monos[i]!, P = m.pos, I = m.idx[0]!; let vol = 0; for (let q = 0; q < I.length; q += 3) { const [a, b, c] = [I[q]! * 3, I[q + 1]! * 3, I[q + 2]! * 3] as const, ux = P[b]! - P[a]!, uy = P[b + 1]! - P[a + 1]!, uz = P[b + 2]! - P[a + 2]!, vx = P[c]! - P[a]!, vy = P[c + 1]! - P[a + 1]!, vz = P[c + 2]! - P[a + 2]!; vol += (uy * vz - uz * vy) * (P[a]! - s.x) + (uz * vx - ux * vz) * P[a + 1]! + (ux * vy - uy * vx) * (P[a + 2]! - s.z); } expect(vol, `${o.id} ${s.kind}`).toBeGreaterThan(0); }); });
    it('海域边缘是开阔深水', () => { const f = field(r); for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2, h = f.heightAt(Math.cos(a) * r.radius * 1.05, Math.sin(a) * r.radius * 1.05); expect(h, `方位 ${i}`).toBeLessThan(-Math.min(12, r.seabed.depth * 0.5)); } });
    it('到岸距离与高度同号', () => { const f = field(r); let bad = 0, n = 0; for (const d of r.islands) if (shown(d, {})) for (const [x, z] of disc(0, 0, 1, 200, () => 0).map((_, i) => { const a = i * 2.4, q = d.r * 1.3 * Math.sqrt(i / 200); return [d.x + Math.cos(a) * q, d.z + Math.sin(a) * q] as const; })) { const s = f.sdfAt(x, z), h = f.heightAt(x, z); if (Math.abs(s) < 9) continue; n++; if (s > 0 !== h <= 0) bad++; } expect(bad / Math.max(1, n)).toBeLessThan(0.03); });
  });
  it('归岛北去：原处只剩一圈浅滩，不露头也不是深海；北冥多出归岛', () => {
    const r = reg('sunny'), d = r.islands.find((i) => i.id === 'home')!, on = field(r), off = field(r, { home_north: 1 }); expect(on.heightAt(d.x, d.z)).toBeGreaterThan(2); expect(off.owners.includes('home')).toBe(false);
    const h = disc(d.x, d.z, d.r * 1.1, 400, off.heightAt); expect(Math.max(...h)).toBeLessThan(-0.6); const shoal = h.filter((v) => v > -4).length / h.length; expect(shoal).toBeGreaterThan(0.15); expect(shoal).toBeLessThan(0.75);
    const n = reg('hush'), hn = n.islands.find((i) => i.id === 'home_n')!; expect(field(n).heightAt(hn.x, hn.z)).toBeLessThan(-100); expect(field(n, { home_north: 1 }).heightAt(hn.x, hn.z)).toBeGreaterThan(2);
  });
  it('单线程生成一片海不超过上限（正式运行在 Worker 里并行）', () => { const worst = Math.max(...ms.values()); expect(ms.size).toBeGreaterThan(8); expect(worst).toBeLessThan(15000); });
});
