// 小试玩几页共用的背景：标题海报那片落日底下，猫追着敞开车门的面包车跑，保安在后面撵。
// 比标题海报轻得多（没有街区、倒影、警车），进场只要搭四个人物一辆车。结果页按结局换个站法。
import * as THREE from 'three';
import { setupLight } from '../core/engine.js';
import { releaseScene } from '../core/shadow.js';
import { clamp, damp } from '../core/util.js';
import { initMaterials, billMat } from '../art/materials.js';
import { createCharacter } from '../art/characters.js';
import { createVan } from '../art/vehicles.js';
import { gearLevels, vanLevels } from '../data/stages.js';
import { Rig } from '../hub/rig.js';
import { posterSky, skyline, SUN, HAZE } from '../hub/posterSet.js';
import { glow, reuseEnv } from '../hub/surfaces.js';

const BILLS = 26, DASH = 12, GAP = 3.4, SPEED = 5.6, H = Math.PI / 2;
const ENV = { key: 'trial', top: '#8a5a50', mid: '#f0a45c', bottom: '#b86a34', ground: '#3a2226', k: 0.85, light: '#ffedd0', sun: { dir: [SUN.x, SUN.y + 0.08, SUN.z], color: '#ffc070', size: 0.3, k: 16 }, strips: [[3, 13, 16, [-9, 4, -7]], [3, 13, 20, [9, 4, -7]], [7, 3, 3, [-4, 7, 8]]] };
/** 得手：坐在车厢后沿上，两腿悬着，举手冲保安招呼。站着会从车顶穿出去 */
const PERCH = { L: [2.5, 0.3, 0.35, 0], R: [2.5, 0.3, 0.35, 0], lean: -0.04, headZ: 0.08, sit: 1 }, SEAT = 2.08, DROP = 0.4;
const SHRUG = { L: [0.35, 0.75, 1.5, 0], R: [0.35, 0.75, 1.5, 0], lean: -0.05, headZ: 0.2 };
/**
 * 各种站法。人和车都摆在一条朝 +X 开的路上，turn 是整条路转多少（run 横着跑过落日；win 迎着落日开远，正好看见车厢里的猫）
 * move 在不在跑；van 车的位置；cat / cops [x, z, 朝向]；ride 猫已经在车上；look / w / h 镜头对准哪、要装下多宽多高
 */
const SET = {
  run:    { turn: 0, move: 1, van: 4.1, cat: [-0.55, 0.75, H], cops: [[-2.6, 0.1, H], [-3.9, 1.0, H]], look: [-0.5, 1.6, 0], w: 6.8, h: 4.6 },
  win:    { turn: 1.2, move: 1, van: 1.5, ride: 1, cops: [[-2.6, 2.55, H], [-3.0, -0.75, H]], look: [0.2, 1.5, 0], w: 5.6, h: 4.2 },
  quiet:  { turn: 1.2, move: 1, van: 1.5, ride: 1, cops: null, look: [0.2, 1.5, 0], w: 5.6, h: 4.2 }, // 铃没响就走了，后面没人追
  busted: { turn: 0, move: 0, van: 8, cat: [0, 0.4, 0.15], cops: [[-1.35, 0.1, 0.9], [1.35, 0.05, -0.9]], look: [0, 1.4, 0], w: 5, h: 3.8 },
  empty:  { turn: 0.75, move: 0, van: 1.7, cat: [-1.75, 1.5, -0.55], cops: null, look: [0.1, 1.45, 0], w: 5.4, h: 4 },
};
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

