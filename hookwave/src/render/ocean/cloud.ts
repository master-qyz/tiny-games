// 天海：海面是一床翻涌的云。网格承担大尺度起伏，片元沿视线在云毯表层走几步密度积分，得到毛茸茸的边、自阴影与逆光银边。
import * as THREE from 'three';
import { GLSL_ATMOS } from '../shared';
import { GLSL_GRID } from './grid';
import { surfGlsl } from './surface';
import { GLSL_MEDIUM } from './water.glsl';
import { NOISE } from './textures';
import { Gpu, pass, rt, type Uni } from './gpu';

/** R 花椰菜状小团 G 大团 B 丝缕 A 细节 */
export function cloudTexture(g: Gpu, n: number): THREE.WebGLRenderTarget {
  const r = rt(n, n, { type: THREE.UnsignedByteType, repeat: true, mips: true, aniso: 4 });
  const m = pass(`${NOISE} uniform float uN; out vec4 o;
    float puff(vec2 u, int n, int s) { float d = wor(u, n, s, 0.92).x; return max(0.0, 1.0 - d * d * 1.25); }
    void main() { vec2 uv = gl_FragCoord.xy / uN, w = vec2(fbm(uv, 4, 3, 4), fbm(uv, 4, 9, 4)) - 0.5, w2 = vec2(fbm(uv, 11, 23, 3), fbm(uv, 11, 29, 3)) - 0.5; vec2 u = uv + w * 0.10, v = uv + w * 0.05 + w2 * 0.022;
      float a = puff(v, 6, 5), b = puff(v, 13, 15), c = puff(v + w2 * 0.01, 27, 25), d = puff(v, 55, 35); float small = a * 0.50 + b * 0.27 * (0.4 + 0.6 * a) + c * 0.15 + d * 0.08;
      float A = puff(u, 3, 45), B = puff(u, 7, 55); float big = A * 0.62 + B * 0.38 * (0.35 + 0.65 * A); o = vec4(small, big, fbm(uv + w * 0.2, 5, 65, 6), d * 0.6 + c * 0.4); }`, { uN: { value: n } });
  g.run(m, r); m.dispose(); return r;
}
const FIELD = /* glsl */ `
uniform sampler2D uCloudT; uniform vec4 uWnd, uHull; uniform float uTime;
/** 云絮相对基准面的高度。近处收敛，免得埋住船；远处堆成山 */
float puffH(vec2 p, float dist, float lod) { float far = smoothstep(30.0, 260.0, dist); vec2 d = uWnd.zw * 0.6; vec4 a = textureLod(uCloudT, (p - d) * 0.0043, max(0.0, lod - 1.0)), b = textureLod(uCloudT, (p - d * 1.35) * 0.0149 + 0.37, lod);
  float h = ((a.g - 0.56) * mix(4.2, 26.0, far) + (b.r - 0.56) * mix(4.6, 10.0, far) * (0.35 + 1.0 * a.g)) * mix(mix(0.12, 1.0, smoothstep(2.0, 20.0, dist)), 1.0, smoothstep(4.0, 11.0, uCam.y)); // 镜头贴着云面时把脚边的云团压平，免得一头扎进云里只剩一片空
  return mix(h, min(h, h * 0.28 - 0.4), uHull.w * (1.0 - smoothstep(uHull.z, uHull.z * 2.6, length(p - uHull.xy)))); } // 船把云压出一个浅窝：不走时没有航迹，云团会漫过船舷
`;
export function cloudMaterial(u: Uni, grid: Uni, tex: THREE.Texture, casc: number, steps: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { ...u, ...grid, uCloudT: { value: tex } },
    vertexShader: `precision highp float; precision highp int; precision highp sampler2DArray; uniform vec3 uCam; ${surfGlsl(casc)} ${GLSL_GRID} ${FIELD}
      varying vec3 vP; varying vec4 vQ; // vQ：未位移坐标 基准高 间距
      void main() { float sp; vec2 p = uCam.xz + gridPos(position.xy, sp), m, s; float A; vec3 d = surfDisp(p, 1e5, m, A, s); swell(p, sp, d, m); d *= A; d.y += featH(p); float dist = length(p - uCam.xz), base = d.y; vec2 q = p + d.xz;
        float lane = 0.0; if (uFldB.w > 0.0) { vec2 k = (p - uFldB.xy) * uFldB.z + 0.5, e = abs(k - 0.5); if (max(e.x, e.y) < 0.49) lane = textureLod(uFld, k, 0.0).b; }
        d.y += puffH(q, dist, log2(max(sp * 7.6, 1.0))) * (1.0 - 0.6 * lane) - lane * 0.8; vP = vec3(q.x, d.y, q.y); vQ = vec4(p, base, lane); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); gl_Position.z = min(gl_Position.z, gl_Position.w * 0.999999); }`,
    fragmentShader: `precision highp float; precision highp int; precision highp sampler2DArray; ${surfGlsl(casc)} ${GLSL_ATMOS} ${GLSL_MEDIUM} ${FIELD}
      uniform highp sampler2D uSceneDepth; uniform sampler2D uSceneCol, uBlue; uniform float uFrame, uMask; uniform mat4 uView; uniform vec2 uRes; uniform float uNear, uFar, uClip; varying vec3 vP; varying vec4 vQ;
      float linZ(float d) { float z = d * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
      void main() { vec3 toC = uCam - vP; float dist = length(toC); vec3 V = toC / dist; vec2 px = dFdx(vP.xz), py = dFdy(vP.xz); float foot = max(min(length(px), length(py)), max(length(px), length(py)) * 0.2), lod = log2(max(foot * 7.6, 1.0)); if (dist < uClip) discard;
        vec2 uv = gl_FragCoord.xy / uRes; vec3 fwd = -vec3(uView[0].z, uView[1].z, uView[2].z); float cf = max(dot(-V, fwd), 0.05), sd = linZ(textureLod(uSceneDepth, uv, 0.0).r) / cf; vec3 scene = textureLod(uSceneCol, uv, 0.0).rgb; if (!(scene.r + scene.g + scene.b < 1e5)) scene = vec3(0.0);
        float hd = length(vP.xz - uCam.xz), lane = vQ.w, far = smoothstep(30.0, 260.0, hd), band = mix(1.6, 7.0, far);
        // 法线：由云高差分得到，阳光方向再探两步做自阴影
        float e = max(0.9, foot * 1.3), h0 = puffH(vP.xz, hd, lod); vec2 g = vec2(puffH(vP.xz + vec2(e, 0.0), hd, lod) - h0, puffH(vP.xz + vec2(0.0, e), hd, lod) - h0) / e;
        float nk = 1.0 - smoothstep(60.0, 220.0, hd), de = max(0.8, foot * 1.3), dl = log2(max(foot * 16.0, 1.0)) + 1.0; vec2 dq = vP.xz * 0.031 + g * 0.03; float q0 = textureLod(uCloudT, dq, dl).r, relief = 0.5; // 近处再压一层三四米的小团：大起伏在脚边被压平了，不补就是一床雾
        if (nk > 0.0) { g += vec2(textureLod(uCloudT, dq + vec2(de * 0.031, 0.0), dl).r - q0, textureLod(uCloudT, dq + vec2(0.0, de * 0.031), dl).r - q0) / de * 1.5 * nk; relief = mix(0.5, smoothstep(0.3, 0.72, q0), nk); }
        vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
        vec2 sx = normalize(uSunDir.xz + 1e-4); float tanS = max(uSunDir.y, 0.06) / max(length(uSunDir.xz), 0.05), occ = 0.0; for (int i = 0; i < ${steps > 6 ? 4 : 3}; i++) { float s = band * (1.2 + 2.3 * float(i) * float(i + 1) * 0.5); occ += max(0.0, puffH(vP.xz + sx * s, hd, lod + float(i) * 0.7) - h0 - s * tanS) / (1.0 + 0.4 * float(i)); }
        float hug = uHull.w * (1.0 - smoothstep(uHull.z * 0.7, uHull.z * 1.7, length(vP.xz - uHull.xy))), sh = exp(-occ * 3.6 / band) * (1.0 - 0.45 * hug), NL = dot(N, uSunDir), c = dot(-V, uSunDir);
        // 表层密度积分
        float T = 1.0, t0 = -band / max(abs(V.y), 0.18) * 0.55, dt = band / max(abs(V.y), 0.18) * 1.5 / ${steps}.0, j = texelFetch(uBlue, (ivec2(gl_FragCoord.xy) + ivec2(uFrame * 5.0, uFrame * 7.0)) & 127, 0).r, dep = 0.0, w = 0.0; dt = min(dt, 14.0 + dist * 0.05); t0 = max(t0, -dist + uClip + 0.1);
        for (int i = 0; i < ${steps}; i++) { float t = t0 + dt * (float(i) + j); vec3 p = vP - V * t; float cut = clamp((sd - dist - t) / dt + 0.5, 0.0, 1.0); if (cut <= 0.0) break; float top = vQ.z + puffH(p.xz, hd, lod) * (1.0 - 0.6 * lane) - lane * 0.8, k = top - p.y + (textureLod(uCloudT, p.xz * 0.071 + uTime * 0.004, lod).a - 0.55) * band * 0.55, a = 1.0 - exp(-clamp(k / band * 2.2 + 0.12, 0.0, 3.0) * dt * cut * 1.15 / band); dep += T * a * max(k, 0.0); w += T * a; T *= 1.0 - a; if (T < 0.02) break; }
        if (sd > dist + t0 + dt * ${steps}.0) T *= 0.0; else T *= exp(-max(0.0, sd - dist) * 0.25);
        dep = w > 0.0 ? dep / w / band : 0.0; float crest = smoothstep(-0.9, 0.9, h0 / band), wrap = clamp(NL * 0.72 + 0.28, 0.0, 1.0), hg = 0.36 / pow(1.36 - 1.2 * c, 1.5);
        // 三种颜色分工：受光面暖白粉，背光面薰衣草，深谷天蓝；亮度跟着日月走，色相不变，所以什么时辰都是这片海
        vec3 sun = uSunCol * 0.318, amb = uSkyAmb; float lg = dot(sun, vec3(0.3, 0.5, 0.2)) * 0.42 + dot(amb, vec3(0.3, 0.5, 0.2)) * 0.95, k = clamp(wrap * mix(0.06, 1.0, sh) * mix(0.5, 1.12, crest) * mix(0.84, 1.16, relief), 0.0, 1.0);
        vec3 sn = mix(sun, vec3(dot(sun, vec3(0.3, 0.5, 0.2))), 0.62), lit = vec3(0.93, 0.75, 0.86) * (sn * 1.0 + vec3(dot(amb, vec3(0.3, 0.5, 0.2))) * 0.6), shade = mix(vec3(0.26, 0.36, 0.92), vec3(0.46, 0.37, 0.86), crest) * lg * mix(0.72, 1.1, crest * (0.4 + 0.6 * N.y));
        vec3 col = mix(shade * vec3(0.85, 0.79, 1.04), lit, k * k * (3.0 - 2.0 * k));
        col += uSunCol * hg * 0.16 * exp(-dep * 1.6) * mix(0.35, 1.0, sh) * (0.4 + 0.6 * crest); // 逆光时薄处透亮，勾出银边
        col += uSunCol * vec3(1.0, 0.5, 0.62) * 0.05 * (1.0 - sh) * crest; col *= 1.0 + 0.12 * lane;
        if (!gl_FrontFacing) { float lt = 1.0 - smoothstep(0.30, 0.66, textureLod(uCloudT, vP.xz * 0.0149 + 0.37, lod).r * 0.6 + textureLod(uCloudT, vP.xz * 0.041, lod).r * 0.4); col = lg * mix(vec3(0.42, 0.34, 0.92), vec3(1.55, 1.12, 1.12), lt) + uSunCol * lt * (0.03 + 0.5 * pow(max(c, 0.0), 6.0)); T = 0.0; } // 从底下看：薄的地方透光，厚的地方是薰衣草色
        gl_FragColor = vec4(atmos(mix(col, scene, T), vP), mix(1.0, 0.25, uMask)); }`,
  });
}
