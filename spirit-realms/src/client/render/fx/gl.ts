/** 特效公共 GL 资源：共享 uniform、调色板、噪声贴图、着色器片段。所有批次输出预乘 alpha，同一 draw call 内可混用加色与普通混合。 */
import * as THREE from 'three';
import type { Element } from '../../../shared/types';
import { ELEMENTS } from '../../../shared/types';
import { ELEMENT_INFO } from '../../../shared/data/elements';
import { hash2 } from '../../../shared/math';

/** 一组配色：m 主色 s 亮色 d 暗色（线性空间），i 为调色板下标 */
export interface Col { i: number; m: THREE.Color; s: THREE.Color; d: THREE.Color }
const TRI: [string, string, string][] = [
  ...ELEMENTS.map(e => [ELEMENT_INFO[e].color, ELEMENT_INFO[e].soft, ELEMENT_INFO[e].dark] as [string, string, string]),
  ['#ffc83a', '#fff2b0', '#9a5a10'],   // 9 金
  ['#dfe8ee', '#ffffff', '#6d7f8c'],   // 10 白银/钢
  ['#ff4a3c', '#ffb09a', '#7a1010'],   // 11 敌警红
  ['#6fe08a', '#d8ffd0', '#1f7a45'],   // 12 治疗绿
  ['#ff5a1a', '#ffd070', '#3a120a'],   // 13 熔岩
  ['#cfdde2', '#f6fbfc', '#74868e'],   // 14 蒸汽/烟
  ['#ff8fd8', '#ffe0f6', '#7a3a9a'],   // 15 梦粉
  ['#9aa3a8', '#d5dadc', '#4a5054'],   // 16 时停灰
  ['#ffb0c8', '#ffe8ee', '#b04a70'],   // 17 花粉
  ['#d9b27a', '#f2dcae', '#7a5a34'],   // 18 沙土
  ['#5a4a9a', '#9a88dc', '#140c2c'],   // 19 墨
];
// 元素主色在加色叠加时偏灰，特效用的主色略提纯
const FXC: Partial<Record<Element, [string, string, string]>> = { fire: ['#ff5a1c', '#ffcb70', '#7a1a08'], water: ['#2590ff', '#a5e2ff', '#0c3a86'], ice: ['#6fdcff', '#eafbff', '#2577a8'], thunder: ['#a070ff', '#ecdcff', '#43209a'], wind: ['#4be0a8', '#d8fff0', '#187a5a'], wood: ['#74cc3c', '#e0f8b0', '#2c661a'], rock: ['#d8963a', '#f8dc9a', '#6a4418'], shadow: ['#8a3ce0', '#d8b0ff', '#1c0a38'], light: ['#ffc53a', '#fff3cc', '#b0690c'] };
ELEMENTS.forEach((e, i) => { if (FXC[e]) TRI[i] = FXC[e]!; });
export const PAL_N = 32;
const mk = (t: [string, string, string], i: number): Col => ({ i, m: new THREE.Color(t[0]), s: new THREE.Color(t[1]), d: new THREE.Color(t[2]) });
export const COLS: Col[] = TRI.map(mk);
export const EC = Object.fromEntries(ELEMENTS.map((e, i) => [e, COLS[i]])) as Record<Element, Col>;
export const GOLD = COLS[9], STEEL = COLS[10], RED = COLS[11], HEAL = COLS[12], LAVA = COLS[13], STEAM = COLS[14], DREAM = COLS[15], GREY = COLS[16], PINK = COLS[17], SAND = COLS[18], INK = COLS[19];
while (COLS.length < PAL_N) COLS.push(mk(['#ffffff', '#ffffff', '#888888'], COLS.length));
/** 任意十六进制颜色（反应、灵兽主题色）：占用最后 12 个轮换槽，带缓存 */
const dyn = new Map<string, Col>(); let dynAt = 20;
export function colOf(hex: string): Col {
  let c = dyn.get(hex); if (c && COLS[c.i] === c) return c; const m = new THREE.Color(hex), i = dynAt; dynAt = dynAt >= PAL_N - 1 ? 20 : dynAt + 1;
  c = { i, m, s: m.clone().lerp(new THREE.Color('#ffffff'), 0.6), d: m.clone().multiplyScalar(0.28) }; COLS[i] = c; dyn.set(hex, c); syncPal(); return c;
}
const pal = Array.from({ length: PAL_N * 3 }, () => new THREE.Vector3());
function syncPal() { COLS.forEach((c, i) => { pal[i * 3].set(c.m.r, c.m.g, c.m.b); pal[i * 3 + 1].set(c.s.r, c.s.g, c.s.b); pal[i * 3 + 2].set(c.d.r, c.d.g, c.d.b); }); }
syncPal();

