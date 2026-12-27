/**
 * 建模头陈列：?v=bust&id=b-girl|a-girl&m=all|match|full|move&sz=格子像素&hair=#rrggbb&skin=#rrggbb
 * all=四角度特写 + 闭眼/发色/肤色 + 三种光的特写与全身；match=与 Blender 出图同角度同裁切(正交相机、灯随镜头)；full=只看全身；move=跑跳时的发束、受击闪白、染色、消隐、无描边、隐身半透明、穿戴护甲。自带渲染器，色调映射、雾与主光照世界场景的设置。
 */
import * as THREE from 'three';
import { EXPOSURE, makeFog } from '../src/client/render/world/shading';
import { BUST_FIT } from '../src/client/render/models/human/bust';
import { loadBust, type BustId } from '../src/client/render/models/human/bust-load';
import { createHuman, type HumanExt } from '../src/client/render/models/human';
import { veilMat } from '../src/client/render/warm';
import type { Face } from '../src/client/render/models/human/face';

/** 三种光：主光方向(match 时换成随镜头)、色、强度、天、地、强度、底色 —— 数值取自青木原晴天 9:36 / 17:40 / 22:20 */
const LIGHT = { day: [[0.48, 0.71, 0.51], [1, 0.831, 0.527], 3.4, [0.388, 0.554, 0.922], [0.223, 0.469, 0.504], 1.22, '#ececee'], dusk: [[-0.81, 0.29, 0.51], [1, 0.601, 0.344], 3.72, [0.421, 0.435, 0.708], [0.267, 0.421, 0.386], 1.1, '#c9a28c'], night: [[0.28, 0.86, 0.42], [0.332, 0.527, 1], 1.49, [0.114, 0.212, 0.527], [0.153, 0.347, 0.315], 0.88, '#22304a'] } as const;
interface Shot { yaw: number; label: string; light?: keyof typeof LIGHT; face?: Face; hair?: string; skin?: string; full?: boolean; /** 灯随镜头(Blender 出图的打法) */ rig?: boolean; id?: BustId; anim?: string; speed?: number; wait?: number; fx?: 'flash' | 'tint' | 'fade' | 'noink' | 'veil'; armor?: string }
export async function bustView(q: (k: string, d?: string) => string) {
  const ids = q('id', 'b-girl').split(',') as BustId[], mode = q('m', 'all'), sz = +q('sz', '300'), cols = +q('cols', mode === 'match' ? '4' : '8'), YAW: Record<BustId, number> = { 'b-girl': 36, 'a-girl': 33 }; await Promise.all(ids.map(loadBust));
  const shots: Shot[] = []; for (const id of ids) {
    const four = (o: Partial<Shot>): Shot[] => ([[0, '正'], [90, '侧'], [YAW[id], '3/4'], [180, '背']] as const).map(([yaw, label]) => ({ yaw, label, id, ...o }));
    if (mode === 'match') shots.push(...four({ rig: true })); else if (mode === 'move') { const run = (yaw: number, wait: number, anim = 'run', speed = 8.2): Shot => ({ yaw, label: `${anim} ${yaw}`, full: true, id, anim, speed, wait }); shots.push(run(90, 40), run(90, 48), run(180, 44), run(20, 44), run(150, 36, 'jump', 5), run(90, 50, 'walk', 1.6), run(140, 50, 'glide', 5), run(180, 90, 'idle', 0)); for (const fx of ['flash', 'tint', 'fade', 'noink'] as const) shots.push({ yaw: 24, label: fx, fx, rig: true, id }); for (const yaw of [24, 200]) shots.push({ yaw, label: '隐身', fx: 'veil', rig: true, id }); for (const armor of q('armor', 'cindercub,pebblehog,voltel,leafox').split(',')) for (const yaw of [24, 140]) shots.push({ yaw, label: '甲 ' + armor, armor, rig: true, id }); }
    else if (mode === 'full') for (const light of ['day', 'dusk', 'night'] as const) shots.push({ yaw: -20, label: '全身', light, full: true, id }, { yaw: 160, label: '背', light, full: true, id });
    else { const h = id === 'b-girl' ? ['#5a86d8', '#3a2f3a', '#d86a8a'] : ['#8a4a34', '#e8d8b0', '#3f7a6a']; shots.push(...four({ rig: true }), { yaw: 0, label: '闭眼', face: 'closed', rig: true, id }, ...h.map(hair => ({ yaw: 24, label: '发 ' + hair, hair, rig: true, id })));
      for (const light of ['day', 'dusk', 'night'] as const) shots.push({ yaw: light === 'dusk' ? -20 : 22, label: light, light, id }); shots.push({ yaw: 24, label: '小麦肤', skin: '#d9a078', rig: true, id }, { yaw: 0, label: '吃痛', face: 'hurt', rig: true, id }); for (const light of ['day', 'dusk', 'night'] as const) shots.push({ yaw: -20, label: light + ' 全身', light, full: true, id }); }
  }
  const box = document.createElement('div'); box.style.cssText = `position:fixed;inset:0;overflow:auto;background:#fff;z-index:9;display:grid;grid-template-columns:repeat(${cols},${sz}px);align-content:start`; document.body.append(box);
  const R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); R.toneMapping = THREE.CustomToneMapping; R.toneMappingExposure = EXPOSURE; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; R.setSize(sz, sz, false); R.debug.checkShaderErrors = true;
  const S = new THREE.Scene(), sun = new THREE.DirectionalLight(), hemi = new THREE.HemisphereLight(); S.fog = makeFog(60, 400); S.add(sun, sun.target, hemi); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.1; Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 60 });
  const { S: H, Y, Z } = BUST_FIT, up = new THREE.Vector3(0, 1, 0), stat: string[] = [];
  for (const s of shots) {
    const look = { hue: +q('hue', '160'), hair: s.id === 'b-girl' ? 4 : 1, skin: 0, robe: +q('robe', '0') }, h = createHuman(look, { bust: [s.id, s.hair ?? q('hair'), s.skin ?? q('skin')].join(',') }) as HumanExt, L = LIGHT[s.light ?? 'day'], a = s.yaw * Math.PI / 180, r = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)), fw = new THREE.Vector3(-Math.sin(a), 0, -Math.cos(a)); S.add(h.root); if (s.armor) { h.setGear({ armor: s.armor }); h.settle(); } S.background = new THREE.Color(L[6]);
    if (s.full) for (let i = 0, n = (s.wait ?? 15) * 2; i < n; i++) { h.root.position.z = 0; h.root.updateMatrixWorld(true); h.update(1 / 60, { anim: (s.anim ?? 'idle') as 'idle', speed: s.speed ?? 0, t: i / 60, airborne: s.anim === 'jump' || s.anim === 'glide' } as never); } const b = h.bust!; b.face(s.face ?? 'open'); if (!s.full) for (let i = 0; i < 30; i++) b.update(1 / 30);
    if (s.armor) for (let i = 0; i < 10; i++) h.update(1 / 30, { anim: 'idle', speed: 0, t: i / 30 }); if (s.fx === 'flash') b.u.uFlash.value.set(1, 1, 1, 0.6); if (s.fx === 'tint') b.u.uTint.value.set(0.5, 0.8, 1.2, 0.6); if (s.fx === 'fade') b.u.uFade.value = 0.5; if (s.fx === 'noink') b.hull.visible = false; if (s.fx === 'veil') { h.root.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { const x = m.material = veilMat(m.material as THREE.Material); x.opacity = 0.42; } }); b.update(0.01); }
    let cam: THREE.Camera; const c = new THREE.Vector3(); if (s.full) { const p = new THREE.PerspectiveCamera(24, 1, 0.1, 100); c.set(0, 0.9, 0); p.position.copy(c).addScaledVector(fw, -4.9); p.position.y += 0.25; p.lookAt(c); cam = p; }
    else { const v = 1.72 * H / 2, o = new THREE.OrthographicCamera(-v, v, v, -v, 0.1, 50); c.set(0, Y + 0.53 * H, Z - 0.42 * H); if (s.yaw === 0 || s.yaw === 180) c.z = Z; o.position.copy(c).addScaledVector(fw, -6); o.lookAt(c); cam = o; }
    const d = s.rig ? new THREE.Vector3().addScaledVector(r, -0.42).addScaledVector(up, 0.52).addScaledVector(fw, -0.74).normalize() : new THREE.Vector3(...L[0]).normalize(); sun.position.copy(c).addScaledVector(d, 30); sun.target.position.copy(c); sun.color.setRGB(...L[1] as [number, number, number]); sun.intensity = L[2]; hemi.color.setRGB(...L[3] as [number, number, number]); hemi.groundColor.setRGB(...L[4] as [number, number, number]); hemi.intensity = L[5];
    R.info.autoReset = false; R.info.reset(); R.render(S, cam); if (!stat.length) stat.push(`头 ${b.tris} 三角 + 描边 ${b.hullTris}；整人含影 ${R.info.render.calls} 次绘制，程序 ${R.info.programs!.length}`);
    const cv = document.createElement('canvas'), w = document.createElement('div'); cv.width = cv.height = sz; cv.getContext('2d')!.drawImage(R.domElement, 0, 0); cv.style.cssText = `display:block;width:${sz}px;height:${sz}px`; w.style.cssText = 'position:relative'; w.append(cv); if (!q('plain')) { const t = document.createElement('span'); t.textContent = s.label; t.style.cssText = 'position:absolute;left:8px;top:6px;color:#345;background:#ffffffa0;padding:0 6px;border-radius:6px'; w.append(t); } box.append(w); h.dispose();
  }
  document.title = stat[0]; (window as unknown as { bustStat: string }).bustStat = stat[0]; console.info(stat[0]); R.dispose();
}
