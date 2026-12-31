// 不回家连环劫：连走四站、第三站没成、关了网页回来接着走、真开着打。跑法：node tools/bot-story.mjs chain --v（单写 chain-four / chain-bust / chain-back / chain-play）
// 前三本不进银行里搬：进场以后直接把货放上车，从“回家”那一步走游戏自己的路（结算、落盘、不回家页、三选一、两张卡、下一站）。chain-play 是司机真打
/** 第五章的存档：前四件金猫到手、五家银行打赢过；三处脚手架一单落成一处，第四处要再等。顺手在页面里放几样工具 */
const SAVE = async () => {
  const V = globalThis.__vr, [{ SOON }, { fresh }, { ensure }, K, { ITEMS }, { TREATS }] = await Promise.all(['/src/data/ready.js', '/src/game/fresh.js', '/src/game/night.js', '/src/game/kit.js', '/src/data/kit.js', '/src/data/chapters.js'].map((f) => import(f))); globalThis.__soon ||= [...SOON]; SOON.clear();
  const d = fresh(5); Object.assign(d.stat, { runs: 40, wins: 36 }); d.seed = 91; d.look.gift = 2; d.cash = 2000000; d.story.ch = 5; for (const t of TREATS) if (t.ch <= 5) d.story.seen[t.id] = 1; /* 见过的才会上卡 */ for (const b of ['coin', 'bell', 'eye', 'plaque']) d.story.got[b] = 9; for (const p of ['corner', 'savings', 'jewel', 'central', 'museum']) d.places[p] = { runs: 5, wins: 4, best: 300000, jack: 1 }; Object.assign(d.gear, { cargo: 8, engine: 6, armor: 6, backpack: 5 });
  Object.assign(d.street, { tier: 2, plaza: { lamp: { at: 0, on: 6 } }, build: [{ k: 'shop', id: 'barber', to: 1, on: 41, at: 0 }, { k: 'shop', id: 'laundry', to: 1, on: 42, at: 0 }, { k: 'plaza', id: 'grill', on: 43, at: 0 }, { k: 'shop', id: 'gallery', to: 1, on: 45, at: 0 }] }); Object.assign(d.street.shops, { noodle: 2, tea: 1, grocer: 1 }); Object.assign(d.kit.sets[0], { items: ['wok'], crew: [], seat: null }); V.state._swap(d);
  const wait = async (f, n = 9000) => { for (let i = 0; i < n && !f(); i++) { V.step(1 / 30); if (i % 10 === 0) await new Promise((r) => setTimeout(r, 0)); } return !!f(); }, Q = (s) => document.querySelector(s);
  const C = (globalThis.__cj = {
    wait, page: () => Q('.modal.cj-page')?.dataset.step || null, text: () => Q('.modal.cj-page')?.innerText.replace(/\s+/g, ' ') || '', now: () => { const s = V.state.d; return { cash: s.cash, chain: s.chain && JSON.parse(JSON.stringify(s.chain)), out: !!s.out, runs: s.stat.runs, disk: (() => { try { const x = JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => /save|vr3|vault/i.test(k) && localStorage[k].includes('"chain"')))); return x.cash; } catch { return null; } })() }; },
    first: async () => { V.startRun(ensure(V.state.d).find((c) => c.kind === 'bank')); await wait(() => V.name === 'heist' && !V.switching); return V.cur.run.place.id; },
    /** 这一站打完：ok 得手，车还剩 hp 成 */
    end: async ({ ok = true, hp = 0.5, n = 14 } = {}) => { const r = V.cur.run, before = V.state.d.cash; for (let i = 0; i < n; i++) r.cargo.push({ type: 'gold', name: '金条', n: 1, value: 65000, slots: 1 }); r.loadRatio = 0.6; r.used = 70; r.roadSecs = 50; r.how = 'door'; r.escaped = ok; r.armorLeft = ok ? hp : 0; V.home(r); await wait(() => C.page() || (V.name === 'street' && !V.switching)); const s = r.sum; return { place: r.place.id, n: r.chainN, armor0: +r.armor0.toFixed(2), kit: r.kit.items.slice(), temp: r.kit.temp.slice(), before, total: s.total, bonus: s.extra.find((x) => /连环劫|Spree/.test(x.label || ''))?.v || 0, par: r.par, stars: r.stars0, ...C.now(), page: C.page(), text: C.text(), at: V.name }; },
    /** 点“再来一家”，三样里拿第一张没拿过的，挑第 k 张卡，等进场 */
    next: async (k = 0, job1 = false) => { const old = V.cur.run; Q('.cj [data-focus=more]').click(); const own = K.owned(V.state.d).items, ids = [...document.querySelectorAll('.p3-card')].map((b) => b.dataset.focus), cols = new Set(ids.map((id) => ITEMS[id].col || id)), fresh = ids.filter((id) => !own.includes(id) && !V.state.d.chain.temp.includes(id)), id = fresh[0] || ids[0], tag = Q(`.p3-card[data-focus=${id}] .p3-tag`)?.textContent || ''; Q(`.p3-card[data-focus=${id}]`).click(); await new Promise((r) => setTimeout(r, 0)); for (let i = 0; i < 40 && C.page() !== 'cards'; i++) await new Promise((r) => setTimeout(r, 20));
      const cards = [...document.querySelectorAll('.cj-card')].map((c) => c.dataset.place), step = V.state.d.chain.step, title = Q('.modal.cj-page h2').textContent, job = job1 ? Q(`[data-focus=job${k}]`) : null, want = job?.querySelector('b').textContent, full = [...document.querySelectorAll('.cj-card')].map((c) => [c.querySelectorAll('.cj-line').length, c.querySelectorAll('.cj-job').length]); job?.click(); const tick = job?.getAttribute('aria-checked'); Q(`[data-focus=go${k}]`).click(); await wait(() => V.name === 'heist' && !V.switching && V.cur.run !== old); /* 上一站可能也停在银行里，要等换了一单 */ return { ids, fresh, took: id, tag, cols: cols.size, cards, step, title, at: V.cur.run.place.id, left: !!Q('.modal.cj-page'), want, tick, full, take: V.cur.run.night.take, mods: V.cur.run.mods.heist.slice() }; },
    /** 点“回老街”，等到街上，看演的那一串里揭幕了几处 */
    home: async () => { let ev = null; const off = V.state.bus.on('chain:home', (e) => { ev = e; }); Q('.cj [data-focus=home]').click(); await wait(() => V.name === 'street' && !V.switching); off?.(); const S = V.cur; return { stations: ev?.stations, chain: V.state.d.chain, unveils: (S.home?.unveils || []).map((x) => x.id), ticket: S.sum?.total, left: V.state.d.street.build.map((b) => b.id), items: V.state.d.kit.sets[0].items.slice(), own: K.owned(V.state.d).items, from: Object.fromEntries(Object.entries(ITEMS).map(([id, x]) => [id, x.from?.[0]])) }; },
  }); return true;
};
const SHUT = async () => { const { SOON } = await import('/src/data/ready.js'); for (const k of globalThis.__soon || []) SOON.add(k); };
const guard = (fn) => async (c) => { await c.page.evaluate(SAVE); try { await fn(c); } finally { await c.page.evaluate(SHUT); } };
const call = (c, k, a) => c.page.evaluate(([k, a]) => globalThis.__cj[k](a), [k, a]), yuan = (n) => '$' + Math.round(n).toLocaleString('en-US');

