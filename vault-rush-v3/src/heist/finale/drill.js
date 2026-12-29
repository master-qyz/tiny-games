// 小活三 全街演习：半夜里，把装了六样真货的纸箱猫从快搬公司车库拖上平板拖车。教三件事：拉绳子、推开扒车的、喊人帮忙推。
//   陈伯头上扣着锅，专管扒车；阿强端着脸盆横在路上；说书先生顶着茶壶盖，拿手指头朝你开枪。都是街坊，抓到你就笑场，从那儿接着拖——这一单不会失手，也没有时间上限。
//   推开陈伯以后喊一声“来帮忙”，王婶、孙阿婆跑来推车，一下子快一大截。
import * as THREE from 'three';
import { model } from '../../art/gpt/index.js';
import { MINIS } from '../../data/finale.js';
import { L } from '../../i18n.js';
import { damp, dampAngle } from '../../core/util.js';
import { keyed } from '../../core/keys.js';
import { Folk } from '../../street/people/folk.js';
import { cachedMesh, cyl, lathe, torus } from '../../art/kit.js';
import { paperCat } from '../../art/goldcat.js';
import { dolly } from '../../art/zeroSet.js';
import FinaleAct from './base.js';
import { Haul } from './friends.js';

const V = 1.7, HUG = 0.55, PUSH = 0.75, RUN = 5.4, _v = new THREE.Vector3(), _w = new THREE.Vector3(); // 一个人拖多快；陈伯扒上来慢几成；一位街坊加多少；街坊跑多快
/** 头上扣的家伙；SIT 扣下去多深 */
const SIT = { pot: -0.17, basin: -0.06, lid: -0.03 };
const HATS = {
  pot: () => model('drill_pot')?.nodes.body || cachedMesh('drill:pot', (k) => { k.add(lathe([[0, 0.34], [0.25, 0.335], [0.295, 0.3], [0.315, 0.05], [0.35, 0.04], [0.35, 0], [0.31, 0]], 24, 0.006), '#c3ccd4', 'metal', {}); k.add(lathe([[0.318, 0.1], [0.324, 0.13], [0.314, 0.16]], 24, 0), '#c8302a', 'gloss', {}); for (const q of [1, -1]) k.add(torus(0.085, 0.024, 6, 12), '#3a3431', 'gloss', { x: q * 0.35, y: 0.19, rx: Math.PI / 2 }); }),
  basin: () => model('drill_basin')?.nodes.body || cachedMesh('drill:basin', (k) => { k.add(lathe([[0, 0.2], [0.2, 0.19], [0.27, 0.02], [0.33, 0], [0.33, 0.025], [0.285, 0.035], [0.215, 0.215], [0, 0.23]], 22, 0.004), '#5ab0c8', 'gloss', {}); k.add(lathe([[0.332, -0.004], [0.345, 0.012], [0.332, 0.03]], 22, 0), '#c8302a', 'gloss', {}); }),
  lid: () => model('drill_lid')?.nodes.body || cachedMesh('drill:lid', (k) => { k.add(lathe([[0, 0.15], [0.13, 0.135], [0.29, 0.06], [0.37, 0.02], [0.37, -0.01], [0.3, 0], [0, 0.1]], 24, 0.005), '#c3ccd4', 'metal', {}); k.add(lathe([[0.366, -0.014], [0.385, 0.005], [0.366, 0.026]], 24, 0), '#3a6a5a', 'gloss', {}); k.add(cyl(0.03, 0.04, 0.07, 10), '#3a3431', 'gloss', { y: 0.17 }); k.add(cyl(0.075, 0.06, 0.05, 14, 0.01), '#c8302a', 'gloss', { y: 0.225 }); }),
};

