/**
 * 人物模型入口：玩家/NPC/夺宝者。createHuman(look, {npc, bust})：npc 为 NpcDef.id，或 'raider' 表示夺宝者扮相；bust 换用 Blender 建模的头(缺省不启用)。
 * 身体与护甲蒙皮到同一骨架；兵器挂手、羽翼挂背(或足/腰/头/踏板)、法器随身漂浮；setGear 增量换装并播放幻化演出。
 */
import * as THREE from 'three';
import type { ActiveSlot, Element, WeaponType } from '../../../shared/types';
import { ACTIVE_SLOTS } from '../../../shared/types';
import type { GearView } from '../../../shared/protocol';
import { getItem, getNpc } from '../../../shared/data';
import { ELEMENT_INFO } from '../../../shared/data/elements';
import type { AnimState, CreateHuman, HumanModel } from '../../contract';
import { createGearModel, type GearModel } from './gear';
import { newEnv, rigAnims, type GearEnv } from './gear/anim';
import { Inst, T, tick, type MatU } from './gear/mat';
import type { Blueprint } from './gear/mesh';
import { Animator, type AnimIn } from './human/anim';
import { buildBody, outfitOf, type Outfit } from './human/body';
import { avatarOf } from '../../../shared/avatar';
import { AvatarModel } from './human/avatar';
import { avatarReady, avatarUse, npcAvatar, waitAvatar, type AvatarAssets } from './human/avatar-load';
import { Bust } from './human/bust';
import { bustReady, bustUse, loadBust, parseBust } from './human/bust-load';
import { faceOffset, faceTexture, type Face, type FaceSpec } from './human/face';
import { Morph } from './human/morph';
import { guiseOf, raiderOf } from './human/npc';
import { FIG, Skel } from './human/rig';
import { held, type HeldDef } from './human/tools';

// ───────── 身体蓝图缓存 ─────────
interface Body { bp: Blueprint; refs: number }
const bodies = new Map<string, Body>();
const takeBody = (o: Outfit, hide: string[]): [string, Body] => { const k = JSON.stringify(o) + hide.join(), h = bodies.get(k); if (h) { bodies.delete(k); bodies.set(k, h); h.refs++; return [k, h]; } const b: Body = { bp: buildBody(o, hide), refs: 1 }; bodies.set(k, b); let idle = 0; for (const x of bodies.values()) if (!x.refs) idle++; for (const [q, x] of bodies) { if (idle <= 8) break; if (!x.refs) { x.bp.solid?.dispose(); x.bp.glass?.dispose(); bodies.delete(q); idle--; } } return [k, b]; };

interface Worn { g: GearModel; key: string; show: number; vis: number }
const V = THREE.Vector3, v0 = new V(), v1 = new V(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), EB = new THREE.Euler();
/** 异色标记：模拟层以单字母串给出 w 兵 / a 甲 / y 翼 / r 器；界面预览可直接写部位全名 */
const MARK: Record<ActiveSlot, string> = { weapon: 'w', armor: 'a', wing: 'y', relic: 'r' }, isShiny = (s: string | undefined, slot: ActiveSlot) => !!s && (s.includes(slot) || (/^[waryc]*$/.test(s) && s.includes(MARK[slot])));

export interface HumanExt extends HumanModel { /** 注视点(世界坐标)：兵器与护甲上的眼睛看向它；null=看前方 */ focus(p: THREE.Vector3 | null): void; /** 陈列/头像用：立即跳过幻化演出 */ settle(): void; /** 远处(true)：关掉装备粒子与小件投影，省绘制 */ far(on: boolean): void; anim: Animator; /** 建模头(启用且载好后) */ readonly bust: Bust | null; readonly avatar: AvatarModel | null; gear(slot: ActiveSlot): GearModel | null }

