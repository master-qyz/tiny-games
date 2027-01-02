// 台上除了阿浪以外的人：照 show.actors 摆位置、做动作、转头、说话点头。一个人一次绘制。
// 只读分镜机。姿势写在 poses.ts，骨头在 puppet.ts，尺寸在 folk.ts；这里管的是他坐在哪儿、手该够着什么、谁先备好。
import * as THREE from 'three';
import { clamp, damp, smooth, wrapPi } from '../../src/core/math';
import type { Stage } from '../../src/game/stage';
import type { FrameInfo } from '../../src/render/engine';
import { U } from '../../src/render/shared';
import { K } from '../map';
import type { Game } from '../story/game';
import type { Actor, Thing, Who } from '../story/types';
import { Drips, Held, Speaker, type What } from './bits';
import { FOLK, type Folk } from './folk';
import { model } from './glb';
import { ELDER, Gait, KID, POSES, type In, type Pose } from './poses';
import { C, Puppet } from './puppet';

type Man = Exclude<Who, 'hero'>; type On = 'world' | 'me' | Thing;
const V = () => new THREE.Vector3(), a0 = V(), b0 = V(), c0 = V(), UP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1), q0 = new THREE.Quaternion(), m1 = new THREE.Matrix4();
/** 你那条船上量好的：动次坐哪儿、舵柄正中时握在哪、音箱顶 */
const SKIFF = { grip: V().set(0.2, 1.03, 1.68), amp: V().set(-0.02, 1.13, 0.47) };
/** 老爸那条船：坐哪儿、舵柄握在哪（船摆正时）、座板和船头平板多高 */
const OLD = { seat: [0, -0.05, 1.36] as const, grip: V().set(0.248, 0.6, 1.56) }; const plank = (z: number) => (z < -1.25 ? 0.394 : Math.abs(z - 0.265) < 0.2 || Math.abs(z + 0.8) < 0.2 || Math.abs(z - 1.36) < 0.2 ? 0.283 : -0.05);

/** 一个人 */
interface Body { who: Man; set: Record<string, Pose>; p: Puppet; gait: Gait; held: Held; o: In; on: On | ''; /** 上一帧在它那块地方的坐标 */ at: THREE.Vector3; place: THREE.Matrix4; seen: boolean; act: string; air: number; /** 掉下来、飞出去之前坐在世界里哪儿 */ from: THREE.Vector3; talk: number }

