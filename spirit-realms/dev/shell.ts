/**
 * 专属灵甲陈列页：/dev/shell.html?sp=leafox&st=morph&hand=sword&av=f3&bg=dark。按钮切换 平时／放护身／放遁／变身、动作、兵器、底色；拖动转镜头，滚轮远近。
 * 走的是正式人物与正式显隐(createHuman + hold/setMorph)，这里看到的就是游戏里的样子。shot() 供截图脚本用：一格一套，拼成一张图。
 */
import * as THREE from 'three';
import { avatarOf, defaultAvatar, presets } from '../src/shared/avatar';
import type { WeaponType } from '../src/shared/types';
import { T } from '../src/client/render/models/gear/mat';
import { soulFx } from '../src/client/render/models/gear/ghost';
import { Glow } from '../src/client/render/glow';
import { env } from '../src/client/render/models/props/core';
import { createHuman, type HumanExt } from '../src/client/render/models/human';
import { avatarUse, loadAvatar } from '../src/client/render/models/human/avatar-load';
import { dress, garbOf } from '../src/client/render/models/human/garb';
import { EXPOSURE } from '../src/client/render/world/shading';
import { RISE } from '../src/shared/constants';

export type St = 'quiet' | 'armor' | 'step' | 'morph';
/** 一格：yaw 度(0=正面 180=背面)，warm=到了这个状态又过了几秒，spin=边跑边转(弧度/秒)，low=手机画法，frame=只画原画里那块的取景(x0,y0,x1,y1 米) */
export interface Kit { sp?: string; av?: string; st?: St; hand?: WeaponType; tier?: number; wear?: boolean; anim?: string; speed?: number; air?: boolean; cast?: string; castAt?: number; combo?: number; dur?: number; yaw?: number; pitch?: number; dist?: number; fov?: number; at?: [number, number, number]; bg?: string; warm?: number; pre?: number; spin?: number; low?: boolean; off?: number; label?: string; t0?: number; /** 只看某几位(armor wing grand weapon)的灵甲，别的藏起来 */ only?: string }
const BG: Record<string, [string, string]> = { dark: ['#03181a', '#06302a'], grass: ['#a9d3e6', '#86ad58'], snow: ['#cfe3f2', '#e8f0f6'], night: ['#101a33', '#20304a'] };
function booth(bg: string) {
  env.night.value = bg === 'night' ? 1 : bg === 'dark' ? .8 : 0;   // 灵甲的柔光夜里更浓
  const [b, f] = BG[bg] ?? [bg, bg], s = new THREE.Scene(), sun = new THREE.DirectionalLight(0xffffff, 3.4), sky = new THREE.HemisphereLight(0xffffff, 0xffffff, 1.22), dk = bg === 'night' ? .3 : bg === 'dark' ? .8 : 1; s.background = new THREE.Color(b); s.add(sun, sun.target, sky); sun.position.set(.48, .71, .51).multiplyScalar(12); sun.color.setRGB(1, .831, .527); sky.color.setRGB(.388, .554, .922); sky.groundColor.setRGB(.223, .469, .504); sun.intensity *= dk; sky.intensity *= dk;
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -.0008; sun.shadow.normalBias = .02; Object.assign(sun.shadow.camera, { left: -2.4, right: 2.4, top: 2.4, bottom: -2.4, near: 1, far: 30 }); sun.shadow.camera.updateProjectionMatrix();
  const fl = new THREE.Mesh(new THREE.CircleGeometry(bg === 'dark' ? 1.4 : 14, 48), new THREE.MeshLambertMaterial({ color: f })); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; s.add(fl); return { s, sun };
}
const look = (id?: string) => ({ hue: 0, hair: 1, skin: 0, robe: 0, av: presets.find(p => p.id === id)?.av ?? defaultAvatar });
/** 一位穿戴好的人；state 切换平时/护身/遁/变身，step 推进一帧(自己算位置，跑动、转身都是真的速度) */
export class Man {
  h!: HumanExt; s: any = { anim: 'idle', speed: 0, t: 0 }; rot = 0; pos = new THREE.Vector3(); k!: Kit;
  static async make(k: Kit) {
    const m = new Man(), l = look(k.av ?? 'f3'), t = k.tier ?? 2, wear = { hand: k.hand ? `arm_${k.hand}_${t}` : undefined, ...(k.wear ? { head: 'hat_' + t, body: 'coat_' + t, feet: 'boot_' + t, wrist: 'cuff_' + t } : {}) }, A = avatarOf(l); avatarUse.on = true; await loadAvatar(A); if (k.wear) await loadAvatar(dress(A, garbOf(wear)));
    m.k = k; m.h = createHuman(l as any) as HumanExt; const sp = k.sp ?? 'leafox'; m.h.setGear({ weapon: sp, armor: sp, wing: sp, wear } as any); m.h.settle(); return m;
  }
  state(st: St) { this.h.setMorph(st === 'morph' ? this.k.sp ?? 'leafox' : null); this.h.hold('armor', st === 'armor'); this.h.hold('wing', st === 'step'); }
  step(dt: number, spin = 0) {
    const s = this.s; s.t += dt; if (s.rise && (s.rise = { ...s.rise, t: s.rise.t + dt }).t > RISE.end) s.rise = undefined; if (s.cast) { s.cast = { ...s.cast, t: s.cast.t + dt }; if (s.cast.t > s.cast.dur) s.cast = undefined; }
    this.rot += spin * dt; this.pos.x += Math.sin(this.rot) * s.speed * dt; this.pos.z += Math.cos(this.rot) * s.speed * dt; const r = this.h.root; r.position.copy(this.pos); r.rotation.y = this.rot; r.updateMatrixWorld(true); this.h.update(dt, s);
  }
  /** 做一遍变身那套动作；at=从时间轴哪一秒接起(空中按下是 RISE.leap) */
  rise(at = 0) { this.s.rise = { t: at, at }; this.h.setMorph(this.k.sp ?? 'leafox'); }
  cast(anim: string, dur = .5, combo?: number) { this.s.cast = { anim, t: 0, dur, combo }; }
}
let clk = 0; const real = performance.now.bind(performance); let fake = false; performance.now = () => fake ? clk : real();
let R: THREE.WebGLRenderer | null = null, G: Glow | null = null;
/** 出定格图：L 每格一套，o 整张的格子大小与列数。返回 dataURL */
export async function shot(L: Kit[], o: { W?: number; H?: number; cols?: number; q?: number } = {}) {
  const W = o.W ?? 480, H = o.H ?? 640, cols = Math.min(o.cols ?? L.length, L.length), r = R ??= new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }), cv = document.createElement('canvas'), g = cv.getContext('2d')!; r.toneMapping = THREE.CustomToneMapping; r.toneMappingExposure = EXPOSURE; r.shadowMap.enabled = true; r.setSize(W, H, false); cv.width = W * cols; cv.height = H * Math.ceil(L.length / cols); fake = true;
  for (let i = 0; i < L.length; i++) {
    const k = L[i], m = await Man.make(k), { s, sun } = booth(k.bg ?? 'dark'); s.add(m.h.root); soulFx.rich = !k.low; clk = (k.t0 ?? 40) * 1000; const N = (n: number, f?: (i: number) => void) => { for (let j = 0; j < n; j++) { clk += 1000 / 60; f?.(j); m.step(1 / 60, k.spin ?? 0); } };
    m.s.anim = k.anim ?? 'idle'; m.s.speed = k.speed ?? 0; m.s.airborne = !!k.air; m.state('quiet'); const w = Math.round((k.warm ?? 1.6) * 60), c = k.cast ? Math.round((k.castAt ?? .25) * 60) : -1; N(Math.round((k.pre ?? .5) * 60)); m.state(k.st ?? 'morph'); N(w, j => { if (w - j === c) m.cast(k.cast!, k.dur, k.combo); }); if (k.off !== undefined) { m.state('quiet'); N(Math.round(k.off * 60)); }
    const cam = new THREE.PerspectiveCamera(k.fov ?? 24, W / H, .1, 200), a = (k.yaw ?? 180) * Math.PI / 180 + (k.spin ? m.rot : 0), p = k.pitch ?? .05, D = k.dist ?? 6, at = k.at ?? [0, 1, 0]; cam.position.set(at[0] * Math.cos(a) + D * Math.sin(a) * Math.cos(p), at[1] + D * Math.sin(p), D * Math.cos(a) * Math.cos(p) - at[0] * Math.sin(a)).add(m.pos); cam.lookAt(at[0] * Math.cos(a) + m.pos.x, at[1], m.pos.z - at[0] * Math.sin(a)); sun.position.add(m.pos); sun.target.position.copy(m.pos); s.children.forEach(c => { if ((c as THREE.Mesh).isMesh) c.position.set(m.pos.x, 0, m.pos.z); });
    if (k.only) for (const sl of ['armor', 'wing', 'weapon'] as const) { const g = m.h.gear(sl); if (!g) continue; g.shell?.root.children.forEach(c => { if ((c as THREE.Mesh).isMesh && !k.only!.includes(sl)) c.visible = false; }); if (sl === 'weapon' && !k.only.includes(sl)) g.pieces.forEach(p => { p.inst.root.visible = false; }); }
    s.updateMatrixWorld(true); G ??= new Glow(); s.add(G.group); if (!k.only) { G.draw(r, s, cam); m.step(1e-4); m.step(1e-4); } /* 排上座之后再走两步，几何外晕才收走 */ G.draw(r, s, cam); r.render(s, cam); const x = i % cols * W, y = Math.floor(i / cols) * H; g.drawImage(r.domElement, x, y); if (k.label) { g.font = '600 20px "WenQuanYi Zen Hei",sans-serif'; g.fillStyle = '#fff'; g.strokeStyle = '#000a'; g.lineWidth = 4; g.strokeText(k.label, x + 12, y + 28); g.fillText(k.label, x + 12, y + 28); } m.h.dispose();
  }
  fake = false; return cv.toDataURL('image/jpeg', o.q ?? .94);
}
/** 变身动作的分解条：一行一个机位，一列一个时刻(秒)。机位 [方位度(180=身后), 俯角, 距离, 视场, 看点高]；k.after=动作做完接着做什么 */
export async function strip(k: Kit & { at0?: number }, ts: number[], cams: [number, number, number, number, number][], o: { W?: number; H?: number; q?: number } = {}) {
  const W = o.W ?? 200, H = o.H ?? 280, r = R ??= new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }), cv = document.createElement('canvas'), g = cv.getContext('2d')!; r.toneMapping = THREE.CustomToneMapping; r.toneMappingExposure = EXPOSURE; r.shadowMap.enabled = true; r.setSize(W, H, false); cv.width = W * ts.length; cv.height = H * cams.length; fake = true; soulFx.rich = !k.low; clk = 40000;
  const m = await Man.make(k), { s } = booth(k.bg ?? 'grass'); s.add(m.h.root); m.s.anim = k.anim ?? 'idle'; m.s.speed = k.speed ?? 0; m.s.airborne = !!k.air; m.state('quiet'); const dt = 1 / 120, go = () => { clk += dt * 1000; m.step(dt); }; for (let i = 0; i < 90; i++) go(); m.s.speed = 0; m.rise(k.at0 ?? 0); let t = k.at0 ?? 0;
  for (let i = 0; i < ts.length; i++) { while (t < ts[i] - 1e-6) { go(); t += dt; } cams.forEach(([y, p, d, f, h], j) => { const cam = new THREE.PerspectiveCamera(f, W / H, .1, 200), a = y * Math.PI / 180, x = f > 40 ? .5 : 0; cam.position.set(d * Math.sin(a) * Math.cos(p) + x * Math.cos(a), h + d * Math.sin(p), d * Math.cos(a) * Math.cos(p) - x * Math.sin(a)).add(m.pos); cam.rotation.order = 'YXZ'; cam.rotation.set(-p, a, 0); s.updateMatrixWorld(true); r.render(s, cam); g.drawImage(r.domElement, i * W, j * H); if (!j) { g.font = '600 15px sans-serif'; g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 3; g.strokeText(ts[i].toFixed(2), i * W + 6, 18); g.fillText(ts[i].toFixed(2), i * W + 6, 18); } }); }
  m.h.dispose(); fake = false; return cv.toDataURL('image/jpeg', o.q ?? .92);
}
/** 某组几何多少个三角 */
export const tris = (g: THREE.BufferGeometry | null) => g ? g.attributes.position.count / 3 : 0;
Object.assign(window, { shot, strip, Man, THREE, booth, tris });

