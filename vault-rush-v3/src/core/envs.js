// 环境反射：按场景配色现搭一个"影棚"，烤成 PMREM。金子、镀铬、车漆映出的就是这个场景自己的天色和灯。
import * as THREE from 'three';

const cache = new Map(), KEEP = 3; let pm = null;
const V = 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
/** 默认灯带：[宽, 高, 亮度, [位置], 颜色|null=跟主光走]。硬边亮条让高光在金属上"扫"过去；最后两块是深色旗板，制造对比 */
export const STRIPS = [
  [9, 3.2, 9, [2, 10, 3]], [2.2, 12, 8, [-11, 4, 5]], [1.6, 11, 9, [11, 5, 2]], [10, 1.5, 6, [0, 3.5, 12]], [8, 1.2, 5, [3, 3, -12]],
  [9, 2.4, 1, [0, 1, 11.5], '#3a2016'], [9, 3, 1, [-6, 1.5, -10], '#2f1b14'],
];
/**
 * @param key 缓存名；同名直接复用
 * @param s { top, mid, bottom, ground 颜色, k 整体亮度, sun:{ dir, color, size 弧度, k }, light 灯带颜色, strips 灯带列表 }
 */
export function makeEnv(renderer, key, s = {}) {
  const old = cache.get(key); if (old) { cache.delete(key); cache.set(key, old); return old.rt.texture; }
  const rt = shoot(renderer, s);
  if (cache.size >= KEEP) {
    // 银行到公路就拆了，车库和老街还在。先还掉上一场的反射，免得回街又在开门时重烤灯带。
    const keys = [...cache.keys()], drop = keys.find(k => k !== 'hub' && !/^street/.test(k)) ?? keys[0];
    cache.get(drop).rt.dispose(); cache.delete(drop);
  }
  cache.set(key, { rt, s });
  return rt.texture;
}
/** 显卡上下文恢复后全部重拍。返回 旧贴图 → 新贴图 */
export function remakeEnvs(renderer) { const swap = new Map(); pm = null; for (const e of cache.values()) { const rt = shoot(renderer, e.s); swap.set(e.rt.texture, rt.texture); e.rt = rt; } return swap; }
let domeMat = null;
function shoot(renderer, { top = '#fff6e6', mid = '#b9a58c', bottom = '#8a6f55', ground = '#5d4636', k = 1, sun = null, light = '#fff1d6', strips = STRIPS }) {
  const scene = new THREE.Scene(), C = (c) => ({ value: new THREE.Color(c) }), junk = [], U = { a: C(top), b: C(mid), c: C(bottom), g: C(ground), k: { value: k }, sc: C(sun?.color || '#000'), sd: { value: new THREE.Vector3(...(sun?.dir || [0, 1, 0])).normalize() }, ss: { value: sun?.size ?? 0.12 }, sk: { value: sun ? sun.k ?? 12 : 0 } };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(30, 32, 20), domeMat || new THREE.ShaderMaterial({
    side: THREE.BackSide, vertexShader: V, uniforms: U,
    fragmentShader: `varying vec3 p; uniform vec3 a, b, c, g, sc, sd; uniform float k, ss, sk; void main(){ vec3 v = normalize(p); float y = v.y;
      vec3 o = mix(c, b, smoothstep(0., .22, y)); o = mix(o, a, smoothstep(.2, .75, y)); o = mix(g, o, smoothstep(-.06, .03, y)); float s = acos(clamp(dot(v, sd), -1., 1.));
      o = o * k + sc * sk * (1. - smoothstep(ss * .8, ss * 1.2, s)) + sc * sk * .04 * exp(-s * 4.); gl_FragColor = vec4(o, 1.); }`,
  })); domeMat = dome.material; for (const n in U) domeMat.uniforms[n].value = U[n].value; scene.add(dome); // 材质留着重复用，免得每拍一张都新编一个着色器
  for (const [w, h, i, at, col] of strips) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col || light).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(...at); m.lookAt(0, 0, 0); scene.add(m); junk.push(m); }
  pm ||= new THREE.PMREMGenerator(renderer); const rt = pm.fromScene(scene, 0.012, 0.1, 100); rt.texture.userData = { shared: true };
  dome.geometry.dispose(); for (const m of junk) { m.geometry.dispose(); m.material.dispose(); }
  return rt;
}
