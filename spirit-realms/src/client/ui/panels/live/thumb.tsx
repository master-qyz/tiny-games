/** 建筑缩略图：借头像工作台逐个渲染真实模型。看得见的先出图，结果存入本机，下次直接取用；未出图时以线稿示意 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { Sticker } from '../../sticker';
import * as THREE from 'three';
import type { BuildingDef, Element } from '../../../../shared/types';
import { getBuilding } from '../../../../shared/data';
import { queueShot, snapshot } from '../../../render/portrait';
import { createProp, view } from '../../../render/models/props';
import { route } from '../../local';

const TINT: Record<BuildingDef['cat'], Element> = { struct: 'rock', station: 'fire', farm: 'wood', ranch: 'wind', spirit: 'light', portal: 'shadow', decor: 'water' };
const done = new Map<string, string>(), box = new THREE.Box3(), c = new THREE.Vector3(), v = new THREE.Vector3(); let stage: THREE.Group | null = null;
/** 设施类建筑给出运转中的样子，画面更有生气 */
const DATA: Record<string, unknown> = { station: { queue: [], out: [], on: true, speed: 1 }, pillar: {}, runepillar: {}, ranch: { out: [], beasts: [] }, nest: {}, chest: { n: 0 }, trough: { feed: [] }, plot: {}, sign: { text: '' }, door: { open: false } };
const shoot = (id: string): Promise<string> => queueShot('bld:' + id, () => {
  const d = getBuilding(id)!, g = stage ??= new THREE.Group(), p = createProp({ id: -9000 - id.length, k: 'bld', x: 0, y: 0, z: 0, rot: 0, def: id, hp: d.hp, maxHp: d.hp, data: (DATA[d.func.t] ?? {}) as Record<string, unknown> }), was = view.cam;
  try {
    p.root.position.set(0, 0, 0); g.add(p.root);
    const shot = () => snapshot(g, TINT[d.cat], cam => { const flat = d.size[1] < .6, yaw = .62, pitch = flat ? .62 : .3; box.min.set(-d.size[0] / 2, 0, -d.size[2] / 2); box.max.set(d.size[0] / 2, Math.max(.3, d.size[1]), d.size[2] / 2); box.getCenter(c); const half = Math.max(box.getSize(v).length() * .47, .5), D = half / Math.tan(cam.fov * Math.PI / 360); cam.near = D * .1; cam.far = D * 4; v.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)); cam.position.copy(c).addScaledVector(v, D * 1.02); cam.lookAt(c); view.cam = cam; }, false, 0, true);
    shot(); return shot();   // 首次渲染建立实例，第二次取图
  } finally { view.cam = was; g.remove(p.root); p.dispose(); }
});

// ───── 存入本机：以构建产物的指纹为版本，换版即作废；开发时不留存 ─────
const VER = /-([\w-]{8})\.js/.exec(import.meta.url)?.[1] ?? ''; let store: IDBDatabase | null = null, loaded: Promise<void> | undefined;
const load = () => loaded ??= new Promise(ok => {
  if (!VER) return ok(); try {
    const r = indexedDB.open('spirit-realms-pics', 1); r.onupgradeneeded = () => r.result.createObjectStore('p'); r.onerror = () => ok(); r.onsuccess = () => {
      store = r.result; const c = store.transaction('p', 'readwrite').objectStore('p').openCursor(); c.onerror = () => ok(); c.onsuccess = () => { const k = c.result; if (!k) return ok(); const [v, id] = String(k.key).split(':'); if (v === VER) done.set(id, k.value); else k.delete(); k.continue(); };
    };
  } catch { ok(); }
});
const keep = (id: string, u: string) => { try { store?.transaction('p', 'readwrite').objectStore('p').put(u, `${VER}:${id}`); } catch { /* 存不下就算了 */ } };

// ───── 出图次序：正看着的 2 > 已挂上但在视野外的 1 > 预备 0（只在开着面板时进行，免得行走时掉帧） ─────
const want = new Map<string, number>(), wait = new Map<string, Set<(u: string) => void>>(); let busy = false;
async function pump() {
  if (busy) return; busy = true; await load();
  for (const [id, l] of wait) { const u = done.get(id); if (u) l.forEach(f => f(u)); }
  for (;;) {
    let id = '', top = -1; for (const [k, p] of want) if (done.has(k)) want.delete(k); else if (p > top) { top = p; id = k; } if (top < 0 || (!top && !route.peek())) break; want.delete(id);
    const u = await shoot(id); if (!u) continue; done.set(id, u); keep(id, u); wait.get(id)?.forEach(f => f(u));
  } busy = false;
}
const ask = (id: string, p: number) => { if (done.has(id)) return; want.set(id, p); void pump(); };
/** 预备一批缩略图：排在所有可见的之后 */
export const prewarm = (ids: string[]) => { for (const id of ids) if (!want.has(id)) ask(id, 0); };
const eye = new IntersectionObserver(l => { for (const e of l) { const id = (e.target as HTMLElement).dataset.b!; if (wait.has(id)) ask(id, e.isIntersecting ? 2 : 1); } });

