// 特殊卡：凑齐一套开一处、每三单银行来一张、没得手不收走；头一回得手带回吸尘器和退休老虎。跑法（文件里每个剧本名也能单独写）：
//   node tools/bot-story.mjs card-nine --v              九单银行，三张卡；只走结算，不进银行，几秒钟
//   node tools/bot-story.mjs card-play --v --jobs=3      同一件事，九单都真打（默认先打三单；一单约 20 秒）
//   node tools/bot-story.mjs card-home,card-page,card-look --v --shots=目录 [--view=ip13] [--lang=en]   带画面：回街那段演出、行动页的特殊案卷
/** 放开还没登记“做好”的那几样，剧本完了原样放回去（一页要接着跑别的剧本） */
const OPEN = async () => { const { SOON } = await import('/src/data/ready.js'), re = /^(place:(casino|mansion)|plaza:(tiger|bed)|(kit|relic|shop):)/; globalThis.__soon = [...SOON]; for (const k of __soon) if (re.test(k)) SOON.delete(k); };
const SHUT = async () => { const { SOON } = await import('/src/data/ready.js'); for (const k of globalThis.__soon || []) SOON.add(k); };
/** 第二章、草台班子只差大炮的一份存档；顺手在页面里放一个“打完一单”的工具：不进银行，直接按给的结果走真结算 */
const SAVE = async (edit) => {
  const V = globalThis.__vr, [{ fresh }, { createRun }, { ensure }] = await Promise.all([import('/src/game/fresh.js'), import('/src/game/run.js'), import('/src/game/night.js')]), d = fresh(5); Object.assign(d.stat, { runs: 12, wins: 11 }); d.seed = 77; d.look.gift = 2; d.cash = 4e4; d.story.ch = 2; d.story.got.coin = 9; d.street.tier = 1; Object.assign(d.street.shops, { noodle: 2, tea: 1, barber: 1, grocer: 1 }); d.street.plaza = { lamp: { at: 0, on: 6 }, grill: { at: 0, on: 8 } }; d.relics.home = { pot: 5, parrot: 9 }; for (const p of ['corner', 'savings']) d.places[p] = { runs: 5, wins: 5, best: 6000, jack: 1 };
  if (edit) (0, eval)(`(${edit})`)(d); V.state._swap(d);
  const C = globalThis.__card = {
    cards: () => ensure(V.state.d), sp: () => JSON.parse(JSON.stringify(V.state.d.special)), kinds: () => C.cards().map((c) => c.place + ':' + c.kind),
    make(kind, { how = 'door', relic = null, n = 8 } = {}) { const card = C.cards().find((c) => c.kind === kind); if (!card) return null; const r = createRun(V.state.d, card, relic ? { force: { relic: { id: relic, night: 2 } } } : {}); V.state.depart(r); for (let i = 0; i < n; i++) r.cargo.push({ type: 'gold', name: '金条', n: 1, value: 900, slots: 1 }); r.loadRatio = 0.6; r.used = 70; r.roadSecs = 50; if (r.relic) r.relic.state = 'van'; r.how = how; r.escaped = how === 'door'; r.busted = how === 'busted'; r.quit = how === 'quit'; return r; },
    job(kind, o) { const r = C.make(kind, o); if (!r) return null; V.state.settle(r); return { place: r.place.id, sp: C.sp(), show: V.state.d.street.show.map((x) => x.k + ':' + x.id), kinds: C.kinds() }; },
  }; return C.kinds();
};
const job = (c, kind, o) => c.page.evaluate(([k, o]) => globalThis.__card.job(k, o), [kind, o]), show = (x) => x && `${x.place} → 手里 ${x.sp.card || '没有'}，数到 ${x.sp.n}，今晚 ${x.kinds.join(' ')}`;
/** 真的打一单银行：人在里面搬、车在路上开，收尾走游戏自己的路 */
const PLAY = async (skill) => {
  const V = globalThis.__vr, wait = async (f, n = 6000) => { for (let i = 0; i < n && !f(); i++) { V.step(1 / 30); if (i % 20 === 0) await new Promise((r) => setTimeout(r, 0)); } return !!f(); }, card = __card.cards().find((c) => c.kind === 'bank'), out = { place: card.place, err: [] };
  const go = V.startRun(card); await wait(() => V.name === 'heist' && !V.switching && V.cur.phase === 'play', 1500); await go; const run = V.cur.run; out.err.push(...__bots.run({ skill, max: 200 }).errors); if (V.name === 'heist' && !V.switching) V.finishHeist(run); await wait(() => V.name !== 'heist' && !V.switching);
  if (V.name === 'escape') { out.err.push(...__bots.run({ skill, max: 240 }).errors); await wait(() => V.name !== 'escape', 300); if (V.name === 'escape' && !V.switching) V.finishEscape(run); } await wait(() => V.name === 'street' && !V.switching); return { ...out, n: run.cargo.length, used: Math.round(run.used), road: Math.round(run.roadSecs || 0), escaped: !!run.escaped, sp: __card.sp(), kinds: __card.kinds(), shop: document.querySelector('.stamp.gold') ? 1 : 0 };
};
/** 回街演出：慢慢演，演到 [哪段, 第几秒] 就停下来 */
const UNTIL = async ([id, t]) => { const V = globalThis.__vr; for (let i = 0; i < 2400; i++) { const S = V.cur, R = S?.runner; if (V.name === 'street' && !V.switching && R?.now && R.id === id && R.now.x.t >= t) return true; if (V.name === 'street' && S?.ticket && !R?.busy) { S.paid = true; S._closeTicket(); S._rest(); } V.step(1 / 30); if (i % 6 === 5) await new Promise((r) => setTimeout(r, 0)); } return `没演到 ${id}：${V.cur?.runner?.id} ${V.cur?.mode}`; };
/** 剩下的演完，停在新道具那张大卡上，还它写的字；没有大卡就还空 */
const CARD = async () => { const V = globalThis.__vr; for (let i = 0; i < 1500 && !(V.cur.mode === 'free' && document.querySelector('.modal.unlock')); i++) { V.step(1 / 30); if (i % 6 === 5) await new Promise((r) => setTimeout(r, 0)); if (V.cur.mode === 'free' && !V.cur.cards?.length && !document.querySelector('.modal.unlock')) break; } for (let i = 0; i < 20; i++) { V.step(1 / 30); await new Promise((r) => setTimeout(r, 0)); } return document.querySelector('.modal.unlock')?.textContent || ''; };
/** 排片表里有没有吸尘器那段；没有就按需求单里写的位置补上（返回补没补） */
const SLOT = async () => { const S = globalThis.__vr.cur, { SHOWS } = await import('/src/street/show/index.js'), s = S.rest; if (!s || s.some((x) => x.id === 'vacuum')) return false; const p = SHOWS.present(S.home); if (p) s.splice(s.findIndex((x) => x.pri > p.pri), 0, p); return !!p; };

