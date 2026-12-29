// 发布前的手柄试玩。node tools/bot-pad.mjs --only=line,street --pad=deck --lang=zh --shots=../shots
// 不写 --only 就分段走完整张表。line 从空档开始，其余各读一份段首存档，进场以后只推 drive 里的假手柄。
// --only=story 从空档连打，--save=文件 每晚回街后存断点，下回原样接着打，--jobs=2 限制这一趟打几晚。war、fair、light 也可用 --save 读这份档，不回写。
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { host, cli, loadBots, ROOT } from './drive.mjs';

const PART = { line: 'deck', street: 'xbox', hands: 'deck', big: 'ps', casino: 'deck', mansion: 'xbox', mint: 'ps', port: 'deck', chain: 'xbox', zero: 'ps', home: 'deck', fair: 'xbox', light: 'deck', war: 'ps', lamps: 'deck', switch: 'ps' };
const START = async ({ id, pad, lang, shots, save, jobs }) => {
  const V = __vr, I = V.input, P = __pad, U = __street, { focus: F } = await import('/src/core/focus.js'), { PAD } = await import('/src/data/tune/input.js'), { prefs } = await import('/src/core/prefs.js');
  const q = (s) => document.querySelector(s), all = (s) => [...document.querySelectorAll(s)], visible = (e) => e?.checkVisibility({ checkVisibilityCSS: true }), sleep = (ms = 0) => new Promise((r) => setTimeout(r, ms)), D = () => V.state.d, S = () => V.cur;
  const log = (...s) => console.log('手柄', ...s), ok = (b, msg) => { if (!b) throw Error(msg + ' / ' + [V.name, S().mode || S().phase, S().page, S().runner?.id, q('.modal h2')?.textContent, F.cur()?.dataset?.focus].filter(Boolean).join(' ')); };
  const wait = async (fn, msg, max = 120) => { const t = Date.now(); for (let i = 0; i < max * 30 && Date.now() - t < 120000;) { if (!V.switching && fn()) return; if (V.switching) { await sleep(15); continue; } V.step(1 / 30); if (++i % 6 === 0) await sleep(); } ok(false, '没等到' + msg); };
  const tap = async (k, sec = .07) => { P.set(k); await U.run(sec); P.set(k, 0); await U.run(.1); }, press = async (s, t) => { const r = await U.press(s, t); ok(r === true, r); }, tab = async (k) => { const r = await U.tab(k); ok(r === true, r); };
  U.how = 'pad'; U.bad = [];
  // 只在段首换档。保留老街自己的进场、选卡、配装、出发和结算，不拦 finish。
  const special = ['casino', 'mansion', 'mint', 'port'].includes(id);
  if (id !== 'line' && id !== 'switch' && (id !== 'story' || save)) {
    const { fresh } = await import('/src/game/fresh.js'), { blank } = await import('/src/game/night.js'), d = save || fresh(5);
    if (!save) {
      if (id === 'street' || id === 'big') { (await import('/tools/pages/street.js')).demo(d); d.xp = 3400; if (id === 'big') { d.story.ch = 1; Object.assign(d.gear, { armor: 6, tires: 4, engine: 6 }); d.night.cards = [blank({ place: 'corner', kind: 'big', seed: 5 })]; } }
      if (id === 'chain' || special) { (await import('/tools/pages/chain.js')).demo(d); d.night.cards = [blank({ place: special ? id : 'savings', kind: special ? 'special' : 'bank', seed: 5 })]; Object.assign(d.gear, { backpack: 6, gloves: 5, shoes: 2, cargo: 10 }); if (!special) Object.assign(d.gear, { armor: 10, tires: 4, nitro: 5 }); }
      if (id === 'hands') { (await import('/tools/pages/zero.js')).late(d); d.night.cards = [blank({ place: 'savings', kind: 'bank', seed: 5 })]; Object.assign(d.gear, { armor: 6, tires: 4, engine: 6, gloves: 4 }); }
      if (id === 'zero') { (await import('/tools/pages/zero.js')).late(d); d.story.finale.act = 1; d.night.cards = [blank({ place: 'zero', kind: 'zero', seed: 5 })]; Object.assign(d.gear, { armor: 6, tires: 4, engine: 6, shoes: 3, gloves: 5 }); }
      if (id === 'home') (await import('/tools/pages/home.js')).won()(d);
      if (id === 'fair' || id === 'lamps') (await import('/tools/pages/lamps.js')).ended(10)(d);
      if (id === 'light') { (await import('/tools/pages/lamps.js')).ended(0)(d); d.special.done.port = 1; d.gear = (await import('/src/game/eco.js')).fairGear(7); }
      if (id === 'war') await (await import('/tools/pages/war.js')).demo(d);
    }
    if (id === 'fair' || id === 'light') ok(d.story.ended, '回家后才能办庙会和点灯'); V.state._swap(d); await V.go('street', { mode: id === 'home' || id === 'story' ? 'title' : 'free' });
  }
  await wait(() => I.pad.on, '接入手柄'); await U.run(.4); ok(I.device === 'pad' && I.pad.kind === pad, '设备不匹配 ' + I.device + '/' + I.pad.kind);
  const ruler = document.createElement('canvas').getContext('2d'), done = new Set(), check = async (name, live = '') => {
    if (done.has(name)) return; done.add(name); await document.fonts.ready; await new Promise(requestAnimationFrame);
    for (const a of document.getAnimations()) if (a.effect?.getTiming().iterations !== Infinity) try { a.finish(); } catch {}
    const c = F.cur(), b = c?.rect ? c.rect() : c?.getBoundingClientRect(), key = c?.dataset?.focus || c?.ariaLabel || c?.textContent?.trim().slice(0, 18) || c?.id || live;
    if (!live) ok(b && b.width && b.height && b.top + b.height / 2 > 0 && b.top + b.height / 2 < innerHeight && b.left + b.width / 2 > 0 && b.left + b.width / 2 < innerWidth, name + ' 焦点不在屏内 ' + key);
    const ps = pad === 'ps', xbox = pad === 'xbox', caps = all('.kc').filter(visible), glyph = { ok: ps ? '✕' : 'A', back: ps ? '○' : 'B', x: ps ? '□' : 'X', y: ps ? '△' : 'Y', run: xbox ? 'LT' : 'L2', toss: xbox ? 'RT' : 'R2' };
    Object.assign(glyph, { action: glyph.ok, throw: glyph.x, tool: glyph.y, brake: glyph.run, nitro: glyph.toss });
    ok(I.device === 'pad' && !caps.some((e) => e.querySelector('kbd') || glyph[e.dataset.k] && glyph[e.dataset.k] !== e.ariaLabel), name + ' 错键帽 ' + caps.map((e) => e.dataset.k + '=' + e.ariaLabel));
    // 看实际字面，跳过图标、单字装饰和被滚出去的内容。视口和截图都是 1 倍。
    const small = new Set(); let min = Infinity;
    for (const e of all('#ui *')) {
      if (!(e instanceof HTMLElement) || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 1) || !visible(e)) continue;
      const f = getComputedStyle(e), r = e.getBoundingClientRect(); if (!e.offsetHeight || !parseFloat(f.fontSize) || r.bottom <= 0 || r.top >= innerHeight || r.left >= innerWidth || r.right <= 0) continue;
      ruler.font = f.fontWeight + ' ' + f.fontSize + ' ' + f.fontFamily; const m = ruler.measureText(lang === 'zh' ? '中' : 'H'), h = Math.round((m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) * r.height / e.offsetHeight);
      if (h < 9) small.add((e.className || e.parentElement.className) + '/' + h); min = Math.min(h, min);
    }
    log(name, key, caps.map((e) => e.ariaLabel).join(' '), '字高', min === Infinity ? '无正文' : min, [...small].join(' ')); ok(!small.size, name + ' 字太小 ' + [...small].join(' '));
    if (shots && (shots === true || shots.includes(name))) await __snap({ name, key, min, box: b && [b.left, b.top, b.width, b.height].map(Math.round), live });
  };
  const pause = async (name) => { await tap('MENU'); await wait(() => q('.pause'), name + ' 暂停', 8); await check(name); await tap('B'); ok(!q('.pause') && !V.paused, 'B 没有继续'); };
  const start = async () => {
    await check('title'); ok(!D().stat.runs, '不是空档'); await press('[data-start]'); await U.run(6); ok(S().mode === 'opening', '没播开场'); await check('opening', '跳过'); await pause('openingPause');
    await wait(() => V.name === 'heist' && S().phase === 'play', '第一单'); await U.run(.25); await check('first', '左摇杆移动'); await pause('pause');
  };
  // 借旧司机算路线。反推圆形死区，交给物理轴和扳机；不往 input.bot 写，也不挪人、补血或跳结算。
  const analog = (x, y) => { const l = Math.hypot(x, y), k = l ? (PAD.in + Math.min(1, l) * (PAD.out - PAD.in)) / l : 0; P.stick('L', x * k, -y * k); };
  const play = async () => {
    const s = S(), r = s.run, p = r.plan, road = V.name === 'escape', coach = !!s.api?.coach, place = r.place.id, who = road ? p.act === 3 || p.mini === 'mini1' ? 'road3' : 'road' : coach ? 'coach' : p.act === 1 ? 'zero1' : p.act === 2 || p.mini === 'mini3' ? 'zero2' : p.mini === 'mini2' ? 'casing' : p.big ? p.big === 'fakecat' ? 'fakecat' : 'big' : r.place.kind === 'special' ? place : 'bank';
    const body = new __bots.Body(s, { skill: 'good', seed: 1, leave: 'auto' }), driver = (n) => ({ ...__bots.drivers.get(n), mem: {} }), main = driver(who), drv = [main], dt = 1 / 30;
    ok(main.when(s), '司机不对 ' + who); if (!road && !main.home && !coach) drv.push(driver(['port','mint','casino'].includes(who) ? 'bank' : '_home'));
    // 专门练开锁和防倒：只给司机排取货顺序，提早到路口刹车等一次围堵。
    if (id === 'hands' && !road) { const { Bot } = await import('/tools/bots/bank.js'); body.bank = new Bot(s, {}); body.bank.plan = ['box','gold']; }
    const pins = ['A','X','Y','LT','RT']; let aimed = false, n = 0, count = 0, mash = 0, sway = 0, pick = 0, danger = 0, taps = 0;
    for (; n < 30 * 320 && !V.switching && S() === s && !V.ui.stack.length; n++) {
      const b = body.step(dt, drv), v = b.move || { x: 0, y: 0 };
      if (who === 'port' && n < 4) P.set('VIEW', +(n % 2 === 0));
      if (coach && s.api.coach.step === 6) { const a = s.grid.van.door; b.action = body.go(b, a.x - .2, a.z, { near: .6 }); }
      if (who === 'mint') count = Math.max(count, s.mods.list.find((m) => m.id === 'place/mint').press.roll);
      if (who === 'mansion') count = Math.max(count, s.api.host.layer);
      if (who === 'port') count = Math.max(count, s.api.port.opened.length);
      if (who === 'casino') count = body.tasks.feed || 0;
      if (s.crack?.lock) { if (b.action) pick++; if (!done.has('lock')) await check('lock', '点按开锁'); }
      if (s.player?.held?.kind === 'stack') { sway++; danger = Math.max(danger, s.player.held.danger || 0); if (id === 'hands' && danger > .1 && !done.has('stack')) await check('stack', '扶稳金条'); }
      if (s.player?.grab) { b.action = n % 6 < 3; b.throw = !b.action; }
      if (road && id === 'hands' && n > 180 && n < 800 && !mash) { v.y = -1; v.x = 0; b.throw = false; }
      if (road && s.police.bust > .1) { if (n % 4 === 0) mash++; b.action = n % 8 < 4; b.throw = !b.action; }
      analog(v.x, v.y); P.set('A', +!!b.action); P.set('Y', +!!b.tool); P.set('LT', road ? Math.max(0, -v.y) : +!!b.run); P.set('RT', +!!b.throw);
      if (coach && s.player.held?.kind === 'sack' && (b.throw || s.player.charge)) { const a = s.grid.van, h = s.player.pos, x = a.x - h.x, z = a.rear - h.z, l = Math.hypot(x, z) || 1; P.stick('R', x / l, z / l); } else P.stick('R', 0, 0);
      V.step(dt); if (s.player?.grab && (I.btn('action').pressed || I.btn('throw').pressed)) { taps++; if (!done.has('mash')) await check('mash', '连按挣脱'); }
      if (I.point.on && I.btn('throw').down) { aimed = true; if (s.player.charge > .08) await check('aim', '右摇杆瞄准'); }
      if (n === 120 && !V.switching) await check(road ? p.act ? 'road3' : 'escape' : who, road ? '左摇杆转向' : '左摇杆移动');
      if (n % 90 === 0 || s.phase === 'done') await sleep();
    }
    for (const k of pins) P.set(k, 0); analog(0, 0); P.stick('R', 0, 0); await sleep();
    log(who, place, Math.round(n * dt) + '秒', '装车' + r.cargo.length, JSON.stringify(body.tasks), r.busted ? '被抓' : r.escaped ? '脱身' : s.loseKind || '', '震动' + P.log.length, '地点操作' + count, '叠金帧' + sway, '摆幅' + danger.toFixed(2), '开锁' + pick + '/' + (r.boxes || 0), '挣脱连按' + taps, '突围连按' + mash);
    if (id === 'hands' && !road) ok(pick && r.boxes && sway, '没练到开锁或叠金');
    if (special && !road) ok(count > 0 && r.cargo.length > 0, '没用上地点机关或没装车');
    ok(n < 30 * 320 && !I.bot, '超时或绕过了手柄 ' + who); if (coach) ok(aimed && r.cargo.length && !r.busted, '第一单没瞄准、装车或脱身'); if (id === 'big' && !road) ok(r.bigHome, '没搬回大件');
    if ((id === 'line' || id === 'story' && !D().stat.runs) && road) ok(r.escaped, '第一单撤离没成功');
    return who;
  };
  const receipt = async () => {
    await wait(() => q('.result [data-focus=back]') && visible(q('.result .r-foot')), '小票'); await U.run(.4); await check('receipt'); await pause('billPause'); await press('.result [data-focus=back]');
    const h = await U.home({ max: 180 }); ok(!h.bad.length && h.mode === 'free', JSON.stringify(h)); log('回街', h.shows.join(' '), h.taps); await wait(() => !S().after, '横幅收起'); await U.cards(U.bad);
  };
  const departure = async (i = 0) => {
    await tab('job'); const c = D().night.cards[i]; if (S().pick !== i) await press(q('.strip [data-card="' + i + '"]') || '[data-focus="bank-' + c.place + '"]'); if (S().pick !== i) await press('[data-focus=card' + i + ']'); ok(S().pick === i, '选错了牌');
    await press('.panel .go-btn'); await wait(() => V.name !== 'street' || q('.zk-page'), '出发');
  };
  const home = async () => {
    await wait(() => S().runner?.id === 'home:drive', '送猫回家'); await U.run(2); await check('drive', '摇杆开车'); await pause('homePause');
    analog(.4, .6); await U.run(2); analog(0, 0); await wait(() => S().runner.id === 'home:hoist', '绞盘'); await tap('A', 2);
    await wait(() => S().runner.id === 'home:fair', '回家庙会'); await U.run(3); await tap('A'); await check('homeFair', '礼花');
    await wait(() => F.cur()?.dataset?.focus === 'homedone', '签收单'); await check('signed'); await tap(id === 'home' ? 'B' : 'A'); await wait(() => D().story.ended && S().mode === 'free', '结局回街');
  };
  const trip = async () => {
    const legs = []; let more = id === 'chain' || id === 'story' && !done.has('chain-pick');
    for (let k = 0; k < 22; k++) {
      await wait(() => V.ui.stack.length || (V.name === 'street' ? ['home','free'].includes(S().mode) : V.name === 'escape' ? S().van && !S().over && !S().finished : S().phase === 'play'), '下一段');
      if (q('.zk-page')) { await check('pack' + D().story.finale.act); await press('.zk-page [data-focus=go]'); continue; }
      if (q('.cj-page')) {
        const step = q('.cj-page').dataset.step; await check('chain-' + step);
        if (step === 'ask' && more) { more = false; await press('.cj [data-focus=more]'); }
        else if (step === 'pick') { await press('.p3-card'); await wait(() => q('.cj-this'), '连环劫选卡'); }
        else if (step === 'cards') await press('.cj-this'); else { await tap('B'); await wait(() => !q('.cj-page'), '连环劫 B 回街'); } continue;
      }
      if (q('[data-focus=war-home]')) { await U.run(2); await check('reply'); await press('[data-focus=war-home]'); await wait(() => V.name === 'street', '战书回街'); break; }
      if (V.ui.stack.length) { await press(V.ui.stack.at(-1).el.querySelector('.modal-btns button')); continue; }
      if (V.name === 'street') { if (S().mode === 'home') { if (D().story.finale.act === 4 && !D().story.ended) await home(); else await receipt(); } break; }
      legs.push(await play());
    }
    ok(V.name === 'street' && !V.switching, '没有回街'); if (id === 'chain') ok(legs.filter((x) => x === 'bank').length >= 2 && !D().chain, '连环劫没有打满两站');
    if (id === 'zero') ok(['zero1','zero2','road3'].every((x) => legs.includes(x)) && D().story.ended, '零号三幕没有打完'); if (id === 'big') ok(D().story.got.coin, '金币没带回街'); if (special) ok(legs.includes(id) && legs.includes('road'), '没玩到特殊地点或撤离');
  };
  const street = async () => {
    const silent = P.log.length; await check('job'); await pause('streetPause'); await press('[data-focus=set]'); await check('settings'); const setting = F.cur(); await pause('settingsPause'); ok(F.cur() === setting, '暂停没回到当前设置');
    const row = () => all('.set-row').find((e) => /震动|Rumble/.test(e.textContent)); ok(row() && P.log.length === silent, '没震动选项或翻页时震动');
    await press(row().querySelector('.seg:last-child')); ok(!prefs.rumble, '没关掉震动');
    P.stick('R', 0, 1); await U.run(1.2); P.stick('R', 0, 0); await check('scroll'); const save = q('.settings .row-btns button'); await press(save); ok(q('.save-box') && !F.cur().matches('input,textarea'), '存档码要键盘'); await check('save'); await tap('B'); ok(F.cur() === save, '存档码没还焦点'); await tap('B'); ok(F.cur()?.dataset?.focus === 'set', '设置没还焦点');
    for (const k of ['gear','van','skill','kit','street','trophy']) {
      await tab(k); await check(k);
      if (k === 'gear' || k === 'van') { const n = q('.panel [data-focus^="g-"].can'), cash = D().cash; ok(n, '没有能买的'); await press(n, .6); ok(D().cash < cash, '没买到 ' + k); }
      if (k === 'skill') ok((await U.points()).length, '没点技能 ' + U.bad);
      if (k === 'kit') {
        const bag = () => D().kit.sets[D().kit.cur].items, n = bag()[0]; await press('[data-focus=slot0]'); ok(!bag().includes(n), '没拿下来'); await press('.kp-tile[data-focus="' + n + '"]'); ok(bag().includes(n), '没放回去');
        if (visible(q('[data-focus=pen]'))) { await press('[data-focus=pen]'); await press('.name-in button'); await press('[data-focus=named]'); ok(D().kit.sets[D().kit.cur].name, '没起名'); }
      }
    }
    ok(P.log.length === silent, '关了震动还响'); await tap('B'); ok(!S().page, 'B 没收起'); await tab('job'); await departure(); await wait(() => S().phase === 'play', '第二单'); await pause('departPause');
  };
  const board = async (which) => { await U.shut(); await U.run(.6); const r = await U.reach('board'); ok(r === true, r); if (q('.wr-board')) await press('[data-focus=board-' + which + ']'); };
  if (id === 'street') await street();
  else if (id === 'line' || id === 'story') {
    if (!save) { await start(); await trip(); ok(D().stat.runs === 1 && D().street.shops.noodle && P.log.length, '第一单没点灯或没震动'); await check('after'); if (id === 'story') await __keep(D()); }
    else { await press('[data-start]'); await wait(() => S().mode === 'free', '续档'); }
    if (id === 'story') {
      const { CHAPTERS } = await import('/src/data/chapters.js');
      for (let i = 0; i < jobs && !D().story.ended; i++) {
        await U.cards(U.bad); await U.shop({ policy: 'best' }); await U.points(); await U.pockets(); ok(!U.bad.length, U.bad.join(' ')); await tab('job');
        // 老银行还有没接回来的老物件时也回去，凑齐一套才能翻出新的特殊地点。
        const c = D().night.cards, here = CHAPTERS[D().story.ch - 1]?.place, next = [c.findIndex((x) => x.kind === 'special' && !D().special.done[x.place]), c.findIndex((x) => ['big','mini','zero'].includes(x.kind)), c.findIndex((x) => x.kind === 'bank' && x.shadow), c.findIndex((x) => x.kind === 'bank' && x.place === here)].find((j) => j >= 0) ?? 0;
        await departure(next); await trip(); log('第', D().stat.runs, '单，第', D().story.ch, '章'); await __keep(D());
      }
      if (jobs === 80) ok(D().story.ended, '没到结局');
    }
  } else if (id === 'home') { await press('[data-start]'); await home(); }
  else if (id === 'war') {
    await board('war'); await press('[data-focus=war-tab-write]'); await check('write'); await press('[data-focus=war-tab-take]'); await check('take');
    ok(D().recent.length, '这份档还没有能写战书的普通单'); const code = D().recent[0].replaceAll('-', ''); await press('[data-focus="code-' + code[0] + '"]'); const letter = F.cur(); await pause('warPause'); ok(F.cur() === letter && q('.code-in input').value === code[0], '战书暂停后输入或焦点丢了'); await tap('X'); ok(!q('.code-in input').value, '删字失败'); for (const c of code) await press('[data-focus="code-' + c + '"]'); ok(F.cur()?.dataset?.focus === 'war-go', '手柄输完战书没认出来'); await check('dare'); await tap('A'); await wait(() => V.name === 'heist', '应战'); await trip(); ok(done.has('reply'), '没回信');
  } else if (id === 'light') {
    await board('fest'); await check('wall'); await press('[data-focus=lamp-port]'); ok(F.cur()?.dataset?.focus === 'lamp-go', '选中吊车灯没到出发按钮'); await check('crane'); await tap('A'); await wait(() => V.name === 'heist', '去点吊车灯'); await trip(); ok(D().lamps.port, '没点亮吊车灯');
  } else if (id === 'fair' || id === 'lamps') {
    if (id === 'fair' && save) {
      // 主线刚打完，身上未必还够办庙会。按卡片再跑几趟，钱和花费都用游戏自己的账。
      const { canBuy } = await import('/src/game/eco.js');
      for (let i = 0; i < 10 && canBuy(D(), 'fest').why === 'cash'; i++) {
        const c = D().night.cards, k = c.findIndex((x) => x.kind === 'special'); await departure(Math.max(0, k)); await trip(); log('办庙会攒到', D().cash);
      }
      ok(canBuy(D(), 'fest').ok, '没攒够庙会的钱');
    }
    const cash = D().cash; await board('fest'); await check('lamps'); await press(all('.lamps .modal-btns button')[id === 'fair' ? 0 : 1]);
    if (id === 'fair') { await wait(() => q('.ff-end'), '摆摊'); ok(D().cash < cash, '庙会没扣钱'); analog(.6, .8); await U.run(6); analog(0, 0); await tap('A'); await check('fair', '礼花'); await pause('fairPause'); await U.run(.5); ok(visible(q('.ff-end')) && S().mode !== 'free', '恢复时顺带散场了'); await tap('B'); }
    else { await wait(() => S().runner.id === 'lanterns', '灯会'); await U.run(5); await pause('lampsPause'); await wait(() => q('.lp-end'), '灯会结尾'); await U.run(2); await check('outro'); await tap('B'); }
    await wait(() => S().mode === 'free', '散场');
  } else if (id === 'switch') {
    await press('[data-start]'); await tap('A', .6); await wait(() => V.name === 'heist' && S().phase === 'play', '进门'); await U.run(.5);
    // 换设备只在这一段做，拿不会操作角色的键和空移鼠标测提示。切回手柄也不用点页面。
    ok(V.audio.ctx, '手柄没有启动声音'); const keyboard = () => ok(I.device === 'kbm' && all('.kc kbd').some(visible), '没换成键盘图标');
    document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'ShiftLeft', bubbles: true })); document.body.dispatchEvent(new KeyboardEvent('keyup', { code: 'ShiftLeft', bubbles: true })); keyboard();
    P.stick('R', .8, 0); await U.run(.07); P.stick('R', 0, 0); await check('padAgain', '右摇杆');
    for (const x of [40,120]) V.engine.canvas.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', bubbles: true, clientX: x, clientY: 80 })); keyboard();
    await tap('LT'); await check('padRun', '奔跑');
    P.off(); await wait(() => V.paused && q('.p-warn'), '断线暂停', 10); ok(I.device === 'kbm' && q('.pause kbd'), '断线没换键帽'); P.on(); await U.run(.3); await check('replug'); await tap('B'); ok(!V.paused, '重连没恢复'); await tap('MENU'); await wait(() => q('.pause'), '重新暂停'); await tap('MENU'); ok(!V.paused && !q('.pause'), 'Start 不能继续');
  } else { await departure(); await trip(); }
  ok(!U.bad.length, U.bad.join(' ')); return { stops: done.size, far: U.keysMax, rumble: P.log.length };
};

