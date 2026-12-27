// 天空与后期预览。参数：r 海域 t 时刻 wx 天气 q 画质；yaw,pitch 镜头朝向（度，yaw 0 朝北、正为向左）；look=sun|moon|anti 自动对准日月；
// bolt=1 定格在一道闪电上；isle=0 去掉垫底的岛；dof=对焦米数；run=秒 先空跑一段；leak=1 反复切画质测泄漏（__leak）；card=1 灰卡读数，envi=倍率 缩放环境贴图；cloud rain fog snow ash aurora 可直接覆写。
import { P, bench, num, region } from './harness';
import { createSky } from '../src/render/sky/index';
import { sunMoon, weatherLook } from '../src/world/env';
import { patchMaterial, GLSL_ATMOS, GLSL_SKYPANO, LAYER, U, setLayer } from '../src/render/shared';
import type { QualityLevel } from '../src/core/types';
const b = bench(), { THREE, engine, env } = b, sky = createSky(engine);
const sm = sunMoon(region.id, env.time, num('day', 3)); env.sunDir = sm.sun; env.moonDir = sm.moon;
const wl = weatherLook(P.has('wx') ? env.weather : region.id === 'voltage' ? 'storm' : region.id === 'aurora' ? 'aurora' : region.id === 'rustwater' ? 'mist' : 'clear', region); Object.assign(env, { cloud: wl.cloud, rain: wl.rain, snow: wl.snow, fog: wl.fog, lightning: wl.lightning, aurora: wl.aurora, ash: wl.ash, wind: num('wind', wl.wind) });
if (!region.sky.lockTime) env.aurora *= Math.max(0, Math.min(1, 1 - (sm.sun[1] + 0.14) / 0.2));
for (const k of ['cloud', 'rain', 'fog', 'snow', 'ash', 'aurora', 'lightning'] as const) if (P.has(k)) env[k] = num(k, 0);
sky.setLook(region.sky);
const cam = engine.camera, D = Math.PI / 180, look = P.get('look'); cam.position.set(num('cx', 0), num('cy', 5), num('cz', 0)); cam.fov = num('fov', 55); cam.updateProjectionMatrix();
let yaw = num('yaw', 0) * D; const s = look === 'moon' ? env.moonDir : env.sunDir; if (look) yaw = Math.atan2(-s[0], -s[2]) + (look === 'anti' ? Math.PI : 0) + num('yaw', 0) * D;
cam.rotation.set(num('pitch', 9) * D, yaw, 0, 'YXZ');
// 垫底：带小浪的反光面（正式的海由海洋模块负责）
const [sr, sg, sb] = region.sea.scatter, calm = region.sea.mirror ?? 0;
const water = new THREE.ShaderMaterial({ uniforms: { ...U, uC: { value: new THREE.Vector3(sr, sg, sb) }, uCalm: { value: region.id === 'neon' || region.id === 'hush' ? 0.06 : 1 - calm * 0.7 } }, vertexShader: 'varying vec3 vP; void main(){ vP = position; vec4 v = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * v; }',
  fragmentShader: `varying vec3 vP; uniform vec3 uSunCol, uSkyAmb, uC; uniform float uTime, uCalm, uFlash; ${GLSL_ATMOS} ${GLSL_SKYPANO}
  vec2 wv(vec2 p, float f, float a, float t){ vec2 d = vec2(cos(a), sin(a)); return d * cos(dot(p, d) * f + t * sqrt(f * 9.8)); }
  void main(){ vec3 rd = normalize(vP - uCam); float l = length(vP - uCam), fade = 1.0 / (1.0 + l * 0.012); vec2 g = vec2(0.0); float f = 0.35, a = 0.4, am = 0.05; for (int i = 0; i < 9; i++) { g += wv(vP.xz, f, a, uTime) * am * mix(1.0, fade, min(1.0, f * 0.35)); f *= 1.55; a += 2.1; am *= 0.92; }
    vec3 n = normalize(vec3(-g.x * uCalm * fade, 1.0, -g.y * uCalm * fade)); float c = max(dot(-rd, n), 0.0), F = 0.02 + 0.98 * pow(1.0 - c, 5.0); vec3 r = reflect(rd, n); r.y = abs(r.y); vec3 h = normalize(uSunDir - rd);
    vec3 col = mix(uC * (uSkyAmb * 1.3 + uSunCol * max(uSunDir.y, 0.0) * 0.35), skyPano(r, min(2.5, l * 0.002 + uCalm)), F) + uSunCol * pow(max(dot(n, h), 0.0), 700.0) * 14.0 * F * 4.0; gl_FragColor = vec4(atmos(col, vP), 1.0); }` });