const guard = (fn) => async (c) => { await c.page.evaluate(OPEN); try { await fn(c); } finally { await c.page.evaluate(SHUT); } };
export default [
  {
    id: 'card-nine', bots: ['street'], run: guard(async (c) => {
      const a = await c.page.evaluate(SAVE, null); c.ok(!a.some((x) => x.endsWith(':special')), `草台班子还差一件：今晚 ${a.join(' ')}，没有特殊卡`);
      const b = await job(c, 'bank', { relic: 'cannon' }); c.say(show(b)); c.ok(b.sp.card === 'casino' && b.sp.open.join() === 'casino' && b.kinds.includes('casino:special'), '大炮搬回家、凑齐一套：下一单就能去吞金乐宫'); c.ok(b.show.includes('set:band'), '排上了草台班子拼起来那段');
      const s0 = b.sp.seed, f = await job(c, 'special', { how: 'busted' }); c.say(show(f)); c.ok(f.sp.card === 'casino' && f.sp.seed === s0 && !f.sp.done.casino, '头一回被抓：卡还在，还是同一晚');
      const e = await job(c, 'special', { n: 0 }); c.ok(e.sp.card === 'casino' && !e.sp.done.casino && !e.show.includes('plaza:tiger'), '头一回空车回来：也不算去过，卡还在'); const q = await job(c, 'special', { how: 'quit' }); c.ok(q.sp.card === 'casino' && q.sp.seed === s0, '半路退出：什么都没动');
      const w = await job(c, 'special', {}); c.say(show(w)); const own = await c.look(async () => { const K = await import('/src/game/kit.js'), { d } = globalThis.__vr.state; return { items: K.owned(d).items, tiger: d.street.plaza.tiger }; }); c.ok(w.sp.done.casino === 1 && w.sp.card === null, '第一次得手：卡用掉了'); c.ok(own.items.includes('vacuum') && own.tiger && w.show.includes('plaza:tiger'), '吸尘器归你，老虎排上广场揭幕');
      const got = [], nights = [], log = []; for (let i = 1; i <= 9; i++) { const r = await job(c, 'bank', { how: i % 4 === 2 ? 'busted' : 'door' }); log.push(`${i}${r.sp.card ? '有卡' : '数' + r.sp.n}`); if (r.sp.card) { got.push(i); nights.push(r.sp.seed); const n = await job(c, 'special', { how: got.length === 2 ? 'busted' : 'door' }); if (n.sp.card) c.ok(false, `第 ${i} 单那张用掉了还在手里`); } } c.say(log.join(' · ')); c.ok(got.join() === '3,6,9', `九单银行（两单被抓也算）来了 ${got.length} 张，在第 ${got.join('、')} 单`); c.ok(new Set(nights).size === 3, '三张各是各的一晚');
      for (let i = 0; i < 3; i++) await job(c, 'bank', {}); const k0 = await c.look(() => __card.sp()); let same = true; for (let i = 0; i < 6; i++) { const r = await job(c, 'bank', {}); same &&= r.sp.card === k0.card && r.sp.seed === k0.seed && r.sp.n === 0 && r.kinds.filter((x) => x.endsWith(':special')).length === 1; } c.ok(k0.card === 'casino' && same, '拿着卡再打六单银行：还是那一张，不过期也不多攒');
      const m = await c.look(async () => { const { SOON } = await import('/src/data/ready.js'), { SETS } = await import('/src/data/street.js'), { onSet, onBankJob } = await import('/src/game/special.js'), V = globalThis.__vr, d = V.state.d, out = []; SOON.add('place:mansion'); for (const r of SETS.rich.items) d.relics.home[r] = 40; onSet(d, 'rich'); onBankJob(d); out.push(d.special.open.join()); V.state._swap(d); out.push(__card.kinds().join()); SOON.delete('place:mansion'); onBankJob(d); out.push(d.special.open.join(), d.special.card, d.special.kept); return out; });
      c.say(m.join(' | ')); const g = await c.look(async () => { const { stage } = await import('/src/street/show/present.js'), { SPOTS } = await import('/src/data/town.js'), O = ['lamp', 'tree', 'candy', 'teatable', 'grill', 'toycar'], out = { n: 0, hit: 0, block: 0 }, go = (i, p) => { if (i === O.length) { const s = stage(p); out.n++; out.hit += !!s.hit; out.block += !!s.block; return; } go(i + 1, p); SPOTS[O[i]].forEach((_, at) => go(i + 1, { ...p, [O[i]]: { at, on: 1 } })); }; go(0, {}); return out; }); c.ok(g.n > 900 && !g.hit && !g.block, `广场 ${g.n} 种摆法：吐吸尘器那段都不压着东西、没有东西挡镜头`);
      c.ok(m[0] === 'casino' && !m[1].includes('mansion'), '豪宅没做好：凑齐那一套也不开、不出卡'); c.ok(m[2] === 'casino,mansion' && m[3] === 'mansion' && m[4] === 'casino', '做好以后，打完下一单就补上；手里那张赌场先收着，不丢');
    }),
  },
  {
    id: 'card-play', bots: ['bank', 'street'], run: guard(async (c) => {
      await c.page.evaluate(SAVE, "(d) => { d.relics.home.cannon = 11; Object.assign(d.special, { open: ['casino'], done: { casino: 1 }, last: 'casino', seed: 4242 << 2 }); }"); const N = +c.args.jobs || 3, got = [];
      for (let i = 1; i <= N; i++) { const r = await c.page.evaluate(PLAY, c.args.skill || 'normal'); c.say(`第 ${i} 单 ${r.place}：搬 ${r.n} 样，里面 ${r.used} 秒，路上 ${r.road} 秒，${r.escaped ? '逃掉' : '没逃掉'}；${show(r)}`); if (r.err.length) c.ok(false, r.err.slice(0, 2).join(' | ')); if (r.sp.card) { got.push(i); const u = await job(c, 'special', {}); if (u.sp.card) c.ok(false, '用掉了还在手里'); } }
      c.ok(got.length === Math.floor(N / 3) && got.every((x, i) => x === 3 * (i + 1)), `真打 ${N} 单银行，来了 ${got.length} 张特殊卡，在第 ${got.join('、') || '—'} 单`);
    }),
  },
  {
    id: 'card-home', draw: true, bots: ['street'], run: guard(async (c) => {
      const HOME = "(d) => { d.relics.home.cannon = 11; Object.assign(d.special, { open: ['casino'], card: 'casino', seed: 4242 << 2 }); d.relics.home.cannon = 11; d.street.show = []; }", GO = async () => { const V = globalThis.__vr, r = __card.make('special', {}); await V.home(r); }; await c.page.evaluate(SAVE, HOME); await c.page.evaluate(GO);
      const add = await c.page.evaluate(SLOT); c.say(add ? '排片表还没接 present.js：按需求单的位置补进去跑的' : '排片表已经接了 present.js');
      let r = await c.page.evaluate(UNTIL, ['unveil:tiger', 1.5]); c.ok(r === true, `老虎揭幕 ${r === true ? '' : r}`); await c.shot('home-1-tiger'); for (const [i, t] of [0.95, 1.5, 2.3, 2.95].entries()) { r = await c.page.evaluate(UNTIL, ['vacuum', t]); if (i === 0) c.ok(r === true, `老虎打嗝、吐出吸尘器 ${r === true ? '' : r}`); await c.shot(`home-2-vacuum${i + 1}`); }
      const card = await c.page.evaluate(CARD); if (card) { c.say('大卡：' + card); c.ok(/吸尘器|Vacuum/.test(card), '落地以后出大卡，说清吸尘器能干什么'); await c.shot('home-3-card'); } else c.say('大卡还没接（需求单 3D-1 第 2 条），这一步没看'); const e = await c.page.evaluate(async () => { const S = __vr.cur, bad = [], cards = await __street.cards(bad); await __street.run(0.5); const h = { mode: S.mode, bad, cards, kit: __vr.state.d.kit.sets[__vr.state.d.kit.cur].items }, d = __vr.state.d; return { ...h, left: d.street.show.length, junk: !!S.scene.getObjectByName('vacgift'), tiger: !!S.town.chunks.get('tiger'), kids: S.folk.people.filter((p) => p.e.group === 'tiger').length }; }); c.say(JSON.stringify(e)); c.ok(e.mode === 'free' && !e.bad.length && !e.left && !e.junk && e.tiger, '演完能逛，没有留下东西'); if (card) c.ok(e.kit.includes('vacuum'), `按“带上它”就进了道具格：${e.kit.join('、')}`); c.ok(e.kids >= 1, `老虎边上有 ${e.kids} 个小孩`);
      const poke = await c.page.evaluate(async () => { const S = __vr.cur, { DECOR_ART } = await import('/src/street/town.js'), { plazaShot } = await import('/src/street/show/unveil.js'), cash = __vr.state.d.cash, ch = S.town.chunks.get('tiger'), can = S.town.movers.find(ch, 'tigercan'), jaw = S.town.movers.find(ch, 'tigerjaw'), log = []; S.close(); S.cam.to(plazaShot(S, 'tiger', 5.6, 4.4), 0); for (let i = 0; i < 20; i++) __vr.step(1 / 30); DECOR_ART.tiger.poke(S); let lo = 9, hi = -9; for (let i = 0; i < 48; i++) { __vr.step(1 / 30); log.push(can.visible ? 1 : 0); lo = Math.min(lo, jaw.rotation.x); hi = Math.max(hi, jaw.rotation.x); } return { seen: log.join(''), far: +(hi - lo).toFixed(2), paid: __vr.state.d.cash - cash }; }); c.say(JSON.stringify(poke)); await c.shot('home-4-poke');
      c.ok(/1+0+1+/.test(poke.seen) && poke.far > 0.2, '扔进去一个罐子，嚼两口，嘴一张又吐了出来'); c.ok(poke.paid === 0, '一分钱都没给');
      await c.page.evaluate(SAVE, HOME); await c.page.evaluate(GO); await c.page.evaluate(SLOT); const k = await c.page.evaluate(async () => { const h = await __street.home({ skip: 'all' }), S = __vr.cur; return { mode: h.mode, bad: h.bad, junk: !!S.scene.getObjectByName('vacgift'), tiger: !!S.town.chunks.get('tiger'), left: __vr.state.d.street.show.length }; }); c.ok(k.mode === 'free' && !k.bad.length && !k.junk && k.tiger && !k.left, `全跳过，终点一样 ${JSON.stringify(k)}`);
    }),
  },
  {
    id: 'card-page', draw: true, bots: ['street'], run: guard(async (c) => {
      for (const [n, done] of [[0, {}], [1, { casino: 2 }], [2, { casino: 2 }]]) { // 2：六家银行全开了，再加特殊卡，七张照片
        await c.page.evaluate(SAVE, `(d) => { d.relics.home.cannon = 11; Object.assign(d.special, { open: ['casino'], card: 'casino', done: ${JSON.stringify(done)}, seed: 4242 << 2 }); ${n ? "d.places.casino = { runs: 2, wins: 2, best: 9000, jack: 0 };" : ''} ${n > 1 ? "d.story.ch = 7; for (const p of ['jewel', 'central', 'museum', 'reserve']) d.places[p] = { runs: 3, wins: 2, best: 9000, jack: 0 };" : ''} }`); const r = await c.page.evaluate(async () => { const V = __vr; await V.go('street', { mode: 'free' }); await __street.run(1.2); V.cur.close?.(true); await __street.run(0.5); const t = await __street.tab('job'), press = () => __street.press('[data-focus="bank-casino"]'); let p = await press(); for (let i = 0; i < 12 && p !== true; i++) { await new Promise((r) => setTimeout(r, 200)); p = await press(); } /* 手机上这一页是滑上来的，机器忙的时候慢半拍 */ await __street.run(0.6); const q = (s) => document.querySelector(s)?.textContent || ''; return { t, p, title: q('.photo h2'), memo: q('.memo.intel'), rows: new Set([...document.querySelectorAll('.stamp')].map((e) => Math.round(e.offsetTop / 20))).size, go: q('.go-btn'), stamp: q('.stamp.gold') }; });
        c.say(JSON.stringify(r)); c.ok(r.p === true && r.title && r.memo && r.go.includes(r.title), `行动页有它的案卷，出发写着「${r.title}」`); c.ok(n ? !/吸尘器|Vacuum/.test(r.memo) : /吸尘器|Vacuum/.test(r.memo) && /老虎|Tiger/.test(r.memo), n ? `去过以后不再说送什么：${r.memo}` : `头一回写明送什么：${r.memo}`); c.ok(r.rows === 1, '照片还是一排'); await c.shot('page-' + ['first', 'again', 'late'][n]);
      }
    }),
  },
  {
    // 进银行看吸尘器：头一回的箭头、正吸着、背上的砖、倒在地上的砖；再回街看路牌上那张小纸条
    id: 'card-look', draw: true, bots: ['kit', 'vacuum'], run: guard(async (c) => {
      await c.page.evaluate(SAVE, "(d) => { d.relics.home.cannon = 11; Object.assign(d.special, { open: ['casino'], card: 'casino', done: { casino: 1 }, seed: 4242 << 2 }); }");
      const a = await c.page.evaluate(async () => { const V = __vr; delete V.state.d.seen['kit.vac']; await V.debug.start({ place: 'savings', ch: 6, seed: 7, plan: { cells: 5 }, kit: 'vacuum' }); const T = (globalThis.__hand = __vacBot.hand()); __vacBot.aside(T); T.sec(2); return { mark: T.S.tut.mk.visible, said: T.S.hud.e.tut.hidden ? '' : T.S.hud.e.tut.textContent }; }); c.say(JSON.stringify(a)); c.ok(a.mark && /吸尘器|Vacuum/.test(a.said), '头一回：钞票架上头有箭头，票签说一句'); await c.shot('play-1-first');
      const b = await c.page.evaluate(() => __vacBot.look(__hand, 'suck')); c.ok(b.on > 0, `正吸着，背包里 ${b.bricks} 块砖`); await c.shot('play-2-suck'); const near = (...a) => c.page.evaluate((a) => __vacBot.close(__hand, ...a), a); await near(); await c.shot('near-1-suck'); const e = await c.page.evaluate(() => __vacBot.look(__hand, 'end')); c.ok(e.bricks > 0, `跑过去一趟，背包里 ${e.bricks} 块砖`); await c.shot('play-3-bag');
      const f = await c.page.evaluate(() => __vacBot.spill(__hand)); c.ok(f > 0, `倒在地上 ${f} 块砖`); await c.shot('play-4-floor'); await near(1.6, 2.4, 2.6); await c.shot('near-2-floor');
      await c.page.evaluate(async () => { __hand.undo(); __vr.input.bot = null; await __vr.go('street', { mode: 'free' }); for (let i = 0; i < 40; i++) __vr.step(1 / 30); }); const p = await c.page.evaluate(() => { const S = __vr.cur; S.close(true); const st = S.town.plan; return st.card || null; }); if (!p) c.say('路牌纸条还没接（需求单 3D-1 第 4 条 planOf），这张图上不会有');
      await c.page.evaluate(async () => { const { FIXED } = await import('/src/data/town.js'), S = __vr.cur, [x, z, ry] = FIXED.sign.at; S.cam.to({ yaw: ry + .2, pitch: .1, fov: 30, look: [x, 1.5, z], w: 3.6, h: 3.5 }, 0); for (let i = 0; i < 20; i++) __vr.step(1 / 30); }); await c.shot('post');
    }),
  },
];
