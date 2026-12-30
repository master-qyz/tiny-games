import { expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { resolve } from '../src/client/audio/recipes';
import { createHuman, type HumanExt } from '../src/client/render/models/human';
import { grandOf } from '../src/client/render/models/gear/shells';
import { crests } from '../src/client/render/models/gear/shell-sigil-six';
import { FollowBatch } from '../src/client/render/fx/follow-batch';
import { playUltBurst, updatePins } from '../src/client/render/fx/ult-style';
import type { Kit } from '../src/client/render/fx/kit';
import type { UltGauge } from '../src/shared/data/ult-styles';

vi.mock('../src/client/render/models/human/face', async orig => ({
  ...await orig<typeof import('../src/client/render/models/human/face')>(),
  faceTexture: () => ({ tex: new THREE.Texture(), free() { this.tex.dispose(); } }),
}));

it('34只甲位各有主色与独立铭纹，九片同批', () => {
  expect(Object.keys(crests)).toHaveLength(34);
  expect(new Set(Object.values(crests).map(c => c.path)).size).toBe(34);
  for (const [sp, c] of Object.entries(crests)) {
    const g = grandOf(sp)!;
    expect(g.userData.color).toBe(c.color);
    expect(g.userData.pieces.map((p: { tail: number }) => p.tail).filter((t: number) => t <= 9)).toEqual([1,2,3,4,5,6,7,8,9]);
    expect(g.groups).toHaveLength(0);
    for (const a of Object.values(g.attributes)) expect(a.array.every(Number.isFinite)).toBe(true);
  }
});

for (const sp of ['pebblehog', 'mossbun', 'dewmoth', 'verdantstag', 'cindercub', 'pearlclam', 'inkoct']) {
  const { style } = crests[sp];
  it(style + ' 逐格、满闪、动作收势和退场', async () => {
    const h = createHuman({ hue: 0, hair: 0, skin: 0, robe: 0 }) as HumanExt;
    // 资源尚未到齐时也会隐藏内层，先等人物真正出现再测化墨。
    await vi.waitFor(() => expect(h.root.children[0].visible).toBe(true), { timeout: 5000 });
    const step = (n = 1) => { for (let j = 0; j < n; j++) h.update(1 / 60, { anim: 'idle', speed: 0, t: 0 }); };
    h.setGear({ armor: sp, weapon: 'leafox' }); step(5);
    const w = h.gear('armor')!.wheel!;
    expect(w.root.visible).toBe(false);
    h.setMorph(sp); step(100);
    expect(w.root.visible).toBe(true); expect(w.meshes.filter(m => m.visible).length).toBeLessThanOrEqual(3);
    const cells = w.u.uP.value.slice(0, 9);
    let small = 0;
    for (let i = 0; i <= 9; i++) {
      h.setUltGauge(style, i); step(5);
      expect(cells.filter(c => c.z >= 0)).toHaveLength(i);
      if (i === 6) small = w.u.uTB.value[0].w;
    }
    step(5); expect(cells.every(c => c.z > .8)).toBe(true);
    if (style === 'bloom') expect(w.u.uTB.value[0].w).toBeGreaterThan(small);
    h.anim.ult = { style, t: 0, n: 9 }; h.setUltGauge(style, 0);
    for (let i = 0; i < 55; i++) {
      step(); h.root.updateMatrixWorld(true);
      if (style === 'shadow' && i === 18) expect(h.root.children[0].visible).toBe(false);
      for (const a of [h.anchors.handL, h.anchors.handR]) expect(a.matrixWorld.elements.every(Number.isFinite)).toBe(true);
    }
    if (style === 'shadow') expect(h.root.children[0].visible).toBe(true);
    expect(h.anim.ult).toBeUndefined(); expect(cells.every(c => c.z < 0)).toBe(true);
    h.setMorph(null); step(60); expect(w.root.visible).toBe(false); h.dispose();
  });
  it(style + ' 低档分支、远端减淡与清场', () => {
    const cam = new THREE.Vector3(0, 3, -6), root = new THREE.Group(), follow = new FollowBatch(root, cam);
    const g: UltGauge = { seg: 9, style, pins: [] };
    if (style === 'shadow' || style === 'field') g.anchor = [3, 0, 4];
    if (style === 'field') g.embers = [[2, 3]];
    if (style === 'beat') g.beatTime = .53;
    const p = { x: 0, y: 0, z: 0, rot: .3 }, ents = new Map([1, 2].map(id => [id, { ...p, id, v: {} }]));
    const sfx = vi.fn(), kick = vi.fn();
    let frame!: (dt: number, t: number) => void;
    const k = { cam, root, low: true, follow, time: 1, ctx: { store: { you: 1, solo: true, ents, vit: { peek: () => ({ ultOn: g }) } }, audio: { sfx }, ctl: { kick } },
      ent: (id: number) => ents.get(id), ground: (x: number) => .1 * x, height: () => 1.3,
      add: (_: number, f: typeof frame) => { frame = f; } } as unknown as Kit;
    const mesh = root.children[0] as THREE.Mesh, check = () => {
      follow.flush(); expect(mesh.visible).toBe(true); expect(mesh.renderOrder).toBeLessThan(42);
      expect(mesh.geometry.attributes.position.array.every(Number.isFinite)).toBe(true);
      expect(root.children.filter(c => c.visible).length).toBeLessThanOrEqual(2);
      return mesh.geometry.drawRange.count;
    };
    updatePins(k);
    if (style !== 'brace' && style !== 'bloom') {
      const count = check();
      if (style === 'field') { g.embers = []; updatePins(k); expect(check()).toBeLessThan(count); }
      g.seg = 0; delete g.anchor; delete g.beatTime;
      updatePins(k); follow.flush(); expect(mesh.visible).toBe(false);
    }
    const sample = (src: number, n: number, split: boolean, ok?: boolean) => {
      playUltBurst(k, { ...p, f: 'ultburst', style, src, n, ok, pts: split ? [[3,0,3],[1,0,4],[-2,0,4]] : [[3,0,3]] });
      frame(.016, .52); const count = check();
      frame(.016, .8); check();
      return count;
    };
    const n = style === 'pack' ? 3 : style === 'beat' ? 0 : 9;
    const count = sample(1, n, false); expect(resolve('ult' + style)).toBeTruthy();
    if (style === 'pack') expect(sample(1, 3, true)).toBe(count);
    if (style === 'bloom') expect(sample(1, 6, false)).toBeLessThan(count);
    if (style === 'beat') expect(sample(1, 2, false, false)).toBeLessThan(sample(1, 3, false, true));
    sfx.mockClear(); kick.mockClear(); sample(2, n, false);
    expect(mesh.geometry.attributes.tide.getW(0)).toBeLessThan(.3);
    expect(kick).not.toHaveBeenCalled(); expect(sfx).not.toHaveBeenCalled();
    follow.flush(); expect(mesh.visible).toBe(false); follow.dispose();
  });
}
