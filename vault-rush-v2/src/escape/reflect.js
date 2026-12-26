// 湿路面的镜面倒影：只画"值得映出来"的那一层（天空、楼、灯、车），路面起伏大的地方自动淡出，不出错位的影子。
import * as THREE from 'three';
import { Reflection } from '../core/reflect.js';

export const REFLECT_LAYER = 2;
/** 让物体出现在倒影里 */
export const mirrored = (o) => { o.traverse((m) => m.layers.enable(REFLECT_LAYER)); return o; };

const FAR = 70, _f = new THREE.Frustum(), _m = new THREE.Matrix4();

export class RoadReflection extends Reflection {
  constructor(g) { super(g.engine, { y: 0, far: FAR, layer: REFLECT_LAYER }); this.g = g; this.k = 0; for (const l of [g.light.light, g.light.hemi]) l.layers.enable(REFLECT_LAYER); }
  /** 每帧由场景调用：镜面高度取车前路面，起伏越大越淡；隧道里关掉 */
  aim() {
    const { track: T, van } = this.g, a = T.elev(van.s - 6), b = T.elev(van.s + 12), c = T.elev(van.s + 34); this.y = a * 0.25 + b * 0.5 + c * 0.25;
    const bend = Math.abs(a - 2 * b + c) * 0.5 + Math.abs(c - a) * 0.45; this.k = Math.max(0, 1 - bend * 0.9) * (this.g.inTunnel ? 0 : 1);
  }
  /**
   * 倒影里的实例另筛一遍：斜裁剪后的投影矩阵没有像样的远平面，直接拿它剔除会把几百米外的楼也画进来。
   * 这里用没倾斜的投影配上 70 米的远平面。接在场景通用剔除之后
   */
  cullWith(scene, camera, pools) {
    const base = scene.onBeforeRender;
    scene.onBeforeRender = (r, s, cam) => {
      if (cam !== this.cam) return base(r, s, cam);
      _f.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, cam.matrixWorldInverse)); _f.planes[4].constant += FAR - camera.far;
      for (const p of pools) p.cull.select('reflect', p.n, _f.planes);
    };
  }
  render(scene, camera) { if (this.k < 0.05) { this.u.uRefOn.value = 0; return; } super.render(scene, camera); this.u.uRefOn.value *= this.k; }
}
