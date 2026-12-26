// 天空总装：每帧由 EnvState 推出光照写入 U，驱动天穹、云、星、极光、环境贴图、降水、闪电与后期。
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { clamp, damp, lerp, smooth } from '../../core/math';
import type { EnvState, RegionId, SkyLook } from '../../core/types';
import type { SkyApi } from '../api';
import type { Engine, FrameInfo } from '../engine';
import { U, type Quality } from '../shared';
import { VS_QUAD } from '../post/final';
import { createPost, type PostExtra } from '../post';
import { Atmos, FS_SKYLUT, lum, type V3 } from './model';
import { createClouds, type CloudLight, type CloudShape } from './clouds';
import { GAL, bakeNight, starGeometry, starMaterial } from './night';
import { createDome, type Shared } from './dome';
import { createEnvMap } from './env';
import { computeLight, toV, type SkyLight } from './light';
import { createPrecip } from './precip';
import { createBolts } from './bolt';

/** SkyApi 之外的附加能力，按需使用 */
export interface SkyView extends SkyApi, PostExtra {
  /** 立刻把云、天空表、环境贴图算到位（读档、跳时间、切镜头前）；setLook 会自动触发 */
  settle(): void;
  /** 放一颗流星 */
  meteor(): void;
  /** 当前光照快照，供音画同步或调试 */
  readonly light: SkyLight;
  /** 噪声贴图，供其他模块复用（R/G 见 clouds.ts） */
  readonly noise: { n2: THREE.WebGLRenderTarget; n3: THREE.WebGL3DRenderTarget };
}
const D = Math.PI / 180;
/** 星空朝向：lat 为北极星高度，lst 为子夜时头顶赤经（时）。琉璃海另行指定银心方位，让银河竖在正北的水面上 */
const STARS: Partial<Record<RegionId, { lat: number; lst: number; gal?: [az: number, alt: number, tilt: number] }>> = {
  liuli: { lat: 30, lst: 18, gal: [-22, 15, 24] }, shuangmen: { lat: 52, lst: 22 }, beiming: { lat: 36, lst: 17 }, tianhai: { lat: 32, lst: 20 },
};
const horiz = (az: number, alt: number) => new THREE.Vector3(Math.sin(az * D) * Math.cos(alt * D), Math.sin(alt * D), -Math.cos(az * D) * Math.cos(alt * D));
const DEF_LOOK: SkyLook = { turbidity: 2, hazeColor: [0.55, 0.72, 0.86], hazeDensity: 0.00012, cloud: 0.35 };

