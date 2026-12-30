import * as T from 'three';
import { beastPortrait } from '../portrait';
import { ATTACH_BEASTS } from '../../../shared/data/attach';

export const V = T.Vector3, TAU = 2 * Math.PI, W = 0xfffef1;
export type Point = T.Vector3;
export const hue: Record<string, number> = { leafox: 0x82ff44, pebblehog: 0xffb334, dewmoth: 0x39caff, voltel: 0xb37aff, cindercub: 0xff6926, magnetoad: 0x31ffbf };
export const sat = (n: number) => Math.min(1, Math.max(0, n));
export const plus = (p: Point, x = 0, y = 0, z = 0) => new V(p.x + x, p.y + y, p.z + z);
export const around = (p: Point, a: number, r: number, y = 0) => plus(p, Math.sin(a) * r, y, Math.cos(a) * r);
const CAP = 16383, stride = 9, spList = Object.keys(ATTACH_BEASTS);
const col = new T.Color(), south = new V(0, 0, 1), east = new V(1, 0, 0), d = new V(), u = new V(), v = new V();

/** 同一张 4×2 图集，前两格是光晕与白点；余下六格复用 HUD 的头像缓存。 */
export class Ink {
  private tex: T.CanvasTexture;
  private disposed = false;
  private buf = new T.InterleavedBuffer(new Float32Array(CAP * 4 * stride), stride).setUsage(T.DynamicDrawUsage);
  private mesh: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>;
  private n = 0;
  distant = false;
  get room() { return CAP - this.n; }
  right = new V(); top = new V(); front = new V();
  constructor(root: T.Group) {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
    const g = cv.getContext('2d')!, grad = g.createRadialGradient(32, 32, 0, 32, 32, 30);
    for (const [i, a] of [1, .72, .36, .14, .04, 0].entries()) grad.addColorStop(i / 5, 'rgba(255,255,255,' + a + ')');
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64); g.fillStyle = 'white'; g.fillRect(64, 0, 64, 64);
    const tex = this.tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.generateMipmaps = false; tex.minFilter = T.LinearFilter;
    // 打下来才排队截头像，可能一路飞到手里仍是空球。
    spList.forEach((sp, i) => {
      void beastPortrait(sp, false, false, true).then(src => {
        if (!src || this.disposed) return;
        const img = new Image(), tile = i + 2;
        img.onload = () => {
          if (this.disposed) return;
          g.drawImage(img, tile % 4 * 64, tile < 4 ? 0 : 64, 64, 64); tex.needsUpdate = true;
        };
        img.src = src;
      });
    });
    const geo = new T.BufferGeometry(), idx = new Uint16Array(CAP * 6);
    for (let j = 0; j < CAP; j++) { const k = j * 4; idx.set([k, k + 1, k + 2, k, k + 2, k + 3], 6 * j); }
    geo.setIndex(new T.BufferAttribute(idx, 1));
    geo.setAttribute('position', new T.InterleavedBufferAttribute(this.buf, 3, 0));
    geo.setAttribute('color', new T.InterleavedBufferAttribute(this.buf, 4, 3));
    geo.setAttribute('uv', new T.InterleavedBufferAttribute(this.buf, 2, 7));
    const mat = new T.MeshBasicMaterial({ map: tex, vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false });
    mat.forceSinglePass = true;
    const m = this.mesh = new T.Mesh(geo, mat); m.name = 'attach-light'; m.frustumCulled = false;
    m.renderOrder = 11; root.add(m); // 贴地预警在 12，敌方预警在 42
  }
  begin(cam: T.Camera) {
    this.n = 0; this.distant = false; this.right.setFromMatrixColumn(cam.matrixWorld, 0); this.top.setFromMatrixColumn(cam.matrixWorld, 1); this.front.setFromMatrixColumn(cam.matrixWorld, 2);
  }
  end() {
    this.mesh.visible = this.n > 0; this.mesh.geometry.setDrawRange(0, this.n * 6);
    this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.n * 4 * stride); this.buf.needsUpdate = true;
  }
  dispose() { this.mesh.material.dispose(); this.tex.dispose(); this.mesh.geometry.dispose(); this.disposed = true; }
  private quad(a: Point, b: Point, x: Point, y: Point, c: number, opacity: number, tile = 1) {
    if (opacity < .006 || this.n >= CAP) return;
    const out = this.buf.array, s = (tile % 4) * 64, t = tile < 4 ? 128 : 64;
    let i = this.n++ * 4 * stride; col.setHex(c);
    for (let j = 0; j < 4; j++) {
      const p = j < 2 ? a : b, q = j < 2 ? x : y, k = j === 1 || j === 2 ? 1 : -1;
      out[i++] = p.x + k * q.x; out[i++] = p.y + k * q.y; out[i++] = p.z + k * q.z;
      out[i++] = col.r; out[i++] = col.g; out[i++] = col.b; out[i++] = opacity;
      out[i++] = (s + (k > 0 ? 63 : 1)) / 256; out[i++] = (t - (j < 2 ? 63 : 1)) / 128;
    }
  }
  sprite(p: Point, size: number, c: number, opacity = 1, tile = 0, tall = size) {
    if (opacity <= 0) return;
    d.copy(this.right).multiplyScalar(size / 2);
    this.quad(u.copy(p).addScaledVector(this.top, -tall / 2), v.copy(p).addScaledVector(this.top, tall / 2), d, d, c, opacity, tile);
  }
  pool(p: Point, r: number, c: number, opacity: number) {
    this.quad(plus(p, 0, 0, -r), plus(p, 0, 0, r), d.set(r, 0, 0), d, c, opacity, 0);
  }
  line(a: Point, b: Point, width: number, c: number, opacity = 1, end = width) {
    d.subVectors(a, b).cross(this.front).normalize();
    this.quad(a, b, u.copy(d).multiplyScalar(width * .5), v.copy(d).multiplyScalar(end * .5), c, opacity);
  }
  ray(a: Point, b: Point, w: number, c: number, k = 1, tip = w) {
    if (this.distant) { this.line(a, b, w * 1.32, c, k, tip * 1.32); return; }
    this.line(a, b, w * 2.4, c, k * .22, tip * 2.4); this.line(a, b, w, c, k, tip); this.line(a, b, w * .38, W, k, tip * .38);
  }
  ring(p: Point, r: number, width: number, c: number, opacity = 1, face = false, start = 0, arc = TAU) {
    const n = Math.max(6, Math.ceil(arc * (this.distant ? 2 : r > 1 ? 6 : 4))), x = face ? this.right : east, y = face ? this.top : south;
    let last = p.clone();
    for (let i = 0; i <= n; i++) {
      const a = start + arc * i / n, q = p.clone().addScaledVector(x, Math.cos(a) * r).addScaledVector(y, Math.sin(a) * r);
      if (i) this.line(last, q, width, c, opacity);
      last = q;
    }
  }
  star(p: Point, r: number, c: number, opacity = 1) {
    this.sprite(p, r * 3.6, c, opacity * .85); if (this.distant) return;
    for (const k of [-1, 1]) {
      this.line(p, p.clone().addScaledVector(this.top, k * r), r * .34, W, opacity, 0);
      this.line(p, p.clone().addScaledVector(this.right, k * r * .75), r * .34, W, opacity, 0);
    }
  }
  bolt(p: Point, q: Point, c: number, t: number, k = 1, width = .028) {
    const len = p.distanceTo(q), n = Math.min(19, Math.ceil(len * 4) + 3), h = Math.min(.22, len * .115);
    let last = p;
    for (let i = 1; i <= n; i++) {
      const a = i * 37 + Math.floor(t * 11) * 61, b = p.clone().lerp(q, i / n);
      if (i !== n) b.addScaledVector(this.top, Math.cos(a * 5) * h).addScaledVector(this.right, Math.sin(a * 3) * h);
      this.ray(last, b, width, c, k); last = b;
    }
  }
  orb(p: Point, sp: string, r: number, time: number) {
    const c = hue[sp], tile = spList.indexOf(sp) + 2;
    this.sprite(p, r * 5.8, c, .58); this.sprite(p, r * 3.1, c, 1);
    this.ring(p, r, r * .16, c, .83, true); this.ring(p, r, r * .06, W, .9, true);
    this.ring(p, r * .84, .012, W, .85, true, 1.78, .7);
    this.sprite(p, r * 1.86, 0xffffff, 1, tile);
    const a = time * 2; this.star(p.clone().addScaledVector(this.right, r * Math.cos(a)).addScaledVector(this.top, r * Math.sin(a)), r * .34, c);
  }
}
