// 小活二 踩点：穿着清洁工的围裙进零号金库，把第一幕的四处关口各拍一张，再回到车上。只走不搬。
//   站住不动就是在擦地：巡逻和摄像头当你是清洁工（vision 返回 0）。走动、举着相机都会被看见。带管家制服的一直不会被认出来（那是道具自己的事）。
//   被巡逻看见、被摄像头盯久了就响铃：跑回车上就行。拍到的都留着，差几张下回补；被按住的那次，要是正好四张齐了，最后一张留在里面。
// 布景用 FinaleAct 的 still：门都开着，桥搭着。拍到哪几处写进 run.tally.shots，存档由 game/story.js 收。
import * as THREE from 'three';
import { model } from '../../art/gpt/index.js';
import { FINALE } from '../../data/tune/story.js';
import { GATES, MINIS, SHOTS } from '../../data/finale.js';
import { L } from '../../i18n.js';
import { keyed } from '../../core/keys.js';
import { clamp, damp, dampAngle, h, smooth } from '../../core/util.js';
import { icon } from '../../ui/icons.js';
import { cachedMesh, cyl, soft, taper, torus } from '../../art/kit.js';
import { wear } from '../../art/kitHero.js';
import FinaleAct from './base.js';
import './scout.css';

const K = FINALE.mini2;
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), SHOT = [264, 198]; // 照片像素

/** 拖把：原点在握着的地方，拖把头朝下 */
export const mopGeo = () => model('scout_mop')?.nodes.body || cachedMesh('scout_mop', (k) => { k.add(cyl(0.028, 0.028, 1.12, 8), '#c98b4e', 'wood', { y: -0.05 }); k.add(cyl(0.07, 0.11, 0.09, 10), '#ef4a2a', 'rubber', { y: -0.58 }); for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; k.add(taper(0.075, 0.24, 0.07, 0.115, 0.09, 0.02), i & 1 ? '#fff3d8' : '#e6d3ae', 'fabric', { x: Math.sin(a) * 0.105, z: Math.cos(a) * 0.105, y: -0.71, rx: Math.cos(a) * -0.5, rz: Math.sin(a) * 0.5 }); } });
/** 围裙，挂 chest */
export const apronGeo = () => model('scout_apron')?.nodes.body || cachedMesh('scout_apron', (k) => { k.add(taper(0.3, 0.44, 0.05, 0.36, 0.06, 0.02), '#58b9b0', 'fabric', { y: -0.2, z: 0.02 }); k.add(soft(0.18, 0.11, 0.03, 0.012), '#fff3d8', 'fabric', { y: -0.27, z: 0.065 }); k.both((q, s) => q.add(taper(0.035, 0.2, 0.02, 0.035, 0.02, 0.006), '#3d958d', 'fabric', { x: 0.1 * s, y: 0.06, rz: -0.12 * s })); });
/** 小相机，举在脸前 */
export const cameraGeo = () => model('scout_camera')?.nodes.body || cachedMesh('scout_camera', (k) => { k.add(soft(0.26, 0.17, 0.1, 0.025), '#2f2a33', 'rubber'); k.add(soft(0.1, 0.05, 0.08, 0.012), '#ef4a2a', 'rubber', { y: 0.1 }); k.add(cyl(0.062, 0.062, 0.09, 16), '#4a434f', 'metal', { z: 0.08, rx: Math.PI / 2 }); k.add(torus(0.055, 0.012, 6, 16), '#ffc23a', 'gold', { z: 0.125 }); k.add(cyl(0.045, 0.045, 0.012, 16), '#9fd8e6', 'satin', { z: 0.122, rx: Math.PI / 2 }); });

/** 每处站在哪儿拍（cfg.at）、拍什么（格坐标、多高） */
const LOOK = { plate: (c) => [...c.plate, 0.5], keys: (c) => [...c.lock, 1.5], queue: (c) => [6.5, 16.6, 0.8], nap: (c) => [7.8, 21.9, 0.7] };

export default class Scout extends FinaleAct {
  static still = true;
  constructor(S) {
    super(S); const old = S.state.d.story.finale.shots; this.kept = SHOTS.filter((id) => old.includes(id)); this.fresh = []; this.hold = 0; this.stopT = 0; this.mop = 0; this.camT = 0; this.aimT = 0; this.nagAt = -9; this.hi = new Map(); this.n = { mops: 0, hello: 0 };
    S.run.time = S.time = K.quiet; Object.assign(S.guards.plan, { first: K.guards, every: K.every, add: 1, max: K.max, speed: K.speed }); S.run.tally = { ...S.run.tally, shots: this.fresh }; S.run.miniOk = this.done;
  }
  has(id) { return this.kept.includes(id) || this.fresh.includes(id); }
  get left() { return SHOTS.filter((id) => !this.has(id)); }
  get done() { return !this.left.length; }
  /** 正在擦地：没人理你 */
  get mopping() { return this.stopT >= K.still && !this.S.alarm && this.S.phase === 'play'; }

