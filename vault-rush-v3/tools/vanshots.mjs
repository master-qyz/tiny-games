// 实景复拍，调试钟逐帧走，固定车身坐标的相机，记录整帧（含投影和后期）。
import { launch } from './drive.mjs';
import { writeFileSync } from 'node:fs';
const pre = process.argv[2] || 'after', before = pre === 'before', dir = '../shots/', { page, close, errors } = await launch({ w: 720, h: 420 });
try {
  page.on('console', m => { if (m.type() === 'warning' && m.text().includes('演出')) console.log(m.text()); });
  for (const name of (process.argv.length>3 ? process.argv.slice(3) : ['wheel','depart','window','arrive','bank','breakin'])) {
    const frames = { wheel: [0,.2], window: before ? [.4,.54,.68,.77] : [.45,.72,.87,1.06], breakin:[.03,.19,.26,.35,.45,.59], depart: before ? [.07,.16,.25,.32,.43,.55,.72,1.04] : [.14,.46,.58,1.03,1.32,1.61,1.83,2.14], arrive: [.2,.46,.61,.79,1.04,1.42,1.68,1.87], bank: before ? [.04,.18,.32,.44,.55,.72] : [.08,.28,.47,.6,.73,1.02] }[name];
    const status = await page.evaluate(async name => {
      const V = __vr, d = V.state.d; V.ui.instant = true; V.ui.closeAll(); V.finishHeist = V.finishEscape = () => {};
      const crew = ['rabbit','bear','raccoon']; d.kit.sets[d.kit.cur].crew = crew; d.street.shops.tea = d.street.shops.grocer = 1;
      if (name === 'breakin') {
        const u = new URL(location.href); u.searchParams.set('intro','short'); u.searchParams.set('bk','solo'); history.replaceState(null,'',u);
        await V.debug.start({place:'corner',ch:1,gear:{},seed:5,plan:{cuts:false}});
        return V.cur.show.id;
      }
      if (name === 'bank') {
        await V.debug.start({ place:'corner', ch:1, gear:{}, seed:5, plan:{cuts:false} }); V.fast(4);
        const S = V.cur, P = S.player; P.pos.set(S.van.at.x, 0, S.van.at.rear + 1.65); P.yaw = Math.PI; V.step(1/60); S.leave('leap'); return S.phase;
      }
      await V.go('street', {mode:'free'}); const S = V.cur, v = S.town.van; S.runner.skipAll(); S.close(true);
      if (name === 'wheel') { v.setLevel(0,{cargo:14,armor:10,tires:6,engine:10,nitro:8}); v.setLoad(1,{pile:false}); }
      if (name === 'arrive') S.runner.push((await import('/src/street/show/arrive.js')).default({snap:{pieces:14}}));
      if (name === 'depart' || name === 'window') S.runner.push((await import('/src/street/show/depart.js')).default({crew}));
      return crew.map(id => !!S.folk.find(id));
    },name);
    console.log(name,status); let prev = 0;
    for (const [i,t] of frames.entries()) {
      const result = await page.evaluate(async ([name,i,n,before,t]) => {
        const V = __vr, S = V.cur, E = V.engine, v = S.town?.van || S.van.van, cam = S.camera.clone(), X = v.root, rear = v.rear;
        if (name === 'breakin') { for (let j=0; j<130 && S.show.t < S.show.T.bang + t; j++) V.step(1/60); }
        else for(let j=0;j<n;j++){ V.step(1/60); await Promise.resolve(); await Promise.resolve(); }
        if(name==='wheel') for(let j=0;j<45;j++) v.animate(1/60,{steer:i ? -1:1,speed:18});
        X.updateMatrixWorld(true); const at = (x,y,z) => X.localToWorld(cam.position.clone().set(x,y,z));
        const wheel = name==='wheel' || name==='arrive' && i<5;
        const park = (name === 'arrive' && !wheel) || before && name === 'depart', side = name === 'window';
        const eye = wheel ? at(-4.3,.68, i%2 ? 3.55:.69) : side ? at(-5.5,2.18,.65) : park ? at(2.55,2.58,rear-4.7) : name==='depart' ? at(-2.95,2.46,rear-5) : at(2.65,2,rear-5.8);
        const look = wheel ? at(-.82,.68,1.2) : side ? at(-1.12,1.37,1.31) : at(0,1.18,rear-.72);
        cam.clearViewOffset(); cam.position.copy(eye); cam.lookAt(look); cam.fov = wheel ? 32 : 36; cam.near=park ? 3.68 : .06; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); S.folk?.update(0,cam);
        const R = E.renderer.info, auto = R.autoReset; R.autoReset = false; R.reset(); E.render(S.scene,cam,0);
        const data = E.canvas.toDataURL('image/jpeg',.92), tri=R.render.triangles,calls=R.render.calls;
        R.reset(); E.render(S.scene,S.camera,0);
        const live = E.canvas.toDataURL('image/jpeg',.9); R.autoReset=auto;
        const bottom = v.wheels.filter(w=>w.visible).map(w=>{ const p = w.geometry.attributes.position, a = cam.position.clone(); let y = Infinity;
          for(let j=0;j<p.count;j++) y=Math.min(y,a.fromBufferAttribute(p,j).applyMatrix4(w.matrixWorld).y);
          return (1000*y).toFixed(2);
        });
        return [data,live,tri,calls,R.render.triangles,R.render.calls,v.doors.value,S.runner?.id || S.phase,bottom.join('/')];
      }, [name,i,Math.round(t*60)-prev,before,t]); prev=Math.round(t*60);
      writeFileSync(dir+pre+'-'+name+i+'.jpg',Buffer.from(result.shift().split(',')[1],'base64')); writeFileSync(dir+pre+'-live-'+name+i+'.jpg',Buffer.from(result.shift().split(',')[1],'base64')); console.log(t,...result);
    }
  }
  console.log(errors);
} finally { await close(); }
