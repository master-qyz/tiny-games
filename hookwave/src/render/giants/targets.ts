// Titan 部位的靶环：打得动的那一块身上套一圈转着的霓虹虚线，打掉时环散开。界面的方括号贴在屏幕上，这一圈长在身上，远近大小都对得上。
import * as THREE from 'three';
import { seaY } from '../../core/math';
import type { FightState } from '../../sim/fight/api';
import type { FrameInfo } from '../engine';
import type { ViewDeps } from '../api';
import { COMMON, fxMesh, quads, uni } from './kit-b';

const N = 6;
export class Targets {
  private a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); private b = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3); private g = quads(N); private m: THREE.ShaderMaterial; private o: THREE.Mesh;
  private show = new Float32Array(N); private pop = new Float32Array(N).fill(9); private was = new Uint8Array(N);
  constructor(private d: ViewDeps, hush: boolean) {
    this.a.setUsage(THREE.DynamicDrawUsage); this.b.setUsage(THREE.DynamicDrawUsage); this.g.setAttribute('iA', this.a); this.g.setAttribute('iB', this.b);
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: uni({ uC: { value: hush ? new THREE.Vector3(1, 0.05, 0.09) : new THREE.Vector3(0.93, 1, 0.05) } }),
      vertexShader: 'attribute vec4 iA; attribute vec3 iB; varying vec2 vUv; varying vec3 vB; void main() { vUv = (uv * 2.0 - 1.0) * 1.7; vB = iB; vec4 v = viewMatrix * vec4(iA.xyz, 1.0); v.xy += (uv * 2.0 - 1.0) * 1.7 * clamp(iA.w, -v.z * 0.022, -v.z * 0.075); gl_Position = projectionMatrix * v * step(0.004, iB.x); }',
      // iB：x 显隐，y 剩多少血，z 打掉后散开到哪儿（0~1）
      fragmentShader: `${COMMON} uniform vec4 uBeat; uniform vec3 uC; varying vec2 vUv; varying vec3 vB;
      float ln(float d, float w) { float f = fwidth(d); return 1.0 - smoothstep(w, w + f * 1.4, abs(d)); }
      void main() { float r = length(vUv), an = atan(vUv.y, vUv.x), R = 1.0 + 0.6 * vB.z; float da = abs(fract(an * 1.2732 + uTime * 0.35) - 0.5), dash = smoothstep(0.34, 0.3, da), hp = step(fract(0.25 - an * 0.159155), vB.y);
        float k = ln(r - R, 0.022) * mix(dash, 1.0, vB.z) + ln(r - R * 0.86, 0.01) * hp * (1.0 - vB.z) + 0.07 * exp(-pow((r - R) * 8.0, 2.0)); k *= vB.x * (1.0 - vB.z); if (k < 0.004) discard;
        float a = min(1.0, k); gl_FragColor = vec4(uC * k * mix(2.4, 1.5, uNight) * (0.86 + 0.14 * sin(uTime * 2.4) + 0.14 * uBeat.x), a * 0.85); }` });
    this.o = fxMesh(this.g, this.m, 8); this.o.name = 'targets'; this.o.visible = false; d.engine.scene.add(this.o);
  }
  update(f: FrameInfo, s: FightState) {
    const P = s.giant?.parts; let i = 0, any = false; if (P) for (const k in P) {
      if (i >= N) break; const p = P[k]!, on = p.on && p.hp > 0; if (this.was[i] && !on && p.hp <= 0) this.pop[i] = 0; this.was[i] = on ? 1 : 0; this.pop[i] = Math.min(9, this.pop[i]! + f.dt / 0.55); const bye = this.pop[i]! < 1;
      this.show[i] = bye ? 1 : this.show[i]! + ((on ? 1 : 0) - this.show[i]!) * Math.min(1, f.dt * 6); if (this.show[i]! > 0.004) any = true;
      this.a.setXYZW(i, p.x, seaY(p.y, this.d.ocean.heightAt(p.x, p.z)), p.z, Math.max(1.2, p.r)); this.b.setXYZ(i, this.show[i]! > 0.004 ? this.show[i]! : 0, p.hp / Math.max(1, p.max), bye ? this.pop[i]! : 0); i++;
    }
    for (; i < N; i++) this.b.setX(i, 0); this.a.needsUpdate = this.b.needsUpdate = true; this.o.visible = any;
  }
  dispose() { this.o.removeFromParent(); this.g.dispose(); this.m.dispose(); }
}
