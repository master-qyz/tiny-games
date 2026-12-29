// 解码后会按原料分组、再组装到人物上。这里核对选料规则和传给着色器的三个数。
import test from 'node:test';
import assert from 'node:assert/strict';
import { characterSurface } from '../src/art/characterSurface.js';
import { FINISH, RIM_UNIT } from '../src/data/tune/surfaces.js';
import cat from '../src/art/gpt/catCast2.js';
import glove from '../src/art/gpt/catWear2.js';
import guard from '../src/art/gpt/guardCast3.js';
import hacker from '../src/art/gpt/hackerHead2.js';
import helmet from '../src/art/gpt/swatHead2.js';
import wang from '../src/art/gpt/folk_cast_wang.js';

function check(d, node, mat, want, axis = 0, top = 1) {
  const i = d.mats.indexOf(mat); assert.ok(i >= 0, d.id + ' 没有 ' + mat);
  const p = characterSurface(d, 'face')?.(node, i, axis, top);
  if (!want) return assert.equal(p, undefined);
  const [k, r, s, f] = FINISH[want], [rough, spec, value] = Float32Array.from(p);
  assert.equal(Math.floor(.5 - value), k); assert.ok(Math.abs((-value - k) * RIM_UNIT - f) < 1e-5);
  assert.ok(Math.abs(rough - r) < 1e-6 && Math.abs(spec + s) < 1e-6);
}
test('脸、耳、帽沿、鼻尖和装备按原稿选料，眼镜、金属和面罩仍用原料', () => {
  check(cat, '', 'vinyl ffe2ad', 'flock'); check(cat, 'nose', 'gloss 552b1e', 'snout'); check(cat, 'eye', 'gloss ffb218');
  check(cat, 'hood', 'satin eb3c22', 'cotton'); check(cat, 'tail', 'satin eb3c22', 'flock');
  check(guard, 'ear', 'vinyl dd7f49', 'thin'); check(guard, 'visor', 'gloss 2a2024', 'hide');
  check(hacker, 'lens', 'vinyl 50120d'); check(helmet, 'eye', 'glow 98ffdf'); check(helmet, '', 'smooth 2e3941');
  check(glove, 'mitt', 'vinyl 138988', 'hide'); check(glove, 'gauntlet', 'gold ffb629');
});
test('同一块头上分开认肤色、发卷和发带，远处同料，投影和手里的勺子沿用原稿', () => {
  check(wang, 'nhead', 'vinyl ffbb86', 'skin'); check(wang, 'fhead', 'vinyl fff1cc', 'wool');
  for (const [i, name] of ['hair', 'hairY', 'hairZ'].entries()) check(wang, 'nhead', 'vinyl 462229', name, i);
  check(wang, 'shead', 'vinyl ffbb86'); check(wang, 'nleft', 'vinyl b05b22');
});
test('新街坊按通用部件名和颜色选料，同色鞋底按高度区分', () => {
  const d = { id: 'folk_cast_new', mats: ['vinyl 462229', 'satin ffbb86', 'satin 532f24'] };
  check(d, 'nhead', d.mats[0], 'hair'); check(d, 'farms', d.mats[1], 'skin'); check(d, 'nlegs', d.mats[2], 'canvas');
  check(d, 'nshoes', d.mats[0], 'hide'); check(d, 'nshoes', d.mats[0], 'sole', 0, .03);
});

test('顶点遮蔽只算本体，遮挡越近越暗，换色后通道比例保持不变', async () => {
  const { shadeCast } = await import('../src/art/characterShade.js');
  const patch = (h, end, red) => {
    const pos = [-.01, 0, 0, .01, 0, 0, 0, 0, .02, -.05, h, -.04, .05, h, -.04, 0, h, .07];
    const col = Array.from({ length: 6 }, () => [red, .3, .2]).flat(), nor = [1, 1, 1, -1, -1, -1].flatMap((y) => [0, y, 0]);
    const idx = [0, 2, 1, 3, 4, 5], pbr = [0, 1, 2, 3, 4, 5].flatMap(() => [.8, 0, -1]);
    shadeCast({ pos, nor, col, idx, pbr }, 0, 0, end, end * 3);
    assert.deepEqual(idx, [0, 2, 1, 3, 4, 5]); assert.ok(Math.abs(col[0] / col[1] - red / .3) < 1e-6); return col[0] / red;
  };
  const dim = patch(.06, 6, 1); assert.ok(dim > 0 && dim < patch(.14, 6, 1));
  assert.equal(patch(.06, 3, 1), 1); assert.ok(Math.abs(patch(.06, 6, .42) - dim) < 1e-6);
});
