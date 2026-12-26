// 撤离场景的光：主光、天光、环境反射、调色、光束，按时间成套给出。先定光影，材质和细节都服从它。
import * as THREE from 'three';
import { setupLight } from '../core/engine.js';
import { makeAir } from './atmos.js';

// 调色：暗部偏青绿或酒红，亮部偏奶黄；夜与雨多一点暗角，把视线收到路上
const GRADE = {
  dusk: { exposure: 1.04, contrast: 1.1, saturation: 1.16, warmth: 0.06, shadow: '#5a2c44', shadowAmt: 0.16, light: '#ffe0a0', lightAmt: 0.1, vignette: 0.12, vignetteColor: '#3a1a1c' },
  sunset: { exposure: 1.04, contrast: 1.08, saturation: 1.12, warmth: 0.04, shadow: '#1c5464', shadowAmt: 0.24, light: '#ffc878', lightAmt: 0.1, vignette: 0.15, vignetteColor: '#2c1218' },
  'sunset:canyon': { exposure: 1.04, saturation: 1.2, warmth: -0.03, shadow: '#1a5a78', shadowAmt: 0.2, light: '#fff0c4', lightAmt: 0.06, vignette: 0.1 },
  night: { exposure: 1.24, contrast: 1.06, saturation: 1.12, warmth: 0, shadow: '#124a62', shadowAmt: 0.24, light: '#ffd79a', lightAmt: 0.1, vignette: 0.2, vignetteColor: '#0a1c26' },
  dawn: { exposure: 1.02, contrast: 1.07, saturation: 1.14, warmth: -0.02, shadow: '#1f5a78', shadowAmt: 0.16, light: '#fff6d8', lightAmt: 0.06, vignette: 0.08, vignetteColor: '#16323c' },
  rain: { exposure: 1.26, contrast: 1.14, saturation: 1.2, warmth: -0.04, shadow: '#124a54', shadowAmt: 0.22, light: '#ffe6b8', lightAmt: 0.08, vignette: 0.2, vignetteColor: '#0a2024' },
};
const RAYS = { dusk: ['#ffb765', 0.15, 0.85], sunset: ['#ff9a4c', 0.16, 0.9], dawn: ['#fff4dc', 0.1, 0.7] };
const BLOOM = { dusk: [0.3, 1.15, 0.016], sunset: [0.34, 1.1, 0.018], night: [0.5, 1.05, 0.022], dawn: [0.28, 1.2, 0.012], rain: [0.45, 1.05, 0.02] };
/** 环境反射里的灯带：白天是天光的长条，夜里是一盏盏路灯和两排橱窗，车漆上会映出来 */
const STRIPS = {
  day: (c, k) => [[26, 1.6, 2.2 * k, [0, 9, 0], c], [2.4, 9, 2.6 * k, [-12, 3.5, 3], c], [16, 1, 1.6 * k, [2, 5, 12], c], [22, 3.2, 1, [-13, 1.2, -2], '#3c2a26'], [22, 3.2, 1, [13, 1.2, -2], '#43302a']],
  night: (c, wet) => [...[-9, -3, 3, 9].map((z) => [3, 0.8, 26, [z * 0.4, 9, z], c]), [14, 1.6, 5, [-12, 1.8, 1], '#ff9a4c'], [14, 1.6, 4, [12, 1.8, -1], '#ffc06a'], ...(wet ? [[3, 5, 1.6, [-11, 6, 6], '#ffb870'], [3, 5, 1.6, [11, 6, 5], '#8fc8c0']] : [[3, 5, 4, [-11, 6, 6], '#ff4a3a'], [3, 5, 3.2, [11, 6, 5], '#3fd0b6']])],
};

/**
 * 自备阴影贴图：three 默认给每盏灯一张 RGBA 颜色图 + 24 位深度，2048 见方要 32MB。颜色图根本没人读，换成单通道；
 * 深度用 16 位（150 米量程约 2 毫米一级，远小于阴影偏移），一共 12MB。贴图被引擎清掉（切画质）后要再调一次
 */
export function leanShadow(light, engine) {
  const s = light.shadow; if (!engine.cfg.shadow || s.map) return; const w = s.mapSize.x, h = s.mapSize.y;
  s.map = new THREE.WebGLRenderTarget(w, h, { format: THREE.RedFormat, generateMipmaps: false });
  const d = (s.map.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedShortType)); d.name = 'escape.shadowMap'; d.format = THREE.DepthFormat; d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter;
  const r = engine.renderer, old = r.getRenderTarget(); r.setRenderTarget(s.map); r.clear(); r.setRenderTarget(old); // 先建好并清成最远：倒影和后视镜可能比第一次阴影绘制更早用到它
}

/** 布光。返回 setupLight 的结果 + { air, tiltFollow(x,z,y) } */
export function makeLight(g, pal) {
  const { engine, scene } = g, T = pal.T, time = T.time, key = g.route.key, big = engine.tier > 1, size = big ? 46 : 34, D = T.keyDir, dist = 60;
  const lamp = T.night || T.wet;
  const L = setupLight(scene, engine, {
    env: pal.env, hemi: pal.hemi.intensity, sky: pal.hemi.sky, ground: pal.hemi.ground, color: pal.sun.color, intensity: pal.sun.intensity, dir: D.map((v) => v * dist), size,
    reflect: { key: 'escape:' + T.id, top: T.top, mid: T.mid, bottom: T.bottom, ground: T.road, k: T.night ? 0.8 : 1, sun: T.disc[1] ? { dir: T.discDir, color: T.disc[0], size: T.night ? 0.12 : 0.16, k: T.night ? 4 : 14 } : null, strips: lamp ? STRIPS.night('#ffd08a', T.wet) : STRIPS.day(T.bottom, 1) },
  });
  const cam = L.light.shadow.camera; cam.far = 150; cam.near = 1; cam.updateProjectionMatrix(); if (big) { L.light.shadow.radius = 2.4; L.light.shadow.normalBias = 0.045; }
  // 影子贴图跟着车走时按像素取整，边缘不再爬动
  const X = new THREE.Vector3(0, 1, 0).cross(_z.set(...D)).normalize(), Y = new THREE.Vector3().crossVectors(_z, X).normalize(), Z = _z.clone(), t = new THREE.Vector3(), f = L.follow;
  L.follow = (x, z, y = 0) => { const px = (size * 2) / engine.shadowMapSize; t.set(x, y, z); const a = Math.round(t.dot(X) / px) * px, b = Math.round(t.dot(Y) / px) * px, c = t.dot(Z); t.set(0, 0, 0).addScaledVector(X, a).addScaledVector(Y, b).addScaledVector(Z, c); f(t.x, t.z, t.y); };
  L.air = makeAir(scene, T); leanShadow(L.light, engine);
  const G = { ...GRADE[time], ...GRADE[T.id] }, R = RAYS[time], B = BLOOM[time];
  engine.setLook({ ...G, grain: 0.022, ao: { radius: 0.9, power: 1.25, color: T.night || T.wet ? '#0c2026' : '#3a2028', far: 70, k: 1 }, rays: R ? { dir: T.discDir, color: R[0], strength: R[1], length: R[2] } : null });
  engine.bloom = { strength: B[0], radius: 0.6, threshold: B[1], haze: B[2] };
  void key; return L;
}
const _z = new THREE.Vector3();
