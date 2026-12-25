/**
 * 八界巡游：每界经星门抵达，步行到三处以上地点，打一场普通战斗，再会界主（开场 → 转阶段，青岚界主打到臣服）。
 *   node tests/e2e/worlds.mjs [界 id …]      例：node tests/e2e/worlds.mjs ember sky ；缺省走全八界
 *   E2E_DIST=<已构建目录> E2E_OUT=<截图目录>  见 lib.mjs
 * 调试命令只用来备好对应等级的灵阵、解锁星门与长距离赶路；走路、打斗、开界面都是真实键鼠。
 */
import { sleep } from './lib.mjs';
import { start } from './rover.mjs';

export const WORLDS = { verdant: [12, 'verdantstag'], ember: [20, 'magmadon'], frost: [26, 'frostwyrm'], tide: [30, 'leviakun'], sky: [36, 'skyqilin'], shade: [42, 'ninefox'], gear: [48, 'mechtitan'], primal: [60, 'primordragon'] };
/** 轮换几套灵阵，顺带看不同幻化在不同世界里的样子 */
const TEAMS = [
  { weapon: 'leafox', wing: 'galehawk', relic: 'dewmoth', armor: 'pebblehog', r1: 'cindercub', r2: 'mossbun', r3: 'windkoi', r4: 'voltel', core: 'verdantstag', f1: 'yetimp', f2: 'sandviper' },
  { weapon: 'voltel', wing: 'snowpaw', relic: 'frostowl', armor: 'icicrab', r1: 'leafox', r2: 'galehawk', r3: 'inkoct', r4: 'cindercub', core: 'frostwyrm', f1: 'bonewolf', f2: 'thunderlark' },
  { weapon: 'thunderlark', wing: 'auroray', relic: 'starbeetle', armor: 'cloudsheep', r1: 'dronebee', r2: 'pinwheel', r3: 'voltel', r4: 'leafox', core: 'skyqilin', f1: 'galehawk', f2: 'glassscarab' },
  { weapon: 'bonewolf', wing: 'gravebat', relic: 'soulcat', armor: 'furnagolem', r1: 'magmole', r2: 'mirrorwraith', r3: 'gearmouse', r4: 'magnetoad', core: 'ninefox', f1: 'taotiecub', f2: 'phoenixling' },
];
export const team = (g, m) => g.ev(m => { const a = window.__app, bs = a.store.beasts.value; for (const [slot, sp] of Object.entries(m)) { const b = bs.filter(x => x.sp === sp).sort((x, y) => y.lv - x.lv)[0]; if (b) a.send({ c: 'loadout', slot, uid: b.uid }); } }, m);

