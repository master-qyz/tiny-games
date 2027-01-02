// 身体先动，眼神总晚半拍。u 是这一小段的进度，实物位置由进度直接决定。
import { Vector3 } from 'three';
import { clamp, smooth, lerp } from '../../core/util.js';
import { B } from '../../art/characterKit.js';
import { SKIN } from '../../data/tune/skin.js';
import { GAG } from '../../data/tune/gags.js';
import { backOf, plant, reach } from '../../art/reach.js';

const { sin, cos, PI, abs } = Math, H = PI/2, V = new Vector3();
const part = (u,a,b) => clamp((u-a)/(b-a),0,1), go = (u,a,b) => smooth(part(u,a,b)), up = (u,a,b) => sin(PI*part(u,a,b));
const arms = (a,b,c,lean=0,headX=0) => ({ L:[a,b,c,0], R:[a,b,c,0], lean,headX });
const PRIM=arms(.05,.1,.14,-.08,-.16), LOOK=arms(.28,.23,.71,.16,.38), OH=arms(2.16,1.08,.52,-.25,-.2), FOLD=arms(.6,.2,1.78,.22,.16), PUSH=arms(1.31,.15,.4,.32,-.06), HUSH=arms(.4,.26,1.36,.28,-.2), LAND={...arms(.9,.8,.3,.46,.22),crouch:.27}, HANG=arms(.05,.32,.25,.08,.31), TA={L:[2.72,.38,.15,0],R:[.15,1.28,.2,0],headZ:.19}, REACH={R:[.05,.1,.2,0],L:[1.54,.08,.09,0],lean:.11};
// 姿势自带一张脸。桥段里单独要的眯眼、瞪眼记在人身上，下一帧由脸自己做。
const MOOD=new Map([[PRIM,'grin'],[OH,'scream'],[PUSH,'heave'],[HUSH,'grin'],[LAND,'splat'],[HANG,'scream'],[TA,'laugh'],[FOLD,'grin'],[REACH,'roar']]);
function act(D,c,x,y,z,yaw,pose,speed=0,look=0,roll=0,tilt=0) {
  const st=D.st; st.speed=speed; st.look=look; st.pose=pose; st.face=c.mood||MOOD.get(pose); c.mood=null; c.animate(D.dt,st);
  c.root.position.set(x,y,z); c.root.rotation.set(tilt,yaw,roll,'YXZ');
}
function eye(c,k) { if(c.closeUp) c.mood=k<.2 ? 'splat' : k<1 ? 'grin' : 'scream'; else c.mesh.skeleton.bones[B.eyes].scale.y=k; }
function skid(c,k) {
  const b=c.mesh.skeleton.bones;
  b[B.thighR].rotation.x=-k; b[B.thighL].rotation.x=k; b[B.shinR].rotation.x=b[B.shinL].rotation.x=.2;
}
function tuck(c,k) { const b=c.mesh.skeleton.bones; for(const s of ['L','R']) { b[B['thigh'+s]].rotation.x-=.8*k; b[B['shin'+s]].rotation.x+=1.3*k; } }
function side(D,u,x=1.56,z=-.24) {
  const k=go(u,.61,.76)-go(u,.88,1); act(D,D.b,x,0,z,-.75,k>.5 ? OH : PRIM,0,-.32*k,-k*.14);
  if(u>.8) eye(D.b,.38);
}

// 图纸四边摸得着的地方：纸转到哪个角度，手都搭在自己这一侧的边上，像转方向盘。
function rim(m,s,half,high) { const a=m.rotation.z, r=Math.min(half*m.scale.x/Math.max(.02,abs(cos(a))),high*m.scale.y/Math.max(.02,abs(sin(a)))); return m.position.x+s*(r-.03); }
function touch(D,c,side,x,y,z,k=1) { const p=D.root.position; reach(c,side,p.x+x,p.y+y,p.z+z,k); }

