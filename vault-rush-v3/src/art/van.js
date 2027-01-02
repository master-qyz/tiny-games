import { F, vanWells, suspend, radius } from './wheelFit.js';
// 主角面包车：从奶油朱红送奶车一路改成黑金装甲卡车。车头 +Z，后门在 −Z，原点在地面中心。
// 车身在 vanBody.js，改装件在 vanMods.js / vanPower.js，涂装在 vanPaint.js，车灯、接触阴影、喷焰在 carlights.js；这里负责组装、换件与动画。
import * as THREE from 'three';
import { Kit, box, cachedGeo, horn, withDetail } from './kit.js';
import { toyMat, glassMat, cashMat, goldMat, textTex, fitText } from './materials.js';
import { SKIN } from '../data/tune/skin.js';
import { CREW_KIND, suitFace } from './characterCast.js';
import { createCharacter } from './characters.js';
import { FONT, fontsFor } from '../core/fonts.js';
import { cashGeo, goldGeo } from './loot.js';
import { clamp, damp, smooth, makeRng } from '../core/util.js';
import { caster, lodKey, trimmed, Sheet } from './carkit.js';
import { buildShell, buildRoof, buildBumper, buildTail, buildDoor, buildDamage, decalGeo, doorDecalGeo, roofPaint, RoofSheet, vanSurf, plan, FR, FLOOR } from './vanBody.js';
import { usePaint, vanDecals, mergeDecals, flatDecal, NEON } from './vanPaint.js';
import { modCargo, modArmor } from './vanMods.js';
import { modEngine, modNitro, modTires, vanWheel, stackTips, jets, neon } from './vanPower.js';
import { vanRank, VAN_IDS } from '../data/stages.js';
import { toyTier } from './toyShader.js';
import { LightKit, nitroFlame, CH } from './carlights.js';
import { Sprites } from './fx.js';
import { buildRoadster } from './roadster.js';

// 高画质也收一点分段：改装件多了以后整车仍在四万五千面以内；低画质再把巴掌大的零碎（螺栓、合页、阀门）整件丢掉，八米外本来就看不见
const trim = (fn) => (lodKey() === 1 ? trimmed(fn) : withDetail(lodKey() ? { e: 0.0058, k: 0.58, lite: 0 } : { e: 0.016, k: 0.34, lite: 2 }, fn));
const _bx = new THREE.Box3(), _bs = new THREE.Vector3(), DROP = [2.4e-3, 1.6e-4, 0];
export class VKit extends Kit {
  add(geo, color, surf, o) {
    const lim = DROP[lodKey()]; if (lim && geo.attributes.position.count) { _bx.setFromBufferAttribute(geo.attributes.position).getSize(_bs).addScalar(0.004); const glow = (Array.isArray(surf) ? surf[2] > 0.2 : GLOW.has(surf)) ? 0.08 : 1; if (_bs.x * _bs.y * _bs.z < lim * glow && Math.max(_bs.x, _bs.y, _bs.z) < 0.52) { geo.dispose(); return this; } }
    return super.add(geo, color, surf, o);
  }
}
const GLOW = new Set(['lit', 'warm', 'glow', 'hot', 'glassy']);
/** 记账：建模函数读过 plan 的哪些数（改装等级记成 L.xxx） */
const peek = (Q, p) => (p === 'lod' ? lodKey() : p.startsWith('L.') ? Q.L[p.slice(2)] : typeof Q[p] === 'object' ? JSON.stringify(Q[p]) : Q[p]);
const watch = (Q, on) => { const L = new Proxy(Q.L, { get: (l, id) => { on['L.' + id] = l[id]; return l[id]; } }); return new Proxy(Q, { get: (q, p) => { if (p === 'L') return L; if (typeof p === 'string') on[p] = peek(q, p); return q[p]; } }); };
/** 同一款的轮子、门板只建一次 */
const cached = (key, fn) => cachedGeo(key, () => { const k = new VKit(); trim(() => fn(k)); return k.geometry(); });
const wheelGeo = (ts, T, s, rank) => cached(['van_wheel', ts, T, s, rank, lodKey()].join('_'), (k) => { usePaint(rank); vanWheel(k, ts, T, s, rank); }); // 左右各一款，只做朝外的一面
const NIL = new THREE.BufferGeometry(); for (const n of ['position', 'normal', 'color', 'pbr']) NIL.setAttribute(n, new THREE.Float32BufferAttribute([], 3)); NIL.setIndex([]); NIL.userData.shared = true; // 空壳：还没装上的轮子、门板先拿它占位。四个属性要齐：缺了法线，预编译时会把整个玩具材质当成平面着色，街上的东西全是一块一块的
const TAIL = { m: null }; // 尾灯：行车 / 刹车两套共享材质（懒创建）
const tailMats = () => (TAIL.m ||= [0.9, 2.1].map((g) => { const m = toyMat.clone(); m.glow.value = g; m.userData.shared = true; return m; }));

