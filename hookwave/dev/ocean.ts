// 海洋预览页。参数：r 海域 q 画质 tod=noon|dusk|night|storm|sky（缺省随海域）split=1 under=1 feat=bulge|whirlpool|ring|trench|calm storm=1 rain=0..1 island=1 boat=1 ice=1 view=预设机位
// cym=on|ring|bloom 声波花纹（style=八个 Style note=MIDI at=触发距截图的秒数 fx fz 位置）
// sky=real 时改用同事的正式天空（若已就绪）。__probe() 返回 GPU / CPU 高度误差；test=1 时页面自检并在超标时报错。
import * as THREE from 'three';
import { bench, num, P, region } from './harness';
import { createOcean } from '../src/render/ocean';
import { U, patchMaterial, setLayer, LAYER } from '../src/render/shared';
import { Rng, hash2 } from '../src/core/rng';
import { clamp, lerp, smooth } from '../src/core/math';
{ const d = P.get('dbg'); if (d) (globalThis as { __od?: string }).__od = `gl_FragColor = vec4(${d}, 1.0); return;`; } // 只看某一项：dbg=body | refl | vec3(F) | sunK*sp …
const b = bench(), { engine, env } = b, cam = engine.camera, view = P.get('view') ?? '';
const tod = P.get('tod') ?? (P.has('storm') || region.id === 'voltage' ? 'storm' : region.id === 'neon' || region.id === 'hush' ? 'night' : region.id === 'skysea' ? 'sky' : 'noon');

