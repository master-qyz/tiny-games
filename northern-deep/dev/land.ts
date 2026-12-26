// 地形开发页。r=海域 isl=岛 id view=boat|top|low|reef|under h=眼高 d=距离倍率 a=方位偏移（弧度） parts=0 worker=0 ocean=1 sky=1 wet snow ash night flags=a,b
import { bench, num, P, region, stubSky } from './harness';
import { buildLand } from '../src/render/land/index';
import { LAYER, U } from '../src/render/shared';
import { harborPad } from '../src/render/land/api';
const b = bench(), { THREE, engine, env } = b, cam = engine.camera;
const el = Math.max(0.08, env.sunDir[1]), sunV = new THREE.Vector3(env.sunDir[0], el, env.sunDir[2]).normalize(), dark = P.has('night') || (region.sky.lockTime !== undefined && region.id !== 'tianhai');
interface Oc { setLook(a: unknown, b: number): void; setShore(t: unknown, b: unknown, h: unknown): void; update(e: unknown, f: unknown): void } interface Sk { setLook(a: unknown): void; update(e: unknown, f: unknown): void }
const find = async <T>(g: Record<string, () => Promise<unknown>>, k: string) => { const f = Object.values(g)[0]; return f ? (((await f()) as Record<string, unknown>)[k] as T) : null; };
let sky: Sk | null = null, ocean: Oc | null = null;
if (P.has('sky')) { const mk = await find<(e: unknown) => Sk>(import.meta.glob('../src/render/sky/index.ts'), 'createSky'); if (mk) { sky = mk(engine); sky.setLook(region.sky); } }
if (!sky) { const dome = stubSky(engine, sunV); const hz = region.sky.hazeColor; U.uFogCol.value.set(...hz); U.uFogDen.value = region.sky.hazeDensity * 0.7;
  if (dark) { U.uSunCol.value.set(0.22, 0.27, 0.38); U.uSkyAmb.value.set(0.03, 0.045, 0.08); U.uGndAmb.value.set(0.01, 0.015, 0.03); U.uNight.value = 1; engine.scene.environment = null; const m = dome.material as import('three').ShaderMaterial; m.fragmentShader = 'varying vec3 d; uniform vec3 s; void main(){ vec3 r = normalize(d); vec3 c = mix(vec3(0.03,0.05,0.1), vec3(0.006,0.01,0.03), pow(max(r.y,0.0),0.5)); float k = max(dot(r,s),0.0); c += vec3(0.5,0.6,0.8)*(pow(k,40.0)*0.1+pow(k,3000.0)*4.0); gl_FragColor = vec4(c,1.0); }'; m.needsUpdate = true; } }