// 车窗：带一点青的深色玻璃，看得见座椅，又映得出天光
let _win = null;
const winMat = () => { if (!_win) { _win = new THREE.MeshStandardMaterial({ color: '#123234', roughness: 0.05, transparent: true, opacity: 0.42, depthWrite: false }); _win.onBeforeCompile = glassMat.onBeforeCompile; _win.customProgramCacheKey = glassMat.customProgramCacheKey; _win.userData.shared = true; } _win.envMap = glassMat.envMap; return _win; };

/** 灯与影：大灯、转向灯、尾灯、高位刹车灯、每个喷口各一片光晕，外加车底阴影、尾灯映红的地面和黑金档的霓虹 */
function buildLights(body, Q, J, mat) {
  const { Z0, wx, ww } = Q, q = new LightKit(), F = [0, 0, 1], R = [0, 0, -1], zc = (2.5 + Z0) / 2, len = 2.5 - Z0, hy = Q.truck ? Q.top - 0.2 : 2.21;
  q.shadow(1.9, len + 0.1, { z: zc, a: 0.62, soft: 0.55 }); for (const z of [FR, ...Q.ax]) q.shadow(2 * wx + ww * 1.4, 0.62, { z, a: 0.5, soft: 0.24 });
  if (Q.rank === 4) { for (const s of [1, -1]) q.pool(1.02 * s, zc, 0.95, len * 0.56, NEON, 0.95, 'red', 0, true); q.pool(0, Z0 - 0.35, 1.25, 0.8, NEON, 0.7, 'red', 0, true); }
  for (const s of [1, -1]) {
    q.pool(0.5 * s, Z0 - 1.0, 1.7, 2.0, '#ff2410', 0.34, 'brake');
    q.halo(0.655 * s, 0.86, 2.55, 0.8, '#ffdf9e', 0.7, 'head', F).beam(0.655 * s, 0.86, 2.56, [0.02 * s, -0.045, 1], 10, 0.16, 2.1, '#ffd995', 0.3);
    q.halo(0.855 * s, 0.6, Z0 - 0.12, 0.42, '#ff3018', 0.34, 'head', R).halo(0.855 * s, 0.6, Z0 - 0.12, 0.85, '#ff1c08', 0.75, 'brake', R);
    q.halo((Q.truck ? 0.74 : 0.62) * s, hy, Z0 - 0.06, Q.truck ? 0.4 : 0.26, '#ff3018', 0.34, 'head', R).halo((Q.truck ? 0.74 : 0.62) * s, hy, Z0 - 0.06, 0.7, '#ff1c08', 0.6, 'brake', R);
  }
  for (const [x, y, z, k = 1] of J) q.halo(x, y, z - 0.1, 1.05 + k * 0.25, '#4fb4ff', 0.7, 'boost', null, 0.3);
  q.pool(0, Z0 - 0.9, 1.9, 1.7, '#ff2a14', 0.15, 'head').halo(0, 2.335, Z0 - 0.04, 0.7, '#ff1c08', 0.3, 'brake', R).pool(0, Z0 - 1.9, 2.1, 3.2, '#3f9dff', 0.75, 'boost');
  q.shadows = 1 + 1 + Q.ax.length; const m = q.build(body, mat); m.userData.first = q.shadows * 6; return m;
}
/** 烟囱火舌：根在 y = 0，整个网格只缩放 y，所有烟囱一起窜 */
const plumeGeo = (tips) => { const k = new VKit({ ao: 0 }), hi = lodKey(); for (const [x, , z] of tips) { k.add(horn([[x, 0, z], [x, 0.22, z - 0.1], [x, 0.48, z - 0.34], [x, 0.62, z - 0.62]], 0.085, 0.004, hi ? 6 : 3, hi ? 7 : 4), '#ff5a12', 'hot'); k.add(horn([[x, 0.01, z], [x, 0.16, z - 0.07], [x, 0.34, z - 0.24]], 0.055, 0.004, hi ? 4 : 2, hi ? 6 : 3), '#ffe08a', 'hot', { y: 0.012, z: -0.012 }); } return k.geometry(); };

