// 量穿模（在页面里跑）：把场上每个蒙皮人物真正的顶点算出来，看有没有钻进别的实物里；顺带看脚陷没陷地、悬没悬空。
// 只管找，不管判：镜头里看没看见，要看 film.mjs 拍的图。
import * as T from 'three';
import { B } from '../../src/art/characterKit.js';
const part = Object.fromEntries(Object.entries(B).map(([k, i]) => [i, k])), inv = new T.Matrix4(), box = new T.Box3(), own = new T.Box3(), v = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
const label = (o) => { const n = []; for (let p = o; p && !p.isScene && n.length < 3; p = p.parent) if (p.name) n.push(p.name); return n.join('<') || o.geometry?.name || `${o.type}#${o.id}`; };
/** 人物此刻的顶点（世界坐标），每隔 skip 个取一个；at 是它跟着哪根骨头 */
export function skinned(m, want = 1500) {
  const g = m.geometry, p = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, s = g.userData.shade, n = s && g.index ? g.index.array.subarray(0, s[0]).reduce((x, i) => Math.max(x, i + 1), 0) : p.count, skip = Math.max(1, Math.floor(n / want)), out = new Float32Array(Math.ceil(n / skip) * 3), at = [];
  m.updateWorldMatrix(true, false); if (m.skeleton.bones[0]?.updateWorldMatrix) m.skeleton.bones[0].updateWorldMatrix(true, true); m.skeleton.update(); const M = m.skeleton.boneMatrices, W = new T.Matrix4().multiplyMatrices(m.bindMode === 'detached' ? m.matrixWorld : new T.Matrix4(), new T.Matrix4());
  let k = 0; for (let i = 0; i < n; i += skip) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); let X = 0, Y = 0, Z = 0, top = 0, bone = 0; for (let j = 0; j < 4; j++) { const w = sw.getComponent(i, j); if (!w) continue; const q = si.getComponent(i, j), o = q * 16; if (w > top) { top = w; bone = q; } X += w * (M[o] * x + M[o + 4] * y + M[o + 8] * z + M[o + 12]); Y += w * (M[o + 1] * x + M[o + 5] * y + M[o + 9] * z + M[o + 13]); Z += w * (M[o + 2] * x + M[o + 6] * y + M[o + 10] * z + M[o + 14]); } v.set(X, Y, Z).applyMatrix4(W); out[k * 3] = v.x; out[k * 3 + 1] = v.y; out[k * 3 + 2] = v.z; at[k++] = part[bone] || bone; }
  return { pos: out, at, n: k };
}
/** 一块实物的三角（自己的坐标），照三个方向各分一张格子，射线只问落在同一格的那几片 */
const CELL = 40;
function tris(g) {
  if (g.userData.__tri) return g.userData.__tri; const p = g.attributes.position, i = g.index, s = g.userData.shade, r = g.drawRange, n = s ? s[0] : Math.min(i ? i.count : p.count, r.count === Infinity ? 1e9 : r.count), t = new Float32Array(n * 3); for (let k = 0; k < n; k++) { const q = i ? i.getX(k) : k; t[k * 3] = p.getX(q); t[k * 3 + 1] = p.getY(q); t[k * 3 + 2] = p.getZ(q); }
  const L = g.boundingBox, lo = L.min.toArray(), sz = L.getSize(new T.Vector3()).toArray().map((x) => Math.max(x, 1e-5)), at = (x, j) => Math.max(0, Math.min(CELL - 1, Math.floor((x - lo[j]) / sz[j] * CELL))), grid = [0, 1, 2].map((ax) => { const u = (ax + 1) % 3, w = (ax + 2) % 3, G = new Map(); for (let k = 0; k < t.length; k += 9) { const a0 = at(Math.min(t[k + u], t[k + 3 + u], t[k + 6 + u]), u), a1 = at(Math.max(t[k + u], t[k + 3 + u], t[k + 6 + u]), u), b0 = at(Math.min(t[k + w], t[k + 3 + w], t[k + 6 + w]), w), b1 = at(Math.max(t[k + w], t[k + 3 + w], t[k + 6 + w]), w); for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) { const q = a * CELL + b; let l = G.get(q); if (!l) G.set(q, (l = [])); l.push(k); } } return G; }); return (g.userData.__tri = { t, grid, at, length: t.length });
}
/** 点在不在里头：三个方向各射一条线数穿了几层，两个方向说在才算。回最近的出口有多远 */
function inside({ t, grid, at }, x, y, z) { let yes = 0, near = 9; const P = [x, y, z]; for (let ax = 0; ax < 3; ax++) { const u = (ax + 1) % 3, w = (ax + 2) % 3, pu = P[u] + 1.3e-5, pw = P[w] + 2.1e-5; let hi = 0, lo = 0; for (const k of grid[ax].get(at(pu, u) * CELL + at(pw, w)) || []) { const au = t[k + u], bu = t[k + 3 + u], cu = t[k + 6 + u], aw = t[k + w], bw = t[k + 3 + w], cw = t[k + 6 + w], d = (bu - au) * (cw - aw) - (cu - au) * (bw - aw); if (!d) continue; const s = ((pu - au) * (cw - aw) - (cu - au) * (pw - aw)) / d, r = ((bu - au) * (pw - aw) - (pu - au) * (bw - aw)) / d; if (s < 0 || r < 0 || s + r > 1) continue; const h = t[k + ax] + s * (t[k + 3 + ax] - t[k + ax]) + r * (t[k + 6 + ax] - t[k + ax]) - P[ax]; h > 0 ? hi++ : lo++; near = Math.min(near, Math.abs(h)); } if (hi & 1 && lo & 1) yes++; if (!yes && ax) return 0; } return yes > 1 ? near : 0; }
/** 量一次。回 [{ who, what, part, n, deep }]；who 是人，what 是实物，deep 米 */
export function scan(scene, { min = .025, skip = () => false, name = (m) => globalThis.__vr?.cur?.folk?.people?.[__vr.cur.folk.doll.near.find((n) => n.m === m)?.who]?.id || m.userData.prime?.[0] || globalThis.__vr?.cur?.people?.list?.find((p) => p.ch.mesh === m)?.kind || label(m) } = {}) {
  scene.updateMatrixWorld(true); const men = [], things = [], out = [];
  scene.traverse((o) => { if (!shown(o)) return; if (o.isSkinnedMesh && o.skeleton) { if (o.name !== 'folk_far' && !men.some((m) => m.skeleton === o.skeleton)) men.push(o); } else if (o.isMesh && o.geometry?.attributes?.position && !o.isInstancedMesh && !o.isBatchedMesh && !skip(o)) { const m = Array.isArray(o.material) ? o.material[0] : o.material; if (!m || m.visible === false || m.blending === T.AdditiveBlending || (m.transparent && m.opacity < .3) || m.depthWrite === false) return; things.push(o); } });
  for (const m of men) {
    const s = skinned(m), who = name(m); own.makeEmpty(); let low = 9; for (let i = 0; i < s.n; i++) { v.set(s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]); own.expandByPoint(v); low = Math.min(low, v.y); } out.push({ who, low: +low.toFixed(3) });
    for (const o of things) {
      let p = o, mine = false; for (; p; p = p.parent) if (p === m || p === m.parent) mine = true; if (mine && o.parent?.isBone !== true) continue;
      const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); box.copy(g.boundingBox).applyMatrix4(o.matrixWorld); if (!box.intersectsBox(own)) continue; const t = tris(g); if (t.length < 36 || t.length > 9 * 60000) continue; inv.copy(o.matrixWorld).invert(); const sc = o.matrixWorld.getMaxScaleOnAxis(), L = g.boundingBox, hit = {};
      for (let i = 0; i < s.n; i++) { v.set(s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]).applyMatrix4(inv); if (!L.containsPoint(v)) continue; const d = inside(t, v.x, v.y, v.z) * sc; if (d < min) continue; const h = (hit[s.at[i]] ||= [0, 0]); h[0]++; h[1] = Math.max(h[1], d); }
      for (const k in hit) out.push({ who, what: label(o), part: k, n: hit[k][0], deep: +hit[k][1].toFixed(3) });
    }
  }
  return out;
}
