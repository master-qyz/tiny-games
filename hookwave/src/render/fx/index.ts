// 特效入口。play / loop 的 id 语法见 data/ids.ts：`<元>.<形>` 与常用名；配方分散在 water / elem_* / feedback / loops。
import * as THREE from 'three';
import type { Engine, FrameInfo } from '../engine';
import type { FxApi } from '../api';
import type { SeaLook } from '../../core/types';
import type { FightEvent, FightState } from '../../sim/fight/api';
import { SCHOOL_ELEM } from '../../data/ids';
import { U } from '../shared';
import { FXU, hex, seedFx, type C3 } from './core';
import { createAtlas } from './atlas';
import { Kit, type C, type Sea } from './kit';
import { bow, bubbles, crest, dive, drape, drip, splash, spout } from './water';
import { ELEMS, FEED } from './feedback';
import { FORM_T, LOOPS, type LoopState } from './loops';
import { AQUA, dots, flat, fling, PAL, PAPER, seaEq, seaSonic, sonic, TEX } from './style';
import { createProps, type PropView } from './props';
import { Ambient } from './ambient';
import { DROPS } from './drops';
import { createFightFx, type FightFxOpts } from './fight';
import { subPass } from './sub';
import { createLens, type Lens } from './lens';
import { createLifeView, type LifeDeps, type LifeView } from './life';
import type { LifeKind } from '../../world/api';

