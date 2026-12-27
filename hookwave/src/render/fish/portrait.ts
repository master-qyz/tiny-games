// 图鉴立绘：自带一个小渲染器与摄影棚（主光、轮廓光、柔光箱环境），不碰主画面的状态。结果缓存成 dataURL；
// portrait 当场出图（界面同步用），portraitAsync 排队，每个空闲片段出一张。久不用时把上下文还给系统。
import * as THREE from 'three';
import { lerp } from '../../core/math';
import { hash } from '../../core/rng';
import type { BodyPlan, Species } from '../../core/types';
import type { FishPortrait } from '../api';
import { U } from '../shared';
import { fillLook } from './look';
import { type SpLike, acquire, release } from './model';
import { Motion } from './motion';
import { makeUniforms, skinMaterial } from './skin';
/** bg：true 按鱼的配色铺一张鲜亮渐变底（含光晕与圆点），也可自己给上下两色；不给就是透明底 */
type Opts = { shadow?: boolean; gold?: boolean; bg?: boolean | [string, string] };
/** 机位：偏航（头朝左并略转向镜头）、俯视角、身体弯曲 */
const VIEW: Partial<Record<BodyPlan, [yaw: number, elev: number, turn: number]>> = { ray: [2.5, 0.66, 0], flat: [1.95, 0.95, 0.2], crab: [2.75, 0.62, 0], turtle: [2.2, 0.55, 0.15], whale: [2.12, 0.3, 0.2], octo: [1.9, 0.2, 0.2], squid: [1.95, 0.2, 0.1], jelly: [1.9, 0.02, 0], horse: [1.85, 0.02, 0], eel: [2.0, 0.28, 0.75], ribbon: [2.0, 0.14, 0.45], angler: [2.42, 0.1, 0.15], shark: [2.1, 0.08, 0.35], nautilus: [1.8, 0.04, 0] };
interface Studio { r: THREE.WebGLRenderer; scene: THREE.Scene; /** 两盏轮廓光，颜色随鱼换 */ rim: THREE.DirectionalLight; kick: THREE.DirectionalLight; cam: THREE.PerspectiveCamera; env: THREE.WebGLRenderTarget; out: HTMLCanvasElement; ctx: CanvasRenderingContext2D; /** 留一份材质不销毁：three 会在最后一个使用者离开时删掉着色器程序，否则每张立绘都要重编一遍 */ keep?: THREE.Material }
let st: Studio | null = null, idle = 0; const cache = new Map<string, string>(), queue: { key: string; run: () => void }[] = []; let busy = false;
const KEY = new THREE.Vector3(-0.42, 0.78, 0.62).normalize();
function studio(): Studio {
  if (st && !st.r.getContext().isContextLost()) return st; st = null;
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, stencil: false, powerPreference: 'low-power' }); r.toneMapping = THREE.NoToneMapping; r.setClearColor(0, 0); r.info.autoReset = true;
  const scene = new THREE.Scene(), key = new THREE.DirectionalLight(0xfff1dc, 3.1), rim = new THREE.DirectionalLight(0xffffff, 5.2), kick = new THREE.DirectionalLight(0xffffff, 2.4), fill = new THREE.HemisphereLight(0xe6f2ff, 0x8a86a8, 0.5); key.position.copy(KEY); rim.position.set(0.55, 0.8, -0.85); kick.position.set(-0.8, -0.35, -0.7); scene.add(key, rim, kick, fill);
  // 棚：上亮下暗的弧幕，加两块柔光箱，鳞面与眼珠里才有形状分明的高光
  const box = new THREE.Scene(), dome = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec3 d; void main(){ vec3 c = mix(vec3(0.3,0.31,0.36), vec3(0.72,0.84,0.94), smoothstep(-0.5, 0.9, d.y)); c *= 0.75 + 0.35 * smoothstep(-0.2, 0.9, d.z); gl_FragColor = vec4(c, 1.0); }' })); box.add(dome);
  const panel = (x: number, y: number, z: number, w: number, h: number, c: THREE.ColorRepresentation, k: number) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); p.position.set(x, y, z); p.lookAt(0, 0, 0); box.add(p); }; panel(-4.5, 6, 4.5, 6, 3, 0xfff4e2, 7); panel(6, 3, -4, 2.2, 7, 0xbfe2ff, 5); panel(5, 1, 6, 1.4, 5, 0xffffff, 1.6);
  const pm = new THREE.PMREMGenerator(r), env = pm.fromScene(box, 0.02); pm.dispose(); box.traverse((o) => { const q = o as THREE.Mesh; q.geometry?.dispose(); (q.material as THREE.Material | undefined)?.dispose(); }); scene.environment = env.texture; scene.environmentIntensity = 1.05;
  const out = document.createElement('canvas'); return (st = { r, scene, rim, kick, cam: new THREE.PerspectiveCamera(16, 1, 0.1, 100), env, out, ctx: out.getContext('2d')! });
}
function free(): void { if (!st) return; st.keep?.dispose(); st.env.dispose(); st.r.dispose(); st.r.forceContextLoss(); st = null; }
/** 画的时候借用全局 uniform，画完原样放回 */
function borrow<T>(f: () => T): T {
  const u = U as unknown as Record<string, { value: unknown }>, keep = Object.keys(u).map((k) => { const v = u[k].value as { clone?: () => unknown; isTexture?: boolean } | number | null; return [k, v, v && typeof v === 'object' && !v.isTexture && v.clone ? v.clone() : null] as const; });
  try { return f(); } finally { for (const [k, v, c] of keep) { if (c) (v as { copy(x: unknown): void }).copy(c); u[k].value = v; } }
}
const keyOf = (sp: SpLike, w: number, h: number, o: Opts) => [sp.id, hash(JSON.stringify(sp.look)), w, h, o.shadow ? 's' : o.gold ? 'g' : '', o.bg ? String(o.bg) : ''].join('|');
/** 从鱼的配色里挑最鲜艳的一支当主调；灰鱼用固定的蓝绿 */
function hue(sp: SpLike): number { const c = sp.look.col, all = [sp.look.glow?.col, c.accent, sp.look.pat?.col, c.fin, c.side, c.back]; let best = 0.52, k = 0.08; for (const v of all) if (v) { const m = Math.max(...v, 1e-3), z = ((m - Math.min(...v)) / m) * Math.min(1, m * 3); if (z > k * 1.25) { k = z; best = hueOf(v); } } return best; }
const tmp = new THREE.Color(), hsl = { h: 0, s: 0, l: 0 }, hueOf = (v: readonly number[]) => tmp.setRGB(v[0]!, v[1]!, v[2]!).getHSL(hsl).h;
/** 一组调好的双色底（色相在中间那列）。挑离鱼身三种主色最远的一对——直接取补色会落到褐、橄榄这类脏颜色上 */
const BGS: [string, string, number][] = [['#ff5fb0', '#7a1fe0', 0.86], ['#19c8ff', '#1a3fd6', 0.57], ['#1fe0ac', '#0a64c2', 0.46], ['#ffc21a', '#ff4470', 0.07], ['#9a6bff', '#2a1f9e', 0.71], ['#ff8a47', '#c4188a', 0.98], ['#c6f545', '#0aa884', 0.3]];
function backdrop(x: CanvasRenderingContext2D, W: number, H: number, sp: SpLike, bg: true | [string, string]): void {
  const c = sp.look.col, hs = [c.back, c.side, sp.look.pat?.col ?? c.fin].map((v) => [hueOf(v), hsl.s] as const), far = (h: number) => Math.min(...hs.map(([q, s]) => { const d = Math.abs(q - h); return Math.min(d, 1 - d) + (1 - s) * 0.4; })), rank = BGS.map((b) => [b, far(b[2])] as const).sort((p, q) => q[1] - p[1]), [a, b] = bg === true ? rank[hash(sp.id) % 2]![0] : bg, R = Math.hypot(W, H);
  const g = x.createLinearGradient(0, 0, W * 0.35, H); g.addColorStop(0, a); g.addColorStop(1, b); x.fillStyle = g; x.fillRect(0, 0, W, H);
  const gl = x.createRadialGradient(W * 0.46, H * 0.44, 0, W * 0.46, H * 0.44, R * 0.42); gl.addColorStop(0, 'rgba(255,255,255,.42)'); gl.addColorStop(0.45, 'rgba(255,255,255,.12)'); gl.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gl; x.fillRect(0, 0, W, H);
  const n = 9, d = H / n; x.fillStyle = 'rgba(255,255,255,.16)'; for (let j = 0; j <= n; j++) for (let i = 0; i <= Math.ceil(W / d) + 1; i++) { const px = (i + (j & 1) * 0.5) * d, py = (j + 0.5) * d, k = Math.min(1, Math.max(0, (px / W + py / H - 1.05) * 1.6)); if (k > 0.03) { x.beginPath(); x.arc(px, py, d * 0.3 * k, 0, 7); x.fill(); } } // 半调网点只压右下角
}
function shoot(sp: SpLike & Partial<Pick<Species, 'len'>>, w: number, h: number, o: Opts): string {
  const s = studio(), px = Math.min(2, Math.max(1.5, globalThis.devicePixelRatio || 1)), W = Math.round(Math.min(1400, w * px)), H = Math.round(Math.min(1400, h * px)), ss = W * H < 5e5 ? 2 : 1.4, L = sp.len?.[1] ?? 1, det = W > 520 ? 2 : 1;
  return borrow(() => {
    const m = acquire(sp, L, det, det === 2 ? [1024, 1024] : [640, 640]), u = makeUniforms(m.S.tile[0]); fillLook(u, m, !!o.gold); const mat = skinMaterial(u, { coat: true, studio: true }), mesh = new THREE.Mesh(m.geo, mat), inner = new THREE.Group(), g = new THREE.Group(), mo = new Motion({ ...m.S, len: 1 }, u, inner, m.mouth), plan = m.S.plan, [yaw, el, turn] = m.S.ex.has('hammer') ? [2.5, 0.52, 0.3] : sp.id === 'manowar' ? [2.95, 0.12, 0] : VIEW[plan] ?? [2.08, 0.1, 0.22];
    try {
      mesh.frustumCulled = false; inner.add(mesh); g.add(inner); g.rotation.y = yaw; s.scene.add(g); mo.ph = 1.1; mo.phR = 1.2; mo.phT = 0.9; mo.phL = 0.8;
      for (let i = 0; i < 40; i++) mo.update(1 / 60, { speed: 0.55, turn, jaw: plan === 'angler' ? 0.45 : m.S.ex.has('shipwreck') ? 0.7 : 0 }); g.updateMatrixWorld(true);
      // 取形变后的顶点投影求构图框，迭代三次把透视也算进去；细长须丝只算七成，免得主体太小
      const V = new THREE.Vector3(), pos = m.geo.getAttribute('position'), aA = m.geo.getAttribute('aA'), pts: number[] = []; for (let i = 0; i < pos.count; i += 3) { mo.point(aA.getX(i), [pos.getX(i), pos.getY(i), pos.getZ(i)], V).applyMatrix4(inner.matrixWorld); const ty = aA.getY(i); pts.push(V.x, V.y, V.z, ty > 2.5 && ty < 4.5 && plan !== 'octo' && (plan !== 'squid' || m.S.ex.has('whiskers')) ? 1 : 0); }
      const c = s.cam, up = new THREE.Vector3(0, Math.cos(el), -Math.sin(el)), fw = new THREE.Vector3(0, -Math.sin(el), -Math.cos(el)), O = new THREE.Vector3(), T8 = Math.tan((8 * Math.PI) / 180); let half = 0.7; c.aspect = W / H; c.up.copy(up);
      for (let k = 0; k < 4; k++) {
        const D = half / T8; c.near = Math.max(0.05, D - 1.6); c.far = D + 1.6; c.position.copy(O).addScaledVector(fw, -D); c.lookAt(O); c.updateProjectionMatrix(); c.updateMatrixWorld(); if (k === 3) break; const B = [[9, 9, -9, -9], [9, 9, -9, -9]];
        for (let i = 0; i < pts.length; i += 4) { V.set(pts[i], pts[i + 1], pts[i + 2]).project(c); const q = B[pts[i + 3]]; q[0] = Math.min(q[0], V.x); q[1] = Math.min(q[1], V.y); q[2] = Math.max(q[2], V.x); q[3] = Math.max(q[3], V.y); }
        const [h0, h1] = B, r = h0.map((x, i) => (h1[2] < h1[0] ? x : h0[2] < h0[0] ? h1[i] : i < 2 ? Math.min(x, lerp(x, h1[i], 0.7)) : Math.max(x, lerp(x, h1[i], 0.7)))); O.x += ((r[0] + r[2]) / 2) * half * c.aspect; O.addScaledVector(up, ((r[1] + r[3]) / 2) * half); half *= (Math.max(r[2] - r[0], r[3] - r[1]) / 2) * 1.09;
      }
      s.r.setPixelRatio(1); s.r.setSize(Math.round(W * ss), Math.round(H * ss), false); U.uTime.value = 2.3; U.uRes.value.set(W * ss, H * ss); U.uCam.value.copy(c.position); U.uSunDir.value.copy(KEY); U.uSunCol.value.set(3.2, 2.9, 2.5); U.uSkyAmb.value.set(0.5, 0.56, 0.62); for (const x of Object.values(U) as { value: unknown }[]) if ((x.value as THREE.Texture | null)?.isTexture) x.value = null; U.uShK.value.set(0, 0, 0, 0); U.uCloudShMap.value.set(0, 0, 1, 0); /* 主画面的阴影图、天空图属于另一个上下文，拿来采样会报类型不符、整条鱼不画 */ U.uFogDen.value = 0; U.uBeat.value.set(0.75, 0.5, 0.62, 0.85); U.uMask.value = 0; U.uCausticsAmt.value = 0; U.uCaustics.value = null; U.uUnder.value = 0; U.uWet.value = U.uSnow.value = 0;
      { const hh = hue(sp); s.rim.color.setHSL(hh + 0.42, 0.55, 0.72); s.kick.color.setHSL(hh + 0.08, 0.8, 0.62); } m.bake.ensure(s.r); s.r.clear(); s.r.render(s.scene, c); s.out.width = W; s.out.height = H; const x = s.ctx; x.globalCompositeOperation = 'source-over'; x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.clearRect(0, 0, W, H); if (o.bg && !o.shadow) backdrop(x, W, H, sp, o.bg); x.drawImage(s.r.domElement, 0, 0, W, H);
      if (o.shadow) { x.globalCompositeOperation = 'source-in'; const gr = x.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#22343c'); gr.addColorStop(1, '#0f1b21'); x.fillStyle = gr; x.fillRect(0, 0, W, H); }
      return s.out.toDataURL('image/png');
    } finally { s.scene.remove(g); if (s.keep) mat.dispose(); else s.keep = mat; release(m); clearTimeout(idle); idle = globalThis.setTimeout(free, 45000) as unknown as number; }
  });
}
const put = (k: string, v: string) => { cache.set(k, v); if (cache.size > 360) cache.delete(cache.keys().next().value!); return v; };
export const portrait = (sp: Parameters<FishPortrait>[0], w: number, h: number, o: Opts = {}): string => { const k = keyOf(sp, w, h, o), c = cache.get(k); if (c) { cache.delete(k); cache.set(k, c); return c; } return put(k, shoot(sp, w, h, o)); };
const later = (f: () => void) => { const r = (globalThis as unknown as { requestIdleCallback?: (f: () => void, o: { timeout: number }) => void }).requestIdleCallback; if (r) r(f, { timeout: 120 }); else setTimeout(f, 16); };
function pump(): void { if (busy || !queue.length) return; busy = true; later(() => { busy = false; queue.shift()?.run(); pump(); }); }
/** 排队出图；signal 取消（卡片滚出视野时不必再画） */
export function portraitAsync(sp: SpLike, w: number, h: number, o: Opts & { signal?: AbortSignal } = {}): Promise<string> {
  const key = keyOf(sp, w, h, o), c = cache.get(key); if (c) return Promise.resolve(c);
  return new Promise((ok, no) => { queue.push({ key, run: () => { if (o.signal?.aborted) { no(new DOMException('aborted', 'AbortError')); return; } try { ok(portrait(sp, w, h, o)); } catch (e) { no(e); } } }); pump(); });
}
/** 界面最省事的用法：有缓存立刻显示，没有就排队，画好了淡入；图片已离开页面则跳过不画 */
export function portraitInto(img: HTMLImageElement, sp: SpLike, w: number, h: number, o: Opts = {}): void {
  const key = keyOf(sp, w, h, o), c = cache.get(key); if (c) { img.src = c; return; }
  img.style.opacity = '0'; img.style.transition = 'opacity .25s'; const show = (u: string) => { img.src = u; img.style.opacity = '1'; };
  queue.push({ key, run: () => { if (img.isConnected) try { show(portrait(sp, w, h, o)); } catch { /* 上下文丢了就留白，下次翻到再画 */ } } }); pump();
}
