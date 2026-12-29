import { F, carve, roadWells, radius, suspend } from './wheelFit.js';
// 警车、社会车辆与道路障碍。面包车在 van.js，直升机与火车在 heavy.js，车身几何在 carBody.js。车头一律 +Z，原点在地面中心。
import * as THREE from 'three';
import { Kit, box, taper, soft, cyl, ring, sphere, lathe, extrude, rrect, starPts, tube, torus, hexa, quad, cachedGeo, cachedMesh } from './kit.js';
import { toyMat, texMat, textTex, fitText } from './materials.js';
import { L } from '../i18n.js';
import { clamp, makeRng } from '../core/util.js';
import { Sheet, panel, rect2, bead, Loaf, curve, studs, mount, headlamp, lampDot, flip2, round2, caster, lodKey, trimmed } from './carkit.js';
import { axlePair, policeCar, policeTruck, trafficCar, POLICE, over } from './carBody.js';
import { LightKit, CH } from './carlights.js';
import { Sprites } from './fx.js';
import { toyTier } from './toyShader.js';
export { createVan } from './van.js';
export { createHeli, createTrain } from './heavy.js';

const PI = Math.PI, INK = '#241a1a', CREAM = '#fbecc9', CHR = '#eef2f2', GOLD = '#ffc23a', RED = '#e8401f', NAVY = '#24508f', STEEL = '#a9b7ba';
/** 返回值既是 Object3D，也带 .root / .animate，两种用法都成立 */
const dual = (o, animate = () => {}, extra = {}) => { o.root = o; o.animate = animate; return Object.assign(o, extra); };

/** 车辆通用动画：轮子、悬挂、损坏冒烟 */
function rig(root, body, axles, r, { hood = 1, front = 1.6, smoke = null } = {}) {
  const a = { t: makeRng(root.id)() * 9, sp: 0, pitch: 0, pv: 0, roll: 0, rv: 0 }; if (smoke) root.add(smoke.mesh);
  return (dt, { speed = 0, steer = 0, damage = 0 } = {}) => {
    a.t += dt; const acc = clamp((speed - a.sp) / Math.max(dt, 1e-3), -30, 30); a.sp = speed;
    for (const w of axles) { w.rotation.x += (speed * dt) / r; w.position.y = radius(w); }
    const tp = clamp(-acc * 0.004, -0.06, 0.07), tr = steer * clamp(speed / 20, -1, 1) * 0.07; a.pv += ((tp - a.pitch) * 130 - a.pv * 12) * dt; a.pitch += a.pv * dt; a.rv += ((tr - a.roll) * 120 - a.rv * 11) * dt; a.roll += a.rv * dt;
    suspend(body, F.traffic, Math.sin(a.t * 23) * .006 * clamp(speed / 15, 0, 1) - damage * .014, a.pitch, a.roll + damage * .05);
    if (!smoke) return; smoke.begin(); if (damage > 0.35) for (let i = 0; i < 7; i++) { const u = (a.t * 0.8 + i / 7) % 1, g = damage > 0.7 ? 0.08 : 0.34; smoke.puff(Math.sin(i * 2.4 + u * 2) * 0.28, hood + u * 1.7, front - u * clamp(speed * 0.14, 0, 2.6), (0.4 + u * 1.2) * (0.5 + damage * 0.5), g, g * 0.92, g * 0.88, 0.55 * damage * Math.min(1, u * 8) * (1 - u) ** 0.8, u, i * 1.3); } smoke.end();
  };
}

