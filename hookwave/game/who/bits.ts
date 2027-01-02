// 人身边的零碎：船上那只橙音箱、手里拿的鱼和串、浇了一身以后帽檐往下滴的水。
import * as THREE from 'three';
import type { Stage } from '../../src/game/stage';
import { LAYER, U } from '../../src/render/shared';
import { make, still, trim, type Made } from '../fish-stock';
import { Pen, paint } from '../set-pen';
import type { Actor } from '../story/types';
import { glb } from './glb';
import type { Puppet } from './puppet';

let coat: THREE.Material | null = null; const mesh = (p: Pen) => { const m = new THREE.Mesh(p.pack(), (coat ??= paint({ react: 0.3 }))); m.castShadow = m.receiveShadow = true; m.userData.cast = 'near'; m.userData.reflect = false; return m; };
const M = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), P = new THREE.Vector3(), Q = new THREE.Vector3();

// ───── 音箱 ─────
/** 船身上烘死的那只动不了，所以把模型放大一圈，整个罩住它。鼓一响，整只一蹲一胀，喇叭往外顶，天线跟着甩；音乐一关就不动了 */
/** 各边放大多少：烘死的那只连喇叭圈带捆绳有 0.65 宽、0.67 高、0.43 深，少一点就戳出来 */
const BIG = [1.28, 1.2, 1.42] as const;
export class Speaker {
  readonly root = new THREE.Group(); private g = glb('speaker'); private at = new THREE.Vector3(); private k = 0; private v = 0; private was = 0;
  constructor(st: Stage) { this.root.add(this.g.root); this.root.matrixAutoUpdate = this.root.visible = false; st.engine.scene.add(this.root); void this.g.ready.then(() => { const c = this.g.node('Cone'); if (c) this.at.copy(c.position); }); }
  /** on 是它坐着的那条船的矩阵，没有就收起来 */
  step(on: THREE.Matrix4 | null, play: boolean, dt: number) {
    const o = this.root; o.visible = !!on; if (!on) return; const b = play ? Math.min(1, U.uBeat.value.x) : 0; if (b > this.was + 0.08 || b > 0.55) this.v += Math.max(0, b - this.k) * 260 * dt; this.was = b; this.v += (-this.k * 420 - this.v * 17) * dt; this.k += this.v * dt; this.k = Math.min(1.2, Math.max(-0.22, this.k)); const k = this.k;
    o.matrix.copy(on).multiply(M.makeRotationY(0.1 + Math.PI).setPosition(-0.02, 0.415, 0.47)).multiply(M.makeScale(BIG[0] * (1 + 0.09 * k), BIG[1] * (1 + 0.15 * k), BIG[2] * (1 + 0.07 * k))); o.matrixWorldNeedsUpdate = true; /* 正脸冲着船尾：动次听得见，镜头也在那头 */
    const c = this.g.node('Cone'), a = this.g.node('Antenna'); if (c) { c.position.set(this.at.x, this.at.y, this.at.z - 0.045 * k); c.scale.setScalar(1 + 0.12 * k); } if (a) a.rotation.z = 0.16 * k;
  }
}

// ───── 手里拿的 ─────
export type What = 'fry' | 'bass' | 'skewer' | 'phone';
/** 竹签串：手捏着下头，往上四块 */
const stick = () => { const p = new Pen(63); p.ink('#e8c98a'); p.tube([[0, -0.07, 0], [0, 0.42, 0]], [0.008, 0.006], 5, { cap: true }); for (let i = 0; i < 4; i++) { p.ink(i % 2 ? '#d98a35' : '#c0662a', 0, 0.06); p.push(); p.move(0, 0.12 + i * 0.072, 0); p.rotY(i * 0.6); p.rbox(0, 0, 0, 0.09, 0.062, 0.062, 0.02, { seg: 1, bottom: true }); p.pop(); } return mesh(p); };
const slab = () => { const p = new Pen(64); p.ink('#1fa3a8'); p.rbox(0, -0.02, 0, 0.085, 0.17, 0.018, 0.014, { seg: 1, bottom: true }); p.ink('#22304a'); p.box(0, 0, 0.012, 0.07, 0.13, 0.004, 63); return mesh(p); };
export class Held {
  private o: THREE.Object3D | null = null; private what: What | '' = ''; private fish: Made | null = null; private all = new Map<What, { o: THREE.Object3D; fish: Made | null }>();
  constructor(private st: Stage) {}
  private get(w: What) { let r = this.all.get(w); if (!r) { let fish: Made | null = null, o: THREE.Object3D; if (w === 'fry' || w === 'bass') { fish = make(w, { detail: 1 }); still(fish, w === 'fry' ? 0.4 : 0.86, 0.15, w === 'bass' ? 0.5 : 0.15); fish.mesh.castShadow = true; fish.mesh.userData.cast = 'near'; o = fish.v.object; } else o = w === 'skewer' ? stick() : slab(); o.matrixAutoUpdate = o.visible = false; this.st.engine.scene.add(o); this.all.set(w, (r = { o, fish })); } return r; }
  /** 先做好搁着：现做一条鱼要顿一下 */
  warm(w: What) { this.get(w); }
  hide() { if (this.o) this.o.visible = false; this.o = null; this.what = ''; }
  /** 人摆好以后叫。hand 是拿东西的那只手 */
  step(p: Puppet, a: Actor, hand: 1 | -1, near: boolean) {
    const w: What | '' = !a.hold || a.hold === 'camera' ? '' : a.hold; if (w !== this.what) { this.hide(); if (w) { const r = this.get(w); this.o = r.o; this.fish = r.fish; } this.what = w; } const o = this.o; if (!o || !p.ok) return; o.visible = true; p.palmFrame(hand, M); const e = M.elements, s = o.scale;
    if (w === 'bass') { // 横抱在怀里：两只手掌心连着的那条线就是鱼身子
      p.palmAt(-1, P); p.palmAt(1, Q); X.copy(Q).sub(P).normalize(); P.lerp(Q, 0.5); Y.set(0, 1, 0).transformDirection(p.root.matrixWorld); Z.set(0, 0, 1).transformDirection(p.root.matrixWorld); P.addScaledVector(Z, 0.07).addScaledVector(Y, 0.02); Z.copy(X).negate(); X.crossVectors(Y, Z).normalize(); Y.crossVectors(Z, X);
    } else if (w === 'fry') { Z.set(-e[4]!, -e[5]!, -e[6]!); X.set(e[0]!, e[1]!, e[2]!).negate(); Y.crossVectors(Z, X); P.set(e[12]!, e[13]!, e[14]!).addScaledVector(Z, -0.17); } // 捏着尾巴，鱼头顺着指头往前
    else { Y.set(0, 1, 0).transformDirection(p.root.matrixWorld); Z.set(0, 0, 1).transformDirection(p.root.matrixWorld); Y.addScaledVector(Z, -0.28).normalize(); X.crossVectors(Y, Z).normalize(); Z.crossVectors(X, Y); P.set(e[12]!, e[13]!, e[14]!); }
    o.matrix.set(X.x * s.x, Y.x * s.y, Z.x * s.z, P.x, X.y * s.x, Y.y * s.y, Z.y * s.z, P.y, X.z * s.x, Y.z * s.y, Z.z * s.z, P.z, 0, 0, 0, 1); o.matrixWorldNeedsUpdate = true; if (this.fish && near) trim(this.fish, this.st);
  }
}

