/** 从标题试玩到正式开档。只读快照导航，操作都走键鼠和 CDP 触点。
 * node tests/e2e/attach.mjs [电脑|手机|平板|竖屏]；构建与截图目录同 lib.mjs。 */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { dist, open, serve, sleep } from './lib.mjs';
import { phone } from './phone.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const sizes = { 电脑: [1280, 720], 手机: [844, 390], 平板: [1180, 820], 竖屏: [390, 844] };
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const read = g => g.ev(() => {
  const c = window.__app, s = c.store, v = s.vit.value, a = v.attach, foe = s.ents.get(a?.aim?.id)?.v;
  return { ...a, x: s.me.x, z: s.me.z, yaw: c.ctl.yaw, down: v.downed !== undefined, cd: v.cd, hp: v.hp, sp: v.sp,
    focus: c.ctl.hud.focus.value?.id, target: c.ctl.hud.target.value, carried: s.carried.value, foe, cards: s.arrays.value,
    houses: [...s.ents.values()].filter(o => o.v.k === 'bld').map(o => o.v),
    guide: document.querySelector('.attach-guide')?.textContent, bout: document.querySelector('.bout')?.innerText ?? window.__bout };
});
const key = (p, k) => Promise.all([p.keyboard.down(k), p.keyboard.up(k)]);
async function play(g) {
  const p = g.p, tk = g.touch, start = Date.now();
  let last = start;
  const mark = (step, note = '') => {
    const t = Date.now(); console.log(g.tag, ((t - start) / 1000).toFixed(2), '+' + ((t - last) / 1000).toFixed(2), step, note); last = t;
  };
  const wait = (f, why, ms = 10000) => g.until(f, null, ms, why);
  const tap = async (sel, text) => {
    if (!tk) return (text ? p.locator(sel).filter({ hasText: text }) : p.locator(sel)).first().click({ timeout: 15000 });
    const r = await g.spot(sel, text, { still: true, ms: 15000 }); await g.tapAt(r.x, r.y);
  };
  const palm = () => tk ? tap('.palm-key') : key(p, 'g');
  const act = () => tk ? tap('.house-act') : key(p, 'f');
  const shoot = k => tk ? tap('.n-' + k) : k === 'weapon' ? p.mouse.click(g.mx, g.my, { button: 'right' }) : key(p, { armor: 'q', wing: 'e', relic: 'r' }[k]);
  const hold = async down => {
    if (!tk) return down ? p.mouse.down() : p.mouse.up();
    if (!down) return g.lift(3);
    const r = await g.spot('.tb.atk', null, { still: true }); await g.press(3, r.x, r.y);
  };
  const shot = n => process.env.ATTACH_SHOTS && g.shot(n);
  const free = async () => {
    if (!tk && (await g.me()).locked) { await key(p, 'AltLeft'); await wait(() => !document.pointerLockElement, '松开鼠标'); }
  };
  async function pick(sp) {
    await free();
    if (tk) { const r = await g.spot('.palm-key', null, { still: true }); await g.press(5, r.x, r.y); }
    else { await p.mouse.move(630, 360); await p.keyboard.down('g'); }
    await wait(() => !!document.querySelector('.palm-menu'), '展开头像');
    const list = await read(g), i = list.hand.findIndex(q => q.sp === sp);
    assert(i >= 0, '手上没有 ' + sp);
    const cell = p.locator('.palm-menu .cell').nth(i);
    const { x, y } = await cell.evaluate(e => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    if (tk) await g.drag(5, x, y); else await p.mouse.move(x, y);
    await g.until(i => document.querySelectorAll('.palm-menu .cell')[i]?.classList.contains('over'), i, 4000, '滑到 ' + sp);
    if (tk) await g.lift(5); else await p.keyboard.up('g');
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
        if (tk) { const k = d < 3 ? .56 : .95; await g.stick(x * k, y * k); }
        else await Promise.all([['a', -x], ['d', x], ['w', y], ['s', -y]].map(([k, f]) => f > .38 ? g.down(k) : g.up(k)));
        await sleep(45);
      }
      throw Error('走不到 ' + JSON.stringify(goal));
    } finally { if (tk) await g.unstick(); else await g.up(); }
  }
  const near = async e => {
    await walk(e, 2.25);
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
  if (tk) await g.tap('.title .mi', '试玩附身', { ms: 15000, after: 0 }); else await tap('.title .mi', '试玩附身');
  await g.ready();
  let s = await read(g);
  assert.equal(s.guide, '打它身上亮着的那只'); assert.equal(s.foe.parts.length, 3);
  const first = s.foe, well = s.houses.find(e => e.def === 'well'), lamp = s.houses.find(e => e.def === 'lamp_paper' && e.z > well.z), gong = s.houses.find(e => e.data?.gong);
  await wait(() => document.querySelectorAll('.node .portrait img').length === 4 && document.querySelectorAll('.enemy-part img').length === 3, '技能与部位头像');
  mark('进场'); await shot('01进场');
  if (!tk) await g.grab();
  if (tk) await g.stick(0, 1); else await g.down('w');
  // 它见人就迎上来，会把人挡在半路，交上手就算
  await g.until(z => window.__app.store.me.z > z || window.__app.store.vit.value.attach.fighting, first.z - 7.1, 18000, '接敌');
  if (tk) await g.unstick(); else await g.up();
  await wait(() => !!document.querySelector('.enemy-part.lit'), '亮起');
  mark('亮起'); await shot('02追亮');
  // 在满三只时先核对手选，再点同一只交还自动，避免持续伤害抢先打落第二只。
  await free(); await tap('.enemy-part:not(.aimed)');
  await wait(() => window.__app.store.vit.value.attach.aim?.auto === false, '手选部位');
  await tap('.enemy-part.aimed');
  await wait(() => window.__app.store.vit.value.attach.aim?.auto, '交还自动');
  mark('换部位');
  // 小结和发现卡只停几秒，机器忙时轮询会错过，一出现就记下来。
  await g.ev(() => new MutationObserver(() => { const b = document.querySelector('.bout'); if (b) window.__bout = b.innerText; const f = document.querySelector('.find-card')?.innerText; if (f && !(window.__finds ??= []).some(q => q.t === f)) window.__finds.push({ t: f, at: performance.now() }); }).observe(document.body, { childList: true, subtree: true }));
  if (!tk) await g.grab();
  await hold(true);
  let got = 0, slot, ready = false;
  const fight = Date.now();
  while (Date.now() - fight < 110000) {
    s = await read(g);
    if (s.bout) break;
    assert(!s.down, '倒地');
    if (!s.aim) { await wait(() => !!window.__bout, '小结'); s = await read(g); break; }
    if (s.fighting) assert(!await p.locator('.house-row').count(), '交手时收起家什');
    if (!got && s.hand.some(r => r.loose)) {
      got = Date.now(); mark('打落', s.guide); assert.equal(s.guide, '按附身，再放一招');
      await palm(); await wait(() => window.__app.store.vit.value.attach.primed, '附身待发');
      mark('按附身'); ready = true;
      await wait(() => {
        const s = window.__app.store;
        return !s.ents.get(s.you)?.v.st?.some(([k]) => ['stun', 'frozen', 'sleep', 'float', 'timestop', 'fear', 'charm', 'silence'].includes(k));
      }, '解除控制后出招');
      s = await read(g);
    }
    if (!slot && ready) {
      slot = ['weapon', 'armor', 'wing', 'relic'].find(k => !s.cd[k]?.[0]);
      if (slot) {
        await shoot(slot);
        await g.until(k => window.__app.store.vit.value.attach.on[k]?.length, slot, 6000, '附到 ' + slot);
        mark('附到招', slot + '，打落后 ' + ((Date.now() - got) / 1000).toFixed(2) + ' 秒');
        await shot('03入招');
      }
    } else {
      const k = (slot ? ['relic', 'weapon', 'armor', 'wing'] : ['relic', 'weapon']).find(k => !s.cd[k]?.[0]);
      if (k && s.target === first.id) await shoot(k);
    }
    await sleep(90);
  }
  await hold(false);
  assert(slot && s.bout?.includes('夺宝小结'), '打完看小结');
  assert.equal((await g.near({ def: 'meteor_star' })).length, 0);
  mark('打完', s.bout.replace(/\s+/g, ' ')); await shot('04小结');
  await free(); await pick('dewmoth');
  // 井有实体碰撞，先绕到靠锣的一侧，后面去灯就不用穿井。
  const me = await g.me();
  if (me.z < well.z + 1.3) {
    const x = well.x + (me.x < well.x ? -2.4 : 2.4);
    await walk({ x, z: me.z }, .85); await walk({ x, z: well.z + 2.3 }, .85);
  }
  await walk({ x: well.x, z: well.z + 1.9 }, .85);
  await near(well); await palm();
  await g.until(id => Object.values(window.__app.store.vit.value.attach.home).includes(id), well.id, 6000, '附到井');
  mark('附井'); await shot('05附井');
  await act(); await wait(() => document.querySelector('.attach-guide')?.textContent === '把两样挪近些试试', '敲井');
  mark('敲井');
  await pick('cindercub'); await near(lamp); await palm();
  await g.until(id => Object.values(window.__app.store.vit.value.attach.home).includes(id), lamp.id, 6000, '附到灯');
  mark('附灯');
  await tap('.house-move'); await wait(() => !!window.__app.store.carried.value, '搬起');
  mark('搬起');
  s = await read(g);
  const goal = { x: well.x + .6, z: well.z + 3.7 };
  await walk({ x: goal.x - 2.2 * Math.sin(s.yaw), z: goal.z - 2.2 * Math.cos(s.yaw) }, 1);
  await shot('06搬动'); await act();
  await g.until(id => { const a = window.__app.store, v = a.ents.get(id).v; return !a.carried.value && v.hosts?.length && v.z < a.yard.z + 5.8; }, lamp.id, 5000, '放下且灵兽跟着');
  mark('放下');
  await near(well); const knockAt = await g.ev(() => performance.now()); await act();
  await wait(() => window.__app.store.arrays.value.some(a => a.react === 'steam' && a.steps.length >= 2), '蒸腾');
  // 放下后家什闲着也会自己动，常常人还没回到井边就先起了反应、弹过卡
  await wait(() => window.__finds?.some(q => q.t.includes('蒸腾')), '发现卡');
  mark('反应与发现卡', await g.ev(t => (window.__finds.find(q => q.t.includes('蒸腾')).at < t ? '敲之前自己就碰上了' : '敲出来的'), knockAt)); await shot('07反应');
  if (tk) await g.holdKey('.house-act', 3000, async () => !Object.values((await read(g)).home).includes(well.id));
  else { await p.keyboard.down('f'); await g.until(id => !Object.values(window.__app.store.vit.value.attach.home).includes(id), well.id, 5000, '按住叫回'); await p.keyboard.up('f'); }
  assert(!Object.values((await read(g)).home).includes(well.id)); mark('叫回');
  await near(gong);
  if (tk) await tap('.prompt button', '换对手'); else await key(p, 'f');
  await wait(() => !!window.__app.store.vit.value.attach.aim, '锣响');
  s = await read(g); assert.notEqual(s.foe.id, first.id); assert.notDeepEqual(s.foe.parts.map(q => q.sp).sort(), first.parts.map(q => q.sp).sort());
  assert.deepEqual(s.on, {}); mark('敲锣换人');
  if (tk) { if (await p.locator('.fan-key').count()) await tap('.fan-key'); await tap('.dock button', '更多'); } else await key(p, 'Escape');
  await tap('.menu .ln', '回到标题'); await tap('#ui button', /^离开$/);
  await wait(() => !!document.querySelector('.title .mi'), '回标题'); mark('回标题');
  await g.begin('行者');
  await wait(() => !window.__app.trial && !window.__app.store.vit.value.attach && !document.querySelector('.palm-key,.enemy-part,.attach-guide'), '正式世界');
  if (tk && await p.locator('.fan-key').count()) await tap('.fan-key');
  await wait(() => !!document.querySelector('.dock [aria-label="营造"]') && !!document.querySelector('.dock [aria-label="灵阵"]'), '正式功能键');
  const cmd = await g.ev(() => window.__app.ctl.hud.cmd.value); await key(p, 'g');
  await g.until(old => window.__app.ctl.hud.cmd.value !== old, cmd, 5000, 'G 恢复随行');
  mark('正式世界'); assert.deepEqual(g.logs, []);
}
const web = await serve(dist()), browser = await chromium.launch();
try {
  for (const name of process.argv.length > 2 ? process.argv.slice(2) : ['电脑', '手机']) {
    const [w, h] = sizes[name], o = { name, w, h, dpr: +(process.env.ATTACH_DPR || .5) };
    const g = name === '电脑' ? await open(browser, web.url, o) : await phone(browser, web.url, { ...o, notch: name !== '平板' });
    try { await play(g); } catch (e) {
      console.error(await g.text(), await g.me(), g.logs); await g.shot('失败'); throw e;
    } finally { await g.ctx.close(); }
  }
} finally { await browser.close(); web.close(); }