// ---------------------------------------------------------------- 警车
const POL = {
  car: { size: { x: 1.86, y: 1.62, z: 4.4 }, r: 0.36, axle: [-1.34, 1.36], W: 1.82, bar: [1.59, -0.25, 0.414], hood: 0.95, front: 1.6, lamp: [0.65, 0.65], tail: [0.72, 0.71] },
  suv: { size: { x: 2.0, y: 2.05, z: 4.6 }, r: 0.42, axle: [-1.42, 1.45], W: 1.96, bar: [2.05, -0.1, 0.468], hood: 1.2, front: 1.7, lamp: [0.7, 0.91], tail: [0.84, 0.96] },
  truck: { size: { x: 2.3, y: 2.85, z: 5.8 }, r: 0.48, axle: [-1.75, 1.85], W: 2.26, bar: [2.71, 1.1, 0.54], hood: 1.6, front: 2.5, lamp: [0.82, 1.14], tail: [0.95, 0.735] },
};
const ATL = { navy: [0, 0, 256, 96], cream: [256, 0, 512, 96], star: [0, 96, 160, 256], num: [160, 96, 352, 176], tel: [160, 176, 352, 256] }, cell = ([a, b, c, d]) => [a / 512, 1 - d / 256, c / 512, 1 - b / 256];
const polDecals = () => texMat('pol_atlas', () => textTex(512, 256, (g) => {
  for (const [x, c] of [[128, NAVY], [384, CREAM]]) fitText(g, L('警察', 'POLICE'), x, 52, 236, 88, { color: c, stroke: c, sw: L(5, 2), spacing: L(10, 3) });
  g.fillStyle = NAVY; g.beginPath(); g.arc(80, 176, 76, 0, 7); g.fill(); g.strokeStyle = GOLD; g.lineWidth = 7; g.beginPath(); g.arc(80, 176, 65, 0, 7); g.stroke(); g.fillStyle = GOLD; g.beginPath(); starPts(48, 21).forEach(([x, y], i) => (i ? g.lineTo(80 + x, 178 - y) : g.moveTo(80 + x, 178 - y))); g.closePath(); g.fill();
  fitText(g, L('巡-07', 'P-07'), 256, 138, 180, 66, { color: NAVY, weight: 700, font: '"Barlow Condensed","Noto Sans SC","WenQuanYi Zen Hei",sans-serif' }); fitText(g, L('110', '911'), 256, 218, 180, 74, { color: RED, weight: 700, font: '"Barlow Condensed",sans-serif' });
}), { rough: 0.38, transparent: true, polygonOffset: true });
const PCACHE = new Map();
/** 轿车类的投影替身：下半截车身 + 上半截座舱，尺寸取自外形表 */
const hullOf = (key, p) => caster(key, { w: p.W / 2 - 0.06, y0: p.ground + 0.06, y1: p.belt - 0.05, zf: p.L / 2 - 0.1, zb: -p.L / 2 + 0.08 }, { w: (p.W / 2) * (p.cab.w ?? 0.86) - 0.05, y0: p.belt - 0.1, y1: p.roof - 0.05, wt: (p.W / 2) * (p.cab.t ?? 0.68), zf: p.cab.f - 0.1, zft: p.cab.f - p.cab.rf - 0.08, zb: p.cab.b + 0.08, zbt: p.cab.b + p.cab.rb + 0.08 });
/** 车身 + 贴字两份几何体，同款共用 */
function policeGeo(kind) {
  const key = kind + lodKey(); let G = PCACHE.get(key); if (G) return G; const k = new Kit(), P = [], N = [], T = [], I = [];
  const add = (S, o, name) => { let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const [u, v] of o) { u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); } const g = panel(S, o, { lift: over() + 0.005, edge: 0, step: 0.12, uv: [u0, v0, u1, v1, cell(ATL[name])] }), b = P.length / 3; P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); T.push(...g.attributes.uv.array); for (const i of g.index.array) I.push(b + i); g.dispose(); };
  const at = (S, cu, cv, w, h, name) => add(S, rect2(cu - w / 2, cv - h / 2, cu + w / 2, cv + h / 2), name), flat = (x, y, z, dir) => new Sheet((u, v, o) => (dir === 'up' ? o.set(x - u, y - 0.05 * u * u, z + v) : dir === 'hood' ? o.set(x + u, y + v * 0.075 - 0.09 * u * u, z - v) : dir === 'rear' ? o.set(x - u, y + v, z) : o.set(x + dir * 0, y + v, z - dir * u)));
  if (kind === 'truck') { trimmed(() => policeTruck(k)); for (const s of [1, -1]) { const S = new Sheet((u, v, o) => o.set(s * 1.095, v, -s * u)); at(S, s * 1.35, 1.28, 0.95, 0.356, 'navy'); at(S, s * 0.35, 1.28, 0.4, 0.4, 'star'); at(S, s * 2.2, 1.28, 0.5, 0.21, 'num'); } at(flat(0, 1.86, -2.905, 'rear'), 0, 0, 1.3, 0.49, 'cream'); } else {
    trimmed(() => policeCar(k, kind)); const p = POLICE[kind], mid = (p.ground + p.belt) / 2 - 0.02; const S = new Loaf({ W: p.W / 2, zf: p.L / 2 - 0.06, zb: -p.L / 2 + 0.06, df: p.df ?? 0.5, db: 0.42, pf: 4.4, qf: 2.2, pb: 4.6, qb: 2.2, hw: curve([[p.ground, 0.935], [p.ground + 0.16, 0.985], [p.belt * 0.66, 1], [p.belt - 0.13, 0.965]]), y1: p.belt - 0.13, ry: 0.13, rk: 0.17 });
    for (const s of [1, -1]) { const h = (p.belt - p.ground) * 0.62; at(S, s * S.uz(0.4), mid, h, h, 'star'); at(S, s * S.uz(-0.55), mid + 0.02, h * 1.3, h * 0.54, 'num'); }
    at(flat(0, p.roof + 0.036, p.cab.b * 0.62, 'up'), 0, 0, 0.92, 0.345, 'navy'); at(flat(0, (kind === 'suv' ? 1.2 : 0.942) + 0.052, 1.52, 'hood'), 0, 0, 0.86, 0.32, 'cream'); at(flat(0, p.belt - 0.2, -p.L / 2 + 0.03, 'rear'), 0, 0, 0.5, 0.19, 'cream');
  }
  const d = new THREE.BufferGeometry(); d.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); d.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); d.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); d.setIndex(I);
  G = { shell: roadWells(k.geometry(), POL[kind]), decal: roadWells(d, POL[kind]) }; G.shell.userData.shared = d.userData.shared = true; PCACHE.set(key, G); return G;
}
/** 警灯、头灯、尾灯、地面扫光、接触阴影，一次绘制 */
function policeLights(P, body) {
  const q = new LightKit(), [by, bz, bx] = P.bar, [lx, ly] = P.lamp, [tx, ty] = P.tail, F = [0, 0, 1], R = [0, 0, -1], h = P.size.z / 2;
  q.shadow(P.W - 0.1, P.size.z, { a: 0.6, soft: 0.5 }).sweep(bz, 8.5, 1).pool(0, -h - 0.8, 1.8, 1.6, '#ff2a14', 0.13, 'head');
  for (const s of [1, -1]) {
    q.halo(lx * s, ly, h + 0.02, 0.75, '#ffe6b0', 0.8, 'head', F).beam(lx * s, ly, h + 0.02, [0.02 * s, -0.045, 1], 9, 0.14, 1.9, '#ffe0a8', 0.24).halo(tx * s, ty, -h - 0.04, 0.4, '#ff2a14', 0.4, 'head', R);
    q.halo(bx * s, by + 0.02, bz, 0.62, s > 0 ? '#ff2a12' : '#2a6cff', s > 0 ? 3.2 : 3.6, s > 0 ? 'red' : 'blue', null, 0.16).halo(bx * s, by, bz, 2.4, s > 0 ? '#ff1c0a' : '#1c50ff', s > 0 ? 0.5 : 0.62, s > 0 ? 'red' : 'blue', null, 0.5);
    q.beam(bx * s, by + 0.02, bz, [s, -0.16, 0], 6, 0.09, 1.1, s > 0 ? '#ff2410' : '#2a62ff', 0.8, 'siren');
  }
  return q.build(body);
}
// 投降镜头才拆前门，同款共用切好的车身和贴花。轴在前门缝外沿，门板向外旋开。
function policeDoors(G, kind, body, shell, decal) {
  const p = POLICE[kind], x = POL[kind].W / 2, z = p?.doors[0] ?? 1.34, back = p?.doors[1] ?? .29;
  const split = g => {
    const cuts = [1,-1].map(s => ({ planes: [[s,0,0,x * .55],[0,0,1,back],[0,0,-1,-z],[0,1,0,(p?.ground ?? .49) + .06],[0,-1,0,-(p?.roof ?? 2.36) + .08]], inside: [] }));
    const frame = carve(g.clone(),cuts); frame.userData.shared = true;
    return [frame,...cuts.map(({inside}) => { const d = new THREE.BufferGeometry(); d.attributes = {...frame.attributes}; d.setIndex(inside); d.userData.shared = true; return d; })];
  };
  let hinges;
  return k => {
    if (!k && !hinges) return;
    const [a,b] = G.open ||= [split(G.shell),split(G.decal)];
    hinges ||= [1,-1].map((s,i) => {
      const h = new THREE.Group(); h.position.set(x*s,0,z); body.add(h);
      for (const [g,m] of [[a[i+1],shell],[b[i+1],decal]]) if (g.index.count) { const leaf = new THREE.Mesh(g,m.material); leaf.position.copy(h.position).negate(); leaf.receiveShadow = true; h.add(leaf); }
      return h;
    });
    shell.geometry = k ? a[0] : G.shell; decal.geometry = k ? b[0] : G.decal;
    hinges.forEach((h,i) => { h.visible = !!k; h.rotation.y = (i ? 1 : -1) * k * 1.32; });
  };
}