export class Show {
  constructor(ctx) {
    this.ctx = ctx; const E = ctx.engine, s = (this.scene = new THREE.Scene()); this.camera = new THREE.PerspectiveCamera(36, 1, 0.2, 260); this.t = 0;
    initMaterials(E); s.background = new THREE.Color('#c8382a'); s.fog = new THREE.Fog(HAZE, 16, 100);
    // 主光从落日那头打过来，人物轮廓最亮；正面补一片柔光，脸看得清
    this.sun = setupLight(s, E, { env: 0.5, hemi: 0.85, sky: '#7fa8ac', ground: '#5e2836', color: '#ffa850', intensity: 9, dir: [6, 9, -16], size: 9, reflect: ENV }); this.sun.light.shadow.camera.far = 50; this.sun.light.shadow.radius = 4;
    const fill = new THREE.DirectionalLight('#ffeedd', 1.15); fill.position.set(-5, 5.5, 9); s.add(fill);
    this.sky = posterSky(); s.add(this.sky, skyline());
    const plane = (to, w, d, color, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-H), new THREE.MeshStandardMaterial({ color, roughness: 0.95 })); m.position.set(0, y, z); m.receiveShadow = true; to.add(m); };
    this.road = new THREE.Group(); s.add(this.road); plane(s, 400, 240, '#6b3232', -0.06, -98); plane(this.road, 240, 13, '#4a2b30', 0, 1.2); for (const z of [-4.9, 7.3]) { plane(this.road, 240, 0.15, '#f0bd6c', 0.012, z + (z < 0 ? 0.5 : -0.5)); plane(this.road, 240, 1.2, '#8a4a38', 0.02, z + (z < 0 ? -1 : 1)); }
    this.dash = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.7, 0.16).rotateX(-H), new THREE.MeshStandardMaterial({ color: '#f0bd6c', roughness: 0.7 }), DASH); this.dash.frustumCulled = false; this.dash.receiveShadow = true; this.road.add(this.dash);
    const add = (kind, seed, opt) => { const c = createCharacter({ kind, seed, ...opt }); this.road.add(c.root); return { c, st: { speed: 0, carry: 'none', action: 'none' }, x: 0, z: 0, ph: seed }; };
    this.cat = add('player', 1, { gear: gearLevels(ctx.state) }); this.cops = [add('guard', 3), add('guard', 8)];
    const van = (this.van = createVan()); van.setLevel(0, vanLevels(ctx.state)); van.root.rotation.y = H; this.road.add(van.root); van.setLoad(0.75);
    this.lamps = [glow('#ff4a2a', 4.2, 0.9), glow('#5f8cff', 4.2, 0.9)]; for (const g of this.lamps) s.add(g); // 警灯的红蓝光，只有被按住那幕亮
    // 从车厢里飞出来的钞票。随手撒的，不用真随机
    this.bills = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.34, 0.17), billMat, BILLS); this.bills.frustumCulled = false; this.road.add(this.bills);
    this.bill = Array.from({ length: BILLS }, (_, i) => ({ k: (i * 0.618) % 1, y: ((i * 0.377) % 1) * 1.7, z: (((i * 0.731) % 1) - 0.5) * 3, w: 1.6 + ((i * 0.29) % 1) * 3, a: i * 1.7 }));
    this.rig = new Rig(this.camera); this.rig.sway = 0.7; this.set('run');
  }
  /** 换站法，见 SET */
  set(kind) {
    const S = (this.S = SET[kind] || SET.run), V = this.van; this.kind = kind;
    this.road.rotation.y = S.turn; V.root.position.set(S.van, 0, 0); V.doors.open(1); V.setLoad(kind === 'empty' ? 0 : 0.75);
    const put = (o, a) => { o.c.root.visible = !!a; if (!a) return; [o.x, o.z] = a; o.c.root.position.set(a[0], 0, a[1]); o.c.root.rotation.y = a[2]; };
    if (S.ride) { this.floor = V.cargo.position.y; put(this.cat, [S.van - SEAT, 0, -H]); } else put(this.cat, S.cat);
    this.cops.forEach((o, i) => put(o, S.cops?.[i])); const c = this.cat.st; Object.assign(c, { speed: S.move && !S.ride ? SPEED : 0, action: 'none', sit: kind === 'busted', pose: S.ride ? PERCH : kind === 'empty' ? SHRUG : null, look: kind === 'run' ? -0.75 : 0 }); this.cat.c.setBag(kind === 'run' ? 0.8 : 0);
    for (const o of this.cops) Object.assign(o.st, { speed: S.move ? SPEED : 0, look: 0 }); for (const g of this.lamps) g.visible = kind === 'busted';
    this.bills.visible = S.move > 0;
    this.rig.aim({ look: S.look, yaw: 0.02, pitch: 0.05, w: S.w, h: S.h, fov: 36, min: 5 }, true);
  }
  /** 进场：接管画面基调 */
  look() {
    const E = this.ctx.engine; reuseEnv(E, this.scene, ENV); E.bloom = { strength: 0.26, radius: 0.6, threshold: 1.25, haze: 0.02 };
    E.setLook({ exposure: 1.02, contrast: 1.14, saturation: 1.1, warmth: 0.12, shadow: '#1c3540', shadowAmt: 0.2, light: '#ffcf8a', lightAmt: 0.08, vignette: 0.32, vignetteColor: '#260a12', grain: 0.03, ao: { radius: 0.6, power: 1.1, color: '#3a121c', far: 40 }, rays: { dir: [SUN.x, SUN.y, SUN.z], color: '#ff9c4a', strength: 0.18, length: 0.95 } });
  }
  /** rect：页面留给画面的那块空白 */
  frame(W, H2, rect, now) { this.rig.frame(W, H2, rect, now); }
  release() { releaseScene(this.scene); }

  update(dt) {
    const t = (this.t += dt), S = this.S, run = S.move * t * SPEED; this.sky.material.uniforms.t.value = t;
    for (let i = 0; i < DASH; i++) { _m.makeTranslation(DASH * GAP * 0.5 - ((run + i * GAP) % (DASH * GAP)), 0.012, 1.9); this.dash.setMatrixAt(i, _m); } this.dash.instanceMatrix.needsUpdate = true;
    const V = this.van.root; if (S.move) { V.position.x = S.van + Math.sin(t * 0.8) * 0.16; V.position.y = Math.abs(Math.sin(t * 8.5)) * 0.03; } this.van.animate(dt, { speed: S.move ? 8 : 0, steer: 0, damage: 0 });
    const c = this.cat, R = c.c.root.position; if (S.ride) { R.set(V.position.x - SEAT, V.position.y + this.floor - DROP, 0); PERCH.L[0] = 2.5 + Math.sin(t * 7) * 0.3; PERCH.R[0] = 2.5 - Math.sin(t * 7) * 0.3; } else if (S.move) R.x = c.x + Math.sin(t * 1.3) * 0.3;
    c.c.animate(dt, c.st);
    for (let i = 0; i < this.cops.length; i++) { const o = this.cops[i]; if (!o.c.root.visible) continue; if (S.move) o.c.root.position.x = o.x + Math.sin(t * (1.1 + i * 0.23) + o.ph) * 0.34 - (S.ride ? 0.4 : 0); o.c.animate(dt, o.st); }
    if (this.bills.visible) {
      for (let i = 0; i < BILLS; i++) {
        const b = this.bill[i], k = (b.k + t * 0.3) % 1; _e.set(t * b.w + b.a, t * b.w * 0.7, Math.sin(t * b.w)); _s.setScalar(clamp(k * 8, 0, 1) * clamp((1 - k) * 6, 0, 1));
        _m.compose(_p.set(V.position.x - 2.3 - k * 6.5, 0.95 + b.y * k + Math.sin(k * 5 + b.a) * 0.25, b.z * (0.2 + k)), _q.setFromEuler(_e), _s); this.bills.setMatrixAt(i, _m);
      }
      this.bills.instanceMatrix.needsUpdate = true;
    }
    if (this.kind === 'busted') { const on = Math.sin(t * 9) > 0; for (let i = 0; i < 2; i++) { const g = this.lamps[i]; g.position.set(i ? 2.6 : -2.6, 1.9, -1.6); g.material.opacity = damp(g.material.opacity, on === !i ? 1 : 0.1, 22, dt); } }
    this.rig.update(dt);
  }
}
