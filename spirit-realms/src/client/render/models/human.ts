/**
 * 人物模型入口：玩家/NPC/夺宝者。createHuman(look, {npc, bust})：npc 为 NpcDef.id，或 'raider' 表示夺宝者扮相；bust 换用 Blender 建模的头(缺省不启用)。
 * 自己的装备常在身上：兵器挂手，衣鞋腕是捏脸模块按代数换款换色(garb.ts)，帽子另做(hats.ts)。
 * 甲、遁、器平时收成定点悬浮的小件：reveal 显现一下、hold 撑着不散、setMorph 四位常显；兵器只在实物外叠光刃。setGear 增量换装并播放化形演出。
 */
import * as THREE from 'three';
import type { ActiveSlot, Element, WeaponType } from '../../../shared/types';
import { ACTIVE_SLOTS } from '../../../shared/types';
import type { GearView } from '../../../shared/protocol';
import { getItem, getNpc, getSpecies } from '../../../shared/data';
import { ELEMENT_INFO } from '../../../shared/data/elements';
import { RISE } from '../../../shared/constants';
import type { AnimState, CreateHuman, HumanModel } from '../../contract';
import { createArm, createGearModel, createWheel, type GearModel } from './gear';
import { soulFx } from './gear/ghost';
import { Lamp, beamColor, coreLight } from '../glow';
import type { ShellMove } from './gear/shell';
import { newEnv, rigAnims, type GearEnv } from './gear/anim';
import { Inst, T, tick, type MatU } from './gear/mat';
import type { Blueprint } from './gear/mesh';
import { Animator, type AnimIn } from './human/anim';
import { buildBody, outfitOf, type Outfit } from './human/body';
import { avatarOf } from '../../../shared/avatar';
import { AvatarModel } from './human/avatar';
import { armOf, dress, garbOf, type Dressed, type Garb } from './human/garb';
import { hatFlags, hatOf } from './human/hats';
import { HATS } from './human/hat-kinds';
import { avatarReady, avatarUse, npcAvatar, waitAvatar, type AvatarAssets } from './human/avatar-load';
import { Bust } from './human/bust';
import { bustReady, bustUse, loadBust, parseBust } from './human/bust-load';
import { faceOffset, faceTexture, type Face, type FaceSpec } from './human/face';
import { ARRIVE, Orbit, orbitMode } from './human/orbit';
import type { Charm } from './gear/orbit-ink';
import { Morph } from './human/morph';
import { guiseOf, raiderOf } from './human/npc';
import { FIG, Skel } from './human/rig';
import { held, type HeldDef } from './human/tools';
import { armLit, burst, coreLit, riseY } from './human/rise';

// ───────── 身体蓝图缓存 ─────────
interface Body { bp: Blueprint; refs: number }
const bodies = new Map<string, Body>();
const takeBody = (o: Outfit, hide: string[]): [string, Body] => { const k = JSON.stringify(o) + hide.join(), h = bodies.get(k); if (h) { bodies.delete(k); bodies.set(k, h); h.refs++; return [k, h]; } const b: Body = { bp: buildBody(o, hide), refs: 1 }; bodies.set(k, b); let idle = 0; for (const x of bodies.values()) if (!x.refs) idle++; for (const [q, x] of bodies) { if (idle <= 8) break; if (!x.refs) { x.bp.solid?.dispose(); x.bp.glass?.dispose(); bodies.delete(q); idle--; } } return [k, b]; };

interface Worn { g: GearModel; key: string; vis: number }
/** 一位灵体此刻的显隐：k 凝成几成，until 何时散，held 被持续效果撑着，f 凝成那一下的闪亮，up 上一帧是否要显现 */
interface Veil { k: number; until: number; held: boolean; f: number; up: boolean }
const IN = 0.15, OUT = 0.45, LINGER = 1.2, /** 法器飞进身体、化开成甲要多久；骑着时来不及飞，闪一下就到位 */ FLY_IN = .41, FLASH_IN = .04, FLY_OUT = .34;
/** 外发光要让开的几处 */
const LIMB = ['head', 'handL', 'handR', 'footL', 'footR', 'shinL', 'shinR'];
const V = THREE.Vector3, v0 = new V(), v1 = new V(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), EB = new THREE.Euler();
/** 异色标记：模拟层以单字母串给出 w 兵 / a 甲 / y 翼 / r 器；界面预览可直接写部位全名 */
const MARK: Record<ActiveSlot, string> = { weapon: 'w', armor: 'a', wing: 'y', relic: 'r' }, isShiny = (s: string | undefined, slot: ActiveSlot) => !!s && (s.includes(slot) || (/^[waryc]*$/.test(s) && s.includes(MARK[slot])));

export interface HumanExt extends HumanModel { /** 注视点(世界坐标)：兵器与护甲上的眼睛看向它；null=看前方 */ focus(p: THREE.Vector3 | null): void; /** 陈列/头像用：立即跳过幻化演出 */ settle(): void; /** 远处(true)：关掉装备粒子与小件投影，省绘制 */ far(on: boolean): void; anim: Animator; /** 建模头(启用且载好后) */ readonly bust: Bust | null; readonly avatar: AvatarModel | null; gear(slot: ActiveSlot): GearModel | null }

