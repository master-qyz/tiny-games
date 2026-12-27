// 珊瑚色螺旋电缆：一头插在竿尾，一头插在船上的音箱。一根静态的管子，形状全在顶点着色器里由两端位置算出来，每帧只改四个向量。
import * as THREE from 'three';
import { patchMaterial } from '../shared';

const NT = 430, NS = 5, TURN = 34;
export class Cable {
  mesh: THREE.Mesh; private u = { uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3(0, 0, 1) }, uDa: { value: new THREE.Vector3(0, -1, 0) }, uDb: { value: new THREE.Vector3(0, -1, 0) }, uSg: { value: new THREE.Vector2(0.3, 0) }, uPush: { value: new THREE.Vector3() } }; private sw = new THREE.Vector2(); private sv = new THREE.Vector2(); private last = new THREE.Vector3(); private seen = false;
  constructor(parent: THREE.Object3D, det: number) {
    const nt = Math.round(NT * Math.min(1, det)), p = new Float32Array((nt + 1) * NS * 3), n = new Float32Array(p.length), ix: number[] = []; for (let i = 0; i <= nt; i++) for (let j = 0; j < NS; j++) { const o = (i * NS + j) * 3, a = (j / NS) * Math.PI * 2; p[o] = i / nt; p[o + 1] = Math.cos(a); p[o + 2] = Math.sin(a); n[o + 1] = 1; if (i < nt) { const b = i * NS + ((j + 1) % NS), c = i * NS + j; ix.push(c, c + NS, b, b, c + NS, b + NS); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setIndex(ix); const m = new THREE.MeshStandardMaterial({ color: new THREE.Color('#FF4D5E'), roughness: 0.5, metalness: 0, emissive: new THREE.Color('#FF4D5E'), emissiveIntensity: 0.06, side: THREE.DoubleSide });
    patchMaterial(m, { gloss: true, react: 0.5, uniforms: this.u as unknown as Record<string, { value: unknown }>, vertPars: /* glsl */ `uniform vec3 uA, uB, uDa, uDb, uPush; uniform vec2 uSg;
      vec3 cbC(float t) { float k = 1.0 - t; vec3 a = uA + uDa * 0.34, b = uB + uDb * 0.34, s = vec3(0.0, uSg.x, 0.0); a += uPush; b += uPush * 0.7; a.y -= s.y; b.y -= s.y; return k * k * k * uA + 3.0 * k * k * t * a + 3.0 * k * t * t * b + t * t * t * uB; }
      vec3 cbP(float t) { vec3 c = cbC(t), d = normalize(cbC(min(t + 0.01, 1.0)) - cbC(max(t - 0.01, 0.0)) + vec3(1e-5)), n = normalize(cross(d, vec3(0.13, 0.05, 0.99))), b = cross(d, n); float w = t * ${(TURN * Math.PI * 2).toFixed(2)}, r = 0.03 * smoothstep(0.02, 0.12, t) * smoothstep(0.98, 0.88, t); return c + (n * cos(w) + b * sin(w)) * r + b * uSg.y * 4.0 * t * (1.0 - t); }`,
      vert: /* glsl */ `{ float t = position.x; vec3 p0 = cbP(t), p1 = cbP(min(t + 0.0007, 1.0)), p2 = cbP(max(t - 0.0007, 0.0)), d = normalize(p1 - p2 + vec3(1e-6)), n = normalize(cross(d, vec3(0.31, 0.93, 0.2))), b = cross(d, n), q = n * position.y + b * position.z; transformed = p0 + q * 0.0085;
      vNormal = normalize(normalMatrix * q); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.userData.cast = 'none'; parent.add(this.mesh);
  }
  /** a b 两端（父物体坐标），da db 出线方向；floor 为甲板高，线落到甲板就摊平；push 把中段推离人的腿脚 */
  update(dt: number, a: THREE.Vector3, b: THREE.Vector3, da: THREE.Vector3, db: THREE.Vector3, floor: number, push: THREE.Vector3) {
    const u = this.u; u.uA.value.copy(a); u.uB.value.copy(b); u.uDa.value.copy(da); u.uDb.value.copy(db); u.uPush.value.copy(push); if (!this.seen) { this.seen = true; this.last.copy(a); } const len = a.distanceTo(b), low = Math.min(a.y, b.y) - floor, sag = Math.min(Math.max(0.12, 1.25 - len * 0.45), Math.max(0.08, low * 0.95));
    this.sv.x += (-(this.sw.x) * 60 - this.sv.x * 5 - ((a.x - this.last.x) + (a.z - this.last.z)) / Math.max(dt, 1e-3) * 5) * Math.min(dt, 0.03); this.sw.x = Math.max(-0.3, Math.min(0.3, this.sw.x + this.sv.x * Math.min(dt, 0.03))); this.last.copy(a); u.uSg.value.set(sag, this.sw.x);
  }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.removeFromParent(); }
}
