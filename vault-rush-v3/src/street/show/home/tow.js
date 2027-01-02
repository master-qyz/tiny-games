// 回家那一路的车和家伙：面包车拖着平板拖车从街口开进来，倒进牌坊，竹吊臂把金猫绞上猫座。只管东西在哪、怎么动，几时动归 homecoming.js。
//   new Tow(S)；roll(m) 走了几米（0 … LEN）；winch(u) 0 躺着 … 1 坐好；ground(out, 米) 车头前面照到哪；show(on)；dispose() 车停回车位、东西收走
import * as THREE from 'three';
import { clamp, lerp, wrapAngle } from '../../../core/util.js';
import { bambooCrane, flatbed } from '../../../art/zeroSet.js';
import { Kit, box, cyl, torus } from '../../../art/kit.js';
import { toyMat } from '../../../art/materials.js';
import { AXIS, DECK } from '../../plinth.js';
import { park } from '../arrive.js';

const PI = Math.PI, H = PI / 2, ROAD = 12.7;
/** 车从哪开始；往前开到拖板正中在 TURN[0]，再倒着走半径 R 的四分之一圆进牌坊，直退到 END（离地的是拖板正中） */
export const FROM = 30, END = [DECK[0], DECK[1] + .3]; const R = 4.4, TURN = [END[0] - R, ROAD - R], STEP = .1, HITCH = 3.7;
/** 吊臂放大几倍；站在哪儿摇 */
export const ARM = 1.35, PUSH = [[AXIS[0] - .5, AXIS[1] + 1.95], [AXIS[0] + .5, AXIS[1] + 2], [AXIS[0] - 1.75, AXIS[1] + 1.05]];
/** 猫背上的吊环离脚底多高：绳子钩在这儿 */
const EYE = 3.05;

/** 绳扣和铁钩（初稿）：原点在钩子尖，绳子从上头来 */
export const hookGeo = () => { const k = new Kit({ ao: .1 }); k.add(torus(.13, .035, 6, 14, PI * 1.5), '#3a3442', 'metal', { y: .02, rz: -.6 }); k.add(cyl(.09, .11, .2, 10, .02), '#d8301c', 'paint', { y: .24 }); k.add(box(.3, .06, .12, .02), '#3a3442', 'metal', { y: .37 }); return k.geometry(); };
/** 兜着猫的两道绳子（初稿）：绕身子一圈，在头顶上收到一点。原点是猫脚底正中 */
export const slingGeo = () => {
  const k = new Kit({ ao: 0 }), rope = (a, b) => { const d = new THREE.Vector3().subVectors(b, a), l = d.length(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), e = new THREE.Euler().setFromQuaternion(q), m = a.clone().add(b).multiplyScalar(.5); k.add(cyl(.04, .04, l, 6, 0), '#d9b878', 'fabric', { x: m.x, y: m.y, z: m.z, rx: e.x, ry: e.y, rz: e.z }); };
  const top = new THREE.Vector3(0, EYE + 1.05, -.15), P = [[-1.35, .5, 1.25], [1.35, .5, 1.25], [1.35, .5, -1.0], [-1.35, .5, -1.0]].map((p) => new THREE.Vector3(...p)); P.forEach((p, i) => { rope(p, P[(i + 1) % 4]); rope(p, top); }); return k.geometry();
};