/** 一个假扮保安的街坊 */
class Actor {
  constructor(S, who, hat, p) { this.S = S; this.who = who; this.m = Folk.make(who); this.on = hat; this.hat = HATS[hat](); S.scene.add(this.m.root, this.hat); Object.assign(this, { x: p.x, z: p.z, yaw: Math.PI, vx: 0, vz: 0, y: 0, vy: 0, stun: 0, state: 'wait', kind: 'folk', t: 0, act: 'idle', speed: 0, talk: 0, pin: 0, by: null, see: 0, id: 0, tilt: 0 }); }
  say(text, kind = 'info', size = 1.35) { this.m.root.updateMatrixWorld(true); this.S.ui.floatAt(this.m.head(_v).setY(this.y + this.m.height + 0.75), this.S.camera, text, kind, size); this.talk = 1.7; }
  /** 走到 (x,z)，到了返回真 */
  to(x, z, v, dt) { const dx = x - this.x, dz = z - this.z, d = Math.hypot(dx, dz), m = Math.min(d, v * dt); if (d > 0.02) { this.x += (dx / d) * m; this.z += (dz / d) * m; this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), 12, dt); } this.speed = d > 0.05 ? v : 0; _w.set(this.x, 0, this.z); this.S.grid.resolve(_w, 0.34, { circles: false }); this.x = _w.x; this.z = _w.z; return d < 0.12; }
  face(p, dt) { this.yaw = dampAngle(this.yaw, Math.atan2(p.x - this.x, p.z - this.z), 10, dt); }
  draw(dt) {
    if (this.stun > 0) { this.stun -= dt; const f = Math.exp(-(this.y > 0 ? 0.6 : 5) * dt); this.x += this.vx * dt; this.z += this.vz * dt; this.vx *= f; this.vz *= f; this.vy -= 16 * dt; this.y = Math.max(0, this.y + this.vy * dt); if (!this.y) this.vy = 0; _w.set(this.x, 0, this.z); this.S.grid.resolve(_w, 0.34, { circles: false }); this.x = _w.x; this.z = _w.z; this.act = 'stun'; this.speed = 0; }
    this.talk = Math.max(0, this.talk - dt); const r = this.m.root; r.position.set(this.x, this.y, this.z); r.rotation.y = this.yaw; this.m.animate(dt, { speed: this.speed, act: this.speed > 0.1 ? null : this.act, talk: this.talk > 0.3 ? 0.8 : 0 }); r.updateMatrixWorld(true); this.m.head(_v); this.tilt = damp(this.tilt, this.stun > 0 ? 0.7 : Math.sin(this.S.t * 7) * 0.06 * Math.min(1, this.speed), 9, dt); const h = this.hat; h.position.copy(_v).y += SIT[this.on]; h.rotation.set(0, this.yaw, this.tilt);
  }
  dispose() { this.m.dispose(); this.hat.removeFromParent(); }
}