/** 走到星门、点界面传送 */
export async function gateTo(g, id) {
  const gate = (await g.near({ k: 'bld', def: 'stargate', r: 30 }))[0]; if (!gate) { await g.cheat('tp gate'); await sleep(400); } const e = (await g.near({ k: 'bld', def: 'stargate', r: 60 }))[0]; if (!e) throw new Error('附近没有星门');
  await g.use(e.id, { r: 3 }); await g.until(() => window.__app.ui.current === 'gate', null, 6000, '星门界面'); const i = Object.keys(WORLDS).indexOf(id); await g.p.locator('.p-gate button.world').nth(i).click({ timeout: 8000 }); await sleep(250); const n = (await g.toasts()).length; for (let k = 0; ; k++) { await g.p.getByRole('button', { name: /^前往/ }).click({ timeout: 8000 }); await sleep(900); if (k > 2 || !(await g.toasts()).slice(n).some(t => t.includes('受击时灵息不稳'))) break; await sleep(3000); }   /* 刚挨过打时星门不让走，等三秒再点 */ await g.arrive(id, 60000);
}
/** 环境变量 ONLY=地点,战斗,界主 可只跑其中几段 */
const ONLY = (process.env.ONLY ?? '地点,战斗,界主').split(',');
async function tour(g, id, n) {
  const [lv, boss] = WORLDS[id], step = (t, f, part) => !part || ONLY.includes(part) ? g.step(`${id} ${t}`, f) : Promise.resolve(true);
  await g.cheat(`lv ${lv}`, `beast all ${lv}`, 'heal', 'time 10'); await sleep(600);
  if (!(await step('经星门抵达', async () => { if ((await g.me()).world !== id) await gateTo(g, id); await g.shot(`${id}-0`); }))) { await g.cheat('world ' + id); await g.arrive(id); }
  await g.cheat('tech all', 'heal'); await team(g, TEAMS[n % TEAMS.length]); await sleep(500);
  // 三处地点：近的走过去，远的先传送到半途再走
  const seen = new Set(), here = await g.me(), all = (await g.pois()).filter(p => ['npc', 'ruin', 'camp', 'altar', 'lock', 'chest', 'rift'].includes(p.kind)).map(p => ({ ...p, d: Math.hypot(p.x - here.x, p.z - here.z) })).sort((a, b) => a.d - b.d), spots = []; for (const p of all) { if (seen.has(p.kind) || p.d < 14) continue; seen.add(p.kind); spots.push(p); }
  let got = 0; for (const p of ONLY.includes('地点') ? spots : []) { if (got >= 4) break; if (await step(`步行到 ${p.kind}${p.id ? '·' + p.id : ''}`, async () => { const ok = await g.go(p.x, p.z, { r: Math.max(4, Math.min(7, p.r * 0.7)), ms: 45000 }), s = await g.me(), d = Math.hypot(p.x - s.x, p.z - s.z); await g.face(p.x, p.z); await g.shot(`${id}-${got + 1}-${p.kind}`); if (!ok) throw new Error(`还差 ${d.toFixed(0)} 米`); return `${p.d.toFixed(0)} 米`; })) got++; await g.cheat('heal'); }
  await step('普通战斗', async () => {   // 要真打到：自己至少命中 3 下、至少打倒一只；目标被随行秒掉或走散就换下一只
    let mine = 0, dead = 0, shot = false; const log = [], tried = new Set(), end = Date.now() + 90000;
    for (let k = 0; k < 14 && Date.now() < end && (mine < 3 || !dead); k++) {
      const foe = (await g.near({ k: 'beast', wild: true, alive: true, r: 70 })).find(e => !tried.has(e.id) && !e.boss); if (!foe) { const l = spots[k % spots.length]; await g.cheat(`tp ${l.x + 6} ${l.z + 6}`); await sleep(2500); continue; }
      tried.add(foe.id); await g.go(foe.x, foe.z, { r: 6, ms: 15000 }).catch(() => {}); const r = await g.fight(foe.id, { ms: 30000, done: async e => { if (!shot && e.d < 6) { shot = true; await g.shot(`${id}-5-fight`); } return false; } }); if (r === 'dead') throw new Error('被普通野兽打倒');
      const h = await g.score(foe.id); mine += h.mine; if (h.died) dead++; log.push(`${foe.name ?? foe.sp} Lv.${foe.lv} ${h.died ? '打倒' : r} 我中 ${h.mine}/${h.all} 下 ${h.n.toFixed(0)} 伤`);
    }
    if (mine < 3 || !dead) throw new Error('没真正打起来：' + (log.join('；') || '找不到野兽')); return log.join('；');
  }, '战斗');
  await step('界主开场与转阶段', async () => {
    const [p] = await g.pois('boss'), t0 = Date.now(), all = id === 'verdant' || process.env.BOSS_FULL; await g.cheat('heal', `tp ${p.x + 30} ${p.z}`); await sleep(1500); const b = (await g.near({ sp: boss, r: 90 }))[0]; if (!b) throw new Error('界主不在');
    await g.go(p.x, p.z, { r: 15, ms: 20000 }); if (!(await g.sawToast('睁开了双眼', 9000))) throw new Error('没有开场'); await g.shot(`${id}-6-boss`); let ph = 1, low = 0; const marks = [];
    const r = await g.fight(b.id, { ms: 100000, reach: 4.5, pitch: 0.12, keys: ['right', 'KeyE', 'KeyR', 'KeyQ', 'KeyZ', 'KeyV'], done: async (e, s) => { low = Math.max(low, 1 - s.hp / s.maxHp); if (s.hp < s.maxHp * 0.35) await g.cheat('heal'); const v = await g.ev(id => window.__app.store.ents.get(id)?.v.phase ?? 1, b.id); if (v > ph) { ph = v; marks.push(`${ph} 阶段 ${((Date.now() - t0) / 1000).toFixed(0)}s`); await g.shot(`${id}-7-phase${ph}`, { frames: 8 }); if (!all) return true; } return e.mood === 'sleep'; } });
    if (r === 'dead') throw new Error('倒下了'); if (ph < 2) throw new Error(`没打到第二阶段（${r}）`); if (all) { if (!(await g.sawToast('向你臣服', 3000))) throw new Error(`没打到臣服（${r}）`); await g.shot(`${id}-8-yield`); } return marks.join('，') + `，最多失血 ${(low * 100).toFixed(0)}%`;
  }, '界主');
  g.say(id, JSON.stringify(await g.perf()));
}
export async function main(list) {
  const { g, close } = await start({ name: 'worlds', quality: process.env.E2E_QUALITY ?? 'mid' }); let bad = 1;
  try { await g.begin(); await g.cheat('worlds all'); for (const id of list) { await tour(g, id, Object.keys(WORLDS).indexOf(id)); await g.close(); await g.cheat('tp gate'); } bad = g.report(); } catch (e) { console.log('中断：', e); g.report(); } finally { await close(); } process.exitCode = bad ? 1 : 0;
}
if (process.argv[1]?.endsWith('worlds.mjs')) await main(process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(WORLDS));