  // ---------------------------------------------------------------- 搭景
  build() {
    super.build(); const S = this.S, G = S.grid; this.spots = SHOTS.map((id) => {
      const c = this.map.gates.find((g) => g.id === id), [lx, lz, ly] = LOOK[id](c), s = { id, x: G.X(c.at[0]), z: G.Z(c.at[1]), look: { x: G.X(lx), y: ly, z: G.Z(lz) }, u: 0 };
      s.ring = new THREE.Mesh((this.rg ||= new THREE.RingGeometry(0.72, 0.92, 36)), (this.rm ||= new THREE.MeshBasicMaterial({ color: '#ffc23d', transparent: true, opacity: 0.85, depthWrite: false }))); s.ring.rotation.x = -Math.PI / 2; s.ring.position.set(s.x, 0.06, s.z); s.ring.visible = !this.has(id); s.ring.userData.solo = true; S.scene.add(s.ring); S.warm.push(s.ring);
      s.t = S.interact.add({ x: s.x, z: s.z, y: 1.9, r: 1.7, pri: 2, kind: 'zphoto', ic: 'z_photo', mode: 'hold', ready: (t) => { if (this.has(id)) return 0; t.verb = L(`拍“${GATES[id].name[0]}”`, `Photograph ${GATES[id].name[1].replace(/^The /, 'the ')}`); t.touch = L('拍照', 'Photo'); t.sub = ''; t.val = 0; t.prog = s.u; return 1; }, hold: (t, dt) => this._aim(s, t, dt), up: (t) => { t.prog = s.u = 0; } }); return s;
    });
    this.stick = mopGeo(); this.lens = cameraGeo(); this.lens.visible = false; S.scene.add(this.stick, this.lens); S.warm.push(this.lens); if (!S.run.kit.has?.uniform) wear(S.player.ch, 'chest', apronGeo(), { y: 0.2, z: 0.185, rx: -0.08 });
    this.eye = new THREE.PerspectiveCamera(52, SHOT[0] / SHOT[1], 0.1, 90);
  }
  hud(root) {
    const S = this.S, e = S.hud.e; for (const k of ['right', 'stat', 'road']) if (e[k]) e[k].style.display = 'none'; S.clockTalk = false; // 今晚不搬货；没人报警，钟走的是“离换班还有多久”，对讲机不说话
    this.chip = S.hud.chip({ icon: 'z_photo', at: 'tl' }); this._count(); this.badge = h('div.sc-mop', { hidden: true }, icon('z_mop'), h('b', L('擦地中，没人理你', 'Mopping. Nobody looks'))); this.pic = h('div.sc-pic', { hidden: true }); root.append(this.badge, this.pic);
  }
  _count() { const n = SHOTS.length - this.left.length; this.chip.set(`${n}/${SHOTS.length}`); }
  start() {
    const S = this.S, A = this; let own = null; Object.defineProperty(S.tut, 'goal', { configurable: true, get: () => own || A.goal(), set: (v) => { own = v; } }); for (const o of this.all) o.start?.();
    S.ui.toast(L(...MINIS.mini2.say), 'info', 3600); this.card();
  }
  card() {
    const S = this.S, id = this.left[0], N = SHOTS.length, n = N - this.left.length; if (S.phase !== 'play') return S.hud.tut(null);
    if (S.alarm) return S.hud.tut({ n, total: N, title: L('快回车上！', 'Back to the van!'), text: L('拍到的照片都留着，差的下回再来补', 'You keep every photo. Come back for the rest') });
    if (!id) return S.hud.tut({ n: N, total: N, title: L('四张都齐了', 'All four, done'), text: keyed(L('回到车上，按住 {action} 收工', 'Walk back to the van and hold {action} to finish')) });
    S.hud.tut({ n: n + 1, total: N, title: L(...GATES[id].name), text: n || this.taught ? keyed(L('站进金圈，按住 {action} 拍一张', 'Stand in the gold ring and hold {action} for a photo')) : keyed(L('站进金圈，按住 {action} 拍照。有人来就站着别动，装作擦地', 'Stand in the gold ring and hold {action}. If a guard comes, stop moving and you mop')) });
  }
  goal() {
    const S = this.S; if (S.phase !== 'play' || !this.spots) return null; const id = S.alarm ? null : this.left[0], s = id && this.spots.find((o) => o.id === id); if (s) return { x: s.x, z: s.z, y: 2, ic: 'z_photo' }; const d = S.grid.van.door; return { x: d.x, z: d.z, y: 2.4, ic: 'tab_van' };
  }

