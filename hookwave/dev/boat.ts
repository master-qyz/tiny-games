// 船与钓手预览（正式合景用 dev/scene.html）。参数：ship 船；mood dusk|noon|night；mode 姿态；k lx ly bend strain reelv give；ten vib 弦；ex ey ez 弦端；
// rod reel line lure 装备；skin hair tint 外观；mods=fan:3,sail:1；thr steer speed yaw；ang dist h tx ty tz fov 镜头（绕钓位）；
// sheet=poses|bend|line|rods|looks 拼图；only=1,4,7 只拍其中几格；cols 列数；n 每格出图帧数
import { P, bench, num } from './harness';
import { MOODS, boatSea } from './boatsea';
import { createBoat, HAIRS, REELS, RODS } from '../src/render/boat';
import { SHIPS, type ShipId } from '../src/data/ids';
import type { AnglerPose, BoatPose, LineState } from '../src/render/api';
import { U } from '../src/render/shared';

const b = bench(), { THREE, engine } = b, S = (k: string, d: string) => P.get(k) ?? d, cam = engine.camera, mood = S('mood', 'noon');
boatSea(engine, MOODS[mood]!); U.uWind.value.set(num('wx', 3.5), num('wz', -4.5)); U.uNight.value = mood === 'night' ? 1 : 0;
const ship = S('ship', 'skiff') as ShipId, boat = createBoat(engine, ship, { look: { skin: num('skin', 1), hair: num('hair', 0), tint: num('tint', 0) } }), st = SHIPS[ship].stand; boat.sea = () => 0;
boat.setMods(Object.fromEntries(S('mods', '').split(',').filter(Boolean).map((s) => { const [k, v] = s.split(':'); return [k!, Number(v ?? 1)]; }))); boat.setGear({ rod: S('rod', 'bamboo'), reel: S('reel', 'wood'), line: S('line', 'silk') }); boat.setLure(S('lure', 'none'));
const bp: BoatPose = { x: 0, y: 0, z: 0, yaw: num('yaw', 0), pitch: num('pitch', 0), roll: num('roll', 0), speed: num('speed', 0), throttle: num('thr', 0), steer: num('steer', 0), sail: num('sail', 1) };
const ap: AnglerPose = { mode: S('mode', 'idle') as AnglerPose['mode'], k: num('k', 0), lean: [num('lx', 0), num('ly', 0)], reel: num('reelv', 0), give: P.has('give'), bend: num('bend', 0), strain: num('strain', 0), face: num('face', num('yaw', 0)) };
const ls: LineState = { on: ['fight', 'wait', 'cast', 'land'].includes(ap.mode), end: new THREE.Vector3(num('ex', 0), num('ey', -1.5), num('ez', -13)), tension: num('ten', 0.4), vib: num('vib', 0), charge: num('charge', 0), ice: num('ice', 0), heat: num('heat', 0) };
/** 绕钓位的机位：ang 弧度，0 在船尾方向，正值转向右舷 */
const orbit = (ang: number, d: number, h: number, tx = 0, ty = 1, tz = 0, fov = 32) => { const x = st[0] + tx, y = st[1] + ty, z = st[2] + tz; cam.position.set(x + Math.sin(ang) * d, st[1] + h, z + Math.cos(ang) * d); cam.lookAt(x, y, z); cam.fov = fov; cam.updateProjectionMatrix(); };
engine.setShadowFocus(0, 1, 0, Math.max(7, SHIPS[ship].len * 0.75)); orbit(num('ang', 0.6), num('dist', 5), num('h', 1.4), num('tx', 0), num('ty', 0.95), num('tz', 0), num('fov', 32));
b.onFrame((f) => { U.uBeat.value.set(num('beat', 0.5), 0.5, 0.4, (f.t * 0.5) % 1); boat.update(f, bp, ap, ls); });

