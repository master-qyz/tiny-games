/**
 * 秘境搜打撤：在裂门前按 F、点界面、付符钥进场 → 搜容器 → 遇敌交手 → 走到撤离点站定引导 → 成功结算；再进一次，倒下，看失败结算。
 *   node tests/e2e/realms.mjs [tomb|mirage|maw …]   缺省三个都跑
 * 调试命令只用来备好等级、灵阵与符钥（符钥是命令给的，但开门扣钥走正常界面）；进场、行走、搜索、打斗、撤离都是真实键鼠。
 */
import { sleep } from './lib.mjs';
import { start } from './rover.mjs';
import { team } from './worlds.mjs';

const NAMES = { tomb: '葬剑古墟', mirage: '幻海蜃楼', maw: '饕餮腹渊' };
const KIT = { weapon: 'leafox', wing: 'galehawk', relic: 'dewmoth', armor: 'pebblehog', r1: 'cindercub', r2: 'mossbun', r3: 'windkoi', r4: 'voltel', core: 'verdantstag', f1: 'yetimp', f2: 'sandviper' };
const hud = g => g.ev(() => { const r = window.__app.store.realm.value; return r && { left: r.left, phase: r.phase, ex: r.extracting, bag: r.bag.filter(Boolean).length, value: r.value, extracts: r.extracts, kills: r.kills, squads: r.squads?.length, mutators: r.mutators }; });

/** 从主世界裂门正常开启：走近、按 F、选秘境与阶位、点「踏入裂门」 */
async function enter(g, id, tier) {
  const [p] = await g.pois('rift'), me = await g.me(); if (Math.hypot(p.x - me.x, p.z - me.z) > 60) { await g.cheat(`tp ${p.x + 9} ${p.z + 9}`); await sleep(1200); } const gate = (await g.near({ k: 'bld', def: 'riftgate', r: 80 }))[0]; if (!gate) throw new Error('附近没有裂门');
  await g.use(gate.id, { r: 3 }); await g.until(() => window.__app.ui.current === 'rift', null, 6000, '裂门界面'); await g.p.locator('.p-rift .rcard').nth(Object.keys(NAMES).indexOf(id)).click(); await g.p.locator('.p-rift .tiers button').nth(tier - 1).click(); await sleep(300);
  const keys = await g.count('realmkey'); await g.shot(`${id}-rift`); await g.p.getByRole('button', { name: '踏入裂门' }).click({ timeout: 6000 }); await g.arrive(`realm:${id}:${tier}:`, 60000); await g.until(() => !!window.__app.store.realm.value, null, 5000, '秘境状态'); return keys;
}
const threat = g => g.near({ alive: true, r: 16 }).then(l => l.filter(e => (e.k === 'beast' && e.data?.mode === 'wild' || e.k === 'raider') && Math.abs(e.dy) < 5));
/** 结算页：点一下画面全部揭示，再点「收好行囊」 */
async function collect(g) { const t = Date.now(); await g.p.getByRole('button', { name: '收好行囊' }).click({ timeout: 25000 }); if (Date.now() - t > 6000) g.say(`「收好行囊」等了 ${((Date.now() - t) / 1000).toFixed(0)} 秒才点到`); }
/** 打一个并按真实战果记账：自己命中过才算交手，倒下才算打倒 */
async function duel(g, e, note, ms) { const r = await g.fight(e.id, { ms, morph: true }), h = await g.score(e.id), name = e.name ?? e.sp ?? '夺宝者'; note.push(`${name} ${h.died ? '打倒' : r === 'dead' ? '败给它' : '没打完'} 我中 ${h.mine}/${h.all}`); if (h.mine) note.met = (note.met ?? 0) + 1; if (h.mine && h.died) note.won = (note.won ?? 0) + 1; if (r === 'dead') throw new Error('倒在秘境里'); }
/** 附近有敌人就先解决；返回交手次数 */
async function clear(g, note, max = 4) { let n = 0; for (; n < max; n++) { const l = await threat(g); if (!l.length) break; await duel(g, l[0], note, 30000); } return n; }
/** 赶路，途中遇袭就停下来打 */
async function travel(g, x, z, r, note) { for (let k = 0; k < 12; k++) { let busy = false; if (await g.go(x, z, { r, ms: 60000, until: async () => busy = (await threat(g)).some(e => e.d < 9) })) return true; if (!busy) return false; await clear(g, note); } return false; }

