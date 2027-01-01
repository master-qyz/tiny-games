// 瞄准画在场上的样子：目标身上的靶圈、收拢的蓄力圈、人到目标的抛物线、靶圈上的一句话（按哪个键 / 再近几米 / 隔着墙），还有光标准星。
// 所有东西开场前就建好、藏着跟一帧（S.warm），扛起钱袋那一刻不会卡。
import * as THREE from 'three';
import { L } from '../../i18n.js';
import { h, clamp, damp } from '../../core/util.js';
import { key } from '../../core/keys.js';
import { ART } from '../../ui/keyArt.js';
import { icon } from '../../ui/icons.js';
import { TOSS } from '../../data/tune/toss.js';
import { G } from './arc.js';
import './toss.css';

const _m = new THREE.Matrix4(), _w = new THREE.Vector3(), _p = {}, GOLD = '#ffc23d', DIM = '#a79f92', PALE = '#fff3d2', DOTS = 18;
/** 靶子：一圈粗的、四条朝里的短杠，中间空着看得见人，都带深色描边。白的跟着颜色染，黑边不染，亮地板、暗地毯上都看得清 */
function target() {
  const pos = [], col = [], tri = (a, b, c, k) => { for (const p of [a, b, c]) { pos.push(p[0], p[1], 0); col.push(k, k, k); } }, at = (r, a) => [Math.cos(a) * r, Math.sin(a) * r];
  const ring = (r0, r1, k, n = 56) => { for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832; tri(at(r0, a), at(r1, a), at(r1, b), k); tri(at(r0, a), at(r1, b), at(r0, b), k); } };
  const bar = (r0, r1, w, k) => { for (let i = 0; i < 4; i++) { const a = i * 1.5708, c = Math.cos(a), s = Math.sin(a), q = (r, y) => [c * r - s * y, s * r + c * y]; tri(q(r0, -w), q(r1, -w), q(r1, w), k); tri(q(r0, -w), q(r1, w), q(r0, w), k); } };
  ring(0.8, 1.04, 0.02); bar(0.54, 1.24, 0.095, 0.02); ring(0.845, 0.995, 1); bar(0.585, 1.195, 0.052, 1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
}

