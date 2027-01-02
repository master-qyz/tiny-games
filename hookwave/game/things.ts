// 台上的东西：照 show.props 摆，没人要的收起来。全部在载入时建好；没叫 prep 就直接要的，头一回露面才建。
// 位置是一层层套的：东西可以搁在世界里、搁在你这条船上、搁在另一样东西上；别人问「坐在它上头」的矩阵，也从 frame() 拿。
import * as THREE from 'three';
import type { FrameInfo } from '../src/render/engine';
import type { Stage } from '../src/game/stage';
import type { RideState } from '../src/world/api';
import { newRide, rideWaves } from '../src/world/ride';
import type { Game } from './story/game';
import type { Prop, Thing } from './story/types';
import type { Item } from './things/bits';
import { fetchModels } from './who/glb';
import { bigboat, canoe, fishboat, oldboat, raft, speedboat } from './things/boats';
import { coins, crate, handnet, icebox, scale, skewer, slab, stove } from './things/food';
import { GOODS, bin, bobber, motor0, owned, rack, rod, slipper, tacklebox, ware, worn } from './things/gear';
import { fish, skiff } from './things/live';
import { freezer, lights, rope, sign, stall } from './things/street';

/** 头五分钟用得着的，载入时先建这几样 */
const SOON: readonly Thing[] = ['tacklebox', 'skiff', 'slipper', 'rod', 'fry', 'fishboat', 'icebox', 'bobber'];
/** 一样东西这会儿的样子：rigid 是不带放大的位置，套在它上头的都照这个算；n 是第几帧算的 */
interface Live { t: Thing; it: Item; rigid: THREE.Matrix4; ride: RideState; n: number; /** 这会儿在台上 */ on: boolean }

export class Things {
  private live = new Map<Thing, Live>(); private all: Live[] = []; private n = 0;
  private make: Record<Thing, () => Item>; private one = new THREE.Matrix4();
  constructor(private st: Stage, private g: Game) {
    const gone = (i: number) => owned(g.save.gear, i) || !!g.show.props[`${GOODS[i]!}1` as Thing];
    this.make = {
      skiff: () => skiff(st), oldboat, fishboat, bigboat, speedboat, raft, canoe, slipper, tacklebox, rod, bobber, fry: fish('fry'), mahi: fish('mahi'), tuna: fish('tuna'), bass: fish('bass'), star: fish('star'),
      crate1: crate(0), crate2: crate(1), crate3: crate(2), crate4: crate(3), scale, rack: rack(gone), line1: ware('line1'), reel1: ware('reel1'), motor1: ware('motor1'), net1: ware('net1'), line0: worn('line0'), reel0: worn('reel0'), motor0, bin,
      stove, slab, skewer, stall: () => stall(st, () => g.show.props.star?.on === 'stall'), sign, rope, lights: () => lights(st), freezer, icebox, handnet, coins,
    };
  }
  /** 载入的时候叫一次，等它回来再走台、开演：全部东西先建好（一样一歇，读条不卡），玩着的时候就不会顿。只等头五分钟的模型下完，后头的接着在底下悄悄下，到了自己换上 */
  async prep() {
    for (const t of SOON) this.get(t); await fetchModels(['oldboat', 'tacklebox', 'fishboat', 'gear']);
    for (const t in this.make) if (!this.live.has(t as Thing)) { this.get(t as Thing); await new Promise((r) => setTimeout(r)); }
  }
  private get(t: Thing): Live {
    let l = this.live.get(t); if (l) return l; const it = this.make[t](), o = it.o; o.name = t; o.visible = false; o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false; this.st.engine.scene.add(o); l = { t, it, rigid: new THREE.Matrix4(), ride: newRide(), n: -1, on: false }; this.live.set(t, l); this.all.push(l); return l;
  }
  /** 坐在它上头、搁在它上头用的矩阵：位置和朝向，不带放大。'me' 是你脚下这条船 */
  frame(on: 'world' | 'me' | Thing): THREE.Matrix4 { if (on === 'world') return this.one; if (on === 'me') return this.st.boat.object.matrixWorld; return this.get(on).rigid; }
  place(f: FrameInfo) {
    this.n++; this.st.boat.object.updateWorldMatrix(true, false); const P = this.g.show.props; for (const t in P) this.solve(t as Thing, f, 0);
    /* 架子上那几件、秤盘、炉子，八十米外只剩一个点，省得远远看一眼收鱼船也要画十来回 */ const c = f.camera.position; for (const l of this.all) { const on = !!P[l.t], m = l.rigid.elements; if (l.on && !on) l.it.off?.(); l.on = on; l.it.o.visible = on && (l.it.len > 1.6 || (m[12]! - c.x) ** 2 + (m[14]! - c.z) ** 2 < 6400); }
  }
  private solve(t: Thing, f: FrameInfo, deep: number) {
    const p = this.g.show.props[t], l = this.get(t); if (!p || l.n === this.n) return l.rigid; l.n = this.n; if (p.on !== 'world' && p.on !== 'me' && deep < 6) this.solve(p.on, f, deep + 1);
    let y = p.y, pitch = p.pitch, roll = p.roll; if (p.float && p.on === 'world') { rideWaves(this.sea, p.x, p.z, p.yaw, l.it.len * p.s, l.it.beam * p.s, f.dt, l.ride); y += l.ride.y; pitch += l.ride.pitch; roll += l.ride.roll; }
    Q.setFromEuler(E.set(pitch, p.yaw, roll)); l.rigid.compose(V.set(p.x, y, p.z), Q, ONE).premultiply(this.frame(p.on)); const o = l.it.o; o.matrix.copy(l.rigid).scale(S.setScalar(p.s)); o.matrixWorld.copy(o.matrix); l.it.set?.(p, f);
    /* 封口只在船正着浮在水上的时候有用；翻过来、飞起来、沉下去还留着，海面上就破一个洞 */ if (l.it.lid) { const m = l.rigid.elements; l.it.lid.visible = m[5]! > 0.35 && m[13]! > -0.45 && m[13]! < 1.6; }
    return l.rigid;
  }
  private sea = (x: number, z: number) => this.st.seaAt(x, z);
}
const Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), V = new THREE.Vector3(), S = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);

/** 老爸的旧木船，给「船和阿浪」套在脚下。模型自己会换上来；要转马达就找名字叫 Motor 的节点。封口那张叫 lid，船翻过来、离开水面时把它藏掉 */
export function oldboatShell(): THREE.Object3D { const it = oldboat(); it.o.name = 'oldboat'; if (it.lid) it.lid.name = 'lid'; return it.o; }
export type { Prop };
