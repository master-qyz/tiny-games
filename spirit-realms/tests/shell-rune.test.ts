import { expect, it } from 'vitest';
import { buildLeafox } from '../src/client/render/models/gear/shell-leafox';
import { buildLeafoxWheel } from '../src/client/render/models/gear/shell-leafox-wheel';
import { lightArmor } from '../src/client/render/models/gear/shell-light';
import { pick } from '../src/client/render/models/gear/shell';

it('灵纹不越图集，左右甲片和成对刃尾的同一位置共用坐标', () => {
  for (const geo of [...[false, true].flatMap(loose => ['armor', 'step'].map(s => pick(buildLeafox(loose), [s]))), buildLeafoxWheel()]) {
    const { uv, position: p, aP } = geo.attributes, ids: string[] = geo.userData.pieces.map((q: { id: string }) => q.id);
    expect(geo.userData.rune).toBeDefined(); expect(uv.count).toBe(p.count);
    expect(uv.array.every(x => x >= 0 && x <= 1)).toBe(true);
    // 镜像会翻转绕序，按位置和纹理坐标去重
    const points = ids.map(() => new Set<string>()), area = ids.map(() => 0);
    for (let i = 0; i < p.count; i += 3) {
      const u = uv.getX(i), v = uv.getY(i);
      area[aP.getW(i)] += Math.abs((uv.getX(i + 1) - u) * (uv.getY(i + 2) - v) - (uv.getX(i + 2) - u) * (uv.getY(i + 1) - v));
    }
    for (let i = 0; i < p.count; i++) points[aP.getW(i)].add([Math.abs(p.getX(i)), p.getY(i), p.getZ(i), uv.getX(i), uv.getY(i)].map(x => Math.round(x * 1e6)).join());
    ids.forEach((id, i) => {
      if (!/^(orb|floor|arc|spark|hook|sweep)/.test(id)) expect(area[i], id).toBeGreaterThan(0);
      const twin = id.endsWith('L') ? id.slice(0, -1) + 'R' : /^tail[2468]$/.test(id) ? 'tail' + (+id[4] + 1) : '';
      if (twin) expect(points[i], id).toEqual(points[ids.indexOf(twin)]);
    });
  }
  expect(lightArmor('voltel', false).attributes.uv).toBeUndefined();
});

it('九刃展开方向一致，月牙中间留孔，整套三角数在改前的 115% 以内', () => {
  const wheel = buildLeafoxWheel(), { aT, aG, uv } = wheel.attributes;
  const dir = Array.from({ length: 9 }, () => new Set<number>()), gap = dir.map(() => new Set<number>());
  for (let i = 0; i < uv.count; i += 3) {
    const t = aT.getX(i) - 1;
    if (t < 0 || t >= 9 || aG.getY(i)) continue;
    const u = uv.getX(i), v = uv.getY(i);
    dir[t].add(Math.sign((uv.getX(i + 1) - u) * (uv.getY(i + 2) - v) - (uv.getX(i + 2) - u) * (uv.getY(i + 1) - v)));
    // 取金尖中段的所有面，横向中心不能有面跨过去，两侧都要有弧。
    if (aT.getZ(i) > .76 && aT.getZ(i) < .88) {
      const side = [i, i + 1, i + 2].map(k => Math.sign(uv.getX(k) * 512 - 448));
      expect(new Set(side).size).toBe(1); gap[t].add(side[0]);
    }
  }
  for (let i = 0; i < 9; i++) { expect(dir[i].size, '尾刃' + (i + 1)).toBe(1); expect(gap[i]).toEqual(new Set([-1, 1])); }
  expect((buildLeafox(false).attributes.position.count + uv.count) / 3).toBeLessThanOrEqual(5596 * 1.15);
});
