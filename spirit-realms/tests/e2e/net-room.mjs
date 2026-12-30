/**
 * 联机试玩：真实服务器 + 两个浏览器页面，从开房一路玩到秘境、掉线与停机。
 *   node tests/e2e/net-room.mjs              全程（软件渲染约 6 分钟）
 *   node tests/e2e/net-room.mjs 掉线 重启      只跑名字里含这些字的章节（开头两章总会跑；「伤害」要先跑「换装」，「重进」要先跑「组队」）
 * 环境变量见 lib.mjs。备货、升级、生成野兽用调试命令，其余走真实界面与键鼠。截图在 E2E_OUT。
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join as path } from 'node:path';
import { dist, launch, sleep } from './lib.mjs';
import { answer, bot, ease, flakyLink, gameServer, host, joinRoom, lobby, newPage, ok, rooms, takeFx } from './net-lib.mjs';

const only = process.argv.slice(2), chapters = []; const chapter = (name, fn, must = false) => chapters.push({ name, fn, must });
const web = dist(), srv = await gameServer({ web }), link = await flakyLink(srv.port), b = await launch(); let a, c, code;
/** 某页看到的玩家：名字 → 实体 */
const sees = g => g.ev(() => Object.fromEntries([...window.__app.store.ents.values()].filter(e => e.v.k === 'player').map(e => [e.v.name, { id: e.id, x: e.x, y: e.y, z: e.z, anim: e.anim, gear: e.v.gear, down: !!e.v.downed, hpr: e.hpr }])));
const chat = g => g.ev(() => window.__app.store.chat.value.map(m => `${m.from}：${m.text}`)), panel = g => g.ev(() => window.__app.ui.current), send = (g, cmd) => g.ev(c => window.__app.send(c), cmd), world = g => g.ev(() => window.__app.store.info?.key);
const until = async (f, why, ms = 12000) => { const t = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) throw new Error('等不到：' + why); await sleep(150); } };
const count = (g, id) => g.count(id);
/** 两人并肩站到出生点 */
const gather2 = async (r = 3) => { await a.close(); await c.close(); const p = await a.me(); await c.cheat(`tp ${p.x + r} ${p.z}`); await until(async () => { const q = await c.me(); return Math.hypot(q.x - p.x, q.z - p.z) < r + 3; }, '乙来到甲身边'); };

