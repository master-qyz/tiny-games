/** 陈列页：?v=heads|arms|veil|garb|ride|weapon|armor|wing|relic|anim|set|npc|raider|morph|bust&sp=a,b&p=页&n=每页&t=秒 */
import * as THREE from 'three';
import { SPECIES } from '../src/shared/data';
import { Rig } from '../src/client/render/models/gear/mesh';
import { Inst, T } from '../src/client/render/models/gear/mat';
import { palette } from '../src/client/render/models/gear/motif';
import { head } from '../src/client/render/models/gear/face';
const Q = new URLSearchParams(location.search), q = (k: string, d = '') => Q.get(k) ?? d, V = q('v', 'heads'); if (Q.has('shot')) document.body.classList.add('shot');
const cv = document.getElementById('c') as HTMLCanvasElement, R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true }); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap;
const S = new THREE.Scene(); S.background = new THREE.Color(q('bg', '#a9ccd4')); const cam = new THREE.PerspectiveCamera(+q('fov', '24'), 1, 0.1, 400);
const hemi = new THREE.HemisphereLight('#dff2ff', '#8d8a70', 1.5), sun = new THREE.DirectionalLight('#fff0d6', 2.4); sun.position.set(4, 9, 7); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = 0.03; sun.shadow.bias = -0.0008; S.add(hemi, sun, sun.target);
const N = Object.values(SPECIES), pick = q('sp') ? q('sp').split(',').map(id => N.find(s => s.id === id)!) : N.slice(+q('p', '0') * +q('n', '18'), (+q('p', '0') + 1) * +q('n', '18'));
interface Item { o: THREE.Object3D; label: string; tick?: (dt: number, t: number) => void; /** 定格时刻 */ until?: number } const items: Item[] = [];
const cell = [+q('cw', '1.2'), +q('ch', '1.2')], cols = +q('cols', '6'); const lb = document.getElementById('lb')!;
const mods: Record<string, () => Promise<void> | void> = {
  heads: () => { for (const s of pick) { const b = new Rig(), P = palette(s.id, Q.has('shiny')); head(b, P, 0.3); const i = new Inst(b.build(), { glow: P.glow, main: P.main }); i.root.rotation.y = +q('ry', '-0.5'); const g = new THREE.Group(); g.add(i.root); items.push({ o: g, label: `${s.name} ${b.build().tris | 0}` }); } },
};
const extra = import.meta.glob('./gear-views.ts'); if (extra['./gear-views.ts']) Object.assign(mods, ((await extra['./gear-views.ts']()) as any).views({ THREE, S, items, pick, q, Q, R, cam, sun }));
await mods[V]?.();
const rows = Math.ceil(items.length / cols); items.forEach((it, i) => { it.o.position.x += ((i % cols) - (Math.min(cols, items.length) - 1) / 2) * cell[0]; it.o.position.y += ((rows - 1) / 2 - Math.floor(i / cols)) * cell[1]; S.add(it.o); const e = document.createElement('span'); e.textContent = it.label; lb.append(e); (it as any).e = e; });
const w = Math.min(cols, items.length) * cell[0], h = rows * cell[1]; let dist = 0; const yaw = +q('cy', '0'), pit = +q('cp', '0.12'), oy = +q('oy', '0');
const size = () => { R.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; const f = Math.tan(cam.fov * Math.PI / 360); dist = Math.max(h / 2 / f, w / 2 / f / cam.aspect) * +q('zoom', '1.08'); cam.position.set(Math.sin(yaw) * Math.cos(pit) * dist, oy + Math.sin(pit) * dist, Math.cos(yaw) * Math.cos(pit) * dist); cam.lookAt(0, oy, 0); cam.updateProjectionMatrix(); sun.position.set(4, 9, 7).multiplyScalar(Math.max(w, h) / 6 + 0.6); const k = Math.max(w, h) * 0.75; Object.assign(sun.shadow.camera, { left: -k, right: k, top: k, bottom: -k, far: 80 }); sun.shadow.camera.updateProjectionMatrix(); }; addEventListener('resize', size); size();
const v = new THREE.Vector3(); let t = +q('t', '0'), fr = 0, last = performance.now(); const fixed = Q.has('shot');
let el = 0; const adv = (dt: number) => { t += dt; el += dt; T.value = t; for (const i of items) if (!fixed || i.until === undefined || el <= i.until + 1e-6) i.tick?.(dt, t); };
const frame = (dt: number) => { adv(dt); R.render(S, cam); for (const i of items) { v.set(0, 0, 0).applyMatrix4(i.o.matrixWorld); v.y -= cell[1] * 0.47 - +q('ly', '0'); v.project(cam); const e = (i as any).e as HTMLElement; e.style.left = (v.x * 0.5 + 0.5) * innerWidth + 'px'; e.style.top = (-v.y * 0.5 + 0.5) * innerHeight - 8 + 'px'; } };
(window as any).items = items; if (V === 'probe') (window as any).out = (await import('./morph-probe')).probe(); if (V === 'warm') (window as any).out = (await import('./morph-probe')).warmKeys(); (window as any).stat = (n = 200) => { const t0 = performance.now(); for (let i = 0; i < n; i++) adv(1 / 60); const ms = (performance.now() - t0) / n; R.info.autoReset = false; R.shadowMap.autoUpdate = false; R.info.reset(); R.render(S, cam); const calls = R.info.render.calls, tris = R.info.render.triangles; R.shadowMap.autoUpdate = R.shadowMap.needsUpdate = true; R.info.reset(); R.render(S, cam); const all = R.info.render.calls; R.info.autoReset = true; return { ms: +ms.toFixed(3), calls, shadow: all - calls, tris, items: items.length }; };
(window as any).step = (n: number, dt = 1 / 30) => { for (let i = 0; i < n; i++) { if (i < n - 1) adv(dt); else frame(dt); } };
if (fixed) { (window as any).step(+q('warm', '8'), 1 / +q('hz', '30')); (window as any).ready = true; } else { const loop = () => { const n = performance.now(); frame(Math.min(0.05, (n - last) / 1000)); last = n; requestAnimationFrame(loop); }; loop(); (window as any).ready = true; }
const bar = document.getElementById('bar')!; for (const k of Object.keys(mods)) { const a = document.createElement('a'); a.href = `?v=${k}`; a.textContent = k; bar.append(a); } void fr;
