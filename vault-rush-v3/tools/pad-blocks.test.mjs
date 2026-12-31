// 只用 three 的合批绘制表。过切换线、转镜头和投影都不该动顶点与索引。
import test from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, Mesh, Group, Scene, PerspectiveCamera, SpotLight } from 'three';
import { PAD_RENDER } from '../src/data/tune/quality.js';
const FAKE = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'width' || k === 'height' ? 64 : k === 'data' ? new Uint8ClampedArray(64 * 64 * 4) : FAKE()), set: () => true, apply: () => FAKE() });
globalThis.document ||= { createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => FAKE() }), createElementNS: () => ({ style: {} }), getElementById: () => null, querySelector: () => null, addEventListener() {}, documentElement: { style: {}, dataset: {} } }; globalThis.location ||= { search: '', hash: '', href: 'http://x/' };
const { ToyBatch } = await import('../src/heist/batch.js'), { toyMat } = await import('../src/art/materials.js');
function stage(){
  const scene = new Scene(), root = new Group(), cam = new PerspectiveCamera(60,1,.1,100), engine = {ph: 1000, tier:3, fastPath:true};
  const r = {info:{render:{frame:1}},initTexture(){}}, batch = new ToyBatch({scene,engine,level:{blocks:PAD_RENDER.blocks}});
  scene.add(root);
  const add = (x,z,n=1) => {
    const g = new BoxGeometry(1,1,1,n,n,n);g.clearGroups();g.setAttribute('color',g.attributes.normal);g.setAttribute('pbr',g.attributes.position);
    const m = new Mesh(g,toyMat);m.position.set(x,1,z);root.add(m);return m;
  };
  const draw = light => { if(!batch.mesh)batch.build(root);scene.updateMatrixWorld();cam.updateMatrixWorld();batch.sync(cam);batch.mesh.prepareViews(r,cam,light);return batch.mesh; };
  return {add,draw,cam,engine};
}
test('墙段用屏幕尺寸换几何，来回挪一点不反复闪，原缓冲不动',()=>{
  const {add,draw,engine,cam}=stage(),wall=add(0,-12,2),far=add(0,-12);
  far.layers.set(1);wall.userData.farWall=far.geometry;
  const m=draw(),g=m.geometry,e=m.recs[0],version=()=>[g.index,...Object.values(g.attributes)].map(a=>a.version),before=version();
  assert.equal(m._multiDrawCount,1);assert.equal(m.getGeometryIdAt(e.id),e.far);
  engine.ph*=2;draw();assert.equal(m.getGeometryIdAt(e.id),e.full);
  engine.ph/=2;cam.position.z=-2;draw();assert.equal(m.getGeometryIdAt(e.id),e.full);
  cam.position.z=0;draw();assert.equal(m.getGeometryIdAt(e.id),e.far);
  cam.position.z=-2;draw();assert.equal(m.getGeometryIdAt(e.id),e.far);
  cam.position.z=-4;draw();assert.equal(m.getGeometryIdAt(e.id),e.full);
  assert.deepEqual(version(),before);
});
test('镜头外的物体，只有影子可能落进镜头才保留投影',()=>{
  const {add,draw}=stage(),a=add(7.1,-10),b=add(12,-10);a.castShadow=b.castShadow=true;
  const light=new SpotLight();light.position.set(18,10,-10);light.updateMatrixWorld();light.target.position.set(0,0,-10);light.target.updateMatrixWorld();light.shadow.updateMatrices(light);
  const m=draw(light);
  assert.equal(m._multiDrawCount,0);
  assert.equal(m.recs[0].shadow,true);assert.equal(m.recs[1].shadow,false);
  assert.equal(m.other._multiDrawCount,1);assert.equal(m.other._indirectTexture.image.data[0],m.recs[0].id);
});

test('远车沿用原来的投影盒，换车模不动后视镜，也不提前丢掉影子', async()=>{
  const { CarPools } = await import('../src/escape/lod.js'), { Dyn } = await import('../src/escape/bodies.js'), { createTraffic } = await import('../src/art/vehicles.js');
  const dyn = new Dyn(new Scene()), pools = new CarPools(dyn, 0, () => createTraffic(6, {kind:'bus'}).root, true);
  const { engine, cam } = stage(), car = {hl:4.15}, g = {engine, camera:cam, cam:{mode:'chase'}}, m = cam.matrix.clone();
  pools.sort();
  const counts = (z, near = true) => {
    dyn.begin();pools.push(m.makeTranslation(0,0,-z), near, g, car);dyn.end();
    return [pools.pool.n,pools.far.n,pools.low.n,pools.shade.n];
  };
  assert.ok(pools.shade.meshes[0].castShadow);
  assert.ok(pools.far.meshes[0].geometry.index.count < pools.pool.meshes[0].geometry.index.count);
  assert.deepEqual(counts(10),[1,0,1,1]);
  assert.deepEqual(counts(26),[1,0,1,1]);
  assert.deepEqual(counts(30),[0,1,1,1]);
  assert.deepEqual(counts(26),[0,1,1,1]);
  assert.deepEqual(counts(60,false),[0,1,1,0]);
  engine.ph *= 2;assert.deepEqual(counts(30),[1,0,1,1]);
  engine.ph /= 2;car.wreck = true;assert.deepEqual(counts(30),[1,0,1,1]);
});

test('钱袋投影范围只含袋身，主趟保留装饰',async()=>{
  const { lootMesh } = await import('../src/art/loot.js');
  const g = lootMesh('coin').geometry;
  assert.ok(g.userData.sack>0 && g.userData.sack<g.index.count);
  assert.equal(g.userData.sack%3,0);assert.equal(g.drawRange.count,Infinity);
});
