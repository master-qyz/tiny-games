// 地面：每种铺法一块网格（砖样见 tiles.js），上面叠一张"痕迹"贴图（色差、污渍、墙角阴影、标线），
// 镶边、铜条、徽章用真几何体，放多近都是利落的边。高画质下由 Reflection 提供抛光倒影。
import * as THREE from 'three';
import { makeRng } from '../core/util.js';
import { FONT } from '../core/fonts.js';
import { tr } from '../i18n.js';
import { Kit, extrude, starPts, ring } from '../art/kit.js';
import { CELL } from './grid.js';
import { tileSet } from './tiles.js';
import { mix, floorLook } from './looks.js';
import { follow, FOLLOW } from '../art/toyShader.js';
import { layMarks, stencils, wear } from './marks.js';
import { bayOf } from './plan.js';
export { mix };

// 大厅砖 4 米一张：1024 = 每米 256 点，只有大厅值得；其余 512 已经比屏幕细
export const SUB = { low: 512, mid: 512, high: 512, ultra: 1024 };
const SIZE = { low: 512, mid: 512, high: 1024, ultra: 1024 }, PPM = { low: 12, mid: 16, high: 20, ultra: 28 }, YPPM = { low: 30, mid: 38, high: 48, ultra: 66 }, PAD = { low: 80, mid: 110, high: 140, ultra: 180 };

