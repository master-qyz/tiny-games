// 星罗的画面：镜子一样的海，倒影里的星有一半是它背上的。唱亮的星钉住不动、连成图；翅膀带着星空立起来；最后银河在它脊背上淌。
// 水里的部分画成贴水的发光薄片（倒影本来就在水面上），出水的翅膀才是真的网格。
import * as THREE from 'three';
import { clamp } from '../../core/math';
import { STARS, NORTH, XL } from '../../sim/giants/xingluo';
import { bodyPoint } from '../../sim/giants/kit';
import type { FightState } from '../../sim/fight/api';
import type { GiantView, ViewDeps } from '../api';
import type { FrameInfo } from '../engine';
import { Cam, Falls, Follow, Halos, Mold, Puffs, Swells, hide, overBoat, pose, rng, v3, type V3 } from './kit';
import { LAYER, setLayer } from '../shared';
import { COMMON, Edge, GLSL_BULGE, Lines, Sparks, camRoll, fxMesh, kill, uni, type Spark } from './kit-b';
import { GLSL_SEAH, SEAH_UNI, tileTex } from './kit';

/** 魟的轮廓：给定沿身体的 z，返回半展。头在 -820，尾根 +640 */
const halfSpan = (z: number) => { const t = z < 40 ? (z + 820) / 860 : (640 - z) / 600; return t <= 0 ? 0 : z < 40 ? 130 * Math.sqrt(Math.min(1, t / 0.07)) + (XL.half - 130) * Math.pow(t, 1.4) : (XL.half - 40) * Math.pow(t, 1.9) + 40; };
const ROOT = 380, PALE: V3[] = [[0.75, 0.88, 1.15], [1, 0.95, 0.85], [0.6, 0.8, 1.2], [1.1, 0.85, 0.65]];

/** 掀出水面的翅膀：根在 x=0，往 -x 伸，越到梢越往上卷 */
function wing(side: 1 | -1) {
  const S = 780, N = 44, th = (u: number) => 0.1 + 1.05 * u * u, X: number[] = [0], Y: number[] = [0]; for (let i = 1; i <= N; i++) { const a = th((i - 0.5) / N); X.push(X[i - 1]! + (Math.cos(a) * S) / N); Y.push(Y[i - 1]! + (Math.sin(a) * S) / N); }
  const at = (u: number, c: number, o: THREE.Vector3, up = 0) => { const i = Math.min(N - 1, Math.floor(u * N)), f = u * N - i, x = X[i]! + (X[i + 1]! - X[i]!) * f, y = Y[i]! + (Y[i + 1]! - Y[i]!) * f, a = th(u), z0 = -430 + 330 * u - 60 * Math.sin(u * 3), z1 = 520 - 560 * Math.pow(u, 0.8) + 50 * Math.sin(u * 5), h = up + 14 * Math.sin(c * 9 + u * 7) * (1 - u) + 22 * Math.sin(u * 11 + c * 3) * u; return o.set(side * -(x - Math.sin(a) * h), y + Math.cos(a) * h, z0 + (z1 - z0) * c); };
  const m = new Mold(), dark: V3 = [0.012, 0.02, 0.05], edge: V3 = [0.05, 0.1, 0.2];
  m.grid(46, 44, (u, v, o) => { const c = v < 0.5 ? v * 2 : 2 - v * 2, t = (v < 0.5 ? 1 : -1) * (24 * (1 - u) + 1.5) * Math.sqrt(Math.max(0, c * (1 - c) * 4)); at(u, c, o, t * 0.5); }, (_p, u, v) => { const c = v < 0.5 ? v * 2 : 2 - v * 2, e = Math.pow(Math.abs(c * 2 - 1), 8) + Math.pow(u, 14); return { c: [dark[0] + edge[0] * e, dark[1] + edge[1] * e, dark[2] + edge[2] * e], glow: 0, wet: 0.55 }; }, { wrap: true, flip: side < 0 });
  const r = rng('wing' + side), P: Spark[] = [], q = v3(); for (let i = 0; i < 1100; i++) { const u = Math.pow(r.next(), 0.8), c = r.next(), k = r.next(); at(u, c, q, (r.next() < 0.5 ? 1 : -1) * (12 * (1 - u) + 4)); P.push({ p: [q.x, q.y, q.z], s: 0.4 + 1.3 * k * k * k * k * k, c: PALE[r.int(0, 3)]!, tw: 0.8 }); }
  const F: ConstructorParameters<typeof Falls>[0] = []; for (let i = 0; i < 26; i++) { const u = 0.1 + 0.86 * (i / 25), c = i % 2 ? 0.985 : 0.015; at(u, c, q, 0); F.push({ p: [q.x, q.y, q.z], w: 46 + 26 * r.next(), out: [0, i % 2 ? 1 : -1], k: 0.5 + 0.6 * r.next() }); }
  const g = m.build(), w: number[] = []; for (let i = 0; i <= 46; i++) for (let j = 0; j <= 44; j++) { const v = j / 44; w.push(i / 46, v < 0.5 ? v * 2 : 2 - v * 2); } g.setAttribute('aW', new THREE.Float32BufferAttribute(w, 2)); return { g, P, F };
}

