// 照相：世界停住，镜头随便飞。拖动转头，两指或滚轮拉近，WASD 平移。
import * as THREE from 'three';
import { clamp } from '../core/math';
import type { Game } from './game';
const CSS = `.nd-photo{position:absolute;inset:0;pointer-events:none;z-index:40;font-family:"ND Kai","Kaiti SC",STKaiti,KaiTi,serif;color:#f3ead6}.nd-photo .bar{position:absolute;left:50%;bottom:calc(18px + env(safe-area-inset-bottom));transform:translateX(-50%);display:flex;gap:10px;align-items:center;pointer-events:auto;background:rgba(9,20,27,.55);padding:8px 14px;border-radius:999px}.nd-photo button{font:inherit;font-size:16px;color:inherit;background:none;border:1px solid rgba(243,234,214,.35);border-radius:999px;padding:7px 16px;min-height:44px}.nd-photo button:hover{background:rgba(243,234,214,.14)}.nd-photo input{width:130px;accent-color:#f2b838}.nd-photo label{display:flex;gap:6px;align-items:center;font-size:15px}.nd-photo.shoot .bar{display:none}.nd-photo .mk{position:absolute;right:26px;bottom:20px;font-family:"ND Brush","ND Kai",serif;font-size:30px;opacity:0;text-shadow:0 2px 8px rgba(0,0,0,.6)}.nd-photo .pic{position:absolute;inset:0;display:grid;place-items:center;align-content:center;gap:12px;pointer-events:auto;background:rgba(6,14,20,.82)}.nd-photo .pic img{max-width:88%;max-height:76vh;border:6px solid #f3ead6;-webkit-touch-callout:default;-webkit-user-select:auto;user-select:auto}.nd-photo .pic p{margin:0;font-size:16px}`;
interface Saver { save(o: { filename: string; data: Blob }): Promise<unknown> }
export class Photo {
  private el: HTMLElement | null = null; private pos = new THREE.Vector3(); private yaw = 0; private pitch = 0; private fov = 50; private pts = new Map<number, { x: number; y: number }>(); private pinch = 0; private off: (() => void)[] = []; private look = new THREE.Vector3();
  private saver: Saver | null = null;
  constructor(private g: Game) { const host = (globalThis as { claude?: { use?(n: string): Promise<unknown> } }).claude; if (typeof host?.use === 'function') host.use('downloads').then((d) => { this.saver = d as Saver | null; }, () => { /* 没有就走别的路 */ }); }
  get on() { return !!this.el; }
  open() {
    if (this.el) return; const g = this.g, cam = g.st.engine.camera; this.pos.copy(cam.position); const d = cam.getWorldDirection(new THREE.Vector3()); this.yaw = Math.atan2(-d.x, -d.z); this.pitch = Math.asin(clamp(d.y, -1, 1)); this.fov = cam.fov;
    if (!document.getElementById('nd-photo-css')) { const s = document.createElement('style'); s.id = 'nd-photo-css'; s.textContent = CSS; document.head.append(s); }
    const el = document.createElement('div'); el.className = 'nd-photo'; el.innerHTML = '<div class="mk">北冥有鱼</div><div class="bar"><label>远近<input type="range" min="14" max="90" step="1" class="fv"></label><label>高低<input type="range" min="-3" max="60" step="0.1" class="hi"></label><button class="shot">拍下</button><button class="bye">收起</button></div>'; this.g.ui.root.append(el); this.el = el;
    const fv = el.querySelector<HTMLInputElement>('.fv')!, hi = el.querySelector<HTMLInputElement>('.hi')!; fv.value = String(104 - this.fov); hi.value = String(this.pos.y); fv.oninput = () => { this.fov = 104 - +fv.value; }; hi.oninput = () => { this.pos.y = +hi.value; }; el.querySelector<HTMLElement>('.shot')!.onclick = () => this.shoot(); el.querySelector<HTMLElement>('.bye')!.onclick = () => g.act('photo');
    const c = g.canvas, dn = (e: PointerEvent) => { this.pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.pinch = 0; }, mv = (e: PointerEvent) => { const p = this.pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; if (this.pts.size === 1) { const k = 0.0042 * (this.fov / 60); this.yaw += dx * k; this.pitch = clamp(this.pitch + dy * k, -1.4, 1.4); } else { const [a, b] = [...this.pts.values()], l = Math.hypot(a!.x - b!.x, a!.y - b!.y); if (this.pinch) this.fov = clamp(this.fov * (this.pinch / l), 14, 90); this.pinch = l; } }, up = (e: PointerEvent) => { this.pts.delete(e.pointerId); this.pinch = 0; };
    c.addEventListener('pointerdown', dn); addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up); this.off = [() => c.removeEventListener('pointerdown', dn), () => removeEventListener('pointermove', mv), () => removeEventListener('pointerup', up), () => removeEventListener('pointercancel', up)];
  }
  /** 交到玩家手里：Claude 页面走它的保存确认；独立网页直接下载；都不行就把照片摊开，长按另存 */
  private async deliver(b: Blob) {
    const g = this.g, name = `北冥有鱼-${Date.now()}.png`, saver = this.saver; if (saver) { try { await saver.save({ filename: name, data: b }); g.ui.toast('拍下了', 'good'); return; } catch (e) { const code = (e as { code?: string }).code; if (code === 'declined') return; if (code === 'rate_limited') { g.ui.toast('上一张还没存完', 'info'); return; } } }
    const url = URL.createObjectURL(b); let framed = true; try { framed = window.top !== window.self; } catch { /* 跨源读不到，就是在框里 */ }
    if (!framed) { const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 4000); g.ui.toast('拍下了', 'good'); return; }
    if (!this.el) { URL.revokeObjectURL(url); return; } const d = document.createElement('div'); d.className = 'pic'; const im = new Image(); im.src = url; im.alt = '刚拍下的照片'; const p = document.createElement('p'); p.textContent = '长按或右键图片可以另存。点空白处收起'; d.append(im, p); d.onclick = (e) => { if (e.target === im) return; d.remove(); URL.revokeObjectURL(url); }; this.el.append(d);
  }
  close() { this.el?.remove(); this.el = null; for (const f of this.off) f(); this.off = []; this.pts.clear(); this.g.cam.grab(); }
  frame(dt: number) {
    const i = this.g.input, v = 9 * dt * (i.held('ShiftLeft', 'ShiftRight') ? 4 : 1), f = +i.held('KeyW', 'ArrowUp') - +i.held('KeyS', 'ArrowDown'), r = +i.held('KeyD', 'ArrowRight') - +i.held('KeyA', 'ArrowLeft'), u = +i.held('KeyE') - +i.held('KeyQ'), cp = Math.cos(this.pitch), dx = -Math.sin(this.yaw) * cp, dz = -Math.cos(this.yaw) * cp, dy = Math.sin(this.pitch);
    this.pos.x += (dx * f + Math.cos(this.yaw) * r) * v; this.pos.z += (dz * f - Math.sin(this.yaw) * r) * v; this.pos.y = clamp(this.pos.y + (dy * f + u) * v, -20, 220); if (i.wheel) this.fov = clamp(this.fov * (1 + i.wheel * 0.07), 14, 90);
    const b = this.g.sail.s, d = Math.hypot(this.pos.x - b.x, this.pos.z - b.z); if (d > 160) { this.pos.x = b.x + ((this.pos.x - b.x) / d) * 160; this.pos.z = b.z + ((this.pos.z - b.z) / d) * 160; } const g = this.g.st.land.heightAt(this.pos.x, this.pos.z) + 0.6; if (this.pos.y < g) this.pos.y = g;
    this.look.set(this.pos.x + dx * 10, this.pos.y + dy * 10, this.pos.z + dz * 10); this.g.cam.put(this.pos, this.look, this.fov);
  }
  private shoot() {
    const g = this.g; g.audio.play('ui.stamp'); g.afterFrame(() => { try { const c = document.createElement('canvas'), s = g.canvas; c.width = s.width; c.height = s.height; const x = c.getContext('2d')!; x.drawImage(s, 0, 0); const k = c.height / 24; x.font = `${k}px "ND Brush","ND Kai",serif`; x.textAlign = 'right'; x.fillStyle = 'rgba(243,234,214,.9)'; x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = k * 0.3; x.fillText('北冥有鱼', c.width - k, c.height - k * 0.8); c.toBlob((b) => { if (b) void this.deliver(b); }, 'image/png'); } catch { g.ui.toast('这里存不了图，用系统截屏吧', 'info'); } });
  }
}
