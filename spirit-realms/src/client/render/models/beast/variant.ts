/** 异色、异变与首领化：调色矩阵、筋纹、骨骼比例、附加粒子，以及首领的冠饰/金箍/背刺/法轮。 */
import * as THREE from 'three';
import { C, D2R, add, cross, mix, norm, type Col, type V3 } from './kit';
import { bolt, cone, crystal, flame, leaf, ring, tuft, zig, type K } from './parts';
import type { AuraDef, Spr } from './material';
import type { Template } from './build';

/** 异色：hue 色相偏移，sat 饱和，tint/k 给近白、近黑毛色补上的底色 */
export interface Shiny { hue: number; sat: number; tint: string; k: number }
const S = (hue: number, tint: string, k = .5, sat = 1.12): Shiny => ({ hue, sat, tint, k });
const SHINY: Record<string, Shiny> = {
  mossbun: S(-70, '#ffd9a0', .35), leafox: S(-85, '#ffcf80', .3), galehawk: S(150, '#ffd9d0', .35), pebblehog: S(165, '#a8c8ff', .5), dewmoth: S(95, '#ffd0ec', .45), verdantstag: S(-60, '#e8b8ff', .3), cindercub: S(185, '#a8e0ff', .45), magmole: S(170, '#70a8ff', .4), sandviper: S(140, '#a0e8ff', .35), ashvulture: S(175, '#9ab8ff', .5), glassscarab: S(140, '#ffd0e8', .3), magmadon: S(185, '#6aa8ff', .45), snowpaw: S(150, '#ffc4dc', .8), frostowl: S(155, '#ffcf9a', .75), icicrab: S(150, '#ffc8a0', .4), auroray: S(140, '#ffc8e0', .4), yetimp: S(150, '#ffd08a', .7), frostwyrm: S(140, '#ffb8c8', .4), bubblefin: S(110, '#ffe0f0', .3), coralturtle: S(120, '#d8c8ff', .3), voltel: S(130, '#ffb0c0', .3), inkoct: S(-110, '#a0f0ff', .3), pearlclam: S(-130, '#b8e8ff', .5), leviakun: S(145, '#ffd8c0', .3), cloudsheep: S(150, '#ffb8d8', .75), thunderlark: S(120, '#ffe0c0', .3), windkoi: S(185, '#e8f0ff', .2), starbeetle: S(130, '#ffc0d8', .35), pinwheel: S(-120, '#c8e8ff', .4), skyqilin: S(140, '#ffd0d8', .4), soulcat: S(120, '#ff90b8', .45), gravebat: S(-100, '#80d0ff', .35), bonewolf: S(150, '#ffb878', .6), lanternfungus: S(150, '#ffd8b8', .35), mirrorwraith: S(130, '#ffc8d8', .6), ninefox: S(175, '#b8e0ff', .5), gearmouse: S(150, '#c8f0ff', .4), magnetoad: S(-60, '#ffe0a0', .5), dronebee: S(150, '#ff90b0', .3), furnagolem: S(180, '#70c0ff', .4), clockowl: S(150, '#a8b8ff', .75), mechtitan: S(150, '#e8b8ff', .35), chaosmochi: S(60, '#ffd890', .35), phoenixling: S(190, '#b8f0ff', .3), baize: S(140, '#ffd88a', .7), taotiecub: S(-130, '#a0ffe0', .35), jadeserpent: S(150, '#ffd0d8', .4), primordragon: S(165, '#d8e0ff', .4), swordspirit: S(150, '#ffd070', .7), mimicchest: S(165, '#90b8ff', .4), dreamtapir: S(95, '#ffc0b0', .35), voidmantis: S(130, '#ffc070', .4),
};
export const shinyOf = (d: Template['d']): Shiny => SHINY[d.id] ?? S(d.no % 2 ? 140 : -110, '#ffe0b0', .4);
export const SHINY_AURA: AuraDef = { s: 'star', n: 9, size: .1, orbit: .5, rise: .1, r0: .45, r1: .85, h0: .1, h1: 1.2, wob: .7, tw: 1, spin: .8, c: [], add: 1, a: 1 };

