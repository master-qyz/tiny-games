// 片尾画面：斗笠船、鱼从云里游过、字幕走完
export default async ({ enter, ev, step, shot, until, calm, expect }) => {
  await enter({ r: 'skysea', t: 17.2, lv: 60, flags: ['ch2', 'ch3', 'ch4', 'ch5', 'ch6', 'ch7', 'ch8', 'ch9', 'sky_open', 'home_north', 'ending', 'seen:ending_roll', 'hj_saved', 'hj_home'] }); await calm();
  await ev(async () => { const { SPECIES_MAP } = await import('/src/data/species/index.ts'); let i = 0; for (const k of SPECIES_MAP.keys()) if (i++ % 5 === 0) __game.progress.s.dex[k] = { n: 1 }; for (const k of ['atlas', 'crescendo', 'gulliver', 'sardine']) __game.progress.s.dex[k] = { n: 1 }; __game.st.env.setWeather('clear'); __game.st.sky.settle(); void __game.finale(); });
  await step(3); await shot('hat1'); await step(3); await shot('hat2'); await step(9); await shot('roll1'); await step(14); await shot('roll2'); await step(16); await shot('roll3'); expect((await until(() => __game.mode === 'sail', 90)) >= 0, '片尾放完回到海上'); await step(2); await shot('after');
};
