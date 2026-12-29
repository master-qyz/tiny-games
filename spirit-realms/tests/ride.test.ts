/** 坐骑：手感（客户端身体）、规矩（上下马、摔落、秘境）、移动校验、联机可见、老存档 */
import { describe, expect, it, vi } from 'vitest';
import { SPECIES, WORLDS, mustWorld } from '../src/shared/data';
import { PLAYER } from '../src/shared/constants';
import { createTerrain, type Terrain } from '../src/shared/terrain';
import { ColliderSet, collidersForSolids } from '../src/shared/physics';
import { RIDE, dismounts, rideOf, rideWhy } from '../src/shared/ride';
import type { Cmd, EntView } from '../src/shared/protocol';
import type { GameSave } from '../src/shared/types';
import { Body } from '../src/client/input/body';
import { Game } from '../src/sim/game';
import { svc } from '../src/sim/services';
import { priv } from '../src/sim/systems/progress/priv';
import { riding } from '../src/sim/systems/progress/move';
import { FakeConn, boot } from './helpers';
import { Walker, rims, still } from './walker';
import { flat } from './lab';

vi.setConfig({ testTimeout: 90000 });
const memo = new Map<string, Terrain>(), at = (id: string, s = 11) => { const k = id + s; let t = memo.get(k); if (!t) memo.set(k, t = createTerrain(mustWorld(id), s)); return t; };
const go = (b: Body, i: ReturnType<typeof still>, sec: number, stop: () => boolean = () => false) => { for (let k = 0; k < sec * 60; k++) { b.update(1 / 60, i); if (stop()) return k / 60; } return sec; };
/** 每种走法挑一只 */
const OF = { run: SPECIES.find(s => rideOf(s.id).gait === 'run')!.id, hop: 'mossbun', float: 'cloudsheep', fly: SPECIES.find(s => rideOf(s.id).gait === 'fly' && s.rarity < 4)!.id, swim: SPECIES.find(s => rideOf(s.id).gait === 'swim')!.id, heavy: SPECIES.find(s => rideOf(s.id).gait === 'heavy')!.id };
const body = (t: Terrain, x: number, z: number, y = t.height(x, z), cs = new ColliderSet()) => { const b = new Body(t, cs); b.set(x, y, z); return b; };
/** 一处平整的陆地；一处开阔的深水 */
const field = (t: Terrain): [number, number] => { for (let i = 0; i < 4000; i++) { const a = i * 2.4, d = Math.sqrt(i) * 4, x = Math.sin(a) * d, z = Math.cos(a) * d, h = t.height(x, z); let ok = h > (t.void ?? -1e9) && (t.water === null || h > t.water + 0.5); for (let k = 0; ok && k < 24; k++) { const r = k < 8 ? 6 : k < 16 ? 14 : 24, p = t.height(x + Math.sin(k) * r, z + Math.cos(k) * r); ok = Math.abs(p - h) < 1.6; } if (ok) return [x, z]; } throw new Error('没有平地'); };
const deep = (t: Terrain, r = 16): [number, number] => { for (let i = 0; i < 40000; i++) { const a = i * 2.4, d = Math.sqrt(i) * 2, x = Math.sin(a) * d, z = Math.cos(a) * d; let ok = Math.hypot(x, z) < t.half; for (let k = 0; ok && k < 17; k++) { const h = t.height(x + (k ? Math.sin(k * 0.785) * r * (k > 8 ? 0.5 : 1) : 0), z + (k ? Math.cos(k * 0.785) * r * (k > 8 ? 0.5 : 1) : 0)); ok = h < t.water! - 1.6 && h > (t.void ?? -1e9); } if (ok) return [x, z]; } throw new Error('没有深水'); };

