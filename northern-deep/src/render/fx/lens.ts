// 镜头水珠：把水珠的法线画进小图，再用一道全屏合成折射画面。没有水时整道跳过，零开销。
import * as THREE from 'three';
import type { Engine, FrameInfo } from '../engine';
import { U } from '../shared';
import { rnd, rr, rs } from './core';

export interface Lens {
  /** 大浪拍来、近处炸开：v 0..1 */ hit(v: number): void;
  /** 雨势 0..1，每帧写（建议 env.rain × 镜头朝上或迎风的程度） */ rain: number;
  /** 出水一瞬的水膜；相机穿过水面时会自动触发 */ film(v?: number): void;
  setReduced(on: boolean): void; update(f: FrameInfo): void; clear(): void; dispose(): void;
}
interface Bead { x: number; y: number; r: number; v: number; t: number; life: number; sl: number; w: number; run: boolean }
const N = 56;
export function createLens(engine: Engine): Lens {
  const list: Bead[] = []; let film = 0, reduced = false, was = 0, first = true, owed = 0;
  const geo = new THREE.InstancedBufferGeometry(), pl = new THREE.PlaneGeometry(2, 2); geo.index = pl.index; geo.setAttribute('position', pl.getAttribute('position'));
  const a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), b = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); a.setUsage(THREE.DynamicDrawUsage); b.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aA', a); geo.setAttribute('aB', b);
  const asp = { value: 1 }, drops = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, uniforms: { uAsp: asp },
    vertexShader: 'attribute vec4 aA, aB; uniform float uAsp; varying vec2 q; varying vec4 b; void main(){ q = position.xy; b = aB; gl_Position = vec4(aA.xy + position.xy * vec2(aA.z / uAsp, aA.w), 0.0, 1.0); }',
    // 水滴：下端圆头，上端拖尾收窄。输出 xy 折射方向、z 厚度、a 覆盖；b = 种子 头部占高 透明
    fragmentShader: 'varying vec2 q; varying vec4 b; void main(){ float hc = b.y - 1.0, u = q.y > hc ? (q.y - hc) / max(1.0 - hc, 0.01) : (q.y - hc) / b.y; vec2 c = vec2(q.x / (q.y > hc ? mix(1.0, 0.3, u * (1.0 - b.y)) : 1.0), u); float th = atan(c.y, c.x), r = length(c) * (1.0 + 0.05 * sin(th * 2.0 + b.x) + 0.035 * sin(th * 3.0 + b.x * 2.3)) * 1.08; float m = 1.0 - smoothstep(0.84, 1.0, r); if (m < 0.01) discard; gl_FragColor = vec4(c * r * 0.5 + 0.5, sqrt(max(1.0 - r * r, 0.0)), m * b.z); }' });
  const scene = new THREE.Scene(), mesh = new THREE.Mesh(geo, drops), cam = new THREE.Camera(); mesh.frustumCulled = false; scene.add(mesh); let rt: THREE.WebGLRenderTarget | null = null;
  const comp = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { a: { value: null }, n: { value: null }, uFilm: { value: 0 }, uTime: U.uTime, uSkyAmb: U.uSkyAmb, uRes: U.uRes }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `varying vec2 v; uniform sampler2D a, n; uniform float uFilm, uTime; uniform vec3 uSkyAmb; uniform vec2 uRes;
    float vn(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); vec4 h = fract(sin(vec4(dot(i, vec2(12.9, 78.2)), dot(i + vec2(1, 0), vec2(12.9, 78.2)), dot(i + vec2(0, 1), vec2(12.9, 78.2)), dot(i + 1.0, vec2(12.9, 78.2)))) * 43758.5); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }
    void main() { vec2 uv = v; float shade = 1.0; vec3 add = vec3(0.0);
      if (uFilm > 0.003) { vec2 p = v * vec2(uRes.x / uRes.y, 1.0); float e = 0.02, t = uTime * 1.4; vec2 k = vec2(p.x * 7.0 + 0.7 * vn(p * 5.0), p.y * 1.8 + t); float h = vn(k) + 0.5 * vn(k * 2.3), hx = vn(k + vec2(7.0 * e, 0.0)) + 0.5 * vn(k * 2.3 + vec2(16.0 * e, 0.0)), hy = vn(k + vec2(0.0, 1.8 * e)) + 0.5 * vn(k * 2.3 + vec2(0.0, 4.0 * e)); float m = smoothstep(1.5 - uFilm * 1.7, 1.9 - uFilm * 1.7, h + 0.25 * (1.0 - v.y)); uv += vec2(hx - h, hy - h) * 0.085 * m; add += uSkyAmb * 0.05 * m; }
      vec4 d = texture2D(n, v); if (d.a > 0.01) { vec2 g = (d.xy - 0.5) * 2.0; uv = mix(uv, v - g * (0.05 + 0.1 * length(g)), d.a); float ed = smoothstep(0.55, 0.0, d.z); shade = 1.0 - 0.26 * ed * d.a; add += uSkyAmb * d.a * (smoothstep(0.75, 0.95, dot(normalize(vec3(g, d.z + 0.2)), normalize(vec3(-0.5, 0.65, 0.6)))) * 1.1 + 0.12 * smoothstep(0.3, 1.0, g.y)); }
      vec4 c = texture2D(a, clamp(uv, 0.001, 0.999)); gl_FragColor = vec4(c.rgb * shade + add, c.a); }` });
  const on = () => !reduced && (list.length > 0 || film > 0.01);
  const off = engine.addPost(30, (c) => {
    const w = Math.max(2, Math.round(c.src.width / 3)), h = Math.max(2, Math.round(c.src.height / 3)), r = engine.renderer; if (!rt || rt.width !== w || rt.height !== h) { rt?.dispose(); rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, colorSpace: THREE.LinearSRGBColorSpace }); }
    asp.value = c.src.width / c.src.height; geo.instanceCount = list.length; const pc = r.getClearColor(new THREE.Color()), pa = r.getClearAlpha(); r.setRenderTarget(rt); r.setClearColor(0x808000, 0); r.clear(true, false, false); if (list.length) r.render(scene, cam); r.setClearColor(pc, pa);
    comp.uniforms.a!.value = c.src.texture; comp.uniforms.n!.value = rt.texture; comp.uniforms.uFilm!.value = film; r.setRenderTarget(c.dst); c.quad.material = comp; c.quad.render(r);
  }, on);
  const put = (r: number, o: Partial<Bead> = {}) => { if (list.length >= N) list.shift(); list.push({ x: rs() * 1.05, y: rs() * 1.05, r, v: 0, t: 0, life: rr(1.6, 4.2), sl: 0, w: rnd() * 9, run: r > 0.042 && rnd() < 0.6, ...o }); };
  const L: Lens = {
    rain: 0, setReduced(v) { reduced = v; if (v) L.clear(); },
    hit(v) { if (reduced) return; const n = Math.round((6 + 26 * v) * Math.min(1, engine.q.fx + 0.3)); for (let i = 0; i < n; i++) put(0.012 + 0.075 * Math.pow(rnd(), 2.6) * (0.6 + 0.7 * v), { life: rr(1, 3.2) }); if (v > 0.65) film = Math.max(film, v * 0.5); },
    film(v = 1) { if (!reduced) { film = Math.max(film, v); L.hit(0.7 * v); } },
    update(f) {
      const dt = Math.min(0.05, Math.max(0, f.dt)), under = U.uUnder.value; if (!first && was > 0.5 && under <= 0.5) L.film(1); if (under > 0.5) { list.length = 0; film = 0; } was = under; first = false;
      film = film > 0.01 ? film * Math.exp(-dt * 1.7) : 0; if (!reduced && L.rain > 0.02 && under < 0.5) { owed += dt * 9 * L.rain * engine.q.fx; while (owed > 1) { owed--; put(0.01 + 0.04 * Math.pow(rnd(), 2.4)); } }
      let m = 0; for (const d of list) { d.t += dt; if (d.t > d.life || d.y < -1.2) continue; if (d.run) { d.v += (0.55 * (0.5 + 0.5 * Math.sin(d.w + d.t * 5)) + 9 * d.r - d.v) * Math.min(1, dt * 3); d.y -= d.v * dt; d.x += Math.sin(d.w + d.y * 9) * d.v * dt * 0.09; d.sl = Math.min(0.62, d.sl + d.v * dt * 1.6); d.r *= 1 - dt * 0.18; } list[m++] = d; } list.length = m;
      for (let i = 0; i < m; i++) { const d = list[i]!, k = Math.min(1, d.t * 14) * Math.min(1, (d.life - d.t) * 2.5), st = 1 + d.sl * 2.6; a.setXYZW(i, d.x, d.y + d.r * (st - 1), d.r * (1 - 0.25 * d.sl) * (0.7 + 0.3 * Math.min(1, d.t * 14)), d.r * st); b.setXYZW(i, d.w, 1 / st, k, 0); } if (m) { a.needsUpdate = b.needsUpdate = true; }
    },
    clear() { list.length = 0; film = 0; }, dispose() { off(); rt?.dispose(); geo.dispose(); drops.dispose(); comp.dispose(); },
  };
  return L;
}
