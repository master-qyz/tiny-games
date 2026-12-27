import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { LUX, grade, unTone } from '../src/client/render/world/shading';
import { LOOK } from '../src/client/render/world/look';
import { REALMS, WORLDS } from '../src/shared/data/worlds';

describe('出图与空气', () => {
  it('unTone 是出图曲线的反函数：定什么色就显示什么色', () => {
    for (const hex of ['#2f88ea', '#b4e2f6', '#b5dcec', '#ffe8c4', '#1a1248', '#ffffff', '#0d1a1c', '#d99aa8', '#cdeadf']) {
      const want = new THREE.Color(hex), v = unTone(want.clone()), got = new THREE.Color().setRGB(...grade(v.r, v.g, v.b)), a = want.getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace), b = got.getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace);
      for (const k of ['r', 'g', 'b'] as const) expect(Math.abs(a[k] - b[k]), `${hex} ${k}`).toBeLessThan(0.035);
    }
  });
  it('曲线单调、黑仍是黑、白面不发灰', () => {
    let last = -1; for (let x = 0; x <= 4; x += 0.05) { const g = grade(x, x, x)[1]; expect(g).toBeGreaterThanOrEqual(last); last = g; }
    expect(Math.max(...grade(0, 0, 0))).toBeLessThan(0.001); expect(grade(1, 1, 1)[1]).toBeGreaterThan(0.84);
  });
  it('three 的着色片段都打上了补丁（升级 three 后若改了写法，这里先报）', () => {
    const C = THREE.ShaderChunk as Record<string, string>;
    expect(C.tonemapping_pars_fragment).not.toContain('vec3 CustomToneMapping( vec3 color ) { return color; }'); expect(C.lights_fragment_begin).toContain('srSunShade()'); expect(C.lights_lambert_pars_fragment).toContain('smoothstep( -0.14'); expect(C.lights_lambert_pars_fragment).toContain('vec3 irradiance = dotNL * directLight.color;'); expect(C.opaque_fragment).toContain('vSrFog'); expect(C.fog_vertex).toContain('srAir(');
    const u = THREE.UniformsUtils.clone(THREE.ShaderLib.lambert.uniforms); expect(u.srFogP).toBe(LUX.srFogP); expect(u.srShade).toBe(LUX.srShade);
  });
  it('每个世界与秘境都配了光色', () => { for (const w of [...WORLDS, ...REALMS]) expect(LOOK[w.id], w.id).toBeTruthy(); });
});
