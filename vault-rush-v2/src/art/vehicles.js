// 警车、社会车辆、直升机、火车与道路障碍。面包车在 van.js。车头一律 +Z，原点在地面中心。
import * as THREE from 'three';
import { arcPts, box, taper, soft, cyl, ring, sphere, lathe, extrude, rrect, starPts, tube, torus, hexa, quad, cachedGeo, cachedMesh } from './kit.js';
import { toyMat, toyInst, mat, texMat, textTex, fitText } from './materials.js';
import { clamp, makeRng, smooth } from '../core/util.js';
export { createVan } from './van.js';

const PI = Math.PI, INK = '#2a1d1a', CREAM = '#fbeed0', CHR = '#e4eaea', GLASS = '#24474b', GOLD = '#ffc23a', RED = '#ef4a2a', NAVY = '#2f5290', STEEL = '#93a4a9', SIDE = { ry: -PI / 2 };
/** 返回值既是 Object3D，也带 .root / .animate，两种用法都成立 */
const dual = (o, animate = () => {}, extra = {}) => { o.root = o; o.animate = animate; return Object.assign(o, extra); };
/** 两点之间的方柱（车窗立柱等），YZ 平面内 */
const bar = (k, x, a, b, w, t, c, surf) => { const dy = b[1] - a[1], dz = b[0] - a[0], l = Math.hypot(dy, dz); k.add(box(t, l, w, 0.01), c, surf, { x, y: (a[1] + b[1]) / 2, z: (a[0] + b[0]) / 2, rx: Math.atan2(dz, dy) }); };

// ---------------------------------------------------------------- 通用轿车体
/**
 * p: {L 车长, W 宽, belt 腰线高, roof 车顶高, body, top, trim, axle:[后,前], r 轮半径, cab:[后下z, 后上z, 前上z, 前下z], hood, deck}
 * 轮子并进车身（静态），转动的轮毂由 wheels 网格负责
 */
function carShell(k, p) {
  const { L, W, belt, roof, body, top = body, axle, r = 0.36, cab, hood = belt - 0.06, deck = belt - 0.03, ground = 0.3, skirt = null } = p, a = r + 0.08, h = L / 2;
  const prof = [[-h + 0.05, ground + 0.06], ...arcPts(axle[0], r, a, PI, 0, 7), ...arcPts(axle[1], r, a, PI, 0, 7), [h - 0.1, ground + 0.04], [h, ground + 0.2], [h - 0.02, hood - 0.14], [h - 0.14, hood], [cab[3], belt], [cab[0], belt], [-h + 0.12, deck], [-h, deck - 0.14], [-h, ground + 0.22]];
  k.add(extrude(prof, W, 0.075), body, 'paint', SIDE); if (skirt) k.both((q, s) => q.add(box(0.03, 0.12, axle[1] - axle[0] - a * 2 - 0.05, 0.01), skirt, 'satin', { x: (W / 2) * s, y: ground + 0.13, z: (axle[0] + axle[1]) / 2 }));
  k.both((q, s) => { for (const z of axle) q.add(new THREE.TorusGeometry(a + 0.005, 0.022, 4, 12, PI), CHR, 'chrome', { x: (W / 2 - 0.005) * s, y: r, z, ry: PI / 2, ao: 0 }); q.add(box(0.02, 0.035, L - 0.3, 0.008), CHR, 'chrome', { x: (W / 2) * s, y: belt - 0.19 }); });
  // 座舱：玻璃核心 + 车顶 + 立柱
  const w2 = W - 0.2, gt = roof - 0.07; k.add(extrude([[cab[0], belt - 0.02], [cab[3], belt - 0.02], [cab[2], gt], [cab[1], gt]], w2, 0.05), GLASS, 'glassy', SIDE); k.add(extrude([[cab[1] - 0.09, gt - 0.03], [cab[2] + 0.1, gt - 0.03], [cab[2] - 0.02, roof], [cab[1] + 0.06, roof]], w2 + 0.03, 0.045), top, 'paint', SIDE);
  k.both((q, s) => { const x = (w2 / 2 - 0.005) * s; bar(q, x, [cab[0], belt - 0.02], [cab[1], gt], 0.12, 0.06, top, 'paint'); bar(q, x, [cab[3], belt - 0.02], [cab[2], gt], 0.08, 0.06, top, 'paint'); const m = (cab[1] + cab[2]) / 2 - 0.05; if (!p.short) bar(q, x + 0.005 * s, [m, belt - 0.02], [m, gt], 0.09, 0.05, top, 'paint'); q.add(box(0.03, 0.03, 0.12, 0.008), CHR, 'chrome', { x: (W / 2 + 0.005) * s, y: belt - 0.1, z: m + 0.14 }); q.add(box(0.008, belt - ground - 0.12, 0.012, 0), INK, 'matte', { x: (W / 2 + 0.002) * s, y: (belt + ground) / 2 + 0.03, z: m, ao: 0 });
    q.add(box(0.1, 0.09, 0.05, 0.02), body, 'paint', { x: (W / 2 + 0.05) * s, y: belt + 0.05, z: cab[3] - 0.1 }); });
  k.add(hexa([[-0.5, 0, 0], [-0.36, 0, 0], [-0.2, 1, 0], [-0.06, 1, 0], [-0.5, 0, 0.003], [-0.36, 0, 0.003], [-0.2, 1, 0.003], [-0.06, 1, 0.003]].map(([x, t, o]) => { const z0 = cab[3], z1 = cab[2]; const u = 0.12 + t * 0.74; return [x + 0.1, belt + (gt - belt) * u + o, z0 + (z1 - z0) * u + 0.012 + o]; }), 0), '#7fb8b4', 'lit', { ao: 0 });
  // 灯、格栅、保险杠
  const hy = (hood + ground) / 2 + 0.06; k.both((q, s) => { q.add(ring(0.125, 0.09, 0.06, 14, 0.015), CHR, 'chrome', { x: (W / 2 - 0.24) * s, y: hy, z: h - 0.01, rx: PI / 2 }); q.add(sphere(0.095, 8, 6), '#fff0c0', 'glow', { x: (W / 2 - 0.24) * s, y: hy, z: h - 0.01, sz: 0.4 }); q.add(box(0.26, 0.11, 0.05, 0.015), '#d61404', 'lit', { x: (W / 2 - 0.22) * s, y: hy, z: -h }); q.add(box(0.09, 0.06, 0.04, 0.01), '#ff9a1a', 'lit', { x: (W / 2 - 0.05) * s, y: hy - 0.14, z: h - 0.04 }); });
  k.add(box(W - 0.8, 0.17, 0.05, 0.015), INK, 'satin', { y: hy, z: h - 0.01 }); for (let i = 0; i < 4; i++) k.add(box(W - 0.82, 0.014, 0.02, 0), CHR, 'chrome', { y: hy - 0.06 + i * 0.04, z: h + 0.016, ao: 0 });
  for (const s of [1, -1]) { k.add(box(W + 0.04, 0.12, 0.12, 0.035), CHR, 'chrome', { y: ground + 0.13, z: s * (h + 0.03) }); k.add(box(0.36, 0.1, 0.02, 0.006), s > 0 ? CREAM : GOLD, 'satin', { y: ground + 0.13, z: s * (h + 0.095), ao: 0 }); }
  k.add(box(W - 0.3, 0.1, L - 0.5, 0.02), INK, 'satin', { y: ground + 0.02 });
}
/** 一根轴上的两个轮子 */
const axleGeo = (W, r, cap = CREAM, w = 0.22) => cachedGeo(`axle${W}_${r}_${cap}_${w}`, (k) => { for (const s of [1, -1]) { const x = s * (W / 2 - w / 2 - 0.01); k.add(cyl(r, r, w, 16, 0.04), '#2b2426', 'rubber', { x, rz: PI / 2 }); k.at({ x: x + s * (w / 2 - 0.02), rz: -s * PI / 2 }, () => { k.add(lathe([[0, 0], [r * 0.62, 0], [r * 0.62, 0.03], [r * 0.3, 0.05], [0, 0.055]], 14, 0.008), cap, 'gloss', { ao: 0.3 }); k.add(cyl(r * 0.16, r * 0.13, 0.03, 8, 0.006), CHR, 'chrome', { y: 0.06 }); for (let i = 0; i < 4; i++) { const a = (i / 4) * PI * 2; k.add(box(0.05, 0.012, 0.05, 0), INK, 'satin', { x: Math.cos(a) * r * 0.44, y: 0.04, z: Math.sin(a) * r * 0.44, ry: -a, ao: 0 }); } }); } });

