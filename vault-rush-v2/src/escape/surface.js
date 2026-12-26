// 路面与路肩的材质。
// 颜色与标线画在一张 32 米循环的宏观图里（alpha 存"光滑度"），颗粒、砖缝、草叶来自共用的细节纹理。
// 路灯、隧道灯、橱窗、车头灯的光直接在着色器里按路面坐标 (x 横向, s 沿路) 算出来：光打在沥青颗粒和标线上，不是贴一块亮片。
import * as THREE from 'three';
import { D, DETAIL_GLSL, TILE, detailTex } from '../art/detail.js';
import { makeRng } from '../core/util.js';

export const LOOP = 32; // 宏观图纵向循环长度（米）
/** 灯光分区：0 无灯 1 路灯 2 隧道 3 窄巷 4 集装箱峡谷 */
export const ZONE = { rock: 0, tunnel: 2, alley: 3, containers: 4 };

const VERT = ['attribute vec4 rd; varying vec4 vRd;', 'vRd = rd;'];
const LIGHT = /* glsl */`
  varying vec4 vRd; uniform vec4 uLamp, uVan, uCam; uniform vec3 uLampC, uShopC, uTunC; uniform float uWet, uHead;
  // 一盏灯照到路面的强度：高 h，水平距离平方 r2
  float bulb(float r2, float h){ float q = 1. + r2 / (h * h); return 1. / (q * q); }
  vec3 roadLight(vec4 p){
    float x = p.x, s = p.y, z = floor(p.z + .5), w = p.w; vec3 o = vec3(0.);
    if (z > .5 && z < 1.5) {
      if (uLamp.w > 0.) { float k = floor((s - uLamp.x) / uLamp.y + .5); 
      #ifdef LEAN
      float k1 = step(0., s - uLamp.x - k * uLamp.y) * 2. - 1.; for (int i = 0; i < 2; i++) { float sn = uLamp.x + (k + float(i) * k1) * uLamp.y,
      #else
      for (int i = -1; i < 2; i++) { float sn = uLamp.x + (k + float(i)) * uLamp.y,
      #endif
       sd = mod(floor(sn / uLamp.y + .5), 2.) * 2. - 1., dx = x - sd * (w - uLamp.z), ds = s - sn; o += uLampC * uLamp.w * bulb(dx * dx + ds * ds, 4.6 + 2.4 * uWet); } }
      if (uShopC.r > 0.) { float a = abs(x) - w, c = floor(s / 7.3), f = fract(s / 7.3), v = fract(sin(c * 12.9 + sign(x) * 4.1) * 437.5); o += uShopC * (.25 + v) * smoothstep(0., .18, f) * smoothstep(1., .82, f) * exp(-abs(4.4 - a) * .42) * step(a, 5.); }
    } else if (z > 1.5 && z < 2.5) { float ds = mod(s, 8.) - 4., a = x - .5 * w, b = x + .5 * w; o += uTunC * (bulb(a * a + ds * ds, 3.4) + bulb(b * b + ds * ds, 3.4)); }
    else if (z > 2.5 && z < 3.5) { float m = mod(s, 40.), ds = m - 7. - 13. * clamp(floor((m - 7.) / 13. + .5), 0., 2.); o += uLampC * max(.5, uLamp.w * 1.1) * bulb(x * x * .6 + ds * ds, 3.6); }
    else if (z > 3.5) { float ds = mod(s, 20.) - 10.; o += uLampC * uLamp.w * 1.2 * bulb(x * x * .7 + ds * ds, 5.); }
    if (uHead > 0.) { float ds = s - uVan.y - 1.6, dx = x - uVan.x - uVan.z * ds; if (ds > 0.) { float wd = .8 + ds * .15, a = (abs(dx) - .55) / wd; o += vec3(1., .86, .6) * uHead * exp(-a * a * 1.3) * smoothstep(0., 4., ds) * exp(-ds * .052); } }
    return o;
  }
  #ifdef STREAK
  // 中画质没有镜面倒影：湿路上每盏路灯各拖一道细长的淡光，被路面起伏打碎成一截一截（nz 噪声），水洼里才清楚些
  vec3 lampStreak(vec4 p, float rough, float nz){ if (uLamp.w <= 0. || floor(p.z + .5) != 1.) return vec3(0.); vec2 V = vec2(p.x - uCam.x, p.y - uCam.y); float tv = uCam.z / max(1., length(V)); vec3 o = vec3(0.); float k = floor((p.y - uLamp.x) / uLamp.y + .5);
    for (int i = 0; i < 3; i++) { float sn = uLamp.x + (k + float(i)) * uLamp.y, sd = mod(floor(sn / uLamp.y + .5), 2.) * 2. - 1.; vec2 L = vec2(sd * (p.w - .1) - p.x, sn - p.y); if (L.y < .5) continue; float a = L.x / L.y - V.x / max(1., V.y), b = 5.2 / length(L) - tv; o += exp(-a * a * 520.) * exp(-b * b * 7.); }
    return min(o, vec3(1.)) * smoothstep(.3, .75, nz) * mix(.3, 1., 1. - smoothstep(.1, .5, rough)) * uLampC * .05; }
  #endif`;

