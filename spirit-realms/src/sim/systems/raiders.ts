/** 夺宝者：用真实灵兽拼出灵阵并编译技能；秘境中成队抢宝，主世界夜间偶遇「游方幻灵师」切磋 */
import type { ActiveSlot, BeastInst, ItemStack, Loadout, SpeciesDef } from '../../shared/types';
import { ACTIVE_SLOTS } from '../../shared/types';
import { SPECIES, getItem, getSpecies } from '../../shared/data';
import { playerBase } from '../../shared/formulas';
import { armId, tierAt } from '../../shared/wear';
import { TAU, clamp, hashStr } from '../../shared/math';
import { compileLoadout } from '../../shared/morph/compile';
import type { PlayerEnt, RaiderEnt } from '../ents';
import { onInteract } from '../registry';
import { svc } from '../services';
import type { World, System } from '../world';
import { alivePlayer, brain, cloneStats, newBrain } from './ai/common';
import { addHate } from './ai/threat';
import { onPlayerCast, say, tickRaider } from './ai/raider';
import { solidAt } from './ai/nav';
import { guardKit } from './attach';
import { ATTACH } from '../../shared/data/attach';
import { isNight } from './ai/wild';

const NAMES = ['顺手牵羊阿柒', '贾仁义', '吴良心', '白拿', '胡来', '甄有钱', '毛手', '韩三筷', '风紧扯呼', '见好就收', '摸金小七', '柳不回头', '铁算盘', '鬼手阿九', '墓里看花', '石不闻', '钱多多', '不二摸', '夜来香客', '赖皮张', '半两月光', '借光一用', '苟得住', '花不完', '李代桃僵', '脚底抹油', '黄雀在后', '三更摸灯', '捡漏王老五', '空手不归', '温酒卖刀', '谢谢老板'];
const SQUADS = ['顺风堂', '空空门', '拾遗斋', '闷声发财社', '捡漏小队', '见者有份', '黑吃黑商行', '月下搬运司', '不虚此行会', '三只手镖局', '发丘中郎行', '百无禁忌'];
/** 小队显示名：由 squad id 稳定推导（秘境 HUD 与公告共用） */
export const squadName = (squad: string) => SQUADS[hashStr(squad) % SQUADS.length];
const MASTERS: { name: string; line: string }[] = [
  { name: '孤舟剑客·沈砚', line: '一夜一城，一城一剑。道友，请。' }, { name: '酒中仙·贺三杯', line: '打赢我，这壶归你；打输了，酒钱归你。' }, { name: '采药人·陆迟', line: '灵草采完了，手还痒着。' }, { name: '提灯客·阿晦', line: '灯还亮着，不妨过两招再走。' },
  { name: '观星者·尹缺', line: '星象说，今晚我会输。我不太信。' }, { name: '糖葫芦小贩·阿圆', line: '别看我卖糖葫芦，签子可是很利的！' }, { name: '无名棋手', line: '你执黑先行，还是我让你三子？' }, { name: '说书人·白不得', line: '且听下回分解？不，就这一回！' },
];

