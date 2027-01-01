import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
// 老街的自动试玩：照人那样点，一段一段对数。司机在 tools/bots/street.js。
//   node tools/bot-street.mjs [ten,views,line,pay,cap,resume,skip,gear,guide,talk|all] [--how=tap|keys|pad] [--lang=en] [--view=deck|ipadl|ip13] [--shots=目录] [--soon] [--v]
//   line    新存档整条线：标题 → 开场（点掉）→ 第一单 → 撤离 → 小票 → 看指引 → 行动页 → 第二单进门
//   watch   同上但开场看完，量它几秒
//   pay     老街页按票根付一次；付完当场见架子，打一单回来揭幕；被抓也揭
//   cap     同时最多两处工地，第三处付不了，过一单又能付
//   resume  演到一半关掉网页，再开接着演，不重演也不丢
//   skip    回街一口气跳完，终点和看完一样
//   gear    装备、货车一级一级买到顶，技能点花光；车库里每级都有那个部件
//   pages   七页都打得开，收起来再打开，点门牌停在那一行
//   guide   新存档头两次回街照着手指按：按下去买到的一定是气泡里说的那一样；演着、小票开着的时候不亮
//   talk    街上每个人都点得出话，没有一句数落玩家的
// --soon：不放开“没做好”的名单，照玩家现在下载到的样子跑（line 用）。退出码 0 = 全过
import { join, resolve } from 'node:path';
import { cli, isMain, host, launch, loadBots, ROOT, SCREENS } from './drive.mjs';

const OPEN_ALL = () => import('/src/data/ready.js').then(({ SOON }) => { for (const k of [...SOON]) if (/^(shop|plaza|kit|relic):/.test(k)) SOON.delete(k); });
/** 在页面里换一份存档进街。edit 是改存档的函数 */
const DRESS = async ({ edit, mode }) => { const V = __vr, { fresh } = await import('/src/game/fresh.js'), d = fresh(5); (0, eval)(`(${edit})`)(d); V.state._swap(d); await V.go('street', { mode }); return V.cur.mode; };
const RICH = (d) => { d.stat.runs = 9; d.stat.wins = 8; d.cash = 45000000; d.story.ch = 7; d.street.shops.noodle = 1; d.street.tier = 1; for (const p of ['corner', 'savings', 'jewel', 'central', 'museum', 'reserve']) d.places[p] = { runs: 3, wins: 3, best: 90000, jack: 1 };
  // 一级现买现修，二级要单独交货。三家都有失物、都升过二级，才能同时动工试上限。
  for (const [id, relic] of [['tea','parrot'],['barber','chair'],['grocer','cannon']]) { d.relics.home[relic] = 5; d.street.returned[id] = 6; d.street.shops[id] = 2; }
};
/** 真的打一单：银行里机器人搬，路上机器人开，走真的收尾回街。bust：半路算被抓 */
const JOB = async ({ bust = false, lose = false } = {}) => {
  const V = __vr, wait = async (f, n = 6000) => { const end = Date.now() + 9e4; for (let i = 0; i < n && !f(); i++) { while (V.switching && !f() && Date.now() < end) await new Promise((r) => setTimeout(r, 16)); V.step(1 / 30); if (i % 20 === 0) await new Promise((r) => setTimeout(r, 0)); } return f(); }, idle = () => ({ move: { x: 0, y: 0 }, run: false, action: false, throw: false, tool: false }); await wait(() => V.name === 'heist' && !V.switching && V.cur.phase === 'play', 1200); const S = V.cur, run = S.run, out = {}; if (V.name !== 'heist') return { bad: '不在银行里：' + V.name };
  out.place = run.night?.place || run.plan?.place; out.big = run.plan?.big || null; if (S.api.coach) { const a = __bots.run({ skill: 'normal', only: ['coach'], leave: 'never', max: 200, until: (S) => S.api.coach.step === 6 }), D = S.grid.van.door, B = new __bots.Body(S, { skill: 'normal', seed: 1 }); out.err = a.errors; for (let i = 0; i < 900 && S.phase === 'play'; i++) { const b = idle(); B.t += 1 / 30; if (B.go(b, D.x - .2, D.z, { near: .6 })) b.action = true; V.input.bot = b; V.step(1 / 30); } V.input.bot = null; } else {
    let a;
    if (!bust && !out.big && (run.kit.loan === 'wok' || run.kit.loan === 'tray' || run.kit.has.tray && !run.relic)) {
      const { Delivery } = await import('/tools/kit/delivery.js'), bot = new Delivery(S), finish = V.finishHeist; let done = false;
      V.finishHeist = () => { done = true; };
      try { for (let i=0;i<6000 && !done && S.phase!=='done';i++) { V.input.bot = bot.step(1/30); V.step(1/30); } }
      finally { V.input.bot = null; V.finishHeist = finish; }
      a = { errors:done || S.phase === 'done' ? [] : ['没能撤离'] }; out.keys = bot.keys; out.pots = bot.wok?.n.mine; out.tray = bot.tray?.n.loaded;
    } else a = __bots.run(out.big ? { skill:'normal',only:['big'],leave:'auto',max:200 } : { skill:'good',leave:'auto',max:bust ? 6 : 200 });
    out.load = run.kit.items; out.kitUse = run.kitUse; out.usedKit = run.usedKit; out.over = run.over; out.relic = [run.relic?.id,run.relic?.state,S.api.relic?.state]; out.err = a.errors; out.own = true;
  }
  out.cargo = run.cargo.length; out.used = +run.used.toFixed(0); if (bust) { run.busted = true; run.escaped = false; run.how = 'busted'; } if (lose && run.busted) { run.busted = false; run.how = 'door'; out.freed = true; } /* 这条只查公路失手，机器人在银行里先被抓就当没抓着 */ if (V.name === 'heist' && !V.switching && (out.own || S.phase === 'play')) V.finishHeist(run); /* 机器人把收尾拦下了，这里真的收 */ await wait(() => V.name !== 'heist' && !V.switching); if (V.name === 'escape') {
    if (lose) { const E = V.cur; run.busted = true; run.escaped = false; E._finish(); } else out.err.push(...__bots.run({ skill:'good', max:240 }).errors); out.road = +(run.roadSecs || 0).toFixed(0); if (!lose && V.name === 'escape' && !V.switching) V.finishEscape(V.cur.run); /* 路上的收尾也被机器人拦下了，这里真的收 */ const yes = () => document.querySelector('.modal .modal-btns .btn'); await wait(() => V.name !== 'escape' || (run.keep && yes()), 200);
    if (V.name === 'escape' && run.keep && yes()) { // 撤离场景会复用，等底稿装好就接手，别让空车自己跑完整条路。
      const again = run.keep; yes().click(); if (!await wait(() => V.name === 'escape' && V.cur.run === again && !V.switching)) throw Error('没有从路上重新出发');
      out.again = true; out.err.push(...__bots.run({ skill:'good', max:240 }).errors); out.escaped = again.escaped; out.road = Math.round(again.roadSecs); if (V.name === 'escape' && !V.switching) V.finishEscape(V.cur.run); await wait(() => V.name !== 'escape', 200); } // 大活在路上失手，会问要不要从路上再来一次
  }
  await wait(() => V.name === 'street' && !V.switching); return { ...out, escaped: out.escaped ?? run.escaped, at: V.name, mode: V.cur.mode, runs: V.state.d.stat.runs };
};

