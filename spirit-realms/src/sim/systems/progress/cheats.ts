/** 调试命令（仅 opts.cheats）：聊天框输入 /命令 参数…，或发送 cheat 命令。/help 列出全部 */
import type { ItemStack, Rarity, WorldId } from '../../../shared/types';
import type { PlayerEnt } from '../../ents';
import type { World } from '../../world';
import { ITEMS, QUESTS, SPECIES, TECHS, WORLDS, getItem, getQuest, getRealm, getSpecies, getTech, getWorld } from '../../../shared/data';
import { MAX_LV } from '../../../shared/constants';
import { playerBase } from '../../../shared/formulas';
import { clamp } from '../../../shared/math';
import { gameOf, svc } from '../../services';
import { priv } from './priv';
import { setLevel } from './xp';
import { grantTech } from './tech';
import { place } from './move';
import { advance, goalNeed, refresh, start } from './goals';
import { startRealm } from '../realm/lobby';

type Args = { s: string[]; n: (i: number, d: number) => number };
type Fn = (p: PlayerEnt, a: Args, w: World) => string | void;
/** 按 id 精确或名称/前缀模糊查找 */
const find = <T extends { id: string; name: string }>(l: readonly T[], q = '') => l.find(x => x.id === q) ?? l.find(x => x.name === q) ?? (q ? l.find(x => x.id.startsWith(q) || x.name.includes(q)) : undefined);
const forQuest = (p: PlayerEnt, id: string) => { const q = getQuest(id), st = p.save.quests.find(x => x.id === id); if (!q || !st) return; const order = [...q.goals]; advance(p, g => order.some(x => x.g === g) ? goalNeed(g) : 0); };
export const CHEATS: Record<string, [help: string, fn: Fn]> = {
  help: ['列出命令', () => Object.entries(CHEATS).map(([k, [h]]) => `/${k} ${h}`).join('\n')],
  give: ['<物品> [数量] [品质1-5]', (p, a) => { const d = getItem(a.s[0] ?? '') ?? find(ITEMS, a.s[0]); if (!d) return '没有这种物品'; const n = clamp(Math.round(a.n(1, 1)), 1, 9999), q = a.s[2] ? clamp(Math.round(a.n(2, 1)), 1, 5) as Rarity : undefined; svc.giveOrDrop(p, d.id, n, q); return `${d.name} ×${n}`; }],
  kit: ['常用物资一套', p => { const l: ItemStack[] = [{ id: 'wood', n: 200 }, { id: 'stone', n: 200 }, { id: 'fiber', n: 100 }, { id: 'crystal', n: 40 }, { id: 'talisman1', n: 30 }, { id: 'bread', n: 20 }]; for (const i of l) if (getItem(i.id)) svc.giveOrDrop(p, i.id, i.n); }],
  clear: ['清空背包', p => { p.save.bag.fill(null); gameOf(p).dirty(p, 'bag'); }],
  beast: ['<灵兽|all> [等级] [shiny]', (p, a) => {
    const lv = clamp(Math.round(a.n(1, p.save.lv)), 1, MAX_LV), l = a.s[0] === 'all' ? SPECIES : [getSpecies(a.s[0] ?? '') ?? find(SPECIES, a.s[0])]; if (!l[0]) return '没有这种灵兽';
    for (const d of l) svc.giveBeast(p, svc.newInst(d!.id, lv, a.s.includes('shiny') ? { shiny: true } : {}), 'reward'); return l.length > 1 ? `获得 ${l.length} 只灵兽` : undefined;
  }],
  spawn: ['<灵兽> [等级] [数量]：在前方生成野兽', (p, a, w) => { const d = getSpecies(a.s[0] ?? '') ?? find(SPECIES, a.s[0]); if (!d) return '没有这种灵兽'; const n = clamp(Math.round(a.n(2, 1)), 1, 20); for (let i = 0; i < n; i++) svc.spawnBeast(w, d.id, clamp(Math.round(a.n(1, p.save.lv)), 1, MAX_LV), p.x + Math.sin(p.rot + i * 0.5) * 6, p.z + Math.cos(p.rot + i * 0.5) * 6); }],
  lv: ['<等级>', (p, a) => { p.save.xp = 0; setLevel(p, clamp(Math.round(a.n(0, p.save.lv + 1)), 1, MAX_LV)); }],
  xp: ['<经验>', (p, a) => svc.addXp(p, a.n(0, 100))],
  jade: ['<灵玉>', (p, a) => svc.addJade(p, a.n(0, 1000))],
  insight: ['<悟性>', (p, a) => svc.addInsight(p, a.n(0, 100))],
  tech: ['<科技|all>', (p, a) => { const g = gameOf(p), l = a.s[0] === 'all' ? TECHS : [getTech(a.s[0] ?? '') ?? find(TECHS, a.s[0])]; if (!l[0]) return '没有这项科技'; for (const d of l) grantTech(g, d!.id, p); }],
  worlds: ['<世界|all>：解锁世界', (p, a) => { const l = !a.s[0] || a.s[0] === 'all' ? WORLDS : [find(WORLDS, a.s[0])]; if (!l[0]) return '没有这个世界'; for (const d of l) svc.unlockWorld(p, d!.id as WorldId); }],
  world: ['<世界>：直接前往', (p, a) => { const d = find(WORLDS, a.s[0]); if (!d) return '没有这个世界'; svc.unlockWorld(p, d.id as WorldId); svc.travel(p, d.id); }],
  time: ['<0-24 时|day|night>', (p, a) => { const g = gameOf(p), h = a.s[0] === 'day' ? 9 : a.s[0] === 'night' ? 21 : a.n(0, 9); g.save.time = (((h / 24) % 1) + 1) % 1; for (const o of g.worlds.values()) o.broadcast({ m: 'env', time: g.save.time, day: g.save.day, weather: o.weather }); }],
  weather: ['<天气 id> [秒]', (_p, a, w) => svc.setWeather(w, a.s[0] ?? 'clear', a.n(1, 300))],
  tp: ['<x> <z> 或 <地标类型|玩家名>', (p, a, w) => {
    const o = [...w.players.values()].find(x => x !== p && x.name === a.s[0]), poi = w.terrain.pois.filter(q => q.kind === a.s[0]).sort((m, n) => Math.hypot(m.x - p.x, m.z - p.z) - Math.hypot(n.x - p.x, n.z - p.z))[0], x = o?.x ?? poi?.x ?? a.n(0, NaN), z = o?.z ?? poi?.z ?? a.n(1, NaN);
    if (!Number.isFinite(x) || !Number.isFinite(z)) return '地标：' + [...new Set(w.terrain.pois.map(q => q.kind))].join(' '); place(w, p, x, z);
  }],
  god: ['开关无敌', p => { const v = priv(p); v.god = !v.god; return v.god ? '无敌已开启' : '无敌已关闭'; }],
  heal: ['回满状态', p => { p.downed = p.fell = undefined; p.hp = p.stats.maxHp; p.sp = playerBase(p.save.lv).sp * (1 + (p.stats.mods.sp ?? 0)); p.stamina = 100; p.ult = 100; p.cds = {}; p.save.hunger = 100; }],
  hunger: ['<0-100>', (p, a) => { p.save.hunger = clamp(a.n(0, 10), 0, 100); }],
  kill: ['[半径]：击杀周围敌人；/kill me 自尽', (p, a, w) => { if (a.s[0] === 'me') { svc.hurt(w, p, p.stats.maxHp * 10, { trueDmg: true, silent: true }); return; } let n = 0; for (const u of [...w.units.values()]) if (u !== p && u.hp > 0 && Math.hypot(u.x - p.x, u.z - p.z) < a.n(0, 20) && svc.hostile(p, u)) { svc.hurt(w, u, u.stats.maxHp * 100, { src: p, trueDmg: true }); n++; } return `击杀 ${n}`; }],
  quest: ['<任务>：接取并完成；/quest skip 跳过当前主线', (p, a) => {
    const g = gameOf(p), list = a.s[0] === 'skip' || !a.s[0] ? p.save.quests.filter(s => getQuest(s.id)?.chapter === 'main').map(s => s.id) : [find(QUESTS, a.s[0])?.id ?? '']; if (!getQuest(list[0] ?? '')) return '没有这个任务';
    for (const id of list) { const q = getQuest(id)!; if (!p.save.quests.some(s => s.id === id)) { p.save.questsDone = p.save.questsDone.filter(x => x !== id); start(p, q); } p.save.quests = p.save.quests.filter(s => s.id !== id); p.save.questsDone.push(id); g.dirty(p, 'quests'); g.bus.emit('quest', { p, id }); } refresh(p);
  }],
  goal: ['推满当前全部任务的事件型目标', p => { for (const s of [...p.save.quests]) forQuest(p, s.id); }],
  realm: ['<tomb|mirage|maw> [阶] [pvp]：直接进入秘境', (p, a) => { const d = getRealm(a.s[0] ?? 'tomb'); if (!d) return '没有这个秘境'; if (p.realm) return '你已身在秘境之中'; if (p.hp <= 0 || p.downed !== undefined) return '先站起来再说'; startRealm(gameOf(p), d, clamp(Math.round(a.n(1, 1)), 1, 5), a.s.includes('pvp'), [{ p, squad: 'solo' }]); }],
  safe: ['<格数>：秘境保险格', (p, a) => { p.save.safe = clamp(Math.round(a.n(0, 6)), 0, 12); gameOf(p).dirty(p, 'profile'); }],
  days: ['<天数>：推进日期', (p, a) => { const g = gameOf(p); for (let i = clamp(Math.round(a.n(0, 1)), 1, 30); i > 0; i--) { g.save.day++; g.bus.emit('day', { day: g.save.day }); } return `第 ${g.save.day} 日`; }],
  skip: ['<秒>：快进生产与生长', (p, a, w) => { const sec = clamp(a.n(0, 600), 1, 86400); for (const s of gameOf(p).systems) s.catchUp?.(w, sec); }],
  who: ['列出在线玩家位置', p => [...gameOf(p).players.values()].map(o => `${o.name} Lv.${o.save.lv} ${getWorld(o.save.world)?.name ?? o.save.world} (${o.x.toFixed(0)}, ${o.z.toFixed(0)})`).join('\n')],
};
export function runCheat(w: World, p: PlayerEnt, line: string) {
  const say = (text: string) => { for (const t of text.split('\n')) w.game.send(p, { m: 'chat', from: '调试', text: t, sys: true }); };
  if (!w.game.opts.cheats) return say('本房间未开启调试命令');
  const [name, ...s] = line.trim().replace(/^\//, '').split(/\s+/), c = Object.hasOwn(CHEATS, name) ? CHEATS[name] : undefined; if (!c) return say(`未知命令 ${name}，输入 /help 查看`);
  const r = c[1](p, { s, n: (i, d) => { const v = Number(s[i]); return s[i] !== undefined && Number.isFinite(v) ? v : d; } }, w); if (r) say(r);
}