export default [
  {
    id: 'chain-four', run: guard(async (c) => { // 连走四站：每站钱当场进钱包，三选一都有没拿过的，走满四家回街，临时道具清空，三处脚手架一起揭幕
      const p1 = await call(c, 'first'), took = []; let sum = 0; for (let n = 1; n <= 4; n++) {
        const r = await call(c, 'end', { hp: [0, 0.9, 0, 0.4, 0.7][n] }); sum += r.total; c.say(`第 ${n} 家 ${r.place}：${yuan(r.before)} → ${yuan(r.cash)}，车起步 ${r.armor0}，带着 ${r.kit.join(' ')}${r.temp.length ? `（借来 ${r.temp.join(' ')}）` : ''}`); c.ok(r.total > 0 && r.cash - r.before >= r.total * 0.9 && r.cash > r.before && !r.out, `第 ${n} 家的钱当场进了钱包 +${yuan(r.total)}`); if (n > 1) { c.ok(r.n === n && Math.abs(r.bonus - r.par * (n - 1) * 0.1) <= 1, `按第 ${n} 站算，多给一般人的 ${n - 1} 成：${yuan(r.bonus)}`); c.ok(r.temp.length === n - 1 && r.temp.every((x) => r.kit.includes(x)), `借来的 ${r.temp.length} 样都带上了`); }
        if (n === 3) c.ok(r.armor0 >= 0.7, `上一站车只剩零头，修完也有 ${r.armor0}`); c.ok(r.page === (n < 4 ? 'ask' : 'full'), n < 4 ? '没回街，先问要不要再来一家' : '走满四家，摆出今晚一共多少'); if (n === 1) c.say(r.text); if (n === 4) { c.say(r.text); const m = await c.page.evaluate(async (n) => (await import('/src/core/util.js')).money(n), sum); c.ok(r.text.includes(m), `页面上的总数对得上：${yuan(sum)} 写成 ${m}`); break; }
        const t = await c.page.evaluate(([k, j]) => globalThis.__cj.next(k, j), [n % 2, n !== 2]); took.push(t.took); c.say(`三样：${t.ids.join(' ')} → 拿 ${t.took}；两家：${t.cards.join(' ')} → 去 ${t.at}`); c.ok(t.ids.length === 3 && t.cols === 3 && t.fresh.length > 0 && t.tag, `三样三种颜色，有 ${t.fresh.length} 样从没拿过`); c.ok(t.cards.length === 2 && !t.cards.includes(r.place) && t.at === t.cards[n % 2] && !t.left, '两家都不是刚抢的那家，点哪家去哪家，页面收干净了'); if (t.want) c.ok(t.tick === 'true' && t.take && t.mods.includes('night/bounty'), `勾了外快“${t.want}”，进场就算接了`); else c.ok(!t.take && !t.mods.includes('night/bounty'), '没勾外快就不算接'); c.say(`两张卡各有几行字、几个外快：${JSON.stringify(t.full)}`);
      } void p1;
      const h = await call(c, 'home'); c.say(JSON.stringify({ ...h, from: undefined })); c.ok(h.stations === 4 && h.chain === null, '回家：这一串散了，报了走过四家'); c.ok(['barber', 'laundry', 'grill'].every((x) => h.unveils.includes(x)) && h.left.join() === 'gallery', `四单里完工的三处一起揭幕（${h.unveils.join(' ')}），没到日子的还围着`); c.ok(took.every((x) => !h.items.includes(x) && (!h.own.includes(x) || h.unveils.includes(h.from[x]))), `借来的 ${took.join(' ')} 都还了${took.some((x) => h.own.includes(x)) ? `（${took.filter((x) => h.own.includes(x)).join(' ')} 是今晚开张的店给的，不是借着不还）` : ''}`);
    }),
  },
  {
    id: 'chain-bust', run: guard(async (c) => { // 第三站没成：前两站的钱不动
      await call(c, 'first'); const a = await call(c, 'end', {}); await call(c, 'next'); const b = await call(c, 'end', {}); await call(c, 'next'); const r = await call(c, 'end', { ok: false }); c.say(r.text);
      c.ok(r.before === b.cash && r.cash >= b.cash, `第三家没成：钱包 ${yuan(b.cash)} → ${yuan(r.cash)}，前两家的 ${yuan(a.total + b.total)} 一分没少`); c.ok(r.page === 'over' && r.chain === null, '到此为止，页面上说清楚前两家不受影响'); const h = await call(c, 'home'); c.ok(h.stations === 3 && ['barber', 'laundry', 'grill'].every((x) => h.unveils.includes(x)), `回街揭幕 ${h.unveils.length} 处`); c.ok(h.ticket === r.total, '小票是最后这一单的');
    }),
  },
  {
    id: 'chain-back', run: guard(async (c) => { // 停在两站之间关了网页：标题点开始，回到原来那一步；半路关掉的那一站算没成
      const reopen = () => c.page.evaluate(async () => { const V = globalThis.__vr, d = JSON.parse(JSON.stringify(V.state.d)); while (V.ui.stack.length) V.ui.stack.at(-1).close(); V.state._swap(d); V.back = V.state.resumeOut(); await V.go('street', { mode: 'title' }); V.cur._start(); await __cj.wait(() => __cj.page() || V.cur.mode !== 'title', 300); return { page: __cj.page(), text: __cj.text(), chain: V.state.d.chain, mode: V.cur.mode, note: V.cur.note?.length }; });
      await call(c, 'first'); await call(c, 'end', {}); await call(c, 'next'); await call(c, 'end', {}); const a = await reopen(); c.say(a.text); c.ok(a.page === 'ask' && a.chain.n === 3, '打完两家关掉，回来还是问第三家'); await c.page.evaluate(() => { document.querySelector('.cj [data-focus=more]').click(); document.querySelector('.p3-card').click(); }); await c.page.waitForFunction(() => globalThis.__cj.page() === 'cards'); const cards = await c.page.evaluate(() => [...document.querySelectorAll('.cj-card')].map((x) => x.dataset.place).join());
      const b = await reopen(); c.ok(b.page === 'cards' && b.chain.temp.length === 2 && cards === await c.page.evaluate(() => [...document.querySelectorAll('.cj-card')].map((x) => x.dataset.place).join()), `拿完道具关掉，回来直接挑下一家，还是那两张（${cards}）`); await c.page.evaluate(async () => { document.querySelector('[data-focus=go0]').click(); await __cj.wait(() => globalThis.__vr.name === 'heist' && !globalThis.__vr.switching); });
      const cash = await c.page.evaluate(() => globalThis.__vr.state.d.cash), e = await reopen(); c.ok(!e.page && e.chain === null, '打到一半关掉：这一站算没成，这一串到此为止'); c.ok(await c.page.evaluate(() => globalThis.__vr.state.d.cash) >= cash, '前面的钱都在');
    }),
  },
  {
    id: 'chain-play', bots: ['bank'], run: guard(async (c) => { // 真打：穿第五章该有的装备，从小的一家起步连走，走到没成或满四站（一站一报，被掐断也知道走到哪）；真的接上第二家才算数
      const one = (o) => c.page.evaluate(async ({ place, n }) => { // 打一站。n = 1 自己从这一家起步，后面的从“不回家”那页点进去
        const V = globalThis.__vr, C = globalThis.__cj, err = [], d = V.state.d, more = (o) => err.push(...globalThis.__bots.run(o).errors), home = () => C.page() || (V.name === 'street' && !V.switching);
        if (n === 1) { const { fairGear } = await import('/src/game/eco.js'), { ensure } = await import('/src/game/night.js'); d.gear = fairGear(5); V.startRun({ ...ensure(d).find((x) => x.kind === 'bank'), id: 'bank:' + place, place }); await C.wait(() => V.name === 'heist' && !V.switching && V.cur.run.place.id === place); } else await C.next(0);
        const ask = V.ask; V.ask = async () => false; try { // 没逃掉不从路上重来
          await C.wait(() => V.cur.phase === 'play', 900); const run = V.cur.run, cash = d.cash; more({ skill: 'good', max: 220 }); if (V.name === 'heist' && !V.switching && !home()) V.finishHeist(run); await C.wait(() => home() || (V.name === 'escape' && !V.switching));
          if (V.name === 'escape' && !home()) { const E = V.cur; more({ skill: 'normal', road: 'good', max: 200, only: ['road'] }); if (E.finished) V.finishEscape(run); else E.quit(); /* 司机开着的时候“撤离结束”是它拦下的，开完替它交出去 */ await C.wait(home, 1500); }
          return { err, page: C.page(), place: run.place.id, n: run.chainN || 1, a0: +run.armor0.toFixed(2), left: +run.armorLeft.toFixed(2), ok: run.ok, total: run.sum?.total ?? null, got: V.state.d.cash - cash, road: Math.round(run.roadSecs || 0) };
        } finally { V.ask = ask; V.input.bot = null; }
      }, o);
      let best = 0; for (const place of ['corner', 'savings']) {
        for (let n = 1; n <= 4; n++) { const x = await one({ place, n }); c.say(`${x.place} 第 ${x.n} 家：车 ${x.a0} → ${x.left}，路上 ${x.road} 秒，${x.ok ? '得手' : '没成'} ${x.total === null ? '没结账' : yuan(x.total)}，钱包 +${yuan(x.got)}`); c.ok(!x.err.length && x.total !== null && x.got === x.total, `第 ${n} 家没报错，结了账，当场进了钱包 ${x.err.slice(0, 2).join('|')}`); best = Math.max(best, n); if (x.page !== 'ask') break; }
        if (await c.page.evaluate(() => !!globalThis.__cj.page())) await call(c, 'home'); if (best > 1) break;
      } c.ok(best > 1, `真的连着打了 ${best} 家`);
    }),
  },
];
