// 装上真模型再查一次。只量本地轴和烘好的实例池，不开浏览器。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { roadlab } from './bots/roadlab.mjs';

await roadlab(fileURLToPath(new URL('..', import.meta.url)));
const THREE = await import('three'), { register } = await import('../src/art/gpt/index.js');
for(const id of ['x_fire','x_icecream','x_glass','x_donut','x_carts','x_wedding','r_goose','r_banana','r_box','r_pepper','r_magnet','r_spring']) {
  for(const tag of ['','_far']) register((await import('../src/art/gpt/'+id+tag+'.js')).default);
}
const { Dyn } = await import('../src/escape/bodies.js'), { crossArt, detail, rollRing } = await import('../src/escape/crossArt.js'), { parcelArt } = await import('../src/escape/parcelArt.js');
const { CROSS:K } = await import('../src/data/tune.js'), g = {dyn:new Dyn(new THREE.Group()), obs:{goods:{time:{value:0}}}}, X = crossArt(g), A = parcelArt(g);
const geo = pool=>pool.meshes[0].geometry, bounds = p=>geo(p).boundingBox, size = p=>bounds(p).getSize(new THREE.Vector3()), tris = p=>geo(p).index.count/3;

test('甜甜圈绕孔心滚，两边横穿时糖霜都在来车这面',()=>{
  const r = K.size.donut[0], centre = new THREE.Vector3(0,r,0);
  for(const p of [X.donut,X.donut.far]) for(const roll of [0,.8,-1.5]) {
    const m = new THREE.Matrix4(), {position:v,color:c} = geo(p).attributes;
    rollRing(m,r,roll); assert.ok(centre.clone().applyMatrix4(m).distanceTo(centre)<1e-5);
    let sum=0,n=0;
    for(let i=0;i<v.count;i++) if(c.getZ(i)>.2) { sum+=new THREE.Vector3().fromBufferAttribute(v,i).applyMatrix4(m).z; n++; }
    assert.ok(sum/n<-.2);
  }
});
test('蛋筒立在车顶，磁铁横挂，鹅抬翅、伸脖子时脚都不投影',()=>{
  for(const p of [X.cone,X.cone.far]) {
    const box = bounds(p), tip = K.art.pivot[1]+box.max.y;
    assert.ok(Math.abs(tip-K.size.icecream[2])<.25 && Math.abs(box.min.y)<.06);
    assert.ok(Math.abs(box.getCenter(new THREE.Vector3()).z)<.12);
  }
  assert.ok(size(A.magnet).x>3*size(A.magnet).z);
  assert.ok(size(A.flap).x>size(A.goose).x*1.8 && bounds(A.peck).max.z>bounds(A.goose).max.z);
  assert.ok(tris(A.flock)<tris(A.row) && size(A.row).distanceTo(size(A.flock))<.1);
  for(const p of [A.goose,A.peck,A.flap,A.wings,A.row,A.flock]) assert.ok(p.meshes.every(m=>!m.castShadow));
});
test('近处、远处和后视镜的轮廓对齐，简模省面，三辆婚车只用一个池',()=>{
  assert.equal(X.wedding.meshes.length,1); assert.equal(X.wedding.cap,K.cars);
  for(const p of [X.icecream,X.cone,X.fire,X.glass,X.carts,X.donut,X.wedding,A.box,A.banana]) {
    assert.equal(detail(p,0),p); assert.equal(detail(p,60),p.far); assert.equal(detail(p,-10),p.far);
    assert.ok(tris(p.far)<tris(p)); assert.ok(size(p).distanceTo(size(p.far))<.18);
  }
});