describe('手感', () => {
  const t = at('verdant'), [fx, fz] = field(t);
  it('六种走法都比自己跑得快；起步不是一下子到顶，也不拖沓', () => {
    for (const g of Object.keys(OF) as (keyof typeof OF)[]) {
      const r = rideOf(OF[g]); expect(r.gait).toBe(g); const b = body(t, fx, fz), i = still(); i.ride = r; i.mz = 1; const top = PLAYER.sprint * r.speed, half = go(b, i, 2, () => b.speed > top * 0.5), full = go(b, i, 2, () => b.speed > top * 0.97);
      expect(half, g + ' 起步略沉').toBeGreaterThan(0.2); expect(half + full, g + ' 一秒内跑开').toBeLessThan(1); expect(top).toBeGreaterThan(PLAYER.sprint * 1.25);
    }
  });
  it('转向拐着弯跟过去：九十度不到半秒就转到，不掉多少速；松手很快收住', () => {
    for (const g of ['run', 'fly', 'heavy'] as const) {
      const r = rideOf(OF[g]), b = body(t, fx, fz), i = still(), top = PLAYER.sprint * r.speed; i.ride = r; i.mz = 1; go(b, i, 0.9); i.mz = 0; i.mx = 1; let low = 99; const turn = go(b, i, 1, () => { low = Math.min(low, b.speed); return b.vx > top * 0.9 * 0.94 && Math.abs(b.vz) < 2.5; });
      expect(turn, g).toBeLessThan(0.62); expect(turn, g + ' 有惯性').toBeGreaterThan(0.2); expect(low, g).toBeGreaterThan(top * 0.6); i.mx = 0; expect(go(b, i, 1, () => b.speed < 0.3), g).toBeLessThan(0.55);
    }
  });
  it('骑不骑都一样：半空里早早按下的跳过了时辰就作废，落地不会自己再蹦', () => { for (const ride of [undefined, rideOf('leafox')]) { const b = body(t, fx, fz, t.height(fx, fz) + 9), i = still(); i.ride = ride; go(b, i, 0.3); expect(b.grounded).toBe(false); b.pressJump(); go(b, i, 3, () => b.grounded); expect(b.grounded).toBe(true); let up = 0; go(b, i, 0.6, () => { up = Math.max(up, b.y - t.height(b.x, b.z)); return false; }); expect(up).toBeLessThan(0.1); } });
  it('移速加成只算一半，减速照旧', () => { const r = rideOf(OF.run), run = (mul: number) => { const b = body(t, fx, fz), i = still(); i.ride = r; i.mz = 1; i.mul = mul; go(b, i, 1.2); return b.speed; }; const n = run(1); expect(run(1.6) / n).toBeCloseTo(1.3, 1); expect(run(0.5) / n).toBeCloseTo(0.5, 1); });
  it('跃的跳得高，浮与飞悬着走、按住能滑翔；下来就落回地上', () => {
    const jump = (g: keyof typeof OF | null, hold = true) => { const b = body(t, fx, fz), i = still(); if (g) i.ride = rideOf(OF[g]); i.jumpHeld = hold; go(b, i, 0.3); const y0 = b.y; b.pressJump(); let top = 0, glide = false; const air = go(b, i, 6, () => { top = Math.max(top, b.y - y0); glide ||= b.gliding; return b.grounded && top > 0.3; }); return { top, air, glide }; };
    const me = jump(null), hop = jump('hop'), fly = jump('fly'); expect(hop.top / me.top).toBeCloseTo(1.96, 0); expect(hop.glide).toBe(false); expect(fly.glide).toBe(true); expect(fly.air).toBeGreaterThan(me.air * 1.8);
    const b = body(t, fx, fz), i = still(); i.ride = rideOf(OF.fly); go(b, i, 0.2); expect(b.y - t.height(b.x, b.z)).toBeCloseTo(0.5, 2); expect(b.grounded).toBe(true); i.ride = undefined; go(b, i, 0.3); expect(b.y - t.height(b.x, b.z)).toBeCloseTo(0, 2);
  });
  it('不会贴着绝壁飘上去：走不上去的坡，骑着照样走不上去', () => {
    let all = 0; for (const id of ['verdant', 'frost', 'ember']) { const t = at(id); let n = 0; for (let k = 0; k < 9000 && n < 12; k++) {
      const a = k * 2.4, d = Math.sqrt(k) * 4, x = Math.sin(a) * d, z = Math.cos(a) * d, h = t.height(x, z); if (h <= t.void! || (t.water !== null && h < t.water)) continue; const u = k % 8 * Math.PI / 4, ux = Math.sin(u), uz = Math.cos(u), H = [1, 2, 3, 4].map(q => t.height(x + ux * q, z + uz * q)); if (t.slope(x, z) > 0.3 || H[0] - h > 0.4 || H[3] - h < 5 || H[2] - H[1] < 2) continue; n++;
      for (const g of [undefined, 'fly', 'run'] as const) { const b = body(t, x, z), i = still(); i.ride = g && rideOf(OF[g]); i.mx = ux; i.mz = uz; i.run = true; go(b, i, 0.6); expect(b.y - h, `${id} ${x.toFixed(1)},${z.toFixed(1)} ${g}`).toBeLessThan(2.6); }
    } all += n; } expect(all, '试过几处绝壁').toBeGreaterThan(8);
  });
});

