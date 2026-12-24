// 后视镜：把身后的警车、人群、飘钞渲染进一块贴在镜头上的小屏。
// 用网格的 onBeforeRender 触发离屏渲染（同 three 的 Reflector），场景逻辑不直接碰 renderer。
import * as THREE from 'three';

export const MIRROR_LAYER = 1;
const _p = new THREE.Vector3(), _t = new THREE.Vector3();

export class Mirror {
  constructor(g, frame) {
    this.g = g; this.frame = frame;
    const q = g.engine.quality;
    this.on = q !== 'low'; this.skip = q === 'high' ? 2 : 3; this.n = 0;
    frame.hidden = !this.on;
    if (!this.on) return;
    this.rt = new THREE.WebGLRenderTarget(q === 'high' ? 512 : 320, q === 'high' ? 112 : 70, { type: THREE.HalfFloatType, samples: q === 'high' ? 4 : 0 });
    this.cam = new THREE.PerspectiveCamera(30, 4.4, 0.5, 150); this.cam.layers.set(MIRROR_LAYER);
    const geo = new THREE.PlaneGeometry(1, 1), uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); // 左右镜像
    this.quad = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: this.rt.texture, depthTest: false, depthWrite: false, fog: false, transparent: true }));
    this.quad.renderOrder = 999; this.quad.frustumCulled = false;
    this.quad.onBeforeRender = (r, scene) => this._render(r, scene);
    g.camera.add(this.quad);
    this._un = () => { this.rect = null; }; g.engine.onResize.add(this._un);
    for (const l of [g.light.light, g.light.hemi]) l.layers.enable(MIRROR_LAYER);
  }
  /** 让物体出现在后视镜里 */
  static show(o) { o.traverse((m) => m.layers.enable(MIRROR_LAYER)); }
  update() {
    if (!this.on) return;
    const g = this.g, van = g.van, c = g.camera, vis = !this.frame.hidden && !g.over && g.cam.mode !== 'side';
    this.quad.visible = vis; if (!vis) return;
    if (!this.rect) { const a = this.frame.getBoundingClientRect(), b = g.engine.canvas.getBoundingClientRect(); if (!a.width) return; this.rect = { x: a.left - b.left + 3, y: a.top - b.top + 3, w: a.width - 6, h: a.height - 6 }; this.cam.aspect = this.rect.w / this.rect.h; this.cam.updateProjectionMatrix(); }
    // 像素矩形 → 镜头前 0.4 米处的矩形
    const R = this.rect, W = g.engine.w, H = g.engine.h, z = 0.4, hh = 2 * z * Math.tan((c.fov * Math.PI) / 360), ww = hh * (W / H);
    this.quad.position.set(((R.x + R.w / 2) / W - 0.5) * ww, (0.5 - (R.y + R.h / 2) / H) * hh, -z); this.quad.scale.set((R.w / W) * ww, (R.h / H) * hh, 1);
    g.track.pos(van.s - 1.5, van.x, 2.5 + van.h, _p); g.track.pos(van.s - 22, van.x * 0.75, 0.9 + van.h * 0.6, _t);
    this.cam.position.copy(_p); this.cam.lookAt(_t);
  }
  _render(r, scene) {
    if (this.busy || this.n++ % this.skip) return;
    this.busy = true;
    const old = r.getRenderTarget(), sm = r.shadowMap.autoUpdate;
    this.cam.updateMatrixWorld(); r.shadowMap.autoUpdate = false;
    r.setRenderTarget(this.rt); r.state.buffers.depth.setMask(true); r.clear(); r.render(scene, this.cam);
    r.shadowMap.autoUpdate = sm; r.setRenderTarget(old);
    this.busy = false;
  }
  dispose() { this.rt?.dispose(); this.g.engine.onResize.delete(this._un); }
}