const puffGeo = () => cachedGeo('puff_s', (k) => k.add(new THREE.IcosahedronGeometry(0.5, 1), '#ffffff', 'matte'));
const _M = new THREE.Matrix4(), _c = new THREE.Color();
/** 车辆通用动画：轮子、悬挂、损坏冒烟 */
function rig(root, body, axles, r, { hood = 1, front = 1.6 } = {}) {
  const a = { t: Math.random() * 9, sp: 0, pitch: 0, pv: 0, roll: 0, rv: 0 }; let smoke = null;
  return (dt, { speed = 0, steer = 0, damage = 0 } = {}) => {
    a.t += dt; const acc = clamp((speed - a.sp) / Math.max(dt, 1e-3), -30, 30); a.sp = speed;
    for (const w of axles) w.rotation.x += (speed * dt) / r;
    const tp = clamp(-acc * 0.004, -0.06, 0.07), tr = steer * clamp(speed / 20, -1, 1) * 0.07; a.pv += ((tp - a.pitch) * 130 - a.pv * 12) * dt; a.pitch += a.pv * dt; a.rv += ((tr - a.roll) * 120 - a.rv * 11) * dt; a.roll += a.rv * dt;
    body.rotation.x = a.pitch; body.rotation.z = a.roll + damage * 0.05; body.position.y = Math.sin(a.t * 23) * 0.006 * clamp(speed / 15, 0, 1) - damage * 0.05;
    if (damage > 0.35 && !smoke) { smoke = new THREE.InstancedMesh(puffGeo(), toyInst, 7); smoke.frustumCulled = false; root.add(smoke); }
    if (smoke) { smoke.visible = damage > 0.35; if (smoke.visible) { for (let i = 0; i < 7; i++) { const u = (a.t * 0.9 + i / 7) % 1, s = (0.28 + u * 0.8) * damage * (1 - smooth(clamp((u - 0.6) / 0.4, 0, 1))); _M.makeScale(s, s, s).setPosition(Math.sin(i * 2.4 + u * 2) * 0.28, hood + u * 1.4, front - u * clamp(speed * 0.14, 0, 2.6)); smoke.setMatrixAt(i, _M); smoke.setColorAt(i, _c.set('#5a4d48').lerp(_w, u * 0.5)); } smoke.instanceMatrix.needsUpdate = true; smoke.instanceColor.needsUpdate = true; } }
  };
}
const _w = new THREE.Color('#d9cdbd');

