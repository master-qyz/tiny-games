// 第三幕的终局：老街路口的大牌坊。两边街坊提着灯笼站一路，猫一过牌坊，阿龙喊一声，花车、旱龙船、烤串车从两边推出来横成一排，
// 警车在外头刹成一堆，举手投降，有人拍照。没有速度要求，进了这一段车也不会坏：打到这儿就是到家了。
//   A 牌坊立在哪儿　A−70 起路往门洞收　A−90 起警车收队　A+ROW 花车那一排
// 过牌坊之后车慢慢停在街里，镜头绕到侧前方往回看：猫、那一排车、牌坊、外头的警车都在一个画面里。看过几秒自己走，按动作键就不等。
import { stillHead } from '../art/neighbours.js';
import * as THREE from 'three';
import { box, cachedGeo, cyl, sphere, taper, tube } from '../art/kit.js';
import { cityMesh } from '../art/buildings.js';
import { D } from '../art/detail.js';
import { textTex, fitText } from '../art/materials.js';
import { PROP_FIT } from '../data/tune/models.js';
import { into, model } from '../art/gpt/index.js';
import { makeRig } from '../art/rigs.js';
import { clamp, damp, easeOutCubic, lerp, makeRng, smooth } from '../core/util.js';
import { L } from '../i18n.js';
import { archGate, build, glowTexture, lanternLine, lightPool, streetFigure } from './setpieces.js';
import { reacher, hatman, cook } from './people.js';
import { Finale } from './finaleBase.js';
import { REFLECT_LAYER } from './reflect.js';
import { painted } from '../street/signpost.js';

const HALF = 3.75, ROW = 9, STAND = 6, SHOW = 5.2; // 门洞半宽；花车那排离牌坊几米；警车停在牌坊外几米；这一段演几秒
const COL = ['#ee5f3c', '#ffc648', '#2f9f98', '#fff0d0', '#e8896a', '#5a86a8', '#c8566a'].map((c) => new THREE.Color(c)), NAVY = new THREE.Color('#33507f'), _g = new THREE.Vector3();

/** 提着的灯笼：一根竹竿挑在头顶斜前方。原点在人脚底 */
const pole = () => build((k) => { if (into(k, 'home_pole', PROP_FIT.pole)) return; k.add(cyl(0.022, 0.028, 1.5, 5, 0), '#a5763c', 'satin', { x: 0.36, y: 2.1, z: 0.3, rz: -0.2, rx: 0.25 }); k.add(sphere(0.21, 9, 6), '#ff6a3a', 'glow', { x: 0.52, y: 2.55, z: 0.5, sy: 1.12 }); for (const y of [2.3, 2.79]) k.add(cyl(0.1, 0.1, 0.06, 8, 0), '#ffc23d', 'satin', { x: 0.52, y, z: 0.5 }); k.add(cyl(0.02, 0.045, 0.2, 5, 0), '#ffc23d', 'cloth', { x: 0.52, y: 2.17, z: 0.5 }); }, { cast: false });
/** 举手投降的警察（木偶人）：衣服留白，由实例色染成藏青 */
const giveUp = () => streetFigure((k) => {
  const S = 'satin', W = '#ffffff', SK = '#eebb92'; for (const s of [-1, 1]) { k.add(tube([[s * 0.1, 0.8, 0], [s * 0.13, 0.42, 0.03], [s * 0.13, 0.08, 0]], 0.085, 2, 5), '#2b3a55', S); k.add(box(0.15, 0.1, 0.28, 0.03), '#201a1c', S, { x: s * 0.13, y: 0.05, z: 0.05 }); k.add(tube([[s * 0.21, 1.31, 0], [s * 0.42, 1.5, 0.04], [s * 0.36, 1.92, 0.06]], 0.06, 3, 5), W); k.add(sphere(0.085, 6, 4), SK, S, { x: s * 0.36, y: 1.98, z: 0.06 }); }
  k.add(taper(0.36, 0.62, 0.25, 0.46, 0.28, 0.08), W, 'cloth', { y: 1.07 }); k.add(box(0.36, 0.09, 0.29, 0.02), '#201a1c', S, { y: 0.86 }); k.add(box(0.09, 0.1, 0.02, 0), '#ffc23d', 'gloss', { x: 0.11, y: 1.18, z: 0.146 });
  k.at({ y: 1.55, rx: -0.12 }, () => { if (stillHead(k, 'uncle', 'road', 'uniform', SK)) return; k.add(sphere(0.2, 10, 7), SK, S, { sy: 1.05 }); for (const s of [-1, 1]) k.add(box(0.04, 0.07, 0.02, 0), '#2a1d1a', S, { x: s * 0.075, y: 0.02, z: 0.19 }); k.add(sphere(0.05, 7, 5), '#7a2420', S, { y: -0.09, z: 0.17 }); k.add(cyl(0.23, 0.2, 0.12, 10, 0.02), '#25375c', 'cloth', { y: 0.2 }); k.add(box(0.26, 0.03, 0.16, 0.01), '#15182a', 'gloss', { y: 0.13, z: 0.2, rx: 0.2 }); k.add(box(0.07, 0.06, 0.02, 0), '#ffc23d', 'gloss', { y: 0.2, z: 0.21 }); });
}, false);