/** 地砖材质：标准材质 + 世界坐标平铺 + 痕迹贴图。box = [x0, z0, 宽, 深] 痕迹贴图盖住的范围 */
export function tileMat(set, trace, box, { rough = 1, metal = 0, wet = 0 }) {
  const m = new THREE.MeshStandardMaterial({ roughness: rough, metalness: metal }), U = { fA: { value: set.a }, fN: { value: set.n }, fD: { value: trace }, fM: { value: 1 / set.m }, fBox: { value: new THREE.Vector4(box[0], box[1], 1 / box[2], 1 / box[3]) }, fWet: { value: wet }, fT: { value: new THREE.Vector3(1, 1, 1) } }; m.userData.tint = U.fT.value;
  m.defines = { STANDARD: '' }; if (set.n) m.defines.FLOOR_N = ''; if (wet) m.defines.FLOOR_WET = ''; m.userData.tile = (R) => { if (U.fN.value) return; const s = tileSet(R, set.kind, set.colors, set.size, true); U.fA.value = s.a; U.fN.value = s.n; }; // 中低档进场时没烘法线，升档时补上
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U); sh.uniforms.uFollow = follow; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFP;').replace('#include <project_vertex>', '#include <project_vertex>\n vFP = (modelMatrix * vec4(transformed, 1.)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vFP; uniform sampler2D fA, fN, fD; uniform float fM, fWet; uniform vec4 fBox; uniform vec3 fT;\n#ifdef FLOOR_WET\nfloat wh(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }\nfloat wn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(wh(i), wh(i + vec2(1., 0.)), f.x), mix(wh(i + vec2(0., 1.)), wh(i + 1.), f.x), f.y); }\n#endif')
      .replace('#include <map_fragment>', /* glsl */`
        vec4 fa = texture2D(fA, vFP * fM); vec4 fd = texture2D(fD, vec2((vFP.x - fBox.x) * fBox.z, 1. - (vFP.y - fBox.y) * fBox.w)); vec3 fc = fa.rgb * (1. - fd.a) + fd.rgb; float fr = fa.a + fd.a * .18 * (1. - fa.a);
        #ifdef FLOOR_N
        vec4 fn = texture2D(fN, vFP * fM); vec2 fs = fn.xy * 2. - 1.; fs *= .5;
        #else
        vec4 fn = vec4(.5); vec2 fs = vec2(0.);
        #endif
        #ifdef FLOOR_WET
        { float w = smoothstep(.56, .6, wn(vFP * .42) * .62 + wn(vFP * 1.15 + 7.) * .3 + wn(vFP * 3.1) * .08 - (1. - fWet) * .1 - (fn.z - .5) * .12); fc *= mix(mix(1., .9, fWet), .7, w); fr = mix(mix(fr, .5, fWet), .05, w); fs *= 1. - w; fs += w * .02 * vec2(wn(vFP * 5.) - .5, wn(vFP * 5. + 3.) - .5); }
        #endif
        fc *= fT; diffuseColor.rgb = fc * (fc * (fc * .305306011 + .682171111) + .012522878);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * fr;')
      .replace('#include <lights_pars_begin>', '#include <lights_pars_begin>\n' + FOLLOW).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n if (uFollow.w > .001) reflectedLight.directDiffuse += followLit(normal, diffuseColor.rgb);\n reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(.4));') // 灯在抛光地面上的倒影不许过曝成白点
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(fs.x, sqrt(max(0., 1. - dot(fs, fs))), fs.y, 0.)).xyz);');
  };
  m.customProgramCacheKey = () => 'vfloor'; return m;
}

/** 换档时开关法线与水洼。R：渲染器，补烘法线用 */
export function matTier(m, wet, t, R) { if (t > 1) m.userData.tile(R); const set = (n, on) => { if (n in m.defines === on) return; if (on) m.defines[n] = ''; else delete m.defines[n]; m.needsUpdate = true; }; set('FLOOR_N', t > 1); set('FLOOR_WET', t > 0 && wet > 0); }

/** 警报时把浅色地面压暗、染一点紫红：红光才显得深，站在上面的人也更跳。k：压多少（钢板、沥青本来就深，少压） */
export const dusk = (m, a, k = 1) => m.userData.tint.set(1 - 0.27 * a * k, 1 - 0.4 * a * k, 1 - 0.36 * a * k);

/** 倒影封顶：镜面高光的尖峰（萤火点）经 mip 平均会糊成一团白，封到 1.4 就看不见了 */
function calm(m) {
  const prev = m.onBeforeCompile, pk = m.customProgramCacheKey(); m.onBeforeCompile = function (sh, r) { prev.call(this, sh, r); sh.fragmentShader = sh.fragmentShader.replace('rc * uRefC', 'min(rc, vec3(1.4)) * uRefC'); };
  m.customProgramCacheKey = () => pk + '|calm'; return m;
}

/** 画布痕迹贴图：预乘 alpha，着色器里按显示空间混合，和画布上叠画的效果一致 */
function traceTex(cv, an = 8) { const t = new THREE.CanvasTexture(cv); t.premultiplyAlpha = true; t.anisotropy = an; return t; }
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(4, Math.round(w)); c.height = Math.max(4, Math.round(h)); return c; };

/** 平铺的薄片（镶边、铜条、标线），朝上 */
export const flat = (k, x0, z0, x1, z1, y, c, surf = 'gloss') => { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); g.rotateX(-Math.PI / 2); k.add(g, c, surf, { x: (x0 + x1) / 2, y, z: (z0 + z1) / 2, ao: 0 }); };

/** 把满场的镶边按边长 size 米切成几块（共用顶点，只分索引），看不见的不画 */
function tiles(mesh, size) {
  const g = mesh.geometry, P = g.attributes.position, I = g.index.array, by = new Map(), v = new THREE.Vector3();
  for (let i = 0; i < I.length; i += 3) { const k = Math.floor((P.getX(I[i]) + P.getX(I[i + 1]) + P.getX(I[i + 2])) / 3 / size) + ',' + Math.floor((P.getZ(I[i]) + P.getZ(I[i + 1]) + P.getZ(I[i + 2])) / 3 / size); (by.get(k) || by.set(k, []).get(k)).push(I[i], I[i + 1], I[i + 2]); }
  return [...by.values()].map((idx) => {
    const q = new THREE.BufferGeometry(), b = new THREE.Box3(); for (const n in g.attributes) q.setAttribute(n, g.attributes[n]); q.setIndex(idx); for (const i of idx) b.expandByPoint(v.fromBufferAttribute(P, i));
    q.boundingBox = b; q.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); const m = new THREE.Mesh(q, mesh.material); m.name = mesh.name; m.receiveShadow = mesh.receiveShadow; m.castShadow = false; return m;
  });
}
/**
 * @returns { group, meshes, mats, quality(tier), dispose() }
 * rf：Reflection，可空；plan：摆放方案，地毯、货位、编号跟着它走（marks.js）
 */
export function buildFloor(grid, S, rf, plan = { loot: [], props: [] }) {
  const { W, H } = grid, E = S.engine, id = S.run.skin, pal = S.run.place.pal, F = floorLook(id, pal, S.run.place.id), q = E.quality, R = E.renderer, junk = [];
  const kind = (cx, cz) => (cx < 0 || cz < 0 || cx >= W || cz >= H ? ' ' : grid.floor[cz * W + cx]);
  // 墙格按象限归属邻近房间
  const quadKind = (cx, cz, sx, sz) => { const k = kind(cx, cz); if (k !== '#') return k; const n = [kind(cx, cz + sz), kind(cx + sx, cz), kind(cx + sx, cz + sz)]; return n.find((v) => v !== '#' && v !== ' ') || (n.includes(' ') ? ' ' : 'x'); };
  const parts = {}; // 类型 → 顶点
  const put = (k, x0, z0, x1, z1) => { const P = (parts[k] ||= []); P.push(x0, 0, z0, x0, 0, z1, x1, 0, z1, x0, 0, z0, x1, 0, z1, x1, 0, z0); };
  const voids = []; // 墙外侧的半格：归人行道
  let yx0 = 1e9, yx1 = -1e9, yz0 = 1e9, yz1 = -1e9;
  for (let cz = 0; cz < H; cz++) for (let cx = 0; cx < W; cx++) {
    const x = grid.ox + cx * CELL, z = grid.oz + cz * CELL, k = kind(cx, cz); if (k === ' ') continue;
    if (k === ',') { yx0 = Math.min(yx0, x); yx1 = Math.max(yx1, x + 2); yz0 = Math.min(yz0, z); yz1 = Math.max(yz1, z + 2); }
    if (k !== '#') { put(k, x, z, x + CELL, z + CELL); continue; }
    for (let i = 0; i < 4; i++) { const a = i & 1, b = i >> 1, t = quadKind(cx, cz, a ? 1 : -1, b ? 1 : -1); if (t === ' ') { voids.push([x + a, z + b, x + a + 1, z + b + 1]); continue; } put(t === 'x' ? ':' : t, x + a, z + b, x + a + 1, z + b + 1); if (t === ',') yz1 = Math.max(yz1, z + b + 1); }
  }
  // 痕迹贴图两张：全场一张低密度的（污渍、阴影），院子一张高密度的（标线、字）
  const box = [grid.ox, grid.oz, W * CELL, H * CELL], p1 = PPM[q], cvA = canvas(box[2] * p1, box[3] * p1), yb = [yx0, yz0, yx1 - yx0, yz1 - yz0], p2 = Math.min(YPPM[q], 2000 / yb[2]), cvY = canvas(yb[2] * p2, yb[3] * p2);
  paintInside(cvA.getContext('2d'), p1, grid, kind, plan); paintYard(cvY.getContext('2d'), p2, yb, grid, S); const an = E.tier > 1 ? 8 : 1, tA = traceTex(cvA, an), tY = traceTex(cvY, an); junk.push(tA, tY);

  const group = new THREE.Group(), mats = {}, meshes = [];
  for (const k in parts) {
    const f = F[k]; if (!f) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(parts[k], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(parts[k].length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    const m = (mats[k] = tileMat(tileSet(R, f.tile[0], f.tile[1], k === '.' ? SIZE[q] : k === ';' ? 512 : SUB[q], E.tier > 1), k === ',' ? tY : tA, k === ',' ? yb : box, f)); if (rf && f.strength) rf.apply(m, { strength: f.strength, edge: 0.65, blur: f.blur, gloss: k === ':' ? 0.62 : k === ',' ? 0.3 : 0.6, warp: f.warp }), calm(m);
    const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.name = 'floor' + k; group.add(mesh); meshes.push(mesh);
  }
  // 镶边、门槛、徽章
  const k = new Kit({ ao: 0 }); borders(k, grid, kind, F, pal); sills(k, grid); yardIron(k, grid, yb); const text = stencils(layMarks(k, grid, plan, id, E.tier), E.tier, an); if (text) { group.add(text); junk.push(text.material.map, text.material, text.geometry); } const em = emblem(k, grid, pal, id, rf); if (em) { group.add(em); meshes.push(em); junk.push(em.material.map); }
  const pad = loadPad(grid, q, an); group.add(pad); junk.push(pad.material.map, pad.material, pad.geometry);
  const inlay = k.mesh({ cast: false }); inlay.name = 'inlay'; for (const m of tiles(inlay, S.level?.blocks?.inlay || (E.tier > 1 ? 22 : 16))) { group.add(m); meshes.push(m); }
  return {
    group, meshes, mats, voids, box: yb,
    /** 换画质档：中低档不采法线，低档没有水洼 */
    quality(t) { for (const c in mats) matTier(mats[c], F[c].wet, t, R); },
    alarm(a) { for (const c in mats) dusk(mats[c], a, c === '.' ? 1 : c === ';' ? 0.6 : 0.35); if (em) em.material.color.setRGB(1 - 0.45 * a, 1 - 0.62 * a, 1 - 0.58 * a); },
    dispose() { junk.forEach((t) => t.dispose()); },
  };
}

// ---------------------------------------------------------------- 痕迹
const shadeOf = (g, D) => (x0, y0, x1, y1, blur, a, off = 0, c = '46,26,30') => { g.save(); g.shadowColor = `rgba(${c},${a})`; g.shadowBlur = blur; g.shadowOffsetX = D; g.shadowOffsetY = off; g.fillStyle = '#000'; g.fillRect(x0 - D, y0, x1 - x0, y1 - y0); g.restore(); };
function paintInside(g, ppm, grid, kind, plan) {
  const { W, H } = grid, S = CELL * ppm, rng = makeRng(77), X = (x) => (x - grid.ox) * ppm, Z = (z) => (z - grid.oz) * ppm, shade = shadeOf(g, g.canvas.width + 400);
  // 每块砖一点深浅，免得看出平铺
  for (let cz = 0; cz < H * 2; cz++) for (let cx = 0; cx < W * 2; cx++) { const k = kind(cx >> 1, cz >> 1); if (k !== '.' && k !== ':') continue; const v = rng() - 0.5; g.fillStyle = v > 0 ? `rgba(255,248,232,${v * 0.12})` : `rgba(120,70,40,${-v * 0.12})`; g.fillRect((cx * S) / 2, (cz * S) / 2, S / 2, S / 2); }
  // 大片的旧色与走道磨损
  for (let i = 0; i < W * H * 0.16; i++) { const cx = rng() * W, cz = rng() * H, k = kind(cx | 0, cz | 0); if (k === ' ' || k === ',' || k === '#') continue; const x = cx * S, y = cz * S, r = (0.8 + rng() * 2) * ppm, gr = g.createRadialGradient(x, y, 0, x, y, r), c = rng() < 0.4 ? '120,72,44' : '255,248,230'; gr.addColorStop(0, `rgba(${c},${0.04 + rng() * 0.05})`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
  // 地毯四周的影子（毯子有厚度）
  for (let cz = 0; cz < H; cz++) for (let cx = 0; cx < W; cx++) if (kind(cx, cz) === ';') for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (kind(cx + dx, cz + dz) === '.') { const x = cx * S, y = cz * S, w = 0.16 * ppm; g.fillStyle = 'rgba(40,20,14,.3)'; if (dx) g.fillRect(dx > 0 ? x + S : x - w, y, w, S); else g.fillRect(x, dz > 0 ? y + S : y - w, S, w); }
  wear(g, ppm, grid, plan, X, Z);
  // 墙角变暗：宽的一层是环境，窄的一层是踢脚线积灰
  for (const w of grid.walls) { shade(X(w.x0), Z(w.z0), X(w.x1), Z(w.z1), 1.3 * ppm, 0.28); shade(X(w.x0), Z(w.z0), X(w.x1), Z(w.z1), 0.35 * ppm, 0.4); }
  for (const s of grid.solids) if (s.tag === 'prop') { shade(X(s.x0), Z(s.z0), X(s.x1), Z(s.z1), 0.8 * ppm, 0.42); shade(X(s.x0), Z(s.z0), X(s.x1), Z(s.z1), 0.25 * ppm, 0.45); }
  for (const c of grid.circles) shade(X(c.x - c.r * 0.8), Z(c.z - c.r * 0.7), X(c.x + c.r * 0.8), Z(c.z + c.r * 0.7), 0.7 * ppm, 0.5);
}

/** 押运车位：黄框、两头斜纹、中间一行字。车没来的晚上就空着 */
function truckBay(g, M, x, y, { w, l }) {
  const Y = 'rgba(255,192,46,.92)', W = w * M, D = l * M, b = 0.12 * M, s = 0.5 * M; g.save(); g.translate(x, y); g.fillStyle = 'rgba(34,36,52,.24)'; g.fillRect(-W / 2, -D / 2, W, D); g.strokeStyle = g.fillStyle = Y; g.lineWidth = b; g.strokeRect(-W / 2, -D / 2, W, D);
  for (const e of [-1, 1]) { g.save(); g.beginPath(); g.rect(-W / 2, e < 0 ? -D / 2 : D / 2 - s, W, s); g.clip(); g.lineWidth = 0.17 * M; for (let i = -W; i < W; i += 0.42 * M) { g.beginPath(); g.moveTo(i, (e * D) / 2 - (e < 0 ? 0 : s)); g.lineTo(i + s, (e * D) / 2 + (e < 0 ? s : 0)); g.stroke(); } g.restore(); }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${0.62 * M}px ${FONT.display}`; g.fillText(tr('押运车位', 'ARMORED'), 0, 0, W * 0.84); g.restore();
}
function paintYard(g, ppm, [bx, bz, bw, bh], grid, S) {
  const X = (x) => (x - bx) * ppm, Z = (z) => (z - bz) * ppm, v = grid.van, rng = makeRng(S.run.skin * 31 + 5), shade = shadeOf(g, g.canvas.width + 600), M = ppm;
  // 修补过的路面
  for (let i = 0; i < 5; i++) { const w = (1 + rng() * 2.4) * M, h = (0.7 + rng() * 1.4) * M, x = rng() * (g.canvas.width - w), y = rng() * (g.canvas.height - h); g.fillStyle = `rgba(40,42,60,${0.08 + rng() * 0.08})`; g.beginPath(); g.roundRect(x, y, w, h, 0.05 * M); g.fill(); g.strokeStyle = 'rgba(28,28,44,.14)'; g.lineWidth = 0.045 * M; g.stroke(); }
  // 灰尘、水渍（一圈圈的边）
  for (let i = 0; i < 14; i++) { const x = rng() * g.canvas.width, y = rng() * g.canvas.height, r = (0.8 + rng() * 2.6) * M, gr = g.createRadialGradient(x, y, 0, x, y, r), c = rng() < 0.5 ? '40,40,62' : '255,240,214'; gr.addColorStop(0, `rgba(${c},${0.04 + rng() * 0.06})`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
  for (let i = 0; i < 3; i++) { const x = rng() * g.canvas.width, y = rng() * g.canvas.height, r = (0.35 + rng() * 0.6) * M; g.save(); g.translate(x, y); g.rotate(rng() * 6); g.scale(1, 0.6 + rng() * 0.3); g.fillStyle = 'rgba(36,38,58,.13)'; g.beginPath(); for (let a = 0; a <= 24; a++) { const t = (a / 24) * 6.2832, q = r * (0.86 + 0.16 * Math.sin(t * 3 + i) + 0.06 * Math.sin(t * 7)); g.lineTo(Math.cos(t) * q, Math.sin(t) * q); } g.fill(); g.strokeStyle = 'rgba(255,244,224,.1)'; g.lineWidth = 0.035 * M; g.stroke(); g.restore(); }
  // 轮胎印：倒车进库的两道弧，外加一次急刹
  const track = (pts, w, a) => { g.save(); g.lineCap = 'butt'; for (const o of [-0.78, 0.78]) { g.beginPath(); pts.forEach(([x, z], i) => { const n = pts[Math.min(i + 1, pts.length - 1)], p = pts[Math.max(0, i - 1)], l = Math.hypot(n[0] - p[0], n[1] - p[1]) || 1, px = X(x - ((n[1] - p[1]) / l) * o), pz = Z(z + ((n[0] - p[0]) / l) * o); g[i ? 'lineTo' : 'moveTo'](px, pz); }); g.strokeStyle = `rgba(16,12,14,${a})`; g.lineWidth = w * M; g.stroke(); g.setLineDash([0.05 * M, 0.05 * M]); g.strokeStyle = `rgba(10,8,10,${a * 0.8})`; g.lineWidth = w * 0.55 * M; g.stroke(); g.setLineDash([]); } g.restore(); };
  const arc = (x, z, r, a0, a1, n = 22) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [x + Math.cos(a) * r, z + Math.sin(a) * r]; });
  track([[v.x, bz - 1], [v.x + 0.02, v.rear - 0.6]], 0.24, 0.17); track(arc(v.x + 8.4, v.rear - 1.4, 7.6, Math.PI * 0.98, Math.PI * 1.42), 0.22, 0.13); track(arc(v.x - 9.4, v.rear + 2.2, 7.4, -Math.PI * 0.03, -Math.PI * 0.45), 0.22, 0.1);
  // 车位线与编号：漆面磨花
  const white = 'rgba(255,250,236,.9)', bay = bayOf(grid, grid.map), bays = [], L = (x0, z0, x1, z1, w = 0.11, c = white) => { g.fillStyle = c; g.fillRect(X(Math.min(x0, x1) - w / 2), Z(Math.min(z0, z1) - w / 2), (Math.abs(x1 - x0) + w) * M, (Math.abs(z1 - z0) + w) * M); };
  const zt = v.rear - 5.5, zb = v.rear - 0.1; for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const x = v.x + s * (2.7 + i * 2.9), m = v.x + s * (2.7 + (i - 0.5) * 2.9); if (x < bx + 0.6 || x > bx + bw - 0.6) break; if (!bay || Math.abs(x - bay.x) > bay.w / 2 + 0.2) L(x, zt, x, zb); if (i > 0 && (!bay || Math.abs(m - bay.x) > bay.w / 2 + 0.7)) bays.push(m); }
  if (bay) truckBay(g, M, X(bay.x), Z(bay.z), bay);
  g.textAlign = 'center'; g.textBaseline = 'middle'; bays.sort((a, b) => a - b).forEach((x, i) => { g.save(); g.translate(X(x), Z(zb - 0.75)); g.font = `700 ${1.05 * M}px ${FONT.num}`; g.fillStyle = white; g.fillText(String(21 + i), 0, 0); g.restore(); L(x - 0.95, zt + 0.35, x + 0.95, zt + 0.35, 0.13, 'rgba(255,250,236,.55)'); });
  // 上车点
  { const x = X(v.door.x), y = Z(v.door.z); g.fillStyle = 'rgba(232,66,34,.94)'; g.beginPath(); g.arc(x, y, 0.64 * M, 0, 7); g.fill(); g.strokeStyle = '#fff3d2'; g.lineWidth = 0.065 * M; g.beginPath(); g.arc(x, y, 0.53 * M, 0, 7); g.stroke(); g.fillStyle = '#fff3d2'; g.font = `${0.44 * M}px ${FONT.display}`; g.fillText(tr('上车', 'Drive'), x, y + 0.02 * M, 0.86 * M); }
  // 漆面磨损：随机抠掉一些小点
  g.save(); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < bw * bh * 5; i++) { const r = (0.012 + rng() * rng() * 0.06) * M; g.globalAlpha = 0.25 + rng() * 0.6; g.fillRect(rng() * g.canvas.width, rng() * g.canvas.height, r * (0.6 + rng()), r); } g.restore();
  // 阴影：墙根、车底
  for (const w of grid.walls) if (w.z1 > bz - 2 && w.z0 < bz + bh + 1) { shade(X(w.x0), Z(w.z0), X(w.x1), Z(w.z1), 1.3 * M, 0.3); shade(X(w.x0), Z(w.z0), X(w.x1), Z(w.z1), 0.3 * M, 0.4); }
  for (const s of grid.solids) if (s.tag === 'prop' && s.z1 < bz + bh) shade(X(s.x0), Z(s.z0), X(s.x1), Z(s.z1), 0.6 * M, 0.5); shade(X(v.x - 0.95), Z(v.z - 2.3), X(v.x + 0.95), Z(v.rear - 0.15), 0.6 * M, 0.8); shade(X(v.x - 0.4), Z(v.z + 0.2), X(v.x + 0.3), Z(v.z + 1), 0.3 * M, 0.5);
}

