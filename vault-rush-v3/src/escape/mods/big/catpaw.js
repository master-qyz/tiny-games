// 第三幕：金猫躺在平板拖车上，一路拖回老街。它右爪伸在车外，一下一下往路面拍，谁的车在爪子底下谁就飞走。
//   路面上那块带爪印的暖色椭圆就是会被拍到的地方。区里没车，三秒来钟拍一下；有车，提前抬爪；你摇铃铛叫来的，到了就拍。
//   动作键 = 摇铃铛，把最近一辆警车从右边叫过来；道具键 = 陈伯的礼花（这一幕失手几次就备几发，三单小活做完再多一发），前后的警车全打滑。
// 不看玩家买了多少级：车况按 K.hp 起算，加固过的仍然占便宜。每失手一次，警车少一点。
import * as THREE from 'three';
import { L, plural } from '../../../i18n.js';
import { FINALE } from '../../../data/tune.js';
import { keyed } from '../../../core/keys.js';
import { clamp, damp, h, lerp, smooth } from '../../../core/util.js';
import { model } from '../../../art/gpt/index.js';
import { goldCat } from '../../../art/goldcat.js';
import { flatbed } from '../../../art/zeroSet.js';
import { textTex } from '../../../art/materials.js';
import { build, glowTexture } from '../../setpieces.js';
import { cyl, taper } from '../../../art/kit.js';
import { REFLECT_LAYER } from '../../reflect.js';
import { Trailer } from '../../tow.js';
import './catpaw.css';

/** 平板拖车多大、多跟手。len 厢长 hw 半宽 gap 拖杆 lag 转弯慢半拍 whip 甩多猛能扫飞旁边的警车 */
export const BED = { len: 5.2, hw: 1.15, gap: 0.7, lag: 0.35, whip: 4.2 };
const K = FINALE.act3;
const CAT = 0.74, SAY = { bell: 7, wide: 16, pop: 25 }; // 猫缩到几成（躺着不挡路）；几句教学各在开出去第几秒说
const _p = new THREE.Vector3(), _d = new THREE.Vector3(), _u = new THREE.Vector3(), _q = new THREE.Quaternion(), _t = new THREE.Quaternion();

/** 挂上一辆平板拖车：mod 是 { bed, tow }，cargo(root) 往上放东西 */
export function hitchBed(E, hurt, cargo = null) {
  const bed = flatbed(); bed.tail(0); bed.root.traverse((m) => { if (m.isMesh && /^(ramp|winch|zero:board)/.test(m.name || m.parent.name)) m.castShadow = false; }); cargo?.(bed); // 几样小件的影子落在板子自己的影子里，省几次绘制
  const tow = new Trailer(E, { ...BED, hurt, h: 1.3, make: () => ({ root: bed.root, wheels: [bed.front, bed.rear] }) }); return { bed, tow };
}

