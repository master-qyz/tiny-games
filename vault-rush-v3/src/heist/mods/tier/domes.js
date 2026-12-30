// 玻璃升降罩（博物馆三档）：展柜和镇店货上各扣一只罩子，升三秒多、落两秒多，各走各的。柜子自己的玻璃今晚拆了：罩子升着，直接伸手拿，不用切也不用砸。
// 罩沿的颜色说话：绿的能拿，红的等着，要落之前闪白。正拿着的时候落下来就夹手：响一声、手麻半秒多、白拿一趟。
// 铁锤一下砸碎，那只就再也没有罩子。铃一响全部升着，不再落。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { FEEL, TIER } from '../../../data/tune.js';
import { Kit, box, cyl, sphere, torus } from '../../../art/kit.js';
import { geoOf, into } from '../../../art/gpt/index.js';
import { toyInst } from '../../../art/materials.js';
import { only, tint } from '../../../art/retint.js';
import { clamp, damp } from '../../../core/util.js';
import { First, far, hit, point } from './first.js';

const T = TIER.domes, LAP = T.up + T.down, W = 0.98, H = 0.86, LIFT = 1.08, FALL = 0.12, TAP = 0.25, POP = 0.3; // 罩子多宽多高、升多高、落下来几秒；按住多久才算按住（和 interact.js 的 TAP 一样）；盖板翻开后几秒长出来
const _v = new THREE.Vector3(), _m = new THREE.Matrix4(), VERT = `attribute float aR; attribute vec3 aS; varying vec3 vN, vV, vS, vP; varying float vR; void main(){ vR = aR; vS = aS; vP = position; vec4 w = instanceMatrix * vec4(position, 1.), m = modelViewMatrix * w; vN = normalize(normalMatrix * mat3(instanceMatrix) * normal); vV = -m.xyz; gl_Position = projectionMatrix * m; }`;
const FRAG = `varying vec3 vN, vV, vS, vP; varying float vR; void main(){ if (vR > .5) { vec3 c = mix(vec3(.5, .008, .006), vec3(.05, .85, .22), vS.x); gl_FragColor = vec4(mix(c, vec3(2.6, 2.5, 2.2), vS.y), 1.); return; }
  float f = 1. - abs(dot(normalize(vN), normalize(vV))), u = vP.x + vP.z + vP.y * .72, s = smoothstep(.0, .02, u - .12) * smoothstep(.2, .18, u - .12) + .6 * smoothstep(.0, .02, u - .36) * smoothstep(.07, .05, u - .36);
  vec3 c = mix(vec3(.62, .9, .98), vec3(1.), s * .7 + f * .3); gl_FragColor = vec4(c, mix(.3, .13, vS.x) + s * .3 + f * f * .3); }`; // 落着的时候玻璃厚一点，一眼看得出隔着东西

/** 第 t 秒、相位 at 的那只：升着还是落着、还有几秒要变 */
export function domeAt(t, at, { up, down } = T) { const lap = up + down, u = (((t + at) % lap) + lap) % lap; return u < up ? { up: true, left: up - u } : { up: false, left: lap - u }; }

