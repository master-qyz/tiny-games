// 同一条时间线控制门、乘客和车。跳过只走 settle，不留半截的弹簧或等候中的回调。
import { lerp } from '../../core/util.js';
import { STREET } from '../../data/tune/street.js';
import { PARK, park } from './arrive.js';
import { aboard, throughWindow, phase } from './boarding.js';

export default function depart({ crew = [], seat = null, pri = 0 } = {}) {
  const team = [...new Set(crew)].filter(id => ['bear','rabbit','raccoon','hacker','driver'].includes(id)); let sp = 0;
  return {
    id: 'depart', pri, secs: STREET.boardSec, items: [],
    async run(x) {
      const { folk, van: v, audio } = x; if (!v) return;
      park(x); v.setLoad?.(0); v.doors.open(0); v.window?.(false);
      // 加长车向路口多挪一点，给车尾留出相同的助跑距离。
      const rear = v.rear ?? -2.5, start = PARK[0] - rear + .2, yaw = 1.36, root = v.root, riders = [...team, 'player'].map(id => folk.find(id)).filter(Boolean);
      root.position.set(start, 0, 11.85); root.rotation.y = yaw;
      const at = id => riders.find(p => p.id === id), bear = at('bear'), cat = at('player'), bunny = at('rabbit'), tail = riders.filter(p => p !== bear && p !== cat && p.id !== 'raccoon');
      if (x.cam?.frame && x.cam.W) x.cam.frame(x.cam.W,x.cam.H,null,true); x.cam?.to({ yaw: -1.23, pitch: .23, fov: 36, look: [-4.78,1.24,11.17], w: 5.8, h: 3.4, tall: { w: 4.4, h: 5.4 } }, .19);
      folk.near?.(riders.map(p => p.id)); folk.crowd('wave', { where: [PARK[0], PARK[1]], radius: 14, secs: 2, but: ['player','guard',...team] }); folk.find('guard')?.act('salute', 2);
      for (const p of riders) { folk.place(p, start, 11.85, yaw); p.look?.(null); }
      const hide = p => { p.ride = null; folk.duck(p.id); p.s = .01; }, cue = [[0,'unlock'],[.12,'jump'],[.39,'landcar'],[.5,'whoosh'],[.69,'clothpull'],[.8,'board'],[.825,'engineStart']];
      const step = t => {
        const f = (a,b) => phase(t,a,b), go = f(.81,1), slide = f(.3,.42), shove = f(.415,.505), leap = f(.49,.61), pull = f(.68,.746);
        while (cue.length && cue[0][0] <= t) { const [, sound] = cue.shift(); audio?.play(sound, { vol: .55 }); }
        v.doors.open(1.04 * f(0,.115) * (1 - f(.75,.815))); v.window?.(t > .07 && t < .55 && !!at('raccoon'));
        for (const p of riders) {
          if (p.hush) continue;
          if (p.id === 'raccoon') { const k = f(.095,.52); throughWindow(p,v,k,-1,false); if (k === 1) hide(p); continue; }
          if (p === cat) {
            // 顶熊一下，扑到门槛上。两脚蹬三下，里面的伙计一拽才进去。
            const kick = Math.sin((t - .59) * 190) * f(.58,.615) * (1 - pull);
            const push = bear ? Math.sin(Math.PI * f(.35,.49)) : 0, z = -2.06 + .77 * push + 1.5 * leap + 1.23 * pull;
            aboard(p,v,-.64 * (1 - slide), (1.2 + (v.body?.position.y || 0)) * phase(leap,0,.64) + .16 * Math.sin(leap * Math.PI) + .06 * push, rear + z,0,.46 * push + 1.49 * phase(leap,0,.6),1 - .1 * leap,kick * .58);
            if (pull === 1) hide(p);
          } else if (p === bear) {
            const bump = Math.sin(Math.PI * f(.36,.426)), k = slide * .6 + shove * .4;
            aboard(p,v,.55 * (1 - phase(slide,0,.7)), (1.075 + (v.body?.position.y || 0)) * phase(slide,0,.74) + .11 * bump,rear - 1.62 + .9 * slide + 1.35 * shove - .13 * bump,0,1.46 * phase(slide,0,.75) + .05 * shove,1 - .18 * slide - .15 * shove, .2 * bump);
            if (k === 1) hide(p);
          } else {
            const i = tail.indexOf(p), a = .105 + .13 * i / tail.length, k = f(a,a + .205);
            aboard(p,v, -.22 * (1 - k), (1.03 + (v.body?.position.y || 0)) * phase(k,0,.43) + .26 * Math.sin(Math.PI * k), rear + lerp(-1.45 - i * .7,.65,k),0,1.46 * phase(k,0,.48),1 - .28 * phase(k,0,.5),.3 * Math.sin(k * Math.PI));
            if (k === 1) hide(p);
          }
        }
        if (bunny && t > .57 && t < .75) {
          if (bunny.hush) { folk.place(bunny,0,0); bunny.act('shove',null); }
          aboard(bunny,v,.45,.85 + (v.body?.position.y || 0),rear + .86 - .48 * f(.57,.67) + .72 * pull,Math.PI,.55 * (1 - pull),.64);
        } else if (bunny && t >= .75 && !bunny.hush) hide(bunny);
        v.hop = -.045 * Math.sin(Math.PI * shove) - .048 * Math.sin(Math.PI * f(.8,.848)) + .046 * Math.sin(Math.PI * f(.848,.919));
        const q = go * go; root.position.set(lerp(start,20,q),0,lerp(11.85,12.8,go)); root.rotation.y = lerp(yaw,Math.PI / 2,go) - .18 * Math.sin(Math.PI * go); sp = go * 26;
      };
      step(0); await x.tween(riders.length >= 4 ? STREET.boardSec : STREET.boardShort, step, null);
    },
    frame(dt, x) { x.van?.animate?.(dt, { speed: sp, boost: sp > 5 }); },
    settle(x) { sp = 0; const v = x.van; if (v) { v.root.position.set(20,0,12.8); v.root.rotation.set(0,Math.PI / 2,0); v.hop = 0; v.window?.(false); v.doors.open(0); v.setLoad?.(0); v.seat?.(seat); } for (const id of [...team,'player']) { const p = x.folk.find(id); if (!p) continue; p.ride = null; p.done(); p.rest(); x.folk.duck(id); p.s = .01; } },
  };
}
