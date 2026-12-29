// 级联阴影：贴身一级只收会动的主体（船、人、主鱼、码头上的人），外面 1~3 级收其余一切。
// 画深度借 three 的 WebGLShadowMap（骨骼、实例、合批、自定义深度材质都现成），取景、分级、更新节奏与采样是自己的；材质经 shared.ts 的 sunVis() 取用。
import * as THREE from 'three';
import { U, type Quality } from '../shared';

/** 投影者标记用的图层位；只有阴影相机看它们，画面相机不看 */
const BIT = [20, 21, 22, 23] as const;
/** 贴身级最多罩多大（半边长，米）：再大纹素就粗了，多出来的归外面那几级 */
const NEAR_MAX = 20, NEAR_MIN = 4;
interface Lvl { k: number; r: number; size: number; every: number; cam: THREE.OrthographicCamera; fr: THREE.Frustum; light: THREE.DirectionalLight; age: number; c: THREE.Vector3; d: THREE.Vector3; map: THREE.WebGLRenderTarget; tile: [number, number] }
export interface Csm {
  /** 每帧一次，在主画面之前；cam 为画面相机，focus 为玩法层给的关注点 */
  update(scene: THREE.Scene, cam: THREE.Camera, focus: { x: number; y: number; z: number; r: number }, frame: number): void;
  /** 贴身级里最大的那件（通常是玩家的船身），给 TAA 找历史用 */ readonly hero: THREE.Mesh | null;
  setQuality(q: Quality): void; /** 切镜头：各级立刻全部重画 */ cut(): void; dispose(): void;
}

