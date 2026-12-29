import { fit } from './fitting.js';
// 车库里主角的换装演出：装备页上主角站在展台上慢慢转；买下装备时转到换新的那一面，零件一件件飞上身、砸稳、发亮，
// 再试一试新家伙。换样子时动静更大，换称号时全身重新穿一遍。由 garage.js 调用。
import * as THREE from 'three';
import './gearShow.css';
import { stageUp, stageOf, gearRank, gearNote, GEAR_IDS } from '../data/stages.js';
import { GEAR } from '../data/gear.js';
import { L as T } from '../i18n.js';
import { gotLine, nextLine, rankBanner } from './showKit.js';
import { cachedMesh, cyl, sphere, torus, extrude, starPts } from '../art/kit.js';
import { toyMat } from '../art/materials.js';
import { h, clamp, damp, smooth, easeOutBack, wrapAngle } from '../core/util.js';

const PI = Math.PI, AT = [-6.3, -1.0], LIFT = 0.07, YAW = 1.3, FULL_H = 2.42;
/** 每件装备该看哪儿：主角侧过去多少(弧度，正数露出他的右侧、负数露出左侧，±π 是背面)、看多高、取景多高、试用动作、动作时长。st 为外形节点 */
const LOOK = {
  backpack: () => [2.75, 1.0, 1.75, 'hitch', 1.4], gloves: () => [-0.55, 0.72, 1.4, 'fists', 1.6], exo: (st) => [-0.75, st > 2 ? 0.75 : 0.9, st > 2 ? 2 : st > 1 ? 1.65 : 1.4, 'flex', 1.6], harness: () => [0.35, 0.9, 1.5, 'proud', 1.5], shoes: () => [-0.75, 0.5, 1.5, 'jump', 1.5],
  foam: () => [-2.5, 1.0, 1.8, 'hitch', 1.4], pick: (st) => (st < 2 ? [0.55, 0.8, 1.4, 'look', 1.7] : [0.3, 1.35, 1.5, 'look', 1.7]), cutter: () => [-0.8, 0.8, 1.4, 'zap', 1.6], jack: () => [2.35, 0.95, 1.8, 'hitch', 1.4], winch: () => [1.3, 0.66, 1.45, 'reel', 1.6],
  drill: (st) => (st < 2 ? [1.2, 0.55, 1.5, 'bore', 1.6] : [-0.7, 1.1, 1.7, 'bore', 1.6]), jammer: (st) => (st < 2 ? [1.05, 1.5, 1.55, 'listen', 1.6] : [2.6, 1.4, 1.8, 'listen', 1.6]), flash: () => [0.25, 0.95, 1.2, 'throw', 0.7], vest: () => [0.45, 0.85, 1.9, 'proud', 1.5],
};
const SOUND = { backpack: 'land', gloves: 'smash', exo: 'winchjam', harness: 'hoop', shoes: 'landcar', foam: 'land', pick: 'lockhit', cutter: 'laser', jack: 'bump', winch: 'winchjam', drill: 'drill', jammer: 'step', flash: 'hook', vest: 'whoosh' };
/** 全身重穿的先后。头、裤子、尾巴只是闪着光换颜色，其余一件件飞上来 */
const ORDER = ['head', 'pants', 'tail', 'vest', 'shoes', 'straps', 'harness', 'gloves', 'backpack', 'exo', 'winch', 'drill', 'cutter', 'flash', 'foam', 'jack', 'jammer', 'pick'], BODY = 3;
const _v = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), key = (r) => `${r[1] - r[0]},${Math.round(r[2] * 250)},${Math.round(r[3] * 250)},${Math.round(r[4] * 250)}`;

