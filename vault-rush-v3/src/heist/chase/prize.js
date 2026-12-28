// 镇店货怎么摆给人看：展台上、抱在怀里、挨一下、掉在地上、飞进车厢，大小和朝向都归这里。
// 模型本身只有几十厘米高，跟着人转身的话，往外跑时只露个背，看不出是什么。追逐里它是主角：放大，正面永远朝着镜头。六家的个头不一样，按包围盒放到差不多大。
// 只改网格的大小和角度，不碰规则。carry.js、items.js、level.js 每帧会重摆它，所以要在它们都跑完之后才叫 update()（见 stage.js 的 lateTick）。
import * as THREE from 'three';
import { clamp, damp } from '../../core/util.js';
import { sheet } from './stageArt.js';

/** 放大几倍：展台上、抱着、躺在地上。按 REF 米大的一件（储蓄银行的怀表）算，别家的再乘上“差多少” */
const REF = 0.65;
const BIG = { stand: 1.5, hold: 1.65, loose: 1.35 };
const POP = 0.42; // 挨一下以后鼓起来再缩回去，一共几秒
const WHITE = 'uniform float k; void main(){ vec2 p = (v - .5) * 2.; float r = length(p), a = atan(p.y, p.x); float ray = pow(abs(cos(a * 4.)), 18.) * dn(.2, .95, r) * .7; float A = min(1., (dn(.22, .5, r) + ray + dn(.1, .9, r) * .35) * k); gl_FragColor = vec4(vec3(1.5, 1.42, 1.2) * A, A); }';

export class Prize {
  constructor(S) {
    this.S = S; this.mesh = S.level.trophy?.mesh || null; this.k = BIG.stand; this.pop = 9; this.t = S.t; this.uk = { value: 0 }; this.fit = 1;
    const m = (this.root = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 2.7), sheet(WHITE, { k: this.uk }))); m.material.depthTest = false; m.rotation.x = -0.9; m.renderOrder = 8; m.name = 'prize-flash'; m.visible = false; this.late = [m];
    if (this.mesh) { const b = new THREE.Box3().setFromObject(this.mesh).getSize(new THREE.Vector3()); this.fit = clamp(REF / Math.max(b.x, b.y, b.z * 0.8, 0.2), 0.62, 1.15); this.k *= this.fit; }
  }
  /** 替人挨了一下：变白、鼓起来、缩回去 */
  hit() { this.pop = 0; }
  _fly(m) { for (const f of this.S.items.fly) if (f.h.mesh === m) return true; return false; }
  _loose(m) { for (const l of this.S.items.loose) if (l.h.mesh === m) return l; return null; }
  update() {
    const S = this.S, m = this.mesh, P = S.player, dt = Math.max(0, S.t - this.t); this.t = S.t; if (!m) return; // 用场上的时间：慢动作、顿帧里它也跟着慢
    const T = S.level.trophy, h = P.held, F = this.fit; let k = 1;
    if (this.pop < POP) { this.pop += dt; const u = Math.min(1, this.pop / POP); k = 1 + 0.5 * Math.exp(-u * 4) * Math.cos(u * 8); this.uk.value = (1 - u) ** 1.6; } else this.uk.value = 0;
    if (h?.mesh === m) {
      const l = 1 - h.lift * h.lift, sx = Math.sin(P.yaw), cz = Math.cos(P.yaw), run = Math.min(1, P.speed / 2.5); this.k = damp(this.k, BIG.hold * F, 9, dt);
      m.scale.setScalar(this.k * k); m.rotation.set(-0.36 * l, Math.sin(S.t * 5.5) * 0.15 * run * l, Math.sin(S.t * 11) * 0.035 * run, 'YXZ'); // 往后仰一点，正对着斜上方的镜头
      m.position.x += sx * 0.17 * l; m.position.y += (0.05 - 0.2 * clamp(-cz * 1.5, 0, 1)) * l; m.position.z += (cz > 0 ? 0.36 : 0) * cz * l; // 大了一圈，往外让开身体；面朝镜头时它往后仰，会碰到脸，多让一些；背对镜头时 hug 抬得太高，像飘着，放低一点
    } else if (!T.taken) { this.k = BIG.stand * F; m.scale.setScalar(this.k); m.rotation.set(-0.2, Math.sin(S.t * 0.9) * 0.3, 0, 'YXZ'); }
    else if (this._fly(m)) { this.k = damp(this.k, 1, 6, dt); m.scale.multiplyScalar(this.k); } // 飞进车厢时 items.js 每帧重设大小，在它上面乘
    else { const L = this._loose(m); if (L) { this.k = damp(this.k, BIG.loose * F, 7, dt); m.scale.setScalar(this.k * k); if (L.rest) { m.rotation.x = damp(m.rotation.x, -0.2, 6, dt); m.rotation.y = damp(m.rotation.y, 0, 6, dt); } } }
    const f = this.root; if (!(f.visible = this.uk.value > 0)) return; f.position.copy(m.position); f.position.y += 0.55 * this.k * 0.7 + 0.45; f.position.z += 0.35; f.scale.setScalar(clamp(0.7 + (1 - this.uk.value) * 0.6, 0.7, 1.3));
  }
}
