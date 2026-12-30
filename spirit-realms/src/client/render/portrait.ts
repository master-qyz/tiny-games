/**
 * 灵兽头像 / 幻化装备缩略图 -> dataURL。
 * 共用一个 256px 离屏 WebGL 工作台(按需创建，空闲 20 秒自动释放)，任务排队逐个执行，结果按键缓存。
 */
import * as THREE from 'three';
import type { ActiveSlot, Element } from '../../shared/types';
import { getSpecies } from '../../shared/data';
import { ELEMENT_INFO } from '../../shared/data/elements';
import { createBeast, preloadBeasts } from './models/beast';
import type { Template } from './models/beast/build';
import type { Animator } from './models/beast/anim';
import { gearShot, type Hand } from './models/gear/shot';

const OUT = 128, SS = 384, CUT = 256;
interface Bench { r: THREE.WebGLRenderer; scene: THREE.Scene; cam: THREE.PerspectiveCamera; rim: THREE.DirectionalLight; cv: HTMLCanvasElement; g: CanvasRenderingContext2D }
let bench: Bench | null = null, idle = 0, tail: Promise<unknown> = Promise.resolve(); const cache = new Map<string, Promise<string>>();
const open = (): Bench => {
  if (bench) return bench; const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' }); r.setSize(SS, SS, false); r.setClearColor(0, 0); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.12; r.debug.checkShaderErrors = import.meta.env.DEV;
  const scene = new THREE.Scene(), key = new THREE.DirectionalLight('#fff1d8', 2.9), rim = new THREE.DirectionalLight('#ffffff', 2.6); key.position.set(3, 4.5, 5); rim.position.set(-3.5, 3, -4); scene.add(new THREE.HemisphereLight('#e2f0ff', '#8a7f78', 2.0), key, rim);
  const cv = document.createElement('canvas'); cv.width = cv.height = OUT; const g = cv.getContext('2d')!; g.imageSmoothingQuality = 'high'; return bench = { r, scene, cam: new THREE.PerspectiveCamera(20, 1, .01, 400), rim, cv, g };
};
const close = () => { if (!bench) return; bench.r.dispose(); bench.r.forceContextLoss(); bench = null; };
/** 元素色底：柔光渐变 + 同心灵纹 + 压角 */
const backdrop = (g: CanvasRenderingContext2D, el: Element, deep = 0) => {
  const e = ELEMENT_INFO[el], q = g.createRadialGradient(OUT * .5, OUT * .4, OUT * .04, OUT * .5, OUT * .5, OUT * .78); q.addColorStop(0, e.soft); q.addColorStop(.5, e.color); q.addColorStop(1, e.dark); g.globalAlpha = 1; g.fillStyle = q; g.fillRect(0, 0, OUT, OUT);
  g.strokeStyle = '#fff'; g.lineWidth = 1; for (const [R, a] of [[.34, .3], [.44, .2], [.56, .12]]) { g.globalAlpha = a; g.beginPath(); g.arc(OUT * .5, OUT * .44, OUT * R, 0, 7); g.stroke(); } g.globalAlpha = .16; g.fillStyle = '#fff'; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832; g.beginPath(); g.moveTo(OUT * .5 + Math.cos(a) * OUT * .46, OUT * .44 + Math.sin(a) * OUT * .46); g.arc(OUT * .5, OUT * .44, OUT * .8, a - .06, a + .06); g.fill(); } g.globalAlpha = 1;
  if (deep) { const d = g.createRadialGradient(OUT * .5, OUT * .44, OUT * .1, OUT * .5, OUT * .5, OUT * .76); d.addColorStop(0, '#d5d6e2'); d.addColorStop(1, e.dark); g.globalCompositeOperation = 'multiply'; g.globalAlpha = deep; g.fillStyle = d; g.fillRect(0, 0, OUT, OUT); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
};
/** 剪影：暗色元素底上只留轮廓，供图鉴未见者使用 */
const shadow = (g: CanvasRenderingContext2D, el: Element, src: HTMLCanvasElement) => {
  const e = ELEMENT_INFO[el], q = g.createRadialGradient(OUT * .5, OUT * .42, OUT * .05, OUT * .5, OUT * .5, OUT * .74); g.save(); g.clearRect(0, 0, OUT, OUT); g.shadowColor = e.color; g.shadowBlur = 5; g.drawImage(src, 0, 0, OUT, OUT); g.shadowColor = 'transparent'; g.globalCompositeOperation = 'source-atop'; g.fillStyle = '#081416'; g.fillRect(0, 0, OUT, OUT);
  g.globalCompositeOperation = 'destination-over'; q.addColorStop(0, e.color); q.addColorStop(.55, e.dark); q.addColorStop(1, '#0d2022'); g.globalAlpha = .62; g.fillStyle = q; g.fillRect(0, 0, OUT, OUT); g.globalAlpha = 1; g.fillStyle = '#10272a'; g.fillRect(0, 0, OUT, OUT); g.restore();
};
/** 物体画完就释放，着色器会跟着被删，下一张又得重编（占去出图的大半时间）；多记一次引用，留到工作台关闭 */
const kept = new WeakSet<object>(), keep = (r: THREE.WebGLRenderer) => { for (const p of (r.info.programs ?? []) as unknown as { usedTimes: number }[]) if (!kept.has(p)) { kept.add(p); p.usedTimes++; } };
/** 渲染一件物体到 128px 头像：aim 负责摆放相机，deep 压暗底色(衬浅色器物)。物体由调用方释放 */
/** 贴纸要整只露全：先拉远照一张量出轮廓，再把投影平移缩放到刚好放下，翅膀和尾巴都不被画布切掉 */
const PEEK = 128, fitM = new THREE.Matrix4(); let peek: CanvasRenderingContext2D | null = null;
const fitted = (b: Bench, floor?: number) => {
  const far = 4, P = b.cam.projectionMatrix; P.premultiply(fitM.makeScale(1 / far, 1 / far, 1)); b.r.render(b.scene, b.cam);
  peek ??= Object.assign(document.createElement('canvas'), { width: PEEK, height: PEEK }).getContext('2d', { willReadFrequently: true })!; peek.clearRect(0, 0, PEEK, PEEK); peek.drawImage(b.r.domElement, 0, 0, PEEK, PEEK);
  const px = peek.getImageData(0, 0, PEEK, PEEK).data; let x0 = PEEK, x1 = -1, y0 = PEEK, y1 = -1;
  const low = floor === undefined ? PEEK : Math.round((1 - floor / far) / 2 * PEEK);
  for (let y = 0; y < low; y++) for (let x = 0; x < PEEK; x++) if (px[(y * PEEK + x) * 4 + 3] > 12) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 < 0) { P.premultiply(fitM.makeScale(far, far, 1)); return 1; }
  const cx = (x0 + x1 + 1) / PEEK - 1, cy = 1 - (y0 + y1 + 1) / PEEK, k = 1 / (Math.max(x1 - x0, y1 - y0) / PEEK + 2.4 / PEEK);
  P.premultiply(fitM.makeTranslation(-cx, -cy, 0)).premultiply(fitM.makeScale(k, k, 1));
  return floor === undefined ? 1 : Math.min(1, (1 - (1 - low / PEEK * 2 - cy) * k) / 2);   // 裁线落在成图的哪一行(0..1)
};
export const snapshot = (obj: THREE.Object3D, el: Element, aim: (cam: THREE.PerspectiveCamera) => void, shade?: boolean, deep = 0, cutout: boolean | 'face' = false, floor?: number): string => {
  const b = open(); b.rim.color.set(ELEMENT_INFO[el].soft); b.scene.add(obj); try { aim(b.cam); b.cam.updateProjectionMatrix(); b.cam.updateMatrixWorld(); const end = cutout === true ? fitted(b, floor) : 1; b.r.render(b.scene, b.cam); keep(b.r);
    // 贴纸只留透明通道里的主体，尺寸也大一档，放大到详情栏仍清楚。
    if (cutout) {
      const cv = document.createElement('canvas'), g = cv.getContext('2d')!; cv.width = cv.height = cutout === 'face' ? 64 : CUT; g.scale(cv.width / CUT, cv.height / CUT); g.imageSmoothingQuality = 'high';
      if (cutout === 'face') { g.beginPath(); g.arc(CUT / 2, CUT / 2, CUT * .48, 0, Math.PI * 2); g.clip(); }
      g.drawImage(b.r.domElement, 0, 0, CUT, CUT); if (end < 1) g.clearRect(0, end * CUT, CUT, CUT);
      if (shade) { g.globalCompositeOperation = 'source-in'; g.fillStyle = '#17153b'; g.fillRect(0, 0, CUT, CUT); }
      return cv.toDataURL();
    }
    if (shade) { shadow(b.g, el, b.r.domElement); return b.cv.toDataURL('image/png'); } backdrop(b.g, el, deep); b.g.save(); b.g.shadowColor = 'rgba(10,8,24,.5)'; b.g.shadowBlur = 7; b.g.shadowOffsetY = 2; b.g.drawImage(b.r.domElement, 0, 0, OUT, OUT); b.g.restore(); return b.cv.toDataURL('image/png'); } finally { b.scene.remove(obj); }
};
/** 先让着色器异步编译好再出图，避免首批图标卡住主线程 */
export const warmShot = async (obj: THREE.Object3D): Promise<void> => { const b = open(); if (!b.r.extensions.has('KHR_parallel_shader_compile')) return; b.scene.add(obj); const p = b.r.compileAsync(b.scene, b.cam); b.scene.remove(obj); await p; };
/** 让出主线程，等到空闲再继续 */
const rest = () => new Promise<void>(ok => { const w = window as Window & { requestIdleCallback?: (f: () => void, o: { timeout: number }) => number }; w.requestIdleCallback ? w.requestIdleCallback(() => ok(), { timeout: 120 }) : setTimeout(ok, 16); });
/** 排队执行出图任务：同键只做一次，任务之间让出主线程；失败返回空串且不缓存 */
export const queueShot = (key: string, job: () => string | Promise<string>): Promise<string> => {
  const hit = cache.get(key); if (hit) return hit;
  const p = tail.then(rest).then(() => { clearTimeout(idle); idle = window.setTimeout(close, 20000); return job(); }).catch(e => { cache.delete(key); console.warn('头像生成失败', key, e); return ''; }); tail = p; cache.set(key, p); return p;
};

