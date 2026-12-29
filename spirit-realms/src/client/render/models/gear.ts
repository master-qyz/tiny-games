/**
 * 装备外观入口。
 * 兵器：自己的那把(种类 × 代数)是实物底子，刃按兵位灵兽换成灵体(createArm)；甲、遁、器：灵兽化成的光(createGearModel)，平时整件不画，由 human.ts 按招式显现。
 * 登记在 gear/shells.ts 的灵兽用专属灵甲，其余先把现有模型画成灵体作过渡。蓝图(几何体)按键缓存共享。
 */
import * as THREE from 'three';
import type { ActiveSlot, Element, WeaponType } from '../../../shared/types';
import { getSpecies } from '../../../shared/data';
import { bladeOk } from '../../../shared/data/blades';
import { ELEMENT_INFO } from '../../../shared/data/elements';
import type { AnimState, CreateGear } from '../../contract';
import { Rig, detail, type Blueprint } from './gear/mesh';
import { Inst, T, tick } from './gear/mat';
import { palette, type Pal } from './gear/motif';
import { WMETA, type Mk, type Mount, type WMeta } from './gear/weapon';
import { buildArm, handsOf } from './gear/arms';
import { ARMOR } from './gear/armor';
import { WING, type WingMeta } from './gear/wing';
import { RELIC } from './gear/relic';
import { newEnv, rigAnims, type GearEnv } from './gear/anim';
import { ShellInst, type ShellMove } from './gear/shell';
import { grandOf, shellOf, shellPal, soulPal } from './gear/shells';
import { Skel } from './human/rig';
import { SUIT_BONES } from './human/old';
import { RISE } from '../../../shared/constants';
import { beatOf, gate, pop } from './human/rise';