/**
 * kind: car | suv | truck → {root, size, animate(dt,{speed,steer,siren,damage}), setLights({head,beam,shadow})}。siren: 0 关 / 1 开 / 2 更急促；wash 地面扫光强弱 0~1
 * 自带警灯的地面红蓝扫光与接触阴影；外面已经画了影子时 setLights({shadow:0}) 关掉这里的
 */
export function createPolice({ kind = 'car' } = {}) {
  if (!POL[kind]) kind = 'car'; const P = POL[kind], root = new THREE.Group(), body = new THREE.Group(), G = policeGeo(kind); root.add(body);
  const shell = new THREE.Mesh(G.shell, toyMat); shell.castShadow = shell.receiveShadow = true; const decal = new THREE.Mesh(G.decal, polDecals()); decal.receiveShadow = true; body.add(shell, decal);
  const axles = P.axle.map((z) => { const m = cachedMesh('pol_axle' + kind + lodKey(), (k) => trimmed(() => { axlePair(k, P.W, P.r, { w: kind === 'car' ? 0.22 : 0.28, rim: kind === 'truck' ? '#5f7280' : CREAM, cap: kind === 'truck' ? 'dish' : 'moon' }); })); m.position.set(0, radius(m), z); m.castShadow = !!toyTier.hi; root.add(m); return m; });
  const lights = policeLights(P, body), c = lights.userData.ch, L = lights.userData; root.add(lights);
  const smoke = new Sprites(8), drive = rig(root, body, axles, P.r, { hood: P.hood, front: P.front, smoke }); let t = makeRng(body.id)() * 3, on = 0;
  return { root, body, open: policeDoors(G,kind,body,shell,decal), limits: F.traffic, size: P.size, kind, dispose() { lights.geometry.dispose(); lights.material.dispose(); smoke.dispose(); } /* 车灯和烟是每辆自己的 */, setLights(o) { Object.assign(L, o); if (o.shadow !== undefined) lights.geometry.setDrawRange(o.shadow ? 0 : 6, Infinity); }, animate(dt, st = {}) {
    drive(dt, st); const sr = +(st.siren ?? 0); t += dt * (sr > 1 ? 1.8 : 1); on += ((sr ? 1 : 0) - on) * Math.min(1, dt * 12); const w = t * 7, dead = (st.damage || 0) >= 1 ? 0 : 1;
    // 灯鼓在转：对着镜头的那一下最亮，红蓝错开半圈
    const pulse = (a) => 0.16 + 0.84 * Math.max(0, Math.sin(a)) ** 3; c[CH.red] = on * pulse(w); c[CH.blue] = on * pulse(w + PI); c[CH.siren] = on * (st.wash ?? 1); c[CH.on] = dead; L.head = dead; if (!dead) L.beam = 0; L.u.uT.value = t % 62.83;
  } };
}

