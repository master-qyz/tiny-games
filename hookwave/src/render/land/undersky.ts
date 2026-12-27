// 天海云下的太空：一座座倒悬的小浮岛，底下垂着发光藤。按 44 米小格随镜头铺开，只在镜头潜到云下时画；云层与光柱在 ocean/under.ts。
import * as THREE from 'three';
import type { Engine, FrameInfo } from '../engine';
import type { EnvState, RegionDef } from '../../core/types';
import { Rng } from '../../core/rng';
import { lerp, TAU } from '../../core/math';
import { LAYER, patchMaterial, setLayer } from '../shared';
import { n3 } from '../../world/terrain-grid';
import { Mesh3, type V } from './seabed-geo';
import type { SeabedView } from './seabed';

/** 单位半径 1、顶面在 0、根尖约 -1.7。big 大岛的根：藤与亮珠按这个倍数缩回真实尺寸，层理更密。k：0~1 岩，1~2 草皮，负数发光（小数部分选颜色） */
function islet(r: Rng, fine: boolean, big = 1): THREE.BufferGeometry {
  const m = new Mesh3(), B = big > 1, nu = B ? (fine ? 72 : 36) : fine ? 26 : 16, nv = B ? (fine ? 34 : 18) : fine ? 13 : 8, s = r.range(0, 90), W = nu + 1, P: V[] = [], tilt = [r.range(-0.25, 0.25), r.range(-0.25, 0.25)];
  const at = (u: number, v: number): V => { const a = u * TAU, c = Math.cos(a), e = Math.sin(a), t = Math.max(0, (v - 0.22) / 0.78), top = Math.min(1, v / 0.22), y = v < 0.22 ? (B ? 0.004 * (1 - top) : 0.13 * (1 - top * top) + 0.05 * n3(c * top * 2 + s, 1, e * top * 2)) : -Math.pow(t, 1.15) * 1.7, R = v < 0.22 ? top : Math.pow(1 - t, 0.72) * (1 + 0.12 * Math.sin(t * 9 + s)), q = 1 + (B ? lerp(0.12, 0.34, Math.min(1, t * 3)) : 0.3) * n3(c * 1.2 + s, t * 2.2, e * 1.2) + 0.13 * n3(c * 3.1, t * 6 + s, e * 3.1) + (B ? 0.10 * Math.abs(n3(c * 7 + s, t * 3, e * 7)) - 0.05 * Math.abs(Math.sin(t * 34 + n3(c * 2, t * 3, e * 2) * 3)) : 0); return [c * R * q + tilt[0]! * t, y + (v < 0.22 ? 0 : 0.07 * Math.min(1, t * 8) * n3(c * 2 + s, 4, e * 2)), e * R * q + tilt[1]! * t]; };
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(at((i % nu) / nu, j / nv));
  const a = new THREE.Vector3(), b = new THREE.Vector3(); for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const l = P[j * W + ((i + nu - 1) % nu)]!, q = P[j * W + ((i + 1) % nu)]!, d = P[Math.min(nv, j + 1) * W + i]!, u = P[Math.max(0, j - 1) * W + i]!, v = j / nv; a.set(q[0] - l[0], q[1] - l[1], q[2] - l[2]); b.set(u[0] - d[0], u[1] - d[1], u[2] - d[2]).cross(a); if (!j || b.lengthSq() < 1e-9) b.set(0, j ? -1 : 1, 0); b.normalize(); m.v(P[j * W + i]!, b.toArray() as V, v < 0.27 ? 1.2 + 0.6 * n3(P[j * W + i]![0] * 3, 2, P[j * W + i]![2] * 3) : lerp(0.75, 0.25, (v - 0.27) / 0.73)); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const o = j * W + i; m.i.push(o, o + 1, o + W, o + 1, o + W + 1, o + W); }
  // 发光藤：从沿口与底面垂下，越往下越细，隔一段一颗亮珠
  const n = B ? (fine ? 230 : 90) : fine ? 22 : 11; for (let i = 0; i < n; i++) { const u = i / n + r.range(-0.02, 0.02), p = at(((u % 1) + 1) % 1, B ? 0.27 + 0.6 * r.next() ** 1.4 : r.range(0.27, 0.62)), len = B ? r.range(12, 60) / big : r.range(0.7, 2.4), q0 = B ? 24 / big : 1, hue = r.next() < 0.6 ? 0.1 : r.next() < 0.5 ? 0.4 : 0.7, pts: V[] = [0, 0.3, 0.65, 1].map((t) => [p[0] + Math.sin(t * 3 + i) * 0.05 * q0, p[1] - len * t, p[2] + Math.cos(t * 2.4 + i) * 0.05 * q0]);
    m.pipe(pts, [0.014 * q0, 0.011 * q0, 0.008 * q0, 0.005 * q0], 3, [0.9, -1 - hue, -1 - hue, -1 - hue], [0, 0.08 * len, 0.25 * len, 0.5 * len]);
    for (let k = 1, c = Math.round((len / q0) * (fine ? 3 : 2) * (B ? 1.7 : 1)); k <= c; k++) { const t = k / c, q: V = [p[0] + Math.sin(t * 3 + i) * 0.05 * q0, p[1] - len * t, p[2] + Math.cos(t * 2.4 + i) * 0.05 * q0], z = q0 * (B ? 0.55 : 1) * r.range(0.022, 0.04) * (k === c ? 1.6 : 1); m.pipe([[q[0], q[1] + z, q[2]], [q[0], q[1], q[2]], [q[0], q[1] - z * 1.4, q[2]]], [z * 0.5, z * 1.15, z * 0.35], 3, [-2 - hue, -2 - hue, -2 - hue], [0, 0, 0].map(() => 0.5 * len * t * t)); } }
  // 顶上几丛发光的草菌
  for (let i = 0; i < (B ? 0 : fine ? 7 : 3); i++) { const p = at(r.next(), r.range(0.04, 0.17)), h = r.range(0.1, 0.26); m.pipe([[p[0], p[1] - 0.03, p[2]], [p[0], p[1] + h, p[2]]], [0.018, 0.014], 4, [0.8, 0.9]); m.dome(p[0], p[1] + h - 0.02, p[2], h * 0.55, h * 0.38, 8, 3, () => 0, -1.7, -1.7); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(m.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(m.n, 3)); g.setAttribute('kw', new THREE.Float32BufferAttribute(m.c, 2)); g.setIndex(m.i); return g;
}

