// 海洋模块入口。CPU 侧 update() 先算低频浪供船与鱼查询，GPU 侧在引擎 pre 阶段 0 / 10 跑 FFT 与动态场，水面材质在 WATER 层绘制。
// SurfaceFeature 约定：bulge r 半径 h 高；whirlpool r 半径 h 喉深；trench a 朝向 r 半宽 b 半长（缺省 4r）h 深；
//   ring 波峰半径 = b 缺省时 r，b≤1 时 r·b，否则 b 米，a 为波峰半宽（缺省 0.16r）；calm h 为削减比例。
import * as THREE from 'three';
import type { EnvState, SeaLook } from '../../core/types';
import { clamp, damp, dampAngle, smooth } from '../../core/math';
import type { OceanApi, SurfaceFeature, WaveSample } from '../api';
import type { Engine, FrameInfo } from '../engine';
import { LAYER, U, setLayer, type Quality } from '../shared';
import { Gpu, type Uni } from './gpu';
import { GpuWaves } from './fft';
import { Fields } from './fields';
import { SeaGrid } from './grid';
import { slopeVariance, specParams, type SpecParams } from './spectrum';
import { CpuSurface, SURF_UNIFORMS as S } from './surface';
import { Caustics, foamTexture } from './textures';
import { Under } from './under';
import { Extras } from './extras';
import { Floes } from './floes';
import { cloudMaterial, cloudTexture } from './cloud';
import { waterFrag, waterVert } from './water.glsl';
import { CYM_UNIFORMS, Cymatics } from './cym';
import { TUNE } from './tune';

export interface OceanDebug { /** 64 点 GPU / CPU 高度误差，自测用 */ probe(cx?: number, cz?: number, span?: number): { rms: number; max: number; range: number }; /** 内部部件，仅开发页读 */ parts(): { caust: THREE.WebGLRenderTarget | null; foam: THREE.WebGLRenderTarget } }
interface Gear { waves: GpuWaves; fields: Fields; grid: SeaGrid; under: Under; caust: Caustics | null; mat: THREE.ShaderMaterial; cloud: THREE.ShaderMaterial | null; uni: Uni; ex: Extras; fl: Floes; q: Quality }
const LOOK0: SeaLook = { absorb: [0.3, 0.062, 0.045], scatter: [0.012, 0.115, 0.14], clarity: 55, wind: 5, swell: [0.35, 42], choppy: 0.9, foam: 0.7 };