class DrillHaul extends Haul {
  constructor(S, A) { super(S, A); this.st = 'ready'; this.step = 0; this.laughT = 0; } // step：0 套绳子 1 往外拖 2 陈伯扒车了，推开 3 喊人 4 有人推了，去上车
  get way() { return (this.W ||= [{ x: this.S.grid.X(11), z: this.S.grid.Z(9) }]); }
  build() {
    const S = this.S, A = this.A, G = S.grid, pt = (c) => ({ x: G.X(c[0]), z: G.Z(c[1]) }), cfg = (id) => A.map.gates.find((g) => g.id === id), c = pt(cfg('rope').cat), g = new THREE.Group(), d = dolly(), cat = paperCat(6); cat.root.position.y = d.cat.position.y; g.add(d.root, cat.root); g.position.set(c.x, 0, c.z); S.scene.add(g); this.seat({ cat, box: g, ...c, v: V }); this.tow.slow = HUG; super.build(); cat.light('gold', 0.3); cat.light('eye', 0.8);
    const [a, b, e] = cfg('push').guards.map(pt), f = pt(cfg('help').friend); this.chen = new Actor(S, 'chen', 'pot', a); this.bard = new Actor(S, 'bard', 'lid', b); this.qiang = new Actor(S, 'qiang', 'basin', e); this.cast = [this.chen, this.bard, this.qiang]; this.pals = ['wang', 'sun'].map((who, i) => { const m = Folk.make(who); m.root.position.set(f.x, 0, f.z + i * 1.4 - 0.7); m.root.rotation.y = Math.PI / 2; S.scene.add(m.root); return { who, m, x: f.x, z: f.z + i * 1.4 - 0.7 }; });
  }
  /** 自家的车库，门没人撞过：地上不留碎玻璃 */
  _sweep() { const D = this.S.door; if (!D.leaves.visible) return; D.bed = null; for (const c of D.root.children) c.visible = c === D.posts; }
  start() { super.start(); this.S.ui.toast(L(...MINIS.mini3.say), 'gold', 3200); }
  chip() { return this.st === 'ready' ? L('全街演习', 'Dress Rehearsal') : super.chip(); }
  card() {
    const s = this.step, c = this.st === 'tied' ? null : this.docked || s === 4 ? [L('拖猫上车', 'Load It Up'), L('拖到平板拖车后面，按住动作绞上去', 'Pull it behind the flatbed, then hold Use')] : s === 0 ? [L('拉绳子', 'Take the Rope'), L('走到猫跟前，按住动作套上绳子', 'Walk up to the cat and hold Use')] : s === 1 ? [L('往外拖', 'Pull It Out'), L('绳子绷直了猫才走。慢慢拐弯', 'It moves when the rope is tight. Take corners wide')] : s === 2 ? [L('推开陈伯', 'Shove Him Off'), L('他抱着猫脚。走回车边，按动作', 'Walk back to him and press Use')] : [L('喊人帮忙', 'Call for Help'), keyed(L('拉着绳子按 {action}：来帮忙！', 'Rope in hand, press {action} and holler'))]; return c && { n: Math.min(4, Math.max(1, s)), total: 4, title: c[0], text: c[1] };
  }
  _to(n) { if (n <= this.step) return; this.step = n; this.A.card(); }
  name() { return L('拖纸箱猫的绳子', 'The rope'); }
  bye() { return L('明晚就照这么来', 'Same again tomorrow night'); }
  get lay() { return { y: 1.12, z: 0.55, s: 0.92, k: 0.62 }; }
  onTie() { this._to(1); this.bard.say(L('来——人——啊！', 'Tres-pass-ers!'), 'info', 1.5); }
  onShove() { this.chen.say(L('哎哟！好，好！', 'Oof! Good, good!'), 'good', 1.5); if (this.step === 2) this._to(3); }
  onHome() { this.S.run.miniOk = true; for (const a of this.cast) { a.state = 'cheer'; a.stun = 0; a.y = 0; } }

  // ---------------------------------------------------------------- 喊人
  get canCall() { return this.step === 3 && !this.tow.grips.length && (this.st === 'haul' || this.st === 'load'); }
  call() { const S = this.S; this._to(4); S.floatP(L('来帮忙！', 'A little help!'), 'gold', 1.8); S.audio.play('rl_friend'); S.player.act('wave', 0.6); const say = [L('来了来了！', 'Coming, coming!'), L('这么晚还不睡', 'Up at this hour!')]; this.pals.forEach((p, i) => this.join(p.who, p.x, p.z, { m: p.m, k: PUSH, line: say[i] })); this.pals = []; }
  press(t) { if (this.canCall && (!t || t.dim || t === this.tgt)) { if (this.tow.on || !t || t.dim) { this.call(); return true; } } return super.press(t); }
  label(n) { return n === 'action' && this.canCall && (this.tow.on || !this.S.interact.cur) ? { text: L('喊人', 'Call'), ic: 'gloves' } : super.label(n); }
  caught() { return true; }

