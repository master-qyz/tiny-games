import { readFileSync } from 'node:fs';
// 后视镜从主镜头中途插进来，回来后又遇到受光材质。每次切换都不能改正在读的相机表。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Mesh,Scene,PerspectiveCamera,Color,Vector4,BoxGeometry,InstancedMesh,Matrix4,Frustum} from 'three';
import {PadFrame} from '../src/core/padFrame.js';
import {PAD_RENDER} from '../src/data/tune/quality.js';
import {InstCull} from '../src/core/cull.js';
test('主镜头、后视镜、切回和补灯各用自己的缓冲，过几帧才轮回来',()=>{
  let slot;const list=[],gl={getParameter:()=>32,createBuffer:()=>({}),bindBuffer(){},bufferData(){},bindBufferBase(t,n,b){slot=b;},
    bufferSubData(t,n,a){assert.equal(a.byteLength,976);list.push([slot,a[32]]);}};
  const e={renderer:{getContext:()=>gl,state:{},debug:{}},scene:new Scene(),kind:'escape',post:{w:800,h:600,_flash:new Color()},kick:{}};
  const pad=new PadFrame(e),main=new PerspectiveCamera(),mirror=new PerspectiveCamera(),program={getUniforms:()=>({map:{}})};
  mirror.position.x=3;mirror.updateMatrixWorld();pad.mesh=new Mesh();
  const send=(cam,needsLights=false)=>{pad.cam=cam;pad.send({currentProgram:program,needsLights,uniforms:{directionalLights:{value:[]},hemisphereLights:{value:[]},pointLights:{value:[]},spotLights:{value:[]}}});};
  for(let i=0;i<=PAD_RENDER.copies;i++){
    pad.begin({},new Vector4(),main);send(main);send(main);send(mirror);send(main);send(main,true);send(main,true);
    assert.deepEqual(list.slice(i*4).map(x=>x[1]),[0,3,0,0]);
  }
  const slots=list.map(x=>x[0]);assert.equal(new Set(slots).size,4*PAD_RENDER.copies);assert.equal(slots[0],slots.at(-4));
});
test('公路池和镜中替身用世界坐标，镜头切回不改没动的实例和几何',()=>{
  const scene=new Scene(),mesh=new InstancedMesh(new BoxGeometry(),undefined,1);scene.add(mesh);mesh.layers.enable(1);
  const c=new InstCull([mesh],1);new Matrix4().makeTranslation(0,0,-4).toArray(c.all);
  const planes=new Frustum().setFromProjectionMatrix(new PerspectiveCamera().projectionMatrix).planes;
  c.select('main',1,planes);const attr=mesh.instanceMatrix,v=attr.version;
  c.select('mirror',1,planes,null,true);scene.updateMatrixWorld(true);c.select('main',1,planes);
  for(const m of [mesh,c.mirror[0]]){
    assert.equal(m.matrixAutoUpdate,false);assert.equal(m.matrixWorldAutoUpdate,false);assert.equal(m.count,1);assert.equal(m.instanceMatrix.array[14],-4);assert.equal(m.geometry,mesh.geometry);
  }
  assert.equal(mesh.instanceMatrix,attr);assert.equal(attr.version,v);assert.notEqual(attr,c.mirror[0].instanceMatrix);
});
test('路上界面播的每个小动画都登记过，写错名字当场就红',()=>{
  const code=readFileSync(new URL('../src/escape/hud.js',import.meta.url),'utf8'),table=/const\s+(\w+)\s*=\s*\{[^;]*?knock\b[\s\S]*?\};/.exec(code);assert.ok(table,'找不到动画表');
  const names=[...code.matchAll(/\bplay\([^()]*?(?:\([^()]*\))?[^()]*?,\s*'(\w+)'/g)].map(m=>m[1]);assert.ok(names.length>3);
  for(const n of names)assert.match(table[0],new RegExp('\\b'+n+'\\s*:'),n);
});