U.uAbsorb.value.set(...region.sea.absorb); U.uScatter.value.set(...region.sea.scatter); U.uClarity.value = region.sea.clarity;
U.uWet.value = num('wet', 0); U.uSnow.value = num('snow', 0); U.uAsh.value = num('ash', 0); U.uWind.value.set(3, 2);
const t0 = performance.now(), marks: number[] = [], land = await buildLand(engine, region, Object.fromEntries((P.get('flags') ?? 'home_north').split(',').map((k) => [k, 1])), (k) => marks.push(k), { parts: P.get('parts') !== '0', worker: P.get('worker') !== '0' }), ms = performance.now() - t0;
engine.scene.add(land.group);
if (P.has('ocean')) { const mk = await find<(e: unknown) => Oc>(import.meta.glob('../src/render/ocean/index.ts'), 'createOcean'); if (mk) { ocean = mk(engine); ocean.setLook(region.sea, region.seabed.depth); ocean.setShore(land.heightTex, land.bounds, land.heightAt); } }
if (!ocean) { // 垫底水面：按水深吸收 + 菲涅尔 + 岸边细沫，只为看岛
  const cloud = region.sea.cloudSea ? 1 : 0, m = new THREE.ShaderMaterial({ uniforms: { ...U, uHT: { value: land.heightTex }, uHB: { value: new THREE.Vector3(land.bounds.x, land.bounds.z, land.bounds.size) }, uSunT: { value: null } }, depthWrite: true, transparent: false,
    vertexShader: 'varying vec3 w; void main(){ w = (modelMatrix*vec4(position,1.0)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(w,1.0); }',
    fragmentShader: `varying vec3 w; uniform sampler2D uSceneCol, uSceneDepth, uHT, uSunT; uniform vec3 uHB, uAbsorb, uScatter, uSunCol, uSkyAmb; uniform vec2 uRes; uniform float uNear, uFar, uTime, uNight, uUnder;
    uniform vec3 uCam, uSunDir, uFogCol, uFogSun; uniform float uFogDen, uFogHeight;
    float h(vec2 p){ vec3 a = fract(vec3(p.xyx)*0.1031); a += dot(a, a.yzx+33.33); return fract((a.x+a.y)*a.z); } float n(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.0),f.x),f.y); }
    float lin(float d){ return uNear*uFar/(uFar-d*(uFar-uNear)); }
    void main(){ vec2 sc = gl_FragCoord.xy/uRes; vec3 v = w-uCam; float l = length(v); v /= l; float fd = 1.0/(1.0+l*0.02);
      vec2 q = w.xz; vec2 g = vec2(n(q*0.5+uTime*0.5)-n(q*0.5+vec2(1.3,0.0)+uTime*0.5), n(q*0.5+7.0+uTime*0.4)-n(q*0.5+vec2(7.0,8.3)+uTime*0.4))*0.16*fd + vec2(n(q*0.09)-n(q*0.09+vec2(0.8,0.0)), n(q*0.09+3.0)-n(q*0.09+vec2(3.0,3.8)))*0.05; vec3 N = normalize(vec3(g.x,1.0,g.y)); if (uCam.y < 0.0) N = -N;
      float z0 = lin(gl_FragCoord.z), z1 = lin(texture2D(uSceneDepth, sc).r); vec2 off = N.xz*0.04*min(1.0,(z1-z0)*0.3); float z2 = lin(texture2D(uSceneDepth, sc+off).r); if (z2 > z0) z1 = z2; else off = vec2(0.0);
      float th = max(z1-z0,0.0)*l/z0; vec3 tr = exp(-uAbsorb*th); vec3 bed = texture2D(uSceneCol, sc+off).rgb; float dn = max(uSunDir.y,0.1);
      vec3 body = uScatter*(uSunCol*dn*0.32+uSkyAmb*0.8)*1.6; vec3 c = mix(body, bed, tr);
      vec3 R = reflect(v,N); R.y = abs(R.y); vec3 sky = mix(uFogCol*mix(1.0,0.35,uNight), uNight>0.5?vec3(0.006,0.01,0.03):vec3(0.16,0.36,0.72), pow(R.y,0.45)); float F = 0.02+0.98*pow(1.0-max(dot(-v,N),0.0),5.0); if (uCam.y < 0.0) F *= 0.4;
      float ss = pow(max(dot(R,uSunDir),0.0), 900.0)*30.0; c = mix(c, sky + uSunCol*0.3*ss, F);
      vec2 hg = texture2D(uHT, (w.xz-uHB.xy)/uHB.z).rg; float d = max(-hg.r, 0.0); float fo = smoothstep(0.55,0.85, n(q*0.9+uTime*0.3)*0.5+n(q*2.7)*0.35 + 0.5*exp(-d*2.2) ) * exp(-d*1.6) * (1.0-float(${cloud})); c = mix(c, uSunCol*0.22+uSkyAmb*0.5, fo*0.8);
      if (${cloud}==1) { float cl = n(q*0.02+uTime*0.02)*0.5+n(q*0.06)*0.3+n(q*0.2)*0.2; c = mix(vec3(0.55,0.6,0.75), vec3(1.0,0.96,0.92), cl)*(uSunCol*0.24+uSkyAmb*0.35); }
      if (uCam.y > 0.0) { float t = 1.0-exp(-l*uFogDen); c = mix(c, mix(uFogCol, uFogSun, pow(max(dot(v,uSunDir),0.0),8.0)*0.7)*mix(1.0,0.35,uNight), t); }
      gl_FragColor = vec4(c,1.0); }`, side: THREE.DoubleSide });
  const o = new THREE.Mesh(new THREE.PlaneGeometry(16000, 16000, 1, 1).rotateX(-Math.PI / 2), m); o.layers.set(LAYER.WATER); if (!P.has('dry')) engine.scene.add(o);
  // 水下雾：没有海洋模块时顶一下
  const { FullScreenQuad } = await import('three/addons/postprocessing/Pass.js'); void FullScreenQuad; const fm = new THREE.ShaderMaterial({ uniforms: { ...U, a: { value: null }, dz: { value: null } }, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }', fragmentShader: 'varying vec2 vUv; uniform sampler2D a, dz; uniform vec3 uAbsorb,uScatter,uSunCol,uSkyAmb,uSunDir; uniform float uNear,uFar; void main(){ float d = texture2D(dz,vUv).r, z = uNear*uFar/(uFar-d*(uFar-uNear)); vec3 t = exp(-(uAbsorb*0.6+0.012)*min(z,400.0)); vec3 b = uScatter*(uSunCol*0.5+uSkyAmb)*1.7*mix(0.6,1.5,vUv.y); gl_FragColor = vec4(mix(b, texture2D(a,vUv).rgb, t),1.0); }', depthTest: false, depthWrite: false });
  engine.addPost(10, (c) => { fm.uniforms.a!.value = c.src.texture; fm.uniforms.dz!.value = c.depth; c.quad.material = fm; engine.renderer.setRenderTarget(c.dst); c.quad.render(engine.renderer); }, () => cam.position.y < 0);
}
// 镜头
const def = region.islands.find((d) => d.id === P.get('isl')) ?? region.islands[0]!, view = P.get('view') ?? 'boat', pad = harborPad(def), base = pad ? def.harbor!.angle + 0.42 : def.seed * 0.7, ang = base + num('a', 0);
if (view !== 'free') {
  const s = land.field.own.find((o) => o.id === def.id)!; let k = def.r * 0.4; while (land.field.sdfAt(def.x + Math.cos(ang) * k, def.z + Math.sin(ang) * k) < 0 || k < def.r * 0.8) k += 4; void s;
  const put = (d: number, h: number, ty: number, look = 0) => { const x = def.x + Math.cos(ang) * d, z = def.z + Math.sin(ang) * d; cam.position.set(x, h, z); cam.lookAt(def.x + Math.cos(ang) * look, ty, def.z + Math.sin(ang) * look); };
  if (view === 'boat') put(k + num('d', 0.75) * def.r, num('h', 4), num('ty', def.h * 0.3));
  else if (view === 'near') put(k + num('d', 26), num('h', 3.6), num('ty', 6), k * 0.5);
  else if (view === 'top') { put(def.r * num('d', 1.7), def.r * num('h', 1.35), 0, -def.r * 0.05); }
  else if (view === 'low') put(k + num('d', 60), num('h', 45), num('ty', 5), k * 0.3);
  else if (view === 'reef') { // 沿射线找到指定水深处，顺着等深线略朝岸看
    const dep = num('dep', 6); let q = k; while (q < k + 900 && land.heightAt(def.x + Math.cos(ang) * q, def.z + Math.sin(ang) * q) > -dep) q += 1; const x = def.x + Math.cos(ang) * q, z = def.z + Math.sin(ang) * q, y = land.heightAt(x, z) + num('h', 1.8), c = ang + num('b', 2.2), tx = x + Math.cos(c) * 14, tz = z + Math.sin(c) * 14; cam.position.set(x, Math.min(y, -0.6), z); cam.lookAt(tx, land.heightAt(tx, tz) + num('ty', 0.8), tz); }
}
cam.fov = num('fov', 50); cam.updateProjectionMatrix();
b.onFrame((f) => { sky?.update(env, f); ocean?.update(env, f); engine.setShadowFocus(cam.position.x - cam.matrixWorld.elements[8]! * 45, 0, cam.position.z - cam.matrixWorld.elements[10]! * 45, 60); if (cam.position.y < 0 && !ocean) U.uUnder.value = 1; land.update(env, f); });
Object.assign(globalThis as object, { __land: land, __ms: ms, __marks: marks });
b.ready();