export interface Mut { vein: string; base: string; k: number; glow?: number; aura?: [Spr, number, number, Partial<AuraDef>?]; shape?: [RegExp, number, number, number][]; size?: number; fade?: number; cyc?: boolean; dual?: boolean }
const M = (vein: string, base: string, k: number, o: Partial<Mut> = {}): Mut => ({ vein, base, k, ...o });
export const MUTS: Record<string, Mut> = {
  mut_twin: M('#ff8ae6', '#2a1038', .72, { dual: true, aura: ['soul', 6, .17, { orbit: 1.1 }], shape: [[/^head$/, .1, .1, .1], [/^earL|^wingL0/, .22, .22, .22]] }),
  mut_giant: M('#ffb347', '#2c1a1c', .6, { size: 1.14, shape: [[/^chest$/, .16, .14, .1], [/^head$/, -.1, -.1, -.1], [/^(leg.*0|arm.0)$/, .16, .04, .16]] }),
  mut_lightless: M('#8f4bff', '#07050f', .94, { glow: .75, aura: ['wisp', 14, .36, { rise: .3, add: 0, c: ['#1a0a30', '#5a2aa8'] }] }),
  mut_fission: M('#ff6a3a', '#331019', .74, { aura: ['spark', 12, .12, { orbit: 2, tw: 1 }], shape: [[/^(earR|wingR0|armR0|legFR0)$/, .2, .2, .2], [/^head$/, .04, -.04, .04]] }),
  mut_inverse: M('#6affe0', '#221038', .7, { cyc: true, aura: ['ring', 7, .1, { orbit: .9, tw: 1 }] }),
  mut_frenzy: M('#ff2a3c', '#24060c', .8, { glow: 1.35, aura: ['flame', 12, .11, { rise: .7 }], shape: [[/^head$/, .1, .08, .12], [/^chest$/, .08, .06, .02], [/^rear$/, -.08, -.08, 0]] }),
  mut_starmarrow: M('#ffd76a', '#0c1236', .84, { glow: 1.3, aura: ['star', 16, .1, { orbit: .35, tw: 1 }] }),
  mut_phase: M('#9ff4ff', '#1c2450', .62, { fade: .62, glow: 1.25, aura: ['wisp', 9, .3, { rise: .14, c: ['#bff4ff', '#7fa8ff'] }] }),
  mut_greed: M('#ffc72e', '#3a2408', .7, { glow: 1.2, aura: ['ring', 9, .085, { orbit: .8, spin: 2, c: ['#ffd23f', '#fff0a0'] }], shape: [[/^(rear|body)$/, .08, .05, .04]] }),
  mut_perpetual: M('#5ff0ff', '#2c2434', .66, { glow: 1.2, aura: ['gear', 8, .12, { orbit: .9, spin: 2.4 }] }),
  mut_hollow: M('#b05aff', '#0d0716', .82, { aura: ['dot', 14, .06, { orbit: 2.4, r0: .35, r1: .8 }], shape: [[/^chest$/, -.1, -.04, -.04], [/^head$/, .08, .08, .08]] }),
  mut_chorus: M('#ffa6d6', '#33204a', .62, { glow: 1.15, aura: ['note', 9, .11, { rise: .3, orbit: .5 }], shape: [[/^head$/, .08, .08, .08], [/^neck$/, .1, .06, .1]] }),
  mut_rooted: M('#a6ff6a', '#1c2412', .68, { aura: ['leaf', 12, .085, { rise: -.2, orbit: .4, spin: 1.2 }], shape: [[/^(leg.*0)$/, .2, .02, .2], [/^(rear)$/, .08, .06, .06]] }),
};
export const mutOf = (id: string): Mut => MUTS[id] ?? M('#c98aff', '#1c0f2c', .75);