/** 线稿：按真实尺寸画出轴测轮廓，不同建筑一眼可分 */
const INK: Record<BuildingDef['cat'], string> = { struct: '#d8b078', station: '#e6bd63', farm: '#c2cc62', ranch: '#e4d6b4', spirit: '#74d3a4', portal: '#b6a4ff', decor: '#f2a988' };
function Sketch({ d }: { d: BuildingDef }) {
  const [w, h, l] = d.size, k = 76 / Math.max((w + l) * .87, h + (w + l) * .5, 1.6), cy = 50 + h * k / 2, X = (x: number, z: number) => 50 + (x - z) * .87 * k, Y = (x: number, y: number, z: number) => cy + ((x + z) * .5 - y) * k, a = w / 2, c = l / 2, P = (...q: [number, number, number][]) => q.map(([x, y, z]) => `${X(x, z).toFixed(1)} ${Y(x, y, z).toFixed(1)}`).join('L'), f: [string, number][] = [];
  if (d.id.startsWith('roof')) f.push([P([-a, 0, c], [a, 0, c], [a, h, 0], [-a, h, 0]), .3], [P([a, 0, c], [a, 0, -c], [a, h, 0]), .14]);
  else if (d.id.startsWith('stairs')) for (let i = 0, n = 5; i < n; i++) { const z = c - i * l / n, y = i * h / n, y2 = y + h / n, z2 = z - l / n; f.push([P([-a, y, z], [a, y, z], [a, y2, z], [-a, y2, z]), .22], [P([-a, y2, z], [a, y2, z], [a, y2, z2], [-a, y2, z2]), .4], [P([a, 0, z], [a, 0, z2], [a, y2, z2], [a, y2, z]), .1]); }
  else { f.push([P([-a, 0, c], [a, 0, c], [a, h, c], [-a, h, c]), .22], [P([a, 0, c], [a, 0, -c], [a, h, -c], [a, h, c]), .1], [P([-a, h, c], [a, h, c], [a, h, -c], [-a, h, -c]), .38]);
    const u = a * .5; if (d.func.t === 'door') f.push([P([-u, 0, c], [u, 0, c], [u, h * .76, c], [-u, h * .76, c]), .3]); else if (d.id.startsWith('window')) f.push([P([-u, h * .36, c], [u, h * .36, c], [u, h * .74, c], [-u, h * .74, c]), 0], [P([0, h * .36, c], [0, h * .74, c]), 0]); else if (d.id.startsWith('fence')) for (let i = 1; i < 5; i++) f.push([P([-a + i * w / 5, 0, c], [-a + i * w / 5, h, c]), 0]); else if (d.func.t === 'chest') f.push([P([-a, h * .62, c], [a, h * .62, c], [a, h * .62, -c]), 0]); }
  return <svg class="ph" viewBox="0 0 100 100" aria-hidden="true" stroke={INK[d.cat]} fill={INK[d.cat]} stroke-width="1.6" stroke-linejoin="round">{f.map(([q, o], i) => <path key={i} d={`M${q}${o ? 'Z' : ''}`} fill-opacity={o} />)}</svg>;
}
export function BldPic({ id, size = 72 }: { id: string; size?: number }) {
  const [u, set] = useState(done.get(id) ?? ''), at = useRef<HTMLSpanElement>(null), d = getBuilding(id);
  useEffect(() => {
    const hit = done.get(id); set(hit ?? ''); if (hit || !d) return; const f = (x: string) => set(x), l = wait.get(id) ?? new Set(), e = at.current!; wait.set(id, l.add(f)); eye.observe(e);
    return () => { eye.unobserve(e); l.delete(f); if (!l.size) { wait.delete(id); if (want.has(id)) want.set(id, 0); } };
  }, [id]);
  return <span class="bldpic" ref={at} data-b={id} style={{ width: size, height: size }}>{u ? <Sticker src={u} size={size} /> : d && <Sketch d={d} />}</span>;
}
