// 两排脚印共用一块鞋底。换目标、走偏或开门才重寻路，沿路走过一段再收掉身后的脚印。
import * as THREE from 'three';
import { COACH } from '../../../data/tune/story.js';

const K = COACH.trail, M = new THREE.Matrix4(), P = new THREE.Vector3();
export class Trail {
  constructor(S) {
    this.S = S;
    const shape = new THREE.Shape(); shape.moveTo(-.2,.08); shape.lineTo(-.18,.32); shape.lineTo(0,.44); shape.lineTo(.18,.32); shape.lineTo(.2,.08); shape.lineTo(.11,-.14); shape.lineTo(-.11,-.14); shape.closePath();
    const heel = new THREE.Shape(); heel.moveTo(-.11,-.22); heel.lineTo(.11,-.22); heel.lineTo(.11,-.38); heel.lineTo(-.11,-.38); heel.closePath();
    const geo = new THREE.ShapeGeometry([shape,heel]); geo.rotateX(-Math.PI/2); geo.scale(K.width,1,K.width);
    const mesh = this.mesh = new THREE.InstancedMesh(geo,new THREE.MeshBasicMaterial({color:'#00604e',toneMapped:false,side:THREE.DoubleSide}),K.max);
    mesh.frustumCulled = false; mesh.count = 0; S.scene.add(mesh); S.rf.hide.push(mesh);
  }
  update(dt,g) {
    const S = this.S, p = S.player.pos, G = S.grid, m = this.mesh;
    if (!g) { this.goal = null; this.path = null; m.count = 0; return; }
    if (g === this.goal && G.ver === this.ver) {
      if ((this.wait -= dt) > 0) return; this.wait = K.tick;
      const a = this.path?.[this.next];
      if (a && Math.hypot(p.x-a.x,p.z-a.z) < K.turn && this.next+1 < this.path.length) this.next++;
      if (Math.hypot(p.x-this.x,p.z-this.z) < K.drift) return;
    }
    this.x = p.x; this.z = p.z; this.ver = G.ver; this.goal = g; this.wait = K.tick;
    // 柜台中间是实心的，终点用面向玩家的可走格，标记仍留在货上。
    const nav = G.nav(K.r), k = G.node(nav,g.x,g.z);
    const path = this.path = k < 0 ? null : G.path(p.x,p.z,G.nodeX(nav,k),G.nodeZ(nav,k),K.r);
    this.next = 1; m.count = 0; if (!path) return;
    let d = K.gap;
    for (let i = 1; i < path.length && m.count < K.max; i++) {
      const a = path[i-1], b = path[i], x = b.x-a.x, z = b.z-a.z, l = Math.hypot(x,z);
      if (!l) continue; M.makeRotationY(Math.atan2(-x,-z));
      for (; d < l && m.count < K.max; d += K.gap) {
        const side = (m.count%2 ? 1 : -1)*K.width/4;
        P.set(a.x+(d*x-side*z)/l,K.height,a.z+(d*z+side*x)/l); m.setMatrixAt(m.count++,M.setPosition(P));
      }
      d -= l;
    }
    if (m.count) m.instanceMatrix.needsUpdate = true;
  }
}
