import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { styleOf } from '../src/shared/data/ult-styles';
import { resolve } from '../src/client/audio/recipes';
import { createHuman, type HumanExt } from '../src/client/render/models/human';
import { grandOf } from '../src/client/render/models/gear/shells';
import { FollowBatch } from '../src/client/render/fx/follow-batch';
import { drawUltMark, playUltBurst, playUltPin, playUltWave, updatePins } from '../src/client/render/fx/ult-style';
import type { Kit } from '../src/client/render/fx/kit';

// Node 无画布，只替代表情贴图，骨架、穿戴和动画照常更新。
vi.mock('../src/client/render/models/human/face', async importOriginal => ({
  ...await importOriginal<typeof import('../src/client/render/models/human/face')>(),
  faceTexture: () => ({ tex: new THREE.Texture(), free() { this.tex.dispose(); } }),
}));

describe('变身九格', () => {
  for (const sp of ['leafox', 'skyqilin', 'swordspirit', 'mossbun']) it(sp + ' 只在变身出现，计数独立，满格脉动一次', () => {
    const g = grandOf(sp)!, pieces = g.userData.pieces as { tail: number }[];
    const ids = pieces.flatMap((p, i) => p.tail > 0 && p.tail < 10 ? [i] : []);
    expect(ids).toHaveLength(9);
    for (const a of Object.values(g.attributes)) expect(a.array.every(Number.isFinite)).toBe(true);
    const h = createHuman({ hue: 0, hair: 0, skin: 0, robe: 0 }) as HumanExt;
    const step = (n = 1) => { for (let j = 0; j < n; j++) h.update(1 / 60, { anim: 'idle', speed: 0, t: 0 }); };
    h.setGear({ armor: sp, weapon: sp }); step(3);
    const w = h.gear('armor')!.wheel!;
    expect(w.root.visible).toBe(false); h.setMorph(sp); step(88);
    expect(w.root.visible).toBe(true); expect(w.meshes.filter(m => m.visible).length).toBeLessThanOrEqual(3);
    const vs = ids.map(i => w.u.uP.value[i]);
    for (let seg = 0; seg <= 9; seg++) {
      h.setUltGauge(styleOf(sp), seg); step();
      expect(vs.filter(v => v.z >= 0)).toHaveLength(seg);
    }
    step(10); expect(vs.every(v => v.z > .8)).toBe(true);
    for (let j = 0; j < 36; j++) { h.setUltGauge(styleOf(sp), 9); step(); }
    expect(vs.every(v => v.z === 0)).toBe(true);
    if (sp === 'swordspirit') {
      for (let n = 0; n <= 3; n++) { w.pins = n; step(); expect(vs.filter(v => v.x > 0)).toHaveLength(9 - n); }
      w.pins = 0; h.anim.ult = { t: 0, style: 'recall', n: 3 }; step(25);
      expect(vs.filter(v => v.x > 0)).toHaveLength(6);
      step(20); expect(vs.filter(v => v.x > 0)).toHaveLength(9);
    }
    h.setMorph(null); step(60); expect(w.root.visible).toBe(false); h.dispose();
  });
  it('甲位空着跟随领头灵兽，消散后不留假装备', () => {
    const h = createHuman({ hue: 0, hair: 0, skin: 0, robe: 0 }) as HumanExt;
    h.setGear({ weapon: 'skyqilin' }); h.setMorph('skyqilin');
    expect(h.gear('armor')?.wheel?.meshes[0].geometry).toBe(grandOf('skyqilin'));
    h.setMorph(null); expect(h.gear('armor')).toBeNull(); h.dispose();
  });
});