describe('水面', () => {
  const t = at('tide'), [wx, wz] = deep(t);
  it('浮、飞、游掠着水面走，游的最快；奔、跃、重下水泅渡，比自己游得快', () => {
    const out: Record<string, number> = {}; const me = body(t, wx, wz, t.water! - 1), mi = still(); mi.mz = 1; mi.run = true; go(me, mi, 0.8); expect(me.swimming).toBe(true);
    for (const g of Object.keys(OF) as (keyof typeof OF)[]) { const r = rideOf(OF[g]), b = body(t, wx, wz - 6, t.water! + 0.4), i = still(); i.ride = r; i.mz = 1; go(b, i, 1); out[g] = b.speed; expect(b.swimming, g).toBe(!r.hover); if (r.hover) expect(b.y - t.water!, g).toBeCloseTo(r.hover, 1); else expect(b.y, g).toBeLessThan(t.water! - 0.8); }
    expect(out.swim).toBe(Math.max(...Object.values(out))); for (const g in out) expect(out[g], g).toBeGreaterThan(me.speed); expect(out.swim).toBeGreaterThan(PLAYER.sprint * 1.9);
  });
  it('在水上下来就掉进水里游', () => { const b = body(t, wx, wz, t.water! + 0.5), i = still(); i.ride = rideOf(OF.float); go(b, i, 0.5); expect(b.grounded).toBe(true); i.ride = undefined; go(b, i, 1.5); expect(b.swimming).toBe(true); });
});

describe('岛缘', () => {
  it('各界：骑着冲到岸边一样被拦住，顶住才出去；离了岸不能滑翔，跳不到别的岛', () => {
    for (const d of WORLDS) { const t = at(d.id), cs = new ColliderSet(); cs.add(...collidersForSolids(t)); for (const r of rims(t, 6, 8)) for (const g of ['run', 'fly', 'hop'] as const) {
      const b = body(t, r.x, r.z, undefined, cs), i = still(), tag = `${d.id} ${r.x.toFixed(1)},${r.z.toFixed(1)} ${g}`; i.ride = rideOf(OF[g]); i.mx = r.ux; i.mz = r.uz; expect(go(b, i, 3, () => b.curbed), tag).toBeLessThan(2.5); expect(t.height(b.x, b.z), tag).toBeGreaterThan(t.void!); const lean = go(b, i, 3, () => t.height(b.x, b.z) <= t.void!); expect(lean, tag).toBeGreaterThan(0.45);
    } }
    const far = (g: keyof typeof OF | null) => { let m = 0; const t = at('sky'); for (const r of rims(t, 14, 8)) { const b = body(t, r.x, r.z), i = still(); if (g) i.ride = rideOf(OF[g]); i.mx = r.ux; i.mz = r.uz; i.run = true; i.jumpHeld = true; go(b, i, 3, () => b.curbed); const x = b.x, z = b.z, y = b.y; b.pressJump(); go(b, i, 3, () => b.y < y - 0.2 && !b.grounded); expect(b.gliding).toBe(false); m = Math.max(m, Math.hypot(b.x - x, b.z - z)); } return m; };
    const me = far(null); expect(far('fly') / me).toBeLessThan(1.3); expect(far('hop') / me).toBeLessThan(1.3); expect(far('fly')).toBeLessThan(10);
  });
});

/** 一位在平地上、四级、坐骑位放着 sp 的玩家 */
function rider(sp: string, n = 1, seed = 7) {
  const g = boot(n, seed), w = g.w(), p = g.p, [x, z] = flat(w, 20); p.save.lv = 5; const i = svc.newInst(sp, 5); i.uid = 'steed'; svc.giveBeast(p, i, 'reward'); g.cmd({ c: 'loadout', slot: 'core', uid: 'steed' }); w.weather = 'clear'; for (const e of [...w.ents.values()]) if (e.kind === 'beast' && e.mode !== 'follow') w.remove(e);
  const a = new Walker(g); a.put(x, z); a.run(0.3); const on = () => { g.cmd({ c: 'ride', on: true }); a.run(RIDE.mount + 0.1); return !!p.ride; }; return { g, w, p, a, on, x, z, inst: i, said: () => g.conn.of('toast').map(t => t.text) };
}