export class Cast {
  private men = new Map<Folk, Body>(); private list: Body[] = []; readonly speaker: Speaker; private drips: Drips; private t = 0; private slow = 1; /** 推杆推出来的歪：不等船 */ private steer = 0; private yaw0 = 0; private air = 0; private wet = 0; private wetT = 9; private neck = 0;
  private motor: THREE.Object3D | null = null; private motorAt = V(); private motorOf: THREE.Object3D | null = null; private look = 0; private oldGrip: THREE.Vector3 | null = null; private tiller = V(); private amp = V(); private order: Folk[] = ['dad', 'kid', 'dongci', 'boss', 'mina', 'gus', 'nico', 'pupil1', 'pupil2', 'pupil3', 'elder']; private later: What[] = ['bass', 'skewer']; private idle = 0;
  /** frame：坐在某样东西上头时问它要矩阵，就是 Things.frame */
  constructor(private st: Stage, private g: Game, private frame: (on: On) => THREE.Matrix4) { this.speaker = new Speaker(st); this.drips = new Drips(st); void model('oldboat').then((m) => { const i = m?.names.indexOf('Motor') ?? -1; if (m && i >= 0) this.oldGrip = OLD.grip.clone().applyMatrix4(m.rest[i]!.clone().invert()); }); }
  /** 载入的时候先把头五分钟的三个人备好。别的人隔一会儿悄悄备一个 */
  async prep(list: readonly Folk[] = ['dad', 'kid', 'dongci']) { await Promise.all(list.map((k) => model(FOLK[k].file))); for (const k of list) this.get(k); this.get('dongci').held.warm('fry'); }
  private get(k: Folk): Body {
    let b = this.men.get(k); if (b) return b; const i = this.order.indexOf(k); if (i >= 0) this.order.splice(i, 1); const p = new Puppet(FOLK[k]); p.root.visible = false; this.st.engine.scene.add(p.root); const who: Man = k === 'kid' ? 'nico' : k === 'elder' ? 'gus' : k;
    b = { who, set: k === 'kid' ? KID : k === 'elder' ? ELDER : POSES[who], p, gait: new Gait(), held: new Held(this.st), on: '', at: V(), place: new THREE.Matrix4(), seen: false, act: '', air: 0, from: V(), talk: 0, o: { t: 0, age: 0, k: 0, steer: 0, gas: 0, air: 0, tiller: null, side: 1, amp: null, see: V(), has: false, mind: 1, goX: 0, goY: 0, goZ: 0, goYaw: 0, rodL: V(), rodR: V(), rod: false, hold: '', aboard: false, talk: 0 } }; this.men.set(k, b); this.list.push(b); return b;
  }
  /** 谁的头顶在世界里哪儿，说话的气泡挂那儿。没在台上是 false */
  head(w: Who, out: THREE.Vector3): boolean { for (const b of this.list) if (b.who === w && b.seen) { const h = b.p.S.head; b.p.headAt(h[0], h[1] + 0.55, h[2], out); return true; } return false; }
  /** 谁的手心在世界里哪儿：s 左手 -1 右手 1 */
  palm(w: Who, s: 1 | -1, out: THREE.Vector3): boolean { for (const b of this.list) if (b.who === w && b.seen) { b.p.palmAt(s, out); return true; } return false; }
  /** 浇动次一身：帽子一歪，帽檐滴水，过一会儿抖一抖。规则里报的大浪、砸船它自己听得见，别处要浇就叫这个 */
  douse() { this.wet = 1; this.wetT = 0; }