// ---------------------------------------------------------------- 警车
const beacon = (geo, on, off) => { const m = new THREE.Mesh(geo, on); m.userData.on = on; m.userData.off = off; return m; };
const BL = () => ({ r1: mat('#6a0a04', { emissive: '#ff1200', glow: 1.25, rough: 0.3 }), r0: mat('#6e1a16', { rough: 0.3 }), b1: mat('#10307a', { emissive: '#1f66ff', glow: 1.7, rough: 0.3 }), b0: mat('#1c3370', { rough: 0.3 }) });
const POL = {
  car: { size: { x: 1.86, y: 1.62, z: 4.4 }, r: 0.36, axle: [-1.34, 1.36], W: 1.82, bar: [1.47, -0.25, 1.15], hood: 0.95, front: 1.6 },
  suv: { size: { x: 2.0, y: 2.05, z: 4.6 }, r: 0.42, axle: [-1.42, 1.45], W: 1.96, bar: [1.93, -0.1, 1.3], hood: 1.2, front: 1.7 },
  truck: { size: { x: 2.3, y: 2.85, z: 5.8 }, r: 0.48, axle: [-1.75, 1.85], W: 2.26, bar: [2.555, 1.1, 1.5], hood: 1.6, front: 2.5 },
};
function policeBody(kind) {
  return cachedGeo('police_' + kind, (k) => {
    if (kind === 'car' || kind === 'suv') {
      const suv = kind === 'suv', q = suv ? { L: 4.6, W: 1.96, belt: 1.18, roof: 1.88, cab: [-2.1, -1.95, 0.42, 0.98], hood: 1.12, deck: 1.18, axle: [-1.42, 1.45], r: 0.42, ground: 0.42 } : { L: 4.4, W: 1.82, belt: 0.94, roof: 1.42, cab: [-1.5, -0.98, 0.32, 0.98], axle: [-1.34, 1.36], r: 0.36, ground: 0.3 };
      carShell(k, { ...q, body: NAVY, top: CREAM });
      // 奶油色车门块 + 星徽
      k.both((g, s) => { const x = (q.W / 2 + 0.004) * s, m = -0.32; g.add(box(0.03, q.belt - q.ground - 0.22, 1.36, 0.012), CREAM, 'paint', { x, y: (q.belt + q.ground) / 2 + 0.02, z: m + 0.05 }); g.add(box(0.036, 0.03, 1.38, 0.006), CHR, 'chrome', { x, y: q.belt - 0.19, z: m + 0.05 }); g.add(extrude(starPts(0.17, 0.085), 0.03, 0.008), GOLD, 'gold', { x: x + 0.016 * s, y: (q.belt + q.ground) / 2 - 0.0, z: m + 0.38, ry: (s * PI) / 2 }); g.add(box(0.012, q.belt - q.ground - 0.2, 0.014, 0), INK, 'matte', { x: x + 0.012 * s, y: (q.belt + q.ground) / 2 + 0.02, z: m, ao: 0 }); });
      k.at({ y: q.ground + 0.24, z: q.L / 2 + 0.09 }, () => { k.both((g, s) => g.add(box(0.07, 0.5, 0.07, 0.02), INK, 'satin', { x: 0.36 * s, y: 0.05 })); for (const y of [-0.02, 0.2]) k.add(box(0.95, 0.06, 0.06, 0.02), INK, 'satin', { y }); });
      k.add(box(q.W - 0.5, 0.05, 0.2, 0.015), INK, 'satin', { y: q.roof + 0.02, z: POL[kind].bar[1] }); k.add(cyl(0.01, 0.006, 0.7, 5, 0), INK, 'satin', { x: 0.55, y: q.deck + 0.32 || 1.3, z: -q.L / 2 + 0.3, rx: -0.2 });
      if (suv) { k.add(cyl(0.36, 0.36, 0.2, 16, 0.05), '#2b2426', 'rubber', { y: 1.1, z: -2.42, rx: PI / 2 }); k.add(cyl(0.22, 0.22, 0.22, 14, 0.03), CREAM, 'gloss', { y: 1.1, z: -2.43, rx: PI / 2 }); k.both((g, s) => g.add(box(0.05, 0.05, 2.1, 0.015), INK, 'satin', { x: 0.72 * s, y: 1.92, z: -0.75 })); }
    } else { // 特警装甲车
      const c = '#4f6472', d = '#36454f';
      k.add(extrude([[-2.85, 0.6], ...arcPts(-1.75, 0.5, 0.6, PI, 0, 7), ...arcPts(1.85, 0.5, 0.6, PI, 0, 7), [2.75, 0.62], [2.85, 0.85], [2.72, 1.5], [1.85, 1.62], [1.3, 2.45], [-2.7, 2.55], [-2.85, 2.4]], 2.2, 0.09), c, 'satin', SIDE); k.at({ y: 2.03, z: 1.62, rx: -0.585 }, () => { k.both((g, s) => g.add(extrude(rrect(0.86, 0.56, 0.07, 2), 0.06, 0.012), GLASS, 'glassy', { x: 0.47 * s })); });
      k.both((g, s) => { g.add(extrude([[0.55, 1.72], [1.58, 1.72], [1.2, 2.26], [0.55, 2.26]], 0.05, 0.012), GLASS, 'glassy', { ...SIDE, x: 1.1 * s }); g.add(box(0.04, 0.42, 2.9, 0.012), CREAM, 'satin', { x: 1.1 * s, y: 1.28, z: -1.05 }); g.add(extrude(starPts(0.16, 0.08), 0.03, 0.008), GOLD, 'gold', { x: 1.13 * s, y: 1.28, z: -0.1, ry: (s * PI) / 2 }); for (let i = 0; i < 3; i++) { g.add(box(0.05, 0.2, 0.4, 0.015), d, 'satin', { x: 1.1 * s, y: 2.05, z: -2.2 + i * 0.75 }); g.add(box(0.06, 0.05, 0.26, 0.008), INK, 'matte', { x: 1.1 * s, y: 2.05, z: -2.2 + i * 0.75, ao: 0 }); } for (const y of [0.95, 1.62, 2.4]) for (let i = 0; i < 6; i++) g.add(sphere(0.026, 5, 4), '#7c919e', 'metal', { x: 1.1 * s, y, z: -2.6 + i * 0.52 }); g.add(sphere(0.12, 8, 6), '#fff0c0', 'glow', { x: 0.8 * s, y: 1.18, z: 2.78, sz: 0.4 }); g.add(box(0.26, 0.13, 0.06, 0.015), '#d61404', 'lit', { x: 0.88 * s, y: 0.77, z: -2.87 }); g.add(box(0.95, 1.35, 0.05, 0.02), d, 'satin', { x: 0.5 * s, y: 1.55, z: -2.86 }); });
      k.add(hexa([[-1.2, 0.32, 2.9], [1.2, 0.32, 2.9], [-1.15, 1.05, 2.86], [1.15, 1.05, 2.86], [-0.98, 0.28, 3.2], [0.98, 0.28, 3.2], [-1.0, 0.72, 3.04], [1.0, 0.72, 3.04]], 0.03), INK, 'satin'); for (let i = -2; i < 3; i++) k.add(hexa([[-0.1, 0, 0], [0.1, 0, 0], [0.04, 0.4, -0.145], [0.24, 0.4, -0.145], [-0.1, 0, 0.012], [0.1, 0, 0.012], [0.04, 0.4, -0.133], [0.24, 0.4, -0.133]].map(([x, y, z]) => [x + i * 0.38 - 0.07, y + 0.3, z + 3.2]), 0), GOLD, 'satin', { ao: 0 }); k.add(box(1.0, 0.3, 0.05, 0.015), INK, 'satin', { y: 1.22, z: 2.83 }); k.add(extrude(starPts(0.2, 0.1), 0.05, 0.01), GOLD, 'gold', { y: 1.58, z: 2.28, rx: -PI / 2 + 0.14 }); k.add(cyl(0.42, 0.46, 0.16, 16, 0.03), d, 'satin', { y: 2.6, z: -0.9 }); k.add(box(2.0, 0.14, 5.2, 0.03), INK, 'satin', { y: 0.56 }); k.add(box(1.5, 0.06, 0.24, 0.015), INK, 'satin', { y: 2.52, z: 1.1 });
    }
  });
}
const polDecal = (c = '#2f5290') => texMat('pol_text' + c, () => textTex(256, 96, (g, w, h) => fitText(g, '警察', w / 2, h / 2 + 4, w - 16, 88, { color: c, stroke: c, sw: 5, spacing: 10 })), { rough: 0.5, transparent: true, polygonOffset: true });
/** kind: car | suv | truck → {root, size, animate(dt,{speed,steer,siren,damage})}。siren: 0 关 / 1 开 / 2 更急促 */
export function createPolice({ kind = 'car' } = {}) {
  const P = POL[kind] || POL.car, root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const shell = new THREE.Mesh(policeBody(POL[kind] ? kind : 'car'), toyMat); shell.castShadow = shell.receiveShadow = true; body.add(shell);
  const axles = P.axle.map((z) => { const m = new THREE.Mesh(axleGeo(P.W, P.r, kind === 'truck' ? '#5f7280' : CREAM, kind === 'car' ? 0.22 : 0.28), toyMat); m.position.set(0, P.r, z); m.castShadow = true; root.add(m); return m; });
  const L = BL(), [by, bz, bw] = P.bar, lens = (s) => cachedGeo(`pol_lens${kind}${s}`, (k) => { k.add(box(bw / 2 - 0.06, 0.13, 0.17, 0.045), '#fff', 'gloss', { x: (s * bw) / 4, y: by + 0.055, z: bz }); if (kind !== 'car') k.add(cyl(0.05, 0.05, 0.03, 8, 0.008), '#fff', 'gloss', { x: s * 0.3, y: 0.95 + (kind === 'truck' ? 0.4 : 0), z: (P.size.z / 2) * 1.0 + (kind === 'truck' ? -0.04 : 0.06), rx: PI / 2 }); });
  const A = beacon(lens(1), L.r1, L.r0), B = beacon(lens(-1), L.b1, L.b0); body.add(A, B);
  const dq = cachedGeo('pol_dq' + kind, () => { const g = quad(kind === 'truck' ? 1.1 : 0.62, kind === 'truck' ? 0.4 : 0.24); return g; });
  if (kind !== 'truck') { const t = new THREE.Mesh(dq, polDecal()); t.position.set(0, kind === 'suv' ? 1.885 : 1.425, bz - 0.42); t.rotation.set(-PI / 2, 0, PI); t.scale.setScalar(1.5); body.add(t); const h = new THREE.Mesh(dq, polDecal('#fbeed0')); h.position.set(0, kind === 'suv' ? 1.158 : 0.918, 1.5); h.rotation.x = -PI / 2 + 0.055; h.scale.setScalar(1.45); body.add(h); } else for (const s of [1, -1]) { const t = new THREE.Mesh(dq, polDecal()); t.position.set(1.123 * s, 1.28, -1.3); t.rotation.y = (s * PI) / 2; body.add(t); } if (kind === 'truck') { const t = new THREE.Mesh(dq, polDecal('#fbeed0')); t.position.set(0, 1.86, -2.892); t.rotation.y = PI; t.scale.setScalar(1.3); body.add(t); }
  const drive = rig(root, body, axles, P.r, P); let t = Math.random() * 3;
  return { root, body, size: P.size, kind, animate(dt, st = {}) { drive(dt, st); const sr = +(st.siren ?? 0); t += dt * (sr > 1 ? 1.8 : 1); if (sr) { const f = (t * 2.6) % 1, on = Math.floor(t * 14) & 1; A.material = f < 0.5 && on ? L.r1 : L.r0; B.material = f >= 0.5 && on ? L.b1 : L.b0; } else { A.material = L.r0; B.material = L.b0; } } };
}

