/**
 * 单人试玩：全新存档，用键盘鼠标从标题一路玩到熔砂界。
 *   node tests/e2e/solo.mjs                 全程 23 章，约 14 分钟
 *   node tests/e2e/solo.mjs 采集 斧凿        只跑名字里含这些字的章节（靠前的章节会产出后面要用的东西，跳着跑多半不成立）
 * 每过一章在 E2E_OUT 存一份 solo-<章名>.json，E2E_FROM=<章名> 可从那一章之后接着跑。
 * 环境变量见 lib.mjs；E2E_DRAW=1 全程渲染（慢，但能录下手感）。截图在 E2E_OUT。
 * 除注明「快进」「作弊」的地方，都是真实输入。
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { OUT, sleep } from './lib.mjs';
import { Rover, start } from './rover.mjs';
import { gateTo, team } from './worlds.mjs';

const DROPS = { wood: ['tree_green', 'tree_ancient'], stone: ['rock_wind'], fiber: ['grass_tuft'], clay: ['mound_clay'], crystal: ['crystal_spirit'], herb: ['herb_spirit'], copperore: ['ore_copper'], coal: ['ore_coal'], berry: ['bush_berry'] };

/** 打鹿王的一队：都是青岚与熔砂边上能抓到的 */
const BOSS_TEAM = { weapon: 'cindercub', wing: 'galehawk', relic: 'dewmoth', armor: 'pebblehog', r1: 'leafox', f1: 'mossbun', f2: 'ashvulture' };