/** 展台：贴地的圆木台，铜边，正中一颗星 */
const podium = () => cachedMesh('gear_podium', (k) => {
  k.add(cyl(0.98, 0.94, LIFT, 40, 0.02), '#7a4526', 'polished', { y: LIFT / 2 }); k.add(cyl(0.9, 0.9, 0.014, 40, 0.004), '#1f6f6b', 'satin', { y: LIFT }); k.add(torus(0.93, 0.022, 6, 44), '#e8a92a', 'gold', { y: LIFT + 0.004, rx: PI / 2 }); k.add(torus(0.7, 0.012, 4, 40), '#fff1c2', 'satin', { y: LIFT + 0.008, rx: PI / 2 });
  k.add(extrude(starPts(0.5, 0.23), 0.01, 0), '#ef4a2a', 'satin', { y: LIFT + 0.009, rx: -PI / 2 }); for (let i = 0; i < 16; i++) { const a = (i / 16) * PI * 2; k.add(sphere(0.02, 8, 6), '#ffe7a0', 'warm', { x: Math.sin(a) * 0.965, y: LIFT * 0.5, z: Math.cos(a) * 0.965, ao: 0 }); }
}, toyMat);

/** 一件装备飞上身：直接改写蒙皮网格里那几段顶点（只在基地里跑，一次几千个点） */
class Pop {
  /** old：上一套里这件装备的零件签名，没变的零件原地不动，只闪一下 */
  constructor(g, id, old, big, wait = 0, still = false) {
    this.id = id; this.t = -wait; this.g = g; const R = g.userData.parts[id]; this.ok = !!R; if (!R) return;
    this.a = R[0][0]; this.b = R.at(-1)[1]; const P = g.attributes.position.array, C = g.attributes.color.array; this.pos = P.slice(this.a * 3, this.b * 3); this.col = C.slice(this.a * 3, this.b * 3);
    const fresh = R.map((r) => !still && !old?.has(key(r))), n = fresh.filter(Boolean).length; this.dur = big ? 0.46 : 0.34; const gap = Math.min(0.05, (big ? 0.5 : 0.28) / Math.max(1, n)); let i = 0; this.at = [0, 0, 0]; const all = !n && !still;
    this.runs = R.map((r, j) => { const f = all || fresh[j], c = [r[2], r[3], r[4]], d = Math.hypot(c[0], c[2]) || 1, far = big ? 0.75 : 0.42; if (f) for (let q = 0; q < 3; q++) this.at[q] += c[q] / (all ? R.length : n); return { a: r[0], b: r[1], c, f, wait: f ? i++ * gap : 0, d: [(c[0] / d) * far, 0.18 + (c[1] - 0.8) * 0.25, (c[2] / d) * far] }; });
    this.len = Math.max(0.1, i * gap) + this.dur; this.end = this.len + 0.5; this.write();
  }
  write() {
    const { g, pos, col, a } = this, P = g.attributes.position, C = g.attributes.color;
    for (const r of this.runs) {
      const t = (this.t - r.wait) / this.dur, s = !r.f ? 1 : t <= 0 ? 0 : t >= 1 ? 1 : easeOutBack(t), o = r.f && t < 1 ? (1 - clamp(t, 0, 1)) ** 3 : 0, glow = r.f ? 1 + 2.2 * clamp(t * 3, 0, 1) * (1 - smooth(clamp((this.t - r.wait - this.dur * 0.7) / 0.5, 0, 1))) : 1 + 0.5 * Math.sin(clamp((this.t - this.len * 0.6) / 0.4, 0, 1) * PI);
      for (let i = r.a * 3, j = (r.a - a) * 3, e = r.b * 3; i < e; i += 3, j += 3) for (let q = 0; q < 3; q++) { P.array[i + q] = r.c[q] + (pos[j + q] - r.c[q]) * s + r.d[q] * o; C.array[i + q] = col[j + q] * glow; }
    }
    for (const A of [P, C]) { A.addUpdateRange(this.a * 3, (this.b - this.a) * 3); A.needsUpdate = true; }
  }
  step(dt) { const was = this.t; this.t += dt; if (this.t > 0) this.write(); this.hit = was < this.len && this.t >= this.len; return this.t < this.end; }
  /** 收尾：把顶点原样放回去 */
  stop() { if (!this.ok) return; this.g.attributes.position.array.set(this.pos, this.a * 3); this.g.attributes.color.array.set(this.col, this.a * 3); for (const A of [this.g.attributes.position, this.g.attributes.color]) { A.addUpdateRange(this.a * 3, (this.b - this.a) * 3); A.needsUpdate = true; } }
}

