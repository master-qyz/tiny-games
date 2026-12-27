// 每条船上抛竿、搏鱼的机位：鱼在船头、侧面、船尾各看一眼，镜头不许钻进棚子、楼子里。--s=skiff,roadie --r=sunny
export default async ({ shot, step, ev, log, enter, opt, calm, expect, pilot }) => {
  const all = ['skiff', 'sunrunner', 'roadie', 'skimmer', 'mainstage', 'weightless'], ss = opt.s ? opt.s.split(',') : all; await enter({ r: opt.r ?? 'sunny', t: +(opt.t ?? 16.5), lv: 40, coin: 1e5, flags: ['ch2', 'ch3', 'ch4', 'ch5'], patch: { ship: ss[0], ships: all, shipMods: Object.fromEntries(all.flatMap((s) => ['fan', 'shen', 'cang', 'tai'].map((k) => [s + ':' + k, 4]))) } }); await calm(); await pilot(1);
  for (const s of ss) {
    await ev((s) => { const G = __game; G.progress.s.ship = s; const z = G.st.region.zones[0]; G.sail.place(z.x, z.z, 0.4); G.toSail(true); }, s); await step(0.6);
    for (const [n, a] of [['bow', 0], ['side', 1.6], ['stern', 3.0]]) {
      await ev((a) => { const G = __game; G.toCast(); G.angling.yaw = G.sail.s.yaw + a; G.angling.look?.(true); }, a); await step(1.2); if (n !== 'bow') await shot(`${s}-${n}-aim`, 2);
      await ev(() => { __H.fight(3); }); await step(3.4); await shot(`${s}-${n}`, 2);
      const m = await ev(() => { const G = __game, st = G.st, c = st.engine.camera, V = c.position.constructor, P = st.boat.object.worldToLocal(c.position.clone()), h = st.boat.object.worldToLocal(st.boat.head(new V())); return { 顶: +G.cam.deck.at(P.x, P.z).toFixed(1), 机位: [P.x, P.y, P.z].map((x) => +x.toFixed(1)), 头: [h.x, h.y, h.z].map((x) => +x.toFixed(1)), 还差: +G.cam.deck.lift(P, h).toFixed(2), kind: G.angling.phase }; }); log(s, n, m); expect(m.还差 < 0.6, `${s} ${n} 看得见人`);
      await ev(() => { __game.angling.drop(); __game.toSail(true); }); await step(0.4);
    }
  }
};
