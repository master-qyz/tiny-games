// 演出：开场「吞舟吞走鬼头刀」、鲲跃化鹏之后换天、片尾。都用正式的海、船、鱼，不另做假景。
import * as THREE from 'three';
import { clamp, damp, lerp, smooth } from '../core/math';
import { SPECIES_MAP } from '../data/species';
import { createFish } from '../render/fish/index';
import { createBoat } from '../render/boat/index';
import { createHeadliner } from '../render/giants/headliner';
import type { AnglerPose, BoatPose, FishView, LineState, SurfaceFeature } from '../render/api';
import type { FrameInfo } from '../render/engine';
import type { Game } from './game';

const HV = new THREE.Vector3();
export type Beat = (t: number, dt: number, f: FrameInfo) => void;
export class Cine {
  private fn: Beat | null = null; private t = 0; private dur = 0; private done: (() => void) | null = null; private marks: { at: number; f: () => void }[] = [];
  constructor(private g: Game) {}
  get on() { return !!this.fn; }
  /** 跑一段：每帧调 fn，到点触发 marks */
  run(dur: number, fn: Beat, marks: [number, () => void][] = []): Promise<void> { this.t = 0; this.dur = dur; this.fn = fn; this.marks = marks.map(([at, f]) => ({ at, f })).sort((a, b) => a.at - b.at); return new Promise((r) => { this.done = r; }); }
  frame(f: FrameInfo, rdt: number) { if (!this.fn) return; this.t += rdt; while (this.marks.length && this.marks[0]!.at <= this.t) this.marks.shift()!.f(); this.fn(this.t, rdt, f); if (this.t >= this.dur) { this.fn = null; const d = this.done; this.done = null; d?.(); } }
  wait(sec: number) { return new Promise<void>((r) => setTimeout(r, sec * 1000)); }

