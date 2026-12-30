/** 建筑实例：外形 + 活动部件 + 运转/破损表现，屋顶自动接缝，以及建造预览 */
import * as THREE from 'three';
import type { EntView } from '../../../../shared/protocol';
import type { BuildingDef } from '../../../../shared/types';
import { getBuilding } from '../../../../shared/data';
import { ELEMENT_INFO } from '../../../../shared/data/elements';
import { Prop, kit, type Kit, type Part } from './batch';
import { env, lite, type Geo } from './core';
import type { Emitter } from './sprites';
import { C, LEAF, ROOFX, STRUCT } from './struct';
import { STATIONS, type B, type BDef } from './stations';
import { HOME } from './home';
import type { PropApi } from '../props';

const DEF = (id: string): BDef => STRUCT[id] ? { f: STRUCT[id], ao: id.startsWith('foundation') ? 0.6 : id.startsWith('roof') || id.startsWith('floor') || id.startsWith('stairs') ? 0 : 0.35 } : STATIONS[id] ?? HOME[id] ?? { f: g => g.box(1, 1, 1, C.plank) };
export const bldKit = (id: string): Kit => { const d = DEF(id); return kit('b:' + id, d.f, { ao: d.ao ?? 0.35, lo: true }); };
const mat = (id: string) => id.split('_')[1] as 'wood' | 'stone' | 'glass';
/** 碎屑颜色 */
const chips = (id: string): string[] => id.endsWith('_stone') || /lamp_stone|altar|statue|furnace|healer|monument|well|pillar/.test(id) ? [C.stone, C.stoneL, C.stoneD] : id.endsWith('_glass') || /jade|crystal|ice|star/.test(id) ? [C.jadeL, C.jade, '#ffffff'] : [C.plank, C.pale, C.beam];
/** 破损裂纹：按尺寸在四面散布的焦黑裂口与翘起碎片 */
/** 只有平整的墙面与台基才贴裂纹，其余建筑以焦痕与冒烟表现 */
const CRACK = /^(wall|window|door|foundation|post)_/;
const crackKit = (d: BuildingDef, lv: number) => kit(`crk:${d.size.join()}:${lv}`, g => { const [w, h, l] = d.size, n = lv * 5; for (let i = 0; i < n; i++) { const s = i % 4, r = (k: number) => ((Math.sin(i * 91.7 + k * 47.3 + w * 7 + h * 3) * 43758.5) % 1 + 1) % 1, y = h * (0.15 + 0.65 * r(1)), u = (r(2) - 0.5) * 0.8, f = s % 2 ? l : w, o = s % 2 ? w : l; if (f < 0.5) continue; g.at({ r: [0, s * Math.PI / 2, 0] }, () => g.at({ p: [u * f, y, o / 2 + 0.012], r: [0, 0, r(3) * 3] }, () => { g.ext([[0, 0], [0.09, 0.2], [0.03, 0.34], [0.14, 0.6], [-0.03, 0.36], [0.02, 0.2]], 0.012, '#2a1f1c', { s: 0.7 + r(4) * 0.6 }); })); } }, { ao: 0, cast: false });

