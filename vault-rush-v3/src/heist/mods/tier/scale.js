// 黄金地秤（储备库三档）：大厅左右两个口里面各铺一块金秤板，身上太重踩上去就响，还多叫来一个保安。
// 墙上两只大圆表，走近了指针就跟着你身上的分量转，转进红格就是太重。旁边架子上一共四块配重，搬下来一块，红格就少一格。
// 数：金条一根 10，金币袋 12，钞票垛 90，巨像 260；上限 100，四块全搬下来是 260，正好放巨像过去。伙计、保安、扔在上面的东西都不算。
// 站着不动只响一次，走下去四秒后再上才算下一次。铃响以后停用；大活那几晚例外，照样响。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { LOOT } from '../../../data/loot.js';
import { RULE, TIER } from '../../../data/tune.js';
import { TIERS } from '../../../data/spots.js';
import { geoOf, into } from '../../../art/gpt/index.js';
import { cachedMesh, box, cyl, taper, torus } from '../../../art/kit.js';
import { fine, moved, only, tint } from '../../../art/retint.js';
import { clamp, damp } from '../../../core/util.js';
import { rectOf } from '../../rooms/areas.js';
import { First, far, hit } from './first.js';

const T = TIER.scale, R = RULE.scale, FULL = T.limit + T.step * (T.n + 1), SWEEP = 4.4, SINK = 0.04, INK = '#2a2226', GOLD = '#ffc23a'; // 表盘走满是多重；指针从头到尾转多少；踩上去沉多深
const _v = new THREE.Vector3(), _p = { x: 0, z: 0 };

/** 搬走 n 块配重以后能过多重 */
export const limitOf = (n) => T.limit + T.step * n;
/** 指针、红格在表盘上的角度：0 在左下，走满在右下。正着转是逆时针，所以越重越小 */
export const dialAt = (w) => SWEEP / 2 - SWEEP * clamp(w / FULL, 0, 1.04);

