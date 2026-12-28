// 灯会那晚的量数场面。写法见 base.js：run 在页面里跑，走完停住。走真的老街和真的演出，存档用 tools/pages/lamps.js 那份打完结局的
const fest = async ({ secs }) => { const V = __vr, at = (p) => import(/* @vite-ignore */ p); await (await at('/tools/pages/lamps.js')).outro(secs); V.warming = false; globalThis.__frame?.(2); };
const hung = async () => { const V = __vr, at = (p) => import(/* @vite-ignore */ p), [{ dress }, { ended }] = await Promise.all(['street', 'lamps'].map((f) => at(`/tools/pages/${f}.js`))); await dress(ended(10)); V.cur.close(true); V.cur.town.corner({ lamps: true, lit: Object.keys(V.state.d.lamps) }); V.fast(1); globalThis.__frame?.(2); };
export default [
  // 五档整条街，十只大灯绕着金猫停成一圈、刚变亮，满街彩纸，街坊全在欢呼：灯会里最贵的一刻
  { id: 'lamps.fest', kind: 'street', run: fest, arg: { secs: 14.4 } },
  // 灯会以后平常逛街：十盏都挂在街上
  { id: 'lamps.hung', kind: 'street', ref: true, run: hung },
];