/** 首领化：金箍、项饰、背脊元素刺、额饰。以首领模板的形式并入主网格，不增加绘制调用 */
export const bossDress = (k: K) => {
  const { B, P, an, d } = k, el = d.element, gold: Col = C(el === 'shadow' ? '#8f6bd8' : el === 'ice' || el === 'water' ? '#dcefff' : '#ffcf5a'), lit: Col = mix(P.glow, C('#fff'), .25), u = an.u, r = an.hr;
  const spike = (p: V3, n: V3, l: number, sk: any) => { const o = { sk }; switch (el) { case 'fire': flame(B, p, n, l * 1.25, l * .24, { c0: P.accent, c1: P.glow, c2: lit, fl: l * .07, em: .9, ...o }); break; case 'wood': leaf(B, p, n, norm(cross(n, [0, 0, 1])), l * 1.25, l * .24, { c: P.accent, c1: P.glow, em: .3, bend: .3, ...o }); break; case 'thunder': bolt(B, zig(p, n, norm(cross(n, [1, 0, .2])), l * 1.3, 3), l * .2, [1, 0, 0], { c: lit, c1: P.accent, em: .9, ...o } as any); break; case 'wind': tuft(B, p, n, l * 1.3, l * .17, { c: P.accent, c1: P.glow, em: .4, bend: [0, 0, -.5], fl: l * .05, ...o }); break; case 'rock': cone(B, p, n, l, l * .26, { c: mix(P.main, gold, .3), c1: gold, seg: 5, ...o }); break; default: crystal(B, p, n, l * 1.15, l * .2, { c: mix(P.accent, P.glow, .3), c1: lit, em: .6, ...o }); } };
  for (let i = 0; i < 5; i++) for (const s of [1, -1]) { const q = an.back(.04 + i * .17, s * 26), l = u * (.72 - .09 * i); spike(add(q.p, q.n, -l * .12), norm(add(add(q.n, [s * .5, 0, 0]), [0, .1, -.45])), l, an.bs.skin(q.p)); }
  if (an.neck) { const n = an.neck; ring(B, n.p, n.d, n.r * 1.13, n.r * .13, { c: gold, c1: mix(gold, C('#fff'), .4), b: n.b ?? an.hb, n: 18, seg: 5, em: .15 }); }
  for (const f of an.feet) ring(B, add(f.p, [0, f.r * 1.0, -f.r * .25]), [0, 1, 0], f.r * .95, f.r * .16, { c: gold, c1: lit, b: f.b, n: 12, seg: 4, em: .3 });
  const bh = headTop(k); crystal(B, add(bh.p, bh.n, -r * .05), norm(add(bh.n, [0, .5, .1])), r * .62, r * .12, { c: gold, c1: lit, b: an.hb, em: .7, seg: 6 }); for (const s of [1, -1]) crystal(B, add(bh.p, [s * r * .2, -r * .05, 0]), norm(add(bh.n, [s * .6, .35, 0])), r * .36, r * .08, { c: gold, c1: lit, b: an.hb, em: .5, seg: 5 });
};
const headTop = (k: K) => { const a = 58 * D2R; return k.an.hs.out(k.an.hc, [0, Math.sin(a), Math.cos(a)], k.an.hr * 4); };

/** 首领背后的法轮：双环 + 旋转符刃，单 draw call，几何全局共享 */
let discG: THREE.BufferGeometry | null = null; const VS = /* glsl */`varying vec2 vP; varying vec3 vN2;
#include <fog_pars_vertex>
void main() { vP = position.xy; vec4 mvPosition = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`, FS = /* glsl */`varying vec2 vP; uniform vec3 uA, uB; uniform float uTime, uK;
#include <common>
#include <fog_pars_fragment>
float rg(float r, float a, float w) { return smoothstep(w, w * .35, abs(r - a)); }
void main() { float r = length(vP), a = atan(vP.x, vP.y); float g = rg(r, .93, .022) + rg(r, .8, .012) * .8 + rg(r, .5, .012) * .7; float t = uTime * .35;
 float s = fract((a + t) / 6.2832 * 12.) - .5; g += smoothstep(.34, .28, abs(s)) * smoothstep(.015, .0, abs(abs(r - .865) - .03)) * .9; float s2 = abs(fract((a - t * 1.4) / 6.2832 * 8.) - .5); float ry = smoothstep(.12 * (1. - (r - .5) / .3), .0, s2) * step(.5, r) * step(r, .79); g += ry * .75; float s3 = abs(fract((a + t * .7) / 6.2832 * 24.) - .5); g += smoothstep(.09, .03, s3) * smoothstep(.93, 1.02, r) * smoothstep(1.18, .98, r) * .8;
 float al = clamp(g, 0., 1.) * .85 + .1 * smoothstep(1., .3, r); al *= uK; if (al < .01) discard; gl_FragColor = vec4(mix(uA, uB, clamp(g * .55 + .2 * sin(uTime * 2.), 0., 1.)) * 1.1, al);
#include <fog_fragment>
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
export const bossHalo = (T: { P: Pick<Template['P'], 'accent' | 'glow'> }, time: { value: number }) => {
  discG ??= new THREE.CircleGeometry(1.2, 40); const m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: time, uK: { value: 1 }, uA: { value: T.P.accent.clone().lerp(T.P.glow, .55) }, uB: { value: T.P.glow.clone() } } }), o = new THREE.Mesh(discG, m); o.renderOrder = 2; return o;
};
export const shapeOf = (T: Template, mu: Mut | null): Float32Array | null => { if (!mu?.shape) return null; const v = new Float32Array(T.bones.length * 9); T.bones.forEach((b, i) => { for (const [re, x, y, z] of mu.shape!) if (re.test(b.name)) { v[i * 9 + 6] += x; v[i * 9 + 7] += y; v[i * 9 + 8] += z; } }); return v; };