const roofs = new Set<{ v: EntView; f: () => void }>(); let roofV = 0;
const Q = Math.PI / 2, near = (a: number, b: number) => Math.abs(a - b) < 0.35, turn = (r: number) => ((Math.round(r / Q) % 4) + 4) % 4;
export function bldProp(v: EntView): PropApi {
  const d = getBuilding(v.def ?? '') ?? getBuilding('workbench')!, id = d.id, p = new Prop(v.id), df = DEF(id), base = p.part(bldKit(id)), ticks: ((dt: number, t: number, k: number) => void)[] = [], refs: ((v: EntView) => void)[] = [], runs: Emitter[] = [];
  p.height = d.size[1]; p.r = Math.hypot(d.size[0], d.size[2]) / 2 + 0.6; p.cull = Math.max(d.size[1], d.size[0]) > 1.9 ? 185 : 110; p.lodAt = Math.max(...d.size) > 1.9 ? 42 : 26;
  const b: B = { p, v, d, on: false, k: 0, mk(i, f, at, r, s) { const x = p.part(kit('bp:' + i, f, { ao: 0 })); if (at || r || s) x.set(at ?? [0, 0, 0], r, s); return x; }, run(k, o) { const e = p.emit(k, o); e.set(false); runs.push(e); return e; }, tick: f => { ticks.push(f); }, ref: f => { refs.push(f); } };
  df.life?.(b);
  // ── 门扇 ──
  const lf = LEAF[id]; if (lf) { const leaf = p.part(kit('leaf:' + id, lf.f, { ao: 0.3, lo: true })); let o = (v.data as { open?: boolean } | undefined)?.open ? 1 : 0; const put = () => { const e = o * o * (3 - 2 * o); leaf.set(lf.p, [0, 1.85 * e, 0]); }; put(); ticks.push(dt => { const t = (b.v.data as { open?: boolean } | undefined)?.open ? 1 : 0; if (o !== t) { o = t > o ? Math.min(1, o + dt * 2.6) : Math.max(0, o - dt * 2.6); put(); } }); }
  // ── 屋顶接缝：相邻同向屋面省去山墙，对坡或孤坡生成正脊 ──
  if (id.startsWith('roof_')) {
    const X = ROOFX[mat(id)], m = mat(id), P: Record<string, Part> = {}; const has = (k: string, on: boolean, f: (g: Geo) => void, s: [number, number, number], x: number) => { if (on && !P[k]) P[k] = p.part(kit(`roof:${k.slice(0, -1)}:${m}`, f, { ao: 0, lo: true }), [x, 0, 0], [0, 0, 0], s); else if (!on && P[k]) { p.drop(P[k]); delete P[k]; } };
    const fix = () => { const r = b.v.rot, c = Math.cos(r), s = Math.sin(r), me = turn(r), at = (lx: number, lz: number, dy: number, rot?: number) => { const x = b.v.x + lx * c + lz * s, z = b.v.z - lx * s + lz * c; for (const q of roofs) if (near(q.v.x, x) && near(q.v.z, z) && near(q.v.y, b.v.y + dy) && (rot === undefined || turn(q.v.rot) === rot)) return true; return false; }; const L = at(-2, 0, 0, me), R = at(2, 0, 0, me), up = at(0, 2, 1.2, me), opp = at(0, 2, 0, (me + 2) % 4); has('gable+', !R, X.gable, [1, 1, 1], 0.94); has('gable-', !L, X.gable, [-1, 1, 1], -0.94); has('back0', !opp && !up, X.back, [1, 1, 1], 0); has('ridge0', !up && (!opp || me < 2), X.ridge, [1, 1, 1], 0); has('end+', !up && !R && (!opp || me < 2), X.end, [1, 1, 1], 1); has('end-', !up && !L && (!opp || me < 2), X.end, [-1, 1, 1], -1); };
    const e = { v, f: fix }; roofs.add(e); roofV++; let seen = -1; ticks.push(() => { if (seen !== roofV) { seen = roofV; e.v = b.v; fix(); } }); const od = p.onDispose; p.onDispose = () => { roofs.delete(e); roofV++; od?.(); };
  }
  // ── 破损 ──
  let lv = -1, crk: Part | undefined, smoke: Emitter | undefined; const wear = (h: number) => { const l = h < 0.35 ? 2 : h < 0.7 ? 1 : 0; if (l === lv) return; lv = l; p.drop(crk); crk = l && CRACK.test(id) ? p.part(crackKit(d, l)) : undefined; base.tint(l ? '#5a4a44' : null, l * 0.34); if (l === 2 && !smoke) smoke = p.emit('smoke', { p: [0, d.size[1] * 0.8, 0], c: '#4a4440', size: 0.8, n: 4, rise: 1.6, speed: 0.35, spread: d.size[0] * 0.25, a: 0.5 }); smoke?.set(l === 2); };
  const running = (n: EntView) => { const q = n.data as { queue?: { left?: number }[]; on?: boolean } | undefined; return d.func.t === 'station' && !!q?.queue?.length && q.on !== false; };
  const refresh = (n: EntView) => { b.v = n; b.on = running(n); for (const e of runs) e.set(b.on || d.func.t !== 'station'); for (const f of refs) f(n); wear(n.hpp ?? 1); };
  refresh(v); b.k = b.on ? 1 : 0;
  if (ticks.length) p.tick = (dt, t) => { b.k += ((b.on ? 1 : 0) - b.k) * Math.min(1, dt * 3.5); if (b.k < 0.004) b.k = 0; for (const f of ticks) f(dt, t, b.k); };
  if (ticks.length) p.tick!(0, env.t.value);
  return { root: p.root, height: d.size[1], refresh, hit(el) { p.shake = d.size[0] >= 2 ? 0.16 : 0.3; p.flash = 0.8; const c = chips(id); p.set?.chip(p, [0, d.size[1] * 0.5, d.size[2] * 0.4], el ? [...c, lite(ELEMENT_INFO[el].color, 0.3)] : c, 9, 2.3, 0.13); }, dispose: () => p.dispose() };
}