// ───── 灵阵拼装 ─────
const pool = (lv: number): SpeciesDef[] => SPECIES.filter(d => !d.boss && d.rarity <= (lv < 14 ? 2 : lv < 30 ? 3 : 4));
const slotsAt = (lv: number): ActiveSlot[] => lv < 8 ? ['weapon', 'relic'] : lv < 18 ? ['weapon', 'wing', 'relic'] : ['weapon', 'wing', 'relic', 'armor'];
/** 按等级随机一套灵阵：偏好本命位，1~3 条灵纹 */
export function outfit(w: World, lv: number): { insts: BeastInst[]; lo: Loadout; gear: RaiderEnt['gear'] } {
  const l = pool(lv), insts: BeastInst[] = [], lo: Loadout = {}, gear = { weapon: '' } as RaiderEnt['gear'], used = new Set<string>(); if (!l.length) return { insts, lo, gear };
  const m = lv < 15 ? 0 : lv < 35 ? 150 : 600, put = (s: ActiveSlot | 'r1' | 'r3' | 'r4', d: SpeciesDef) => { const i = svc.newInst(d.id, lv, { shiny: false, mastery: m, hunger: 80, mood: 80 }); used.add(d.id); insts.push(i); lo[s] = i.uid; if ((ACTIVE_SLOTS as string[]).includes(s)) gear[s as ActiveSlot] = d.id; };
  const pickFor = (s?: ActiveSlot) => { const c = l.filter(d => !used.has(d.id)); return c.length ? w.rng.weighted(c, d => (s && d.signature === s ? 5 : 1) * (d.rarity >= 3 ? 0.6 : 1)) : undefined; };
  for (const s of slotsAt(lv)) { const d = pickFor(s); if (d) put(s, d); } for (const r of (['r4', 'r1', 'r3'] as const).slice(0, lv < 12 ? 1 : lv < 35 ? 2 : 3)) { const d = pickFor(); if (d) put(r, d); }
  return { insts, lo, gear };
}
function spawnRaider(w: World, squad: string, lv: number, x: number, z: number): RaiderEnt {
  lv = clamp(Math.round(lv) || 1, 1, 65); const trial = w.game.opts.attach ? guardKit(w, lv) : undefined, { insts, lo, gear } = trial ?? outfit(w, lv), c = compileLoadout(insts, lo, { playerLv: lv }), b = playerBase(lv), k = (v?: number) => Math.max(0.3, 1 + (v ?? 0)), diff = w.game.save.rules.difficulty, sp = getSpecies(gear.weapon), used = new Set([...w.units.values()].map(u => u.name));
  const base = { maxHp: Math.round((b.hp + c.flat.hp) * k(c.stats.hp) * (1.05 + diff * 0.2)), atk: (b.atk + c.flat.atk) * k(c.stats.atk), def: (b.def + c.flat.def) * k(c.stats.def), spi: (b.spi + c.flat.spi) * k(c.stats.spi), mods: { ...c.stats } }, free = NAMES.filter(n => !used.has(n)), rows = insts.map(i => i.sp);
  if (trial) { base.maxHp = trial.first ? ATTACH.introHp : ATTACH.guardHp; base.def = ATTACH.guardDef; base.mods = {}; }
  const u = w.add<RaiderEnt>({
    kind: 'raider', squad, gear, compiled: c, loot: [], ai: newBrain(w), look: { hue: w.rng.int(0, 359), hair: w.rng.int(0, 5), skin: w.rng.int(0, 3), robe: w.rng.int(0, 5) }, x, y: w.ground(x, z), z, rot: w.rng.range(-3, 3), radius: 0.42, height: 1.7, name: w.rng.pick(free.length ? free : NAMES), lv, faction: 'raider', team: squad,
    hp: base.maxHp, base, stats: cloneStats(base), shield: 0, element: sp?.element, gauges: {}, statuses: [], buffs: [], anim: 'idle', animLock: 0, vx: 0, vy: 0, vz: 0, cds: {}, lastHurt: -99, lastCombat: -99, dmgBy: {},
  });
  if (trial) { u.name = '夺宝者'; u.guard = { parts: trial.parts, until: 0 }; u.element = undefined; }
  const a = brain(u); a.lead = ![...w.units.values()].some(e => e.kind === 'raider' && e !== u && e.squad === squad && e.ai.lead); if (w.tier) { const s = svc.rollLoot(w, w.tier, 0); if (s) u.loot.push(s); }
  a.kit = { insts, lo }; a.gearDrops = () => gearDrops(w, u, rows, w.tier ? 0.08 + w.tier * 0.04 : 0.3); svc.refreshStats(u); return u;
}
/** 手里那把兵器掉出来的机会。八种打造不了的兵器主要从这儿来 */
export const ARM_DROP = 0.08;
/** 掉落其幻化灵兽的材料与契符，小概率刻印，偶尔是手里那把兵器 */
function gearDrops(w: World, u: RaiderEnt, sps: string[], seal: number): ItemStack[] {
  const o: ItemStack[] = []; for (const id of sps) { const q = getSpecies(id)?.drops[0]; if (q && getItem(q.item) && w.rng.chance(0.55)) o.push({ id: q.item, n: w.rng.int(q.n[0], q.n[1]) }); }
  const t = ['talisman1', 'talisman2', 'talisman3', 'talisman4'][Math.min(3, Math.floor(u.lv / 16))]; if (getItem(t) && w.rng.chance(u.ai.duel ? 1 : 0.45)) o.push({ id: t, n: w.rng.int(1, u.ai.duel ? 4 : 2) }); if (sps.length && w.rng.chance(seal)) o.push({ id: 'seal:' + w.rng.pick(sps), n: 1 });
  if (w.rng.chance(ARM_DROP)) o.push({ id: armId(u.compiled.basic.type, tierAt(u.lv)), n: 1 }); return o;
}
/** 成队刷出 n 人；返回成员 */
export function spawnSquad(w: World, lv: number, x: number, z: number, n = w.rng.int(2, 3), squad = `R${w.game.nextId()}`): RaiderEnt[] {
  const o: RaiderEnt[] = []; for (let i = 0; i < n; i++) { let sx = x, sz = z; for (let k = 0; k < 6; k++) { const a = w.rng.next() * TAU, r = i ? w.rng.range(1.2, 3) : 0; sx = x + Math.sin(a) * r; sz = z + Math.cos(a) * r; if (!w.isVoid(sx, sz) && !w.isWater(sx, sz) && !solidAt(w, sx, sz, w.ground(sx, sz), 0.45, 1.6)) break; } o.push(spawnRaider(w, squad, lv + (i ? w.rng.int(-2, 0) : 1), sx, sz)); } return o;
}
/** 游方幻灵师：10 级以上夜间小概率出现在玩家附近 */
export function spawnMaster(w: World, p: PlayerEnt): RaiderEnt | undefined {
  for (let i = 0; i < 12; i++) {
    const a = w.rng.next() * TAU, r = w.rng.range(24, 38), x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r; if (Math.abs(x) > w.terrain.half - 12 || Math.abs(z) > w.terrain.half - 12 || w.isWater(x, z) || w.isVoid(x, z) || w.terrain.slope(x, z) > 0.5 || solidAt(w, x, z, w.terrain.height(x, z), 0.6, 2)) continue;
    const u = spawnRaider(w, `D${w.game.nextId()}`, clamp(p.lv + w.rng.int(-1, 2), 5, 62), x, z), m = w.rng.pick(MASTERS), b = brain(u); u.name = `游方幻灵师 · ${m.name}`; Object.assign(b, { duel: true, line: m.line, hx: x, hz: z, leaveAt: w.time + 240 }); w.touch(u); w.fx({ f: 'magic', s: 'portal', x, y: u.y, z }); return u;
  }
  return undefined;
}
onInteract('raider', (w: World, p: PlayerEnt, u: RaiderEnt) => { const b = brain(u); if (!b.duel || b.hate.size || b.st === 'bye' || !alivePlayer(p)) return; say(w, u, '好！看招！'); addHate(u, p, 10); b.rival = p.id; b.seenAt = w.time; b.next = w.time + 1.2; });
Object.assign(svc, { spawnRaider });