// ---------------------------------------------------------------- 名字贴花、绑带
const TAG = [0.94, 0.176]; // 名字牌多宽多高（米），和贴图 512×96 同一个比例
const drawTag = (text) => (g, w, h) => { g.fillStyle = '#241a1b'; g.beginPath(); g.roundRect(2, 2, w - 4, h - 4, 26); g.fill(); g.strokeStyle = '#ffc23d'; g.lineWidth = 6; g.beginPath(); g.roundRect(9, 9, w - 18, h - 18, 20); g.stroke(); fitText(g, text, w / 2, h / 2 + 3, w - 56, 70, { font: FONT.display, color: '#fff3d6', stroke: '#fff3d6', sw: 2 }); };
/** 两道橙色绑带：真的贴着货的轮廓绕过去。pts 是货的顶点（底在 0），down 是绑带脚比货的底低多少，half 是车顶半宽 */
function straps(pts, down, half) {
  const k = new VKit({ ao: 0 }), b = new THREE.Box3().setFromPoints(pts), w = 0.075, len = Math.max(0.24, b.max.z - b.min.z), zc = (b.min.z + b.max.z) / 2;
  for (const t of [-0.24, 0.24]) {
    const z = zc + len * t, near = pts.filter((p) => Math.abs(p.z - z) < Math.max(0.1, len * 0.16)), wide = near.reduce((a, p) => Math.max(a, Math.abs(p.x)), 0.12), foot = Math.min(half, wide + 0.2), P = [];
    for (const [x, y] of [[-foot, -down], ...near.map((p) => [p.x, p.y + 0.012]), [foot, -down]].sort((a, c) => a[0] - c[0] || a[1] - c[1])) { while (P.length > 1 && (P.at(-1)[0] - P.at(-2)[0]) * (y - P.at(-2)[1]) >= (P.at(-1)[1] - P.at(-2)[1]) * (x - P.at(-2)[0])) P.pop(); P.push([x, y]); } // 上半边凸包，就是绳子拉紧以后的样子
    const Q = P.filter((p, i) => !i || i === P.length - 1 || Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) > 0.05);
    for (let i = 1; i < Q.length; i++) { const [[ax, ay], [cx, cy]] = [Q[i - 1], Q[i]]; k.add(box(Math.hypot(cx - ax, cy - ay) + 0.02, 0.016, w, 0.004), '#ff7a1c', 'fabric', { x: (ax + cx) / 2, y: (ay + cy) / 2, z, rz: Math.atan2(cy - ay, cx - ax), ao: 0 }); }
    for (const s of [1, -1]) k.add(box(0.1, 0.05, w + 0.03, 0.01), '#c9ced0', 'metal', { x: s * (foot - 0.02), y: 0.03 - down, z, ao: 0 });
  }
  return k.geometry();
}

/**
 * createVan({level, split, shell}) → 面包车。
 * root 放进场景；body 为悬挂以上部分；wheels = [左前,右前,左后,右后,左尾,右尾]，后两只六轮车才用；cargo 原点 = 车厢地板中心，cargoSize 为可用空间。
 * setLoad(ratio)：车身下沉；若 cargo 里没有放入实物，会自动显示一堆示意用的钞票金条（opts.pile=false 可关）。
 * setLevel(lv, {cargo,engine,armor,tires,nitro})：改装外观，各项取升级等级；涂装按 vanRank() 自动换。cargo 会加长车厢（只往车尾加，rear 为新的车尾面 z）并更新 cargoSize。
 * split（车库用）：每项改装单独成组，放在 parts[id] 里，购买演出拿它们飞；其他场景合成一整块省绘制。
 * setShift(z)：整车相对 root 前移 z 米；tall 为车顶比原车高出多少（追车镜头据此抬高）。
 * setRoof(visible)：隐藏车顶以上的一切（货架、高顶、油塔、尾翼……），俯视时能看见车厢里的货。
 * hoop = {y, r}：车厢口投篮框的中心高（离车身零点）和半宽半高，装货动画、投篮判定、预览线都读它，不许另写高度。
 * roofLoad(mesh|null)：把一件东西绑上车顶，两道橙色绑带，跟着车身弹；换改装以后仍在；再叫一次换掉旧的，null 解下来。东西归调用的人，这里只管绑带。
 *   东西的底放在自己的 y = 0。要量车身盒子的（撤离）先量再绑。
 * seat(kind|null)：副驾驶坐进一个伙计（伙计名或模型名），隔着风挡看得见；null 请下车。
 * setLabel(text)：车身两侧各一块名字牌（512×96），空字符串摘掉。
 * shell：'van' 面包车；'roadster' 小跑车转给 art/roadster.js（在 SHELLS 里登记）。造的时候定，不能中途换，两种壳返回的字段一样。
 * setLights({head, beam, shadow, ground})：大灯光晕 0~1、光锥 0~1（缺省跟着 scene.userData.night 走）、车底阴影开关、车身离地高度（影子留在地上）
 * animate(dt, {speed, steer(-1..1), boost, brake, damage(0..1)})
 */
