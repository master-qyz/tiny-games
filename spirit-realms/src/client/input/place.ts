/** 建造与拆除模式：预览、吸附、连放、升降、吸管 */
import * as THREE from 'three';
import type { Ctx } from '../contract';
import type { BuildingDef } from '../../shared/types';
import { BUILD_REACH, canPlace, envFromViews, footprint, overheadSpot, quarterOf, snapBuilding, wallBetween, type BuildEnv, type Placement } from '../../shared/building';
import { getBuilding } from '../../shared/data';
import { WALL_H } from '../../shared/constants';
import { createGhost, type Ghost } from '../render/models/props';
import type { Aimer } from './aim';
import { castTerrain, rayCol } from './ray';

/** 预览模型；失败时退回线框 */
const makeGhost = (id: string): Ghost | null => { try { return createGhost(id); } catch (e) { console.warn('[ghost]', e); return null; } };
const GOOD = new THREE.Color('#8ff0bc'), BAD = new THREE.Color('#ff7a5c'), WARN = new THREE.Color('#ffd76a');
const GRID_FS = `varying vec3 w; uniform vec3 c; uniform vec3 at; void main(){ vec2 g = abs( fract( w.xz / 2. - .5 ) - .5 ) * 2.; float l = 1. - smoothstep( .0, .05, min( g.x, g.y ) ); float r = length( w.xz - at.xz ); float a = l * smoothstep( 7., 1.5, r ) * .5; if( a < .01 ) discard; gl_FragColor = vec4( c, a );
#include <colorspace_fragment>
}`;
export class Builder {
  def: BuildingDef | null = null; demolish = false; rot = 0; lift = 0; ok = false; why?: string; at: Placement | null = null; /** 拆除模式指向的建筑 */ hot = 0;
  private g = new THREE.Group(); private ghost: Ghost | null = null; private box: THREE.LineSegments; private fill: THREE.Mesh; private grid: THREE.Mesh; private env: BuildEnv | null = null; private envT = 0; private lastKey = ''; /** 本次长按只连拆同一种建筑，免得误伤旁边的箱子 */ private lastDef = ''; private from = { x: 0, y: 0, z: 0 }; private sm = new THREE.Vector3(); private fresh = true;
  constructor(private c: Ctx) {
    const b = new THREE.BoxGeometry(1, 1, 1); this.box = new THREE.LineSegments(new THREE.EdgesGeometry(b), new THREE.LineBasicMaterial({ transparent: true, opacity: 0.95, toneMapped: false, fog: false })); this.fill = new THREE.Mesh(b, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.16, depthWrite: false, toneMapped: false, fog: false }));
    const p = new THREE.PlaneGeometry(16, 16); p.rotateX(-Math.PI / 2); this.grid = new THREE.Mesh(p, new THREE.ShaderMaterial({ vertexShader: 'varying vec3 w; void main(){ vec4 p = modelMatrix * vec4( position, 1. ); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }', fragmentShader: GRID_FS, uniforms: { c: { value: GOOD.clone() }, at: { value: new THREE.Vector3() } }, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.box.renderOrder = 7; this.fill.renderOrder = 6; this.grid.renderOrder = 5; this.grid.frustumCulled = false; this.g.add(this.box, this.fill, this.grid); this.g.visible = false; c.engine.scene.add(this.g);
  }
  get active() { return !!this.def || this.demolish; }
  /** 工坊、灵枢柱、床、箱子这类多半只要一座：落成即收手，按住 Shift 可连放 */
  get single() { const d = this.def; return !!d && d.snap === 'top' && !['decor', 'light', 'plot'].includes(d.func.t); }
  start(id: string | null) {
    this.ghost?.root.removeFromParent(); this.ghost?.dispose(); this.ghost = null; this.def = null; this.demolish = false; this.at = null; this.hot = 0; this.ok = false; this.why = undefined; this.g.visible = false; this.lastKey = ''; this.fresh = true; this.turned = false; if (!id) return;
    if (id === 'demolish') { this.demolish = true; return; } const d = getBuilding(id); if (!d) return; this.def = d; this.lift = 0; this.ghost = makeGhost(id); if (this.ghost) this.g.add(this.ghost.root);
  }
  /** 亲手转过就不再替玩家挑屋顶朝向 */ private turned = false;
  turn(n: number) { this.turned = true; this.rot = ((this.rot + n) % 4 + 4) % 4; }
  raise(n: number) { this.lift = Math.max(-2, Math.min(4, this.lift + n)); }
  /** 指向的建筑（包括无碰撞的地毯、挂饰） */
  private pickBld(a: Aimer): number { let best = a.hitDist + 0.6, id = 0; for (const e of this.c.store.ents.values()) { if (e.v.k !== 'bld') continue; const d = getBuilding(e.v.def ?? ''); if (!d || Math.abs(e.x - a.o.x) > 45 || Math.abs(e.z - a.o.z) > 45) continue; const [hx, hz] = footprint(d, quarterOf(e.v.rot)); BOX.x = e.x; BOX.z = e.z; BOX.hx = hx; BOX.hz = hz; BOX.y0 = e.y; BOX.y1 = e.y + Math.max(0.1, d.size[1]); const t = rayCol(BOX, a.o.x, a.o.y, a.o.z, a.d.x, a.d.y, a.d.z, best); if (t > 0.05 && t < best) { best = t; id = e.id; } } return id; }
  eyedrop(a: Aimer): string | null { const e = this.c.store.ents.get(this.pickBld(a)); if (!e) return null; this.rot = quarterOf(e.v.rot); return e.v.def ?? null; }
  update(dt: number, a: Aimer) {
    const s = this.c.store, w = s.info; if (!w || !this.active) return; const me = s.me;
    if (this.demolish) {
      this.hot = this.pickBld(a); const e = s.ents.get(this.hot), d = e && getBuilding(e.v.def ?? ''); this.g.visible = !!d; this.grid.visible = false; if (!e || !d) { this.ok = false; this.why = '对准要拆除的建筑'; return; }
      const far = Math.hypot(e.x - me.x, e.z - me.z) > BUILD_REACH; this.ok = !e.v.data?.world && !far; this.why = e.v.data?.world ? '这是天地所成，拆不得' : far ? '距离太远' : `拆除「${d.name}」，返还部分材料`; this.shape(d, e.x, e.y, e.z, e.v.rot, this.ok ? BAD : WARN); return;
    }
    const d = this.def!; if ((this.envT -= dt) <= 0 || !this.env) { this.envT = 0.2; this.env = envFromViews(w.terrain, this.views(), !!s.realm.value); }
    let { x, y, z } = a.p; const r = BUILD_REACH - 0.6, dx = x - me.x, dz = z - me.z, l = Math.hypot(dx, dz);   // 超出距离时沿水平方向收回，并取该处地面
    if (l > r) { x = me.x + dx / l * r; z = me.z + dz / l * r; const g = castTerrain(w.terrain, x, me.y + 12, z, 0, -1, 0, 60, true); y = g < 0 ? me.y : me.y + 12 - g; }
    if (d.snap === 'free' || d.snap === 'top') { const f = Math.max(0.2, Math.max(d.size[0], d.size[2]) / 2 - 0.3), k = Math.hypot(x - me.x, z - me.z) || 1; if (k < f + 0.9) { x = me.x + (x - me.x) / k * (f + 0.9); z = me.z + (z - me.z) / k * (f + 0.9); } }
    // 从屋外指着墙、在屋里指着地面，都把顶盖到墙围着的那一格
    y += this.lift * WALL_H; const up = this.lift ? null : overheadSpot(d, x, y, z, this.env, this.rot); let p = up ? snapBuilding(d, up.x, up.y, up.z, this.turned ? this.rot : up.rot, this.env) : snapBuilding(d, x, y, z, this.rot, this.env); this.from.x = me.x; this.from.y = me.y; this.from.z = me.z; let c = canPlace(d, p, this.env, this.from); if (up && !c.ok) { const q = snapBuilding(d, x, y, z, this.rot, this.env), e = canPlace(d, q, this.env, this.from); if (e.ok) { p = q; c = e; } }
    if (!c.ok && this.lift === 0 && c.why?.includes('重叠')) for (const up of [d.size[1], WALL_H, WALL_H * 2]) { const q = snapBuilding(d, x, p.y + up, z, this.rot, this.env); if (Math.abs(q.y - p.y) < 0.1) continue; const e = canPlace(d, q, this.env, this.from); if (e.ok) { p = q; c = e; break; } }
    // 屋里地方小，准星多半落在墙上：在所指之处附近另找一块不嵌墙、不隔墙的空地
    if (d.snap === 'top') { const Y = me.y + 0.8, wall = wallBetween(this.env, me.x, me.z, p.x, p.z, Y); if (wall || (!c.ok && c.why?.includes('重叠'))) { let bd = 9; for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) { const ex = a.p.x + i * 0.5, ez = a.p.z + j * 0.5, k = Math.hypot(ex - a.p.x, ez - a.p.z); if (k >= bd) continue; const q = snapBuilding(d, ex, wall ? me.y : y, ez, this.rot, this.env), e = canPlace(d, q, this.env, this.from); if (!e.ok || wallBetween(this.env, me.x, me.z, q.x, q.z, Y)) continue; bd = k; p = q; c = e; } if (bd === 9 && wall) c = { ok: false, why: '隔着墙放不过去，换个方向' }; } }
    this.at = p; this.ok = c.ok; this.why = c.why ?? this.lack(d); this.shape(d, p.x, p.y, p.z, p.rot * Math.PI / 2, !c.ok ? BAD : this.why ? WARN : GOOD);
    this.grid.visible = d.snap === 'grid' || d.snap === 'edge'; if (this.grid.visible) { const gy = Math.max(p.y + (d.snap === 'grid' && d.size[1] < 1 ? d.size[1] : 0), p.y) + 0.05, u = (this.grid.material as THREE.ShaderMaterial).uniforms; this.grid.position.set(p.x, gy, p.z); u.at.value.set(p.x, gy, p.z); u.c.value.copy(c.ok ? GOOD : BAD); }
  }
  /** 材料提示：附近没有储物箱时仅凭背包判断 */
  private lack(d: BuildingDef): string | undefined {
    const s = this.c.store; for (const e of s.ents.values()) if (e.v.k === 'bld' && getBuilding(e.v.def ?? '')?.func.t === 'chest' && Math.hypot(e.x - s.me.x, e.z - s.me.z) < BUILD_REACH) return undefined;
    for (const q of d.cost) { let n = 0; for (const b of s.bag.value) if (b?.id === q.id) n += b.n; if (n < q.n) return '背包材料不足'; } return undefined;
  }
  private *views() { for (const e of this.c.store.ents.values()) { if (e.id === this.c.store.you) { YOU.x = this.c.store.me.x; YOU.y = this.c.store.me.y; YOU.z = this.c.store.me.z; yield { ...e.v, ...YOU }; } else yield e.v; } }
  private shape(d: BuildingDef, x: number, y: number, z: number, rot: number, col: THREE.Color) {
    const [w, h, l] = d.size, H = Math.max(0.12, h); this.g.visible = true; this.sm.set(x, y, z); if (this.fresh || this.demolish) this.box.position.copy(this.sm); this.fresh = false; const q = this.box.position.lerp(this.sm, 0.45); this.box.rotation.y = rot; this.box.scale.set(w + 0.05, H + 0.05, l + 0.05); q.y = y + H / 2;
    this.fill.position.copy(q); this.fill.rotation.y = rot; this.fill.scale.copy(this.box.scale); this.fill.visible = !this.ghost || this.demolish; if (this.ghost) { this.ghost.root.visible = !this.demolish; this.ghost.root.position.set(q.x, y, q.z); this.ghost.root.rotation.y = rot; this.ghost.set(col !== BAD); }
    (this.box.material as THREE.LineBasicMaterial).color.copy(col); (this.fill.material as THREE.MeshBasicMaterial).color.copy(col); (this.fill.material as THREE.MeshBasicMaterial).opacity = this.demolish ? 0.42 + 0.12 * Math.sin(this.c.engine.time.value * 7) : 0.16;
  }
  /** 执行放置/拆除；连放时同一格不重复发送 */
  commit(held: boolean): boolean {
    if (this.demolish) { if (!this.hot || !this.ok) return false; const k = 'd' + this.hot, def = this.c.store.ents.get(this.hot)?.v.def ?? ''; if (held && (k === this.lastKey || def !== this.lastDef)) return false; this.lastKey = k; this.lastDef = def; this.c.send({ c: 'demolish', id: this.hot }); return true; }
    const p = this.at, d = this.def; if (!p || !d) return false; const k = `${p.x},${p.z},${p.rot}`;   // 不看高度：刚落成的那块会把虚影顶高一层，按住不放便会原地一层层叠上去
    if (held && (k === this.lastKey || !this.ok)) return false; if (!this.ok) { if (this.why) this.c.ui.toast(this.why, 'bad'); return false; }
    this.lastKey = k; this.envT = 0; this.c.send({ c: 'build', bld: d.id, x: p.x, y: p.y, z: p.z, rot: p.rot }); return true;
  }
  dispose() { this.start(null); this.g.removeFromParent(); this.box.geometry.dispose(); (this.box.material as THREE.Material).dispose(); this.fill.geometry.dispose(); (this.fill.material as THREE.Material).dispose(); this.grid.geometry.dispose(); (this.grid.material as THREE.Material).dispose(); }
}
const BOX = { t: 'box' as const, id: 0, x: 0, z: 0, hx: 0, hz: 0, y0: 0, y1: 0, walk: false }, YOU = { x: 0, y: 0, z: 0 };
