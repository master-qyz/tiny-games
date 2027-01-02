// slim.mjs 进.glb 出.glb 说明.txt：同一个转轴下的零件合成一块，颜色写到顶点上，再压小。转轴和说明里点过名的零件都留着
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, quantize, prune, dedup } from '@gltf-transform/functions';
import fs from 'node:fs';
const [, , src, dst, txt] = process.argv, io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const words = new Set((fs.readFileSync(txt, 'utf8').match(/[A-Z][A-Za-z]*(?:_?[A-Z0-9])?[A-Za-z0-9_]*/g) || []).filter((w) => w.length > 2)); for (const m of fs.readFileSync(txt, 'utf8').matchAll(/([A-Za-z_]+)(\d+) 到 \1?(\d+)/g)) for (let i = +m[2]; i <= +m[3]; i++) words.add(m[1] + i);
const a = await io.read(src), out = new Document(), buf = out.createBuffer(), scene = out.createScene('scene');
const mul = (a, b) => { const r = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) r[c * 4 + i] += a[k * 4 + i] * b[c * 4 + k]; return r; };
const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const nm = (m) => { const [a, b, c, , d, e, f, , g, h, i] = m; const x = [e * i - f * h, f * g - d * i, d * h - e * g, c * h - b * i, a * i - c * g, b * g - a * h, b * f - c * e, c * d - a * f, a * e - b * d], det = a * x[0] + b * x[1] + c * x[2]; return [x, det]; };
const mats = new Map();
function cls(mt) {
  const e = mt.getEmissiveFactor(), s = mt.getExtension('KHR_materials_emissive_strength')?.getEmissiveStrength() ?? 1, glow = Math.max(...e) > 0.001, al = mt.getAlphaMode() !== 'OPAQUE' || mt.getBaseColorFactor()[3] < .99, me = mt.getMetallicFactor() > .3, ds = mt.getDoubleSided();
  const key = glow ? 'glow_' + e.map((v) => v.toFixed(3)).join('_') + '_' + s : al ? 'glass_' + mt.getBaseColorFactor()[3].toFixed(2) : (me ? 'metal' : 'flat') + (ds ? '2' : '');
  if (!mats.has(key)) { const m = out.createMaterial(key.split('_')[0]).setRoughnessFactor(al ? .15 : me ? .35 : .7).setMetallicFactor(me ? .6 : 0).setDoubleSided(ds || al); if (al) m.setAlphaMode('BLEND').setBaseColorFactor([1, 1, 1, mt.getBaseColorFactor()[3]]); if (glow) { m.setEmissiveFactor(e.map((v) => Math.min(1, v))); const ex = mt.getExtension('KHR_materials_emissive_strength'); if (ex) { const E = out.createExtension(ALL_EXTENSIONS.find((x) => x.EXTENSION_NAME === 'KHR_materials_emissive_strength')); m.setExtension('KHR_materials_emissive_strength', E.createEmissiveStrength().setEmissiveStrength(ex.getEmissiveStrength())); } } mats.set(key, m); }
  return [key, mats.get(key)];
}
const bags = new Map(); let n0 = 0, n1 = 0;
function add(host, prim, M) {
  n0++; const [key, mat] = cls(prim.getMaterial()); let hb = bags.get(host); if (!hb) bags.set(host, hb = new Map()); let b = hb.get(key); if (!b) hb.set(key, b = { mat, p: [], n: [], c: [], i: [] });
  const P = prim.getAttribute('POSITION'), N = prim.getAttribute('NORMAL'), X = prim.getIndices(), K = prim.getAttribute('COLOR_0'), kv = [], base = b.p.length / 3, c = prim.getMaterial().getBaseColorFactor(), [nx, det] = nm(M), v = [], o = [];
  for (let i = 0; i < P.getCount(); i++) { P.getElement(i, v); b.p.push(M[0] * v[0] + M[4] * v[1] + M[8] * v[2] + M[12], M[1] * v[0] + M[5] * v[1] + M[9] * v[2] + M[13], M[2] * v[0] + M[6] * v[1] + M[10] * v[2] + M[14]); N.getElement(i, o); const q = [nx[0] * o[0] + nx[3] * o[1] + nx[6] * o[2], nx[1] * o[0] + nx[4] * o[1] + nx[7] * o[2], nx[2] * o[0] + nx[5] * o[1] + nx[8] * o[2]], s = Math.sign(det) || 1, l = s / (Math.hypot(...q) || 1); b.n.push(q[0] * l, q[1] * l, q[2] * l); if (K) K.getElement(i, kv); b.c.push(...c.slice(0, 3).map((v, j) => K ? v * kv[j] : v), 1); /* 脚本里自己在顶点上涂过色的，乘上去 */ }
  const cnt = X ? X.getCount() : P.getCount(); for (let i = 0; i < cnt; i += 3) { const t = [0, 1, 2].map((k) => base + (X ? X.getScalar(i + k) : i + k)); if (det < 0) t.reverse(); b.i.push(...t); }
}
function go(nd, host, M) {
  const keep = !nd.getMesh() || words.has(nd.getName()); let h = host, W = mul(M, nd.getMatrix());
  if (keep && nd.getName() !== 'Scene') { h = out.createNode(nd.getName()).setMatrix(W); host ? host.addChild(h) : scene.addChild(h); W = I; }
  if (!h) { h = go.root ||= (() => { const r = out.createNode('Still'); scene.addChild(r); return r; })(); }
  if (nd.getMesh()) for (const p of nd.getMesh().listPrimitives()) add(h, p, W);
  for (const c of nd.listChildren()) go(c, h, W);
}
for (const n of a.getRoot().listScenes()[0].listChildren()) go(n, null, I);
for (const [h, hb] of bags) { const m = out.createMesh(h.getName()); h.addChild(out.createNode(h.getName() + '_m').setMesh(m)); /* 零件挂在转轴下头，压小的时候转轴不动 */ for (const b of hb.values()) { n1++; const A = (t, d) => out.createAccessor().setType(t).setArray(d).setBuffer(buf), C = new Uint16Array(b.c.map((v) => Math.round(Math.min(1, v) * 65535))); m.addPrimitive(out.createPrimitive().setMaterial(b.mat).setAttribute('POSITION', A('VEC3', new Float32Array(b.p))).setAttribute('NORMAL', A('VEC3', new Float32Array(b.n))).setAttribute('COLOR_0', A('VEC4', C).setNormalized(true)).setIndices(A('SCALAR', b.p.length / 3 > 65535 ? new Uint32Array(b.i) : new Uint16Array(b.i)))); } }
await out.transform(weld(), dedup(), quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeColor: 16 }), prune({ keepLeaves: true }));
await io.write(dst, out); console.log(dst.split('/').pop(), '块', n0, '→', n1, ' ', fs.statSync(src).size >> 10, '→', fs.statSync(dst).size >> 10, 'KB');
