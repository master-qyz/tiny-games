// 标题画面的 3D 海报：条纹落日、放射光芒、天际线，一伙人抱着赃款迎面狂奔，身后是保安和警车。
import * as THREE from 'three';
import { setupLight } from '../core/engine.js';
import { makeRng, clamp } from '../core/util.js';
import { initMaterials, billMat } from '../art/materials.js';
import { createCharacter } from '../art/characters.js';
import { createVan, createPolice } from '../art/vehicles.js';
import { lootMesh, goldGeo, goldMat } from '../art/loot.js';
import { Rig, flat, sunburst, stripedSun } from './rig.js';

const BARS = 8, BILLS = 70;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);

export class Poster {
  constructor(ctx) {
    this.ctx = ctx; const s = (this.scene = new THREE.Scene()); this.camera = new THREE.PerspectiveCamera(34, 1, 0.1, 160);
    initMaterials(ctx.engine);
    s.background = new THREE.Color('#e9471f'); s.fog = new THREE.Fog('#a8322a', 14, 34);
    setupLight(s, ctx.engine, { env: 0.34, hemi: 1.05, sky: '#ffe9c8', ground: '#a5432c', color: '#fff0d0', intensity: 2.3, dir: [-5, 9, 9], size: 11 });
    const rim = new THREE.DirectionalLight('#ff9a3c', 1.6); rim.position.set(4, 5, -10); s.add(rim);
    this.rig = new Rig(this.camera); this.rig.sway = 0.7;
    this.t = 0; this.speed = 6.4;
    this.backdrop(); this.road(); this.gang(); this.bills();
  }
  backdrop() {
    const g = (this.bg = new THREE.Group()); g.position.set(0, 4.4, -40);
    const put = (m, z, order) => { m.position.z = z; m.renderOrder = order; g.add(m); return m; };
    put(new THREE.Mesh(new THREE.PlaneGeometry(260, 160), flat('#e9471f', { depthWrite: false })), 0, -20);
    this.rays = put(sunburst(120, '#f26a2e', 16), 0.1, -19);
    put(new THREE.Mesh(new THREE.CircleGeometry(17.5, 64), flat('#f58a2c', { depthWrite: false })), 0.2, -18);
    put(new THREE.Mesh(new THREE.CircleGeometry(15.2, 64), flat('#ffa733', { depthWrite: false })), 0.3, -17);
    put(stripedSun(12.8, '#ffe39a'), 0.4, -16);
    this.scene.add(g);
    // 两层天际线剪影
    const rng = makeRng(77);
    for (const [z, c, n, h0, h1, w] of [[-36, '#b5331f', 34, 3, 9, 3.4], [-32, '#7d2320', 30, 1.6, 5.6, 3]]) {
      const pos = [];
      const quadAt = (x0, y0, x1, y1) => pos.push(x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y0, 0, x1, y1, 0, x0, y1, 0);
      for (let i = 0; i < n; i++) { const x = (i - n / 2) * w + rng.range(-0.5, 0.5), ww = w * rng.range(0.6, 1.05), near = Math.min(1, Math.abs(x) / 20), h = rng.range(h0, h1) * (0.45 + near * 0.75); quadAt(x, -1, x + ww, h); if (rng.chance(0.4)) quadAt(x + ww * 0.25, h, x + ww * 0.75, h + rng.range(0.4, 1.4)); if (rng.chance(0.25)) quadAt(x + ww * 0.45, h, x + ww * 0.52, h + 2.4); }
      const m = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)), flat(c)); m.position.z = z; m.renderOrder = -10; this.scene.add(m);
    }
  }
  road() {
    const s = this.scene;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 90), new THREE.MeshStandardMaterial({ color: '#b2432a', roughness: 1 })); ground.rotation.x = -Math.PI / 2; ground.position.set(0, -0.02, -14); ground.receiveShadow = true;
    const road = new THREE.Mesh(new THREE.PlaneGeometry(13.4, 90), new THREE.MeshStandardMaterial({ color: '#4d2a2e', roughness: 0.95 })); road.rotation.x = -Math.PI / 2; road.position.set(0, 0, -14); road.receiveShadow = true;
    s.add(ground, road);
    const line = new THREE.MeshStandardMaterial({ color: '#ffd98a', roughness: 0.9 });
    for (const x of [-6.2, 6.2]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 90), line); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.01, -14); m.receiveShadow = true; s.add(m); }
    const g = new THREE.PlaneGeometry(0.28, 2.6).rotateX(-Math.PI / 2);
    this.dash = new THREE.InstancedMesh(g, line, 24); this.dash.receiveShadow = true; this.dash.frustumCulled = false; s.add(this.dash);
  }
  gang() {
    const s = this.scene, add = (kind, x, z, st, opt = {}) => { const c = createCharacter({ kind, seed: Math.round(x * 7 + z * 13 + 50), ...opt }); c.root.position.set(x, 0, z); s.add(c.root); return { c, x, z, st, ph: x * 1.7 + z }; };
    // 主角：抱着高高的金塔
    this.hero = add('player', 0.1, 1.5, { speed: 5.4, carry: 'stack', look: -0.62 }); this.hero.yaw = 0.62; this.hero.c.setBag(1); this.hero.c.root.scale.setScalar(1.14);
    this.tower = Array.from({ length: BARS }, () => { const m = new THREE.Mesh(goldGeo, goldMat); m.castShadow = true; this.hero.c.anchors.hands.add(m); return m; });
    const runner = add('runner', -1.45, 0.25, { speed: 5.8, carry: 'none' }), muscle = add('muscle', 1.95, 0.2, { speed: 5, carry: 'shoulder' }), smith = add('smith', -2.35, -1.7, { speed: 5.4, carry: 'two' });
    const sack = lootMesh('coin'); muscle.c.anchors.shoulder.add(sack);
    const art = lootMesh('painting', { seed: 1 }); art.scale.setScalar(0.72); smith.c.anchors.hands.add(art); runner.c.setBag(1);
    const guards = [[-1.7, -6.4], [0.9, -7.3], [-4.6, -7.6]].map(([x, z]) => add('guard', x, z, { speed: 5.2 }));
    this.cast = [this.hero, runner, muscle, smith, ...guards];
    const van = (this.van = createVan({ level: 2 })); van.root.position.set(3.7, 0, -3.3); van.root.rotation.y = -0.14; van.setLoad?.(1); s.add(van.root);
    const cop = (this.cop = createPolice({ kind: 'car' })); cop.root.position.set(-5.2, 0, -12.5); cop.root.rotation.y = 0.12; s.add(cop.root);
  }
  bills() {
    const g = new THREE.PlaneGeometry(0.34, 0.17), m = (this.billMesh = new THREE.InstancedMesh(g, billMat, BILLS)); m.frustumCulled = false; m.castShadow = true; this.scene.add(m);
    const r = makeRng(5); this.bill = Array.from({ length: BILLS }, () => ({ x: r.range(-7, 7), y: r.range(0.3, 6.4), z: r.range(-14, 5.5), a: r.range(0, 6), w: r.range(1.5, 5), v: r.range(3, 7), s: r.range(0.8, 1.35) }));
  }
  /** rect: 海报文字之外的空白区域；portrait 时人物收拢一点 */
  frame(W, H, rect, now) {
    const tall = H > W;
    this.rig.aim({ look: [tall ? 0 : 0.1, tall ? 1.45 : 1.4, 0], yaw: tall ? 0.03 : -0.1, pitch: tall ? 0.09 : 0.055, w: tall ? 4.7 : 5.5, h: tall ? 3.4 : 3.5, fov: 36, min: 5 });
    this.rig.frame(W, H, rect, now);
    const d = this.rig.to.d; this.scene.fog.near = d + 3.5; this.scene.fog.far = d + 24; // 竖屏机位更远，雾跟着后移，主角始终清楚
  }
  update(dt) {
    this.t += dt; const t = this.t;
    this.rays.rotation.z = t * 0.035;
    for (let i = 0; i < 24; i++) { let z = 14 - ((i * 5 + t * this.speed) % 120); z = z < -52 ? z + 120 : z; _m.makeTranslation(i % 2 ? 2.1 : -2.1, 0.012, z); this.dash.setMatrixAt(i, _m); }
    this.dash.instanceMatrix.needsUpdate = true;
    for (const a of this.cast) { a.c.root.position.x = a.x + Math.sin(t * 0.7 + a.ph) * 0.16; a.c.root.position.z = a.z + Math.sin(t * 0.53 + a.ph * 2) * 0.22; a.c.root.rotation.y = a.yaw || 0; a.c.animate(dt, a.st); }
    // 金塔：越往上晃得越厉害
    const sw = Math.sin(t * 2.3) * 0.5 + Math.sin(t * 3.7 + 1) * 0.3;
    this.tower.forEach((m, i) => { const k = (i / BARS) ** 1.55; m.position.set(0.1 + (sw + 0.35) * k * 0.6, i * 0.128, Math.cos(t * 2.9) * k * 0.13); m.rotation.set(0, i % 2 ? 0.08 : -0.06, -(sw + 0.35) * k * 0.42); });
    this.van.root.position.x = 3.7 + Math.sin(t * 0.6) * 0.18; this.van.root.position.y = Math.abs(Math.sin(t * 9)) * 0.03; this.van.animate(dt, { speed: 9, steer: Math.sin(t * 0.6) * 0.2, damage: 0 });
    this.cop.root.position.x = -5.2 + Math.sin(t * 0.8) * 0.5; this.cop.animate(dt, { speed: 9, steer: Math.sin(t * 0.8) * 0.3, siren: true, damage: 0 });
    this.bill.forEach((b, i) => {
      b.z -= b.v * dt; b.y += Math.sin(t * b.w + b.a) * 0.35 * dt; if (b.z < -15) { b.z = 6.2; b.y = 0.4 + ((i * 37 + t * 11) % 60) / 10; }
      _e.set(t * b.w * 0.6 + b.a, t * b.w * 0.45, Math.sin(t * b.w) * 0.9); _s.setScalar(b.s * clamp((6.2 - b.z) * 1.4, 0, 1)); _m.compose(_p.set(b.x + Math.sin(t * 0.9 + b.a) * 0.5, b.y, b.z), _q.setFromEuler(_e), _s); this.billMesh.setMatrixAt(i, _m);
    });
    this.billMesh.instanceMatrix.needsUpdate = true;
    this.rig.update(dt);
  }
}
