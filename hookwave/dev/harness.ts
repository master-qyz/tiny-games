// caps=ipad：模拟 iPad 的能力缺口（无 32 位浮点线性过滤与混合）；card=1：左下角摆灰卡、白卡、白沙、影中灰卡与镜面球做光照标尺，读数随截图打印；rs=1 内部分辨率倍率（mid 填 1.5 即满分辨率）；sky=stub 之外的天空由各页自理。
// 开发页公共外壳：URL 参数 q=画质 w,h=尺寸 t=时刻 r=海域 wx=天气 cx,cy,cz,lx,ly,lz=镜头。
// window.__ready 置真后截图工具才会截；window.__frames(n, dt) 手动推进。
import * as THREE from 'three';
import { createEngine, type Engine, type FrameInfo } from '../src/render/engine';
import { REGIONS } from '../src/data/regions';
import { U, patchMaterial } from '../src/render/shared';
import type { EnvState, QualityLevel, RegionId, WeatherId } from '../src/core/types';
export const P = new URLSearchParams(location.search);
export const num = (k: string, d: number) => (P.has(k) ? Number(P.get(k)) : d);
export const region = REGIONS[(P.get('r') ?? 'sunny') as RegionId];
export function makeEnv(): EnvState {
  const time = num('t', region.sky.lockTime ?? 9.5), a = ((time - 6) / 12) * Math.PI, wx = (P.get('wx') ?? 'clear') as WeatherId;
  const sun: [number, number, number] = [Math.cos(a) * 0.8, Math.sin(a), 0.45], l = Math.hypot(...sun);
  const s = sun.map((v) => v / l) as [number, number, number], st = wx === 'storm', rn = wx === 'rain' || st;
  return { region: region.id, time, sunDir: s, moonDir: s.map((v) => -v) as [number, number, number], weather: wx, next: wx, mix: 0, cloud: st ? 1 : rn ? 0.85 : wx === 'cloudy' ? 0.7 : region.sky.cloud, rain: st ? 1 : rn ? 0.6 : 0, snow: wx === 'snow' ? 0.8 : 0, fog: wx === 'mist' ? 0.8 : 0, lightning: st ? 1 : 0, aurora: wx === 'aurora' ? 1 : (region.sky.aurora ?? 0) * 0.5, ash: wx === 'ash' ? 0.7 : 0, wind: num('wind', region.sea.wind + (st ? 10 : 0)), windDir: num('wd', 0.6), slot: time < 5 || time > 20 ? 'night' : time < 8 ? 'dawn' : time < 17 ? 'day' : 'dusk' };
}
export interface Bench { engine: Engine; env: EnvState; onFrame(f: (fi: FrameInfo) => void): void; ready(): void; THREE: typeof THREE }
if (P.get('caps') === 'ipad') { const g = WebGL2RenderingContext.prototype, o = g.getExtension; g.getExtension = function (this: WebGL2RenderingContext, n: string) { return /OES_texture_float_linear|EXT_float_blend/.test(n) ? null : (o as (n: string) => unknown).call(this, n); } as typeof o; }
export function bench(): Bench {
  const c = document.querySelector('canvas')!, engine = createEngine(c, (P.get('q') ?? 'mid') as QualityLevel), env = makeEnv(), cbs: ((f: FrameInfo) => void)[] = [];
  engine.time = num('t0', 5); if (P.has('rs')) engine.renderScale = num('rs', 1);
  const size = () => engine.resize(innerWidth, innerHeight); size(); addEventListener('resize', size);
  engine.camera.position.set(num('cx', 0), num('cy', 7), num('cz', 26)); engine.camera.lookAt(num('lx', 0), num('ly', 2), num('lz', 0)); engine.camera.fov = num('fov', 50); engine.camera.updateProjectionMatrix();
  let n = 0;
  engine.addPre(-1000, (f) => { for (const cb of cbs) cb(f); });
  const step = (dt: number) => { n++; engine.render(dt); };
  const marks: { n: string; p: THREE.Vector3; want: string }[] = []; let read = '';
  if (P.has('card')) { // 水平放着的灰卡、白卡、白沙、阴影里的灰卡（片子正对镜头，法线写成朝天），外加一个镜面球；数值随截图一起打印
    const up = new THREE.Vector3(), inv = new THREE.Quaternion(), put = (o: THREE.Mesh, x: number, y: number) => { o.frustumCulled = false; engine.scene.add(o); engine.addPre(-1, () => { const c = engine.camera; c.updateMatrixWorld(); o.position.set(x * c.aspect, y, -1).multiplyScalar(0.5); o.position.x *= Math.tan(c.fov * 0.00872665); o.position.y *= Math.tan(c.fov * 0.00872665); o.applyMatrix4(c.matrixWorld); o.quaternion.copy(c.quaternion); o.scale.setScalar(Math.tan(c.fov * 0.00872665)); o.updateMatrixWorld(); const n = o.geometry.attributes.normal; if (o.userData.flat && n) { up.set(0, 1, 0).applyQuaternion(inv.copy(c.quaternion).invert()); for (let i = 0; i < 4; i++) n.setXYZ(i, up.x, up.y, up.z); n.needsUpdate = true; } }); };
    ([['灰卡', 0.18, '135±10'], ['白卡', 0.8, '≤238'], ['白沙', 0.45, '185~205'], ['影灰', 0.18, '62~80 且 B≥R+12']] as const).forEach(([n, a, want], i) => { const m = patchMaterial(new THREE.MeshStandardMaterial({ color: new THREE.Color(a, a, a), roughness: 1, side: THREE.DoubleSide }), { dull: true, fragEmissive: n === '影灰' ? 'hwSun_ = 0.0;' : 'hwSun_ = 1.0;' }), o = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.07), m); o.userData.flat = true; const x = -0.93 + i * 0.09; put(o, x, -0.87); marks.push({ n, p: new THREE.Vector3(x, -0.87, 0), want }); });
    put(new THREE.Mesh(new THREE.SphereGeometry(0.04, 32, 16), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.05, metalness: 1 })), -0.55, -0.87);
  }
  const probe = () => { if (!marks.length) return; const g = engine.renderer.getContext(), c = engine.renderer.domElement, px = new Uint8Array(4); read = marks.map((m) => { g.readPixels(Math.round((m.p.x * 0.5 + 0.5) * c.width), Math.round((m.p.y * 0.5 + 0.5) * c.height), 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); return `${m.n} ${px[0]},${px[1]},${px[2]}（${m.want}）`; }).join('  '); };
  const w = globalThis as unknown as Record<string, unknown>;
  w.__frames = (k = 1, dt = 1 / 30) => { for (let i = 0; i < k; i++) step(dt); probe(); engine.renderer.getContext().finish(); return n; };
  w.__cards = () => read;
  w.__bench = { engine, env, THREE };
  w.__stats = () => { const i = engine.renderer.info; return { calls: i.render.calls, tris: i.render.triangles, geo: i.memory.geometries, programs: i.programs?.length ?? 0, textures: i.memory.textures }; };
  let last = 0; const loop = (ms: number) => { requestAnimationFrame(loop); if (P.has('shot')) return; const dt = Math.min(0.05, (ms - last) / 1000); last = ms; step(dt); };
  return { engine, env, THREE, onFrame(f) { cbs.push(f); }, ready() { w.__ready = true; requestAnimationFrame(loop); } };
}
/** 开发用假天空：天空模块完成前，海洋、岛屿等模块可先用它看效果 */
export function stubSky(engine: Engine, sun = new THREE.Vector3(0.45, 0.55, 0.35).normalize()) {
  const g = new THREE.SphereGeometry(9000, 32, 16), m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { s: { value: sun } }, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec3 d; uniform vec3 s; void main(){ vec3 r = normalize(d); float h = max(r.y, 0.0); vec3 c = mix(vec3(0.72,0.82,0.9), vec3(0.16,0.36,0.72), pow(h, 0.45)); float k = max(dot(r, s), 0.0); c += vec3(1.0,0.8,0.55)*(pow(k, 6.0)*0.18 + pow(k, 900.0)*30.0); gl_FragColor = vec4(c, 1.0); }' });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; engine.scene.add(o); engine.addPre(-10, () => { o.position.copy(engine.camera.position); });
  const s2 = new THREE.Scene(), o2 = new THREE.Mesh(g, m); s2.add(o2); const pm = new THREE.PMREMGenerator(engine.renderer); // 环境贴图与正式天空同标尺，调好的颜色合并后不会变
  engine.scene.environment = pm.fromScene(s2, 0, 1, 20000).texture; pm.dispose();
  U.uSunDir.value.copy(sun); U.uSunCol.value.set(3, 2.85, 2.5); U.uSkyAmb.value.set(0.34, 0.47, 0.66); U.uGndAmb.value.set(0.3, 0.33, 0.35);
  return o;
}
