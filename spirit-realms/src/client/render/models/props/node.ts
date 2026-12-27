/** 资源点实例：阶段切换、受击、倒伏、鱼群/巨蚌/机关等活动部件 */
import * as THREE from 'three';
import type { EntView } from '../../../../shared/protocol';
import type { NodeDef } from '../../../../shared/types';
import { getNode } from '../../../../shared/data';
import { ELEMENT_INFO } from '../../../../shared/data/elements';
import { Prop, kit, rnd, type Kit, type Part } from './batch';
import { TAU, dark, lite, mix, type Geo, type V3 } from './core';
import { clamHalf, hasShape, nodeLife, nodeShape, type Stage } from './nodes';
import type { Emitter } from './sprites';
import type { PropApi } from '../props';

const CULL: Record<NodeDef['kind'], number> = { tree: 175, rock: 130, ore: 130, crystal: 150, bush: 95, herb: 80, fish: 95, lock: 170 };
/** 换成远景简模的距离：越矮小的越早换，菌子在十几米外只有几个像素高。草丛不换：它本来就只有几张叶片，减了穗子远处就不显眼，而它正是最要让人一眼看见的 */
const LOD: Record<NodeDef['kind'], number> = { tree: 48, rock: 34, ore: 34, crystal: 34, bush: 26, herb: 18, fish: 34, lock: 34 };
const stage = (h: number): Stage => h <= 0 ? 2 : h < 0.5 ? 1 : 0;
export const nodeKit = (d: NodeDef, v: number, st: Stage): Kit => kit(`n:${d.id}:${v}:${st}`, g => { nodeShape(g, d, v, st); g.outdoors(); }, { lo: d.model !== 'grass_tuft', ao: d.kind === 'tree' ? 0.8 : 0.35 });
const fishKit = (d: NodeDef) => kit('fish:' + d.id, g => {
  const c = d.c1, F = (pts: V3[], o = {}) => g.add(triFan(pts), d.c2, { m: 0.5, ...o }); g.lathe([[0, -0.5], [0.05, -0.42], [0.1, -0.22], [0.17, 0.08], [0.155, 0.28], [0.08, 0.44], [0, 0.5]], dark(c, 0.1), { r: [Math.PI / 2, 0, 0], s: [0.8, 1, 1.12], c2: lite(c, 0.15), m: 0.9 }, 12);
  F([[0, 0, -0.44], [0, 0.24, -0.78], [0, 0.06, -0.66], [0, -0.06, -0.66], [0, -0.24, -0.78]]); F([[0, 0.14, 0.16], [0, 0.32, -0.08], [0, 0.22, -0.18], [0, 0.1, -0.2]]); for (const k of [-1, 1]) { F([[0.12 * k, -0.04, 0.16], [0.34 * k, -0.1, -0.02], [0.24 * k, -0.08, -0.12], [0.12 * k, -0.05, 0]]); g.ball(0.032, '#141a28', { p: [0.1 * k, 0.05, 0.32], m: 1 }, 6); }
  if (d.id === 'fish_ghost' || d.id === 'fish_star') for (const k of [-1, 1]) g.box(0.02, 0.03, 0.5, d.c2, { p: [0.125 * k, 0.03, 0], g: 1.1 }, 0);
}, { ao: 0, cast: false });
const shadowKit = kit('fish:sh', g => { g.disc(0.5, '#0c2a3a', { s: [0.3, 1, 1], a: 0.3, j: 0 }, 14); g.add(tailTri(), '#0c2a3a', { a: 0.3, j: 0 }); }, { ao: 0, cast: false });
const triFan = (p: V3[]) => { const o: number[] = []; for (let i = 1; i < p.length - 1; i++) { o.push(...p[0], ...p[i], ...p[i + 1], ...p[0], ...p[i + 1], ...p[i]); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(o), 3)); return g; };
function tailTri() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, -0.4, 0.2, 0, -0.78, -0.2, 0, -0.78]), 3)); return g; }