// ---------------------------------------------------------------- 社会车辆
const PAINT = ['#e0962c', '#2f8f86', '#c94a2c', '#ecdcb6', '#6f9a4e', '#a03c50', '#46799a', '#bd6a3a'];
const TRAF = {
  sedan: { size: { x: 1.82, y: 1.45, z: 4.3 }, r: 0.35, axle: [-1.32, 1.34], W: 1.78, h: [0.93, 1.41, 1.0, -1.42, 0.6, 0.56, 0.27] }, taxi: { size: { x: 1.82, y: 1.7, z: 4.4 }, r: 0.35, axle: [-1.34, 1.36], W: 1.8, h: [0.93, 1.41, 1.0, -1.42, 0.6, 0.56, 0.27] }, wagon: { size: { x: 1.84, y: 1.55, z: 4.5 }, r: 0.35, axle: [-1.38, 1.38], W: 1.8, h: [0.95, 1.47, 1.02, -2.14, 0.6, 0.16, 0.27] },
  pickup: { size: { x: 1.9, y: 1.7, z: 4.8 }, r: 0.4, axle: [-1.48, 1.52], W: 1.86, h: [1.06, 1.66, 1.1, -0.36, 0.48, 0.1, 0.38] }, bus: { size: { x: 2.4, y: 2.95, z: 8.2 }, r: 0.46, axle: [-2.35, 2.55], W: 2.36, h: [1.32, 2.72, 3.95, -3.95, 0.35, 0.12, 0.42] }, van: { size: { x: 2.0, y: 2.25, z: 4.9 }, r: 0.38, axle: [-1.5, 1.55], W: 1.96, h: [1.14, 2.1, 2.2, -2.3, 0.7, 0.1, 0.4] },
};
const trafHull = (kind, T) => { const [belt, roof, f, b, rf, rb, ground] = T.h, box = kind === 'bus' || kind === 'van'; return hullOf('traf_' + kind, { W: T.W, L: T.size.z, ground, belt, roof, cab: { f, b, rf, rb, w: box ? 0.98 : 0.86, t: box ? 0.88 : 0.68 } }); };
/** createTraffic(seed, {kind, color}) → {root, size, kind, animate}。kind: sedan | wagon | taxi | pickup | van | bus。全部用 toyMat，实例化后一款车一次绘制 */
export function createTraffic(seed = 0, { kind, color } = {}) {
  seed = Math.abs(Math.floor(seed)); const r = makeRng(seed * 97 + 5); kind ||= r.weighted([['sedan', 4], ['wagon', 2], ['taxi', 2], ['pickup', 2], ['van', 1.5], ['bus', 1]]); if (!TRAF[kind]) kind = 'sedan'; const T = TRAF[kind], c = color || PAINT[seed % PAINT.length], hi = lodKey();
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); body.add(cachedMesh(`traf_${kind}_${c}_${seed % 2}_${hi}`, (k) => trimmed(() => { trafficCar(k, kind, c, makeRng((seed % 2) + 3)); }), { cast: hi < 2 })); roadWells(body.children[0].geometry, T); if (hi > 1) body.add(trafHull(kind, T)); // 高画质面数多，用替身投影；中画质直接投，省绘制次数；低画质没有投影
  const rim = seed & 1 ? CREAM : '#c9d2d2', big = kind === 'bus', axles = T.axle.map((z) => { const a = cachedMesh(`traf_axle_${T.W}_${T.r}_${rim}_${hi}`, (k) => trimmed(() => { axlePair(k, T.W, T.r, { few: true, w: big ? 0.28 : 0.22, rim, white: seed % 3 === 0 && !big, cap: big || kind === 'pickup' ? 'dish' : 'moon' }); }), { cast: false }); a.position.set(0, radius(a), z); root.add(a); return a; });
  return { root, body, limits: F.traffic, size: T.size, kind, animate: rig(root, body, axles, T.r, { hood: 1, front: T.size.z / 2 - 0.6 }) };
}

