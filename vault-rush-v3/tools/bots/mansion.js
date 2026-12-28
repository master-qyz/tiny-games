// 豪宅司机：溜进主卧，看着锁盘外面那圈拧套娃柜，拧完推门上车。只看人看得见的：圈是绿的还是红的、还剩多长一截（norender 时这些网格照样每帧摆）。声音一概不听，静音也一样玩。
// 玩法从 run({ mansion:{ … } }) 里拿：
//   layers  开几层收手（默认 5）　slips 故意在吸气时按几次（默认 0）　push 真 = 到了直接整个推走（数字 = 开到第几层再推）
//   home    真 = 货送上车（默认真）　sprint 真 = 站在原地来回冲刺（量天色走多快）　margin 剩下的绿圈少于几秒就不起手（默认 .15）
import { DOLL } from '/src/data/tune.js';
const cfg = (body) => ({ layers: 5, slips: 0, push: 0, home: true, sprint: false, margin: 0.15, ...body.o.mansion });
const plug = (S) => S.mods.list.find((m) => m.id === 'place/mansion');

globalThis.__bots.register('mansion', {
  order: 5, when: (S) => !!S.api?.host,
  react(S, mem, dt, body) { // 量天色：贴着走廊来回冲
    if (!cfg(body).sprint) return null; mem.t = (mem.t || 0) + dt; const p = S.player.pos; mem.x ??= p.x; mem.dir ??= 1; if (Math.abs(p.x - mem.x) > 5) mem.dir = p.x > mem.x ? -1 : 1; return { move: { x: mem.dir, y: 0 }, run: true };
  },
  tasks(S, mem, body) {
    const o = cfg(body), H = S.api.host, P = S.player, out = [], V = S.grid.van; mem.slips ??= 0; mem.want ??= 0;
    const load = P.bag.length || P.held; const crate = H.st === 'gone' && plug(S).doll.p; if (crate && !crate.loaded && !P.held) { // 被扑一下柜子会自己滚出去三四米：滚着的时候跟着跑，停稳了再去接。名字里带位置，滚到新地方算新的一件事
      const still = Math.hypot(crate.vx || 0, crate.vz || 0) < 0.05, id = `${still ? 'regrab' : 'follow'}@${Math.round(crate.x * 2)},${Math.round(crate.z * 2)}`; return [{ id, score: 1e6, at: { x: crate.x, z: crate.z }, r: still ? 1.5 : 1.7, do: still ? 'tap' : 'stand', sec: still ? 2 : 0.1, until: () => !!P.held || (!still && Math.hypot(crate.vx || 0, crate.vz || 0) < 0.05) }];
    }
    if (H.st === 'gone' && P.held) return [{ id: 'cart', score: 1e6, at: { x: V.x, z: V.rear + 0.9 }, r: 0.8, wide: 0.82, do: 'stand', sec: 6, limit: 90, until: () => !P.held }];
    const left = H.layer < Math.min(5, o.layers) && H.asleep() && !(H.st === 'gone');
    if (left) {
      const at = [[-1.62, 0], [1.62, 0], [0, -1.62], [-1.15, -1.15], [1.15, -1.15]].map(([x, z]) => ({ x: H.x + x, z: H.z + z })).filter((q) => isFinite(body.dist(q.x, q.z))).map((q) => ({ ...q, s: open(S, q) * 6 + body.dist(q.x, q.z) })).sort((a, b) => a.s - b.s)[0];
      if (at) out.push({ id: 'doll', score: 1e5, play: (s, dt, b2) => turn(s, dt, b2, mem, o, at) });
    }
    if (o.home && load && !left) out.push({ id: 'home', score: 3e4, at: { x: V.x, z: V.rear + 0.9 }, r: 0.5, do: 'stand', sec: 6, limit: 90, until: () => !P.bag.length && !P.held }); return out;
  },
});

/** 这个站位，管家一圈走下来有几处能瞧见你（他看 6.5 米远）：挑瞧不见的那边站 */
function open(S, q) {
  const g = S.guards.list.find((k) => k.kind === 'butler' && k.way); if (!g) return 0; let n = 0; g.way.forEach((a, i) => { const b = g.way[(i + 1) % g.way.length], l = Math.hypot(b.x - a.x, b.z - a.z); for (let d = 0; d < l; d += 0.7) { const x = a.x + ((b.x - a.x) * d) / l, z = a.z + ((b.z - a.z) * d) / l; if (Math.hypot(x - q.x, z - q.z) < 7 && S.grid.los(x, z, q.x, q.z, 0)) n++; } }); return n;
}
/** 走到柜子边上，绿圈够长就按住，拧开一道松手 */
function turn(S, dt, body, mem, o, at) {
  const b = { move: { x: 0, y: 0 }, run: false, action: false, throw: false }, H = S.api.host, P = S.player.pos, near = Math.hypot(P.x - at.x, P.z - at.z) < 0.35 || (mem.there && Math.hypot(P.x - H.x, P.z - H.z) < 1.85);
  if (!near) { body.go(b, at.x, at.z, { near: 0.1 }); return b; } mem.there = true; body.mark.t = body.t; const W = plug(S).view, D = plug(S).doll;
  if (o.push && D.layer >= (o.push === true ? 0 : o.push) && D.canPush()) { b.throw = true; return b; }
  const green = W.arrow.visible, sweep = W.ring.geometry.drawRange.count / W.ring.geometry.index.count, left = green ? sweep * DOLL.out : 0, sec = DOLL.turn / S.mult.get('act'); // 绿圈剩多长 = 还能拧几秒
  if (D.st === 'turn') { b.action = true; mem.rest = 0; return b; } if (D.st !== 'idle') { mem.rest = 0; return b; } // 开了一道：松手；吓着了：等
  mem.rest = (mem.rest || 0) + dt; if (mem.rest < body.k.react) return b;
  if (mem.slips < o.slips) { if (W.palm.visible && W.ring.scale.x > 1.05) { b.action = true; mem.slips++; mem.rest = -0.6; } return b; } // 故意按错
  if (green && W.ring.scale.x <= 1.001 && left > sec + o.margin) { b.action = true; mem.rest = 0; } return b;
}