export class View {
  constructor(S) {
    this.S = S; const g = (this.root = new THREE.Group()), flat = (o) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, fog: false, ...o });
    this.dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.095, 8, 6), new THREE.MeshBasicMaterial({ color: PALE, transparent: true, depthWrite: false, depthTest: false, fog: false }), DOTS); this.dots.frustumCulled = false;
    this.rim = new THREE.InstancedMesh(new THREE.SphereGeometry(0.135, 8, 6), new THREE.MeshBasicMaterial({ color: '#2a120c', transparent: true, depthWrite: false, depthTest: false, fog: false }), DOTS); this.rim.instanceMatrix = this.dots.instanceMatrix; this.rim.frustumCulled = false; // 点子外面那圈深色：浅地板上也看得见
    this.face = new THREE.Mesh(target(), flat({ vertexColors: true })); this.cue = new THREE.Mesh(new THREE.RingGeometry(0.93, 1.03, 56), flat({ color: PALE }));
    this.ring = new THREE.Group(); this.ring.add(this.face, this.cue); // 大手套往前抛镇店货时会把 ring 藏起来，画它自己的接球圈
    this.pop = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 56), flat({ color: GOLD })); this.pop.visible = false; this.pop.renderOrder = 31; this.popT = 0;
    for (const o of [this.dots, this.face, this.cue]) o.renderOrder = 30; this.rim.renderOrder = 29; g.add(this.rim, this.dots, this.ring); g.visible = false; S.scene.add(g, this.pop); S.warm.push(g, this.pop);
    this.a = 0; this.k = 0; this.px = this.py = this.r = 0; this.sx = this.sy = this.sz = 0; this.tag = null; this.said = ''; this.told = 0; this.shown = false; this.mode = '';
  }
  hide() { if (!this.shown) return; this.shown = this.root.visible = false; this.a = 0; if (this.tag) this.tag.hidden = true; this.S.input.setAim(''); this.S.input.setWheel(false); }
  /**
   * 每帧画一遍。q 目标（没有就是 null）；o v 出手的位置和初速度；land 落点；live 抛键正按着；power 蓄了几成；hot 眼下松手算空心
   */
  draw(dt, { q, o, v, land, live, power, hot, by }) {
    const S = this.S, t = S.t, ok = !!q && (q.ok || q.need > 0), I = S.input; if (!this.shown) { this.sx = land.x; this.sy = land.y; this.sz = land.z; this.k = 0; } this.shown = this.root.visible = true; this.a = damp(this.a, live ? 1 : ok ? 0.72 : 0.38, 14, dt);
    // 抛物线：没按键时淡淡一条，蓄力时亮起来，点子往目标那头流
    const n = DOTS, ph = (t * (live ? 1.9 : 0.8)) % 1, s = live ? 1.1 : 0.8; for (let i = 0; i < n; i++) { const u = ((i + ph) / n) * v.T, k = s * Math.min(1, (i + ph) / 2.5); _m.makeScale(k, k, k).setPosition(o.x + v.x * u, o.y + v.y * u - 0.5 * G * u * u, o.z + v.z * u + 0.5 * v.az * u * u); this.dots.setMatrixAt(i, _m); }
    this.dots.instanceMatrix.needsUpdate = true; this.dots.material.opacity = this.a; this.rim.material.opacity = this.a * 0.62; this.dots.material.color.set(ok ? GOLD : PALE);
    // 靶圈：换目标时一下子跳过去再弹稳，目标自己走动就跟着；一直正对镜头，不会被车门、人挡住
    const x = q ? q.x : land.x, y = q ? q.y : 0.06, z = q ? q.z + (q.kind === 'van' ? 0.45 : 0) : land.z, far = Math.hypot(x - this.sx, z - this.sz), id = q ? q.kind + q.why : 'free'; if (far > 0.8 || id !== this.mode) { this.k = 0; if (ok && this.mode && far > 0.8) S.audio.play('hover', { vol: 0.35, rate: 1.25 }); this.mode = id; }
    const e = 1 - Math.exp(-26 * dt); this.sx += (x - this.sx) * e; this.sy += (y - this.sy) * e; this.sz += (z - this.sz) * e; this.k = damp(this.k, 1, 13, dt); const R = this.ring, M = this.face.material;
    const big = (q ? (q.kind === 'van' ? 1.02 : q.kind === 'cop' ? 0.92 : 0.8) : 0.5) * (1.55 - 0.55 * this.k) * (1 + Math.sin(t * (live ? 13 : 5)) * (ok ? 0.05 : 0.015)); R.scale.setScalar(big); R.position.set(this.sx, this.sy, this.sz); if (q) this._safe(R.position, big);
    if (q) { R.quaternion.copy(S.camera.quaternion); this.face.rotation.z = ok ? t * (live ? 1.6 : 0.5) : 0; } else { R.rotation.set(-Math.PI / 2, 0, 0); this.face.rotation.z = t * 0.6; }
    M.color.set(hot ? '#fffbe0' : ok ? GOLD : q ? DIM : PALE); M.opacity = live ? 1 : ok ? 0.92 : q ? 0.72 : 0.5;
    const c = this.cue; c.visible = live && !!spare(q); if (c.visible) { const u = clamp(power, 0, 1); c.scale.setScalar(hot ? 1.06 + Math.sin(t * 60) * 0.05 : 1 + (1 - u) * 1.5); c.material.opacity = hot ? 1 : u >= 1 ? 0.35 : 0.85; c.material.color.set(hot ? '#ffffff' : u >= 1 ? GOLD : PALE); }
    I.setAim(by === 'mouse' ? (ok ? 'lock' : 'on') : ''); I.setWheel(live && I.touch); this._tag(q, live, by, power);
  }
  /** 目标在画面外、或者正好被上头的倒计时盖住：靶圈挪到看得见的边上，远近不变 */
  _safe(p, big) {
    const S = this.S, E = S.engine, c = S.camera, d = c.position.distanceTo(p), r = ((big * 1.24 * E.h) / (2 * d * Math.tan((c.fov * Math.PI) / 360))) | 0, q = E.project(p, c, _p), x = clamp(q.x, r + 8, E.w - r - 8), y = clamp(q.y, (S.ui.floatTop || 0) + r + 6, E.h - r - 96); this.px = x; this.py = y; this.r = r; if (x === q.x && y === q.y) return;
    _w.set((x / E.w) * 2 - 1, 1 - (y / E.h) * 2, 0.5).unproject(c).sub(c.position).normalize(); p.copy(c.position).addScaledVector(_w, d);
  }
  /** 靶圈上那句话：写在圈上头，上头没地方就写在下头 */
  _tag(q, live, by) {
    const S = this.S, el = (this.tag ||= S.hud?.root.appendChild(h('div.ts-tag', { hidden: true }))); if (!el) return;
    // 床边先报床到车的距离，按住抛才报钱袋的射程，免得同时喊两个数。
    const say = q && (live || S.interact?.cur?.kind!=='tramp') ? words(q, live, this.told < TOSS.tags[S.run.no > TOSS.tags[2] ? 1 : 0]) : null; if (!say) { if (!el.hidden) el.hidden = true; return; }
    const id = say[0] + say[1] + (say[2] ? by + S.input.device : ''); if (this.said !== id) { this.said = id; el.className = 'ts-tag ' + say[0]; el.replaceChildren(...(say[2] ? [by === 'mouse' ? h('span.kc', { html: ART.mouseR, role: 'img', 'aria-label': L('右键', 'Right Click') }) : key('throw')] : say[0] === 'no' ? [icon('lock')] : []), h('b', say[1])); el.hidden = false; this.w = el.offsetWidth; this.h = el.offsetHeight; }
    if (el.hidden) { el.hidden = false; this.w = el.offsetWidth; this.h = el.offsetHeight; }
    const E = S.engine, r = this.r, top = (S.ui.floatTop || 0) + 8, x = clamp(this.px - this.w / 2, 10, E.w - this.w - 10), up = this.py - r - this.h - 4, y = clamp(up < top ? this.py + r + 5 : up, top, E.h - this.h - 90); el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
  }
  /** 打中了：靶圈炸开成一圈 */
  burst(x, y, z, big = 1) { this.popT = 1; this.popK = big; this.pop.position.set(x, y, z); this.pop.visible = true; }
  tick(dt) { if (!(this.popT > 0)) return; this.popT = Math.max(0, this.popT - dt * 2.6); const u = 1 - this.popT, p = this.pop; p.visible = this.popT > 0; p.quaternion.copy(this.S.camera.quaternion); p.scale.setScalar((0.7 + 2.6 * (1 - (1 - u) ** 3)) * this.popK); p.material.opacity = (1 - u) ** 1.4; }
}
const spare = (q) => !q || q.ok || q.why === 'hold';
/** [样式, 字, 要不要画按键]。没话说返回 null */
function words(q, live, teach) {
  if (q.ok) return live || !teach ? null : ['go', q.kind === 'van' ? L('扔进车', 'Toss it in') : q.kind === 'cop' ? L('砸他', 'Bonk him') : L('扔过去', 'Toss it'), true];
  switch (q.why) {
    case 'hold': return live ? ['far', L('再蓄一点', 'A bit more'), false] : ['far', L('按住，扔更远', 'Hold to throw farther'), true];
    case 'far': { const n = Math.max(1, Math.ceil(q.gap)); return ['far', L(`再近 ${n} 米`, `${n} m closer`), false]; }
    case 'wall': return ['no', L('隔着墙，扔不进去', "Wall's in the way"), false];
    case 'side': return ['far', L('绕到车尾来', 'Come round the back'), false];
    case 'full': return ['no', L('车满了', "Van's full"), false];
    default: return null;
  }
}
