// 标题画面的 3D 海报：街道尽头一轮巨大落日，一伙人抱着赃款逆光迎面狂奔，身后警车亮着大灯追来。布景在 posterSet.js
import * as THREE from 'three';
import { setupLight } from '../core/engine.js';
import { Reflection } from '../core/reflect.js';
import { makeRng, clamp, damp } from '../core/util.js';
import { initMaterials, billMat, canvasTex } from '../art/materials.js';
import { createCharacter } from '../art/characters.js';
import { createVan, createPolice } from '../art/vehicles.js';
import { toyTier } from '../art/toyShader.js';
import { Kit, cyl, sphere } from '../art/kit.js';
import { lootMesh, goldGeo, goldMat } from '../art/loot.js';
import { gearLevels, vanLevels } from '../data/stages.js';
import { Rig } from './rig.js';
import { posterSky, skyline, streetBlock, wetRoad, BLOCK, SUN, HAZE } from './posterSet.js';
import { glow, motes, reuseEnv } from './surfaces.js';

const MIRROR = 3; // 只在路面倒影里出现的图层
const BARS = 8, BILLS = 64, NEAR = 7, SPEED = 6.4;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
/** 贴着镜头飘过的大钞票：[横, 竖, 离镜头几米, 大小, 转速]，横竖以空白区半宽 / 半高为 1，避开标题字和按钮 */
const FRONT = [[0.95, -0.72, 2.3, 1.05, 0.7], [0.62, 1.05, 2.9, 0.9, -0.5], [-0.55, 0.98, 3.6, 0.8, 0.6], [1.12, 0.34, 3.0, 0.85, -0.8], [-0.62, -0.98, 3.4, 0.8, 0.5], [0.2, 1.2, 4.2, 0.9, 0.9], [0.35, -1.1, 2.7, 0.8, -0.6]];

/** 还没买过东西的新存档，海报上先穿这一身：红运动服、登山包、放大镜 */
const DEMO = { backpack: 4, gloves: 1, shoes: 1, pick: 4 }, KEYVAN = { cargo: 1, engine: 1, armor: 1 }, some = (o) => Object.values(o).some((v) => v > 0);

