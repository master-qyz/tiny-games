// 模型陈列室：dev 服务器下打开 /tools/gallery.html?set=loot。拖拽旋转，滚轮缩放。截图脚本见 gallery.mjs
import * as THREE from 'three';
import { Engine, setupLight } from '../src/core/engine.js';
import { initMaterials } from '../src/art/materials.js';
import * as L from '../src/art/loot.js';
import * as P from '../src/art/props.js';
import '../src/art/cast3/folk.js';
import '../src/art/cast3/bank.js'; // 画廊不经过抢劫入口，先把人登记齐
import '../src/art/cast3/special.js';
import * as C from '../src/art/characters.js';
import * as Vh from '../src/art/vehicles.js';
import * as City from '../src/art/city.js';
import * as FX from '../src/art/fx.js';
import { banks } from '../src/data/places.js';

const Q = new URLSearchParams(location.search);
const engine = new Engine(document.getElementById('gl'), { quality: Q.get('q') || 'high' });
engine.auto = false;
initMaterials(engine);
const ani = []; // 每帧推进的动画
const reg = (o) => { ani.push(o); return o; };
const inst = (geo, material, slots) => { const m = new THREE.InstancedMesh(geo, material, slots.length); const M = new THREE.Matrix4(); slots.forEach((s, i) => m.setMatrixAt(i, M.makeTranslation(s.x, s.y, s.z))); m.castShadow = m.receiveShadow = true; return m; };
const put = (o, x = 0, y = 0, z = 0, ry = 0) => { o.position.set(x, y, z); o.rotation.y = ry; return o; };
const char = (kind, state = {}, opt = {}, bag = 0) => { const c = C.createCharacter({ kind, seed: 1, ...opt }); c.setBag(bag); reg((dt) => c.animate(dt, state)); return c; };