export function playBit(D,u) {
  const a=D.a, b=D.b;
  switch(D.id) {
    case 'round': { // 门和人始终在同一格，回到原处才迈出去
      const k=go(u,.13,.73), t=2*PI*k, s=.99+.57*go(u,.74,.93);
      D.door.rotation.y=t+PI/3; act(D,a,-.48+s*cos(t),.045*abs(sin(8*t)), -s*sin(t),t+PI*(1-go(u,.72,.88)),u<.61?PUSH:u<.78?OH:PRIM,k>0&&k<1?5:0,go(u,.83,.96)*.86);
      side(D,u,1.89,-.81); break;
    }
    case 'chip': {
      const k=go(u,.16,.46), f=go(u,.46,.72), x=-.32+.77*k-1.47*f;
      D.chip.position.set(x+.87*(1-k),.09,.25); D.chip.rotation.y=8*(k-f);
      act(D,a,x-.84*(1-k),.17*k+.47*up(u,.14,.45),.25,-.56*f,u<.2?LOOK:u<.43?PRIM:u<.82?OH:LOOK,0,.88*f,-.32*up(u,.4,.7)+.25*up(u,.68,.82)); tuck(a,up(u,.14,.45)); side(D,u,1.79,-.53); break;
    }
    case 'tip': case 'wipe': {
      const tip=D.id==='tip', p=go(u,.06,.53), s=up(u,.56,.79), f=go(u,.56,.76), k=go(u,.78,.95), w=sin(PI*6*p);
      D.mat.position.x=(tip?-.84:.65)*f; D.mat.rotation.y=tip?-.5*f:.32*w+1.46*f;
      act(D,a,(tip?-.81:.45)*f+.09*w,.075+(tip?.09*abs(w):0)+.21*s,-.26+.48*p,.52*(1-k),s>.08?OH:u>.78?PRIM:tip?HUSH:LOOK,0,.8*k,tip?-.34*s:.38*s);
      skid(a,(tip?.5:1)*w+s); if(tip) a.mesh.skeleton.bones[B.footL].rotation.x+=.42*(1-f);
      act(D,b,1.49,0,-.34,-.68,u<.68?LOOK:PRIM,0,-.25+.59*k); if(u>.62) eye(b,.35); break;
    }
    case 'belt': {
      const k=go(u,.12,.45), f=go(u,.53,.81), x=-.5+1.05*k-1.87*f;
      D.track.position.x=-(u*4%.44); D.money.position.set(2.13-u*4.43,.34,-.38);
      act(D,a,x,.22+.16*up(u,.34,.55),.28,H-.7*f,u<.54?PUSH:u<.81?OH:LAND,u<.54?7:0,-go(u,.68,.94),0,-.26*up(u,.54,.82)); plant(a,.21+.16*up(u,.34,.55)); side(D,u,1.84,-1.13); break;
    }
    case 'stamp': {
      const k=go(u,.23,.42)-go(u,.5,.66), f=up(u,.42,.69);
      D.track.position.x=-((Math.min(.22,u)*4)%.44); D.stamp.position.y=2.72-.79*k-.16*f;
      act(D,a,.53*(1-go(u,0,.22)),.21,.04,0,u<.41?PRIM:u<.63?LAND:OH,0,0,0); plant(a,.21);
      if(D.seal.parent===D.root) { a.mesh.skeleton.bones[B.head].add(D.seal); D.seal.position.set(0,...(a.skin ? [.59,.268] : [.47,.3])); D.seal.rotation.set(a.skin ? -.62 : -.3,0,-.18); D.seal.scale.setScalar(.74); } D.seal.visible=u>.5; // 印子盖在脑门上，头怎么动它怎么动
      if(u>.4&&u<.61) eye(a,.09); side(D,u,1.54,-1); break;
    }
    case 'box': {
      const k=go(u,.09,.32), f=part(u,.26,.48), h=up(u,.47,.71), z=lerp(-.87,.87,f);
      D.left.rotation.y=-1.78*k; D.right.rotation.y=1.78*k;
      act(D,a,0,.107*(1-f)+.27*up(u,.26,.48)+.1*h,z,.48*go(u,.74,.89),u<.22?PUSH:u<.47?OH:u<.72?LAND:PRIM,0,.49*go(u,.74,.9),0,.86*up(u,.3,.59)); if(f>=1) plant(a,.1*h);
      if(u>.44&&u<.62) eye(a,.08); side(D,u,1.85,.12); break;
    }
    case 'ring': { // 站在圈里被吊进来：先从上头放下来、停住、亮个相，圈才自己先走
      const k=1-go(u,0,.24), f=part(u,.6,.74), x=-.26, sway=.05*sin(u*19)*(1-go(u,.3,.42)), away=go(u,.44,.62);
      D.ring.position.set(x+sway-1.9*away,.3+.95*k+2.4*go(u,.5,.84),0); D.hook.position.copy(D.ring.position); D.ring.rotation.z=D.hook.rotation.z=.5*sway+.16*up(u,.44,.7);
      act(D,a,x+sway*(1-away),f>0?.47*(1-f*f):.47+.95*k,0,0,u<.45?PRIM:u<.74?OH:u<.86?LAND:LOOK,0,-.5*go(u,.84,1)); if(f>=1) plant(a,.08*up(u,.74,.86));
      if(u>.46&&u<.74) skid(a,.55*sin(u*38)); side(D,u); break;
    }
    case 'map': {
      const k=go(u,.56,.78), f=go(u,.09,.22), q=up(u,.28,.54);
      const m=b.skin && SKIN.scene.map;
      D.plan.position.set(.02,(m?m.up:.8)+.2*up(u,.56,.79),.5); D.plan.rotation.z=PI*(1-k); D.plan.scale.set(.05+.78*f,.81,1);
      act(D,a,m?m.cat+m.step*(1-f):-.84,0,m?m.z:.12,.46,u<.5?PUSH:u<.78?OH:PRIM,0,.6*q,.3*q);
      act(D,b,m?m.bear-m.step*(1-f):.98,0,m?m.z:.06,m?m.turn:-.55,u<.53?LOOK:PRIM,0,-.23,(m?m.roll:.38)*q); if(u>.8) eye(b,.4);
      const p=D.plan.position; touch(D,a,'L',rim(D.plan,-1,.775,.545),p.y,p.z+.03); touch(D,b,'R',rim(D.plan,1,.775,.545),p.y,p.z+.03); break; // 一人扶一边，两颗脑袋往同一边歪
    }
    case 'watch': { // 各拨各的，再一起抢中间那只，越对越乱；最后三只三个点，两人对看一眼
      const one=up(u,.06,.34), two=up(u,.26,.52), mid=go(u,.5,.58)-go(u,.76,.84), q=part(u,.56,.78), f=go(u,.82,.93), pull=.11*sin(q*PI*5)*mid;
      const turn=[-1.76*go(u,.12,.3),-3.52*go(u,.56,.78)+1.5*sin(q*PI*5)*mid,-5.28*go(u,.32,.48)], nod=[.11*sin(part(u,.1,.32)*PI*4)*one,pull,.11*sin(part(u,.3,.5)*PI*4)*two];
      for(let i=0;i<3;i++) { const m=D.faces[i], n=D.hands[i], l=.787*(i-1); m.position.x=l+nod[i]; n.position.x=l+nod[i]; m.position.y=n.position.y=.82; m.rotation.z=-nod[i]*1.1; n.rotation.z=turn[i]+m.rotation.z; }
      act(D,a,-.6+.24*mid,0,.13*(one+mid)-.12*f,.25*(1-f)+.9*f,f>.3?OH:PRIM,0,.3*mid+.3*f,-.05*one+.08*mid);
      const w=b.skin && SKIN.scene.watch; if(w) D.st.lean=w.lean*Math.max(two,mid); act(D,b,w?w.x-w.dx*mid:.84-.4*mid,0,w?w.z-.08*f:-.12+.1*two+.16*mid-.08*f,-.3*(1-f)-.9*f,f>.3?OH:PRIM,0,-.3*mid-.3*f,-.08*mid); if(w) D.st.lean=0;
      // 手先从钟背后举高，再往前搭到钟顶的钮上；收手照原路回来，不从钟面里穿过去
      const top=(c,s,i,k)=>{ if(k<.01) return; const h=Math.min(1,k*2.2), g=smooth(clamp(k*2.2-.9,0,1)), z=c.root.position.z; touch(D,c,s,D.faces[i].position.x+(i===1?(c===a?-.07:.07):0),1.38-.11*g+(w && c===b?w.tap:0),lerp(z+.16,D.faces[i].position.z,g),h); };
      top(a,'R',0,one); top(b,'L',2,two); top(a,'L',1,mid); top(b,'R',1,mid); break;
    }
    case 'run': { // 保安迟半拍抬胳膊，脚早已腾空还在蹬
      const k=go(u,.18,.37), f=go(u,.67,.84), leg=sin(32*u)*(1-f), ax=-.32+.12*k, back=(D.back??=Math.max(.3,backOf(a,.5,1.8)))+(b.skin?SKIN.scene.collar:.34)+.2*(1-k); // 背包多厚，保安就退多远
      act(D,b,ax+.479*back,0,.19-.878*back,-.5,u>.1?REACH:LOOK,0,0);
      act(D,a,ax,.35*k+.04*abs(leg),.19,-.5,k>.5?HANG:PUSH,0,1.06*f,.14*k);
      const bag=a.mesh.skeleton.bones[B.bag]; for(const s of [-1,1]) { V.set(.24*s,-.02,b.skin?SKIN.scene.handle:-.08); bag.updateWorldMatrix(true,false); bag.localToWorld(V); reach(b,s>0?'L':'R',V.x,V.y,V.z,k); } // 两只手兜住包的两边
      skid(a,leg); if(f>.6) eye(a,1.35); break;
    }
    case 'still': {
      const k=go(u,.26,.53), f=go(u,.62,.73), q=go(u,.79,.94);
      act(D,a,-.57,.24+.13*up(u,.76,.95),0,0,q>.1?OH:TA,0,f,.2*q); eye(a,u<.52?.14:1.32);
      act(D,b,1.49-.9*k,0,.01,-1.09,u<.36?PRIM:u<.74?LOOK:REACH,2*up(u,.25,.51),-.18,.16*k); break;
    }
  }
}

// 演员在原来的时间上车。手脚都收进车厢之后才许动门，飞出来的纸捆只做样子，不碰货单。
export function packed(D,t) {
  const K=GAG.van, V=D.S.van, v=V.van, f=go(t,K.shut,K.bang), k=go(t,K.bang,K.kick), q=go(t,K.kick,K.tight), hit=up(t,K.kick,K.tight);
  D.root.position.z=V.root.position.z-v.rear;
  if (D.money) {
    const j=part(t,K.eject,K.land); D.money.visible=t>=K.eject; D.money.position.set(.25-.77*j,1.48+j*(1.17+v.tall)+1.13*sin(j*PI),.27+1.25*sin(j*PI)-1.21*j);
    D.money.rotation.set(PI*2*j,.2,j*PI*2); V.door=1-go(t,K.shut,K.kick);
  } else { V.door=1-f+K.rebound*(k-q); V.dip=hit*K.dip; V.pitch=K.pitch*hit; }
  v.doors.open(V.door);
}
