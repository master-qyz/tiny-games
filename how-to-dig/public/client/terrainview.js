// 地形渲染：单张网格 + 按深度逐像素着色的土层；草、树随地形消失；内陆积水
import * as THREE from 'three';
import { VN, N, CELL, HALF, VCOUNT, F_CLAY, F_ROCK, SEA } from '../shared/terrain.js';
import { mulberry32, noise2 } from '../shared/rng.js';
import { DISH_R, TONGUE_R } from '../shared/constants.js';
import * as models from './models.js';

const NOISE = /* glsl */`
float hsh(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.y+p.x*7.13); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hsh(i),hsh(i+vec2(1,0)),f.x),mix(hsh(i+vec2(0,1)),hsh(i+vec2(1,1)),f.x),f.y); }
`;

export class TerrainView {
  constructor(scene, terrain) {
    this.scene = scene; this.t = terrain;
    this.target = Float32Array.from(terrain.h);      // 服务器给的真实高度；terrain.h 是正在缓动的显示/碰撞高度
    this.anim = new Uint8Array(VCOUNT); this.list = [];
    this.tw = new Float32Array(VCOUNT);
    this.onDig = null;
    const g = this.geo = new THREE.BufferGeometry();
    const pos = new Float32Array(VCOUNT * 3), base = new Float32Array(VCOUNT * 2), pk = new Float32Array(VCOUNT * 2); // pk + 平滑坡度
    for (let j = 0; j < VN; j++) for (let i = 0; i < VN; i++) { const id = j * VN + i; pos[id * 3] = i * CELL - HALF; pos[id * 3 + 2] = j * CELL - HALF; }
    const idx = new Uint32Array(N * N * 6); let o = 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * VN + i, b = a + 1, c = a + VN, d = c + 1; idx[o++] = a; idx[o++] = c; idx[o++] = b; idx[o++] = b; idx[o++] = c; idx[o++] = d; }
    this.pos = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.base = new THREE.BufferAttribute(base, 2);
    this.pk = new THREE.BufferAttribute(pk, 2).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos); g.setAttribute('aBase', this.base); g.setAttribute('aPk', this.pk);
    this.index = new THREE.BufferAttribute(idx, 1).setUsage(THREE.DynamicDrawUsage); this.flip = new Uint8Array(N * N); g.setIndex(this.index);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 130);
    this.uni = { uTime: { value: 0 }, uTickle: { value: new THREE.Vector4(0, 0, 0, 0) }, uHub: { value: new THREE.Vector3() } };
    const mat = this.mat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.uni);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec2 aBase; attribute vec2 aPk; varying vec3 vW; varying vec2 vB; varying float vP; varying float vUp; uniform float uTime; uniform vec4 uTickle;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
vB=aBase; vP=aPk.x; vUp=aPk.y;
float sk=1.-smoothstep(.0,.35,position.y-aBase.y);
float td=distance(position.xz,uTickle.xy);
transformed.y+=sk*(sin(uTime*1.7+position.x*.6+position.z*.5)*.05+uTickle.z*exp(-td*.35)*sin(td*2.2-uTime*22.)*.35);
vW=transformed;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vW; varying vec2 vB; varying float vP; varying float vUp; uniform float uTime; uniform vec4 uTickle; uniform vec3 uHub; ${NOISE}`)
        .replace('#include <color_fragment>', `
