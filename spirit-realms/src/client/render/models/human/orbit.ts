import * as THREE from 'three';
import type { AnimState, OrbitView } from '../../../contract';
import type { GearModel } from '../gear';
import { beamColor, beamMat, beamMesh, BEAM_GOLD } from '../../glow';
import { atlas, charms, type Charm } from '../gear/orbit-ink';
import { BEATS, beatOf, FLY, riseY } from './rise';

const V = THREE.Vector3, { smoothstep: smooth, clamp, lerp } = THREE.MathUtils;
type Vec = THREE.Vector3;
type Mode = OrbitView['mode'];
export function orbitLimit(mode: Mode, nearest: number[], id: number, distance: number): Mode {
  return distance > 30 ? 'off' : mode === 'all' && !nearest.includes(id) ? 'relic' : mode;
}
export function nearestThree(players: Iterable<{ id: number; d: number }>) {
  const a = [];
  for (const p of players) if (p.d <= 30) a.push(p);
  return a.sort((x, y) => x.d - y.d || x.id - y.id).slice(0, 3).map(x => x.id);
}
export function orbitMode(s: AnimState): Mode {
  return !s.orbit || s.downed || s.anim === 'swim' || s.anim === 'dead' || s.anim === 'sleep' ? 'off' : s.orbit.mode;
}

// 人物面朝 +z，背后看时 +x 在屏幕左侧。收敛也留在原来那一侧。
const HOME = [[.86, 1.44, -.04], [-1.08, 1.91, -.04], [-1.01, .94, -.04]];
const REST = [[.82, 1.91, -.44], [-1.33, 1.89, -.43], [-.78, 1.66, -.38]];
class Flight {
  p = new V(); color = new THREE.Color();
  cold = false; flash = 0; t = 0; size = 1; light = 1;
  constructor(readonly i: number) {}
  advance(dt: number, cd: boolean, quiet: number, lift: number) {
    this.flash = this.cold && !cd ? 1 : Math.max(0, this.flash - dt * 3.8); this.cold = cd;
    this.size = (cd ? .68 : 1 + .23 * this.flash) * (1 - .4 * quiet);
    this.light = (cd ? .38 : 1 + this.flash) * (1 - .6 * quiet);
    const i = this.i, a = HOME[i], b = REST[i], t = this.t += dt * (cd ? .32 : 1);
    this.p.set(lerp(a[0], b[0], quiet), lift + lerp(a[1], b[1], quiet) + .021 * Math.sin(t * .93 + i * 2), lerp(a[2], b[2], quiet));
  }
}

const vertexShader = `
attribute vec3 aOffset; attribute vec4 aLight; varying vec2 vUv; varying vec4 vLight; varying vec2 vAim;
uniform vec3 uAim, uHead;
void main(){
  vec4 p = modelViewMatrix * vec4(position, 1.);
  p.xyz += aOffset * length(modelMatrix[0].xyz);
  vLight = aLight; vLight.a *= smoothstep(.72, 1.45, -p.z);
  vUv = uv; vAim = p.xy * uAim.z / max(.1, -p.z) - uAim.xy;
  gl_Position = projectionMatrix * p;
}`;
const material = (tex: THREE.Texture, beam: boolean, aim: { value: Vec }, face: { value: Vec }) => new THREE.ShaderMaterial({
  uniforms: { uTex: { value: tex }, uAim: aim, uHead: face }, vertexShader, transparent: true, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false,
  fragmentShader: `
uniform sampler2D uTex; uniform vec3 uAim, uHead; varying vec2 vUv, vAim; varying vec4 vLight;
void main(){
  vec3 ink = texture2D(uTex, vUv).rgb;
  float k = vLight.a * (uAim.z > 0. ? smoothstep(.068, .11, length(vAim)) * smoothstep(uHead.z, uHead.z * 1.23, distance(uHead.xy, vAim)) : 1.);
  float small = smoothstep(.005, .024, length(fwidth(vUv)));
  vec2 d = .68 * fwidth(vUv);
  float edge = max(max(texture2D(uTex, vUv + vec2(d.x, 0.)).g, texture2D(uTex, vUv - vec2(d.x, 0.)).g),
                   max(texture2D(uTex, vUv + vec2(0., d.y)).g, texture2D(uTex, vUv - vec2(0., d.y)).g));
  ink.g = max(ink.g, edge * small * .72);
  float rim = min(1., mix(1.15, 2.85, small) * ink.g), gold = min(1., mix(1.15, 2.4, small) * ink.b);
  float a = max(mix(.55, 1.1, small) * ink.r, max(rim, gold));
  if(a * k < .008) discard;
  ${beam ? `float b = k * (.175 * ink.r + .64 * ink.g + ink.b);
  gl_FragColor = vec4(mix(vLight.rgb, ${BEAM_GOLD}, gold) * b, gold * b);` : `
  vec3 c = mix(vLight.rgb * mix(.64, .31, small), vec3(1.36), .76 * rim);
  c = mix(c, vec3(1.42, .79, .18), gold);
  gl_FragColor = vec4(c * min(1.6, .5 + .62 * k), min(1., a * k));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`}
}`,
});

