/** 外发光：三档画质都有；没人发光就一笔不画；人多有上限；亮度跟着显隐涨落 */
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import type { HumanModel } from '../src/client/contract';
import type { HumanExt } from '../src/client/render/models/human';
import { RISE } from '../src/shared/constants';
import { ELEMENTS } from '../src/shared/types';
import { SPECIES } from '../src/shared/data';

const gx: unknown = new Proxy(function () { /* 画布占位 */ }, { get: () => gx, apply: () => gx, set: () => true }); (globalThis as { document?: unknown }).document ??= { createElement: () => ({ getContext: () => gx }) }; (globalThis as { Path2D?: unknown }).Path2D ??= function () { return gx; };
const { GLOW, Glow, Lamp, SEATS, beamColor, frameOf, seating } = await import('../src/client/render/glow'), { createHuman } = await import('../src/client/render/models/human'), { ghostPal } = await import('../src/client/render/models/gear/ghost');
/** 只记账的假渲染器 */
class Desk { calls: THREE.Object3D[] = []; targets = new Set<THREE.WebGLRenderTarget>(); autoClear = true; private t: THREE.WebGLRenderTarget | null = null; getClearColor = (c: THREE.Color) => c; getClearAlpha = () => 1; setClearColor() {} clear() {} getRenderTarget = () => this.t; setRenderTarget(t: THREE.WebGLRenderTarget | null) { this.t = t; if (t) this.targets.add(t); } render(o: THREE.Object3D) { this.calls.push(o); } get r() { return this as unknown as THREE.WebGLRenderer; } }
const cam = new THREE.PerspectiveCamera(62, 16 / 9, 0.12, 2600); cam.position.set(0, 3.2, -6); cam.lookAt(0, 1.35, 0); cam.updateMatrixWorld();
const lit: InstanceType<typeof Lamp>[] = []; afterEach(() => { while (lit.length) lit.pop()!.dispose(); });
const lamp = (s: THREE.Object3D, x: number, z: number, k = 1) => { const o = new THREE.Group(), h = new THREE.Object3D(); o.position.set(x, 0, z); h.position.y = 1; o.add(h); s.add(o); const l = new Lamp(o, () => h, () => null); l.set(k); lit.push(l); return l; };

describe('外发光的流程', () => {
  it('没人发光：不开画布、不画一笔、四边形不可见；亮起来又熄灭后同样', () => {
    const d = new Desk(), s = new THREE.Scene(), g = new Glow(); s.add(g.group); g.draw(d.r, s, cam); expect(d.calls.length).toBe(0); expect(d.targets.size).toBe(0); expect(g.group.visible).toBe(false);
    const l = lamp(s, 0, 0); g.draw(d.r, s, cam); expect(d.calls.length).toBe(2); expect(g.group.visible).toBe(true); l.set(0); d.calls = []; g.draw(d.r, s, cam); expect(d.calls.length).toBe(0); expect(g.group.visible).toBe(false); expect(l.seat).toBe(-1); g.dispose();
  });
  it('三档画质都接着发光流程，不分档关掉；离屏像素连缩小图不超过四十万', () => {
    const src = readFileSync(new URL('../src/client/render/engine.ts', import.meta.url), 'utf8'); expect(src).toMatch(/if \(!dark\) glow\.draw\(renderer, scene, camera\)/); expect(src).not.toMatch(/glow\.(off|quality)/);
    const d = new Desk(), s = new THREE.Scene(), g = new Glow(); s.add(g.group); const l = lamp(s, 0, 0); g.draw(d.r, s, cam); expect(l.seat).toBe(0); expect(g.used).toBe(1); expect(g.group.visible).toBe(true); let n = 0; for (const t of d.targets) n += t.width * t.height * (t.texture.generateMipmaps ? 4 / 3 : 1); expect(n).toBeLessThan(4e5); g.dispose();
  });
  it('十个人一齐变身：只收下画面上最大的几位，其余改用几何外晕；自己离镜头最近，排在大格', () => {
    const d = new Desk(), s = new THREE.Scene(), g = new Glow(); s.add(g.group); const L = Array.from({ length: 10 }, (_, i) => lamp(s, (i % 5 - 2) * 1.5, 1 + i * 2)), me = lamp(s, 0, -0.5); g.draw(d.r, s, cam); expect(g.used).toBe(SEATS); expect(d.calls.length).toBe(SEATS + 1); expect(me.seat).toBe(0); expect(L.filter(l => l.seat < 0).length).toBe(11 - SEATS); g.dispose();
  });
  it('出画、太远、贴脸、被藏起来、不在这个场景里的都不占格子；半个身子在画外仍然画', () => {
    const d = new Desk(), s = new THREE.Scene(), g = new Glow(); s.add(g.group); lamp(s, 40, 5); lamp(s, 0, 60); lamp(s, 0, -9); lamp(new THREE.Scene(), 0, 0); lamp(s, 0, 0).root.visible = false; g.draw(d.r, s, cam); expect(g.used).toBe(0); lamp(s, 6.8, 0.5); g.draw(d.r, s, cam); expect(g.used).toBe(1); g.dispose();
  });
  it('取景与主镜头对得上：人的中心落在格子正中', () => { const p = new THREE.Vector3(1.4, 1.2, 2), v = frameOf(p, cam)!, n = p.clone().project(cam); expect(v.x).toBeCloseTo(n.x, 5); expect(v.y).toBeCloseTo(n.y, 5); expect(v.w / v.h).toBeCloseTo(1 / cam.aspect, 5); });
  it('坐着的略占便宜，差不多大的两位不会每帧换来换去', () => { const v = (h: number) => ({ x: 0, y: 0, w: h, h, z: 5 }), a = { k: 1, seat: -1 }, b = { k: 1, seat: 0 }; expect(seating([{ l: a, v: v(1.02) }, { l: b, v: v(1) }])[0].l).toBe(b); expect(seating([{ l: a, v: v(1.4) }, { l: b, v: v(1) }])[0].l).toBe(a); });
});