// ---------------------------------------------------------------- 道路障碍
const single = (key, build) => dual((() => { const g = new THREE.Group(); g.add(cachedMesh(key + '_' + lodKey(), (k) => trimmed(() => { build(k); }))); return g; })());
const stripes = (k, w, y, z, h, n, c = RED, o = {}) => { const d = w / n; for (let i = 0; i < n; i++) { const x = -w / 2 + d * (i + 0.25), e = d * 0.5, sl = h * 0.7; if (x + e + sl > w / 2 + 0.01) continue; k.add(hexa([[x, -h / 2, 0], [x + e, -h / 2, 0], [x + sl, h / 2, 0], [x + e + sl, h / 2, 0], [x, -h / 2, 0.008], [x + e, -h / 2, 0.008], [x + sl, h / 2, 0.008], [x + e + sl, h / 2, 0.008]], 0), c, 'satin', { y, z, ao: 0, ...o }); } };
/** 反光片：亮橙的菱格小圆片，镶镀铬圈 */
const reflector = (k, o, c = '#ff8a1a', r = 0.055) => k.at(o, () => { k.add(cyl(r, r, 0.02, 12, 0.004), c, [0.2, 0, 0.35], { rx: PI / 2, ao: 0 }); k.add(ring(r + 0.012, r, 0.026, 12, 0), CHR, 'chrome', { rx: PI / 2, ao: 0 }); });
/** 警用木路障，宽 3m */
export const createBarricade = () => single('rd_barricade', (k) => {
  k.both((q, s) => {
    for (const o of [-1, 1]) { q.add(box(0.09, 1.12, 0.09, 0.02), '#c98f52', 'wood', { x: 1.2 * s, y: 0.54, z: o * 0.17, rx: -o * 0.28 }); q.add(cyl(0.026, 0.026, 0.03, 8, 0.006), CHR, 'metal', { x: 1.2 * s, y: 0.92, z: o * 0.1, rx: PI / 2, ao: 0 }); } q.add(box(0.06, 0.06, 0.52, 0.012), '#a8713c', 'wood', { x: 1.2 * s, y: 0.2 });
    q.add(cyl(0.11, 0.11, 0.05, 14, 0.012), INK, 'satin', { x: 1.2 * s, y: 1.12 }); q.add(lathe([[0.1, 0], [0.105, 0.04], [0.095, 0.11], [0.05, 0.165], [0, 0.175]], 14, 0, { smooth: true }), s > 0 ? '#ff1c08' : '#1f5cff', [0.15, 0, 0.9], { x: 1.2 * s, y: 1.14, ao: 0 }); q.add(ring(0.112, 0.098, 0.02, 14, 0), CHR, 'chrome', { x: 1.2 * s, y: 1.155, ao: 0 });
    q.add(soft(0.52, 0.17, 0.34, 0.075, 2), '#b59a6a', 'fabric', { x: 0.98 * s, y: 0.085, z: 0.02, ry: 0.2 * s }); q.add(soft(0.46, 0.15, 0.3, 0.07, 2), '#a88c5c', 'fabric', { x: 1.02 * s, y: 0.23, z: 0, ry: -0.25 * s });
  });
  for (const [y, h] of [[0.92, 0.28], [0.5, 0.2]]) { k.add(box(3, h, 0.09, 0.02), CREAM, 'gloss', { y }); for (const s of [1, -1]) k.at({ ry: s > 0 ? 0 : PI }, () => stripes(k, 2.94, y, 0.046, h - 0.03, 8, NAVY)); } for (const s of [1, -1]) for (const x of [-1.38, 1.38]) reflector(k, { x, y: 0.5, z: 0.055 * s, ry: s > 0 ? 0 : PI });
  k.add(cyl(0.21, 0.21, 0.12, 24, 0.012), NAVY, 'gloss', { y: 0.92, rx: PI / 2 }); k.add(extrude(starPts(0.17, 0.08), 0.15, 0.015), GOLD, 'gold', { y: 0.92 });
});
/** 钉刺带，横跨 X 方向，宽 w */
export const spikeStrip = (w = 4) => single('rd_spike' + w, (k) => {
  const m = Math.round(w / 0.5); for (let i = 0; i < m; i++) { const x = -w / 2 + (i + 0.5) * (w / m); k.add(box(w / m - 0.03, 0.05, 0.5, 0.012), INK, 'rubber', { x, y: 0.025 }); for (const s of [1, -1]) k.add(box(w / m - 0.05, 0.012, 0.07, 0.003), i & 1 ? CREAM : GOLD, 'gloss', { x, y: 0.052, z: 0.2 * s, ao: 0 }); if (i) k.add(cyl(0.022, 0.022, 0.5, 6, 0), STEEL, 'metal', { x: x - w / m / 2, y: 0.032, rx: PI / 2, ao: 0 }); }
  const n = Math.round(w / 0.19); for (let i = 0; i < n; i++) k.add(taper(0.075, 0.17, 0.075, 0.004, 0.004, 0), '#e4eaea', 'chrome', { x: -w / 2 + 0.1 + (i * (w - 0.2)) / (n - 1), y: 0.13, z: (i % 2 ? 1 : -1) * 0.07, ry: 0.6, ao: 0.4 }); k.both((q, s) => { q.add(box(0.14, 0.13, 0.54, 0.03), RED, 'gloss', { x: (w / 2 + 0.05) * s, y: 0.065 }); q.add(cyl(0.035, 0.035, 0.02, 10, 0), '#ff9a1a', 'glow', { x: (w / 2 + 0.05) * s, y: 0.138, ao: 0 }); });
});
/** 施工跳台：−Z 低端 → +Z 高端。尺寸 {w,h,l}，坡面从地面直线升到 h */
export const ramp = ({ w = 3.4, h = 1.2, l = 5 } = {}) => single(`rd_ramp${w}_${h}_${l}`, (k) => {
  const a = Math.atan2(h, l), len = Math.hypot(h, l), n = 11, W = ['#c99255', '#b8834a', '#d3a064', '#bf8a50'];
  k.add(hexa([[-w / 2 + 0.03, -0.02, -l / 2], [w / 2 - 0.03, -0.02, -l / 2], [-w / 2 + 0.03, 0, -l / 2], [w / 2 - 0.03, 0, -l / 2], [-w / 2 + 0.03, h - 0.14, l / 2], [w / 2 - 0.03, h - 0.14, l / 2], [-w / 2 + 0.03, h - 0.02, l / 2], [w / 2 - 0.03, h - 0.02, l / 2]], 0.004), '#5f3d22', 'matte');
  k.at({ y: h / 2, rx: -a }, () => { // 一块块木板，中间压三道黄箭头
    for (let i = 0; i < n; i++) { const z = -len / 2 + (i + 0.5) * (len / n); k.add(box(w - 0.02, 0.05, len / n - 0.018, 0.01), W[(i * 7) % 4], 'wood', { y: -0.025, z, ao: 0 }); for (const x of [-w / 2 + 0.16, w / 2 - 0.16]) k.add(cyl(0.02, 0.02, 0.008, 6, 0), CHR, 'metal', { x, y: 0.003, z, ao: 0 }); }
    const c = w * 0.26; for (let i = 0; i < 3; i++) k.add(extrude([[-c, -0.3], [-c, -0.02], [0, 0.4], [c, -0.02], [c, -0.3], [0, 0.12]], 0.012, 0), GOLD, 'gloss', { rx: PI / 2, y: 0.006, z: -len * 0.27 + i * len * 0.26, ao: 0 });
  });
  k.both((q, s) => {
    q.add(box(0.1, 0.12, len, 0.02), GOLD, 'gloss', { x: (w / 2 - 0.03) * s, y: h / 2 - 0.02, rx: -a }); for (const [z, y] of [[l / 2 - 0.1, h], [l * 0.17, h * 0.62], [-l * 0.14, h * 0.32]]) q.add(box(0.1, y, 0.1, 0.015), '#a8713c', 'wood', { x: (w / 2 - 0.1) * s, y: y / 2 - 0.03, z });
    q.add(box(0.05, 0.06, Math.hypot(l * 0.33, h * 0.6), 0.01), STEEL, 'metal', { x: (w / 2 - 0.06) * s, y: h * 0.36, z: l * 0.32, rx: Math.atan2(h * 0.6, l * 0.33), ao: 0 }); q.add(cyl(0.05, 0.05, 0.03, 10, 0.006), CHR, 'metal', { x: (w / 2 - 0.03) * s, y: h * 0.36, z: l * 0.32, rz: PI / 2, ao: 0 });
  });
  k.add(box(w, 0.22, 0.06, 0.015), CREAM, 'gloss', { y: h - 0.14, z: l / 2 + 0.01 }); k.at({ z: l / 2 + 0.04 }, () => stripes(k, w - 0.04, h - 0.14, 0, 0.19, 8, RED)); for (const x of [-w / 2 + 0.2, w / 2 - 0.2]) k.add(soft(0.44, 0.17, 0.3, 0.07, 2), '#b59a6a', 'fabric', { x, y: 0.085, z: l / 2 - 0.28, ry: x * 0.1 });
});
export const cone = () => single('rd_cone', (k) => {
  k.add(box(0.46, 0.05, 0.46, 0.015), '#33282a', 'rubber', { y: 0.025 }); k.add(lathe([[0.2, 0.04], [0.19, 0.065], [0.168, 0.085], [0.04, 0.7], [0.034, 0.725], [0.018, 0.722], [0.016, 0.66]], 18, 0.004, { smooth: true }), '#ff5320', 'vinyl', { ao: 0.3 });
  for (const [y, h] of [[0.34, 0.15], [0.55, 0.09]]) { const r = (v) => 0.172 - (v - 0.085) * 0.208; k.add(lathe([[r(y - h / 2), y - h / 2], [r(y + h / 2), y + h / 2]], 18, 0, { smooth: true }), '#fff3d8', [0.24, 0, 0.12], { ao: 0 }); }
});
export const barrel = () => single('rd_barrel', (k) => {
  k.add(lathe([[0, 0], [0.29, 0], [0.31, 0.06], [0.31, 0.28], [0.33, 0.31], [0.31, 0.34], [0.31, 0.6], [0.33, 0.63], [0.31, 0.66], [0.31, 0.9], [0.29, 0.95], [0.24, 0.93], [0, 0.93]], 22, 0.01), '#ff6f20', 'gloss'); for (const y of [0.17, 0.47, 0.78]) k.add(cyl(0.316, 0.316, y === 0.47 ? 0.1 : 0.16, 22, 0.004), y === 0.47 ? INK : '#fff3d8', y === 0.47 ? 'satin' : [0.24, 0, 0.12], { y });
  k.add(cyl(0.05, 0.05, 0.02, 8, 0.004), CHR, 'metal', { x: 0.17, y: 0.94, ao: 0 }); k.add(cyl(0.1, 0.1, 0.06, 12, 0.012), INK, 'satin', { y: 0.96 }); k.add(lathe([[0.085, 0], [0.09, 0.04], [0.06, 0.12], [0, 0.14]], 12, 0, { smooth: true }), '#ffa01a', 'glow', { y: 0.985, ao: 0 });
});
/** 路牌：绿底白字，正面朝 −Z 方向驶来的车（即法线 −Z 与 +Z 双面可读） */
export function roadSign(text = '') {
  const g = new THREE.Group(); g.add(cachedMesh('rd_sign' + lodKey(), (k) => trimmed(() => { k.both((q, s) => { q.add(cyl(0.06, 0.07, 2.6, 12, 0.01), STEEL, 'brushed', { x: 0.8 * s, y: 1.3 }); q.add(cyl(0.12, 0.09, 0.1, 12, 0.015), INK, 'satin', { x: 0.8 * s, y: 0.05 }); for (const y of [2.68, 3.32]) for (const o of [1, -1]) q.add(cyl(0.028, 0.028, 0.02, 8, 0.005), CHR, 'chrome', { x: 1.2 * s, y, z: 0.058 * o, rx: PI / 2, ao: 0 }); for (const o of [1, -1]) { q.add(tube([[0.6 * s, 3.48, 0], [0.6 * s, 3.66, 0.1 * o], [0.6 * s, 3.66, 0.34 * o]], 0.016, 6, 5), STEEL, 'metal', { ao: 0 }); q.add(lathe([[0.03, 0.1], [0.05, 0.06], [0.13, 0]], 12, 0, { smooth: true }), INK, 'satin', { x: 0.6 * s, y: 3.6, z: 0.36 * o, rx: 0.5 * o, ao: 0 }); q.add(sphere(0.05, 8, 6), '#ffe2a0', 'glow', { x: 0.6 * s, y: 3.6, z: 0.35 * o, ao: 0 }); } }); k.add(box(2.7, 0.98, 0.09, 0.04), CREAM, 'gloss', { y: 3.0 }); k.add(box(2.58, 0.86, 0.11, 0.035), '#1f6f6b', 'gloss', { y: 3.0 }); })));
  const m = texMat('rs|' + text, () => textTex(384, 128, (c, w, h) => { const [a, b] = String(text).split(/\s+/); if (b) { fitText(c, a, w * 0.36, h / 2 + 4, w * 0.62, 76, { color: '#fff8e6', stroke: '#fff8e6', sw: 2 }); fitText(c, b, w * 0.82, h / 2 + 4, w * 0.3, 60, { color: '#ffc23d', weight: 700, font: '"Barlow Condensed","WenQuanYi Zen Hei",sans-serif' }); } else fitText(c, a, w / 2, h / 2 + 4, w * 0.92, 80, { color: '#fff8e6', stroke: '#fff8e6', sw: 2 }); }), { transparent: true, polygonOffset: true });
  for (const s of [1, -1]) { const q = new THREE.Mesh(cachedGeo('rd_signq', () => quad(2.5, 0.83)), m); q.position.set(0, 3.0, 0.057 * s); if (s < 0) q.rotation.y = PI; g.add(q); } return dual(g);
}
