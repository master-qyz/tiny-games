/** 契符投掷：与服务器一致的抛物线预览、落点光圈、成功率估算 */
import * as THREE from 'three';
import type { Ctx } from '../contract';
import type { CEnt } from '../state';
import type { ItemDef, StatusId } from '../../shared/types';
import { getSpecies } from '../../shared/data';
import { captureChance } from '../../shared/formulas';
import { clamp, lerp } from '../../shared/math';
import { unitH, unitR } from './aim';

export const THROW_RANGE = 24;
const N = 26, CTRL: [StatusId, number][] = [['float', 0.2], ['sleep', 0.16], ['frozen', 0.13], ['charm', 0.14], ['stun', 0.08], ['timestop', 0.1], ['root', 0.05], ['fear', 0.03]];
/** 成功率估算（与模拟层 captureOdds 同式；精英与被动加成客户端不可见，故为近似值） */
export function odds(c: Ctx, e: CEnt, it: ItemDef): number {
  const v = e.v, sp = getSpecies(v.sp ?? ''); if (!sp) return 0; const me = c.store.ents.get(c.store.you), m = 1 + Math.max(-0.5, c.store.loadout.value?.stats.mods.capture ?? 0), mul = (it.talisman?.bonus ?? 1) * m;
  if (v.boss) return clamp(sp.capture.base * mul, 0.02, 0.98); let k = 0; for (const [id, n] of CTRL) if (v.st?.some(s => s[0] === id)) k = Math.max(k, n); if (v.mood === 'sleep') k = Math.max(k, 0.1);
  const p = c.store.me; if (v.mood !== 'angry' && v.mood !== 'flee' && Math.cos(Math.atan2(p.x - e.x, p.z - e.z) - e.rot) < -0.2) k += 0.1; if (me?.v.st?.some(s => s[0] === 'stealth')) k += 0.05;
  return captureChance(sp.capture.base * (v.mut ? 0.75 : 1), clamp(e.hpr, 0, 1), (v.lv ?? 1) - (c.store.profile.value?.lv ?? 1), mul, Math.min(0.3, k) + (+(v.data?.tame ?? 0)) / 400);
}
export class Arc {
  g = new THREE.Group(); private dots: THREE.InstancedMesh; private ring: THREE.Mesh; private inner: THREE.Mesh; private col = new THREE.Color(); private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private s = new THREE.Vector3(); private v = new THREE.Vector3(); private open = 0;
  constructor(private c: Ctx) {
    const mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, fog: false }); this.dots = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.055, 1), mat, N); this.dots.frustumCulled = false;
    const rm = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, depthTest: false, toneMapped: false, fog: false, side: THREE.DoubleSide, opacity: 0.9 }), a = new THREE.RingGeometry(0.9, 1, 48), b = new THREE.RingGeometry(0.62, 0.68, 4, 1); a.rotateX(-Math.PI / 2); b.rotateX(-Math.PI / 2);
    this.ring = new THREE.Mesh(a, rm); this.inner = new THREE.Mesh(b, rm); this.ring.renderOrder = this.inner.renderOrder = 6; this.g.add(this.dots, this.ring, this.inner); this.g.visible = false; c.engine.scene.add(this.g);
  }
  hide() { this.g.visible = false; this.open = 0; }
  update(dt: number, aim: { x: number; y: number; z: number }, t: CEnt | null, chance: number | null) {
    const p = this.c.store.me; this.open = Math.min(1, this.open + dt * 7); let { x, y, z } = aim, d = Math.hypot(x - p.x, z - p.z); if (t) y = t.y + unitH(this.c, t) * 0.5; if (d > THROW_RANGE) { x = p.x + (x - p.x) * THROW_RANGE / d; z = p.z + (z - p.z) * THROW_RANGE / d; d = THROW_RANGE; y = this.c.store.info!.terrain.height(x, z); }
    this.col.set(chance === null ? '#f3ead3' : chance > 0.55 ? '#7fe6b0' : chance > 0.25 ? '#ffd76a' : '#ff8a66'); (this.dots.material as THREE.MeshBasicMaterial).color.copy(this.col); (this.ring.material as THREE.MeshBasicMaterial).color.copy(this.col);
    const h = Math.min(2.5, d * 0.14), time = this.c.engine.time.value; for (let i = 0; i < N; i++) { const k = ((i + (time * 2.4) % 1) / N) * this.open, s = 0.55 + 0.9 * Math.sin(Math.min(1, k) * Math.PI) * 0.6; this.v.set(lerp(p.x, x, k), lerp(p.y + 1.4, y, k) + Math.sin(k * Math.PI) * h, lerp(p.z, z, k)); this.dots.setMatrixAt(i, this.m.compose(this.v, this.q, this.s.setScalar(k < 0.06 ? 0 : s))); } this.dots.instanceMatrix.needsUpdate = true;
    const r = t ? Math.max(0.7, unitR(this.c, t) * 1.35) : 0.55, gy = t ? t.y : y; this.ring.position.set(x, gy + 0.07, z); this.inner.position.copy(this.ring.position); this.ring.scale.setScalar(r * (1 + 0.04 * Math.sin(time * 6))); this.inner.scale.setScalar(r); this.inner.rotation.y = time * 1.6; this.g.visible = true;
  }
  dispose() { this.g.removeFromParent(); this.dots.geometry.dispose(); (this.dots.material as THREE.Material).dispose(); this.dots.dispose(); this.ring.geometry.dispose(); this.inner.geometry.dispose(); (this.ring.material as THREE.Material).dispose(); }
}
/** 耕作提示：工具/播种作用格 */
export class CellCursor {
  m: THREE.Mesh; private mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, opacity: 0.85 });
  constructor(c: Ctx) { const s = new THREE.Shape(), h = new THREE.Path(), a = 0.5, b = 0.44; s.moveTo(-a, -a); s.lineTo(a, -a); s.lineTo(a, a); s.lineTo(-a, a); s.closePath(); h.moveTo(-b, -b); h.lineTo(-b, b); h.lineTo(b, b); h.lineTo(b, -b); h.closePath(); s.holes.push(h); const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); this.m = new THREE.Mesh(g, this.mat); this.m.visible = false; this.m.renderOrder = 5; c.engine.scene.add(this.m); }
  show(x: number, y: number, z: number, ok: boolean, size = 1) { this.m.visible = true; this.m.position.set(x, y + 0.06, z); this.m.scale.setScalar(size); this.mat.color.set(ok ? '#d9f7b8' : '#ff8a66'); }
  hide() { this.m.visible = false; }
  dispose() { this.m.removeFromParent(); this.m.geometry.dispose(); this.mat.dispose(); }
}
