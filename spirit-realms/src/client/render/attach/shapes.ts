import * as T from 'three';
import type { BeastModel } from '../../contract';
import { beastReady, createBeast } from '../models/beast';
import type { Template } from '../models/beast/build';
import { Geo, MAT, type V3 } from '../models/props/core';
import { hue, type Point } from './ink';

const gold = '#ffbb3d', jade = '#64b742';
const shapes = {
  pumpkin(g: Geo) {
    g.ring(10, i => {
      g.ball(.68, i % 2 ? '#e37910' : '#f38816', { p: [0, 0, .39], s: [.59, 1.2, .95], c2: '#ffba26', m: .18, g: .37 }, 12);
      if (!(i % 2)) g.leaf(.63, .26, jade, { p: [0, -.62, .79], r: [1.14, 0, .32], c2: '#bded54' });
    });
    g.tube([[0, .48, 0], [0, .87, 0], [.18, 1.03, 0], [.24, 1.02, 0]], .14, .061, '#427237', { c2: '#aad452' }, 8, 9);
    for (const s of [-1, 1]) {
      g.leaf(.57, .24, '#428533', { p: [0, .86, 0], r: [1.52, s * 1.35, .22], c2: '#8dd73a' }, .58);
      const vine: V3[] = [];
      for (let i = 0; i <= 23; i++) { const a = i * .33, r = .32 - i * .012; vine.push([s * (.48 - r * Math.cos(a)), .79 + r * Math.sin(a), .06]); }
      g.tube(vine, .046, .016, '#71a339', { c2: '#c3e745' });
    }
  },
  leaves(g: Geo) {
    for (let i = 0; i < 8; i++) {
      const a = i * 2.4;
      g.leaf(.6 + .28 * Math.cos(i), .22, '#247938', { p: [Math.sin(a) * .28, .13, Math.cos(a) * .28], r: [1.1, a, .15], c2: '#90c944' }, .46);
    }
    g.tube([[0, .12, 0], [.67, .14, .55], [1.1, .22, 0], [.78, .25, -.33]], .048, .02, jade, {}, 6, 12);
  },
  cloud(g: Geo) {
    const b = (x: number, y: number, z: number, r: number) => g.ball(r, '#789bcd', { p: [x, y, z], s: [1, .78, 1], c2: '#faffff', g: .17 }, 14);
    b(0, .1, 0, .49); b(.44, 0, 0, .33); b(-.45, 0, 0, .32); b(.18, -.04, .22, .29); b(-.23, -.06, .26, .25);
  },
  rock(g: Geo) { g.rock(1, '#92503a', { c2: '#edb04c', flat: true }); },
  ingot(g: Geo) {
    g.box(.59, .19, .33, '#bd501e', { c2: '#ffb23f', m: 1.6, g: .28 }, .042);
    g.box(.54, .035, .29, '#ffbe54', { p: [0, .18, 0], c2: '#fff0a3', g: .8 }, .018);
    for (const x of [-.23, .23]) g.box(.02, .17, .33, '#ffeeb1', { p: [x, .02, 0], g: .88 }, .009);
  },
  grain(g: Geo) {
    for (let i = 0; i < 5; i++) {
      const a = i * 2.4, y = .44 + .09 * Math.sin(i * 6.9);
      g.at({ p: [Math.sin(a) * .1, 0, Math.cos(a) * .1], r: [.21, a, 0] }, () => {
        g.cyl(.011, .009, y, '#999550', { c2: '#fff2cf' }, 4);
        for (let j = 0; j < 5; j++) {
          const x = j % 2 ? .027 : -.027;
          g.ball(.036, '#deb88b', { p: [x, y + j * .057, .006 * j * j], r: [.34 * j, 0, -x * 15], s: [1, 2.1, .8], c2: '#fff8cc', g: .75 }, 5);
        }
        g.cyl(.009, .001, .22, '#fffed1', { p: [0, y + .21, .07], r: [1.09, 0, 0], g: 1 }, 4);
      });
    }
  },
  charcoal(g: Geo) {
    for (const k of [-1, 0, 1]) g.at({ p: [.105 * k, 0, .036 * k], r: [.14 * k, k * .18, -.07 * k] }, () => {
      g.box(.19, .18, .47, '#191825', { c2: '#51414a' }, .034);
      for (let j = 0; j < 3; j++) {
        const p: V3 = [j * .04 - .05, .181, Math.sin(j * 5) * .06];
        g.box(.011, .008, .21, j === 2 ? '#ff4e19' : '#171522', { p, r: [0, .19 * k, 0], g: j === 2 ? .65 : 0 });
      }
      g.box(.011, .11, .008, '#ff6626', { p: [.038, .095, -.237], r: [0, 0, .3], g: .57 });
    });
  },
  sheaf(g: Geo) {
    // 同一副麦穗按实例染色，腰绳与麦芒保留明暗差。
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4, r = .128 * Math.sqrt(i / 11);
      g.at({ p: [Math.sin(a) * r, 0, Math.cos(a) * r], r: [.21 * r * 8, a, 0] }, () => {
        g.cyl(.024, .021, .53, '#bd944c', { p: [0, -.36, 0], c2: '#fff0b8' }, 5);
        g.ball(.053, '#e6d4ae', { p: [0, .2 + .045 * Math.sin(i), 0], s: [1, 2.6, 1], c2: '#fffdf1', g: .57 }, 6);
        g.cyl(.012, .002, .21, '#fff6b2', { p: [0, .28, 0], g: .65 }, 4);
      });
    }
    for (const y of [-.09, -.04]) g.tor(.145, .031, gold, { r: [Math.PI / 2, 0, 0], p: [0, y, 0], g: .33 }, 12, 5);
  },
  leaf(g: Geo) {
    g.leaf(.55, .13, '#2ea530', { c2: '#d8ff70', g: .55 }, .1);
    g.tube([[0, 0, .009], [0, .28, .026], [0, .54, .055]], .013, .003, '#eeffac', { g: 1.2 });
  },
  drop(g: Geo) {
    g.lathe([[0, -.103], [.06, -.074], [.078, -.025], [.064, .028], [0, .16]], '#1280ef', { c2: '#95feff', g: .55, m: .8 }, 9);
    g.ball(.027, '#ffffff', { p: [-.032, .003, .059], g: 1 }, 7);
  },
};
type Shape = keyof typeof shapes;
const obj = new T.Object3D(), color = new T.Color();
function solid(k: Shape) {
  const g = new Geo(); shapes[k](g);
  const b = g.done(0); return new T.InstancedMesh(b.o!, b.ds ? MAT.d : MAT.o, 384);
}