export class GearShow {
  constructor(garage) {
    this.g = garage; this.key = ''; this.tab = ''; this.rank = -1; this.pops = []; this.buys = []; this.turn = -0.6; this.hold = 0; this.want = 0; this.spin = 0; this.try = null; this.t = 0; this.zoom = null; this.box = '';
    this.home = { yaw: YAW, st: {} }; this.stand = podium(); this.stand.position.set(AT[0], 0, AT[1]); this.stand.receiveShadow = true; this.stand.castShadow = false; garage.scene.add(this.stand);
    this.el = h('div.gear-plate', { 'aria-live': 'polite' }, (this.b = h('b')), (this.s = h('small')), (this.bar = h('i')));
  }
  get walker() { return this.g.player; }
  get mesh() { return this.g.player.c.mesh; }

  /** 存档 → 外形。now：不演，直接到位 */
  sync(levels, now = false) {
    const k = JSON.stringify(levels); if (k === this.key) return; this.key = k; const rk = gearRank(levels), old = this.mesh.geometry.userData.parts, sig = {}; for (const id in old) sig[id] = new Set(old[id].map(key));
    const was = this.pops.map((p) => [p.id, p.t, p.big]); this.pops.length = 0; this.g.player.c.setGear(levels, true);
    const up = rk.rank > this.rank && this.rank >= 0, buys = this.buys.splice(0); this.rank = rk.rank; this.rk = rk;
    if (now || this.tab !== 'gear' || !buys.length) { if (!this.newsT) this.title(); return; }
    const g = this.mesh.geometry, add = (id, sg, big, wait, t, still) => { const p = new Pop(g, id, sg, big, wait, still); p.big = big; if (t != null) p.t = t; if (p.ok) { this.pops.push(p); if (t > 0) p.write(); } return p; };
    if (up) ORDER.forEach((id, i) => add(id, null, true, Math.max(0, i - BODY) * 0.075, null, i < BODY)); // 换称号：全身重新穿一遍
    else {
      for (const { id, big } of buys) add(id, sig[id], big, 0);
      for (const [id, t, big] of was) if (!buys.some((b) => b.id === id)) add(id, null, big, 0, t); // 上一件还没装完就又买了：接着装
    }
    this.act(buys.at(-1), up);
  }
  /** 刚买下 id 的第 lv 级（n 是铭牌上念的几级，和 lv 一样。外形稍后由 sync 换上）。连着点就合并，只演最后一件 */
  react(id, lv, n) { this.buys.push({ id, lv, n, big: stageUp(id, lv) }); }
  /** 在单子上走到这一行：转到那一面给人看。lv 看第几级会装在哪儿 */
  peek(id, lv) { if (this.pops.length || !LOOK[id]) return; const [a, y, H] = LOOK[id](Math.max(1, stageOf(id, lv))); this.want = a; this.hold = 4; this.zoom = [y, H * 1.25]; this.aim(false, 4); }

