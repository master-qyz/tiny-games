// 瀑布：石柱顶上挂下来的水瀑（落点一团水雾，对着太阳能看见虹）与浮岛边缘淌下的云瀑。一座岛一次绘制。
import * as THREE from 'three';
import { Rng } from '../../../core/rng';
import { LAYER, setLayer, U, GLSL_ATMOS } from '../../shared';
import { harborPad, type IslandCtx } from '../api';
import type { LocalLight } from '../../engine';
import { CELL, ORG, TN } from '../../../world/terrain';

const VERT = /* glsl */ `attribute vec4 fA; attribute vec3 fO; uniform float uTime; uniform vec3 uCam; varying vec4 vA; varying vec3 vW, vN; varying vec2 vU;
void main() { vA = fA; vU = uv; vec3 p = position; vN = normal;
  if (fA.w > 0.5) { vec3 d = normalize(uCam - fO), r = normalize(vec3(d.z, 0.0, -d.x)); float k = fract(uTime * 0.06 + fA.z), s = fA.x * (0.55 - 0.1 * fA.y + (0.8 + 0.2 * fA.y) * k); p = fO + vec3(cos(fA.z * 40.0), 0.0, sin(fA.z * 40.0)) * fA.x * 0.5 * k + r * (uv.x - 0.5) * s * 1.7 + vec3(0.0, (uv.y - 0.32) * s + k * fA.x * (0.45 + fA.y), 0.0) + vec3(0.8, 0.0, 0.6) * k * k * fA.x * fA.y * 0.5; vA.y = sin(3.14159 * k); vN = d; }
  vW = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`;
const FRAG = /* glsl */ `uniform sampler2DArray uMat; uniform vec3 uSunCol, uSkyAmb, uTint; uniform float uTime, uCloud; varying vec4 vA; varying vec3 vW, vN; varying vec2 vU; ${GLSL_ATMOS}
vec3 bow(float t) { return clamp(vec3(1.6 - abs(t * 3.2 - 0.4) * 1.5, 1.4 - abs(t * 3.2 - 1.5) * 1.5, 1.4 - abs(t * 3.2 - 2.7) * 1.4), 0.0, 1.0); }
void main() { vec3 V = normalize(uCam - vW); float wrap = 0.55 + 0.45 * dot(normalize(vN), uSunDir), a; vec3 c;
  if (vA.w > 0.5) { vec2 q = vU * 2.0 - 1.0; float n = texture(uMat, vec3(vU * 0.4 + vA.z * 3.1 + uTime * 0.01, 3.0)).z; a = smoothstep(1.0, 0.15, length(q) + (n - 0.5) * 0.7) * vA.y * mix(0.3, 0.62, uCloud); c = (uSkyAmb * 1.25 + uSunCol * 0.3 * wrap) * uTint; float h = 1.0 - dot(V, -uSunDir), t = (acos(clamp(dot(-V, -uSunDir), -1.0, 1.0)) - 0.68) / 0.075; if (t > 0.0 && t < 1.0) c += bow(1.0 - t) * uSunCol * 0.16 * (1.0 - uCloud) * step(0.0, h); }
  else { float v = vA.y, u = vA.x, sp = mix(0.55, 0.05, uCloud), run = v * vA.z; vec2 s = vec2(u * 0.021 * mix(3.0, 1.0, uCloud), run * mix(0.012, 0.02, uCloud) - uTime * sp); float n = texture(uMat, vec3(s, 1.0)).z, m = texture(uMat, vec3(s * vec2(2.7, 1.7) + 0.37, uCloud > 0.5 ? 3.0 : 1.0)).z, e = 1.0 - abs(vU.x * 2.0 - 1.0), k = n * 0.6 + m * 0.4;
    a = smoothstep(0.0, mix(0.35, 0.75, uCloud), e * mix(1.0, 1.25, uCloud) + (k - 0.5) * mix(0.7, 1.9, uCloud) - 0.12 * uCloud) * smoothstep(0.0, mix(0.05, 0.22, uCloud), v + (m - 0.5) * 0.2 * uCloud) * mix(1.0 - 0.35 * v, pow(1.0 - v, 0.8), uCloud) * mix(0.55 + 0.6 * k, 0.5 + 0.9 * k, uCloud); c = uTint * (uSkyAmb * 1.15 + uSunCol * 0.3 * wrap) * (0.72 + 0.55 * k); }
  if (a < 0.01) discard; gl_FragColor = vec4(atmos(c, vW), clamp(a, 0.0, 0.96)); }`;

