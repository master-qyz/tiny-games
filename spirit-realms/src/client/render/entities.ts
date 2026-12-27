/**
 * 实体显示：按 store 增删改创建模型，驱动动画，分级更新/剔除/阴影，目标与焦点光圈、头顶信息、死亡消散、拾取射线。
 * 单位（玩家/灵兽/夺宝者/NPC/召唤灵兽）用 createHuman/createBeast，其余用 createProp。创建按距离排队、限时执行，自己的角色立即就位。
 */
import * as THREE from 'three';
import type { AnimState, CreateProp, Ctx, EntityView, HumanModel, Model } from '../contract';
import type { CEnt } from '../state';
import type { ActiveSlot, Element, StatusId } from '../../shared/types';
import { ACTIVE_SLOTS } from '../../shared/types';
import { clamp } from '../../shared/math';
import { getBuilding, getItem, getNode, getNpc, getSpecies } from '../../shared/data';
import { ELEMENT_INFO } from '../../shared/data/elements';
import { groundAt } from '../../shared/physics';
import { hostile } from '../input/aim';
import { castCols, castTerrain, rayCol } from '../input/ray';
import { beastReady, createBeast } from './models/beast';
import { avatarUse } from './models/human/avatar-load';
import { createHuman } from './models/human';
import { bindProps, createProp } from './models/props';
import { Labels } from './ents/labels';
import { Blobs, Ring } from './ents/marks';
import { veilMat } from './warm';

type Prop = ReturnType<CreateProp>;
interface Rec {
  /** 上次受击闪白的时刻 */ flashAt?: number; /** 正以光圈标出（任务所需） */ marked?: boolean; /** 该换远近档了，造型还在做 */ swap?: boolean;
  e: CEnt; sig: string; m: Model | null; human: HumanModel | null; prop: Prop | null; root: THREE.Object3D | null; s: AnimState; alpha: number; mats: [THREE.Mesh, THREE.Material | THREE.Material[]][] | null;
  shadow: boolean | null; acc: number; skip: number; lod: 0 | 1; born: number; dead: number; pop: number; dist: number; /** 让镜头：1=实 */ near: number; vis: boolean; hold: string | null; move: boolean; stop: boolean;
}
/** 离场演出：脱离 store 后继续播放的模型 */
interface Leave { r: Rec; t: number; dur: number; kind: 'die' | 'fade' | 'catch'; x: number; y: number; z: number }
const UNIT = new Set(['player', 'beast', 'raider', 'npc', 'summon']), HARD: StatusId[] = ['frozen', 'timestop'];
const MOVING = new Set(['drop', 'platform', 'portal', 'wall', 'extract', 'grave']);
const st = (e: CEnt, l: StatusId[]) => { const s = e.v.st; if (s) for (const q of s) if (l.includes(q[0])) return true; return false; };
const L = 1.9;   // 真身最低高度
const ultScale = (sp: string) => { const s = getSpecies(sp)?.body.size ?? 1.5; return clamp(s * 1.5, L, 3.3) / s; };