describe('绝技', () => {
  it('光浪、雷印、钉剑、回收和三段爆发共用预警下层的一个批次', () => {
    const root = new THREE.Group(), cam = new THREE.Vector3(2, 2, -5), follow = new FollowBatch(root, cam);
    const frames: ((dt: number, q: number) => void)[] = [], sounds: string[] = [];
    const wheel = { pins: 0 }, p = { id: 1, x: 0, y: 0, z: 0, rot: .2 }, pin = { id: 3, x: 0, y: 0, z: 8 };
    const g = { style: 'recall', seg: 3, pins: [pin] };
    const ents = new Map([[1, { ...p, v: { k: 'player', ult: 'swordspirit', ultOn: g } }], [2, { ...p, id: 2, z: 4, v: { k: 'beast' } }]]);
    let kind = 'sword';
    const k = { root, cam, follow, time: 0, ctx: { store: { you: 1, ents, vit: { peek: () => ({ ultOn: g }) } }, audio: { sfx: (s: string) => sounds.push(s) }, ents: { model: () => ({ gear: () => ({ kind, wheel, pieces: [] }) }) } },
      height: () => 1, side: () => ({ foe: 1 }), ent: (id: number) => ents.get(id), floor: () => 0, ground: () => 0,
      after: () => {}, add: (_: number, f: typeof frames[number]) => frames.push(f) } as unknown as Kit;
    const check = () => {
      follow.flush(); const mesh = root.children[0] as THREE.Mesh;
      expect(mesh.visible).toBe(true); expect(mesh.renderOrder).toBeLessThan(42);
      expect(mesh.geometry.drawRange.count).toBeGreaterThan(0);
      expect(mesh.geometry.attributes.position.array.every(Number.isFinite)).toBe(true);
      expect(root.children).toHaveLength(1);
    };
    updatePins(k); updatePins(k); expect(wheel.pins).toBe(1); check();
    drawUltMark(k, 2, 0, 1, 4, 5); check();
    playUltPin(k, { ...pin, src: 1, f: 'ultpin' }); frames.pop()!(.016, .5); check();
    for (kind of ['sword', 'bow', 'spear', 'hammer']) {
      playUltWave(k, { ...p, src: 1, f: 'ultwave', w: 3, len: 8 }); frames.pop()!(.016, .42); check();
    }
    for (const style of ['nine', 'mark', 'recall'] as const) {
      playUltBurst(k, { ...p, src: 1, f: 'ultburst', style, n: 2, pts: [[0, 0, 8], [1, 0, 6]] });
      const f = frames.pop()!; for (const t of [.13, .35, .48, .65, .78]) { f(.016, t); check(); }
    }
    const before = sounds.slice();
    const kick = vi.fn();
    Object.assign(k.ctx, { ctl: { kick } });
    for (const style of ['nine', 'mark', 'recall'] as const) {
      playUltBurst(k, { ...p, src: 9, f: 'ultburst', style, n: 1, pts: [[0, 0, 8]] });
      frames.pop()!(.016, .44); check();
      const mesh = root.children[0] as THREE.Mesh;
      expect(mesh.geometry.attributes.tide.getW(0)).toBeLessThan(.3);
    }
    expect(kick).not.toHaveBeenCalled();
    expect(sounds).toEqual(before);
    expect(sounds.filter(s => s === 'ultseg')).toHaveLength(1);
    expect(new Set(sounds).size).toBe(6);
    for (const s of sounds) expect(resolve(s)).toBeTruthy();
    follow.flush(); expect(root.children[0].visible).toBe(false); follow.dispose();
  });
});

it('钉剑留下的剑座也算一格，六到九格的亮位和按键一致', () => {
  const h = createHuman({ hue: 0, hair: 0, skin: 0, robe: 0 }) as HumanExt;
  h.setGear({ armor: 'swordspirit' }); h.setMorph('swordspirit');
  const w = h.gear('armor')!.wheel!;
  const pieces = w.meshes[0].geometry.userData.pieces as { tail: number }[];
  for (let i = 0; i < 80; i++) h.update(1 / 60, { anim: 'idle', speed: 0, t: 0 });
  for (let n = 0; n <= 9; n++) {
    h.setUltGauge('recall', n, Math.floor(n / 3));
    h.update(1 / 60, { anim: 'idle', speed: 0, t: 0 });
    const slots = pieces.filter((p, i) => p.tail !== 10 && w.u.uP.value[i].x > 0 && w.u.uP.value[i].z >= 0);
    expect(slots).toHaveLength(n);
  }
  h.anim.ult = { style: 'recall', t: .1, n: 3 }; h.setMorph(null);
  expect(h.anim.ult).toBeUndefined(); expect(w.pins).toBe(0); h.dispose();
});