describe('上马下马', () => {
  it('按一下半秒坐稳，再按一下下来；别人看得见；熟练不变、不耗体力', () => {
    const { g, w, p, a } = rider('mossbun'); g.cmd({ c: 'ride', on: true }); expect(p.ride?.sp).toBe('mossbun'); expect(riding(p), '还没坐稳').toBeUndefined(); a.run(0.6); expect(riding(p)?.gait).toBe('hop'); a.it.mz = 1; const x = p.x, z = p.z; p.stamina = 60; a.run(1.5); expect(Math.hypot(p.x - x, p.z - z), '跑出多远').toBeGreaterThan(13); expect(p.stamina).toBeGreaterThan(60); expect(a.msgs.filter(m => m.m === 'move' && m.why === 'correct').length).toBe(0);
    g.cmd({ c: 'ride', on: false }); expect(p.ride).toBeUndefined(); a.run(1.2); expect(a.msgs.filter(m => m.m === 'move' && m.why === 'correct').length, '刹住前在途的位置不打回').toBe(0); void w;
  });
  it('没坐骑、等级不够、秘境里、摔下来不久、被控住、倒下：骑不了并说明为什么', () => {
    const g = boot(1, 7), p = g.p; g.cmd({ c: 'ride', on: true }); expect(p.ride).toBeUndefined(); g.run(0.1); expect(g.conn.of('toast').at(-1)!.text).toMatch(/4 级/); expect(rideWhy({ lv: 9 })).toMatch(/「骑」位/);
    const k = rider('mossbun'); k.p.realm = {} as never; k.g.cmd({ c: 'ride', on: true }); expect(k.p.ride).toBeUndefined(); expect(rideWhy({ sp: 'x', lv: 9, realm: true })).toMatch(/秘境/); k.p.realm = undefined; svc.applyStatus(k.w, k.p, { id: 'stun', dur: 1 }); expect(k.on()).toBe(false); k.a.run(1); expect(k.on()).toBe(true); expect(rideWhy({ sp: 'x', lv: 9, ban: 2.2 })).toMatch(/3 秒/); expect(rideWhy({ sp: 'x', lv: 9 })).toBe('');
  });
  it('动手的事一按就先下来再做：攻击、幻技、工具、闪避、交互、投符；吃东西不必下来', () => {
    const e = rider('mossbun'), { g, p, a, on } = e, aim = { x: p.x, y: p.y, z: p.z + 3, rot: 0, pitch: 0 }; svc.giveBeast(p, Object.assign(svc.newInst('leafox', 5), { uid: 'blade' }), 'reward'); g.cmd({ c: 'loadout', slot: 'weapon', uid: 'blade' }); svc.give(p, 'talisman1', 3); svc.give(p, 'bread', 3); const charms = svc.count(p, 'talisman1');
    const slot = (id: string) => p.save.bag.findIndex(s => s?.id === id), did = (c: Cmd, f: () => boolean, tag: string) => { p.save.lv = 5; p.cds = {}; p.sp = 200; a.run(1.3); expect(on(), tag).toBe(true); g.cmd(c); expect(p.ride, tag + ' 该下来').toBeUndefined(); expect(f(), tag + ' 该做成').toBe(true); a.run(0.4); };
    did({ c: 'attack', aim }, () => p.anim === 'attack', '攻击'); did({ c: 'cast', key: 'weapon', aim }, () => (p.cds.weapon ?? 0) > 0, '兵技'); did({ c: 'dodge', rot: 0 }, () => (p.cds.dodge ?? 0) > 0, '闪避'); did({ c: 'useItem', slot: slot('talisman1'), aim }, () => svc.count(p, 'talisman1') === charms - 1, '投符');
    const node = svc.spawnNode(e.w, 'tree_green', p.x + 1.5, p.z)!; did({ c: 'interact', id: node.id }, () => node.hp < node.def.hp || p.anim !== 'idle', '采集'); expect(dismounts({ c: 'tool', item: 'axe1', aim })).toBe(true); p.save.kit = { axe: 1 }; a.run(0.6); did({ c: 'tool', item: 'axe1', aim: { ...aim, x: node.x, z: node.z, target: node.id } }, () => node.hp < node.def.hp || p.anim === 'attack' || p.anim === 'work', '挥斧');
    expect(on()).toBe(true); g.cmd({ c: 'useItem', slot: slot('bread'), aim }); expect(p.ride, '吃东西不下来').toBeTruthy(); g.cmd({ c: 'command', mode: 'follow' }); expect(p.ride).toBeTruthy();
  });
  it('注定做不成的事不必下来：真气没满按变身、没灵力按幻技、没体力按闪避、那一位空着，都只说一声', () => {
    const { g, p, on, said } = rider('mossbun'), aim = { x: p.x, y: p.y, z: p.z + 3, rot: 0, pitch: 0 }; for (const [s, sp] of [['weapon', 'leafox'], ['wing', 'galehawk']] as const) { svc.giveBeast(p, Object.assign(svc.newInst(sp, 5), { uid: s }), 'reward'); g.cmd({ c: 'loadout', slot: s, uid: s }); } expect(on()).toBe(true);
    const no = (c: Cmd, re: RegExp | null, set = () => {}) => { g.run(1.6); set(); g.cmd(c); g.game.tick(); expect(p.ride, JSON.stringify(c)).toBeTruthy(); if (re) expect(said().at(-1)).toMatch(re); };
    p.ult = 30; no({ c: 'cast', key: 'ult', aim }, /真气还没攒满（30%）/); expect(p.ultOn).toBeUndefined(); no({ c: 'cast', key: 'weapon', aim }, /^灵力不足$/, () => { p.sp = 0; }); no({ c: 'cast', key: 'relic', aim }, null); no({ c: 'dodge', rot: 0 }, /^体力不足$/, () => { p.stamina = 5; }); p.sp = 200; g.cmd({ c: 'cast', key: 'weapon', aim }); expect(p.ride).toBeUndefined(); expect(p.cds.weapon).toBeGreaterThan(0);
  });
  it('变身也是一下的事：先下来，再变', () => { const { g, p, on } = rider('mossbun'); for (const [s, sp] of [['weapon', 'leafox'], ['wing', 'galehawk']] as const) { svc.giveBeast(p, Object.assign(svc.newInst(sp, 5), { uid: s }), 'reward'); g.cmd({ c: 'loadout', slot: s, uid: s }); } p.ult = 100; expect(on()).toBe(true); g.cmd({ c: 'cast', key: 'ult', aim: { x: p.x, y: p.y, z: p.z + 3, rot: 0, pitch: 0 } }); expect(p.ride).toBeUndefined(); expect(p.ultOn).toBeTruthy(); });
  it('骑着跑跳到半空按变身：人照惯性飘落，不被拉回', () => {
    for (const sp of ['leafox', 'mossbun', 'galehawk']) for (const wait of [0.15, 0.3]) { const { g, p, a, on } = rider(sp); for (const [s, q] of [['weapon', 'leafox'], ['wing', 'galehawk']] as const) { svc.giveBeast(p, Object.assign(svc.newInst(q, 5), { uid: s }), 'reward'); g.cmd({ c: 'loadout', slot: s, uid: s }); } expect(on()).toBe(true); a.it.mz = 1; a.it.run = true; a.run(1); a.b.pressJump(); a.run(wait); expect(a.b.grounded).toBe(false);
      p.ult = 100; a.msgs.length = 0; g.cmd({ c: 'cast', key: 'ult', aim: { x: p.x, y: p.y, z: p.z + 3, rot: 0, pitch: 0 } }); expect(p.ultOn).toBeTruthy(); a.b.halt(); a.it.mz = 0; a.it.run = false; a.run(1.2); expect(a.msgs.filter(m => m.m === 'move' && m.why === 'correct').length, sp + wait).toBe(0); }
  });
  it('挨重的、被控住会摔下来，三秒内不能再骑；小伤不会', () => {
    const { g, w, p, a, on, said } = rider('mossbun'); expect(on()).toBe(true); svc.hurt(w, p, p.stats.maxHp * 0.05, { trueDmg: true }); expect(p.ride).toBeTruthy(); svc.hurt(w, p, p.stats.maxHp * 0.12, { trueDmg: true }); expect(p.ride).toBeUndefined(); expect(g.game.vitals(p).thrown).toBeGreaterThan(2.5); g.run(0.05); expect(said().at(-1)).toMatch(/摔了下来/);
    a.run(3.2); expect(on()).toBe(true); p.shield = p.stats.maxHp; p.hp = p.stats.maxHp; svc.hurt(w, p, p.stats.maxHp * 0.3); expect(p.hp, '护盾全挡下').toBe(p.stats.maxHp); expect(p.ride, '没掉血就不摔').toBeTruthy(); p.shield = 1; svc.hurt(w, p, p.stats.maxHp * 0.12); expect(p.ride, '盾碎了照摔').toBeUndefined();
    g.cmd({ c: 'ride', on: true }); expect(p.ride).toBeUndefined(); a.run(2.5); g.cmd({ c: 'ride', on: true }); expect(p.ride).toBeUndefined(); a.run(0.7); expect(on()).toBe(true); p.hp = p.stats.maxHp; svc.applyStatus(w, p, { id: 'root', dur: 2 }); a.run(0.1); expect(p.ride).toBeUndefined(); expect(p.rideBan).toBeGreaterThan(g.game.save.played + 2.5);
  });
  it('倒地、换世界、换坐骑、坐骑受灵伤或去驻守：自己下来；伤好了又能骑', () => {
    const { g, p, a, on, inst } = rider('mossbun'); expect(on()).toBe(true); svc.downPlayer(g.w(), p, null); a.run(0.1); expect(p.ride).toBeUndefined(); g.run(5); p.hp = p.stats.maxHp; g.run(0.5); expect(on(), '醒来能骑').toBe(true);
    svc.giveBeast(p, Object.assign(svc.newInst('pebblehog', 5), { uid: 'b2' }), 'reward'); g.cmd({ c: 'loadout', slot: 'core', uid: 'b2' }); a.run(0.1); expect(p.ride).toBeUndefined(); g.cmd({ c: 'loadout', slot: 'core', uid: 'steed' }); expect(on()).toBe(true);
    inst.wound = 3; a.run(1.2); expect(p.ride).toBeUndefined(); expect(p.save.presets[0].core, '受了灵伤自动离阵').toBeUndefined(); a.run(3.5); expect(p.save.presets[0].core, '伤好归位').toBe('steed'); expect(on()).toBe(true);
    g.cmd({ c: 'cheat', cmd: 'world ember' }); expect(p.ride).toBeUndefined(); expect(priv(p).rode).toBeUndefined(); g.run(0.3); g.cmd({ c: 'ride', on: true }); g.run(0.2); expect(p.ride?.sp).toBe('mossbun');
  });
});

