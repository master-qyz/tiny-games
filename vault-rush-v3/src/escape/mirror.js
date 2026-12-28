// 后视镜：把身后的警车、人群、飘钞渲染进一块贴在镜头上的小屏。
// 用网格的 onBeforeRender 触发离屏渲染（同 three 的 Reflector），场景逻辑不直接碰 renderer。
// 取景会跟着追兵走：远处用窄视角把警车拉近，贴上来时压低、放宽，让车头灯和警灯塞满镜面。
import { boxOf } from '../core/screen.js';
import * as THREE from 'three';
import { clamp, damp, lerp, smooth } from '../core/util.js';

export const MIRROR_LAYER = 1;
const _p = new THREE.Vector3(), _t = new THREE.Vector3();
const FRESH = { ultra: 14, high: 30, mid: 46 }; // 两次刷新的最短间隔（毫秒）：高画质约隔 1 帧，中画质约隔 2 帧；掉帧时每帧都刷

export class Mirror {
  constructor(g, frame) {
    this.g = g; this.frame = frame; this.at = -1e9; this.a = 0; this.k = 0; this.pan = 0;
    this._un = () => { this.rect = null; }; g.engine.onResize.add(this._un);
    for (const l of [g.light.light, g.light.hemi]) l.layers.enable(MIRROR_LAYER);
    this._quality();
  }
  /** 低画质关闭；途中切换画质（含自动降档）也会走到这里 */
  _quality() {
    const q = (this.q = this.g.engine.quality); this.on = q !== 'low'; this.frame.hidden = !this.on; this.rect = null;
    if (this.on && !this.quad) this._build(); else if (this.quad && !this.on) this.quad.visible = false;
  }
  _build() {
    const g = this.g;
    this.rt = new THREE.WebGLRenderTarget(400, 88, { type: THREE.HalfFloatType, samples: 4 });
    this.cam = new THREE.PerspectiveCamera(30, 4.4, 0.3, 150); this.cam.layers.set(MIRROR_LAYER);
    const geo = new THREE.PlaneGeometry(1, 1), uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); // 左右镜像：右后方的车出现在镜子右边
    this.quad = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: this.rt.texture, depthTest: false, depthWrite: false, fog: false, transparent: true, opacity: 0 }));
    this.quad.renderOrder = 999; this.quad.frustumCulled = false; this.quad.visible = false;
    this.quad.onBeforeRender = (r, scene) => this._render(r, scene);
    g.camera.add(this.quad);
  }
  /** 让物体出现在后视镜里。途中新建的模型也必须过一遍这里 */
  static show(o) { o.traverse((m) => m.layers.enable(MIRROR_LAYER)); }

  update(dt) {
    const g = this.g;
    if (this.q !== g.engine.quality) this._quality();
    if (!this.on) return;
    // 开场甩尾时身后是房子墙面，终局面板会占用同一块位置：这两段都收起来
    const want = g.t > g.introT && !g.over && !g.fin.on && g.cam.mode !== 'side';
    if (want !== this.want) { this.want = want; this.frame.classList.toggle('on', want); if (want) this.at = -1e9; }
    this.a = want ? Math.min(1, this.a + dt * 4) : Math.max(0, this.a - dt * 8);
    this.quad.visible = this.a > 0.01; this.quad.material.opacity = this.a;
    if (!this.quad.visible) { this.g.engine.setHole(null); return; }
    if (!this.rect && !this._measure()) { this.quad.visible = false; return; }
    this._pop(clamp(g.storm.wow, 0, 1)); this.g.engine.setHole(this.rect); this._place(); this._aim(dt);
  }
  _measure() {
    this.pk = 0; this.frame.style.scale = ''; if (this.frame.nextElementSibling) this.frame.nextElementSibling.style.translate = '';
    const e = this.g.engine, a = boxOf(this.frame), b = boxOf(e.canvas); if (!a.width) return false;
    const R = (this.rect = { x: a.left - b.left + 3, y: a.top - b.top + 3, w: a.width - 6, h: a.height - 6 }); this.base = { ...R };
    this.cam.aspect = R.w / R.h;
    const pr = Math.min(e.renderer.getPixelRatio(), this.q === 'mid' ? 1.5 : 2), w = Math.min(640, Math.round(R.w * pr)); this.rt.setSize(w, Math.round((w * R.h) / R.w)); this.at = -1e9;
    return true;
  }
  /** 撒钱那几秒镜子鼓大一圈，身后那场闹剧看得更清楚；底下的字条跟着往下让 */
  _pop(k) {
    if (Math.abs(k - this.pk) < 0.004) return; this.pk = k; const B = this.base, R = this.rect, E = this.g.engine, z = 1 + k * clamp(Math.min((E.w - 14) / (B.w + 6) - 1, (E.h - 430) / 1000), 0, 0.36), next = this.frame.nextElementSibling; // 屏幕矮就少鼓，字条不能让到车身上去
    this.frame.style.scale = z > 1.001 ? z.toFixed(4) : ''; if (next) { next.style.translate = z > 1.001 ? `0 ${((B.h + 6) * (z - 1)).toFixed(1)}px` : ''; next.style.setProperty('--pop', `${(((B.w + 6) * (z - 1)) / 2).toFixed(1)}px`); }
    if ((this.combo ??= this.frame.parentElement?.querySelector('.eh-combo') || 0)) this.combo.style.translate = z > 1.001 ? `0 ${((B.h + 6) * (z - 1)).toFixed(1)}px` : ''; // “擦车 +$”挂在字条底下，跟着一起让，不然叠上去
    R.w = B.w * z; R.h = B.h * z; R.x = B.x - (R.w - B.w) / 2; R.y = B.y + 3 * (z - 1);
  }
  /** 像素矩形 → 镜头前 0.4 米处的矩形 */
  _place() {
    const c = this.g.camera, R = this.rect, W = this.g.engine.w, H = this.g.engine.h, z = 0.4, hh = 2 * z * Math.tan((c.fov * Math.PI) / 360), ww = hh * (W / H);
    this.quad.position.set(((R.x + R.w / 2) / W - 0.5) * ww, (0.5 - (R.y + R.h / 2) / H) * hh, -z); this.quad.scale.set((R.w / W) * ww, (R.h / H) * hh, 1);
  }
  _aim(dt) {
    const g = this.g, van = g.van, T = g.track; let gap = 99, dx = 0;
    for (const p of g.police.list) { const d = van.s - g.storm.at_(p); if (p.mode === 'wreck' || p.mode === 'parked' || d < 0.5 || d >= gap) continue; gap = d; dx = p.x - van.x; }
    this.k = damp(this.k, 1 - smooth(clamp((gap - 6) / 11, 0, 1)), 4, dt); const k = this.k;
    this.pan = damp(this.pan, clamp(dx, -4, 4) * k, 5, dt); // 朝最近的那辆略微偏一点，斜后方夹击也看得见
    T.pos(van.s + lerp(-1.2, 0.6, k), van.x, lerp(2.2, 1.75, k) + van.h, _p);
    T.pos(van.s - lerp(22, 9, k), van.x * lerp(0.75, 1, k) + this.pan * 0.55, lerp(0.95, 0.75, k) + van.h * 0.6, _t);
    this.cam.position.copy(_p); this.cam.lookAt(_t);
    this.cam.fov = lerp(26, 38, k); this.cam.updateProjectionMatrix();
  }
  _render(r, scene) {
    const now = performance.now();
    if (this.busy || now - this.at < FRESH[this.q]) return;
    this.busy = true; this.at = now;
    const old = r.getRenderTarget(), sm = r.shadowMap.autoUpdate;
    this.cam.updateMatrixWorld(); r.shadowMap.autoUpdate = false;
    r.setRenderTarget(this.rt); r.state.buffers.depth.setMask(true); r.clear(); r.render(scene, this.cam);
    r.shadowMap.autoUpdate = sm; r.setRenderTarget(old);
    this.busy = false;
  }
  dispose() { this.rt?.dispose(); this.g.engine.onResize.delete(this._un); }
}