export function nodeProp(v: EntView): PropApi {
  const d = getNode(v.def ?? '') ?? getNode('rock_wind')!, p = new Prop(v.id), sc = v.scale ?? 1, va = d.kind === 'tree' || d.kind === 'rock' || d.kind === 'ore' || d.kind === 'crystal' ? v.id % 2 : 0, float = d.id === 'rock_float' || d.id === 'rock_chaos';
  let st = stage(v.hpp ?? 1), body: Part, fall: { p: Part; t: number; a: number } | null = null, grow = 1, wanted = false, glow: Emitter[] = []; const extra: Part[] = [];
  p.height = d.height * sc; p.r = Math.max(d.radius * 1.6, d.height * 0.45) * sc; p.cull = CULL[d.kind]; p.lodAt = LOD[d.kind];
  const upd = (y = 0, k = 1) => body.set([0, y, 0], [0, 0, 0], sc * k);
  /** 任务正要采的：脚下一圈金环，一束淡光与几点金星冒过草尖，半人高的草里也看得见 */
  const lure = () => { const r = Math.max(0.75, d.radius * 1.35) * sc, y = Math.min(d.height, 1.8) * sc; glow = [p.emit('halo', { p: [0, 0.12, 0], c: '#ffe08a', size: r * 2, a: 0.8 }), p.emit('beam', { p: [0, 0, 0], c: '#ffd977', size: r * 1.5, rise: y + 1.5, a: 0.42 }), p.emit('star', { p: [0, y * 0.4, 0], c: '#fff0b0', n: 4, size: 0.3, rise: y * 0.6 + 1, speed: 0.4, spread: r * 0.6 })]; };
  const build = () => {
    p.clear(); extra.length = 0; glow = []; if (wanted && st !== 2) lure(); if (d.kind === 'fish') return school(); body = p.part(nodeKit(d, va, st)); upd(); nodeLife(p, d, st);
    if (sc !== 1) for (const e of p.ems) if (!glow.includes(e)) { e.o.p = [e.o.p[0] * sc, e.o.p[1] * sc, e.o.p[2] * sc]; }
    const add = (id: string, f: (g: Geo) => void) => { const x = p.part(kit(id, f, { ao: 0 })); extra.push(x); return x; };
    if (d.model === 'clam' && st !== 2) add('clam:lid', g => clamHalf(g, d, true));
    if (d.model === 'crystal_pillar' && st !== 2) add('pillar:shard', g => g.ring(4, i => g.crystal(0.42, 0.09, d.c1, { p: [0, i * 0.35, d.radius * 1.15], r: [Math.PI, i, 0], c2: d.c2, g: 0.6 }, 5)));
    if (float && st !== 2) add('float:' + d.id, g => g.ring(4, i => g.rock(0.15 + (i % 2) * 0.07, d.c1, { p: [0, i * 0.17, d.radius * 1.3], top: d.c2 }, 1)));
    if (d.model === 'lock_mech') add(`mech:${st === 2}`, g => { g.gear(0.62, 0.12, 12, '#b89a5a', { p: [0, 0, 0], r: [Math.PI / 2, 0, 0], m: 1 }); g.ring(3, () => g.gear(0.24, 0.1, 8, '#d8b46a', { p: [0, 0.02, 0.82], r: [Math.PI / 2, 0, 0], m: 1 })); });
    if (d.model === 'lock_bell') add(`bell:${st === 2}`, g => { for (const [y, w] of [[1.1, 0.82], [1.98, 0.66], [2.8, 0.52]]) g.ring(4, () => { g.tube([[0, y + 0.18, w], [0, y - 0.02, w]], 0.012, 0.012, '#6a5a4a', {}, 3); g.lathe([[0.03, 0.2], [0.075, 0.13], [0.09, 0.03], [0.115, 0], [0, 0.02]], '#e0b84a', { p: [0, y - 0.2, w], m: 1 }, 9); g.quad(0.06, 0.2, d.c2, { p: [0, y - 0.42, w], g: st === 2 ? 0.9 : 0.15, wv: 0.02 }); }, Math.PI / 4); });
    if (d.model === 'lock_altar') add(`orb:${st === 2}`, g => { g.ball(0.26, st === 2 ? '#fff0b0' : '#241438', { g: st === 2 ? 1.3 : 0.1, m: 1, c2: st === 2 ? '#ffffff' : '#7a4ad0' }, 16); g.tor(0.4, 0.02, st === 2 ? d.c2 : '#8a5ad8', { r: [1.2, 0, 0], g: 0.9 }, 24, 4); g.tor(0.46, 0.018, st === 2 ? d.c2 : '#8a5ad8', { r: [1.9, 0, 0.5], g: 0.9 }, 24, 4); });
  };
  // ── 鱼群：绕圈游弋 + 偶尔跃出水面 ──
  let fish: Part[] = [], shades: Part[] = []; const N = d.id === 'fish_big' ? 3 : 5, fs = (d.radius / 1.6) * (d.id === 'fish_big' ? 1.35 : 0.72);
  const school = () => { fish = []; shades = []; if (st === 2) { p.emit('ring', { p: [0, 0.03, 0], c: '#dff6ff', n: 1, size: 1.6, speed: 0.12, a: 0.25 }); return; } for (let i = 0; i < (st ? 2 : N); i++) { fish.push(p.part(fishKit(d))); shades.push(p.part(shadowKit)); } p.emit('ring', { p: [0, 0.03, 0], c: '#e8fbff', n: 3, size: d.radius * 2.1, speed: 0.22, a: 0.34 }); p.emit('star', { p: [0, 0.05, 0], c: lite(d.c1, 0.4), n: 4, size: 0.2, rise: 0.4, speed: 0.4, spread: d.radius * 0.7, a: 0.8 }); if (d.id === 'fish_ghost' || d.id === 'fish_star') p.emit('disc', { p: [0, 0.04, 0], c: d.c2, size: d.radius * 2.6, a: 0.5 }); };
  const swim = (t: number) => fish.forEach((f, i) => {
    const r0 = d.radius * (0.42 + 0.4 * rnd(v.id, i)), w = (0.55 + rnd(v.id, i + 9) * 0.35) * (i % 2 ? 1 : -1), a = t * w + i * TAU / N, wob = 0.16 * Math.sin(t * 1.7 + i * 2), x = Math.sin(a) * (r0 + wob), z = Math.cos(a) * (r0 + wob) * 0.8, yaw = a + (w > 0 ? Math.PI / 2 : -Math.PI / 2) + 0.18 * Math.sin(t * 7 + i);
    const T = 7 + i * 2.3, jt = ((t + rnd(v.id, i + 20) * T) % T) / 0.95, air = jt < 1 ? Math.sin(jt * Math.PI) : 0, y = air ? -0.15 + air * 0.95 : -0.2 - 0.05 * Math.sin(t + i), pitch = jt < 1 ? -(0.5 - jt) * 2.1 : 0;
    f.set([x, y, z], [pitch, yaw, 0], fs); shades[i].set([x + 0.05, 0.02, z], [0, yaw, 0], fs * (1.15 - air * 0.3));
  });
  build();
  const active = d.kind === 'fish' || d.model === 'clam' || d.model === 'crystal_pillar' || float || d.model.startsWith('lock_');
  const tick = (dt: number, t: number) => {
    if (d.kind === 'fish') { swim(t); return; }
    if (grow < 1) { grow = Math.min(1, grow + dt * 1.7); const k = grow - 1; upd(0, 1 + 2.7 * k * k * k + 1.7 * k * k); }
    if (fall) { fall.t += dt; const k = Math.min(1, fall.t / 0.95), ang = k * k * k * 1.5 + (k >= 1 ? 0.05 * Math.sin((fall.t - 0.95) * 18) * Math.exp(-(fall.t - 0.95) * 6) : 0), out = Math.max(0, Math.min(1, (fall.t - 1.7) / 0.6)); fall.p.set([0, d.radius * 0.5 * (1 - out) - out * 0.8, 0], [ang, fall.a, 0], sc * (1 - out * 0.25)); if (k >= 1 && !landed) { landed = true; for (let i = 1; i < 4; i++) p.set?.chip(p, [Math.sin(fall.a) * d.height * sc * 0.24 * i, 0.4, Math.cos(fall.a) * d.height * sc * 0.24 * i], [d.c2, lite(d.c2, 0.3), d.c1], 10, 2.4, 0.16); } if (fall.t > 2.3) { p.drop(fall.p); fall = null; if (!active) p.tick = undefined; } }
    else if (!active && grow >= 1) { p.tick = undefined; return; }
    if (float && st !== 2) { const y = 0.22 + 0.13 * Math.sin(t * 0.8 + v.id); upd(y * sc); extra[0]?.set([0, y + 0.5, 0], [0, t * 0.35, 0], sc); }
    if (d.model === 'clam') extra[0]?.set([0, 0.3 * sc, -d.radius * 0.72 * sc], [-(0.62 + 0.34 * Math.sin(t * 0.9 + v.id)), 0, 0], sc);
    else if (d.model === 'crystal_pillar') extra[0]?.set([0, d.height * 0.42 * sc + 0.1 * Math.sin(t), 0], [0, t * 0.4, 0], sc);
    else if (d.model === 'lock_mech') extra[0]?.set([0, 0.88 * sc, 0], [0, st === 2 ? t * 1.3 : 0.12 * Math.max(0, Math.sin(t * 0.7) - 0.9) * 10, 0], sc);
    else if (d.model === 'lock_bell') { const k = st === 2 ? 0.05 : 0.008; extra[0]?.set([Math.sin(t * 2.1) * k, 0, Math.cos(t * 1.7) * k], [0, Math.sin(t * 1.3) * k * 0.6, 0], sc); }
    else if (d.model === 'lock_altar') extra[0]?.set([0, (1.62 + 0.07 * Math.sin(t * 1.4)) * sc, 0], [0, t * 0.8, 0], sc);
  };
  let landed = false; if (active) p.tick = tick;
  return {
    root: p.root, height: p.height,
    refresh(n) {
      const s = stage(n.hpp ?? 1); if (s === st) return; const was = st; st = s; const hadFall = fall; fall = null; if (hadFall) p.drop(hadFall.p); build();
      if (s === 2 && was !== 2) {
        if (d.kind === 'tree') { const part = p.part(nodeKit(d, va, was)); fall = { p: part, t: 0, a: rnd(v.id, 3) * TAU }; part.set([0, 0, 0], [0, fall.a, 0], sc); landed = false; p.tick = tick; }
        else { p.flash = 1; for (let i = 0; i < 2; i++) p.set?.chip(p, [0, d.height * sc * (0.3 + i * 0.35), 0], [d.c1, d.c2, dark(d.c1, 0.2)], d.kind === 'herb' ? 6 : 14, 2.8, d.kind === 'herb' ? 0.07 : 0.17); }
      } else if (was === 2 && d.kind !== 'fish') { grow = 0; upd(0, 0.01); p.tick = tick; }   // 鱼群没有主体可长，重新游出来就是
    },
    hit(el) {
      if (st === 2 && d.kind !== 'lock') return; p.shake = 0.38; p.flash = 1; const c = el ? ELEMENT_INFO[el].soft : undefined, y = Math.min(1.1, d.height * 0.4) * sc;
      if (d.kind === 'tree') { p.set?.chip(p, [0, y, d.radius * 0.6 * sc], [lite(d.c1, 0.35), d.c1], 6, 2, 0.09); p.set?.chip(p, [0, d.height * 0.62 * sc, 0], [d.c2, lite(d.c2, 0.25), c ?? d.c2], 7, 1.4, 0.13); }
      else p.set?.chip(p, [0, y, d.radius * 0.5 * sc], [d.c1, d.c2, c ?? mix(d.c1, d.c2, 0.5)], d.kind === 'fish' ? 5 : 9, d.kind === 'herb' || d.kind === 'bush' ? 1.5 : 2.4, d.kind === 'herb' || d.kind === 'bush' ? 0.07 : 0.12);
    },
    mark(on) { if (on === wanted) return; wanted = on; if (on) { if (st !== 2) lure(); } else { p.mute(glow); glow = []; } },
    dispose: () => p.dispose(),
  };
}
export { hasShape };
