// 给真正会画出来的组合各画一次。借用网格和灯，不改父子关系，也不把藏着的灯加进来。
import * as THREE from 'three';
import { inspectPad } from './padSafety.js';
import { ENTRY } from '../data/tune/quality.js';
import { sliceWork } from './engine.js';

// three 给每份几何、每个实例池各建一个 VAO。让它照常传属性、绑表和填 uniform，
// 等真正选中了程序和目标，才省掉同一顶点格式的重复绘制。只在同步试画期间接手这四个入口。
function drawOnce(R, drawn, set) {
  if (!R.state) return;
  const gl = R.getContext(), use = R.state.useProgram, direct = R.renderBufferDirect;
  let program, format;
  set(R.state, 'useProgram', p => { program = p; return use(p); });
  set(R, 'renderBufferDirect', (c, s, g, m, o, group) => {
    const a = g.attributes;
    format = Object.keys(a).map(k => {
      const v = a[k]; return [k, v.itemSize, v.array.constructor.name, +v.normalized, v.data?.stride, v.offset, v.meshPerAttribute].join(':');
    }).join('/') + '/' + !!o.instanceColor;
    direct.call(R,c,s,g,m,o,group);
  });
  for (const k of ['drawElements','drawElementsInstanced','drawArrays','drawArraysInstanced']) {
    const fn = gl[k];
    set(gl, k, function(...args) {
      let seen = drawn.get(program); if (!seen) drawn.set(program, seen = new Set());
      const id = [R.getRenderTarget()?.texture.id, k, args[0], k.startsWith('drawElements') ? args[2] : '', format].join('|');
      if (seen.has(id)) return;
      seen.add(id); fn.apply(gl,args);
    });
  }
}

// 一小批里可以有几个网格共用同一几何或材质。倒序恢复，异常时也不留下假显隐或裁剪框。
const one = fn => function(...args) { fn.apply(this, args); this.count = 1; };
function submit(S, scene, cam, rt, lights, batch, drawn) {
  const E = S.engine, R = E.renderer, main = cam === S.camera, prev = E.scene;
  const rect = !rt && R.getScissor?.(new THREE.Vector4()), test = R.getScissorTest?.();
  const undo = [], old = R.getRenderTarget(), sm = R.shadowMap, auto = sm.autoUpdate;
  const set = (o, k, v) => { if (o[k] !== v) { undo.push([o, k, o[k], Object.hasOwn(o,k)]); o[k] = v; } };
  const clip = t => { if (t) { set(t, 'scissor', new THREE.Vector4(0, 0, 1, 1)); set(t, 'scissorTest', true); } };
  try {
    // 只在这次同步提交期间借用主场景的身份。后视镜必须跟正式帧一样以主相机开始，再用自己的相机画。
    drawOnce(R, drawn, set);
    E.scene = scene;
    if (E.fastPath) E.pad.begin(E.look, E.post.edge, S.camera);
    if (rect) { R.setScissor(0, 0, 1, 1); R.setScissorTest(true); }
    clip(rt); scene.children = lights.slice();
    for (const light of lights) if (main && light.castShadow) {
      clip(light.shadow?.map);
      if (light.shadow?.autoUpdate === false) set(light.shadow, 'autoUpdate', true);
    }
    for (const [o, g] of batch) {
      if (!o.layers.test(cam.layers)) set(o.layers, 'mask', cam.layers.mask);
      if (o === S.mirror?.quad) set(o, 'onBeforeRender', () => {});
      set(o, 'geometry', g); set(o, 'children', []); set(o, 'frustumCulled', false); set(o, 'visible', true);
      for (const m of [].concat(o.material)) set(m, 'visible', true);
      if (o.isInstancedMesh) { set(o, 'count', 1); if (o.userData.cast) { set(o, 'castShadow', true); set(o, 'onBeforeShadow', one(o.onBeforeShadow)); set(o, 'onAfterShadow', one(o.onAfterShadow)); } }
      if (g.isInstancedBufferGeometry) set(g, 'instanceCount', 1);
      // 试画只需要一个图元。分组材质仍按各组原来的范围交给 three。
      if (!Array.isArray(o.material)) set(g, 'drawRange', { start: 0, count: 3 });
      scene.children.push(o);
    }
    sm.autoUpdate = main; R.setRenderTarget(rt); R.render(scene, cam);
  } finally {
    for (let i = undo.length - 1; i >= 0; i--) { const [o, k, v, own] = undo[i]; if (own) o[k] = v; else delete o[k]; }
    E.scene = prev; scene.children.length = 0; sm.autoUpdate = auto;
    if (rect) { R.setScissor(rect); R.setScissorTest(test); }
    R.setRenderTarget(old);
  }
}