// ───── 帽檐滴水 ─────
/** 十几颗水珠：在帽檐上挂一会儿，坠下去，落到船板上就没了。一次画完，不滴的时候整个不画 */
const N = 14; export class Drips {
  readonly mesh: THREE.InstancedMesh; private p = new Float32Array(N * 3); private v = new Float32Array(N * 3); private t = new Float32Array(N); private live = 0;
  constructor(st: Stage) {
    const g = new THREE.LatheGeometry([[0, -1], [0.62, -0.7], [0.8, -0.25], [0.5, 0.4], [0, 1.5]].map((q) => new THREE.Vector2(q[0]!, q[1]!)), 7), m = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.62, 0.9, 1), transparent: true, opacity: 0.85, depthWrite: false }); this.mesh = new THREE.InstancedMesh(g, m, N); this.mesh.frustumCulled = false; this.mesh.castShadow = false; this.mesh.userData.cast = 'none'; this.mesh.visible = false; this.mesh.layers.set(LAYER.FX); st.engine.scene.add(this.mesh); for (let i = 0; i < N; i++) this.t[i] = -1;
  }
  /** wet 帽子有多湿；burst 这一下甩出去几成；brim 给第几颗在帽檐上的位置（世界）；floor 船板多高 */
  step(dt: number, wet: number, burst: number, brim: (a: number, o: THREE.Vector3) => void, floor: number) {
    const { p, v, t, mesh } = this; if (wet < 0.03 && !this.live) { mesh.visible = false; return; } this.live = 0;
    for (let i = 0; i < N; i++) {
      const o = i * 3; if (t[i]! < 0) { t[i] = t[i]! + dt * (0.5 + 2.2 * wet); if (t[i]! < 0 || wet < 0.05) { M.makeScale(0, 0, 0); mesh.setMatrixAt(i, M); continue; } t[i] = 0.0001; } this.live++; t[i]! += dt; const a = ((i * 0.618) % 1) * 2 - 1, hang = 0.22 + 0.2 * ((i * 0.37) % 1);
      if (t[i]! < hang && burst < 0.3) { brim(a, P); p[o] = P.x; p[o + 1] = P.y - 0.03 * (t[i]! / hang); p[o + 2] = P.z; v[o] = v[o + 1] = v[o + 2] = 0; } else { if (burst > 0.3 && v[o + 1]! > -0.4) { brim(0, Q); v[o] = (p[o]! - Q.x) * 7; v[o + 2] = (p[o + 2]! - Q.z) * 7; v[o + 1] = 1.4; t[i] = 1; } v[o + 1]! -= 9.8 * dt; for (let c = 0; c < 3; c++) p[o + c]! += v[o + c]! * dt; }
      if (p[o + 1]! < floor || t[i]! > 3) { t[i] = -0.15 - ((i * 0.53) % 1) * 0.9; M.makeScale(0, 0, 0); } else { const k = 0.024 * Math.min(1, t[i]! / 0.12), y = Math.min(2.4, 1.1 + Math.abs(v[o + 1]!) * 0.35); M.makeScale(k, k * y, k).setPosition(p[o]!, p[o + 1]!, p[o + 2]!); } mesh.setMatrixAt(i, M);
    }
    mesh.visible = this.live > 0; mesh.instanceMatrix.needsUpdate = true;
  }
}
