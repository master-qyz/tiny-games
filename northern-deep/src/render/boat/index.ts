// 船与钓手的对外入口：createBoat(engine, shipId)。装配船、人、竿、弦、浮漂，每帧按 BoatPose / AnglerPose / LineState 摆好。
import * as THREE from 'three';
import type { AnglerPose, BoatApi, BoatPose, LineState } from '../api';
import type { Engine, FrameInfo } from '../engine';
import { boatMaterial, boatUniforms, type BoatUniforms } from './mat';
import { Angler } from './angler';
import { LineView } from './line';
import { LureView, type LureKind } from './lure';
import { ROD, RodView, lineLook } from './rod';
import { ShipView } from './ship';
import { SHIPS, type ShipId } from '../../data/ids';
import { subPass } from '../fx/sub';

export { DYES, PAINTS } from './ship';
export { LURES } from './lure';
export { LINES, REELS, RODS } from './rod';
/** 契约之外的接口，供集成、特效、导演镜头使用 */
export interface BoatExt extends BoatApi {
  /** 当前船型 id */ readonly id: string;
  /** 船体画不画。人站在别处（灯塔廊上）时关掉，钓手、竿、弦照旧 */ hullOn: boolean;
  /** 海面高度，接 ocean.heightAt；不接按 0 */
  sea: ((x: number, z: number) => number) | null;
  /** 弦的入水点（世界坐标），entryOn 为假时弦没入水 */
  entry: THREE.Vector3; entryOn: boolean;
  /** 浮漂与假饵：none float minnow spoon fly shrimp squid jig glow。float 时弦自竿尖到浮漂、再垂到 LineState.end */
  setLure(kind: LureKind | string): void;
  /** 浮漂被拽下去的程度 0..1（试探 0.2、真咬 1） */
  dip: number;
  /** 世界坐标，每帧更新：船首破浪点、两舷前后、船尾、舱内灯位、鱼叉炮口、两舷绑鱼点 */
  marks: Record<'bow' | 'stern' | 'portBow' | 'starBow' | 'portMid' | 'starMid' | 'portAft' | 'starAft' | 'gun' | 'tiePort' | 'tieStar' | 'lamp', THREE.Vector3>;
  /** 借来的点光（engine.points 之一），接上后跟着主灯笼走；不接则只有着色器内的灯光 */
  light: THREE.PointLight | null;
  /** 灯火 0..1；null 随天色 */
  lampLevel: number | null;
  head(out: THREE.Vector3): THREE.Vector3;
  /** 左手掌心：mode='land' 末段举着弦，小鱼挂在这里 */
  palm(out: THREE.Vector3): THREE.Vector3;
  /** 弦总长与收放累计，供音画对齐 */
  readonly lineLength: number;
}