/** 每种只养一副会眨眼、摆尾的骨架。骨矩阵用 uniform，所有落脚点共画一次。 */
function spirit(sp: string) {
  const beast = createBeast(sp, { lod: 1 }) as BeastModel & { T: Template };
  const sk = (beast.root.children[0] as T.SkinnedMesh).skeleton, t = beast.T;
  const cv = document.createElement('canvas'); cv.width = cv.height = 80;
  cv.getContext('2d')!.drawImage(t.tex.image, 0, 0, 80, 80);
  const map = new T.CanvasTexture(cv); map.flipY = map.generateMipmaps = false; map.minFilter = T.LinearFilter;
  const mat = new T.ShaderMaterial({
    transparent: true, side: T.FrontSide, vertexColors: true,
    uniforms: { bones: { value: sk.boneMatrices }, ink: { value: map }, glow: { value: new T.Color(hue[sp]) } },
    vertexShader: `attribute vec4 skinWeight, skinIndex, fx; uniform mat4 bones[${sk.bones.length}];
    varying vec2 at; varying vec3 base; varying float rim, emit;
    void main(){
      mat4 bone=mat4(0.); for(int i=0;i<4;i++) bone+=bones[int(skinIndex[i])] * skinWeight[i];
      mat4 m=modelViewMatrix*instanceMatrix*bone;
      vec4 p=m*vec4(position,1.); vec3 n=normalize(mat3(m)*normal);
      rim=pow(1.-abs(dot(n,normalize(p.xyz))),2.2); emit=fx.x;
      at=uv; base=color*(.75+.3*n.y+.2*n.z);
      gl_Position=projectionMatrix*p;
    }`,
    fragmentShader: `varying vec2 at; varying vec3 base; varying float rim, emit; uniform sampler2D ink; uniform vec3 glow;
    void main(){
      vec4 mark=texture2D(ink,at);
      vec3 c=mix(base,pow(mark.rgb,vec3(2.2)),mark.a);
      c=c*(1.06+emit)+(.04+.27*dot(c,vec3(.33)))*glow;
      gl_FragColor=vec4(mix(c,glow+.55,smoothstep(.24,.76,rim)),.84+.16*rim);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  mat.forceSinglePass = true;
  const mesh = new T.InstancedMesh(t.geo, mat, 192);
  mesh.renderOrder = 8;
  const size = t.box.getSize(new T.Vector3()), scale = 1 / Math.max(size.x, size.y * 1.22, size.z * .77);
  return { mesh, scale, update(dt: number, time: number) {
    beast.update(dt, { anim: 'idle', sitting: sp !== 'dewmoth' && sp !== 'voltel', t: time, speed: 0 }); beast.root.updateMatrixWorld(true); sk.update();
  }, dispose() { beast.dispose(); mat.dispose(); map.dispose(); } };
}

export class Shapes {
  private batches = new Map<string, T.InstancedMesh>();
  private pets = new Map<string, ReturnType<typeof spirit>>();
  private until = 0;
  constructor(private root: T.Group) {}
  begin() { for (const m of this.batches.values()) m.count = 0; this.until = performance.now() + 3; }
  private add(key: string, m: T.InstancedMesh) {
    m.name = 'attach-' + key; m.frustumCulled = false; m.count = 0; m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.batches.set(key, m); this.root.add(m); return m;
  }
  put(k: Shape, p: Point, s: number | V3 = 1, yaw = 0, roll = 0, tint = 0xffffff) {
    const m = this.batches.get(k) ?? this.add(k, solid(k)); if (m.count >= m.instanceMatrix.count) return;
    obj.position.copy(p); obj.rotation.set(0, yaw, roll, 'YXZ'); if (typeof s === 'number') obj.scale.setScalar(s); else obj.scale.set(...s);
    obj.updateMatrix(); m.setColorAt(m.count, color.setHex(tint)); m.setMatrixAt(m.count++, obj.matrix);
  }
  guest(sp: string, p: Point, size: number, yaw: number, breathe: number) {
    let a = this.pets.get(sp);
    if (!a) {
      if (!beastReady(sp, 1, false, this.until)) return;
      this.pets.set(sp, a = spirit(sp)); this.add(sp, a.mesh);
    }
    const k = a.scale * size, m = a.mesh; if (m.count >= m.instanceMatrix.count) return;
    obj.position.copy(p); obj.rotation.set(.06, yaw, breathe * .055, 'YXZ'); obj.scale.set(k, k * (.93 + .05 * breathe), k);
    obj.updateMatrix(); m.setMatrixAt(m.count++, obj.matrix); return true;
  }
  end(dt: number, time: number) {
    for (const [k, m] of this.batches) {
      if (!(m.visible = m.count > 0)) continue;
      m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
      this.pets.get(k)?.update(dt, time);
    }
  }
  dispose() {
    for (const [k, m] of this.batches) { m.dispose(); if (this.pets.has(k)) this.pets.get(k)!.dispose(); else m.geometry.dispose(); }
    this.batches.clear(); this.pets.clear();
  }
}
