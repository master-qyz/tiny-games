// 盘面跟手，货用各自原来的句柄。地上的影子、倾倒的塔共用一个方向，出手后人能接着跑。
import * as THREE from 'three';
import { KIT } from '../../../data/tune.js';
import { towerTray } from '../../../art/kitWorld.js';
import { onBody } from '../../../art/kitHero.js';
import { damp, lerp } from '../../../core/util.js';

const K = KIT.tray, _a = new THREE.Vector3();
export class TrayView {
  constructor(t) {
    const S = t.S; this.t = t; this.tx = this.tz = 0;
    const d = this.disk = onBody(S.player.ch, towerTray(t.lv > 1)); d.visible = d.castShadow = false;
    const g = new THREE.Shape(); g.moveTo(-.19, 0); g.lineTo(-.3, .79); g.lineTo(-.49, .79); g.lineTo(0, 1); g.lineTo(.49, .79); g.lineTo(.3, .79); g.lineTo(.19, 0);
    const line = this.line = new THREE.Mesh(new THREE.ShapeGeometry(g), new THREE.MeshBasicMaterial({ color: '#6f231b', transparent: true, opacity: .21, depthWrite: false }));
    line.rotation.order = 'YXZ'; line.rotation.x = -Math.PI / 2; line.visible = false; line.renderOrder = 1;
    S.scene.add(d, line); S.warm.push(d, line); S.rf?.hide.push(d, line);
  }
  hide() { this.disk.visible = this.line.visible = false; }
  draw(dt) {
    const t = this.t, S = t.S, P = S.player, p = t.at, f = t.fall, disk = this.disk, line = this.line;
    if (!f && !t.held && !t.rider && this.rest) return;
    this.rest = !f && !t.held && !t.rider;
    if (t.held) {
      P.hands(p); p.x += Math.sin(P.yaw) * .16; p.z += Math.cos(P.yaw) * .16; p.y += .095;
      S.mult.set('cam', 'tray', 1 + K.cam * Math.min(1, t.height / K.tall));
    }
    t.pulse = t.held ? Math.max(0, t.pulse - 7 * dt) : 0;
    const k = f ? Math.min(1, f.t / K.tip) : 0, turn = k * k * Math.PI / 2, sin = Math.sin(turn), cos = Math.cos(turn);
    const b = f ? f.ax : p.x, c = f ? f.az : p.z, y = f ? f.y : p.y;
    disk.position.copy(p); disk.rotation.set(0, P.yaw, 0); disk.scale.set(1 + t.pulse * .04, 1 - t.pulse * .18, 1 + t.pulse * .04);
    if (f && t.held) { disk.rotation.y = Math.atan2(f.dx, f.dz); disk.rotation.x = sin * .96; }
    this.tx = t.held ? damp(this.tx, t.tx, K.lag, dt) : 0; this.tz = t.held ? damp(this.tz, t.tz, K.lag, dt) : 0;
    const h = t.drawH, squash = Math.min(1, K.tall / (h || 1)) * (1 - t.pulse * .05) * (1 - t.duck * .48), sway = t.held ? .045 * Math.sin(S.t * 4) : 0;
    const ax = this.tx * K.lean + sway, az = this.tz * K.lean, m = Math.hypot(ax, az), vert = 1 / Math.sqrt(1 + m * m);
    const footX = f ? lerp(b, f.x, sin) : b, footZ = f ? lerp(c, f.z, sin) : c;
    const ux = f ? f.dx * sin * f.len : ax * vert * h * squash, uz = f ? f.dz * sin * f.len : az * vert * h * squash, uy = h * vert * cos * squash;
    t.counter.top = y + uy + (t.rider ? 1 : 0);
    line.visible = !!h && (t.held || !!f);
    if (line.visible) {
      const aim = t.charge && t._mouth(), pos = f || P.pos, lean = Math.hypot(t.tx, t.tz) > K.pinch;
      const yaw = f ? Math.atan2(f.dx, f.dz) : aim ? Math.atan2(aim.x - pos.x, aim.rear - pos.z) : lean ? Math.atan2(t.tx, t.tz) : P.yaw;
      line.position.set(pos.x, .044, pos.z); line.rotation.y = yaw + Math.PI; line.scale.set(K.width * 2, f ? f.len : aim ? Math.hypot(aim.x - pos.x, aim.rear - pos.z) : Math.min(K.range, t.height), 1);
      line.material.color.setHex(aim ? 0x158159 : t.warn ? 0xf63218 : 0x651e15); line.material.opacity = t.warn ? .48 + .17 * Math.sin(S.t * 38) : .22;
    }
    for (const q of t.visible) {
      const u = q.base / h, v = f ? u : u * (.45 + .55 * u), a = q.angle, wob = Math.sin(S.t * 8 + a) * .045;
      const yaw = q.it.type === 'painting' ? q.j * .55 : a + wob, sa = Math.sin(yaw), ca = Math.cos(yaw);
      let x = footX + ux * v + .064 * q.j, z = footZ + uz * v + .055 * Math.cos(a), yy = lerp(y, K.ground, sin) + uy * u;
      const w = q.t = t.held ? Math.min(1, q.t + dt / K.hop) : 1, hop = Math.sin(w * Math.PI);
      if (w < 1 && !f) { x = lerp(q.from.x, x, w); yy = lerp(q.from.y, yy, w) + hop * K.arc; z = lerp(q.from.z, z, w); }
      const tx = f ? f.dx * turn : ax * u, tz = f ? f.dz * turn : az * u, tilt = tx * sa + tz * ca + wob, roll = tz * sa - tx * ca + q.j * .09;
      q.x = x; q.y = yy; q.z = z;
      S.items.place(q.h, x, yy, z, yaw + hop * .6, tilt, roll, q.size * (1 + hop * .16), q.dy * squash / (K.raw[q.it.type] || q.dy));
    }
    if (t.rider) {
      const g = t.rider, w = Math.min(1, t.seated += dt / K.hop), a = Math.sin(S.t * 9);
      t.pose.seat.set(footX + ux + a * .07, lerp(y, K.ground, sin) + uy - .48, footZ + uz);
      if (w < 1) { t.pose.seat.lerp(_a.copy(g.ch.root.position), 1 - w); t.pose.seat.y += Math.sin(w * Math.PI) * .24; }
      g.yaw = .78 + a * .38; t.pose.lean = -.22 + .16 * a;
    }
  }
}
