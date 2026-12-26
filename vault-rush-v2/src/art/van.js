// 主角面包车：奶油 + 朱红双色复古送奶车。车头 +Z，后门在 −Z，原点在地面中心。
// 几何体在 vanBody.js，车灯、接触阴影、喷焰在 carlights.js；这里负责组装、改装换件与动画。
import * as THREE from 'three';
import { Kit, cachedGeo } from './kit.js';
import { toyMat, glassMat, cashMat, goldMat } from './materials.js';
import { cashGeo, goldGeo } from './loot.js';
import { clamp, damp, smooth, makeRng } from '../core/util.js';
import { wheel, caster, lodKey, trimmed } from './carkit.js';
import { buildShell, buildRoof, buildMods, buildBumper, buildTail, buildDoor, buildDamage, decalGeo, doorDecalGeo, vanDecals, vanSurf, rearAxle, FLOOR } from './vanBody.js';
import { toyTier } from './toyShader.js';
import { LightKit, nitroFlame, CH } from './carlights.js';
import { Sprites } from './fx.js';

const TYRE = [{ w: 0.25 }, { w: 0.31, ring: '#1f6f6b' }, { w: 0.39, white: false, cap: 'gold', blocks: true }];
const wheelGeo = (tier, s) => cachedGeo('van_wheel' + tier + s + lodKey(), (k) => trimmed(() => { wheel(k, { R: 0.4, seg: [12, 16, 24][lodKey()], lite: !toyTier.hi, sides: [s], ...TYRE[tier] }); })); // 左右各一款，只做朝外的一面
const TAIL = { m: null }; // 尾灯：行车 / 刹车两套共享材质（懒创建）
const tailMats = () => (TAIL.m ||= [0.9, 2.1].map((g) => { const m = toyMat.clone(); m.glow.value = g; m.userData.shared = true; return m; }));

// 车窗：带一点青的深色玻璃，看得见座椅，又映得出天光
let _win = null;
const winMat = () => { if (!_win) { _win = new THREE.MeshStandardMaterial({ color: '#123234', roughness: 0.05, transparent: true, opacity: 0.42, depthWrite: false }); _win.onBeforeCompile = glassMat.onBeforeCompile; _win.customProgramCacheKey = glassMat.customProgramCacheKey; _win.userData.shared = true; } _win.envMap = glassMat.envMap; return _win; };

/** 灯与影：大灯、转向灯、尾灯、高位刹车灯、氮气喷口各一片光晕，外加车底阴影和尾灯映红的地面 */
function buildLights(body, Z0) {
  const q = new LightKit(), F = [0, 0, 1], R = [0, 0, -1], zc = (2.5 + Z0) / 2, len = 2.5 - Z0;
  q.shadow(1.9, len + 0.1, { z: zc, a: 0.62, soft: 0.55 }); for (const z of [1.52, rearAxle(Z0)]) q.shadow(2.05, 0.62, { z, a: 0.5, soft: 0.24 });
  for (const s of [1, -1]) {
    q.pool(0.5 * s, Z0 - 1.0, 1.7, 2.0, '#ff2410', 0.34, 'brake');
    q.halo(0.655 * s, 0.86, 2.55, 0.8, '#ffdf9e', 0.7, 'head', F).beam(0.655 * s, 0.86, 2.56, [0.02 * s, -0.045, 1], 10, 0.16, 2.1, '#ffd995', 0.3);
    q.halo(0.855 * s, 0.6, Z0 - 0.12, 0.42, '#ff3018', 0.34, 'head', R).halo(0.855 * s, 0.6, Z0 - 0.12, 0.85, '#ff1c08', 0.75, 'brake', R);
    q.halo(0.62 * s, 2.21, Z0 - 0.06, 0.26, '#ff3018', 0.34, 'head', R).halo(0.62 * s, 2.21, Z0 - 0.06, 0.6, '#ff1c08', 0.6, 'brake', R);
    q.halo(0.3 * s, 0.31, Z0 - 0.3, 1.3, '#4fb4ff', 0.7, 'boost', null, 0.3);
  }
  q.pool(0, Z0 - 0.9, 1.9, 1.7, '#ff2a14', 0.15, 'head').halo(0, 2.335, Z0 - 0.04, 0.7, '#ff1c08', 0.3, 'brake', R).pool(0, Z0 - 1.9, 2.1, 3.2, '#3f9dff', 0.75, 'boost');
  return q.build(body);
}