float up=vUp;
float n1=vn(vW.xz*.35), n2=vn(vW.xz*1.7), n3=vn(vec2(vW.x+vW.z,vW.y*2.)*1.3);
float dp=vB.x-vW.y, th=vB.x-vB.y, f=(dp+ (n1-.5)*.55)/th;
vec3 grass=mix(vec3(.36,.66,.22),vec3(.55,.80,.28),n1); grass=mix(grass,vec3(.30,.58,.22),step(.62,n2)*.45);
vec3 sand=mix(vec3(.96,.86,.60),vec3(.90,.76,.49),n2);
vec3 soil=mix(vec3(.50,.32,.19),vec3(.60,.40,.24),n2);
vec3 fresh=mix(vec3(.55,.36,.21),vec3(.64,.44,.27),n2);
vec3 clay=mix(vec3(.85,.47,.24),vec3(.93,.60,.33),n2);
vec3 rock=mix(vec3(.42,.45,.55),vec3(.56,.59,.69),n2);
float band=smoothstep(.35,.5,abs(fract(dp*1.15+n3*.45)-.5)*1.0);
vec3 c=soil; c=mix(c,c*.86,band*.8);
vec3 cl=mix(clay,clay*vec3(.83,.78,.78),band); vec3 rk=mix(rock,rock*vec3(.80,.82,.90),band);
rk+=step(.93,hsh(floor(vW.xz*3.)+floor(vW.y*3.)))*vec3(.16,.2,.28);
c=mix(c,cl,smoothstep(${F_CLAY.toFixed(3)}-.012,${F_CLAY.toFixed(3)}+.012,f));
c=mix(c,rk,smoothstep(${F_ROCK.toFixed(3)}-.012,${F_ROCK.toFixed(3)}+.012,f));
float surf=1.-smoothstep(.10,.22,dp), dep=smoothstep(.10,.3,-dp);
float beach=1.-smoothstep(1.3,2.3,vB.x+(n1-.5)*1.2);
vec3 top=mix(grass,sand,beach); top=mix(top,mix(soil,sand*.86,beach),smoothstep(.80,.66,up));
float lip=smoothstep(.5,.2,dp)*(1.-surf); c=mix(c,vec3(.33,.22,.13),lip*.55);
c=mix(c,top,surf*(1.-dep)); c=mix(c,mix(fresh,sand*.9,beach),dep);
float pf=smoothstep(.45,.75,vP)*(1.-smoothstep(1.35,1.7,vP));
vec3 road=mix(vec3(.86,.71,.45),vec3(.78,.62,.38),step(.5,fract((vW.x+vW.z)*.9))*step(.55,n2));
c=mix(c,road,pf*.88); c=mix(c,fresh*1.06,smoothstep(1.35,1.8,vP)*.7);
vec2 hq=vW.xz-uHub.xy; float hr=length(hq);
if(hr<${DISH_R.toFixed(1)}+.35){ float ha=atan(hq.y,hq.x), aw=fwidth(hr)*1.2+.01;
  vec3 pl=mix(vec3(.93,.87,.74),vec3(.87,.79,.65),step(.5,fract(ha*${(18 / Math.PI / 2).toFixed(4)}*2.+floor(hr/1.5)*.5))*.8); pl*=1.-.10*(1.-smoothstep(.0,.06+aw,abs(fract(hr/1.5)-.5)*-1.+.5));
  float cv=fract((hr+uTime*-0.0)*.9+uTime*.55+abs(fract(ha*${(8 / Math.PI / 2).toFixed(4)})-.5)*1.6); float wedge=smoothstep(.36,.30,abs(fract(ha*${(8 / Math.PI / 2).toFixed(4)})-.5));
  pl=mix(pl,vec3(1.,.74,.10),smoothstep(.0,.04,cv)*smoothstep(.30,.26,cv)*wedge*step(${(TONGUE_R + 0.5).toFixed(1)},hr)*step(hr,${(DISH_R - 1.1).toFixed(1)})*.9);
  pl=mix(pl,vec3(.95,.36,.26),smoothstep(aw,.0,abs(hr-${TONGUE_R.toFixed(1)})-.16));
  float hz=step(.5,fract(ha*${(28 / Math.PI / 2).toFixed(4)}+hr*.35)); pl=mix(pl,mix(vec3(.13,.12,.10),vec3(1.,.74,.05),hz),smoothstep(aw,.0,abs(hr-${(DISH_R - 0.35).toFixed(2)})-.42));
  c=mix(c,pl,smoothstep(${(DISH_R + 0.1).toFixed(2)}+aw,${(DISH_R + 0.1).toFixed(2)},hr)*smoothstep(.9,.4,abs(dp))); }