export function createBoat(engine: Engine, shipId: string): BoatExt {
  const object = new THREE.Group(); object.name = 'boat'; engine.scene.add(object); object.rotation.order = 'YXZ';
  let u!: BoatUniforms, mat!: THREE.Material, skin!: THREE.Material, ship!: ShipView, angler!: Angler, rod!: RodView, line!: LineView, lure!: LureView, id = shipId, mods: Record<string, number> = {}, gear = { rod: 'bamboo', reel: 'wood', line: 'silk' }, kind = 'none', dead = false;
  const v = () => new THREE.Vector3(), marks = Object.fromEntries((['bow', 'stern', 'portBow', 'starBow', 'portMid', 'starMid', 'portAft', 'starAft', 'gun', 'tiePort', 'tieStar', 'lamp'] as const).map((k) => [k, v()])) as BoatExt['marks'];
  const last = v(), vel = v(), path = Array.from({ length: 10 }, v), tip = v(), gl = v(), gr = v(), stand = v(), helm = v(), rp = v(), rd = v(), sd = v(), q = new THREE.Quaternion(), m = new THREE.Matrix4(), a = v(), b = v(), one = new THREE.Vector3(1, 1, 1); let seen = false;
  const sub = subPass(engine); // 水下那截弦：相机入水时挪到介质之后补画
  const freeRig = () => { ship?.dispose(); angler?.dispose(); rod?.dispose(); if (line) { sub.remove(line.below); line.dispose(); } lure?.dispose(); mat?.dispose(); skin?.dispose(); object.clear(); };
  const setGear = () => { const l = lineLook(gear.line); rod.set(gear.rod, gear.reel, l.c); line.setLook(l); };
  const putShip = () => { ship = new ShipView(id, engine.q, u, mods); object.add(ship.group); const h = ship.model, d = SHIPS[id as ShipId] ?? SHIPS.sanban; stand.set(...d.stand); helm.set(...h.helm.p); rp.set(...h.rack.p); rd.set(...h.rack.d); ship.lampLevel = api.lampLevel; };
  const build = () => { u = boatUniforms(engine.q); mat = boatMaterial(u, { side: THREE.DoubleSide }); skin = boatMaterial(u, { side: THREE.DoubleSide }); angler = new Angler(mat, skin, object, engine.q.level === 'low' ? 0.62 : 1); rod = new RodView(mat, object); line = new LineView(object); sub.add(line.below); lure = new LureView(mat, object); putShip(); setGear(); lure.set(kind); };
  const local = (x: number, y: number, z: number, o: THREE.Vector3) => o.set(x, y, z).applyMatrix4(object.matrixWorld);
  const api: BoatExt = {
    object, get id() { return id; }, hullOn: true, get length() { return ship.model.hull.h.len; }, sea: null, entry: v(), entryOn: false, dip: 0, marks, light: null, lampLevel: null, get lineLength() { return line.length; },
    update(f: FrameInfo, p: BoatPose, an: AnglerPose, l: LineState) {
      const dt = Math.min(Math.max(f.dt, 0), 0.05); object.position.set(p.x, p.y, p.z); object.rotation.set(p.pitch, p.yaw, p.roll); a.copy(object.position).sub(last); if (!seen || a.lengthSq() > 25) a.set(0, 0, 0); if (dt > 1e-4) vel.lerp(a.divideScalar(dt), 1 - Math.exp(-4 * dt)); last.copy(object.position); seen = true; object.updateMatrixWorld(true);
      ship.group.visible = api.hullOn; ship.lampLevel = api.lampLevel; ship.update(f, p, vel.x, vel.z); const h = ship.model.helm.kind, sea = api.sea ?? (() => 0); let L: THREE.Vector3 | null = null, R: THREE.Vector3 | null = null;
      if (an.mode === 'steer') { if (h === 'oars') { L = ship.grip('oarL', gl); R = ship.grip('oarR', gr); } else if (h === 'scull') { R = ship.grip('scull', gr); if (R) L = gl.copy(R).add(b.set(0, 0.0, 0.2).applyQuaternion(object.quaternion)); } else if (h === 'tiller') R = ship.grip('rudder', gr); }
      sd.set(0, 0, 0); angler.update({ t: f.t, dt, boat: p, a: an, l, helm: h, gripL: L, gripR: R, stand, helmAt: helm, rackP: rp, rackD: rd, ship: object, seaDir: sd }, rod, tip);
      // 弦沿竿穿环
      let n = 0; const r0 = rod.style.r(0.3); rod.at(ROD.reel + rod.reelR * 0.5, 0, -r0 - rod.reelR * 0.62, path[n++]!); for (const s of rod.guides) { const g = rod.style.r(s) + 0.012; rod.at(s, 0, -g, path[n++]!); } path[n++]!.copy(tip); const fl = lure.kind === 'float' && (an.mode === 'wait' || an.mode === 'cast');
      line.update(f.t, dt, l, { sea, path, np: n, float: fl && l.end.y < sea(l.end.x, l.end.z), loose: an.mode === 'cast' ? 0.5 + 0.5 * Math.sin(Math.min(1, (an.k ?? 0)) * Math.PI) : 0 }); api.entry.copy(line.entry); api.entryOn = line.inWater;
      const show = l.on && lure.kind !== 'none' && (an.mode === 'cast' || an.mode === 'wait'); lure.mesh.visible = show;
      if (show) { if (fl && line.inWater) { const e = line.entry, bob = Math.sin(f.t * 2.3) * 0.012 + Math.sin(f.t * 3.9) * 0.006; q.setFromEuler(new THREE.Euler(Math.sin(f.t * 1.7) * 0.07 + api.dip * 0.35, 0, Math.cos(f.t * 1.3) * 0.07)); m.compose(a.set(e.x, e.y - 0.02 + bob - api.dip * 0.42, e.z), q, one); } else { a.copy(tip).sub(l.end).normalize(); if (line.inWater) a.y *= 0.35; if (lure.kind === 'fly' || lure.kind === 'glow' || lure.kind === 'float') q.setFromUnitVectors(b.set(0, 1, 0), a.normalize()); else { b.set(0, 0, -1); q.setFromUnitVectors(b, a.normalize()); } m.compose(l.end, q, one); } lure.mesh.matrix.copy(m); lure.mesh.matrixWorld.copy(m); }
      // 给特效与镜头的挂点
      const H = ship.model.hull, z0 = H.z(0), wl = (t: number) => H.xAt(t, 0.05), F = ship.model.fix; let bt = 0; while (bt < 0.3 && H.h.keel(bt) > 0) bt += 0.01; let st = 1; while (st > 0.7 && H.h.keel(st) > 0) st -= 0.01; local(0, 0, H.z(bt), marks.bow); local(0, 0, H.z(st), marks.stern); for (const [k, s] of [['port', -1], ['star', 1]] as const) { local(s * wl(bt + 0.08), 0, H.z(bt + 0.08), marks[`${k}Bow`]); local(s * wl(0.5), 0, 0, marks[`${k}Mid`]); local(s * wl(st - 0.06), 0, H.z(st - 0.06), marks[`${k}Aft`]); } local(F.gun[0], F.gun[1] + 0.8, F.gun[2] - 0.8, marks.gun); local(-F.tie[0], F.tie[1], F.tie[2], marks.tiePort); local(F.tie[0], F.tie[1], F.tie[2], marks.tieStar); void z0;
      const lm = ship.model.lamps[0]; if (lm) { local(lm.p[0], lm.p[1] - 0.25 * lm.s, lm.p[2], marks.lamp); if (api.light) { api.light.position.copy(marks.lamp); api.light.color.setRGB(1, 0.5, 0.18); api.light.distance = 6 + api.length * 0.6; api.light.intensity = 6 * u.uGlow.value * lm.s; } }
    },
    rodTip: (o) => rod.tip(o), head: (o) => angler.head(o), palm: (o) => angler.palm(o), setLure(k) { kind = k; lure.set(k); },
    setShip(s) { if (s === id) return; id = s; object.remove(ship.group); ship.dispose(); putShip(); seen = false; }, setGear(g) { gear = { ...g }; setGear(); },
    setMods(x) { const re = (x.paint ?? 0) !== (mods.paint ?? 0) || (x.sail ?? 0) !== (mods.sail ?? 0); mods = { ...x }; if (re) { object.remove(ship.group); ship.dispose(); putShip(); } else ship.setMods(mods); }, // 换漆换帆要重烤顶点色，只在港里做
    dispose() { dead = true; freeRig(); object.removeFromParent(); },
  };
  build(); engine.onQuality(() => { if (!dead) { freeRig(); build(); } }); return api;
}