const snaps = [1,2,3,4,5,9], file = (n) => resolve(ROOT,'.shots/ten-' + n + '.json'); mkdirSync(resolve(ROOT,'.shots'), { recursive: true });
const P = {
  async ten(c) {
    await c.fresh(); await c.st(() => __street.title({ watch:false }));
    for (let n = 1; n <= 10; n++) {
      const j = await c.job(); if (!c.ok(j.at === 'street' && !j.err.length,'第' + n + '单回街',j)) break;
      if (n === 5) c.ok(j.pots >= 3 && j.keys.tool >= 3 && j.kitUse.wok?.n > 0 && j.over,'第五单亲手打出至少三锅',j);
      if (n === 9) c.ok(j.pots && j.tray && j.keys.tool && j.keys.tool2 && j.kitUse.wok?.n && j.kitUse.tray?.n && j.over,'第九单双键都按过，锅和茶盘都装上了货',j);
      if ([4,5,9].includes(n)) writeFileSync(file('home-'+n),JSON.stringify(await c.st(() => ({ d:__vr.state.d,home:__vr.cur.home,sum:__vr.cur.sum }))));
      const h = await c.st(() => __street.home()), p = await c.st(async () => { await __street.run(1.4); return { d:__vr.state.d,page:__vr.cur.page,tabs:[...document.querySelectorAll('.tabs .tab:not([hidden])')].map((b) => b.dataset.tab) }; });
      console.log(n,j,h.shows,p.page,p.tabs,p.d.cash,p.d.street.loan,p.d.street.returned);
      if (!c.ok(h.mode === 'free' && !h.bad.length,'回街演完',h)) break;
      if (n === 4 || n === 8) c.ok(h.shows.some((s) => s.startsWith('opening:')),'开张演出',h.shows);
      if (n === 5 || n === 9) c.ok(p.d.street.returned[n === 5 ? 'noodle' : 'tea'] === n,'用过归还');
      writeFileSync(file(n),JSON.stringify(p)); if (snaps.includes(n)) { await c.shot('back-' + n); }
      if (n === 10) { c.ok(j.big && p.d.story.ch === 2,'第十单打完大活进第二章',j); break; }
      const r = await c.st(async (n) => {
        const u = __street, id = ({ 1:'backpack',2:'cargo',5:'noodle',6:'armor',7:'engine',9:'tea' })[n], kind = n === 5 || n === 9 ? 'shop' : 'gear';
        const buy = id ? await u.buy({ kind,id,key:kind + ':' + id }) : n === 3 ? (await u.points()).length > 0 : true;
        for (const part of ({ 2:['armor'],3:['armor'],4:['engine'],6:['nitro'],7:['armor'],8:['armor'] })[n] || []) {
          const q = await u.buy({ kind:'gear',id:part,key:'gear:' + part }); if (q !== true) return { buy:q };
        }
        await u.tab('job'); const cards = __vr.state.d.night.cards;
        return { buy,at:await u.depart(Math.max(0,cards.findIndex((x) => x.kind === 'big'))) };
      },n);
      if (!c.ok(r.buy === true && r.at === 'heist','点购买、出发',r)) break;
    }
  },
  async views(c) {
    await c.up();
    for (const n of snaps) {
      const p = JSON.parse(readFileSync(file(n)));
      const r = await c.st(async ({d,page}) => { const V = __vr; V.state._swap(d); await V.go('street',{ mode:'free' }); await __street.run(.6);
        V.cur.open(page,{ quiet:true,id:page === 'street' ? d.stat.runs === 9 ? 'tea' : 'noodle' : null }); await __street.run(1.6);
        await Promise.all([...document.images].map((x) => x.decode().catch(() => {}))); await __street.run(.2); await document.fonts.ready; for (const a of document.getAnimations()) if (a.effect?.getTiming().iterations !== Infinity) a.finish();
        // 面板的 CSS 位移动画结束后，让指引重新量一次按钮，再画这一帧。
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))); await __street.run(.6);
        await new Promise((done) => setTimeout(done,420)); await __street.run(.3);
        for (const a of document.getAnimations()) if (a.effect?.getTiming().iterations !== Infinity) a.finish();
        const info = V.engine.renderer.info; info.autoReset = false; info.reset(); return V.cur.page;
      },p);
      c.ok(r === p.page,'第' + n + '单 ' + p.page,r); await c.shot('back-' + n);
      console.log('回街',n,await c.st(() => { const i = __vr.engine.renderer.info; i.autoReset = true; return [i.render.triangles,i.render.calls]; }));
      if (n === 9) {
        const got = await c.st(async () => {
          const q = await __street.buy({ kind:'shop',id:'tea',key:'shop:tea' }); if (q !== true) return q;
          await __street.run(.8); await __street.tab('kit'); await __street.run(1.5);
          return __vr.cur.page === 'kit' && document.querySelectorAll('.load-slots .packed').length === 3;
        }); c.ok(got === true,'修好茶馆，锅和茶盘都在',got); await c.shot('kit');
        if (c.args.view === 'deck' && c.args.lang === 'zh') console.log('银行', await c.st(async () => {
          const V = __vr, at = await __street.depart(0); if (at !== 'heist') return at;
          const i = V.engine.renderer.info; i.autoReset = false; i.reset(); V.engine.render(V.cur.scene,V.cur.camera,.016); i.autoReset = true; return [i.render.triangles,i.render.calls];
        }));
      }
    }
  },
  async line(c, watch = false) {
    await c.fresh(); let s = await c.see(); c.ok(s.mode === 'title', '新存档停在标题'); await c.shot('1-title'); const t = await c.st((w) => __street.title({ watch: w }), watch); c.ok(t.at === 'heist' && !t.bad, `按开始 → 开场 ${t.secs} 秒 → 第一单`, t); if (watch) c.ok(t.secs >= 22 && t.secs <= 29, `开场看完 ${t.secs} 秒，在 22–29 秒里（备照片最多另等两秒半）`);
    const j = await c.job(); c.ok(j.at === 'street' && j.mode === 'home' && j.cargo > 0 && !j.err.length, `第一单 ${j.used} 秒搬了 ${j.cargo} 样，路上 ${j.road} 秒，回到街上`, j); const cash = (await c.see()).cash;
    const h = await c.st(async () => { const r = await __street.home(); return { ...r, kit: __vr.state.d.kit.sets[0] }; }); await c.st(() => __street.run(1)); s = await c.see(); await c.shot('2-free'); const want = await c.st(() => import('/src/core/util.js').then((m) => m.money(__vr.state.d.cash)));
    c.ok(h.mode === 'free' && !h.bad.length && !h.shows.includes('gift') && !h.shows.includes('lightup'), '第一单回街还不送锅、不练投袋',h);
    c.ok(!h.kit.items.length && await c.st(() => !__vr.state.d.street.shops.noodle && !__vr.state.d.street.loan),'还没开店，不提前借货',h.kit);
    c.ok((await c.st(() => __vr.state.d.street.show.length)) === 0, '该演的都演完了'); c.ok(s.cash === cash && s.cash >= 0 && s.shown === want, `顶栏的钱和存档一样 ${s.shown}`, { ...s, want });
    c.ok(/^\$[1-9]/.test(h.total || ''), `小票写着到手 ${h.total}，不是 $0`, h); c.ok(h.tips?.length >= 1, `小票底下有 ${h.tips?.length} 条买得起的建议：${h.tips?.join('、')}`, h);
    const at = await c.st(async () => { const u = __street; const r = await u.tab('job'); return { r, page: __vr.cur.page, n: __vr.state.d.night.cards.length }; }); c.ok(at.page === 'job' && at.n >= 1, `行动页开着，${at.n} 张单子`, at); await c.shot('3-job');
    const d = await c.st(async () => { const u = __street, r = await u.press('.panel .go-btn'); for (let k = 0; k < 500 && (__vr.name === 'street' || __vr.switching); k++) { await u.run(.1); await new Promise((x) => setTimeout(x, 20)); } return { r, at: __vr.name, place: __vr.cur.run?.night?.place, items: __vr.cur.run?.kit?.items, coach: !!__vr.cur.api?.coach }; }); c.ok(d.at === 'heist' && !d.coach && !d.items.length, `第二单进门：${d.place}，带着 ${d.items?.join('、') || '空手'}`, d); c.say(`方向键最远走了 ${await c.st(() => __street.keysMax)} 下`);
  },
  async saga(c) { // 空存档一路打到装上第一件真货，再打一单储蓄银行
    await c.fresh(); await c.st(() => __street.title({ watch: false })); let n = 0, got = false, log = [], after = 0;
    for (; n < (+c.args?.jobs || 14) && after < 2; n++) {
      const j = await c.job({ lose: !!c.args?.lose && !!(await c.st(() => __vr.cur.run?.plan?.big)) }); if (j.at !== 'street') { c.ok(false, `第 ${n + 1} 单打完没回到街上`, { j, now: await c.st(() => { const S = __vr.cur, B = S.run?.plan?.big, p = S.player?.pos; return { at: __vr.name, sw: __vr.switching, phase: S.phase, t: S.t, big: B, api: S.api?.big && { phase: S.api.big.phase, on: S.api.big.carrying }, held: S.player?.held?.kind, x: p?.x, z: p?.z, used: S.run?.used, d: S.d, speed: S.v }; }) }); await c.shot('saga-stuck'); break; } const h = await c.st(async () => __street.home()); const s = await c.st(async () => { const u = __street, { tabs } = await import('/src/game/progress.js'), { canBuy } = await import('/src/game/eco.js'), m = await import('/src/game/story.js'), buy = [], bad = [], state = () => __vr.state.d;
        const pay = async (kind,id) => { const key = kind+':'+id; if (!canBuy(state(),key).ok) return; const r = await u.buy({ kind,id,key }); if (r === true) buy.push(key); else bad.push(r); };
        for (const id of ['noodle','tea']) if (state().street.returned[id] && !state().street.shops[id]) await pay('shop',id);
        if (tabs(state()).includes('van') && state().stat.runs >= 5) for (const id of ['armor','armor','engine','nitro']) await pay('gear',id);
        buy.push(...await u.shop({ policy:u.policy || 'best',max:1 })); if (tabs(state()).includes('skill')) buy.push(...await u.points());
        const bag = tabs(state()).includes('kit') ? await u.pockets() : null, d = state(); return { cash:d.cash, buy, bad:bad.concat(u.bad), bag,ch:d.story.ch,got:Object.keys(d.story.got),say:m.chapterOf(d).say[0],big:m.bigReady(d),cards:d.night.cards?.length }; });
      if (c.args?.lose && j.big) c.ok(j.again && !j.err.length, '大活在公路失手后从路上再开一次',j);
      log.push(`第 ${n + 1} 单 ${j.place}${j.big ? ' 大活' + j.big : ''} 搬 ${j.cargo} 样 ${j.used} 秒 路 ${j.road ?? '-'} 秒 ${j.again ? '路上失手，再来一次，' : ''}${j.escaped ? '逃掉' : '被抓'} 演 ${h.shows.join('、')} 买 ${s.buy.join(' ')} 剩 ${s.cash} 口袋 ${JSON.stringify(s.bag)} ${s.say}`); c.say(log.at(-1));
      if (j.err.length || h.bad.length || s.bad.length) c.ok(false, '出错', { j, h, bad: s.bad }); if (h.mode !== 'free') { c.ok(false, '回街没演完', h); break; }
      if (s.got.length && !got) { got = true; c.ok(s.ch === 2, `第 ${n + 1} 单拿到 ${s.got}，进了第 ${s.ch} 章`); await c.shot('saga-coin'); } if (got) after++;
      const at = await c.st(async () => { const d = __vr.state.d, u = __street; await u.tab('job'); const L = d.night.cards, i = Math.max(0, L.findIndex((x) => x.kind === 'big')); return { r: await u.depart(i), i, L: L.map((x) => x.place + ':' + x.kind) }; });
      if (at.r !== 'heist') { c.ok(false, '没进银行', at); break; }
    }
    c.ok(got, `空存档 ${n} 单内拿到第一件真货`); 
  },
  watch: (c) => P.line(c, true),
  async pay(c) {
    await c.dress(RICH); const r = await c.st(async () => { const u = __street, d = () => __vr.state.d; await u.run(.4); await u.shut(); const r0 = await u.reach('tea'); await u.run(.6); const page = __vr.cur.page, at = __vr.cur.pane?.id, a = d().cash, r1 = await u.press('.panel [data-focus="s-tea"]', .5); await u.run(.6); const b = d().cash, r2 = await u.press('.panel [data-focus="s-tea"]', .5); await u.run(.6); return { r0, page, at, r1, r2, a, b, e: d().cash, build: d().street.build, wreck: !!__vr.cur.town.chunks.get('tea')?.o?.wreck }; });
    c.ok(r.page === 'street' && r.at === 'tea', '点门上的牌子 → 老街页停在茶馆那一行', r); c.ok(r.r1 === true && r.b < r.a && r.build.length === 1, `按票根：付了 ${r.a - r.b}，动工一处`, r); c.ok(r.e === r.b, '正在盖的那家再按不会再付', r); await c.shot('pay');
    for (const bust of [false, true]) { const id = bust ? 'barber' : 'tea'; if (bust) { const q = await c.st(async () => __street.buy({ kind: 'shop', id: 'barber', key: 'shop:barber' })); c.ok(q === true, '又动工一处', q); }
      c.ok(await c.st((i) => { const { shops,build } = __vr.state.d.street; return shops[i] === 2 && build.length === 1 && build[0].id === i && build[0].to === 3; },id), '付完还在二级，下次回来升三级');
      await c.st(() => __street.depart(0)); const j = await c.job({ bust }), h = await c.st(() => __street.home()); c.ok(j.at === 'street' && h.shows.includes('unveil:' + id) && (await c.st((i) => __vr.state.d.street.shops[i], id)) === 3, `${bust ? '被抓回来' : '打完一单'}，揭幕了`, { j, h }); }
  },
  async cap(c) {
    await c.dress(RICH); const r = await c.st(async () => { const u = __street, S = __vr.cur, out = [], { canBuy } = await import('/src/game/eco.js'), ready = (id) => canBuy(__vr.state.d,'shop:' + id), shops = ['tea','barber','grocer'], before = shops.every((id) => ready(id).ok); for (const id of shops) out.push(await u.buy({ kind: 'shop', id, key: 'shop:' + id })); await u.shut(); return { out, before, last:ready('grocer').why, n: __vr.state.d.street.build.length, why: S.api.list().filter((x) => x.kind !== 'gear').map((x) => x.why + ':' + x.ok), pins: [...document.querySelectorAll('.sign')].map((e) => e.className) }; });
    c.ok(r.before && r.last === 'queue', '三家本来都能修，第三家只因工地满了要等', r);
    c.ok(r.out[0] === true && r.out[1] === true && r.out[2] !== true && r.n === 2, '两处动工，第三处付不了', r); c.ok(r.pins.every((x) => /here/.test(x)) && r.pins.length === 2, '街上只剩两块脚手架牌子', r.pins); await c.shot('cap');
  },
  async resume(c) {
    await c.dress((d) => { d.stat.runs = 9; d.stat.wins = 8; d.cash = 25000; d.story.ch = 3; d.street.shops.noodle = 1; d.street.shops.tea = 1; d.street.shops.barber = 1; d.street.tier = 1; d.street.show = [{ k: 'shop', id: 'tea', from: 0, to: 1 }, { k: 'shop', id: 'barber', from: 0, to: 1 }]; }, 'home');
    const a = await c.st(async () => { const u = __street, S = __vr.cur; for (let i = 0; i < 200 && __vr.state.d.street.show.length > 1; i++) await u.run(.1); __vr.state.flushNow(); return { left: __vr.state.d.street.show.map((x) => x.id), mode: S.mode, id: S.runner.id }; }); c.ok(a.left.length === 1 && a.mode === 'home', '演完一处，还剩一处', a);
    await c.reload(); let s = await c.see(); c.ok(s.mode === 'title', '重开停在标题', s); const h = await c.st(async () => { const u = __street; await u.press('[data-start]'); await u.run(.3); const m = __vr.cur.mode, r = await u.home(); return { m, ...r, show: __vr.state.d.street.show, tea: __vr.state.d.street.shops }; }); c.ok(h.m === 'home' && h.mode === 'free' && !h.show.length, '接着演剩下那处，演完能逛', h);
  },
  async skip(c) {
    const end = async (skip) => { await c.dress((d) => { d.stat.runs = 9; d.stat.wins = 8; d.cash = 25000; d.story.ch = 3; d.street.shops.noodle = 1; d.street.shops.tea = 1; d.street.shops.grocer = 1; d.street.tier = 1; d.street.plaza.lamp = { at: 0 }; d.street.show = [{ k: 'shop', id: 'tea', from: 0, to: 1 }, { k: 'plaza', id: 'lamp', at: 0 }, { k: 'tier', from: 1, to: 2 }]; d.street.tier = 1; }, 'home'); return c.st(async (skip) => { const h = await __street.home({ skip }); await __street.run(1); const S = __vr.cur; return { secs: h.secs, mode: S.mode, show: __vr.state.d.street.show.length, tier: S.live.street.tier, tea: S.town.chunks.get('tea')?.o?.lv ?? null, van: S.town.van.root.position.toArray().map((x) => +x.toFixed(2)), page: S.page }; }, skip); };
    const a = await end(null), b = await end('all'); const { secs: x, ...A } = a, { secs: y, ...B } = b; c.ok(JSON.stringify(A) === JSON.stringify(B) && !A.show && A.mode === 'free', `看完 ${x} 秒、全跳 ${y} 秒，终点一样`, { a, b }); c.ok(y < 2.5, '全跳不超过 2.5 秒');
  },
  async gear(c) {
    await c.dress((d) => { d.stat.runs = 9; d.stat.wins = 8; d.cash = 45000000; d.story.ch = 7; d.street.shops.noodle = 1; d.street.tier = 1; for (const p of ['corner', 'savings', 'jewel', 'central', 'museum', 'reserve']) d.places[p] = { runs: 3, wins: 3, best: 90000, jack: 1 }; d.xp = 1e6; }); const r = await c.st(async () => { const { GEAR, ON_VAN } = await import('/src/data/gear.js'), u = __street, S = __vr.cur, out = { n: 0, all: 0, bad: [], noPart: [] }; __vr.state.d.cash = 4500000000000; for (const id in GEAR) { out.all += GEAR[id].max; for (let lv = __vr.state.d.gear[id] + 1; lv <= GEAR[id].max; lv++) { const q = await u.buy({ kind: 'gear', id, key: 'gear:' + id }); if (q !== true || __vr.state.d.gear[id] !== lv) { out.bad.push(`${id}${lv} ${q}`); break; } out.n++; if (S.indoor && GEAR[id].at?.[0] <= lv) { const P = id === 'tires' ? S.indoor.van.plan.ts /* 换的是轮子本身；钢板买满以后轮眉归钢板画，部件组是空的 */ : ON_VAN.includes(id) ? S.indoor.van.parts[id]?.children.length : S.indoor.player.c.mesh.geometry.userData.parts[id]?.length; if (!P) out.noPart.push(id + lv); } } } out.indoor = !!S.indoor; out.tal = (await u.points()).length; out.badPt = u.bad || []; return out; });
    c.ok(r.n === r.all && !r.bad.length, `装备、货车一级一级买上去，${r.n} / ${r.all} 级`, r); c.ok(r.tal > 0 && !r.badPt.length, `技能点了 ${r.tal} 点`, r); if (r.indoor) c.ok(!r.noPart.length, '有外形的每级在车库里都有那个部件', r.noPart); else c.say('最低画质不搭车库内景，部件这一条要 --q=mid 才查'); await c.shot('gear');
  },
  async pages(c) {
    await c.dress(RICH); const r = await c.st(async () => { const u = __street, S = __vr.cur, out = []; for (const k of ['job', 'gear', 'van', 'skill', 'kit', 'street', 'trophy']) { const q = await u.tab(k); out.push([k, q === true && S.page === k && !!document.querySelector('.p-head h1')?.textContent]); } await u.shut(); const shut = !S.page && document.querySelector('.hub').classList.contains('shut'); await u.reach('barber'); await u.run(.6); return { out, shut, page: S.page, id: S.pane?.id }; });
    c.ok(r.out.every((x) => x[1]), '七页都打得开', r.out); c.ok(r.shut, '面板收得起来', r); c.ok(r.page === 'street' && r.id === 'barber', '点理发店 → 停在那一行', r);
  },
  async guide(c) {
    await c.fresh(); await c.st(() => __street.title({ watch: false })); const said = new Set();
    for (let n = 1; n <= 2; n++) {
      const j = await c.job(); c.ok(j.at === 'street' && !j.err.length, `第 ${n} 单打完`, j); const early = await c.st(() => __vr.cur.hud.guide.on); c.ok(!early, '小票开着的时候不亮'); const h = await c.st(() => __street.home()); c.ok(h.mode === 'free' && !h.bad.length, '回街演完', h);
      const r = await c.st(async () => {
        const u = __street, out = [], V = __vr, st = () => { const d = V.state.d; return { ...Object.fromEntries(Object.entries(d.gear).map(([k, v]) => ['gear:' + k, v])), ...Object.fromEntries(Object.entries(d.tal).map(([k, v]) => ['tal:' + k, v])), ...Object.fromEntries(d.street.build.map((b) => [`${b.k}:${b.id}`, 1])) }; };
        const calm = () => { for (const x of document.getAnimations()) if (x.effect?.getTiming().iterations !== Infinity) try { x.finish(); } catch { /* 停着的不管 */ } };
        for (let i = 0; i < 16 && V.name === 'street' && !V.switching; i++) {
          const S = V.cur; for (let k = 0; k < 90 && !S.hud.guide.on; k++) { calm(); await u.run(.1); } const G = S.hud.guide; if (!G.on) break; await u.run(.4); await new Promise((r) => setTimeout(r, 120)); calm(); await u.run(.3); calm(); /* 面板和亮框都是滑过去的：停稳了让它重新量一次位置，再按 */ if (!G.on) { if (V.ui.stack.length) await u.cards([]); continue; } /* 刚亮就弹了张卡：先把卡看完 */ const now = { ...G.now }, page = S.page, t = document.querySelector('.gd-tip b').textContent, q = document.querySelector('.gd-dim').getBoundingClientRect(), c = Math.min(innerHeight - 4, q.top + q.height * .5); // 票据那种长条：手指在右边的票根上
          let b = document.elementFromPoint(q.right - Math.min(50, q.width / 2), c)?.closest('button'); if (!b) { out.push([now.id, '手指底下没有按钮', t, (document.elementFromPoint(q.right - Math.min(50, q.width / 2), c)?.className || '空') + ` ${[q.left, q.top, q.width, q.height].map(Math.round)} 页 ${page}`]); if (now.id === 'kit' && page === 'kit') { await u.tab('job'); out.pop(); out.push([now.id, 'ok', t]); continue; } break; }
          const a = st(), go = now.id === 'go' && page === 'job', r0 = go ? await u.depart(0) : await u.press(b, .6), z = go ? a : st(), got = Object.keys(z).filter((k) => (z[k] || 0) > (a[k] || 0)); out.push([now.id, got.length ? (got.length === 1 && got[0] === now.key ? 'ok' : `说的是 ${now.key}，买到 ${got}`) : r0 === true || go ? 'ok' : r0, t, got[0] || b.dataset.focus || b.dataset.tab]); if (go) break; await u.run(.3);
        } return { out, at: V.name };
      });
      for (const x of r.out) said.add(x[0]); c.say(r.out.map((x) => `${x[0]}「${x[2]}」→ ${x[3] || ''}`).join('　')); c.ok(r.out.length && r.out.every((x) => x[1] === 'ok'), `第 ${n} 次回街照着按了 ${r.out.length} 下，说什么买到什么`, r.out); if (r.at !== 'heist') { const g = await c.st(() => __street.depart(0)); c.ok(g === 'heist', '出发', g); }
    }
    c.ok(['buy', 'van'].every((k) => said.has(k)), `头两次回街教到了：${[...said].join('、')}`); await c.shot('guide');
  },
  async talk(c) {
    await c.dress(RICH); const r = await c.st(async () => { const S = __vr.cur, u = __street, said = []; if (S.page) { S.close(); await u.run(1.5); } /* 面板开着的时候街上的人不接方向键，先收起来 */ for (const n of S.nodes().filter((x) => x.folk)) { S.talk.tap(n.id); await u.run(.2); said.push(document.querySelector('.say span')?.textContent || ''); await u.run(.5); } return { n: S.nodes().filter((x) => x.folk).length, said }; }); c.ok(r.n > 3 && r.said.every(Boolean), `点了 ${r.n} 个人，都有话说`, r);
    const bad = await c.st(async () => { const m = await import('/src/data/folk.js'); return (JSON.stringify(m).match(/不高兴|生气了|失望|扣好感|好感度/g) || []); }); c.ok(!bad.length, '台词里没有一句“街坊不高兴了”之类', bad);
  },
};