export class HomeFinale extends Finale {
  constructor(g) {
    super(g); const T = g.track, A = (this.A = g.plan.total - 40), w = g.R.half; this.trig = A - 250; this.show = 0; this.passed = false; this.n = 0; this.shut = 0;
    const gate = new THREE.Group(), m = model('archway', { cast: true }); gate.name = 'homegate';
    if (m) { m.root.traverse((o) => { if (o.geometry && o.name !== 'decal') { const q = o.geometry; o.geometry = cachedGeo('homearch:' + o.name, () => painted(q.clone())); }; }); m.root.scale.set(1.78, 1.5, 1.7); if (m.nodes.plaque) m.nodes.plaque.visible = true; gate.add(m.root); } else gate.add(archGate(HALF * 2 + 1.2, L('老街', 'OLD STREET')));
    if (m) { // 横匾上的字、两盏灯笼（街上那座是另外画的，路上这座大一号）
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(4.95, 0.87), new THREE.MeshStandardMaterial({ roughness: 0.6, emissive: '#ffffff', emissiveIntensity: 0.55, map: textTex(640, 112, (c, W, H) => { c.fillStyle = '#7d1f14'; c.fillRect(0, 0, W, H); c.strokeStyle = '#ffc23d'; c.lineWidth = 7; c.strokeRect(6, 6, W - 12, H - 12); fitText(c, L('老街', 'OLD STREET'), W / 2, H / 2 + 4, W - 60, 88, { color: '#ffd35a', spacing: L(60, 12) }); }) }));
      sg.material.emissiveMap = sg.material.map; sg.position.set(0, 7.68, 0.9); gate.add(sg); this.sign = sg;
    }
    gate.rotation.y = Math.PI; // 匾朝着开过来的人
    const wall = cityMesh((k) => { for (const s of [-1, 1]) { const x0 = 6, x1 = w + 7, l = x1 - x0, x = s * (x0 + l / 2); k.add(box(l, 3.1, 0.55, 0.03), '#f1e3c6', 'matte', { x, y: 1.55 }); k.add(box(l + 0.3, 0.2, 0.95, 0.03), '#3f5a5c', 'satin', { x, y: 3.2 }); k.add(box(l + 0.1, 0.16, 0.6, 0.02), '#4e6d6e', 'satin', { x, y: 3.38 }); k.add(box(l, 0.5, 0.62, 0.02), '#8a7a68', 'matte', { x, y: 0.25 }); for (let i = 0; i < 3; i++) { const q = s * (x0 + 1.4 + i * (l - 2.4) / 2); k.add(sphere(0.34, 10, 7), '#ff5a34', 'glow', { x: q, y: 2.45, z: -0.62, sy: 1.1 }); k.add(cyl(0.15, 0.15, 0.08, 8, 0), '#ffc23d', 'satin', { x: q, y: 2.84, z: -0.62 }); } } }, { '#f1e3c6': D.stucco, '#8a7a68': D.concrete });
    const pool = lightPool('#ffc27a', 30, 0.34); pool.position.set(0, 0.1, 6); this.root.add(gate, wall, pool); T.place(this.root, A, 0, 0, 0);
    this._cars(); this._folk();
    this.glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glowTexture(), color: '#fff6e0', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); this.glow.visible = false; this.glow.layers.disable(REFLECT_LAYER); g.scene.add(this.glow); // 照相的闪光
    this.lines = g.dyn.def('home_line', () => lanternLine(w * 2 + 6), 5, { cast: false });
  }
  /** 花车、旱龙船、烤串车：先贴着两边人行道停着，一声喊推出来横成一排。没搬回家的老物件不摆上去 */
  _cars() {
    const g = this.g, home = g.state.d.relics.home, w = g.R.half, own = (r) => { for (const id in r.parts) r.parts[id].visible = !!home[id]; return r.root; }, cart = model('decor_grill')?.root || build((k) => { k.add(box(2.6, 1, 1.4, 0.05), '#d01614', 'paint', { y: 0.7 }); k.add(box(3, 0.1, 1.8, 0.03), '#ffc23a', 'cloth', { y: 2.6 }); for (const s of [-1, 1]) k.add(cyl(0.04, 0.04, 1.8, 6, 0), '#583a2e', 'satin', { x: s * 1.2, y: 1.8 }); });
    // from / to：[离牌坊几米, 横着几米, 车头朝哪]。车头是模型的 +X，路上横着往右开是 π
    const C = (root, from, to, wait) => { root.traverse((o) => { if (o.isMesh) o.receiveShadow = true; }); const b = new THREE.Group(); b.add(root); g.scene.add(b); return { b, from, to, wait, k: 0 }; };
    this.cars = [C(own((this.float = makeRig('float'))), [ROW + 6, -(w + 2.6), Math.PI / 2], [ROW, -4.9, Math.PI], 0), C(own((this.boat = makeRig('boat'))), [ROW + 7, w + 2.4, Math.PI / 2], [ROW + 0.3, 4.4, 0], 0.08), C(cart, [ROW - 1, w + 3, 0], [ROW - 3.1, -0.6, 0], 0.28)]; this._park(0);
  }
  _park(dt) {
    const T = this.g.track; for (const c of this.cars) { if (this.shut > c.wait) c.k = Math.min(1, c.k + dt / 0.85); const e = easeOutCubic(c.k), [s0, x0, y0] = c.from, [s1, x1, y1] = c.to; c.b.visible = this.on; T.place(c.b, this.A + lerp(s0, s1, smooth(clamp(c.k * 1.25, 0, 1))), lerp(x0, x1, e), 0.18 * (1 - e) + Math.abs(Math.sin(c.k * 14)) * 0.09 * (1 - c.k), lerp(y0, y1, smooth(e))); }
  }
  /** 两边的街坊：A−70 起一路站到街里 */
  _folk() {
    const g = this.g, D0 = g.dyn, r = makeRng((g.run.seed ^ 0x40e) >>> 0), w = g.R.half; this.kinds = [['home_r0', () => reacher(0)], ['home_r1', () => reacher(1)], ['home_hat', hatman], ['home_cook', cook]].map(([n, f]) => D0.def(n, f, 20, { cast: false, colors: true })); this.poles = D0.def('home_pole', pole, 44, { cast: false }); this.cops = D0.def('home_cop', giveUp, 8, { cast: false, colors: true });
    this.folk = []; for (let i = 0; i < 38; i++) { const s = this.A - 64 + (i >> 1) * 5.4 + r() * 2.2, sd = i & 1 ? 1 : -1, x = Math.max(this._open(s) + 0.9, 3.4) + 0.5 + r() * 1.3; if (s > this.A - 1.5 && s < this.A + ROW + 4) continue; this.folk.push({ s, x: sd * (s > this.A ? w - 0.6 + r() * 1.6 : x), sd, k: i % 4 === 3 ? 2 + ((i >> 2) & 1) : i & 1, c: COL[i % COL.length], t: r() * 9, v: 0.8 + r() * 0.6 }); }
  }
  /** 路在 s 那儿还剩多宽（半宽） */
  _open(s) { const a = clamp((s - this.A + 70) / 60, 0, 1); return this.g.R.half + 1 - smooth(a) * (this.g.R.half + 1 - HALF); }
  margin(s) { return s > this.A - 70 && s < this.A + 1.5 ? this._open(s) - this.g.R.half : null; }
  leash(p) { const v = this.g.van; return this.on && v.s > this.A - 90 ? Math.min(v.s - 8.5 - v.tail - (p?.aim || 0) * 3, this.A - STAND) : null; }
  stopAt() { return this.on && this.g.van.s > this.A - 40 ? this.A - STAND : null; }
  /** 翻着过来的残骸也留在牌坊外头 */
  fence() { if (!this.passed) return; for (const p of this.g.police.list) { const q = p.hull, over = q.s + q.es - (this.A - 1.2); if (p.gone || over <= 0 || q.s > this.A + 2) continue; p.shift(-over, 0); if (p.mode === 'wreck') { if (p.vs > 0) p.vs *= -0.15; } else p.v = 0; } }
  begin() {
    super.begin(); const g = this.g; g.mult.set('hurt', 'home', 0); g.say.end(); g.say.ribbon(L('快到家了！', 'Almost home!'), L('过了牌坊就安全了', 'Get through the gate and you made it'), { secs: 2.6 }); g.audio.play('whistle2', { vol: 0.7 }); for (const c of this.cars) c.b.visible = true;
    g.audio.loop('drums', 0.6);
  }
  update(dt) {
    const g = this.g, van = g.van, A = this.A; if (!this.on) return; this.t += dt; this._crowd(dt); for (let i = 0; i < 4; i++) g.dyn.put(this.lines, A - 44 + i * 27 + (i > 1 ? 6 : 0), 0, 0);
    if (g.over === 'lose') return; for (const p of g.police.list) if (p.s > A - STAND && p.s > van.s && p.mode !== 'wreck') { p.s = A - STAND; p.v = Math.min(p.v, 3); } // 抢在前头的也过不去
    if (!this.passed) { if (van.s > A + 1.5) { this.passed = true; const sd = van.x < 0 ? -1 : 1; /* 车靠哪边，镜头就去另一边：街就这么宽，离远了才看得见车后头的猫 */ g.win(L('到家了！', 'Home!'), L('警车让全街堵在外头', 'The whole street blocks the cops'), { r: 14, a0: sd * (g.engine.portrait > 1 ? 0.75 : 0.94), w: sd * -0.03, y: 7.2, ty: 3.1 }); g.audio.play('drumroll', { vol: 0.6 }); } this._park(dt); return; }
    this.show += dt; const T = this.show, tail = van.s - van.hl - van.tail; van.v = damp(van.v, 0, 1.05, dt); if (T < SHOW) g.outT = Math.min(g.outT, 2.5); if (T > 1.6 && g.input.btn('action').pressed) { this.show = SHOW; }
    if (tail > A + ROW + 1.4 || T > 1.5) { if (!this.shut) { g.audio.play('heaveho'); g.audio.play('whistle3', { vol: 0.8, delay: 0.1 }); g.floatVan(L('阿龙：推！', 'Long: Push!'), 'gold', 1.5); } this.shut += dt; }
    const c0 = this.cars[2].k; this._park(dt); if (c0 < 1 && this.cars[2].k >= 1) { g.engine.shake(0.35); g.audio.play('land', { vol: 0.8, rate: 0.8 }); g.fx.emit('dust', A + ROW - 1, 0, 0.2, 18, { drag: 0, speed: 6, size: 0.9 }); }
    this.float.anim?.(T, true); this.boat.anim?.(T, true); this._photo(T);
  }
  _photo(T) {
    const g = this.g, m = this.glow, n = T > 2.5 ? Math.floor((T - 2.5) / 0.75) + 1 : 0; if (n > this.n && n < 4) { this.n = n; this.fl = T; g.audio.play('shutter', { vol: 0.8 }); if (n === 1) g.floatVan(L('来，看镜头！', 'Say cheese!'), 'good', 1.2); }
    const a = this.fl ? clamp(1 - (T - this.fl) / 0.22, 0, 1) : 0; m.visible = a > 0.01; if (!m.visible) return; g.track.pos(this.A + ROW + 1.5, (this.n - 2) * 3.4, 2.2, _g); m.position.copy(_g); m.quaternion.copy(g.camera.quaternion); m.scale.setScalar(7 * a + 2); m.material.opacity = a;
  }
  _crowd(dt) {
    const g = this.g, D0 = g.dyn, vs = g.van.s, up = this.passed ? 1.7 : 1; for (const p of this.folk) {
      if (p.s < vs - 34 && !this.passed || p.s > vs + 190) continue; p.t += dt * p.v; const b = Math.abs(Math.sin(p.t * 5.2)) * 0.16 * up, pool = this.kinds[p.k]; p.c.toArray(pool.cull.tint, pool.n * 3); const yaw = -p.sd * 1.45 + Math.sin(p.t * 1.7) * 0.25, y = b + (Math.abs(p.x) > g.R.half + 0.3 ? 0.18 : 0);
      D0.put(pool, p.s, p.x, y, yaw, 0, Math.sin(p.t * 2.6) * 0.06); D0.put(this.poles, p.s, p.x, y, yaw, 0, Math.sin(p.t * 2.6 + 0.6) * 0.09);
    }
    if (this.show < 1.4) return; let n = 0;
    for (const c of g.police.list) {
      if (n >= 6 || c.mode === 'wreck' || c.mode === 'parked' || c.v > 1.5 || c.s < this.A - 34) continue;
      const t = this.show - 1.4 - n * .16, k = clamp((t - .26) / .42,0,1), a = Math.sin(c.yaw), b = Math.cos(c.yaw);
      n += 2; if (t <= 0) continue; c.mesh.far(false); c.mesh.open(clamp(t / .25,0,1)); if (!k) continue;
      for (const s of [-1,1]) {
        const x = s * (c.hw - .33 + k * 1.13), z = c.kind === 'truck' ? .66 : .2, u = clamp((k - .52) / .48,0,1), size = .47 + .53 * u;
        NAVY.toArray(this.cops.cull.tint,this.cops.n * 3); D0.put(this.cops,c.s + b*z - a*x,c.x + a*z + b*x,(c.kind === 'truck' ? .65 : .49) * (1-u),c.yaw + s * .25,0,0,size);
      }
    } // 跨过门槛，站直，举手

  }
}