describe('光从哪里来', () => {
  const beams = (h: HumanModel) => { let n = 0; h.root.traverseVisible(o => { if (o.layers.mask === 1 << GLOW) n++; }); return n; }, idle = { anim: 'idle', speed: 0, t: 0 } as const, go = (h: HumanModel, sec: number) => { for (let t = 0; t < sec; t += 1 / 60) h.update(1 / 60, { ...idle }); };
  it('平时只有兵发光，护身散了只余光刃，变身全亮，卸下后熄灭', () => {
    const d = new Desk(), s = new THREE.Scene(), g = new Glow(); s.add(g.group); const sees = () => { g.draw(d.r, s, cam); return g.used; };
    for (const sp of ['leafox', 'voltel']) {
      const h = createHuman({ hue: 160, hair: 0, skin: 0, robe: 0 }, { bust: '' }); h.setGear({ weapon: sp, armor: sp, wing: sp, relic: sp }); s.add(h.root); go(h, 0.5); expect(beams(h), sp + ' 平时').toBe(1); expect(sees()).toBe(1);
      h.reveal('armor', 0.4); go(h, 0.3); const one = beams(h); expect(one, sp + ' 护身').toBeGreaterThan(1); expect(sees()).toBe(1); go(h, 3); expect(beams(h), sp + ' 散了').toBe(1); expect(sees()).toBe(1);
      h.setMorph(sp); go(h, 0.5); expect(beams(h), sp + ' 变身').toBeGreaterThan(one); expect(sees()).toBe(1); h.setMorph(null); go(h, 2); expect(beams(h)).toBe(1); expect(sees()).toBe(1); h.setGear({}); go(h, .5); expect(beams(h)).toBe(0); expect(sees()).toBe(0); h.dispose(); s.remove(h.root);
    } g.dispose();
  });
  it('光刃常驻、幻技、变身逐档增亮放大，通用镀光不占发光画布', () => {
    for (const type of ['sword', 'hammer']) {
      const h = createHuman({ hue: 160, hair: 0, skin: 0, robe: 0 }, { bust: '' }) as HumanExt;
      h.setGear({ weapon: 'leafox', wear: { hand: 'arm_' + type + '_2' } }); go(h, .5);
      const g = h.gear('weapon')!, a = g.pieces[0].inst, open = a.soul!.uOpen;
      const count = +(type === 'sword'), u = a.soul!;
      expect(open.value).toBe(1); expect(beams(h)).toBe(count); expect(g.glow > 0).toBe(!!count);
      const base = u.uGain.value, light = u.uE.value;
      h.reveal('weapon', .3); go(h, .25);
      const cast = open.value, gain = u.uGain.value, beam = u.uE.value;
      expect(cast).toBeGreaterThan(1); expect(gain).toBeGreaterThan(base); expect(beams(h)).toBe(count);
      expect(g.glow > 0).toBe(!!count); if (count) expect(beam).toBeGreaterThan(light);
      expect(a.meshes[0].visible).toBe(true); expect(a.mats[0].u.uDis.value).toBe(0);
      go(h, 3); expect(open.value).toBe(1); expect(beams(h)).toBe(count);
      h.setMorph('leafox'); go(h, .6);
      expect(open.value).toBeGreaterThan(cast); expect(u.uGain.value).toBeGreaterThan(gain); expect(beams(h)).toBe(count);
      if (count) expect(u.uE.value).toBeGreaterThan(beam);
      for (const dt of [.2, .25, 1 / 30, 1 / 60]) {
        h.update(dt, idle); expect(open.value).toBeCloseTo(1.36); expect(u.uGain.value).toBeCloseTo(1.56);
      }
      h.setMorph(null); go(h, 1); expect(open.value).toBe(1); expect(u.uE.value).toBe(light); h.dispose();
    }
  });
  it('工具和收武器同步收刃，空手变身也不添拳套，远景保留光刃', () => {
    const h = createHuman({ hue: 160, hair: 0, skin: 0, robe: 0 }, { bust: '' }) as HumanExt;
    h.setGear({ weapon: 'leafox', wear: { hand: 'arm_sword_3' } }); go(h, .5);
    const a = h.gear('weapon')!.pieces[0].inst;
    for (const state of [{ anim: 'work' }, { anim: 'swim' }, { ride: { seat: 'astride', w: .2, bob: 0, lean: 0, go: 0 } }, { sitting: true }] as const) {
      h.update(.25, { ...idle, ...state }); h.update(.05, { ...idle, ...state });
      expect(a.lights().every(m => !m.visible)).toBe(true); expect(a.soul!.uE.value).toBe(0);
      go(h, .3); expect(a.lights().every(m => m.visible)).toBe(true);
    }
    h.setHold('axe1'); go(h, .5); expect(a.lights().every(m => !m.visible)).toBe(true);
    h.setHold(null); h.far(true); h.update(.25, { ...idle, anim: 'run', speed: 8 });
    expect(a.soul!.uOpen.value).toBe(1); expect(a.meshes.every(m => m.visible)).toBe(true);
    h.setHold('axe1'); go(h, .5); h.setGear({ weapon: 'leafox', wear: { hand: 'arm_bow_3' } });
    h.update(.016, idle); expect(h.gear('weapon')!.pieces[0].inst.lights().every(m => !m.visible)).toBe(true);
    h.setHold(null); go(h, .3);
    h.setGear({ weapon: 'cindercub', wear: {} }); h.setMorph('cindercub'); go(h, .6); expect(h.gear('weapon')).toBeFalsy(); h.dispose();
  });
  it('灵甲一片片合上时各自白闪一下再落稳：变身时靴子先、刃尾后；平常放护身也闪；一开始就在位的不闪', () => {
    const h = createHuman({ hue: 160, hair: 0, skin: 0, robe: 0 }, { bust: '' }) as HumanExt; h.setGear({ weapon: 'leafox', armor: 'leafox', wing: 'leafox' }); const max = (g: 'armor' | 'wing', i: number) => { const x = h.gear(g)!.shells[i]; return Math.max(...x.u.uP.value.map(v => v.z)); }; go(h, 0.5);
    h.reveal('armor', 1); let top = 0; for (let t = 0; t < 0.6; t += 1 / 60) { h.update(1 / 60, { ...idle }); top = Math.max(top, max('armor', 0)); } expect(top).toBeGreaterThan(0.8); expect(max('armor', 0)).toBe(0); go(h, 3);
    h.setMorph('leafox'); const at = { boot: 9, tail: 9 }; for (let t = 0; t < RISE.end; t += 1 / 60) { h.update(1 / 60, { ...idle, rise: { t, at: 0 } }); if (max('wing', 0) > 0.8) at.boot = Math.min(at.boot, t); if (max('armor', 1) > 0.8) at.tail = Math.min(at.tail, t); } expect(at.boot).toBeLessThan(at.tail); expect(at.tail).toBeLessThan(RISE.drop); go(h, 0.3); expect(max('armor', 1)).toBe(0); h.dispose();
  });
  it('灵纹在合甲时各扫一次，常驻放幻技可再扫，回弹不重放', () => {
    const h = createHuman({ hue: 160, hair: 0, skin: 0, robe: 0 }, { bust: '' }) as HumanExt;
    h.setGear({ armor: 'leafox', wing: 'leafox' }); go(h, .5);
    const parts = [...h.gear('armor')!.shells, ...h.gear('wing')!.shells].flatMap(x => x.u.uP.value.slice(0, x.meshes[0].geometry.userData.pieces.length));
    const starts = parts.map(() => 0);
    h.setMorph('leafox');
    for (let i = 0; i < 90; i++) {
      const t = i / 60, prev = parts.map(v => v.w);
      h.update(1 / 60, { ...idle, rise: t < RISE.end ? { t, at: 0 } : undefined });
      parts.forEach((v, j) => { if (v.w > prev[j]) starts[j]++; });
    }
    expect(starts).toEqual(parts.map(() => 1)); expect(parts.every(v => !v.w)).toBe(true);
    h.reveal('armor', .5); go(h, .2); expect(parts.every(v => v.w > .4 && v.w < .6)).toBe(true);
    go(h, .3); expect(parts.every(v => !v.w)).toBe(true); h.dispose();
  });
  it('光色够亮够纯，九种元素两两分得开，暗系也是亮的', () => {
    const C = ELEMENTS.map(e => beamColor(ghostPal(SPECIES.find(s => s.element === e)!.id).beam)); C.forEach((c, i) => { expect(Math.max(c.r, c.g, c.b), ELEMENTS[i]).toBeGreaterThan(0.95); expect(Math.min(c.r, c.g, c.b), ELEMENTS[i]).toBeLessThan(0.3); }); for (let i = 0; i < C.length; i++) for (let j = 0; j < i; j++) expect(Math.hypot(C[i].r - C[j].r, C[i].g - C[j].g, C[i].b - C[j].b), ELEMENTS[i] + ELEMENTS[j]).toBeGreaterThan(0.12);
  });
});
