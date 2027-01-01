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