describe('移动校验', () => {
  /** 按给定速度直着报位置，返回实际走了多远 */
  const dash = (e: ReturnType<typeof rider>, v: number, sec: number, y = 0) => { const { g, p, w } = e, x0 = p.x, z0 = p.z; let x = p.x; for (let k = 0; k < sec * 20; k++) { x = p.x + v / 20; g.cmd({ c: 'move', x, y: w.ground(x, p.z, p.y + 0.5) + y, z: p.z, rot: 1.57, a: 'run', seq: 9e4 + k }); g.game.tick(); } return Math.hypot(p.x - x0, p.z - z0); };
  it('没骑着按原上限；骑着按坐骑的上限；再快一样被打回', () => {
    // 起步能花掉攒满的一秒预算，测两秒会让随机移速特性把均速顶过 1.55 倍。
    const sec = 3, top = PLAYER.sprint * 1.35, r = rideOf('mossbun'), a = rider('mossbun');
    a.a.run(1); expect(dash(a, 20, sec) / sec, '徒步开快').toBeLessThan(top * 1.55);
    a.a.put(a.x, a.z); expect(a.on()).toBe(true); a.a.run(1); const v = PLAYER.sprint * r.speed; expect(dash(a, v, 1) / 1, '骑着正常跑').toBeGreaterThan(v * 0.95);
    a.a.put(a.x, a.z); a.a.run(1); expect(dash(a, 45, sec) / sec, '骑着开快').toBeLessThan(v * 1.35 * 1.55);
  });
  it('上马前和下来一会儿之后都不放宽；悬着半米只有坐着会浮的才行', () => {
    const e = rider('cloudsheep'), { g, p, a, w } = e; g.cmd({ c: 'ride', on: true }); expect(riding(p)).toBeUndefined(); a.run(0.7); expect(riding(p)?.hover).toBe(0.5); a.run(3); expect(p.y - w.ground(p.x, p.z), '悬着').toBeCloseTo(0.5, 1); expect(p.airborne).toBe(0); g.cmd({ c: 'ride', on: false }); expect(riding(p)?.hover, '在途宽限').toBe(0.5); g.run(0.7); expect(riding(p)).toBeUndefined();
    // 半空里下来马上又骑：没坐稳之前仍照刚才那只放宽，坐稳了照新的
    g.cmd({ c: 'ride', on: true }); a.run(0.7); g.cmd({ c: 'ride', on: false }); g.run(0.1); g.cmd({ c: 'ride', on: true }); expect(p.ride).toBeTruthy(); expect(riding(p)?.hover, '又骑上还没坐稳').toBe(0.5); a.run(0.7); expect(riding(p)?.hover).toBe(0.5); g.cmd({ c: 'ride', on: false }); g.run(0.7); expect(riding(p)).toBeUndefined();
    // 徒手悬在半米高处赖着不动，两秒后按回地上
    for (let k = 0; k < 60; k++) { g.cmd({ c: 'move', x: p.x, y: w.ground(p.x, p.z) + 0.5, z: p.z, rot: 0, a: 'idle', seq: 9e4 + k }); g.game.tick(); } expect(g.conn.of('move').some(m => m.why === 'correct')).toBe(true);
  });
  it('跃的跳到最高不被打回，徒手报同样的高度会', () => {
    const e = rider('mossbun'), { a, p, on } = e, n = () => a.msgs.filter(m => m.m === 'move' && m.why === 'correct').length; expect(on()).toBe(true); a.b.pressJump(); a.it.jumpHeld = true; let top = 0; const y = p.y; a.run(1.6, () => { top = Math.max(top, p.y - y); }); expect(top).toBeGreaterThan(3); expect(n()).toBe(0);
    e.g.cmd({ c: 'ride', on: false }); a.run(1); const at = p.y; e.g.cmd({ c: 'move', x: p.x, y: at + 3.2, z: p.z, rot: 0, a: 'jump', seq: 9e5 }); expect(p.y).toBeLessThan(at + 1);
  });
  it('掠水、滑翔、泅渡走上几秒都不被打回', () => {
    for (const sp of [OF.fly, OF.swim, OF.run]) { const e = rider(sp), { g, a, p } = e; g.cmd({ c: 'cheat', cmd: 'world tide' }); g.run(0.2); const t = e.g.w().terrain, [x, z] = deep(t, 14); a.put(x, z - 8); p.save.hunger = 90; g.cmd({ c: 'ride', on: true }); a.run(0.7); expect(p.ride?.sp).toBe(sp); a.msgs = []; a.it.mz = 1; a.run(0.8); if (sp === OF.fly) { a.b.pressJump(); a.it.jumpHeld = true; } a.run(1); expect(a.msgs.filter(m => m.m === 'move' && m.why === 'correct').length, sp).toBe(0); expect(p.ride, sp).toBeTruthy(); }
  });
});