export const raiderSystem: System = {
  id: 'raiders',
  register(g) { g.bus.on('cast', ({ w, p, key }) => { if (key !== 'basic') onPlayerCast(w, p); }); },
  tick(w, dt) {
    const n = (w.state.raidN = (w.state.raidN ?? 0) + 1);
    for (const u of w.units.values()) {
      if (u.kind !== 'raider' || u.dead || u.hp <= 0) continue; const b = brain(u); let q = 1e9; for (const p of w.players.values()) q = Math.min(q, (p.x - u.x) ** 2 + (p.z - u.z) ** 2);
      const lod = q > 6400 && !b.hate.size ? 5 : 1; b.lodDt += dt; if (lod > 1 && (n + b.seed) % lod) continue; const s = b.lodDt; b.lodDt = 0; tickRaider(w, u, Math.min(s, 0.4));
    }
    if (w.tier || n % 600 || w.game.opts.attach) return;   // 每 30 秒判定一次偶遇
    const l = [...w.players.values()].filter(p => alivePlayer(p) && p.save.lv >= 10 && w.time - p.lastCombat > 20); if (!l.length || !isNight(w) || !w.rng.chance(0.07) || [...w.units.values()].some(u => u.kind === 'raider')) return; spawnMaster(w, w.rng.pick(l));
  },
};