const c = new THREE.Vector3(), d = new THREE.Vector3(), bx = new THREE.Box3(), v = new THREE.Vector3();
export const beastPortrait = async (sp: string, shiny?: boolean, shade?: boolean, face = false): Promise<string> => {
  const def = getSpecies(sp); if (!def) return ''; return queueShot(`${face ? 'face' : 'b'}:${sp}:${shade ? 'd' : shiny ? 1 : 0}`, async () => {
    while (preloadBeasts([sp], 8).length) await rest(); await rest();   // 捏模型与摆姿势出图分两次做，免得连成一长段
    const m = createBeast(sp, { shiny }) as ReturnType<typeof createBeast> & { T: Template; an: Animator }, T = m.T, o = T.st.pic ?? {}, S = { anim: 'idle' as const, speed: 0, t: 0 };
    try {
      m.root.rotation.y = 0; m.root.updateMatrixWorld(true); m.an.seed(o.ph ?? 1.35); for (let i = 0; i < 14; i++) { m.update(.05, S); m.an.seed(o.ph ?? 1.35); } m.root.traverse(x => { if ((x as THREE.Points).isPoints) x.visible = false; }); m.root.updateMatrixWorld(true); await warmShot(m.root);
      // 取景：以头为主，体型越圆越趋近全身
      const F = T.face, H = m.height, R0 = bx.copy(T.box).getSize(v).length() * .5, k = Math.min(1, F.r * 2.5 / R0), half = Math.min(R0 * .8, Math.max(F.r * 2.15, H * .3)) / (o.k ?? 1) * (shade ? 1.45 : 1); bx.getCenter(c); c.y = Math.max(c.y, H * .5); d.fromArray(F.c); c.lerp(d, 1 - k * k * .55); c.y += F.r * (o.dy ?? -.12); const yaw = o.yaw ?? .62, pitch = o.pitch ?? .13;
      if (face) return snapshot(m.root, def.element, cam => {
        const r = F.r, D = r * 1.49 / Math.tan(cam.fov * Math.PI / 360);
        d.y += r * .14; cam.near = .15 * D; cam.far = D * 4;
        cam.position.copy(d).addScaledVector(v.set(.24, .08, 1).normalize(), D); cam.lookAt(d);
      }, false, 0, 'face');
      return snapshot(m.root, def.element, cam => { const D = half / Math.tan(cam.fov * Math.PI / 360); cam.near = D * .2; cam.far = D * 4; v.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)); cam.position.copy(c).addScaledVector(v, D); cam.lookAt(c); if (o.dx) cam.translateX(-o.dx * F.r); }, shade, 0, true);
    } finally { m.dispose(); }
  });
};

/** 图的键：兵位连手里那把一起算，换了兵器就是另一张 */
export const gearKey = (sp: string, slot: ActiveSlot, shiny?: boolean, hand?: Hand) => `g:${sp}:${slot}:${shiny ? 1 : 0}${slot === 'weapon' && hand ? `:${hand.type}:${hand.tier}:${hand.bare ? 1 : 0}` : ''}`;
/** 幻化装备缩略图：与灵兽头像同一工作台、同一套元素色底。兵位给了 hand 就画自己那把实物与展开的光刃 */
export const gearPortrait = async (sp: string, slot: ActiveSlot, shiny?: boolean, hand?: Hand): Promise<string> => {
  const def = getSpecies(sp); if (!def) return ''; return queueShot(gearKey(sp, slot, shiny, hand), async () => { const s = gearShot(slot, sp, !!shiny, hand); try { await warmShot(s.obj); return snapshot(s.obj, def.element, s.aim, false, 0, true, s.floor); } finally { s.dispose(); } });
};