/**
 * 车尾的装车地贴：一整块，压在院子沥青和大厅地砖上面，边界就是 van.js 的 inZone（左右 1.95、车尾到车尾 +2.55）。
 * 黄黑斜纹镶边，中间深底大字，两道箭头指向车厢
 */
function loadPad(grid, q, an) {
  const v = grid.van, W = 3.9, D = 2.55, M = PAD[q], cv = canvas(W * M, D * M), g = cv.getContext('2d'), w = cv.width, h = cv.height, B = 0.24 * M, Y = '#ffc02e', K = '#2c2324', R = 0.3 * M;
  g.beginPath(); g.roundRect(0, 0, w, h, R); g.clip(); g.fillStyle = K; g.fillRect(0, 0, w, h); g.strokeStyle = Y; g.lineWidth = 0.2 * M; for (let x = -h; x < w + h; x += 0.42 * M) { g.beginPath(); g.moveTo(x, h + 4); g.lineTo(x + h + 4, 0); g.stroke(); }
  g.fillStyle = Y; g.beginPath(); g.roundRect(B, B, w - B * 2, h - B * 2, 0.15 * M); g.fill(); g.fillStyle = K; g.beginPath(); g.roundRect(B + 0.06 * M, B + 0.06 * M, w - B * 2 - 0.12 * M, h - B * 2 - 0.12 * M, 0.11 * M); g.fill();
  g.strokeStyle = Y; g.lineWidth = 0.13 * M; g.lineJoin = 'miter'; for (const s of [-1, 1]) for (const [o, a] of [[0, 1], [0.34, 0.5]]) { const x = w / 2 + s * 1.32 * M, y = h - 1.12 * M + o * M; g.globalAlpha = a; g.beginPath(); g.moveTo(x - 0.23 * M, y + 0.2 * M); g.lineTo(x, y - 0.03 * M); g.lineTo(x + 0.23 * M, y + 0.2 * M); g.stroke(); } g.globalAlpha = 1;
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${0.98 * M}px ${FONT.display}`; g.fillStyle = '#ffd257'; g.fillText(tr('装车', 'Load'), w / 2, h - 0.86 * M, 2.1 * M);
  // 漆面磨花：露出一点底色，不伤到字
  const rng = makeRng(91); g.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 240; i++) { const r = (0.012 + rng() * rng() * 0.05) * M; g.fillStyle = `rgba(60,48,44,${0.12 + rng() * 0.3})`; g.fillRect(rng() * w, rng() * h, r * (0.6 + rng() * 1.6), r); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = an; const G = new THREE.PlaneGeometry(W, D); G.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(G, new THREE.MeshStandardMaterial({ map: t, roughness: 0.62, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.position.set(v.x, 0.012, v.rear + D / 2); m.receiveShadow = true; m.name = 'loadpad'; m.renderOrder = -1; return m;
}

// ---------------------------------------------------------------- 镶嵌
/** 房间四周一圈镶边：深色石带夹两道铜线，内外角拼严，断在别的地面前就用铜条收口；地毯是滚边流苏 */
function borders(k, grid, kind, F, pal) {
  const { W, H } = grid, BR = '#d9a441', band = F['.'].band, wall = (cx, cz) => kind(cx, cz) === '#' || kind(cx, cz) === ' ', lay = (d0, d1, y, c, surf, ok, isWall, cap = 0) => {
    for (let cz = 0; cz < H; cz++) for (let cx = 0; cx < W; cx++) {
      if (!ok(kind(cx, cz))) continue; const x = grid.ox + cx * CELL, z = grid.oz + cz * CELL, E = CELL;
      // 每一侧：直段两端按内角（收）/ 外角（伸，去接拐过去的那一条）/ 直通 / 断头（停在格边，cap = 收口铜条的宽）处理
      for (const [dx, dz] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
        if (!isWall(cx + dx, cz + dz)) continue; const cut = [0, 0], end = (s) => { const ax = dx ? 0 : s, az = dx ? s : 0; if (isWall(cx + ax, cz + az)) return -d0; const side = ok(kind(cx + ax, cz + az)); if (isWall(cx + ax + dx, cz + az + dz)) { if (!side) cut[(s + 1) / 2] = 1; return 0; } if (side && ok(kind(cx + ax + dx, cz + az + dz))) return d1; cut[(s + 1) / 2] = 1; return 0; }, a = end(-1), b = end(1);
        if (dz) { const z0 = dz < 0 ? z + d0 : z + E - d1, z1 = z0 + d1 - d0; flat(k, x - a, z0, x + E + b, z1, y, c, surf); if (cap) { if (cut[0]) flat(k, x, z0, x + cap, z1, y + 0.001, BR, 'gold'); if (cut[1]) flat(k, x + E - cap, z0, x + E, z1, y + 0.001, BR, 'gold'); } } else { const x0 = dx < 0 ? x + d0 : x + E - d1, x1 = x0 + d1 - d0; flat(k, x0, z - a, x1, z + E + b, y, c, surf); if (cap) { if (cut[0]) flat(k, x0, z, x1, z + cap, y + 0.001, BR, 'gold'); if (cut[1]) flat(k, x0, z + E - cap, x1, z + E, y + 0.001, BR, 'gold'); } }
      }
    }
  };
  const lob = (c) => c === '.'; lay(0.1, 0.4, 0.003, band, [0.22, 0, 0], lob, wall, 0.045); lay(0.065, 0.1, 0.004, BR, 'gold', lob, wall); lay(0.4, 0.435, 0.004, BR, 'gold', lob, wall);
  const rug = (cx, cz) => kind(cx, cz) !== ';', isRug = (c) => c === ';'; lay(0.1, 0.24, 0.004, mix(pal.trim, '#7a3a20', 0.15), [0.95, 0, 0], isRug, rug); lay(0.3, 0.335, 0.004, mix(pal.trim, '#fff3d2', 0.3), [0.95, 0, 0], isRug, rug);
}
/** 金库门槛：钢板 + 警示斜纹 */
function sills(k, grid) {
  for (const c of ['O', 'X']) for (const m of grid.marks[c] || []) {
    const x0 = m.x - 1, z = m.z; flat(k, x0, z - 0.62, x0 + 2, z + 0.62, 0.004, '#3a3230', [0.5, 0, 0]); for (const s of [-1, 1]) flat(k, x0, z + s * 0.62 - 0.03, x0 + 2, z + s * 0.62 + 0.03, 0.007, '#e0a63a', 'gold');
    for (let i = 0; i < 4; i++) { const u = x0 + i * 0.5, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([u, 0.006, z + 0.5, u + 0.25, 0.006, z + 0.5, u + 0.5, 0.006, z - 0.5, u + 0.25, 0.006, z - 0.5], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); k.add(g, '#ffb92e', [0.45, 0, 0], { ao: 0 }); }
  }
}
/** 铸铁井盖：外圈、十字纹、撬孔。贴地 1cm，不绊脚 */
export function manhole(k, x, z, y = 0, R = 0.46) {
  k.add(ring(R + 0.09, R - 0.01, 0.014, 26, 0.003), '#4c4a4c', [0.55, 0.5, 0], { x, y: y + 0.004, z, ao: 0 }); k.add(ring(R, 0.001, 0.012, 26, 0), '#34343a', [0.5, 0.6, 0], { x, y: y + 0.002, z, ao: 0 }); k.add(ring(R * 0.62, R * 0.54, 0.014, 22, 0), '#5c5a5c', [0.42, 0.7, 0], { x, y: y + 0.005, z, ao: 0 });
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832; flat(k, x + Math.cos(a) * R * 0.8 - 0.035, z + Math.sin(a) * R * 0.8 - 0.035, x + Math.cos(a) * R * 0.8 + 0.035, z + Math.sin(a) * R * 0.8 + 0.035, y + 0.012, '#6a686a', [0.4, 0.7, 0]); }
  for (const s of [-1, 1]) flat(k, x + s * R * 0.3 - 0.05, z - 0.02, x + s * R * 0.3 + 0.05, z + 0.02, y + 0.012, '#141416', 'matte');
}
/** 院子里的铁件：一只井盖、墙根一道排水沟 */
function yardIron(k, grid, [bx, bz, bw, bh]) {
  const v = grid.van, right = grid.map.mirrored ? v.x - 5.6 <= bx + 1 : v.x + 5.6 < bx + bw - 1; manhole(k, v.x + (right ? 5.6 : -5.6), v.rear - 3.1); // 井盖随院子翻面，让开押运车位的字
  const z = bz + 0.72; for (const [a, b] of [[bx + 1.8, v.x - 5.8], [v.x + 5.8, bx + bw - 1.8]]) { if (b - a < 1) continue; flat(k, a, z - 0.13, b, z + 0.13, 0.003, '#232226', 'matte'); for (let u = a + 0.05; u < b - 0.05; u += 0.13) flat(k, u, z - 0.11, u + 0.07, z + 0.11, 0.007, '#5a585a', [0.5, 0.6, 0]); }
}
/** 大厅徽章：石材拼花 + 真铜镶边，星星是整块铜 */
function emblem(k, grid, pal, id, rf) {
  const e = grid.map.emblem; if (!e) return null; const x = grid.X(e[0]), z = grid.Z(e[1]), R = e[2], N = 768, h = N / 2, cv = canvas(N, N), g = cv.getContext('2d'), rng = makeRng(id * 13 + 9);
  const deep = id === 5 ? '#5a1614' : mix(pal.wall, '#1c1412', 0.28), light = id === 5 ? '#efe4cf' : mix(pal.wall2, '#ffffff', 0.12), mid = id === 5 ? '#c08a34' : mix(pal.wall, pal.wall2, 0.35), sec = (a0, a1, r0, r1, c) => { g.fillStyle = c; g.beginPath(); g.arc(h, h, r1 * h, a0, a1); g.arc(h, h, r0 * h, a1, a0, true); g.fill(); };
  g.fillStyle = deep; g.beginPath(); g.arc(h, h, h, 0, 7); g.fill(); for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.2832; sec(a, a + 0.1309, 0.8, 0.93, light); } g.fillStyle = light; g.beginPath(); g.arc(h, h, h * 0.76, 0, 7); g.fill();
  for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.2832, r = i & 1 ? 0.62 : 0.74, w = 0.15; g.fillStyle = i & 1 ? mid : deep; g.beginPath(); g.moveTo(h + Math.cos(a - w) * h * 0.36, h + Math.sin(a - w) * h * 0.36); g.lineTo(h + Math.cos(a) * h * r, h + Math.sin(a) * h * r); g.lineTo(h + Math.cos(a + w) * h * 0.36, h + Math.sin(a + w) * h * 0.36); g.fill(); } g.fillStyle = deep; g.beginPath(); g.arc(h, h, h * 0.42, 0, 7); g.fill();
  // 石纹
  g.save(); g.beginPath(); g.arc(h, h, h, 0, 7); g.clip(); for (let i = 0; i < 60; i++) { let a = rng() * N, b = rng() * N, t = rng() * 6.28; g.strokeStyle = rng() < 0.6 ? `rgba(255,250,238,${0.05 + rng() * 0.1})` : `rgba(30,18,14,${0.05 + rng() * 0.09})`; g.lineWidth = 0.6 + rng() * 2; g.beginPath(); g.moveTo(a, b); for (let j = 0; j < 9; j++) { t += (rng() - 0.5) * 1.1; a += Math.cos(t) * 24; b += Math.sin(t) * 24; g.lineTo(a, b); } g.stroke(); } g.restore();
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; const geo = new THREE.CircleGeometry(R, 56); geo.rotateX(-Math.PI / 2); const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.24 })); m.position.set(x, 0.016, z); m.receiveShadow = true; if (rf) rf.apply(m.material, { strength: 0.24, edge: 0.65, blur: 1.4, gloss: 0.6, warp: 0.3 });
  const hoop = (r, w, y = 0.016) => k.add(ring(r + w / 2, r - w / 2, 0.012, 56, 0.004), '#e6ae45', 'gold', { x, y, z, ao: 0 }); hoop(R, 0.07); hoop(R * 0.94, 0.03); hoop(R * 0.79, 0.045); hoop(R * 0.42, 0.045); k.add(extrude(starPts(R * 0.36, R * 0.15), 0.03, 0.012), '#f0b848', 'gold', { x, y: 0.022, z, rx: -Math.PI / 2, ao: 0 });
  return m;
}
