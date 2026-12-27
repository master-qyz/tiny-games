// 特效拼图：物件、海上活物、状态循环、镜头水珠。逐格摆好、推进若干秒、渲一帧，拷到一张二维画布上。
import * as THREE from 'three';
import type { Engine } from '../src/render/engine';
import type { FxSystem } from '../src/render/fx/index';
import type { EnvState } from '../src/core/types';
import type { LifeKind } from '../src/world/api';
import { createLife, fadeOf } from '../src/world/life';
import { createFish } from '../src/render/fish';
import { SPECIES } from '../src/data/species';
import { P, num, region } from './harness';

interface Cell { label: string; /** 每步调用 */ step(dt: number, t: number): void; sec: number; cam: [dist: number, height: number, lookY: number, fov?: number]; end?(): void }
/** 各活物合适的远近：距离、机位高、看点高 */
const LIFE_CAM: Record<LifeKind, [number, number, number, number?]> = { birds: [46, 5, 12], school: [16, 7, 0], shadow: [20, 13, 0], jumper: [9, 2.4, 0.5], dolphins: [15, 3.4, 0.4], whale: [34, 8, 1.5], bottle: [3.2, 1.3, 0.1, 34], crate: [5.5, 2.2, 0.2, 34], mirage: [120, 6, 18, 60], ghostship: [58, 5, 9], meteor: [115, 8, 34, 70], waterspout: [115, 6, 36, 66], redtide: [60, 16, 0], glowbloom: [60, 16, 0], turtle: [5, 2.6, 0] };
const LIFE_SEC: Partial<Record<LifeKind, number>> = { birds: 8, whale: 9, dolphins: 6.2, jumper: 4, meteor: 5, redtide: 9, glowbloom: 9, waterspout: 7, shadow: 6, school: 5, turtle: 5 };