describe('滑翔与悬空', () => {
  const fixed = (a: Walker) => a.msgs.filter(m => m.m === 'move' && m.why === 'correct');
  /** 往外 34 米都比这里低、12 米外低 4 米以上的坡顶 */
  const tops = (t: Terrain, n: number) => { const out: { x: number; z: number; ux: number; uz: number }[] = []; for (let i = 0; i < 60000 && out.length < n; i++) { const a = i * 2.4, d = Math.sqrt(i) * 1.1 + 5, x = Math.sin(a) * d, z = Math.cos(a) * d, h = t.height(x, z); if (h <= t.void! + 1 || t.slope(x, z) > 0.6 || out.some(q => Math.hypot(q.x - x, q.z - z) < 12)) continue; for (let k = 0; k < 8; k++) { const ux = Math.sin(k * 0.785), uz = Math.cos(k * 0.785); let ok = true; for (let q = 1; q <= 34 && ok; q++) { const y = t.height(x + ux * q, z + uz * q); ok = y > t.void! && y < h + 0.5 && (q < 12 || y < h - 4); } for (let q = 1; ok && q < 6; q++) ok = Math.abs(t.height(x - ux * q, z - uz * q) - h) < 2; if (ok) { out.push({ x, z, ux, uz }); break; } } } return out; };
  const clean = (w: ReturnType<typeof rider>['w']) => { for (const e of [...w.ents.values()]) if (e.kind === 'beast' || e.kind === 'raider') w.remove(e); };
  it('从坡顶滑翔三秒以上：飞、浮、徒手轻身都不会被按回地上；等传送的宽限过完再跳', () => {
    let long = 0; for (const sp of [OF.fly, OF.float, 'dewmoth', '']) { const e = rider(sp || 'mossbun', 1, 11), { g, w, p, a } = e, l = tops(w.terrain, 8); expect(l.length).toBeGreaterThan(5);
      for (const q of l) { clean(w); p.hp = p.stats.maxHp; p.save.hunger = 90; g.cmd({ c: 'ride', on: false }); a.it = still(); a.put(q.x - q.ux * 3, q.z - q.uz * 3); if (sp) { g.cmd({ c: 'ride', on: true }); a.run(0.7); expect(p.ride, sp).toBeTruthy(); } a.run(2.2); if (!sp) p.statuses = [{ id: 'feather', left: 30, dur: 30, stacks: 1, src: p.id, power: 1, tick: 0 } as never]; a.run(0.1); a.msgs = []; a.it.mx = q.ux; a.it.mz = q.uz; a.it.run = true; a.run(0.25); a.b.pressJump(); a.it.jumpHeld = true; let t = 0; a.run(6, () => (t += 0.05) > 0.5 && a.b.grounded); if (t > 3) long++; expect(fixed(a), `${sp || '徒手'} ${q.x.toFixed(0)},${q.z.toFixed(0)} 滑了 ${t.toFixed(1)} 秒`).toEqual([]); }
    } expect(long, '真滑满三秒的').toBeGreaterThan(12);
  });
  it('水面上按住跳，一跳接一跳：一次也不拉回，更不会拽到海底', () => {
    for (const sp of [OF.fly, OF.float, 'skyqilin']) { const { g, p, a } = rider(sp); g.cmd({ c: 'cheat', cmd: 'world tide' }); g.run(0.2); const w = g.w(), t = w.terrain, [x, z] = deep(t, 16); clean(w); a.put(x, z - 8); p.save.hunger = 90; g.cmd({ c: 'ride', on: true }); a.run(3); a.msgs = []; a.it.run = true; a.it.mz = 1; a.it.jumpHeld = true; let low = 99, n = 0; a.run(8, () => { low = Math.min(low, p.y); if (a.b.grounded) { a.b.pressJump(); n++; } if (a.b.z > z + 8) a.it.mz = -1; if (a.b.z < z - 8) a.it.mz = 1; }); expect(n, sp).toBeGreaterThan(2); expect(fixed(a), sp).toEqual([]); expect(low, sp).toBeGreaterThan(t.water!); }
  });
  it('轻身滑翔到半途再踏云跳一次，也不算悬空', () => {
    const e = rider('mossbun', 1, 11), { w, p, a } = e; for (const q of tops(w.terrain, 4)) for (const at of [1.5, 2.2, 2.7, 3.1]) { clean(w); a.it = still(); a.put(q.x - q.ux * 3, q.z - q.uz * 3); p.statuses = [{ id: 'feather', left: 30, dur: 30, stacks: 1, src: p.id, power: 1, tick: 0 } as never]; a.run(2.2); a.msgs = []; a.it.mx = q.ux; a.it.mz = q.uz; a.it.run = true; a.b.pressJump(); a.it.jumpHeld = true; a.run(at); a.it.jumpHeld = false; a.run(0.15); a.b.pressJump(); a.it.jumpHeld = true; let t = 0; a.run(5, () => (t += 0.05) > 0.5 && a.b.grounded); expect(fixed(a), `${at} 秒时踏云`).toEqual([]); }
  });
  it('真悬空的照样抓：骑着赖在半空不动、上下晃着不落，都在四秒多里按回去；水上按回水面', () => {
    for (const wave of [0, 0.7]) for (const wet of [false, true]) { const { g, p, a } = rider(OF.fly); if (wet) { g.cmd({ c: 'cheat', cmd: 'world tide' }); g.run(0.2); } const w = g.w(), t = w.terrain, [x, z] = wet ? deep(t, 16) : [p.x, p.z]; a.put(x, z); g.cmd({ c: 'ride', on: true }); a.run(3); const y = p.y; g.conn.clear(); let at = 0; for (let k = 0; k < 120 && !at; k++) { g.cmd({ c: 'move', x, y: y + 1.6 + Math.sin(k / 8) * wave, z, rot: 0, a: 'glide', seq: 9e5 + k }); g.game.tick(); if (g.conn.of('move').some(m => m.why === 'correct')) at = (k + 1) / 20; } expect(at, `晃 ${wave} 水 ${wet}`).toBeGreaterThan(1.9); expect(at, `晃 ${wave} 水 ${wet}`).toBeLessThan(4.3); const m = g.conn.of('move').at(-1)!; expect(m.y).toBeCloseTo(wet ? t.water! : t.height(x, z), 0); }
  });
});

