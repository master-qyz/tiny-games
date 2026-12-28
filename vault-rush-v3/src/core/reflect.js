// 地面镜面反射（高 / 极致画质）：把场景从地板下方再画一遍，按粗糙度模糊后混进地面材质。
// 倒影只画"真的照得到"的东西：far 米以外、比 small 还小、整个在地面以下的都不画，亮度封顶在 cap，免得灯泡在地上拖出刺眼的白斑。
// 用法：const rf = new Reflection(engine, { y: 0 }); rf.apply(地面材质, {...}); rf.hide.push(地面网格, 粒子…); scene.userData.reflect = rf; 退场时 rf.dispose()
import * as THREE from 'three';

const _n = new THREE.Vector3(0, 1, 0), _p = new THREE.Plane(), _q = new THREE.Vector4(), _c = new THREE.Vector4(), _t = new THREE.Vector3(), _u = new THREE.Vector3(), _clear = new THREE.Color();
const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

export class Reflection {
  /** y 地面高度；layer 只画这一层（缺省全部）；far 最远画到多少米；small 半径 / 距离小于它的物件不画；cap 倒影亮度上限 */
  constructor(engine, { y = 0, far = 80, layer = null, small = 0.008, cap = 3 } = {}) {
    this.engine = engine; this.y = y; this.far = far; this.small = small; this.hide = []; this.planes = new THREE.Frustum(); this._off = []; this._mask = []; this._eye = new THREE.Vector3(); this._cull = (o) => this._test(o); this.cam = new THREE.PerspectiveCamera(); this.cam.userData.cullKey = 'reflect'; if (layer !== null) this.cam.layers.set(layer);
    this.u = { tRef: { value: null }, uRefM: { value: new THREE.Matrix4() }, uRefOn: { value: 0 }, uRefMax: { value: cap } }; this.rt = null; this.wasOn = false;
  }
  /**
   * 给地面材质加上反射。strength 正视时的强度，edge 掠射时的强度，blur 模糊级数，gloss：反射随粗糙度衰减的上限（粗糙度 ≥ gloss 的地方不反射）
   * 材质有 roughnessMap / normalMap 时自动跟着走：砖缝发乌、水洼发亮、波纹扭曲都靠它们。
   */
  apply(mat, { strength = 0.16, edge = 0.6, blur = 2.2, gloss = 0.75, warp = 0.05, tint = '#ffffff' } = {}) {
    const u = this.u, own = { uRefK: { value: new THREE.Vector4(strength, edge, blur, gloss) }, uRefW: { value: warp }, uRefC: { value: new THREE.Color(tint) } }, prev = mat.onBeforeCompile, pk = mat.customProgramCacheKey();
    mat.userData.reflect = own;
    mat.onBeforeCompile = function (sh, r) {
      prev?.call(this, sh, r); Object.assign(sh.uniforms, u, own);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec4 vRef; varying vec3 vRefP; uniform mat4 uRefM;').replace('#include <project_vertex>', `#include <project_vertex>\n { vec4 rp = vec4(transformed, 1.);\n #ifdef USE_INSTANCING\n rp = instanceMatrix * rp;\n #endif\n rp = modelMatrix * rp; vRefP = rp.xyz; vRef = uRefM * rp; }`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vRef; varying vec3 vRefP; uniform sampler2D tRef; uniform float uRefOn, uRefW, uRefMax; vec3 refAt(vec2 uv, float lod){ return clamp(textureLod(tRef, uv, lod).rgb, 0., uRefMax); } uniform vec4 uRefK; uniform vec3 uRefC;')
        .replace('#include <opaque_fragment>', `
        if (uRefOn > 0. && vRef.w > 0.) {
          vec3 rn = inverseTransformDirection(normal, viewMatrix), rv = normalize(cameraPosition - vRefP);
          float g = 1. - smoothstep(uRefK.w * .35, uRefK.w, roughnessFactor), f = pow(1. - clamp(dot(rv, vec3(0., 1., 0.)), 0., 1.), 4.);
          vec2 ruv = vRef.xy / vRef.w + rn.xz * uRefW; float lod = uRefK.z * (.4 + roughnessFactor * 1.6);
          vec2 e = exp2(lod) / vec2(textureSize(tRef, 0)) * .75;
          vec3 rc = (refAt(ruv + e * vec2(.7, .3), lod) + refAt(ruv + e * vec2(-.3, .7), lod) + refAt(ruv + e * vec2(-.7, -.3), lod) + refAt(ruv + e * vec2(.3, -.7), lod)) * .25;
          outgoingLight = mix(outgoingLight, rc * uRefC, clamp(mix(uRefK.x, uRefK.y, f) * g * uRefOn, 0., .92));
        }
        #include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => pk + '|reflect'; mat.needsUpdate = true; return mat;
  }
  /**
   * 斜裁剪之后的投影矩阵没有像样的远平面，three 拿它剔除等于不剔除。这里用没倾斜的投影配上真正的远平面，近平面换成地面，自己先筛一遍：
   * 不该画的临时清空图层（不动 visible，子物体不受牵连），画完还原
   */
  _test(o) {
    if (!(o.isMesh || o.isLine || o.isPoints) || !o.frustumCulled || !o.layers.test(this.cam.layers)) return;
    let ok = this.planes.intersectsObject(o);
    if (ok && !o.isInstancedMesh && !o.isSkinnedMesh) { const g = o.geometry.boundingSphere, m = o.matrixWorld; _s.copy(g).applyMatrix4(m); ok = _s.radius > this.small * _s.center.distanceTo(this._eye); }
    if (!ok) { this._off.push(o); this._mask.push(o.layers.mask); o.layers.mask = 0; }
  }
  /** 引擎在主画面之前调用 */
  render(scene, camera) {
    const E = this.engine, k = E.cfg.reflect, r = E.renderer; this.u.uRefOn.value = k ? 1 : 0;
    if (!k) { if (this.rt) { this.rt.dispose(); this.rt = null; } this.u.tRef.value = null; return; }
    camera.updateMatrixWorld(); const cp = _t.setFromMatrixPosition(camera.matrixWorld); if (cp.y <= this.y + 0.05) { this.u.uRefOn.value = 0; return; }
    const w = Math.max(64, Math.round(E.pw * k)), h = Math.max(64, Math.round(E.ph * k));
    if (!this.rt) { this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true }); this.u.tRef.value = this.rt.texture; } else this.rt.setSize(w, h);
    const c = this.cam; c.projectionMatrix.copy(camera.projectionMatrix); c.near = camera.near; c.far = Math.min(camera.far, this.far);
    // 关于 y 平面镜像：位置与朝向都翻下去
    c.position.set(cp.x, 2 * this.y - cp.y, cp.z); camera.getWorldDirection(_u); c.up.set(0, 1, 0).applyQuaternion(camera.getWorldQuaternion(Q)); c.up.y *= -1; c.lookAt(c.position.x + _u.x, c.position.y - _u.y, c.position.z + _u.z);
    c.updateMatrixWorld(); c.matrixWorldInverse.copy(c.matrixWorld).invert();
    this.u.uRefM.value.copy(BIAS).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    // 斜近裁剪面：地面以下的东西不进镜子
    _p.setFromNormalAndCoplanarPoint(_n, _u.set(0, this.y + 0.01, 0)).applyMatrix4(c.matrixWorldInverse); _c.set(_p.normal.x, _p.normal.y, _p.normal.z, _p.constant);
    const m = c.projectionMatrix.elements; _q.set((Math.sign(_c.x) + m[8]) / m[0], (Math.sign(_c.y) + m[9]) / m[5], -1, (1 + m[10]) / m[14]); _c.multiplyScalar(2 / _c.dot(_q)); m[2] = _c.x; m[6] = _c.y; m[10] = _c.z + 1; m[14] = _c.w;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    const seen = this.hide.map((o) => o.visible); this.hide.forEach((o) => { o.visible = false; });
    const F = this.planes.setFromProjectionMatrix(M.multiplyMatrices(camera.projectionMatrix, c.matrixWorldInverse)), own = scene.matrixWorldAutoUpdate; F.planes[4].constant += c.far - camera.far; F.planes[5].setComponents(0, 1, 0, -this.y); this._eye.copy(c.position);
    if (own) scene.updateMatrixWorld(); scene.matrixWorldAutoUpdate = false; scene.traverseVisible(this._cull);
    const sm = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.getClearColor(_clear); r.setRenderTarget(this.rt); r.clear(); r.render(scene, c); r.setRenderTarget(null); r.shadowMap.autoUpdate = sm; scene.matrixWorldAutoUpdate = own;
    for (let i = 0; i < this._off.length; i++) this._off[i].layers.mask = this._mask[i]; this._off.length = this._mask.length = 0;
    this.hide.forEach((o, i) => { o.visible = seen[i]; });
  }
  dispose() { this.rt?.dispose(); this.rt = null; this.u.tRef.value = null; this.u.uRefOn.value = 0; }
}
const Q = new THREE.Quaternion(), M = new THREE.Matrix4(), _s = new THREE.Sphere();