export class Solo extends Rover {
  falls = 0;
  /** 打野兽被放倒：照常点「回到归处」醒来接着走。一局至多两次，再多就是太难，算失败 */
  async wake() {
    if (++this.falls > 2) throw new Error(`一局倒下 ${this.falls} 次`); console.log(`  （第 ${this.falls} 次倒下，醒来接着走）`); await this.up(); await sleep(1600); await this.p.getByRole('button', { name: '回到归处' }).click({ timeout: 5000 }).catch(() => {});
    await this.until(() => window.__app.store.vit.value.hp > 1 && window.__app.store.vit.value.downed === undefined, null, 15000, '复活'); await sleep(800); await this.close(); await this.grab();
  }
  async go(...a) { try { return await super.go(...a); } catch (e) { if (!/途中倒下/.test(e.message)) throw e; await this.wake(); return false; } }
  /** 两场之间歇口气：脱战后血会慢慢回，回到七成五再上；正挨着打就不歇 */
  async rest(ms = 25000) { let last = 0; for (const end = Date.now() + ms; Date.now() < end; await sleep(700)) { const s = await this.me(); if (s.down || s.hp >= s.maxHp * 0.75 || s.hp < last - 1) return; last = s.hp; } }
  async fight(...a) { if (!a[1]?.done) await this.rest(); const n = this.falls, r = await super.fight(...a); if (r === 'dead' && this.falls === n) await this.wake(); return this.falls > n ? 'dead' : r; }
  /** 走到资源点前按住左键采，直到攒够 n 个。手里空着就行：有斧用斧、有镐用镐，没有便徒手 */
  async gather(item, n, o = {}) {
    const end = Date.now() + (o.ms ?? 100000), skip = new Set();
    while (Date.now() < end) {
      if (await this.count(item) >= n) return true;
      const l = (await this.near({ k: 'node', def: o.def ?? DROPS[item], r: 160 })).filter(e => (e.hpp ?? 1) > 0 && !skip.has(e.id)), t = l[0]; if (!t) throw new Error(`附近没有可采的 ${item}`);
      if (!await this.go(t.x, t.z, { r: 2.1, ms: 40000 }) && (await this.one(t.id))?.d > 3.2) { skip.add(t.id); continue; }
      await this.wield(null); await this.face(t.x, t.z, t.y + 0.6); await this.grab(); let moved = 0;
      await this.hold(16000, async () => { const e = await this.one(t.id); if (!e || (e.hpp ?? 1) <= 0) return true; if (e.d > 3.6 && ++moved > 2) return true; return false; });
      await sleep(500); await this.sweep(item);
    }
    throw new Error(`采 ${item} 超时，只有 ${await this.count(item)}/${n}`);
  }
  /** 从快捷栏拿起某类物品（id 前缀）；null 或没有则空手 */
  async wield(pre) { const s = await this.me(), i = pre ? s.hot.findIndex(x => x?.startsWith(pre) && s.bag[x]) : -1; if (i === s.sel) return i >= 0; await this.key(`Digit${(i < 0 ? s.sel : i) + 1}`); await sleep(120); return i >= 0; }
  /** 攻击键此刻写着做什么（图标与按下去的结果同源） */
  act() { return this.ev(() => { const a = window.__app.ctl.hud.act.value, el = document.querySelector('.act'); return { do: a.do, id: a.id, label: a.label, note: a.note, stuck: !!a.stuck, icon: el?.dataset.do }; }); }
  kit() { return this.ev(() => ({ ...window.__app.store.profile.value.kit })); }
  /** 把散落在身边的掉落捡起来 */
  async sweep(item, r = 9) { for (let i = 0; i < 4; i++) { const [d] = await this.near({ k: 'drop', item, r }); if (!d) return; await this.go(d.x, d.z, { r: 0.7, ms: 5000, run: false }); await sleep(250); } }
  /** 在制作面板里做：name=配方名（缺省用面板自己停下的那项，即指引选好的），times=点几次 */
  async craft(name, times = 1) {
    await this.panel('KeyC', 'craft'); if (name) { await this.p.locator('.p-craft .rec, .p-craft button', { hasText: name }).first().click(); await sleep(150); }
    const go = this.p.locator('.p-craft').getByRole('button', { name: /^制作 \d/ }); for (let i = 0; i < times; i++) { await go.click({ timeout: 4000 }); await sleep(260); } await this.close(); await this.grab();
  }
  /** 打开营造选一项，回到场景里找能落下的地方，左键放下。o: { cat 分类名, mat 用料, n 连放几块, keep 不退出 } */
  async build(name, o = {}) {
    await this.panel('KeyB', 'build'); if (o.cat) { await this.p.locator('.p-build button', { hasText: o.cat }).first().click(); await sleep(150); }
    const it = this.p.locator('.p-build .bld', { hasText: name }), tabs = this.p.locator('.p-build .cats button'); for (let i = 0; !await it.count() && i < await tabs.count(); i++) { await tabs.nth(i).click(); await sleep(200); }
    await it.first().click({ timeout: 5000 }); await this.until(() => window.__app.ctl.building, null, 4000, '进入放置'); await this.grab(); await this.spot(); const n0 = await this.ev(() => [...window.__app.store.ents.values()].filter(e => e.v.k === 'bld').length);
    await this.p.mouse.click(this.mx, this.my); const ok = await this.until(n => [...window.__app.store.ents.values()].filter(e => e.v.k === 'bld').length > n, n0, 4000); await sleep(200); if (!o.keep && await this.ev(() => window.__app.ctl.building)) { await this.p.mouse.click(this.mx, this.my, { button: 'right' }); await sleep(200); } if (!ok) throw new Error(`${name} 没有落成`);
  }
  /** 转动视角、挪几步，直到虚影变青 */
  async spot() {
    for (let i = 0; i < 24; i++) { await sleep(180); const b = await this.ev(() => window.__app.ctl.hud.build.value); if (b?.ok) return; if (i % 6 === 5) { await this.down('KeyW'); await sleep(700); await this.up('KeyW'); } else await this.look(170, 0); }
    throw new Error('找不到能落成的空地：' + (await this.ev(() => window.__app.ctl.hud.build.value?.why)));
  }
  /** 附近走得到的野生灵兽，由近到远；o: { sp, lv 等级上限 } */
  async prey(o = {}) { const l = await this.near({ k: 'beast', wild: true, alive: true, sp: o.sp, r: o.r ?? 120 }), out = []; for (const e of l) if ((e.lv ?? 1) <= (o.lv ?? 99) && !(o.skip?.has(e.id))) { const p = await this.ev(([x, z]) => window.__nav.path(window.__app.store, x, z, 2).at(-1), [e.x, e.z]); if (p && Math.hypot(p[0] - e.x, p[1] - e.z) < 3) out.push(e); if (out.length >= (o.n ?? 3)) break; } return out; }
  /** 低级灵兽、黏土、灵晶都在出生广场一带：追兽追远了就借星门回来，别让一章的坏运气连累后面 */
  async home() { const [p] = await this.pois('gate'), m = await this.me(); if (p && Math.hypot(p.x - m.x, p.z - m.z) > 60) { await this.cheat('tp gate'); await sleep(1200); } }
  /** 打残一只再投契符：按住 T 瞄准、松手投出，直到结契；打死了就换一只 */
  async bond(o = {}) {
    const n0 = (await this.me()).beasts.length, end = Date.now() + (o.ms ?? 110000), skip = new Set(); let thrown = 0;
    while (Date.now() < end) {
      const [t] = await this.prey({ ...o, skip, n: 1 }); if (!t) { /* 都打过了或走远了：等新的出来，到时限仍没有才算失败 */ if (Date.now() > end - 4000) throw new Error('附近没有合适的灵兽'); skip.clear(); await this.home(); await sleep(3000); continue; } await this.wield(null);
      if (o.watch) await o.watch('approach', t); const r = await this.fight(t.id, { ms: 45000, keys: o.keys ?? [null], done: e => e.hpr < (o.at ?? 0.3) }); if (o.watch) await o.watch('weak', t);
      for (let i = 0; r === 'done' && i < 6; i++) {
        const e = await this.one(t.id); if (!e || e.hpr <= 0) break; if (e.d > 9) await this.go(e.x, e.z, { r: 6, ms: 8000 }); await this.aimAt(t.id, 0.5, 30); await this.down('KeyT'); await sleep(450); await this.aimAt(t.id, 0.5, 26); if (o.watch && !i) await o.watch('throw', t); await this.up('KeyT'); thrown++;
        if (await this.until(n => window.__app.store.beasts.value.length > n, n0, 5500)) { const b = (await this.me()).beasts.at(-1); return `${b.sp} Lv.${b.lv}，投符 ${thrown} 次`; }
        await this.close(); await this.grab();
      }
      skip.add(t.id);
    }
    throw new Error('没能结契，投符 ' + thrown + ' 次');
  }
  /** 主线停在哪一环 */
  async quest() { return (await this.me()).quests[0]?.[0]; }
  async done(id, ms = 6000) { return this.until(id => window.__app.store.quests.value.done.includes(id), id, ms, `任务 ${id} 完成`); }
  /** 灵阵：点阵位，再点名册里的灵兽，直到真的装上 */
  async equip(slot, uid) {
    await this.panel('KeyK', 'array'); await this.p.locator(`.p-array [data-slot="${slot}"]`).first().click({ timeout: 4000 }); await sleep(300);
    if (!await this.p.locator('.p-array.picking').count()) await this.p.locator('.p-array .a-acts .go', { hasText: '换灵兽' }).click({ timeout: 4000 });
    const it = this.p.locator(`.a-item[data-uid="${uid}"] button`).first(); await it.hover({ timeout: 4000 }); await sleep(200); await it.click();
    await this.p.locator('.p-array .a-acts .go', { hasText: '放入' }).click({ timeout: 4000 });
    for (let i = 0; i < 25 && (await this.me()).lo[slot] !== uid; i++) await sleep(200); if ((await this.me()).lo[slot] !== uid) throw new Error(`没能装上「${slot}」`); await sleep(300);
  }
  /** 近处一块平整的空地 */
  // 先对齐实际落点，传送门和宝箱也会挡住地基。
  async flat(r = 3, hut = false) { const p = await this.ev(([r, hut]) => { const s = window.__app.store, t = s.info.terrain, m = s.me, snap = v => hut ? Math.round(v / 2) * 2 : Math.floor(v) + 0.5; for (const tol of [0.35, 0.8]) for (let d = 4; d < 70; d += 2) for (let a = 0; a < 6.28; a += 2 / d) { const x = snap(m.x + Math.sin(a) * d), z = snap(m.z + Math.cos(a) * d); let lo = 1e9, hi = -1e9; for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { const h = t.biome(x + i, z + j) === 'path' ? 1e8 : t.height(x + i, z + j); lo = Math.min(lo, h); hi = Math.max(hi, h); } if (hi - lo > tol || hi > 1e7 || (t.water !== null && lo < t.water + 0.4)) continue; let ok = !t.solids.some(q => Math.abs(q.x - x) < q.hx + r + 1 && Math.abs(q.z - z) < q.hz + r + 1) && !t.pois.some(q => ['gate', 'altar', 'rift', 'npc', 'chest', 'lock'].includes(q.kind) && Math.hypot(q.x - x, q.z - z) < q.r + r + 1.5); if (ok) for (const e of s.ents.values()) if (['node', 'bld', 'plot', 'npc', 'portal', 'chest', 'extract'].includes(e.v.k) && Math.hypot(e.x - x, e.z - z) < r + 1.5) ok = false; if (ok && window.__nav.path(s, x, z, 1.5).length) return [x, z]; } return null; }, [r, hut]); if (!p) throw new Error('附近没有平地'); return p; }
  /** 对着目标放兵技，直到用满 n 次 */
  async cast(id, n, key = 'right') {
    for (let i = 0; i < n; i++) {
      const e = await this.one(id); if (e) { if (e.d > 3.4) await this.go(e.x, e.z, { r: 2.6, ms: 9000 }); await this.face(e.x, e.z, e.y + 0.5); }
      await this.until(k => !(window.__app.store.vit.value?.cd[k]?.[0] > 0.2) && window.__app.store.vit.value.sp > 20, key === 'right' ? 'weapon' : { KeyE: 'wing', KeyR: 'relic', KeyQ: 'armor' }[key], 15000, '幻技冷却');
      if (key === 'right') await this.p.mouse.click(this.mx, this.my, { button: 'right' }); else await this.key(key); await sleep(900);
    }
  }
  /** 把准星压到地上某一点 */
  async aimPt(x, y, z, tol = 7) {
    for (let i = 0; i < 14; i++) {
      const r = await this.ev(([x, y, z]) => { const a = window.__app, cam = a.engine.camera, v = cam.position.clone().set(x, y, z).project(cam), c = a.ctl.hud.cursor.value; return { x: (v.x + 1) / 2 * innerWidth - c[0], y: (1 - v.y) / 2 * innerHeight - c[1], back: v.z > 1, fov: cam.fov, h: innerHeight }; }, [x, y, z]);
      if (r.back) { await this.face(x, z); continue; } if (Math.hypot(r.x, r.y) < tol) return true; const f = r.fov / 180 * Math.PI / r.h / (0.0024 * Math.min(1.2, Math.max(0.5, r.fov / 62))); await this.look(r.x * f * 0.85, r.y * f * 0.85); await sleep(110);
    }
    return false;
  }
  /** 行囊里装着某物的那一格 */
  async cell(id) { return this.p.locator('.p-bag .grid .slot').nth(await this.ev(id => window.__app.store.bag.value.findIndex(b => b?.id === id), id)); }
  blds(def) { return this.near({ k: 'bld', def, r: 60, max: 90 }); }
  /** 手里拿着虚影，一块块对准 spots 放下。spots: [x, y, z, 朝向 0|1][]；返回落成数 */
  async lay(name, def, spots) {
    await this.panel('KeyB', 'build'); const it = this.p.locator('.p-build .bld', { hasText: name }), tabs = this.p.locator('.p-build .cats button'); for (let i = 0; !await it.count() && i < await tabs.count(); i++) { await tabs.nth(i).click(); await sleep(200); }
    await it.first().click({ timeout: 5000 }); await this.until(() => window.__app.ctl.building, null, 4000, '进入放置'); await this.grab(); let n = 0; const why = [];
    for (const [x, y, z, rot = 0] of spots) {
      for (let i = 0; i < 4 && (await this.ev(() => window.__app.ctl.build_.rot)) % 2 !== rot; i++) { await this.p.mouse.wheel(0, 120); await sleep(160); }
      // 看着虚影修正：落点偏了就往回带；视线被挡住就换一侧站
      const off = async () => { const a = await this.ev(() => { const a = window.__app.ctl.build_.at; return a && { x: a.x, y: a.y, z: a.z }; }); return a && { x: a.x - x, z: a.z - z, y: a.y - y }; }; let e = null;
      for (let t = 0; t < 5; t++) { let ax = x, az = z; for (let i = 0; i < 6; i++) { await this.aimPt(ax, y, az, 5); await sleep(180); e = await off(); if (e && Math.abs(e.x) < 0.6 && Math.abs(e.z) < 0.6 && Math.abs(e.y) < 1.3) break; if (e) { ax -= e.x * 0.6; az -= e.z * 0.6; } } if (e && Math.abs(e.x) < 0.6 && Math.abs(e.z) < 0.6 && Math.abs(e.y) < 1.3) break; const a = [[0, -5], [0, 5], [5, 0], [-5, 0]][t]; if (a) await this.go(x + a[0], z + a[1], { r: 1.2, ms: 9000 }); }
      if (!e || Math.abs(e.x) >= 0.6 || Math.abs(e.z) >= 0.6 || Math.abs(e.y) >= 1.3) { why.push(`${x},${z}：虚影对不上 ${JSON.stringify(e)}`); continue; } const had = (await this.blds(def)).length; await this.p.mouse.click(this.mx, this.my);
      if (await this.until(([d, n]) => [...window.__app.store.ents.values()].filter(e => e.v.k === 'bld' && e.v.def === d).length > n, [def, had], 2500)) n++; else why.push(`${x},${z}：${await this.ev(() => window.__app.ctl.build_.why ?? '没落下')} 偏 ${JSON.stringify(e)}`);
    }
    if (await this.ev(() => window.__app.ctl.building)) { await this.p.mouse.click(this.mx, this.my, { button: 'right' }); await sleep(200); } if (n < spots.length) throw new Error(`${name} 只落成 ${n}/${spots.length}：${why.join('；')}`); return n;
  }
  /** 把当前存档取出来（JSON），便于从某一章接着跑 */
  async dump() { await this.send({ c: 'save' }); await sleep(700); return this.ev(() => new Promise((ok, no) => { const r = indexedDB.open('spirit-realms', 1); r.onerror = () => no(new Error('打不开存档库')); r.onsuccess = () => { const q = r.result.transaction('saves').objectStore('saves').getAll(); q.onsuccess = () => ok(JSON.stringify({ recs: q.result, debut: localStorage.getItem('sr.debut') })); }; })); }
  async restore(json) { await this.ev(j => new Promise(ok => { const d = JSON.parse(j); if (d.debut) localStorage.setItem('sr.debut', d.debut); const r = indexedDB.open('spirit-realms', 1); r.onupgradeneeded = () => r.result.createObjectStore('saves'); r.onsuccess = () => { const t = r.result.transaction('saves', 'readwrite'); for (const x of d.recs) t.objectStore('saves').put(x, x.meta.id); t.oncomplete = () => ok(); }; }), json); await this.p.reload(); await this.p.waitForFunction(() => window.__app, null, { timeout: 30000 }); }
  /** 标题画面点「继续」 */
  async resume() { await this.p.locator('.title nav .mi').first().click({ timeout: 30000 }); await this.ready(); await this.hook(); if (!process.env.E2E_DRAW) await this.draw(false); await this.grab(); }
}