// 定稿（bigjob_scale、bigjob_smalls 的 weight）：图上的金偏橘，换成全场那种金；没有模型文件就画各自的初稿
const TONE = [['#f5a707', GOLD, 'gold'], ['#fec30d', '#ffd15c', 'gold'], ['#f0ae29', '#ffd15c', 'gold'], ['#a05c26', INK, 'satin'], ['#fcd302', '#ffd23f', 'paint'], ['#fddfa9', '#fff6e2', 'satin'], ['#ef351b', '#1d1416', 'gloss'], ['#e8961e', '#f0ab2c', 'gold']], part = (n, id = 'bigjob_scale') => { const g = geoOf(id, n); return g && tint(g, TONE); };
/** 只拉中间，四个角原样：一块小板子铺满整个门口 */
const slice = (w, d) => (p) => { const f = (v, half, to) => (Math.abs(v) > half - 0.36 ? Math.sign(v) * (Math.abs(v) - half + to) : v * ((to - 0.36) / (half - 0.36))); p.x = f(p.x, 0.9, w / 2); p.z = f(p.z, 0.75, d / 2); p.y *= 0.75; };
/** 秤板：原点在底面正中，厚 0.09。初稿是四角圆铆钉，两头斜条边，中间压着防滑的菱格 */
export const scalePlate = (w, d) => cachedMesh(`tier_scale_${w.toFixed(2)}_${d.toFixed(2)}`, (k) => {
  const g = part('scale'); if (g) { into(k, null, { geo: moved(g, slice(w, d)) }); const n = Math.floor((w - 1.4) / 0.62); for (let i = 0; i < n; i++) for (const q of [-0.22, 0.22]) k.add(box(0.2, 0.01, 0.2, 0), '#c98a1e', 'gold', { x: (i - (n - 1) / 2) * 0.62, y: 0.076, z: q + (i & 1 ? 0.06 : -0.06), ry: Math.PI / 4, ao: 0 }); return; } // 中间那片大平板压上防滑的菱格
  k.add(box(w, 0.075, d, 0.03), '#e9a52a', 'gold', { y: 0.0375 }); k.add(box(w - 0.5, 0.02, d - 0.3, 0), '#ffd15c', 'gold', { y: 0.08 }); for (const s of [-1, 1]) { k.add(box(w - 0.1, 0.018, 0.07, 0), INK, 'metal', { y: 0.078, z: s * (d / 2 - 0.1), ao: 0 }); for (let i = 0; i < 4; i++) k.add(box(0.05, 0.02, d - 0.34, 0), i & 1 ? '#c8261c' : '#fff3d8', 'satin', { x: s * (w / 2 - 0.045 - i * 0.05), y: 0.079, ao: 0 }); for (const q of [-1, 1]) k.add(taper(0.12, 0.04, 0.12, 0.07, 0.07, 0), '#fff0c0', 'brass', { x: s * (w / 2 - 0.3), z: q * (d / 2 - 0.1), y: 0.095 }); }
  const n = Math.floor((w - 1.1) / 0.6); for (let i = 0; i < n; i++) for (const q of [-0.3, 0, 0.3]) k.add(box(0.2, 0.012, 0.2, 0), '#c98a1e', 'gold', { x: (i - (n - 1) / 2) * 0.6, y: 0.092, z: q + (i & 1 ? 0.07 : -0.07), ry: Math.PI / 4, ao: 0 });
}, { cast: false });
/** 秤板底下那圈深色的框，平着地面不动 */
export const scaleFrame = (w, d) => cachedMesh(`tier_scalef_${w.toFixed(2)}_${d.toFixed(2)}`, (k) => { k.add(box(w + 0.16, 0.03, d + 0.16, 0.01), '#3a2a22', 'metal', { y: 0.014 }); }, { cast: false });
/** 大圆表：直径 1.1，正面朝 +Z，原点在表盘正中的背面。指针和红格另外给，都绕这个原点转 */
export const scaleDial = () => cachedMesh('tier_dial', (k) => {
  const f = { rx: Math.PI / 2 }, raw = geoOf('bigjob_scale', 'dial'), g = raw && tint(only(raw, (c, m, [, , z]) => m[1] > 0.5 || (c[1] > c[0] * 0.3 && z > -0.05)), TONE); if (g) into(k, null, { geo: g, y: -0.55, z: 0.09 }); // 图上画死的那道红弧不要：红格有几格是活的
  else { k.add(cyl(0.55, 0.55, 0.1, 24, 0), '#d9922a', 'gold', { z: 0.05, ...f }); k.add(cyl(0.465, 0.465, 0.02, 24, 0), '#fff6e2', 'satin', { z: 0.105, ...f }); k.add(torus(0.5, 0.045, 6, 24), GOLD, 'gold', { z: 0.1 }); k.add(box(0.5, 0.1, 0.12, 0), '#b06a24', 'brass', { y: -0.52, z: 0.05 }); }
  for (let i = 0; i <= T.n + 1 + 2; i++) { const a = dialAt((FULL * i) / (T.n + 3)); k.add(box(0.03, 0.085, 0.012, 0), INK, 'matte', { x: -Math.sin(a) * 0.4, y: Math.cos(a) * 0.4, rz: a, z: 0.118, ao: 0 }); }
}, { cast: false });
export const scaleNeedle = () => cachedMesh('tier_needle', (k) => { const g = part('needle'); if (g) { const a = 0.845, c = Math.cos(a), n = Math.sin(a); into(k, null, { geo: moved(g, (p) => { const x = p.x, y = p.y + 0.04; p.x = x * c - y * n; p.y = x * n + y * c; p.z += 0.245; }) }); return; } /* 图上的针斜着，扶正了 0 度才朝上 */ k.add(taper(0.075, 0.42, 0.02, 0.018, 0.02, 0), '#1d1416', 'gloss', { y: 0.17, z: 0.135, ao: 0 }); k.add(box(0.07, 0.12, 0.022, 0), '#1d1416', 'gloss', { y: -0.08, z: 0.135, ao: 0 }); k.add(cyl(0.065, 0.065, 0.05, 10, 0), GOLD, 'gold', { z: 0.145, rx: Math.PI / 2 }); }, { cast: false });
/** 一格红：从 a 往 b 转过去的一段弧（角度照 dialAt） */
export const scaleRed = (a, b) => cachedMesh(`tier_red_${a.toFixed(2)}`, (k) => { const n = 4; for (let i = 0; i < n; i++) { const u = a + ((b - a) * (i + 0.5)) / n; k.add(box(Math.abs(b - a) * 0.36 / n + 0.012, 0.14, 0.012, 0), '#e4261a', [0.3, 0, 0.5], { x: -Math.sin(u) * 0.36, y: Math.cos(u) * 0.36, rz: u, z: 0.116, ao: 0 }); } }, { cast: false });
/** 配重架和一块配重（0.3 × 0.35，顶上一只提环）。块的原点在底面正中 */
export const weightRack = () => cachedMesh('tier_rack', (k) => { k.add(box(0.92, 0.09, 0.56, 0.02), '#3a2a22', 'polished', { y: 0.045 }); k.add(box(0.96, 0.06, 0.6, 0), '#7a3320', 'polished', { y: 0.5 }); for (const s of [-1, 1]) { k.add(box(0.08, 0.44, 0.44, 0.015), '#d99a2b', 'brass', { x: s * 0.36, y: 0.28 }); k.add(box(0.36, 0.015, 0.36, 0), '#1d4a4a', 'velvet', { x: s * 0.22, y: 0.535, ao: 0 }); } });
export const weightBlock = () => cachedMesh('tier_weight', (k) => { const g = part('weight', 'bigjob_smalls'); if (g) return void into(k, null, { geo: g }); k.add(box(0.3, 0.2, 0.3, 0.035), '#f0ab2c', 'gold', { y: 0.1 }); k.add(taper(0.27, 0.07, 0.27, 0.16, 0.16, 0.01), '#ffd15c', 'gold', { y: 0.235 }); k.add(torus(0.055, 0.018, 5, 9), '#fff0c0', 'brass', { y: 0.31 }); });

