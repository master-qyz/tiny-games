// 真主循环里的 Headliner 登场：--ids=gulliver,feedback --at=0.8,1.8,2.9,7 [--talk=1 先把开场对话走完]。冒号写法里逗号换成分号
export default async ({ shot, step, ev, log, enter, talk, calm, expect, opt }) => {
  let r = '';
  for (const id of (opt.ids ?? 'gulliver').split(',')) {
    const sp = await ev(async (id) => { const { SPECIES_MAP } = await import('/src/data/species/index.ts'), s = SPECIES_MAP.get(id); return s && { r: s.regions[0] }; }, id); if (!expect(!!sp, '有 ' + id)) continue;
    if (sp.r !== r) { r = sp.r; await enter({ r, t: { hush: 4.6, neon: 22.5, voltage: 12 }[r] ?? 9.5, lv: 52, flags: ['ch2', 'ch3', 'ch4', 'ch5', 'ch6', 'ch7', 'ch8', 'ch9', 'sky_open', 'seen:first_lord_sign', 'seen:lord_intro_' + id], patch: { unlocked: ['sunny', r], ship: 'roadie', ships: ['skiff', 'roadie'] } }); await step(0.5); await calm(); }
    await ev(async (id) => { const G = __game, { bot, makeFish } = await import('/src/sim/fight/index.ts'), { SPECIES_MAP } = await import('/src/data/species/index.ts'), { Rng } = await import('/src/core/rng.ts'); __H.quiet(); G.angling.drop(); let cur = null, f = null; G.autoplay = (sim) => { if (sim !== cur) { cur = sim; f = bot(2, 9); } const s = sim.state; s.line.hp = s.line.hpMax; return f(s, sim.ctx); }; const z = G.st.region.zones.at(-1); G.sail.place(z.x, z.z, 0); G.fightFrom(() => G.angling.start(makeFish(SPECIES_MAP.get(id), new Rng(5), { region: G.st.region.id, mood: null }), { skipBite: true })); }, id);
    if (opt.talk) await talk(0, 40); for (let i = 0; i < 60 && !(await ev(() => __game.angling.dress?.entering)); i++) { await step(0.05); await ev(() => { if (__game.ui.modal) __H.quiet(); }); }
    if (!expect(await ev(() => !!__game.angling.dress?.entering), id + ' 登场')) continue; let t = 0;
    for (const a of (opt.at ?? '0.8,1.8,2.9,7').split(',')) { await step(+a - t); t = +a; await shot(`${id}-${a}`); log(id, a, await ev(() => { const s = __game.angling.sim?.state, c = __game.angling.dress?.cam; return { phase: s?.phase, move: s?.move?.def.name, w: c && +c.w.toFixed(2), fov: c?.fov && +c.fov.toFixed(0), awe: +__game.angling.awe.toFixed(1), calls: __game.st.engine.renderer.info.render.calls }; })); }
    await ev(() => { __game.angling.drop(); __game.toSail(true); });
  }
};
