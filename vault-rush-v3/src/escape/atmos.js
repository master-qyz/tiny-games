// 大气透视：距离雾 + 贴地雾，颜色随视线与太阳的夹角在冷暖两色间过渡。
// 做法：改写着色器片段里 FogExp2 的那条分支。全游戏只有撤离场景用 FogExp2，别的场景（线性雾）不受影响；
// 共享材质（玩具材质、钞票、金条……）不必逐个打补丁。附加参数放在 Float32Array 里，按引用共享给所有材质。
import * as THREE from 'three';
import { AIR } from '../art/sky.js';

/** sun：太阳方向 xyz + 指数；lit：向光侧颜色 + 完全起雾的距离；low：贴地雾量、厚度倒数、基准高度、开始收口的距离 */
const U = { uAirSun: new Float32Array([0, 0, 1, 4]), uAirLit: new Float32Array([1, 1, 1, 300]), uAirLow: new Float32Array([0, 0.1, 0, 220]) };
let done = false;
function patch() {
  if (done) return; done = true;
  for (const k in THREE.ShaderLib) { const u = THREE.ShaderLib[k].uniforms; if (u?.fogColor) for (const n in U) u[n] = { value: U[n] }; }
  const C = THREE.ShaderChunk, on = (a, b) => `#ifdef USE_FOG\n#ifdef FOG_EXP2\n${a}\n#else\n${b}\n#endif\n#endif\n`;
  C.fog_pars_vertex = on('varying vec3 vFogV;', 'varying float vFogDepth;');
  C.fog_vertex = on('vFogV = mvPosition.xyz;', 'vFogDepth = - mvPosition.z;');
  C.fog_pars_fragment = on(`uniform vec3 fogColor; uniform float fogDensity; uniform vec4 uAirSun, uAirLit, uAirLow; varying vec3 vFogV;${AIR}
    vec4 airAt(){ vec3 w = vFogV * mat3(viewMatrix); float d = length(w), x = d * fogDensity, y = max(0., w.y + cameraPosition.y - uAirLow.z);
      float f = exp(-x * sqrt(x)) * (1. - uAirLow.x * exp(-y * uAirLow.y) * (1. - exp(-d * .014))) * (1. - smoothstep(uAirLow.w, uAirLit.w, d)); return vec4(airColor(w / d, fogColor, uAirSun, uAirLit), 1. - f); }`, 'uniform vec3 fogColor; varying float vFogDepth; uniform float fogNear, fogFar;');
  C.fog_fragment = on('{ vec4 air = airAt(); gl_FragColor.rgb = mix(gl_FragColor.rgb, air.rgb, air.a); }', 'float fogFactor = smoothstep(fogNear, fogFar, vFogDepth); gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);');
}
/** 按时间配好空气。返回 { fog, base(y), thick(k) }：base 贴地雾的基准高度，thick 雾浓度倍数（隧道里变稀） */
export function makeAir(scene, T, far = 292) {
  patch(); const [away, lit, pow, dens, low, fall] = T.fog, D = T.discDir, c = new THREE.Color(lit);
  U.uAirSun.set([D[0], D[1], D[2], pow]); U.uAirLit.set([c.r, c.g, c.b, far]); U.uAirLow.set([low, fall, 0, far - 90]);
  scene.fog = new THREE.FogExp2(away, dens); scene.background = new THREE.Color(away);
  return { fog: scene.fog, base(y) { U.uAirLow[2] = y; }, thick(k) { scene.fog.density = dens * k; U.uAirLow[0] = low * k; } };
}
/** 自定义 ShaderMaterial 想用同一套雾：把这些 uniform 并进去，片段里自己调 airColor */
export const airUniforms = () => ({ uAirSun: { value: U.uAirSun }, uAirLit: { value: U.uAirLit }, uAirLow: { value: U.uAirLow } });