const sea = setLayer(new THREE.Mesh(new THREE.CircleGeometry(19000, 96).rotateX(-Math.PI / 2), water), LAYER.WATER); sea.frustumCulled = false; sea.geometry.translate(3.1, 0, 7.7); engine.scene.add(sea); // 圆心别正好在镜头脚下：w 恰为 0 时软件光栅会出错
if (num('isle', 1)) { // 几座远近不一的石峰，看空气透视、薄雾分层与阴影
  const m = patchMaterial(new THREE.MeshStandardMaterial({ color: 0x4a5a48, roughness: 0.95, flatShading: true }));
  const isle = (d: number, a: number, r: number, h: number, seed: number) => { const g = new THREE.CylinderGeometry(r * 0.35, r, h, 40, 18).toNonIndexed(), p = g.attributes.position!; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i) / h + 0.5, z = p.getZ(i), t = Math.atan2(z, x), n = 1 + 0.18 * Math.sin(t * 3 + seed) + 0.1 * Math.sin(t * 7 + seed * 2 + y * 9) + 0.07 * Math.sin(y * 23 + t * 5); p.setX(i, x * n); p.setZ(i, z * n); p.setY(i, y * h * (0.92 + 0.12 * Math.sin(t * 2 + seed))); } g.computeVertexNormals(); const o = new THREE.Mesh(g, m); o.position.set(-Math.sin(a * D + yaw) * d, -2, -Math.cos(a * D + yaw) * d); o.castShadow = o.receiveShadow = true; engine.scene.add(o); };
  isle(420, 26, 60, 78, 1); isle(700, 17, 90, 150, 2); isle(1500, -20, 190, 230, 3); isle(3200, -32, 420, 330, 4); isle(4200, 6, 520, 300, 5); isle(7000, -8, 900, 520, 6); isle(11000, 20, 1600, 760, 7);
}
if (P.has('plate')) [0.18, 0.8].forEach((c, i) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), patchMaterial(new THREE.MeshStandardMaterial({ color: new THREE.Color(c, c, c), roughness: 1 }))); o.position.set(cam.position.x + (i ? 1.2 : -1.2), cam.position.y - 1.6, cam.position.z).addScaledVector(new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), 5); engine.scene.add(o); }); // 水平灰卡与白卡，量标尺用
if (P.has('dof')) Object.assign(sky.dof, { on: 1, dist: num('dof', 8), range: num('dofr', 3) });
b.onFrame((f) => sky.update(env, f));
const w = globalThis as unknown as Record<string, unknown>; w.__sky = sky;
// 定格闪电：先跑到回击最亮的一瞬
if (P.has('bolt')) { let k = 0; b.onFrame(() => { if (k++ === 0) sky.bolt(...(P.has('bx') ? [num('bx', 0), num('bz', -900)] as const : [-Math.sin(yaw - 0.16) * 1100, -Math.cos(yaw - 0.16) * 1100] as const)); }); }
if (P.has('envi')) engine.addPre(41, () => { engine.scene.environmentIntensity *= num('envi', 1); }); // 量环境光占比：0 时阴影里剩下的就不是天给的
if (P.has('meteor')) { let k = 0; b.onFrame(() => { if (k++ === 0) sky.meteor(); }); }
w.__leak = () => { const st = () => { const i = engine.renderer.info; return [i.memory.textures, i.memory.geometries, i.programs?.length ?? 0]; }, o: unknown[] = []; for (let r = 0; r < 4; r++) { for (const q of ['low', 'high', 'mid'] as QualityLevel[]) { engine.setQuality(q); engine.renderScale = 0.6 + 0.1 * r; engine.resize(480 + r * 16, 270); engine.render(0.03); engine.render(0.03); } o.push(st()); } sky.dispose(); engine.render(0.03); o.push(['disposed', ...st()]); return o; };
// 把全景图与环境立方体读回 CPU，和 SkyLight 逐方向对账：灰卡不准时先看这里，别猜
w.__env = () => { const r = engine.renderer, hf = THREE.DataUtils.fromHalfFloat, pt = U.uSkyPano.value!.renderTarget as Parameters<typeof engine.renderer.readRenderTargetPixels>[0], W = pt.width, H = pt.height, a = new Uint16Array(W * H * 4); r.readRenderTargetPixels(pt, 0, 0, W, H, a); const lum3 = (x: number, y: number, z: number) => x * 0.2126 + y * 0.7152 + z * 0.0722; let sum = 0, cpu = 0, ws = 0; const rows: string[] = [];
  for (let j = 0; j < H; j++) { const v = (j + 0.5) / H, el = (0.35 * v + 0.65 * v * v) * Math.PI / 2, y = Math.sin(el), c = Math.cos(el), dw = y * c * (0.35 + 1.3 * v); let g = 0, p = 0; for (let i = 0; i < W; i += 16) { const az = ((i + 0.5) / W - 0.5) * 2 * Math.PI, o = (j * W + i) * 4, L = sky.light!.at([Math.cos(az) * c, y, Math.sin(az) * c]); g += lum3(hf(a[o]!), hf(a[o + 1]!), hf(a[o + 2]!)); p += lum3(L[0], L[1], L[2]); } const n = W / 16; sum += g / n * dw; cpu += p / n * dw; ws += dw; if (j % 32 === 8) rows.push(`${(el * 57.3).toFixed(0)}° ${(g / n).toFixed(3)}/${(p / n).toFixed(3)}`); }
  return { gpu: +(sum / ws).toFixed(3), cpu: +(cpu / ws).toFixed(3), envI: +engine.scene.environmentIntensity.toFixed(3), amb: U.uSkyAmb.value.toArray().map((v) => +v.toFixed(3)), rows }; };
if (P.has('run')) (w.__frames as (n: number, d: number) => void)(Math.round(num('run', 1) * 30), 1 / 30);
b.ready();