export const createHuman: CreateHuman = (look, opt = {}): HumanExt => {
  const def = opt.npc && opt.npc !== 'raider' ? getNpc(opt.npc) : undefined, gu = def ? guiseOf(def) : opt.npc === 'raider' ? raiderOf(look) : null, O = gu?.o ?? outfitOf(look), fs: FaceSpec = gu?.face ?? { iris: O.acc, brow: O.hair, skin: O.skin, fem: O.fem }, npc = !!def, H = O.tall ?? 1;
  const root = new THREE.Group(), inner = new THREE.Group(), env: GearEnv = newEnv(); root.name = 'human'; root.add(inner); inner.scale.setScalar(H);
  const av = avatarUse.on && opt.bust === undefined ? def ? npcAvatar(def.id) : gu?.av ?? avatarUse.preset ?? avatarOf(look) : null;
  let avatar: AvatarModel | null = null, garb: Garb | null = null, base = av;
  /** 此刻该穿的扮相：捏脸叠上衣装 */ const look0 = (): Dressed => dress(base!, garb);
  const build = (data: AvatarAssets | null) => {
    if (!av || !data) return null;
    const sk = new Skel(av.b);
    try { return { sk, model: new AvatarModel(data, look0(), sk, opt.stage) }; }
    catch (e) { sk.skeleton.dispose(); sk.suit.dispose(); console.warn('[avatar] 装不上，沿用旧人物', e); return null; }
  };
  const ready = av && build(avatarReady(av));
  let sk = ready?.sk ?? new Skel(), an = new Animator(sk);
  inner.add(sk.root); if (ready) { avatar = ready.model; inner.add(avatar.root); }
  const { GRIP } = sk.dims;
  // 挂点
  const node = (b: string | null, x: number, y: number, z: number, rx = 0) => { const n = new THREE.Object3D(); n.position.set(x, y, z); n.rotation.x = rx; (b ? sk.b(b) : inner).add(n); return n; }, HP = Math.PI / 2;
  const A = { handR: node('handR', GRIP[0], GRIP[1], GRIP[2], HP), handL: node('handL', -GRIP[0], GRIP[1], GRIP[2], HP), back: node('chest', 0, 0.1, -0.115), head: node('head', 0, 0.117, 0.004), chest: node('chest', 0, 0.06, 0.1), relic: node(null, 0.5, 1.4, -0.08), hips: node('hips', 0, 0.05, -0.1), footL: node('footL', 0, 0, 0.01), footR: node('footR', 0, 0, 0.01), board: node(null, 0, 1, -0.2) }; A.head.scale.setScalar(0.76); // 头顶飞具按旧头围制作
  // 身体
  let body!: Inst, bodyRef!: Body, hide = '\0', ft: ReturnType<typeof faceTexture> | undefined; const face = new THREE.Vector2();
  const uniform = () => avatar?.u ?? body.mats[0].u, casts = () => avatar?.main.castShadow ?? body.meshes[0]?.castShadow ?? true;
  // 建模头：资产已就绪就直接装上，否则先用旧头，载好了再换(进世界的墨幕会等它，见 world/index.ts)；装不上就一直用旧头
  const pick0 = opt.bust !== undefined ? parseBust(opt.bust) : gu || av ? null : bustUse.pick, own = (v: string | undefined, c: string) => v === 'look' ? c : v, pick = pick0 && { ...pick0, hair: own(pick0.hair, O.hair), skin: own(pick0.skin, O.skin) };
  let bust: Bust | null = null; const fit = () => { const a = pick && bustReady(pick.id); if (!a || bust) return false; try { bust = new Bust(a, pick, sk, O.fem); inner.add(bust.root); return true; } catch (e) { console.warn('[bust] 装不上，沿用旧头', e); bust = null; return false; } }; fit();
  const wear = (h: string[]) => { if (avatar) return; ft ??= faceTexture(fs); if (bust) { bust.hood(h.includes('hood')); h = [...h, 'bust']; } const j = h.join(); if (j === hide) return; hide = j; const [, b] = takeBody(bust ? { ...O, skin: bust.skin } : O, h) /* 手与头同一肤色 */, old = body, or = bodyRef; bodyRef = b; body = new Inst(b.bp, { skel: sk, face: ft.tex, radius: 1.5 }); body.meshes.forEach(m => (m as THREE.SkinnedMesh).boundingSphere?.center.set(0, 0.95, 0)); for (const m of body.mats) { m.u.uFrame.value.copy(face); if (old) { m.u.uFlash.value.copy(old.mats[0].u.uFlash.value); m.u.uTint.value.copy(old.mats[0].u.uTint.value); m.u.uFade.value = old.mats[0].u.uFade.value; } } if (old) { const cs = old.meshes[0]?.castShadow ?? true; body.meshes.forEach((m, i) => { m.castShadow = cs && i === 0; }); old.dispose(); or.refs--; } inner.add(body.root); };
  wear([]);
  const veil = (): Veil => ({ k: 0, until: 0, held: false, f: 0, up: false }), rv: Record<ActiveSlot, Veil> = { weapon: veil(), armor: veil(), wing: veil(), relic: veil() }; let clk = 0, mo = 0, lead: string | null = null, /** 上一帧还在做变身那套动作 */ stg = false; const move: ShellMove = { vx: 0, vy: 0, vz: 0, turn: 0, air: 0, hit: 0 };
  const worn: Record<ActiveSlot, Worn | null> = { weapon: null, armor: null, wing: null, relic: null }; let morphs: Morph[] = [], fresh = true, toolVis = 0, dead = false, bd = 0, wheelOn = 0, ws = 0;
  let orbit: Orbit | null = null, dressed = false, rodeAt = -9, bodyLight = false, tucked = false;
  const gear = (sl: Charm) => sl === 'core' ? undefined : worn[sl]?.g;
  let farOn = false, soul0: Element | undefined, last: GearView = {};
  let held0: { d: HeldDef; i: Inst; act: (e: GearEnv) => void; id: string; el?: Element } | null = null;
  const I: AnimIn = { kind: null, tip: 1, two: null, hold: null, tool: null, swing: 0, twoT: null, wing: null, wingKind: null, npc };
  const each = (f: (i: { each(f: (u: MatU) => void): void }) => void) => { f(avatar ?? body); if (bust) f(bust); for (const s of ACTIVE_SLOTS) { const g = worn[s]?.g; g?.pieces.forEach(p => f(p.inst)); g?.shells.forEach(f); } if (hat) f(hat); if (held0) f(held0.i); };
  const edge = (el: Element) => new THREE.Color(ELEMENT_INFO[el].soft);
  const attach = (w: Worn) => { const g = w.g, cs = casts(), bu = uniform(); for (const p of g.pieces) { (p.m === 'body' ? inner : g.wing?.style === 'board' ? A.board : A[p.m]).add(p.inst.root); p.inst.meshes.forEach(m => { if (!cs) m.castShadow = false; }); p.inst.each(u => { u.uTint.value.copy(bu.uTint.value); u.uFade.value = bu.uFade.value; }); } for (const h of g.shells) h.each(u => { u.uTint.value.copy(bu.uTint.value); u.uFade.value = bu.uFade.value; }); if (!g.shell && g.wheel) inner.add(g.wheel.root); if (g.shell) (g.shellAt === 'body' ? inner : A[g.shellAt as 'handR']).add(g.shell.root); };
  /** 换上某一位；make 给空表示卸下。环绕的小法器换了图案接着飘；兵位换灵兽也立即撤旧网格，免得同一件实物画两遍 */
  const put = (slot: ActiveSlot, key: string, make: (() => GearModel) | null, play: boolean): boolean => {
    const cur = worn[slot]; if ((cur?.key ?? '') === key) return false; const old = cur?.g, beast = make && old?.sp; morphs = morphs.filter(m => { if (m.slot !== slot) return true; m.dispose(); return false; });
    if (slot !== 'weapon') { dressed = false; if (!key || old && !key.startsWith(old.sp + ':')) rv[slot] = veil(); }
    if (old) { old.dispose(); worn[slot] = null; }
    if (make) { const g = make(), w: Worn = { g, key, vis: cur?.vis ?? (an.out.stow || an.out.toolOn ? 0 : 1) }; worn[slot] = w; attach(w); if (slot === 'armor') capFin(); if (farOn) thin(g); if (slot !== 'weapon') g.soul(0); if (play && g.sp && g.sp !== beast) { const m = new Morph(slot, g.sp, false, 0); morphs.push(m); inner.add(m.root); } }
    if (slot === 'weapon' && held0) holdSet(held0.id);
    return true;
  };
  /** 兵器：自己那把(种类、代数)接上兵位灵兽的刃。没有 wear 字段的(夺宝者、陈列)按灵兽原来的兵形给一把精铁的 */
  const arm = (g: GearView, play: boolean) => {
    const sp = g.weapon && getSpecies(g.weapon) ? g.weapon : null, sh = isShiny(g.shiny, 'weapon'), own = armOf(g.wear?.hand), type: WeaponType | null = own ? own.type as WeaponType : g.wear ? null : sp ? getSpecies(sp)!.forms.weapon.kind as WeaponType : null, bare = !type && !!g.wear;
    put('weapon', type ? `${type}:${own?.tier ?? 2}:${sp ?? ''}:${sh}` : '', type ? () => createArm(type, own?.tier ?? 2, sp, sh, { skel: sk }) : null, play);
    const w = worn.weapon?.g; I.kind = bare ? 'fist' : type; I.tip = w?.meta?.tip ?? 1; I.two = w?.meta?.two ?? null; soul0 = sp ? getSpecies(sp)!.element : undefined;
  };
  /** 甲、遁、器 */
  const soulSlot = (slot: 'armor' | 'wing' | 'relic', g: GearView, play: boolean) => { const sp = g[slot], sh = isShiny(g.shiny, slot);
    if (!sp && slot === 'armor' && lead) { const id = lead; return put(slot, id + ':wheel', () => createWheel(id, sk), false); }
    return put(slot, sp ? `${sp}:${sh}` : '', sp ? () => createGearModel(slot, sp, sh, sk, av?.b === 'm') : null, play); };
  // 衣装：部件没载好就先穿着原来的，载好再换；帽子跟着头骨走
  let hat: Inst | null = null, dressing = 0; const hatHost = new THREE.Object3D(); hatHost.matrixAutoUpdate = false;
  /** 耳鳍让开帽子：笠檐宽，抬得多；冠只占头顶，不用让 */ const HATCAP: Record<string, number> = { li: 0.066, kui: 0.03, dai: 0.012, guan: 0 }, capFin = () => { const sh = worn.armor?.g.shell; if (sh) sh.cap = hat && garb ? HATCAP[HATS[Math.min(HATS.length - 1, garb.head)]] : 0; };
  const hatOn = () => { hat?.dispose(); hat = null; capFin(); if (!avatar || !garb || garb.head < 0) return; const h = hatOf(garb.head, base!); hatHost.matrix.copy(h.at); sk.b('head').add(hatHost); hat = new Inst(h.bp, { noMotes: true }); hatHost.add(hat.root); const cs = casts(), u0 = uniform(); hat.meshes.forEach(m => { m.castShadow = cs; }); hat.each(u => { u.uTint.value.copy(u0.uTint.value); u.uFade.value = u0.uFade.value; }); capFin(); };
  const clothe = (): void => { const id = ++dressing; if (!avatar || !base) return; const a = look0(), go = (d: AvatarAssets | null) => { if (dead || id !== dressing || !d || !avatar) return; avatar.dress(d, a, hatFlags(garb?.head ?? -1)); hatOn(); }, d = avatarReady(a); if (d) go(d); else void waitAvatar(a).then(go); };
  const slotAt = (s: ActiveSlot, out: THREE.Vector3) => { const ws = worn.wing?.g.wing?.style ?? (worn.wing?.g.shell ? 'feet' : 'back'), n = s === 'weapon' ? (worn.weapon?.g.pieces[0]?.m === 'handL' ? A.handL : A.handR) : s === 'armor' ? A.chest : s === 'wing' ? (ws === 'feet' ? A.footL : ws === 'board' ? A.board : ws === 'hips' ? A.hips : ws === 'head' ? A.head : A.back) : A.relic; n.getWorldPosition(out); inner.worldToLocal(out); if (s === 'armor') out.z -= 0.08; if (s === 'wing' && ws === 'feet') out.x = 0; return out; };
  /** 法器融进身体的落点(世界坐标)：坐骑令进胸口 */ const flightAt = (sl: Charm, out: THREE.Vector3) => inner.localToWorld(slotAt(sl === 'core' || sl === 'relic' && tucked ? 'armor' : sl, out));
  /** 工具上附着兵位灵兽的元素；没有兵位灵兽就是一件素的工具 */ const soulOf = (id: string) => getItem(id)?.tool ? soul0 : undefined;
  const holdSet = (id: string | null) => { const el = id ? soulOf(id) : undefined; if ((held0?.id ?? null) === id && held0?.el === el) return; if (held0) { held0.i.dispose(); held0 = null; } const d = id ? held(id, el) : null; if (d) { const i = new Inst(d.bp, { glow: d.glow }); A[d.key === 'book' ? 'handL' : 'handR'].add(i.root); const cs = casts(); i.meshes.forEach(m => { if (!cs) m.castShadow = false; }); held0 = { d, i, act: rigAnims(i), id: id!, el }; } I.hold = d?.key ?? null; I.tool = d?.tool ?? null; I.swing = d?.swing ?? 0; I.twoT = d?.two ?? null; };
  const thin = (g: GearModel) => { const cs = !farOn && casts(); for (const p of g.pieces) { if (p.inst.pts) p.inst.pts.visible = !farOn; if (g.slot === 'relic' || g.slot === 'weapon') p.inst.meshes.forEach(m => { m.castShadow = cs && !(m.material as THREE.Material).transparent; }); } };
  let foc: THREE.Vector3 | null = null, flT = 0, flD = 1, flA = .8, cf: Face = 'open'; const rp = new V(0.5, 1.4, -0.08), rt = new V(); let rs = Math.random() * 6;
  let bun: Inst | null = null;
  /** 换了骨架：蒙在身上的甲与靴重造一份 */
  const refit = () => { for (const s of ['armor', 'wing'] as const) if (worn[s]) { worn[s]!.key = ''; soulSlot(s, last, false); } wear([]); clothe(); };
  // 实体根节点的可见性由视锥管理。只隐藏内层，武器和人物一起出现；网慢时先露出旧模型，不让人凭空消失。
  let shy: ReturnType<typeof setTimeout> | undefined, waiting = !!av && !avatar;
  if (av && !avatar) { inner.visible = false; shy = setTimeout(() => { waiting = false; inner.visible = true; }, 2000); }
  if (av && !avatar) void waitAvatar(look0()).then(data => {
    clearTimeout(shy); if (dead) return;
    waiting = false; inner.visible = true;
    if (!data) return;
    const u = uniform(), cs = casts(), next = build(data); if (!next) return;
    opt.beforeSwap?.();
    // 调用者和已挂上的武器都持有原挂点，切骨架时保留这些对象。
    const old = sk; sk = next.sk; an = new Animator(sk);
    for (const a of Object.values(A)) if (a.parent instanceof THREE.Bone) sk.b(a.parent.name).add(a);
    const [x, y, z] = sk.dims.GRIP; A.handL.position.set(-x, y, z); A.handR.position.set(x, y, z);
    old.root.removeFromParent(); old.skeleton.dispose(); old.suit.dispose();
    const v = avatar = next.model; inner.add(sk.root, v.root);
    v.u.uFlash.value.copy(u.uFlash.value); v.u.uTint.value.copy(u.uTint.value); v.u.uFade.value = u.uFade.value;
    v.main.castShadow = cs; v.face(cf); v.thin(farOn); body.dispose(); bodyRef.refs--; ft?.free(); refit();
  });
  if (pick && !bust) void loadBust(pick.id).then(() => { if (dead || !fit()) return; const u0 = uniform(), cs = casts(); bust!.each(u => { u.uFlash.value.copy(u0.uFlash.value); u.uTint.value.copy(u0.uTint.value); u.uFade.value = u0.uFade.value; }); bust!.main.castShadow = cs; bust!.face(cf); bust!.thin(farOn); refit(); });
  if (gu?.hold) holdSet(gu.hold);

  const upd = (dt: number, s: AnimState) => {
    if (dead) return; tick(); dt = Math.min(dt, 0.25); an.update(dt, s, I, root); const o = an.out, W = an.W, P = an.P; A.handR.rotation.y = o.roll[0]; A.handL.rotation.y = o.roll[1];
    // 回影落点已经同步到实体，飞行期间只显示墨身，保留骨架更新供残影使用。
    inner.visible = !waiting && !(an.ult?.style === 'shadow' && an.ult.t >= .15 && an.ult.t < .63);
    if (o.face !== cf) { cf = o.face; if (avatar) avatar.face(cf); else { faceOffset(cf, face); for (const m of body.mats) m.u.uFrame.value.copy(face); bust?.face(cf); } } bust?.update(dt);
    if (flT > 0) { flT = Math.max(0, flT - dt); const a = flA * Math.min(1, (flT / flD) * 1.5); each(i => i.each(u => { u.uFlash.value.w = a; })); }
    // 装备环境
    const m = root.matrixWorld, pit = Math.max(-0.6, Math.min(0.6, (s.pitch ?? 0.3) - 0.3)); env.t = T.value; env.dt = dt; env.vel.copy(an.vel); env.speed = s.speed; env.air = s.airborne ? 1 : 0; env.pulse = o.pulse; env.cast = o.cast; env.draw = o.draw; env.open = o.open; env.spread = o.spread; env.flap = o.flap; env.ground = m.elements[13] - (s.anim === 'swim' || env.air ? 9 : 0); env.aim.set(0, -Math.sin(pit), Math.cos(pit)).transformDirection(m); if (foc) env.look.copy(foc); else env.look.set((s.look ?? 0) * 3, 1.4 - pit * 5, 6).applyMatrix4(m);
    // 踏板遁：显现时飞落脚下
    const wg = I.wing; if (wg?.style === 'board') { const board = o.board || wg.mounted ? 1 : 0; bd += (board - bd) * (1 - Math.exp(-dt * 11)); if (fresh) bd = board; const k = bd * bd * (3 - 2 * bd), at = wg.at ?? [0, 0, 0], wh = !!wg.wheel; v0.set(wh ? 0 : 0.02, wh ? 0.02 : 0.0, wh ? -0.26 : -0.21).applyQuaternion(W.chest).add(P.chest); q0.copy(W.chest).multiply(q1.setFromEuler(EB.set(wh ? 0 : -HP, wh ? HP : 0, wh ? 0 : 0.42, 'ZXY'))); v1.set(at[0], at[1] - 0.005, at[2]).applyQuaternion(W.root).add(P.root); A.board.position.lerpVectors(v0, v1, k); A.board.position.z -= Math.sin(k * Math.PI) * 0.35; A.board.quaternion.copy(q0).slerp(W.root, k); A.board.scale.setScalar(wh ? 0.3 + 0.7 * k : 0.62 + 0.38 * k); wheelOn = k; } void wheelOn;
    // 背翼与尾在地面收小，免得从身后把人和兵器全挡住；腾空才舒展到原尺寸
    ws = fresh ? o.spread : ws + (o.spread - ws) * (1 - Math.exp(-dt * 7)); { const k = Math.min(1, ws * 1.15); A.back.scale.setScalar(0.74 + 0.26 * k); A.hips.scale.setScalar(0.58 + 0.42 * k); }
    // 法器：随身漂浮，施法时移到身前
    rs += dt; const f = Math.max(o.relicFwd, clk < rv.relic.until ? 1 : 0), lk = 1 - Math.exp(-dt * 6), hi = I.kind === 'bow' || I.kind === 'lute' ? 1 : 0, dn = s.anim === 'dead'; /* 器展开后在左，左手持弓抱琴时让到肩后 */ rt.set((0.47 + 0.05 * hi + (worn.armor?.g.wheel ? 0.6 * mo : 0) /* 身后张着刃轮，让到轮子外面 */) * (1 - f) + 0.12 * f, 1.42 + 0.34 * hi * (1 - f) + 0.06 * f + Math.sin(rs * 1.7) * 0.035, (-0.06 - 0.26 * hi) * (1 - f) + 0.66 * f); if (dn) rt.set(0.55, 0.2, 0.1); else if (s.anim === 'swim') rt.y = 1.5; else if (an.C[3] > 0.5) rt.set(0.8, 1.35 + Math.sin(rs * 1.7) * 0.04, 0.3); // 持续展开时留出脸和肩甲的位置。
    if (s.parts && !dn) { rt.x = .8; rt.y += .14; }
    A.relic.scale.setScalar(s.parts ? 1.42 : 1); rt.addScaledVector(an.loc, -0.022); if (fresh) rp.copy(rt); else rp.lerp(rt, lk); A.relic.position.copy(rp); if (s.rise) A.relic.position.y += riseY(s.rise.t, s.anim === 'swim'); A.relic.rotation.y = Math.sin(rs * 0.6) * 0.3 * (1 - f); A.relic.rotation.z = Math.sin(rs * 0.9) * 0.05;
    // 兵器显隐：手持工具/游泳/采集时化光收起
    const w = worn.weapon; if (w) { const want = o.toolOn || o.stow ? 0 : 1; w.vis = fresh ? want : Math.min(1, Math.max(0, w.vis + (want ? dt : -dt) * 5)); } if (held0) { const want = o.toolOn && !(o.stow && !npc && s.anim !== 'work') ? 1 : 0; toolVis = fresh ? want : Math.min(1, Math.max(0, toolVis + (want ? dt : -dt) * 7)); held0.i.root.visible = toolVis > 0.03; held0.i.root.scale.setScalar(0.4 + 0.6 * toolVis); held0.act(env); }
    if (s.anim === 'eat') { if (!bun) { bun = new Inst(held('@bun')!.bp); A.handR.add(bun.root); } bun.root.visible = true; bun.root.scale.setScalar(1 - 0.12 * Math.floor((s.t * 1.1) % 4)); } else if (bun) bun.root.visible = false;
    // 化形演出：残影汇到那一位，汇到了那一位就显现一下
    if (morphs.length) { for (const q of morphs) { q.update(dt, slotAt(q.slot, v0)); const g = q.reverse ? null : worn[q.slot]; if (!g) continue; if (q.slot !== 'weapon' && q.p > 0.6 && !q.shown) { q.shown = true; reveal(q.slot, 0.8); } } if (morphs.some(q => q.done)) morphs = morphs.filter(q => { if (q.done) q.dispose(); return !q.done; }); }
    veils(dt, s, o.pulse);
    if (w) { const k = 1 - w.vis; if (w.g.pieces[0]?.inst.mats[0]?.u.uDis.value !== k) w.g.dissolve(k, k > 0 && w.g.el ? edge(w.g.el) : undefined); }
    // 低帧率可能一步退到零；仍要让壳跑完最后一次更新，刃轮的收势比小件飞回更长。
    for (const sl of ACTIVE_SLOTS) {
      const q = worn[sl]; if (!q) continue;
      if (sl === 'weapon' ? q.vis > 0 : rv[sl].k > 0 || q.g.shells.some(h => h.root.visible)) q.g.update(dt, s, env, move);
    }
    /* 骑着时人还没摆上鞍，等 entities.ts 摆好了再来叫 */ if (!s.ride) alignOrbit(s, dt);
    shine(s); fresh = false;
  };
  const alignOrbit = (s: AnimState, dt = 0) => {
    if (orbitMode(s) !== 'off' && (worn.relic || s.orbit?.mode === 'all' && (worn.armor || worn.wing || last.core))) {
      if (!orbit) { orbit = new Orbit(); inner.add(orbit.root); dressed = false; orbit.onFuse = (c, k) => { if (flT > 0 && flA > k) return; flA = k; flT = flD = .2; each(i => i.each(u => u.uFlash.value.set(c.r, c.g, c.b, flA))); }; }
      if (!dressed) { dressed = true; orbit.dress(gear, last.core); }
      A.head.getWorldPosition(v1);
      orbit.update(dt, s, v1, gear, rv, flightAt, lead ? s.rise?.t ?? RISE.end : null, uniform().uFade.value);
    } else orbit?.reset();
    if (orbit?.root.visible && worn.relic && !rv.relic.k && !lead) A.relic.position.copy(inner.worldToLocal(v0.copy(orbit.items[2].p)));
  };
  const tc = new THREE.Color();
  // 外发光：这个人身上哪一位最亮就取它的亮度与光色，登记给发光流程(render/glow.ts)；排上了座就不画便宜的几何外晕。身体的轮廓也被照亮
  const lamp = new Lamp(root, () => sk.b('hips'), () => bodyLight && avatar ? { mesh: avatar.main, geo: avatar.lite } : null, () => LIMB.map(b => sk.b(b)));
  // 蓄力时聚在胸口的那团光：只画进发光小画布，从背后看是身子四周透出来的一圈
  let orb: THREE.Mesh | null = null, charge = 0, bang = 0; const spark = () => { const l = coreLight(); A.chest.add(l); return l; };
  /** 一位灵体的光色 */ const hue = (g: GearModel | undefined, out: THREE.Color) => { const u = g?.shell?.u.uBeam ?? g?.pieces.find(p => p.inst.soul)?.inst.soul?.uBeam; return u ? out.copy(u.value) : out.copy(beamColor(ELEMENT_INFO[g?.el ?? 'light'].color)); };
  const shine = (s: AnimState) => {
    let k = 0, sum = 0; lamp.color.setRGB(0, 0, 0); for (const sl of ACTIVE_SLOTS) { const w = worn[sl], g = w ? w.g.glow * (sl === 'weapon' ? 0.6 : 1) : 0; if (!g) continue; k = Math.max(k, g); sum += g; lamp.color.add(hue(w!.g, tc).multiplyScalar(g)); }
    if (sum) lamp.color.multiplyScalar(1 / sum); if (charge > 0.01 || orb?.visible) { orb ??= spark(); orb.visible = charge > 0.01; orb.scale.setScalar(0.05 + 0.1 * charge); if (!sum) hue(worn.weapon?.g ?? worn.armor?.g, lamp.color); (orb.material as THREE.MeshBasicMaterial).color.copy(lamp.color).lerp(tc.setRGB(1, 1, 1), 0.06).multiplyScalar(2.2 * charge); (orb.material as THREE.MeshBasicMaterial).opacity = 0.35 * charge; /* 光料的不透明度记的是金光占多少：光点中心带一点金 */ k = Math.max(k, 0.22 * charge); }
    /* 离了地，脚下的地光就收掉 */ lamp.pool = s.rise ? Math.max(0, 1 - riseY(s.rise.t) / 0.3) : s.airborne || s.ride || s.anim === 'swim' ? Math.max(0, lamp.pool - 0.1) : Math.min(1, lamp.pool + 0.1); /* 法器融进来、飞出去那一下，整个人跟着亮 */ const fl = orbit?.flare ?? 0; if (fl > .01) { tc.copy(orbit!.tint); if (k) lamp.color.lerp(tc, .6 * fl); else lamp.color.copy(tc); k = Math.max(k, .85 * fl * fl); } lamp.wide = bang + .3 * fl; const u = uniform(), dim = u.uFade.value * (avatar ? (avatar.main.material as THREE.Material).opacity : 1); /* 贴近镜头、隐身时一起淡 */ bodyLight = k > 0; if (!bodyLight) lamp.pool = 0;
    lamp.set(Math.max(k, orbit?.root.visible ? .16 : 0) * dim); const cheap = lamp.seat < 0; for (const sl of ACTIVE_SLOTS) worn[sl]?.g.shells.forEach(h => { h.cheap = cheap; });
    const a = avatar?.u.uAura; if (a) a.value.set(lamp.color.r, lamp.color.g, lamp.color.b, Math.min(1.1, k));
  };
  const reveal = (slot: ActiveSlot, sec: number) => {
    if (lead) { for (const s of ['armor', 'wing'] as const) worn[s]?.g.shells.forEach(h => h.sweep()); }
    else worn[slot]?.g.shells.forEach(h => h.sweep());
    const r = rv[slot]; if (r.k < 0.5 && !r.up) r.f = 1; else r.f = Math.max(r.f, 0.5); r.until = Math.max(r.until, clk + (slot === 'weapon' ? sec + LINGER : Math.max(.7, sec + .3))); };
  /** 四位灵体的显隐：甲遁与器飞行并凝成，兵器只增强光刃；变身时全部常显、更亮、更外扩 */
  const veils = (dt: number, s: AnimState, pulse: number) => {
    clk += dt; if (s.ride) rodeAt = clk; const m1 = lead ? 1 : 0, R = s.rise && lead ? s.rise.t : null; if (R !== null) mo = Math.min(1, Math.max(0, (R - RISE.leap) / 0.14)); else mo = fresh ? m1 : lead ? Math.min(1, mo + dt / 0.2) : Math.max(0, mo - dt / 0.5); /* 光跟着动作走：兵器在转身那一圈最亮，刃尾弹开时整身最亮 */ const arm = R === null ? 1 : armLit(R), top = R === null ? 0 : burst(R), more = 1 + 0.35 * top; bang = 0.5 * top; charge = R === null ? 0 : coreLit(R); const rich = farOn || !soulFx.rich ? 0 : mo > 0.5 ? 2 : 1, still = s.anim === 'dead' || s.anim === 'sleep';
    move.ult = an.ult; move.vx = an.loc.x; move.vy = s.airborne ? an.loc.y : 0; move.vz = an.loc.z; move.turn = an.turn; move.air = s.airborne || s.rise && riseY(s.rise.t) > 0.05 ? 1 : 0; move.hit = Math.max(pulse, s.hurt ?? 0);
    for (const sl of ACTIVE_SLOTS) {
      const w = worn[sl], r = rv[sl]; r.f = s.lit === sl ? 1 : Math.max(0, r.f - dt / 0.35); if (!w) { r.k = 0; r.up = false; continue; }
      if (sl === 'relic' && (lead || clk < r.until || r.held || !r.k)) tucked = !!lead && !!worn.armor?.g.wheel && clk >= r.until;
      const on = !!lead || r.held || clk < r.until || sl === 'wing' && s.anim === 'glide', solid = sl === 'weapon', up = on && !still, kr = R !== null || stg ? w.g.rise(up ? R : null) : 1;
      if (up && !r.up && r.k < .5 && solid) r.f = 1;
      r.up = up;
      const dark = solid && R !== null && R < RISE.leap - .02, k0 = r.k;
      if (dark) { r.f = 0; r.k = Math.max(0, r.k - dt / .1); }
      else if (R !== null && !solid && up) r.k = R < RISE.open - .03 ? Math.max(0, r.k - dt / .2) : Math.max(kr, 0);
      else {
        const enter = solid ? R !== null ? .05 : IN : clk - rodeAt < .6 ? FLASH_IN : FLY_IN;
        const time = up ? enter : solid ? OUT : FLY_OUT;
        r.k = fresh && !r.until ? +up : THREE.MathUtils.clamp(r.k + (up ? dt : -dt) / time, 0, 1);
      }
      const k = r.k;
      if (R !== null ? k0 < .1 && k >= .1 : !solid && k0 < ARRIVE && k >= ARRIVE) r.f = 1;
      /* 刚凝成时先亮一下再落稳 */ const f = r.f * r.f * k;
      // 刃轮张开时器已并入胸甲，只在另放器位幻技时展开原模型。
      if (sl === 'relic' && tucked) { if (w.g.lit) w.g.soul(0); continue; }
      if (solid) {
        const power = k * (1 + mo);
        w.g.long(1 + .18 * power);
        w.g.soul(w.vis, 1 + .28 * power + .12 * f, 0, rich, arm * (1 + .25 * f + .2 * top), .48 * f + .5 * (arm - 1));
      } else if (k > 0) w.g.soul((R !== null ? k : THREE.MathUtils.smoothstep(k, ARRIVE - .04, 1)) * (s.orbit?.local === false && sl !== 'relic' ? .65 : 1), 1 + 0.5 * r.f + 0.22 * mo, 0.05 * (1 - k) + 0.012 * mo, rich, more, sl === 'armor' && R !== null ? 0 : 0.8 * f); else if (w.g.lit) w.g.soul(0);
      if (s.parts && (sl === 'relic' || sl === 'wing')) w.g.plate(.82);
      if (sl === 'armor') w.g.grand(!!lead && up && (R === null || R > RISE.open));
    }
    stg = R !== null;
    const W = worn.wing?.g, show = rv.wing.k > ARRIVE - .08; I.wide = worn.armor?.g.shell ? rv.armor.k : 0; I.wing = show ? W?.wing ?? null : null; I.wingKind = show ? W?.kind ?? null : null;
  };
  const M: HumanExt = {
    root, height: (av ? FIG[av.b].TALL : 1.72) * H, radius: 0.4, get anim() { return an; }, get falls() { return an.falls; }, get palmSide() { return an.palmSide; }, get palmAnchor() { return an.palmAnchor; }, get bust() { return bust; }, get avatar() { return avatar; }, anchors: { handR: A.handR, handL: A.handL, back: A.back, head: A.head, chest: A.chest, relic: A.relic }, update: upd, gear: s => worn[s]?.g ?? null,
    recolor(l) { if (!avatar || gu) return false; if (avatarUse.preset) return true; const b = avatarOf(l); if (!avatar.recolor(dress(b, garb))) return false; base = b; return true; },
    slotPoint(slot, out) {
      if (slot === 'weapon' && worn.weapon) {
        const hand = worn.weapon.g.pieces[0]?.m === 'handL' ? A.handL : A.handR;
        return hand.localToWorld(out.set(0, I.tip * .55, 0));
      }
      return inner.localToWorld(slotAt(slot, out));
    },
    setGear(g: GearView) { if (dead) return; if (last.core !== g.core) dressed = false; last = g; arm(g, !fresh); for (const s of ['armor', 'wing', 'relic'] as const) soulSlot(s, g, !fresh); const n = garbOf(g.wear); if (!gu && JSON.stringify(n) !== JSON.stringify(garb)) { garb = n; clothe(); } },
    setUltGauge(style, seg, pins = 0) {
      const w = worn.armor?.g.wheel; if (!w) return;
      w.gauge(Math.max(0, Math.min(9, seg | 0)));
      w.pins = style === 'recall' ? Math.min(3, pins) : 0;
    },
    reveal, hold(slot, on) { rv[slot].held = on; }, setMorph(sp) { if (sp && !lead) { for (const s of ACTIVE_SLOTS) rv[s].f = 1; rv.relic.until = 0; } if (lead !== sp) {
      an.ult = undefined; lead = sp; if (!last.armor) soulSlot('armor', last, false);
      const w = worn.armor?.g.wheel; if (w) w.pins = 0;
    } },
    alignOrbit, resetOrbit: () => orbit?.reset(), setHold: holdSet,
    morphIn(slot, _el, grand) { if (dead || fresh) return; const w = worn[slot]; if (grand) { for (const m of morphs) if (m.slot === slot) m.dispose(); morphs = morphs.filter(m => m.slot !== slot); } if (!w?.g.sp || morphs.some(m => m.slot === slot && !m.reverse)) return; const m = new Morph(slot, w.g.sp, false, grand ? 0.3 : 0, true, grand); morphs.push(m); inner.add(m.root); },
    settle() { for (const m of morphs) m.dispose(); morphs = []; worn.weapon?.g.dissolve(0); }, focus(p) { foc = p; }, far(on) { if (on === farOn) return; farOn = on; avatar?.thin(on); bust?.thin(on); for (const s of ACTIVE_SLOTS) { const g = worn[s]?.g; if (g) thin(g); } },
    flash(c, d) { tc.set(c); flA = .8; flT = flD = Math.max(0.06, d); each(i => i.each(u => u.uFlash.value.set(tc.r, tc.g, tc.b, 0.8))); },
    fade(k) { each(i => i.each(u => { u.uFade.value = k; })); },
    tint(c, k) { if (c) tc.set(c); each(i => i.each(u => { if (c) u.uTint.value.set(tc.r, tc.g, tc.b, Math.min(0.95, k)); else u.uTint.value.w = 0; })); },
    dispose() { if (dead) return; dead = true; orbit?.dispose(); lamp.dispose(); (orb?.material as THREE.Material | undefined)?.dispose(); for (const m of morphs) m.dispose(); for (const s of ACTIVE_SLOTS) worn[s]?.g.dispose(); held0?.i.dispose(); hat?.dispose(); bun?.dispose(); bust?.dispose(); if (avatar) avatar.dispose(); else { body.dispose(); bodyRef.refs--; ft?.free(); } sk.skeleton.dispose(); sk.suit.dispose(); root.removeFromParent(); },
  };
  return M;
};