// ── 替身天空：几种时刻的渐变 + 云 + 星，同时写好 U 与环境贴图 ──
type V3 = [number, number, number];
const SKY: Record<string, { sun: V3; col: V3; amb: V3; gnd: V3; zen: V3; mid: V3; hor: V3; glow: V3; cloud: number; ccol: V3; cdark: V3; star: number; fog: V3; fogSun: V3; night: number; den: number }> = {
  noon: { sun: [0.42, 0.72, -0.35], col: [3, 2.85, 2.5], amb: [0.34, 0.47, 0.66], gnd: [0.3, 0.33, 0.35], zen: [0.1, 0.26, 0.62], mid: [0.25, 0.48, 0.82], hor: [0.66, 0.79, 0.9], glow: [1, 0.85, 0.6], cloud: 0.42, ccol: [1.15, 1.14, 1.12], cdark: [0.6, 0.68, 0.78], star: 0, fog: [0.62, 0.75, 0.87], fogSun: [0.85, 0.8, 0.72], night: 0, den: 0.00012 },
  dusk: { sun: [0.1, 0.11, -1], col: [2.7, 1.25, 0.42], amb: [0.2, 0.2, 0.3], gnd: [0.16, 0.13, 0.13], zen: [0.07, 0.11, 0.26], mid: [0.3, 0.24, 0.34], hor: [1.05, 0.5, 0.22], glow: [1.8, 0.75, 0.25], cloud: 0.5, ccol: [1.25, 0.5, 0.28], cdark: [0.2, 0.15, 0.22], star: 0, fog: [0.66, 0.38, 0.28], fogSun: [1.2, 0.6, 0.26], night: 0, den: 0.00015 },
  night: { sun: [-0.35, 0.5, -0.8], col: [0.16, 0.2, 0.3], amb: [0.018, 0.026, 0.05], gnd: [0.01, 0.014, 0.022], zen: [0.004, 0.008, 0.022], mid: [0.008, 0.016, 0.04], hor: [0.02, 0.04, 0.075], glow: [0.05, 0.07, 0.12], cloud: 0.12, ccol: [0.05, 0.065, 0.1], cdark: [0.008, 0.012, 0.025], star: 1, fog: [0.018, 0.034, 0.064], fogSun: [0.04, 0.06, 0.1], night: 1, den: 0.0001 },
  storm: { sun: [0.5, 0.42, -0.7], col: [0.42, 0.46, 0.5], amb: [0.2, 0.235, 0.265], gnd: [0.1, 0.12, 0.13], zen: [0.11, 0.13, 0.155], mid: [0.17, 0.2, 0.23], hor: [0.34, 0.38, 0.4], glow: [0.16, 0.17, 0.16], cloud: 1, ccol: [0.36, 0.4, 0.42], cdark: [0.08, 0.095, 0.115], star: 0, fog: [0.27, 0.31, 0.335], fogSun: [0.36, 0.39, 0.4], night: 0, den: 0.0007 },
  sky: { sun: [0.55, 0.22, -0.8], col: [3, 1.9, 1.1], amb: [0.36, 0.38, 0.56], gnd: [0.5, 0.42, 0.45], zen: [0.09, 0.15, 0.42], mid: [0.32, 0.38, 0.66], hor: [0.95, 0.72, 0.6], glow: [1.6, 0.9, 0.45], cloud: 0.15, ccol: [1.2, 0.85, 0.7], cdark: [0.45, 0.4, 0.55], star: 0.25, fog: [0.74, 0.62, 0.68], fogSun: [1.2, 0.8, 0.52], night: 0, den: 0.00016 },
};
function devSky(k: string) {
  const s = SKY[k]!, v = (a: V3) => new THREE.Vector3(...a), sun = v(s.sun).normalize();
  if (P.has('az')) { const h = Math.hypot(sun.x, sun.z), a = num('az', 0); sun.set(-Math.sin(a) * h, sun.y, -Math.cos(a) * h); }
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { s: { value: sun }, zen: { value: v(s.zen) }, mid: { value: v(s.mid) }, hor: { value: v(s.hor) }, glow: { value: v(s.glow) }, cc: { value: v(s.ccol) }, cd: { value: v(s.cdark) }, k: { value: new THREE.Vector4(s.cloud, s.star, s.night, k === 'storm' ? 1 : 0) }, disc: { value: 1 } },
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 d; uniform vec3 s, zen, mid, hor, glow, cc, cd; uniform vec4 k; uniform float disc;
      float h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
      float fb(vec2 p){ float a = 0.0, w = 0.5; for (int i = 0; i < 6; i++) { a += w * vn(p); p = mat2(1.6,1.2,-1.2,1.6) * p; w *= 0.5; } return a; }
      void main(){ vec3 r = normalize(d); float h = max(r.y, 0.0), c = max(dot(r, s), 0.0); vec3 col = mix(hor, mid, smoothstep(0.0, 0.28, h)); col = mix(col, zen, smoothstep(0.15, 0.9, h)); col = mix(col, hor, exp(-h * 14.0) * 0.6);
        col += glow * (pow(c, 7.0) * 0.28 + pow(c, 60.0) * 0.5) * (1.0 - 0.7 * k.w);
        if (k.y > 0.0) { vec3 a = abs(r); vec2 u = a.y > max(a.x,a.z) ? r.xz/a.y : a.x > a.z ? r.yz/a.x+5.0 : r.xy/a.z+11.0; u *= 90.0; vec2 q = floor(u); float n = h2(q); vec2 o = fract(u)-0.5-(vec2(h2(q+7.1),h2(q+3.7))-0.5)*0.7; col += k.y * step(0.86, n) * (n-0.85) * 14.0 * exp(-dot(o,o)*160.0) * mix(vec3(0.7,0.82,1.0), vec3(1.0,0.85,0.7), h2(q+9.0)) * smoothstep(0.0, 0.15, h);
          float mw = exp(-pow(dot(r, normalize(vec3(0.75,0.35,0.55))) * 3.4, 2.0)); col += k.y * mw * vec3(0.05,0.062,0.11) * (0.35 + 1.3 * pow(fb(r.xz * 5.0 + r.y * 3.0), 2.0) * 2.0); }
        if (r.y > 0.0) { vec2 p = r.xz / (r.y + 0.12) * 1.15; float n = fb(p + 3.1), n2 = fb(p * 1.0 + s.xz * 0.16 + 3.1), t = mix(0.68, 0.18, k.x), a = smoothstep(t, t + 0.22, n) * smoothstep(0.0, 0.1, h); float lit = clamp(0.5 + (n - n2) * 4.0, 0.0, 1.0); col = mix(col, mix(cd, cc + glow * pow(c, 6.0) * 0.6, lit) * mix(1.0, 0.75 + 0.5 * n, k.w), a * (0.9 - 0.25 * k.z)); }
        col += disc * glow * smoothstep(0.99985, 0.99992, c) * (k.z > 0.5 ? 60.0 : 45.0) * (1.0 - k.w);
        if (r.y < 0.0) col = mix(hor, mid * 0.4, smoothstep(0.0, 0.3, -r.y)); gl_FragColor = vec4(col, 1.0); }` });
  const g = new THREE.SphereGeometry(9000, 48, 24), o = new THREE.Mesh(g, m); o.frustumCulled = false; engine.scene.add(o); engine.addPre(-10, () => { o.position.copy(cam.position); });
  const s2 = new THREE.Scene(); s2.add(new THREE.Mesh(g, m)); const pm = new THREE.PMREMGenerator(engine.renderer); m.uniforms.disc!.value = 0; engine.scene.environment = pm.fromScene(s2, 0, 1, 20000).texture; m.uniforms.disc!.value = 1;
  U.uSunDir.value.copy(sun); U.uSunCol.value.set(...s.col); U.uSkyAmb.value.set(...s.amb); U.uGndAmb.value.set(...s.gnd); U.uFogCol.value.set(...s.fog); U.uFogSun.value.set(...s.fogSun); U.uFogDen.value = s.den; U.uNight.value = s.night;
}
if (P.get('sky') === 'real') { // 正式天空：只在要看合成效果时动态载入，本页不依赖它
  const { createSky } = await import('../src/render/sky/index'), { sunMoon, weatherLook } = await import('../src/world/env'), sky = createSky(engine), sm = sunMoon(region.id, env.time, num('day', 3)), wl = weatherLook(P.has('wx') ? env.weather : region.id === 'voltage' ? 'storm' : region.id === 'aurora' ? 'aurora' : 'clear', region);
  env.sunDir = sm.sun; env.moonDir = sm.moon; Object.assign(env, { cloud: wl.cloud, rain: wl.rain, snow: wl.snow, fog: wl.fog, ash: wl.ash, aurora: wl.aurora, lightning: wl.lightning }); for (const k of ['cloud', 'rain', 'fog', 'lightning'] as const) if (P.has(k)) env[k] = num(k, 0);
  sky.setLook(region.sky); b.onFrame((f) => sky.update(env, f));
} else devSky(tod);
if (P.has('storm') || region.id === 'voltage') { env.wind = num('wind', region.sea.wind + 8); env.lightning = P.get('sky') === 'real' ? num('lightning', 0) : 1; env.cloud = 1; env.rain = num('rain', 0.5); } else env.rain = num('rain', env.rain);
const ocean = createOcean(engine); ocean.setLook({ ...region.sea, wind: region.sea.wind }, region.seabed.depth);

// ── 替身沙岛 ──
const rng = new Rng(9), SZ = 520, IX = num('ix', 0), IZ = num('iz', -70), bedD = Math.min(region.seabed.depth, 26);
const vnoise = (x: number, z: number, s: number) => { const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return lerp(lerp(hash2(i, j, s), hash2(i + 1, j, s), u), lerp(hash2(i, j + 1, s), hash2(i + 1, j + 1, s), u), v); };
const fbm = (x: number, z: number, s: number, o = 4) => { let a = 0, w = 0.5; for (let i = 0; i < o; i++) { a += w * vnoise(x, z, s + i); x *= 2.03; z *= 2.03; w *= 0.5; } return a; };
function landH(x: number, z: number): number {
  const dx = x - IX, dz = z - IZ, a = Math.atan2(dz, dx), R = 62 + 13 * Math.sin(a * 2 + 0.6) + 8 * Math.sin(a * 3 + 2.1) + 16 * (fbm(dx * 0.02 + 9, dz * 0.02, 3) - 0.47), d = R - Math.hypot(dx, dz); // 正为陆
  let h = d > 0 ? 0.095 * d + 0.0008 * d * d : d > -26 ? 0.095 * d - 0.0014 * d * d : -3.42 - 0.26 * (-d - 26); h = Math.max(h, -bedD + 3 * (fbm(x * 0.03, z * 0.03, 8) - 0.5));
  const hill = Math.exp(-(((dx + 14) / 27) ** 2) - ((dz + 14) / 21) ** 2) * 24 * smooth(4, 26, d); h += hill * (0.75 + 0.5 * fbm(dx * 0.05, dz * 0.05, 5));
  if (d < 6) { const p = Math.max(0, fbm(x * 0.055 + 4, z * 0.055, 21) - 0.5) * smooth(-3, -12, -Math.abs(d) - 3 + (d < 0 ? 0 : 9)); h += Math.min(p * 26 * smooth(-60, -14, d), Math.max(0, -h - 0.9)); }
  return h + (d < 0 ? 0.22 * (fbm(x * 0.21, z * 0.21, 33) - 0.47) * smooth(0, 6, -d) : 0);
}
if (P.has('island')) {
  const n = 512, d = new Float32Array(n * n * 2), x0 = IX - SZ / 2, z0 = IZ - SZ / 2, c = SZ / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) d[(j * n + i) * 2] = landH(x0 + (i + 0.5) * c, z0 + (j + 0.5) * c);
  const D = [new Float32Array(n * n), new Float32Array(n * n)]; D.forEach((q, s) => { for (let i = 0; i < n * n; i++) q[i] = (d[i * 2]! < 0) === (s === 0) ? 1e4 : 0; const S = Math.SQRT2; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x; if (x) q[i] = Math.min(q[i]!, q[i - 1]! + 1); if (y) { q[i] = Math.min(q[i]!, q[i - n]! + 1); if (x) q[i] = Math.min(q[i]!, q[i - n - 1]! + S); if (x < n - 1) q[i] = Math.min(q[i]!, q[i - n + 1]! + S); } } for (let y = n - 1; y >= 0; y--) for (let x = n - 1; x >= 0; x--) { const i = y * n + x; if (x < n - 1) q[i] = Math.min(q[i]!, q[i + 1]! + 1); if (y < n - 1) { q[i] = Math.min(q[i]!, q[i + n]! + 1); if (x) q[i] = Math.min(q[i]!, q[i + n - 1]! + S); if (x < n - 1) q[i] = Math.min(q[i]!, q[i + n + 1]! + S); } } });
  const hf = new Uint16Array(n * n * 2); for (let i = 0; i < n * n; i++) { hf[i * 2] = THREE.DataUtils.toHalfFloat(d[i * 2]!); hf[i * 2 + 1] = THREE.DataUtils.toHalfFloat((D[0]![i]! - D[1]![i]!) * c); }
  const tex = new THREE.DataTexture(hf, n, n, THREE.RGFormat, THREE.HalfFloatType); tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true; ocean.setShore(tex, { x: x0, z: z0, size: SZ }, landH);
  const g = new THREE.PlaneGeometry(SZ, SZ, 360, 360).rotateX(-Math.PI / 2); g.translate(IX, 0, IZ); const p = g.attributes.position!, col = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) p.setY(i, landH(p.getX(i), p.getZ(i))); g.computeVertexNormals();
  const nr = g.attributes.normal!, dark = region.id === 'ember'; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), gr = smooth(1.7, 3.4, y + fbm(x * 0.1, z * 0.1, 2) * 1.5) * smooth(0.6, 0.85, nr.getY(i)), rk = 1 - smooth(0.62, 0.86, nr.getY(i)), k = 0.85 + 0.3 * fbm(x * 0.3, z * 0.3, 4), coral = smooth(-1, -2.4, y) * 0 + (y < -1.2 ? clamp((fbm(x * 0.055 + 4, z * 0.055, 21) - 0.5) * 7) * 0.85 : 0);
    let c3 = dark ? [0.05, 0.047, 0.05] : [0.5, 0.42, 0.3]; c3 = c3.map((v, q) => lerp(v * k, [0.055, 0.085, 0.03][q]! * k, gr)); c3 = c3.map((v, q) => lerp(v, [0.2, 0.17, 0.14][q]! * k, rk)); c3 = c3.map((v, q) => lerp(v, [0.11, 0.1, 0.07][q]! * k * (0.7 + fbm(x * 0.9, z * 0.9, 6)), coral)); col.set(c3, i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); const land = new THREE.Mesh(g, patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), { wet: true, caustics: true })); land.receiveShadow = true; engine.scene.add(land);
  const rg = new THREE.IcosahedronGeometry(1, 3), rp = rg.attributes.position!; for (let i = 0; i < rp.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(rp, i), k = 0.72 + 0.55 * fbm(v.x * 1.7 + 5, v.y * 1.7 + v.z * 1.3 + 9, 12); rp.setXYZ(i, v.x * k, v.y * k * 0.8, v.z * k); } rg.computeVertexNormals();
  const rocks = new THREE.InstancedMesh(rg, patchMaterial(new THREE.MeshStandardMaterial({ color: new THREE.Color(0.17, 0.15, 0.13), roughness: 0.9, flatShading: true }), { wet: true, caustics: true }), 46), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(); let k = 0;
  while (k < 46) { const a = k < 34 ? rng.range(0.7, 1.35) : rng.range(0, 6.28), rr = rng.range(56, 84), x = IX + Math.cos(a) * rr, z = IZ + Math.sin(a) * rr, h = landH(x, z); if (h > 0.8 || h < -4) continue; const s = rng.range(0.5, 2.9); M.compose(new THREE.Vector3(x, h + s * 0.25, z), Q.setFromEuler(E.set(rng.range(-0.4, 0.4), rng.range(0, 6), rng.range(-0.4, 0.4))), new THREE.Vector3(s * rng.range(0.8, 1.4), s * rng.range(0.7, 1.3), s)); rocks.setMatrixAt(k++, M); } rocks.castShadow = rocks.receiveShadow = true; engine.scene.add(rocks);
  const tg = new THREE.IcosahedronGeometry(1, 2), tp = tg.attributes.position!; for (let i = 0; i < tp.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(tp, i), q = 0.7 + 0.6 * fbm(v.x * 3 + 5, v.y * 3 + v.z * 2.3 + 9, 14); tp.setXYZ(i, v.x * q, v.y * q * 0.85, v.z * q); } tg.computeVertexNormals();
  const trees = new THREE.InstancedMesh(tg, patchMaterial(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true })), 420); let t = 0; while (t < 420) { const x = IX + rng.range(-70, 70), z = IZ + rng.range(-70, 70), h = landH(x, z); if (h < 2.6) continue; const s = rng.range(1, 3.1); M.compose(new THREE.Vector3(x, h + s * 0.4, z), Q.setFromEuler(E.set(0, rng.range(0, 6), 0)), new THREE.Vector3(s, s * rng.range(0.7, 1.2), s)); trees.setMatrixAt(t, M); const u = rng.range(0.6, 1.25); trees.setColorAt(t++, new THREE.Color(0.045 * u, 0.09 * u, 0.03 * u)); } trees.castShadow = trees.receiveShadow = true; engine.scene.add(trees);
  engine.setShadowFocus(IX, 0, IZ, 95);
}

// ── 替身小船：给尺度，也用来验证航迹 ──
const boat = new THREE.Group(); let bv = num('bv', 7);
if (P.has('boat')) {
  const sh = new THREE.Shape(); sh.moveTo(0, -3.4); sh.quadraticCurveTo(1.15, -1.2, 1, 1.4); sh.lineTo(0.75, 2.9); sh.lineTo(-0.75, 2.9); sh.lineTo(-1, 1.4); sh.quadraticCurveTo(-1.15, -1.2, 0, -3.4); const hg = new THREE.ExtrudeGeometry(sh, { depth: 0.95, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.1, bevelSegments: 2, curveSegments: 14 }).rotateX(Math.PI / 2); hg.translate(0, 0.62, 0); hg.scale(1, 1, 1);
  const mt = (c: THREE.ColorRepresentation, r = 0.7) => patchMaterial(new THREE.MeshStandardMaterial({ color: c, roughness: r, side: THREE.DoubleSide })), hull = new THREE.Mesh(hg, mt(new THREE.Color(0.17, 0.075, 0.04))), deck = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.05, 4), mt(new THREE.Color(0.26, 0.17, 0.09))), can = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 2.2, 20, 1, true, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2 * 0), mt(new THREE.Color(0.3, 0.24, 0.14))), man = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.75, 4, 10), mt(new THREE.Color(0.08, 0.1, 0.14))), hat = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.26, 18), mt(new THREE.Color(0.34, 0.27, 0.15)));
  deck.position.y = 0.66; can.rotation.z = Math.PI / 2; can.position.set(0, 0.7, 0.7); man.position.set(0, 1.3, -1.5); hat.position.set(0, 1.98, -1.5); boat.add(hull, deck, can, man, hat); boat.traverse((o) => { o.castShadow = o.receiveShadow = true; }); boat.scale.setScalar(num('bs', 1)); engine.scene.add(boat);
}
const bx = num('bx', 0), bz = num('bz', 0), byaw = num('byaw', 0.5), ws = { h: 0, nx: 0, ny: 1, nz: 0 }, up = new THREE.Vector3(), qq = new THREE.Quaternion(), qy = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), t0 = engine.time, tEnd = num('run', 0.12);
if (P.has('split')) ocean.split.on = 1;
const FE: Record<string, () => void> = { bulge: () => ocean.features.push({ kind: 'bulge', x: num('fx', 0), z: num('fz', 0), r: num('fr', 34), h: num('fh', 9) }), whirlpool: () => ocean.features.push({ kind: 'whirlpool', x: num('fx', 0), z: num('fz', 0), r: num('fr', 46), h: num('fh', 17) }), ring: () => ocean.features.push({ kind: 'ring', x: num('fx', 0), z: num('fz', 0), r: num('fr', 40), h: num('fh', 3), b: num('fb', 0.75) }), trench: () => ocean.features.push({ kind: 'trench', x: num('fx', 0), z: num('fz', 0), r: num('fr', 16), h: num('fh', 9), a: 0.5, b: 90 }), calm: () => ocean.features.push({ kind: 'calm', x: 0, z: 0, r: 40, h: 0.95 }) };
for (const k of (P.get('feat') ?? '').split(',')) FE[k]?.();
if (P.has('ice')) for (let i = 0; i < 9; i++) { const a = i * 2.4, r = Math.sqrt(i) * 6; ocean.ice(Math.cos(a) * r, Math.sin(a) * r, 9, 1); }

// 机位：跟着局部海面，浪大时不会钻水
const VIEWS: Record<string, [V3, V3, number?]> = {
  shoreHigh: [[34, 30, 62], [-4, 0, -26]], shoreLow: [[44, 1.9, 14], [-12, 3.2, -34]], shoreTop: [[20, 46, 6], [16, 0, -12]], open: [[0, 5, 24], [0, 1.5, -20]], low: [[0, 1.5, 12], [0, 1.6, -30]], high: [[0, 60, 110], [0, 0, -60]], far: [[0, 14, 60], [0, 6, -200]],
  split: [[34, 0.1, 12], [4, 0.05, -26], 62], under: [[36, -2.6, 14], [2, -1.2, -28], 66], up: [[20, -7, 0], [8, 3, -12], 78], giant: [[0, 16, 78], [0, 3, 0], 46], pit: [[0, 20, 58], [0, -5, 0], 52], wake: [[9, 9, 22], [-4, 0, -8]],
};
const V = VIEWS[view]; if (V) { cam.position.set(...V[0]); cam.lookAt(new THREE.Vector3(...V[1])); if (V[2]) cam.fov = V[2]; } if (P.has('fov')) cam.fov = num('fov', 50); if (P.has('cx') && V) { cam.position.set(num('cx', V[0][0]), num('cy', V[0][1]), num('cz', V[0][2])); cam.lookAt(num('lx', V[1][0]), num('ly', V[1][1]), num('lz', V[1][2])); }
if (P.has('under') && !V) { cam.position.set(0, -3, 20); cam.lookAt(0, -2, 0); } cam.updateProjectionMatrix();
const cy0 = cam.position.y, follow = P.get('follow') !== '0' && (cy0 < 12 || P.has('split'));
const step = (f: Parameters<Parameters<typeof b.onFrame>[0]>[0]) => {
  if (P.has('cym')) { const cs = (P.get('style') ?? 'flow') as 'flow', cx = num('fx', 0), cz = num('fz', 0), k = f.t - t0 - num('warm', P.has('boat') ? 5 : 1.5); if (P.get('cym') !== 'bloom') ocean.cym!(cx, cz, { note: num('note', 60), k: num('k', 1), style: cs }); if (!fired && k > -num('at', 0.8)) { fired = true; if (P.get('cym') === 'bloom') ocean.cym!(cx, cz, { bloom: 1, style: cs }); if (P.get('cym') === 'ring') ocean.cym!(cx, cz, { ring: 1, style: cs }); } }
  ocean.update(env, f); if (follow) cam.position.y = cy0 + ocean.heightAt(cam.position.x, cam.position.z);
  if (P.has('boat')) { const k = f.t - tb, x = bx - Math.sin(byaw) * bv * k, z = bz - Math.cos(byaw) * bv * k, s = ocean.sample(x, z, ws); boat.position.set(x, s.h - 0.12, z); up.set(s.nx, s.ny * 1.4, s.nz).normalize(); boat.quaternion.copy(qq.setFromUnitVectors(Y, up)).multiply(qy.setFromAxisAngle(Y, byaw));
    if (bv > 0.3) { const S = num('bs', 1), fx = -Math.sin(byaw), fz = -Math.cos(byaw), v = bv / 7; ocean.disturb(x + fx * 2.6 * S, z + fz * 2.6 * S, 0.9 * S, 0.17 * v); ocean.disturb(x - fx * 1.5 * S, z - fz * 1.5 * S, 1 * S, -0.09 * v); ocean.foam(x - fx * 3 * S, z - fz * 3 * S, 1.1 * S, 0.24 * v); for (const e of [-1, 1]) ocean.foam(x + fx * 1.6 * S + fz * e * 1 * S, z + fz * 1.6 * S - fx * e * 1 * S, 0.7 * S, 0.12 * v); } }
};
let tb = t0, fired = false; b.onFrame(step); void setLayer; void LAYER; void clamp;
// 先跑一段时间让白沫与航迹积累（warm 秒，30 帧/秒）
const warm = num('warm', P.has('boat') ? 5 : 1.5); tb = t0 + warm + tEnd; const w = globalThis as unknown as Record<string, unknown>;
const sz = [engine.camera.aspect, innerWidth, innerHeight] as const; engine.resize(64, 36); for (let i = 0; i < warm * 30; i++) engine.render(1 / 30); engine.resize(sz[1], sz[2]);
w.__ocean = ocean; w.__probe = () => ocean.probe(num('px', 0), num('pz', 0), num('ps', 300));
w.__caust = () => { const c = ocean.parts().caust!, n = c.width, b = new Uint16Array(n * n * 4); engine.renderer.readRenderTargetPixels(c, 0, 0, n, n, b); const v = Array.from({ length: n * n }, (_, i) => THREE.DataUtils.fromHalfFloat(b[i * 4]!)); let m = 0, k = 0; for (let i = 0; i < v.length; i++) { m += v[i]!; k += Math.min(v[i]!, v[(i * 7919 + 13) % v.length]!); } return { mean: m / v.length, min2: k / v.length, max: Math.max(...v.slice(0, 60000)) }; };
if (P.has('test')) { const e = ocean.probe(num('px', 0), num('pz', 0), num('ps', 300)), lim = region.id === 'voltage' ? 0.3 : 0.05; (e.rms <= lim ? () => 0 : console.error)(`海面高度误差 ${e.rms.toFixed(3)} 超过 ${lim}`); }
b.ready();
