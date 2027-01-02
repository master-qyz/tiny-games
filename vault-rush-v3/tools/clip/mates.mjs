// 和点名照用同一个陈列室。每次画一排，长焦让两端的人也能看清手里的东西。
import { createServer } from 'vite';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { cli, ROOT } from '../drive.mjs';
const o = cli(), out = resolve(o.out || ROOT+'/.shots/clip'), port = 8300 + process.pid % 1500, cacheDir = resolve(ROOT, 'node_modules/.vite-m'+port), tmp = out+'/rows'+port;
mkdirSync(tmp, { recursive:true });
const server = await createServer({ root: ROOT, logLevel:'error', cacheDir, server:{ port,host:'127.0.0.1',hmr:false,watch:null } }); await server.listen();
const browser = await chromium.launch({ args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const crew = ['muscle','smith','hacker','driver','guard'], people = ['teller','clerk','granny','reader','courier','lady','tourist','wang'], van = crew.slice(0,4);
const rows = {
  arms: [[...crew,'swat','reader','courier','tourist'],['low','mid','high'].flatMap(p=>[p,p,p]),Array.from({length:9},(_,i)=>[.13,1.45,2.86][i%3])],
  people: [people, ['stand','startle','hands','cower','peek','stand','run','cower'], [.2,.24,.18,.3,.55,1.55,2.25,2.85]],
  wear: [['courier','tourist','teller','teller','clerk','clerk','clerk','tourist'],['stand','stand','run','cower'],[0,2.95,1.45,2.37]],
  carry: [crew, ['stack','two','shoulder','push','pull','cash','trophy','statue'].flatMap(p=>[p,p,p]), Array.from({length:24},(_,i)=>[.1,1.53,2.97][i%3])],
  van: [van,['seat','window','throw','open'],[.04,1.92,2.15,.23]],
  moves: [[...crew,'swat','reader','courier','tourist'],['walk','run','stun','kick','hands','cower','sit','slap','wind'],[.35,1.4,-.5,-1.3,2.9,1.45,1.51,1.27,-.27]],
  nap: [['guard','guard','guard','guard'],['chair','blanket'],[.1,.1]],
};
// --kinds=player,muscle --poses=two 只拍其中几位、几种
const pick=([k,p,y])=>{ const on=p.map((x,i)=>i).filter(i=>!o.poses||o.poses.split(',').includes(p[i])); return [o.kinds?o.kinds.split(','):k,on.map(i=>p[i]),on.map(i=>y[i])]; };
try {
  for(const id of o._.length?o._:Object.keys(rows)){
    const [kinds, poses, yaws]=pick(rows[id]), cell=+(o.cell||320), w=id==='van'?cell:cell*kinds.length, h=Math.round(cell*(id==='van'?.82:id==='carry'?1:1.35)), page=await browser.newPage({viewport:{width:w,height:h}}), files=[];
    await page.route(/^https?:\/\/(?!127\.0\.0\.1[:/]|localhost[:/])/, r=>r.abort());
    page.on('pageerror', e=>console.log(e.stack));
    await page.goto(`http://127.0.0.1:${server.config.server.port}/tools/gallery.html?noloop&nobar&q=${o.q||'high'}`,{waitUntil:'domcontentloaded'}); await page.waitForFunction(()=>globalThis.__ready,null,{timeout:60000});
    await page.evaluate(async()=>{
      const {register}=await import('/src/art/gpt/index.js');
      for(const id of ['folk_cast_lady','folk_cast_granny','folk_cast_reader','zero_blanket','zero_chair','roadster'])register((await import('/src/art/gpt/'+id+'.js')).default);
      await import('/src/art/cast3/bank.js'); await (await import('/src/art/castSkin.js')).primeSkins();
    });
    for(const [i,p] of poses.entries()){
      for(const who of id==='van'?kinds:[null]) {
      const file=tmp+'/'+(who||'')+id+i+'.jpg';
      await page.evaluate(async({id,kinds,p,yaw,aspect})=>{
        const {THREE:T,C,L,SETS,show,render}=__gal,{CIV_POSE:P}=await import('/src/art/characterCivs.js'),{civilianItem,gripItem}=await import('/src/heist/people.js'),{Heavy}=await import('/src/heist/heavy.js'),{cashCart}=await import('/src/art/furniture.js'),{napBlanket,foldChair}=await import('/src/art/zeroSet.js'),{createVan}=await import('/src/art/van.js'),{default:United}=await import('/src/escape/mods/road/united.js'),{default:Driver}=await import('/src/escape/mods/road/driver.js');
        const {SKIN:awaitTune}=await import('/src/data/tune/skin.js');
        const pitch=id==='van'?.09:.1, height=id==='van'?1.75:id==='carry'?3.05:2.34, span=height*aspect/kinds.length, dist=42;
        SETS.mates=()=>kinds.map((kind,j)=>{
          const g=new T.Group(); g.rotation.y=yaw;
          if(id==='van'){
            const car=createVan({shell:p==='open'?'roadster':'van'}), who=({smith:'raccoon',muscle:'bear'})[kind]||kind,driver=kind==='driver';
            if(p==='seat'||p==='open') { car.seat(who); for(let f=0;f<30;f++)car.animate(1/30); }
            else {
              const E={t:1,run:{kit:{crew:[{id:who}]}},van:{model:car},dyn:{def(){}}},mod=driver?new Driver(E):new United(E);mod.build();
              if(driver){mod.up=p==='throw'?.5:0;mod._sit(0);g.rotation.y=-yaw;}else{const q=mod.seats[0]; q.up=1;q.sw=p==='throw'?.5:0;mod._sit(q,0);}
            }
            car.root.position.z=p==='open'?0:-1.35; if(p!=='open')car.root.position.x=driver && p!=='seat'?-.62:.48;g.add(car.root);return [kind,g,span];
          }
          const c=C.createCharacter({kind,seed:3,outfit:id==='wear'?kinds.slice(0,j).filter(k=>k===kind).length:0}),it=p==='stand'?civilianItem(c):null, carry=({cash:'stack',statue:'push',trophy:'two'})[p]||p;
          const arm=[({low:.85,mid:1.75,high:2.85})[p],.17,.32,0], st=id==='arms'?{pose:{L:arm,R:arm}}:id==='carry'?{carry,speed:1.4}:id==='nap'?{sit:true,lean:.16,duty:'sleep'}:P[p]?{scared:true,pose:P[p]}:({walk:{speed:2.2},run:{speed:5.8},sit:{sit:true},stun:{stun:true},kick:{action:'kick'}})[p]||{pose:it?.pose,stamping:kind==='teller'};
          for(let f=0;f<(p==='kick'?9:42);f++)c.animate(1/30,st);g.add(c.root); if(it?.grip)gripItem(c,it);
          if(id==='nap'){g.rotation.y=[0,.67,1.57,2.67][j];g.add(foldChair());if(p==='blanket'){const m=napBlanket(j);m.scale.set(...(awaitTune.scene.quilt));g.add(m);}}
          if(id==='carry'){
            g.rotation.y=0;
            const at=c.anchors[carry==='shoulder'?'shoulder':'hands'].getWorldPosition(new T.Vector3()),loot=(type,y)=>{const m=L.lootMesh(type);m.position.copy(at);m.position.y+=y;g.add(m);return m;};
            if(carry==='stack')for(let t=0;t<6;t++)loot(p==='cash'?'cash':'gold',t*(p==='cash'?.12:.13));
            else if(p==='trophy'){const m=L.lootMesh('trophy',{skin:4});m.position.copy(at);m.position.y+=.24;m.position.z+=.06;g.add(m);}
            else if(carry==='two')loot('painting',0).position.z+=.12; // 照 carry.js 抱画时往前让的那一截
            else if(carry==='shoulder'){loot('coin',0);if(kind==='muscle')loot('coin',awaitTune.who.muscle.pile);}
            else if(carry==='push'){
              const q={S:{scene:g}};Heavy.prototype._jack.call(q);q.jack.visible=true;q.jack.position.z=at.z+1.05;
              const m=loot(p==='statue'?'statue':'pallet',0);m.position.set(0,.14,q.jack.position.z);
            }else{const m=cashCart();m.rotation.y=-Math.PI/2;m.position.z=at.z+.585;g.add(m);}
            g.rotation.y=yaw;
            if(carry==='push'||carry==='pull')g.position.x=-Math.sin(yaw)*(carry==='push'?.94:.65);
          }
          return [kind,g,span];
        });
        show('mates',{cols:kinds.length,yaw:0,pitch,fov:2*Math.atan(height/(2*dist))*180/Math.PI,dist,ty:id==='van'?1.55:id==='carry'?1.13:1,notags:true,bg:'#d8e1dc',floor:'#e2dacc'});render();
      },{id,kinds:who?[who]:kinds,p,yaw:yaws[i],aspect:w/h});
      await page.screenshot({path:file,quality:94});files.push('-label',p+'    '+(who || kinds.join('   ')),file);
      }
    }
    execFileSync('montage',[...files,'-tile',id==='van'?'4x':'1x','-geometry','+1+1','-pointsize','16','-background','#f4f4ef','-quality','91',out+'/'+id+'.jpg']);console.log(id);await page.close();
  }
} finally { await browser.close(); await server.close();rmSync(cacheDir,{force:true,recursive:true});rmSync(tmp,{force:true,recursive:true}); }
