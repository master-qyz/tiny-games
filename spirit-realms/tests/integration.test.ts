/** 联调：真实内容、正式命令、JSON 往返。任何 console.error 或「服务未实现」警告都算失败 */
import { readFileSync, readdirSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.hoisted(() => { let s = 20261223; Math.random = () => (s = s * 16807 % 2147483647) / 2147483647; });   // 灵兽资质随机源在模块加载时取种，先行固定
import type { ActiveSlot, GameSave, LoadoutSlot } from '../src/shared/types';
import type { FxEvent } from '../src/shared/protocol';
import { REALMS, SPECIES, WORLDS, mustSpecies } from '../src/shared/data';
import { Game } from '../src/sim/game';
import { svc } from '../src/sim/services';
import { viewOf } from '../src/sim/views';
import { availableCombos } from '../src/shared/morph/compile';
import { Bot, prey } from './bot';
import { FakeConn, boot } from './helpers';

const bad: string[] = [];
beforeEach(() => { bad.length = 0; const text = (a: unknown[]) => a.map(x => x instanceof Error ? x.stack : String(x)).join(' '); vi.spyOn(console, 'error').mockImplementation((...a) => { bad.push(text(a)); }); vi.spyOn(console, 'warn').mockImplementation((...a) => { bad.push(text(a)); }); });
afterEach(() => { vi.restoreAllMocks(); expect(bad).toEqual([]); });
const LOOK = { hue: 0, hair: 0, skin: 0, robe: 0 }, KEYS: ActiveSlot[] = ['weapon', 'wing', 'relic', 'armor'];
const SLOTS: LoadoutSlot[] = ['weapon', 'wing', 'relic', 'armor', 'r1', 'r2', 'r3', 'r4', 'core', 'f1', 'f2'];
/** 用调试命令配齐一副同级灵阵 */
function arm(bot: Bot, lv: number, l: string[]) {
  bot.cheat('tech all'); bot.cheat('lv ' + lv); for (const sp of new Set(l)) bot.cheat(`beast ${sp} ${lv}`); bot.tick(3);
  const pool = [...bot.self.beasts].reverse(); l.forEach((sp, i) => { const k = pool.findIndex(b => b.sp === sp && b.lv === lv); expect(bot.equip(SLOTS[i], pool.splice(k, 1)[0].uid), SLOTS[i]).toBe(true); }); bot.cheat('heal'); bot.tick(2);
}
const TEAM = ['leafox', 'galehawk', 'mossbun', 'pebblehog', 'cindercub', 'dewmoth', 'voltel', 'yetimp', 'bonewolf', 'cloudsheep', 'taotiecub'];   // 首位即本命：兵 翼 器 甲

describe('机器人玩家：主线前段', () => {
  it('从新档走到第二世界（采集 制作 捕捉 幻化 战斗 炊事 种田 灵枢柱 冶炼 翼纹器甲 反应 共鸣 界主 星门）', () => {
    const b = boot(1, 7), bot = new Bot(b); bot.wait(1);
    const done = (id: string) => { bot.wait(1.2); expect(bot.quest(id), `${id} ${JSON.stringify(bot.self.quests.active)}`).toBe('done'); };
    const front = () => ({ x: bot.p.x + Math.sin(bot.p.rot) * 5, y: bot.p.y, z: bot.p.z + Math.cos(bot.p.rot) * 5 });
    const slay = (ok: () => boolean, drop?: string) => { for (let k = 0; k < 40 && !ok(); k++) { bot.rest(); const e = prey(bot, drop); if (!e) { bot.roam(k); continue; } bot.walk(e.x, e.z, 4); bot.fight(e.id, { keys: ['weapon', 'wing'] }); bot.loot(8); bot.wait(0.5); } };
    const spare = () => bot.self.beasts.filter(x => x.at === 'box' && !Object.values(bot.self.presets[bot.self.profile.preset]).includes(x.uid));
    const more = (n: number) => { while (spare().length < n) bot.hunt(s => !bot.beast(s)); };
    const train = (lv: number) => slay(() => bot.p.lv >= lv);
    // 采集与制作
    bot.gather('wood', 10); bot.gather('stone', 6); bot.gather('fiber', 8); done('m01');
    bot.gather('wood', 30); bot.gather('stone', 20); bot.gather('fiber', 20); bot.craft('axe1', 1); bot.craft('pick1', 1); bot.build('workbench', bot.p.x, bot.p.z); done('m02');
    const home = bot.home = { x: bot.p.x, z: bot.p.z };
    // 结契、幻化、战斗
    bot.hunt(); done('m03'); const first = bot.self.beasts[0]; expect(bot.equip('weapon', first.uid)).toBe(true); expect(bot.ents.get(bot.you)!.gear?.weapon).toBeTruthy(); for (let i = 0; i < 3; i++) expect(bot.cast('weapon', front())).toBe(true); done('m04');
    bot.gather('wood', 40, undefined, 'weapon'); slay(() => bot.quest('m05') === 'done' || (bot.self.quests.active.find(q => q.id === 'm05')?.prog[1] ?? 0) >= 3); for (let k = 0; k < 20 && bot.quest('m05') === 'active'; k++) bot.gather('wood', bot.count('wood') + 4, 'axe1'); done('m05');
    // 炊事与床
    bot.gather('stone', 20, 'pick1'); bot.gather('fiber', 30); slay(() => bot.count('meat') >= 3, 'meat'); bot.walk(home.x, home.z, 5); bot.build('campfire', home.x + 4, home.z); bot.craft('roastmeat', 2, 'campfire'); bot.build('bed_straw', home.x, home.z + 4); done('m06');
    const buddy = bot.hunt(s => s !== first.sp); expect(bot.equip('f1', bot.self.beasts.find(x => x.uid !== first.uid)!.uid)).toBe(true); bot.wait(1); expect([...bot.ents.values()].some(v => v.k === 'beast' && v.owner === bot.you), buddy).toBe(true); done('m07');
    // 种田：开垦、播种、浇水、收获
    bot.gather('wood', 10, 'axe1'); bot.gather('stone', 6, 'pick1'); bot.gather('fiber', 8); bot.craft('hoe1', 1); bot.gather('clay', 5, 'pick1'); bot.craft('can1', 1); bot.walk(home.x, home.z, 3);
    const plots = () => [...bot.ents.values()].filter(v => v.k === 'plot').sort((p, q) => Math.hypot(p.x - home.x, p.z - home.z) - Math.hypot(q.x - home.x, q.z - home.z)).slice(0, 6);
    for (let k = 0; k < 40 && plots().length < 6; k++) { const a = k * 2.4, r = 3 + k * 0.4, x = home.x + Math.sin(a) * r, z = home.z + Math.cos(a) * r; bot.walk(x, z, 1.4); bot.send({ c: 'tool', item: 'hoe1', aim: bot.aim({ x, y: bot.p.y, z }) }); bot.wait(0.7); }
    const field = plots().map(p => p.id); expect(field.length).toBeGreaterThanOrEqual(4); for (const id of field) { const p = bot.ents.get(id)!; bot.walk(p.x, p.z, 1.4); bot.use(bot.count('seed_rice') ? 'seed_rice' : 'seed_radish', p); }
    for (let k = 0; k < 80 && bot.quest('m08') === 'active'; k++) {
      for (const p of field.map(id => bot.ents.get(id)).filter(p => !!p)) { const d = p.data as { g: number; w: number }; if (bot.foe) bot.defend(); if (d.g >= 1) { bot.walk(p.x, p.z, 1.6); bot.interact(p); bot.loot(5); } else if (d.w < 0.35 && p.def) { bot.walk(p.x, p.z, 1.5); bot.send({ c: 'tool', item: 'can1', aim: bot.aim(p) }); bot.wait(0.8); } }
      bot.rest(0.5); bot.wait(8);
    }
    done('m08');
    // 灵枢柱
    bot.gather('stone', 14, 'pick1'); bot.gather('crystal', 3, 'pick1'); bot.gather('wood', 14, 'axe1'); bot.walk(home.x, home.z, 5); const pil = bot.build('pillar', home.x, home.z); more(1); bot.walk(pil.x, pil.z, 3); expect(bot.open(bot.ents.get(pil.id)!)?.data).toBeUndefined();
    const keeper = spare()[0]; bot.send({ c: 'station', bld: pil.id, uid: keeper.uid }); bot.wait(0.5); const v = bot.ents.get(pil.id)!; expect(v.core).toBe(keeper.sp); expect(v.data).toMatchObject({ sp: keeper.sp }); expect(bot.open(v)?.data).toMatchObject({ owner: 'p0', uid: keeper.uid }); done('m09');
    // 冶炼
    bot.gather('wood', 30, 'axe1'); bot.gather('stone', 45, 'pick1'); bot.walk(home.x, home.z, 5); bot.gather('clay', 8, 'pick1');   // 采木石可能走到地图边缘，先回家再找黏土
    bot.send({ c: 'tech', id: 'tech_smelt' }); bot.wait(0.3); expect(bot.self.progress.tech).toContain('tech_smelt'); bot.walk(home.x, home.z, 4); bot.build('furnace', home.x, home.z); bot.gather('copperore', 12, 'pick1'); bot.craft('copperbar', 4, 'furnace'); done('m10');
    // 灵阵逐位解锁
    train(3); more(1); expect(bot.equip('wing', spare()[0].uid)).toBe(true); for (let i = 0; i < 3; i++) expect(bot.cast('wing', front())).toBe(true); done('m11');
    train(5); more(1); expect(bot.equip('r1', spare()[0].uid)).toBe(true); done('m12');
    slay(() => bot.quest('m13') === 'done'); done('m13'); expect(bot.self.codex.reactions.length).toBeGreaterThan(0);
    train(7); more(1); expect(bot.equip('relic', spare()[0].uid)).toBe(true); for (let i = 0; i < 5; i++) expect(bot.cast('relic', front())).toBe(true); done('m14'); done('m15'); expect(bot.self.loadout.compiled.resonances.length).toBeGreaterThan(0);
    train(10); more(2); expect(bot.equip('armor', spare()[0].uid)).toBe(true); expect(bot.equip('f2', spare()[0].uid)).toBe(true); done('m16');
    expect(bot.deaths, '前十级阵亡次数').toBeLessThan(12); expect(bot.hops, '走不通而传送的次数').toBeLessThan(10); expect(b.game.save.played, '抵达 10 级的用时').toBeLessThan(3600);
    const party = bot.self.beasts.filter(x => Object.values(bot.self.presets[0]).includes(x.uid)); expect(Math.min(...party.map(x => x.lv)), '灵阵随主人成长').toBeGreaterThan(1);
    // 界主：无敌以排除机器人不会走位的因素，其余照常
    const lair = bot.w.terrain.pois.find(p => p.kind === 'boss')!; bot.cheat('god'); bot.rest(1); bot.hop(lair.x, lair.z, 18); bot.wait(2); const boss = bot.find(x => x.k === 'beast' && x.sp === 'verdantstag')!; expect(boss.boss).toBe(true); const t0 = b.game.save.played;
    for (let k = 0; k < 4 && bot.quest('m17') !== 'done'; k++) bot.fight(boss.id, { keys: KEYS, sec: 300 }); expect(b.game.save.played - t0).toBeLessThan(420); done('m17'); expect(bot.self.progress.worlds).toContain('ember');
    const gate = bot.w.terrain.pois.find(p => p.kind === 'gate')!; bot.wait(4); bot.walk(gate.x, gate.z, 4); const g = bot.find(x => x.def === 'stargate', 9)!; const data = bot.open(g)!.data as { worlds: { id: string; unlocked: boolean }[] }; expect(data.worlds.find(w => w.id === 'ember')!.unlocked).toBe(true);
    bot.send({ c: 'travel', world: 'ember' }); expect(bot.until(() => bot.world === 'ember', 10)).toBe(true); const saya = bot.find(x => x.k === 'npc' && x.def === 'npc_saya')!; bot.walk(saya.x, saya.z, 2.5); bot.interact(saya); expect(bot.dialogs[bot.dialogs.length - 1]).toMatchObject({ npc: 'npc_saya' }); done('m18');
  }, 90000);
});

describe('八界与界主', () => {
  it('每个世界进入、停留 60 秒：漫游、施法、采集皆无异常', () => {
    const b = boot(1, 11), bot = new Bot(b); bot.wait(1); arm(bot, 40, TEAM); bot.cheat('god'); bot.cheat('worlds all');
    for (const d of WORLDS) {
      bot.cheat('world ' + d.id); expect(bot.until(() => bot.world === d.id, 5), d.id).toBe(true); const t = bot.w.time; bot.wait(1); expect(bot.w.def.id).toBe(d.id); expect([...bot.ents.values()].some(v => v.k === 'node')).toBe(true);
      for (let k = 0; bot.w.time - t < 60; k++) { const a = k * 1.9, e = bot.find(v => v.k === 'beast' && v.data?.mode === 'wild' && v.hp! > 0, 30); if (e) bot.fight(e.id, { keys: KEYS, sec: 5 }); else bot.walk(bot.p.x + Math.sin(a) * 14, bot.p.z + Math.cos(a) * 14, 2, 4, false); bot.send({ c: 'cast', key: 'ult', aim: bot.aim(e ?? bot.p) }); bot.send({ c: 'attack', aim: bot.aim(bot.p) }); bot.wait(1); if (k % 5 === 4) bot.cheat('heal'); }
      expect(bot.p.hp).toBeGreaterThan(0); expect(Number.isFinite(bot.p.x + bot.p.y + bot.p.z)).toBe(true);
    }
  }, 60000);
  it.each(WORLDS.map(w => [w.id, w.boss!.sp, w.boss!.lv] as const))('%s 界主 %s：同级灵阵可击败，臣服后可结契，界核与图鉴入账', (id, sp, lv) => {
    const b = boot(1, 5), bot = new Bot(b); bot.wait(1); arm(bot, lv, TEAM.slice(0, lv < 20 ? 6 : lv < 30 ? 9 : 11)); bot.cheat('god'); bot.cheat('worlds all'); bot.cheat('world ' + id); bot.until(() => bot.world === id, 5); const lair = bot.w.terrain.pois.find(p => p.kind === 'boss')!; bot.hop(lair.x, lair.z, 14); bot.wait(2);
    const e = bot.find(v => v.k === 'beast' && v.sp === sp && !!v.boss)!; expect(e, '界主在巢').toBeTruthy(); expect(e.lv).toBe(lv); const t0 = b.game.save.played, down = () => !!b.game.save.bossKills[sp];
    for (let k = 0; k < 6 && !down(); k++) bot.fight(e.id, { keys: KEYS, sec: 120 }); expect(down()).toBe(true); const sec = b.game.save.played - t0; expect(sec).toBeGreaterThan(20); expect(sec).toBeLessThan(300); process.stdout.write(`  ${id} ${mustSpecies(sp).name} Lv${lv}：${Math.round(sec)} 秒\n`);
    expect(bot.count(WORLDS.find(w => w.id === id)!.core!)).toBeGreaterThan(0); expect(bot.self.progress.bossKills[sp]).toBe(1); bot.cheat('give talisman4 30'); bot.tick(2);
    for (let k = 0; k < 14 && bot.ents.has(e.id) && !bot.self.beasts.some(x => x.sp === sp); k++) { const v = bot.ents.get(e.id)!; if (bot.dist(v) > 9) bot.walk(v.x, v.z, 6, 6); bot.use('talisman4', v); bot.wait(3.5); }
    expect(bot.self.beasts.some(x => x.sp === sp), '臣服窗口内结契').toBe(true); expect(bot.self.codex.species[sp]).toBeTruthy();
  }, 60000);
});

describe('秘境', () => {
  it.each(REALMS.map(r => r.id))('%s：一次撤离、一次阵亡', id => {
    const b = boot(1, 9), bot = new Bot(b); bot.wait(1); arm(bot, 30, TEAM); bot.cheat('god'); const home = { x: bot.p.x, z: bot.p.z };
    // 撤离：搜一只箱子，物品进灵囊，站到常开撤离点引导
    bot.cheat(`realm ${id} 2`); expect(bot.until(() => bot.world.startsWith('realm:'), 5)).toBe(true); bot.wait(2); expect(bot.self.realm).toMatchObject({ realm: id, tier: 2, phase: 'calm' }); expect(bot.self.realm!.extracts.length).toBe(3);
    svc.give(bot.p, 'relic_jade', 2); bot.tick(2); expect(bot.count('relic_jade')).toBe(2); expect(bot.self.bag.some(s => s?.id === 'relic_jade'), '不进主世界背包').toBe(false);
    const c = [...bot.ents.values()].filter(v => v.k === 'chest' && !v.data?.open)[0]; expect(c).toBeTruthy(); bot.hop(c.x, c.z, 1.6); const n0 = bot.bag().filter(Boolean).length; bot.opens = []; bot.interact(c, 'search'); bot.until(() => { bot.defend(); return bot.opens.some(o => o.ui === 'search' && (o.data as { state: string }).state === 'done'); }, 30);
    if (bot.ents.has(c.id)) { bot.interact(c, 'takeAll'); bot.wait(0.5); } expect(bot.bag().filter(Boolean).length).toBeGreaterThanOrEqual(n0);
    const x = bot.self.realm!.extracts.find(q => q.state === 'open')!; bot.hop(x.x, x.z, 1.2); bot.until(() => bot.ents.has(x.id), 2); const ex = bot.ents.get(x.id)!; for (let k = 0; k < 8 && !bot.ends.length; k++) { bot.interact(ex, 'extract'); bot.until(() => bot.ends.length > 0 || !bot.self.realm?.extracting, 30); }
    expect(bot.ends[0]).toMatchObject({ r: { ok: true, realm: id, tier: 2 } }); bot.wait(1); expect(bot.world).toBe('verdant'); expect(bot.dist(home)).toBeLessThan(12); expect(bot.count('relic_jade')).toBe(2); expect(bot.self.realm).toBeNull();
    // 阵亡：未保险的物品留在里面，上阵灵兽受灵伤
    bot.cheat('god'); bot.cheat('clear'); bot.cheat('safe 1'); bot.cheat(`realm ${id} 1`); bot.until(() => bot.world.startsWith('realm:'), 5); bot.wait(1); svc.give(bot.p, 'relic_jade', 1); svc.give(bot.p, 'wood', 7); svc.give(bot.p, 'stone', 9); svc.give(bot.p, 'fiber', 3); bot.tick(2); bot.send({ c: 'safe', slot: bot.slot('relic_jade') }); bot.tick(2);
    bot.cheat('kill me'); bot.until(() => bot.ends.length > 1, 10); expect(bot.ends[1].r.ok).toBe(false); expect(bot.ends[1].r.lost.map(s => s.id)).toContain('fiber'); bot.wait(1); expect(bot.world).toBe('verdant'); expect(bot.count('relic_jade')).toBe(1); expect(bot.count('fiber')).toBe(0); expect(bot.p.hp).toBeGreaterThan(0); expect(bot.self.beasts.filter(q => q.wound! > 0).length).toBeGreaterThan(5);
  }, 60000);
});

describe('联机', () => {
  it('10 名玩家同局 60 秒：各自战斗、采集、施法，tick 平均 < 10ms（按本线程 CPU 时间计，不受同机负载干扰）', () => {
    const b = boot(10, 21), bots = b.ps.map((_, i) => new Bot(b, i)); b.run(1); bots.forEach(q => q.drain());
    const all = SPECIES.filter(s => !s.boss); bots.forEach((q, i) => { arm(q, 25, SLOTS.map((_, k) => all[(i * 7 + k * 5) % all.length].id)); q.cheat('god'); q.cheat(`tp ${Math.sin(i) * (i < 5 ? 14 : 60)} ${Math.cos(i) * (i < 5 ? 14 : 60) + 30}`); }); b.run(2); bots.forEach(q => q.drain());
    let cpu = 0; const cost: number[] = [], fx = new Set<FxEvent['f']>(); for (let k = 0; k < 1200; k++) {
      if (k % 4 === 0) for (const q of bots) { const e = q.find(v => v.k === 'beast' && v.data?.mode === 'wild' && v.hp! > 0, 40) ?? q.find(v => v.k === 'node' && v.hpp! > 0, 40), at = e ?? q.p; if (e && q.dist(e) > 2.2 && k % 40 === 0) q.cheat(`tp ${e.x + 1.4} ${e.z}`); q.send({ c: 'cast', key: KEYS[(k / 4 + q.i) % 4], aim: q.aim(at) }); q.send({ c: 'attack', aim: q.aim(at) }); if (k % 200 === 0) q.cheat('heal'); }
      const t = performance.now(), c = process.threadCpuUsage(); b.game.tick(); const u = process.threadCpuUsage(c); cost.push(performance.now() - t); cpu += u.user + u.system; for (const q of bots) q.drain();
    }
    for (const q of bots) for (const e of q.fx) fx.add(e.f); const avg = cost.reduce((x, y) => x + y, 0) / cost.length, own = cpu / 1000 / cost.length; process.stdout.write(`  10 人 60 秒：本线程 CPU 平均 ${own.toFixed(2)}ms；墙钟平均 ${avg.toFixed(2)}ms　p95 ${cost.sort((x, y) => x - y)[1140].toFixed(2)}ms　最大 ${cost[1199].toFixed(1)}ms\n`);
    expect(own).toBeLessThan(10); for (const f of ['op', 'cast', 'dmg', 'reaction', 'die'] as const) expect(fx.has(f), f).toBe(true); expect(bots.every(q => q.p.hp > 0)).toBe(true);
  }, 60000);
  it('存档 → 读档 → 继续：玩家、家园、世界逐项一致，且能继续运转', () => {
    const b = boot(2, 31), bot = new Bot(b), mate = new Bot(b, 1); bot.wait(1); arm(bot, 20, TEAM); bot.cheat('god'); for (const s of ['kit', 'give stone 400', 'give wood 400', 'give clay 99', 'give copperbar 60', 'give ironbar 60', 'give plank 60', 'give crystal 90', 'give runestone 40', 'give seed_rice 9', 'give hoe1 1', 'give copperore 20', 'give coal 20', 'worlds all']) bot.cheat(s); bot.tick(3);
    const at = { x: bot.p.x, z: bot.p.z }, chest = bot.build('chest_wood', at.x, at.z), pil = bot.build('pillar', at.x, at.z), fur = bot.build('furnace', at.x, at.z), rune = bot.build('sign', at.x, at.z); bot.interact(rune, 'text', '到此一游'); bot.send({ c: 'chest', id: chest.id, op: 'put', slot: bot.slot('stone') }); bot.tick(3); bot.cheat('beast pebblehog 12'); bot.tick(3); bot.send({ c: 'station', bld: pil.id, uid: bot.self.beasts[bot.self.beasts.length - 1].uid }); bot.walk(fur.x, fur.z, 3); bot.send({ c: 'craft', recipe: 'copperbar', n: 5, station: fur.id });
    for (let k = 0; k < 12 && !bot.find(v => v.k === 'plot'); k++) { const x = at.x + Math.sin(k) * (7 + k), z = at.z + Math.cos(k) * (7 + k); bot.walk(x, z, 1); bot.send({ c: 'tool', item: 'hoe1', aim: bot.aim({ x: x + 1.5, y: bot.p.y, z }) }); bot.wait(1); } const plot = bot.find(v => v.k === 'plot')!; bot.walk(plot.x, plot.z, 1.4); bot.use('seed_rice', plot); expect(bot.ents.get(plot.id)!.def).toBe('rice'); mate.cheat('beast leafox 5'); mate.cheat('lv 6'); bot.cheat('world ember'); bot.until(() => bot.world === 'ember', 5); bot.wait(4); mate.drain();
    const snap = (g: Game) => { g.saveNow(); return JSON.parse(JSON.stringify(g.save)) as GameSave; }, s1 = snap(b.game), g2 = new Game(JSON.parse(JSON.stringify(s1)), { solo: false, cheats: true }), cs = [0, 1].map(i => { const c = new FakeConn('n' + i); g2.handle(c, { c: 'join', name: '灵师' + i, pid: 'p' + i, look: { hue: i / 10, hair: 0, skin: 0, robe: 0 } }); return c; });
    const s2 = snap(g2); for (const pid of ['p0', 'p1']) expect(s2.players[pid], pid).toEqual(s1.players[pid]); for (const k of ['tech', 'worlds', 'offered', 'bossKills', 'day', 'seed', 'rules'] as const) expect(s2[k], k).toEqual(s1[k]);
    const keys = Object.keys(s1.worldState).filter(k => !k.endsWith(':_left')); expect(Object.keys(s2.worldState).filter(k => !k.endsWith(':_left')).sort()).toEqual(keys.sort()); for (const k of keys) expect(s2.worldState[k], k).toEqual(s1.worldState[k]);
    const verdant = g2.worlds.get('verdant')!, bl = [...verdant.ents.values()].filter(e => e.kind === 'bld' && !e.data.world); expect(bl.length).toBe(4); expect([...verdant.ents.values()].some(e => e.kind === 'plot' && e.crop === 'rice')).toBe(true);
    for (let i = 0; i < 1200; i++) g2.tick(); expect(cs[0].of('ents').length).toBeGreaterThan(0); expect(g2.players.size).toBe(2); expect(g2.worldOf(g2.players.get('p0')!).key).toBe('ember'); const f2 = [...verdant.ents.values()].find(e => e.kind === 'bld' && e.def.id === 'furnace')!; expect((f2 as unknown as { data: { out: unknown[] } }).data.out.length, '炉子继续烧').toBeGreaterThan(0);
  }, 60000);
  it('视图同步：混战、换界、拆建之后，每名玩家的实体表与服务器逐项一致', () => {
    const b = boot(3, 81), bots = b.ps.map((_, i) => new Bot(b, i)); b.run(1); bots.forEach(q => q.drain()); bots.forEach(q => { arm(q, 20, TEAM.slice(0, 11)); q.cheat('god'); }); bots[0].cheat('worlds all'); const [p, q, r] = bots, all = () => { b.game.tick(); bots.forEach(k => k.drain()); };
    for (let k = 0; k < 600; k++) { if (k % 5 === 0) for (const u of bots) { const e = u.find(v => (v.k === 'beast' && v.data?.mode === 'wild' && v.hp! > 0) || (v.k === 'node' && v.hpp! > 0), 40) ?? u.p; if (k % 60 === 0 && e !== u.p) u.cheat(`tp ${e.x + 1.5} ${e.z}`); u.send({ c: 'cast', key: KEYS[(k / 5) % 4], aim: u.aim(e) }); u.send({ c: 'attack', aim: u.aim(e) }); } all(); }
    q.cheat(`tp ${p.p.x + 3} ${p.p.z}`); r.cheat(`tp ${p.p.x - 3} ${p.p.z}`); for (let k = 0; k < 10; k++) all(); expect(q.ents.has(p.you)).toBe(true); p.cheat('world ember'); all(); all(); expect(p.world).toBe('ember'); expect(q.ents.has(p.you), '换界者立即消失').toBe(false); p.cheat('world verdant'); for (let k = 0; k < 10; k++) all(); p.cheat(`tp ${q.p.x + 3} ${q.p.z}`); for (let k = 0; k < 10; k++) all(); expect(q.ents.has(p.you)).toBe(true);
    for (let k = 0; k < 5; k++) { const d = svc.spawnDrop(p.w, p.p.x + 9, p.p.y + 1, p.p.z + 9 + k * 3, { id: 'wood', n: 1 })!; all(); for (const u of bots) expect(u.ents.has(d.id), '新实体当 tick 可见').toBe(true); }
    for (const u of bots) {
      const w = u.w, near = (e: { x: number; z: number }, d: number) => Math.hypot(e.x - u.p.x, e.z - u.p.z) < d; for (const id of u.ents.keys()) expect(w.ents.has(id), `残留实体 ${JSON.stringify(u.ents.get(id))}`).toBe(true); let n = 0;
      for (const e of w.ents.values()) { const unit = w.units.has(e.id); if (!near(e, unit ? 90 : 165) || (e.kind === 'drop' && e.magnet !== undefined)) continue; const v = u.ents.get(e.id), t = JSON.parse(JSON.stringify(viewOf(e))); expect(v, `缺少 ${e.kind} ${e.id}`).toBeTruthy(); n++; if (unit) { expect(v!.k).toBe(t.k); if (e.id !== u.you) { expect(Math.hypot(v!.x - t.x, v!.z - t.z)).toBeLessThan(0.05); expect(v!.gear).toEqual(t.gear); } } else if (t.k === 'plot') { const x = v!.data as Record<string, number>, y = t.data; expect(v!.def).toBe(t.def); for (const [k, step] of [['g', 0.05], ['w', 0.2], ['q', 0.5]] as const) expect(Math.abs(x[k] - y[k]), `地块 ${k}`).toBeLessThanOrEqual(step + 0.011); }   // 地块按外观分档同步，档内差异属正常
        else expect(v).toEqual(t); }
      expect(n).toBeGreaterThan(100);
    }
  }, 60000);
  it('弱网停过快照的玩家，恢复后的第一拍就与服务器一致', () => {
    const b = boot(2, 81), bots = b.ps.map((_, i) => new Bot(b, i)), [p, q] = bots, all = () => { b.game.tick(); bots.forEach(k => k.drain()); }; for (let k = 0; k < 10; k++) all(); let slow = false; b.conns[1].busy = () => slow;
    for (let round = 0; round < 7; round++) {   // 各轮错开，覆盖五拍一次全量核对的每个相位
      const old = svc.spawnDrop(p.w, p.p.x + 9, p.p.y + 1, p.p.z + 9, { id: 'wood', n: 1 })!; all(); expect(q.ents.has(old.id)).toBe(true); const node = [...p.w.ents.values()].find(e => e.kind === 'node' && Math.hypot(e.x - q.p.x, e.z - q.p.z) < 60)!, n0 = q.ents.size;
      slow = true; const at = b.conns[1].of('snap').length; all(); p.w.remove(old); const fresh = svc.spawnDrop(p.w, p.p.x - 9, p.p.y + 1, p.p.z + 9, { id: 'stone', n: 1 })!; p.w.touch(node); for (let k = 0; k < 2 + round; k++) all(); expect(b.conns[1].of('snap').length).toBe(at); expect(q.ents.has(old.id)).toBe(true); expect(p.ents.has(old.id)).toBe(false); expect(p.ents.has(fresh.id)).toBe(true); expect(n0).toBeGreaterThan(50);
      slow = false; all(); expect(q.ents.has(old.id), '消失的实体').toBe(false); expect(q.ents.has(fresh.id), '新来的实体').toBe(true); for (const id of q.ents.keys()) expect(p.w.ents.has(id)).toBe(true); expect(q.ents.get(node.id)).toEqual(JSON.parse(JSON.stringify(viewOf(node)))); p.w.remove(fresh); all();
    }
  }, 60000);
  it('断线重连：主世界原地续上，秘境 60 秒内回到原处，超时判负；重复登录顶号', () => {
    const b = boot(2, 41), bot = new Bot(b); bot.wait(1); arm(bot, 20, TEAM); bot.cheat('god'); bot.walk(bot.p.x + 12, bot.p.z + 8, 2); const at = { x: bot.p.x, z: bot.p.z }, uid = bot.self.beasts[0].uid;
    const rejoin = (id: string) => { b.conns[0] = new FakeConn(id); b.game.handle(b.conns[0], { c: 'join', name: '灵师0', pid: 'p0', look: LOOK }); const n = new Bot(b); n.tick(3); return n; };
    b.game.drop(bot.conn); expect(b.game.online).toBe(1); b.run(5); let r = rejoin('r1'); expect(r.dist(at)).toBeLessThan(1.5); expect(r.self.beasts[0].uid).toBe(uid); expect([...r.ents.values()].filter(v => v.k === 'beast' && v.owner === r.you).length).toBe(2); expect(r.vit.maxHp).toBeGreaterThan(100);
    r.cheat('god'); r.cheat('realm tomb 1'); r.until(() => r.world.startsWith('realm:'), 5); r.wait(1); svc.give(r.p, 'relic_jade', 1); r.tick(2); const w = r.world, pos = { x: r.p.x, z: r.p.z }; b.game.drop(r.conn); b.run(20); r = rejoin('r2'); expect(r.world).toBe(w); expect(r.dist(pos)).toBeLessThan(2); expect(r.count('relic_jade')).toBe(1);
    b.game.drop(r.conn); b.run(63); r = rejoin('r3'); expect(r.world).toBe('verdant'); expect(r.ends[0].r.ok).toBe(false);
    const old = b.conns[0]; r = rejoin('r4'); expect(old.closed).toBeTruthy(); expect(b.game.online).toBe(2); r.wait(2); expect(r.p.hp).toBeGreaterThan(0);
  }, 60000);
});

describe('跨模块约定', () => {
  it('时光回溯：走动可回到 4 秒前，传送之后不会被拽回远方', () => {
    const b = boot(1, 91), bot = new Bot(b); bot.wait(1); bot.cheat('tech all'); bot.cheat('lv 30'); bot.cheat('god'); bot.cheat('beast clockowl 30'); bot.tick(2); expect(bot.equip('wing', bot.beast('clockowl')!.uid)).toBe(true); bot.wait(5);
    const a = { x: bot.p.x, z: bot.p.z }; bot.cheat(`tp ${a.x + 60} ${a.z}`); bot.wait(1); const at = { x: bot.p.x, z: bot.p.z }; expect(bot.dist(a)).toBeGreaterThan(45); expect(bot.cast('wing', bot.p)).toBe(true); bot.wait(1); expect(bot.dist(at)).toBeLessThan(6);
    bot.cheat('heal'); bot.wait(26); const s = { x: bot.p.x, z: bot.p.z }; bot.cheat(`tp ${s.x + 12} ${s.z}`); bot.wait(1); expect(bot.dist(s)).toBeGreaterThan(8); expect(bot.cast('wing', bot.p)).toBe(true); bot.wait(1); expect(bot.dist(s)).toBeLessThan(4);
  });
  it('经验同修：非战斗经验也分给上阵灵兽，满级后仍分；未上阵者不得', () => {
    const b = boot(1, 71), bot = new Bot(b); bot.wait(1); bot.cheat('lv 20'); bot.cheat('beast leafox 5'); bot.cheat('beast mossbun 5'); bot.tick(2); bot.equip('weapon', bot.beast('leafox')!.uid); const sum = (sp: string) => { const i = b.p.save.beasts.find(q => q.sp === sp)!; return i.lv * 1e6 + i.xp; };
    let on = sum('leafox'); const off = sum('mossbun'); svc.addXp(b.p, 60); expect(sum('leafox')).toBeGreaterThan(on); expect(sum('mossbun')).toBe(off); bot.cheat('lv 60'); on = sum('leafox'); const xp = b.p.save.xp; svc.addXp(b.p, 60); expect(sum('leafox')).toBeGreaterThan(on); expect(b.p.save.xp).toBe(xp);
  });
  it('科技数值进面板；多组羁绊可选定合体技；非法选择无效', () => {
    const b = boot(1, 51), bot = new Bot(b); bot.wait(1); const mods = () => JSON.stringify(bot.self.loadout.stats.mods), s0 = mods(); bot.cheat('tech all'); bot.tick(3); expect(mods()).not.toBe(s0);
    arm(bot, 60, ['bonewolf', 'galehawk', 'soulcat', 'pebblehog', 'yetimp', 'snowpaw', 'gearmouse', 'leafox', 'dewmoth', 'cloudsheep', 'taotiecub']); const l = availableCombos(bot.self.beasts, bot.self.presets[0]); expect(l.length).toBeGreaterThanOrEqual(3);
    for (const q of l) { bot.send({ c: 'combo', id: q.id }); bot.tick(2); expect(bot.self.loadout.compiled.combo?.name, q.id).toBe(q.skill.name); } bot.send({ c: 'combo', id: 'pangu' }); bot.tick(2); expect(bot.self.loadout.compiled.combo?.name).toBe(l[l.length - 1].skill.name);
    bot.cheat('heal'); expect(bot.cast('combo', bot.p)).toBe(true);
  });
  it('环境与设施：篝火御寒、箱子就近供料、灵枢柱产出入箱、纹柱共享灵纹', () => {
    const b = boot(1, 61), bot = new Bot(b); bot.wait(1); bot.cheat('tech all'); bot.cheat('god'); bot.cheat('lv 30'); for (const s of ['wood 300', 'stone 300', 'crystal 90', 'fiber 60', 'runestone 40', 'copperbar 40', 'thunderjade 20', 'plank 40']) bot.cheat('give ' + s); bot.cheat('time night'); bot.cheat('weather snow 600'); bot.wait(30); const t0 = bot.vit.temp, at = { x: bot.p.x, z: bot.p.z };
    const fire = bot.build('campfire', at.x, at.z); bot.walk(fire.x, fire.z, 1.6); bot.wait(4); expect(bot.vit.temp).toBeGreaterThan(t0 + 5); const chest = bot.build('chest_wood', at.x, at.z), pil = bot.build('pillar', at.x, at.z), rp = bot.build('runepillar', at.x, at.z);
    bot.cheat('beast leafox 20'); bot.cheat('beast pebblehog 20'); bot.tick(3); bot.send({ c: 'station', bld: rp.id, uid: bot.beast('leafox')!.uid }); bot.send({ c: 'station', bld: pil.id, uid: bot.beast('pebblehog')!.uid }); bot.wait(1.5); expect(bot.ents.get(pil.id)!.data).toMatchObject({ runes: ['多重'], work: 'mine' });
    svc.spawnNode(bot.w, 'rock_wind', pil.x + 5, pil.z); bot.wait(1); const n0 = (bot.ents.get(chest.id)!.data as { n: number }).n; bot.wait(40); expect((bot.ents.get(chest.id)!.data as { n: number }).n, '采掘所得入箱').toBeGreaterThan(n0);
    bot.walk(chest.x, chest.z, 1.8); const o = bot.open(chest)!; expect(o.data).toMatchObject({ sync: false }); for (let i = 0; i < bot.self.bag.length; i++) if (bot.self.bag[i]?.id === 'wood') { bot.send({ c: 'chest', id: chest.id, op: 'put', slot: i }); bot.tick(2); } expect(bot.count('wood')).toBe(0); bot.craft('axe1', 1);
  });
});

describe('文档', () => {
  it('PROTOCOL.md 覆盖源码中的全部命令、界面、音效与 magic 名', () => {
    const root = new URL('..', import.meta.url).pathname, doc = readFileSync(root + 'docs/PROTOCOL.md', 'utf8'), src = readdirSync(root + 'src/sim', { recursive: true, encoding: 'utf8' }).filter(f => f.endsWith('.ts')).map(f => readFileSync(`${root}src/sim/${f}`, 'utf8')).join('\n');
    const quoted = (re: RegExp) => [...src.matchAll(re)].flatMap(m => [...m[1].matchAll(/(?<![=!]= )'([a-zA-Z_]+)'/g)].map(q => q[1])), names = new Set([...quoted(/f: 'sfx', s: ([^,}]+)/g), ...quoted(/f: 'magic', s: ([^,}]+)/g), ...quoted(/\bmagic\(w, ('[a-zA-Z]+')/g), ...quoted(/m: 'open', ui: ('[a-z]+')/g), ...quoted(/openUi\(w, p, e, ([^,)]+)/g), ...quoted(/tag: ('[a-z]+')/g)]);
    const cmds = [...readFileSync(root + 'src/shared/protocol.ts', 'utf8').matchAll(/\{ c: '([a-zA-Z0-9]+)'/g)].map(m => m[1]); expect(names.size).toBeGreaterThan(60); expect(cmds.length).toBeGreaterThanOrEqual(40);
    const has = (k: string) => new RegExp(`(?<![a-zA-Z_])${k}(?![a-zA-Z_])`).test(doc); expect([...names, ...cmds].filter(k => !has(k))).toEqual([]);
  });
});
