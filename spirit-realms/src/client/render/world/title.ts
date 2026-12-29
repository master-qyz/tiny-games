/** 标题场景：青岚界湖畔水榭，晨光里镜头缓缓环行；树木与灵兽取自各自的模型模块，缺失时只少了点缀 */
import * as THREE from 'three';
import { signal } from '@preact/signals';
import type { BeastModel, Ctx } from '../../contract';
import type { ActiveSlot } from '../../../shared/types';
import { ACTIVE_SLOTS } from '../../../shared/types';
import type { GearView } from '../../../shared/protocol';
import type { PlayerSave } from '../../../shared/types';
import { defaultAvatar } from '../../../shared/avatar';
import type { WorldInfo } from '../../state';
import { getLocal } from '../../net/saves';
import { getSpecies, mustWorld } from '../../../shared/data';
import { ELEMENT_INFO } from '../../../shared/data/elements';
import { Rng, smooth } from '../../../shared/math';
import { ColliderSet, collidersForSolids } from '../../../shared/physics';
import type { Solid } from '../../../shared/terrain';
import { stepTerrain } from '../../../shared/terrain';
import { createBeast } from '../models/beast';
import { createHuman, type HumanExt } from '../models/human';
import { createProp } from '../models/props';
import { BatchSet, Prop, kit } from '../models/props/batch';
import { type Geo as PropGeo, dark, lite, mix } from '../models/props/core';
import { ART } from './art';
import { Geo, type P3 } from './geo';
import { type Kit, M, MODELS, eave } from './models';
import { type Uni, retire } from './shared';
import { solidMaterial } from './solids';

type Look = PlayerSave['look'];