export { createHullFx, type HullFx, type HullMarks, type HullPose } from './hull';
export interface FxLoop { at: THREE.Vector3; to?: THREE.Vector3; v: number; stop(): void }
export interface PlayOpt { v?: number; to?: THREE.Vector3; color?: THREE.ColorRepresentation; dir?: THREE.Vector3 }
export interface FxSystem extends FxApi {
  loop(id: string, opt?: { color?: THREE.ColorRepresentation }): FxLoop;
  /** 接海：高度采样 + 可选的涟漪、白沫、冰封。look 给荧光色 */
  setSea(sea: Sea, look?: SeaLook): void;
  /** 当前海床深度（正数，米）：水下特效据此补偿吸收 */
  setBed(depth: number): void;
  /** 鱼有多长，特效就有多大：主体半径 = clamp(len × 0.62, 0.55, 14) */
  setUnit(fishLen: number): void;
  /** 「减弱动态」：不闪白、不借灯、减半粒子、关镜头水珠 */
  setReduced(on: boolean): void;
  /** 每帧一次：事件 → 特效，状态与场上物件 → 持续特效。s 为 null 时收拾干净 */
  fight(s: FightState | null, ev: readonly FightEvent[], o?: FightFxOpts): void;
  /** 场上物件：at 可每帧改；v 为大小 */
  createProp(kind: string): PropView;
  createLifeView(kind: LifeKind, deps?: LifeDeps): LifeView;
  lens: Lens; /** 常驻海上活物（帆船、热气球、鸟群、灯船……）。setSea 认出海域后自动上场，enabled=false 可收起 */ ambient: Ambient;
  /** 换场：清掉一切正在播的 */
  clear(): void;
  readonly kit: Kit;
}
type Play = (k: Kit, c: C) => void;
const PLAY: Record<string, Play> = {
  splash: (k, c) => splash(k, c, c.v), ...FEED,
  /** 入水点：海面跟着响一下，两圈音波环推出去 */
  entry: (k, c) => { const q = { ...c, y: c.sea, under: false }, R = 0.6 + c.v * 0.9; seaSonic(k, q, R * 0.5, R * 2.4, AQUA, { t0: 0.1, life: 0.9, a: 0.85 }, 26); seaSonic(k, q, R * 0.4, R * 1.8, PAPER, { t0: 0.24, life: 0.8, a: 0.7, spin: -0.5 }, 18); },
  spray: (k, c) => bow(k, c.x, Math.max(c.y, c.sea), c.z, c.dir.x || 1, c.dir.z, c.v, 14), bow: (k, c) => { const u = k.under; splash(k, { ...c, y: c.sea, dir: c.dir.clone().multiplyScalar(1.7) }, c.v); k.under = u; bow(k, c.x, c.sea, c.z, c.dir.x || 1, c.dir.z, Math.min(1.5, 0.5 + c.v * 0.3), 16); },
  foam: (k, c) => { for (let i = 0; i < 3; i++) LOOPS.foam!.beat(k, c, ZERO); },
  breach: (k, c) => { splash(k, { ...c, y: c.sea }, c.v); drape(k, c.x, c.y, c.z, c.v, [c.dir.x * 3, 4 * Math.sqrt(c.v), c.dir.z * 3], 46); }, drip: (k, c) => drip(k, c.x, c.y, c.z, 6), bubbles: (k, c) => bubbles(k, c, 22, 0.3 + 0.3 * c.v, 0.8 + 0.2 * c.v),
  dive: (k, c) => { splash(k, { ...c, y: c.sea }, c.v); dive(k, c, c.v); }, spout: (k, c) => spout(k, c, c.v), blow: (k, c) => spout(k, c, c.v), crest: (k, c) => crest(k, c.x, c.sea, c.z, c.v),
  gold: ELEMS.gold.burst, snap2: FEED.snap!, jump: (k, c) => PLAY.breach!(k, c), 'line.heat': ELEMS.fire.trail, 'line.ice': ELEMS.ice.trail, 'line.shock': ELEMS.thunder.trail,
};
const ZERO: LoopState = { n: 0, vx: 0, vy: 0, vz: 0, spd: 0, age: 0 };
for (const d in DROPS) PLAY['drop.' + d] = DROPS[d]!;
/** 铺场、落雨、护罩三种形最容易散：各补一层跟拍的骨架（海面均衡器环、落点音波环、正面音波环），缩成邮票大也认得出 */
const FRAME: Record<string, (k: Kit, c: C, a: C3, d: C3) => void> = {
  field: (k, c, a, d) => { seaEq(k, c, c.S * 2.1, a, d, { life: 2.6 }, 36); seaSonic(k, c, c.S * 1.2, c.S * 2.6, a, { t0: 0.9, life: 1 }, 32); },
  rain: (k, c, a, d) => { for (let i = 0; i < 6; i++) { const w = i * 2.4 + 0.5, r = c.S * 1.4 * Math.sqrt((i + 0.6) / 6); seaSonic(k, { ...c, x: c.x + Math.cos(w) * r, z: c.z + Math.sin(w) * r }, c.S * 0.08, c.S * 0.62, i % 2 ? d : a, { t0: 0.35 + i * 0.09, life: 0.5 }, 12); } },
  shield: (k, c, a, d) => { sonic(k, c.x, c.y, c.z, c.S * 1.02, c.S * 1.24, a, { life: 1.3, fout: 0.85, w0: c.S * 0.16, w1: c.S * 0.12 }, 24); sonic(k, c.x, c.y, c.z, c.S * 1.3, c.S * 1.5, d, { t0: 0.08, life: 1.1, fout: 0.8, spin: -0.8 }, 36); },
};
const badge = (tex: number) => (k: Kit, c: C, a: C3, d: C3) => { const p: C3 = [c.x, c.y, c.z]; dots(k, ...p, c.S * 1.8, d, { life: 0.42 }); sonic(k, ...p, c.S * 0.4, c.S * 2, a, {}, 22); fling(k, ...p, c.S * 1.25, 7, c.S * 4.4, [tex], [a, d, PAPER]); };
FRAME.burst = badge(TEX.gSpirit); // 只给 Echo 与岛两元：它们的 burst 本体偏细
for (const e in ELEMS) if (!/^(sound|iron)$/.test(e)) { const m = ELEMS[e as keyof typeof ELEMS] as unknown as Record<string, Play>, p = PAL[e]!; for (const f in FRAME) { if (f === 'burst' && e !== 'spirit' && e !== 'wood') continue; const b = m[f]!, g = f === 'burst' && e === 'wood' ? badge(TEX.gWood) : FRAME[f]!; m[f] = (k, c) => { b(k, c); g(k, c, flat(p.a), flat(p.d)); }; } }
for (const e in ELEMS) { const m = ELEMS[e as keyof typeof ELEMS]; for (const f in m) PLAY[`${e}.${f}`] = m[f as keyof typeof m]; }
/** 未知 id：能从前缀认出流派或元素就放那一元的 burst，否则通用闪光 */
function resolve(id: string): Play {
  const hit = PLAY[id]; if (hit) return hit; const [a, b] = id.split('.'), e = (a! in ELEMS ? a : (SCHOOL_ELEM as Record<string, string>)[a!]) as keyof typeof ELEMS | undefined;
  return e ? (ELEMS[e] as unknown as Record<string, Play>)[b ?? 'burst'] ?? ELEMS[e].burst : FEED.flash!;
}
interface Live extends FxLoop { id: string; col: C3 | null; acc: number; dead: boolean; s: LoopState; px: number; py: number; pz: number; init: boolean; prop?: PropView; dir: THREE.Vector3 }

