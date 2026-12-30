import { expect, it, vi } from 'vitest';
import { statSync } from 'node:fs';
import { BLADES } from '../src/shared/data/blades';
import { grandOf, shellOf } from '../src/client/render/models/gear/shells';
import { createGearModel } from '../src/client/render/models/gear';
import { MAX_PIECE } from '../src/client/render/models/gear/shell';
import { Skel } from '../src/client/render/models/human/rig';

const crests = ['pebblehog', 'mossbun', 'dewmoth', 'verdantstag', 'pearlclam', 'inkoct'];
const slots = ['armor', 'wing', 'relic'] as const;
const count = (sp: string, loose: boolean) => [grandOf(sp), ...slots.map(s => shellOf(s, sp, { loose })), shellOf('weapon', sp, { type: 'sword' })]
  .reduce((n, g) => n + (g?.attributes.position.count ?? 0) / 3, 0);

for (const sp of ['skyqilin', 'swordspirit', ...crests]) {
  it(sp + ' 两种身材都用独立灵纹，图集和几何不超预算', () => {
    const sizes = ['', '-half'].map(k => statSync(new URL('../src/client/render/models/gear/' + sp + '-rune' + k + '.png', import.meta.url)).size);
    expect(sizes[0] + sizes[1]).toBeLessThanOrEqual(150000);
    for (const loose of [false, true]) {
      expect(count(sp, loose)).toBeLessThanOrEqual(count('leafox', loose));
      for (const s of slots) {
        const g = shellOf(s, sp, { loose })!, { position, uv, aP, skinWeight } = g.attributes;
        expect(g.userData.pieces.length).toBeLessThanOrEqual(MAX_PIECE);
        expect(g.userData.rune.full).not.toBe(g.userData.rune.half);
        for (const a of Object.values(g.attributes)) expect(a.array.every(Number.isFinite)).toBe(true);
        expect(uv.count).toBe(position.count);
        expect(uv.array.every(x => x >= 0 && x <= 1)).toBe(true);
        const ids: string[] = g.userData.pieces.map((p: { id: string }) => p.id);
        const areas = ids.map(() => 0), points = ids.map(() => new Set<string>());
        for (let i = 0; i < uv.count; i += 3) {
          const u = uv.getX(i), v = uv.getY(i);
          areas[aP.getW(i)] += Math.abs((uv.getX(i + 1) - u) * (uv.getY(i + 2) - v) - (uv.getX(i + 2) - u) * (uv.getY(i + 1) - v));
        }
        expect(areas.every(x => x > 0)).toBe(true);
        for (let i = 0; i < skinWeight.count; i++) {
          const sum = skinWeight.getX(i) + skinWeight.getY(i) + skinWeight.getZ(i) + skinWeight.getW(i);
          points[aP.getW(i)].add([Math.abs(position.getX(i)), position.getY(i), position.getZ(i), uv.getX(i), uv.getY(i)].map(v => Math.round(v * 1e6)).join());
          if (Math.abs(sum - 1) > 1e-5) throw Error('权重丢失 ' + i);
        }
        ids.forEach((id, i) => {
          if (id.endsWith('L')) expect(points[i], id).toEqual(points[ids.indexOf(id.slice(0, -1) + 'R')]);
        });
      }
    }
  });
  it(sp + ' 每种适配兵器都有专属边缘、金铭文和外晕', () => {
    for (const type of BLADES[sp]) {
      const g = shellOf('weapon', sp, { type })!;
      for (const a of Object.values(g.attributes)) expect(a.array.every(Number.isFinite)).toBe(true);
      const { aG, aT } = g.attributes;
      expect(aG.array.includes(-2)).toBe(true);
      expect(Array.from({ length: aT.count }, (_, i) => aT.getY(i)).includes(1)).toBe(true);
    }
  });
  it(sp + ' 发光画布有无空位，每件的主画面绘制遍数都不超过青叶狐', () => {
    const sk = new Skel('f');
    for (const slot of slots) {
      const g = createGearModel(slot, sp, false, sk);
      for (const cheap of [false, true]) for (const rich of [0, 1, 2]) {
        g.shell!.cheap = cheap;
        g.soul(1, 1, .01, rich);
        const meshes = g.shell!.meshes;
        expect(meshes.filter(m => m.visible).length).toBeLessThanOrEqual(rich ? 3 : 2);
        expect(meshes[0].visible).toBe(cheap && rich > 0);
        expect(meshes[2].visible && meshes[3].visible).toBe(true);
      }
      g.dispose();
    }
    sk.skeleton.dispose();
  });
  it(sp + ' 合甲从脚到头，器能单独亮起并收回', () => {
    const sk = new Skel('f'), gears = slots.map(s => createGearModel(s, sp, false, sk)), [a, w, r] = gears;
    expect(w.wing?.style).toBe(sp === 'swordspirit' ? 'board' : 'feet');
    const step = () => gears.forEach(g => g.update(.016, { anim: 'idle', speed: 0, t: 0 }));
    for (const g of gears) { g.soul(1); g.rise(.57); }
    step();
    expect(w.shell!.u.uP.value.some(v => v.x > 0)).toBe(true);
    expect(a.shell!.u.uP.value[0].x).toBe(0);
    for (const g of gears) { g.rise(null); g.soul(0); }
    step();
    for (const g of gears) expect(g.shell!.root.visible).toBe(false);
    r.soul(1); step();
    expect(r.shell!.root.visible).toBe(true);
    expect(r.shell!.level('relic')).toBe(1);
    r.soul(0); step(); expect(r.shell!.root.visible).toBe(false);
    for (const g of gears) g.dispose();
    sk.skeleton.dispose();
  });
}