export interface Piece { m: Mount; inst: Inst; act: (e: GearEnv) => void }
export interface GearModel {
  root: THREE.Object3D; slot: ActiveSlot; /** 灵兽；素兵器为空串 */ sp: string; el?: Element; kind: string; pieces: Piece[]; /** 专属灵甲 */ shell?: ShellInst; /** 专属灵甲连同变身的主部件 */ shells: ShellInst[]; /** 此刻往外发多强的光：0 不发(平时的兵器也是 0，只有刃自己微亮) */ readonly glow: number; /** 专属刃挂在哪只手 */ shellAt?: Mount; meta?: WMeta; wing?: WingMeta; /** 甲：旧设计里遮住的部位，陈列取景用 */ hide: string[];
  /** 灵体垫底几成实：图标用，小图贴在浅色卡片上才认得出 */ plate(k: number): void;
  update(dt: number, s: AnimState, e?: GearEnv, m?: ShellMove): void; dissolve(k: number, edge?: THREE.Color): void;
  /** 灵体部分显现几成：k 0..1(0 整件不画)，gain 亮度，out 外扩(米)，rich 画几遍(0 手机 1 平时 2 变身)，lit 外发光是常亮的几倍，pop 刚凝成时白闪几成(专属灵甲逐片自己闪，只有兵器用得上) */ soul(k: number, gain?: number, out?: number, rich?: number, lit?: number, pop?: number): void; /** 刃再长出几成 */ long(k: number): void; /** 变身的主部件(刃轮)展开或合拢，自己演过程；没有的灵兽不理会 */ grand(on: boolean): void; /** 变身那套动作到了 t 秒：各件按先后合到身上，返回整件此刻显现几成；null=交还平常的显隐 */ rise(t: number | null): number; /** 灵体此刻画着没有 */ readonly lit: boolean; dispose(): void;
}
interface BP { parts: { m: Mount; bp: Blueprint }[]; refs: number; pal?: Pal; wing?: WingMeta; hide?: string[] }
const cache = new Map<string, BP>(), IDLE = 40;
function blueprint(key: string, make: (o: BP, mk: Mk) => void): BP {
  const hit = cache.get(key); if (hit) { cache.delete(key); cache.set(key, hit); return hit; }
  const o: BP = { parts: [], refs: 0 }; make(o, { piece(m, f) { const b = new Rig(m === 'body' ? SUIT_BONES : undefined); f(b); o.parts.push({ m, bp: b.build() }); } });
  cache.set(key, o); let idle = 0; for (const c of cache.values()) if (!c.refs) idle++;
  for (const [k, c] of cache) { if (idle <= IDLE) break; if (!c.refs && c !== o) { for (const { bp } of c.parts) for (const g of [bp.solid, bp.glass, bp.soul, bp.ghost]) g?.dispose(); cache.delete(k); idle--; } }
  return o;
}
/** 小件兵器穿在身上时放大：从身后的镜头距离也要一眼看清。只影响外观，判定在模拟层 */
const WORN: Partial<Record<WeaponType, number>> = { dagger: 1.5, ring: 1.45, gun: 1.5, fan: 1.4, sword: 1.18, lute: 1.1 };
const bigger = (m: WMeta, k: number): WMeta => ({ ...m, tip: m.tip * k, base: m.base * k, two: m.two && [m.two[0] * k, m.two[1] * k, m.two[2] * k] });
/** 单独陈列时各部件的摆放 */
const STAND: Partial<Record<Mount, [number, number, number]>> = { handR: [-0.28, 0, 0], handL: [0.28, 0, 0], head: [0, 0.5, 0], footL: [0.14, -0.5, 0], footR: [-0.14, -0.5, 0], hips: [0, -0.2, 0] };
/** 没有专属灵甲的整件甲：三角按高低排好，只画最低的几成，看着就是自下而上合到身上。几何是共用的，画之前临时改范围、画完还原 */
const sorted = new WeakMap<THREE.BufferGeometry, Float32Array>();
function sweep(p: Inst, k: number) {
  let top = 99; for (const m of p.lights()) { const g = m.geometry, I = g.index; if (!I) continue; if (k >= 1) { m.onBeforeRender = m.onAfterRender = () => {}; continue; }
  let ys = sorted.get(g); if (!ys) { const P = g.attributes.position, a = I.array, n = a.length / 3, y = Float32Array.from({ length: n }, (_, i) => P.getY(a[i * 3]) + P.getY(a[i * 3 + 1]) + P.getY(a[i * 3 + 2])), o = Array.from({ length: n }, (_, i) => i).sort((p, q) => y[p] - y[q]), b = a.slice(); o.forEach((t, i) => { for (let j = 0; j < 3; j++) a[i * 3 + j] = b[t * 3 + j]; }); I.needsUpdate = true; sorted.set(g, ys = Float32Array.from(o, t => y[t] / 3)); }
  const n = Math.floor(I.count / 3 * k); top = ys[Math.min(ys.length - 1, n)]; m.onBeforeRender = () => { g.setDrawRange(0, n * 3); }; m.onAfterRender = () => { g.setDrawRange(0, Infinity); }; }
  if (p.soul) p.soul.uCut.value = top;
}
/** 各种遁在变身里什么时候合上：按它长在身上的高低 */
const WING_Y: Record<WingMeta['style'], number> = { feet: 0.1, board: 0.1, hips: 0.95, back: 1.4, head: 1.75 };
const REST: ShellMove = { vx: 0, vy: 0, vz: 0, turn: 0, air: 0, hit: 0 };

