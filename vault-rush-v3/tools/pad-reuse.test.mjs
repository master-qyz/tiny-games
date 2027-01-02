// 用真的投影矩阵走动，显卡只记是否收到投影。检查借图时的裁切和读完丢弃。
import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, SpotLight } from 'three';
import { installPass } from '../src/core/padPass.js';
import { PAD_MANUAL } from '../src/data/tune/quality.js';

test('银行只借一帧，不能跨切镜、预热、安全检查和换影图',()=>{
  const scene={userData:{}},main=new PerspectiveCamera(40,1,.1,100),lamp=new SpotLight();
  main.position.set(0,13,8);main.lookAt(0,0,0);
  lamp.map={};lamp.position.set(0,30,1);lamp.updateMatrixWorld();lamp.shadow.updateMatrices(lamp);
  const cfg=PAD_MANUAL.ultra;
  lamp.shadow.map={width:cfg.tile};lamp.shadow.mapSize.setScalar(cfg.tile);
  let shots=0;
  const state={setupLights(){lamp.shadow.updateMatrices(lamp);},setupLightsView(){},state:{lights:{state:{spotLightMap:[]}}}};
  const sm={enabled:true,render(){shots++;}},renderer={state:{},shadowMap:sm,padAccess:{renderStates:{get:()=>state}},renderLists:{get:()=>({opaque:[],transparent:[]})}};
  const e={renderer,scene,post:{},fastPath:true,safety:{frames:0,stage(){}},cfg,shadowMapSize:cfg.map};
  const p={e,gl:{},data:new Float32Array(244),lightData(){},main,write(){},reuse:true};installPass(p);
  const step=(pose,x=0)=>{
    main.position.x=x;main.updateMatrixWorld();scene.userData.pose=pose;
    const n=shots;sm.render([lamp],scene,main);
    return shots-n;
  };
  assert.equal(step(false),1);assert.equal(e.post.shadow,null);
  const crop=[p.data[35],p.data[239],p.data[243]];
  assert.equal(step(true,.01),0);assert.equal(e.post.shadow,lamp.shadow.map);
  assert.deepEqual([p.data[35],p.data[239],p.data[243]],crop);
  assert.equal(step(true),1);assert.equal(step(true,10),1);
  assert.equal(step(null),1);assert.equal(step(null),1);
  assert.equal(step(false),1);lamp.shadow.map={width:cfg.tile};assert.equal(step(true),1);
  e.safety.frames=1;assert.equal(step(true),1);e.safety.frames=0;
  scene.userData.warming=true;assert.equal(step(true),1);assert.equal(step(true),1);
  scene.userData.warming=false;p.reuse=false;assert.equal(step(true),1);assert.equal(step(true),1);
});

test('冻结段第一帧重画，镜头移动仍使用同一张，放开立即重画',()=>{
  const main=new PerspectiveCamera(),scene={userData:{}},lamp=new SpotLight();
  lamp.map={};lamp.shadow.map={width:1024};lamp.position.set(0,30,1);lamp.updateMatrixWorld();main.position.set(0,13,8);main.lookAt(0,0,0);
  const state={setupLights(){lamp.shadow.updateMatrices(lamp);},setupLightsView(){},state:{lights:{state:{spotLightMap:[]}}}};
  let n=0;
  const sm={enabled:true,render(){n++;}},renderer={state:{},shadowMap:sm,padAccess:{renderStates:{get:()=>state}},renderLists:{get:()=>({opaque:[],transparent:[]})}};
  const e={renderer,scene,post:{},fastPath:true,safety:{frames:0},cfg:PAD_MANUAL.ultra,shadowMapSize:2048,freezeShadow:{}};
  const p={e,gl:{},data:new Float32Array(244),lightData(){this.data[168]=main.position.x;},main,write(){},reuse:true};installPass(p);
  for(const x of [0,12,24]){main.position.x=x;main.updateMatrixWorld();sm.render([lamp],scene,main);assert.equal(n,1);assert.equal(e.post.shadow,null);assert.equal(p.data[168],0);}
  e.freezeShadow=null;sm.render([lamp],scene,main);assert.equal(n,2);assert.equal(p.data[168],24);
});