  // ---------------------------------------------------------------- 拍照
  _aim(s, t, dt) {
    const S = this.S, P = S.player; this.aimT = 0.12; P.slow = 0.1; P.yaw = dampAngle(P.yaw, Math.atan2(s.look.x - P.pos.x, s.look.z - P.pos.z), 14, dt); s.u = Math.min(1, s.u + dt / K.snap); t.prog = s.u; if (s.u >= 1) this._snap(s);
  }
  _snap(s) {
    const S = this.S, id = s.id, g = GATES[id]; if (this.has(id)) return; this.fresh.push(id); s.ring.visible = false; s.u = 0; S.interact.remove(s.t); S.run.miniOk = this.done; const pic = this._photo(s); S.audio.play('shutter'); S.hud.white(); S.hitStop(0.06); S.fx.emit('star', _v.set(s.look.x, s.look.y + 0.4, s.look.z), 10, { speed: 2.4, up: 2.4 });
    this._count(); this.chip.kick('star'); this._show(pic, g); S.audio.play('stepdone', { delay: 0.35 }); this.card(); if (this.done && !S.alarm) S.floatP(L('四张齐了，收工！', 'All four. Time to go!'), 'gold', 1.4);
  }
  /** 从主角眼睛那儿往关口看，真拍一张。不渲染的时候（机器人快进）没有照片，只有图标 */
  _photo(s) {
    const S = this.S; if (S.engine.scene !== S.scene) return null; const P = S.player.pos, c = this.eye, back = _w.set(P.x - s.look.x, 0, P.z - s.look.z).normalize(); c.position.set(P.x + back.x * 1.2, 3.1, P.z + back.z * 1.2); c.lookAt(s.look.x, s.look.y, s.look.z);
    const ch = S.player.ch.root, v = ch.visible, m = this.stick.visible, l = this.lens.visible, r = this.rm.visible; ch.visible = this.stick.visible = this.lens.visible = this.rm.visible = false; let out = null; try { out = S.engine.shot(S.scene, c, ...SHOT); } finally { ch.visible = v; this.stick.visible = m; this.lens.visible = l; this.rm.visible = r; } return out;
  }
  /** 照片弹出来，写上关口叫什么、最快怎么过，再收进左上角那枚小章 */
  _show(pic, g) { const el = this.pic; el.replaceChildren(pic || h('i.sc-no', icon('gate_' + g.id)), h('b', L(...g.name)), h('small', L(...g.tip.kit))); el.hidden = false; this.picT = 2.4; }