  /** 开场后半：海面隆起，吞舟吃掉鬼头刀，拖着船狂奔，弦亮，弦断 */
  async opening(at: { x: number; z: number; yaw: number }, small: { sp: string; len: number }) {
    const g = this.g, st = g.st, S = st.engine.scene, cam = g.cam, whale = SPECIES_MAP.get('gulliver')!, big = createFish(whale, 32, { seed: 1, detail: 2 }), prey = createFish(SPECIES_MAP.get(small.sp) ?? whale, small.len, { seed: 2, detail: 1 }); S.add(big.object, prey.object); const kit = createHeadliner('gulliver', { engine: st.engine, ocean: st.ocean, fx: st.fx });
    const b = g.sail.s, x0 = b.x, z0 = b.z, dir = Math.atan2(-(at.x - x0), -(at.z - z0)), fx = -Math.sin(dir), fz = -Math.cos(dir), rx = Math.cos(dir), rz = -Math.sin(dir), bulge: SurfaceFeature = { kind: 'bulge', x: at.x, z: at.z, r: 18, h: 0 }; st.ocean.features.push(bulge);
    const L = st.line, a = st.angler, mouth = new THREE.Vector3(), P = new THREE.Vector3(), Q = new THREE.Vector3(), eye = new THREE.Vector3(), look = new THREE.Vector3(); let v = 0, bx = x0, bz = z0, yaw = dir, spray = 0, calm = 0, glow = 0; const flash = (k: number) => { if (!g.ui.settings.calm) st.sky.focus.flash = k * st.engine.final.askFlash(); };
    g.audio.scene('silence', 0.6); g.audio.play('water.bulge'); g.story.sub('opening_rise', { always: true }); eye.copy(st.engine.camera.position); look.set(at.x, 0.6, at.z); cam.grab();
    const RISE = 3.1, BITE = 3.75, DROP = 5.7, GO = 6.1, SNAP = 14.4;
    await this.run(16.2, (t, dt, f) => {
      const up = smooth(0, RISE, t); st.sky.focus.letterbox = damp(st.sky.focus.letterbox, 0.11, 2.5, dt); st.sky.focus.vignette = damp(st.sky.focus.vignette, 0.35, 2, dt); st.sky.focus.flash = damp(st.sky.focus.flash, 0, 5, dt); if (g.cam.shake) { if (t < RISE) cam.kick(dt * 0.35 * up); }
      // 吞舟：先是水下一片影子，直着上来，合口，侧身砸回去，然后潜在前方拖着船跑
      const air = clamp((t - RISE) / (DROP - RISE)); let px = at.x, pz = at.z, py = lerp(-34, -17, up), pitch = lerp(0.5, 1.25, up), byaw = dir + 1.05, roll = 0;
      if (t >= RISE) { py = -17 + 30 * Math.sin(Math.PI * Math.min(1, air * 0.98)) ** 0.85; pitch = lerp(1.25, -0.35, smooth(0.35, 1, air)); roll = 0.7 * smooth(0.4, 1, air); byaw = dir + 1.05 + 0.35 * air; /* 侧着身子横过画面，才看得出有多长 */ px += fx * (1 + 5 * air); pz += fz * (1 + 5 * air); const sw = 16 * air * air; px += rx * sw; pz += rz * sw; }
      if (t >= GO) { const k = smooth(GO, GO + 1.4, t), d = 36 + 3 * Math.sin(t * 0.9); px = lerp(px, bx + fx * d + rx * Math.sin(t * 1.2) * 4, k); pz = lerp(pz, bz + fz * d + rz * Math.sin(t * 1.2) * 4, k); py = lerp(-16, -4.6, k); pitch = 0; roll = Math.sin(t * 1.2) * 0.1; byaw = lerp(byaw, dir - Math.cos(t * 1.2) * 0.14, k); }
      if (t >= SNAP) { py -= (t - SNAP) * 5; pitch = -0.5 * smooth(0, 1, t - SNAP); }
      big.object.position.set(px, py + st.seaAt(px, pz) * 0.6, pz); big.object.rotation.set(pitch, byaw, roll, 'YXZ'); const gape = smooth(RISE - 1.2, RISE, t) * (1 - smooth(BITE - 0.12, BITE + 0.1, t)); big.update(f, { speed: t < GO ? 5 : 16, turn: Math.cos(t * 1.2) * 0.4, jaw: gape, roll, anim: gape > 0.1 ? 'open' : 'swim' }); big.setFx('shadow', 1 - smooth(RISE - 0.8, RISE + 0.2, t)); kit?.update(f, null, big);
      bulge.x = t < GO ? at.x : px; bulge.z = t < GO ? at.z : pz; bulge.h = t < RISE ? 2.1 * up * up : t < GO ? damp(bulge.h, 0, 3, dt) : damp(bulge.h, t < SNAP ? 0.9 : 0, 2, dt); bulge.r = t < GO ? 18 : 15;
      const hs = st.seaAt(at.x, at.z); prey.object.visible = t < BITE; prey.object.position.set(at.x, hs + 0.05, at.z); prey.object.rotation.set(0, dir + 1.2, 1.4, 'YXZ'); prey.update(f, { speed: 0.3, turn: 0, limp: 1 });
      // 船：从被拽的一瞬起步
      const want = t < BITE ? 0 : t < GO ? 2 : t < SNAP ? 15 : 5; v = damp(v, want, t < SNAP ? 1.6 : 0.6, dt); const sway = t > GO ? Math.sin(t * 1.2) * 0.12 : 0; yaw = dir + sway; bx -= Math.sin(yaw) * v * dt; bz -= Math.cos(yaw) * v * dt;
      st.float({ x: bx, z: bz, yaw, speed: v, roll: 0, steer: 0 }, dt, { throttle: 0, sail: 0, heel: sway * 0.6 }); st.pose.pitch -= 0.05 * clamp(v / 15); st.wakes(dt); a.mode = 'fight'; a.face = dir; a.lean = [0, t > GO ? 0.7 : 0.2]; a.bend = t < BITE ? 0.25 : t < SNAP ? 1 : 0; a.strain = t < BITE ? 0.3 : 0.95; a.reel = t > BITE && t < SNAP ? -0.6 : 0;
      big.mouth(mouth); L.on = t < SNAP; if (t < BITE) L.end.set(at.x, hs, at.z); else L.end.copy(mouth); L.tension = t < BITE ? 0.35 : 1.05; L.vib = t < BITE ? 0.05 : 0.5; glow = t > GO + 5.6 ? smooth(GO + 5.6, GO + 7.2, t) : 0; L.charge = glow * 1.4; L.color = glow > 0.02 ? '#ffd27a' : undefined; g.audio.line(t < SNAP, { note: t < BITE ? 0 : 7 + 5 * clamp((t - GO) / 8) + glow * 5, tension: L.tension, vib: L.vib, pan: 0, reel: a.reel! });
      if (t > GO && (spray -= dt) < 0) { spray = 0.09; st.fx.play('spray', st.boat.marks.bow, { v: 0.5 + v / 22, dir: P.set(-Math.sin(yaw), 0.5, -Math.cos(yaw)) }); if (Math.random() < 0.5 && t < SNAP) st.fx.play('foam', Q.set(px, st.seaAt(px, pz), pz), { v: 2 }); if (cam.shake) cam.kick(0.05); }
      // 镜头：先压低看隆起，再抬头看它有多大，然后跟在船尾贴水狂奔
      calm = damp(calm, t > GO ? 1 : 0, 1.4, dt); const y0 = st.pose.y, leap = smooth(RISE - 0.9, RISE + 0.3, t) * (1 - smooth(DROP + 0.2, GO + 1.2, t)), back = lerp(5.2, 9.5, calm) + leap * 3.4, side = lerp(1.9, 1.4, calm) + leap * 1.2; eye.lerp(P.set(bx - fx * back + rx * side, y0 + lerp(1.7, 2.7, calm) - leap * 0.7, bz - fz * back + rz * side), 1 - Math.exp(-6 * dt)); const ly = t < RISE ? 0.8 : t < GO ? Math.max(1, big.object.position.y * 0.72) : 1.1; look.lerp(P.set(lerp(at.x, bx + fx * 30, calm), ly, lerp(at.z, bz + fz * 30, calm)), 1 - Math.exp(-4.5 * dt)); cam.put(eye, look, lerp(50, 64, calm) + 12 * leap); cam.snap();
      b.x = bx; b.z = bz; b.yaw = yaw; b.speed = v;
    }, [
      [1.6, () => g.audio.play('giant.breath', { v: 0.6 })], [RISE - 0.1, () => { const o = Q.set(at.x, 0, at.z); st.fx.play('breach', o, { v: 20 }); st.ocean.disturb(at.x, at.z, 9, 1.6); st.ocean.foam(at.x, at.z, 11, 1); g.audio.play('splash.xl'); cam.kick(0.9); }], [BITE, () => { g.audio.play('chain.gape'); g.audio.play('giant.roar', { v: 0.8, delay: 0.1 }); flash(0.18); }],
      [DROP - 0.15, () => { const o = Q.set(at.x + fx * 6 + rx * 16, 0, at.z + fz * 6 + rz * 16); st.fx.play('splash', o, { v: 30 }); st.fx.play('foam', o, { v: 9 }); st.ocean.disturb(o.x, o.z, 12, 1.8); st.ocean.foam(o.x, o.z, 14, 1); g.audio.play('splash.xl', { rate: 0.8 }); cam.kick(1); }], [GO, () => { g.audio.play('line.over'); g.audio.scene('lord', 0.4); }],
      [GO + 5.8, () => { g.audio.play('xian.glow'); g.story.sub('opening_glow', { always: true }); }], [SNAP, () => { g.audio.scene('silence', 0.05); g.audio.play('line.snap'); st.fx.play('snap', st.tip, { v: 2 }); flash(0.5); cam.kick(0.8); g.story.sub('opening_snap', { always: true }); }],
    ]);
    await g.ui.fade(1, 0.9); g.audio.line(false); L.on = false; L.charge = 0; L.color = undefined; st.ocean.features.length = 0; kit?.dispose(); S.remove(big.object, prey.object); big.dispose(); prey.dispose(); this.clearFocus();
  }
  clearFocus() { Object.assign(this.g.st.sky.focus, { vignette: 0, desat: 0, chroma: 0, flash: 0, letterbox: 0 }); }