  place(f: FrameInfo) {
    const g = this.g, S = g.show, rdt = f.dt; this.slow += (g.slow - this.slow) * (1 - Math.exp(-7 * rdt)); const dt = rdt * (g.still ? 1 : this.slow); this.t += dt; for (const c of g.cues) if (c.k === 'cut') for (const b of this.list) b.on = ''; this.helm(rdt); this.storm(dt); this.tools();
    for (const b of this.list) b.seen = false; for (const w in S.actors) if (w !== 'hero') this.one(w as Man, S.actors[w as Man]!, dt); for (const b of this.list) if (b.p.root.visible !== b.seen) { b.p.root.visible = b.seen; if (!b.seen) { b.on = ''; b.held.hide(); } }
    const B = this.st.boat, skiff = S.hull === 'skiff' && B.hullOn && B.object.visible ? B.object.matrixWorld /* 阿浪上了岸，船那边把整条船挪到他脚下、船壳不画，音箱也别跟着上街 */ : S.props.skiff && this.frame('skiff').elements[13]! > -0.5 ? this.frame('skiff') : null; this.speaker.step(skiff, S.power && S.music !== 'silence', dt); this.drip(dt); if ((this.idle += rdt) > 0.9 && (this.order.length || this.later.length)) { this.idle = 0; if (this.order.length) this.get(this.order[0]!); else this.get('dongci').held.warm(this.later.pop()!); }
  }
  /** 手往哪推，身子先往哪倒。没人推就坐直：船头不会自己拐，他也不会自己歪 */
  private helm(dt: number) {
    const g = this.g, h = g.hands, b = g.boat, H = g.show.hands; let x = 0, z = 0; if (g.drive) { x = g.drive.x; z = g.drive.z; } else if (g.show.hud && H.stick === 'on' && !g.still) { const a = K + (h.look ?? 0), c = Math.cos(a), n = Math.sin(a); x = c * h.x - n * h.y; z = -n * h.x - c * h.y; } const l = Math.min(1, Math.hypot(x, z)), d = l > 0.12 ? wrapPi(Math.atan2(-x, -z) - b.yaw) : 0; let w = wrapPi(b.yaw - this.yaw0) / Math.max(dt, 1e-3); this.yaw0 = b.yaw; if (Math.abs(w) > 6) w = 0; /* 杆一推，差多少角度立刻就有，船还没动他已经倒过去了；船转起来以后再接着压住 */ this.steer = damp(this.steer, -clamp((d / 0.32) * smooth(0.1, 0.55, l) + w / 2.6, -1, 1), 16, dt);
    this.air = damp(this.air, b.air && b.y > 0.5 ? 1 : 0, 9, dt);
  }
  /** 什么时候算浇着了：砸回水里、撞上大鱼、大浪拍过来，还有左上角那张小脸换成滴水的那几回 */
  private storm(dt: number) {
    const g = this.g; for (const e of g.sea.ev) if ((e.k === 'land' && e.v > 0.45) || (e.k === 'ram' && e.v > 0.4)) this.douse(); for (const c of g.cues) if (c.k === 'splash' && c.size > 1.6 && Math.hypot(c.x - g.boat.x, c.z - g.boat.z) < 3.5) this.douse(); if (g.show.faces.on && g.show.faces.dong === 'shui') { if (this.wetT > 2.5) this.wetT = 2.5; this.wet = Math.max(this.wet, 0.8); }
    this.wetT += dt; this.wet *= Math.exp(-dt / (this.wetT < 1.2 ? 9 : 2.6)); this.neck = damp(this.neck, g.show.faces.dong === 'bo' ? 1 : 0, 6, dt);
  }
  /** 舵柄、音箱这会儿在世界里哪儿 */
  private tools() {
    const o = this.st.boat.object, old = this.g.show.hull === 'oldboat'; if (!this.motor || !this.motor.parent || this.motorOf !== (old ? o : null) || --this.look < 0) { this.look = 60; this.motorOf = old ? o : null; this.motor = null; o.traverse((q) => { if (old ? q.name === 'Motor' : Math.abs(q.position.y - 0.56) < 0.01 && Math.abs(q.position.z - 2.52) < 0.05 && q.position.x === 0) this.motor ??= q; }); this.motorAt.set(0.2, 0.47, -0.84); if (old && this.oldGrip) this.motorAt.copy(this.oldGrip); }
    if (this.motor) { this.motor.updateWorldMatrix(true, false); this.tiller.copy(this.motorAt).applyMatrix4(this.motor.matrixWorld); } else this.tiller.copy(old ? OLD.grip : SKIFF.grip).applyMatrix4(o.matrixWorld);
  }