// ---------------------------------------------------------------- 社会车辆
const PAINT = ['#e8a33c', '#3f9a90', '#d2553a', '#efe0bd', '#7fa65a', '#b04a5c', '#5a86a0', '#c97a4a'];
const TRAF = {
  sedan: { size: { x: 1.82, y: 1.45, z: 4.3 }, r: 0.35, axle: [-1.32, 1.34], W: 1.78 }, taxi: { size: { x: 1.82, y: 1.7, z: 4.4 }, r: 0.35, axle: [-1.34, 1.36], W: 1.8 }, wagon: { size: { x: 1.84, y: 1.55, z: 4.5 }, r: 0.35, axle: [-1.38, 1.38], W: 1.8 },
  pickup: { size: { x: 1.9, y: 1.7, z: 4.8 }, r: 0.4, axle: [-1.48, 1.52], W: 1.86 }, bus: { size: { x: 2.4, y: 2.95, z: 8.2 }, r: 0.46, axle: [-2.35, 2.55], W: 2.36 }, van: { size: { x: 2.0, y: 2.25, z: 4.9 }, r: 0.38, axle: [-1.5, 1.55], W: 1.96 },
};
function trafficBody(k, kind, c, r) {
  if (kind === 'sedan') carShell(k, { L: 4.3, W: 1.78, belt: 0.92, roof: 1.4, cab: [-1.42, -0.88, 0.38, 1.0], axle: [-1.32, 1.34], r: 0.35, body: c, top: r.chance(0.5) ? CREAM : c });
  else if (kind === 'wagon') { carShell(k, { L: 4.5, W: 1.8, belt: 0.95, roof: 1.45, cab: [-2.12, -1.9, 0.4, 1.02], axle: [-1.38, 1.38], r: 0.35, body: c, deck: 0.95 }); k.both((q, s) => { q.add(box(0.02, 0.3, 2.6, 0.006), '#a8643a', 'satin', { x: 0.903 * s, y: 0.62, z: -0.2 }); q.add(box(0.04, 0.04, 1.9, 0.01), CHR, 'chrome', { x: 0.66 * s, y: 1.5, z: -0.8 }); }); k.add(box(1.1, 0.24, 0.9, 0.05), '#c98b4a', 'cloth', { y: 1.6, z: -0.85 }); } else if (kind === 'taxi') {
    carShell(k, { L: 4.4, W: 1.8, belt: 0.94, roof: 1.44, cab: [-1.46, -0.94, 0.36, 1.0], axle: [-1.34, 1.36], r: 0.35, body: '#ffc02e' }); k.both((q, s) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) if ((i + j) & 1) q.add(box(0.012, 0.075, 0.1, 0), INK, 'satin', { x: 0.906 * s, y: 0.6 + j * 0.075, z: -0.8 + i * 0.1, ao: 0 }); });
    k.add(box(0.62, 0.2, 0.24, 0.04), CREAM, 'warm', { y: 1.55, z: -0.25 }); k.add(box(0.66, 0.05, 0.28, 0.015), INK, 'satin', { y: 1.45, z: -0.25 }); for (const s of [1, -1]) for (let i = 0; i < 4; i++) k.add(box(0.07, 0.09, 0.012, 0), RED, 'satin', { x: -0.18 + i * 0.12, y: 1.555, z: -0.25 + s * 0.122, ao: 0 });
  } else if (kind === 'pickup') {
    carShell(k, { L: 4.8, W: 1.86, belt: 1.05, roof: 1.62, cab: [-0.32, -0.2, 0.56, 1.06], axle: [-1.48, 1.52], r: 0.4, ground: 0.4, body: c, top: CREAM, short: true, deck: 0.72 }); k.both((q, s) => q.add(box(0.07, 0.36, 1.98, 0.02), c, 'paint', { x: 0.89 * s, y: 0.9, z: -1.36 })); k.add(box(1.84, 0.36, 0.07, 0.02), c, 'paint', { y: 0.9, z: -2.34 }); k.add(box(1.7, 0.04, 1.96, 0.01), '#8f5f35', 'matte', { y: 0.76, z: -1.34 });
    const g = r.int(0, 1); if (g) { for (let i = 0; i < 3; i++) k.add(box(0.5, 0.42, 0.5, 0.03), i & 1 ? '#c08a52' : '#b07a45', 'matte', { x: -0.45 + i * 0.45, y: 0.99, z: -1.0 - (i % 2) * 0.7, ry: i * 0.3 }); } else for (let i = 0; i < 9; i++) k.add(sphere(0.2, 7, 5), i % 2 ? '#ff9a3c' : '#f0842a', 'satin', { x: -0.5 + (i % 3) * 0.5, y: 0.94 + (i % 2) * 0.05, z: -0.75 - Math.floor(i / 3) * 0.52 });
  } else if (kind === 'van') { // 送货车
    k.add(extrude([[-2.4, 0.42], ...arcPts(-1.5, 0.38, 0.46, PI, 0, 7), ...arcPts(1.55, 0.38, 0.46, PI, 0, 7), [2.35, 0.42], [2.45, 0.7], [2.36, 1.1], [1.82, 1.95], [1.5, 2.15], [-2.3, 2.2], [-2.42, 2.05]], 1.94, 0.09), c, 'paint', SIDE); k.at({ y: 1.55, z: 2.09, rx: -0.565 }, () => { k.add(extrude(rrect(1.56, 0.62, 0.09, 3), 0.05, 0.012), GLASS, 'glassy'); k.add(hexa([[-0.4, -0.25, 0.026], [-0.26, -0.25, 0.026], [-0.2, 0.25, 0.026], [-0.06, 0.25, 0.026], [-0.4, -0.25, 0.028], [-0.26, -0.25, 0.028], [-0.2, 0.25, 0.028], [-0.06, 0.25, 0.028]], 0), '#7fb8b4', 'lit', { ao: 0 }); });
    k.both((q, s) => { q.add(extrude([[0.75, 1.25], [2.0, 1.25], [1.62, 1.88], [0.75, 1.88]], 0.05, 0.012), GLASS, 'glassy', { ...SIDE, x: 0.96 * s }); q.add(box(0.02, 0.5, 2.4, 0.006), CREAM, 'paint', { x: 0.972 * s, y: 1.42, z: -0.95 }); for (let i = 0; i < 3; i++) q.add(cyl(0.15, 0.15, 0.02, 14, 0.004), [RED, GOLD, '#3f9a90'][i], 'satin', { x: 0.985 * s, y: 1.42, z: -1.6 + i * 0.6, rz: PI / 2, ao: 0 }); q.add(sphere(0.12, 8, 6), '#fff0c0', 'glow', { x: 0.68 * s, y: 0.86, z: 2.4, sz: 0.4 }); q.add(box(0.1, 0.3, 0.05, 0.015), '#d61404', 'lit', { x: 0.86 * s, y: 1.0, z: -2.42 }); q.add(box(0.012, 1.5, 0.012, 0), INK, 'matte', { x: 0.02 * s, y: 1.3, z: -2.43, ao: 0 }); }); k.add(box(2.0, 0.14, 0.12, 0.03), CHR, 'chrome', { y: 0.5, z: 2.46 }); k.add(box(2.0, 0.14, 0.12, 0.03), CHR, 'chrome', { y: 0.5, z: -2.44 }); k.add(box(0.8, 0.14, 0.05, 0.02), INK, 'satin', { y: 0.86, z: 2.43 }); k.add(box(1.5, 0.12, 4.2, 0.02), INK, 'satin', { y: 0.42 });
  } else { // 巴士
    k.add(extrude([[-4.05, 0.5], ...arcPts(-2.35, 0.46, 0.56, PI, 0, 7), ...arcPts(2.55, 0.46, 0.56, PI, 0, 7), [4.0, 0.5], [4.08, 0.8], [4.08, 1.32], [-4.08, 1.32], [-4.08, 0.8]], 2.36, 0.08), c, 'paint', SIDE); k.add(extrude([[-4.05, 1.31], [4.06, 1.31], [3.92, 2.5], [3.7, 2.78], [-3.8, 2.8], [-4.02, 2.6]], 2.3, 0.12), CREAM, 'paint', SIDE);
    k.both((q, s) => { for (let i = 0; i < 6; i++) { q.add(extrude(rrect(0.98, 0.72, 0.1, 2), 0.05, 0.012), GLASS, 'glassy', { x: 1.14 * s, y: 1.92, z: -3.25 + i * 1.12, ry: (s * PI) / 2 }); q.add(hexa([[-0.3, -0.3, 0], [-0.16, -0.3, 0], [0, 0.3, 0], [0.14, 0.3, 0], [-0.3, -0.3, 0.003], [-0.16, -0.3, 0.003], [0, 0.3, 0.003], [0.14, 0.3, 0.003]], 0), '#7fb8b4', 'lit', { x: 1.166 * s, y: 1.92, z: -3.25 + i * 1.12, ry: (s * PI) / 2, ao: 0 }); } q.add(box(0.03, 0.06, 8.0, 0.012), CHR, 'chrome', { x: 1.18 * s, y: 1.32 }); q.add(box(0.03, 0.12, 7.7, 0.01), GOLD, 'satin', { x: 1.18 * s, y: 1.0 }); q.add(sphere(0.15, 9, 7), '#fff0c0', 'glow', { x: 0.86 * s, y: 0.95, z: 4.06, sz: 0.4 }); q.add(box(0.2, 0.2, 0.05, 0.015), '#d61404', 'lit', { x: 0.95 * s, y: 1.0, z: -4.08 }); q.add(tube([[1.1 * s, 2.3, 3.9], [1.3 * s, 2.3, 4.2], [1.3 * s, 2.0, 4.25]], 0.02, 5, 5), INK, 'satin'); q.add(box(0.14, 0.32, 0.06, 0.02), INK, 'satin', { x: 1.3 * s, y: 1.88, z: 4.25 }); });
    k.add(extrude(rrect(2.0, 0.82, 0.12, 3), 0.06, 0.015), GLASS, 'glassy', { y: 1.87, z: 4.0, rx: -0.115 }); k.add(extrude(rrect(1.9, 0.62, 0.1, 3), 0.06, 0.015), GLASS, 'glassy', { y: 2.0, z: -4.02 }); k.add(box(1.4, 0.24, 0.08, 0.03), '#ffb02a', 'warm', { y: 2.5, z: 3.9 }); for (let i = 0; i < 5; i++) k.add(box(0.13, 0.12, 0.02, 0), INK, 'satin', { x: -0.42 + i * 0.21, y: 2.5, z: 3.945, ao: 0 }); k.add(box(2.4, 0.16, 0.12, 0.04), CHR, 'chrome', { y: 0.58, z: 4.1 }); k.add(box(2.4, 0.16, 0.12, 0.04), CHR, 'chrome', { y: 0.58, z: -4.1 }); for (const z of [-2, 0.6]) k.add(box(1.1, 0.14, 1.1, 0.04), '#e0cfa4', 'satin', { y: 2.84, z }); k.add(box(1.9, 0.14, 7.4, 0.02), INK, 'satin', { y: 0.5 });
  }
}
/** createTraffic(seed, {kind, color}) → {root, size, kind, animate}。kind: sedan | wagon | taxi | pickup | van | bus */
export function createTraffic(seed = 0, { kind, color } = {}) {
  seed = Math.abs(Math.floor(seed)); const r = makeRng(seed * 97 + 5); kind ||= r.weighted([['sedan', 4], ['wagon', 2], ['taxi', 2], ['pickup', 2], ['van', 1.5], ['bus', 1]]); const T = TRAF[kind] || TRAF.sedan, c = color || PAINT[seed % PAINT.length];
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); const m = cachedMesh(`traf_${kind}_${c}_${seed % 2}`, (k) => trafficBody(k, TRAF[kind] ? kind : 'sedan', c, makeRng((seed % 2) + 3))); body.add(m);
  const axles = T.axle.map((z) => { const a = new THREE.Mesh(axleGeo(T.W, T.r, seed & 1 ? CREAM : '#c9d2d2', kind === 'bus' ? 0.28 : 0.22), toyMat); a.position.set(0, T.r, z); a.castShadow = true; root.add(a); return a; });
  return { root, body, size: T.size, kind, animate: rig(root, body, axles, T.r, { hood: 1, front: T.size.z / 2 - 0.6 }) };
}