function stackOf(n) { const g = new THREE.Group(); for (let i = 0; i < n; i++) { const b = L.lootMesh('gold'); b.position.set(Math.sin(i * 0.5) * 0.015 * i, i * 0.13, 0); b.rotation.y = (i % 3 - 1) * 0.06; g.add(b); } return g; }
const SETS = {
  loot: () => ['cash', 'gold', 'coin', 'jewel', 'bond', 'watch', 'ledger', 'diamond', 'box'].map((t) => [t, L.lootMesh(t), 0.7]),
  big: () => [['painting', L.lootMesh('painting', { seed: 1 }), 2], ['pallet', L.lootMesh('pallet'), 2], ['statue4', L.lootMesh('statue', { skin: 4 }), 2], ['statue5', L.lootMesh('statue', { skin: 5 }), 2.4], ['stack', stackOf(9), 1.2]],
  paintings: () => Array.from({ length: 8 }, (_, i) => ['画' + i, L.lootMesh('painting', { seed: i }), 1.6]),
  trophy: () => banks().map((b) => [b.trophy.name, L.lootMesh('trophy', { skin: b.skin }), 1]),
  shelf: () => {
    const s = P.cashShelf(); s.add(inst(L.cashGeo, L.cashMat, s.userData.slots.slice(0, 40)));
    const r = P.goldRack(); r.add(inst(L.goldGeo, L.goldMat, r.userData.slots));
    const c = P.coinPile(); for (const v of c.userData.slots) { const b = L.lootMesh('coin', { seed: v.x * 9 }); b.position.copy(v); c.add(b); }
    const w = P.depositWall(); w.userData.doors[3].open(1); w.userData.doors[4].open(0.4);
    return [['cashShelf', s, 2.3], ['goldRack', r, 2.2], ['coinPile', c, 2], ['depositWall', w, 2.3]];
  },
  cases: () => {
    const a = P.displayCase(), j = L.lootMesh('jewel'); j.position.copy(a.userData.top); a.add(j);
    const b = P.displayCase(); b.userData.shatter();
    const e = P.easel(), p = L.lootMesh('painting', { seed: 2 }); p.position.copy(e.userData.top); p.rotation.x = e.userData.tilt; e.add(p);
    const m = P.paintingMount(), p2 = L.lootMesh('painting', { seed: 3 }); p2.position.copy(m.userData.top); p2.rotation.x = m.userData.tilt; m.add(p2);
    const d = P.pedestal(), t = L.lootMesh('trophy', { skin: 4 }); t.position.copy(d.userData.top); d.add(t);
    return [['displayCase', a, 1.8], ['shattered', b, 1.8], ['easel', e, 2], ['paintingMount', m, 2], ['pedestal', d, 1.8]];
  },
  door: () => { const a = P.vaultDoor(), b = P.vaultDoor(); b.userData.open(0.75); const g = P.gate(); g.userData.burn(0.6); const g2 = P.gate(); g2.userData.open(0.5); return [['门关', a, 5], ['门开', b, 6], ['gate 熔切', g, 2.6], ['gate 半开', g2, 2.6]]; },
  props: () => ['securityCam', 'laserPost', 'drillRig', 'winchHook', 'flashbang', 'crate', 'plant', 'desk', 'lamp', 'barrier'].map((n) => { const o = P[n](); if (o.userData.spin) reg((dt) => o.userData.spin(dt, true)); return [n, o, { desk: 2.2, barrier: 2, crate: 1.4 }[n] || 1]; }).concat([['sign', P.sign('金库重地'), 2]]),
  chars: () => ['player', 'runner', 'muscle', 'smith', 'guard', 'swat', 'civ', 'civ'].map((k, i) => [k, char(k, {}, { seed: i }, k === 'player' ? 0.6 : 0).root, 1.15]),
  charsBack: () => ['player', 'runner', 'muscle', 'smith', 'guard', 'swat', 'civ', 'civ'].map((k, i) => { const c = char(k, {}, { seed: i + 3 }, k === 'player' ? 1 : 0); c.root.rotation.y = Math.PI; return [k, c.root, 1.15]; }),
  poses: () => {
    const mk = (n, st, add, kind = 'player', bag = 0.4) => { const c = char(kind, st, {}, bag); add?.(c); const g = new THREE.Group(); g.add(c.root); return [n, g, 1.5]; };
    return [
      mk('idle', {}), mk('走', { speed: 2.6 }), mk('跑', { speed: 6.5 }),
      mk('stack', { speed: 3, carry: 'stack' }, (c) => c.anchors.hands.add(stackOf(5))),
      mk('shoulder', { speed: 2.4, carry: 'shoulder' }, (c) => { const b = L.lootMesh('coin'); b.rotation.z = 1.2; c.anchors.shoulder.add(b); }),
      mk('two', { speed: 2, carry: 'two' }, (c) => c.anchors.hands.add(L.lootMesh('painting', { seed: 1 }))),
      mk('push', { speed: 2, carry: 'push' }), mk('pull', { speed: 2, carry: 'pull' }),
      mk('grab', { action: 'grab' }), mk('pick', { action: 'pick' }), mk('cut', { action: 'cut' }), mk('smash', { action: 'smash' }), mk('throw', { action: 'throw' }),
      mk('stun', { stun: true }, null, 'guard'), mk('scared', { scared: true }, null, 'runner'), mk('guard跑', { speed: 5.5 }, null, 'guard'),
    ];
  },
  van: () => { const a = Vh.createVan(), b = Vh.createVan({ level: 0 }); b.doors.open(1); b.setLoad(0.8); b.root.rotation.y = Math.PI; return [['van', a.root, 4], ['van 后', b.root, 4]]; },
  vanUp: () => { const lv = [{ armor: 1, engine: 1, nitro: 1, tires: 1, cargo: 1 }, { armor: 4, engine: 4, nitro: 4, tires: 3, cargo: 6 }, { armor: 10, engine: 10, nitro: 8, tires: 6, cargo: 14 }]; return lv.map((l, i) => { const v = Vh.createVan(); v.setLevel(i * 5, l); reg((dt) => v.animate(dt, { speed: 0, boost: i === 2, damage: i === 1 ? 0.8 : 0 })); if (i === 1) v.root.rotation.y = 0.5; return ['Lv' + i, v.root, 4.4]; }); },
  vanBoost: () => { const v = Vh.createVan(); v.setLevel(3, { armor: 5, engine: 5, nitro: 4, tires: 4, cargo: 5 }); v.setLoad(0.7); v.doors.open(0.3); reg((dt) => v.animate(dt, { speed: 30, steer: 0.4, boost: true, brake: true, damage: 0.8 })); const c = Vh.createVan(); c.setRoof(false); c.setLoad(1); const g = new THREE.Group(); g.add(v.root); v.root.rotation.y = Math.PI; return [['氮气', g, 5], ['掀顶', c.root, 4]]; },
  police: () => ['car', 'suv', 'truck'].map((k) => { const v = Vh.createPolice({ kind: k }); reg((dt) => v.animate(dt, { speed: 0, siren: true })); return [k, v.root, 3.8]; }),
  traffic: () => ['sedan', 'taxi', 'pickup', 'bus', 'sedan', 'van'].map((k, i) => { const v = Vh.createTraffic(i, { kind: k }); return [k, v.root, k === 'bus' ? 4.6 : 3.8]; }),
  road: () => [['barricade', Vh.createBarricade(), 3.6], ['spike', Vh.spikeStrip(3), 3.4], ['ramp', Vh.ramp(), 5], ['cone', Vh.cone(), 1.2], ['barrel', Vh.barrel(), 1.4], ['roadSign', Vh.roadSign('港口 2km'), 3]],
  heli: () => { const h = Vh.createHeli(); h.position.y = 3; const g = new THREE.Group(); g.add(h); reg((dt) => h.animate(dt, {})); return [['heli', g, 9]]; },
  train: () => { const t = Vh.createTrain(2); t.rotation.y = 0.9; return [['train', t, 20]]; },
  street: () => [['lamp', City.streetLamp(), 3], ['tree0', City.tree(0), 3], ['tree1', City.tree(1), 3], ['tree2', City.tree(2), 3], ['billboard', City.billboard(), 8], ['container', City.container(1), 7], ['crane', City.crane(), 12]],
};
for (const k of ['suburb', 'downtown', 'market', 'highway', 'harbor', 'canyon']) SETS['city_' + k] = () => { const th = { key: k, time: { suburb: 'dusk', downtown: 'sunset', market: 'night', highway: 'dawn', harbor: 'rain', canyon: 'sunset' }[k] }; return Array.from({ length: 7 }, (_, i) => ['b' + i, City.buildingMesh(i, th), 11]); };
for (const t of ['dusk', 'sunset', 'night', 'dawn', 'rain']) SETS['sky_' + t] = () => [['tree', City.tree(0), 6], ['lamp', City.streetLamp(), 4], ['tree', City.tree(2), 6], ['tree', City.tree(1), 6]];
SETS.fx = () => ['spark', 'smoke', 'cash', 'coin', 'glass', 'dust', 'star', 'fire', 'rain', 'confetti'].map((k) => { const p = new FX.Particles(80), g = new THREE.Group(); g.add(p.object); let t = 9; reg((dt) => { t += dt; if (t > 0.35) { t = 0; p.emit(k, { x: 0, y: 0.4, z: 0 }, 12, { speed: 1.4 }); } p.update(dt); }); return [k, g, 2.2]; }).concat([(() => { const c = new FX.CashRain({ count: 70, area: [3, 3, 2] }); c.start(true); reg((dt) => c.update(dt)); return ['CashRain', c.object, 4]; })()]);

