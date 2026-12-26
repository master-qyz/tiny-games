// 测试用的简易高度场：岛是圆丘，海床按海域深度铺平，钓点处挖到标称水深。真地形完成后另有一组测试用真的跑。
import type { RegionDef } from '../src/core/types';
import type { HeightField } from '../src/world/api';
export function mockField(r: RegionDef, n = 257): HeightField {
  const size = r.radius * 2.3, x0 = -size / 2, z0 = -size / 2, h = new Float32Array(n * n), sdf = new Float32Array(n * n), isl = r.islands.filter((d) => !d.shownIf);
  const at = (x: number, z: number): [number, number] => {
    let s = 1e9, y = -r.seabed.depth; for (const d of isl) { const a = Math.atan2(z - d.z, x - d.x), R = d.r * (0.86 + 0.14 * Math.sin(a * 3 + d.seed)), D = Math.hypot(x - d.x, z - d.z); s = Math.min(s, D - R); y = Math.max(y, D < R ? d.h * (1 - (D / R) ** 2) : -Math.min(r.seabed.depth, (D - R) * 0.22)); }
    for (const k of r.zones) { const D = Math.hypot(x - k.x, z - k.z) / k.r; if (D < 1 && s > 0) y = Math.min(y, y + (-Math.min(k.depth, 400) - y) * (1 - D * D)); } return [y, s];
  };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const [a, b] = at(x0 + (i / (n - 1)) * size, z0 + (j / (n - 1)) * size); h[j * n + i] = a; sdf[j * n + i] = b; }
  const heightAt = (x: number, z: number) => at(x, z)[0]; return { region: r.id, n, x0, z0, size, h, sdf, heightAt, depthAt: (x, z) => Math.max(0, -heightAt(x, z)) };
}