// ───── 手动翻看 ─────
async function live() {
  const Q = new URLSearchParams(location.search), q = (k: string, d: string) => Q.get(k) ?? d, cv = document.getElementById('c') as HTMLCanvasElement, r = new THREE.WebGLRenderer({ canvas: cv, antialias: true }); r.toneMapping = THREE.CustomToneMapping; r.toneMappingExposure = EXPOSURE; r.shadowMap.enabled = true;
  let k: Kit = { sp: q('sp', 'leafox'), av: q('av', 'f3'), st: q('st', 'morph') as St, hand: q('hand', 'sword') as WeaponType, bg: q('bg', 'dark') }, m = await Man.make(k), B = booth(k.bg!), lit = new Glow(), yaw = 2.7, pit = .15, D = 6, go = 0; const cam = new THREE.PerspectiveCamera(40, 1, .1, 200), bar = document.getElementById('bar')!; B.s.add(m.h.root); m.state(k.st!);
  const again = async () => { m.h.dispose(); B = booth(k.bg!); m = await Man.make(k); B.s.add(m.h.root); m.state(k.st!); }, group = (l: [string, () => void][]) => { const bs = l.map(([t, f]) => { const b = document.createElement('button'); b.textContent = t; b.onclick = () => { bs.forEach(x => x.classList.toggle('on', x === b)); f(); }; bar.append(b); return b; }); };
  group([['平时', 'quiet'], ['放护身', 'armor'], ['放遁', 'step'], ['变身', 'morph']].map(([t, s]) => [t, () => { k.st = s as St; m.state(k.st); }])); group([['站', 0], ['走', 1.8], ['跑', 8.2]].map(([t, v]) => [t as string, () => { go = v as number; }])); group([['挥', () => m.cast('slash', .42, 0)], ['护身', () => m.cast('guard', .8)], ['旋', () => m.cast('spin', .6)], ['变身动作', () => { m.state('quiet'); setTimeout(() => m.rise(), 600); }]]);
  group([['剑', 'sword'], ['枪', 'spear'], ['镰', 'scythe'], ['弓', 'bow']].map(([t, h]) => [t, () => { k = { ...k, hand: h as WeaponType }; void again(); }])); group([['暗', 'dark'], ['草地', 'grass'], ['雪', 'snow'], ['夜', 'night']].map(([t, b]) => [t, () => { k = { ...k, bg: b }; void again(); }]));
  addEventListener('pointermove', e => { if (e.buttons) { yaw -= e.movementX * .008; pit = Math.max(-.2, Math.min(1.2, pit + e.movementY * .006)); } }); addEventListener('wheel', e => { D = Math.max(1.5, Math.min(14, D * (1 + e.deltaY * .001))); }); let last = real();
  const f = () => { const n = real(), dt = Math.min(.05, (n - last) / 1000); last = n; const v = Math.abs(go); m.s.speed += (v - m.s.speed) * Math.min(1, dt * 8); m.s.anim = m.s.speed > 4.5 ? 'run' : m.s.speed > .3 ? 'walk' : 'idle'; T.value = n / 1000; m.step(dt, go ? Math.sin(n / 1600) * 1.4 : 0); r.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); cam.position.set(Math.sin(yaw) * Math.cos(pit) * D, 1 + Math.sin(pit) * D, Math.cos(yaw) * Math.cos(pit) * D).add(m.pos); cam.lookAt(m.pos.x, 1.05, m.pos.z); for (const c of B.s.children) if ((c as THREE.Mesh).isMesh) c.position.set(m.pos.x, 0, m.pos.z); B.sun.position.set(5.8, 8.5, 6.1).add(m.pos); B.sun.target.position.copy(m.pos); B.s.add(lit.group); lit.draw(r, B.s, cam); r.render(B.s, cam); requestAnimationFrame(f); }; f();
}
if (!new URLSearchParams(location.search).has('shot')) void live(); Object.assign(window, { ready: true });
