/**
 * 世界渲染陈列页。参数：w 世界 id；t 时间 0..1；wx 天气；q 画质；seed；x,z 观察点（缺省出生点，或 poi=boss|camp|ruin|rift…[:序号]）；
 * yaw,pitch(弧度),dist 镜头；fov；h 观察高度；ui=0 隐藏控件；title=1 标题场景(tt=秒 快进镜头)；nodes=1 摆放资源点模型；spin=1 自动旋转；mut=dark,fog 秘境词缀；still=N 渲染 N 帧后停。
 */
import * as THREE from 'three';
import { signal } from '@preact/signals';
import { createEngine } from '../src/client/render/engine';
import { createWorldView } from '../src/client/render/world';
import { mustWorld, WORLDS, REALMS, getNode } from '../src/shared/data';
import { createTerrain } from '../src/shared/terrain';
import { ColliderSet } from '../src/shared/physics';
import { Rng } from '../src/shared/math';
import type { Ctx } from '../src/client/contract';
import type { WeatherId } from '../src/shared/types';

const P = new URLSearchParams(location.search), num = (k: string, d: number) => P.has(k) ? +P.get(k)! : d, $ = (id: string) => document.getElementById(id)!;
const set = (k: string, v: string) => { P.set(k, v); location.search = P.toString(); }, WX = ['clear', 'rain', 'storm', 'snow', 'blizzard', 'sand', 'ash', 'fog', 'wind', 'aurora', 'spiritrain'];
const id = P.get('w') ?? 'verdant', q = (P.get('q') ?? 'mid') as 'low' | 'mid' | 'high', wx = (P.get('wx') ?? 'clear') as WeatherId;
const settings = { quality: signal(q), fov: signal(num('fov', 62)), shake: signal(true) }, store = { me: { x: 0, y: 0, z: 0, rot: 0 }, time: signal(num('t', 0.4)), weather: signal(wx), realm: signal(P.has('mut') ? { mutators: P.get('mut')!.split(',') } : null), info: null as unknown, ents: new Map(), on: () => () => {} };
const ctx = { store, settings, ui: { toast: console.log } } as unknown as Ctx & { engine: unknown; world: unknown };
const errs: string[] = []; addEventListener('error', e => errs.push(e.message)); const ce = console.error; console.error = (...a) => { errs.push(a.map(String).join(' ').slice(0, 1500)); ce(...a); };
const engine = createEngine(ctx, $('gl') as HTMLCanvasElement); ctx.engine = engine; engine.autoRes = false; const world = createWorldView(ctx); ctx.world = world; addEventListener('resize', () => engine.resize());
const t0 = performance.now(), def = mustWorld(id), terrain = createTerrain(def, num('seed', 1234), num('tier', 2)), t1 = performance.now();
let yaw = num('yaw', 0.6), pitch = num('pitch', 0.18), dist = num('dist', 9); const F = new THREE.Vector3();
if (P.has('title')) { world.showTitle?.(); (world as any).debug.title.t = num('tt', 0); } else {
  const sel = (P.get('poi') ?? 'spawn').split(':'), poi = terrain.pois.filter(p => p.kind === sel[0])[+(sel[1] ?? 0)] ?? terrain.pois[0]; F.set(num('x', poi.x), 0, num('z', poi.z)); F.y = Math.max(terrain.height(F.x, F.z), terrain.water ?? -99); if (F.y < -50) F.y = 4;
  Object.assign(store.me, { x: F.x, y: F.y, z: F.z }); world.load({ key: id, def, seed: 1, tier: 0, terrain, cols: new ColliderSet(), weather: wx });
  if (P.has('nodes')) void import('../src/client/render/models/props').then(m => { const r = new Rng(5); for (const n of def.nodes) { const d = getNode(n.id); if (!d || d.kind === 'lock' || d.kind === 'fish') continue; for (let i = 0; i < n.n; i++) { const x = r.range(-200, 200), z = r.range(-200, 200), y = terrain.height(x, z); if (y < (terrain.water ?? -40) + 0.3 || terrain.slope(x, z) > 0.7 || terrain.biome(x, z) === 'path') continue; const p = m.createProp({ id: i, k: 'node', def: n.id, x, y, z, rot: r.next() * 6 } as never); p.root.position.set(x, y, z); engine.scene.add(p.root); } } });
}
const t2 = performance.now(); let n = 0, ft = 0, last = performance.now(); const still = num('still', 0), H = num('h', 1.5);
const frame = () => {
  const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now; engine.time.value += dt; if (P.has('spin')) yaw += dt * 0.15;
  if (!P.has('title')) { const cy = Math.cos(pitch), cam = engine.camera; cam.position.set(F.x - Math.sin(yaw) * cy * dist, F.y + H + Math.sin(pitch) * dist, F.z - Math.cos(yaw) * cy * dist); const g = terrain.height(cam.position.x, cam.position.z) + 0.4; if (cam.position.y < g) cam.position.y = g; if (terrain.water !== null) cam.position.y = Math.max(cam.position.y, terrain.water + 0.3); cam.lookAt(F.x + Math.sin(yaw) * num('ahead', 0), F.y + H, F.z + Math.cos(yaw) * num('ahead', 0)); }
  world.update(dt, F); engine.render(dt); const i = engine.renderer.info; ft += (performance.now() - now - ft) * 0.2; n++; (window as any).__n = n;
  if (n % 5 === 1) $('info').textContent = `生成 ${(t1 - t0) | 0}ms · 载入 ${(t2 - t1) | 0}ms · 绘制 ${i.render.calls} · 三角 ${(i.render.triangles / 1000) | 0}k · 几何 ${i.memory.geometries} · 贴图 ${i.memory.textures} · 着色器 ${i.programs?.length} · 帧 ${ft.toFixed(1)}ms ${errs.length ? '\n' + errs.join('\n').slice(0, 1200) : ''}`;
  if (!still || n < still) requestAnimationFrame(frame); else (window as any).__done = true;
}; frame();
Object.assign(window, { __w: world, __e: engine, __t: terrain, __errs: errs, __THREE: THREE });
if (P.get('ui') !== '0') { const bar = $('bar'), mk = (k: string, vs: [string, string][], cur: string) => { const s = document.createElement('select'); for (const [v, l] of vs) s.add(new Option(l, v, false, v === cur)); s.onchange = () => set(k, s.value); bar.append(s); }; mk('w', [...WORLDS, ...REALMS].map(d => [d.id, d.name]), id); mk('t', [0, 0.2, 0.25, 0.3, 0.4, 0.5, 0.7, 0.75, 0.8].map(t => [String(t), `${(t * 24).toFixed(1)} 时`]), String(num('t', 0.4))); mk('wx', WX.map(w => [w, w]), wx); mk('q', ['low', 'mid', 'high'].map(w => [w, w]), q); mk('poi', ['spawn', 'camp', 'boss', 'altar', 'rift', 'ruin', 'raider', 'chest', 'lock', 'extract', 'container'].map(w => [w, w]), P.get('poi') ?? 'spawn'); } else $('bar').remove();
let drag = false; addEventListener('pointerdown', e => { if ((e.target as HTMLElement).id === 'gl') drag = true; }); addEventListener('pointerup', () => drag = false); addEventListener('pointermove', e => { if (drag) { yaw -= e.movementX * 0.005; pitch = Math.max(-0.4, Math.min(1.5, pitch + e.movementY * 0.004)); } }); addEventListener('wheel', e => { dist = Math.max(2, Math.min(200, dist * (1 + e.deltaY * 0.001))); });
addEventListener('keydown', e => { const k = { w: 1, s: -1 }[e.key], s = { a: 1, d: -1 }[e.key]; if (k) { F.x += Math.sin(yaw) * k * 2; F.z += Math.cos(yaw) * k * 2; } if (s) { F.x += Math.cos(yaw) * s * 2; F.z -= Math.sin(yaw) * s * 2; } F.y = Math.max(terrain.height(F.x, F.z), terrain.water ?? -99); });