/** 各章。g=玩家，S=章节之间传的东西 */
export const CH = {
  async 开局(g) {
    await g.p.getByText('开始游戏').first().waitFor({ timeout: 40000 }); if (!process.env.E2E_DRAW) await g.draw(false); await g.p.getByText('开始游戏').first().click(); await g.p.getByText('踏入灵境').first().waitFor({ timeout: 20000 });
    const seed = g.p.locator('input[placeholder="留空则随机"]'); if (await seed.count()) await seed.fill('2024'); await g.p.getByText('踏入灵境').first().click(); await g.ready(); await g.hook(); await g.grab();
    /* 新存档：不用点任何东西，任务名、目标进度、怎么做都在一张卡上 */ const c = await g.how(/WASD/, '拾取木材'); if (c.n !== 1 || c.tag !== '主线' || c.name !== '初醒青岚' || c.goals.map(x => x.text + x.num).join() !== '拾取木材0/10,拾取石料0/6,割取草纤维0/8') throw new Error('任务卡不对：' + JSON.stringify(c)); if (await g.p.locator('.coach, .coach-tab, .coach-line, .basics').count()) throw new Error('还有单独的指引卡'); return c.how;
  },
  async 教学(g) {
    await g.look(260, 0); await sleep(400); await g.look(-120, 40); for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD']) { await g.down(k); await sleep(450); await g.up(k); } await g.key('Space'); await sleep(900); await g.key('ShiftLeft'); await sleep(900); await g.key('KeyF'); await sleep(400); return (await g.how(/树.*左键/, '拾取木材')).how;   /* 会走会看了，改说怎么采 */
  },
  async 问路(g) { const [n] = await g.near({ k: 'npc', r: 60 }); if (!n) throw new Error('出生点没有引路人'); await g.use(n.id); await g.until(() => window.__app.ui.current === 'dialog', null, 5000, '对话'); await g.shot('dialog'); await g.close(); await g.grab(); return n.name; },
  async 徒手采集(g) { const t = Date.now(); await g.gather('wood', 10); const c = await g.how(/岚石/, '拾取石料'); if (!c.goals[0].ok || c.goals[0].num !== '10/10') throw new Error('木材采够了没打勾'); await g.gather('stone', 6); await g.how(/草/, '割取草纤维'); await g.gather('fiber', 8); await g.done('m01'); return `${((Date.now() - t) / 1000).toFixed(0)} 秒`; },
  async 斧凿(g) {
    for (const [i, n] of [['wood', 13], ['stone', 9], ['fiber', 6]]) await g.gather(i, n); await g.craft('石斧'); await g.craft('石镐'); const k = await g.kit(), m = await g.me(); if (k.axe !== 1 || k.pick !== 1) throw new Error('斧镐没有记到身上：' + JSON.stringify(k));
    if (m.bag.axe1 || m.bag.pick1 || m.hot.some(x => /^(axe|pick)/.test(x ?? ''))) throw new Error('工具还占着行囊或快捷栏'); if (!await g.sawToast('得到石斧', 1000)) throw new Error('没有说得到石斧怎么用');
    /* 做过的写着「已拥有」，不让再做 */ await g.panel('KeyC', 'craft'); await g.p.locator('.p-craft .rec', { hasText: '石斧' }).first().click(); if (!await g.p.locator('.p-craft').getByRole('button', { name: '已拥有', exact: true }).isDisabled()) throw new Error('石斧还能重复做'); await g.shot('owned'); await g.close(); await g.grab();
    /* 站到树前，攻击键自己变成斧子；挥一下手里就是斧子，停手换回来 */ const [t] = (await g.near({ k: 'node', def: DROPS.wood, r: 120 })).filter(e => (e.hpp ?? 1) > 0); await g.go(t.x, t.z, { r: 2.1 }); await g.face(t.x, t.z, t.y + 0.6); await sleep(300); const a = await g.act(); if (a.do !== 'axe' || a.icon !== 'axe') throw new Error('对着树攻击键没变成斧：' + JSON.stringify(a)); await g.hold(700); const hold = () => g.ev(() => window.__app.store.ents.get(window.__app.store.you)?.v.hold); if (await hold() !== 'axe1') throw new Error('手里没换成斧子：' + await hold()); await g.shot('axe'); if (!await g.until(() => !window.__app.store.ents.get(window.__app.store.you)?.v.hold, null, 3000)) throw new Error('停手后没把斧子收起来');
    await g.gather('wood', 14); await g.gather('stone', 8); await g.build('工作台'); await g.done('m02'); await g.shot('workbench');
  },
  async 第一契(g) { const r = await g.bond({ lv: 3 }); await g.done('m03'); return r; },
  async 幻化成兵(g) {
    /* 旁边还有野兽在咬时特写会让路，先清场 */ await g.cheat('kill 40'); await sleep(800); const b = (await g.me()).beasts[0]; await g.equip('weapon', b.uid); await g.shot('array'); await g.key('Escape'); const f = await g.until(() => window.__app.ctl.spotting, null, 5000); if (!f) throw new Error('关上灵阵后没有化形特写');
    await g.until(() => document.querySelector('.debut'), null, 12000, '化形名号'); await g.shot('debut'); await g.until(() => !window.__app.ctl.spotting, null, 15000, '特写收回'); await g.grab();
    const [t] = (await g.near({ k: 'node', def: ['rock_wind', 'tree_green', 'ore_copper'], r: 80 })).filter(e => e.hpp !== 0); await g.cast(t.id, 3); await g.done('m04'); return (await g.text('.ring')).slice(0, 40);
  },
  async 以技代斧(g) {
    await g.gather('wood', (await g.count('wood')) + Math.max(0, 40 - (await g.me()).quests[0][1])); /* 只挑地上走的，免得追着鸟下了水；没打成的下回换一只 */ const skip = new Set(); for (let i = 0; i < 20 && !(await g.me()).done.includes('m05'); i++) { const [t] = await g.prey({ lv: 4, sp: ['leafox', 'mossbun', 'pebblehog'], skip }); if (!t) { skip.clear(); await g.home(); await sleep(3000); continue; } if (await g.fight(t.id, { ms: 30000, keys: ['right', null] }) !== 'done') skip.add(t.id); await sleep(500); await g.sweep('meat'); }
    await g.done('m05'); await g.shot('chop');
  },
  async 炊烟(g) {
    /* 兽肉是概率掉落，手气差时多打几只 */ for (let i = 0; i < 14 && await g.count('meat') < 2; i++) { const [t] = await g.prey({ lv: 4, sp: ['leafox', 'mossbun', 'pebblehog'] }); if (!t) { await g.home(); await sleep(3000); continue; } await g.fight(t.id, { ms: 30000, keys: ['right', null] }); await sleep(500); await g.sweep('meat'); }
    await g.home(); await g.gather('wood', 14); await g.gather('stone', 8); await g.gather('fiber', 14); await g.build('篝火'); const fire = (await g.near({ k: 'bld', def: 'campfire' }))[0]; await g.use(fire.id); await g.until(() => window.__app.ui.current === 'station', null, 5000, '烹饪面板'); await g.shot('cook');
    const go = g.p.locator('.p-station, .p-craft').getByRole('button', { name: /^(制作|烹制|开工) ?\d?/ }).first(); await go.click(); await sleep(300); await go.click().catch(() => {}); await g.close(); await g.grab(); await g.build('草床'); await g.done('m06', 40000);
  },
  async 形影相随(g) {
    await g.home();
    const r = await g.bond({ lv: 5, at: 0.45, sp: ['leafox', 'galehawk', 'mossbun', 'pebblehog'] }); const u = (await g.me()).beasts.at(-1).uid;
    // 结契后附近的同伴还会追打，先走回星门再打开灵阵。
    const [gate] = await g.pois('gate'); await g.go(gate.x, gate.z, { r: 4 }); await g.rest();
    await g.equip('f1', u); await g.close(); await g.grab(); await g.done('m07'); await g.until(u => [...window.__app.store.ents.values()].some(e => e.v.k === 'beast' && e.v.owner === window.__app.store.you), null, 6000, '随行灵兽现身'); await g.shot('follow'); return r;
  },
  async 一畦灵田(g) {
    /* 下雨会替你浇好，提示直接跳到等长熟：放晴才走得到浇水那步 */ await g.cheat('weather clear', 'kill 40'); await g.home(); await g.gather('fiber', 6); await g.gather('clay', 5); await g.craft('石锄'); await g.craft('陶水壶'); const kit = await g.kit(); if (kit.hoe !== 1 || kit.can !== 1) throw new Error('锄与壶没有记到身上：' + JSON.stringify(kit)); /* 岩系幻技会顺手翻开地：已有空畦就该直接教播种 */ const row = (await g.how((await g.near({ k: 'plot', r: 58 })).some(p => !p.def) ? /播/ : /翻地/, '收获作物')).goals.find(x => x.now); if (row.num !== '0/4') throw new Error('种田目标写的是 ' + JSON.stringify(row));
    // 找一块草地，拿着种子一格格来：按一下翻地，再按一下播种；苗缺水时还是按它，自动换水壶。全程不用切换工具
    const [x, z] = await g.flat(), h = (x, z) => g.ev(([x, z]) => window.__app.store.info.terrain.height(x, z), [x, z]); await g.go(x, z - 1.6, { r: 0.8 }); { /* 没走到位就会锄在土路上 */ const m = await g.me(); if (Math.hypot(m.x - x, m.z - z + 1.6) > 1) { await g.cheat(`tp ${x} ${z - 1.6}`); await sleep(800); } }
    let seed = (await g.me()).hot.filter(i => i?.startsWith('seed_')).pop(); if (!seed || await g.count(seed) < 4) {   // 快捷栏里没有够种一垄的：照指引开行囊，停在哪样就双击哪样
      await g.panel('Tab', 'bag'); await g.shot('bag-seed'); await g.p.locator('.p-bag .grid .slot.sel').first().dblclick({ timeout: 4000 }); await sleep(500); await g.close(); await g.grab(); const s = await g.me(); seed = s.hot[s.sel]; if (!seed?.startsWith('seed_')) throw new Error('没拿到种子：' + seed);
    }
    /* 没拿种子时对着空地按攻击不会误翻草地 */ await g.wield(null); await g.aimPt(x, await h(x, z), z); await sleep(250); if ((await g.act()).do === 'hoe') throw new Error('空着手也想翻地'); const all = () => g.near({ k: 'plot', r: 12 }), n0 = (await all()).length; await g.wield(seed); const steps = [];
    for (const [i, j] of [[-1, 0], [0, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]) {
      // 锄头落在身前 1.6 米，站在第一行外只转镜头会反复翻同一行。
      if (i === -1) { await g.walk(x, z + j - 1.6, { r: .4, ms: 5000, run: false }); await sleep(300); }
      const X = x + i, Z = z + j, Y = await h(X, Z), at = async () => (await all()).find(p => Math.hypot(p.x - X, p.z - Z) < 0.7); await g.aimPt(X, Y, Z); await sleep(200);
      for (let k = 0; k < 6 && !(await at())?.def; k++) { const a = await g.act(); if (steps.at(-1) !== a.do) steps.push(a.do); await g.hold(160); await sleep(620); if (!k && !i && !j) await g.shot('till'); if (k === 2) { const p = await at(); if (p) await g.aimPt(p.x, p.y, p.z); } }
    }
    const some = (await all()).filter(p => p.def); if (some.length < 4 || some.length + n0 < 5) throw new Error(`只种下 ${some.length} 格，按键依次是 ${steps}`); if (!/hoe,sow/.test(steps.join())) throw new Error('不是先翻地再播种：' + steps); /* 旁边有水或路过一阵雨，苗可能已经湿透：那就该直接说等着 */ const wet = (await all()).filter(p => p.def).every(p => p.data?.w >= 0.25); await g.how(wet ? /浇水|等它长熟/ : /浇水/, '收获作物'); await g.shot('sow');
    /* 手里还拿着种子，对着缺水的苗按攻击＝浇水 */ const dry = async () => (await all()).filter(p => p.def && !(p.data?.w >= 0.25)); let thirsty = await dry(); if (!thirsty.length && !steps.includes('can') && !wet) throw new Error('苗湿了，却没见换过水壶'); /* 按着种的时候已经顺手浇过的不算 */ for (let i = 0; i < 4 && thirsty.length; i++) { for (const p of thirsty) { if (!(await dry()).some(q => q.id === p.id)) continue; await g.go(p.x, p.z, { r: 1.7, ms: 6000, run: false }); await (i ? g.aimPt(p.x, p.y, p.z) : g.face(p.x, p.z, p.y)); /* 机器慢时镜头转过去、判断换过来要多等几帧；一直说要翻地才算错 */ let a; for (let k = 0; k < 8; k++) { await sleep(150); a = await g.act(); if (a.do !== 'hoe') break; } if (a.do === 'hoe') { const m = await g.me(), q = (await all()).find(o => o.id === p.id); throw new Error(`对着苗却要翻地：第 ${i} 轮，苗 ${p.x},${p.z} 水分 ${q?.data?.w}，人 ${m.x.toFixed(1)},${m.z.toFixed(1)}，判断 ${JSON.stringify(a)}，田 ${JSON.stringify((await all()).map(o => [o.x, o.z, o.def ? 1 : 0, +(o.data?.w ?? 0).toFixed(2)]))}`); } await g.hold(900); } /* 漏浇的那块还标着「浇水」，照着再补 */ await sleep(400); thirsty = await dry(); }
    await g.how(/等它长熟/, '收获作物'); await g.shot('water'); const n = (await all()).filter(p => p.def); if (n.length < 4) throw new Error(`只种下 ${n.length} 格`); return `按键依次 ${[...new Set(steps)]}，种下 ${n.length} 格 ${n[0].def}，浇透 ${n.filter(p => p.data?.w > 0.4).length} 格`;
  },
  async 收成(g) {   // 快进：等三分钟太久；一天内的水分不够长熟，干了就再浇一遍
    const ripe = () => g.ev(() => [...window.__app.store.ents.values()].filter(e => e.v.k === 'plot' && e.v.def && (e.v.data?.g ?? 0) >= 1).length);
    /* 按着浇水的工夫有的已经熟了，会顺手收下来；收够了任务就算完 */ const got = async () => (await g.me()).done.includes('m08'); for (let i = 0; i < 8 && await ripe() < 4 && !await got(); i++) { await g.cheat('skip 120'); await sleep(500); await g.wield(null); for (const p of await g.ev(() => [...window.__app.store.ents.values()].filter(e => e.v.k === 'plot' && e.v.def && (e.v.data?.g ?? 0) < 1 && (e.v.data?.w ?? 0) < 0.25).map(e => ({ x: e.x, y: e.y, z: e.z })))) { await g.go(p.x, p.z, { r: 1.7, ms: 6000, run: false }); await g.face(p.x, p.z, p.y); await g.hold(900); } }
    if (await got()) return '浇水时顺手收够了'; if (await ripe() < 4) throw new Error('没长熟'); await g.how(/收割/, '收获作物'); await g.shot('ripe'); const l = await g.near({ k: 'plot', r: 30 });
    // 四格熟了不代表最近一格也熟了。同样成熟的仍按距离收。
    const ripeFirst = p => Number((p.data?.g ?? 0) >= 1);
    l.sort((a, b) => ripeFirst(b) - ripeFirst(a));
    let i = 0;
    for (const p of l) {
      if ((await g.me()).done.includes('m08')) break;
      const e = await g.one(p.id); if (!e?.def) continue;
      if (i++ % 2) await g.use(p.id, { r: 1.6, ms: 8000 });
      else {
        await g.go(p.x, p.z, { r: 1.5, ms: 8000, run: false });
        await g.aimPt(p.x, p.y + 0.2, p.z); await sleep(200); let a = await g.act();
        // 站在稻丛里俯视时，准星有时落到相邻未熟的田，退到田边重新对准。
        if (a.id !== p.id && a.label !== '收割') {
          await g.walk(p.x, p.z - 1, { r: .3, ms: 4000, run: false }); await g.face(p.x, p.z, p.y);
          await g.aimPt(p.x, p.y, p.z, 4); await sleep(250); a = await g.act();
        }
        if (a.label !== '收割') throw new Error('对着熟了的庄稼攻击键写的是 ' + JSON.stringify(a));
        await g.hold(500);
      }
      await sleep(500);
    }
    await g.done('m08'); return `${l[0]?.def ?? '作物'}`;
  },
  async 营造小屋(g) {   // 备料是作弊给的（木料、草、门上的木板与麻绳），摆放全是真实操作
    await g.cheat('give wood 90', 'give fiber 40', 'give plank 1', 'give rope 1', 'give fiber 14'); const [cx, cz] = await g.flat(3, true); await g.go(cx, cz - 5, { r: 1 }); const y = await g.ev(([x, z]) => window.__app.store.info.terrain.height(x, z), [cx, cz]);
    const cell = [[-1, 1], [1, 1], [-1, -1], [1, -1]]; await g.lay('木地基', 'foundation_wood', cell.map(([a, b]) => [cx + a, y, cz + b])); const top = (await g.blds('foundation_wood'))[0].y + 0.35;
    await g.lay('木墙', 'wall_wood', [[cx - 1, top, cz + 2], [cx + 1, top, cz + 2], [cx - 2, top, cz + 1, 1], [cx - 2, top, cz - 1, 1], [cx + 2, top, cz + 1, 1], [cx + 2, top, cz - 1, 1], [cx - 1, top, cz - 2]]); await g.shot('hut-walls'); await g.lay('木门墙', 'door_wood', [[cx + 1, top, cz - 2]]);
    await g.lay('茅草屋顶', 'roof_wood', [[cx - 1, top + 3, cz - 1], [cx + 1, top + 3, cz - 1], [cx - 1, top + 3, cz + 1], [cx + 1, top + 3, cz + 1]]); await g.go(cx + 5, cz - 7, { r: 1.2 }); await g.face(cx, cz, y + 1.5); await g.shot('hut');
    const door = (await g.blds('door_wood'))[0]; await g.go(cx + 1, cz - 3.6, { r: 0.7 }); await g.use(door.id, { r: 2.4 }); await sleep(700); await g.face(cx + 1, cz + 1, top); await g.down('KeyW'); await sleep(900); await g.up('KeyW'); const s = await g.me(); await g.shot('hut-in'); if (Math.abs(s.x - cx) > 2 || Math.abs(s.z - cz) > 2.2) throw new Error(`进不了屋：${s.x.toFixed(1)},${s.z.toFixed(1)}，屋心 ${cx},${cz}`); await g.build('草床'); const [bed] = await g.blds('bed_straw'); await g.shot('hut-bed'); if (Math.abs(bed.x - cx) > 2 || Math.abs(bed.z - cz) > 2) throw new Error('床没摆进屋里'); return `屋心 ${cx},${cz}`;
  },
  async 灵枢初立(g) {
    await g.home(); if (await g.count('crystal') < 3) await g.gather('crystal', 3); await g.gather('stone', 10); await g.gather('wood', 4); await g.build('灵枢柱'); const p = (await g.blds('pillar'))[0];
    let b = (await g.me()).beasts.find(b => !Object.values(b.lo ?? {}).length), s = await g.me(); b = s.beasts.find(b => !Object.values(s.lo).includes(b.uid)); if (!b) { await g.bond({ lv: 6, at: 0.45 }); s = await g.me(); b = s.beasts.find(b => !Object.values(s.lo).includes(b.uid)); }
    await g.go(p.x, p.z, { r: 2.2 }); await g.use(p.id); await g.until(() => window.__app.ui.current === 'pillar', null, 5000, '灵枢柱面板'); await g.p.locator('.p-pillar .ctrl button', { hasText: 'Lv' }).first().click({ timeout: 3000 }).catch(() => g.p.locator('.p-pillar .bl button, .p-pillar .blist button').first().click({ timeout: 3000 })); await sleep(300); await g.shot('pillar'); await g.p.getByRole('button', { name: '请它驻守' }).click({ timeout: 4000 }); await g.done('m09'); await sleep(600); await g.shot('pillar2'); await g.close(); await g.grab();
    const d0 = (await g.one(p.id)).data; await sleep(12000); await g.shot('pillar-work'); return JSON.stringify({ sp: d0?.sp, work: d0?.work, note: (await g.one(p.id)).data?.note });
  },
  async 进食(g) {
    await g.cheat('hunger 40'); const id = ['roastmeat', 'mushskewer', 'bread', 'berry'], bag = (await g.me()).bag, f = id.find(i => bag[i]); if (!f) throw new Error('没有吃的'); const h0 = (await g.me()).hunger;
    await g.panel('Tab', 'bag'); await g.shot('bag'); await (await g.cell(f)).click(); await sleep(300); const name = await g.text('.p-bag h3, .p-bag h2:nth-of-type(2)'); await g.p.locator('.p-bag').getByRole('button', { name: /^(食用|服用)$/ }).click({ timeout: 3000 }); await g.until(h => window.__app.store.vit.value.hunger > h + 1, h0, 5000, '饱食上涨'); await g.close(); await g.grab(); return `${name || f}：${h0.toFixed(0)} → ${(await g.me()).hunger.toFixed(0)}`;
  },
  async 过夜(g) {
    await g.cheat('time 21.5', 'heal'); const [bed] = await g.blds('bed_straw'), day = (await g.me()).day; if (!bed) throw new Error('没有床'); await g.go(bed.x, bed.z, { r: 1.8, ms: 90000 }); await g.shot('night');
    // 清场也会惊动圈外同族。只处理床边的野兽，等五秒战斗状态结束再按就寝。
    for (let i = 0; i < 4; i++) {
      if ((await g.near({ k: 'beast', wild: true, alive: true, r: 16 })).length) { await g.cheat('kill 16'); await sleep(5300); }
      await g.use(bed.id, { r: 1.8 }); await sleep(900); if (await g.ev(() => !!window.__app.store.vit.value?.rest || window.__app.store.me.anim === 'sleep')) break; await sleep(5000);
    }
    await g.shot('sleep'); await g.until(d => window.__app.store.day.value > d, day, 15000, '天亮'); await sleep(1500); await g.shot('morning'); return `第 ${(await g.me()).day} 日 ${((await g.me()).time * 24).toFixed(1)} 时`;
  },
  async 倒下与醒来(g) {
    const [bed] = await g.blds('bed_straw'); await g.cheat('tp ' + ((await g.me()).x + 30) + ' ' + ((await g.me()).z + 10)); await sleep(500); await g.cheat('kill me'); await g.until(() => window.__app.ui.current === 'death', null, 8000, '倒地画面'); await sleep(900); await g.shot('death'); await g.p.getByRole('button', { name: '回到归处' }).click({ timeout: 5000 });
    await g.until(() => window.__app.store.vit.value.hp > 1 && window.__app.store.vit.value.downed === undefined, null, 10000, '复活'); await sleep(800); await g.grab(); const s = await g.me(), d = bed ? Math.hypot(s.x - bed.x, s.z - bed.z) : -1; await g.shot('respawn'); if (bed && d > 6) throw new Error(`没在床边醒来，离床 ${d.toFixed(0)}`); return `离床 ${d.toFixed(1)} 步，生命 ${s.hp.toFixed(0)}`;
  },
  async 存档再续(g) {
    const a = await g.me(); await g.key('Escape'); await g.until(() => window.__app.ui.current === 'menu', null, 4000, '菜单'); await g.shot('menu'); await g.p.getByText('保存并回到标题').click(); await g.p.getByRole('button', { name: '离开', exact: true }).click({ timeout: 4000 }); await g.p.getByText('开始游戏').first().waitFor({ timeout: 20000 }).catch(() => g.p.locator('.title nav .mi').first().waitFor({ timeout: 5000 })); await sleep(800); await g.shot('title2'); await g.p.reload(); await g.p.waitForFunction(() => window.__app, null, { timeout: 30000 }); await g.resume();
    const b = await g.me(), bad = []; const diff = [...new Set([...Object.keys(a.bag), ...Object.keys(b.bag)])].filter(k => a.bag[k] !== b.bag[k]).map(k => `${k} ${a.bag[k] ?? 0}→${b.bag[k] ?? 0}`); if (diff.length) bad.push('行囊 ' + diff.join('、')); if (a.beasts.length !== b.beasts.length) bad.push('灵兽'); if (JSON.stringify(a.lo) !== JSON.stringify(b.lo)) bad.push('灵阵'); if (Math.hypot(a.x - b.x, a.z - b.z) > 3) bad.push(`位置差 ${Math.hypot(a.x - b.x, a.z - b.z).toFixed(1)}`); if (a.quests[0]?.[0] !== b.quests[0]?.[0]) bad.push('任务'); if (a.lv !== b.lv) bad.push('等级'); if (bad.length) throw new Error('续档不一致：' + bad.join('、')); return `Lv.${b.lv}，灵兽 ${b.beasts.length}，主线 ${b.quests[0]?.[0]}`;
  },
  async 灵纹与共鸣(g) {   // 作弊到 5 级，看第一次刻纹与第一次共鸣
    await g.cheat('lv 5'); await sleep(600); await g.close(); await g.grab(); const s = await g.me(), used = new Set(Object.values(s.lo)), free = s.beasts.filter(b => b.uid !== s.lo.weapon); if (!free.length) throw new Error('没有第二只灵兽'); await g.panel('KeyK', 'array'); await g.shot('rune0'); await g.equip('r1', free[0].uid); await sleep(900); await g.shot('rune1'); await g.key('Escape'); await g.until(() => document.querySelector('.debut.carved'), null, 14000, '灵纹入阵的亮相'); await sleep(700); await g.shot('rune2'); const card = await g.text('.debut'); await g.until(() => !window.__app.ctl.spotting, null, 15000, '特写收回'); await g.grab(); return `${free[0].sp} 入 r1${used.has(free[0].uid) ? '（自别位挪来）' : ''}：${card}`;
  },
  async 自己的兵器(g) {   // 料是作弊给的；走到工作台打造、当场拿上、到行囊里换回来，全是真实键鼠
    const st = () => g.ev(() => { const s = window.__app.store, p = s.profile.value, c = s.loadout.value.compiled; return { hand: p.wear?.hand, type: c.basic.type, lo: JSON.stringify(s.presets.value[p.preset]), skill: c.skills.weapon?.name, atk: Math.round(s.sheet.value?.stats.atk ?? s.loadout.value.stats.atk) }; });
    await g.cheat('give copperbar 4', 'give wood 12', 'give rope 2', 'kill 40'); const a = await st(), [w] = await g.blds('workbench'); if (!w) throw new Error('没有工作台'); await g.go(w.x, w.z, { r: 2.4, ms: 60000 }); await g.use(w.id); await g.until(() => window.__app.ui.current === 'station', null, 5000, '工作台面板');
    const P = g.p.locator('.p-station'), tap = async (sel, o) => { await P.locator(sel, o).first().click({ timeout: 5000 }); await sleep(250); }; await tap('.side-tab', { hasText: '装备' }); const n = await P.locator('.rec').count(); if (n > 14) throw new Error(`装备一下列了 ${n} 件`); await tap('.it-parts [role=tab]', { hasText: '兵器' });
    await tap('.rec', { hasText: '赤铜长枪' }); const cmp = await P.locator('.wr-cmp').innerText(); if (!/左键打法/.test(cmp) || !/长枪/.test(cmp)) throw new Error('没写换上之后左键怎么打：' + cmp); await g.shot('forge'); await P.getByRole('button', { name: '打造', exact: true }).click({ timeout: 4000 });
    await P.getByRole('button', { name: '全部收取' }).click({ timeout: 40000 }); await P.getByRole('button', { name: '穿上', exact: true }).click({ timeout: 6000 }); await g.until(() => window.__app.store.profile.value.wear?.hand === 'arm_spear_1', null, 5000, '长枪拿在手上'); await sleep(400); const b = await st(); if (b.type !== 'spear') throw new Error('左键没换成长枪的打法：' + b.type); if (b.lo !== a.lo || b.skill !== a.skill) throw new Error('换兵器动了灵阵'); await g.close(); await g.grab(); await g.hold(700); await g.shot('spear');
    /* 行囊里点开旧剑，写着差多少，换回去；换下的长枪落在原来那一格 */ await g.panel('Tab', 'bag'); await g.p.locator('.p-bag .side-tab', { hasText: '装备' }).click(); await (await g.cell(a.hand)).click(); await sleep(300); const c = await g.text('.p-bag .wr-cmp'); if (!/攻击/.test(c)) throw new Error('行囊里没有前后对照：' + c); await g.shot('bag-wear'); await g.p.locator('.p-bag').getByRole('button', { name: '换上', exact: true }).click({ timeout: 4000 }); await g.until(h => window.__app.store.profile.value.wear.hand === h, a.hand, 5000, '换回旧剑'); if (!(await g.me()).bag.arm_spear_1) throw new Error('换下的长枪不见了');
    await (await g.cell('arm_spear_1')).dblclick(); await g.until(() => window.__app.store.profile.value.wear.hand === 'arm_spear_1', null, 5000, '双击换上'); await g.close(); await g.grab(); return `${a.type}→${b.type}，攻击 ${a.atk}→${b.atk}`;
  },
  async 变身与骑乘(g) {   // 五级：遁位、坐骑位都开了；灵兽是作弊给的，放进去、攒真气之后按键是真的
    await g.cheat('beast galehawk 5', 'beast cloudsheep 5', 'time 10', 'kill 60'); await sleep(500); const s = await g.me(), of = sp => s.beasts.findLast(b => b.sp === sp).uid; await g.panel('KeyK', 'array'); await g.equip('wing', of('galehawk')); /* 刚打过架时换阵要隔八秒 */ for (let i = 0; ; i++) { try { await g.equip('core', of('cloudsheep')); break; } catch (e) { if (i > 2) throw e; await sleep(4000); } } await g.p.locator('.a-node[data-slot=core]').first().click(); await sleep(400); const say = await g.text('.a-detail'); if (!/比疾跑快/.test(say) || !/滑翔/.test(say)) throw new Error('坐骑位没写快多少、能不能滑翔：' + say.slice(0, 80)); await g.shot('mount-slot'); await g.close(); await sleep(600); for (let i = 0; i < 3; i++) await g.ev(() => { document.querySelector('.nova .page-x')?.click(); }); await g.until(() => !window.__app.ctl.spotting, null, 20000, '特写收回'); await g.grab();
    await g.key('KeyH'); await g.until(() => window.__app.ctl.hud.ride.value.on, null, 6000, '按 H 骑上'); await g.down('KeyW'); await sleep(1800); const v = await g.ev(() => window.__app.ctl.body.speed); await g.shot('ride'); await g.up('KeyW'); await g.key('KeyH'); await g.until(() => !window.__app.ctl.hud.ride.value.on, null, 6000, '再按 H 下来');
    await g.cheat('heal'); await g.until(() => window.__app.store.vit.value.ult >= 100, null, 4000, '真气满'); await sleep(300); if (!await g.p.locator('.hud .core.full').count()) throw new Error('真气满了键上没有提示'); await g.shot('qi-full'); await g.key('KeyV'); await g.until(() => window.__app.store.vit.value.ultLeft > 0, null, 5000, '按 V 变身'); await sleep(900); if (!await g.p.locator('.hud .core.art strong.num').count()) throw new Error('变身中键上没有倒数'); await g.until(() => window.__app.store.vit.value.ultOn?.seg === 0 && document.querySelectorAll('.core.art > svg > path').length === 9, null, 3000, '绝技九格'); await g.shot('morph'); const left = await g.ev(() => window.__app.store.vit.value.ultLeft); await g.until(() => !window.__app.store.vit.value.ultLeft, null, 25000, '变身自己结束'); return `骑行 ${v.toFixed(1)} 米/秒，变身余 ${left.toFixed(1)} 秒时截图`;
  },
  async 鹿王(g) {   // 作弊：十四级、一队初成灵兽、传到巢穴外；打法全是真实键鼠
    await g.cheat('lv 14', 'time 10', ...Object.values(BOSS_TEAM).map(sp => `beast ${sp} 14`)); await sleep(1200); await g.close(); await g.grab(); await team(g, BOSS_TEAM); await sleep(800); for (let i = 0; i < 9 && (await g.me()).quests[0]?.[0] !== 'm17' && !(await g.me()).done.includes('m16'); i++) { await g.cheat('quest skip'); } await sleep(500);
    const [p] = await g.pois('boss'); await g.cheat('heal', `tp ${p.x + 32} ${p.z}`); await sleep(1500); const [b] = await g.near({ sp: 'verdantstag', r: 90 }); if (!b) throw new Error('界主不在'); await g.go(p.x, p.z, { r: 14, ms: 25000 }); await g.shot('boss0'); const t0 = Date.now(); let ph = 1, low = 1, heals = 0;
    const r = await g.fight(b.id, { ms: 240000, reach: 4.5, pitch: 0.14, done: async (e, s) => { low = Math.min(low, s.hp / s.maxHp); if (s.hp < s.maxHp * 0.25) { heals++; await g.cheat('heal'); } const v = await g.ev(id => window.__app.store.ents.get(id)?.v.phase ?? 1, b.id); if (v > ph) { ph = v; await g.shot('boss-phase' + ph, { frames: 6 }); } return e.mood === 'sleep'; } });
    if (!(await g.sawToast('臣服', 4000))) throw new Error(`没打到臣服（${r}）`); await g.shot('boss-yield'); await g.done('m17', 8000); return `${((Date.now() - t0) / 1000).toFixed(0)} 秒，作弊回血 ${heals} 次，最低血量 ${(low * 100).toFixed(0)}%`;
  },
  async 熔砂之门(g) {
    await sleep(2500); await g.shot('unlock'); if (!(await g.ev(() => window.__app.store.progress.value.worlds.includes('ember')))) throw new Error('熔砂界没有解锁'); await g.close(); await g.grab(); await gateTo(g, 'ember'); await sleep(1500); await g.shot('ember'); return (await g.toasts()).filter(t => t.includes('熔砂')).slice(-2).join('；');
  },
};
Solo.CH = CH;

/** 依次跑各章；每过一章在截图目录存一份档，E2E_FROM=<章名> 可从那之后接着跑 */
export async function main(want) {
  const { g, close } = await start({ name: 'solo', cls: Solo }); let bad = 1;
  try {
    const from = process.env.E2E_FROM; let list = Object.keys(CH); if (from) { await g.restore(readFileSync(join(OUT, `solo-${from}.json`), 'utf8')); await g.resume(); list = list.slice(list.indexOf(from) + 1); } if (want.length) list = list.filter(k => want.some(w => k.includes(w)));
    for (const k of list) { if (await g.step(k, () => CH[k](g))) writeFileSync(join(OUT, `solo-${k}.json`), await g.dump()); else { await g.close().catch(() => {}); if (['开局', '斧凿', '第一契', '幻化成兵'].includes(k)) break; } } bad = g.report();
  } catch (e) { console.log('中断：', e); g.report(); } finally { await close(); } process.exitCode = bad ? 1 : 0;
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main(process.argv.slice(2));