  /** 片尾：钓过的鱼从云里一条条游过，一句一屏 */
  async roll() {
    const g = this.g, st = g.st, lines = g.story.live(g.story.lines('ending_roll')), dex = Object.entries(g.progress.s.dex).filter(([, d]) => d.n > 0).map(([k]) => SPECIES_MAP.get(k)!).filter(Boolean).sort((a, b) => a.tier - b.tier), pick = dex.filter((_, i) => i % Math.max(1, Math.floor(dex.length / 26)) === 0), dur = Math.max(20, lines.length * 4 + 4) + 10, b = st.pose, fish: { v: FishView; t0: number; y: number; d: number; k: number; len: number }[] = [];
    g.audio.scene('ending', 2); const fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw), rx = Math.cos(b.yaw), rz = -Math.sin(b.yaw), eye = new THREE.Vector3(), look = new THREE.Vector3(); let made = 0; st.angler.mode = 'sit'; st.line.on = false;
    // 云边那条小船：灯先亮，船再近一点，有人抬了抬斗笠
    const HAT = 10, far = createBoat(st.engine, 'sunrunner'), fp: BoatPose = { x: 0, y: 0, z: 0, yaw: b.yaw + 0.5, pitch: 0, roll: 0, speed: 0.4, throttle: 0, steer: 0, sail: 0 }, fa: AnglerPose = { mode: 'sit' }, fl: LineState = { on: false, end: new THREE.Vector3(), tension: 0, vib: 0 }; far.sea = st.seaAt; far.lampLevel = 0; void g.ui.subtitle(g.story.live(g.story.lines('ending_hat')), 3.5).then(() => g.ui.subtitle(lines, 4));
    await this.run(dur, (t, dt, f) => {
      st.sky.focus.letterbox = damp(st.sky.focus.letterbox, 0.11, 1.5, dt); { const k = smooth(0.6, 3, t), d = 40 - Math.min(9, t * 0.5) + smooth(HAT, HAT + 14, t) * 60; fp.x = b.x + fx * d + rx * 9; fp.z = b.z + fz * d + rz * 9; fp.y = Math.max(st.seaAt(fp.x, fp.z), st.seaAt(fp.x - fx * 3, fp.z - fz * 3) - 0.1, st.seaAt(fp.x + rx * 3, fp.z + rz * 3) - 0.2) + 0.35; fp.roll = Math.sin(t * 0.7) * 0.03; far.lampLevel = k * (0.92 + 0.08 * Math.sin(t * 7)); fa.mode = t > 4.6 && t < 7.4 ? 'cheer' : 'sit'; fa.face = Math.atan2(-(b.x - fp.x), -(b.z - fp.z)); far.object.visible = t < HAT + 13; if (far.object.visible) far.update(f, fp, fa, fl); }
      if (made < pick.length && t > HAT + 1.5 + (made / pick.length) * (dur - HAT - 9)) { const sp = pick[made]!, len = Math.min(26, (sp.len[0] + sp.len[1]) / 2 * (sp.tier < 4 ? 3 : 1)), v = createFish(sp, len, { seed: made, detail: 1 }); st.engine.scene.add(v.object); fish.push({ v, t0: t, y: 3 + (made % 4) * 2.6 + len * 0.3, d: 20 + (made % 3) * 9 + len * 1.3, k: made % 2 ? 1 : -1, len }); made++; }
      for (const q of [...fish]) { const u = (t - q.t0) * (3.6 + q.len * 0.12), s = q.k * (u - 22 - q.len), w = Math.sin(t * 0.9 + q.t0) * 0.7; q.v.object.position.set(b.x + fx * q.d + rx * s, b.y + q.y + w, b.z + fz * q.d + rz * s); q.v.object.rotation.set(Math.cos(t * 0.9 + q.t0) * 0.12, b.yaw - (q.k * Math.PI) / 2, 0, 'YXZ'); q.v.update(f, { speed: 3, turn: 0 }); if (u > 52 + q.len * 2) { st.engine.scene.remove(q.v.object); q.v.dispose(); fish.splice(fish.indexOf(q), 1); } }
      st.float({ x: b.x, z: b.z, yaw: b.yaw, speed: 0, roll: 0, steer: 0 }, dt, { throttle: 0, sail: 0 }); const s = Math.sin(t * 0.03) * 3, near = 1 - smooth(HAT - 2, HAT + 5, t); eye.set(b.x - fx * (7 + t * 0.06) + rx * (2 + s), b.y + 2.6 + t * 0.03, b.z - fz * (7 + t * 0.06) + rz * (2 + s)); look.set(b.x + fx * 20, b.y + 5.5, b.z + fz * 20); look.lerp(HV.set(fp.x, fp.y + 1.6, fp.z), near * 0.75); g.cam.put(eye, look, 52 - 24 * near); if (t < 0.1) g.cam.grab();
    });
    far.dispose(); for (const q of fish) { st.engine.scene.remove(q.v.object); q.v.dispose(); } this.clearFocus();
  }
}
