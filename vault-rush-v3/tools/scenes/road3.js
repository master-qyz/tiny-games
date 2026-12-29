// 第三幕和小活二最费的画面。写法见 base.js；run 在页面里跑，走完停在那一刻。
//   road.cat   警车到齐，猫爪刚拍下去；road.catgate 街口：全街的人、提灯、花车横过来；special.zero.case 站在金圈里擦地，两个巡逻在屋里
const road = async ({ secs, gate = 0 }) => {
  const V = __vr; V.finishHeist = V.finishEscape = () => {}; await import('/tools/bots/core.js'); await import('/tools/bots/road3.js'); await globalThis.__road3.enter({ what: 'act3', seed: 2, minis: 3 }); const E = V.cur, P = globalThis.__road3.mod('big/catpaw');
  globalThis.__bots.run({ skill: 'normal', road: 'good', seed: 3, max: 160, only: ['road3'], each: () => { E.van.hp = E.van.maxHp; return gate ? E.fin.on && E.van.s > E.fin.A - gate : E.t > secs && P.phase === 'stay' && E.police.near >= 2; } }); V.input.bot = null;
};
const casing = async () => {
  const V = __vr; await import('/tools/bots/core.js'); await import('/tools/bots/road3.js'); let hit = 0; await globalThis.__road3.casing({ seed: 1, each: () => { const A = globalThis.__road3.mod('finale/scout'); if (!hit && A._bon && A.mop > .9) { hit = 1; V._res = 1; } } }); V.finishHeist = V.finishEscape = () => {}; V.input.bot = null;
};
export default [
  { id: 'road.cat', kind: 'escape', run: road, arg: { secs: 16 } }, { id: 'road.catgate', kind: 'escape', run: road, arg: { gate: 30 } },
  { id: 'special.zero.case', kind: 'special', run: casing },
];