const a = cli(), only = a.only ? a.only.split(',') : Object.keys(PART), dir = a.shots && resolve(ROOT, a.shots);
if (only.some((k) => !(k in PART) && k !== 'story') || a.pad && !['xbox','ps','deck'].includes(a.pad)) throw Error('段名 ' + [...Object.keys(PART), 'story'].join(',') + '，手柄 deck,xbox,ps');
if (dir) mkdirSync(dir, { recursive: true });
const H = await host(); let bad = 0;
try {
  for (const id of only) {
    const t = Date.now(), lang = a.lang || 'zh', pad = a.pad || PART[id] || 'deck', save = ['story','war','fair','light'].includes(id) && a.save && (id !== 'story' || existsSync(a.save)) ? JSON.parse(readFileSync(a.save, 'utf8')) : null;
    const g = await H.open({ w: 1280, h: 800, pad, lang, params: 'debug&fresh&noloop&norender&q=' + (a.q || 'low'), init: () => { globalThis.desktop = { deck: true }; let n = 7; Math.random = () => (n = n * 16807 % 2147483647) / 2147483647; } });
    try {
      g.page.on('console', (m) => { if (m.text().startsWith('手柄')) console.log(id, m.text()); });
      await loadBots(g.page, ['street','bank','big','road3','zero1','zero2','casino','mint','mansion','port']);
      await g.page.exposeFunction('__keep', (d) => { if (a.save) writeFileSync(a.save, JSON.stringify(d)); });
      if (dir) await g.page.exposeFunction('__snap', async (meta) => {
        const file = resolve(dir, [lang,pad,id,meta.name].join('-')); await g.page.evaluate(() => { const r = __vr.engine.renderer; r.info.autoReset = false; r.info.reset(); });
        await g.shot(file + '.jpg'); const frame = await g.page.evaluate(() => { const r = __vr.engine.renderer; r.info.autoReset = true; return [r.info.render.triangles, r.info.render.calls]; });
        writeFileSync(file + '.json', JSON.stringify({ id, lang, pad, ...meta, frame })); console.log(meta.name, ...frame);
      });
      const r = await g.page.evaluate(START, { id, pad, lang, shots: dir && (a.frames?.split(',') || true), save, jobs: +(a.jobs || 80) }); if (g.errors.length) throw Error(g.errors.join('\n')); console.log('过', id, pad, lang, Math.round((Date.now() - t) / 1000) + '秒', r);
    } catch (e) { bad++; console.error('没过', id, e.stack.slice(0, 850), g.errors.slice(0, 3)); } finally { await g.close(); }
  }
} finally { await H.close(); }
if (bad) process.exitCode = 1;