export default class Scale {
  static order = 300;
  constructor(S) { this.S = S; this.off = false; this.w = 0; this.gone = 0; this.gap = 0; this.list = []; this.racks = []; this.dials = []; this.n = { rings: 0, over: 0, off: 0 }; this.first = new First(S, 'scale', { ic: 'gold', near: 4.4, sec: 2, at: () => { let b = null; for (const p of this.list) if (!b || far(S, p) < far(S, b)) b = p; return b && { x: b.x, z: b.z, y: 1.9 }; } }); }
  get limit() { return limitOf(this.gone); }
  build() {
    const S = this.S, G = S.grid, t = (S.level.map.tiers || TIERS[S.run.map]).scale, wall = G.Z(9) + 0.35;
    this.list = t.rects.map((r) => { const q = rectOf(G, r), w = q.x1 - q.x0, d = q.z1 - q.z0, p = { ...q, x: (q.x0 + q.x1) / 2, z: (q.z0 + q.z1) / 2, armed: true, away: 9, warn: false, k: 0 }, f = scaleFrame(w, d); f.position.set(p.x, 0, p.z); p.o = scalePlate(w, d); p.o.position.set(p.x, 0, p.z); S.scene.add(f, p.o); return p; });
    this.racks = t.at.map(([cx, cz], i) => {
      const x = G.X(cx), z = G.Z(cz), o = weightRack(), k = { x, z, i, left: T.n / t.at.length, blocks: [] }; o.position.set(x, 0, z); S.scene.add(o); G.solidBox(x - 0.46, z - 0.28, x + 0.46, z + 0.28, { tag: 'prop', h: 0.8 });
      for (let j = 0; j < k.left; j++) { const b = weightBlock(); b.position.set(x + (j - (k.left - 1) / 2) * 0.44, 0.54, z); S.scene.add(b); k.blocks.push({ o: b, t: -1, y: 0.54, x0: b.position.x }); } this._target(k); this._dial(x, wall); return k;
    });
  }
  /** 挂在架子背后的墙上，往镜头这边仰一点。头几格白的，从上限那一格起是红的 */
  _dial(x, z) {
    const g = new THREE.Group(), face = scaleDial(), needle = scaleNeedle(), reds = []; for (let i = 0; i <= T.n; i++) reds.push(scaleRed(dialAt(limitOf(i)), dialAt(limitOf(i + 1)))); // 最后一格一直红着：再搬也没有了
    g.position.set(x, 1.3, z + 0.02); g.rotation.x = -0.42; g.add(face, needle, ...reds); needle.rotation.z = dialAt(0); this.S.scene.add(g); this.dials.push({ g, needle, reds, x, z, shake: 0 });
  }
  start() { this.first.start(); }

