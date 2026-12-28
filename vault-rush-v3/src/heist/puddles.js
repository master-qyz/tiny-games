// 地上的水和油：金鱼缸洒的、老发动机漏的、喷淋浇的都放在这里。只管画出来和“这一点踩着什么”，滑不滑、摔不摔由放的人自己问 at() 再定。
// 用法：const W = puddlesOf(S);  W.add(x, z, 半径, 'water'|'oil', 留几秒);  W.at(x, z) → 'water' | 'oil' | null
// 全场一个 InstancedMesh、一次绘制，最多 40 滩，满了就挤掉最老的一滩。要在 build() 里先叫一次 puddlesOf(S)，进场时着色器才编得到。
import * as THREE from 'three';
import { clamp, easeOutBack } from '../core/util.js';

const MAX = 40, GROW = 0.35, DRY = 1.6, SEG = 26, LOOK = { water: ['#8fd4ea', 0.5], oil: ['#1a1016', 0.86] }; // 几秒摊开、最后几秒缩干；颜色、浓淡
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _c = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0);

/** 一滩：边上一圈起伏，中间淡、边上深，一侧一道反光 */
function blob() {
  const pos = [0, 0, 0], col = [1, 1, 1, 0.75], idx = []; for (let j = 1; j <= 2; j++) for (let i = 0; i < SEG; i++) { const a = (i / SEG) * Math.PI * 2, w = 1 + 0.09 * Math.sin(a * 3 + 0.7) + 0.06 * Math.sin(a * 5 + 2), r = (j === 1 ? 0.8 : 1) * w; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); const lit = j === 1 && a > 3.6 && a < 5 ? 1.7 : 1; col.push(lit, lit, lit, j === 1 ? 1 : 0); }
  for (let i = 0; i < SEG; i++) { const a = 1 + i, b = 1 + ((i + 1) % SEG); idx.push(0, b, a, a, b, a + SEG, b, b + SEG, a + SEG); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx); return g;
}

export class Puddles {
  constructor(S) {
    this.S = S; this.list = []; const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const m = (this.mesh = new THREE.InstancedMesh(blob(), mat, MAX)); m.name = 'puddles'; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.renderOrder = 1; for (let i = 0; i < MAX; i++) m.setColorAt(i, _c.set('#ffffff')); m.count = 0; m.visible = false; S.scene.add(m); S.warm.push(m);
  }
  /** 倒一滩。life 留几秒，不写 = 一直在。返回那一滩，改它的 life 可以提前收走 */
  add(x, z, r = 0.7, kind = 'water', life = Infinity) {
    if (this.list.length >= MAX) this.list.shift(); const q = { x, z, r, kind: LOOK[kind] ? kind : 'water', life, t: 0, yaw: ((x * 12.9 + z * 78.2) % 6.28 + 6.28) % 6.28 }; this.list.push(q); this.mesh.visible = true; return q;
  }
  /** 踩着什么。边上那一圈不算，免得擦个边就滑倒 */
  at(x, z) { for (let i = this.list.length - 1; i >= 0; i--) { const q = this.list[i], r = q.r * this._k(q) * 0.92; if ((q.x - x) ** 2 + (q.z - z) ** 2 < r * r) return q.kind; } return null; }
  /** 这一刻摊开了几成 */
  _k(q) { return Math.min(easeOutBack(clamp(q.t / GROW, 0.02, 1)), clamp((q.life - q.t) / DRY, 0, 1) ** 0.5); }
  clear() { this.list.length = 0; this.mesh.count = 0; this.mesh.visible = false; }
  update(dt) {
    const L = this.list, M = this.mesh; if (!L.length) { if (M.visible) this.clear(); return; } let n = 0; for (let i = L.length - 1; i >= 0; i--) if ((L[i].t += dt) >= L[i].life) L.splice(i, 1);
    for (const q of L) { const k = q.r * this._k(q), [c, a] = LOOK[q.kind]; _m.compose(_p.set(q.x, 0.022 + n * 0.0006, q.z), _q.setFromAxisAngle(UP, q.yaw), _s.set(k, 1, k)); M.setMatrixAt(n, _m); M.setColorAt(n++, _c.set(c).multiplyScalar(0.6 + a * 0.5)); }
    M.count = n; M.instanceMatrix.needsUpdate = true; M.instanceColor.needsUpdate = true;
  }
}
/** 今晚这一份：头一个要用的人建，之后大家共用。每帧推进挂在建它的那个插件的 update 里：puddlesOf(S).update(dt)，同一帧重复叫没事 */
export function puddlesOf(S) {
  if (S.puddles?.S === S && S.puddles.scene === S.scene) return S.puddles; const W = (S.puddles = new Puddles(S)), step = W.update.bind(W); W.scene = S.scene; W.last = -1; W.update = (dt) => { if (W.last === S.t) return; W.last = S.t; step(dt); }; return W;
}
