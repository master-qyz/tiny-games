// 鱼模块预览。view= one | plans | patterns | extras | anim | school | gold | data | scale | portrait | fx
// one: sp=鱼种 id 或 body=体型，len yaw pitch d=距离 anim= at=动作秒 detail gold=1 fx=freeze:0.8,shock:1 uw=1（水下打光与焦散）
import { bench, num, P, stubSky } from './harness';
import { createFish, createSchool, portrait } from '../src/render/fish';
import { U } from '../src/render/shared';
import { SPECIES } from '../src/data/species';
import { ALL_EXTRAS, ALL_PATTERNS, ALL_PLANS, demo, demoExtra, demoPattern } from './fish.looks';
import type { FishPose, FishView } from '../src/render/api';
import type { FishAnim } from '../src/sim/fight/api';
import type { BodyPlan, Species } from '../src/core/types';
type Lite = Pick<Species, 'id' | 'look' | 'tier' | 'clan'>;
const b = bench(), { THREE, engine } = b, view = P.get('view') ?? 'one', list: { v: FishView; p: FishPose }[] = [], detail = (P.has('detail') ? num('detail', 1) : undefined) as 0 | 1 | 2 | undefined;
const sky = stubSky(engine, new THREE.Vector3(num('sx', 0.35), num('sy', 0.75), num('sz', 0.55)).normalize()), uw = P.has('uw'), Y = uw ? -4 : 4;
sky.visible = false; engine.scene.background = new THREE.Color(...((P.get('bg') ?? (uw ? '0.012,0.09,0.13' : '0.09,0.15,0.18')).split(',').map(Number) as [number, number, number]));
if (uw) { // 假焦散，只为看效果
  const N = 256, d = new Uint8Array(N * N * 4); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = (i / N) * 6.283, y = (j / N) * 6.283; let v = 0; for (let k = 1; k < 4; k++) v += Math.abs(Math.sin(x * k * 2 + 2 * Math.sin(y * k + k)) + Math.cos(y * k * 2 + 2 * Math.cos(x * k - k))) / k; d.fill(Math.max(0, 255 - v * 190), (j * N + i) * 4, (j * N + i) * 4 + 4); }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; U.uCaustics.value = t; U.uCausticsAmt.value = 0.8;
}
const label = (s: string, x: number, y: number) => { const e = document.createElement('div'); e.textContent = s; e.style.cssText = `position:fixed;left:${x}px;top:${y}px;transform:translateX(-50%);color:#cfe;font:11px sans-serif;text-shadow:0 1px 2px #000`; document.body.append(e); };
const cam = (d: number, fov = num('fov', 22)) => { engine.camera.fov = fov; engine.camera.near = d * 0.05; engine.camera.position.set(0, Y + num('cy', 0), d); engine.camera.lookAt(0, Y + num('ly', 0), 0); engine.camera.updateProjectionMatrix(); };
/** 网格摆放，每格一条，按格宽缩放 */
function grid(items: { sp: Lite; name: string; len?: number; pose?: Partial<FishPose>; gold?: boolean; k?: number; up?: number }[], cols: number, yaw = num('yaw', Math.PI / 2 + 0.42)) {
  const W = innerWidth, H = innerHeight, rows = Math.ceil(items.length / cols), D = 40, vh = 2 * D * Math.tan((11 * Math.PI) / 180), vw = (vh * W) / H, cw = vw / cols, ch = vh / rows; cam(D, 22);
  items.forEach((it, i) => { const c = i % cols, r = Math.floor(i / cols), len = it.len ?? 1, v = createFish(it.sp, len, { detail: detail ?? 1, gold: it.gold }), h = new THREE.Group(), k = (Math.min(cw, ch * 2.1) * 0.86 * (it.k ?? 1)) / len; h.scale.setScalar(k); h.add(v.object); h.position.set((c + 0.5) * cw - vw / 2, Y + vh / 2 - (r + 0.5) * ch + (it.up ?? 0) * ch, 0); h.rotation.set(num('pitch', 0.1), yaw, 0, 'YXZ'); engine.scene.add(h); list.push({ v, p: { speed: Math.sqrt(len) * num('speed', 1), turn: 0, ...it.pose } }); label(it.name, ((c + 0.5) * W) / cols, ((r + 1) * H) / rows - 16); });
}
if (view === 'plans') grid(ALL_PLANS.map((n) => ({ sp: demo(n), name: n, k: n === 'jelly' || n === 'horse' ? 0.62 : n === 'disc' || n === 'sunfish' ? 0.7 : n === 'ray' ? 0.85 : 1 })).slice(num('from', 0), num('to', 26)), num('cols', 6));
else if (view === 'patterns') grid(ALL_PATTERNS.map((n) => ({ sp: demoPattern(n, (P.get('body') ?? 'slab') as BodyPlan), name: n, k: 0.9 })), 5);
else if (view === 'extras') grid(ALL_EXTRAS.map((n) => ({ sp: demoExtra(n), name: n, k: 0.86 })).slice(num('from', 0), num('to', 25)), num('cols', 5));
else if (view === 'data') { const ids = (P.get('ids') ?? '').split(',').filter(Boolean), l = ids.length ? ids.map((i) => SPECIES.find((s) => s.id === i)!).filter(Boolean) : SPECIES.filter((s) => !P.has('rg') || s.regions[0] === P.get('rg')); grid(l.slice(num('from', 0), num('to', 30)).map((s) => ({ sp: s, name: s.name + ' ' + s.look.body, len: s.len[1], k: 0.9, gold: P.has('gold') })), num('cols', 5)); }
else if (view === 'anim') { const sp = P.has('sp') ? SPECIES.find((s) => s.id === P.get('sp'))! : demo((P.get('body') ?? 'fusiform') as BodyPlan), an = (P.get('anim') ?? 'dash') as FishAnim, n = num('n', 10), L = sp.look.body && P.has('len') ? num('len', 1) : 1; grid(Array.from({ length: n }, (_, i) => ({ sp, name: `${an} ${(i * num('step', 0.12)).toFixed(2)}s`, len: L, k: 0.8, pose: { anim: an, limp: num('limp', 0), hurt: num('hurt', 0) } })), num('cols', 5)); }
else if (view === 'school') { cam(num('d', 9), 40); const sp = SPECIES.find((s) => s.id === (P.get('sp') ?? 'sardine'))!, s = createSchool(sp, num('n', 220), num('rad', 1.6), 3); s.center.set(0, Y, 0); s.scatter = num('scatter', 0); engine.scene.add(s.object); b.onFrame((f) => s.update(f)); }
else if (view === 'scale') { const T = SPECIES.find((s) => s.id === 'gulliver')!, s = SPECIES.find((x) => x.id === 'sardine')!, big = createFish(T, 25, { detail: 2 }), sm = createFish(s, 0.18, { detail: 1 }); cam(num('d', 27), 36); engine.camera.position.x = num('cx', 6); engine.camera.lookAt(num('lx', 0), Y, 0); big.object.position.set(0, Y, 0); big.object.rotation.set(0, num('yaw', Math.PI / 2 + 0.5), 0); const e = engine.camera, q = new THREE.Vector3(-0.18, -0.1, -1.1).applyMatrix4(e.matrixWorld); e.updateMatrixWorld(); q.set(-0.2, -0.1, -1.6).applyMatrix4(e.matrixWorld); sm.object.position.copy(q); sm.object.rotation.set(0, Math.PI / 2 + 0.3, 0); engine.camera.near = 0.1; engine.camera.updateProjectionMatrix(); engine.scene.add(big.object, sm.object); list.push({ v: big, p: { speed: 3, turn: 0, jaw: num('jaw', 0.35) } }, { v: sm, p: { speed: 0.5, turn: 0 } }); }
else if (view === 'portrait') { document.body.style.background = '#12202c'; document.querySelector('canvas')!.style.display = 'none'; const ids = (P.get('ids') ?? '').split(',').filter(Boolean), l: Lite[] = ids.length ? ids.map((i) => SPECIES.find((s) => s.id === i)!) : P.has('demo') ? ALL_PLANS.map(demo) : SPECIES.slice(num('from', 0), num('to', 10)), w = num('pw', 180), h = num('ph', 120), t0 = performance.now(); for (const s of l) { const i = new Image(); i.title = s.id; i.src = portrait(s, w, h, { bg: P.has('bg'), shadow: P.has('shadow'), gold: P.has('gold') }); i.style.cssText = `width:${w}px;height:${h}px;display:block`; const b = document.createElement('div'), t = document.createElement('span'); b.style.cssText = `float:left;margin:2px;position:relative;background:${['#0e6f86', '#f3efe6', '#3a2a6b', '#ff8f6b'][num('card', 0)]}`; t.textContent = s.id; t.style.cssText = 'position:absolute;left:4px;bottom:1px;font:600 11px sans-serif;color:#fff;text-shadow:0 0 3px #000'; b.append(i, t); document.body.append(b); } (globalThis as unknown as Record<string, number>).__ms = (performance.now() - t0) / l.length; }
else {
  const sp: Lite = P.has('sp') ? SPECIES.find((s) => s.id === P.get('sp'))! : P.has('ex') ? demoExtra(P.get('ex') as never) : P.has('pat') ? demoPattern(P.get('pat') as never, (P.get('body') ?? 'slab') as BodyPlan) : demo((P.get('body') ?? 'fusiform') as BodyPlan), len = num('len', 1), v = createFish(sp, len, { gold: P.has('gold'), detail: detail ?? 2 }); cam(num('d', 3.1) * len);
  if (P.has('zx')) { engine.camera.position.set(num('zx', 0) * len, Y + num('zy', 0) * len, num('zz', 1) * len); engine.camera.lookAt(num('tx', 0) * len, Y + num('ty', 0) * len, num('tz', 0) * len); }
  v.object.position.y = Y; v.object.rotation.set(num('pitch', 0), num('yaw', Math.PI / 2 + 0.45), num('roll', 0), 'YXZ'); engine.scene.add(v.object); engine.setShadowFocus(0, Y, 0, len); for (const s of (P.get('fx') ?? '').split(',').filter(Boolean)) { const [k, x] = s.split(':'); v.setFx(k as 'ice' & never, Number(x ?? 1)); }
  list.push({ v, p: { speed: num('speed', 1) * Math.sqrt(len), turn: num('turn', 0), jaw: num('jaw', 0), limp: num('limp', 0), hurt: num('hurt', 0), anim: (P.get('anim') ?? undefined) as FishAnim | undefined } });
}
let n = 0; const at = num('at', 0), warm = num('warm', view === 'anim' ? 0 : 20);
b.onFrame((f) => { // 首帧先把动作推进到要看的时刻；anim 视图每格错开 step 秒
  for (let i = 0; i < list.length; i++) { const { v, p } = list[i]; if (n === 0) { const T = view === 'anim' ? i * num('step', 0.12) + at : at, N = Math.round(T * 60); const w = { ...p, anim: undefined }; for (let k = 0; k < (view === 'anim' ? 60 : warm); k++) v.update({ ...f, dt: 1 / 60 }, w); for (let k = 0; k < N; k++) v.update({ ...f, dt: 1 / 60 }, p); if (view === 'anim') continue; } v.update(view === 'anim' ? { ...f, dt: 0 } : f, p); }
  n++;
});
(globalThis as unknown as Record<string, unknown>).__fish = list;
b.ready();