  // ---------------------------------------------------------------- 多重
  /** 身上的：背包、怀里、肩上，加上手里推着的整件 */
  _mine() { const P = this.S.player, p = P.held?.p; return P.heft() + (p ? p.heft ?? LOOT[p.type]?.heft ?? 0 : 0); }
  _on(p, o, r = 0) { return o.x > p.x0 - r && o.x < p.x1 + r && o.z > p.z0 - r && o.z < p.z1 + r; }
  /** 这块板上压着多重。拖着走的巨像自己算自己的 */
  _load(p) { const S = this.S, P = S.player, h = P.held?.p; let w = this._on(p, P.pos) || (h && this._on(p, h, h.r * 0.4)) ? this.w0 : 0; for (const d of S.heavy.drag) if (this._on(p, d.s, 0.3)) w += LOOT.statue.heft; return w; }

  update(dt) {
    const S = this.S; this.first.update(dt); const live = !this.off && S.phase === 'play', lim = this.limit; this.gap = Math.max(0, this.gap - dt); this.w0 = this._mine(); let near = false;
    for (const p of this.list) {
      const w = S.phase === 'play' ? this._load(p) : 0, on = w > 0 || this._on(p, S.player.pos); p.away = on ? 0 : p.away + dt; if (p.away >= R.again) p.armed = true; if (on) p.k = Math.min(1, p.k + dt * 9); else p.k = Math.max(0, p.k - dt * 5); p.o.position.y = -SINK * p.k;
      const d = this._gap(p); if (d < R.dialR) near = true;
      if (live && w > lim && p.armed && !(this.gap > 0) && !S.player.grab) this._ring(p); else if (live && !on && p.armed && d < 1.7 && this.w0 > lim && !S.player.grab) this._warn(p); else if (d > R.dialR || this.w0 <= lim) p.warn = false;
      if (!this.off) this._pass(p, on, w, lim);
    }
    for (const k of this.racks) { if (far(S, k) < R.dialR) near = true; for (const b of k.blocks) if (b.t >= 0 && b.t < 1) this._drop(k, b, dt); }
    this.w = damp(this.w, this.off ? 0 : near ? this.w0 + this._drag() : 0, 5, dt); for (const q of this.dials) { q.shake = Math.max(0, q.shake - dt * 1.4); q.needle.rotation.z = dialAt(this.w) + Math.sin(S.t * 46) * 0.09 * q.shake + (near && !this.off ? Math.sin(S.t * 9) * 0.012 : 0); q.reds.forEach((o, i) => { o.visible = i >= this.gone; }); }
  }
  /** 拖到秤跟前的巨像也算到指针里：人先过去了，表得看得出它过不过得来 */
  _drag() { let w = 0; for (const d of this.S.heavy.drag) if (this.list.some((p) => this._on(p, d.s, 2.5))) w = LOOT.statue.heft; return w; }
  _gap(p) { const P = this.S.player.pos; return Math.hypot(Math.max(p.x0 - P.x, 0, P.x - p.x1), Math.max(p.z0 - P.z, 0, P.z - p.z1)); }
  /** 还没踩上去，先说一声 */
  _warn(p) { if (p.warn) return; p.warn = true; this.n.over++; const S = this.S; S.floatP(L('太重，踩上去会响', 'Too heavy. It will ring'), 'bad', 1.1); S.audio.play('deny', { vol: 0.6 }); }
  /** 搬过配重、扛着比原来上限还重的东西稳稳过去了：夸一句 */
  _pass(p, on, w, lim) { if (on) p.max = Math.max(p.max || 0, w); else { if (p.max > T.limit && p.max <= lim && this.S.phase === 'play') { this.S.floatP(L('一声没响！', 'Not a peep!'), 'good', 1.2); this.S.audio.play('stepdone', { vol: 0.8 }); hit(this.S, this.first, 'scale', { win: true }); } p.max = 0; } }
  _ring(p) {
    const S = this.S, P = S.player.pos, d = S.heavy.drag.find((q) => this._on(p, q.s, 0.3)), at = this._on(p, P) || !d ? P : d.s; p.armed = false; p.warn = true; p.max = -1e9; this.gap = RULE.gap; this.n.rings++; for (const q of this.dials) q.shake = 1;
    S.audio.play('scalebell'); S.audio.play('clank', { rate: 0.7 }); S.engine.shake(0.4); S.hud.hurt(); S.fx.emit('spark', _v.set(at.x, 0.2, at.z), 18, { speed: 3.6, up: 2.8, color: '#ffcf5a' });
    _p.x = at.x; _p.z = at.z; S.noise(T.sec, L('太重了！', 'Too heavy!'), _p, 'scale'); S.guards.call(1, 'scale'); hit(S, this.first, 'scale', { sec: T.sec });
  }