  private one(w: Man, a: Actor, dt: number) {
    const kid = this.g.show.age === 'kid', /* 十二年后老爸只有两张模型：筏子上盘腿坐着的、上了岸站着的。写戏的叫他 dad 还是 gus 都认 */ b = this.get(w === 'nico' && kid ? 'kid' : (w === 'dad' && !kid) || (w === 'gus' && a.on === 'world') ? 'elder' : w), { p, o } = b, g = this.g, M = this.frame(a.on), boat = a.on === 'me', old = boat && g.show.hull === 'oldboat'; b.who = w; b.seen = true; let { x, y, z } = a; const fresh = b.on === '';
    if (old) { if (w === 'dad') [x, y, z] = OLD.seat; else if (w === 'nico') y = plank(z); } // 老木船的板子多高量好了，不靠写戏的报数
    // 一样动作刚开头时他在哪儿，飞出去要从那儿飞
    if (a.act !== b.act) { b.act = a.act; b.from.setFromMatrixPosition(p.root.matrixWorld); } const fly = w === 'dad' && a.act === 'tumble'; b.place.compose(a0.set(x, y, z), q0.setFromAxisAngle(UP, a.yaw), ONE).premultiply(M); if (fly) this.flung(b, a.age);
    // 走了多远：在他踩着的那块地方里量，船跑得再快也不算他在走
    a0.set(x + p.X[C.x]!, y, z + p.X[C.z]!); let vx = 0, vz = 0, vy = 0; if (!fresh && b.on === a.on && dt > 1e-4) { b0.copy(a0).sub(b.at).divideScalar(dt); if (b0.lengthSq() < 400) { vx = b0.x; vz = b0.z; vy = b0.y; } else p.snap(); } if (fresh) { p.snap(); b.gait.reset(); } b.on = a.on; b.at.copy(a0); const ya = a.yaw + p.X[C.yaw]!, c = Math.cos(ya), s = Math.sin(ya), rx = c * vx - s * vz, rz = s * vx + c * vz;
    o.t = this.t; o.age = a.age; o.k = a.k; o.steer = boat ? this.steer : 0; o.gas = boat ? clamp(g.boat.speed / 11) : 0; o.air = boat ? this.air : 0; o.hold = a.hold ?? ''; o.aboard = a.on !== 'world'; o.mind = 1; b.talk = damp(b.talk, a.talk, 10, dt); o.talk = b.talk; o.has = !!a.look; m1.copy(b.place).invert(); if (a.look) o.see.set(...a.look).applyMatrix4(m1);
    o.tiller = boat && g.show.hull !== 'none' && (w === 'dongci' || w === 'dad') ? this.tiller : a.on === 'skiff' && w === 'dongci' ? this.tiller.copy(SKIFF.grip).applyMatrix4(M) : null; if (o.tiller) o.side = a0.copy(o.tiller).applyMatrix4(m1).x < 0 ? -1 : 1; o.amp = (boat && g.show.hull === 'skiff') || a.on === 'skiff' ? this.amp.copy(SKIFF.amp).applyMatrix4(M) : null; if (w === 'dad' && a.act === 'grab') this.rod(b, m1); else o.rod = false;
    p.awake = false; p.rest(); const T = p.T; (b.set[a.act] ?? b.set.idle!)(p, o);
    // 看：头先转，转不过去的身子补一点
    if (o.has && o.mind > 0.01) { const h = p.S.head, yaw = Math.atan2(-o.see.x, -o.see.z) - (T[C.yaw]! + T[C.by]! * 0.8), yy = clamp(wrapPi(yaw), -1.25, 1.25) * o.mind, pit = clamp(Math.atan2(o.see.y - h[1] - 0.12, Math.hypot(o.see.x, o.see.z)), -0.6, 0.5) * o.mind; T[C.ny]! += (yy * 0.85 - T[C.ny]!) * o.mind; T[C.np]! += pit * 0.8; if (Math.abs(yy) > 0.9) T[C.by]! += (yy - Math.sign(yy) * 0.9) * 0.8; }
    if (b.talk > 0.01) { const k = b.talk, t = this.t; T[C.np]! += k * (0.05 * Math.sin(t * 8.3) + 0.03 * Math.sin(t * 13.1)); p.A[C.sq]! += 0.012 * k * Math.sin(t * 11); p.A[C.by]! += 0.03 * k * Math.sin(t * 4.1); }
    // 船歪了，人往回找平一半
    if (o.aboard && !fly) { a0.set(0, 1, 0).transformDirection(m1); if (a0.y > 0.5) { T[C.br]! -= Math.atan2(a0.x, a0.y) * 0.5 * (1 - 0.8 * Math.abs(o.steer)); T[C.bp]! += Math.atan2(a0.z, a0.y) * 0.4; } } if (w === 'dongci') this.otter(p, o); else if (!fly) b.gait.step(p, rx, rz, a.on === 'world' ? vy : 0, dt, false); if (w === 'dongci') b.gait.step(p, rx, rz, a.on === 'world' ? vy : 0, dt, true);
    p.pose(b.place, dt); const d = a0.setFromMatrixPosition(p.root.matrixWorld).distanceTo(this.st.engine.camera.position); if (p.mesh) p.mesh.castShadow = d < 70; b.held.step(p, a, w === 'dongci' ? -1 : 1, d < 40);
  }
  /** 只有动次有的：浇湿了帽子往下耷拉、过一会儿抖水；耳机滑到脖子上；音乐响着，脑袋跟着点 */
  private otter(p: Puppet, o: In) {
    const T = p.T, t = this.wetT, w = this.wet, sh = smooth(1.5, 1.6, t) * (1 - smooth(2.1, 2.35, t)) * (w > 0.2 ? 1 : 0); T[C.hatP]! += -0.17 * w; T[C.hatY]! += -0.02 * w; if (t < 0.5) { T[C.bp]! -= 0.25 * (1 - t * 2); T[C.np]! -= 0.2 * (1 - t * 2); T[C.sq] = 0.93; } if (sh > 0.01) { const q = Math.sin(o.t * 46) * sh; p.A[C.br]! += 0.13 * q; p.A[C.ny]! += 0.34 * q; p.A[C.nr]! += -0.1 * q; }
    const n = this.neck; T[C.ap] = 1.72 * n; T[C.ay] = -0.17 * n; T[C.az] = 0.03 * n; if (this.g.show.power && this.g.show.music !== 'silence' && o.mind > 0.5) { const k = clamp(U.uBeat.value.x); p.A[C.np]! -= 0.06 * k; p.A[C.hy]! -= 0.012 * k; }
  }
  private drip(dt: number) { const b = this.men.get('dongci'), on = !!b?.seen && b.p.ok; if (!on) { this.drips.mesh.visible = false; return; } const p = b!.p, t = this.wetT; this.drips.step(dt, this.wet, t > 1.5 && t < 2.2 && this.wet > 0.2 ? 1 : 0, this.brim, p.root.matrixWorld.elements[13]! - 0.3); }
  private brim = (a: number, o: THREE.Vector3) => { const k = a * 1.25, p = this.men.get('dongci')!.p; p.headAt(0.285 * Math.sin(k), 0.735, a === 0 ? -0.05 : -0.08 - 0.285 * Math.cos(k), o, true); };
  /** 老爸抢竿：站到竿子后头、船板上，两只手攥住竿把往上那两截 */
  private rod(b: Body, inv: THREE.Matrix4) {
    const o = b.o, B = this.st.boat; B.rodAt(0.2, o.rodR); B.rodAt(0.36, o.rodL); if (o.rodR.lengthSq() < 1e-6) { o.rod = false; o.goX = 0.3; o.goZ = -1.5; return; } a0.copy(o.rodR).applyMatrix4(inv); b0.copy(o.rodL).applyMatrix4(inv); c0.copy(b0).sub(a0); c0.y = 0; if (c0.lengthSq() < 1e-3) c0.set(0, 0, -1); c0.normalize(); o.goYaw = clamp(Math.atan2(-c0.x, -c0.z), -1.9, 1.9);
    o.goX = clamp(a0.x - c0.x * 0.42 - c0.z * 0.16, -0.1, 0.1); o.goZ = clamp(a0.z - c0.z * 0.42 + c0.x * 0.16, -2.3, -0.7); /* 船头窄，再往前、再往边上腿就伸到船外去了 */ o.goY = 0; o.rod = true;
  }
  /** 船翻上天：人从座位上甩出来，倒挂在船底下那片白花花的水上头，脸冲着镜头 */
  private flung(b: Body, age: number) {
    const m = this.st.boat.object.matrixWorld.elements, cam = this.st.engine.camera.position, k = smooth(0, 0.55, age); a0.set(m[12]!, m[13]!, m[14]!); const dx = cam.x - a0.x, dz = cam.z - a0.z, l = Math.hypot(dx, dz) || 1, sea = this.st.seaAt(a0.x, a0.z); b0.set(a0.x - (dz / l) * 0.95 + (dx / l) * 0.5, Math.max(sea + 0.55, a0.y - 2.5), a0.z + (dx / l) * 0.95 + (dz / l) * 0.5); b0.lerpVectors(b.from, b0, k); b.place.compose(b0, q0.setFromAxisAngle(UP, Math.atan2(-dx, -dz)), ONE);
  }
  /** 一共画几次、几个面（看开销用） */
  get cost() { let n = 0, t = 0; for (const b of this.list) if (b.seen) { n++; t += b.p.tris; } return { n, tris: t }; }
}
