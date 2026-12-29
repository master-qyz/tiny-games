// 街尽头银行大厦楼顶的六个红字。每赢一次大活从后往前灭一个，剩下的字自己会讲笑话：吞金银行集 → 吞金银行 → 吞金银 → 吞金 → 吞。
import * as THREE from 'three';
import { Kit, box, cyl } from '../art/kit.js';
import { whole } from '../art/gpt/index.js';
import { INK, L, text } from './kit.js';
import { TOWER } from '../data/town.js';
import { toyMat } from '../art/materials.js';
import { onRebake } from '../core/rebake.js';
import { fontsFor } from '../core/fonts.js';

export const WORDS = [...L('吞金银行集团', 'GULP CO').replace(' ', '')]; // 英文正好也是六个字母
const SPACE = L(null, 4), HT = 1.9, WIDE = 16;
let MAT = null; // 全街一份，永不放掉：重搭一次街不用重编
function signMat() {
  const n = WORDS.length, m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { map: { value: null }, n: { value: n }, sky: { value: 1 } }, vertexShader: 'attribute float aOn, aCell; varying vec2 vUv; varying float vOn, vC; void main(){ vUv = uv; vOn = aOn; vC = aCell; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }', fragmentShader: 'uniform sampler2D map; uniform float n, sky; varying vec2 vUv; varying float vOn, vC; void main(){ float a = texture2D(map, vec2((vC + clamp(vUv.x, .004, .996)) / n, vUv.y)).r; vec3 off = vec3(.16, .07, .08), on = mix(vec3(2.6, .14, .07), vec3(3., 1.1, .8), smoothstep(.75, 1., a) * .35); gl_FragColor = vec4(mix(off, on * sky, vOn) * a, a); }' }); m.userData.shared = true; return m;
}
export function tower() {
  const n = WORDS.length, S = 256, cv = document.createElement('canvas'); cv.width = S * n; cv.height = S; const g = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const draw = () => { g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, S); WORDS.forEach((ch, i) => { g.save(); g.translate(i * S, 0); g.beginPath(); g.rect(0, 0, S, S); g.clip(); g.scale(S / 2, S / 2); text(g, ch, 1, 1.04, 1.86, L(1.72, 1.9), '#ffffff', { stroke: '#ffffff', sw: 0.05 }); g.restore(); }); tex.needsUpdate = true; };
  draw(); fontsFor(WORDS, 9000).then((ok) => ok && draw()); onRebake('street_tower', draw);
  const root = new THREE.Group(); root.position.set(TOWER.at[0], 0, TOWER.at[1]); root.rotation.y = TOWER.at[2]; root.name = 'tower';
  const G = whole('tower'), k = new Kit({ ao: 0 }), wall = '#4a4a5c'; if (!G) { k.add(box(18, 40, 12, 0.3), wall, 'matte', { y: TOWER.y - 21.6, z: -6 }); k.add(box(18.6, 0.6, 12.6, 0.1), '#7a7480', 'satin', { y: TOWER.y - 1.5, z: -6 }); k.add(box(WIDE + 0.8, 0.22, 0.4, 0), INK, 'satin', { y: TOWER.y - 1.16, z: 0.1 }); k.add(box(WIDE + 0.8, 0.14, 0.2, 0), INK, 'satin', { y: TOWER.y + 1.1, z: -0.1 }); for (let i = 0; i < 9; i++) { const x = -WIDE / 2 + (i * WIDE) / 8; k.add(box(0.12, 2.4, 0.12, 0), INK, 'satin', { x, y: TOWER.y, z: -0.25 }); k.add(box(0.1, 2.6, 0.1, 0), INK, 'satin', { x, y: TOWER.y - 0.2, z: -1.2, rx: 0.6 }); } for (let y = 0; y < 5; y++) for (let x = 0; x < 9; x++) k.add(box(1.3, 0.9, 0.06, 0), (x * 7 + y * 3) % 4 ? '#6a7a90' : '#ffd48a', (x * 7 + y * 3) % 4 ? 'satin' : [0.5, 0, 0.5], { x: -8 + x * 2, y: TOWER.y - 3.2 - y * 1.7, z: 0.02 }); k.add(cyl(0.12, 0.05, 5, 6, 0), INK, 'satin', { x: 6.5, y: TOWER.y + 1.2, z: -6 }); }
  const body = new THREE.Mesh(G || k.geometry(), toyMat); if (G) { body.scale.setScalar(1.18); body.position.set(0, TOWER.y - 41.8 * 1.18, 0.93); } // GPT 的楼从地面量起，牌子正中在 41.8 米、宽 14 米，放大一点才装得下六个字；字贴在牌子前面
  body.castShadow = body.receiveShadow = false; body.name = 'tower body'; body.updateMatrix(); body.matrixAutoUpdate = false; body.renderOrder = 5;
  const w = WIDE / (n + (SPACE ? 0.5 : 0)), geo = new THREE.PlaneGeometry(Math.min(w, HT * 1.16), HT), k0 = new Float32Array(n), cell = new Float32Array(n); for (let i = 0; i < n; i++) cell[i] = i; geo.setAttribute('aOn', new THREE.InstancedBufferAttribute(k0, 1)); geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cell, 1));
  const mat = (MAT ||= signMat()); mat.uniforms.map.value = tex;
  const signs = new THREE.InstancedMesh(geo, mat, n), m = new THREE.Matrix4(); for (let i = 0; i < n; i++) signs.setMatrixAt(i, m.makeTranslation(-WIDE / 2 + w * (i + 0.5 + (SPACE && i >= SPACE ? 0.5 : 0)), TOWER.y, 0.16)); signs.frustumCulled = false; signs.name = 'tower letters'; signs.renderOrder = 20; root.add(body, signs);
  const on = geo.attributes.aOn, want = new Float32Array(n).fill(1), jit = new Float32Array(n), cur = new Float32Array(n).fill(1); let left = n, last = 0; on.array.set(cur);
  return { root, signs, mat, tris: (G ? G.index.count / 3 : k.tris) + n * 2,
    /** 灭到只剩 6 − k 个字；k 是赢了几次大活。now 不演，直接摆成那样 */
    set(k, now = false) { const l = Math.max(0, n - k); for (let i = 0; i < n; i++) { if (i >= l && want[i] && !now) jit[i] = 1.2; want[i] = i < l ? 1 : 0; if (now) { cur[i] = want[i]; jit[i] = 0; } } left = l; on.array.set(cur); on.needsUpdate = true; },
    get left() { return left; },
    /** 第 i 个字抖一下 */
    flicker(i = left - 1, secs = 0.9) { if (i >= 0 && i < n) jit[i] = Math.max(jit[i], secs); },
    /** 六个字都灭了以后整块牌子往下歪：k 歪到几成 */
    droop(k = 1) { const a = -.09 * k, px = -WIDE / 2, py = TOWER.y + HT / 2; signs.rotation.z = a; signs.position.set(px - Math.cos(a) * px + Math.sin(a) * py, py - Math.sin(a) * px - Math.cos(a) * py, 0); }, // 左上角那颗钉子还挂着，绕它往下掉
    /** 全灭或全亮（开场亮起来那一下） */
    power(k) { for (let i = 0; i < n; i++) want[i] = i < left ? k : 0; },
    update(t, dt) { if (left === 1 && Math.floor(t / 7) !== last) { last = Math.floor(t / 7); jit[0] = 0.7; } let d = false; for (let i = 0; i < n; i++) { let v = want[i]; if (jit[i] > 0) { jit[i] -= dt; const q = Math.sin(t * 61 + i * 7) + Math.sin(t * 23.7 + i); v = q > 0.1 ? 1 : 0.12; if (jit[i] <= 0) v = want[i]; } if (Math.abs(cur[i] - v) > 0.001) { cur[i] += (v - cur[i]) * Math.min(1, dt * 26); d = true; } } if (d) { on.array.set(cur); on.needsUpdate = true; } },
    dispose() { onRebake('street_tower'); if (!G) body.geometry.dispose(); geo.dispose(); tex.dispose(); signs.dispose(); } };
}