/** 每帧更新的共享参数 */
export function surfaceUniforms(T, tier) {
  const night = T.night || T.wet || T.time === 'dusk', C = (c, k) => ({ value: new THREE.Color(c).multiplyScalar(k) });
  return {
    tDet: { value: tier ? detailTex(tier > 1 ? 512 : 256) : null },
    uLamp: { value: new THREE.Vector4(-80, 30, 0.2, { night: 1, rain: 3.2, dusk: 0.5 }[T.time] || 0) }, uVan: { value: new THREE.Vector4() }, uCam: { value: new THREE.Vector4() },
    uLampC: C(T.wet ? '#ffb45e' : '#ffa850', night ? 4.6 : 3), uShopC: C('#ff9044', T.night ? 3.2 : 0), uTunC: C('#ffbe6e', 2.6), uWet: { value: T.wet ? 1 : T.night ? 0.55 : 0 }, uHead: { value: T.night ? 3.4 : T.wet ? 3 : T.time === 'dusk' ? 0.9 : 0 },
  };
}

/** road：宏观图材质；否则为路肩（顶点色 + 每条带的细节层号） */
function build(mat, u, { road, tier: t0 }) {
  let tier = t0; mat.setTier = (t) => { if (t !== tier) { tier = t; mat.needsUpdate = true; } }; // 跑动中切换画质：重编译成对应档的写法
  mat.onBeforeCompile = (sh) => {
    const det = tier > 0, bump = tier > 1;
    for (const k in u) sh.uniforms[k] = u[k];
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${VERT[0]}${road ? '' : 'attribute vec3 dt; varying vec3 vDt;'}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT[1]}${road ? '' : 'vDt = dt;'}`);
    const f = [];
    f.push(['#include <common>', `#include <common>\n${LIGHT}\n${det ? DETAIL_GLSL : ''}${road ? '' : 'varying vec3 vDt;'}\nfloat pud = 0., gls = 0.;`]);
    f.push(['#include <color_fragment>', `#include <color_fragment>
      ${road ? 'gls = diffuseColor.a * 2. - 1.; vec2 duv = vec2(vRd.x, vRd.y) / 1.7; float dl = 1.;' : 'vec2 duv = vDt.xy; float dl = floor(vDt.z + .5);'}
      ${det ? `vec4 dt = det(duv, dl); ${road ? (bump ? 'vec4 big = det(vRd.xy / vec2(19., 41.), 8.);' : 'vec4 big = vec4(.5); if (uWet > 0.) big = det(vRd.xy / vec2(19., 41.), 8.);') : ''}
      diffuseColor.rgb *= ${road ? 'mix(1., dt.r * 2., .85) * mix(1., big.r * 2., .8)' : 'dt.r * 2.'};
      if (uWet > 0. && floor(vRd.z + .5) != 2.) { ${road ? 'float n = ' + (bump ? 'det(vRd.xy / vec2(9., 15.), 8.).r * .62 + big.r * .5' : 'big.r * 1.04') + '; pud = smoothstep(.5, .6, n + .08 * smoothstep(.55, 1., abs(vRd.x) / vRd.w)) * uWet;' : 'pud = (dl == 2. || dl == 12.) ? smoothstep(.5, .62, det(vRd.xy / 11., 8.).r) * uWet : 0.;'} diffuseColor.rgb *= 1. - .34 * uWet - .22 * pud; }` : 'if (uWet > 0.) diffuseColor.rgb *= 1. - .3 * uWet;'}`]);
    f.push(['#include <roughnessmap_fragment>', `float roughnessFactor = roughness; ${det ? (bump ? 'roughnessFactor *= dt.a * 2.;' : 'roughnessFactor *= mix(1., dt.a * 2., .3);') : ''} roughnessFactor = clamp(roughnessFactor - gls * .35, .05, 1.);
      if (uWet > 0. && floor(vRd.z + .5) != 2.) roughnessFactor = mix(roughnessFactor * mix(1., .5, uWet), .05, pud);`]);
    // 水洼取环境反射时按半糙算：环境图里是给车漆用的灯片，照得太清楚会在路面上印出一块块方光
    f.push(['#include <lights_fragment_maps>', 'float r0 = material.roughness; material.roughness = max(r0, .45);\n#include <lights_fragment_maps>\nmaterial.roughness = r0;']);
    if (bump) f.push(['#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n normal = bumpBy(normal, -vViewPosition, duv, (dt.gb * 2. - 1.) * ${road ? '.5' : '.85'} * (1. - pud * .92) * (1. - uWet * .4) * smoothstep(70., 12., length(vViewPosition)));`]);
    f.push(['#include <lights_fragment_end>', `#include <lights_fragment_end>
      { float tn = floor(vRd.z + .5) == 2. ? 1. : 0.; reflectedLight.directDiffuse *= 1. - tn; reflectedLight.directSpecular *= 1. - tn; reflectedLight.indirectDiffuse *= 1. - tn * .72; reflectedLight.indirectSpecular *= 1. - tn * .8;
        vec3 rl = diffuseColor.rgb * roadLight(vRd) * ${road ? '1.' : 'mix(.62, 1., tn)'}; reflectedLight.indirectDiffuse += rl / (1. + max(rl.r, max(rl.g, rl.b)) * ${road ? '.12' : '.55'}); // 收肩：黄漆路缘、白线正对灯时不烧成白条
        ${tier === 1 && road ? '#define STREAK_ON\n if (uWet > 0.) reflectedLight.directSpecular += lampStreak(vRd, roughnessFactor, det(vec2(vRd.x / 5., vRd.y / 13.), 8.).r * .6 + dt.r * .4);' : ''} }`]);
    let s = sh.fragmentShader; for (const [a, b] of f) s = s.replace(a, b);
    sh.fragmentShader = (tier === 1 && road ? '#define STREAK\n' : '') + (tier < 2 ? '#define LEAN\n' : '') + s;
  };
  mat.customProgramCacheKey = () => `esc-${road ? 'road' : 'side'}-${tier}`;
  return mat;
}
export const roadMaterial = (u, map, tier) => build(new THREE.MeshStandardMaterial({ map, roughness: 0.9, envMapIntensity: 0.8 }), u, { road: true, tier });
export const sideMaterial = (u, tier) => build(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, envMapIntensity: 0.5 }), u, { road: false, tier });