let scene, camera = new THREE.PerspectiveCamera(32, 1, 0.1, 1200), view = { yaw: 0.45, pitch: 0.42, dist: 0, tx: 0, ty: 0.6, tz: 0 }, tags = [], sky = null;
function show(name, o = {}) {
  ani.length = 0; scene = new THREE.Scene(); tags = [];
  const night = o.time || (name.startsWith('sky_') ? name.slice(4) : undefined); const pal = City.palette(night || 'dusk');
  const isCity = name.startsWith('city_');
  scene.background = new THREE.Color(o.bg || '#d9bf8a');
  if (night || isCity) {
    const time = night || { suburb: 'dusk', downtown: 'sunset', market: 'night', highway: 'dawn', harbor: 'rain', canyon: 'sunset' }[name.slice(5)];
    const p = City.palette(time);
    setupLight(scene, engine, { hemi: p.hemi.intensity, sky: p.hemi.sky, ground: p.hemi.ground, color: p.sun.color, intensity: p.sun.intensity, dir: p.sun.dir.map((v) => v * (isCity ? 4 : 1)), size: isCity ? 60 : 14 });
    scene.traverse((l) => { if (l.isDirectionalLight) { l.shadow.camera.far = 200; } });
    sky = City.skyDome(time); scene.add(sky); scene.fog = new THREE.Fog(p.fog, 60, 260);
    o.floor ??= p.road;
  } else { sky = null; setupLight(scene, engine, { size: name === 'train' || name === 'vanUp' ? 16 : 9 }); }
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: o.floor || '#e8d3a6', roughness: 0.9 }));
  floor.receiveShadow = true; scene.add(floor);
  const items = SETS[name](); let list = items;
  if (o.only) list = items.filter((_, i) => o.only.includes(i));
  // 排成若干行
  const cols = o.cols || Math.ceil(Math.sqrt(list.length * 2.2)); let z = 0, maxW = 0, i = 0; const rows = [];
  while (i < list.length) rows.push(list.slice(i, (i += cols)));
  const rowD = rows.map((r) => Math.max(...r.map((x) => x[2])) * (o.gap || 1.35));
  const total = rowD.reduce((a, b) => a + b, 0); z = -total / 2;
  rows.forEach((r, ri) => {
    const W = r.reduce((a, x) => a + x[2], 0); maxW = Math.max(maxW, W); let x = -W / 2; z += rowD[ri] / 2;
    for (const [n, obj, w] of r) { x += w / 2; const h = new THREE.Group(); h.position.set(x, 0, z); h.add(obj); scene.add(h); tags.push([n, h.position.clone().add(new THREE.Vector3(0, 0, w * 0.45))]); x += w / 2; }
    z += rowD[ri] / 2;
  });
  const span = Math.max(maxW / Math.min(1.6, engine.w / engine.h), total);
  view = { yaw: 0.3, pitch: 0.5, dist: span * 1.75 + 0.8, tx: 0, ty: Math.min(1, span * 0.12), tz: 0, ...o };
  step(0.0001); for (let k = 0; k < (o.warm ?? 24); k++) step(1 / 30);
  document.querySelectorAll('#bar button').forEach((b) => b.classList.toggle('on', b.textContent === name));
  let calls = 0, tris = 0; const seen = [];
  for (const [n, obj] of list) { let c = 0, t = 0; obj.traverse((m) => { if ((m.isMesh || m.isPoints) && m.visible) { c++; const g = m.geometry; t += (g.index ? g.index.count : g.attributes.position.count) / 3 * (m.isInstancedMesh ? m.count : 1); } }); seen.push(`${n}: ${c} calls ${Math.round(t)} tris`); calls += c; tris += t; }
  return seen;
}
function step(dt) { for (const f of ani) f(dt); }
function render(dt = 0.016) {
  const { yaw, pitch, dist, tx, ty, tz } = view;
  camera.position.set(tx + Math.sin(yaw) * Math.cos(pitch) * dist, ty + Math.sin(pitch) * dist, tz + Math.cos(yaw) * Math.cos(pitch) * dist); camera.lookAt(tx, ty, tz);
  if (view.fov) { camera.fov = view.fov; camera.updateProjectionMatrix(); }
  if (sky) sky.position.copy(camera.position);
  camera.updateMatrixWorld();
  engine.render(scene, camera, dt);
  const box = document.getElementById('tags'); box.replaceChildren();
  if (!view.notags) for (const [n, p] of tags) { const q = engine.project(p, camera); const el = document.createElement('div'); el.className = 'tag'; el.textContent = n; el.style.left = q.x + 'px'; el.style.top = q.y + 'px'; box.append(el); }
}
const bar = document.getElementById('bar');
if (!Q.has('nobar')) for (const k in SETS) { const b = document.createElement('button'); b.textContent = k; b.onclick = () => show(k); bar.append(b); }
let drag = null; const cv = engine.canvas;
cv.onpointerdown = (e) => { drag = [e.clientX, e.clientY]; cv.setPointerCapture(e.pointerId); }; cv.onpointerup = () => { drag = null; };
cv.onpointermove = (e) => { if (!drag) return; view.yaw -= (e.clientX - drag[0]) * 0.008; view.pitch = Math.min(1.5, Math.max(-0.1, view.pitch + (e.clientY - drag[1]) * 0.006)); drag = [e.clientX, e.clientY]; };
cv.onwheel = (e) => { view.dist *= 1 + e.deltaY * 0.001; };
globalThis.__gal = { show, step, render, view: () => view, SETS, engine, scene: () => scene, THREE, L, P, C, Vh, City, FX };
if (!Q.has('noloop')) { show(Q.get('set') || 'loot'); let last = performance.now(); const loop = (t) => { requestAnimationFrame(loop); const dt = Math.min(0.05, (t - last) / 1000); last = t; step(dt); render(dt); }; requestAnimationFrame(loop); }
globalThis.__ready = true;