/** 金边：原点在罩子底面正中。定稿只取图上的金框和提环，图上那几片玻璃不要（玻璃是下面的着色器画的，能不能拿全看它的颜色）。初稿四根立边、顶上一圈和提环，背后两根导杆往下伸进柜子里（升起来时撑着它） */
export function domeFrame() {
  const k = new Kit({ ao: 0 }), a = W / 2, raw = geoOf('bigjob_scale', 'dome'); if (raw) { into(k, null, { geo: tint(only(raw, (c, m) => m[1] > 0.5), [['#f5a707', '#f0b234', 'gold'], ['#fec30d', '#ffc84a', 'gold']]), sx: (W + 0.06) / 0.74, sy: (H + 0.03) / 0.69, sz: (W + 0.06) / 0.74 }); for (const s of [-a, a]) { k.add(cyl(0.028, 0.028, LIFT + 0.1, 8, 0), '#d9e2e4', 'chrome', { x: s, y: -(LIFT + 0.1) / 2, z: -a }); for (const z of [-a, a]) k.add(box(0.05, H, 0.05, 0), '#d9992a', 'gold', { x: s, y: H / 2, z }); k.add(box(W, 0.05, 0.05, 0), '#d9992a', 'gold', { y: H - 0.02, z: s }); k.add(box(0.05, 0.05, W, 0), '#d9992a', 'gold', { y: H - 0.02, x: s }); } return k.geometry(); } // 图上的框朝里那几面没画：里头再衬一副细的
  for (const x of [-a, a]) for (const z of [-a, a]) k.add(box(0.05, H, 0.05, 0.012), '#f0b234', 'gold', { x, y: H / 2, z });
  for (const s of [-a, a]) { k.add(box(W, 0.055, 0.055, 0.012), '#f0b234', 'gold', { y: H, z: s }); k.add(box(0.055, 0.055, W, 0.012), '#f0b234', 'gold', { y: H, x: s }); k.add(cyl(0.028, 0.028, LIFT + 0.1, 8, 0), '#d9e2e4', 'chrome', { x: s, y: -(LIFT + 0.1) / 2, z: -a }); }
  for (const r of [0, Math.PI / 2]) k.add(box(W, 0.035, 0.05, 0), '#d9922a', 'brass', { y: H + 0.01, ry: r }); k.add(cyl(0.1, 0.13, 0.06, 16, 0.015), '#f0b234', 'gold', { y: H + 0.05 }); k.add(torus(0.075, 0.022, 8, 18), '#ffe6a0', 'gold', { y: H + 0.15 }); k.add(sphere(0.03, 8, 6), '#c8261c', 'gloss', { y: H + 0.24 }); return k.geometry();
}
/** 玻璃五面加罩沿那一圈会变色的灯条（aR = 1）。几何自己拼：面少，还要带记号 */
function paneGeo() {
  const P = [], N = [], R = [], I = [], a = W / 2 - 0.01, b = W / 2 + 0.035, quad = (vs, n, r) => { const k = P.length / 3; for (const v of vs) { P.push(...v); N.push(...n); R.push(r); } I.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  for (let i = 0; i < 4; i++) { const c = Math.round(Math.cos((i * Math.PI) / 2)), s = Math.round(Math.sin((i * Math.PI) / 2)), at = (x, y, z) => [x * c + z * s, y, -x * s + z * c], n = [s, 0, c]; quad([at(-a, 0.06, a), at(a, 0.06, a), at(a, H, a), at(-a, H, a)], n, 0); quad([at(-b, -0.02, b), at(b, -0.02, b), at(b, 0.07, b), at(-b, 0.07, b)], n, 1); quad([at(-b, 0.07, b), at(b, 0.07, b), at(a - 0.05, 0.07, a - 0.05), at(-a + 0.05, 0.07, a - 0.05)], [0, 1, 0], 1); }
  quad([[-a, H, a], [a, H, a], [a, H, -a], [-a, H, -a]], [0, 1, 0], 0);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(R, 1)); g.setIndex(I); return g;
}