export function createFx(engine: Engine, capK = 1): FxSystem { // capK 只给预览页的总览用：几十种特效同屏时放大容量
  const atlas = createAtlas(engine.renderer, engine.q.level === 'low' ? 128 : 256); FXU.uAtlas.value = atlas.texture;
  const sub = subPass(engine), mk = () => { const k = new Kit(engine.scene, engine.q, engine.points, capK); for (const m of k.wet) sub.add(m); return k; }, drop = (k: Kit) => { for (const m of k.wet) sub.remove(m); k.dispose(); }; let kit = mk(), epoch = 0, unit = 1.6, unitV = 1.6, reduced = false; const loops: Live[] = [];
  const props = createProps(engine, () => kit), lens = createLens(engine), ambient: Ambient = new Ambient(engine, () => fx);
  const clampU = (l: number) => Math.min(14, Math.max(0.55, l * 0.62));
  const ctx = (id: string, at: THREE.Vector3, v = 1, o: PlayOpt = {}, col: C3 | null = null): C => {
    const sea = kit.h0(at.x, at.z), fish = /^(splash|spray|bow|breach|drip|bubbles|foam|spout|blow|dive|crest|bite|nibble)$/.test(id); // 这些按 v 自定尺度，与鱼长无关
    return { x: at.x, y: at.y, z: at.z, sea, under: at.y < sea - 0.05, v, S: (fish ? 1 : unit) * Math.pow(Math.max(v, 0.05), 0.6), to: (o.to ?? at).clone(), hasTo: !!o.to, dir: o.dir ? o.dir.clone().normalize() : new THREE.Vector3(), col: o.color !== undefined ? hex(o.color) : col, id };
  };
  const offQ = engine.onQuality(() => { const { sea, cloud } = kit; drop(kit); kit = mk(); kit.sea = sea; kit.cloud = cloud; setR(); ambient.rebuild(); });
  const setR = () => { kit.reduced = reduced; kit.mulN = engine.q.fx * (reduced ? 0.55 : 1); };
  const fx: FxSystem = {
    get kit() { return kit; }, lens, ambient,
    setSea(s, look) { kit.sea = s; if (look) { kit.cloud = !!look.cloudSea; ambient.setLook(look); const g = look.glow; FXU.uGlowSea.value.set(g?.[0] ?? 0, g?.[1] ?? 0, g?.[2] ?? 0); } },
    setBed(d) { FXU.uBed.value = d; }, setUnit(l) { unit = clampU(l); unitV = l; }, setReduced(on) { reduced = on; setR(); lens.setReduced(on); },
    play(id, at, o) {
      const c = ctx(id, at, o?.v ?? 1, o); if (id in FEED || id.startsWith('drop.')) { const q = U.uCam.value, D = Math.hypot(c.x - q.x, c.y - q.y, c.z - q.z); c.S = Math.max(D * 0.05, Math.min(D * 0.19, c.S)); } /* 判定反馈是给人看的：太远要放大到看得见，贴脸要收小别糊住鱼 */ kit.under = c.under; resolve(id)(kit, c); kit.under = false;
      if (c.under && c.sea - c.y < c.S * 3.2 && /^[a-z]+\.(burst|ring|shatter|field|rain)$/.test(id) && !/^(blood|ink)/.test(id)) { // 水里炸开，海面上也得有动静：一圈光、一圈沫
        const p = PAL[id.split('.')[0]!]; if (p) { kit.decal({ x: c.x, y: c.sea, z: c.z, t0: 0.08, map: 2, r0: c.S * 0.4, r1: c.S * 2, w0: c.S * 0.2, w1: c.S * 0.5, life: 0.8, glow: 1, occl: 0, c: p.d, core: p.a, a: 0.5 }); kit.sea.disturb?.(c.x, c.z, c.S, 0.5); kit.sea.foam?.(c.x, c.z, c.S * 1.1, 0.3); }
      }
    },
    loop(id, opt) {
      const L: Live = { id, at: new THREE.Vector3(), v: 1, col: opt?.color !== undefined ? hex(opt.color) : null, acc: 0.999, dead: false, s: { ...ZERO }, px: 0, py: 0, pz: 0, init: false, dir: new THREE.Vector3(), stop() { if (L.dead) return; L.dead = true; L.prop?.stop(); } };
      if (id.startsWith('prop.')) { L.prop = props.create(id.slice(5)); L.prop.at = L.at; } loops.push(L); return L;
    },
    update(f: FrameInfo) {
      let now = f.t - epoch; if (now < 0 || (now > 300 && kit.idle)) { epoch = f.t; now = 0; } FXU.uNow.value = now; FXU.uGain.value = 1 / Math.max(0.6, 1 + (engine.final.adapt - 1) * 0.85); const dt = Math.min(0.1, Math.max(0, f.dt));
      for (let i = loops.length - 1; i >= 0; i--) {
        const L = loops[i]!; if (L.dead) { loops.splice(i, 1); continue; } if (L.prop) { L.prop.v = L.v; continue; }
        const s = L.s; if (!L.init) { L.init = true; L.px = L.at.x; L.py = L.at.y; L.pz = L.at.z; } if (dt > 0) { const k = Math.min(1, dt * 10); s.vx += ((L.at.x - L.px) / dt - s.vx) * k; s.vy += ((L.at.y - L.py) / dt - s.vy) * k; s.vz += ((L.at.z - L.pz) / dt - s.vz) * k; s.spd = Math.hypot(s.vx, s.vz); s.age += dt; L.px = L.at.x; L.py = L.at.y; L.pz = L.at.z; }
        const D = LOOPS[L.id], rate = L.v <= 0.01 ? 0 : D ? D.rate(L.v, s) * (kit.mulN < 0.9 && !L.id.startsWith('status') ? 0.4 + 0.6 * kit.mulN : 1) : 1 / (FORM_T[L.id.split('.')[1] ?? 'burst'] ?? 1); L.acc = Math.min(6, L.acc + dt * rate);
        while (L.acc >= 1) { L.acc -= 1; const c = ctx(L.id, L.at, L.v, L.to ? { to: L.to } : {}, L.col); if (L.id.startsWith('status')) c.S = Math.max(0.3, unitV * 0.62); kit.under = c.under; if (D) D.beat(kit, c, s); else resolve(L.id)(kit, c); kit.under = false; s.n++; }
      }
      props.update(f, now); ambient.update(f, kit); kit.update(now, f.camera); lens.update(f);
    },
    fight: (s, ev, o) => fightFx(s, ev, o), createProp: (k) => props.create(k), createLifeView: (k, d) => createLifeView(engine, fx, k, d),
    clear() { for (const L of loops) L.stop(); loops.length = 0; fightFx(null, []); props.clear(); kit.clear(); lens.clear(); },
    dispose() { offQ(); fx.clear(); props.dispose(); lens.dispose(); ambient.dispose(); drop(kit); atlas.dispose(); },
  };
  const fightFx = createFightFx(fx); seedFx(7); setR(); void U;
  return fx;
}