export function falls(c: IslandCtx, uMat: THREE.Texture | null): { object: THREE.Mesh; lod(d: number): void; dispose(): void } | null {
  const own = c.own, kind = c.def.kind, cloud = kind === 'sky', steam = kind === 'volcano' && c.def.h > 100; if (!own || !uMat || (kind !== 'mesa' && !cloud && !steam)) return null;
  const lights: LocalLight[] = [];
  const R = new Rng(c.def.seed * 271 + 9), pos: number[] = [], nor: number[] = [], uv: number[] = [], fA: number[] = [], fO: number[] = [], idx: number[] = [], low = c.q.level === 'low';
  const vert = (p: number[], n: number[], u: number, v: number, a: number[], o: number[]) => { pos.push(...p); nor.push(...n); uv.push(u, v); fA.push(...a); fO.push(...o); return pos.length / 3 - 1; };
  if (steam) { // 熔岩入海口：一柱蒸汽，脚下一盏橙灯
    const D = c.def, hit: [number, number][] = [], mask = (x: number, z: number) => { for (const t of own.tiles) { const i = Math.round((x - ORG) / CELL) - t.ix, j = Math.round((z - ORG) / CELL) - t.iz; if (i >= 0 && j >= 0 && i < TN && j < TN) return t.m[j * TN + i]!; } return 0; };
    for (let k = 0; k < 420; k++) { const a = (k / 420) * 6.2832; let r = D.r * 1.3; while (r > D.r * 0.4 && c.heightAt(D.x + Math.cos(a) * r, D.z + Math.sin(a) * r) < 0.6) r -= 2; const x = D.x + Math.cos(a) * r, z = D.z + Math.sin(a) * r; if (mask(x - Math.cos(a) * 9, z - Math.sin(a) * 9) > 120 && hit.every(([p, q]) => Math.hypot(p - x, q - z) > 46)) hit.push([x, z]); }
    for (const [x, z] of hit) { const n = low ? 4 : 9; for (let q = 0; q < n; q++) { const sz = R.range(20, 34), o = [x + R.range(-8, 8), 1, z + R.range(-8, 8)], b = pos.length / 3, ph = R.next() * 0.06; for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) vert(o, [0, 1, 0], u, v, [sz, 2.2, q / n + ph, 1], o); idx.push(b, b + 1, b + 2, b, b + 2, b + 3); } lights.push(c.engine.lights.add({ x, y: 5, z, r: 60, col: [26, 7, 1], prio: 1 })); }
  }
  const pad = harborPad(c.def), pa = pad ? Math.atan2(pad.dir[1], pad.dir[0]) : null;
  if (!steam) own.meshes.forEach((m, mi) => {
    const s = own.monos[mi]!, main = s.x === c.def.x && s.z === c.def.z; if (!m.grid || (s.kind !== 'sky' && s.kind !== 'tower')) return; if (!cloud && (s.y1 < 70 || !R.chance(0.42))) return;
    const [nu, nv, lip] = m.grid, W = nu + 1, P = m.pos, n = cloud ? (main ? 7 : 1) : 1, cx = P[nv * W * 3]!, cz = P[nv * W * 3 + 2]!;
    for (let f = 0; f < n; f++) {
      const pick = () => { for (let t = 0; ; t++) { const i = R.int(0, nu - 1), b = (lip * W + i) * 3, e = Math.atan2(P[b + 2]! - cz, P[b]! - cx); if (!main || !cloud || pa === null || t > 20 || Math.abs(((e - pa + Math.PI * 5) % (Math.PI * 2)) - Math.PI) > 0.7) return b; } }; // 云瀑让开渡口的方向
      const k = pick(), x = P[k]!, y = P[k + 1]!, z = P[k + 2]!, a = Math.atan2(z - cz, x - cx), dx = Math.cos(a), dz = Math.sin(a), w = cloud ? s.r * (main ? R.range(0.1, 0.2) : 0.7) : R.range(5, 9), bottom = cloud ? y - (main ? R.range(46, 90) : s.r * 2.4) : 0.4, H = y - bottom, S = low ? 6 : 12, C = 6, out = cloud ? H * 0.16 : 4 + H * 0.045, base = pos.length / 3;
      if (!cloud && c.heightAt(x + dx * out, z + dz * out) > 0.2) continue; // 落点要在水里
      for (let j = 0; j <= S; j++) for (let i = 0; i <= C; i++) { const v = j / S, u = i / C - 0.5, t = v < 0.12 ? 0 : (v - 0.12) / 0.88, lipIn = v < 0.12 ? (1 - v / 0.12) * (cloud ? w * 0.4 : 5) : 0, o2 = (cloud ? 1.2 : 0.8) - lipIn + out * Math.sqrt(t), wd = w * (1 + (cloud ? 0.55 : 0.18) * t), bul = (0.25 - u * u) * w * (cloud ? 0.7 : 0.35), yy = y + (cloud ? 1.2 : 0.5) + (v < 0.12 ? 0.3 : 0) - t * H; vert([x + dx * (o2 + bul) - dz * u * wd, yy, z + dz * (o2 + bul) + dx * u * wd], [dx, 0.35, dz], u + 0.5, 1 - v, [u * wd + f * 17, v, H, 0], [0, 0, 0]); }
      for (let j = 0; j < S; j++) for (let i = 0; i < C; i++) { const q = base + j * (C + 1) + i; idx.push(q, q + C + 1, q + 1, q + 1, q + C + 1, q + C + 2); }
      const np = low ? 3 : cloud ? 9 : 7; for (let q = 0; q < np; q++) { const fq = cloud ? 1 - (q / np) * 0.95 : 1, sz = cloud ? w * R.range(0.7, 1.7) : R.range(11, 20), side = cloud ? R.range(-0.5, 0.5) * w : 0, o = [x + dx * (out * Math.sqrt(fq) + 1) - dz * side, cloud ? y - H * fq : 1.5, z + dz * (out * Math.sqrt(fq) + 1) + dx * side], b = pos.length / 3, ph = q / np + R.next() * 0.05; for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) vert(o, [0, 1, 0], u, v, [sz, 0, ph, 1], o); idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    }
  });
  if (!idx.length) return null;
  const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['fA', fA, 4], ['fO', fO, 3]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); g.setIndex(idx); g.computeBoundingSphere(); g.boundingSphere!.radius += 30;
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uCam: U.uCam, uSunDir: U.uSunDir, uSunCol: U.uSunCol, uSkyAmb: U.uSkyAmb, uFogCol: U.uFogCol, uFogSun: U.uFogSun, uFogBack: U.uFogBack, uFogDir: U.uFogDir, uFogDen: U.uFogDen, uFogHeight: U.uFogHeight, uMat: { value: uMat }, uCloud: { value: cloud ? 1 : 0 }, uTint: { value: cloud ? new THREE.Vector3(1.06, 0.98, 1.05) : steam ? new THREE.Vector3(1.1, 0.86, 0.8) : new THREE.Vector3(0.95, 1, 1.02) } }, vertexShader: VERT, fragmentShader: FRAG });
  const o = new THREE.Mesh(g, mat); o.name = 'falls'; o.renderOrder = 3; setLayer(o, LAYER.FX);
  return { object: o, lod(d) { o.visible = d - c.def.r < 2400; }, dispose() { g.dispose(); mat.dispose(); for (const l of lights) c.engine.lights.remove(l); } };
}