export class Tow {
  constructor(S) {
    this.S = S; this.van = S.town.van; S.town.plinth.away = true; /* 吊架立着，纸箱猫下来先站东边 */ this.root = new THREE.Group(); this.root.name = 'hometow'; S.street.add(this.root); const B = (this.bed = flatbed()), K = (this.crane = bambooCrane()); this.root.add(B.root, K.root);
    K.root.scale.setScalar(ARM); K.root.position.set(AXIS[0] + ARM, 0, AXIS[1]); K.root.updateMatrixWorld(true); if (K.pulley.parent !== K.arm) K.arm.attach(K.pulley); /* 滑轮跟着胳膊转 */ const m = (geo) => { const o = new THREE.Mesh(geo, toyMat); o.castShadow = true; o.receiveShadow = true; this.root.add(o); return o; };
    this.rope = m(new THREE.CylinderGeometry(.035, .035, 1, 6)); this._tint(this.rope.geometry); this.hook = m(hookGeo()); this.sling = m(slingGeo()); this.sling.visible = false; this.hook.name = 'hook'; this.rope.name = 'rope'; K.pulley.name = 'pulley'; B.tail(0);
    this.hang = Math.max(2.3, -(this.van.rear || -2.3)) + .12; this.path = this._path(); this.LEN = (this.path.length - 1) * STEP; this.m = -1; this.sp = 0; this.box = new THREE.Vector3(); this.top = new THREE.Vector3(); this.cat = S.town.plinth.haul(B.root); this.roll(0); this.winch(0);
  }
  /** 绳子没有顶点色，补上和积木同一套属性，才能用同一份材质 */
  _tint(g) { const n = g.attributes.position.count, c = new THREE.Color('#d9b878'), C = new Float32Array(n * 3), P = new Float32Array(n * 3); for (let i = 0; i < n; i++) { c.toArray(C, i * 3); P.set([.85, 0, 0], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('pbr', new THREE.BufferAttribute(P, 3)); g.deleteAttribute('uv'); return g; }
  /** 一路上每隔 0.1 米：拖板在哪朝哪、车在哪朝哪。倒车时车头被拖钩推着走，自己甩过去 */
  _path() {
    const out = [], fwd = FROM - (TURN[0] - HITCH - this.hang), arc = R * H, back = TURN[1] - END[1], all = fwd + arc + back; this.fwd = fwd; this.all = all; let vx = FROM, vz = ROAD, vy = -H;
    for (let i = 0, n = Math.ceil(all / STEP); i <= n; i++) {
      const s = Math.min(all, i * STEP); let x, z, yaw; if (s <= fwd) { x = FROM - s + this.hang + HITCH; z = ROAD; yaw = -H; vx = FROM - s; vz = ROAD; vy = -H; } else {
        const q = s - fwd, a = Math.min(H, q / R); x = TURN[0] + Math.sin(a) * R; z = TURN[1] + Math.cos(a) * R - Math.max(0, q - arc); yaw = -H + a; const hx = x + Math.sin(yaw) * HITCH, hz = z + Math.cos(yaw) * HITCH, d = Math.atan2(vx - hx, vz - hz); vy = yaw + clamp(wrapAngle(d - yaw), -.9, .9); if (q > arc) vy = lerp(vy, yaw, .06); vx = hx + Math.sin(vy) * this.hang; vz = hz + Math.cos(vy) * this.hang;
      } out.push([x, z, yaw, vx, vz, vy]);
    } return out;
  }
  _at(m) { const P = this.path, f = clamp(m / STEP, 0, P.length - 1), i = Math.min(P.length - 2, Math.floor(f)), k = f - i, a = P[i], b = P[i + 1], o = (this.o ||= new Array(6)); for (let j = 0; j < 6; j++) o[j] = j === 2 || j === 5 ? a[j] + wrapAngle(b[j] - a[j]) * k : lerp(a[j], b[j], k); return o; }
  /** 走到第几米。dt 给了就顺带转轮子、摇车身 */
  roll(m, dt = 0) {
    const was = this.m < 0 ? m : this.m, back = m > this.fwd ? -1 : 1; this.m = clamp(m, 0, this.LEN); const [x, z, yaw, vx, vz, vy] = this._at(this.m), B = this.bed.root, v = this.van.root, d = this.m - was; B.position.set(x, 0, z); B.rotation.y = yaw; v.position.set(vx, 0, vz); v.rotation.set(0, vy, 0); this.spin = (this.spin || 0) + (d * back) / .3; this.bed.roll(this.spin);
    if (dt > 0) { this.sp += (d / dt - this.sp) * Math.min(1, dt * 6); this.van.animate(dt, { speed: this.sp * back, steer: clamp(wrapAngle(vy - yaw) * -1.4, -1, 1), brake: back < 0 && this.sp > .1 }); if (this.cat && this.lying) { const q = Math.min(1, this.sp); this.cat.root.position.y = 2.27 + Math.abs(Math.sin(this.m * 3.1)) * .02 * q; if (Math.floor(this.m / 5.2) !== Math.floor(was / 5.2)) this.cat.kick(.5); } } return this;
  }
  /** 走了几成 */
  get u() { return this.m / this.LEN; } get x() { return this.bed.root.position.x; }
  /** 车头前面 far 米的地面、离中线 side 米 */
  ground(out, far, side = 0) { const v = this.van.root, s = Math.sin(v.rotation.y), c = Math.cos(v.rotation.y); return out.set(v.position.x + s * far + c * side, .06, v.position.z + c * far - s * side); }
  /** 绞上去。绳子从吊臂头垂到猫背 */
  winch(u) {
    const P = this.S.town.plinth, K = this.crane; this.lying = u <= 0; if (u > 0) P.winch(u); else P.swing = Math.atan2(DECK[1] - AXIS[1], DECK[0] - AXIS[0]) * -1; K.swing(P.swing); K.wind(u * 26); this.bed.reel(u * 8);
    K.root.updateMatrixWorld(true); const a = K.pulley.getWorldPosition(this.top), G = this.cat.root, b = this.box; if (u > 0 && u < 1) { b.set(0, EYE + 1.05, -.15).applyEuler(G.rotation).add(G.position); this.sling.visible = true; this.sling.position.copy(G.position); this.sling.rotation.copy(G.rotation); } else { this.sling.visible = false; b.set(a.x, 4.1, a.z); }
    this.hook.position.set(b.x, b.y - .02, b.z); this.hook.rotation.y = -P.swing; const len = a.distanceTo(b), r = this.rope; r.position.copy(a).add(b).multiplyScalar(.5); r.scale.y = len; r.quaternion.setFromUnitVectors(UP, a.sub(b).normalize());
  }
  /** 猫坐稳了：钩子收上去，胳膊转回南边，别挡着猫脸。k 0 → 1 */
  clear(k) { const K = this.crane; K.swing(lerp(this.S.town.plinth.swing, -2.1, k)); K.root.updateMatrixWorld(true); const a = K.pulley.getWorldPosition(this.top), y = a.y - .9 - 3.6 * (1 - k); this.hook.position.set(a.x, y, a.z); this.rope.position.set(a.x, (a.y + y) / 2, a.z); this.rope.scale.y = a.y - y; this.rope.quaternion.identity(); }
  /** 只留吊臂和拖板、或者全收起来 */
  show(on) { this.root.visible = on; }
  dispose() { this.S.town.plinth.away = false; this.S.town.plinth.haul(null); park({ van: this.van }); this.van.setLights?.({ head: 1, beam: null }); this.root.removeFromParent(); this.rope.geometry.dispose(); this.hook.geometry.dispose(); this.sling.geometry.dispose(); this.bed.root.traverse((o) => o.isInstancedMesh && o.dispose()); }
}
const UP = new THREE.Vector3(0, 1, 0);