  /** 一次购买的整套动作：转身、推近、铭牌、试用 */
  act({ id, lv, n, big }, up) {
    const L = LOOK[id](stageOf(id, lv)), g = this.g, name = GEAR[id].name, pop = this.pops.find((p) => p.id === id) || this.pops[0];
    this.want = up ? 0.4 : L[0]; this.hold = up ? 3.4 : big ? 2.9 : 2.2; this.spin = up ? PI * 4 : 0; this.main = pop; this.big = big; this.up = up; this.last = id;
    const y = pop?.ok ? clamp(pop.at[1], L[1] - 0.45, L[1] + 0.45) : L[1]; this.zoom = up ? null : big ? [L[1], L[2] * 1.15] : [L[1] + (y - L[1]) * 0.6, L[2] * 0.8]; this.aim(false, 6); this.walker.act = 'none'; this.walker.actT = 0; // 小改动推得更近，对准新添的那一块
    this.try = { act: L[3], secs: L[4], at: (up ? 1.75 : pop ? pop.len : 0.3) + 0.08 };
    this.news(gearNote(id, lv), up ? T(`${name} ${n} 级`, `${name} Lv.${n}`) : gotLine(id, n), big, up ? 3.2 : big ? 2.8 : 2.2);
    g.audio.play('whoosh', { vol: 0.5 });
    if (up) { rankBanner(g, this.rk.name, T('全身换新', 'New outfit, new title'), 2300, true); g.audio.play('levelup'); }
  }
  /** 别的角落借铭牌用一下（学会一样技能）：念完自己收起来 */
  say(b, s, secs) { const g = this.g, r = g.rig.rect; if (g.host && this.el.parentNode !== g.host) g.host.append(this.el); if (r) { this.el.classList.toggle('tight', r.h < 330 || r.w < 330); this.el.style.translate = `calc(${r.x + r.w / 2}px - 50%) calc(${r.y + r.h - (r.h < 330 ? 9 : 18)}px - 100%)`; } this.el.classList.add('on'); this.news(b, s, false, secs); this.lent = secs; }
  /** 装稳的那一下 */
  land(p) {
    const g = this.g, r = this.walker.root, main = p === this.main; if (!main && !this.up) return;
    _v.set(p.at[0], p.at[1] + LIFT, p.at[2]).applyAxisAngle(Y, r.rotation.y).add(r.position); if (ORDER.indexOf(p.id) < BODY || p.id === 'straps') return;
    g.fx.emit('spark', _v, main ? 14 : 5, { speed: 2.6, up: 1.6, size: 0.06 }); if (main) { g.audio.play(SOUND[this.last] || 'land', { vol: 0.75 }); g.rig.kick(this.big || this.up ? 0.07 : 0.035); }
    if (main && (this.big || this.up)) { g.fx.emit('star', _v, 12, { speed: 2.6, up: 2.4, size: 0.12 }); g.audio.play('unlock', { vol: 0.8 }); }
    if (this.up && p === this.pops.at(-1)) { _v.set(r.position.x, 2.4, r.position.z); g.fx.emit('confetti', _v, 70, { speed: 3.4, up: 3.2 }); g.audio.play('achieve'); }
  }

  // ---------- 铭牌 ----------
  title() { if (!this.rk) return; this.newsT = 0; this.el.classList.remove('news', 'stage'); this.b.textContent = this.rk.name; this.s.textContent = nextLine(this.g.d, GEAR_IDS); this.el.style.setProperty('--p', this.rk.k); }
  news(b, s, big, secs) { const c = this.el.classList; c.remove('news', 'stage'); void this.el.offsetWidth; this.b.textContent = b; this.s.textContent = s; c.add('news'); c.toggle('stage', !!big); this.newsT = secs; }