float sk=1.-smoothstep(.02,.30,vW.y-vB.y);
vec3 pink=mix(vec3(1.,.55,.64),vec3(1.,.70,.75),n1); pink=mix(pink,vec3(.93,.40,.52),smoothstep(.66,.75,vn(vW.xz*.9+3.))*.6);
pink+=.10*pow(max(0.,sin(vW.x*2.1+uTime*.8)*sin(vW.z*2.3-uTime*.6)),6.); 
c=mix(c,pink,sk);
if(vW.y<.25) c=mix(c,c*vec3(.62,.74,.80),smoothstep(.25,-.6,vW.y)*.75);
diffuseColor.rgb*=c;`);
    };
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.receiveShadow = true; this.mesh.castShadow = true; this.mesh.matrixAutoUpdate = false;
    scene.add(this.mesh);
    // 内陆积水
    this.wgeo = new THREE.BufferGeometry();
    this.wpos = new THREE.BufferAttribute(new Float32Array(9000 * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.wgeo.setAttribute('position', this.wpos); this.wgeo.setDrawRange(0, 0);
    this.water = new THREE.Mesh(this.wgeo, new THREE.MeshPhongMaterial({ color: 0x35b6e6, transparent: true, opacity: 0.74, shininess: 120, specular: 0xcceeff, flatShading: true, side: THREE.DoubleSide }));
    this.water.frustumCulled = false; scene.add(this.water);
    this.wdirty = false; this.wT = 0;
    this.deco = new THREE.Group(); scene.add(this.deco);
    // 海面遮罩：只有天然海区才显示大海
    this.maskData = new Uint8Array(VCOUNT);
    this.rebase(true);
  }

  // 新的原始地表（开局 / 喷嚏之后）
  rebase(snap) {
    const t = this.t, b = this.base.array;
    for (let id = 0; id < VCOUNT; id++) { b[id * 2] = t.h0[id]; b[id * 2 + 1] = t.skin[id]; this.maskData[id] = t.seaWater(id) > 0 ? 255 : 0; }
    this.base.needsUpdate = true; this.uni.uHub.value.set(t.hub.x, t.hub.z, t.hub.y);
    if (snap) { this.snapAll(); this.buildDeco(); }
  }
  snapAll() {
    const p = this.pos.array;
    for (let id = 0; id < VCOUNT; id++) { this.t.h[id] = this.target[id]; p[id * 3 + 1] = this.target[id]; this.pk.array[id * 2] = this.t.pk[id]; this.anim[id] = 0; }
    for (let id = 0; id < VCOUNT; id++) this.slope(id); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) this.quad(i, j); this.index.clearUpdateRanges(); this.index.needsUpdate = true;
    this.list.length = 0; this.pos.clearUpdateRanges(); this.pos.needsUpdate = true; this.pk.clearUpdateRanges(); this.pk.needsUpdate = true;
  }

  slope(id) { // 平滑坡度：只用来上色，避免一片一片的锯齿
    const h = this.t.h, i = id % VN, j = (id / VN) | 0; if (i < 1 || j < 1 || i > N - 1 || j > N - 1) { this.pk.array[id * 2 + 1] = 1; return; }
    const gx = (h[id + 1] - h[id - 1]) / (2 * CELL), gz = (h[id + VN] - h[id - VN]) / (2 * CELL); this.pk.array[id * 2 + 1] = 1 / Math.sqrt(1 + gx * gx + gz * gz);
  }
  quad(i, j) { // 沿等高线方向切四边形，坑沿才不会呈锯齿
    if (i < 0 || j < 0 || i >= N || j >= N) return false;
    const h = this.t.h, a = j * VN + i, b = a + 1, c = a + VN, d = c + 1, f = Math.abs(h[a] - h[d]) < Math.abs(h[b] - h[c]) - 0.02 ? 1 : 0, q = j * N + i; if (this.flip[q] === f) return false; this.flip[q] = f;
    const I = this.index.array; let o = q * 6; if (f) { I[o++] = a; I[o++] = c; I[o++] = d; I[o++] = a; I[o++] = d; I[o] = b; } else { I[o++] = a; I[o++] = c; I[o++] = b; I[o++] = b; I[o++] = c; I[o] = d; }
    return true;
  }

  apply(m) {
    const t = this.t;
    if (m.reset) {
      const old = Float32Array.from(t.h);
      this.target.set(t.h0); t.pk.fill(0);
      for (let i = 0; i < m.c.length; i++) { this.target[m.c[i]] = m.h[i] / 100; t.pk[m.c[i]] = m.pk[i]; }
      for (let id = 0; id < VCOUNT; id++) t.w[id] = t.seaWater(id);
      for (let i = 0; i < m.wi.length; i++) t.w[m.wi[i]] = m.w[i] * 0.05;
      t.h.set(old);
      for (let id = 0; id < VCOUNT; id++) { this.pk.array[id * 2] = t.pk[id]; if (Math.abs(this.target[id] - t.h[id]) > 0.001 && !this.anim[id]) { this.anim[id] = 1; this.list.push(id); } }
      this.pk.clearUpdateRanges(); this.pk.needsUpdate = true; this.wdirty = true;
      return;
    }
    let lo = VCOUNT, hi = -1;
    for (let i = 0; i < m.c.length; i++) {
      const id = m.c[i];
      this.target[id] = m.h[i] / 100;
      if (t.pk[id] !== m.pk[i]) { t.pk[id] = m.pk[i]; this.pk.array[id * 2] = m.pk[i]; if (id < lo) lo = id; if (id > hi) hi = id; }
      if (!this.anim[id]) { this.anim[id] = 1; this.list.push(id); }
      if (this.tuft) this.hideTuft(id);
    }
    if (hi >= 0) { this.pk.addUpdateRange(lo * 2, (hi - lo + 1) * 2); this.pk.needsUpdate = true; }
    if (m.wi.length) { for (let i = 0; i < m.wi.length; i++) t.w[m.wi[i]] = m.w[i] * 0.05; this.wdirty = true; }
  }

  update(dt, time, slow = false) {
    this.uni.uTime.value = time;
    this.uni.uTickle.value.z *= Math.exp(-dt * 1.6);
    if (this.list.length) {
      const k = 1 - Math.exp(-dt * (slow ? 4 : 17)), h = this.t.h, p = this.pos.array, L = this.list;
      let n = 0; const rows = this.rows || (this.rows = new Int32Array(VN * 2)); rows.fill(-1);
      for (let i = 0; i < L.length; i++) {
        const id = L[i], d = this.target[id] - h[id];
        if (d < 0.004 && d > -0.004) { h[id] = this.target[id]; this.anim[id] = 0; } else { h[id] += d * k; L[n++] = id; }
        p[id * 3 + 1] = h[id];
        const r = (id / VN) | 0, c = id - r * VN;
        if (rows[r * 2] < 0) { rows[r * 2] = c; rows[r * 2 + 1] = c; } else { if (c < rows[r * 2]) rows[r * 2] = c; if (c > rows[r * 2 + 1]) rows[r * 2 + 1] = c; }
      }
      L.length = n;
      let q0 = Infinity, q1 = -1;
      for (let r = 0; r < VN; r++) if (rows[r * 2] >= 0) {
        const c0 = rows[r * 2], c1 = rows[r * 2 + 1]; this.pos.addUpdateRange((r * VN + c0) * 3, (c1 - c0 + 1) * 3);
        for (let c = c0; c <= c1; c++) { const id = r * VN + c; this.slope(id); if (r) this.slope(id - VN); if (r < N) this.slope(id + VN); }
        if (c0) this.slope(r * VN + c0 - 1); if (c1 < N) this.slope(r * VN + c1 + 1);
        for (let k2 = Math.max(0, r - 1); k2 <= Math.min(N, r + 1); k2++) this.pk.addUpdateRange((k2 * VN + Math.max(0, c0 - 1)) * 2, (Math.min(N, c1 + 1) - Math.max(0, c0 - 1) + 1) * 2);
        for (let c = c0 - 1; c <= c1; c++) for (let j = r - 1; j <= r; j++) if (this.quad(c, j)) { const q = j * N + c; if (q < q0) q0 = q; if (q > q1) q1 = q; }
      }
      this.pos.needsUpdate = true; this.pk.needsUpdate = true;
      if (q1 >= 0) { this.index.addUpdateRange(q0 * 6, (q1 - q0 + 1) * 6); this.index.needsUpdate = true; }
      this.checkTrees();
    }
    this.wT -= dt;
    if (this.wdirty && this.wT < 0) { this.wT = 0.12; this.wdirty = false; this.buildWater(); }
    if (this.falling) for (const f of this.falling) { f.v += dt * 9; f.a = Math.min(1.5, f.a + f.v * dt); if (f.a >= 1.5) f.t += dt; this.setTree(f.i, f.a, f.t > 1 ? Math.max(0, 1 - (f.t - 1) * 2) : 1); }
    if (this.falling?.length) this.falling = this.falling.filter((f) => f.t < 1.6);
  }

  tickle(x, z) { this.uni.uTickle.value.set(x, z, 1, 0); }

  buildWater() {
    const { t, wpos } = this, a = wpos.array, max = a.length / 3; let n = 0;
    for (let j = 1; j < N - 1 && n < max - 6; j++) for (let i = 1; i < N - 1; i++) {
      const A = j * VN + i, B = A + 1, C = A + VN, D = C + 1;
      if (!(t.w[A] > 0.05 || t.w[B] > 0.05 || t.w[C] > 0.05 || t.w[D] > 0.05)) continue;
      if (this.maskData[A] && this.maskData[B] && this.maskData[C] && this.maskData[D]) continue;
      let s = 0, c = 0; for (const q of [A, B, C, D]) if (t.w[q] > 0.05) { s += this.target[q] + t.w[q]; c++; }
      const y = s / c, x0 = i * CELL - HALF, z0 = j * CELL - HALF, x1 = x0 + CELL, z1 = z0 + CELL;
      const v = (q) => (t.w[q] > 0.05 ? this.target[q] + t.w[q] : y);
      const put = (x, q, z) => { a[n * 3] = x; a[n * 3 + 1] = v(q); a[n * 3 + 2] = z; n++; };
      put(x0, A, z0); put(x0, C, z1); put(x1, B, z0); put(x1, B, z0); put(x0, C, z1); put(x1, D, z1);
      if (n > max - 6) break;
    }
    this.wgeo.setDrawRange(0, n); wpos.needsUpdate = true; if (n) this.wgeo.computeVertexNormals();
  }

  // ---------- 植被 ----------
  buildDeco() {
    for (const c of [...this.deco.children]) { this.deco.remove(c); c.dispose?.(); }
    const t = this.t, rnd = mulberry32(t.seed ^ (t.seed2 * 7 + 99)), hub = t.hub;
    const ok = (x, z, m) => Math.hypot(x - hub.x, z - hub.z) > 17 && hub.pads.every((q) => Math.hypot(x - q.x, z - q.z) > q.r + 1.5 + m) && Math.hypot(x - t.blow.x, z - t.blow.z) > 5 && Math.hypot(x - t.hook.x, z - t.hook.z) > 5;
    this.trees = []; this.falling = [];
    const kinds = [[models.createTree, 5, 46, [46, 60]], [models.createBush, 3, 40, [18, 56]], [models.createRock, 3, 26, [20, 62]]];
    for (const [make, vars, count, [r0, r1]] of kinds) {
      if (!make) continue;
      const protos = Array.from({ length: vars }, (_, i) => flatten(make(i + 1)));
      const per = protos.map(() => []);
      for (let k = 0, g = 0; k < count && g < count * 12; g++) {
        const a = rnd() * 6.283, r = r0 + rnd() * (r1 - r0), x = Math.cos(a) * r, z = Math.sin(a) * r, id = t.idx(x, z);
        if (t.h0[id] < (make === models.createRock ? 0.2 : 1) || !ok(x, z, 1) || Math.abs(this.target[id] - t.h0[id]) > 0.3) continue;
        if (make === models.createTree && r < 48 && rnd() < 0.8) continue;
        per[(rnd() * vars) | 0].push({ x, z, id, s: 0.8 + rnd() * 0.5, rot: rnd() * 6.28, dir: rnd() * 6.28 }); k++;
      }
      protos.forEach((parts, v) => {
        if (!per[v].length) return;
        const meshes = parts.map((q) => { const m = new THREE.InstancedMesh(q.geo, q.mat, per[v].length); m.castShadow = !this.low; m.receiveShadow = false; m.frustumCulled = false; m.userData.local = q.local; m.userData.tree = 1; this.deco.add(m); return m; });
        per[v].forEach((q, i) => { this.trees.push({ ...q, i, meshes, y: this.target[q.id], big: make === models.createTree }); });
      });
    }
    this.trees.forEach((_, i) => this.setTree(i, 0, 1));
    // 草
    const g = new THREE.BufferGeometry(), v = [], cnt = 2600;
    for (const [a, h] of [[0, 0.42], [2.1, 0.34], [4.2, 0.38]]) { const c = Math.cos(a), s = Math.sin(a); v.push(c * 0.09 - s * 0.05, 0, s * 0.09 + c * 0.05, c * 0.09 + s * 0.07, 0, s * 0.09 - c * 0.07, c * 0.26, h, s * 0.26); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3)); g.computeVertexNormals();
    const nm = g.attributes.normal.array; for (let i = 0; i < nm.length; i += 3) { nm[i] *= 0.3; nm[i + 2] *= 0.3; nm[i + 1] = 1; }
    const tm = this.tuft = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), cnt);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
    this.tuftOf = new Map(); let n = 0;
    for (let g2 = 0; n < cnt && g2 < cnt * 5; g2++) {
      const a = rnd() * 6.283, r = 10 + Math.sqrt(rnd()) * 50, x = Math.cos(a) * r, z = Math.sin(a) * r, id = t.idx(x, z);
      if (t.h0[id] < 2.4 || noise2(x * 0.13, z * 0.13, 5) < 0.42 || Math.hypot(x - hub.x, z - hub.z) < 10 || Math.abs(this.target[id] - t.h0[id]) > 0.1) continue;
      const s = 0.8 + rnd() * 1.1; M.compose(new THREE.Vector3(x, t.height(x, z, this.target) - 0.04, z), Q.setFromAxisAngle(Y, rnd() * 6.28), new THREE.Vector3(s, s, s));
      tm.setMatrixAt(n, M); tm.setColorAt(n, col.setHSL(0.25 + rnd() * 0.05, 0.6, 0.36 + rnd() * 0.14));
      if (!this.tuftOf.has(id)) this.tuftOf.set(id, []); this.tuftOf.get(id).push(n); n++;
    }
    tm.count = n; tm.frustumCulled = false; tm.receiveShadow = true; this.deco.add(tm);
  }
  setLow(on) { this.low = on; if (this.deco) for (const c of this.deco.children) if (c.userData.tree) c.castShadow = !on; }
  clearDeco(x, z, r) { // 标题场景清场
    this.trees.forEach((q, i) => { if (Math.hypot(q.x - x, q.z - z) < r) { q.down = true; this.setTree(i, 0, 0); } });
  }
  hideTuft(id) {
    const l = this.tuftOf.get(id); if (!l) return;
    if (Math.abs(this.target[id] - this.t.h0[id]) < 0.12 && !this.t.pk[id]) return;
    this.tuftOf.delete(id); for (const n of l) this.tuft.setMatrixAt(n, ZEROM); this.tuft.instanceMatrix.needsUpdate = true;
  }
  setTree(k, tilt, scale) {
    const q = this.trees[k]; if (!q) return;
    _p.set(q.x, this.t.h[q.id] - 0.1, q.z); _q.setFromAxisAngle(_a.set(Math.cos(q.dir), 0, Math.sin(q.dir)), tilt).multiply(_q2.setFromAxisAngle(_y, q.rot)); _s.setScalar(q.s * scale);
    _m.compose(_p, _q, _s);
    for (const m of q.meshes) { m.setMatrixAt(q.i, _m2.multiplyMatrices(_m, m.userData.local)); m.instanceMatrix.needsUpdate = true; }
  }
  checkTrees() {
    if (!this.trees) return;
    this.ti = this.ti || 0;
    for (let c = 0; c < 24; c++) { const i = this.ti = (this.ti + 1) % Math.max(1, this.trees.length), q = this.trees[i]; if (!q || q.down) continue; if (Math.abs(this.target[q.id] - q.y) > 0.7) { q.down = true; this.falling.push({ i, a: 0, v: 0.4, t: 0 }); this.onTree?.(q); } }
  }
  dispose() { this.scene.remove(this.mesh, this.water, this.deco); this.geo.dispose(); this.mat.dispose(); this.wgeo.dispose(); }
}

const ZEROM = new THREE.Matrix4().makeScale(0, 0, 0);
const _p = new THREE.Vector3(), _s = new THREE.Vector3(), _a = new THREE.Vector3(), _y = new THREE.Vector3(0, 1, 0), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4();

function flatten(group) {
  group.updateMatrixWorld(true); const out = [];
  group.traverse((o) => { if (o.isMesh) out.push({ geo: o.geometry, mat: o.material, local: o.matrixWorld.clone() }); });
  return out;
}
