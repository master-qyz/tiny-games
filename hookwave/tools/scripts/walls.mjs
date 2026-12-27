// 验收墙：每片海四张——航行、搏鱼、港口、夜景。机位、时辰、天气、鱼、随机种子都写死，前后两版能一张对一张地比。
//   node tools/play.mjs walls [--r=sunny,neon] [--only=sail,night] [--q=mid] [--w=1180 --h=820] [--bare=1 不带界面] [--frames=16] [--out=.shots/walls]
// 拼成一张看：python3 tools/sheet.py .shots/walls/wall.png 4 .shots/walls/*-{sail,fight,harbor,night}.png
const SEAS = { // [白天时辰, 白天天气, 夜里时辰, 夜里天气, 鱼]。鱼都是当地四五级、能跃出水面或露背的
  sunny: [10, 'clear', 21.5, 'clear', 'yellowfin'], stacks: [9.5, 'clear', 21.5, 'clear', 'hurdlemullet'], ember: [17.6, 'clear', 21, 'ash', 'sailfish'], rustwater: [16.8, 'clear', 23, 'mist', 'barracuda'], voltage: [14, 'storm', 22, 'storm', 'gianttrevally'],
  neon: [19.2, 'clear', 23, 'clear', 'opah'], aurora: [11, 'clear', 22, 'aurora', 'arcticchar'], hush: [5.2, 'still', 0.5, 'still', 'patchwork'], skysea: [17.4, 'clear', 22, 'clear', 'glider'],
};
export default async ({ ev, step, shot, until, log, enter, travel, calm, turn, pilot, opt, expect, page }) => {
  opt.plain = '1'; opt.frames ??= 16; const rs = (opt.r ?? Object.keys(SEAS).join()).split(','), want = (k) => !opt.only || opt.only.split(',').includes(k), flags = ['ch2', 'ch3', 'ch4', 'ch5', 'ch6', 'ch7', 'ch8', 'ch9', 'sky_open', 'home_north'];
  await enter({ r: rs[0], t: SEAS[rs[0]][0], lv: 40, coin: 52000, seed: 7, flags, patch: { unlocked: Object.keys(SEAS), ship: opt.ship ?? 'sunrunner', ships: ['skiff', 'sunrunner', 'roadie'], home: { market: 3, workshop: 3, boatyard: 3, museum: 3, aquarium: 3, smokehouse: 3, beacon: 3, juicebar: 3, studio: 3, tourpier: 3 } } });
  await ev(() => { __game.story.mute = true; }); if (opt.bare) await page.addStyleTag({ content: '#ui{visibility:hidden!important}' });
  const sky = (t, wx) => ev(([t, wx]) => { const G = __game; G.st.env.setTime(t); G.st.env.setWeather(wx, 0); G.st.sky.settle(); }, [t, wx]);
  /** 同一处外海：离主港 95 米，船头斜对着岛，两者都在画面里 */
  const post = () => ev(() => { const G = __game, h = G.st.land.harbors[0], o = G.offing(h?.id, 95); if (G.mode === 'harbor') G.harbor.leave(); G.angling.drop(); G.sail.place(o.x, o.z, o.yaw + 0.42); G.toSail(true); G.cam.snap(); });
  const boat = async () => { await post(); await page.keyboard.down('KeyW'); await step(2.6); await page.keyboard.up('KeyW'); await calm(); await step(0.6); };
  for (const [i, r] of rs.entries()) {
    const [t, wx, tn, wn, sp] = SEAS[r]; if (i) { await turn(); await travel(r); } await step(1);
    if (want('sail')) { await sky(t, wx); await boat(); await shot(r + '-sail'); }
    if (want('fight')) {
      await sky(t, wx); await post(); const got = await ev(async ({ sp, r }) => { const G = __game, { makeFish } = await import('/src/sim/fight/index.ts'), { SPECIES_MAP, SPECIES } = await import('/src/data/species/index.ts'), { Rng } = await import('/src/core/rng.ts'), s = SPECIES_MAP.get(sp) ?? SPECIES.find((x) => x.regions.includes(r) && x.tier === 5); G.toCast(); G.angling.start(makeFish(s, new Rng(7), { region: r, mood: null }), { skipBite: true }); return s.id; }, { sp, r });
      await pilot(1); await step(5); /* 等它正使着招、离船不远不近，提示盘与特效都在 */ const at = await until(() => { const s = __game.angling.sim?.state; return !s || (s.move?.phase === 'act' && s.fish.y > -4); }, 25); log(r, got, '等招', at); expect(await ev(() => __game.angling.fighting), r + ' 还在搏鱼'); await shot(r + '-fight'); await ev(() => { __game.autoplay = null; __game.angling.drop(); __game.toSail(true); });
    }
    if (want('harbor')) { await sky(t, wx); const h = await ev(() => { const h = __game.st.land.harbors[0]; if (h) __game.enterHarbor(h.id, true); return h?.id; }); if (expect(!!h, r + ' 有港口')) { await step(1); await calm(); await sky(t, wx); await step(1); await shot(r + '-harbor'); } }
    if (want('night')) { await sky(tn, wn); await boat(); await shot(r + '-night'); log(r, await ev(() => { const I = __game.st.engine.renderer.info; return { 程序: I.programs?.length, 纹理: I.memory.textures, 几何: I.memory.geometries }; })); }
  }
};
