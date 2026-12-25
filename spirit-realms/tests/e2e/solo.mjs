/**
 * 单人试玩：全新存档，用键盘鼠标从标题一路玩到熔砂界。
 *   node tests/e2e/solo.mjs                 全程（软件渲染约 20 分钟）
 *   node tests/e2e/solo.mjs 采集 斧凿        只跑名字里含这些字的章节（靠前的章节会产出后面要用的东西，跳着跑多半不成立）
 * 环境变量见 lib.mjs；E2E_DRAW=1 全程渲染（慢，但能录下手感）。截图在 E2E_OUT。
 * 除注明「快进」「作弊」的地方，都是真实输入。
 */
import { pathToFileURL } from 'node:url';
import { sleep } from './lib.mjs';
import { Rover, start } from './rover.mjs';

const TOOL = { wood: 'axe', stone: 'pick', clay: 'pick', crystal: 'pick', copperore: 'pick', coal: 'pick', fiber: 'sickle' };
const DROPS = { wood: ['tree_green', 'tree_ancient'], stone: ['rock_wind'], fiber: ['grass_tuft'], clay: ['mound_clay'], crystal: ['crystal_spirit'], herb: ['herb_spirit'], copperore: ['ore_copper'], coal: ['ore_coal'], berry: ['bush_berry'] };

