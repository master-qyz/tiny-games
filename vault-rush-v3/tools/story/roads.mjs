// 口袋在路上的本事：喝彩、没来过、少而精、让一让、拖斗。跑法：node tools/bot-story.mjs roads --v（或单写 trailer-last / road-ole / road-ghost / road-few / road-through / road-all）
// 都直接进撤离关：假行动按格子塞好货，再把口袋换成要试的那一套
import { enter } from '../bot-escape.mjs';

/** 进撤离关。box = 几成的货放在拖斗里 */
const go = (c, o, box = 0) => c.page.evaluate(async ({ src, o, box }) => {
  globalThis.__enter = (0, eval)(`(${src})`); const V = globalThis.__vr, G = V, fake = V.fakeRun; if (box) V.fakeRun = function (...a) { const run = fake.apply(this, a), n = Math.round(run.cargo.length * (1 - box)); run.cargo.forEach((x, i) => { if (i >= n) x.box = 'trailer'; }); return run; };
  try { await globalThis.__enter({ place: 'savings', seed: 7, gear: 'fair', ...o }); } finally { V.fakeRun = fake; } const E = G.cur; return { mods: E.mods.list.map((m) => m.id), lead: E.lead, hw: E.van.hw, hl: E.van.hl, nitro: E.van.nitroMax, near: E.run.stats.nearBonus, tail: E.van.tail };
}, { src: String(enter), o, box });
/** 开完一整趟，回来报逃没逃掉、有没有报错 */
const drive = (c, skill = 'normal', seed = 3) => c.page.evaluate(({ skill, seed }) => { const V = globalThis.__vr, r = globalThis.__bots.run({ skill: 'normal', road: skill, seed, max: 140, only: ['road'], each: () => !!V._res }), run = V.cur.run; V.input.bot = null; return { ok: !!run.escaped, why: V.cur.loseKind || '', errors: r.errors, lost: +(run.lost / V.cur.gross).toFixed(2), t: +V.cur.t.toFixed(0) }; }, { skill, seed });
/** 等警察到，再把一辆警车摆在车尾后面几米 */
const COP = `const V = __vr, E = V.cur, van = E.van, b = (V.input.bot = { move: { x: 0, y: 0 }, action: false, throw: false, tool: false }); V.fast(60, () => { van.hp = van.maxHp; van.inv = 1; return E.police.list.some((p) => p.mode !== 'wreck' && p.mode !== 'parked') && E.t > 14; }); const cop = E.police.list.find((p) => p.mode !== 'wreck' && p.mode !== 'parked');`;

