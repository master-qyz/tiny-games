import { describe, expect, it } from 'vitest';
import { ahead, intake, moveCmd, preview, reach, spark } from '../src/client/input/array';
import { Store } from '../src/client/state';
import { SPREADS, type ArrayView, type Perch } from '../src/shared/data/attach';
import type { EntView } from '../src/shared/protocol';

const at = (id: number, x: number, def = 'well', sp = 'dewmoth'): EntView =>
  ({ id, k: 'bld', x, y: 0, z: 0, rot: 0, def, hosts: [{ sp, uid: sp }] });
const plot = (id: number, x: number, w = 1, g = .1): EntView =>
  ({ ...at(id, x), k: 'plot', def: 'wheat', hosts: [], data: { w, g } });
const types: Perch[] = ['well', 'scarecrow', 'lamp_paper', 'lamp_stone'];
describe('搬动与铺法预览', () => {
  it.each([...types, 'chest_wood'])('%s 搬起与放下共用镜头落点，取消不带坐标', def => {
    const v = at(12, 3, def), p = ahead(v, Math.PI / 2);
    expect(moveCmd(v, 4)).toEqual({ c: 'carry', id: 12 });
    v.carried = 4;
    expect(p.x).toBeCloseTo(5.2); expect(p.z).toBeCloseTo(0);
    expect(moveCmd(v, 4, p)).toEqual({ c: 'place', ...p });
    expect(moveCmd(v, 4)).toEqual({ c: 'place' });
    expect(moveCmd(v, 3)).toBeUndefined();
  });
  it('不搬田或铜锣，放下静物即刻落地，失败带回原处的原因', () => {
    expect(moveCmd(plot(2, 1), 1)).toBeUndefined();
    expect(moveCmd(at(2, 1, 'brazier'), 1)).toBeUndefined();
    const s = new Store(), v = at(9, 1);
    s.you = 1; s.recv([{ m: 'ents', add: [{ ...v, carried: 1 }] }]); expect(s.carried.value).toBe(9);
    s.recv([{ m: 'ents', upd: [{ ...v, x: 8 }] }]); expect(s.carried.value).toBeUndefined();
    expect(s.ents.get(9)?.x).toBe(8);
    let reason = ''; s.on('toast', m => reason = m.text);
    s.placeWhy = { at: s.now(), reason: '压住了田地' };
    s.recv([{ m: 'toast', text: '这里放不下，已放回原处' }]); expect(reason).toBe('压住了田地，已放回原处');
  });
  it('沿途经过箱子就能吸入，越过两端不能无限延长', () => {
    const a = at(1, 0), b = at(2, 10);
    expect(intake(a, b, { x: 5, z: 3 })).toBe(.5);
    expect(intake(a, b, { x: 5, z: 3.01 })).toBe(Infinity);
    expect(intake(a, b, at(4, 14))).toBe(Infinity);
    expect(intake(a, a, at(5, 2))).toBe(0);
  });
  it.each(types)('%s 半径、点数和聚焦取自 SPREADS，边界也能碰到', k => {
    const v = at(11, 0, k), s = SPREADS[k], r = s.r;
    expect(reach(k)).toEqual({ r, pick: s.pick, focus: s.focus?.r });
    expect(preview(v, v, [v, plot(2, r), plot(3, r + (s.focus?.r ?? 0) + .01), { ...at(4, 1), carried: 1 }]).hits.map(h => h.id)).toEqual([2]);
    expect(preview(v, v, [plot(1, r + .01)]).hits).toEqual([]);
    expect(reach(k, 'pebblehog').r).toBeCloseTo(r * 1.7);
  });
  it('两种灯按用途挑，石灯先选中心再向外溅，青叶狐多点两样', () => {
    const b = at(7, 0, 'lamp_paper'), all = [plot(1, 4, 0), plot(2, 3, .2, 1), plot(3, 5), at(4, 1, 'chest_wood'), { ...at(5, 2, 'ore_copper'), k: 'node' as const }];
    const ids = (sp: string) => preview({ ...b, hosts: [{ sp, uid: '1' }] }, b, all).hits.map(v => v.id);
    expect(ids('dewmoth')).toEqual([1, 2, 4]); expect(ids('voltel')[0]).toBe(3);
    expect(ids('pebblehog')[0]).toBe(5); expect(ids('leafox')[0]).toBe(2);
    expect(ids('magnetoad')).toEqual([5]); expect(ids('cindercub')).toEqual([4, 5, 2]);
    b.hosts!.push({ sp: 'leafox', uid: 's' }); expect(preview(b, b, all).hits).toHaveLength(5);
    const stone = at(8, 0, 'lamp_stone'), { r, focus } = SPREADS.lamp_stone;
    expect(preview(stone, stone, [plot(1, r, 0), plot(2, r + focus!.r - .01), plot(3, r + focus!.r + .01)]).hits.map(v => v.id)).toEqual([1, 2]);
    expect(spark(stone, at(1, 1, 'well', 'voltel'))?.id).toBe('electro');
    expect(spark(stone, b)).toBeUndefined();
  });
});
it('发现按结果去重，保留首次先后，离开对局清空', () => {
  const s = new Store(), a: ArrayView = { steps: [{ sp: 'dewmoth', perch: 'well' }, { sp: 'voltel', perch: 'lamp_paper' }], react: 'electro' };
  const b = { item: 'thunderwheat', steps: a.steps };
  for (const data of [a, b, { ...a, steps: [] }, { ...b, steps: [] }]) s.recv([{ m: 'array', a: data }]);
  expect(s.arrays.value).toEqual([a, b]); s.drop(); expect(s.arrays.value).toEqual([]);
});