export class Solo extends Rover {
  /** 走到资源点前按住左键采，直到攒够 n 个 */
  async gather(item, n, o = {}) {
    const end = Date.now() + (o.ms ?? 100000), skip = new Set();
    while (Date.now() < end) {
      if (await this.count(item) >= n) return true;
      const l = (await this.near({ k: 'node', def: o.def ?? DROPS[item], r: 160 })).filter(e => (e.hpp ?? 1) > 0 && !skip.has(e.id)), t = l[0]; if (!t) throw new Error(`附近没有可采的 ${item}`);
      if (!await this.go(t.x, t.z, { r: 2.1, ms: 40000 }) && (await this.one(t.id))?.d > 3.2) { skip.add(t.id); continue; }
      if (o.tool !== false) await this.wield(TOOL[item]); await this.face(t.x, t.z, t.y + 0.6); await this.grab(); let moved = 0;
      await this.hold(16000, async () => { const e = await this.one(t.id); if (!e || (e.hpp ?? 1) <= 0) return true; if (e.d > 3.6 && ++moved > 2) return true; return false; });
      await sleep(500); await this.sweep(item);
    }
    throw new Error(`采 ${item} 超时，只有 ${await this.count(item)}/${n}`);
  }
  /** 从快捷栏拿起某类物品（id 前缀）；null 或没有则空手 */
  async wield(pre) { const s = await this.me(), i = pre ? s.hot.findIndex(x => x?.startsWith(pre) && s.bag[x]) : -1; if (i === s.sel) return i >= 0; await this.key(`Digit${(i < 0 ? s.sel : i) + 1}`); await sleep(120); return i >= 0; }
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
  /** 打残一只再投契符：按住 T 瞄准、松手投出，直到结契；打死了就换一只 */
  async bond(o = {}) {
    const n0 = (await this.me()).beasts.length, end = Date.now() + (o.ms ?? 110000), skip = new Set(); let thrown = 0;
    while (Date.now() < end) {
      const [t] = await this.prey({ ...o, skip, n: 1 }); if (!t) throw new Error('附近没有合适的灵兽'); await this.wield(null);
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
    await this.panel('KeyK', 'array'); await this.p.locator(`.p-array [data-slot="${slot}"]`).first().click({ timeout: 4000 }); await sleep(300); const it = this.p.locator(`.a-item[data-uid="${uid}"] button`).first(); await it.hover({ timeout: 4000 }); await sleep(200); await it.click();
    for (let i = 0; i < 25 && (await this.me()).lo[slot] !== uid; i++) await sleep(200); if ((await this.me()).lo[slot] !== uid) throw new Error(`没能装上「${slot}」`); await sleep(300);
  }
  /** 近处一块平整的空地 */
  async flat(r = 3) { const p = await this.ev(r => { const s = window.__app.store, t = s.info.terrain, m = s.me; for (let d = 4; d < 40; d += 3) for (let a = 0; a < 6.28; a += 0.5) { const x = m.x + Math.sin(a) * d, z = m.z + Math.cos(a) * d; let lo = 1e9, hi = -1e9; for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { const h = t.height(x + i, z + j); lo = Math.min(lo, h); hi = Math.max(hi, h); } if (hi - lo > 0.35 || (t.water !== null && lo < t.water + 0.4)) continue; let ok = true; for (const e of s.ents.values()) if (['node', 'bld', 'plot', 'npc'].includes(e.v.k) && Math.hypot(e.x - x, e.z - z) < r + 1.5) ok = false; if (ok && window.__nav.path(s, x, z, 1.5).length) return [x, z]; } return null; }, r); if (!p) throw new Error('附近没有平地'); return p; }
  /** 对着目标放兵技，直到用满 n 次 */
  async cast(id, n, key = 'right') {
    for (let i = 0; i < n; i++) {
      const e = await this.one(id); if (e) { if (e.d > 3.4) await this.go(e.x, e.z, { r: 2.6, ms: 9000 }); await this.face(e.x, e.z, e.y + 0.5); }
      await this.until(k => !(window.__app.store.vit.value?.cd[k]?.[0] > 0.2) && window.__app.store.vit.value.sp > 20, key === 'right' ? 'weapon' : { KeyE: 'wing', KeyR: 'relic', KeyQ: 'armor' }[key], 15000, '幻技冷却');
      if (key === 'right') await this.p.mouse.click(this.mx, this.my, { button: 'right' }); else await this.key(key); await sleep(900);
    }
  }
}

/** 各章。g=玩家，S=章节之间传的东西 */
export const CH = {
  async 开局(g) {
    await g.p.getByText('开始游戏').first().waitFor({ timeout: 40000 }); if (!process.env.E2E_DRAW) await g.draw(false); await g.p.getByText('开始游戏').first().click(); await g.p.getByText('踏入灵境').first().waitFor({ timeout: 20000 });
    const seed = g.p.locator('input[placeholder="留空则随机"]'); if (await seed.count()) await seed.fill('2024'); await g.p.getByText('踏入灵境').first().click(); await g.ready(); await g.hook(); await g.grab();
  },
  async 教学(g) {
    const left = () => g.ev(() => document.querySelectorAll('.basics .b:not(.ok)').length); await g.look(260, 0); await g.look(-120, 40); for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD']) { await g.down(k); await sleep(450); await g.up(k); } await g.key('Space'); await sleep(900); await g.key('ControlLeft'); await sleep(900); await g.key('KeyF'); await sleep(400); return `还剩 ${await left()} 条操作提示`;
  },
  async 问路(g) { const [n] = await g.near({ k: 'npc', r: 60 }); if (!n) throw new Error('出生点没有引路人'); await g.use(n.id); await g.until(() => window.__app.ui.current === 'dialog', null, 5000, '对话'); await g.shot('dialog'); await g.close(); await g.grab(); return n.name; },
  async 徒手采集(g) { const t = Date.now(); await g.gather('wood', 10, { tool: false }); await g.gather('stone', 6, { tool: false }); await g.gather('fiber', 8, { tool: false }); await g.done('m01'); return `${((Date.now() - t) / 1000).toFixed(0)} 秒`; },
  async 斧凿(g) {
    for (const [i, n] of [['wood', 13], ['stone', 9], ['fiber', 6]]) await g.gather(i, n, { tool: false }); await g.craft('石斧'); await g.craft('石镐'); if (!await g.count('axe1') || !await g.count('pick1')) throw new Error('斧镐没有到手');
    const hot = (await g.me()).hot; if (!hot.includes('axe1') || !hot.includes('pick1')) throw new Error('工具没有自动放进快捷栏'); await g.gather('wood', 14); await g.gather('stone', 8); await g.build('工作台'); await g.done('m02'); await g.shot('workbench');
  },
  async 第一契(g) { const r = await g.bond({ lv: 3 }); await g.done('m03'); return r; },
  async 幻化成兵(g) {
    const b = (await g.me()).beasts[0]; await g.equip('weapon', b.uid); await g.shot('array'); await g.key('Escape'); const f = await g.until(() => window.__app.ctl.spotting, null, 5000); if (!f) throw new Error('关上灵阵后没有化形特写');
    await g.until(() => document.querySelector('.debut'), null, 12000, '化形名号'); await g.shot('debut'); await g.until(() => !window.__app.ctl.spotting, null, 15000, '特写收回'); await g.grab();
    const [t] = (await g.near({ k: 'node', def: ['rock_wind', 'tree_green', 'ore_copper'], r: 80 })).filter(e => e.hpp !== 0); await g.cast(t.id, 3); await g.done('m04'); return (await g.text('.ring')).slice(0, 40);
  },
  async 以技代斧(g) {
    await g.gather('wood', (await g.count('wood')) + Math.max(0, 40 - (await g.me()).quests[0][1])); for (let i = 0; i < 6 && !(await g.done('m05', 300)); i++) { const [t] = await g.prey({ lv: 4 }); if (!t) break; await g.fight(t.id, { ms: 30000, keys: ['right', null] }); await sleep(500); await g.sweep('meat'); }
    await g.done('m05'); await g.shot('chop');
  },
  async 炊烟(g) {
    for (let i = 0; i < 6 && await g.count('meat') < 2; i++) { const [t] = await g.prey({ lv: 4, sp: ['leafox', 'mossbun', 'pebblehog'] }); await g.fight(t.id, { ms: 30000, keys: ['right', null] }); await sleep(500); await g.sweep('meat'); }
    await g.gather('wood', 14); await g.gather('stone', 8); await g.gather('fiber', 14); await g.build('篝火'); const fire = (await g.near({ k: 'bld', def: 'campfire' }))[0]; await g.use(fire.id); await g.until(() => window.__app.ui.current === 'station', null, 5000, '烹饪面板'); await g.shot('cook');
    const go = g.p.locator('.p-station, .p-craft').getByRole('button', { name: /^(制作|烹制|开工) ?\d?/ }).first(); await go.click(); await sleep(300); await go.click().catch(() => {}); await g.close(); await g.grab(); await g.build('草床'); await g.done('m06', 40000);
  },
  async 形影相随(g) {
    const r = await g.bond({ lv: 5, at: 0.45, sp: ['leafox', 'galehawk', 'mossbun', 'pebblehog'] }); const u = (await g.me()).beasts.at(-1).uid; await g.equip('f1', u); await g.close(); await g.grab(); await g.done('m07'); await g.until(u => [...window.__app.store.ents.values()].some(e => e.v.k === 'beast' && e.v.owner === window.__app.store.you), null, 6000, '随行灵兽现身'); await g.shot('follow'); return r;
  },
  async 一畦灵田(g) {
    await g.gather('fiber', 6); await g.gather('clay', 5); await g.craft('石锄'); await g.craft('陶水壶'); const hot = (await g.me()).hot; if (!hot.includes('hoe1') || !hot.includes('can1')) throw new Error('锄与壶没有进快捷栏：' + hot);
    // 找一块平地，锄一垄，一格格播种、浇水
    const [x, z] = await g.flat(); await g.go(x, z, { r: 1.2 }); await g.wield('hoe1'); const n0 = (await g.near({ k: 'plot', r: 12 })).length; await g.look(0, 260); for (let i = 0; i < 4 && (await g.near({ k: 'plot', r: 12 })).length < n0 + 8; i++) { await g.hold(1500); await g.look(420, 0); }
    const plots = (await g.near({ k: 'plot', r: 8 })).filter(p => !p.data?.crop && !p.def); if (plots.length < 4) throw new Error(`只开出 ${plots.length} 格地`); await g.wield('seed_radish'); const some = plots.slice(0, 5);
    for (const p of some) { await g.go(p.x, p.z, { r: 1.7, ms: 6000, run: false }); await g.face(p.x, p.z, p.y); await g.hold(420); } await g.shot('sow'); await g.wield('can1'); for (const p of some) { await g.go(p.x, p.z, { r: 1.7, ms: 6000, run: false }); await g.face(p.x, p.z, p.y); await g.hold(900); }
    await g.shot('water'); return `播了 ${some.length} 格`;
  },
};
Solo.CH = CH;
