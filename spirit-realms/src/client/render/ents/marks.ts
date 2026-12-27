/** 地面标示：当前目标与交互焦点光圈、脚下柔影（实例化） */
import * as THREE from 'three';
import type { Terrain } from '../../../shared/terrain';
import { LUX } from '../world/shading';

const VS = 'varying vec2 u; uniform vec2 size; void main(){ u = position.xz * ( size + .5 ) * 2.; gl_Position = projectionMatrix * modelViewMatrix * vec4( position.x * ( size.x + .5 ) * 2., 0., position.z * ( size.y + .5 ) * 2., 1. ); }';
/** size=半宽；round=圆角半径（等于半宽即为圆）；seg=断续段数；spin=旋转速度 */
const FS = `varying vec2 u; uniform vec2 size; uniform float round_, seg, time, alpha, lock; uniform vec3 color;
float box( vec2 p, vec2 b, float r ){ vec2 q = abs( p ) - b + r; return length( max( q, 0. ) ) + min( max( q.x, q.y ), 0. ) - r; }
void main(){ float d = box( u, size, round_ ), w = .045 + .012 * max( size.x, size.y ); float line = smoothstep( w, w * .35, abs( d ) );
  float an = atan( u.y, u.x ), gap = seg > .5 ? smoothstep( .18, .3, abs( fract( an / 6.2832 * seg + time * .12 ) - .5 ) ) : 1.;
  float glow = smoothstep( .42, 0., abs( d ) ) * .28; float tri = 0.;
  if( lock > .5 ){ float t = abs( fract( an / 6.2832 * 4. - time * .1 ) - .5 ) * size.x * 1.5; tri = smoothstep( .03, 0., t - max( 0., ( d + .02 ) ) * .55 ) * step( 0.06, d ) * step( d, .4 ); }
  float a = ( max( line * gap, tri ) + glow ) * alpha; if( a < .01 ) discard; gl_FragColor = vec4( color, a );
  #include <colorspace_fragment>
}`;
const UP = new THREE.Vector3(0, 1, 0), N = new THREE.Vector3(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion();
/** 地形法线（建筑/平台上视为水平） */
export function normalAt(t: Terrain, x: number, y: number, z: number, out: THREE.Vector3, r = 0.5) { if (Math.abs(t.height(x, z) - y) > 0.45) return out.copy(UP); return out.set((t.height(x - r, z) - t.height(x + r, z)) / (2 * r), 1, (t.height(x, z - r) - t.height(x, z + r)) / (2 * r)).normalize(); }
export class Ring {
  m: THREE.Mesh; private u; private a = 0; private want = 0; private s = 1;
  constructor(scene: THREE.Object3D) {
    const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); this.u = { size: { value: new THREE.Vector2(1, 1) }, round_: { value: 1 }, seg: { value: 0 }, time: { value: 0 }, alpha: { value: 0 }, lock: { value: 0 }, color: { value: new THREE.Color('#fff') } };
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 })); this.m.visible = false; this.m.frustumCulled = false; this.m.renderOrder = 4; scene.add(this.m);
  }
  /** 出现时由大收拢 */
  show(t: Terrain, x: number, y: number, z: number, hx: number, hz: number, round: number, rot: number, color: string, seg: number, lock: boolean, fresh: boolean) { if (fresh) this.s = 1.45; this.want = 1; this.m.position.set(x, y + 0.07, z); normalAt(t, x, y, z, N, Math.max(0.4, hx * 0.8)); this.m.quaternion.copy(Q.setFromUnitVectors(UP, N)).multiply(Q2.setFromAxisAngle(UP, rot)); this.u.size.value.set(hx, hz).multiplyScalar(this.s); this.u.round_.value = round * this.s; this.u.color.value.set(color); this.u.seg.value = seg; this.u.lock.value = lock ? 1 : 0; }
  hide() { this.want = 0; }
  update(dt: number, t: number) { this.s += (1 - this.s) * Math.min(1, dt * 14); this.a += (this.want - this.a) * Math.min(1, dt * 14); this.u.alpha.value = this.a * 0.95; this.u.time.value = t; this.m.visible = this.a > 0.02; }
  dispose() { this.m.removeFromParent(); this.m.geometry.dispose(); (this.m.material as THREE.Material).dispose(); }
}
/** 脚下柔影：所有画质都保留，便于判断高低与落点 */
export class Blobs {
  m: THREE.InstancedMesh; private n = 0; private M = new THREE.Matrix4(); private p = new THREE.Vector3(); private s = new THREE.Vector3(); private k: THREE.InstancedBufferAttribute;
  constructor(scene: THREE.Object3D, public max = 80) {
    const g = new THREE.PlaneGeometry(2, 2); g.rotateX(-Math.PI / 2); this.k = new THREE.InstancedBufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage); g.setAttribute('k', this.k);
    // 低档(k>.5)没有阴影贴图：脚下圆影之外，再沿背光方向拖一道身影；中高档只留接地的圆影
    this.m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ uniforms: { srSun: LUX.srSun, srShadeP: LUX.srShadeP }, vertexShader: `attribute float k; uniform vec4 srSun, srShadeP; varying vec3 u; varying vec2 a;
      void main(){ vec2 e = -srSun.xz / max( srSun.y, .3 ); float l = length( e ); e /= max( l, 1e-4 ); l = srShadeP.w > .05 ? clamp( l * 3.1, .2, 4.4 ) : 0.; a = vec2( k, .46 * srShadeP.w * smoothstep( .36, .5, k ) ); if( k < .36 ) l = 0.;
      u = vec3( position.x > 0. ? 1. + l : -1., position.z, l ); vec2 q = e * u.x + vec2( -e.y, e.x ) * u.y; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4( q.x, 0., q.y, 1. ); }`,
      fragmentShader: `varying vec3 u; varying vec2 a; void main(){ float s = smoothstep( 1., .15, length( u.xy ) ) * a.x; if( a.y > .01 ){ float t = clamp( u.x / u.z, 0., 1. ), d = length( vec2( u.x - t * u.z, u.y ) ) / mix( .62, .5, t ); s = max( s, smoothstep( 1., mix( .72, .3, t ), d ) * a.y * ( 1. - .35 * t ) ); } if( s < .01 ) discard; gl_FragColor = vec4( .03, .07, .1, s ); }`, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), max); this.m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.m.frustumCulled = false; this.m.renderOrder = 1; scene.add(this.m);
  }
  begin() { this.n = 0; }
  add(t: Terrain, x: number, g: number, z: number, y: number, r: number, k: number) { if (this.n >= this.max) return; const h = Math.max(0, y - g); if (h > 9) return; const f = 1 - h / 9; normalAt(t, x, g, z, N); this.m.setMatrixAt(this.n, this.M.compose(this.p.set(x, g + 0.045, z), Q.setFromUnitVectors(UP, N), this.s.setScalar(r * (1.1 + h * 0.07)))); this.k.setX(this.n++, k * f * f); }
  end() { this.m.count = this.n; this.m.visible = this.n > 0; if (this.n) { this.m.instanceMatrix.needsUpdate = true; this.k.needsUpdate = true; } }
  dispose() { this.m.removeFromParent(); this.m.geometry.dispose(); (this.m.material as THREE.Material).dispose(); this.m.dispose(); }
}