/** 环境反射：落日 + 两侧长灯带，金条和车漆映出的就是这条街 */
const ENV = { key: 'title', top: '#8a5a50', mid: '#f0a45c', bottom: '#b86a34', ground: '#3a2226', k: 0.85, light: '#ffedd0', sun: { dir: [SUN.x, SUN.y + 0.08, SUN.z], color: '#ffc070', size: 0.3, k: 16 }, strips: [[3, 13, 16, [-9, 4, -7]], [3, 13, 20, [9, 4, -7]], [7, 3, 3, [-4, 7, 8]], [3, 8, 2.2, [9, 3, 7]], [12, 2, 1, [0, 0.6, 11], '#3a201c']] };
export class Poster {
  constructor(ctx) {
    this.ctx = ctx; const E = ctx.engine, s = (this.scene = new THREE.Scene()); this.camera = new THREE.PerspectiveCamera(36, 1, 0.2, 260);
    initMaterials(E);
    s.background = new THREE.Color('#c8382a'); s.fog = new THREE.Fog(HAZE, 14, 90);
    // 主光从街道尽头低低地打过来（带影子），正面只有天光和一片柔和的反光板，脸看得清但轮廓最亮
    this.sun = setupLight(s, E, {
      env: 0.5, hemi: 0.8, sky: '#7fa8ac', ground: '#5e2836', color: '#ffa850', intensity: 10, dir: [7.5, 9, -20], size: 13,
      reflect: ENV,
    });
    this.sun.light.shadow.camera.far = 70; this.sun.light.shadow.radius = 4;
    const fill = new THREE.DirectionalLight('#ffeedd', 1.0); fill.position.set(-5, 5.5, 9); s.add(fill);
    this.rig = new Rig(this.camera); this.rig.sway = 1; this.t = 0; this.px = this.py = 0;
    this.sky = posterSky(); s.add(this.sky, skyline());
    this.road(); this.gang(); this.bills();
    this.dust = motes(110, [[-7, 0.1, -12], [7, 5.5, 8]], { color: '#ffb866', size: 0.034, k: 1.3, drift: [0.12, 0.1, -0.9] }); s.add(this.dust);
    addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') { this.px = e.clientX / innerWidth - 0.5; this.py = e.clientY / innerHeight - 0.5; } }, { passive: true });
  }
  /** 海报上的主角和车就是玩家自己现在这副样子 */
  wear() {
    const st = this.ctx.state, gear = gearLevels(st), van = vanLevels(st), k = JSON.stringify(van); this.hero.c.setGear(some(gear) ? gear : DEMO);
    if (k !== this.vanKey) { if (some(van)) this.van.setLevel(0, van); else if (this.vanKey) this.van.setLevel(0, KEYVAN); this.vanKey = k; this.relite = 2; }
  }
  /** 进场时设定画面基调与泛光 */
  look() {
    this.wear();
    const E = this.ctx.engine; reuseEnv(E, this.scene, ENV); E.bloom = { strength: 0.26, radius: 0.6, threshold: 1.25, haze: 0.02 };
    E.setLook({
      exposure: 1.02, contrast: 1.14, saturation: 1.1, warmth: 0.12, shadow: '#1c3540', shadowAmt: 0.2, light: '#ffcf8a', lightAmt: 0.08, vignette: 0.34, vignetteColor: '#260a12', grain: 0.03,
      ao: { radius: 0.6, power: 1.2, color: '#3a121c', far: 40 }, rays: { dir: [SUN.x, SUN.y, SUN.z], color: '#ff9c4a', strength: 0.2, length: 0.95 }, dof: { focus: 10, span: 2.4, near: 2.6, far: 30, max: 0.32 },
    });
  }
  road() {
    const s = this.scene, M = wetRoad(); this.maps = Object.values(M); this.maps.forEach((t) => t.repeat.set(2, 18));
    this.roadMat = new THREE.MeshStandardMaterial({ ...M, roughness: 1, normalScale: new THREE.Vector2(1, 1) });
    const road = new THREE.Mesh(new THREE.PlaneGeometry(14, 126), this.roadMat); road.rotation.x = -Math.PI / 2; road.position.set(0, 0, -48); road.receiveShadow = true; s.add(road);
    const base = new THREE.Mesh(new THREE.PlaneGeometry(400, 220), new THREE.MeshStandardMaterial({ color: '#6b3232', roughness: 1 })); base.rotation.x = -Math.PI / 2; base.position.set(0, -0.06, -100); s.add(base);
    const line = new THREE.MeshStandardMaterial({ color: '#f0bd6c', roughness: 0.62 });
    for (const x of [-6.1, 6.1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 126), line); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.008, -48); m.receiveShadow = true; s.add(m); }
    this.dash = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.24, 2.6).rotateX(-Math.PI / 2), line, 24); this.dash.receiveShadow = true; this.dash.frustumCulled = false; s.add(this.dash);
    const L = [0, 1, 2].map(streetBlock); // 每段街区三个版本：近处全细节、远处省面、倒影专用
    this.blocks = Array.from({ length: 3 }, () => { const g = new THREE.Group(), v = L.map((m) => { const o = m.clone(); o.frustumCulled = false; g.add(o); return o; }); v[2].layers.set(MIRROR); s.add(g); return { g, v }; });
    const rf = (this.rf = new Reflection(this.ctx.engine, { y: 0, far: 200 })); rf.apply(this.roadMat, { strength: 0.14, edge: 0.9, blur: 1.6, gloss: 0.72, warp: 0.08 }); rf.cam.layers.enable(MIRROR); rf.hide.push(road, base, this.dash, ...this.blocks.flatMap((b) => [b.v[0], b.v[1]])); s.userData.reflect = rf;
  }
  gang() {
    const s = this.scene, add = (kind, x, z, st, opt = {}) => { const c = createCharacter({ kind, seed: Math.round(x * 7 + z * 13 + 50), ...opt }); c.root.position.set(x, 0, z); s.add(c.root); return { c, x, z, st, ph: x * 1.7 + z }; };
    // 主角：抱着高高的金塔
    this.hero = add('player', 0.1, 1.5, { speed: 5.4, carry: 'stack', look: -0.62 }); this.hero.yaw = 0.62; this.hero.c.setBag(1); this.hero.c.root.scale.setScalar(1.14);
    this.tower = Array.from({ length: BARS }, () => { const m = new THREE.Mesh(goldGeo, goldMat); m.castShadow = true; this.hero.c.anchors.hands.add(m); return m; });
    const runner = add('runner', -1.5, 0.35, { speed: 5.8, carry: 'none' }), muscle = add('muscle', 1.95, 0.1, { speed: 5, carry: 'shoulder' }), smith = add('smith', -2.55, -1.9, { speed: 5.4, carry: 'two' });
    const sack = lootMesh('coin'); muscle.c.anchors.shoulder.add(sack);
    const art = lootMesh('painting', { seed: 1 }); art.scale.setScalar(0.72); smith.c.anchors.hands.add(art); runner.c.setBag(1);
    // 后排的保安和警车小而虚：用省面的模型，影子由简单的替身来投，不进倒影
    const lean = (fn) => { const { hi, lod } = toyTier; toyTier.hi = false; toyTier.lod = 0.55; try { return fn(); } finally { toyTier.hi = hi; toyTier.lod = lod; } };
    const guards = lean(() => [[-0.95, -7.2], [0.95, -8.6], [-4.4, -8.4]].map(([x, z]) => add('guard', x, z, { speed: 5.2 })));
    const dk = new Kit({ ao: 0 }); dk.add(sphere(0.52, 8, 6), '#000', 'matte', { y: 1.42 }); dk.add(cyl(0.4, 0.3, 0.75, 8, 0), '#000', 'matte', { y: 0.78 }); dk.both((q, s) => q.add(cyl(0.11, 0.13, 0.55, 6, 0), '#000', 'matte', { x: s * 0.15, y: 0.26, z: s * 0.22, rx: s * -0.5 })); const dg = dk.geometry(), dm = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    for (const a of guards) { a.c.mesh.castShadow = a.c.mesh.receiveShadow = false; const m = new THREE.Mesh(dg, dm); m.castShadow = true; a.c.root.add(m); this.rf.hide.push(a.c.root); }
    this.cast = [this.hero, runner, muscle, smith, ...guards];
    const van = (this.van = createVan()); van.setLevel(0, KEYVAN); // 新存档的海报用奶白配朱红的送奶车，加车顶架和防撞杠
    van.root.position.set(3.75, 0, -3.4); van.root.rotation.y = -0.14; van.setLoad(1, { pile: false }); s.add(van.root); // 车厢里的钱堆在这个角度看不见，不画
    this.lite = () => { van.root.traverse((o) => { if (o.name === 'caster') o.visible = true; else if (o.isMesh) o.castShadow = false; }); }; this.ctx.engine.onQuality.add(() => { this.relite = 2; }); this.relite = 2; // 车身影子也用替身
    // 两辆警车亮着大灯追上来，警灯把雾染成一红一蓝
    this.cops = [[-3.1, -14.5, 0.08], [1.7, -19, -0.03]].map(([x, z, yaw], i) => {
      const c = lean(() => createPolice({ kind: 'car' })); c.root.traverse((o) => { o.castShadow = false; }); this.rf.hide.push(c.root); c.root.position.set(x, 0, z); c.root.rotation.y = yaw; s.add(c.root);
      const L = [glow('#fff0c8', 1.5, 1.5), glow('#fff0c8', 1.5, 1.5), glow('#ff4a2a', 3.2, 0.9), glow('#5f8cff', 3.2, 0.9)]; L.forEach((g) => s.add(g)); return { c, x, z, L, i };
    });
    this.lamps = [glow('#ffe6b0', 1.1, 0.9), glow('#ffe6b0', 1.1, 0.9)]; this.lamps.forEach((g) => s.add(g));
  }
  bills() {
    // 纸币被身后的太阳照透：自发光贴图模拟透光
    const map = billMat.map, mat = new THREE.MeshStandardMaterial({ map, roughness: 0.7, side: THREE.DoubleSide, emissive: '#ffcf86', emissiveMap: map, emissiveIntensity: 0.42 });
    const g = new THREE.PlaneGeometry(0.36, 0.18, 4, 1), P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, Math.sin(P.getX(i) * 11) * 0.03); g.computeVertexNormals();
    const m = (this.billMesh = new THREE.InstancedMesh(g, mat, BILLS)); m.frustumCulled = false; m.castShadow = true; this.scene.add(m);
    const r = makeRng(5); this.bill = Array.from({ length: BILLS }, () => ({ x: r.range(-7, 7), y: r.range(0.3, 6.4), z: r.range(-16, 5.5), a: r.range(0, 6), w: r.range(1.5, 5), v: r.range(3, 7), s: r.range(0.8, 1.35) }));
    // 前景虚化大钞：贴图本身就是糊的，任何画质档都有景深感
    const soft = canvasTex(40, 24, (c, w, h) => { c.fillStyle = 'rgba(126,196,128,0)'; c.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) { c.fillStyle = `rgba(${150 - i * 8},${205 - i * 6},${140 - i * 4},${0.3 + i * 0.2})`; c.fillRect(4 + i * 1.5, 4 + i * 1.5, w - 8 - i * 3, h - 8 - i * 3); } c.fillStyle = 'rgba(66,140,86,.85)'; c.beginPath(); c.ellipse(w / 2, h / 2, 5, 5.5, 0, 0, 7); c.fill(); c.fillStyle = 'rgba(236,246,214,.7)'; c.fillRect(w / 2 - 1, h / 2 - 3, 2.4, 6); });
    this.front = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.46, 0.26), new THREE.MeshBasicMaterial({ map: soft, transparent: true, depthWrite: false, side: THREE.DoubleSide, color: new THREE.Color('#e8a860').multiplyScalar(0.7), fog: false }), NEAR); this.front.frustumCulled = false; this.front.renderOrder = 20; this.scene.add(this.front);
    this.rf.hide.push(this.front);
  }
  /** rect: 海报文字之外的空白区域；portrait 时人物收拢一点 */
  frame(W, H, rect, now) {
    const tall = H > W; this.tall = tall;
    this.rig.aim({ look: [tall ? 0 : 0.1, tall ? 1.5 : 1.52, 0], yaw: tall ? 0.02 : 0.015, pitch: tall ? 0.045 : 0.028, w: tall ? 4.7 : 5.5, h: tall ? 3.5 : 3.6, fov: 36, min: 5 });
    this.rig.frame(W, H, rect, now); this.asp = rect.w / rect.h; this.half = (rect.h / H) * Math.tan((36 * Math.PI) / 360);
    const d = this.rig.to.d; this.scene.fog.near = d + 9; this.scene.fog.far = d + 95; // 竖屏机位更远，雾跟着后移，主角始终清楚
  }
  update(dt) {
    this.t += dt; const t = this.t, E = this.ctx.engine;
    this.sky.material.uniforms.t.value = t; this.dust.userData.tick(t, E.ph);
    const run = t * SPEED; for (const m of this.maps) m.offset.y = -((run / 7) % 1);
    for (let i = 0; i < 24; i++) { let z = 14 - ((i * 5 + run) % 120); z = z < -92 ? z + 120 : z; _m.makeTranslation(i % 2 ? 2.1 : -2.1, 0.01, z); this.dash.setMatrixAt(i, _m); }
    this.dash.instanceMatrix.needsUpdate = true;
    this.blocks.forEach((b, i) => { const z = (b.g.position.z = 20 + BLOCK - ((run + i * BLOCK) % (BLOCK * 3))), d = this.camera.position.z - z; b.v[0].visible = d < 24 && d > -BLOCK; b.v[1].visible = d >= 24; b.v[2].visible = d > -BLOCK; });
    for (const a of this.cast) { a.c.root.position.x = a.x + Math.sin(t * 0.7 + a.ph) * 0.16; a.c.root.position.z = a.z + Math.sin(t * 0.53 + a.ph * 2) * 0.22; a.c.root.rotation.y = a.yaw || 0; a.c.animate(dt, a.st); }
    // 金塔：越往上晃得越厉害
    const sw = Math.sin(t * 2.3) * 0.5 + Math.sin(t * 3.7 + 1) * 0.3;
    this.tower.forEach((m, i) => { const k = (i / BARS) ** 1.55; m.position.set(0.1 + (sw + 0.35) * k * 0.6, i * 0.128, Math.cos(t * 2.9) * k * 0.13); m.rotation.set(0, i % 2 ? 0.08 : -0.06, -(sw + 0.35) * k * 0.42); });
    const V = this.van.root; V.position.x = 3.75 + Math.sin(t * 0.6) * 0.18; V.position.y = Math.abs(Math.sin(t * 9)) * 0.03; this.van.animate(dt, { speed: 9, steer: Math.sin(t * 0.6) * 0.2, damage: 0 }); if (this.relite && !--this.relite) this.lite();
    this.lamps.forEach((g, i) => g.position.set(V.position.x + (i ? 0.72 : -0.72) - 0.38, 0.95, V.position.z + 2.75));
    for (const p of this.cops) {
      const R = p.c.root, on = Math.sin(t * 11 + p.i * 2) > 0; R.position.x = p.x + Math.sin(t * 0.8 + p.i * 2) * 0.5; p.c.animate(dt, { speed: 9, steer: Math.sin(t * 0.8) * 0.3, siren: true, damage: 0 });
      p.L.forEach((g, j) => { const s = j & 1 ? 1 : -1; if (j < 2) g.position.set(R.position.x + s * 0.68, 0.72, p.z + 2.5); else { g.position.set(R.position.x + s * 0.5, 1.75, p.z + 0.3); g.material.opacity = on === (j === 2) ? 1 : 0.12; } });
    }
    this.bill.forEach((b, i) => {
      b.z -= b.v * dt; b.y += Math.sin(t * b.w + b.a) * 0.35 * dt; if (b.z < -18) { b.z = 6.2; b.y = 0.4 + ((i * 37 + t * 11) % 60) / 10; }
      _e.set(t * b.w * 0.6 + b.a, t * b.w * 0.45, Math.sin(t * b.w) * 0.9); _s.setScalar(b.s * clamp((6.2 - b.z) * 1.4, 0, 1)); _m.compose(_p.set(b.x + Math.sin(t * 0.9 + b.a) * 0.5, b.y, b.z), _q.setFromEuler(_e), _s); this.billMesh.setMatrixAt(i, _m);
    });
    this.billMesh.instanceMatrix.needsUpdate = true;
    this.rig.nx = damp(this.rig.nx, -this.px * 0.09, 2.5, dt); this.rig.ny = damp(this.rig.ny, this.py * 0.03, 2.5, dt);
    this.rig.update(dt);
    // 前景大钞挂在镜头前，跟着镜头走，慢慢翻转
    const c = this.rig.cur, C = this.camera, o = C.position; _z.set(c.x - o.x, c.y - o.y, c.z - o.z).normalize(); _x.set(-_z.z, 0, _z.x).normalize(); _y.crossVectors(_x, _z);
    for (let i = 0; i < NEAR; i++) {
      const [fx, fy, d, sc, w] = FRONT[i], k = d * this.half, u = fx * Math.min(this.asp, 1.25) * k + Math.sin(t * 0.31 + i * 2) * 0.14, v = fy * k + Math.sin(t * 0.43 + i) * 0.1;
      _p.copy(o).addScaledVector(_z, d).addScaledVector(_x, u).addScaledVector(_y, v); _e.set(Math.sin(t * w + i) * 0.75, Math.sin(t * w * 0.7 + i * 2) * 0.9, t * w * 0.35 + i); _m.compose(_p, _q.setFromEuler(_e), _s.setScalar(sc)); this.front.setMatrixAt(i, _m);
    }
    this.front.instanceMatrix.needsUpdate = true;
    if (E.look?.dof && E.look.rays) { const D = E.look.dof; D.focus = c.d - 0.6; } // 焦点始终在主角身上
  }
}