/** 贴着水面的那片背：星云、脊上的银河、边缘的一线荧光。它压暗真倒影，好让人分得出哪半边是活的 */
function ghost() {
  const U0 = { uBul: { value: new THREE.Vector4() }, uGal: { value: 0 }, uAmt: { value: 0 }, uSing: { value: 0 }, uRise: { value: 0 }, uWing: { value: new THREE.Vector2() } }, g = new THREE.PlaneGeometry(2 * XL.half + 120, 2500, 96, 110).rotateX(-Math.PI / 2).translate(0, 0, 250);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: uni({ ...U0, uTile: { value: tileTex() }, ...SEAH_UNI }),
    vertexShader: `varying vec3 vWp; varying vec2 vP; ${GLSL_SEAH} ${GLSL_BULGE} void main() { vP = position.xz; vec4 w = modelMatrix * vec4(position, 1.0); w.y = seaH(w.xz) + bulge(w.xz) + 0.35 + min(6.0, length(w.xyz - cameraPosition) * 0.002); vWp = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `${COMMON} uniform sampler2D uTile; uniform float uGal, uAmt, uSing, uRise; uniform vec2 uWing, uRes; varying vec3 vWp; varying vec2 vP; const float HF = ${XL.half.toFixed(1)};
      float body(vec2 p) { float z = p.y, x = abs(p.x), t = z < 40.0 ? (z + 820.0) / 860.0 : (640.0 - z) / 600.0; float s = t <= 0.0 ? -160.0 * (0.2 - t) : z < 40.0 ? 130.0 * sqrt(min(1.0, t / 0.07)) + (HF - 130.0) * pow(t, 1.4) : (HF - 40.0) * pow(t, 1.9) + 40.0; float e = (s - x) * 0.75;
        e = max(e, z > 560.0 ? min(26.0 * (1.0 - (z - 600.0) / 900.0) + 5.0 - abs(p.x - 60.0 * sin((z - 600.0) * 0.004)), 1500.0 - z) : -99.0); vec2 h = vec2((x - 104.0 + (z + 820.0) * 0.12) / 24.0, (z + 860.0) / 92.0); return max(e, (1.0 - length(h)) * 24.0); }
      vec2 rot(vec2 p, float a) { float c = cos(a), n = sin(a); return vec2(c * p.x - n * p.y, n * p.x + c * p.y); }
      void main() { vec3 v = vWp - uCam; float l = length(v); vec2 q = vP + 60.0 * (texture2D(uTile, vP * 0.00037).rg - 0.5) * 6.0; float n0 = texture2D(uTile, rot(q, 0.4) * 0.00083 + uTime * 0.0004).r, n1 = texture2D(uTile, rot(q, 1.3) * 0.0027 - uTime * 0.0008).r, n2 = texture2D(uTile, rot(q, 2.2) * 0.0091 + n0 * 0.2).r, n3 = texture2D(uTile, vP * 0.09).r; float e = body(vP) + (n1 - 0.5) * 26.0 + (n3 - 0.5) * 5.0;
        float up = smoothstep(-15.0, 45.0, abs(vP.x) - ${ROOT.toFixed(1)}) * (vP.x < 0.0 ? uWing.x : uWing.y), in_ = smoothstep(0.0, 60.0, e) * (1.0 - up), rim = exp(-abs(e - 4.0) / 9.0) * (0.5 + 0.5 * sin(uTime * 0.6 + vP.y * 0.01 + n1 * 6.0)) * (1.0 - up), pul = 0.6 + 0.4 * sin(uTime * 0.9 - abs(vP.x) * 0.012);
        float bx = vP.x + 90.0 * sin(vP.y * 0.006) + (n0 - 0.5) * 220.0, w = 60.0 + 70.0 * n1, mw = exp(-bx * bx / (w * w * 2.2)); float dust = smoothstep(0.4, 0.7, n2 * 0.55 + n1 * 0.45), river = mw * (0.3 + 1.0 * n2) * mix(1.0, 0.12, dust * exp(-bx * bx / 3600.0));
        vec3 neb = vec3(0.022, 0.05, 0.115) * pow(n0 * 1.35, 5.0) * (0.35 + n1) + vec3(0.085, 0.032, 0.10) * pow(n1 * 1.3, 6.0) * n0 + vec3(0.002, 0.005, 0.013); vec3 gal = mix(vec3(0.26, 0.34, 0.58), vec3(0.9, 0.62, 0.4), exp(-bx * bx / 2200.0)) * river * river * (0.12 + 0.95 * uGal);
        float dst = 0.0; vec2 vd = v.xz / max(length(v.xz), 1e-3); float se = max(abs(v.y) / l, 0.02), px = max(0.0011, 1.5 / uRes.y) * l; for (int i = 0; i < 2; i++) { float s = i == 0 ? 0.13 : 0.33; vec2 g = vP * s, c = floor(g); float h = fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5); vec2 o = (fract(g) - 0.5 - (vec2(fract(h * 17.3), fract(h * 91.7)) - 0.5) * 0.7) / s; float al = dot(o, vd), r2 = (al * al * se * se + dot(o, o) - al * al) / (px * px); dst += step(0.86 - 0.3 * mw, h) * (exp(-r2 * 1.3) + 0.05 * exp(-r2 * 0.08)) * (0.35 + 0.65 * fract(h * 7.7)) * (0.55 + 0.45 * sin(uTime * (1.0 + h * 3.0) + h * 50.0)) * smoothstep(i == 0 ? 700.0 : 260.0, 40.0, l); }
        vec3 c = (neb + gal) * in_ + vec3(0.75, 0.88, 1.1) * dst * in_ * 1.5 + vec3(0.10, 0.4, 0.7) * rim * (0.3 + 0.8 * uSing) + vec3(0.03, 0.08, 0.17) * uSing * pul * in_ * n1;
        float far = exp(-l * uFogDen * 1.1), fr = 0.75 + 0.25 * se; gl_FragColor = vec4(c * far * fr, in_ * 0.9) * uAmt; }` });
  return { mesh: fxMesh(g, m, 1), u: U0 };
}

export function xingluoView(d: ViewDeps): GiantView {
  const root = new THREE.Group(), E = d.engine, F = new Follow(), cam = new Cam(d.ocean), sw = new Swells(d.ocean), roll = camRoll(E), ed = new Edge(), r = rng('back'), low = E.q.level === 'low'; root.name = 'xingluo'; E.scene.add(root);
  const G = ghost(); root.add(G.mesh); const back: Spark[] = []; for (let i = 0; i < (low ? 500 : 1100); i++) { const z = r.range(-760, 560), x = (r.next() * 2 - 1) * halfSpan(z) * 0.98, k = r.next(); back.push({ p: [x, 0, z], s: 0.65 + 1.5 * k * k * k * k * k, c: PALE[r.int(0, 3)]!, tw: 0.92 }); } for (let i = 0; i < (low ? 160 : 420); i++) { const z = r.range(-700, 540), x = -90 * Math.sin(z * 0.006) + r.gauss() * 55; back.push({ p: [x, 0, z], s: 0.55 + 0.6 * r.next(), c: PALE[r.int(0, 3)]!, tw: 0.7 }); }
  const S = new Sparks(back, { sea: true }); root.add(S.mesh);
  const skin = hide({ size: [420, 90, 11], bump: [0.35, 0.12, 0.05], rough: 0.5, haze: 0.00005, side: THREE.DoubleSide, vertPars: 'attribute vec2 aW; varying vec2 vW;', vert: 'vW = aW;', fragPars: 'varying vec2 vW;', // 膜翼：一根根软骨从根放射到梢，边上一线荧光
    emissive: '{ float ed_ = min(vW.y, 1.0 - vW.y), rb_ = abs(fract(vW.y * 15.0 + 0.25 * sin(vW.x * 5.0)) - 0.5) * 2.0, wv_ = 0.5 + 0.5 * sin(uTime * 1.1 - vW.x * 9.0); vec3 k_ = vec3(0.10, 0.36, 0.75); totalEmissiveRadiance += k_ * (exp(-ed_ * 46.0) * 0.55 + exp(-(1.0 - vW.x) * 26.0) * 0.4 + smoothstep(0.9, 1.0, rb_) * 0.07 * smoothstep(0.02, 0.25, ed_) + 0.035 * gH * vW.x) * (0.55 + 0.75 * uGl * wv_) + vec3(0.09, 0.05, 0.16) * pow(gH, 3.0) * 0.5; }' }), W = ([1, -1] as const).map((s) => { const q = wing(s), g = new THREE.Group(), mesh = setLayer(new THREE.Mesh(q.g, skin.mat), LAYER.WORLD), sp = new Sparks(q.P), fa = new Falls(q.F); g.position.set(-s * ROOT, -8, 0); g.add(mesh, sp.mesh, fa.mesh); root.add(g); return { g, sp, fa, s }; });
  const mist = new Puffs(Array.from({ length: low ? 10 : 22 }, (_, i) => ({ p: [(i % 2 ? 1 : -1) * (ROOT + 20 + 60 * r.next()), 0, -420 + 42 * i] as V3, s: 70 + 60 * r.next(), up: 26, life: 9, grow: 1.1 })), { sea: true, soft: 0.42, per: 1 }); root.add(mist.mesh);
  const nodes = STARS.flatMap((f, i) => f.at.map((p, j) => ({ f: i, j, p, k: 0 }))), H = new Halos(nodes.length + 1, { star: 1 }), segs = STARS.flatMap((f, i) => f.line.map((l) => ({ f: i, a: l[0], b: l[1], k: 0 }))), L = new Lines(segs.length, { px: 1.1, min: 0.1 }), rays = new Lines(4, { px: 5, min: 0.8 }); E.scene.add(H.mesh, L.mesh, rays.mesh);
  const at = (p: readonly [number, number], o: THREE.Vector3, gd: Record<string, number>) => { bodyPoint(gd, p[0], 0, p[1], o); o.y = d.ocean.heightAt(o.x, o.z) + 0.5; return o; }, a = v3(), b = v3(), hot = v3(), fly: { p: THREE.Vector3; t: number }[] = []; let night = 0;
  const view: GiantView = {
    update(f: FrameInfo, s: FightState) {
      const g = s.giant!, gd = g.d, dt = f.dt, ph = g.phase, sea = d.ocean.heightAt(s.boat.x, s.boat.z), rel = gd.release ?? 0; pose(root, { ...gd, by: 0, broll: 0, bpitch: 0 }); night = F.to('n', 1, 0.6, dt);
      const m = s.move, sing = F.to('sing', m && (m.tech === 'tune' || m.tech === 'rhythm') && m.phase !== 'end' ? 0.5 + 0.5 * (m.progress ?? 0) : 0, 3, dt), wg = F.to('wing', gd.wing ?? 0, 1.4, dt), rise = F.to('rise', gd.rise ?? 0, 1, dt), gal = F.to('gal', gd.gal ?? 0, 1, dt), flap = gd.flap ?? 0;
      // 水往上拱：二段在翅根，三段整个背托着船起来
      const bul = S.u.bul.value; if (rise > 0.01) bul.set(s.boat.x, s.boat.z, 520, 26 * rise); else { bodyPoint(gd, -ROOT - 60, 0, 30, a); bul.set(a.x, a.z, 260, 9 * wg); } (G.u.uBul.value as THREE.Vector4).copy(bul); sw.begin(); sw.add('bulge', bul.x, bul.y, bul.z, bul.w); if (wg > 0.02 && rise < 0.5) { if (flap > 0) sw.add('ring', a.x, a.z, 420, 5 * Math.min(1, flap), 60, clamp(1.1 - flap * 0.6)); } sw.end();
      G.u.uAmt.value = night * (1 - 0.6 * clamp(rel - 1)); G.u.uGal.value = gal; G.u.uSing.value = sing; G.u.uRise.value = rise; (G.u.uWing.value as THREE.Vector2).set(clamp(wg * 3), clamp(rise * 1.2) * (0.35 + 0.4 * wg) > 0.02 ? clamp(rise * 3) : 0); S.u.amt.value = night * (0.85 + 0.6 * sing); S.u.lift.value = F.to('lift', rel >= 1 ? 1 : 0, 0.35, dt);
      for (const w of W) { const on = w.s > 0 ? wg : clamp(rise * 1.2) * (0.35 + 0.4 * wg), fl = w.s > 0 ? Math.sin(clamp(1.6 - flap, 0, 1.6) * 1.96) * (flap > 0 ? 0.5 : 0) : 0, t = -0.62 + 0.86 * on - fl + 0.025 * Math.sin(f.t * 0.4 + w.s); w.g.rotation.z = -w.s * t; w.g.position.y = -60 + 52 * clamp(on * 3); w.g.visible = on > 0.02; const pour = F.to('pour' + w.s, w.g.visible ? clamp(0.35 + (gd.busy! > 0 ? 0.8 : 0) + fl) : 0, 0.5, dt); w.fa.amt.value = pour; w.sp.u.amt.value = 1.1 + sing; w.sp.u.lift.value = S.u.lift.value; }
      skin.u.glow.value = 0.5 + 0.9 * sing; skin.u.pour.value = F.get('pour1') * 0.7; skin.u.wet.value = 1; skin.u.fade.value = 0.55 * clamp(rel - 1); mist.amt.value = Math.max(wg, rise) * (0.5 + 0.5 * F.get('pour1'));
      // 星：唱亮的钉住，正在唱的跟着弦颤
      const cur = nodes.find((n) => n.f === ph - 1 && n.j === Object.values(g.parts).findIndex((p) => p.on)); for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i]!, fig = STARS[n.f]!, lit = gd['lit' + (n.f + 1)] ?? 0, full = lit >= fig.hot || ph > n.f + 1, on = n.j < lit || full, now = n === cur && rel <= 0, was = n.k; n.k = F.to('k' + i, on ? 1 : now ? 0.18 + 0.5 * sing : ph === n.f + 1 ? 0.22 : 0, now ? 6 : 0.9, dt); at(n.p, a, gd); if (now) { hot.copy(a); hot.x = s.fish.x; hot.z = s.fish.z; a.lerp(hot, 0.85); }
        if (on && was < 0.5 && n.k >= 0.5 && dt > 0) fly.push({ p: a.clone(), t: 0 }); const tw = now ? 0.6 + 0.4 * Math.sin(f.t * 5.2) * (1 - sing) : on ? 0.94 + 0.06 * Math.sin(f.t * 0.7 + i) : 0.4 + 0.6 * Math.max(0, Math.sin(f.t * 2.1 + i * 2)), v = n.k * tw * (1 - 0.8 * clamp(rel - 1)), dist = a.distanceTo(f.camera.position), sz = Math.max(4, dist * 0.085) * (0.6 + 0.5 * n.k) * (now ? 1.15 : 1); H.set(i, a.x, a.y + 0.4 + S.u.lift.value * 260, a.z, sz, 1.2 * v, 1.5 * v, 2.1 * v); }
      const no = clamp((gd.north ?? 0) + (ph === 3 ? 0.15 : 0)); at(NORTH, a, gd); H.set(nodes.length, a.x, a.y + 2, a.z, Math.max(10, a.distanceTo(f.camera.position) * 0.09), 1.6 * no, 1.4 * no, 1.0 * no);
      segs.forEach((q, i) => { const lit = gd['lit' + (q.f + 1)] ?? 0, fig = STARS[q.f]!, full = lit >= fig.hot || ph > q.f + 1, on = full || (q.a < lit && q.b < lit); q.k = on ? Math.min(1, q.k + dt * 0.7) : Math.max(0, q.k - dt); if (q.k <= 0) { L.off(i); return; } at(fig.at[q.a]!, a, gd); at(fig.at[q.b]!, b, gd); a.y += 0.3 + S.u.lift.value * 260; b.y += 0.3 + S.u.lift.value * 260; const v = 0.55 * (1 - 0.5 * clamp(rel - 1)); L.set(i, a, b, q.k * q.k * (3 - 2 * q.k), 0.5 * v, 0.72 * v, 1.1 * v); });
      for (let i = 0; i < 4; i++) { const q = fly[i]; if (!q) { rays.off(i); continue; } q.t += dt; const e = clamp(q.t / 1.2), v = 1.4 * (1 - clamp((q.t - 0.8) / 2)); b.copy(q.p); b.y += 60 + 520 * e; rays.set(i, q.p, b, 1, 0.5 * v, 0.7 * v, 1.1 * v, 1); if (q.t > 2.8) fly.splice(i--, 1); if (fly.length > 4) fly.shift(); }
      // 镜头：平时低低地贴着镜面，亮一颗就拔高看一眼全图
      const lit = (gd.lit1 ?? 0) + (gd.lit2 ?? 0) * 10 + (gd.lit3 ?? 0) * 100, v0 = s.viewYaw, high = (h: number, back: number) => (p: THREE.Vector3, l: THREE.Vector3, k: number) => { const yaw = v0 + 0.1; p.set(s.boat.x + Math.sin(yaw) * back, sea + h * (0.75 + 0.4 * k), s.boat.z + Math.cos(yaw) * back); l.set(s.boat.x - Math.sin(v0) * back * 0.75, sea, s.boat.z - Math.cos(v0) * back * 0.75); };
      if (ed.up('ph', ph) || (F.get('intro') === 0 && ph === 1 && g.t < 1)) { F.set('intro', 1); if (ph === 1) cam.play({ f: high(150, 150), dur: 4.4, fov: 50 }); else if (ph === 2) cam.play({ f: (p, l, k) => { p.set(s.boat.x + Math.sin(v0) * 60 - Math.cos(v0) * 26, sea + 5 + 6 * k, s.boat.z + Math.cos(v0) * 60 + Math.sin(v0) * 26); bodyPoint(gd, -ROOT - 200, 0, 0, l); l.y = 60 + 150 * k; }, dur: 7, fov: 62, shake: 0.12 }); else cam.play({ f: (p, l, k) => { const y = v0 + 0.35; p.set(s.boat.x + Math.sin(y) * (90 + 150 * k), sea + 14 + 95 * k, s.boat.z + Math.cos(y) * (90 + 150 * k)); l.set(s.boat.x - Math.sin(v0) * 120, sea + 20, s.boat.z - Math.cos(v0) * 120); }, dur: 9, fov: 60 }); }
      else if (ed.up('lit', lit)) { const n = ph === 1 ? gd.lit1 : ph === 2 ? gd.lit2 : gd.lit3, fin = n === STARS[ph - 1]!.hot; cam.play({ f: high(fin ? 190 : 85, fin ? 170 : 95), dur: fin ? 4.2 : 3, fov: 50 }); }
      if (rel >= 1 && F.get('fin') === 0) { F.set('fin', 1); cam.play({ f: (p, l, k) => { p.set(s.boat.x + Math.sin(v0) * 48, sea + 5, s.boat.z + Math.cos(v0) * 48); l.set(s.boat.x - Math.sin(v0) * 60, sea + 8 + 120 * k, s.boat.z - Math.cos(v0) * 60); }, dur: 30, fov: 62 }); }
      a.set(s.fish.x, sea, s.fish.z); view.cam = cam.update(f, s, (p, l) => { overBoat(s, sea, ph === 2 ? 34 : 38, ph === 1 ? 22 : 13, ph === 2 ? 7 : 5, { x: a.x, y: sea + (ph === 2 ? 14 + 26 * wg : ph === 3 ? 12 : 1), z: a.z }, ph === 1 ? 30 : 60, p, l); return ph === 1 ? 54 : 60; });
      roll.v = F.to('roll', cam.playing ? (ph === 2 ? -0.13 : 0) : (m && m.phase !== 'end' ? 0 : ph === 2 ? -0.045 * wg : 0.02 * Math.sin(f.t * 0.2) * rise), 0.6, dt);
    },
    dispose() { sw.clear(); roll.dispose(); for (const w of W) { w.sp.dispose(); w.fa.dispose(); w.g.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); } skin.mat.dispose(); mist.dispose(); S.dispose(); H.dispose(); L.dispose(); rays.dispose(); kill(G.mesh); root.removeFromParent(); },
  };
  return view;
}