export async function warmView(S, camera = S.camera, target = S.engine.post.rt, extra = null) {
  const { engine: E, scene } = S, R = E.renderer, pause = sliceWork(E);
  // 先按正常镜头选一次实例，拿到正式绘制用的缓冲。拿不到任何货时也会把表建好。
  scene.updateMatrixWorld(); camera.updateMatrixWorld(); scene.onBeforeRender(R, scene, camera); scene.onAfterRender(R, scene, camera);
  const view = new THREE.Scene(), lights = [], list = [], faces = [], other = [], seen = new Set(), drawn = new Map();
  view.matrixWorldAutoUpdate = false; view.environment = scene.environment; view.environmentIntensity = scene.environmentIntensity; view.fog = scene.fog;
  scene.traverseVisible(o => { if (o.isLight) lights.push(o); });
  scene.traverse(o => {
    if (!o.geometry?.attributes.position || o === S.mirror?.quad && !E.tier || !o.material || (!o.layers.test(camera.layers) && !extra?.has(o)) || o.isBatchedMesh || o.isInstancedMesh && !o.instanceMatrix.count) return;
    // 同一份普通几何只需一个 VAO，实例表和骨骼纹理则各有自己的存储。
    if (!o.isInstancedMesh && !o.isSkinnedMesh && !Array.isArray(o.material)) {
      const key = [o.geometry.id, o.material.id, o.castShadow, o.type].join('/');
      if (seen.has(key)) return; seen.add(key);
    }
    list.push([o, o.geometry]); if (o.userData.prime) faces.push(o);
  });
  // 近脸和远脸会在演出里来回切，剪影也用同一份几何。试画不能影响按脸在屏幕上的大小切换。
  for (const o of faces) {
    const [, prime, base] = o.userData.prime, far = base(); if (S.run?.place.kind === 'bank' && S.guards) o.userData.faceRange = ENTRY;
    const g = o.geometry === far ? prime() : far;
    if (g && o.geometry !== g) { other.push([o, g]); for (const c of o.children) if (c.userData.sil) other.push([c, g]); }
    const wait = pause(); if (wait) await wait;
  }
  view.userData.warming = true;
  // 同一张脸的远近几何不能在同一批里互相覆盖。
  try {
    for (const items of [list, other]) for (let i = 0; i < items.length; i += ENTRY.pack) {
      inspectPad(E,'warm',()=>submit(S, view, camera, target, lights, items.slice(i, i + ENTRY.pack), drawn));
      if (E.fastPath && E.pad.fault) throw Error('试画失败');
      const wait = pause(); if (wait) await wait;
    }
    if (E.fastPath && E.safety.frames>0) E.safety.drain(E.pad.gl, 'warm'); // 只记不退：试画只为提前编好、传好，画没画坏由幕布里那次比对说了算
  } catch (err) {
    if (!E.fastPath || E.pad.gl.isContextLost()) throw err;
    if (!E.pad.fault) { E.safety.note('warm', err, E.kind); E._recover(); return; } // 没热完的到用时再热
    E._fallback(E.pad.fault);
    await E.warm(scene, S.camera, S.mirror?.rt ? [[S.mirror.cam, S.mirror.rt]] : []);
    return warmView(S, camera, camera === S.camera ? E.post.rt : target, extra);
  }
  if (camera === S.camera) for (const l of lights) if (l.castShadow && l.shadow) l.shadow.needsUpdate = true;
  E.shadowAge = Infinity; // 试画只写了投影的一个像素，开幕前重画完整一张
}