function assemble(B: BP | null, o: Pick<GearModel, 'slot' | 'sp' | 'kind' | 'el'> & { insts: Inst[]; shell?: ShellInst; big1?: ShellInst; shellAt?: Mount; big?: number; bare?: boolean; stand: boolean; own?: Skel | null; /** 穿在人身上：带光料，能往外发光 */ worn?: boolean }): GearModel {
  const { slot, sp, kind, el, shell, big1, big = 1, own, worn } = o, root = new THREE.Group(), pieces: Piece[] = (B?.parts ?? []).map(({ m }, i) => ({ m, inst: o.insts[i], act: rigAnims(o.insts[i]) })); if (own) root.add(own.root); if (B) B.refs++;
  for (const p of pieces) { root.add(p.inst.root); if (big !== 1) p.inst.root.scale.setScalar(big); const at = o.stand && STAND[p.m]; if (at) p.inst.root.position.set(...at); } if (shell) { root.add(shell.root); if (big !== 1) shell.root.scale.setScalar(big); const at = o.stand && o.shellAt && STAND[o.shellAt]; if (at) shell.root.position.set(...at); }
  if (slot === 'weapon') for (const p of pieces) if (p.inst.soul) p.inst.soul.uBase.value = WMETA[kind as WeaponType].base;
  // 专属刃加长时从刃根往上长，根部不离开枪杆、护手
  const y0 = shell?.root.position.y ?? 0, ud = shell?.meshes[0].geometry.userData ?? {}, foot: number = ud.foot ?? 0, grow: number = ud.grow ?? 1;
  // 专属刃自带变身才现的护手时，自己那把的横档与剑穗(单独成骨)先收起来
  const own1 = slot === 'weapon' && (ud.pieces as { set: string }[] | undefined)?.some(p => p.set === 'grand') ? pieces.flatMap(p => p.inst.bones.filter(b => /^(guard|dangle)/.test(b.name))) : [];
  const env = newEnv(), veiled = slot !== 'weapon' || !!o.bare; let dead = false, lit = true, glow = 0; const shells = [shell, big1].filter((x): x is ShellInst => !!x);
  return { root, slot, sp, kind, el, pieces, shell, shells, get glow() { return glow; }, shellAt: o.shellAt, wing: B?.wing, hide: B?.hide ?? [], meta: slot === 'weapon' ? bigger(WMETA[kind as WeaponType], big) : undefined,
    update(dt, s, e, m) { if (!e) { tick(); e = env; e.dt = dt; e.t = T.value; e.speed = s.speed; e.air = s.airborne ? 1 : 0; } for (const p of pieces) p.act(e); shell?.update(dt, m ?? REST); big1?.update(dt, m ?? REST); if (own1.length) { const k = Math.max(1e-3, 1 - shell!.level('grand')); for (const b of own1) b.scale.setScalar(k); } },
    grand(on) { (big1 ?? (own1.length ? shell : undefined))?.show('grand', on ? 1 : 0); },
    rise(t) {
      const on = t !== null && t > RISE.open - 0.05 && t < RISE.end - 0.01; big1?.stage(on ? p => p.r >= 0 ? pop(t, p.r) : gate(t, p.id === 'core' || p.id.startsWith('seat') ? 1 : 3) : null); if (shell && slot !== 'weapon') shell.stage(on && slot !== 'relic' ? p => gate(t, beatOf(p.y, p.id.startsWith('bracer'))) : null);
      if (!on) { if (!shell && slot === 'armor') for (const p of pieces) sweep(p.inst, 1); return 1; }
      if (slot === 'relic') return gate(t, 3); if (slot === 'wing' && !shell) return gate(t, beatOf(WING_Y[B?.wing?.style ?? 'back'])); if (slot === 'armor' && !shell) { const k = Math.min(1, Math.max(0, (t - RISE.open) / 0.2)); for (const p of pieces) sweep(p.inst, k); } return t >= RISE.open - 0.03 ? 1 : 0;
    },
    dissolve(k, edge) { for (const p of pieces) p.inst.dissolve(k, edge); shell?.set(1 - k); },
    plate(k) { for (const p of pieces) if (p.inst.soul) p.inst.soul.uPlate.value = k; for (const s of shells) s.u.uK.value.w = k; },
    long(k) { for (const p of pieces) if (p.inst.soul) p.inst.soul.uLong.value = k; k *= grow; if (shell) { shell.root.scale.set(big, big * (1 + k), big); shell.root.position.y = y0 - foot * k * big; } }, get lit() { return lit; },
    soul(k, gain = 1, out = 0, rich = 1, more = 1, pop = 0) { lit = k > 0; /* 外发光跟着显隐涨落；兵器一直在手上，平时(gain=1)不发，出招与变身才亮起来 */ glow = worn ? veiled ? k * Math.min(1.25, 0.85 + (gain - 1) * 0.8) : Math.min(1, Math.max(0, gain - 1) / 0.25) * Math.min(1.8, 0.35 + gain) : 0; for (const p of pieces) p.inst.shine((veiled ? glow : Math.min(1, glow)) * more); /* 旧刃面宽，少给些，免得糊成一团白 */ glow *= more; for (const s of shells) s.shine(veiled ? glow : glow * 0.7); /* 剑刃外的光顺着剑形走，太亮会糊成一只气球 */ for (const p of pieces) { const u = p.inst.soul; if (!u) continue; p.inst.outline(rich > 0); if (veiled) { u.uDis.value = 1 - k; p.inst.root.visible = k > 0.01; } u.uGain.value = gain; u.uOut.value = out; u.uPop.value = pop; } if (shell) { if (veiled) shell.set(k); else shell.pop = pop; shell.passes(rich && shell.cheap ? 2 : Math.min(1, rich)); /* 排上了小画布就不画几何外晕 */ shell.u.uG.value.set(Math.min(1.15, gain), gain, Math.min(1, gain), out); } if (big1) { big1.passes(Math.min(1, rich)); big1.u.uG.value.set(Math.min(1.15, gain), gain, Math.min(1, gain), 0); } },
    dispose() { if (dead) return; dead = true; if (B) B.refs--; for (const p of pieces) p.inst.dispose(); big1?.dispose(); shell?.dispose(); own?.skeleton.dispose(); root.removeFromParent(); } };
}
/** 自己的兵器。sp=兵位灵兽(没有就是素兵器)；bare=空手，只有这只灵兽化的灵体拳套；skel 传了表示拿在人手里(小件放大) */
export function createArm(type: WeaponType, tier: number, sp: string | null = null, shiny = false, o: { bare?: boolean; skel?: Skel } = {}): GearModel {
  const el = sp ? getSpecies(sp)?.element : undefined, ok = !!sp && bladeOk(sp, type), geo = ok ? shellOf('weapon', sp!, { type }) : null, big = o.skel ? WORN[type] ?? 1 : 1;
  const B = blueprint(`arm:${type}:${tier}:${!sp ? '' : geo ? '+' : ok ? sp + (shiny ? '*' : '') : '~' + el}:${o.bare ? 1 : 0}`, (b, mk) => { b.pal = ok ? palette(sp!, shiny) : undefined; detail(['ring', 'fist', 'umbrella', 'dagger'].includes(type) ? 0.8 : 1, () => buildArm(mk, type, tier, ok ? b.pal! : null, { bare: o.bare, hollow: !!geo, coat: sp && !ok && el ? ELEMENT_INFO[el].color : undefined })); });
  let shell: ShellInst | undefined; if (geo) { const bone = new THREE.Bone(); bone.name = 'blade'; shell = new ShellInst(geo, bone, shellPal(sp!, shiny), 2, !!o.skel); shell.root.add(bone); shell.set(1); shell.passes(0); }
  return assemble(B, { slot: 'weapon', sp: sp ?? '', kind: type, el, big, bare: o.bare, stand: !o.skel, worn: !!o.skel, shell, shellAt: shell && handsOf(type)[0], insts: B.parts.map(({ bp }) => new Inst(bp, { glow: B.pal?.glow, main: B.pal?.main, soul: ok ? soulPal(sp!, shiny) : undefined, noMotes: true, worn: !!o.skel })) });
}
/** 甲、遁、器：灵兽化成的光。skel：人物骨架；不传则自带站姿骨架，便于单独陈列。兵位给出这只灵兽原来那种兵形 */
export function createGearModel(slot: ActiveSlot, sp: string, shiny = false, skel?: Skel, loose = false): GearModel {
  const d = getSpecies(sp)!, kind = d.forms[slot].kind; if (slot === 'weapon') return createArm(kind as WeaponType, 2, sp, shiny, { skel });
  const geo = shellOf(slot, sp, { loose }), own = !skel && (slot === 'armor' || geo && slot === 'wing') ? new Skel() : null;
  if (geo) { let on: Skel | THREE.Bone; if (slot === 'relic') { on = new THREE.Bone(); on.name = 'relic'; } else on = skel ?? own!; const shell = new ShellInst(geo, on, shellPal(sp, shiny), 2, !!skel); if (on instanceof THREE.Bone) shell.root.add(on); shell.set(1);
    const gg = slot === 'armor' ? grandOf(sp) : null, big1 = gg ? new ShellInst(gg, on, shellPal(sp, shiny), 2.2, !!skel) : undefined; if (big1) shell.root.add(big1.root); // 画在甲后面，隔着刃尾还看得见甲
    return assemble(null, { slot, sp, kind, el: d.element, stand: !skel, worn: !!skel, own, shell, big1, shellAt: slot === 'relic' ? 'relic' : 'body', insts: [] }); }
  const B = blueprint(`${slot}:${sp}:${shiny ? 1 : 0}`, (b, mk) => { b.pal = palette(sp, shiny); if (slot === 'armor') b.hide = ARMOR(mk, b.pal); else if (slot === 'wing') b.wing = WING(mk, b.pal); else detail(0.9, () => RELIC(mk, b.pal!)); }), P = B.pal!;
  return assemble(B, { slot, sp, kind, el: d.element, stand: !skel, worn: !!skel, own, insts: B.parts.map(({ m, bp }) => new Inst(bp, { glow: P.glow, main: P.main, skel: m === 'body' ? skel ?? own! : undefined, radius: m === 'body' ? 1.6 : undefined, noMotes: true, ghost: soulPal(sp, shiny), glyph: slot === 'armor' ? 0.3 : slot === 'relic' ? 0.16 : 0, worn: !!skel })) });
}
export const createGear: CreateGear = (slot, sp, shiny) => createGearModel(slot, sp, shiny);