export const U = {
  uFollow: { value: 1 }, uTime: { value: 0 }, uNoise: { value: null as THREE.Texture | null }, uPal: { value: pal }, uSun: { value: new THREE.Vector3(0.4, 0.8, 0.3) }, uDay: { value: 1 },
  uFog: { value: new THREE.Color() }, uFogR: { value: new THREE.Vector3(1e5, 1e6, 0) }, uAspect: { value: 1.6 },
  /** 遮挡淡出：单位屏幕椭圆(中心, 1/半径)、(视深, 强度)；uNear=主角到镜头的距离，0 关闭 */
  uSpot: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, uSpotE: { value: Array.from({ length: 8 }, () => new THREE.Vector2()) }, uNear: { value: 0 }, uRes: { value: new THREE.Vector2(960, 540) },
};
/** 128² 可平铺噪声：R=分形噪声 G=条纹噪声 B=胞元距离 A=胞元边缘 */
export function noiseTex(): THREE.DataTexture {
  if (U.uNoise.value) return U.uNoise.value as THREE.DataTexture;
  const N = 128, d = new Uint8Array(N * N * 4), vn = (x: number, y: number, p: number, s: number) => { const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi, f = (t: number) => t * t * (3 - 2 * t), h = (a: number, b: number) => hash2(((a % p) + p) % p, ((b % p) + p) % p, s), a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), e = h(xi + 1, yi + 1), fu = f(u), fv = f(v); return (a + (b - a) * fu) * (1 - fv) + (c + (e - c) * fu) * fv; };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i / N, y = j / N; let n = 0, a = 0.5; for (let o = 0, f = 4; o < 5; o++, f *= 2, a *= 0.5) n += vn(x * f, y * f, f, 11 + o) * a; n = Math.min(1, Math.max(0, (n - 0.5) * 1.7 + 0.5));
    let g = 0; a = 0.55; for (let o = 0, f = 5; o < 4; o++, f *= 2, a *= 0.5) g += (1 - Math.abs(vn(x * f, y * f, f, 51 + o) * 2 - 1)) * a; g = Math.min(1, g * g);
    const C = 8, cx = x * C, cy = y * C; let f1 = 9, f2 = 9; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const ax = Math.floor(cx) + p, ay = Math.floor(cy) + q, wx = (ax + C) % C, wy = (ay + C) % C, dx = ax + hash2(wx, wy, 77) - cx, dy = ay + hash2(wx, wy, 78) - cy, l = Math.sqrt(dx * dx + dy * dy); if (l < f1) { f2 = f1; f1 = l; } else if (l < f2) f2 = l; }
    const k = (j * N + i) * 4; d[k] = n * 255; d[k + 1] = g * 255; d[k + 2] = Math.min(1, f1) * 255; d[k + 3] = Math.min(1, (f2 - f1) * 1.6) * 255;
  }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; U.uNoise.value = t; return t;
}
/** 雾与遮挡让位，顶点、片元两种算法共用一份 */
const HAZE = `uniform vec3 uFogR;uniform vec4 uSpot[8];uniform vec2 uSpotE[8];uniform float uNear,uVeil;
float fogK(float d){float a=clamp((d-uFogR.x)/(uFogR.y-uFogR.x),0.,1.);float e=uFogR.z>0.?1.-exp(-uFogR.z*uFogR.z*d*d):0.;return max(a,e);}
float nearK(float z){return smoothstep(.8,3.2,z)*(uVeil>.5&&uNear>0.?mix(.3,1.,smoothstep(uNear*.35,uNear*.8,z)):1.);}
/* 友方特效让位：镜头与主角之间整体变淡；挡在单位身前的明显变淡，单位身后的略淡以衬出轮廓 */
float veil(vec2 p,float z){float k=1.;if(uVeil<.5)return k;for(int i=0;i<8;i++){vec2 e=uSpotE[i];if(e.y<=0.)break;vec2 q=(p-uSpot[i].xy)*uSpot[i].zw;float d=dot(q,q);if(d<1.)k*=1.-e.y*(1.-smoothstep(.3,1.,d))*mix(1.,.45,smoothstep(e.x,e.x+1.,z));}return k;}`;
/** 片元公共头：噪声、雾色。调色板只在顶点查一次，用 flat 传下来(片元里动态下标取 uniform 数组很慢) */
export const FRAG = `uniform float uTime,uDay;uniform sampler2D uNoise;uniform vec3 uFog,uSun;uniform vec2 uRes;varying vec2 vFog;
#define TAU 6.2831853
vec4 nz(vec2 p){return texture2D(uNoise,p);}
float sat(float x){return clamp(x,0.,1.);}`;
/** 顶点公共头。vFog=(雾量, 近镜与让位的不透明度)，都在顶点算好；三角形大的批次把后者留到片元(OUTF) */
export const VERT = `varying vec2 vFog;uniform float uTime;${HAZE}
void haze(float d,float z){vFog=vec2(fogK(d),nearK(z));}`;
/** 片元尾：c=颜色 a=不透明度 add=加色比例(0 普通 1 纯加色)；日光抑制加色(避免在明亮草地上发白)、近镜淡出(防止糊住镜头)、雾 */
const TAIL = `float fg=vFog.x;c=mix(c,uFog,fg*(1.-add));a*=1.-fg*add*.85;TWO gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
gl_FragColor=vec4(gl_FragColor.rgb*a,a*(1.-add));`;
export const OUT = `add*=1.-.64*uDay;a*=vFog.y;${TAIL.replace('TWO', '')}`;
/** 让位逐片元算的版本，配 FRAGF 使用。two=背面被省掉的比例：按两层同色叠加的结果一次画完，颜色与原先画两遍一致 */
export const FRAGF = `${FRAG}${HAZE}`;
export const OUTF = `add*=1.-.64*uDay;{float z=1./gl_FragCoord.w;a*=nearK(z)*veil(gl_FragCoord.xy/uRes*2.-1.,z);}${TAIL.replace('TWO', '')}`;
export const OUTS = `add*=1.-.64*uDay;{float z=1./gl_FragCoord.w;a*=nearK(z)*veil(gl_FragCoord.xy/uRes*2.-1.,z);}${TAIL.replace('TWO', 'a*=1.+two*(1.-a*(1.-add));')}`;
/** 正在创建哪一层的批次：敌方层不做遮挡淡出，绘制次序整体后移，盖在友方特效之上 */
export const LAYER = { foe: false }; export const ORDER = (n: number) => (LAYER.foe ? n + 30 : n);
export function fxMat(vertexShader: string, fragmentShader: string, o: Partial<THREE.ShaderMaterialParameters> = {}, uniforms: Record<string, THREE.IUniform> = {}) {
  noiseTex(); return new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...U, uVeil: { value: LAYER.foe ? 0 : 1 }, ...uniforms }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, toneMapped: false, side: THREE.DoubleSide, forceSinglePass: true, ...o });
}
/** 从场景同步雾与光照 */
export function syncEnv(scene: THREE.Scene, sun?: THREE.Vector3, day = 1) {
  const f = scene.fog as (THREE.Fog & THREE.FogExp2) | null; if (f) { U.uFog.value.copy(f.color); if ((f as THREE.Fog).isFog) U.uFogR.value.set(f.near, f.far, 0); else U.uFogR.value.set(1e5, 1e6, f.density); } else U.uFogR.value.set(1e5, 1e6, 0);
  if (sun && sun.lengthSq() > 0.01) U.uSun.value.copy(sun).normalize(); U.uDay.value = day;
}
/** 镜头参数，供 CPU 侧估算占屏比例；f=1/(2·tan(视角/2)) */
export const VIEW = { x: 0, y: 0, z: 0, f: 0.83 };
export const rnd = (a = 1, b?: number) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
