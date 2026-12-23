/**
 * 灵兽头像 / 幻化装备缩略图 -> dataURL。
 * 共用一个 256px 离屏 WebGL 工作台(按需创建，空闲 20 秒自动释放)，任务排队逐个执行，结果按键缓存。
 */
import * as THREE from 'three';
import type { ActiveSlot, Element } from '../../shared/types';
import { getSpecies } from '../../shared/data';
import { ELEMENT_INFO } from '../../shared/data/elements';
import { createBeast } from './models/beast';
import type { Template } from './models/beast/build';
import type { Animator } from './models/beast/anim';

const OUT = 128, SS = 256;
interface Bench { r: THREE.WebGLRenderer; scene: THREE.Scene; cam: THREE.PerspectiveCamera; rim: THREE.DirectionalLight; cv: HTMLCanvasElement; g: CanvasRenderingContext2D }
let bench: Bench | null = null, idle = 0, tail: Promise<unknown> = Promise.resolve(); const cache = new Map<string, Promise<string>>();
const open = (): Bench => {
  if (bench) return bench; const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' }); r.setSize(SS, SS, false); r.setClearColor(0, 0); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.12;
  const scene = new THREE.Scene(), key = new THREE.DirectionalLight('#fff1d8', 2.9), rim = new THREE.DirectionalLight('#ffffff', 2.6); key.position.set(3, 4.5, 5); rim.position.set(-3.5, 3, -4); scene.add(new THREE.HemisphereLight('#e2f0ff', '#8a7f78', 2.0), key, rim);
  const cv = document.createElement('canvas'); cv.width = cv.height = OUT; const g = cv.getContext('2d')!; g.imageSmoothingQuality = 'high'; return bench = { r, scene, cam: new THREE.PerspectiveCamera(20, 1, .01, 400), rim, cv, g };
};
const close = () => { if (!bench) return; bench.r.dispose(); bench.r.forceContextLoss(); bench = null; };
/** 元素色底：柔光渐变 + 同心灵纹 + 压角 */
const backdrop = (g: CanvasRenderingContext2D, el: Element) => {
  const e = ELEMENT_INFO[el], q = g.createRadialGradient(OUT * .5, OUT * .4, OUT * .04, OUT * .5, OUT * .5, OUT * .78); q.addColorStop(0, e.soft); q.addColorStop(.5, e.color); q.addColorStop(1, e.dark); g.globalAlpha = 1; g.fillStyle = q; g.fillRect(0, 0, OUT, OUT);
  g.strokeStyle = '#fff'; g.lineWidth = 1; for (const [R, a] of [[.34, .3], [.44, .2], [.56, .12]]) { g.globalAlpha = a; g.beginPath(); g.arc(OUT * .5, OUT * .44, OUT * R, 0, 7); g.stroke(); } g.globalAlpha = .16; g.fillStyle = '#fff'; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832; g.beginPath(); g.moveTo(OUT * .5 + Math.cos(a) * OUT * .46, OUT * .44 + Math.sin(a) * OUT * .46); g.arc(OUT * .5, OUT * .44, OUT * .8, a - .06, a + .06); g.fill(); } g.globalAlpha = 1;
};
/** 渲染一件物体到 128px 头像：aim 负责摆放相机。物体由调用方释放 */
export const snapshot = (obj: THREE.Object3D, el: Element, aim: (cam: THREE.PerspectiveCamera) => void): string => {
  const b = open(); b.rim.color.set(ELEMENT_INFO[el].soft); b.scene.add(obj); try { aim(b.cam); b.cam.updateProjectionMatrix(); b.cam.updateMatrixWorld(); b.r.render(b.scene, b.cam); backdrop(b.g, el); b.g.save(); b.g.shadowColor = 'rgba(10,8,24,.5)'; b.g.shadowBlur = 7; b.g.shadowOffsetY = 2; b.g.drawImage(b.r.domElement, 0, 0, OUT, OUT); b.g.restore(); return b.cv.toDataURL('image/png'); } finally { b.scene.remove(obj); }
};
/** 排队执行出图任务：同键只做一次，任务之间让出主线程；失败返回空串且不缓存 */
export const queueShot = (key: string, job: () => string): Promise<string> => {
  const hit = cache.get(key); if (hit) return hit; const rest = () => new Promise<void>(ok => { const w = window as Window & { requestIdleCallback?: (f: () => void, o: { timeout: number }) => number }; w.requestIdleCallback ? w.requestIdleCallback(() => ok(), { timeout: 120 }) : setTimeout(ok, 16); });
  const p = tail.then(rest).then(() => { clearTimeout(idle); idle = window.setTimeout(close, 20000); return job(); }).catch(e => { cache.delete(key); console.warn('头像生成失败', key, e); return ''; }); tail = p; cache.set(key, p); return p;
};

const c = new THREE.Vector3(), d = new THREE.Vector3(), bx = new THREE.Box3(), v = new THREE.Vector3();
export const beastPortrait = async (sp: string, shiny?: boolean): Promise<string> => {
  const def = getSpecies(sp); if (!def) return ''; return queueShot(`b:${sp}:${shiny ? 1 : 0}`, () => {
    const m = createBeast(sp, { shiny }) as ReturnType<typeof createBeast> & { T: Template; an: Animator }, T = m.T, o = T.st.pic ?? {}, S = { anim: 'idle' as const, speed: 0, t: 0 };
    try {
      m.root.rotation.y = 0; m.root.updateMatrixWorld(true); m.an.seed(o.ph ?? 1.35); for (let i = 0; i < 14; i++) { m.update(.05, S); m.an.seed(o.ph ?? 1.35); } m.root.traverse(x => { if ((x as THREE.Points).isPoints) x.visible = false; }); m.root.updateMatrixWorld(true);
      // 取景：以头为主，体型越圆越趋近全身
      const F = T.face, H = m.height, R0 = bx.copy(T.box).getSize(v).length() * .5, k = Math.min(1, F.r * 2.5 / R0), half = Math.min(R0 * .8, Math.max(F.r * 2.15, H * .3)) / (o.k ?? 1); bx.getCenter(c); c.y = Math.max(c.y, H * .5); d.fromArray(F.c); c.lerp(d, 1 - k * k * .55); c.y += F.r * (o.dy ?? -.12); const yaw = o.yaw ?? .62, pitch = o.pitch ?? .13;
      return snapshot(m.root, def.element, cam => { const D = half / Math.tan(cam.fov * Math.PI / 360); cam.near = D * .2; cam.far = D * 4; v.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)); cam.position.copy(c).addScaledVector(v, D); cam.lookAt(c); if (o.dx) cam.translateX(-o.dx * F.r); });
    } finally { m.dispose(); }
  });
};

/** 幻化装备缩略图(由幻化外观模块实现；可直接复用上面的 snapshot / queueShot) */
export const gearPortrait = async (_sp: string, _slot: ActiveSlot, _shiny?: boolean): Promise<string> => '';