export const createHuman: CreateHuman = (look, opt = {}): HumanExt => {
  const def = opt.npc && opt.npc !== 'raider' ? getNpc(opt.npc) : undefined, gu = def ? guiseOf(def) : opt.npc === 'raider' ? raiderOf(look) : null, O = gu?.o ?? outfitOf(look), fs: FaceSpec = gu?.face ?? { iris: O.acc, brow: O.hair, skin: O.skin, fem: O.fem }, npc = !!def, H = O.tall ?? 1;
  const root = new THREE.Group(), inner = new THREE.Group(), env: GearEnv = newEnv(); root.name = 'human'; root.add(inner); inner.scale.setScalar(H);
  const av = avatarUse.on && opt.bust === undefined ? def ? npcAvatar(def.id) : gu?.av ?? avatarUse.preset ?? avatarOf(look) : null;
  let avatar: AvatarModel | null = null;
  const build = (data: AvatarAssets | null) => {
    if (!av || !data) return null;
    const sk = new Skel(av.b);
    try { return { sk, model: new AvatarModel(data, av, sk) }; }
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
  const wear = (h: string[]) => { if (avatar) return avatar.wear(h); ft ??= faceTexture(fs); if (bust) { bust.hood(h.includes('hood')); h = [...h, 'bust']; } const j = h.join(); if (j === hide) return; hide = j; const [, b] = takeBody(bust ? { ...O, skin: bust.skin } : O, h) /* 手与头同一肤色 */, old = body, or = bodyRef; bodyRef = b; body = new Inst(b.bp, { skel: sk, face: ft.tex, radius: 1.5 }); body.meshes.forEach(m => (m as THREE.SkinnedMesh).boundingSphere?.center.set(0, 0.95, 0)); for (const m of body.mats) { m.u.uFrame.value.copy(face); if (old) { m.u.uFlash.value.copy(old.mats[0].u.uFlash.value); m.u.uTint.value.copy(old.mats[0].u.uTint.value); m.u.uFade.value = old.mats[0].u.uFade.value; } } if (old) { const cs = old.meshes[0]?.castShadow ?? true; body.meshes.forEach((m, i) => { m.castShadow = cs && i === 0; }); old.dispose(); or.refs--; } inner.add(body.root); };
  wear([]);
  const worn: Record<ActiveSlot, Worn | null> = { weapon: null, armor: null, wing: null, relic: null }, leaving: { g: GearModel; t: number }[] = []; let morphs: Morph[] = [], fresh = true, toolVis = 0, dead = false, bd = 0, wheelOn = 0, ws = 0;
  let held0: { d: HeldDef; i: Inst; act: (e: GearEnv) => void; id: string; el?: Element } | null = null;
  const I: AnimIn = { kind: null, tip: 1, two: null, hold: null, tool: null, swing: 0, twoT: null, wing: null, wingKind: null, npc };
  const each = (f: (i: { each(f: (u: MatU) => void): void }) => void) => { f(avatar ?? body); if (bust) f(bust); for (const s of ACTIVE_SLOTS) worn[s]?.g.pieces.forEach(p => f(p.inst)); if (held0) f(held0.i); };
  const edge = (el: Element) => new THREE.Color(ELEMENT_INFO[el].soft);
  const attach = (w: Worn) => { const g = w.g, cs = casts(), bu = uniform(); for (const p of g.pieces) { (p.m === 'body' ? inner : g.wing?.style === 'board' ? A.board : A[p.m]).add(p.inst.root); p.inst.meshes.forEach(m => { if (!cs) m.castShadow = false; }); p.inst.each(u => { u.uTint.value.copy(bu.uTint.value); u.uFade.value = bu.uFade.value; }); } };
  const put = (slot: ActiveSlot, sp: string | undefined, shiny: boolean, delay: number, play: boolean): boolean => {
    const key = sp ? `${sp}:${shiny ? 1 : 0}` : '', cur = worn[slot]; if ((cur?.key ?? '') === key) return false; const old = cur?.g; morphs = morphs.filter(m => { if (m.slot !== slot) return true; m.dispose(); return false; });
    if (old) { if (play) { old.dissolve(0.02, edge(old.pal.sp.element)); leaving.push({ g: old, t: 0 }); if (!sp) { const m = new Morph(slot, old.sp, true); morphs.push(m); inner.add(m.root); } } else old.dispose(); worn[slot] = null; }
    if (sp) { const g = createGearModel(slot, sp, shiny, sk), w: Worn = { g, key, show: 1, vis: 1 }; worn[slot] = w; attach(w); if (farOn) thin(g); if (play) { g.dissolve(1, edge(g.pal.sp.element)); const m = new Morph(slot, sp, false, delay); morphs.push(m); inner.add(m.root); } }
    if (slot === 'armor') wear(worn.armor?.g.hide ?? []); if (slot === 'weapon') { const g = worn.weapon?.g; I.kind = (g?.kind as WeaponType) ?? null; I.tip = g?.meta?.tip ?? 1; I.two = g?.meta?.two ?? null; if (held0) holdSet(held0.id); } if (slot === 'wing') { const g = worn.wing?.g; I.wing = g?.wing ?? null; I.wingKind = g?.kind ?? null; }
    return true;
  };
  const slotAt = (s: ActiveSlot, out: THREE.Vector3) => { const n = s === 'weapon' ? (worn.weapon?.g.pieces[0]?.m === 'handL' ? A.handL : A.handR) : s === 'armor' ? A.chest : s === 'wing' ? (I.wing?.style === 'feet' ? A.footL : I.wing?.style === 'hips' ? A.hips : I.wing?.style === 'head' ? A.head : A.back) : A.relic; n.getWorldPosition(out); inner.worldToLocal(out); if (s === 'armor') out.z -= 0.08; if (s === 'wing' && I.wing?.style === 'feet') out.x = 0; return out; };
  /** 工具上附着兵位灵兽的元素；没有兵位灵兽就是一件素的工具 */ const soulOf = (id: string) => getItem(id)?.tool ? worn.weapon?.g.pal.sp.element : undefined;
  const holdSet = (id: string | null) => { const el = id ? soulOf(id) : undefined; if ((held0?.id ?? null) === id && held0?.el === el) return; if (held0) { held0.i.dispose(); held0 = null; } const d = id ? held(id, el) : null; if (d) { const i = new Inst(d.bp, { glow: d.glow }); A[d.key === 'book' ? 'handL' : 'handR'].add(i.root); const cs = casts(); i.meshes.forEach(m => { if (!cs) m.castShadow = false; }); held0 = { d, i, act: rigAnims(i), id: id!, el }; } I.hold = d?.key ?? null; I.tool = d?.tool ?? null; I.swing = d?.swing ?? 0; I.twoT = d?.two ?? null; };
  let farOn = false; const thin = (g: GearModel) => { const cs = !farOn && casts(); for (const p of g.pieces) { if (p.inst.pts) p.inst.pts.visible = !farOn; if (g.slot === 'relic' || g.slot === 'weapon') p.inst.meshes.forEach(m => { m.castShadow = cs && !(m.material as THREE.Material).transparent; }); } };
  let foc: THREE.Vector3 | null = null, flT = 0, flD = 1, cf: Face = 'open'; const rp = new V(0.5, 1.4, -0.08), rt = new V(); let rs = Math.random() * 6;
  let bun: Inst | null = null;
  const refit = () => {
    const w = worn.armor;
    if (w) { const [sp, sh] = w.key.split(':'); w.key = ''; put('armor', sp, sh === '1', 0, false); }
    else wear([]);
  };
  // 实体根节点的可见性由视锥管理。只隐藏内层，武器和人物一起出现；网慢时先露出旧模型，不让人凭空消失。
  let shy: ReturnType<typeof setTimeout> | undefined;
  if (av && !avatar) { inner.visible = false; shy = setTimeout(() => { inner.visible = true; }, 2000); }
  if (av && !avatar) void waitAvatar(av).then(data => {
    clearTimeout(shy); if (dead) return;
    inner.visible = true;
    if (!data) return;
    const u = uniform(), cs = casts(), next = build(data); if (!next) return;
    opt.beforeSwap?.();
    // 调用者和已挂上的武器都持有原挂点，切骨架时保留这些对象。
    const old = sk; sk = next.sk; an = new Animator(sk);
    for (const a of Object.values(A)) if (a.parent instanceof THREE.Bone) sk.b(a.parent.name).add(a);
    const [x, y, z] = sk.dims.GRIP; A.handL.position.set(-x, y, z); A.handR.position.set(x, y, z);
    old.root.removeFromParent(); old.skeleton.dispose(); old.suit.dispose();
    for (const l of leaving) l.g.dispose(); leaving.length = 0;
    const v = avatar = next.model; inner.add(sk.root, v.root);
    v.u.uFlash.value.copy(u.uFlash.value); v.u.uTint.value.copy(u.uTint.value); v.u.uFade.value = u.uFade.value;
    v.main.castShadow = cs; v.face(cf); v.thin(farOn); body.dispose(); bodyRef.refs--; ft?.free(); refit();
  });
  if (pick && !bust) void loadBust(pick.id).then(() => { if (dead || !fit()) return; const u0 = uniform(), cs = casts(); bust!.each(u => { u.uFlash.value.copy(u0.uFlash.value); u.uTint.value.copy(u0.uTint.value); u.uFade.value = u0.uFade.value; }); bust!.main.castShadow = cs; bust!.face(cf); bust!.thin(farOn); refit(); });
  if (gu?.hold) holdSet(gu.hold);

  const upd = (dt: number, s: AnimState) => {
    if (dead) return; tick(); dt = Math.min(dt, 0.25); an.update(dt, s, I, root); const o = an.out, W = an.W, P = an.P; A.handR.rotation.y = o.roll[0]; A.handL.rotation.y = o.roll[1];
    if (o.face !== cf) { cf = o.face; if (avatar) avatar.face(cf); else { faceOffset(cf, face); for (const m of body.mats) m.u.uFrame.value.copy(face); bust?.face(cf); } } bust?.update(dt);
    if (flT > 0) { flT = Math.max(0, flT - dt); const a = 0.8 * Math.min(1, (flT / flD) * 1.5); each(i => i.each(u => { u.uFlash.value.w = a; })); }
    // 装备环境
    const m = root.matrixWorld, pit = Math.max(-0.6, Math.min(0.6, (s.pitch ?? 0.3) - 0.3)); env.t = T.value; env.dt = dt; env.vel.copy(an.vel); env.speed = s.speed; env.air = s.airborne ? 1 : 0; env.pulse = o.pulse; env.cast = o.cast; env.draw = o.draw; env.open = o.open; env.spread = o.spread; env.flap = o.flap; env.ground = m.elements[13] - (s.anim === 'swim' || env.air ? 9 : 0); env.aim.set(0, -Math.sin(pit), Math.cos(pit)).transformDirection(m); if (foc) env.look.copy(foc); else env.look.set((s.look ?? 0) * 3, 1.4 - pit * 5, 6).applyMatrix4(m);
    // 踏板翼：平时斜背身后，疾跑腾空时飞落脚下
    const wg = I.wing; if (wg?.style === 'board') { bd += ((o.board ? 1 : 0) - bd) * (1 - Math.exp(-dt * 11)); if (fresh) bd = o.board; const k = bd * bd * (3 - 2 * bd), at = wg.at ?? [0, 0, 0], wh = !!wg.wheel; v0.set(wh ? 0 : 0.02, wh ? 0.02 : 0.0, wh ? -0.26 : -0.21).applyQuaternion(W.chest).add(P.chest); q0.copy(W.chest).multiply(q1.setFromEuler(EB.set(wh ? 0 : -HP, wh ? HP : 0, wh ? 0 : 0.42, 'ZXY'))); v1.set(at[0], at[1] - 0.005, at[2]).applyQuaternion(W.root).add(P.root); A.board.position.lerpVectors(v0, v1, k); A.board.position.z -= Math.sin(k * Math.PI) * 0.35; A.board.quaternion.copy(q0).slerp(W.root, k); A.board.scale.setScalar(wh ? 0.3 + 0.7 * k : 0.62 + 0.38 * k); wheelOn = k; } void wheelOn;
    // 背翼与尾在地面收小，免得从身后把人和兵器全挡住；腾空才舒展到原尺寸
    ws = fresh ? o.spread : ws + (o.spread - ws) * (1 - Math.exp(-dt * 7)); { const k = Math.min(1, ws * 1.15); A.back.scale.setScalar(0.74 + 0.26 * k); A.hips.scale.setScalar(0.58 + 0.42 * k); }
    // 法器：随身漂浮，施法时移到身前
    rs += dt; const f = o.relicFwd, lk = 1 - Math.exp(-dt * 6), side = I.kind === 'bow' || I.kind === 'lute' ? -1 : 1, dn = s.anim === 'dead'; rt.set(side * 0.47 * (1 - f) + side * 0.12 * f, 1.42 + 0.06 * f + Math.sin(rs * 1.7) * 0.035, -0.06 * (1 - f) + 0.66 * f); if (dn) rt.set(0.55, 0.2, 0.1); else if (s.anim === 'swim') rt.y = 1.5; else if (an.C[3] > 0.5) rt.set(side * 0.8, 1.35 + Math.sin(rs * 1.7) * 0.04, 0.3); rt.addScaledVector(an.loc, -0.022); if (fresh) rp.copy(rt); else rp.lerp(rt, lk); A.relic.position.copy(rp); A.relic.rotation.y = Math.sin(rs * 0.6) * 0.3 * (1 - f); A.relic.rotation.z = Math.sin(rs * 0.9) * 0.05;
    // 兵器显隐：手持工具/游泳/采集时化光收起
    const w = worn.weapon; if (w) { const want = o.toolOn || o.stow ? 0 : 1; if (w.show !== want) w.show = want; w.vis = fresh ? want : Math.min(1, Math.max(0, w.vis + (want ? dt : -dt) * 5)); } if (held0) { const want = o.toolOn && !(o.stow && !npc && s.anim !== 'work') ? 1 : 0; toolVis = fresh ? want : Math.min(1, Math.max(0, toolVis + (want ? dt : -dt) * 7)); held0.i.root.visible = toolVis > 0.03; held0.i.root.scale.setScalar(0.4 + 0.6 * toolVis); held0.act(env); }
    if (s.anim === 'eat') { if (!bun) { bun = new Inst(held('@bun')!.bp); A.handR.add(bun.root); } bun.root.visible = true; bun.root.scale.setScalar(1 - 0.12 * Math.floor((s.t * 1.1) % 4)); } else if (bun) bun.root.visible = false;
    // 演出
    if (morphs.length) { for (const q of morphs) { q.update(dt, slotAt(q.slot, v0)); if (!q.reverse) { const g = worn[q.slot]; if (g) { g.g.dissolve(q.done ? 0 : q.dis); const k = q.p; if (k > 0.6 && !flT) { const a = Math.max(0, 1 - (k - 0.6) / 0.4) * 0.75, c = ELEMENT_INFO[g.g.pal.sp.element].soft; tc.set(c); g.g.pieces.forEach(p => p.inst.each(u => u.uFlash.value.set(tc.r, tc.g, tc.b, q.done ? 0 : a))); } if (q.done) g.g.pieces.forEach(p => p.inst.each(u => { u.uFlash.value.w = 0; })); } } } if (morphs.some(q => q.done)) morphs = morphs.filter(q => { if (q.done) q.dispose(); return !q.done; }); }
    if (w && !morphs.some(q => q.slot === 'weapon')) { const k = 1 - w.vis; if (w.g.pieces[0]?.inst.mats[0]?.u.uDis.value !== k) w.g.dissolve(k, k > 0 ? edge(w.g.pal.sp.element) : undefined); }
    for (const l of leaving) { l.t += dt; l.g.dissolve(Math.min(1, l.t / 0.3)); } while (leaving.length && leaving[0].t > 0.32) leaving.shift()!.g.dispose();
    for (const sl of ACTIVE_SLOTS) { const g = worn[sl]?.g; if (g && (sl !== 'weapon' || worn.weapon!.vis > 0)) g.update(dt, s, env); }
    fresh = false;
  };
  const tc = new THREE.Color();
  const M: HumanExt = {
    root, height: (av ? FIG[av.b].TALL : 1.72) * H, radius: 0.4, get anim() { return an; }, get bust() { return bust; }, get avatar() { return avatar; }, anchors: { handR: A.handR, handL: A.handL, back: A.back, head: A.head, chest: A.chest, relic: A.relic }, update: upd, gear: s => worn[s]?.g ?? null,
    recolor(l) { return !!avatar && !gu && (avatarUse.preset !== null || avatar.recolor(avatarOf(l))); },
    setGear(g: GearView) { if (dead) return; let n = 0; for (const s of ACTIVE_SLOTS) if (put(s, g[s], isShiny(g.shiny, s), n * 0.12, !fresh)) n++; },
    setHold: holdSet,
    morphIn(slot, _el, grand) { if (dead || fresh) return; const w = worn[slot]; if (grand) { for (const m of morphs) if (m.slot === slot) m.dispose(); morphs = morphs.filter(m => m.slot !== slot); while (leaving.length) leaving.shift()!.g.dispose(); } if (!w || morphs.some(m => m.slot === slot) || leaving.length && leaving.some(l => l.g.slot === slot && l.t < 0.3)) return; w.g.dissolve(1, edge(w.g.pal.sp.element)); const m = new Morph(slot, w.g.sp, false, grand ? 0.3 : 0, true, grand); morphs.push(m); inner.add(m.root); },
    settle() { for (const m of morphs) m.dispose(); morphs = []; for (const l of leaving) l.g.dispose(); leaving.length = 0; for (const s of ACTIVE_SLOTS) worn[s]?.g.dissolve(0); }, focus(p) { foc = p; }, far(on) { if (on === farOn) return; farOn = on; avatar?.thin(on); bust?.thin(on); for (const s of ACTIVE_SLOTS) { const g = worn[s]?.g; if (g) thin(g); } },
    flash(c, d) { tc.set(c); flT = flD = Math.max(0.06, d); each(i => i.each(u => u.uFlash.value.set(tc.r, tc.g, tc.b, 0.8))); },
    fade(k) { each(i => i.each(u => { u.uFade.value = k; })); },
    tint(c, k) { if (c) tc.set(c); each(i => i.each(u => { if (c) u.uTint.value.set(tc.r, tc.g, tc.b, Math.min(0.95, k)); else u.uTint.value.w = 0; })); },
    dispose() { if (dead) return; dead = true; for (const m of morphs) m.dispose(); for (const l of leaving) l.g.dispose(); for (const s of ACTIVE_SLOTS) worn[s]?.g.dispose(); held0?.i.dispose(); bun?.dispose(); bust?.dispose(); if (avatar) avatar.dispose(); else { body.dispose(); bodyRef.refs--; ft?.free(); } sk.skeleton.dispose(); sk.suit.dispose(); root.removeFromParent(); },
  };
  return M;
};
