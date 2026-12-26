// 撤离场景的光：主光、天光、环境反射、调色、光束，按时间成套给出。先定光影，材质和细节都服从它。
import * as THREE from 'three';
import { setupLight } from '../core/engine.js';
import { makeAir } from './atmos.js';

// 调色：暗部偏青绿或酒红，亮部偏奶黄；夜与雨多一点暗角，把视线收到路上
const GRADE = {
  dusk: { exposure: 1.02, contrast: 1.1, saturation: 1.1, warmth: 0.16, shadow: '#1c4a50', shadowAmt: 0.26, light: '#ffdf9e', lightAmt: 0.1, vignette: 0.3, vignetteColor: '#1c1416' },
  sunset: { exposure: 1.06, contrast: 1.08, saturation: 1.06, warmth: 0.04, shadow: '#1f4450', shadowAmt: 0.22, light: '#ffcf86', lightAmt: 0.1, vignette: 0.32, vignetteColor: '#1f1014' },
  night: { exposure: 1.12, contrast: 1.12, saturation: 1.12, warmth: 0.02, shadow: '#123c4a', shadowAmt: 0.3, light: '#ffd79a', lightAmt: 0.1, vignette: 0.42, vignetteColor: '#071318' },
  dawn: { exposure: 1.02, contrast: 1.08, saturation: 1.08, warmth: 0.05, shadow: '#24565c', shadowAmt: 0.2, light: '#fff0c0', lightAmt: 0.08, vignette: 0.24, vignetteColor: '#1a2a2c' },
  rain: { exposure: 1.24, contrast: 1.1, saturation: 1.04, warmth: -0.12, shadow: '#133f45', shadowAmt: 0.28, light: '#ffe6b8', lightAmt: 0.08, vignette: 0.4, vignetteColor: '#081416' },
};
const RAYS = { dusk: ['#ffb765', 0.55, 0.9], sunset: ['#ff9a4c', 0.62, 0.95], dawn: ['#ffe2a8', 0.5, 0.85] };
const BLOOM = { dusk: [0.34, 1.1, 0.03], sunset: [0.38, 1.1, 0.035], night: [0.55, 1.0, 0.03], dawn: [0.32, 1.15, 0.03], rain: [0.5, 1.0, 0.03] };
/** 环境反射里的灯带：白天是天光的长条，夜里是一盏盏路灯和两排橱窗，车漆上会映出来 */
const STRIPS = {
  day: (c, k) => [[26, 1.6, 2.2 * k, [0, 9, 0], c], [2.4, 9, 2.6 * k, [-12, 3.5, 3], c], [16, 1, 1.6 * k, [2, 5, 12], c], [22, 3.2, 1, [-13, 1.2, -2], '#3c2a26'], [22, 3.2, 1, [13, 1.2, -2], '#43302a']],
  night: (c, wet) => [...[-9, -3, 3, 9].map((z) => [3, 0.8, 26, [z * 0.4, 9, z], c]), [14, 1.6, 5, [-12, 1.8, 1], '#ff9a4c'], [14, 1.6, 4, [12, 1.8, -1], '#ffc06a'], ...(wet ? [[3, 5, 1.6, [-11, 6, 6], '#ffb870'], [3, 5, 1.6, [11, 6, 5], '#8fc8c0']] : [[3, 5, 4, [-11, 6, 6], '#ff4a3a'], [3, 5, 3.2, [11, 6, 5], '#3fd0b6']])],
};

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
  L.air = makeAir(scene, T);
  const G = GRADE[time], R = RAYS[time], B = BLOOM[time];
  engine.setLook({ ...G, grain: 0.022, ao: { radius: 0.9, power: 1.25, color: T.night || T.wet ? '#0c2026' : '#3a2028', far: 70, k: 1 }, rays: R ? { dir: T.discDir, color: R[0], strength: R[1], length: R[2] } : null });
  engine.bloom = { strength: B[0], radius: 0.6, threshold: B[1], haze: B[2] };
  void key; return L;
}
const _z = new THREE.Vector3();