/** 搜一只容器：按 F、等逐格揭开、按 F 全部拿取。返回拿到的件数 */
async function search(g, c) {
  const before = (await hud(g)).bag, n = await g.ev(() => window.__opens); await g.use(c.id, { r: 1.8, ms: 40000 }); if (!(await g.until(() => window.__app.ui.current === 'search', null, 4000))) { if (!(await g.one(c.id))) return -1; throw new Error('搜索界面没开'); }
  for (let k = 0; k < 60; k++) { const t = await g.text('.p-search'); if (!t) break; if (/继续搜/.test(t)) { await g.p.getByRole('button', { name: '继续搜' }).click().catch(() => {}); } if (/全部拿取/.test(t) && !/处未翻/.test(t)) break; if (/空空如也|已搜遍/.test(t) && !/全部拿取/.test(t)) break; await sleep(400); }
  if (/全部拿取/.test(await g.text('.p-search'))) { await g.key('KeyF'); await sleep(500); } if (await g.ev(() => window.__app.ui.current === 'search')) { await g.key('KeyF'); await sleep(200); } await g.close(); await sleep(200); return (await hud(g)).bag - before;
}

async function run(g, id, tier) {
  const step = (t, f, must) => g.step(`${NAMES[id]} ${t}`, f, must), note = [];
  await step('裂门正常开启并扣符钥', async () => { const had = await enter(g, id, tier); const left = await g.ev(() => window.__app.store.bag.value.reduce((n, s) => n + (s?.id === 'realmkey' ? s.n : 0), 0)); if (left !== had - tier) throw new Error(`符钥 ${had} → ${left}`); await g.shot(`${id}-in`, { frames: 8 }); const h = await hud(g); return `词缀 ${h.mutators.join('、')}，剩余 ${Math.round(h.left)} 秒`; }, true);
  await step('搜容器', async () => {
    const skip = new Set(); let got = 0, n = 0; for (let k = 0; k < 14 && (n < 3 || got < 3); k++) { await clear(g, note); const c = (await g.near({ k: 'chest', r: 90 })).find(c => !skip.has(c.id) && !c.data?.open); if (!c) throw new Error('附近没有容器'); skip.add(c.id); if (!(await travel(g, c.x, c.z, 2.4, note))) { note.push(`到不了 ${c.def}`); continue; } await clear(g, note); let r; try { r = await search(g, c); } catch (e) { if (/中断|倒/.test(e.message)) throw e; note.push(e.message); continue; } if (r === -1) { note.push('宝匣怪'); await clear(g, note); continue; } n++; got += r; if (n === 1) await g.shot(`${id}-loot`); }
    if (n < 2 || got < 1) throw new Error(`只搜了 ${n} 只，得 ${got} 格：${note.join('，')}`); return `${n} 只，灵囊多了 ${got} 格`;
  });
  await step('遇敌交手', async () => {   // 途中已打过也算；要求自己命中并打倒至少一个
    for (let k = 0; k < 10 && !note.won; k++) { const l = (await g.near({ alive: true, r: 95 })).filter(e => e.k === 'beast' && e.data?.mode === 'wild' || e.k === 'raider'); if (!l.length) { await sleep(4000); continue; } const e = l[k % l.length]; if (await g.go(e.x, e.z, { r: 8, ms: 30000 }).catch(() => false)) { await g.shot(`${id}-foe`); await duel(g, e, note, 40000); } }
    if (!note.won) throw new Error('没有自己打倒过敌人：' + note.join('，')); return `打倒 ${note.won} 个：` + note.filter(t => t.includes('我中')).slice(0, 6).join('，');
  });
  await step('撤离成功并结算', async () => {
    const h0 = await hud(g), all = h0.extracts, me = await g.me(), l = [...all].filter(e => e.state === 'open').sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z)); if (!l.length) throw new Error('没有开启的撤离点');
    for (let k = 0; k < 9; k++) {
      const h = await hud(g); if (!h) break; if (!(await travel(g, l[0].x, l[0].z, 1.6, note))) throw new Error(`走不到「${l[0].name}」：${note.slice(-3).join('，')}`); await clear(g, note); const e = (await g.near({ k: 'extract', r: 60 }))[0]; if (!e) throw new Error('撤离点不见了'); if (e.d > 12) continue;   /* 打着打着离开了法阵：再走回去 */ await g.use(e.id, { r: 1.4, ms: 15000 });
      if (!(await g.until(() => window.__app.store.realm.value?.extracting, null, 3000))) continue; await g.shot(`${id}-extract`); await g.until(() => !window.__app.store.realm.value?.extracting, null, 30000); if (await g.ev(() => !window.__app.store.realm.value)) break;
    }
    await g.until(() => window.__ends.length, null, 8000, '结算'); const r = await g.ev(() => window.__ends.splice(0).pop()); if (!r.ok) throw new Error('结算为失败：' + r.reason); await g.until(() => window.__app.ui.current === 'realmEnd', null, 8000, '结算界面'); await g.p.mouse.click(640, 60); await sleep(500); await g.shot(`${id}-win`); await collect(g); await g.arrive('verdant'); return `价值 ${r.value}，击破 ${r.kills}，用时 ${r.time} 秒`;
  });
  /** 上一步没走完（如途中真被打倒）：等它自己结算，还在里面就放弃，把结算页收掉再继续 */
  if (!(await g.ev(() => window.__app.store.info?.key === 'verdant' && window.__app.ui.current !== 'realmEnd'))) { await g.until(() => window.__ends.length, null, 6000); if (await g.ev(() => !!window.__app.store.realm.value)) await g.send({ c: 'realm', op: 'abandon' }); await g.arrive('verdant'); await sleep(2500); await g.close(); await g.ev(() => window.__ends.splice(0)); await g.cheat('heal'); await team(g, KIT); }
  await step('再入并阵亡结算', async () => {
    await g.cheat('heal', 'give potion_hp1 5'); await enter(g, id, tier); const c = (await g.near({ k: 'chest', r: 90 })).find(c => !c.data?.open); if (c && await travel(g, c.x, c.z, 2.4, note)) await search(g, c).catch(() => {}); const bag = (await hud(g)).bag;
    // 卸下兽阵走进敌人堆里站着，让它们真把人打倒；两分钟还没倒才用调试命令收尾，结果里写明是哪一种
    await team(g, {}); await g.ev(() => { const a = window.__app; for (const k of Object.keys(a.store.loadout?.value ?? {})) a.send({ c: 'loadout', slot: k, uid: null }); }); let how = '被敌人打倒'; const gone = () => g.ev(() => window.__app.ui.current === 'death' || window.__ends.length > 0 || !window.__app.store.realm.value), end = Date.now() + 120000;
    while (Date.now() < end && !(await gone())) { const e = (await g.near({ alive: true, r: 95 })).find(e => (e.k === 'beast' && e.data?.mode === 'wild' || e.k === 'raider') && Math.abs(e.dy) < 8); if (e && e.d > 3) await g.go(e.x, e.z, { r: 2, ms: 12000, until: gone }).catch(() => {}); else await sleep(500); } if (!(await gone())) { how = '两分钟没被打倒，用调试命令收尾'; await g.cheat('kill me'); }
    await g.until(() => window.__app.ui.current === 'death' || window.__ends.length, null, 15000, '倒地界面'); await g.shot(`${id}-down`); if (await g.ev(() => window.__app.ui.current === 'death')) await g.p.getByRole('button', { name: /离开秘境/ }).click({ timeout: 8000 }).catch(() => {});
    await g.until(() => window.__ends.length, null, 30000, '失败结算'); const r = await g.ev(() => window.__ends.splice(0).pop()); if (r.ok) throw new Error('阵亡却算成功'); await g.until(() => window.__app.ui.current === 'realmEnd', null, 8000, '结算界面'); await sleep(400); await g.p.mouse.click(640, 60); await sleep(500); await g.shot(`${id}-lose`); await collect(g); await g.arrive('verdant');
    const w = await g.ev(() => window.__app.store.beasts.value.filter(b => b.wound > 0).length); if (!w) throw new Error('上阵灵兽没有灵伤'); const quota = await g.ev(() => window.__app.store.profile.value.safe); if (r.items.length > quota) throw new Error(`保险格只有 ${quota} 个，却带回 ${r.items.length} 件`); return `带入 ${bag} 格，保住 ${r.items.length} 件、遗失 ${r.lost.length} 件，${w} 只灵伤，${r.reason}；${how}`;
  });
  await g.ev(() => { const a = window.__app; for (const b of a.store.beasts.value) if (b.wound > 0) a.send({ c: 'beast', op: 'heal', uid: b.uid }); }); await g.close();
}
const list = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(NAMES), tier = +(process.env.TIER ?? 1), { g, close } = await start({ name: 'realms', quality: process.env.E2E_QUALITY ?? 'mid' }); let bad = 1;
try {
  await g.begin(); await g.cheat('lv 20', 'beast all 20', 'give realmkey 9', 'give salve 40', 'give potion_hp1 20', 'time 10'); await sleep(800); await g.cheat('tech all'); await team(g, KIT); await g.send({ c: 'hot', i: 2, item: 'potion_hp1' }); await sleep(500);
  for (const id of list) { try { await run(g, id, tier); } catch (e) { g.say('中断', id, e.message); await g.send({ c: 'realm', op: 'abandon' }); await sleep(1500); await g.close(); if (!(await g.me()).world.startsWith('verdant')) break; } await g.cheat('heal'); await team(g, KIT); await sleep(300); }
  bad = g.report();
} finally { await close(); } process.exitCode = bad ? 1 : 0;