// ───── 建造预览 ─────
const GH = (() => { const u = { uC: { value: new THREE.Color('#5fe8a0') }, uT: env.t }; return u; })();
export interface Ghost { root: THREE.Object3D; /** 可否放置：绿/红 */ set(ok: boolean, lift?: number): void; dispose(): void }
/** 半透明预览体；调用方设置 root.position / rotation.y */
export function createGhost(id: string): Ghost {
  const d = getBuilding(id) ?? getBuilding('workbench')!, root = new THREE.Group(), c = new THREE.Color('#5fe8a0'), layers = bldKit(d.id).layers(false).slice(), extra: { l: ReturnType<Kit['layers']>; p: [number, number, number]; s?: [number, number, number] }[] = [];
  const lf = LEAF[d.id]; if (lf) extra.push({ l: kit('leaf:' + d.id, lf.f, { ao: 0.3, lo: true }).layers(false), p: lf.p }); if (d.id.startsWith('roof_')) { const X = ROOFX[mat(d.id)], m = mat(d.id); for (const [s, k] of [[1, 'gable+'], [-1, 'gable-']] as const) extra.push({ l: kit(`roof:${k.slice(0, -1)}:${m}`, X.gable, { ao: 0, lo: true }).layers(false), p: [0.94 * s, 0, 0], s: [s, 1, 1] }); }
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: true, side: THREE.DoubleSide, uniforms: { uC: { value: c }, uT: GH.uT }, vertexShader: 'varying vec3 vN,vP,vL;varying vec3 vK;attribute vec3 fx;void main(){vL=position;\n#ifdef USE_COLOR_ALPHA\nvK=color.rgb;\n#elif defined(USE_COLOR)\nvK=color;\n#else\nvK=vec3(.6);\n#endif\nvec4 p=modelViewMatrix*vec4(position,1.);vP=p.xyz;vN=normalize(normalMatrix*normal);gl_Position=projectionMatrix*p;}', fragmentShader: 'uniform vec3 uC;uniform float uT;varying vec3 vN,vP,vL,vK;void main(){float f=1.-abs(dot(normalize(vN),normalize(vP)));float l=dot(vK,vec3(.3,.5,.2));float s=smoothstep(.9,1.,sin(vL.y*9.-uT*4.));vec3 c=uC*(.35+l*1.1)+uC*pow(f,2.)*.9+uC*s*.35;gl_FragColor=vec4(c,.42+f*.32+s*.12);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}', vertexColors: true });
  const put = (l: ReturnType<Kit['layers']>, p?: [number, number, number], s?: [number, number, number]) => { for (const x of l) { const q = new THREE.Mesh(x.geo, m); if (p) q.position.set(...p); if (s) q.scale.set(...s); q.renderOrder = 6; q.raycast = () => {}; root.add(q); } }; put(layers); for (const e of extra) put(e.l, e.p, e.s);
  // 占地框与朝向箭头（+z 为正面）
  const [w, , l] = d.size, fg = new THREE.BufferGeometry(), a = Math.max(0.3, w / 2), z = Math.max(0.3, l / 2), y = 0.04, t = 0.05, v: number[] = [], R = (x0: number, z0: number, x1: number, z1: number) => v.push(x0, y, z0, x0, y, z1, x1, y, z1, x0, y, z0, x1, y, z1, x1, y, z0); R(-a, -z - t, a, -z); R(-a, z, a, z + t); R(-a - t, -z - t, -a, z + t); R(a, -z - t, a + t, z + t); v.push(-0.22, y, z + 0.14, 0, y, z + 0.46, 0.22, y, z + 0.14); fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3)); const fm = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }), fr = new THREE.Mesh(fg, fm); fr.renderOrder = 7; fr.raycast = () => {}; root.add(fr);
  return { root, set(ok, lift = 0) { fr.position.y = -lift; c.set(ok ? lift ? '#ffda86' : '#4fe89a' : '#ff5a4a'); fm.color.copy(c); }, dispose() { root.removeFromParent(); m.dispose(); fm.dispose(); fg.dispose(); } };
}