  // ---------------------------------------------------------------- 擦地、被看见
  vision(r, who) { return this.mopping && who?.kind !== 'dog' ? 0 : undefined; }
  guard(g, what) { if (what === 'seen' && !this.S.alarm) this.S.ring('spotted'); }
  alarm(cause) {
    const S = this.S, clock = cause === 'clock'; S.cancelBusy(); S.ui.banner(clock ? L('换班了！', 'Shift change!') : L('露馅了！', 'Cover blown!'), L('跑回车上，拍到的照片都留着', 'Run for the van. You keep every photo.'), 'bad', 2400); this.card();
  }
  /** 上车那一格：不提货，说清楚还差几张 */
  prompt(t) { super.prompt(t); if (t.kind !== 'leave') return; const n = this.left.length; t.verb = n ? L('先开车走', 'Drive off for now') : L('收工，开车走', 'All done. Drive'); t.sub = n ? L(`还差 ${n} 张，下回再补`, `${n} photo${n === 1 ? '' : 's'} left for next time`) : L('四张都拍到了', 'You got all four'); }
  update(dt, raw) {
    super.update(dt, raw); const S = this.S, P = S.player, p = P.pos, on = S.phase === 'play'; if (!this.spots) return;
    P.glide = null; // 今晚穿雨靴：滑轮鞋照样快，但松手就站住。不然溜着的那几米不算擦地，明明松了手还是露馅
    const k = 0.5 + 0.5 * Math.sin(S.t * 5); this.rm.opacity = 0.55 + k * 0.4; for (const s of this.spots) if (s.ring.visible) s.ring.scale.setScalar(0.94 + k * 0.1);
    this.aimT = Math.max(0, this.aimT - dt); const move = P.speed > 0.35 || this.aimT > 0 || !!P.grab || !!P.held; const was = this.mopping; this.stopT = on && !move ? this.stopT + dt : 0; const now = this.mopping; if (now && !was) this.n.mops++;
    this.mop = damp(this.mop, now ? 1 : 0, 12, dt); this._tools(dt); const near = this._near(); this._badge(now && near < K.near);
    if (!S.alarm && on) { this.camT = S.haz.seen ? this.camT + dt : Math.max(0, this.camT - dt * 0.6); if (this.camT > K.cam) S.ring('camera'); else if (!now && near < K.near * 0.72 && S.t - this.nagAt > 9 && !this.taught) { this.nagAt = S.t; S.floatP(L('有人！站着别动，装作擦地', 'Guard! Stop and mop'), 'bad', 1.25); } }
    if (now) for (const g of S.guards.list) if (g.state === 'patrol' && Math.hypot(g.x - p.x, g.z - p.z) < K.hello && S.t - (this.hi.get(g) ?? -99) > 9) { this.hi.set(g, S.t); this.n.hello++; this.taught = true; g.wait = Math.max(g.wait || 0, 0.8); g.yaw = Math.atan2(p.x - g.x, p.z - g.z); S.audio.play('ahem'); S.ui.floatAt(_v.set(g.x, 2.3, g.z), S.camera, this.n.hello % 2 ? L('辛苦了，师傅', 'Nice work, buddy.') : L('这块再擦擦', 'You missed a spot.'), 'info', 1); }
    this._clock(on); if (this.picT > 0 && (this.picT -= raw ?? dt) <= 0) { this.pic.hidden = true; this.chip.kick('star'); }
  }
  /** 钟上那行字换成“离换班”。底下那层只在字变了的时候写一次，所以这里也只在它变回来的时候盖一次 */
  _clock(on) {
    const S = this.S, H = S.hud, c = H.c.cl; if (c !== this.cl) { this.cl = c; if (c === L('安保到达', 'Guards in')) H.e.cl.textContent = L('离换班', 'Shift change'); }
    if (on && !S.alarm && !this.late && S.time < 25) { this.late = true; S.audio.play('tick'); S.ui.toast(L('快换班了，先回车上', 'Shift change soon. Head for the van'), 'bad', 3000); }
  }
  /** 最近一个巡逻离多远；隔着墙的不算 */
  _near() { const { S } = this, p = S.player.pos; let d = 99; for (const g of S.guards.list) if (g.state === 'patrol') { const q = Math.hypot(g.x - p.x, g.z - p.z); if (q < d && q < K.near && S.grid.los(g.x, g.z, p.x, p.z, 0.02, { h: 1.2 })) d = q; } return d; }
  _badge(on) { if (this._bon !== on) { this._bon = on; this.badge.hidden = !on; if (on) this.S.hud.kick(this.badge, 'drop'); } if (on) { const S = this.S, q = S.engine.project(_v.copy(S.player.pos).setY(2.5), S.camera, _w); this.badge.style.transform = `translate(${q.x.toFixed(0)}px,${q.y.toFixed(0)}px) translate(-50%,-100%)`; } }
  /** 拖把：走路扛着，站住就在脚前来回拖；拍照换成相机 */
  _tools(dt) {
    const S = this.S, P = S.player, t = S.t, u = smooth(clamp(this.mop, 0, 1)), aim = this.aimT > 0, hide = P.hidden || !!P.grab || S.alarm, m = this.stick, sx = Math.sin(P.yaw), cz = Math.cos(P.yaw), sw = Math.sin(t * 5.2) * u; m.visible = !aim && !hide; this.lens.visible = aim && !hide;
    P.hands(_v); if (aim) { P.act('aim', 0.1); this.lens.position.set(_v.x + sx * 0.12, _v.y + 0.42, _v.z + cz * 0.12); this.lens.rotation.set(0, P.yaw, 0); return; }
    if (!m.visible) return; const f = 0.16 - 0.04 * u; m.position.set(_v.x + sx * f + cz * sw * 0.12, 0.79 * u + (_v.y + 0.42) * (1 - u), _v.z + cz * f - sx * sw * 0.12); m.rotation.set(-0.28 * u + 2.5 * (1 - u), P.yaw + sw * 0.35, sw * 0.42, 'YXZ');
    if (u > 0.6) { P.act('grab', 0.1); const n = Math.floor((t * 5.2) / Math.PI); if (n !== this.stroke) { this.stroke = n; S.audio.play('zpaddle', { vol: 0.35, rate: 1.25 + (n & 1) * 0.1 }); S.fx.emit('dust', _v.set(P.pos.x + sx * 0.75, 0.08, P.pos.z + cz * 0.75), 2, { speed: 0.5, up: 0.3, size: 0.12 }); } }
  }
  leave(ok) {
    super.leave(ok); const run = this.S.run; if (!ok && this.done && this.fresh.length) this.fresh.pop(); // 四张齐了却没出来：最后一张留在里面，不然下回没东西可拍
    run.miniOk = ok && this.done; run.tally = { ...run.tally, shots: this.fresh.slice(), todo: this.left.length }; this.badge.hidden = this.pic.hidden = true;
  }
}