// ---------------------------------------------------------------- 直升机
/** 警用直升机，机头 +Z，原点在起落架底。userData.spot: 探照灯节点（沿 -Y 照射，内含光锥，scale 控制长短粗细）；rotor/tail 旋翼 */
export function createHeli() {
  const g = new THREE.Group();
  g.add(cachedMesh('heli', (k) => {
    k.add(sphere(1, 18, 13), NAVY, 'paint', { y: 1.35, z: 0.1, sx: 0.82, sy: 0.82, sz: 1.35 }); k.add(sphere(0.98, 16, 11), GLASS, 'glassy', { y: 1.4, z: 0.55, sx: 0.76, sy: 0.72, sz: 1.08 }); k.add(torus(0.8, 0.045, 6, 22), CREAM, 'paint', { y: 1.36, z: 0.58, sy: 1.0, sx: 0.985 }); k.add(box(0.06, 0.9, 0.05, 0.015), CREAM, 'paint', { y: 1.55, z: 1.38, rx: -0.75 });
    k.add(taper(0.52, 2.9, 0.5, 0.2, 0.2, 0.06), NAVY, 'paint', { y: 1.62, z: -2.2, rx: -PI / 2 + 0.04 }); k.add(taper(0.525, 0.5, 0.505, 0.47, 0.44, 0.04), CREAM, 'paint', { y: 1.6, z: -1.6, rx: -PI / 2 + 0.04 }); k.add(extrude([[-3.9, 1.5], [-3.3, 1.55], [-3.65, 2.55], [-4.0, 2.5]], 0.09, 0.025), RED, 'paint', SIDE); k.add(box(1.5, 0.06, 0.36, 0.02), CREAM, 'paint', { y: 1.72, z: -3.1 });
    k.add(soft(0.62, 0.42, 1.3, 0.14, 1), CREAM, 'paint', { y: 2.12, z: -0.2 }); k.add(cyl(0.07, 0.09, 0.42, 10, 0.015), STEEL, 'metal', { y: 2.45, z: -0.1 }); k.both((q, s) => { q.add(tube([[0.82 * s, 0.06, -1.3], [0.84 * s, 0.04, 0], [0.84 * s, 0.05, 1.3], [0.82 * s, 0.24, 1.62]], 0.05, 12, 6), STEEL, 'metal'); for (const z of [-0.6, 0.7]) q.add(tube([[0.84 * s, 0.06, z], [0.45 * s, 0.75, z * 0.8]], 0.035, 2, 6), STEEL, 'metal'); q.add(extrude(starPts(0.2, 0.1), 0.05, 0.01), GOLD, 'gold', { x: 0.8 * s, y: 1.25, z: -0.45, ry: (s * PI) / 2 }); });
    k.add(sphere(0.06, 6, 5), '#ff1c06', [0.6, 0, 0.55], { y: 2.6, z: -3.85 }); k.add(cyl(0.2, 0.15, 0.26, 12, 0.03), INK, 'satin', { y: 0.5, z: 0.95 }); k.add(cyl(0.17, 0.17, 0.02, 12, 0), '#fff6d8', 'hot', { y: 0.365, z: 0.95 });
  }));
  const rotor = new THREE.Group(); rotor.position.set(0, 2.68, -0.1); g.add(rotor); rotor.add(cachedMesh('heli_rotor', (k) => { k.add(cyl(0.14, 0.14, 0.12, 10, 0.03), INK, 'satin'); for (let i = 0; i < 4; i++) k.at({ ry: (i * PI) / 2 }, () => { k.add(box(2.9, 0.03, 0.2, 0.01), INK, 'satin', { x: 1.5 }); k.add(box(0.36, 0.034, 0.205, 0.01), GOLD, 'satin', { x: 2.75 }); }); }));
  const disc = new THREE.Mesh(cachedGeo('heli_disc', () => new THREE.CircleGeometry(2.95, 28).rotateX(-PI / 2)), blurMat()); disc.position.copy(rotor.position); g.add(disc);
  const tail = new THREE.Group(); tail.position.set(0.12, 2.1, -3.72); g.add(tail); tail.add(cachedMesh('heli_tail', (k) => { for (let i = 0; i < 2; i++) k.add(box(0.03, 1.1, 0.12, 0.01), CREAM, 'satin', { rx: (i * PI) / 2 }); k.add(cyl(0.06, 0.06, 0.08, 8, 0.01), INK, 'satin', { rz: PI / 2 }); }));
  const spot = new THREE.Object3D(); spot.position.set(0, 0.36, 0.95); g.add(spot); const cone = new THREE.Mesh(cachedGeo('heli_cone', () => { const c = new THREE.CylinderGeometry(0.16, 2.6, 12, 24, 1, true); c.translate(0, -6, 0); return c; }), coneMat()); cone.renderOrder = 5; spot.add(cone); g.userData.spot = spot; g.userData.rotor = rotor; g.userData.tail = tail;
  return dual(g, (dt) => { rotor.rotation.y += dt * 24; tail.rotation.x += dt * 38; });
}
let _blur, _cone; const blurMat = () => (_blur ||= sharedM(new THREE.MeshBasicMaterial({ color: '#3a2d2a', transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide })));
const coneMat = () => (_cone ||= sharedM(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying float t; void main(){ t = -position.y / 12.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying float t; void main(){ gl_FragColor = vec4(vec3(1., .92, .68) * (.2 * pow(1. - t, 1.6) + .012), 1.); }' })));
const sharedM = (m) => { m.userData.shared = true; return m; };

// ---------------------------------------------------------------- 火车
/** 火车沿 Z 排列、整体居中，车头在 +Z 端；length 为总长（车头 9.4m + 每节 9m） */
export function createTrain(cars = 5) {
  const g = new THREE.Group(), L = 9.4 + cars * 9; let z = L / 2 - 4.7;
  const bogie = (k, zz) => { k.add(box(1.9, 0.36, 2.0, 0.04), INK, 'satin', { y: 0.62, z: zz }); for (const s of [1, -1]) for (const o of [-0.62, 0.62]) { k.add(cyl(0.44, 0.44, 0.16, 14, 0.03), '#4a4245', 'metal', { x: s * 0.98, y: 0.46, z: zz + o, rz: PI / 2 }); k.add(cyl(0.14, 0.14, 0.1, 8, 0.02), GOLD, 'satin', { x: s * 1.08, y: 0.46, z: zz + o, rz: PI / 2 }); } };
  const loco = cachedMesh('train_loco', (k) => {
    bogie(k, 2.8); bogie(k, -2.8); k.add(box(2.7, 0.3, 9.0, 0.06), INK, 'satin', { y: 0.95 }); k.add(extrude([[-4.4, 1.08], [4.3, 1.08], [4.55, 1.6], [4.3, 2.4], [3.6, 2.6], [3.1, 3.5], [2.7, 3.75], [-4.2, 3.75], [-4.4, 3.5]], 2.8, 0.16), '#c9402a', 'paint', SIDE); k.both((q, s) => { q.add(box(0.04, 0.5, 8.2, 0.012), CREAM, 'paint', { x: 1.4 * s, y: 1.72, z: -0.15 }); q.add(box(0.045, 0.1, 8.2, 0.012), GOLD, 'satin', { x: 1.402 * s, y: 1.4, z: -0.15 }); q.add(extrude([[1.7, 2.55], [3.3, 2.55], [2.95, 3.3], [1.7, 3.3]], 0.06, 0.015), GLASS, 'glassy', { ...SIDE, x: 1.39 * s }); for (let i = 0; i < 5; i++) q.add(box(0.05, 0.75, 0.75, 0.02), '#8e2c1e', 'satin', { x: 1.39 * s, y: 2.8, z: -3.6 + i * 1.0 }); q.add(ring(0.24, 0.17, 0.1, 14, 0.02), CHR, 'chrome', { x: 0.95 * s, y: 1.65, z: 4.5, rx: PI / 2 }); q.add(sphere(0.18, 9, 7), '#fff0c0', 'hot', { x: 0.95 * s, y: 1.65, z: 4.5, sz: 0.4 }); });
    k.at({ y: 3.02, z: 3.4, rx: -0.507 }, () => k.both((q, s) => q.add(extrude(rrect(1.12, 0.72, 0.1, 3), 0.06, 0.015), GLASS, 'glassy', { x: 0.62 * s }))); k.add(sphere(0.24, 10, 8), '#fff6d0', 'hot', { y: 3.74, z: 2.95, sz: 0.6 }); k.add(box(0.7, 0.3, 0.5, 0.06), INK, 'satin', { y: 3.78, z: 2.65 }); k.add(taper(2.9, 0.75, 0.7, 2.4, 0.2, 0.06, 0, -0.24), GOLD, 'satin', { y: 0.72, z: 4.75 }); for (let i = -2; i < 3; i++) k.add(box(0.2, 0.78, 0.03, 0), INK, 'satin', { x: i * 0.5, y: 0.73, z: 4.87, rx: -0.59, rz: 0.4, ao: 0 }); for (const zz of [-2.6, -0.6, 1.2]) { k.add(cyl(0.5, 0.5, 0.2, 16, 0.04), '#8e2c1e', 'satin', { y: 3.82, z: zz }); k.add(cyl(0.36, 0.36, 0.05, 12, 0.01), INK, 'metal', { y: 3.93, z: zz }); } k.add(extrude(starPts(0.36, 0.17), 0.1, 0.02), GOLD, 'gold', { y: 2.08, z: 4.42, rx: -0.3 });
  }); loco.position.z = z; g.add(loco); z -= 4.7;
  const C = [['#1f6f6b', '#17524f'], ['#e0a03a', '#a8701c'], ['#5b7f8f', '#3f5c6a'], ['#b0553a', '#7f3a26']];
  for (let i = 0; i < cars; i++) {
    const type = i % 3, c = C[i % 4]; const m = cachedMesh(`train_${type}_${i % 4}`, (k) => {
      bogie(k, 2.7); bogie(k, -2.7); k.add(box(2.6, 0.26, 8.5, 0.05), INK, 'satin', { y: 0.95 }); k.add(box(0.3, 0.2, 9.0, 0.03), INK, 'satin', { y: 0.86 });
      if (type === 0) { k.add(box(2.8, 2.6, 8.3, 0.08), c[0], 'satin', { y: 2.38 }); k.both((q, s) => { for (let j = 0; j < 9; j++) q.add(box(0.06, 2.4, 0.12, 0.02), c[1], 'satin', { x: 1.4 * s, y: 2.35, z: -3.8 + j * 0.95 }); q.add(box(0.09, 2.2, 1.9, 0.02), CREAM, 'satin', { x: 1.42 * s, y: 2.3 }); q.add(box(0.1, 0.06, 1.7, 0.01), c[1], 'satin', { x: 1.44 * s, y: 2.3 }); }); k.add(box(2.86, 0.12, 8.4, 0.04), c[1], 'satin', { y: 3.72 }); } else if (type === 1) { k.add(cyl(1.32, 1.32, 8.2, 22, 0.24), c[0], 'paint', { y: 2.4, rx: PI / 2 }); for (const zz of [-2.6, 0, 2.6]) k.add(cyl(1.35, 1.35, 0.18, 22, 0.03), CREAM, 'satin', { y: 2.4, z: zz, rx: PI / 2 }); k.add(cyl(0.45, 0.5, 0.4, 14, 0.04), c[1], 'satin', { y: 3.8 }); for (const zz of [-2.7, 2.7]) k.add(box(2.2, 0.8, 0.5, 0.05), INK, 'satin', { y: 1.35, z: zz }); } else { k.both((q, s) => { q.add(box(0.1, 1.5, 8.3, 0.03), c[0], 'satin', { x: 1.34 * s, y: 1.82 }); for (let j = 0; j < 8; j++) q.add(box(0.07, 1.4, 0.16, 0.02), c[1], 'satin', { x: 1.41 * s, y: 1.8, z: -3.8 + j * 1.08 }); q.add(box(2.7, 1.5, 0.1, 0.03), c[0], 'satin', { y: 1.82, z: 4.1 * s }); }); for (let j = 0; j < 14; j++) k.add(new THREE.IcosahedronGeometry(0.72, 0), j % 3 ? '#caa24a' : '#b8862e', 'satin', { x: Math.sin(j * 2.2) * 0.62, y: 2.2 + (j % 3) * 0.12, z: -3.5 + j * 0.54, ry: j, rx: j * 2 }); }
    }); m.position.z = z - 4.5; z -= 9; g.add(m);
  }
  return dual(g, () => {}, { length: L });
}

// ---------------------------------------------------------------- 道路障碍
const single = (key, build) => dual((() => { const g = new THREE.Group(); g.add(cachedMesh(key, build)); return g; })());
const stripes = (k, w, y, z, h, n, c = RED, o = {}) => { const d = w / n; for (let i = 0; i < n; i++) { const x = -w / 2 + d * (i + 0.25), e = d * 0.5, sl = h * 0.7; if (x + e + sl > w / 2 + 0.01) continue; k.add(hexa([[x, -h / 2, 0], [x + e, -h / 2, 0], [x + sl, h / 2, 0], [x + e + sl, h / 2, 0], [x, -h / 2, 0.008], [x + e, -h / 2, 0.008], [x + sl, h / 2, 0.008], [x + e + sl, h / 2, 0.008]], 0), c, 'satin', { y, z, ao: 0, ...o }); } };
/** 警用木路障，宽 3m */
export const createBarricade = () => single('rd_barricade', (k) => { k.both((q, s) => { for (const o of [-1, 1]) q.add(box(0.09, 1.12, 0.09, 0.02), CREAM, 'satin', { x: 1.2 * s, y: 0.54, z: o * 0.17, rx: -o * 0.28 }); q.add(cyl(0.11, 0.11, 0.05, 12, 0.012), INK, 'satin', { x: 1.2 * s, y: 1.12 }); q.add(sphere(0.12, 10, 7), s > 0 ? '#ff1004' : '#1f5cff', [0.5, 0, 1.15], { x: 1.2 * s, y: 1.2 }); }); for (const [y, h] of [[0.92, 0.28], [0.5, 0.2]]) { k.add(box(3, h, 0.09, 0.025), CREAM, 'satin', { y }); for (const s of [1, -1]) k.at({ ry: s > 0 ? 0 : PI }, () => stripes(k, 2.94, y, 0.046, h - 0.03, 8, NAVY)); } k.add(extrude(starPts(0.17, 0.08), 0.13, 0.015), GOLD, 'gold', { y: 0.92 }); });
/** 钉刺带，横跨 X 方向，宽 w */
export const spikeStrip = (w = 4) => single('rd_spike' + w, (k) => { k.add(box(w, 0.05, 0.5, 0.015), INK, 'rubber', { y: 0.025 }); k.add(box(w, 0.056, 0.07, 0.01), GOLD, 'satin', { y: 0.028, z: 0.2 }); k.add(box(w, 0.056, 0.07, 0.01), GOLD, 'satin', { y: 0.028, z: -0.2 }); const n = Math.round(w / 0.19); for (let i = 0; i < n; i++) k.add(taper(0.075, 0.17, 0.075, 0.004, 0.004, 0), '#e4eaea', 'metal', { x: -w / 2 + 0.1 + (i * (w - 0.2)) / (n - 1), y: 0.13, z: (i % 2 ? 1 : -1) * 0.07, ao: 0.5 }); k.both((q, s) => q.add(box(0.14, 0.13, 0.54, 0.03), RED, 'satin', { x: (w / 2 + 0.05) * s, y: 0.065 })); });
/** 施工跳台：−Z 低端 → +Z 高端。尺寸 {w,h,l}，坡面从地面直线升到 h */
export const ramp = ({ w = 3.4, h = 1.2, l = 5 } = {}) => single(`rd_ramp${w}_${h}_${l}`, (k) => {
  const a = Math.atan2(h, l), len = Math.hypot(h, l); k.add(hexa([[-w / 2, -0.02, -l / 2], [w / 2, -0.02, -l / 2], [-w / 2, 0.0, -l / 2], [w / 2, 0.0, -l / 2], [-w / 2, h - 0.14, l / 2], [w / 2, h - 0.14, l / 2], [-w / 2, h, l / 2], [w / 2, h, l / 2]], 0.012), '#c08a52', 'matte');
  k.at({ y: h / 2 + 0.004, rx: -a }, () => { for (let i = 0; i < 7; i++) k.add(box(w - 0.02, 0.012, 0.035, 0), '#8f5f35', 'matte', { z: -len / 2 + (i + 0.5) * (len / 7), ao: 0 }); const c = w * 0.26; for (let i = 0; i < 3; i++) k.add(extrude([[-c, -0.3], [-c, -0.02], [0, 0.4], [c, -0.02], [c, -0.3], [0, 0.12]], 0.02, 0), GOLD, 'satin', { rx: PI / 2, y: 0.008, z: -len * 0.27 + i * len * 0.26, ao: 0 }); });
  k.both((q, s) => { q.add(box(0.12, 0.09, len, 0.02), GOLD, 'satin', { x: (w / 2 - 0.04) * s, y: h / 2 - 0.02, rx: -a }); q.add(box(0.12, h, 0.12, 0.02), INK, 'satin', { x: (w / 2 - 0.1) * s, y: h / 2, z: l / 2 - 0.1 }); q.add(box(0.1, h * 0.5, 0.1, 0.02), INK, 'satin', { x: (w / 2 - 0.1) * s, y: h * 0.24, z: 0 }); q.add(box(0.05, 0.05, Math.hypot(l * 0.42, h * 0.36), 0.01), STEEL, 'metal', { x: (w / 2 - 0.1) * s, y: h * 0.2, z: l * 0.26, rx: Math.atan2(h * 0.36, l * 0.42) }); }); k.add(box(w, 0.22, 0.06, 0.015), CREAM, 'satin', { y: h - 0.14, z: l / 2 + 0.01 }); k.at({ z: l / 2 + 0.04 }, () => stripes(k, w - 0.04, h - 0.14, 0, 0.19, 8, RED));
});
export const cone = () => single('rd_cone', (k) => { k.add(box(0.46, 0.05, 0.46, 0.015), '#c9371c', 'satin', { y: 0.025 }); k.add(cyl(0.17, 0.035, 0.68, 14, 0.012), '#ff5a26', 'satin', { y: 0.38 }); k.add(cyl(0.139, 0.103, 0.17, 14, 0.004), CREAM, 'satin', { y: 0.36 }); });
export const barrel = () => single('rd_barrel', (k) => { k.add(lathe([[0, 0], [0.29, 0], [0.31, 0.06], [0.31, 0.28], [0.33, 0.31], [0.31, 0.34], [0.31, 0.6], [0.33, 0.63], [0.31, 0.66], [0.31, 0.9], [0.29, 0.95], [0, 0.95]], 16, 0.012), '#ff7a26', 'satin'); for (const y of [0.17, 0.78]) k.add(cyl(0.316, 0.316, 0.16, 16, 0.006), CREAM, 'satin', { y }); k.add(cyl(0.09, 0.09, 0.05, 10, 0.012), INK, 'satin', { y: 0.97 }); k.add(sphere(0.085, 9, 7), '#ffa01a', 'glow', { y: 1.04 }); });
/** 路牌：绿底白字，正面朝 −Z 方向驶来的车（即法线 −Z 与 +Z 双面可读） */
export function roadSign(text = '') {
  const g = new THREE.Group(); g.add(cachedMesh('rd_sign', (k) => { k.both((q, s) => q.add(cyl(0.06, 0.07, 2.6, 10, 0.01), STEEL, 'metal', { x: 0.8 * s, y: 1.3 })); k.add(box(2.7, 0.98, 0.09, 0.04), CREAM, 'satin', { y: 3.0 }); k.add(box(2.58, 0.86, 0.11, 0.035), '#1f6f6b', 'satin', { y: 3.0 }); }));
  const m = texMat('rs|' + text, () => textTex(384, 128, (c, w, h) => { const [a, b] = String(text).split(/\s+/); if (b) { fitText(c, a, w * 0.36, h / 2 + 4, w * 0.62, 76, { color: '#fff8e6', stroke: '#fff8e6', sw: 2 }); fitText(c, b, w * 0.82, h / 2 + 4, w * 0.3, 60, { color: '#ffc23d', weight: 700, font: '"Barlow Condensed","WenQuanYi Zen Hei",sans-serif' }); } else fitText(c, a, w / 2, h / 2 + 4, w * 0.92, 80, { color: '#fff8e6', stroke: '#fff8e6', sw: 2 }); }), { transparent: true, polygonOffset: true });
  for (const s of [1, -1]) { const q = new THREE.Mesh(cachedGeo('rd_signq', () => quad(2.5, 0.83)), m); q.position.set(0, 3.0, 0.057 * s); if (s < 0) q.rotation.y = PI; g.add(q); } return dual(g);
}
