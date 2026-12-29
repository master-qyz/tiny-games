import { describe, expect, it } from 'vitest';
import type { WeaponType } from '../src/shared/types';
import { SPECIES } from '../src/shared/data';
import { bladeOk } from '../src/shared/data/blades';
import { createArm } from '../src/client/render/models/gear';
import { FRAME } from '../src/client/render/models/gear/arms';
import { newEnv } from '../src/client/render/models/gear/anim';

describe('光刃叠在实物外', () => {
  for (const type of Object.keys(FRAME) as WeaponType[]) it(type + ' 保留九代原物，双持也只加一份光', () => {
    const sp = ['leafox', ...SPECIES.map(s => s.id)].find(id => bladeOk(id, type))!;
    expect(sp).toBeTruthy();
    for (let tier = 0; tier < 9; tier++) {
      const plain = createArm(type, tier), lit = createArm(type, tier, sp, tier === 8);
      expect(lit.pieces.length).toBe(plain.pieces.length);
      expect(lit.pieces.flatMap(p => p.inst.meshes).length).toBe(plain.pieces.flatMap(p => p.inst.meshes).length + 1);
      const first = lit.pieces[0].inst, light = first.bp.soul!;
      expect(light.attributes.position.array.every(Number.isFinite)).toBe(true);
      expect(first.soul!.uOpen.value).toBe(1);
      const fx = light.attributes.aFx;
      for (let i = 0; i < fx.count; i++) if (fx.getZ(i) !== 1) expect([type, fx.getZ(i)]).toEqual(['bow', 2]);
      lit.plate(.95); expect(first.soul!.uPlate.value).toBe(0);
      lit.soul(1, 1.45, .014, tier % 3); lit.long(1); lit.grand(true);
      expect(first.soul!.uOpen.value).toBe(1);
      lit.pieces.forEach(({ inst }, i) => {
        const a = plain.pieces[i].inst.bp.solid!, b = inst.bp.solid!;
        for (const k of ['position', 'normal', 'color', 'aFx']) expect(Buffer.from(b.attributes[k].array.buffer).equals(Buffer.from(a.attributes[k].array.buffer)), k).toBe(true);
        expect(Buffer.from(b.index!.array.buffer).equals(Buffer.from(a.index!.array.buffer))).toBe(true);
        expect(inst.meshes[0].visible).toBe(true);
        expect(inst.mats[0].u.uDis.value).toBe(0);
      });
      if (lit.pieces.length > 1) { const left = lit.pieces[1].inst; expect(first.b('twin')!.parent).toBe(left.b('spinX0.8#r') ?? left.root); }
      lit.dispose(); plain.dispose();
    }
  });
  it('弦光跟着上下两半弓弦拉伸', () => {
    const g = createArm('bow', 2, 'leafox'), p = g.pieces[0].inst, e = newEnv(); e.draw = 1;
    g.update(.016, { anim: 'idle', speed: 0, t: 1 }, e);
    for (const n of ['strU', 'strD']) {
      const i = p.bp.bones.findIndex(x => x.name === n);
      for (const m of [p.bp.solid!, p.bp.soul!]) expect(m.attributes.skinIndex.array.includes(i)).toBe(true);
      expect(p.b(n)!.scale.y).toBeGreaterThan(1);
    }
    g.dispose();
  });
  it('不相合只镀元素光，空手不添实物', () => {
    const coat = createArm('hammer', 6, 'leafox'), fist = createArm('fist', 0, 'cindercub', false, { bare: true });
    expect(coat.pieces[0].inst.soul!.uCoat.value).toBe(1);
    expect(fist.pieces.every(p => !p.inst.bp.solid)).toBe(true);
    expect(fist.pieces[0].inst.soul!.uOpen.value).toBe(1);
    coat.dispose(); fist.dispose();
  });
});
