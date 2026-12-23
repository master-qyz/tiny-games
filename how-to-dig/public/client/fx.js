// 特效：一个实例化粒子池 + 少量专用网格（圆环/火球/水柱/拖尾/绳子/光柱）。每帧零分配
import * as THREE from 'three';

const MAX = 1500;
// 粒子字段（交错存放，删除时整段搬移）
const S = 28;
const VX = 3, AX = 6, ANG = 9, SPIN = 10, SIZE = 11, SX = 12, AGE = 15, LIFE = 16, GRAV = 17, DRAG = 18,
  CURVE = 19, CR = 20, SHAPE = 23, GLOW = 24, BOUNCE = 25, MOVE = 26, PH = 27;
const CUBE = 0, DISC = 1, STAR = 2, HEART = 3, BALL = 4;
const C_CHUNK = 0, C_PUFF = 1, C_BLISTER = 2, C_TWINKLE = 3; // 大小随寿命的曲线
const M_SPIN = 0, M_ALIGN = 1, M_FLUTTER = 2;                // 朝向/运动方式

const TAU = Math.PI * 2;
const PARTY = [0xff4d6d, 0xffb800, 0x2fd17a, 0x2fa8ff, 0xb06bff, 0xff8a1f, 0xff7ad1, 0xffffff];
const WATER = [0xffffff, 0xd9f8ff, 0x9fe9ff, 0x5fd0f7];
const rnd = Math.random;
const rr = (a, b) => a + (b - a) * rnd();
const num = (v, d) => (typeof v === 'number' && v === v ? v : d);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// sRGB -> 线性查表，避免每粒子建 Color
const LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) { const c = i / 255; LIN[i] = c < 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
const tmpC = new THREE.Color();
function toHex(c, d) {
  if (typeof c === 'number' && c === c) return c;
  if (c == null) return d;
  if (c.isColor) return c.getHex();
  if (typeof c === 'string') return tmpC.set(c).getHex();
  return d;
}

const NOISE = /* glsl */`
float h31(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vn(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fb(vec3 p){ return vn(p)*.55+vn(p*2.1+3.)*.3+vn(p*4.3+7.)*.15; }
`;
const OUT = '\n#include <colorspace_fragment>\n';

// ---------- 粒子几何：同一拓扑（极-环-环-环-极），每种形状一套顶点位置 ----------
function particleGeometry() {
  const SEG = 12;
  const outline = {
    cube: (k) => { // 圆角方块：四角收进去一点
      const side = (k / 3) | 0, u = (k % 3) / 3, p = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
      const a = p[side], b = p[(side + 1) % 4];
      return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
    },
    disc: (k) => [Math.cos(k / SEG * TAU) * 0.5, Math.sin(k / SEG * TAU) * 0.5],
    star: (k) => { // 五角星 10 个点，最后两点重合
      const q = Math.min(k, 9), a = q / 10 * TAU + Math.PI / 2, r = q % 2 ? 0.27 : 0.6;
      return [Math.cos(a) * r, Math.sin(a) * r];
    },
    heart: (k) => {
      const t = k / SEG * TAU, s = Math.sin(t);
      return [0.55 * s * s * s, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 30 + 0.05];
    },
  };
  // 每个形状三圈环：[缩放, z]
  const rings = {
    cube: [[0.8, 0.5], [1.04, 0.0], [0.8, -0.5]],
    disc: [[0.8, 0.09], [1, 0], [0.8, -0.09]],
    star: [[0.72, 0.13], [1, 0], [0.72, -0.13]],
    heart: [[0.7, 0.2], [1, 0], [0.7, -0.2]],
  };
  const polar = { cube: 0.5, disc: 0.06, star: 0.17, heart: 0.24 };
  const nv = SEG * 3 + 2;
  const g = new THREE.BufferGeometry();
  const make = (name) => {
    const a = new Float32Array(nv * 3);
    a[2] = polar[name]; a[(nv - 1) * 3 + 2] = -polar[name];
    for (let j = 0; j < 3; j++) for (let k = 0; k < SEG; k++) {
      const p = outline[name](k), [s, z] = rings[name][j], o = (1 + j * SEG + k) * 3;
      // 爱心轮廓是顺时针的，翻一下 x 保持朝外
      a[o] = p[0] * s * (name === 'heart' ? -1 : 1); a[o + 1] = p[1] * s; a[o + 2] = z;
    }
    return new THREE.BufferAttribute(a, 3);
  };
  const ball = new Float32Array(nv * 3), nor = new Float32Array(nv * 3);
  ball[2] = 0.5; ball[(nv - 1) * 3 + 2] = -0.5;
  for (let j = 0; j < 3; j++) for (let k = 0; k < SEG; k++) {
    const e = [0.86, 0, -0.86][j], c = Math.cos(e), o = (1 + j * SEG + k) * 3;
    ball[o] = Math.cos(k / SEG * TAU) * c * 0.5; ball[o + 1] = Math.sin(k / SEG * TAU) * c * 0.5; ball[o + 2] = Math.sin(e) * 0.5;
  }
  for (let i = 0; i < nor.length; i++) nor[i] = ball[i] * 2;
  const idx = [];
  for (let k = 0; k < SEG; k++) {
    const n = (k + 1) % SEG;
    idx.push(0, 1 + k, 1 + n);
    for (let j = 0; j < 2; j++) {
      const a = 1 + j * SEG + k, b = 1 + j * SEG + n, c = a + SEG, d = b + SEG;
      idx.push(a, c, b, b, c, d);
    }
    idx.push(nv - 1, 1 + 2 * SEG + n, 1 + 2 * SEG + k);
  }
  g.setIndex(idx);
  g.setAttribute('position', make('cube'));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('pDisc', make('disc'));
  g.setAttribute('pStar', make('star'));
  g.setAttribute('pHeart', make('heart'));
  g.setAttribute('pBall', new THREE.BufferAttribute(ball, 3));
  return g;
}

function particleMaterial() {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec3 pDisc, pStar, pHeart, pBall; attribute vec2 aFx; varying vec2 vFx;`)
      .replace('#include <begin_vertex>', `
vec3 transformed = aFx.x<.5 ? position : aFx.x<1.5 ? pDisc : aFx.x<2.5 ? pStar : aFx.x<3.5 ? pHeart : pBall;
vFx = aFx;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFx;')
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
if (vFx.x < 3.5) normal = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += diffuseColor.rgb * vFx.y; diffuseColor.rgb *= 1. - .5 * min(vFx.y, 1.);`); // 自发光越强受光越弱，白泡沫不发灰
    // 圆球类（水珠/烟尘/泡沫）用卡通两段明暗，保证白的就是亮白
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
if (vFx.x > 3.5) {
  float l = dot(normal, viewMatrix[1].xyz) * .62;
  vec3 tint = vec3(1.);
  #if NUM_DIR_LIGHTS > 0
    l += dot(normal, directionalLights[0].direction) * .45;
  #endif
  #if NUM_HEMI_LIGHTS > 0
    tint = hemisphereLights[0].skyColor; tint = mix(vec3(1.), tint / max(max(tint.r, tint.g), max(tint.b, .001)), .7);
  #endif
  outgoingLight = vBall * tint * mix(vec3(.74,.85,.95), vec3(1.08), smoothstep(-.42,.22,l)) * mix(.92, 1.12, smoothstep(.2,.7,l));
}
#include <opaque_fragment>`).replace('#include <emissivemap_fragment>', 'vec3 vBall = diffuseColor.rgb;\n#include <emissivemap_fragment>');
  };
  return m;
}

