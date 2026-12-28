// 阴影贴图：three 默认给每盏灯一张没人看的 RGBA8 颜色图 + 32 位深度，2048 见方要 32MB。
// 换成单通道颜色 + 16 位深度，一共 12MB，画面没有差别。
import * as THREE from 'three';

/** 给灯备好轻量阴影贴图。已经有同尺寸的就什么也不做；换画质、换场景后可以放心重复调用 */
export function leanShadow(light, renderer, n = light.shadow.mapSize.x) {
  const s = light.shadow; if (s.map && s.map.width === n && s.map.depthTexture) return;
  dropShadow(light); s.mapSize.setScalar(n);
  const d = new THREE.DepthTexture(n, n, THREE.UnsignedShortType), m = (s.map = new THREE.WebGLRenderTarget(n, n, { format: THREE.RedFormat, generateMipmaps: false }));
  d.format = THREE.DepthFormat; d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; m.depthTexture = d;
  const old = renderer.getRenderTarget(); renderer.setRenderTarget(m); renderer.clear(); renderer.setRenderTarget(old); // 清成最远：倒影和后视镜可能比第一次画阴影更早用到它
}
/** 释放灯的阴影贴图（three 自己不管深度贴图） */
export function dropShadow(light) { const m = light?.shadow?.map; if (!m) return; m.depthTexture?.dispose(); m.dispose(); light.shadow.map = null; }

/** 能放的画布贴图：自己的都放；大家共用的留着，免得别处马上又要传一遍，只有两千见方以上的整张图集例外（一张 21MB，留着不值） */
const loose = (t) => t?.isCanvasTexture && (!t.userData.shared || t.image?.width * t.image?.height >= 4e6);
/** 场景暂时不看了：放掉阴影贴图和画布贴图占的显存，下次用到会自动重建、重传。画布原图还在内存里 */
export function releaseScene(scene) {
  const seen = new Set();
  scene.traverse((o) => {
    if (o.isLight && o.shadow) dropShadow(o);
    if (o.material) for (const m of [].concat(o.material)) { if (seen.has(m)) continue; seen.add(m); for (const k in m) if (loose(m[k])) m[k].dispose(); if (m.uniforms) for (const k in m.uniforms) { const t = m.uniforms[k]?.value; if (loose(t)) t.dispose(); } }
  });
}
