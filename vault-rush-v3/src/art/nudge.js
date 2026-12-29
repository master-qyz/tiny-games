// 撞到的东西晃一晃、碰着的那一块亮一下：家具都焊在一张大网里，单拎出来晃要多画好几次，所以放在玩具材质的着色器里做——
// 顶点落在哪件东西的碰撞盒里，就跟着那件一起歪；像素落在盒里，就亮。全场共用一组参数，不多一次绘制，三档画质都有。
// 0、1 号位给正在晃的两件，2 号位给正顶着的（或者快碰到的细东西）那一件。谁用：heist/bump.js。谁接：toyShader.js、materials.js
import * as THREE from 'three';

const V4 = (n) => Array.from({ length: n }, () => new THREE.Vector4());
/** uNudB 每件的盒 [x0 z0 x1 z1]；uNudK [往 x 歪几米, 往 z 歪几米, 整件亮多少, 顶有多高]；uNudH 碰着的那一点 [x y z 亮多少]，只照 2 号位，离得近的边沿再多亮一道；uNudC 亮成什么颜色；uNudOn 有没有在用 */
export const nudge = { uNudB: { value: V4(3) }, uNudK: { value: V4(3) }, uNudH: { value: new THREE.Vector4() }, uNudC: { value: new THREE.Color('#ffc861') }, uNudOn: { value: 0 } };
export const nudgeOff = () => { nudge.uNudOn.value = 0; nudge.uNudH.value.w = 0; for (const b of nudge.uNudB.value) b.set(1e6, 1e6, 1e6, 1e6); for (const k of nudge.uNudK.value) k.set(0, 0, 0, 1); };
nudgeOff();

const PARS = '\nuniform vec4 uNudB[3], uNudK[3]; uniform float uNudOn;';
export const NUDGE_VERT_PARS = PARS;
/** 接在 #include <project_vertex> 后面 */
export const NUDGE_VERT = `
#ifndef USE_SKINNING
  if (uNudOn > .5) { vec4 nw = vec4(transformed, 1.);
  #ifdef USE_BATCHING
    nw = batchingMatrix * nw;
  #endif
  #ifdef USE_INSTANCING
    nw = instanceMatrix * nw;
  #endif
    nw = modelMatrix * nw; vec2 nd = vec2(0.);
    for (int i = 0; i < 2; i++) { vec4 b = uNudB[i], k = uNudK[i]; vec2 a = step(b.xy, nw.xz) * step(nw.xz, b.zw); float y = nw.y / k.w; nd += k.xy * a.x * a.y * y * step(nw.y, k.w + .55); }
    if (dot(nd, nd) > 0.) { mvPosition.xyz += (viewMatrix * vec4(nd.x, 0., nd.y, 0.)).xyz; gl_Position = projectionMatrix * mvPosition; } }
#endif`;
export const NUDGE_FRAG_PARS = PARS + ' uniform vec4 uNudH; uniform vec3 uNudC;\n';
/** 接在 #include <emissivemap_fragment> 后面 */
export const NUDGE_FRAG = `
  if (uNudOn > .5) { vec3 nw = cameraPosition - (vec4(vViewPosition, 0.) * viewMatrix).xyz; float nl = 0.;
    for (int i = 0; i < 3; i++) { vec4 b = uNudB[i]; vec2 a = step(b.xy, nw.xz) * step(nw.xz, b.zw); float in1 = a.x * a.y * step(nw.y, uNudK[i].w + .55); vec3 d = nw - uNudH.xyz; d.y *= .45; nl += in1 * uNudK[i].z * (i < 2 ? .25 + .75 * exp(-dot(d.xz, d.xz) * .9) : 1.); if (i == 2) { vec2 m = min(nw.xz - b.xy, b.zw - nw.xz); float q = dot(d, d); nl += in1 * uNudH.w * (exp(-q * 2.6) + 2.4 * exp(-q * 1.2) * (1. - smoothstep(.09, .15, min(m.x, m.y)))); } }
    totalEmissiveRadiance += uNudC * nl * (.45 + .55 * diffuseColor.rgb); }`;