const CELL = 44, REACH = 3, KINDS = 3, CAP = 26;
export function createUndersky(engine: Engine, region: RegionDef): SeabedView {
  const group = new THREE.Group(), fine = engine.q.level !== 'low', rng = new Rng(region.order * 131 + 9); group.name = 'undersky'; group.visible = false;
  const mat = patchMaterial(new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide }), { rim: 0.8, react: 0,
    vertPars: 'attribute vec2 kw; varying float vK; varying vec3 vO;\n', vert: '{ vK = kw.x; vO = position; float p = uTime * 0.8 + float(gl_InstanceID) * 1.7 + position.x * 3.0; transformed.xz += vec2(sin(p), cos(p * 0.7)) * kw.y * 0.12; }',
    fragPars: 'varying float vK; varying vec3 vO; uniform vec4 uBeat;', // 岩色要有层理，单一的粉色读不出远近
    frag: '{ vec3 rk = mix(vec3(0.09, 0.045, 0.19), vec3(0.44, 0.22, 0.34), smoothstep(0.2, 0.8, vK + 0.16 * sin(vO.y * 17.0 + 2.0 * sin(vO.x * 5.0)))), gs = mix(vec3(0.05, 0.36, 0.22), vec3(0.42, 0.62, 0.22), smoothstep(1.2, 1.8, vK)); rk *= 0.42 + 0.8 * (0.5 + 0.5 * sin(vWp.y * 1.9 + 2.2 * sin(vWp.x * 0.21) + 2.0 * sin(vWp.z * 0.17))) * (0.6 + 0.4 * sin(vWp.x * 0.9 + vWp.y * 0.7) * sin(vWp.z * 1.1 - vWp.y * 0.4)); float ms = sin(vWp.x * 0.13 + 2.0 * sin(vWp.z * 0.09)) * sin(vWp.z * 0.11 + 1.6 * sin(vWp.y * 0.17)) + 0.5 * sin(vWp.x * 0.47 - vWp.y * 0.31) * sin(vWp.z * 0.41 + vWp.y * 0.23); rk = mix(rk, vec3(0.06, 0.30, 0.20) * (0.7 + 0.5 * sin(vWp.x * 1.3 + vWp.z * 1.7)), smoothstep(0.25, 0.6, ms + (vK - 0.55)) * 0.8); diffuseColor.rgb = vK < 0.0 ? vec3(0.02, 0.1, 0.08) : mix(rk, gs, smoothstep(0.92, 1.08, vK)); }',
    fragEmissive: `if (vK < -0.5) { float b = step(1.9, -vK), h = fract(-vK); vec3 c = h < 0.25 ? vec3(0.05, 1.0, 0.72) : h < 0.55 ? vec3(1.0, 0.72, 0.18) : vec3(1.0, 0.25, 0.78); totalEmissiveRadiance += c * mix(0.7, 3.4 * (0.75 + 0.25 * sin(uTime * 0.9 + vO.y * 4.0 + vO.x * 7.0)) * (1.0 + 0.3 * uBeat.y), b); }` });
  const mesh = Array.from({ length: KINDS }, (_, i) => { const m = new THREE.InstancedMesh(islet(rng.fork('islet' + i), fine), mat, CAP); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; m.receiveShadow = false; m.name = 'islet'; group.add(m); return m; });
  // 大岛从云下看是一座倒悬的岩根。高度图只有上半面，云下那截斜坡由 land/index.ts 藏掉
  const ROOT = 200, SINK = 0.52, rootGeo = islet(rng.fork('root'), fine, ROOT), roots = region.islands.map((d, i) => { const m = new THREE.Mesh(rootGeo, mat), s = d.r * 0.95; m.position.set(d.x, 0.4, d.z); m.rotation.y = i * 2.4; m.scale.set(s, s * SINK, s); m.receiveShadow = false; m.name = 'root'; m.updateMatrixWorld(); group.add(m); return m; });
  setLayer(group, LAYER.WORLD);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), S = new THREE.Vector3(), P = new THREE.Vector3(); let at = '';
  return {
    group,
    update(_e: EnvState, f: FrameInfo) {
      const c = f.camera.position; group.visible = c.y < 1.5; if (!group.visible) return; for (const m of roots) m.visible = Math.hypot(m.position.x - c.x, m.position.z - c.z) < m.scale.x + 420; const ci = Math.floor(c.x / CELL), cj = Math.floor(c.z / CELL), k = ci + ',' + cj; if (k === at) return; at = k; for (const m of mesh) m.count = 0;
      for (let j = -REACH; j <= REACH; j++) for (let i = -REACH; i <= REACH; i++) { const r = new Rng(((ci + i + 900) * 4099 + (cj + j + 900)) * 7 + 3); for (let n = 0; n < 2; n++) {
        const x = (ci + i + r.next()) * CELL, z = (cj + j + r.next()) * CELL, s = lerp(2.6, 9.5, r.next() ** 1.6), y = -lerp(5, 58, r.next() ** 1.2) - s * 0.35, kind = r.int(0, KINDS - 1), yaw = r.next() * TAU, m = mesh[kind]!; if (m.count >= CAP || r.next() < 0.18 || region.islands.some((d) => Math.hypot(d.x - x, d.z - z) < d.r * 0.92 + s)) continue;
        M.compose(P.set(x, y, z), Q.setFromAxisAngle(Y, yaw), S.set(s, s * r.range(0.8, 1.25), s)); m.setMatrixAt(m.count++, M); } }
      for (const m of mesh) m.instanceMatrix.needsUpdate = true;
    },
    reset() { at = ''; }, dispose() { rootGeo.dispose(); for (const m of mesh) { m.geometry.dispose(); m.dispose(); } mat.dispose(); },
  };
}
