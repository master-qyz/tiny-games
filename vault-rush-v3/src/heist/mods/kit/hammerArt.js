// 陈伯管这叫“随身工具”。握把沿 +Z，锤面朝下，拖着走的时候绕肩向后转。
import * as THREE from 'three';
import { box, cyl, lathe, sphere, cachedMesh } from '../../../art/kit.js';
import { KIT } from '../../../data/tune.js';
import { B } from '../../../art/characterKit.js';
import { HammerBurst } from './hammerBurst.js';
import { pose } from '../../pool.js';
import { reach } from '../../../art/reach.js';

/** 哪只手握在柄上离末端多远 */
const GRIP = [['R', .3], ['L', .08]];
const K = KIT.hammer, J = K.pose, A = K.burst, PI = Math.PI, GOLD = '#ffb62d', BRIGHT = '#ffde70', RED = '#db301e', IRON = '#45404a', SILVER = '#b9bec8', _v = new THREE.Vector3(), SCRAPE = { speed: 1.9, up: 1.35 };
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
    this.burst = new HammerBurst(S, put); this.flash = this.fuse = this.smoke = this.floor = 0;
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
    ring.visible = !f.gun && (up > 0 || fall > 0); ray.visible = f.gun && (up > 0 || fall > 0 || flash > .4);
    if (ring.visible) {
      ring.position.set(f.x, .055, f.z); ring.scale.setScalar(K.r); ring.material.opacity = ready ? .9 + Math.sin(a) * .1 : .35;
      ring.material.color.set(ready ? '#ffdd70' : '#fff2c2');
    }
    if (ray.visible) { ray.scale.set(K.width * 2, 1, f.len); ray.rotation.y = f.yaw; ray.position.set(f.x + f.dx * f.len / 2, .04, f.z + f.dz * f.len / 2); ray.material.opacity = back ? flash : .34 + Math.sin(a) * .08; }
  }
  // 脚尖撑住最后一点重量，腰和胳膊一起往后倒。只动骨头，不挪玩家脚下的坐标。
  brace(P, k, hit) {
    const b = P.ch.mesh.skeleton.bones, hip = b[B.hips], bend = J.lean * k;
    hip.position.y += J.toe * k - J.crouch * hit; hip.rotation.x -= bend / 2;
    b[B.chest].rotation.x += hit * J.back - bend / 2; b[B.head].rotation.x += bend * .5;
    b[B.footL].rotation.x += k * J.heel; b[B.footR].rotation.x += k * J.heel;
    b[B.thighL].rotation.z += hit * J.heel; b[B.thighR].rotation.z -= hit * J.heel;
    const l = b[B.armL].rotation, r = b[B.armR].rotation; l.x += (-J.reach - l.x) * k; r.x += (-J.reach - r.x) * k;
  }
  light(dt, h) {
    const S = this.S; this.flash = Math.max(0, this.flash - dt);
    if (h.up && h.up - dt < K.wind - 1e-8 && h.up >= K.wind - 1e-8) { this.flash = J.glint; S.audio.play('whiskting', A.gleam); }
    if (h.f.gun && h.up && h.up - dt < K.wind3 - 1e-8) S.audio.play('gasp', A.gulp);
    const burn = h.live.length && (h.fall || h.up > K.wind - J.fuse);
    if (!!burn !== !!this.burning) { S.audio.loop('fuse', burn ? A.fuse.vol : 0, A.fuse); this.burning = !!burn; }
    if (burn && (this.fuse -= dt) <= 0) {
      this.fuse = J.burn;
      for (const b of h.live) S.fx.emit('spark', b.o.localToWorld(_v.set(.08, .38, 0)), 3, A.burn);
    }
  }
  draw(dt, h) {
    const S = this.S, P = S.player, f = h.f, { o, gun } = this, active = h.up > 0 || h.fall > 0 || h.back > 0, tilt = Math.min(1, h.up / K.wind), swing = h.fall / K.down, back = h.back / K.numb;
    this.light(dt, h);
    o.visible = S.phase === 'play' && (!P.held || active && P.held.kind==='tray') && !P.grab && !P.hidden && !P.busy;
    if (gun) {
      gun.visible = o.visible && active && f.gun;
      if (gun.visible) {
        const inhale = h.fall ? 1 : Math.min(1, Math.max(0, (h.up - K.wind3) / J.breath)), k = Math.max(back, inhale);
        this.brace(P, k * J.back, 0); o.visible = false; gun.rotation.set(-.08 - back * .28, f.yaw, 0, 'YXZ');
        gun.position.set(P.pos.x + f.dz * .42 - f.dx * J.puff * k, 1.29, P.pos.z - f.dx * .42 - f.dz * J.puff * k);
        gun.scale.set(1 + k * J.stretch, 1 + k * J.stretch, 1 - k * J.stretch);
        if (!h.back && (this.smoke -= dt) <= 0) { this.smoke = J.puff; S.fx.emit('spark', gun.localToWorld(_v.set(0, 0, 1.36)), 4, A.burn); }
      }
    }
    if (!o.visible) return;
    const side = h.tap > 0 ? Math.sin(PI * h.tap / K.down) : 0;
    if (active) {
      const k = h.fall ? Math.sqrt(swing) : tilt, a = f.yaw, lift = back ? Math.max(0, 1 - h.back / J.pull) : 0, buried = back ? 1 - lift : 0;
      this.brace(P, k, buried);
      P.hands(o.position); o.position.y = .79 + k * .61;
      o.position.x += Math.cos(a) * k * J.side; o.position.z -= Math.sin(a) * k * J.side;
      const turn = h.fall || back ? lift : 1 - tilt;
      o.rotation.set(-J.swing * k - Math.sin(lift * PI) * .77, a - J.turn * k + (PI - .39 - (this.turn || 0) * 1.2) * turn, -.42 * k, 'YXZ');
      o.scale.set(1 + J.bury * buried, 1 + J.stretch * buried, 1 + J.stretch * (k + buried));
      if (k > .05) { o.position.x -= Math.cos(a) * k * (J.side - J.near); o.position.z += Math.sin(a) * k * (J.side - J.near); }
      // 钉在圈心，吸到柜子时锤面停在柜台上。松手后照常能走。
      if (buried) {
        const r = 1.57 * o.scale.z, u = 1 - lift ** 2;
        o.position.x += (f.x - f.dx * r - o.position.x) * u; o.position.z += (f.z - f.dz * r - o.position.z) * u;
        o.position.y += (this.floor + J.bury - o.position.y) * u;
      }
      o.updateMatrixWorld(true); for (const [s, z] of GRIP) { o.localToWorld(_v.set(0, 0, z)); reach(P.ch, s, _v.x, _v.y, _v.z, Math.min(1, k * 3 + buried)); } // 两只手一前一后握着柄
      if (this.flash === J.glint) {
        const p = o.localToWorld(_v.set(.42, 0, 1.96));
        S.light.pop(p.x, p.y, p.z, 0, 1, '#fff9ba', J.glint); S.fx.emit('star', p, 5, A.glint);
      }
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
