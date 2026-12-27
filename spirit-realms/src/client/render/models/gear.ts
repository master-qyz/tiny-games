/** 幻化装备外观入口：灵兽 × 部位 → 装备模型。蓝图(几何体)按 部位:灵兽:异色 缓存共享 */
import * as THREE from 'three';
import type { ActiveSlot, WeaponType } from '../../../shared/types';
import type { AnimState, CreateGear } from '../../contract';
import { Rig, detail, type Blueprint } from './gear/mesh';
import { Inst, T, tick } from './gear/mat';
import { palette, type Pal } from './gear/motif';
import { WEAPON, WMETA, type Mk, type Mount, type WMeta } from './gear/weapon';
import { ARMOR } from './gear/armor';
import { WING, type WingMeta } from './gear/wing';
import { RELIC } from './gear/relic';
import { newEnv, rigAnims, type GearEnv } from './gear/anim';
import { Skel } from './human/rig';
import { SUIT_BONES } from './human/old';

export interface Piece { m: Mount; inst: Inst; act: (e: GearEnv) => void }
export interface GearModel { root: THREE.Object3D; slot: ActiveSlot; sp: string; kind: string; pal: Pal; pieces: Piece[]; meta?: WMeta; wing?: WingMeta; hide: string[]; update(dt: number, s: AnimState, e?: GearEnv): void; dissolve(k: number, edge?: THREE.Color): void; dispose(): void }
interface BP { parts: { m: Mount; bp: Blueprint }[]; refs: number; pal: Pal; hide: string[]; wing?: WingMeta }
const cache = new Map<string, BP>();
function blueprint(slot: ActiveSlot, sp: string, shiny: boolean): BP {
  const key = `${slot}:${sp}:${shiny ? 1 : 0}`, hit = cache.get(key); if (hit) { cache.delete(key); cache.set(key, hit); return hit; }
  const pal = palette(sp, shiny), parts: BP['parts'] = []; const o: BP = { parts, refs: 0, pal, hide: [] };
  const mk: Mk = { piece(m, f) { const b = new Rig(m === 'body' ? SUIT_BONES : undefined); f(b); parts.push({ m, bp: b.build() }); } };
  if (slot === 'weapon') detail(['ring', 'fist', 'umbrella', 'dagger'].includes(pal.sp.forms.weapon.kind) ? 0.72 : 0.92, () => WEAPON[sp]?.(mk, pal)); else if (slot === 'armor') o.hide = ARMOR(mk, pal); else if (slot === 'wing') o.wing = WING(mk, pal); else detail(0.9, () => RELIC(mk, pal));
  cache.set(key, o); let idle = 0; for (const c of cache.values()) if (!c.refs) idle++; for (const [k, c] of cache) { if (idle <= 28) break; if (!c.refs && c !== o) { for (const p of c.parts) { p.bp.solid?.dispose(); p.bp.glass?.dispose(); } cache.delete(k); idle--; } }
  return o;
}
/** 小件兵器穿在身上时放大：从身后的镜头距离也要一眼看清。只影响外观，判定在模拟层 */
const WORN: Partial<Record<WeaponType, number>> = { dagger: 1.5, ring: 1.45, gun: 1.5, fan: 1.4, sword: 1.18, lute: 1.1 };
const bigger = (m: WMeta, k: number): WMeta => ({ ...m, tip: m.tip * k, base: m.base * k, two: m.two && [m.two[0] * k, m.two[1] * k, m.two[2] * k] });
/** skel：人物骨架（护甲蒙皮）；不传则自带站姿骨架，便于单独陈列 */
export function createGearModel(slot: ActiveSlot, sp: string, shiny = false, skel?: Skel): GearModel {
  const B = blueprint(slot, sp, shiny), P = B.pal, kind = P.sp.forms[slot].kind, root = new THREE.Group(), own = !skel && slot === 'armor' ? new Skel() : null; B.refs++; if (own) root.add(own.root);
  const pieces: Piece[] = B.parts.map(({ m, bp }) => { const inst = new Inst(bp, { glow: P.glow, main: P.main, skel: m === 'body' ? (skel ?? own!) : undefined, radius: m === 'body' ? 1.6 : undefined }); root.add(inst.root); return { m, inst, act: rigAnims(inst) }; });
  const big = skel && slot === 'weapon' ? WORN[kind as WeaponType] ?? 1 : 1; if (big !== 1) for (const p of pieces) p.inst.root.scale.setScalar(big);
  if (!skel) for (const p of pieces) { const o = STAND[p.m]; if (o) p.inst.root.position.set(...o); }
  const env = newEnv(); let dead = false;
  return { root, slot, sp, kind, pal: P, pieces, meta: slot === 'weapon' ? bigger(WMETA[kind as WeaponType], big) : undefined, wing: B.wing, hide: B.hide,
    update(dt, s, e) { if (!e) { tick(); e = env; e.dt = dt; e.t = T.value; e.speed = s.speed; e.air = s.airborne ? 1 : 0; } for (const p of pieces) p.act(e); },
    dissolve(k, edge) { for (const p of pieces) p.inst.dissolve(k, edge); },
    dispose() { if (dead) return; dead = true; B.refs--; for (const p of pieces) p.inst.dispose(); own?.skeleton.dispose(); root.removeFromParent(); } };
}
/** 单独陈列时各部件的摆放 */
const STAND: Partial<Record<Mount, [number, number, number]>> = { handR: [-0.28, 0, 0], handL: [0.28, 0, 0], head: [0, 0.5, 0], footL: [0.14, -0.5, 0], footR: [-0.14, -0.5, 0], hips: [0, -0.2, 0] };
export const createGear: CreateGear = (slot, sp, shiny) => createGearModel(slot, sp, shiny);