  // ---------------------------------------------------------------- 配重
  _target(k) {
    const S = this.S, P = S.player; S.interact.add({
      x: k.x, z: k.z, y: 1.55, r: 1.35, kind: 'weight', mode: 'hold', ic: 'gold', touch: L('搬配重', 'Lift'), verb: L('搬下一块配重', 'Lift a weight off'), sub: L('红格少一格', 'The red zone shrinks'), val: 0,
      ready: (t) => { if (this.off || !k.left) return 0; if (P.held && P.held.kind !== 'hook') return S.interact.busy(t, 0); t.busy = false; t.verb = L('搬下一块配重', 'Lift a weight off'); t.sub = L(`红格少一格，还剩 ${T.n - this.gone} 块`, `The red zone shrinks. ${T.n - this.gone} left`); return 1; },
      down: (t) => { t.prog = 0; }, up: (t) => { t.prog = 0; }, hold: (t, dt) => { t.prog = (t.prog || 0) + (dt * S.mult.get('act')) / R.take; P.act('grab', 0.1); if (t.prog >= 1) { t.prog = 0; this.lift(k); } },
    });
  }
  /** 搬下来一块：滚到架子边上，红格少一格 */
  lift(k) { if (!k.left || this.off) return false; const S = this.S; k.left--; this.gone++; this.n.off++; const b = k.blocks[k.left]; b.t = 0; S.interact.got = true; S.audio.play('gold'); S.floatP(L('能过更重的了', 'It takes more now'), 'good', 1.1); for (const p of this.list) p.warn = false; for (const q of this.dials) q.shake = 0.5; return true; }
  _drop(k, b, dt) { b.t = Math.min(1, b.t + dt * 2.6); const u = b.t, s = b.x0 < k.x ? -1 : 1; b.o.position.set(b.x0 + s * 0.48 * u, 0.54 * (1 - u * u) + Math.sin(u * Math.PI) * 0.35, k.z + 0.1 * u); if (u >= 1) { this.S.audio.play('land', { vol: 0.7, rate: 1.2 }); this.S.fx.emit('dust', _v.copy(b.o.position), 5, { speed: 1.2, up: 0.5 }); } }
  /** 铃响了，秤也断了电。大活那几晚它单独接着电 */
  alarm() { this.first.end(); if (!this.S.run.plan.big) this.off = true; }
  leave() { this.first.end(); }
}