for (const sp of crests) {
  it(sp + ' 近身各位与变身整套分别核算，两档身材都不能透支青叶狐的三角形数', () => {
    for (const loose of [false, true]) {
      const slot = (id: string, s: 'armor' | 'wing') => shellOf(s, id, { loose })!.attributes.position.count / 3;
      const worn = (id: string) => slot(id, 'armor') + slot(id, 'wing') + grandOf(id)!.attributes.position.count / 3;
      for (const s of ['armor', 'wing'] as const) expect(slot(sp, s)).toBeLessThanOrEqual(slot('leafox', s));
      expect(worn(sp)).toBeLessThanOrEqual(worn('leafox'));
    }
  });
}

it('六套灵甲在甲遁器各用专属环绕轮廓，仍共画一张图集', async () => {
  const { atlas } = await import('../src/client/render/models/gear/orbit-ink');
  const lines = new Set<string>();
  for (const sp of crests) {
    const sk = new Skel('f'), gear = slots.map(s => createGearModel(s, sp, false, sk));
    let i = -1;
    const paths: number[][] = [];
    const pen = new Proxy({}, { get: (_, k) => (...p: number[]) => {
      if (k === 'translate' && p[1] === 96) paths[++i] = [];
      if (k === 'lineTo' || k === 'arc' || k === 'bezierCurveTo') paths[i].push(...p);
    } });
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen }) });
    try {
      const t = atlas(sl => gear.find(g => g.slot === sl));
      expect(paths).toHaveLength(3);
      for (const a of paths) { expect(a.length).toBeGreaterThan(0); lines.add(a.join()); }
      t.dispose();
    } finally {
      vi.unstubAllGlobals();
      for (const g of gear) g.dispose();
      sk.skeleton.dispose();
    }
  }
  expect(lines.size).toBe(18);
});

const bounds = (sp: string, piece: string, grand = false) => {
  const g = grand ? grandOf(sp)! : shellOf('armor', sp)!;
  const index = g.userData.pieces.findIndex((p: { id: string }) => p.id === piece);
  expect(index).toBeGreaterThanOrEqual(0);
  const { position, aP } = g.attributes, x = [], y = [];
  for (let i = 0; i < position.count; i++) if (aP.getW(i) === index) {
    x.push(position.getX(i)); y.push(position.getY(i));
  }
  return { left: Math.max(...x), right: Math.min(...x), low: Math.min(...y), high: Math.max(...y) };
};

it('钟瓦下缘到肩线，双层岩台均有厚度', () => {
  const mouth = bounds('pebblehog', 'brace6', true);
  expect(mouth.low).toBeGreaterThan(1.29);
  expect(mouth.low).toBeLessThan(1.43);
  for (const p of ['pad0L', 'pad1L']) {
    const a = bounds('pebblehog', p);
    expect(a.left - a.right).toBeGreaterThan(.3);
    expect(a.high - a.low).toBeGreaterThan(.11);
  }
});

it('墨章右肩单开、左摆过膝，蜃珠贝肩扇向两侧展开', () => {
  const ids = shellOf('armor', 'inkoct')!.userData.pieces.map((p: { id: string }) => p.id);
  expect(ids).not.toContain('padL');
  expect(bounds('inkoct', 'padR').right).toBeLessThan(-.51);
  expect(bounds('inkoct', 'train').low).toBeLessThan(.45);
  expect(bounds('inkoct', 'flap').low).toBeGreaterThan(.74);
  expect(bounds('pearlclam', 'padL').left).toBeGreaterThan(.51);
});

it('鹿王足焰与城砖共网格，鼓钉只在背鼓上计数', () => {
  expect(shellOf('wing', 'verdantstag')!.attributes.aG.array.includes(-1)).toBe(true);
  for (const s of ['wing', 'armor'] as const) {
    const { aT } = shellOf(s, 'pearlclam')!.attributes;
    for (let i = 0; i < aT.count; i++) if (aT.getX(i) >= 1) throw Error('贴身甲误用九格编号');
  }
  const drum = grandOf('pearlclam')!;
  expect(drum.userData.pieces.map((p: { tail: number }) => p.tail)).toEqual([1,2,3,4,5,6,7,8,9,12]);
});

it('原生环和琵琶也有独立光沿', () => {
  for (const [sp, type] of [['pearlclam', 'ring'], ['inkoct', 'lute']] as const) {
    const { aG, aT } = shellOf('weapon', sp, { type })!.attributes;
    expect(aG.array.includes(-2)).toBe(true);
    expect(Array.from({ length: aT.count }, (_, i) => aT.getY(i))).toContain(1);
  }
});