export function fxSheet(engine: Engine, env: EnvState, fx: FxSystem, sea: (x: number, z: number) => number, settle: (() => void) | null = null): void {
  const render = (_c: THREE.Camera) => { settle?.(); for (let i = 0; i < num('taa', settle ? 6 : 1); i++) engine.render(1e-4); };
  const cells: Cell[] = [], at = (_i: number) => new THREE.Vector3(); // 每格演完就清场，都摆在原点
  if (P.has('props')) (P.get('props')!.length > 1 ? P.get('props')! : 'buoy,net,cannon,mine,sonar,autoreel,icefield,ice,totem,anchor,lantern,spirit').split(',').forEach((k) => { let l: ReturnType<FxSystem['loop']> | null = null; const i = cells.length; cells.push({ label: k, sec: num('sec', 2.2), cam: k === 'icefield' ? [9, 4, 0] : k === 'anchor' ? [5, 1.6, -0.6] : [3.9, 1.7, 0.45], step() { l ??= fx.loop('prop.' + k); const p = at(i); l.at.set(p.x, sea(p.x, 0) + (k === 'spirit' ? 0.4 : 0), 0); l.v = k === 'icefield' ? 3 : 1; }, end() { l?.stop(); } }); });
  if (P.has('cells')) { // cells=id@秒,id@秒…  每格一个特效的定格；forms 缺省时刻见 KD
    const FM = ['burst', 'ring', 'beam', 'rain', 'field', 'shield', 'trail', 'mark', 'shatter', 'chain'], KD: Record<string, number> = { burst: 0.16, ring: 0.3, beam: 0.2, rain: 0.7, field: 1.2, shield: 0.6, trail: 0.24, mark: 0.6, shatter: 0.2, chain: 0.36, perfect: 0.14, good: 0.14, break: 0.24, miss: 0.25, landed: 0.4, crit: 0.12, snap: 0.2, stage: 0.4, chain0: 0.7 };
    for (const w of P.get('cells')!.split(',').flatMap((q) => (q.endsWith('*') ? FM.map((f) => q.slice(0, -1) + f) : [q]))) { const [id, k] = w.split('@') as [string, string?], f = id.split('.')[1] ?? id, S = num('S', 1.6), under = P.has('under'); cells.push({ label: w, sec: Number(k ?? KD[f] ?? 0.3), cam: [S * num('dist', 5.4), under ? -2 : 1.4 + S * 0.55, under ? -2 : S * 0.5], step(_dt, t) { if (t === 0) { fx.setUnit(S / 0.62); const a = new THREE.Vector3(0, under ? -2.2 : sea(0, 0) + S * num('up', 0.45), 0), line = /beam|trail|chain$/.test(id) && f !== 'chain' || f === 'chain' && id.includes('.') || id === 'snap'; if (line) a.x = -S * 1.5; fx.play(id, a, { v: num('v', 1), to: line ? new THREE.Vector3(S * 1.7, a.y + S * 0.3, 0) : undefined }); } } }); }
  }
  if (P.has('status')) for (const k of P.get('status')!.length > 1 ? P.get('status')!.split(',') : ['charge', 'burn', 'chill', 'freeze', 'bleed', 'mark']) { let l: ReturnType<FxSystem['loop']> | null = null; const i = cells.length; cells.push({ label: 'status.' + k, sec: 2, cam: [4.5, 1.5, 0.6], step() { l ??= fx.loop('status.' + k); l.at.copy(at(i)).setY(0.7); l.v = 1; }, end() { l?.stop(); } }); }
  if (P.has('life')) { const life = createLife(region.id, num('seed', 2)), deps = { createFish, species: (id: string) => SPECIES.find((s) => s.id === id) }, e0 = { ...env };
    for (const k of (P.get('life')!.length > 1 ? P.get('life')! : Object.keys(LIFE_CAM).join(',')).split(',') as LifeKind[]) { const i = cells.length, c = LIFE_CAM[k]; let e: ReturnType<typeof life.spawn> | null = null, v: ReturnType<FxSystem['createLifeView']> | null = null;
      cells.push({ label: k, sec: num('sec', LIFE_SEC[k] ?? 4), cam: c, step(dt) { const p = at(i); if (!e) { e = life.spawn(k, p.x, 0, { dur: 60, heading: 1.2 }); v = fx.createLifeView(k, deps); } life.tick(dt, { x: p.x, z: k === 'mirage' ? c[0] * 0.5 : c[0], speed: 0 }, k === 'mirage' ? { ...e0, fog: 0.6 } : k === 'ghostship' || k === 'glowbloom' ? { ...e0, slot: 'night', fog: Math.max(e0.fog, 0.3) } : e0); /* 海市要雾、鬼船要夜，条件不对它们自己会散 */ if (k !== 'meteor') { e.x = p.x; e.z = 0; } v!.update(e, { t: engine.time, dt, camera: engine.camera, frame: 0 }, fadeOf(e)); }, end() { v?.dispose(); if (e) life.ents.splice(life.ents.indexOf(e), 1); } }); } }
  if (P.has('lens')) for (const [n, f] of [['溅上来', () => fx.lens.hit(1)], ['小雨', () => { fx.lens.rain = 0.5; }], ['出水', () => fx.lens.film(1)], ['减弱动效', () => { fx.setReduced(true); fx.lens.hit(1); }]] as const) { let on = false; cells.push({ label: n, sec: n === '小雨' ? 4 : 0.35, cam: [14, 3, 1], step() { if (!on) { on = true; fx.lens.clear(); fx.lens.rain = 0; f(); fx.play('splash', at(cells.findIndex((c) => c.label === n)), { v: 2 }); } }, end() { fx.lens.clear(); fx.lens.rain = 0; fx.setReduced(false); } }); }
  const cols = num('cols', Math.min(4, cells.length)), rows = Math.ceil(cells.length / cols), W = innerWidth, H = innerHeight, w = Math.floor(W / cols), hh = Math.floor(H / rows), cv = document.createElement('canvas'), gl = engine.renderer.domElement, c2 = cv.getContext('2d')!; cv.width = W; cv.height = H; cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;background:#111'; engine.resize(w, hh);
  (globalThis as unknown as Record<string, unknown>).__frames = () => {
    document.body.append(cv); fx.update({ t: engine.time, dt: 0, camera: engine.camera, frame: 0 }); cells.forEach((c, i) => {
      const cam = engine.camera, p = at(i), a = num('ang', 0.35); cam.fov = c.cam[3] ?? 42; cam.aspect = w / hh; cam.updateProjectionMatrix(); const place = () => { cam.position.set(p.x + Math.sin(a) * c.cam[0], c.cam[1] + sea(p.x, 0) * 0.5, Math.cos(a) * c.cam[0]); cam.lookAt(p.x, c.cam[2], 0); cam.updateMatrixWorld(); }; place();
      const dt = 1 / 30, n = Math.round(c.sec / dt); for (let k = 0; k < n; k++) { engine.time += dt; c.step(dt, k * dt); fx.update({ t: engine.time, dt, camera: cam, frame: k }); } engine.setShadowFocus(p.x, 0, 0, c.cam[0] * 0.6); render(cam);
      const X = (i % cols) * w, Y = Math.floor(i / cols) * hh; c2.drawImage(gl, X, Y, w - 2, hh - 2); c2.fillStyle = '#fff'; c2.font = '13px sans-serif'; c2.fillText(c.label, X + 7, Y + 17); c.end?.(); fx.clear(); });
    return cells.length; };
}
