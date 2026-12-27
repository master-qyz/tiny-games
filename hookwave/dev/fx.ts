// 特效预览。?id=thunder.burst&k=0.4 定格；ks=0.1,0.3,0.6 一排多个时刻；ids=a,b,c 一次多种；cols=列数 gap=间距 v=强度 under=1 水下 cam=远近
// 其余：atlas=1 图集；拼图 props=1 物件；life=1 或 birds,whale 活物；status=1 状态循环；lens=1 镜头水珠（见 fx.sheet.ts）
import * as THREE from 'three';
import { bench, num, P, region, stubSky } from './harness';
import { U, LAYER } from '../src/render/shared';
import { createAtlas, TEX_N } from '../src/render/fx/atlas';
import { createFx } from '../src/render/fx/index';
import { fxSheet } from './fx.sheet';
import { createSky } from '../src/render/sky/index';
import { createOcean } from '../src/render/ocean/index';
import { sunMoon, weatherLook } from '../src/world/env';
const b = bench(), { engine } = b;
const W = globalThis as unknown as Record<string, unknown>;

// ── 假海：几条正弦波，JS 与 GLSL 同式 ──
const amp = num('amp', 0.18), WV = [[0.9, 0.44, 0.21, 1], [-0.5, 0.87, 0.47, 0.42], [0.3, -0.95, 0.93, 0.2], [1, 0.1, 1.7, 0.09]];
const heightAt = (x: number, z: number) => { let h = 0; for (const [a, c, k, m] of WV) h += Math.sin((x * a! + z * c!) * k! + engine.time * Math.sqrt(9.8 * k!)) * m! * amp; return h; };
function stubSea() {
  const g = new THREE.PlaneGeometry(P.has('life') ? 900 : 260, P.has('life') ? 900 : 260, 300, 300).rotateX(-Math.PI / 2), wave = `float H(vec2 p){ float h = 0.0; ${WV.map(([a, c, k, m]) => `h += sin((p.x*${a!.toFixed(3)}+p.y*${c!.toFixed(3)})*${k!.toFixed(3)}+uTime*${Math.sqrt(9.8 * k!).toFixed(5)})*${(m! * amp).toFixed(5)};`).join('')} return h; }`;
  const m = new THREE.ShaderMaterial({ uniforms: U, transparent: false, vertexShader: `uniform float uTime; varying vec3 w; ${wave} void main(){ vec4 q = modelMatrix * vec4(position, 1.0); q.y = H(q.xz); w = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }`, fragmentShader: `varying vec3 w; uniform float uTime, uNear, uFar; uniform vec3 uCam, uSunDir, uSunCol, uSkyAmb, uAbsorb, uScatter; uniform sampler2D uSceneCol, uSceneDepth; uniform vec2 uRes; ${wave}
    float n2(vec2 p){ return sin(p.x*3.1+uTime*2.0+sin(p.y*2.3))*0.5+sin(p.y*4.3-uTime*2.6+sin(p.x*3.7))*0.5+sin((p.x+p.y)*9.0+uTime*4.0)*0.25; }
    void main(){ float e = 0.12; vec3 n = normalize(vec3(H(w.xz-vec2(e,0))-H(w.xz+vec2(e,0)) + (n2(w.xz-vec2(e,0))-n2(w.xz+vec2(e,0)))*0.012, 2.0*e, H(w.xz-vec2(0,e))-H(w.xz+vec2(0,e)) + (n2(w.xz-vec2(0,e))-n2(w.xz+vec2(0,e)))*0.012));
      vec3 v = normalize(w - uCam); vec2 uv = gl_FragCoord.xy / uRes + n.xz * 0.04; float d = texture2D(uSceneDepth, uv).r, z = uNear*uFar/(uFar-d*(uFar-uNear)), th = clamp((z - gl_FragCoord.z*0.0 - (uNear*uFar/(uFar-gl_FragCoord.z*(uFar-uNear)))) , 0.0, 60.0);
      vec3 tr = exp(-uAbsorb * th), c = texture2D(uSceneCol, uv).rgb * tr + uScatter * (uSunCol * 0.5 + uSkyAmb) * (1.0 - tr); vec3 r = reflect(v, n); r.y = abs(r.y); float f = 0.02 + 0.98 * pow(1.0 - max(dot(n, -v), 0.0), 5.0); vec3 sky = mix(vec3(0.72,0.82,0.9), vec3(0.16,0.36,0.72), pow(r.y, 0.45)) * (uSkyAmb.g / 0.47); gl_FragColor = vec4(mix(c, sky, f) + uSunCol * min(pow(max(dot(r, uSunDir), 0.0), 900.0) * 3.0, 1.0) * 0.006, 1.0); }` });
  const o = new THREE.Mesh(g, m); o.layers.set(LAYER.WATER); o.frustumCulled = false; o.name = 'stub'; engine.scene.add(o);
  const bed = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xb9a67c, roughness: 1 })); bed.position.y = -(P.has('real') ? region.seabed.depth : num('bed', 14)); (bed.material as THREE.MeshStandardMaterial).color.setRGB(...region.seabed.color); engine.scene.add(bed);
}
if (P.has('atlas')) {
  const a = createAtlas(engine.renderer, 256), m = new THREE.ShaderMaterial({ uniforms: { t: { value: a.texture } }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: `varying vec2 v; uniform sampler2DArray t; void main(){ vec2 g = vec2(10.0, 4.0), q = v * g; float i = floor(q.x) + floor(q.y) * g.x; vec4 s = texture(t, vec3(fract(q), i)); vec3 c = i < ${TEX_N}.0 ? s.r * mix(vec3(0.15, 0.3, 0.5), vec3(1.0, 0.95, 0.85), s.g) + vec3(1.0, 0.4, 0.1) * s.a * s.r * 0.25 : vec3(0.0); vec2 e = step(vec2(0.01), fract(q)); gl_FragColor = vec4(c * 0.8 + 0.02 + (1.0 - e.x * e.y) * 0.1, 1.0); }` });
  const o = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); o.frustumCulled = false; engine.scene.add(o); b.ready();
} else main();