export const SHELLS = { van: buildVan, roadster: buildRoadster };
export const createVan = ({ shell = 'van', ...o } = {}) => (SHELLS[shell] || buildVan)(o);

function buildVan({ level = 0, split = false, simpleShadow = false } = {}) {
  const root = new THREE.Group(), rig = new THREE.Group(), body = new THREE.Group(), shell = new THREE.Group(); root.add(rig); rig.add(body); body.add(shell); root.name = 'van';
  const cargo = new THREE.Object3D(), cargoSize = { x: 1.7, y: 1.32, z: 3.0 }; body.add(cargo);
  const wheels = Array.from({ length: 6 }, () => { const w = new THREE.Mesh(NIL, toyMat); w.castShadow = w.receiveShadow = true; w.rotation.order = 'YXZ'; rig.add(w); return w; });
  const van = { root, body, wheels, limits: F.van, cargo, cargoSize, length: 5, hoop: { y: 1.35, r: 1.0 } }, mesh = (g, m = toyMat, cast = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; return o; };
  const hinges = [1, -1].map((s) => { const h = new THREE.Group(); h.add(mesh(NIL), mesh(cachedGeo('van_doorq' + s, () => doorDecalGeo(s)), toyMat, false)); body.add(h); return h; });
  let down = false, doorT = 0; van.doors = { open(t) { doorT = clamp(t, 0, 1.05); hinges[0].rotation.y = -doorT * 1.95; hinges[1].rotation.y = doorT * 1.95; }, get value() { return doorT; } };
  let hull = null, hullHi = null, casts = [], tops = [], olds = [], bumper, tail, dmg, lights = null, flame = null, plume = null, dmgN = 0, Z0 = -2.5, roofOn = true, Q = null, atlas = null;
  van.parts = {};
  const lamp = { head: 1, beam: null, shadow: 1, ground: 0 };
  // 冒烟（损伤）
  const smoke = new Sprites(14); smoke.mesh.visible = false; rig.add(smoke.mesh); const puffs = Array.from({ length: 12 }, (_, i) => ({ t: i / 12, k: 0.7 + ((i * 7) % 5) * 0.12 }));
  // 示意货堆
  const pileC = new THREE.InstancedMesh(cashGeo, cashMat, 260), pileG = new THREE.InstancedMesh(goldGeo, goldMat, 40); const pile = new THREE.Group(); pile.add(pileC, pileG); pile.visible = false; body.add(pile);
  for (const p of [pileC, pileG]) { p.castShadow = false; p.receiveShadow = true; p.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.5, 0), 2.4); } // 固定包围球：车不在画面里，车厢里的货就不画
  function layoutPile() {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), r = makeRng(5); let n = 0, g = 0;
    const rows = Math.floor(cargoSize.z / 0.21), spots = [];
    // 把后门到第一根轮轴之间留给上下车的人。
    for (let l = 0; l < 9; l++) for (let z = 0; z < rows - 5 - l * .45; z++) for (let c = 0; c < 4; c++) spots.push([l,z,c]);
    for (const [l, z, c] of spots) { p.set(-0.62 + c * 0.41 + r.range(-0.02, 0.02), l * 0.124 + 0.002, cargoSize.z / 2 - 0.12 - z * 0.21); q.setFromEuler(e.set(0, r.range(-0.13, 0.13), 0)); if (n < 260) pileC.setMatrixAt(n++, m.compose(p, q, one)); }
    for (let i = 0; i < 40; i++) { const l = Math.floor(i / 6), z = Math.floor(i / 2) % 3; p.set(i & 1 ? -.66 : .66, .35 + l * .133, -cargoSize.z / 2 + .49 + z * .24 + l * .03); q.setFromEuler(e.set(0, r.range(-0.08, 0.08), 0)); pileG.setMatrixAt(g++, m.compose(p, q, one)); }
    cashCount = n; pileC.instanceMatrix.needsUpdate = pileG.instanceMatrix.needsUpdate = true;
  }
  let load = 0, cashCount = 0;
  van.setLoad = (ratio, { pile: want } = {}) => { load = clamp(ratio, 0, 1.2); const show = load > 0.01 && (want ?? cargo.children.length === 0); pile.visible = show; if (show) { pileC.count = Math.round(cashCount * Math.min(1, load)); pileG.count = Math.round(27 * smooth(clamp(load * 1.3 - 0.2, 0, 1))); } return van; };
  let lastKey = '';
  van.setLevel = (lv = 0, o = {}) => {
    const L = { cargo: 0, engine: 0, armor: 0, tires: 0, nitro: 0 };
    if (Object.keys(o).length) for (const id of VAN_IDS) L[id] = o[id] || 0; else if (lv) Object.assign(L, { armor: lv, engine: lv, nitro: Math.max(0, lv - 1), tires: Math.floor(lv / 2), cargo: lv });
    const key = Object.values(L).join() + '|' + lodKey(); if (key === lastKey) return van; lastKey = key;
    Q = plan(L); const rank = (Q.rank = vanRank(L).rank), J = jets(Q), tips = stackTips(Q); Z0 = Q.Z0; van.length = 5 + Q.ext; van.rear = Z0; van.tall = Math.max(0, Q.top + Q.lift - 2.45); van.plan = Q; van.levels = L; usePaint(rank); if (atlas !== null && atlas !== rank) vanDecals(atlas).map.dispose(); atlas = rank; // 换了涂装，旧图集的显存先放掉（别处还在用的话会自动重传）
    for (const m of olds) { m.removeFromParent(); if (!m.userData.kept) m.geometry.dispose(); } olds = []; casts = []; tops = [];
    for (const id of VAN_IDS) { van.parts[id]?.removeFromParent(); if (split) shell.add(van.parts[id] = new THREE.Group()); }
    const put = (g, m, cast, to = shell, top = false) => { const q = mesh(top ? g : vanWells(g,Q,FR), m, cast); to.add(q); olds.push(q); if (cast) casts.push(q); if (top) { tops.push(q); q.visible = roofOn; } return q; };
    // 车身 k 与车顶 r 两大块；改装件各写各的一对，合并模式下就是同一对
    const S = vanSurf(Z0), RS = new RoofSheet(S), k = new VKit({ ao: 0.16 }), r = new VKit({ ao: 0.12 }), lit = new VKit(), bk = new VKit({ ao: 0.1 }), gl = new VKit({ ao: 0 }), dl = [], top = [];
    const mods = { cargo: (a, b, Q, list) => modCargo(a, b, Q, list), armor: (a, b, Q, _, tops) => modArmor(a, b, Q, S, RS, tops), engine: (a, b, Q) => modEngine(a, b, Q, S, RS), nitro: (a, b, Q) => modNitro(a, b, Q), tires: (a, b, Q) => modTires(a, Q, S) };
    const base = (Q) => { buildShell(k, gl, S, Q); buildTail(k, lit, Q); if (rank === 4) neon(k, Q); };
    const paint = (Q) => { // 屋顶和它的涂装：驾驶室顶一块、货厢顶一块（高顶和卡车换成平顶）
      buildRoof(r, S, Q); const zr = Z0 + 0.16, flat = new Sheet((u, v, p) => p.set(-u, Q.top, v)); if (Q.cab) roofPaint(r, top, RS, Q, 0.62, 0.92, 1.72, { cab: false, big: false });
      if (Q.truck) roofPaint(r, top, flat, Q, 1.0, zr + 0.06, Q.rk1 - 0.56); else if (Q.cs >= 3) roofPaint(r, top, flat, Q, 0.6, Q.rk0 + 0.16, Q.rk1 - 0.34, { big: Q.L.cargo < 9 }); else roofPaint(r, top, RS, Q, 0.66, zr, 0.62, { big: !Q.cs });
    };
    let geos; van.decals = []; if (!split) { trim(() => { base(Q); buildBumper(bk, S, Q); for (const id in mods) mods[id](k, r, Q, dl, top); paint(Q); }); geos = [k, gl, lit, bk, r].map((q) => q.geometry()).concat(top.length ? mergeDecals(top) : null, decalGeo(S, Q, dl), buildDamage(S, Z0)); }
    else { // 车库里一次只买一件：每一块记下建模时读过 plan 的哪些数，那些数没变就沿用上次的网格，省掉大半重建
      const kept = (van.kept ||= {}), keep = (id, fn) => { let e = kept[id]; if (!e || Object.keys(e.on).some((p) => e.on[p] !== peek(Q, p))) { if (e) for (const g of e.geos) g?.dispose(); e = kept[id] = { on: { rank: peek(Q, 'rank'), Z0: peek(Q, 'Z0'), ts: Q.ts, lod: lodKey() } }; e.geos = fn(watch(Q, e.on)); } return e.geos; };
      for (const id in mods) keep(id, (Q) => { const a = new VKit({ ao: 0.14 }), b = new VKit({ ao: 0.12 }), l1 = [], l2 = []; trim(() => mods[id](a, b, Q, l1, l2)); return [a, b].map((q) => (q.idx.length ? q.geometry() : null)).concat([l1, l2].map((l) => (l.length ? mergeDecals(l) : null))); })
        .forEach((g, i) => { if (!g) return; const m = put(g, i > 1 ? vanDecals(rank) : toyMat, i < 2, van.parts[id], !!(i & 1)); m.userData.kept = true; if (i > 1) van.decals.push(m); });
      geos = [...keep('shell', (Q) => { trim(() => base(Q)); return [k, gl, lit].map((q) => q.geometry()); }), ...keep('bumper', (Q) => { trim(() => buildBumper(bk, S, Q)); return [bk.geometry()]; }), ...keep('roof', (Q) => { trim(() => paint(Q)); return [r.geometry(), top.length ? mergeDecals(top) : null]; }), ...keep('decal', (Q) => [decalGeo(S, Q), buildDamage(S, Z0)])];
    }
    const [gk, gg, gt, gb, gr, gd2, gd, gm] = geos, own = (m) => { m.userData.kept = split; return m; };
    own(put(gk, toyMat, true)); own(put(gr, toyMat, true, shell, true)); const glass = own(put(gg, winMat(), false)); gg.userData.side ??= gl.side; van.window = (open) => { down = open; gg.setDrawRange(open ? gg.userData.side : 0, Infinity); }; van.window(down); glass.renderOrder = 1; glass.onBeforeRender = winMat; tail = own(put(gt, tailMats()[0], false)); bumper = own(put(gb, toyMat, true));
    van.decals.push(own(put(gd, vanDecals(rank), false))); if (gd2) van.decals.push(own(put(gd2, vanDecals(rank), false, shell, true)));
    dmg = own(put(gm, toyMat, false)); dmgN = dmg.geometry.index.count; dmg.visible = false;
    plume = null; if (tips.length) { plume = put(plumeGeo(tips), toyMat, false, split ? van.parts.engine : shell); plume.position.y = tips[0][1]; plume.visible = false; }
    hull?.removeFromParent(); hull = caster('van' + [Q.ext.toFixed(2), Q.cs > 2 ? Q.cs : 0], { w: Q.truck ? 1.08 : 0.92, y0: 0.42, y1: Q.truck ? 2.7 : 2.28, zf: 2.42, zft: Q.truck ? 0.8 : 1.75, zb: Z0 + 0.04 }, Q.cs === 3 || Q.cs === 4 ? { w: 0.72, y0: 2.28, y1: Q.top, zf: 0.5, zb: Q.rk0 } : null, true); shell.add(hull); hullHi = null; // 老街和中低画质由它顶替车身投影（车尾敞着，光照得进车厢）
    // 街上换装时只换灯和喷口的形状。同一辆车沿用原来的着色器和参数表。
    lights = buildLights(body, Q, J, lights?.material); rig.add(lights); olds.push(lights); flame = nitroFlame(J, flame?.material); body.add(flame); olds.push(flame);
    const gate = Q.as >= 3; hinges.forEach((h, i) => { const s = i ? -1 : 1; h.position.set(s * 0.95, 1.17, Z0 - 0.09); h.children[0].geometry = cached(['van_door', s, rank, gate, lodKey()].join('_'), (q) => { usePaint(rank); buildDoor(q, s, gate); }); h.children[1].material = vanDecals(rank); });
    wheels.forEach((m, i) => { const z = i < 2 ? FR : Q.ax[(i >> 1) - 1]; m.visible = z !== undefined; if (!m.visible) return; m.geometry = wheelGeo(Q.ts, L.tires, i & 1 ? -1 : 1, rank); m.position.set(i & 1 ? -Q.wx : Q.wx, radius(m), z); });
    cargoSize.z = 3.1 + Q.ext; cargo.position.set(0, FLOOR, 0.75 - cargoSize.z / 2); pile.position.copy(cargo.position); layoutPile(); van.setLoad(load); body.position.y = Q.lift;
    strapOn(); tagOn(); return van;
  };
  // —— 绑车顶、副驾驶、名字牌
  let roofed = null, belt = null, mate = null, tag = null, said = ''; const bed = new THREE.Group(); body.add(bed); bed.visible = false;
  function strapOn() { // 改装换了车顶高度，重新量一次再勒紧
    belt?.removeFromParent(); belt?.geometry.dispose(); belt = null; bed.visible = !!roofed; if (!roofed) return; roofed.removeFromParent(); roofed.updateMatrixWorld(true);
    const pts = [], rack = Q.cs === 1 || Q.cs === 2 ? (Q.L.cargo >= 6 ? 0.5 : 0.36) : 0; roofed.traverse((o) => { const p = o.isMesh && o.visible && o.geometry.attributes.position; if (p) for (let i = 0; i < p.count; i++) pts.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld)); });
    const box3 = new THREE.Box3().setFromPoints(pts), up = Q.cs || box3.max.y - box3.min.y > 0.35 ? 0 : Math.max(0, 2.455 - Q.top - box3.min.y); // 没改装的车顶上有两只通风帽：平躺的扁东西（牌匾、胡须）垫到帽子上头，不然帽子从中间戳出来
    bed.position.set(0, Q.top + rack + up + raised, -0.4); belt = mesh(straps(pts, rack + up, 0.95), toyMat, false); bed.add(roofed, belt); // 车顶架上有行李，搁在行李上头
  }
  // 老物件另有自己的绑带。普通货堆在下头，不能把老物件顶掉或埋住。
  let raised = 0;
  van.raiseBed = h => { bed.position.y += h - raised; raised = h; };
  van.roofLoad = (m) => { roofed?.removeFromParent(); roofed = m || null; strapOn(); return van; };
  van.seat = (kind) => {
    if (mate) { mate.root.removeFromParent(); mate.mesh.geometry.dispose(); mate = null; }
    if (kind) {
      mate = createCharacter({ kind: CREW_KIND[kind] || kind }); mate.root.position.set(-0.42, 0.72 - (mate.skin && SKIN.who[mate.kind]?.cab || 0), 1.16);
      // 新伙计和戴高帽的浣熊第一帧就得坐到底，不能从站姿慢慢落下来。
      mate.animate(0.1, { sit: true, rate: mate.skin || mate.kind === 'smith' && suitFace(mate.kind) ? Infinity : undefined });
      mate.root.traverse((o) => { o.castShadow = false; }); body.add(mate.root);
    }
    return van;
  };
  function tagOn() {
    if (tag) { tag.removeFromParent(); tag.geometry.dispose(); tag = null; } if (!said) return;
    const x = Q.as >= 2 ? 1.16 : 1.02, z = 0.06; tag = mesh(mergeDecals([1, -1].map((s) => flatDecal(s * x, 0.86, z, s * Math.PI / 2, ...TAG, [0, 0, 1, 1]))), tagMat, false); shell.add(tag);
  }
  let tagMat = null;
  van.setLabel = (text) => {
    if (said === (text ||= '')) return van; said = text; tagMat?.map.dispose(); tagMat?.dispose(); tagMat = null;
    if (text) { const t = textTex(512, 96, drawTag(text)); tagMat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.45, transparent: true, alphaTest: 0.02, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); fontsFor(text).then((ok) => { if (ok && said === text) t.redraw(); }); }
    tagOn(); return van;
  };
  van.setShift = (z) => { rig.position.z = z; return van; };
  van.setRoof = (v) => { roofOn = v; for (const m of tops) m.visible = v; return van; };
  van.setLights = (o) => { Object.assign(lamp, o); return van; };
  van.setLevel(level);
  // —— 动画
  const bump = makeRng(root.id), a = { t: 0, sp: 0, pitch: 0, pv: 0, roll: 0, rv: 0, y: 0, yv: 0, boost: 0, steer: 0, brake: 0 };
  van.animate = (dt, { speed = 0, steer = 0, boost = false, brake = false, damage = 0 } = {}) => {
    dt = Math.min(dt, 0.1); a.t += dt;
    const acc = clamp((speed - a.sp) / Math.max(dt, 1e-3), -30, 30); a.sp = speed;
    a.steer = damp(a.steer, clamp(steer, -1, 1), 12, dt);
    for (let i = 0; i < 6; i++) { if (!wheels[i].visible) continue; wheels[i].rotation.x += (speed * dt) / Q.R; if (i < 2) wheels[i].rotation.y = a.steer * F.van.steer; wheels[i].position.y = radius(wheels[i]); }
    const detail = !simpleShadow && toyTier.hi; if (hullHi !== detail) { hullHi = detail; hull.visible = !hullHi; for (const m of casts) m.castShadow = hullHi; for (const w of wheels) w.castShadow = hullHi; }
    mate?.animate(dt, { sit: true, look: Math.sin(a.t * 0.7) * 0.35 });
    // 弹簧悬挂
    const run = clamp(Math.abs(speed) / 20, 0, 1), tp = clamp(-acc * 0.0045, -0.07, 0.08) - (boost ? 0.03 : 0), tr = a.steer * clamp(speed / 22, -1, 1) * 0.075, ty = -F.van.down * load;
    a.pv += ((tp - a.pitch) * 130 - a.pv * 11) * dt; a.pitch += a.pv * dt; a.rv += ((tr - a.roll) * 120 - a.rv * 10) * dt; a.roll += a.rv * dt; a.yv += ((ty - a.y) * 150 - a.yv * 10 + (bump() - 0.5) * 26 * run) * dt; a.y += a.yv * dt;
    const idle = Math.abs(speed) < .1 && !boost ? Math.sin(a.t * 38) * .0022 : 0;
    suspend(body, F.van, a.y + (van.hop || 0) + idle, a.pitch + (van.pitch || 0), a.roll + (van.roll || 0) + Math.max(0, damage - .5) * .05, Q.lift);
    // 灯：刹车快亮慢灭；大灯在重伤后一闪一闪
    const stop = brake || (speed < 0.2 && acc < -1); a.brake = damp(a.brake, stop ? 1 : 0, stop ? 30 : 9, dt); tail.material = tailMats()[a.brake > 0.5 ? 1 : 0];
    a.boost = damp(a.boost, boost ? 1 : 0, boost ? 22 : 9, dt); flame.visible = a.boost > 0.03; flame.userData.u.uK.value = a.boost; flame.userData.u.uT.value = a.t % 60;
    // 烟囱火：双涡轮怠速也冒小火苗，踩油门、开氮气窜老高；油塔慢慢左右扫
    if (plume) { const hot = Q.es >= 5 ? 0.3 + 0.4 * run : 0, k = (hot + a.boost * 1.15 + (van.rev || 0)) * (0.78 + 0.22 * Math.sin(a.t * 53) * Math.sin(a.t * 31 + 1)); plume.visible = k > 0.04; plume.scale.y = Math.max(0.05, k); }
    const c = lights.userData.ch, bad = damage > 0.7 && Math.sin(a.t * 31) * Math.sin(a.t * 7.3) > 0.35 ? 0.25 : 1; c[CH.on] = 1; lights.userData.head = lamp.head * bad; lights.userData.beam = lamp.beam === null ? undefined : lamp.beam * bad; c[CH.brake] = a.brake; c[CH.red] = Q.rank === 4 ? 1.05 + 0.12 * Math.sin(a.t * 2.4) : 0; c[CH.boost] = a.boost * (0.86 + 0.14 * Math.sin(a.t * 61) * Math.sin(a.t * 37)); lights.userData.u.uGround.value = lamp.ground; lights.geometry.setDrawRange(lamp.shadow ? 0 : lights.userData.first, Infinity);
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
