/**
 * 角色控制器：本地预测移动、镜头、键鼠/触屏、交互、投掷、建造。
 * 每帧流程：读取输入 → 推进身体(body) → 写 store.me 与自身实体动作 → 镜头 → 准星/目标 → 模式逻辑 → 20Hz 上报。
 */
import { signal } from '@preact/signals';
import type { Controller, CtlHud, Ctx, HumanModel, PressKey } from '../contract';
import type { CEnt } from '../state';
import type { Aim, Cmd } from '../../shared/protocol';
import type { ActiveSlot, ItemDef, SkillKey, StatusId } from '../../shared/types';
import { SLOT_INFO } from '../../shared/data/elements';
import { getBuilding, getCrop, getItem } from '../../shared/data';
import { DODGE_COST, HOT_SIZE, PLAYER, RISE, ULT_MAX } from '../../shared/constants';
import { angDiff, clamp } from '../../shared/math';
import { RIDE, UNSEAT, dismounts, holds, rideOf, rideWhy, shortOf } from '../../shared/ride';
import { tillBlock, tillCell } from '../../shared/building';
import { type Act, decide, type Foe, follow, grip, type Grip, nodeAct, REACH, reachOf, type Site } from './act';
import { Aimer, capturable, hostile, unitH, unitR } from './aim';
import { Arc, CellCursor, THROW_RANGE, odds } from './arc';
import { Body, type Intent } from './body';
import { CameraRig } from './camera';
import { Catcher } from './catcher';
import { actsOf, edgeDist, feedFor, pickFocus, type FAct } from './focus';
import { Builder } from './place';
import { SNARE } from './snare';
import { ahead, movable, moveCmd, obstruction } from './array';
import { ATTACH } from '../../shared/data/attach';
import { HOLD, PalmPress, partCmd, perch } from './attach';
import { TouchLayer } from './touch';

const FROZEN: StatusId[] = ['stun', 'frozen', 'sleep', 'float', 'timestop'], NO_ACT: StatusId[] = [...FROZEN, 'fear', 'charm'], ROOTED: StatusId[] = [...FROZEN, 'root'], SEATLESS = [...UNSEAT];
const SKILL_KEYS: Record<string, SkillKey> = { KeyQ: 'armor', KeyE: 'wing', KeyR: 'relic', KeyZ: 'combo', KeyV: 'ult' };
const UI_KEYS = new Set(['Tab', 'KeyK', 'KeyC', 'KeyL', 'KeyN', 'KeyJ', 'KeyM', 'KeyB', 'KeyP', 'KeyO', 'KeyI', 'Enter', 'NumpadEnter', 'Escape', 'F1', 'Slash']);
const CMDS = ['follow', 'attack', 'gather', 'stay'] as const;
const typing = () => { const e = document.activeElement as HTMLElement | null; return !!e && (/^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName) || e.isContentEditable); };

class Ctl implements Controller {
  palm = new PalmPress(() => this.c.store.vit.peek()?.attach, cmd => this.c.send(cmd), () => {
    const s = this.c.store, a = s.vit.peek()?.attach;
    if (!a || !this.live || this.down_) return;
    const target = a.point && s.ents.get(a.point);
    if (target && (a.tour === 'lampPut' || a.tour === 'wellPut' || a.tour === 'ownPut' || a.tour === 'ownFire') && Math.hypot(target.x - s.me.x, target.z - s.me.z) > ATTACH.reach) {
      this.c.ui.toast(this.c.settings.touch.peek() ? '推左边的摇杆，走到箭头下方' : '用 WASD 走到箭头下方', 'info'); return;
    }
    this.refocus(); const e = this.focus.ent;
    const home = a.tour === 'free' && !a.aim && e && perch(e.v) && !a.primed;
    if (a.tour === 'free' && !a.aim && !home) return;
    const aim = this.aim();
    if (a.tour?.startsWith('shot') || a.tour?.startsWith('rob')) this.turnTo(aim);
    this.c.send(home ? { c: 'attach', to: e.id } : { c: 'attach', aim });
  });
  kick(v: number) { this.rig.kick(v); }
  private scene?: string;
  private beforeTour = 6.2;
  rig; aimer; building: string | null = null; focus: Controller['focus'] = { ent: null, label: '', acts: [] };
  hud: CtlHud = { mode: signal('normal'), target: signal(0), lockId: signal(0), focus: signal(null), hold: signal(0), locked: signal(false), cursor: signal([innerWidth / 2, innerHeight / 2]), build: signal(null), odds: signal(null), cmd: signal('follow'), ride: signal({ on: false, why: '' }), act: signal<Act>({ do: 'atk', id: 0, label: '普攻' }) };
  private body: Body | null = null; private touch; private build_; private arc; private cell; private offs: (() => void)[] = [];
  private keys = new Set<string>(); private open = false; private typed = false; private noLock = false; private everLocked = false; private wantLock = false; private freeCursor = false; private mx = innerWidth / 2; private my = innerHeight / 2; private look = { x: 0, y: 0 };
  private lmb = false; private rmb = { on: false, moved: 0, t: 0 }; private mmb = { on: false, moved: 0, at: 0, part: 0 }; private shiftAt = -1; private jumpHeld = false; private touchJump = false;
  /** 点按比一帧还短时（低帧率）也要算数：留到下一帧补上这一下 */ private tapped = false;
  private atkT = 0; /** 按下左键的真实时刻：长按连放不能用帧间隔估，低帧率会把单击当长按 */ private pressAt = 0; private faceT = 0; private faceTo = 0; private useT = 0; private seq = 0; private warp?: number; private pressId = 0; private sendT = 0; private beat = 0; private last = { x: 1e9, y: 0, z: 0, rot: 0, a: '' }; private focusT = 0; private acts: FAct[] = []; private f = { on: false, at: 0, t: 0, rep: 0, done: false, id: 0, k: '' };
  /** 这一按认准的活计；松手即清 */ private grip: Grip | null = null; /** 工具歇手到这一刻（真实时刻，连点不能更快） */ private swingAt = 0; /** 近来交过手的单位 -> 记到几时 */ private fought = new Map<number, number>(); private reach = { of: null as unknown, r: 3 };
  private catcher: Catcher; /** 出手后自己的普攻歇到这一刻 */ private truce = 0; private thr: { item: ItemDef; slot: number; key: string; /** 按下的时刻：T 键短按是一键收服，按住才是手动瞄准 */ at: number; /** 瞄准画面亮起的时刻 */ seen?: number } | null = null; private tired = false; private syncT = 0; private falls?: number; private stepT = 0; private hintT = 0; private intent: Intent = { mx: 0, mz: 0, run: false, jumpHeld: false, mul: 1, feather: false, breath: true };
  constructor(private c: Ctx, private el: HTMLCanvasElement) {
    this.rig = new CameraRig(c.engine.camera); this.aimer = new Aimer(c); this.build_ = new Builder(c); this.arc = new Arc(c); this.cell = new CellCursor(c); this.catcher = new Catcher(c, this.aimer, () => this.bag()); this.hud.snare = this.catcher.view;
    this.touch = new TouchLayer(c, el, { rotate: (x, y) => { this.look.x += x; this.look.y += y; }, zoom: k => this.rig.zoom(k), press: (k, d) => this.press(k, d), tap: (x, y) => this.tap(x, y), buildKey: (k, d) => this.buildKey(k, d) });
    const s = c.store; this.offs.push(s.on('move', m => { this.warp = m.warp; const b = this.body; if (!b) return; const far = Math.hypot(m.x - b.x, m.z - b.z) > 6 || m.why === 'tp'; b.set(m.x, m.y, m.z, !far); if (far) { this.rig.reset(); this.sync(); } this.last.x = 1e9; }));
    this.offs.push(s.on('impulse', m => { const b = this.body; if (!b) return; if (m.kind === 'blink') { b.impulse('blink', m.x, m.y, m.z, 0); this.rig.kick(6); this.last.x = 1e9; return; } if (this.pinned && (m.kind === 'dash' || m.kind === 'knock')) return; /* 变身站定之前发出的冲刺，到得晚了 */ b.gravity = PLAYER.gravity; b.impulse(m.kind, m.x, m.y, m.z, m.time, m.glide ?? 0, m.hop); this.rig.kick(m.kind === 'dash' ? 7 : m.kind === 'launch' ? 5 : -3); }));
    this.offs.push(s.on('fx', e => { this.catcher.event(e); if (e.f === 'dmg' && !e.heal && e.src && (e.src === s.you) !== (e.id === s.you)) this.fought.set(e.src === s.you ? e.id : e.src, s.now() + 5); if (e.f === 'dmg' && e.id === s.you && !e.heal && e.n > 0) this.rig.kick(-Math.min(5, 1.5 + e.n / Math.max(1, s.vit.value?.maxHp ?? 100) * 14)); else if (e.f === 'cast' && e.src === s.you) { if (e.key !== 'ult') this.rig.kick(e.key === 'attack' ? -0.8 : -3); } else if (e.f === 'ult' && e.src === s.you) this.risen(e); }));
    this.offs.push(s.on('toast', m => { if (this.pin?.ask && m.kind === 'bad') { this.pin = null; this.c.ents.rise?.(s.you, null); } }));   // 服务器说变不了：当场放开
    this.offs.push(s.on('add', e => { if (this.single && e.v.k === 'bld' && e.v.def === this.single) { this.single = null; if (this.building === e.v.def) { this.build(null); this.quitAt = performance.now(); } } }));
    this.bind();
  }
  // ── 契约字段 ──
  get yaw() { return this.rig.yaw; } set yaw(v: number) { this.rig.yaw = v; } get pitch() { return this.rig.tilt; } set pitch(v: number) { this.rig.pitch = v; } get dist() { return this.rig.dist; } set dist(v: number) { this.rig.setDist(v); }
  get buildRot() { return this.build_.rot; } set buildRot(v: number) { this.build_.rot = v; }
  aim(): Aim {
    const s = this.c.store, m = s.me, a = s.vit.peek()?.attach, e = a?.point && s.ents.get(a.point);
    if (e && (e.v.def === 'dummy' || e.v.k === 'raider')) return { x: e.x, y: e.y + 1, z: e.z, rot: Math.atan2(e.x - m.x, e.z - m.z), pitch: 0, target: e.id };
    return this.aimer.make(m.x, m.y, m.z);
  }
  setUiOpen(open: boolean) { if (open === this.open) return; this.open = open; this.release(); if (open) { this.wantLock = document.pointerLockElement === this.el; if (this.wantLock) document.exitPointerLock(); } else if (this.wantLock) { this.wantLock = false; this.lock(); } this.touch.sync(open, this.build_.active, this.build_.demolish); }
  build(def: string | null) { if (def === this.building) return; this.build_.start(def); this.building = this.build_.active ? def : null; this.thr = null; this.arc.hide(); this.hud.build.value = null; this.touch.sync(this.open, !!this.building, def === 'demolish'); if (this.building && def !== 'demolish') this.c.store.hotSel.value = -1; }
  teleported() {
    this.warp = undefined;
    const w = this.c.store.info; if (!w) return; const m = this.c.store.me, b = this.body = new Body(w.terrain, w.cols); b.set(m.x, m.y, m.z); b.rot = m.rot; this.build(null); this.rig.reset(); this.last.x = 1e9; this.pin = null; this.rig.endRise(); this.aimer.target = this.aimer.lock = null; this.fought.clear(); this.catcher.reset(); this.release(); this.noFocus();
    this.rig.pitch = 0.3;
    if (this.c.trial && w.def.id === 'verdant') { this.rig.yaw = b.rot = m.rot = 0; return; }
    this.rig.yaw = m.rot; const p = w.terrain.pois.filter(o => o.kind === 'npc' || o.kind === 'gate').sort((a, q) => Math.hypot(a.x - m.x, a.z - m.z) - Math.hypot(q.x - m.x, q.z - m.z))[0]; if (p && Math.hypot(p.x - m.x, p.z - m.z) > 3 && Math.hypot(p.x - m.x, p.z - m.z) < 60) this.rig.yaw = b.rot = m.rot = Math.atan2(p.x - m.x, p.z - m.z);
  }
  dispose() { this.palm.cancel(); for (const f of this.offs) f(); this.touch.dispose(); this.build_.dispose(); this.arc.dispose(); this.cell.dispose(); }

