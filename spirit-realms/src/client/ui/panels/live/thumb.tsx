/** 建筑缩略图：借头像工作台逐个渲染真实模型，按编号缓存 */
import { useEffect, useState } from 'preact/hooks';
import * as THREE from 'three';
import type { BuildingDef, Element } from '../../../../shared/types';
import { getBuilding } from '../../../../shared/data';
import { queueShot, snapshot } from '../../../render/portrait';
import { createProp, view } from '../../../render/models/props';
import { shapeIcon } from '../../../render/icons';

const TINT: Record<BuildingDef['cat'], Element> = { struct: 'rock', station: 'fire', farm: 'wood', ranch: 'wind', spirit: 'light', portal: 'shadow', decor: 'water' };
const done = new Map<string, string>(), box = new THREE.Box3(), c = new THREE.Vector3(), v = new THREE.Vector3(); let stage: THREE.Group | null = null;
/** 设施类建筑给出运转中的样子，画面更有生气 */
const DATA: Record<string, unknown> = { station: { queue: [], out: [], on: true, speed: 1 }, pillar: {}, runepillar: {}, ranch: { out: [], beasts: [] }, nest: {}, chest: { n: 0 }, trough: { feed: [] }, plot: {}, sign: { text: '' }, door: { open: false } };
export const bldPortrait = (id: string): Promise<string> => queueShot('bld:' + id, () => {
  const d = getBuilding(id)!, g = stage ??= new THREE.Group(), p = createProp({ id: -9000 - id.length, k: 'bld', x: 0, y: 0, z: 0, rot: 0, def: id, hp: d.hp, maxHp: d.hp, data: (DATA[d.func.t] ?? {}) as Record<string, unknown> }), was = view.cam;
  try {
    p.root.position.set(0, 0, 0); g.add(p.root);
    const shot = () => snapshot(g, TINT[d.cat], cam => { const flat = d.size[1] < .6, yaw = .62, pitch = flat ? .62 : .3; box.min.set(-d.size[0] / 2, 0, -d.size[2] / 2); box.max.set(d.size[0] / 2, Math.max(.3, d.size[1]), d.size[2] / 2); box.getCenter(c); const half = Math.max(box.getSize(v).length() * .47, .5), D = half / Math.tan(cam.fov * Math.PI / 360); cam.near = D * .1; cam.far = D * 4; v.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)); cam.position.copy(c).addScaledVector(v, D * 1.02); cam.lookAt(c); view.cam = cam; });
    shot(); return shot();   // 首次渲染建立实例，第二次取图
  } finally { view.cam = was; g.remove(p.root); p.dispose(); }
}).then(u => { if (u) done.set(id, u); return u; });
/** 分类占位图标（模型未渲染完成时） */
const SH: Record<BuildingDef['cat'], [Parameters<typeof shapeIcon>[0], string, string]> = { struct: ['brick', '#a88858', '#d8c090'], station: ['hammer', '#8a8f98', '#c8a060'], farm: ['grain', '#c8a040', '#f0d878'], ranch: ['wool', '#d8d0c0', '#ffffff'], spirit: ['crystal', '#58c8a0', '#c8ffe8'], portal: ['orb', '#7858c8', '#c8a8ff'], decor: ['lantern', '#d9523a', '#f2cc6a'] };
export function BldPic({ id, size = 72 }: { id: string; size?: number }) {
  const [u, set] = useState(done.get(id) ?? ''); useEffect(() => { let on = true; const k = done.get(id); set(k ?? ''); if (!k) void bldPortrait(id).then(x => { if (on) set(x); }); return () => { on = false; }; }, [id]);
  const d = getBuilding(id), s = SH[d?.cat ?? 'decor']; return <span class="bldpic" style={{ width: size, height: size }}>{u ? <img src={u} alt="" draggable={false} /> : <img class="ph" src={shapeIcon(...s)} alt="" draggable={false} />}</span>;
}