/**
 * createVan({level}) → 面包车。
 * root 放进场景；body 为悬挂以上部分；wheels = [左前,右前,左后,右后]；cargo 原点 = 车厢地板中心，cargoSize 为可用空间。
 * setLoad(ratio)：车身下沉；若 cargo 里没有放入实物，会自动显示一堆示意用的钞票金条（opts.pile=false 可关）。
 * setLevel(lv, {armor,engine,nitro,tires,cargo})：改装外观，各项取升级等级。cargo 会加长车厢并更新 cargoSize。
 * setRoof(visible)：隐藏车顶与行李架，俯视时能看见车厢里的货。
 * setLights({head, beam, shadow, ground})：大灯光晕 0~1、光锥 0~1（缺省跟着 scene.userData.night 走）、车底阴影开关、车身离地高度（影子留在地上）
 * animate(dt, {speed, steer(-1..1), boost, brake, damage(0..1)})
 */
export function createVan({ level = 0 } = {}) {
  const root = new THREE.Group(), body = new THREE.Group(), shell = new THREE.Group(); root.add(body); body.add(shell); root.name = 'van';
  const cargo = new THREE.Object3D(), cargoSize = { x: 1.7, y: 1.32, z: 3.0 }; body.add(cargo);
  const wheels = Array.from({ length: 4 }, (_, i) => { const w = new THREE.Mesh(wheelGeo(0, i & 1 ? -1 : 1), toyMat); w.castShadow = w.receiveShadow = true; w.rotation.order = 'YXZ'; root.add(w); return w; });
  const van = { root, body, wheels, cargo, cargoSize, length: 5 }, mesh = (g, m = toyMat, cast = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; return o; };
  const hinges = [1, -1].map((s) => { const h = new THREE.Group(); h.add(mesh(cachedGeo('van_door' + s + lodKey(), (k) => trimmed(() => { buildDoor(k, s); }))), mesh(cachedGeo('van_doorq' + s, () => doorDecalGeo(s)), vanDecals(), false)); body.add(h); return h; });
  let doorT = 0; van.doors = { open(t) { doorT = clamp(t, 0, 1.05); hinges[0].rotation.y = -doorT * 1.95; hinges[1].rotation.y = doorT * 1.95; }, get value() { return doorT; } };
  let hull = null, hullHi = null, bodyMesh, roofMesh, glass, bumper, tail, decal, dmg, lights = null, flame = null, dmgN = 0, Z0 = -2.5, roofOn = true, zr = -1.5;
  const lamp = { head: 1, beam: null, shadow: 1, ground: 0 };
  // 冒烟（损伤）
  const smoke = new Sprites(14); smoke.mesh.visible = false; root.add(smoke.mesh); const puffs = Array.from({ length: 12 }, (_, i) => ({ t: i / 12, k: 0.7 + ((i * 7) % 5) * 0.12 }));
  // 示意货堆
  const pileC = new THREE.InstancedMesh(cashGeo, cashMat, 260), pileG = new THREE.InstancedMesh(goldGeo, goldMat, 40); const pile = new THREE.Group(); pile.add(pileC, pileG); pile.visible = false; body.add(pile);
  for (const p of [pileC, pileG]) { p.castShadow = false; p.receiveShadow = true; p.frustumCulled = false; }
  function layoutPile() {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), r = makeRng(5); let n = 0, g = 0;
    const rows = Math.floor(cargoSize.z / 0.21), spots = [];
    for (let l = 0; l < 8; l++) for (let z = 0; z < rows - l * 1.6; z++) for (let c = 0; c < 4; c++) spots.push([l, z, c]);
    for (const [l, z, c] of spots) { p.set(-0.62 + c * 0.41 + r.range(-0.02, 0.02), l * 0.124 + 0.002, cargoSize.z / 2 - 0.12 - z * 0.21); q.setFromEuler(e.set(0, r.range(-0.13, 0.13), 0)); if (n < 260) pileC.setMatrixAt(n++, m.compose(p, q, one)); }
    for (let i = 0; i < 40; i++) { const c = i % 3, l = Math.floor(i / 9), z = Math.floor(i / 3) % 3; p.set(-0.48 + c * 0.48 + (l % 2) * 0.05, l * 0.133, -cargoSize.z / 2 + 0.16 + z * 0.24 + l * 0.05); q.setFromEuler(e.set(0, r.range(-0.08, 0.08), 0)); pileG.setMatrixAt(g++, m.compose(p, q, one)); }
    pileC.instanceMatrix.needsUpdate = pileG.instanceMatrix.needsUpdate = true;
  }
  let load = 0;
  van.setLoad = (ratio, { pile: want } = {}) => { load = clamp(ratio, 0, 1.2); const show = load > 0.01 && (want ?? cargo.children.length === 0); pile.visible = show; if (show) { pileC.count = Math.round(260 * Math.min(1, load)); pileG.count = Math.round(27 * smooth(clamp(load * 1.3 - 0.2, 0, 1))); } return van; };
  let lastKey = '';
  van.setLevel = (lv = 0, o = {}) => {
    const L = { armor: 0, engine: 0, nitro: 0, tires: 0, cargo: 0 };
    if (Object.keys(o).length) Object.assign(L, o); else if (lv) Object.assign(L, { armor: lv, engine: lv, nitro: Math.max(0, lv - 1), tires: Math.floor(lv / 2), cargo: lv });
    const key = Object.values(L).join(); if (key === lastKey) return van; lastKey = key;
    const ext = Math.min(0.9, L.cargo * 0.07); Z0 = -2.5 - ext; van.length = 5 + ext; van.rear = Z0; zr = rearAxle(Z0);
    for (const m of [bodyMesh, roofMesh, glass, bumper, tail, decal, dmg]) if (m) { shell.remove(m); m.geometry.dispose(); }
    for (const m of [lights, flame]) if (m) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); }
    const S = vanSurf(Z0), k = new Kit({ ao: 0.16 }), lit = new Kit(), rk = new Kit({ ao: 0.12 }), bk = new Kit({ ao: 0.1 });
    const gl = new Kit({ ao: 0 }); trimmed(() => { buildShell(k, gl, L, Z0); buildMods(k, S, L, Z0, zr); buildTail(k, lit, Z0); }); bodyMesh = mesh(k.geometry()); glass = mesh(gl.geometry(), winMat(), false); glass.renderOrder = 1; glass.onBeforeRender = winMat; tail = mesh(lit.geometry(), tailMats()[0], false);
    trimmed(() => { buildRoof(rk, S, Z0, L); buildBumper(bk, S); }); roofMesh = mesh(rk.geometry()); roofMesh.visible = roofOn; bumper = mesh(bk.geometry()); decal = mesh(decalGeo(S, Z0), vanDecals(), false);
    dmg = mesh(buildDamage(S, Z0), toyMat, false); dmgN = dmg.geometry.index.count; dmg.visible = false; shell.add(bodyMesh, roofMesh, glass, bumper, tail, decal, dmg);
    hull?.removeFromParent(); hull = caster('van' + ext.toFixed(2), { w: 0.92, y0: 0.42, y1: 2.28, zf: 2.42, zft: 1.75, zb: Z0 + 0.04 }, null, true); shell.add(hull); hullHi = null; // 中低画质由它顶替车身投影（车尾敞着，光照得进车厢）
    lights = buildLights(body, Z0); root.add(lights); flame = nitroFlame([[0.3, 0.31, Z0 - 0.2], [-0.3, 0.31, Z0 - 0.2]]); body.add(flame);
    const tier = L.tires >= 4 ? 2 : L.tires >= 1 ? 1 : 0, tx = [0.85, 0.87, 0.92][tier]; wheels.forEach((m, i) => { m.geometry = wheelGeo(tier, i & 1 ? -1 : 1); m.position.set(i & 1 ? -tx : tx, 0.4, i < 2 ? 1.52 : zr); });
    hinges.forEach((h, i) => h.position.set(i ? -0.95 : 0.95, 1.17, Z0 - 0.02));
    cargoSize.z = 3.1 + ext; cargo.position.set(0, FLOOR, 0.75 - cargoSize.z / 2); pile.position.copy(cargo.position); layoutPile(); van.setLoad(load); van.levels = L;
    return van;
  };
  van.setRoof = (v) => { roofOn = v; roofMesh.visible = v; return van; };
  van.setLights = (o) => { Object.assign(lamp, o); return van; };
  van.setLevel(level); if (!bodyMesh) { lastKey = ''; van.setLevel(0, { armor: 0 }); }
  // —— 动画
  const a = { t: 0, sp: 0, pitch: 0, pv: 0, roll: 0, rv: 0, y: 0, yv: 0, boost: 0, steer: 0, brake: 0 };
  van.animate = (dt, { speed = 0, steer = 0, boost = false, brake = false, damage = 0 } = {}) => {
    dt = Math.min(dt, 0.1); a.t += dt;
    const acc = clamp((speed - a.sp) / Math.max(dt, 1e-3), -30, 30); a.sp = speed;
    a.steer = damp(a.steer, clamp(steer, -1, 1), 12, dt);
    for (let i = 0; i < 4; i++) { wheels[i].rotation.x += (speed * dt) / 0.4; if (i < 2) wheels[i].rotation.y = a.steer * 0.42; }
    if (hullHi !== toyTier.hi) { hullHi = toyTier.hi; hull.visible = !hullHi; bodyMesh.castShadow = roofMesh.castShadow = bumper.castShadow = hullHi; for (const w of wheels) w.castShadow = hullHi; }
    // 弹簧悬挂
    const run = clamp(Math.abs(speed) / 20, 0, 1), tp = clamp(-acc * 0.0045, -0.07, 0.08) - (boost ? 0.03 : 0), tr = a.steer * clamp(speed / 22, -1, 1) * 0.075, ty = -0.1 * load;
    a.pv += ((tp - a.pitch) * 130 - a.pv * 11) * dt; a.pitch += a.pv * dt; a.rv += ((tr - a.roll) * 120 - a.rv * 10) * dt; a.roll += a.rv * dt; a.yv += ((ty - a.y) * 150 - a.yv * 10 + (Math.random() - 0.5) * 26 * run) * dt; a.y += a.yv * dt;
    body.position.y = a.y; body.rotation.x = a.pitch; body.rotation.z = a.roll + (damage > 0.5 ? (damage - 0.5) * 0.05 : 0);
    if (Math.abs(speed) < 0.1 && !boost) body.position.y += Math.sin(a.t * 38) * 0.0022; // 怠速抖动
    // 灯：刹车快亮慢灭；大灯在重伤后一闪一闪
    const stop = brake || (speed < 0.2 && acc < -1); a.brake = damp(a.brake, stop ? 1 : 0, stop ? 30 : 9, dt); tail.material = tailMats()[a.brake > 0.5 ? 1 : 0];
    a.boost = damp(a.boost, boost ? 1 : 0, boost ? 22 : 9, dt); flame.visible = a.boost > 0.03; flame.userData.u.uK.value = a.boost; flame.userData.u.uT.value = a.t % 60;
    const c = lights.userData.ch, bad = damage > 0.7 && Math.sin(a.t * 31) * Math.sin(a.t * 7.3) > 0.35 ? 0.25 : 1; c[CH.on] = 1; lights.userData.head = lamp.head * bad; lights.userData.beam = lamp.beam === null ? undefined : lamp.beam * bad; c[CH.brake] = a.brake; c[CH.boost] = a.boost * (0.86 + 0.14 * Math.sin(a.t * 61) * Math.sin(a.t * 37)); lights.userData.u.uGround.value = lamp.ground; lights.geometry.setDrawRange(lamp.shadow ? 0 : 18, Infinity);
    // 损伤：掉漆 → 保险杠歪 → 冒烟
    dmg.visible = damage > 0.04; if (dmg.visible) dmg.geometry.setDrawRange(0, Math.floor((dmgN / 3) * Math.min(1, damage * 1.1)) * 3);
    const bd = clamp((damage - 0.35) / 0.5, 0, 1); bumper.rotation.z = -bd * 0.16 + (bd > 0.6 ? Math.sin(a.t * 22) * 0.012 * run : 0); bumper.position.set(0, -bd * 0.06, bd * 0.03);
    const sm = clamp((damage - 0.4) / 0.6, 0, 1); smoke.begin();
    if (sm > 0) for (const [i, p] of puffs.entries()) { p.t = (p.t + dt * (0.55 + sm * 0.4)) % 1; const u = p.t, g = damage > 0.75 ? 0.13 : 0.42; smoke.puff((i & 1 ? 1 : -1) * (0.72 + u * 0.95) + Math.sin(p.k * 40 + u * 2) * 0.12, 1.15 + u * 2.3, 2.35 - u * clamp(speed * 0.16, 0, 3.4), (0.3 + u * 0.62) * (0.6 + sm * 0.4), g, g * 0.92, g * 0.86, (0.3 + 0.16 * sm) * Math.min(1, sm * 3) * Math.min(1, u * 8), u, p.k * 9); } // 从车头两侧往外飘：追车视角看得见，又不挡正前方的路
    smoke.end();
  };
  van.animate(0.001, {});
  return van;
}