  // ── 输入绑定 ──
  private bind() {
    const on = (t: EventTarget, k: string, f: (e: any) => void, o?: AddEventListenerOptions) => { t.addEventListener(k, f, o); this.offs.push(() => t.removeEventListener(k, f, o)); };
    on(window, 'keydown', e => this.key(e)); on(window, 'keyup', e => this.keyUp(e.code, e.timeStamp)); on(window, 'blur', () => this.release()); on(this.el, 'contextmenu', e => e.preventDefault());
    on(this.el, 'mousedown', e => this.down(e)); on(window, 'mouseup', e => this.up(e.button, e.timeStamp)); on(window, 'mousemove', e => this.move(e)); on(this.el, 'wheel', e => this.wheel(e), { passive: false }); on(this.el, 'auxclick', e => e.preventDefault());
    on(document, 'pointerlockchange', () => { const l = document.pointerLockElement === this.el, was = this.hud.locked.value; this.hud.locked.value = l; if (l) { this.everLocked = true; if (this.open) { this.wantLock = true; document.exitPointerLock(); } return; } /* 关一个界面又紧接着开另一个（倒地 → 结算）时，锁定的答复会晚到：界面开着就立刻放开鼠标 */ this.release(); if (this.freeCursor) { this.freeCursor = false; return; } if (was && !this.open && this.c.store.info && document.hasFocus()) { if (this.c.store.carried.peek() !== undefined) this.place(true); else if (this.build_.active) this.build(null); else this.c.ui.hotkey('Escape'); } });
    on(document, 'pointerlockerror', () => this.denied());
  }
  private denied() { if (this.everLocked || this.noLock) return; this.noLock = true; if (!this.c.settings.touch.value) this.c.ui.toast('当前环境无法锁定鼠标：按住右键拖动转视角，轻点右键施放兵技', 'info'); }
  private lock() { if (this.noLock || this.c.settings.touch.value || !this.el.requestPointerLock) { if (!this.el.requestPointerLock) this.noLock = true; return; } try { const p = this.el.requestPointerLock() as unknown as Promise<void> | undefined; p?.catch?.((e: Error) => { if (e?.name !== 'InvalidStateError') this.denied(); }); } catch { this.denied(); } }
  private get live() { return !!this.c.store.info && !this.open && !this.typed; }
  private lift?: { at: number; id: number };
  carry(id: number) {
    const s = this.c.store, e = s.ents.get(id);
    if (!s.attaching.peek() || !this.live || !this.able || !e || e.v.carried !== undefined || s.carried.peek() !== undefined) return;
    const cmd = moveCmd(e.v, s.you); if (!cmd) return;
    this.cancelInteract(); this.lmb = this.tapped = false; this.aimer.lock = null;
    this.c.send(cmd);
  }
  place(cancel = false) {
    const s = this.c.store, v = s.ents.get(s.carried.peek()!)?.v;
    if (!v || v.carried !== s.you) return;
    const p = cancel ? undefined : ahead(s.me, this.yaw), cmd = moveCmd(v, s.you, p);
    s.placeWhy = p && { at: s.now(), reason: obstruction(v, p, s) ?? '空地不够或超出院界' };
    if (cmd) this.c.send(cmd);
  }
  private lifted(at: number) {
    const a = this.lift; if (!a || at - a.at < 360) return false;
    this.lift = undefined;
    if (a.id === this.focus.ent?.id) this.carry(a.id);
    return true;
  }
  private release() { this.lift = undefined; this.palm.cancel(); if (this.pin) this.pin.dodge = false; this.keys.clear(); this.tapped = false; this.grip = null; this.lmb = this.rmb.on = this.mmb.on = this.jumpHeld = this.touchJump = false; this.shiftAt = -1; this.f.on = false; this.hud.hold.value = 0; this.cancelThrow(); this.touch?.reset(); }
  private down(e: MouseEvent) {
    if (!this.live) return; this.c.audio.unlock(); this.el.focus({ preventScroll: true }); this.mx = e.clientX; this.my = e.clientY; if (e.button === 1) { e.preventDefault(); const l = this.aimer.lock; this.mmb = { on: true, moved: 0, at: e.timeStamp, part: this.c.store.vit.peek()?.attach && l?.v.parts?.length ? l.id : 0 }; return; }
    if (this.c.store.attaching.peek() && !this.build_.active) {
      if (this.c.store.carried.peek() !== undefined && (e.button === 0 || e.button === 2)) return this.place(e.button === 2);
      const a = this.focus.ent;
      if (e.button === 0 && a && movable(a.v) && !this.c.settings.touch.value &&
        (a.x - this.c.store.me.x) * Math.sin(this.yaw) + (a.z - this.c.store.me.z) * Math.cos(this.yaw) > 0) {
        this.lift = { at: e.timeStamp, id: a.id };
        if (!this.noLock && !this.hud.locked.value) this.lock();
        return;
      }
    }
    if (!this.noLock && !this.hud.locked.value && !this.c.settings.touch.value) { this.lock(); if (e.button === 0 || !this.noLock) return; }
    if (e.button === 2) { if (this.build_.active) { this.rmb = { on: true, moved: 0, t: performance.now() }; if (!this.noLock) this.build(null); return; } if (this.thr) { this.cancelThrow(); return; } this.rmb = { on: true, moved: 0, t: performance.now() }; if (!this.noLock) this.cast('weapon'); }
    else if (e.button === 0) { this.lmb = true; this.primary(true); }
  }
  private up(b: number, at: number) {
    if (b === 0 && this.lift) {
      if (!this.lifted(at) && this.live) { this.lift = undefined; this.primary(true); this.primary(false); }
      return;
    }
    if (b === 0) { if (this.lmb) { this.lmb = false; this.primary(false); } } else if (b === 1) { const m = this.mmb; if (!m.on || !this.live) return; m.on = false;
      const l = this.aimer.lock, a = this.c.store.vit.peek()?.attach;
      if (m.part && a) {
        if (l?.id !== m.part) return;
        if (at - m.at >= HOLD) this.toggleLock();
        else { const cmd = partCmd(l.v, a); if (cmd) this.c.send(cmd); }
      } else if (m.moved < 8) this.toggleLock(); }
    else if (b === 2 && this.rmb.on) { this.rmb.on = false; if (this.noLock && this.live && this.rmb.moved < 6 && performance.now() - this.rmb.t < 260) { if (this.build_.active) this.build(null); else this.cast('weapon'); } }
  }
  private move(e: MouseEvent) {
    if (this.hud.locked.value ? this.palm.move(e.movementX, e.movementY, true, true) : this.palm.move(e.clientX, e.clientY, true)) return; this.mx = e.clientX; this.my = e.clientY; if (!this.live) return; const a = Math.abs(e.movementX) + Math.abs(e.movementY); this.rmb.moved += a; this.mmb.moved += a; if (this.hud.locked.value || (this.noLock && this.rmb.on && this.rmb.moved > 5) || (this.noLock && this.mmb.on)) { if (Math.abs(e.movementX) > 260 || Math.abs(e.movementY) > 260) return;   /* 部分浏览器在锁定指针时会冒出整屏幅度的假位移 */ this.look.x += e.movementX; this.look.y += e.movementY; } }
  private wheel(e: WheelEvent) {
    e.preventDefault(); if (!this.live) return; const d = Math.sign(e.deltaY || e.deltaX); if (!d) return; if (e.altKey) { const h = this.c.store.hot.value, n = HOT_SIZE; let i = this.c.store.hotSel.value; for (let k = 0; k < n + 1; k++) { i = ((i + 1 + d) % (n + 1) + n + 1) % (n + 1) - 1; if (i < 0 || h[i]) break; } this.c.store.hotSel.value = i; return; }
    if (this.build_.active && !this.build_.demolish && !e.shiftKey) { this.build_.turn(d); return; } this.rig.zoom(Math.abs(e.deltaY) > 40 || e.deltaMode ? d : clamp(e.deltaY / 40, -1, 1));
  }
  private key(e: KeyboardEvent) {
    const k = e.code; this.typed = typing(); if (this.typed || e.isComposing || !this.c.store.info) return; if (e.ctrlKey && k !== 'ControlLeft' && k !== 'ControlRight' && !['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(k) || e.metaKey) return;
    if (k === 'Tab' || k === 'Space' || k === 'F1' || k.startsWith('Arrow') || k.startsWith('Alt')) e.preventDefault(); if (e.repeat) return;
    if (k.startsWith('Alt') && (this.c.store.vit.peek()?.practice || this.c.store.attaching.peek()) && document.pointerLockElement === this.el) {
      this.freeCursor = true; document.exitPointerLock(); return;
    }
    if (this.open) { if (this.c.ui.hotkey(k)) e.preventDefault(); return; }
    if (this.c.store.attaching.peek()) {
      if (this.c.store.carried.peek() !== undefined) {
        if (k === 'Escape') { this.freeCursor = this.hud.locked.value; return this.place(true); }
        if (k === 'KeyG') return;
      }
      const a = this.c.store.trial.peek();
      if (a && /^Digit[1-6]$/.test(k)) {
        const r = a.hand[Number(k[5]) - 1];
        if (r && (a.tour === 'free' || a.tour === 'ownPick')) this.c.send({ c: 'palm', uid: r.uid });
        return;
      }
      if (k === 'KeyF' && a?.tour === 'moveUp' && a.point) return this.carry(a.point);
      if (k === 'KeyG') { this.keys.add(k); this.palm.begin(e.timeStamp, this.hud.locked.value ? undefined : this.mx, this.hud.locked.value ? undefined : this.my); return; }
      if (['KeyZ', 'KeyV', 'KeyH', 'KeyT', 'KeyX'].includes(k)) return;
    }
    if (this.build_.active) { const m: Record<string, string> = { KeyR: 'turn', KeyQ: 'down', KeyE: 'up', KeyX: 'toggle', KeyF: 'pick', Escape: 'exit' }; if (m[k]) { e.preventDefault(); this.buildKey(m[k], true); return; } if (k === 'KeyB') this.build(null); else if (k === 'KeyG' || k === 'KeyZ' || k === 'KeyV' || k === 'KeyT') return; }
    this.keys.add(k); if (k === 'Escape' && this.thr) { this.cancelThrow(); return; } if (UI_KEYS.has(k)) { if (this.c.ui.hotkey(k)) { e.preventDefault(); this.keys.delete(k); } return; }
    if (k === 'Space') { this.jumpHeld = true; this.hop(); } else if (k === 'ShiftLeft' || k === 'ShiftRight') this.shiftAt = performance.now(); else if (SKILL_KEYS[k]) this.cast(SKILL_KEYS[k], e.timeStamp); else if (k === 'KeyF') this.press('interact', true, e.timeStamp);
    else if (k === 'KeyX') this.nextPreset(); else if (k === 'KeyH') this.press('ride', true); else if (k === 'KeyG') this.nextCmd(); else if (k === 'KeyT') this.aimThrow(e.timeStamp); else if (/^Digit[1-9]$/.test(k)) this.selectHot(+k[5] - 1); else if (k === 'CapsLock') return; else this.c.ui.hotkey(k);
  }
  private keyUp(k: string, at: number) {
    if (!this.keys.delete(k)) return; if (k === 'KeyG') this.palm.end(at); if (k === 'Space') this.jumpHeld = false; else if (k.startsWith('Shift')) { if (this.shiftAt > 0 && performance.now() - this.shiftAt < 220) this.dodge(); this.shiftAt = -1; } else if (k === 'KeyF') this.press('interact', false, at); else if (k === 'KeyT' && this.thr?.key === 'T') { if (!this.thr.seen || at - this.thr.seen < SNARE.look) { this.cancelThrow(); this.snap(true); } else this.throwNow(); }
  }
  /** 触屏/HUD 按键 */
  press(k: PressKey, d: boolean, at?: number) {
    if (d && !this.live) return;
    if (d && (k === 'attack' || k === 'interact') && this.c.store.carried.peek() !== undefined) return this.place();
    if (k === 'attach') { if (d) this.palm.begin(at ?? performance.now()); else this.palm.end(at ?? performance.now()); } else if (k === 'attack') { this.lmb = d; this.primary(d); } else if (k === 'rest') { this.lmb = this.tapped = false; if (this.thr?.key === 'L') this.cancelThrow(); } else if (k === 'jump') { this.touchJump = d; if (d) this.hop(); } else if (k === 'dodge') { if (d) this.dodge(); } else if (k === 'lock') { if (d) this.toggleLock(); } else if (k === 'interact') { if (d) this.useStart(at); else this.useEnd(at); } else if (k === 'snare') { if (d) this.snap(false); } else if (k === 'ride') { if (d) this.saddle(); } else if (d) this.cast(k, at);
  }
  private tap(x: number, y: number) {
    if (!this.live || this.build_.active) return; const r = this.c.ents.aimRay(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2, 40), e = r.ent; if (!e) return; if (hostile(this.c, e)) { this.aimer.lock = this.aimer.lock === e ? null : e; this.c.audio.ui('click'); return; }
    if (e === this.focus.ent && this.acts.length) this.doAct(0);
  }
  private buildKey(k: string, d: boolean) { const b = this.build_; if (k === 'place') { this.lmb = d; if (d) this.primary(true); return; } if (!d) return; if (k === 'turn') b.turn(1); else if (k === 'up') b.raise(1); else if (k === 'down') b.raise(-1); else if (k === 'exit') this.build(null); else if (k === 'toggle') this.build(b.demolish ? this.lastDef : (this.lastDef = this.building, 'demolish')); else if (k === 'pick') { const id = b.eyedrop(this.aimer); if (id) { const r = b.rot; this.build(id); b.rot = r; this.c.audio.ui('click'); } } }
  private lastDef: string | null = null;
  /** 刚下令落成的单件设施：等它真的立起来再退出放置 */ private single: string | null = null;

  // ── 动作 ──
  private has(l: StatusId[]) { const st = this.me?.v.st; if (st) for (const s of st) if (l.includes(s[0])) return true; return false; }
  private get me() { return this.c.store.ents.get(this.c.store.you); }
  private get down_() { const v = this.c.store.vit.value; return !!v && (v.hp <= 0 || v.downed !== undefined); }
  /** 受控（眩晕/冰冻/沉睡/恐惧/定身等）或倒地时不能起跳 */
  private hop() { if (this.able && !this.has(ROOTED)) this.body?.pressJump(); }
  private get able() { return !this.down_ && !this.has(NO_ACT); }
  private turnTo(a: Aim, t = 0.55) { this.faceTo = a.rot; this.faceT = t; }
  /** 特写中按下的幻技、投出的契符：准星还跟着特写镜头，等镜头还原、准星归位再出手 */ private later: (() => void) | null = null;
  private afterSpot(f: () => void) { if (!this.rig.spotting) return false; this.rig.endSpot(); this.later = f; return true; }
  /** 设施落成、自动退出放置的时刻：紧跟着的右键多半还是想「收手」，别当成放幻技 */ private quitAt = -1e9;
  /** 做不成时的提示：连按不刷屏 */
  private hint(t: string) { const n = this.c.store.now(); if (n - this.hintT > 0.8) { this.hintT = n; this.c.ui.toast(t, 'info'); } this.c.audio.ui('error'); }
  cast(k: SkillKey, at = performance.now()) {
    if (k === 'weapon' && performance.now() - this.quitAt < 900) { this.quitAt = -1e9; return; }
    const trial = this.c.store.trial.peek();
    if (trial?.tour === 'free' && !trial.aim) return;
    const primed = !this.down_ && this.c.store.vit.peek()?.attach?.primed;
    if (k === 'ult' && this.c.store.vit.value?.ultOn && !this.able) return this.hint('受控中，暂不能放绝技');
    if ((!this.able && !primed) || this.afterSpot(() => this.cast(k))) return; const s = this.c.store, lo = s.loadout.value, c = lo?.compiled, cd = s.vit.value?.cd[k]; if (!c) return; const say = (t: string) => this.hint(t);
    if (k === 'ult' ? !c.ult : k === 'combo' ? !c.combo : !c.skills[k as ActiveSlot]) { say(k === 'combo' ? '尚未激活带合体技的羁绊' : k === 'ult' ? '变身要在兵、甲、遁、器四位放上至少两只灵兽' : `「${SLOT_INFO[k as ActiveSlot].name}」位尚未安放灵兽`); return; }
    if (primed && k !== 'ult' && k !== 'combo') {
      const aim = this.aim(); this.turnTo(aim); this.c.send({ c: 'cast', key: k, aim }); return;
    }
    if (cd && cd[0] > 0.4) { this.c.audio.ui('error'); return; } if (this.has(['silence'])) return say(k === 'ult' ? '灵力被封，无法变身' : '灵力被封，无法施展幻技');
    const v = s.vit.value, why = !v ? '' : k === 'ult' ? v.ultLeft ? '' : shortOf('ult', v.ult, ULT_MAX) : shortOf(k, v.sp, (k === 'combo' ? c.combo! : c.skills[k as ActiveSlot]!).cost); if (why) return say(why);   // 注定放不出来的只提示，不发命令，骑着的也不必下来
    const a = this.aim(), go = k === 'ult' && !v?.ultLeft && !!v; this.turnTo(a, 0.7);
    const g = v?.ultOn;
    if (k === 'ult' && g?.style === 'beat' && g.seg === 9 && g.beatTime === undefined && s.drumAt.peek() === undefined) s.drumAt.value = at / 1000;
    this.act_({ c: 'cast', key: k, aim: a, ...(k === 'ult' && { press: ++this.pressId, at: at / 1000, queued: s.solo ? Math.max(0, performance.now() - at) / 1000 : undefined }) }); if (go && !this.pinned) { const b = this.body!, at = !b.grounded && !b.swimming && b.airT > 0.1 ? RISE.leap : 0; b.halt(); this.pin = { till: performance.now() + 1000, next: 0, ask: true }; this.c.ents.rise?.(s.you, at); }
  }
  // ── 变身那套动作 ──
  /** 动作里人走不动：按下那一刻本地先站定，等到服务器的答复再照时间轴算到几时能动；一秒没答复、或服务器说变不了就放开。next=下次把准星报给服务器的时刻(开场一击按触地那一刻的瞄准放)；dodge=快能动时按下的闪避，留着接上 */
  private pin: { till: number; next: number; dodge?: boolean; /** 还在等答复 */ ask?: boolean } | null = null;
  private get pinned() { return !!this.pin && performance.now() < this.pin.till; }
  private risen(e: { sp: string | null; at?: number }) { if (!e.sp) { this.pin = null; this.rig.endRise(); return; } const now = performance.now(), at = e.at ?? 0; this.body?.halt(); this.pin = { till: now + (RISE.free - at) * 1000, next: now + 200 }; this.rig.rise(at); }
  /** 每帧一次：面朝准星，隔一会儿报一次瞄准；到点放开 */
  private rising() {
    const p = this.pin; if (!p) return false; const now = performance.now(); if (now >= p.till || this.down_) { this.pin = null; if (p.dodge && !this.down_) this.dodge(); return false; }
    const a = this.aim(); this.turnTo(a, 0.12);
    // 准星复用变身命令。变身落地后同一命令会放绝技，留两拍避免误触。
    const stop = p.till - (RISE.free - RISE.land) * 1000 - 100;
    if (p.next && now >= p.next && now < stop) { p.next = now + 180; this.c.send({ c: 'cast', key: 'ult', aim: a }); } return true;
  }
  // ── 骑乘 ──
  /** 骑着谁；seat=坐稳的时刻（现身后半秒）；off=本地先按下来了，等服务器答复到这一刻为止 */ private mount: { sp: string; seat: number } | null = null; private offTill = 0; private askT = 0;
  /** 坐骑位上那只 */
  private get steed() { const s = this.c.store, u = s.presets.value[s.profile.value?.preset ?? 0]?.core; return u ? s.beasts.value.find(b => b.uid === u && !(b.wound! > 0) && !b.at.startsWith('bld:'))?.sp : undefined; }
  private rideNow() {
    const s = this.c.store, now = performance.now(), sp = this.me?.v.ride; if (!sp) { this.mount = null; this.offTill = 0; } else if (now < this.offTill) this.mount = null; else if (this.mount?.sp !== sp) this.mount = { sp, seat: now + RIDE.mount * 1000 };
    const st = this.steed, why = this.mount ? '' : rideWhy({ sp: st, lv: s.profile.value?.lv ?? 1, realm: !!s.realm.value, ban: s.vit.value?.thrown, held: this.has(SEATLESS), down: this.down_ }), h = this.hud.ride.value, on = !!this.mount; if (h.on !== on || h.sp !== st || h.why !== why) this.hud.ride.value = { on, sp: st, why };
    return this.mount && now >= this.mount.seat ? rideOf(this.mount.sp) : undefined;
  }
  /** 坐骑键：没骑着就召来骑上，骑着就下来 */
  private saddle() {
    const h = this.hud.ride.value, now = performance.now(); if (this.mount) { this.alight(); this.c.send({ c: 'ride', on: false }); return; } if (now - this.askT < 250 || this.pinned) return;
    if (h.why) { this.c.ui.toast(h.why, 'info'); this.c.audio.ui('error'); return; } this.askT = now; this.offTill = 0; this.cancelThrow(); this.c.send({ c: 'ride', on: true });
  }
  /** 本地先下来，不等服务器：动手那一下不能还按坐骑的速度往前冲 */
  private alight() { if (this.mount) { this.mount = null; this.offTill = performance.now() + 1200; } }
  /** 要动手脚的命令都从这里发：骑着的先下来，一次按键就完成 */
  private act_(m: Cmd) { if (this.pinned && holds(m)) return; if (this.mount && dismounts(m, m.c === 'useItem' ? this.bag()[m.slot]?.id : undefined)) this.alight(); this.c.send(m); }
  private dodge() { const b = this.body; if (!b || !this.able || b.swimming) return; if (this.pinned) { this.pin!.dodge = this.pin!.till - performance.now() < 260; return; } const v = this.c.store.vit.value; if (v && v.st < DODGE_COST) { this.hint(shortOf('dodge', v.st, DODGE_COST)); return; } const [x, z] = this.wish(), rot = Math.hypot(x, z) > 0.1 ? Math.atan2(x, z) : this.aimer.target ? this.rig.yaw + Math.PI : b.rot; this.faceT = 0; this.act_({ c: 'dodge', rot: angDiff(0, rot) }); }
  private toggleLock() { const a = this.aimer; a.lock = a.lock ? null : a.target && hostile(this.c, a.target) ? a.target : null; this.c.audio.ui('click'); }
  private nextPreset() { const s = this.c.store, n = s.presets.value.length || 3, cur = s.profile.value?.preset ?? 0; for (let i = 1; i < n; i++) { const j = (cur + i) % n; if (Object.values(s.presets.value[j] ?? {}).some(Boolean)) { this.c.send({ c: 'preset', i: j }); return; } } this.c.ui.toast('其他阵谱尚未布置（按 K 编排灵阵）', 'info'); }
  private nextCmd() { const t = this.aimer.target, h = this.hud.cmd, i = CMDS.indexOf(h.value); h.value = t && hostile(this.c, t) && h.value !== 'attack' ? 'attack' : CMDS[(i + 1) % CMDS.length]; this.c.send({ c: 'command', mode: h.value, target: h.value === 'attack' ? t?.id : undefined }); }
  private bag() { return this.c.store.realm.value?.bag ?? this.c.store.bag.value; }
  private slotOf(id: string) { return this.bag().findIndex(s => s?.id === id); }
  private selectHot(i: number) { const s = this.c.store; if (i >= HOT_SIZE) return; const id = s.hot.value[i]; s.hotSel.value = s.hotSel.value === i || !id ? -1 : i; this.cancelThrow(); this.c.audio.ui('click'); }
  /** 当前手持（快捷栏选中且背包里有） */
  private held(): ItemDef | null { const s = this.c.store, i = s.hotSel.value, id = i >= 0 ? s.hot.value[i] : null; if (!id || this.slotOf(id) < 0) return null; const d = getItem(id); return d?.use ? d : null; }
  /** 按下 T：先当作要手动瞄准；很快松手则改为一键收服（见 keyUp） */
  private aimThrow(at: number) {
    if (!this.able || this.thr) return; const hot = this.c.store.hot.value; let best: ItemDef | null = null; for (const id of hot) { const d = id ? getItem(id) : null; if (d?.talisman && this.slotOf(d.id) >= 0) { best = d; break; } }
    if (!best) for (const s of this.bag()) { const d = s ? getItem(s.id) : null; if (d?.talisman && (!best || d.talisman.bonus < best.talisman!.bonus)) best = d; } if (!best) { this.noCharm(); return; } this.thr = { item: best, slot: this.slotOf(best.id), key: 'T', at };
  }
  private noCharm() { this.c.ui.toast(NO_CHARM, 'bad'); this.c.audio.ui('error'); }
  /** T 键刚按下、还分不出短按长按的那一小会儿不进入瞄准，免得一点就晃镜头 */
  private get throwing() { return !!this.thr && (this.thr.key !== 'T' || performance.now() - this.thr.at > SNARE.tap); }
  /** 一键收服：自动对准眼下那只，用够用的最便宜的契符立刻出手。不动快捷栏、不换手里的东西，普攻挥到一半也能投 */
  private snap(key: boolean) {
    if (!this.live || !this.able) return; const k = this.catcher, c = this.c; k.refresh(); const v = k.view.value; if (v?.state === 'busy') return;   // 契符还在它身上：连点不多花
    if (v?.state === 'none') return this.noCharm(); if (v?.state === 'full') { c.ui.toast('灵兽囊已满，请先放生一些', 'bad'); return; }
    if (!v && key && this.afterSpot(() => this.snap(true))) return; const t = v ? c.store.ents.get(v.id) : key ? this.throwPick() : null; if (!t || !capturable(t)) { if (key) c.ui.toast('身前没有可结契的灵兽。按住 T 可以自己瞄准', 'info'); return; }
    const { item } = k.best(t), slot = item ? this.slotOf(item.id) : -1; if (slot < 0) return this.noCharm(); const m = c.store.me, y = t.y + unitH(c, t) * 0.5, rot = Math.atan2(t.x - m.x, t.z - m.z), a: Aim = { x: r3(t.x), y: r3(y), z: r3(t.z), rot: r3(rot), pitch: 0, target: t.id };
    this.turnTo(a, 0.5); this.truce = performance.now() + SNARE.truce; this.act_({ c: 'useItem', slot, aim: a }); k.sent(t.id);
  }
  /** 收起瞄准。模式当场改回，不等下一帧：卡顿时准星与成功率不会在松手后还赖着 */
  private cancelThrow() { if (!this.thr) return; this.thr = null; this.arc.hide(); this.hud.odds.value = null; this.setMode(this.held()); }
  /** 此刻在做什么（准星样式、按键条据此切换） */
  private setMode(held: ItemDef | null): string { const b = this.build_, mode = b.active ? (b.demolish ? 'demolish' : 'build') : this.throwing ? 'throw' : held ? 'item' : 'normal'; if (this.hud.mode.value !== mode) this.hud.mode.value = mode; return mode; }
  private throwNow() { const t = this.thr; this.cancelThrow(); if (!t || !this.able) return; const slot = this.slotOf(t.item.id); if (slot < 0 || this.afterSpot(() => { this.thr = t; this.throwNow(); })) return; this.throwPick(); const a = this.aim(); if (this.aimer.target && !capturable(this.aimer.target)) a.target = undefined; this.turnTo(a, 0.5); this.act_({ c: 'useItem', slot, aim: a }); }
  /** 投符的瞄准。一点就松手时来不及经过一帧「投掷」模式，松手那刻也要补选一次目标，否则契符只会落在地上 */
  private throwPick() { const b = this.body!; return this.aimer.pick(b.x, b.y, b.z, { assist: Math.max(1.6, this.assist() * 1.6), near: 0, range: THROW_RANGE, filter: capturable }); }
  /** 准星吸附的宽窄：触屏与俯视时放宽 */
  private assist() { const S = this.c.settings; return S.autoAim.value ? (S.touch.value ? 2.4 : 1) * (this.rig.top > 0.6 ? 1.5 : 1) : 0; }
  /** 左键按下/松开 */
  private primary(d: boolean) {
    if (!d) { if (this.thr?.key === 'L') { this.tapped = false; this.throwNow(); } return; }   // 按下与松开落在同一帧时，别让 hold 再投一张
    this.atkT = 0; this.useT = 0; this.tapped = true; this.grip = null; if (this.build_.active) { if (this.build_.commit(false)) { this.c.audio.ui('click'); this.single = this.build_.single && !this.keys.has('ShiftLeft') ? this.building : null; } this.pressAt = performance.now(); this.atkT = 0; return; }
    const it = this.able ? this.held() : null; if (it?.use === 'throw') this.thr = { item: it, slot: this.slotOf(it.id), key: 'L', at: 0 };
  }
  private hold(dt: number) {
    this.atkT -= dt; this.useT -= dt; if (!this.lmb && !this.tapped) { this.grip = null; return; } if (this.build_.active) { this.tapped = false; if (!this.lmb) return; const dm = this.build_.demolish; if (this.atkT <= 0 && performance.now() - this.pressAt > (dm ? 550 : 280)) { this.atkT = dm ? 0.22 : 0.12; this.build_.commit(true); } return; } if (this.thr || !this.able) { this.tapped = false; return; } if (this.atkT > 0) return;
    const now = this.survey(), fresh = !this.grip, g = this.grip ??= grip(now), a = follow(g, now, g.plot ? null : this.own(g.id)); this.show(a ?? now); if (!a) { this.tapped = false; this.atkT = 0.1; return; }
    if (a.stuck) { this.tapped = false; if (!fresh) return; g.over = true; if (a.note) this.c.ui.toast(a.note, 'info'); this.c.audio.ui('error'); return; }
    if (a.tool || a.do === 'hand') { if (performance.now() < this.swingAt) return; /* 上一挥还没收住：记着这一下，收住了立刻补上 */ this.tapped = false; this.work(a); return; }
    this.tapped = false;
    if (a.do === 'use' || a.do === 'sow') { const it = this.held(); if (!it || this.useT > 0) return; const rep = it.use === 'plant' || it.use === 'fert'; this.useT = rep ? 0.27 : 1e9; const m = this.aim(); if (a.x !== undefined) { m.x = a.x; m.z = a.z!; m.rot = this.toward(a.x, a.z!); } if (rep) { this.turnTo(m, 0.4); this.workUntil = performance.now() + 400; } this.act_({ c: 'useItem', slot: this.slotOf(it.id), aim: m }); return; }
    if (performance.now() < this.truce) return; this.atkT = 0.1; const m = this.aim(); this.turnTo(m); this.act_({ c: 'attack', aim: m });
  }
  private toward(x: number, z: number) { const m = this.c.store.me; return Math.hypot(x - m.x, z - m.z) > 0.2 ? Math.atan2(x - m.x, z - m.z) : m.rot; }
  /** 挥一下工具，或徒手采一把 */
  private work(a: Act) {
    const m = this.c.store.me, x = a.x ?? m.x, z = a.z ?? m.z, rot = this.toward(x, z); this.faceTo = rot; this.faceT = 0.35; this.swingAt = performance.now() + (a.tool ? a.tool.tool!.swing * 1000 : 500) + 30;
    if (a.tool) this.act_({ c: 'tool', item: a.tool.id, aim: { x: r3(x), y: r3(m.y), z: r3(z), rot: r3(rot), pitch: 0, target: a.id || undefined } }); else this.act_({ c: 'interact', id: a.id });
  }
  /** 认准的那处资源点还能不能接着采 */
  private own(id: number): Act | null { const e = this.c.store.ents.get(id), m = this.c.store.me; return e && e.v.k === 'node' && (e.v.hpp ?? 1) > 0 && edgeDist(e, m.x, m.z) <= REACH.node + 0.4 ? nodeAct({ id, def: e.v.def, x: e.x, z: e.z }, this.c.store.profile.value?.kit) : null; }
  /** 打量四周，得出攻击键此刻该做什么（判断本身见 act.ts） */
  private survey(): Act {
    if (this.c.store.tour.peek()?.startsWith('rob')) return { do: 'atk', id: 0, label: '普攻' };
    const c = this.c, s = c.store, m = s.me, A = this.aimer, now = s.now(), item = this.held(), foes: Foe[] = [], sites: Site[] = [], b = s.loadout.value?.compiled.basic; if (b && this.reach.of !== b) this.reach = { of: b, r: reachOf(b.combo) }; const far = Math.max(this.reach.r, REACH.brawl); for (const [id, t] of this.fought) if (t < now) this.fought.delete(id);
    for (const e of s.ents.values()) {
      const v = e.v, dx = e.x - m.x, dz = e.z - m.z; if (e.id === s.you || Math.abs(dx) > far + 3 || Math.abs(dz) > far + 3) continue;
      if (v.k === 'node' || v.k === 'plot') { if (Math.abs(dx) > 6 || Math.abs(dz) > 6 || Math.abs(e.y - m.y) > 3 || (v.k === 'node' && (v.hpp ?? 1) <= 0)) continue; sites.push({ id: e.id, k: v.k, def: v.def, x: e.x, z: e.z, d: v.k === 'plot' ? Math.hypot(dx, dz) : edgeDist(e, m.x, m.z), g: +(v.data?.g ?? 0), w: +(v.data?.w ?? 0) }); continue; }
      if (!hostile(c, e)) continue; const d = Math.hypot(dx, dz) - unitR(c, e), mine = this.fought.has(e.id); if (d <= far) foes.push({ id: e.id, x: e.x, z: e.z, d: Math.max(0, d), hot: v.mood !== 'flee' && (v.mood === 'angry' || v.k === 'player' || v.k === 'summon' || (v.k === 'raider' && !v.name?.startsWith('游方幻灵师'))) || mine || A.lock === e, aimed: A.target === e && A.sure });
    }
    let pointed = A.hitId > 0 && A.hitDist < 40 ? A.hitId : 0; if (!pointed) { let bd = 0.7; for (const o of sites) { const d = Math.hypot(o.x - A.p.x, o.z - A.p.z); if (d < bd) { bd = d; pointed = o.id; } } }
    return decide({ x: m.x, z: m.z, yaw: this.rig.yaw, rot: m.rot, pointed, foes, sites: !item && s.vit.peek()?.follow?.long ? [] : sites, item, kit: s.profile.value?.kit, reach: this.reach.r, till: item?.use === 'plant' ? this.soil() : undefined, cur: this.hud.act.value.id });
  }
  /** 选着种子时脚前那片地翻不翻得动 */
  private soil() {
    const s = this.c.store, m = s.me, t = s.info!.terrain, p = this.aimer.p, d = Math.hypot(p.x - m.x, p.z - m.z), rot = d > 0.6 && d < 14 ? Math.atan2(p.x - m.x, p.z - m.z) : this.rig.yaw, x = m.x + Math.sin(rot) * 1.6, z = m.z + Math.cos(rot) * 1.6; if (s.realm.value) return { x, z, ok: false, why: '秘境里种不了地' };
    let why: string | undefined, ok = false; const R = 1; for (let cx = tillCell(x - R); cx <= x + R && !ok; cx++) for (let cz = tillCell(z - R); cz <= z + R; cz++) { if (Math.hypot(cx - x, cz - z) > R) continue; const w = tillBlock(t, cx, cz); if (w) { why ??= w; continue; } if ([...s.ents.values()].some(e => e.v.k === 'plot' && Math.abs(e.x - cx) < 0.3 && Math.abs(e.z - cz) < 0.3)) continue; ok = true; break; }
    return { x, z, ok, why };
  }
  private show(a: Act) { const o = this.hud.act.value; if (o.do !== a.do || o.id !== a.id || o.label !== a.label || o.note !== a.note || o.stuck !== a.stuck || o.tool !== a.tool || o.x !== a.x || o.z !== a.z) this.hud.act.value = a; }

  // ── 交互 ──
  doAct(i: number) {
    const e = this.focus.ent, a = this.acts[i]; if (!e || !a || this.down_) return; const m = this.c.store.me; this.faceTo = Math.atan2(e.x - m.x, e.z - m.z); this.faceT = 0.5;
    if (a.act === 'knock' || a.act === 'detach') {
      this.c.send(a.act === 'knock' ? { c: 'knock', id: e.id } : { c: 'detach', from: e.id }); return;
    }
    if (e.v.k === 'plot' || e.v.k === 'node' || e.v.k === 'npc') this.workUntil = performance.now() + 500;
    const arg = e.v.k === 'beast' && e.v.data?.mode === 'wild' && !a.act && e.v.sp ? feedFor(this.c, e.v.sp) : undefined; this.act_({ c: 'interact', id: e.id, act: a.act, arg }); this.focusT = Math.min(this.focusT, 0.12);
  }
  private useStart(at = performance.now()) { const f = this.f; f.at = at; f.on = true; f.t = f.rep = 0; f.done = false; f.id = this.focus.ent?.id ?? 0; f.k = this.focus.ent?.v.k ?? ''; if (!this.acts.length) { if (this.thr) this.cancelThrow(); return; } if (this.acts[0].hold) return; if (this.acts.some(a => a.hold)) return; f.done = true; this.doAct(0); f.rep = this.acts[0].repeat ?? 1e9; }
  cancelInteract() { this.f.on = false; this.hud.hold.value = 0; }
  private useEnd(at = performance.now()) {
    const f = this.f;
    if (f.on && !f.done && f.id === this.focus.ent?.id && this.acts[0]?.act === 'knock') {
      f.done = true; this.doAct(at - f.at >= 600 ? 1 : 0);
    }
    if (f.on && !f.done && f.id === (this.focus.ent?.id ?? 0) && this.acts.length && !this.acts[0].hold && f.t < 0.42) this.doAct(0); f.on = false; this.hud.hold.value = 0; }
  private useTick(dt: number) {
    const f = this.f; if (!f.on) return; f.t = this.acts[0]?.act === 'knock' ? (performance.now() - f.at) / 1000 : f.t + dt; const id = this.focus.ent?.id ?? 0, h = this.acts.findIndex(a => a.hold); if (!f.done && h >= 0 && id === f.id) { const k = clamp((f.t - 0.1) / 0.5, 0, 1); this.hud.hold.value = k; if (k >= 1) { f.done = true; f.rep = 1e9; this.hud.hold.value = 0; this.doAct(h); } return; }
    if (f.done && this.acts[0]?.repeat && this.able) { if (id !== f.id) { const v = this.focus.ent?.v; if (f.k !== 'plot') { f.on = false; return; } /* 田垄可以按着一路做过去；树石草采尽就算一次按完，下一株要重新按 */ if (v?.k !== 'plot') return; f.id = id; } if ((f.rep -= dt) <= 0) { f.rep = this.acts[0].repeat; this.doAct(0); } }
  }
  private noFocus() { if (!this.focus.ent && !this.hud.focus.value) return; this.focus = { ent: null, label: '', acts: [] }; this.acts = []; this.hud.focus.value = null; }
  private refocus() {
    const b = this.body!, y = this.rig.yaw, s = this.c.store; if (this.build_.active || this.down_ || s.carried.peek() !== undefined || s.tour.peek() && s.tour.peek() !== 'free') return this.noFocus(); const it = this.held()?.id ?? null, a = this.hud.act.value, own = a.id && a.do !== 'atk' ? s.ents.get(a.id) : undefined; let e = pickFocus(this.c, b.x, b.y, b.z, Math.sin(y), Math.cos(y), b.rot, this.focus.ent, it); if (own && !s.vit.peek()?.attach && (!e || e.v.k === 'node' || e.v.k === 'plot')) e = own; /* 攻击键盯着哪处，提示就说哪处 */ const f = e && actsOf(this.c, e); if (!e || !f) return this.noFocus();
    this.acts = f.acts; this.focus = { ent: e, label: f.label, acts: f.acts }; const h = this.hud.focus.value; if (!h || h.id !== e.id || h.label !== f.label || h.note !== f.note || h.acts.length !== f.acts.length || h.acts.some((a, j) => a.label !== f.acts[j].label)) this.hud.focus.value = { id: e.id, label: f.label, note: f.note, acts: f.acts };
  }

  // ── 主循环 ──
  private wish(): [number, number] {
    const k = this.keys, a = (p: string, q: string) => (k.has(p) || k.has(q) ? 1 : 0); let r = a('KeyD', '') - a('KeyA', '') + this.touch.mx, f = a('KeyW', 'ArrowUp') - a('KeyS', 'ArrowDown') + this.touch.my; const l = Math.hypot(r, f); if (l > 1) { r /= l; f /= l; }
    const s = Math.sin(this.rig.yaw), c = Math.cos(this.rig.yaw); W[0] = s * f - c * r; W[1] = c * f + s * r; return W;
  }
  update(dt: number) {
    const c = this.c, s = c.store, w = s.info; if (!w) return; if (!this.body || this.body.t !== w.terrain) this.teleported(); const b = this.body!; b.cols = w.cols; this.typed = typing(); if (this.typed && this.keys.size) this.release();
    const v = s.vit.value, S = c.settings, me = this.me, down = this.down_, act = this.live && !down;
    // 视角
    const turning = this.look.x || this.look.y;
    const q = 0.0024 * S.sens.value * clamp(this.rig.cam.fov / 62, 0.5, 1.2); if (this.look.x || this.look.y) { this.nudge += Math.hypot(this.look.x, this.look.y); this.rig.rotate(this.look.x * q, this.look.y * q * (S.invertY.value ? -1 : 1)); this.look.x = this.look.y = 0; } const ar = (this.keys.has('ArrowLeft') ? 1 : 0) - (this.keys.has('ArrowRight') ? 1 : 0); if (ar && act) this.rig.rotate(-ar * dt * 2.4, 0);
    if (v?.attach) { this.palm.advance(performance.now()); this.lifted(performance.now()); }
    if (this.mmb.on && this.mmb.part && performance.now() - this.mmb.at >= HOLD) {
      this.mmb.on = false;
      if (this.aimer.lock?.id === this.mmb.part) this.toggleLock();
    }
    // 夺宝者会穿身冲过；交手后只在玩家没转镜头时把它带回视野。
    const a = v?.attach, foe = a?.aim && s.ents.get(a.aim.id);
    if (a?.tour !== this.scene) {
      if (!this.scene) this.beforeTour = this.rig.distance;
      if (!a?.tour) this.rig.setDist(this.beforeTour);
      this.scene = a?.tour;
      const port = innerWidth < innerHeight;
      this.rig.teaching = this.scene?.match(/^(shot|rob)/) ? port ? { side: .78, yaw: .36 } : { side: 1.02, yaw: .59 } : undefined;
      if (port && this.scene?.startsWith('own')) this.rig.teaching = { side: 0, yaw: 0 };
      if (this.scene === 'wellPut') {
        this.rig.setDist(port ? 7.8 : 3.95); this.rig.pitch = .48; this.rig.yaw = .12; b.rot = -1.04;
      } else if (this.scene === 'lampPut') {
        this.rig.setDist(port ? 10.5 : 5); this.rig.steer(.24, 1); b.rot = .68;
      } else if (this.scene === 'lampLook') {
        this.rig.setDist(port ? 10 : 6.25); this.rig.pitch = .58; this.rig.yaw = port ? -1.42 : -.65;
      } else if (this.scene === 'shotPlain' || this.scene === 'robHit') {
        this.rig.setDist(port ? 6 : 3.65); this.rig.pitch = this.scene === 'robHit' ? .08 : .23;
        const target = a?.point && s.ents.get(a.point);
        if (target) {
          b.rot = Math.atan2(target.x - b.x, target.z - b.z);
          this.rig.yaw = b.rot + this.rig.teaching!.yaw;
        }
      } else if (this.scene === 'ownPut') {
        this.release(); this.faceT = 0; this.c.fx.clear(); this.rig.reset();
        if (document.pointerLockElement === this.el) { this.freeCursor = true; document.exitPointerLock(); }
        this.rig.setDist(port ? 12.8 : 5.15); this.rig.pitch = .44; this.rig.yaw = port ? 0 : -.22; b.rot = -.28;
      } else if (this.scene === 'ownFire') {
        b.rot = -.95;
      } else if (this.scene === 'ownLook') {
        b.rot = .25;
        this.rig.setDist(port ? 8.2 : 4.48); this.rig.pitch = .39; this.rig.yaw = -.19;
      } else if (this.scene === 'moveUp' || this.scene === 'moveDown') {
        const moving = this.scene === 'moveDown';
        this.rig.setDist(port ? 11.25 : moving ? 6.9 : 5.8); this.rig.pitch = moving ? .53 : .38; this.rig.yaw = moving ? port ? -.08 : .07 : -.16;
      } else if (this.scene === 'moveLook' && a?.site) {
        this.rig.setDist(port ? 10.5 : 5.45); this.rig.pitch = .48;
        this.rig.yaw = port ? -.78 : -.43;
      } else if (this.scene === 'free') {
        this.release(); this.c.fx.clear();
        this.rig.setDist(port ? 10 : 6.45); this.rig.pitch = .55; this.rig.yaw = b.rot = port ? 0 : -.12;
      }
    }
    if (foe && S.autoAim.value && (a.fighting || a.tour?.startsWith('rob')) && act && !this.aimer.lock && !ar && !turning) {
      const dx = foe.x - b.x, dz = foe.z - b.z;
      if (Math.hypot(dx, dz) > 1) this.rig.steer(Math.atan2(dx, dz) + (this.rig.teaching?.yaw ?? 0), 1 - Math.exp(-4 * dt));
    }
    const lk = this.aimer.lock; if (lk && !this.build_.active) this.rig.steer(Math.atan2(lk.x - b.x, lk.z - b.z), 1 - Math.exp(-6 * dt));
    // 移动意图
    const it = this.intent; [it.mx, it.mz] = act && !this.has(ROOTED) ? this.wish() : Z0; this.fearful(it); if (v) { if (v.st <= 0.5) this.tired = true; else if (v.st > 15) this.tired = false; }
    const moving = it.mx || it.mz, sprint = (this.shiftAt > 0 && performance.now() - this.shiftAt > 200) || this.touch.run; it.run = !!moving && sprint && !this.tired; it.jumpHeld = act && !this.has(FROZEN) && (this.jumpHeld || this.touchJump); it.mul = down ? 0 : v?.speed ?? 1; it.feather = !!v?.feather; it.breath = !this.tired; it.dead = down; const rd = it.ride = this.rideNow(); if (this.rising()) { it.mx = it.mz = 0; it.run = it.led = false; it.mul = 0; }
    this.faceT -= dt; const held = this.held(), throwing = this.throwing; it.face = s.carried.peek() !== undefined ? this.yaw : throwing ? this.aimer.make(b.x, b.y, b.z).rot : this.faceT > 0 ? this.faceTo : undefined; if (down || this.has(FROZEN)) it.face = undefined; if (throwing) it.run = false;
    const step = v?.forms?.wing;
    it.stepOn = v?.forms && !!step;
    it.airStep = step?.air && (step.form === 'wings' || step.form === 'boots');
    b.update(dt, it); if (b.curbed && !this.warned) { this.warned = true; c.ui.toast('到岛边了，再往外就是云海', 'info'); } if (v?.fell && !this.sunk) this.sunk = { y: b.y, p: this.rig.pitch }; else if (!v?.fell && this.sunk) { this.rig.pitch = this.sunk.p; this.sunk = null; } if (this.sunk) this.rig.pitch += (1 - this.rig.pitch) * (1 - Math.exp(-3 * dt)); if (b.landed > 9) { c.engine.shake(clamp((b.landed - 8) / 26, 0.05, 0.5)); this.rig.kick(-2); } if (b.jumped) c.audio.sfx('jump', b.x, b.y, b.z, 0.5); if (b.landed > 3) c.audio.sfx('land', b.x, b.y, b.z, clamp(b.landed / 16, 0.2, 1)); this.steps(dt, b);
    this.sync(); if (me) { me.anim = v?.fell ? 'fall' : down ? 'dead' : this.has(['sleep']) || s.vit.value?.rest ? 'sleep' : (s.realm.value?.extracting || v?.way) && b.speed < 0.3 ? 'work' : b.anim; me.speed = b.speed; me.x = s.me.x; me.y = s.me.y; me.z = s.me.z; me.rot = s.me.rot; }
    // 镜头与准星
    if (this.rig.spotting) { if (down || throwing || moving || it.jumpHeld || this.lmb || this.rmb.on || this.nudge > 60 || this.build_.active || this.aimer.lock) this.rig.endSpot(); }
    // 只拉远时，贴着井走会被井沿把镜头推到身前，搬运视点要高过井顶。
    const carrying = s.carried.peek() !== undefined && a?.tour !== 'moveDown';
    const lesson = this.scene && /^(own|move|free)/.test(this.scene);
    const lift = lesson && innerWidth < innerHeight ? -1.13 : carrying ? 1.05 : rd ? clamp(rd.height * .4, .6, 1.2) : lesson && innerHeight <= 500 ? -.18 : 0;
    this.rig.update(dt, w, s.me.x, this.sunk ? Math.max(this.sunk.y, s.me.y) : s.me.y, s.me.z, { fov: S.fov.value, aim: throwing, build: this.build_.active, speed: b.speed, lift: lift - (down ? 0.7 : 0), far: carrying ? Math.max(0, 12 - this.rig.distance) : rd ? 1.7 : 0 });
    const free = this.noLock && !S.touch.value && !this.hud.locked.value, cx = free ? this.mx : innerWidth / 2, cy = free ? this.my : innerHeight / 2, cu = this.hud.cursor.value; if (Math.abs(cu[0] - cx) + Math.abs(cu[1] - cy) > 0.5) this.hud.cursor.value = [cx, cy];
    this.aimer.cast(cx / innerWidth * 2 - 1, 1 - cy / innerHeight * 2, b.x, b.y, b.z); const as = this.assist(), mode = this.setMode(held);
    let t: CEnt | null = null; if (mode === 'throw') t = this.throwPick(); else if (mode === 'normal' || held?.use === 'eat') t = this.aimer.pick(b.x, b.y, b.z, { assist: v?.attach && as ? 3 : as, near: as && v?.attach ? 6 : as && (this.lmb && this.hud.act.value.do === 'atk' || S.touch.value) ? 4.6 : 0, range: 48, filter: this.isFoe }); else this.aimer.target = null;
    this.hud.lockId!.value = this.aimer.lock?.id ?? 0;
    const tid = t?.id ?? 0; if (this.hud.target.value !== tid) this.hud.target.value = tid;
    if (this.later && !this.rig.spotting) { const f = this.later; this.later = null; if (act) f(); }
    // 模式
    if (this.build_.active) { this.build_.update(dt, this.aimer); const h = this.hud.build.value, bd = this.build_, def = bd.demolish ? 'demolish' : bd.def!.id; if (!h || h.def !== def || h.ok !== bd.ok || h.why !== bd.why || h.lift !== bd.lift) this.hud.build.value = { def, ok: bd.ok, why: bd.why, lift: bd.lift }; }
    if (throwing) { this.thr!.seen ??= performance.now(); const o = t ? Math.round(odds(c, t, this.thr!.item) * 100) / 100 : null; if (this.hud.odds.value !== o) this.hud.odds.value = o; this.arc.update(dt, this.aimer.p, t, o); }
    this.catcher.update(dt, act && !this.build_.active); this.cells(held); if ((this.focusT -= dt) <= 0) { this.focusT = 0.1; if (!this.grip) this.show(this.survey()); this.refocus(); } if (act && !this.rig.spotting) { this.hold(dt); this.useTick(dt); } if ((this.syncT -= dt) <= 0) { this.syncT = 0.5; this.touch.sync(this.open, this.build_.active, this.build_.demolish); }
    this.report(dt, b);
  }
  /** 坠入云海：镜头停在这个高度往下看，人继续落进云里；醒来后还原俯仰 */ private sunk: { y: number; p: number } | null = null; /** 头一回被岛缘拦住时说一声 */ private warned = false;
  /** 特写期间鼠标累计移动量：手滑一点不算，真要转视角就收 */ private nudge = 0;
  private workUntil = 0;
  get working() { return performance.now() < Math.max(this.swingAt, this.workUntil); }
  get spotting() { return this.rig.spotting; }
  spot(dur: number, back = false) { const b = this.body; if (!b || this.down_ || this.thr || this.build_.active || this.aimer.lock || b.speed > 0.6 || !this.c.store.info) return false;
    // 站在墙边、屋里时换个看得见人的机位；四面都贴着墙就不做特写
    let best = 0, room = 0; for (const o of back ? [0.75, -0.75, 0.2] : [0.8, -0.8, 0.2, 1.5, -1.5]) { const y = b.rot + (back ? 0 : Math.PI) + o, d = this.rig.clear(this.c.store.info, b.x, b.y, b.z, y); if (d > room + 0.3) { room = d; best = y; } } if (room < 1.9) return false;
    this.nudge = 0; this.rig.spot(dur, best); return true;
  }
  private isFoe = (e: CEnt) => hostile(this.c, e);
  /** 恐惧/魅惑：身不由己地远离/靠近最近的敌人 */
  private fearful(it: Intent) { const fear = this.has(['fear']), charm = this.has(['charm']); it.led = fear || charm; if (!it.led) return; let n: CEnt | null = null, d = 1e9; const m = this.c.store.me; for (const e of this.c.store.ents.values()) if (hostile(this.c, e)) { const k = Math.hypot(e.x - m.x, e.z - m.z); if (k < d) { d = k; n = e; } } if (!n || d > 25 || (charm && d < 1.5)) { it.mx = it.mz = 0; return; } const k = (fear ? -0.8 : 0.6) / Math.max(d, 0.01); it.mx = (n.x - m.x) * k; it.mz = (n.z - m.z) * k; }
  private sync() { const b = this.body!, m = this.c.store.me; m.x = b.x + b.ox; m.y = b.y + b.oy; m.z = b.z + b.oz; m.rot = b.rot; }
  /** 脚步声（音频模块按脚下地表换音色）：脚真踩下去那一刻才响。另按距离数步会比脚快半拍。骑着时人不迈步，才按坐骑步幅数 */
  private steps(dt: number, b: Body) {
    const falls = this.intent.ride ? undefined : (this.c.ents.model(this.c.store.you) as HumanModel | undefined)?.falls, fell = falls !== this.falls; this.falls = falls;
    if (!b.grounded || b.speed < 1 || b.dashing || (this.intent.ride?.hover ?? 0) > 0) { this.stepT = 0.1; return; }
    if (falls !== undefined) { if (!fell) return; } else { if ((this.stepT -= dt * b.speed) > 0) return; this.stepT = 0.64 + b.speed * 0.172; }
    this.c.audio.sfx('step', b.x, b.y, b.z, b.anim === 'run' ? 0.4 : 0.22);
  }
  /** 耕作光标 */
  private cells(it: ItemDef | null) {
    const s = this.c.store, a = this.hud.act.value; if (this.build_.active || this.down_) return this.cell.hide();
    if (it?.use === 'fert') { const p = this.aimer.p; let b: CEnt | null = null, bd = 1.4; for (const e of s.ents.values()) if (e.v.k === 'plot') { const d = Math.hypot(e.x - p.x, e.z - p.z); if (d < bd) { bd = d; b = e; } } return b ? this.cell.show(b.x, b.y, b.z, !!b.v.def && +(b.v.data?.g ?? 0) < 1) : this.cell.hide(); }
    if (!a.plot || a.x === undefined) return this.cell.hide(); const e = a.id ? s.ents.get(a.id) : undefined; if (e) return this.cell.show(e.x, e.y, e.z, !a.stuck); const x = tillCell(a.x), z = tillCell(a.z!); this.cell.show(x, s.info!.terrain.height(x, z), z, !a.stuck);
  }
  private report(dt: number, b: Body) {
    const jump = b.jumped;
    this.sendT += dt; this.beat += dt; if (this.sendT < 0.05 && !jump) return; this.sendT = clamp(this.sendT - 0.05, 0, 0.05); const l = this.last, mv = Math.abs(l.x - b.x) + Math.abs(l.y - b.y) + Math.abs(l.z - b.z) > 0.004 || Math.abs(angDiff(l.rot, b.rot)) > 0.02 || l.a !== b.anim; if (!mv && this.beat < 1) return; if (this.down_ && !mv) return;
    this.beat = 0; l.x = b.x; l.y = b.y; l.z = b.z; l.rot = b.rot; l.a = b.anim; const cmd: Cmd = { c: 'move', warp: this.warp, x: r3(b.x), y: r3(b.y), z: r3(b.z), rot: r3(b.rot), a: b.anim, seq: ++this.seq };
    if (jump) cmd.jump = this.aim(); this.c.send(cmd);
  }
}
/** 没有契符时告诉玩家怎么得到（与徒手配方一致） */
const NO_CHARM = '没有契符了：打开「制作」，符纸 1、灵草 1 就能徒手画一张结契符';
const W: [number, number] = [0, 0], Z0: [number, number] = [0, 0], r3 = (v: number) => Math.round(v * 1000) / 1000;
export function createController(c: Ctx, el: HTMLCanvasElement): Controller { return new Ctl(c, el); }