export default class Domes {
  static order = 300;
  constructor(S) { this.S = S; this.t = 0; this.park = false; this.list = []; this.by = new Map(); this.busy = null; this.n = { pinch: 0, took: 0, quick: 0, smash: 0 }; this.first = new First(S, 'domes', { ic: 'gem', near: 3.4, sec: 2, at: () => point(S, this.list.filter((m) => !m.over), () => 3.1) }); }
  build() {
    const S = this.S, V = S.level, T0 = V.trophy, all = V.cases.map((c) => ({ c, x: c.x, z: c.z, y: c.top.y - 0.02 })); if (T0) all.push({ trophy: T0, x: T0.x, z: T0.z, y: T0.top.y }); const n = all.length; if (!n) return;
    this.list = all.map((o, i) => ({ ...o, i, at: LAP * ((i + S.rng() * 0.4) / n), up: true, left: 9, k: 1, glow: 0, show: 1, room: S.areas.under(o.x, o.z), broke: false, over: false, t: null })); // 相位匀着错开：站在屋里，总有一只正升着
    for (const m of this.list) if (m.c) { const u = m.c.obj; for (const o of u.children.slice(0, 3)) o.visible = false; } // 柜子自己的框、玻璃、反光
    for (const t of S.interact.list) { const m = this.list.find((q) => (t.kind === 'case' && t.c === q.c && q.c) || (t.kind === 'trophy' && q.trophy)); if (m) { m.t = t; if (m.c) t.liftOpen = () => this._take(m); this.by.set(t, m); if (m.trophy) m.brk = () => this._hack(m); } }
    this.frame = new THREE.InstancedMesh(domeFrame(), toyInst, n); const g = paneGeo(); this.aS = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aS', this.aS);
    this.glass = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide }), n); this.glass.renderOrder = 3; for (const o of [this.frame, this.glass]) { o.frustumCulled = false; o.userData.solo = true; o.name = 'tier:domes'; S.scene.add(o); } this.frame.castShadow = true; for (const m of this.list) this._put(m);
  }
  start() { this.ham = this.S.mods.list.find((q) => q.id === 'kit/hammer'); this.first.start(); }
  _put(m) { const s = m.broke ? 0 : m.show, y = m.y + LIFT * m.k; _m.makeScale(s, s, s).setPosition(m.x, s ? y : -9, m.z); this.frame.setMatrixAt(m.i, _m); this.glass.setMatrixAt(m.i, _m); this.aS.setXYZ(m.i, m.up ? 1 : 0, m.glow, 0); this.frame.instanceMatrix.needsUpdate = this.glass.instanceMatrix.needsUpdate = this.aS.needsUpdate = true; }

  update(dt) {
    const S = this.S; this.first.update(dt); if (this.busy) this._numb(dt); if (S.phase === 'play' && !this.park) this.t += dt;
    for (const m of this.list) {
      if (m.broke) continue; const was = m.up, q = domeAt(this.t, m.at); if (!m.over && (m.c ? m.c.done : m.trophy.taken)) this._gone(m); if (m.broke) continue;
      m.up = m.over || this.park || q.up; if (m.t) m.t.shut = !m.up; m.left = m.over || this.park ? 9 : q.left; if (was && !m.up) this._fall(m); else if (!was && m.up) this._rise(m);
      const show = m.room?.hid && !m.room.go ? 0 : Math.min(1, m.show + dt / POP), k = clamp(m.k + (m.up ? dt / 0.28 : -dt / FALL), 0, 1), glow = m.up && m.left < T.warn ? (m.left % 0.2 > 0.1 ? 1 : 0.15) : damp(m.glow, 0, 9, dt); if (m.trophy) this._soft(m);
      if (show !== m.show || k !== m.k || glow !== m.glow || was !== m.up) { m.show = show; m.k = k; m.glow = glow < 0.01 ? 0 : glow; this._put(m); }
      if (m.up && m.left < T.warn && !m.tick) { m.tick = true; this._sound(m, 'tick', 1.5, 1); }
    }
  }
  /** 镇店货的罩子落着才砸得动。锤子已经抡起来了就别收回：半路升上去也照样砸中 */
  _soft(m) { const I = this.S.interact; if (!m.up) m.t.break = m.brk; else if (m.t.break && I.spec?.t !== m.t && !this.ham?.fall) m.t.break = undefined; }
  _sound(m, name, rate, vol) { const v = m.show ? 1 - far(this.S, m) / 9 : 0; if (v > 0) this.S.audio.play(name, { rate, vol: v * vol }); }
  _rise(m) { this._sound(m, 'domeup', 1, 0.8); }
  _fall(m) {
    const S = this.S, I = S.interact; m.tick = false; this._sound(m, 'domedown', 1, 0.8); const mine = (I.active === m.t && m.t.prog > 0) || (I.spec?.t === m.t && I.spec.held >= TAP); if (!mine || S.player.grab) return;
    I.active = I.spec = null; m.t.prog = 0; this.n.pinch++; const P = S.player, a = Math.atan2(m.x - P.pos.x, m.z - P.pos.z); S.cancelBusy(); this.busy = P.busy = { lock: true, stay: true, yaw: a, action: 'wave', left: T.pinch, cancel: () => { this.busy = null; } }; P.vx = P.vz = 0;
    S.audio.play('slap'); S.audio.play('clank', { rate: 1.3 }); S.engine.shake(0.3); S.hud.hurt(); S.fx.emit('star', _v.set((m.x + P.pos.x) / 2, 1.2, (m.z + P.pos.z) / 2), 10, { speed: 2.6, up: 2 }); S.noise(T.sec, L('夹住手了！', 'Pinched!'), m, 'dome'); hit(S, this.first, 'domes', { sec: T.sec });
  }
  /** 手麻着，站在原地甩两下 */
  _numb(dt) { const b = this.busy, P = this.S.player; if (P.busy !== b) { this.busy = null; return; } if ((b.left -= dt) <= 0) { P.busy = null; this.busy = null; } }
  /** 东西没了：砸碎的连罩子一起碎，拿走的罩子就停在上头 */
  _gone(m) { if (m.c && m.c.obj.userData.state === 'broken') this._crash(m); else { m.over = true; if (m.trophy) this.first.done(); } }
  _crash(m) { m.broke = true; if (m.trophy) m.t.break = undefined; /* 不然带着锤子就只剩“再砸一锤”，抱不走了 */ this.n.smash++; this._put(m); this.S.fx.emit('glass', _v.set(m.x, m.y + 0.5 + LIFT * m.k, m.z), 26, { speed: 4.5, up: 3.6 }); }

  // ---------------------------------------------------------------- 手
  prompt(t) {
    const m = this.by.get(t); if (m) t.shut = !m.up && !m.broke && !m.over; /* 扣着的时候捆货绳也够不着 */ if (!m || m.broke || m.over || t.rd !== 1) return; const S = this.S; if (m.c && S.tut) S.tut.cool = Math.max(S.tut.cool || 0, S.t + 0.3); /* “按住切、点按砸”那张讲解卡今晚说的不对：没有玻璃可切 */ if (m.up) { if (m.c) { t.mode = 'hold'; t.verb = L('趁现在拿', 'Grab it now'); t.sub = this.park ? '' : L('绿灯能拿，闪白就缩手', 'Green: take it. White: hands off'); t.tap = ''; } return; }
    t.rd = 2; t.mode = 'hold'; t.verb = L('等它升起来', 'Wait for it'); t.sub = ''; t.denied = null;
  }
  /** 展柜：罩子升着就是按住伸手拿，不走切割和砸那一套 */
  hold(t) {
    const m = t && this.by.get(t), P = this.S.player; if (!m?.c || m.broke || m.over || !m.up || t.rd !== 1 || P.held) return null; return (m.q ||= { sec: FEEL.art, ic: 'gem', touch: L('拿', 'Grab'), verb: L('趁现在拿', 'Grab it now'), done: () => this._take(m) });
  }
  press(t) { const m = t && this.by.get(t); if (!m?.c || m.broke || m.over || t.rd !== 1) return false; this.S.hud?.nudgeHold(); return true; } // 点一下不算砸：没有玻璃可砸
  _take(m) { const S = this.S; if (!m.up || m.c.done) return; this.n.took++; const quick = m.left < T.warn; S.crack._grab(m.c, 0.05, 'hand'); m.over = true; if (quick) { this.n.quick++; S.floatP(L('手真快！', 'Quick paws!'), 'good', 1.2); S.audio.play('nearmiss', { vol: 0.6 }); } hit(S, this.first, 'domes', { win: true }); }
  /** 镇店货的罩子落着：铁锤砸得开（展柜走锤子自己那一套） */
  _hack(m) { if (m.broke) return false; const S = this.S; S.audio.play('smash'); S.audio.play('glass'); this._crash(m); S.floatP(L('罩子没了！', 'No more cover!'), 'good', 1.15); return true; }
  alarm() { this.first.end(); this.park = true; }
  leave() { this.first.end(); }
}