/** 各海水里会发光的浮游生物（线性色，两种一组） */
const NONE = [0, 0, 0] as const, MOTES: Partial<Record<string, readonly (readonly number[])[]>> = { hush: [[0.02, 0.85, 0.62], [0.08, 0.3, 1.1]], neon: [[0.05, 0.8, 1], [1, 0.12, 0.7]], skysea: [[1.6, 0.9, 0.35], [1.4, 0.4, 0.9]], voltage: [[0.12, 0.45, 1.1], [0.45, 0.16, 1.1]], aurora: [[0.05, 0.5, 0.42], [0.1, 0.3, 0.7]] };
export function createOcean(engine: Engine): OceanApi & OceanDebug {
  const r = engine.renderer, gpu = new Gpu(r), cpu = new CpuSurface(), foamT = foamTexture(gpu, engine.q.level === 'low' ? 256 : 512);
  let look = LOOK0, bed = 28, wind = -1, dir = 0, first = true, sp: SpecParams | null = null, specKey = NaN, visible = true, surf = 0, chop = 1, still = 0;
  const own = { uFoamT: { value: foamT.texture }, uEnv: { value: null as THREE.Texture | null }, uEnvLod: { value: 5 }, uPanoOn: { value: 0 }, uClip: { value: 0.2 }, uRain: { value: 0 }, uAniso: { value: 4 }, uTexel: { value: 0.5 }, uVar: { value: new Float32Array(16) },
    uSea: { value: new THREE.Vector4() }, uFine: { value: 1 }, uWnd: { value: new THREE.Vector4() }, uGlow: { value: new THREE.Vector3() }, uHull: { value: new THREE.Vector4() }, uKind: { value: new THREE.Vector4() },
    uShal: { value: new THREE.Vector3() }, uDeep: { value: new THREE.Vector3() }, uSss: { value: new THREE.Vector3() }, uRamp: { value: new THREE.Vector4(3, 20, 1, 0) }, uFloe: { value: new THREE.Vector4() }, ...CYM_UNIFORMS };
  if (engine.q.lean) cpu.turns = 1; /* 小浪，一圈就只差两丝 */ const cym = new Cymatics(); let bedCam = 0; // 镜头所在处的水深，水下介质的颜色随它在浅色与深色之间走
  const build = (q: Quality): Gear => {
    const waves = new GpuWaves(gpu, q.fft, q.cascades < 2 ? 2 : q.cascades, q.level === 'low' || q.lean ? 2 : q.level === 'mid' ? 4 : 8), n = waves.count, grid = new SeaGrid(q.oceanGrid, Math.round(q.oceanGrid * 2.2));
    const uniforms: Uni = { ...(U as unknown as Uni), ...(S as unknown as Uni), ...(own as unknown as Uni), ...grid.u };
    const mat = new THREE.ShaderMaterial({ vertexShader: waterVert(n), fragmentShader: waterFrag({ casc: n, ssr: q.ssr, far: q.level !== 'low' && !q.lean, detail: true, lean: q.lean }), uniforms, side: THREE.DoubleSide });
    const under = new Under(gpu, n, q); under.setFoamTex(foamT.texture); engine.scene.add(under.motes);
    const ex = new Extras(n, q, own as unknown as Uni); const fl = new Floes(n, q, own as unknown as Uni); engine.scene.add(ex.weed, ex.spray, fl.mesh);
    const fields = new Fields(gpu, q.level === 'low' ? 128 : q.level === 'ultra' ? 384 : 256);
    own.uAniso.value = q.level === 'low' ? 1.6 : q.level === 'mid' ? 3 : 6; own.uTexel.value = (waves.L[n - 1]! / q.fft) * 1.3; specKey = NaN;
    for (let i = 0; i < 3; i++) waves.cascVec(i, S.uCasc.value[i]!);
    return { waves, fields, grid, under, caust: q.caustics ? new Caustics(gpu, q.level === 'mid' ? 256 : 384) : null, mat, cloud: null, uni: uniforms, ex, fl, q };
  };
  let g = build(engine.q); const mesh = setLayer(new THREE.Mesh(g.grid.geo, g.mat), LAYER.WATER); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; engine.scene.add(mesh); cpu.iceAt = (x, z) => g.fields.iceAt(x, z);
  const drop = (o: Gear) => { engine.scene.remove(o.under.motes, o.ex.weed, o.ex.spray, o.fl.mesh); o.ex.dispose(); o.fl.dispose(); o.waves.dispose(); o.fields.dispose(); o.grid.dispose(); o.under.dispose(); o.caust?.dispose(); o.mat.dispose(); o.cloud?.dispose(); };
  let cloudT: THREE.WebGLRenderTarget | null = null; // 天海才用得到，进海域时再建
  const pick = () => { if (look.cloudSea) { cloudT ??= cloudTexture(gpu, engine.q.level === 'low' ? 256 : 512); g.cloud ??= cloudMaterial(g.uni, g.grid.u, cloudT.texture, g.waves.count, g.q.level === 'low' ? 4 : g.q.level === 'mid' ? 7 : 12); mesh.material = g.cloud; } else mesh.material = g.mat; };
  engine.onQuality((q) => { const old = g; g = build(q); mesh.geometry = g.grid.geo; drop(old); pick(); });

  const amp = () => look.swell[0] * 0.6 + wind * wind * 0.004 + 0.2, clipD = () => { const n = engine.camera.near * 1.5; return n + (api.split.dist - n) * clamp(api.split.on); };
  const offs = [
    engine.addPre(0, (f) => { if (!visible) return; if (!look.cloudSea || still-- > 0) g.waves.update(f.t, f.dt, chop); S.uDisp.value = g.waves.disp; S.uDeriv.value = g.waves.deriv; if (g.caust && U.uCausticsAmt.value > 0 && (g.q.level !== 'mid' || f.frame & 1)) g.caust.update(f.t); U.uCaustics.value = g.caust?.rt.texture ?? foamT.texture; }),
    engine.addPre(10, (f) => {
      if (!visible) return; const c = f.camera, e = c.matrixWorld.elements, sz = g.fields.rip.size; // 动态场偏向镜头前方，能多留一段航迹
      const fx = -e[8]!, fz = -e[10]!, l = Math.hypot(fx, fz) || 1, k = Math.min(1, l * 2) * sz * 0.22; g.fields.update(c.position.x + (fx / l) * k, c.position.z + (fz / l) * k, f.dt);
      cpu.updateFeatures(api.features, f.t); surf = api.heightAt(c.position.x, c.position.z); { const k = 1 - smooth(8, 24, Math.abs(c.position.y - surf)); g.grid.update(c, surf, amp(), cpu.ix * k, cpu.iz * k); }
      const d = clipD(), gap = c.position.y - surf; own.uClip.value = d; U.uUnder.value = 1 - smooth(-0.08, 0.08, gap); const wet = gap < d + 0.35 + amp() * 0.15; under = wet; g.under.motes.visible = gap < d + 0.2;
      if (wet) { g.under.cloudy = !!look.cloudSea; g.under.tune(tune); g.under.prepare(c.position, d, surf); }
      const env = engine.scene.environment as (THREE.Texture & { image?: { width?: number } | { width?: number }[] }) | null; if (env) { own.uEnv.value = env; const im = env.image as { width?: number } | { width?: number }[], w = (Array.isArray(im) ? im[0]?.width : im?.width) ?? 256; own.uEnvLod.value = Math.max(1, Math.log2(w) - 3); }
    }),
    engine.addPost(10, (c) => g.under.post(c, 1), () => visible && under),
  ];
  let tune = TUNE.sunny, under = false, boat: THREE.Object3D | null = null;
  const api: OceanApi & OceanDebug = {
    split: { on: 0, dist: 0.7 }, features: [] as SurfaceFeature[],
    setLook(l, d) { look = l; bed = d; first = true; specKey = NaN; bedCam = -1; cym.reset(); pick(); },
    cym: (x, z, o) => cym.add(x, z, o),
    setShore(tex, b, hf) { cpu.setShore(tex, b, hf); },
    update(env, f) {
      const mir = look.mirror ?? 0, tw = Math.max(0.5, env.wind); if (first) { wind = tw; dir = env.windDir; cpu.setSwell(look, dir); first = false; } else { wind = damp(wind, tw, 0.35, f.dt); dir = dampAngle(dir, env.windDir, 0.2, f.dt); }
      const key = Math.round(wind * 25) * 1e4 + Math.round(dir * 100); // 风变了才重算谱幅值；步子够细，浪是渐渐长起来的
      if (key !== specKey) { specKey = key; sp = specParams(wind, dir, bed, mir); if (look.cloudSea) { sp.gain = 0; still = 3; } // 云面没有短浪：把级联清平后就不再更新 
        g.waves.setParams(sp); cpu.waves.setParams(sp, g.waves.bands[0]![1]); slopeVariance(sp, own.uVar.value);
        const k = clamp((wind - 3) / 22), F = look.foam; g.waves.setFoam(0, 0.5 + 0.2 * k, 2.4, 0.2, 0.03); g.waves.setFoam(1, 0.36 + 0.3 * k, 2.0, 0.42, 0.05); g.waves.setFoam(2, 0.2 + 0.4 * k, 1.6, 1.1, 0.1); own.uSea.value.x = F; }
      chop = look.choppy * (1 - mir * 0.5); if (!engine.q.lean || f.frame & 1 || f.frame < 4) cpu.waves.step(f.t, chop); /* 精简版隔帧算：一帧里浪只动几毫米 */ cpu.updateSwell(look, f.t, clamp(wind / Math.max(0.5, look.wind), 0.6, 1.7)); cpu.updateFeatures(api.features, f.t);
      S.uShoreK.value.set(clamp(0.13 + look.swell[0] * 0.28 + wind * 0.012, 0.12, 1.3) * (1 - mir * 0.8), f.t % 200, bed, S.uShoreK.value.w);
      const T = (tune = TUNE[env.region]), K = 1 / T.lit; cym.update(f.dt); own.uShal.value.set(T.shal[0] * K, T.shal[1] * K, T.shal[2] * K); own.uDeep.value.set(T.deep[0] * K, T.deep[1] * K, T.deep[2] * K); own.uSss.value.set(...T.sss); own.uRamp.value.set(T.ramp[0], T.ramp[1], T.refl, T.lagoon); cpu.lagoon = T.lagoon; own.uFine.value = T.fine;
      U.uAbsorb.value.set(...T.absorb); U.uClarity.value = look.clarity; if (look.cloudSea) U.uScatter.value.set(...look.scatter); else { const p = f.camera.position, d = clamp((cpu.depthAt(p.x, p.z) - T.ramp[0]) / (T.ramp[1] - T.ramp[0]), 0, 1); bedCam = bedCam < 0 ? d : damp(bedCam, d, 0.8, f.dt); const m = (i: 0 | 1 | 2) => (T.shal[i] * 0.36 + (T.deep[i] * 0.42 - T.shal[i] * 0.36) * bedCam) * K; U.uScatter.value.set(m(0), m(1), m(2)); }
      const sc = U.uSunCol.value, sun = clamp((Math.max(sc.x, sc.y) / 2.6) * smooth(0.02, 0.4, U.uSunDir.value.y)); U.uCausticsAmt.value = g.caust && !look.cloudSea ? 1.12 * sun * (1 - env.rain * 0.7) : 0;
      own.uRain.value = env.rain; own.uPanoOn.value = U.uSkyPano.value ? 1 : 0; own.uSea.value.y = mir; engine.planar.on = visible && mir > 0.5 ? 1 : 0; engine.planar.max = g.q.level === 'mid' ? 26 : 60; /* 中档的三角形预算不够把整座岛再画一遍 */ own.uSea.value.z = wind; own.uSea.value.w = 1 - 0.85 * smooth(0.6, 1, env.cloud); const w = own.uWnd.value; w.x = -Math.sin(dir); w.y = -Math.cos(dir); w.z += w.x * wind * f.dt * 0.35; w.w += w.y * wind * f.dt * 0.35;
      const icy = env.region === 'aurora'; g.fl.on = visible && icy; if (look.cloudSea || icy) { if (!boat?.parent) boat = engine.scene.getObjectByName('boat') ?? null; const h = api.hull, b = boat?.position; if (h) own.uHull.value.set(h.x, h.z, h.r, 1); else if (b && boat!.visible) own.uHull.value.set(b.x, b.z, 4.2, 1); else own.uHull.value.w = 0; }
      g.ex.weed.visible = visible && env.region === 'rustwater'; g.ex.spray.visible = visible && wind > 11 && !look.cloudSea;
      { const m = MOTES[env.region]; g.under.setMotes(m ? m[0]! : NONE, m ? m[1]! : NONE); } if (look.glow) own.uGlow.value.set(...look.glow); else own.uGlow.value.set(0, 0, 0); g.fields.glow = look.glow ? 1 : 0; own.uKind.value.set(env.region === 'rustwater' ? 1 : 0, env.region === 'ember' ? 1 : 0, mir > 0.5 && !U.uSkyPano.value ? U.uNight.value : 0, env.region === 'hush' ? 1 : 0);
    },
    heightAt: (x, z) => cpu.heightAt(x, z),
    sample(x, z, out: WaveSample) { const e = 0.6, h = cpu.heightAt(x, z), a = (cpu.heightAt(x + e, z) - h) / e, b = (cpu.heightAt(x, z + e) - h) / e, l = 1 / Math.hypot(a, 1, b); out.h = h; out.nx = -a * l; out.ny = l; out.nz = -b * l; return out; },
    disturb(x, z, rr, s) { g.fields.disturb(x, z, rr, s); }, foam(x, z, rr, a) { g.fields.foam(x, z, rr, a); }, ice(x, z, rr, a) { g.fields.ice(x, z, rr, a); },
    setVisible(v) { visible = mesh.visible = v; if (!v) { g.under.motes.visible = g.ex.weed.visible = g.ex.spray.visible = g.fl.on = false; engine.planar.on = 0; U.uUnder.value = 0; U.uCausticsAmt.value = 0; } },
    probe(cx = 0, cz = 0, span = 300) { const pts: [number, number][] = [], n = 8; for (let i = 0; i < 64; i++) pts.push([cx + ((i % n) / (n - 1) - 0.5) * span + ((i * 37) % 11), cz + (Math.floor(i / n) / (n - 1) - 0.5) * span + ((i * 53) % 13)]);
      const a = g.under.probe(pts); let s = 0, m = 0, lo = 1e9, hi = -1e9; pts.forEach((p, i) => { const h = cpu.heightAt(p[0], p[1]), d = Math.abs(h - a[i]!); s += d * d; m = Math.max(m, d); lo = Math.min(lo, a[i]!); hi = Math.max(hi, a[i]!); }); return { rms: Math.sqrt(s / 64), max: m, range: hi - lo }; },
    parts: () => ({ caust: g.caust?.rt ?? null, foam: foamT }),
    dispose() { engine.planar.on = 0; for (const o of offs) o(); engine.scene.remove(mesh); drop(g); foamT.dispose(); cloudT?.dispose(); gpu.dispose(); },
  };
  return api;
}
