// 最后六件老物件最忙的几刻，和四样摆设、两辆庙会的车都在的老街。写法见 base.js。
// 后三家银行里：每家先拍一张没有老物件的（relic3.none.<银行>），站位、保安、房间一模一样，两个一减就是老物件多花的，上限 3 次绘制。
import STREET from './street.js';

const peak = async ({ place, relic = null, act }) => {
  const V = __vr; V.finishHeist = V.finishEscape = () => {}; const [card, opt] = V._force({ place, tier: 1, ch: 7, gear: 'max', seed: 5 }); opt.force.relic = relic ? { id: relic, night: 3 } : null; await V.startRun(card, opt); V.fast(4);
  const S = V.cur, P = S.player, G = S.grid, F = G.front, vf = G.distField(G.van.x, G.van.rear + 1.4), hold = () => { P.inv = 1; P.hearts = 99; }, idle = { move: { x: 0, y: 0 }, run: false, action: false }, R = S.mods.list.find((m) => m.id.startsWith('relic/')); let X = F.x, Z = F.z + 3, bs = 1e9;
  for (let z = F.z + 2; z < F.z + 10; z += .5) for (let x = F.x - 6; x <= F.x + 6; x += .5) { if (S.areas.at(x, z)?.lid || !(G.dist(vf, x, z) < 1e4) || !G.los(x, z, x, z + .01, 1.6)) continue; const s = Math.hypot(x - F.x, z - F.z - 4); if (s < bs) { bs = s; X = x; Z = z; } } const at = () => { P.pos.x = X; P.pos.z = Z; };
  S.time = .05; V.fast(20, hold); for (const id in S.api.rooms?.names) S.api.rooms.open(id, 'bell'); V.fast(3, hold); at();
  if (R) { const o = R.p || R.L; if (R.p) { R.p.x = X; R.p.z = Z + 1.3; R.p.vx = R.p.vz = 0; } else S.items.place(o.h, (o.x = X + .7), .02, (o.z = Z), 0); V.input.bot = idle; V.fast(.2, () => { hold(); at(); }); S.api.relic.pick(); V.fast(.5, hold); if (!R.held) throw new Error('没拿起来 ' + relic); if (act === 'oil') { for (let i = 0; i < 12; i++) { R.p.x = X + Math.cos(i * 2.4) * Math.sqrt(i) * .8; R.p.z = Z + Math.sin(i * 2.4) * Math.sqrt(i) * .8; R._leak?.(); } R.p.x = X; R.p.z = Z + 1.3; } }
  // 四个保安摆成一样的站位再量：谁走到镜头里谁没走到，一个就差两万三角
  const put = () => { at(); const L = S.guards.list.filter((g) => g.state !== 'gone'); while (L.length < 4) L.push(S.guards.spawn('guard', X, Z - 3, { state: 'chase' })); L.forEach((g, i) => { g.x = X - 3 + (i % 4) * 2; g.z = Z - 3 - (i >> 2); g.stun = 0; g.state = 'recover'; g.t = 0; }); return L; }; put(); V.fast(.1, hold);
  if (R) { if (act === 'song') R._sing(); if (act === 'chord') R.bump(4); if (act === 'whip') R._whip(1); if (act === 'rock') { S.heavy.letGo(); V.fast(.2, hold); } if (act === 'bite') R._me(); V.fast(.1, hold); } put(); P.inv = 0; P.ch.root.visible = true; V.input.bot = null; V.engine.trauma = 0; at(); for (let i = 0; i < 40; i++) S.cam.update(1 / 30);
};
/** 街上那一套照搬 street.js 的，只多摆四样搬回来的 */
const src = String(STREET.find((s) => s.id === 'street.worst').run), more = src.replace('S.build = build.map', "for (const id of ['piano', 'tumbler', 'dragon', 'goose']) S.plaza[id] = { at: 0, on: 1 }; S.build = build.map"); if (more === src) throw new Error('scenes/street.js 改过了，这里跟着改'); const street = (0, eval)(`(${more})`);
const row = (place, relic, act) => ({ id: relic ? `relic3.${relic}` : `relic3.none.${place}`, kind: 'peak', run: peak, arg: { place, relic, act } });
export default [
  row('central'), row('central', 'jukebox', 'song'), row('central', 'engine', 'oil'), row('museum'), row('museum', 'piano', 'chord'), row('museum', 'tumbler', 'rock'), row('reserve'), row('reserve', 'dragon', 'whip'), row('reserve', 'goose', 'bite'),
  { id: 'street.float', kind: 'street', run: street, arg: { tier: 5, rig: 'float' } }, { id: 'street.boat', kind: 'street', run: street, arg: { tier: 5, rig: 'boat' } }, { id: 'street.plaza4', kind: 'street', run: street, arg: { tier: 5 } },
];