/** 主角站位：离岸向内几米、偏右几米。横屏让开左侧菜单，竖屏站在正中 */
const HERO = (wide: number): [number, number] => [-7 + 0.6 * (1 - wide), 4.1 - 0.5 * (1 - wide)];
const YAW = 0.66, D: [number, number] = [Math.sin(YAW), Math.cos(YAW)], R: [number, number] = [-Math.cos(YAW), Math.sin(YAW)], SEED = 1234;
interface Live { update?(dt: number, s: never): void; dispose(): void }
/** 标题上的化形演示：一只只灵兽走到幻灵师身边，当面化作灵装；一轮走完四件齐备，之后逐件换新 */
const CAST: [sp: string, slot: ActiveSlot, side: number][] = [['leafox', 'weapon', -1], ['galehawk', 'wing', 1], ['pebblehog', 'armor', -1], ['dewmoth', 'relic', 1], ['frostwyrm', 'weapon', -1], ['phoenixling', 'wing', 1], ['coralturtle', 'armor', -1], ['ninefox', 'relic', 1]];
/** 现身、化形、亮相各占的秒数 */
const COME = 2.1, TURN = 2.4, POSE = 2.3, BEAT = COME + TURN + POSE;
/** 正在演示的是谁、化成了哪一件；给标题界面写字 */
export const showcase = signal<{ sp: string; slot: ActiveSlot; done: boolean } | null>(null);
/** 桃树：虬曲老干，枝头一朵朵花云，云间留缝露出枝条，树下落英 */
const peach = (g: PropGeo, k: number) => {
  const q = new Rng(31 + k * 7), bark = '#6e4a40', deep = '#e0608e', mid = '#f79ac0', tip = '#ffe0ea';
  g.ring(5, i => { const l = 0.62 + (i % 2) * 0.24; g.tube([[0, 0.5, 0.14], [0, 0.16, 0.34], [0.08, -0.08, l]], 0.15, 0.04, bark, { c2: lite(bark, 0.1) }, 5); }, k);
  g.tube([[0, 0, 0], [0.26, 0.9, 0.12], [-0.1, 1.75, 0.26], [0.34, 2.6, 0.06]], 0.33, 0.15, bark, { c2: lite(bark, 0.14), n: 0.05, nf: 3 }, 8, 7);
  const C: [number, number, number, number][] = [[0.3, 3.75, 0, 1.12], [1.55, 3.3, 0.35, 0.86], [-1.35, 3.35, 0.25, 0.92], [0.35, 3.2, 1.45, 0.84], [0.15, 3.3, -1.4, 0.9], [2.3, 2.7, -0.35, 0.6], [-2.15, 2.75, -0.3, 0.66], [-0.75, 2.75, 1.75, 0.58], [1.25, 4.35, -0.55, 0.66], [-0.7, 4.3, -0.4, 0.74], [1.3, 2.75, -1.65, 0.56]];
  for (const [i, [x, y, z, r]] of C.entries()) {
    if (i && i < 8) g.tube([[0.1, 1.9 + (i % 3) * 0.22, 0.12], [x * 0.5, y - r * 1.05, z * 0.5], [x * 0.94, y - r * 0.35, z * 0.94]], 0.11, 0.035, dark(bark, 0.1), {}, 5);
    g.bush(r, mix(deep, mid, q.range(0.15, 0.6)), { p: [x, y, z], s: [1.12, 0.74, 1.12], c2: mix(mid, tip, q.range(0.55, 1)), nc: [x * 0.5, 2.6, z * 0.5], w: 0.03, g: 0.05, g2: 0.14 }, Math.round(20 + r * 14), 'round', 0.8);
  }
  for (let i = 0; i < 16; i++) { const a = i * 2.4, d = 0.7 + Math.sqrt(i / 16) * 2.4; g.fluff('round', [0.3 + Math.sin(a) * d * 1.05, 2.5 + (i % 4) * 0.62, Math.cos(a) * d], 0.36, mix(mid, tip, (i % 3) / 2), { nc: [0, 2.4, 0], w: 0.05, g: 0.12 }); }
};
const blossom = (to: THREE.Object3D, x: number, y: number, z: number, s: number, k: number): Live => { const p = new Prop(-3000 - Math.round(x * 10)); p.height = 5; p.r = 3.4; p.cull = 400; p.lodAt = 400; p.part(kit('title:peach:' + k, g => peach(g, k), { ao: 0.7 })); p.root.position.set(x, y, z); p.root.rotation.y = k * 2.2 + 0.5; p.root.scale.setScalar(s); to.add(p.root); return p; };
export class Title {
  info!: WorldInfo; focus = new THREE.Vector3(); time = 0.292; t = 0; group = new THREE.Group(); private live: Live[] = []; private mat: THREE.Material | null = null; private boat: THREE.Mesh | null = null; private look = new THREE.Vector3(); private base = new THREE.Vector3(); private beasts: { m: Live & { update(dt: number, s: never): void }; anim: string }[] = [];
  private hero: HumanExt | null = null; private guest: BeastModel | null = null; private worn: GearView = {}; private clock = 0; private act = -1; private stage: 'come' | 'turn' | 'pose' = 'come'; private wide = 1;
  constructor(private c: Ctx) {}
  /** 每次推进约 ms 毫秒，地形就绪后返回 true */
  prepare(ms: number): boolean {
    const def = mustWorld('verdant'), terrain = stepTerrain(def, SEED, 0, ms); if (!terrain) return false; const cols = new ColliderSet(); cols.add(...collidersForSolids(terrain)); this.info = { key: 'title', def, seed: SEED, tier: 0, terrain, cols, weather: 'clear' };
    let x = 10, z = 26; for (let d = 0; d < 40 && terrain.height(x, z) > 0.35; d++) { x += D[0] * 0.8; z += D[1] * 0.8; } this.base.set(x, 0, z); this.focus.set(x - D[0] * 5, terrain.height(x, z) + 4, z - D[1] * 5); return true;
  }
  /** 以岸线为原点：f 向湖心、r 向画面右侧 */
  private at(f: number, r: number): [number, number] { return [this.base.x + D[0] * f + R[0] * r, this.base.z + D[1] * f + R[1] * r]; }
  *dress(scene: THREE.Scene, uni: Uni): Generator<void> {
    const art = ART.verdant, T = this.info.terrain, g = new Geo(), r = new Rng(5), W = T.water ?? 0, mat = this.mat = solidMaterial(uni, art); scene.add(this.group); const kit: Kit = { art, world: 'verdant', gy: W, lean: 1, bob: false, lamp() {} }, ry = YAW;
    // 水榭
    const [px, pz] = this.at(8.5, 6.2), dk = W + 0.62; g.push(px, 0, pz, ry + 0.32); g.mat = M.stone; for (const a of [-1, 1]) for (const b of [-1, 1]) { g.col('#a8a694'); g.box(a * 2.1, W - 3, b * 2.1, 0.5, 3.5, 0.5, 0.05); } g.mat = M.wood; g.col(art.wood, 0.95); g.box(0, dk - 0.18, 0, 5.8, 0.2, 5.8, 0.04, true); for (let i = 0; i < 9; i++) { g.col(art.wood, r.range(1.0, 1.25)); g.box((i - 4) * 0.64, dk, 0, 0.6, 0.06, 5.7, 0.015); }
    for (const a of [-1, 1]) for (const b of [-1, 1]) { g.mat = M.wood; g.col('#c4553f'); g.lathe([[0.17, dk], [0.15, dk + 3.05]], 10, false, a * 2.1, b * 2.1); g.mat = M.stone; g.col('#d8d4c0'); g.lathe([[0.27, dk], [0.24, dk + 0.22]], 8, true, a * 2.1, b * 2.1); g.mat = M.metal; g.col('#e8bc5a'); g.lathe([[0.18, dk + 2.5], [0.2, dk + 2.56], [0.18, dk + 2.62]], 10, false, a * 2.1, b * 2.1); }
    g.mat = M.wood; for (const q of [-1, 1]) { g.col('#3f8f86'); g.box(0, dk + 2.72, q * 2.1, 4.6, 0.3, 0.2, 0.04, true).box(q * 2.1, dk + 2.72, 0, 0.2, 0.3, 4.6, 0.04, true); g.col('#c4553f'); if (q > 0) g.box(0, dk + 0.72, q * 2.5, 5, 0.09, 0.1, 0.02, true); g.box(q * 2.5, dk + 0.72, 0, 0.1, 0.09, 5, 0.02, true); for (let i = -4; i <= 4; i++) { if (q > 0) g.box(i * 0.6, dk, q * 2.5, 0.06, 0.74, 0.06, 0.01); g.box(q * 2.5, dk, i * 0.6, 0.06, 0.74, 0.06, 0.01); } }
    eave(g, 3.35, 3.35, dk + 3.05, 1.35, 0.95, art.roof[0], art.roof[1], 0.5, 5); g.mat = M.plaster; g.col('#f6ecd8'); g.box(0, dk + 3.85, 0, 2.3, 0.8, 2.3, 0.03); eave(g, 1.95, 1.95, dk + 4.6, 1.75, 0.75, art.roof[0], art.roof[1], 0.08, 4); g.mat = M.metal; g.col('#f0c668'); g.lathe([[0.16, dk + 6.2], [0.24, dk + 6.42], [0.08, dk + 6.62], [0.16, dk + 6.82], [0, dk + 7.3]], 8);
    for (const a of [-1, 1]) for (const b of [-1, 1]) { g.push(a * 3.25, dk + 2.95, b * 3.25); g.mat = M.glow; g.col('#ff9a5a', 1, 1); g.lathe([[0.08, -0.5], [0.24, -0.34], [0.25, -0.08], [0.1, 0.06]], 9); g.mat = M.wood; g.col('#e8bc5a'); g.lathe([[0.12, 0.05], [0.14, 0.1], [0.02, 0.2]], 7, true); g.mat = M.cloth; g.sway = 0.3; g.col('#d9604a'); g.sheet([-0.03, -1.05, 0], [0.03, -1.05, 0], [0.03, -0.5, 0], [-0.03, -0.5, 0]); g.sway = 0; g.pop(); } g.pop();
    // 曲桥：岸 → 水榭
    const pts = [this.at(-1.6, 1.2), this.at(2.2, 1.6), this.at(5, 4), [px - D[0] * 2.4, pz - D[1] * 2.4] as [number, number]]; for (let i = 0; i < 3; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az), a = Math.atan2(bx - ax, bz - az), n = Math.ceil(L / 0.44); g.push(ax, 0, az, a); g.mat = M.wood; for (let k = 0; k < n; k++) { g.col(art.wood, r.range(0.95, 1.25)); g.push(0, dk - 0.06, (k + 0.5) * L / n, r.range(-0.03, 0.03)); g.box(0, 0, 0, 1.7, 0.08, L / n - 0.04, 0.015); g.pop(); } for (const q of [-1, 1]) { g.col(art.wood, 0.7); g.box(q * 0.7, dk - 0.24, L / 2, 0.14, 0.18, L, 0.02, true); for (let k = 0; k <= 1; k++) { g.col('#c4553f'); g.box(q * 0.8, W - 2.5, k * L, 0.14, dk + 0.72 - W + 2.5, 0.14, 0.03); } g.box(q * 0.8, dk + 0.56, L / 2, 0.07, 0.07, L, 0.015, true); } g.pop(); }
    // 桃花：前景右侧一株探到画边，左右远处各一；花团与游戏里的树冠同一做法，瓣瓣分明
    for (const [f, rr, s, k] of [[-3.4, 9.6, 1.15, 0], [-5, -14, 1.3, 1], [3, 17, 1.6, 0]] as const) { yield; const [x, z] = this.at(f, rr); if (T.height(x, z) > 0.2) this.live.push(blossom(this.group, x, T.height(x, z) - 0.15, z, s, k)); }
    for (const [f, rr, m] of [[-2.2, -0.6, 'lantern_post'], [-1.4, -3.6, 'boulder'], [-4.4, 6.9, 'boulder']] as const) { const [x, z] = this.at(f, rr), y = T.height(x, z), s = { x, z, hx: m === 'boulder' ? 0.62 : 0.2, hz: m === 'boulder' ? 0.5 : 0.2, y0: y - 0.6, y1: y + (m === 'boulder' ? 0.75 : 2.9), model: m, seed: 3 } as Solid; g.push(x, 0, z); MODELS[m](g, s, new Rng(3), { ...kit, gy: y }); g.pop(); }
    // 荷灯
    for (let i = 0; i < 14; i++) { const [x, z] = this.at(r.range(5, 26), r.range(-13, 3)); if (T.height(x, z) > W - 0.4) continue; g.push(x, W + 0.05, z, r.next() * 6, r.range(0.7, 1.15)); g.mat = M.cloth; g.phase = r.next(); for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283, p = (o: number, d: number, y: number): P3 => [Math.sin(a + o) * d, y, Math.cos(a + o) * d]; g.mix('#ff9ac0', '#fff0f4', (k % 3) / 2); g.sheet([0, 0, 0], p(0.3, 0.24, 0.06), p(0, 0.42, 0.2), p(-0.3, 0.24, 0.06)); } g.mat = M.glow; g.col('#ffc87a', 1, 1); g.lathe([[0.09, 0.05], [0.11, 0.2], [0, 0.32]], 7); g.pop(); }
    const mesh = new THREE.Mesh(g.build(), mat); mesh.castShadow = mesh.receiveShadow = true; this.group.add(mesh); yield;
    // 乌篷船
    const b = new Geo(); b.mat = M.wood; const hull = (u: number, v: number): P3 => { const w = 0.72 * Math.pow(1 - u * u, 0.55) + 0.05; return [v * w, 0.42 - 0.62 * (1 - v * v) * (1 - u * u * 0.5) + u * u * u * u * 0.55, u * 2.7]; }; for (let i = 0; i < 12; i++) for (let j = 0; j < 6; j++) { const u0 = i / 6 - 1, u1 = (i + 1) / 6 - 1, v0 = j / 3 - 1, v1 = (j + 1) / 3 - 1; b.col('#7a5238', 0.8 + (j % 2) * 0.25); b.sheet(hull(u0, v0), hull(u0, v1), hull(u1, v1), hull(u1, v0)); } b.mat = M.tile; for (let i = 0; i < 7; i++) { const a0 = -1.45 + i / 7 * 2.9, a1 = -1.45 + (i + 1) / 7 * 2.9, p = (a: number, z: number): P3 => [Math.sin(a) * 0.72, 0.38 + Math.cos(a) * 0.85, z]; b.mix('#b89a62', '#8a6e42', i % 2); b.sheet(p(a0, -0.9), p(a1, -0.9), p(a1, 0.9), p(a0, 0.9)); } b.mat = M.wood; b.col('#6a4a34'); b.tube([[0, 0.7, 2.3], [0, 1.9, 2.45], [0, 1.95, 2.8]], 0.035, 5); b.mat = M.glow; b.col('#ffb05a', 1, 1); b.lathe([[0.06, 1.45], [0.17, 1.55], [0.17, 1.74], [0.06, 1.84]], 8, false, 0, 2.8);
    this.boat = new THREE.Mesh(b.build(), mat); const [bx, bz] = this.at(25, -8); this.boat.position.set(bx, W + 0.12, bz); this.boat.rotation.order = 'YXZ'; this.boat.rotation.y = YAW + 1.9; this.boat.castShadow = true; this.group.add(this.boat);
    yield; yield* this.guests();
  }
  private *guests(): Generator<void> {
    const T = this.info.terrain, r = new Rng(21), low = this.c.settings.quality.value === 'low'; let id = -1000; const node = function* (this: Title, def: string, n: number, d0: number, d1: number): Generator<void> { for (let i = 0, k = 0; k < n && i < n * 12; i++) { const a = r.next() * 6.283, d = r.range(d0, d1), x = this.base.x + Math.sin(a) * d, z = this.base.z + Math.cos(a) * d, y = T.height(x, z), f = (x - this.base.x) * D[0] + (z - this.base.z) * D[1], s = (x - this.base.x) * R[0] + (z - this.base.z) * R[1]; if (y < 0.6 || T.slope(x, z) > 0.55 || T.biome(x, z) === 'path' || (f < 9 && f > -26 && Math.abs(s) < 13)) continue; k++; const p = createProp({ id: id--, k: 'node', def, x, y, z, rot: r.next() * 6.283, scale: r.range(0.85, 1.25) }); this.group.add(p.root); this.live.push(p as Live); if (k % 8 === 0) yield; } }.bind(this);
    try { yield* node('tree_green', low ? 26 : 60, 14, 120); yield* node('tree_ancient', low ? 2 : 6, 24, 90); yield* node('rock_wind', 8, 12, 60); if (!low) yield* node('bush_berry', 14, 12, 60); } catch (e) { console.warn('[title] props', e); }
    for (const [sp, f, s, a, anim] of [['mossbun', -4.4, 1.2, 0.9, 'idle'], ['mossbun', -5.4, 0.2, 2.4, 'eat']] as const) { yield; try { const m = createBeast(sp), [x, z] = this.at(f, s); m.root.position.set(x, T.height(x, z), z); m.root.rotation.y = YAW + a; this.group.add(m.root); this.live.push(m as unknown as Live); this.beasts.push({ m: m as never, anim }); } catch { /* 该灵兽模型不可用 */ } }
    yield; try { const me = getLocal<{ look?: Look }>('id', {}).look, h = this.hero = createHuman(me?.av ? me : { hue: 160, hair: 0, skin: 0, robe: 0, av: defaultAvatar }) as HumanExt; h.root.rotation.y = YAW + Math.PI - 0.1; h.update(0.016, { anim: 'idle', speed: 0, t: 0 }); this.group.add(h.root); this.live.push(h as unknown as Live); } catch (e) { console.warn('[title] hero', e); }
  }
  /** 化形演示推进一帧 */
  private play(dt: number) {
    const h = this.hero; if (!h) return; const [hf, hr] = HERO(this.wide), [hx, hz] = this.at(hf, hr); h.root.position.set(hx, this.info.terrain.height(hx, hz), hz); this.clock += dt; const n = Math.floor(this.clock / BEAT), u = this.clock - n * BEAT, [sp, slot, side] = CAST[n % CAST.length], T = this.info.terrain;
    if (n !== this.act) { this.act = n; this.stage = 'come'; for (const q of ACTIVE_SLOTS) h.hold(q, false); this.guest?.dispose(); this.guest = null; try { const b = this.guest = createBeast(sp), [x, z] = this.at(hf + 0.1, hr + side * (0.8 + 0.35 * this.wide)); b.root.position.set(x, T.height(x, z), z); b.root.rotation.y = YAW + Math.PI + side * 0.5; b.root.scale.setScalar(Math.min(1, 1.3 / b.height)); this.group.add(b.root); } catch { /* 该灵兽模型不可用 */ } showcase.value = { sp, slot, done: false }; }
    if (this.stage === 'come' && u >= COME) { this.stage = 'turn'; this.worn = { ...this.worn, [slot]: sp }; h.setGear(this.worn); h.morphIn(slot, getSpecies(sp)?.element ?? 'light', true); }
    if (this.stage === 'turn' && u >= COME + TURN - 0.5) { this.stage = 'pose'; h.hold(slot, true); showcase.value = { sp, slot, done: true }; }
    const g = this.guest; if (g) { const k = u < 0.45 ? u / 0.45 : u > COME ? 1 - (u - COME) / 0.35 : 1; if (k <= 0) { g.dispose(); this.guest = null; } else { g.fade?.(k); if (k < 1) g.flash?.(ELEMENT_INFO[getSpecies(sp)?.element ?? 'light'].soft, 0.12); g.update(dt, { anim: 'idle', speed: 0, t: this.t }); } }
    const p = u - COME - TURN + 0.35, cast = p > 0 && p < 1.1 ? { anim: slot === 'weapon' ? 'slash' : slot === 'armor' ? 'guard' : 'raise', t: p, dur: 1.1 } as const : undefined; h.update(dt, { anim: cast ? 'attack' : 'idle', speed: 0, t: this.t, cast });
  }
  /** 推进镜头，返回渲染焦点 */
  update(dt: number, cam: THREE.PerspectiveCamera): THREE.Vector3 {
    this.t += dt; const t = this.t, wide = this.wide = smooth(0.75, 1.5, cam.aspect), yaw = YAW + 0.27 * wide + Math.sin(t * 0.055) * 0.045, dist = 13.1 + Math.sin(t * 0.041 + 1) * 0.45, h = 1.75 + Math.sin(t * 0.047) * 0.35 + 7 * Math.exp(-t * 0.55), [cx, cz] = this.at(1.5, 1.2 + 2.2 * (1 - wide));
    cam.position.set(cx - Math.sin(yaw) * dist, 0, cz - Math.cos(yaw) * dist); cam.position.y = Math.max(this.info.terrain.height(cam.position.x, cam.position.z) + 0.9, 0.9) + h; const sh = -0.8 + 1.6 * (1 - wide); this.look.set(cx + D[0] * 6 + R[0] * sh, 3.25 - 2.9 * (1 - wide) + h * 0.12, cz + D[1] * 6 + R[1] * sh); cam.lookAt(this.look);
    if (this.boat) { this.boat.position.y = 0.12 + Math.sin(t * 0.9) * 0.05; this.boat.rotation.z = Math.sin(t * 0.7) * 0.03; this.boat.rotation.x = Math.sin(t * 0.55 + 1) * 0.018; }
    for (const b of this.beasts) b.m.update(dt, { anim: b.anim, speed: 0, t } as never); this.play(dt); return this.focus;
  }
  dispose() { showcase.value = null; this.guest?.dispose(); this.guest = null; this.hero = null; this.group.removeFromParent(); for (const m of this.live) m.dispose(); this.live = []; this.beasts = []; BatchSet.drop(this.group); this.group.traverse(o => { if ((o as THREE.Mesh).material === this.mat) (o as THREE.Mesh).geometry.dispose(); }); retire(this.mat); this.mat = null; this.boat = null; }
}
