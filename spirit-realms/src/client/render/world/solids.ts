/** 构件合批：按 64m 分格合并网格，一套"石木金玉"材质；灯火光晕与就近点光源；自转巨齿轮 */
import * as THREE from 'three';
import type { Terrain } from '../../../shared/terrain';
import { groundTexture, warmLeaves } from './paint';
import { Rng } from '../../../shared/math';
import type { Art } from './art';
import { Geo } from './geo';
import { SEE, SEE_GLSL } from './shading';
import { type Kit, type Lamp, M, MODELS, gear } from './models';
import { CLOUD_GLSL, NOISE_GLSL, type Uni, col, hook, retire } from './shared';

/** 精模→简模的切换距离（到格子边缘，米） */
const CELL = 64, FAR = { low: 26, mid: 62, high: 130 };
/** 2×2 格并成一块：整块都在简模距离外时只画一张合并的简模，远处不再一格一次绘制；离开这么远后放掉各格的精模 */
const BLOCK = CELL * 2, KEEP = 150;
type Mesh = THREE.Mesh | null | undefined;
/** m=[精模, 简模]：undefined 未建，null 建过但是空的 */
interface Cell { x: number; z: number; list: Terrain['solids']; m: [Mesh, Mesh]; lod: 0 | 1; lit: boolean }
interface Block { x: number; z: number; cells: Cell[]; m: Mesh; far: boolean }
interface Job { d: number; b: Block; c: Cell | null }
/** 构件/远景树等共用的风格化材质；aux = [表面类别, 遮蔽, 相位, 摆动] */
export function solidMaterial(uni: Uni, art: Art, o: { spin?: boolean } = {}): THREE.MeshLambertMaterial {
  const v = (x: unknown) => ({ value: x }); setTimeout(warmLeaves, 600);
  return hook(new THREE.MeshLambertMaterial({ vertexColors: true }), 'solid' + (o.spin ? 'S' : ''), { ...uni, ...SEE, uPaint: v(groundTexture()), uCap: v(col(art.cap)), uCapK: v(new THREE.Vector2(art.capK, art.sp === 1 ? 1 : 0)) }, {
    vPars: `${o.spin ? 'attribute float spin; ' : ''}attribute vec4 aux; varying vec3 vW; varying vec3 vWN; varying vec4 vAux; uniform float uTime; uniform vec4 uWind;`,
    vNormal: o.spin ? 'float sa = uTime * spin * .3 + instanceMatrix[3][0]; mat2 sR = mat2( cos( sa ), -sin( sa ), sin( sa ), cos( sa ) ); objectNormal.xz = sR * objectNormal.xz;' : '',
    vBegin: `vAux = aux * 255.; ${o.spin ? 'transformed.xz = sR * transformed.xz;' : ''}
      if( aux.w > 0. ){ if( vAux.x > 6.5 && vAux.x < 7.5 ){ float q = transformed.x * 1.7 + transformed.z * 1.3 + transformed.y * 2.1 - uWind.w * 3.4; transformed += vec3( uWind.x, .12, uWind.y ) * aux.w * ( sin( q ) * .34 + sin( q * 2.3 + 1. ) * .12 + .22 * uWind.z ) * min( 1.6, .5 + uWind.z * .4 ); } else transformed.y += sin( uTime * .55 + aux.z * 6.283 ) * .7 * aux.w; }`,
    vEnd: `vec4 srW = vec4( transformed, 1. ); vec3 srN = objectNormal;
      #ifdef USE_INSTANCING
        srW = instanceMatrix * srW; srN = mat3( instanceMatrix ) * srN;
      #endif
      vW = ( modelMatrix * srW ).xyz; vWN = normalize( mat3( modelMatrix ) * srN );`,
    fPars: `varying vec3 vW; varying vec3 vWN; varying vec4 vAux; uniform sampler2D uPaint; uniform vec3 uCap, uSkyTop, uFogC, uLit, uAmb; uniform vec2 uCapK; uniform float uNight, uSnow, uWet, uWaterY; vec3 srEmit; ${NOISE_GLSL}${CLOUD_GLSL}${SEE_GLSL} uniform vec3 uFocus;`,
    fColor: `
      if( vW.y > uFocus.y + 2.1 ) srSee( -vViewPosition, .12, 0. ); else if( uSee.w > .5 && length( vViewPosition ) < .3 + .5 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ) ) discard;
      float mt = floor( vAux.x + .5 ), gw = vColor.a; vec3 WN = normalize( vWN ), A = abs( WN ), c = vColor.rgb * vColor.rgb, V = normalize( cameraPosition - vW ); vec2 uv = A.y > .68 ? vW.xz : ( A.x > A.z ? vW.zy : vW.xy ); vec4 n1 = nz( uv * .1 ), n2 = nz( uv * .33 ), bt = texture2D( uPaint, uv * .23 ); srEmit = vec3( 0. ); float capA = 0., spec = 0.;
      if( mt < .5 ){ c *= .8 + .36 * n1.g; c *= 1. + ( bt.g - .5 ) * .6; c *= .92 + .16 * n2.r; c = mix( c, c * .62, smoothstep( .05, .0, n2.a ) * step( .56, n1.r ) ); capA = 1.; }
      else if( mt < 1.5 ){ vec2 q = A.y > .68 ? uv / 1.1 : vec2( uv.x / 1.35, vW.y / .66 ); q.x += mod( floor( q.y ), 2. ) * .5; vec2 f = abs( fract( q ) - .5 ), e = ( .5 - f ) * vec2( 1.35, .66 ); float gap = smoothstep( .055 + n2.g * .03, .015, min( e.x, e.y ) ), h = hash2( floor( q ) ); c *= .76 + .4 * h; c *= .86 + .28 * n1.g; c = mix( c, c * .42, gap ); capA = 1.; }
      else if( mt < 2.5 ){ float st = nz( vec2( uv.x * .22, uv.y * .03 ) ).g; c *= .9 + .13 * st; c = mix( c, c * vec3( .84, .8, .9 ), smoothstep( .55, .8, n1.r ) * .6 ); capA = .5; }
      else if( mt < 3.5 ){ vec2 q = uv / vec2( 1.7, 1.25 ), f = abs( fract( q ) - .5 ); float h = hash2( floor( q ) ); c *= .84 + .26 * h; c = mix( c, c * .5, smoothstep( .478, .492, max( f.x, f.y ) ) ); c = mix( c, c * 1.5, smoothstep( .06, .04, length( f - .42 ) ) * .6 ); c = mix( c, vec3( .2, .42, .36 ), smoothstep( .62, .84, n1.r ) * .42 ); spec = .5; capA = .25; }
      else if( mt < 4.5 ){ float vn = smoothstep( .1, .0, nz( uv * .07 + n1.rg * .06 ).a ); c = mix( c, c * vec3( .5, .3, .42 ), vn * .7 ); c *= .84 + .3 * n1.b; spec = .35; c *= .94 + .06 * sin( uTime * 1.6 + vW.x * .3 + vW.z * .2 ); srEmit += c * gw * ( .7 + .3 * sin( uTime * 2. + vAux.z * .05 ) ); }
      else if( mt < 5.5 ){ vec2 q = A.y > .68 ? uv.yx : uv; c *= .8 + .36 * nz( vec2( q.x * .9, q.y * .1 ) ).g; capA = .35; }
      else if( mt < 6.5 ){ float fr = pow( 1. - clamp( dot( WN, V ), 0., 1. ), 2.2 ), fc = hash2( floor( WN.xz * 7. ) + vAux.z ); c *= .72 + .5 * fc; c = mix( c, mix( uSkyTop, uFogC, .5 ) * .8 + c * .4, fr * .5 ); c += c * smoothstep( .06, .0, n2.a ) * .5; srEmit += c * ( gw * ( .55 + 1. * uNight ) + .05 + fr * .3 ) * ( .85 + .15 * sin( uTime * 1.3 + vAux.z * .1 ) ); spec = .8; }
      else if( mt < 7.5 ){ c *= .88 + .2 * n2.g; }
      else if( mt < 8.5 ){ float s1 = nz( vec2( ( vW.x + vW.z ) * .03, vW.y * .2 + n1.r * .3 ) ).g; c *= .82 + .36 * s1; c *= .92 + .16 * n2.r; c = mix( c, c * .7, smoothstep( .07, .0, n2.a ) * .7 ); c *= 1. + ( bt.g - .5 ) * .9; capA = 1.; }
      else if( mt < 9.5 ){ float along = A.x > A.z ? vW.z : vW.x; float rr = abs( fract( along / .34 ) - .5 ) * 2.; c *= .62 + .55 * sqrt( 1. - rr * rr * .92 ); c *= .88 + .24 * step( .5, fract( vW.y / .24 + floor( along / .34 ) * .5 ) ); c *= .9 + .2 * n1.g; spec = .25; capA = .4; }
      else if( mt < 10.5 ){ srEmit += c * gw * ( .25 + 1.45 * uNight ) * ( .92 + .08 * sin( uTime * 7. + vW.x * 3. ) * sin( uTime * 4.3 + vW.z ) ); c *= 1. - gw * .35; }
      else { float on = step( .3, fract( vAux.z / 255. * 7.13 + .11 ) ); srEmit += c * gw * on * ( .1 + 1.2 * uNight ); c = mix( c * .34 + vec3( .02, .04, .05 ), c, .25 + .4 * on ); spec = .6; }
      // 顶面苔藓/积沙/积雪 + 动态落雪 + 雨湿
      float up = smoothstep( mix( .5, .28, uCapK.y ), mix( .86, .6, uCapK.y ), WN.y + ( n1.r - .5 ) * .5 + ( bt.r - .47 ) * .7 ) * capA * uCapK.x + smoothstep( .62, .8, n1.g ) * capA * uCapK.x * .28 * ( 1. - uCapK.y ); c = mix( c, uCap * ( .6 + .85 * bt.r ), clamp( up, 0., 1. ) );
      c = mix( c, vec3( .84, .9, .97 ), smoothstep( .32, .6, uSnow * 1.25 + ( n1.r - .5 ) * .4 - ( 1. - WN.y ) * 1.1 ) * step( .01, uSnow ) * step( mt, 9.5 ) ); c *= 1. - uWet * .22;
      c = mix( c, c * vec3( .5, .58, .6 ), smoothstep( .35, -.05, vW.y - uWaterY + ( n1.r - .5 ) * .3 ) );
      if( spec > 0. ){ vec3 R = reflect( -V, WN ); c = mix( c, mix( uFogC, uSkyTop, clamp( R.y, 0., 1. ) ), pow( 1. - clamp( dot( WN, V ), 0., 1. ), 4. ) * spec * .8 ); }
      diffuseColor = vec4( c * ( vAux.y / 255. ) * cloudShade( vW.xz ), 1. );`,
    fNormal: 'if( spec > 0. ){ vec3 hv = normalize( normalize( vViewPosition ) + ( viewMatrix * vec4( normalize( vec3( .4, .8, .3 ) ), 0. ) ).xyz ); srEmit += uLit * spec * .5 * pow( max( dot( normal, hv ), 0. ), 46. ); }', fEmit: 'totalEmissiveRadiance += srEmit + diffuseColor.rgb * uAmb * .22;',
  });
}