describe('联机与存档', () => {
  it('十人房间里，别人看得到你骑着什么，下来也看得到', () => {
    const e = rider('cloudsheep', 10), { g, p, on, inst } = e; inst.shiny = true; g.ps.forEach((o, i) => { if (i) g.cmd({ c: 'cheat', cmd: `tp ${p.x + 3} ${p.z + i}` }, i); }); g.run(0.3); for (const c of g.conns) c.clear(); expect(on()).toBe(true);
    const seen = (i: number) => g.conns[i].msgs.flatMap(m => m.m === 'ents' ? [...(m.add ?? []), ...(m.upd ?? [])] : []).filter((v): v is EntView => v.id === p.id); for (let i = 1; i < 10; i++) expect(seen(i).at(-1), '第 ' + i + ' 位').toMatchObject({ ride: 'cloudsheep', rideShiny: true });
    for (const c of g.conns) c.clear(); g.cmd({ c: 'ride', on: false }); g.run(0.2); for (let i = 1; i < 10; i++) { const v = seen(i).at(-1); expect(v && 'ride' in v ? v.ride ?? null : null).toBeNull(); expect(v).toBeTruthy(); }
  });
  it('老存档：阵眼里的灵兽不动，直接成了坐骑；不足四级已经放着的也不收回', () => {
    const src = boot(1, 7); src.p.save.lv = 30; for (const [s, sp] of [['core', 'galehawk'], ['weapon', 'leafox']] as const) { svc.giveBeast(src.p, Object.assign(svc.newInst(sp, 20), { uid: 'old-' + s }), 'reward'); } src.p.save.presets[0] = { core: 'old-core', weapon: 'old-weapon' }; src.p.save.presets[1] = { core: 'old-weapon' }; src.game.save.tech.push('tech_core');
    for (const lv of [30, 2]) { const sv = JSON.parse(JSON.stringify(src.game.save)) as GameSave; sv.players.p0.lv = lv; const c = new FakeConn('old'), g = new Game(sv, { solo: true, cheats: true }); g.handle(c, { c: 'join', name: '旧人', pid: 'p0', look: { hue: 0, hair: 0, skin: 0, robe: 0 } }); const p = g.players.get('p0')!; for (let i = 0; i < 10; i++) g.tick(); expect(p.save.presets[0]).toEqual({ core: 'old-core', weapon: 'old-weapon' }); expect(p.save.beasts.length).toBe(2); expect(svc.slotUnlocked(p, 'core')).toBe(true); g.handle(c, { c: 'ride', on: true }); expect(p.ride?.sp, `${lv} 级`).toBe('galehawk'); }
  });
});
