// 陈伯管这叫“随身工具”。握把沿 +Z，锤面朝下，拖着走的时候绕肩向后转。
import * as THREE from 'three';
import { box, cyl, lathe, sphere, cachedMesh } from '../../../art/kit.js';
import { KIT } from '../../../data/tune.js';
import { pose } from '../../pool.js';

const K = KIT.hammer, PI = Math.PI, GOLD = '#ffb62d', BRIGHT = '#ffde70', RED = '#db301e', IRON = '#45404a', SILVER = '#b9bec8', _v = new THREE.Vector3(), SCRAPE = { speed: 1.9, up: 1.35 };
const CLEAR = { out: true }, part = (id, fn) => cachedMesh('chen_' + id, fn, { cast: false });
const mallet = () => part('hammer', (k) => {
  k.add(cyl(.082, .07, 1.91, 10), '#a8582d', 'wood', { z: .7, rx: PI / 2 });
  for (const z of [-.21, .22, 1.15]) k.add(cyl(.097, .097, .065, 10), GOLD, 'gold', { z, rx: PI / 2 });
  k.add(cyl(.092, .092, .37, 10), RED, 'leather', { rx: PI / 2 });
  k.at({ z: 1.57 }, () => {
    k.add(box(.81, 1.14, .71, .09), IRON, 'metal');
    for (const s of [-1, 1]) {
      k.add(box(.87, .26, .78, .07), SILVER, 'metal', { y: s * .61 });
      k.add(box(.89, .16, .79, .026), GOLD, 'gold', { y: s * .39 });
      for (const t of [-1, 1]) for (const u of [-1, 1]) {
        k.add(sphere(.049, 7, 4), BRIGHT, 'gold', { x: u * .44, z: t * .27, y: s * .39 });
        k.add(sphere(.049, 7, 4), BRIGHT, 'gold', { x: u * .32, z: t * .39, y: s * .39 });
      }
      k.add(box(.04, .24, .24, .012), GOLD, 'brass', { x: .41 * s, rx: PI / 4 });
      k.add(box(.04, .13, .13, 0), IRON, 'metal', { x: .42 * s });
    }
  });
});
const cannon = () => part('cannon', (k) => {
  k.add(lathe([[0,-.52],[.23,-.52],[.29,-.4],[.34,.9],[.43,1.23],[.42,1.33],[.35,1.33],[.27,.92],[0,.92]], 16, 0), RED, 'gloss', { rx: PI / 2 });
  for (const z of [-.36,.12,.84,1.29]) { const r = z > 1 ? .45 : z < 0 ? .31 : .36; k.add(cyl(r, r, .1, 16, .015), GOLD, 'gold', { rx: PI / 2, z }); }
  k.add(cyl(.37, .37, .02, 16), IRON, 'matte', { rx: PI / 2, z: 1.35 });
  for (const x of [-.32,.32]) k.add(box(.065,.31,.31,.02), BRIGHT,'glow',{ x,z:.48,rx:PI / 4 });
});
const firework = () => part('firework', (k) => {
  for (const x of [-.085,.085]) {
    k.add(cyl(.085,.085,.45,9), RED,'paint',{x}); for (const y of [-.19,.19]) k.add(cyl(.09,.09,.05,9), GOLD,'gold',{x,y});
  }
  k.add(box(.36,.1,.2,.012), IRON,'metal'); k.add(cyl(.022,.022,.15,6),'#5b3618','matte',{x:.08,y:.29}); k.add(sphere(.064,7,4), BRIGHT,'glow',{x:.08,y:.38});
});
const flat = (color) => new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, toneMapped: false });
export class HammerArt {
  constructor(S, lv, panels) {
    this.S = S; this.scrape = 0;
    const put = (m) => { m.visible = false; S.scene.add(m); S.warm.push(m); S.rf.hide.push(m); return m; };
    this.o = put(mallet()); this.gun = lv >= 3 && put(cannon()); this.charges = lv >= 2 ? Array.from({ length: K.charges }, () => put(firework())) : [];
    this.ring = put(new THREE.Mesh(new THREE.RingGeometry(.981, 1, 96), flat('#ffdb77'))); this.ring.rotation.x = -PI / 2;
    this.ray = put(new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2), flat('#ffcc55')));
    this.marks = put(new THREE.InstancedMesh(new THREE.OctahedronGeometry(.19), flat('#fff295'), S.level.boxes.length + S.level.cases.length + S.level.shelves.length + panels + 64));
    this.at = new Float32Array(this.marks.count * 3).fill(NaN); this.marks.frustumCulled = false; this.marks.material.depthTest = false; this.marks.renderOrder = 30;
  }
  mark(x, y, z) {
    const m = this.marks, i = m.count++, a = this.at, j = i * 3;
    if (a[j] === Math.fround(x) && a[j + 1] === Math.fround(y) && a[j + 2] === Math.fround(z)) return;
    a[j] = x; a[j + 1] = y; a[j + 2] = z; m.setMatrixAt(i, pose(x, y, z, 0, 0, 0, 1, 1.6)); this.dirty = true;
  }
  preview(f, up, fall, back) {
    const { ring, ray, marks } = this, ready = up + 1e-8 >= K.wind, flash = back / K.numb, a = this.S.t * 14;
    if (this.dirty) { marks.instanceMatrix.needsUpdate = true; this.dirty = false; }
    marks.visible = !!marks.count; if (marks.visible) { marks.material.opacity = .84 + .16 * Math.cos(a); marks.material.color.setRGB(1, .68 + .24 * Math.sin(a), .1); }
    ring.visible = !f.gun && (up > 0 || fall > 0 || flash > .4); ray.visible = f.gun && (up > 0 || fall > 0 || flash > .4);
    if (ring.visible) {
      ring.position.set(f.x, .055, f.z); ring.scale.setScalar(K.r * (back ? 1.05 - flash * .82 : 1)); ring.material.opacity = back ? flash : ready ? .9 + Math.sin(a) * .1 : .35;
      ring.material.color.set(ready || back ? '#ffdd70' : '#fff2c2');
    }
    if (ray.visible) { ray.scale.set(K.width * 2, 1, f.len); ray.rotation.y = f.yaw; ray.position.set(f.x + f.dx * f.len / 2, .04, f.z + f.dz * f.len / 2); ray.material.opacity = back ? flash : .34 + Math.sin(a) * .08; }
  }
  draw(dt, h) {
    const S = this.S, P = S.player, f = h.f, { o, gun } = this, active = h.up > 0 || h.fall > 0 || h.back > 0, tilt = Math.min(1, h.up / K.wind), swing = h.fall / K.down, back = h.back / K.numb;
    o.visible = S.phase === 'play' && !P.held && !P.grab && !P.hidden && !P.busy;
    if (gun) { gun.visible = o.visible && active && f.gun; if (gun.visible) { o.visible = false; gun.rotation.set(-.08 - back * .28, f.yaw, 0, 'YXZ'); gun.position.set(P.pos.x + f.dz * .42, 1.29, P.pos.z - f.dx * .42); } }
    if (!o.visible) return;
    const raised = h.fall ? swing : tilt, side = h.tap > 0 ? Math.sin(PI * h.tap / K.down) : 0;
    if (active) {
      const a = f.yaw, hit = h.fall || back, k = hit ? swing : raised;
      P.hands(o.position); o.position.y = .79 + k * .61 + side * .2; o.position.x += Math.cos(a) * k * .42; o.position.z -= Math.sin(a) * k * .42;
      const drop = back ? Math.max(0, 1 - back * 1.6) : 0, turn = hit ? drop : 1 - tilt;
      o.rotation.set(-1.31 * k - Math.sin(drop * PI) * .77, a + .53 * k + (PI - .39 - (this.turn || 0) * 1.2) * turn, -.42 * k, 'YXZ');
      o.scale.set(1 + .2 * back, 1 - .16 * back, 1 + .1 * raised);
    } else {
      const a = P.yaw, dx = Math.sin(a), dz = Math.cos(a);
      o.position.set(P.pos.x + dz * .39, .83, P.pos.z - dx * .39);
      // 背后是墙就把锤头带到身侧，免得拖进墙里。
      const t = a + PI - .39, clear = S.grid.los(P.pos.x, P.pos.z, o.position.x + Math.sin(t) * 1.57, o.position.z + Math.cos(t) * 1.57, .35, CLEAR);
      this.turn = (this.turn || 0) + ((clear ? 0 : 1) - (this.turn || 0)) * Math.min(1, dt * 12);
      o.scale.setScalar(1); o.rotation.set(.055 - side * .45, t - this.turn * 1.2 - side * .78, 0, 'YXZ');
      if (!side && P.speed > .8 && (this.scrape -= dt) <= 0) { this.scrape = K.scrape; S.fx.emit('spark', o.localToWorld(_v.set(0, -.67, 1.57)), 3, SCRAPE); }
    }
  }
}