// ── 拼图：同一页里依次摆姿势、逐格渲染，拷到一张二维画布 ──
type Cell = { label: string; warm?: number; set(): void }; const G = globalThis as unknown as Record<string, unknown>;
type L = Partial<{ t: number; v: number; e: [number, number, number]; lure: string }>;
const pose = (m: AnglerPose['mode'], o: Partial<AnglerPose> = {}, l: L = {}) => { Object.assign(ap, { mode: m, k: 0, lean: [0, 0], reel: 0, give: false, bend: 0, strain: 0, face: bp.yaw }, o); ls.on = ['fight', 'wait', 'cast', 'land'].includes(m); ls.tension = l.t ?? 0.4; ls.vib = l.v ?? 0; ls.end.set(...(l.e ?? [0, -1.5, -13])); boat.setLure(l.lure ?? 'none'); };
const sheet = (all: Cell[], cols: number) => {
  const pick = P.get('only')?.split(',').map(Number), cells = pick ? all.filter((_, i) => pick.includes(i)) : all; cols = num('cols', Math.min(cols, cells.length));
  const cv = document.createElement('canvas'), gl = document.querySelector('canvas')!; cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;background:#071427'; const rows = Math.ceil(cells.length / cols), W = innerWidth, H = innerHeight, w = Math.floor(W / cols), h = Math.floor(H / rows); cv.width = W; cv.height = H; const c = cv.getContext('2d')!; engine.resize(w, h);
  G.__frames = () => { document.body.appendChild(cv); cells.forEach((x, i) => {
    x.set(); engine.cut(); const n = num('n', 8), step = (k: number) => { engine.time += 1 / 30; U.uBeat.value.set(num('beat', 0.5), 0.5, 0.4, (engine.time * 0.5) % 1); boat.update({ t: engine.time, dt: 1 / 30, camera: cam, frame: k }, bp, ap, ls); };
    for (let k = 0; k < (x.warm ?? 40); k++) step(k); for (let k = 0; k < n; k++) { step(k); engine.render(1 / 60); }
    const X = (i % cols) * w, Y = Math.floor(i / cols) * h; c.drawImage(gl, X, Y, w - 2, h - 2); c.fillStyle = '#fff'; c.font = '600 13px sans-serif'; c.shadowColor = '#000'; c.shadowBlur = 3; c.fillText(x.label, X + 8, Y + 18); }); return cells.length; };
};
const A = num('ang', 0.75), kind = P.get('sheet'), at = (a: number, d = 5.6, h = 1.35, ty = 1.1, tx = 0) => orbit(a, d, h, tx, ty);
if (kind === 'poses') sheet([
  { label: 'idle', set: () => { pose('idle'); at(A + 1.9, 4.2); } }, { label: 'wait', set: () => { pose('wait', {}, { t: 0.08, e: [0.5, -0.4, -7], lure: 'float' }); at(A); }, warm: 60 },
  { label: 'cast back', set: () => { pose('cast', { k: 0.42 }, { t: 0.1, e: [0.6, 1.2, 1.6], lure: 'minnow' }); at(A + 0.5, 7, 1.3, 1.5); } }, { label: 'cast whip', set: () => { pose('cast', { k: 0.56 }, { t: 0.1, e: [0.2, 4.6, -1.5], lure: 'minnow' }); at(A + 0.5, 7, 1.3, 1.5); }, warm: 5 }, { label: 'cast send', set: () => { pose('cast', { k: 0.8 }, { t: 0.05, e: [0, 2.6, -7], lure: 'minnow' }); at(A + 0.5, 7, 1.3, 1.2); }, warm: 12 },
  { label: 'fight', set: () => { pose('fight', { bend: 0.6, strain: 0.4, reel: 1 }, { t: 0.65, v: 0.4 }); at(A, 6.2); } }, { label: 'fight full right', set: () => { pose('fight', { bend: 1, strain: 1, lean: [1, 0.3] }, { t: 0.97, v: 0.8, e: [-4, -2, -10] }); at(A - 0.6, 6.6); } }, { label: 'fight left up', set: () => { pose('fight', { bend: 0.85, strain: 0.7, lean: [-0.9, 0.9], reel: 1 }, { t: 0.85, v: 0.6, e: [3, -2, -10] }); at(A, 6.6, 1.35, 1.35); } },
  { label: 'give line', set: () => { pose('fight', { bend: 0.15, strain: 0.1, lean: [0, -1], give: true }, { t: 0.06, e: [0, 1.4, -11] }); at(A, 6.2); } }, { label: 'land', set: () => { pose('land', { k: 0.95, bend: 0.2 }, { t: 0.3, e: [-0.2, 1.5, -1.5] }); at(A + 2.4, 5.6); } }, { label: 'cheer', set: () => { pose('cheer'); at(A + 1.9, 5.6, 1.2, 1.3); }, warm: 10 }, { label: 'sit', set: () => { pose('sit'); at(A + 1.9, 4.6, 0.9, 0.6); }, warm: 50 },
], 4);
if (kind === 'bend') sheet([0, 0.2, 0.4, 0.6, 0.8, 1].map((v) => ({ label: `bend ${v}`, set: () => { pose('fight', { bend: v, strain: v * v, lean: [0, 0.35] }, { t: v, e: [0, -2, -9] }); orbit(Math.PI / 2 + 0.12, 9, 2, 0, 1.6, -1.6, 30); } })), 3);
if (kind === 'line') sheet(([['slack', 0.05, 0.05], ['easy', 0.25, 0.3], ['sweet', 0.6, 0.5], ['red', 0.92, 0.8], ['snap', 1.1, 1], ['charge', 0.6, 0.5], ['ice', 0.5, 0.2], ['heat', 0.7, 0.4]] as const).map(([n, t, v], i) => ({ label: n, set: () => { ls.charge = +(i === 5); ls.ice = +(i === 6); ls.heat = +(i === 7); pose('fight', { bend: Math.min(1, t * 0.9), strain: t * t, lean: [0.35, 0.3] }, { t, v, e: [-3.5, -1.6, -11] }); orbit(0.42, 5.2, 1.75, -0.5, 1.35, -1.4, 46); } })), 4);
if (kind === 'rods') sheet(Object.keys(RODS).map((r, i) => ({ label: r, set: () => { const re = Object.keys(REELS); boat.setGear({ rod: r, reel: re[i % re.length]!, line: 'silk' }); pose('idle'); orbit(Math.PI - 0.35, 2.4, 1.45, 0, 1.05, 0, 34); } })), 5);
if (kind === 'looks') sheet(Array.from({ length: HAIRS.length }, (_, i) => ({ label: `hair ${i} skin ${i % 6}`, set: () => { boat.setLook({ hair: i, skin: i % 6, tint: i }); pose('idle'); orbit(Math.PI - 0.5, 1.75, 1.7, 0, 1.45, 0, 34); } })), 4);
/** 反复换船、换装备、换外观、换画质，看显存里的几何、贴图、程序数涨不涨：--eval="__leak()" */
G.__leak = () => { const i = engine.renderer.info, out: number[][] = [], go = () => { engine.time += 1 / 30; boat.update({ t: engine.time, dt: 1 / 30, camera: cam, frame: 0 }, bp, ap, ls); engine.render(1 / 60); }; for (let k = 0; k < 3; k++) { (Object.keys(SHIPS) as ShipId[]).forEach((id, j) => { boat.setShip(id); boat.setMods({ fan: j % 6, sail: j % 2 }); boat.setGear({ rod: Object.keys(RODS)[(j + k) % 13]!, reel: 'wood', line: 'silk' }); boat.setLook({ hair: (j + k) % 8 }); boat.setPaint(j % 2 ? { hull: 0x1fe0d2, trim: 0xffc933 } : null); go(); }); boat.setShip(ship); for (const q of ['low', 'mid'] as const) { engine.setQuality(q); go(); } out.push([i.memory.geometries, i.memory.textures, i.programs?.length ?? 0, engine.scene.children.length]); } return out; };
b.ready();
