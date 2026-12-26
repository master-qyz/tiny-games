// 引擎自检页，也是最小示例：每个渲染模块照前半段建自己的 dev/<模块>.html + .ts。
// 参数：scene=cascade 一排柱子看各级阴影交接；scene=move 会动的物体、发光带与细线看拖影（pan=1 镜头横移）；scene=night 局部灯与平面反射；不填为默认小景。
import type * as T3 from 'three';
import { bench, num, P, stubSky } from './harness';
import { GLSL_CRISP, GLSL_LIGHTS, GLSL_PLANAR, GLSL_SKYPANO, LAYER, patchMaterial, setLayer, U } from '../src/render/shared';
const b = bench(), { THREE, engine } = b, kind = P.get('scene') ?? '', night = kind === 'night';
stubSky(engine);
const std = (c: number, rough = 0.8, o = {}) => patchMaterial(new THREE.MeshStandardMaterial({ color: c, roughness: rough }), o);
const put = <T extends T3.Object3D>(o: T, x: number, y: number, z: number, cast = true): T => { o.position.set(x, y, z); o.traverse((m) => { m.castShadow = cast; m.receiveShadow = true; }); engine.scene.add(o); return o; };
const ground = night ? null : put(new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), std(0x8fa8a0)), 0, 0, 0, false); void ground;

if (kind === 'cascade') {
  const g = new THREE.BoxGeometry(1, 1, 1), m = std(0xe8a06a);
  for (let i = 0; i < 26; i++) { const d = 4 * 1.24 ** i, s = 0.35 + d * 0.035, o = put(new THREE.Mesh(g, m), (i % 2 ? 1 : -1) * (2 + d * 0.22), s * 1.6, 20 - d); o.scale.set(s, s * 3.2, s); }
  const k = put(new THREE.Mesh(new THREE.TorusKnotGeometry(1.2, 0.4, 160, 24), std(0xff6b57, 0.5, { react: 0.5 })), 0, 2.4, 14); b.onFrame((f) => { k.rotation.y = f.t; });
} else if (kind === 'move') {
  const ball = put(new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), std(0xff6b57, 0.4, { react: 0.5, gloss: true })), 0, 2, 6), bar = put(new THREE.Mesh(new THREE.BoxGeometry(3, 0.12, 0.12), std(0x101820, 0.4, { react: 0.5, fragEmissive: 'totalEmissiveRadiance += vec3(0.2, 3.0, 2.4);' })), 0, 4, 6);
  for (let i = 0; i < 24; i++) put(new THREE.Mesh(new THREE.BoxGeometry(0.06, 6, 0.06), std(0x334455)), -12 + i, 3, -4);
  const line = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { ...U }, vertexShader: 'uniform vec2 uRes; uniform float uTime; varying float vS; void main(){ vec4 a = projectionMatrix * viewMatrix * vec4(-9.0, 1.0, 9.0, 1.0), c = projectionMatrix * viewMatrix * vec4(8.0, 6.5, -8.0, 1.0), p = mix(a, c, uv.x); vec2 d = normalize((c.xy / c.w - a.xy / a.w) * uRes); p.xy += (vec2(-d.y, d.x) * (position.y * 5.0) + vec2(0.0, sin(uv.x * 40.0 + uTime * 30.0))) * 2.0 / uRes * p.w; vS = position.y * 5.0; gl_Position = p; }', fragmentShader: `varying float vS; ${GLSL_CRISP} void main(){ float k = smoothstep(2.5, 0.5, abs(vS) + 0.0); k = 1.0 - smoothstep(0.4, 1.6, abs(vS)); gl_FragColor = vec4(vec3(0.6, 3.5, 2.6) , k * crispVis(gl_FragCoord.z, 0.1)); }` }));
  line.frustumCulled = false; engine.scene.add(setLayer(line, LAYER.CRISP));
  b.onFrame((f) => { ball.position.x = Math.sin(f.t * 1.4) * 6; bar.position.set(Math.cos(f.t * 1.4) * 5, 4 + Math.sin(f.t * 3) * 0.6, 7); bar.rotation.z = f.t * 1.2; if (P.has('pan')) { engine.camera.position.x = f.t * num('pan', 3) - 15; engine.camera.lookAt(engine.camera.position.x, 2, 0); } });
} else if (night) {
  U.uSunCol.value.set(0.05, 0.075, 0.12); U.uSkyAmb.value.set(0.01, 0.018, 0.04); U.uGndAmb.value.set(0.005, 0.008, 0.015); U.uNight.value = 1; engine.scene.environment = null; engine.final.adapt = 2.4; for (const o of engine.scene.children) if ((o as T3.Mesh).isMesh) o.visible = false;
  const cols: [number, number, number][] = [[1, 0.17, 0.84], [0.1, 0.89, 1], [1, 0.7, 0.35], [0.96, 1, 0.24]];
  for (let i = 0; i < 12; i++) { const c = cols[i % 4]!, x = (i - 5.5) * 9, z = -20 - (i % 3) * 14, h = 8 + (i * 7) % 11; put(new THREE.Mesh(new THREE.BoxGeometry(6, h, 5), std(0x3a4660)), x, h / 2 + 0.4, z); put(new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.3, 0.2), std(0x000000, 1, { fragEmissive: `totalEmissiveRadiance += vec3(${c.map((v) => (v * 7).toFixed(2)).join(',')});` })), x, h * 0.7 + 0.5, z + 2.7); engine.lights.add({ x, y: h * 0.7 + 0.5, z: z + 4, r: 22, col: [c[0] * 16, c[1] * 16, c[2] * 16], beat: 1 }); }
  put(new THREE.Mesh(new THREE.SphereGeometry(1.2, 48, 24), std(0xf4f0e8, 0.25, { gloss: true, rim: 0.6, wrap: 0.25 })), 0, 1.6, 6); engine.lights.add({ x: 3, y: 3.4, z: 4, r: 9, col: [9, 6, 2.6], prio: 2 }); engine.planar.on = P.get('planar') === '0' ? 0 : 1;
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: { ...U }, vertexShader: 'varying vec3 p; void main(){ p = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }', fragmentShader: `varying vec3 p; uniform vec3 uCam; uniform float uTime; ${GLSL_LIGHTS}${GLSL_PLANAR}${GLSL_SKYPANO} void main(){ vec3 v = normalize(uCam - p); vec2 q = p.xz; vec3 n = normalize(vec3(sin(q.x * 1.9 + uTime) * 0.05 + sin(q.y * 3.1 + q.x + uTime * 1.7) * 0.05, 1.0, cos(q.y * 2.3 - uTime * 1.3) * 0.07 + sin(q.x * 4.0 - q.y * 2.0) * 0.03)); float f = 0.02 + 0.98 * pow(1.0 - max(dot(n, v), 0.0), 5.0); vec4 r = planar(p, n); gl_FragColor = vec4(vec3(0.002, 0.006, 0.02) + mix(vec3(0.01, 0.018, 0.04), r.rgb, r.a) * f + waterLightSpec(p, n, v, f, length(fwidth(p))), 0.35); }` }));
  engine.scene.add(setLayer(sea, LAYER.WATER));
} else {
  const o = put(new THREE.Mesh(new THREE.TorusKnotGeometry(4, 1.4, 160, 24), std(0xc8a878, 0.8, { wet: true, caustics: true, react: 0.5 })), 0, 5, 0); b.onFrame((f) => { o.rotation.y = f.t; });
}
b.ready();