export async function play(name, g, a = {}) {
  const { page } = g, notes = [], c = { args:a,
    see: () => page.evaluate(() => __street.see()), st: (f, x) => page.evaluate(({ f, x }) => (0, eval)(`(${f})`)(x), { f: String(f), x }), say: (m) => notes.push('    ' + m), ok(v, m, more) { notes.push(`${v ? '过' : '没过'}  ${m}${v || more === undefined ? '' : '  ' + JSON.stringify(more).slice(0, 700)}`); return !!v; }, job: (o = {}) => page.evaluate(JOB, o),
    async up() { await loadBots(page, ['bank', 'road', 'kit', 'big', 'chase', 'street']); await page.evaluate((how) => { __street.how = how; }, a.how || 'tap'); if (!a.soon) await page.evaluate(OPEN_ALL);
      await page.evaluate(() => __bots.register('listen',{ when:(S) => S.api.relic?.id === 'parrot', tasks(S) {
        const a = S.api.relic, d = S.grid.van.door;
        if (S.areas.under(a.x,a.z)) return [{ id:'parrotRoom',score:1e6,at:{ x:a.x,z:a.z },until:() => !S.areas.under(a.x,a.z) }];
        if (a.state === 'roof' && S.run.cargo.length) return [{ id:'bringBird',score:1e6,at:{ x:d.x - .2,z:d.z },r:.8,do:'hold',sec:4,until:() => S.phase !== 'play' }];
        return [];
      } }));
    },
    async fresh() { await page.evaluate(async () => { const V = __vr, { fresh } = await import('/src/game/fresh.js'); V.state._swap(fresh(7)); await V.go('street', { mode: 'title' }); }); await c.up(); await page.evaluate(() => __street.run(.6)); }, dress: async (edit, mode = 'free') => { await c.up(); return page.evaluate(DRESS, { edit: String(edit), mode }); },
    async reload() { const u = new URL(page.url()); u.searchParams.delete('fresh'); u.searchParams.delete('mode'); await page.goto(String(u)); await page.waitForFunction(() => globalThis.__vr?.cur && !__vr.switching, null, { timeout: 90000 }); await c.up(); await page.evaluate(() => __street.run(.5)); },
    async shot(n) { if (a.shots) await g.shot(join(resolve(ROOT, a.shots), `${name}-${n}-${a.lang || 'zh'}${a.view ? '-' + a.view : ''}.jpg`)); },
  };
  const n0 = g.errors.length; page.on('console',(m) => { if (m.type() === 'warning' && /演出.*出错|演出收尾/.test(m.text())) g.errors.push(m.text()); }); try { await P[name](c); } catch (e) { c.ok(false, '剧本中断：' + String(e.stack || e).slice(0, 700)); } const err = [...new Set(g.errors.slice(n0))]; if (err.length) c.ok(false, '页面报错：' + err.slice(0, 3).join(' | ').slice(0, 900)); return notes;
}
if (isMain(import.meta.url)) {
  const a = cli(), names = (a._[0] || 'all') === 'all' ? Object.keys(P) : a._[0].split(','), v = SCREENS[a.view] || { w: 1280, h: 800 }; let bad = 0;
  process.env.VR_OFFLINE = '1';
  if (a.matrix) {
    const server = await host();
    try {
      for (const lang of ['zh','en']) for (const view of ['ip13','ipad','deck']) {
        if (a.lang && lang !== a.lang || a.view && view !== a.view) continue;
        const tab = await server.open({ ...SCREENS[view],pad:null,lang,params:'debug&fresh&q=low&noloop&norender' });
        try {
          const notes = await play('views',tab,{ ...a,view,lang });
          console.log(lang,view,notes); if (notes.some((x) => x.startsWith('没过'))) bad++;
        } finally { await tab.close(); }
      }
    } finally { await server.close(); }
    process.exit(bad ? 1 : 0);
  }
  const g = await launch({ params: `debug&fresh&q=${a.q || 'low'}&noloop${a.shots ? '' : '&norender'}`, w: v.w, h: v.h, scale: v.scale || 1, touch: !!v.touch, pad: a.how === 'pad' ? 'deck' : null, lang: a.lang || 'zh' });
  try { for (const n of names) { if (!P[n]) { console.log('没有这段：' + n); bad++; continue; } const t0 = Date.now(), notes = await play(n, g, a), no = notes.filter((x) => x.startsWith('没过')); if (no.length) bad++; console.log(`${no.length ? '没过' : '过'}  ${n}  ${((Date.now() - t0) / 1000).toFixed(0)} 秒`); for (const x of a.v ? notes : no) console.log('    ' + x); } } finally { await g.close(); }
  console.log(bad ? `\n没过 ${bad} 段` : '\n全过'); process.exit(bad ? 1 : 0);
}