export function createEntityView(c: Ctx): EntityView {
  const store = c.store, scene = c.engine.scene, group = new THREE.Group(), recs = new Map<number, Rec>(), queue = new Set<Rec>(), leaves: Leave[] = []; group.name = 'ents'; scene.add(group); bindProps(c);
  const labels = new Labels(c, c.engine.renderer.domElement), blobs = new Blobs(scene), tgtRing = new Ring(scene), focRing = new Ring(scene); let tgtId = 0, focId = 0, worldAt = 0, frame = 0, low = false;
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere(), camP = new THREE.Vector3(), tmp = new THREE.Vector3(), q3 = new THREE.Vector3();

  // ── 模型 ──
  /** 决定外形的签名：变化时重建 */
  const sigOf = (r: Rec): string => { const v = r.e.v, lod = r.lod; switch (v.k) { case 'player': return v.ult ? `u|${v.ult}` : 'h|' + JSON.stringify(v.look ?? 0); case 'raider': return 'h|' + JSON.stringify(v.look ?? 0); case 'npc': return 'n|' + v.def; case 'beast': return `b|${v.sp}|${v.shiny ? 1 : 0}|${v.mut ?? ''}|${v.scale ?? 1}|${v.boss ? 1 : 0}|${lod}`; case 'summon': return isClone(v) ? 'c|' + JSON.stringify(v.look ?? 0) : v.sp && form(v) !== 'totem' ? `s|${v.sp}|${v.scale ?? 1}` : 'p|' + v.def; default: return 'p'; } };
  const form = (v: CEnt['v']) => v.data?.form as string | undefined, isClone = (v: CEnt['v']) => !!v.look && (form(v) === 'clone' || form(v) === 'decoy');
  const kill = (r: Rec) => { if (r.mats) { for (const [m] of r.mats) for (const x of Array.isArray(m.material) ? m.material : [m.material]) x.dispose(); for (const [m, o] of r.mats) m.material = o; r.mats = null; } r.root?.removeFromParent(); try { r.m?.dispose(); r.prop?.dispose(); } catch (e) { console.warn('[ents] dispose', e); } r.m = r.human = null; r.prop = null; r.root = null; r.alpha = 1; r.shadow = null; };
  const make = (r: Rec) => {
    queue.delete(r); const v = r.e.v; r.sig = sigOf(r); const t = r.sig[0]; kill(r);
    try {
      if (t === 'b') r.m = createBeast(v.sp!, { shiny: v.shiny, mut: v.mut, scale: v.scale, boss: v.boss, lod: r.lod }); else if (t === 's') r.m = createBeast(v.sp!, { scale: v.scale }); else if (t === 'u') { const sp = v.ult!; r.m = createBeast(sp, { scale: ultScale(sp), shiny: !!v.gear?.shiny?.includes('c') }); }
      else if (t === 'h' || t === 'c') { r.m = r.human = createHuman(v.look ?? { hue: 160, hair: 0, skin: 0, robe: 0 }, { npc: v.k === 'raider' ? 'raider' : undefined, beforeSwap: () => { if (r.mats) fade(r, 1); } }); if (v.gear) r.human.setGear(v.gear); r.hold = null; } else if (t === 'n') { const d = getNpc(v.def ?? ''); r.m = r.human = createHuman({ hue: d?.look.hue ?? 160, hair: 0, skin: 0, robe: 0 }, { npc: v.def }); }
      else r.prop = createProp(v);
    } catch (e) { console.error(`[ents] ${v.k}/${v.def ?? v.sp}`, e); r.prop = null; }
    r.root = r.m?.root ?? r.prop?.root ?? new THREE.Object3D(); r.root.userData.ent = v.id; place(r); group.add(r.root); r.move = !!r.m || MOVING.has(v.k) || v.k === 'summon'; r.root.visible = r.vis = true; if (!r.m) r.shadow = true; r.stop = false;
  };
  /** 灵兽的造型是否捏好了。没捏过的种类分摊到几帧里做，最多做到 until，免得它现身的那一帧顿住；几何、贴图同种共用，之后再来就是现成的 */
  const shaped = (r: Rec, lod: 0 | 1, until: number) => { const v = r.e.v, t = sigOf(r)[0]; try { return t === 'b' ? beastReady(v.sp!, lod, v.boss, until) : t !== 's' || beastReady(v.sp!, 0, false, until); } catch { return true; } };
  const place = (r: Rec) => { const o = r.root!, e = r.e; o.position.set(e.x, e.y, e.z); o.rotation.y = e.rot; };
  /** 半透明（分身、幻象、隐身）：克隆材质，恢复时还原 */
  const fade = (r: Rec, a: number) => {
    if (!r.root || Math.abs(a - r.alpha) < 0.02) return; r.alpha = a; if (a > 0.97) { if (r.mats) { for (const [m, o] of r.mats) { for (const x of Array.isArray(m.material) ? m.material : [m.material]) x.dispose(); m.material = o; } r.mats = null; } return; }
    if (!r.mats) { r.mats = []; r.root.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && m.material) { r.mats!.push([m, m.material]); m.material = Array.isArray(m.material) ? m.material.map(veilMat) : veilMat(m.material); } }); }
    for (const [m] of r.mats) for (const x of Array.isArray(m.material) ? m.material : [m.material]) x.opacity = (x.userData.o ?? 1) * a;
  };
  const shade = (r: Rec, on: boolean) => { if (r.shadow === on || !r.m) return; r.shadow = on; r.root!.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; m.userData.cs ??= m.castShadow; m.castShadow = on && m.userData.cs; }); };
  const radius = (r: Rec) => r.m?.radius ?? (r.e.v.k === 'node' ? Math.max(0.35, getNode(r.e.v.def ?? '')?.radius ?? 0.5) * (r.e.v.scale ?? 1) : r.e.v.k === 'extract' || r.e.v.k === 'platform' ? r.e.v.r ?? 2 : 0.55), height = (r: Rec) => r.m?.height ?? r.prop?.height ?? 1;

  // ── 事件 ──
  store.on('add', e => { const r: Rec = { e, sig: '', m: null, human: null, prop: null, root: null, s: { anim: 'idle', speed: 0, t: Math.random() * 7 }, alpha: 1, mats: null, shadow: null, acc: 0, skip: 0, lod: 0, born: store.now(), dead: 0, pop: 0, dist: 0, near: 1, vis: true, hold: null, move: false, stop: false }; recs.set(e.id, r); r.dist = Math.hypot(e.x - store.me.x, e.z - store.me.z); if (r.born - worldAt > 1.5 && r.dist < 45 && e.id !== store.you) r.pop = 0.001; if (e.v.k === 'beast' && r.dist > 42 && !e.v.boss) r.lod = 1; if (e.id === store.you) make(r); else queue.add(r); });
  store.on('upd', e => {
    const r = recs.get(e.id); if (!r) return; r.e = e; if (!r.root) return; const sig = sigOf(r);
    if (sig !== r.sig) {
      if (sig[0] === r.sig[0] && e.v.look && r.human?.recolor?.(e.v.look)) r.sig = sig;
      else { const u = r.sig[0] === 'u' || sig[0] === 'u'; make(r); if (u) r.pop = 0.001; return; }
    }
    if (r.human && r.sig[0] !== 'n') { if (e.v.gear) r.human.setGear(e.v.gear); } else if (r.prop) { r.prop.refresh?.(e.v); if (!r.move) place(r); }
  });
  store.on('del', e => {
    const r = recs.get(e.id); if (!r || r.e !== e) return; recs.delete(e.id); queue.delete(r); labels.hot.delete(e.id); if (!r.root) return; const now = store.now(), k = e.v.k, unit = UNIT.has(k) && k !== 'npc';
    if (r.dist > 60 || !store.info || (!unit && k !== 'drop' && k !== 'bld')) return kill(r); const caught = r.dead < 0, dying = !caught && (r.dead > 0 && now - r.dead < 6 || (unit && e.hpr <= 0)), sofar = r.dead > 0 ? now - r.dead : 0;
    if (r.mats) fade(r, 1); leaves.push({ r, t: dying ? Math.min(0.55, sofar) : 0, dur: caught ? 0.4 : dying ? 1.15 : k === 'drop' ? 0.16 : k === 'bld' ? 0.22 : 0.3, kind: caught ? 'catch' : dying ? 'die' : 'fade', x: e.x, y: e.y, z: e.z });
  });
  store.on('fx', e => {
    switch (e.f) {
      case 'cast': { const r = recs.get(e.src); if (!r?.m) return; const wind = e.key === 'attack' ? e.dur : e.dur + 0.32; r.s.cast = { anim: e.anim, t: 0, dur: clamp(wind, 0.28, 3), combo: e.i }; if (e.name && getItem(e.name)?.tool && r.human && r.hold !== e.name) r.human.setHold(r.hold = e.name); break; }
      case 'morph': { const r = recs.get(e.src); if (e.sp && r?.human && (ACTIVE_SLOTS as readonly string[]).includes(e.slot)) r.human.morphIn(e.slot as ActiveSlot, getSpecies(e.sp)?.element ?? 'light', e.grand); break; }
      case 'dmg': { if (e.heal || e.n <= 0) return; labels.touch(e.id); const r = recs.get(e.id); if (r?.m) { r.s.hurt = 1; const t = c.engine.time.value; if (Math.abs(t - (r.flashAt ?? -9)) > 0.45) { r.flashAt = t; r.m.flash?.(e.el ? ELEMENT_INFO[e.el].soft : '#ffffff', 0.14); } /* 连续挨打时隔开闪白，否则单位一直是白的看不清 */ } break; }
      case 'hitNode': { labels.touch(e.id, 4); recs.get(e.id)?.prop?.hit?.(e.el); break; }
      case 'die': { const r = recs.get(e.id); if (r && !r.dead) r.dead = store.now(); break; }
      case 'capture': { if (e.stage === 'throw') { const p = recs.get(e.src); if (p?.human && (!p.s.cast || p.s.cast.combo !== undefined)) p.s.cast = { anim: 'throw', t: 0, dur: 0.5 }; /* 扬手投符；普攻挥到一半也能接 */ break; } const r = recs.get(e.id); if (r && e.stage === 'ok') r.dead = -1; else if (r?.m && e.stage === 'shake') r.m.flash?.('#fff2c4', 0.2); break; }
    }
  });
  const clear = () => { for (const r of recs.values()) kill(r); recs.clear(); queue.clear(); for (const l of leaves) kill(l.r); leaves.length = 0; labels.clear(); tgtRing.hide(); focRing.hide(); tgtId = focId = 0; worldAt = store.now(); };

  // ── 每帧 ──
  const visible = (r: Rec) => { sph.center.set(r.e.x, r.e.y + height(r) * 0.5, r.e.z); sph.radius = Math.max(1.2, height(r) * 0.8 + radius(r)) + 1; return fr.intersectsSphere(sph); };
  /** 挡在镜头与主角之间、或贴到镜头跟前的单位抖动淡出：友方几乎全透，敌方留个影子（不影响影子、选取与碰撞） */
  const clearView = (r: Rec, dt: number) => {
    const m = r.m!, e = r.e; if (!m.fade) return; let to = 1;
    if (r.vis && r.dist < 26) {
      const M = store.me, h = m.height, R = m.radius, dx = M.x - camP.x, dy = M.y + 0.85 - camP.y, dz = M.z - camP.z, L = Math.max(1e-4, dx * dx + dz * dz), t = clamp(((e.x - camP.x) * dx + (e.z - camP.z) * dz) / L, 0, 1), y = camP.y + dy * t;
      const least = hostile(c, e) ? 0.4 : 0.1, ch = Math.max(0, Math.hypot(e.x - camP.x, e.z - camP.z) - R * 0.8), cv = Math.max(0, e.y - camP.y, camP.y - e.y - h); to = Math.max(least, clamp((Math.hypot(ch, cv) - 0.35) / 1.1, 0, 1));
      if (e.id !== store.you && (1 - t) * Math.sqrt(L + dy * dy) > 0.5 + R * 0.5 && y > e.y - 0.2 && y < e.y + h + 0.3) { const off = Math.hypot(camP.x + dx * t - e.x, camP.z + dz * t - e.z) - R * 0.85; to = Math.min(to, Math.max(least, clamp(off / 0.45, 0, 1))); }
    }
    if (to === 1 && r.near === 1) return; r.near = Math.abs(to - r.near) < 0.02 ? to : r.near + (to - r.near) * Math.min(1, dt * 9); m.fade(r.near);
  };
  const unit = (r: Rec, dt: number, me: boolean) => {
    const e = r.e, m = r.m!, o = r.root!, v = e.v, s = r.s; o.position.set(e.x, e.y, e.z); o.rotation.y = e.rot; if (r.pop > 0) { r.pop = Math.min(1, r.pop + dt / 0.32); const k = r.pop; o.scale.setScalar(k >= 1 ? 1 : 1 - Math.pow(1 - k, 3) * Math.cos(k * 5)); if (k >= 1) r.pop = 0; }
    const on = me ? c.ctl.dist > 0 && camP.distanceTo(tmp.set(e.x, e.y + m.height * 0.8, e.z)) > 1 + (v.ult ? m.radius : 0) && !store.vit.value?.buffs.some(b => b[0] === '遁地') : r.dist < 100 && visible(r); r.vis = on; if (o.visible !== on) o.visible = on;
    r.human?.far?.(!me && (r.dist > 24 || low && avatarUse.on && v.k !== 'npc')); shade(r, !low && r.dist < 48); if (r.dist < 48 && on) { const w = store.info!, g = me || r.dist < 24 ? groundAt(w.terrain, w.cols, e.x, e.z, e.y + 0.1) : w.terrain.height(e.x, e.z); blobs.add(w.terrain, e.x, Math.max(g, w.terrain.water ?? -1e9), e.z, e.y, Math.max(0.42, m.radius * 1.15), low ? 0.55 : 0.34); }
    // 动作状态：时间推进与更新频率分级（远处/画面外降频）
    if (s.hurt) s.hurt = Math.max(0, s.hurt - dt * 3.5); if (s.cast && (s.cast.t += dt) > s.cast.dur) s.cast = undefined; r.acc += dt; const every = me ? 1 : !on ? 12 : r.dist > 62 ? 5 : r.dist > 34 ? 3 : r.dist > 20 && low ? 2 : 1; if ((frame + e.id) % every) return; const d = r.acc; r.acc = 0; const froze = st(e, HARD); if (froze) { if (!r.stop) { r.stop = true; m.tint?.('#bfeaff', 0.55); } return; } if (r.stop) { r.stop = false; m.tint?.(null, 0); }
    s.downed = !!v.downed && r.dead <= 0; s.anim = r.dead > 0 || (v.maxHp && e.hpr <= 0 && v.k !== 'npc' && !v.downed) ? 'dead' : st(e, ['sleep']) || (v.k === 'beast' && v.mood === 'sleep' && e.speed < 0.3) ? 'sleep' : e.anim; s.speed = e.speed; s.t += d; s.airborne = s.anim === 'jump' || s.anim === 'fall' || s.anim === 'glide' || s.anim === 'fly';
    if (me) s.pitch = c.ctl.pitch; if (v.k === 'npc' || (v.k === 'player' && !me)) { const dx = store.me.x - e.x, dz = store.me.z - e.z, dd = dx * dx + dz * dz; let a = Math.atan2(dx, dz) - e.rot; a = Math.atan2(Math.sin(a), Math.cos(a)); s.look = dd < 36 && Math.abs(a) < 1.5 ? a : 0; }
    m.update(d, s);
  };
  /** 手持物：自己按快捷栏选择，他人按同步字段 */
  const holdOf = (r: Rec, me: boolean) => { let h = r.e.v.hold ?? null; if (me) { const i = store.hotSel.value, id = i >= 0 ? store.hot.value[i] : null, bag = store.realm.value?.bag ?? store.bag.value; h = id && getItem(id)?.tool && bag.some(b => b?.id === id) ? id : null; if (c.ctl.hud?.mode.value === 'throw') h = null; if (!h && r.s.cast && r.hold && getItem(r.hold)?.tool && r.e.v.hold === r.hold) h = r.hold; } if (h !== r.hold) { r.hold = h; r.human!.setHold(h); } };
  const leave = (l: Leave, dt: number): boolean => {
    const { r } = l, o = r.root!; l.t += dt; const k = Math.min(1, l.t / l.dur); if (l.kind === 'die') { r.s.anim = 'dead'; r.s.t += dt; r.m?.update(dt, r.s); const f = clamp((l.t - 0.6) / (l.dur - 0.6), 0, 1), e = f * f; o.scale.set(1 - e, 1 - e * 0.85, 1 - e); o.position.y = l.y + e * 0.5; }
    else if (l.kind === 'catch') { const e = k * k; o.scale.setScalar(Math.max(0.001, 1 - e)); o.position.y = l.y + e * height(r) * 0.5; o.rotation.y += dt * 14 * k; } else o.scale.setScalar(Math.max(0.001, 1 - k * k)); return k < 1;
  };
  const eyeAt = new THREE.Vector3();
  const rings = (dt: number) => {
    const w = store.info!, t = c.ctl.hud?.target.value ?? 0, f = c.ctl.focus.ent, time = c.engine.time.value, tr = t ? recs.get(t) : undefined; recs.get(store.you)?.human?.focus?.(tr?.root ? eyeAt.set(tr.e.x, tr.e.y + height(tr) * 0.7, tr.e.z) : null); if (tr?.root) { const r = Math.max(0.55, radius(tr) * 1.2 + 0.12), foe = hostile(c, tr.e); tgtRing.show(w.terrain, tr.e.x, ground(tr.e), tr.e.z, r, r, r, 0, c.ctl.hud.mode.value === 'throw' ? '#8ff0bc' : foe ? '#ff7650' : '#ffd76a', 3, !!foe && (c.ctl as unknown as { aimer?: { lock: unknown } }).aimer?.lock === tr.e, tgtId !== t); } else tgtRing.hide(); tgtId = tr ? t : 0;
    const fr_ = f && f.id !== t ? recs.get(f.id) : undefined; if (fr_?.root) { const v = f!.v, b = v.k === 'bld' ? getBuilding(v.def ?? '') : undefined, R = Math.max(0.42, radius(fr_) + 0.16); if (b) focRing.show(w.terrain, f!.x, f!.y, f!.z, b.size[0] / 2 + 0.14, Math.max(0.2, b.size[2] / 2) + 0.14, 0.18, v.rot, '#ffeeb4', 0, false, focId !== f!.id); else focRing.show(w.terrain, f!.x, v.k === 'drop' || v.k === 'plot' ? f!.y : ground(f!), f!.z, v.k === 'plot' ? 0.5 : R, v.k === 'plot' ? 0.5 : R, v.k === 'plot' ? 0.12 : R, 0, '#ffeeb4', 0, false, focId !== f!.id); } else focRing.hide(); focId = fr_ ? f!.id : 0;
    tgtRing.update(dt, time); focRing.update(dt, time);
  };
  const ground = (e: CEnt) => { const w = store.info!, g = groundAt(w.terrain, w.cols, e.x, e.z, e.y + 0.3); return e.y - g > 6 ? e.y : Math.max(g, w.terrain.water ?? -1e9); };
  const headOf = (e: CEnt) => { const r = recs.get(e.id); return r?.root ? height(r) : 1.6; }, seen = (e: CEnt) => { const r = recs.get(e.id); return !!r?.root && r.vis; };
  const status = (c.fx as unknown as { attachStatus?: (id: number, m: Model, e: CEnt) => void });

  return {
    update(dt) {
      if (!store.info) { if (recs.size) clear(); blobs.begin(); blobs.end(); labels.update(dt, headOf, seen); return; } frame++; low = c.settings.quality.value === 'low'; const cam = c.engine.camera; cam.updateMatrixWorld(); camP.setFromMatrixPosition(cam.matrixWorld); pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(pm); const you = store.you, M = store.me;
      if (queue.size) {
        // 由近及远地做，一帧只花几毫秒(帧长时按比例多花些，免得半天出不齐)。造型现成的先做；要现捏的灵兽一步步来，别把树石堵在后头
        const t0 = performance.now(), max = store.now() - worldAt < 3 ? 26 : clamp(dt * 200, 5, 16), l = [...queue], raw: Rec[] = []; if (l.length > 1) { for (const r of l) r.dist = Math.hypot(r.e.x - M.x, r.e.z - M.z); l.sort((a, b) => a.dist - b.dist); }
        for (const r of l) { if (!shaped(r, r.lod, 0)) { raw.push(r); continue; } make(r); if (performance.now() - t0 > (raw.length ? max / 2 : max)) break; } for (const r of raw) { if (performance.now() - t0 >= max) break; if (shaped(r, r.lod, t0 + max)) make(r); }
      }
      blobs.begin(); let swaps = 0; for (const r of recs.values()) {
        if (!r.root) continue; const e = r.e; r.dist = Math.hypot(e.x - camP.x, e.y - camP.y, e.z - camP.z);
        if (r.m) { const me = e.id === you; if (r.human && (frame + e.id) % 6 === 0 && r.sig[0] === 'h') holdOf(r, me); if (e.v.k === 'beast' && !e.v.boss && !swaps && (r.swap || (frame + e.id) % 20 === 0)) { const want = r.dist > (r.lod ? 38 : 46) ? 1 : 0; if (want !== r.lod || r.swap) { swaps++; if (want === r.lod) r.swap = false; else if (shaped(r, want, performance.now() + 2)) { r.swap = false; r.lod = want; make(r); } else r.swap = true; } } unit(r, dt, me); if (!me) clearView(r, dt); const a = isClone(e.v) ? 0.55 : st(e, ['stealth']) ? 0.42 : 1; if (a !== r.alpha) fade(r, a); if (r.vis && (e.v.st || e.v.au || e.v.shield)) status.attachStatus?.(e.id, r.m!, e); }
        else { if (r.move) place(r); if (r.pop > 0) { r.pop = Math.min(1, r.pop + dt / 0.36); const k = r.pop; r.root.scale.setScalar(k >= 1 ? 1 : Math.max(0.01, 1 - Math.pow(1 - k, 3) * Math.cos(k * 6))); if (k >= 1) r.pop = 0; } r.vis = r.dist < 60 && visible(r); if (r.prop?.update && r.dist < 80) r.prop.update(dt, e.v); if (r.prop?.mark && (frame + e.id) % 12 === 0) { const W = store.want, id = e.v.def ?? '', R = W?.ids.includes(id) ? 55 : W?.also?.includes(id) ? 22 : 0; r.prop.mark(r.marked = r.dist < R * (r.marked ? 1.13 : 1)); } }
      }
      blobs.end(); for (let i = leaves.length; i--;) if (!leave(leaves[i], dt)) { kill(leaves[i].r); leaves.splice(i, 1); } rings(dt); labels.update(dt, headOf, seen);
    },
    model: id => recs.get(id)?.m ?? undefined, clear,
    aimRay(nx, ny, max) {
      const w = store.info, cam = c.engine.camera, o = q3.setFromMatrixPosition(cam.matrixWorld).clone(), d = tmp.set(nx, ny, 0.5).unproject(cam).sub(o).normalize().clone(); if (!w) return { point: o.addScaledVector(d, max) };
      const tt = castTerrain(w.terrain, o.x, o.y, o.z, d.x, d.y, d.z, max, true); let best = tt < 0 ? max : tt, ent: CEnt | undefined; const h = castCols(w.cols, o.x, o.y, o.z, d.x, d.y, d.z, best, k => k.id === store.you); if (h) { best = h.t; ent = h.id > 0 ? store.ents.get(h.id) : undefined; }
      for (const r of recs.values()) { const e = r.e; if (e.id === store.you || !r.root || e.v.k === 'bld' || e.v.k === 'extract' || (e.v.hpp !== undefined && e.v.hpp <= 0)) continue; CIRC.x = e.x; CIRC.z = e.z; CIRC.r = Math.max(0.4, radius(r)); CIRC.y0 = e.y - 0.2; CIRC.y1 = e.y + Math.max(0.5, height(r)); const t = rayCol(CIRC, o.x, o.y, o.z, d.x, d.y, d.z, best + 0.4); if (t > 0.2 && t < best + 0.4) { best = Math.min(best, t); ent = e; } }
      return { ent, point: o.addScaledVector(d, best) };
    },
  };
}
const CIRC = { t: 'circ' as const, id: 0, x: 0, z: 0, r: 1, y0: 0, y1: 1 };