  // ---------- 镜头 ----------
  focus(tab) {
    const now = this.g.rig.rate > 50, on = tab === 'gear'; this.tab = tab; this.el.classList.toggle('on', on);
    this.lent = 0; if (!on) { this.calm(); this.jump = false; return; }
    this.zoom = null; this.turn = this.want = -0.6; this.hold = 1.2; this.title(); this.aim(now); this.jump ||= now; // 进基地时会连着叫两次，头一次才是直接到位
  }
  calm() { for (const p of this.pops) p.stop(); this.pops.length = 0; this.buys.length = 0; this.try = null; this.hold = this.spin = 0; }
  /** 主角装进空白区；下面给铭牌留一条，扁长的画面里铭牌放左边、人靠右站 */
  aim(now = false, rate = 0) {
    const r = this.g.rig.rect; if (!r) return; const wide = r.w > r.h * 1.35, ph = r.h < 330 ? 50 : 74, f = wide ? 0.04 : clamp(ph / r.h, 0, 0.3), [y, H] = this.zoom || [1.06, FULL_H], hh = H / (1 - f), side = wide ? 0.17 * hh * (r.w / r.h) : 0;
    this.g.rig.aim({ look: [AT[0] - Math.cos(YAW) * side, y + LIFT - hh * f * 0.5, AT[1] + Math.sin(YAW) * side], yaw: YAW, pitch: 0.1, w: this.zoom ? H * 0.74 : 1.7, h: hh, fov: 30, near: 7.6, min: 2 }, now); if (rate) this.g.rig.rate = rate;
    this.el.classList.toggle('tight', r.h < 330 || r.w < 330); const x = wide ? r.x + 14 : r.x + r.w / 2, by = r.y + r.h - (r.h < 330 ? 9 : 18); this.el.style.translate = `calc(${x}px - ${wide ? 0 : 50}%) calc(${by}px - 100%)`;
  }

  update(dt) {
    this.t += dt; const W = this.walker, on = this.tab === 'gear', r = this.g.rig.rect; if (this.lent > 0 && (this.lent -= dt) <= 0 && !on) this.el.classList.remove('on', 'news');
    if (this.pops.length) { let k = 0; for (const p of this.pops) { if (p.step(dt)) this.pops[k++] = p; else p.stop(); if (p.hit) this.land(p); } this.pops.length = k; }
    const d = Math.hypot(W.root.position.x - AT[0], W.root.position.z - AT[1]); W.c.body.position.y = damp(W.c.body.position.y, d < 0.95 ? LIFT : 0, 18, dt); if (!on) return;
    const host = this.g.host; if (host && this.el.parentNode !== host) host.append(this.el);
    if (r) { const b = `${r.x | 0},${r.y | 0},${r.w | 0},${r.h | 0}`; if (b !== this.box) { this.box = b; this.aim(this.g.rig.rate > 50); } }
    // 走上展台
    if (W.sitting !== this.home) {
      if (this.jump) { W.path.length = 0; W.goal = W.node = 'bench'; W.sitting = this.home; W.root.position.set(AT[0], 0, AT[1]); W.root.rotation.y = W.yaw = YAW + this.turn; W.c.body.position.y = LIFT; }
      else if (W.goal === 'bench' && W.path.at(-1)?.home !== this.home) { const n = W.path.at(-1); if (n) W.path.length = Math.max(1, W.path.length - (W.path.length > 1 ? 1 : 0)); W.path.push({ n: 'bench', x: AT[0], z: AT[1], home: this.home }); }
    }
    this.jump = false;
    // 转身：平时慢慢转一整圈，正面多停一会儿；买了东西就转到那一面停住
    if (this.spin > 0) { const v = Math.min(this.spin, dt * (4 + this.spin * 1.6)); this.spin -= v; this.turn += v; }
    else if (this.hold > 0) { this.hold -= dt; this.turn += wrapAngle(this.want - this.turn) * (1 - Math.exp(-9 * dt)); if (this.hold <= 0 && this.zoom) { this.zoom = null; this.aim(false, 3.2); } }
    else this.turn += dt * (0.47 - 0.31 * Math.cos(this.turn));
    this.home.yaw = YAW + this.turn; if (this.spin > 0) W.root.rotation.y = this.home.yaw;
    if (this.try && (this.try.at -= dt) <= 0) { if (this.last === 'backpack') fit(this.g,'bag'); W.do(this.try.act, this.try.secs); this.try = null; } else if (this.try) W.actT = 0;
    if (this.newsT && (this.newsT -= dt) <= 0) this.title();
  }
}