/** 一灯一片 */
const spots = (l: Lamp[], c: THREE.Color) => {
  const n = l.length, g = new THREE.InstancedBufferGeometry(), P = new Float32Array(Math.max(1, n) * 4), C = new Float32Array(Math.max(1, n) * 3); l.forEach((o, i) => { P.set([o.x, o.y, o.z, o.r], i * 4); c.set(o.c); C.set([c.r, c.g, c.b], i * 3); });
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iP', new THREE.InstancedBufferAttribute(P, 4)); g.setAttribute('iC', new THREE.InstancedBufferAttribute(C, 3)); g.instanceCount = n; return g;
};
export class Solids {
  group = new THREE.Group(); lamps: Lamp[] = []; private mat: THREE.MeshLambertMaterial; private spinMat: THREE.MeshLambertMaterial | null = null; private jobs: Job[] = []; private blocks: Block[] = []; private q: keyof typeof FAR = 'mid'; private haloed = false; private halo: THREE.Mesh; private lights: THREE.PointLight[] = []; private cc = new THREE.Color(); private near: { l: Lamp; d: number }[] = [];
  constructor(private t: Terrain, private world: string, private art: Art, private uni: Uni, shadows: boolean) {
    this.mat = solidMaterial(uni, art); this.halo = this.aura(); const cells = new Map<string, Terrain['solids']>(), gears: Terrain['solids'] = [];
    for (const s of t.solids) { if (s.model === 'gear_big') { gears.push(s); continue; } const k = Math.floor(s.x / CELL) + ',' + Math.floor(s.z / CELL); let l = cells.get(k); if (!l) cells.set(k, l = []); l.push(s); }
    const bl = new Map<string, Block>(); for (const [k, list] of cells) { const [i, j] = k.split(',').map(Number), I = i >> 1, J = j >> 1, id = I + ',' + J; let b = bl.get(id); if (!b) { bl.set(id, b = { x: (I + 0.5) * BLOCK, z: (J + 0.5) * BLOCK, cells: [], m: undefined, far: false }); this.blocks.push(b); } b.cells.push({ x: (i + 0.5) * CELL, z: (j + 0.5) * CELL, list, m: [undefined, undefined], lod: 0, lit: false }); }
    if (gears.length) { const g = new Geo(); g.mat = M.metal; g.grad = [0, 1, 0.7, 1.05]; g.mix(art.trim, art.stone[1], 0.3); gear(g, 1, 0.13, 14); g.push(0, 0.1, 0); g.col(art.roof[0]); gear(g, 0.5, 0.11, 10); g.pop(); g.mat = M.glow; g.grad = null; g.col(art.lamp, 1, 0.8); g.lathe([[0.1, 0.2], [0.07, 0.26], [0, 0.27]], 10); const geo = g.build(); this.spinMat = solidMaterial(uni, art, { spin: true }); const m = new THREE.InstancedMesh(geo, this.spinMat, gears.length), q = new THREE.Matrix4(); gears.forEach((s, i) => { q.makeScale(s.hx * 1.18, (s.y1 - s.y0) * 5, s.hz * 1.18).setPosition(s.x, s.y0, s.z); m.setMatrixAt(i, q); }); geo.setAttribute('spin', new THREE.InstancedBufferAttribute(Float32Array.from(gears, s => ((s.seed ?? 0) & 1 ? 1 : -1) * (0.6 + ((s.seed ?? 0) % 7) / 10)), 1)); m.receiveShadow = true; m.castShadow = shadows; m.computeBoundingSphere(); this.group.add(m); }
  }
  get pending() { return this.jobs.length; }
  private gap(j: { x: number; z: number }, x: number, z: number, half = CELL / 2) { return Math.max(Math.abs(j.x - x), Math.abs(j.z - z)) - half; }
  /** 按离人远近定下每块、每格该用哪一档，缺的排进工单（近的在末尾）；没建好之前先用手头有的顶着 */
  private plan(x: number, z: number) {
    const F = FAR[this.q], J = this.jobs; J.length = 0;
    for (const b of this.blocks) {
      const d = this.gap(b, x, z, BLOCK / 2); b.far = d > F * (b.far ? 0.95 : 1.08); if (b.far && b.m === undefined) J.push({ d, b, c: null });
      if (d > F + KEEP && b.m !== undefined) for (const c of b.cells) for (const i of [0, 1] as const) { this.drop(c.m[i]); c.m[i] = undefined; }
      if (!b.far) for (const c of b.cells) { const e = this.gap(c, x, z); c.lod = e > F * (c.lod ? 0.92 : 1.08) ? 1 : 0; if (c.m[c.lod] === undefined) J.push({ d: e, b, c }); } this.show(b);
    }
    J.sort((a, b) => b.d - a.d);
  }
  private drop(m: Mesh) { if (m) { m.removeFromParent(); m.geometry.dispose(); } }
  nearest(x: number, z: number) { this.plan(x, z); return this.jobs.length ? this.jobs[this.jobs.length - 1].d : Infinity; }
  /** 由近及远建造；远处先出并块的简模，走近后再补各格精模 */
  build(fx: number, fz: number, budget: number) {
    const t0 = performance.now(), J = this.jobs; if (!J.length) return;
    do { const { b, c } = J.pop()!; if (c) c.m[c.lod] = this.mesh([c], c.lod); else b.m = this.mesh(b.cells, 1); this.show(b); } while (J.length && performance.now() - t0 < budget); if (!J.length && !this.haloed) this.haloes();
  }
  private show(b: Block) {
    const some = (c: Cell) => c.m[0] !== undefined || c.m[1] !== undefined, whole = b.m !== undefined && (b.far || !b.cells.every(some)); if (b.m) b.m.visible = whole;
    for (const c of b.cells) { const k = c.m[c.lod] !== undefined ? c.lod : 1 - c.lod; for (const i of [0, 1] as const) if (c.m[i]) c.m[i]!.visible = !whole && i === k; }
  }
  setQuality(q: keyof typeof FAR) { this.q = q; }
  private mesh(cells: Cell[], lod: 0 | 1): THREE.Mesh | null {
    const g = new Geo(), t = this.t; g.lod = lod;
    for (const j of cells) { const lit = j.lit; j.lit = true; for (const s of j.list) {
      const r = new Rng((s.seed ?? 1) * 7919 + 13), gh = t.height(s.x, s.z), gy = s.y0 > gh + 0.8 ? s.y0 : Math.max(s.y0, Math.min(s.y1 - 0.2, s.y0 + 0.6)); let lean = 1; if (s.model === 'rib') { const o = t.solids.find(q => q !== s && q.model === 'rib' && Math.abs(q.x - s.x) < 0.2 && Math.abs(q.z - s.z) < 7); lean = o ? Math.sign(o.z - s.z) : (s.seed ?? 0) & 1 ? 1 : -1; }
      const kit: Kit = { art: this.art, world: this.world, gy, lean, bob: s.model === 'float_rock' && !!s.decor, lamp: (x, y, z, rr = 1.5, c = this.art.lamp) => { if (lit) return; const v = tv.set(x, y, z).applyMatrix4(g.m); this.lamps.push({ x: v.x, y: v.y, z: v.z, r: rr, c }); } };
      g.push(s.x, 0, s.z); g.mat = M.stone; g.sway = 0; g.glow = 0; g.grad = null; const f = MODELS[s.model]; if (f) f(g, s, r, kit); else { g.col(this.art.cliff[1]); g.box(0, s.y0, 0, s.hx * 2, s.y1 - s.y0, s.hz * 2, 0.08, true); } g.pop();
    } }
    if (!g.n) return null; const m = new THREE.Mesh(g.build(), this.mat); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; this.group.add(m); return m;
  }
  /** 灯火光晕：相机朝向的加色光斑，夜间增强；镜头凑到灯跟前就淡掉，不糊住整屏。灯要等全场石木都砌好才数得清，网格先空着放进场景，着色器才赶得上在墨幕后编译 */
  private aura() {
    const u = this.uni, m = new THREE.Mesh(spots([], this.cc), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: u.uTime, uNight: u.uNight, uFogR: u.uFogR },
      vertexShader: 'attribute vec4 iP; attribute vec3 iC; varying vec2 vU; varying vec3 vC; uniform float uTime, uNight; uniform vec2 uFogR; void main(){ vU = position.xy; vec4 mv = viewMatrix * vec4( iP.xyz, 1. ); float z = -mv.z; float fl = .94 + .06 * sin( uTime * 5.3 + iP.x * 7. ) * sin( uTime * 3.1 + iP.z * 5. ); vC = iC * ( .015 + .6 * uNight ) * fl * smoothstep( uFogR.y * 1.15, uFogR.y * .4, z ) * smoothstep( .8, 4., z ); mv.xy += position.xy * iP.w * ( 1. + z * .006 ); mv.z += .5; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying vec2 vU; varying vec3 vC; void main(){ float r = length( vU ), a = max( 0., 1. - r ); gl_FragColor = vec4( vC * ( a * a * .5 + pow( a, 7. ) * 1.1 ), 1. );\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })); m.frustumCulled = false; m.renderOrder = 3; this.group.add(m); return m;
  }
  private haloes() { this.haloed = true; this.halo.visible = this.lamps.length > 0; if (this.lamps.length) { this.halo.geometry.dispose(); this.halo.geometry = spots(this.lamps, this.cc); } }
  /** 固定数量的点光源跟随最近的灯火；外加一盏随身柔光保证夜间可读 */
  setLights(n: number) { while (this.lights.length > n) { const l = this.lights.pop()!; l.removeFromParent(); l.dispose(); } while (this.lights.length < n) { const l = new THREE.PointLight('#fff', 0, 14, 1.4); this.lights.push(l); this.group.add(l); } }
  private tick = 0; private lodT = 0;
  /** dark=「昏暗」词缀：随身灯更亮更远，场景灯火也全数点亮，保证看得清路 */
  update(dt: number, f: THREE.Vector3, night: number, dark: boolean) {
    if ((this.lodT -= dt) < 0) { this.lodT = 0.5; this.plan(f.x, f.z); }
    if (!this.lights.length) return; const me = this.lights[0]; me.position.set(f.x, f.y + 2.6, f.z); me.color.set('#ffe2b8'); me.distance = dark ? 20 : 13; me.decay = dark ? 1.15 : 1.4; me.intensity = dark ? 13 : night * 7; if (dark) night = Math.max(night, 0.85);
    if ((this.tick -= dt) < 0) { this.tick = 0.4; this.near.length = 0; for (const l of this.lamps) { const d = Math.hypot(l.x - f.x, l.y - f.y, l.z - f.z); if (d < 38) this.near.push({ l, d }); } this.near.sort((a, b) => a.d - b.d); }
    for (let i = 1; i < this.lights.length; i++) { const L = this.lights[i], q = this.near[i - 1], to = q ? night * 15 * Math.min(1, (38 - q.d) / 12) : 0; if (q && L.position.distanceToSquared(tv.set(q.l.x, q.l.y, q.l.z)) > 0.01) { L.intensity -= dt * 40; if (L.intensity <= 0.2) { L.position.copy(tv); L.color.set(q.l.c); L.intensity = 0.2; } } else L.intensity += (to - L.intensity) * Math.min(1, dt * 4); }
  }
  dispose() { this.group.removeFromParent(); this.setLights(0); this.group.traverse(o => { const m = o as THREE.Mesh; m.geometry?.dispose(); if (m instanceof THREE.InstancedMesh) m.dispose(); }); retire(this.mat); retire(this.spinMat); retire(this.halo.material as THREE.Material); }
}
const tv = new THREE.Vector3();