// ---------------------------------------------------------------- 宏观图
/** 路面颜色图：R.lanes 条车道，纵向 32 米一循环。alpha 128 为普通沥青，越大越光滑（沥青胶、油渍、标线） */
export function roadTexture(R, colors, tier, seed = 77) {
  const W = 1024, H = tier > 1 ? 2048 : 1024, py = H / LOOP, px = W / (R.half * 2), rng = makeRng(seed);
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return [c, c.getContext('2d', { willReadFrequently: true })]; };
  const [, g] = mk(), [, m] = mk(), [lc, l] = mk(), lw = W / R.lanes; // g 颜色，m 光滑度，l 标线层
  g.fillStyle = colors.road; g.fillRect(0, 0, W, H); m.fillStyle = '#808080'; m.fillRect(0, 0, W, H);
  const wrap = (y, h, fn) => { for (const o of [-H, 0, H]) if (y + o + h > 0 && y + o - h < H) fn(y + o); };
  const soft = (c, x, y, rx, ry, col, a) => wrap(y, ry, (yy) => { c.save(); c.translate(x, yy); c.scale(rx, ry); const q = c.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, `rgba(${col},${a})`); q.addColorStop(0.6, `rgba(${col},${a * 0.55})`); q.addColorStop(1, `rgba(${col},0)`); c.fillStyle = q; c.fillRect(-1, -1, 2, 2); c.restore(); });
  const band = (c, x, w, col, a) => { const q = c.createLinearGradient(x - w, 0, x + w, 0); q.addColorStop(0, `rgba(${col},0)`); q.addColorStop(0.5, `rgba(${col},${a})`); q.addColorStop(1, `rgba(${col},0)`); c.fillStyle = q; c.fillRect(x - w, 0, w * 2, H); };
  // 大片深浅
  for (let i = 0; i < 40; i++) soft(g, rng() * W, rng() * H, rng.range(0.6, 2.6) * px, rng.range(1.5, 7) * py, rng.chance(0.55) ? '14,9,12' : '255,232,205', rng.range(0.05, 0.13));
  // 车辙：两道被磨亮磨黑的胎带；中间是滴油带
  for (let i = 0; i < R.lanes; i++) { for (const k of [0.25, 0.75]) { band(g, (i + k) * lw, 0.42 * px, '16,10,13', 0.26); band(m, (i + k) * lw, 0.4 * px, '255,255,255', 0.22); } band(g, (i + 0.5) * lw, 0.3 * px, '12,7,8', 0.2); }
  for (let i = 1; i < R.lanes; i++) { g.fillStyle = 'rgba(10,6,8,.3)'; g.fillRect(i * lw + 0.24 * px, 0, 1.5, H); } // 摊铺接缝
  // 修补的方块：新沥青更黑更细，边上封着沥青胶
  for (let i = 0; i < 9; i++) {
    const w = rng.range(0.9, 2.6) * px, h = rng.range(1.2, 5) * py, x = rng.range(0.02, 0.95) * (W - w), y = rng() * H, dark = rng.chance(0.7);
    wrap(y, h, (yy) => { g.fillStyle = dark ? `rgba(16,10,14,${rng.range(0.26, 0.42)})` : 'rgba(214,190,170,.13)'; g.fillRect(x, yy, w, h); g.strokeStyle = 'rgba(9,5,8,.62)'; g.lineWidth = 0.07 * px; g.strokeRect(x, yy, w, h); m.strokeStyle = 'rgba(255,255,255,.7)'; m.lineWidth = 0.08 * px; m.strokeRect(x, yy, w, h); });
  }
  // 横穿马路的管沟
  for (const [y, x0, x1] of [[0.31, 0, 0.5], [0.83, 0.38, 1]]) { const h = 0.6 * py, a = x0 * W, w = (x1 - x0) * W; g.fillStyle = 'rgba(12,8,12,.2)'; g.fillRect(a, y * H, w, h); g.fillStyle = 'rgba(6,3,6,.42)'; g.fillRect(a, y * H, w, 2); g.fillRect(a, y * H + h, w, 2); }
  // 裂缝与灌缝胶：蜿蜒的细线，胶面发亮
  const snake = (x, y, n, wob, w, a, gl) => { const P = [[x, y]]; let d = rng.range(-0.4, 0.4); for (let i = 0; i < n; i++) { d += rng.range(-wob, wob); d *= 0.9; x += Math.sin(d) * 0.4 * px; y += Math.cos(d) * 0.4 * py; P.push([x, y]); } for (const [c, col] of gl ? [[g, `rgba(10,6,9,${a})`], [m, 'rgba(255,255,255,.75)']] : [[g, `rgba(8,4,6,${a})`]]) for (const o of [-H, 0, H]) { c.strokeStyle = col; c.lineWidth = w; c.lineJoin = c.lineCap = 'round'; c.beginPath(); P.forEach(([q, r], i) => (i ? c.lineTo(q, r + o) : c.moveTo(q, r + o))); c.stroke(); } };
  for (let i = 0; i < 9; i++) snake(rng() * W, rng() * H, rng.int(8, 26), 0.75, rng.range(0.05, 0.09) * px, 0.6, true);
  for (let i = 0; i < 34; i++) snake(rng() * W, rng() * H, rng.int(4, 12), 1.5, 1.4, 0.5, false);
  // 油渍
  for (let i = 0; i < 16; i++) { const x = (rng.int(0, R.lanes - 1) + 0.5 + rng.range(-0.08, 0.08)) * lw, y = rng() * H, r = rng.range(0.15, 0.5); soft(g, x, y, r * px, r * 1.5 * py, '8,4,6', 0.5); soft(m, x, y, r * px, r * 1.5 * py, '255,255,255', 0.5); }
  // 两侧积尘：风把沙土吹到路边
  for (const s of [0, 1]) { const x0 = s ? W : 0, x1 = s ? W - 1.5 * px : 1.5 * px, q = g.createLinearGradient(x0, 0, x1, 0); q.addColorStop(0, 'rgba(196,164,124,.5)'); q.addColorStop(0.3, 'rgba(180,150,116,.22)'); q.addColorStop(1, 'rgba(180,150,116,0)'); g.fillStyle = q; g.fillRect(Math.min(x0, x1), 0, 1.5 * px, H); }
  for (let i = 0; i < 90; i++) { const s = rng.chance(0.5); soft(g, s ? rng.range(0, 0.9) * px : W - rng.range(0, 0.9) * px, rng() * H, rng.range(0.1, 0.5) * px, rng.range(0.3, 1.6) * py, '205,175,135', rng.range(0.1, 0.3)); }
  // 井盖与雨水箅
  for (const [x, y] of [[0.62, 0.12], [0.36, 0.56], [0.86, 0.72]]) { const X = Math.round(x * R.lanes - 0.5) * lw + lw * 0.5, Y = y * H, r = 0.36; g.save(); g.translate(X, Y); g.scale(px, py); g.fillStyle = 'rgba(12,8,10,.6)'; g.beginPath(); g.arc(0, 0, r + 0.09, 0, 7); g.fill(); g.fillStyle = '#6d6260'; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.strokeStyle = '#2e2526'; g.lineWidth = 0.035; for (const q of [0.28, 0.17]) { g.beginPath(); g.arc(0, 0, q, 0, 7); g.stroke(); } for (let k = 0; k < 8; k++) { g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(k * 0.785) * r, Math.sin(k * 0.785) * r); g.stroke(); } g.restore(); m.save(); m.translate(X, Y); m.scale(px, py); m.fillStyle = '#d8d8d8'; m.beginPath(); m.arc(0, 0, r, 0, 7); m.fill(); m.restore(); }
  for (const x of [0.02 * W, 0.98 * W]) for (const y of [0.4, 0.92]) { g.fillStyle = '#1a1416'; g.fillRect(x - 0.2 * px, y * H, 0.4 * px, 0.62 * py); g.fillStyle = '#6a605c'; for (let k = 0; k < 6; k++) g.fillRect(x - 0.18 * px, y * H + (0.05 + k * 0.1) * py, 0.36 * px, 0.045 * py); }
  // 标线：单独一层，磨损后盖上去
  const line = (x, w, col, dash) => { l.fillStyle = col; if (!dash) l.fillRect(x - w / 2, 0, w, H); else for (let y = 0; y < H; y += H / 4) l.fillRect(x - w / 2, y + H * 0.04, w, H * 0.135); };
  line(0.42 * px, 0.15 * px, colors.line); line(W - 0.42 * px, 0.15 * px, colors.line);
  for (let i = 1; i < R.lanes; i++) if (i === R.oncoming) { line(i * lw - 0.15 * px, 0.12 * px, colors.center); line(i * lw + 0.15 * px, 0.12 * px, colors.center); } else line(i * lw, 0.14 * px, colors.line, true);
  l.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 1500; i++) { l.fillStyle = `rgba(0,0,0,${rng.range(0.25, 0.9)})`; const a = rng.range(1, 5); l.fillRect(rng() * W, rng() * H, a, a * rng.range(1, 5)); }
  for (let i = 0; i < 26; i++) soft(l, rng.int(0, R.lanes) * lw, rng() * H, 0.4 * px, rng.range(0.5, 2.2) * py, '0,0,0', rng.range(0.4, 0.85));
  g.globalAlpha = 0.9; g.drawImage(lc, 0, 0); m.globalAlpha = 0.35; m.drawImage(lc, 0, 0);
  // 合成 RGBA：颜色 + 光滑度
  const A = g.getImageData(0, 0, W, H).data, M = m.getImageData(0, 0, W, H).data; for (let i = 0; i < A.length; i += 4) A[i + 3] = M[i];
  const t = new THREE.DataTexture(new Uint8Array(A.buffer), W, H); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = tier > 1 ? 16 : 4; t.needsUpdate = true;
  return t;
}
export { D, TILE };