export default [
  {
    id: 'trailer-last', async run(c) { // 剩 1 点车况去撞护栏：拖斗替你挡一下，第二下才真的没了
      const a = await go(c, { kit: 'trailer,jack', load: 0.8 }, 0.5); c.say(JSON.stringify(a)); c.ok(a.mods.includes('road/trailer') && Math.abs(a.tail - 3.1) < 0.05, `装上了拖斗，车尾多伸 ${a.tail} 米`);
      const f = await c.look(() => {
        const V = globalThis.__vr, E = V.cur, T = E.mods.list.find((m) => m.id === 'road/trailer'), t = T.tow, o = { gap: [], swing: 0, off: 0 }; V.input.bot = { move: { x: 0, y: 0 }, action: false, throw: false, tool: false }; E.van.inv = 99; V.fast(5); // 先让它开出巷子
        for (let i = 0; i < 480; i++) { V.input.bot.move.x = Math.sin(i / 25); E.van.hp = E.van.maxHp; V.step(1 / 30); const d = Math.hypot(E.van.s - t.s, E.van.x - t.x) - E.van.hl - t.hl; o.gap.push(d); o.swing = Math.max(o.swing, Math.abs(t.swing)); if (Math.abs(t.x) + t.hw > E.track.half(t.s) + E.margin(t.s, Math.sign(t.x)) + 0.35) o.off++; } o.near = o.gap.filter((d) => d < 0.2).length; o.gap.sort((x, y) => x - y); o.min = +o.gap[4].toFixed(2); o.max = +Math.max(...o.gap).toFixed(2); delete o.gap; o.deg = +((o.swing * 180) / Math.PI).toFixed(1); return o;
      }); c.say(JSON.stringify(f)); c.ok(f.min > 0.2 && f.near <= 4 && f.max < 0.75, `十六秒左右乱打方向，拖杆一直接着（离车尾 ${f.min}～${f.max} 米；面包车撞停的那一帧不算，共 ${f.near} 帧）`); c.ok(f.deg <= 14.01, `甩尾最多 ${f.deg} 度`); c.ok(!f.off, '没扎进护栏');
      const r = await c.page.evaluate(`(() => { ${COP} const T = E.mods.list.find((m) => m.id === 'road/trailer'), o = { worth: T.worth, half: E.gross, cop: !!cop, hp0: cop?.hp }; van.inv = 0; const l0 = E.run.lost; if (cop) { for (const p of E.police.list) if (p !== cop) p.s -= 200; cop.s = van.s - 8.5; cop.x = van.x; cop.mode = 'tail'; cop.v = van.v; }
        van.hp = 1; E.crash({ dmg: 60, loss: 0, shake: 0, at: [van.s, van.x, 1], side: 1, what: 'rail' }); o.over = !!E.over; o.hp = +(van.hp / van.maxHp).toFixed(2); o.lost = Math.round(E.run.lost - l0); o.hp1 = cop?.hp; o.tail = van.tail; o.wreck = T.tow.mode; V.fast(3, () => { van.inv = 1; }); o.rolled = +(van.s - T.tow.s).toFixed(0); o.y = +T.tow.y.toFixed(2);
        van.inv = 0; van.hp = 1; E.crash({ dmg: 60, loss: 0, shake: 0, at: [van.s, van.x, 1], side: 1, what: 'rail' }); o.dead = !!E.over; o.why = E.loseKind; return o; })()`); c.say(JSON.stringify(r));
      c.ok(!r.over && r.hp === 0.35, `头一下没报废，车况回到 ${r.hp}`); c.ok(Math.abs(r.lost - r.worth) <= 1 && r.worth > r.half * 0.3, `斗里的货全没了：${r.lost}`); c.ok(r.wreck === 'wreck' && r.tail === 0 && r.rolled > 10, `斗脱钩翻滚，落后 ${r.rolled} 米`); c.ok(!r.cop || r.hp1 <= r.hp0 - 3, `后面的警车挨了 ${r.hp0 - r.hp1} 点`); c.ok(r.dead && r.why, '第二下才真的报废');
    },
  },
  {
    id: 'trailer-road', async run(c) { // 真开几趟：带着拖斗也逃得掉，不报错
      let n = 0; const R = []; for (const seed of c.seeds) { await go(c, { kit: 'trailer,jack', load: 0.8, seed: seed * 91 }, 0.5); const r = await drive(c, 'good', seed); R.push(`${r.ok ? '逃掉' : r.why} 掉 ${r.lost} ${r.t} 秒`); if (r.ok) n++; c.ok(!r.errors.length, '没报错' + r.errors.slice(0, 2).join('|')); } c.say(R.join('；')); c.ok(n >= Math.ceil(c.seeds.length / 2), `带着拖斗 ${n}/${c.seeds.length} 趟逃掉`);
    },
  },
  {
    id: 'road-ole', async run(c) {
      const a = await go(c, { kit: 'cape,ticker' }), z = await go(c, { kit: '' }); c.ok(Math.abs(a.near / z.near - 2) < 0.01, `擦车奖金 ×${(a.near / z.near).toFixed(2)}`); await go(c, { kit: 'cape,ticker' });
      const r = await c.look(() => { const V = globalThis.__vr, E = V.cur; V.fast(5, () => { E.van.hp = E.van.maxHp; }); const m = E.mods.list.find((x) => x.id === 'road/ole'); E.mods.emit?.('near', 1); if (!m.n) m.near(1); return m.n; }); c.ok(r > 0, '擦车有人喊 Olé'); const d = await drive(c); c.ok(!d.errors.length, `整趟没报错（${d.ok ? '逃掉' : d.why}）`);
    },
  },
  {
    id: 'road-ghost', async run(c) {
      const first = async (kit) => { const a = await go(c, { kit, stars: 4, ch: 6 }); return { lead: a.lead, t: await c.look(() => { const V = globalThis.__vr, E = V.cur; let t = 0; globalThis.__bots.run({ skill: 'normal', road: 'good', seed: 3, max: 60, only: ['road'], each: () => { E.van.hp = E.van.maxHp; if (!t && E.police.active) t = E.t; return !!t; } }); V.input.bot = null; return +t.toFixed(1); }) }; }; // 要有人开：撞停了车速是 0，“晚几秒”按车速折成米就不准
      const a = await first(''), b = await first('paws,steth'), h = await first('paws,steth,horn'); c.say(JSON.stringify({ 空: a, 静: b, 静加喇叭: h })); c.ok(b.t - a.t > 7 && b.t - a.t < 9, `警察晚到 ${(b.t - a.t).toFixed(1)} 秒`); c.ok(h.lead === 2, '和大喇叭一起：早 10 晚 8，剩早 2 秒');
    },
  },
  {
    id: 'road-few', async run(c) {
      const z = await go(c, { kit: '' }), a = await go(c, { kit: 'loupe,roadster' }); c.say(JSON.stringify({ 空: z, 精: a })); c.ok(a.mods.includes('road/few'), '亮了少而精'); c.ok(a.hw < z.hw - 0.08, `车身窄了 ${((z.hw - a.hw) * 200).toFixed(0)} 厘米`); c.ok(a.nitro > z.nitro, `多一罐氮气（${z.nitro} → ${a.nitro}）`);
      const d = await drive(c); c.ok(!d.errors.length, `整趟没报错（${d.ok ? '逃掉' : d.why}）`);
    },
  },
  {
    id: 'road-through', async run(c) { // 警车从侧面撞过来：飞的是它
      const one = async (kit) => { await go(c, { kit, stars: 4, ch: 6 }); return c.page.evaluate(`(() => { ${COP} if (!cop) return { none: 1 }; const o = { n: 0 }; for (let k = 0; k < 12 && !o.hit; k++) { // 路上乱，它可能先撞上别的车：没撞到我就重摆一次
        for (const p of E.police.list) if (p !== cop) p.s -= 200; V.fast(0.5, () => { van.inv = 1; }); if (cop.mode === 'wreck') break; van.hp = van.maxHp; van.inv = 0; const c0 = (cop.hp = 4), r0 = E.count.rams || 0; cop.duty = null; cop.s = van.s; cop.v = van.v; cop.x = van.x + van.hw + cop.hw + 0.8; cop.vx = -11; cop.mode = 'ram'; cop.hit = 0; cop.yaw = van.yaw;
        V.fast(0.6, () => { cop.s = van.s; return (E.count.rams || 0) > r0; }); if ((E.count.rams || 0) === r0) continue; Object.assign(o, { hit: 1, me: +(van.maxHp - van.hp).toFixed(1), it: c0 - cop.hp, fly: +cop.vx.toFixed(1), shove: +van.vx.toFixed(2), n: E.mods.list.find((m) => m.id === 'road/through')?.n }); } V.input.bot = null; return o; })()`); };
      const z = await one(''), a = await one('jack,twin,trailer'); c.say(JSON.stringify({ 空: z, 让一让: a })); c.ok(a.n > 0, '撞上的时候本事用上了'); c.ok(a.me < z.me * 0.75 || a.me === 0, `我挨 ${a.me}，原来 ${z.me}`); c.ok(a.it > z.it, `警车挨 ${a.it}，原来 ${z.it}`);
      const d = await drive(c); c.ok(!d.errors.length, `整趟没报错（${d.ok ? '逃掉' : d.why}）`);
    },
  },
];