// 光膜分四瓣，各带一条弧线。主画面和外发光共用顶点、索引和图集。
const MAX = 3 * (32 + 4 + 4 + 4 * 9), D = 12;
const target = new V(), start = new V(), pt = new V(), eye = new V(), head = new V(), view = new THREE.Matrix4();
export class Orbit {
  readonly flights = charms.map((_, i) => new Flight(i));
  readonly root = new THREE.Group();
  private data = new THREE.InterleavedBuffer(new Float32Array(MAX * 4 * D), D).setUsage(THREE.DynamicDrawUsage);
  private geo = new THREE.BufferGeometry();
  private aim = { value: new V() }; private face = { value: new V() };
  private tex: THREE.Texture;
  private quiet = 0; private n = 0; private light = 1; private col = new THREE.Color();
  constructor(gear: (sl: Charm) => GearModel | undefined) {
    const geo = this.geo, idx = [];
    for (let i = 0; i < MAX * 4; i += 4) idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
    geo.setIndex(idx);
    for (const [k, size, offset] of [['position', 3, 0], ['aOffset', 3, 3], ['uv', 2, 6], ['aLight', 4, 8]] as const) geo.setAttribute(k, new THREE.InterleavedBufferAttribute(this.data, size, offset));
    const tex = this.tex = atlas(gear), m = new THREE.Mesh(geo, material(tex, false, this.aim, this.face));
    m.frustumCulled = false; m.renderOrder = 2.4; this.root.name = 'orbit'; this.root.add(m, beamMesh(m, beamMat(material(tex, true, this.aim, this.face))));
    for (const q of this.flights) {
      const g = gear(charms[q.i]), color = g?.shell?.u.uBeam.value ?? g?.pieces[0]?.inst.soul?.uBeam.value;
      q.color.copy(color ?? beamColor('#ffbf55'));
    }
  }
  private vertex(p: Vec, x: number, y: number, z: number, u: number, v: number, k: number) {
    const b = this.data.array, c = this.col; let n = this.n;
    b[n++] = p.x; b[n++] = p.y; b[n++] = p.z; b[n++] = x; b[n++] = y; b[n++] = z;
    b[n++] = u; b[n++] = v; b[n++] = c.r; b[n++] = c.g; b[n++] = c.b; b[n++] = k * this.light; this.n = n;
  }
  private halo(q: Flight, r: number, k: number) {
    const a = .08 * Math.sin(q.t * .64 + q.i) + (q.i === 2 ? .57 : .1), c = Math.cos(a), s = Math.sin(a);
    const point = (j: number, w: number, dy = 0, gold = false) => {
      const t = j * Math.PI / 16 + q.t * .19, x = Math.cos(t) * (r + w) - Math.sin(t) * dy, y = Math.sin(t) * (r + w) * .69 + Math.cos(t) * dy;
      this.vertex(q.p, x * c - y * s, x * s + y * c, Math.sin(t) * r * .6, gold ? .875 : .625, .625, k * (gold ? 1 : .42 + .44 * Math.cos(j * .59)));
    };
    for (let j = 0; j < 32; j++) {
      point(j, -.002); point(j, .002); point(j + 1, .002); point(j + 1, -.002);
      if (!(j % 8)) {
        const h = .068 * r; point(j, -h, 0, true); point(j, 0, h * 1.4, true); point(j, h, 0, true); point(j, 0, -h * 1.4, true);
      }
    }
  }
  private draw(q: Flight, k: number, returning: boolean) {
    const r = .121 * q.size, i = q.i, tilt = .055 * Math.sin(q.t * .78 + i);
    if (k < .45) this.halo(q, r * 1.29, 1 - k / .45);
    for (let j = 0; j < 4; j++) {
      const sx = (j & 1) * 2 - 1, sy = j < 2 ? 1 : -1, t = clamp((k - j * .056) * 1.21, 0, 1);
      if (t >= 1) continue;
      const curve = Math.sin(t * Math.PI), split = curve * smooth(t, 0, .77), dx = sx * split * .076, dy = sy * split * .084, a = tilt + sx * split * .48;
      const at = (v: number) => pt.lerpVectors(q.p, target, v).addScaledVector(start, Math.sin(v * Math.PI));
      start.set(0, returning ? 0 : .036 + sy * .032, 0);
      if (t > 0) {
        const trail = (l: number, side: number) => {
          const f = l / 9, u = returning ? lerp(t, 1, f) : t * (1 - f), b = Math.sin(u * Math.PI) * smooth(u, 0, .77);
          this.vertex(at(u), sx * b * .076 + side * (i === 1 ? .009 - .007 * f : 0), sy * b * .084 + side * (.009 - .007 * f), 0, j === 1 ? .875 : .625, .625, (1 - f) * curve);
        };
        for (let l = 0; l < 9; l++) { trail(l, -1); trail(l, 1); trail(l + 1, 1); trail(l + 1, -1); }
      }
      const corner = (u: number, v: number) => {
        const x = sx * u * r * (1 - .42 * t), y = sy * v * r * (1 - .18 * t), c = Math.cos(a), s = Math.sin(a);
        this.vertex(pt, dx + x * c - y * s, dy + x * s + y * c, -.18 * Math.abs(x), (i % 2 + .5 + .5 * sx * u) * .5, ((i >> 1) + .5 - .5 * sy * v) * .5, 1 - smooth(t, .68, 1));
      };
      at(t); corner(0, 0); corner(1, 0); corner(1, 1); corner(0, 1);
    }
  }
  update(dt: number, s: AnimState, face: Vec, gear: (sl: Charm) => GearModel | undefined, levels: Record<Charm, { k: number; up: boolean }>, anchor: (s: Charm, v: Vec) => Vec, rise: number | null, fade: number) {
    const mode = orbitMode(s), o = s.orbit, cam = o?.camera;
    this.n = 0;
    this.quiet += (+(!!o?.quiet || !!s.ride || s.anim === 'work' || !!s.cast?.tool) - this.quiet) * (1 - Math.exp(-dt * 15));
    const focal = cam?.projectionMatrix.elements[5] ?? 0, aim = this.aim.value.set(0, 0, focal);
    if (o?.cursor) { aim.x = (2 * o.cursor[0] - innerWidth) / innerHeight; aim.y = 1 - 2 * o.cursor[1] / innerHeight; }
    // 发光用的是裁剪过的投影矩阵，避让坐标须以主镜头的半屏高为单位。
    if (cam) {
      this.root.parent!.updateWorldMatrix(true, false);
      view.multiplyMatrices(cam.matrixWorldInverse, this.root.parent!.matrixWorld);
      head.copy(face).applyMatrix4(view);
      const f = focal / Math.max(.1, -head.z);
      this.face.value.set(head.x * f - aim.x, head.y * f - aim.y, .18 * f);
    }
    const far = cam ? smooth(-head.z, 2.8, 4.6) : 0;
    // 镜头水平右轴在人物局部的投影。直接抵消本帧转向，跨 ±π 也无需追角度。
    const m = view.elements, len = o?.local && cam ? Math.hypot(m[0], m[8]) : 0;
    const x = len ? -m[0] / len : 1, z = len ? -m[8] / len : 0;
    for (const q of this.flights) {
      const sl = charms[q.i], g = gear(sl); if (!g) continue;
      q.advance(dt, (o?.cd?.[sl]?.[0] ?? 0) > 0, this.quiet, rise === null ? 0 : riseY(rise));
      const p = q.p, side = Math.sign(p.x);
      p.set(x * p.x - z * p.z, p.y, z * p.x + x * p.z);
      if (mode === 'off' || mode === 'relic' && sl !== 'relic') continue;
      let k = levels[sl].k;
      if (rise !== null && rise < BEATS[3] + FLY) {
        const beat = sl === 'armor' ? 1 : sl === 'relic' ? 3 : beatOf(g.wing ? ({ back: 1.4, head: 1.7, hips: .95, board: 0, feet: 0 })[g.wing.style] : 0);
        k = smooth(rise, BEATS[0] - .09, BEATS[beat] + FLY * .62);
      }
      if (k >= 1) continue;
      this.light = fade * lerp(q.light, 1.42, Math.sin(Math.PI * k)); this.col.copy(q.color);
      if (cam) {
        eye.copy(q.p).applyMatrix4(view);
        const depth = -eye.z;
        // 图案占图格约八成，按人物深度补偿透视差。
        q.size *= lerp(1, 1.94 * clamp(depth / Math.max(.1, -head.z), .76, 1.24), far);
        const f = eye.z / Math.min(-.1, head.z);
        this.light *= smooth(Math.hypot(eye.x - head.x * f, eye.y - head.y * f), .16 + .12 * f, .27 + .16 * f);
      }
      if (this.light < .01) continue;
      const returning = !levels[sl].up && rise === null;
      if (k > 0) {
        const to = sl === 'relic' && rise !== null ? 'armor' : sl;
        anchor(to, target);
        if (returning) {
          // 只沿本件所在侧直返，尾迹也不穿过背心。
          const shift = side * .38 - (x * target.x + z * target.z);
          target.x += x * shift; target.z += z * shift;
        } else if (to === 'armor') target.z -= .15;
      }
      this.draw(q, k, returning);
    }
    this.root.visible = !!this.n; this.geo.setDrawRange(0, this.n / D * 1.5);
    if (this.n) { this.data.clearUpdateRanges(); this.data.addUpdateRange(0, this.n); this.data.needsUpdate = true; }
  }
  dispose() { this.root.removeFromParent(); this.geo.dispose(); this.tex.dispose(); for (const m of this.root.children) ((m as THREE.Mesh).material as THREE.Material).dispose(); }
}
