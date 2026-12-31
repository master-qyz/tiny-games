/** 从标题试玩到正式开档。只读快照导航，操作都走键鼠和 CDP 触点。
 * node tests/e2e/attach.mjs [电脑|手机|平板|竖屏]；构建与截图目录同 lib.mjs。 */
import assert from 'node:assert/strict';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dist, open, serve, sleep, OUT } from './lib.mjs';
import { phone } from './phone.mjs';
import { BEATS, GOALS, RICE, TOUR } from '../../src/shared/data/attach-tour.ts';

const { chromium } = createRequire(import.meta.url)('playwright');
const sizes = { 电脑: [1280, 720], 手机: [844, 390], 平板: [1180, 820], 竖屏: [390, 844], 录像: [1280, 720] };
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const read = g => g.ev(() => {
  const c = window.__app, s = c.store, v = s.vit.value, a = v.attach, foe = s.ents.get(a?.aim?.id)?.v;
  return { ...a, x: s.me.x, z: s.me.z, yaw: c.ctl.yaw, down: v.downed !== undefined, cd: v.cd, hp: v.hp, sp: v.sp,
    focus: c.ctl.hud.focus.value?.id, target: c.ctl.hud.target.value, carried: s.carried.value, why: s.placeWhy, foe, cards: s.arrays.value,
    houses: [...s.ents.values()].filter(o => o.v.k === 'bld').map(o => o.v) };
});
const key = (p, k) => Promise.all([p.keyboard.down(k), p.keyboard.up(k)]);
async function play(g) {
  const p = g.p, tk = g.touch, start = Date.now();
  let last = start;
  const mark = (step, note = '') => {
    const t = Date.now(); console.log(g.tag, ((t - start) / 1000).toFixed(2), '+' + ((t - last) / 1000).toFixed(2), step, note); last = t;
  };
  const wait = (f, why, ms = 10000) => g.until(f, null, ms, why);
  // 一次读定位与命中；刚切屏还没排好时仍等常规的可见、遮挡检查。
  const spot = async (sel, text) => {
    const r = typeof text !== 'object' && await g.ev(([sel, text]) => {
      const e = [...document.querySelectorAll(sel)].find(q => !text || q.textContent.includes(text));
      if (!e) return;
      const b = e.getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2;
      if (e.contains(document.elementFromPoint(x, y))) return { x, y };
    }, [sel, text]);
    return r || g.spot(sel, text, { still: true, ms: 15000 });
  };
  const tap = async (sel, text) => {
    if (!tk) return (text ? p.locator(sel).filter({ hasText: text }) : p.locator(sel)).first().click({ timeout: 15000 });
    const r = await spot(sel, text); await g.tapAt(r.x, r.y);
  };
  const palm = () => tk ? tap('.palm-key') : key(p, 'g');
  const act = () => tk ? tap('.house-act') : key(p, 'f');
  const shoot = k => tk ? tap('.n-' + k) : k === 'weapon' ? p.mouse.click(g.mx, g.my, { button: 'right' }) : key(p, { armor: 'q', wing: 'e', relic: 'r' }[k]);
  const hold = async down => {
    if (!tk) return down ? p.mouse.down() : p.mouse.up();
    if (!down) return g.lift(3);
    const r = await spot('.tb.atk'); await g.press(3, r.x, r.y);
  };
  const movie = process.env.ATTACH_VIDEO, images = process.env.ATTACH_SHOTS;
  const cdp = movie || images ? g.cdp ?? await g.ctx.newCDPSession(p) : null;
  const shot = async n => {
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true });
    mkdirSync(OUT, { recursive: true });
    writeFileSync(OUT + '/' + g.tag + '-' + n + '.png', Buffer.from(data, 'base64'));
  };
  const free = async () => {
    if (!tk && (await g.me()).locked) { await key(p, 'AltLeft'); await wait(() => !document.pointerLockElement, '松开鼠标'); }
  };
  async function pick(sp) {
    const list = await read(g), i = list.hand.findIndex(q => q.sp === sp);
    assert(i >= 0, '手上没有 ' + sp);
    if (tk) await tap('.spirits [data-sp="' + sp + '"]');
    else await key(p, 'Digit' + (i + 1));
    await g.until(sp => { const a = window.__app.store.vit.value.attach; return a.hand.find(q => q.uid === a.palm)?.sp === sp; }, sp, 5000, '手持 ' + sp);
  }
  // 键盘可横移、倒走，搬着东西时也能让镜头留在落点方向。
  async function walk(goal, r = 1.45) {
    const since = Date.now();
    try {
      while (Date.now() - since < 18000) {
        const m = await g.me(), d = distance(goal, m);
        if (d < r) return;
        const a = Math.atan2(goal.x - m.x, goal.z - m.z) - m.yaw;
        const x = -Math.sin(a), y = Math.cos(a);
        if (tk) { const k = d - r < 1.1 ? .33 : d - r < 2.5 ? .52 : .95; await g.stick(x * k, y * k); }
        else await Promise.all([['a', -x], ['d', x], ['w', y], ['s', -y]].map(([k, f]) => f > .38 ? g.down(k) : g.up(k)));
        await sleep(45);
      }
      throw Error('走不到 ' + JSON.stringify(goal));
    } finally { if (tk) await g.unstick(); else await g.up(); }
  }
  const near = async e => {
    await walk(e, 2.25); await sleep(280);
    // 放灯后人可能已在井边，但交互键还指着灯。和玩家一样转身，等焦点真正换过去。
    const m = await read(g);
    if (m.focus && m.focus !== e.id && !m.fighting) {
      if (tk) await g.face(e.x, e.z, undefined, .36);
      else {
        const a = Math.atan2(e.x - m.x, e.z - m.z) - m.yaw, k = Math.sin(a) > 0 ? 'ArrowLeft' : 'ArrowRight';
        await g.down(k);
        try { await g.until(id => window.__app.ctl.hud.focus.value?.id === id, e.id, 9000, '转向 ' + e.def); }
        finally { await g.up(k); }
      }
    }
    await g.until(id => window.__app.ctl.hud.focus.value?.id === id, e.id, 7000, '对准 ' + e.def);
  };
  // 收尾那击到松开攻击之间，可能已经结算，不能等下一轮轮询才截短台词。
  const inHand = () => {
    const c = window.__app;
    return !c.store.palmScreen?.air && !!c.ents.model(c.store.you)?.palmAnchor;
  };
  await g.ev(hint => {
    const s = window.__app.store, log = window.__tour = { lines: {}, effects: [], cards: [], presses: {}, checked: [] };
    const now = () => performance.now() / 1000;
    const watch = () => {
      const id = document.querySelector('.hud')?.dataset.beat, line = document.querySelector('.attach-guide')?.innerText;
      if (id && line && !log.lines[id]) {
        log.lines[id] = { line, at: now() };
      }
      const done = document.querySelector('.tour-goals .done b')?.innerText;
      if (done && !log.checked.includes(done)) log.checked.push(done);
      const card = document.querySelector('.find-card')?.innerText;
      if (document.querySelector('.tour-goals button')?.innerText.includes(hint)) log.hint ??= now();
      if (card && !log.cards.includes(card)) log.cards.push(card);
    };
    new MutationObserver(watch).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['data-beat'] });
    const press = e => {
      const id = s.tour.peek();
      if (id === 'free') {
        if (e.target.closest?.('.tour-goals button')) log.presses.free ??= now();
        return;
      }
      if (!id || e.type === 'pointerdown' && e.pointerType === 'touch' && !e.target.closest('.palm-key,.tour-key,.atk,.spirits button')) return;
      if (e.type === 'keydown' && !/^(Key[GF]|Digit[1-6])$/.test(e.code)) return;
      if (id === 'shotPlain' && e.pointerType === 'mouse' && e.button !== 2) return;
      log.presses[id] ??= now();
    };
    addEventListener('pointerdown', press, true); addEventListener('keydown', press, true);
    s.on('fx', e => {
      if (['knock', 'snatch', 'attach', 'lit'].includes(e.f) || e.src === s.you && ['cast', 'dmg'].includes(e.f)) {
        log.effects.push({ ...e, at: now() });
      }
    });
    s.on('upd', e => {
      if (e.v.data?.wheat && !log[e.v.data.wheat]) log[e.v.data.wheat] = now();
    });
  }, GOALS[4].near);
  const log = () => g.ev(() => window.__tour);
  const beat = async (id, delay = 0) => {
    const line = await (await p.waitForFunction(id => window.__tour.lines[id], id, { timeout: 15000, polling: 120 })).jsonValue();
    // 自由活动先领着做头一样，说的是 RICE 那句；TOUR.free 要等赤焰稻做成才说
    assert.equal(line.line, id === 'free' ? RICE.cindercub : TOUR[id].say);
    mark(id, line.line);
    if (movie && TOUR[id].key) await sleep(id === 'wellPut' ? 2050 : 1150);
    if (images) {
      if (id === 'robUse') await wait(inHand, '灵兽落到掌心');
      await sleep(delay);
      const frame = await read(g);
      assert.equal(frame.tour, id, '取图时仍在这一步');
      await shot(String(BEATS.indexOf(id) + 1).padStart(2, '0'));
      return frame;
    }
  };
  const enter = async () => {
    await wait(() => !document.getElementById('boot'), '启动遮罩退出');
    await tap('.title .mi', '试玩附身');
    await g.ready();
  };
  await enter();
  await g.ev(() => { window.__tour.ready = performance.now() / 1000; });
  await beat('wellPut', 1100);
  let s = await read(g);
  const well = s.houses[0]; assert.equal(well.def, 'well'); assert.equal(s.houses.length, 1); assert(distance(s, well) < 2);
  assert.equal(s.hand[0].sp, 'dewmoth'); assert.equal((await g.near({ k: 'plot' })).length, 6);
  assert.equal(await p.locator('.dock,.enemy-part,.node,.atk,.foe,.face,.minimap').count(), 0);
  assert.equal(await p.locator('.palm-key b').innerText(), '放进井里');
  await palm(); await beat('wellLook', 1920);
  await wait(() => window.__tour.green, '麦子转绿');
  await beat('lampPut', 1100);
  s = await read(g);
  const lamp = s.houses.find(e => e.def === 'lamp_paper');
  assert.equal(s.houses.length, 2); assert.equal(s.hand.find(x => x.uid === s.palm)?.sp, 'voltel');
  assert.equal(await p.locator('.palm-key b').innerText(), '放进灯里');
  await walk(lamp, 2.85); await sleep(230); await palm(); await beat('lampLook', 1680);
  await wait(() => window.__tour.purple, '惊雷麦');
  assert.equal((await g.near({ k: 'plot' })).filter(q => q.data.wheat === 'purple').length, 6);
  await beat('shotPlain', 1100);
  assert.equal(await p.locator('.n-weapon').count(), 1);
  if (!tk) await g.grab();
  await shoot('weapon'); await beat('shotPut', 740);
  s = await read(g); assert.equal(s.hand.find(r => r.uid === s.palm)?.sp, 'leafox');
  await palm(); await beat('shotLook', 710);
  if (movie) {
    mkdirSync(movie, { recursive: true });
    let i = 0;
    cdp.on('Page.screencastFrame', ({ sessionId, data, metadata }) => {
      void cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
      writeFileSync(movie + '/' + (++i) + '.jpg', Buffer.from(data, 'base64'));
      appendFileSync(movie + '/time', i + ' ' + metadata.timestamp + '\n');
    });
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1280, maxHeight: 720 });
  }
  await beat('robHit', 1260);
  s = await read(g); const first = s.foe;
  assert.equal(first.name, '夺宝者'); assert.equal(first.parts.length, 3);
  assert.equal(await p.locator('.enemy-part').count(), 0);
  await wait(() => document.querySelectorAll('.node .chip-art .portrait img').length === 4, '技能图标');
  await wait(() => document.querySelectorAll('.part-labels b:not([hidden])').length === 3, '三只灵兽的本事');
  assert.deepEqual((await p.locator('.part-labels b').allTextContents()).sort(), ['会点火', '会吸', '能砸'].sort());
  await hold(true);
  try { await beat('robUse', 220); } finally { await hold(false); }
  s = await read(g); assert.equal(s.foe.parts.length, 2); assert(s.hand.some(x => x.loose && x.uid === s.palm));
  await palm(); await beat('robRest', 420);
  s = await read(g); assert(s.on.weapon.some(r => r.loose)); assert(!s.down);
  await hold(true);
  const startFight = Date.now();
  try {
    while (Date.now() - startFight < 60000) {
      s = await read(g); assert(!s.down && s.hp > 0, '首场保护');
      if (s.tour === 'ownPut') break;
      if (s.fighting) assert(!await p.locator('.house-row').count(), '交手时收起家什');
      const k = s.target === first.id && ['weapon', 'relic', 'armor', 'wing'].find(k => !s.cd[k]?.[0]);
      // 最后一发普攻可能在两次读屏之间结束战斗。和血量同一帧定位，别回到院里还在等招式键。
      const aim = k && await g.ev(([k, tk]) => {
        const a = window.__app.store, id = a.trial.value?.aim?.id;
        if (a.tour.value !== 'robRest' || !(a.ents.get(id)?.hpr > .2)) return;
        if (!tk) return true;
        const e = document.querySelector('.n-' + k);
        if (!e) throw Error('交手时缺招式键 ' + k);
        const b = e.getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2;
        if (!e.contains(document.elementFromPoint(x, y))) throw Error('招式键被挡 ' + k);
        return { x, y };
      }, [k, tk]);
      if (aim) await (tk ? g.tapAt(aim.x, aim.y) : shoot(k));
      await sleep(100);
    }
  } finally { await hold(false); }
  await beat('ownPut', 1450);
  s = await read(g); assert(!s.aim); assert.equal(s.hand.length, 6);
  assert.equal(s.hand.find(r => r.uid === s.palm)?.sp, 'pebblehog');
  assert(!s.houses.some(q => q.data?.gong)); assert.equal(s.houses.length, 4);
  assert.equal(await p.locator('.palm-key b').innerText(), '放进草人');
  await palm(); await beat('ownPick', 1380);
  assert.equal(await g.ev(() => [...window.__app.store.ents.values()].find(e => e.v.def === 'ore_copper').v.wet), 'rock');
  assert.deepEqual(await p.locator('.spirits b').allTextContents(), ['会下雨', '会打雷', '会点火', '能砸开', '一变三', '会吸']);
  assert.equal(await p.locator('.spirits .choose').getAttribute('data-sp'), 'cindercub');
  const targets = () => g.ev(() => [...document.querySelectorAll('.spirits button')].every(e => {
    const b = e.getBoundingClientRect();
    const f = document.querySelector('.fan-key')?.getBoundingClientRect();
    if (f && f.right > b.left && f.bottom > b.top && f.left < b.right && f.top < b.bottom) return false;
    return b.width >= 40 && b.height >= 40 && e.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2));
  }));
  await pick('cindercub'); await beat('ownFire', 1300);
  assert.equal(await p.locator('.palm-key b').innerText(), '放进灯里');
  await palm(); await beat('ownLook', 1610);
  await beat('moveUp', 1330);
  const stone = (await read(g)).houses.find(q => q.def === 'lamp_stone');
  assert.equal(stone.hosts[0].sp, 'cindercub');
  if (tk) await tap('.tour-key', '搬走'); else await key(p, 'f');
  await beat('moveDown', 1250);
  s = await read(g); assert.equal(s.carried, stone.id); assert(!s.inRing);
  await walk(s.site, .74); await wait(() => window.__app.store.trial.value.inRing, '亮圈里');
  if (movie) await sleep(1150);
  if (tk) await tap('.tour-key', '放下'); else await key(p, 'f');
  // 大图传完可能已到了下一步。落点和树的位置要从取图当时的同一帧读。
  s = await beat('moveLook', 1880) ?? await read(g);
  assert.equal(s.tour, 'moveLook'); assert(!s.carried);
  const placed = s.houses.find(q => q.id === stone.id);
  assert.equal(placed.hosts[0].sp, 'cindercub'); assert(distance(placed, s.site) < 2.6);
  await beat('free', 2320);
  if (movie) { await sleep(2100); await cdp.send('Page.stopScreencast'); }
  assert.equal(await p.locator('.spirits button').count(), 6);
  assert(await targets(), '灵兽条六格都能点中');
  assert.equal(await p.locator('.node,.atk,.main,.palm-menu').count(), 0);
  assert((await p.locator('.tour-goals button').innerText()).includes('赤焰稻'));
  assert.match(await p.locator('.tour-goals button').innerText(), /还差 2 样[\s\S]*会点火[\s\S]*会下雨/);
  assert.equal(await p.locator('.spirits .in-hand').getAttribute('data-sp'), 'cindercub');
  await free();
  await tap('.tour-goals button');
  await wait(() => window.__tour.hint, '目标提示');
  await wait(() => window.__app.store.goalCrop === 'pumpkin', '换看南瓜时亮瓜地');
  const history = await log(), { lines, effects, presses } = history;
  console.log(g.tag, JSON.stringify(history));
  assert.deepEqual(Object.keys(lines), BEATS); assert(!s.aim && !s.down);
  assert(effects.some(e => e.f === 'lit')); assert.equal(effects.filter(e => e.f === 'snatch').length, 3);
  assert.deepEqual(effects.filter(e => e.arrows).map(e => e.arrows), [1, 3]);
  assert.deepEqual(effects.filter(e => e.f === 'knock' && e.at < lines.shotPlain.at).map(e => e.sp), ['dewmoth', 'voltel', 'dewmoth']);
  const hit = (id, f, max) => {
    const t = presses[id], e = effects.find(e => e.at >= t && f(e));
    assert(e && e.at - t <= max, id + ' 按下到见效 ' + (e?.at - t) + ' 秒');
  };
  hit('wellPut', e => e.f === 'knock', 1.2);
  hit('lampPut', e => e.f === 'knock' && e.sp === 'voltel', 1.2);
  hit('lampPut', e => e.f === 'knock' && e.sp === 'dewmoth', 1.8);
  hit('shotPlain', e => e.arrows === 1, 1.2); hit('shotPut', e => e.arrows === 3, 1.5);
  hit('robHit', e => e.f === 'snatch', 20);
  hit('robUse', e => e.f === 'cast' && e.key === 'weapon', 3);
  hit('robRest', e => e.f === 'snatch', 30);
  for (const [i, id] of BEATS.entries()) {
    const dt = (lines[BEATS[i + 1]]?.at ?? history.purple) - lines[id].at;
    if (TOUR[id].look) assert(Math.abs(dt - TOUR[id].look) < 1.25, id + ' 停留 ' + dt);
  }
  assert(history.green - presses.wellPut < 1.8 && history.purple - presses.lampPut < 2.2);
  assert(lines.ownPut.at - presses.robHit < 60);
  assert(history.hint - presses.free < 1.2);
  assert.equal(effects.filter(e => e.f === 'attach' && e.slot && !e.back && e.at >= presses.robUse && e.at <= lines.ownPut.at).length, 1);
  const { cards, houses } = await read(g);
  for (const goal of GOALS.slice(0, 3)) assert(cards.some(x => x.item === goal.item), goal.item);
  assert.deepEqual(cards.find(x => x.item === 'copperbar').steps.map(q => q.sp), ['pebblehog', 'cindercub']);
  assert.equal((await g.near({ def: 'meteor_star' })).length, 0);
  assert.equal(await p.locator('.tour-goals button').count(), 1);
  assert.equal(await p.locator('.tour-goals .done').count(), 0);
  const gong = houses.find(q => q.data?.gong);
  for (const name of ['惊雷麦', '铜锭', '木炭', '赤焰稻']) {
    await tap('.tour-goals button');
    await g.until(name => document.querySelector('.tour-goals button')?.innerText.includes(name), name, 3000, '换看' + name);
    assert.equal(await p.locator('.tour-goals .done').count(), name === '赤焰稻' ? 0 : 1);
  }
  await wait(() => window.__app.store.goalCrop === 'rice', '换回稻子时亮稻田');
  const rice = await g.near({ def: 'rice' }); assert.equal(rice.length, 9);
  await walk({ x: well.x - 3.45, z: well.z + 1.96 }, .44);
  await pick('cindercub');
  await wait(() => document.querySelector('.attach-guide')?.innerText === '把烬尾狸放进稻子旁边的草人里' && !window.__app.store.palmScreen?.air && document.querySelector('.spirits .in-hand')?.dataset.sp === 'cindercub', '稻边托着烬尾狸');
  assert.equal(await p.locator('.yard-key b').innerText(), '放进草人');
  if (images) {
    // 两轮井雨之间停下来拍，别让落在手前的水珠盖住烬尾狸。
    await sleep(970);
    await g.until(id => {
      const t = window.__tour.effects.findLast(e => e.f === 'knock' && e.id === id)?.at;
      const age = performance.now() / 1000 - t;
      return age > 3.8 && age < 6.3;
    }, well.id, 12000, '雨停');
    await shot('19');
  }
  assert(!(await read(g)).houses.find(q => q.id === stone.id).hosts.length);
  // 头一样领着做：放进一只，台词和键都改口叫拿另一只，两只齐了卡上打勾
  // 井的雨常常正好浇到稻子，那样一只就成；没浇到才改口叫拿第二只
  await palm();
  await wait(() => window.__tour.checked.some(t => t.includes('赤焰稻')) || document.querySelector('.attach-guide')?.innerText.includes('会下雨') && document.querySelector('.yard-key.waiting b')?.innerText === '先点「会下雨」', '一只做成或改口拿第二只');
  if (images) await shot('20');
  const second = await g.ev(() => window.__app.store.trial.value.need);
  if (second && !(await log()).checked.some(t => t.includes('赤焰稻'))) { await pick('dewmoth'); await palm(); }
  await wait(() => window.__tour.checked.some(t => t.includes('赤焰稻')), '赤焰稻打勾', 9000);
  await wait(() => !window.__app.store.trial.value.need && !!document.querySelector('.attach-guide')?.innerText.includes('南瓜'), '最后一样自己猜'); mark('赤焰稻');
  await near(lamp);
  const recall = async e => {
    const sp = (await read(g)).houses.find(h => h.id === e.id).hosts[0].sp;
    await pick(sp);
    assert(!Object.values((await read(g)).home).includes(e.id));
  };
  await recall(lamp); await pick('cindercub'); await palm();
  await g.until(id => window.__app.store.ents.get(id)?.v.hosts?.[0]?.sp === 'cindercub', lamp.id, 6000, '放进灯里');
  mark('换灯里的灵兽');
  await tap('.house-move'); await wait(() => !!window.__app.store.carried.value, '搬起');
  s = await read(g);
  const goal = { x: well.x + 3.1, z: well.z - 1.42 };
  const stand = { x: goal.x - 2.2 * Math.sin(s.yaw), z: goal.z - 2.2 * Math.cos(s.yaw) };
  await walk(stand, .6); await sleep(350);
  if (distance(stand, await g.me()) > .72) { await walk(stand, .55); await sleep(350); }
  await act();
  await g.until(({ id, x, z }) => {
    const a = window.__app.store, v = a.ents.get(id).v;
    return !a.carried.value && v.hosts?.length && Math.hypot(v.x - x, v.z - z) < 1.3;
  }, { ...goal, id: lamp.id }, 5000, '放下且灵兽跟着'); mark('放下');
  await pick('dewmoth'); await near(well); await palm();
  await g.until(id => window.__app.store.ents.get(id)?.v.hosts?.some(h => h.sp === 'dewmoth'), well.id, 6000, '回到井里'); await sleep(900); await act();
  await wait(() => window.__app.store.arrays.value.some(a => a.react === 'steam' && a.steps.length >= 2), '蒸腾');
  await wait(() => window.__tour.cards.some(t => t.includes('新发现') && t.includes('蒸腾')), '发现卡', 20000);
  await recall(well); mark('蒸腾、发现和叫回');
  // 从井的背面直奔锣会一直抵住井沿。先横移到井和灯之间的通道。
  const from = await g.me();
  if (from.z <= well.z && from.x < well.x + 1.52) await walk({ x: well.x + 1.98, z: from.z }, .41);
  if (!tk) {
    // 键鼠线再走一遍自由摆放，核对两次自动翻卡和最后的收尾句。
    const grow = async (label, crop) => {
      await g.until(label => document.querySelector('.yard-key b')?.innerText === label, label, 5000, label);
      for (const sp of ['cindercub', 'dewmoth']) { await pick(sp); await palm(); }
      await g.until(crop => window.__tour.checked.some(t => t.includes(crop)), crop, 7000, crop + '打勾');
    };
    await walk({ x: well.x + 1.98, z: well.z + 2 }, .53);
    await wait(() => window.__app.store.goalCrop === 'pumpkin' && document.querySelector('.tour-goals b')?.innerText.includes('灯笼金瓜'), '自动翻到南瓜');
    await walk({ x: well.x + 7.95, z: well.z + 1.6 }, .53);
    await grow('放进瓜里', '灯笼金瓜');
    await wait(() => document.querySelector('.tour-goals strong')?.innerText === '全摆出来了！敲锣再打一个，或者接着玩', '五样完成');
    assert.equal((await read(g)).earned.length, 5); mark('五样完成');
  }
  await near(gong);
  if (tk) await tap('.prompt button', '再来一个对手'); else await key(p, 'f');
  await wait(() => !!window.__app.store.vit.value.attach.aim, '锣响');
  assert.equal(await p.locator('.node').count(), 4);
  assert.equal(await p.locator('.spirits.battle button').count(), 6);
  s = await read(g); assert.notEqual(s.foe.id, first.id); assert.notDeepEqual(s.foe.parts.map(q => q.sp).sort(), first.parts.map(q => q.sp).sort());
  assert.deepEqual(s.on, {}); mark('敲锣换人');
  await wait(() => document.querySelectorAll('.h-tc .enemy-part img').length === 3 && document.querySelector('.enemy-parts strong')?.innerText === '他身上的', '部位头像');
  await wait(() => !!document.querySelector('.enemy-part.lit'), '亮起');
  await tap('.enemy-part:not(.aimed)');
  await wait(() => window.__app.store.vit.value.attach.aim?.auto === false, '手选部位');
  await tap('.enemy-part.aimed');
  await wait(() => window.__app.store.vit.value.attach.aim?.auto, '交还自动'); mark('换部位');
  const leave = async () => {
    await free();
    if (tk) {
      if (await p.locator('.fan-key').count()) {
        await tap('.fan-key');
        await p.locator('.dock button').filter({ hasText: '更多' }).evaluate(e => Promise.all(e.getAnimations().filter(a => a.animationName === 'fly').map(a => a.finished)));
      }
      await tap('.dock button', '更多');
    } else await key(p, 'Escape');
    await tap('.menu .ln', '回到标题'); await tap('#ui button', /^离开$/);
    await wait(() => !!document.querySelector('.title .mi'), '回标题'); mark('回标题');
  };
  await leave();
  await tap('.title .mi', '试玩附身');
  await tap('.title button', tk ? '再看一遍' : '直接玩');
  await g.ready();
  if (tk) {
    assert.equal((await read(g)).tour, 'wellPut');
    await tap('.tour-skip');
  }
  await wait(() => window.__app.store.tour.value === 'free' && !!document.querySelector('.tour-goals'), '直接到院子');
  assert.equal((await read(g)).hand.length, 6);
  assert.equal((await g.near({ k: 'raider' })).length, 0); mark(tk ? '再看一遍、跳过' : '直接玩');
  await leave();
  await g.begin('行者');
  await wait(() => !window.__app.trial && !window.__app.store.vit.value.attach && !document.querySelector('.palm-key,.enemy-part,.attach-guide'), '正式世界');
  if (tk && await p.locator('.fan-key').count()) await tap('.fan-key');
  await wait(() => !!document.querySelector('.dock [aria-label="营造"]') && !!document.querySelector('.dock [aria-label="灵阵"]'), '正式功能键');
  const cmd = await g.ev(() => window.__app.ctl.hud.cmd.value); await key(p, 'g');
  await g.until(old => window.__app.ctl.hud.cmd.value !== old, cmd, 5000, 'G 恢复随行');
  mark('正式世界'); assert.deepEqual(g.logs, []);
}
const web = await serve(dist()), browser = await chromium.launch();
const timer = setTimeout(() => { console.error('超过八分钟'); void browser.close(); }, 480000);
try {
  for (const name of process.argv.length > 2 ? process.argv.slice(2) : ['电脑', '手机']) {
    const [w, h] = sizes[name], o = { name, w, h, dpr: +(process.env.ATTACH_DPR || (process.env.ATTACH_SHOTS || process.env.ATTACH_VIDEO ? 1 : .5)) };
    const g = name === '电脑' ? await open(browser, web.url, o) : await phone(browser, web.url, { ...o, notch: name === '手机' || name === '竖屏' });
    try { await play(g); } catch (e) {
      console.error(e); console.error(await g.text().catch(() => ''), await g.me().catch(() => null), g.logs, await read(g).catch(() => null), await g.ev(() => window.__tour).catch(() => null)); await g.shot('失败').catch(() => {}); throw e;
    } finally { await g.ctx.close(); }
  }
} finally { clearTimeout(timer); await browser.close(); web.close(); }
