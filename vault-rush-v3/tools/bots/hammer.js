// 摆位归 Hand，举、松、贴、跑、捡都只走输入。
import { KIT } from '../../src/data/tune/kit.js';
const kit = (hammer) => ({ items: ['hammer'], lv: { hammer } });
const swing = (T, sec = .53) => { T.sec(sec, { tool: true }); T.step(); T.sec(.29); };
const count = (S, type) => [...S.items.loose.map((l) => l.it), ...S.player.bag].filter((i) => i.from?.how === 'hammer' && (!type || i.type === type));
const away = (place) => ({ opt: { place, kit: kit(3), ...(place === 'zero' && { ch: 7, plan: { act: 1 } }) }, go(T, S) {
  T.sec(12, {}, () => S.phase === 'play'); const m = T.plug('kit/hammer'); swing(T); T.sec(.7);
  return { swings: m.n.swings, ok: [['机关墙不预切', !m.bank && m.walls.cracks.every((c) => c.mesh)], ['正常挥锤收锤', m.n.swings === 1 && !m.back && !S.player.busy]] };
} });
export const hammerScripts = {
  ...Object.fromEntries(['casino','mansion','mint','port','zero'].map((id) => ['hammer-' + id, away(id)])),
  'hammer-alarm': { opt: { place: 'museum', kit: 'hammer' }, go(T, S) {
    T.begin(); const m = T.plug('kit/hammer'), c = m.walls.cracks[0]; T.at(c.x, c.z + 1.1, Math.PI);
    S.ring('trophy', { force: true }); T.sec(.2); S.guards.waveT = 20; const t = S.t; swing(T); const advance = 20 - S.guards.waveT - (S.t - t);
    return { advance, ok: [['铃后照样开墙', c.open], ['下一波按锤声扣时提前', Math.abs(advance - KIT.hammer.sec) < .01]] };
  } },
  'hammer-wall': { opt: { place: 'savings', kit: 'hammer' }, go(T, S) {
    T.begin(); for (const c of S.haz.cams) c.blind = 5; const b = S.level.boxes[0], wall = S.level.boxes.filter((q) => q.wall === b.wall), m = T.plug('kit/hammer');
    T.at(b.x + Math.sin(b.yaw), b.z + Math.cos(b.yaw), b.yaw + Math.PI); T.tap('tool'); T.sec(.4);
    const tap = m.n.swings, t = S.t, time = S.time; T.sec(.55, { tool: true }); const marks = m.art.marks.count, held = m.n.swings; T.step(); T.sec(1);
    const junk = count(S), lost = time - S.time - (S.t - t), open = wall.filter((q) => q.done).length;
    return { open, lost, marks, k: junk.map((i) => i.k), ok: [['短按没砸，长按等松手', !tap && !held], ['先亮后砸', marks >= 6], ['箱墙开六格', open === 6], ['原价出货', junk.length >= 6 && junk.every((i) => i.k === 1 && !i.m.smash)], ['只扣一锤的时间', Math.abs(lost - KIT.hammer.sec) < .01], ['锤声', !!T.sfx.hammer]] };
  } },
  'hammer-case': { opt: { place: 'jewel', kit: 'hammer' }, go(T, S) {
    T.begin(); const c = S.level.cases[2]; T.at(c.x, c.z - 2, 0); const g = T.guard(c.x + 3, c.z); swing(T); const st = g.stun, air = S.items.fly.filter((q) => q.h.type === 'jewel').length; T.sec(.55);
    const done = S.level.cases.filter((o) => o.done).length, loot = count(S, 'jewel'), bag = S.player.bag.slice(), before = S.run.kitUse.hammer; T.at(S.van.at.x,S.van.at.rear+1.4); T.sec(2);
    const on = T.mine().filter(c => loot.includes(c.item)), u = S.run.kitUse.hammer;
    return { done, air, st, n: loot.length, got: bag.length, ok: [['上车才报数',!before && on.length > 0 && u?.n === on.length && u.value === on.reduce((v,c) => v+c.value,0)],['三柜齐飞', done === 3 && air === 3], ['保安飞出去', st > 2.7], ['三包不同的货', new Set(loot).size === 3], ['自动捡', bag.some((q) => q.type === 'jewel')]] };
  } },
  'hammer-chain': { opt: { place: 'savings', kit: kit(2) }, go(T, S) {
    T.begin(); const m = T.plug('kit/hammer'), c = m.walls.cracks[0]; T.at(c.x, c.z + 1.2, Math.PI);
    for (let i = 0; i < 4; i++) { T.tap('tool'); T.tap('tool'); T.sec(.4); }
    const charges = m.live.length; T.at(S.grid.van.x, S.grid.van.rear + 4, 0); const t = S.t, time = S.time; swing(T); const lost = time - S.time - (S.t - t);
    return { charges, lost, n: m.n, ok: [['最多三颗', charges === 3], ['遥爆开路', c.open && S.grid.los(c.x, c.z - 1.2, c.x, c.z + 1.2, .42)], ['揭房', S.api.rooms.isOpen(c.room)], ['一声响', Math.abs(lost - KIT.hammer.sec) < .01 && m.n.swings === 1 && T.sfx.explode === 1]] };
  } },
  'hammer-cannon': { opt: { place: 'savings', kit: kit(3) }, go(T, S) {
    T.begin(); const m = T.plug('kit/hammer'), c = m.walls.cracks.find((q) => !q.mesh && q.H && q.z === S.grid.Z(9)); T.at(c.x, c.z + 1.3, Math.PI);
    const z = S.player.pos.z; swing(T, 1.35); T.sec(.55); const back = S.player.pos.z - z; swing(T, 1.35);
    return { back, n: m.n, ok: [['打穿没裂缝的内墙', c.open], ['一晚一次', m.n.shots === 1 && m.n.swings === 2], ['后坐', back > 0], ['礼炮响', T.sfx.partycannon === 1]] };
  } },
  'horn-lure': { opt: { place: 'central', kit: 'horn,hammer' }, go(T, S) {
    T.begin(); const m = T.plug('kit/horn'), v = S.grid.van; T.at(v.x, v.rear + 3.7, 0); T.sec(.6, { action: true }); T.step();
    const x = m.pick.x, z = m.pick.z; T.at(x + 3, z + 2, 0); const g = T.guard(x + 4, z + 3), t0 = S.time; const a = S.noise(6, 'x', S.player.pos, 'glass'), lost = t0 - S.time, led = g.lure?.x === x && g.lure.z === z && a.x === x && a.z === z;
    T.calm(); T.at(x, z); T.tap('action'); T.sec(.6, { action: true }); T.step(); T.sec(15.2);
    return { led, lost, n: m.n, uses: m.uses, ok: [['保安追声源', led], ['钟照扣', Math.abs(lost - 6 * S.run.stats.noise) < .01], ['能捡回再放且过期', m.uses === 2 && !m.down], ['喊话', !!T.sfx.megaphone]] };
  } },
};
