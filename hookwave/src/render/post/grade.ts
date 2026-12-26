// 调色数据与换算。天空每帧（或换时段时）调 final.setGrade(grade, 混合比例)，这里只管把「色温、色调」之类好懂的参数换成着色器要的向量。
import * as THREE from 'three';
import type { RGB, SkyLook } from '../../core/types';

/** 一海一时段一份；不填的项取中性值。先调光与材质，最后才动它，每项都小步走 */
export interface Grade extends NonNullable<SkyLook['grade']> {
  /** 增益（乘，曝光后、色调映射前），会按亮度归一，只改颜色不改明暗 */ gain?: RGB;
  /** 伽马（色调映射后）：>1 提亮中间调，逐通道，1 为不动 */ gamma?: RGB;
  /** 分离色调：阴影与高光各乘一个颜色（按亮度归一），k 为强度 0..1，bal 为分界亮度 0..1（默认 0.42） */ split?: { shadow: RGB; high: RGB; k: number; bal?: number };
  /** 泛光总强度；不填按 ART：昼 0.05、夜 0.12。neon 填 0.16 */ bloom?: number;
}
export interface GradeU { uGain: { value: THREE.Vector3 }; uLift: { value: THREE.Vector3 }; uGamma: { value: THREE.Vector3 }; uSh: { value: THREE.Vector3 }; uHi: { value: THREE.Vector4 }; uSC: { value: THREE.Vector2 } }
export const gradeUniforms = (): GradeU => ({ uGain: { value: new THREE.Vector3(1, 1, 1) }, uLift: { value: new THREE.Vector3() }, uGamma: { value: new THREE.Vector3(1, 1, 1) }, uSh: { value: new THREE.Vector3(1, 1, 1) }, uHi: { value: new THREE.Vector4(1, 1, 1, 0.42) }, uSC: { value: new THREE.Vector2(1, 1) } });

const lumN = (v: THREE.Vector3) => v.multiplyScalar(1 / Math.max(1e-4, v.x * 0.2126 + v.y * 0.7152 + v.z * 0.0722)), t = { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), d: new THREE.Vector3(), e: new THREE.Vector3(), f: new THREE.Vector4(), g: new THREE.Vector2() };
/** 向目标混合 k（1 为立即到位）。返回这份调色要的泛光强度，null 表示按昼夜默认 */
export function applyGrade(u: GradeU, gr: Grade | undefined, k: number): number | null {
  const w = gr?.temp ?? 0, m = gr?.tint ?? 0, G = gr?.gain; // temp>0 偏暖，tint>0 偏品红
  lumN(t.a.set((1 + w * 1.1 + m * 0.4) * (G ? G[0] : 1), (1 - m * 0.8) * (G ? G[1] : 1), (1 - w * 1.4 + m * 0.4) * (G ? G[2] : 1))); u.uGain.value.lerp(t.a, k);
  const L = gr?.lift, Y = gr?.gamma, S = gr?.split; u.uLift.value.lerp(L ? t.b.set(L[0], L[1], L[2]) : t.b.set(0, 0, 0), k); u.uGamma.value.lerp(Y ? t.c.set(1 / Y[0], 1 / Y[1], 1 / Y[2]) : t.c.set(1, 1, 1), k);
  const q = S ? S.k : 0, sh = t.d.set(1, 1, 1), hi = t.e.set(1, 1, 1); if (S) { sh.lerp(t.b.set(S.shadow[0], S.shadow[1], S.shadow[2]), q); lumN(sh); hi.lerp(t.b.set(S.high[0], S.high[1], S.high[2]), q); lumN(hi); }
  u.uSh.value.lerp(sh, k); u.uHi.value.lerp(t.f.set(hi.x, hi.y, hi.z, S?.bal ?? 0.42), k); u.uSC.value.lerp(t.g.set(gr?.sat ?? 1, gr?.contrast ?? 1), k); return gr?.bloom ?? null;
}