function night() { U.uNight.value = 1; U.uSunCol.value.set(0.32, 0.4, 0.55); U.uSkyAmb.value.set(0.035, 0.05, 0.085); U.uGndAmb.value.set(0.02, 0.026, 0.035); U.uFogCol.value.set(0.03, 0.045, 0.08); U.uFogSun.value.set(0.06, 0.08, 0.12); engine.scene.environment = null; }
function main() {
  const sky = stubSky(engine, new THREE.Vector3(num('sx', -0.35), num('sy', 0.5), num('sz', -0.6)).normalize()); // 略逆光，水雾才透亮
  U.uAbsorb.value.set(...region.sea.absorb); U.uScatter.value.set(...region.sea.scatter); U.uWind.value.set(num('wx', 2), num('wz', 0.5)); stubSea();
  if (P.has('night')) { night(); (sky.material as THREE.ShaderMaterial).fragmentShader = 'varying vec3 d; void main(){ vec3 r = normalize(d); gl_FragColor = vec4(mix(vec3(0.03,0.05,0.09), vec3(0.004,0.008,0.02), pow(max(r.y, 0.0), 0.5)), 1.0); }'; }
  if (P.has('real')) { // 真天真海：贴纸与光的亮度只有在真曝光下才算数
    sky.removeFromParent(); const rs2 = createSky(engine), oc = createOcean(engine), sm = sunMoon(region.id, num('t', 9.5), 3); b.env.time = num('t', 9.5); b.env.sunDir = sm.sun; b.env.moonDir = sm.moon; Object.assign(b.env, weatherLook('clear', region)); rs2.setLook(region.sky); oc.setLook(region.sea, region.seabed.depth);
    const fx = createFx(engine, 2); fx.setSea(oc, region.sea); let n = 0; const step = () => { const f = { t: engine.time, dt: 1 / 30, camera: engine.camera, frame: n++ }; rs2.update(b.env, f); oc.update(b.env, f); }; for (const o of [...engine.scene.children]) if (o.name === 'stub') o.removeFromParent();
    for (let i = 0; i < 6; i++) { step(); engine.render(1 / 30); } fxSheet(engine, b.env, fx, (x, z) => oc.heightAt(x, z), step); b.ready(); return; }
  if (['props', 'life', 'status', 'lens', 'cells'].some((k) => P.has(k))) { const fx = createFx(engine, 2); fx.setSea({ heightAt }, region.sea); fxSheet(engine, b.env, fx, heightAt); b.ready(); return; }
    const FORMS = 'burst,ring,beam,rain,field,shield,trail,mark,shatter,chain', ids = (P.get('elem') ? P.get('elem')!.split(',').flatMap((e) => (P.get('forms') ?? FORMS).split(',').map((f) => `${e}.${f}`)) : (P.get('ids') ?? P.get('id') ?? 'splash').split(',')), ks = (P.get('ks') ?? P.get('k') ?? '')
    .split(',').filter(Boolean).map(Number), vs = (P.get('v') ?? '1').split(',').map(Number);
  const KD: Record<string, number> = { burst: 0.14, ring: 0.3, beam: 0.18, rain: 0.8, field: 1.4, shield: 0.7, trail: 0.24, mark: 0.7, shatter: 0.22, chain: 0.3 }; // 各形最有代表性的时刻
  const cells: { id: string; k: number; v: number }[] = []; for (const id of ids) for (const v of vs) for (const k of ks.length ? ks : [KD[id.split('.')[1] ?? ''] ?? 0.35]) cells.push({ id, k, v });
  const cols = num('cols', Math.min(cells.length, ids.length > 1 ? 5 : Math.max(1, ks.length))), rows = Math.ceil(cells.length / cols), gap = num('gap', 7), gz = num('gz', gap * 1.15), y = num('y', P.has('under') ? -2 : 0.6);
  const cam = engine.camera, tn = Math.tan((cam.fov * Math.PI) / 360), far = Math.max((cols * gap) / (2 * tn * cam.aspect), (rows * gz * (rows > 1 ? 0.8 : 0.55)) / (2 * tn)) * num('dist', rows > 1 ? 1.14 : 1.02), el = num('el', rows > 1 ? 0.62 : 0.3);
  if (!P.has('cz')) { cam.position.set(num('cx', 0), far * Math.sin(el) + num('ly', gap * 0.16), far * Math.cos(el) + (rows - 1) * gz * 0.12); cam.lookAt(0, num('ly', gap * 0.16), 0); }
  const fx = createFx(engine, cells.length > 3 ? 4 : 1); fx.setSea({ heightAt }, region.sea);
  const T = engine.time, all: { t: number; f: () => void }[] = [];
  cells.forEach((c, i) => { const x: number = ((i % cols) - (cols - 1) / 2) * gap, z = (Math.floor(i / cols) - (rows - 1) / 2) * gz, at = new THREE.Vector3(x, y, z); all.push({ t: T - c.k, f: () => fx.play(c.id, at.clone().setY(y + heightAt(x, z)), { v: c.v, to: P.has('to') || /beam|chain|trail/.test(c.id) ? at.clone().add(new THREE.Vector3(gap * 0.36, 0.3, 0)).setX(x + gap * 0.36) : undefined, dir: P.has('dx') ? new THREE.Vector3(num('dx', 0), 0, num('dz', 0)) : undefined }) });
    if (P.has('tag') || ids.length > 1) { const p = at.clone().setY(0).add(new THREE.Vector3(0, 0, gz * 0.2)).project(cam), e = document.createElement('div'); e.className = 'tag'; e.textContent = `${c.id} ${c.k}`; e.style.left = (p.x * 0.5 + 0.5) * 100 + '%'; e.style.top = (0.5 - p.y * 0.5) * 100 + '%'; document.body.append(e); } });
  // 先把时间倒回去逐步推进到定格时刻，再开始出图
  all.sort((p, q) => p.t - q.t); let t = Math.min(T, all[0]!.t); const dt = 1 / 60; cam.updateMatrixWorld(); U.uCam.value.copy(cam.position); fx.update({ t: t - dt, dt, camera: cam, frame: 0 });
  for (; t < T - 1e-6; t += dt) { engine.time = t; while (all[0] && all[0].t <= t + 1e-6) all.shift()!.f(); fx.update({ t, dt, camera: cam, frame: 0 }); }
  engine.time = T; for (const a of all) a.f(); fx.update({ t: T, dt: 0, camera: cam, frame: 0 }); b.onFrame((f) => fx.update(f)); W.__fx = fx; b.ready();
}