/** 路面上的落点：一圈暖光，中间一只爪印 */
function zoneMark(ds, dx) {
  const tex = textTex(256, 384, (c, w, H) => {
    c.clearRect(0, 0, w, H); const g = c.createRadialGradient(0, 0, 20, 0, 0, 124); g.addColorStop(0, 'rgba(255,190,90,.62)'); g.addColorStop(0.72, 'rgba(255,150,50,.5)'); g.addColorStop(0.9, 'rgba(255,214,120,1)'); g.addColorStop(1, 'rgba(255,200,110,0)');
    c.save(); c.translate(w / 2, H / 2); c.scale(1, H / w); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 126, 0, 7); c.fill(); c.restore();
    c.fillStyle = 'rgba(255,246,214,.95)'; const e = (x, y, a, b, r = 0) => { c.beginPath(); c.ellipse(w / 2 + x, H / 2 + y, a, b, r, 0, 7); c.fill(); }; e(0, 34, 46, 40); e(-58, -14, 18, 25, -0.35); e(-22, -52, 19, 27, -0.1); e(22, -52, 19, 27, 0.1); e(58, -14, 18, 25, 0.35);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(dx * 2 + 0.7, ds * 2 + 0.7).rotateX(-Math.PI / 2).rotateY(Math.PI), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.3, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  m.castShadow = m.receiveShadow = false; m.renderOrder = 2; m.layers.disable(REFLECT_LAYER); m.name = 'pawzone'; return m;
}
/** 陈伯的礼花筒里那一发，尖头朝 +Y */
const popper = () => model('home_popper', { cast: false })?.nodes.body || build((k) => { k.add(cyl(0.16, 0.16, 0.7, 10, 0.02), '#df4628', 'gloss', { y: 0.35 }); k.add(cyl(0.165, 0.165, 0.12, 10, 0), '#ffc23a', 'satin', { y: 0.55 }); k.add(cyl(0.02, 0.21, 0.32, 10, 0), '#ffc23a', 'gloss', { y: 0.85 }); for (const s of [-1, 1]) k.add(taper(0.05, 0.2, 0.03, 0.26, 0.03, 0), '#1f7a74', 'satin', { x: s * 0.2, y: 0.1 }); }, { cast: false });

/** 左上角的金猫小脸：眯着（平时）、睁开（抬爪、拍中） */
const FACE = `<svg viewBox="0 0 60 60" aria-hidden="true"><path d="M8 7l14 9h16l14-9v24c0 14-9 23-22 23S8 45 8 31z" fill="#f2ab2e" stroke="#7a3208" stroke-width="3" stroke-linejoin="round"/><path d="M12 13l8 6-7 7zM48 13l-8 6 7 7z" fill="#e8603c"/><g fill="none" stroke="#4a1f0a" stroke-width="3.400" stroke-linecap="round"><path class="zz" d="M15 32c2.500 3.500 7 3.500 9 0M36 32c2.500 3.500 7 3.500 9 0"/><path d="M25 42c1.500 2.500 4 2.500 5 0 1 2.500 3.500 2.500 5 0"/><path d="M4 36l8 1.500M4 44l8-1.500M56 36l-8 1.500M56 44l-8-1.500" stroke-width="2.200"/></g><g class="op"><ellipse cx="19.500" cy="31" rx="5.600" ry="6.400" fill="#fff6dc" stroke="#4a1f0a" stroke-width="2"/><ellipse cx="40.500" cy="31" rx="5.600" ry="6.400" fill="#fff6dc" stroke="#4a1f0a" stroke-width="2"/><circle cx="21" cy="32" r="2.800" fill="#2b1208"/><circle cx="42" cy="32" r="2.800" fill="#2b1208"/></g><path d="M27 37h6l-3 3.500z" fill="#c8331c"/></svg>`;

export default class CatPaw {
  static order = 240;
  constructor(E) {
    const f = E.state.d.story.finale, n = f.fails[2] || 0; this.E = E; E.heat = Math.max(K.heatMin, K.heat - n * K.heatDown); E.harsh = Math.max(0.6, K.harsh - n * K.ease); E.mult.set('speed', 'cat', K.top); E.mult.set('turn', 'cat', K.turn);
    this.pops = Math.min(K.rocket.max, n + (f.minis.length >= 3 ? 1 : 0)); this.phase = 'rest'; this.t = 0; this.n = 0; this.combo = 0; this.cd = 0; this.lone = 0; this.open = 0; this.call = null; this.callT = 0; this.popCd = 0; this.shot = null; this.calls = 0;
    this.Z = { s: 0, x: 0 }; this.now = new THREE.Vector3(); this.want = new THREE.Vector3(); this.fly = Array.from({ length: 6 }, () => ({ p: null, t: 0 })); this.ring = -1; this.k = 0; this.str = 1; this.jig = 0;
  }
  build() {
    const E = this.E, cat = (this.cat = goldCat()), lie = (this.lie = new THREE.Group()); lie.name = 'lyingcat';
    // 躺着：头朝车尾，脸朝天。坐垫的圆边搁在板上，所以身子要垫高一点、头那头低一点
    lie.rotation.x = -Math.PI / 2 - 0.13; lie.scale.setScalar(CAT); lie.add(cat.root); lie.position.set(0, 1.62, 1.05); lie.updateMatrix(); this.inv = lie.matrix.clone().invert(); cat.blink(true); cat.light('gold', 0.35);
    const B = cat.bones; B.wrist.parent.updateMatrixWorld(true); this.tip = B.wrist.position.clone().multiplyScalar(1.5); this.arm = cat.arm; this.sho = this.arm.position.clone(); cat.mesh.updateMatrixWorld(true); // tip：肩膀到爪尖
    Object.assign(this, hitchBed(E, K.hurt, (b) => b.root.add(lie))); this.now.set(-1.9, 1.5, -1); this._reach(0);
    this.mark = zoneMark(K.paw.ds, K.paw.dx); E.scene.add(this.mark); this.rocket = popper(); this.rocket.visible = false; E.scene.add(this.rocket);
    this.glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glowTexture(), color: '#ffd27a', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); this.glow.visible = false; this.glow.layers.disable(REFLECT_LAYER); E.scene.add(this.glow); // 拍中的那一下闪光，飞远了的那颗星
  }
  hud(root) {
    this.face = h('div.eh-cat', { role: 'img' }); this.face.innerHTML = FACE; this.num = h('b.num', '0'); this.face.append(h('small', L('拍飞', 'Swatted')), this.num); const at = root?.querySelector?.('.eh-loot'); at ? at.before(this.face) : root?.append?.(this.face); this.E.hud.distL.textContent = L('离老街 ', 'Old Street '); // 今晚不回车库，直接开回街上
  }
  start() {
    const E = this.E; E.audio.play('hitch', { vol: 0.8 }); E.say.note(L('金猫躺好了，送它回家', "The cat's strapped in. Take it home"), 2.8);
    E.tipQ.length = 0; E.teach = false; // 平时那三条教的是撒钱，这一段没有钱可撒
    this.tell = { bell: keyed(L('按 {action} 摇铃铛，把警车叫到猫爪底下', '{action} rings the bell and calls a cop car under the paw')), pop: keyed(L('按 {tool}，陈伯放礼花，旁边的警车全打滑', "{tool} calls Uncle Chen's firework. Cops nearby spin out")) };
    E.tipQ.push([SAY.bell, this.tell.bell, 5], [SAY.wide, [L('拖板转弯会往外甩，早点收方向', 'The flatbed swings wide in turns. Straighten out early')], 4]);
    if (this.pops) E.tipQ.push([SAY.pop, this.tell.pop, 4.4]); E.tipQ.sort((a, b) => a[0] - b[0]);
  }

  /** 已经会用了：没说的那句不说了，正挂着的收掉 */
  _knows(k) { const E = this.E, n = this.tell?.[k]; if (!n) return; this.tell[k] = null; E.tipQ = E.tipQ.filter((q) => q[1] !== n); if (E.tipNow === n) E.tipEnd = Math.min(E.tipEnd, E.t + 0.5); }

  // ---------- 按键 ----------
  buttons() { return { action: [L('铃铛', 'Bell'), 'z_bell'], tool: this.pops > 0 ? [L(`礼花\n×${this.pops}`, `Firework\n×${this.pops}`), 'z_rocket'] : this.E.api.roadkit?.buttons().tool ?? null }; }
  /** 摇铃铛：最近的一辆从右边过来，停在爪子旁边 */
  act() {
    const E = this.E; if (this.cd > 0) return true; const p = this._pick(); this.cat.kick(1.6); E.audio.play('catbell', { vol: 1 });
    if (!p) { this.cd = 1.2; E.floatVan(L('附近没有警车', 'No cops nearby'), 'info', 0.95, { key: 'bell', n: 0, fmt: (_, s) => s }); return true; }
    this.cd = K.bell.cd; this._summon(p); this._knows('bell'); E.floatVan(this.tight ? L('太靠右了，给它让条道', "You're hugging the right. Make room") : L('叮，过来！', 'Ding! Over here!'), 'gold', 1.05, { key: 'bell', n: 0, fmt: (_, s) => s }); return true;
  }
  /** 右边那条缝挤不进一辆车 */
  get tight() { return this.Z.x - K.paw.dx + 1 > this.E.track.half(this.Z.s) + 0.4; }
  _pick() { let b = null, bd = K.bell.range; for (const p of this.E.police.list) { if (p.mode === 'wreck' || p.mode === 'parked' || p.slip > 0 || p === this.call) continue; const d = Math.abs(p.s - this.Z.s) + Math.abs(p.x - this.Z.x) * 0.4; if (d < bd) { bd = d; b = p; } } return b; }
  _summon(p) { this.call = p; this.callT = 0; this.calls++; this.E.police._set(p, 'flank'); p.side = 1; }
  /** 陈伯从路边屋顶轰一发 */
  tool(key='tool') {
    if (key!=='tool') return false;
    const E = this.E, v = E.van; if (this.pops <= 0) return !E.api.roadkit; if (this.popCd > 0) return true; this.pops--; this.popCd = 1.4; E.relabel(); this._knows('pop'); const sd = v.x > 0 ? 1 : -1;
    this.shot = { t: 0, s: v.s + 16, x: sd * (E.track.half(v.s) + 7) }; E.audio.play('whistle1', { vol: 0.7, rate: 0.8 }); E.floatVan(L('陈伯：看我的！', 'Uncle Chen: Watch this!'), 'gold', 1.15); return true;
  }
  _boom() {
    const E = this.E, v = E.van; let n = 0; E.audio.play('zpopper'); E.engine.shake(0.45); for (const [k, dx, c] of [['confetti', -3, 34], ['star', 0, 26], ['confetti', 3, 34], ['spark', 0, 22]]) E.fx.emit(k, v.s + 4, v.x + dx, 6.4, c, { drag: 0.9, speed: 9, up: 4, life: 1.6 });
    for (const p of E.police.list) if (p.mode !== 'wreck' && p.mode !== 'parked' && Math.abs(p.s - v.s) < K.rocket.r) { p.slip = Math.max(p.slip, K.rocket.slip); p.cash = false; p.hold = 0; E.police._set(p, 'tail'); n++; } if (this.call) this.call = null;
    if (n) { E.audio.play('policespin', { vol: 0.6 }); E.floatVan(L(`${n} 辆警车打滑`, `${plural(n, 'cop car')} spun out`), 'good', 1.15); } E.police.bust = 0;
  }

  // ---------- 叫来的那一辆归这里开 ----------
  police(p) {
    if (p !== this.call) return false; const E = this.E, Z = this.Z, T = this.tow; if (E.over || p.slip > 0 || this.callT > K.wait || E.fin.leash(p) !== null) { this._let(); return false; }
    if (p.mode !== 'flank') E.police._set(p, 'flank'); p.duty = null; p.side = 1; p.stop = null; p.t = 0; p.flash = 0.1; const clear = p.x - p.hw > T.x + T.hw + 0.1 || p.s > Z.s - 1; // 先从车尾横出去，再贴上来
    const lim = E.track.half(p.s) + E.margin(p.s, 1) - p.hw - 0.1; p.tx = Math.min(Z.x + 0.15, lim); p.ts = clear ? Z.s + 0.3 : T.s - T.hl - p.hl - 0.9; return true;
  }
  _let() { const p = this.call; this.call = null; if (p && !p.gone && p.mode === 'flank') this.E.police._set(p, 'tail'); }

  // ---------- 每帧 ----------
  hurt(dmg, H) { this.jig = Math.max(this.jig, H.what === 'scrape' ? 0.2 : 0.8); return dmg * Math.min(1, this.E.van.maxHp / K.hp); }
  land(air) { this.jig = Math.max(this.jig, clamp(air, 0.3, 1)); }
  _in(p, k = 1) { return p.mode !== 'wreck' && p.mode !== 'parked' && Math.abs(p.s - this.Z.s) < K.paw.ds * k && Math.abs(p.x - this.Z.x) < K.paw.dx * k && p.y < 1; }
  update(dt) {
    const E = this.E, T = this.tow, cat = this.cat, Z = this.Z; this.k += dt; T.update(dt); const c = Math.cos(T.va), n = Math.sin(T.va), [oz, ox] = K.at; Z.s = T.s + oz * c - ox * n; Z.x = T.x + oz * n + ox * c;
    this.cd = Math.max(0, this.cd - dt); this.popCd = Math.max(0, this.popCd - dt); if (this.call) { this.callT += dt; if (this.call.gone || this.call.mode === 'wreck') this.call = null; }
    const live = !E.over && !(E.fin.on && E.fin.leash() !== null); let near = false, any = false; if (live) for (const p of E.police.list) { if (p.mode === 'wreck' || p.mode === 'parked') continue; any ||= Math.abs(p.s - Z.s) < K.bell.range; near ||= this._in(p, p === this.call ? 1 : 0.95); }
    this.lone = live && any ? this.lone + dt : 0; if (this.lone > K.auto && !this.call && this.phase === 'rest' && !this.tight) { const p = this._pick(); if (p) { this.lone = 0; this._summon(p); cat.kick(1); E.audio.play('catbell', { vol: 0.6 }); } } // 半天没拍到：它自己晃晃铃铛招一辆来
    const pk = E.engine.portrait - 1; if (pk > 0 && live && E.cam.mode === 'chase') E.cam.x += pk * 1.6 * Math.min(1, dt * 7); // 竖屏窄，镜头往右挪一点，不然拍下去那块地方在画面外头
    this._paw(dt, near, live); this._reach(dt); this._mood(dt); this._flying(dt); this._shot(dt); this._ui();
    const m = this.mark, up = this.phase === 'tell' ? 0.72 + Math.sin(this.t * 26) * 0.28 : this.phase === 'slap' || this.phase === 'stay' ? 1 : this.call ? 0.5 : 0.26; m.visible = live; if (live) { m.material.opacity = damp(m.material.opacity, up, 18, dt); E.track.place(m, Z.s, Z.x, E.ground(Z.s, Z.x) + 0.05, T.va); }
  }
  /** 一轮：歇着 → 抬爪（看得见、听得见，有得躲也有得等）→ 拍 → 停一停 → 收回去 */
  _paw(dt, near, live) {
    const E = this.E, P = K.paw, rest = P.every - P.tell - K.slap - K.stay - K.back; this.t += dt; const go = (f) => { this.phase = f; this.t = 0; };
    if (this.phase === 'rest') { const mine = this.call && this._in(this.call); if (live && (this.t > rest || near && this.t > P.early || mine && this.t > 0.15)) { go('tell'); this.combo = 0; this.done = false; E.audio.play('pawtell', { vol: near ? 1 : 0.35 }); this.cat.light('paw', 1.6); this._eyes(true); } }
    else if (this.phase === 'tell') { if (this.t > P.tell) go('slap'); }
    else if (this.phase === 'slap') { if (this.t > K.slap * 0.55) this._hit(live); if (this.t > K.slap) go('stay'); }
    else if (this.phase === 'stay') { this._hit(live); if (this.t > K.stay) { go('back'); this.cat.light('paw', 0.25); if (this.combo > 1) { E.floatVan(L('双黄蛋！', 'Two for one!'), 'gold', 1.4); E.audio.play('gold', { vol: 0.8 }); } } }
    else if (this.t > K.back) go('rest');
  }
  _hit(live) {
    const E = this.E, Z = this.Z; if (!this.done) { this.done = true; let n = 0; if (live) for (const p of E.police.list) if (this._in(p, 1.12)) n++; E.audio.play('pawslap', { vol: n ? 1 : 0.32 }); E.fx.emit('dust', Z.s, Z.x, 0.15, n ? 14 : 7, { drag: 0.5, speed: 5, size: 0.8 }); if (n) E.engine.shake(0.6); this.flash = n ? 1 : 0; this.fs = Z.s; this.fx = Z.x; }
    if (!live) return; for (const p of E.police.list) if (this._in(p, 1.12)) this._swat(p);
  }
  /** 拍飞一辆：往右上方去，翻两个跟头，越过屋顶变成一颗星 */
  _swat(p) {
    const E = this.E, v = E.van, [ds, vx, vy] = K.fly; if (this.call === p) this.call = null; E.police.kill(p, 1, L('招财爪', 'Lucky Paw')); p.toss(v.v + ds, vx, vy, 14.5, 1.2, 1.5); p.boomed = true; this.n++; this.combo++; this.lone = 0; this.open = 1.4; this.jig = 0.7;
    const f = this.fly.find((q) => !q.p) || this.fly[0]; f.p = p; f.t = 0; E.fx.emit('star', p.s, p.x, 1.4, 14, { drag: 0.8, speed: 8, up: 6 }); E.audio.play('zflyaway', { delay: 0.12, vol: 0.9 });
    this.num.textContent = this.n; this.face.classList.remove('hit'); void this.face.offsetWidth; this.face.classList.add('hit');
  }
  _flying(dt) {
    const E = this.E; for (const f of this.fly) { if (!f.p) continue; const p = f.p; f.t += dt; if (p.gone || p.mode !== 'wreck') { f.p = null; continue; }
      if (f.t > 0.95 || p.vy < 0 && f.t > 0.4 || Math.abs(p.x) > E.track.half(p.s) + 9) { E.fx.emit('star', p.s, p.x, p.cy, 10, { drag: 1, speed: 3, up: 1, size: 0.7 }); this.spark = 0.45; this.gs = p.s; this.gx = p.x; this.gy = p.cy; f.p = null; E.police._free(p); } }
    const g = this.glow, a = (this.flash = Math.max(0, (this.flash || 0) - dt * 5)), b = (this.spark = Math.max(0, (this.spark || 0) - dt)); g.visible = a > 0.01 || b > 0.01; if (!g.visible) return; // 近处一下闪光和远处那颗星不会同时要紧，用一片就够
    if (b > 0.01) { E.track.pos(this.gs, this.gx, this.gy, g.position); g.scale.setScalar(5.5 * Math.sin((b / 0.45) * Math.PI)); g.material.opacity = 1; } else { E.track.pos(this.fs, this.fx, 1.1, g.position); g.scale.setScalar(4 + (1 - a) * 5); g.material.opacity = a * 0.8; } g.quaternion.copy(E.camera.quaternion);
  }
  /** 爪子往哪儿够：拖板坐标（右边是 −X，车头是 +Z），一帧帧追过去 */
  _reach(dt) {
    const t = this.t, w = this.want, f = this.phase, wob = Math.sin(this.k * 2.1); let k = 7;
    if (f === 'tell') { w.set(-1.55 + Math.sin(t * 30) * 0.06, 3.35, -0.7); k = 13; } else if (f === 'slap' || f === 'stay') { w.set(-K.at[1] + 0.15, f === 'slap' ? lerp(3.3, 0.85, smooth(clamp(t / K.slap, 0, 1))) : 0.85, K.at[0]); k = f === 'slap' ? 34 : 60; } else { const over = this._beside(); w.set(-1.95 + wob * 0.12, Math.max(1.62, over) + Math.cos(this.k * 1.7) * 0.12, -1.35); if (over) k = 14; } // 平时搭在车外头，随着呼吸一晃一晃；旁边挤着车就抬到车顶上面，不往人家车里插
    this.now.x = damp(this.now.x, w.x, k, dt); this.now.y = damp(this.now.y, w.y, k, dt); this.now.z = damp(this.now.z, w.z, k, dt); const big = f === 'slap' || f === 'stay' ? 1.5 : f === 'tell' ? 1.22 : 1.05; this.big = damp(this.big ?? 1, big, 22, dt);
    const T = this.tip, a = 0.9, d = _d.copy(this.now).applyMatrix4(this.inv).sub(this.sho), y = Math.sqrt(Math.max(0.04, d.lengthSq() - a * a * (T.x * T.x + T.z * T.z))) / T.y; this.arm.scale.set(a, y, a); _u.set(T.x * a, T.y * y, T.z * a).normalize(); d.normalize(); _q.setFromUnitVectors(_u, d);
    const tw = f === 'slap' || f === 'stay' ? 1 : f === 'tell' ? 0.3 : 0.55; this.tw = damp(this.tw ?? 0.55, tw, 16, dt); this.arm.quaternion.copy(_t.setFromAxisAngle(d, this.tw * Math.PI)).multiply(_q); const s = this.big; this.cat.bones.wrist.scale.set(s / a, s / y, s / a);
  }
  /** 爪子底下和跟前后那一段停着多高的车（要抬到多高才不碰着），没有就是 0 */
  _beside() {
    const E = this.E, Z = this.Z; let y = 0; for (const L0 of [E.police.list, E.traffic.list]) for (const c of L0) { if (c.gone || c.y > 1 || Math.abs(c.s - Z.s) > c.hl + 1.6 || Math.abs(c.x - Z.x) > c.hw + 1.5) continue; y = Math.max(y, (c.K?.h ?? c.t?.h ?? 1.6) + (c.y || 0) + 0.75); }
    return Math.min(y, 3.6);
  }
  _eyes(on) { if (this.eye === on) return; this.eye = on; this.cat.blink(!on); this.face.classList.toggle('up', on); }
  /** 睡相：肚子一起一伏，颠一下铃铛响一声，拍中了睁眼得意一会儿 */
  _mood(dt) {
    const E = this.E, cat = this.cat, T = this.tow; this.open = Math.max(0, this.open - dt); if (this.phase === 'rest' && this.open <= 0) this._eyes(false); if (Math.abs(T.swingV) > 1.1) this.jig = Math.max(this.jig, 0.35);
    if (this.jig > 0.25 && this.k - (this.rung ?? -9) > 0.9) { this.rung = this.k; cat.kick(this.jig); E.audio.play('catbell', { vol: clamp(this.jig * 0.5, 0.15, 0.5), rate: 1.08 }); } this.jig = damp(this.jig, 0, 4, dt); cat.tick(dt);
    const br = Math.sin(this.k * 2.1); this.lie.scale.set(CAT, CAT, CAT * (1 + br * 0.018)); cat.head.rotation.z = Math.sin(this.k * 1.05) * 0.05 - T.swing * 0.5; cat.head.rotation.y = damp(cat.head.rotation.y, this.phase === 'rest' ? 0 : -0.35, 8, dt); // 抬爪的时候往右瞟
  }
  _shot(dt) {
    const S = this.shot, r = this.rocket, E = this.E; if (!S) return; S.t += dt; const k = clamp(S.t / 0.55, 0, 1), v = E.van, y = lerp(8, 7.2, k) + Math.sin(k * Math.PI) * 4; r.visible = k < 1; if (k >= 1) { this.shot = null; this._boom(); return; }
    E.track.place(r, lerp(S.s, v.s + 4, k), lerp(S.x, v.x, k), y, 0); r.rotateZ(Math.sign(S.x) * (0.6 + k * 1.5)); E.fx.emit('spark', lerp(S.s, v.s + 4, k), lerp(S.x, v.x, k), y, 2, { drag: 0.2, speed: 1.5, up: 0 });
  }
  /** 铃铛键的圈和灰：换掉撒钱以后这颗键归插件自己画 */
  _ui() {
    const E = this.E, H = E.hud, r = Math.round((1 - this.cd / K.bell.cd) * 20) / 20; if (r !== this.ring) { this.ring = r; E.input.setRing('action', r < 1 ? r : null, r < 1 ? 'cd' : ''); H.cls?.(H.kC, 'off', r < 1); H.kC?.style?.setProperty('--cd', 1 - r); }
    if (this.label !== this.n) { this.label = this.n; this.face.setAttribute('aria-label', L(`拍飞 ${this.n} 辆`, `Swatted ${this.n}`)); }
  }
  win() { this.open = 9; this._eyes(true); this.call = null; this.cat.kick(2); this.E.audio.play('catbell', { vol: 0.8 }); }
  end() { const run = this.E.run; (run.tally ||= {}).paw = this.n; run.tally.rubs = this.tow.rubs; }
  dispose() { this.tow?.dispose(); this.cat?.dispose(); this.mark?.material.map.dispose(); }
}