export function createCsm(r: THREE.WebGLRenderer): Csm {
  const dir = new THREE.Vector3(0, 1, 0), ax = new THREE.Vector3(1, 0, 0), ay = new THREE.Vector3(0, 0, 1), v = new THREE.Vector3(), m4 = new THREE.Matrix4(), bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1), sph = new THREE.Sphere();
  let lean = false, lv: Lvl[] = [], maps: THREE.WebGLRenderTarget[] = [], force = true, since = 99, movers = 0, hero: THREE.Mesh | null = null, heroR = 0;
  // 三个角色：near 本帧归贴身级的投影者；cand 候选（会动的）；seen 记上次位置，判断谁会动
  const near: THREE.Object3D[] = [], cand: { o: THREE.Object3D; d: number; r: number }[] = [], seen = new WeakMap<THREE.Object3D, Float32Array>();
  const target = (w: number, h: number, cmp: boolean) => {
    const t = new THREE.WebGLRenderTarget(w, h, { format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false }), d = (t.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType));
    d.compareFunction = cmp ? THREE.LessEqualCompare : null; d.minFilter = d.magFilter = cmp ? THREE.LinearFilter : THREE.NearestFilter; t.scissorTest = true; maps.push(t); return t;
  };
  const mkLvl = (k: number, rad: number, every: number, size: number, map: THREE.WebGLRenderTarget, tx: number, ty: number): Lvl => {
    const cam = new THREE.OrthographicCamera(-rad, rad, rad, -rad, 0, 1), fr = new THREE.Frustum(), light = new THREE.DirectionalLight(), ext = new THREE.Vector2(map.width / size, map.height / size), vp = new THREE.Vector4(tx, ty, 1, 1), ms = new THREE.Vector2(size, size);
    cam.matrixAutoUpdate = false; cam.layers.set(BIT[k]!);
    // three 只读这些成员；用现成的数据对象顶替它的 LightShadow，取景就完全由这里说了算
    (light as unknown as { shadow: unknown }).shadow = { map, camera: cam, matrix: m4, mapSize: ms, autoUpdate: true, needsUpdate: true, getFrameExtents: () => ext, getViewportCount: () => 1, getViewport: () => vp, getFrustum: () => fr, getCamera: () => cam, updateMatrices() {}, dispose() {} };
    U.uShR.value[k]!.set((tx * size) / map.width, (ty * size) / map.height, size / map.width, size / map.height);
    return { k, r: rad, size, every, cam, fr, light, age: 999, c: new THREE.Vector3(1e9, 0, 0), d: new THREE.Vector3(), map, tile: [tx * size, ty * size] };
  };
  const free = () => { for (const t of maps) { t.depthTexture?.dispose(); t.dispose(); } maps = []; lv = []; U.uShN.value = U.uShE.value = null; U.uShK.value.set(0, 0, 0, 0); };
  const setQuality = (q: Quality) => {
    free(); force = true; if (!q.shadow) return; const S = q.shadow, n = q.shadowFar.length + (q.pcss ? 0 : 1), cols = Math.min(2, n), E = target(S * cols, S * Math.ceil(n / cols), true); let i = 0;
    const cell = (k: number, rad: number, every: number) => { lv.push(mkLvl(k, rad, every, S, E, i % cols, Math.floor(i / cols))); i++; };
    if (q.pcss) lv.push(mkLvl(0, NEAR_MAX, 1, S, target(S, S, false), 0, 0)); else cell(0, NEAR_MAX, 1);
    q.shadowFar.forEach(([rad, every], j) => cell(j + 1, rad, every));
    U.uShE.value = E.depthTexture; U.uShN.value = q.pcss ? lv[0]!.map.depthTexture : null; U.uShK.value.set(q.shadowFar.length, q.pcss ? 2 : 1, q.pcss ? 8 : q.lean ? 3 : 5, 0); lean = !!q.lean;
  };
  const radius = (o: THREE.Object3D) => { const g = (o as THREE.Mesh).geometry; if (!g) return 0; if (!g.boundingSphere) g.computeBoundingSphere(); sph.copy(g.boundingSphere!).applyMatrix4(o.matrixWorld); return sph.radius; };
  /** 谁投影、归哪几级。隔十几帧走一遍场景；同事也可以在物体或其父级上写 userData.cast = 'near' | 'far' | 'none' 直接指定 */
  const sort = (scene: THREE.Scene, eye: THREE.Vector3, fx: { x: number; y: number; z: number }, frame: number) => {
    cand.length = 0; movers = 0;
    const walk = (o: THREE.Object3D, tag: string | undefined) => {
      if (!o.visible) return; const t = (o.userData.cast as string | undefined) ?? tag, me = o as THREE.Mesh;
      if (me.isMesh && me.castShadow && o.layers.mask & 1) {
        const many = (o as THREE.InstancedMesh).isInstancedMesh || (o as THREE.BatchedMesh).isBatchedMesh, e = o.matrixWorld.elements; for (const b of BIT) o.layers.disable(b);
        if (t !== 'none') {
          let s = seen.get(o); const a = e[12]! + e[0]! * 3 + e[1]!, b = e[14]! + e[2]! * 3 + e[9]!, c = e[13]! + e[8]! * 3; if (!s) seen.set(o, (s = new Float32Array([a, b, c, -1e6]))); else if (Math.abs(s[0]! - a) + Math.abs(s[1]! - b) + Math.abs(s[2]! - c) > 2e-3) { s[0] = a; s[1] = b; s[2] = c; s[3] = frame; }
          const rad = many ? 1e6 : radius(o), live = frame - s[3]! < 240 || (o as THREE.SkinnedMesh).isSkinnedMesh; if (live) movers++;
          const d = Math.hypot(sph.center.x - fx.x, sph.center.y - fx.y, sph.center.z - fx.z); if (!many && t !== 'far' && (t === 'near' || live) && rad < NEAR_MAX * 1.6 && Math.hypot(sph.center.x - eye.x, sph.center.z - eye.z) < 110) cand.push({ o, d: t === 'near' ? d * 0.5 : d, r: rad }); else if (!lean || !live || t === 'far') tagFar(o, rad); // 精简版：外圈只留不动的，隔七八米才重画一次，省得每四帧一顿
        }
      }
      for (const c of o.children) walk(c, t);
    };
    walk(scene, undefined);
    cand.sort((a, b) => a.d - b.d); near.length = 0; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, best = 0, big: THREE.Mesh | null = null;
    for (const c of cand) { // 由近到远往里装，装不下的归外面几级
      radius(c.o); const x = sph.center.dot(ax), y = sph.center.dot(ay), a0 = Math.min(x0, x - c.r), a1 = Math.max(x1, x + c.r), b0 = Math.min(y0, y - c.r), b1 = Math.max(y1, y + c.r);
      if (near.length && Math.max(a1 - a0, b1 - b0) > NEAR_MAX * 2) { if (!lean) tagFar(c.o, c.r); continue; } x0 = a0; x1 = a1; y0 = b0; y1 = b1; near.push(c.o); c.o.layers.enable(BIT[0]); if (c.r > best) { best = c.r; big = c.o as THREE.Mesh; }
    }
    if (!hero || !near.includes(hero) || best > heroR * 1.25) { hero = big; heroR = best; }
  };
  /** 外面几级按纹素大小挑：小于几个纹素的东西画了也只是一粒灰 */
  const tagFar = (o: THREE.Object3D, rad: number) => { for (let i = 1; i < lv.length; i++) if (rad > lv[i]!.r / lv[i]!.size * 2 * 4) o.layers.enable(BIT[i]!); };
  /** 把一级的取景框摆好并写进 U；c 为光照空间中心（ax, ay, dir 三轴上的坐标），d0 d1 为沿光向的范围 */
  const place = (l: Lvl, cx: number, cy: number, d0: number, d1: number) => {
    const c = l.cam, R = l.r; c.left = c.bottom = -R; c.right = c.top = R; c.near = 0; c.far = d1 - d0; c.updateProjectionMatrix();
    v.copy(ax).multiplyScalar(cx).addScaledVector(ay, cy).addScaledVector(l.d, d1); c.matrix.makeBasis(ax, ay, l.d).setPosition(v); c.matrixWorld.copy(c.matrix); c.matrixWorldInverse.copy(c.matrix).invert();
    m4.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); l.fr.setFromProjectionMatrix(m4); U.uShM.value[l.k]!.multiplyMatrices(bias, m4); U.uShP.value[l.k]!.set((2 * R) / l.size, 1 / l.size, d1 - d0, l.k === lv.length - 1 ? 0.8 : 0.88);
  };
  const frameNear = (l: Lvl) => {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9; for (const o of near) { const a = radius(o), x = sph.center.dot(ax), y = sph.center.dot(ay), z = sph.center.dot(dir); x0 = Math.min(x0, x - a); x1 = Math.max(x1, x + a); y0 = Math.min(y0, y - a); y1 = Math.max(y1, y + a); z0 = Math.min(z0, z - a); z1 = Math.max(z1, z + a); }
    // 框的大小按 1.15 倍分级并带回差，中心按纹素取整：任一项连续变化都会让影子边缘爬行
    const need = Math.max(NEAR_MIN, (x1 - x0) / 2, (y1 - y0) / 2) + 0.3; if (need > l.r || need < l.r / 1.5) l.r = 1.15 ** Math.ceil(Math.log(need) / Math.log(1.15));
    const t = (2 * l.r) / l.size; l.d.copy(dir); place(l, Math.round((x0 + x1) / 2 / t) * t, Math.round((y0 + y1) / 2 / t) * t, z0 - 0.5, z1 + 0.5);
  };
  // 画深度得在一次 renderer.render 里头（three 的材质状态只在那时有效），于是用一个什么都不画的小场景把它包起来
  const shell = new THREE.Scene(), one: THREE.Light[] = [], pin = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false })), dump = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }), eyeCam = new THREE.Camera(); let world: THREE.Scene | null = null, todo: Lvl[] = [];
  pin.frustumCulled = false; shell.add(pin); shell.matrixWorldAutoUpdate = false;
  pin.onBeforeRender = () => {
    const sm = r.shadowMap, au = sm.autoUpdate; sm.enabled = true; sm.autoUpdate = true;
    for (const l of todo) { l.map.scissor.set(l.tile[0], l.tile[1], l.size, l.size); one[0] = l.light; sm.render(one as never, world!, eyeCam); }
    sm.enabled = false; sm.autoUpdate = au;
  };
  const eye = new THREE.Vector3(), fwd = new THREE.Vector3();
  return {
    get hero() { return hero; }, setQuality, cut() { force = true; }, dispose() { free(); dump.dispose(); pin.geometry.dispose(); (pin.material as THREE.Material).dispose(); },
    update(scene, cam, focus, frame) {
      if (!lv.length) return; const s = U.uSunDir.value, sc = U.uSunCol.value, K = U.uShK.value; K.w = (frame % 32) * 5.588238;
      const on = sc.x + sc.y + sc.z > 0.02 && s.y > 0.01; K.x = on ? lv.length - 1 : 0; if (!on) { K.y = 0; return; }
      if (force || dir.dot(s) < 0.999986) { dir.copy(s); ax.set(dir.z, 0, -dir.x); if (ax.lengthSq() < 1e-6) ax.set(1, 0, 0); ax.normalize(); ay.crossVectors(dir, ax); U.uShD.value.copy(dir); } // 0.3° 一格
      eye.setFromMatrixPosition(cam.matrixWorld); fwd.set(0, 0, -1).transformDirection(cam.matrixWorld); if (++since > 14 || force) { since = 0; sort(scene, eye, focus, frame); }
      todo.length = 0; const l0 = lv[0]!; K.y = near.length ? (U.uShN.value ? 2 : 1) : 0; if (near.length) { frameNear(l0); todo.push(l0); }
      let heavy = 0;
      for (let i = 1; i < lv.length; i++) {
        const l = lv[i]!; l.age++; if (!force && (l.age < l.every || heavy)) continue; // 除了切镜头，一帧最多重画一级远的
        // 第一级围着关注点，更远的围着相机；中心按八分之一半径取整，没跨格、没换光向、里面也没有会动的，就不重画
        const w = i === 1 ? 1 : 0, px = w ? focus.x : eye.x + fwd.x * l.r * 0.4, py = w ? focus.y : 0, pz = w ? focus.z : eye.z + fwd.z * l.r * 0.4, t = (2 * l.r) / l.size, g = t * Math.max(1, Math.round(l.r / 8 / t)); v.set(px, py, pz);
        const cx = Math.round(v.dot(ax) / g) * g, cy = Math.round(v.dot(ay) / g) * g, cz = Math.round(v.dot(dir) / 50) * 50; if (!force && l.d.equals(dir) && l.c.x === cx && l.c.y === cy && l.age < (lean ? 1e9 : i === 1 && movers > near.length ? l.every : 45)) continue;
        l.c.set(cx, cy, cz); l.d.copy(dir); l.age = 0; heavy++; place(l, cx, cy, cz - 700, cz + 1600); todo.push(l);
      }
      force = false; if (!todo.length) return; world = scene; const old = r.getRenderTarget(); r.setRenderTarget(dump); r.render(shell, eyeCam); r.setRenderTarget(old);
    },
  };
}
