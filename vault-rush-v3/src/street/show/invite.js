// 凑齐一套以后，街坊把票送到猫老板手里。沿用街坊的双手定位，递到一半跳过也要还原两个人。
import * as THREE from 'three';
import { Kit, box, cyl, extrude, starPts } from '../../art/kit.js';
import { L } from '../../i18n.js';
import { INVITES } from '../../data/invite.js';
import { INVITE as T } from '../../data/tune/special.js';

/** 乐宫的星票、烫金请帖、厂里的信和带船锚的船票。正反两面合在一块画。 */
function paper(id, { ink, trim }) {
  const k = new Kit(), rect = (w, h, x, y, z, color, rz = 0) => k.add(box(w,h,.012,0),color,'matte',{ x,y,z,rz }),
    dot = (r, x, y, color) => k.add(cyl(r,r,.02,12,0),color,'satin',{ x,y,z:.045,rx:Math.PI / 2 });
  if (id === 'mansion' || id === 'mint') {
    rect(.88,.54,0,0,0,trim); rect(.82,.48,0,0,.012,ink);
    for (const sign of [-1,1]) rect(.46,.035,sign * .197,.105,.025,trim,sign * .53);
    dot(.11,0,-.035,id === 'mint' ? '#ed3828' : trim); dot(.052,0,-.035,'#b92113');
  } else {
    rect(1,.48,0,0,0,ink); rect(.92,.4,0,0,.012,trim);
    for (const y of [-.14,-.046,.046,.14]) rect(.026,.06,.24,y,.024,ink);
    if (id === 'casino') k.add(extrude(starPts(.203,.095),.023,0),ink,'satin',{ x:-.11,z:.025 });
    else { dot(.07,-.11,.105,ink); rect(.045,.26,-.11,0,.028,ink); for (const sign of [-1,1]) rect(.18,.05,-.11 + sign * .07,-.095,.029,ink,sign * .58); }
  }
  return k.mesh({ cast:false });
}

export default function invite(item) {
  const data = INVITES[item.id]; if (!data) return null; let from, to, ticket, who, pass = 0;
  return {
    id: 'invite:' + item.id, pri: T.pri, secs: T.walk + T.first + T.ask + T.hand + T.last, items: [item],
    async run(x) {
      const { folk, cam, audio, talk } = x, [cx,,cz] = T.shot.look, visitor = folk.find(data.who) || folk.find('bean'), boss = folk.find('player'); if (!visitor || !boss) return;
      who = visitor.id; const a = [cx - T.start,cz], b = [cx - T.gap,cz], carry = { up:T.up, out:T.out };
      cam.to(T.shot,T.pan); folk.place(boss,cx + T.gap,cz,-T.face); boss.act('idle'); folk.place(visitor,...a,Math.PI / 2); folk.near([who,'player']); folk.wield(who,null);
      from = new THREE.Group(); to = new THREE.Group(); ticket = paper(item.id,data); x.scene.add(ticket); // 小豆个子小，票往前送一点，别挡住眼睛。
      if (who === 'bean') ticket.scale.setScalar(T.small);
      visitor.carry(from,who === 'bean' ? { ...carry,out:T.reach } : carry);
      await x.on(visitor.walk(b,{ speed:T.speed,act:'hold',yaw:T.face,pts:[a,b] }),T.walk);
      const say = (id,i,t) => { talk.say(id,data.lines[i],data.lines[i],t); if (id === 'player' && talk.name) talk.name.textContent = L('猫老板','Boss Cat'); return x.wait(t); };
      audio.play('paperflip'); await say(who,0,T.first); await say('player',1,T.ask);
      boss.carry(to,{ ...carry,out:carry.out + .07 }); visitor.act('give',T.hand + .4); boss.act('give',T.hand + .5); audio.play('whoosh'); /* 两边都把手伸出来，票在中间换手 */ await x.tween(T.hand,(k) => { pass = k; });
      visitor.carry(null); boss.act('hold',null); visitor.act('proud',T.last); audio.play('stamp'); x.fx.emit('star',ticket.position,8); await say(who,2,T.last);
    },
    frame(dt,x) {
      if (!ticket) return; ticket.position.lerpVectors(from.position,to.position,pass); ticket.position.y += T.hop * Math.sin(Math.PI * pass);
      ticket.rotation.z = (pass - .5) * T.hop; ticket.rotation.y = (1 - 2 * pass) * T.face / 2;
    },
    settle(x) { if (!ticket) return; ticket.removeFromParent(); ticket.geometry.dispose(); ticket = null; x.folk.settle([who,'player'],!x.skipped); },
  };
}