export function createFx(scene, camera) {
  const root = new THREE.Group();
  root.name = 'fx';
  scene.add(root);
  let time = 0;
  let ground = null; // 可选：(x,z)=>地面高度，设置后粒子会在地上弹

  const gN = new THREE.Vector3(0, 1, 0);
  function groundNormal(x, y, z) { // 贴地的东西跟着坡度倾斜；没设地面函数时就是平的
    gN.set(0, 1, 0);
    if (ground === null || Math.abs(ground(x, z) - y) > 1.2) return gN;
    const e = 0.9; gN.set(ground(x - e, z) - ground(x + e, z), 2 * e, ground(x, z - e) - ground(x, z + e)).normalize();
    if (gN.y < 0.4) gN.set(0, 1, 0);
    return gN;
  }

  // ================= 粒子池 =================
  const P = new Float32Array(MAX * S);
  let count = 0, victim = 0;
  const geo = particleGeometry();
  const fxAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2);
  geo.setAttribute('aFx', fxAttr);
  const pool = new THREE.InstancedMesh(geo, particleMaterial(), MAX);
  pool.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
  for (const a of [fxAttr, pool.instanceMatrix, pool.instanceColor]) a.setUsage(THREE.DynamicDrawUsage);
  pool.count = 0; pool.visible = false;
  pool.frustumCulled = false; pool.matrixAutoUpdate = false;
  root.add(pool);
  const M = pool.instanceMatrix.array, IC = pool.instanceColor.array, IF = fxAttr.array;
  const rM = { start: 0, count: 0 }, rC = { start: 0, count: 0 }, rF = { start: 0, count: 0 };

  function spawn(x, y, z, vx, vy, vz, size, life, shape, hex) {
    let i;
    if (count < MAX) i = count++; else { victim = (victim + 7) % MAX; i = victim; }
    const o = i * S;
    P[o] = x; P[o + 1] = y; P[o + 2] = z;
    P[o + VX] = vx; P[o + VX + 1] = vy; P[o + VX + 2] = vz;
    let ax = rnd() - 0.5, ay = rnd() - 0.5, az = rnd() - 0.5;
    const l = Math.sqrt(ax * ax + ay * ay + az * az) || 1;
    P[o + AX] = ax / l; P[o + AX + 1] = ay / l; P[o + AX + 2] = az / l;
    P[o + ANG] = rnd() * TAU; P[o + SPIN] = rr(-9, 9);
    P[o + SIZE] = size; P[o + SX] = 1; P[o + SX + 1] = 1; P[o + SX + 2] = 1;
    P[o + AGE] = 0; P[o + LIFE] = life; P[o + GRAV] = 18; P[o + DRAG] = 0.4;
    P[o + CURVE] = C_CHUNK; P[o + SHAPE] = shape; P[o + GLOW] = 0.12;
    P[o + BOUNCE] = 0; P[o + MOVE] = M_SPIN; P[o + PH] = rnd() * TAU;
    tint(o, hex, 0);
    return o;
  }
  // 给颜色加一点明暗抖动
  function tint(o, hex, jit) {
    const k = 1 + (rnd() - 0.5) * 2 * jit;
    P[o + CR] = LIN[(hex >> 16) & 255] * k; P[o + CR + 1] = LIN[(hex >> 8) & 255] * k; P[o + CR + 2] = LIN[hex & 255] * k;
  }
  function puff(x, y, z, vx, vy, vz, size, life, hex, glow) {
    const o = spawn(x, y, z, vx, vy, vz, size, life, BALL, hex);
    P[o + CURVE] = C_PUFF; P[o + GRAV] = -0.6; P[o + DRAG] = 2.6; P[o + GLOW] = glow; P[o + SPIN] = 0;
    return o;
  }
  function drop(x, y, z, vx, vy, vz, size, life) {
    const o = spawn(x, y, z, vx, vy, vz, size, life, BALL, WATER[(rnd() * 4) | 0]);
    P[o + MOVE] = M_ALIGN; P[o + GLOW] = 0.35; P[o + DRAG] = 0.15;
    return o;
  }

  function stepParticles(dt) {
    let i = 0;
    while (i < count) {
      const o = i * S;
      const age = P[o + AGE] += dt, life = P[o + LIFE];
      if (age >= life) {
        if (P[o + CURVE] === C_BLISTER) popBlister(o);
        const last = --count;
        if (i !== last) P.copyWithin(o, last * S, last * S + S);
        continue;
      }
      const k = age / life, mv = P[o + MOVE];
      const dr = Math.exp(-P[o + DRAG] * dt);
      let vx = P[o + VX] * dr, vy = (P[o + VX + 1] - P[o + GRAV] * dt) * dr, vz = P[o + VX + 2] * dr;
      if (mv === M_FLUTTER) { // 彩纸/羽毛左右飘
        const w = P[o + PH] + age * 5;
        P[o] += Math.sin(w) * 1.1 * dt; P[o + 2] += Math.cos(w * 0.8) * 1.1 * dt;
      }
      let x = P[o] += vx * dt, y = P[o + 1] += vy * dt, z = P[o + 2] += vz * dt;
      if (ground !== null && P[o + BOUNCE] > 0 && vy < 0) {
        const gy = ground(x, z) + P[o + SIZE] * 0.4;
        if (y < gy && y > gy - 2) {
          y = P[o + 1] = gy; vy = -vy * P[o + BOUNCE];
          if (vy < 0.8) { vy = 0; P[o + SPIN] *= 0.5; }
          vx *= 0.6; vz *= 0.6; P[o + SPIN] *= 0.7;
        }
      }
      P[o + VX] = vx; P[o + VX + 1] = vy; P[o + VX + 2] = vz;

      let s = P[o + SIZE];
      switch (P[o + CURVE]) {
        case C_PUFF: { const q = 1 - k, e = k < 0.4 ? 0 : (k - 0.4) / 0.6; s *= (0.3 + 0.7 * (1 - q * q * q)) * (1 - e * e); break; }
        case C_BLISTER: s *= Math.sqrt(k) * (1 + 0.12 * Math.sin(age * 26)); break;
        case C_TWINKLE: s *= Math.sin(Math.PI * k); break;
        default: s *= Math.min(1, age * 22 + 0.35) * (1 - smooth(0.62, 1, k));
      }
      const m = i * 16;
      let sx = P[o + SX] * s, sy = P[o + SX + 1] * s, sz = P[o + SX + 2] * s;
      if (mv === M_ALIGN) { // 沿速度方向拉长
        const sp = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1e-4;
        const dx = vx / sp, dy = vy / sp, dz = vz / sp;
        let bx, by, bz; // right = dir × 参考轴
        if (dy > 0.9 || dy < -0.9) { bx = 0; by = dz; bz = -dy; } else { bx = -dz; by = 0; bz = dx; }
        const bl = Math.sqrt(bx * bx + by * by + bz * bz) || 1; bx /= bl; by /= bl; bz /= bl;
        const cx = by * dz - bz * dy, cy = bz * dx - bx * dz, cz = bx * dy - by * dx;
        sy *= 1 + Math.min(2.2, sp * 0.07);
        M[m] = bx * sx; M[m + 1] = by * sx; M[m + 2] = bz * sx;
        M[m + 4] = dx * sy; M[m + 5] = dy * sy; M[m + 6] = dz * sy;
        M[m + 8] = cx * sz; M[m + 9] = cy * sz; M[m + 10] = cz * sz;
      } else {
        const a = P[o + ANG] += P[o + SPIN] * dt;
        const c = Math.cos(a), q = Math.sin(a), t = 1 - c, ux = P[o + AX], uy = P[o + AX + 1], uz = P[o + AX + 2];
        M[m] = (t * ux * ux + c) * sx; M[m + 1] = (t * ux * uy + q * uz) * sx; M[m + 2] = (t * ux * uz - q * uy) * sx;
        M[m + 4] = (t * ux * uy - q * uz) * sy; M[m + 5] = (t * uy * uy + c) * sy; M[m + 6] = (t * uy * uz + q * ux) * sy;
        M[m + 8] = (t * ux * uz + q * uy) * sz; M[m + 9] = (t * uy * uz - q * ux) * sz; M[m + 10] = (t * uz * uz + c) * sz;
      }
      M[m + 12] = x; M[m + 13] = y; M[m + 14] = z; M[m + 15] = 1;
      IC[i * 3] = P[o + CR]; IC[i * 3 + 1] = P[o + CR + 1]; IC[i * 3 + 2] = P[o + CR + 2];
      IF[i * 2] = P[o + SHAPE]; IF[i * 2 + 1] = P[o + GLOW];
      i++;
    }
    pool.count = count;
    pool.visible = count > 0;
    if (count > 0) {
      upload(pool.instanceMatrix, rM, count * 16); upload(pool.instanceColor, rC, count * 3); upload(fxAttr, rF, count * 2);
    }
  }
  function upload(attr, range, n) {
    range.count = n; attr.updateRanges.length = 0; attr.updateRanges.push(range); attr.needsUpdate = true;
  }

  // ================= 扩散环（实例化，一次绘制） =================
  const RN = 24;
  const ringGeo = new THREE.PlaneGeometry(2, 2); ringGeo.rotateX(-Math.PI / 2);
  const ringFx = new THREE.InstancedBufferAttribute(new Float32Array(RN * 2), 2); // 进度, 样式
  ringGeo.setAttribute('aR', ringFx);
  const rings = new THREE.InstancedMesh(ringGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    vertexShader: `attribute vec2 aR; varying vec2 vP; varying vec2 vR; varying vec3 vC;
void main(){ vP=position.xz; vR=aR; vC=instanceColor; gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec2 vP; varying vec2 vR; varying vec3 vC;
void main(){ float d=length(vP), k=vR.x, w=mix(.42,.02,k);
  float a=atan(vP.y,vP.x); float e=.96+.03*sin(a*9.+vR.y)*k;
  float aa=fwidth(d)+.004;
  float o=smoothstep(e,e-aa,d)*smoothstep(e-w-aa,e-w,d);
  if(o<.01) discard;
  gl_FragColor=vec4(mix(vC,vec3(1.),.35+.4*smoothstep(e-w,e,d)), o*(1.-k*k));${OUT}}`,
  }), RN);
  rings.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(RN * 3), 3);
  rings.frustumCulled = false; rings.visible = false; rings.renderOrder = 4;
  root.add(rings);
  // 每个环：age, life, r, x, y, z, 在用, 法线xyz
  const RS = 10, RG = new Float32Array(RN * RS); let ringAt = 0;
  function addRing(x, y, z, hex, r, life, delay) {
    const i = ringAt; ringAt = (ringAt + 1) % RN;
    const o = i * RS, n = groundNormal(x, y, z);
    if (ground !== null) { const gy = ground(x, z); if (gy > y && gy - y < 1.5) y = gy + 0.05; } // 不要埋进土里
    RG[o + 7] = n.x; RG[o + 8] = n.y; RG[o + 9] = n.z;
    RG[o] = -delay; RG[o + 1] = life; RG[o + 2] = r; RG[o + 3] = x; RG[o + 4] = y; RG[o + 5] = z; RG[o + 6] = 1;
    const c = rings.instanceColor.array;
    c[i * 3] = LIN[(hex >> 16) & 255]; c[i * 3 + 1] = LIN[(hex >> 8) & 255]; c[i * 3 + 2] = LIN[hex & 255];
    rings.instanceColor.needsUpdate = true;
    ringFx.array[i * 2 + 1] = rnd() * TAU;
  }
  function stepRings(dt) {
    const m = rings.instanceMatrix.array; let any = false;
    for (let i = 0; i < RN; i++) {
      const o = i * RS, b = i * 16;
      if (RG[o + 6] === 0) { for (let q = 0; q < 11; q++) m[b + q] = 0; continue; }
      const age = RG[o] += dt;
      if (age >= RG[o + 1]) { RG[o + 6] = 0; for (let q = 0; q < 11; q++) m[b + q] = 0; any = true; continue; }
      any = true;
      const k = clamp(age / RG[o + 1], 0, 1), s = age < 0 ? 0 : RG[o + 2] * (1 - Math.pow(1 - k, 3));
      const nx = RG[o + 7], ny = RG[o + 8], nz = RG[o + 9], q = 1 / Math.sqrt(nx * nx + ny * ny), up = 0.05 + 0.035 * s;
      const rx = ny * q, ry = -nx * q; // 切线 = 法线 × Z
      m[b] = rx * s; m[b + 1] = ry * s; m[b + 2] = 0; m[b + 4] = nx; m[b + 5] = ny; m[b + 6] = nz;
      m[b + 8] = ry * nz * s; m[b + 9] = -rx * nz * s; m[b + 10] = (rx * ny - ry * nx) * s;
      m[b + 12] = RG[o + 3] + nx * up; m[b + 13] = RG[o + 4] + ny * up; m[b + 14] = RG[o + 5] + nz * up; m[b + 15] = 1;
      ringFx.array[i * 2] = k;
    }
    rings.visible = any;
    if (any) { rings.instanceMatrix.needsUpdate = true; ringFx.needsUpdate = true; }
  }

  // ================= 卡通火球 =================
  const fireGeo = new THREE.IcosahedronGeometry(1, 14);
  const burstGeo = new THREE.PlaneGeometry(2, 2);
  const booms = [];
  for (let i = 0; i < 4; i++) {
    const mat = new THREE.ShaderMaterial({
      toneMapped: false, uniforms: { uK: { value: 0 }, uS: { value: i * 13.7 }, uSun: { value: new THREE.Vector3(0.45, 0.78, -0.43) } },
      vertexShader: `uniform float uK,uS; varying vec3 vP; varying float vN; varying vec3 vW;${NOISE}
void main(){ vec3 n=normalize(position); vP=n;
  float b1=abs(2.*vn(n*2.1+vec3(uS,-uK*1.5,0.))-1.), b2=abs(2.*vn(n*4.6+vec3(0.,-uK*2.2,uS))-1.); float b=b1*.66+b2*.34; vN=b; // 一鼓一鼓的菜花状
  vec3 p=n*(.66+.52*sqrt(b1)+.20*sqrt(b2)); vW=normalize(mat3(modelMatrix)*n);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
      fragmentShader: `uniform float uK,uS; uniform vec3 uSun; varying vec3 vP; varying float vN; varying vec3 vW;${NOISE}
void main(){ float f=fb(vP*3.4+vec3(uS,-uK*2.4,0.));
  if(f<smoothstep(.42,.95,uK)*.95-.02) discard;          // 溶解
  float heat=vN*.95+f*.45-uK*1.25+.16;
  vec3 smoke=mix(vec3(.16,.12,.12),vec3(.55,.48,.46),smoothstep(-.3,.8,dot(vW,uSun)));
  vec3 c=smoke;
  c=mix(c,vec3(.78,.08,.02),smoothstep(-.02,.0,heat));
  c=mix(c,vec3(1.,.28,.02),smoothstep(.10,.12,heat));
  c=mix(c,vec3(1.,.62,.04),smoothstep(.27,.29,heat));
  c=mix(c,vec3(1.,.93,.42),smoothstep(.46,.48,heat));
  c=mix(c,vec3(1.,1.,.90),smoothstep(.66,.68,heat));
  gl_FragColor=vec4(c,1.);${OUT}}`,
    });
    const fire = new THREE.Mesh(fireGeo, mat);
    // 漫画式放射星闪光（始终面向镜头）
    const bmat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false, uniforms: { uK: { value: 0 }, uS: { value: i * 2.1 } },
      vertexShader: 'varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform float uK,uS; varying vec2 vP;
float sp(float a,float n){ return abs(fract(a*n/6.2831853)-.5)*2.; }
void main(){ float d=length(vP), a=atan(vP.y,vP.x)+uS;
  float e=.48+.34*sp(a,11.)+.16*sp(a+.3,7.); float aa=fwidth(d)+.003;
  float o=smoothstep(e,e-aa,d)*smoothstep(uK*1.15-.35-aa,uK*1.15-.35,d);
  if(o<.01) discard;
  vec3 c=d<e*.62?vec3(1.):d<e*.84?vec3(1.,.86,.25):vec3(1.,.42,.05);
  gl_FragColor=vec4(c,o*(1.-smoothstep(.7,1.,uK)));${OUT}}`,
    });
    const burst = new THREE.Mesh(burstGeo, bmat);
    fire.visible = burst.visible = false; fire.frustumCulled = burst.frustumCulled = false; burst.renderOrder = 5;
    root.add(fire, burst);
    booms.push({ fire, burst, t: 9, r: 1, spin: 0 });
  }
  let boomAt = 0;
  function stepBooms(dt) {
    for (let i = 0; i < booms.length; i++) {
      const b = booms[i];
      if (b.t > 1.3) { if (b.fire.visible) b.fire.visible = b.burst.visible = false; continue; }
      b.t += dt;
      const k = clamp(b.t / 1.05, 0, 1), f = clamp(b.t / 0.26, 0, 1);
      b.fire.visible = k < 1;
      const e = 1 - Math.pow(1 - Math.min(1, b.t * 3.2), 4);
      const s = b.r * (0.25 + 0.95 * e + 0.12 * k);
      b.fire.scale.set(s, s * (1 + 0.18 * k), s);
      b.fire.position.y = b.y + b.r * (0.35 * e + 0.9 * k * k);
      b.fire.rotation.y = b.spin + b.t * 0.8;
      b.fire.material.uniforms.uK.value = k;
      b.burst.visible = f < 1;
      if (f < 1) {
        b.burst.quaternion.copy(camera.quaternion);
        b.burst.scale.setScalar(b.r * (1.1 + 2.1 * (1 - (1 - f) * (1 - f))));
        b.burst.material.uniforms.uK.value = f;
      }
    }
  }

  // ================= 喷嚏水柱 =================
  const SNEEZE_T = 3.0, SNEEZE_H = 46;
  const colGeo = new THREE.CylinderGeometry(1, 1, 1, 40, 44, true); colGeo.translate(0, 0.5, 0);
  const bowGeo = new THREE.PlaneGeometry(2, 1); bowGeo.translate(0, 0.5, 0);
  const jets = [];
  for (let i = 0; i < 2; i++) {
    const uni = { uT: { value: 0 }, uH: { value: 0 }, uFade: { value: 0 }, uFat: { value: 1 } };
    const colMat = (inner) => new THREE.ShaderMaterial({
      side: THREE.DoubleSide, toneMapped: false, uniforms: { ...uni, uIn: { value: inner } },
      vertexShader: `uniform float uT,uH,uFat,uIn; varying vec3 vL; varying float vN; varying float vY;${NOISE}
void main(){ float y=position.y; float a=atan(position.z,position.x);
  float prof=mix(1.12,.80,smoothstep(0.,.18,y))+1.9*pow(y,4.2)+.25*exp(-y*22.);
  float n=fb(vec3(position.x*1.6,y*9.-uT*7.,position.z*1.6+uIn*9.));
  float r=2.7*uFat*prof*(.80+.42*n)*(uIn>.5?.74:1.);
  r*=1.+.10*sin(y*20.-uT*22.)*smoothstep(.02,.3,y);
  vec3 p=vec3(position.x*r, y*uH, position.z*r);
  p.x+=sin(y*5.-uT*6.)*.6*y; p.z+=cos(y*4.-uT*5.)*.6*y;
  vL=vec3(position.x,y,position.z); vN=n; vY=y;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
      fragmentShader: `uniform float uT,uH,uFade,uIn; varying vec3 vL; varying float vN; varying float vY;${NOISE}
void main(){ float a=atan(vL.z,vL.x);
  vec3 q=vec3(vL.x*3.2, vY*uH*.16-uT*8.5, vL.z*3.2);
  float s=fb(q), s2=vn(vec3(vL.x*6.,vY*uH*.09-uT*11.,vL.z*6.));
  float edge=smoothstep(.62,1.02,vY)*.85+uFade*1.05;
  if(s*.75+s2*.3<edge-.02) discard;
  float lum=s*.62+s2*.42+vY*.16;
  vec3 c=vec3(.10,.55,.86);
  c=mix(c,vec3(.20,.74,.95),smoothstep(.36,.38,lum));
  c=mix(c,vec3(.58,.92,1.),smoothstep(.50,.52,lum));
  c=mix(c,vec3(1.),smoothstep(.64,.66,lum));
  c=mix(c,vec3(1.),smoothstep(.08,.0,vY)*.9);
  float side=.86+.14*vL.x;
  gl_FragColor=vec4(c*side,1.);${OUT}}`,
    });
    const g = new THREE.Group();
    const outer = new THREE.Mesh(colGeo, colMat(0)), inner = new THREE.Mesh(colGeo, colMat(1));
    const bow = new THREE.Mesh(bowGeo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, uniforms: { uA: { value: 0 }, uG: { value: 0 } },
      vertexShader: 'varying vec2 vP; void main(){ vP=vec2(position.x,position.y); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform float uA,uG; varying vec2 vP;
vec3 hue(float h){ return clamp(abs(fract(h+vec3(0.,.667,.333))*6.-3.)-1.,0.,1.); }
void main(){ float d=length(vP), k=(d-.74)/.24; if(k<0.||k>1.) discard;
  float sweep=atan(vP.y,-vP.x)/3.14159; 
  vec3 c=hue(mix(.78,.0,k)); c=mix(c,vec3(1.),.22);
  float a=smoothstep(0.,.10,k)*smoothstep(1.,.90,k)*smoothstep(.02,.26,vP.y)*smoothstep(uG,uG-.12,sweep);
  gl_FragColor=vec4(c,a*uA);${OUT}}`,
    }));
    bow.scale.set(34, 34, 1); bow.renderOrder = 3;
    outer.frustumCulled = inner.frustumCulled = bow.frustumCulled = false;
    g.add(outer, inner, bow); g.visible = false; root.add(g);
    jets.push({ g, uni, bow, t: 99, acc: 0, x: 0, y: 0, z: 0 });
  }
  let jetAt = 0;
  function stepJets(dt) {
    for (let j = 0; j < jets.length; j++) {
      const J = jets[j];
      if (J.t > SNEEZE_T + 1.6) { if (J.g.visible) J.g.visible = false; continue; }
      const t = J.t += dt;
      // 高度：猛冲过头 → 抖动 → 回落
      const up = 1 - Math.pow(1 - clamp(t / 0.55, 0, 1), 3);
      const over = 1 + 0.16 * Math.exp(-t * 2.2) * Math.sin(Math.min(t, 2) * 6);
      const down = smooth(SNEEZE_T - 0.75, SNEEZE_T, t);
      const h = SNEEZE_H * up * over * (1 - 0.62 * down);
      J.uni.uT.value = t; J.uni.uH.value = Math.max(0.1, h);
      J.uni.uFade.value = down; J.uni.uFat.value = (0.35 + 0.65 * up) * (1 - 0.45 * down);
      J.g.children[0].visible = J.g.children[1].visible = t < SNEEZE_T;
      J.bow.material.uniforms.uA.value = 0.72 * smooth(0.5, 1.1, t) * (1 - smooth(SNEEZE_T + 0.4, SNEEZE_T + 1.5, t));
      J.bow.material.uniforms.uG.value = smooth(0.45, 1.5, t) * 1.14;
      const ce = camera.matrixWorld.elements;
      J.bow.rotation.y = Math.atan2(ce[12] - J.x, ce[14] - J.z);
      if (t < SNEEZE_T) {
        J.acc += dt * (t < 0.5 ? 420 : 360) * (1 - down * 0.7);
        while (J.acc >= 1) {
          J.acc -= 1;
          const a = rnd() * TAU, c = Math.cos(a), s = Math.sin(a), q = rnd();
          if (q < 0.42) { // 顶上翻开的水花蘑菇
            const v = rr(5, 15);
            const o = drop(J.x + c * 4, J.y + h * rr(0.82, 0.98), J.z + s * 4, c * v, rr(1, 9), s * v, rr(0.4, 1.35), rr(1.3, 2.6));
            P[o + GRAV] = 17;
          } else if (q < 0.72) { // 顶端泡沫团
            const v = rr(3, 9);
            const o = puff(J.x + c * 3.5, J.y + h * rr(0.86, 1.02), J.z + s * 3.5, c * v, rr(1, 7), s * v, rr(2.2, 5.4), rr(0.6, 1.25), rnd() < 0.7 ? 0xffffff : 0xc4f2ff, 0.6);
            P[o + GRAV] = 7; P[o + DRAG] = 1.2;
          } else if (q < 0.86) { // 柱身甩出的水珠
            const o = drop(J.x + c * 2.6, J.y + h * rr(0.1, 0.8), J.z + s * 2.6, c * rr(2, 7), rr(4, 14), s * rr(2, 7), rr(0.2, 0.5), rr(0.8, 1.5));
            P[o + GRAV] = 20;
          } else { // 底部白雾
            const v = rr(6, 12);
            puff(J.x + c * 3, J.y + rr(0.2, 0.9), J.z + s * 3, c * v, rr(0.5, 2.5), s * v, rr(1.2, 2.6), rr(0.6, 1.1), 0xffffff, 0.45);
          }
        }
      }
    }
  }

  // ================= 拖尾（所有拖尾共用一条几何，一次绘制） =================
  const TN = 14, TP = 28, TLIFE = 0.5;
  const tGeo = new THREE.BufferGeometry();
  const tPos = new THREE.BufferAttribute(new Float32Array(TN * TP * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const tCol = new THREE.BufferAttribute(new Float32Array(TN * TP * 2 * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const tSide = new Float32Array(TN * TP * 2), tIdx = [];
  for (let t = 0; t < TN; t++) for (let i = 0; i < TP; i++) {
    const v = (t * TP + i) * 2; tSide[v] = -1; tSide[v + 1] = 1;
    if (i < TP - 1) tIdx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
  }
  tGeo.setIndex(tIdx);
  tGeo.setAttribute('position', tPos); tGeo.setAttribute('aC', tCol); tGeo.setAttribute('aS', new THREE.BufferAttribute(tSide, 1));
  const trailMesh = new THREE.Mesh(tGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    vertexShader: 'attribute vec4 aC; attribute float aS; varying vec4 vC; varying float vS; void main(){ vC=aC; vS=aS; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec4 vC; varying float vS; void main(){ float d=abs(vS), core=smoothstep(.42,.12,d)*vC.a;
  float a=vC.a*smoothstep(1.,.80,d); if(a<.01) discard;
  gl_FragColor=vec4(mix(vC.rgb,vec3(1.),core*.8),a*.9);${OUT}}`,
  }));
  trailMesh.frustumCulled = false; trailMesh.visible = false; trailMesh.renderOrder = 6;
  root.add(trailMesh);
  const trails = [];
  for (let i = 0; i < TN; i++) trails.push({ id: null, n: 0, fed: 0, w: 0.5, r: 1, g: 1, b: 1, hx: 0, hy: 0, hz: 0, pts: new Float32Array(TP * 4) });
  function stepTrails(dt) {
    let any = false;
    const ce = camera.matrixWorld.elements, cx = ce[12], cy = ce[13], cz = ce[14];
    const A = tPos.array, C = tCol.array;
    for (let t = 0; t < TN; t++) {
      const T = trails[t];
      const base = t * TP * 2;
      if (T.id === null) continue;
      any = true;
      const p = T.pts;
      let drops = 0;
      for (let i = 0; i < T.n; i++) { p[i * 4 + 3] += dt; if (p[i * 4 + 3] > TLIFE) drops++; }
      if (drops) { p.copyWithin(0, drops * 4, T.n * 4); T.n -= drops; }
      T.fed += dt;
      if (T.n < 2) { // 清空几何；停喂了就回收
        for (let i = 0; i < TP * 2; i++) C[(base + i) * 4 + 3] = 0;
        if (T.fed > 0.15) { T.id = null; T.n = 0; }
        continue;
      }
      for (let i = 0; i < TP; i++) {
        const q = Math.min(i, T.n - 1), a = Math.max(0, q - 1) * 4, b = Math.min(T.n - 1, q + 1) * 4, o = q * 4;
        const tx = p[b] - p[a], ty = p[b + 1] - p[a + 1], tz = p[b + 2] - p[a + 2];
        const ex = cx - p[o], ey = cy - p[o + 1], ez = cz - p[o + 2];
        let nx = ty * ez - tz * ey, ny = tz * ex - tx * ez, nz = tx * ey - ty * ex;
        const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        const k = clamp(1 - p[o + 3] / TLIFE, 0, 1), w = T.w * 0.5 * (0.15 + 0.85 * k) / l;
        nx *= w; ny *= w; nz *= w;
        const v = (base + i * 2) * 3, c = (base + i * 2) * 4;
        A[v] = p[o] - nx; A[v + 1] = p[o + 1] - ny; A[v + 2] = p[o + 2] - nz;
        A[v + 3] = p[o] + nx; A[v + 4] = p[o + 1] + ny; A[v + 5] = p[o + 2] + nz;
        C[c] = C[c + 4] = T.r; C[c + 1] = C[c + 5] = T.g; C[c + 2] = C[c + 6] = T.b; C[c + 3] = C[c + 7] = k;
      }
    }
    trailMesh.visible = any;
    if (any) { tPos.needsUpdate = true; tCol.needsUpdate = true; }
  }

  // ================= 抛物线预览 =================
  const AN = 46;
  const beadGeo = new THREE.CapsuleGeometry(0.085, 0.3, 3, 8); beadGeo.rotateX(Math.PI / 2);
  const beadOut = new THREE.CapsuleGeometry(0.135, 0.3, 3, 8); beadOut.rotateX(Math.PI / 2);
  const beadMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, fog: false });
  const beads = new THREE.InstancedMesh(beadGeo, beadMat, AN);
  const beadsO = new THREE.InstancedMesh(beadOut, new THREE.MeshBasicMaterial({ color: 0x1d1a16, side: THREE.BackSide, toneMapped: false, fog: false }), AN);
  beadsO.instanceMatrix = beads.instanceMatrix;
  beads.frustumCulled = beadsO.frustumCulled = false;
  const markGeo = new THREE.PlaneGeometry(2, 2); markGeo.rotateX(-Math.PI / 2);
  const markUni = { uT: { value: 0 }, uC: { value: new THREE.Color(0xffb800) } };
  const markMat = (alpha, test) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: test, side: THREE.DoubleSide, toneMapped: false,
    uniforms: { ...markUni, uA: { value: alpha } }, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8,
    vertexShader: 'varying vec2 vP; void main(){ vP=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform float uT,uA; uniform vec3 uC; varying vec2 vP;
float band(float d,float c,float w,float aa){ return smoothstep(w+aa,w,abs(d-c)); }
void main(){ float d=length(vP), a=atan(vP.y,vP.x), aa=fwidth(d)+.004;
  float dash=smoothstep(.0,.12,abs(fract(a*8./6.2831853+uT*.35)-.5)-.12);
  float pr=fract(uT*.9), pulse=band(d,mix(.86,.18,pr),.035,aa)*(1.-pr)*.8;
  float ink=max(band(d,.86,.115,aa)*dash, smoothstep(.215+aa,.215,d));
  float col=max(band(d,.86,.062,aa)*smoothstep(.02,.14,abs(fract(a*8./6.2831853+uT*.35)-.5)-.15), smoothstep(.15+aa,.15,d));
  vec3 c=mix(vec3(.012,.010,.008),d<.3?vec3(1.):uC,col); c=mix(c,vec3(1.),pulse*(1.-ink));
  float o=max(max(ink,pulse),smoothstep(.9,.0,d)*.12); if(o<.01) discard;
  gl_FragColor=vec4(c,o*uA);${OUT}}`,
  });
  const markA = new THREE.Mesh(markGeo, markMat(1, true)), markB = new THREE.Mesh(markGeo, markMat(0.28, false));
  markA.renderOrder = 8; markB.renderOrder = 7;
  const arcG = new THREE.Group(); arcG.add(beads, beadsO, markA, markB); arcG.visible = false; root.add(arcG);
  const UP = new THREE.Vector3(0, 1, 0), tv = new THREE.Vector3(), tq = new THREE.Quaternion();
  const AP = new Float32Array(256 * 3); let apN = 0;
  function readPoints(pts) { // 接受 [{x,y,z}] / [[x,y,z]] / 平铺数组
    const f = pts[0]; let n = 0;
    if (typeof f === 'number') { n = Math.min(256, (pts.length / 3) | 0); for (let i = 0; i < n * 3; i++) AP[i] = pts[i]; }
    else {
      n = Math.min(256, pts.length);
      const arr = f && f.x === undefined;
      for (let i = 0; i < n; i++) { const p = pts[i]; AP[i * 3] = arr ? p[0] : p.x; AP[i * 3 + 1] = arr ? p[1] : p.y; AP[i * 3 + 2] = arr ? p[2] : p.z; }
    }
    return n;
  }
  function layBeads() {
    const m = beads.instanceMatrix.array; let n = 0;
    let total = 0;
    for (let i = 1; i < apN; i++) total += Math.hypot(AP[i * 3] - AP[i * 3 - 3], AP[i * 3 + 1] - AP[i * 3 - 2], AP[i * 3 + 2] - AP[i * 3 - 1]);
    const gap = Math.max(0.85, total / (AN - 2));
    let next = (time * 3.2 % 1) * gap, run = 0;
    for (let i = 1; i < apN && n < AN; i++) {
      const a = i * 3 - 3, b = i * 3;
      const dx = AP[b] - AP[a], dy = AP[b + 1] - AP[a + 1], dz = AP[b + 2] - AP[a + 2], l = Math.hypot(dx, dy, dz);
      if (l < 1e-5) continue;
      const fx = dx / l, fy = dy / l, fz = dz / l;
      const rl = Math.hypot(fx, fz) || 1, rx = fz / rl, rz = -fx / rl; // right = up × f
      const ux = fy * rz, uy = fz * rx - fx * rz, uz = -fy * rx;
      while (next <= run + l && n < AN) {
        const q = (next - run) / l, o = n * 16;
        const s = Math.min(1, next / 1.2, (total - next) / 0.8 + 0.15) * (0.9 + 0.7 * next / (total + 1));
        m[o] = rx * s; m[o + 1] = 0; m[o + 2] = rz * s; m[o + 3] = 0;
        m[o + 4] = ux * s; m[o + 5] = uy * s; m[o + 6] = uz * s; m[o + 7] = 0;
        m[o + 8] = fx * s; m[o + 9] = fy * s; m[o + 10] = fz * s; m[o + 11] = 0;
        m[o + 12] = AP[a] + dx * q; m[o + 13] = AP[a + 1] + dy * q; m[o + 14] = AP[a + 2] + dz * q; m[o + 15] = 1;
        n++; next += gap;
      }
      run += l;
    }
    beads.count = beadsO.count = n;
    beads.instanceMatrix.needsUpdate = true;
  }

  // ================= 绳子（顶点着色器里算下垂） =================
  const ropeGeo = new THREE.BufferGeometry();
  {
    const SEGS = 30, SID = 7, pos = [], idx = [];
    for (let i = 0; i <= SEGS; i++) for (let j = 0; j < SID; j++) pos.push(i / SEGS, j / SID * TAU, 0);
    for (let i = 0; i < SEGS; i++) for (let j = 0; j < SID; j++) {
      const a = i * SID + j, b = i * SID + (j + 1) % SID; idx.push(a, b, a + SID, b, b + SID, a + SID);
    }
    ropeGeo.setIndex(idx); ropeGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  }
  const ropes = [];
  function getRope(id, create) {
    let free = null;
    for (let i = 0; i < ropes.length; i++) { if (ropes[i].id === id) return ropes[i]; if (ropes[i].id === null) free = ropes[i]; }
    if (!create) return null;
    if (!free) {
      if (ropes.length >= 10) return null;
      const u = { uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3() }, uTen: { value: 0 }, uT: { value: 0 } };
      const mesh = new THREE.Mesh(ropeGeo, new THREE.ShaderMaterial({
        uniforms: u, side: THREE.DoubleSide, toneMapped: false,
        vertexShader: `uniform vec3 uA,uB; uniform float uTen,uT; varying vec3 vN; varying vec2 vU;
vec3 at(float t){ vec3 p=mix(uA,uB,t); float L=distance(uA,uB), e=sin(t*3.14159265);
  p.y-=e*(1.-uTen)*(.6+L*.16); float j=smoothstep(.55,1.,uTen)*.09;
  p.x+=sin(t*31.+uT*71.)*j*e; p.y+=cos(t*27.+uT*83.)*j*e; return p; }
void main(){ float t=position.x; vec3 p=at(t), d=normalize(at(min(1.,t+.02))-at(max(0.,t-.02)));
  vec3 r=normalize(cross(d,abs(d.y)>.95?vec3(1,0,0):vec3(0,1,0))), u=cross(r,d);
  float th=mix(.125,.09,uTen); th*=1.+1.3*(smoothstep(.03,.0,t)+smoothstep(.97,1.,t));
  vN=r*cos(position.y)+u*sin(position.y); vU=vec2(t*distance(uA,uB),position.y);
  gl_Position=projectionMatrix*viewMatrix*vec4(p+vN*th,1.); }`,
        fragmentShader: `uniform float uTen,uT; varying vec3 vN; varying vec2 vU;
void main(){ float l=.62+.38*dot(normalize(vN),normalize(vec3(.4,.8,-.4)));
  float tw=smoothstep(.35,.5,abs(fract(vU.x*2.6+vU.y/6.2831853)-.5));
  vec3 c=mix(vec3(.72,.42,.16),vec3(.34,.16,.05),tw);
  float hot=smoothstep(.5,.95,uTen); c=mix(c,mix(vec3(1.,.03,.02),vec3(1.,.30,.10),.5+.5*sin(uT*26.))*mix(1.,.6,tw),hot*.92);
  gl_FragColor=vec4(c*l,1.);${OUT}}`,
      }));
      mesh.frustumCulled = false; root.add(mesh);
      free = { id: null, mesh, u }; ropes.push(free);
    }
    free.id = id; free.mesh.visible = true;
    return free;
  }

  // ================= 目标光柱 =================
  const beamGeo = new THREE.CylinderGeometry(1, 1, 1, 28, 1, true); beamGeo.translate(0, 0.5, 0);
  const gemGeo = new THREE.ConeGeometry(0.62, 0.95, 4); gemGeo.rotateX(Math.PI);
  const gemOut = new THREE.ConeGeometry(0.76, 1.2, 4); gemOut.rotateX(Math.PI); gemOut.translate(0, -0.03, 0);
  const inkMat = new THREE.MeshBasicMaterial({ color: 0x1d1a16, side: THREE.BackSide, toneMapped: false });
  const beacons = [];
  function getBeacon(id, create) {
    let free = null;
    for (let i = 0; i < beacons.length; i++) { if (beacons[i].id === id) return beacons[i]; if (beacons[i].id === null) free = beacons[i]; }
    if (!create) return null;
    if (!free) {
      if (beacons.length >= 12) return null;
      const u = { uC: { value: new THREE.Color() }, uT: { value: 0 }, uA: { value: 0 } };
      const mk = (frag, geo2) => new THREE.Mesh(geo2, new THREE.ShaderMaterial({
        uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
        vertexShader: 'varying vec3 vL; void main(){ vL=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: `uniform vec3 uC; uniform float uT,uA; varying vec3 vL; void main(){ ${frag}${OUT}}`,
      }));
      const beam = mk(`float y=vL.y, a=atan(vL.z,vL.x);
  float zig=abs(fract(a*6./6.2831853)-.5)*.035;
  float s=smoothstep(.0,.02,fract(y*9.-uT*.7+zig*9.)-.62);
  float o=pow(1.-y,1.7)*(.34+.34*s)*uA; gl_FragColor=vec4(mix(uC,vec3(1.),.25+.5*s*(1.-y)),o);`, beamGeo);
      beam.scale.set(0.85, 26, 0.85);
      const foot = mk(`float d=length(vL.xz), aa=fwidth(d); float k=fract(uT*.7);
  float o=smoothstep(.09+aa,.09,abs(d-.78))+smoothstep(.05+aa,.05,abs(d-.78*k))*(1.-k)+smoothstep(.8,.0,d)*.18;
  if(o<.01||d>1.) discard; gl_FragColor=vec4(mix(uC,vec3(1.),.3),min(1.,o)*uA);`, markGeo);
      foot.scale.set(1.7, 1, 1.7); foot.position.y = 0.12;
      const gem = new THREE.Mesh(gemGeo, new THREE.MeshLambertMaterial({ flatShading: true, emissiveIntensity: 0.55 })), go = new THREE.Mesh(gemOut, inkMat);
      gem.add(go);
      const g = new THREE.Group(); g.add(beam, foot, gem); root.add(g);
      beam.renderOrder = foot.renderOrder = 3;
      free = { id: null, g, gem, foot, u, hex: -1, on: 0, a: 0 }; beacons.push(free);
    }
    free.id = id; free.a = 0; free.g.visible = true;
    return free;
  }

  // ================= 矿脉冒泡 =================
  const vents = [];
  function popBlister(o) {
    const x = P[o], y = P[o + 1], z = P[o + 2], r = P[o + SIZE] * 0.5;
    const cr = P[o + CR], cg = P[o + CR + 1], cb = P[o + CR + 2];
    for (let k = 0; k < 5; k++) {
      const a = k / 5 * TAU + rnd(), c = Math.cos(a), s = Math.sin(a);
      const q = spawn(x + c * r, y + r, z + s * r, c * rr(1.4, 2.6), rr(2.4, 4.4), s * rr(1.4, 2.6), rr(0.2, 0.34), rr(0.4, 0.65), k & 1 ? STAR : BALL, 0xffffff);
      P[q + CR] = cr; P[q + CR + 1] = cg; P[q + CR + 2] = cb; P[q + GLOW] = 0.55; P[q + GRAV] = 11;
    }
  }
  function stepVents(dt) {
    const ce = camera.matrixWorld.elements;
    for (let i = 0; i < vents.length; i++) {
      const V = vents[i];
      if (V.id === null) continue;
      V.t -= dt;
      if (V.t > 0) continue;
      const far = Math.abs(V.x - ce[12]) + Math.abs(V.z - ce[14]); // 远处少冒，太远不冒
      V.t = rr(0.12, 0.32) * (1 + smooth(25, 60, far) * 2);
      if (far > 80) continue;
      const a = rnd() * TAU, d = Math.sqrt(rnd()) * 1.0, x = V.x + Math.cos(a) * d, z = V.z + Math.sin(a) * d;
      if (rnd() < 0.62) {
        const o = spawn(x, V.y + 0.02, z, 0, 0.12, 0, rr(0.5, 1.1), rr(0.5, 0.95), BALL, V.hex);
        P[o + CURVE] = C_BLISTER; P[o + GRAV] = 0; P[o + SPIN] = 0; P[o + GLOW] = 0.4;
      } else {
        const o = spawn(x, V.y + 0.1, z, 0, rr(1.2, 2.4), 0, rr(0.26, 0.46), rr(1.0, 1.7), rnd() < 0.5 ? STAR : BALL, V.hex);
        P[o + CURVE] = C_TWINKLE; P[o + GRAV] = -0.4; P[o + GLOW] = 0.7; P[o + MOVE] = M_FLUTTER; P[o + SPIN] = 2.5;
        P[o + AX] = 0; P[o + AX + 1] = 1; P[o + AX + 2] = 0;
      }
    }
  }

  // ================= 镜头震动 =================
  let trauma = 0;
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.25 : 1;
  const wob = (s, f) => Math.sin(time * f + s) * 0.6 + Math.sin(time * f * 1.73 + s * 2.7) * 0.4;

  const fx = {
    update(dt) {
      dt = clamp(num(dt, 0.016), 0, 0.05);
      time += dt;
      trauma = Math.max(0, trauma - dt * (0.9 + trauma * 0.9));
      stepJets(dt); stepVents(dt); stepParticles(dt); stepRings(dt); stepBooms(dt); stepTrails(dt);
      if (arcG.visible) { markUni.uT.value = time; layBeads(); }
      for (let i = 0; i < ropes.length; i++) if (ropes[i].id !== null) ropes[i].u.uT.value = time;
      const ce = camera.matrixWorld.elements;
      for (let i = 0; i < beacons.length; i++) {
        const b = beacons[i];
        if (b.id === null && !b.g.visible) continue;
        b.a = clamp(b.a + (b.id === null ? -dt * 3 : dt * 3), 0, 1);
        if (b.a <= 0 && b.id === null) { b.g.visible = false; continue; }
        const p = b.g.position, dist = Math.hypot(ce[12] - p.x, ce[14] - p.z);
        b.u.uT.value = time; b.u.uA.value = b.a * (0.25 + 0.75 * smooth(3, 10, dist)); // 走近就淡掉，不挡视线
        b.gem.position.y = 3.6 + Math.sin(time * 3.2) * 0.35; b.gem.rotation.y = time * 2;
        b.gem.scale.setScalar(b.a * (1 + clamp((dist - 20) / 45, 0, 1.6))); // 远处放大，看得见
      }
    },

    // 挖土碎块：power 约 0.5~3
    dirt(x, y, z, colorHex, n = 8, power = 1) {
      const hex = toHex(colorHex, 0x9a6a3c); power = clamp(num(power, 1), 0.2, 5); n = Math.min(120, num(n, 8));
      const v = 2.6 + power * 2.4;
      for (let i = 0; i < n; i++) {
        const a = rnd() * TAU, q = rnd();
        const o = spawn(x + rr(-0.35, 0.35), y + rr(0, 0.25), z + rr(-0.35, 0.35), Math.cos(a) * v * q * 0.7, rr(0.45, 1.15) * v, Math.sin(a) * v * q * 0.7,
          rr(0.16, 0.46) * (0.85 + power * 0.15), rr(0.55, 1.05), CUBE, hex);
        tint(o, hex, 0.28); P[o + SX + 1] = rr(0.6, 1.1); P[o + SX + 2] = rr(0.6, 1.1); P[o + BOUNCE] = 0.3;
      }
      const m = Math.min(5, 1 + n * 0.2);
      for (let i = 0; i < m; i++) {
        const a = rnd() * TAU;
        const o = puff(x, y + 0.15, z, Math.cos(a) * 1.8 * power, rr(0.4, 1.4), Math.sin(a) * 1.8 * power, rr(0.6, 1.25), rr(0.4, 0.7), hex, 0.3);
        P[o + CR] = P[o + CR] * 0.5 + 0.36; P[o + CR + 1] = P[o + CR + 1] * 0.5 + 0.3; P[o + CR + 2] = P[o + CR + 2] * 0.5 + 0.22;
      }
    },
    // 贴地扬尘
    dust(x, y, z, n = 6) {
      n = Math.min(60, num(n, 6));
      const v = 1.6 + Math.min(4, n * 0.12);
      for (let i = 0; i < n; i++) {
        const a = (i + rnd()) / n * TAU, q = rr(0.6, 1.2) * v;
        puff(x + Math.cos(a) * 0.4, y + rr(0.1, 0.35), z + Math.sin(a) * 0.4, Math.cos(a) * q, rr(0.3, 1.3), Math.sin(a) * q, rr(0.5, 1.15), rr(0.45, 0.85), rnd() < 0.5 ? 0xf0dcbc : 0xe2c79c, 0.32);
      }
    },
    sparks(x, y, z, n = 14) {
      n = Math.min(80, num(n, 14));
      for (let i = 0; i < n; i++) {
        const a = rnd() * TAU, v = rr(4, 11);
        const o = spawn(x, y, z, Math.cos(a) * v, rr(1, 9), Math.sin(a) * v, rr(0.1, 0.2), rr(0.2, 0.5), CUBE, i % 3 ? 0xffd23c : 0xffffff);
        P[o + MOVE] = M_ALIGN; P[o + SX + 1] = 2.2; P[o + GLOW] = 1.4; P[o + GRAV] = 24; P[o + BOUNCE] = 0.5;
      }
      const o = spawn(x, y, z, 0, 0, 0, 0.9, 0.16, STAR, 0xfff3b0); P[o + CURVE] = C_TWINKLE; P[o + GRAV] = 0; P[o + GLOW] = 1.5;
    },
    splash(x, y, z, n = 24) {
      n = Math.min(200, num(n, 24));
      const v = 3.5 + Math.min(9, n * 0.09), sz = 1 + Math.min(1.4, n * 0.012);
      for (let i = 0; i < n; i++) {
        const a = (i + rnd()) / n * TAU, crown = i % 3 !== 0, q = crown ? rr(0.45, 0.62) : rr(0.05, 0.3);
        const o = drop(x + Math.cos(a) * 0.4 * sz, y + 0.1, z + Math.sin(a) * 0.4 * sz, Math.cos(a) * v * q, v * rr(crown ? 0.55 : 0.8, crown ? 0.85 : 1.35), Math.sin(a) * v * q, rr(0.17, 0.46) * sz, rr(0.6, 1.15));
        P[o + GRAV] = 15;
      }
      const m = Math.min(12, 3 + n * 0.12);
      for (let i = 0; i < m; i++) { const a = rnd() * TAU, q = rr(0.6, 2); puff(x + Math.cos(a) * 0.5 * sz, y + 0.1, z + Math.sin(a) * 0.5 * sz, Math.cos(a) * q * sz, rr(0.4, 2), Math.sin(a) * q * sz, rr(0.5, 1.1) * sz, rr(0.35, 0.65), 0xffffff, 0.5); }
      addRing(x, y + 0.1, z, 0xe8fbff, 1.8 * sz, 0.7, 0);
      if (n > 20) addRing(x, y + 0.08, z, 0xaeeaff, 3.0 * sz, 1.0, 0.14);
    },
    confetti(x, y, z, n = 90) {
      n = Math.min(500, num(n, 90));
      const v = 8 + Math.min(9, n * 0.035);
      for (let i = 0; i < n; i++) {
        const a = rnd() * TAU, q = Math.sqrt(rnd()), kind = rnd();
        const o = spawn(x + rr(-0.4, 0.4), y + rr(0, 0.4), z + rr(-0.4, 0.4), Math.cos(a) * v * q * 0.72, v * rr(0.6, 1.35), Math.sin(a) * v * q * 0.72,
          rr(0.24, 0.46), rr(1.8, 3.6), kind < 0.12 ? STAR : kind < 0.3 ? DISC : CUBE, PARTY[(rnd() * PARTY.length) | 0]);
        P[o + GRAV] = 7.5; P[o + DRAG] = 1.7; P[o + MOVE] = M_FLUTTER; P[o + GLOW] = 0.4; P[o + SPIN] = rr(4, 13) * (rnd() < 0.5 ? -1 : 1); P[o + BOUNCE] = 0.05;
        if (kind >= 0.3) { P[o + SX + 2] = 0.08; P[o + SX + 1] = kind > 0.88 ? 2.6 : rr(0.55, 1); if (kind > 0.88) P[o + SX] = 0.4; } // 少量长彩带
      }
      if (n >= 40) {
        addRing(x, y + 0.2, z, 0xffe27a, 2.2 + n * 0.02, 0.55, 0);
        for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; puff(x + Math.cos(a) * 0.5, y + 0.3, z + Math.sin(a) * 0.5, Math.cos(a) * 5, 2, Math.sin(a) * 5, rr(0.7, 1.2), 0.5, 0xffffff, 0.5); }
      }
    },
    coins(x, y, z, n = 14) {
      n = Math.min(120, num(n, 14));
      const v = 6 + Math.min(5, n * 0.08);
      for (let i = 0; i < n; i++) {
        const a = rnd() * TAU, q = rr(0.1, 0.55);
        const o = spawn(x + rr(-0.3, 0.3), y + 0.2, z + rr(-0.3, 0.3), Math.cos(a) * v * q, v * rr(0.75, 1.3), Math.sin(a) * v * q, rr(0.46, 0.7), rr(0.9, 1.7), DISC, i % 5 ? 0xffc21a : 0xffe680);
        P[o + GLOW] = 0.45; P[o + SX + 2] = 1.5; P[o + SPIN] = rr(9, 18); P[o + BOUNCE] = 0.55;
        const b = rnd() * TAU; P[o + AX] = Math.cos(b); P[o + AX + 1] = 0.15; P[o + AX + 2] = Math.sin(b); // 竖着翻硬币
      }
      for (let i = 0; i < 4 + n * 0.2; i++) {
        const o = spawn(x + rr(-1, 1), y + rr(0.2, 2.2), z + rr(-1, 1), 0, 1, 0, rr(0.2, 0.42), rr(0.3, 0.7), STAR, 0xfff6c8);
        P[o + CURVE] = C_TWINKLE; P[o + GRAV] = 0; P[o + GLOW] = 1.2; P[o + SPIN] = 3;
      }
    },
    // 砸头冒金星：绕圈一样往外蹦
    stars(x, y, z, n = 9) {
      n = Math.min(60, num(n, 9));
      for (let i = 0; i < n; i++) {
        const a = i / n * TAU, v = rr(2.6, 4.2);
        const o = spawn(x + Math.cos(a) * 0.5, y, z + Math.sin(a) * 0.5, Math.cos(a) * v, rr(3, 5.5), Math.sin(a) * v, rr(0.5, 0.82), rr(0.7, 1.15), STAR, i % 3 ? 0xffd21f : 0xffffff);
        P[o + GLOW] = 0.7; P[o + GRAV] = 10; P[o + SPIN] = rr(5, 10); P[o + AX] = 0; P[o + AX + 1] = 1; P[o + AX + 2] = 0.2;
      }
      addRing(x, y, z, 0xffe680, 1.5, 0.35, 0);
    },
    bits(x, y, z, colorHex, n = 16) {
      const hex = toHex(colorHex, 0xffffff); n = Math.min(120, num(n, 16));
      for (let i = 0; i < n; i++) {
        const a = rnd() * TAU, v = rr(2, 6.5);
        const o = spawn(x + rr(-0.3, 0.3), y + rr(-0.2, 0.3), z + rr(-0.3, 0.3), Math.cos(a) * v, rr(2, 8), Math.sin(a) * v, rr(0.22, 0.6), rr(0.7, 1.4), CUBE, hex);
        tint(o, hex, 0.18); P[o + SX] = rr(0.6, 1.3); P[o + SX + 1] = rr(0.5, 1.2); P[o + SX + 2] = rr(0.18, 0.5); P[o + BOUNCE] = 0.4; P[o + GLOW] = 0.2;
      }
      for (let i = 0; i < 4; i++) { const a = rnd() * TAU; puff(x, y, z, Math.cos(a) * 2.5, 1, Math.sin(a) * 2.5, rr(0.6, 1), 0.4, 0xffffff, 0.4); }
    },
    feathers(x, y, z, n = 14) {
      n = Math.min(80, num(n, 14));
      for (let i = 0; i < n; i++) {
        const a = rnd() * TAU, v = rr(1.5, 5);
        const o = spawn(x, y, z, Math.cos(a) * v, rr(1, 5), Math.sin(a) * v, rr(0.42, 0.8), rr(1.6, 3), BALL, i % 4 ? 0xffffff : 0xcfd8df);
        P[o + SX] = 0.34; P[o + SX + 2] = 0.1; P[o + GRAV] = 3.2; P[o + DRAG] = 2.4; P[o + MOVE] = M_FLUTTER; P[o + GLOW] = 0.4; P[o + SPIN] = rr(-3, 3);
      }
    },
    explosion(x, y, z, r = 3.6) {
      r = clamp(num(r, 3.6), 0.5, 14);
      const b = booms[boomAt]; boomAt = (boomAt + 1) % booms.length;
      b.t = 0; b.r = r; b.y = y; b.spin = rnd() * TAU;
      b.fire.position.set(x, y, z); b.burst.position.set(x, y + r * 0.4, z);
      b.fire.visible = b.burst.visible = false;
      addRing(x, y + 0.3, z, 0xffffff, r * 2.6, 0.45, 0);
      addRing(x, y + 0.4, z, 0xffb23c, r * 1.9, 0.6, 0.06);
      const k = Math.sqrt(r / 3.6);
      for (let i = 0; i < 26 * k; i++) { // 滚动的烟团（先橙后灰）
        const a = rnd() * TAU, v = rr(2, 9) * k, hot = i % 3 === 0;
        const o = puff(x + Math.cos(a) * r * 0.3, y + rr(0.1, 0.8) * r * 0.5, z + Math.sin(a) * r * 0.3, Math.cos(a) * v, rr(1, 8) * k, Math.sin(a) * v, r * rr(0.35, 0.75), rr(0.7, 1.5), hot ? 0xffa02e : i % 3 === 1 ? 0x7d716c : 0xb9aca2, hot ? 0.9 : 0.16);
        P[o + GRAV] = -1.6;
      }
      for (let i = 0; i < 42 * k; i++) { // 泥块冲天
        const a = rnd() * TAU, v = rr(1.5, 9) * k;
        const o = spawn(x, y + 0.3, z, Math.cos(a) * v, rr(7, 19) * k, Math.sin(a) * v, rr(0.2, 0.62) * k, rr(1.1, 2.1), CUBE, i % 2 ? 0x8a5a33 : 0x6b4527);
        tint(o, i % 2 ? 0x9a6a3c : 0x6b4527, 0.25); P[o + GRAV] = 22; P[o + BOUNCE] = 0.35;
      }
      for (let i = 0; i < 30 * k; i++) { // 火花
        const a = rnd() * TAU, v = rr(8, 22) * k, e = rr(-0.1, 1.2);
        const o = spawn(x, y + 0.5, z, Math.cos(a) * Math.cos(e) * v, Math.sin(e) * v, Math.sin(a) * Math.cos(e) * v, rr(0.14, 0.3) * k, rr(0.35, 0.9), CUBE, i % 2 ? 0xffd23c : 0xff7a1a);
        P[o + MOVE] = M_ALIGN; P[o + SX + 1] = 1.8; P[o + GLOW] = 1.5; P[o + GRAV] = 16;
      }
      for (let i = 0; i < 7; i++) { // 几颗搞笑的星星
        const a = i / 7 * TAU + rnd(), v = rr(5, 9) * k;
        const o = spawn(x, y + r * 0.5, z, Math.cos(a) * v, rr(8, 13) * k, Math.sin(a) * v, rr(0.5, 0.85) * k, rr(1, 1.6), STAR, 0xffe14a); P[o + GLOW] = 0.9; P[o + GRAV] = 14;
      }
    },
    ring(x, y, z, color, r = 3) { addRing(x, y + 0.08, z, toHex(color, 0xffffff), Math.max(0.2, num(r, 3)), 0.35 + Math.min(0.5, num(r, 3) * 0.05), 0); },
    sneeze(x, y, z) {
      const J = jets[jetAt]; jetAt = (jetAt + 1) % jets.length;
      J.t = 0; J.acc = 0; J.x = x; J.y = y; J.z = z;
      J.g.position.set(x, y, z); J.g.visible = true;
      J.uni.uH.value = 0.1; J.bow.position.set(0, -2, 0);
      addRing(x, y + 0.4, z, 0xffffff, 16, 0.8, 0); addRing(x, y + 0.5, z, 0x8fe6ff, 24, 1.2, 0.15); addRing(x, y + 0.6, z, 0xffffff, 32, 1.6, 0.4);
      for (let i = 0; i < 46; i++) {
        const a = i / 46 * TAU, v = rr(11, 20);
        puff(x + Math.cos(a) * 3, y + 0.5, z + Math.sin(a) * 3, Math.cos(a) * v, rr(1, 5), Math.sin(a) * v, rr(1.6, 3.2), rr(0.7, 1.3), i % 3 ? 0xffffff : 0xc4f2ff, 0.45);
      }
      for (let i = 0; i < 60; i++) { // 鲸鱼的鼻涕……是彩纸！
        const a = rnd() * TAU, v = rr(3, 12);
        const o = spawn(x, y + 2, z, Math.cos(a) * v, rr(22, 44), Math.sin(a) * v, rr(0.35, 0.7), rr(3, 4.6), rnd() < 0.3 ? STAR : CUBE, PARTY[(rnd() * PARTY.length) | 0]);
        P[o + SX + 2] = 0.12; P[o + GRAV] = 9; P[o + DRAG] = 0.75; P[o + MOVE] = M_FLUTTER; P[o + GLOW] = 0.45;
      }
    },
    hearts(x, y, z, n = 8) {
      n = Math.min(60, num(n, 8));
      for (let i = 0; i < n; i++) {
        const a = rnd() * TAU, v = rr(0.6, 2);
        const o = spawn(x + Math.cos(a) * 0.5, y + rr(0, 0.6), z + Math.sin(a) * 0.5, Math.cos(a) * v, rr(1.6, 3.4), Math.sin(a) * v, rr(0.5, 0.95), rr(1, 1.9), HEART, i % 3 ? 0xff4d79 : 0xff9fc0);
        P[o + GRAV] = -0.8; P[o + DRAG] = 1.2; P[o + GLOW] = 0.55; P[o + MOVE] = M_FLUTTER; P[o + SPIN] = rr(-2.2, 2.2);
        P[o + AX] = 0; P[o + AX + 1] = 1; P[o + AX + 2] = 0;
        const ce = camera.matrixWorld.elements; P[o + ANG] = Math.atan2(ce[8], ce[10]) + rr(-0.5, 0.5); // 大致朝镜头
      }
    },
    steam(x, y, z, n = 3) {
      n = Math.min(40, num(n, 3));
      for (let i = 0; i < n; i++) { const o = puff(x + rr(-0.25, 0.25), y, z + rr(-0.25, 0.25), rr(-0.5, 0.5), rr(1.6, 3.4), rr(-0.5, 0.5), rr(0.45, 1.05), rr(0.7, 1.3), rnd() < 0.7 ? 0xffffff : 0xe3eef4, 0.45); P[o + DRAG] = 1; }
    },

    trail(id, x, y, z, color, width = 0.5) {
      if (id == null || x == null) return;
      let T = null, free = null;
      for (let i = 0; i < TN; i++) { if (trails[i].id === id) { T = trails[i]; break; } if (free === null && trails[i].id === null) free = trails[i]; }
      if (T === null) { if (free === null) return; T = free; T.id = id; T.n = 0; }
      const hex = toHex(color, 0xffffff);
      T.r = LIN[(hex >> 16) & 255]; T.g = LIN[(hex >> 8) & 255]; T.b = LIN[hex & 255];
      T.w = num(width, 0.5); T.fed = 0;
      const p = T.pts;
      if (T.n > 0) {
        const l = (T.n - 1) * 4, d = (p[l] - x) ** 2 + (p[l + 1] - y) ** 2 + (p[l + 2] - z) ** 2;
        if (d > 900) T.n = 0;                       // 瞬移：断开重来
        else if (d < 0.0004) { p[l + 3] = 0; return; }
      }
      if (T.n === TP) { p.copyWithin(0, 4, TP * 4); T.n--; }
      const o = T.n++ * 4; p[o] = x; p[o + 1] = y; p[o + 2] = z; p[o + 3] = 0;
    },
    arc(points, landing) {
      const has = !!(points && points.length > 1);
      arcG.visible = has || !!landing;
      if (!arcG.visible) return;
      apN = has ? readPoints(points) : 0;
      beads.visible = beadsO.visible = has;
      markA.visible = markB.visible = !!landing;
      if (landing) {
        const lx = landing.x ?? landing[0] ?? 0, ly = landing.y ?? landing[1] ?? 0, lz = landing.z ?? landing[2] ?? 0;
        const n = landing.normal || landing.n;
        if (n && n.y !== undefined) tv.set(n.x || 0, n.y, n.z || 0).normalize(); else tv.copy(groundNormal(lx, ly, lz));
        tq.setFromUnitVectors(UP, tv);
        markUni.uC.value.setHex(toHex(landing.color, 0xffb800)); beads.material.color.setHex(landing.hit ? 0x9dff6a : 0xffffff);
        const r = num(landing.r, 1.25);
        markA.position.set(lx + tv.x * 0.15, ly + tv.y * 0.15, lz + tv.z * 0.15); markA.quaternion.copy(tq); markA.scale.set(r, 1, r);
        markB.position.copy(markA.position); markB.quaternion.copy(tq); markB.scale.copy(markA.scale);
      }
    },
    rope(id, a, b, tension = 0) {
      if (!a || !b) { const R = getRope(id, false); if (R) { R.id = null; R.mesh.visible = false; } return; }
      const R = getRope(id, true); if (!R) return;
      R.u.uA.value.set(a.x, a.y, a.z); R.u.uB.value.set(b.x, b.y, b.z); R.u.uTen.value = clamp(num(tension, 0), 0, 1);
    },
    beacon(id, x, y, z, color) {
      if (x == null || y == null || z == null) { const b = getBeacon(id, false); if (b) b.id = null; return; }
      const b = getBeacon(id, true); if (!b) return;
      if (b.g.position.x !== x || b.g.position.z !== z || !b.tilt) { b.tilt = true; b.foot.quaternion.setFromUnitVectors(UP, groundNormal(x, num(y, 0), num(z, 0))); }
      b.g.position.set(x, num(y, 0), num(z, 0));
      const hex = toHex(color, 0xffb800);
      if (hex !== b.hex) { b.hex = hex; b.u.uC.value.setHex(hex); b.gem.material.color.setHex(hex); b.gem.material.emissive.setHex(hex); }
    },
    bubbles(id, x, y, z, color) {
      let V = null, free = null;
      for (let i = 0; i < vents.length; i++) { if (vents[i].id === id) V = vents[i]; else if (vents[i].id === null) free = vents[i]; }
      if (x == null || y == null || z == null) { if (V) V.id = null; return; }
      if (!V) { V = free; if (!V) { if (vents.length >= 96) return; V = {}; vents.push(V); } V.id = id; V.t = rnd() * 0.3; }
      V.x = x; V.y = num(y, 0); V.z = num(z, 0); V.hex = toHex(color, 0xffd23c);
    },

    shake(amount = 0.4) { trauma = Math.min(1.2, trauma + Math.max(0, num(amount, 0.4))); },
    applyShake(cam) {
      cam = cam || camera;
      if (trauma <= 0.001) return;
      const s = trauma * trauma * calm;
      cam.position.x += wob(1.3, 41) * s * 0.55; cam.position.y += wob(4.1, 47) * s * 0.5; cam.position.z += wob(7.7, 43) * s * 0.55;
      cam.rotateZ(wob(2.2, 37) * s * 0.045); cam.rotateX(wob(5.6, 39) * s * 0.02);
    },

    // ---- 契约之外的可选项 ----
    setGround(fn) { ground = typeof fn === 'function' ? fn : null; },
    clear() {
      count = 0; trauma = 0; arcG.visible = false; RG.fill(0);
      for (const b of booms) b.t = 9;
      for (const j of jets) j.t = 99;
      for (const t of trails) { t.id = null; t.n = 0; }
      tCol.array.fill(0);
      for (const r of ropes) { r.id = null; r.mesh.visible = false; }
      for (const b of beacons) { b.id = null; b.a = 0; b.g.visible = false; }
      for (const v of vents) v.id = null;
    },
    get count() { return count; },
  };
  return fx;
}
