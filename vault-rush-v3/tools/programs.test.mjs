// 模拟页面只借它的 WebGL 接口，程序选择和引用计数走真正的 three 和打包时的同一个补丁。
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import config from '../vite.config.js';
const patch = config.plugins.find(p=>p.name==='pad-access');
const hook = registerHooks({load(url,ctx,next) {
  const r = next(url,ctx);
  if (url.endsWith('/three/build/three.module.js')) r.source = patch.transform(String(r.source),url);
  return r;
}});
const T = await import('three'), { launch } = await import('./sim/page.mjs');
hook.deregister();

test('只合并不改变着色结果的键，清掉最后一件材质也能认出旧程序', async t => {
  const g = await launch({params:'debug&fresh&q=high&noloop&mode=free&norender'});
  t.after(()=>g.close());
  const R = __vr.engine.renderer, S = new T.Scene(), C = new T.PerspectiveCamera(), box = new T.BoxGeometry(), lamp = new T.PointLight();
  const program = (m, o=new T.Mesh(box,m)) => {
    S.add(o); R.compile(S,C); S.remove(o);
    const p = R.properties.get(m).currentProgram; m.dispose(); return p;
  };
  const basic = () => new T.MeshBasicMaterial(), standard = () => new T.MeshStandardMaterial(), depth = () => new T.MeshDepthMaterial();
  const a = program(basic()), b = program(standard()), d = program(depth());
  S.add(lamp);
  assert.equal(program(basic()),a); assert.equal(program(depth()),d); assert.notEqual(program(standard()),b);
  assert.notEqual(program(new T.MeshBasicMaterial({vertexColors:true})),a);
  S.fog = new T.FogExp2();
  assert.equal(program(depth()),d); assert.notEqual(program(basic()),a);
  const inst = (m,color) => { const o = new T.InstancedMesh(box,m,1); if(color)o.setColorAt(0,new T.Color()); return program(m,o); };
  assert.notEqual(inst(depth(),true),d); assert.equal(inst(depth(),true),inst(depth(),false)); assert.notEqual(inst(basic(),true),inst(basic(),false));
  const keyed = () => { const m = new T.ShaderMaterial(); m.customProgramCacheKey=()=>'test'; return m; };
  const p = program(keyed()); assert.equal(p.usedTimes,0); assert.equal(program(keyed()),p);
  R.keepPrograms = R.info.programs.length;
  const more = () => { const m = basic(); m.customProgramCacheKey = ()=>'extra'; return m; };
  const old = R.info.programs.find(q=>q.usedTimes===0);
  const hot = program(more());
  assert.ok(R.info.programs.includes(hot)); assert.ok(!R.info.programs.includes(old)); assert.equal(program(keyed()),p);
  // 不透明图案对投影没有贡献，剪纸和自定义深度材质仍然要采样原图。
  const sun = new T.DirectionalLight(), tex = new T.Texture(), o = new T.Mesh(box,new T.MeshBasicMaterial({map:tex})), maps = [];
  sun.castShadow = o.castShadow = true; o.frustumCulled = false; C.position.z=5; S.add(o,sun);
  o.onBeforeShadow = (r,o,c,sc,g,m)=>maps.push(m.map);
  R.render(S,C); o.material.alphaTest = .5; R.render(S,C);
  o.material.alphaTest = 0; o.customDepthMaterial = depth(); R.render(S,C);
  assert.deepEqual(maps,[null,tex,tex]);
  const { makeEnv } = await __imp('/src/core/envs.js'), env = key=>makeEnv(R,key);
  const street = env('street1'), garage = env('hub'); env('bank'); env('escape:night');
  assert.equal(env('street1'),street); assert.equal(env('hub'),garage);
  const { artMat, releaseArt } = await __imp('/src/art/artworks.js');
  const pic = artMat(0).map; let drops = 0;
  pic.addEventListener('dispose',()=>drops++); artMat(0); releaseArt(); releaseArt();
  assert.equal(drops,1); assert.equal(artMat(0).map,pic); releaseArt(); assert.equal(drops,2);
  assert.deepEqual(g.errors,[]);
});

test('触屏离屏共用程序，直出保留各自的调色混合', async () => {
  const { PadFrame } = await import('../src/core/padFrame.js');
  let rt = {};
  const p = new PadFrame({renderer:{getContext:()=>({getParameter:()=>32}),getRenderTarget:()=>rt,state:{}},post:{cfg:{}}});
  const a = new T.MeshBasicMaterial({transparent:true}), b = a.clone(); b.blending = T.AdditiveBlending;
  p.prepare(a,a); p.prepare(b,b);
  assert.equal(a.customProgramCacheKey(),b.customProgramCacheKey());
  rt = null; assert.notEqual(a.customProgramCacheKey(),b.customProgramCacheKey());
});
