import * as THREE from 'three';
import { soulFx } from './ghost';

export interface RuneMap { full: string; half: string; paint?: () => THREE.Texture }
const maps = new Map<string, THREE.Texture>();
/** 图集跟几何一样共用；首帧、加载失败时留着原来的轮廓。低档预热会暂开高档，实际绘制时才选尺寸 */
const blank = new THREE.DataTexture(new Uint8Array([0, 128, 0, 191]), 1, 1);
blank.needsUpdate = true;
export function runeUniform(map: RuneMap) {
  return { get value() {
    if (typeof Image === 'undefined') return blank;
    if (map.paint) return map.paint();
    const url = soulFx.rich ? map.full : map.half;
    if (!maps.has(url)) {
      maps.set(url, blank);
      new THREE.TextureLoader().load(url, t => { t.flipY = false; t.colorSpace = THREE.NoColorSpace; maps.set(url, t); });
    }
    return maps.get(url)!;
  } };
}