chapter('开房', async () => {
  a = await newPage(b, srv.url, '甲'); code = await host(a, { name: '四海', password: 'moon' }); ok(/^[A-Z0-9]{5}$/.test(code), '没有房间码'); ok(!(await rooms(srv.url)).length, '未公开的房间出现在大厅'); const [r] = await rooms(srv.url, code); ok(r.locked && r.players === 1 && r.name === '四海', '房间列表不对'); return code;
}, true);
chapter('口令与加入', async () => {
  c = await newPage(b, link.url, '乙'); await joinRoom(c, code, 'wrong'); await until(async () => (await c.text('.notice')).includes('口令不对'), '口令不对的提示'); await c.p.getByRole('button', { name: '重输口令' }).click(); await answer(c, 'moon'); await c.ready();
  const s = await sees(a); ok(s['乙'] && s['甲'], '甲看不到乙'); ok(Math.hypot(s['乙'].x - s['甲'].x, s['乙'].z - s['甲'].z) > 0.8, '两人叠在同一点'); await a.cheat('god', 'time 10', 'weather clear'); await c.cheat('god');
}, true);
chapter('错误的房间码', async () => { const g = await newPage(b, srv.url, '迷路'); await lobby(g); await g.p.locator('.codein').fill('ZZZZZ'); await g.p.getByRole('button', { name: '加入', exact: true }).click(); await until(async () => /没有房间 ZZZZZ/.test(await g.text()), '查无此房的提示'); await g.ctx.close(); });
chapter('移动同步', async () => {
  const n = (await sees(a))['乙']; await c.grab(); await c.down('KeyW'); const seen = new Set(); for (let i = 0; i < 14; i++) { seen.add((await sees(a))['乙'].anim); await sleep(100); } await c.up(); await sleep(600); const m = (await sees(a))['乙'], own = await c.me();
  ok(seen.has('walk') || seen.has('run'), '甲没看到走路动作：' + [...seen]); ok(Math.hypot(m.x - n.x, m.z - n.z) > 1.5, '位置没变'); ok(Math.hypot(m.x - own.x, m.z - own.z) < 0.5, '两边位置不一致'); return `走了 ${Math.hypot(m.x - n.x, m.z - n.z).toFixed(1)} 米`;
});
chapter('聊天、表情与标记', async () => {
  await a.grab(); await a.key('Enter'); await a.p.keyboard.type('在吗 hello', { delay: 20 }); await a.p.keyboard.press('Enter'); await until(async () => (await chat(c)).includes('甲：在吗 hello'), '乙收到聊天'); ok((await c.text('.chat')).includes('在吗'), '聊天没有显示出来');
  await takeFx(c); await a.p.keyboard.press('u'); await a.p.keyboard.press('1'); await until(async () => (await takeFx(c, { f: 'emote' })).some(e => e.e === 'hi'), '乙看到表情'); ok((await a.me()).sel === -1, '选表情的数字键漏给了快捷栏');
  await a.p.keyboard.press('y'); await until(() => c.ev(() => [...document.querySelectorAll('.pins .pin')].some(e => /甲：/.test(e.textContent) && e.style.display !== 'none')), '乙的画面上出现标记', 8000).catch(async e => { throw new Error(e.message + ' ' + JSON.stringify([await c.ev(() => window.__fx.filter(e => e.f === 'mark')), await c.text('.pins')])); }); await gather2(); await sleep(500); await a.shot('联机-标记');
});
chapter('换装与灵兽', async () => {
  await a.cheat('lv 40', 'beast all 40'); await c.cheat('lv 40', 'beast all 40'); await a.panel('KeyK', 'array'); await a.close(); const put = (g, m) => g.ev(m => { const A = window.__app; for (const [slot, sp] of Object.entries(m)) A.send({ c: 'loadout', slot, uid: A.store.beasts.value.find(x => x.sp === sp).uid }); }, m); await takeFx(c);
  await put(a, { weapon: 'leafox', wing: 'galehawk', relic: 'voltel', armor: 'pebblehog', r1: 'cindercub', f1: 'yetimp' }); await until(async () => (await sees(c))['甲'].gear.weapon === 'leafox', '乙看到甲的兵'); // 六条换装命令有时跨帧，第一条到达时其余位置还没上身。
  await until(async () => {
    const gear = (await sees(c))['甲'].gear;
    return gear.wing === 'galehawk' && gear.relic === 'voltel' && gear.armor === 'pebblehog' && await c.ev(() => window.__fx.filter(e => e.f === 'morph').length >= 4);
  }, '乙看到甲的四位幻化');
  const fx = await takeFx(c, { f: 'morph' }); ok(fx.length >= 4, '乙没收到幻化演出');
  await put(c, { weapon: 'cindercub', armor: 'pebblehog' });
  await until(async () => { const g = (await sees(a))['乙'].gear; return g.weapon === 'cindercub' && g.armor === 'pebblehog'; }, '甲看到乙的兵甲'); ok((await c.near({ k: 'beast', sp: 'yetimp' })).length, '乙看不到甲的随行'); await c.shot('联机-换装');
});
chapter('幻技、伤害与共享经验', async () => {
  await gather2(); await a.cheat('kill 60'); const x0 = await c.ev(() => window.__app.store.profile.value.xp); await a.grab(); await a.cheat('spawn pebblehog 25 2'); await a.until(() => [...window.__app.store.ents.values()].some(e => e.v.sp === 'pebblehog' && e.v.data?.mode === 'wild'), null, 8000, '野兽现身'); const [f] = await a.near({ k: 'beast', sp: 'pebblehog', wild: true }); await takeFx(c);
  const v = a.p.viewportSize(); let l;
  // 野兽会挪步，一发可能打空：落空就重新对准再放，三发都没有才算没看到
  for (let i = 0; !l && i < 3; i++) { await a.until(() => !window.__app.store.vit.value.cd.weapon?.[0], null, 20000, '兵器幻技就绪'); const [t] = i ? await a.near({ k: 'beast', sp: 'pebblehog', wild: true, alive: true }) : [f]; await a.aimAt((t ?? f).id); await a.p.mouse.click(v.width / 2, v.height / 2, { button: 'right' }); l = await until(async () => { const l = await c.ev(() => window.__fx.slice()); return l.some(e => e.f === 'cast' && e.key === 'weapon') && l.some(e => e.f === 'dmg') && l; }, '乙看到甲的幻技与伤害', 6000).catch(e => { if (i === 2) throw e; }); } const you = await a.ev(() => window.__app.store.you); ok(l.some(e => e.f === 'cast' && e.src === you), '施法者不对');
  const hp = g => g.ev(id => window.__app.store.ents.get(id)?.hpr ?? 0, f.id); ok(Math.abs(await hp(a) - await hp(c)) < 0.35, '两边血量差得太多'); await a.shot('联机-战斗'); const left = () => a.near({ k: 'beast', sp: 'pebblehog', wild: true, alive: true, r: 25 });
  for (let i = 0; i < 24; i++) { const [t] = await left(); if (!t) break; await a.aimAt(t.id, 0.5, 30); await a.hold(1200, async () => !(await a.near({ id: t.id, alive: true })).length); } ok(!(await left()).length, '没打死'); await until(async () => await c.ev(() => window.__app.store.profile.value.xp) > x0, '旁观的乙分到经验'); const d = await a.near({ k: 'drop', r: 15 }); return `地上 ${d.length} 份掉落，谁走近谁拾取`;
});
chapter('两人绝技互见', async () => {
  await gather2(1.5); const pair = [a, c];
  await Promise.all(pair.map(async g => {
    await g.cheat('heal'); await takeFx(g);
    await g.until(() => window.__app.store.vit.value.ult >= 100 && !!window.__app.store.loadout.value.compiled.ult, null, 5000, '四主位至少两只且真气满');
  }));
  // 打法跟着甲位灵兽走：甲换成青叶狐放九刃，乙留着石甲豚放金钟，一次看两种
  await a.ev(() => { const s = window.__app.store; window.__app.send({ c: 'loadout', slot: 'armor', uid: s.beasts.value.find(b => b.sp === 'leafox').uid }); }); await c.ev(() => { const s = window.__app.store; window.__app.send({ c: 'loadout', slot: 'armor', uid: s.beasts.value.find(b => b.sp === 'pebblehog').uid }); }); await sleep(800);
  await Promise.all(pair.map(g => g.until(() => !!window.__app.store.loadout.value.compiled.ult && window.__app.store.vit.value.ult >= 100, null, 5000, '换甲后仍能变身')));
  const style = { 甲: 'nine', 乙: 'brace' };
  for (const g of pair) { await g.grab(); await g.key('KeyV'); }
  for (const [g, who] of [[a, '甲'], [c, '乙']]) await g.until(k => window.__app.store.vit.value.ultOn?.style === k, style[who], 6000, who + '变身成 ' + style[who]);
  await a.cheat('spawn pebblehog 60 4');
  // 同一批野兽，分别锁最近的一只，用正常攻击攒够两人的九格。
  const full = async g => g.ev(() => {
    const a = window.__app, s = a.store, p = s.me, v = s.vit.value;
    if (v.ultOn?.seg === 9) return true;
    const d = u => Math.hypot(u.x - p.x, u.z - p.z);
    const e = [...s.ents.values()].filter(u => u.v.sp === 'pebblehog' && u.v.data?.mode === 'wild' && u.hpr > 0).sort((x, y) => d(x) - d(y))[0];
    if (e) {
      const aim = { x: e.x, y: e.y + .7, z: e.z, rot: Math.atan2(e.x - p.x, e.z - p.z), pitch: 0, target: e.id };
      if (!v.cd.weapon) a.send({ c: 'cast', key: 'weapon', aim });
      a.send({ c: 'attack', aim });
    }
    return false;
  });
  await until(async () => (await Promise.all(pair.map(full))).every(Boolean), '两人各攒九格', 19000);
  for (const g of pair) { ok(await g.p.locator('.core.art.charged').count(), '绝技键未亮'); await g.key('KeyV'); }
  for (const [g, name] of [[a, '乙'], [c, '甲']]) {
    const id = (await sees(g))[name].id;
    await g.until(([id, k]) => window.__fx.some(e => e.f === 'ultburst' && e.src === id && e.style === k && e.n === 9), [id, style[name]], 7000, '看到' + name + '的绝技');
    ok(await g.ev(() => !!window.__app.store.vit.value.ultOn), '绝技后退出变身');
  }
  await a.cheat('kill 60'); return '两人各放一次，甲看到乙的金钟，乙看到甲的九刃';
});
chapter('倒地与救起', async () => {
  await a.cheat('kill 60'); await gather2(); await c.cheat('god', 'kill me'); await c.until(() => window.__app.ui.current === 'death', null, 8000, '乙的倒地界面'); await sleep(400); await c.shot('联机-倒地'); ok((await c.text('.death')).includes('甲'), '倒地界面没说谁在附近'); await until(async () => (await sees(a))['乙'].down, '甲看到乙倒地');
  const q = (await sees(a))['乙']; await a.walk(q.x, q.z, { r: 1.7, ms: 15000 }); await a.until(() => window.__app.ctl.hud.focus.value?.acts[0]?.label === '救起', null, 5000, '救起提示'); await a.shot('联机-救人'); await a.key('KeyF'); await until(async () => !(await sees(a))['乙'].down, '乙被救起', 9000); await c.until(() => window.__app.ui.current !== 'death', null, 3000, '乙的倒地界面关上'); const m = await c.me(); await c.cheat('god', 'heal'); return `起身 ${m.hp}/${m.maxHp}`;
});
chapter('箱子同开', async () => {
  await a.cheat('kill 80', 'give wood 60', 'give stone 40'); await gather2(); const m = await a.me(); let id = 0; for (const [dx, dz] of [[1.8, 1.8], [-1.8, 1.8], [2.4, -1.8], [-2.4, -1.8], [0, 3.6], [4, 0]]) { await send(a, { c: 'build', bld: 'chest_wood', x: m.x + dx, y: m.y, z: m.z + dz, rot: 0 }); await sleep(500); id = (await a.near({ k: 'bld', def: 'chest_wood', r: 9 }))[0]?.id; if (id) break; } ok(id, '箱子没放下');
  const e = (await a.near({ id }))[0]; for (const [g, s] of [[a, 1], [c, -1]]) { await g.walk(e.x + s * 1.1, e.z, { r: 0.7, ms: 12000 }); await g.face(e.x, e.z, e.y + .45); await g.until(id => window.__app.ctl.hud.focus.value?.id === id, id, 6000, '箱子提示'); await g.key('KeyF'); await g.until(() => window.__app.ui.current === 'chest', null, 6000, '箱子界面'); }
  const wood = await count(a, 'wood'), cell = (g, z, n) => g.p.locator(`[data-dz^="${z}:"]`).nth(n), slot = await a.ev(() => window.__app.store.bag.value.findIndex(s => s?.id === 'wood')), n0 = await a.ev(i => window.__app.store.bag.value[i].n, slot); await a.shot('联机-箱子'); await cell(a, 'b', slot).click(); await until(async () => /木材|\d/.test(await cell(c, 'c', 0).innerText()), '乙的箱子界面同步出木材'); ok(await count(a, 'wood') === wood - n0, '甲的木材没扣');
  const w1 = await count(c, 'wood'); await Promise.all([cell(a, 'c', 0).click(), cell(c, 'c', 0).click()]); await sleep(900); const sum = await count(a, 'wood') - (wood - n0) + await count(c, 'wood') - w1; ok(sum === n0, `两人同时取，总数应为 ${n0}，实为 ${sum}`); await a.close(); await c.close(); return `一叠 ${n0} 只被取走一次`;
});
chapter('组队秘境', async () => {
  await a.cheat('give realmkey 9', 'tp rift'); await sleep(600); await gather2(2); await a.cheat('kill 80'); const [r] = await a.near({ k: 'bld', def: 'riftgate', r: 40 }); ok(r, '附近没有裂门'); for (const g of [a, c]) { await g.walk(r.x, r.z, { r: 3.4, ms: 15000 }); await g.face(r.x, r.z); }
  await a.until(() => window.__app.ctl.hud.focus.value?.acts[0]?.label === '窥探秘境', null, 6000, '裂门提示'); await a.key('KeyF'); await a.until(() => window.__app.ui.current === 'rift', null, 6000, '裂门界面'); await a.click('踏入裂门'); await a.until(() => !!document.querySelector('.launch .mates'), null, 6000, '集结倒计时'); await c.until(() => /正在开启|集结|裂门/.test(document.querySelector('#ui')?.innerText ?? ''), null, 4000, '乙看到集结消息');
  await c.key('KeyF'); await c.until(() => window.__app.ui.current === 'rift', null, 6000, '乙的裂门界面'); await c.shot('联机-集结'); await c.click('同行'); for (const g of [a, c]) await g.until(() => window.__app.store.info?.key.startsWith('realm:') && !!window.__app.store.realm.value, null, 40000, '进入秘境'); ok(await world(a) === await world(c), '不在同一处秘境');
  await a.ready(); await c.ready(); await sleep(1500); await a.shot('联机-秘境'); const q = (await sees(a))['乙'], p = (await sees(a))['甲']; ok(q && Math.hypot(q.x - p.x, q.z - p.z) < 12, '队友没有出生在一起'); return world(a);
});
chapter('秘境里掉线重进', async () => {
  if (!(await world(c))?.startsWith('realm:')) throw new Error('需先跑「组队秘境」'); const w = await world(c); link.cut(); await c.until(() => !window.__app.store.info, null, 8000, '乙回到标题'); await sleep(500); link.heal(); await c.until(w => window.__app.store.info?.key === w, w, 45000, '乙自动回到同一处秘境'); await c.ready(); for (const g of [a, c]) { await send(g, { c: 'realm', op: 'abandon' }); await g.until(() => window.__app.store.info && !window.__app.store.info.key.startsWith('realm:'), null, 20000, '离开秘境'); await g.ready(); await sleep(400); await g.close(); }
});
chapter('争锋秘境', async () => {
  await a.cheat('heal', 'give realmkey 9', 'tp rift'); await c.cheat('heal'); await sleep(600); await gather2(2); const [r] = await a.near({ k: 'bld', def: 'riftgate', r: 40 }); for (const g of [a, c]) { await g.cheat('kill 80'); await g.walk(r.x, r.z, { r: 3.4, ms: 15000 }); await g.face(r.x, r.z); } await sleep(3200);
  await a.key('KeyF'); await a.until(() => window.__app.ui.current === 'rift', null, 6000, '裂门界面'); await a.click('争锋'); await a.click('踏入裂门'); await a.until(() => !!document.querySelector('.launch .mates'), null, 6000, '集结'); await c.key('KeyF'); await c.until(() => window.__app.ui.current === 'rift', null, 6000, '乙的裂门界面'); await c.click('独自入局'); for (const g of [a, c]) { await g.until(() => window.__app.store.realm.value?.pvp, null, 40000, '进入争锋秘境'); await g.ready(); }
  const t = g => g.ev(() => window.__app.store.ents.get(window.__app.store.you).v.team), ta = await t(a), tc = await t(c); ok(ta && ta !== tc, `两人仍是同队 ${ta}/${tc}`); const sq = await a.ev(() => window.__app.store.realm.value.squads.map(s => s.name)); await a.cheat('god'); const p = await a.me(); await c.cheat(`tp ${p.x + 3} ${p.z}`); await sleep(1200); const id = (await sees(a))['乙']?.id; ok(id, '甲看不到近前的乙'); await a.grab(); await a.aimAt(id); await a.until(id => window.__app.ctl.hud.target.value === id, id, 4000, '准星锁上敌对玩家'); await sleep(3500); await takeFx(c); await a.hold(1500);
  await until(async () => (await c.ev(id => window.__fx.some(e => e.f === 'dmg' && e.id === id), id)), '乙受到甲的伤害', 6000); await a.shot('联机-争锋'); for (const g of [a, c]) { await send(g, { c: 'realm', op: 'abandon' }); await g.until(() => window.__app.store.info && !window.__app.store.info.key.startsWith('realm:'), null, 25000, '离开秘境'); await g.ready(); await g.close(); await g.cheat('heal'); } await a.cheat('god'); return sq.join('、');
});
chapter('掉线自动重连', async () => {
  const lv = (await c.me()).lv, n = (await c.me()).beasts.length; link.cut(); await c.until(() => /自动重连/.test(document.querySelector('.notice')?.innerText ?? ''), null, 8000, '重连提示'); await c.shot('联机-重连'); await until(async () => !(await sees(a))['乙'], '甲看到乙离开'); ok((await chat(a)).some(t => /乙 离开了/.test(t)), '没有离开的通报'); await sleep(2500); link.heal(); await c.until(() => window.__app.store.info && window.__app.store.vit.value, null, 45000, '自动回到房间'); await c.ready(); const m = await c.me(); ok(m.lv === lv && m.beasts.length === n, '进度不一致'); await until(async () => (await sees(a))['乙'], '甲又看到乙');
});
chapter('网络卡死也能发觉', async () => { link.freeze(); await c.until(() => /等待服务器回应/.test(document.querySelector('.status')?.innerText ?? ''), null, 9000, '「等待服务器回应」'); await c.until(() => !window.__app.store.info, null, 20000, '认定断线'); link.heal(); await c.until(() => window.__app.store.info && window.__app.store.vit.value, null, 60000, '自动回到房间'); await c.ready(); });
chapter('服务器重启后续玩', async () => {
  await a.cheat('give crystal 7'); await sleep(500); const n = await count(a, 'crystal'); await srv.stop(); await a.until(() => /自动重连/.test(document.querySelector('.notice')?.innerText ?? ''), null, 8000, '重连提示'); await sleep(1500); await srv.start(); for (const g of [a, c]) { await g.until(() => window.__app.store.info && window.__app.store.vit.value, null, 70000, g.tag + '自动回到房间'); await g.ready(); } ok(await count(a, 'crystal') === n, '背包没续上'); ok((await sees(a))['乙'], '两人没有重聚');
});
chapter('房主离开，其他人继续', async () => {
  await a.close(); await a.key('Escape'); await a.until(() => window.__app.ui.current === 'menu', null, 6000, '菜单'); 
  // 单机开菜单会暂停，联机不会：菜单跟着每秒二十次的状态重画过，按钮一直换新，按下去就落空
  const line = await a.p.locator('.menu .ln', { hasText: '离开房间' }).elementHandle(); await sleep(1300); ok(await line.evaluate(e => e.isConnected), '菜单按钮被换掉了');
  await a.click('离开房间', '#ui', { timeout: 15000 }); await a.p.locator('.card p + .row, .card .row').getByRole('button', { name: '离开' }).click(); await a.until(() => !window.__app.store.info, null, 8000, '甲回到标题'); ok(!await a.p.locator('.notice').count(), '主动离开不该弹断线提示');
  const p0 = await c.me(); await c.grab(); await c.down('KeyW'); await sleep(1200); await c.up(); const p1 = await c.me(); ok(Math.hypot(p1.x - p0.x, p1.z - p0.z) > 1, '乙动不了了'); const t = p1.time; await sleep(2500); ok((await c.me()).time > t, '世界停了'); await joinRoom(a, code, 'moon'); await a.ready(); ok((await sees(c))['甲'], '甲回来后乙看不到');
});
chapter('满员与第十一人', async () => {
  const bs = []; for (let i = 0; i < 8; i++) bs.push(await bot(srv.url, code, '客' + (i + 1), { password: 'moon' })); await Promise.all(bs.map(x => x.until(x => x.vit))); ok((await rooms(srv.url, code))[0].players === 10, '没有坐满'); const g = await newPage(b, srv.url, '迟到'); await lobby(g); await joinRoom(g, code, 'moon'); await until(async () => /已满/.test(await g.text('.notice')), '满员提示'); await sleep(300); await g.shot('联机-满员'); const t = await g.text('.notice'); bs.forEach(x => x.close()); await g.ctx.close(); return t;
});
chapter('以单机存档开房', async () => {
  // 甲乙留在旧房继续同步，少画两页，给第三页加载世界留出时间。
  await Promise.all([ease(a, 10000), ease(c, 10000)]);
  const g = await newPage(b, srv.url, '独行');
  // step 默认截甲的图。独行两次进世界，出错时记清是哪一次，揭幕卡住也能截。
  const failed = stage => async e => { await g.rawShot('失败-' + stage).catch(() => {}); throw new Error(stage + '：' + e.message); };
  await g.begin('独行').catch(failed('踏入灵境')); await g.cheat('lv 12', 'give crystal 33', 'beast leafox 12'); await sleep(600); await g.key('Escape'); await g.until(() => window.__app.ui.current === 'menu', null, 8000, '菜单'); await g.click('保存并回到标题', '#ui', { ms: 20000 }); await g.p.locator('.card .row').getByRole('button', { name: '离开' }).click({ timeout: 20000 }); await g.until(() => !window.__app.store.info, null, 8000, '回到标题'); await sleep(800);
  const k = await host(g, { name: '旧家', save: '独行' }).catch(failed('开设并进入')); const m = await g.me(); ok(m.lv === 12 && m.bag.crystal === 33 && m.beasts.some(x => x.sp === 'leafox'), `进度没带过来：${JSON.stringify([m.lv, m.bag, m.beasts.length])}`); const h = await bot(srv.url, k, '访客'); await h.until(x => x.vit); ok((h.self.profile?.lv ?? 1) === 1, '访客顶替了房主的角色'); h.close(); await g.ctx.close(); ok(readdirSync(srv.saves).includes(k + '.json') && JSON.parse(readFileSync(path(srv.saves, k + '.json'), 'utf8')).save.players, '服务器没存盘');
});

const run = chapters.filter(x => x.must || !only.length || only.some(o => x.name.includes(o)));
let main; try { for (const x of run) { main = a; if (a) await a.step(x.name, x.fn, x.must); else { const t = Date.now(); const note = await x.fn(); a.steps.push([x.name, true, '']); a.say('通过', x.name, note, `(${((Date.now() - t) / 1000).toFixed(0)}s)`); } } } catch (e) { console.error(e); process.exitCode = 1; }
// 断线、停机期间浏览器自己会报 WebSocket / 资源加载失败，是场景的一部分
const log = [...new Set([a, c].filter(Boolean).flatMap(g => g.logs))].filter(x => !/WebSocket connection to|ERR_CONNECTION|Failed to load resource|KHR_parallel_shader_compile/.test(x)); if (a) { a.logs = log; if (a.report()) process.exitCode = 1; } const bad = srv.log().split('\n').filter(l => /\[(room|cmd|join|ws|未|存档)/.test(l)); if (bad.length) { console.log('服务器报错：\n  ' + bad.slice(0, 10).join('\n  ')); process.exitCode = 1; }
await b.close(); link.close(); await srv.close();