export function createSky(engine: Engine): SkyView {
  const r = engine.renderer, quad = new FullScreenQuad(), at = new Atmos(); at.set(2, DEF_LOOK.hazeColor);
  const lutRt = new THREE.WebGLRenderTarget(256, 96, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, colorSpace: THREE.LinearSRGBColorSpace });
  const V = () => ({ value: new THREE.Vector3() }), lutU = { tT: { value: at.tT }, tM: { value: at.tM }, uD0: V(), uC0: V(), uD1: V(), uC1: V(), uTint: { value: new THREE.Vector3(1, 1, 1) }, uFloor0: V(), uFloor1: V(), uCold: V(), uMie: { value: 1 }, uSat: { value: 1 }, uSunAz: { value: new THREE.Vector2(1, 0) } };
  const lutMat = new THREE.ShaderMaterial({ uniforms: lutU, vertexShader: VS_QUAD, fragmentShader: FS_SKYLUT, depthTest: false, depthWrite: false, blending: THREE.NoBlending, defines: { STEPS: 20 } });
  const lut = { uSkyLut: { value: lutRt.texture }, uSunAz: lutU.uSunAz };
  const clouds = createClouds(r, quad, lut); clouds.setQuality(engine.q);
  const night = bakeNight(r, quad, engine.q.level === 'low');
  const u = {
    ...lut, ...clouds.out, tW: { value: clouds.noise2 }, tGal: { value: night.galaxy.texture }, tMoon: { value: night.moon.texture }, tAur: { value: null as THREE.Texture | null }, uAurPx: { value: new THREE.Vector2() }, uAur: { value: new THREE.Vector4() },
    uGalRot: { value: new THREE.Matrix3() }, uStarRot: { value: new THREE.Matrix3() }, uMoon: { value: new THREE.Vector4(0, 1, 0, 0) }, uSunD: { value: new THREE.Vector4(0, 1, 0, 0.0115) }, uMoonX: V(), uMoonY: V(), uMoonL: V(), uMoonC: V(), uDisk: V(), uGlow: V(),
    uFlashDir: V(), uFlashCol: { value: new THREE.Vector3(0.62, 0.72, 1.0) }, uMilky: { value: 0 }, uRainFar: { value: 0 }, uMet: { value: new THREE.Vector4() }, uMet2: { value: new THREE.Vector4() }, uStars: { value: 0 }, uPano: { value: 0 },
  };
  const dome = createDome(u as Shared); engine.scene.add(dome.mesh);
  const stars = new THREE.Mesh(starGeometry(), starMaterial(u as Shared)), starGeo = stars.geometry as THREE.InstancedBufferGeometry; stars.frustumCulled = false; stars.renderOrder = -1000; stars.matrixAutoUpdate = false; engine.scene.add(stars);
  const starScene = new THREE.Scene(), starPano = new THREE.Mesh(stars.geometry, stars.material), cam0 = new THREE.PerspectiveCamera(); starPano.frustumCulled = false; starScene.add(starPano);
  const envMap = createEnvMap(r, quad, dome.pano, (k) => { if (u.uStars.value <= 0) return; u.uPano.value = k; const n = starGeo.instanceCount; starGeo.instanceCount = Math.min(n, 900); r.render(starScene, cam0); starGeo.instanceCount = n; u.uPano.value = 0; });
  engine.scene.environment = envMap.texture; U.uSkyPano.value = envMap.pano;
  let aurRt: THREE.WebGLRenderTarget | null = null; const vp = new THREE.Matrix4(), camRot = new THREE.Matrix4();
  const post = createPost(engine), precip = createPrecip(engine), bolts = createBolts(engine);

  let look = DEF_LOOK, env: EnvState | null = null, force = true, light!: SkyLight, n = 0, envT = -9, starSpin = 0, metT = 0, metAt = 12, flash = 0, regionId: RegionId | null = null;
  const lastDir = new THREE.Vector3(), sig = [0, 0, 0, 0, 0], a3 = new THREE.Vector3(), b3 = new THREE.Vector3(), m4 = new THREE.Matrix4(), shape: CloudShape = { cover: 0.35, storm: 0, base: 1150, thick: 1700, density: 1, cirrus: 0.5, over: 0 };
  const cl: CloudLight = { dir: new THREE.Vector3(), low: new THREE.Vector3(), high: new THREE.Vector3(), ambTop: new THREE.Vector3(), ambBot: new THREE.Vector3(), tint: new THREE.Vector3(1, 1, 1), hazeCol: new THREE.Vector3(), haze: 0 };
  const quality = (q: Quality) => {
    clouds.setQuality(q); u.tW.value = clouds.noise2; post.setNoise(clouds.noise3); starGeo.instanceCount = q.level === 'low' ? 2600 : q.level === 'mid' ? 6000 : 9000;
    dome.aur.defines.ASTEPS = q.level === 'low' ? 18 : q.level === 'mid' ? 26 : 40; dome.aur.needsUpdate = true; aurRt?.dispose(); aurRt = null; force = true; precip.setQuality(q);
  };
  quality(engine.q); const offQ = engine.onQuality(quality);

  function orient(id: RegionId, clock: number) {
    const s = STARS[id] ?? { lat: 28, lst: 19 }, G = u.uGalRot.value, S = u.uStarRot.value;
    const h = s.gal ? 0 : ((clock / 24) * 24 + s.lst) * 15 * D + starSpin, lat = s.lat * D;
    m4.makeRotationX(-(Math.PI / 2 - lat)).multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2 - h)); S.setFromMatrix4(m4);
    if (s.gal) { // 先摆银河，再反推星表朝向，星场与银河始终对得上
      const c = horiz(s.gal[0], s.gal[1]), up = a3.set(0, 1, 0).addScaledVector(c, -c.y).normalize(), rt = b3.crossVectors(c, up), t = s.gal[2] * D, along = up.clone().multiplyScalar(Math.cos(t)).addScaledVector(rt, Math.sin(t)), pole = new THREE.Vector3().crossVectors(c, along).negate();
      G.set(c.x, c.y, c.z, pole.x, pole.y, pole.z, along.x, along.y, along.z); S.copy(G).transpose().multiply(GAL);
    } else G.copy(GAL).multiply(S.clone().transpose());
  }
  let adaptT = 1;
  function shade(e: EnvState) {
    const lock = look.lockTime !== undefined, moonAmt = look.moon ?? (lock ? 0 : 1); light = computeLight(at, look, e, moonAmt);
    // 眼睛适应：太阳落了月亮没起的那一两个时辰环境光只有午夜的三分之一，抬一抬曝光，别让岛和浪糊成黑。锁定时辰的海域已逐片调过，不动
    adaptT = lock ? 1 : clamp((0.11 / Math.max(1e-4, lum(light.amb) + 0.1 * lum(light.moonCol) + 0.1 * lum(light.horizon) + 0.12 * lum(light.sunCol))) ** 0.7, 1, 2.4);
    const L = light, el = L.elev, nn = L.night * L.night, starK = lock ? Math.max(nn, 0.5) : nn;
    // 天空表
    const sh = Math.max(1e-3, Math.hypot(L.sun[0], L.sun[2])); lutU.uSunAz.value.set(L.sun[0] / sh, L.sun[2] / sh); toV(lutU.uD0.value, L.sun); toV(lutU.uC0.value, L.c0); toV(lutU.uD1.value, L.moon); toV(lutU.uC1.value, L.c1); toV(lutU.uFloor0.value, L.floor0); toV(lutU.uFloor1.value, L.floor1); toV(lutU.uCold.value, L.coldC); lutU.uMie.value = at.mie; lutU.uSat.value = L.sat; toV(lutU.uTint.value, at.tint);
    const old = r.getRenderTarget(); r.setRenderTarget(lutRt); quad.material = lutMat; quad.render(r); r.setRenderTarget(old);
    // 日月
    const T = L.sunT, up = smooth(-1.5, 0.3, el), sg = lerp(1, 1.5, 1 - smooth(4, 25, el)); u.uSunD.value.set(e.sunDir[0], e.sunDir[1], e.sunDir[2], lerp(0.0175, 0.0105, smooth(0, 30, el)));
    const tc = (p: number, k: number): V3 => T.map((v) => Math.pow(Math.max(v, 0), p) * k) as V3; toV(u.uDisk.value, tc(0.7, up * lerp(26, 90, smooth(0, 20, el)))); toV(u.uGlow.value, tc(0.75, up * sg * (engine.q.bloom ? 1.5 : 2.6) * (1 + at.mie * 0.10)));
    const M = u.uMoon.value; M.set(L.moon[0], L.moon[1], L.moon[2], L.moon[1] > -0.05 ? moonAmt * lerp(0.16, 1, L.night) : 0); a3.set(M.x, M.y, M.z); u.uMoonX.value.crossVectors(a3, b3.set(0, 1, 0)).normalize(); u.uMoonY.value.crossVectors(u.uMoonX.value, a3).normalize();
    b3.fromArray(L.sun); u.uMoonL.value.set((b3.dot(u.uMoonX.value) < 0 ? -1 : 1) * 0.62, 0.22, 0.75).normalize(); // 月相取盈凸：满月没有立体感，按真实日月夹角算又常是一钩细月，都不如它好看
    const mt = L.moonT; u.uMoonC.value.set(2.5 * Math.pow(mt[0], 0.5), 2.5 * Math.pow(mt[1], 0.55), 2.45 * Math.pow(mt[2], 0.6));
    u.uStars.value = (look.stars ?? 1) * starK * (lock ? 2.4 : 1.3); u.uMilky.value = (look.milkyway ?? 0.4) * nn * (lock ? 0.62 : 0.30);
    // 云
    const c = e.cloud, st = smooth(0.35, 1, e.lightning) * smooth(0.8, 1, c) + (regionId === 'leize' ? 0.6 * smooth(0.75, 1, c) : 0), over = smooth(0.62, 0.98, c);
    shape.storm = clamp(st); shape.cover = clamp(0.17 + 0.46 * c + 0.34 * over); shape.base = lerp(lerp(1250, 900, over), 560, shape.storm); shape.thick = lerp(lerp(620 + 1350 * c, 1300, over), 2300, shape.storm); shape.density = lerp(1, 1.25, over); shape.cirrus = clamp(0.30 + 0.75 * c) * (1 - over); shape.over = over;
    shape.cover *= smooth(0.10, 0.27, c); // 云很少时宁可只留薄卷云：星空前飘几团小黑影最煞风景
    toV(cl.dir, L.cloudDir); if (cl.dir.y < 0.05) { cl.dir.y = 0.05; cl.dir.normalize(); } const oc = L.overcast; toV(cl.low, L.cloudLow).multiplyScalar((1 - 0.55 * oc) * lerp(1, 1.2, L.day) * (1 - 0.34 * smooth(0.05, 0.5, e.rain) * (1 - e.lightning))); toV(cl.high, L.cloudHigh);
    toV(cl.ambTop, L.zenith).lerp(toV(a3, L.amb), 0.6).multiplyScalar(lerp(1.0, 0.95, oc)); toV(cl.ambBot, L.amb).lerp(toV(a3, L.horizon), 0.35).multiplyScalar(lerp(0.62, 0.42, oc)); if (!look.cloudColor) cl.tint.setScalar(1); else { toV(cl.tint, look.cloudColor); cl.tint.lerp(a3.setScalar(1), 0.35); } cl.tint.multiplyScalar(1 - 0.35 * e.ash);
    cl.hazeCol.copy(U.uFogCol.value).lerp(U.uFogSun.value, 0.25); cl.haze = 1 / lerp(26000, 12000, clamp(look.hazeDensity / 0.001));
    clouds.speed.set(-Math.sin(e.windDir), -Math.cos(e.windDir)).multiplyScalar(6 + e.wind * 1.6);
    toV(envMap.ground, L.ground); orient(e.region, e.time);
  }
  function weather(e: EnvState, dt: number, now: boolean) {
    const k = (v: number, t: number, s: number) => (now ? t : damp(v, t, s, dt));
    const mist = e.fog; U.uFogDen.value = k(U.uFogDen.value, look.hazeDensity * (1 - 0.25 * e.rain) * (1 - 0.5 * e.ash) + mist * mist * 0.0034 + e.rain * 0.0004 + e.snow * 0.0012 + e.ash * 0.00025, 0.8);
    U.uFogHeight.value = k(U.uFogHeight.value, lerp(lerp(420, 85, Math.max(e.rain, e.snow * 0.5)), 58, smooth(0.1, 0.8, mist) * (1 - e.rain)), 0.8);
    U.uWind.value.set(-Math.sin(e.windDir) * e.wind, -Math.cos(e.windDir) * e.wind);
    U.uWet.value = k(U.uWet.value, clamp(e.rain * 1.6), e.rain > 0.05 ? 0.25 : 0.03); U.uSnow.value = k(U.uSnow.value, clamp((e.region === 'shuangmen' ? 0.55 : 0) + e.snow * 0.7), 0.05); U.uAsh.value = k(U.uAsh.value, clamp((e.region === 'chijiao' ? 0.25 : 0) + e.ash), 0.05);
    u.uRainFar.value = clamp(e.rain * 1.1 + e.snow * 0.5);
  }
  const offPre = [
    engine.addPre(30, (f) => {
      if (!env) return;
      clouds.update(shape, cl, f.dt, force);
      const on = env.aurora > 0.01 && light.night > 0.15 && U.uUnder.value < 1; u.uAur.value.set(on ? env.aurora * smooth(0.15, 0.7, light.night) * 0.85 : 0, f.t, regionId === 'shuangmen' ? 0 : 5.3, 0.35 + 0.65 * smooth(0.4, 1, env.aurora));
      if (on) {
        const lw = engine.q.level === 'low' ? 0.34 : 0.5, w = Math.max(2, Math.round(U.uRes.value.x * lw)), h = Math.max(2, Math.round(U.uRes.value.y * lw));
        if (!aurRt) aurRt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, colorSpace: THREE.LinearSRGBColorSpace }); else if (aurRt.width !== w || aurRt.height !== h) aurRt.setSize(w, h);
        camRot.extractRotation(f.camera.matrixWorld); vp.multiplyMatrices(camRot, f.camera.projectionMatrixInverse); (dome.aur.uniforms.uInvVP!.value as THREE.Matrix4).copy(vp);
        const old = r.getRenderTarget(); r.setRenderTarget(aurRt); quad.material = dome.aur; quad.render(r); r.setRenderTarget(old); u.tAur.value = aurRt.texture; u.uAurPx.value.set(1 / U.uRes.value.x, 1 / U.uRes.value.y);
      } else u.uAurPx.value.set(0, 0);
      stars.visible = u.uStars.value > 0.003; U.uFlash.value = flash = bolts.update(f, u.uFlashDir.value);
    }),
    engine.addPre(40, (f) => {
      if (!env) return; const d = U.uSunDir.value, s = [env.cloud, env.fog, env.rain, env.ash, env.aurora], moved = lastDir.dot(d) < 0.99985 || s.some((v, i) => Math.abs(v - sig[i]!) > 0.06) || env.aurora > 0.2;
      if (force || (moved && !envMap.busy && f.t - envT > 2)) { lastDir.copy(d); s.forEach((v, i) => { sig[i] = v; }); envT = f.t; envMap.request(); }
      envMap.tick(force); force = false; engine.scene.environmentIntensity = 1 + flash * 1.6;
    }),
  ];
  const api: SkyView = {
    ...post.api, focus: engine.final.focus,
    setLook(l) { look = l; at.set(l.turbidity, l.hazeColor); post.api.setGrade(l.grade, 1); post.snap(); force = true; },
    setGrade: post.api.setGrade,
    update(e, f) {
      if (e.region !== regionId) { regionId = e.region; force = true; }
      env = e; if (Math.abs(e.time - (light ? lastTime : e.time)) > 0.25) force = true; lastTime = e.time; starSpin += f.dt * 0.00035;
      const snap = force; weather(e, f.dt, force); if (force || n++ % 3 === 0) shade(e); engine.final.adapt = snap ? adaptT : damp(engine.final.adapt, adaptT, 0.8, f.dt);
      // 流星：夜里偶有，琉璃与北冥多些
      if (metT > 0) { metT -= f.dt * 1.5; const k = 1 - metT, w = u.uMet.value; w.w = Math.max(0, Math.sin(Math.PI * clamp(k))) * (1 - U.uFogDen.value * 200); const hd = a3.lerpVectors(m0, m1, clamp(k)); u.uMet2.value.set(hd.x, hd.y, hd.z, 0); const tail = clamp(k - 0.35); w.x = lerp(m0.x, m1.x, tail); w.y = lerp(m0.y, m1.y, tail); w.z = lerp(m0.z, m1.z, tail); if (metT <= 0) w.w = 0; }
      else if (light.night > 0.9 && (metAt -= f.dt) < 0) { metAt = (look.milkyway ? 9 : 35) * (0.4 + 1.2 * frac(f.t * 7.13)); api.meteor(); }
      precip.update(e, f, light); if (e.lightning > 0.3) bolts.auto(e.lightning, f);
    },
    bolt(x, z) { bolts.strike(x, z); },
    meteor() { const s = engine.time, c = engine.camera, az = Math.atan2(-c.matrixWorld.elements[8]!, c.matrixWorld.elements[10]!) / D + 180 + (frac(s * 3.7) - 0.5) * 60, al = 22 + 30 * frac(s * 5.1); m0.copy(horiz(az, al)); const h = horiz(az + (frac(s * 9.3) > 0.5 ? 1 : -1) * (9 + 9 * frac(s)), al - 6 - 8 * frac(s * 2.3)); m1.copy(h); metT = 1; },
    settle() { force = true; }, get light() { return light; }, get noise() { return clouds.noise; },
    dispose() {
      offQ(); for (const o of offPre) o(); post.dispose(); precip.dispose(); bolts.dispose(); engine.scene.remove(dome.mesh, stars); engine.scene.environment = null; U.uSkyPano.value = null;
      stars.geometry.dispose(); (stars.material as THREE.Material).dispose(); dome.dispose(); night.dispose(); clouds.dispose(); envMap.dispose(); aurRt?.dispose(); lutRt.dispose(); lutMat.dispose(); at.dispose();
    },
  };
  let lastTime = 0; const m0 = new THREE.Vector3(), m1 = new THREE.Vector3(), frac = (x: number) => x - Math.floor(x);
  return api;
}