  // ---------------------------------------------------------------- 三位“保安”
  _chen(dt) {
    const a = this.chen, T = this.tow, G = this.S.grid; if (a.stun > 0) return; if (a.state === 'stun' || a.state === 'chase') { a.state = 'done'; a.t = 0; } a.speed = 0; a.act = 'idle';
    if (a.state === 'wait') { a.act = 'wave'; a.face(T, dt); if (this.st === 'haul' && T.z < G.Z(9.4) + T.r) { a.state = 'run'; a.say(L('站住！我是保安！', 'Halt! I am security!'), 'bad', 1.5); this.S.audio.play('guardshout'); } } else if (a.state === 'run') { a.to(T.x + 1, T.z - 1, RUN, dt); if (Math.hypot(a.x - T.x, a.z - T.z) < T.r + 0.8) { if (T.cling(a)) { this.n.cling++; this.S.audio.play('zcling'); this.cat.kick(1); this._to(2); } } }
    else if (a.state === 'cling') { a.act = 'heave'; a.yaw = Math.atan2(T.x - a.x, T.z - a.z); } else if (a.state === 'done') { a.act = a.t < 2.4 ? 'laugh' : 'clap'; a.face(this.S.player.pos, dt); }
  }
  /** 阿强：端着脸盆横在路上，碰到你就笑场，让开 */
  _qiang(dt) {
    const a = this.qiang, S = this.S, P = S.player.pos, G = S.grid; a.speed = 0; a.act = 'guard'; if (a.state === 'wait') { a.face(P, dt); if (this.step >= 1 && P.z < G.Z(10)) { a.state = 'block'; a.say(L('此路不通！', 'No way through!'), 'bad', 1.4); } }
    else if (a.state === 'block') { a.to(P.x + (this.dock.x - P.x) * 0.3, P.z + (this.dock.z - P.z) * 0.3, 3, dt); if (Math.hypot(a.x - P.x, a.z - P.z) < 1.35) { a.state = 'laugh'; a.t = 0; this.laughT = 1.1; S.audio.play('rl_friend', { rate: 1.2 }); a.say(L('抓到你了！哈哈哈', 'Got you! Ha ha!'), 'good', 1.5); S.fx.emit('star', _v.set(P.x, 1.8, P.z), 8, { speed: 2.4, up: 2 }); } }
    else if (a.state === 'laugh') { a.act = 'laugh'; a.face(P, dt); if (a.t > 1.5) { a.state = 'aside'; a.sx = P.x + 3; a.sz = P.z + 1.6; } } else if (a.state === 'aside') { if (a.to(a.sx, a.sz, 2.6, dt) || a.t > 4) a.state = 'done'; } else { a.act = 'clap'; a.face(P, dt); }
  }
  /** 说书先生：拿手指头开枪 */
  _bard(dt) { const a = this.bard, S = this.S, P = S.player.pos, d = Math.hypot(a.x - P.x, a.z - P.z); a.speed = 0; a.act = this.step ? 'point' : 'idle'; if (this.step < 1 || P.z > S.grid.Z(9.5)) { a.act = 'idle'; return; } if (d > 7) a.to(P.x + 4.5, P.z + 3, 3.2, dt); else a.face(P, dt); if (a.t > 2.4 && this.st === 'haul') { a.t = 0; a.shots = (a.shots || 0) + 1; a.say(a.shots % 3 ? L('啪！啪！', 'Bang! Bang!') : L('又没打中', 'Missed again.'), 'info', a.shots % 3 ? 1.5 : 1.2); S.audio.play('rl_psst', { rate: 1.6, vol: 0.6 }); } }
  update(dt) {
    super.update(dt); this._sweep(); const S = this.S; if (this.laughT > 0) { this.laughT -= dt; S.player.slow = 0; } for (const p of this.pals) p.m.animate(dt, { speed: 0, act: this.canCall ? 'wave' : 'watch', talk: 0 }); for (const a of this.cast) a.t += dt; if (this.st === 'tied') for (const a of this.cast) { a.act = 'cheer'; a.speed = 0; a.face({ x: this.x, z: this.zb }, dt); } else { this._chen(dt); this._qiang(dt); this._bard(dt); } for (const a of this.cast) a.draw(dt); if (this.docked && !this.dk) { this.dk = true; this.A.card(); }
  }
  /** 走几步开始会扒车，喊人之前拖得慢，喊完快了多少：给剧本量 */
  get pace() { return this.tow.top; }
  dispose() { super.dispose(); for (const a of this.cast || []) a.dispose(); for (const p of this.pals || []) p.m.dispose(); }
}

export default class Drill extends FinaleAct {
  static order = 240;
  constructor(S) { super(S); this.hush = true; this.parts = [(this.haul = new DrillHaul(S, this))]; this.all = [...this.gates, ...this.parts]; }
  leave(ok) { super.leave(ok); if (this.haul.st === 'tied') this.S.run.miniOk = true; }
  ring() { return true; }
}
